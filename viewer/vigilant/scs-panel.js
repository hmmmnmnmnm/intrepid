import {icon} from '../interface/markup.js'
import {beds,plants,circuits,jobs} from './scs.js'
import {throttle} from './bridge.js'
import {fixtures} from './fixtures.js'
import spec from './ship.json' with {type:'json'}
import {roomLayout} from './routes.js'
import {entries} from './inspection.js'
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
 if(/^0[123] /.test(key))return 'job:ROLLER'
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
 if(id||['airPlant','reclaim','medical','mess','exercise','library','printer','droneTest','lathe','chassis','droneline','fabrication'].includes(s.id))return 'water'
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
 let tab,serviceId,roomId,bindings=[],previous='',nextPage,lastTrip=''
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
 function drivePage(o,e){
   const d=o.drive
   return heading('Main engines',live(()=>!d.run?'Offline':d.thrust?'Under thrust':'Standby'))+
    gauges([['Thrust',()=>d.thrust.toFixed(2)+' MN'],['Acceleration',()=>d.g.toFixed(2)+' g'],['Mass flow',()=>d.flow.toFixed(2)+' kg/s'],
      ['Propellant',()=>o.propellant.toFixed(2)+' t'],['Burn Δv',()=>d.deltaV.toFixed(1)+' m/s'],['Input',()=>d.power+' GW']])+
    row(action('engine',live(()=>d.run?'Shut down engines':'Start engines')),go('drivewatch','Drive lock'))+
    heading('Governor','Ordered acceleration')+
    row(...throttle.map(n=>toggleButton('thrust:'+n,n?n+' g':'Coast',()=>d.setting===n)))+
    '<p>'+live(()=>e.locked?'EVA in progress. Keep the ship coasting.':
     !d.run?'The main drive and helm are offline. Essential services remain powered.':
     s.environment==='warp'?'Warp field engaged. Drop out of warp to use the torches.':
     s.landed||s.environment==='dock'?'Thrust inhibited at berth. Select a flight location.':
     d.g+.001<d.setting?'Thrust limited by available feed or power.':'Coast ends the burn and keeps the helm available.')+'</p>'+
    heading('Bridge',live(()=>s.environment.toUpperCase()))+
    gauges([['Heading',()=>s.instruments.heading+'°'],['Pitch',()=>s.instruments.pitch+'°'],['Bank',()=>s.instruments.bank+'°']])+
    row(go('seatPilot','Helm'),go('engineering','Engineering'),go('stern','Torches'))+
    row(action('menu:iv-doors','Doors & actuators'),action('menu:iv-mission','Mission'))
 }
 function plantPage(o){
   return heading('Power distribution',live(()=>o.power+' / '+o.capacity+' GW'))+
    gauges([['Drive',()=>o.drive.power+' GW'],['Defence',()=>o.defence+' GW'],['Services / field',()=>o.power-o.drive.power-o.defence+' GW'],
      ['Heat store',()=>percent(o.heat)],['Cooling',()=>Math.round(o.surplus)+' MW'],['Diamond',()=>o.rods.toFixed(3)+' kg']])+
    heading('Converters','450 GW each')+
    row(...plants.map(id=>toggleButton('plant:'+id,id,()=>o.plants[id])))+
    row(...['P','S'].map(id=>toggleButton('loop:'+id,id==='P'?'Port cooling':'Starboard cooling',()=>o.loops[id])))+
    heading('Bed feeds',live(()=>o.beds+' / 14 open'))+
    ['P','S'].map(side=>row(...beds.filter(id=>id.endsWith(side)).map(id=>toggleButton('feed:'+id,id,()=>o.feeds[id])))).join('')+
    '<p>Lit controls are online. Each bed switch operates the water and carbon valves together.</p>'+
    row(go('galleryP','Port feeds'),go('galleryS','Starboard'),go('control','Cooling'))+
    row(go('engineering','Engineering'),action('panel:drive','Engine controls'))
 }
 function crewPage(o){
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
   return (rows?heading(entries.get(roomId).title,roomId)+rows:'')+
     heading('Life support',live(()=>o.recovery?'Recovery online':'Recovery stopped'))+
     gauges([['Potable',()=>o.water.toFixed(2)+' L'],['Grey',()=>o.waste.toFixed(2)+' L'],['Air reserve',()=>percent(o.airReserve)]])+
     row(...[['supply','Water'],['recovery','Reclaim'],['air','Return air']].map(([id,label])=>toggleButton(id,label,()=>o[id])))+
     row(action('cassette','Exchange toilet cassette · '+live(()=>o.cassette.toFixed(2)+' / 30 L')))+
     heading('Crew spaces','Select a station')+
     row(go('wash','Port head'),go('washS','Starboard'),go('reliefBerths','Upper head'))+
     row(go('galley','Galley'),go('pantry','Mess'),go('reclaim','Recovery'))+
     heading('Station cycles','30 seconds')+
     Object.entries(jobs).map(([id,[label,view]])=>row(toggleButton('job:'+id,label+' '+live(()=>o.jobs[id]?Math.ceil(o.jobs[id])+' s':''),()=>!!o.jobs[id]),go(view,'Visit'))).join('')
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
 function servicePage(o){
   const entry=entries.get(serviceId),f=circuits.get(serviceId)
   const key=f.gate
   return heading('Service isolation',live(()=>o.offline+' / '+circuits.size+' off'))+
    '<select aria-label="Service point">'+spec.access.map(({id})=>'<option value="'+id+'"'+(id===serviceId?' selected':'')+'>'+entries.get(id).title+'</option>').join('')+'</select>'+
    '<p>'+entry.task+'</p>'+row(action('service:'+serviceId,live(()=>o.isolated[serviceId]?'Restore circuit':'Isolate circuit')),go(serviceId,'Inspect'))+
    (key?row(action('gate:'+key,live(()=>s.gateIndex[key].title+' · '+percent(s.pose[key]*100)))):'')+
    heading('Ship services')+
    gauges([['Tracking',()=>o.sensors+' / 12'],['Collection',()=>o.processor?'2.5 t/h':'Idle'],['Processed',()=>o.processed.toFixed(1)+' kg']])+
    row(action('menu:iv-doors','All actuators'),action('menu:r-directory','Find a fitting'))+
    (s.landed?heading('Apron servicing','Caldera 09')+
      row(...['fuelP','fuelS'].map(k=>action('gate:'+k,live(()=>s.gateIndex[k].title+' '+percent(s.pose[k]*100)))))+
      row(action('shore','Top up beds and service water tanks'))+
      '<p>Open both couplings to replenish. For diamond, stop the corresponding converter in Plant and open its door below.</p>'+
      plants.map((id,i)=>{
        const k=['reactP','reactS','reactP2','reactS2'][i]
        return row(action('gate:'+k,id+' door '+live(()=>percent(s.pose[k]*100))),action('reload:'+id,'Replace '+live(()=>o.cartridges[id].toFixed(5)+' kg')))
      }).join(''):row(go('transferLine','Service at Caldera 09')))+
    Object.keys(o.isolated).map(id=>row(action('service:'+id,'Restore '+entries.get(id).title))).join('')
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
   const signature=tab==='eva'?[e.phase,e.suit,dock.open,dock.pending,dock.progress===1,dock.progress===0,s.gateIndex.battery.open,o.drive.setting].join('/'):tab==='service'?serviceId+'/'+o.offline:tab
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
   serviceId=[s.outside,s.id,s.view.panelId,fitting?.station,...Object.keys(s.os.isolated)].find(id=>circuits.has(id))||spec.access[0].id
   select(nextPage||local(s));nextPage=null
   panel.querySelector('.iv-close').focus({preventScroll:true})
 }
 on(trigger,'click',()=>systems())
 on(panel,'change',event=>{if(event.target.matches('select')){serviceId=event.target.value;update()}})
 on(panel,'click',event=>{
   const b=event.target.closest('button')
   if(b?.dataset.scsTab)select(b.dataset.scsTab)
   if(b?.dataset.scs)act('operate',b.dataset.scs)
 })
 on(back,'click',()=>act('operate','return'))
 function feedback(action){
   if(!panel.hidden||action==='jump'||action==='return')return
   const [id,key]=action.split(':'),o=s.os
   const fixture=fixtures.find(f=>f.id===id)
   if(fixture)return notify(fixture.label+' · '+(o.paused[id]?'Hold':o.fixtures[id]?Math.ceil(o.fixtures[id])+' s':'Off'))
   if(id==='suit')return notify(s.eva.suit?'Suit '+s.eva.suit+' on · Systems (K) to enter the lock':'Suit stowed')
   if(id==='cassette')return notify('Toilet cassette exchanged')
   if(id==='job')return notify(jobs[key][0]+(o.jobs[key]?' · 30 s':' · Stopped'))
   if(id==='engine')return notify(o.drive.run?'Engines on standby':'Engines shut down')
   if(id==='service')return notify(entries.get(key).title+(o.isolated[key]?' · Isolated':' · Online'))
   const bank={plant:o.plants,loop:o.loops,feed:o.feeds}[id]
   if(bank)notify(key+' · '+(bank[key]?'Online':'Isolated'))
   else if(['air','supply','recovery'].includes(id))notify(id+' · '+(o[id]?'Online':'Isolated'))
 }
 return {update,open,systems,feedback,instrument:screen=>act('operate',instrumentAction(screen))}
}
