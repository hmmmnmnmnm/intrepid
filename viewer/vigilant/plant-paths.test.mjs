import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {bindMachinery} from './machinery.js'
import {fixtureHit} from './fixtures.js'
import {bunkHit} from './crew-visual.js'
import {beds,fullStock} from './plant.js'
import {bridgeField} from './bridge.js'
import {reading} from './instruments.js'
import {createSCS} from './scs.js'
import {systems} from './systems.js'
import {readOrder} from './orders.js'
import spec from './ship.json' with {type:'json'}

const d1=spec.deck,d2=spec.levels.service.deck,d3=spec.levels.upper.deck
const vector=(...xyz)=>new T.Vector3(...xyz)
const close=(x,target,name,tol=.0016)=>assert.ok(Math.abs(x-target)<tol,name+' expected '+target+', measured '+x)
const sides=[[-1,'P'],[1,'S']]
const mat=m=>m.material.name.replace(/^Deck *\| */,'').split('.')[0]
const main=(bed,d)=>({system:'serviceDeck',o:[d*(1.79+1.176*(bed-1)),d2+.613,50.733],dx:0,dz:1,
  spindle:.245,reach:.272,grip:.132,crank:.075,index:.100})
const fore=d=>({system:'deck',o:[d*3.724,d1+1.238,33.98],dx:-d,dz:0,
  spindle:.300,reach:.200,grip:.105,crank:.068,index:.085})
const panel=(d,z)=>({system:'serviceDeck',o:[d*.845,d2+.98,z],dx:-d,dz:0})
const at=({o:[x,y,z],dx,dz},u=0,h=0,w=0)=>vector(x+dz*u+dx*w,y+h,z-dx*u+dz*w)
function local(face,p){
 const {dx,dz}=face
 const {x,y,z}=p.clone().sub(at(face))
 return vector(dz*x-dx*z,y,dx*x+dz*z)
}
const passive=action=>!action||action.startsWith('panel:')
const box=points=>new T.Box3().setFromPoints(points)

async function prepare(){
 const data=readFileSync(new URL('../../docs/viewer/vigilant/Vigilant.glb',import.meta.url))
 const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
   .register(()=>({name:'geometryOnly',loadTexture:async()=>null}))
   .parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
 let links
 const rig=bindMachinery(scene,spec,list=>{links=list})
 const meshes=[]
 for(const group of scene.children){
   const tags=spec.groups[group.name]
   if(tags?.layer!=='inside'||tags.gate||tags.plug||tags.suit)continue
   group.traverse(m=>{
     if(!m.isMesh)return
     m.userData.info=tags
     meshes.push(m)
   })
 }
 function pick(point,m){
   const tags=m.userData.info
   return fixtureHit(point,tags)||bunkHit(point,tags)||rig.pick(point,tags)
 }
 // Narrow the triangle list once in the initial pose. Keep the original,
 // mutable position/normal buffers so every ray sees the actual SCS stroke.
 function station(face,extent){
   const {system}=face
   const width=extent||[.65,.95,.55]
   const region=new T.Box3().setFromPoints([at(face,...width),at(face,...width.map(x=>-x))])
   const localMeshes=[],parts=[]
   for(const m of meshes){
     const info=m.userData.info
     if(info.system!==system)continue
     const {index,attributes}=m.geometry,p=attributes.position
     if(!index)continue
     assert.ok(m.matrixWorld.equals(new T.Matrix4()))
     const ids=[],near=[]
     for(let i=0;i<p.count;i++){
       const z=p.getZ(i)
       if(z<region.min.z||z>region.max.z)continue
       const x=p.getX(i)
       if(x<region.min.x||x>region.max.x)continue
       const y=p.getY(i)
       if(y<region.min.y||y>region.max.y)continue
       ids.push(i)
     }
     if(!ids.length)continue
     const active=new Set(ids)
     for(let i=0;i<index.count;i+=3){
       const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2)
       if(active.has(a)||active.has(b)||active.has(c))near.push(a,b,c)
     }
     const g=new T.BufferGeometry()
     g.setAttribute('position',p);g.setIndex(near)
     g.boundingSphere=new T.Sphere(at(face),2)
     const view=new T.Mesh(g,m.material)
     view.userData.info=info
     localMeshes.push(view)
     parts.push({m,ids,p,normal:attributes.normal,index:g.index,name:mat(m)})
   }
   const cast=(u,h,offset=.35,du=0,dv=0)=>{
     const origin=at(face,u+du,h+dv,offset)
     const dir=at(face,u,h).sub(origin).normalize()
     const hit=new T.Raycaster(origin,dir,0,Math.hypot(offset,du,dv)+.53)
       .intersectObjects(localMeshes,false).find(h=>h.object.visible)
     if(!hit)return {}
     return {name:mat(hit.object),point:local(face,hit.point),action:pick(hit.point,hit.object),screen:hit.object.userData.info.screen}
   }
   return {face,parts,cast}
 }
 return ()=>{
   const s={order:readOrder(),pose:{},environment:'earth',mode:'walk',zone:'deck',
     position:[0,-1.2,48],seat:{id:'systems'},eva:{phase:'idle',pressure:101,suit:0,locked:false}}
   const sys=systems(s)
   sys.configure('earth')
   const {os,command,tick}=createSCS(s,[],sys)
   const show=()=>{sys.tick(0);tick(0);rig.update(s);scene.updateMatrixWorld(true)}
   const set=id=>{assert.equal(command(id),'',id);show()}
   show()
   return {links,s,os,rig,set,show,tick,command,station}
 }
}

// In the modeller's frame u is reader-right, h is up, w faces the operator.
// A common link must translate with both pins. It must never rotate about
// one spindle, stretch or leave one handle behind.
function moving(st){
 const {face,parts}=st
 const {spindle,crank,reach,index,grip}=face
 const pin=crank/Math.SQRT2
 const pair=[]
 const tie=[]
 for(const k of [-1,1]){
   const hub=spindle*k,handles=[],pins=[]
   const groups=new Map()
   for(const {name,p,ids,normal} of parts){
     if(!['panel','rubber','steel','lime','ochre'].includes(name))continue
     for(const i of ids){
       const here=()=>local(face,vector().fromBufferAttribute(p,i))
       const before=here()
       const {x,y,z}=before
       const norm=()=>vector().fromBufferAttribute(normal,i)
       if(name==='panel'){
         if(k===1&&Math.abs(x+pin)<spindle+.019&&Math.abs(y-pin)<.017&&Math.abs(z+.052)<.016)
           tie.push({here,before})
         continue
       }
       if(x<hub-index-.002||x>hub+reach+.002||Math.abs(y)>.090||z<-.076||z>.019)continue
       const point={here,before,norm,start:norm()}
       handles.push(point)
       if(!groups.has(name))groups.set(name,[])
       groups.get(name).push(before)
       if(name==='steel'&&Math.abs(x-hub+pin)<.012&&Math.abs(y-pin)<.012&&z<-.049)pins.push(before)
     }
   }
   for(const name of ['steel','rubber','ochre','lime'])assert.ok(groups.has(name),name+' missing on '+JSON.stringify(face.o))
   const sleeve=box(groups.get('rubber'))
   close(sleeve.min.x-hub,reach-.009-grip,'sleeve root')
   close(sleeve.max.x-hub,reach-.009,'sleeve tip')
   close(sleeve.getSize(vector()).y,.0344,'diameter in plane',.0024)
   close(sleeve.getSize(vector()).z,.0344,'diameter in depth',.0024)
   close(box(groups.get('lime')).getCenter(vector()).x-hub,.024-index,'open witness')
   assert.ok(pins.length,'no drive pin')
   const centre=box(pins).getCenter(vector())
   close(centre.x,hub-pin,'open pin lateral');close(centre.y,pin,'open pin elevation')
   pair.push({handles,hub})
 }
 assert.ok(tie.length,'missing tie rod')
 const span=box(tie.map(q=>q.before))
 close(span.min.x,-spindle-pin-.0155,'left clevis')
 close(span.max.x,spindle-pin+.0155,'right clevis')
 close(span.getCenter(vector()).y,pin,'bar height')
 close(span.getCenter(vector()).z,-.052,'bar depth')
 return (open,portion=open?0:1)=>{
   const angle=-Math.PI*portion/2,axis=vector(face.dx,0,face.dz)
   const turn=3*Math.PI/4+angle
   for(const {handles,hub} of pair){
     for(const {before,here,norm,start} of handles){
       const pivot=vector(hub,0,0)
       const wanted=before.clone().sub(pivot).applyAxisAngle(vector(0,0,1),angle).add(pivot)
       const current=here()
       close(current.distanceTo(wanted),0,'rigid rotation at '+before.toArray()+' to '+current.toArray(),.00002)
       const expected=start.clone().applyAxisAngle(axis,angle)
       close(norm().distanceTo(expected),0,'normal follows grip',.0002)
     }
   }
   for(const {here,before} of tie){
     const expected=before.clone()
     expected.x+=pin+crank*Math.cos(turn)
     expected.y+=crank*Math.sin(turn)-pin
     close(here().distanceTo(expected),0,'link on both pins',.00002)
   }
 }
}

function levers(st,id,open){
 const {cast,face}=st
 const {reach,grip,spindle,index,crank}=face
 const command='feed:'+id
 const check=(u,h)=>{
   const result=cast(u,h)
   assert.ok(result.name,id+' no surface at '+[u,h])
   assert.ok(passive(result.action),id+' '+result.name+' at '+[u,h]+' invokes '+result.action)
 }
 for(const hub of [-spindle,spindle]){
   const hand=(a,b=0)=>open?[hub+a,b]:[hub+b,-a]
   for(const f of [.2,.5,.8])for(const across of [-.006,0,.006]){
     const [u,h]=hand(reach-.009-grip*f,across)
     const hit=cast(u,h)
     assert.equal(hit.name,'rubber',id+' grip '+[u,h])
     assert.equal(hit.action,command,id+' grip '+[u,h])
   }
   const middle=reach-.009-grip/2
   // Aim from both shoulders, above and below. The first intersection
   // must still be on the sleeve and dispatch only the selected bed.
   for(const [x,y] of [[-.56,.35],[.56,.35],[0,.55],[0,-.25]]){
     const hit=cast(...hand(middle),.7,x,y)
     assert.equal(hit.name,'rubber',id+' oblique '+[x,y])
     assert.equal(hit.action,command)
     const spindleHit=cast(hub,0,.7,x,y)
     assert.ok(spindleHit.name)
     assert.ok(passive(spindleHit.action),id+' spindle '+[x,y])
   }
   const trigger=cast(...hand(reach-.009-grip*.65,-.0265))
   assert.equal(trigger.name,'ochre')
   assert.equal(trigger.action,command)
   // Old grip location, spindle, bright witness, shank, index labels,
   // trigger flank, and the projected gap just beyond the sleeve.
   check(...(open?[hub,-middle]:[hub+middle,0]))
   check(hub,0)
   check(...hand(.024-index))
   check(...hand(.04))
   check(hub,index+.010)
   check(hub-index-.020,0)
   for(const b of [-.036,.026])check(...hand(middle,b))
   check(...hand(reach+.012))
 }
 if(face.system==='serviceDeck'){
   // Lamp, ID, top frame, both line labels, dark glass and lower cabinet.
   for(const [u,v] of [[.245,.844],[0,.829],[.449,.916],[-.245,.808],[.245,.808],[0,1.152],[0,.295],[.523,.480]])check(u,v-.613)
   assert.equal(cast(0,1.152-.613).screen,'panel/FEED '+id[1])
   const centre=(Number(id[1])%2?-.160:.160)*(id[2]==='S'?1:-1)
   for(const u of [centre-.252,centre,centre+.252]){
     const pane=cast(u,1.154-.613)
     assert.equal(pane.screen,'panel/FEED '+id[1])
     close(pane.point.z,.200-.423,'inset glass')
   }
   for(const k of [-1,1])assert.notEqual(cast(centre+k*.274,1.154-.613).screen,'panel/FEED '+id[1])
   for(const [u,lit] of [[-.245,'amber'],[.245,'aqua']]){
     const lamp=cast(u,.844-.613)
     // Lamp sits on a raised dark socket above the engraved seam panel.
     assert.equal(lamp.name,open?lit:'frame')
     for(const offset of [-.048,.048])assert.equal(cast(u+offset,.844-.613).name,open?lit:'frame')
     assert.equal(cast(u+.065,.844-.613).name,'frame')
     assert.equal(lamp.action,'panel:power')
   }
 }
 check((open?-1:1)*crank/Math.SQRT2,crank/Math.SQRT2)
 return cast(...(open?[-spindle+reach-.009-grip/2,0]:[spindle,-reach+.009+grip/2])).action
}

const start=await prepare()
test('both 34 mm grips, fixed index, crank pins and connecting rod follow one feed on D2 and D1',()=>{
 const {station,os,set}=start()
 for(const [d,side] of [[1,'S'],[-1,'P']]){
   for(let n=1;n<=5;n++){
     const id='B'+n+side
     const stands=[station(main(n,d))]
     if(n===1)stands.push(station(fore(d)))
     const verify=stands.map(moving)
     for(let pass=0;pass<=2;pass++){
       const open=pass!==1
       assert.equal(os.feeds[id],open)
       const commands=stands.map((st,i)=>{verify[i](open);return levers(st,id,open)})
       if(pass===2)break
       const before={...os.feeds}
       set(open?commands[0]:commands.at(-1))
       assert.deepEqual(os.feeds,{...before,[id]:!open})
     }
   }
 }
})

test('B1S shuts down the last live bed at the D2 grip and restores it at D1 without relighting',()=>{
 const {station,os,set,command,tick,s,show}=start()
 const gallery=station(main(1,1))
 const forward=station(fore(1))
 for(let i=0;i<3;i++)set('bridge:systems.right.FLOW:-1')
 for(const id of beds)if(id!=='B1S')set('feed:'+id)
 set('thrust:5')
 function verify(open,thrust){
   assert.equal(os.feeds.B1S,open)
   assert.equal(os.beds,Number(open))
   assert.equal(os.connected,open?os.stock.B1S:0)
   assert.equal(os.drive.thrust,thrust)
   assert.equal(reading('FEED 1',s).stbd,open)
   assert.equal(reading('FEED 1',s).port,false)
   assert.ok(bridgeField(s,'systems','FLOW').includes('S '+os.stock.B1S.toFixed(2)+' t '+(open?'open':'closed')))
   for(const face of ['captain','pilot','reliefFlight']){
     const value=reading(face,s)
     assert.equal(value.thrust,os.drive.thrust.toFixed(1))
     assert.equal(value.left,os.propellant.toFixed(1))
   }
 }
 verify(true,40)
 const kilograms=os.drive.flow
 tick(1);show()
 close(os.stock.B1S,fullStock.B1S-kilograms/1000,'B1S mass flow',1e-8)
 for(const id of beds)if(id!=='B1S')assert.equal(os.stock[id],fullStock[id])
 set(levers(gallery,'B1S',true))
 verify(false,0)
 assert.match(os.trip,/feed/i)
 assert.match(command('thrust:5'),/feed/i)
 assert.equal(os.drive.setting,0)
 const before=os.stock.B1S
 tick(1);show()
 assert.equal(os.stock.B1S,before)
 set('ack')
 set(levers(forward,'B1S',false))
 verify(true,0)
 assert.equal(os.drive.setting,0)
 set('thrust:5')
 verify(true,40)
 set('thrust:0')
 for(const id of beds)if(id!=='B1S')set('feed:'+id)
})

function assertPassive(result,note){
 assert.ok(result.name,note+' missed all station geometry')
 assert.ok(passive(result.action),note+' hit '+result.name+' at '+(result.point.z*1000).toFixed(2)+' mm and invoked '+result.action)
}

test('64 D2 repeater bars rotate in linked sets while fixed wells, trim and status stay passive',()=>{
 const {station,os,set}=start()
 for(const [d,side] of sides){
   for(const [n,z] of [[1,40.72],[7,42.5],[6,45],[2,47.5],[3,54.4],[4,58.92],[5,64.56],[5,68.57]]){
     const {cast}=station(panel(d,z))
     const id='B'+n+side,action='feed:'+id
     for(const open of [true,false]){
       assert.equal(os.feeds[id],open)
       for(const u of [-.502,.502])for(const v of [.106,-.093]){
         const bar=cast(u+(open?.031:0),v+(open?0:.031))
         assert.equal(bar.name,'ochre',id+' bar at '+[u,v])
         assert.equal(bar.action,action)
         const centre=cast(u,v)
         assert.equal(centre.name,v>0?'aqua':'amber')
         assert.equal(centre.action,action)
         for(const [a,b] of [open?[0,.031]:[.031,0],open?[0,-.031]:[-.031,0],[.028,.028],[.056,0],[-.056,0],[0,.065]])
           assertPassive(cast(u+a,v+b),id+' fixed well '+[u+a,v+b])
       }
       assertPassive(cast(0,0),id+' status')
       const before={...os.feeds}
       set(cast(.502,.106).action)
       assert.deepEqual(os.feeds,{...before,[id]:!open})
     }
   }
 }
})

test('D2 isolation knobs cannot toggle by touching a fixed well or bypass local tag clearance',()=>{
 const {station,s,os,set,command}=start()
 assert.equal(spec.access.length,101)
 for(const a of spec.access){
   const {id}=a
   const o=spec.hull.find(f=>f.station===id).accessPoint
   const dx=Math.sign(a.target[0]-o[0]),dz=Math.sign(a.target[2]-o[2])
   const {cast}=station({system:'stations',o,dx,dz},[.14,.14,.15])
   const action='service:'+id
   for(const held of [false,true]){
     const centre=cast(0,.006)
     assert.equal(centre.name,'ochre')
     assert.equal(centre.action,action)
     const indicator=cast(held?.016:0,.006+(held?0:.016))
     assert.equal(indicator.name,'ink')
     assert.equal(indicator.action,action)
     for(const sign of [-1,1]){
       const well=cast(held?0:sign*.016,.006+(held?sign*.016:0))
       assert.equal(well.name,'seam')
       assert.equal(well.action,'panel:'+id)
     }
     assertPassive(cast(.0135,.069),id+' lamp')
     if(!['svcB1P','svcB3P','svcB6P','svcB6S'].includes(id))break // One complete SCS cycle for each face orientation.
     if(held){
       s.zone='deck'
       assert.match(command(centre.action),/D2 panel/)
       assert.equal(os.isolated[id],true)
     }
     s.zone='service';s.seat=null;s.position=[...a.eye]
     set(centre.action)
     assert.equal(!!os.isolated[id],!held)
     assert.equal(!!os.service.tags[id],!held)
   }
 }
})

test('the six D1 bails and two crown isolators drive only the associated feed',()=>{
 const {station,os,set}=start()
 for(const [d,side] of sides){
   for(const [n,z] of [[7,41.06],[3,54.41],[4,58.92]]){
     const {cast}=station({system:'deck',o:[d*.88,d1+.9,z],dx:-d,dz:0})
     const id='B'+n+side
     for(const v of [.075,-.075]){
       const before={...os.feeds}
       for(const u of [-.075,0,.075]){
         const hit=cast(u,v)
         assert.equal(hit.name,'rubber')
         assert.equal(hit.action,'feed:'+id)
         assertPassive(cast(u,-v),id+' vacated bail')
       }
       for(const [u,h] of [[0,0],[.17,v],[-.17,v],[.27,0]])assertPassive(cast(u,h),id+' bail hardware')
       set(cast(0,v).action)
       assert.deepEqual(os.feeds,{...before,[id]:v<0})
     }
   }
   const {cast}=station({system:'upper',o:[d*.8665,d3+1.271,45+d*.425],dx:-d,dz:0})
   const id='B6'+side
   for(const open of [true,false]){
     const centre=cast(0,0),before={...os.feeds}
     assert.equal(centre.name,'ochre')
     assert.equal(centre.action,'feed:'+id)
     assertPassive(cast(open?.016:0,open?0:.016),id+' fixed well')
     set(centre.action)
     assert.deepEqual(os.feeds,{...before,[id]:!open})
   }
 }
})

test('sample and transfer valves couple to actual return state and cannot start with an A3 filter withdrawn',()=>{
 const {station,os,set,command}=start()
 const sample=station({system:'serviceDeck',o:spec.sampleValve.hub,dx:0,dz:1})
 const transfers=sides.map(([d,side])=>({
   action:d<0?'air':'recovery',side,
   stands:Array.from({length:5},(_,i)=>station({system:'serviceDeck',o:[d*(1.79+1.176*i),d2+.716,61.899],dx:0,dz:1}))
 }))
 function valve(st,action,open){
   const {cast}=st,u=action==='sample'?.116:.090
   const handle=cast(...(open?[u,0]:[0,-u]))
   assert.equal(handle.name,'rubber')
   assert.equal(handle.action,action)
   const trigger=cast(...(open?[u,-.0265]:[-.0265,-u]))
   assert.equal(trigger.name,'ochre')
   assert.equal(trigger.action,action)
   assertPassive(cast(0,0),action+' spindle')
   assertPassive(cast(...(open?[0,-u]:[u,0])),action+' vacated grip')
   return handle.action
 }
 const check=()=>{
   valve(sample,'sample',os.sample)
   for(const {action,stands} of transfers)
     for(const st of stands)valve(st,action,os[action]&&(action==='air'||os.sample))
 }
 check()
 set(valve(sample,'sample',true))
 assert.equal(os.sample,false)
 assert.equal(os.recovery,true)
 check()
 set(valve(sample,'sample',false))
 check()
 for(const {action,side,stands} of transfers){
   const filter='filter:'+side
   assert.match(command(filter),/stop/i)
   set(valve(stands[0],action,true))
   assert.equal(os[action],false)
   check()
   set(filter)
   assert.equal(os.withdraw[side],true)
   assert.match(command(valve(stands[4],action,false)),/A3/)
   assert.equal(os[action],false)
   check()
   set(filter)
   set(valve(stands[4],action,false))
   assert.equal(os[action],true)
   check()
 }
})

test('all six D1 breaker pairs have mutually exclusive trip and reset bars',()=>{
 const {station,os,set}=start()
 for(const [d,side] of sides)for(const [bank,z,q] of [['F',50.156,1],['A',52.055,-1],['H',61.35,1]]){
   const hot=bank==='H'
   const {cast}=station({system:'deck',o:[d*11,d1,z],dx:0,dz:q},[1.05,1.85,.45])
   const id=hot?'loop:'+side:'plant:'+bank+side
   const online=()=>hot?os.loops[side]:os.plants[bank+side]
   const trip=()=>cast(-.697,.463)
   const reset=()=>cast(.697,.412)
   const ready=reset().point.z
   assert.equal(online(),true)
   assert.equal(trip().name,'ochre')
   assert.equal(trip().action,id)
   assert.equal(reset().name,'panel')
   assertPassive(reset(),id+' live reset')
   for(const [u,h] of [[-.697,.433],[-.697,.492],[.697,.48],[.216,.929]])assertPassive(cast(u,h),id+' desk')
   assert.equal(cast(.432,.929).action,'ack')
   set(trip().action)
   assert.equal(online(),false)
   assertPassive(trip(),id+' inactive trip')
   assert.equal(reset().action,id)
   assert.equal(cast(.216,.929).action,id)
   close(reset().point.z-ready,.012,'reset stroke',.00001)
   set(reset().action)
   assert.equal(online(),true)
   assert.equal(trip().action,id)
   close(reset().point.z,ready,'reset returns',.00001)
 }
})

test('D1 pressure thresholds and alarm bars exclude their fixed hardware',()=>{
 const {station,set}=start()
 for(const [d,side] of sides){
   const gates=['gate:lift','gate:liftIn','gate:station']
   for(const [i,z] of [63.65,65.152,67.064].entries()){
     const {cast}=station({system:'deck',o:[d*.9,d1+1.501,z],dx:-d,dz:0})
     for(const u of [.038,.046,.054]){
       const key=cast(u,0)
       assert.equal(key.name,'panel')
       assert.equal(key.action,gates[i])
     }
     for(const h of [-.021,.021])assertPassive(cast(.046,h),gates[i]+' rim')
     assertPassive(cast(.054,.123),gates[i]+' status')
   }
   const cabinets=d<0?[3.413,6.04,7.39,8.715]:[4.465,5.855,7.245,8.635]
   for(const [i,x] of cabinets.entries()){
     const id=['air','supply','loop:'+side,'air'][i]
     const {cast}=station({system:'deck',o:[x*d-.118,d1+.888,50.114],dx:0,dz:1})
     for(const held of [false,true]){
       const bar=cast(0,0)
       assert.equal(bar.name,'ochre')
       assert.equal(bar.action,id)
       const mark=cast(held?.016:0,held?0:.016)
       assert.equal(mark.name,'ink')
       assert.equal(mark.action,id)
       assertPassive(cast(held?0:.016,held?.016:0),id+' well')
       assertPassive(cast(.258,0),id+' contact lamp')
       set(bar.action)
     }
   }
 }
})

test('B1S motion runs through both cranks and pins over 380 ms and reverses in flight',()=>{
 const {station,rig,set,os}=start()
 const stations=[station(main(1,1)),station(fore(1))]
 const measure=stations.map(moving)
 assert.equal(rig.travel(0),false)
 const pose=f=>{
   for(const check of measure)check(f===0,f*f*(3-2*f))
 }
 const step=f=>{assert.equal(rig.travel(.095),true);pose(f)}
 for(const f of [0,1]){
   set('feed:B1S')
   assert.equal(os.feeds.B1S,f===1)
   pose(f)
   for(let i=1;i<=4;i++)step(f===0?i/4:1-i/4)
   assert.equal(rig.travel(.095),false)
 }
 set('feed:B1S');step(.25);step(.5)
 set('feed:B1S');pose(.5);step(.25);step(0)
 assert.equal(rig.travel(.095),false)
 for(const st of stations)levers(st,'B1S',true)
})

test('D1 keybank on every converter and heat desk picks only its caps and tracks real plant state',()=>{
 const {station,s,os,rig,set,show,command}=start()
 for(const [d,side] of sides)for(const [bank,z,q] of [['F',50.156,1],['A',52.055,-1],['H',61.35,1]]){
   // Reader-right, up and out from the actual mounting face on either side.
   const face={system:'deck',o:[d*11,d1+1.31,z+q*.175],dx:0,dz:q}
   const {cast,parts}=station(face,[.91,.98,.20])
   const hot=bank==='H',unit=hot?side:bank+side,id=(hot?'loop:':'plant:')+unit
   const selector=[-.776,-.366,.100],isolate=[.767,-.366,.0685]
   const reset=[.216,-.381,.076],ack=[.432,-.381,.076]
   const check=(where,expected,du=0,dv=0)=>{
     const [x,y,w]=where,u=x+du,v=y+dv,hit=cast(u,v),note=id+' at '+[u,v,w]
     assert.ok(hit.name,note+' missed desk')
     // The recessed centre screw, crown and pointer have three distinct depths.
     const depth=where!==selector?w:hit.name==='ink'?.102:du||dv?.100:.0988
     close(hit.point.z,depth,note,.00105)
     if(expected)assert.equal(hit.action,expected,note+' on '+hit.name)
     else assertPassive(hit,note)
     return hit.action
   }
   const fixed=(u,v)=>assertPassive(cast(u,v),id+' fixed '+[u,v])
   // Measure the exported parts, not the authored constants. Packed
   // local X and Y resolve to about 0.24 and 0.06 mm, Z to 1.95 mm.
   const vertices=parts.flatMap(({p,ids,name})=>ids.map(i=>[name,local(face,vector().fromBufferAttribute(p,i))]))
   const gauge=([x,y,w],width,height,name=cast(x,y).name)=>{
     const points=vertices.filter(([m,v])=>m===name&&Math.abs(v.x-x)<width&&Math.abs(v.y-y)<height&&
       v.z>=w-.004&&v.z<=w+.004).map(([,v])=>v)
     assert.ok(points.length>3,id+' missing '+name+' at '+x)
     const b=box(points),size=b.getSize(vector()),mid=b.getCenter(vector()),note=id+' '+name+' at '+x
     close(mid.x,x,note,.00035);close(mid.y,y,note,.00035)
     close(size.x,width,note+' width',.00045);close(size.y,height,note+' height',.00045)
   }
   gauge(ack,.032,.032);gauge(reset,.032,.032)
   gauge(isolate,.032,.032,'oxide');gauge(selector,.040,.040,'steel')
   gauge([-.776,-.354,.102],.0025,.012,'ink')
   gauge([-.432,-.355,.0785],.014,.004,'lime')
   // Sample a real outward-facing glyph triangle, not whitespace in
   // the nominal text box. Avoid the live ink pointer on the selector.
   function label(x,y){
     for(const {name,p,index} of parts){
       if(name!=='ink')continue
       const vertex=i=>local(face,vector().fromBufferAttribute(p,index.getX(i)))
       for(let i=0;i<index.count;i+=3){
         const a=vertex(i)
         if(Math.abs(a.x-x)>.052||Math.abs(a.y-y)>.010)continue
         const c=a.add(vertex(i+1)).add(vertex(i+2)).divideScalar(3)
         if(Math.hypot(c.x+.776,c.y+.366)<.023)continue
         if(cast(c.x,c.y).name==='ink')return [c.x,c.y]
       }
     }
     assert.fail(id+' has no visible ink near '+[x,y])
   }
   const legends=[-.432,-.216,0,.216,.432].map(x=>label(x,-.338))
   legends.push(label(.767,-.314),label(-.776,-.314))
   function verify(live){
     assert.deepEqual({...os.plants,...os.loops},{FP:true,FS:true,AP:true,AS:true,P:true,S:true,[unit]:live},id)
     assert.equal(os.capacity,live||hot?1800:1350,id)
     assert.equal(os.area,live||!hot?1800:900,id)
     assert.equal(os.alert,live?'':hot?'Reduced cooling area':'Reduced converter capacity',id)
     for(const page of ['systems','reliefFlight','battleHelm']){
       const data=reading(page,s)
       assert.equal(data.capacity,os.capacity,page)
       assert.equal(data.surplus,Math.round(os.surplus),page)
     }
     const desk=reading(bank+side,s)
     if(hot)assert.equal(desk.loop,live,id)
     else assert.deepEqual(desk.units,['FP','FS','AP','AS'].map(k=>os.plants[k]),id)
     assert.equal(cast(-.697,.463-1.31).action,live?id:'panel:power',id+' trip bar')
     assert.equal(cast(.697,.412-1.31).action,live?'panel:power':id,id+' reset bar')
     for(const k of [-1,1]){
       for(const [a,b] of [[k*.013,0],[0,k*.013],[k*.013,k*.013],[k*.013,-k*.013]]){
         check(ack,'ack',a,b);check(reset,!live&&id,a,b)
       }
       // A 0.2 mm miss at the cap silhouette must not switch the
       // circuit by contacting its fixed rubber seal, including corners.
       for(const [x,y] of [ack,reset])for(const [a,b] of [[k,0],[0,k],[k,k],[k,-k]])
         fixed(x+a*.0162,y+b*.0162)
       for(const [a,b] of [[k,0],[0,k]]){
         check(isolate,live&&id,.012*a,.012*b)
         check(selector,id,.017*a,.017*b)
       }
       // Orthogonal first hits on blank rails, skirts and the old large
       // hit regions. Also reject synthetic contacts at live face depth.
       for(const [cap,r,old] of [[ack,.018,.071],[reset,.018,.071],[isolate,.018,.045],[selector,.022,.060]]){
         const [x,y,w]=cap
         for(const [du,dv] of [[k*r,0],[0,k*r],[k*old,0],[0,k*.030]]){
           fixed(x+du,y+dv)
           assert.equal(rig.pick(at(face,x+du,y+dv,w),face),'panel:power',id+' old hit footprint')
         }
       }
       for(const [cap,d] of [[isolate,.0125],[selector,.015]])for(const a of [-1,1])
         fixed(cap[0]+k*d,cap[1]+a*d)
       for(const v of [.244,.095,-.054])fixed(k*.79,v)
       assert.equal(cast(k*.79,.244).name==='lime',live,id+' tower')
       const guard=cast(.767+k*.035,-.366)
       assert.equal(guard.name,'steel',id+' guard')
       close(guard.point.z,.080,id+' guard depth')
       assertPassive(guard,id+' guard')
     }
     for(const u of [-.432,-.216,0])fixed(u,-.381)
     for(const [x,y] of legends)fixed(x,y)
     fixed(-.432,-.355)
     assert.equal(cast(-.432,-.355).name==='lime',live,id+' channel light')
     // The local pointer turns from 12 to 9 o’clock on reversed faces too.
     for(const [u,v,on] of [[-.776,-.354,live],[-.788,-.366,!live]]){
       assert.equal(cast(u,v).name==='ink',on,id+' pointer')
       check([u,v,on?.102:.100],id)
     }
   }
   for(const [x,y,w] of [ack,reset,isolate,selector]){
     for(const dz of [-.025,.010])assert.equal(rig.pick(at(face,x,y,w+dz),face),'panel:power',id+' off face')
   }
   function acknowledge(){
     os.trip='Test trip';show()
     assert.equal(os.alert,'Test trip')
     set(check(ack,'ack'))
     assert.equal(os.trip,'')
   }
   verify(true)
   acknowledge();check(reset,false)
   set(check(isolate,id))
   acknowledge();verify(false);check(isolate,false)
   set(check(reset,id));verify(true)
   set(check(selector,id));verify(false)
   set(check(selector,id));verify(true)
   // The final unit cannot be isolated by either physical input.
   const peers=Object.keys(hot?os.loops:os.plants).filter(k=>k!==unit)
   const togglePeers=()=>peers.forEach(k=>set((hot?'loop:':'plant:')+k))
   togglePeers()
   for(const cap of [isolate,selector]){
     assert.equal(command(check(cap,id)),hot?'Restore the other loop and cooler circuits first':'Retain one converter for essential loads')
     show()
     assert.equal(cast(-.432,-.355).name,'lime')
     assert.equal(cast(-.776,-.354).name,'ink')
     assert.equal((hot?os.loops:os.plants)[unit],true)
   }
   togglePeers()
 }
})
