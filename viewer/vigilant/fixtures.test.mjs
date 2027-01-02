import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {BufferAttribute,Group,Matrix4,Raycaster,Scene,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import spec from './ship.json' with {type:'json'}
import {route} from './views.js'
import {drawAppliance} from './appliance-art.js'
import {fixtures,fixtureHit,mountFixtures} from './fixtures.js'
import {bunkHit} from './crew-visual.js'
import {systems} from './systems.js'
import {reading} from './instruments.js'
import {createSCS} from './scs.js'

// Actual physical switch centres, coordinates in metres from the local sole.
function switches(){
 const tests=[]
 let room='wash'
 const aim=(action,x,h,z,key='',origin)=>tests.push({room,x,h,z,action,key,origin})
 for(const [x,d] of [[-4.703,'P'],[4.703,'S']]){
  room=d==='P'?'wash':'washS'
  aim('toilet'+d+':rinse',x-.092,1.349,35.579)
  aim('toilet'+d,x+.08,1.349,35.581)
  aim('toilet'+d,x,.542,35.758,'lid')
  for(let j=0;j<5;j++)aim('cassette',x,.738+j*.037,35.705,'slat'+j)
  for(let j=2;j<4;j++)aim('panel:water',x,.7640+j*.037,35.705,'slat gap '+j,[x,-1.24,36.70])
  for(const [i,key] of ['cold','mix','warm'].entries())aim('tap'+d+':'+key,x+.164*(1-i),1.270,37.114)
  for(const j of [-1,1])aim('tap'+d+(j<0?':cold':':warm'),x+.203*j,.959,37.036,'cock')
  aim('tap'+d,x,1.041,36.955)
  aim('shower'+d,x,2.409,36.392)
  aim('panel:water',x,.024,36.45,'drain')
  aim('panel:water',x,.999,35.713,'cassette level')
  aim('panel:water',x,1.49,35.577,'vacuum display')
  aim('panel:water',x-.092,1.3105,35.5725,'rinse legend')
  aim('panel:water',x+.080,1.3105,35.5725,'flush legend')
  aim('panel:water',x,1.727,37.109,'mixer display')
  for(const dx of [-.164,0,.164]){
   aim('panel:water',x+dx,1.234,37.106,'mixer lamp')
   aim('panel:water',x+dx,1.2975,37.120,'mixer legend')
  }
 }
 room='galley'
 aim('tapG',-7.231,1.242,39.312)
 aim('tapG:cold',-7.376,.9975,39.250)
 aim('tapG:warm',-7.376,.9975,39.374)
 aim('washer',-6.8955,.458,39.021,'dial',[-5.69,-1.24,38.68])
 aim('',-6.8955,.458,39.021,'table obscures dial')
 aim('panel:water',-6.913,.558,39.413,'WASH legend',[-5.69,-1.24,38.68])
 aim('panel:water',-6.881,.458,39.217,'pull')
 for(const [i,key] of ['heat','hold','stop'].entries()){
  aim('ovenG:'+key,-7.0055,1.124,38.239-.141*i)
  aim('panel:water',-7.004,1.096,38.239-.141*i,'lamp')
  aim('panel:water',-7.011,1.1545,38.239-.141*i,'legend')
 }
 aim('panel:water',-7.009,1.278,38.1,'glass')
 aim('panel:water',-6.86,.553,39.217,'washer-lamp')
 room='pantry'
 for(const [i,key] of ['150','250','pour'].entries()){
  aim('tea:'+key,-7.330+.17*i,1.090,36.177,'cap')
  aim('tea:'+key,-7.330+.17*i,1.090,36.177,'nearby',[-7.1,3.19,36.81])
  aim('panel:water',-7.267+.17*i,1.090,36.1675,'tea legend',[-7.1,3.19,36.81])
 }
 aim('panel:water',-7.125,1.193,36.181,'tray')
 aim('panel:water',-7.125,1.653,36.09,'tea-glass')
 for(const [x,unit] of [[-6.312,'ovenA'],[-5.499,'ovenB']]){
  for(const [i,key] of ['stop','set','pause','release'].entries()){
   aim(unit+':'+key,x+(i-1.5)*.142,1.2155,36.1275)
   aim('panel:water',x+(i-1.5)*.142,1.18,36.126,'lamp')
   aim('panel:water',x+(i-1.5)*.142,1.2515,36.1195,'legend')
  }
  aim('panel:water',x,1.507,36.078,'glass')
 }
 room='reliefBerths'
 aim('toiletR',-7.573,.888,42.796,'lid')
 for(const d of [-1,1]){
  aim('toiletR',-7.573+.082*d,1.16,43.148)
  aim('showerR',-7.042+.076*d,1.281,43.156,'cock',[-6.40,3.19,42.25])
 }
 aim('showerR',-7.44,1.876,42.651)
 aim('',-6.966,1.281,43.154,'bulkhead obscures dial')
 aim('panel:water',-7.042,1.281,43.162,'mixer gap',[-6.40,3.19,42.25])
 aim('panel:water',-7.573,1.284,43.175,'vacuum glass')
 return tests
}

// Cull only faces disjoint from every tested room. Include whole triangles and
// their original winding. The test still uses the first actual intersection.
function trim(scene){
 const axes=new Matrix4()
 for(const part of scene.children)if(spec.groups[part.name].layer==='inside')part.traverse(m=>{
   if(!m.isMesh||!m.matrixWorld.equals(axes))return
   const g=m.geometry,position=g.attributes.position
   if(position.isInterleavedBufferAttribute||position.normalized||position.itemSize!==3)return
   const p=position.array,q=g.index?.array
   const n=q?.length??p.length/3
   const out=new Uint32Array(n);let j=0
   for(let k=0;k<n;k+=3){
     const a=3*(q?q[k]:k),b=3*(q?q[k+1]:k+1),c=3*(q?q[k+2]:k+2)
     if(Math.max(p[a+2],p[b+2],p[c+2])<35||Math.min(p[a+2],p[b+2],p[c+2])>44)continue
     if(Math.max(p[a],p[b],p[c])< -8.25 || Math.min(p[a],p[b],p[c])>8.25)continue
     if(Math.max(p[a],p[b],p[c])<4 && Math.min(p[a],p[b],p[c])> -4)continue
     out[j++]=a/3;out[j++]=b/3;out[j++]=c/3
   }
   g.setIndex(new BufferAttribute(out.slice(0,j),1))
 })
}

// Berth intercoms are used from the pillow. From the aisle the lower pairs
// are hidden by the rack above, so an attempted press must stop at the linen.
function checkIntercoms(scene){
 const parts=scene.children.filter(p=>spec.groups[p.name].layer==='inside')
 const state={mode:'walk',pose:{},position:[0,0,0]},sys=systems(state)
 function trace(zone,origin,aim,command,where,blocked=false){
   const level=zone==='upper'?spec.levels.upper.deck:spec.deck
   const at=([x,h,z])=>new Vector3(x,level+h,z)
   const start=at(origin),target=at(aim)
   const label=where+' '+aim.join(', ')
   if(where==='aisle'){
     state.zone=zone
     assert.ok(sys.canWalk(start.x,start.z),label)
   }
   const ray=new Raycaster(start,target.clone().sub(start).normalize(),0,start.distanceTo(target)+.02)
   const hit=ray.intersectObjects(parts,true)[0]
   assert.ok(hit,label)
   let part=hit.object
   while(part.parent!==scene)part=part.parent
   const tags=spec.groups[part.name]
   const actual=fixtureHit(hit.point,tags)||bunkHit(hit.point,tags)
   assert.equal(actual,command&&!blocked?'privacy:'+command:'',label+' · '+hit.object.material.name)
   assert.ok(blocked?target.distanceTo(hit.point)>.35:target.distanceTo(hit.point)<.012,label)
   if(command&&!blocked){
     for(const extra of [{screen:'panel/SPINDLE'},{gate:'privacy1'},{suit:true},{layer:'skin'}]){
       assert.equal(bunkHit(hit.point,{...tags,...extra}),'',label)
     }
   }
 }
 for(const d of [-1,1]){
   const end=d<0?'P':'S',x=d*5.921
   for(let j=0;j<6;j++){
     const name=j<3?'call'+(1+j+(d>0?3:0)):['fire','breach','acute'][j-3]+end
     const h=j<3?1.695-.206*j:1.052,u=j<3?.245:.243*(j-4)
     const board=(r,y,z,command,key)=>trace('deck',[x,1.62,36.235],[x+u+r,h+y,z],command,key)
     board(-.017,0,35.402,name,'aisle')
     board(.0225,.006,35.3915,'','legend')
     board(.0225,-.012,35.395,'','lamp')
     board(-.017,.026,35.389,'','well')
     trace('deck',[5.72*d,1.62,36.012],[x+u-.017,h,35.402],name,'aisle')
   }
   for(let i=0;i<3;i++){
     const n=1+i+(d>0?3:0),h=.592+.864*i
     const at=(u,y,w)=>[d*(7.402-w),h+y,36.251+d*u]
     const bunk=(point,command,key)=>trace('deck',[d*6.888,h+.024,36.24],point,command,key)
     for(const k of [-1,1]){
       const name=(k<0?'call':'clear')+n,cap=at(.201*k,0,.020)
       bunk(cap,name,'intercom '+n)
       bunk(at(.201*k,-.045,.004),'','legend')
       bunk(at(.201*k,.026,.007),'','well')
       trace('deck',[5.72*d,1.62,36.012],cap,name,'aisle',i===0)
     }
     bunk(at(0,.018,.007),'','speaker')
     bunk(at(0,.125,.004),'','intercom label')
     bunk(at(.112,.018,.006),'','microphone')
   }
   for(let i=0;i<2;i++){
     const n=7+i+(d>0?2:0),h=.711+.945*i
     const at=(dx,y,z)=>[d*7.57+dx,h+y,z]
     const bunk=(point,command,key)=>trace('upper',[d*7.522,h+.018,41.452],point,command,key)
     for(const k of [-1,1]){
       const name=(k<0?'call':'clear')+n,cap=at(.125*k,0,40.9325)
       bunk(cap,name,'intercom '+n)
       bunk(at(.125*k,-.0455,40.910),'','legend')
       bunk(at(.125*k,.026,40.913),'','well')
       trace('upper',[7.45*d,1.62,41.869],cap,name,'aisle',i===0)
     }
     bunk(at(0,-.004,40.912),'','speaker')
     bunk(at(0,.039,40.915),'','lamp')
   }
 }
}

test('the first visible surface distinguishes appliance and berth controls from fixed fittings',async()=>{
 const data=readFileSync(new URL('../../docs/viewer/vigilant/Vigilant.glb',import.meta.url))
 const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
   .register(()=>({name:'geometryOnly',loadTexture:async()=>null}))
   .parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
 scene.updateMatrixWorld(true)
 trim(scene)
 const reached=new Set()
 for(const {room,origin,x,h,z,key,action} of switches()){
   const label=[room,action,key,x,h,z].join(' ')
   const v=route(room),zone=v.zone||'deck',deck=spec.levels[zone]?.deck??spec.deck
   const start=new Vector3(...(origin||v.eye)),target=new Vector3(x,deck+h,z)
   if(origin){
     // Step around the table or privacy screen, never through the furniture.
     const s={pose:{},mode:'walk',zone,position:v.eye},sys=systems(s)
     for(const id of v.open||[])Object.assign(s.gateIndex[id],{open:true,progress:1})
     assert.ok(Math.abs(start.y-v.eye[1])<1e-6,label)
     assert.ok(sys.canWalk(start.x,start.z),label)
   }
   // Both ends and the 6 cm margin lie in the same room bounds used by trim.
   for(const p of [start,target]){
     assert.ok(p.z>35.06&&p.z<43.94&&p.x> -7.94&&p.x<5.44&&Math.abs(p.x)>4.06,label)
   }
   assert.ok(start.x*target.x>0,label)
   const ray=new Raycaster(start,target.clone().sub(start).normalize(),0,Math.min(4,start.distanceTo(target)+.06))
   const parts=scene.children.filter(g=>{
     const tag=spec.groups[g.name]
     return tag.layer==='inside'&&!v.open?.includes(tag.gate)
   })
   const hit=ray.intersectObjects(parts,true)[0]
   assert.ok(hit,label)
   let part=hit.object
   while(part.parent!==scene)part=part.parent
   const actual=fixtureHit(hit.point,spec.groups[part.name])
   assert.equal(actual,action,label+' hit '+hit.object.material.name+' at '+hit.point.toArray().join(', '))
   if(action)assert.ok(hit.point.distanceTo(target)<.06,label)
   if(!action||action==='panel:water'||action==='cassette')continue
   const id=actual.split(':')[0],fixture=fixtures.find(f=>f.id===id)
   assert.equal(fixture.view,room,label)
   assert.equal(spec.compartments.find(c=>c.id===fixture.room).zone,zone,label)
   reached.add(id)
 }
 assert.deepEqual([...reached].sort(),fixtures.map(f=>f.id).sort())
 checkIntercoms(scene)
})

test('labels, lamps, drains, inter-slat gaps and hidden controls never order an appliance',()=>{
 function press(x,h,z,system='deck',extra={}){
   return fixtureHit({x,y:(system==='upper'?spec.levels.upper.deck:spec.deck)+h,z},{layer:'inside',system,...extra})
 }
 for(const {room,x,h,z,action,key} of switches()){
   if(!action)continue // obstruction tests use the visible hit, not the hidden knob
   const system=route(room).zone||'deck'
   assert.equal(press(x,h,z,system),action,[room,action,key,x,h,z].join(' '))
   for(const extra of [{gate:'washP'},{layer:'skin'},{suit:true},{screen:'panel/SPINDLE'}]){
     assert.equal(press(x,h,z,system,extra),'')
   }
 }
 for(const x of [-4.703,4.703]){
   for(let j=0;j<4;j++)assert.equal(press(x,.7565+.037*j,35.705),'panel:water')
   assert.equal(press(x,.024,36.45,'hotel'),'panel:water')
   assert.equal(press(x,1.5,37.25),'')
   assert.equal(press(x,1.270,37.114,'serviceDeck'),'')
   assert.equal(press(x,.999,35.713,'hotel'),'')
 }
 assert.equal(press(-7.33,1.090,36.039,'upper'),'panel:water')
 assert.equal(press(-6.312,1.2155,36.1275,'upper'),'panel:water')
 assert.equal(press(-7.0055,1.124,38.1685),'panel:water')
 assert.equal(press(-7.0055,1.124,38.239,'upper'),'')
})

test('different oven controls leave the other two timers alone',()=>{
 const s={pose:{},gateIndex:{battery:{open:false}},environment:'earth',mode:'walk',position:route('pantry').eye}
 const {os,command,tick}=createSCS(s,fixtures)
 const run=action=>assert.equal(command(action),'',action)
 const timers=()=>['ovenA','ovenB','ovenG'].map(id=>os.fixtures[id])
 run('ovenA:set');run('ovenB:set');run('ovenG:heat')
 tick(1)
 assert.deepEqual(timers(),[30,30,29])
 run('ovenA:release');run('ovenG:hold')
 tick(1)
 assert.deepEqual(timers(),[29,30,29])
 run('ovenA:stop');run('ovenB:release')
 tick(1)
 assert.deepEqual(timers(),[0,29,29])
 run('tea:250');run('tea:pour')
 assert.ok(command('tea:150'))
 assert.equal(os.teaMl,250)
 tick(3)
 run('tea:150')
 assert.equal(os.teaMl,150)
})

function localDisplay(s,ctx){
 const scene=new Scene(),hull=new Group()
 for(const name of Object.keys(spec.groups))hull.add(Object.assign(new Group(),{name}))
 const old=globalThis.document
 try{
   // Each fixture is now lettered as paths. Check the exact message handed
   // to the real painter, plus the presence of ink inside its own atlas row.
   let strokes=0,depth=0
   const ink={...ctx,save(){depth++},restore(){depth--},stroke(){strokes++},
     fillText(){assert.fail('Unexpected plain text fallback')}}
   for(const op of ['fill','translate','rect','clip','arc','beginPath','closePath','moveTo','lineTo'])
     ink[op]=(...args)=>{
       if(op==='arc'&&args.length===6)assert.equal(typeof args.pop(),'boolean')
       assert.ok(args.every(Number.isFinite),op)
     }
   globalThis.document={createElement:()=>({getContext(){return {...ink,canvas:this}}})}
   return mountFixtures(scene,s,hull,(c,a,text,os)=>{
     const before=strokes
     assert.equal(c.canvas.width,640)
     assert.ok(a.row>=0&&a.row+a.lines<=c.canvas.height)
     drawAppliance(c,a,text,os)
     assert.equal(depth,0)
     assert.ok(strokes>before,text)
     ctx.fillText(text)
   })
 }finally{
   if(old===undefined)delete globalThis.document
   else globalThis.document=old
 }
}

test('mess keys, Systems buttons, heater displays and both four-lamp strips agree',()=>{
 const s={pose:{},gateIndex:{battery:{open:false}},environment:'earth',mode:'walk',position:route('pantry').eye}
 const {os,command,tick}=createSCS(s,fixtures)
 // Capture each painted strip in atlas order, keeping unchanged pixels between frames.
 const lamps=new Map()
 const update=localDisplay(s,{
   fillText(){},
   fillRect(x,y,w,h){if(w===640&&h===20)lamps.set(y,this.fillStyle)}
 })
 const run=action=>assert.equal(command(action),'',action)
 const key=(id,name)=>switches().find(t=>t.action===id+':'+name)
 function press(id,name){
   const {x,h,z}=key(id,name)
   run(fixtureHit({x,y:spec.levels.upper.deck+h,z},{system:'upper',layer:'inside'}))
 }
 function check(a,ta,b,tb){
   update()
   const names=['STOP','SET','HOLD','RELEASE']
   const strip=state=>names.map(name=>name===state?'#ffc063':'#1f3240')
   assert.deepEqual([...lamps.values()],[...strip(a),...strip(b)])
   for(const [unit,state,seconds] of [['A',a,ta],['B',b,tb]]){
     assert.deepEqual(reading('REHEAT '+unit,s),{seconds,paused:state==='SET'||state==='HOLD'})
   }
 }
 check('STOP',0,'STOP',0)
 assert.ok(command('ovenA:pause'))
 assert.ok(command('ovenB:release'))
 press('ovenA','set');press('ovenA','set');tick(1)
 check('SET',30,'STOP',0)
 run('ovenB');press('ovenA','release');tick(2)
 check('RELEASE',28,'RELEASE',28)
 press('ovenA','pause');press('ovenA','pause');tick(1)
 check('HOLD',28,'RELEASE',27)
 press('ovenA','set');press('ovenB','set');tick(1)
 check('SET',30,'SET',30)
 run('ovenA:hold');press('ovenB','release');tick(1)
 check('RELEASE',29,'RELEASE',29)
 run('ovenA:hold');press('ovenB','stop');tick(1)
 check('HOLD',29,'STOP',0)
 run('ovenA:hold');tick(29)
 check('STOP',0,'STOP',0)
 run('ovenB:heat');press('ovenB','pause');press('ovenB','release');tick(1)
 check('STOP',0,'RELEASE',29)
 os.power=0;os.version++;update()
 assert.deepEqual([...lamps.values()],Array(8).fill('#1f3240'))
})

test('the local readouts follow cycles, isolation and the sealed vacuum cassette',()=>{
 const s={pose:{},gateIndex:{battery:{open:false}},environment:'earth',mode:'walk',position:route('wash').eye}
 const {os,command,tick}=createSCS(s,fixtures)
 const texts=[]
 const update=localDisplay(s,{fillRect(){},fillText(value){texts.push(value)}})
 function expect(part){
   texts.length=0
   update()
   assert.ok(texts.some(t=>t.includes(part)),part+' in '+texts.join(', '))
 }
 expect('VACUUM  /  READY')
 assert.equal(command('toiletP'),'')
 expect('FLUSH  3 s')
 assert.ok(command('cassette'))
 tick(3)
 expect('VACUUM  /  READY')
 assert.equal(os.waste,0)
 assert.ok(Math.abs(os.cassette-.3)<1e-7)
 os.cassette=30
 tick(.1)
 expect('VACUUM  /  FULL')
 assert.ok(command('toiletS'))
 assert.equal(command('cassette'),'')
 expect('CASSETTE  /  0.0 L')
 assert.equal(command('tapP:cold'),'')
 expect('12 °C')
 assert.equal(command('supply'),'')
 expect('OFF')
 assert.equal(command('ovenG:heat'),'')
 expect('HEAT  30 s')
 assert.equal(command('ovenG:hold'),'')
 expect('HOLD  30 s')
 texts.length=0
 tick(1)
 update()
 assert.deepEqual(texts,[])
})
