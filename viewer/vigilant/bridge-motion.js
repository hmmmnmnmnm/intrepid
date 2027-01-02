import {fitCockpit} from './cockpit-fit.js'
import {throttle as settings} from './bridge.js'
import {bindThrustDisplay} from './thrust-pod.js'
import {bindGripFrame,bindOwners,bridgeControls,thrustUnit,throttleTravel,stick as gimbal} from './bridge-layout.js'

const degrees=Math.PI/180
const rakeUp=Math.sin(gimbal.rake),rakeAft=Math.cos(gimbal.rake)

// The export merges all six consoles into a single assembly by material.
// These envelopes select the moving solids in the same frame as the picks.
// Dimensions are half extents in mm, about the point of each control or an
// offset to its right, up and aft. Every envelope stops short of the tray
// below the well, which shares a dark finish with some of the moving parts.
function solids(a,add){
 const {kind,label,area,seat}=a
 const pod=area==='voice'||area==='tactical'
 if(kind==='dial'){
   // All fourteen grips share one size. The index ring, its marks and the
   // two stops lie beyond this radius and stay fixed.
   add('carbon steel seam amber',22.4,25.9,22.4,'dial')
 }else if(area==='thrust'){
   // Include the whole plunger and allow for packed coordinate rounding.
   add(thrustUnit.material.replace(/^Deck \| /,''),a.w*1000+.5,10.1,a.d*1000+.5,'press',thrustUnit.travel*1000)
 }else if(pod){
   add('frame ink seam',12.6,11.6,10.6,'press',3)
   if(label==='BRG'||label==='ACK')add('lime',5,2,1.6,'lamp',0,[0,0,-5.2])
 }else if(kind==='rocker')add('frame ink',14.8,10,16.8,'rocker',5.5*degrees)
 else if(area==='strip')add('aqua',6,2,2,'contact',0,[0,0,36])
 else if(area==='port'){
   // Arms and pawls reach down through the gate. The grip stays above it.
   add('steel',55.5,95.5,18.5,'throttle')
   add('carbon ochre seam',55.5,20.5,20,'throttle',0,[0,-19,0])
 }else if(area==='starboard'){
   if(label==='STICK')add('carbon frame rib seam steel',31,109.3,43,'grip',0,[0,-107.3,7.5])
   else if(label==='THUMB')add('rubber',8.5,14,18,'button',3)
   else if(label==='TRIM')add('tape',6,8,10,'button',2)
   else add('ochre',6.5,21,15,'trigger',8*degrees)
 }else if(seat==='captain'&&area==='right'){
   if(label==='RELEASE')add('ochre seam',23,14.6,17,'press',4.5)
   else{
     add('panel seam',15.6,12.6,12.6,'press',4)
     add('aqua',4.2,2,3.2,'state',4,[0,0,-4.8])
   }
 }else{
   add('frame ink seam',15.6,11.6,12.6,'press',3)
   add('aqua',6.2,2,1.6,'state',3,[0,0,-6.24])
 }
}

// Key lamps report a latched state that the ship really holds. Momentary
// keys light only while they are down. Pickets count as out at full travel.
const latches=[
 ['pilot.left.HOLD',(s,b)=>b.hold],
 ['pilot.right.RCS',(s,b)=>b.rcs],
 ['captain.left.WING',s=>s.pose?.picketP===1&&s.pose?.picketS===1],
 ['captain.right.HOLD',s=>s.order?.hold],
 ['sensor.left.LOCK',(s,b)=>b.lock],
 ['operations.left.PORT',s=>s.pose?.picketP===1],
 ['operations.left.STBD',s=>s.pose?.picketS===1]
]
const latchBit=new Map(latches.map(([id],i)=>[id,1<<i]))
function latched(s,b){
 let bits=0
 for(let i=0;i<latches.length;i++)if(latches[i][1](s,b))bits|=1<<i
 return bits
}

// Each wing has three annunciators beside its keys, from the glass towards
// the operator. Each lit face retracts 4 mm beneath a dark lens. Caution is
// exported retracted. Survey them from the encoder on the same wing.
function indicators(){
 const lamps=[]
 for(const a of bridgeControls){
   if(a.kind!=='dial'||a.area!=='left'&&a.area!=='right')continue
   const {c,s,seat,point:[x,y,z]}=a
   const wide=seat==='captain'||seat==='navigation'
   const u=(wide ? .2008 : .17335)*(a.area==='left'?-1:1)
   for(const [j,type] of ['power','activity','warning'].entries()){
     const v=.061+j*.016
     lamps.push({seat,point:[x+c*u+s*v,y-.0148,z+c*v-s*u],c,s,type})
   }
 }
 return lamps
}

// Offsets from a control to the centre that it turns or leans about.
function centre(a,type){
 const [,h,v]=a.local||[]
 if(type==='rocker')return [-.0043,a.label==='FWD'?.0165:-.0165]
 if(type==='trigger')return [gimbal.h+gimbal.pin[0]-h,gimbal.v+gimbal.pin[1]-v]
}

function register(hull,spec){
 const parts=[],bins=new Map()
 // Coarse space and material bins limit the one-time vertex scan.
 const cell=(x,z)=>Math.floor(8*x)+128*Math.floor(8*z)
 const node=hull.children.find(n=>spec.groups[n.name]?.system==='consoles')
 const engrave=fitCockpit(node)
 for(const a of [...bridgeControls,...indicators()]){
   const [x,,z]=a.point
   function add(materials,w,h,d,type,k=0,offset=[0,0,0]){
     const part={a,type,k,w:w/1000,h:h/1000,d:d/1000,offset:offset.map(n=>n/1000),groups:[],
       pivot:centre(a,type),value:type==='lamp'?a:+(type==='state'),shift:0}
     // The stick and its three switches lean together about the boot.
     if(a.area==='starboard'&&a.seat==='pilot')
       part.lean=[a.local[0]-gimbal.u,a.local[1]-gimbal.h,a.local[2]-gimbal.v]
     if(type==='rocker')part.pair=['FWD','AFT'].map(end=>a.seat+'.'+a.area+'.'+end)
     parts.push(part)
     for(const name of materials.split(' ')){
       if(!bins.has(name))bins.set(name,new Map())
       const map=bins.get(name),key=cell(x,z)
       for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
         const bin=key+i+128*j
         if(!map.has(bin))map.set(bin,[])
         map.get(bin).push(part)
       }
     }
   }
   if(a.type)add({power:'lime',activity:'aqua',warning:'amber'}[a.type],5.2,2.4,2,a.type,4,[0,a.type==='warning'?-4:0,0])
   else solids(a,add)
 }
 node.traverse(m=>{
   if(!m.isMesh||m.userData.seatTrim||m.userData.passive)return
   const map=bins.get(m.material.name.replace(/^Deck *\| */,'').split('.')[0])
   if(!map)return
   const {position:p,normal:n}=m.geometry.attributes,groups=new Map()
   for(let i=0;i<p.count;i++){
     const x=p.getX(i),z=p.getZ(i),candidates=map.get(cell(x,z))
     if(!candidates)continue
     const y=p.getY(i)
     for(const part of candidates){
       const {a:{c,s,point},type,offset}=part
       const h=y-point[1]
       if(Math.abs(h-offset[1])>part.h)continue
       const dx=x-point[0],dz=z-point[2],u=c*dx-s*dz,v=s*dx+c*dz
       if(Math.abs(u-offset[0])>part.w||Math.abs(v-offset[2])>part.d)continue
       if(type==='dial'&&u*u+v*v>part.w**2)continue
       if(!groups.has(part)){
         const group={p,n,indices:[],base:[]}
         groups.set(part,group);part.groups.push(group)
       }
       const {indices,base}=groups.get(part)
       indices.push(i);base.push(u,h,v)
       if(type==='dial'){
         const nx=n.getX(i),nz=n.getZ(i)
         base.push(c*nx-s*nz,n.getY(i),s*nx+c*nz)
       }
       break // Thumb switches take precedence over the grip.
     }
   }
 })
 bindThrustDisplay(node.children.find(m=>m.material?.name===thrustUnit.material),engrave)
 return {parts,node}
}

// Whether a point lies on one triangle of a live buffer, to within 5 µm.
function touches(p,a,b,c,x,y,z){
 const ax=p.getX(a),ay=p.getY(a),az=p.getZ(a)
 const ux=p.getX(b)-ax,uy=p.getY(b)-ay,uz=p.getZ(b)-az
 const vx=p.getX(c)-ax,vy=p.getY(c)-ay,vz=p.getZ(c)-az
 const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx
 const nn=nx*nx+ny*ny+nz*nz
 if(!(nn>1e-22))return false
 const wx=x-ax,wy=y-ay,wz=z-az
 const lift=wx*nx+wy*ny+wz*nz,slack=25e-12*nn
 if(lift*lift>slack)return false
 // Weights of the second and third corners, both scaled by nn. Compare
 // each shortfall with the length of the edge it crosses.
 const beta=(wy*vz-wz*vy)*nx+(wz*vx-wx*vz)*ny+(wx*vy-wy*vx)*nz
 const gamma=(uy*wz-uz*wy)*nx+(uz*wx-ux*wz)*ny+(ux*wy-uy*wx)*nz
 const alpha=nn-beta-gamma
 return !(beta<0&&beta*beta>slack*(vx*vx+vy*vy+vz*vz)||
          gamma<0&&gamma*gamma>slack*(ux*ux+uy*uy+uz*uz)||
          alpha<0&&alpha*alpha>slack*((vx-ux)**2+(vy-uy)**2+(vz-uz)**2))
}

// Picking asks which solid owns the triangle under the pointer. The survey
// above is the only record of that. Every vertex of the fitted assembly is
// part of one moving solid, a fixed casting or a passive fitting. A lamp that
// rides on a key answers for the key it is on. Annunciators give no orders.
function ownership(node,parts){
 const tables=new Map()
 node.traverse(m=>{
   if(m.isMesh)tables.set(m.geometry.attributes.position,m.userData.seatTrim||m.userData.passive?false:null)
 })
 parts.forEach((part,number)=>{
   for(const {p,indices} of part.groups){
     let table=tables.get(p)
     if(!table)tables.set(p,table=new Uint16Array(p.count))
     for(const i of indices)table[i]=number+1
   }
 })
 function owner(p,i){
   const table=tables.get(p)
   if(!table)return table
   const part=parts[table[i]-1]
   if(!part)return null
   const control=part.type==='lamp'?part.value:part.a
   return control.id?control:false
 }
 // A caller with only the contact point must get the same answer. List the
 // triangles of each moving solid on first use and test them where they are
 // now. Fixed faces are not listed, so a point on one finds nothing.
 let faces
 function collect(){
   faces=parts.map(()=>[])
   const add=(number,p,a,b,c)=>{
     const runs=faces[number-1]
     let run=runs.at(-1)
     if(run?.p!==p)runs.push(run={p,corners:[]})
     run.corners.push(a,b,c)
   }
   const seen=new Set()
   node.traverse(m=>{
     if(!m.isMesh)return
     const p=m.geometry.attributes.position,table=tables.get(p)
     if(!table||seen.has(p))return
     seen.add(p)
     const index=m.geometry.index?.array,count=index?index.length:p.count
     for(let t=0;t+2<count;t+=3){
       const a=index?index[t]:t,b=index?index[t+1]:t+1,c=index?index[t+2]:t+2
       const i=table[a],j=table[b],k=table[c]
       if(i)add(i,p,a,b,c)
       if(j&&j!==i)add(j,p,a,b,c)
       if(k&&k!==i&&k!==j)add(k,p,a,b,c)
     }
   })
 }
 const found=[null,0,0,0]
 function locate(x,y,z){
   if(!faces)collect()
   for(let number=0;number<parts.length;number++){
     // No solid reaches 300 mm from its control, at any lean or detent.
     const [u,h,v]=parts[number].a.point
     if((x-u)**2+(y-h)**2+(z-v)**2>.09)continue
     for(const {p,corners} of faces[number])for(let t=0;t<corners.length;t+=3){
       if(!touches(p,corners[t],corners[t+1],corners[t+2],x,y,z))continue
       found[0]=p;found[1]=corners[t];found[2]=corners[t+1];found[3]=corners[t+2]
       return found
     }
   }
 }
 return {owner,locate}
}

// Always reconstruct from the rest pose. No new meshes, draw calls or
// per-frame buffers. Only dirty the affected part of each GLB attribute.
function upload(attr,indices){
 const buffer=attr.data||attr,stride=buffer.stride||3
 buffer.addUpdateRange(indices[0]*stride,(indices.at(-1)-indices[0]+1)*stride)
 buffer.needsUpdate=true
}
// Pitch, bank and twist of the last stick input. Positive is forward, to
// starboard and clockwise from above, the same senses as the flight keys.
const stickInput={KeyW:[1,0,0],KeyS:[-1,0,0],KeyE:[0,1,0],KeyQ:[0,-1,0],KeyD:[0,0,1],KeyA:[0,0,-1]}
const stickAxis={pitch:'KeyW',bank:'KeyE',yaw:'KeyD'}
const out=[0,0,0]
function tilt(origin,input,amount,x,y,z){
 const u=x+origin[0],h=y+origin[1],v=z+origin[2]
 // The foot of the bellows is clamped. Its folds take up the movement.
 const reach=amount*Math.min(1,Math.max(0,(h-.004)/.022))
 const pitch=input[0]*6*degrees*reach,bank=input[1]*6*degrees*reach,twist=input[2]*11*degrees*reach
 const a=u*Math.cos(twist)-v*Math.sin(twist),b=v*Math.cos(twist)+u*Math.sin(twist)
 const up=h*Math.cos(pitch)+b*Math.sin(pitch)
 out[0]=a*Math.cos(bank)+up*Math.sin(bank)-origin[0]
 out[1]=up*Math.cos(bank)-a*Math.sin(bank)-origin[1]
 out[2]=b*Math.cos(pitch)-h*Math.sin(pitch)-origin[2]
}
function pose(part,value,shift=0,input=stickInput.KeyW){
 const {a:{c,s,point},type,k,groups,pivot,lean,offset}=part
 const turn=type==='dial',hinge=type==='rocker'||type==='trigger'
 const angle=turn?value*Math.PI/5:hinge?value*k:0
 const co=Math.cos(angle),si=Math.sin(angle),stroke=k/1000
 for(const {p,n,base,indices} of groups){
   let j=0
   for(const i of indices){
     const u=base[j++],h=base[j++],v=base[j++]
     let x=u,y=h,z=v
     if(turn){
       x=u*co-v*si;z=v*co+u*si
       const nx=base[j++],ny=base[j++],nz=base[j++]
       const r=co*nx-si*nz,t=si*nx+co*nz
       const scale=value?1/Math.sqrt(r*r+ny*ny+t*t):1
       n.setXYZ(i,(c*r+s*t)*scale,ny*scale,(c*t-s*r)*scale)
     }else if(hinge){
       // Turn about a transverse pin. A positive angle dips the forward end
       // of a rocker and draws the foot of the trigger aft.
       const up=h-pivot[0],aft=v-pivot[1]
       y=pivot[0]+up*co+aft*si
       z=pivot[1]+aft*co-up*si
     }else if(type==='lamp'){
       x+=value.point[0]-point[0];z+=value.point[2]-point[2]
       y+=shift
     }else if(type==='contact'){
       // Capacitive pads have no key travel. Illuminate a wider contact line.
       x+=value*u*4
       z+=value*(v-offset[2])*2
     }else if(type==='warning')y+=value*stroke
     else if(type==='power'||type==='activity')y-=value*stroke
     else if(type==='state')y-=shift*stroke+(1-value)*.003
     else if(type==='press')y-=value*stroke
     else if(type==='throttle')z-=throttleTravel*value
     else if(type==='button'){
       // Both thumb switches travel square to their raked face.
       y-=value*stroke*rakeUp
       z-=value*stroke*rakeAft
     }
     if(lean&&shift){
       tilt(lean,input,shift,x,y,z)
       x=out[0];y=out[1];z=out[2]
     }
     p.setXYZ(i,point[0]+c*x+s*z,point[1]+y,point[2]+c*z-s*x)
   }
   upload(p,indices)
   if(turn)upload(n,indices)
 }
}

const pods=new Map(bridgeControls.filter(a=>a.area==='voice'||a.area==='tactical').map(a=>[a.area+a.label,a]))
export function bindBridge(hull,spec,state,audit){
 const {parts,node}=register(hull,spec)
 audit?.(parts)
 let serial=-1,throttle=-1,voice,tactical,time=0,power,warning,lit=-1,input=stickInput.KeyW
 // Hover and click must follow the moving thumb, barrel and brake. Each
 // pulse uses exactly one rotation, so its negative gives the inverse on
 // the rigid head. Leave the flexible boot and neighbouring hardware alone.
 const grip=parts.find(p=>p.type==='grip')
 const {point:[px,py,pz],c,s}=grip.a
 function gripFrame(x,y,z){
   const h=y-py
   if(!grip.shift||h<-.14||h>.03)return
   const dx=x-px,dz=z-pz,u=dx*c-dz*s,v=dx*s+dz*c
   if(Math.abs(u)>.065||Math.abs(v)>.080)return
   tilt(grip.lean,input,-grip.shift,u,h,v)
   const a=out[0],b=out[2]
   out[0]=px+c*a+s*b
   out[1]+=py
   out[2]=pz+c*b-s*a
   return out
 }
 bindGripFrame(spec.groups[node.name],gripFrame)
 bindGripFrame(node.userData,gripFrame)
 // From here on a pick answers to the solid that owns its triangle. The
 // exported regions remain for the pads and for a model with no motion.
 const {owner,locate}=ownership(node,parts)
 bindOwners(spec.groups[node.name],owner,locate)
 bindOwners(node.userData,owner,locate)
 return function updateBridge(dt){
   const {bridge:b,drive,units,alert,trip}=state.os
   if(!b)return false
   const mains=units>0,caution=!!(alert||trip),held=latched(state,b)
   if(serial===b.serial&&throttle===drive.setting&&voice===b.voice&&tactical===b.tactical&&
      power===mains&&warning===caution&&lit===held&&!time)return false
   power=mains;warning=caution;lit=held
   const moved=b.last==='pilot.starboard.STICK'
   let redirected=false
   if(serial!==b.serial&&b.last){
     time=.18
     if(moved){
       const next=stickInput[b.pulse?.code||stickAxis[b.axis]]||stickInput.KeyW
       redirected=next!==input
       input=next
     }
   }else time=Math.max(0,time-dt)
   serial=b.serial;throttle=drive.setting;voice=b.voice;tactical=b.tactical
   const press=Math.min(1,time/.10)
   const stick=moved?press:0
   let changed=false
   for(const part of parts){
     const {a,type}=part
     const own=a.id===b.last?press:0
     let value=own,shift=0
     if(type==='power')value=+!power
     else if(type==='activity')value=+(time<=0||!b.last.startsWith(a.seat+'.'))
     else if(type==='warning')value=+warning
     else if(type==='dial')value=b.dials[a.id]||0
     else if(type==='throttle')value=Math.max(0,settings.indexOf(throttle))/(settings.length-1)
     else if(type==='rocker')value=(b.last===part.pair[0]?press:0)-(b.last===part.pair[1]?press:0)
     else if(type==='state'){
       value=+(power&&(own>0||(held&(latchBit.get(a.id)||0))>0));shift=own
     }else if(type==='lamp'){
       value=pods.get(a.area+b[a.area])||a
       if(value.id===b.last)shift=-.003*press
     }
     if(part.lean)shift=stick
     if(value===part.value&&shift===part.shift&&!(redirected&&part.lean))continue
     part.value=value;part.shift=shift
     pose(part,value,shift,input)
     changed=true
   }
   return changed
 }
}
