import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {makeCity,sparks} from './port-city.js'

test('Caldera streets clear their terrain mesh, and the tram stays on the rail outside the walking area',()=>{
 const group=new T.Group(),city=makeCity(group,{haze:{value:.001}},sparks())
 const mesh=group.children[0],pos=mesh.geometry.attributes.position,n=mesh.geometry.attributes.normal,f=mesh.geometry.attributes.front,I=mesh.geometry.index.array
 const a=new T.Vector3(),b=a.clone(),c=a.clone(),u=a.clone(),v=a.clone(),w=a.clone()
 let inverted=0,degenerate=0
 const grids=new Map(),ribbons=[]
 const tag=(x,z)=>Math.floor(x/10)*2048+Math.floor(z/10)
 for(let k=0;k<I.length;k+=3){
  a.fromBufferAttribute(pos,I[k]);b.fromBufferAttribute(pos,I[k+1]);c.fromBufferAttribute(pos,I[k+2])
  const cross=u.subVectors(b,a).cross(v.subVectors(c,a))
  if(cross.lengthSq()<1e-14)degenerate++
  else if(cross.dot(w.fromBufferAttribute(n,I[k]))<0)inverted++
  const code=f.getW(I[k]),t=[a.clone(),b.clone(),c.clone()]
  if(code===3){
   for(let i=Math.floor(Math.min(a.x,b.x,c.x)/10);i<=Math.floor(Math.max(a.x,b.x,c.x)/10);i++)
    for(let j=Math.floor(Math.min(a.z,b.z,c.z)/10);j<=Math.floor(Math.max(a.z,b.z,c.z)/10);j++){
     const q=i*2048+j
     if(!grids.has(q))grids.set(q,[])
     grids.get(q).push(t)
    }
  }else if(code===5)ribbons.push(t)
 }
 assert.equal(inverted,0)
 assert.equal(degenerate,0)
 function height(x,z){
  let h=0
  for(const [a,b,c] of (grids.get(tag(x,z))||[])){
   const bx=b.x-a.x,bz=b.z-a.z,cx=c.x-a.x,cz=c.z-a.z,dx=x-a.x,dz=z-a.z
   const d=bx*cz-bz*cx,u=(dx*cz-dz*cx)/d,v=(bx*dz-bz*dx)/d
   if(u>=-1e-5&&v>=-1e-5&&u+v<=1+1e-5)h=Math.max(h,a.y+u*(b.y-a.y)+v*(c.y-a.y))
  }
  return h
 }
 assert.ok(ribbons.length>200)
 for(const [a,b,c] of ribbons){
   for(let m=0;m<=8;m++)for(let n=0;n<=8-m;n++){
     const p=a.clone().multiplyScalar((8-m-n)/8).addScaledVector(b,m/8).addScaledVector(c,n/8)
     assert.ok(p.y-height(p.x,p.z)>.1,'Road surface cuts through the terrain')
   }
 }
 // The walkable apron is x ±70 m, z −33 through 140 m.
 for(let i=0;i<pos.count;i++)assert.ok(Math.abs(pos.getX(i))>70||pos.getZ(i)<-33||pos.getZ(i)>140)
 for(const time of [0,7,13,19,26.9]){
   city.update(time)
   const tram=group.children[1],bounds=new T.Box3().setFromObject(tram,true)
   assert.ok(tram.visible)
   assert.ok(bounds.min.x>70)
   assert.ok(Math.abs(bounds.min.y-8.74)<.00001,'Rim car runs above or through the track')
 }
 city.update(28)
 assert.equal(group.children[1].visible,false)
 city.dispose()
})
