import {seamless} from '../sound/index.js'
import cues from '../sound/cues.json' with {type:'json'}
import {soundMix,intercomGain} from './acoustics.js'
import spec from './ship.json' with {type:'json'}

const soundKey='vigilant.sound.v1'

// Small mono effects alongside the recorded stereo room tones. Synthesise
// once when audio unlocks. No worklets or per-device audio graphs.
function effects(ctx){
  const hz=16000,n=2*hz
  const samples=length=>ctx.createBuffer(1,length,hz)
  const clips={water:samples(n),servo:samples(n),motor:samples(n),pump:samples(n),suit:samples(n),key:samples(1280),warning:samples(8800)}
  const [water,servo,motor,pump,suit,key,warning]=Object.values(clips).map(b=>b.getChannelData(0))
  let low=0,mid=0,high=0
  for(let i=0;i<n;i++){
    const noise=Math.random()*2-1,t=i/hz,a=t*Math.PI*2
    low+=.06*(noise-low);mid+=.23*(noise-mid);high+=.66*(noise-high)
    const air=mid-low,hum=Math.sin(60*a)
    water[i]=.26*(high-low)*(.91+.09*Math.sin(a*6.5))
    servo[i]=.41*air+.053*Math.sin(192*a+.61*Math.sin(a*9))
    motor[i]=.095*Math.sin(120*a)+.052*hum+.21*air
    pump[i]=.053*Math.sin(88*a)+.48*low
    suit[i]=.45*mid*(.91+.09*Math.sin(a*.5))
    if(i<warning.length){
      // Two short general-circuit pulses. No loop and no stale replay on unmute.
      const pulse=t%.28
      if(pulse<.19)warning[i]=.44*Math.sin(810*a)*Math.min(1,pulse*90,(.19-pulse)*40)
    }
    if(i<key.length)key[i]=(.44*noise+.2*Math.sin(a*932))*Math.exp(-t*88)*Math.min(1,t*700)
  }
  return clips
}

export function vigilantSound(state,bytes,doc,on){
  const win=doc.defaultView,Audio=win.AudioContext||win.webkitAudioContext
  let saved
  try{saved=JSON.parse(win.localStorage.getItem(soundKey))}catch{}
  state.soundAvailable=!!Audio
  state.sound=!!Audio&&saved?.enabled!==false
  state.volume=Number.isFinite(saved?.volume)?Math.max(0,Math.min(1,saved.volume)):.54

  let ctx,master,key,warning,alarm=state.watch?.alarm,retired=false,next=0,timer
  let serial=state.os?.bridge?.serial||0
  const tracks=new Map()
  const audible=()=>state.sound&&!doc.hidden&&!state.loading&&!state.error
  function ramp(param,to,time){
    if(Math.abs((param.goal??-1)-to)<.001&&(to!==0||param.goal===0))return
    param.goal=to
    param.setTargetAtTime(to,ctx.currentTime,time)
  }
  function play(clip,loop,gain,pitch=1){
    const src=ctx.createBufferSource(),level=ctx.createGain()
    src.buffer=clip;src.loop=loop;src.playbackRate.value=pitch
    level.gain.value=gain
    src.connect(level).connect(master)
    src.start()
    return {gain:level.gain,pitch:src.playbackRate}
  }
  function update(force=false){
    if(retired)return
    const b=state.os?.bridge
    if(b&&!audible())serial=b.serial
    if(!audible())alarm=state.watch?.alarm
    if(!master)return
    if(warning&&state.watch&&alarm!==state.watch.alarm){
      alarm=state.watch.alarm
      play(warning,false,.62)
    }
    if(b&&key&&serial!==b.serial){
      serial=b.serial
      const radio=b.last.startsWith('captain.voice.')||b.last==='captain.right.COMMS'
      const sidetone=radio?intercomGain(b,'captain.right.COMMS'):0
      play(key,false,.37+.17*sidetone,radio?1.48:.89)
    }
    if(!force&&ctx.currentTime<next)return
    next=ctx.currentTime+.0625
    ramp(master.gain,audible()?state.volume**1.35:0,.045)
    if(!audible()){
      for(const track of tracks.values())ramp(track.gain,0,.035)
      return
    }
    if(!tracks.size)return
    const {room,levels}=soundMix(state)
    state.soundRoom=room
    const o=state.os,fire=Math.sqrt(o.drive.thrust/spec.refit.continuousMN)
    for(const [name,track] of tracks){
      ramp(track.gain,levels[name]||0,name==='thrust'?.145:name==='servo'?.038:.105)
      if(name==='thrust')ramp(track.pitch,state.environment==='warp'?1.16:.77+.34*fire+.085*(state.turnLoad||0),.17)
      if(name==='plant')ramp(track.pitch,.86+.024*o.units+.15*o.power/o.capacity,.17)
      if(name==='extractor')ramp(track.pitch,.89+.11*o.area/1800+.002*o.heat,.2)
    }
  }
  async function load(){
    const bank=await ctx.decodeAudioData(bytes.slice().buffer)
    if(retired)return
    for(const [id,cue] of Object.entries(cues))tracks.set(id,play(seamless(ctx,bank,cue),true,0))
    const clips=effects(ctx)
    key=clips.key;warning=clips.warning
    for(const [id,clip] of Object.entries(clips))if(clip!==key&&clip!==warning)tracks.set(id,play(clip,true,0))
    update(true)
  }
  function dispose(){
    if(retired)return
    retired=true;clearTimeout(timer);tracks.clear()
    ctx?.close().catch(()=>{})
  }
  function unavailable(){
    if(retired)return
    state.sound=state.soundAvailable=false
    dispose()
  }
  function wake(){
    if(!state.sound||retired||doc.hidden||!Audio)return
    clearTimeout(timer)
    try{
      if(!ctx){
        ctx=new Audio({latencyHint:'interactive'})
        master=ctx.createGain()
        master.gain.value=0
        master.connect(ctx.destination)
        load().catch(unavailable)
      }
      if(ctx.state!=='running')ctx.resume().catch(()=>{})
      update(true)
    }catch{unavailable()}
  }
  function hush(){
    update(true)
    clearTimeout(timer)
    timer=setTimeout(()=>{if(ctx&&!retired&&(!state.sound||doc.hidden))ctx.suspend().catch(()=>{})},340)
  }
  function change(id,value){
    if(!state.soundAvailable)return
    if(id==='sound'){
      state.sound=!!value
      if(!state.volume)state.volume=.54
    }else{
      if(!Number.isFinite(value))return
      state.volume=Math.max(0,Math.min(1,value))
      state.sound=state.volume>0
    }
    try{win.localStorage.setItem(soundKey,JSON.stringify({enabled:state.sound,volume:state.volume}))}catch{}
    if(state.sound)wake()
    else hush()
  }
  const unlock=e=>{
    if(e.target?.closest?.('.iv-sound')||e.repeat||e.ctrlKey||e.metaKey||e.altKey)return
    if(!ctx||ctx.state!=='running')wake()
  }
  on(doc,'keydown',unlock)
  on(doc,'pointerup',unlock)
  on(doc,'visibilitychange',()=>{if(ctx)doc.hidden?hush():wake()})
  return {update,change,dispose}
}
