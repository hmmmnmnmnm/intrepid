import {canRead,stations} from './dead-letter.mjs'
import {clamp} from './math.mjs'

const words={
  switchboard:['Emergency bus','The carousel has stalled',
    'Each sorter has a pair of feeds. One fuse in every pair has blown. Route power through the unbroken tracks.',
    'Press 1, 2 or 3 to throw a switch. A broken line marks a blown fuse.','Restore power'],
  post:['Dead letter office','One envelope left',
    'The address is in your own hand. You have never been aboard Sable. The envelope is thirty-nine years old.',
    'There is a glass negative folded into the paper. A note on the back reads “Keep the window shut until I call.”','File letter'],
  darkroom:['Plate archive','Silver on glass',
    'The date on the sleeve is thirty-nine years before the launch of Intrepid. Someone has been back to change the developer.',
    'Adjust the enlarger with the arrow keys. Bring the two registration marks together.','Keep print'],
  wire:['Listening booth','A call for the captain',
    'The wire starts to turn. Your own voice says, “I’m three ports from home. If you can hear me, please finish my round.”',
    'The choice is permanent once you confirm it. You can leave now and come back later.','Confirm']
}

function envelope(){
  return `<div class="mail-envelope">
    <div class="mail-stamp">SC<br>17</div><small>DSS SABLE  &nbsp; / &nbsp;  VIA RING POST</small>
    <div>To the Captain of <em>Intrepid</em><br>in the place where I should be</div>
    <div class="mail-cancel">ROUTE 17<br>UNCLAIMED</div>
    <small>HOLD FOR COLLECTION  &nbsp; · &nbsp;  BAG 04</small>
  </div>`
}

function relays(){
  return '<div class="mail-relays">'+[1,2,3].map(n=>
    `<button type="button" data-reader="${n}" aria-label="Sorter ${n}">
      <span>${n} &nbsp; / &nbsp; FEED</span>
      <svg viewBox="0 0 142 110" aria-hidden="true"></svg><b></b>
    </button>`).join('')+'</div>'
}

function circuit(el,i,bits){
  const up=!!(bits&(1<<i))
  const good=up===(i!==1)
  const t=up?26:82
  const line=y=>{
    const working=(y===26)===(i!==1)
    const color=t===y?(working?'#85f4d6':'#ff9375'):'#849ca9'
    const trace=working?'h50':'h18l-3 -6m20 12l-3 -6h18'
    return `<g stroke="${color}" fill="none" stroke-width="2.4">
      <circle cx="63" cy="${y}" r="4"/><path d="M67 ${y}${trace}H130V55"/>
      <rect x="78" y="${y-9}" width="29" height="18" rx="3" stroke-width="1.2"/>
    </g>`
  }
  el.querySelector('svg').innerHTML=line(26)+line(82)+
    `<path stroke="#ffca80" stroke-width="4" d="M5 54H24L59 ${t}" fill="none"/>
    <circle cx="24" cy="54" r="6" fill="#122230" stroke="#ffca80" stroke-width="2"/>
    <circle cx="130" cy="54" r="5" fill="${good?'#85f4d6':'#ff9375'}"/>`
  el.setAttribute('aria-pressed',String(up))
  el.dataset.ready=String(good)
  el.querySelector('b').textContent=(up?'A':'B')+(good?'  ·  Live':'  ·  Open')
}

const offers=`<div class="mail-options">
  <button type="button" data-reader="seal"><b>1 &nbsp; Cut the wire</b><span>Seal the deck and receive 420 cr in salvage pay. The last letter stays here.</span></button>
  <button type="button" data-reader="courier"><b>2 &nbsp; Carry the post</b><span>Bring lens blanks to Caldera. Four deliveries pay 1,440 cr in all. No time limit.</span></button>
</div>`
function plate(source){
  return `<figure class="enlarger">
      <img alt="A glass plate showing Intrepid crossing the plane of the rings" src="${source}"/>
      <div class="negative-mask" aria-hidden="true"></div><i></i><i></i>
      <figcaption>SABLE &nbsp; / &nbsp; EXP. 417 &nbsp; ◇ &nbsp; 03:17</figcaption>
    </figure>
    <div class="glass-controls dial">
      <button type="button" data-reader="left" aria-label="Focus nearer">−</button>
      <input aria-label="Focus" type="range" min="0" max="24" step="1">
      <button type="button" data-reader="right" aria-label="Focus further">+</button>
    </div>`
}
const focus=15
const closed=()=>'<p class="mail-closed">Awaiting service</p>'

// The main field reader owns focus, keyboard listeners and Escape. Keep
// temporary switch positions and exposure separate from permanent records.
export function openPost(root,s,id,dispatch,source){
  if(!s.voyage.wreck||!stations.includes(id))return
  const r=s.voyage.records
  const [name,title,text,help,submit]=words[id]
  const locked=!canRead(r,id)
  const review=!!r[id]
  const get=sel=>root.querySelector(sel)
  const button=cmd=>get('[data-reader="'+cmd+'"]')
  const block=locked?(r.switchboard?'The spool needs a letter and a print. Search the mail office and plate archive.':'No current. Switch the sorting deck onto the emergency bus first.'):null
  const display=locked?closed():id==='switchboard'?relays():id==='post'?envelope():id==='darkroom'?plate(source):offers
  let n=review?focus:4, bits=review?5:0, choice=r.seal?'seal':r.courier?'courier':'',filed=false
  root.innerHTML=`<section class="tablet postal" tabindex="-1" aria-labelledby="source-title" role="dialog" aria-modal="true">
    <div class="kicker">Dead letter · ${name}<span>DSS SABLE</span></div>
    <h2 id="source-title">${locked?'Standby power':title}</h2>
    <p>${block||text}</p>
    <div class="scope">${display}</div>
    <p class="tips" ${locked||review?'hidden':''}>${help}</p>
    <div class="match" role="status"></div>
    <footer class="glass-controls">
      <button data-reader="close">Back <kbd>Esc</kbd></button>
      ${!review&&!locked&&['darkroom','switchboard'].includes(id)?'<button data-reader="guide">Assist <kbd>G</kbd></button>':''}
      <button type="button" class="main" data-reader="accept">${review||locked?'Return':submit} <kbd>Enter</kbd></button>
    </footer></section>`
  function draw(){
    let status='Ready to file',ready=true
    if(locked)status='Offline'
    else if(id==='switchboard'){
      for(let i=0;i<3;i++)circuit(button(i+1),i,bits)
      ready=bits===5
      status=ready?'Three live feeds  ·  Power available':'Open circuit'
    }else if(id==='darkroom'){
      const delta=n-focus
      const fig=get('figure'),range=get('input')
      fig.style.setProperty('--offset',delta*2+'%')
      fig.style.setProperty('--softness',Math.min(12,Math.abs(delta)*1.4)+'px')
      range.value=n
      range.setAttribute('aria-valuetext',delta?Math.abs(delta)+' stops '+(delta<0?'short':'past focus'):'Registered')
      ready=!delta
      status=ready?'Registered  ·  SC–07 Intrepid  ·  39 years ago':'Focus  '+String(n).padStart(2,'0')+' / 24'
    }else if(id==='wire'){
      for(const cmd of ['seal','courier'])button(cmd).setAttribute('aria-pressed',String(choice===cmd))
      ready=!!choice
      status=choice==='seal'?'Cut the wire  ·  420 cr':choice==='courier'?'Accept route 17  ·  First stop Caldera':'Select an answer'
    }
    const result=get('.match')
    result.textContent=review&&id!=='wire'?'Filed in your case book':status
    result.classList.toggle('ready',ready&&!locked)
    button('accept').disabled=!ready
    if(review)for(const control of root.querySelectorAll('.scope button,.scope input'))control.disabled=true
  }
  function use(op,value){
    if(filed)return
    if(op==='close'||op==='accept'&&(review||locked)){
      filed=true
      dispatch({type:'close'})
      return
    }
    if(locked||review)return
    if(op==='accept'){
      if(button('accept').disabled)return
      filed=true
      dispatch({type:'record',id,answer:choice||undefined})
      return
    }
    if(id==='switchboard'){
      if(op==='guide')bits=5
      else if(/^[123]$/.test(op)){bits^=1<<(Number(op)-1);dispatch({type:'tap'})}
    }
    if(id==='darkroom'){
      if(op==='input')n=clamp(value,0,24)
      if(op==='guide')n=focus
      if(op==='left'||op==='right')n=clamp(n+(op==='left'?-1:1),0,24)
    }
    if(id==='wire'){
      if(op==='1'||op==='seal')choice='seal'
      if(op==='2'||op==='courier')choice='courier'
    }
    draw()
  }
  function keyboard(e){
    const digit=e.code.match(/^(?:Digit|Numpad)([123])$/)
    const op=digit?.[1]||({Escape:'close',Enter:'accept',NumpadEnter:'accept',ArrowLeft:'left',ArrowRight:'right',KeyG:'guide'})[e.code]
    if(!op||op==='accept'&&e.target?.closest?.('button')&&e.target.matches(':focus-visible'))return
    e.preventDefault()
    if(!e.repeat||op==='left'||op==='right')use(op)
  }
  draw()
  get('.tablet').focus()
  return {use,keyboard}
}
