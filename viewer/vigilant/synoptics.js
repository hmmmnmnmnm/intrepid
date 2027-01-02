// Ship drawings and flow diagrams for the fitted glass. Outlines, sills, bays,
// cells and apertures come from the measured registry, so a mark on a picture
// has the same address as the fitting it stands for. Callers pass live values.
// Nothing here makes one up.
import {ink} from './dial-art.js'
import {smooth} from './systems.js'
import {spans,load} from './plant.js'
import spec from './ship.json' with {type:'json'}

const pi=Math.PI,tau=2*pi
const kind=k=>spec.hull.filter(t=>t.kind===k)
const fixed=kind('fixed'),torches=kind('torch'),wells=new Map(kind('magazine').map(t=>[t.id,t]))
export const trackers=kind('tracker'),beams=kind('beam'),rails=kind('rail'),mounts=[...beams,...rails]
export const services=spec.access
const rects=new Map(spec.compartments.map(r=>[r.id,r.rect]))
const size=([a,s,b,e])=>(b-a)*(e-s)
// Nested rooms share a deck. Large outlines go down first.
const deckOne=spec.compartments.filter(r=>r.zone==='deck').map(r=>r.rect).sort((a,b)=>size(b)-size(a))

// Plan outline reduced from the measured hull projection, as half-breadths.
// Origin at the fixed rail muzzles. The tip of each torch aft is at station 96.
const edge=[[1,0],[1,2.8],[0,2.8],[0,9],[12,11.5],[32.3,15.5],[32.5,17],
  [42,19],[51,19],[68.3,22],[72.3,22],[78,19.1],[94,17.6],[96,16.9],[96,7],
  [90,6.5],[90.5,6],[90.5,0]]
const outline=[...edge.map(([s,x])=>[x,s]),...edge.map(([s,x])=>[-x,s]).reverse()]

// A drawing is a map from starboard X and station S to face units. Port lies
// above the centreline with the bow to the left, or to the left with it up.
export const bowLeft=(x,y,f)=>(u,s)=>[x+(s-48)*f,y+u*f]
export const bowUp=(x,y,f,from=48,fold=s=>s)=>(u,s)=>[x+u*f,y+(fold(s)-from)*f]
// A long plain passage closes up to 0.8 m between two break lines.
export const folded=(...cuts)=>s=>{
  let v=s
  for(const [a,b] of cuts)v-=Math.max(0,Math.min(s,b)-a)*(1-.8/(b-a))
  return v
}
const corners=(place,[a,s,b,e])=>{
  const [x,y]=place(a,s),[u,v]=place(b,e)
  return [Math.min(x,u),Math.min(y,v),Math.abs(u-x),Math.abs(v-y)]
}
export function middle(place,id){
  const [x,y,w,h]=corners(place,rects.get(id))
  return [x+w/2,y+h/2]
}

// ------------------------------------------------------------ ship drawings

export function hull(p,place,rooms=true){
  const {path,frame}=p
  path(outline.map(([x,s])=>place(x,s)),ink.edge,1.3,ink.well)
  for(const {muzzle:[x,,a],breech:[,,b]} of fixed)
    for(const d of [-.5,.5])path([place(x+d,a+1),place(x+d,b)],ink.line,1)
  for(const {inlet:[,,a],exit:[x,,b]} of torches){
    frame(...corners(place,[x-1.9,a,x+1.9,b]),ink.line,1)
    for(let i=1;i<6;i++){
      const s=a+(b-a)*i/6
      path([place(x-1.9,s),place(x+1.9,s)],ink.hair,1)
    }
  }
  if(rooms)for(const r of deckOne)frame(...corners(place,r),ink.line,1,ink.faint)
  path([place(0,-4),place(0,100)],ink.line,1,'',[16,4,3,4])
}

// Own ship at the scale of a plot. Ranges between centres only mean something
// against the 96 m that surround one of them.
export function silhouette(p,x,y,f,rim){
  const {ctx,path}=p,place=bowUp(x,y,f)
  ctx.save();ctx.beginPath();ctx.arc(x,y,rim,0,tau);ctx.clip()
  path([...outline,outline[0]].map(([u,s])=>place(u,s)),'#8cc0b6',1.5,'#16383e')
  if(f>=1){
    // Relative scale: use the surveyed deck outline only while a bay
    // subtends enough pixels. Keep the static outline behind the rings.
    for(const r of deckOne){
      const [u,v,w,h]=corners(place,r)
      if(w>3&&h>4)p.frame(u,v,w,h,'#396165',.9)
    }
    path([place(0,7),place(0,95)],ink.edge,1,'',[7,3,1.5,3])
  }
  for(const {inlet:[,,a],exit:[u,,b]} of torches)
    for(const d of [-1.9,1.9])path([place(u+d,a),place(u+d,b)],ink.line,1)
  ctx.restore()
  return place
}

export function stationScale(p,place,y,unit=2,size=12){
  const u=s=>place(0,s)[0]
  p.hline(u(0),y,u(96)-u(0),ink.line)
  for(let s=0;s<=96;s+=unit){
    const major=s%20===0
    p.vline(u(s),y,major?8:s%10?3:5.5,major?ink.edge:ink.line)
    if(major)p.num(s,u(s),y+16,size,ink.legend,'center')
  }
  p.num('m',u(92),y+16,size,ink.legend,'center')
}

export function deckplan(p,place,ids){
  for(const id of ids){
    const [x,y,w,h]=corners(place,rects.get(id))
    p.frame(x,y,w,h,ink.edge,1.3,ink.well)
    p.frame(x+2.6,y+2.6,w-5.2,h-5.2,ink.hair,1)
  }
}
export function breakLines(p,place,[a,b],half=1.25){
  const [l,top]=place(-half,a),[r,low]=place(half,b),m=(l+r)/2
  p.box(l-3,top,r-l+6,low-top,ink.glass)
  for(const y of [top,low])
    p.path([[l-6,y],[m-7,y],[m-2.5,y-6],[m+2.5,y+6],[m+7,y],[r+6,y]],ink.edge,1.2)
}
export function ladder(p,place,[x,s]){
  const [u,v,w,h]=corners(place,[x-.3,s-.42,x+.3,s+.42])
  p.frame(u,v,w,h,ink.soft,1.2,ink.glass)
  for(let i=1;i<4;i++)p.hline(u,v+h*i/4,w,ink.soft)
}
// Alternate metres, as on a printed plan.
export function graphicScale(p,x,y,f,metres,size=11.5){
  for(let n=0;n<metres;n++)p.frame(x+n*f,y-2,f,4,ink.edge,1,n%2?'':ink.edge)
  p.num(0,x,y+13,size,ink.legend,'center')
  p.num(metres+' m',x+metres*f,y+13,size,ink.legend,'center')
}
export function forward(p,x,y){
  p.path([[x,y+22],[x,y+2]],ink.edge,1.3)
  p.arrow(x,y-5,0,-1,ink.soft,9)
  p.cap('FWD',x,y+34,12,ink.legend,'center')
}
export function balloon(p,n,x,y,c=ink.edge){
  p.ring(x,y,8.5,c,1.2,ink.glass)
  p.num(n,x,y,11.5,c===ink.edge?ink.soft:c,'center')
}

// Each paired pressure leaf recesses a little past the sill. Read its actual
// stroke from the positive-moving half and use the stage's easing. The drawing
// receives percent progress, so the stops remain distinct from a partial stroke.
const doorStroke=new Map()
for(const {gate,move} of Object.values(spec.groups)){
  if(spec.gates[gate]?.kind!=='door'||move?.length!==1)continue
  const [start,end,dx,,ds]=move[0]
  if(start===0&&end===1&&(dx>0||ds>0))doorStroke.set(gate,Math.hypot(dx,ds))
}
export function door(p,place,id,travel){
  const {path}=p,[a,s,b,e]=spec.gates[id].rect,wide=b-a>e-s
  const half=(wide?b-a:e-s)/2,x=(a+b)/2,y=(s+e)/2
  const at=(q,o=0)=>wide?place(x+q,y+o):place(x+o,y+q)
  const [u,v]=at(0),[m,n]=at(half),shift=doorStroke.get(id)*smooth(travel/100)
  // Keep a minimum four-unit break for the first movement on a small plan.
  const c=travel?ink.warn:ink.live,gap=travel?Math.max(shift,2*half/Math.hypot(m-u,n-v)):0
  path([at(-half),at(half)],ink.glass,9)
  for(const d of [-1,1]){
    path([at(d*half,-.24),at(d*half,.24)],ink.soft,1.5)
    if(travel)path([at(d*half),at(d*(half+shift))],c,1.8)
    if(gap<half)path([at(d*gap),at(d*half)],c,3.6)
  }
  return [u,v]
}
// Enlarged detail of a spine seal, cut from the same plan with the bow to the left.
export function doorDetail(p,x,y,r,id,travel){
  const {ctx,box,path}=p,[,a,,b]=spec.gates[id].rect,f=r/1.55,mid=(a+b)/2
  const place=(u,s)=>[x+(s-mid)*f,y+u*f]
  ctx.save();ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.clip()
  box(x-r,y-r,2*r,2*r,ink.well)
  for(const d of [-1,1]){
    box(x-r,y+d*f-(d<0?5:0),2*r,5,'#243a43')
    p.hline(x-r,y+d*f,2*r,ink.edge)
    path([place(d*.57,mid),place(d,mid)],ink.line,7)
  }
  door(p,place,id,travel)
  ctx.restore()
  p.ring(x,y,r,travel?ink.warn:ink.edge,1.4)
}

// Passive window with its line of sight. Fore, aft and wing windows look along
// the plan. An upper one looks out of it, drawn as a point, and a lower one
// into it, drawn as a cross.
const sight={Fore:[0,-1],Aft:[0,1],Outboard:[1,0],Quarter:[.75,.66]}
export function aperture(p,place,{p:[x,,s],id},on){
  const {path,ring,box}=p,bank=id.slice(5,-1),side=x<0?-1:1
  // The wing pair share one fairing. Part them along it to keep both legible.
  const at=s+(bank==='Outboard'?-.9:bank==='Quarter'?.9:0),[u,v]=place(x,at)
  if(!on){
    ring(u,v,7.5,ink.warn,1.5,ink.glass)
    for(const d of [-1,1])path([[u-4,v-4*d],[u+4,v+4*d]],ink.warn,2)
    return
  }
  const ray=sight[bank]
  if(!ray){
    ring(u,v,6.5,ink.white,1.3,ink.glass)
    if(bank==='Upper')ring(u,v,2.1,'',0,ink.white)
    else for(const d of [-1,1])path([[u-4.4,v-4.4*d],[u+4.4,v+4.4*d]],ink.white,1.2)
    return
  }
  const [m,n]=place(x+side*ray[0],at+ray[1]),r=Math.hypot(m-u,n-v),i=(m-u)/r,j=(n-v)/r
  const a=u+21*i,b=v+21*j
  path([[u,v],[a,b]],ink.white,1.2)
  path([[a+5*i,b+5*j],[a-2.4*j,b+2.4*i],[a+2.4*j,b-2.4*i]],'',0,ink.white)
  box(u-3,v-3,6,6,ink.white)
}

// One side of one bank, every lid on its surveyed centre. The lid draws back by
// its measured stroke. A ring is a loaded round and a dash an empty cell.
export function magazine(p,place,f,well,{stroke,loaded,inhibited}){
  const {box,path,ring,frame}=p,r=.43*f,live=stroke===100&&!inhibited
  const c=inhibited?ink.warn:live?ink.live:stroke?ink.ivory:ink.edge
  wells.get(well).members.forEach(({p:[x,,s]},i)=>{
    const [u,v]=place(x,s),shut=2*r*(1-stroke/100)
    frame(u-r,v-r,2*r,2*r,c,1.1,ink.glass)
    if(shut>2)box(u-r+1.2,v-r+1.2,2*r-2.4,shut-2.4,'#1a2a31')
    if(i<loaded)ring(u,v,r*.44,live?ink.live:ink.soft,1.2,live?'#1f5a50':'')
    else path([[u-3,v],[u+3,v]],ink.dim,1.2)
    if(inhibited)path([[u-r,v+r],[u+r,v-r]],ink.warn,1.1)
  })
}

// ------------------------------------------------------------ bulk feed

// Layout.json tank boxes, inboard faces in metres from the centreline.
// plant.js supplies the corresponding length, breadth and depth.
const inboard=[[4.25,4.25],[5.60,4.16],[1.37,1.37],[1.37,1.37],[3.99,3.99],[1.65,1.65],[1.20,1.20]]
export function bay(i,side){
  const [a,b,w,h,s=w,t=b]=spans[i],wide=side?s:w,end=side?t:b,d=side?1:-1,near=inboard[i][side]
  return {x:[d*near,d*(near+wide)],s:[a,end],w:wide,h,l:end-a}
}
export function stores(p,place,stock,own=-1,open=null){
  const {box,frame}=p
  // The crown pair lie a deck higher, across B2. They go on last and stay open.
  for(const i of [0,1,2,3,4,6,5])for(const j of [0,1]){
    const {x:[a,b],s:[c,e]}=bay(i,j),[u,v,w,h]=corners(place,[a,c,b,e])
    const t=Math.min(1,stock[i][j]/load[i][j]),mine=i===own,shut=open&&!open[i][j]
    if(i!==5||mine){
      box(u,v,w,h,ink.glass)
      box(u+w*(1-t),v,w*t,h,mine?shut?'#8a602c':'#6fb3a4':shut?'#44311b':'#25434d')
    }
    frame(u,v,w,h,shut?ink.warn:mine?ink.white:ink.line,mine?1.4:1)
  }
}

// Different hatches keep the two materials distinct on a monochrome panel.
// The pitch stays well clear of the sub-pixel pellet pattern on the old pane.
function pellets({ctx,box},x,y,w,h){
  box(x,y,w,h,'#573c2d')
  ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip()
  ctx.beginPath()
  for(let u=x-h;u<x+w;u+=10){
    ctx.moveTo(u,y+h);ctx.lineTo(u+h,y)
  }
  ctx.strokeStyle='#ce986b';ctx.lineWidth=2.4;ctx.stroke();ctx.restore()
}
function liquid({box,hline},x,y,w,h){
  box(x,y,w,h,'#173c4b')
  for(let v=y+4;v<y+h-1;v+=9)hline(x,v,w,'#5c9cb2',1.5)
}

// Liner in section, to scale and looking forward. Graphite lies outboard and
// free water inboard of one retaining screen, with the water header high on the
// inboard wall. The cover and the inboard side recede towards the bow. X takes a
// distance from the centreline, so the starboard liner is a true mirror.
const outer=228
function liner(p,{w,h,l},k,t,X,hand,base){
  const {box,path,ring,frame,hline,vline,across,upright,along}=p
  const inner=outer-w*k,mid=(inner+outer)/2,top=base-h*k,back=-.34*l*k,up=-.2*l*k
  const at=(q,y)=>[X(q),y],left=(a,b)=>Math.min(X(a),X(b))
  path([at(inner,top),at(outer,top),at(outer+back,top+up),at(inner+back,top+up),at(inner,top)],ink.edge,1.4,'#25373f')
  path([at(inner,top),at(inner+back,top+up),at(inner+back,base+up),at(inner,base)],ink.edge,1.4,'#17262f')
  // Jacket bands, the two end bars of the cover and four side stiffeners.
  const bands=w>4?5:3
  for(let n=1;n<bands;n++){
    const q=inner+(outer-inner)*n/bands
    path([at(q,top),at(q+back,top+up)],ink.hair,1)
  }
  for(const f of [.215/l,1-.215/l])path([at(inner+back*f,top+up*f),at(outer+back*f,top+up*f)],ink.line,1)
  for(let n=0;n<4;n++){
    const f=(n+.5)/4
    path([at(inner+back*f,top+up*f),at(inner+back*f,base+up*f)],ink.hair,1)
  }
  const wall=Math.max(2.6,.08*k),high=top+wall,low=base-wall,deep=low-high,level=low-deep*t
  const x=left(inner+wall,outer-wall),wide=outer-inner-2*wall,half=wide/2
  frame(left(inner,outer),top,outer-inner,base-top,ink.edge,1.6,'#16242b')
  box(x,high,wide,deep,'#030608')
  if(t>0){
    pellets(p,left(mid,outer-wall),level,half,low-level)
    liquid(p,left(inner+wall,mid),level,half,low-level)
    hline(x,level,wide,'#ccdee0',2.4)
  }
  const m=X(mid)
  box(m-2.5,high,5,deep,'#0a151a')
  for(const d of [-2.5,2.5])vline(m+d,high,deep,ink.line)
  path([[m,high+2],[m,low-1]],'#b3c4c9',1.6,'',[2.6,2.4])
  ring(X(inner+.251*k),top+.299*k,Math.max(2.6,.124*k),ink.water,1.2,'#0b1f29')
  // Level scale on the outboard edge, in tenths of the full load.
  for(let n=0;n<=10;n++){
    const long=n%5?4:8
    hline(left(outer+4,outer+4+long),low-deep*n/10,long,n%5?ink.line:ink.edge)
  }
  path([at(outer+3,level),at(outer+13,level-5),at(outer+13,level+5)],'',0,ink.ivory)
  // Breadth, depth and length of the liner itself.
  across(left(inner+back,outer+back),left(inner+back,outer+back)+outer-inner,top+up-11,w.toFixed(2)+' m',11.5)
  upright(X(inner+back-11),top+up,base+up,h.toFixed(2)+' m',11.5)
  // A short bay leaves no room along its own edge. Step its length outboard.
  along(l.toFixed(2)+' m',X(outer+back/2)+hand*(6+Math.max(0,34+back)/2),top+up/2-9,hand*.532,11.5)
}

// Ball valve in a vertical run. The port follows the handle, along the line
// when open and across it when shut.
function valve(p,x,y,open,tone,bore){
  const {path,ring,hline}=p,c=open===false?ink.warn:open?tone:ink.edge
  for(const d of [-1,1]){
    hline(x-9,y+15*d,18,c,2)
    path([[x-8.5,y+13.5*d],[x+8.5,y+13.5*d],[x,y],[x-8.5,y+13.5*d]],c,1.4,open?bore:ink.glass)
  }
  ring(x,y,6.2,c,1.4,ink.glass)
  if(open===false)path([[x-12,y],[x+12,y]],c,3.2)
  else if(open)path([[x,y-5.4],[x,y+5.4]],c,2.8)
}
// One bar joins both spindles, as it does on the station below the glass.
function linkage(p,a,b,y,open){
  const {path,ring,box}=p,throwing=open?-15:15,v=y-17,steel='#aebfc5'
  const from=a+throwing,to=b+throwing,mid=(from+to)/2
  for(const x of [a,b])path([[x,y],[x+throwing,v]],steel,2.2)
  path([[from,v],[to,v]],ink.glass,6.5);path([[from,v],[to,v]],steel,2.4)
  box(mid-9,v-3.5,18,7,steel);box(mid-5,v-3.5,1.2,7,ink.glass);box(mid+4,v-3.5,1.2,7,ink.glass)
  for(const x of [from,to])ring(x,v,3.2,steel,1.5,ink.glass)
}

// Both lines of a pair, outboard to the centreline. Distances mirror, so port
// and starboard never cross. Water passes over the graphite header once.
const lines=[
  {name:'GRAPHITE',col:186,lane:388,main:436,w:8,edge:'#c48d63',bore:'#422e24',tone:ink.carbon},
  {name:'WATER',col:102,lane:368,main:412,w:7,edge:'#76b6cd',bore:'#153943',tone:ink.water}
]
const dry={edge:ink.dim,fill:ink.glass}
const chevron=(p,x,y,dx,dy,c)=>p.path([[x-3.6*dx-3.6*dy,y-3.6*dy-3.6*dx],[x,y],[x-3.6*dx+3.6*dy,y-3.6*dy+3.6*dx]],c,1.6)

// The feed station face, 1068 x 500 units. Coordinates of the live figures are
// quoted by feed-consistency.test.mjs. Without live data it shows the ordered
// load, with neutral valves and no flow.
export function feedPair(p,i,data){
  const {box,path,arc,frame,hline,vline,cap,strong,say,num,value,caution,lead,arrow,manifold}=p
  const stock=data?.stock||load,pair=stock[i],rate=data?.rate||[0,0]
  const open=data?[!!data.port,!!data.stbd]:[null,null]
  const liners=[bay(i,0),bay(i,1)],axis=424,base=246,gate=310
  const X=(j,q)=>axis+(j?q:-q)
  const k=Math.min(...liners.map(b=>Math.min(200/(b.w+.34*b.l),146/(b.h+.2*b.l))))

  // The two indicator wells bookend a single surveyed section. The
  // ledger at right is ship-wide below the rule, pair-only above it.
  box(186,74,476,354,ink.well)
  box(838,74,211,177,'#1c2a30')
  for(const x of [186,662]){
    vline(x,74,354,ink.hair)
    for(const y of [74,428])hline(x===186?x:x-12,y,12,ink.edge)
  }
  for(const q of lines){
    const wet={edge:q.edge,fill:q.bore},header=[]
    liners.forEach((b,j)=>{
      const inner=outer-b.w*k,mid=(inner+outer)/2,col=X(j,q.col),full=pair[j]>0?wet:dry
      const [lo,hi]=q===lines[0]?[mid+7,outer-9]:[inner+8,mid-7]
      let out=Math.max(lo,Math.min(hi,q.col))
      if(Math.abs(out-q.col)<4)out=q.col
      const neck=X(j,out)
      manifold([{...full,points:out===q.col?[[col,base],[col,gate-15]]:
        [[neck,base],[neck,263],[col,263],[col,gate-15]]}],q.w,8)
      hline(neck-q.w/2-3,base+3,q.w+6,full.edge,3)
      header.push({on:!!open[j],points:[[col,gate+15],[col,q.lane],[q.main,q.lane]]})
    })
    header.push({on:!!(open[0]||open[1]),points:[[q.main,q.lane],[q.main,418]]})
    header.sort((a,b)=>a.on-b.on)
    if(q===lines[1])box(q.main-9,378,18,20,ink.glass)
    manifold(header.map(({on,points})=>({...(on?wet:dry),points})),q.w,9)
    arrow(q.main,430,0,1,open[0]||open[1]?q.tone:ink.dim,10)
  }

  // Ship's centreline, the datum for both halves.
  path([[axis,100],[axis,244]],ink.line,1,'',[14,4,3,4])
  arc(axis-2,84,7,.28*pi,1.72*pi,ink.edge,1.3)
  path([[axis,73],[axis,93],[axis+7,93]],ink.edge,1.3)
  graphicScale(p,axis-k,263,k,2)

  liners.forEach((b,j)=>{
    const x=q=>X(j,q),hand=j?1:-1,mass=pair[j],full=load[i][j],carbon=mass*.51/.999118
    const near=j?672:160,far=j?818:30,to=j?'left':'right',from=j?'right':'left'
    liner(p,b,k,Math.min(1,mass/full),x,hand,base)
    for(const q of lines){
      const col=x(q.col)
      valve(p,col,gate,open[j],q.tone,q.edge)
      cap(q.name,x(q.col-10),347,14,open[j]===false?ink.legend:q.tone,from,62)
      if(rate[j]>0){
        for(let n=0;n<3;n++){
          const at=q.col-34-32*n
          if(at>26)chevron(p,x(at),q.lane,-hand,0,q.tone)
        }
        for(const v of [334,352])chevron(p,col,v,0,1,q.tone)
      }
    }
    if(open[j]!=null){
      const [a,c]=[x(186),x(102)].sort((m,n)=>m-n)
      linkage(p,a,c,gate,open[j])
    }

    // Figures sit beside their liner. Legends keep to the outer margin, inside
    // whatever the figure leaves them.
    const entry=(y,name,v,unit,size,tone=ink.legend)=>{
      const n=num(v,near,y,size,ink.white,to,unit==='kg/s'?72:77)
      const a=cap(name,far,y,16,tone,from,(j?123:125)-n)
      value(unit,j?near+n+5:near+5,y+.355*(size-14),14,ink.legend)
      if(j)lead(near+n+28,far-a-7,y+5);else lead(far+a+7,near-n-7,y+5)
    }
    const slot=j?672:30
    cap(j?'STBD':'PORT',far,90,18,ink.soft,from)
    num('B'+(i+1)+(j?'S':'P'),j?672:176,90,22,ink.white,to)
    hline(slot,105,146,ink.edge)
    const wide=num(mass.toFixed(2),near,130,40,ink.white,to,j?123:135)
    value('t',j?near+wide+4:near+6,137,17,ink.legend)
    entry(164,'LEVEL',(100*mass/full).toFixed(1),'%',21)
    entry(192,'GRAPHITE',carbon.toFixed(2),'t',22,ink.carbon)
    entry(220,'WATER',(mass-carbon).toFixed(2),'t',22,ink.water)
    hline(slot,244,146,ink.hair,5)
    if(mass>0)hline(slot,244,146*Math.min(1,mass/full),ink.soft,5)
    for(let n=0;n<=10;n++)vline(slot+n*14.6,249,n%5?4:8,ink.edge)
    if(open[j]==null)return
    const c=open[j]?ink.live:ink.warn
    cap('LINE VALVES',far,275,16,ink.legend,from,146)
    box(slot,289,146,42,open[j]?'#183a35':'#54331b')
    vline(far,289,42,c,5)
    const word=strong(open[j]?'OPEN':'SHUT',near,gate,32,c,to)
    if(!open[j])caution(near+(j?word+17:-word-17),gate,8.5)
    hline(j?634:168,gate,j?31:46,ink.line);path([[x(210)-2.5,gate],[x(210)+2.5,gate]],c,5)
    entry(350,'FLOW',rate[j].toFixed(2),'kg/s',22)
  })
  // What the section shows, in the patterns it uses.
  for(const [y,fill,words] of [[386,pellets,'Pellets, flooded'],[405,liquid,'Free water']]){
    box(30,y,26,12,'#0b2532');fill(p,30,y,26,12);frame(30,y,26,12,ink.line,1)
    say(words,64,y+6,14,ink.legend,'left',150)
  }
  if(data){
    cap('TORCH FEED',397,415,14,ink.legend,'right',150)
    const n=num((rate[0]+rate[1]).toFixed(2),452,415,20)
    value('kg/s',457+n,417.1,14,ink.legend)
    if(data.open){
      const feeds=data.open.flat().filter(Boolean).length
      for(const [y,name,v] of [[391,'FEEDS OPEN',feeds+' / 14'],[412,'SHIP FLOW',data.flow.toFixed(2)+' kg/s']]){
        const b=num(v,818,y,15,ink.soft,'right'),a=cap(name,672,y,13.5,ink.legend,'left',138-b)
        lead(679+a,811-b,y+4.5)
      }
    }
  }

  // The pair, then its place in the whole store.
  const sum=pair[0]+pair[1],carbon=sum*.51/.999118,share=sum>0?carbon/sum:.51
  const shut=data?(data.port?0:pair[0])+(data.stbd?0:pair[1]):0
  vline(834,80,346,ink.hair)
  cap(data?'PAIR ABOARD':'PAIR ORDERED',850,90,18,ink.legend,'left',192)
  num(sum.toFixed(2)+' t',1042,125,42,ink.white,'right',192)
  const cut=192*share
  box(850,151,cut-1.5,7,'#a3745a');box(851.5+cut,151,190.5-cut,7,'#4a8aa6')
  num(carbon.toFixed(2),850,173,16,ink.carbon)
  num((sum-carbon).toFixed(2),1042,173,16,ink.water,'right')
  if(data){
    const n=num((sum-shut).toFixed(2)+' t',1042,206,19,ink.white,'right')
    const a=cap('CONNECTED',850,206,14,ink.legend,'left',180-n)
    lead(857+a,1035-n,211)
    const m=shut?num(shut.toFixed(2)+' t',1042,236,19,ink.warn,'right'):12
    if(shut)caution(857,236,7)
    const b=cap('ISOLATED',shut?870:850,236,14,shut?ink.warn:ink.legend,'left',160-m)
    if(!shut)hline(1030,236,12,ink.legend)
    lead((shut?877:857)+b,1035-m,241)
  }
  const place=bowLeft(946,337,2),[a,e]=[liners[0].s[0],Math.max(liners[0].s[1],liners[1].s[1])]
  hline(850,258,192,ink.edge)
  cap('SHIP',850,274,14,ink.legend)
  num(stock.reduce((m,q)=>m+q[0]+q[1],0).toFixed(1)+' t',1042,274,16,ink.soft,'right')
  hull(p,place,false)
  stores(p,place,stock,i,data?.open)
  stationScale(p,place,392,10,11)
  box(place(0,a)[0],389,(e-a)*2,4,ink.ivory)
}

// ------------------------------------------------------------ power and heat

// Supply contact. An isolated unit shows an open blade before any colour.
export function breaker(p,x,y,on,w=56){
  const {path,ring}=p,c=on?ink.live:ink.dim,mark=on?ink.live:ink.warn
  for(const a of [x,x+w-13])path([[a,y],[a+13,y]],c,1.8)
  path([[x+13,y],[x+w-(on?13:17),on?y:y-15]],mark,2.6)
  for(const a of [x+13,x+w-13])ring(a,y,3.4,mark,1.6,ink.glass)
}

// Equipment outline on the bus diagram. The fine elevation indicates
// twelve coils, their annular separators and a common winding axis. The
// compact branch symbols keep the same proportions at quarter scale.
export function converter(p,x,y,f,on){
  const {hline,vline,frame,path}=p,large=f>18
  const rim=on?ink.soft:ink.dim,hot=on?ink.carbon:ink.dim
  const pair=(s,l,r,c,body)=>{
    for(const d of [-1,1])frame(x+(s*d-l/2)*f,y-r*f,l*f,2*r*f,c,large?1.4:1,body)
  }
  frame(x-4.24*f,y-.86*f,8.48*f,1.72*f,rim,1,ink.faint)
  pair(4.142,.171,1.149,rim,ink.hair)
  pair(3.822,.641,1.524,rim,ink.faint)
  frame(x-3.5*f,y-1.263*f,7*f,2.526*f,rim,1,ink.glass)
  for(let i=0;i<12;i++){
    const u=x+(i-5.5)*.582*f
    if(large){
      frame(u-.23*f,y-1.43*f,.46*f,2.86*f,hot,1.3,on?'#3c2f27':ink.well)
      for(let n=1;n<=4;n++)vline(u+(.09*n-.225)*f,y-1.37*f,2.74*f,on?'#8e6345':ink.hair)
      for(const d of [-1,1])hline(u-.25*f,y+d*1.49*f,.5*f,rim,2)
    }else vline(u,y-1.43*f,2.86*f,hot,.25*f)
  }
  frame(x-4.21*f,y-.36*f,8.42*f,.72*f,rim,1,ink.well)
  path([[x-4.65*f,y],[x+4.21*f,y]],on?ink.live:ink.dim,large?2:1,'',on?null:[6,4])
  if(large)for(const d of [-1,1])for(const side of [-1,1]){
    const u=x+(3.822*d-.17)*f
    for(let i=0;i<5;i++)hline(u,y+side*(.56+.17*i)*f,.34*f,ink.edge,1.4)
  }
}
// Diamond cartridge below the barrel. The bar is the usable rod that remains.
export function cartridge(p,x,y,f,t){
  const {box,frame,hline}=p,top=y+1.5*f,w=.756*f,h=1.3*f
  frame(x-w/2,top,w,h,ink.edge,1.3,ink.well)
  box(x-.5*f,top+h,f,.14*f,'#51666f')
  const tall=(h-8)*Math.max(0,Math.min(1,t)),r=.2*f
  if(tall)for(const [a,b,c] of [[-r,r*.7,'#7f9aa3'],[-r*.3,r*.6,'#dfeaec'],[r*.3,r*.7,'#9db6bf']])box(x+a,top+h-4-tall,b,tall,c)
  for(let n=0;n<=4;n++)hline(x+w/2+4,top+h-4-(h-8)*n/4,n%4?5:9,n%4?ink.line:ink.edge)
  // The same index as on a bed liner, at the head of the rod that remains.
  const head=top+h-4-tall
  p.path([[x+w/2+3,head],[x+w/2+11,head-3.6],[x+w/2+11,head+3.6]],'',0,ink.ivory)
}

export function pump(p,x,y,on){
  const c=on==null?ink.edge:on?ink.live:ink.warn
  p.ring(x,y,15,c,1.5,ink.glass)
  p.path([[x-6.5,y-9.5],[x+12,y],[x-6.5,y+9.5],[x-6.5,y-9.5]],c,1.5,on?'#1f5a50':'')
}
// Four service sections to a side, as they isolate.
export function radiator(p,x,y,w,h,on){
  const q=w/4,tube=on?'#5b98a5':ink.hair
  for(let i=0;i<4;i++){
    p.frame(x+i*q+2,y,q-4,h,on?ink.edge:ink.line,1.2,ink.well)
    for(let n=1;n<8;n++)p.vline(x+i*q+2+(q-4)*n/8,y+4,h-8,tube)
    // The tubes run between a header at the head and another at the foot.
    for(const v of [y+4,y+h-4])p.hline(x+i*q+2+(q-4)/8,v,(q-4)*.75,tube,2)
  }
}

// Planet in orthographic view, its pole leaning 0.36 rad towards the eye.
// Parallels and meridians at 30 degrees on the near side only, so the body
// reads as solid. No chart, no terminator and no surface: none is measured.
export function globe({ctx,ring,path},x,y,r,tilt=.34){
  const lean=.36,cl=Math.cos(lean),sl=Math.sin(lean)
  // A fixture without gradients keeps the flat disc.
  const body=ctx.createRadialGradient?.(x,y,r*.12,x,y,r)
  if(body?.addColorStop){body.addColorStop(0,'#112a32');body.addColorStop(1,'#0a161b')}
  ring(x,y,r,ink.edge,1.4,body?.addColorStop?body:'#0b181d')
  const stroke=(c,w)=>{ctx.strokeStyle=c;ctx.lineWidth=w;ctx.stroke()}
  ctx.save();ctx.translate(x,y);ctx.rotate(tilt)
  ctx.save();ctx.beginPath();ctx.arc(0,0,r-.6,0,tau);ctx.clip()
  // A parallel is an ellipse. The limb hides the part that lies behind the
  // body, which is less than half of it on the hemisphere facing the eye.
  for(const degrees of [-60,-30,0,30,60]){
    const lat=degrees*pi/180,a=r*Math.cos(lat),q=Math.tan(lat)*sl/cl
    const hidden=Math.asin(Math.max(-1,Math.min(1,q)))
    ctx.beginPath();ctx.ellipse(0,-r*Math.sin(lat)*cl,a,a*sl,0,-hidden,pi+hidden)
    stroke(degrees?ink.line:ink.edge,degrees?1:1.3)
  }
  // Each meridian is half of a great circle through both poles. It meets the
  // limb at a tangent, so a short step there cannot show.
  for(let m=0;m<6;m++){
    const cm=Math.cos(m*pi/6),sm=Math.sin(m*pi/6)
    let drawing=false
    ctx.beginPath()
    for(let i=0;i<=96;i++){
      const turn=i*tau/96,cb=Math.cos(turn),sb=Math.sin(turn)
      if(cb*sl+sb*sm*cl<0){drawing=false;continue}
      const u=r*sb*cm,v=r*(sb*sm*sl-cb*cl)
      if(drawing)ctx.lineTo(u,v)
      else ctx.moveTo(u,v)
      drawing=true
    }
    stroke(ink.line,1)
  }
  ctx.restore()
  // The axis stands clear of the limb at both ends. Only the near pole shows.
  path([[0,-r*cl],[0,-r-9]],ink.edge,1.2)
  path([[0,r+1.5],[0,r+9]],ink.edge,1.2)
  ring(0,-r*cl,1.9,'',0,ink.soft)
  ctx.restore()
}
