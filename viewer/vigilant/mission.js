import {icon} from '../interface/markup.js'
import {byId} from './views.js'
import {banks,loads,postures,stations,matches,readiness,maxRecharges} from './orders.js'
import {project} from './endurance.js'
import {createCoverage} from './coverage.js'
import './mission.css'

const options=(title,key,items)=>`<div class="iv-shot-list r-options" role="group" aria-label="${title}">
  ${Object.entries(items).map(([id,item])=>`<button data-${key}="${id}">${item.name||item}</button>`).join('')}
</div>`
const shots=(...ids)=>`<div class="iv-shot-list r-shots">${ids.map(id=>{
  const [view,label]=id.split('|')
  return `<button data-view="${view}">${label||byId.get(view).title}</button>`
}).join('')}</div>`
const switcher=(id,title)=>`<button class="iv-cycle" data-system="${id}"><span>${title}</span><b></b></button>`
const link=(href,title)=>`<a href="guide/${href}">${title}${icon('link')}</a>`
const metric=(title,id)=>`<div class="r-value"><span>${title}</span><output data-reading="${id}"></output></div>`
const tools={operations:'Operations',endurance:'Endurance',support:'Support'}
const actions={picketP:['Deploy','Recover'],picketS:['Deploy','Recover'],battery:['Train','Stow'],sled:['Deploy','Recover']}
const markup=`
<section id="r-operations">
  <h3>Tactical posture <span data-reading="preset"></span></h3>
  ${options('Tactical posture','posture',postures)}
  <p class="r-block" role="status" hidden>Equipment stowed for this location. Choose an orbital or deep space location to operate it.</p>
  <h3>Intrepid station <span data-reading="spacing"></span></h3>
  ${options('Intrepid station','station',stations)}
  <h3>Sensor pickets <span data-reading="sensors" role="status"></span></h3>
  ${switcher('picketP','Port picket')}${switcher('picketS','Starboard picket')}
  ${shots('pickets|Picket bays','seatSensor|Sensor desk','escort|Formation')}
  <h3>Weapons readiness <span data-reading="cells" role="status"></span></h3>
  <div class="iv-shot-list r-banks" role="group" aria-label="Magazine covers">
    ${Object.entries(banks).map(([id,n],i)=>switcher(id,['Forward','Aft','Long range'][i]+' · '+n)).join('')}
  </div>
  ${switcher('battery','4 twin rails · 12 twin beams')}
  ${shots('payload|Magazines','bow|Fixed rails','battery|Turrets')}
  <details><summary>Loadout and beam coverage</summary>
    <p>192 cells carry 72 area interceptors, 36 close interceptors, 36 anti-ship rounds and 48 long-range rounds. Cover travel and mount training leave the inventory intact.</p>
    <div data-coverage></div>
  </details>
  <h3>Hammerfall <span data-reading="shield" role="status"></span></h3>
  ${switcher('sled','Shield sled')}
  <div class="iv-shot-list">
    <button data-view="hammerfall">Cradle view</button>
    <button data-sled="discharge">Simulate discharge</button>
    <button data-sled="inspect">Confirm inspection</button>
    <button data-sled="recharge">Model 48 h recharge</button>
  </div>
  <p data-reading="sled"></p>
</section>
<section id="r-endurance" hidden>
  <h3>Return reserves <span data-reading="voyage"></span></h3>
  <div class="r-budget">
    ${metric('Propellant','prop')}<div class="r-bar"><i data-bar="prop"></i></div>
    ${metric('Diamond','rods')}<div class="r-bar"><i data-bar="rods"></i></div>
    <p>Gold marks the 20% reserve for each supply.</p>
  </div>
  <p data-reading="profile"></p>
  ${options('Joint burn profile','burn',{standard:'18 h at 1 g',mixed:'Mixed burn'})}
  <p data-reading="turn" role="status"></p>
  ${metric('Hammerfall recharges','recharges')}${metric('Total energy','energy')}
  <h3>Vacuum power <span>1,800 GW capacity</span></h3>
  ${options('Load preview','load',loads)}
  ${metric('Draw','power')}${metric('Spare power','spare')}${metric('Cooling margin','cooling')}
  <h3><label for="r-heat">Initial stored heat</label><span data-reading="heat"></span></h3>
  <input type="range" id="r-heat" min="0" max="100" step="5">
  <div class="r-budget" role="status">${metric('Operating limit','limit')}${metric('Time to cool at watch','recovery')}</div>
  <p>Full power is capped at 60 seconds. The load preview tests the heat store separately from the voyage budget.</p>
  <nav class="iv-links">${link('index.html#joint','Return ledger')}${link('index.html#heat','Cooling model')}</nav>
  <div class="iv-shot-list"><button data-reset-order>Reset exercise and stow equipment</button></div>
</section>
<section id="r-support" hidden>
  <h3>Duty orders</h3>
  <nav class="iv-links">${link('duty.html','Patrol and escort')}${link('watchbook.html','Watchbook and drills')}${link('index.html#picket-watch','Picket exercise')}${link('index.html#load','Load and reserves')}</nav>
  <h3>Flight and collection</h3>
  ${shots('jovian|Jovian pass','scoops|Scoops','processor|Processor')}
  ${shots('tankage|Tankage','plant|Power plant')}
  <h3>Fleet</h3>${shots('escort|With Intrepid','alongside|Compare hulls')}
  <h3>Orbital transfer</h3>
  ${shots('collar|Collar','approach|Approach','dock|Dock')}
  ${shots('dockshaft|Transfer shaft','transfer|Descend tube')}
  <h3>Surface operations</h3>
  ${shots('landed|Caldera 09','gear|Gear','lift|Lift')}
  ${shots('ride|Ride lift','walkout|Walk apron','refuel|Refuel')}
  ${shots('carbon|Carbon','canisters|Canisters')}
  ${shots('forwardport|Forward port','afterstarboard|Aft starboard','aftercanisters|Aft canisters')}
</section>`

function press(el,flag){
  if(el.getAttribute('aria-pressed')!==String(flag))el.setAttribute('aria-pressed',flag)
}
function write(el,text){
  if(el.textContent!==text)el.textContent=text
}

export function createMission(panel,state,on,act){
  const $=s=>panel.querySelector(s),all=s=>[...panel.querySelectorAll(s)]
  const scroller=$('.iv-scroll')
  const stow=document.createElement('button')
  stow.dataset.stow=''
  $('.iv-close').before(stow)
  const nav=document.createElement('div')
  nav.className='r-access-switch'
  nav.setAttribute('role','group')
  nav.setAttribute('aria-label','Mission tools')
  nav.innerHTML=Object.entries(tools).map(([id,label])=>
    `<button data-toolbox="${id}" aria-controls="r-${id}">${label}</button>`).join('')
  scroller.before(nav)
  scroller.innerHTML=markup
  createCoverage($('[data-coverage]'),on)
  const readings=Object.fromEntries(all('[data-reading]').map(el=>[el.dataset.reading,el]))
  const show=(id,text)=>write(readings[id],text)
  const systems=all('[data-system]'),views=all('[data-view]'),tabs=all('[data-toolbox]')
  const groups=['posture','station','load'].map(key=>[key,all('[data-'+key+']')])
  const heat=$('#r-heat'),burn=$('[data-burn]').parentElement
  let tool='operations',last=''
  function switchTo(id){
    tool=id
    for(const b of tabs){
      const selected=b.dataset.toolbox===tool
      press(b,selected)
      $('#'+b.getAttribute('aria-controls')).hidden=!selected
    }
    scroller.scrollTop=0
    update()
  }
  for(const b of tabs)on(b,'click',()=>switchTo(b.dataset.toolbox))
  for(const [key,buttons] of groups)for(const b of buttons)on(b,'click',()=>act(key,b.dataset[key]))
  for(const b of systems)on(b,'click',()=>act('equipment',b.dataset.system))
  for(const b of all('[data-sled]'))on(b,'click',()=>act('sled',b.dataset.sled))
  for(const b of all('[data-burn]'))on(b,'click',()=>act('mixed',b.dataset.burn==='mixed'))
  on(heat,'input',()=>act('heat',heat.valueAsNumber))
  on(stow,'click',()=>act('stow'))
  on($('[data-reset-order]'),'click',()=>{act('resetOrder');switchTo('operations')})

  function budget(o){
    const key=JSON.stringify(o)
    if(last===key)return
    last=key
    const r=project(o),joint=o.posture!=='patrol'
    show('voyage',postures[o.posture].name+' · '+r.days+' days')
    for(const [id,share,mass] of [['prop',r.propShare,r.left.toFixed(1)+' t'],['rods',r.rodShare,r.diamond.toFixed(2)+' kg']]){
      const percent=(100*share).toFixed(1)+'%'
      show(id,mass+' · '+percent)
      $('[data-bar='+id+']').style.width=percent
    }
    show('profile',joint?'Joint patrol · two 24-day jumps. The mixed profile runs 12 of 18 hours at 0.75 g.':'Independent patrol · two 30-day jumps and 12 hours at 1 g. Select a joint posture for escort burns.')
    burn.hidden=!joint
    for(const b of burn.children)press(b,o.mixed===(b.dataset.burn==='mixed'))
    show('turn',joint?'Formation turn · '+r.shiftMN.toFixed(1)+' / '+r.thrustLimit+' MN'+(r.pass?'':' · Over thrust limit'):'')
    readings.turn.classList.toggle('r-warn',!r.pass)
    show('recharges',o.cycles+' · '+(14.4*o.cycles).toFixed(1)+' TWh')
    show('energy',r.energy.toFixed(1)+' TWh')
    show('power',r.power.toLocaleString('en-US')+' GW')
    show('spare',r.spare.toLocaleString('en-US')+' GW')
    show('cooling',r.surplus.toFixed(1)+' MW')
    readings.cooling.classList.toggle('r-warn',r.surplus<0)
    const value=(o.heat/5).toFixed(0)+' / 20 GJ'
    show('heat',value)
    heat.value=o.heat
    heat.setAttribute('aria-valuetext',value)
    show('limit',r.limit===null?'Sustainable':Math.floor(r.limit)+' s')
    show('recovery',Math.ceil(r.recovery)+' s')
  }
  function update(){
    if(panel.hidden)return
    const g=state.gateIndex,o=state.order
    const locked=!!g.forward.blocked
    const {observers,exposed,active}=readiness(g)
    stow.hidden=!active
    stow.disabled=!systems.some(b=>g[b.dataset.system].open)
    write(stow,stow.disabled?'Stowing…':'Stow all for warp')
    for(const [key,buttons] of groups)for(const b of buttons){
      press(b,b.dataset[key]===o[key])
      b.disabled=key!=='load'&&locked
    }
    for(const b of views)press(b,b.dataset.view===state.id)
    if(tool==='endurance')return budget(o)
    if(tool!=='operations')return
    $('.r-block').hidden=!locked
    show('preset',locked?'Stowed':matches(o,g)?'R13 · '+loads[o.load]+' load':'Manual changes')
    const offset=stations[o.station].offset
    show('spacing',!offset?'Independent':o.station==='trail'?'Guardian · 270 m astern':Math.hypot(...offset).toFixed(1)+' m separation')
    show('sensors',observers===0?'12 hull windows':observers===2?'Hull + both feeds':g.picketP.progress===1&&g.picketP.open?'Hull + port feed':'Hull + starboard feed')
    show('cells',exposed+' / 192 cells exposed')
    for(const b of systems){
      const id=b.dataset.system,a=g[id],moving=a.progress!==+a.open
      b.disabled=!!a.blocked
      b.title=a.blocked||''
      press(b,a.open)
      b.style.setProperty('--stroke',a.progress)
      const verb=(actions[id]||['Open','Close'])[+a.open]
      write(b.querySelector('b'),locked?'Stowed':moving?Math.round(a.progress*100)+'% · '+verb:verb)
    }
    const away=g.sled.open||g.sled.progress>0
    show('shield',away?'Bow unshielded':o.check?'Inspection due':'Bow shield ready')
    readings.shield.classList.toggle('r-warn',away||o.check)
    const inspect=$('[data-sled=inspect]'),charge=$('[data-sled=recharge]'),fire=$('[data-sled=discharge]')
    inspect.hidden=away||!o.check
    charge.hidden=away||o.check||!o.spent
    charge.disabled=o.cycles>=maxRecharges
    fire.hidden=!inspect.hidden||!charge.hidden
    fire.disabled=!g.sled.open||g.sled.progress!==1||o.spent
    show('sled',o.spent?(away?'Projector spent. Recover the sled for inspection.':
      o.check?'Confirm inspection to restore the bow shield before recharging.':
      charge.disabled?'Seven recharges used. Reset the exercise in Endurance.':
      'Projector spent. A 48-hour recharge at 300 GW adds 14.4 TWh to the voyage budget.'):
      o.check?'Confirm inspection after recovery to restore the bow shield.':'Projector charged. Deploy the sled to run a discharge drill.')
  }
  return {update,open(){switchTo(tool);$('.iv-close').focus({preventScroll:true})}}
}
