import {tour,validList,collection} from './tour.js'
import {outside,projectFitting} from './hardware.js'
import {portrait} from './framing.js'
import {PerspectiveCamera,Vector3,MathUtils} from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {controls,places} from './interface.js'
import {flightControls} from '../control/flight.js'
import {vigilantSound} from './sound.js'
import bank from '../sound/intrepid.mp3'
import {route} from './views.js'
import {systems,height,inside,liftRect,smooth,eyeHeight,inTube} from './systems.js'
import {departure,roomPosition} from './inspection.js'
import {stage} from './stage.js'
import {applyPosture,readOrder,writeOrder,readiness,stow,sledStep} from './orders.js'
import spec from './ship.json' with {type:'json'}

const canvas=document.querySelector('#scene'),abort=new AbortController()
const on=(el,key,fn,opts={})=>el.addEventListener(key,fn,{...opts,signal:abort.signal})
const camera=new PerspectiveCamera(42,1,.035,4200)
camera.rotation.order='YXZ'
const orbit=new OrbitControls(camera,canvas)
orbit.minDistance=.17;orbit.maxDistance=980;orbit.autoRotateSpeed=.61
const s={order:readOrder(),pose:{},position:[0,0,0],heading:0,environment:'earth',mode:'orbit',zone:'deck',high:false}
const sys=systems(s),g=sys.g,flight=flightControls(s),keys=new Set()
const ui=controls(document.querySelector('#ui'),canvas,s,on,act)
const sound=vigilantSound(s,bank,document,on)
const live=()=>s.mode==='walk'&&!s.chase
const validTank=new Set(Object.values(spec.groups).map(t=>t.tank).filter(Boolean))
const validEnv=id=>places.some(e=>e.id===id)
let rig,frame,stick=[0,0],pointer,previous=0,refresh=0,ready=false
let handledHash=location.hash
let previousTrip=history.state?.trip,previousPanel=history.state?.panel,adjusted=false
s.resume=history.state?.resume
orbit.addEventListener('start',()=>{adjusted=true})
function updateHash(){
 // A browser navigation can arrive just before a frame. Leave the incoming
 // fragment alone until hashchange has handled it.
 if(location.hash!==handledHash)return
 const q=new URLSearchParams()
 if(s.list!=='all'&&validList(s.list,s.id))q.set('list',s.list)
 if(s.outside)q.set('outside',s.outside)
 if(s.environment!=='earth')q.set('env',s.environment)
 if(s.start)q.set(s.start.room?'room':'from',s.start.entry.id)
 if(s.tank)q.set('tank',s.tank)
 if(ui.showingOverview())q.set('panel','overview')
 if(s.seat)q.set('seat',s.seat.id)
 if(s.chase)q.set('chase','1')
 writeOrder(q,s.order)
 const active=s.gates.filter(a=>(a.open||a.pending)&&a.id!=='gear'&&a.id!=='scoops').map(a=>a.id)
 if(active.length)q.set('open',active.join(','))
 else if(s.view.open)q.set('open','')
 const hash='#'+s.id+(q.size?'?'+q.toString().replaceAll('%2C',','):'')
 if(hash!==location.hash||history.state?.resume!==s.resume){
   history.replaceState({trip:s.list==='tour'?previousTrip:null,panel:s.outside?previousPanel:null,resume:s.resume},'',hash)
 }
 handledHash=location.hash
}
function sync(){
 s.position=camera.position.toArray();s.heading=-camera.rotation.y*180/Math.PI
 const [x,,z]=s.position
 s.rungs=live()&&!s.seat&&!s.ghost&&!s.inTube&&['deck','service','upper'].includes(s.zone)&&
   spec.ladders.find(([u,t])=>Math.abs(u-x)<.81&&Math.abs(t-z)<(t>70&&s.zone!=='deck'?1.65:1.17)&&(t<70||z>70.57||s.zone!=='deck'))
 s.atLadder=!!s.rungs||live()&&s.zone==='deck'&&!s.seat&&!s.ghost&&s.environment==='dock'&&g.dock.open&&g.dock.progress===1&&(s.inTube||Math.hypot(s.position[0],s.position[2]-68.61)<1.64)
 s.atWatch=live()&&s.zone==='deck'&&!s.ghost&&z>=31.1&&z<=35.05&&Math.abs(x)>=3.96&&Math.abs(x)<=10.32
 s.crouched=live()&&!s.ghost&&inTube(spec.levels[s.zone],x,z)
 s.gateFocus=sys.focus();s.missionFocus=!!s.gateFocus
}
function refreshUI(keepPanel=false){
 sync();sys.tick(0);ui.current(keepPanel);updateHash()
}
function widthRatio(view){
 return ({ring:1.65,aidPlan:1.65,junctions:1.02,lids:.86,serviceDeck:1.8,exploded:1.8})[view.id]??(view.formation?1.56:1.29)
}
function scaleDistance(){
 return ['junctions','lids'].includes(s.id)||camera.position.distanceTo(orbit.target)>22
}
function narrow(){
 if(camera.aspect>=1||s.start||s.seat||s.chase||s.outside&&s.id!=='gear'||s.id==='escort'&&s.order.station!=='starboard')return
 return s.outside?s.view.portrait:portrait[s.id]
}
function fitLens(){
 // Portrait close-ups need the full working face in frame. Keep the eye
 // inside the same tube or chair and widen the lens only on narrow screens.
 const base=s.seat?76:narrow()?.fov??s.view.fov
 const closeUp=(s.seat&&!s.chase)||(s.view.access&&!s.start)
 camera.fov=closeUp&&camera.aspect<1?
   2*MathUtils.radToDeg(Math.atan(Math.tan(MathUtils.degToRad(base/2))/camera.aspect)):base
 if(s.outside&&camera.aspect<1&&!narrow())camera.fov=Math.min(84,base*1.5)
 camera.updateProjectionMatrix()
}
function frameView(mission=false){
 let v=s.start||s.seat||s.view
 // Keep the whole 35 m sled travel in view when operating the cradle.
 if(v.id==='hammerfall'&&(mission||s.order.check))v={eye:[50,29,-61],target:[0,0,-4]}
 if(v.id==='escort'){
   if(s.order.station==='port')v={eye:[66,55,-76],target:[-25,5,47]}
   // View across the longer Guardian spacing with both hulls in frame.
   if(s.order.station==='trail')v={eye:[306,193,36],target:[-39,17,151]}
 }
 camera.aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight)
 adjusted=false
 const override=narrow()
 if(override)v={...v,...override}
 camera.position.fromArray(s.chase?[12,15,129]:v.eye)
 orbit.target.fromArray(s.chase?[0,2,65]:v.target)
 if(!live()){
   const factor=override?.eye?1:Math.max(1,widthRatio(s.view)/camera.aspect)
   if(scaleDistance())camera.position.sub(orbit.target).multiplyScalar(factor).add(orbit.target)
 }
 camera.lookAt(orbit.target)
 orbit.maxDistance=Math.max(980,camera.position.distanceTo(orbit.target))
 camera.near=live()?.025:.07;fitLens()
 orbit.enabled=!live();orbit.autoRotate=false
 if(orbit.enabled)orbit.update()
 s.spin=false
}
function choose(id,options={}){
 const link=options.outside&&outside(options.outside)
 const external=link?.id===id?link:null
 const v=external||route(id),start=departure(options.from,v)||roomPosition(options.room,v)
 const list=!start&&!external&&validList(options.list,v.id)?options.list:'all'
 if(list==='tour')s.resume=v.id
 s.list=list
 s.outside=external?options.outside:''
 let env=v.env||options.env||s.environment
 if(!validEnv(env))env='earth'
 if(v.id==='escort'&&s.order.station==='solo')s.order.station='starboard'
 if(v.formation||['battery','pickets','payload','hammerfall'].includes(v.id)){
   if(['dock','warp','jovian','atmosphere','berth','rocky'].includes(env))env='earth'
 }
 keys.clear();pointer=null;flight.release();document.exitPointerLock?.()
 Object.assign(s,{start,view:v,id:v.id,mode:v.mode,seat:null,chase:false,ghost:false,zone:start?.zone||v.zone||'deck',
   climbing:null,descent:0,down:false,inTube:false,tank:validTank.has(options.tank)?options.tank:'',section:v.section??1.05,
   focus:v.focus||({dock:'dock',dockshaft:'dock',jovian:'scoops',scoops:'scoops',gear:'gear',collar:'station'}[v.id])||v.open?.[0]||''})
 if(v.seat||['command','watch'].includes(v.id))s.seat=spec.seats.find(a=>a.id===(v.seat||options.seat))||null
 s.chase=!!(s.seat&&options.chase)
 frameView(options.keepPanel);sync()
 const open=(options.open??(start?start.open:v.open)??[]).filter(id=>!options.shut?.includes(id))
 const touchdown=v.id==='landed'&&!s.landed&&!options.reset
 s.landing=false
 // Explicit presets restore their documented service pose, normal camera changes preserve the doors.
 sys.configure(env,!!options.reset||!!start||!!v.open||v.id==='ride',open,{
   keepMission:!options.reset,restoring:!!options.open
 })
 if(g.forward.blocked)s.order.station='solo'
 if(touchdown){s.landing=true;g.gear.progress=0;sys.tick(0)}
 if(s.zone==='car')camera.position.y=spec.deck+1.62-height(g.lift.progress)
 if(env==='berth'||env==='dock')flight.reset()
 refreshUI(options.keepPanel)
}
// Each tour stop has its own equipment state. Restore the visitor's orders,
// environment and mechanisms when they leave it, including on panel lookup.
function browse(id,list,options={}){
 if(list==='tour'&&tour.includes(id)){
   if(s.list!=='tour')previousTrip=handledHash
   s.order=readOrder()
   return choose(id,{list,reset:true,env:'earth'})
 }
 if(s.list==='tour'){
   const q=new URLSearchParams(previousTrip?.split('?')[1])
   s.order=readOrder(q)
   const open=options.from||options.room?undefined:route(id).open||q.get('open')?.split(',')
   return choose(id,{list,reset:true,env:q.get('env')||'earth',open,...options})
 }
 return choose(id,{list,...options})
}
function restore(hash=location.hash){
 handledHash=location.hash
 const [id,q]=hash.slice(1).split('?')
 const p=new URLSearchParams(q)
 s.order=readOrder(p)
 choose(id||(!p.size?tour[0]:'orbit'),{list:collection(id,p),outside:p.get('outside'),reset:true,room:p.get('room'),from:p.get('from'),env:p.get('env')||'earth',tank:p.get('tank'),shut:(p.get('shut')||'').split(','),open:p.has('open')?p.get('open').split(','):undefined,seat:p.get('seat'),chase:p.get('chase')==='1'})
 if(p.get('panel')==='overview'){ui.openOverview();updateHash()}
}
function gate(id){
 if(!id)return
 if(!sys.request(id))ui.notify(g[id]?.blocked||'Clear the opposite threshold first')
 sys.tick(0);ui.update();updateHash()
}
function act(type,value){
 if(type==='stick'){stick=value;return}
 if(!ready)return
 switch(type){
   case 'view':return browse(value,'all')
   case 'browse':return browse(value.id,value.list)
   case 'resume':return browse(s.resume||tour[0],'tour')
   case 'leaveTour':
     if(previousTrip)return restore(previousTrip)
     s.list='all';return refreshUI()
   case 'outside':{
     const hardware=outside(value)
     if(!hardware)return
     const origin=s.list==='tour'?previousTrip:handledHash
     const q=new URLSearchParams(origin?.split('?')[1])
     for(const key of ['list','room','from','seat','outside','panel','tank','chase'])q.delete(key)
     previousPanel=s.id===value&&!s.start?handledHash:'#'+value+(q.size?'?'+q:'')
     s.order=readOrder()
     return choose(hardware.id,{outside:value,reset:true,env:'earth'})
   }
   case 'backPanel':return restore(previousPanel?.split('?')[0]==='#'+s.outside?previousPanel:'#'+s.outside)
   case 'missionView':return choose(value,{keepPanel:canvas.clientWidth>=940&&route(value).mode==='orbit'})
   case 'equipment':
     if(value==='sled'&&!g.sled.open&&!g.sled.blocked&&['orbit','hammerfall'].includes(s.id)){
       choose('hammerfall',{keepPanel:true})
     }
     return gate(value)
   case 'posture':
     if(!applyPosture(s,sys,value))return
     return choose(s.order.station==='solo'?'orbit':'escort',{keepPanel:true})
   case 'station':
     if(g.forward.blocked)return
     s.order.station=value
     return choose(value==='solo'?'orbit':'escort',{keepPanel:true})
   case 'load':case 'mixed':case 'heat':s.order[type]=value;break
   case 'sled':sledStep(s.order,g.sled,value);break
   case 'stow':stow(sys);break
   case 'resetOrder':
     s.order=readOrder()
     sys.resetMission()
     if(s.view.formation)return choose('orbit',{keepPanel:true})
     break
   case 'inspect':return browse(value.view,'all',{room:value.id})
   case 'depart':return browse(value.view,'all',{from:value.id})
   case 'env':{
     if(value==='warp'&&readiness(g).active){
       ui.close();return ui.notify('Recover the pickets and sled and stow the battery and covers before warp.')
     }
     let id=s.id
     if(s.view.env||s.view.formation||s.view.group==='Mission')id='orbit'
     if(value==='dock')id='dock'
     if(value==='berth'&&id==='orbit')id='landed'
     if(value==='jovian'&&id==='orbit')id='jovian'
     return choose(id,{env:value,seat:s.seat?.id})
   }
   case 'reset':flight.reset();return choose(s.id,{reset:true,list:s.list,outside:s.outside,[s.start?.room?'room':'from']:s.start?.entry.id,seat:s.seat?.id})
   case 'seat':return choose(['systems','sensor','operations'].includes(value)?'watch':'command',{seat:value})
   case 'pilot':return choose('command',{seat:'captain'})
   case 'sit':
     if(!s.seat&&!s.atWatch)return ui.notify('Take a seat in either watch room, or press P to pilot.')
     return s.seat?choose(s.position[0]>0?'watch':'command'):act('seat',s.position[0]>0?'operations':'captain')
   case 'chase':if(s.seat){s.chase=!s.chase;frameView();refreshUI()}return
   case 'steer':flight.hold(...value);return
   case 'climb':
     if(s.rungs){
       const [u,t]=s.rungs,dir=value==='up'?1:-1
       const zone=['deck','service','upper'],to=zone[zone.indexOf(s.zone)+dir]
       if(!to||s.climbing)return
       const level=spec.levels[to]
       s.climbing={t:0,to,slot:spec.ladders.indexOf(s.rungs),level:Math.min(zone.indexOf(s.zone),zone.indexOf(to)),start:camera.position.clone(),x:u,z:t,y:eyeHeight(level||spec,u,t)}
       return
     }
     if(s.atLadder){
       if(!s.inTube){
         if(value!=='down')return
         s.mouth=camera.position.clone()
         s.inTube=true
         camera.position.set(0,-1.24,67.57);camera.lookAt(0,-4.8,68.87)
       }
       s.down=value==='down'
       sys.tick(0);ui.update()
     }
     return
   case 'gate':return gate(value)
   case 'local':return gate(s.gateFocus)
   case 'lift':return gate('lift')
   case 'doors':{
     if(g.forward.blocked)return ui.notify(g.forward.blocked)
     const open=!(g.forward.open&&g.aft.open&&g.strike.open)
     for(const id of ['forward','aft','strike'])sys.request(id,open)
     break
   }
   case 'isolate':
     for(const a of s.gates)if(a.kind==='door')sys.request(a.id,!value)
     break
   case 'spin':s.spin=orbit.autoRotate=!s.spin;break
   case 'cut':s.section=value;break
   case 'tank':s.tank=value;break
   case 'ghost':
     if(!live()||s.seat||s.inTube)return
     if(s.ghost)return choose(s.id)
     s.ghost=true;refreshUI();return
   case 'lock':return canvas.requestPointerLock?.()
   case 'map':return ui.map()
   case 'hide':return ui.hide()
   case 'escape':ui.hide(false);if(s.seat)return act('sit');if(s.ghost)return choose(s.id);return
   case 'full':return (document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.())?.catch(()=>ui.notify('Full screen unavailable'))
   case 'quality':s.high=value==='high';rig.resize();ui.current();return
   case 'volume':case 'sound':sound.change(type,value??!s.sound);ui.sound();return
 }
 sync();sys.tick(0);ui.update();updateHash()
}
function walk(dx,dz){
 const p=camera.position,down=g.lift.progress===1
 for(const k of ['x','z']){
   const x=p.x+(k==='x'?dx:0),z=p.z+(k==='z'?dz:0)
   if(!sys.canWalk(x,z))continue
   if(spec.levels[s.zone]){p.set(x,p.y,z);continue}
   const onCar=inside(liftRect,x,z)
   if(onCar&&Math.abs(x)>.56)continue
   if(s.zone==='apron'&&onCar&&(!down||p.z>62.9))continue
   if(s.zone==='car'&&down&&!onCar&&z>=62.89)continue
   p.set(x,p.y,z)
   if(onCar)s.zone='car'
   else if(s.zone==='car')s.zone=down?'apron':'deck'
 }
}
const direction=new Vector3(),right=new Vector3()
function move(dt){
 if(s.climbing){
   const c=s.climbing
   c.t=Math.min(1,c.t+dt/1.25)
   // Line up with the well before moving vertically.
   const a=smooth(c.t/.28),b=smooth((c.t-.28)/.72)
   camera.position.set(MathUtils.lerp(c.start.x,c.x,a),MathUtils.lerp(c.start.y,c.y,b),MathUtils.lerp(c.start.z,c.z,a))
   if(c.t===1){
     s.zone=c.to;s.climbing=null;s.start=null
     // Turn away from the rungs to face the newly reached passage.
     camera.rotation.set(-.1,c.z>70?0:Math.PI,0)
     s.view=route(({deck:c.z>70?'drivewatch':'junction',upper:c.z>70?'escapeTop':'companion',service:c.z>70?'aftLadder':'serviceFore'})[c.to])
     s.id=s.view.id;s.list='all'
     s.message=({deck:'D1 · Main deck',service:'D2 · Service deck · low overhead',upper:'D3 · Upper deck'})[c.to]
     refreshUI()
   }
   return
 }
 if(s.inTube){
   s.descent=MathUtils.clamp(s.descent+dt*(s.down?1:-1)/5.6,0,1)
   const a=smooth(s.descent/.22),b=smooth((s.descent-.22)/.78)
   camera.position.set(s.mouth.x*(1-a),-1.24-b*5.02,MathUtils.lerp(s.mouth.z,68.42,a))
   if(s.descent===0&&!s.down){s.inTube=false;camera.position.copy(s.mouth)}
   return
 }
 if(s.seat){if(s.environment!=='dock')flight.update(dt,keys,...stick);return}
 const held=k=>Number(keys.has(k))
 const side=held('KeyD')+held('ArrowRight')-held('KeyA')-held('ArrowLeft')+stick[0]
 const forward=held('KeyW')+held('ArrowUp')-held('KeyS')-held('ArrowDown')-stick[1]
 const hurry=keys.has('ShiftLeft')||keys.has('ShiftRight')
 const speed=dt*(s.crouched?(hurry?1.2:.76):(hurry?4.4:1.67)*(s.ghost?2.8:s.zone==='apron'?1.65:1))
 if(side||forward)adjusted=true
 if(s.ghost){
   camera.translateZ(-speed*forward);camera.translateX(speed*side);camera.position.y+=speed*(held('KeyE')-held('KeyQ'));return
 }
 camera.getWorldDirection(direction);direction.y=0;direction.normalize()
 right.set(-direction.z,0,direction.x)
 direction.multiplyScalar(forward).addScaledVector(right,side).clampLength(0,1).multiplyScalar(speed)
 const steps=Math.max(1,Math.ceil(direction.length()/.035))
 if(direction.lengthSq()>0)for(let i=0;i<steps;i++)walk(direction.x/steps,direction.z/steps)
 const level=spec.levels[s.zone]
 camera.position.y=level?eyeHeight(level,camera.position.x,camera.position.z):1.62+(s.zone==='apron'?spec.apron:s.zone==='car'?spec.deck-height(g.lift.progress):spec.deck)
}
function turn(dx,dy){
 adjusted=true
 camera.rotation.y-=dx*.0036
 camera.rotation.x=MathUtils.clamp(camera.rotation.x-dy*.0036,-1.54,1.54)
}
on(canvas,'pointerdown',e=>{
 if(!e.isPrimary||e.button!==0)return
 canvas.focus();pointer={x:e.clientX,y:e.clientY,travel:0}
 if(live())canvas.setPointerCapture(e.pointerId)
})
on(canvas,'pointermove',e=>{
 if(document.pointerLockElement===canvas){if(live())turn(e.movementX,e.movementY);return}
 if(pointer&&e.isPrimary){
  const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y
  pointer.travel+=Math.hypot(dx,dy);pointer.x=e.clientX;pointer.y=e.clientY
  if(live())turn(dx,dy)
 }
})
on(canvas,'pointerup',e=>{
 if(!e.isPrimary)return
 if(pointer&&pointer.travel<5&&ready&&!document.pointerLockElement){
   const hit=rig.pick(e.clientX,e.clientY)
   if(hit?.tank&&s.mode==='cutaway')act('tank',hit.tank)
   else if(hit?.gate&&g[hit.gate])gate(hit.gate)
 }
 pointer=null
})
on(canvas,'pointercancel',()=>pointer=null)
on(window,'keydown',e=>{
 if(e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey||e.target.matches('input,textarea,select')||ui.busy())return
 if(s.atLadder&&(e.code==='KeyE'||e.code==='KeyQ')&&!e.repeat)act('climb',e.code==='KeyE'?'up':'down')
 keys.add(e.code)
})
on(window,'keyup',e=>keys.delete(e.code))
on(window,'blur',()=>{keys.clear();flight.release();pointer=null})
on(window,'hashchange',()=>{
 if(!ready)return
 previousTrip=history.state?.trip
 previousPanel=history.state?.panel
 restore()
})
on(window,'resize',()=>{
 if(!rig)return
 rig.resize()
 lastMargin=-1
 const aspect=canvas.clientWidth/canvas.clientHeight
 if(!adjusted&&!s.spin&&!s.climbing&&!s.inTube&&(aspect<1)!==(camera.aspect<1))return frameView()
 if(!live()&&!narrow()?.eye&&scaleDistance()){
   const limit=widthRatio(s.view)
   const resizeFactor=Math.max(1,limit/aspect)/Math.max(1,limit/camera.aspect)
   camera.position.sub(orbit.target).multiplyScalar(resizeFactor).add(orbit.target)
   orbit.maxDistance=Math.max(980,camera.position.distanceTo(orbit.target))
 }
 camera.aspect=aspect;fitLens()
})
let lastMargin=0
function loop(time){
 const dt=Math.min(.16,Math.max(0,(time-previous)/1000));previous=time
 if(ui.busy()){keys.clear();flight.release()}
 if(orbit.enabled){
    orbit.update(dt)
    const near=MathUtils.clamp(camera.position.distanceTo(orbit.target)*.003,.026,.54)
    if(Math.abs(near-camera.near)>.003){camera.near=near;camera.updateProjectionMatrix()}
 }
 // Shift the exterior into the unobscured part of the viewport. Keep
 // orbit controls, projection and pointer picking on the same camera.
 const margin=ui.missionWidth()
 if(margin!==lastMargin){
   lastMargin=margin
   const w=canvas.clientWidth,h=canvas.clientHeight
   camera.zoom=margin?Math.max(.62,(w-margin)/w):1
   if(margin)camera.setViewOffset(w,h,margin/2,0,w,h)
   else camera.clearViewOffset()
 }
 if(s.mode==='walk')move(dt)
 sync();sys.tick(dt);sound.update()
 if(time-refresh>95){ui.update();updateHash();refresh=time}
 rig.render(dt);projectFitting(camera,s)
 frame=requestAnimationFrame(loop)
}
on(window,'pagehide',e=>{
 if(e.persisted)return
 cancelAnimationFrame(frame);abort.abort();ui.dispose();sound.dispose();orbit.dispose();rig?.dispose()
})
stage(canvas,s,camera,ui.progress).then(scene=>{
 rig=scene;ui.progress(100);ready=true;restore()
 loop(performance.now());ui.ready()
}).catch(e=>{console.error(e);ui.fail(e)})
