import spec from './ship.json' with {type:'json'}
import {tubeNames} from './terminology.js'
import {afterClosed,casualties,closure,crewHazard,inRun,branch,singleExit,tubeExit} from './safe-passage.js'
import './passage.css'

function exitLabel(s,x,z){
 const r=tubeExit(s,[x,z])
 return r?tubeNames[r.gate]+' · '+r.distance.toFixed(1)+' m':'No exit · Access / Safety'
}
function warning(s){
 if(!s.position||s.mode!=='walk'||s.ghost||s.seat)return ''
 const [x,,z]=s.position
 if(s.zone==='deck'&&Math.abs(x)<1.85&&z>60.3&&z<63)return afterClosed(s)
 if(s.zone!=='service')return ''
 if(inRun(x,z)){
   const name=branch(x,z).circuit
   return name+(singleExit(x,z)?' · Single exit':'')+'\n'+exitLabel(s,x,z)
 }
 const id=s.gateFocus
 if(!tubeNames[id])return ''
 if(id===closure(s)?.gate)return s.passage.release?'Retrieval only · no entry':'No entry · drive jammed'
 if(id.startsWith('jtbow'))return 'Single exit · check in on entry'
 if(/jt(waist|wing)/.test(id))return 'Heat, Wing and Torch share one return'
 return ''
}
export function safetyPanel(root,panel,s,on,act){
 const hud=document.createElement('aside')
 hud.className='iv-bar r-passage';hud.hidden=true
 root.querySelector('.iv-surface').append(hud)
 const pane=panel.querySelector('#r-safety'),alerts=panel.querySelector('.r-boundary')
 pane.innerHTML=`
   <h3>Route watch</h3><p class="r-ledger"></p>
   <div class="r-safety-tools" data-steps="climb"><button data-climber="hold">Hold</button><button data-climber="reverse">Reverse climb</button></div>
   <h3>Jeffries tubes</h3>
   <p class="r-crew-note"></p><p class="r-rescue-note" role="status"></p>
   <div class="r-safety-tools" data-steps="party"><button data-drill="voice">Call on voice</button><button data-drill="retrieve">Retrieve party</button></div>
   <h3>Recovery exercise</h3>
   <p>Send Chen and a second technician to a breech. Stow the case clear of the hatch. Chen tends the casualty. Vale tends the exit. Return here to jam the drive, try a pressure offset and release the dogs from either side.</p>
   <div class="r-safety-tools" data-steps="send"><button data-view="svcfixedP">Port breech</button><button data-view="svcfixedS">Starboard breech</button></div>
   <div class="r-safety-tools" data-steps="fault">
     <select aria-label="Branch or hatch to block">${Object.entries(casualties).map(([id,c])=>'<option value="'+id+'">'+c.label+'</option>').join('')}</select>
     <button data-drill="fail">Block route</button>
   </div>
   <p class="r-pressure"></p>
   <div class="r-safety-tools" data-steps="pressure">
     <button data-drill="pressure">Test 5 kPa offset</button><button data-drill="equalize">Equalise</button>
     <button data-drill="release/inside">Release inside</button><button data-drill="release/outside">Release outside</button>
   </div>
   <div class="r-safety-tools" data-steps="reset"><button data-drill="clear">Restore route</button></div>
   <details><summary>Boarding lift threshold test</summary>
    <p>At berth, open an inner door fully, place the simulated case and request descent. The interlock must hold the car until both thresholds clear.</p>
    <div class="r-safety-tools"><button data-drill="case/liftIn">Case forward</button><button data-drill="case/liftAft">Case aft</button><button data-drill="case">Remove case</button></div>
   </details>
   <h3>Damage plan</h3>
   <p>A blocked rail hatch cuts off 12 stops on its side. A Heat block at S63 cuts off 10, including the 7 behind the first Torch bend. Isolate one fault at a time. Both signs and route cards mark single exits.</p>
   <p>With the spine sealed, use either bypass. Losing both entrances ends through travel. The crew seal and lift and lock doors are shared choke points. During a lift or lock cycle, take a forward ladder to D2. The after ladder still links D2 and D3.</p>
   <details><summary>Emergency air and voice stations</summary><p class="r-rescue-list"></p></details>`
 const q=sel=>pane.querySelector(sel),select=q('select')
 q('.r-rescue-list').textContent=(spec.rescuePoints||[]).map(a=>a.id+' · S'+a.at[2].toFixed(2)).join('\n')
 function show(step,value){q('[data-steps='+step+']').hidden=!value}
 on(pane,'click',e=>{
   const {drill,climber}=e.target.dataset
   if(drill)act('passage',drill==='fail'?'fail/'+select.value:drill)
   if(climber)act('climbControl',climber)
 })
 let previous,oldParty
 return ()=>{
   const notice=warning(s)
   if(notice!==previous){
     hud.textContent=notice;hud.hidden=!notice;previous=notice
   }
   if(panel.hidden||!s.passage)return
   const p=s.passage,worker=p.party,event=closure(s),c=s.climbing
   const closed=[afterClosed(s),p.caseAt?'Test case in '+s.gateIndex[p.caseAt].title:'',event?event.label+(p.release?' · exit only':' · no entry'):'',s.watch?.landingClosed?'01-P06 isolated':'',s.os?.crew?.cargo?.phase?'Starboard hoist occupied':''].filter(Boolean).join(' / ')
   if(alerts.textContent!==closed)alerts.textContent=closed
   alerts.hidden=!closed
   if(pane.hidden)return
   function write(sel,text){const node=q(sel);if(node.textContent!==text)node.textContent=text}
   if(worker!==oldParty&&worker?.gate.startsWith('jtbow'))select.value=worker.gate.slice(2)
   oldParty=worker
   write('.r-ledger',(crewHazard(s)||'Ladders and tubes clear')+(c?.paused?' · climb held':''))
   show('climb',c)
   write('[data-climber=hold]',c?.paused?'Resume climb':'Hold climb')
   write('.r-crew-note',worker?(worker.recovering?'Recovery · '+worker.remaining.toFixed(1)+' m left':exitLabel(s,...worker.point)):'A walk or inspection inside a tube checks in the party. Walk out or call for retrieval to clear the watch.')
   write('.r-rescue-note',p.log)
   show('send',!worker&&!event)
   show('party',worker&&!worker.recovering)
   show('fault',!event&&!worker?.recovering)
   show('reset',event)
   show('pressure',event?.gate&&!p.release)
   write('.r-pressure',event?.gate?'Exercise pressure · gallery 101 kPa / tube '+p.pressure.toFixed(1)+' kPa · '+(p.release?'release '+p.release:'dogs held'):'')
 }
}
