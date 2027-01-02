import {driveRepeaters,drawTorch} from './drive-art.js'
import {driveStop,stopHit} from './drive-stop.js'
import {fullStock} from './plant.js'
import * as T from 'three'
import {bindSuitRacks} from './eva-visual.js'

// Coordinates are from the R15 deck, plant_fit, feed_station, recovery and
// station_faces drawings. Each control uses its real face, including the two
// sides of FEED n.
export const beds=[[1,40.72],[7,42.50],[6,45],[2,47.5],[3,54.4],[4,58.92],[5,64.56],[5,68.57]]
const magazines=[['forward',47.5],['aft',54.4],['aft',58.92],['strike',64.56],['strike',68.57]]
const desks=[['F',50.156,1],['A',52.055,-1],['H',61.35,1]]
const sides=[[-1,'P'],[1,'S']]
const axial=[[7,41.06],[3,54.41],[4,58.92]]
const near=(a,b,r)=>Math.abs(a-b)<=r
const gallery=i=>1.79+i*1.176
const alarms=d=>d<0?[2.36,3.413,6.04,7.39,8.715]:[3.075,4.465,5.855,7.245,8.635]
const lockStations=[63.65,65.152,67.064,69.703,71.225]
// The moving metal of every hand valve. Index rings, bonnets and stops use
// other materials, so a box round the spindle cannot pick them up.
const LEVER='steel rubber ochre lime'
// Plant carries the bed, converter and loop switches at full size. Water
// carries air, recovery and the domestic supply.
const PLANT='panel:power',WATER='panel:water'

// A quarter turn as the operator sees it, on a face with outward normal
// [dx,dz]. A hand of −1 is clockwise, which always closes or isolates.
function quarter(dx,dz,hand){
 const k=hand*(dx+dz)
 const turn=dx?(x,y,z)=>[x,-k*z,k*y]:(x,y,z)=>[-k*y,k*x,z]
 turn.axis=dx?0:2
 turn.angle=k*Math.PI/2
 return turn
}

// R15 batches the whole deck by material. Compile sparse vertex ranges once
// from the packed coordinates. No per-valve meshes or per-frame raycasts.
// Work from the original pose each time, so repeated cycles cannot drift.
function parts(){
 const index=new Map(),links=[],swinging=[]
 const at=new T.Vector3()
 let timed=false
 function link(system,materials,[x,y,z],[w,h,l],read,move,rotate,skipAxle=false){
   const link={x,y,z,w,h,l,read,move,rotate,skipAxle,groups:[]}
   if(read)links.push(link)
   for(const material of materials.split(' ')){
     const key=system+material
     if(!index.has(key))index.set(key,[])
     const bins=index.get(key)
     for(let i=Math.floor(z-l);i<=z+l;i++)(bins[i]??=[]).push(link)
   }
   return link
 }
 function scan(system,mesh){
   const material=mesh.material.name.replace(/^Deck *\| */,'').split('.')[0]
   const bins=index.get(system+material)
   if(!bins)return
   const {position:p,normal:n}=mesh.geometry.attributes
   const found=new Map()
   for(let i=0;i<p.count;i++){
     let z=p.getZ(i)
     const bin=bins[Math.floor(z)]
     if(!bin)continue
     let x=p.getX(i),y=p.getY(i)
     for(let k=0;k<bin.length;k++){
       const a=bin[k]
       if(!near(x,a.x,a.w)||!near(z,a.z,a.l)||!near(y,a.y,a.h))continue
       if(a.accept&&!a.accept(x-a.x,y-a.y,z-a.z))continue
       if(a.skipAxle&&near(y,a.y,.002))continue
       // A one-millimetre printed legend can quantize into the face.
       // Restore its offset once, before caching the reversible stroke.
       if(a.print?.material===material){
         const {dx,dz,offset,scale=1}=a.print
         x=a.x+scale*(x-a.x)
         y=a.y+scale*(y-a.y)
         z=a.z+scale*(z-a.z)
         if(dx)x=a.x+dx*offset
         else z=a.z+dz*offset
         p.setXYZ(i,x,y,z)
       }
       if(!a.read)continue
       if(!found.has(a)){
         const group={p,n,indices:[],base:[],turned:[]}
         found.set(a,group);a.groups.push(group)
       }
       const {indices,base,turned}=found.get(a)
       indices.push(i);base.push(x,y,z)
       const to=a.move?a.move(x-a.x,y-a.y,z-a.z):[0,0,0]
       turned.push(a.x+to[0],a.y+to[1],a.z+to[2])
       if(a.rotate){
         const nx=n.getX(i),ny=n.getY(i),nz=n.getZ(i)
         base.push(nx,ny,nz);turned.push(...a.rotate(nx,ny,nz))
       }
     }
   }
   if(!found.size)return
   // Raycaster tests the packed bounds before reading live triangles.
   // Enclose each stroke once, including the arc of a turning handle.
   const g=mesh.geometry
   if(!g.boundingBox)g.computeBoundingBox()
   const box=g.boundingBox
   for(const [a,{turned}] of found){
     const t=a.sweep
     if(!t){
       for(let i=0;i<turned.length;i+=a.rotate?6:3)box.expandByPoint(at.fromArray(turned,i))
       continue
     }
     // Crank bars translate around their pins. A diameter bounds that
     // displacement. Other turns fit the circle about their own spindle.
     const r=t.orbit?2*t.orbit:Math.hypot(a.h,t.axis?a.w:a.l)
     const w=t.orbit?a.w+r:t.axis?r:a.w,h=t.orbit?a.h+r:r,l=t.orbit?a.l+r:t.axis?a.l:r
     box.expandByPoint(at.set(a.x-w,a.y-h,a.z-l))
     box.expandByPoint(at.set(a.x+w,a.y+h,a.z+l))
   }
   g.boundingSphere=box.getBoundingSphere(g.boundingSphere||new T.Sphere())
 }
 // Both ends of a stroke use the bound endpoints exactly. Between them a
 // lever follows its own spindle and a link bar follows the crank pins.
 function place(a,t){
   const {sweep,rotate}=a,arc=!!sweep&&t>0&&t<1,orbit=arc&&sweep.orbit
   let c=1,s=0,ox=0,oy=0,oz=0
   if(orbit){
     const f=sweep.from+t*sweep.angle,u=orbit*(Math.cos(f)-Math.cos(sweep.from))
     ox=sweep.dz*u;oz=-sweep.dx*u
     oy=orbit*(Math.sin(f)-Math.sin(sweep.from))
   }else if(arc){c=Math.cos(t*sweep.angle);s=Math.sin(t*sweep.angle)}
   for(const {p,n,indices,base,turned} of a.groups){
     let j=0
     for(const i of indices){
       const x=base[j],y=base[j+1],z=base[j+2]
       if(!arc)p.setXYZ(i,x+t*(turned[j]-x),y+t*(turned[j+1]-y),z+t*(turned[j+2]-z))
       else if(orbit)p.setXYZ(i,x+ox,y+oy,z+oz)
       else if(sweep.axis)p.setXYZ(i,a.x+c*(x-a.x)-s*(y-a.y),a.y+s*(x-a.x)+c*(y-a.y),z)
       else p.setXYZ(i,x,a.y+c*(y-a.y)-s*(z-a.z),a.z+s*(y-a.y)+c*(z-a.z))
       j+=3
       if(!rotate)continue
       const u=base[j],v=base[j+1],w=base[j+2]
       if(!arc){const q=t?turned:base;n.setXYZ(i,q[j],q[j+1],q[j+2])}
       else if(sweep.axis)n.setXYZ(i,c*u-s*v,s*u+c*v,w)
       else n.setXYZ(i,u,c*v-s*w,s*v+c*w)
       j+=3
     }
     const first=indices[0],size=indices.at(-1)-first+1
     p.addUpdateRange(first*3,size*3);p.needsUpdate=true
     if(rotate){
       const buffer=n.data||n,stride=buffer.stride||3
       buffer.addUpdateRange(first*stride,size*stride);buffer.needsUpdate=true
     }
   }
 }
 function update(state){
   for(const a of links){
     const t=Number(a.read(state))
     if(a.last===t)continue
     const initial=a.last===undefined
     a.last=t
     if(timed&&a.sweep&&!initial){
       if(!swinging.includes(a))swinging.push(a)
       continue
     }
     a.at=t
     if(initial&&!t)continue
     place(a,t)
   }
 }
 // The stage may call this once a frame to show the throw. Until it does,
 // every order lands on its end stop at the next sample. Only levers in
 // motion are touched, and nothing is allocated.
 function travel(dt){
   timed=true
   const moving=swinging.length>0
   for(let i=swinging.length-1;i>=0;i--){
     const a=swinging[i],gap=a.last-a.at,step=dt/.38
     a.at=Math.abs(gap)<=step?a.last:a.at+Math.sign(gap)*step
     place(a,a.at*a.at*(3-2*a.at))
     if(a.at!==a.last)continue
     swinging[i]=swinging[swinging.length-1]
     swinging.pop()
   }
   return moving
 }
 return {link,scan,update,travel,links}
}

// The only surfaces that accept an order. Each record shares its centre with
// the moving part above, in the pose the last order left it. A lamp, label,
// bezel, spindle or link bar beside it is never a handle.
function hands(){
 const list=[]
 const at=([x,y,z],dx,dz)=>({x,y,z,dx,dz})
 return {
   list,
   // span is the sleeve, measured out from the spindle. Shut hangs down and
   // open points right. The trigger lies under the near end of the sleeve.
   lever(system,hub,dx,dz,span,shut,action){list.push({system,...at(hub,dx,dz),span,shut,action})},
   // A turning cap. Anything less than proud of the face is the fixed well.
   cap(system,face,dx,dz,radius,proud,limit,action){list.push({system,...at(face,dx,dz),radius,proud,limit,action})},
   // The middle of a hinged tube, above its pivots when open and below when shut.
   bail(system,pivot,dx,dz,arm,half,shut,action){list.push({system,...at(pivot,dx,dz),arm,half,shut,action})},
   order(system,x,y,z,os){
     for(const h of list){
       if(h.system!==system||!near(x,h.x,.3)||!near(y,h.y,.3)||!near(z,h.z,.3))continue
       const a=x-h.x,b=z-h.z,u=h.dz*a-h.dx*b,v=y-h.y,w=h.dx*a+h.dz*b
       if(h.radius){
         if(w>=h.proud&&w<=h.limit&&Math.hypot(u,v)<=h.radius)return h.action
         continue
       }
       const shut=!!os&&h.shut({os})
       if(h.arm){
         if(near(u,0,h.half)&&Math.hypot(shut?v+h.arm:v-h.arm,w)<=.0185)return h.action
         continue
       }
       const along=shut?-v:u,across=shut?u:v,[from,to]=h.span
       if(along<from||along>to)continue
       if(Math.hypot(across,w)<=.0205)return h.action
       if(along<=from+.65*(to-from)&&near(across,-.0265,.008)&&near(w,0,.0105))return h.action
     }
     return ''
   }
 }
}

// Each station's drawer has a common orientation from its service socket
// to the inspection point. The engraved profiles remain test references.
function drawers(spec,link,dial,knob){
 const access=new Map(spec.access.map(a=>[a.id,a]))
 return spec.hull.map(({station,accessPoint:[x,y,z],kind,id})=>{
   const [u,,w]=access.get(station).target
   const dx=Math.sign(u-x),dz=Math.sign(w-z),side=id.slice(-1)
   const point=(a,b,c)=>[x+dx*c+dz*a,y+b,z+dz*c-dx*a]
   const extent=(a,b,c)=>dx?[c,b,a]:[a,b,c]
   const held=s=>!!s.os.isolated[station]
   const off=s=>kind!=='anchor'&&!!(held(s)||station==='svcaftP'&&s.order.isolate)
   // The isolating bar turns across its circuit and the amber eye lights.
   knob('stations',point(0,.006,.090),dx,dz,held,'service:'+station)
   link('stations','amber',point(.0135,.069,.094),extent(.007,.009,.008),s=>!held(s))
   // The lower legend is a captive shutter. First park it on the lower
   // runners, then draw the diagnostic link out to the stop.
   const stroke=s=>s.os.service?.tags[station]?.stroke||0
   const cover=link('stations','rib ink steel',point(-.15,-.156,.088),extent(.12,.020,.014),
     s=>Math.min(1,stroke(s)),(a,b,c)=>[a,b-.07,c])
   cover.print={material:'ink',dx,dz,offset:.007,scale:.52}
   const pull=link('stations','panel ochre rubber',point(-.15,-.156,.068),extent(.084,.014,.014),
     s=>Math.max(0,stroke(s)-1),(a,b,c)=>[a+dx*.05,b,c+dz*.05])
   cover.shutter=pull.shutter=station
   if(kind==='fuel'||kind==='scoop'){
     const read=kind==='fuel'?s=>s.pose[id]:s=>+s.os.processor
     dial('stations',point(-.15,-.023,.101),dx,dz,s=>off(s)?0:read(s))
   }
   // The three contact lamps on each coupling follow actual travel.
   const contacts={
     gear:[s=>s.pose.gear===1,s=>s.landed&&!s.landing,s=>s.pose.gear===1],
     lift:[s=>!s.pose.liftIn,s=>!s.pose.lift,s=>s.pose.lift%1===0],
     dock:[s=>s.pose.station===1,s=>!s.pose.dock,s=>s.pose.dock===1],
     picket:[s=>!s.pose[id],s=>s.pose[id]%1===0,s=>!s.pose[id]]
   }[kind]
   if(contacts){
     contacts.forEach((on,i)=>link('stations','lime',point(-.07,.048-i*.067,.099),extent(.016,.016,.006),s=>off(s)||!on(s)))
   }else{
     // Channel lamps, sight glasses, alignment reticles and limit flags.
     const dry=s=>off(s)||(kind==='cool'||kind==='thermal')&&!s.os.loops[side]
     if(kind==='torch'||kind==='thermal'||kind==='beam'){
       link('stations','aqua water',point(-.166,-.003,.103),extent(.071,.064,.009),
         s=>dry(s)?1:1-Math.round(s.os.heat)/100,(a,b,c)=>[a,-.062,c])
     }else{
       if(kind==='intake'||kind==='vent'){
         // The shutter witnesses turn parallel to the duct while open.
         const count=kind==='vent'?7:6
         for(let i=0;i<count;i++){
           const a=-.15+(i%2-.5)*.121+.025,b=-.023+(Math.floor((count-1)/2)*.5-(i>>1))*.055
           const turn=(x,y,z)=>dx?[x,-z,y]:[-y,x,z]
           link('stations','lime',point(a,b,.1),extent(.014,.004,.011),s=>!off(s)&&(kind==='vent'?s.os.loops[side]:s.os.drive.run),turn,turn)
         }
       }else{
         // The port-hand column of each fin insert uses water glass.
         const faces=kind==='fin'?'water aqua amber':'lime aqua amber'
         link('stations',faces,point(-.15,-.025,.1),extent(.137,.123,.032),dry)
       }
     }
   }
   return {x,y,z,dx,dz,station}
 })
}

function controls(spec,link,dial,hand,knob){
 bindSuitRacks(spec,link,dial)
 const floor=spec.deck,d2=spec.levels.service.deck,d3=spec.levels.upper.deck
 const stock=(o,id)=>(o.stock?.[id]??fullStock[id])/fullStock[id]
 // D2 valves face aft. Open lies right, so closing turns clockwise.
 const raise=quarter(0,1,1),drop=quarter(0,1,-1)
 const valve=spec.sampleValve
 if(valve){
   // The tail comes to rest on FILL or SHUT, never between the two.
   const shut=s=>!s.os.sample
   link(valve.system,valve.materials.join(' '),valve.hub,valve.extent,shut,drop,drop).sweep=drop
   hand.lever(valve.system,valve.hub,0,1,[.071,.158],shut,valve.command)
 }
 const pressure=s=>s.eva.pressure/101
 const transfer=[s=>s.pose.lift,s=>1-s.pose.liftIn,s=>s.pose.station,pressure,s=>+(s.environment==='warp')]
 // The stand shows a free brake only during unloaded calibration.
 dial('upper',[6.78,d3+1.426,35.318],0,-1,s=>+(!s.os.jobs.ROLLER||s.os.crew?.d8.loaded))
 for(const [d,side] of sides){
   const loop=s=>s.os.loops[side]
   dial('deck',[2.753*d,floor+1.301,36.473+d*.132],d,0,s=>s.os.airReserve/100)
   // No bed leaks in the shared inventory model. Reserve draw and
   // commanded propellant consumption are not losses at the couplings.
   for(const z of [53.46,56.693])dial('deck',[.866*d,floor+1.191,z-d*.132],-d,0,()=>0)
   lockStations.forEach((z,i)=>{
     const h=i<4?1.619:1.303
     dial('deck',[.865*d,floor+h-.039,z-d*.132],-d,0,transfer[i],undefined,i===3?'kPa':'%')
     link('deck','lime amber',[.888*d,floor+h+.005,z+d*.054],[.012,.056,.031],s=>!transfer[i](s))
   })
   for(let i=0;i<9;i++)link('deck',i%3?'aqua':'lime',[d*.923,floor+1.478,68.61+d*(i-4)*.064],
     [.012,.011,.023],s=>pressure(s)<=i/9)
   for(const z of [66.07,70.42])link('deck','lime',[d*.579,floor+1.4,z],[.019,.133,.08],
     s=>s.eva.locked||!!s.pose.dock)
   for(let k=0;k<4;k++){
     dial('deck',[d*(3.075+k*1.39),floor+1.428,61.327],0,1,s=>loop(s)?s.os.heat/100:0)
     if(!(k%2))dial('deck',[d*(2.658+k*1.467)+.132,floor+1.324,52.126],0,-1,
       s=>+(loop(s)&&!s.os.isolated['svcvent'+side]))
   }
   // Separate hot/cold handles. In the mixed position both cocks open.
   const tap='tap'+side
   for(const k of [-1,1]){
     const turn=(x,y,z)=>[k*z,y,-k*x]
     link('deck','steel',[d*4.703+k*.203,floor+.983,37.036],[.064,.008,.012],
       s=>s.os.fixtures[tap]>0&&s.os.mix[tap]!==(k<0?'warm':'cold'),turn,turn,true)
   }
   for(let i=0;i<5;i++){
     const x=d*gallery(i),id='B'+(i+1)+side,open=s=>!!s.os.feeds[id]
     // Graphite and water turn together, the same way, on one link bar. The
     // packed pose is shut. Neither grip crosses the other at either stop.
     for(const k of [-1,1]){
       const hub=[x+.245*k,d2+.613,50.733]
       link('serviceDeck',LEVER,hub,[.085,.285,.079],open,raise,raise).sweep=raise
       hand.lever('serviceDeck',hub,0,1,[.131,.263],s=>!open(s),'feed:'+id)
     }
     link('serviceDeck','panel',[x+.053,d2+.666,50.681],[.272,.022,.016],open,(x,y,z)=>[x-.10607,y,z])
       .sweep={orbit:.075,from:.25*Math.PI,angle:.5*Math.PI,dx:0,dz:1}
     link('serviceDeck','amber aqua',[x,d2+.844,50.555],[.37,.007,.014],s=>!open(s))
     // Filter pair differential, status strip and lever drop together
     // when its return manifold is taken out of service.
     const closed=s=>!(d<0?s.os.air:s.os.recovery&&s.os.sample!==false)
     if(!(i%2))dial('serviceDeck',[x+.132,d2+.906,62.45],0,-1,s=>+!closed(s))
     const spindle=[x,d2+.716,61.899]
     const arm=link('serviceDeck',LEVER,spindle,[.150,.045,.079],closed,drop,drop)
     arm.sweep=drop
     // Behind the handle only the hub, detent and tail turn. Leave the two
     // cartridge bails at ±129 mm on their own mounts (recovery.filter_pair).
     arm.accept=(u,v,w)=>w>-.040||Math.abs(u)<.060
     hand.lever('serviceDeck',spindle,0,1,[.056,.133],closed,d<0?'air':'recovery')
     link('serviceDeck','lime aqua',[x,d2+1.254,61.871],[.12,.023,.011],closed)
     link('serviceDeck','aqua',[x,d2+.89,61.84],[.047,.026,.012],closed)
   }
   for(const [n,z] of beds){
     // Four linked caps per repeater. Each bar lies along an open line.
     const closed=s=>!s.os.feeds['B'+n+side],across=quarter(-d,0,-1)
     for(const k of [-1,1])for(const h of [.106,-.093]){
       const y=d2+.98+h,s=z+k*.502
       link('serviceDeck','ochre aqua amber',[d*.777,y,s],[.010,.010,.050],closed,across,across).sweep=across
       hand.cap('serviceDeck',[d*.845,y,s],-d,0,.047,.064,.077,'feed:B'+n+side)
     }
     link('serviceDeck','aqua amber',[d*.776,d2+.98,z],[.012,.12,.21],closed)
   }
   // The forward bed on D1. These two levers are packed open.
   const b1=s=>!s.os.feeds['B1'+side],close=quarter(-d,0,-1)
   const empty=s=>1-Math.round(200*stock(s.os,'B1'+side))/200
   for(const k of [-1,1]){
     const hub=[d*3.724,floor+1.238,33.98+k*.3]
     link('deck',LEVER,hub,[.079,.062,.208],b1,close,close).sweep=close
     hand.lever('deck',hub,-d,0,[.086,.191],b1,'feed:B1'+side)
     // A level column and its float share one printed scale.
     const z=33.98+d*(k*.3-.024)
     link('deck','water oxide',[d*3.8085,floor+1.545,z],[.010,.128,.010],empty,(a,b,c)=>[a,-.125,c])
     link('deck','aqua amber',[d*3.804,floor+1.670,z],[.008,.006,.014],empty,(a,b,c)=>[a,b-.25,c])
   }
   link('deck','panel',[d*3.776,floor+1.2861,33.98-d*.0481],[.016,.022,.332],b1,(x,y,z)=>[x,y,z+d*.09617])
     .sweep={orbit:.068,from:.75*Math.PI,angle:-.5*Math.PI,dx:-d,dz:0}
   for(const [n,z] of axial){
     const shut=s=>!s.os.feeds['B'+n+side],pivot=[d*.880,floor+.900,z]
     link('deck','lime',[d*.874,floor+1.199,z],[.009,.013,.312],shut)
     for(const k of [-1,1])link('deck','water oxide',[d*.836,floor+1.424,z+k*.416],[.013,.188,.02],
       s=>1-Math.round(stock(s.os,'B'+n+side)*100)/100,(a,b,c)=>[a,-.1855,c])
     // The pull swings out through the aisle and parks below its pivots.
     const over=(x,y,z)=>[-x,-y,z]
     link('deck',LEVER,pivot,[.020,.095,.285],shut,over,over).sweep={axis:2,angle:d*Math.PI}
     hand.bail('deck',pivot,-d,0,.075,.102,shut,'feed:B'+n+side)
   }
   const crown=s=>!s.os.feeds['B6'+side]
   link('upper','aqua amber',[d*.849,d3+1.281,45],[.012,.115,.358],crown)
   knob('upper',[d*.8665,d3+1.271,45+d*.425],-d,0,crown,'feed:B6'+side)
   for(const [bank,z] of magazines){
     link('upper','lime',[d*.787,d3+1.011,z],[.011,.006,.64],
       s=>!!((s.pose['svc'+bank+side]??s.pose[bank])||s.os.isolated['svc'+bank+side]||bank==='aft'&&d<0&&s.order.isolate))
   }
   for(const [k,z,q] of desks){
     const off=s=>!(k==='H'?loop(s):s.os.plants[k+side])
     link('deck','lime',[11*d,floor+1.554,z+.213*q],[.82,.015,.008],off)
     link('deck','lime',[11*d-.432*q,floor+.955,z+.252*q],[.010,.004,.010],off)
     // Each selector faces its operator. The pointer on a reversed
     // desk must also turn anticlockwise in that local coordinate system.
     const turn=(x,y,z)=>[-q*y,q*x,z]
     link('deck','ink',[11*d-.776*q,floor+.944,z+.276*q],[.003,.020,.009],off,turn,turn)
     // Breakers below the desk. The trip bar swings 64° about its pivot, the
     // reset bar springs out 12 mm and the four pole lamps go dark.
     const c=Math.cos(64*Math.PI/180),n=q*Math.sin(64*Math.PI/180)
     const fall=(x,y,z)=>[x,c*y-n*z,c*z+n*y]
     link('deck','ochre steel',[11*d-.697*q,floor+.432,z+.148*q],[.180,.062,.066],off,fall,fall)
       .sweep={axis:0,angle:q*64*Math.PI/180}
     link('deck','panel',[11*d+.697*q,floor+.412,z+.154*q],[.170,.028,.018],off,(x,y,z)=>[x,y,z+.012*q])
     link('deck','lime',[11*d+.697*q,floor+.480,z+.140*q],[.17,.010,.010],off)
   }
   alarms(d).forEach((x,i)=>{
     link('deck','lime',[x*d+.082,floor+1.144,50.134],[.06,.154,.01],
       s=>i===2?!s.os.supply||s.os.branches?.[side]===false:i===3?!loop(s):i===0?!!s.os.alert:!s.os.air)
     if(!i)return
     // One isolator per cabinet, with its own lamp. The caution cabinet
     // reports faults and has nothing to isolate.
     const out=i===2?s=>!s.os.supply:i===3?s=>!loop(s):s=>!s.os.air
     knob('deck',[x*d-.118,floor+.888,50.114],0,1,out,['','air','supply','loop:'+side,'air'][i])
     link('deck','lime',[x*d+.140,floor+.888,50.1175],[.008,.014,.009],out)
   })
   link('deck','aqua',[d*.585-.094,floor+1.448,71.783],[.025,.091,.008],s=>!s.os.drive.run)
 }
}

export function bindMachinery(hull,spec,audit){
 const rig=parts(),meters=gauges(spec.deck),hand=hands(),motors=[]
 // A circuit bar in a round well. Its base is the plate behind the well.
 // The bar starts 11 mm out, above the fixed bezel, and turns on the normal.
 function knob(system,[x,y,z],dx,dz,read,action){
   const turn=quarter(dx,dz,-1)
   rig.link(system,'ochre ink',[x+dx*.0275,y,z+dz*.0275],dx?[.0185,.026,.026]:[.026,.026,.0185],read,turn,turn).sweep=turn
   hand.cap(system,[x,y,z],dx,dz,.0245,.0155,.047,action)
 }
 const panels=drawers(spec,rig.link,meters.dial,knob)
 controls(spec,rig.link,meters.dial,hand,knob)
 let display,os
 for(const obj of hull.children){
   const tag=spec.groups[obj.name]
   // A3 cartridges travel as individual objects. Their serviceDeck tag
   // controls visibility, while the fixed bulkhead owns every meter.
   if(!tag||tag.screen||tag.gate||tag.suit||tag.plug||tag.cartridge)continue
   obj.traverse(mesh=>{
     if(!mesh.isMesh)return
     rig.scan(tag.system,mesh)
     if(tag.machine&&mesh.material.emissive?.getHex()){
       const mat=mesh.material=mesh.material.clone()
       motors.push({mat,jump:tag.machine==='Jump coil',power:mat.emissiveIntensity})
     }
   })
   meters.mount(tag.system,obj)
   if(tag.system==='deck')display=drivePanel(obj,spec)
 }
 audit?.(rig.links,hand.list)
 function update(state){
   if(!state.os)return
   os=state.os
   display?.(state)
   meters.update(state)
   rig.update(state)
   for(const {mat,jump,power} of motors){
     const d=state.os.drive
     mat.emissiveIntensity=power*(jump?Number(state.environment==='warp'):d.run?Math.min(1,.2+d.g):0)
   }
 }
 // Hands first. Everything else on a station is there to be read, so a tap
 // on the casing opens the page that carries the same switch at full size.
 function pick({x,y,z},tag){
   if(tag?.gate||tag?.suit||tag?.screen)return ''
   if(tag?.cartridge)return 'filter:'+tag.cartridge
   const system=tag?.system,order=hand.order(system,x,y,z,os)
   if(order)return order
   const u=Math.abs(x),side=x<0?'P':'S',d=x<0?-1:1
   if(system==='stations'){
     // The guard, instrument, terminals and drawer open the service record.
     for(const p of panels){
       const a=x-p.x,b=z-p.z
       if(Math.abs(a*p.dz-b*p.dx)<.4&&near(a*p.dx+b*p.dz,0,.145)&&near(y,p.y,.325))return 'panel:'+p.station
     }
   }
   if(system==='serviceDeck'){
     const h=y-spec.levels.service.deck,valve=spec.sampleValve
     if(valve&&near(x,valve.hub[0],.235)&&near(y,valve.hub[1],.18)&&near(z,61.53,.13))return WATER
     if(near(u,.8,.13)&&near(h,1,.365)&&beds.some(([,s])=>near(z,s,.79)))return PLANT
     for(let i=0;i<5;i++)if(near(u,gallery(i),.56)){
       if(near(z,50.56,.26)&&near(h,.765,.745))return PLANT
       if(near(z,61.7,.28)&&near(h,.8,.58))return WATER
       if(near(z,62.49,.065)&&near(h,.945,.225))return WATER
     }
   }
   if(system==='upper'&&near(u,.805,.085)){
     if(near(y,spec.levels.upper.deck+1.281,.24)&&near(z,45,.53))return PLANT
     if(near(y,spec.levels.upper.deck+1,.4))for(const [bank,s] of magazines)if(near(z,s,.79))return 'panel:svc'+bank+side
   }
   if(system==='deck'){
     const h=y-spec.deck
     if(near(u,.9,.075)&&near(h,1.52,.329)){
       const i=lockStations.findIndex(s=>near(z,s,.286))
       if(i>=0){
         // One round key cycles each pressure threshold. The address, dial
         // and contact lamps on the same plate only report it.
         const key=i<3&&u<=.887&&Math.hypot(d*(z-lockStations[i])-.046,h-1.501)<=.0168
         return key?['gate:lift','gate:liftIn','gate:station'][i]:i<4?'panel:eva':'panel:drive'
       }
     }
     if(near(u,3.8,.17)&&near(z,33.98,.66)&&near(h,1.355,.51))return PLANT
     if(near(u,.88,.12)&&near(h,1.35,.56)&&axial.some(([,s])=>near(z,s,.6)))return PLANT
     if(stopHit(x,h,z))return 'stop'
     if(near(z,71.816,.035)&&near(h,1.51,.092)&&u<=.226)
       return z<=71.8185&&near(x,-.1216,.0795)&&near(h,1.51,.0668)?'engine':'panel:drive'
     if(near(z,71.814,.073)&&near(h,1.433,.33)&&near(u,.585,.2))return 'panel:drive'
     if(near(u,11,1.03)&&near(h,1.12,.80))for(const [k,s,q] of desks){
       const depth=(z-s)*q
       if(!near(depth,.185,.125))continue
       const hot=k==='H',action=hot?'loop:'+side:'plant:'+k+side
       const online=hot?os?.loops[side]:os?.plants[k+side]
       const key=(x-d*11)*q,proud=depth-.175
       // A reset cannot trip a live machine. Each bank of four breakers
       // answers on its common bar, and only while that bar can move.
       if(online===true&&near(key,-.697,.168)&&near(h,.463,.020)&&depth>=.180)return action
       if(online===false&&near(key,.697,.166)&&near(h,.412,.026)&&depth>=.150)return action
       // The two 32 mm square caps, 32 mm guarded isolator and
       // 40 mm selector sit proud of their fixed surrounds. The printed
       // legends, wells and telltales are inspection points.
       if(proud>=.072&&proud<=.078&&near(h,.929,.0163)){
         if(near(key,.432,.0163))return 'ack'
         if(near(key,.216,.0163)&&online===false)return action
       }
       if(online&&proud>=.059&&proud<=.070&&Math.hypot(key-.767,h-.944)<=.0163)return action
       if(proud>=.084&&proud<=.104&&Math.hypot(key+.776,h-.944)<=.0203)return action
       return PLANT
     }
     if(near(z,50.115,.05)&&near(h,1.234,.487)){
       const i=alarms(d).findIndex(a=>near(u,a,.35))
       if(i>=0)return i===0||i===3?PLANT:WATER
     }
     if(near(z,61.28,.165)&&near(h,1.336,.56)&&u>2.46&&u<7.877)return PLANT
   }
   return ''
 }
 return {update,travel:rig.travel,pick}
}

// One printed face and one needle for each instrument. Both printed scales
// and the two line legends share a small, immutable atlas. A needle is four
// vertices in the same draw, moved only when its reading changes.
const SHEET=512,ARC=2.12
const PAINT=[430,352],CAP=[486,352]
function gaugeAtlas(){
 if(typeof document==='undefined')return null
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=SHEET
 const c=canvas.getContext('2d')
 const type=size=>{c.font='600 '+size+'px "Arial Narrow",Arial,Helvetica,sans-serif'}
 c.fillStyle='#07141d';c.fillRect(0,0,SHEET,SHEET)
 c.textAlign='center';c.textBaseline='middle'
 for(const [x,unit,top] of [[0,'% FS',100],[256,'kPa',101]]){
   c.save();c.translate(x+128,128)
   c.fillStyle='#0c171e';c.fillRect(-128,-128,256,256)
   c.strokeStyle='#5f7883';c.lineWidth=2
   c.beginPath();c.arc(0,0,117,-Math.PI/2-ARC,-Math.PI/2+ARC);c.stroke()
   type(25)
   for(let v=0;v<=100;v+=5){
     const a=ARC*(2*v/top-1),long=v%20===0
     c.save();c.rotate(a)
     c.fillStyle=long?'#eef1e9':'#8ea7b1'
     c.fillRect(long?-2.5:-1.5,-116,long?5:3,long?21:12)
     c.restore()
     if(long)c.fillText(v,77*Math.sin(a),-77*Math.cos(a))
   }
   c.fillStyle='#aac5d0';type(23);c.fillText(unit,0,66)
   c.restore()
 }
 // The legend between the live graphite and water columns on the D1 spine.
 type(37)
 c.fillStyle='#ffbd83';c.fillText('◀ GRAPHITE',116,286)
 c.fillStyle='#90e6ff';c.fillText('WATER ▶',421,286)
 // A paired control on each B1 face drives both quarter-turn handles.
 c.fillStyle='#ffcc6c';type(44);c.fillText('◀ LINKED ▶',146,349)
 c.fillStyle='#f1efe4';c.fillRect(400,330,60,44)
 c.fillStyle='#45565f';c.fillRect(462,330,48,44)
 const atlas=new T.CanvasTexture(canvas)
 atlas.colorSpace=T.SRGBColorSpace
 atlas.anisotropy=4
 return atlas
}
function gauges(floor){
 const groups=new Map(),material=new T.MeshBasicMaterial({map:gaugeAtlas(),toneMapped:false})
 const circle=[[0,0]]
 for(let i=0;i<24;i++)circle.push([Math.cos(i*Math.PI/12),Math.sin(i*Math.PI/12)])
 // Tail, right shoulder, tip and left shoulder, as fractions of the face.
 const needle=[[0,-.22],[.042,0],[0,.80],[-.042,0]]
 function dial(system,[x,y,z],dx,dz,read,r=.079,unit='%'){
   if(!groups.has(system))groups.set(system,{list:[]})
   groups.get(system).list.push({x,y,z,dx,dz,read,r,cell:unit==='kPa'?384:128})
 }
 // A turned lip in the deck's own steel, 8 mm proud of the scale, so the
 // needle sits down inside a real rim. One extra draw per visible deck.
 function lips(list,obj){
   let steel
   obj.traverse(m=>{if(!steel&&m.isMesh&&/^Deck *\| *steel\b/.test(m.material?.name||''))steel=m.material})
   if(!steel)return null
   const profile=[[.006,-.014],[.006,.004],[.0035,.0078],[.0005,.0068],[-.001,0]],n=32
   const pos=[],idx=[]
   for(const a of list){
     const base=pos.length/3
     for(const [out,lift] of profile)for(let i=0;i<n;i++){
       const t=i*Math.PI*2/n,u=(a.r+out)*Math.cos(t),v=(a.r+out)*Math.sin(t)
       pos.push(a.x+a.dz*u+a.dx*lift,a.y+v,a.z-a.dx*u+a.dz*lift)
     }
     for(let j=0;j<profile.length-1;j++)for(let i=0;i<n;i++){
       const p=base+j*n+i,q=base+j*n+(i+1)%n
       idx.push(p,q,q+n,p,q+n,p+n)
     }
   }
   const geo=new T.BufferGeometry()
   geo.setIndex(idx)
   geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
   // The deck material multiplies by baked shade. These rims stand clear.
   geo.setAttribute('color',new T.BufferAttribute(new Float32Array(pos.length).fill(1),3))
   geo.computeVertexNormals()
   const mesh=new T.Mesh(geo,steel)
   mesh.name='Full-scale meter rims'
   mesh.visible=false
   obj.add(mesh)
   return mesh
 }
 function mount(system,obj){
   const group=groups.get(system)
   if(!group)return
   const pos=[],uv=[],idx=[],geo=new T.BufferGeometry()
   const ink=(x,y)=>uv.push(x/SHEET,1-y/SHEET)
   const put=(a,u,v,lift)=>pos.push(a.x+a.dz*u*a.r+a.dx*lift,a.y+v*a.r,a.z-a.dx*u*a.r+a.dz*lift)
   for(const a of group.list){
     a.base=pos.length/3
     for(const [u,v] of circle){put(a,u,v,0);ink(a.cell+124*u,128-124*v)}
     for(let i=0;i<24;i++)idx.push(a.base,a.base+i+1,a.base+(i+1)%24+1)
   }
   // These six faces share the meter atlas and draw call. Orient each
   // from the reader's side so graphite always meets the amber column.
   if(system==='deck')for(const [d] of sides){
     const plate=(x,y,z,tall,wide,right,top,bottom)=>{
       const i=pos.length/3
       for(const v of [-1,1])for(const u of [-1,1]){
         pos.push(d*x,floor+y+v*tall,z+d*u*wide)
         ink(u<0?0:right,v<0?bottom:top)
       }
       idx.push(i,i+1,i+3,i,i+3,i+2)
     }
     for(const [,z] of axial)plate(.872,1.433,z,.041,.338,512,259,317)
     // The linkage legend has its own plate between the two strokes.
     plate(3.830,1.125,33.98,.044,.192,292,323,381)
   }
   for(const a of group.list){
     // A hub cap of 7.8 mm radius covers the fixed hub on the rack gauges.
     const hub=pos.length/3,r=.0078/a.r
     for(let i=0;i<9;i++){
       const [u,v]=circle[i?3*i-2:0]
       put(a,r*u,r*v,.0062);ink(...CAP)
       if(i)idx.push(hub,hub+i,hub+i%8+1)
     }
     a.needle=pos.length/3
     for(const [u,v] of needle){put(a,u,v,.0035);ink(...PAINT)}
     idx.push(a.needle,a.needle+1,a.needle+2,a.needle,a.needle+2,a.needle+3)
   }
   geo.setIndex(idx)
   group.pos=new T.Float32BufferAttribute(pos,3)
   geo.setAttribute('position',group.pos)
   geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
   group.mesh=new T.Mesh(geo,material)
   group.mesh.name='Full-scale meters'
   group.mesh.visible=false
   group.rim=lips(group.list,obj)
   obj.add(group.mesh)
 }
 function update(state){
   const cut=state.mode==='cutaway',walk=state.mode==='walk'
   for(const [system,{mesh,rim,pos,list}] of groups){
     if(!mesh)continue
     mesh.visible=mesh.parent.visible&&(cut||walk&&(list.some(a=>
       Math.abs(state.position[0]-a.x)<5&&Math.abs(state.position[2]-a.z)<5)||
       system==='deck'&&near(state.position[2],33.98,4)||
       system==='deck'&&Math.abs(state.position[0])<3&&axial.some(([,z])=>near(state.position[2],z,6))))
     if(rim)rim.visible=mesh.visible
     if(!mesh.visible)continue
     for(const a of list){
       const n=Math.round(200*Math.min(1,Math.max(0,a.read(state))))/200
       if(a.last===n)continue
       a.last=n
       const turn=ARC*(2*n-1),c=Math.cos(turn),s=Math.sin(turn)
       for(let i=0;i<4;i++){
         const p=needle[i][0],l=needle[i][1],u=a.r*(l*s+p*c),v=a.r*(l*c-p*s)
         pos.setXYZ(a.needle+i,a.x+a.dz*u+a.dx*.0035,a.y+v,a.z-a.dx*u+a.dz*.0035)
       }
       pos.needsUpdate=true
     }
   }
 }
 return {mount,update,dial}
}

// The after ladder's fifth and sixth tread shoes leave 225 mm clear.
// Mount a single local torch control behind them, between JUMP and FIELD.
function drivePanel(root,spec){
 if(typeof document==='undefined')return ()=>{}
 const face=document.createElement('canvas')
 face.width=1280;face.height=512
 const c=face.getContext('2d'),map=new T.CanvasTexture(face)
 map.colorSpace=T.SRGBColorSpace
 c.scale(2,2);map.anisotropy=4
 const box=new T.BoxGeometry(.45,.18,.05),uv=box.attributes.uv
 // Sample the dark bezel on all faces except the operator's.
 for(let i=0;i<uv.count;i++)if(i<16||i>=20)uv.setXY(i,.005,.005)
 const screen=new T.Mesh(box,new T.MeshBasicMaterial({map,toneMapped:false}))
 screen.rotation.y=Math.PI
 screen.position.set(0,spec.deck+1.51,71.841)
 const stop=driveStop(root,spec.deck),repeat=driveRepeaters(root,spec.deck)
 screen.name='Local torch control'
 root.add(screen)
 let previousRun,previousThrust
 return state=>{
   screen.visible=state.mode==='cutaway'||state.mode==='walk'&&state.zone==='deck'&&state.position[2]>61
   stop(screen.visible,state.os?.drive.run)
   repeat(screen.visible,state.os?.drive.run)
   if(!state.os||!root.visible||!screen.visible)return
   const {run,thrust}=state.os.drive,level=thrust>0&&thrust<.1?-1:Math.round(thrust*10)
   if(run===previousRun&&level===previousThrust)return
   previousRun=run;previousThrust=level
   drawTorch(c,run,level)
   map.needsUpdate=true
 }
}
