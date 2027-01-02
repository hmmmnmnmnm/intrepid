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
// An overhead strip is louvred and keeps its light beneath it. This gathers
// its pool in the bounce volume by the kind of room. A passage or a shop
// falls away up its bulkheads and a sickbay stays even. The four nearest
// lamps are drawn as they were.
const louvre={route:1.6,work:1.5,issue:1.45,watch:1.4,rest:1.3,care:1.15}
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
    const {cut,focus,rake}=task?beams[purpose]:{cut:0,focus:louvre[purpose]||1,rake:0}
    // Spread the lamp over its real length. `norm` holds the level 1.3 m
    // below the middle of a strip, where the original point was balanced.
    const span=.5*(f.size?.[0]||0)
    return {...f,flux,task,radius,soft:task?(battle?.14:.068):tube?.086:bridge?.32:.21,
      purpose,cut,focus,beam:lean(f,rake),span,norm:1+.59*span}
  })
  // Diffuse screen spill follows the exported seat heights, including the
  // raised captain. Keep the four reflection slots for real light fixtures.
  const spill=[],shade=[]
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
    // The desk and the seat stand between the deckhead and the sole. Each
    // keeps part of the fill off the plate beneath it, which beds a pedestal
    // and leaves the knee well darker than the aisle. Half-widths are across
    // and along the sitter's sight line. Nothing above the desk top changes.
    const ux=dx/len,uz=dz/len
    shade.push({room,centre:[x+.8*reach*ux,z+.8*reach*uz],facing:[ux,uz],half:[battle?.56:.70,.40],
        top:y-(battle?.52:id==='captain'?.56:.50),depth:.46},
      {room,centre:[x+.05*ux,z+.05*uz],facing:[ux,uz],half:[.40,.40],top:y-.80,depth:.40})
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
      // Stand the proxy off the jamb and turn it to face the frame. A strip let
      // into a jamb lights the frame and the edge of the leaf before the air.
      const out=.45*side,along=jamb*(span+.03)
      glow.push({room:side<0?left:right,position:[x+(across?out:along),h,z+(across?along:out)],
        aim:across?[-side,0,0]:[0,0,-side],flux:[.30,.92,.60],radius:1,rise:.8})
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
  return {rooms,tubes,zoneAt,lights,spill,glow,doors,shade,select}
}

// Low-frequency bounce stays attached to the deck as the four glossy
// highlights move. Rasterize owner cells from large to small at 3 x 4 x 2.5
// samples/m. All axes fit the WebGL2 minimum 3-D texture limit.
// The volume is built once, in five steps. Each lamp lays its pool, and the
// part of its beam that strikes the lining of a cell is kept apart. That part
// is given back in the lining's colour and carried through the room. Joints
// and the plate under a desk lose some of the fill. Each compartment is then
// held at the level it had. Last, the result is continued one cell into the
// lining, where a bulkhead can stand just outside the raster.
// Colour a lining returns. Bare plate, rubber and webbing give back less blue
// than a cool strip sends, so the recesses of a steel compartment sit warmer
// than its pools. A cabin returns its timber and cloth.
const lining={rest:[1,.92,.66],care:[.96,1,.95]}
const plate=[1,.89,.76]
// Fill left where one, two and three linings meet.
const jointLight=[1,1,.68,.5]
export function deckField({rooms,tubes,lights,spill=[],glow=[],doors=[],shade=[]},transfer){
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
  // Only cells inside a compartment carry light. Number them in order.
  let live=0
  for(let k=0;k<cells;k++)if(owner[k])live++
  const slot=new Int32Array(cells),cell=new Int32Array(live)
  for(let k=0,n=0;k<cells;k++)if(owner[k]){slot[k]=n;cell[n++]=k}
  const stride=[1,nx,nx*ny],limit=[nx,ny,nz],at=[0,0,0]
  // Open-plan pairs share their air. A door plane is open across its own
  // leaf, so a threshold is not drawn as a wall.
  const mate=new Uint8Array(256),ways=new Map()
  for(const [id,n] of ids){
    const pair=/^(01-[PS]0)([35])$/.exec(id)
    if(pair)mate[n]=ids.get(pair[1]+(pair[2]==='3'?'5':'3'))||0
  }
  for(const d of doors){
    const a=ids.get(d.left),b=ids.get(d.right)
    if(!a||!b)continue
    const key=a<b?a*256+b:b*256+a
    if(!ways.has(key))ways.set(key,[])
    ways.get(key).push(d)
  }
  const passes=(a,q,axis,x,z)=>{
    const b=owner[q]
    if(b===a||(b&&mate[a]===b))return true
    if(!b||axis===1)return false
    const list=ways.get(a<b?a*256+b:b*256+a)
    if(!list)return false
    const px=(x+.5)/dx+x0,pz=(z+.5)/dz
    for(const d of list){
      if(d.across!==(axis===0))continue
      const along=d.across?pz-d.z:px-d.x,off=d.across?px-d.x:pz-d.z
      if(Math.abs(along)<=d.span+.12&&Math.abs(off)<=.75)return true
    }
    return false
  }
  // Which faces of a cell are lining, as bits for -x +x -y +y -z +z.
  const wall=new Uint8Array(live)
  for(let n=0;n<live;n++){
    const k=cell[n],a=owner[k]
    at[0]=k%nx
    const row=(k-at[0])/nx
    at[1]=row%ny;at[2]=(row-at[1])/ny
    let bits=0
    for(let axis=0;axis<3;axis++){
      if(at[axis]===0||!passes(a,k-stride[axis],axis,at[0],at[2]))bits|=1<<(2*axis)
      if(at[axis]===limit[axis]-1||!passes(a,k+stride[axis],axis,at[0],at[2]))bits|=2<<(2*axis)
    }
    wall[n]=bits
  }
  const rgb=new Float32Array(3*live),cast=new Float32Array(3*live),base=new Float32Array(live)
  for(const f of [...lights,...spill,...glow]){
    const [u,h,v]=f.position,[r,g,b]=f.flux,R=f.radius
    const room=ids.get(f.room)
    if(!room)continue
    // Measure from the nearest part of the strip. Two metres of lamp then
    // light two metres of bench, and the wall follows the length of a cove.
    const beam=f.beam||f.aim,span=f.span||0,gain=f.norm||1,focus=f.focus||(f.task?3:1)
    // A room is held to the level its overheads gave before they were louvred.
    const plain=f.task?focus:1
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
        const lobe=sat(cone),thrown=.88*pool*lobe**focus,E=.12*pool+thrown
        const n=slot[k],m=3*n
        rgb[m]+=r*E;rgb[m+1]+=g*E;rgb[m+2]+=b*E
        base[n]+=g*(plain===focus?E:pool*(.12+.88*lobe**plain))
        const bits=wall[n]
        if(!bits||thrown<=0)continue
        // The part of the beam that strikes the lining of this cell. Stray
        // light behind a fitting does not count, so a deckhead returns none.
        let hit=0
        if((bits&1)&&X<0)hit-=X
        if((bits&2)&&X>0)hit+=X
        if((bits&4)&&Y<0)hit-=Y
        if((bits&8)&&Y>0)hit+=Y
        if((bits&16)&&Z<0)hit-=Z
        if((bits&32)&&Z>0)hit+=Z
        hit*=thrown/Math.sqrt(.01+D)
        cast[m]+=r*hit;cast[m+1]+=g*hit;cast[m+2]+=b*hit
      }
    }
  }
  // Give the lining's share back in its own colour and carry it through the
  // air of its compartment in four widening steps. The first two only lift it
  // off the face that returned it. A lit sole then reaches the coaming and the
  // knee well above it, and a dark end of the room stays dark.
  const tint=new Float32Array(3*256)
  for(const [id,n] of ids)tint.set(lining[roomUse(id)]||plate,3*n)
  let cur=new Float32Array(3*live),nxt=new Float32Array(3*live)
  for(let n=0;n<live;n++){
    const m=3*n,t=3*owner[cell[n]]
    for(let i=0;i<3;i++)cur[m+i]=cast[m+i]*tint[t+i]
  }
  const fill=cast.fill(0)
  for(const [reach,share] of [[1,0],[2,0],[4,.3],[8,.4]]){
    for(let n=0;n<live;n++){
      const k=cell[n],a=owner[k],p=mate[a],m=3*n
      at[0]=k%nx
      const row=(k-at[0])/nx
      at[1]=row%ny;at[2]=(row-at[1])/ny
      let r=2*cur[m],g=2*cur[m+1],b=2*cur[m+2]
      for(let axis=0;axis<3;axis++)for(let way=-reach;way<=reach;way+=2*reach){
        const t=at[axis]+way
        // A lining sends back what reaches it.
        let j=m
        if(t>=0&&t<limit[axis]){
          const q=k+way*stride[axis],o=owner[q]
          if(o===a||(p&&o===p))j=3*slot[q]
        }
        r+=cur[j];g+=cur[j+1];b+=cur[j+2]
      }
      nxt[m]=r/8;nxt[m+1]=g/8;nxt[m+2]=b/8
    }
    if(share)for(let i=0;i<fill.length;i++)fill[i]+=share*nxt[i]
    const spare=cur;cur=nxt;nxt=spare
  }
  // Two linings that meet shade each other and three make a corner. Take it
  // from the fill along each skirting, coaming and deckhead joint.
  for(let n=0;n<live;n++){
    const bits=wall[n],m=3*n
    const open=jointLight[((bits&3)?1:0)+((bits&12)?1:0)+((bits&48)?1:0)]
    for(let i=0;i<3;i++)rgb[m+i]=(rgb[m+i]+fill[m+i])*open
  }
  // A desk or a seat keeps the fill off the plate beneath it.
  for(const o of shade){
    const room=ids.get(o.room)
    if(!room)continue
    const [u,v]=o.centre,[fx,fz]=o.facing,[wide,deep]=o.half,R=1.2*Math.max(wide,deep)
    const a=ix(u-R),c=ix(u+R),end=iy(o.top-.1),last=iz(v+R)
    for(let z=iz(v-R);z<last;z++)for(let y=0;y<end;y++)for(let x=a;x<c;x++){
      const k=idx(x,y,z)
      if(owner[k]!==room)continue
      const X=(x+.5)/dx+x0-u,Z=(z+.5)/dz-v
      const keep=1-o.depth*(1-smooth((Math.hypot((X*fx+Z*fz)/deep,(X*fz-Z*fx)/wide)-.55)/.6))
      const m=3*slot[k]
      for(let i=0;i<3;i++)rgb[m+i]*=keep
    }
  }
  // None of that may change how bright a compartment is. Hold the mean stored
  // level of each at the reading it had, so light moves within a room and is
  // neither added nor taken away.
  const want=new Float64Array(256),have=new Float64Array(256),hold=new Float64Array(256).fill(1)
  for(let n=0;n<live;n++)want[owner[cell[n]]]+=base[n]/(2+base[n])
  for(let pass=0;pass<5;pass++){
    have.fill(0)
    for(let n=0;n<live;n++){
      const o=owner[cell[n]],e=hold[o]*rgb[3*n+1]
      have[o]+=e/(2+e)
    }
    for(let o=1;o<256;o++)if(want[o]>0&&have[o]>0)hold[o]=Math.min(1.6,Math.max(.8,hold[o]*want[o]/have[o]))
  }
  // An open-plan pair is one space to the eye. Give both halves one setting.
  for(let o=1;o<256;o++)if(mate[o]>o)hold[o]=hold[mate[o]]=.5*(hold[o]+hold[mate[o]])
  const data=new Uint8Array(cells*4)
  for(let n=0;n<live;n++){
    const k=cell[n],o=owner[k],m=3*n
    for(let i=0;i<3;i++){
      const e=hold[o]*rgb[m+i]
      data[k*4+i]=Math.round(255*e/(2+e))
    }
    data[k*4+3]=o
  }
  transfer?.({data,nx,ny,nz,ids})
  // A bulkhead can stand up to half a cell outside the raster. Its face then
  // read the dark beyond and took an eighth of its own lamps. Continue each
  // compartment one cell into its lining. A cell between two compartments is
  // left to the bulkhead.
  for(let k=0;k<cells;k++){
    if(owner[k])continue
    at[0]=k%nx
    const row=(k-at[0])/nx
    at[1]=row%ny;at[2]=(row-at[1])/ny
    let from=-1,id=0
    for(let axis=0;axis<3&&from>-2;axis++)for(let way=-1;way<=1;way+=2){
      const t=at[axis]+way
      if(t<0||t>=limit[axis])continue
      const q=k+way*stride[axis],o=owner[q]
      if(!o)continue
      if(!id){id=o;from=q}
      else if(o!==id){from=-2;break}
    }
    if(from<0)continue
    const i=4*k,j=4*from
    data[i]=data[j];data[i+1]=data[j+1];data[i+2]=data[j+2];data[i+3]=id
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
