import {bridgeControls} from './bridge-layout.js'
import {bridgeField} from './bridge.js'
import './bridge.css'

const names={strip:'Console',left:'Left',right:'Right',voice:'Voice',tactical:'Tactical',port:'Left arm',starboard:'Right arm',trigger:'Trigger'}
const pilot={port:'Throttle',starboard:'Stick'}
const keyName=(seat,id)=>seat==='pilot'&&pilot[id]||names[id]
// On entry show the settings in front of the operator. Once actuated,
// follow the command page, including changes made from Systems.
const fields={
 pilot:['VECTOR','TRIM','TRIM','VECTOR','AXES','DRIFT'],
 captain:['CONN','RANGE','COMMS','VOICE','MAP'],
 navigation:['ROUTE','PLOT','ETA','PLOT','ETA'],
 systems:['PLANT','POWER','FLOW','POWER','FLOW'],
 sensor:['ARRAY','SCOPE','ARRAY','SCOPE','ARRAY'],
 operations:['TRACK','ARC','ARC','ARC','ARC']
}
const handle=c=>c.kind==='dial'||c.label==='THROTTLE'
const hint=c=>c.kind==='dial'?'Tap to advance or drag up and down':
 c.kind==='rocker'?'Press the forward or aft end to turn the console dial':
 c.label==='THROTTLE'?'Drag up for thrust, down to reduce. Tap for one step.':
 c.label==='STICK'?'Drag sideways to turn or tap to step the selected axis':
 c.label==='TRIGGER'?'Squeeze to coast and stop rotation':'Select a key on the console'
export function mountBridge(root,s,on,act,notify){
 const find=q=>root.querySelector(q)
 const surface=find('.iv-surface')
 find('.iv-occupant').insertAdjacentHTML('beforeend','<button id="bridge-zoom" aria-keyshortcuts="C" title="Inspect console and armrests (C)" hidden>Controls</button>')
 surface.insertAdjacentHTML('beforeend',`
  <div id="bridge-closeup" hidden>
    <nav class="iv-bar" aria-label="Control closeups"></nav>
    <section class="iv-bar" aria-label="Station readback">
     <div><b></b><span id="bridge-report" role="status"></span><small></small></div>
     <div class="bridge-step"><button aria-label="Decrease" data-step="-1">−</button><button aria-label="Increase" data-step="1">+</button></div>
     <button data-area="">Back to seat</button>
    </section>
  </div>`)
 const zoom=find('#bridge-zoom'),bar=find('#bridge-closeup'),nav=bar.querySelector('nav')
 const result=find('#bridge-report'),heading=bar.querySelector('b'),tip=bar.querySelector('small'),step=find('.bridge-step')
 let previous='',active,denied='',preview
 on(zoom,'click',()=>act('controls','strip'))
 on(bar,'click',e=>{
   const el=e.target.closest('button')
   if(!el)return
   if(el.hasAttribute('data-area'))act('controls',el.dataset.area)
   if(el.dataset.step&&active)act('hardware',{control:active,dir:Number(el.dataset.step)})
 })
 function show(){
   const seat=s.seat?.id,area=s.controls
   zoom.hidden=!seat||seat.startsWith('battle')||s.chase
   bar.hidden=!area
   surface.classList.toggle('bridge-focus',!!area)
   previous='';denied=''
   if(!area)return
   result.dataset.blocked='false'
   preview=fields[seat][['strip','left','right',seat==='captain'?'voice':'port',seat==='captain'?'tactical':'starboard','trigger'].indexOf(area)]
   const areas=seat==='captain'?['voice','left','strip','right','tactical']:['port','left','strip','right','starboard']
   if(seat==='pilot')areas.push('trigger')
   nav.innerHTML=areas.map(id=>'<button data-area="'+id+'" aria-pressed="'+(id===area)+'">'+keyName(seat,id)+'</button>').join('')
   const items=bridgeControls.filter(c=>c.seat===seat&&(area==='trigger'?c.label==='TRIGGER':c.area===area&&c.label!=='TRIGGER'))
   active=items.find(handle)
   step.hidden=!active
   tip.textContent=hint(active||items.find(c=>c.kind==='stick')||items[0])
   if(area==='voice'||area==='tactical')tip.textContent='Press a key or drag the dial up and down'
   heading.textContent=s.seat.title+'  /  '+keyName(seat,area)
   update()
 }
 function update(){
   if(bar.hidden)return
   const field=denied||bridgeField(s,s.seat.id,preview)
   const text=field||s.os.alert||'Ready'
   if(text!==previous){result.textContent=text;previous=text}
 }
 let sequence=0
 function report(c,reason){
   result.dataset.control=c.id
   result.dataset.serial=++sequence
   result.dataset.blocked=String(!!reason)
   preview=undefined;denied=reason
   if(!bar.hidden){
     heading.textContent=s.seat.title+'  /  '+c.label
     update()
   }else notify(c.label+' · '+(reason||bridgeField(s,c.seat)))
 }
 return {show,report,update}
}
