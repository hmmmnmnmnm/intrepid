import {spans as beds,load} from './plant.js'
import {treating} from './water.js'
import {rollerReading} from './crew.js'
import {reliefRows} from './relief.js'
import {watchReading,relief} from './command-watch.js'
// A screen samples physical state at its own displayed precision. Only the
// static plate exporter runs without the operating system and uses the study.
import {bridgeState, stations as formation, loads, banks, pickets} from './orders.js'
import {bridgeField,plotScale,chartPlan} from './bridge.js'
import {project} from './endurance.js'
import {serviceReport} from './service-state.js'
import {CanvasTexture, SRGBColorSpace} from 'three'
import spec from './ship.json' with {type:'json'}

const ivory='#ffe4ad', white='#f2f5ed', green='#6ef3dc', gold='#ffad52',
      quiet='#97bfca', trace='#467583', line='#294956', dark='#08141c'
const pi=Math.PI, tau=2*pi
const two=i=>String(i).padStart(2,'0')
const degrees=a=>String((Math.round(a)+360)%360).padStart(3,'0')+'°'
const hatch=v=>v===0?'SEALED':v===100?'OPEN':v+'%'
const picket=p=>p===100?'OUT':p?p+'%':'ABOARD'
const stations={
  pilot:['01','HELM','ATTITUDE','INERTIAL'],
  navigation:['02','NAVIGATION','TRANSITION PLAN','REVIEW'],
  captain:['03','COMMAND','COMMON PLOT','SOLO'],
  systems:['04','ENGINEERING','LOAD STUDY','WATCH'],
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

// Plan outline reduced from the measured hull projection. Origin at the
// fixed rail muzzles. The tip of each torch aft is at station 96.
const edge=[[1,0],[1,2.8],[0,2.8],[0,9],[12,11.5],[32.3,15.5],[32.5,17],
  [42,19],[51,19],[68.3,22],[72.3,22],[78,19.1],[94,17.6],[96,16.9],[96,7],
  [90,6.5],[90.5,6],[90.5,0]]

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
  return out
}

// Refresh live stations when the measured state changes. Keep quantized
// travel distinct from the end stops, including the last fraction of a stroke.
function travel(progress=0){
  return progress===0?0:progress===1?100:Math.max(1,Math.min(99,Math.round(progress*100)))
}
const plantIds=['FP','FS','AP','AS']
const trackers=spec.hull.filter(t=>t.kind==='tracker')
const beams=spec.hull.filter(t=>t.kind==='beam'),rails=spec.hull.filter(t=>t.kind==='rail')
const online=(fittings,os)=>fittings.reduce((n,t)=>n+Number(!os.isolated[t.station]),0)
const spine=['splitFore','splitAft'].map(id=>{
  const {rect}=spec.gates[id]
  return (rect[1]+rect[3])/2-48
})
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
        stock:beds.map((_,i)=>['P','S'].map(side=>Number(os.stock['B'+(i+1)+side].toFixed(3))))}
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

export function instrument(id,system,state){
  const key=id.trim().replace(/\s+/g,' ')
  const local=system==='relief'||key==='RELIEF HELM'
  const source=key==='RELIEF HELM'?'reliefFlight':
    local&&key==='operations'?'battleDefence':local&&key==='navigation'?'battleNav':key
  const feed=/^FEED ([1-7])$/.exec(key)
  const bridge=Object.hasOwn(stations,key)&&key===key.toLowerCase()
  const W=bridge?1350:1110, H=500
  // A smaller Bridge pane doubles the sampling density per metre.
  // Keep the plate coordinates and the Relief bridge glass unchanged.
  const density=bridge&&!local?1.6:1
  const canvas=document.createElement('canvas')
  canvas.width=W*density;canvas.height=H*density
  const ctx=canvas.getContext('2d')
  const paint=data=>{
    ctx.setTransform(density,0,0,density,0,0)
    draw(ctx,key,feed,data,local,W,H)
  }
  function sample(s){
    const data=reading(source,s)
    if(data&&s?.os?.bridge){
      if(bridge&&!local)data.field=bridgeField(s,key)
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
  let signature=JSON.stringify(initial)
  paint(initial)
  const texture=new CanvasTexture(canvas)
  if(initial||feed||cycles.has(key)||key==='WATCH')texture.updateWatch=state=>{
    const next=sample(state),id=JSON.stringify(next)
    if(signature===id)return
    signature=id
    paint(next)
    texture.needsUpdate=true
  }
  texture.name='Vigilant • '+key
  texture.colorSpace=SRGBColorSpace
  texture.anisotropy=8
  return texture
}

function draw(ctx,key,feed,data,local,W,H){
  const [slot,name,group,defaultStatus]=feed?[two(+feed[1]),'BED FEED','FLOODED LINER','LOAD PLAN']:
    local&&key==='operations'?['08','CLOSE DEFENCE','LOCAL CONTROL']:
    local&&key==='navigation'?['07','NAVIGATION','LOCAL COURSE']:
    local&&key==='sensor'?['08','SENSORS','LOCAL TRACKS']:stations[key]
  const box=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
  function stroke(points,c=trace,r=3,fill='',dash=[]){
    ctx.beginPath()
    for(const [x,y] of points)ctx.lineTo(x,y)
    if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill()}
    if(c){ctx.strokeStyle=c;ctx.lineWidth=r;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([])}
  }
  function arc(x,y,a,b,c=trace,w=2,start=0,end=tau,fill=''){
    ctx.beginPath();ctx.ellipse(x,y,a,b,0,start,end)
    if(fill){ctx.fillStyle=fill;ctx.fill()}
    ctx.lineWidth=w;ctx.strokeStyle=c;ctx.stroke()
  }
  const ring=(x,y,r,c,w=3,fill)=>arc(x,y,r,r,c,w,0,tau,fill)
  function text(s,x,y,size=26,c=white,align='left',mono=false){
    ctx.font=mono?'bold '+size+'px Menlo,Consolas,monospace':'600 '+size+'px Arial,Helvetica,sans-serif'
    ctx.textBaseline='middle';ctx.textAlign=align;ctx.fillStyle=c
    ctx.fillText(s,x,y)
    return ctx.measureText(s).width
  }
  const mid=(s,x,y,size,c,mono)=>text(s,x,y,size,c,'center',mono)
  const end=(s,x,y,size,c,mono)=>text(s,x,y,size,c,'right',mono)
  function mark(x,y,c=green,d=8){stroke([[x-d,y],[x,y-d],[x+d,y],[x,y+d]],c,3,dark)}
  function grid(x,y,w,h,pitch=48){
    for(let u=x;u<=x+w;u+=pitch)box(u,y,1.3,h,line)
    for(let v=y;v<=y+h;v+=pitch)box(x,v,w,1.3,line)
  }
  function datum(x,y,k,v,u,c=white,size=65){
    text(k,x,y,24,quiet)
    const w=text(v,x-2,y+59,size,c,'left',true)
    if(u)text(u,x+w+10,y+68,28,c)
  }
  function list(x,y,w,rows,h=61){
    rows.forEach(([k,v,c],i)=>{
      const t=y+i*h
      // Keep each value close to its legend on the curved Bridge displays.
      if(!local && ['operations','navigation','sensor','pilot'].includes(key)){
        box(x-3,t-h/2+2,w+4,h-4,i%2?'#0d242f':'#102d36')
        box(x-3,t-14,3,28,c||trace)
        const labelWidth=text(k,x+9,t+2,24,quiet)
        text(v,x+labelWidth+24,t+2,27,c||white,'left',true)
        return
      }
      box(x,t-h/2,w,2,line)
      text(k,x,t+2,24,quiet)
      end(v,x+w,t+2,27,c||white,true)
    })
  }
  function localKeys(){
    const row=reliefRows[key],width=W/row.length
    row.forEach(([id,label],i)=>{
      const pressed=data.local[id]===true
      box(i*width+3,426,width-6,69,pressed?'#236459':id==='coast'?'#642e22':'#243f48')
      box(i*width+3,426,width-6,4,pressed?green:gold)
      mid(label,i*width+width/2,463,width>150?30:24,pressed?white:ivory,true)
    })
  }
  function foot(left,right,ink=green){
    box(31,427,W-62,2,trace)
    // Keep the watch officer's selected control on the bottom line.
    if(data?.service){
      ctx.save()
      ctx.font='bold 21px Menlo,Consolas,monospace'
      ctx.textBaseline='middle';ctx.textAlign='left';ctx.fillStyle=gold
      ctx.fillText(data.service,35,445,W-70)
      ctx.restore()
      ctx.save()
      ctx.translate(0,13)
    }
    if(data?.field){
      ctx.save();ctx.beginPath();ctx.rect(31,432,W*.53,60);ctx.clip()
      ctx.font='bold 24px Menlo,Consolas,monospace'
      ctx.textBaseline='middle';ctx.textAlign='left';ctx.fillStyle=green
      ctx.fillText(data.field.toUpperCase(),35,463,W*.52)
      ctx.restore()
    }else text(left,35,463,24,ivory)
    end(right,W-34,463,24,ink,true)
    if(data?.service)ctx.restore()
  }
  // The opening follows actual door travel. Even a partial stroke
  // breaks the pressure boundary. No simulated gauge reading is implied.
  function gate(x,y,t,vertical=false){
    box(x-12,y-12,24,24,dark)
    const gap=t*.14,c=t?gold:green
    for(const d of [-1,1]){
      const point=v=>vertical?[x,y+d*v]:[x+d*v,y]
      stroke([point(gap),point(16)],c,6)
      stroke([point(16),point(20)],ivory,4)
    }
  }
  function meter(x,y,w,value,c,count=20){
    for(let i=0;i<count;i++){
      const step=w/count,fill=Math.max(0,Math.min(1,count*value/100-i))
      box(x+i*step,y,step-3,14,line)
      if(fill)box(x+i*step,y,fill*(step-3),14,c)
    }
  }
  // Body-relative plan. Range includes the vertical separation, while the
  // display scales only the horizontal components of the escort order.
  function plot(x,y){
    const {offset}=formation[data.station]
    const step=data.scale||(offset&&Math.hypot(offset[0],offset[2])>75?100:25)
    grid(x-156,y-135,312,270,26)
    for(const r of [42,84,126])ring(x,y,r,trace,2)
    for(let i=0;i<72;i++){
      const point=r=>[x+r*Math.sin(i*pi/36),y-r*Math.cos(i*pi/36)]
      stroke([point(127),point(i%6?132:140)],i%6?quiet:ivory,i%6?1.5:3)
    }
    // Picket marks on the small repeaters are link indicators. The command
    // plot carries only contacts with a scaled plan position.
    if(key!=='captain'&&!data.duration)for(const d of [-1,1]){
      const p=data.pickets[d<0?0:1]
      const u=x+d*(29+.34*p)
      stroke([[x+d*14,y],[u,y]],trace,2)
      ring(u,y,6,p===100?green:p?gold:quiet,3,dark)
    }
    if(offset){
      const [dx,,dz]=offset,scale=42/step,dist=Math.hypot(dx,dz)
      const f=Math.min(scale,126/Math.max(1,dist)),u=x+dx*f,v=y+dz*f
      stroke([[x,y],[u,v]],ivory,3,'',[7,5])
      ring(u,v,14,gold,2)
      mark(u,v,ivory,11)
      const bearing=Math.atan2(dx,-dz)*180/pi
      mid((f<scale?'OFF SCALE   ':'SC-07   ')+degrees(bearing)+'   /   '+Math.hypot(...offset).toFixed(1)+' m',x,400,22,ivory,true)
    }else mid('SOLO    /    BOW UP',x,400,22,quiet,true)
    stroke([[x,y-29],[x-16,y+19],[x,y+12],[x+16,y+19]],green,3,'#28656a')
    mid('VIGILANT',x,y-59,21,green)
    if(key==='captain'||data.duration)mid(step+' m / DIV',x,y+65,22,ivory,true)
  }
  function ship(x,y,f){
    const side=d=>edge.map(([s,u])=>[x+(s-48)*f,y+u*d*f])
    stroke([...side(1),...side(-1).reverse()],green,3,'#0e303b')
    for(const d of [-1,1]){
      const X=s=>x+(s-48)*f,Y=u=>y+u*d*f
      stroke([[X(0),Y(5.9)],[X(29),Y(5.9)]],trace,3)
      stroke([[X(34),Y(10)],[X(42),Y(13)],[X(72),Y(14)],[X(81),Y(10)],[X(94),Y(10)]],trace,2)
      for(const s of [45.1,56.65,66.6])box(X(s-4.2),Math.min(Y(2),Y(7.8)),8.4*f,5.8*f,'#325865')
      box(X(81),Math.min(Y(9),Y(15)),13*f,6*f,'#254c59')
      stroke([[X(96),Y(8)],[X(96),Y(16)]],ivory,4)
    }
    stroke([[x-44*f,y],[x+40*f,y]],quiet,2)
  }
  const ref=data?.environment?.toUpperCase()
  const running=data?.seconds>0&&!data.paused
  const status=data?.done?'COMPLETE':data?.seconds!=null?(running?'RUN  '+two(data.seconds)+' s':data.paused?'HOLD  '+two(data.seconds)+' s':'IDLE'):
    data?.units?(key==='systems'?data.drive:data.units[plantIds.indexOf(key)]?'ONLINE':'ISOLATED'):
    data?.loop!=null?(data.loop?'ONLINE':'ISOLATED'):
    feed&&data?'P '+(data.port?'OPEN':'SHUT')+'   S '+(data.stbd?'OPEN':'SHUT'):
    data?.load?loads[data.load].toUpperCase():
    key==='captain'?formation[data.station].name.toUpperCase():
    key==='navigation'?(local?'INERTIAL':ref==='WARP'?'IN TRANSIT':'PLAN'):
    key==='operations'?(data.blocked?'ISOLATED':data.battery===100?(data.trained<16?'PARTIAL':'TRAINED'):data.battery?'TRAINING':'PARKED'):
    key==='sensor'?'ARRAY':data?.drive||defaultStatus
  const warning=status==='ISOLATED'||status==='PARTIAL'||status==='SHUT DOWN'||data?.paused||feed&&data&&(!data.port||!data.stbd)
  const field=ctx.createLinearGradient(0,0,W,H)
  field.addColorStop(0,'#102832');field.addColorStop(.44,dark);field.addColorStop(1,'#0c2029')
  box(0,0,W,H,field)
  const accent=local?gold:key==='operations'?'#ff915c':key==='sensor'?'#92c6ff':key==='captain'?ivory:green
  box(0,0,W,78,local?'#382622':'#122f3a')
  stroke([[20,72],[20,9],[109,9],[109,53],[90,72]],accent,1,accent)
  mid(slot,62,43,41,dark,true)
  const release=data?.refusal==='ON WATCH'?'STANDBY':data?.refusal==='HOLD'?'HOLD':'LOCKED'
  const width=text(name,133,45,40,ivory)
  if(data?.watch){
    const w=data.watch,right=key==='captain'?630:W-262,x=163+width
    const line=(msg,y,c,size=23)=>{
      ctx.font='bold '+size+'px Menlo,Consolas,monospace'
      ctx.textBaseline='middle';ctx.textAlign='left';ctx.fillStyle=c
      ctx.fillText(msg.toUpperCase(),x,y,right-x)
    }
    line('CONN · '+w.conn+(key==='RELIEF HELM'?'   SET '+data.local.setting+' g':
      key==='pilot'&&w.alarm&&(w.casualty||w.repair)?'   '+w.medical:''),24,ivory)
    if(w.alarm)line(w.alarm,55,gold)
    else if(key==='pilot')line('MEDICAL · '+w.medical,55,w.casualty?gold:green)
    else if(key==='RELIEF HELM')line(data.power+' / '+data.capacity+' GW   COOL '+data.surplus+' MW   HEAT '+data.heat+'%',55,data.heat>=80||data.surplus<0?gold:green)
    else if(key==='sensor')line((data.contact==='NO SIGNAL'?'':data.local.track?'TRACK ':'SCAN ')+data.contact+(data.local.ack?' · REPORTED':''),55,green)
    else if(key==='navigation')line('07 '+(data.local.park?'READY':'OPEN')+'    08 '+(data.local.adeyemi?'READY':'OPEN'),55,green)
    else line(group,55,quiet)
  }else text(data?.units&&key==='systems'?'COMMON BUS':group,163+width,46,24,quiet)
  if(key==='captain'){
    box(650,14,386,51,release==='STANDBY'?'#143d46':'#463126')
    mid('LR RELEASE  /  '+release,843,41,26,release==='STANDBY'?green:gold,true)
  }
  end(status,W-68,45,27,warning?gold:green,true)
  box(W-49,32,15,23,warning?gold:green)
  box(20,78,W-40,2,trace);box(20,78,89,4,accent)

  if(key==='BRIDGE DC'){
    // Deck 1, bow up. The diagram follows the pressure paths, including
    // the short link between the port passage and the converter aisle.
    const [port,aft,passage,plant,relief,forward,after]=data.seals
    grid(36,105,518,299,32)
    const route=points=>stroke(points,trace,14)
    route([[361,108],[361,127],[224,127],[224,300],[537,300]])
    route([[224,202],[294,202]])
    route([[390,239],[390,402]])
    route([[137,300],[224,300]])
    function room(x,y,w,h,title,code){
      stroke([[x,y],[x+w,y],[x+w,y+h],[x,y+h]],quiet,3,'#133744')
      mid(title,x+w/2,y+h/2-14,26,ivory)
      mid(code,x+w/2,y+h/2+16,21,quiet,true)
    }
    room(294,155,192,97,'BRIDGE','01-C09')
    room(46,254,132,92,'RELIEF','01-P07')
    gate(294,202,port,true);gate(390,252,aft)
    gate(224,269,passage);gate(314,300,plant,true)
    gate(178,300,relief,true);gate(390,330,forward);gate(390,388,after)
    mid('PORT',129,129,22,quiet);mid('AFT',457,275,21,quiet)
    mid('SPINE',468,360,22,quiet)
    list(591,119,481,['BRIDGE PORT','BRIDGE AFT','PASSAGE','CONVERTERS P','RELIEF BRIDGE','SPINE FWD','SPINE AFT']
      .map((title,i)=>[title,hatch(data.seals[i]),data.seals[i]?gold:green]),45)
    foot(data.phase?'AIR  '+(data.air?'ON':'OFF')+'    /    LOCK   '+data.pressure+' kPa    '+data.phase:'01-C09    /    CABIN PRESSURE',
      port||aft?'SHARED    /    '+(port&&aft?'PORT + AFT':port?'PORT':'AFT'):'ISOLATED',port||aft?gold:green)
  }else if(key==='COMMAND NET'){
    plot(233,238)
    const [port,stbd]=data.pickets
    const color=p=>p===100?green:p?gold:quiet
    list(462,131,610,[['CONN',data.officer.toUpperCase(),ivory],
      ['ESCORT STATION',formation[data.station].name.toUpperCase()],
      ['PORT PICKET',picket(port),color(port)],['STBD PICKET',picket(stbd),color(stbd)],
      ['RELIEF BRIDGE SEAL',hatch(data.seal),data.seal?gold:green]],61)
    foot('VOICE  /  '+(data.voice||'BRG'),data.aux?'SIM AUX  '+data.aux:'PICKETS OUT   '+two(data.pickets.filter(p=>p===100).length)+' / 02')
  }else if(key==='pilot'||key==='RELIEF HELM'){
    const main=key==='pilot',x=W/2,y=262,r=142
    const {heading,pitch,bank}=data
    datum(38,133,'PITCH',pitch+'°','',green)
    datum(38,286,'BANK',bank+'°','',ivory)
    if(data.water)text('H2O '+data.water+'   GREY '+data.grey+' L',38,401,19,data.treating?green:gold)
    datum(W-299,133,'HEADING',degrees(heading),'',ivory)
    const centre=W-168
    for(let a=-21;a<=21;a++){
      const x=centre+6*a,angle=(heading+a+360)%360
      box(x,244,angle%5?1.5:3,angle%5?10:22,angle%5?trace:quiet)
      if(!(angle%10))mid(degrees(angle).slice(0,3),x,286,21,quiet,true)
    }
    stroke([[centre-10,235],[centre,250],[centre+10,235]],gold,2,gold)
    if(main&&!data.drive)list(W-299,341,258,[['PITCH',pitch>0?'UP':pitch<0?'DOWN':'LEVEL'],['BANK',bank>0?'RIGHT':bank<0?'LEFT':'LEVEL']],49)
    else list(W-316,341,277,[['THRUST',data.thrust+' MN',ivory],['PROP',data.left+' t',Number(data.left)<240?gold:green]],49)
    ctx.save()
    ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.clip()
    ctx.translate(x,y);ctx.rotate(-bank*pi/180);ctx.translate(-x,-y+pitch*5.2)
    const sky=ctx.createLinearGradient(0,y-r,0,y+r)
    sky.addColorStop(0,'#16404f');sky.addColorStop(.5,'#26606d');sky.addColorStop(.501,'#382d28');sky.addColorStop(1,'#201f22')
    box(x-r,y-650,r*2,1300,sky)
    for(let j=-18;j<=18;j++){
      const t=y+j*26,w=j===0?r+28:j%2?29:54
      stroke([[x-w,t],[x+w,t]],j===0?green:white,j===0?4:2)
      if(j&&j%2===0)for(const a of [-1,1])mid(String(Math.abs(j*5)),x+a*77,t,20,white,true)
    }
    ctx.restore()
    ring(x,y,r,trace)
    for(let a=-90;a<=90;a+=5){
      const dx=Math.sin(a*pi/180), dy=-Math.cos(a*pi/180)
      const point=l=>[x+dx*l,y+dy*l]
      stroke([point(r+5),point(r+(a%30?10:21))],a%30?quiet:ivory,a%30?2:4)
    }
    stroke([[x-103,y],[x-42,y],[x-31,y+16],[x,y-9],[x+31,y+16],[x+42,y],[x+103,y]],gold,7)
    ctx.save();ctx.translate(x,y);ctx.rotate(-bank*pi/180)
    stroke([[-9,-r+11],[0,-r-5],[9,-r+11]],gold,2,gold)
    ctx.restore()
    for(const a of [-1,1]){
      const p=x+a*(main?236:194)
      for(let j=-13;j<=13;j++)box(p,y+j*11,a*(j%5===0?25:11),j%5===0?4:2,j?trace:green)
    }
    if(main&&data.watch){
      const w=data.watch
      foot('HELM   /   '+ref,'PLAN '+w.course.toUpperCase()+'   FIX '+w.fix)
    }else if(main)foot('01-C09    /    FLIGHT AXES','REFERENCE    /    '+ref)
    else if(data.local)localKeys()
    else foot(data.drive?'REFERENCE    /    '+ref:'PLAN   /   SHIFT THRUST  •  RETURN PROP',
      (data.spare<0?'OVERLOAD  ':'POWER  ')+data.power+' GW   /   HEAT  '+data.heat+'%',data.spare<0||data.heat>=80?gold:green)
  }else if(key==='navigation'&&local){
    plot(249,238)
    datum(493,139,'INERTIAL HEADING',degrees(data.heading),'',green,72)
    const [x,y,z]=formation[data.station].offset||[0,0,0]
    if(data.local)list(453,274,407,[['PLAN',data.watch.course.toUpperCase()],['FIX',data.watch.fix],['VOICE',data.local.voice]],53)
    else list(493,274,337,[['STATION',formation[data.station].name.toUpperCase()],
      ['HEIGHT',y+' m'],['PLAN',Math.hypot(x,z).toFixed(1)+' m']],53)
    if(data.local?.aux){
      list(899,146,410,[['REFERENCE',ref],['ALCOVE',hatch(data.seal)]],72)
      text(data.local.aux.includes('08 · ')?'AUX   /   DEFENCE 08':'AUX   /   01-S12',899,302,24,gold)
      ctx.font='bold 25px Menlo,Consolas,monospace'
      ctx.fillStyle=white
      ctx.fillText(data.local.aux.toUpperCase(),899,355,410)
    }else list(899,146,410,[['REFERENCE',ref],['PORT LINK',picket(data.pickets[0])],
      ['STBD LINK',picket(data.pickets[1])],['ALCOVE',hatch(data.seal)]],72)
    if(data.local)localKeys()
    else foot('RELIEF BRIDGE    /    INDEPENDENT CONN','07    /    HELM + COMMS')
  }else if(key==='navigation'){
    if(data.duration){
      plot(220,242)
      const dest=formation[data.station],distance=Math.hypot(...dest.offset)
      datum(435,135,'PLANNED SHIFT',distance.toFixed(1),'m',green,52)
      list(435,275,375,[['STATION',dest.name.toUpperCase()],['TIME',data.duration+' min'],['MEAN SPEED',(distance/(60*data.duration)).toFixed(3)+' m/s']],55)
    }else{
      grid(42,110,768,288)
      function globe(x,y,r){
        ring(x,y,r,quiet,3,'#143847')
        for(const k of [.43,.78])arc(x,y,r*k,r,trace)
        for(const k of [-.56,0,.56])arc(x,y+k*r,r*Math.sqrt(1-k*k),.13*r,trace)
        arc(x,y,r+9,r+9,green,4,pi,pi*1.6)
      }
      globe(173,201,71);globe(708,323,53)
      // The entry and exit arrows are parallel. Jump preserves velocity.
      const A=[196,342],B=[677,164]
      for(const dy of [-33,33])stroke([[A[0],A[1]+dy],[B[0],B[1]+dy]],quiet,2,'',[10,8])
      stroke([A,B],green,5)
      for(const [x,y] of [A,B]){
        ring(x,y,11,ivory,4,dark)
        stroke([[x+15,y],[x+98,y]],ivory,4)
        stroke([[x+83,y-10],[x+100,y],[x+83,y+10]],ivory,2,ivory)
      }
      text('ENTRY',51,346,27,ivory);end('EXIT',790,132,27,ivory)
    }
    if(data.drive){
      const warp=ref==='WARP'
      const kilometres=data.deltaV>=10000
      datum(870,130,'ACCUMULATED ΔV',kilometres?(data.deltaV/1000).toFixed(1):String(data.deltaV),kilometres?'km/s':'m/s',green,55)
      list(870,272,436,[['FIELD',warp?'450 c · 100 GW':'OFF'],['TORCHES',data.drive],['BUS',data.power+' GW',ivory]],56)
    }else{
      datum(870,130,'FIELD RATE','450','c',green)
      list(870,272,436,[['FIELD DRAW','100 GW'],['CRUISE LOAD','18 GW'],['TOTAL','118 GW',ivory]],56)
    }
    foot(data.pickets.some(Boolean)?'RECOVER PICKETS BEFORE JUMP':'ENTRY VELOCITY RETAINED',ref+'    /    HDG  '+degrees(data.heading))
  }else if(key==='captain'){
    // On a short, curved instrument, a distant right-aligned figure can
    // appear a line higher than its legend. Pair each figure with its legend.
    function pairs(x,rows){
      rows.forEach(([k,v,c],i)=>{
        const y=128+i*53
        box(x-9,y-25,437,50,i%2?'#0d242f':'#102d36')
        box(x-9,y-15,3,30,c||trace)
        const w=text(k,x+7,y+2,25,quiet)
        text(v,x+27+w,y+2,29,c||white,'left',true)
      })
    }
    pairs(37,[['DRILL',data.contact,gold],['PICKETS',data.pickets.filter(p=>p===100).length+' / 2'],
      ['BOW',data.shield,data.shield==='READY'?green:gold],['HEAT',(data.heat/5).toFixed(1)+' / 20 GJ'],
      ['ACCESSIBLE',data.ready+' / '+data.fitted],['EXPOSED',String(data.exposed)]])
    plot(675,238)
    pairs(893,data.drive?
      [['TORCHES',data.drive,data.drive==='SHUT DOWN'?gold:green],['THRUST',data.thrust+' MN'],
       ['PROP',data.left+' t',Number(data.left)<240?gold:white],['DIAMOND',data.rods+' kg'],
       ['AIR PLANT',data.air?'ON':'OFF',data.air?green:gold],['LOCK',data.phase||'STANDBY']]:
      [['RETURN',data.pass?'IN LIMIT':'DECLINE',data.pass?green:gold],
       ['PROP',data.left+' t'],['PROP FLOOR','240 t',gold],['DIAMOND',data.rods+' kg'],['ROD FLOOR',data.rodFloor+' kg',gold],['RATIONS',data.food+' p·d']])
    foot('CONN   /   '+data.officer.toUpperCase()+'    •    '+data.refusal+'    /    CREW '+two(data.crew),
      'PORT  '+hatch(data.seals[0])+'    AFT  '+hatch(data.seals[1]))
  }else if(key==='operations'){
    const c=data.battery===100?green:data.battery?gold:quiet
    datum(38,135,data.trained==null?'MOUNT TRAVEL':data.trained+' / 16 TRAINED',data.battery+'%','',c)
    meter(40,248,306,data.battery,c)
    list(40,313,310,[['BOW',data.shield,data.shield==='READY'?green:gold],
      ['CHARGE',data.spent?'SPENT':'FULL',data.spent?gold:green]],59)
    if(local){
      plot(605,238)
      list(849,132,457,[['DRILL',data.contact,gold],['BEAM MOUNTS',two(data.beams??12),data.beams<12?gold:white],
        ['TWIN RAILS',two(data.rails??4),data.rails<4?gold:white],
        ['PORT LINK',picket(data.pickets[0])],['STBD LINK',picket(data.pickets[1])]],59)
      foot('01-P07    /    CLOSE DEFENCE ONLY','ALCOVE  '+hatch(data.seal)+'    SLED  '+data.sled+'%')
    }else{
      // Each bank has six rows on each side. An exposed count only
      // accrues at full travel, never during an intermediate stroke.
      for(const [i,[bank,count]] of Object.entries(banks).entries()){
        const x=401+i*175,cols=count/12
        mid(bank.toUpperCase(),x+74,123,23,ivory)
        for(const d of [-1,1]){
          const step=65/cols,side=data.cells[i*2+Number(d>0)],p=side.stroke
          const ink=side.inhibited?gold:p===100?green:p?gold:quiet
          for(let j=0;j<cols;j++)for(let k=0;k<6;k++){
            const u=x+74+d*(7+(j+.5)*step),v=153+29*k
            box(u-step/2+1,v,step-2,24,line)
            if(j*6+k>=side.loaded)continue
            if(p)box(u-step/2+1,v+24*(1-p/100),step-2,24*p/100,ink)
            else box(u-step/2+2,v+10,step-4,3,side.inhibited?gold:trace)
          }
          mid(side.inhibited?'LOCK':p+'%',x+74+d*40,353,23,ink,true)
          mid(side.side+' '+two(side.loaded),x+74+d*40,396,21,white,true)
        }
      }
      list(957,128,352,[['DRILL',data.contact,gold],['ABOARD',data.aboard+' / '+data.fitted],
        ['ACCESSIBLE',two(data.ready)],['EXPOSED',two(data.exposed),data.exposed>=4?green:gold],
        ['ISOLATED',two(data.isolated)],['USED',data.used+' / 96']],52)
      foot('DEFENCE    /    '+data.refusal,'LR RELEASE / '+release,release==='STANDBY'?green:gold)
    }
  }else if(key==='systems'){
    // Single-line diagram of the paired forward and after plants.
    for(const [i,id] of plantIds.entries()){
      const y=135+i*81
      mid(id,71,y,27,quiet,true)
      if(data.units?!data.units[i]:i===3&&data.outage){mid('ISOLATED',247,y,24,gold,true);continue}
      ring(159,y,27,green,3,'#17353d')
      stroke([[141,y],[150,y-10],[168,y+10],[177,y]],green)
      stroke([[187,y],[221,y],[221,y-6],[242,y-6],[242,y],[280,y]],green,4)
      text('450',294,y,28,white,'left',true)
      stroke([[365,y],[408,y]],green,4)
      ring(408,y,6,green,3,green)
    }
    box(405,135,6,243,green)
    const {power,capacity}=data.units?data:project(data)
    const spare=capacity-power
    const drive=data.torch??(data.load==='drive'||data.load==='full'?1200:0)
    const services=data.units?power-drive-data.defence:data.load==='watch'?power:40
    const allocations=[['TORCHES',drive],['DEFENCE',power-drive-services],['AUX + FIELD',services],['MARGIN',spare]]
    for(const [i,[k,v]] of allocations.entries()){
      const y=135+i*81,c=i===3?gold:v?green:trace
      stroke([[411,y],[494,y]],c,3)
      mark(460,y,c,8)
      text(k,515,y,24,quiet);end(String(v),834,y,32,i===3?gold:white,true)
      meter(515,y+23,320,100*Math.abs(v)/1800,c)
    }
    datum(913,130,'ONLINE CAPACITY',capacity.toLocaleString('en-US'),'GW',ivory,67)
    datum(913,280,data.units?'DRAW':'ALLOCATED',power.toLocaleString('en-US'),'GW',green,67)
    meter(914,393,384,data.heat,data.heat>=80?gold:green)
    foot(spare<0?'OVERLOAD    /    '+(-spare)+' GW SHORT':data.units?'COMMON BUS   /   COOL '+data.surplus+' MW':'COMMON BUS    /    GW',
      (data.units?'HEAT STORE   ':'INITIAL STORE   ')+data.heat+'%  /  20 GJ',data.heat>=80?gold:green)
  }else if(key==='sensor'){
    grid(40,115,718,276,46)
    // Port is above the centreline with the bow on the left.
    const X=s=>400+(s-48)*5.75,Y=x=>254+x*5.75
    ship(400,254,5.75)
    const counts={Fore:0,Aft:0,Upper:0,Lower:0,Outboard:0,Quarter:0}
    trackers.forEach(({p:[x,,s],id},i)=>{
      const active=data.windows?.[i]??true
      const off=Math.abs(x)>21?(s<70?-6:6):Math.abs(x)<2?4:0
      if(active)counts[id.slice(5,-1)]++
      if(active)mark(X(s)+off,Y(x),ivory,7)
      else for(const d of [-1,1])stroke([[X(s)+off-8,Y(x)-8*d],[X(s)+off+8,Y(x)+8*d]],gold,4)
    })
    for(const side of [-1,1]){
      const progress=data.pickets[side<0?0:1]
      const u=X(41.93),v=Y(17.06*side),t=progress/100,c=t===1?green:t?gold:quiet
      stroke([[u,v],[u-41*t,v+37*t*side],[u-89*t,v+37*t*side]],c,3,'',[6,5])
      ring(u-89*t,v+37*t*side,10,c,4,t===1?green:dark)
      meter(51,side<0?119:369,139,progress,c,10)
    }
    datum(829,130,'HULL WINDOWS',(data.sensors??12)+' / 12','',data.sensors<12?gold:green)
    const row=(label,a,b)=>[label,two(a)+'  /  '+two(b),a+b<4?gold:white]
    list(829,269,478,[row('FORE  /  AFT',counts.Fore,counts.Aft),row('UPPER  /  LOWER',counts.Upper,counts.Lower),
      row('WING  /  QUARTER',counts.Outboard,counts.Quarter)],56)
    if(data.local)localKeys()
    else foot('BOW LEFT   /   DRILL   '+data.contact,'PICKET P   '+picket(data.pickets[0])+'     S   '+picket(data.pickets[1]))
  }else if(key==='HP'||key==='HS'){
    const live=data.loop!=null
    const {surplus,limit}=live?data:project(data)
    const c=surplus<0?gold:green
    grid(34,110,480,280,36)
    for(let i=0;i<20;i++){
      const x=52+i*22
      box(x,149,16,151,line)
      const fraction=Math.min(1,Math.max(0,data.heat/5-i))
      box(x,300-fraction*151,16,fraction*151,i>=16?gold:green)
    }
    mid((live?'HEAT STORE   ':'INITIAL STORE   ')+data.heat+'%',271,352,33,ivory,true)
    list(553,145,519,[['CAPACITY','20 GJ'],['SURPLUS',surplus.toFixed(1)+' MW',c],
      live?['LOCAL PUMP',data.loop?'RUN':'OFF',data.loop?green:gold]:
        ['TIME LIMIT',limit===null?'CONTINUOUS':limit.toFixed(1)+' s',c],
      ['RESERVE',(20-data.heat*.2).toFixed(1)+' GJ']],68)
    foot(live?'THERMAL LOOP   /   COMMON STORE':'LOAD STUDY   /   COMMON STORE',live?surplus<0?'HEATING':'IN LIMIT':'VACUUM',c)
  }else if(plantIds.includes(key)){
    const {power,capacity}=data.units?data:project(data)
    const spare=capacity-power
    grid(34,101,557,302,34)
    for(const [i,id] of plantIds.entries()){
      const y=144+i*71, c=id===key?green:quiet
      box(62,y-23,97,46,id===key?'#155655':line)
      mid(id,111,y,31,c,true)
      if(data.units?!data.units[i]:i===3&&data.outage){mid('OFF',249,y,24,gold,true);continue}
      stroke([[159,y],[218,y],[232,y-13],[252,y+13],[266,y],[370,y]],c,4)
      mark(313,y,c)
      ring(370,y,6,c,3,c)
    }
    box(368,144,5,213,green)
    stroke([[371,251],[465,251]],green,5)
    ring(490,251,28,green,4,dark)
    mid('DC',490,251,22,green,true)
    mid('BUS',490,308,25,ivory,true)
    datum(645,139,'TOTAL DEMAND',String(power),'GW',green,67)
    list(645,270,422,[['BUS MARGIN',spare+' GW'],['UNIT RATING','450 GW'],[data.rod?'ROD USABLE':'ROD CAPACITY',data.rod?data.rod+' kg':'5.2 kg']],57)
    foot((data.units?capacity<450?'EMERGENCY':'ONLINE':'LOAD STUDY')+'    /    '+Math.floor(capacity/450)+' UNITS','COMMON BUS   '+capacity.toLocaleString('en-US')+' GW')
  }else if(key==='SIGNALS'){
    // Schematic. The two shoulders are the launch points, not the hatches
    // through which crew enter the radio room. Follow both actual strokes.
    grid(32,105,566,290,32)
    ship(315,250,4.9)
    const label=p=>p===100?'DEPLOYED':p===0?'STOWED':p+'%'
    data.pickets.forEach((p,i)=>{
      const x=285,d=i===0?-1:1,y=250+d*(84+p*.48),color=p===100?green:p?gold:quiet
      stroke([[x,250+d*73],[x,y],[x+27,y],[x+42,y-d*15],[x+95,y-d*15]],color,3)
      ring(x,y,11,color,4,dark)
      mid(i===0?'PORT':'STBD',x+138,y-d*15,23,color,true)
    })
    list(640,147,430,[['ESCORT',formation[data.station].name.toUpperCase()],
      ['PORT',label(data.pickets[0])],['STBD',label(data.pickets[1])],
      ['DEPLOYED',two(data.pickets.filter(p=>p===100).length)+' / 02',green]],65)
    foot('SIM AUX  /  RELIEF 07',data.aux||'NO MESSAGE')
  }else if(key==='DC DISPATCH'){
    // Locate actual forward and aft spine closures on the pressure plan.
    grid(36,105,593,290,32)
    ship(332,250,5.96)
    const seals=['FWD','AFT']
    data.seals.forEach((t,i)=>{
      const x=332+spine[i]*5.96
      const color=t===0?green:gold
      stroke([[x,228],[x,272]],color,6)
      const dx=i?53:-53
      stroke([[x,213],[x+dx,151],[x+dx,132]],color,2)
      mid(seals[i],x+dx,119,22,white,true)
    })
    const label=t=>t===0?'SEALED':t===100?'OPEN':t+'%'
    list(667,143,404,[['FWD SEAL',label(data.seals[0]),data.seals[0]?gold:green],
      ['AFT SEAL',label(data.seals[1]),data.seals[1]?gold:green],
      ...(data.air==null?[]:[['AIR PLANT',data.air?'ON':'OFF',data.air?green:gold],
        ['RECOVERY',data.recovery?'ON':'OFF',data.recovery?green:gold],
        ['ISOLATIONS',String(data.offline),data.offline?gold:green]])],56)
    foot(data.d8?'DRILL   /   '+(data.serial||'D8')+'   '+data.d8.toUpperCase()+'   '+data.fleet+'/6':'D1   /   REPAIR BAY',data.phase?'LOCK   '+data.pressure+' kPa    '+data.phase:'PRESSURE BOUNDARIES')
  }else if(feed){
    // The order is static. Live plates retain trapped mass independently.
    const i=+feed[1]-1,[a,b,,,,t=b]=beds[i],stock=data?.stock||load
    const [port,stbd]=stock[i]
    text('PORT',39,122,22,quiet);end('STBD',526,122,22,quiet)
    for(const [j,[p,s]] of stock.entries()){
      const y=162+37*j,c=j===i?green:trace
      box(248,y-9,-p*1.18,18,c);box(317,y-9,s*1.18,18,c)
      mid('B'+(j+1),282,y,23,j===i?white:quiet,true)
    }
    for(const [j,value] of [port,stbd].entries()){
      const carbon=value*.51/.999118,x=878+178*j
      end(j?'STBD':'PORT',x,130,22,quiet)
      for(const [n,v] of [value,carbon,value-carbon].entries())end(v.toFixed(2),x,190+58*n,31,n?white:green,true)
    }
    for(const [j,k] of [data?'MASS':'ORDER','GRAPHITE','WATER'].entries())text(k,569,190+j*58,24,quiet)
    box(569,346,488,2,line)
    text('PAIR',569,387,24,quiet);end((port+stbd).toFixed(2)+' t',1056,387,33,ivory,true)
    foot('ST   '+a.toFixed(2)+' – '+b.toFixed(2)+(t===b?'':' P / '+t.toFixed(2)+' S')+' m','B'+(i+1)+'P + S   /   TONNES')
  }else if(key==='LOOP P'){
    const x=307,y=255
    grid(39,109,524,284,40)
    stroke([[89,160],[522,160],[522,352],[89,352],[89,160]],green,12)
    for(const [i,u] of [155,472].entries()){
      gate(u,160,data.seals[i],true)
      gate(u,352,data.seals[i+2],true)
    }
    for(const t of [89,522])ring(t,352,11,green,4,dark)
    mid('B3P',x-75,y,33,ivory);mid('B4P',x+75,y,33,ivory)
    mid('SPINE',x,116,21,quiet);mid('PORT BYPASS',x,393,21,quiet)
    list(619,135,442,['SPINE FWD','SPINE AFT','BYPASS FWD','BYPASS AFT','RELIEF BRIDGE']
      .map((name,i)=>[name,hatch(data.seals[i]),data.seals[i]?gold:green]),61)
    foot('01-P07    /    RELIEF BRIDGE',data.seals[4]?'PRESSURE   /   SHARED':'PRESSURE   /   ISOLATED',data.seals[4]?gold:green)
  }else if(key==='WATCH'){
    const x=225,y=247
    const minute=data?.minute??0,shift=Math.floor(minute/480),crew=data?.crew??10
    for(let j=0;j<24;j++){
      const a=j*pi/12-pi/2
      arc(x,y,115,115,Math.floor(j/8)===shift?green:trace,j%8===0?30:19,a+.022,a+pi/12-.022)
    }
    for(const t of [0,8,16]){
      const a=t*pi/12-pi/2
      mid(two(t),x+157*Math.cos(a),y+146*Math.sin(a),23,ivory,true)
    }
    mid('WATCH  '+two(shift+1),x,y-26,24,quiet);mid(two(Math.floor(minute/60))+':'+two(minute%60),x,y+24,43,green,true)
    if(crew===10){
      for(const [j,watch] of ['BELL / COSTA / CHEN','PARK / ADEYEMI / SEN','OKORO / VARGA / VALE'].entries()){
        const t=160+j*95,c=j===shift?green:white
        text(two(8*j)+' – '+two(8*j+8),449,t,29,quiet,'left',true)
        text(watch,625,t,27,c);box(449,t+45,609,2,line)
      }
    }else list(449,160,610,[['CREW',two(crew)],['ORDER',crew===8?'RESTRICTED':'FERRY ONLY',gold],['ON WATCH','02']],95)
    foot('MESS    /    FIVE PLACES'+(data?.served?'   •   DRILL  '+data.served+'/10':''),'RELIEF   '+two((shift+1)*8%24)+':00')
  }else if(key==='LIBRARY'){
    const progress=running?1-data.seconds/30:0
    text('LAST DEPARTURE',41,146,43,ivory)
    text('P E L A G O S',44,198,24,green)
    for(let j=0;j<108;j++){
      const x=44+5*j,a=.5+.5*Math.sin(1.6*j+Math.sin(.23*j))
      const h=4+a*(58*Math.exp(-.022*j)+34*Math.exp(-((j-78)**2)/38))
      box(x,305-h,3,h*2,j<108*progress?green:trace)
    }
    box(44+535*progress,238,3,132,ivory)
    list(630,151,431,[['01','MERIDIAN'],['02','CALDERA'],['03','PELAGOS',green]],99)
    foot('ARCHIVE DEMO    /    RACK SOUND',running?two(30-data.seconds)+'  /  30 s':'CUE   03')
  }else if(key==='LOAD'){
    datum(41,134,'CADENCE TARGET','072','rpm',green)
    datum(41,281,'RESISTANCE TARGET','120','W')
    const profile=[.2,.3,.4,.5,.5,.85,.85,.85,.42,.42,.85,.85,.85,.42,.42,.85,.85,.85,.40,.28,.18]
    grid(431,131,602,226,56)
    profile.forEach((k,j)=>box(442+j*28,358-247*k,20,247*k,k>.75?ivory:green))
    if(running)box(442+588*(1-data.seconds/30),130,4,228,white)
    for(let j=0;j<=3;j++)mid(two(j*10),446+j*193,391,22,quiet,true)
    foot('INTERVAL DEMO    /    TARGET PROFILE','30 s')
  }else if(key==='D3 PLAN'||key==='D2 PLAN'){
    const upper=key==='D3 PLAN'
    const names=upper?[['LIBRARY','MESS'],['WORKS','D8 LINE']]:[['RAIL','PORT'],['RAIL','STBD']]
    // Diagram faces forward. Show the adjacent branches and the central
    // route aft from the two ladders, with the observer at the junction.
    grid(42,102,556,302,34)
    const wing=upper?144:102
    for(const d of [-1,1]){
      const x=320+d*165
      box(x-wing/2,117,wing,115,trace)
      box(x-wing/2+3,120,wing-6,109,'#112d37')
      mid(names[d>0?1:0][0],x,155,23,white)
      mid(names[d>0?1:0][1],x,193,22,quiet)
      stroke([[x,234],[x,274],[320,274],[320,387]],green,6)
      for(let j=0;j<4;j++)box(x-16,302+j*12,32,5,ivory)
    }
    if(upper)for(const d of [-1,1]){
      const x=320+d*160
      stroke([[320,360],[x,360],[x,385]],gold,4)
      mid(d<0?'BERTHS':'MED',x,392,19,gold)
    }
    ring(320,274,19,gold,5,dark);mark(320,274,gold)
    mid('AFT',376,374,21,quiet)
    list(652,150,403,upper
      ?[['PORT','MESS'],['STARBOARD','WORKS'],['AFT','REFUGE / B6'],['ACCESS','D1  /  D2']]
      :[['FORWARD','RAILS'],['AMIDSHIPS','ARRAY'],['AFT','TORCH'],['ACCESS','D1  /  D3']],73)
    foot('YOU ARE HERE    /    FORWARD LADDERS',upper?'UPPER GALLERY':'LOW CLEARANCE')
  }else if(key==='MEDICAL'){
    grid(38,109,528,289,38)
    stroke([[92,205],[463,205],[498,242],[498,288],[92,288],[92,205]],quiet,3,'#112e35')
    for(const d of [-1,1]){
      const x=292+d*109
      box(x-29,173,58,147,trace)
      box(x-24,180,48,131,dark)
      for(let i=0;i<5;i++)box(x-12,197+i*23,24,8,i===2?green:line)
      mid(d<0?'A':'B',x,142,25,ivory)
      stroke([[x,320],[x,357],[292,357]],green,3)
    }
    mark(292,357)
    const mode=running?'SCAN':'IDLE'
    list(610,148,452,[['HEAD A',mode,green],['HEAD B',mode,green],['TABLE','FIXED'],['SCAN',running?'ON':'OFF']],74)
    foot('AUTODOCTOR DEMO    /    TWIN ARRAY','SCAN CYCLE    /    30 s')
  }else if(key.startsWith('REHEAT ')){
    const seconds=data?.seconds||0
    arc(286,267,143,143,line,19,.73*pi,2.27*pi)
    if(seconds)arc(286,267,143,143,running?ivory:gold,15,.73*pi,(.73+1.54*seconds/30)*pi)
    for(let i=0;i<=20;i++){
      const a=pi*(.73+i*.077)
      stroke([164,176].map(r=>[286+r*Math.cos(a),267+r*Math.sin(a)]),quiet,3)
    }
    mid('00:'+two(seconds),286,253,65,seconds?ivory:quiet,true)
    mid('REMAINING',286,318,27,green)
    list(564,167,485,[['CYCLE','30 s'],['HEATER',running?'ON':'OFF'],['TIMER',running?'RUN':seconds?'HOLD':'IDLE']],91)
    foot('GALLEY    /    '+key,'LOCAL')
  }else if(key==='OPTICAL'){
    const rows=[['PICKET   P','CONN',green],['PICKET   S','RELAY',ivory],['BONDED','ARCHIVE','#8eb8ff']]
    grid(276,103,521,306,33)
    for(let i=0;i<3;i++){
      const [src,dst,c]=rows[i],v=149+104*i,h=i===2?'MAIL':data.pickets[i]===100?'FREE':data.pickets[i]?'TRANSFER':'DOCKED'
      text(src,42,v-12,30,c)
      text(h,42,v+23,22,quiet)
      end(dst,1068,v,32,c)
      stroke([[211,v],[301+36*i,v],[435+36*i,357-104*i],[615-36*i,357-104*i],[718-23*i,v],[869,v]],dark,15)
      stroke([[211,v],[301+36*i,v],[435+36*i,357-104*i],[615-36*i,357-104*i],[718-23*i,v],[869,v]],c,4)
      for(const x of [242,825])ring(x,v,10,c,4,dark)
      mark(520,357-104*i,c,12)
    }
    foot('OPTICAL MATRIX    /    03 ROUTES',formation[data.station].name.toUpperCase())
  }else if(key==='DEPOSITION'){
    grid(36,106,570,300,32)
    const X=320,Y=257
    const count=data?.done?12:data?.seconds?Math.floor((30-data.seconds)*.4):0
    for(const r of [27,46,135])ring(X,Y,r,trace,5)
    for(let i=0;i<12;i++){
      const a=i*pi/6-pi/2
      const point=(r,t)=>[X+r*Math.cos(a+t),Y+r*Math.sin(a+t)]
      stroke([point(46,0),point(74,.04),point(104,.13),point(135,.31)],i<count?green:trace,10)
      if(running&&i===count)mark(...point(135,.31),gold,14)
    }
    list(631,151,430,[['PART','IMPELLER'],['VANES',two(count)+' / 12'],['BLANK',String(data?.stock??1)],['NEXT',data?.done?'INSPECT':'INDEX',green]],72)
    foot('BUILD DRILL    /    IMPELLER','AXIS   Z')
  }else if(key==='SPINDLE'){
    grid(40,109,598,293,30)
    const outline=[[72,86],[135,86],[155,48],[213,48],[228,29],[472,29],[494,48],[545,48],[567,31],[611,31]]
    stroke([...outline.map(([x,y])=>[x,256-y]),...outline.toReversed().map(([x,y])=>[x,256+y])],green,4,'#14404a')
    stroke([[51,256],[631,256]],quiet,2,'',[20,7])
    stroke([[226,208],[464,208],[447,193],[464,208],[447,222]],gold,4)
    const t=data?.seconds?(30-data.seconds)*7:0
    stroke([[225+t,151],[273+t,151],[248+t,227]],ivory,3,ivory)
    list(668,151,396,[['CHUCK','LEFT'],['AXIAL FEED','+ Z',green],['BLANK',String(data?.stock??1)],['PINS',data?.done?'02':'—']],72)
    foot('D8 DRILL    /    TURNING','PIN PAIR')
  }else if(key==='DC ROUTING'){
    const x=300,y=237
    grid(36,112,538,257,30);ship(x,y,5.4)
    for(const [j,val] of data.seals.entries()){
      const a=x+spine[j]*5.4
      box(a-4,y-46,8,92,val?gold:green)
      const u=a+(j?42:-42)
      stroke([[a,289],[u,344],[u,369]],val?gold:green,2)
      mid(j?'AFT':'FORE',u,390,22,quiet)
    }
    list(621,151,437,[...data.seals.map((v,i)=>[i?'AFT SEAL':'FWD SEAL',hatch(v),v?gold:green]),
      ...(data.air==null?[]:[['ISOLATIONS',String(data.offline),data.offline?gold:green],
        ['AIR PLANT',data.air?'ON':'OFF',data.air?green:gold]])],72)
    foot('D8 DRILL  /  LIVE SEALS',data.phase?'LOCK   '+data.pressure+' kPa    '+data.phase:'REPAIR BAY')
  }else if(key==='01 CHASSIS'){
    const x=312,y=254
    grid(38,111,540,286,36)
    for(const d of [-1,1]){
      box(x-170,y+87*d-14,340,28,green)
      box(x+134*d-10,y-73,20,146,quiet)
      for(const q of [-1,1]){
        const u=x+q*134,v=y+d*87
        ring(u,v,10,dark,4,ivory)
        stroke([[u+q*52,v-d*20],[u+q*52,v+d*28],[u+q*8,v+d*28]],gold,5)
      }
    }
    stroke([[x-133,y-85],[x+133,y+85]],quiet,2,'',[10,6])
    stroke([[x-133,y+85],[x+133,y-85]],quiet,2,'',[10,6])
    mark(x,y)
    list(629,146,434,[['FRAME KITS',String(data?.frame??1)],['RAILS','02'],['STOPS','04'],['SQUARE',data?.chassis?'PASS':'CHECK',data?.chassis?green:gold]],74)
    foot('D8 DRILL    /    01 OF 03',data?.chassis?'SQUARED':'RECOVER TRACK')
  }else if(key==='02 DRIVE'||key==='ROLLER'){
    const x=329,y=224
    stroke([[125,y-55],[533,y-55],[533,y+55],[125,y+55]],trace,3,'#183744')
    for(const d of [-1,1]){
      arc(x+d*204,y,55,55,green,6,(d>0?-.5:.5)*pi,(d>0?.5:1.5)*pi,'#183744')
      stroke([[125,y+55*d],[533,y+55*d]],green,6)
      for(let j=-9;j<=9;j++)box(x+22*j-4,y+55*d-9,8,18,ivory)
      ring(x+129*d,337,44,quiet,6);ring(x+129*d,337,14,trace)
    }
    for(let i=-1.5;i<=1.5;i++){
      ring(x+i*136,y,41,quiet,4,dark);ring(x+i*136,y,14,green,3)
    }
    if(data?.direction==='REVERSE')stroke([[516,118],[136,118],[154,104],[136,118],[154,132]],gold,4)
    else if(!data?.direction||data.direction==='FORWARD')stroke([[136,118],[516,118],[498,104],[516,118],[498,132]],gold,4)
    if(key==='ROLLER'){
      for(const d of [-1,1]){
        ring(x+129*d,337,32,gold,4)
        stroke([[x+129*d-28,392],[x+129*d+28,392]],gold,5)
      }
      const slip=/slip/i.test(data?.result)
      list(662,146,400,[['BRAKE',data?.brake||'SET',gold],['DRIVE',data?.direction||'PARKED'],
        ['REV OK',(data?.reverse||0)+' / 15 s'],['RESULT',data?.result?.toUpperCase()||'—',slip?gold:green]],74)
      foot('D8 DRILL    /    TEST STAND',data?.serial|| (slip?'RE-TENSION PORT':'ROLLER PAIR'))
    }else{
      list(662,146,400,[['SPARE',String(data?.track??1)],['PIN PAIRS',String(data?.pins||0)],
        ['TRACKS',data?.drive?'FITTED':'WAIT'],['TENSION',data?.tensioned?'ADJUSTED':'CHECK']],74)
      foot('D8 DRILL    /    02 OF 03',data?.drive?'NEXT   LINK':'FIT TRACKS')
    }
  }else if(key==='03 LINK'){
    grid(49,131,526,236,39)
    for(let j=0;j<2;j++){
      const t=211+j*106
      const pts=[[52,t]]
      for(let u=0;u<14;u++){
        const a=t-49*((0x276d>>u)&1)
        pts.push([54+37*u+j*5,a],[54+37*(u+1)+j*5,a])
      }
      stroke(pts,j===0?green:ivory,5)
    }
    list(640,146,426,[['KITS',String(data?.kits??1)],['OPTICS',data?.link?'FITTED':'WAIT'],
      ['LOOPBACK',data?.link?'PASS':'WAIT',green],['CHARGE',(data?.charge||0)+'%']],74)
    foot('D8 DRILL    /    03 OF 03',data?.serial||(data?.link?'TEST UNDER LOAD':'FIT CONTROL KIT'))
  }
}
