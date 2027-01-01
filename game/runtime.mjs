import {createGame,step,signCharter} from './core.mjs'
import {createWorld} from './draw-world.mjs'
import {createDrones} from './drone-art.mjs'
import {createProbes} from './probe-art.mjs'
import {createEffects} from './effects.mjs'
import {createAudio} from './audio.mjs'
import {createChart} from './chart.mjs'
import {createEngineering} from './engineering.mjs'
import {nextQuality,sceneRatio} from './quality.mjs'
import {createBasin} from './basin-board.mjs'
import {drawHearing,hearingKeys} from './hearing.mjs'
import {canHear} from './court.mjs'
import {carryReport} from './tern.mjs'
import {createMenus} from './menus.mjs'
import {createMarket} from './market.mjs'
import {createReader} from './field-console.mjs'
import {plotSite} from './field-map.mjs'
import {createShore} from './shore.mjs'
import {createTerrain} from './terrain.mjs'
import {createEstuary} from './estuary.mjs'
import {createFieldsite} from './fieldsite.mjs'
import {createOutpost} from './outpost.mjs'
import {createConcourse} from './concourse.mjs'
import {groundTrack} from './landscape.mjs'
import {createWalk} from './walk.mjs'
import {loadStage} from './graphics.mjs'
import {instruments} from './instruments.mjs'
import {findAboard} from './shipboard.mjs'
import exposure from '../docs/photos/05-ring-plane-sm.webp'
import {createMailroom} from './mailroom.mjs'
import {surveyCamera} from './photo.mjs'
import {makeInput} from './input.mjs'
import {recorder,freeSlot} from './recorder.mjs'

const DT=1/60
const PANELS=['basin','court','nav','engineering','logbook','reader','market','fieldmap','photo']
const builders={mailroom:createMailroom,terrain:createTerrain,estuary:createEstuary,fieldsite:createFieldsite,outpost:createOutpost,concourse:createConcourse}
const PAGES=['title','help','pause','won','lost','replace']
const modals=new Set([...PANELS,...PAGES])
const stations=new Set(['bridge','engineering','lounge','bay','lab','avionics','med','robot'])

export function start(doc,{load=loadStage,readBinary,animate=true}={}){
  const win=doc.defaultView,el=id=>doc.getElementById(id)
  const canvas=el('scene')
  const listeners=[]
  const on=(target,name,fn)=>{
    target.addEventListener(name,fn)
    listeners.push(()=>target.removeEventListener(name,fn))
  }
  let storage
  try{storage=win.localStorage}catch{}
  const archive=recorder(storage)
  const sounds=createAudio()
  const options=archive.preferences()
  const reduced=!!win.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
  sounds.mute(options.muted)
  let replace='',s=createGame('campaign'),page='loading',helpFrom='title',inMenu=true
  let graphics,input,photo,menus,basin,chart,engineering,walk,shore,reader,market,hud,disposed=false,raf=0,prev=null
  let accum=0,queued=[],markers=[],pendingStation='',controller=null
  let lastSave=0,pausedDraw=true,warning=false,dirty=true,blink,bootTimer
  const read=()=>({s,page,markers,graphics})
  let percent=-1
  const progress=value=>{
    const n=Math.round(value*100)
    if(n===percent||disposed||page==='fault')return
    percent=n
    el('loader').querySelector('.bar i').style.width=n+'%'
    const line=el('progress').firstElementChild
    const status=n<55?'Receiving hull telemetry':n<78?'Pressure and power checks':n<93?'Aligning flight displays':'Standing by'
    if(line.textContent!==status)line.textContent=status
    el('progress').lastElementChild.textContent=String(n).padStart(2,'0')+'%'
  }
  function fail(e){
    if(disposed||page==='fault')return
    page='fault'
    win.clearTimeout(bootTimer)
    s.paused=true
    input?.reset()
    sounds.mute(true)
    console.error(e)
    el('loader').hidden=false
    el('loader').removeAttribute('data-finished')
    el('loader').querySelector('.intercept').hidden=true
    el('fault').hidden=false
    el('fault').textContent=e?.message||'Flight controls offline.'
    el('progress').firstElementChild.textContent='Flight link suspended'
    el('retry').hidden=false
  }
  function pick(x,y){
    let best=null,d=44
    for(const m of markers){
      if(!m.visible)continue
      const distance=Math.hypot(m.x-x,m.y-y)
      if(distance<d){best=m.id;d=distance}
    }
    return best
  }
  function resize(){
    if(!graphics||disposed)return
    const w=canvas.clientWidth||win.innerWidth,h=canvas.clientHeight||win.innerHeight
    const dpr=win.devicePixelRatio||1
    graphics.resize(w,h,sceneRatio(options.quality,w,h,dpr))
    hud.resize(w,h,dpr)
    if(page==='photo')photo.update()
    pausedDraw=dirty=true
  }
  function save(checkpoint=false){
    if(!hud||inMenu||s.mission.result==='lost'||page==='fault')return
    try{
      archive.write(s,hud.records(),checkpoint)
      lastSave=s.time
      if(!archive.durable()&&!warning){
        warning=true
        hud.say({type:'log',tone:'warn',text:'Storage disabled. Keep this tab open to retain the flight.'},s)
      }
    }catch(e){
      if(!warning){
        warning=true
        hud.say({type:'log',tone:'warn',text:'Flight recorder offline. The last checkpoint is safe.'},s)
        console.error(e)
      }
    }
  }
  function pageTo(next='',file=0){
    if(next&&!modals.has(next))return
    const old=page
    if(next==='help'&&old!=='help')helpFrom=old||'pause'
    const fromLens=next==='photo'?{...input.orbit}:null
    if(old==='reader'&&old!==next)reader.hide()
    page=next
    s.paused=!!next
    if(input&&next!==old)input.reset()
    accum=0
    pausedDraw=dirty=true
    const menu=PAGES.includes(next)
    for(const id of PANELS)el(id).hidden=next!==id
    el('chrome').hidden=!!next
    if(next)hud.clear()
    if(!menu)menus.hide()
    el('menus').hidden=!menu
    if(next==='basin')basin.open(!inMenu,!!(inMenu?archive.read()?.s.voyage.records.tern:s.voyage.records.tern))
    if(menu)menus.show(next,s,{...options,basin:basin.read().phase==='end'?'Tern Basin · Report':basin.read().history.length?'Resume Tern Basin':'Prologue · Tern Basin',saved:archive.available(),free:archive.available(true),replace,returnTo:helpFrom})
    if(next==='nav')chart.update(s)
    if(next==='engineering')engineering.update(s)
    if(next==='logbook')hud.log(s,file)
    if(next==='court')drawHearing(el('court'),s)
    if(next==='market')market.update(s)
    if(next==='photo')photo.open(s,fromLens)
    if(next==='fieldmap')plotSite(el('fieldmap'),s,graphics.landscape.load(s),dispatch)
    if(!next)canvas.focus({preventScroll:true})
    if(next&&next!=='title'&&!inMenu)save()
    if(next)controller?.update(s,0)
    sounds.update(s,0)
    if(next==='market'&&old!==next)audioEvent({type:'market'})
  }
  function switchWalk(){
    const next=s.view==='walk'?(s.voyage.outside?shore:walk):null
    if(controller!==next||pendingStation){
      if(controller!==next)controller?.leave()
      controller=next
      graphics.camera.clearViewOffset()
      graphics.camera.up.set(0,1,0)
      graphics.camera.updateProjectionMatrix()
      if(next===shore){
        s.room=s.voyage.wreck?'DSS Sable':s.voyage.docked?'concourse':'surface'
        shore.enter(s,graphics.landscape.load(s))
      }else if(next===walk)walk.enter(s,pendingStation||undefined)
      pendingStation=''
      input.reset()
      hud.force()
    }
  }
  function sortie(data){
    controller?.leave()
    controller=null
    pendingStation=''
    inMenu=false
    s=data.s
    const imported=carryReport(basin.read(),s)
    lastSave=s.time
    queued=[];markers=[]
    input.reset()
    input.orbit.zoom=1
    hud.reset(data.records)
    graphics.reset()
    graphics.viewerState.landed=s.landed
    graphics.viewerState.environment=s.landed?'berth':s.place
    graphics.viewerState.quality=options.quality
    switchWalk()
    pageTo()
    if(s.damage.isolated)graphics.openDoors(true)
    if(s.mission.result==='won')return pageTo('won')
    if(imported){
      hud.say({type:'log',speaker:'Intrepid',text:'I remember the knock at Tern Basin. The field record is in your case file.'},s)
      save(data.fresh)
    }else if(data.fresh)save(true)
    else hud.say({type:'log',text:'Flight recorder restored. You have the ship.'},s)
  }
  function audioEvent(e){
    if(!options.muted)sounds.event(e,s)
  }
  function notify(e){
    hud.say(e,s)
    audioEvent(e)
    graphics.event(e,s)
    if(['takeoff','arrival','dock','board','disembark'].includes(e.type)&&!reduced){
      const curtain=el('curtain')
      curtain.classList.add('blackout')
      win.clearTimeout(blink)
      blink=win.setTimeout(()=>curtain.classList.remove('blackout'),170)
    }
  }
  function tick(commands,actions){
    const wasIsolated=s.damage.isolated
    const events=step(s,DT,{...commands,actions})
    switchWalk()
    if(s.damage.isolated!==wasIsolated)graphics.openDoors(s.damage.isolated)
    let checkpoint=false
    for(const e of events){
      if(e.type==='checkpoint')checkpoint=true
      else {
        notify(e)
        if(['disembark','board','inspect','dock','arrival'].includes(e.type)&&!s.damage.breach)checkpoint=true
      }
    }
    if(checkpoint||s.time-lastSave>=12)save(checkpoint)
    if(s.mission.result!=='playing'){
      pageTo(s.mission.result)
      if(s.mission.result==='lost'){
        const prior=archive.read('checkpoint',freeSlot(s))
        if(prior)archive.write(prior.s,prior.records)
      }
    }
  }
  function command(action){
    if(!page){queued.push(action);return}
    if(!PANELS.includes(page))return
    // Plotting and engineering suspend flight. Commit each command in one
    // real simulation tick so that both panels see exactly what the helm sees.
    s.paused=false
    tick({},[action])
    s.paused=!!page
    if(page==='nav')chart.update(s)
    if(page==='engineering')engineering.update(s)
    if(page==='market'){
      market.update(s)
      save()
    }
    dirty=pausedDraw=true
  }
  function dispatch(action){
    if(!action||disposed)return
    let type=action.type
    if(type==='reload'){win.location.reload();return}
    if(page==='loading'||page==='fault')return
    if(page==='photo')return
    if(page==='basin')return
    if(page==='court'){
      if(type==='courtReturn')pageTo('logbook',1)
      else if(type.startsWith('argue-')){
        command({type:'argue',id:type.slice(6)})
        if(page==='court')drawHearing(el('court'),s)
      }
      return
    }
    if(type==='court'){
      if(page==='logbook'&&canHear(s))pageTo('court')
      return
    }
    if(type==='basin'){
      if(page==='title'||page==='logbook'&&!freeSlot(s))pageTo('basin')
      return
    }
    if(type==='photo'){
      if(!page||page==='pause')pageTo('photo')
      return
    }
    if(type==='charter'){
      if(page==='won'&&signCharter(s)){
        pageTo()
        hud.say({type:'log',speaker:'Meridian',text:'Flight plan released. Your charter and your cargo are yours, Captain.'},s)
        save(true)
      }
      return
    }
    if(type==='confirm'){
      if(page!=='replace'||!replace)return
      type=replace
      replace=''
    }else if((type==='start'||type==='sandbox')&&archive.available(type==='sandbox')){
      replace=type
      return pageTo('replace')
    }
    if(type==='start'||type==='sandbox'){
      sortie({s:createGame(type==='start'?'campaign':'sandbox'),fresh:true})
      if(type==='sandbox'){
        command({type:'travel',place:'rings'})
        command({type:'select',id:'relay'})
      }
      return
    }
    if(type==='continue'||type==='retry'||type==='continue-free'){
      const free=type==='retry'?freeSlot(s):type==='continue-free'
      const last=type==='retry'?archive.read('checkpoint',free):archive.read('resume',free)||archive.read('checkpoint',free)
      if(last)sortie(last)
      else dispatch({type:free?'sandbox':'start'})
      return
    }
    if(type==='title'){
      save()
      controller?.leave()
      inMenu=true
      replace=''
      controller=null
      queued=[];markers=[]
      s=createGame('campaign')
      graphics.reset()
      return pageTo('title')
    }
    if(type==='help'){
      if(page==='help')pageTo(helpFrom)
      else pageTo('help')
      return
    }
    if(type==='pause'){if(!page)pageTo('pause');return}
    if(type==='close'||type==='resume'){
      if(!inMenu&&s.mission.result==='playing')pageTo()
      return
    }
    if(type==='mute'||type==='quality'){
      if(type==='mute'){options.muted=!options.muted;sounds.mute(options.muted)}
      else{
        options.quality=nextQuality(options.quality)
        graphics.viewerState.quality=options.quality
        resize()
      }
      archive.configure(options.muted,options.quality)
      if(page)pageTo(page)
      else hud.say({type:'log',text:options.muted?'Sound off.':'Sound on.'},s)
      return
    }
    if(PAGES.includes(page))return
    if(PANELS.includes(type)||type==='panel'){
      let id=type==='panel'?action.id:type
      if(id==='nav'&&s.voyage.outside)id='fieldmap'
      if(id==='market'&&(!s.voyage.docked||(s.voyage.outside&&s.shore?.near!=='exchange')))return
      if(id==='court'||id==='basin'||id==='photo'||id==='reader'||(id==='fieldmap'&&!s.voyage.outside)||(id==='engineering'&&s.voyage.outside))return
      if(PANELS.includes(id))pageTo(page===id?'':id,action.file)
      return
    }
    if(type==='primary'||type==='interact'){
      if(controller)return controller.interact(s)
    }
    if(type==='torch'){
      if(s.shore&&s.voyage.outside){
        s.shore.torch=!s.shore.torch
        hud.force()
        audioEvent({type:'select'})
      }
      return
    }
    if(type==='trackRoute'){
      if(page==='logbook'){
        command({type:'trackRoute'})
        hud.log(s,1)
        save()
      }
      return
    }
    if(type==='selectWreck'){
      if(!page){
        command({type:'select',id:'wreck'})
        if(!s.flight.assist)command({type:'assist'})
      }
      return
    }
    if(type==='mark'){
      if(s.shore&&page==='fieldmap'){
        s.shore.mark=action.id
        pageTo()
      }
      return
    }
    if(type==='tap'){
      if(page==='reader')audioEvent(action)
      return
    }
    if(type==='inspect'||type==='record'){
      const aboard=!s.voyage.outside
      if(!action.id||action.id!==(aboard?findAboard(s)?.id:s.shore?.near))return
      if(type==='inspect'){
        if(action.id==='exchange')return pageTo('market')
        pageTo('reader')
        if(!reader.open(s,action.id))pageTo()
      }else if(page==='reader'){
        command({type:aboard?'fileAboard':'inspect',id:action.id,answer:action.answer})
        pageTo()
      }
      return
    }
    if(type==='board'&&s.shore?.near!=='lift')return
    if(type==='station'||type.startsWith('station-')){
      if(s.voyage.outside||s.approach.active||s.scoop.active)return
      if(s.nav.jumping)return
      const id=action.id||type.slice(8)
      if(!stations.has(id))return
      pendingStation=id
      if(page)pageTo()
      command({type:'view',view:'walk'})
      return
    }
    if(type==='walk'||type==='view'){
      if(s.voyage.outside||((s.nav.jumping||s.approach.active||s.scoop.active)&&(type==='walk'||action.view==='walk')))return
      const view=action.view||(type==='walk'?(s.view==='walk'?'cockpit':'walk'):(s.view==='chase'?'cockpit':'chase'))
      input.reset()
      command({type:'view',view})
      return
    }
    if(type==='primary'){
      const choice=el('actions').querySelector('button.main')?.dataset.do
      if(choice)return dispatch({type:choice})
      return
    }
    if(type==='scan'){input.scan(s);hud.force();return}
    if(type==='fire'){input.fire();return}
    if(type==='brake'){input.brake();return}
    if(type==='skirmish'&&s.mode!=='sandbox')return
    if(type==='manualRepair'&&!(s.view==='walk'&&s.room?.match(/workshop|engineering/i)))return
    command(action)
  }
  function frame(delta){
    if(disposed||page==='fault'||page==='loading')return
    const dt=Math.min(.15,Math.max(0,delta))
    const title=inMenu&&page!=='basin'
    if(!page){
      accum+=dt
      while(accum>=DT&&!page){
        accum-=DT
        const actions=queued
        queued=[]
        tick(input.sample(s,DT),actions)
      }
      if(!page)controller?.update(s,dt)
    }
    sounds.update(s,dt)
    if(!page||pausedDraw||title){
      // A survey plate has its own lens. Never move the pilot or write
      // a temporary camera angle into the flight recorder.
      const lens=page==='photo'?photo.lens:null
      const subject=lens&&lens.view!==s.view?{...s,view:lens.view}:s
      graphics.render(subject,(!page||title)?dt:0,{title,orbit:lens?.orbit||input.orbit,reduce:reduced,lens})
      const flare=title||lens?0:groundTrack(s)?.flare||0
      const veil=el('transition')
      if(veil.dataset.world!==s.place)veil.dataset.world=s.place
      veil.style.opacity=String(flare)
      markers=title||lens||s.voyage.docked||s.approach.active?[]:graphics.project(s)
      pausedDraw=false
    }
    if(!page)hud.draw(s,markers,controller,input.scanning())
    if(dirty){
      if(page==='nav')chart.update(s)
      if(page==='engineering')engineering.update(s)
      dirty=false
    }
  }
  function animateFrame(t){
    if(disposed||page==='fault')return
    try{
      if(!doc.hidden){
        // Keep the hangar view economical when left on the title screen.
        if(!inMenu||prev===null||t-prev>=1000/25){
          frame(prev===null?0:(t-prev)/1000)
          prev=t
        }
      }
      raf=win.requestAnimationFrame(animateFrame)
    }catch(e){fail(e)}
  }
  function dispose(){
    if(disposed)return
    disposed=true
    beginFlight?.(false)
    win.cancelAnimationFrame(raf)
    win.clearTimeout(bootTimer)
    win.clearTimeout(blink)
    for(const off of listeners)off()
    for(const x of [walk,shore,reader,market,photo,input,menus,basin,chart,engineering,sounds,graphics])x?.dispose()
  }
  // A direct visit to Order 41 needs neither a WebGL context nor the large
  // flight payload. Leave the renderer cold until the captain opens the ship.
  let beginFlight
  function leaveBasin(forward=false){
    if(win.location?.hash==='#order-41'){
      try{win.history.replaceState(null,'',win.location.pathname+win.location.search)}catch{}
    }
    if(beginFlight){
      const finish=beginFlight
      beginFlight=null
      el('basin').hidden=true
      el('loader').hidden=false
      page='loading'
      finish(forward)
      return
    }
    if(inMenu){
      pageTo('title')
      if(forward)openVoyage()
    }else{
      if(carryReport(basin.read(),s))hud.say({type:'log',speaker:'Intrepid',text:'Order 41 filed. I’ve put the evidence in your log.'},s)
      pageTo('logbook',1)
    }
  }
  function openVoyage(){
    dispatch({type:archive.available()?'continue':'start'})
  }
  async function startBoard(){
    page='basin'
    s.paused=true
    el('loader').hidden=true
    el('basin').hidden=false
    const unlock=()=>sounds.unlock()
    win.addEventListener('keydown',unlock,true)
    win.addEventListener('pointerdown',unlock,true)
    try{
      basin.open(false,!!archive.read()?.s.voyage.records.tern)
      return await new Promise(resolve=>{beginFlight=resolve})
    }finally{
      win.removeEventListener('keydown',unlock,true)
      win.removeEventListener('pointerdown',unlock,true)
    }
  }
  const ready=(async()=>{
    try{
      const paint=()=>animate?new Promise(r=>win.requestAnimationFrame(r)):Promise.resolve()
      on(el('retry'),'click',e=>{if(e.target?.closest?.('[data-do=reload]'))win.location.reload()})
      on(el('retry'),'click',e=>{
        if(e.target?.closest?.('[data-do=rescue]')){
          e.preventDefault()
          win.location.hash='order-41'
          win.location.reload()
        }
      })
      basin=createBasin(el('basin'),storage,{
        exit:()=>leaveBasin(),cue:audioEvent,forward:()=>leaveBasin(true)
      })
      const forward=win.location?.hash==='#order-41'&&await startBoard()
      if(disposed)return
      const preload=el('flight-hull')
      if(preload)preload.rel='preload'
      progress(.02)
      await paint()
      hud=instruments(doc)
      graphics=await load(canvas,{progress,readBinary,quality:options.quality,builders})
      if(disposed){graphics.dispose();return}
      graphics.add(createWorld)
      graphics.add(createDrones)
      graphics.add(createProbes)
      graphics.add(createEffects)
      walk=createWalk({...graphics,canvas,dispatch})
      shore=createShore({camera:graphics.landscape.camera,canvas,dispatch})
      reader=createReader(el('reader'),dispatch,exposure)
      market=createMarket(el('market'),dispatch)
      chart=createChart(el('nav'),dispatch)
      engineering=createEngineering(el('engineering'),dispatch)
      menus=createMenus(el('menus'),dispatch,audioEvent)
      photo=surveyCamera(el('photo'),canvas,{
        draw(){pausedDraw=true;frame(0)},
        redraw(){pausedDraw=true},
        exit(){if(page==='photo')pageTo()}
      })
      input=makeInput({doc,canvas,read,dispatch,unlock:()=>sounds.unlock(),pick})
      on(win,'resize',resize)
      on(win,'keydown',e=>{if(page==='court')hearingKeys(el('court'),e)})
      on(doc,'visibilitychange',()=>{
        prev=null
        if(doc.hidden&&!page)pageTo('pause')
      })
      on(canvas,'webglcontextlost',e=>{
        e.preventDefault()
        save()
        fail(Error('Graphics link lost. Reopen the flight to restore your last position.'))
      })
      resize()
      progress(.94)
      await paint()
      pageTo('title')
      if(forward)openVoyage()
      frame(0)
      progress(1)
      await paint()
      el('loader').dataset.finished='true'
      if(!animate)el('loader').hidden=true
      else{
        bootTimer=win.setTimeout(()=>{el('loader').hidden=true},660)
        raf=win.requestAnimationFrame(animateFrame)
      }
      return read()
    }catch(e){fail(e)}
  })()
  return {ready,read,frame,dispatch,save,dispose}
}
