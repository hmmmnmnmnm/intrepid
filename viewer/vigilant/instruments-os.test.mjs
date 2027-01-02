import {test} from 'node:test'
import assert from 'node:assert/strict'
import {instrument,reading} from './instruments.js'
import {readOrder} from './orders.js'
import {createSCS} from './scs.js'
import {systems} from './systems.js'
import spec from './ship.json' with {type:'json'}

function setup(){
  const state={order:readOrder(),pose:{},environment:'earth',mode:'orbit',eva:{phase:'idle',pressure:101}}
  systems(state).configure('earth')
  const {command,tick}=createSCS(state,[{id:'ovenA'},{id:'ovenB'}])
  return {state,tick,set:id=>assert.equal(command(id),'',id),read:id=>reading(id,state)}
}

test('both bridges and the plant report delivered power and thrust independently of voyage studies',()=>{
  const {state,set,read,tick}=setup()
  Object.assign(state.order,{load:'full',heat:90,outage:true,posture:'intercept'})
  assert.equal(read('systems').heat,0)
  assert.equal(read('systems').capacity,1800)
  assert.equal(read('systems').power,22)
  assert.equal(read('captain').left,'1200.0')
  set('thrust:10')
  tick(2)
  assert.equal(read('systems').torch,1200)
  assert.equal(read('FP').power,1240)
  assert.ok(read('navigation').deltaV>0)
  assert.ok(read('FEED 2').tonnes<1200)
  for(const name of ['captain','pilot','reliefFlight']){
    assert.equal(read(name).thrust,state.os.drive.thrust.toFixed(1))
    assert.equal(read(name).left,state.os.propellant.toFixed(1))
  }
  set('engine')
  for(const name of ['captain','pilot','reliefFlight','systems','navigation'])assert.equal(read(name).drive,'SHUT DOWN')
  assert.equal(read('systems').torch,0)
  assert.equal(read('reliefFlight').thrust,'0.0')
  set('plant:FP')
  assert.equal(read('systems').capacity,1350)
  for(const name of ['FP','FS','AP','AS'])assert.deepEqual(read(name).units,[false,true,true,true])
  set('loop:P')
  assert.equal(read('HP').loop,false)
  assert.equal(read('HS').loop,true)
  set('feed:B2S')
  assert.equal(read('FEED 2').stbd,false)
  assert.equal(read('FEED 2').port,true)
})

test('aft starboard isolation and cooling margin agree on deck, at Engineering and at Relief',()=>{
  const {state,set,read}=setup()
  set('plant:AS')
  const original=read('HS').surplus
  for(const id of ['AS','systems','reliefFlight']){
    assert.equal(read(id).capacity,1350)
    assert.equal(read(id).power,state.os.power)
  }
  assert.deepEqual(read('AS').units,[true,true,true,false])
  set('service:svccool2S')
  assert.equal(state.os.area,1575)
  assert.ok(read('HS').surplus<original)
  for(const id of ['HS','systems','reliefFlight'])assert.equal(read(id).surplus,Math.round(state.os.surplus))
})

test('independent appliance timers, isolation, lock pressure and reduced crew reach the local screens',()=>{
  const {state,set,read,tick}=setup()
  set('ovenA')
  set('job:MEDICAL')
  tick(2.2)
  set('ovenA:hold')
  tick(3)
  assert.deepEqual(read('REHEAT A'),{seconds:28,paused:true})
  assert.equal(read('REHEAT B').seconds,0)
  assert.equal(read('MEDICAL').seconds,25)
  set('ovenA:release')
  tick(30)
  assert.deepEqual(read('REHEAT A'),{seconds:0,paused:false})
  assert.equal(read('MEDICAL').seconds,0)
  set('service:svctrackForeP')
  assert.equal(read('sensor').sensors,11)
  assert.equal(read('sensor').windows.filter(Boolean).length,11)
  assert.equal(read('DC DISPATCH').offline,1)
  set('service:svcB4S')
  assert.equal(read('battleDefence').beams,11)
  assert.equal(read('operations').blocked,false)
  assert.equal(read('operations').available,15)
  Object.assign(state.eva,{phase:'venting',pressure:39.6})
  assert.equal(read('BRIDGE DC').pressure,40)
  assert.equal(read('captain').phase,'VENTING')
  state.order.crew=8
  assert.equal(read('WATCH').crew,8)
})

test('Command and Defence count each isolated magazine once, regardless of cover pairing',()=>{
  const {state,set,read}=setup()
  state.order.isolate=true
  set('service:svcaftP')
  assert.equal(read('captain').isolated,36)
  set('service:svcforwardS')
  set('service:svcstrikeP')
  for(const key of ['captain','operations']){
    assert.equal(read(key).isolated,36+6+24)
    assert.equal(read(key).ready,66)
  }
  state.order.used=96
  state.order.spentByBank=[6,0,30,36,0,24]
  assert.equal(read('operations').ready,0)
  state.order.isolate=false
  assert.equal(read('captain').isolated,36)
  Object.assign(state,{mode:'walk',zone:'service',position:spec.access.find(a=>a.id==='svcaftP').eye})
  set('service:svcaftP')
  assert.equal(read('captain').ready,6)
})

test('all live glass paints valid labels and skips uploads between displayed changes',()=>{
  const {state,set,tick}=setup()
  const labels=[],positions=[]
  const ctx=new Proxy({
    fillText(s,x,y){labels.push(String(s));positions.push([String(s),x,y,this.textAlign])},
    measureText(s){return {width:String(s).length*15}},
    createLinearGradient(){return {addColorStop(){}}}
  },{get:(target,k)=>target[k]??(()=>{})})
  const original=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  try{
    set('ovenA')
    set('feed:B2P')
    set('service:svctrackUpperP')
    for(const job of Object.keys(state.os.jobs))set('job:'+job)
    tick(1.2)
    for(const {screen,system} of Object.values(spec.groups)){
      if(!screen?.startsWith('panel/'))continue
      labels.length=positions.length=0
      const tex=instrument(screen.slice(6),system,state)
      assert.ok(labels.length>2&&!labels.some(s=>/NaN|undefined/.test(s)),screen)
      if(screen.startsWith('panel/FEED ')){
        const base=tex.version
        assert.deepEqual([tex.image.width,tex.image.height],[1110,500])
        labels.length=positions.length=0
        tex.updateWatch(state)
        assert.equal(tex.version,base+1,screen+' first desktop exposure')
        assert.deepEqual([tex.image.width,tex.image.height],[1665,750])
      }
      const version=tex.version
      tex.updateWatch?.(state)
      assert.equal(tex.version,version,screen)
      if(screen==='panel/FEED 2'){
        for(const label of ['106.39','164.64','PORT SHUT'])assert.ok(labels.includes(label),label)
        const check=(port,stbd)=>{
          for(const [x,edge,name,mass,value,align] of [[160,30,'PORT','106.39',port,'right'],[672,818,'STBD','164.64',stbd,'left']]){
            assert.deepEqual(positions.filter(p=>p[1]===edge&&p[2]===90),
              [[name,edge,90,align==='left'?'right':'left']])
            assert.deepEqual(positions.filter(p=>p[1]===x&&[130,310].includes(p[2])),
              [[mass,x,130,align],[value,x,310,align]])
          }
          const header=port===stbd?'PAIR '+port:port==='OPEN'?'STBD SHUT':'PORT SHUT'
          assert.deepEqual(positions.filter(p=>p[1]===1014&&p[2]===38),[[header,1014,38,'right']])
        }
        check('SHUT','OPEN')
        assert.ok(labels.includes('ISOLATED')&&labels.includes('106.39 t'))
        for(const [id,port,stbd,stock] of [['B2P','OPEN','OPEN',null],['B2S','OPEN','SHUT','164.64 t'],
                                          ['B2P','SHUT','SHUT','271.03 t'],['B2S','SHUT','OPEN','106.39 t']]){
          const stamp=tex.version
          set('feed:'+id)
          labels.length=positions.length=0
          tex.updateWatch(state)
          assert.equal(tex.version,stamp+1)
          check(port,stbd)
          assert.ok(labels.includes('ISOLATED'))
          assert.deepEqual(positions.filter(p=>p[1]===1042&&p[2]===236),
            stock?[[stock,1042,236,'right']]:[])
          tex.updateWatch(state)
          assert.equal(tex.version,stamp+1)
        }
      }
      if(screen==='panel/sensor')assert.ok(labels.includes('11 / 12'))
      if(screen==='panel/REHEAT A'){
        assert.ok(labels.includes('00:29'))
        tick(.1)
        tex.updateWatch(state)
        assert.equal(tex.version,version)
        tick(1)
        tex.updateWatch(state)
        assert.equal(tex.version,version+1)
        assert.ok(labels.includes('00:28'))
      }
      tex.dispose()
    }
  }finally{
    if(original===undefined)delete globalThis.document
    else globalThis.document=original
  }
})
