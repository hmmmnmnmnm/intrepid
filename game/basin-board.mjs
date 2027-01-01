import {crew,sites,newBasin,clock,advance,orders,callSign,basinSave,recoverBasin,score} from './tern.mjs'
import {plot,relief} from './tern-map.mjs'
import cover from './plates/tern-basin-whispers.jpeg'
import lin from './plates/portrait-lin-qiao.jpeg'
import ada from './plates/portrait-ada-mensah.jpeg'
import tomas from './plates/portrait-tomas-herrera.jpeg'
import k7 from './plates/portrait-k7-kestrel.jpeg'

import hillshade from './plates/tern-basin-satellite.jpeg'
import camp from './plates/tern-basin-camp.jpeg'
import exchange from './plates/caspian-freeport-market.jpeg'

const portraits={lin,ada,tomas,k7,cover,camp,exchange}
const descriptions={
  cover:'Two surveyors overlooking the basalt canyon under the rings of Kestrel-4',
  camp:'An open shelter. A case in the snow, the frame and the steaming borehole are marked for inspection.',
  exchange:'Freight handlers and survey crews on the concourse at Caldera Exchange'
}
const SAVE='intrepid.2149.order41.v1'
const seed=()=>Math.floor(Math.random()*4294967296)
const n=x=>x.toLocaleString('en-US')
const time=m=>m>0?m+' min':''
const crewName=id=>crew[id].name
const btn=(id,name,extra='')=>'<button type="button" data-tern="'+id+'" '+extra+'>'+name+'</button>'
const kicker=(label)=>'<div class="tb-kicker">'+label+'</div>'
const portrait=id=>'<span class="tb-id" data-portrait="'+id+'"></span>'
const portraitPlate=done=>'<div class="tb-photo" data-portrait="'+(done?'exchange':'cover')+'"></div>'
const mini=(who,line)=>'<div class="tb-detail">'+kicker(who)+'<p>'+line+'</p></div>'

function brief(q){
  return '<div class="tb-brief">'+kicker('Kestrel-4 &nbsp; / &nbsp; 10.63 ly from Caldera')+
    '<h1>The silence at<br>Tern Basin</h1>'+
    '<p>Dr. Iva Novak and Cal Reyes missed two calls. Their weather mast is still sending the same twelve seconds of wind. Even the loose cable knocks twice in the same place.</p>'+
    '<p class="tb-quote">“I’ve warmed the spare bunks. Bring me two passengers.” <b>— Intrepid</b></p></div>'
}
function selectCrew(q){
  return '<div class="tb-pick">'+kicker('Surface party &nbsp; / &nbsp; '+q.team.length+' of 2')+
    '<h2>Choose two specialists</h2><p>Six hours of daylight. I’ll hold the ship. The others can advise by radio.</p>'+
    '<div class="tb-roster">'+Object.entries(crew).map(([id,p],i)=>btn(id,
      portrait(id)+'<div><small>'+p.role+' &nbsp; / &nbsp; '+p.skill+'</small><b>'+p.name+'</b><span>'+p.edge+'</span></div><i>'+(q.team.includes(id)?'✓':i+1)+'</i>',
      'aria-pressed="'+q.team.includes(id)+'"')).join('')+'</div>'+
    btn('launch','Send the probes <span>↗</span>','class="tb-go" '+(q.team.length!==2?'disabled':''))+'</div>'
}
function watch(q){
  const extra=Math.max(q.minutes-360,0)
  return '<div class="tb-clock'+(q.minutes>=240?' late':'')+'"><strong>'+clock(q)+'</strong>'+
    '<div><div class="tb-hours" aria-hidden="true">'+Array.from({length:6},(_,i)=>'<i style="--burn:'+Math.max(0,Math.min(100,(q.minutes-i*60)*100/60))+'%"></i>').join('')+
    '</div><small>'+(q.minutes<360?Math.floor((360-q.minutes)/60)+'h '+(360-q.minutes)%60+'m to nightfall':extra?'Dark for '+extra+' min':'Nightfall')+'</small></div></div>'
}
function teams(q){
  return '<div class="tb-field">'+q.team.map(id=>'<div>'+portrait(id)+'<div>'+kicker(crew[id].role)+'<b>'+crewName(id)+'</b><small>'+(q.stress[id]?'Stress '+q.stress[id]:crew[id].skill)+'</small></div></div>').join('')+
    '<div class="tb-radar">'+kicker('Vanguard')+'<b>'+['Quiet','Listening','Alerted'][Math.min(2,q.alert)]+'</b></div></div>'
}
function campView(){
  // Three field leads on the same dome. Each commits the party to the
  // corresponding salvage action, exactly like choosing it from the board.
  const marks=[
    ['writ','Writ',26,70,'Case on the snow'],
    ['brace','Stays',18,45,'Outer dome frame'],
    ['core','Bore log',61,72,'Drill collar']
  ]
  return '<div class="tb-camp"><div class="tb-exposure" data-portrait="camp"></div>'+
    '<div class="tb-cross">+ &nbsp; CAMP EAST &nbsp; / &nbsp; K–7 &nbsp; · &nbsp; OPTICAL</div>'+
    marks.map(([id,title,x,y,desc])=>btn(id,'<i></i><b>'+title+'</b>',
      'class="tb-pin next" style="left:'+x+'%;top:'+y+'%" aria-label="'+desc+' · '+title+'"')).join('')+'</div>'
}
function coords(q,options){
  const camp=q.phase==='camp'
  return '<div class="tb-cart">'+(camp?campView():plot(q,options))+teams(q)+'</div>'
}
function speech(q){
  const r=q.marks
  switch(q.phase){
    case 'orbit':return ['Pick a landing site','The shelf will take all three shoes. The flat cuts half an hour off the drive, but there are four metres of thawing silt under the crust.']
    case 'surface':return ['Choose a route',r.log||r.camp?'Three faint clicks uphill. We can press on for the ledge or spend more daylight on evidence.':'The survey carrier is clear. Two habitats stand east of the saddle. One is starting to collapse. Pick a lit fix or issue a route order.']
    case 'relay':return ['Who copied the wind?','The clamp is copying the mast now. Which entry proves the wind had already repeated before the clamp came on?']
    case 'camp':return ['Three things left behind','The raiders cut out a rock cradle and left the oxygen. Bloody footprints lead east. The frame is going. Mark one item on the camera or choose an order.']
    case 'fan':return ['A roadblock at the fan','“Licensed salvage. Turn round.” Soren Vance stands beside the sled. His security droid, Bulwark, has a legal duty to respect a rescue charter.'+(r.proof&&!r.bore?' We have the timing, but no bore log to establish contact.':'')]
    case 'ledge':return ['The last eighteen metres','Novak waves a strip of foil. Reyes has a fractured left leg and 16% heater charge. We need to get both down to the carrier.']
    case 'seam':return ['The rock answers',r.tested?'Novak nods toward the west. The last streak of sunlight has reached the canyon floor.':'Reyes tapped three times. Eleven minutes later, the seam answered with two. We have one chance to put a sensor down the crack.']
    case 'file':return ['Who gets the recording?','No faster-than-light radio. The evidence travels with us. Filing closes Kestrel-4 to settlers within sixty days. The 500,000 cr claim goes to review. A sealed copy leaves us free to follow the Whispers ourselves.']
  }
}
function trace(){
  const packets=[['04:17','4108'],['04:28','4109'],['04:35','CLAMP']]
  return '<div class="tb-buffer">'+packets.map(([at,id],i)=>{
    const samples=Array.from({length:56},(_,j)=>{const h=j===12||j===38?13:Math.abs(2.2*Math.sin(.3*j)+1.7*Math.cos(j*1.7))+.8;return 'M'+(2+j*3)+' '+(15-h)+'v'+2*h}).join('')
    return '<div><span>'+at+'</span><svg aria-label="'+(i<2?'Wind with two matching knocks':'Recorder starts')+'" role="img" viewBox="0 0 170 30"><path d="'+(i===2?'M0 15h56V5h12v20h12V5h12v10h78':samples)+'" stroke="currentColor" stroke-width="1.7" fill="none"/></svg><b>'+id+'</b></div>'
  }).join('')+'</div>'
}
const edge=t=>t>0?'Edge':t<0?'Drag':''
function action(op,i){
  const {id,test:t,min,hint,name}=op
  const right=time(min)
  const line=t?'<small>'+callSign(t.who)+' · '+t.skill+' +'+t.modifier+' &nbsp; / &nbsp; TN '+t.tn+(t.edge?' · '+edge(t.edge):'')+'</small>':''
  const details=hint&&t?hint+' <em>Miss · '+t.stake+'</em>':hint
  return btn(id,'<i>'+(i+1)+'</i><div><b>'+name+'</b>'+line+(details?'<span>'+details+'</span>':'')+'</div><strong>'+(right||'↗')+'</strong>','class="tb-action'+(id==='continue'&&op.lead===undefined?' tb-go':'')+'"')
}
function dice(roll,test){
  const r=roll
  const die=(v,dark=false)=>'<span class="tb-die'+(dark?' dark':'')+'">'+v+'</span>'
  const bonus=r.quality-r.effect
  return '<div class="tb-roll">'+kicker((r.pushed?'Push · ':'')+callSign(test.who)+' &nbsp; / &nbsp; '+test.skill)+
    '<div>'+die(r.face)+'<div><small>Action '+(r.edge?' · '+edge(r.edge)+' '+r.action+' / '+r.other:'')+'</small><b>'+r.face+' + '+r.modifier+' = '+r.total+' &nbsp; / &nbsp; TN '+r.tn+'</b></div></div>'+
    '<div>'+die(r.effect,true)+'<div><small>Effect '+(r.face===1?' · Forced to 1':bonus>0?' · +'+bonus+' bonus':'')+'</small><b>'+r.quality+' &nbsp; / &nbsp; '+r.label+'</b></div></div></div>'
}
function decision(q,ops){
  const r=q.report||q.pending
  if(r){
    return kicker(q.pending?'Before you commit':r.speaker+' &nbsp; / &nbsp; '+(time(r.minutes)||'Recorded'))+
      '<h2>'+(q.pending?'Take another chance?':r.heading)+'</h2>'+
      (r.roll?dice(r.roll,r.test):'')+
      (q.pending?'<p>'+r.op.name+' failed. You can push once.</p>':'<p class="tb-voice">'+r.line+'</p>')+
      (r.roll&&!q.pending?'<p class="tb-consequence">'+effect(r.roll,ops)+'</p>':'')+
      '<div class="tb-orders">'+ops.map(action).join('')+'</div>'
  }
  const [title,body]=speech(q)
  const test=ops.some(o=>o.test)
  return kicker(sites[q.site]+(q.boost&&test?' &nbsp; / &nbsp; +2 on next test':''))+'<h2>'+title+'</h2>'+
    '<p>'+body+'</p>'+(q.phase==='relay'?trace():'')+
    '<div class="tb-orders">'+ops.map(action).join('')+'</div>'+
    (test?'<small class="tb-clue">Light die + skill must reach TN. Dark die sets the cost. See field notes for the rules.</small>':'')
}
function effect(r,ops){
  if(ops[0].lead!==undefined){
    const intro=r.tier===3?'Two benefits per order.':'Choose one benefit.'
    return intro+(ops.some(o=>o.record)?' I hear a voice on an empty channel. Record it for the hearing?':' An unused lead helps Lin open the hearing.')
  }
  if(r.ok)return ['Rushed work · +15 min and one alert.','No additional cost.','+2 on your next field test.','Saved 15 min and +2 on your next field test.'][r.tier]
  return ['Setback · a further 15 min and one alert.','The stated cost stands.','A clue survives · +2 on your next test.','Travel time only. No added cost.'][r.tier]
}
function final(q,inGame,already){
  const s=score(q),r=q.marks
  return kicker('Caldera 09 &nbsp; / &nbsp; 3 days later')+'<h2>'+(r.filed?'The courier leaves':'The vault is sealed')+'</h2>'+
    '<p>'+(r.filed?'An Aegis liaison signs the priority docket. “Captain, when the rock answered, did any of you tap back?”':'“I have put the raw plate somewhere only the two of us can open it,” says Intrepid. “My berth mic just heard something very like it.”')+'</p>'+
    '<div class="tb-fees">'+s.fees.filter(row=>row[1]).map(([k,v])=>'<div><span>'+k+'</span><b>'+n(v)+'</b></div>').join('')+
    '<div><span>Charter escrow · '+s.pp+' practice points</span><b>'+n(s.credits)+' cr</b></div></div>'+
    '<p>Mara and Orr relieve Ada and Tomas at Caldera. At 03:17, five taps cross the bridge receiver. Mara knows her sister’s call.</p>'+
    '<small class="tb-clue">'+(already?'The active voyage keeps its signed report. Start a new voyage to use this record.':'The charter fee stays in escrow. Your evidence travels to Order 42.')+'</small>'+
    btn('bridge',inGame?'Return to the log →':'Fly Dead Reckoning →','class="tb-go"')+
    btn('replay','Revisit Tern Basin','class="tb-back"')
}
function notes(q){
  return '<section class="tb-notes"><div>'+kicker('Field operations &nbsp; / &nbsp; 2149')+'<h2>Flight record</h2>'+
    (q.notes.map(x=>mini(x.at+' · '+x.heading,x.body)).join('')||mini('Dispatch · Caldera 09','The wind repeats every eleven minutes. Bring the surveyors back before 18:17.'))+
    '</div><div>'+kicker('Meridian Reach')+'<h2>The compact</h2>'+
    mini('The ship has a vote','Two people signed this charter. Captain Lin Qiao and the survey ship herself. Intrepid feels the hull as her own skin. Her mind lives behind the bridge, in Avionics.')+
    mini('No faster-than-light radio','The great machine minds govern their systems. No distant intelligence can see what we see until a courier arrives. We carry the evidence and choose who gets to read it.')+
    mini('Field tests','The light twenty-sided die plus skill must reach the target number. Edge keeps the higher of two light dice. Drag keeps the lower. A natural 20 always succeeds. A natural 1 fails and forces Effect to 1.')+
    mini('Effect',q.version===1?'The dark die stands alone. Gain 2 per full 5 over target, plus 4 on a natural 20. Scores of 1–5 cost extra. At 15+ you can gain a lead even on a miss. At 19+ save time too.':
      'The dark die stands alone. Gain 2 per full 5 over target, up to 4. A natural 20 adds another 4. Scores of 1–4 cost extra. A miss can still give us a lead at 15–18 or spare us a delay at 19+.')+
    (q.version===1?'':mini('Field options','On a success at 15–18 pick one benefit. At 19+ each order combines two. Cut the operation time in half, give the next test +2 or recover a hidden voiceprint. The court accepts one original per crew. The voiceprint helps Intrepid testify. An unused lead helps Lin’s opening argument.'))+
    mini('Push and nightfall','Push a miss once for 2 stress, except a natural 1. Roll both dice again. Another miss drops one tier. At 4 stress this watch, rest. Night brings Drag unless Ada came along. A late rescue loses the hazard bonus.')+
    Object.entries(crew).map(([id,p])=>mini(p.name+' · '+p.role,p.bio)).join('')+'</div></section>'
}

export function createBasin(root,storage,{exit,forward,cue}){
  const doc=root.ownerDocument
  let q,book=false,reset=false,inGame=false,already=false,durable=!!storage,land
  const faces={}
  try{q=recoverBasin(storage?.getItem(SAVE))}catch{durable=false}
  q??=newBasin(seed())
  function save(){
    try{storage?.setItem(SAVE,basinSave(q))}catch{durable=false}
  }
  function draw(focus){
    const pick=q.phase==='brief',done=q.phase==='end'
    const offset=pick&&focus&&Object.hasOwn(crew,focus)?root.scrollTop:0
    const list=orders(q)
    const title=pick?'Search and rescue':done?'Charter closed':'Kestrel-4'
    root.dataset.state=book?'notes':pick?'brief':done?'end':'field'
    const header='<header>'+btn('exit','‹ &nbsp; '+(inGame?'Ship’s log':'Menu'),'class="tb-back"')+
      '<div class="tb-idcode">Order 41 <span>/ &nbsp; '+title+'</span></div>'+(!pick&&!done?watch(q):'')+
      btn('notes',book?'Close notes':'Field notes'+(q.notes.length?' · '+q.notes.length:''),'class="tb-back"')+'</header>'
    const main=book?notes(q):
      '<div class="tb-grid"><div class="tb-visual">'+(pick||done?portraitPlate(done)+(pick?brief(q):'<div class="tb-brief">'+kicker('Order 41 / Search and rescue')+'<h1>Five fly home.</h1><p>Novak sleeps on the upper bunk. Cal has asked us to leave the light on.</p></div>'):coords(q,list))+'</div>'+
      '<section class="tb-main" aria-label="Expedition orders" tabindex="-1">'+(pick?selectCrew(q):done?reset?
        kicker('Field reconstruction')+'<h2>Fly the rescue again?</h2><p>This replaces the field record. Both flight saves and any evidence already aboard will stay intact.</p>'+btn('again','Start another rescue','class="tb-go"')+btn('cancel','Keep this record','class="tb-back"'):final(q,inGame,already):decision(q,list))+'</section></div>'
    root.innerHTML='<div class="tb-frame">'+header+main+'<footer><span>Meridian Survey Command &nbsp; / &nbsp; 2149</span><span role="status">'+(durable?'Recorder on':'Tab only · storage unavailable')+'</span></footer></div>'
    for(const box of root.querySelectorAll('[data-portrait]')){
      const id=box.dataset.portrait
      if(!faces[id]){
        const img=doc.createElement('img')
        img.src=portraits[id]
        img.alt=descriptions[id]||''
        faces[id]=img
      }
      box.append(faces[id])
    }
    const map=root.querySelector('.tb-plot')
    if(map){
      land??=relief(doc)
      if(!faces.terrain){
        const plate=doc.createElement('img')
        plate.className='tb-survey'
        plate.src=hillshade
        plate.alt=''
        faces.terrain=plate
      }
      map.prepend(land,faces.terrain)
    }
    root.scrollTop=offset
    const target=(focus?root.querySelector('[data-tern="'+focus+'"]'):null)||root.querySelector('.tb-main')||root.querySelector('[data-tern=notes]')
    target?.focus({preventScroll:true})
    if(pick&&Object.hasOwn(crew,focus))target?.scrollIntoView?.({block:'nearest'})
  }
  function act(id){
    if(root.hidden)return
    if(id==='notes'){book=!book;draw(book?'notes':'');return}
    if(id==='exit')return exit()
    if(book)return
    if(id==='replay'||id==='cancel'){reset=id==='replay';draw();return}
    if(id==='again'&&reset){reset=false;q=newBasin(seed());save();draw();return}
    if(id==='bridge'&&q.phase==='end')return forward(q)
    if(!advance(q,id))return
    save()
    cue({type:q.pending||q.report?.roll?'dice':id==='splint'||id==='hoist'?'seam':'tap',long:id==='launch'})
    draw(q.phase==='brief'?id:q.report&&!q.pending?'continue':null)
  }
  function click(e){
    const b=e.target.closest('button')
    if(b&&!b.disabled)act(b.dataset.tern||b.dataset.map)
  }
  function key(e){
    if(root.hidden||e.altKey||e.metaKey||e.ctrlKey||e.defaultPrevented)return
    const choices=[...root.querySelectorAll('.tb-main button:not(:disabled)')]
    const num=Number(e.code.match(/^(?:Digit|Numpad)([1-9])$/)?.[1])
    let cmd
    if(e.code==='Escape')cmd=book?'notes':reset?'cancel':'exit'
    else if(e.code==='KeyL')cmd='notes'
    else if(num)cmd=choices[num-1]?.dataset.tern
    else if(!book&&e.code==='Enter'&&!e.target.closest?.('button')&&q.report)cmd='continue'
    if(cmd){
      e.preventDefault()
      if(!e.repeat)act(cmd)
    }else if(e.code==='Tab'){
      const all=[...root.querySelectorAll('button:not(:disabled)')]
      const i=all.indexOf(doc.activeElement)
      if(e.shiftKey&&i<=0||!e.shiftKey&&i===all.length-1){
        e.preventDefault()
        all[e.shiftKey?all.length-1:0].focus()
      }
    }else if(e.repeat&&(e.code==='Enter'||e.code==='Space'))e.preventDefault()
  }
  root.addEventListener('click',click)
  doc.defaultView.addEventListener('keydown',key)
  return {
    open(aboard,imported){
      inGame=aboard
      already=imported
      book=reset=false
      draw()
    },
    read:()=>q,
    dispose(){
      root.removeEventListener('click',click)
      doc.defaultView.removeEventListener('keydown',key)
    }
  }
}
