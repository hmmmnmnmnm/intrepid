import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import spec from './ship.json' with {type:'json'}
import {applyPosture,bridgeState,coversSelected,cycleCovers,matches,readiness,readOrder,writeOrder} from './orders.js'
import {exerciseRefusal} from './ordnance.js'
import {restoreConn} from './command-watch.js'
import {bridgeField} from './bridge.js'
import {reading} from './instruments.js'
import {systems} from './systems.js'
import {createSCS} from './scs.js'

const banks=['svcforwardP','svcforwardS','svcaftP','svcaftS','svcstrikeP','svcstrikeS']
const capacity=[6,6,36,36,24,24]
const commands=['exercise:use','bridge:operations.right.TEST:1']
const mounts=spec.hull.filter(f=>['rail','beam'].includes(f.kind))
function watch(order={}){
  const s={order:{...readOrder(),...order},environment:'earth',pose:{},mode:'walk',zone:'deck',
    position:[0,-1.2,48],seat:{id:'operations'}}
  const sys=systems(s)
  sys.configure('earth')
  const {command,os,tick}=createSCS(s,[],sys)
  function tag(id){assert.equal(command('service:'+id),'',id)}
  function release(id){
    Object.assign(s,{mode:'walk',zone:'service',position:spec.access.find(a=>a.id===id).eye,seat:null})
    tag(id)
    Object.assign(s,{zone:'deck',position:[0,-1.2,48],seat:{id:'operations'}})
  }
  function advance(t=10){sys.tick(t);tick(0)}
  return {s,sys,os,command,tag,release,advance,status:()=>bridgeState(s.order,s.pose,os)}
}

test('2,304 authority combinations × sealed and open covers × Mission and Defence TEST',()=>{
  let cases=0,shots=0
  for(const hold of [false,true])for(const crew of [6,8,10])for(const officer of ['Tan','Relief'])
  for(const used of [0,92,96])for(let mask=0;mask<64;mask++)for(const open of [false,true]){
    // Independent oracle for old total-only bookmarks. The first 84
    // rounds occupy the four short banks, followed by long-range port.
    const loaded=used?[0,0,0,0,108-used,24]:capacity
    const ready=loaded.reduce((n,k,i)=>n+((mask>>i)&1?0:k),0)
    const allowed=!hold&&crew===10&&officer==='Tan'&&used<96&&ready>=4&&open
    const results=[]
    for(const action of commands){
      const {s,sys,command,tag,status}=watch({crew,used})
      // Inject authority after startup. A fresh ship cannot inherit a Relief watch.
      Object.assign(s.order,{officer,hold})
      banks.forEach((id,i)=>{if(mask&(1<<i))tag(id)})
      if(open)sys.configure('earth',true,['aft','forward','strike'])
      const before=status(),reason=exerciseRefusal(s,before),message=command(action)
      assert.equal(before.officer,officer)
      assert.equal(before.refusal,officer==='Relief'?'DEFENCE ONLY':crew<10?'RESTRICTED':hold?'HOLD':'ON WATCH')
      assert.equal(before.fitted,132)
      assert.equal(before.aboard,132-used)
      assert.equal(before.ready,ready)
      assert.equal(before.isolated,132-used-ready)
      assert.equal(before.exposed,open?ready:0)
      assert.equal(message,reason)
      assert.equal(!message,allowed)
      assert.equal(s.order.used,used+(allowed?4:0))
      const after=status()
      if(!allowed){
        assert.deepEqual(after,before)
        assert.equal(s.order.spentByBank,undefined)
      }else{
        assert.equal(after.exposed,before.exposed-4)
        assert.equal(after.ready,before.ready-4)
        assert.equal(after.isolated,before.isolated)
      }
      results.push({message,after})
    }
    assert.deepEqual(results[0],results[1])
    cases++
    if(allowed)shots++
  }
  assert.equal(cases,4608)
  assert.equal(shots,63+48)
})

test('a running order survives a bookmark change without borrowing a worker’s key or transferring command',()=>{
  const {s,sys,command,tag,advance,status}=watch()
  function restore(hash){
    const q=new URLSearchParams(hash)
    s.order=restoreConn(s,readOrder(q))
    sys.configure('earth',true,q.get('open').split(','),{restoring:true})
    advance(0)
  }
  tag('svcaftP')
  restore('open=aft,forward,strike')
  assert.equal(status().ready,96)
  assert.equal(command(commands[0]),'')
  const saved=new URLSearchParams()
  writeOrder(saved,s.order)
  saved.set('open',s.gates.filter(a=>a.open).map(a=>a.id).join(','))
  const bookmark=saved.toString()
  assert.equal(command(commands[1]),'')
  assert.deepEqual(s.order.spentByBank,[6,2,0,0,0,0])
  restore('open=strike&used=94')
  for(const action of commands)assert.match(command(action),/96-round limit/)
  assert.equal(s.order.used,94)
  restore(bookmark)
  assert.deepEqual(s.order.spentByBank,[4,0,0,0,0,0])
  assert.equal(s.pose.svcaftP,0)
  assert.equal(s.pose.svcaftS,1)
  assert.equal(status().ready,92)
  assert.equal(status().exposed,92)
  restore(bookmark+'&officer=Relief')
  assert.equal(s.order.officer,'Tan')
  for(const action of commands)assert.equal(command(action),'HOLD')
  for(const action of ['watch:park','watch:adeyemi','conn:Relief'])assert.equal(command(action),'')
  restore(bookmark)
  assert.equal(s.order.officer,'Relief')
  assert.equal(s.order.hold,true)
  for(const action of commands)assert.equal(command(action),'DEFENCE ONLY')
  assert.equal(s.order.used,4)
  assert.equal(status().ready,92)
})

test('packed export identifies both moving parts of every mount and every cover by bank',()=>{
  const b=readFileSync(new URL('../../docs/viewer/vigilant/Vigilant.glb',import.meta.url))
  const {nodes}=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)))
  const parts=nodes.filter(n=>['battery','forward','aft','strike'].includes(n.extras?.gate)&&n.extras.move)
  assert.equal(parts.length,58)
  for(const {name,extras} of parts){
    assert.deepEqual(extras,spec.groups[name])
    if(extras.gate==='battery'){
      const fitting=mounts.find(f=>f.id===extras.mount)
      assert(fitting,name)
      for(const move of extras.move)assert.deepEqual(move.slice(9),fitting.p)
    }else{
      assert(banks.includes('svc'+extras.bank))
      assert.equal(extras.bank.slice(0,-1),extras.gate)
    }
  }
  for(const f of mounts)assert.equal(parts.filter(n=>n.extras.mount===f.id).length,2,f.id)
  for(const bank of banks)assert.equal(parts.filter(n=>'svc'+n.extras.bank===bank).length,bank.startsWith('svcforward')?1:6,bank)
})

test('a single parked mount never parks its neighbours and restoring a tag never starts a motor',()=>{
  assert.equal(mounts.length,16)
  for(const f of mounts){
    const {s,sys,os,command,tag,release,advance,status}=watch()
    tag(f.station)
    const result=applyPosture(s,sys,'intercept')
    assert.deepEqual(result.refused,[f.kind+' '+f.id+' isolated'])
    assert.equal(matches(s.order,sys.g),false)
    advance(1)
    assert.equal(s.pose[f.station],0)
    assert.equal(os.defence,0)
    advance()
    for(const m of mounts)assert.equal(s.pose[m.station],Number(m!==f))
    assert.equal(status().trained,15)
    assert.equal(reading('operations',s).trained,15)
    assert.equal(reading('battleDefence',s).trained,15)
    assert.match(bridgeField(s,'operations','GUARD'),/15 .*500 GW/)
    assert.equal(os.defence,500)
    assert(command('service:'+mounts.find(m=>m!==f).station))
    release(f.station)
    advance()
    assert.equal(s.pose[f.station],0)
    assert.deepEqual(applyPosture(s,sys,'intercept').refused,[])
    advance(.1)
    assert(s.pose[f.station]>0&&s.pose[f.station]<1)
    advance()
    assert.equal(status().trained,16)
    assert(matches(s.order,sys.g))
  }
})

test('a partial preset names all failures and leaves healthy equipment operating',()=>{
  const {s,sys,os,tag,advance,status}=watch()
  for(const f of mounts)tag(f.station)
  tag('svcpicketP')
  tag('svcforwardP')
  const result=applyPosture(s,sys,'intercept')
  assert.equal(s.order.posture,'intercept')
  assert.equal(result.refused.length,3)
  const report=result.refused.join(' ')
  for(const f of mounts)assert(report.includes(f.id))
  assert.match(report,/picket/i)
  assert.match(report,/forward port/)
  advance()
  assert.equal(status().trained,0)
  assert.equal(status().blocked,true)
  assert.equal(os.defence,0)
  assert.deepEqual(readiness(sys.g),{observers:1,exposed:6,active:true})
})

test('one aft tag leaves 96 accessible and 36 exposed aft, isolated by side from D1 doors',()=>{
  const {s,sys,command,tag,advance,status}=watch({isolate:true})
  tag('svcaftP')
  assert(sys.request('aft',true))
  advance(.1)
  assert.equal(status().exposed,0)
  assert.equal(status().ready,96)
  for(const action of commands)assert.match(command(action),/open covers/)
  advance()
  assert.equal(s.pose.aftP,0)
  assert.equal(s.pose.aftS,0)
  assert.equal(s.pose.svcaftP,0)
  assert.equal(s.pose.svcaftS,1)
  assert.equal(status().open,36)
  assert.equal(status().exposed,36)
  for(let i=0;i<9;i++)assert.equal(command(commands[i%2]),'')
  assert.equal(status().ready,60)
  assert.equal(status().exposed,0)
  assert.equal(status().open,36)
  assert.deepEqual(s.order.spentByBank,[0,0,0,36,0,0])
  for(const action of commands)assert(command(action))
  assert.equal(s.order.used,36)
  const q=new URLSearchParams()
  writeOrder(q,s.order)
  assert.deepEqual(readOrder(q),s.order)
  q.set('spentByBank','0,0,0,0,0,36')
  assert.equal(readOrder(q).spentByBank,undefined)
  assert.equal(command('exercise:clear'),'')
  assert.equal(status().exposed,36)
  assert.equal(status().ready,96)
  assert.equal(s.order.used,0)
})

test('restore one bank from zero, spend four just once and refuse on close before the next tick',()=>{
  for(const action of commands){
    const {s,sys,command,tag,release,advance,status}=watch()
    banks.forEach(tag)
    assert.equal(status().ready,0)
    assert.match(command(action),/accessible/)
    assert.equal(s.order.used,0)
    release('svcforwardS')
    assert(sys.request('forward',true))
    advance()
    assert.equal(command(action),'')
    assert.equal(s.order.used,4)
    assert.equal(status().ready,2)
    assert.match(command(action),/accessible/)
    assert.equal(command('exercise:clear'),'')
    assert(sys.request('forward',false))
    assert.match(command(action),/open covers/)
    assert.equal(s.order.used,0)
  }
})

test('hull tracker and picket loss suppresses the same simulated observation across both bridges',()=>{
  const {s,sys,tag,advance}=watch({posture:'intercept'})
  const observe=expected=>{
    for(const id of ['sensor','operations','captain','battleDefence'])assert.equal(reading(id,s).contact,expected,id)
    for(const [id,page] of [['captain','TRACKS'],['sensor','SCOPE'],['operations','TRACK']]){
      assert(bridgeField(s,id,page).includes(expected),page)
    }
  }
  observe('K4 / 1.11 km')
  for(const f of spec.hull.filter(f=>f.kind==='tracker'))tag(f.station)
  observe('NO SIGNAL')
  assert(sys.request('picketS',true))
  advance(.1)
  observe('NO SIGNAL')
  advance()
  observe('K4 / 1.11 km')
  assert(sys.request('picketS',false))
  advance()
  observe('NO SIGNAL')
})

test('the B shortcut can close all working covers even when a whole pair is tagged',()=>{
  const {s,sys,tag,release,advance,status}=watch()
  tag('svcforwardP')
  tag('svcforwardS')
  assert.equal(coversSelected(s),false)
  assert.match(cycleCovers(s,sys).join(' '),/forward port, forward starboard/)
  advance()
  assert.equal(coversSelected(s),true)
  assert.equal(status().exposed,120)
  assert.deepEqual(cycleCovers(s,sys),[])
  advance()
  assert.equal(coversSelected(s),false)
  assert.equal(status().exposed,0)
  release('svcforwardP')
  assert.deepEqual(cycleCovers(s,sys),['forward starboard isolated'])
  advance()
  assert.equal(status().exposed,126)
  assert.equal(coversSelected(s),true)
  release('svcforwardS')
  advance()
  assert.equal(coversSelected(s),false)
  assert.equal(status().exposed,126)
  assert.deepEqual(cycleCovers(s,sys),[])
  advance()
  assert.equal(status().exposed,132)
})
