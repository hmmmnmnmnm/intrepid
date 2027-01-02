import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import spec from './ship.json' with {type:'json'}

// Use the actual packed coordinates in the captain's bearing, with the
// key top as a height datum. Deck materials are batched across all six seats.
test('Command chair retains both arm collars, webbing, shoulder slots and clevises exactly once',async()=>{
 const data=readFileSync(new URL('../../docs/viewer/vigilant/Vigilant.glb',import.meta.url))
 const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
   .register(()=>({name:'geometryOnly',loadTexture:async()=>null}))
   .parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
 const assembly=scene.children.find(n=>spec.groups[n.name]?.system==='consoles')
 const [u,h,v]=assembly.userData.thrust.keys.find(k=>k.label==='ENGINE').point
 const x=u+.376,y=h-.757,z=v+.154
 const layers=new Map()
 for(const part of assembly.children){
   const name=part.material.name.replace(/^Deck \| /,'')
   if(!['frame','webbing','steel','seam','rubber','tile'].includes(name))continue
   const p=part.geometry.attributes.position,vertices=[]
   for(let i=0;i<p.count;i++){
     const a=(p.getX(i)-x)*1000,s=(p.getZ(i)-z)*1000,b=(p.getY(i)-y)*1000
     if(Math.abs(a)<360&&s>-285&&s<300&&b>=380&&b<=1150)vertices.push([a,s,b])
   }
   layers.set(name,vertices)
 }
 const near=(m,a,s,b,r=.62)=>layers.get(m).some(([i,j,k])=>
   Math.abs(i-a)<r&&Math.abs(j-s)<r&&Math.abs(k-b)<r)
 const missing=[]
 for(const d of [-1,1]){
   function check(name,m,a,s,b,r){
     if(!near(m,d*a,s,b,r))missing.push([name,d,m,a,s,b])
   }
   // Test the outer corner at the start of each end bevel.
   check('collar','frame',284+46.25,-119-5.25+2.8,722.5+18.25-8)
   check('collar wiper','rubber',284+37,-111.8+2.25-1.4625,722.5+14-6)
   check('arm seam','seam',284+32.5,-8,727.4,2)
   check('new lap anchor','steel',211+23.5,97.5-4+1.05,456+8.5-3)
   check('spreader','tile',203+28,109+23-9,421+4-2.6)
   check('bar tack','frame',115+15,40.5-4.1-.7,792+1.2)
   for(const s of [216,232.2])check('shoulder slot','steel',96.1+27.5,s+2.5-1.5,1083.8+3.5)
   // Width of the lap strap at its root and halfway across the hip, in
   // its own webbing plane. A continuous path uses four corner vertices.
   for(const [a,s,b] of [[30,-21.5,546.5],[118,-4,532],[211,95,460]]){
     const hits=new Set(layers.get('webbing').filter(([i,j,k])=>
       Math.abs(Math.hypot(i-d*a,j-s,k-b)-Math.hypot(21,2.1))<.6)
       .map(t=>t.join('/')))
     assert.ok(hits.size>=4,'42 mm lap strap '+[d,a,s,b])
   }
 }
 assert.deepEqual(missing,[])
 // The former 16-vertex flat lap belt and its two seams must be retired
 // only on Command. Its first pair of corners lies inside the buckle.
 const old=[]
 for(const d of [-1,1])for(const [a,s,b] of [[23,-10,547],[150,14,525],[210,66,493],[211,102,450]])
   for(const dx of [-20,20])if(near('webbing',d*(a+dx),s-2,b))old.push([d,a+dx,s-2,b])
 assert.deepEqual(old,[],'Old lap paths remain under the 42 mm straps')
})
