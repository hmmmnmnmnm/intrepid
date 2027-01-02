import {BufferGeometry,Color,DataTexture,DataUtils,EquirectangularReflectionMapping,
 Float32BufferAttribute,HalfFloatType,LinearFilter,Mesh,MeshPhysicalMaterial,RGBAFormat,
 SRGBColorSpace} from 'three'

// The original START / STOP stays behind the tread shoes. This independent
// stop-only switch is reached from the clear strip above FIELD, to port of the
// after ladder, even while a loaded climber occupies the centre of the well.
export const stopPoint=[-.666,1.88,71.785]

// Drawn in tool coordinates as the operator sees it: x right, y up, z out of the
// panel. The face of the released cap is z = 0 and the mounting flange is z = -87.
// The tool drawing uses a 70-unit radius. A 30 mm finished radius leaves
// space for the operator's glove without turning the whole glove envelope
// into a trigger. The axial stroke and distance to the bulkhead are in mm.
const FIT=30/70
const CAP=70,SKIRT=15,STROKE=3,DEG=Math.PI/180

// Only the red cap trips the drive. The window runs from its face to the back
// of its skirt, released or latched. The guard ring starts 1.7 mm further out,
// clear of the red skirt throughout its stroke.
export function stopHit(x,h,z){
 const [u,v,t]=stopPoint,depth=(z-t)*1000
 return Math.hypot(x-u,h-v)*1000<=CAP*FIT+.12&&depth>=-.5&&depth<=SKIRT*FIT+STROKE+.2
}

// Follow a drawn outline. A third number rounds that corner to a radius, or
// cuts a flat chamfer when negative. Each run keeps exact normals, pointing to
// the left of travel, so an arc blends into its flats and a chamfer stays crisp.
function trace(points,step=12){
 const runs=[]
 let from=points[0]
 const line=(a,b)=>{
   const x=b[0]-a[0],y=b[1]-a[1],l=Math.hypot(x,y)
   if(l>1e-6)runs.push([[a[0],a[1],-y/l,x/l],[b[0],b[1],-y/l,x/l]])
 }
 for(let i=1;i<points.length;i++){
   const p=points[i],r=p[2]||0,next=points[i+1]
   if(!r||!next){line(from,p);from=p;continue}
   const a=Math.atan2(p[1]-points[i-1][1],p[0]-points[i-1][0])
   const b=Math.atan2(next[1]-p[1],next[0]-p[0])
   const turn=Math.atan2(Math.sin(b-a),Math.cos(b-a)),side=Math.sign(turn)
   const cut=r<0?-r:r*Math.tan(Math.abs(turn)/2)
   const start=[p[0]-cut*Math.cos(a),p[1]-cut*Math.sin(a)]
   const end=[p[0]+cut*Math.cos(b),p[1]+cut*Math.sin(b)]
   line(from,start)
   if(r<0)line(start,end)
   else{
     const k=Math.ceil(Math.abs(turn)/DEG/step),run=[]
     for(let j=0;j<=k;j++){
       const t=a+turn*j/k,x=-Math.sin(t),y=Math.cos(t)
       run.push([start[0]+side*r*(-Math.sin(a)-x),start[1]+side*r*(Math.cos(a)-y),x,y])
     }
     runs.push(run)
   }
   from=end
 }
 return runs
}

// Stations round a part, counterclockwise: centre x, centre y, outward x,
// outward y. A profile is swept through them, so a circle, a rounded plate and
// a kidney slot all come off the same tool.
const ring=(n,x=0,y=0)=>Array.from({length:n+1},(_,i)=>
 [x,y,Math.cos(i*2*Math.PI/n),Math.sin(i*2*Math.PI/n)])
function box(a,b,m=6,k=4){
 const out=[],corners=[[a,b],[-a,b],[-a,-b],[a,-b]]
 for(let q=0;q<4;q++){
   const [x,y]=corners[q],[u,v]=corners[(q+1)%4]
   for(let i=0;i<=m;i++)out.push([x,y,Math.cos((q+i/m)*90*DEG),Math.sin((q+i/m)*90*DEG)])
   for(let i=1;i<k;i++)out.push([x+(u-x)*i/k,y+(v-y)*i/k,Math.cos((q+1)*90*DEG),Math.sin((q+1)*90*DEG)])
 }
 out.push(out[0])
 return out
}
function slot(radius,mid,half,n=8,m=8){
 const out=[],put=(a,b)=>out.push([radius*Math.cos(a*DEG),radius*Math.sin(a*DEG),Math.cos(b*DEG),Math.sin(b*DEG)])
 for(let i=0;i<=n;i++){const a=mid-half+2*half*i/n;put(a,a)}
 for(let i=1;i<=m;i++)put(mid+half,mid+half+180*i/m)
 for(let i=1;i<=n;i++){const a=mid+half-2*half*i/n;put(a,a+180)}
 for(let i=1;i<=m;i++)put(mid-half,mid-half+180+180*i/m)
 return out
}

// Single-stroke capitals on a grid six units high, the way a pantograph cuts
// them. Width first, then the strokes, with the same corner radii as above.
const GLYPHS={
 A:[4,[[0,0],[2,6],[4,0]],[[.7,2.1],[3.3,2.1]]],
 C:[4,[[4,4],[4,6,2],[0,6,2],[0,0,2],[4,0,2],[4,2]]],
 D:[4,[[0,0],[0,6],[4,6,2.4],[4,0,2.4],[0,0]]],
 E:[4,[[4,6],[0,6],[0,0],[4,0]],[[0,3.1],[3.3,3.1]]],
 F:[4,[[4,6],[0,6],[0,0]],[[0,3.1],[3.2,3.1]]],
 G:[4,[[4,4],[4,6,2],[0,6,2],[0,0,2],[4,0,2],[4,2.8],[2.4,2.8]]],
 H:[4,[[0,0],[0,6]],[[4,0],[4,6]],[[0,3.1],[4,3.1]]],
 I:[0,[[0,0],[0,6]]],
 M:[4.8,[[0,0],[0,6],[2.4,2],[4.8,6],[4.8,0]]],
 N:[4,[[0,0],[0,6],[4,0],[4,6]]],
 O:[4,[[2,6],[0,6,2],[0,0,2],[4,0,2],[4,6,2],[2,6]]],
 P:[4,[[0,0],[0,6],[4,6,1.6],[4,2.7,1.6],[0,2.7]]],
 R:[4,[[0,0],[0,6],[4,6,1.6],[4,2.7,1.6],[0,2.7]],[[2,2.7],[4,0]]],
 S:[4,[[4,4.6],[4,6,1.4],[0,6,1.4],[0,3.1,1.4],[4,3.1,1.4],[4,0,1.4],[0,0,1.4],[0,1.4]]],
 T:[4,[[0,6],[4,6]],[[2,6],[2,0]]],
 U:[4,[[0,6],[0,0,2],[4,0,2],[4,6]]],
 V:[4,[[0,6],[2,0],[4,6]]],
 Y:[4,[[0,6],[2,3],[4,6]],[[2,3],[2,0]]]
}

// Colour, roughness, metalness, strength of the turned grain and any light of
// its own. One cell each on the finish strips, in this order. A lens takes two
// neighbouring cells, bright centre and dimmer edge.
const STOCK=Object.fromEntries([
 ['cap',0xbf1a10,.36,.35,.5,[30,2,1]],
 ['lip',0xee8878,.4,.3,0],
 ['cut',0x200302,.8,0,0],
 ['ink',0xf0eee6,.6,0,0,[62,61,58]],
 ['ring',0xd0d5d8,.2,1,.3],
 ['steel',0x9aa2a7,.34,1,.15],
 ['shell',0x1d2429,.42,.6,.5],
 ['pit',0x040506,.9,0,0],
 ['plate',0x2c3942,.56,.4,0],
 ['rubber',0x0b0c0d,.88,0,0],
 ['run',0x17120b,.16,0,0],
 ['runEdge',0x17120b,.16,0,0],
 ['safe',0x0b1513,.16,0,0],
 ['safeEdge',0x0b1513,.16,0,0],
 ['mark',0x4f5a61,.6,0,0]
].map(([name,hex,rough,metal,grain,glow=[0,0,0]],cell)=>
 [name,{cell,rgb:new Color(hex).toArray(),rough,metal,grain,glow}]))
const CELLS=Object.keys(STOCK).length

// One buffer for the whole switch. Every part is turned, milled or engraved
// into it, so the fitting costs the same single draw as the pad it replaces.
function bench(){
 const pos=[],nor=[],tan=[],col=[],uv=[],idx=[]
 let frame=[[0,0,0],[1,0,0],[0,1,0],[0,0,1]],stock
 const count=()=>uv.length/2
 const use=name=>{stock=STOCK[name]}
 const move=(...axes)=>{frame=axes}
 function put(x,y,z,nx,ny,nz,tx,ty,tz,shade=1,cell=stock.cell){
   const [o,X,Y,Z]=frame,l=Math.hypot(nx,ny,nz)
   for(let i=0;i<3;i++){
     pos.push((o[i]+X[i]*x+Y[i]*y+Z[i]*z)*FIT/1000)
     nor.push((X[i]*nx+Y[i]*ny+Z[i]*nz)/l)
     tan.push(X[i]*tx+Y[i]*ty+Z[i]*tz)
     col.push(stock.rgb[i]*shade)
   }
   tan.push(1);uv.push((cell+.5)/CELLS,.5)
   return count()-1
 }
 // Join the last two rows of w points.
 function sew(w){
   const a=count()-2*w
   for(let i=a;i<a+w-1;i++)idx.push(i,i+1,i+w+1,i,i+w+1,i+w)
 }
 // wave returns a change of radius and its slope round the part, for flutes
 // and hexagons. shade is baked occlusion. cell slides along the strip.
 function turn(profile,stations,{shade,wave,cell,flat}={}){
   for(const run of trace(profile)){
     const w=run.length,rise=run[w-1][1]-run[0][1]
     const row=([x,y,c,s],a=c,b=s)=>{
       const bend=run.map(([r,z])=>wave?wave(Math.atan2(s,c)/DEG,z,r):[0,0])
       const fall=wave&&w===2&&rise?(bend[1][0]-bend[0][0])/rise:0
       run.forEach(([r,z,n,m],i)=>{
         const q=r+bend[i][0],k=q?n*bend[i][1]/q:0
         put(x+q*c,y+q*s,z,n*a+k*b,n*b-k*a,m-n*fall,m*a,m*b,-n,shade?.(r,z,s),cell?.(r))
       })
     }
     for(let j=flat?1:0;j<stations.length;j++){
       const p=stations[j-1],q=stations[j]
       if(!flat){row(q);if(j)sew(w);continue}
       const l=Math.hypot(p[2]+q[2],p[3]+q[3]),a=(p[2]+q[2])/l,b=(p[3]+q[3])/l
       row(p,a,b);row(q,a,b);sew(w)
     }
   }
 }
 // A flat face from a round bore out to any outline, with enough points for
 // the shadow of the bezel to fall across it.
 function apron(stations,edge,bore,z,shade){
   const levels=[0,.2,.45,.7,1]
   stations.forEach(([x,y,c,s],j)=>{
     const u=x+edge*c,v=y+edge*s,l=Math.hypot(u,v)
     for(const t of levels){
       const r=bore+t*(l-bore)
       put(u*r/l,v*r/l,z,0,0,1,1,0,0,shade(r))
     }
     if(j)sew(levels.length)
   })
 }
 // Engrave a word. A layer is [finish, lift, shift up the panel, spread]. The
 // light is overhead, so the shaded wall of the cut shows above the paint.
 function write(text,unit,weight,at,z,layers,sides=8){
   const wide=c=>c===' '?.4:GLYPHS[c][0]
   const total=[...text].reduce((n,c)=>n+wide(c)+2,-2)
   for(const [name,lift,up,spread] of layers){
     use(name)
     const half=weight*unit/2+spread
     let pen=-total/2
     for(const c of text){
       const w=wide(c),[x,y,a]=at((pen+w/2)*unit),u=Math.cos(a),v=Math.sin(a)
       pen+=w+2
       if(c===' ')continue
       const mark=(p,q)=>put(x+p*u-q*v,y+p*v+q*u+up,z+lift,0,0,1,1,0,0)
       for(const stroke of GLYPHS[c].slice(1)){
         const path=stroke.map(([p,q,r=0])=>[(p-w/2)*unit,(q-3)*unit,r*unit])
         for(const run of trace(path,180/sides))run.forEach(([p,q,n,m],i)=>{
           const e=mark(p-n*half,q-m*half)
           mark(p+n*half,q+m*half)
           if(i)idx.push(e-2,e,e+1,e-2,e+1,e-1)
         })
         // Round ends and joints, as the cutter leaves them.
         for(const [p,q,r] of path)if(!r){
           const hub=mark(p,q)
           for(let i=0;i<sides;i++){
             mark(p+half*Math.cos(i*2*Math.PI/sides),q+half*Math.sin(i*2*Math.PI/sides))
             idx.push(hub,hub+1+i,hub+1+(i+1)%sides)
           }
         }
       }
     }
   }
 }
 // A socket screw: turned head, hexagonal mouth, then the walls and floor of
 // the socket.
 function screw(x,y,z,r,high,deep){
   const top=z+high,key=r*.56
   const mouth=(a,_,q)=>[q===key?key*(Math.cos(30*DEG)/Math.cos(((a+360)%60-30)*DEG)-1):0,0]
   turn([[key,top],[r,top,-r*.16],[r,z]],ring(24,x,y),{wave:mouth})
   turn([[0,top-deep],[key,top-deep],[key,top]],ring(6,x,y),{flat:true,shade:(_,h)=>h<top?.18:.5})
 }
 // A ribbed hose. at(d) gives its centre and heading in the level plane.
 function hose(length,at,radius,n=14){
   const w=Math.round(length/.75)+1
   for(let j=0;j<=n;j++){
     const c=Math.cos(j*2*Math.PI/n),s=Math.sin(j*2*Math.PI/n)
     for(let i=0;i<w;i++){
       const d=length*i/(w-1),[x,z,a]=at(d),[r,k]=radius(d),u=Math.cos(a),v=Math.sin(a)
       put(x+r*c*v,r*s,z+r*c*u,c*v-k*u,s,c*u+k*v,u,0,-v)
     }
     if(j)sew(w)
   }
 }
 function build(){
   const geometry=new BufferGeometry()
   geometry.setIndex(idx)
   for(const [name,list,size] of [['position',pos,3],['normal',nor,3],['tangent',tan,4],['color',col,3],['uv',uv,2]])
     geometry.setAttribute(name,new Float32BufferAttribute(list,size))
   return geometry
 }
 return {use,move,turn,apron,write,screw,hose,count,build}
}

// A private light tent. Turned metal with nothing to reflect is only grey
// paint, and the deck lamps were not hung for this face. One overhead strip,
// two side strips and a dim room draw every chamfer.
function tent(){
 const w=256,h=128,data=new Uint16Array(w*h*4)
 // Azimuth toward the operator's right, elevation, half sizes, level, colour.
 const lamps=[
   [-8,57,62,9,8.5,[1,.96,.9]],
   [68,10,6,38,3,[.78,.9,1]],
   [-76,6,5,34,2,[.8,.91,1]],
   [0,-52,70,12,.7,[.7,.82,1]]
 ]
 const soft=(d,half)=>{const t=Math.min(1,Math.max(0,(half-Math.abs(d))/5+.5));return t*t*(3-2*t)}
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
   const el=((j+.5)/h-.5)*180,az=(630-360*(i+.5)/w)%360-180
   const front=Math.max(0,Math.cos(az*DEG)*Math.cos(el*DEG))**2
   const room=.05+.11*(el+90)/180+.16*front,rgb=[room*.92,room,room*1.08]
   for(const [a,e,p,q,level,tone] of lamps){
     const k=level*soft((az-a+540)%360-180,p)*soft(el-e,q)
     if(k)for(let c=0;c<3;c++)rgb[c]+=k*tone[c]
   }
   const at=4*(j*w+i)
   for(let c=0;c<3;c++)data[at+c]=DataUtils.toHalfFloat(rgb[c])
   data[at+3]=15360
 }
 const map=new DataTexture(data,w,h,RGBAFormat,HalfFloatType)
 map.mapping=EquirectangularReflectionMapping
 map.magFilter=map.minFilter=LinearFilter
 map.needsUpdate=true
 return map
}

// One property of every finish, a texel each. Parts sample the centre of a
// cell, so filtering only ever blends the two halves of a lens.
function strip(fill,colours){
 const data=new Uint8Array(CELLS*4)
 Object.values(STOCK).forEach((s,i)=>data.set(fill(s),4*i))
 const map=new DataTexture(data,CELLS,1)
 map.magFilter=map.minFilter=LinearFilter
 if(colours)map.colorSpace=SRGBColorSpace
 map.needsUpdate=true
 return map
}

// Lettering round the bezel, always reading left to right. way is 1 over the
// top and -1 along the bottom, where the letters stand toward the centre.
const LAND=88.1
const arc=(mid,way)=>s=>{
 const a=mid*DEG-way*s/LAND
 return [LAND*Math.cos(a),LAND*Math.sin(a),a-way*Math.PI/2]
}

function assemble(){
 const b=bench(),round=ring(96)

 // The moving head comes first, so the stroke is one range of the buffer:
 // dished palm face, turned groove, rolled shoulder, fluted skirt and stem.
 b.use('cap')
 b.turn([[0,-1],[46,-1,3],[49,0,3],[55.4,0],[56,-.6],[56.6,0],[CAP,0,6],[CAP,-7]],round,
   {shade:r=>Math.abs(r-56)<.3?.4:1})
 b.turn([[CAP,-6.8],[CAP,-7.8],[CAP,-12.7],[CAP,-13.7]],ring(288),{wave:(a,z)=>{
   const deep=z<-7.3&&z>-13.2?.7:0,t=72*a*DEG
   return [-deep*(.5-.5*Math.cos(t)),-36*deep*Math.sin(t)]
 }})
 b.turn([[CAP,-13.5],[CAP,-SKIRT,1.2],[31,-SKIRT]],round,{shade:(_,z)=>z>-14?.85:.14})
 b.use('steel')
 b.turn([[31,-SKIRT],[31,-46]],ring(48),{shade:()=>.1})
 b.write('STOP',3.1,1.06,s=>[s,0,0],-1,[['lip',.08,-.28,.05],['cut',.16,.28,.05],['ink',.24,0,0]],18)
 const moving=b.count()

 // The cap shades the lower half of whatever lies behind it.
 const lee=(r,s)=>1-.45*Math.max(0,-s)*Math.min(1,Math.max(0,(100-r)/26))
 b.use('shell')
 b.turn([[29,-41],[75,-41]],round,{shade:()=>.08})
 b.use('ring')
 b.turn([[74,-41],[74,-20.5,2.7],[80,-20.5,2.7],[80,-27.5]],round,
   {shade:(r,z,s)=>z<-40?.06:z<-26?.3:lee(r,s)})
 // Bezel, its rear shell behind a turned joint, then the waist and foot.
 b.use('shell')
 b.turn([[79.5,-27.5],[80.6,-27.5],[80.6,-25,-.5],[97,-25,-1.6],[97,-29.5],[96.2,-30.1],[96.2,-30.9],
   [97,-31.5],[97,-37,-1.2],[79,-44,3],[76,-52,6],[76,-70,4],[88,-70,-1],[88,-75.2]],round,
   {shade:(r,z,s)=>z<-45?.22:z<-38?.4:r<81&&z<-26?.05:r<96.5&&z<-29?.35:lee(r,s)})
 for(let i=0;i<6;i++){
   const x=LAND*Math.cos(i*60*DEG),y=LAND*Math.sin(i*60*DEG)
   b.use('pit');b.turn([[3.1,-24.9],[3.75,-24.9]],ring(24,x,y))
   b.use('steel');b.screw(x,y,-25,3.2,1.2,.9)
 }
 const cut=[['pit',.08,.16,.1],['ink',.16,0,0]]
 b.write('EMERGENCY STOP',.9,.82,arc(90,1),-25,cut)
 b.write('MAIN DRIVE',.767,.84,arc(220,-1),-25,cut)
 b.write('PUSH TO STOP',.767,.84,arc(320,-1),-25,cut)

 // One status light in two milled windows. Word, side and colour all agree.
 for(const [name,word,mid] of [['run','RUN',262.4],['safe','SAFE',277.6]]){
   const path=slot(LAND,mid,3.75),{cell}=STOCK[name]
   b.use('ring');b.turn([[3.9,-25],[3.9,-24.1,-.25],[5,-24.1,-.35],[5,-25.1]],path)
   b.use(name);b.turn([[0,-24.42],[2.4,-24.42,4],[3.95,-24.72]],path,{cell:r=>cell+Math.min(1,r/3.9)})
   b.write(word,.64,.9,arc(mid,-1),-24.42,[['mark',.08,0,0]])
 }

 // Base plate on its gasket, held by four washered cap screws.
 const plan=box(102,87)
 b.use('plate')
 b.apron(plan,14.6,86,-75,r=>{const t=Math.min(1,Math.max(0,(r-88)/44));return .24+.76*t*t*(3-2*t)})
 b.turn([[14.6,-75],[16,-76.4],[16,-85],[14.5,-85]],plan)
 b.use('rubber');b.turn([[15,-84.9],[15,-87]],plan)
 for(const x of [-105,105])for(const y of [-90,90]){
   b.use('pit');b.turn([[6.4,-74.9],[7.5,-74.9]],ring(24,x,y))
   b.use('steel');b.turn([[4.6,-73.8],[6.6,-73.8,-.3],[6.6,-75]],ring(24,x,y))
   b.screw(x,y,-73.8,5,3.6,2.6)
 }

 // Folded back box between the mounting flange and the original bulkhead.
 // Two return lips trap a recessed seam around the cable termination.
 // The tile rolls away above +26 mm. Step the return down behind
 // the flange and seat its seal on the flat at +24 mm.
 const rear=78.5/FIT
 const foot=box(102,63).map(([x,y,c,s])=>[x,y-21,c,s])
 b.use('rubber');b.apron(plan,15,0,-87,()=>.35)
 b.use('plate')
 b.turn([[13,-86.8],[14,-90,-1],[14,-94],[11,-95],[11,-rear+8],[14,-rear+7],[14,-rear+3,-1],[12,-rear+2]],foot,
   {shade:(_,z)=>z<-rear+10?.46:z<-95?.72:.92})
 b.use('rubber');b.turn([[13,-rear+2.3],[13,-rear]],foot)
 // The lead leaves the waist outboard, away from the ladder: boss, union nut,
 // grooved coupling, ribbed hose and a gland at the bulkhead.
 b.move([74,0,-56],[0,1,0],[0,0,1],[1,0,0])
 b.use('shell');b.turn([[8,9],[11.6,9,-.8],[11.6,0]],ring(32))
 b.use('steel');b.turn([[5,16],[10.6,16],[11.4,15.2],[11.4,9.8],[10.6,9]],ring(6),{flat:true})
 b.use('ring');b.turn([[5.8,25],[9.6,25,-.9],[9.6,21.8],[8.9,21.2],[8.9,20.4],[9.6,19.8],[9.6,16]],ring(32))
 b.move([0,0,0],[1,0,0],[0,1,0],[0,0,1])
 b.use('rubber')
 b.hose(53.1,d=>{
   if(d<13)return [98+d,-56,0]
   const a=Math.min(Math.PI/2,(d-13)/16)
   return [111+16*Math.sin(a),-72+16*Math.cos(a)-Math.max(0,d-13-8*Math.PI),a]
 },d=>[6+.45*Math.cos(d*2*Math.PI/3),-.3*Math.PI*Math.sin(d*2*Math.PI/3)])
 b.use('steel');b.turn([[5.5,-82.6],[8.6,-82.6,-.8],[8.6,-87]],ring(28,127,0))
 // Bulkhead penetration remains behind the narrower back box.
 b.use('rubber');b.turn([[6.4,-86],[6.4,-rear+10]],ring(28,127,0))
 b.use('steel');b.turn([[6.2,-rear+11],[9,-rear+11,-1],[9,-rear+4],[12,-rear+4,-1],[12,-rear]],ring(24,127,0))
 return {geometry:b.build(),moving}
}

export function driveStop(root,floor){
 const [x,h,z]=stopPoint,{geometry,moving}=assemble()
 const finish=strip(s=>[0,255*s.rough,255*s.metal,255])
 const glow=strip(s=>[...s.glow,255],true)
 const pad=new Mesh(geometry,new MeshPhysicalMaterial({
   vertexColors:true,roughness:1,metalness:1,roughnessMap:finish,metalnessMap:finish,
   anisotropy:1,anisotropyMap:strip(s=>[255,128,Math.max(2,255*s.grain),255]),
   emissive:0xffffff,emissiveIntensity:1.8,emissiveMap:glow,envMap:tent()
 }))
 pad.rotation.y=Math.PI
 pad.position.set(x,floor+h,z)
 pad.name='Port emergency stop'
 root.add(pad)
 const at=geometry.attributes.position,rest=Float32Array.from({length:moving},(_,i)=>at.getZ(i))
 const lamp=(name,on,rgb)=>{
   const i=4*STOCK[name].cell,data=glow.image.data
   for(let c=0;c<3;c++){data[i+c]=on?rgb[c]:0;data[i+4+c]=on?.7*rgb[c]:0}
 }
 let previous
 return (visible,run)=>{
   pad.visible=visible
   if(!visible||previous===run)return
   previous=run
   // Out while the drive runs, latched 3 mm in once it has stopped. With no
   // reading the cap stays out and both windows stay dark. Every stroke works
   // from the original position, so repeated cycles cannot drift.
   const known=run!==undefined&&run!==null,safe=known&&!run
   for(let i=0;i<moving;i++)at.setZ(i,rest[i]-(safe?STROKE/1000:0))
   at.needsUpdate=true
   lamp('run',known&&!safe,[255,164,46])
   lamp('safe',safe,[70,240,200])
   glow.needsUpdate=true
 }
}
