import {throttle as settings} from './bridge.js'
import {bindThrustDisplay} from './thrust-pod.js'
import {bridgeControls,thrustUnit} from './bridge-layout.js'

// The export merges all six consoles into a single assembly by material.
// These envelopes select the moving solids in the same frame as the picks.
// Dimensions are in mm, relative to the top centre of each control.
function solids(a,add){
 const {kind,label,area}=a
 const pod=area==='voice'||area==='tactical'
 if(kind==='dial'){
   // Keep the collar and engraved scale still. The desk casting is scaled
   // across the seat, so turn the knurling in its original circular frame.
   if(pod)add('frame seam tile amber',23,21,23,'dial',1)
   else add('rib steel frame seam amber',33,36,41,'dial',.8)
 }else if(area==='thrust'){
   // Include the whole plunger and allow for packed coordinate rounding.
   add(thrustUnit.material.replace(/^Deck \| /,''),a.w*1000+.5,10.1,a.d*1000+.5,'press',thrustUnit.travel*1000)
 }else if(pod){
   add('frame ink steel',15.5,11,15,'press',3)
   if(label==='BRG'||label==='ACK')add('lime',10,2,10,'lamp')
 }else if(kind==='rocker')add('frame steel',28,12,24.5,'press',4)
 else if(area==='strip')add('aqua lime',23,2,3,'contact',46)
 else if(area==='port'){
   add('steel',30,120,12,'throttle')
   add('frame rubber ochre',69,63,33,'throttle')
 }else if(area==='starboard'){
   if(label==='STICK'){
     add('steel',32,185,55,'grip')
     add('tile rubber',45,160,70,'grip')
   }else if(label==='THUMB')add('rubber',17,14,14,'button',-3)
   else if(label==='TRIM')add('tape',9,9,11,'button',-2)
   else add('ochre',14,18,19,'button',3)
 }else if(a.seat==='captain'&&area==='right'){
   if(label==='RELEASE')add('ochre seam',30,16,28,'press',4.5)
   else add('frame ink ice',23,22,28,'press',4.5)
 }else add('aqua',13,1,3,'contact',-15)
}

// Each wing has three annunciators, from the glass towards the operator.
// Keep the green and cyan caps. The warning position is bare steel, so
// batch one illuminated face per position with the existing amber marks.
function indicators(node){
 const lenses=bridgeControls.filter(a=>a.kind==='dial'&&(a.area==='left'||a.area==='right'))
 const amber=node.children.find(m=>m.material?.name==='Deck | amber').geometry
 const {position,normal}=amber.attributes
 const count=position.count+4*lenses.length
 const Attribute=position.constructor
 const p=new Attribute(new Float32Array(3*count),3)
 const n=new Attribute(new Int16Array(3*count),3,true)
 p.array.set(position.array)
 for(let i=0;i<position.count;i++)n.setXYZ(i,normal.getX(i),normal.getY(i),normal.getZ(i))
 const index=Array.from(amber.index.array)
 const lamps=[]
 let i=position.count
 for(const a of lenses){
   const {c,s,seat,point:[x,y,z]}=a
   const wide=seat==='captain'||seat==='navigation'
   const u=(wide ? .2008 : .17335)*(a.area==='left'?-1:1)
   for(const [j,type] of ['power','activity','warning'].entries()){
     const v=.030+j*.032
     const point=[x+c*u+s*v,y-.042,z+c*v-s*u]
     lamps.push({seat,point,c,s,type})
     if(type!=='warning')continue
     const w=wide ? .013 : .0048
     index.push(i,i+1,i+2,i,i+2,i+3)
     for(const [r,t] of [[-w,-.0029],[-w,.0029],[w,.0029],[w,-.0029]]){
       p.setXYZ(i,point[0]+c*r+s*t,point[1]-.002,point[2]+c*t-s*r)
       n.setXYZ(i++,0,1,0)
     }
   }
 }
 amber.setAttribute('position',p);amber.setAttribute('normal',n);amber.setIndex(index)
 amber.computeBoundingBox();amber.computeBoundingSphere()
 return lamps
}

function register(hull,spec){
 const parts=[],bins=new Map()
 // Coarse space and material bins limit the one-time vertex scan.
 const cell=(x,z)=>Math.floor(8*x)+128*Math.floor(8*z)
 const node=hull.children.find(n=>spec.groups[n.name]?.system==='consoles')
 for(const a of [...bridgeControls,...indicators(node)]){
   const [x,,z]=a.point
   function add(materials,w,h,d,type,k){
     const part={a,type,k,w:w/1000,h:h/1000,d:d/1000,groups:[],value:type==='lamp'?a:0,shift:0}
     parts.push(part)
     for(const name of materials.split(' ')){
       if(!bins.has(name))bins.set(name,new Map())
       const map=bins.get(name),centre=cell(x,z)
       for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
         const key=centre+i+128*j
         if(!map.has(key))map.set(key,[])
         map.get(key).push(part)
       }
     }
   }
   if(a.type)add({power:'lime',activity:'aqua',warning:'amber'}[a.type],15,3,4,a.type)
   else solids(a,add)
 }
 node.traverse(m=>{
   if(!m.isMesh)return
   const map=bins.get(m.material.name.replace(/^Deck *\| */,'').split('.')[0])
   if(!map)return
   const {position:p,normal:n}=m.geometry.attributes,groups=new Map()
   for(let i=0;i<p.count;i++){
     const x=p.getX(i),z=p.getZ(i),candidates=map.get(cell(x,z))
     if(!candidates)continue
     const y=p.getY(i)
     for(const part of candidates){
       const {a:{c,s,point},type,k}=part
       const h=y-point[1]
       if(Math.abs(h)>part.h)continue
       const dx=x-point[0],dz=z-point[2],u=c*dx-s*dz,v=s*dx+c*dz
       if(Math.abs(u)>part.w||Math.abs(v-(type==='contact'?k/1000:0))>part.d)continue
       if(type==='dial'&&u*u/(k*k)+v*v>.040**2)continue
       if(!groups.has(part)){
         const group={p,n,indices:[],base:[]}
         groups.set(part,group);part.groups.push(group)
       }
       const {indices,base}=groups.get(part)
       indices.push(i);base.push(u,h,v)
       if(type==='dial'){
         const nx=n.getX(i),nz=n.getZ(i)
         base.push((c*nx-s*nz)*k,n.getY(i),s*nx+c*nz)
       }
       break // Thumb switches take precedence over the grip.
     }
   }
 })
 bindThrustDisplay(node.children.find(m=>m.material?.name===thrustUnit.material))
 return parts
}

// Always reconstruct from the rest pose. No new meshes, draw calls or
// per-frame buffers. Only dirty the affected part of each GLB attribute.
function upload(attr,indices){
 const buffer=attr.data||attr,stride=buffer.stride||3
 buffer.addUpdateRange(indices[0]*stride,(indices.at(-1)-indices[0]+1)*stride)
 buffer.needsUpdate=true
}
function pose(part,value,shift=0){
 const {a:{c,s,point},type,k,groups}=part
 const turn=type==='dial',co=turn?Math.cos(value*Math.PI/5):1,si=turn?Math.sin(value*Math.PI/5):0
 for(const {p,n,base,indices} of groups){
   let j=0
   for(const i of indices){
     const u=base[j++],h=base[j++],v=base[j++]
     let x=u,y=h,z=v
     if(turn){
       x=u*co-k*v*si;z=v*co+u*si/k
       const nx=base[j++],ny=base[j++],nz=base[j++]
       const r=(co*nx-si*nz)/k,t=si*nx+co*nz
       const scale=value?1/Math.sqrt(r*r+ny*ny+t*t):1
       n.setXYZ(i,(c*r+s*t)*scale,ny*scale,(c*t-s*r)*scale)
     }else if(type==='lamp'){
       x+=value.point[0]-point[0];z+=value.point[2]-point[2]
       y+=value.point===point?shift:.0004+shift
     }else if(type==='contact'){
       // Capacitive pads have no key travel. Illuminate a wider contact line.
       z+=value*(v-k/1000)*3
       x+=value*u*(k<0 ? .38 : Math.abs(u)<.01 ? 4 : .4)
     }else if(type==='warning')y+=value*.0044
     else if(type==='power'||type==='activity')y-=value*.004
     else if(type==='press')y-=value*k/1000
     else if(type==='throttle')z-=.034*value
     else if(type==='grip')z-=(h+.184)*.023*shift
     else z+=value*k/1000-.0036*shift
     p.setXYZ(i,point[0]+c*x+s*z,point[1]+y,point[2]+c*z-s*x)
   }
   upload(p,indices)
   if(turn)upload(n,indices)
 }
}

const pods=new Map(bridgeControls.filter(a=>a.area==='voice'||a.area==='tactical').map(a=>[a.area+a.label,a]))
export function bindBridge(hull,spec,state,audit){
 const parts=register(hull,spec)
 audit?.(parts)
 let serial=-1,throttle=-1,voice,tactical,time=0,power,warning
 return function updateBridge(dt){
   const {bridge:b,drive,units,alert,trip}=state.os
   if(!b)return false
   const mains=units>0,caution=!!(alert||trip)
   if(serial===b.serial&&throttle===drive.setting&&voice===b.voice&&tactical===b.tactical&&
      power===mains&&warning===caution&&!time)return false
   power=mains;warning=caution
   if(serial!==b.serial&&b.last)time=.18
   else time=Math.max(0,time-dt)
   serial=b.serial;throttle=drive.setting;voice=b.voice;tactical=b.tactical
   const press=Math.min(1,time/.10)
   const stick=b.last==='pilot.starboard.STICK'?press:0
   let changed=false
   for(const part of parts){
     const {a,type}=part
     let value=a.id===b.last?press:0,shift=0
     if(type==='power')value=+!power
     else if(type==='activity')value=+(time<=0||!b.last.startsWith(a.seat+'.'))
     else if(type==='warning')value=+warning
     else if(type==='dial')value=b.dials[a.id]||0
     else if(type==='throttle')value=Math.max(0,settings.indexOf(throttle))/(settings.length-1)
     else if(type==='lamp'){
       value=pods.get(a.area+b[a.area])||a
       if(value.id===b.last)shift=-.003*press
     }else if(type==='button'||type==='grip')shift=stick
     if(value===part.value&&shift===part.shift)continue
     part.value=value;part.shift=shift
     pose(part,value,shift)
     changed=true
   }
   return changed
 }
}
