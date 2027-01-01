import {openWhisper} from './whisper-reader.mjs'
import {openPost} from './mail-reader.mjs'
import {portFile,readingsAt} from './low-water.mjs'
import {specimen,keys} from './shipboard.mjs'
import {clamp} from './math.mjs'

// These sources are legible without sound. Reference traces come from the
// survey cell. The third and fourth channels are common to both expeditions.
const readings={
  skiff:{
    title:'Survey skiff',instrument:'Estuary · wreck 12',
    text:'The bilge is dry. A trail of wet sand runs up the inside of the windscreen and along the cabin roof. The compass needle is set in a lump of glass.',
    instruction:'Rotate the compass. Find the bearing where all three range rings meet.',
    kind:'direction',label:'Bearing',centre:17,value:4,units:'°'
  },
  hydrophone:{
    title:'Flood line',instrument:'Estuary · deep hydrophone',
    text:'Someone has been lowering this microphone every day for six years. It should be three kilometres down. Yet we can hear a small boat knocking against a jetty.',
    instruction:'Move the time marker to the one tide peak shared by the sea and the borehole.',
    kind:'tides',label:'High water',centre:9,value:16,units:'h'
  },
  orchard:{
    title:'The listening trees',instrument:'Estuary · root chamber',
    text:'The branches turn to follow the sound of our boots. A stem grows into an empty diving helmet. Air bubbles well out of the earpiece, one at a time.',
    instruction:'Give the orchard the reflection of the five knocks. Two long, then three short.',
    kind:'tap',pattern:'--...'
  },
  mast: {
    title:'Recorder mast', instrument:'Vesper · weather station 06',
    text:'The dish motor is seized. The signal cable still jumps against the mast every few seconds. Someone has stripped the insulation back to bare copper.',
    instruction:'Isolate the electrical test pulse. Centre the three narrow peaks under the reference trace.',
    kind:'trace',label:'Delay',units:'ms',centre:13,value:5
  },
  fossil: {
    title:'Mineral vein', instrument:'Vesper · contact pickup',
    text:'A branching seam of glass cuts through the bedding plane. Two waves move against the wind. The second starts before the first one reaches the end of the seam.',
    instruction:'Slide the pickup along the seam until the two low crests line up.',
    kind:'trace',label:'Offset',units:'cm',centre:8,value:17
  },
  resonator: {
    title:'Kit’s field cell',instrument:'Vesper · instrument case 27',
    text:'An empty cradle. The same connector as the spare we brought from Caldera. Someone has cut five marks into the case. Three small. Two long.',
    instruction:'Seat the cell and tap out the five marks in order.',
    kind:'tap', pattern:'...--'
  },
  airlock: {
    title:'Last pressure cycle',instrument:'Nacre · inner lock',
    text:'The outpost clock is still running. The outer seal is intact. Something drew the air into the sample vault while the night shift slept.',
    instruction:'Move the time cursor to the first minute at zero cabin pressure.',
    kind:'pressure',label:'Local time',centre:17,value:7
  },
  quarters: {
    title:'Bunk six',instrument:'Nacre · private spool',
    text:'A boot rests on the microphone key. The recorder holds eight hours of breathing, a whispered list of stars, then the same list again, spoken much more slowly.',
    instruction:'Line up the breath before each word to recover the first recording.',
    kind:'trace',label:'Phase',units:'ms',centre:7,value:16
  },
  lab: {
    title:'Vacuum bell',instrument:'Nacre · materials lab',
    text:'A shard of Vesper hangs inside the bell. A handwritten note on the wall reads “Do not play back a human voice in here.” The speaker wires have been cut.',
    instruction:'Null the loudspeaker pickup. Bring the amber reflection onto the real trace.',
    kind:'trace',label:'Delay',units:'ms',centre:15,value:2
  },
  recorder: {
    title:'Black box',instrument:'Nacre · station recorder',
    text:'Two recordings carry the same ident. The lines lie almost on top of each other. After the pressure drops only the lower channel keeps speaking.',
    instruction:'Align the two tracks to subtract what they share. The gaps belong to the second voice.',
    kind:'trace',label:'Subtraction',units:'ms',centre:10,value:1
  },
  notice: {
    title:'A berth wanted',instrument:'Freight board · local notice',
    text:'“One suit locker and one berth, outbound only. Will work passage. If somebody has already put up this notice in my name, please give them the berth instead.”',
    instruction:'Signed K. Vale. No posting time. The printer is out of paper.',
    kind:'read'
  },
  scope: {
    title:'Cold return',instrument:'Observatory · narrowband',
    text:'The port telescope is parked on a dark patch just outside the shipping lane. Every five sweeps a fine line appears on the scope, running against the drift of the background stars.',
    instruction:'Match the return to the timing line from Intrepid’s transponder.',
    kind:'trace',label:'Delay',units:'ms',centre:12,value:4
  }
}

const label=(p,n)=>p.kind==='direction'?String((n*15)%360).padStart(3,'0')+'°':p.kind==='pressure'?'03:'+String(n).padStart(2,'0'):n+' '+p.units
const number=n=>Number(n.toFixed(2))
function wave(id,x){
  const narrow=id==='mast',double=id==='fossil'
  const peaks=narrow?[.32,.45,.58]:double?[.39,.65]:id==='quarters'?[.25,.46,.61,.69]:[.26,.4,.54,.66,.79]
  let y=0
  for(const [i,v] of peaks.entries()){
    const width=double?.046:narrow?.008:.015+.006*(i%2)
    const d=(x-v)/width
    y+=Math.exp(-d*d)*(narrow||double?.8:Math.cos(d*3.1)*(.95-i*.084))
  }
  return y
}

function path(fn){
  let d=''
  for(let i=0;i<=288;i++)d+=(i?'L':'M')+(i*2)+' '+number(fn(i/288))
  return d
}

const graphHead=`<svg class="trace" aria-hidden="true" viewBox="0 0 576 230" fill="none">
  <defs><pattern id="graduation" width="24" height="20" patternUnits="userSpaceOnUse">
  <path d="M24 0H0V20" stroke="#648ca4" opacity=".25" stroke-width="1"/>
  <path d="M0 10H3M12 0V2" stroke="#87b0c3" opacity=".55"/></pattern></defs>
  <rect width="576" height="220" fill="url(#graduation)"/>`
function scope(id,p,n,matched){
  const color=matched?'#acffcd':'#ffc068'
  if(p.kind==='direction'){
    const pt=(angle,r)=>[288+Math.sin(angle)*r,115-Math.cos(angle)*r].map(number)
    const spin=n*Math.PI/12,target=p.centre*Math.PI/12
    const [tx,ty]=pt(target,69),[x,y]=pt(spin,69)
    const rings=[.17,2.67,4.58].map(a=>{
      const [cx,cy]=pt(a,94)
      const d=Math.hypot(tx-cx,ty-cy)
      return '<circle cx="'+cx+'" cy="'+cy+'" r="'+number(d)+'" stroke="#84ece6" stroke-width="1.6"/>'+
        '<circle cx="'+cx+'" cy="'+cy+'" r="4" fill="#84ece6"/>'
    }).join('')
    return graphHead+'<circle cx="288" cy="115" r="99" stroke="#7590a0" stroke-dasharray="4 9"/>'+rings+
      '<path d="M288 115L'+x+' '+y+'" stroke="'+color+'" stroke-width="3"/>'+
      '<circle cx="'+x+'" cy="'+y+'" r="9" stroke="'+color+'" stroke-width="2"/>'+
      '<text x="300" y="19" font-family="monospace" font-size="14" fill="#fbe9c6">N</text></svg>'
  }
  if(p.kind==='tides'){
    const rise=(t,cycle)=>(.5+.5*Math.cos((t*24-p.centre)*2*Math.PI/cycle))**2
    return graphHead+'<path stroke="#86dcd5" stroke-width="3" d="'+path(t=>92-74*rise(t,12))+'"/>'+
      '<path stroke="#c5d9ed" stroke-width="3" d="'+path(t=>190-74*rise(t,7.5))+'"/>'+
      '<path stroke="'+color+'" stroke-width="2" d="M'+n*24+' 0v195"/>'+
      '<g fill="#bedbeb" font-size="14" font-family="monospace">'+
      [0,6,12,18,24].map(h=>'<text x="'+clamp(h*24-8,5,554)+'" y="218">'+h+'</text>').join('')+
      '<text x="7" y="17">SEA</text><text x="7" y="113">WELL</text></g></svg>'
  }
  if(p.kind==='pressure'){
    const pressure=t=>Math.min(1,Math.max(0,(17-t)/4))*(.992+.008*Math.sin(t*9))
    const x=n*24
    return graphHead+`<path stroke="#76e3df" stroke-width="3" d="${path(t=>190-pressure(t*24)*143)}"/>
    <path d="M0 190H576" stroke="#cdd9f0" stroke-dasharray="7 4"/>
    <g fill="#b5d8eb" font-size="14" font-family="monospace"><text x="6" y="32">101 kPa</text><text x="5" y="181">0</text>
    ${[0,6,12,18,24].map(a=>`<text x="${clamp(a*24-21,3,528)}" y="215">03:${String(a).padStart(2,'0')}</text>`).join('')}</g>
    <path d="M${x} 3V199" stroke="${color}" stroke-width="2"/>
    <circle cx="${x}" cy="${number(190-143*pressure(n))}" r="5" fill="${color}"/></svg>`
  }
  return graphHead+`<path d="M0 114H576" stroke="#bee5f6" opacity=".3"/>
    <path d="${path(t=>114-85*wave(id,t))}" stroke="#80ece6" stroke-width="2.6"/>
    <path d="${path(t=>114-85*wave(id,t+(p.centre-n)*.017)+Math.sin(t*133)*1.6)}" stroke="${color}" opacity=".95" stroke-width="2"/>
    <g font-size="13" font-family="monospace" letter-spacing="1.5">
    <text x="9" y="22" fill="#80ece6">REF / 01</text>
    <text x="566" y="213" text-anchor="end" fill="${color}">RETURN / 02</text></g></svg>`
}

function marks(sequence,typed){
  return sequence.split('').map((mark,i)=>
    `<i class="${mark==='.'?'short':'long'}${typed.length>i?typed[i]===mark?' lit':' error':''}"></i>`).join('')
}

export function createReader(root,dispatch,exposure){
  let packet
  const doc=root.ownerDocument
  const win=doc.defaultView
  let id,p,n,typed,review,folded=true
  const get=q=>root.querySelector(q)
  function matched(){
    return review||p.kind==='read'||((p.kind==='tap'||p.kind==='keypad')?p.pattern===typed:p.centre===n)
  }
  function draw(){
    const ready=matched()
    const plot=get('.sample')
    if(p.kind==='keypad'){
      const preview=get('.playback')
      preview.hidden=!ready
      get('.digits').hidden=ready
      get('.slips').hidden=ready
      get('output').textContent=typed.padEnd(4,'–').replace(/(..)(..)/,'$1  /  $2')
    }else if(p.kind==='tap'){
      plot.innerHTML=`<div class="knocks" aria-label="${p.pattern==='...--'?'Three short, two long':'Two long, three short'}">${marks(p.pattern,typed)}</div>`
      get('output').textContent=typed.length===5&&!ready?'Sequence rejected':typed.length+' / 5'
    }else if(p.kind!=='read'){
      plot.innerHTML=scope(id,p,n,ready)
      get('output').textContent=label(p,n)
      get('input').value=n
      get('input').setAttribute('aria-valuetext',label(p,n))
    }
    const ok=get('[data-reader=accept]')
    ok.disabled=!ready
    const info=get('.match')
    info.textContent=review?'Filed in the survey log':ready?(p.kind==='read'?'Ready to file':'Signal acquired'):p.kind==='keypad'?(typed.length===4?'Unrecognised pair · enter a new number':'Awaiting both references'):p.kind==='tap'?'Listening':p.kind==='pressure'?'Sampling':Math.round(100/ (1+Math.abs(p.centre-n)*.19))+'% correlation'
    info.classList.toggle('ready',ready)
  }
  function use(action){
    if(folded||root.hidden)return
    if(packet)return packet.use(action)
    if(action==='close'){dispatch({type:'close'});return}
    if(action==='accept'){
      if(matched()){
        folded=true
        dispatch(p.kind==='keypad'?{type:'record',id,answer:typed}:{type:'record',id})
      }
      return
    }
    if(review)return
    if(p.kind==='keypad'){
      if(action==='clear')typed=''
      else if(action==='back')typed=typed.slice(0,-1)
      else if(!matched()&&/^\d$/.test(action)){
        if(typed.length===4)typed=''
        typed+=action
        dispatch({type:'tap'})
      }
    }
    if(p.kind==='tap'){
      if(action==='clear')typed=''
      if(action==='short'||action==='long'){
        if(typed.length===p.pattern.length)typed=''
        typed+=action==='short'?'.':'-'
        dispatch({type:'tap',long:action==='long'})
      }
    }else if(action==='left'||action==='right')n=clamp(n+(action==='left'?-1:1),0,24)
    if(action==='guide'){
      if(p.kind==='tap'||p.kind==='keypad')typed=p.pattern
      else n=p.centre
    }
    draw()
  }
  function keyboard(e){
    if(folded||root.hidden||e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey)return
    if(packet)return packet.keyboard(e)
    if(p.kind==='keypad'&&e.key==='Enter'&&e.target?.closest?.('summary,button'))return
    const digit=p.kind==='keypad'&&e.code.match(/^(?:Digit|Numpad)(\d)$/)
    const op=digit?digit[1]:p.kind==='keypad'&&e.code==='Backspace'?'back':({Escape:'close',KeyG:'guide',Enter:'accept',NumpadEnter:'accept',
      ArrowLeft:'left',ArrowRight:'right',Digit1:'short',Digit2:'long',Backspace:'clear'})[e.code]
    if(!op)return
    if(op==='accept'&&e.target?.closest?.('button')&&e.target?.matches?.(':focus-visible')&&e.target.dataset.reader==='close')return
    e.preventDefault()
    if(!e.repeat||op==='left'||op==='right')use(op)
  }
  const click=e=>{const name=e.target.closest('[data-reader]')?.dataset.reader;if(name)use(name)}
  const input=e=>{
    if(!e.target.matches('input'))return
    if(packet)return packet.use('input',+e.target.value)
    n=+e.target.value
    draw()
  }
  function open(s,site){
    packet=openWhisper(root,s,site,dispatch)||openPost(root,s,site,dispatch,exposure)
    if(packet){folded=false;return true}
    const onboard=specimen(s,site)
    if(!onboard&&!Object.hasOwn(readings,site))return false
    id=site
    p=onboard||(id==='notice'||id==='scope'?portFile(s,id,readings[id]):readings[id])
    folded=false
    review=readingsAt(s,id)
    n=review?p.centre:p.value
    typed=review?p.pattern:''
    const button=(op,name)=>`<button data-reader="${op}" type="button">${name}</button>`
    const tuner=p.kind==='tap'?button('short','1 &nbsp; Short')+button('long','2 &nbsp; Long')+button('clear','Reset'):
      p.kind==='read'?'':button('left','−')+`<input aria-label="${p.label}" type="range" min="0" max="24" step="1" value="${n}" />`+button('right','+')
    root.innerHTML=`<section class="tablet" tabindex="-1" aria-labelledby="source-title" role="dialog" aria-modal="true">
      <div class="kicker">${p.instrument}<span>SC–07</span></div>
      <h2 id="source-title">${p.title}</h2>
      <p>${p.text}</p>
      <div class="scope">${p.kind==='read'?'':`<div class="axis"><span>${p.label||'Contact key'}</span><output></output></div>`}
        <div class="sample">${p.kind==='keypad'?keys(p):p.illustration||''}</div>
        <div class="glass-controls dial" ${review||p.kind==='read'||p.kind==='keypad'?'hidden':''}>${tuner}</div>
      </div>
      <p class="tips">${review?'Your survey cell has a copy of this reading.':p.instruction}</p>
      <div class="match" role="status"></div>
      <footer class="glass-controls">${button('close','Back <kbd>Esc</kbd>')}${review||p.kind==='read'?'':button('guide','Assist <kbd>G</kbd>')}
        <button class="main" type="button" data-reader="accept">${review?'Return':p.submit||'Record'} <kbd>Enter</kbd></button>
      </footer>
    </section>`
    draw()
    get('.tablet').focus()
    return true
  }
  root.addEventListener('click',click)
  root.addEventListener('input',input)
  win.addEventListener('keydown',keyboard)
  return {open,hide:()=>{folded=true},dispose(){
    root.removeEventListener('click',click)
    root.removeEventListener('input',input)
    win.removeEventListener('keydown',keyboard)
  }}
}
