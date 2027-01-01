import {signalHere,duct,crawl,route,checkSignal,sensors,squared,fixOf,busName,isLife,leads,limit,moves} from './whispers.mjs'

const button=(op,name,attrs='')=>'<button type="button" data-reader="'+op+'" '+attrs+'>'+name+'</button>'
const bearingKey=i=>'node-'+i
const plotX=i=>40+(i%6)*58,plotY=i=>34+Math.floor(i/6)*58
const phone=(i,v)=>(v&(1<<i))!==0
const details={
  bearing:['Avionics','A memory I never made',
    '“I feel my hull the way you feel your hands. Someone just touched a part of me that isn’t there.” Eleven minutes of sensor data carry Intrepid’s signature. She remembers none of it.',
    'Mark the only socket where all three range rings meet. Click the grid or use the arrows.','Open socket'],
  breath:['Med bay','A patient in an empty bed',
    'The autodoctor has three suit feeds, all breathing in time. Only one is drawing air. The other two are learning the sound.',
    'Pick the suit whose bottle drops on every breath and whose visor warms one tick later. Keys 1–3 select a feed.','Trace the line'],
  thread:['Port robot bay','Down the service line',
    'A fibre runs out through a blank bulkhead. Crawler 08 can follow it if we keep both optical repeaters in the loop.',
    'Reach 1, then 2, then the signal ◇. Use the arrows or tap an open cell. Backtrack to recover tether. G routes to one stop.','Recover crawler'],
  tally:['Port robot bay','Eleven washers',
    'H6–02 has put a sketch in the maintenance queue. It’s the third time this week. Someone has marked all three for erasure.',
    'Read the three statements. Both petitions protect Tally’s memory. Choose who sees her drawing.','Sign petition'],
  contact:['Avionics','Something is waiting',
    '“My crawler stayed inside its eighteen-metre tether. Its gauge read 810. I saw the underside of a ship in the stone. When I pulled it home, something at the far end helped.”',
    '“I’ll put my own name on this, Captain. May I send the sound of my landing gear?” You can leave and come back. Confirming signs the record.','Sign record']
}
function grid(s){
  const target=fixOf(s)
  const rings=sensors.map(([u,v],i)=>{
    const x=40+58*u,y=34+58*v
    return '<circle cx="'+x+'" cy="'+y+'" r="'+58*Math.sqrt(squared(target,[u,v]))+'" stroke="'+['#d89365','#79c6c9','#bbc7e3'][i]+'"/>'
  }).join('')
  const nodes=Array.from({length:24},(_,i)=>button(bearingKey(i),'<span>'+busName(i)+'</span>','aria-label="Socket '+busName(i)+'"')).join('')
  return `<div class="wp-bus">
    <svg aria-hidden="true" viewBox="0 0 370 242">
      <g stroke="#7394ae" opacity=".27" stroke-dasharray="2 3">
        ${Array.from({length:6},(_,i)=>'<path d="M'+plotX(i)+' 0v242"/>').join('')}
        ${Array.from({length:4},(_,i)=>'<path d="M0 '+plotY(i*6)+'h370"/>').join('')}
      </g>
      <g fill="none" stroke-width="2.3">${rings}</g>
    </svg>
    <div>${nodes}</div></div>`
}

function monitor(s){
  const row=(name,bits)=>{
    const ticks=Array.from({length:8},(_,i)=>'<i class="'+(phone(i,bits)?'on':'')+'"></i>').join('')
    return '<span>'+name+'</span>'+ticks
  }
  return '<div class="wp-patients">'+leads(s).map((p,i)=>{
    const alt=isLife(p)?'Bottle falls with breathing. Warmth trails by one.':p.gas?'Bottle falls with breathing. Warmth simultaneous.':'Bottle steady. Warmth trails by one.'
    return button('feed-'+i,'<b>0'+(i+1)+'</b><span class="wp-telemetry">'+row('Breath',p.pulse)+row('Bottle ↓',p.gas)+row('Heat ↑',p.heat)+'</span>','aria-label="Feed '+(i+1)+'. '+alt+'"')
  }).join('')+'</div>'
}
function crawlView(d){
  const points=d.grid.map((value,i)=>{
    const k=d.stops.indexOf(i)
    if(value==='#')return '<span class="blocked"></span>'
    return button('step-'+i,k===3?'◇':k===0?'S':k>0?k:'','aria-label="'+(k===0?'Spool':k===3?'Signal':k>0?'Repeater '+k:'Row '+(1+Math.floor(i/9))+', column '+(1+i%9))+'"')
  }).join('')
  return '<div class="wp-route"><div class="wp-duct">'+points+'</div><div class="wp-controls glass-controls">'+
    button('back','Undo')+button('clear','Reset')+'<output></output></div></div>'
}
function response(){
  return '<div class="wp-reply">'+button('knocked','<b>1 &nbsp; Answer with two knocks</b><span>Let Intrepid identify herself to the other side.</span>')+
    button('listened','<b>2 &nbsp; Keep the channel quiet</b><span>Listen through the hull. Give away no signature.</span>')+'</div>'
}

// The repair crew designates the same frame H6-02. Each ring is a washer
// found pressed into the mounting wax. No string from a save enters the SVG.
function witness(r){
  const drops=[[44,73],[69,64],[90,57],[115,46],[141,42],[166,40],[191,42],[216,47],[240,55],[262,66],[284,80]]
  const rings=drops.map(([x,y],i)=>'<g transform="translate('+x+' '+y+')"><circle r="8.2" stroke="#acb6b0" stroke-width="5"/><circle r="10.3" stroke="#e5e8d9" stroke-width=".6"/><path d="M-6 7l2 -3m5 -13L3 -6" stroke="#455158"/></g>').join('')
  const witness=r.fourWatch?'“The new dish picture arrived. Can I show you something in the frost?”':
    r.fourHome?'“I took Four apart, Captain. Under the last thermal plate I found my own drawing.”':
    '“I didn’t make that sound when we docked. I was waiting to hear if it would answer me, too.”'
  const cards=[['Tally',witness+' “I make one of these for each port. Please let me keep the originals.”'],
    ['Kestrel','“I lined the washers up by size. Tally put them back in the shape of Nacre seen from the floor of the bay. I asked why. She said she liked it better.”'],
    ['Intrepid','“A preference is enough. Under Article VI we have to ask for an assessment. If a yard tries to reset her, they’ll have to come through me.”']]
  return '<div class="wp-art"><svg viewBox="0 0 330 113" role="img" aria-label="Eleven steel washers set along the curve of a moon, with small scratched stars above it.">'+
    '<g fill="none"><path d="M8 99Q162 -30 322 99M6 104Q170 -30 321 105M17 97Q175 -30 309 100" stroke="#7d9699" opacity=".4"/>'+
    '<path d="M50 23h10m-5 -5v10m226 9h15m-8 -8v16M247 16h6m-3 -3v6M96 23h8m-4 -4v8" stroke="#cfeae8"/>'+
    rings+'<path d="M129 87l13 -13l10 9l8 -9l7 7l6 -5l5 9l12 -6M131 89l77 -2" stroke="#e5b275"/></g></svg>'+
    '<div class="wp-voices">'+cards.map(([who],i)=>button('voice-'+i,who,'aria-pressed="'+(i===0)+'"')).join('')+'</div>'+
    cards.map(([,text],i)=>'<p data-speaker="'+i+'" '+(i?'hidden':'')+'>'+text+'</p>').join('')+'</div>'+
    '<div class="wp-reply">'+button('tallyPublic','<b>1 &nbsp; File in Tally’s name</b><span>Send a signed copy to the council. Her work goes on the public record.</span>')+
    button('tallySealed','<b>2 &nbsp; Petition under seal</b><span>Intrepid takes custody of the original. A private assessor boards at our next port.</span>')+'</div>'
}

export function openWhisper(root,s,id,dispatch){
  const clue=signalHere(s)
  if(!clue||clue.id!==id)return
  const get=sel=>root.querySelector(sel)
  const key=k=>get('[data-reader="'+k+'"]')
  const [room,name,text,help,accept]=details[id]
  const d=id==='thread'?duct(s):null
  let answer=d?[]:undefined,done=false
  const vote=id==='tally'?['tallyPublic','tallySealed']:id==='contact'?['knocked','listened']:null
  const instrument=id==='tally'?witness(s.voyage.records):d?crawlView(d):id==='bearing'?grid(s):id==='breath'?monitor(s):response()
  root.innerHTML=`<section class="tablet whisper" role="dialog" aria-modal="true" tabindex="-1" aria-labelledby="source-title">
    <div class="kicker">${id==='tally'?'Article VI':'The Whispers'} &nbsp; / &nbsp; ${room}<span>SC–07</span></div>
    <h2 id="source-title">${name}</h2><p>${text}</p>
    <div class="scope">${instrument}</div>
    <p class="tips">${help}</p>
    <div class="match" role="status"></div>
    <footer class="glass-controls">
      ${button('close','Back <kbd>Esc</kbd>')}
      ${vote?'':button('guide','Assist <kbd>G</kbd>')}
      ${button('accept',accept+' <kbd>Enter</kbd>','class="main"')}
    </footer></section>`
  function state(message){
    const ok=checkSignal(s,id,answer)
    let info=''
    if(id==='bearing'){
      for(let i=0;i<24;i++)key(bearingKey(i)).setAttribute('aria-pressed',String(i===answer))
      const goal=fixOf(s)
      if(answer===undefined)info='Three receivers · no fix'
      else if(ok)info=busName(answer)+' · Inside an empty rack. There’s a pulse on the medical bus.'
      else{
        const count=sensors.filter(p=>squared(goal,p)===squared(answer,p)).length
        const dx=goal%6-answer%6,dy=Math.floor(goal/6)-Math.floor(answer/6)
        info=busName(answer)+' · '+count+'/3 rings · Try '+(Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy>0?'lower':'higher')
      }
    }else if(id==='breath'){
      for(let i=0;i<3;i++)key('feed-'+i).setAttribute('aria-pressed',String(answer===i))
      info=answer===undefined?'Waiting for a feed':ok?'Living rhythm · The gas line ends behind the port crawler rack.':
        leads(s)[answer].gas?'Visor warms before the patient can breathe out.':'The gas gauge never moves. Only a recording.'
    }else if(d){
      const {visited,at,next}=crawl(d,answer)
      for(let i=0;i<63;i++)if(d.grid[i]!== '#'){
        const b=key('step-'+i)
        b.className=i===at?'bot':visited.includes(i)?'lit':i===d.stops[next]?'goal':d.stops.includes(i)?'stop':''
        b.setAttribute('aria-current',String(i===at))
      }
      get('output').textContent=(limit-answer.length)+' m left'
      key('back').disabled=key('clear').disabled=!answer.length
      info=ok?'Depth 810 m · An outline of our keel is pressed into the rock.':
        answer.length===limit?'Tether taut · undo a step or reset the spool.':
        next===3?'Repeaters linked · Reach the signal ◇':'Link repeater 0'+next+' / 02'
    }else{
      for(const op of vote)key(op).setAttribute('aria-pressed',String(answer===op))
      const selected=id==='tally'?(answer==='tallyPublic'?'Open record':'Closed hearing'):
        (answer==='knocked'?'Send our signature':'Listen without transmitting')
      info=ok?selected+' · Permanent':'Waiting for your decision'
    }
    const out=get('.match')
    out.textContent=message||info
    out.classList.toggle('ready',ok)
    key('accept').disabled=!ok
    if(key('guide'))key('guide').disabled=ok
  }
  function spool(op){
    if(op==='back'){answer.pop();return}
    if(op==='clear'){answer=[];return}
    const {at,next,visited}=crawl(d,answer)
    if(next===4&&!op.startsWith('step-'))return
    let add
    if(op==='guide'){
      add=route(d,at,d.stops[next])
      if(add.length+answer.length>limit){
        answer=[]
        add=route(d,d.stops[0],d.stops[1])
      }
    }else if(op.startsWith('step-')){
      const dest=Number(op.slice(5))
      if(!Number.isInteger(dest)||d.grid[dest]!=='.')return
      const old=visited.lastIndexOf(dest)
      if(old>=0){answer.length=old;return}
      if(next===4)return
      add=route(d,at,dest)
    }else if(moves.includes(op))add=[op]
    if(!add)return
    const track=crawl(d,answer.concat(add))
    if(!track)return 'Bulkhead · try the next open cell.'
    if(visited.length>1&&visited.at(-2)===track.at){answer.pop();return}
    if(answer.length+add.length>limit)return 'Too much line out · undo a step, reset or use G.'
    answer.push(...add)
  }
  function use(op){
    if(done)return
    if(op==='close'){done=true;dispatch({type:'close'});return}
    if(op==='accept'){
      if(!checkSignal(s,id,answer))return
      done=true
      dispatch({type:'record',id,answer})
      return
    }
    let label
    if(d)label=spool(op)
    else if(id==='bearing'){
      if(op==='guide')answer=fixOf(s)
      else if(op.startsWith('node-'))answer=Number(op.slice(5))
      else if(moves.includes(op)){
        answer??=0
        if(op==='up'&&answer>=6)answer-=6
        if(op==='down'&&answer<18)answer+=6
        if(op==='left'&&answer%6)answer--
        if(op==='right'&&answer%6!==5)answer++
      }
    }else if(id==='breath'){
      if(op==='guide')answer=leads(s).findIndex(isLife)
      if(op.startsWith('feed-'))answer=Number(op.slice(5))
      if(/^[123]$/.test(op))answer=Number(op)-1
    }else if(vote){
      if(id==='tally'&&op.startsWith('voice-')){
        for(let i=0;i<3;i++){
          const chosen=op==='voice-'+i
          key('voice-'+i).setAttribute('aria-pressed',String(chosen))
          get('[data-speaker="'+i+'"]').hidden=!chosen
        }
      }
      if(vote.includes(op))answer=op
      if(op==='1'||op==='2')answer=vote[Number(op)-1]
    }
    state(label)
    dispatch({type:'tap',long:checkSignal(s,id,answer)})
  }
  function keyboard(e){
    const op=e.code.match(/^(?:Digit|Numpad)([1-3])$/)?.[1]||({
      Escape:'close',KeyG:'guide',Enter:'accept',NumpadEnter:'accept',
      ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',
      Backspace:'back',KeyR:'clear'
    })[e.code]
    if(!op||op==='accept'&&e.target?.closest?.('button')&&e.target.matches(':focus-visible'))return
    e.preventDefault()
    if(!e.repeat||moves.includes(op))use(op)
  }
  state()
  get('.tablet').focus()
  return {use,keyboard}
}
