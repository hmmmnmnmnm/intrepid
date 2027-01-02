// One watch in five stops, from the berth to the collar. A stop is a camera
// in a location. The viewer makes every cut, and the clearances behind the
// Location menu can refuse one. Nothing here moves, orders or acknowledges
// anything. Ship lines repeat SCS and actuator state and never the scenery.
import spec from './ship.json' with {type:'json'}
import {icon} from '../interface/markup.js'
import {crewHazard} from './safe-passage.js'
import {atPanel,status} from './service-state.js'
import {departureReason,sealed,seals} from './plant.js'
import {logbook,longShot,moored,places} from './locations.js'

const rail=spec.hull.find(f=>f.id==='R1P'),panel=rail.station
// The docking head covers most of its stroke first, then seats slowly.
const seating=Object.values(spec.groups).find(g=>g.gate==='station')?.move?.[0][1]??1
// Keep the last fraction of a stroke distinct from its stop.
const travel=t=>t===1?'100%':t>0?Math.max(1,Math.min(99,Math.round(100*t)))+'%':'0%'

const feet=s=>'Feet '+travel(s.pose.gear)+' down'+(s.landed&&!s.landing?' and loaded':'')
const groundSeals=g=>seals.filter(id=>sealed(g[id])).length+' / '+seals.length+' ground seals shut'
function flight(s){
 const d=s.os.drive,dv=' · burn Δv '+d.deltaV.toFixed(1)+' m/s'
 if(!d.run)return 'Engines stopped'+dv
 return (d.setting?'Ordered '+d.setting+' g':'Coast')+' · '+d.g.toFixed(2)+' g delivered'+dv+' · heading '+s.instruments.heading+'°'
}
// Capture, pressure and permission are three checks. Show all three.
function collar(s){
 const {station:head,dock:hatch}=s.gateIndex
 const capture=head.progress===1?'captured':
   head.open?(head.progress<seating?'rising ':'seating ')+travel(head.progress):
   head.progress?'withdrawing '+travel(head.progress):'parked'
 const outer=hatch.progress===1?'open':hatch.pending?'waiting on the inner doors':
   hatch.open||hatch.progress?'moving '+travel(hatch.progress):
   hatch.blocked?'held · '+hatch.blocked:'shut and free to open'
 return 'Head '+capture+' · lock '+Math.round(s.eva.pressure)+' kPa · hatch '+outer
}
// The measured half of a place. The drawn half is logbook[env].scene.
export function shipLine(s){
 const {os,eva,environment}=s
 if(!os)return ''
 if(eva?.locked)return 'EVA in progress · lock '+Math.round(eva.pressure)+' kPa'
 if(s.landed)return feet(s)+' · '+groundSeals(s.gateIndex)
 if(environment==='dock')return collar(s)
 if(environment==='warp')return 'Field up · bus '+Math.round(os.power)+' / '+os.capacity+' GW · '+os.drive.g.toFixed(2)+' g delivered'
 if(environment==='jovian')return (os.processor?'Processing '+spec.refit.serviceLimit+' t/h':'Processor idle')+' · '+os.processed.toFixed(1)+' kg this watch'
 return flight(s)
}

// Words follow the buttons in Systems and the faces on the ship. A task reads
// the state to say what comes next, so a refused or repeated step still fits.
const results=[
 ['released locally','Tag cleared at the panel. Run Test to prove the circuit.'],
 ['returned','Circuit proved. Leave the tube before any burn.'],
 ['interrupted','Test interrupted. Restore power and run it again.']
]
function railTask(s){
 const {tags,tested,scan}=s.os.service,tag=tags[panel]
 if(tag){
   if(!atPanel(s,panel))return 'Return to the panel. Only the worker there can clear '+tag.number+'.'
   if(tag.stroke!==tag.target)return 'Wait for the test link to reach its stop.'
   if(tag.stroke)return 'The link is out. Choose Reseat test link and let its cover shut.'
   return 'Note '+tag.number+'. Withdraw the test link and reseat it, then choose Restore circuit.'
 }
 if(scan?.id===panel)return 'Test running.'
 const last=tested[panel]||''
 return results.find(([end])=>last.endsWith(end))?.[1]||
   'Open Systems (K) and choose Isolate circuit, or press ISO on the panel.'
}
function railLine(s){
 const r=status(s.os,rail,s.order)
 return 'R1P'+(r.state==='Clear'?' clear':' · '+r.state)+' · rail group '+r.available+' / '+r.total
}
function commandLine(s){
 const tag=s.os.service.tags[panel]
 return 'R1P '+(tag?'tagged '+tag.number:'clear')+' · '+(departureReason(s.gateIndex)||groundSeals(s.gateIndex))
}
function crossingTask(s){
 const d=s.os.drive,hazard=crewHazard(s)
 const party=s.passage?.party
 if(party?.recovering)return 'Burn held · recovery in progress. Wait for the tubes to clear.'
 if(party)return 'Burn held · '+hazard+'. In Access / Safety, '+(s.passage.voice?'choose Retrieve party.':'choose Call on voice, then Retrieve party.')
 if(hazard)return 'Burn held · '+hazard+'. Clear it in Access / Safety first.'
 if(!d.run)return 'Open Systems (K), choose Drive and start the engines.'
 if(d.setting)return 'Compare the order with what is delivered. Coast before you go on.'
 return d.deltaV?'Coasting. Order 0.25 g again in Systems / Drive, or go on to the collar.':
   'Open Systems (K), choose Drive and order 0.25 g.'
}
function collarTask(s){
 const {station:head,dock:hatch}=s.gateIndex
 if(hatch.progress===1)return 'Hatch open. The tube ends at a closed station bulkhead.'
 if(hatch.open||hatch.pending||hatch.progress)return 'Wait for the hatch. The inner doors stay sealed while it moves.'
 if(head.progress===1)return 'Captured. Check the lock pressure, then open Transfer lock in Doors (O).'
 return head.open?'Watch both stages. Wait for full capture.':
   'Press I, or the control on screen, to raise the transfer head.'
}

// `log` says why the stop is on the patrol, `task` what to do there now and
// `look` what proves it on the ship.
export const legs=[
 {view:'gear',env:'berth',title:'Under S3',log:'All her weight comes down on six feet.',
  task:()=>'Follow both sleeves down to the one foot they share.',
  look:'S3 painted on the apron beside the foot.',
  ship:s=>feet(s)+' · '+groundSeals(s.gateIndex)},
 {view:panel,env:'berth',title:'R1P at D2',log:'One mount, one tag, one worker.',task:railTask,
  look:'The tag number. Service, Defence and Relief 08 repeat it.',
  ship:railLine},
 {view:'seatCaptain',env:'berth',title:'Command',log:'Know what she will refuse.',
  task:s=>s.landed?'Open Thrust (T) and press +. Mother refuses at the berth and gives the reason.':
    'Open Thrust (T). Compare the order with what is delivered.',
  look:'The large figure is delivered acceleration. The order sits below it.',
  ship:commandLine},
 {view:longShot('atmosphere'),env:'atmosphere',title:'Cloud crossing',log:'What was ordered, and what arrived.',study:true,task:crossingTask,
  look:'The torches light only while thrust is delivered.',
  ship:flight},
 {view:'approach',env:'dock',title:'At the collar',log:'Three checks before a hatch opens.',task:collarTask,
  look:'A long rise, then a slow last 65 mm onto the seat.',
  ship:collar}
]
// A cut to a mooring under power would trip the burn. Ask for Coast first.
export function stopHold(s,leg){
 return moored(leg.env)&&s.os.drive.setting?
   'Coast before '+(leg.env==='dock'?'docking':'landing')+' · Systems / Drive':''
}

const placeName=env=>places.find(p=>p.id===env).title
const arrow=d=>'<svg class="iv-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="'+d+'"/></svg>'
const fact=(name,label)=>'<div class="r-'+name+'"><dt>'+label+'</dt><dd></dd></div>'
export function createPatrol(root,s,on,act){
 const surface=root.querySelector('.iv-surface')
 surface.insertAdjacentHTML('beforeend',`
  <section class="iv-bar r-patrol" aria-label="Patrol" hidden>
    <header>
      <button type="button" data-patrol="back" aria-label="Previous stop">${arrow('M15 5l-7 7 7 7')}</button>
      <button type="button" data-patrol="fold" aria-controls="r-patrol-brief"><small></small><b></b><i></i></button>
      <button type="button" data-patrol="here" hidden>Return</button>
      <button type="button" data-patrol="on"><span></span><strong></strong>${arrow('M9 5l7 7-7 7')}</button>
      <button type="button" data-patrol="end" title="Leave the patrol" aria-label="Leave the patrol">${icon('close')}</button>
    </header>
    <div id="r-patrol-brief">
      <p role="status"></p>
      <dl class="r-facts">${fact('look','Look')+fact('scene','Scene')+fact('live','Ship')}</dl>
    </div>
  </section>`)
 const bar=surface.querySelector('.r-patrol'),brief=bar.querySelector('#r-patrol-brief')
 const [back,title,here,next]=bar.querySelectorAll('button')
 const [count,name,log]=title.children,onward=next.querySelector('span')
 const task=brief.querySelector('p'),[look,scene,ship]=brief.querySelectorAll('dd')
 const write=(el,t)=>{if(el.textContent!==t)el.textContent=t}
 let shown
 function fold(open){
   brief.hidden=!open
   title.setAttribute('aria-expanded',open)
 }
 // A phone on its side has room for the heading alone until it is asked.
 fold(!globalThis.matchMedia?.('(max-height:520px)').matches)
 // Keep a passing message clear of the strip at any text size.
 const layout=typeof ResizeObserver==='undefined'?null:new ResizeObserver(([entry])=>{
   surface.style.setProperty('--patrol-height',Math.ceil(entry.contentRect.height)+'px')
 })
 layout?.observe(bar)
 on(bar,'click',event=>{
   const key=event.target.closest('button')?.dataset.patrol
   if(key==='fold')return fold(brief.hidden)
   if(key==='end'||key==='on'&&s.patrol===legs.length)return act('patrol',0)
   if(key)act('patrol',s.patrol+(key==='on'?1:key==='back'?-1:0))
 })
 function show(leg){
   shown=leg
   const following=legs[s.patrol]
   count.textContent=s.patrol+' / '+legs.length
   name.textContent=leg.title
   log.textContent=leg.log
   title.title=placeName(leg.env)
   back.disabled=s.patrol===1
   onward.textContent=following?following.title:'Finish'
   next.querySelector('strong').textContent=following?'Next':'Finish'
   // A change of place is a cut. Nothing flies between the two.
   next.title=!following?'Finish the patrol':following.env===leg.env?'Next stop':'Cut to '+placeName(following.env)
   next.setAttribute('aria-label',following?next.title+', '+following.title:next.title)
   look.textContent=leg.look
   scene.textContent=logbook[leg.env].scene
   bar.classList.toggle('r-study',!!leg.study)
 }
 function update(){
   const leg=legs[s.patrol-1]
   // Close-ups and the airlock carry their own instructions.
   const off=!leg||!!s.controls||!!s.eva?.locked
   if(bar.hidden!==off)bar.hidden=off
   if(!leg)shown=null
   if(off)return
   if(shown!==leg)show(leg)
   const arrived=s.id===leg.view&&s.environment===leg.env
   if(here.hidden!==arrived)here.hidden=arrived
   write(task,leg.task(s))
   write(ship,s.os.trip?'Mother · '+s.os.trip+' · Ack in Systems':leg.ship(s))
 }
 return {update,dispose(){layout?.disconnect()}}
}
