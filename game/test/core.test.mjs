import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,step,saveGame,loadGame} from '../core.mjs'
import {byId,dist} from '../math.mjs'

const dt=1/60
const act=(s,...actions)=>step(s,dt,{actions})
const takeoff={type:'takeoff'}
const travel=place=>({type:'travel',place})
const select=id=>({type:'select',id})
const resume=s=>loadGame(saveGame(s))

test('Caldera starts seated, with fresh state and a uint32 seed',()=>{
  const s=createGame()
  assert.equal(s.mode,'campaign')
  assert.equal(s.seed,7)
  assert.equal(s.time,0)
  assert.equal(s.place,'berth')
  assert.equal(s.landed,true)
  assert.equal(s.view,'cockpit')
  assert.equal(s.mission.result,'playing')
  assert.equal(createGame('sandbox',-1).seed,0xffffffff)
  const before=saveGame(s)
  act(createGame(),takeoff)
  assert.equal(saveGame(s),before)
  assert.equal(saveGame(resume(s)),before)
})

test('one-shot cues and pause state stay out of checkpoints without mutating the live game',()=>{
  const s=createGame()
  s.paused=true
  s.events.push({type:'checkpoint'},{type:'log',text:'Stand by.'})
  const pending=s.events.slice()
  const restored=resume(s)
  assert.equal(restored.paused,false)
  assert.deepEqual(restored.events,[])
  const stale=loadGame(JSON.stringify(s))
  assert.equal(stale.paused,false)
  assert.deepEqual(stale.events,[])
  assert.deepEqual(act(s,takeoff),pending)
  assert.deepEqual(act(s,takeoff),[])
  assert.equal(s.paused,true)
  assert.equal(s.time,0)
  assert.equal(s.landed,true)
  assert.equal(act(restored,takeoff,takeoff).filter(e=>e.type==='takeoff').length,1)
  assert.equal(restored.place,'orbit')
  assert.equal(restored.view,'chase')
  assert.equal(restored.landed,false)
  assert.ok(byId(restored,'gate'))
  for(const result of ['won','lost']){
    restored.mission.result=result
    const before=saveGame(restored)
    assert.deepEqual(step(restored,dt,{throttle:1,actions:[{type:'view',view:'walk'}]}),[])
    assert.equal(saveGame(restored),before)
  }
})

test('selection cycles over live contacts, honours the objective and ignores bad ids',()=>{
  const s=createGame('sandbox')
  act(s,travel('rings'))
  const [first,second,third]=s.entities.filter(e=>!e.dead)
  second.dead=true
  act(s,select(first.id))
  act(s,select(second.id),select('missing'))
  assert.equal(s.target,first.id)
  const events=act(s,{type:'cycle'})
  assert.equal(s.target,third.id)
  assert.ok(events.some(e=>e.type==='select'))
  s.mission.targetId=first.id
  act(s,{type:'objectiveTarget'})
  assert.equal(s.target,first.id)
  act(s,{type:'view',view:'walk'})
  s.room='engineering'
  s.walkEye=[1,2,3]
  const walking=resume(s)
  assert.deepEqual(walking.walkEye,[1,2,3])
  act(walking,{type:'view',view:'cockpit'})
  assert.equal(walking.room,'')
  assert.equal(walking.walkEye,null)
})

test('sandbox travel retires probes and fire in the old frame and is ignored in campaign',()=>{
  const campaign=createGame()
  act(campaign,travel('rings'))
  assert.equal(campaign.place,'berth')
  const s=createGame('sandbox')
  act(s,takeoff)
  const inventory=s.survey.probes
  act(s,select('buoy'),{type:'probe'})
  assert.equal(s.survey.probes,inventory-1)
  s.flight.p=[3000,-800,18000]
  s.combat.incoming.push({from:[0,0,0],to:s.flight.p.slice(),damage:500})
  act(s,travel('unknown'),travel('rings'))
  assert.equal(s.place,'rings')
  assert.ok(byId(s,'relay'))
  assert.equal(s.stats.distance,0)
  assert.equal(s.survey.active.length,0)
  assert.equal(resume(s).survey.probes,inventory)
  assert.equal(s.damage.hull,100)
  assert.equal(s.damage.shield,100)
  const relay=byId(s,'relay')
  act(s,travel('rings'))
  assert.equal(byId(s,'relay'),relay)
  act(s,travel('berth'))
  assert.equal(s.landed,true)
  assert.equal(s.view,'cockpit')
})

test('invalid frame times do nothing, oversized frames and axes cannot overflow a tick',()=>{
  const s=createGame()
  act(s,takeoff)
  const expected=resume(s)
  for(const bad of [NaN,Infinity,-1,0])step(s,bad,{throttle:1})
  const actions=Object.freeze([null,42,{},select('absent'),{type:'view',view:'invalid'},
    {type:'allocate',system:'drive',value:Infinity},travel('earth')])
  step(s,Number.MAX_VALUE,Object.freeze({yaw:NaN,pitch:Infinity,throttle:99,actions}))
  step(expected,dt,{throttle:1})
  assert.equal(saveGame(s),saveGame(expected))
})

test('a live flight resumes deterministically with distance measured from actual movement',()=>{
  const s=createGame('sandbox',38)
  act(s,travel('rings'),select('relay'))
  let travelled=0
  for(let i=0;i<90;i++){
    const start=s.flight.p.slice()
    step(s,dt,{throttle:1,roll:.15,yaw:.2,fire:i===89,actions:i===89?[{type:'probe'}]:[]})
    travelled+=dist(start,s.flight.p)
  }
  assert.ok(travelled>0)
  assert.equal(s.stats.distance,travelled)
  assert.ok(s.combat.bolts.length)
  assert.ok(s.survey.active.length)
  const other=resume(s)
  assert.notEqual(other.flight.p,s.flight.p)
  assert.equal(saveGame(other),saveGame(s))
  for(let i=0;i<60;i++){
    const input={strafe:.4,pitch:-.15,brake:i>40}
    step(s,dt,input)
    step(other,dt,input)
  }
  assert.equal(saveGame(other),saveGame(s))
})

test('reloading each probe phase returns one craft without duplicating the scan',()=>{
  let s=createGame('sandbox')
  act(s,travel('rings'),select('relay'),{type:'probe'})
  const phases=[]
  for(let i=0;i<1500 && s.survey.active.length;i++){
    const {phase}=s.survey.active[0]
    if(phase!==phases.at(-1)){
      phases.push(phase)
      s=resume(s)
    }
    step(s,dt)
  }
  assert.deepEqual(phases,['launch','outbound','scanning','return','dock'])
  assert.equal(s.survey.probes,6)
  assert.equal(s.stats.scans,1)
})

test('assisted approach and jump resume without counting a new origin as flight distance',()=>{
  let s=createGame('sandbox')
  act(s,takeoff)
  act(s,select('gate'),{type:'assist'})
  for(let i=0;i<120;i++)step(s,dt)
  s=resume(s)
  assert.equal(s.target,'gate')
  assert.equal(s.flight.assist,true)
  const ready=()=>dist(s.flight.p,byId(s,'gate').p)<630 && s.flight.speed<40
  for(let i=0;i<40*60 && !ready();i++)step(s,dt)
  assert.ok(ready())
  const distance=s.stats.distance
  assert.ok(distance>4000)
  act(s,{type:'jump',place:'rings'})
  for(let i=0;i<60;i++)step(s,dt)
  assert.equal(s.nav.jumping,true)
  const other=resume(s)
  const cues=[]
  for(let i=0;i<600 && other.nav.jumping;i++)cues.push(...step(other,dt))
  assert.equal(other.place,'rings')
  assert.equal(other.stats.jumps,1)
  assert.equal(cues.filter(e=>e.type==='arrival').length,1)
  assert.ok(byId(other,'relay'))
  assert.ok(Math.abs(other.stats.distance-distance)<1)
  assert.equal(saveGame(resume(other)),saveGame(other))
})

test('a robot already at work survives reload and completes a single repair',()=>{
  const s=createGame('sandbox')
  act(s,takeoff)
  act(s,{type:'breach'})
  act(s,{type:'repair'})
  for(let i=0;i<60;i++)step(s,dt)
  assert.equal(s.damage.breach,true)
  assert.equal(s.damage.bot,true)
  const other=resume(s)
  for(let i=0;i<90*60 && other.damage.breach;i++)step(other,dt)
  assert.equal(other.mission.result,'playing')
  assert.equal(other.damage.breach,false)
  assert.equal(other.stats.repairs,1)
  assert.equal(saveGame(resume(other)),saveGame(other))
})

test('a breach requires repairs and the rescue checkpoint counts Kit once without combat',()=>{
  // Enter the rings with the same state as a completed transit from Nacre.
  // The full set of journey and reload boundaries is covered in voyage.test.
  let s=createGame('sandbox')
  act(s,travel('rings'))
  s.mode='campaign'
  Object.assign(s.mission,{stage:3,phase:'ringsJump',jumpTo:'rings'})
  step(s,dt)
  assert.equal(s.mission.phase,'relay')
  for(const id of ['relay','wreck']){
    byId(s,id).scanned=true
    s.stats.scans++
    step(s,dt)
  }
  s=resume(s)
  assert.equal(s.entities.some(e=>e.hostile),false)
  assert.equal(s.stats.kills,0)
  assert.equal(s.damage.breach,true)
  act(s,{type:'view',view:'walk'})
  s.room='engineering'
  act(s,{type:'manualRepair'})
  s=resume(s)
  for(let i=0;i<600 && s.damage.breach;i++)step(s,dt)
  assert.equal(s.mission.targetId,'pod')
  act(s,{type:'view',view:'cockpit'})

  const recover={type:'interact',id:'pod'}
  const pod=byId(s,'pod')
  s.flight.p=pod.p.slice()
  s.flight.p[2]+=250
  s.flight.v=[0,0,50]
  s.flight.speed=50
  act(s,select('pod'),recover)
  assert.equal(s.stats.rescued,0)
  s.flight.v=pod.v.slice()
  s.flight.speed=Math.hypot(...pod.v)
  s=resume(s)
  const rescue=act(s,recover)
  assert.ok(rescue.some(e=>e.type==='checkpoint'))
  assert.equal(s.stats.rescued,1)
  s=resume(s)
  assert.equal(s.mission.jumpTo,'earth')
  assert.equal(s.target,'gate')
  assert.equal(act(s,recover).some(e=>e.type==='checkpoint'),false)
  assert.equal(s.stats.rescued,1)
})

test('a pending impact survives a save and a lost ship can retry an earlier checkpoint',()=>{
  const s=createGame()
  act(s,takeoff)
  const checkpoint=saveGame(s)
  s.damage.shield=0
  s.damage.hull=1
  s.damage.hits.push({amount:100,p:s.flight.p.slice(),source:'impact'})
  const hit=resume(s)
  step(hit,dt)
  assert.equal(hit.mission.result,'lost')
  const stopped=saveGame(hit)
  assert.deepEqual(act(hit,{type:'repair'}),[])
  assert.equal(saveGame(hit),stopped)
  const retry=loadGame(checkpoint)
  step(retry,dt)
  assert.equal(retry.mission.result,'playing')
  assert.equal(retry.damage.hull,100)
  assert.ok(retry.time>s.time)
})

test('corrupt and incompatible checkpoints fail before the next simulation tick',()=>{
  const s=createGame('sandbox')
  act(s,travel('rings'))
  act(s,select('relay'),{type:'probe'})
  act(s,{type:'skirmish'})
  const json=saveGame(s)
  for(const mutate of [
    x=>x.version++, x=>x.mode='story', x=>x.seed=-1, x=>x.time=null,
    x=>x.flight.p[0]=Number.MAX_VALUE, x=>x.damage.hits=[{}],
    x=>x.place='void', x=>x.stats.distance=-10, x=>x.flight.q=[0,0,0,0],
    x=>x.flight.v=[0,0], x=>x.power.drive='360', x=>x.damage.hull=-1,
    x=>x.power.returnDrive=null, x=>x.damage.shieldDelay='3', x=>x.combat.notices=null,
    x=>x.combat.missileCooldown={}, x=>x.combat.nextId=null, x=>x.combat.barrel=0,
    x=>x.survey.active[0].dir=null, x=>x.survey.active[0].phase='missing',
    x=>x.contacts.right=[], x=>x.entities.find(e=>e.hostile).model='missing',
    x=>x.combat.bolts=[{}], x=>x.survey.active=[null], x=>x.nav.progress=2,
    x=>x.nav.destination='warp', x=>x.mission.jumpTo='berth',
    x=>x.trade.credits=-1, x=>x.trade.cargo.tea=9, x=>x.trade.stock.earth=null,
    x=>x.voyage.outside=true, x=>x.shore={p:[]}, x=>x.evidence.found=null,
    x=>x.scoop.active=true, x=>x.approach.active=true, x=>x.approach.offset=[0],
    x=>x.mission.result='finished', x=>x.entities.push(x.entities[0]),
    x=>x.entities[0].p[1]=null, x=>x.walkEye=[1,2,3,4]
  ]){
    const broken=JSON.parse(json)
    mutate(broken)
    assert.throws(()=>loadGame(JSON.stringify(broken)),/Invalid Dead Reckoning save/,String(mutate))
  }
  for(const bad of [null,{},'','{','null','[]','{"bad":1e999,'+json.slice(1),
    '{"__proto__":{},'+json.slice(1),'{"bad":'+'['.repeat(50)+'0'+']'.repeat(50)+','+json.slice(1)]){
    assert.throws(()=>loadGame(bad))
  }
  const stranded=createGame()
  act(stranded,takeoff)
  stranded.entities=[]
  assert.throws(()=>loadGame(JSON.stringify(stranded)),/objective contact/)
  const missingPhase=createGame()
  delete missingPhase.mission.phase
  assert.throws(()=>loadGame(JSON.stringify(missingPhase)),/mission/)
  s.flight.v[1]=Infinity
  assert.throws(()=>saveGame(s))
})
