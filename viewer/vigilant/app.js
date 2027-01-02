import {restoreConn,relief,flightAuthority} from './command-watch.js'
import {bridgeFlight} from './bridge.js'
import {bridgePointer} from './bridge-pointer.js'
import {frameControls} from './bridge-focus.js'
import {outside,projectFitting} from './hardware.js'
import {portrait} from './framing.js'
import {chairs} from './stations.js'
import {PerspectiveCamera,Vector3,MathUtils} from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {controls} from './interface.js'
import {viewLocation,linkLocation,replacementView,moored,longShot,closeShot} from './locations.js'
import {legs,stopHold} from './patrol.js'
import {flightControls} from '../control/flight.js'
import {vigilantSound} from './sound.js'
import bank from '../sound/intrepid.mp3'
import {deckTitles} from './terminology.js'
import {route} from './views.js'
import {systems,height,inside,liftRect,smooth,eyeHeight,inTube} from './systems.js'
import {carryMeal,selectShutter} from './crew.js'
import {decks,planClimb,advanceClimb,trackParty,inHoist,entryHold,passageOrder} from './safe-passage.js'
import {departure,roomPosition} from './inspection.js'
import {createTrajectory} from './trajectory.js'
import {flightReport} from './flight-report.js'
import {createSCS} from './scs.js'
import {createEva} from './eva.js'
import {fixtures} from './fixtures.js'
import {stage} from './stage.js'
import {applyPosture,cycleCovers,readOrder,writeOrder,readiness,stow,sledStep,missing,rememberLoss,officerFor} from './orders.js'
import spec from './ship.json' with {type:'json'}

const canvas=document.querySelector('#scene'),abort=new AbortController()
const on=(el,key,fn,opts={})=>el.addEventListener(key,fn,{...opts,signal:abort.signal})
const camera=new PerspectiveCamera(42,1,.035,4200)
camera.rotation.order='YXZ'
const orbit=new OrbitControls(camera,canvas)
orbit.minDistance=.17;orbit.maxDistance=980;orbit.autoRotateSpeed=.61
const s={track:createTrajectory(),order:readOrder(),pose:{},position:[0,0,0],heading:0,environment:'earth',mode:'orbit',zone:'deck',high:false,patrol:0}
const sys=systems(s),g=sys.g,flight=flightControls(s),keys=new Set()
const scs=createSCS(s,fixtures,sys,flight),eva=createEva(s,sys,camera)
const ui=controls(document.querySelector('#ui'),canvas,s,on,act)
const reportFlight=flightReport(s,canvas,on)
const sound=vigilantSound(s,bank,document,on)
const live=()=>s.mode==='walk'&&!s.chase
const validTank=new Set(Object.values(spec.groups).map(t=>t.tank).filter(Boolean))
let rig,frame,stick=[0,0],pointer,previous=0,refresh=0,ready=false
// The lens as last set for the open panel and the long shot, and the distance
// at which that shot was framed.
let lastMargin=0,lastOffset,lastLean=0,framed=1
const mouse=bridgePointer(canvas,camera,s,on,(x,y)=>ready&&!ui.busy()?rig.bridgeTarget(x,y):null)
let handledHash=location.hash
let previousPanel=history.state?.panel,adjusted=false
orbit.addEventListener('start',()=>{adjusted=true})
function updateHash(){
 // A browser navigation can arrive just before a frame. Leave the incoming
 // fragment alone until hashchange has handled it.
 if(location.hash!==handledHash)return
 const q=new URLSearchParams()
 if(s.outside)q.set('outside',s.outside)
 // Earth also needs an explicit override on a link such as #ringplane.
 if(s.environment!=='earth'||linkLocation(s.view)!=='earth')q.set('env',s.environment)
 if(s.start)q.set(s.start.room?'room':'from',s.start.entry.id)
 if(s.tank)q.set('tank',s.tank)
 if(ui.showingOverview())q.set('panel','overview')
 if(s.seat)q.set('seat',s.seat.id)
 if(s.chase)q.set('chase','1')
 if(s.controls)q.set('controls',s.controls)
 if(s.patrol)q.set('patrol',s.patrol)
 writeOrder(q,s.order)
 const active=s.gates.filter(a=>(a.open||a.pending)&&a.id!=='gear'&&a.id!=='scoops'&&!(s.eva.locked&&a.id==='dock')).map(a=>a.id)
 if(active.length)q.set('open',active.join(','))
 else if(s.view.open)q.set('open','')
 const hash='#'+s.id+(q.size?'?'+q.toString().replaceAll('%2C',','):'')
 if(hash!==location.hash)history.replaceState({panel:s.outside?previousPanel:null},'',hash)
 handledHash=location.hash
}
function sync(){
 s.position=camera.position.toArray();s.heading=-camera.rotation.y*180/Math.PI
 s.atRack=eva.atRack();s.atLock=eva.atLock()
 const [x,,z]=s.position
 if(s.eva.locked){
   s.rungs=s.atLadder=s.atWatch=s.crouched=s.missionFocus=false
   s.gateFocus=''
   return
 }
 // Keep Hold and Reverse available while the eye crosses the last landing.
 s.rungs=s.climbing&&!s.climbing.detached?spec.ladders[s.climbing.slot]:
   live()&&!s.seat&&!s.ghost&&!s.inTube&&['deck','service','upper'].includes(s.zone)&&
   spec.ladders.find(([u,t])=>Math.abs(u-x)<.81&&Math.abs(t-z)<(t>70&&s.zone!=='deck'?1.65:1.17)&&(t<70||z>70.57||s.zone!=='deck'))
 s.atLadder=!!s.rungs||live()&&s.zone==='deck'&&!s.seat&&!s.ghost&&s.environment==='dock'&&g.dock.open&&g.dock.progress===1&&(s.inTube||Math.hypot(s.position[0],s.position[2]-68.61)<1.64)
 s.atBattle=x>=-15.54&&x<=-12.79&&z>=49.95&&z<=52.26
 s.atWatch=live()&&s.zone==='deck'&&!s.ghost&&((z>=43.65&&z<=49.70&&Math.abs(x)<=3.9)||s.atBattle)
 s.crouched=live()&&!s.ghost&&inTube(spec.levels[s.zone],x,z)
 trackParty(s)
 s.gateFocus=sys.focus();s.missionFocus=!!s.gateFocus
}
function refreshUI(keepPanel=false){
 sync();sys.tick(0);scs.tick(0);ui.current(keepPanel);mouse.frame();updateHash()
}
function widthRatio(view){
 return ({ring:1.65,aidPlan:1.65,junctions:1.02,lids:.86,serviceDeck:1.8,exploded:1.8})[view.id]??(view.formation?1.56:1.29)
}
function scaleDistance(){
 return ['junctions','lids'].includes(s.id)||camera.position.distanceTo(orbit.target)>22
}
function narrow(){
 if(camera.aspect>=1||s.start||s.chase||s.id==='escort'&&s.order.station!=='starboard')return
 if(s.seat)return s.id==='plot'?undefined:s.seat.portrait
 return s.outside||s.view.scenic?s.view.portrait:portrait[s.id]
}
// Where a long shot holds the hull, as fractions of the half frame.
function shotOffset(){
 return s.view?.scenic&&!live()?(narrow()||s.view).offset:undefined
}
function fitLens(){
 // Portrait close-ups need the full working face in frame. Keep the eye
 // inside the same tube or chair and widen the lens only on narrow screens.
 const plot=s.id==='plot'&&!s.chase
 const seated=s.seat&&!s.chase
 let base=(camera.aspect<1?s.start?.portrait:null)??s.start?.fov??narrow()?.fov??s.view.fov
 if(s.seat)base=s.chase?76:(narrow()?.fov??s.seat.fov)
 if(plot)base=s.view.fov
 const closeUp=seated||(s.view.access&&!s.start)
 // In landscape, keep both ends of the bow window in view. On a phone
 // frame the touch glass and the view ahead of each station, limiting
 // the vertical angle so that the ceiling and floor stay in proportion.
 const bridge=seated&&!plot&&!s.seat.id.startsWith('battle')
 // The aft plot and the dual Relief bridge banks span a taller field.
 const portraitWidth=seated?narrow()?.horizontal:undefined
 const horizontal=portraitWidth??(bridge?(camera.aspect<1?79:104):plot?87:base)
 camera.fov=base
 if(closeUp){
   const slope=Math.tan(MathUtils.degToRad(horizontal/2))/camera.aspect
   camera.fov=Math.max(base,2*MathUtils.radToDeg(Math.atan(slope)))
   if(bridge&&!portraitWidth)camera.fov=Math.min(121,camera.fov)
 }
 if(s.outside&&camera.aspect<1&&!narrow())camera.fov=Math.min(84,base*1.5)
 camera.updateProjectionMatrix()
}
function frameView(mission=false){
 let v=s.start||(s.id==='plot'?s.view:s.seat)||s.view
 // Keep the whole 35 m sled travel in view when operating the cradle.
 if(v.id==='hammerfall'&&(mission||s.order.check))v={eye:[50,29,-61],target:[0,0,-4]}
 if(v.id==='escort'){
   if(s.order.station==='port')v={eye:[66,55,-76],target:[-25,5,47]}
   // View across the longer Guardian spacing with both hulls in frame.
   if(s.order.station==='trail')v={eye:[306,193,36],target:[-39,17,151]}
 }
 camera.aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight)
 adjusted=false
 // Drop the lens shift before anything projects through the new view. The
 // loop restores the margin of a panel that is still open.
 if(lastLean){lastLean=0;lastMargin=-1;camera.clearViewOffset()}
 if(s.controls&&s.seat&&!s.chase&&frameControls(camera,s.seat.id,s.controls)){
   orbit.enabled=orbit.autoRotate=s.spin=false
   return
 }
 s.controls=''
 const override=narrow()
 if(override)v={...v,...override}
 camera.position.fromArray(s.chase?[12,15,129]:v.eye)
 orbit.target.fromArray(s.chase?[0,2,65]:v.target)
 if(!live()){
   const factor=override?.eye?1:Math.max(1,widthRatio(s.view)/camera.aspect)
   if(scaleDistance())camera.position.sub(orbit.target).multiplyScalar(factor).add(orbit.target)
 }
 camera.lookAt(orbit.target)
 framed=camera.position.distanceTo(orbit.target)
 orbit.maxDistance=Math.max(980,framed)
 camera.near=live()?.025:.07;fitLens()
 orbit.enabled=!live();orbit.autoRotate=false
 if(orbit.enabled)orbit.update()
 s.spin=false
}
function configure(env,reset,open,options){
 if(env!==s.environment){flight.reset();s.track.setLocation(env);s.landing=false}
 sys.configure(env,reset,open,options)
 // In the comparison camera the offset positions the second model even
 // when the location requires stowing all operational equipment.
 if(s.missionStowed&&s.id!=='escort')s.order.station='solo'
}
const warpHold='Recover the pickets and sled and stow the battery and covers before warp.'
// A long shot or a patrol stop may leave a place only when Location could.
function clearance(env){
 if(env===s.environment)return ''
 return scs.permitted(env)||(env==='warp'&&readiness(g).active?warpHold:'')
}
function choose(id,options={}){
 if(s.eva.locked)return ui.notify('Complete the EVA cycle before changing views')
 const link=options.outside&&outside(options.outside)
 const external=link?.id===id?link:null
 const v=external||route(id),start=departure(options.from,v,s)||roomPosition(options.room,v)
 if(options.from&&!start&&departure(options.from,v))return ui.notify('No usable ladder · see Access / Safety')
 const shot=start||v
 if(v.mode==='walk'&&shot.eye){
   const [x,,z]=shot.eye,zone=shot.zone||'deck'
   if(inHoist(s,zone,x,z))return ui.notify('Starboard hoist occupied · use the port ladder')
   if(zone==='service'&&entryHold(s,x,z))return ui.notify(entryHold(s,x,z))
 }
 const env=options.shared?linkLocation(v,options.env):viewLocation(v,options.env||s.environment)
 const blocked=scs.permitted(env)
 if(blocked)return ui.notify(blocked)
 if(s.climbing){s.climbing.detached=true;s.climbing.paused=true}
 if(s.passage.party)s.passage.party.detached=true
 s.outside=external?options.outside:''
 if(v.id==='escort'&&s.order.station==='solo')s.order.station='starboard'
 keys.clear();pointer=null;flight.release();s.os.bridge.pulse=null;document.exitPointerLock?.()
 Object.assign(s,{start,view:v,id:v.id,mode:v.mode,seat:null,chase:false,ghost:false,zone:start?.zone||v.zone||'deck',
   descent:0,down:false,inTube:false,tank:validTank.has(options.tank)?options.tank:'',section:v.section??1.05,
   focus:v.focus||({dock:'dock',dockshaft:'dock',jovian:'scoops',scoops:'scoops',gear:'gear',collar:'station'}[v.id])||v.open?.[0]||''})
 if(v.seat||['command','watch','backuphelm'].includes(v.id))s.seat=chairs.find(a=>a.id===(v.seat||options.seat))||null
 s.controls=options.controls||''
 s.chase=!!(s.seat&&options.chase&&!moored(env))
 frameView(options.keepPanel);sync()
 // A patrol stop borrows the camera and leaves the hardware as it stands.
 const pose=options.keepPose?undefined:v.open
 const open=(options.open??(start?start.open:pose)??[]).filter(id=>!options.shut?.includes(id))
 const touchdown=(v.id==='landed'||v.id===longShot('berth'))&&!s.landed&&!options.reset
 s.landing=false
 // Explicit presets restore their documented service pose, normal camera changes preserve the doors.
 configure(env,!!options.reset||!!start||!!pose||v.id==='ride',open,{
   keepMission:!options.reset,restoring:!!options.open,camera:!options.open
 })
 // The shutter close-up points at the same bunk even with a saved open pose.
 if(v.id==='shutter'&&!start)selectShutter(s,v.open?.[0])
 if(touchdown){s.landing=true;g.gear.progress=0;sys.tick(0)}
 if(s.zone==='car')camera.position.y=spec.deck+1.62-height(g.lift.progress)
 refreshUI(options.keepPanel)
}
function restore(hash=location.hash){
 if(s.eva.locked){
   history.replaceState({},'',handledHash)
   return ui.notify('Complete the EVA cycle before changing views')
 }
 const [id,q]=hash.slice(1).split('?')
 const p=new URLSearchParams(q)
 const target=route(id||'orbit')
 const reason=scs.permitted(linkLocation(target,p.get('env')))
 if(reason){history.replaceState({},'',handledHash);return ui.notify(reason)}
 flight.reset()
 handledHash=location.hash
 s.patrol=legs[p.get('patrol')-1]?Number(p.get('patrol')):0
 s.order=restoreConn(s,readOrder(p))
 if(s.order.lost)rememberLoss(true)
 s.order.lost=missing()||s.order.lost
 choose(id||'orbit',{outside:p.get('outside'),shared:true,reset:true,room:p.get('room'),from:p.get('from'),env:p.get('env'),tank:p.get('tank'),shut:(p.get('shut')||'').split(','),open:p.has('open')?p.get('open').split(','):undefined,seat:p.get('seat'),controls:p.get('controls'),chase:p.get('chase')==='1'})
 if(p.get('panel')==='overview'){ui.openOverview();updateHash()}
 if(p.get('panel')==='systems')ui.systems()
}
function gate(id){
 if(!id)return
 if(!sys.request(id))ui.notify(g[id]?.blocked||'Clear the opposite threshold first')
 else selectShutter(s,id)
 sys.tick(0);ui.update();updateHash()
}
const evaActions=new Set(['suit','vent','hatch','jump','return','fill'])
function operate(action){
 const [id,value]=action.split(':')
 if(id==='panel')return ui.systems(value)
 if(id==='gate')return gate(value)
 if(id==='menu')return ui.menu(value)
 if(s.eva.locked&&(id==='go'||id==='orbitEva'))return ui.notify('Recover and repressurize the lock first')
 if(id==='go'){
   choose(value)
   if(s.id===value)ui.systems()
   return
 }
 if(id==='orbitEva'){
   choose('transferLock',{env:'earth'})
   ui.systems('eva')
   return
 }
 const reason=evaActions.has(id)?eva.command(id,value):scs.command(action)
 if(reason)return ui.notify(reason)
 if(!s.os.drive.run)flight.release()
 if(id==='jump'||id==='relief'||id==='trial'&&value!=='slow')ui.close()
 if(id==='shore'||id==='reload')ui.notify(id==='shore'?'Propellant and water replenished':'Cartridge replaced · '+value)
 sync();sys.tick(0);scs.tick(0);ui.update();updateHash()
 ui.feedback(action)
}
function act(type,value){
 if(type==='stick'){stick=value;return}
 if(!ready||s.track.lost)return
 if(s.eva.locked&&['outside','backPanel','posture','station','env','reset','seat','pilot','sit','chase','steer','climb','ghost','resetOrder'].includes(type))
   return ui.notify('Recover and repressurize the lock first')
 switch(type){
   case 'operate':return operate(value)
   case 'console':return act('controls',s.controls?'':'strip')
   case 'controls':
     if(!s.seat||s.seat.id.startsWith('battle')||s.chase)return
     keys.clear();flight.release();s.os.bridge.pulse=null;pointer=null
     document.exitPointerLock?.()
     s.controls=value;frameView();refreshUI();canvas.focus({preventScroll:true});return
   case 'hardware':{
     const {control,dir}=value
     const reason=scs.command('bridge:'+control.id+':'+dir)
     sys.tick(0);scs.tick(0);ui.report(control,reason);ui.update();updateHash()
     return
   }
   case 'view':return choose(value)
   case 'outside':{
     const hardware=outside(value)
     if(!hardware)return
     const q=new URLSearchParams(handledHash.split('?')[1])
     for(const key of ['room','from','seat','outside','panel','tank','chase'])q.delete(key)
     previousPanel=s.id===value&&!s.start?handledHash:'#'+value+(q.size?'?'+q:'')
     return choose(hardware.id,{outside:value,reset:true})
   }
   case 'backPanel':{
     const params=new URLSearchParams(previousPanel?.split('?')[1])
     params.set('env',s.environment)
     return restore('#'+s.outside+'?'+params)
   }
   case 'missionView':return choose(value,{keepPanel:canvas.clientWidth>=940&&route(value).mode==='orbit'})
   case 'equipment':
     if(value==='sled'&&!g.sled.open&&!g.sled.blocked&&['orbit','hammerfall'].includes(s.id)){
       choose('hammerfall',{keepPanel:true})
     }
     return gate(value)
   case 'posture':{
     const result=applyPosture(s,sys,value)
     if(!result)return ui.notify('Mission equipment is stowed for this location')
     choose(s.order.station==='solo'?'orbit':'escort',{keepPanel:true})
     if(result.refused.length)ui.notify('Partial posture · '+result.refused.join(' · '))
     return
   }
   case 'station':
     if(s.missionStowed)return
     s.order.station=value
     return choose(value==='solo'?'orbit':'escort',{keepPanel:true})
   case 'crew':
     if(+value<10&&(s.watch.repair||s.watch.casualty))return ui.notify('End the medical drill before reducing the watch')
     if(+value<8&&(s.watch.park||s.watch.adeyemi))return ui.notify('Stand down both Relief seats first')
     const officer=officerFor(+value,s.order.officer)
     if(officer!==s.order.officer)scs.command('conn:'+officer)
     s.order.crew=Number(value)
     break
   case 'officer':return operate('conn:'+value)
   case 'dash':s.order.dash=value;break
   case 'bankIsolation':{
     const port=g.aft.members.find(m=>m.side==='P')
     if(!s.order.isolate&&(port.open||port.progress))return ui.notify('Close aft port before drill isolation')
     s.order.isolate=!s.order.isolate
     break
   }
   case 'hold':
     if(relief(s))return ui.notify('Relief holds local defence only')
     s.order.hold=!s.order.hold;break
   case 'survivor':case 'outage':case 'legacy':s.order[type]=!s.order[type];break
   case 'exercise':return operate('exercise:'+value)
   case 'load':case 'mixed':case 'heat':s.order[type]=value;break
   case 'sled':sledStep(s.order,g.sled,value,s.landed||s.environment==='dock'&&g.station.progress===1);break
   case 'stow':stow(sys);break
   case 'resetOrder':
     s.order=restoreConn(s,{...readOrder(),lost:s.order.lost||missing()})
     sys.resetMission()
     if(s.view.formation)return choose('orbit',{keepPanel:true})
     break
   case 'inspect':return choose(value.view,{room:value.id})
   case 'depart':return choose(value.view,{from:value.id})
   case 'env':{
     if(value===s.environment)return
     if(scs.permitted(value))return ui.notify(scs.permitted(value))
     if(value==='warp'&&readiness(g).active){
       ui.close();return ui.notify(warpHold)
     }
     const id=replacementView(s,value)
     if(id)return choose(id,{env:value})
     // Change the surroundings in place. Replaying a preset would undo
     // walking, orbit adjustments, a tank selection or a lowered section.
     if(s.chase&&moored(value)){s.chase=false;frameView()}
     configure(value,false,[],{keepMission:true})
     return refreshUI()
   }
   case 'longShot':{
     // A named place opens its wide camera. Without one, step back from the
     // present view or in again from the long shot.
     const env=value||s.environment,reason=clearance(env)
     if(reason)return ui.notify(reason)
     return choose(value||!s.view.scenic?longShot(env):closeShot(env),{env})
   }
   case 'patrol':{
     const leg=legs[value-1]
     if(!leg){s.patrol=0;break}
     const reason=stopHold(s,leg)||clearance(leg.env)
     if(reason)return ui.notify(reason)
     // A route through the ship can still be refused. Keep the strip on the
     // stop the viewer has reached.
     const reached=s.patrol
     s.patrol=value
     choose(leg.view,{env:leg.env,keepPose:true})
     if(s.id===leg.view&&s.environment===leg.env)return
     s.patrol=reached
     break
   }
   case 'reset':
     flight.reset()
     if(s.seat)return
     return choose(s.id,{outside:s.outside,[s.start?.room?'room':'from']:s.start?.entry.id})
   case 'seat':return choose(value.startsWith('battle')?'backuphelm':['systems','sensor','operations'].includes(value)?'watch':'command',{seat:value})
   case 'pilot':return choose('seatPilot')
   case 'sit':
     if(!s.seat&&!s.atWatch)return ui.notify('Take a seat on the Bridge or Relief bridge, or press P to pilot.')
     if(s.seat)return choose(s.seat.id.startsWith('battle')?'backuphelm':s.id==='watch'?'watch':'command')
     return act('seat',s.atBattle?'battleHelm':s.id==='watch'?'operations':'captain')
   case 'chase':if(s.seat&&!moored(s.environment)){s.chase=!s.chase;frameView();refreshUI()}return
   case 'steer':if(s.os.drive.run&&flightAuthority(s))flight.hold(...value);return
   case 'passage':{
     const reason=passageOrder(s,sys,value)
     if(reason)return ui.notify(reason)
     if(value==='retrieve'&&s.zone==='service'&&s.crouched)choose('serviceFore')
     sys.tick(0);scs.tick(0);ui.update();updateHash()
     return
   }
   case 'climbControl':
     if(!s.climbing)return
     if(value==='reverse'){s.climbing.dir*=-1;s.climbing.paused=false}
     else s.climbing.paused=!s.climbing.paused
     ui.update()
     return
   case 'climb':
     if(s.climbing){
       if(s.climbing.detached)return ui.notify('Ladder occupied · resume in Access / Safety')
       const dir=decks.indexOf(s.climbing.to)>decks.indexOf(s.climbing.from)?'up':'down'
       return act('climbControl',value===dir?'hold':'reverse')
     }
     if(s.rungs){
       const to=decks[decks.indexOf(s.zone)+(value==='up'?1:-1)]
       if(!to)return
       const c=planClimb(s,sys,spec.ladders.indexOf(s.rungs),to)
       if(c.reason)return ui.notify(c.reason)
       s.climbing=c
       ui.notify('Repeat to hold · opposite key to reverse')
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
     if(s.missionStowed)return ui.notify('Stowed for this location')
     const refused=cycleCovers(s,sys)
     if(refused.length)ui.notify(refused.join(' · '))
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
     if(s.climbing&&!s.climbing.detached)return ui.notify('Finish the climb first')
     if(s.passage.party)s.passage.party.detached=true
     if(s.ghost)return choose(s.id)
     s.ghost=true;refreshUI();return
   case 'lock':return canvas.requestPointerLock?.()
   case 'map':return ui.map()
   case 'hide':return ui.hide()
   case 'escape':ui.hide(false);if(s.controls)return act('controls','');if(s.seat)return act('sit');if(s.ghost)return choose(s.id);return
   case 'full':return (document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.())?.catch(()=>ui.notify('Full screen unavailable'))
   case 'quality':s.high=value==='high';rig.resize();ui.current();return
   case 'volume':case 'sound':sound.change(type,value??!s.sound);ui.sound();return
 }
 sync();sys.tick(0);scs.tick(0);ui.update();updateHash()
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
function advanceWorker(dt){
 const c=s.climbing,arrived=advanceClimb(c,dt)
 if(!c.detached)camera.position.fromArray(c.at)
 if(!arrived)return
 s.climbing=null
 if(arrived===c.to)carryMeal(s,c.from,c.to)
 if(c.detached){s.message='Ladder clear · '+deckTitles[arrived];return}
 s.zone=arrived;s.start=null
 camera.rotation.set(-.1,c.z>70?0:Math.PI,0)
 s.view=route(({deck:c.z>70?'drivewatch':'junction',upper:c.z>70?'escapeTop':'companion',service:c.z>70?'aftLadder':'serviceFore'})[arrived])
 s.id=s.view.id
 s.message=deckTitles[arrived]+(arrived==='service'?' · low overhead':'')
 refreshUI()
}
function move(dt,paused){
 if(eva.update(dt,keys,stick))return
 if(s.climbing&&!s.climbing.detached){
   advanceWorker(dt)
   return
 }
 if(s.inTube){
   s.descent=MathUtils.clamp(s.descent+dt*(s.down?1:-1)/5.6,0,1)
   const a=smooth(s.descent/.22),b=smooth((s.descent-.22)/.78)
   camera.position.set(s.mouth.x*(1-a),-1.24-b*5.02,MathUtils.lerp(s.mouth.z,68.42,a))
   if(s.descent===0&&!s.down){s.inTube=false;camera.position.copy(s.mouth)}
   return
 }
 if(s.seat){bridgeFlight(s,flight,dt,keys,stick,paused);return}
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
 if(!side&&!forward&&s.zone==='deck'&&(s.id==='command'||s.id==='watch'))return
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
 // On a fixed closeup one ray at the start owns the gesture. In the
 // usual seat, dragging anywhere still rotates the view.
 if(ready&&s.controls&&!document.pointerLockElement){
   pointer.hit={control:rig.bridgeTarget(e.clientX,e.clientY)}
   pointer.start=[e.clientX,e.clientY]
 }
})
on(canvas,'pointermove',e=>{
 if(document.pointerLockElement===canvas){if(live())turn(e.movementX,e.movementY);return}
 if(pointer&&e.isPrimary){
  const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y
  pointer.travel+=Math.hypot(dx,dy);pointer.x=e.clientX;pointer.y=e.clientY
  if(live()&&!s.controls)turn(dx,dy)
 }
})
on(canvas,'pointerup',e=>{
 if(!e.isPrimary)return
 if(pointer&&ready&&!document.pointerLockElement&&(pointer.travel<5||pointer.start)){
   const hit=pointer.start?pointer.hit:rig.pick(e.clientX,e.clientY)
   if(hit?.control){
     const control=hit.control
     let dir=mouse.side(control,pointer.start?.[0]??e.clientX,e.shiftKey)
     if(pointer.start&&pointer.travel>=5){
       const dx=e.clientX-pointer.start[0],dy=pointer.start[1]-e.clientY
       const sideways=Math.abs(dx)>Math.abs(dy)
       const distance=sideways?dx:dy
       // Reject a wandering tap on a key, especially near HOLD/RELEASE.
       if(Math.abs(distance)<10||!['stick','dial'].includes(control.kind)){
         pointer=null;return
       }
       dir=Math.sign(distance)*(sideways&&control.label==='STICK'?2:1)
     }
     act('hardware',{control,dir})
   }else if(s.controls){pointer=null;return}
   // In a long shot the whole deck fits under a fingertip. A tap on the hull
   // closes in and never works the cover or mount that happens to be there.
   else if(s.view.scenic){if(hit)act('longShot')}
   else if(hit?.action)act('operate',hit.action)
   else if(hit?.suit&&live())act('operate','suit:'+hit.suit)
   else if(hit?.screen&&live())ui.instrument(hit.screen)
   else if(hit?.tank&&s.mode==='cutaway')act('tank',hit.tank)
   else if(hit?.gate&&g[hit.gate])gate(hit.gate)
 }
 pointer=null
})
// Canvas taps act on pointerup. Suppress the compatibility click, which
// could otherwise land on a button in the panel that just opened.
on(canvas,'touchend',e=>{if(e.cancelable)e.preventDefault()},{passive:false})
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
 previousPanel=history.state?.panel
 restore()
})
on(window,'resize',()=>{
 if(!rig)return
 rig.resize()
 lastMargin=-1
 if(s.controls){frameView();mouse.frame();return}
 const aspect=canvas.clientWidth/canvas.clientHeight
 if(!s.eva.locked&&!adjusted&&!s.spin&&!s.climbing&&!s.inTube&&(aspect<1)!==(camera.aspect<1))return frameView()
 if(!live()&&!narrow()?.eye&&scaleDistance()){
   const limit=widthRatio(s.view)
   const resizeFactor=Math.max(1,limit/aspect)/Math.max(1,limit/camera.aspect)
   camera.position.sub(orbit.target).multiplyScalar(resizeFactor).add(orbit.target)
   orbit.maxDistance=Math.max(980,camera.position.distanceTo(orbit.target))
   framed*=resizeFactor
 }
 camera.aspect=aspect;fitLens()
})
function loop(time){
 const dt=previous?Math.min(.16,Math.max(0,(time-previous)/1000)):0;previous=time
 const paused=ui.busy()
 if(paused){keys.clear();flight.release();mouse.clear()}
 if(orbit.enabled){
    // Pointer and wheel events update the camera directly. Reapplying the
    // same spherical transform at rest introduces drift on a still deck.
    if(orbit.autoRotate||orbit.enableDamping)orbit.update(dt)
    const reach=camera.position.distanceTo(orbit.target)
    // A long shot in open space sees the hull from up to 900 m. Push the near
    // plane out with it, or her markings fight the plates beneath them.
    const near=s.view.scenic&&!moored(s.environment)?MathUtils.clamp(reach*.01,.026,8):MathUtils.clamp(reach*.003,.026,.54)
    if(Math.abs(near-camera.near)>.003){camera.near=near;camera.updateProjectionMatrix()}
 }
 // Shift the exterior into the unobscured part of the viewport. Keep
 // orbit controls, projection and pointer picking on the same camera.
 // A long shot holds the ship off centre in the same way, so she remains the
 // pivot. The shift eases out on approach and a close view ends centred.
 const margin=ui.missionWidth(),offset=shotOffset()
 const lean=offset?MathUtils.clamp(2*camera.position.distanceTo(orbit.target)/framed-.7,0,1):0
 if(margin!==lastMargin||offset!==lastOffset||lean!==lastLean){
   lastMargin=margin;lastOffset=offset;lastLean=lean
   const w=canvas.clientWidth,h=canvas.clientHeight
   camera.zoom=margin?Math.max(.62,(w-margin)/w):1
   if(margin||lean)camera.setViewOffset(w,h,
     (margin-(lean?offset[0]*lean*(w-margin):0))/2,lean?offset[1]*lean*h/2:0,w,h)
   else camera.clearViewOffset()
 }
 const sim=dt*(s.track.slow?.01:1)
 if(s.climbing?.detached)advanceWorker(sim)
 if(s.mode==='walk')move(sim,paused)
 sync();sys.tick(sim);scs.tick(sim);sound.update()
 reportFlight(time)
 if(time-refresh>95){ui.update();updateHash();refresh=time}
 rig.render(sim);projectFitting(camera,s)
 if(s.track.lost){
   keys.clear();flight.release();document.exitPointerLock?.()
   ui.update()
   return
 }
 frame=requestAnimationFrame(loop)
}
on(window,'pagehide',e=>{
 if(e.persisted)return
 cancelAnimationFrame(frame);abort.abort();ui.dispose();sound.dispose();orbit.dispose();rig?.dispose()
})
stage(canvas,s,camera,ui.progress).then(async scene=>{
 rig=scene;ui.progress(100);ready=true;restore()
 if(s.landed)await rig.ensureYard()
 if(!abort.signal.aborted){loop(performance.now());ui.ready()}
}).catch(e=>{console.error(e);ui.fail(e)})
