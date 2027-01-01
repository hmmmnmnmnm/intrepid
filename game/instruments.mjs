import {clamp} from './math.mjs'
import {wreckOrder} from './dead-letter.mjs'
import {leadSignal} from './whispers.mjs'
import {watchLead} from './shipboard.mjs'
import {canHear} from './court.mjs'
import {bindCasebook} from './casebook.mjs'
import {controls,helmHint} from './helm.mjs'
import {paintApproach} from './approach.mjs'
import {paintScoop} from './scoop.mjs'
import {paintSuit} from './suit.mjs'
import {paintHUD} from './hud.mjs'

const text=(el,value)=>{if(el.textContent!==value)el.textContent=value}
const clock=t=>[Math.floor(t/3600),Math.floor(t/60)%60,Math.floor(t)%60].map(n=>String(n).padStart(2,'0')).join(':')
const pad=n=>String(n).padStart(2,'0')
const title=n=>n?n[0].toUpperCase()+n.slice(1):'Deck'
function element(tag,cls,value){
  const node=document.createElement(tag)
  if(cls)node.className=cls
  if(value)node.textContent=value
  return node
}
function button(action,key,label,main){
  const b=element('button',main?'main':'',label)
  b.type='button'
  b.dataset.do=action
  if(key)b.append(element('kbd','',key))
  return b
}
function populateLog(el,s,records,file) {
  const wrap=element('section','log')
  const header=element('header'),box=element('div','glass-controls')
  if(canHear(s))box.append(button('court','','Hearing',!s.voyage.hearing))
  box.append(button('close','Esc','Close'))
  header.append(element('div','kicker','SC–07   /   '+clock(s.time)),box)
  wrap.append(header,element('h2','',s.mode==='sandbox'?'Flight recorder':'Mission record'))
  const columns=element('div','columns')
  const messages=element('ol','scroll')
  for(const row of [...records].reverse()){
    const li=element('li','entry')
    li.append(element('small','',clock(row.time)+'   /   '+row.from),element('p','',row.text))
    messages.append(li)
  }
  if(!messages.childElementCount)messages.append(element('li','entry','No transmissions.'))
  const deck=element('section')
  deck.append(element('h3','',s.voyage.outside?'Field party':'Crew stations'),element('p','lead',s.mission.title==='Low Water'?s.voyage.outside?'Choose a waypoint to set a walking route.':'Enter any station to take a closer look. C returns you to the helm.':s.mission.objective+'. '+s.mission.hint))
  const stations=element('div','deck glass-controls')
  const extra=watchLead(s)
  const busy=s.nav.jumping||s.approach.active||s.scoop.active
  const signal=leadSignal(s)
  if(!s.voyage.outside&&signal&&!s.damage?.breach){
    const b=button('station-'+signal.station,'',signal.name)
    b.classList.add('lead-found','memory')
    b.append(element('span','',signal.label))
    b.disabled=!!busy
    stations.append(b)
  }
  if(s.voyage.outside){
    stations.append(button('fieldmap','N','Open site map'))
  }else for(const [id,room,sub] of [['bridge','Bridge','Command'],['lounge','Lounge','Crew deck'],['engineering','Workshop','Engineering'],['bay','Vehicle bay','Lower deck'],['lab','Survey lab','Foredeck']]){
    const b=button('station-'+id,'',room)
    b.disabled=!!busy
    const mark=extra?.room===id&&!s.damage?.breach
    if(mark)b.classList.add('lead-found')
    b.append(element('span','',mark?extra.label:sub))
    stations.append(b)
  }
  if(busy)deck.append(element('p','lead','Stations reopen after the manoeuvre.'))
  deck.append(stations)
  const files=element('section','documents')
  bindCasebook(files,s,messages,element,file)
  columns.append(files,deck);wrap.append(columns)
  el.replaceChildren(wrap)
  box.lastChild.focus()
}

export function instruments(doc){
  const el=id=>doc.getElementById(id)
  const canvas=el('instruments'),ctx=canvas.getContext('2d')
  const bar=el('actions'),touch=el('touch')
  const alert=el('caution'),radio=el('transmission'),centre=el('walk-centre')
  const padinput=(...items)=>{
    const row=element('div')
    for(const [code,label] of items){
      const b=element('button','',label)
      b.dataset.hold=code
      row.append(b)
    }
    return row
  }
  const stick=padinput(['KeyA','◀'],['ArrowUp','▲'],['KeyD','▶'],['KeyQ','Roll L'],['ArrowDown','▼'],['KeyE','Roll R'])
  const drive=padinput(['KeyW','Fwd'],['ShiftLeft','Boost'],['KeyS','Back'],['KeyX','Brake'])
  drive.className='turn'
  touch.append(stick,drive)
  const hasTouch=!!doc.defaultView.matchMedia?.('(any-pointer:coarse)')?.matches
  let w,h,ratio,barKey,records=[],queue=[],now=null,lastPaint=-1
  function resize(width,height,dpr){
    w=width;h=height;ratio=clamp(dpr,1,2)
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)
    ctx.setTransform(ratio,0,0,ratio,0,0)
  }
  function say(e,s) {
    if(e.type!=='log'||!e.text)return
    const entry={from:e.speaker||'Flight computer',time:s.time,text:e.text,tone:e.tone||'info'}
    if(records.at(-1)?.text===entry.text&&s.time-records.at(-1).time<3.5)return
    records.push(entry)
    if(records.length>120)records.shift()
    if(entry.tone==='warn'){
      queue=queue.filter(r=>r.from!=='Flight computer')
      now=null
      queue.unshift(entry)
    }else{
      if(!e.speaker)queue=queue.filter(r=>r.from!==entry.from)
      if(queue.length>=5)queue.shift()
      queue.push(entry)
    }
  }
  function announcements(s){
    const channel=s.view==='cockpit'?'bridge':s.view==='chase'&&!s.scoop.active&&!s.approach.active?'flight':'field'
    if(radio.dataset.channel!==channel)radio.dataset.channel=channel
    if(!now||s.time>=now.until){
      now=queue.shift()
      radio.hidden=!now
      if(now){
        const life=now.from==='Flight computer'?2.55:clamp(1+now.text.length/21,3.5,6.8)
        now.until=s.time+life
        text(el('sender'),now.from)
        text(el('message'),now.text)
        radio.dataset.tone=now.tone
      }
    }
  }
  function setButtons(s,scanHeld){
    const commands=controls(s)
    const key=commands.map(t=>t[0]+t[2]).join('|')
    if(barKey!==key){
      barKey=key
      const first=commands[0]?.[0]
      bar.replaceChildren(...commands.map(([name,k,label],idx)=>button(name,k,label,idx===0&&!['view','walk'].includes(first))))
    }
    for(const b of bar.children){
      const id=b.dataset.do
      if(id==='assist'||id==='scan'){
        const state=id==='assist'?(s.scoop.active?s.scoop.guided:s.approach.active?s.approach.guided:s.flight.assist):scanHeld
        if(b.getAttribute('aria-pressed')!==String(!!state))b.setAttribute('aria-pressed',!!state)
      }
    }
  }
  function refresh(s,walk,held){
    const {mission:m,damage:d}=s
    const foot=s.view==='walk',free=s.mode==='sandbox'
    const outside=s.voyage.outside
    const nav=el('utility').firstElementChild
    if(outside!==(nav.dataset.do==='fieldmap')){
      nav.dataset.do=outside?'fieldmap':'nav'
      nav.title=outside?'Open site map (N)':'Plot a course (N)'
      nav.firstChild.textContent=outside?'Site map ':'Chart '
      el('utility').querySelector('[data-do="engineering"]').hidden=outside
    }
    const label=foot?title(s.room):free&&!['Low Water','Dead Letter'].includes(m.title)?'Free flight':m.title
    text(el('mission-code'),label)
    text(el('stage-index'),foot?'SC–07':free?(s.place==='atmosphere'?'Estuary':title(s.place)):pad(m.stage+1)+'  /  06')
    text(el('directive'),s.voyage.wreck?wreckOrder(s.voyage.records):m.objective)
    text(el('instruction'),helmHint(s))
    const caution=d.breach?(d.manual||d.bot?(d.manual?'Workshop':'Patch')+'  /  Repair '+Math.floor(d.repair*100)+'%':d.isolated?'Hull breach · Section isolated':'Pressure loss · Isolate section'):
      s.combat.overheated&&s.entities.some(e=>e.hostile&&!e.dead)?'Cooling barrels':d.hull<30?'Hull critical':''
    alert.hidden=!caution
    if(caution)text(alert,caution)
    const prompt=foot?walk.prompt(s):''
    el('station').hidden=!prompt
    if(prompt)text(el('station'),prompt)
    centre.hidden=!foot
    touch.hidden=!hasTouch||foot||s.landed||s.nav.jumping||s.voyage.docked
    announcements(s)
    setButtons(s,held)
  }
  function draw(s,markers,walk,scanHeld){
    ctx.clearRect(0,0,w,h)
    if(s.view!=='walk'||s.voyage.outside){
      ctx.save()
      if(s.voyage.outside)paintSuit(ctx,w,h,s)
      else if(s.approach.active)paintApproach(ctx,w,h,s)
      else if(s.scoop.active)paintScoop(ctx,w,h,s)
      else if(!s.landed&&!s.voyage.docked)paintHUD(ctx,w,h,s,markers)
      ctx.restore()
    }
    if(Math.abs(s.time-lastPaint)>.055||barKey===null){
      refresh(s,walk,scanHeld)
      lastPaint=s.time
    }
  }
  function reset(log=[]){
    records=log.slice(-120);barKey=null;queue=[];now=null;lastPaint=-1
    radio.hidden=true
  }
  return {draw,say,resize,reset,log:(s,file)=>populateLog(el('logbook'),s,records,file),records:()=>records,
    clear:()=>{ctx.clearRect(0,0,w,h);barKey=null},force:()=>{lastPaint=-1}}
}
