import {caseFor,docketNote,earned,ruling} from './court.mjs'
import chamber from './plates/frontier-council.jpeg'
import lin from './plates/portrait-lin-qiao.jpeg'

const label=t=>'<span class="ct-label">'+t+'</span>'
const track=(n,name)=>'<div class="ct-track" aria-label="'+name+' · '+n+' of 4"><b>'+name+'</b>'+
  [1,2,3,4].map(i=>'<i class="'+(i<=n?'lit':'')+'"></i>').join('')+'<small>'+n+' / 4</small></div>'

function order(h,s){
  if(!h.training)return ['Captain’s preparation','The second claimant',
    'Vanguard has filed a voiceprint. They say Intrepid sold them eleven minutes of her memory on Kestrel-4. She says she never signed. Use Lin’s practice points from Order 41 to prepare for the hearing.']
  if(h.signed)return ['Clerk Zhou · Entered in the record',h.signed==='carry'?'By your own hand':'Costs settled',
    docketNote(s,h)]
  if(h.closed)return ['Final vote',h.won?'The ship is a witness':'A narrow settlement',
    ruling(h)+' The clerk has one last question. “Who do you trust with the original?”']
  if(!h.opened)return ['Opening statement','Who owns a memory?',
    '“The captain is welcome to speak for the crew,” says Vanguard counsel. “The ship is an exhibit.” Fill four marks for Intrepid before Vanguard does. Even a compromise protects her original memories.']
  if(!h.challenge)return ['Cross-examination · One objection','Which stamp is impossible?',
    'Intrepid supposedly signed on Kestrel-4. There is no faster-than-light radio. Even at 450c the fastest packet boat needs eight days to reach Caldera. All three use one clock. A sound objection earns a mark. A mistake gives Vanguard two.']
  return ['Evidence · Round '+(h.rounds.length-1),'Call the next witness',
    'Zhou turns off the voiceprint. The empty chair beside her keeps speaking. “You can enter each witness or exhibit once. The first side to four marks carries the vote.”']
}
function action(o,i){
  const odds=o.skill?'<em>'+o.skill+' +'+o.modifier+(o.edge?' · Edge':'')+' &nbsp; / &nbsp; TN '+o.tn+'</em>':''
  return '<button data-do="argue-'+o.id+'" type="button"><kbd>'+(i+1)+'</kbd><span><b>'+o.name+'</b>'+
    odds+'<small>'+o.detail+'</small></span></button>'
}
function minute(last){
  if(!last)return '<p>“The recording sounds like me. I would like to hear the part where I said yes.”</p>'+label('Intrepid · Privileged channel')
  const d=last.die
  const dice=d?'<div class="ct-dice"><b>'+d.face+'</b><span>+'+d.modifier+' = '+d.total+' / '+d.tn+
    (d.edge?' · Edge':'')+'</span><b>'+d.effect+'</b><span>Effect '+d.quality+'</span></div>':''
  return label(last.name)+'<p>'+last.text+'</p>'+dice+'<strong class="'+(last.good?'':'fault')+'">'+
    (d?d.label+' · ':'')+(last.good?'Intrepid':'Vanguard')+' +'+last.points+'</strong>'
}
export function drawHearing(root,s){
  const h=caseFor(s),last=h.rounds.at(-1)
  const [kicker,title,text]=order(h,s)
  const training=!h.training?'Council liaison':h.training==='both'?'Forensics & protection':h.data?'Signal forensics':'Witness protection'
  const profile='<div class="ct-person"><img alt="Captain Lin Qiao"><div>'+label('Captain · Lin Qiao')+'<b>'+training+
    '</b></div><div>'+label('Practice')+'<b>'+h.points+' / '+earned(s.voyage.records)+' PP</b></div></div>'
  const guide=h.options.some(o=>o.skill)?'Light die + skill must reach TN. Edge keeps the higher throw. Effect sets the marks. Opening statements earn up to two.':''
  const cards=h.options.map(action).join('')||'<button type="button" data-do="courtReturn">Return to the case file &nbsp; →</button>'
  root.innerHTML='<div class="ct-frame"><header>'+label('Caldera Maritime &nbsp; / &nbsp; 41–C')+
    '<button type="button" data-do="courtReturn">Case file <kbd>Esc</kbd></button></header>'+
    '<div class="ct-grid"><section class="ct-record"><div class="ct-camera"><img alt="The frontier bench in session"></div>'+
    '<div class="ct-transcript" aria-live="polite">'+minute(last)+'</div>'+
    '<div class="ct-vote">'+track(h.ship,'Intrepid')+track(h.rival,'Vanguard')+'</div></section>'+
    '<section class="ct-choices" tabindex="-1" aria-labelledby="ct-title">'+profile+label(kicker)+'<h2 id="ct-title">'+title+'</h2>'+
    '<p>'+text+'</p><div class="ct-actions">'+cards+'</div>'+(guide?'<small class="ct-help">'+guide+'</small>':'')+
    '</section></div></div>'
  root.querySelector('.ct-camera img').src=chamber
  root.querySelector('.ct-person img').src=lin
  root.scrollTop=0
  root.querySelector('.ct-choices').focus({preventScroll:true})
}
export function hearingKeys(root,e){
  if(e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey||e.isComposing)return
  const n=e.code.match(/^(?:Digit|Numpad)([1-3])$/)?.[1]
  const target=e.code==='Escape'||e.code==='KeyL'?root.querySelector('header button'):
    n?root.querySelectorAll('.ct-actions button')[Number(n)-1]:null
  if(target){
    e.preventDefault()
    if(!e.repeat)target.click()
  }else if(e.code==='Tab'){
    const buttons=root.querySelectorAll('button')
    const current=root.ownerDocument.activeElement
    if(e.shiftKey&&current===buttons[0]||!e.shiftKey&&current===buttons[buttons.length-1]){
      e.preventDefault()
      buttons[e.shiftKey?buttons.length-1:0].focus()
    }
  }
}
