// Flight-computer inputs, shared by the cockpit and the walkable bridge.
// Instruments are observers only. Nothing below is part of a save.
import {clamp,dot,len,sub,targetOf,unrotate,forward,byId} from './math.mjs'
import {clock,degree} from '../viewer/stage/lcd.js'
import {makePanels} from '../viewer/stage/panels.js'
import {CAPACITY,hold} from './trade.mjs'
import {rating} from './power.mjs'
import {shipSpeed,SECTORS} from './navigation.mjs'
import {streamOffset} from './scoop.mjs'

const paper='#e5eae4',amber='#ffb153',cyan='#85c8ce',ice='#93adb1',good='#9dcead',alarm='#ff6e50'
const line='#25444e',trace='#4a717c',tau=Math.PI*2
const names={...SECTORS,berth:'Caldera 09'}
const unit=x=>clamp(x,0,1)
const distance=m=>m<1000?Math.round(m)+' M':(m/1000).toFixed(2)+' KM'
const pct=n=>Math.round(unit(n)*100)

function attitude(s,surface){
  const q=s.scoop
  if(q.active)return {pitch:q.pitch/degree,bank:q.bank/degree,heading:(360+q.x*.00035/degree)%360}
  if(surface||s.landed||s.nav.jumping)return {pitch:0,bank:0,heading:null}
  const [x,,z]=forward(s.flight.q),u=unrotate(s.flight.q,[0,1,0])
  const pole=Math.hypot(x,z)<1e-6
  return {pitch:Math.asin(clamp(-u[2],-1,1))/degree,bank:pole?0:-Math.atan2(u[0],u[1])/degree,
    heading:pole?null:(360+Math.atan2(x,-z)/degree)%360}
}

// Target-up is the bow, fore is -Z. The square-root range scale separates
// close contacts. Plot the fix last so small rocks cannot cover the symbol.
function traffic(s,range){
  const limit=Math.max(1000,2**Math.ceil(Math.log2(Math.max(1,range))))
  const contacts=[]
  let director,focus
  for(const m of s.entities){
    if(m.dead)continue
    const v=unrotate(s.flight.q,sub(m.p,s.flight.p))
    const d=len(v)
    if(d>limit*1.6)continue
    const mag=Math.hypot(v[0],v[2])
    const dr=clamp(Math.sqrt(d/limit)*133,32,134)
    const point={x:mag?dr*v[0]/mag:0,y:mag?dr*v[2]/mag:v[1]>0?-dr:dr,
      elevation:Math.atan2(v[1],mag)/degree,selected:m.id===s.target,rock:m.kind==='rock',
      hostile:m.hostile,scanned:m.scanned}
    if(point.selected){
      focus=point
      director=v[2]>=-1e-6?{aft:true}:{x:310*v[0]/-v[2],y:-310*v[1]/-v[2]}
    }else contacts.push(point)
  }
  if(focus)contacts.push(focus)
  return {contacts,director,scope:distance(limit)}
}

export function readings(s,surfaceFrame=false){
  const {flight:f,damage:d,nav:n,voyage:v,approach:a,scoop:q,power:p}=s
  const active=a.active?byId(s,a.id):v.docked?byId(s,'station'):targetOf(s)
  const rel=active&&sub(active.p,f.p),range=rel?len(rel):0
  const auto=a.active?a.guided||a.phase==='settle'||a.outbound:q.active?q.guided||q.outbound:f.assist
  const name=names[s.place]||'Transit'
  const home=s.place==='berth'?'orbit':s.place
  // The navigation screen may be previewing a destination. Only pin a
  // cleared leg or an active passage on the physical ship.
  const destination=n.jumping?n.destination:s.mode==='campaign'?s.mission.jumpTo:''
  const leg={from:names[home]?.toUpperCase()||'TRANSIT',
    to:destination!==home?names[destination]?.toUpperCase()||'':'',
    crossing:n.jumping,linked:s.view==='cockpit'}
  let course=active?.name?.split(' · ')[0]||'Open space'
  let state=auto?'Guided':'Manual'
  let value=active?distance(range):'No fix',unit='Range'
  let closing=0,mode,detail
  if(n.jumping){
    mode='jump'
    state='In transit'
    course=names[n.destination]||'Transit'
    unit='Passage'
    value=pct(n.progress)+'%'
    detail={progress:n.progress}
  }else if(a.active){
    mode='approach'
    unit=a.surface?'Altitude':'Clearance'
    value=distance(Math.max(0,a.clearance))
    closing=a.closing
    const tol=Math.max(a.tolerance,.2)
    // As on the HUD this is the position of our ship in the capture
    // plane, not a steering command. Forward replaces up for a landing.
    detail={offset:[a.offset[0]/tol,-a.offset[1]/tol],phase:a.phase,surface:a.surface,lock:a.lock}
  }else if(v.docked||s.landed){
    mode=v.docked?'dock':'land'
    state=v.docked?'Moored':'Landed'
    course=v.docked?active?.name||name:s.place==='berth'?'Pad 09':name
    unit=v.docked?'Collar':'Gear'
    value='Locked'
  }else if(q.active){
    mode='skim'
    course='Pelagos stream'
    unit='Pressure'
    value=q.pressure.toFixed(1)+' kPa'
    detail={skim:true,offset:streamOffset(q),phase:q.outbound?'Exit':q.pressure>q.high?'High':q.pressure<q.low?'Low':'In band'}
  }else{
    mode='track'
    closing=range?dot(sub(f.v,active.v),rel)/range:0
    if(!active&&f.assist)state='Hold'
    if(s.view==='walk')state='Standby'
    detail=traffic(s,range)
  }
  const locked=mode==='jump'||mode==='land'||mode==='dock'
  const thrust=q.active?q.open:locked||s.view==='walk'?0:f.thrust
  const speed=n.jumping?rating.fieldC:q.active?q.speed:locked?0:shipSpeed(s)
  const sealed=d.isolated||d.repair>=.5
  const seal=d.breach?(sealed?'ISOLATED':'AIR LOSS'):d.bot||d.manual?'REPAIR':'SEALED'
  return {name,course,range,closing,state,auto,unit,value,thrust,speed,mode,...detail,...attitude(s,surfaceFrame),
    leg,linked:leg.linked,valid:!!active||a.active,fuel:p.propellant/rating.propellant,
    shield:d.shield/100,hull:d.hull/100,pressure:d.pressure,seal,breach:d.breach,
    watts:p.draw,flow:q.active?q.flow:p.flow,driveLimit:p.drive,jump:p.jump,diamond:p.diamond,
    routed:(p.jump||p.drive)+p.shields+p.weapons+p.services,
    capacity:CAPACITY,manifest:hold(s.trade),time:s.time,clock:clock(s.time)}
}

function display(c,w,h){
  c.textBaseline='middle'
  const paint=(ink,x,y,dx,dy)=>{c.fillStyle=ink;c.fillRect(x,y,dx,dy)}
  const stroke=(ink,t)=>{c.strokeStyle=ink;c.lineWidth=t;c.stroke()}
  const text=(v,x,y,size=19,ink=paper,align='left',width=w)=>{
    c.font='bold '+size+'px Arial,sans-serif'
    c.fillStyle=ink
    c.textAlign=align
    c.fillText(String(v).toUpperCase(),x,y,width)
  }
  const path=(ink,t,...coords)=>{
    c.beginPath()
    for(let j=0;j<coords.length;j+=2)c.lineTo(coords[j],coords[j+1])
    stroke(ink,t)
  }
  const arc=(x,y,r,ink,t=2,from=0,to=tau)=>{
    c.beginPath();c.arc(x,y,r,from,to)
    stroke(ink,t)
  }
  const ticks=(x,y,r,n,from=0,span=tau,lit=0,ink=cyan)=>{
    c.save()
    c.translate(x,y)
    c.rotate(from)
    for(let i=0;i<n;i++){
      paint(i<lit*n?ink:trace,r-(i%5?7:14),-1.3,i%5?7:14,2.6)
      c.rotate(span/n)
    }
    c.restore()
  }
  const meter=(x,y,r,label,n,v,ink)=>{
    const from=.381*tau,span=.738*tau
    arc(x,y,r,line,8,from,from+span)
    if(n>.001)arc(x,y,r,ink,8,from,from+span*unit(n))
    ticks(x,y,r+17,46,from,span,unit(n),ink)
    text(v,x,y-2,r*.54,paper,'center',r*1.65)
    text(label,x,y+.58*r,r*.265,ink,'center',r*1.6)
  }
  function deck(){
    // An anti-glare surface catches the overhead strip along its lip.
    // Dim the grid and keep the bright ink for the live needles.
    const background=c.createLinearGradient(0,0,0,h)
    if(background){
      background.addColorStop(0,'#17272d')
      background.addColorStop(.23,'#07141c')
      background.addColorStop(1,'#050d14')
    }
    paint(background||'#08151d',0,0,w,h)
    for(let x=0;x<=w;x+=36)paint('#15262c',x,0,1,h)
    for(let y=0;y<=h;y+=36)paint('#15262c',0,y,w,1)
    paint(trace,0,0,w,2)
    for(const x of [0,w-54]){
      paint(cyan,x,0,54,4)
      paint(trace,x,h-4,54,4)
    }
  }
  return {paint,text,path,arc,ticks,meter,deck}
}

// The wall monitor and the tilted reader on the repair bench share one
// texture. Put the most urgent readings at left, clear of the test coil.
function workshopFace(c,s,r){
  const {paint,text,meter,path,deck}=display(c,1024,576)
  const d=s.damage,busy=d.manual||d.bot,held=d.isolated||d.repair>=.5
  const ink=d.breach?(held?amber:alarm):busy?cyan:good
  const status=d.breach?(d.repair>=.5?'Test seal':held?'Isolated':'Breach'):busy?'Repair':'Sealed'
  deck()
  paint(d.breach?'#491b18':'#093548',0,0,1024,77)
  paint(ink,0,0,9,77)
  text(status,31,41,43,ink)
  text(d.breach?'Port trunk   /   07':'Engineering   /   07',985,41,31,paper,'right')
  meter(175,238,102,'Air %',d.pressure,pct(d.pressure),ink)
  meter(492,238,102,'Hull %',r.hull,pct(r.hull),cyan)
  paint(trace,653,101,2,443)
  for(const [label,x] of [['P',756],['S',923]]){
    const output=r.watts/(2*rating.plant)
    text(label+'  /  450',x,126,25,ice,'center')
    paint(line,x-26,168,52,249)
    paint(cyan,x-12,168,24,249)
    for(let i=0;i<9;i++){
      const y=180+i*28
      const colour=(9-i)<=Math.ceil(9*output)?amber:ice
      path(colour,4,x-59,y-6,x-39,y-12,x+39,y-12,x+59,y-6,x+59,y+3,x+38,y+10,x-38,y+10,x-59,y+3,x-59,y-6)
      paint('#0b3241',x-48,y-6,96,11)
      paint(colour,x-41,y+3,82,3)
    }
    text((r.watts/2).toFixed(1),x,467,37,paper,'center',148)
    text('GW',x,514,22,ice,'center')
  }
  const action=busy?(d.manual?'Local weld':'Patch   /   D8'):d.breach?'Await seal':'Port torch'
  const value=busy?d.repair:d.drive
  text(action,34,418,34,ice)
  text(pct(value)+'%',610,418,38,ink,'right')
  for(let i=0;i<32;i++)paint(i<Math.round(value*32)?ink:line,35+i*18,458,14,29)
  text(d.breach?'Jump inhibited':r.clock,34,528,27,ink)
  text(Math.round(r.watts)+' GW',610,528,27,paper,'right')
}

export function createCommandDeck(T,root,doc,copySampler){
  const panels=makePanels(T,root,doc,copySampler,true)
  const ray=new T.Raycaster(),pointer=new T.Vector2()
  let last,previous,room=false
  function update(s,active,workshop=false,surfaceFrame=false){
    const next=active?'bridge':workshop?'workshop':false
    if(next!==room){
      room=next;last=null
      if(!room)panels.update(false)
    }
    if(!room)return
    // Fast instruments run at 5 Hz. Mode changes, commands while paused,
    // and an alarm or its acknowledgement bypass the clock gate.
    const now=Math.floor(s.time*5),p=s.power,d=s.damage
    const freight=s.landed||s.voyage.docked?hold(s.trade):null
    const stamp=[now,s.target,s.place,s.view,s.landed,s.voyage.docked,s.approach.active,s.scoop.active,
      surfaceFrame,freight?.free,freight?.sealed,p.propellant<=rating.propellant*.2,
      s.nav.jumping,s.nav.destination,s.mission.jumpTo,d.breach,d.isolated,d.bot,d.manual,d.repair>=.5,p.draw,p.drive,
      p.shields,p.weapons,p.services,s.flight.assist,s.approach.guided,s.scoop.guided].join('/')
    if(previous===s&&last===stamp)return
    last=stamp;previous=s
    const r=readings(s,surfaceFrame)
    panels.update(room,r,key=>{
      // No radar sweep on the systems glass, no attitude tick on the
      // annunciators. Avoid texture uploads if the printed values agree.
      if(key==='console1')return [r.leg.from,r.leg.to,r.leg.crossing,r.linked].join('/')
      if(key==='console4'&&(r.mode==='land'||r.mode==='dock'))
        return [r.mode,r.linked,r.course,r.name,r.manifest.free,r.manifest.sealed,r.breach,
          pct(r.fuel),pct(r.hull),pct(r.shield),Math.round(r.watts)].join('/')
      if(key==='console3')return [r.watts,r.routed,r.driveLimit,r.jump,r.diamond.toFixed(2),
        pct(r.fuel),pct(r.hull),pct(d.pressure),r.seal,r.breach,r.mode==='jump',r.skim,!!r.thrust].join('/')
      if(key==='overhead')return [r.name,r.course,r.clock,r.state,r.seal,r.breach,
        pct(d.pressure),pct(r.fuel),r.fuel<=.2,pct(r.hull),Math.round(r.watts)].join('/')
      if(key==='console0')return [r.mode,r.course,r.state,r.value,r.speed,r.thrust,r.closing,
        r.pitch,r.bank,r.heading,r.director?.x,r.director?.y,r.director?.aft,pct(r.fuel),
        r.mode==='jump'?now:r.skim?Math.round(r.flow):'',r.jump].join('/')
      return stamp
    },c=>workshopFace(c,s,r))
  }
  function pick(camera,x,y){
    const panel=panels.command
    if(room!=='bridge'||!panel?.image)return
    pointer.set(x,y)
    ray.setFromCamera(pointer,camera)
    const hit=intersect(panel)
    function intersect({mesh,mat}){
      const contact=ray.intersectObject(mesh,false)[0]
      if(contact?.face&&Array.isArray(mesh.material)&&mesh.material[contact.face.materialIndex]!==mat)return
      return contact
    }
    // The same chart material is also on the far port wall. Only a
    // touch on the little glass within reach of the chair opens it.
    if(!hit?.uv){
      for(const chart of panels.charts)if(intersect(chart)?.distance<1.5)return 'nav'
      return
    }
    const uv=panel.image.transformUv(hit.uv)
    if(uv.x<.26)return 'nav'
    if(uv.x>.74)return 'engineering'
  }
  function dispose(){panels.dispose();room=false;previous=null}
  return {update,pick,dispose}
}
