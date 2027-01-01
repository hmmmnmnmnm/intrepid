// The watch reads the same flight, formation and equipment state as the HUD.
// Ratings and workshop diagrams remain reference plates.
import {stations as formation, loads, banks, pickets} from './orders.js'
import {project} from './endurance.js'
import {CanvasTexture, SRGBColorSpace} from 'three'

const ivory='#ffe4ad', white='#f2f5ed', green='#6ef3dc', gold='#ffad52',
      quiet='#97bfca', trace='#467583', line='#294956', dark='#08141c'
const pi=Math.PI, tau=2*pi
const two=i=>String(i).padStart(2,'0')
const stations={
  pilot:['01','HELM','ATTITUDE','INERTIAL'],
  navigation:['02','NAVIGATION','TRANSITION PLAN','REVIEW'],
  captain:['03','COMMAND','FORMATION PLAN','SOLO'],
  systems:['04','ENGINEERING','LOAD STUDY','WATCH'],
  sensor:['05','SENSORS','TRACKING WINDOWS','PASSIVE'],
  operations:['06','DEFENCE','MAGAZINE REGISTER','SAFE'],
  'RELIEF HELM':['P','RELIEF HELM','INERTIAL','LOCAL'],
  MEDICAL:['01','SCAN BED','CALIBRATION','STANDBY'],
  'D3 PLAN':['03','UPPER DECK','DIRECTORY','FORWARD'],
  'D2 PLAN':['02','SERVICE DECK','DIRECTORY','FORWARD'],
  'REHEAT A':['A','GALLEY','REHEAT','HOLD'],
  'REHEAT B':['B','GALLEY','REHEAT','IDLE'],
  OPTICAL:['O1','OPTICAL BUS','CROSSPOINTS','RECEIVE'],
  DEPOSITION:['M1','DEPOSITION','TITANIUM','TOOL PATH'],
  SPINDLE:['M2','FINISH PASS','VALVE STEM','PROFILE'],
  'DC ROUTING':['D8','ISOLATION','SERVICE MAP','HULL'],
  SIGNALS:['R1','SIGNALS','RELAY','PICKETS'],
  'DC DISPATCH':['D8','HULL INTEGRITY','D1','MONITOR'],
  'LOOP P':['P','DAMAGE CONTROL','LOOP P','D1'],
  FP:['FP','CONVERTER','FWD PORT'], AP:['AP','CONVERTER','AFT PORT'],
  FS:['FS','CONVERTER','FWD STARBOARD'], AS:['AS','CONVERTER','AFT STARBOARD'],
  HP:['HP','THERMAL LOOP','PORT'], HS:['HS','THERMAL LOOP','STARBOARD'],
  WATCH:['03','MESS','RELIEF ORDER','SHIP TIME'],
  LIBRARY:['03','LISTENING DESK','ARCHIVE','LOCAL'],
  LOAD:['03','ERGOMETER','INTERVALS','PROGRAM'],
  '01 CHASSIS':['01','CHASSIS','FRAME JIG','D8'],
  ROLLER:['04','TRACK TEST','DYNAMOMETER','D8'],
  '02 DRIVE':['02','DRIVE','ROLLER TEST','D8'],
  '03 LINK':['03','LINK','CONTROL CASSETTE','D8'],
}

// Plan outline reduced from the measured hull projection. Origin at the
// fixed rail muzzles. The tip of each torch aft is at station 96.
const edge=[[1,0],[1,2.8],[0,2.8],[0,9],[12,11.5],[32.3,15.5],[32.5,17],
  [42,19],[51,19],[68.3,22],[72.3,22],[78,19.1],[94,17.6],[96,16.9],[96,7],
  [90,6.5],[90.5,6],[90.5,0]]
// One bed on each side. Orders share 1,120 t in proportion to the clear
// flooded volumes used in guide/plans.js. The last pair is much narrower.
const beds=[[40.13,44.84,7.02,4.60],[45.08,49.95,7.02,4.60],[52.26,56.56,7.02,4.60],
  [56.80,61.04,7.02,4.60],[62.80,70.87,2.94,3.50]]
const net=beds.map(([a,b,w,h])=>(b-a-.16)*(w-.16)*(h-.16))
const load=net.map(v=>560*v/net.reduce((a,b)=>a+b))

// Refresh live stations when the measured state changes. Keep quantized
// travel distinct from the end stops, including the last fraction of a stroke.
function travel(progress=0){
  return progress===0?0:progress===1?100:Math.max(1,Math.min(99,Math.round(progress*100)))
}
export function reading(key,{order={},pose={},instruments={},environment='earth'}={}){
  const {station='solo',load='watch',heat=0}=order
  const {heading=0,pitch=0,bank=0}=instruments
  const position=id=>travel(pose[id])
  switch(key){
    case 'pilot':case 'RELIEF HELM':return {heading,pitch,bank,environment}
    case 'navigation':return {environment,heading}
    case 'OPTICAL':case 'SIGNALS':case 'captain':return {station,pickets:pickets.map(position)}
    case 'FP':case 'FS':case 'AP':case 'AS':case 'HP':case 'HS':
    case 'systems':return {load,heat}
    case 'DC ROUTING':case 'DC DISPATCH':return {seals:['splitFore','splitAft'].map(position)}
    case 'sensor':return {pickets:pickets.map(position)}
    case 'operations':return {covers:Object.keys(banks).map(position),battery:position('battery')}
    default:return null
  }
}

export function instrument(id){
  const key=id.trim().replace(/\s+/g,' ')
  const feed=/^FEED ([1-5])$/.exec(key)
  const bridge=Object.hasOwn(stations,key)&&key===key.toLowerCase()
  const W=bridge?1350:1110, H=500
  const canvas=document.createElement('canvas')
  canvas.width=W;canvas.height=H
  const paint=data=>draw(canvas,key,feed,data)
  const initial=reading(key)
  let signature=JSON.stringify(initial)
  paint(initial)
  const texture=new CanvasTexture(canvas)
  if(initial)texture.updateWatch=state=>{
    const next=reading(key,state),id=JSON.stringify(next)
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

function draw(canvas,key,feed,data){
  const {width:W,height:H}=canvas
  const [slot,name,group,defaultStatus]=feed?[two(+feed[1]),'BED FEED','FLOODED LINER','SEALED']:stations[key]
  const ctx=canvas.getContext('2d')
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
      box(x,t-h/2,w,2,line)
      text(k,x,t+2,24,quiet)
      end(v,x+w,t+2,27,c||white,true)
    })
  }
  function foot(left,right){
    box(31,427,W-62,2,trace)
    text(left,35,463,24,ivory)
    end(right,W-34,463,24,green,true)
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
  const status=data?.load?loads[data.load].toUpperCase():
    key==='captain'?formation[data.station].name.toUpperCase():
    key==='navigation'?(ref==='WARP'?'IN TRANSIT':'PLAN'):
    key==='operations'?(data.battery===100?'TRAINED':data.battery?'TRAINING':'PARKED'):
    key==='sensor'?'ARRAY':defaultStatus
  const field=ctx.createLinearGradient(0,0,W,H)
  field.addColorStop(0,'#102832');field.addColorStop(.44,dark);field.addColorStop(1,'#0c2029')
  box(0,0,W,H,field)
  box(0,0,W,78,'#122f3a')
  stroke([[20,72],[20,9],[109,9],[109,53],[90,72]],ivory,1,ivory)
  mid(slot,62,43,41,dark,true)
  const width=text(name,133,45,40,ivory)
  text(group,163+width,46,24,quiet)
  end(status,W-68,45,27,green,true)
  box(W-49,32,15,23,green)
  box(20,78,W-40,2,trace);box(20,78,89,3,gold)

  if(key==='pilot'||key==='RELIEF HELM'){
    const main=key==='pilot',x=W/2,y=262,r=142
    const {heading,pitch,bank}=data
    datum(38,133,'PITCH',pitch+'°','',green)
    datum(38,286,'BANK',bank+'°','',ivory)
    datum(W-299,133,'HEADING',String(heading).padStart(3,'0')+'°','',ivory)
    list(W-299,279,258,[['AXIS','BODY'],['PITCH',pitch>0?'UP':pitch<0?'DOWN':'LEVEL'],['BANK',bank>0?'RIGHT':bank<0?'LEFT':'LEVEL']],53)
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
    stroke([[x-9,y-r+7],[x,y-r-7],[x+9,y-r+7]],gold,2,gold)
    for(const a of [-1,1]){
      const p=x+a*(main?236:194)
      for(let j=-13;j<=13;j++)box(p,y+j*11,a*(j%5===0?25:11),j%5===0?4:2,j?trace:green)
    }
    foot(main?'PRIMARY CONN    /    FLIGHT':'AUXILIARY CONN    /    D1','REFERENCE    /    '+ref)
  }else if(key==='navigation'){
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
    datum(870,130,'FIELD RATE','450','c',green)
    list(870,272,436,[['FIELD DRAW','100 GW'],['CRUISE LOAD','18 GW'],['TOTAL','118 GW',ivory]],56)
    foot('ENTRY VELOCITY RETAINED',ref+'    /    HDG  '+String(data.heading).padStart(3,'0')+'°')
  }else if(key==='captain'){
    const {offset}=formation[data.station]
    const [dx,dy,dz]=offset||[0,0,0]
    const metres=n=>n+' m'
    datum(39,133,'SCOUT',offset?'SC-07':'SOLO','',green,61)
    list(39,270,379,offset?[[dx<0?'PORT':'STBD',metres(Math.abs(dx))],['ABOVE',metres(dy)],['ASTERN',metres(dz)]]:
      [['WATCHES','03'],['CREW','06'],['PICKETS OUT',two(data.pickets.filter(p=>p===100).length)]],55)
    grid(470,113,396,272,34)
    const x=665,y=239
    for(const r of [58,113])ring(x,y,r,trace,2)
    if(offset){
      const f=110/Math.hypot(dx,dz),u=x+dx*f,v=y+dz*f
      stroke([[x,y],[u,v]],green,3,'',[9,7])
      mark(u,v,ivory,13);mid('SC-07',u,v+29,22,ivory)
    }
    stroke([[x-13,y-39],[x-13,y+8],[x-24,y+25],[x-22,y+36],[x-6,y+36],[x-6,y+29],[x+6,y+29],[x+6,y+36],[x+22,y+36],[x+24,y+25],[x+13,y+8],[x+13,y-39],[x+3,y-39],[x+3,y-29],[x-3,y-29],[x-3,y-39]],green,2,'#28656a')
    mid('VIGILANT',x,y-73,22,green)
    list(906,145,401,[['PICKETS','02'],['CRAWLERS','06'],['PROP RESERVE','20%',ivory],['ROD RESERVE','20%',ivory]],74)
    foot('PLAN    /    BOW UP',offset?'SEPARATION   '+Math.hypot(...offset).toFixed(1)+' m':'INDEPENDENT PATROL')
  }else if(key==='systems'){
    // Single-line diagram of the paired forward and after plants.
    for(const [i,id] of ['1P','1S','2P','2S'].entries()){
      const y=135+i*81
      mid(id,71,y,27,quiet,true)
      ring(159,y,27,green,3,'#17353d')
      stroke([[141,y],[150,y-10],[168,y+10],[177,y]],green)
      stroke([[187,y],[221,y],[221,y-6],[242,y-6],[242,y],[280,y]],green,4)
      text('450',294,y,28,white,'left',true)
      stroke([[365,y],[408,y]],green,4)
      ring(408,y,6,green,3,green)
    }
    box(405,135,6,243,green)
    const {power,spare}=project(data)
    const services=data.load==='watch'?power:40
    const drive=data.load==='drive'||data.load==='full'?1200:0
    const allocations=[['TORCHES',drive],['DEFENCE',power-drive-services],['SERVICES',services],['MARGIN',spare]]
    for(const [i,[k,v]] of allocations.entries()){
      const y=135+i*81,c=i===3?gold:v?green:trace
      stroke([[411,y],[494,y]],c,3)
      mark(460,y,c,8)
      text(k,515,y,24,quiet);end(String(v),834,y,32,i===3?gold:white,true)
    }
    datum(913,130,'INSTALLED','1,800','GW',ivory,67)
    datum(913,280,'ALLOCATED',power.toLocaleString('en-US'),'GW',green,67)
    foot('COMMON BUS    /    GW','INITIAL STORE   '+data.heat+'%  /  20 GJ')
  }else if(key==='sensor'){
    grid(40,115,718,276,46)
    // Port is above the centreline with the bow on the left.
    const X=s=>400+(s-48)*5.75,Y=x=>254+x*5.75
    ship(400,254,5.75)
    for(const side of [-1,1]){
      for(const [x,s] of [[5.9,.30],[1.18,90.53],[7.48,46.12],[4.68,75.11],[21.99,69.52],[21.99,71.20]]){
        const u=X(s),v=Y(x*side)
        const off=x===21.99?(s<70?-6:6):x<2?4:0
        mark(u+off,v,ivory,7)
      }
      const progress=data.pickets[side<0?0:1]
      ring(X(41.93),Y(17.06*side),10,progress===100?green:progress?gold:quiet,4,progress===100?green:dark)
    }
    datum(829,130,'HULL WINDOWS','12 / 12','',green)
    list(829,269,478,[['FORE  /  AFT','02  /  02'],['UPPER  /  LOWER','02  /  02'],['WING  /  QUARTER','02  /  02']],56)
    const picket=p=>p===100?'OUT':p?p+'%':'ABOARD'
    foot('BOW LEFT    /    PLAN','PICKET P   '+picket(data.pickets[0])+'     S   '+picket(data.pickets[1]))
  }else if(key==='operations'){
    for(const [i,k] of ['FWD','AFT','STRIKE'].entries()){
      const p=data.covers[i],cols=i===2?4:6,x=184+i*240,c=p===100?green:p?gold:quiet
      mid(k+'  '+(p===100?'OPEN':p?p+'%':'SHUT'),x,118,23,c)
      for(const d of [-1,1]){
        const y=d<0?207:338
        for(let j=0;j<6;j++)for(let u=0;u<cols;u++){
          const a=x+(u-(cols-1)/2)*22,b=y+(j-2.5)*18
          box(a-8,b-6,16,12,c);box(a-5,b-3,10,6,dark)
        }
        text(String(cols*6),x+81,y,24,c,'left',true)
      }
    }
    for(const [y,t] of [[207,'P'],[338,'S']])mid(t,51,y,28,ivory,true)
    box(93,271,634,2,trace)
    datum(846,129,'CELL POSITIONS','192','',green,72)
    list(846,269,460,[['FIXED RAILS','02'],['TWIN RAILS','04'],['TWIN BEAMS','12']],56)
    const open=Object.values(banks).reduce((n,count,i)=>n+(data.covers[i]===100?count:0),0)
    foot('COVERS    /    SIX BANKS','EXPOSED   '+open+' / 192')
  }else if(key==='HP'||key==='HS'){
    const {surplus,limit}=project(data)
    const c=surplus<0?gold:green
    grid(34,110,480,280,36)
    for(let i=0;i<20;i++){
      const x=52+i*22
      box(x,149,16,151,line)
      const fraction=Math.min(1,Math.max(0,data.heat/5-i))
      box(x,300-fraction*151,16,fraction*151,i>=16?gold:green)
    }
    mid('INITIAL STORE   '+data.heat+'%',271,352,33,ivory,true)
    list(553,145,519,[['CAPACITY','20 GJ'],['SURPLUS',surplus.toFixed(1)+' MW',c],
      ['TIME LIMIT',limit===null?'CONTINUOUS':limit.toFixed(1)+' s',c],
      ['RESERVE',(20-data.heat*.2).toFixed(1)+' GJ']],68)
    foot('LOAD STUDY   /   COMMON STORE','VACUUM')
  }else if(['FP','FS','AP','AS'].includes(key)){
    const {power,spare}=project(data)
    grid(34,101,557,302,34)
    for(const [i,id] of ['FP','FS','AP','AS'].entries()){
      const y=144+i*71, c=id===key?green:quiet
      box(62,y-23,97,46,id===key?'#155655':line)
      mid(id,111,y,31,c,true)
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
    list(645,270,422,[['BUS MARGIN',spare+' GW'],['UNIT RATING','450 GW'],['ROD CAPACITY','5.2 kg']],57)
    foot('LOAD STUDY    /    4 UNITS','COMMON BUS   1,800 GW')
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
    foot('BOW LEFT    /    RELAY PLAN','PICKET CARRIAGES')
  }else if(key==='DC DISPATCH'){
    // Locate actual forward and aft spine closures on the pressure plan.
    grid(36,105,593,290,32)
    ship(332,250,5.96)
    const seals=['FWD','AFT']
    data.seals.forEach((t,i)=>{
      const x=332+([52.26,61.04][i]-48)*5.96
      const color=t===0?green:gold
      stroke([[x,228],[x,272]],color,6)
      const dx=i?53:-53
      stroke([[x,213],[x+dx,151],[x+dx,132]],color,2)
      mid(seals[i],x+dx,119,22,white,true)
    })
    const label=t=>t===0?'SEALED':t===100?'OPEN':t+'%'
    list(667,143,404,[['FWD SEAL',label(data.seals[0]),data.seals[0]?gold:green],
      ['AFT SEAL',label(data.seals[1]),data.seals[1]?gold:green]],56)
    text('PORT REPAIR BAY',666,271,22,quiet)
    for(let i=0;i<4;i++){
      const x=671+i*105,c=i===3?gold:green
      box(x,306,83,75,'#193542')
      mid(two(3+i),x+42,341,35,c,true)
      box(x,376,83,6,c)
    }
    foot('03 – 05    CHARGING','06   /   ISOLATED')
  }else if(feed){
    const i=+feed[1]-1,[a,b]=beds[i],t=load[i],carbon=t*.51/.999118
    for(const [j,[s,p,w]] of beds.entries()){
      for(const k of [-1,1]){
        const x=43+(s-40)*16,y=250+k*71
        const h=(p-s)*16,c=j===i?green:trace,r=(w/7.02)*92
        stroke([[x,y-r/2],[x+h-4,y-r/2],[x+h-4,y+r/2],[x,y+r/2]],c,3,j===i?'#1b5258':'#112b36')
        mid('B'+(j+1),x+h/2-2,y,25,j===i?white:quiet,true)
        stroke([[x+h/2-2,y+k*(-r/2)],[x+h/2-2,250]],c,3)
      }
    }
    stroke([[43,250],[532,250]],quiet,3)
    text('FORE',41,111,20,quiet);end('AFT',534,111,20,quiet)
    text('STATION   '+a.toFixed(2)+' – '+b.toFixed(2)+' m',41,391,23,ivory,'left',true)
    datum(594,131,'ORDER PER BED',t.toFixed(2),'t',green,63)
    list(594,270,468,[['GRAPHITE',carbon.toFixed(2)+' t'],['TORCH WATER',(t-carbon).toFixed(2)+' t'],['PAIR', (2*t).toFixed(2)+' t',ivory]],54)
    foot('B'+(i+1)+'P   /   B'+(i+1)+'S     MATCHED ORDER','BOTH ISOLATED')
  }else if(key==='LOOP P'){
    const x=307,y=255
    grid(39,109,524,284,40)
    stroke([[89,160],[522,160],[522,352],[89,352],[89,160]],green,12)
    for(const u of [155,472]){
      box(u-13,141,26,38,dark)
      stroke([[u,142],[u,178]],gold,7)
    }
    for(const t of [89,522])ring(t,352,11,green,4,dark)
    mid('B3P',x-75,y,33,ivory);mid('B4P',x+75,y,33,ivory)
    mid('SPINE',x,116,21,quiet);mid('PORT BYPASS',x,393,21,quiet)
    list(619,147,445,[['FORWARD','ST 51.11'],['AFTER','ST 61.91'],['BYPASS','PORT',green],['RELIEF CONN','D1']],72)
    foot('CONVERTER AISLE    /    PORT','ACKNOWLEDGE')
  }else if(key==='WATCH'){
    const x=225,y=247
    for(let j=0;j<24;j++){
      const a=j*pi/12-pi/2
      arc(x,y,115,115,j<8?green:trace,j%8===0?30:19,a+.022,a+pi/12-.022)
    }
    for(const t of [0,8,16]){
      const a=t*pi/12-pi/2
      mid(two(t),x+157*Math.cos(a),y+146*Math.sin(a),23,ivory,true)
    }
    mid('PAIR',x,y-26,24,quiet);mid('01',x,y+24,59,green,true)
    for(const [j,pair] of ['BELL  /  COSTA','TAN  /  SEN','OKORO  /  VARGA'].entries()){
      const t=160+j*95,c=j===0?green:white
      text(two(8*j)+' – '+two(8*j+8),449,t,29,quiet,'left',true)
      text(pair,661,t,32,c);box(449,t+45,609,2,line)
    }
    foot('MESS    /    THREE PLACES','RELIEF   08:00')
  }else if(key==='LIBRARY'){
    text('LAST DEPARTURE',41,146,43,ivory)
    text('P E L A G O S',44,198,24,green)
    for(let j=0;j<108;j++){
      const x=44+5*j,a=.5+.5*Math.sin(1.6*j+Math.sin(.23*j))
      const h=4+a*(58*Math.exp(-.022*j)+34*Math.exp(-((j-78)**2)/38))
      box(x,305-h,3,h*2,j<36?green:trace)
    }
    box(223,238,3,132,ivory)
    list(630,151,431,[['01','MERIDIAN'],['02','CALDERA'],['03','PELAGOS',green]],99)
    foot('HARBOUR RECORDINGS','03.3  /  10.0 s')
  }else if(key==='LOAD'){
    datum(41,134,'CADENCE TARGET','072','rpm',green)
    datum(41,281,'RESISTANCE','120','W')
    const profile=[.2,.3,.4,.5,.5,.85,.85,.85,.42,.42,.85,.85,.85,.42,.42,.85,.85,.85,.40,.28,.18]
    grid(431,131,602,226,56)
    profile.forEach((k,j)=>box(442+j*28,358-247*k,20,247*k,k>.75?ivory:green))
    for(let j=0;j<=3;j++)mid(two(j*7),446+j*193,391,22,quiet,true)
    foot('WORK   03 min    /    RECOVER   02 min','21 min')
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
    ring(320,274,19,gold,5,dark);mark(320,274,gold)
    mid('AFT',376,374,21,quiet)
    list(652,150,403,upper
      ?[['PORT','MESS'],['STARBOARD','WORKS'],['AFT','MAGAZINES'],['ACCESS','D1  /  D2']]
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
    list(610,148,452,[['HEAD A','ALIGNED',green],['HEAD B','ALIGNED',green],['TABLE','PARKED'],['SCAN','OFF']],74)
    foot('CALIBRATION    /    TWIN ARRAY','BED CLEAR')
  }else if(key.startsWith('REHEAT ')){
    const active=key.endsWith('A')
    arc(286,267,143,143,line,19,.73*pi,2.27*pi)
    if(active)arc(286,267,143,143,ivory,15,.73*pi,1.99*pi)
    for(let i=0;i<=20;i++){
      const a=pi*(.73+i*.077)
      stroke([164,176].map(r=>[286+r*Math.cos(a),267+r*Math.sin(a)]),quiet,3)
    }
    mid(active?'62°C':'OFF',286,253,65,active?ivory:quiet,true)
    mid(active?'HOLD':'IDLE',286,318,27,green)
    list(564,167,485,[['CHAMBER',active?'SEALED':'CLEAR'],['HEATER',active?'REGULATED':'OFF'],['DOOR',active?'LOCKED':'RELEASED']],91)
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
    for(let i=0;i<12;i++){
      const points=[]
      for(let j=0;j<18;j++){
        const a=i*tau/12+j*.027,r=43+5.34*j
        points.push([X+r*Math.cos(a),Y+r*Math.sin(a)])
      }
      stroke(points,i===9?ivory:green,9)
    }
    for(const r of [24,42,142])ring(X,Y,r,quiet,3)
    stroke([[X+16,106],[X-16,106],[X,138]],gold,3,gold)
    list(631,151,430,[['IMPELLER','Ti'],['BLADE COUNT','12'],['DEPOSITION','RADIAL',green],['NEXT','BALANCE']],72)
    foot('BUILD PLAN    /    ROTOR','AXIS   Z')
  }else if(key==='SPINDLE'){
    grid(40,109,598,293,30)
    const outline=[[72,86],[135,86],[155,48],[213,48],[228,29],[472,29],[494,48],[545,48],[567,31],[611,31]]
    stroke([...outline.map(([x,y])=>[x,256-y]),...outline.toReversed().map(([x,y])=>[x,256+y])],green,4,'#14404a')
    stroke([[51,256],[631,256]],quiet,2,'',[20,7])
    stroke([[226,208],[464,208],[447,193],[464,208],[447,222]],gold,4)
    stroke([[225,151],[273,151],[248,227]],ivory,3,ivory)
    list(668,151,396,[['CHUCK','LEFT'],['AXIAL FEED','+ Z',green],['CUT','FINISH'],['NEXT','GAUGE']],72)
    foot('STEM PROFILE    /    TURNING','SECTION  A')
  }else if(key==='DC ROUTING'){
    const x=300,y=237
    grid(36,112,538,257,30);ship(x,y,5.4)
    for(const [j,val] of data.seals.entries()){
      const a=x+(j?14:-8)*5.4
      box(a-4,y-46,8,92,val?gold:green)
      mid(j?'AFT':'FORE',a,390,22,quiet)
    }
    list(621,151,437,[...data.seals.map((v,i)=>[i?'AFT SEAL':'FWD SEAL',v===0?'SHUT':v===100?'OPEN':v+'%',v?gold:green]),['D8  03–05','CHARGE',green],['D8  06','ISOLATED',ivory]],72)
    foot('PRESSURE BOUNDARIES    /    D1','REPAIR BAY')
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
    list(629,146,434,[['SIDE RAILS','02'],['CROSSPIECES','02'],['JIG STOPS','04'],['SQUARE','CHECK',gold]],74)
    foot('ASSEMBLY    /    01 OF 03','NEXT   TRACKS')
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
    stroke([[136,118],[516,118],[498,104],[516,118],[498,132]],gold,4)
    if(key==='ROLLER'){
      for(const d of [-1,1]){
        ring(x+129*d,337,32,gold,4)
        stroke([[x+129*d-28,392],[x+129*d+28,392]],gold,5)
      }
      list(662,146,400,[['BRAKE','SET',gold],['SPEED','0 RPM'],['DRIVE','INHIBIT'],['CALIBRATION','READY',green]],74)
      foot('TEST STAND    /    04','LOAD CELL    /    ZERO')
    }else{
    list(662,146,400,[['TRACKS','P + S'],['WHEELS','04 EACH'],['FORWARD','TEST'],['REVERSE','TEST']],74)
    foot('ASSEMBLY    /    02 OF 03','NEXT   LINK')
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
    list(640,146,426,[['CONTROL','TX'],['ECHO','RX'],['OPTICS','TEST'],['CHECKSUM','MATCH',green]],74)
    foot('ASSEMBLY    /    03 OF 03','BENCH LOOPBACK')
  }
}
