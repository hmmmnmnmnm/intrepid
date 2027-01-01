import {conn,relief,manned} from './command-watch.js'
import {crewHazard} from './safe-passage.js'
import {icon} from '../interface/markup.js'
import {byId} from './views.js'
import {bridgeState,banks,loads,postures,stations,matches,readiness,maxRecharges,officerFor} from './orders.js'
import {exerciseRefusal,isolated} from './ordnance.js'
import {project} from './endurance.js'
import {patrolTrial,waterState} from './water.js'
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
  <p data-reading="achieved"></p>
  <p data-reading="refused" class="r-warn" role="status" hidden></p>
  <p class="r-block" role="status" hidden>Equipment stowed for this location. Choose an orbital or deep space location to operate it.</p>
  <h3>Intrepid station <span data-reading="spacing"></span></h3>
  ${options('Intrepid station','station',stations)}
  <h3>Command <span data-reading="authority"></span></h3>
  ${options('Handover','officer',{Tan:'Capt. Tan',Okoro:'Deputy',Relief:'Relief bridge'})}
  <p data-reading="watch" role="status"></p>
  <div class="iv-shot-list"><button data-watch="park">07 · Park</button><button data-watch="adeyemi">08 · Adeyemi</button><button data-watch="landing">Block 01-P06</button></div>
  <details><summary>Relief and casualty drills</summary>
    <p>Call both crew to Relief, then select Relief bridge above. Each arrival is a separate acknowledgment. Block the port landing before or after they arrive. To stand down, restore access, return command and release both seats.</p>
    ${shots('seatBattleHelm|07 · Relief helm','seatBattleDefence|08 · Defence','seatPilot|Bell’s helm')}
    <div class="iv-shot-list"><button data-watch="repair">Paired repair</button><button data-watch="casualty">Casualty call</button></div>
    <p data-reading="rotation"></p>
  </details>
  <div class="iv-shot-list"><button data-hold>Hold order</button><button data-view="plot">Shared plot</button><a href="guide/watchbook.html">Drills ↗</a></div>
  <p data-reading="contact"></p>
  <h3>Sensor pickets <span data-reading="sensors" role="status"></span></h3>
  ${switcher('picketP','Port picket')}${switcher('picketS','Starboard picket')}
  ${shots('pickets|Picket bays','seatSensor|Sensor desk','escort|Formation')}
  <h3>Weapons readiness <span data-reading="cells" role="status"></span></h3>
  <div class="iv-shot-list r-banks" role="group" aria-label="Magazine covers">
    ${Object.entries(banks).map(([id,n],i)=>switcher(id,['Forward','Aft','Long range'][i]+' · '+n)).join('')}
  </div>
  ${switcher('battery','4 twin rails · 12 twin beams')}
  ${shots('payload|Magazines','bow|Fixed rails','battery|Turrets')}
  ${metric('Drill inventory','aboard')}
  ${metric('Accessible','ready')}
  <p data-reading="exceptions" class="r-warn" hidden></p>
  <div class="iv-shot-list"><button data-exercise="use">Expend 4</button><button data-isolate>Isolate aft port</button><button data-exercise="clear">Reload drill</button></div>
  <p data-reading="drill" role="status"></p>
  <details><summary>Loadout and beam coverage</summary>
    ${Object.keys(banks).map(id=>metric(id==='strike'?'Long range':id==='aft'?'Aft':'Forward',id+'Stock')).join('')}
    <p>Each side lists rounds aboard and cover travel. Expend 4 and Defence TEST draw only from fully open banks, forward first, then aft and long range. Within each pair, port feeds first. Reload drill resets the 96-round exercise allowance. Service tags stay in place.</p>
    <p>132 cells carry 48 area interceptors, 24 close interceptors, 12 anti-ship rounds and 48 long-range rounds. Cover travel and mount training leave the inventory intact.</p>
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
  <div class="iv-shot-list"><button data-sled="loss">Simulate loss</button><button data-sled="replace">Replace at berth</button><button data-view="landed">Go to port</button></div>
  <p data-reading="sled" ></p>
</section>
<section id="r-endurance" hidden>
  <p>Voyage estimates only. Use Systems (K) for live readings and machinery control.</p>
  <h3>Return reserves <span data-reading="voyage"></span></h3>
  <div class="r-budget">
    ${metric('Propellant','prop')}<div class="r-bar"><i data-bar="prop"></i></div>
    ${metric('Diamond','rods')}<div class="r-bar"><i data-bar="rods"></i></div>
    <p>Protected floors · 240 t propellant and <span data-reading="protected">3.536 kg usable diamond</span></p>
    ${metric('Rations left','food')}
    ${metric('Potable left','water')}
    <p>Start with 600 L. Refill and unload waste on day 45. Allow 48 hours without treatment at 6 L each per day. Systems → Crew checks the hold against live tanks.</p>
    <nav class="iv-links">${link('duty.html#water-ledger','Patrol water ledger')}</nav>
    ${metric('First limit','first')}
    <p data-reading="decision" role="status"></p>
    ${options('Complement','crew',{10:'10 regular',8:'8 restricted',6:'6 ferry'})}
    <div class="iv-shot-list"><button data-survivor>Survivor · 14 days</button><button data-legacy>Disable sprint feed</button><button data-outage>Isolate aft starboard plant</button></div>
  </div>
  <p data-reading="profile"></p>
  ${options('Joint burn profile','burn',{standard:'18 h at 1 g',mixed:'Mixed burn'})}
  <p data-reading="sprint"></p><nav class="iv-links"><a href="guide/duty.html#sprint">Compare thrust and braking ↗</a></nav>
  <p data-reading="turn" role="status"></p>
  <h3>Late diversion <span>Accelerate and brake</span></h3>
  ${options('Diversion','dash',{none:'None',fast:'10 g · 30 min',slow:'5 g · 60 min'})}
  <p data-reading="rescue"></p>
  ${metric('Hammerfall recharges','recharges')}${metric('Total energy','energy')}
  <h3>Vacuum power <span data-reading="online">1,800 GW online</span></h3>
  ${options('Load preview','load',loads)}
  ${metric('Draw','power')}${metric('Spare power','spare')}${metric('Cooling margin','cooling')}
  <h3><label for="r-heat">Initial stored heat</label><span data-reading="heat"></span></h3>
  <input type="range" id="r-heat" min="0" max="100" step="5">
  <div class="r-budget" role="status">${metric('Operating limit','limit')}${metric('Time to cool at watch','recovery')}</div>
  <p>Full power is capped at 60 seconds. Initial heat also limits the joint turn. One isolated plant removes 450 GW and 4.42 kg. The joint turn needs all four plants. The load preview adds no hours to the voyage.</p>
  <nav class="iv-links">${link('index.html#joint','Return ledger')}${link('index.html#heat','Cooling model')}</nav>
  <div class="iv-shot-list"><button data-reset-order>Reset exercise and stow equipment</button></div>
</section>
<section id="r-support" hidden>
  <h3>Ship and crew</h3>
  ${shots('citadel|Armour','reliefBerths|Relief cabin','raft|Escape')}
  ${shots('fuelCrown|B6 beds','dryStore|Rations','transferLine|Service hose')}
  <nav class="iv-links">${link('Vigilant-refit.pdf','Refit and flight tests · PDF')}</nav>
  <h3>Duty orders</h3>
  <nav class="iv-links">${link('duty.html','Patrol and escort')}${link('watchbook.html','Watchbook and drills')}${link('index.html#picket-watch','Picket exercise')}${link('index.html#load','Load and reserves')}</nav>
  <h3>Flight and collection</h3>
  ${shots('jovian|Collectors','scoops|Fuel scoops','processor|Processor')}
  ${shots('tankage|Tankage','plant|Power plants')}
  <h3>Fleet</h3>${shots('escort|With Intrepid','alongside|Compare hulls')}
  <h3>Orbital transfer</h3>
  ${shots('collar|Collar','approach|Approach','dock|Dock')}
  ${shots('dockshaft|Transfer shaft','transfer|Descend tube')}
  <h3>Surface operations</h3>
  ${shots('landed|Caldera 09','gear|Gear','lift|Boarding lift')}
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
  const coverage=createCoverage($('[data-coverage]'),on)
  const readings=Object.fromEntries(all('[data-reading]').map(el=>[el.dataset.reading,el]))
  const show=(id,text)=>write(readings[id],text)
  const systems=all('[data-system]'),views=all('[data-view]'),tabs=all('[data-toolbox]')
  const watchButtons=all('[data-watch]')
  for(const b of watchButtons)on(b,'click',()=>act('operate','watch:'+b.dataset.watch))
  const groups=['posture','station','load','officer','crew','dash'].map(key=>[key,all('[data-'+key+']')])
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
  for(const [key,buttons] of groups)for(const b of buttons)on(b,'click',()=>act(key==='isolate'?'bankIsolation':key,b.dataset[key]))
  for(const b of systems)on(b,'click',()=>act('equipment',b.dataset.system))
  for(const b of all('[data-sled]'))on(b,'click',()=>act('sled',b.dataset.sled))
  for(const b of all('[data-burn]'))on(b,'click',()=>act('mixed',b.dataset.burn==='mixed'))
  for(const key of ['hold','isolate','exercise','survivor','legacy','outage'])for(const b of all('[data-'+key+']'))on(b,'click',()=>act(key==='isolate'?'bankIsolation':key,b.dataset[key]))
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
    show('food',r.food+' person-days')
    const domestic=patrolTrial({...waterState(),air:true},{days:r.days,crew:r.crew,passenger:o.survivor?14:0})
    show('water',domestic.reason||domestic.stock.water.toFixed(2)+' L')
    show('first',r.first)
    show('decision',r.pass?'Within the planning limits':'Decline · '+r.reasons.join(' · ')+'. Figures show the attempted order.')
    readings.decision.classList.toggle('r-warn',!r.pass)
    write($('[data-outage]'),o.outage?'Restore aft starboard plant':'Isolate aft starboard plant')
    write($('[data-legacy]'),o.legacy?'Enable sprint feed':'Disable sprint feed')
    show('sprint','From full stores · '+r.sprint.first.toFixed(2)+' g vs SC-07 '+r.scout.first.toFixed(2)+' g. In 120 s gain '+r.sprint.dv.toFixed(2)+' vs '+r.scout.dv.toFixed(2)+' km/s. Cost '+r.sprint.tonnes.toFixed(1)+' t before braking. '+(o.legacy?'Continuous feed only.':'Sprint needs emergency authority. This separate test does not debit the patrol.'))
    show('rescue',o.dash==='none'?'At 10 g, '+r.rescue.minutes.toFixed(2)+' min to the propellant floor. Reserve half for braking.':'Equal acceleration and braking · '+r.rescue.deltaV.toFixed(2)+' km/s total · '+r.rescue.margin.toFixed(2)+' t over floor. Uses watch time. No concurrent fire.')
    show('profile',joint?'Joint patrol · two 24-day jumps. The mixed profile runs 12 of 18 hours at 0.75 g.':'Independent patrol · two 30-day jumps and 12 hours at 1 g. Select a joint posture for escort burns.')
    burn.hidden=!joint
    for(const b of burn.children)press(b,o.mixed===(b.dataset.burn==='mixed'))
    show('turn',joint?r.ahead+' g ahead + 4 g across · '+r.shiftMN.toFixed(1)+' / '+r.thrustLimit+' MN'+(r.shiftMN<=r.thrustLimit?'':' · Over thrust limit'):'')
    readings.turn.classList.toggle('r-warn',r.shiftMN>r.thrustLimit)
    show('recharges',o.cycles+' · '+(14.4*o.cycles).toFixed(1)+' TWh')
    show('energy',r.energy.toFixed(1)+' TWh')
    show('protected',(r.usable*.2).toFixed(3)+' kg usable diamond')
    show('online',r.capacity.toLocaleString('en-US')+' GW online')
    show('power',r.power.toLocaleString('en-US')+' GW')
    show('spare',r.spare.toLocaleString('en-US')+' GW')
    show('cooling',r.surplus.toFixed(1)+' MW')
    readings.cooling.classList.toggle('r-warn',r.surplus<0)
    const value=(o.heat/5).toFixed(0)+' / 20 GJ'
    show('heat',value)
    heat.value=o.heat
    heat.setAttribute('aria-valuetext',value)
    show('limit',r.spare<0?'Over capacity':r.limit===null?'Sustainable':Math.floor(r.limit)+' s')
    show('recovery',Math.ceil(r.recovery)+' s')
  }
  function update(){
    if(panel.hidden)return
    const g=state.gateIndex,o=state.order
    const locked=state.missionStowed??!!g.forward.blocked
    const {observers,active}=readiness(g)
    stow.hidden=!active
    stow.disabled=!systems.some(b=>g[b.dataset.system].open)
    write(stow,stow.disabled?'Stowing…':'Stow all for warp')
    for(const [key,buttons] of groups)for(const b of buttons){
      press(b,b.dataset[key]===String(o[key]))
      b.disabled=key==='officer'?officerFor(o.crew,b.dataset.officer)!==b.dataset.officer:['posture','station'].includes(key)&&locked
    }
    for(const b of views)press(b,b.dataset.view===state.id)
    const bstate=bridgeState(o,state.pose,state.os)
    for(const key of ['hold','isolate','survivor','legacy','outage'])press($('[data-'+key+']'),!!o[key])
    write($('[data-hold]'),o.hold?'Resume order':'Hold order')
    write($('[data-isolate]'),o.isolate?'End port drill':'Isolate aft port')
    show('authority',conn(state)+' · '+bstate.refusal)
    const w=state.watch,risk=crewHazard(state)
    $('[data-hold]').disabled=relief(state)
    show('watch',(w.landingClosed?'01-P06 cut off':'01-P06 clear')+' · '+
      (manned(state)?'Both at Relief':(+w.park + +w.adeyemi)+' / 2 · Call Park and Adeyemi')+(risk?' · '+risk:''))
    show('rotation',w.casualty?'Varga down · Repair suspended. Okoro takes Medical, Bell covers navigation and Adeyemi covers defence.':
      w.repair?'Chen and Vale repair together. Okoro takes Medical and Bell holds the course and fix. Costa, Sen and Varga keep watch.':
      'At full complement Bell can cover Navigation while Okoro takes Medical. A casualty call stops the burn and the paired repair.')
    for(const b of watchButtons){
      const k=b.dataset.watch
      press(b,!!w[k==='landing'?'landingClosed':k])
      if(k==='landing')write(b,w.landingClosed?'Clear 01-P06':'Block 01-P06')
      if(k==='park'||k==='adeyemi')write(b,(k==='park'?'07 · Park':'08 · Adeyemi')+(w[k]?' ✓':''))
    }
    show('contact','Drill track · '+bstate.contact+' · SC-07 spacing is for display. The duty crossing spans 100 km.')
    show('aboard',bstate.aboard+' aboard · '+bstate.fitted+' fitted')
    show('ready',bstate.ready+' · '+bstate.isolated+' isolated · '+bstate.exposed+' exposed')
    for(const id of Object.keys(banks)){
      const sides=bstate.cells.filter(c=>c.bank===id)
      show(id+'Stock',sides.map(c=>c.side+' '+c.loaded+' / '+(c.inhibited?'isolated':c.stroke+'%')).join(' · '))
    }
    const off=['battery',...Object.keys(banks)].flatMap(id=>g[id].members.filter(m=>isolated(state,m)))
    readings.exceptions.hidden=!off.length
    show('exceptions',off.length?'Isolated · '+off.map(m=>m.name).join(', '):'')
    const reason=exerciseRefusal(state,bstate)
    $('[data-exercise=use]').disabled=!!reason
    $('[data-exercise=use]').title=reason
    show('drill','TEST · '+o.used+' / 96 used · '+(reason||'Ready to expend 4'))
    coverage(o.station,state)
    if(tool==='endurance')return budget(o)
    if(tool!=='operations')return
    $('.r-block').hidden=!locked
    const match=matches(o,g)
    const refused=!locked&&!match&&state.lastPosture?.order===o?state.lastPosture.refused:[]
    show('preset',locked?'Stowed':refused.length?'Partial':match?loads[o.load]+' plan':'Manual changes')
    show('achieved',postures[o.posture].name+' requested · '+observers+'/2 pickets · '+bstate.trained+
      '/16 trained · '+(state.os?.defence||0)+' GW defence · '+bstate.open+' cells open')
    readings.refused.hidden=!refused.length
    show('refused',refused.length?'Refused on last order · '+refused.join(' · '):'')
    const offset=stations[o.station].offset
    show('spacing',!offset?'Independent':o.station==='trail'?'Guardian · 270 m astern':Math.hypot(...offset).toFixed(1)+' m display')
    const windows=state.os?.sensors??12
    const feed=observers===2?'both feeds':g.picketP.progress===1&&g.picketP.open?'port feed':'starboard feed'
    show('sensors',observers?windows+' hull + '+feed:windows+' hull windows')
    show('cells',bstate.exposed+' rounds exposed')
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
    show('shield',o.lost?'Sled lost':away?'Bow unshielded':o.check?'Inspection due':'Bow shield ready')
    readings.shield.classList.toggle('r-warn',away||o.check||o.lost)
    const inspect=$('[data-sled=inspect]'),charge=$('[data-sled=recharge]'),fire=$('[data-sled=discharge]')
    const loss=$('[data-sled=loss]'),replace=$('[data-sled=replace]')
    loss.hidden=o.lost
    loss.disabled=!g.sled.open||g.sled.progress!==1
    replace.hidden=!o.lost
    replace.disabled=!(state.landed||state.environment==='dock'&&g.station.progress===1)
    if(o.lost){
      inspect.hidden=charge.hidden=fire.hidden=true
      show('sled','Bow unshielded. Visit the apron or mate at the dock, fit a replacement, then confirm inspection.')
      return
    }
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
