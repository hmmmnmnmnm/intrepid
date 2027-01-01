import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import spec from './ship.json' with {type:'json'}
import {bindMachinery} from './machinery.js'

test('Vigilant machinery picks, packed geometry, reversible travel and idle uploads',async()=>{
 const data=readFileSync(new URL('../../docs/viewer/vigilant/Vigilant.glb',import.meta.url))
 const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
   .register(()=>({name:'geometryOnly',loadTexture:async()=>null}))
   .parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
 let links
 const {update,pick}=bindMachinery(scene,spec,list=>{links=list})
 // A repacked asset must leave no empty controls, torn faces or vertices
 // that would receive conflicting poses. Test the actual shipping GLB.
 assert.equal(links.length,519,'review SCS mechanical coverage after a refit')
 const covered=new Map()
 for(const link of links){
   assert.ok(link.groups.length,'missing geometry at '+[link.x,link.y,link.z].join(','))
   for(const {p,indices} of link.groups){
     if(!covered.has(p))covered.set(p,new Map())
     const vertices=covered.get(p)
     for(const i of indices){
       assert.ok(!vertices.has(i),'overlapping controls')
       vertices.set(i,link)
     }
   }
 }
 scene.traverse(mesh=>{
   const v=covered.get(mesh.geometry?.attributes.position)
   if(!v)return
   const a=mesh.geometry.index.array
   for(let i=0;i<a.length;i+=3){
     const link=v.get(a[i])
     if(link!==v.get(a[i+1])||link!==v.get(a[i+2]))assert.fail('partial triangle on '+mesh.material.name)
   }
 })
 const hit=(system,[x,y,z])=>pick({x,y,z},{system})
 for(const a of spec.access)assert.equal(hit('stations',a.target),'service:'+a.id)
 const d1=spec.deck,d2=spec.levels.service.deck,d3=spec.levels.upper.deck
 assert.equal(hit('deck',[-.122,d1+1.51,71.816]),'engine')
 assert.equal(hit('deck',[.09,d1+1.51,71.816]),'panel:drive')
 assert.equal(hit('deck',[-3.79,d1+1.37,33.98]),'feed:B1P')
 assert.equal(hit('serviceDeck',[1.545,d2+.44,50.733]),'feed:B1S')
 assert.equal(hit('serviceDeck',[-1.79,d2+.72,61.846]),'air')
 assert.equal(hit('serviceDeck',[1.79,d2+.72,61.846]),'recovery')
 assert.equal(hit('upper',[-.849,d3+1.28,45]),'feed:B6P')
 assert.equal(hit('upper',[.787,d3+1,47.5]),'service:svcforwardS')
 const pose=Object.fromEntries(Object.keys(spec.gates).map(k=>[k,0]))
 const os={isolated:{},alert:'',air:true,supply:true,recovery:true,propellant:1200,heat:20,
   airReserve:100,jobs:{ROLLER:0},processor:false,
   drive:{run:true,g:0},loops:{P:true,S:true},plants:{FP:true,AP:true,AS:true,FS:true},
   fixtures:{tapP:0,tapS:0},mix:{tapP:'mix',tapS:'mix'},feeds:{B1S:true}}
 const s={os,pose,order:{isolate:false},environment:'earth',eva:{suit:0,pressure:101,locked:false},
   mode:'cutaway',position:[0,0,69]}
 update(s)
 // Verify registration over the baked numbers on every original bezel.
 const meters=[]
 for(const root of scene.children){
   const mesh=root.getObjectByName('Full-scale meters')
   if(!mesh)continue
   meters.push(mesh)
   const ink=root.children.find(m=>m.material?.name==='Deck | ink').geometry.attributes.position
   const {position:p,uv}=mesh.geometry.attributes
   assert.ok(uv.array.every(Number.isFinite))
   for(let i=0;i<p.count;i+=25){
     const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
     const dx=Math.round((z-p.getZ(i+1))/.079),dz=Math.round((p.getX(i+1)-x)/.079)
     let found=false
     for(let k=0;k<ink.count&&!found;k++){
       const a=x-ink.getX(k),b=y-ink.getY(k),c=z-ink.getZ(k)
       found=Math.abs(b)<.023&&Math.abs(dz*a-dx*c)<.034&&Math.abs(dx*a+dz*c-.006)<.0025
     }
     assert.ok(found,'missing gauge face at '+[x,y,z].join(','))
   }
 }
 assert.equal(meters.length,4)
 assert.equal(meters.reduce((sum,m)=>sum+m.geometry.attributes.uv.count/25,0),49,'review the dial inventory')
 const deck=meters.find(m=>spec.groups[m.parent.name].system==='deck')
 const scale=deck.geometry.attributes.uv
 const full=scale.array.slice()
 s.eva.suit=2
 update(s)
 assert.notDeepEqual(full,scale.array)
 s.eva.suit=0
 update(s)
 assert.deepEqual(full,scale.array)
 s.eva.pressure=0
 update(s)
 assert.notDeepEqual(full,scale.array)
 s.eva.pressure=101
 update(s)
 assert.deepEqual(full,scale.array)
 s.mode='orbit'
 update(s)
 assert.ok(meters.every(m=>!m.visible))
 s.mode='walk'
 update(s)
 assert.ok(deck.visible)
 const desk=u=>hit('deck',[-11+u,d1+.422,50.325])
 assert.equal(desk(-.7),'plant:FP')
 assert.equal(desk(.7),'panel:power')
 os.plants.FP=false
 assert.equal(desk(-.7),'panel:power')
 assert.equal(desk(.7),'plant:FP')
 const lever=links.find(a=>a.z===50.733&&Math.abs(a.x-1.545)<.001&&a.y<d2+.5)
 const cold=links.find(a=>a.z===37.036&&Math.abs(a.x+4.906)<.001)
 const hot=links.find(a=>a.z===37.036&&Math.abs(a.x+4.5)<.001)
 const points=link=>link.groups.flatMap(({p,indices})=>indices.map(i=>[p.getX(i),p.getY(i),p.getZ(i)]))
 const open=points(lever),coldStart=points(cold),hotStart=points(hot)
 assert.ok(open.every(([,y])=>Math.abs(y-d2-.613)<.05))
 os.feeds.B1S=false
 os.fixtures.tapP=10;os.mix.tapP='cold'
 update(s)
 assert.ok(points(lever).every(([x])=>Math.abs(x-1.545)<.05))
 assert.notDeepEqual(points(cold),coldStart)
 assert.deepEqual(points(hot),hotStart)
 os.feeds.B1S=true;os.fixtures.tapP=0
 update(s)
 assert.deepEqual(points(lever),open)
 assert.deepEqual(points(cold),coldStart)
 const versions=()=>[...Array.from(covered.keys(),p=>p.version),...meters.map(m=>m.geometry.attributes.uv.version)]
 const before=versions()
 for(let i=0;i<20;i++)update(s)
 assert.deepEqual(versions(),before)
})
