import {speedText,altitudeText} from './trajectory.js'
import {socketByPlant,couplings,seals,sealed} from './plant.js'
import {treating,holdTrial} from './water.js'
import {reliefRows} from './relief.js'
import {crewControls,crewRoom,stationText} from './crew-panel.js'
import {d8Status,signalReport} from './crew.js'
import {conn,flightLock,station,relief} from './command-watch.js'
import {crewHazard} from './safe-passage.js'
import {icon} from '../interface/markup.js'
import {beds,plants,circuits,jobs} from './scs.js'
import {throttle} from './bridge.js'
import {fixtures} from './fixtures.js'
import spec from './ship.json' with {type:'json'}
import {roomLayout} from './routes.js'
import {entries} from './inspection.js'
import {atPanel,classification,status as circuitStatus,testName} from './service-state.js'
import {inAtmosphere} from '../environments.js'
import './scs.css'

const tabs={drive:'Drive',power:'Plant',water:'Crew',eva:'EVA',service:'Service'}
const {zoneAt}=roomLayout(spec)
const rooms=new Map(fixtures.map(f=>[f.view,f.room]))
const heading=(title,legend='')=>'<h3>'+title+'<small>'+legend+'</small></h3>'
const action=(id,text)=>'<button data-scs="'+id+'">'+text+'</button>'
const go=(view,label)=>action('go:'+view,label+' ↗')
const row=(...buttons)=>'<div class="scs-line">'+buttons.join('')+'</div>'
const percent=n=>Math.round(n)+'%'
function instrumentAction(screen){
 const key=screen.replace('panel/','').replace(/\s+/g,' ')
 if(Object.hasOwn(jobs,key))return 'job:'+key
 if(/^0[123] /.test(key))return 'd8:'+key.slice(3).toLowerCase()
 if(/^(FP|FS|AP|AS|HP|HS|systems|FEED )/.test(key))return 'panel:power'
 if(/^(DC |BRIDGE DC|LOOP P|D[23] PLAN)/.test(key))return 'panel:service'
 if(/^(captain|operations|COMMAND NET|sensor|SIGNALS|OPTICAL|WATCH)/.test(key))return 'menu:iv-mission'
 return 'panel:drive'
}
function local(s){
 const [x,,z]=s.position
 const room=s.mode==='walk'&&!s.ghost?zoneAt(s.zone,x,z):null
 const id=rooms.has(s.id)?s.id:fixtures.find(f=>f.room===room)?.view
 if(s.eva.locked||s.atRack&&s.eva.suit||s.atLock||room==='01-P10'||room==='01-C07')return 'eva'
 if(s.view.access||s.view.panelId||s.outside||s.view.open?.some(k=>s.gateIndex[k]?.kind==='ground'))return 'service'
 if(id||crewRoom(s.id)||['airPlant','reclaim','medical','trauma','mess','exercise','library','printer','droneTest','lathe','chassis','droneline','fabrication'].includes(s.id))return 'water'
 if(s.seat?.id==='systems'||['galleryP','galleryS','control','serviceRun','aftPlant','sightGlass','b1Port','b1Starboard','seal','seatSystems'].includes(s.id))return 'power'
 return 'drive'
}

export function createShipPanel(root,s,on,act,toggle,notify){
 const find=q=>root.querySelector(q)
 find('.iv-tools').insertAdjacentHTML('afterbegin',`
   <button type="button" class="scs-toggle" aria-controls="r-scs" aria-expanded="false" title="Ship systems (K)" aria-keyshortcuts="K">
    <svg class="iv-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12h5l3-8 4 16 3-8h5"/></svg>Systems
   </button>`)
 find('.iv-surface').insertAdjacentHTML('beforeend',`
   <div class="iv-bar scs-flight" hidden><span></span><button data-scs="return">Return to lock</button></div>
   <section class="iv-panel" id="r-scs" aria-label="Shipboard Control System" hidden>
     <div class="iv-panel-head"><h2>Shipboard Control System</h2>
     <button class="iv-close" aria-label="Close ship systems">${icon('close')}</button></div>
     <nav aria-label="System groups">${Object.entries(tabs).map(([k,text])=>'<button data-scs-tab="'+k+'">'+text+'</button>').join('')}</nav>
     <div class="scs-watch"><b>Mother</b><span role="status"></span>${action('ack','Ack')}</div>
     <div class="iv-scroll" tabindex="0"></div>
   </section>`)
 const trigger=find('.scs-toggle'),panel=find('#r-scs'),body=panel.querySelector('.iv-scroll')
 const watch=find('.scs-watch'),status=watch.querySelector('span'),ack=watch.querySelector('button')
 const flight=find('.scs-flight'),message=flight.querySelector('span'),back=flight.querySelector('button')
 const pages=[...panel.querySelectorAll('[data-scs-tab]')]
 const write=(el,t)=>{if(el.textContent!==t)el.textContent=t}
 let tab,serviceId,nextService,roomId,bindings=[],previous='',nextPage,lastTrip=''
 const controls=new Map()
 function live(read){
   const i=bindings.push({read})-1
   return '<span data-live="'+i+'"></span>'
 }
 function gauges(values){
   return '<dl>'+values.map(([k,fn])=>'<div><dt>'+k+'</dt><dd>'+live(fn)+'</dd></div>').join('')+'</dl>'
 }
 function toggleButton(id,label,read){
   controls.set(id,read)
   return action(id,label)
 }
 function trackPage(t){
   if(!t||!t.body&&!t.free)return ''
   const space=t.orbital||t.env==='deep'||t.env==='belt'
   return heading('Flight',live(()=>t.slow?'1/100 time':t.warning||'Live'))+
     gauges([['Speed',()=>speedText(t.speed)],[t.env==='rocky'?'Clearance':'Altitude',()=>altitudeText(t.altitude)],
       ['Hull',()=>t.hull+'%'],...(t.body?[
         ['Radial',()=>speedText(t.radial)],['Circular¹',()=>speedText(t.circular)],
         ['Period¹',()=>(t.period/60).toFixed(1)+' min']]:[])])+
     (t.body?'<p>¹ Circular orbit at this altitude, for comparison. Negative radial speed means descent.</p>':'')+
     (t.impact?'<p>'+live(()=>t.impact.zone+' hit · '+t.impact.target+' at '+speedText(t.impact.speed)+' · '+t.hull+'% drive ceiling')+'</p>':'')+
     (t.free?'<details class="scs-drill"><summary>Flight trials <small>Initial conditions</small></summary>'+
       '<p>Coast first. These controls set the starting track without spending fuel. Damage and stores persist.</p>'+
       (space?row(action('trial:quarter','0.25c · along bow'),toggleButton('trial:slow','1/100 time',()=>t.slow))+
        '<p>Set 1/100 time before a fast pass to slow the entire watch. Steer from Helm before setting speed.</p>':'')+
       (t.orbital?row(action('trial:reset','Low orbit'),action('trial:high','High orbit'),action('trial:inbound','Impact run')):
         row(action('trial:reset','Reset track'),t.env==='belt'?action('trial:survey','Intercept rock 351'):''))+
       (t.orbital?'<p>Impact run sets a direct descent lasting about eight seconds. A fatal strike ends the watch.</p>':'')+
       '</details>':'')
 }
 function drivePage(o,e){
   const d=o.drive
   const glass=station(s)==='battleHelm'?['navigation','RELIEF HELM']:station(s)==='battleDefence'?['sensor']:[]
   const keys=glass.flatMap(p=>reliefRows[p]).map(([id,label])=>action('relief:'+id,label))
   return (keys.length?heading('Relief controls',live(()=>conn(s)))+
     row(...keys.slice(0,5))+(keys.length>5?row(...keys.slice(5,9))+row(...keys.slice(9,11))+row(...keys.slice(11)):''):'')+
    heading('Main engines',live(()=>!d.run?'Offline':d.thrust?'Under thrust':'Standby'))+
    gauges([['Thrust',()=>d.thrust.toFixed(2)+' MN'],['Acceleration',()=>d.g.toFixed(2)+' g'],['Mass flow',()=>d.flow.toFixed(2)+' kg/s'],
      ['Propellant',()=>o.propellant.toFixed(2)+' t'],['Burn Δv',()=>d.deltaV.toFixed(1)+' m/s'],['Input',()=>d.power+' GW']])+
    row(action('engine',live(()=>d.run?'Shut down engines':'Start engines')),go('drivewatch','Drive lock'))+
    heading('Governor',live(()=>'Conn · '+conn(s)))+
    '<p>'+live(()=>flightLock(s,station(s))||(s.watch.command?'Command has priority. Coast returns thrust to Helm.':relief(s)?'Park has thrust and steering.':'Command can take thrust priority. Coast or STOP is always available.'))+'</p>'+
    row(...throttle.map(n=>toggleButton('thrust:'+n,n?n+' g':'Coast',()=>d.setting===n)))+
    (crewHazard(s)?heading('Crew warning',live(()=>s.watch.clearance?'Emergency override':'Burn held'))+
      '<p>'+live(()=>crewHazard(s)+' · '+(s.watch.clearance?(d.setting?'Override in use. Coast to cancel.':'Select thrust within 15 s.'):
      s.watch.challenge?'Injury risk. Confirm emergency override within 15 s.':'Wait for everyone to clear. Override only in an emergency.'))+'</p>'+
      row(s.watch.clearance||s.watch.challenge?'':action('watch:override','Emergency override'),action('watch:cancel','Cancel & coast'),
        s.watch.challenge?action('watch:confirm','Confirm override'):''):'')+
    '<p>'+live(()=>e.locked?'EVA in progress. Keep the ship coasting.':
     !d.run?'The main drive and helm are offline. Essential services remain powered.':
     s.environment==='warp'?'Warp field engaged. Drop out of warp to use the torches.':
     s.landed||s.environment==='dock'?'Thrust inhibited at berth. Select a flight location.':
     d.g+.001<d.setting&&s.track?.hull<100?'Thrust limited. Check hull, feeds and power.':
     d.g+.001<d.setting?'Thrust limited by available feed or power.':'Coast ends the burn and keeps the helm available.')+'</p>'+
    trackPage(s.track)+
    heading('Bridge',live(()=>s.environment.toUpperCase()))+
    gauges([['Heading',()=>s.instruments.heading+'°'],['Pitch',()=>s.instruments.pitch+'°'],['Bank',()=>s.instruments.bank+'°']])+
    row(go('seatPilot','Helm'),go('engineering','Engineering'),go('stern','Torches'))+
    row(go('seatBattleHelm','07 · Relief helm'),go('seatBattleDefence','08 · Defence'))+
    row(action('menu:iv-doors','Doors & actuators'),action('menu:iv-mission','Mission'))
 }
 function plantPage(o){
   return heading('Power distribution',live(()=>o.power+' / '+o.capacity+' GW'))+
    gauges([['Drive',()=>o.drive.power+' GW'],['Defence',()=>o.defence+' GW'],['Services / field',()=>o.power-o.drive.power-o.defence+' GW'],
      ['Heat store',()=>percent(o.heat)],['Cooling',()=>Math.round(o.surplus)+' MW'],['Diamond',()=>o.rods.toFixed(3)+' kg']])+
    heading('Converters','450 GW each')+
    row(...plants.map(id=>toggleButton('plant:'+id,id,()=>o.plants[id])))+
    row(...['P','S'].map(id=>toggleButton('loop:'+id,id==='P'?'Port cooling':'Starboard cooling',()=>o.loops[id])))+
    heading('Bed feeds',live(()=>o.beds+' / 14 supplying'))+
    gauges([['Aboard',()=>o.propellant.toFixed(2)+' t'],['Connected',()=>o.connected.toFixed(2)+' t'],['Isolated',()=>(o.propellant-o.connected).toFixed(2)+' t']])+
    '<p>Lit valves admit water and carbon together. A shut bed still counts towards inertia.</p>'+
    beds.filter(id=>id.endsWith('P')).map(p=>row(...[p,p.slice(0,-1)+'S'].map(id=>
      toggleButton('feed:'+id,'Bed '+id+' '+live(()=>o.stock[id].toFixed(2)+' t'),()=>o.feeds[id])))).join('')+
    heading('Reserve overrides','20% floors')+
    row(...['propellant','diamond'].map(k=>toggleButton('reserve:'+k,live(()=>
      (o.override[k]?'Protect ':'Release ')+(k==='propellant'?'240 t fuel':'3.536 kg diamond')),()=>o.override[k])))+
    '<p>At either limit, acknowledge the trip and explicitly release that reserve before ordering thrust again. Essential loads still draw diamond. Top up or reload to reset the corresponding override.</p>'+
    row(go('galleryP','Port feeds'),go('galleryS','Starboard'),go('control','Cooling'))+
    row(go('engineering','Engineering'),action('panel:drive','Engine controls'))
 }
 function crewPage(o){
   const screen=s.gateIndex.medicalScreen
   const atMedical=['01-S05','01-S07'].includes(roomId)||['medical','trauma'].includes(s.id)
   const medical=heading('Casualty transfer',live(()=>o.jobs.MEDICAL?'Scan running · hold':'Scanner idle'))+
     row(toggleButton('gate:medicalScreen',live(()=>screen.progress===1?'Screen drawn':screen.progress===0?'Draw screen':'Screen · '+percent(100*screen.progress)),()=>screen.open),
         go('medical','Medical'),go('trauma','Hold'))+
     '<p>Use the chair through the port passage. Keep the rigid litter at the attended hold. Stop the scan before bringing a patient alongside.</p>'
   const parts=fixtures.filter(f=>f.room===roomId)
   const rows=parts.map(({id,label,kind})=>{
     const remaining=()=>o.fixtures[id]
     const t=live(()=>remaining()?(o.paused[id]?'Hold · ':'')+Math.ceil(remaining())+' s':kind==='toilet'?'Flush':kind==='oven'?'Heat 30 s':kind==='tea'?'Pour':'Start')
     const main=toggleButton(id,label+' '+t,()=>!!remaining())
     if(kind==='tap')return row(main,...['cold','mix','warm'].map(k=>toggleButton(id+':'+k,k,()=>o.mix[id]===k)))
     if(kind==='oven')return row(main,action(id+':hold',live(()=>o.paused[id]?'Resume':'Hold')),action(id+':stop','Stop'))
     if(kind==='tea')return row(main,...[150,250].map(n=>toggleButton('tea:'+n,n+' ml',()=>o.teaMl===n)))
     if(kind==='toilet')return row(main,action(id+':rinse','Rinse'))
     return row(main)
   }).join('')
   return (atMedical?medical:'')+(rows?heading(entries.get(roomId).title,roomId)+rows:'')+
     heading('Life support',live(()=>treating(o)?'94% return':o.recovery?'Sample hold':'Recovery off'))+
     gauges([['Potable · 600 L',()=>o.water.toFixed(2)+' L'],['Grey · 150 L',()=>o.waste.toFixed(2)+' L'],['Air reserve',()=>percent(o.airReserve)]])+
     row(...[['supply','Water'],['recovery','Reclaim'],['air','Return air']].map(([id,label])=>toggleButton(id,label,()=>o[id])))+
     row(...['P','S'].map(k=>toggleButton('branch:'+k,k==='P'?'Port branch':'Starboard',()=>o.branches[k])),
       toggleButton('sample',live(()=>o.sample?'Sample clear':'Release sample'),()=>o.sample))+
     '<p>Port also feeds the galley and D3. Close the sample valve to hold grey water. Open it after the simulated quality check to return treated water to the tanks.</p>'+
     row(action('cassette','Exchange toilet cassette · '+live(()=>o.cassette.toFixed(2)+' / 30 L')))+
     heading('Water since service','Litres')+
     gauges([['Drawn',()=>o.drawn.toFixed(2)],['Returned',()=>o.returned.toFixed(2)],['Poured',()=>o.consumed.toFixed(2)],
       ['Rejects',()=>o.reject.toFixed(2)],['Bagged',()=>o.bagged.toFixed(2)],['Grey input',()=>(o.waste+o.returned+o.reject).toFixed(2)]])+
     heading('48 h outage plan',live(()=>s.order.crew+' crew + 1 survivor'))+
     '<p>Projection from current tanks at 6 L each per day. No recovery or cassette change. '+live(()=>{
       const t=holdTrial(o,s.order.crew+1)
       return t.reason?'Hold refused · '+t.reason:'After 48 h · '+t.water.toFixed(1)+' L potable, '+t.waste.toFixed(1)+' L grey and '+t.cassette.toFixed(1)+' L in the cassette.'
     })+'</p>'+
     heading('A3 filter travel test','440 mm')+
     row(...['P','S'].map(k=>toggleButton('filter:'+k,live(()=>(o.withdraw[k]?'Seat ':'Draw ')+
       (k==='P'?'air':'water')+' · '+Math.round(o.pull[k]*440)+' mm'),()=>o.withdraw[k])))+
     '<p>Stop Return air or Reclaim before drawing its filter. Seat it before restart. Mother reseats the air element at 81% reserve.</p>'+
     row(go('airPlant','Air filters'),go('reclaim','Water filters'))+
     heading('Crew spaces','Select a station')+
     row(go('wash','Port head'),go('washS','Starboard'),go('reliefBerths','Upper head'))+
     row(go('galley','Galley'),go('pantry','Mess'))+
     (atMedical?'':medical)+
     crewControls(s,jobs,{heading,action,go,row,live,toggleButton,gauges})
 }
 function evaPage(o,e){
   const g=s.gateIndex
   const position=id=>()=>{const a=g[id];return a.pending?'Waiting':!a.progress&&!a.open?'Sealed':a.progress===1&&a.open?'Open':percent(100*a.progress)}
   let step=''
   if(!e.locked){
     const assigned=!e.suit||e.suit<=6&&s.zone==='deck'||e.suit>6&&s.zone==='upper'&&(s.position[0]<0)===(e.suit<=8)
     step=row(s.atRack&&assigned?action('suit',e.suit?'Stow suit':'Put on suit'):go(e.suit>8?'raft':e.suit>6?'reliefBerths':'suits','Suit rack'),s.atLock?'':go('transferLock','Go to airlock'))
     if(s.landed||s.environment==='dock'||s.environment==='warp'||inAtmosphere(s))step+=row(action('orbitEva','Use airlock in Earth orbit'))
     if(o.drive.setting)step+=row(action('thrust:0','Coast'))
     if(g.battery.open)step+=row(action('gate:battery','Park mounts'))
     if(s.atLock)step+=row(action('vent','Seal & depressurize'))
   }else if(e.phase==='outside')step=row(action('return','Return to lock'))
   else if(e.phase==='vacuum'){
     if(g.dock.open&&g.dock.progress===1)step=row(action('jump','Jump out'),action('hatch','Close outer hatch'))
     else if(!g.dock.open&&!g.dock.pending&&!g.dock.progress)step=row(action('hatch','Open outer hatch'),action('fill','Repressurize'))
   }else if(['sealing','venting'].includes(e.phase))step=row(action('fill','Abort & repressurize'))
   return heading('Orbital transfer lock','01-C07')+
    gauges([['Suit',()=>e.suit?'No. '+e.suit:'Off'],['Pressure',()=>Math.round(e.pressure)+' kPa'],['Phase',()=>e.phase],
     ['Forward',position('liftAft')],['Aft',position('dockIn')],['Outer hatch',position('dock')]])+step+
    '<p>Put on a suit at the rack. Enter the lock while coasting in open space. Seal both doors, vent, then open the outer hatch.</p>'+
    '<p>Jump out once the plugs clear. Drag to look, use W A S D to move and E / Q for height. The tether reaches 28 m.</p>'+
    '<p>Return to the lock, close the hatch and repressurize before changing stations.</p>'
 }
 function apron(o){
   const position=k=>{
     const g=s.gateIndex[k]
     return sealed(g)?'sealed':g.progress===1&&g.open?'100%':g.open?'opening':'closing'
   }
   return heading('Apron servicing',live(()=>seals.filter(k=>sealed(s.gateIndex[k])).length+' / 6 sealed'))+
     gauges([['Propellant',()=>o.propellant.toFixed(3)+' t'],['Potable',()=>o.water.toFixed(2)+' L'],['Diamond',()=>o.rods.toFixed(3)+' kg']])+
     row(...couplings.map((k,i)=>action('gate:'+k,(i?'Water S02':'Carbon P01')+' · '+live(()=>position(k)))))+
     row(action('shore','Top up beds and service water tanks'))+
     '<p>Open both couplings to 100%, then select Top up. Verify 1,200 t and 600 L. The cart takes the waste. Seal both caps before cartridge work.</p>'+
     '<p>Stop one converter. Open its door, replace the cartridge and wait for the door to seal before restart. Prove all six seals before departure.</p>'+
     plants.map(id=>{
       const k=socketByPlant[id]
       return row(toggleButton('plant:'+id,id+' '+live(()=>o.plants[id]?'on':'off'),()=>o.plants[id]),
         action('gate:'+k,id+' door · '+live(()=>position(k))),
         action('reload:'+id,'Replace '+live(()=>o.cartridges[id].toFixed(4)+' kg')))
     }).join('')
 }
 function servicePage(o){
   const entry=entries.get(serviceId),f=circuits.get(serviceId)
   const key=f.gate,here=atPanel(s,serviceId),held=o.service.tags[serviceId],record=f.kind==='anchor'
   const read=()=>circuitStatus(o,f,s.order)
   const stateAction=held&&!here?'requestRelease:':'service:'
   const label=held?(here?(record?'Clear tag':'Restore circuit'):held.requested?'Release requested':'Request release'):(record?'Tag for inspection':'Isolate circuit')
   return heading('Service isolation',live(()=>o.offline+' / '+circuits.size+' tagged'))+
    '<select aria-label="Service point">'+spec.access.map(({id})=>'<option value="'+id+'"'+(id===serviceId?' selected':'')+'>'+entries.get(id).title+'</option>').join('')+'</select>'+
    heading(classification(f),here?'Local · D2':'Remote')+
    gauges([['Supply',()=>read().supply],['Return',()=>read().back],['Group clear',()=>read().available+' / '+read().total]])+
    '<p class="scs-tag" role="status">'+live(()=>read().state)+'</p>'+
    row(action(stateAction+serviceId,label),go(serviceId,'Inspect'))+
    (held&&here?row(action('serviceLink:'+serviceId,live(()=>held.target?'Reseat test link':'Withdraw test link'))):'')+
    row(action('serviceTest:'+serviceId,record?'Log inspection':'Test · '+testName(f)))+
    '<p>'+entry.task+'</p><p>Only the worker at this D2 panel can clear its tag. '+(record?'The anchor is mechanical. A tag records work only.':'ISO changes the tag. The gauge opens this record. Tests use the diagnostic bus.')+'</p>'+
    (key?row(action('gate:'+key,live(()=>s.gateIndex[key].title+(s.gateIndex[key].members?' group · here ':' · ')+percent((s.pose[serviceId]??s.pose[key])*100)))):'')+
    heading('Ship services')+
    gauges([['Tracking',()=>o.sensors+' / 12'],['Collection',()=>o.processor?'2.5 t/h':'Idle'],['Processed',()=>o.processed.toFixed(1)+' kg']])+
    row(action('menu:iv-doors','All actuators'),action('menu:r-directory','Find a fitting'))+
    (s.landed?apron(o):row(go('transferLine','Service at Caldera 09')))+
    Object.keys(o.isolated).map(id=>row(go(id,o.service.tags[id].number+' · '+entries.get(id).title))).join('')
 }
 function render(){
   bindings=[];controls.clear()
   for(const b of pages)b.setAttribute('aria-pressed',b.dataset.scsTab===tab)
   body.innerHTML=({drive:drivePage,power:plantPage,water:crewPage,eva:evaPage,service:servicePage})[tab](s.os,s.eva)
   for(const el of body.querySelectorAll('[data-live]'))bindings[el.dataset.live].el=el
   for(const el of body.querySelectorAll('button'))if(controls.has(el.dataset.scs))
     bindings.push({el,pressed:controls.get(el.dataset.scs)})
 }
 function update(){
   if(!s.os)return
   const {os:o,eva:e}=s
   if(flight.hidden===e.locked)flight.hidden=!e.locked
   if(e.locked){
     back.hidden=e.phase!=='outside'
     write(message,e.exterior?'EVA · '+e.distance.toFixed(1)+' / 28 m':Math.round(e.pressure)+' kPa · '+e.phase+' · Systems (K)')
   }
   if(lastTrip!==o.trip){
     lastTrip=o.trip
     if(lastTrip&&panel.hidden)notify('Mother · '+lastTrip)
   }
   trigger.classList.toggle('warn',!!o.alert)
   if(panel.hidden)return
   const dock=s.gateIndex.dock
   const signature=tab==='drive'?[tab,s.environment,!!s.track?.impact,!!crewHazard(s),!!s.watch.challenge,!!s.watch.clearance].join('/'):tab==='eva'?[e.phase,e.suit,dock.open,dock.pending,dock.progress===1,dock.progress===0,s.gateIndex.battery.open,o.drive.setting].join('/'):tab==='service'?[serviceId,o.offline,atPanel(s,serviceId),o.service.tags[serviceId]?.requested].join('/'):tab
   if(previous!==signature){previous=signature;render()}
   write(status,o.alert||'Supervising · all limits clear')
   watch.classList.toggle('warn',!!o.alert)
   ack.hidden=!o.trip
   for(const {el,read,pressed} of bindings){
     if(read)write(el,String(read()))
     else if(el.getAttribute('aria-pressed')!==String(pressed()))el.setAttribute('aria-pressed',pressed())
   }
 }
 function select(id){
   tab=id;previous='';update();body.scrollTop=0
 }
 function systems(id){
   if(circuits.has(id)){
     serviceId=id
     if(panel.hidden)nextService=id
     id='service'
   }
   if(!panel.hidden&&id)return select(id)
   nextPage=id
   toggle('r-scs')
 }
 function open(){
   const [x,,z]=s.position
   const room=zoneAt(s.zone,x,z)
   const atView=s.mode==='walk'&&!s.start&&Math.hypot(x-s.view.eye[0],z-s.view.eye[2])<1.3
   roomId=atView&&rooms.get(s.id)||room
   const fitting=spec.hull.find(f=>s.view.open?.includes(circuits.get(f.station).gate))
   serviceId=[nextService,s.outside,s.id,s.view.panelId,fitting?.station,...Object.keys(s.os.isolated)].find(id=>circuits.has(id))||spec.access[0].id
   select(nextPage||local(s));nextPage=null;nextService=null
   panel.querySelector('.iv-close').focus({preventScroll:true})
 }
 on(trigger,'click',()=>systems())
 on(panel,'change',event=>{if(event.target.matches('select')){serviceId=event.target.value;update()}})
 on(panel,'click',event=>{
   const b=event.target.closest('button')
   if(b?.dataset.scsTab)select(b.dataset.scsTab)
   if(b?.dataset.scs)act('operate',b.dataset.scs==='privacy:shutter'?'gate:privacy'+s.os.crew.privacy.berth:b.dataset.scs)
 })
 on(back,'click',()=>act('operate','return'))
 function feedback(action){
   if(action.startsWith('watch:'))find('.r-toast').hidden=true
   if(!panel.hidden||action==='jump'||action==='return')return
   const [id,key]=action.split(':'),o=s.os
   const fixture=fixtures.find(f=>f.id===id)
   if(fixture)return notify(fixture.label+' · '+(o.paused[id]?'Hold':o.fixtures[id]?Math.ceil(o.fixtures[id])+' s':'Off'))
   if(id==='suit')return notify(s.eva.suit?'Suit '+s.eva.suit+' on · Systems (K) to enter the lock':'Suit stowed')
   if(id==='filter')return notify((key==='P'?'Air':'Water')+' filter A3 · '+(o.withdraw[key]?'drawing':'reseating'))
   if(id==='cassette')return notify('Toilet cassette exchanged')
   if(id==='d8')return notify(d8Status(o))
   if(id==='privacy')return notify(signalReport(o.crew.privacy,key))
   if(id==='job')return notify(o.jobs[key]?stationText(o,key,jobs[key][0]).replace(/^Stop · /,''):jobs[key][0]+' · Stopped')
   if(id==='stop'||id==='engine')return notify(o.drive.run?'Engines on standby':'Engines shut down')
   if(id==='relief'){
     const info={park:s.watch.park?'Park at 07':'07 stood down',adeyemi:s.watch.adeyemi?'Adeyemi at 08':'08 stood down',
       conn:'Park has the conn · 07',voice:'Voice · '+o.bridge.voice,report:o.bridge.ack,guard:'Battery · training',stow:'Battery · parking',
       fix:'Fix · '+s.instruments.heading+'°',route:'Planned course · '+o.bridge.route,track:o.bridge.localTrack?'Tracking':'Scanning'}
     if(info[key])return notify(info[key])
   }
   if(id==='service'){
     const record=circuits.get(key).kind==='anchor'
     const cleared=record?'Tag cleared':key==='svcaftP'&&s.order.isolate?'Tag cleared · Mission drill still active':o.units?'Online':'Tag cleared · No converter power'
     return notify(entries.get(key).title+' · '+(o.isolated[key]?o.service.tags[key].number+(record?' · Inspection':' · Isolated'):cleared))
   }
   const bank={plant:o.plants,loop:o.loops,feed:o.feeds}[id]
   if(bank)notify((id==='feed'?'Bed ':'')+key+' · '+(bank[key]?'Online':'Isolated'))
   else if(id==='sample')notify(o.sample?'Sample released · return open':'Sample hold · return shut')
   else if(['air','supply','recovery'].includes(id))notify(id+' · '+(o[id]?'Online':'Isolated'))
 }
 return {update,open,systems,feedback,instrument:screen=>act('operate',instrumentAction(screen))}
}
