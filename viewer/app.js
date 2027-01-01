import { validLoad } from './control/freight.js'
import { roofNear } from './control/roof.js'
import { inside } from './control/deck.js'
import { canCargo, canCycle, canSwing, onPlatform } from './control/surface.js'
import { initializeGates, refreshGates, setBank, commandGate, isolate, cycleGates, restoreGates } from './control/gates.js'
import { createSound } from './sound/index.js'
import soundBank from './sound/intrepid.mp3'
import { environments } from './environments.js'
import {defaultPacks, fitPack, missionView, resetIncompatible} from './control/mission.js'
import { bridgeInstruments } from './bridge.js'
import { onboardFeeds } from './feeds.js'
import { planet } from './planet.js'
import { PerspectiveCamera } from 'three'
import { createStage } from './stage/index.js'
import { createControls } from './control/index.js'
import { createUI } from './interface/index.js'
import { loadBinary,parseShip,bindShip,meta } from './model.js'
import apronMesh from './payload/Berth.glb'
import { viewHash, viewRoute } from './routes.js'
import { tankInspection, vesselAt, vesselFor } from './tanks.js'
import { presets, byId, keys, forAspect } from './presets.js'
import plan from '../model/plan.json' with {type:'json'}
import shipDesign from '../ship.json' with {type:'json'}

function fittingAt(s) {
  if(s.seat?.fitting)return ''
  if(s.mode==='cutaway')return byId.get(s.id)?.fitting || ''
  if (s.mode!=='walk' || s.ghost || s.zone!=='deck') return ''
  const [x,,z]=s.position
  const {accommodation:{guest}, stations}=shipDesign
  if(x < -.8 && x > -7 && z>guest.fore && z<guest.aft)return 'bunks'
  if(Math.abs(x)<3.8) {
    if(z>stations[6] && z<stations[7])return 'bridgeSeats'
    if(z>stations[10] && z<stations[11])return 'shopSeats'
  }
  return ''
}

export function viewer({canvas,root,readBinary=loadBinary}) {
  const first=viewRoute(location.hash)?.preset||presets[0]
  const camera=new PerspectiveCamera(42,1,.035,2400)
  const state={id:first.id,mode:first.mode,environment:'earth',quality:'balanced',loading:true,progress:0,error:'',
    load:'apc',handling:false,handlingAt:0,loadingRun:false,roofUp:false,roofProgress:0,
    doors:false,turret:true,landed:false,lift:false,ramp:false,cargo:false,fitting:'',bunks:false,bridgeSeats:false,shopSeats:false,pose:{},section:1.75,spin:false,locked:false,ghost:false,fps:0,position:first.eye,yaw:0,fullscreen:false}
  initializeGates(state)
  const suitMaps=new Map()
  let stage,ui,controls,model,feeds,bridge,raf=0,disposed=false,hidden=false
  let prev,doorTime,stamp,frames=0,refresh=0,lastRatio=0
  const handlers=[]
  const on=(el,k,f)=>{ el.addEventListener(k,f);handlers.push(()=>el.removeEventListener(k,f)) }
  const sound=createSound(state,soundBank,root.ownerDocument,on)
  const paint=()=>ui?.update(state)
  function resize() {
    const w=canvas.clientWidth||innerWidth,h=canvas.clientHeight||innerHeight
    if(!w || !h || !stage)return
    camera.aspect=w/h
    camera.updateProjectionMatrix()
    stage.resize(w,h,window.devicePixelRatio||1)
    if(lastRatio && Math.abs(camera.aspect-lastRatio)>.16 && state.mode!=='walk' && controls)
      controls.go(forAspect(byId.get(state.id),camera.aspect),true)
    lastRatio=camera.aspect
  }
  function share() {
    const hash=viewHash(byId.get(state.id),state)
    if(location.hash!==hash) {
      try{history.replaceState(null,'',hash)}catch{}
    }
  }
  function go(fragment, instant=false, shared=false) {
    const route=typeof fragment==='string'&&viewRoute(fragment)
    if(!route)return
    const {preset,pose,environment,changes}=route
    const {id}=preset
    const flight=preset.group==='Flight'
    const previousEnvironment=state.environment
    const grounded=preset.group==='Landed'||!flight&&
      (environment?environment==='berth':!shared&&state.landed)
    state.environment=grounded?'berth':
      environment&&environment!=='berth'?environment:
      shared||state.environment==='berth'?'earth':state.environment
    if(previousEnvironment!==state.environment || shared)controls?.resetFlight()
    state.zone='deck'
    state.roofUp=false
    state.roofProgress=0
    const keepTransfer=state.handling&&preset.handling&&!shared&&state.id!==id
    state.handling=!!preset.handling
    if(!keepTransfer){
      state.handlingAt=0
      state.loadingRun=state.handling&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    }
    state.load=preset.load||(shared?'apc':state.load)
    state.dockArrival=grounded && preset.mode==='walk'
    if(grounded!==state.landed)instant=true
    if(grounded!==state.landed || preset.walkTo==='walkout'||id==='loadingplan'||state.dockArrival)state.ramp=grounded
    setBank(state,'cargo',id==='hatches'||id==='receiving'||id==='loadingplan')
    state.landed=grounded
    state.lift=id==='boarding'||id==='sleeves'
    state.mode=preset.mode
    state.id=id
    state.spin=false
    state.ghost=false
    if(shared || preset.packs || pose.packs)
      state.packs={...defaultPacks,...preset.packs,...pose.packs}
    state.missionFocus=preset.focus||''
    state.tank=''
    state.rough=!!preset.rough&&grounded
    setBank(state,'doors',id==='magazine')
    if (state.mode==='cutaway')state.section=preset.section??(id==='plant'?1.55:1.75)
    if(shared||preset.turret)state.turret=true
    Object.assign(state,pose)
    state.gateIndex.ramp.open=state.ramp
    if(shared||changes.size)restoreGates(state,changes)
    else if(state.lift)cycleGates(state)
    if(state.handling){
      state.ramp=state.gateIndex.ramp.open=true
      setBank(state,'cargo',true)
    }
    controls?.go(forAspect(preset,camera.aspect),instant)
    Object.assign(state,controls?.read()||{})
    missionView(state,preset,changes,shared)
    if(route.seat)controls?.sit(route.seat.id,true)
    controls?.chase(route.chase)
    camera.near=state.mode==='walk'?.024:.067
    camera.updateProjectionMatrix()
    Object.assign(state,controls?.read()||{})
    state.fitting=fittingAt(state)
    refreshGates(state)
    share()
    paint()
  }
  function action(key,value) {
    if(key==='sound'||key==='volume'){sound.change(key,value);paint();return}
    if(key==='load'){
      if(!validLoad(value))return
      if(state.handling)return go('loadingplan?load='+value,true)
      state.load=value
      if(state.mode==='walk'&&!state.ghost&&state.zone==='deck'&&state.position[2]>=shipDesign.cargoFore&&
         !inside(state.position[0],state.position[2],value))return go('stairs?load='+value,true)
      share()
      paint()
      return
    }
    if(key==='runHoist'||key==='hoistSeek'){
      if(!state.handling)return
      if(key==='hoistSeek'){
        if(!Number.isFinite(value))return
        state.handlingAt=Math.max(0,Math.min(1,value))
        state.loadingRun=false
      }else{
        if(state.handlingAt>=1)state.handlingAt=0
        state.loadingRun=!!value
      }
      paint()
      return
    }
    if(key==='pack'||key==='equipment'){
      if(!Array.isArray(value))return
      if(key==='pack'){
        if(!fitPack(state,...value))return
      }else{
        const anyClosed=value.some(id=>!state.gateIndex[id]?.open)
        for(const id of value)commandGate(state,id,anyClosed)
      }
      refreshGates(state)
      share()
      paint()
      return
    }
    if(key==='climb'){
      if(state.loading||state.error||state.climb||!controls?.climb(value))return
      refreshGates(state)
      paint()
      return
    }
    if(key==='pilot')return go('bridge?seat=captain',true)
    if(key==='chase'){
      if(!state.seat||state.seat.pod||state.landed)return
      controls.chase(!state.chase)
      share()
      paint()
      return
    }
    if(key==='flight'){
      if(!Array.isArray(value)||!state.seat||state.seat.pod||state.landed)return
      controls?.hold(value[0],!!value[1])
      return
    }
    if(key==='seat'){
      if(state.loading||state.error)return
      const changed=state.seat&&!value?controls.stand():controls.sit(value||state.seatFocus?.id)
      if(!changed)return
      Object.assign(state,controls.read())
      state.fitting=fittingAt(state)
      refreshGates(state)
      share()
      paint()
      return
    }
    if(key==='gate'||key==='isolate'){
      if(key==='gate'){
        if(typeof value!=='string'||!Object.hasOwn(state.gateIndex,value)||!commandGate(state,value))return
      }else isolate(state,!!value)
      refreshGates(state)
      share()
      paint()
      return
    }
    if(key==='environment'){
      if(!environments.some(e=>e.id===value)||state.environment===value)return
      const berth=value==='berth', current=byId.get(state.id)
      controls?.resetFlight()
      state.environment=value
      if(berth)controls.chase(false)
      // Keep the camera, interior fittings and door choices when it is
      // safe to stay aboard. Ground-only views return to a flight camera.
      if(berth&&current.group==='Flight')return go('surface',true)
      if(!berth&&!state.seat&&(current.group==='Landed'||(state.zone!=='deck'&&state.zone!=='tube'&&state.zone!=='pod')))return go('orbit',true)
      if(berth!==state.landed){
        state.gateIndex.ramp.open=state.landed=state.ramp=berth
        state.lift=false
        state.dockArrival=berth
        cycleGates(state)
        if(!berth)setBank(state,'cargo',false)
        resetIncompatible(state)
      }
      refreshGates(state)
      share()
      paint()
      return
    }
    if(key==='home')return go('orbit')
    if(key==='reset'){
      controls?.resetFlight()
      if(state.seat)return paint()
      return go(state.id)
    }
    if(key==='id')return go(value)
    if(key==='tank'){
      const view=tankInspection(state)
      if(!view)return
      const cell=vesselFor(view,value)
      if(value && !cell)return
      state.tank=cell?.id||''
      // A selection from the list can be above a cut the visitor has lowered.
      if(cell&&cell.loft.some(frame=>frame.some((d,i)=>i>0&&i%2===0&&d>state.section*1000)))
        state.section=view.section
      share()
      paint()
      return
    }
    if(key==='jump'){
      if(!Array.isArray(value)||value.length!==3||!value.every(Number.isFinite))return
      if(state.mode!=='walk') {
        const near=presets.filter(p=>p.mode==='walk'&&!p.tube&&!p.pod).sort((a,b)=>
          Math.hypot(a.eye[0]-value[0],a.eye[2]-value[2])-Math.hypot(b.eye[0]-value[0],b.eye[2]-value[2]))
        go(near[0].id,true)
      }
      if(state.landed){
        state.zone='deck';state.lift=state.roofUp=false;state.roofProgress=0;state.dockArrival=true
      }
      controls?.teleport(value)
      Object.assign(state,controls?.read()||{})
      refreshGates(state)
      share()
      return
    }
    if(key==='cargo') {
      if(!canCargo(state))return
      setBank(state,'cargo',value)
      share()
      paint()
      return
    }
    if(key && key===fittingAt(state)){
      state[key]=!!value
      share()
      paint()
      return
    }
    if(key==='ramp'){
      if(state.handling)return
      if(state.mode==='walk' && state.landed && !canSwing(state))return
      if(!state.landed){go('apron',true);return}
      state.ramp=state.gateIndex.ramp.open=!!value
      share()
      paint()
      return
    }
    if(key==='lift'&&roofNear(state)){
      if(state.zone==='roof'&&state.roofProgress===1&&Math.hypot(state.position[0],state.position[2]-shipDesign.crossroads.rescue)>.53)return
      if(!state.landed){
        controls?.resetFlight()
        state.landed=state.dockArrival=true
        state.environment='berth'
        state.lift=false
        cycleGates(state)
        resetIncompatible(state)
      }
      if(state.mode==='walk')state.zone='roof'
      state.roofUp=!state.roofUp
      share()
      paint()
      return
    }
    if(key==='lift'){
      if(state.mode==='walk'){
        if(!state.landed){
          if(state.ghost||!onPlatform(state.position[0],state.position[2])){go('ride',true);return}
          state.landed=state.ramp=state.gateIndex.ramp.open=true;state.environment='berth'
        }
        if(!canCycle(state))return
      }
      if(!state.landed){go('boarding',true);return}
      cycleGates(state)
      state.lift=!!value
      share()
      paint()
      return
    }
    if(key==='lock')return controls?.lock()
    if(key==='joystick')return controls?.joystick(value)
    if(key==='fullscreen') {
      const p=document.fullscreenElement?document.exitFullscreen?.():document.documentElement.requestFullscreen?.()
      p?.catch(()=>{})
      return
    }
    if(key==='quality'&&['balanced','high'].includes(value)) {
      state.quality=value
      stage?.resize(canvas.clientWidth||innerWidth,canvas.clientHeight||innerHeight,window.devicePixelRatio||1)
    }
    if(key==='section'&&Number.isFinite(Number(value)))state.section=Math.min(6,Math.max(-3,Number(value)))
    if(key==='ghost'&&(state.seat||state.climb||state.zone==='tube'||state.zone==='pod'||state.landed&&state.zone!=='deck'))return
    if(['spin','ghost'].includes(key))state[key]=!!value
    if(key==='turret'){state.turret=!!value;share()}
    if(key==='doors'){setBank(state,'doors',value);share()}
    paint()
  }
  function fail(e) {
    state.loading=false
    sound.dispose()
    state.error=e.message||String(e)
    cancelAnimationFrame(raf)
    if(ui)paint()
    else {
      root.style.cssText='height:auto;padding:1.25rem;color:#fee7b6;background:#0b1928;pointer-events:auto'
      root.textContent=state.error
    }
    console.error(e)
  }
  function shortcuts(e) {
    if(e.defaultPrevented||e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.target?.isContentEditable||
       e.target?.matches?.('input,textarea,select,[contenteditable]'))return
    const k=e.key.toLowerCase()
    if(k==='h'){ui.hide(hidden=!hidden);return}
    if(state.loading||state.error)return
    if(keys[Number(k)-1])action('id',keys[Number(k)-1])
    else if(k==='n')action('sound',!state.sound)
    else if(k==='f')action('fullscreen',!state.fullscreen)
    else if(k==='c'&&state.landed)action('cargo',!state.cargo)
    else if(k==='x'&&(state.seat||state.seatFocus))action('seat')
    else if(k==='p')action('pilot')
    else if(k==='y'&&state.seat)action('chase')
    else if((k==='q'||k==='e')&&state.ladder&&!state.climb){
      const to=k==='e'?'upper':'lower'
      if(state.tubeLevel!==to)action('climb',state.zone==='tube'?'deck':to)
    }
    else if(k==='i'&&state.gateFocus)action('gate',state.gateFocus)
    else if(k==='u'&&state.fitting)action(state.fitting,!state[state.fitting])
    else if(k==='t')action('ramp',!state.ramp)
    else if(k==='l')action('lift',!state.lift)
    else if(k==='b')action('doors',!state.doors)
    else if(k==='r')action('reset')
    else if(k==='g'&&state.mode==='walk')action('ghost',!state.ghost)
    else return
    e.preventDefault()
  }
  function frame(now) {
    if(disposed||state.error)return
    try{
      const dt=prev===undefined?0:Math.min(.066,Math.max(0,(now-prev)*.001))
      const elapsed=doorTime===undefined?0:Math.max(0,(now-doorTime)*.001)
      prev=doorTime=now
      model.update(dt,state,elapsed)
      controls.update(dt,state)
      Object.assign(state,controls.read())
      state.fitting=fittingAt(state)
      refreshGates(state)
      if(state.gatesChanged){state.gatesChanged=false;share()}
      feeds?.update(state)
      bridge?.update(state,dt)
      sound.update()
      stage.render(dt,state)
      if(stamp===undefined)stamp=now
      frames++
      if(now-stamp>725){state.fps=Math.round(frames*1000/(now-stamp));frames=0;stamp=now}
      if(now-refresh>40){paint();refresh=now}
      raf=requestAnimationFrame(frame)
    }catch(err){fail(err)}
  }
  const next=()=>new Promise(r=>requestAnimationFrame(r))
  const progress=n=>{state.progress=n;paint()}
  const ready=(async()=>{
    try{
      ui=createUI({root,canvas,presets,state,plan,action})
      progress(.025)
      await next()
      stage=createStage({canvas,camera,state})
      const cartography=planet(stage)
      resize()
      controls=createControls({canvas,camera,state,plan,action,pick:e=>model?.pick(e,camera,canvas)||null,
        activate:e=>{
          if(state.chase)return false
          const hit=model?.rayHit(e,camera,canvas)
          const inspect=tankInspection(state)
          if(inspect){
            const selected=vesselAt(inspect,hit?.point)
            if(selected||state.tank)action('tank',selected?.id||'')
            // A second tap should still zoom to the surface, like every other cut.
            return false
          }
          if(hit&&roofNear(state)&&Math.hypot(hit.point.x,hit.point.z-shipDesign.crossroads.rescue)<.75){
            action('lift')
            return true
          }
          const id=hit&&model.pickGate(e,camera,canvas,hit)
          if(!id){
            // The same ladder is operable by touch and mouse from either level.
            const shaft=state.ladder,p=hit?.point
            if(shaft&&p&&Math.abs(p.x-shaft.x-shaft.side*.43)<.127&&Math.abs(p.z-shaft.z)<.345){
              action('climb',state.zone==='tube'?'deck':p.y>state.position[1]?'upper':'lower')
              return true
            }
            const seat=controls.seatAt(hit?.point)
            if(!seat)return false
            action('seat',seat.id)
            return true
          }
          if(id==='carCall'){
            if(state.landed&&state.lockProgress===(state.lift?1:0)&&onPlatform(state.position[0],state.position[2]))
              action('lift',!state.lift)
          }else action('gate',id)
          return true
        }})
      on(window,'resize',resize)
      on(window,'hashchange',()=>go(location.hash.slice(1),true,true))
      on(window,'keydown',shortcuts)
      on(document,'fullscreenchange',()=>{state.fullscreen=!!document.fullscreenElement;resize();paint()})
      on(document,'visibilitychange',()=>{prev=stamp=undefined;frames=0})
      on(canvas,'webglcontextlost',event=>{event.preventDefault();fail(new Error('The graphics context was lost. Reload this page to reopen Intrepid.'))})
      go(viewRoute(location.hash)?location.hash:first.id,true,true)
      progress(.07)
      let buffer=await readBinary(progress)
      if(globalThis.SC07_SINGLE) {
        const file=URL.createObjectURL(new Blob([buffer],{type:'model/gltf-binary'}))
        root.querySelectorAll('a[download]').forEach(link=>link.href=file)
        handlers.push(()=>URL.revokeObjectURL(file))
      }
      progress(.54)
      await next()
      const apronBytes=apronMesh.byteLength===apronMesh.buffer.byteLength ?
          apronMesh.buffer : apronMesh.slice().buffer
      const [ship,ground]=await Promise.all([parseShip(buffer,suitMaps),parseShip(apronBytes,suitMaps)])
      buffer=null
      await cartography
      progress(.80)
      if(disposed)return
      await next()
      stage.scene.add(ship)
      model=bindShip(ship,state)
      stage.mount(ship,meta,ground)
      bridge=bridgeInstruments(ship,canvas.ownerDocument)
      feeds=onboardFeeds(ship)
      feeds.update(state)
      model.update(0,state)
      progress(.92)
      await next()
      bridge.update(state,0)
      stage.render(0,state)
      progress(1)
      await next()
      state.loading=false
      paint()
      raf=requestAnimationFrame(frame)
      return {state,controls,stage,model,ship,ui,camera,action}
    }catch(e){fail(e)}
  })()
  function dispose() {
    if(disposed)return
    disposed=true
    cancelAnimationFrame(raf)
    for(const off of handlers)off()
    sound.dispose()
    bridge?.dispose()
    feeds?.dispose()
    controls?.dispose()
    ui?.dispose()
    stage?.dispose()
    for(const pending of suitMaps.values()) pending.then(texture=>{
      texture?.dispose()
      texture?.image?.close?.()
    },()=>{})
    suitMaps.clear()
  }
  return {ready,dispose}
}

