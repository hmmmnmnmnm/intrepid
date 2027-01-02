import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createSCS} from './scs.js'
import {readOrder} from './orders.js'
import {systems} from './systems.js'
import {fixtures} from './fixtures.js'
import {AIR,HULL,BODY,SUIT,hear,intercomGain,soundMix,newScape,soundScape} from './acoustics.js'
import {createFoley,cue,HZ,clipLength,clips,synthesise} from './foley.js'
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

function soundRig(s){
  const sources=[],events={}
  const param=()=>({setTargetAtTime(to){this.value=to}})
  class AudioContext{
    currentTime=0
    state='running'
    createGain(){return {gain:param(),connect(){}}}
    createBuffer(channels,length,sampleRate){
      const data=Array.from({length:channels},()=>new Float32Array(length))
      return {length,sampleRate,getChannelData:i=>data[i]}
    }
    async decodeAudioData(){return {sampleRate:100,numberOfChannels:1,getChannelData:()=>new Float32Array(5100)}}
    createBufferSource(){
      const src={loop:false,playbackRate:param(),connect(level){this.level=level;return level},
        start(at=0){this.at=at},stop(){this.stopped=true}}
      sources.push(src)
      return src
    }
    async close(){}
  }
  const doc={defaultView:{AudioContext}}
  const audio=vigilantSound(s,new Uint8Array(),doc,(_,name,fn)=>{events[name]=fn})
  return {sources,events,doc,audio}
}

test('one lazy audio graph, one key, one restart and a distinct warning for a refused burn',async()=>{
  const {s,set,command}=setup()
  const {sources,events,audio}=soundRig(s)
  assert.equal(sources.length,0)
  events.pointerup({})
  set('bridge:captain.voice.VOICE:1')
  audio.update()
  await Promise.resolve()
  assert.equal(sources.filter(v=>v.loop).length,16)
  assert.equal(sources.filter(v=>!v.loop).length,1)
  assert.equal(sources.at(-1).buffer.length,1280)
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
  // A deliberate restart is a separate mechanical event.
  set('engine')
  audio.update()
  audio.update()
  assert.equal(sources.length,18)
  const ignition=sources.at(-1)
  assert.equal(ignition.loop,false)
  assert.equal(ignition.buffer.sampleRate,HZ)
  assert.deepEqual(ignition.buffer.getChannelData(0),synthesise('ignite',new Float32Array(clipLength('ignite'))))
  // Mother sounds the occupied-route warning once. The refused order
  // cannot move the armrest, fire another ignition or click a key.
  s.climbing={slot:2}
  assert.equal(s.os.drive.setting,0)
  assert.match(command('bridge:captain.thrust.MORE:1'),/After ladder/)
  audio.update()
  audio.update()
  assert.equal(sources.length,19)
  assert.equal(sources.at(-1).loop,false)
  assert.equal(sources.at(-1).buffer.length,8800)
  assert.equal(sources.at(-1).buffer.sampleRate,16000)
  assert.equal(s.os.drive.thrust,0)
  audio.change('sound',false)
  assert.match(command('thrust:10'),/After ladder/)
  audio.update()
  audio.change('sound',true)
  assert.equal(sources.length,19)
  audio.dispose()
})

test('mute cancels scheduled sounds and resuming without an animation frame never replays old orders',async t=>{
  const {s,set}=setup()
  const {sources,events,doc,audio}=soundRig(s)
  t.after(()=>audio.dispose())
  events.pointerup({})
  await Promise.resolve()
  audio.update()
  s.seat={id:'captain'}
  audio.update()
  const buckle=sources.at(-1)
  assert.equal(buckle.at,.14)
  assert.equal(buckle.buffer.length,clipLength('buckle'))
  audio.change('sound',false)
  assert(buckle.stopped)
  const count=sources.length
  set('engine')
  set('bridge:captain.voice.VOICE:1')
  cue('clip',1,...s.position)
  audio.change('sound',true)
  audio.update()
  assert.equal(sources.length,count)
  doc.hidden=true
  events.visibilitychange()
  set('engine')
  set('bridge:captain.voice.VOICE:-1')
  s.watch.alarm++
  doc.hidden=false
  events.visibilitychange()
  audio.update()
  assert.equal(sources.length,count)
  set('engine')
  audio.update()
  assert.equal(sources.length,count+1)
  assert.equal(sources.at(-1).buffer.length,clipLength('quench'))
})

test('zero lock pressure cuts airborne cues, while contact and suit audio follow the physical listener',()=>{
  const {s}=setup()
  s.position=[0,-1.24,68.4]
  const e=s.eva={suit:1,pressure:101,locked:true}
  const gain=path=>hear(s,...s.position,path,{}).gain
  const full=gain(AIR)
  assert(full>0)
  e.pressure=50.5
  assert.equal(gain(AIR),full/2)
  e.pressure=0
  assert.equal(gain(AIR),0)
  assert(gain(BODY)>0&&gain(HULL)>0)
  e.exterior=true
  for(const path of [AIR,HULL,BODY])assert.equal(gain(path),0)
  assert.equal(gain(SUIT),1)
  const scape=soundScape(s,'EVA',newScape())
  assert(scape.breath>0)
  for(const id of ['cutting','collar','gust','motor','wet'])assert.equal(scape[id],0)
})

test('a door sounds only when travel begins and at actual end stops',()=>{
  const {s,sys}=setup()
  const names=[],foley=createFoley(name=>names.push(name))
  const advance=dt=>{sys.tick(dt);foley.update(s,dt,true)}
  advance(0)
  assert(sys.request('watchP',true))
  advance(0)
  assert.deepEqual(names,[])
  for(let i=0;i<6;i++)advance(.25)
  assert.deepEqual(names,['latch','crack','stop'])
  assert(sys.request('watchP',false))
  for(let i=0;i<6;i++)advance(.25)
  assert.deepEqual(names,['latch','crack','stop','latch','seal'])
})

test('synthesised effects stay finite, non-silent and below full scale',()=>{
  for(const name of clips){
    const data=synthesise(name,new Float32Array(clipLength(name)))
    let peak=0
    for(const v of data)peak=Math.max(peak,Math.abs(v))
    assert(peak>.01&&peak<1,name)
  }
})
