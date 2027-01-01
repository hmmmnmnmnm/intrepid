import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createSCS} from './scs.js'
import {readOrder} from './orders.js'
import {systems} from './systems.js'
import {fixtures} from './fixtures.js'
import {intercomGain,soundMix} from './acoustics.js'
import {vigilantSound} from './sound.js'

function setup(){
  const s={order:readOrder(),environment:'earth',pose:{},mode:'walk',zone:'deck',position:[0,-1.24,48]}
  const sys=systems(s)
  sys.configure('earth')
  const c=createSCS(s,fixtures,sys)
  const set=id=>assert.equal(c.command(id),'',id)
  const mix=()=>soundMix(s).levels
  return {...c,set,s,sys,mix}
}

test('drive sound follows idle, delivered thrust, shutdown, governor and interlocks',()=>{
  const {s,os,set,command,mix}=setup()
  const idle=mix().thrust
  assert(idle>0)
  set('thrust:10')
  const burn=mix()
  assert(burn.thrust>idle)
  set('plant:FP');set('plant:FS')
  assert.equal(os.drive.setting,10)
  assert(mix().thrust<burn.thrust&&mix().thrust>idle)
  assert(mix().plant<burn.plant)
  set('engine')
  assert(command('thrust:1'))
  assert.equal(mix().thrust,0)
  assert(mix().plant>0&&mix().duct>0)
  set('engine')
  assert.equal(mix().thrust,idle)
  s.environment='warp'
  assert(command('engine'))
  assert(mix().thrust>idle)
})

test('return air, thermal circuits, water services and emergency power change their own stems',()=>{
  const {os,set,mix,tick}=setup()
  const start=mix()
  set('air')
  assert.equal(mix().duct,0)
  tick(121)
  assert.equal(mix().duct,start.duct)
  set('loop:P')
  assert.equal(mix().extractor,start.extractor/2)
  set('supply')
  assert(mix().pump<start.pump)
  set('recovery')
  assert(mix().pump<.1)
  for(const id in os.cartridges)os.cartridges[id]=1e-12
  tick(.1)
  assert.equal(mix().thrust,0)
  assert.equal(mix().pump,0)
})

test('running fixtures and workstations are local, paused motors and stationary gates are silent',()=>{
  const {s,set,mix,sys,tick}=setup()
  set('tapP')
  const far=mix().water
  s.position=[-4.7,-1.24,37]
  assert(mix().water>far*10)
  set('supply')
  assert.equal(mix().water,0)
  set('supply');set('toiletP')
  assert(mix().bay>0&&mix().water>0)
  tick(5)
  assert.equal(mix().bay,0)
  s.position=[-7,-1.24,38.1]
  set('ovenG')
  assert(mix().motor>0)
  set('ovenG:hold')
  assert.equal(mix().motor,0)
  set('ovenG:release')
  assert(mix().motor>0)
  s.zone='upper';s.position=[7,3.1,38]
  assert.equal(mix().motor,0)
  set('job:SPINDLE')
  assert(mix().motor>0)
  tick(31)
  assert.equal(mix().motor,0)
  s.zone='deck';s.position=[-3,-1.24,45.3]
  assert(sys.request('watchP',true))
  assert.equal(mix().servo,0)
  sys.tick(.25)
  assert(mix().servo>0)
  sys.tick(2)
  assert.equal(mix().servo,0)
})

test('vent and repressurisation depend on actual pressure, only the suit is audible on EVA',()=>{
  const {s,mix,set}=setup()
  set('engine')
  s.position=[0,-1.24,68.4]
  const e=s.eva={suit:1,pressure:101,phase:'venting',locked:true}
  const full=mix()
  e.pressure=50.5
  assert.equal(mix().plant,full.plant/2)
  assert(mix().air>0&&mix().air<full.air)
  e.pressure=0
  assert.deepEqual(Object.keys(mix()).filter(k=>mix()[k]),['suit'])
  e.exterior=true
  assert.deepEqual(mix(),{suit:full.suit})
})

test('Bridge channel selection, receive level and sidetone operate independently',()=>{
  const {os,mix,set}=setup()
  const b=os.bridge
  const start=mix().rack
  set('bridge:captain.voice.NET:1')
  assert(mix().rack>start)
  for(let i=0;i<3;i++)set('bridge:captain.voice.VOICE:-1')
  assert(mix().rack<start)
  for(let i=0;i<2;i++)set('bridge:captain.right.COMMS:1')
  assert.equal(intercomGain(b,'captain.right.COMMS'),10**.4)
  assert.equal(intercomGain(b,'captain.voice.VOICE'),0)
})

test('one lazy audio graph, no duplicate key sounds, no engine replay after mute',async()=>{
  const {s,set,command}=setup()
  const sources=[],events={}
  const param=()=>({setTargetAtTime(to){this.value=to}})
  class AudioContext{
    currentTime=0
    state='running'
    createGain(){return {gain:param(),connect(){}}}
    createBuffer(channels,length){return {getChannelData:()=>new Float32Array(length)}}
    async decodeAudioData(){return {sampleRate:100,numberOfChannels:1,getChannelData:()=>new Float32Array(5100)}}
    createBufferSource(){
      const src={playbackRate:param(),connect(level){this.level=level;return level},start(){}}
      sources.push(src)
      return src
    }
    async close(){}
  }
  const doc={defaultView:{AudioContext}}
  const audio=vigilantSound(s,new Uint8Array(),doc,(_,name,fn)=>{events[name]=fn})
  assert.equal(sources.length,0)
  events.pointerup({})
  set('bridge:captain.voice.VOICE:1')
  audio.update()
  await Promise.resolve()
  assert.equal(sources.filter(v=>v.loop).length,16)
  assert.equal(sources.filter(v=>!v.loop).length,1)
  const engine=sources[0].level.gain
  assert(engine.value>0)
  audio.change('sound',false)
  assert.equal(engine.value,0)
  set('bridge:captain.voice.VOICE:-1')
  set('engine')
  audio.update()
  audio.change('sound',true)
  assert.equal(engine.value,0)
  assert.equal(sources.length,17)
  // Mother sounds the occupied-route warning once, including a rejected
  // request which never moves the armrest or starts the engine sound.
  set('engine')
  s.climbing={slot:2}
  assert.equal(s.os.drive.setting,0)
  assert.match(command('bridge:captain.thrust.MORE:1'),/After ladder/)
  audio.update()
  audio.update()
  assert.equal(sources.length,18)
  assert.equal(sources.at(-1).loop,false)
  audio.change('sound',false)
  assert.match(command('thrust:10'),/After ladder/)
  audio.update()
  audio.change('sound',true)
  assert.equal(sources.length,18)
  audio.dispose()
})
