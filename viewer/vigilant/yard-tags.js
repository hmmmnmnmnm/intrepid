// Exterior service addresses. The board beside a fitting repeats its D2 code,
// measured stroke and isolation. Seats are surveyed on the packed armour at
// build time, so a plate follows a refitted plinth. Where nothing flat can carry
// one it is left off and listed in userData.survey.
//
// Four hands are kept apart. The yard stencils armour and clips the corners
// of its covers. Machined parts are round. Bought-in lamps and labels have
// small radii. The crew's tag is the only thing painted orange.
import * as T from 'three'
import {equipment} from './equipment.js'
import {isolated} from './ordnance.js'

const V=(x,y,z)=>new T.Vector3(x,y,z)
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const rad=Math.PI/180,tau=2*Math.PI
const ivory='#cbd1cf',black='#0b0f14',navy='#17283c',well='#0a0f15',nickel='#9aa2a5',
      steel='#616a70',resin='#4b555b',glass='#0a1115',oxide='#8d3229',foil='#a7aba8'

// Original single-stroke lettering on a grid 100 high. The broad cut is for
// hull stencils, the fine cut for engraved plates. [width, centreline]
const strokes={
 0:[60,'M30 8A22 22 0 0 1 52 30V70A22 22 0 0 1 8 70V30A22 22 0 0 1 30 8Z'],
 1:[46,'M10 27L29 8V92'],
 2:[60,'M8 30A22 22 0 0 1 52 30C52 52 8 64 8 92H53'],
 3:[60,'M8 28A21 20 0 0 1 50 28A20 20 0 0 1 30 48H22M30 48A22 22 0 0 1 52 70A22 22 0 0 1 8 70'],
 4:[60,'M42 92V8L7 66H56'],
 5:[60,'M50 8H13L11 45A24 24 0 0 1 52 66A22 24 0 0 1 8 71'],
 6:[60,'M50 24A21 20 0 0 0 8 30V70A22 22 0 0 0 52 70A22 22 0 0 0 8 70'],
 7:[60,'M7 8H52L24 92'],
 8:[60,'M30 8A19 20 0 0 1 30 48A19 20 0 0 1 30 8ZM30 48A22 22 0 0 1 30 92A22 22 0 0 1 30 48Z'],
 9:[60,'M10 76A21 20 0 0 0 52 70V30A22 22 0 0 0 8 30A22 22 0 0 0 52 30'],
 A:[60,'M7 92L30 8L53 92M16 63H44'],
 B:[60,'M10 92V8H30A20 20 0 0 1 30 48H10M30 48A22 22 0 0 1 30 92H10'],
 C:[60,'M52 30A22 22 0 0 0 8 30V70A22 22 0 0 0 52 70'],
 D:[60,'M10 8V92H28A24 24 0 0 0 52 68V32A24 24 0 0 0 28 8Z'],
 E:[58,'M51 8H10V92H51M10 50H44'],
 F:[56,'M51 8H10V92M10 50H44'],
 G:[60,'M52 28A22 22 0 0 0 8 30V70A22 22 0 0 0 52 70V54H34'],
 H:[60,'M10 8V92M50 8V92M10 50H50'],
 I:[30,'M15 8V92'],
 J:[56,'M46 8V70A19 22 0 0 1 8 70'],
 K:[60,'M10 8V92M52 8L10 56M24 42L53 92'],
 L:[54,'M10 8V92H48'],
 M:[76,'M10 92V8L38 62L66 8V92'],
 N:[60,'M10 92V8L50 92V8'],
 O:[60,'M30 8A22 24 0 0 1 52 32V68A22 24 0 0 1 8 68V32A22 24 0 0 1 30 8Z'],
 P:[58,'M10 92V8H30A21 22 0 0 1 30 52H10'],
 Q:[60,'M30 8A22 24 0 0 1 52 32V68A22 24 0 0 1 8 68V32A22 24 0 0 1 30 8ZM34 72L54 94'],
 R:[60,'M10 92V8H30A21 21 0 0 1 30 50H10M32 50L52 92'],
 S:[60,'M50 26A20 18 0 0 0 10 28C10 52 52 44 52 70A22 22 0 0 1 8 72'],
 T:[60,'M6 8H54M30 8V92'],
 U:[60,'M8 8V70A22 22 0 0 0 52 70V8'],
 V:[60,'M6 8L30 92L54 8'],
 W:[80,'M6 8L22 92L40 30L58 92L74 8'],
 X:[60,'M8 8L52 92M52 8L8 92'],
 Y:[60,'M6 8L30 50L54 8M30 50V92'],
 Z:[60,'M8 8H52L8 92H52'],
 '/':[44,'M36 4L8 96'],'-':[40,'M8 50H32'],'.':[24,'M12 85V92'],
 '°':[36,'M18 8A10 10 0 0 1 18 28A10 10 0 0 1 18 8Z'],
 m:[76,'M10 92V44M10 60A14 16 0 0 1 38 60V92M38 60A14 16 0 0 1 66 60V92'],
 t:[50,'M22 20V76A16 16 0 0 0 38 92H42M8 44H42'],
 h:[60,'M10 8V92M10 62A20 20 0 0 1 50 62V92']
}
// A stencil needs a bridge through every closed counter.
const bridges={0:30,O:30,Q:30,6:30,8:30,9:30,A:30,4:28,B:22,D:22,P:22,R:22}
const letters=Object.keys(strokes)
const cuts={
 broad:{w:102,h:128,k:1,per:10,top:0,track:12},
 fine:{w:64,h:80,k:.62,per:16,top:640,track:6}
}
const marks={solid:[8,888,40,40],glow:[72,888,128,128],warn:[208,888,128,128],dial:[344,888,128,128]}
const SHEET=1024

function cell(cut,ch){
 const i=letters.indexOf(ch),{w,h,per,top}=cuts[cut]
 return i<0?null:[i%per*w,top+Math.floor(i/per)*h,w,h]
}
const advance=(ch,cut)=>(strokes[ch]?.[0]??30)+cuts[cut].track
const measure=(line,cut='fine')=>[...line].reduce((n,ch)=>n+advance(ch,cut),-cuts[cut].track)

function draw(c,ch,x,y,k,width,colour='#fff',cap='round'){
 const [w,path]=strokes[ch]
 c.save()
 c.translate(x,y);c.scale(k,k);c.translate(-w/2,-50)
 c.strokeStyle=colour;c.lineWidth=width;c.lineCap=cap;c.lineJoin='round'
 c.stroke(new Path2D(path))
 c.restore()
}

// Coverage only. Vertex colour supplies the paint, so one sheet serves the
// stencils, engraved plates, dial scales and lamp glow.
function lettering(){
 if(typeof document==='undefined')return null
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=SHEET
 const c=canvas.getContext('2d')
 c.fillStyle='#000';c.fillRect(0,0,SHEET,SHEET)
 for(const ch of letters){
   const [x,y,w,h]=cell('broad',ch),[u,v,a,b]=cell('fine',ch)
   draw(c,ch,x+w/2,y+h/2,1,16,'#fff','butt')
   if(bridges[ch]){
     c.fillStyle='#000'
     c.fillRect(x+w/2-strokes[ch][0]/2+bridges[ch]-2.6,y+h/2-60,5.2,120)
   }
   draw(c,ch,u+a/2,v+b/2,cuts.fine.k,10.5)
 }
 // A few small losses at the edge of the sprayed letters.
 let seed=0x51f15e
 const random=()=>{seed=Math.imul(seed,1664525)+1013904223|0;return (seed>>>0)/4294967296}
 c.fillStyle='#000'
 for(let i=0;i<190;i++){
   c.globalAlpha=.2+.55*random()
   c.beginPath()
   c.ellipse(random()*SHEET,random()*640,.5+1.7*random(),.4+1.1*random(),random()*3,0,tau)
   c.fill()
 }
 c.globalAlpha=1
 c.fillStyle='#fff';c.fillRect(2,882,52,52)
 const [gx,gy,gw]=marks.glow,fade=c.createRadialGradient(gx+gw/2,gy+gw/2,2,gx+gw/2,gy+gw/2,gw/2-2)
 fade.addColorStop(0,'#fff');fade.addColorStop(.28,'#7a7a7a');fade.addColorStop(.62,'#1c1c1c');fade.addColorStop(1,'#000')
 c.fillStyle=fade;c.fillRect(gx,gy,gw,gw)
 const [wx,wy]=marks.warn
 c.strokeStyle=c.fillStyle='#fff';c.lineJoin=c.lineCap='round'
 c.lineWidth=9
 c.beginPath();c.moveTo(wx+64,wy+17);c.lineTo(wx+115,wy+107);c.lineTo(wx+13,wy+107);c.closePath();c.stroke()
 c.lineWidth=11
 c.beginPath();c.moveTo(wx+64,wy+49);c.lineTo(wx+64,wy+76);c.stroke()
 c.beginPath();c.arc(wx+64,wy+92,5.5,0,tau);c.fill()
 // The scale shows percent of the measured stroke, as on the D2 gauge.
 const [dx,dy]=marks.dial
 c.lineCap='butt'
 for(let i=0;i<=10;i++){
   const a=(i*10-50)*rad,outer=i%5?55:59,s=Math.sin(a),q=-Math.cos(a)
   c.lineWidth=i%5?2.4:5
   c.beginPath();c.moveTo(dx+64+44*s,dy+64+44*q);c.lineTo(dx+64+outer*s,dy+64+outer*q);c.stroke()
 }
 c.lineWidth=2
 c.beginPath();c.arc(dx+64,dy+64,43,-140*rad,-40*rad);c.stroke()
 const map=new T.CanvasTexture(canvas)
 map.name='Vigilant • yard lettering'
 map.anisotropy=8
 return map
}

// ---------------------------------------------------------------------------
// Survey. Every set holds nine coordinates and six bounds per triangle, with
// a grid over the bay so a probe only meets plates at its height. Most of
// the probes are short horizontal rays against a tall, crowded pedestal.
// A budget limits the worst case on a slow phone.
const BUDGET=9e6,PITCH=.25
function chart(set,bay){
 const nx=Math.ceil((bay[3]-bay[0])/PITCH),nz=Math.ceil((bay[5]-bay[2])/PITCH),ny=Math.ceil((bay[4]-bay[1])/PITCH)
 const layer=nx*nz,offsets=new Uint32Array(layer*ny+1)
 const column=x=>clamp(Math.floor((x-bay[0])/PITCH),0,nx-1),row=z=>clamp(Math.floor((z-bay[2])/PITCH),0,nz-1)
 const level=y=>clamp(Math.floor((y-bay[1])/PITCH),0,ny-1)
 const {box}=set,count=box.length/6
 // Count into cell end offsets, then backfill a single triangle list in
 // reverse to preserve face order without allocating an array per cell.
 function visit(t,fill){
   const b=t*6,first=column(box[b]),last=column(box[b+3]),start=row(box[b+2]),end=row(box[b+5]),top=level(box[b+4])
   for(let h=level(box[b+1]);h<=top;h++)for(let r=start;r<=end;r++)for(let c=first;c<=last;c++){
     const j=h*layer+r*nx+c
     if(fill)cells[--offsets[j]]=t
     else offsets[j]++
   }
 }
 for(let t=0;t<count;t++)visit(t,false)
 for(let j=1;j<offsets.length;j++)offsets[j]+=offsets[j-1]
 const cells=new Uint32Array(offsets.at(-1))
 for(let t=count-1;t>=0;t--)visit(t,true)
 Object.assign(set,{nx,cells,offsets,column,row,level,layer,x0:bay[0],z0:bay[2],seen:new Int32Array(count),pass:0,found:[]})
}
// Triangles over a plan rectangle, each listed once. For a line, cells that
// it misses are left out. The list is reused by the next call.
function under(set,ax,az,bx,bz,y0,y1,line){
 const {found,cells,offsets,seen,nx}=set,pass=++set.pass,ux=bx-ax,uz=bz-az,l=Math.hypot(ux,uz)
 const c0=set.column(Math.min(ax,bx)),c1=set.column(Math.max(ax,bx)),r0=set.row(Math.min(az,bz)),r1=set.row(Math.max(az,bz))
 const h0=set.level(y0),h1=set.level(y1)
 found.length=0
 for(let r=r0;r<=r1;r++)for(let c=c0;c<=c1;c++){
   if(line&&l>PITCH&&Math.abs((set.x0+(c+.5)*PITCH-ax)*uz-(set.z0+(r+.5)*PITCH-az)*ux)>.72*PITCH*l)continue
   for(let h=h0;h<=h1;h++){
     const j=h*set.layer+r*nx+c,end=offsets[j+1]
     for(let k=offsets[j];k<end;k++)if(seen[cells[k]]!==pass){seen[cells[k]]=pass;found.push(cells[k])}
   }
 }
 set.cost+=found.length
 return found
}
function strike(set,o,d,reach){
 const {tri,box}=set,ex=o.x+d.x*reach,ey=o.y+d.y*reach,ez=o.z+d.z*reach
 const x0=Math.min(o.x,ex),x1=Math.max(o.x,ex),y0=Math.min(o.y,ey),y1=Math.max(o.y,ey),z0=Math.min(o.z,ez),z1=Math.max(o.z,ez)
 const found=under(set,o.x,o.z,ex,ez,y0,y1,true)
 let best=reach,hit=-1
 for(let k=0;k<found.length;k++){
   const i=found[k]*9,b=found[k]*6
   if(box[b]>x1||box[b+3]<x0||box[b+1]>y1||box[b+4]<y0||box[b+2]>z1||box[b+5]<z0)continue
   const ax=tri[i],ay=tri[i+1],az=tri[i+2]
   const ux=tri[i+3]-ax,uy=tri[i+4]-ay,uz=tri[i+5]-az,vx=tri[i+6]-ax,vy=tri[i+7]-ay,vz=tri[i+8]-az
   const px=d.y*vz-d.z*vy,py=d.z*vx-d.x*vz,pz=d.x*vy-d.y*vx,det=ux*px+uy*py+uz*pz
   if(Math.abs(det)<1e-12)continue
   const f=1/det,sx=o.x-ax,sy=o.y-ay,sz=o.z-az,u=f*(sx*px+sy*py+sz*pz)
   if(u<-1e-6||u>1.000001)continue
   const qx=sy*uz-sz*uy,qy=sz*ux-sx*uz,qz=sx*uy-sy*ux,v=f*(d.x*qx+d.y*qy+d.z*qz)
   if(v<-1e-6||u+v>1.000001)continue
   const t=f*(vx*qx+vy*qy+vz*qz)
   if(t>1e-4&&t<best){best=t;hit=i}
 }
 if(hit<0)return null
 const a=hit,ux=tri[a+3]-tri[a],uy=tri[a+4]-tri[a+1],uz=tri[a+5]-tri[a+2]
 const vx=tri[a+6]-tri[a],vy=tri[a+7]-tri[a+1],vz=tri[a+8]-tri[a+2]
 const n=V(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx).normalize()
 return {t:best,at:V(o.x+d.x*best,o.y+d.y*best,o.z+d.z*best),n,back:n.dot(d)>0}
}

// Plate axes: u to the reader's right, v up the plate, n out of the armour.
function upright({at,n},eye){
 const v=V(0,1,0)
 if(Math.abs(n.y)>.94){
   // Print on a deck or the keel turns to the observer, square to the ship.
   // Anything steeper reads uphill.
   const away=at.clone().sub(eye)
   if(n.y<0)away.negate()
   if(Math.abs(away.x)>Math.abs(away.z))v.set(Math.sign(away.x)||1,0,0)
   else v.set(0,0,Math.sign(away.z)||1)
 }
 v.addScaledVector(n,-v.dot(n)).normalize()
 return {at,n,v,u:V(0,0,0).crossVectors(v,n)}
}

// A plate may bridge a seam or the curve of a round skirt. Nothing may stand
// through it, and no corner may hang over an edge.
function bedded(bay,{at,u,v,n},w,h){
 const down=n.clone().negate(),o=V(0,0,0)
 for(let j=-1;j<=1;j++)for(let i=-2;i<=2;i++){
   o.copy(at).addScaledVector(u,i*w/4).addScaledVector(v,j*h/2).addScaledVector(n,.12)
   const s=strike(bay.fixed,o,down,.24)
   if(!s||s.back||.12-s.t>.009||.12-s.t<-.047)return false
 }
 const {tri,box}=bay.fixed,r=Math.hypot(w,h)/2
 for(const t of under(bay.fixed,at.x-r,at.z-r,at.x+r,at.z+r,at.y-r,at.y+r)){
   const i=t*9,b=t*6
   if(box[b]>at.x+r||box[b+3]<at.x-r||box[b+1]>at.y+r||box[b+4]<at.y-r||box[b+2]>at.z+r||box[b+5]<at.z-r)continue
   let a0=9,a1=-9,b0=9,b1=-9,c0=9,c1=-9
   for(let k=i;k<i+9;k+=3){
     const x=tri[k]-at.x,y=tri[k+1]-at.y,z=tri[k+2]-at.z
     const a=x*u.x+y*u.y+z*u.z,q=x*v.x+y*v.y+z*v.z,c=x*n.x+y*n.y+z*n.z
     a0=Math.min(a0,a);a1=Math.max(a1,a);b0=Math.min(b0,q);b1=Math.max(b1,q);c0=Math.min(c0,c);c1=Math.max(c1,c)
   }
   if(c1>.011&&c0<.13&&a1>-w/2&&a0<w/2&&b1>-h/2&&b0<h/2)return false
 }
 return true
}
function visible(bay,{at,n},eye){
 const o=at.clone().addScaledVector(n,.07),d=eye.clone().sub(o),far=d.length()
 d.divideScalar(far)
 if(d.dot(n)<.1)return false
 const reach=Math.min(6,far-.05)
 return !strike(bay.fixed,o,d,reach)&&!strike(bay.moving,o,d,reach)
}
// Lanes run in order of preference. Within a lane take the middle of the
// passing heights, away from both edges of the face.
function settle(bay,lanes,w,h,eye){
 const r=Math.hypot(w,h)/2
 for(const lane of lanes){
   const fits=[]
   for(const {o,d,reach} of lane){
     if(bay.fixed.cost+bay.moving.cost>BUDGET)return null
     const s=strike(bay.fixed,o,d,reach)
     if(!s||s.back||s.n.dot(d)>-.25)continue
     const f=upright(s,eye)
     if(bay.taken.some(t=>t.at.distanceTo(f.at)<.88*(t.r+r)))continue
     if(bedded(bay,f,w,h)&&visible(bay,f,eye))fits.push(f)
   }
   if(fits.length){
     const f=fits[fits.length>>1]
     bay.taken.push({at:f.at,r})
     return f
   }
 }
 return null
}

// ---------------------------------------------------------------------------
// Service bays. Centres, seats, panel stations and travel come from
// ship.json. Rim offsets follow services.py and ground_kit.py.
const mountPlate={W:.62,H:.28,span:.82,clip:.042,
 code:{x:-.196,w:.19,h:.19,size:.078,lines:[.0175,.0165]},dial:{x:-.012,y:-.004,r:.064},
 head:{x:.135,w:.092,h:.208,lens:[.062,.034],pitch:.064},tag:{x:.304,w:.1,h:.158},gland:-.372}
const keelPlate={W:.44,H:.19,span:.6,clip:.03,
 code:{x:-.108,w:.18,h:.138,size:.056,lines:[.0135,.0125]},
 head:{x:.048,w:.074,h:.148,lens:[.05,.024],pitch:.046},tag:{x:.214,w:.086,h:.13},gland:-.27}
const converter={reactP:'FP',react2P:'AP',reactS:'FS',react2S:'AS'}
const rodGate={react2P:'reactP2',react2S:'reactS2'}
const bankName={forward:'FWD',aft:'AFT',strike:'STRIKE'}

// Horizontal probes around a pedestal, nearest the chosen bearing first.
function around(bay,eye,spread=72){
 const lanes=[],from=Math.atan2(eye.z-bay.z,eye.x-bay.x)
 for(let q=0;q<=spread;q+=8)for(const d of q?[1,-1]:[0]){
   const a=from+d*q*rad,x=Math.cos(a),z=Math.sin(a),lane=[]
   for(let y=bay.high;(y-bay.low)*bay.top>0;y-=bay.top*.05)
     lane.push({o:V(bay.x+x*bay.rmax,y,bay.z+z*bay.rmax),d:V(-x,0,-z),reach:bay.rmax-bay.rmin})
   lanes.push(lane)
 }
 return lanes
}
// Probes driven inboard against a side face.
function abeam(d,x,reach,high,low,stations){
 return stations.map(z=>{
   const lane=[]
   for(let y=high;y>low;y-=.045)lane.push({o:V(d*x,y,z),d:V(-d,0,0),reach})
   return lane
 })
}
// Probes driven up into the keel beside a cover.
function below(x,z,d,out,along){
 const steps=[0,.35,-.35,.7,-.7],at=[]
 for(const s of steps)at.push([x+d*out,z+s])
 for(const s of steps)at.push([x-d*out,z+s])
 for(const k of [-1,1])for(const s of [0,.3,-.3])at.push([x+s,z+k*along])
 return at.map(([u,w])=>[{o:V(u,-5.7,w),d:V(0,1,0),reach:2.1}])
}

export function serviceBays(spec){
 const panels=new Map(spec.access.map(a=>[a.id,a]))
 const cameras=new Map(equipment.filter(v=>v.mode==='orbit').map(v=>[v.id.slice(3),v.eye]))
 const sweeps=new Map()
 for(const g of Object.values(spec.groups))if(g.mount)for(const m of g.move||[]){
   const s=sweeps.get(g.mount)||{yaw:0,rise:0}
   if(m[6])s.yaw=m[8]
   else if(m[5])s.rise=Math.abs(m[8])
   sweeps.set(g.mount,s)
 }
 const bays=[],empty=()=>({tri:[],box:[],cost:0})
 for(const f of spec.hull){
   const panel=panels.get(f.station)
   if(!panel)continue
   const [x,y,z]=f.p,d=Math.sign(x)||1
   const address='D2 '+(panel.panelSide==='S'?'STBD':'PORT')+' '+panel.panelStation.toFixed(2)+' m'
   const bay={id:f.id,station:f.station,x,z,d,fixed:empty(),moving:empty(),taken:[],shape:keelPlate,ends:['SHUT','OPEN','ISO']}
   const look=(a,b,c)=>V(...(cameras.get(f.id)||[x+d*a,y+b,z+c]))
   switch(f.kind){
     case 'rail':case 'beam':{
       const rail=f.kind==='rail',seat=f.seat[1],root=f.root[1],top=Math.sign(seat)
       const rmin=rail?2.3:1.4,rmax=rail?3.9:3.05,pad=rmax+.5
       Object.assign(bay,{mount:f.id,gate:'battery',rail,top,seat,rmin,rmax,core:rail?1.5:.95,
         high:seat+top*(rail?.25:.06),low:root+top*.06,sweep:sweeps.get(f.id),shape:mountPlate,
         ends:['STOW','TRAIN','ISO'],code:f.id,lines:[rail?'TWIN RAIL':'TWIN BEAM',address],size:rail?.34:.25})
       bay.box=[x-pad,Math.min(root-top*.5,seat+top*1.7),z-pad,x+pad,Math.max(root-top*.5,seat+top*1.7),z+pad]
       bay.eye=look(6,top*4,5)
       // The second code faces the other end of the ship, for the deck and
       // keel views that the inspection camera does not serve.
       const across=V(x+d*9,y+top*6.5,z+(bay.eye.z>z?-10:10))
       bay.lanes=around(bay,bay.eye)
       bay.letters=[{eye:bay.eye,lanes:bay.lanes},{eye:across,lanes:around(bay,across)}]
       break
     }
     case 'magazine':{
       const at=f.members.map(m=>m.p),outer=Math.max(...at.map(p=>Math.abs(p[0])))+(f.columns===4?.69:.53)
       const z0=Math.min(...at.map(p=>p[2]))-.5,z1=Math.max(...at.map(p=>p[2]))+.5,mid=(z0+z1)/2
       const stations=[mid]
       for(let s=.45;s<(z1-z0)/2;s+=.45)stations.push(mid-s,mid+s)
       const bank=f.id.slice(0,-1)
       Object.assign(bay,{gate:bank,code:bankName[bank]+' '+f.id.at(-1),size:.2,
         lines:['CELLS '+f.members[0].id.slice(-2)+'-'+f.members.at(-1).id.slice(-2),address]})
       const near=d*(outer-.5),far=d*(outer+2)
       bay.box=[Math.min(near,far),3.5,z0-.7,Math.max(near,far),5.7,z1+.7]
       bay.eye=V(d*(outer+5),y+5,mid-1)
       bay.lanes=abeam(d,outer+1.5,1.8,4.66,3.86,stations)
       bay.letters=[{eye:bay.eye,lanes:bay.lanes}]
       break
     }
     case 'fuel':case 'rod':{
       const fuel=f.kind==='fuel',gate=rodGate[f.id]||f.id
       Object.assign(bay,{gate,code:fuel?(d<0?'P01':'S02'):converter[f.id],size:.2,
         lines:[spec.gates[gate].title.toUpperCase(),address]})
       bay.box=[x-2.1,-4.9,z-2.9,x+2.1,-3.4,z+2.9]
       bay.eye=look(3,-3.2,-3)
       bay.lanes=below(x,z,d,fuel?1.3:.99,fuel?2.2:1.32)
       bay.letters=[{eye:bay.eye,lanes:bay.lanes}]
       break
     }
     case 'gear':{
       const n=Number(f.id[4])
       Object.assign(bay,{gate:'gear',code:(d<0?'P':'S')+n,lines:['LANDING PAD',address],ends:['UP','DOWN','ISO'],size:n===3?.36:.24})
       bay.box=[x-2.7,-4.9,z-2.7,x+2.7,-2.9,z+2.7]
       bay.eye=look(6,-4.4,-3)
       // Only the after wells have a deep skirt. The others go on the keel.
       bay.lanes=[...(n===3?abeam(d,Math.abs(x)+2.4,1.5,-3.2,-4.05,[z,z+.55,z-.55,z+1,z-1]):[]),...below(x,z,d,1.64,1.95)]
       bay.letters=[{eye:bay.eye,lanes:bay.lanes}]
       break
     }
     case 'scoop':
       Object.assign(bay,{gate:'scoops',code:'SCOOP '+f.id.at(-1),lines:['METHANE '+spec.refit.serviceLimit+' t/h',address]})
       bay.box=[Math.min(d*8.9,d*13.1),-5.5,36.3,Math.max(d*8.9,d*13.1),-3.7,40.2]
       bay.eye=look(5,-2.4,-4)
       bay.lanes=[...abeam(d,12.9,2.3,-4.1,-4.85,[37.6,38.1,38.6,37.2,39.1]),
         ...[37.6,38.2,38.8,39.4].map(w=>[{o:V(x,-6.2,w),d:V(0,1,0),reach:2.4}])]
       break
     case 'dock':
       Object.assign(bay,{gate:'station',code:'DOCK',ends:['FREE','SEAT','ISO'],
         lines:['BORE '+spec.collar.bore.toFixed(3)+' m',address]})
       bay.box=[-2.6,-5.2,65.9,2.6,-3.6,71.4]
       bay.eye=look(4.6,-2.8,-3.5)
       bay.lanes=[[.96,1.03],[.96,-1.03],[-.96,1.03],[-.96,-1.03],[1.75,0],[1.75,.5],[1.75,-.5],[-1.75,0],[0,1.9],[0,-1.9]]
         .map(([u,w])=>[{o:V(u,-5.9,z+w),d:V(0,1,0),reach:2.2}])
       break
     case 'lift':
       Object.assign(bay,{gate:'lift',code:'LIFT',ends:['HOME','DOWN','ISO'],lines:['KEEP CLEAR',address]})
       bay.box=[-2.5,-5.2,61.3,2.5,-3.5,67.5]
       bay.eye=look(4.8,-5,2.5)
       bay.lanes=below(x,z,d,1.5,2.05)
       break
     default:continue
   }
   bays.push(bay)
 }
 return bays
}

// ---------------------------------------------------------------------------
// Hardware. One static mesh holds every plate, bezel, hood and fastener. Small
// parts draw into their own centre before they become sub-pixel shimmer.
const recede=`#include <begin_vertex>
     transformed=mix(transformed,part.xyz,smoothstep(.84*part.w,part.w,distance(cameraPosition,part.xyz)));`

function outline(w,h,c,steps){
 const a=w/2,b=h/2
 if(!c)return [[-a,-b],[a,-b],[a,b],[-a,b]]
 const list=[]
 for(const [x,y,from] of [[a-c,c-b,-tau/4],[a-c,b-c,0],[c-a,b-c,tau/4],[c-a,c-b,tau/2]])
   for(let i=0;i<=steps;i++){
     const t=from+i/steps*tau/4,nx=Math.cos(t),ny=Math.sin(t)
     list.push([x+c*nx,y+c*ny,nx,ny])
   }
 return list
}

function hardware(){
 const data={position:[],normal:[],color:[],finish:[],part:[]},index=[]
 const tone=new T.Color(),p=V(0,0,0),q=V(0,0,0),centre=V(0,0,0)
 let f,metal=0,rough=.6,far=200
 const world=(out,x,y,z)=>out.copy(f.at).addScaledVector(f.u,x).addScaledVector(f.v,y).addScaledVector(f.n,z)
 function vertex([x,y,z],[a,b,c]){
   world(p,x,y,z)
   q.set(0,0,0).addScaledVector(f.u,a).addScaledVector(f.v,b).addScaledVector(f.n,c).normalize()
   data.position.push(p.x,p.y,p.z);data.normal.push(q.x,q.y,q.z)
   data.color.push(tone.r,tone.g,tone.b);data.finish.push(metal,rough)
   data.part.push(centre.x,centre.y,centre.z,far)
 }
 // Anticlockwise from outside. Flat, unless a normal is given per corner.
 function face(points,normals){
   let flat
   if(!normals){
     const [a,b,c]=points,ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2]
     flat=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx]
   }
   const first=data.position.length/3
   for(let i=0;i<points.length;i++)vertex(points[i],normals?normals[i]:flat)
   for(let i=2;i<points.length;i++)index.push(first,first+i-1,first+i)
 }
 const about=(x,y,z,w,h)=>{world(centre,x,y,z);far=clamp(760*Math.sqrt(w*h),15,520)}
 const api={
   at(frame){f=frame;return api},
   coat(hex,m,r){tone.set(hex);metal=m;rough=r;return api},
   slab(x,y,z0,z1,w,h,{clip=0,round=0,edge=.0012}={}){
     about(x,y,(z0+z1)/2,w,h)
     const c=clip||round,smooth=round>0,steps=!smooth?1:c>.008?4:2
     const a=outline(w,h,c,steps),b=outline(w-2*edge,h-2*edge,c&&Math.max(.0004,c-(smooth?1:.59)*edge),steps)
     const at=(v,z)=>[x+v[0],y+v[1],z],out=v=>[v[2],v[3],0]
     for(let i=0;i<a.length;i++){
       const j=(i+1)%a.length
       face([at(a[i],z0),at(a[j],z0),at(a[j],z1-edge),at(a[i],z1-edge)],smooth?[out(a[i]),out(a[j]),out(a[j]),out(a[i])]:null)
       face([at(a[i],z1-edge),at(a[j],z1-edge),at(b[j],z1),at(b[i],z1)])
     }
     face(b.map(v=>at(v,z1)))
     return api
   },
   // Turned profile, [radius, height], from the outside foot to the top.
   lathe(x,y,profile,n=20){
     const wide=2*Math.max(...profile.map(v=>v[0]))
     about(x,y,(profile[0][1]+profile.at(-1)[1])/2,wide,wide)
     for(let k=1;k<profile.length;k++){
       const [r0,z0]=profile[k-1],[r1,z1]=profile[k],l=Math.hypot(r1-r0,z1-z0),nr=(z1-z0)/l,nz=(r0-r1)/l
       for(let i=0;i<n;i++){
         const a=i/n*tau,b=(i+1)/n*tau,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b)
         const A=[x+r0*ca,y+r0*sa,z0],B=[x+r0*cb,y+r0*sb,z0],C=[x+r1*cb,y+r1*sb,z1],D=[x+r1*ca,y+r1*sa,z1]
         const na=[nr*ca,nr*sa,nz],nb=[nr*cb,nr*sb,nz],soft=n>8
         if(r1>1e-6)face([A,B,C,D],soft?[na,nb,nb,na]:null)
         else face([A,B,D],soft?[na,nb,na]:null)
       }
     }
     return api
   },
   // A pin lying along the plate, parallel to v.
   pin(x,y0,y1,z,r,n=10){
     about(x,(y0+y1)/2,z,r*3,y1-y0)
     const ring=y=>Array.from({length:n},(_,i)=>[x+r*Math.sin(i/n*tau),y,z+r*Math.cos(i/n*tau)])
     const out=Array.from({length:n},(_,i)=>[Math.sin(i/n*tau),0,Math.cos(i/n*tau)]),a=ring(y0),b=ring(y1)
     for(let i=0;i<n;i++){const j=(i+1)%n;face([a[i],a[j],b[j],b[i]],[out[i],out[j],out[j],out[i]])}
     face(b);face([...a].reverse())
     return api
   },
   hose(points,r){
     const g=new T.TubeGeometry(new T.CatmullRomCurve3(points.map(v=>V(...v))),12,r,8,false)
     const {position:a,normal:b}=g.attributes,first=data.position.length/3
     about(...points[points.length>>1],r*7,r*7)
     for(let i=0;i<a.count;i++)vertex([a.getX(i),a.getY(i),a.getZ(i)],[b.getX(i),b.getY(i),b.getZ(i)])
     for(let i=0;i<g.index.count;i++)index.push(first+g.index.getX(i))
     g.dispose()
     return api
   },
   // Flush captive screw on trim. Recessed slot, no raised head.
   screw(x,y,z,r){
     api.coat(steel,.8,.34).lathe(x,y,[[r,z],[r,z+.0007],[0,z+.0007]],10)
     return api.coat(black,.1,.8).slab(x,y,z+.0006,z+.0009,r*1.35,r*.3,{edge:.0001})
   },
   // Washer-backed bolt on a loaded joint.
   bolt(x,y,z,r){
     api.coat(steel,.78,.4).lathe(x,y,[[r*1.65,z],[r*1.65,z+.0016],[0,z+.0016]],12)
     return api.coat(nickel,.82,.33).lathe(x,y,[[r,z+.0016],[r,z+.006],[r*.86,z+.0068],[0,z+.0068]],6)
   },
   mesh(){
     const geometry=new T.BufferGeometry()
     for(const [name,size] of [['position',3],['normal',3],['color',3],['finish',2],['part',4]])
       geometry.setAttribute(name,new T.Float32BufferAttribute(data[name],size))
     geometry.setIndex(index)
     const material=new T.MeshStandardMaterial({name:'Yard fittings',vertexColors:true})
     material.customProgramCacheKey=()=>'vigilant-yard-fittings'
     material.onBeforeCompile=shader=>{
       shader.vertexShader='attribute vec4 part;\nattribute vec2 finish;\nvarying vec2 vFinish;\n'+
         shader.vertexShader.replace('#include <begin_vertex>',recede+'\n     vFinish=finish;')
       shader.fragmentShader='varying vec2 vFinish;\n'+shader.fragmentShader
         .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n     roughnessFactor=vFinish.y;')
         .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n     metalnessFactor=vFinish.x;')
     }
     const mesh=new T.Mesh(geometry,material)
     mesh.name='Yard fittings'
     return mesh
   }
 }
 return api
}

// ---------------------------------------------------------------------------
// Print. Paint and engraving are separate from the parts they lie on.
function printer(){
 const data={position:[],normal:[],color:[],uv:[],part:[]},index=[],tone=new T.Color(),c=V(0,0,0)
 function quad(f,x,y,z,w,h,[px,py,pw,ph],colour){
   const first=data.position.length/3,far=clamp(1100*Math.sqrt(w*h),16,640)
   const u=[(px+1)/SHEET,(px+pw-1)/SHEET],v=[1-(py+ph-1)/SHEET,1-(py+1)/SHEET]
   tone.set(colour)
   for(const [a,b] of [[0,0],[1,0],[1,1],[0,1]]){
     c.copy(f.at).addScaledVector(f.u,x+(a-.5)*w).addScaledVector(f.v,y+(b-.5)*h).addScaledVector(f.n,z)
     data.position.push(c.x,c.y,c.z);data.normal.push(f.n.x,f.n.y,f.n.z)
     data.color.push(tone.r,tone.g,tone.b);data.uv.push(u[a],v[b])
   }
   c.copy(f.at).addScaledVector(f.u,x).addScaledVector(f.v,y).addScaledVector(f.n,z)
   for(let i=0;i<4;i++)data.part.push(c.x,c.y,c.z,far)
   index.push(first,first+1,first+2,first,first+2,first+3)
 }
 function glyph(f,ch,x,y,z,size,colour,cut){
   const area=cell(cut,ch)
   if(!area)return
   const s=size/100/cuts[cut].k
   quad(f,x,y,z,area[2]*s,area[3]*s,area,colour)
 }
 function text(f,line,x,y,z,size,{colour=ivory,cut='fine',max=Infinity}={}){
   let wide=measure(line,cut)*size/100
   if(wide>max){size*=max/wide;wide=max}
   let at=x-wide/2
   for(const ch of line){
     const w=(strokes[ch]?.[0]??30)*size/100
     if(ch!==' ')glyph(f,ch,at+w/2,y,z,size,colour,cut)
     at+=w+cuts[cut].track*size/100
   }
 }
 function mesh(sheet){
   const geometry=new T.BufferGeometry()
   for(const [name,size] of [['position',3],['normal',3],['color',3],['uv',2],['part',4]])
     geometry.setAttribute(name,new T.Float32BufferAttribute(data[name],size))
   geometry.setIndex(index)
   const material=new T.MeshStandardMaterial({name:'Yard print',vertexColors:true,alphaMap:sheet,transparent:true,depthWrite:false,
     roughness:.63,metalness:0,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4})
   material.customProgramCacheKey=()=>'vigilant-yard-print'
   material.onBeforeCompile=shader=>{
     shader.vertexShader='attribute vec4 part;\n'+shader.vertexShader.replace('#include <begin_vertex>',recede)
   }
   const mesh=new T.Mesh(geometry,material)
   mesh.name='Yard print'
   return mesh
 }
 return {quad,text,glyph,mesh}
}

// ---------------------------------------------------------------------------
// Moving parts. Needles and hinged tags share one mesh. A change rewrites
// only the vertices of that part, so an idle ship uploads nothing.
const TAG=[256,512],tagGlyph=[26,32,.26,9]
function tagSheet(){
 if(typeof document==='undefined')return null
 const canvas=document.createElement('canvas')
 canvas.width=TAG[0];canvas.height=TAG[1]
 const c=canvas.getContext('2d'),orange='#e2922c',ink='#15171a'
 c.fillStyle=orange;c.fillRect(0,0,128,192)
 c.fillStyle=ink;c.fillRect(0,12,128,40)
 const line=(text,x,y,k,width,colour)=>{
   let at=x-measure(text)*k/2
   for(const ch of text){
     const w=strokes[ch]?.[0]??30
     if(ch!==' ')draw(c,ch,at+w*k/2,y,k,width,colour)
     at+=(w+cuts.fine.track)*k
   }
 }
 line('ISOLATED',66,32,.23,13,orange)
 line('CLEAR AT',66,156,.13,12,ink)
 line('D2 PANEL',66,173,.13,12,ink)
 // Two eyelets along the hinge.
 for(const y of [70,136]){
   c.fillStyle=ink;c.beginPath();c.arc(9,y,5,0,tau);c.fill()
   c.fillStyle='#9aa2a5';c.beginPath();c.arc(9,y,3,0,tau);c.fill()
 }
 c.fillStyle='#2b3338';c.fillRect(128,0,128,192)
 c.strokeStyle='#59646b';c.lineWidth=3;c.strokeRect(137,9,110,174)
 line('ISO TAG',192,84,.2,11,'#8b969b')
 line('CLIPPED',192,112,.15,11,'#6c777d')
 for(const [i,colour] of [orange,'#d9ddd6','#15171a','#616a70'].entries()){
   c.fillStyle=colour;c.fillRect(i*32,200,32,16)
 }
 const [w,h,k,per]=tagGlyph
 c.fillStyle=orange;c.fillRect(0,224,256,288)
 letters.forEach((ch,i)=>draw(c,ch,i%per*w+w/2,224+Math.floor(i/per)*h+h/2,k,13,ink))
 const map=new T.CanvasTexture(canvas)
 map.name='Vigilant • isolation tags'
 map.colorSpace=T.SRGBColorSpace
 map.anisotropy=8
 return map
}
const tagRect=(x,y,w,h)=>[x/TAG[0],1-(y+h)/TAG[1],(x+w)/TAG[0],1-y/TAG[1]]
const swatch=i=>tagRect(i*32+6,204,20,8)
function tagCell(ch,wide){
 const [w,h,k,per]=tagGlyph,i=letters.indexOf(ch),span=wide*k
 return tagRect(i%per*w+(w-span)/2,224+Math.floor(i/per)*h+1,span,h-2)
}

function linkage(){
 const raw={position:[],normal:[],uv:[]},index=[],rigs=[]
 let position,normal,uv
 // Local axes of a tag are the distance from its hinge, its height and its
 // thickness. A needle uses its width, its length and its height.
 function rig(f,x,y,z,tag){
   const r={f,x,y,z,tag,first:raw.position.length/3,count:0,local:[],angle:NaN,digits:[]}
   rigs.push(r)
   return r
 }
 function plane(r,corners,n,[u0,v0,u1,v1]){
   const k=raw.position.length/3
   for(const [i,[a,b,c]] of corners.entries()){
     r.local.push(a,b,c,...n)
     raw.position.push(0,0,0);raw.normal.push(0,1,0)
     raw.uv.push(i===0||i===3?u0:u1,i<2?v0:v1)
   }
   const [p,q,s]=corners,ux=q[0]-p[0],uy=q[1]-p[1],uz=q[2]-p[2],vx=s[0]-p[0],vy=s[1]-p[1],vz=s[2]-p[2]
   const out=(uy*vz-uz*vy)*n[0]+(uz*vx-ux*vz)*n[1]+(ux*vy-uy*vx)*n[2]>0
   // The axes of a tag are left handed once it hangs on the board.
   index.push(...(out===r.tag?[k,k+2,k+1,k,k+3,k+2]:[k,k+1,k+2,k,k+2,k+3]))
   r.count+=4
   return k
 }
 function turn(r,angle){
   if(r.angle===angle)return
   r.angle=angle
   const {local,first,count,f}=r,c=Math.cos(angle),s=Math.sin(angle)
   for(let i=0;i<count;i++){
     const k=i*6,a=local[k],b=local[k+1],t=local[k+2],p=local[k+3],q=local[k+4],w=local[k+5]
     let X,Y,Z,x,y,z
     if(r.tag){
       X=r.x-a*c+t*s;Y=r.y+b;Z=r.z+a*s+t*c
       x=-p*c+w*s;y=q;z=p*s+w*c
     }else{
       X=r.x+a*c+b*s;Y=r.y-a*s+b*c;Z=r.z+t
       x=p*c+q*s;y=-p*s+q*c;z=w
     }
     position.setXYZ(first+i,f.at.x+f.u.x*X+f.v.x*Y+f.n.x*Z,f.at.y+f.u.y*X+f.v.y*Y+f.n.y*Z,f.at.z+f.u.z*X+f.v.z*Y+f.n.z*Z)
     normal.setXYZ(first+i,f.u.x*x+f.v.x*y+f.n.x*z,f.u.y*x+f.v.y*y+f.n.y*z,f.u.z*x+f.v.z*y+f.n.z*z)
   }
   position.addUpdateRange(first*3,count*3);position.needsUpdate=true
   normal.addUpdateRange(first*3,count*3);normal.needsUpdate=true
 }
 function needle(f,{x,y,r}){
   const q=rig(f,x,y,.0402,false)
   plane(q,[[-.0032,-.2*r,0],[.0032,-.2*r,0],[.0011,.74*r,0],[-.0011,.74*r,0]],[0,0,1],swatch(1))
   return q
 }
 // The printed side faces the board until the circuit is isolated.
 function tag(f,{x,w,h},code){
   const q=rig(f,x,0,.0556,true),t=.0013,b=h/2
   plane(q,[[0,-b,-t],[w,-b,-t],[w,b,-t],[0,b,-t]],[0,0,-1],tagRect(1,1,126,190))
   const [u0,v0,u1,v1]=tagRect(129,1,126,190)
   plane(q,[[0,-b,t],[w,-b,t],[w,b,t],[0,b,t]],[0,0,1],[u1,v0,u0,v1])
   plane(q,[[w,-b,-t],[w,-b,t],[w,b,t],[w,b,-t]],[1,0,0],swatch(0))
   plane(q,[[0,b,-t],[w,b,-t],[w,b,t],[0,b,t]],[0,1,0],swatch(0))
   plane(q,[[0,-b,-t],[w,-b,-t],[w,-b,t],[0,-b,t]],[0,-1,0],swatch(0))
   const line=(text,y,size,live=0)=>{
     const wide=measure(text)
     size=Math.min(size,.8*w*100/wide)
     let at=.54*w-wide*size/200
     for(const [i,ch] of [...text].entries()){
       const full=strokes[ch]?.[0]??30,span=(live&&i>=text.length-live?60:full)+4,a=at+full*size/200,s=span*size/200,e=.58*size
       at+=(full+cuts.fine.track)*size/100
       if(ch===' ')continue
       const k=plane(q,[[a-s,y-e,-t-.0008],[a+s,y-e,-t-.0008],[a+s,y+e,-t-.0008],[a-s,y+e,-t-.0008]],[0,0,-1],tagCell(ch,span))
       if(live&&i>=text.length-live)q.digits.push(k)
     }
   }
   line('D2-000',.012,.03,3)
   line(code,-.17*h,.024)
   return q
 }
 function number(r,ticket){
   r.digits.forEach((k,i)=>{
     const ch=ticket.at(i-r.digits.length)
     if(!strokes[ch])return
     const [u0,v0,u1,v1]=tagCell(ch,64)
     uv.setXY(k,u0,v0);uv.setXY(k+1,u1,v0);uv.setXY(k+2,u1,v1);uv.setXY(k+3,u0,v1)
     uv.addUpdateRange(k*2,8)
   })
   uv.needsUpdate=true
 }
 function mesh(sheet,rest){
   const geometry=new T.BufferGeometry()
   position=new T.Float32BufferAttribute(raw.position,3).setUsage(T.DynamicDrawUsage)
   normal=new T.Float32BufferAttribute(raw.normal,3).setUsage(T.DynamicDrawUsage)
   uv=new T.Float32BufferAttribute(raw.uv,2).setUsage(T.DynamicDrawUsage)
   geometry.setAttribute('position',position).setAttribute('normal',normal).setAttribute('uv',uv)
   geometry.setIndex(index)
   for(const r of rigs){r.local=new Float32Array(r.local);turn(r,r.tag?0:rest)}
   position.clearUpdateRanges();normal.clearUpdateRanges()
   const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({name:'Isolation tags',map:sheet,roughness:.58,metalness:.04,side:T.DoubleSide}))
   mesh.name='Isolation tags'
   return mesh
 }
 return {needle,tag,turn,number,mesh}
}

// Lit windows and the small pool each one throws. Black adds nothing.
const tones=[[.15,.72,.63],[1,.87,.62],[1,.47,.06]]
const strength=[.34,.9,1]
function lampBank(){
 const raw={position:[],uv:[]},index=[],which=[],p=V(0,0,0)
 let color
 function add(f,x,y,w,h,tone){
   for(const [z,a,b,[px,py,pw,ph]] of [[.0491,w,h,marks.solid],[.0497,w*3.1,h*4.4,marks.glow]]){
     const k=raw.position.length/3
     for(const [i,j] of [[0,0],[1,0],[1,1],[0,1]]){
       p.copy(f.at).addScaledVector(f.u,x+(i-.5)*a).addScaledVector(f.v,y+(j-.5)*b).addScaledVector(f.n,z)
       raw.position.push(p.x,p.y,p.z)
       raw.uv.push((px+1+i*(pw-2))/SHEET,1-(py+ph-1-j*(ph-2))/SHEET)
     }
     index.push(k,k+1,k+2,k,k+2,k+3)
   }
   return which.push(tone)-1
 }
 function set(lamp,on){
   const tone=which[lamp],[r,g,b]=tones[tone],a=on?strength[tone]:0
   for(let i=0;i<8;i++){const s=i<4?a:a*.3;color.setXYZ(lamp*8+i,r*s,g*s,b*s)}
   color.addUpdateRange(lamp*24,24);color.needsUpdate=true
 }
 function mesh(sheet){
   const geometry=new T.BufferGeometry()
   color=new T.Float32BufferAttribute(new Float32Array(raw.position.length),3).setUsage(T.DynamicDrawUsage)
   geometry.setAttribute('position',new T.Float32BufferAttribute(raw.position,3))
   geometry.setAttribute('uv',new T.Float32BufferAttribute(raw.uv,2)).setAttribute('color',color)
   geometry.setIndex(index)
   const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({name:'Service signals',vertexColors:true,alphaMap:sheet,transparent:true,
     blending:T.AdditiveBlending,depthWrite:false,toneMapped:false,fog:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4}))
   mesh.name='Service signals'
   mesh.renderOrder=2
   return mesh
 }
 return {add,set,mesh}
}

// ---------------------------------------------------------------------------
// A formed tray with an open lip. Identity, travel, signal and tag each have
// their own pocket, and the gland shows where the feed enters the armour.
function board(k,ink,link,lamps,f,bay){
 const {W,H,clip,code,dial,head,tag,gland}=bay.shape,corners=[[-1,-1],[1,-1],[1,1],[-1,1]]
 k.at(f)
 // The back box reaches down to meet a curved skirt or a seam.
 k.coat(well,.25,.82).slab(0,0,-.034,.016,W-.016,H-.016,{clip:clip-.006})
 k.coat(navy,.16,.55).slab(0,0,.016,.024,W,H,{clip,edge:.002})
 k.coat(well,.08,.88).slab(0,0,.024,.0252,W-.05,H-.05,{clip:clip*.6,edge:.0004})
 // Returned lip. Open corners and a split lower rail let it drain.
 const lip=.022,long=W-2*clip-.012,tall=H-2*clip-.012,half=(long-.07)/2
 k.coat(navy,.16,.5).slab(0,(H-lip)/2,.024,.05,long,lip,{edge:.002})
 for(const d of [-1,1]){
   k.slab(d*(W-lip)/2,0,.024,.05,lip,tall,{edge:.002})
   k.slab(d*(half+.07)/2,(lip-H)/2,.024,.05,half,lip,{edge:.002})
 }
 for(const [a,b] of corners)k.bolt(a*(W/2-.033),b*(H/2-.033),.0252,.0068)

 // Detachable code plate on four stand-offs, held by captive screws.
 k.coat(steel,.7,.42)
 for(const [a,b] of corners)k.lathe(code.x+a*(code.w/2-.016),b*(code.h/2-.016),[[.006,.025],[.006,.031],[0,.031]],9)
 k.coat(nickel,.7,.37).slab(code.x,0,.031,.0348,code.w,code.h,{round:.012,edge:.0009})
 for(const [a,b] of corners)k.screw(code.x+a*(code.w/2-.0105),b*(code.h/2-.0105),.0348,.0052)
 const fit={colour:black,max:code.w*.84}
 ink.text(f,bay.code,code.x,code.h*.18,.0353,code.size,fit)
 ink.text(f,bay.lines[0],code.x,-code.h*.155,.0353,code.lines[0],fit)
 ink.text(f,bay.lines[1],code.x,-code.h*.315,.0353,code.lines[1],fit)

 let needle=null
 if(dial){
   const {x,y,r}=dial
   k.coat('#7f888c',.82,.3).lathe(x,y,[[r+.010,.025],[r+.010,.043],[r+.006,.048],[r,.048],[r-.003,.0362]],32)
   k.coat(black,.05,.7).lathe(x,y,[[r-.002,.0362],[0,.0362]],32)
   ink.quad(f,x,y,.0366,1.86*r,1.86*r,marks.dial,ivory)
   ink.text(f,bay.ends[0],x-.5*r,y-.5*r,.0366,.0092)
   ink.text(f,bay.ends[1],x+.48*r,y-.5*r,.0366,.0092)
   k.coat(steel,.8,.34).lathe(x,y,[[.0075,.0362],[.0075,.0425],[.0058,.0434],[0,.0434]],14)
   needle=link.needle(f,dial)
 }

 // Bought-in signal head. One lens is lit at a time and each has a hood.
 k.coat(resin,.03,.52).slab(head.x,0,.0252,.047,head.w,head.h,{round:.013,edge:.003})
 const lamp=[1,0,-1].map((row,i)=>{
   const y=row*head.pitch+.007,[w,h]=head.lens
   k.coat(glass,0,.17).slab(head.x,y,.047,.0486,w,h,{round:.005,edge:.0006})
   k.coat(black,.04,.72).slab(head.x,y+h/2+.003,.047,.06,w+.01,.0048,{edge:.0008})
   ink.text(f,bay.ends[i],head.x,y-h/2-.0076,.0474,.0086)
   return lamps.add(f,head.x,y,w*.9,h*.84,i)
 })[0]

 // Hinge, spring clip and the captive tag it retains.
 for(const y of [-.3,.3])k.coat(steel,.8,.36).pin(tag.x,y*tag.h-.017,y*tag.h+.017,.0556,.0042)
 k.coat(nickel,.78,.3).slab(tag.x-tag.w-.0055,0,.0252,.0612,.0032,.05,{edge:.0006})
 k.slab(tag.x-tag.w+.0025,0,.0599,.0616,.0165,.05,{edge:.0005})
 const hung=link.tag(f,tag,bay.code)

 // Armoured feed from a bolted gland into the side of the tray.
 const y=-.22*H
 k.coat(steel,.76,.4).lathe(gland,y,[[.033,-.05],[.033,.007],[.029,.01],[.0175,.01],[.0175,.019],[.0145,.022],[0,.022]],20)
 k.coat('#23282c',.1,.7).hose([[gland,y,.016],[gland,y,.034],[gland+.013,y,.045],[gland+.036,y,.0435],[-W/2+.004,y,.037]],.0092)
 return {station:bay.station,gate:bay.gate,needle,tag:hung,lamp,lit:-1,drop:0,number:''}
}

// Two angles that really move. Read from the export, not from a manual.
function caution(k,ink,f,{yaw,rise}){
 k.at(f).coat(well,.2,.8).slab(0,0,-.03,.01,.27,.1)
 k.coat(oxide,.02,.47).slab(0,0,.01,.0138,.3,.126,{round:.009,edge:.001})
 for(const a of [-1,1])for(const b of [-1,1])k.screw(a*.139,b*.052,.0138,.0052)
 ink.quad(f,-.094,.008,.0143,.088,.088,marks.warn,ivory)
 ink.text(f,'TRAIN '+Math.abs(yaw)+'°',.042,.033,.0143,.026)
 ink.text(f,'ELEV '+rise+'°',.042,-.003,.0143,.026)
 ink.text(f,'ISOLATE AT D2',.042,-.038,.0143,.0155)
}
// Wording follows the D2 task card for both rail families.
function inspection(k,ink,f){
 k.at(f).coat(foil,.55,.5).slab(0,0,-.022,.0035,.25,.088,{round:.004,edge:.0005})
 const print={colour:black,max:.225}
 ink.text(f,'CARRIAGE HOME FIRST',0,.024,.004,.0135,print)
 ink.text(f,'RECOIL SHOES',0,-.002,.004,.0155,print)
 ink.text(f,'BEARING RETURN',0,-.026,.004,.0155,print)
}

// Painted limits beside the bearing. Look for a level strip on the fixed
// side, clear of the housing, at the tail of the parked mount.
function bearingOf({sweep,d}){
 const forward=-Math.sign(sweep.yaw)*d
 return t=>V(Math.sin(t*sweep.yaw*rad)*forward,0,Math.cos(t*sweep.yaw*rad)*forward)
}
function findStrip(bay){
 const {x,z,top,seat,rmin,rmax,sweep}=bay
 if(!sweep?.yaw||bay.fixed.cost>BUDGET)return
 const bearing=bearingOf(bay),down=V(0,-top,0)
 const floor=(dir,r)=>{
   const o=V(x+dir.x*r,seat+top*1.5,z+dir.z*r),s=strike(bay.fixed,o,down,2.4)
   return s&&!s.back&&s.n.y*top>.97&&!strike(bay.moving,o,down,s.t)?s.at.y:null
 }
 const park=bearing(0),runs=[]
 let run=null
 for(let r=rmin-.35;r<rmax;r+=.02){
   const y=floor(park,r)
   if(y!==null&&run&&Math.abs(y-run.y)<.006)run.end=r
   else{
     if(run)runs.push(run)
     run=y===null?null:{from:r,end:r,y}
   }
 }
 if(run)runs.push(run)
 const strip=runs.filter(a=>a.end-a.from>.13&&Math.abs(a.y-seat)<.36).sort((a,b)=>Math.abs(a.y-seat)-Math.abs(b.y-seat))[0]
 if(!strip)return
 const r=strip.from+Math.min(.13,(strip.end-strip.from)/2),trained=floor(bearing(1),r)
 if(trained===null||Math.abs(trained-strip.y)>.012)return
 return {r,y:strip.y,long:Math.min(.11,(strip.end-strip.from)*.7)}
}
function limits(k,ink,bay,{r,y,long}){
 const {x,z,top,sweep}=bay,bearing=bearingOf(bay)
 const frame=t=>{
   const dir=bearing(t),n=V(0,top,0),v=dir.clone().multiplyScalar(-top)
   return {at:V(x+dir.x*r,y,z+dir.z*r),n,v,u:V(0,0,0).crossVectors(v,n)}
 }
 const ends=[frame(0),frame(1)]
 for(const [i,f] of ends.entries()){
   const other=ends[1-i].at.clone().sub(f.at).dot(f.u),line=i?'TRAIN '+Math.abs(sweep.yaw)+'°':'STOW',size=.052
   ink.quad(f,0,0,.0035,.015,long,marks.solid,ivory)
   ink.text(f,line,-Math.sign(other)*(.045+measure(line)*size/200),0,.0035,size)
   // A dowel marks the survey datum under each line.
   k.at(f).coat(steel,.82,.32).lathe(0,-long/2-.018,[[.009,-.01],[.009,.003],[.007,.0045],[0,.0045]],12)
 }
 const steps=8,chord=2*r*Math.sin(Math.abs(sweep.yaw)*rad/steps/2)
 for(let i=0;i<steps;i++)ink.quad(frame((i+.5)/steps),0,long*.32,.0035,chord*1.02,.0065,marks.solid,'#8f999b')
}

// Store the measured axes at full precision. The runtime still builds
// every instrument and drives it from its original service binding.
const pack=f=>[f.at.toArray(),f.n.toArray(),f.u.toArray(),f.v.toArray()]
const unpack=([at,n,u,v])=>({at:V(...at),n:V(...n),u:V(...u),v:V(...v)})
// Each sprayed letter takes the slope of the armour directly under it.
function stencil(bay,f,line,size){
  const letters=[]
  const down=f.n.clone().negate(),o=V(0,0,0)
  let at=-measure(line,'broad')*size/200
  for(const ch of line){
    const w=(strokes[ch]?.[0]??30)*size/100,x=at+w/2
    at+=w+cuts.broad.track*size/100
    if(ch===' ')continue
    o.copy(f.at).addScaledVector(f.u,x).addScaledVector(f.n,.14)
    const s=strike(bay.fixed,o,down,.3)
    if(s&&!s.back&&Math.abs(s.t-.14)<.06&&s.n.dot(f.n)>.82){
      const u=f.u.clone().addScaledVector(s.n,-f.u.dot(s.n)).normalize()
      letters.push({frame:pack({at:s.at,n:s.n,u,v:V(0,0,0).crossVectors(s.n,u)}),ch,x:0})
    }else letters.push({frame:pack(f),ch,x})
  }
  return {letters,size}
}

export function surveyTags(bays){
 return bays.map(bay=>{
   const fit={id:bay.id,stencils:[]}
   chart(bay.fixed,bay.box);chart(bay.moving,bay.box)
   // Full size first. A shallow face takes the next standard size down.
   for(const {lanes,eye} of bay.letters||[])for(const size of [bay.size,.7*bay.size]){
     const f=settle(bay,lanes,measure(bay.code,'broad')*size/100,1.08*size,eye)
     if(!f)continue
     fit.stencils.push(stencil(bay,f,bay.code,size))
     break
   }
   let seat=settle(bay,bay.lanes,bay.shape.span,bay.shape.H,bay.eye)
   if(!seat&&bay.shape!==keelPlate){
     fit.keel=true
     bay.shape=keelPlate
     seat=settle(bay,bay.lanes,bay.shape.span,bay.shape.H,bay.eye)
   }
   if(seat)fit.seat=pack(seat)
   if(bay.sweep){
     const f=settle(bay,bay.lanes,.31,.135,bay.eye)
     if(f)fit.caution=pack(f)
     const g=bay.rail&&settle(bay,bay.lanes,.26,.095,bay.eye)
     if(g)fit.inspection=pack(g)
     fit.strip=findStrip(bay)
   }
   bay.fixed=bay.moving=bay.lanes=bay.letters=null
   return fit
 })
}

const rest=-50*rad,open=172*rad
export function makeYardTags(bays,placements=surveyTags(bays)){
 const group=new T.Group(),boards=[],survey={placed:[],missed:[],letters:0}
 group.name='Yard tags'
 const k=hardware(),ink=printer(),link=linkage(),lamps=lampBank()
 for(const [i,bay] of bays.entries()){
   const fit=placements[i]
   if(fit.id!==bay.id)throw Error('Mismatched service plate '+bay.id)
   if(fit.keel)bay.shape=keelPlate
   for(const {letters,size} of fit.stencils){
     for(const {frame,ch,x} of letters)ink.glyph(unpack(frame),ch,x,0,.0035,size,ivory,'broad')
     survey.letters++
   }
   if(fit.seat)boards.push(board(k,ink,link,lamps,unpack(fit.seat),bay))
   ;(fit.seat?survey.placed:survey.missed).push(bay.id)
   if(fit.caution)caution(k,ink,unpack(fit.caution),bay.sweep)
   if(fit.inspection)inspection(k,ink,unpack(fit.inspection))
   if(fit.strip)limits(k,ink,bay,fit.strip)
 }
 group.userData.survey=survey
 if(!boards.length&&!survey.letters)return {group,update(){},dispose(){}}

 const sheet=lettering(),tags=tagSheet()
 const meshes=[k.mesh(),ink.mesh(sheet),link.mesh(tags,rest),lamps.mesh(sheet)]
 for(const mesh of meshes){
   mesh.raycast=()=>{}
   mesh.castShadow=false
   mesh.receiveShadow=mesh.material.isMeshStandardMaterial===true
   group.add(mesh)
 }
 const calm=typeof matchMedia!=='undefined'&&matchMedia('(prefers-reduced-motion: reduce)').matches
 function update(state,clock,dt,snap){
   const os=state.os,power=!!os?.units,beat=calm||clock%1.1<.62
   for(const b of boards){
     const p=state.pose[b.station]??state.pose[b.gate]??0
     // The needle is a mechanical repeat and keeps its place without power.
     if(b.needle)link.turn(b.needle,rest+p*100*rad)
     // An isolated circuit has no position feedback, as on its D2 gauge.
     const lit=!power?0:isolated(state,b)?4:p===0?1:p===1||beat?2:0
     if(lit!==b.lit){
       b.lit=lit
       for(let i=0;i<3;i++)lamps.set(b.lamp+i,lit===1<<i)
     }
     // Only a numbered SCS ticket releases the clip. The Mission drill does
     // not hang a tag.
     const ticket=os?.service?.tags?.[b.station],goal=ticket?1:0
     if(ticket&&ticket.number!==b.number){b.number=ticket.number;link.number(b.tag,ticket.number)}
     if(snap)b.drop=goal
     else if(b.drop!==goal)b.drop=clamp(b.drop+(goal?dt:-dt)/.85,0,1)
     link.turn(b.tag,b.drop*b.drop*(3-2*b.drop)*open)
   }
 }
 function dispose(){
   for(const mesh of meshes){mesh.geometry.dispose();mesh.material.dispose()}
   sheet?.dispose();tags?.dispose()
 }
 return {group,update,dispose}
}
