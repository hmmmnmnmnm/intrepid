import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {Raycaster,Vector3,BufferGeometry,Mesh,Box3,Triangle} from 'three'
import spec from './ship.json' with {type:'json'}
import {bindMachinery} from './machinery.js'
import {fixtureHit} from './fixtures.js'

test('101 service panels · packed switch, gauge, guard, terminals, both fasteners, shutter, link and grip paths',async()=>{
 const data=readFileSync(new URL('../../docs/viewer/vigilant/Vigilant.glb',import.meta.url))
 const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
   .register(()=>({name:'geometryOnly',loadTexture:async()=>null}))
   .parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
 let links
 const {pick}=bindMachinery(scene,spec,list=>{links=list})
 const moving=new Map()
 // The only parts allowed to occupy the extraction path in the stowed
 // model are the shutter and the link, sequenced in service-state.test.
 for(const link of links)if(link.shutter){
   for(const {p,indices} of link.groups){
     if(!moving.has(p))moving.set(p,new Set())
     for(const i of indices)moving.get(p).add(i)
   }
 }
 scene.updateMatrixWorld(true)
 // Split the original mesh indices into metre squares around the panels.
 // A ray can only hit a triangle that overlaps a square on its way in.
 const bins=new Map(),cell=(x,z)=>x+z*1024
 function nearby(a){
   const [x,,z]=a.eye,[u,,w]=a.target
   const keys=[]
   for(let i=Math.floor(Math.min(x,u)-.3);i<=Math.max(x,u)+.3;i++){
     for(let j=Math.floor(Math.min(z,w)-.3);j<=Math.max(z,w)+.3;j++)keys.push(cell(i,j))
   }
   return keys
 }
 for(const a of spec.access)for(const b of nearby(a))bins.set(b,[])
 for(const root of scene.children){
   const tag=spec.groups[root.name]
   if(tag?.layer!=='inside'||tag.gate)continue
   root.traverse(mesh=>{
     if(!mesh.isMesh)return
     const p=mesh.geometry.attributes.position,a=mesh.geometry.index?.array
     const indices=new Map(),v=new Vector3()
     const px=new Float64Array(p.count),pz=new Float64Array(p.count)
     for(let i=0;i<p.count;i++){
       v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld)
       px[i]=v.x;pz[i]=v.z
     }
     for(let i=0;i<(a?.length??p.count);i+=3){
       const x=a?a[i]:i,y=a?a[i+1]:i+1,v=a?a[i+2]:i+2
       const left=Math.floor(Math.min(px[x],px[y],px[v])),right=Math.floor(Math.max(px[x],px[y],px[v]))
       const low=Math.floor(Math.min(pz[x],pz[y],pz[v])),high=Math.floor(Math.max(pz[x],pz[y],pz[v]))
       for(let j=low;j<=high;j++)for(let k=left;k<=right;k++){
         const b=cell(k,j)
         if(bins.has(b)){
           if(!indices.has(b))indices.set(b,[])
           indices.get(b).push(x,y,v)
         }
       }
     }
     for(const [b,sub] of indices){
       const g=new BufferGeometry().setAttribute('position',p).setIndex(sub)
       if(!mesh.geometry.boundingSphere)mesh.geometry.computeBoundingSphere()
       g.boundingSphere=mesh.geometry.boundingSphere
       const part=new Mesh(g,mesh.material)
       part.userData.info=tag
       part.matrixWorld.copy(mesh.matrixWorld)
       bins.get(b).push(part)
     }
   })
 }
 const failures=[]
 for(const a of spec.access){
   const [x,y,z]=spec.hull.find(f=>f.station===a.id).accessPoint
   const dx=Math.sign(a.target[0]-x),dz=Math.sign(a.target[2]-z)
   const start=new Vector3(...a.eye)
   const point=(u,v,w)=>[x+dx*w+dz*u,y+v,z+dz*w-dx*u]
   const parts=nearby(a).flatMap(b=>bins.get(b))
   // At the panel a driver reaches both fasteners. The full shutter and
   // test link have independent swept volumes. Leave the bearing surfaces
   // and slides in contact and test the clear spaces between them.
   const box=(u,v,w,right,top,forward)=>new Box3().setFromPoints(
     [new Vector3(...point(u,v,w)),new Vector3(...point(right,top,forward))])
   const volumes=[
     ['port screw',box(-.261,-.160,.099,-.253,-.152,.26)],
     ['starboard screw',box(-.047,-.160,.099,-.039,-.152,.26)],
     ['cover',box(-.268,-.244,.0765,-.032,-.138,.097)],
     ['link',box(-.231,-.168,.076,-.069,-.144,.125)],
     ['grip',box(-.244,-.173,.126,-.056,-.139,.26)]
   ]
   const tri=new Triangle()
   const region=box(-.27,-.25,.075,-.03,-.13,.26)
   for(const mesh of parts){
     const p=mesh.geometry.attributes.position,idx=mesh.geometry.index.array,ignore=moving.get(p)
     for(let i=0;i<idx.length;i+=3){
       if(ignore?.has(idx[i]))continue
       tri.setFromAttributeAndIndices(p,idx[i],idx[i+1],idx[i+2])
       tri.a.applyMatrix4(mesh.matrixWorld);tri.b.applyMatrix4(mesh.matrixWorld);tri.c.applyMatrix4(mesh.matrixWorld)
       if(!region.intersectsTriangle(tri))continue
       for(const [label,space] of volumes)if(space.intersectsTriangle(tri))failures.push([a.id,label,mesh.material.name,tri.a.toArray()])
     }
   }
   for(const [label,target] of [['centre',a.target],['gauge',point(-.15,-.025,.1)],['guard',point(.038,.006,.122)],['adjacent',point(.15,.072,.083)]]){
     const aim=new Vector3(...target).sub(start).normalize()
     const hit=new Raycaster(start,aim,0,2).intersectObjects(parts,false)[0]
     const tag=hit?.object.userData.info
     const action=hit&&(fixtureHit(hit.point,tag)||pick(hit.point,tag))
     if(action!==(label==='centre'?'service:':'panel:')+a.id)failures.push([a.id,label,tag?.system,action,hit?.point.toArray()])
   }
 }
 assert.equal(failures.length,0,JSON.stringify(failures.slice(0,6)))
})
