// Fixed joinery of the Bridge (01-C09) and the Relief bridge (01-P07): wall
// plinths, deckhead coves, intercostals, cable ladders and drops, the
// station footwells, the command dais edging and the pedestal covers.
// Dimensions follow new_bridge, flight_station and battle. X is to
// starboard, heights are metres above D1 and Z is the station. Everything
// is passive, batched by finish and hung on the existing deck groups.
import * as T from 'three'

const rad=Math.PI/180
// Six finishes. machinery.js and eva-visual.js survey every deck mesh whose
// finish is seam, steel, ochre, ink, panel or an indicator colour, so bright
// trim is alloy and the feeder lead is tape. Each copies the paint of the
// native finish named here. PAINT is interior.py, for a group without one.
const LIKE={alloy:'steel',tape:'ochre'}
const PAINT={rib:0x293d51,frame:0x4c6373,tile:0x374957,rubber:0x1b2934,alloy:0x93abba,tape:0xd3892b}
// Lining face of the Bridge sides and after bulkhead, and of the Relief
// bridge port side and after bulkhead (0.095 m linings on the room lines).
const SIDE=3.8525,AFTER=49.6525,RELIEF_PORT=-15.4925,RELIEF_AFT=52.2125

const P3=(axis,u,v,a)=>axis==='z'?[u,v,a]:axis==='x'?[a,v,u]:[u,a,v]
const curve=(ctrl,n)=>new T.CatmullRomCurve3(ctrl.map(q=>new T.Vector3(q[0],q[1],q[2])),false,'centripetal')
  .getPoints(n).map(v=>[v.x,v.y,v.z])

// One bin per finish. Parts are drawn in a local frame (right, up, aft) and
// set down on the deck at a yaw, as the seats are. The vertex colour is the
// baked openness the finish pass expects: 1 in the clear, lower in a recess.
function kit(deck){
 const bins={}
 let ox=0,oy=deck,oz=0,c=1,s=0
 const bin=m=>bins[m]||(bins[m]={p:[],n:[],c:[]})
 function at(x=0,h=0,z=0,yaw=0){ox=x;oy=deck+h;oz=z;c=Math.cos(yaw*rad);s=Math.sin(yaw*rad)}
 // Winding follows the stated normals, so no caller has to count corners.
 function tri(m,a,b,d,na,nb,nd,g){
   const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2]
   const fx=uy*vz-uz*vy,fy=uz*vx-ux*vz,fz=ux*vy-uy*vx
   if(fx*fx+fy*fy+fz*fz<1e-18)return
   if(fx*(na[0]+nb[0]+nd[0])+fy*(na[1]+nb[1]+nd[1])+fz*(na[2]+nb[2]+nd[2])<0){
     const q=b;b=d;d=q
     const w=nb;nb=nd;nd=w
   }
   const B=bin(m)
   for(const q of [a,b,d])B.p.push(ox+q[0]*c+q[2]*s,oy+q[1],oz-q[0]*s+q[2]*c)
   for(const q of [na,nb,nd])B.n.push(q[0]*c+q[2]*s,q[1],-q[0]*s+q[2]*c)
   for(let i=0;i<9;i++)B.c.push(g)
 }
 function quad(m,a,b,e,d,n,g){
   tri(m,a,b,e,n,n,n,g)
   tri(m,a,e,d,n,n,n,g)
 }
 // Extrude a flat outline along one axis. The outline is (x,y) along z,
 // (z,y) along x and (x,z) along y. Caps: 1 at a0, 2 at a1, convex only.
 function prism(m,poly,axis,a0,a1,g,caps=3,gc=g){
   const n=poly.length
   let area=0
   for(let i=0;i<n;i++){
     const p=poly[i],q=poly[(i+1)%n]
     area+=p[0]*q[1]-q[0]*p[1]
   }
   const w=area<0?-1:1
   for(let i=0;i<n;i++){
     const p=poly[i],q=poly[(i+1)%n],du=q[0]-p[0],dv=q[1]-p[1],l=Math.hypot(du,dv)
     if(l<1e-9)continue
     quad(m,P3(axis,p[0],p[1],a0),P3(axis,q[0],q[1],a0),P3(axis,q[0],q[1],a1),P3(axis,p[0],p[1],a1),
       P3(axis,w*dv/l,-w*du/l,0),g)
   }
   const up=a1>a0?1:-1
   for(const [bit,a,sign] of [[1,a0,-up],[2,a1,up]]){
     if(!(caps&bit))continue
     const nm=P3(axis,0,0,sign)
     for(let i=1;i+1<n;i++){
       tri(m,P3(axis,poly[0][0],poly[0][1],a),P3(axis,poly[i][0],poly[i][1],a),P3(axis,poly[i+1][0],poly[i+1][1],a),nm,nm,nm,gc)
     }
   }
 }
 function box(m,x0,x1,y0,y1,z0,z1,g,caps=3){
   prism(m,[[x0,y0],[x1,y0],[x1,y1],[x0,y1]],'z',z0,z1,g,caps)
 }
 // Turned part from the centre of one end, len along the axis.
 function cyl(m,x,y,z,r,len,axis,n,g,caps=3){
   const poly=[],u0=axis==='x'?z:x,v0=axis==='y'?z:y,a0=axis==='x'?x:axis==='y'?y:z
   for(let i=0;i<n;i++){
     const a=2*Math.PI*i/n
     poly.push([u0+r*Math.cos(a),v0+r*Math.sin(a)])
   }
   prism(m,poly,axis,a0,a0+len,g,caps)
 }
 // Plan of a rounded rectangle, anticlockwise from the starboard side.
 function rrect(cx,cz,hx,hz,r,seg=4){
   const out=[]
   r=Math.min(r,hx,hz)
   for(let k=0;k<4;k++){
     const sx=k===0||k===3?1:-1,sz=k<2?1:-1
     for(let j=0;j<=seg;j++){
       const a=(k*90+j*90/seg)*rad
       out.push([cx+sx*(hx-r)+r*Math.cos(a),cz+sz*(hz-r)+r*Math.sin(a)])
     }
   }
   return out
 }
 function slab(m,cx,cz,hx,hz,r,y0,y1,g,gs=g,seg=4){
   prism(m,rrect(cx,cz,hx,hz,r,seg),'y',y0,y1,gs,2,g)
 }
 // Band of width t outside a rounded rectangle, with its top and both walls.
 function hoop(m,cx,cz,hx,hz,r,t,y0,y1,g,seg=4){
   const I=rrect(cx,cz,hx,hz,r,seg),O=rrect(cx,cz,hx+t,hz+t,r+t,seg),n=I.length
   for(let i=0;i<n;i++){
     const j=(i+1)%n,a=I[i],b=I[j],e=O[j],d=O[i]
     let nx=d[0]+e[0]-a[0]-b[0],nz=d[1]+e[1]-a[1]-b[1]
     const l=Math.hypot(nx,nz)||1
     nx/=l;nz/=l
     quad(m,[d[0],y0,d[1]],[e[0],y0,e[1]],[e[0],y1,e[1]],[d[0],y1,d[1]],[nx,0,nz],g)
     quad(m,[a[0],y1,a[1]],[b[0],y1,b[1]],[e[0],y1,e[1]],[d[0],y1,d[1]],[0,1,0],g)
     quad(m,[a[0],y0,a[1]],[b[0],y0,b[1]],[b[0],y1,b[1]],[a[0],y1,a[1]],[-nx,0,-nz],g*.8)
   }
 }
 // Round lead through a list of points, carried without twist.
 function tube(m,pts,r,g,sides=6){
   const rings=[]
   let u=null
   for(let i=0;i<pts.length;i++){
     const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)]
     let tx=b[0]-a[0],ty=b[1]-a[1],tz=b[2]-a[2]
     const l=Math.hypot(tx,ty,tz)||1
     tx/=l;ty/=l;tz/=l
     if(!u)u=Math.abs(ty)<.9?[0,1,0]:[1,0,0]
     let k=u[0]*tx+u[1]*ty+u[2]*tz
     let wx=u[0]-k*tx,wy=u[1]-k*ty,wz=u[2]-k*tz
     if(Math.hypot(wx,wy,wz)<1e-6){
       const f=Math.abs(ty)<.9?[0,1,0]:[1,0,0]
       k=f[0]*tx+f[1]*ty+f[2]*tz
       wx=f[0]-k*tx;wy=f[1]-k*ty;wz=f[2]-k*tz
     }
     const q=Math.hypot(wx,wy,wz)||1
     wx/=q;wy/=q;wz/=q
     u=[wx,wy,wz]
     const vx=ty*wz-tz*wy,vy=tz*wx-tx*wz,vz=tx*wy-ty*wx,ring=[]
     for(let j=0;j<sides;j++){
       const an=2*Math.PI*j/sides,ca=Math.cos(an),sa=Math.sin(an)
       const nx=ca*wx+sa*vx,ny=ca*wy+sa*vy,nz=ca*wz+sa*vz
       ring.push([[pts[i][0]+r*nx,pts[i][1]+r*ny,pts[i][2]+r*nz],[nx,ny,nz]])
     }
     rings.push(ring)
   }
   for(let i=0;i+1<rings.length;i++)for(let j=0;j<sides;j++){
     const k=(j+1)%sides,a=rings[i][j],b=rings[i+1][j],e=rings[i+1][k],d=rings[i][k]
     tri(m,a[0],b[0],e[0],a[1],b[1],e[1],g)
     tri(m,a[0],e[0],d[0],a[1],e[1],d[1],g)
   }
 }
 return {bins,at,tri,quad,prism,box,cyl,slab,hoop,tube}
}

// Crown between the lining tops and the deckhead: a folded lip, a sloped
// fascia and a slot diffuser with blades at 45 mm. to() maps the distance
// off the lining to the transverse coordinate of the run.
function cove(K,to,axis,a0,a1,y,top,L,D,lite){
 const P=q=>[to(q[0]),q[1]]
 const lo=Math.min(a0,a1),hi=Math.max(a0,a1)
 K.prism('rib',[[-.02,y],[L-.013,y],[L,y+.013],[L,y+.028],[-.02,y+.028]].map(P),axis,lo,hi,.84)
 K.prism('frame',[[-.02,y+.028],[L,y+.028],[D,top-.018],[D,top],[-.02,top]].map(P),axis,lo,hi,.9)
 K.prism('alloy',[[L,y+.016],[L+.0015,y+.016],[L+.0015,y+.024],[L,y+.024]].map(P),axis,lo+.02,hi-.02,1)
 const ex=D-L,ey=top-.018-(y+.028),len=Math.hypot(ex,ey),ux=ex/len,uy=ey/len,nx=uy,ny=-ux
 const on=(t,out)=>[L+ux*t*len+nx*out,y+.028+uy*t*len+ny*out]
 K.prism('rubber',[on(.30,0),on(.62,0),on(.62,.0012),on(.30,.0012)].map(P),axis,lo+.03,hi-.03,.26)
 if(lite)return
 const blade=[on(.31,0),on(.61,0),on(.61,.0045),on(.31,.0045)].map(P)
 for(let a=lo+.055;a<hi-.05;a+=.045)K.prism('frame',blade,axis,a,a+.007,.95)
}

// Intercostal between two trunks, with lightening slots and end fasteners.
function beam(K,x0,x1,z,top,bot){
 K.prism('rib',[[z-.035,top],[z-.035,bot+.016],[z-.023,bot],[z+.023,bot],[z+.035,bot+.016],[z+.035,top]],'x',x0,x1,.82)
 const n=Math.max(1,Math.round((x1-x0)/.26))
 for(let i=0;i<n;i++){
   const x=x0+(i+.5)*(x1-x0)/n
   K.box('rubber',x-.055,x+.055,bot-.0008,bot,z-.008,z+.008,.28)
 }
 for(const x of [x0+.024,x1-.024])for(const e of [-1,1])K.cyl('alloy',x,bot,z+e*.013,.0045,-.002,'y',6,1)
}

// Cable ladder on drop rods: two rails, rungs at 300 mm and five leads
// strapped at every other rung. The coloured lead follows the ship's side.
function ladder(K,xc,z0,z1,y,top,feeder,lite){
 for(const e of [-1,1])K.box('frame',xc+e*.102-.003,xc+e*.102+.003,y,y+.034,z0,z1,.85)
 const rungs=Math.floor((z1-z0-.06)/.30)
 for(let i=0;i<=rungs;i++){
   const z=z0+.03+i*.30
   K.box('frame',xc-.099,xc+.099,y+.006,y+.014,z-.009,z+.009,.75)
   if(i%3===1)for(const e of [-1,1])K.box('alloy',xc+e*.102-.003,xc+e*.102+.003,y+.034,top,z-.003,z+.003,.8)
   if(i%2===0)K.box('rubber',xc-.086,xc+.086,y+.014,y+.038,z+.018,z+.026,.5)
 }
 const leads=[[-.070,.010,'rubber'],[-.036,.008,'tile'],[0,.011,feeder],[.034,.008,'rubber'],[.068,.009,'tile']]
 leads.forEach(([off,r,m],j)=>{
   const pts=[]
   for(let i=0;i<=2*rungs;i++){
     const z=z0+.03+i*.15
     pts.push([xc+off+.004*Math.sin(i*1.7+j*2.1),y+.014+r-(i%2?.003:0),z])
   }
   K.tube(m,pts,r,.9,lite?5:6)
 })
}

// D1 Bridge shell, on the deck group.
function shell(K,lite){
 K.at()
 for(const d of [-1,1]){
   const X=i=>d*(SIDE-i)
   // Plinth below the feed trunks, inside the 250 mm lining band that is
   // already closed to walking. The port run breaks at the shutter.
   for(const [z0,z1] of d<0?[[44.26,44.52],[46.18,49.58]]:[[44.26,49.58]]){
     // Port shutter frame slides 9 mm behind the lining at this height.
     const backing=X(d<0?-.002:-.02)
     K.box('rubber',backing,X(.04),0,.012,z0,z1,.4)
     K.prism('rib',[[backing,.012],[X(.05),.012],[X(.05),.094],[X(.034),.112],[backing,.112]],'z',z0,z1,.86)
     K.box('alloy',X(.05),X(.0522),.024,.038,z0+.01,z1-.01,1)
     const n=Math.max(1,Math.round((z1-z0)/.44)),pitch=(z1-z0)/n
     for(let k=0;k<n;k++){
       const zc=z0+(k+.5)*pitch
       if(pitch<.3)continue
       K.box('rubber',X(.05),X(.0512),.052,.088,zc-.09,zc+.09,.3)
       if(!lite)for(let j=0;j<5;j++){
         const y=.0565+j*.0068
         K.box('frame',X(.05),X(.0532),y,y+.0034,zc-.085,zc+.085,.92)
       }
       for(const e of [-1,1])K.cyl('alloy',X(.05),.070,zc+e*.112,.004,-d*.0022,'x',6,1)
     }
   }
   cove(K,X,'z',43.70,49.65,2.272,2.38,.10,.27,lite)
   // A knee carries each hollow rib into the crown.
   for(const z of [46.35,48.485,49.435]){
     K.prism('rib',[[X(-.01),2.222],[X(.152),2.222],[X(.262),2.38],[X(-.01),2.38]],'z',z-.03,z+.03,.8)
     for(const e of [-1,1])for(const [i,y] of [[.105,2.262],[.16,2.30]])K.cyl('alloy',X(i),y,z+e*.03,.005,e*.002,'z',6,1)
   }
   // Bays between the pipe, the lamp trunk and the outer trunk.
   for(const z of [45.207,46.675,48.143]){
     beam(K,...[d*1.742,d*2.470].sort((a,b)=>a-b),z,2.38,2.296)
     beam(K,...[d*2.722,d*3.180].sort((a,b)=>a-b),z,2.38,2.296)
   }
   ladder(K,d*2.951,44.32,49.44,2.246,2.38,d<0?'frame':'tape',lite)
   // Repeater feeds leave the ladder between lamp strips, pass below the
   // outer trunk and the pipe and land on the repeater head rail.
   for(const z of d<0?[46.89,48.144]:[45.636,46.89,48.144]){
     const run=curve([[3.019,2.266,z],[3.10,2.236,z],[3.20,2.212,z],[3.38,2.208,z],[3.52,2.214,z],[3.655,2.230,z],[3.716,2.214,z],[3.735,2.190,z]]
       .map(q=>[d*q[0],q[1],q[2]]),lite?12:20)
     K.tube('rubber',run,.009,.85,lite?5:6)
     K.cyl('alloy',d*3.735,2.194,z,.0125,-.014,'y',8,.95)
     K.box('rubber',d*3.019-.012,d*3.019+.012,2.262,2.276,z-.012,z+.012,.5)
   }
   // After bulkhead, outboard of the door pockets: a recessed toe space
   // under the lockers and the same crown above the cable trunk.
   const [x0,x1]=[d*1.40,d*3.53].sort((a,b)=>a-b)
   K.box('rubber',x0,x1,0,.012,49.60,49.66,.35)
   K.box('rib',x0,x1,.012,.122,49.585,49.66,.6)
   K.box('alloy',x0+.01,x1-.01,.030,.044,49.5828,49.585,1)
   for(let k=0;k<4;k++){
     const xc=x0+(k+.5)*(x1-x0)/4
     K.box('rubber',xc-.09,xc+.09,.058,.094,49.584,49.585,.25)
     if(!lite)for(let j=0;j<5;j++){
       const y=.0625+j*.0068
       K.box('frame',xc-.085,xc+.085,y,y+.0034,49.582,49.585,.85)
     }
   }
   cove(K,j=>AFTER-j,'x',d*1.40,d*3.60,2.272,2.38,.10,.27,lite)
 }
}

// Seat, X, station, yaw and dais lift, as in watch_layout.
const STATIONS=[['pilot',2.23,46.98,10,0],['navigation',2.46,48.47,180,0],['captain',0,48.04,0,.28],
 ['systems',-3.26,46.75,-16,0],['sensor',-2.23,46.98,-10,0],['operations',3.26,46.75,16,0]]

// Footwell liner under a wing station, inside the seat and desk footprint:
// gasket, plate, inlaid edge, heel ribs and a bolted ring round the bearing.
// Heel ribs rise 9.2 mm above the sole, bearing fasteners 10.1 mm.
function footwell(K,cx,cz,hx,hz,seat,heel,half){
 K.slab('rubber',cx,cz,hx+.008,hz+.008,.068,0,.0025,.4,.4)
 K.slab('tile',cx,cz,hx,hz,.06,.0025,.0065,.92,.6)
 K.hoop('alloy',cx,cz,hx-.028,hz-.028,.034,.005,.0065,.0078,1,3)
 for(let j=0;j<heel[1];j++){
   const z=heel[0]+j*.02
   K.box('rubber',cx-half,cx+half,.0065,.0092,z,z+.010,.8)
 }
 K.hoop('alloy',cx,seat,.216,.216,.216,.011,.0065,.0085,1,6)
 for(let j=0;j<8;j++){
   const a=(j+.5)*Math.PI/4
   K.cyl('alloy',cx+.2215*Math.sin(a),.0085,seat+.2215*Math.cos(a),.0042,.0016,'y',6,.9)
 }
 const n=Math.round(2*hz/.16)
 for(const e of [-1,1])for(let j=0;j<=n;j++)K.cyl('alloy',cx+e*(hx-.012),.0065,cz-hz+.04+j*(2*hz-.08)/n,.0038,.0016,'y',6,1)
}

// Consoles group: five footwells, the dais edging and six pedestal covers.
function platforms(K){
 for(const [seat,x,z,yaw,lift] of STATIONS){
   K.at(x,lift,z,yaw)
   if(seat!=='captain'){
     footwell(K,0,-.285,.40,.645,0,[-.565,10],.27)
     K.box('rubber',-.04,.04,.0065,.0072,.304,.318,.25)
   }
   // Service cover on the after face of the stem, between the two leads.
   // The face leans 9 degrees and the stem is drawn down with its desk.
   const drop={0:0,10:-.032,16:-.074,180:0}[Math.abs(yaw)]
   const lower=y=>y+drop*Math.max(0,Math.min(1,(y-.107)/.22))
   const face=y=>-.657+(y-.264)*.1559
   const y0=.288,y1=.424
   // Packed stem faces curve back up to 9.5 mm at the outer edge.
   K.prism('tile',[[face(y0)-.012,lower(y0)],[face(y1)-.012,lower(y1)],[face(y1)+.005,lower(y1)],[face(y0)+.005,lower(y0)]],'x',-.036,.036,.9)
   for(const e of [-1,1])for(const y of [y0+.012,y1-.012])K.cyl('alloy',e*.027,lower(y),face(y)+.005,.0036,.0022,'z',6,1)
   for(let j=0;j<3;j++){
     const y=.335+j*.014
     K.box('rubber',-.02,.02,lower(y),lower(y)+.006,face(y)+.005,face(y)+.007,.25)
   }
 }
 // Command dais, two tiers about (0, 47.82). Bright edging at the sole, on
 // the lower riser below the step light, at its nosing and at the top
 // nosing. The amber line at 121 to 125 mm stays uncovered.
 K.at(0,0,47.82,0)
 K.hoop('alloy',0,0,.758,.728,.178,.008,0,.003,1,5)
 K.hoop('alloy',0,0,.7425,.713,.171,.0025,.066,.078,1,5)
 K.hoop('alloy',0,0,.751,.721,.173,.002,.1275,.1385,1,5)
 K.hoop('alloy',0,0,.5877,.6192,.140,.003,.2585,.2745,1,5)
}

// 01-P07. The inboard side with the shutter is left as built.
function reliefRoom(K,lite){
 K.at()
 for(const x of [-14.795,-13.635]){
   footwell(K,x,50.735,.42,.52,50.97,[50.468,7],.15)
   // Scuff panel on the knee wall between the pedals, under the louvres.
   // The floor feed still enters through it at 189 mm.
   K.prism('tile',[[x-.15,.03],[x+.15,.03],[x+.15,.29],[x+.138,.302],[x-.138,.302],[x-.15,.29]],'z',50.2,50.206,.85,2)
   K.box('alloy',x-.142,x+.142,.042,.072,50.206,50.2075,1,2)
   for(const e of [-1,1])for(const y of [.095,.275])K.cyl('alloy',x+e*.135,y,50.206,.004,.002,'z',6,1)
   for(const y of [.125,.235])K.box('frame',x-.11,x+.11,y,y+.008,50.206,50.209,.9,2)
 }
 // Keep the grille blades clear of the two packed cross-frames. The
 // short after run fits beneath the steel conduit and the return pipe.
 for(const [a,b] of [[49.99,50.33],[50.58,51.54],[51.66,52.21]])
   cove(K,i=>RELIEF_PORT+i,'z',a,b,2.205,2.35,.09,.22,lite)
 cove(K,j=>RELIEF_AFT-j,'x',-15.27,-12.98,2.205,2.294,.065,.14,lite)
 // Toe space under the after louvres and handholds.
 K.box('rubber',-15.30,-12.98,0,.012,52.195,52.22,.35)
 K.box('rib',-15.30,-12.98,.012,.10,52.185,52.22,.6)
 K.box('alloy',-15.29,-12.99,.030,.044,52.1828,52.185,1)
}

// Copy the plain paint of the group itself, so new work takes the same
// finish, wear and ply as the lining beside it.
function paints(roots){
 const cache=new Map()
 const plain=m=>m&&m.isMeshStandardMaterial&&/^Deck *\|/.test(m.name)&&!m.map&&!m.normalMap&&!m.emissiveMap&&
   !m.alphaMap&&!m.transparent&&!(m.emissive&&m.emissive.getHex())
 function source(key){
   for(const root of roots){
     let found=null
     if(root)root.traverse(o=>{
       if(found||!o.isMesh||o.userData.passive||o.userData.seatTrim)return
       const m=o.material
       if(plain(m)&&m.name.replace(/^Deck *\| */,'').split('.')[0]===key)found=m
     })
     if(found)return found
   }
   return null
 }
 return key=>{
   if(!cache.has(key)){
     const from=source(LIKE[key]||key)
     const m=from?from.clone():new T.MeshStandardMaterial({color:PAINT[key],roughness:.5,metalness:key==='alloy'?.78:0})
     m.vertexColors=true
     m.name='Deck | '+key
     cache.set(key,m)
   }
   return cache.get(key)
 }
}

function mount(root,K,label,stock,flags){
 if(root.matrixAutoUpdate)root.updateMatrix()
 const inverse=root.matrix.clone().invert(),sample=root.isMesh?root:root.children.find(o=>o.isMesh)
 for(const key of Object.keys(K.bins)){
   const b=K.bins[key]
   if(!b.p.length)continue
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.Float32BufferAttribute(b.p,3))
   g.setAttribute('normal',new T.Float32BufferAttribute(b.n,3))
   g.setAttribute('color',new T.Float32BufferAttribute(b.c,3))
   g.applyMatrix4(inverse)
   g.computeBoundingBox()
   g.computeBoundingSphere()
   const mesh=new T.Mesh(g,stock(key))
   mesh.name=label+' / '+key
   Object.assign(mesh.userData,flags,{architecture:label})
   if(sample)mesh.layers.mask=sample.layers.mask
   mesh.matrixAutoUpdate=false
   mesh.updateMatrix()
   root.add(mesh)
 }
}

// Call once after the hull has loaded and before fitMaterials. The parts
// stop a pointer ray and never command anything. On the consoles group they
// also carry the seat trim flag, which keeps them out of the motion survey.
export function fitBridgeArchitecture(hull,spec){
 if(!hull||!spec?.groups)return
 const find=system=>hull.children.find(o=>{
   const t=spec.groups[o.name]
   return t&&t.system===system&&!t.screen&&!t.gate&&!t.plug&&!t.cartridge
 })
 const lining=find('deck'),desks=hull.children.find(o=>spec.groups[o.name]?.system==='consoles'),battle=find('relief')
 const deck=spec.deck??-2.86
 const lite=typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches
 const stock=paints([lining,desks,battle])
 for(const [root,label,build,flags] of [
   [lining,'Bridge architecture',shell,{passive:true}],
   [desks,'Bridge platforms',platforms,{passive:true,seatTrim:true}],
   [battle,'Relief bridge architecture',reliefRoom,{passive:true}]]){
   if(!root||root.children.some(o=>o.userData.architecture===label))continue
   const K=kit(deck)
   build(K,lite)
   mount(root,K,label,stock,flags)
 }
}
