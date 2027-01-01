import {glass, white, cool, amber, green, red, text, line, dim, black, percent, signed, bearing, clock} from './lcd.js'
import {commandPlot, horizon, systemsPlot} from './flightplot.js'
import {design} from './stations.js'

const {power}=design.systems
const bus=power.plants*power.maxGWEach
const roles={
  console0:['01','HELM','FLIGHT DIRECTOR',horizon],
  console3:['02','OPERATIONS','POWER DISTRIBUTION',systemsPlot],
  console4:['03','COMMAND','SHIP STATUS',commandPlot]
}
export const faces={console0:[1600,400],console3:[1600,400],console4:[1600,400],overhead:[1000,200]}

function casing(p,key,r){
  const {mark,path,box,c}=p
  const [tag,role,caption,plot]=roles[key]
  const ink=key==='console0'?amber:key==='console3'?green:cool
  p.frame(1600,400)
  // Shoulders of the continuous LCD. The brightest information sits on
  // three flat surfaces, with a dark gutter where each side curves away.
  for(const x of [22,1225]){
    path('#122834',0,x,15,x+355,15,x+355,46,x+342,59,x,59)
    const div=x===22?400:1200
    box(dim,div,19,2,362)
    box(line,div-1,32,4,57);box(line,div-1,311,4,57)
    box(line,x,369,354,2)
  }
  path(ink,0,22,15,84,15,74,59,22,59)
  mark(black,31,48,36,tag,43,'center')
  mark(white,25,98,36,role,177)
  mark(text,19,357,37,'SC–07',74,'right',true)
  mark(cool,23,1237,37,caption,254)
  // Three notch positions identify the station even without colour.
  for(let i=1;i<=3;i++)path(i<=Number(tag)?ink:line,0,1497+i*15,49,1508+i*15,24,1517+i*15,24,1506+i*15,49)
  // Fine index at the lower edge of the glass, clear of the control zones.
  for(const x of [24,1225])for(let j=0;j<45;j++)box(j%5?dim:line,x+8*j,376,2,j%5?4:9)
  c.save();c.translate(800,200)
  p.grid(-320,-160,640,320,40)
  for(const s of [-1,1]){
    const x=s*375
    for(let i=-15;i<=15;i++)box(i%5?dim:line,x,-1+i*11,-s*(i%5?7:17),2)
    path(ink,3,x-s*42,-178,x-s*10,-178,x,-168,x,-154)
    path(ink,3,x-s*42,178,x-s*10,178,x,168,x,154)
  }
  plot(p,r)
  c.restore()
}

function row(p,x,y,label,value,ink=white){
  p.mark(text,24,x,y,label,137,'left',true)
  p.mark(ink,29,x+334,y,value,192,'right')
}
function strip(p,x,y,label,n,ink=cool){
  const f=n<=.2?amber:ink
  row(p,x,y,label,percent(n)+'%',f)
  p.scale(x,y+21,333,n,f,9)
}
function action(p,x,key,title,hint){
  const {path,mark,box}=p
  path(p.fade(x,300,x,367,'#16323e','#10232d'),0,x,300,x+352,300,x+352,354,x+339,367,x,367)
  if(key){
    box(amber,x+10,311,46,44)
    mark(black,31,x+33,332,key,38,'center')
    mark(white,27,x+75,332,title,203)
    path(amber,4,x+310,322,x+321,333,x+310,344)
  }else{
    box(cool,x,300,5,67)
    mark(text,22,x+15,333,title,121,'left',true)
    mark(white,28,x+331,333,hint,192,'right')
  }
}
function command(p,r){
  const {box,mark}=p
  mark(text,21,31,94,r.mode==='jump'?'DESTINATION':'REFERENCE',167,'left',true)
  mark(r.breach?red:green,22,364,94,r.state.toUpperCase(),171,'right')
  mark(white,45,30,141,r.course.toUpperCase(),336)
  box(line,31,180,335,2)
  row(p,31,213,r.unit.toUpperCase(),r.value==='Locked'?'LOCKED':r.value,amber)
  const contact=r.mode==='track'||r.offset&&!r.skim
  if(contact)row(p,31,264,'CLOSING',r.valid?signed(r.closing,1)+' m/s':'—')
  else row(p,31,264,'SECTOR',r.name.toUpperCase())
  action(p,24,r.linked?'N':null,r.linked?'CHART':'BEARING',r.mode==='jump'?'INERTIAL':r.heading==null?'—':bearing(r.heading)+'°')
  const {free,sealed}=r.manifest, occupied=r.capacity-free
  row(p,1234,101,'FREIGHT',occupied+' / '+r.capacity+' TEU')
  const width=336/r.capacity
  for(let i=0;i<r.capacity;i++){
    const x=1234+i*width
    box(i<sealed?amber:i<occupied?cool:line,x,134,width-5,25)
    if(i>=occupied)box(black,x+2,136,width-9,21)
  }
  strip(p,1234,193,'HULL',r.hull,green)
  strip(p,1234,249,'SHIELD',r.shield)
  action(p,1225,r.linked?'P':null,r.linked?'SYSTEMS':'BUS LOAD',Math.round(r.watts)+' GW')
}
function helm(p,r){
  const {mark,box,path}=p
  const jump=r.mode==='jump'
  mark(text,23,30,95,r.skim?'AIRSPEED':'VELOCITY',222,'left',true)
  mark(cool,26,365,95,jump?'× c':'m/s',107,'right')
  mark(white,79,27,151,r.speed.toFixed(r.speed<50?1:0),334)
  box(line,31,206,335,2)
  strip(p,31,240,r.skim?'INTAKE':'THRUST',r.thrust,amber)
  action(p,24,null,'CONTROL',r.state.toUpperCase())
  const tracking=r.director
  mark(text,23,1235,94,jump?'DESTINATION':'NAV FIX',194,'left',true)
  if(tracking?.aft)mark(amber,23,1568,94,'AFT',104,'right')
  mark(white,40,1235,141,r.course.toUpperCase(),333)
  box(line,1235,178,335,2)
  row(p,1235,212,r.unit.toUpperCase(),r.value,amber)
  if(r.skim)row(p,1235,260,'SEPARATOR',Math.round(r.flow)+' kg/s')
  else if(r.offset||r.contacts)row(p,1235,260,'CLOSING',r.valid?signed(r.closing,1)+' m/s':'—')
  else row(p,1235,260,'TORCH FUEL',percent(r.fuel)+'%')
  path(line,1.8,1235,294,1568,294)
  row(p,1235,333,jump?'FIELD BUS':'HEADING',jump?r.jump+' GW':r.heading==null?'—':bearing(r.heading)+'°',cool)
}
function operations(p,r){
  const {mark,box}=p
  mark(text,23,31,94,'BUS DRAW',171,'left',true)
  mark(cool,23,364,94,'/ '+bus+' GW',154,'right')
  mark(r.watts?white:red,75,26,149,Math.round(r.watts),330)
  p.scale(31,200,334,r.watts/bus,cool,13)
  row(p,31,250,'ROUTED',r.routed+' GW')
  row(p,31,296,r.mode==='jump'?'FIELD':'DRIVE LIMIT',(r.jump||r.driveLimit)+' GW',amber)
  row(p,31,341,'DIAMOND',r.diamond.toFixed(2)+' kg')
  strip(p,1234,97,'TORCH FUEL',r.fuel)
  strip(p,1234,162,'HULL',r.hull,green)
  strip(p,1234,227,'PRESSURE',r.pressure,r.breach?red:green)
  box(line,1234,282,334,2)
  row(p,1234,326,'PORT FEED',r.seal,r.breach?red:green)
}

function annunciator(p,r){
  const {mark,box,path}=p
  p.frame(1000,200)
  const fail=!r.watts, alarm=fail||r.breach
  const tone=alarm?red:r.fuel<=.2?amber:green
  const caption=fail?'BUS TRIP':r.breach?r.seal:r.fuel<=.2?'LOW FUEL':r.state.toUpperCase()
  const base=alarm?'#481f19':'#102834'
  path(base,0,15,15,319,15,319,170,303,185,15,185)
  box(tone,15,15,7,170)
  mark(white,26,43,51,alarm?'MASTER ALARM':r.name.toUpperCase(),255)
  mark(tone,49,42,108,caption,254)
  mark(text,22,43,156,r.breach?'JUMP INHIBITED':'INTREPID    /    '+design.crew.complement+' CREW',240,'left',true)
  for(const [i,label,num,f] of [[0,'HULL %',percent(r.hull),r.hull],[1,'FUEL %',percent(r.fuel),r.fuel],[2,'BUS GW',Math.round(r.watts),r.watts/bus]]){
    const x=340+i*129
    mark(text,22,x+54,47,label,108,'center')
    mark(i<2&&f<=.2?amber:white,46,x+54,104,num,110,'center')
    p.scale(x,147,108,f,i===2?amber:cool,11)
  }
  box(line,735,27,2,146)
  mark(text,21,763,48,'MISSION TIME',209)
  mark(white,48,761,103,r.clock||clock(r.time),212)
  mark(alarm?tone:cool,21,764,154,alarm?'AIR   '+percent(r.pressure)+'%':r.course.toUpperCase(),208)
}

export function paintFace(c,key,r){
  const p=glass(c)
  if(key==='overhead')return annunciator(p,r)
  casing(p,key,r)
  if(key==='console0')helm(p,r)
  if(key==='console3')operations(p,r)
  if(key==='console4')command(p,r)
}
