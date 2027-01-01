import {byId,clamp,dist,targetOf} from './math.mjs'
import {initFlight,tickFlight} from './flight.mjs'
import {initPower,tickPower,rating} from './power.mjs'
import {initDamage,tickDamage} from './damage.mjs'
import {initCombat,tickCombat} from './combat.mjs'
import {initSurvey,tickSurvey} from './survey.mjs'
import {initNavigation,tickNavigation} from './navigation.mjs'
import {initSector,loadSector,tickSector} from './sector.mjs'
import {initContacts,tickContacts} from './contacts.mjs'
import {initApproach,tickApproach} from './approach.mjs'
import {initScoop,tickScoop} from './scoop.mjs'
import {pumpOrders} from './fuel.mjs'
import {initTrade,tickTrade,GOODS,PORTS,CAPACITY,hold} from './trade.mjs'
import {initEvidence,tickEvidence} from './evidence.mjs'
import {ESTUARY,readPort,fileSurvey,sounding} from './low-water.mjs'
import {boardSable,inspectSable,validMail,mailOrders,mailNext} from './dead-letter.mjs'
import {hear,tickCourt,validHearing} from './court.mjs'
import {tickFour,handleFour,validFour} from './four.mjs'
import {tickSignals,validSignals} from './whispers.mjs'
import {fileAboard} from './shipboard.mjs'
import {initCampaign,tickCampaign,stageOf} from './campaign.mjs'

const TICK=1/60
const modes=['campaign','sandbox']
const views=['cockpit','chase','walk']
const places=['berth','orbit','rings','belt','moon','deep','earth','jovian','rocky','atmosphere','warp']
const kinds=['beacon','rock','derelict','pod','drone','station','buoy','cache']
const axes=['pitch','yaw','roll','throttle','strafe','lift']
const buttons=['boost','brake','fire','scan','focus']
const surface=['rocky','moon','atmosphere']
const pilots=new Set(['tether','jump','probe','assist','skirmish','interact','scoop','dock','undock','land','launch','takeoff','select','cycle','objectiveTarget'])
const weapons=new Set(['skirmish','missile','defence'])
const ashore=new Set([...pumpOrders,'trackRoute','inspect','board','buy','sell','sellAtHome','dockRepair','haul','releaseHaul'])
const sites={rocky:['mast','fossil','resonator'],moon:['airlock','quarters','lab','recorder']}
const portSites=['notice','scope']
const record=x=>x!==null && typeof x==='object' && !Array.isArray(x)
const text=x=>typeof x==='string'

export function createGame(mode='campaign',seed=7){
  if(!modes.includes(mode))throw new RangeError('Unknown game mode')
  const s={
    version:1,mode,seed:seed>>>0,time:0,place:'berth',landed:true,view:'cockpit',
    target:'',entities:[],events:[],paused:false,room:'',walkEye:null,
    voyage:{docked:false,landedAt:'',outside:false,records:{}},shore:null,
    stats:{kills:0,rescued:0,scans:0,jumps:0,missiles:0,damage:0,repairs:0,distance:0}
  }
  initFlight(s)
  initPower(s)
  s.power.propellant=Math.round(.72*rating.propellant)
  initDamage(s)
  initCombat(s)
  initSurvey(s)
  initNavigation(s)
  initSector(s)
  initContacts(s)
  initTrade(s)
  initApproach(s)
  initScoop(s)
  initEvidence(s)
  initCampaign(s)
  return s
}

// Meridian releases the ship for independent trading after the debrief.
// Leave the current port, ledger, samples, flight clock and repairs intact.
export function signCharter(s){
  if(s.mission.result!=='won'||s.mode!=='campaign'||!s.voyage.docked||s.place!=='earth')return false
  s.charter=true
  s.voyage.records.lowWater=true
  for(const id of ['cache','buoy','reply'])if(s.mission[id])s.voyage.records[id]=true
  s.mode='sandbox'
  initCampaign(s)
  s.mission.title='Independent charter'
  s.mission.objective='Trade and explore at will'
  s.target='station'
  return true
}

function setView(s,view){
  s.view=view
  if(view!=='walk'){
    s.room=''
    s.walkEye=null
  }
}

function travel(s,place,type){
  Object.assign(s.voyage,{docked:false,landedAt:'',outside:false})
  s.shore=null
  initApproach(s)
  s.place=place
  s.landed=place==='berth'
  setView(s,s.landed?'cockpit':'chase')
  // Instant transfers skip the transit tick that normally recalls the probes.
  const probes=s.survey.probes+s.survey.active.length
  loadSector(s,place)
  s.survey.probes=probes
  s.events.push({type,place,p:s.flight.p.slice()})
}

function select(s,entity){
  if(!entity || entity.dead || entity.id===s.target)return
  s.target=entity.id
  s.events.push({type:'select',id:entity.id,p:entity.p.slice()})
}

function cycle(s){
  const start=s.entities.findIndex(e=>e.id===s.target)
  for(let i=1;i<=s.entities.length;i++){
    const entity=s.entities[(start+i)%s.entities.length]
    if(!entity.dead)return select(s,entity)
  }
}

function crossHatch(s,out){
  const v=s.voyage
  if(v.outside===out||!(v.wreck||v.docked||v.landedAt)||s.approach.active||s.scoop.active||s.nav.jumping)return
  v.outside=out
  if(v.wreck&&!out){
    delete v.wreck
    s.events.push({type:'log',speaker:'Mara · Helm',text:'Tether in. You’re clear to resume the search.'})
  }
  setView(s,out?'walk':'chase')
  s.room=out?(v.docked?'concourse':'surface'):''
  s.shore=null
  s.events.push({type:out?'disembark':'board',place:s.place})
}

// Only the shore controller can get a reading from a nearby instrument.
// Replaying a solved station entry must never write a second transmission.
function inspect(s,id,frame,answer){
  if(!s.voyage.outside||!text(id))return
  if(s.voyage.wreck){
    if(!inspectSable(s,id,answer))return
  }else if(s.voyage.docked){
    if(!portSites.includes(id))return
    if(readPort(s,id)===false)return
  }else if(s.place==='atmosphere'&&s.voyage.landedAt==='atmosphere'&&ESTUARY.includes(id)){
    fileSurvey(s,id)
  }else if(sites[s.place]?.includes(id))frame.actions.push({type:'inspect',id})
  else return
  s.events.push({type:'inspect',id})
}

function controls(s,input){
  const frame={actions:[]}
  for(const key of axes){
    const value=input?.[key]
    frame[key]=Number.isFinite(value)?clamp(value,-1,1):0
  }
  for(const key of buttons)frame[key]=input?.[key]===true
  const manoeuvre=s.approach.active||s.scoop.active
  const grounded=s.landed||s.voyage.docked
  if(grounded||s.view==='walk'||s.nav.jumping){
    for(const key of axes)frame[key]=0
    for(const key of buttons)frame[key]=false
  }
  if(manoeuvre)frame.fire=frame.scan=false
  if(s.mode!=='sandbox')frame.fire=false
  for(const action of Array.isArray(input?.actions)?input.actions:[]){
    if(!record(action) || !text(action.type))continue
    if(s.voyage.outside&&!ashore.has(action.type))continue
    if((s.mode!=='sandbox'||manoeuvre||grounded)&&weapons.has(action.type))continue
    if(manoeuvre&&((pilots.has(action.type)&&action.type!=='assist')||action.type==='travel'))continue
    if(s.view==='walk'&&pilots.has(action.type))continue
    if(s.voyage.docked&&pilots.has(action.type)&&action.type!=='undock')continue
    switch(action.type){
      case 'disembark': crossHatch(s,true); break
      case 'board': crossHatch(s,false); break
      case 'inspect': inspect(s,action.id,frame,action.answer); break
      case 'tether': boardSable(s); break
      case 'argue': hear(s,action.id); break
      case 'watchFour': case 'recoverFour': handleFour(s,action.type); break
      case 'trackRoute': {
        const r=s.voyage.records
        if(s.mode==='sandbox'&&mailNext(r)&&r.lowWater&&!r.refuge&&!r.archive){
          r.followMail=!r.followMail
          if(!s.nav.jumping&&!s.voyage.outside&&!s.approach.active&&!s.scoop.active)s.target=''
        }
        break
      }
      case 'fileAboard': fileAboard(s,action.id,action.answer); break
      case 'select': select(s,byId(s,action.id)); break
      case 'cycle': cycle(s); break
      case 'objectiveTarget': select(s,byId(s,s.mission.targetId)); break
      case 'view':
        if(views.includes(action.view)&&!(action.view==='walk'&&(manoeuvre||s.nav.jumping)))setView(s,action.view)
        break
      case 'takeoff':
        if(s.place==='berth' && s.landed && !s.nav.jumping)travel(s,'orbit','takeoff')
        break
      case 'travel': {
        const {place}=action
        if(s.mode!=='sandbox' || s.nav.jumping || place===s.place ||
           !places.includes(place) || place==='warp')break
        travel(s,place,place==='berth'?'dock':'arrival')
        break
      }
      case 'interact': {
        // Campaign owns the range, speed and rescue conditions.
        const id=action.id===undefined?s.target:action.id
        if(id===s.target && targetOf(s))frame.actions.push({type:'interact',id})
        break
      }
      default:
        if(action.type==='power' && !text(action.preset))break
        if(action.type==='allocate' && (!text(action.system) || !Number.isFinite(action.value)))break
        frame.actions.push(action)
    }
  }
  return frame
}

// The shell owns the accumulator. A delayed frame must never turn one command
// into multiple launches or integrate the ship through a whole asteroid.
export function step(s,dt=TICK,input){
  if(!s.paused && s.mission.result==='playing' && Number.isFinite(dt) && dt>0){
    dt=Math.min(dt,TICK)
    s.time+=dt
    const frame=controls(s,input)
    const departure=s.place
    tickNavigation(s,dt,frame)
    if(s.place!==departure)loadSector(s,s.place)

    // Measure flight in the new frame, never the difference between origins.
    const origin=s.flight.p.slice()
    const occupied=()=>s.approach.active||s.scoop.active||s.voyage.docked
    const held=occupied()
    tickApproach(s,dt,frame)
    tickScoop(s,dt,frame)
    // Keep the last attitude on the tick that releases the capture gear.
    if(!held&&!occupied())tickFlight(s,dt,frame)
    s.stats.distance+=dist(origin,s.flight.p)
    tickSector(s,dt,frame)
    tickContacts(s,dt,frame)
    tickCombat(s,dt,frame)
    tickDamage(s,dt,frame)
    if(s.mission.result==='playing'){
      tickPower(s,dt,frame)
      tickSurvey(s,dt,frame)
      tickTrade(s,dt,frame)
      tickEvidence(s,dt,frame)
      tickFour(s)
      tickCourt(s)
      tickSignals(s)
      if(s.mode==='sandbox')sounding(s)
      const place=s.place
      tickCampaign(s,dt,frame)
      mailOrders(s)
      if(s.place!==place)loadSector(s,s.place)
    }
    if(s.target && !targetOf(s))s.target=''
  }
  const events=s.events
  s.events=[]
  return events
}

// Checkpoints contain the live simulation, including partially completed
// jumps, repairs and scans. Never re-run initializers over a restored flight.
const MAX_SAVE_CHARS=2*1024*1024
const flag=x=>typeof x==='boolean'
const number=x=>Number.isFinite(x) && Math.abs(x)<=Number.MAX_SAFE_INTEGER
const amount=x=>number(x) && x>=0
const count=x=>Number.isSafeInteger(x) && x>=0
const unit=x=>amount(x) && x<=1
const percent=x=>amount(x) && x<=100
const vector=(a,n=3)=>Array.isArray(a) && a.length===n && a.every(number)
const destination=x=>places.includes(x) && x!=='berth' && x!=='warp'
const serial=x=>count(x) || (text(x) && x.length>0)
const amounts=(obj,...keys)=>keys.every(key=>amount(obj[key]))
const flags=(obj,...keys)=>keys.every(k=>flag(obj[k]))
const numbers=(obj,...keys)=>keys.every(k=>number(obj[k]))
const inventory=obj=>record(obj)&&GOODS.every(g=>count(obj[g.id]))
const validPort=p=>text(p)&&Object.hasOwn(PORTS,p)

// Restore console positions and freight commitments alongside the ship.
// In particular, an inbound docking manoeuvre needs the original frame,
// and a saved field walk must belong to the same landing or port.
function checkVoyage(s){
  const {voyage:v,shore,trade:t,evidence:e,scoop:q,approach:a}=s
  check(record(v)&&flags(v,'docked','outside')&&record(v.records)&&
    (!v.docked||(validPort(s.place)&&!s.landed))&&
    (v.landedAt===''?(!s.landed||s.place==='berth'):s.landed&&v.landedAt===s.place&&surface.includes(s.place))&&
    (!v.outside||((v.docked||v.landedAt||v.wreck)&&s.view==='walk')),'voyage')
  check((v.wreck===undefined||flag(v.wreck))&&(!v.wreck||v.outside&&v.records.sable&&s.place==='rings'&&
    !s.nav.jumping&&!s.landed&&!v.docked&&s.entities.some(e=>e.id==='wreck'&&e.scanned&&!e.dead)),'transfer')
  check(validMail(v.records),'postal circuit')
  check(validSignals(v.records),'ship memory')
  check(v.signalSeed===undefined||(v.records.tern&&v.signalSeed===(v.signalSeed>>>0)),'signal seed')
  check(validFour(v.records),'storm recorder')
  check(validHearing(s),'salvage hearing')
  check((!v.records.locker||v.records.ticket)&&(!v.records.ceramic||v.records.locker),'shipboard record')
  check(Object.values(v.records).every(flag)&&!(v.records.archive&&v.records.refuge)&&
    (!(v.records.archive||v.records.refuge)||v.records.sounding&&ESTUARY.every(id=>v.records[id])),'survey record')
  check(shore===null||v.outside&&record(shore)&&shore.place===s.place&&
    vector(shore.p)&&numbers(shore,'yaw','pitch')&&flag(shore.torch)&&text(shore.mark),'shore')
  check(record(e)&&flags(e,'vesper','nacre')&&record(e.found)&&
    Object.values(e.found).every(flag)&&text(e.next)&&text(e.hint)&&text(e.echoAt),'evidence')
  check(record(t)&&count(t.credits)&&count(t.sold)&&number(t.profit)&&count(t.deliveries)&&flags(t,'cell','sellAtHome')&&
    inventory(t.cargo)&&inventory(t.cost)&&record(t.stock)&&Object.keys(PORTS).every(k=>inventory(t.stock[k]))&&
    (t.contract===null||record(t.contract)&&validPort(t.contract.from)&&validPort(t.contract.to)&&
     t.contract.qty===2&&count(t.contract.reward)&&text(t.contract.name))&&
    (t.lastPort===''||validPort(t.lastPort))&&hold(t).free>=0&&hold(t).free<=CAPACITY,'manifest')
  check(record(q)&&flags(q,'active','outbound','complete','guided','brakeReady')&&
    unit(q.progress)&&unit(q.open)&&text(q.hint)&&amounts(q,'time','pass','distance','collected','speed','exit')&&
    numbers(q,'bank','pitch','altitude','x','phase','pressure','low','high','quality','targetX','targetAltitude','steady','best','flow')&&
    (!q.active||(s.place==='jovian'&&!s.nav.jumping&&!v.docked&&s.view!=='walk')),'intake')
  check(record(a)&&flags(a,'active','guided','outbound','surface')&&unit(a.progress)&&unit(a.blend)&&
    vector(a.offset,2)&&vector(a.drift,2)&&text(a.hint)&&text(a.kind)&&text(a.phase)&&
    (!a.active||(!q.active&&!s.landed&&!s.nav.jumping&&!v.docked&&s.view!=='walk'&&
      ['dock','undock','land','launch'].includes(a.kind)&&amounts(a,'elapsed','duration','contact')&&a.duration>0&&
      vector(a.start)&&vector(a.startQ,4)&&vector(a.velocity)&&
      (a.phase!=='settle'||record(a.settle)&&amount(a.settle.time)&&vector(a.settle.start)&&vector(a.settle.velocity))))&&
    (!(a.active||v.docked)||a.place===s.place&&text(a.id)&&vector(a.relative)&&vector(a.frame,4)),'approach')
}

function validProbe(p){
  return record(p) && serial(p.id) && text(p.target) && count(p.bay) && p.bay>=1 && p.bay<=6 &&
    vector(p.p) && vector(p.dir) && vector(p.up) && (p.prior==null || vector(p.prior)) &&
    (p.anchor==null || vector(p.anchor)) && amounts(p,'age','elapsed','speed') && unit(p.progress) &&
    ['launch','outbound','scanning','return','dock'].includes(p.phase) &&
    (p.phase!=='scanning' || (vector(p.start) && vector(p.tangent)))
}

function validDrone(e){
  return ['Clasp','Auger','Crown'].includes(e.model) && count(e.wave) && vector(e.axis) &&
    vector(e.post) && amounts(e,'hold','phase','fireAt') && unit(e.charge) && unit(e.flash)
}

// Extra fields belong to the individual systems. Check those too, including
// JSON exponents that parse to Infinity and objects too deep to serialize.
function plain(value,depth=0){
  if(value===null || text(value) || flag(value) || number(value))return true
  if(typeof value!=='object' || depth>24)return false
  if(Array.isArray(value)){
    for(const item of value)if(!plain(item,depth+1))return false
    return true
  }
  const proto=Object.getPrototypeOf(value)
  if(proto!==Object.prototype && proto!==null)return false
  for(const key of Object.keys(value)){
    if(key==='__proto__' || key==='constructor' || key==='prototype')return false
    if(value[key]!==undefined && !plain(value[key],depth+1))return false
  }
  return true
}

function check(ok,field){
  if(!ok)throw new TypeError('Invalid Dead Reckoning save ('+field+')')
}

function validate(s){
  check(record(s) && s.version===1 && modes.includes(s.mode) && count(s.seed) &&
    s.seed<=0xffffffff && amount(s.time) && plain(s),'format')
  check((s.charter===undefined||s.charter===true&&s.mode==='sandbox')&&places.includes(s.place) && flag(s.landed) && views.includes(s.view) &&
    text(s.target) && flag(s.paused) && text(s.room) && (s.walkEye===null || vector(s.walkEye)) &&
    Array.isArray(s.events),'bridge')
  const {stats,flight,power,damage,combat,survey,nav,contacts,mission}=s
  check(record(stats) && ['kills','rescued','scans','jumps','missiles','repairs'].every(k=>count(stats[k])) &&
    amount(stats.damage) && amount(stats.distance),'statistics')
  check(record(flight) && vector(flight.p) && vector(flight.v) && vector(flight.omega) &&
    vector(flight.q,4) && Math.abs(Math.hypot(...flight.q)-1)<.001 &&
    amount(flight.speed) && unit(flight.thrust) && flag(flight.assist),'flight')
  check(record(power) && amounts(power,'drive','shields','weapons','services','propellant',
    'diamond','jump','returnDrive','draw','flow'),'power')
  check(record(damage) && percent(damage.hull) && percent(damage.shield) && unit(damage.drive) &&
    flag(damage.breach) && flag(damage.bot) && flag(damage.manual) && flag(damage.isolated) &&
    unit(damage.repair) && unit(damage.pressure) && amount(damage.shieldDelay) &&
    Array.isArray(damage.hits) && damage.hits.every(h=>record(h) && amount(h.amount) && vector(h.p)),'damage')
  check(record(combat) && unit(combat.heat) && count(combat.missiles) && unit(combat.lock) &&
    text(combat.lockId) && flag(combat.defence) && flag(combat.overheated) && places.includes(combat.place) &&
    amounts(combat,'railCooldown','missileCooldown','defenceCooldown') && count(combat.nextId) &&
    [-1,1].includes(combat.barrel) && record(combat.notices) && Object.values(combat.notices).every(amount) &&
    Array.isArray(combat.bolts) && combat.bolts.every(b=>record(b) && serial(b.id) &&
      vector(b.p) && vector(b.v) && flag(b.enemy) && ['round','missile'].includes(b.kind) &&
      amounts(b,'ttl','damage') && (b.kind!=='missile' || text(b.target))) &&
    Array.isArray(combat.incoming) && combat.incoming.every(h=>record(h) &&
      vector(h.from) && vector(h.to) && amount(h.damage)),'combat')
  check(record(survey) && unit(survey.progress) && unit(survey.direct) && count(survey.probes) &&
    places.includes(survey.place) && text(survey.target) && text(survey.hint) && flag(survey.held) &&
    count(survey.nextBay) && survey.nextBay>=1 && survey.nextBay<=6 && Array.isArray(survey.active) &&
    survey.probes+survey.active.length<=6 && survey.active.every(validProbe),'survey')
  check(record(nav) && destination(nav.destination) && flag(nav.jumping) && unit(nav.progress) &&
    (!nav.jumping || nav.destination!==s.place),'navigation')
  checkVoyage(s)
  check(record(mission) && record(mission.visited) && count(mission.stage) && text(mission.title) && text(mission.objective) &&
    text(mission.hint) && text(mission.targetId) && (mission.jumpTo==='' || destination(mission.jumpTo)) &&
    (s.mode==='sandbox' || (text(mission.phase) && stageOf(mission.phase)===mission.stage)) &&
    ['playing','won','lost'].includes(mission.result),'mission')
  check(record(contacts) && count(contacts.wave) && (contacts.place==='' || destination(contacts.place)) && amount(contacts.time) &&
    (!contacts.wave || (vector(contacts.right) && vector(contacts.up))) && Array.isArray(s.entities),'contacts')
  const ids=new Set()
  for(const e of s.entities){
    check(record(e) && text(e.id) && e.id!=='' && !ids.has(e.id) && kinds.includes(e.kind) &&
      text(e.name) && vector(e.p) && vector(e.v) && amount(e.r) && number(e.hp) && amount(e.maxHp) &&
      flag(e.hostile) && flag(e.scanned) && flag(e.dead) && (e.kind!=='drone' || validDrone(e)),'contact')
    ids.add(e.id)
  }
  if(s.mode==='campaign' && mission.result==='playing' && !nav.jumping && mission.targetId)
    check(ids.has(mission.targetId),'objective contact')
}

export function saveGame(s){
  // A save from the pause menu must resume without replaying the last tick.
  const snapshot={...s,paused:false,events:[]}
  validate(snapshot)
  const json=JSON.stringify(snapshot)
  check(json.length<=MAX_SAVE_CHARS,'size')
  return json
}

export function loadGame(json){
  check(text(json) && json.length<=MAX_SAVE_CHARS,'size')
  const s=JSON.parse(json)
  validate(s)
  s.paused=false
  s.events=[]
  if(s.target && !targetOf(s))s.target=''
  return s
}
