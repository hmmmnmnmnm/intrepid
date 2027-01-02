import {seamless} from '../sound/index.js'
import cues from '../sound/cues.json' with {type:'json'}
import {soundMix,soundScape,newScape,hear,intercomGain} from './acoustics.js'
import {HZ,clips,clipLength,createFoley,sequence,synthesise} from './foley.js'
import spec from './ship.json' with {type:'json'}

const soundKey='vigilant.sound.v1'

// Small mono effects alongside the recorded stereo room tones. Synthesise
// once when audio unlocks. No worklets or per-device audio graphs.
function effects(ctx){
  const hz=16000,n=2*hz,fold=1600
  const samples=length=>ctx.createBuffer(1,length,hz)
  const clips={water:samples(n),servo:samples(n),motor:samples(n),pump:samples(n),suit:samples(n),key:samples(1280),warning:samples(8800),strike:samples(16000)}
  const [water,servo,motor,pump,suit,key,warning,strike]=Object.values(clips).map(b=>b.getChannelData(0))
  const rand=sequence(4099),noise=Float32Array.from({length:n+fold},rand)
  // Carry each filter past the end and fold the overlap back under the
  // start. The two-second loops then repeat without a step at the join.
  function band(k){
    const out=new Float32Array(n+fold)
    let y=0
    for(let i=0;i<out.length;i++)out[i]=y+=k*(noise[i]-y)
    for(let i=0;i<fold;i++){
      const t=Math.PI*i/(2*fold)
      out[i]=out[i]*Math.sin(t)+out[n+i]*Math.cos(t)
    }
    return out
  }
  const low=band(.06),mid=band(.23),high=band(.66)
  for(let i=0;i<n;i++){
    const t=i/hz,a=t*Math.PI*2
    const air=mid[i]-low[i],hum=Math.sin(60*a)
    water[i]=.26*(high[i]-low[i])*(.91+.09*Math.sin(a*6.5))
    // Motor, gear mesh and the slower turn of the output shaft.
    servo[i]=.41*air+.053*Math.sin(192*a+.61*Math.sin(a*9))+.014*Math.sin(1152*a+.9*Math.sin(a*9))*(1+.4*Math.sin(a*9))
    motor[i]=.095*Math.sin(120*a)+.052*hum+.21*air+.011*Math.sin(980*a)
    pump[i]=.053*Math.sin(88*a)+.48*low[i]
    suit[i]=.45*mid[i]*(.91+.09*Math.sin(a*.5))
    if(i<strike.length){
      const crack=.49*high[i]*Math.exp(-35*t)
      const ring=.34*Math.sin(a*(95-44*t))+.14*Math.sin(a*156)
      strike[i]=crack+(ring+.70*low[i])*Math.exp(-5*t)
    }
    if(i<warning.length){
      // Two short general-circuit pulses. No loop and no stale replay on unmute.
      const pulse=t%.28
      if(pulse<.19)warning[i]=.44*Math.sin(810*a)*Math.min(1,pulse*90,(.19-pulse)*40)
    }
    if(i<key.length)key[i]=(.44*noise[i]+.2*Math.sin(a*932))*Math.exp(-t*88)*Math.min(1,t*700)
  }
  // Air drawn under the stream closes as small bubbles. Wrap the tails.
  for(let j=0;j<84;j++){
    const start=Math.floor((.5+.5*rand())*(n-1)),rate=Math.PI*2*(820+430*rand())/hz,decay=150+70*rand(),gain=.026+.014*rand()
    for(let i=0;i<5*decay;i++)water[(start+i)%n]+=gain*Math.exp(-i/decay)*Math.sin(rate*i*(1+i*.00016))
  }
  return clips
}

// Converters, torches and coolant reach a cabin through the frames. The
// other tones cross its air. Each group shares one filter.
const structural=new Set(['thrust','plant','extractor','pump','collar'])
const placed=new Set(['plant','motor'])
// Loops started on first need. A quiet watch never opens these sources.
const occasional=['breath','collar','cutting','gust']
// Rotary encoders click. Capacitive pads barely sound. Guarded keys are heavy.
const dials=new Set(['pilot.left.TRIM','pilot.right.GAIN','navigation.left.SCALE','navigation.right.TIME','captain.left.RANGE',
  'captain.tactical.TACTICAL','systems.left.POWER','systems.right.FLOW','sensor.left.SCALE','sensor.right.FILTER',
  'operations.left.RANGE','operations.right.TRACK'])
function feel(id){
  if(dials.has(id))return [.82,1.3]
  if(id.includes('.strip.'))return [.6,1.62]
  if(/RELEASE|ENGINE|THROTTLE|TRIGGER/.test(id))return [1.2,.68]
  return [1,.89]
}

export function vigilantSound(state,bytes,doc,on){
  const win=doc.defaultView,Audio=win.AudioContext||win.webkitAudioContext
  let saved
  try{saved=JSON.parse(win.localStorage.getItem(soundKey))}catch{}
  state.soundAvailable=!!Audio
  state.sound=!!Audio&&saved?.enabled!==false
  state.volume=Number.isFinite(saved?.volume)?Math.max(0,Math.min(1,saved.volume)):.54

  let ctx,master,key,warning,strike,impact,alarm=state.watch?.alarm,retired=false,next=0,timer
  let serial=state.os?.bridge?.serial||0
  const tracks=new Map(),transients=new Set()
  let muted=false
  function remember(src){
    transients.add(src)
    src.onended=()=>transients.delete(src)
  }
  const audible=()=>state.sound&&!doc.hidden&&!state.loading&&!state.error
  function ramp(param,to,time){
    if(Math.abs((param.goal??-1)-to)<.001&&(to!==0||param.goal===0))return
    param.goal=to
    param.setTargetAtTime(to,ctx.currentTime,time)
  }
  // Filters move in octaves. Ignore changes too small to hear.
  function glide(param,to,time){
    if(param.goal&&Math.abs(to/param.goal-1)<.03)return
    param.goal=to
    param.setTargetAtTime(to,ctx.currentTime,time)
  }

  // One shared mix: two filtered groups on a common bed, a short room and
  // ten reusable strips for passing sounds. Older browsers keep whatever
  // they support.
  let mix,bed,hull,air,wet,strips=[]
  const samples=new Map(),scape=newScape(),spot={gain:0,pan:0,cut:0,delay:0}
  function lowpass(hz){
    if(!ctx.createBiquadFilter)return null
    const filter=ctx.createBiquadFilter()
    filter.type='lowpass';filter.frequency.value=hz;filter.Q.value=.4
    return filter
  }
  function graph(){
    mix=ctx.createGain();bed=ctx.createGain()
    mix.connect(master);bed.connect(mix)
    hull=lowpass(900);air=lowpass(12000)
    hull?.connect(bed);air?.connect(bed)
    if(ctx.createConvolver&&ctx.sampleRate){
      // Plated compartments return a few early slaps and then half a second
      // of dense reflection, darker with each bounce.
      const rate=ctx.sampleRate,n=Math.floor(.52*rate),echo=ctx.createBuffer(2,n,rate),space=ctx.createConvolver()
      for(const side of [0,1]){
        const data=echo.getChannelData(side),rand=sequence(611+side)
        let y=0
        for(let i=0;i<n;i++){
          const t=i/n
          y+=(.72-.58*t)*(rand()-y)
          data[i]=y*Math.exp(-6.2*t)*Math.min(1,i/(.004*rate))*.5
        }
        for(const [ms,gain] of [[7+side,.9],[13.4-side,-.7],[21+2*side,.55],[34-3*side,-.4]])data[Math.floor(ms*rate/1000)]+=gain
      }
      space.buffer=echo
      wet=ctx.createGain();wet.gain.value=0
      wet.connect(space);space.connect(mix)
    }
    for(let i=0;i<10;i++){
      const level=ctx.createGain(),filter=lowpass(11500),pan=ctx.createStereoPanner?ctx.createStereoPanner():null
      let end=level
      for(const node of [filter,pan])if(node){end.connect(node);end=node}
      end.connect(mix)
      if(wet)end.connect(wet)
      strips.push({level,filter,pan,until:0,source:null})
    }
  }
  function play(clip,loop,gain,pitch=1,out=mix||master,sided=false){
    const src=ctx.createBufferSource(),level=ctx.createGain()
    src.buffer=clip;src.loop=loop;src.playbackRate.value=pitch
    level.gain.value=gain
    const pan=sided&&ctx.createStereoPanner?ctx.createStereoPanner():null
    src.connect(level)
    if(pan){level.connect(pan);pan.connect(out)}else level.connect(out)
    if(!loop)remember(src)
    src.start()
    return {gain:level.gain,pitch:src.playbackRate,pan:pan?.pan}
  }
  function track(name,clip){
    // The blower and the wearer's breath bypass the ship and her rooms.
    const out=name==='suit'||name==='breath'?mix:(structural.has(name)?hull:air)||bed
    tracks.set(name,play(clip,true,0,1,out,placed.has(name)))
  }
  function sample(name){
    let buffer=samples.get(name)
    if(!buffer){
      buffer=ctx.createBuffer(1,clipLength(name),HZ)
      synthesise(name,buffer.getChannelData(0))
      samples.set(name,buffer)
    }
    return buffer
  }
  // A passing sound borrows a strip. When all ten are busy it takes the one
  // that is closest to finishing.
  function shot(name,gain,x,y,z,path,pitch,delay){
    hear(state,x,y,z,path,spot)
    const level=gain*spot.gain
    if(!(level>.006))return
    const clip=sample(name),now=ctx.currentTime
    let strip=strips[0]
    for(const s of strips)if(s.until<strip.until)strip=s
    if(strip.until>now){strip.source?.stop?.();strip.source?.disconnect?.()}
    const at=now+spot.delay+delay,src=ctx.createBufferSource()
    strip.level.gain.value=Math.min(1,level)
    if(strip.filter)strip.filter.frequency.value=spot.cut
    if(strip.pan)strip.pan.pan.value=spot.pan
    src.buffer=clip;src.playbackRate.value=pitch
    src.connect(strip.level)
    remember(src)
    src.start(at)
    strip.source=src
    strip.until=at+clipLength(name)/HZ/pitch
  }
  // The working detail is an extra layer. If a partial state trips it, drop
  // that layer and keep the watch, the room tones and the warning.
  let foley=createFoley(shot),clock=0,spare=0
  function work(live){
    const now=performance.now(),dt=Math.min(.25,Math.max(0,(now-clock)/1000))
    clock=now
    if(!foley)return
    try{foley.update(state,dt,live)}
    catch(error){foley=null;console.warn('Foley stopped',error)}
  }

  function update(force=false){
    if(retired)return
    const b=state.os?.bridge
    if(b&&!audible())serial=b.serial
    if(!audible()){alarm=state.watch?.alarm;impact=state.track?.impact}
    if(!force)work(audible()&&strips.length>0&&ctx.state!=='suspended')
    if(!master)return
    if(strike&&state.track?.impact&&impact!==state.track.impact){
      impact=state.track.impact
      play(strike,false,.76,state.track.lost?.78:1.14)
    }
    if(warning&&state.watch&&alarm!==state.watch.alarm){
      alarm=state.watch.alarm
      play(warning,false,.62)
      // Hold the machinery back while the circuit speaks. The warning keeps
      // one level and the centre position in every room and on the suit radio.
      bed.gain.setTargetAtTime(.5,ctx.currentTime,.03)
      bed.gain.setTargetAtTime(state.track?.lost?0:1,ctx.currentTime+.66,.22)
    }
    if(b&&key&&serial!==b.serial){
      serial=b.serial
      const radio=b.last.startsWith('captain.voice.')||b.last==='captain.right.COMMS'
      const sidetone=radio?intercomGain(b,'captain.right.COMMS'):0
      const [weight,pitch]=radio?[1,1.48]:feel(b.last)
      play(key,false,.37*weight+.17*sidetone,pitch)
    }
    if(!force&&ctx.currentTime<next)return
    next=ctx.currentTime+.0625
    ramp(master.gain,audible()?state.volume**1.35:0,.045)
    if(!audible()){
      for(const track of tracks.values())ramp(track.gain,0,.035)
      return
    }
    if(!tracks.size)return
    // Prepare one clip per pass until the set is ready. An early cue still
    // gets its sound at once.
    if(spare<clips.length)sample(clips[spare++])
    const {room,levels}=soundMix(state)
    state.soundRoom=room
    const o=state.os,fire=Math.sqrt(o.drive.thrust/spec.refit.continuousMN)
    soundScape(state,room,scape)
    if(levels.thrust)levels.thrust*=scape.thrust
    if(levels.plant)levels.plant*=scape.plant
    if(scape.motor)levels.motor=Math.min(1,(levels.motor||0)+scape.motor)
    for(const name of occasional){
      if(!(scape[name]>0))continue
      levels[name]=scape[name]
      if(!tracks.has(name))track(name,sample(name))
    }
    if(hull)glide(hull.frequency,scape.hullCut,.16)
    if(air)glide(air.frequency,scape.airCut,.12)
    if(wet)ramp(wet.gain,scape.wet,.2)
    for(const [name,track] of tracks){
      ramp(track.gain,levels[name]||0,name==='thrust'?.145:name==='servo'?.038:.105)
      if(name==='thrust')ramp(track.pitch,state.environment==='warp'?1.16:.77+.34*fire+.085*(state.turnLoad||0),.17)
      if(name==='plant'){
        ramp(track.pitch,.86+.024*o.units+.15*o.power/o.capacity,.17)
        if(track.pan)ramp(track.pan,scape.plantPan,.2)
      }
      if(name==='motor'&&track.pan)ramp(track.pan,scape.motorPan,.2)
      if(name==='extractor')ramp(track.pitch,.89+.11*o.area/1800+.002*o.heat,.2)
      // Breathing follows the work of the last few seconds.
      if(name==='breath')ramp(track.pitch,.92+.34*(foley?.effort||0),.8)
    }
  }
  async function load(){
    const bank=await ctx.decodeAudioData(bytes.slice().buffer)
    if(retired)return
    graph()
    for(const [id,cue] of Object.entries(cues))track(id,seamless(ctx,bank,cue))
    const clips=effects(ctx)
    key=clips.key;warning=clips.warning;strike=clips.strike
    for(const [id,clip] of Object.entries(clips))if(clip!==key&&clip!==warning&&clip!==strike)track(id,clip)
    update(true)
  }
  function dispose(){
    if(retired)return
    retired=true;clearTimeout(timer);tracks.clear();transients.clear();samples.clear();strips=[]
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
      // A hidden tab may never have run a frame between mute and resume.
      // Consume changed orders and queued crew cues without playing them.
      if(muted){
        muted=false
        serial=state.os?.bridge?.serial||0
        alarm=state.watch?.alarm
        work(false)
      }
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
    muted=true
    update(true)
    // Suspended contexts freeze their audio clock. Cancel delayed buckles,
    // warnings and other one-shots before they can resume on the next watch.
    for(const src of transients)src.stop()
    transients.clear()
    for(const strip of strips){strip.source=null;strip.until=0}
    if(bed){
      bed.gain.cancelScheduledValues?.(ctx.currentTime)
      bed.gain.value=1
    }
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
