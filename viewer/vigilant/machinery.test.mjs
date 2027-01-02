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
 assert.equal(links.length,920,'review SCS mechanical coverage after a refit')
 assert.equal(links.filter(l=>l.sweep).length,234,'review animated mechanical throws after a refit')
 const covered=new Map(),materials=new Map()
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
   if(mesh.geometry)materials.set(mesh.geometry.attributes.position,mesh.material.name)
   const v=covered.get(mesh.geometry?.attributes.position)
   if(!v)return
   const a=mesh.geometry.index.array
   for(let i=0;i<a.length;i+=3){
     const link=v.get(a[i])
     if(link!==v.get(a[i+1])||link!==v.get(a[i+2]))assert.fail('partial triangle on '+mesh.material.name)
   }
 })
 const hit=(system,[x,y,z])=>pick({x,y,z},{system})
 for(const a of spec.access){
   const [x,y,z]=spec.hull.find(f=>f.station===a.id).accessPoint
   const dx=Math.sign(a.target[0]-x),dz=Math.sign(a.target[2]-z)
   const point=(u,h,w)=>[x+dx*w+dz*u,y+h,z+dz*w-dx*u]
   assert.equal(hit('stations',point(0,.006,.131)),'service:'+a.id)
   for(const v of [-.042,.069])assert.equal(hit('stations',point(0,v,.098)),'panel:'+a.id)
   for(const u of [-.15,-.038,.038,.15])assert.equal(hit('stations',point(u,.006,.12)),'panel:'+a.id)
   assert.equal(hit('stations',a.target),'panel:'+a.id)
 }
 const d1=spec.deck,d2=spec.levels.service.deck,d3=spec.levels.upper.deck
 assert.equal(hit('deck',[-.122,d1+1.51,71.816]),'engine')
 assert.equal(hit('deck',[.09,d1+1.51,71.816]),'panel:drive')
 assert.equal(hit('deck',[-3.79,d1+1.37,33.98]),'panel:power')
 assert.equal(hit('deck',[-3.709,d1+1.238,33.54]),'feed:B1P')
 assert.equal(hit('serviceDeck',[1.545,d2+.44,50.733]),'panel:power')
 assert.equal(hit('serviceDeck',[1.735,d2+.613,50.748]),'feed:B1S')
 for(const [d,action] of [[-1,'air'],[1,'recovery']]){
   assert.equal(hit('serviceDeck',[d*1.79,d2+.72,61.846]),'panel:water')
   assert.equal(hit('serviceDeck',[d*1.79+.095,d2+.716,61.914]),action)
 }
 const [sx,sy,sz]=spec.sampleValve.hub
 assert.equal(hit('serviceDeck',[sx+.115,sy,sz+.015]),'sample')
 assert.equal(hit('serviceDeck',[sx,sy-.115,sz+.015]),'panel:water')
 assert.equal(hit('serviceDeck',[sx,sy+.07,sz]),'panel:water')
 for(const side of ['P','S']){
   const {center:[x,y,z],stroke}=spec.levels.service.cartridges[side]
   const tag=Object.values(spec.groups).find(g=>g.cartridge===side)
   for(const ds of [0,stroke])assert.equal(pick({x,y,z:z+ds},tag),'filter:'+side)
 }
 assert.equal(hit('upper',[-.849,d3+1.28,45]),'panel:power')
 assert.equal(hit('upper',[-.826,d3+1.271,44.575]),'feed:B6P')
 assert.equal(hit('upper',[.787,d3+1,47.5]),'panel:svcforwardS')
 const pose=Object.fromEntries(Object.keys(spec.gates).map(k=>[k,0]))
 const os={isolated:{},alert:'',air:true,supply:true,sample:true,recovery:true,propellant:1200,heat:20,
   airReserve:100,jobs:{ROLLER:0},processor:false,
   drive:{run:true,g:0},loops:{P:true,S:true},plants:{FP:true,AP:true,AS:true,FS:true},
   fixtures:{tapP:0,tapS:0},mix:{tapP:'mix',tapS:'mix'},feeds:{B1S:true}}
 const s={os,pose,order:{isolate:false},environment:'earth',eva:{suit:0,pressure:101,locked:false},
   mode:'cutaway',position:[0,0,69]}
 update(s)
 const handle=links.find(a=>a.x===sx&&a.z===sz)
 assert.equal(handle.last,0)
 os.sample=false;update(s)
 assert.equal(handle.last,1)
 assert.equal(hit('serviceDeck',[sx,sy-.115,sz+.015]),'sample')
 assert.equal(hit('serviceDeck',[sx+.115,sy,sz+.015]),'panel:water')
 assert.equal(hit('serviceDeck',[sx,sy+.07,sz]),'panel:water')
 os.sample=true;update(s)
 assert.equal(handle.last,0)
 // Verify registration over the baked numbers on every original bezel.
 const meters=[]
 for(const root of scene.children){
   const mesh=root.getObjectByName('Full-scale meters')
   if(!mesh)continue
   meters.push(mesh)
   const well=root.children.find(m=>m.material?.name==='Deck | seam').geometry.attributes.position
   const {position:p,uv}=mesh.geometry.attributes
   assert.ok(uv.array.every(Number.isFinite))
   const deck=spec.groups[root.name].system==='deck'
   const faces=(p.count-(deck?8*4:0))/38
   assert.ok(Number.isInteger(faces)&&faces>0,'25 face, nine hub and four needle vertices per gauge')
   const dials=faces*25,hubs=dials+(deck?8*4:0)
   const rim=root.getObjectByName('Full-scale meter rims')
   assert.equal(rim.geometry.attributes.position.count,faces*32*5)
   assert.equal(rim.visible,mesh.visible)
   assert.ok(p.array.every(Number.isFinite))
   if(deck){
     let i=dials
     for(const d of [-1,1]){
       const plate=(x,y,z,h,w,right,top,bottom)=>{
         for(const v of [-1,1])for(const u of [-1,1]){
           assert.ok(Math.abs(p.getX(i)-d*x)<.001)
           assert.ok(Math.abs(p.getY(i)-d1-y-v*h)<.001)
           assert.ok(Math.abs(p.getZ(i)-z-d*u*w)<.001)
           assert.equal(uv.getX(i),(u<0?0:right)/512)
           assert.equal(uv.getY(i),1-(v<0?bottom:top)/512)
           i++
         }
       }
       for(const z of [41.06,54.41,58.92])plate(.872,1.433,z,.041,.338,512,259,317)
       plate(3.830,1.125,33.98,.044,.192,292,323,381)
     }
     assert.equal(i,hubs)
   }
   if(spec.groups[root.name].system==='serviceDeck'){
     const ice=root.children.find(m=>m.material?.name==='Deck | ice').geometry.attributes.position
     const labels=new Set()
     for(let i=0;i<ice.count;i++){
       if(Math.abs(ice.getY(i)-d2-.808)>.011)continue
       const z=ice.getZ(i)
       if(z<50.525||z>50.57)continue
       const x=ice.getX(i)
       const station=Math.round((Math.abs(x)-1.79)/1.176)
       const offset=x-Math.sign(x)*(1.79+station*1.176)
       if(Math.abs(offset)<.100)continue // centre BED ISOLATION line
       assert.ok(z>50.551,'feed label behind its carrier')
       assert.ok(Math.abs(Math.abs(offset)-.245)<.092)
       labels.add([Math.sign(x),station,Math.sign(offset)].join('/'))
     }
     assert.equal(labels.size,20,'graphite and water labels on all ten feed stations')
   }
   for(let i=0;i<dials;i+=25){
     const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
     const dx=Math.round((z-p.getZ(i+1))/.079),dz=Math.round((p.getX(i+1)-x)/.079)
     const hub=hubs+i/25*13
     const depth=k=>(p.getX(k)-x)*dx+(p.getZ(k)-z)*dz
     assert.ok(Math.abs(depth(hub)-.0062)<1e-5,'raised hub')
     for(let n=0;n<13;n++){
       assert.equal(uv.getX(hub+n),(n<9?486:430)/512)
       assert.equal(uv.getY(hub+n),1-352/512)
       assert.ok(Math.abs(depth(hub+n)-(n<9?.0062:.0035))<1e-5)
     }
     // The old printed numerals were replaced by a machined case on the
     // rescue racks and a transducer on the other groups. Require a whole
     // concentric backing ring at its prescribed depth, not just one mark.
     const r=Math.hypot(p.getX(i+1)-x,p.getZ(i+1)-z),rack=r<.065
     assert.ok(Math.abs(r-(rack?.057:.079))<1e-5)
     const sectors=new Set()
     for(let k=0;k<well.count;k++){
       const a=x-well.getX(k),b=y-well.getY(k),c=z-well.getZ(k)
       if(Math.abs(dx*a+dz*c-(rack?.0055:.009))>.0015)continue
       const u=dz*a-dx*c
       if(Math.abs(Math.hypot(u,b)-(rack?.058:.088))>.0015)continue
       sectors.add(Math.floor((Math.atan2(b,u)+Math.PI)*4/Math.PI)%8)
     }
     assert.equal(sectors.size,8,'missing backing ring at '+[x,y,z,r])
   }
 }
 assert.equal(meters.length,4)
 assert.equal(meters.reduce((sum,m)=>sum+m.geometry.attributes.uv.count,0),49*38+8*4,'49 dials, six column keys and two paired B1 feed legends')
 const deck=meters.find(m=>spec.groups[m.parent.name].system==='deck')
 const {uv:scale,position:dialPos}=deck.geometry.attributes
 const atlas=scale.array.slice(),full=dialPos.array.slice()
 const changed=()=>{
   const ids=[]
   for(let i=0;i<dialPos.count;i++){
     if([0,1,2].some(c=>dialPos.array[i*3+c]!==full[i*3+c]))ids.push(i)
   }
   return ids
 }
 for(const [field,value,restore,count] of [['suit',2,0,1],['pressure',0,101,2]]){
   s.eva[field]=value
   update(s)
   const moved=changed(),start=(dialPos.count-32)/38*25+32
   assert.ok(moved.every(i=>i>=start&&(i-start)%13>=9),'only needle tips may move')
   assert.equal(moved.length,count*4,'four vertices on each moved needle')
   assert.deepEqual(scale.array,atlas)
   s.eva[field]=restore
   update(s)
   assert.deepEqual(dialPos.array,full)
 }
 s.mode='orbit'
 update(s)
 assert.ok(meters.every(m=>!m.visible))
 s.mode='walk'
 update(s)
 assert.ok(deck.visible)
 const desk=u=>hit('deck',[-11+.697*u,d1+(u<0?.463:.412),50.156+(u<0?.206:.166)])
 assert.equal(desk(-1),'plant:FP')
 assert.equal(desk(1),'panel:power')
 os.plants.FP=false
 update(s)
 assert.equal(desk(-1),'panel:power')
 assert.equal(desk(1),'plant:FP')
 const lever=links.find(a=>a.z===50.733&&Math.abs(a.x-1.545)<.001&&Math.abs(a.y-d2-.613)<.001)
 const cold=links.find(a=>a.z===37.036&&Math.abs(a.x+4.906)<.001)
 const hot=links.find(a=>a.z===37.036&&Math.abs(a.x+4.5)<.001)
 const points=link=>link.groups.flatMap(({p,indices})=>indices.map(i=>[p.getX(i),p.getY(i),p.getZ(i)]))
 const open=points(lever),coldStart=points(cold),hotStart=points(hot)
 assert.deepEqual(lever.groups.map(g=>materials.get(g.p)).sort(),['lime','ochre','rubber','steel'].map(name=>'Deck | '+name))
 const sleeve=()=>points({groups:lever.groups.filter(g=>materials.get(g.p)==='Deck | rubber')})
 assert.ok(sleeve().every(([x,y])=>Math.abs(y-d2-.613)<.019&&x>1.674&&x<1.810))
 os.feeds.B1S=false
 os.fixtures.tapP=10;os.mix.tapP='cold'
 update(s)
 assert.ok(sleeve().every(([x,y])=>Math.abs(x-1.545)<.019&&y>d2+.348&&y<d2+.484))
 assert.notDeepEqual(points(cold),coldStart)
 assert.deepEqual(points(hot),hotStart)
 os.feeds.B1S=true;os.fixtures.tapP=0
 update(s)
 assert.deepEqual(points(lever),open)
 assert.deepEqual(points(cold),coldStart)
 // Check both phases of every diagnostic pull on the packed model:
 // no link advances before the legend parks, both return without drift.
 const drawers=spec.hull.map(f=>{
   const [x,y,z]=f.accessPoint,a=spec.access.find(a=>a.id===f.station)
   const dx=Math.sign(a.target[0]-x),dz=Math.sign(a.target[2]-z)
   const at=w=>links.find(l=>Math.hypot(l.x-x-dx*w+dz*.15,l.y-y+.156,l.z-z-dz*w-dx*.15)<.0001)
   const cover=at(.088),link=at(.068)
   return {cover,link,dx,dz,initialCover:points(cover),initialLink:points(link)}
 })
 os.service={tags:{}}
 for(const f of spec.hull){os.service.tags[f.station]={stroke:1};os.isolated[f.station]=true}
 update(s)
 for(const {cover,link,initialCover,initialLink} of drawers){
   assert.deepEqual(points(link),initialLink)
   assert(points(cover).every((p,i)=>Math.abs(p[1]-initialCover[i][1]+.07)<1e-6))
 }
 for(const t of Object.values(os.service.tags))t.stroke=2
 update(s)
 for(const {link,dx,dz,initialLink} of drawers){
   assert(points(link).every(([x,,z],i)=>Math.hypot(x-initialLink[i][0]-.05*dx,z-initialLink[i][2]-.05*dz)<1e-5))
 }
 os.service.tags={};os.isolated={}
 update(s)
 for(const {cover,link,initialCover,initialLink} of drawers){
   assert.deepEqual(points(cover),initialCover)
   assert.deepEqual(points(link),initialLink)
 }
 const versions=()=>[...Array.from(covered.keys(),p=>p.version),...meters.flatMap(m=>[m.geometry.attributes.uv.version,m.geometry.attributes.position.version])]
 const before=versions()
 for(let i=0;i<20;i++)update(s)
 assert.deepEqual(versions(),before)
})
