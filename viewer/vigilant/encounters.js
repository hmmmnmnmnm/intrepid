// Metres in the inertial frame, centred on the hull. Sweep a few overlapping
// spheres instead of traversing the model. Radius 9 m covers the two decks.
// The wing pair includes the outer mounts. The torches extend to +48 m.
import {Vector3} from 'three'
const v=()=>new Vector3()
const stations=[
 [0,-39,'Bow'],[0,-26,'Forebody'],[0,-13,'Forebody'],[0,0,'Midships'],
 [0,13,'Midships'],[0,26,'Engineering'],[0,39,'Drives'],
 ...[-13,13].flatMap(x=>[-20,-5,10,25].map(z=>[x,z,x<0?'Port':'Starboard']))
]

// Earliest root on a closed segment. Compute the perpendicular miss distance
// first so a tiny target stays resolvable even during a quarter-light pass.
export function crossing(x,y,z,dx,dy,dz,r){
 const a=dx*dx+dy*dy+dz*dz,b=-(x*dx+y*dy+z*dz)
 if(b<=0||!a)return Infinity
 const t=b/a
 const miss=(x+t*dx)**2+(y+t*dy)**2+(z+t*dz)**2
 if(miss>r*r)return Infinity
 const enter=t-Math.sqrt((r*r-miss)/a)
 return enter>1?Infinity:Math.max(0,enter)
}

export function encounters(){
 const hull=stations.map(([x,z,zone])=>({centre:new Vector3(x,0,z),offset:v(),zone}))
 const relative=v(),span=v(),normal=v(),velocity=v(),ground=v(),slope=v()
 let first,zone,target,speed
 function start(q){
   first=Infinity
   for(const h of hull)h.offset.copy(h.centre).applyQuaternion(q)
 }
 // Relative start and travel are ship minus object, including object motion.
 function probe(name,r,p,d,relativeVelocity){
   const reach=r+51
   if(Math.abs(p.x)>reach+Math.abs(d.x)||Math.abs(p.y)>reach+Math.abs(d.y)||
      Math.abs(p.z)>reach+Math.abs(d.z))return
   // A sphere well below the horizon rarely fails an individual axis
   // test. Reject the whole body before checking the wing and bow spheres.
   if(r>1000&&p.length()>reach+d.length())return
   for(const h of hull){
     const x=p.x+h.offset.x,y=p.y+h.offset.y,z=p.z+h.offset.z
     const f=crossing(x,y,z,d.x,d.y,d.z,r+9)
     if(f>=first)continue
     first=f;zone=h.zone;target=name
     normal.set(x+f*d.x,y+f*d.y,z+f*d.z).normalize()
     velocity.copy(relativeVelocity)
     speed=velocity.length()
   }
 }
 // GPU instances keep their original trajectory attributes. Reject remote
 // lanes on x/y before evaluating a phase. Invisible wrap seams are empty.
 function rocks(groups,offset,delta,time,dt,drift){
   for(const group of groups){
     const {items,minX,maxX,minY,maxY}=group
     if(offset.x+Math.max(0,delta.x)<minX||offset.x+Math.min(0,delta.x)>maxX||
        offset.y+Math.max(0,delta.y)<minY||offset.y+Math.min(0,delta.y)>maxY)continue
     for(const item of items){
       const {x,y,z,r,extent,rate,name}=item
       if(Math.abs(x-offset.x)>51+r+Math.abs(delta.x)||Math.abs(y-offset.y)>51+r+Math.abs(delta.y))continue
       const track=z+time*rate
       const along=rate?track-2*extent*Math.floor((track+extent)/(2*extent)):z
       if(rate&&Math.abs(along)>extent*.98)continue
       relative.set(offset.x-x,offset.y-y,offset.z-along)
       span.copy(delta);span.z-=dt*rate
       ground.copy(drift);ground.z-=rate
       probe(name,r,relative,span,ground)
     }
   }
 }
 // The renderer and contact model use the same route, signed period and
 // initial phase. Sample the endpoints of one integration step (at most
 // 50 ms) so banked circuits rotate the wings as well as the centre.
 const from=v(),to=v(),axis=v(),arm=v(),endArm=v()
 const fade=f=>{
   const u=Math.max(0,Math.min(1,(Math.abs(f)-.47)/.03))
   return 1-u*u*(3-2*u)
 }
 function traffic(lanes,env,offset,delta,time,dt,drift){
   for(const row of lanes){
     if(row[0]!==env)continue
     const [,at,turn,period,r,kind,phase=.5,pivot=at,parts]=row
     let scale=1,endScale=1,a=0,b=0
     from.fromArray(at)
     if(period>0){
       const turns=time/period+phase
       const f=turns-Math.floor(turns)-.5,g=f+dt/period
       // The closing seam is empty. Never sweep a craft across the sky
       // from the departing end of a lane to its new starting point.
       if(g>=.5)continue
       scale=fade(f);endScale=fade(g)
       axis.fromArray(turn)
       to.copy(from).addScaledVector(axis,g)
       from.addScaledVector(axis,f)
     }else if(period<0){
       axis.fromArray(turn)
       a=2*Math.PI*((phase-time/period)%1);b=a-2*Math.PI*dt/period
       arm.fromArray(pivot)
       from.sub(arm)
       to.copy(from).applyAxisAngle(axis,b).add(arm)
       from.applyAxisAngle(axis,a).add(arm)
     }else to.copy(from)
     // Cull the craft as a whole before sweeping any of its hull stations.
     const reach=r+51
     if(Math.abs(offset.x-from.x)>reach+Math.abs(delta.x)+Math.abs(to.x-from.x)||
        Math.abs(offset.y-from.y)>reach+Math.abs(delta.y)+Math.abs(to.y-from.y)||
        Math.abs(offset.z-from.z)>reach+Math.abs(delta.z)+Math.abs(to.z-from.z))continue
     const name=kind==='station'?'Station':kind==='buoy'?'Buoy':'Traffic'
     for(const part of parts||[[0,0,0,r]]){
       arm.fromArray(part);endArm.copy(arm)
       if(period<0){arm.applyAxisAngle(axis,a);endArm.applyAxisAngle(axis,b)}
       relative.subVectors(offset,from).addScaledVector(arm,-scale)
       ground.subVectors(to,from).addScaledVector(endArm,endScale).addScaledVector(arm,-scale)
       span.subVectors(delta,ground)
       ground.multiplyScalar(-1/dt).add(drift)
       probe(name,part[3]*scale,relative,span,ground)
     }
   }
 }
 // Survey relief is sampled at half a height-map cell. Bound work even if
 // a long, accelerating canyon run outpaces the local terrain model.
 function surface(name,p,d,v,height){
   const steps=Math.min(64,Math.max(1,Math.ceil(d.length()/10)))
   for(const h of hull){
     const a=relative.addVectors(p,h.offset)
     let last
     for(let j=0;j<=steps&&(j-1)/steps<first;j++){
       const t=j/steps,x=a.x+d.x*t,z=a.z+d.z*t
       const gap=a.y+d.y*t-9-height(x,z)
       if(gap<=0){
         const f=j?(j-1+last/(last-gap))/steps:0
         slope.set(height(x-1,z)-height(x+1,z),2,height(x,z-1)-height(x,z+1)).normalize()
         if(f<first&&slope.dot(v)<0){
           normal.copy(slope)
           first=f;target=name;zone=h.zone;speed=v.length();velocity.copy(v)
         }
         break
       }
       last=gap
     }
   }
 }
 // A ring is a thin annulus. Sweep both faces, keeping the open divisions
 // clear. Relative speed includes the local circular velocity of the ice.
 function rings(p,d,v,pole,body,bands){
   const y=p.dot(pole),dy=d.dot(pole)
   if(!dy||Math.abs(y)>51+Math.abs(dy))return
   const side=-Math.sign(dy)
   for(const h of hull){
     const start=y+h.offset.dot(pole)
     if(start*side<0)continue
     const f=Math.max(0,(side*9-start)/dy)
     if(f>1||f>=first)continue
     const point=relative.addVectors(p,h.offset).addScaledVector(d,f)
     point.addScaledVector(pole,-point.dot(pole))
     const radius=point.length(),r=radius/body.radius
     if(!bands.some(([a,b])=>r>=a&&r<=b))continue
     normal.copy(pole).multiplyScalar(side)
     velocity.crossVectors(pole,point).normalize().multiplyScalar(-Math.sqrt(body.mu/radius)).add(v)
     first=f;zone=h.zone;target='Ring ice';speed=velocity.length()
   }
 }
 function result(){
   if(first===Infinity)return null
   const closing=Math.max(0,-velocity.dot(normal))
   // A graze couples less energy than a square hit. Above 60 m/s effective
   // speed the pressure hull is lost. This is a gameplay calibration.
   const effective=Math.hypot(closing,.18*speed)
   const loss=Math.min(100,Math.max(1,Math.ceil(100*(effective/60)**2)))
   return {fraction:first,zone,target,speed,closing,loss,normal:normal.clone()}
 }
 return {start,probe,rocks,traffic,surface,rings,result}
}

// Read the instancing buffers once when the field is built. A nominal rock
// radius is sufficient here. Facets, spin and the survey tripod are cosmetic.
export function rockGroup(mesh){
 const a=mesh.instanceMatrix.array,m=mesh.geometry.attributes.motion.array
 const items=[],box={items,minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity}
 for(let i=0;i<mesh.count;i++){
   const j=i*16,k=i*4,x=a[j+12],y=a[j+13],z=a[j+14]
   const marker=mesh.name==='Survey rock 351'
   const r=marker?11:Math.hypot(a[j],a[j+1],a[j+2])
   items.push({x,y,z,r,name:marker?mesh.name:'Asteroid',extent:m[k],rate:m[k+1]})
   box.minX=Math.min(box.minX,x-r-51);box.minY=Math.min(box.minY,y-r-51)
   box.maxX=Math.max(box.maxX,x+r+51);box.maxY=Math.max(box.maxY,y+r+51)
 }
 return box
}
