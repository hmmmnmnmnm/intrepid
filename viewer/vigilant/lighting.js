// All positions and extents in [starboard, height, station] metres. The
// pressure deck, service tubes and upper deck overlap in plan.
import {roomLayout} from './routes.js'
const sat=x=>Math.min(1,Math.max(0,x))
const smooth=x=>sat(x)**2*(3-2*sat(x))
const deckFor=y=>y>1.57?'upper':y>0?'service':'deck'
const defaultRGB=warm=>warm?[1,.66,.38]:[.68,.86,1]
// Normalize the long throw from the upper deck's single central fixture
// and the smaller task wells at the back of the crew quarters.
const ceilingGain={
  // The B7 turn, seals and crossing have only one ceiling strip each.
  // Give the blue jambs and return pipes definition without adding lights.
  '01-C02':.34,'01-C03':.37,'01-C04':.29,'01-C05':.35,'01-P13':.38,
  '01-P06':.30,'01-S06':.30,'01-P09':.31,'01-S09':.31,
  '01-P02':.25,'01-S02':.25, '01-P03':.30,'01-S03':.30,
  '01-P05':.58,'01-S05':.56, '01-P07':.37,'01-S07':.31,
  '01-C09':.36,
  '01-P10':.078,'01-P12':.205,
  '02-P01':.176,'02-S01':.176,'01-S12':.31,
  '03-P01':.32,'03-P02':.31,'03-S01':.39,'03-S02':.36
}

// What a compartment is for. This decides which lamps the emergency supply
// keeps alight, and whether its sole is checker plate or a quieter mat.
export function roomUse(id){
  if(id==='01-C09'||id==='01-P07')return 'watch'
  if(id==='01-S05'||id==='01-S07')return 'care'
  if(/^(01-[PS]0[34]|01-P05|03-P0[129]|03-S09)$/.test(id))return 'rest'
  if(/^01-(P10|C0[678])$/.test(id))return 'issue'
  if(/^(01-[PS]1[012]|02-[PS]0[12]|03-S0[12])$/.test(id))return 'work'
  return id==='tube'?'crawl':'route'
}
// A fitting is chosen for a job. `cut` is the cosine where its reflector
// starts to shade the lamp, `focus` gathers the beam and `rake` leans it off
// the vertical. A bench is lit across its tools, a counter spreads onto the
// splashback, and the helm and the suit racks keep a tight pool.
const beams={
  console:{cut:.40,focus:3,rake:0},
  issue:{cut:.40,focus:3,rake:0},
  clinical:{cut:.28,focus:2,rake:0},
  craft:{cut:.33,focus:2.4,rake:.40},
  serving:{cut:.18,focus:1.5,rake:.22},
  rest:{cut:.34,focus:2.4,rake:0}
}
const trade=id=>/^(press|spindle|deposition|d8|optic|vault|bed)/.test(id)?'craft':
  /^(galley|pantry)/.test(id)?'serving':/^doctor/.test(id)?'clinical':
  /^berth/.test(id)?'rest':/^(eva|battleRescue)/.test(id)?'issue':'console'

export function lightLayout(spec){
  const {rooms,tubes,zoneAt}=roomLayout(spec)
  const byId=new Map(rooms.map(r=>[r.id,r]))
  const plans=new Map((spec.compartments||[]).map(r=>[r.id,r.rect]))
  // Lean away from the wall the lamp hangs on, square to the strip itself.
  function lean(f,rake){
    const rect=plans.get(f.room)
    if(!rake||!rect)return f.aim
    const [x,,z]=f.position,[u,,w]=f.axis
    let dx=(rect[0]+rect[2])/2-x,dz=(rect[1]+rect[3])/2-z
    const along=dx*u+dz*w
    dx-=along*u;dz-=along*w
    const off=Math.hypot(dx,dz)
    if(off<.08)return f.aim
    const beam=[f.aim[0]+rake*dx/off,f.aim[1],f.aim[2]+rake*dz/off],size=Math.hypot(...beam)
    return beam.map(v=>v/size)
  }
  // Old export pairs are useful when reviewing the new rig against R13.
  const records=spec.lighting||spec.fixtures.map(([x,y,z,p,w],i)=>{
    const zone=deckFor(y),room=zoneAt(zone,x,z)
    return {id:String(i),position:[x,y,z],zone,room,role:room==='tube'?'tube':'ceiling',
            power:p,color:defaultRGB(w),aim:[0,-1,0],axis:[0,0,1],size:[1.1,.63]}
  })
  const lights=records.map(f=>{
    const task=f.role==='task',tube=f.room==='tube',eva=f.room==='01-P10'
    // Luminous rectangles are in linear RGB. Roll off the near-field
    // response by the emitter's width to protect the helmet and chrome.
    const bridge=f.room==='01-C09',battle=f.room==='01-P07'
    const gain=task ? (eva ? .111 : f.id.startsWith('bed') ? .57 : f.id.startsWith('d8') ? .225 : .32) : tube ? .215 : ceilingGain[f.room]||.223
    const purpose=task?trade(f.id):roomUse(f.room)
    // Alternate warm and cool work pools. Retain a neutral overhead at
    // the forward consoles to separate the flight displays from the seats.
    let color=f.color
    // Warm segments of the command ring against the cool longitudinal rails.
    // Preserve the separate rescue light on the Relief bridge's port wall.
    if(bridge)color=f.color[0]>.9?[1,.58,.26]:[.49,.81,1]
    else if(battle)color=f.color[0]>.9?[1,.56,.28]:[.45,.79,1]
    // Skin and dressings have to be judged by the couch lamp. Keep it neutral.
    else if(purpose==='clinical')color=[.88,.80,.69]
    else if(f.id.startsWith('bed'))color=[1,.935,.835]
    else if(task&&!eva)color=[1,.64,.36]
    else if(f.room==='01-P12'&&f.position[2]>74)color=[.62,.81,1]
    else if(f.room==='01-S12'||f.room==='03-P02')color=[1,.77,.54]
    else if(f.room==='03-S01')color=[1,.83,.625]
    else if(['01-P02','01-S02'].includes(f.room)&&f.position[2]>33.5)color=[1,.685,.415]
    else if(!task&&color[0]===1)color=[1,.68,.416]
    const flux=color.map(v=>v*f.power*gain)
    const radius=task?2.32:tube?2.12:f.power<15?2.7:4.86
    const {cut,focus,rake}=task?beams[purpose]:{cut:0,focus:1,rake:0}
    // Spread the lamp over its real length. `norm` holds the level 1.3 m
    // below the middle of a strip, where the original point was balanced.
    const span=.5*(f.size?.[0]||0)
    return {...f,flux,task,radius,soft:task?(battle?.14:.068):tube?.086:bridge?.32:.21,
      purpose,cut,focus,beam:lean(f,rake),span,norm:1+.59*span}
  })
  // Diffuse screen spill follows the exported seat heights, including the
  // raised captain. Keep the four reflection slots for real light fixtures.
  const spill=[]
  for(const {id,eye:[x,y,z],target} of spec.seats||[]){
    const room=zoneAt('deck',x,z)
    if(room!=='01-C09'&&room!=='01-P07')continue
    const battle=room==='01-P07'
    const dx=battle?0:target[0]-x,dz=battle?-1:target[2]-z
    const len=Math.hypot(dx,dz),reach=battle?.70:.83
    // A screen is a white backlight behind its picture, the same white as the
    // rails overhead. It keeps the level it had and loses the cyan gel, which
    // carried a quarter of the red and turned webbing, cloth and a hand at
    // the desk one teal. The amber defence plot stays as it was.
    spill.push({room,position:[x+reach*dx/len,y-(battle?0:id==='captain'?.43:.37),z+reach*dz/len],
      aim:[-.97*dx/len,battle?-.24:.24,-.97*dz/len],
      flux:id==='battleDefence'?[2.15,.95,.36]:[.93,1.54,1.9],radius:1.72})
  }
  // A door plane joins the compartments immediately to either side. This
  // includes the wash cells nested in a cabin and the eight tube entries.
  const doors=[]
  for(const [key,g] of Object.entries(spec.gates)){
    if(!g.rect||g.kind!=='door')continue
    const [a,b,c,d]=g.rect,zone=g.zone||'deck',x=(a+c)/2,z=(b+d)/2
    const across=c-a<d-b,dx=across?.35:0,dz=across?0:.35
    const left=zoneAt(zone,x-dx,z-dz),right=zoneAt(zone,x+dx,z+dz)
    if(left&&right&&left!==right)doors.push({key,left,right,x,z,across,span:Math.max(c-a,d-b)*.5})
  }
  // Pressure doors carry a lime witness on each jamb, 1.4 m above the sole.
  // Let those strips wash the frame beside them, so the next threshold can be
  // found from along the passage. They are small lamps and stay in the field.
  const glow=[]
  for(const {key,left,right,x,z,across,span} of doors){
    const zone=spec.gates[key].zone||'deck'
    if(zone==='service')continue
    const h=1.4+(zone==='upper'?spec.levels?.upper?.deck??1.57:spec.deck??-2.86)
    for(const side of [-1,1])for(const jamb of [-1,1]){
      const out=.2*side,along=jamb*(span+.03)
      glow.push({room:side<0?left:right,position:[x+(across?out:along),h,z+(across?along:out)],
        aim:across?[side,0,0]:[0,0,side],flux:[.13,.40,.26],radius:1.05,rise:.8})
    }
  }
  function transmission(room,light,x,z,pose){
    if(room===light.room)return 1
    // Open-plan areas with separate registry entries and no partition.
    const own=byId.get(room),other=byId.get(light.room)
    if(own&&other&&((room.endsWith('05')&&other.id===room.slice(0,4)+'03')||
                    (room.endsWith('03')&&other.id===room.slice(0,4)+'05'))&&/^01-[PS]/.test(room))return 1
    for(const d of doors){
      if(!((d.left===room&&d.right===light.room)||(d.right===room&&d.left===light.room)))continue
      const open=smooth(pose[d.key]||0)
      if(open===0)return 0
      const [u,,v]=light.position
      const t=d.across?(d.x-x)/(u-x):(d.z-z)/(v-z)
      if(!(t>=0&&t<=1))return 0
      const cross=d.across?z+t*(v-z)-d.z:x+t*(u-x)-d.x
      return open*smooth((d.span*open+.14-Math.abs(cross))/.26)
    }
    return 0
  }
  // Keep the five strongest candidates in order as the register is read.
  // The renderer passes `into` and reads `count`, which reuses its records
  // from frame to frame. Other callers get a fresh result each time.
  const best=Array.from({length:5},()=>({light:null,weight:0,score:0}))
  function select(eye,forward,zone,pose={},into){
    const {x,y,z}=eye
    const room=zoneAt(zone==='car'?'deck':zone,x,z)
    let found=0
    for(const f of lights){
      if(f.zone!==zone&&!(zone==='car'&&f.zone==='deck'))continue
      const dx=f.position[0]-x,dy=f.position[1]-y,dz=f.position[2]-z
      const d2=dx*dx+dy*dy+dz*dz
      if(d2>42)continue
      const through=transmission(room,f,x,z,pose)
      if(!through)continue
      const ahead=Math.max(-2,Math.min(2.5,dx*forward.x+dy*forward.y+dz*forward.z))
      const weight=through*smooth((42-d2)/22)
      const score=weight*(f.task?1.32:1)/(1.65+d2-1.64*ahead)
      let place=found
      while(place>0&&best[place-1].score<score)place--
      if(place>4)continue
      const last=Math.min(found,4),record=best[last]
      for(let i=last;i>place;i--)best[i]=best[i-1]
      record.light=f;record.weight=weight;record.score=score
      best[place]=record
      found=Math.min(5,found+1)
    }
    const cutoff=found>4?best[4].score:0
    const result=into||{room,near:[]},count=Math.min(4,found)
    result.room=room
    for(let i=0;i<count;i++){
      const {light,weight,score}=best[i],slot=result.near[i]||(result.near[i]={light:null,weight:0,score:0})
      slot.light=light;slot.score=score
      slot.weight=weight*smooth((score-cutoff)/(.007+.57*cutoff))
    }
    if(into)into.count=count
    return result
  }
  return {rooms,tubes,zoneAt,lights,spill,glow,doors,select}
}

// Low-frequency bounce stays attached to the deck as the four glossy
// highlights move. Rasterize owner cells from large to small at 3 x 4 x 2.5
// samples/m. All axes fit the WebGL2 minimum 3-D texture limit.
export function deckField({rooms,tubes,lights,spill=[],glow=[]}){
  const nx=132,ny=30,nz=240
  const dx=3,dy=4,dz=2.5,x0=-22,y0=-3.125
  const cells=nx*ny*nz,owner=new Uint8Array(cells)
  const ids=new Map(rooms.map((r,i)=>[r.id,i+1]))
  ids.set('tube',rooms.length+1)
  const idx=(x,y,z)=>x+nx*(y+ny*z)
  const clampIndex=(p,n)=>Math.min(n,Math.max(0,Math.round(p)))
  const ix=x=>clampIndex((x-x0)*dx,nx)
  const iy=y=>clampIndex((y-y0)*dy,ny)
  const iz=z=>clampIndex(z*dz,nz)
  function paint(id,[a,b,c,d],low,high){
    const x=ix(a),u=ix(c),v=iy(high),t=iz(d)
    for(let z=iz(b);z<t;z++)for(let y=iy(low);y<v;y++)owner.fill(ids.get(id),idx(x,y,z),idx(u,y,z))
  }
  for(const r of [...rooms].reverse()){
    const [lo,hi]=r.zone==='upper'?[1.57,4]:r.zone==='service'?[-.31,1.57]:[-2.93,-.31]
    for(const rect of r.rects)paint(r.id,rect,lo,hi)
  }
  for(const r of tubes)paint('tube',r.rect,r.height-.65,r.height+.51)
  const rgb=new Float32Array(cells*3)
  for(const f of [...lights,...spill,...glow]){
    const [u,h,v]=f.position,[r,g,b]=f.flux,R=f.radius
    const room=ids.get(f.room)
    if(!room)continue
    // Measure from the nearest part of the strip. Two metres of lamp then
    // light two metres of bench, and the wall follows the length of a cove.
    const beam=f.beam||f.aim,span=f.span||0,gain=f.norm||1,focus=f.focus||(f.task?3:1)
    const [ax,ay,az]=f.axis||[0,0,1],ex=span*Math.abs(ax),ez=span*Math.abs(az)
    const a=ix(u-R-ex),c=ix(u+R+ex),start=iy(h-R),end=iy(h+(f.rise??(f.aim[2]>.9?R:.25))),last=iz(v+R+ez)
    for(let z=iz(v-R-ez);z<last;z++)for(let y=start;y<end;y++){
      const Y0=(y+.5)/dy+y0-h,Z0=(z+.5)/dz-v
      for(let x=a;x<c;x++){
        const k=idx(x,y,z)
        if(owner[k]!==room)continue
        const X0=(x+.5)/dx+x0-u,t=Math.max(-span,Math.min(span,X0*ax+Y0*ay+Z0*az))
        const X=X0-t*ax,Y=Y0-t*ay,Z=Z0-t*az,D=X*X+Y*Y+Z*Z
        if(D>=R*R)continue
        const cone=(X*beam[0]+Y*beam[1]+Z*beam[2])/Math.sqrt(.01+D)
        const pool=gain*(1-D/(R*R))**2/(D+.38+.8*span*Math.sqrt(D))
        const E=pool*(.12+.88*sat(cone)**focus)
        rgb[k*3]+=r*E;rgb[k*3+1]+=g*E;rgb[k*3+2]+=b*E
      }
    }
  }
  const data=new Uint8Array(cells*4)
  for(let k=0;k<cells;k++){
    for(let i=0;i<3;i++)data[k*4+i]=Math.round(255*rgb[k*3+i]/(2+rgb[k*3+i]))
    data[k*4+3]=owner[k]
  }
  return {data,nx,ny,nz,origin:[x0,y0,0],scale:[dx/nx,dy/ny,dz/nz],ids}
}

// Light follows the plant. With no converter on line the watch, the patient
// and the suit racks keep most of theirs, the route out keeps enough to walk
// by and the workshops go dark. These are fractions of the normal practicals
// and only change the picture. SCS has one essential load and keeps it.
const reserve={watch:.46,care:.50,issue:.42,crawl:.34,route:.30,work:.20,rest:.16}
// Checker plate belongs where people carry things. Mats are quieter underfoot.
const matting={watch:.7,care:1,rest:1}
const bunks={'01-P03':['privacy1','privacy2','privacy3'],'01-S03':['privacy4','privacy5','privacy6'],
  '03-P09':['privacy7','privacy8'],'03-S09':['privacy9','privacy10']}
// One RGBA texel for each owner id in the field: practical level, matting.
// Entry 0 is everywhere outside the rooms and never changes.
export function practicals(ids){
  const size=Math.max(64,...[...ids.values()].map(n=>n+1)),data=new Uint8Array(4*size)
  const rows=[...ids].map(([id,n])=>({id,n,use:roomUse(id),shutters:bunks[id]}))
  for(let i=0;i<size;i++){data[4*i]=255;data[4*i+3]=255}
  for(const r of rows)data[4*r.n+1]=Math.round(255*(matting[r.use]||0))
  let last=-1
  const drawn=(r,pose)=>{
    let sum=0
    for(const key of r.shutters)sum+=pose?.[key]||0
    return Math.round(16*sum/r.shutters.length)
  }
  function update(state){
    const mains=state?.os?.units===0?0:1
    let stamp=mains
    for(const r of rows)if(r.shutters)stamp=stamp*17+drawn(r,state?.pose)
    if(stamp===last)return false
    last=stamp
    for(const r of rows){
      // A cabin dims as its sleepers draw their shutters.
      const quiet=r.shutters?1-.45*drawn(r,state?.pose)/16:1
      data[4*r.n]=Math.round(255*quiet*(mains||reserve[r.use]))
    }
    return true
  }
  update()
  return {data,size,update,level:id=>ids.has(id)?data[4*ids.get(id)]/255:1}
}

// A machine brings up its own worklight while the job is running.
const machines={doctor:'MEDICAL',spindle:'SPINDLE',deposition:'DEPOSITION',d8test:'ROLLER'}
export function fixtureDuty(light,state){
  const job=light.task&&machines[light.id]
  return job?state?.os?.jobs?.[job]?1.25:.92:1
}
