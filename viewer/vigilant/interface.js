import '../interface/interface.css'
import {template,icon} from '../interface/markup.js'
import {createPicker} from './camera-picker.js'
import {shortcuts,searchAliases,roomLink} from './view-picker.js'
import {deckTitles,doorDirectory} from './terminology.js'
import {catalog,indexed} from './tour.js'
import {createGates} from '../interface/gates.js'
import {attachViewSwipe,attachStick} from '../interface/stick.js'
import {fleet} from './fleet.js'
import './escort-toolbar.css'
import {createLocations} from './location-menu.js'
import {createPatrol} from './patrol.js'
import {moored,places,viewLocation} from './locations.js'
import spec from './ship.json' with {type:'json'}
import {presets,byId} from './views.js'
import {createDirectory} from './directory.js'
import {createWeaponPanel} from './weapon-panel.js'
import {createOverview} from './overview.js'
import './overview.css'
import {createMission} from './mission.js'
import {coversSelected} from './orders.js'
import {hullPlan,entries,deckName,walkingLocation} from './inspection.js'
import './vigilant.css'
import {createManuals} from './manuals.js'
import './manuals.css'
import {thrustKey} from './bridge.js'
import {flightAuthority,conn} from './command-watch.js'
import {mountBridge} from './bridge-ui.js'
import {createShipPanel} from './scs-panel.js'
const twoDigits=n=>String(n).padStart(2,'0')
export function controls(root,canvas,state,on,act){
 root.innerHTML='<div class="iv">'+template+'</div>'
 const $=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)]
 // Only the permanent HUD nodes use this cache. Panel contents can be rebuilt.
 const hud=new Map()
 function fixed(s){
   if(!hud.has(s))hud.set(s,$(s))
   return hud.get(s)
 }
 const show=(s,yes)=>{const el=fixed(s);if(el.hidden!==!yes)el.hidden=!yes}
 const setText=(el,value)=>{if(el.textContent!==value)el.textContent=value}
 const write=(s,value)=>setText(fixed(s),value)
 const attribute=(el,key,value)=>{if(el.getAttribute(key)!==value)el.setAttribute(key,value)}
 const pressed=(b,p)=>attribute(b,'aria-pressed',String(!!p))
 for(const el of all('.iv-name'))el.innerHTML='<svg class="iv-wordmark" viewBox="0 0 167 16" aria-hidden="true"><path fill-rule="evenodd" d="M0 0h6l6 12L18 0h6l-9 16H9ZM30 0h5v16h-5ZM46 0h17v4H47v8h11v-2h-6V7h11v9H45l-3-3V3ZM71 0h5v16h-5ZM84 0h5v12h13v4H84ZM106 16l9-16h7l9 16h-6l-1.5-3h-10l-1.5 3Zm9-6h7l-3.5-7ZM135 16V0h5l10 10V0h5v16h-5L140 6v10ZM159 0h21v4h-8v12h-5V4h-8Z" transform="scale(.927 1)"/></svg><span class="iv-registration" title="Hull R15 · Viewer R18"><b>Picket</b>Destroyer · R15</span>'
 $('.iv-brand').setAttribute('aria-label','Vigilant, return to orbit')
 write('.iv-failure h2','Unable to display Vigilant')
 const modelFile='Vigilant.glb'+(location.protocol==='file:'?'':'?v='+__R12_REV__)
 $('.iv-failure>div').innerHTML='<button class="iv-retry">Reload viewer</button><a href="guide/index.html">Plans</a><a download="Vigilant.glb" href="'+modelFile+'">Model</a>'
 show('.iv-surface',false);show('.iv-status',true)
 const removeFleet=fleet(root,1,location.protocol==='file:'?'../index.html':'../?v='+__SCOUT_PAGE_REV__)
 // Stay in the current sky when opening the formation from this ship.
 const formation=$('.fleet-formation'),fleetMenu=$('.fleet-menu')
 on(formation,'click',event=>{
   if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return
   event.preventDefault();act('view','escort')
 })
 const locator=$('.iv-scope svg')
 $('.iv-locator figcaption').innerHTML='<b></b><span></span>'
 // The flight strip wraps on phones and folds away at a berth. Measure
 // only on layout changes, never in the instrument update loop.
 const seatLayout=typeof ResizeObserver==='undefined'?null:new ResizeObserver(([entry])=>{
   $('.iv-locator').style.setProperty('--seat-height',Math.ceil(entry.contentRect.height)+'px')
 })
 seatLayout?.observe($('.iv-seating'))
 const rect=([a,b,c,d])=>'<rect x="'+a+'" y="'+b+'" width="'+(c-a)+'" height="'+(d-b)+'"/>'
 const plan=zone=>{
   const layout=spec.levels[zone]||spec
   return '<g data-deck="'+zone+'"><g fill="#a2bdcf">'+layout.walk.map(rect).join('')+'</g><g fill="#506072">'+layout.blocks.map(rect).join('')+'</g><g fill="#ce8b29">'+state.gates.filter(g=>g.rect&&(g.zone||'deck')===zone).map(g=>rect(g.rect)).join('')+'</g>'+spec.ladders.map(([x,z])=>'<circle cx="'+x+'" cy="'+z+'" r=".51" fill="#8ff4ed"/>').join('')+'</g>'
 }
 locator.innerHTML='<g class="escort-chart"><path fill="#273b4c" stroke="#93a6ba" stroke-width=".4" d="'+hullPlan+'"/>'+['deck','service','upper'].map(plan).join('')+'</g><path class="escort-you" d="M0-1.2 .85.9 0 .56 -.85.9Z" fill="#ffc04c" stroke="#080e15" stroke-width=".16"/>'
 const layers=locator.querySelectorAll('[data-deck]'),marker=locator.querySelector('.escort-you')
 let visibleDeck
 function showPlan(zone){
   const deck=spec.levels[zone]?zone:'deck'
   if(visibleDeck===deck)return
   for(const g of layers)g.style.display=g.dataset.deck===deck?'':'none'
   visibleDeck=deck
 }
 const chooser=$('.iv-choose'),previous=$('.iv-prev'),next=$('.iv-next')
 const picker=createPicker({picker:$('#iv-picker'),presets:catalog,chart:$('.escort-chart'),on,
   keys:shortcuts,aliases:searchAliases(catalog),select:view=>{
     const link=roomLink($('#iv-picker input').value)
     const entry=entries.get(link?.split('?room=')[1])
     select(view,entry?.view===view.id?entry:null)
   }
 })
 const {views}=picker
 previous.hidden=next.hidden=views.length<2
 showPlan('deck')
 const registry=createDirectory(root,state,on,act,locator)
 for(const view of views){
   const deck=view.network||view.id==='serviceDeck'?'service':view.id.startsWith('upper')?'upper':view.zone
   view.button.dataset.level=deck||'deck'
 }
 // Keep a fixed scale between rows, including the off-hull picket,
 // formation and withdrawal targets and the halo around each pin.
 $('.iv-preview > svg').setAttribute('viewBox','-14 -31 116 67')
 // The shared door control supplies Deploy and Stow for equipment.
 state.gateIndex.battery.title='defensive mounts'
 const doorState=doorDirectory(state)
 const gates=createGates({panel:$('#iv-doors'),near:$('.iv-near'),canvas,on,read:()=>doorState,action:act})
 const decks=document.createElement('nav')
 decks.className='iv-bar r-decks'
 decks.setAttribute('aria-label','Deck cutaways')
 decks.hidden=true
 for(const id of ['exploded','deckplan','serviceDeck','upperdeck']){
   const b=document.createElement('button')
   b.dataset.view=id
   b.setAttribute('aria-label',byId.get(id).title)
   b.textContent=id==='exploded'?'All decks':byId.get(id).title.replace(' · ',' ').replace(' deck','')
   decks.append(b)
 }
 $('.iv-surface').append(decks)
 const link=(route,title)=>'<a href="guide/index.html#'+route+'">'+title+icon('link')+'</a>'
 const mission=createMission($('#iv-mission'),state,on,act)
 const guide=$('#iv-guide .iv-scroll')
 guide.insertAdjacentHTML('beforebegin','<nav class="r-guide-topics" aria-label="Ship guides"></nav>')
 const briefing=guide.querySelector('a[href$="#briefing"]')
 briefing.className='fleet-briefing'
 briefing.href='guide/index.html#orders'
 briefing.innerHTML='Vigilant briefing'+icon('link')
 guide.querySelector('.iv-intro').append(briefing)
 const tips=guide.querySelector('.iv-tips')
 for(const c of [...guide.children])if(!c.classList.contains('iv-intro')&&!c.classList.contains('iv-quality')&&c!==tips&&!c.classList.contains('iv-credit'))c.remove()
 tips.outerHTML='<nav class="iv-links" aria-label="Ship files"><a href="guide/design.html">Vigilant Design Brief '+icon('link')+'</a><a href="guide/service.html">Service index '+icon('link')+'</a><a href="guide/gallery.html">Ship gallery '+icon('link')+'</a>'+'<a id="r-plan">Plans'+icon('link')+'</a>'+link('charter','Command and charter')+link('guardian','Escort film · 00:20')+'<a href="guide/Vigilant-refit.pdf">A3 guide · PDF '+icon('link')+'</a><a download="Vigilant.glb" href="'+modelFile+'">3D model '+icon('download')+'</a></nav><div class="r-help"><p><kbd>Shift V</kbd> Switch ships &nbsp; <kbd>V</kbd> Views &nbsp; <kbd>/</kbd> Search</p><p>Use Location to change the sky. Views keep it unless the camera needs the apron, a flight path or the docking station. Under the list, Scene names what is drawn for the view and Ship repeats her own readings. Long shot steps back to see her in the place. Follow the patrol for five working stops from Caldera 09 to the docking collar.</p><p>Use [ and ] or swipe the view title to step through the views. Open Views to search by name or choose a group with Page Up and Page Down.</p><p><kbd>K</kbd> Systems opens the local station. Mother supervises the engines, life support and interlocks. Click a control in the ship or use the tabs. For a spacewalk choose EVA and visit the suit rack.</p><p><kbd>J</kbd> Access opens the directory, decks and inspection views. Choose Inspect for a close view or Start at ladder to follow the gold route on the map. Search for Jeffries tubes to see the service routes. The camera crouches as you enter a tube.</p><p><kbd>O</kbd> Doors &nbsp; <kbd>M</kbd> Mission &nbsp; <kbd>I</kbd> Nearby control. Amber corners mark the selected doorway.</p><p>Mission sets formation, pickets, cover groups and battery training. Endurance previews load and reserves. Support opens flight, docking and landing views.</p><p><kbd>B</kbd> Cycle magazine covers &nbsp; <kbd>L</kbd> Lift</p><p><kbd>Q</kbd> Descend ladder &nbsp; <kbd>E</kbd> Ascend</p><p>Drag to look around. Scroll to zoom. Walk to the crew junction or drive lock to change decks. Use the guarded ISO switch to hold a tag at a service panel. Tap its gauge for the readout. Select a bed in cutaway.</p><p><kbd>W A S D</kbd> Walk &nbsp; <kbd>Shift</kbd> Hurry &nbsp; <kbd>G</kbd> Fly</p><p><kbd>P</kbd> Pilot &nbsp; <kbd>C</kbd> Console and armrests &nbsp; <kbd>X</kbd> Sit or stand &nbsp; <kbd>Y</kbd> Chase</p><p>Turn a knob by clicking its left or right half. In Controls you can also drag left or right.</p><p>At Command use <kbd>T</kbd> to see the left armrest, <kbd>,</kbd> and <kbd>.</kbd> to lower and raise thrust, <kbd>0</kbd> to coast and <kbd>Shift T</kbd> to stop or start the engines.</p><p>With the conn use W/S for pitch, A/D to turn and Q/E to bank. At Relief confirm 07 and 08, then use Take Conn. In free flight use E/Q to rise or descend.</p><p><kbd>R</kbd> Reset &nbsp; <kbd>F</kbd> Full screen &nbsp; <kbd>H</kbd> Hide controls</p></div>'
 const overview=createOverview(root,on,toggle)
 const weapons=createWeaponPanel(root,on,toggle)
 const ship=createShipPanel(root,state,on,act,toggle,notify)
 const manuals=createManuals(root,on,act)
 const hardware=mountBridge(root,state,on,act,notify)
 const patrol=createPatrol(root,state,on,act)
 const visit=(type,value)=>{close();canvas.focus({preventScroll:true});act(type,value)}
 const locations=createLocations({panel:$('#iv-locations'),trigger:$('.iv-location'),on,
   select:id=>visit('env',id),longShot:()=>visit('longShot'),patrol:stop=>visit('patrol',stop)})
 const more=$('.iv-location-stills')
 more.href='guide/index.html#procedure';more.innerHTML='Read service procedures '+icon('link')
 const cut=$('#iv-cut'),level=$('.iv-level select'),tank=$('#iv-tank'),planLink=$('#r-plan')
 const axes=all('.iv-axis output'),attitude=$('.iv-attitude i')
 const toolButtons=all('[data-tool]:not([data-tool=gate])')
 const tools=Object.fromEntries(toolButtons.map(b=>[b.dataset.tool,b]))
 const modes=all('[data-mode]'),sections=all('[data-in]'),quality=all('[data-quality]')
 const speakers=all('.iv-sound'),volume=$('#iv-volume')
 cut.min=-5;cut.max=9.3
 for(const v of presets.filter(v=>v.mode==='cutaway'))level.add(new Option(v.title,v.id))
 tank.add(new Option('All tanks',''))
 const names=new Set(Object.values(spec.groups).map(g=>g.tank).filter(Boolean))
 for(const t of [...names].sort())tank.add(new Option(t,t))
 $('.iv-flight').insertAdjacentHTML('afterend','<div class="iv-bar r-handover" hidden><button type="button"></button></div>')
 on($('.r-handover button'),'click',()=>toggle('iv-mission'))
 const chairs=$('.iv-stations')
 chairs.replaceChildren(...spec.seats.map(s=>new Option(s.id.startsWith('battle')?'Relief bridge · '+s.title:s.title,s.id)))
 let panel,trigger,active,map=true,toastTimer
 const toast=document.createElement('output')
 toast.className='r-toast iv-bar';toast.hidden=true;$('.iv-surface').append(toast)
 function notify(message){toast.textContent=message;toast.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.hidden=true,3300)}
 function close(focus=false){
   if(!panel)return
   // Move keyboard focus before the hidden search field can consume
   // the next shortcut, including when a room resolves to the same view.
   if(panel.id==='iv-picker'&&panel.contains(document.activeElement))focus=true
   panel.hidden=true;trigger?.setAttribute('aria-expanded','false')
   if(focus){
     const parent=trigger?.closest('.iv-panel')
     const target=parent?$('[aria-controls="'+parent.id+'"]'):trigger
     const visible=target?.closest('[hidden]')?$('.iv-help'):target
     visible?.focus({preventScroll:true})
   }
   panel=null;picker.reset();gates.reset()
 }
 function toggle(id,search=false,opener){
   if(panel?.id===id)return search?picker.open(active,true):close(true)
   close();release();document.exitPointerLock?.()
   panel=$('#'+id);trigger=opener||$('button[aria-controls="'+id+'"]')
   trigger.setAttribute('aria-expanded','true');panel.hidden=false
   if(id==='iv-picker')picker.open(active,search)
   else if(id==='iv-locations'){locations.update(state);locations.open()}
   else if(id==='iv-doors')gates.open()
   else if(id==='r-directory')registry.open()
   else if(id==='r-overview')overview.open()
   else if(id==='r-scs'){toast.hidden=true;ship.open()}
   else if(id==='r-weapons')weapons.open()
   else if(id==='iv-mission'){toast.hidden=true;mission.open()}
   else {panel.querySelector('.iv-scroll').scrollTop=0;(panel.querySelector('[aria-current=true]')||panel.querySelector('.iv-close')).focus({preventScroll:true})}
 }
 function select(view,entry){
   if(!view)return
   close()
   canvas.focus({preventScroll:true})
   if(entry)act('inspect',entry)
   else act('view',view.id)
 }
 const neighbour=n=>views[(active.index+n+views.length)%views.length]
 const step=n=>{if(active)select(neighbour(n))}
 const release=attachStick($('.iv-stick'),on,p=>act('stick',p))
 const swipe=attachViewSwipe(chooser,on,()=>toggle('iv-picker'),step)
 const click=(q,fn)=>on($(q),'click',fn)
 for(const b of all('.iv-top button[aria-controls]'))on(b,'click',()=>toggle(b.getAttribute('aria-controls')))
 for(const b of toolButtons)on(b,'click',()=>act(b.dataset.tool))
 for(const b of all('.iv-close'))on(b,'click',()=>close(true))
 for(const b of all('[data-view]'))on(b,'click',()=>act(b.closest('#r-operations, #r-weapons, #r-overview')?'missionView':'view',b.dataset.view))
 const visits={orbit:'orbit',cutaway:'deckplan',walk:'command'}
 const landing={upperdeck:'companion',upperForward:'companion',robotPlan:'droneline',machinePlan:'fabrication',offwatch:'mess',serviceDeck:'serviceFore',exploded:'drivewatch'}
 const deck=()=>state.view.network?'service':state.mode==='cutaway'?byId.get(landing[state.id])?.zone:state.zone
 for(const b of modes)on(b,'click',()=>{
   const mode=b.dataset.mode
   if(mode==='walk'&&state.seat){
     close();act('sit');canvas.focus({preventScroll:true});return
   }
   if(mode===state.mode)return toggle('iv-picker')
   // Like Intrepid, return to the last view of each kind. Deck transfers
   // and the landing lift provide a more specific destination when known.
   let id=visits[mode]
   if(viewLocation(byId.get(id),state.environment)!==state.environment)id=mode==='walk'?'command':'orbit'
   if(mode==='walk')id=landing[state.id]||(state.view.network?'serviceFore':state.landed?'ride':id)
   if(mode==='cutaway')id=({upper:'upperdeck',service:'serviceDeck'})[deck()]||id
   select(byId.get(id))
 })
 for(const b of quality)on(b,'click',()=>act('quality',b.dataset.quality))
 for(const b of speakers)on(b,'click',()=>act('sound',!state.sound))
 for(const b of all('[data-steer]')){
    on(b,'pointerdown',e=>{b.setPointerCapture(e.pointerId);act('steer',[b.dataset.steer,true])})
    on(b,'lostpointercapture',()=>act('steer',[b.dataset.steer,false]))
 }
 on(volume,'input',e=>act('volume',Number(e.target.value)/100))
 on(chairs,'change',()=>act('seat',chairs.value))
 on(tank,'change',()=>act('tank',tank.value))
 on(cut,'input',()=>act('cut',Number(cut.value)))
 on(level,'change',()=>act('view',level.value))
 write('[data-climb=down] span','Descend');write('[data-climb=up] span','Ascend')
 show('[data-ladder-gate]',false)
 click('[data-climb=down]',()=>act('climb','down'));click('[data-climb=up]',()=>act('climb','up'))
 click('.iv-pilot',()=>act('pilot'));click('.iv-sit',()=>act('sit'))
 click('.iv-prev',()=>step(-1));click('.iv-next',()=>step(1))
 click('.iv-choose-sky',()=>toggle('iv-locations'))
 click('.iv-brand',()=>act('view','orbit'))
 click('.iv-retry',()=>location.reload());click('.iv-full',()=>act('full'))
 function dismiss(e){if(!manuals.open&&panel&&!panel.contains(e.target)&&!trigger.contains(e.target))close()}
 on(document,'pointerdown',dismiss)
 on(document,'focusin',e=>{if(panel?.id==='iv-picker')dismiss(e)})
 on(document,'keydown',e=>{
   if(manuals.open||e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return
   if(e.key==='Escape'){if(panel)close(true);else act('escape');return}
   if(e.target.closest?.('input,textarea,select,[contenteditable]')||e.repeat||$('.iv-surface').hidden)return
   if(e.key==='/'||e.key?.toLowerCase()==='v'||e.code==='KeyV'){
     if($('.iv').hidden||document.pointerLockElement===canvas)return
     e.preventDefault();toggle('iv-picker',e.key==='/');return
   }
   if(e.code==='KeyK'){e.preventDefault();ship.systems();return}
   if(e.code==='KeyJ'){e.preventDefault();toggle('r-directory');return}
   if(e.key==='?'){toggle('iv-guide');return}
   if(['KeyO','KeyM'].includes(e.code)){toggle(e.code==='KeyO'?'iv-doors':'iv-mission');return}
   if(panel&&panel.id!=='iv-picker')return
   if(e.key==='['||e.key===']'){e.preventDefault();return step(e.key==='['?-1:1)}
   if(shortcuts[Number(e.key)-1]){e.preventDefault();return select(byId.get(shortcuts[Number(e.key)-1]))}
   if(panel)return
   if(state.seat?.id==='captain'&&!state.chase){
     const control=thrustKey(e)
     if(control){e.preventDefault();return act('hardware',{control,dir:1})}
     if(!e.shiftKey&&e.code==='KeyT'){
       e.preventDefault();return act('controls',state.controls==='thrust'?'':'thrust')
     }
   }
   const key={KeyC:'console',KeyL:'lift',KeyB:'doors',KeyI:'local',KeyG:'ghost',KeyF:'full',KeyH:'hide',KeyN:'sound',KeyP:'pilot',KeyX:'sit',KeyY:'chase',KeyR:'reset'}[e.code]
   if(key)act(key)
 })
 function progress(n){$('.iv-track').setAttribute('aria-valuenow',n);$('.iv-track span').style.transform='scaleX('+(n/100)+')';write('.iv-percent',n+'%')}
 function fail(e){show('.iv-surface',false);show('.iv-status',true);show('.iv-loading',false);show('.iv-failure',true);write('.iv-failure p',e.message)}
 let soundEnabled
 function sound(){
   if(soundEnabled!==!!state.sound){
     soundEnabled=!!state.sound
     for(const b of speakers){pressed(b,soundEnabled);b.innerHTML=icon(soundEnabled?'sound':'silent');b.title=(soundEnabled?'Mute':'Enable')+' ship ambience (N)'}
   }
   volume.value=Math.round(state.volume*100);write('output[for=iv-volume]',state.sound?volume.value+'%':'Off')
 }
 function current(keepPanel=false){
   if(!keepPanel)close()
   release();swipe()
   toast.hidden=true
   decks.hidden=state.mode!=='cutaway'
   for(const b of decks.children)pressed(b,b.dataset.view===state.id)
   active?.button.removeAttribute('aria-current')
   // A direct service or room link keeps its true subject and controls.
   // The picker and both arrows use its position in the public sequence.
   // A long shot borrows the place of its nearest public neighbour.
   const scenic=!!state.view.scenic
   active=picker.byId.get(indexed(scenic?state.view.anchor:state.id))
   active.button.setAttribute('aria-current','true')
   if(!state.seat&&!state.start&&!state.outside&&state.id===active.id)visits[state.mode]=state.id
   overview.current(state.view)
   weapons.current(state.view)
   if(registry.locate())map=true
   const title=state.start?.entry.title||state.view.title
   write('.iv-category>b',scenic?state.view.group:state.id===active.id?active.group:'Related view')
   write('.iv-category>span',scenic?twoDigits(places.findIndex(p=>p.id===state.view.env)+1)+' / '+places.length:
     twoDigits(active.index+1)+' / '+twoDigits(views.length))
   write('.iv-title',title)
   chooser.setAttribute('aria-label','Choose view, '+title)
   previous.dataset.hint=neighbour(-1).title
   next.dataset.hint=neighbour(1).title
   previous.setAttribute('aria-label','Previous view, '+previous.dataset.hint)
   next.setAttribute('aria-label','Next view, '+next.dataset.hint)
   write('#iv-guide .iv-intro h3',title);write('#iv-guide .iv-intro p',state.start?.entry.purpose||state.view.text)
   for(const b of modes)pressed(b,b.dataset.mode===state.mode&&!state.seat)
   pressed($('.iv-pilot'),state.seat)
   for(const b of sections){
     const hidden=!b.dataset.in.split(' ').includes(state.mode)
     if(b.hidden!==hidden)b.hidden=hidden
   }
   $('.iv').classList.toggle('iv-landed',state.landed)
   locations.update(state)
   formation.href='#escort?env='+state.environment
   show('.iv-tank',['tankage','fuelCrown','water','liner','narrowBeds','cradle'].includes(state.id))
   show('[data-covers]',state.mode!=='walk'&&!state.view.only&&$('.iv-tank').hidden&&!state.view.formation&&!(state.missionStowed??state.gateIndex.forward.blocked))
   show('[data-lift]',state.landed&&state.mode==='orbit')
   show('[data-tool=lock]',!!canvas.requestPointerLock);show('[data-tool=chase]',state.seat&&!moored(state.environment));show('[data-tool=ghost]',!state.seat)
   show('.iv-locator',map&&state.mode==='walk'&&!state.chase)
   show('.iv-choose-sky',state.seat&&moored(state.environment))
   write('.iv-choose-sky',state.environment==='dock'?'Docked · Choose flight':'Landed · Choose flight')
   $('.iv-surface').classList.toggle('r-relief',!!state.seat?.id.startsWith('battle')&&!state.chase)
   chairs.hidden=!state.seat;chairs.value=state.seat?.id||'captain'
   write('.iv-sit b',state.seat?'Stand':'Sit')
   show('.iv-full',document.fullscreenEnabled)
   $('.iv-full').setAttribute('aria-label','Full screen');$('.iv-full').title='Full screen (F)'
   for(const b of quality)pressed(b,state.high===(b.dataset.quality==='high'))
   hardware.show();sound();update()
 }
 function update(){
   registry.update()
   ship.update();hardware.update()
   patrol.update()
   if(panel?.id==='iv-locations')locations.tick(state)
   if(state.eva&&state.view){
     const lock=state.eva.locked
     const title=state.eva.exterior?'EVA · Below the keel':state.start?.entry.title||state.view.title
     if(fixed('.iv-title').textContent!==title){
       write('.iv-title',title);chooser.setAttribute('aria-label','Choose view, '+title)
     }
     if(state.mode==='walk'){
       show('[data-tool=ghost]',!lock&&!state.seat)
       show('[data-tool=map]',!lock)
     }
   }
   const commandLocked=state.seat&&!flightAuthority(state)
   show('.iv-flight',state.seat&&!commandLocked&&!moored(state.environment)&&state.os?.drive.run!==false)
   show('.r-handover',commandLocked)
   if(commandLocked)write('.r-handover button','Conn · '+conn(state)+'  /  Handover')
   gates.update(doorState)
   mission.update()
   show('.iv-ladder',state.atLadder)
   if(state.atLadder){
     const riding=state.climbing&&!state.climbing.detached
     const up=riding&&state.climbing.to===(state.zone==='deck'?'service':'upper')
     show('[data-climb=up]',riding||(state.rungs?state.zone!=='upper':state.inTube&&state.down))
     show('[data-climb=down]',riding||(state.rungs?state.zone!=='deck':!state.down))
     const toggle=riding&&state.climbing.paused?'Resume':'Hold'
     write('[data-climb=up] span',riding?up?toggle:'Reverse':'Ascend')
     write('[data-climb=down] span',riding?up?'Reverse':toggle:'Descend')
     write('.iv-ladder-name',state.rungs?deckTitles[state.zone].replace(' deck',''):state.descent===1?'Station bulkhead':'Docking tube')
   }
   if(state.message){notify(state.message);state.message=''}
   pressed(tools.spin,state.spin);pressed(tools.lift,state.gateIndex.lift.open)
   pressed(tools.doors,coversSelected(state));pressed(tools.map,map)
   pressed(tools.ghost,state.ghost);pressed(tools.chase,state.chase)
   if(state.mode==='cutaway'){
     const axis=state.view.axis
     attribute(cut,'min',state.id==='exploded'||axis==='s'?'0':axis==='x'?'-22':'-5')
     attribute(cut,'max',state.id==='exploded'?'2.5':axis==='s'?'96':axis==='x'?'22':'9.3')
     attribute(cut,'step','0.01')
     attribute(cut,'aria-label',state.id==='exploded'?'Height above each deck':axis==='s'?'Station from bow':axis==='x'?'Offset from centreline':'Height through hull')
     if(cut.value!==String(state.section))cut.value=state.section
     write('output[for=iv-cut]',(axis==='s'?'S ':axis==='x'?'X ':'')+state.section.toFixed(2)+' m')
     const selected=state.section===state.view.section?state.id:''
     if(level.value!==selected)level.value=selected
     if(tank.value!==state.tank)tank.value=state.tank
   }
   const sheet=deck()
   attribute(planLink,'href','guide/index.html#plans'+(sheet==='upper'?'?sheet=upper':sheet==='service'?'?sheet=service':state.tank?'?tank='+state.tank:state.landed||state.environment==='dock'?'?sheet=access':''))
   show('.iv-seating',state.seat||state.atWatch)
   if(state.seat){
     const {pitch,heading,bank}=state.instruments
     setText(axes[0],pitch+'°');setText(axes[1],heading+'°');setText(axes[2],bank+'°')
     const transform='translateY('+(pitch*.24)+'px) rotate('+(-bank)+'deg)'
     if(attitude.style.transform!==transform)attitude.style.transform=transform
   }
   if(!fixed('.iv-locator').hidden){
     const [x,,z]=state.position
     showPlan(state.zone)
     attribute(locator,'viewBox',(x-12)+' '+(z-12)+' 24 24')
     attribute(marker,'transform','translate('+x+' '+z+') rotate('+state.heading+')')
     const goal=state.start?.entry.point
     const arrived=goal&&Math.hypot(x-goal[0],z-goal[1])<.55
     const deck=deckName[state.zone]
     write('.iv-locator figcaption b',walkingLocation(state))
     write('.iv-locator figcaption span',arrived?'At stop':deck&&!state.inTube&&!state.ghost?deck+' · S '+z.toFixed(1):'')
   }
 }
 on(document,'pointerlockchange',()=>$('.iv-surface').classList.toggle('iv-captured',document.pointerLockElement===canvas))
 on(document,'fullscreenchange',()=>$('.iv-full').innerHTML=icon(document.fullscreenElement?'exit':'expand'))
 function missionWidth(){
   return ['iv-mission','r-weapons','r-overview','r-scs'].includes(panel?.id)&&state.mode==='orbit'&&canvas.clientWidth>=940?panel.offsetWidth:0
 }
 return {report:hardware.report,systems:ship.systems,instrument:ship.instrument,feedback:ship.feedback,menu:id=>toggle(id),
   progress,fail,current,update,close,sound,notify,missionWidth,
   showingOverview:()=>panel?.id==='r-overview',
   openOverview:()=>toggle('r-overview',false,$('.r-overview-shortcut button')),
   ready(){
     show('.iv-status',false);show('.iv-surface',true)
     // A shared link can open a panel while the loading screen still hides it.
     panel?.querySelector('.iv-close')?.focus({preventScroll:true})
   },
   map(){map=!map;current()},hide(h){state.hudHidden=$('.iv').hidden=h??!$('.iv').hidden},busy:()=>manuals.open||!!panel||fleetMenu.open,dispose(){seatLayout?.disconnect();patrol.dispose();removeFleet();release();swipe();clearTimeout(toastTimer)}}
}
