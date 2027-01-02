import {spans as beds,load as bedLoads,floor} from './plant.js'
import {treating} from './water.js'
import {rollerReading} from './crew.js'
import {reliefRows} from './relief.js'
import {watchReading,relief} from './command-watch.js'
// A screen samples physical state at its own displayed precision. Only the
// static plate exporter runs without the operating system and uses the study.
import {bridgeState, stations as formation, loads, banks, pickets} from './orders.js'
import {bridgeField,plotScale,chartPlan,throttle,driveMode as governorMode} from './bridge.js'
import {project} from './endurance.js'
import {serviceReport} from './service-state.js'
import {places} from './locations.js'
import {inAtmosphere} from '../environments.js'
import {speedText,altitudeText} from './trajectory.js'
import {draft,ink,detents,attitude,headingTape} from './dial-art.js'
import {aperture,balloon,bay,beams,bowLeft,bowUp,breakLines,breaker,cartridge,converter,deckplan,door,doorDetail,
  feedPair,folded,forward,globe,graphicScale,hull,ladder,magazine,middle,mounts,pump,radiator,rails,services,
  silhouette,stationScale,trackers} from './synoptics.js'
import {CanvasTexture, SRGBColorSpace} from 'three'
import spec from './ship.json' with {type:'json'}
export {coverGlass} from './glass.js'

const {white,ivory,soft,legend,live,warn,plan,dim,hair,line,edge}=ink
const pi=Math.PI, tau=2*pi
const two=i=>String(i).padStart(2,'0')
const grouped=v=>Number(v).toLocaleString('en-US')
const degrees=a=>String((Math.round(a)+360)%360).padStart(3,'0')+'°'
const leaf=v=>v===0?'SEALED':v===100?'OPEN':v+'%'
const picket=p=>p===100?'OUT':p?p+'%':'ABOARD'
const stations={
  pilot:['01','HELM','ATTITUDE','INERTIAL'],
  navigation:['02','NAVIGATION','TRANSITION PLAN','REVIEW'],
  captain:['03','COMMAND','COMMON PLOT','SOLO'],
  systems:['04','ENGINEERING','COMMON BUS','WATCH'],
  sensor:['05','SENSORS','TRACKING WINDOWS','PASSIVE'],
  operations:['06','DEFENCE','BATTERY & COVERS','SAFE'],
  'RELIEF HELM':['07','HELM / COMMS','INERTIAL','LOCAL'],
  'BRIDGE DC':['DC','DAMAGE CONTROL','PRESSURE BOUNDARIES','D1'],
  'COMMAND NET':['R2','COMMAND NET','VOICE & RELAY','D1'],
  MEDICAL:['01','SCAN BED','TWIN ARRAY','STANDBY'],
  'D3 PLAN':['03','UPPER DECK','DIRECTORY','FORWARD'],
  'D2 PLAN':['02','SERVICE DECK','DIRECTORY','FORWARD'],
  'REHEAT A':['A','GALLEY','REHEAT','IDLE'],
  'REHEAT B':['B','GALLEY','REHEAT','IDLE'],
  OPTICAL:['O1','OPTICAL BUS','CROSSPOINTS','RECEIVE'],
  DEPOSITION:['M1','DEPOSITION','IMPELLER','TOOL PATH'],
  SPINDLE:['M2','FINISH PASS','D8 PINS','PROFILE'],
  'DC ROUTING':['D8','ISOLATION','SERVICE MAP','HULL'],
  SIGNALS:['R1','SIGNALS','RELAY','PICKETS'],
  'DC DISPATCH':['D8','HULL INTEGRITY','D1','MONITOR'],
  'LOOP P':['P','DAMAGE CONTROL','PORT LOOP','D1'],
  FP:['FP','CONVERTER','FWD PORT'], AP:['AP','CONVERTER','AFT PORT'],
  FS:['FS','CONVERTER','FWD STARBOARD'], AS:['AS','CONVERTER','AFT STARBOARD'],
  HP:['HP','THERMAL LOOP','PORT'], HS:['HS','THERMAL LOOP','STARBOARD'],
  WATCH:['03','MESS','RELIEF ORDER','SHIP TIME'],
  LIBRARY:['03','LISTENING DESK','ARCHIVE','LOCAL'],
  LOAD:['03','ERGOMETER','INTERVALS','PROGRAM'],
  '01 CHASSIS':['01','CHASSIS','FRAME JIG','D8 PLAN'],
  ROLLER:['04','TRACK TEST','DYNAMOMETER','D8'],
  '02 DRIVE':['02','DRIVE','ROLLER TEST','D8 PLAN'],
  '03 LINK':['03','LINK','CONTROL CASSETTE','D8 PLAN'],
}

export function bridgeFeedsActive(state,room){
  if(state.mode==='cutaway')return state.id==='watchPlan'
  if(state.mode!=='walk'||state.chase||state.zone!=='deck')return false
  if(room==='01-C09'||(state.seat&&!state.seat.id.startsWith('battle')))return true
  return room==='01-C03'&&state.pose.watchS>0||room==='01-P13'&&state.pose.watchP>0
}

// Each island in a merged screen mesh already has a full UV rectangle.
// Undo meshopt's packing without projecting the wall onto the console.
export function plateUV(geometry,id){
  const uv=geometry.getAttribute('uv'),pos=geometry.getAttribute('position')
  const out=new Float32Array(uv.count*2)
  let top=0,bottom=0
  for(let i=0;i<uv.count;i++){
    if(pos.getY(i)>pos.getY(top))top=i
    if(pos.getY(i)<pos.getY(bottom))bottom=i
  }
  // assemble.py writes top-down glTF coordinates for canvas plates.
  // A render target samples bottom-up. Check the actual stern corners.
  const invert=id==='aft'&&uv.getY(top)<uv.getY(bottom)
  for(let j=0;j<2;j++){
    let lo=Infinity,hi=-Infinity
    for(let i=0;i<uv.count;i++){
      const value=uv.getComponent(i,j)
      lo=Math.min(lo,value);hi=Math.max(hi,value)
    }
    if(!(hi>lo))return null
    for(let i=0;i<uv.count;i++){
      const t=(uv.getComponent(i,j)-lo)/(hi-lo)
      out[2*i+j]=j===1&&invert?1-t:t
    }
  }
  if(id!=='aft')squareRepeaters(geometry.index,pos,out)
  return out
}

// A curved desk pane and its flat wall repeater share one picture, though the
// wall is 2.89 to 1 and the desk 3.27. Measure both from the fitted glass and
// letterbox the repeater. The clamped border of every plate is its black mask,
// so the extra height reads as unlit glass and a square stays square on both.
function squareRepeaters(index,pos,uv){
  if(!index)return
  const parent=Array.from({length:pos.count},(_,i)=>i),welds=new Map()
  const root=i=>{
    while(parent[i]!==i)i=parent[i]=parent[parent[i]]
    return i
  }
  const join=(a,b)=>{parent[root(a)]=root(b)}
  for(let i=0;i<pos.count;i++){
    const at=[pos.getX(i),pos.getY(i),pos.getZ(i)].map(v=>Math.round(v*5000)).join()
    if(welds.has(at))join(i,welds.get(at))
    else welds.set(at,i)
  }
  for(let i=0;i+2<index.count;i+=3){
    join(index.getX(i),index.getX(i+1))
    join(index.getX(i),index.getX(i+2))
  }
  const panes=new Map()
  for(let i=0;i<pos.count;i++){
    const k=root(i)
    if(!panes.has(k))panes.set(k,[])
    panes.get(k).push(i)
  }
  if(panes.size<2)return
  const corner=(list,u,v)=>{
    let best=list[0],near=Infinity
    for(const i of list){
      const d=Math.hypot(uv[2*i]-u,uv[2*i+1]-v)
      if(d<near){near=d;best=i}
    }
    return best
  }
  const span=(a,b)=>Math.hypot(pos.getX(a)-pos.getX(b),pos.getY(a)-pos.getY(b),pos.getZ(a)-pos.getZ(b))
  const aspect=list=>{
    const o=corner(list,0,0)
    return span(o,corner(list,1,0))/span(o,corner(list,0,1))
  }
  // The many-sided strip is the desk. Everything else repeats its picture.
  const [desk,...repeaters]=[...panes.values()].sort((a,b)=>b.length-a.length)
  const target=aspect(desk)
  for(const list of repeaters){
    const k=target/aspect(list)
    if(!Number.isFinite(k)||k<=0||Math.abs(k-1)<.02)continue
    const axis=k>1?1:0,scale=k>1?k:1/k
    for(const i of list)uv[2*i+axis]=.5+(uv[2*i+axis]-.5)*scale
  }
}

// Refresh live stations when the measured state changes. Keep quantized
// travel distinct from the end stops, including the last fraction of a stroke.
function travel(progress=0){
  return progress===0?0:progress===1?100:Math.max(1,Math.min(99,Math.round(progress*100)))
}
const plantIds=['FP','FS','AP','AS']
const online=(fittings,os)=>fittings.reduce((n,t)=>n+Number(!os.isolated[t.station]),0)
const cycles=new Set(['MEDICAL','DEPOSITION','SPINDLE','ROLLER','LOAD','LIBRARY','REHEAT A','REHEAT B'])
function driveMode(drive){
  return !drive.run?'SHUT DOWN':drive.thrust>0?'THRUST':'IDLE'
}
function lockState(eva){
  return {pressure:Math.round(eva.pressure),phase:eva.phase.toUpperCase()}
}
export function reading(key,{order={},pose={},instruments={},environment='earth',os,eva}={}){
  const {station='solo',load='watch',heat=0}=order
  const {heading=0,pitch=0,bank=0}=instruments
  const position=id=>travel(pose[id])
  if(os){
    if(os.crew){
      const {d8:d,work}=os.crew
      if(key==='01 CHASSIS')return {frame:d.stock.frame,chassis:d.chassis}
      if(key==='02 DRIVE')return {pins:d.stock.pins,track:d.stock.track,drive:d.drive,tensioned:d.tensioned}
      if(key==='03 LINK')return {kits:d.stock.kit,link:d.link,serial:d.serial,charge:Math.floor(d.charge)}
      if(key==='ROLLER')return {...rollerReading(os),seconds:Math.ceil(os.jobs.ROLLER),reverse:Math.floor(d.reverse),serial:d.serial}
      if(Object.hasOwn(work,key)){
        const w=work[key]
        return {seconds:Math.ceil(os.jobs[key]||w.held),paused:!!w.held,done:w.done,stock:w.stock}
      }
    }
    if(cycles.has(key)){
      const oven=key.startsWith('REHEAT '),unit=key.at(-1)
      return {seconds:Math.ceil(oven?os.microwave[unit]:os.jobs[key]),paused:!!os.paused?.[oven?'oven'+unit:key]}
    }
    if(key.startsWith('FEED ')){
      const pair='B'+key.at(-1)
      return {tonnes:Math.round(os.propellant*10)/10,port:os.feeds[pair+'P'],stbd:os.feeds[pair+'S'],
        stock:beds.map((_,i)=>['P','S'].map(side=>os.stock['B'+(i+1)+side]))}
    }
    if(key==='WATCH')return {minute:Math.floor(os.time/60)%1440,crew:order.crew||10,served:os.crew?.meal.served}
    if(['pilot','battleHelm','RELIEF HELM','reliefFlight'].includes(key)){
      const flight={heading,pitch,bank,environment,
        water:os.water.toFixed(1),grey:os.waste.toFixed(1),treating:treating(os),
        drive:driveMode(os.drive),thrust:os.drive.thrust.toFixed(1),left:os.propellant.toFixed(1)}
      if(key==='pilot')return flight
      return {...flight,heat:Math.round(os.heat),power:Math.round(os.power),capacity:os.capacity,spare:Math.round(os.capacity-os.power),surplus:Math.round(os.surplus)}
    }
    if(key==='systems'||plantIds.includes(key)){
      const units=plantIds.map(id=>os.plants[id])
      const bus={units,power:Math.round(os.power),capacity:os.capacity}
      if(key!=='systems')return {...bus,rod:os.cartridges[key].toFixed(3)}
      return {...bus,drive:driveMode(os.drive),torch:Math.round(os.drive.power),defence:Math.round(os.defence),
        heat:Math.round(os.heat),surplus:Math.round(os.surplus)}
    }
    if(key==='HP'||key==='HS')return {loop:os.loops[key[1]],heat:Math.round(os.heat),surplus:Math.round(os.surplus)}
  }
  switch(key){
    case 'pilot':case 'battleHelm':case 'RELIEF HELM':return {heading,pitch,bank,environment}
    case 'reliefFlight':{
      // The route budget and power study are independent of the flight axes.
      // Shift thrust is zero on the solo patrol, which has no formation shift.
      const {power,left,shiftMN,spare}=project(order)
      return {heading,pitch,bank,environment,heat,power,spare,left:left.toFixed(1),thrust:shiftMN.toFixed(1)}
    }
    case 'BRIDGE DC':return {seals:['watchP','watchS','passageP','plantP','alcoveP','splitFore','splitAft'].map(position),
      ...(eva&&lockState(eva)),...(os&&{air:os.air})}
    case 'COMMAND NET':return {station,pickets:pickets.map(position),seal:position('alcoveP'),officer:order.officer||'Tan'}
    case 'navigation':return {environment,heading,pickets:pickets.map(position),
      ...(os&&{drive:driveMode(os.drive),power:Math.round(os.power),deltaV:Math.round(os.drive.deltaV)})}
    case 'battleNav':return {environment,heading,pickets:pickets.map(position),station,seal:position('alcoveP')}
    case 'battleDefence':{
      const {contact,shield,trained,blocked}=bridgeState(order,pose,os)
      const service=serviceReport(os,order)
      return {...(service&&{service}),contact,shield,station,battery:position('battery'),pickets:pickets.map(position),
        ...(os&&{beams:online(beams,os),rails:online(rails,os),trained,blocked}),
        seal:position('alcoveP'),sled:position('sled'),spent:!!order.spent}
    }
    case 'captain':case 'operations':{
      const common={...bridgeState(order,pose,os),station,crew:order.crew||10,pickets:pickets.map(position),
        covers:Object.keys(banks).map(position),battery:position('battery'),
        seals:['watchP','watchS'].map(position),used:order.used||0,spent:!!order.spent}
      if(key==='operations'){
        const service=serviceReport(os,order)
        if(service)common.service=service
      }
      if(os)return key==='operations'?common:{...common,drive:driveMode(os.drive),thrust:os.drive.thrust.toFixed(1),
        heat:Math.round(os.heat),left:os.propellant.toFixed(1),rods:os.rods.toFixed(3),air:os.air,
        ...(eva&&{phase:eva.phase.toUpperCase()})}
      const r=project(order)
      return {...common,heat,food:r.food,pass:r.pass,left:r.left.toFixed(1),rods:r.diamond.toFixed(3),
        rodFloor:(r.usable*.2).toFixed(3)}
    }
    case 'OPTICAL':case 'SIGNALS':return {station,pickets:pickets.map(position)}
    case 'FP':case 'FS':case 'AP':case 'AS':case 'HP':case 'HS':
    case 'systems':return {load,heat,...(order.outage?{outage:true}:{})}
    case 'DC ROUTING':case 'DC DISPATCH':return {seals:['splitFore','splitAft'].map(position),
      ...(os&&{air:os.air,recovery:treating(os),offline:os.offline}),...(eva&&lockState(eva)),
      ...(os?.crew&&{d8:os.crew.d8.location,serial:os.crew.d8.serial,fleet:os.crew.d8.fleet})}
    case 'LOOP P':return {seals:['splitFore','splitAft','northP','southP','alcoveP'].map(position)}
    case 'sensor':return {pickets:pickets.map(position),station,contact:bridgeState(order,pose,os).contact,
      ...(os&&{sensors:os.sensors,windows:trackers.map(t=>!os.isolated[t.station])})}

    default:return null
  }
}

// Where the ship is, what carries her and what she is doing are three claims
// with different sources. The place is the viewer's scenario. Support reads a
// measured fitting, or says that the scenario supplies it. The operation word
// follows delivered output.
const titles=new Map(places.map(({id,title})=>[id,title]))
export function situation({environment='earth',pose={},landing,os,track}={}){
  const place=titles.get(environment)||environment
  const at=id=>travel(pose[id]),drive=os?.drive
  const leaf=v=>v===0?'sealed':v===100?'open':v+'%'
  if(environment==='berth'){
    const gear=at('gear'),down=gear===100&&!landing
    return {place,mode:down?'Landed':'Touchdown',support:down?'On landing gear':'Gear '+gear+'%'}
  }
  if(environment==='dock'){
    // Only a fully mated collar holds her. Until then no contact is claimed.
    const collar=at('station')
    return {place,mode:collar===100?'Docked':collar?'Capture':'Approach',
      support:'Collar '+(collar===100?'mated':collar?collar+'%':'unmated')+' · lock '+leaf(at('dock'))}
  }
  if(environment==='warp')return {place,mode:'Warp transit',support:'Thrust inhibited'}
  const mode=drive&&!drive.run?'Engines off':drive?.thrust>0?'Burn':os?.processor?'Collecting':'Coast'
  if(track?.free&&!inAtmosphere({environment})){
    const measured=(track.body?altitudeText(track.altitude)+' · ':'')+speedText(track.speed)
    return {place,mode:track.lost?'Hull lost':mode,support:measured,trial:track.slow}
  }
  if(!inAtmosphere({environment}))return {place,mode,support:'Free flight'}
  const scoops=at('scoops')
  return {place,mode,support:os?.processor?'Processed '+grouped(Math.floor(os.processed))+' kg':
    'Scenario lift · scoops '+(scoops===0?'shut':leaf(scoops))}
}
const governor=d=>({run:d.run,set:d.setting||0,g:(d.g||0).toFixed(2),limit:!!d.run&&governorMode(d)==='LIMIT'})

// Lay out each plate on its true face, 500 units high. The fitted desk glass
// spans 883 x 270 mm. The registered textures keep their native sizes, so the
// pen scales each axis separately and a circle stays round on the glass.
const H=500
function glassWidth(key,local,bridge,feed){
  if(bridge)return local?1350:1634
  if(key==='RELIEF HELM')return 1110
  if(key==='SIGNALS'||key==='DC DISPATCH')return 929
  if(/^[FAH][PS]$/.test(key))return 1056
  return feed||['WATCH','LIBRARY','LOAD'].includes(key)?1068:1000
}
// Every plate opens at its registered size, which the native master checks. In
// the live ship the 540 mm feed panes are read at arm's length, so they take a
// finer picture there. A phone holds the registered size until asked for more.
const coarse=()=>typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches

// Keep the texture identity (including fitted UV orientation) on the glass.
// Three calls onBeforeRender after visibility and frustum checks but before
// binding the map, including on the first frame of a new camera or deck cut.
// A quick return keeps the warm picture. After 30 s off screen drop both
// the GPU allocation and the canvas and painter that held its last sample.
export function watchPanels(state){
  const panels=[]
  let now=0,view,trimAt=30
  return {
    bind(mesh,id,system){
      const texture=new CanvasTexture()
      texture.colorSpace=SRGBColorSpace
      const panel={texture,seen:0}
      panels.push(panel)
      let time,version,lastView
      mesh.onBeforeRender=()=>{
        panel.seen=now
        const os=state.os
        if(!texture.image)instrument(id,system,state,texture)
        else if(time!==os.time||version!==os.version||view!==lastView)texture.updateWatch?.(state)
        time=os.time;version=os.version;lastView=view
      }
      return texture
    },
    frame(clock,sig){
      now=clock;view=sig
      if(now<trimAt)return
      trimAt=now+1
      for(const {texture,seen} of panels)if(texture.image&&now-seen>=30){
        texture.dispose()
        texture.image.width=1
        texture.image=null
        delete texture.updateWatch
      }
    }
  }
}

export function instrument(id,system,state,texture){
  const key=id.trim().replace(/\s+/g,' ')
  const local=system==='relief'||key==='RELIEF HELM'
  const source=key==='RELIEF HELM'?'reliefFlight':
    local&&key==='operations'?'battleDefence':local&&key==='navigation'?'battleNav':key
  const feed=/^FEED ([1-7])$/.exec(key)
  const bridge=Object.hasOwn(stations,key)&&key===key.toLowerCase()
  const desk=bridge&&!local,flight=bridge||key==='RELIEF HELM'
  const sited=flight&&key!=='sensor'&&key!=='operations'
  const W=glassWidth(key,local,bridge,feed)
  const [wide,high]=desk?[2160,800]:[bridge?1350:1110,500]
  const [usual,best]=feed&&!coarse()?[1.5,2]:[1,1.5]
  const canvas=document.createElement('canvas')
  const ctx=canvas.getContext('2d')
  const pen=draft(ctx),draw=artist(pen,key,feed,local,W)
  let detail
  function expose(n){
    detail=n
    canvas.width=wide*n;canvas.height=high*n
  }
  function paint(data){
    const sx=wide*detail/W,sy=high*detail/H
    ctx.setTransform(sx,0,0,sy,0,0)
    pen.scale(sx,sy)
    draw(data)
  }
  // Live state that only a diagram needs. reading() keeps its published shape.
  function extend(data,os){
    if(feed){
      const own=+feed[1]-1
      data.flow=os.drive?.flow||0
      data.open=beds.map((_,i)=>['P','S'].map(side=>!!os.feeds['B'+(i+1)+side]))
      // Open beds with stock share the delivered flow equally. See plant.js.
      data.rate=data.open[own].map((open,j)=>open&&data.stock[own][j]>0&&os.beds?data.flow/os.beds:0)
    }
    if(plantIds.includes(key)&&os.capacity>0)data.busLoad=100*os.power/os.capacity
    if(key==='operations')data.mounts=mounts.map(t=>!os.isolated?.[t.station])
    if(key==='DC ROUTING')data.tagged=services.flatMap((a,i)=>os.isolated?.[a.id]?[i]:[])
    if((key==='HP'||key==='HS')&&os.loops){data.area=os.area;data.opposite=os.loops[key==='HP'?'S':'P']}
  }
  function sample(s){
    const data=reading(source,s)
    if(data&&sited)data.situation=situation(s)
    if(data&&s?.track?.impact&&(key==='DC DISPATCH'||key==='BRIDGE DC'))
      data.strike='HULL '+s.track.hull+'%   ·   '+s.track.impact.zone.toUpperCase()
    if(data&&s?.os)extend(data,s.os)
    if(data&&s?.os?.bridge){
      if(desk)data.field=bridgeField(s,key)
      if(flight)data.alert={text:s.os.alert||'',trip:!!s.os.trip}
      if(sited&&key!=='navigation')data.gov=governor(s.os.drive)
      if(key==='captain')data.scale=plotScale(s)
      if(key==='navigation'&&!local)Object.assign(data,chartPlan(s.os.bridge))
      if(key==='COMMAND NET')data.voice=s.os.bridge.voice
      if(key==='COMMAND NET'||key==='SIGNALS')data.aux=s.os.bridge.record?.AUX
      if(s.watch&&(key==='pilot'||key==='captain'||local&&reliefRows[key])){
        const b=s.os.bridge,w=s.watch
        data.watch=watchReading(s)
        if(local)data.local={park:w.park,adeyemi:w.adeyemi,conn:relief(s),track:b.localTrack,
          voice:b.voice,aux:b.record.AUX,ack:b.ack.startsWith('08 · '),setting:s.os.drive.setting}
      }
    }
    return data
  }
  const initial=sample(state)
  // Draw from actual tonnes. Rounding the incoming sample first can
  // put the local tap one hundredth of a tonne away from Systems FLOW.
  // Cache only precision that survives the glass, including the derived totals.
  function displayed(v){
    if(!feed||!v?.stock)return JSON.stringify(v)
    const i=+feed[1]-1,[p,s]=v.stock[i],a=p*.51/.999118,b=s*.51/.999118
    const sum=p+s,carbon=sum*.51/.999118,shut=(v.port?0:p)+(v.stbd?0:s)
    const [left,right]=v.rate||[0,0]
    let line=Number(v.port)+'/'+Number(v.stbd)
    for(const [x,y] of v.stock)line+=':'+Math.round(x*32)+','+Math.round(y*32)
    // Each figure rounds independently. In particular a combined mass can
    // change in the last digit while neither side changes on the glass.
    for(const t of [p,s,a,b,p-a,s-b,sum,carbon,sum-carbon,sum-shut,shut,v.flow||0,left,right,left+right])line+=':'+t.toFixed(2)
    const total=v.stock.reduce((m,q)=>m+q[0]+q[1],0)
    for(const t of [total,100*p/bedLoads[i][0],100*s/bedLoads[i][1]])line+=':'+t.toFixed(1)
    for(const t of [p,s,left,right,shut])line+=t>0?'1':'0'
    for(const pair of v.open||[])line+=pair[0]?pair[1]?'3':'2':pair[1]?'1':'0'
    return line
  }
  const updates=initial||feed||cycles.has(key)||key==='WATCH'
  let signature=displayed(initial)
  // Exported plates start at the registered size. Live glass goes straight
  // to its requested density without painting a temporary lower-res face.
  expose(texture&&updates?(state.high?best:usual):1)
  paint(initial)
  if(texture){texture.image=canvas;texture.needsUpdate=true}
  else texture=new CanvasTexture(canvas)
  if(updates)texture.updateWatch=state=>{
    const next=sample(state),id=displayed(next)
    // Only a visible pane is sampled. Add pixels for the high setting, and
    // release them with it.
    const fine=state?.high?best:usual
    if(signature===id&&fine===detail)return
    if(fine!==detail){
      expose(fine)
      texture.dispose()
    }
    signature=id
    paint(next)
    texture.needsUpdate=true
  }
  texture.name='Vigilant • '+key
  // A flat study or a document view must restore the true face proportion.
  texture.userData.aspect=W/H
  texture.colorSpace=SRGBColorSpace
  texture.anisotropy=8
  return texture
}

// Header word and its mark. Amber is kept for a state that needs someone.
function condition(key,local,feed,data,rest=''){
  if(data?.done)return ['COMPLETE',live]
  if(data?.seconds!=null)return data.paused?['HOLD  '+two(data.seconds)+' s',warn]:
    data.seconds>0?['RUN  '+two(data.seconds)+' s',live]:['IDLE',legend]
  const torch=()=>[data.drive,data.drive==='SHUT DOWN'?warn:data.drive==='THRUST'?live:legend]
  if(data?.units)return key==='systems'?torch():data.units[plantIds.indexOf(key)]?['ONLINE',live]:['ISOLATED',warn]
  if(data?.loop!=null)return data.loop?['ONLINE',live]:['ISOLATED',warn]
  if(feed&&data)return data.port&&data.stbd?['PAIR OPEN',live]:
    [(data.port?'STBD':data.stbd?'PORT':'PAIR')+' SHUT',warn]
  if(data?.load)return [loads[data.load].toUpperCase(),plan]
  if(key==='captain')return [formation[data.station].name.toUpperCase(),data.station==='solo'?legend:live]
  if(key==='navigation')return local?['INERTIAL',live]:data.environment==='warp'?['IN TRANSIT',live]:['PLAN',plan]
  if(key==='operations')return data.blocked?['ISOLATED',warn]:data.battery===100?
    data.trained<16?['PARTIAL',warn]:['TRAINED',live]:data.battery?['TRAINING',live]:['PARKED',legend]
  if(key==='sensor')return ['ARRAY',data.sensors<12?warn:live]
  // The D8 drill also has a drive, but only as a fitted part.
  return typeof data?.drive==='string'?torch():[rest,legend]
}

// One painter per plate. Each family has its own kind of drawing: flight reads
// from dials, power from a single-line diagram, feed from a section, pressure
// from the surveyed deck plan and the workshop from a part on its centreline.
// The figure that someone acts on is always the largest thing beside it.
function artist(p,key,feed,local,W){
  const {ctx,box,path,ring,arc,frame,hline,vline,name:heading,cap,strong,say,num,display,show,figure,total,tag,
    caution,lamp,lead,graticule,meter,measure,across,upright,along,run,manifold,hatch,arrow}=p
  const C='center',R='right'
  const desk=W===1634,flight=desk||W===1350||W===1110
  // Legends keep the size of their reading distance. A desk is furthest away.
  const tiny=desk?17:14.5
  const title=feed?['B'+feed[1],'BED FEED','FLOODED LINER','LOAD PLAN']:
    local&&key==='operations'?['08','CLOSE DEFENCE','LOCAL CONTROL']:
    local&&key==='navigation'?['07','NAVIGATION','LOCAL COURSE']:
    local&&key==='sensor'?['08','SENSORS','LOCAL TRACKS']:stations[key]
  let data
  const running=()=>data?.seconds>0&&!data.paused
  const release=()=>data.refusal==='ON WATCH'?'STANDBY':data.refusal==='HOLD'?'HOLD':'LOCKED'
  const spread=p=>p===100?live:p?ivory:white
  const seal=t=>[leaf(t),t?warn:live]
  function divide(x){
    const low=data?.local?412:426
    vline(x,80,low-80,hair)
    for(const y of [80,low])hline(x-3,y,7,line)
  }

  // The station address stays in reverse video even when the power source
  // or the job changes. The annunciator gets a fixed lane opposite it, so
  // an exception never displaces the name of the unit it belongs to.
  function glass(){
    const [slot,words,note,rest]=title
    const [status,tone]=condition(key,local,feed,data,rest)
    box(0,0,W,H,ink.mask);box(10,10,W-20,480,ink.glass)
    box(10,10,W-20,54,'#25333a')
    hline(10,63,W-20,edge,1.6)
    const addr=desk?70:56
    box(18,17,addr,40,local?ink.brass:'#d5d6c8')
    num(slot,18+addr/2,37,desk?27:25,ink.mask,C,addr-10)
    const left=addr+34,tail=left+heading(words,left,37,desk?27:23,white,'left',W*.32)
    vline(tail+16,24,26,edge)
    const s=strong(status,W-54,38,desk?27:25,tone,R,flight?190:W*.27)
    lamp(W-36,37,tone)
    if(flight)notice(tail+26,key==='captain'?1004:desk?1330:W-272,note)
    else cap(note,tail+30,37,18,soft,'left',W-108-s-tail)
  }
  // Fixed place for a warning on every flight pane. A latched trip fills the
  // field. A standing caution keeps an open outline and the same triangle.
  function notice(left,right,note){
    const w=data?.watch,a=data?.alert
    const message=w?.alarm||a?.text
    if(message){
      const c=a?.trip?ink.mask:warn
      frame(left,17,right-left,40,warn,1.8,a?.trip?warn:'')
      caution(left+22,37.5,11,c)
      const casualty=key==='pilot'&&(w?.casualty||w?.repair)
      strong(message+(casualty?' · '+w.medical:''),left+44,37.5,desk?29:24,c,'left',right-left-58)
      return
    }
    let words=a?'Mother · limits clear':note,c=legend
    if(key==='pilot'&&w){words='MEDICAL · '+w.medical;c=w.casualty?warn:live}
    else if(key==='RELIEF HELM'&&data.capacity!=null){
      words='COOL '+data.surplus+' MW   HEAT '+data.heat+'%'
      c=data.heat>=80||data.surplus<0?warn:live
    }else if(data.local&&key==='sensor'){
      words=(data.contact==='NO SIGNAL'?'':data.local.track?'TRACK ':'SCAN ')+data.contact+(data.local.ack?' · REPORTED':'')
      c=plan
    }else if(data.local&&key==='navigation'){
      words='07 '+(data.local.park?'READY':'OPEN')+'    08 '+(data.local.adeyemi?'READY':'OPEN')
      c=data.local.park&&data.local.adeyemi?live:white
    }
    say(words,left+4,39,desk?22:19,c,'left',right-left-8)
  }

  // Legend above figure. On the curved desk glass a distant right-hand figure
  // appears a line higher than its legend, so the two always stay together. A
  // quantity with a real full scale also gets one, and a stop if it has a limit.
  function cells(x,y,w,rows,h=60,size=26){
    rows.forEach(([k,v,c=white,t,stop],i)=>{
      const top=y+i*h,at=top+17+size*.76
      cap(k,x,top+10,desk?16.5:14,legend,'left',w)
      const n=show(v,x,at,size,c,'left',w-(c===warn?24:0))
      if(c===warn)caution(x+n+15,at,7.5)
      if(t!=null)meter(x,at+size*.5+4,w,t,c===warn?warn:live,stop,0)
    })
  }
  // Flat panes keep one right-hand column, joined to its legends by leaders.
  // Numbered rows answer the balloons on a plan.
  function list(x,y,w,rows,h=50,size=21,numbered=false){
    rows.forEach(([k,v,c=white],i)=>{
      const t=y+i*h,from=numbered?x+27:x
      if(numbered)balloon(p,i+1,x+9,t,c===warn?warn:edge)
      const a=cap(k,from,t,size*.7,legend,'left',w*.54)
      const n=show(v,x+w,t,size,c,R,w*.46)
      if(c===warn)caution(x+w-n-15,t,7)
      lead(from+a+8,x+w-n-(c===warn?30:9),t+4.5)
    })
  }
  function wrap(s,x,y,w,size,rows=2){
    let words='',n=0
    for(const word of String(s).split(' ')){
      const next=words?words+' '+word:word
      if(words&&n<rows-1&&measure(next,size,'note')>w){
        say(words,x,y+n++*size*1.35,size,white,'left',w)
        words=word
      }else words=next
    }
    say(words,x,y+n*size*1.35,size,white,'left',w)
  }
  // The selected desk field replaces only the left zone. Command, seals and
  // release authority stay put. Units keep their own case, as in kg/s and MW.
  function foot(left,right='',c=live,centre=''){
    const y=data?.service?470:461,size=desk?24:flight?20:18.5,share=centre?.5:.58
    const top=data?.service?430:437
    box(10,top,W-20,490-top,'#1d2b31')
    hline(10,top,W-20,line,1.5)
    if(data?.service){caution(40,448,7);say(data.service,56,448,18,warn,'left',W-90)}
    if(data?.field){
      path([[32,y-7],[44,y],[32,y+7]],'',0,live)
      say(data.field,55,y,size+2,white,'left',W*share-85)
    }else cap(left,32,y,size,soft,'left',W*share-54)
    if(centre)cap(centre,W*.61,y,size-2,legend,C,W*.235)
    cap(right,W-32,y,size,c,R,W*(centre?.27:1-share)-44)
  }
  // Flat touch fields, without a moulded edge. Selection changes the fill, the
  // outline and the weight of the lower lip. Each field lies inside the region
  // that relief.js accepts, which still divides the full width evenly.
  function localKeys(){
    const row=reliefRows[key],width=W/row.length
    row.forEach(([id,words],i)=>{
      const on=data.local[id]===true,stop=id==='coast'
      const a=Math.max(16,i*width+5),b=Math.min(W-16,(i+1)*width-5)
      frame(a,429,b-a,56,on?live:stop?warn:line,on?1.8:1.2,on?'#12352f':stop?'#26160d':'#0b161b')
      hline(a+9,479,b-a-18,on?live:stop?warn:edge,on?3.4:1.3)
      strong(words,(a+b)/2,458,width>150?22:18,on?white:soft,C,b-a-16)
    })
  }

  // Body-relative plan, bow up. Range includes the vertical separation, while
  // the display scales only the horizontal components of the escort order. Own
  // ship is drawn at the scale of the rings. The order is a plan, never a track.
  function plot(x,y){
    const {offset}=formation[data.station],unit=38,rim=3*unit
    const step=data.scale||(offset&&Math.hypot(offset[0],offset[2])>75?100:25),f=unit/step
    const turn=(a,r)=>[x+r*Math.sin(a*pi/180),y-r*Math.cos(a*pi/180)]
    ring(x,y,rim+2,'',0,ink.well)
    // Half divisions above the scale of the contact plot, finer bearings
    // between the numbered radials. The hull remains scaled to the rings.
    for(const k of [.5,1.5,2.5]){
      ctx.setLineDash([2,6]);ring(x,y,unit*k,hair,1);ctx.setLineDash([])
    }
    for(let a=0;a<360;a+=5)if(a%10)path([turn(a,rim-5),turn(a,rim)],line,1)
    for(let a=0;a<360;a+=30)path([turn(a,unit),turn(a,rim)],hair,1)
    const place=silhouette(p,x,y,f,rim-1)
    for(let i=1;i<4;i++)ring(x,y,unit*i,i===3?edge:line,i===3?1.4:1)
    for(let a=0;a<360;a+=10)path([turn(a,rim+3),turn(a,rim+(a%30?7:12))],a%30?line:edge,a%30?1:1.5)
    for(const a of [0,90,180,270]){
      const s=Math.round(Math.sin(a*pi/180)),c=Math.round(Math.cos(a*pi/180))
      num(String(a).padStart(3,'0'),x+(rim+29)*s,y-(rim+22)*c,12.5,legend,C)
    }
    // Ring ranges lie off the port bow, clear of the hull and every station.
    for(let i=1;i<4;i++){
      const [u,v]=turn(285,unit*i),words=step*i+(i===3?' m':''),w=measure(words,12)/2+3
      box(u-w,v-7,2*w,14,ink.glass);num(words,u,v,12,legend,C)
    }
    say(step+' m/div',x-rim-28,y-rim-12,tiny,legend)
    // Picket marks on the small repeaters are link indicators, set at their own
    // cradles. The command plot carries only contacts with a scaled position.
    if(key!=='captain'&&!data.duration)for(const d of [-1,1]){
      const t=data.pickets[d<0?0:1],[u,v]=place(17.06*d,41.93),out=u+d*.28*t
      if(t)path([[u,v],[out,v]],t===100?live:ivory,1.5)
      ring(out,v,4.5,t===100?live:t?ivory:legend,1.5,t===100?live:ink.glass)
    }
    if(data.mounts&&f>1)mounts.forEach(({p:[a,,s],kind},i)=>{
      const [u,v]=place(a,s),on=data.mounts[i]
      if(!on)caution(u,v,4.5)
      else if(kind==='rail')box(u-2.2,v-2.2,4.4,4.4,soft)
      else ring(u,v,2.2,'',0,soft)
    })
    const size=desk?18:15,words=y+rim+46
    if(!offset){say('Solo · bow up',x,words,size,legend,C);return}
    const [dx,,dz]=offset,scale=f,dist=Math.hypot(dx,dz)
    const k=Math.min(scale,rim/Math.max(1,dist)),u=x+dx*k,v=y+dz*k
    path([[x,y],[u,v]],plan,1.5,'',[6,4])
    ring(u,v,10,plan,1.3,ink.glass)
    path([[u-5.5,v],[u,v-5.5],[u+5.5,v],[u,v+5.5],[u-5.5,v]],plan,1.5)
    const bearing=Math.atan2(dx,-dz)*180/pi
    say((k<scale?'Off scale · ':'SC-07 station · ')+degrees(bearing)+' · '+Math.hypot(...offset).toFixed(1)+' m',
      x,words,size,plan,C,key==='captain'?440:330)
  }

  // Place names identify scenarios. Speed and height follow the live track.
  function scene(x,y,w,size){
    const s=data.situation
    if(!s)return
    const n=cap('LOCATION',x,y,tiny,legend)
    tag(s.trial?'1/100 TIME':'SCENARIO',x+n+12,y,plan,12)
    display(s.place,x,y+size*.9,size,plan,'left',w)
    const small=size*.48,m=strong(s.mode.toUpperCase(),x,y+size*1.72,small,s.mode==='Engines off'?warn:live,'left',w*.6)
    say(s.support,x+m+14,y+size*1.72,small,soft,'left',w-m-14)
  }
  // The place above, then the captain's request beside the thrust delivered.
  function conduct(x,w){
    const d=data.gov,wide=w>420,u=x+(wide?178:132)
    scene(x,90,w,wide?41:35)
    hline(x,182,w,hair)
    if(!d){
      say('Planning study · no live plant',x,250,19,plan,'left',w)
      if(data.thrust!=null){
        cap('SHIFT THRUST',x,290,tiny,legend)
        figure(data.thrust,x,338,wide?42:36,'MN',plan)
      }
      return
    }
    box(x-8,191,w+16,153,ink.well)
    vline(u-13,200,130,hair,1.4)
    path([[x+1,201],[x+13,201],[x+7,211],[x+1,201]],ivory,1.6)
    cap('SET',x+21,206,tiny,legend)
    box(u,200.5,11,11,d.limit?warn:live)
    cap('DELIVERED',u+20,206,tiny,legend)
    display(!d.run?'OFF':d.set?d.set+' g':'COAST',x,254,wide?40:30,d.run?ivory:warn,'left',u-x-12)
    figure(d.g,u,254,wide?74:54,'g',d.limit?warn:white)
    figure(data.thrust,u,317,wide?30:25,'MN')
    if(d.limit)tag('LIMITED',x+w-80,wide?270:317,warn,14)
    if(key==='captain'){
      cap('TORCHES',x+w,206,tiny,legend,R)
      strong(data.drive,x+w,230,18,data.drive==='SHUT DOWN'?warn:soft,R,112)
    }
    detents(p,x+10,374,w-46,d,throttle)
  }
  // Centre-zero scale. The solid run starts at zero, as the deflection does.
  function balance(x,y,w,v,range){
    const m=x+w/2,k=Math.max(-1,Math.min(1,v/range))*w/2
    if(k)box(Math.min(m,m+k),y-6,Math.abs(k),4,live)
    hline(x,y,w,line)
    for(let i=-6;i<=6;i++)vline(m+w*i/12,y,i%3?4:7,i%3?line:edge)
    path([[m+k-4.5,y-15],[m+k+4.5,y-15],[m+k,y-7]],'',0,ivory)
  }
  function axis(x,y,w,words,v,word,size,range){
    cap(words,x,y,tiny,legend)
    const at=y+size*.86,n=num(Math.abs(v)+'°',x,at,size,white)
    cap(word,x+n+9,at+.355*(size-15),15,v?ivory:legend)
    balance(x,at+size*.5+21,w,v,range)
  }
  const pitchWord=v=>v>0?'UP':v<0?'DOWN':'LEVEL',bankWord=v=>v>0?'RIGHT':v<0?'LEFT':'LEVEL'
  function reserves(x,u,y,size){
    if(data.left==null)return
    const low=Number(data.left)<=floor.propellant,w=u-x-26
    cap('PROPELLANT',x,y,tiny,legend)
    figure(data.left,x,y+size,size,'t',low?warn:white)
    meter(x,y+size*1.5+6,w,data.left/(5*floor.propellant),low?warn:live,.2)
    if(data.water==null)return
    say('Reserve floor '+grouped(floor.propellant)+' t',x,y+size*1.5+30,tiny,legend,'left',w)
    cap('POTABLE / GREY',u,y,tiny,legend)
    figure(data.water+' / '+data.grey,u,y+size,size*.76,'L')
    say('Reclaim '+(data.treating?'on':'off'),u,y+size*1.5+30,tiny,data.treating?live:legend)
  }

  // Port is above the centreline with the bow on the left.
  function survey(cx,cy,f,scale){
    const place=bowLeft(cx,cy,f),counts={Fore:0,Aft:0,Upper:0,Lower:0,Outboard:0,Quarter:0}
    hull(p,place);stationScale(p,place,scale)
    for(const side of [-1,1]){
      const t=data.pickets[side<0?0:1],k=t/100,[u,v]=place(17.06*side,41.93),c=t===100?live:t?ivory:legend
      const a=u-89*k,b=v+37*k*side
      if(t)run([[u,v],[u-41*k,b],[a,b]],c,1.5,8,[5,4])
      ring(a,b,6.5,c,1.6,t===100?live:ink.glass)
      cap(side<0?'PORT':'STBD',34,cy+side*19*f,13.5,soft)
    }
    cap('BOW',34,cy,13.5,soft)
    trackers.forEach((t,i)=>{
      const on=data.windows?.[i]??true
      if(on)counts[t.id.slice(5,-1)]++
      aperture(p,place,t,on)
    })
    return counts
  }
  const pairs=c=>[['FORE / AFT',c.Fore,c.Aft],['UPPER / LOWER',c.Upper,c.Lower],['WING / QUARTER',c.Outboard,c.Quarter]]
    .map(([k,a,b])=>[k,two(a)+' / '+two(b),a+b<4?warn:white])
  function windows(x,y,size){
    cap('HULL WINDOWS',x,y,tiny,legend)
    figure((data.sensors??12)+' / 12',x,y+size*.62,size,'',data.sensors<12?warn:white)
  }
  function contact(x,y,w,size){
    const n=cap('CONTACT',x,y,tiny,legend)
    tag('DRILL',x+n+12,y,plan,12)
    show(data.contact,x,y+size*.95,size,plan,'left',w)
  }
  // Common stroke, then one mark for each of the twelve beams and four rails.
  function battery(x){
    const t=data.battery,low=t===100&&data.trained<16
    cap('MOUNT TRAVEL',x,90,tiny,legend)
    figure(t,x,134,72,'%')
    meter(x,174,300,t/100,t===100?live:ivory)
    mounts.forEach((_,i)=>{
      const u=x+18*i+(i>11?12:0),on=data.mounts?.[i]??true
      frame(u,206,11,17,on?t===100?live:edge:warn,1.3,on&&t===100?'#1f5a50':ink.glass)
      if(!on)path([[u,223],[u+11,206]],warn,1.3)
    })
    cap('BEAMS',x,237,12,legend);cap('RAILS',x+228,237,12,legend)
    cells(x,252,140,[['TRAINED',data.trained==null?'—':data.trained+' / 16',low?warn:white],
      ['CHARGE',data.spent?'SPENT':'FULL',data.spent?warn:live]],78,30)
    cells(x+164,252,134,[['BOW',data.shield,data.shield==='READY'?live:warn]],78,30)
  }

  // Parallel entry and exit vectors. A jump preserves the ship's velocity.
  function transit(){
    const n=cap('JUMP GEOMETRY',34,90,tiny,legend);tag('PLAN',46+n,90,plan,12)
    globe(p,186,222,64);globe(p,712,306,48,-.3)
    const A=[214,366],B=[684,160]
    for(const d of [-26,26])path([[A[0],A[1]+d],[B[0],B[1]+d]],line,1,'',[8,7])
    path([A,B],plan,2,'',[13,6])
    for(const [x,y] of [A,B]){
      path([[x,y],[x+104,y]],plan,2);arrow(x+114,y,1,0,plan,12)
      ring(x,y,7,plan,1.8,ink.glass);ring(x,y,2,'',0,plan)
    }
    cap('ENTRY',A[0]-18,A[1],17,soft,R);cap('EXIT',B[0]+56,B[1]-20,17,soft,C)
    // The same dimension at both ends is the whole point of the figure.
    for(const [x,y] of [A,B])across(x,x+114,y+27,'v',13,plan)
  }

  // ---------------------------------------------------------- power and heat

  const supplied=()=>plantIds.map((_,i)=>data.units?data.units[i]:!(i===3&&data.outage))
  // Load against the fitted 1,800 GW. Each major division is one converter.
  function demand(x,y,w,power,capacity,c){
    box(x,y,w,8,hair)
    if(power)box(x,y,w*Math.min(1,Math.abs(power)/1800),8,c)
    graticule(x,y+11,w,4,9,9)
    if(capacity==null)return
    const u=x+w*Math.min(1,capacity/1800)
    vline(u,y-7,18,capacity<1800?warn:white,2)
    for(let i=0;i<=4;i++)num(grouped(450*i),x+w*i/4,y+33,12,legend,i?i<4?C:R:'left')
  }

  // Own unit in elevation with its cartridge and contact. The other three reach
  // the same bus at about a quarter of the size.
  function plantFace(){
    const {power,capacity}=data.units?data:project(data),margin=capacity-power
    const up=supplied(),own=plantIds.indexOf(key),on=up[own]
    // Elevation and one-line wiring have separate baselines. The grid
    // follows the drawing scale of 38 units per metre.
    box(22,76,534,352,ink.well)
    for(let i=-4;i<9;i++)vline(206+38*i,77,206,ink.faint)
    for(let i=-2;i<4;i++)hline(23,154+38*i,470,ink.faint)
    hline(22,286,470,line)
    converter(p,206,154,38,on)
    cartridge(p,206,154,38,data.rod?data.rod/(1.25*floor.diamond):1)
    cap(data.rod?'ROD USABLE':'ROD CAPACITY',34,230,13,legend)
    const rod=figure(data.rod||'5.2',34,253,23,'kg')
    lead(41+rod,186,257)
    const feeder=(from,y,lit)=>{
      const c=lit?live:dim,gap=lit?null:[4,4]
      path([[from,y],[396,y]],c,1.8,'',gap);path([[452,y],[514,y]],c,1.8,'',gap)
      breaker(p,396,y,lit)
    }
    feeder(369,154,on)
    if(on)figure('450',398,128,21,'GW')
    else strong('OFF',398,128,18,warn)
    plantIds.filter(id=>id!==key).forEach((id,i)=>{
      const y=316+44*i,lit=up[plantIds.indexOf(id)]
      num(id,34,y,17,soft)
      converter(p,118,y,9,lit);feeder(163,y,lit)
      if(lit)figure('450',200,y-13,16,'GW')
      else strong('OFF',200,y-13,14,warn)
    })
    box(516,112,7,310,capacity?live:dim);vline(514,112,310,line);vline(525,112,310,line)
    along('COMMON BUS',541,262,-pi/2,13,legend,cap)
    divide(570)
    cap('TOTAL DEMAND',602,90,17,legend)
    figure(grouped(power),602,133,62,'GW')
    cap('BUS LOAD',1022,90,17,legend,R)
    num(capacity?(data.busLoad??100*power/capacity).toFixed(1)+' %':'—',1022,137,39,margin<0?warn:live,R,186)
    demand(602,180,420,power,capacity,margin<0?warn:live)
    const rows=[['BUS MARGIN',margin,margin<0?warn:white],
      ['ONLINE CAPACITY',capacity,capacity<1800?warn:white],['UNIT RATING',450,white]]
    rows.forEach(([name,v,c],i)=>{
      const y=262+i*59
      hline(602,y-30,420,line)
      cap(name,602,y,18,legend)
      total(grouped(v),1022,y,32,'GW',c)
    })
    foot((data.units?capacity<450?'EMERGENCY':'ONLINE':'LOAD STUDY')+'   ·   '+Math.floor(capacity/450)+' UNITS','COMMON BUS   '+grouped(capacity)+' GW',margin<0?warn:live)
  }
  // Common 20 GJ store with both loops across it. Hot supply leaves the top and
  // cold return enters the foot. The stop is Mother's 95% limit.
  function store(){
    const plant=data.loop!=null,{surplus,limit}=plant?data:project(data)
    const hot=data.heat>=80,c=hot?warn:live,t=Math.min(1,data.heat/100)
    const x=84,y=96,w=64,h=306
    const warm={edge:'#b5835f',fill:'#2e1d14'},cool={edge:'#62a3c1',fill:'#0f2b39'},still={edge:dim,fill:ink.glass}
    const loops=[[176,data.loop,key==='HP'?'PORT LOOP':'STARBOARD LOOP'],[314,data.opposite,key==='HP'?'STARBOARD LOOP':'PORT LOOP']]
    const any=loops.some(([,on])=>on!==false)
    manifold([{...(any?warm:still),points:[[x+w,142],[206,142],[206,314]]},
      ...loops.map(([v,on])=>({...(on===false?still:warm),points:[[206,v],[304,v]]}))],9,10)
    manifold([{...(any?cool:still),points:[[536,176],[536,384],[x+w,384]]},
      ...loops.map(([v,on])=>({...(on===false?still:cool),points:[[484,v],[536,v]]}))],9,10)
    for(const [v,on,words] of loops){
      pump(p,254,v,on)
      radiator(p,304,v-30,180,60,on!==false)
      cap(words,304,v-46,12.5,legend)
      if(on!=null)strong(on?'RUN':'OFF',484,v-46,14,on?live:warn,R)
    }
    arrow(400,384,-1,0,any?ink.water:dim,9)
    frame(x,y,w,h,edge,1.5,ink.well)
    if(t)box(x+3,y+3+(h-6)*(1-t),w-6,(h-6)*t,hot?'#8a602c':'#35776c')
    if(t)hline(x+3,y+3+(h-6)*(1-t),w-6,c,2.4)
    for(let i=0;i<=20;i++){
      const v=y+3+(h-6)*(1-i/20),major=i%5===0
      hline(x-(major?12:7),v,major?9:4,major?edge:line)
      if(major)num(i,x-17,v,13,legend,R)
    }
    cap('GJ',34,84,12.5,legend)
    const stop=y+3+(h-6)*.05
    hline(x-4,stop,w+10,warn,1.6)
    path([[x+w+7,stop],[x+w+15,stop-4.5],[x+w+15,stop+4.5]],'',0,warn)
    say('95% stop',x+w+21,stop,13.5,warn)
    divide(570)
    cap(plant?'HEAT STORE':'INITIAL STORE',602,90,tiny,legend)
    figure(data.heat,602,132,62,'%',hot?warn:white)
    total((data.heat/5).toFixed(1),1022,138,34,'GJ',hot?warn:white)
    list(602,196,420,[['COOL MARGIN',(plant?surplus:surplus.toFixed(1))+' MW',surplus<0?warn:live],
      plant?['LOCAL PUMP',data.loop?'RUN':'OFF',data.loop?live:warn]:
        ['TIME LIMIT',limit===null?'CONTINUOUS':limit.toFixed(1)+' s',surplus<0?warn:live],
      ['RESERVE',(20-data.heat*.2).toFixed(1)+' GJ'],['CAPACITY','20 GJ'],
      ...(data.area==null?[]:[['USABLE AREA, BOTH',grouped(data.area)+' m²']])],48)
    foot(plant?'THERMAL LOOP   ·   COMMON STORE':'LOAD STUDY   ·   COMMON STORE',plant?surplus<0?'HEATING':'IN LIMIT':'VACUUM',surplus<0?warn:live)
  }
  function bed(){
    // The order is static. Live plates retain trapped mass independently.
    const i=+feed[1]-1,[a,b,,,,t=b]=beds[i]
    feedPair(p,i,data)
    foot('ST  '+a.toFixed(2)+' – '+b.toFixed(2)+(t===b?'':' P / '+t.toFixed(2)+' S')+' m   ·   SECTION LOOKING FORWARD','B'+(i+1)+'P + S',soft)
    // Two rows mirror the open / shut contacts at all seven pairs. The
    // current column has a fixed index mark, never a status indication.
    if(data?.open){
      for(const [j,side] of ['P','S'].entries()){
        const y=453+j*19
        cap(side,597,y,15,soft,R)
        for(const [k,ports] of data.open.entries()){
          const x=610+43*k
          hline(x,y,33,ports[j]?live:dim,5)
          if(!ports[j])path([[x+10,y+6],[x+23,y-6]],warn,3)
        }
      }
      for(const d of [-1,1])vline(626.5+i*43+20*d,443,39,ivory,2)
    }
  }

  // ------------------------------------------------------------------ hotel

  function reheat(){
    const seconds=data?.seconds||0,x=244,y=250,r=116
    for(let i=0;i<60;i++){
      const a=i*pi/30,s=Math.sin(a),c=Math.cos(a),five=i%10===0,q=r-(five?14:i%2?4:8)
      path([[x+r*s,y-r*c],[x+q*s,y-q*c]],five?soft:i%2?line:edge,five?1.7:1)
      if(five)num(i/2,x+(r+17)*s,y-(r+17)*c,14,legend,C)
    }
    ring(x,y,r-25,hair,1)
    if(seconds)arc(x,y,r-25,-pi/2,-pi/2+tau*seconds/30,running()?live:warn,4.5)
    display('00:'+two(seconds),x,y-8,52,seconds?white:legend,C)
    cap('REMAINING',x,y+32,13,legend,C)
    divide(452)
    list(500,146,466,[['CYCLE','30 s'],['HEATER',running()?'ON':'OFF',running()?live:white],
      ['TIMER',running()?'RUN':seconds?'HOLD':'IDLE',seconds&&!running()?warn:white]],78,26)
    foot('GALLEY   ·   '+key,'LOCAL')
  }
  // Surveyed plan of the deck, bow up as the reader stands. Long passages close
  // between break lines. The mark is this landing.
  function directory(){
    const upper=key==='D3 PLAN',cuts=upper?[[44.4,68.6]]:[[41.4,48.6],[53.6,59.7],[64.1,68.2]]
    const f=upper?19.6:17.2,place=bowUp(250,82,f,upper?31.14:37.18,folded(...cuts))
    const rooms=upper?[['03-P02','LIBRARY'],['03-S02','D8 LINE'],['03-P01','MESS'],['03-S01','WORKS'],['03-C01'],
      ['03-C02'],['03-P09','BERTHS'],['03-S09','RESCUE'],['03-C03']]:
      [['02-C01'],['02-C02'],['02-P01','FEED GALLERY P'],['02-S01','FEED GALLERY S'],['02-P02','AIR RETURN'],
        ['02-S02','WATER RECOVERY'],['02-C03']]
    deckplan(p,place,rooms.map(([id])=>id))
    for(const cut of cuts)breakLines(p,place,cut)
    for(const at of spec.ladders)ladder(p,place,at)
    for(const [id,words] of rooms)if(words){
      // The two after galleries on D2 are only 1.4 m wide. They keep one line.
      const [u,v]=middle(place,id),thin=id==='02-P02'||id==='02-S02'
      strong(words,u,v-(thin?0:upper?9:7),upper?17:13,white,C,upper?92:120)
      if(!thin)num(id,u,v+(upper?12:9),upper?12.5:11,legend,C)
    }
    if(!upper)for(const [words,x,s] of [['RAIL TUBE',2.68,39.05],['ARRAY TUBE',8.36,51.47],['TORCH TUBE',8.36,62]])for(const d of [-1,1]){
      const [u,v]=place(d*x,s)
      arrow(u+15*d,v,d,0,soft,8)
      cap(words,u+20*d,v,11.5,legend,d<0?R:'left',d<0?u-44:130)
    }
    const [u,v]=place(0,upper?38.5:38.6)
    ring(u,v,8,ivory,1.6,ink.glass);ring(u,v,3.4,'',0,ivory)
    forward(p,54,96);graphicScale(p,44,402,f,5)
    divide(560)
    list(600,118,366,upper
      ?[['PORT','MESS'],['STARBOARD','WORKS'],['AFT','REFUGE / B6'],['ACCESS','D1  /  D2']]
      :[['FORWARD','RAILS'],['AMIDSHIPS','ARRAY'],['AFT','TORCH'],['ACCESS','D1  /  D3']],66,25)
    foot('YOU ARE HERE   ·   FORWARD LADDERS',upper?'UPPER GALLERY':'LOW CLEARANCE',upper?live:warn)
  }

  // --------------------------------------------------------------- workshop

  // D8 track in side elevation, 0.62 units to the millimetre. The top run hangs
  // slack until it has been tensioned, and a missing belt stays a broken line.
  function track(){
    const test=key==='ROLLER',way=data?.direction,x=292,y=test?190:214,f=.62
    const end=217.5*f,tip=100*f,fitted=test||!!data?.drive,sag=test||data?.tensioned||!fitted?0:9
    function belt(r,c,w,dash){
      ctx.beginPath()
      ctx.arc(x+end,y,r,-pi/2,pi/2);ctx.arc(x-end,y,r,pi/2,1.5*pi)
      ctx.quadraticCurveTo(x,y-r+2*sag,x+end,y-r)
      ctx.strokeStyle=c;ctx.lineWidth=w
      if(dash)ctx.setLineDash(dash)
      ctx.stroke()
      if(dash)ctx.setLineDash([])
    }
    if(fitted){
      for(let i=0;i<10;i++){
        const u=(i-4.5)*45*f,q=u/(2*end)+.5,drop=4*sag*q*(1-q)
        box(x+u-6.5,y-tip+drop,13,6,edge);box(x+u-6.5,y+tip-6,13,6,edge)
      }
      for(const d of [-1,1])for(let i=0;i<5;i++){
        const a=(i-2)*pi/5,s=Math.sin(a),c=d*Math.cos(a)
        path([[x+d*end+56*c,y+56*s],[x+d*end+tip*c,y+tip*s]],edge,12)
      }
      belt(52,'#1b282f',10);belt(57,edge,1.3);belt(47,line,1.2)
    }else belt(52,dim,1.5,[7,5])
    for(const k of [-1,-1/3,1/3,1]){
      const u=x+k*end
      ring(u,y,39,edge,1.4,ink.well);ring(u,y,31,line,1);ring(u,y,10,edge,1.4,ink.glass)
      for(let i=0;i<6;i++){const a=i*pi/3+pi/6;ring(u+20*Math.cos(a),y+20*Math.sin(a),2.6,line,1)}
    }
    path([[x-end-76,y],[x+end+76,y]],line,1,'',[14,4,3,4])
    if(!way||way==='FORWARD'){hline(x-110,y-90,210,ivory,1.6);arrow(x+110,y-90,1,0,ivory,11)}
    else if(way==='REVERSE'){hline(x-100,y-90,210,ivory,1.6);arrow(x-110,y-90,-1,0,ivory,11)}
    divide(560)
    if(!test){
      across(x-end,x+end,y+tip+34,'435 mm',13);upright(x+end+tip+24,y-tip,y+tip,'200 mm',13)
      say('Axle centres, and height over the grousers',x,y+tip+72,14,legend,C)
      list(600,118,366,[['SPARE',String(data?.track??1)],['PIN PAIRS',String(data?.pins||0)],
        ['TRACKS',data?.drive?'FITTED':'WAIT',data?.drive?live:white],
        ['TENSION',data?.tensioned?'ADJUSTED':'CHECK',data?.tensioned?live:white]],66,25)
      foot('D8 DRILL   ·   02 OF 03',data?.drive?'NEXT   LINK':'FIT TRACKS')
      return
    }
    const low=y+tip
    for(const d of [-1,1]){
      const u=x+84*d
      ring(u,low+30,30,edge,1.4,ink.well);ring(u,low+30,22,line,1);ring(u,low+30,7,edge,1.3,ink.glass)
      path([[u-15,low+68],[u,low+30],[u+15,low+68]],edge,1.4)
    }
    hline(x-150,low+68,300,edge,1.6);hatch(x-150,low+69,300,7,7,line)
    const back=data?.reverse||0
    cap('REVERSE UNDER LOAD',x-150,low+98,13,legend)
    meter(x-150,low+112,300,back/15,back>=15?live:ivory,null,15)
    const slip=/slip/i.test(data?.result)
    list(600,118,366,[['BRAKE',data?.brake||'SET'],['DRIVE',way||'PARKED'],
      ['REVERSE OK',back+' / 15 s'],['RESULT',data?.result?.toUpperCase()||'—',slip?warn:white]],66,25)
    foot('D8 DRILL   ·   TEST STAND',data?.serial||(slip?'RE-TENSION PORT':'ROLLER PAIR'),slip?warn:live)
  }

  const channels={BRG:'Bridge',ALL:'All stations',AUX:'Auxiliary',NET:'Escort net'}
  const faces={
    captain(){
      const state=release(),free=state==='STANDBY'
      // Long-range authority keeps its own field beside the caution space.
      frame(1020,17,316,40,free?line:warn,free?1.2:2)
      const n=cap('LR RELEASE',1034,38,tiny,legend)
      strong(state,1046+n,38,22,free?live:warn,'left',free?176:136)
      if(!free)caution(1318,37.5,9)
      box(580,73,440,355,ink.well)
      for(let i=-5;i<=5;i++)vline(800+i*38,84,318,ink.faint)
      for(let i=-4;i<=4;i++)hline(590,242+i*38,420,ink.faint)
      conduct(34,506);divide(570);plot(800,242);divide(1032)
      for(const [words,x] of [['STORES / PLANT',1060],['DEFENCE',1340]]){
        box(x-5,74,254,24,'#233038');strong(words,x+4,86,16,ink.brass);hline(x-5,99,254,line)
      }
      const low=Number(data.left)<=floor.propellant
      cells(1060,102,244,data.drive?[
        ['PROPELLANT',data.left+' t',low?warn:white,data.left/(5*floor.propellant),.2],
        ['DIAMOND',data.rods+' kg',white,data.rods/(5*floor.diamond),.2],
        ['HEAT STORE',(data.heat/5).toFixed(1)+' / 20 GJ',data.heat>=80?warn:white,data.heat/100,.95],
        ['AIR PLANT',data.air?'ON':'OFF',data.air?live:warn],['LOCK',data.phase||'STANDBY']]:[
        ['RETURN PROPELLANT',data.left+' / '+grouped(floor.propellant)+' t floor',low?warn:plan],['RETURN DIAMOND',data.rods+' kg',plan],
        ['ROD FLOOR',data.rodFloor+' kg'],['RATIONS',data.food+' p·d',plan],['RETURN',data.pass?'IN LIMIT':'DECLINE',data.pass?plan:warn]],65,29)
      cells(1340,102,244,[['DRILL',data.contact,plan],['PICKETS OUT',data.pickets.filter(t=>t===100).length+' / 2'],
        ['BOW',data.shield,data.shield==='READY'?live:warn],['ACCESSIBLE',data.ready+' / '+data.fitted,white,data.ready/data.fitted],
        ['EXPOSED',String(data.exposed)]],65,29)
      foot(data.refusal+'   ·   CREW '+two(data.crew),'PORT  '+leaf(data.seals[0])+'    AFT  '+leaf(data.seals[1]),
        data.seals.some(Boolean)?white:live,'CONN  '+String(data.watch?.conn||data.officer).toUpperCase())
    },
    pilot(){
      const {heading:course,pitch,bank,watch}=data
      conduct(34,506);divide(570)
      attitude(p,800,246,122,pitch,bank);cap('INERTIAL',800,394,13,legend,C)
      divide(1036)
      cap('HEADING',1070,90,tiny,legend);num(degrees(course),1070,134,72,white)
      headingTape(p,1300,112,290,course)
      hline(1070,182,530,hair)
      axis(1070,200,220,'PITCH',pitch,pitchWord(pitch),46,90);axis(1340,200,220,'BANK',bank,bankWord(bank),46,180)
      hline(1070,304,530,hair)
      reserves(1070,1340,322,32)
      foot('FLIGHT AXES   ·   01-C09',watch?'PLAN  '+String(watch.course).toUpperCase()+'    FIX  '+watch.fix:'',ivory,
        watch?'CONN  '+String(watch.conn).toUpperCase():'')
    },
    'RELIEF HELM'(){
      const {heading:course,pitch,bank,watch}=data
      conduct(30,340);divide(392)
      attitude(p,555,226,96,pitch,bank);cap('INERTIAL',555,346,12.5,legend,C)
      if(watch)cap('CONN  '+String(watch.conn).toUpperCase(),555,388,17,ivory,C,290)
      divide(718)
      cap('HEADING',744,90,14,legend);num(degrees(course),744,128,56,white)
      headingTape(p,890,108,186,course)
      hline(744,164,332,hair)
      axis(744,180,146,'PITCH',pitch,pitchWord(pitch),36,90);axis(922,180,146,'BANK',bank,bankWord(bank),36,180)
      hline(744,264,332,hair)
      reserves(744,922,280,25)
      const over=data.spare<0
      say('Bus '+grouped(data.power)+(data.capacity==null?'':' / '+grouped(data.capacity))+' GW'+(over?' · overload':''),744,392,17,over?warn:soft,'left',332)
      if(data.local)localKeys()
      else foot('PLAN   ·   SHIFT THRUST, RETURN PROPELLANT','HEAT  '+data.heat+'%',data.heat>=80?warn:live)
    },
    'LOCAL navigation'(){
      const [x,y,z]=formation[data.station].offset||[0,0,0],aux=data.local?.aux
      plot(196,232);divide(380)
      cap('INERTIAL HEADING',410,90,tiny,legend);num(degrees(data.heading),410,134,72,white)
      headingTape(p,592,112,208,data.heading)
      hline(410,182,390,hair)
      list(410,216,390,data.local?[['PLAN',String(data.watch.course).toUpperCase()],['FIX',data.watch.fix],['VOICE',data.local.voice]]:
        [['STATION',formation[data.station].name.toUpperCase()],['HEIGHT',y+' m'],['PLAN RANGE',Math.hypot(x,z).toFixed(1)+' m']],58,23)
      divide(830)
      scene(860,90,456,37)
      hline(860,176,456,hair)
      list(860,208,456,[['ALCOVE SEAL',...seal(data.seal)],
        ...(aux?[]:[['PORT LINK',picket(data.pickets[0])],['STBD LINK',picket(data.pickets[1])]])],54,23)
      if(aux){
        cap(aux.includes('08 · ')?'AUX   ·   DEFENCE 08':'AUX   ·   01-S12',860,262,15,ivory)
        wrap(aux,860,298,456,22)
      }
      if(data.local)localKeys()
      else foot('RELIEF BRIDGE   ·   INDEPENDENT CONN','07   ·   HELM + COMMS')
    },
    navigation(){
      const out=data.pickets.some(Boolean)
      if(data.duration){
        const to=formation[data.station],distance=Math.hypot(...to.offset)
        plot(206,242)
        const n=cap('PLANNED SHIFT',450,90,tiny,legend);tag('PLAN',462+n,90,plan,12)
        figure(distance.toFixed(1),450,134,72,'m',plan)
        cells(450,194,400,[['STATION',to.name.toUpperCase(),plan],['TIME',data.duration+' min',plan],
          ['MEAN SPEED REQUIRED',(distance/(60*data.duration)).toFixed(3)+' m/s',plan]],74,32)
      }else transit()
      divide(890)
      cap('HEADING',920,90,tiny,legend);num(degrees(data.heading),920,134,72,white)
      headingTape(p,1092,112,172,data.heading)
      if(data.drive){
        const far=data.deltaV>=10000,warp=data.environment==='warp'
        cap('ACCUMULATED ΔV',1310,90,tiny,legend)
        figure(far?(data.deltaV/1000).toFixed(1):data.deltaV,1310,134,58,far?'km/s':'m/s')
        hline(920,182,680,hair)
        scene(920,204,680,36)
        hline(920,292,680,hair)
        cells(920,302,190,[['FIELD',warp?'ON':'OFF',warp?live:white]],84,32)
        say('Rated 450 c · 100 GW',920,378,15,legend)
        cells(1150,302,216,[['TORCHES',data.drive,data.drive==='SHUT DOWN'?warn:white]],84,32)
        cells(1410,302,190,[['BUS LOAD',grouped(data.power)+' GW']],84,32)
      }else{
        cells(1310,80,290,[['FIELD RATE','450 c',plan]],84,48)
        hline(920,182,680,hair)
        scene(920,204,680,36)
        hline(920,292,680,hair)
        cells(920,302,200,[['FIELD DRAW','100 GW',plan]],84,32)
        cells(1150,302,200,[['CRUISE LOAD','18 GW',plan]],84,32)
        cells(1410,302,190,[['TOTAL','118 GW',plan]],84,32)
      }
      foot('ENTRY VELOCITY RETAINED',out?'RECOVER PICKETS BEFORE JUMP':'PICKETS ABOARD',out?warn:live)
    },
    'LOCAL operations'(){
      battery(34);divide(366);plot(556,242);divide(744)
      list(776,104,540,[['DRILL',data.contact,plan],['BEAM MOUNTS',two(data.beams??12)+' / 12',data.beams<12?warn:white],
        ['TWIN RAILS',two(data.rails??4)+' / 04',data.rails<4?warn:white],
        ['PORT LINK',picket(data.pickets[0]),spread(data.pickets[0])],['STBD LINK',picket(data.pickets[1]),spread(data.pickets[1])]],62,24)
      foot('01-P07   ·   CLOSE DEFENCE ONLY','ALCOVE  '+leaf(data.seal)+'    SLED  '+data.sled+'%',data.seal?warn:live)
    },
    operations(){
      battery(34);divide(366)
      // All 132 lids on their surveyed centres, bow to the left. An exposed
      // count only accrues at full travel, never during an intermediate stroke.
      const f=17.6,place=bowLeft(512,250,f)
      frame(501,232.5,433,35,line,1.1,ink.well)
      const centre={forward:527,aft:665,strike:846}
      Object.keys(banks).forEach((bank,i)=>{
        const x=centre[bank]
        cap(bank.toUpperCase(),x,250,13,soft,C)
        for(const d of [-1,1]){
          const side=data.cells[i*2+Number(d>0)],t=side.stroke,y=d<0?86:412
          magazine(p,place,f,bank+(d<0?'P':'S'),side)
          num(two(side.loaded),x-5,y,17,white,R)
          strong(side.inhibited?'LOCK':t+'%',x+6,y+1,14,side.inhibited?warn:t===100?live:t?ivory:legend)
        }
      })
      hline(412,118,28,edge);arrow(402,118,-1,0,soft,10);cap('FWD',448,118,12,legend)
      cap('PORT',402,176,14.5,soft);cap('STBD',402,324,14.5,soft)
      say('Rounds loaded,',402,242,13,legend);say('then lid travel',402,258,13,legend)
      divide(1050)
      cells(1080,80,232,[['DRILL',data.contact,plan],['ACCESSIBLE',two(data.ready)],
        ['ISOLATED',two(data.isolated),data.isolated?warn:white]],112,38)
      cells(1350,80,232,[['ABOARD',data.aboard+' / '+data.fitted,white,data.aboard/data.fitted],['EXPOSED',two(data.exposed),data.exposed>=4?live:white],
        ['USED',data.used+' / 96',white,data.used/96]],112,38)
      foot('DEFENCE   ·   '+data.refusal,'LR RELEASE   '+release(),release()==='STANDBY'?live:warn)
    },
    systems(){
      // Single-line diagram of the paired forward and after plants.
      const {power,capacity,surplus}=data.units?data:{...project(data),surplus:null}
      const margin=capacity-power,drive=data.torch??(data.load==='drive'||data.load==='full'?1200:0)
      const services=data.units?power-drive-data.defence:data.load==='watch'?power:40
      const up=supplied()
      plantIds.forEach((id,i)=>{
        const y=[122,202,304,384][i],on=up[i]
        num(id,34,y,23,white)
        ring(102,y,17,on?edge:warn,1.4,ink.well)
        path([[94.5,y],[102,y-9],[109.5,y],[102,y+9],[94.5,y]],on?live:dim,1.6,on?'#1f5a50':'')
        path([[119,y],[144,y]],on?live:dim,1.8)
        path([[198,y],[334,y]],on?live:dim,1.8,'',on?null:[5,5])
        breaker(p,143,y,on)
        if(on)figure('450',214,y-15,20,'GW')
        else strong('ISOLATED',214,y-14,15,warn)
      })
      box(334,104,7,298,capacity?live:dim);vline(332,104,298,line);vline(343,104,298,line)
      cap('COMMON BUS',338,84,13,legend,C)
      ;[['TORCHES',drive],['DEFENCE',power-drive-services],['AUX + FIELD',services]].forEach(([k,v],i)=>{
        const y=136+104*i,c=v?live:dim
        path([[343,y],[388,y]],c,1.8);arrow(398,y,1,0,c,10)
        cap(k,412,y-21,tiny,legend)
        figure(grouped(v),412,y+4,32,'GW',v?white:soft)
        demand(412,y+28,438,v,null,c)
      })
      say('Each major division is one converter, 450 GW',412,412,14,legend)
      divide(880)
      cap(data.units?'DRAW':'ALLOCATED',920,90,tiny,legend);figure(grouped(power),920,134,72,'GW')
      cap('ONLINE CAPACITY',1290,90,tiny,legend);figure(grouped(capacity),1290,134,72,'GW',capacity<1800?warn:white)
      demand(920,186,680,power,capacity,margin<0?warn:live)
      cap('BUS MARGIN',920,250,tiny,legend);figure(grouped(margin),920,282,42,'GW',margin<0?warn:white)
      if(surplus!=null){
        cap('COOL MARGIN',1290,250,tiny,legend);figure(grouped(surplus),1290,282,42,'MW',surplus<0?warn:white)
      }
      hline(920,314,680,hair)
      const hot=data.heat>=80,n=cap(data.units?'HEAT STORE':'INITIAL STORE',920,338,tiny,legend)
      figure(data.heat,938+n,336,28,'%',hot?warn:white)
      total((data.heat/5).toFixed(1),1600,336,28,'GJ',hot?warn:white)
      box(920,362,680,8,hair)
      if(data.heat)box(920,362,680*Math.min(1,data.heat/100),8,hot?warn:live)
      graticule(920,373,680,4,5,9)
      vline(1566,356,24,warn,2);say('95% stop',1566,396,15,warn,R)
      for(let i=0;i<=4;i++)num(i*5,920+i*170,396,14,legend,i?i<4?C:R:'left')
      foot(margin<0?'OVERLOAD   ·   '+grouped(-margin)+' GW SHORT':'COMMON BUS',Math.floor(capacity/450)+' / 4 CONVERTERS',capacity<1800?warn:live)
    },
    'LOCAL sensor'(){
      const counts=survey(330,236,5.4,376)
      divide(636);windows(668,90,66);contact(980,90,336,36)
      hline(668,180,648,hair)
      list(668,214,648,[...pairs(counts),['PICKETS','P '+picket(data.pickets[0])+'    S '+picket(data.pickets[1])]],50,23)
      if(data.local)localKeys()
      else foot('BOW LEFT','PASSIVE ARRAY')
    },
    sensor(){
      const counts=survey(452,242,6.4,402)
      divide(870);windows(900,90,72);contact(1260,90,336,44)
      hline(900,188,700,hair)
      pairs(counts).forEach((row,i)=>cells(900+i*240,200,200,[row],80,34))
      hline(900,290,700,hair)
      for(const [i,words] of ['PORT PICKET','STBD PICKET'].entries()){
        const t=data.pickets[i],x=900+i*360
        cells(x,302,320,[[words,picket(t),spread(t)]],80,32)
        meter(x,374,320,t/100,t===100?live:ivory)
      }
      foot('BOW LEFT   ·   PASSIVE ARRAY','ESCORT  '+formation[data.station].name.toUpperCase())
    },

    'BRIDGE DC'(){
      // Deck 1 from the survey, bow up. The plan follows the pressure paths,
      // including the short link between the port passage and the converter aisle.
      const [port,aft]=data.seals,cut=[54.3,59.5],place=bowUp(369.4,80,21.2,42.14,folded(cut))
      deckplan(p,place,['01-P13','01-C09','01-P07','01-P06','01-C03','01-C04','01-C05'])
      breakLines(p,place,cut)
      strong('BRIDGE',377,167,19,white,C);num('01-C09',377,187,12.5,legend,C)
      cap('CONVERTERS P',205,262,13,soft,C);num('01-P06',205,279,11.5,legend,C)
      cap('RELIEF',69,263,11.5,soft,C,50);num('01-P07',69,278,10.5,legend,C)
      num('01-C03',369.4,284,10.5,legend,C);along('01-P13',271,196,-pi/2,11.5,legend)
      cap('SPINE',404,344,13,soft)
      ;['watchP','watchS','passageP','plantP','alcoveP','splitFore','splitAft'].forEach((id,i)=>{
        // Balloons stand clear of the sills and answer the list by number.
        const [u,v]=door(p,place,id,data.seals[i])
        const [a,b]=[[271,148],[369.4,220],[271,226],[322,270],[122,270],[412,305],[412,379.3]][i]
        if(i>4)path([[u+14,v],[a,b]],line,1)
        balloon(p,i+1,a,b,data.seals[i]?warn:edge)
      })
      forward(p,54,96);graphicScale(p,44,402,21.2,5)
      divide(560)
      list(590,104,376,['BRIDGE PORT','BRIDGE AFT','PASSAGE','CONVERTERS P','RELIEF BRIDGE','SPINE FWD','SPINE AFT']
        .map((words,i)=>[words,...seal(data.seals[i])]),48,22,true)
      foot(data.phase?'AIR  '+(data.air?'ON':'OFF')+'   ·   LOCK  '+data.pressure+' kPa  '+data.phase:'01-C09   ·   CABIN PRESSURE',
        data.strike||(port||aft?'SHARED   ·   '+(port&&aft?'PORT + AFT':port?'PORT':'AFT'):'ISOLATED'),data.strike||port||aft?warn:live)
    },
    'COMMAND NET'(){
      plot(208,240);divide(392)
      Object.entries(channels).forEach(([id,words],i)=>{
        const x=424+138*i,on=data.voice===id
        strong(id,x,90,19,on?white:dim)
        say(words,x+46,91,13.5,on?soft:dim,'left',76)
        hline(x,108,122,on?live:hair,on?3:1)
      })
      list(424,150,542,[['CONN',data.officer.toUpperCase(),ivory],['ESCORT STATION',formation[data.station].name.toUpperCase()],
        ['PORT PICKET',picket(data.pickets[0]),spread(data.pickets[0])],['STBD PICKET',picket(data.pickets[1]),spread(data.pickets[1])],
        ['RELIEF BRIDGE SEAL',...seal(data.seal)]],56,23)
      foot('VOICE   ·   '+(data.voice||'BRG'),data.aux?'SIM AUX   '+data.aux:'PICKETS OUT   '+two(data.pickets.filter(t=>t===100).length)+' / 02',data.aux?white:live)
    },
    'LOOP P'(){
      // The sealed way round beds B3 and B4. Its shutters are measured, the air is not.
      const place=bowUp(455.8,84,26.5,49.95)
      deckplan(p,place,['01-P06','01-P07','01-P09','01-P08','01-C03','01-C04','01-C05'])
      for(const i of [2,3]){
        const {x:[near,far],s:[a,b]}=bay(i,0),[u,v]=place(far,a),[m,n]=place(near,b)
        hatch(u,v,m-u,n-v,12,hair);frame(u,v,m-u,n-v,line,1.2)
        box((u+m)/2-36,(v+n)/2-17,72,34,ink.glass)
        num('B'+(i+1)+'P',(u+m)/2,(v+n)/2,25,soft,C)
      }
      cap('CONVERTER AISLE',318,114,13,soft,C);cap('COOLING AISLE',318,402,13,soft,C)
      cap('RELIEF',80.4,107,12.5,soft,C,62);num('01-P07',80.4,123,11,legend,C)
      along('PORT BYPASS',217.5,262,-pi/2,12,soft,cap);along('SPINE',455.8,262,-pi/2,13,soft,cap)
      ;['splitFore','splitAft','northP','southP','alcoveP'].forEach((id,i)=>{
        const [u,v]=door(p,place,id,data.seals[i])
        const [a,b]=[[508,v],[508,v],[184,122],[184,402],[142,v]][i]
        if(i<2)path([[u+16,v],[a,b]],line,1)
        balloon(p,i+1,a,b,data.seals[i]?warn:edge)
      })
      forward(p,64,184);graphicScale(p,58,338,26.5,4)
      divide(560)
      list(590,116,376,['SPINE FWD','SPINE AFT','BYPASS FWD','BYPASS AFT','RELIEF BRIDGE']
        .map((words,i)=>[words,...seal(data.seals[i])]),62,24,true)
      foot('01-P07   ·   RELIEF BRIDGE',data.seals[4]?'PRESSURE SHARED':'PRESSURE ISOLATED',data.seals[4]?warn:live)
    },
    SIGNALS(){
      // Both cradles report to the receivers in 01-S12. The marks leave their
      // berths by the actual stroke. They are not hatches for crew.
      const place=bowLeft(272,240,4.7),[a,b]=middle(place,'01-S12')
      hull(p,place);stationScale(p,place,386)
      const state=t=>t===100?'DEPLOYED':t===0?'STOWED':t+'%'
      data.pickets.forEach((t,i)=>{
        const d=i?1:-1,[x,y]=place(17.06*d,41.93),out=y+d*.34*t,c=t===100?live:t?ivory:legend
        run([[a,b],[a,y],[x,y]],c,1.5,10,t===100?null:[5,4])
        if(t)path([[x,y],[x,out]],c,1.5)
        ring(x,out,7.5,c,1.7,t===100?live:ink.glass)
        cap(i?'STBD':'PORT',x-17,out,13,soft,R)
      })
      ring(a,b,6,ivory,1.5,ink.glass);ring(a,b,2.2,'',0,ivory)
      cap('01-S12',a+12,b-9,11.5,soft)
      divide(536)
      list(566,122,329,[['ESCORT',formation[data.station].name.toUpperCase()],
        ['PORT',state(data.pickets[0]),spread(data.pickets[0])],['STBD',state(data.pickets[1]),spread(data.pickets[1])],
        ['DEPLOYED',two(data.pickets.filter(t=>t===100).length)+' / 02']],66,22)
      foot('SIM AUX   ·   RELIEF 07',data.aux||'NO MESSAGE',data.aux?white:legend)
    },
    'DC DISPATCH'(){
      // Spine closures on the pressure plan, each with an enlarged detail.
      const place=bowLeft(284,206,5)
      hull(p,place)
      ;['splitFore','splitAft'].forEach((id,i)=>{
        const t=data.seals[i],c=t?warn:live,[x,y]=door(p,place,id,t),u=i?402:190
        ring(x,y,8,c,1.4);path([[x+(i?3:-3),y+8],[u,338]],line,1.1)
        doorDetail(p,u,378,40,id,t)
        strong(i?'AFT':'FWD',u+52,368,15,white);show(leaf(t),u+52,389,18,c)
      })
      divide(560)
      list(590,110,305,[['FWD SEAL',...seal(data.seals[0])],['AFT SEAL',...seal(data.seals[1])],
        ...(data.air==null?[]:[['AIR PLANT',data.air?'ON':'OFF',data.air?live:warn],['RECOVERY',data.recovery?'ON':'OFF',data.recovery?live:white],
          ['ISOLATIONS',String(data.offline),data.offline?warn:white]])],62,22)
      foot(data.d8?'DRILL   ·   '+(data.serial||'D8')+'  '+data.d8.toUpperCase()+'  '+data.fleet+'/6':'D1   ·   REPAIR BAY',
        data.strike||(data.phase?'LOCK  '+data.pressure+' kPa  '+data.phase:'PRESSURE BOUNDARIES'),data.strike?warn:legend)
    },
    'DC ROUTING'(){
      // Every service point at its own fitting. A tagged circuit stands out of
      // the field by shape, and the first three carry their names.
      const place=bowLeft(296,236,5.3),spot=a=>place(a.target[0],a.target[2]),tagged=data.tagged||[]
      hull(p,place);stationScale(p,place,380)
      for(const a of services){const [u,v]=spot(a);box(u-1.3,v-1.3,2.6,2.6,edge)}
      for(const [i,id] of ['splitFore','splitAft'].entries()){
        const [x,y]=door(p,place,id,data.seals[i]),c=data.seals[i]?warn:live
        ring(x,y,8,c,1.4);path([[x,y-8],[x,96]],line,1.1)
        cap(i?'AFT':'FWD',x+(i?5:-5),90,12.5,soft,i?'left':R)
      }
      for(const n of tagged){const [u,v]=spot(services[n]);ring(u,v,7.5,'',0,ink.glass);caution(u,v,6.5)}
      tagged.slice(0,3).forEach((n,i)=>{const [u,v]=spot(services[n]);balloon(p,i+1,u+15,v-9,warn)})
      cap(services.length+' SERVICE POINTS',34,90,12.5,legend)
      divide(570)
      list(600,104,366,[...data.seals.map((t,i)=>[i?'AFT SEAL':'FWD SEAL',...seal(t)]),
        ...(data.air==null?[]:[['ISOLATIONS',String(data.offline),data.offline?warn:white],
          ['AIR PLANT',data.air?'ON':'OFF',data.air?live:warn]])],50)
      if(data.tagged){
        hline(600,290,366,hair)
        cap('TAGGED',600,312,13,legend)
        if(!tagged.length)say('No circuit tagged',600,342,17,soft)
        tagged.slice(0,3).forEach((n,i)=>{
          balloon(p,i+1,609,340+29*i,warn)
          say(services[n].title,627,340+29*i,16,white,'left',339)
        })
        if(tagged.length>3)cap('+ '+(tagged.length-3)+' MORE',966,312,13,warn,R)
      }
      foot('D8 DRILL   ·   LIVE SEALS',data.phase?'LOCK  '+data.pressure+' kPa  '+data.phase:'REPAIR BAY')
    },
    OPTICAL(){
      // Three inputs across three outputs. A later route passes over an earlier
      // one, and each closed crosspoint has its own shape as well as its ink.
      const rows=[['PICKET P','CONN',live],['PICKET S','RELAY',ivory],['BONDED','ARCHIVE',soft]]
      const X=i=>440+200*i,Y=i=>124+84*i,out=386
      rows.forEach((_,i)=>{hline(200,Y(i),766,hair);vline(X(i),92,out-92,hair)})
      for(let i=0;i<3;i++)for(let j=0;j<3;j++)if(i!==j)ring(X(j),Y(i),3.4,line,1.2,ink.glass)
      rows.forEach(([from,to,c],i)=>{
        const t=data.pickets[i],way=[[200,Y(i)],[X(i),Y(i)],[X(i),out-10]]
        strong(from,34,Y(i)-9,20,white)
        cap(i===2?'MAIL':t===100?'FREE':t?'TRANSFER':'DOCKED',34,Y(i)+14,13,legend)
        run(way,ink.glass,9,0);run(way,c,2.2,0)
        arrow(X(i),out,0,1,c,11);ring(200,Y(i),4.5,c,1.7,ink.glass)
        const x=X(i),y=Y(i)
        if(i===0)ring(x,y,9,c,2.2,ink.glass)
        else if(i===1)path([[x-11,y],[x,y-11],[x+11,y],[x,y+11],[x-11,y]],c,2.2,ink.glass)
        else frame(x-8.5,y-8.5,17,17,c,2.2,ink.glass)
        ring(x,y,3,'',0,c)
        strong(to,x,410,18,white,C)
      })
      foot('OPTICAL MATRIX   ·   03 ROUTES',formation[data.station].name.toUpperCase())
    },

    WATCH(){
      const x=206,y=250,minute=data?.minute??0,shift=Math.floor(minute/480),crew=data?.crew??10
      const at=(m,r)=>{const a=m*tau/1440;return [x+r*Math.sin(a),y-r*Math.cos(a)]}
      for(let j=0;j<144;j++){
        const hour=j%6===0,four=j%24===0
        path([at(10*j,120),at(10*j,four?107:hour?111:116)],four?soft:hour?edge:line,four?1.7:1)
      }
      // The current watch is a solid run as far as the hand, then an outline.
      const from=480*shift*tau/1440-pi/2,now=minute*tau/1440-pi/2
      for(let j=0;j<3;j++)arc(x,y,97,(480*j+6)*tau/1440-pi/2,(480*j+474)*tau/1440-pi/2,j===shift?live:hair,j===shift?1.4:1)
      if(minute%480)arc(x,y,97,from+.02,Math.max(from+.02,now),live,7)
      for(let t=0;t<24;t+=4){const [u,v]=at(60*t,137);num(two(t),u,v,t%8?13:17,t%8?legend:soft,C)}
      path([at(minute,84),at(minute,126)],white,2)
      cap('WATCH '+two(shift+1),x,y-31,14,legend,C);display(two(Math.floor(minute/60))+':'+two(minute%60),x,y+4,46,white,C)
      divide(392)
      if(crew===10)['BELL / COSTA / CHEN','PARK / ADEYEMI / SEN','OKORO / VARGA / VALE'].forEach((names,j)=>{
        const t=132+j*92,own=j===shift
        if(own)box(424,t-19,3,38,live)
        num(two(8*j)+' – '+two(8*j+8),442,t,22,own?white:legend);strong(names,586,t,23,own?white:legend,'left',448)
        if(j<2)hline(442,t+46,592,hair)
      })
      else list(442,146,592,[['CREW',two(crew)],['ORDER',crew===8?'RESTRICTED':'FERRY ONLY',warn],['ON WATCH','02']],84,26)
      foot('MESS   ·   FIVE PLACES'+(data?.served?'   ·   DRILL  '+data.served+'/10':''),'RELIEF   '+two((shift+1)*8%24)+':00')
    },
    LIBRARY(){
      // A timer and three cues are all this desk has to report. No level, and
      // so no trace.
      const gone=data?.seconds>0?30-data.seconds:0,x=41,w=536
      heading('LAST DEPARTURE',x,112,32,ivory);cap('PELAGOS',x,148,16,legend)
      cap('ELAPSED',x,206,13.5,legend);figure(two(gone),x,242,50,'s',running()?white:soft)
      cap('REMAINING',x+300,206,13.5,legend);figure(two(data?.seconds||0),x+300,242,50,'s',running()?white:soft)
      box(x,306,w,9,hair)
      if(gone)box(x,306,w*gone/30,9,running()?live:warn)
      graticule(x,318,w,6,5,11)
      vline(x+w*gone/30,294,36,ivory,2);path([[x+w*gone/30-6,286],[x+w*gone/30+6,286],[x+w*gone/30,295]],'',0,ivory)
      for(let t=0;t<=30;t+=5)num(t,x+w*t/30,348,14,legend,t?t<30?C:R:'left')
      divide(606)
      list(640,136,394,[['01','MERIDIAN'],['02','CALDERA'],['03','PELAGOS',live]],84,25)
      foot('ARCHIVE DEMO   ·   RACK SOUND',running()?two(30-data.seconds)+' / 30 s':'CUE   03')
    },
    LOAD(){
      const profile=[.2,.3,.4,.5,.5,.85,.85,.85,.42,.42,.85,.85,.85,.42,.42,.85,.85,.85,.40,.28,.18]
      cap('CADENCE TARGET',41,100,tiny,legend);figure('72',41,146,66,'rpm',ivory)
      hline(41,212,290,hair)
      cap('RESISTANCE TARGET',41,240,tiny,legend);figure('120',41,286,66,'W',ivory)
      divide(366)
      // One continuous step line. The section already ridden fills beneath it.
      const x=412,w=604,low=366,tall=270,step=w/profile.length,gone=data?.seconds>0?30-data.seconds:0
      hatch(x,low-tall*.85,w,tall*.85,8,ink.faint)
      profile.forEach((k,j)=>{
        box(x+j*step,low-tall*.85-1,step+.5,tall*(.85-k)+1,ink.glass)
        const part=Math.max(0,Math.min(1,gone/30*profile.length-j))
        if(part)box(x+j*step,low-tall*k,step*part,tall*k,'#1c4a43')
      })
      for(let i=1;i<=4;i++)hline(x,low-tall*i/4,w,hair)
      path(profile.flatMap((k,j)=>[[x+j*step,low-tall*k],[x+(j+1)*step,low-tall*k]]),ivory,2)
      hline(x,low,w,edge)
      graticule(x,low+3,w,3,10,10)
      if(gone)vline(x+w*gone/30,low-tall-8,tall+8,live,2)
      for(let j=0;j<4;j++)num(j*10+(j===3?' s':''),x+j*w/3,394,14,legend,j?j<3?C:R:'left')
      foot('INTERVAL DEMO   ·   TARGET PROFILE','30 s')
    },
    MEDICAL(){
      // The couch is fixed. Both heads run along it together during the cycle.
      const on=running(),mode=on?'SCAN':'IDLE',gone=data?.seconds>0?30-data.seconds:0,shift=gone/30*96
      const low=268
      hline(56,126,452,edge,1.6);hline(56,133,452,line)
      for(let i=0;i<=18;i++)vline(66+24*i,133,4,line)
      path([[70,low],[472,low],[496,low-20],[500,low-14],[478,low+14],[70,low+14],[70,low]],edge,1.4,ink.well)
      path([[86,low-9],[462,low-9],[474,low],[86,low],[86,low-9]],line,1.1,'#15252c')
      path([[150,low+14],[168,low+92],[404,low+92],[422,low+14]],line,1.2)
      hline(140,low+92,292,edge,1.6);hatch(140,low+93,292,7,7,line)
      for(const [d,words] of [[0,'A'],[1,'B']]){
        const x=136+182*d+shift,c=on?live:edge
        frame(x-25,140,50,46,c,1.5,ink.well);frame(x-25,low+22,50,30,c,1.5,ink.well)
        vline(x-34,140,low-88,line,1.4);vline(x+34,140,low-88,line,1.4)
        for(let i=-2;i<=2;i++){
          vline(x+8*i,178,8,on?live:line,1.6)
          if(on)path([[x+8*i,188],[x+8*i,low+20]],live,1,'',[3,5])
        }
        strong(words,x,160,18,white,C)
      }
      divide(560)
      list(600,118,366,[['HEAD A',mode,on?live:white],['HEAD B',mode,on?live:white],['TABLE','FIXED'],['SCAN',on?'ON':'OFF',on?live:white]],66,25)
      foot('AUTODOCTOR DEMO   ·   TWIN ARRAY','SCAN CYCLE   30 s')
    },
    DEPOSITION(){
      const x=286,y=250,count=data?.done?12:data?.seconds?Math.floor((30-data.seconds)*.4):0
      const at=(r,t)=>[x+r*Math.sin(t),y-r*Math.cos(t)],lean=r=>.36*((r-46)/92)**1.35
      ring(x,y,138,edge,1.4);ring(x,y,143,hair,1);ring(x,y,46,edge,1.4,ink.well);ring(x,y,27,edge,1.4,ink.glass)
      for(const a of [0,pi/2])path([at(-160,a),at(160,a)],line,1,'',[14,4,3,4])
      const radii=[46,64,82,100,119,138]
      for(let i=0;i<12;i++){
        const a=i*pi/6,built=i<count
        const vane=[...radii.map(r=>at(r,a+lean(r))),...radii.map(r=>at(r,a+lean(r)+(r<100?6:4)/r)).reverse()]
        path([...vane,vane[0]],built?live:dim,built?1.5:1.1,built?'#1a4740':'',built?null:[5,4])
        num(i+1,...at(154,a+.36),12,built?soft:legend,C)
        if(running()&&i===count){ring(...at(138,a+.36),7,ivory,1.7,ink.glass);ring(...at(138,a+.36),2.4,'',0,ivory)}
      }
      divide(560)
      list(600,118,366,[['PART','IMPELLER'],['VANES',two(count)+' / 12'],['BLANK',String(data?.stock??1)],['NEXT',data?.done?'INSPECT':'INDEX']],66,25)
      foot('BUILD DRILL   ·   IMPELLER','AXIS   Z')
    },
    SPINDLE(){
      // Half section on the turning axis: outside above, cut metal below.
      const outline=[[40,84],[103,84],[123,47],[181,47],[196,28],[440,28],[462,47],[513,47],[535,30],[569,30]],y=246
      const upper=outline.map(([x,r])=>[x,y-r]),lower=outline.map(([x,r])=>[x,y+r])
      path([...upper,...lower.slice().reverse(),upper[0]],'',0,ink.well)
      ctx.save();ctx.beginPath()
      for(const [x,v] of [[40,y],...lower,[569,y]])ctx.lineTo(x,v)
      ctx.clip();hatch(40,y,530,86,8,line);ctx.restore()
      path([...upper,...lower.slice().reverse(),upper[0]],edge,1.5)
      for(const [x,r] of outline.slice(1,-1))vline(x,y-r,r,line)
      // Two of the chuck jaws on the outside diameter, then the tail centre.
      for(const d of [-1,1]){
        const v=d<0?y-112:y+84
        frame(32,v,46,28,edge,1.4,'#1b282f')
        for(const q of [7,14,21])hline(36,v+q,38,line)
      }
      path([[569,y-9],[590,y],[569,y+9],[569,y-9]],edge,1.4,'#1b282f')
      path([[18,y],[604,y]],soft,1,'',[18,5,4,5])
      const t=data?.seconds?(30-data.seconds)*7:data?.done?210:0,tip=212+t,c=running()?live:legend
      if(t)hline(212,y-28,t,live,2.6)
      path([[tip-15,y-64],[tip+9,y-64],[tip,y-30],[tip-15,y-64]],c,1.5,running()?'#1f5a50':ink.well)
      frame(tip-19,y-96,32,32,edge,1.3,ink.well)
      hline(212,y-122,206,ivory,1.5);arrow(430,y-122,1,0,ivory,11);cap('+ Z',196,y-122,13,legend,R)
      across(212,422,y+124,'FINISH PASS',12.5)
      divide(616)
      list(640,118,326,[['CHUCK','LEFT'],['AXIAL FEED','+ Z'],['BLANK',String(data?.stock??1)],['PINS',data?.done?'02':'—',data?.done?live:white]],66,25)
      foot('D8 DRILL   ·   TURNING','PIN PAIR')
    },
    '01 CHASSIS'(){
      // Plan of the frame between its four stops. They close on the corners
      // once it is square, and the two diagonals then agree.
      const x=284,y=250,ok=data?.chassis,gap=ok?0:9
      for(const d of [-1,1]){
        path([[x-176,y-88*d],[x+176,y+88*d]],ok?live:line,1.2,'',[11,4,3,4])
        frame(x-176,y+88*d-14,352,28,edge,1.5,ink.well)
        for(const q of [-8,8])hline(x-176,y+88*d+q,352,line)
        for(let i=-4;i<=4;i++)ring(x+38*i,y+88*d,3.6,line,1.1,ink.glass)
        for(const q of [-1,1]){
          const u=x+q*(176+gap),v=y+d*(102+gap)
          path([[u+q*3,v-30*d],[u+q*3,v+3*d],[u-q*30,v+3*d]],ivory,3.2)
          ring(u+q*17,v+17*d,5.5,edge,1.3,ink.glass);path([[u+q*5,v+5*d],[u+q*13,v+13*d]],edge,1.4)
        }
      }
      for(const q of [-128,0,128]){
        frame(x+q-9,y-74,18,148,edge,1.4,ink.well);vline(x+q,y-74,148,line)
        for(const d of [-1,1])ring(x+q,y+66*d,2.6,line,1.1,ink.glass)
      }
      path([[x-206,y],[x+206,y]],line,1,'',[16,4,3,4])
      box(x-34,y-14,68,28,ink.glass);frame(x-34,y-14,68,28,ok?live:line,1.2)
      strong(ok?'A = B':'A  /  B',x,y,16,ok?live:legend,C)
      divide(560)
      list(600,118,366,[['FRAME KITS',String(data?.frame??1)],['RAILS','02'],['STOPS','04'],['SQUARE',ok?'PASS':'CHECK',ok?live:white]],66,25)
      foot('D8 DRILL   ·   01 OF 03',ok?'SQUARED':'RECOVER TRACK')
    },
    '03 LINK'(){
      // Cassette, optical pair and loopback plug. Transmit returns as receive
      // only through a fitted kit.
      const ok=data?.link,charge=data?.charge||0,tx=168,rx=244
      frame(44,124,142,166,edge,1.5,ink.well);frame(56,136,102,142,line,1.1,'#0e1b20')
      for(let i=0;i<4;i++){frame(66+(i%2)*46,148+(i>>1)*44,34,30,line,1.1);for(let n=0;n<4;n++)hline(62+(i%2)*46,153+(i>>1)*44+6*n,4,edge)}
      hline(66,248,78,line);hline(66,256,78,line);hline(66,264,52,line)
      for(let i=0;i<12;i++)box(166,137+12*i,14,6,ok?'#b08c56':line)
      for(const [v,c] of [[tx,live],[rx,ivory]]){
        const dash=ok?null:[6,5]
        run([[186,v],[322,v]],ok?c:dim,2,0,dash)
        box(258,v-9,34,18,ink.glass);frame(258,v-7,ok?34:13,14,edge,1.3,ink.well)
        if(!ok)frame(279,v-7,13,14,edge,1.3,ink.well)
      }
      frame(322,136,76,140,edge,1.5,ink.well)
      for(const v of [tx,rx]){ring(360,v,18,edge,1.4,ink.glass);ring(360,v,8,ok?v===tx?live:ivory:line,1.6)}
      run([[398,tx],[472,tx],[472,rx],[398,rx]],ok?soft:dim,2,38,ok?null:[6,5])
      arrow(240,tx,1,0,ok?live:dim,10);arrow(206,rx,-1,0,ok?ivory:dim,10)
      cap('TX',212,tx-20,13,legend);cap('RX',212,rx+20,13,legend);cap('LOOPBACK',490,(tx+rx)/2,12.5,legend,'left',66)
      cap('CASSETTE',115,306,12.5,legend,C);cap('OPTICS',360,292,12.5,legend,C)
      cap('CHARGE',44,352,13.5,legend);total(charge,506,350,24,'%')
      meter(44,378,462,charge/100,charge===100?live:ivory)
      divide(566)
      list(600,118,366,[['KITS',String(data?.kits??1)],['OPTICS',ok?'FITTED':'WAIT',ok?live:white],
        ['LOOPBACK',ok?'PASS':'WAIT',ok?live:white],['CHARGE',charge+'%']],66,25)
      foot('D8 DRILL   ·   03 OF 03',data?.serial||(ok?'TEST UNDER LOAD':'FIT CONTROL KIT'))
    }
  }
  const face=feed?bed:plantIds.includes(key)?plantFace:key==='HP'||key==='HS'?store:
    key.startsWith('REHEAT ')?reheat:key==='D3 PLAN'||key==='D2 PLAN'?directory:key==='02 DRIVE'||key==='ROLLER'?track:
    faces[local&&!desk&&W===1350?'LOCAL '+key:key]
  return next=>{data=next;glass();face?.()}
}
