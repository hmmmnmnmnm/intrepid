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

export function lightLayout(spec){
  const {rooms,tubes,zoneAt}=roomLayout(spec)
  const byId=new Map(rooms.map(r=>[r.id,r]))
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
    const gain=task ? (eva ? .111 : f.id.startsWith('d8') ? .225 : .32) : tube ? .215 : ceilingGain[f.room]||.223
    // Alternate warm and cool work pools. Retain a neutral overhead at
    // the forward consoles to separate the flight displays from the seats.
    let color=f.color
    // Warm segments of the command ring against the cool longitudinal rails.
    // Preserve the separate rescue light on the Relief bridge's port wall.
    if(bridge)color=f.color[0]>.9?[1,.58,.26]:[.49,.81,1]
    else if(battle)color=f.color[0]>.9?[1,.56,.28]:[.45,.79,1]
    else if(task&&!eva)color=[1,.64,.36]
    else if(f.room==='01-P12'&&f.position[2]>74)color=[.62,.81,1]
    else if(f.room==='01-S12'||f.room==='03-P02')color=[1,.77,.54]
    else if(f.room==='03-S01')color=[1,.83,.625]
    else if(['01-P02','01-S02'].includes(f.room)&&f.position[2]>33.5)color=[1,.685,.415]
    else if(!task&&color[0]===1)color=[1,.68,.416]
    const flux=color.map(v=>v*f.power*gain)
    const radius=task?2.32:tube?2.12:f.power<15?2.7:4.86
    return {...f,flux,task,radius,soft:task?(battle?.14:.068):tube?.086:bridge?.32:.21}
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
    spill.push({room,position:[x+reach*dx/len,y-(battle?0:id==='captain'?.43:.37),z+reach*dz/len],
      aim:[-.97*dx/len,battle?-.24:.24,-.97*dz/len],
      flux:id==='battleDefence'?[2.15,.95,.36]:[.32,1.64,2.18],radius:1.72})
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
  function select(eye,forward,zone,pose={}){
    const {x,y,z}=eye
    const room=zoneAt(zone==='car'?'deck':zone,x,z)
    const near=[]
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
      near.push({light:f,weight,score})
    }
    near.sort((a,b)=>b.score-a.score)
    const cutoff=near[4]?.score||0
    near.length=Math.min(4,near.length)
    for(const f of near)f.weight*=smooth((f.score-cutoff)/(.007+.57*cutoff))
    return {room,near}
  }
  return {rooms,tubes,zoneAt,lights,spill,doors,select}
}

// Low-frequency bounce stays attached to the deck as the four glossy
// highlights move. Rasterize owner cells from large to small at 3 x 4 x 2.5
// samples/m. All axes fit the WebGL2 minimum 3-D texture limit.
export function deckField({rooms,tubes,lights,spill=[]}){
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
  for(const f of [...lights,...spill]){
    const [u,h,v]=f.position,[r,g,b]=f.flux,R=f.radius
    const a=ix(u-R),c=ix(u+R),start=iy(h-R),end=iy(h+(f.aim[2]>.9?R:.25)),last=iz(v+R)
    const room=ids.get(f.room)
    if(!room)continue
    for(let z=iz(v-R);z<last;z++)for(let y=start;y<end;y++){
      const Y=(y+.5)/dy+y0-h,Z=(z+.5)/dz-v
      for(let x=a;x<c;x++){
        const k=idx(x,y,z)
        if(owner[k]!==room)continue
        const X=(x+.5)/dx+x0-u,D=X*X+Y*Y+Z*Z
        if(D>=R*R)continue
        const cone=(X*f.aim[0]+Y*f.aim[1]+Z*f.aim[2])/Math.sqrt(.01+D)
        const pool=(1-D/(R*R))**2/(D+.38)
        const E=pool*(.12+.88*sat(cone)**(f.task?3:1))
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
