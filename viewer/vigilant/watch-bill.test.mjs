// Operational rehearsal, paired with the packed-volume casualty transfer test.
// These are station allocations. A wrap, a suit and a raft seat are different items.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import spec from './ship.json' with {type:'json'}
import {systems} from './systems.js'
import {readOrder} from './orders.js'
import {createSCS} from './scs.js'
import {watchReading} from './command-watch.js'
import {berths} from './crew.js'

const complement=n=>berths.filter(name=>n===10||!['Okoro','Varga'].includes(name))
const evidence={watches:[],alarms:[],escape:[]}
const unique=(roster,names)=>{
  assert.equal(names.length,new Set(names).size,'double assignment')
  assert.deepEqual([...roster].sort(),[...names].sort())
}
function bridge(n){
  const s={order:{...readOrder(),crew:n},pose:{},position:[0,-1.2,48],seat:{id:'captain'},mode:'walk',zone:'deck'}
  const sys=systems(s)
  sys.configure('earth')
  const {os,command,tick}=createSCS(s,[],sys)
  const set=(...names)=>names.forEach(k=>assert.equal(command(k),'',k))
  return {s,os,command,tick,sys,set}
}

test('Three watches protect rest at ten and eight, and an alarm ends the normal bill',()=>{
  const watches={
    10:[['Bell','Costa','Chen'],['Park','Adeyemi','Sen'],['Okoro','Varga','Vale']],
    8:[['Bell','Costa'],['Park','Adeyemi'],['Tan','Vale']]
  }
  for(const n of [10,8]){
    const rest=n===10?['Tan']:['Chen','Sen']
    const occupied=watches[n].flat()
    unique(complement(n),[...occupied,...rest])
    // Incoming crew read the board for 15 minutes. Reserve the eight hours
    // ending 30 minutes before their next watch against meals and training.
    const schedule=watches[n].map((names,index)=>{
      const on=index*480
      const overlap=[on-15,on+480],sleep=[on+1440-510,on+1440-30]
      assert.ok(overlap[1]<=sleep[0]&&sleep[1]<=overlap[0]+1440)
      return {names,minutesOn:overlap,protectedRest:sleep}
    })
    const quiet=2*(24+.25*3),balance=8*(n-1)-quiet
    assert.equal(balance,n===10?22.5:6.5)
    evidence.watches.push({n,rest,schedule,postCasualtyQuietCrewHours:quiet,remainingHoursAtEightEach:balance})
  }
})

test('Return alarm, simultaneous fault, transfer of control, isolation and blocked patient routes',()=>{
  for(const n of [10,8]){
    const {s,os,command,sys,set,tick}=bridge(n)
    const roles=(phase,stations)=>{
      unique(complement(n),Object.values(stations))
      evidence.alarms.push({n,phase,stations,conn:watchReading(s).conn})
    }
    set('watch:landing')
    assert.ok(command('watch:park')&&command('watch:adeyemi')&&command('conn:Relief'))
    assert.equal(s.order.officer,'Tan')
    set('watch:landing','watch:park')
    assert.ok(command('conn:Relief'))
    set('watch:adeyemi')
    const team={command:'Tan',helmAndTrack:'Bell',pictureAndVoice:'Costa',plant:'Sen',standby:'Park',localDefence:'Adeyemi'}
    if(n===10){
      set('watch:repair')
      roles('paired repair',{...team,defence:'Varga',care:'Okoro',repair:'Chen',repairMate:'Vale'})
      set('watch:casualty')
      assert.equal(s.watch.repair,false)
      assert.ok(s.watch.casualty&&s.order.hold)
      assert.match(watchReading(s).medical,/OKORO/)
      roles('Varga call',{...team,patient:'Varga',care:'Okoro',secondBearer:'Vale',localStop:'Chen'})
    }else{
      // Bell's loss is a paper exercise. The Varga command cannot conjure
      // two absent crew or send Vale to a paired repair on this watch.
      assert.ok(command('watch:repair')&&command('watch:casualty'))
      roles('restrict before alarm',{...team,localStop:'Chen',care:'Vale'})
    }
    set('watch:landing','conn:Relief')
    assert.equal(s.order.officer,'Relief')
    assert.ok(s.order.hold)
    assert.equal(sys.request('passageP',true),false)
    assert.equal(sys.request('plantP',true),false)
    const route={command:'Tan',helmTrackAndVoice:'Park',picture:'Costa',plant:'Sen',localDefence:'Adeyemi'}
    roles('01-P06 isolated, handoff complete',n===10?
      {...route,patient:'Varga',care:'Okoro',secondBearer:'Vale',localStop:'Chen',checkFix:'Bell'}:
      {...route,patient:'Bell',care:'Vale',secondBearerAfterStop:'Chen'})
    // Test the alternate and then the shared starboard endpoint. A crew
    // unable to get past the cabin door holds at S07 even with a clear Bridge.
    const open=id=>{
      assert.ok(sys.request(id,true),id)
      sys.tick(spec.gates[id].seconds)
      assert.equal(s.pose[id],1)
    }
    for(const id of ['alcoveS','plantS','watchS','watchP','fore'])open(id)
    os.inhibit.cabinS='Cabin isolated'
    assert.equal(sys.request('cabinS',true),false)
    delete os.inhibit.cabinS
    open('cabinS')
    os.inhibit.splitFore='Spine isolated'
    assert.equal(sys.request('splitFore',true),false)
    delete os.inhibit.splitFore
    s.eva={locked:true,pressure:0,phase:'vacuum'}
    assert.equal(sys.request('liftAft',true),false)
    s.eva={locked:false,pressure:101,phase:'idle'}
    open('liftAft')
    set('conn:Tan','watch:landing')
    // Check return-air trip at the actual complement before abandonment.
    // This shared reserve has no per-suit endurance model.
    set('air')
    tick(60)
    assert.ok(Math.abs(os.airReserve-(100-n))<.05)
    tick(1200/n-60+.2)
    assert.equal(os.air,true)
    evidence.alarms.push({n,returnAirRestartSeconds:1200/n,reserveAtRestartPercent:+os.airReserve.toFixed(1)})
  }
})

function muster(names,patient,bearers,{well,raft,landing=true}){
  if(!landing||well==='none')return {hold:'No continuous route'}
  const lead=[patient,...bearers,'Park']
  if(names.length>8)lead.push('Adeyemi')
  const others=names.filter(name=>!lead.includes(name))
  const aboard=raft==='both'?[]:others.splice(0,Math.max(0,names.length-6))
  const seats=raft==='both'?{S:lead,P:others}:{[raft]:[...lead,...others]}
  unique(names,[...Object.values(seats).flat(),...aboard])
  const assignments=[]
  for(const [side,list] of Object.entries(seats)){
    assert.ok(list.length<=spec.refit.rafts[side==='P'?0:1])
    for(const [i,name] of list.entries()){
      // Two overhead grab bars at each station. Queue clear of the throat,
      // bring up one person per turn. No occupant is counted as a handhold.
      assignments.push({name,seat:side+(i+1),wrap:side+(i+1),restraint:name===patient?'sling and lap belt':'seat belt',loadingTurn:i+1})
    }
  }
  assert.ok(aboard.length<=4)
  return {well,raft,assignments,shelter:aboard.map((name,i)=>({name,suit:i+1,rail:i+1,room:'01-C07'}))}
}
test('Ship’s company can stage a restrained survivor without outside help, with either forward approach lost',()=>{
  for(const n of [10,8]){
    const names=complement(n)
    const patient=n===10?'Varga':'Bell',bearers=n===10?['Okoro','Vale']:['Vale','Chen']
    assert.ok(muster(names,patient,bearers,{well:'none',raft:'both'}).hold)
    assert.ok(muster(names,patient,bearers,{well:'P',raft:'both',landing:false}).hold)
    for(const well of ['P','S'])for(const raft of ['both','P','S']){
      const check=muster(names,patient,bearers,{well,raft})
      assert.equal(check.shelter.length,raft==='both'?0:n-6)
      assert.equal(check.assignments[0].name,patient)
      evidence.escape.push(check)
    }
  }
  // Independent rescue case: 10 crew and an additional nonambulatory person.
  // Ten suits cannot cover eleven people. Each loading station has six wraps.
  const extra=muster([...berths,'Guest'],'Guest',['Vale','Chen'],{well:'P',raft:'both'})
  assert.equal(extra.assignments.length,11)
  evidence.escape.push(extra)
  if(process.env.VIGILANT_WATCH_EVIDENCE)writeFileSync(process.env.VIGILANT_WATCH_EVIDENCE,JSON.stringify(evidence,null,2)+'\n')
})
