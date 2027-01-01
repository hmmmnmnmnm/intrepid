import './coverage.css'
import {trackReading} from './track-sample.js'
import {stations} from './orders.js'

// Guardian R13 film geometry. Each span gives the first and last held
// azimuth in a 5° row of R13-coverage.json (noBeamDirections). Single
// mount points come from Comparison.json (reliantOnOneMount).
const sweeps=[
  {range:'1,110 m',centre:'Vigilant',low:0,holds:[[200,205],[195,205],[195,205],[200,205]],single:[]},
  {range:'400 m',centre:'Intrepid',low:-5,holds:[[195,210],[190,215],[190,215],[190,215],[190,210],[195,210]],
    single:[[215,15],[190,-5]]},
  {range:'120 m',centre:'Intrepid',low:-25,holds:[[190,210],[185,220],[180,225],[175,230],[170,230],[170,230],
    [170,235],[170,235],[170,235],[170,230],[170,230],[175,225],[180,220],[185,215]],
    single:[[225,-20],[235,0],[230,30],[225,35],[215,-25],[180,-20],[175,-15],[170,-10]]}
]
const samples=2522 // 35 elevation rows × 72 bearings, plus the two poles.

function sector({holds,low,single}){
  let points=''
  for(let el=-30;el<=45;el+=5){
    const span=holds[(el-low)/5]
    for(let az=155;az<=245;az+=5){
      const x=41+(az-155)*3,y=105-el*2
      if(span&&az>=span[0]&&az<=span[1]){
        points+='<path d="M'+(x-2.4)+' '+(y-2.4)+'l4.8 4.8m-4.8 0l4.8-4.8" stroke="var(--gold)" stroke-width="1.6"/>'
      }else if(single.some(([a,e])=>a===az&&e===el)){
        points+='<circle cx="'+x+'" cy="'+y+'" r="3.5" fill="none" stroke="var(--ink)" stroke-width="1.6"/>'
      }else points+='<circle cx="'+x+'" cy="'+y+'" r="1.7"/>'
    }
  }
  return points
}

export function createCoverage(element,on){
  element.classList.add('r-sweep')
  element.innerHTML=`
    <p data-mask></p><svg viewBox="0 0 324 38" role="img" fill="#84d9d5" aria-label="Exercise bearings from the bow clockwise. Crosses mark the scout exclusion zone." data-bearings></svg>
    <p>Each mark spans 5° in the ship plane. Gold crosses protect a 54 m sphere around the displayed scout. This illustration omits terrain, mount limits and moving craft. It never authorizes fire.</p>
    <strong>R15 · Crossing track</strong>
    <p>Slide a contact around the ship at 1,110 m. Isolate R1P or B1P to see the next clear mount. Bow is 0°, starboard 90°.</p>
    <label>Exercise bearing · <output data-angle>0°</output>
      <input type="range" data-track min="0" max="359" step="1" value="0" aria-label="Exercise bearing in degrees" style="display:block;width:100%;min-height:32px;accent-color:var(--gold);cursor:ew-resize">
    </label>
    <p aria-live="polite"><strong data-handoff></strong><br><span data-restriction></span></p>
    <p>Projected lines at full train with covers shut and pickets aboard. Each bore checks the hull, neighbouring mounts and the scout. The live watch condition appears below the lines. No shot is ordered.</p>
    <strong>Archive · Guardian R13</strong><p>These three film surveys remain fixed.</p>
    <div class="iv-shot-list" role="group" aria-label="Contact distance">
      ${sweeps.map(s=>`<button type="button" aria-label="${s.range} from ${s.centre}">${s.range}</button>`).join('')}
    </div>
    <div role="status" aria-atomic="true">
      <div class="r-sweep-label"></div>
      <svg viewBox="0 0 325 196" role="img" aria-label="Aft sector sampled every five degrees. Gold crosses mark holds for Intrepid. Rings show one clear beam mount and dots show two or more.">
        <path d="M116 6V174 M35 105H317" stroke="var(--line)"/>
        <g class="r-sweep-points"></g>
        <g fill="var(--muted)">
          <text x="2" y="19">+45°</text><text x="16" y="109">0°</text><text x="2" y="169">−30°</text>
          <text x="35" y="189">STBD</text><text x="116" y="189" text-anchor="middle">STERN</text>
          <text x="317" y="189" text-anchor="end">PORT</text>
        </g>
      </svg>
      <div class="r-sweep-counts"></div>
    </div>
    <p>Counts cover all 2,522 positions around the sphere. Holds protect a 54 m radius around Intrepid.</p>`
  const buttons=[...element.querySelectorAll('button')]
  function show(i){
    const sweep=sweeps[i]
    const held=sweep.holds.reduce((n,[a,b])=>n+1+(b-a)/5,0),one=sweep.single.length
    buttons.forEach((b,j)=>b.setAttribute('aria-pressed',i===j))
    element.querySelector('.r-sweep-label').textContent=`${sweep.range} from ${sweep.centre} · Aft sector`
    element.querySelector('.r-sweep-points').innerHTML=sector(sweep)
    element.querySelector('.r-sweep-counts').innerHTML=`
      <span>● 2+ mounts<b>${(samples-held-one).toLocaleString('en-US')}</b></span>
      <span>○ 1 mount<b>${one}</b></span>
      <span>× Held<b>${held}</b></span>`
  }
  buttons.forEach((b,i)=>on(b,'click',()=>show(i)))
  show(2)
  const slider=element.querySelector('[data-track]')
  const angle=element.querySelector('[data-angle]'),handoff=element.querySelector('[data-handoff]')
  const restriction=element.querySelector('[data-restriction]')
  let previous,live,station
  function drill(){
    if(!live)return
    const az=Number(slider.value),{variant,lines,condition}=trackReading(station,az,live)
    const text=az+'° · '+(variant==='all'?'All mounts':variant+' isolated')
    if(angle.textContent!==text)angle.textContent=text
    if(handoff.textContent!==lines)handoff.textContent=lines
    if(restriction.textContent!==condition)restriction.textContent=condition
  }
  on(slider,'input',drill)
  return (id,state)=>{
    live=state
    station=id
    drill()
    if(previous===id)return
    previous=id
    const {offset,name}=stations[id]
    const [x,y,z]=offset||[0,0,0]
    let glyphs='',held=0
    for(let j=0;j<72;j++){
      const t=j*Math.PI/36,along=x*Math.sin(t)-z*Math.cos(t)
      const mask=along>0&&x*x+y*y+z*z-along*along<=54**2
      if(mask)held++
      const p=2+j*4.5
      glyphs+=mask?'<path d="M'+(p-1.8)+' 4l3.6 8m0-8l-3.6 8" stroke="var(--gold)" stroke-width="1.6"/>':'<circle cx="'+p+'" cy="8" r="1.3"/>'
    }
    element.querySelector('[data-mask]').textContent=name+' · '+held+' of 72 exercise bearings held'
    element.querySelector('[data-bearings]').innerHTML=glyphs+'<g fill="var(--muted)"><text x="0" y="32">Bow</text><text x="74" y="32">Stbd</text><text x="151" y="32">Aft</text><text x="230" y="32">Port</text></g>'
  }
}
