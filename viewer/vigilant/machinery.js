import {driveStop,stopHit} from './drive-stop.js'
import {fullStock} from './plant.js'
import * as T from 'three'
import {bindSuitRacks} from './eva-visual.js'

// Coordinates are from the R15 deck, feed_station, recovery and station_faces
// drawings. Each control uses its real face, including the two sides of FEED n.
const beds=[[1,40.72],[7,42.50],[6,45],[2,47.5],[3,54.4],[4,58.92],[5,64.56],[5,68.57]]
const magazines=[['forward',47.5],['aft',54.4],['aft',58.92],['strike',64.56],['strike',68.57]]
const desks=[['F',50.156,1],['A',52.055,-1],['H',61.35,1]]
const sides=[[-1,'P'],[1,'S']]
const axial=[[7,41.06],[3,54.41],[4,58.92]]
const near=(a,b,r)=>Math.abs(a-b)<=r
const gallery=i=>1.79+i*1.176
const alarms=d=>d<0?[2.36,3.413,6.04,7.39,8.715]:[3.075,4.465,5.855,7.245,8.635]
const lockStations=[63.65,65.152,67.064,69.703,71.225]

// R15 batches the whole deck by material. Compile sparse vertex ranges once
// from the packed coordinates. No per-valve meshes or per-frame raycasts.
// Work from the original pose each time, so repeated cycles cannot drift.
function parts(){
 const index=new Map(),links=[]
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
       if(a.skipAxle&&near(y,a.y,.002))continue
       if(a.advance)p.setZ(i,z+a.advance)
       // A one-millimetre printed legend can quantize into the face.
       // Restore its offset once, before caching the reversible stroke.
       if(a.print?.material===material){
         const {dx,dz,offset}=a.print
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
 }
 function update(state){
   for(const a of links){
     const t=Number(a.read(state))
     if(a.last===t)continue
     const initial=a.last===undefined
     a.last=t
     if(initial&&!t)continue
     for(const {p,n,indices,base,turned} of a.groups){
       let j=0
       for(const i of indices){
         p.setXYZ(i,base[j]+t*(turned[j]-base[j]),base[j+1]+t*(turned[j+1]-base[j+1]),base[j+2]+t*(turned[j+2]-base[j+2]))
         j+=3
         if(a.rotate){const v=t?turned:base;n.setXYZ(i,v[j],v[j+1],v[j+2]);j+=3}
       }
       const first=indices[0],size=indices.at(-1)-first+1
       p.addUpdateRange(first*3,size*3);p.needsUpdate=true
       if(a.rotate){
         const buffer=n.data||n,stride=buffer.stride||3
         buffer.addUpdateRange(first*stride,size*stride);buffer.needsUpdate=true
       }
     }
   }
 }
 return {link,scan,update,links}
}

// Each station's drawer has a common orientation from its service socket
// to the inspection point. The engraved profiles remain test references.
function drawers(spec,link,dial){
 const access=new Map(spec.access.map(a=>[a.id,a]))
 return spec.hull.map(({station,accessPoint:[x,y,z],kind,id})=>{
   const [u,,w]=access.get(station).target
   const dx=Math.sign(u-x),dz=Math.sign(w-z),side=id.slice(-1)
   const point=(a,b,c)=>[x+dx*c+dz*a,y+b,z+dz*c-dx*a]
   const extent=(a,b,c)=>dx?[c,b,a]:[a,b,c]
   const off=s=>kind!=='anchor'&&!!(s.os.isolated[station]||station==='svcaftP'&&s.order.isolate)
   link('stations','amber',point(.02,.064,.116),extent(.012,.008,.014),s=>!s.os.isolated[station])
   link('stations','seam',point(0,.015,.12),extent(.032,.019,.003),null).print={material:'seam',dx,dz,offset:.002}
   // The lower legend is a captive shutter. First park it on the lower
   // runners, then draw the diagnostic link out to the stop.
   const stroke=s=>s.os.service?.tags[station]?.stroke||0
   const cover=link('stations','rib ink steel',point(-.15,-.156,.088),extent(.12,.020,.014),
     s=>Math.min(1,stroke(s)),(a,b,c)=>[a,b-.07,c])
   cover.print={material:'ink',dx,dz,offset:.007}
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
       }else link('stations','lime aqua amber',point(-.15,-.025,.1),extent(.137,.123,.032),dry)
     }
   }
   return {x,y,z,dx,dz,station}
 })
}

function controls(spec,link,dial){
 bindSuitRacks(spec,link,dial)
 const floor=spec.deck,d2=spec.levels.service.deck,d3=spec.levels.upper.deck
 const turnX=(x,y,z)=>[x,-z,y]
 const turnZ=(x,y,z)=>[-y,x,z]
 const stock=(o,id)=>(o.stock?.[id]??fullStock[id])/fullStock[id]
 const valve=spec.sampleValve
 if(valve)link(valve.system,valve.materials.join(' '),valve.hub,valve.extent,s=>!s.os.sample,turnZ,turnZ)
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
     dial('deck',[.865*d,floor+h-.039,z-d*.132],-d,0,transfer[i])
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
     // Matched 90° water and graphite paddles. The telescoping rubber
     // grips retract 36 mm each at the open stop for centre clearance.
     for(const k of [-1,1]){
       // The 122 mm pipe crosses its own label at S50.634. Seat both
       // the plate and lettering 25 mm further aft to clear the stem.
       link('serviceDeck','seam ink',[x+.245*k,d2+.232,50.607],[.104,.041,.024],null).advance=.025
       const turn=(x,y,z)=>[k*y,-k*x,z]
       const move=(x,y,z)=>turn(x,y<-.1?-.1+(y+.1)*.785:y,z)
       const hub=[x+.245*k,d2+.613,50.733]
       link('serviceDeck','frame lime ochre tile water oxide',hub,[.047,.277,.042],open,move,turn)
       link('serviceDeck','rubber steel',[hub[0],hub[1]-.19,hub[2]],[.047,.091,.042],open,
         (x,y,z)=>{const p=move(x,y-.19,z);p[1]+=.19;return p},turn)
     }
     link('serviceDeck','amber aqua',[x,d2+.844,50.555],[.37,.007,.014],s=>!open(s))
     // Filter pair differential, status strip and lever drop together
     // when its return manifold is taken out of service.
     const closed=s=>!(d<0?s.os.air:s.os.recovery&&s.os.sample!==false)
     if(!(i%2))dial('serviceDeck',[x+.132,d2+.906,62.45],0,-1,s=>+!closed(s))
     link('serviceDeck','ochre lime',[x,d2+.716,61.846],[.022,.081,.027],closed,turnZ,turnZ)
     link('serviceDeck','lime aqua',[x,d2+1.254,61.871],[.12,.023,.011],closed)
     link('serviceDeck','aqua',[x,d2+.89,61.84],[.047,.026,.012],closed)
   }
   for(const [n,z] of beds){
     const closed=s=>!s.os.feeds['B'+n+side]
     for(const k of [-1,1])for(const h of [.106,-.093]){
       link('serviceDeck',h>0?'aqua':'amber',[d*.777,d2+.98+h,z+k*.502],[.01,.008,.034],closed,turnX,turnX)
     }
     link('serviceDeck','aqua amber',[d*.776,d2+.98,z],[.012,.12,.21],closed)
   }
   for(const k of [-1,1]){
     const closed=s=>!s.os.feeds['B1'+side]
     link('deck','paint',[d*3.724,floor+1.238,33.98+k*.3],[.02,.019,.067],closed,turnX,turnX)
     for(let j=0;j<10;j++)link('deck','aqua amber',[d*3.789,floor+1.407+j*.023,33.98+k*.3],
       [.011,.008,.14],s=>stock(s.os,'B1'+side)<=j/10)
   }
   for(const [n,z] of axial){
     link('deck','lime',[d*.874,floor+1.199,z],[.009,.013,.312],s=>!s.os.feeds['B'+n+side])
     for(const k of [-1,1])link('deck','water oxide',[d*.836,floor+1.424,z+k*.416],[.013,.188,.02],
       s=>1-Math.round(stock(s.os,'B'+n+side)*100)/100,(a,b,c)=>[a,-.1855,c])
   }
   link('upper','aqua amber',[d*.849,d3+1.281,45],[.012,.115,.358],s=>!s.os.feeds['B6'+side])
   for(const [bank,z] of magazines){
     link('upper','lime',[d*.787,d3+1.011,z],[.011,.006,.64],
       s=>!!((s.pose['svc'+bank+side]??s.pose[bank])||s.os.isolated['svc'+bank+side]||bank==='aft'&&d<0&&s.order.isolate))
   }
   for(const [k,z,q] of desks){
     const off=s=>!(k==='H'?loop(s):s.os.plants[k+side])
     link('deck','lime',[11*d,floor+1.554,z+.222*q],[.82,.024,.009],off)
     link('deck','lime',[11*d-.432*q,floor+.955,z+.252*q],[.042,.005,.009],off)
     link('deck','lime',[11*d+.697*q,floor+.421,z+.169*q],[.16,.009,.012],off)
     link('deck','ink',[11*d-.776*q,floor+.944,z+.275*q],[.005,.073,.01],off,turnZ,turnZ)
   }
   alarms(d).forEach((x,i)=>{
     link('deck','lime',[x*d+.082,floor+1.144,50.134],[.06,.154,.01],
       s=>i===2?!s.os.supply||s.os.branches?.[side]===false:i===3?!loop(s):i===0?!!s.os.alert:!s.os.air)
   })
   link('deck','aqua',[d*.585-.094,floor+1.448,71.783],[.025,.091,.008],s=>!s.os.drive.run)
 }
}

export function bindMachinery(hull,spec,audit){
 const rig=parts(),meters=gauges(spec.deck),panels=drawers(spec,rig.link,meters.dial),motors=[]
 controls(spec,rig.link,meters.dial)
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
 audit?.(rig.links)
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
 function pick({x,y,z},tag){
   if(tag?.gate||tag?.suit||tag?.screen)return ''
   if(tag?.cartridge)return 'filter:'+tag.cartridge
   const u=Math.abs(x),side=x<0?'P':'S',d=x<0?-1:1
   if(tag?.system==='stations'){
     for(const p of panels){
       const a=x-p.x,b=z-p.z,left=Math.abs(a*p.dz-b*p.dx),depth=a*p.dx+b*p.dz
       if(left>=.4||Math.abs(depth)>.127||!near(y,p.y,.325))continue
       // A hit on the guard, the instrument or the terminal opens the
       // instrument record. Only the exposed face of ISO can change state.
       const paddle=left<=.0326&&near(y,p.y+.006,.0401)&&depth>=.118
       return (paddle?'service:':'panel:')+p.station
     }
   }
   if(tag?.system==='serviceDeck'){
     const h=y-spec.levels.service.deck
     const valve=spec.sampleValve
     if(valve){
       const [u,v,w]=valve.hub,[a,b,c]=valve.extent,closed=os?.sample===false
       if(near(x,u,closed?b:a)&&near(y,v,closed?a:b)&&near(z,w,c))return valve.command
     }
     if(near(u,.8,.13)&&near(h,1,.365))for(const [n,s] of beds)if(near(z,s,.79))return 'feed:B'+n+side
     for(let i=0;i<5;i++)if(near(u,gallery(i),.53)){
       if(near(z,50.59,.225)&&near(h,.8,.69))return 'feed:B'+(i+1)+side
       if(near(z,61.7,.19)&&near(h,.8,.58))return d<0?'air':'recovery'
       if(near(z,62.49,.065)&&near(h,.945,.225))return 'panel:water'
     }
   }
   if(tag?.system==='upper'&&near(u,.805,.085)){
     if(near(y,spec.levels.upper.deck+1.281,.24)&&near(z,45,.53))return 'feed:B6'+side
     if(near(y,spec.levels.upper.deck+1,.4))for(const [bank,s] of magazines)if(near(z,s,.79))return 'panel:svc'+bank+side
   }
   if(tag?.system==='deck'){
     const h=y-spec.deck
     if(near(u,.9,.075)&&near(h,1.52,.329)){
       const i=lockStations.findIndex(s=>near(z,s,.286))
       if(i>=0)return ['gate:lift','gate:liftIn','gate:station','panel:eva','panel:drive'][i]
     }
     if(near(u,3.8,.13)&&near(z,33.98,.72)&&near(h,1.37,.8))return 'feed:B1'+side
     if(near(u,.88,.105)&&near(h,1.37,.525))for(const [n,s] of axial)if(near(z,s,.58))return 'feed:B'+n+side
     if(stopHit(x,h,z))return 'stop'
     if(near(z,71.816,.035)&&near(h,1.51,.092)&&u<=.226)return x<-.042?'engine':'panel:drive'
     if(near(z,71.814,.073)&&near(h,1.433,.33)&&near(u,.585,.2))return 'panel:drive'
     if(near(u,11,1.03)&&near(h,1.135,.776)){
       for(const [k,s,q] of desks)if(near(z,s+.19*q,.115)){
         const key=(x-d*11)*q,hot=k==='H',action=hot?'loop:'+side:'plant:'+k+side
         const online=hot?os?.loops[side]:os?.plants[k+side]
         // A reset cannot trip a live machine. Treat the bank of four
         // breakers as one, preserving the trip/reset direction.
         if(near(h,.45,.124)&&near(Math.abs(key),.697,.218))
           return online===(key<0)?action:'panel:power'
         if(near(h,.93,.086)){
           if(near(key,.432,.095))return 'ack'
           if(near(key,.216,.095))return online===false?action:'panel:power'
           if(near(key,.767,.095))return online?action:'panel:power'
           if(near(key,-.776,.115))return action
         }
         return 'panel:power'
       }
     }
     if(near(z,50.115,.046)&&near(h,1.234,.487)){
       const i=alarms(d).findIndex(a=>near(u,a,.35))
       if(i>=0)return ['panel:power','air','supply','loop:'+side,'air'][i]
     }
     if(near(z,61.28,.165)&&near(h,1.336,.56)&&u>2.46&&u<7.877)return 'loop:'+side
   }
   return ''
 }
 return {update,pick}
}
// Retain the round bezels and replace their baked full-scale numbers.
// One small, immutable atlas covers 0–100. Only UVs on nearby gauges
// change, batched into a single draw per visible deck or service group.
function gaugeAtlas(){
 if(typeof document==='undefined')return null
 const canvas=document.createElement('canvas')
 canvas.width=704;canvas.height=704
 const c=canvas.getContext('2d')
 c.fillStyle='#07141d';c.fillRect(0,0,704,704)
 c.textAlign='center'
 for(let n=0;n<=100;n++){
   const x=n%11*64+32,y=Math.floor(n/11)*64+32
   for(let i=0;i<17;i++){
     const a=(i-8)*.265
     c.fillStyle=n>0&&i<=Math.round(n*.16)?'#76eada':'#274654'
     c.fillRect(x+24*Math.sin(a)-1.5,y-24*Math.cos(a)-1.5,3,3)
   }
   c.fillStyle='#e6f7ff';c.font='bold 20px monospace';c.fillText(n,x,y+6)
   c.fillStyle='#aac5d6';c.font='bold 9px monospace';c.fillText('% FS',x,y+19)
 }
 // The last row ends at dial 100. Use its spare space for the common
 // legend between the live graphite and water columns on the D1 spine.
 c.font='bold 37px monospace'
 c.fillStyle='#ffbd83';c.fillText('◀ GRAPHITE',266,621)
 c.fillStyle='#90e6ff';c.fillText('WATER ▶',571,621)
 // A paired control on each B1 face drives both quarter-turn handles.
 c.fillStyle='#ffcc6c';c.font='bold 45px monospace';c.fillText('◀ LINKED ▶',352,689)
 const atlas=new T.CanvasTexture(canvas)
 atlas.colorSpace=T.SRGBColorSpace
 return atlas
}
function gauges(floor){
 const groups=new Map(),material=new T.MeshBasicMaterial({map:gaugeAtlas(),toneMapped:false})
 const circle=[[0,0]]
 for(let i=0;i<24;i++)circle.push([Math.cos(i*Math.PI/12),Math.sin(i*Math.PI/12)])
 function dial(system,[x,y,z],dx,dz,read,r=.079){
   if(!groups.has(system))groups.set(system,{list:[]})
   groups.get(system).list.push({x,y,z,dx,dz,read,r})
 }
 function mount(system,obj){
   const group=groups.get(system)
   if(!group)return
   const pos=[],idx=[],geo=new T.BufferGeometry()
   for(const a of group.list){
     a.base=pos.length/3
     for(const [u,v] of circle)pos.push(a.x+a.dz*u*a.r,a.y+v*a.r,a.z-a.dx*u*a.r)
     for(let i=0;i<24;i++)idx.push(a.base,a.base+i+1,a.base+(i+1)%24+1)
   }
   // These six faces share the meter atlas and draw call. Orient each
   // from the reader's side so graphite always meets the amber column.
   const first=pos.length/3
   if(system==='deck')for(const [d] of sides)for(const [,z] of axial){
     const i=pos.length/3
     for(const v of [-1,1])for(const u of [-1,1])
       pos.push(d*.872,floor+1.433+v*.041,z+d*u*.338)
     idx.push(i,i+1,i+3,i,i+3,i+2)
   }
   // Place the linkage legend between the B1 hubs, clear of both strokes.
   const linked=pos.length/3
   if(system==='deck')for(const [d] of sides){
     const i=pos.length/3
     for(const v of [-1,1])for(const u of [-1,1])
       pos.push(d*3.766,floor+1.238+v*.044,33.98+d*u*.192)
     idx.push(i,i+1,i+3,i,i+3,i+2)
   }
   geo.setIndex(idx)
   geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
   group.uv=new T.BufferAttribute(new Float32Array(pos.length/3*2),2)
   for(let i=first;i<pos.length/3;i++){
     const corner=(i-first)%4
     const x=i<linked?(corner%2?662:150):(corner%2?498:206)
     const y=i<linked?576:640
     group.uv.setXY(i,x/704,1-(y+(corner<2?61:3))/704)
   }
   geo.setAttribute('uv',group.uv)
   group.mesh=new T.Mesh(geo,material)
   group.mesh.name='Full-scale meters'
   group.mesh.visible=false
   obj.add(group.mesh)
 }
 function update(state){
   const cut=state.mode==='cutaway',walk=state.mode==='walk'
   for(const [system,{mesh,uv,list}] of groups){
     if(!mesh)continue
     mesh.visible=mesh.parent.visible&&(cut||walk&&(list.some(a=>
       Math.abs(state.position[0]-a.x)<5&&Math.abs(state.position[2]-a.z)<5)||
       system==='deck'&&near(state.position[2],33.98,4)||
       system==='deck'&&Math.abs(state.position[0])<3&&axial.some(([,z])=>near(state.position[2],z,6))))
     if(!mesh.visible)continue
     for(const a of list){
       const n=Math.round(100*Math.min(1,Math.max(0,a.read(state))))
       if(a.last===n)continue
       a.last=n
       const x=n%11+.5,y=Math.floor(n/11)+.5
       circle.forEach(([u,v],i)=>uv.setXY(a.base+i,(x+.47*u)/11,1-(y-.47*v)/11))
       uv.needsUpdate=true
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
 face.width=640;face.height=256
 const c=face.getContext('2d'),map=new T.CanvasTexture(face)
 map.colorSpace=T.SRGBColorSpace
 const box=new T.BoxGeometry(.45,.18,.05),uv=box.attributes.uv
 // Sample the dark bezel on all faces except the operator's.
 for(let i=0;i<uv.count;i++)if(i<16||i>=20)uv.setXY(i,.005,.005)
 const screen=new T.Mesh(box,new T.MeshBasicMaterial({map,toneMapped:false}))
 screen.rotation.y=Math.PI
 screen.position.set(0,spec.deck+1.51,71.841)
 const stop=driveStop(root,spec.deck)
 screen.name='Local torch control'
 root.add(screen)
 let previousRun,previousThrust
 return state=>{
   screen.visible=state.mode==='cutaway'||state.mode==='walk'&&state.zone==='deck'&&state.position[2]>61
   stop(screen.visible,state.os?.drive.run)
   if(!state.os||!root.visible||!screen.visible)return
   const {run,thrust}=state.os.drive,level=thrust>0&&thrust<.1?-1:Math.round(thrust*10)
   if(run===previousRun&&level===previousThrust)return
   previousRun=run;previousThrust=level
   c.fillStyle='#172532';c.fillRect(0,0,640,256)
   c.fillStyle='#061018';c.fillRect(12,12,616,232)
   c.fillStyle='#b3cdd7';c.font='bold 46px sans-serif';c.fillText('TORCHES',38,77)
   c.fillStyle=run?'#72f4da':'#ffbd62';c.font='bold 66px sans-serif'
   c.fillText(!run?'OFFLINE':thrust>0?'FIRING':'IDLE',36,151)
   c.fillStyle='#e5f5fc';c.font='bold 46px monospace';c.fillText((level<0?'<0.1':(level/10).toFixed(1))+' MN',38,213)
   c.fillStyle=run?'#ff9777':'#72f4da';c.fillRect(380,33,226,190)
   c.fillStyle=run?'#6c251e':'#0a403b';c.fillRect(386,39,214,178)
   c.fillStyle='#fff6ec';c.font='bold 57px sans-serif';c.textAlign='center'
   c.fillText(run?'STOP':'START',493,149);c.textAlign='left'
   map.needsUpdate=true
 }
}
