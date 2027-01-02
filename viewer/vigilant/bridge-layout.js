import spec from './ship.json' with {type:'json'}

export const thrustUnit=Object.values(spec.groups).find(g=>g.system==='consoles').thrust

// Bridge survey in metres, matching watch_layout.py and helm_fit.py.
// Positions are relative to the seat bearing, along the operator's right
// and aft axes. Navigation faces aft, so its left is ship's starboard.
const deck=-2.86
const desks=[
 // Seat, X, station, yaw, desk lift, arm lift, strip, left wing, right wing.
 ['pilot',2.23,46.98,10,-.032,.040,'VECTOR TRIM AXES DRIFT BRAKE','TRIM HOLD BANK','GAIN YAW RCS'],
 ['navigation',2.46,48.47,180,0,0,'ROUTE MARK PLOT FIX ETA','SCALE PLOT EDIT','TIME FIX LOG'],
 ['captain',0,48.04,0,.280,.325,'ESCORT TRACKS CONN ORDERS NET','RANGE WING LINK','COMMS RELEASE HOLD'],
 ['systems',-3.26,46.75,-16,-.074,-.040,'PLANT HEAT BUS FLOW LOAD','POWER LOAD TEMP','FLOW BUS ACK'],
 ['sensor',-2.23,46.98,-10,-.032,.040,'ARRAY GAIN SCAN LOCK RELAY','SCALE LOCK PLOT','FILTER SCAN LOG'],
 ['operations',3.26,46.75,16,-.074,-.040,'TRACK ARC GUARD CELLS LINK','RANGE PORT STBD','TRACK TEST ACK']
]

// The stick leans about the middle of its boot. The thumb module is a flat
// face tipped 24 degrees up, and the trigger hangs from a transverse pin.
export const stick={u:.269,h:.790,v:-.218,rake:24*Math.PI/180,face:[.1955,.0181],pin:[.1815,-.0262]}
export const throttleTravel=.072
function onThumb(x,y,z){
 const c=Math.cos(stick.rake),s=Math.sin(stick.rake)
 return [stick.u+x,stick.h+stick.face[0]+z*s-y*c,stick.v+stick.face[1]+z*c+y*s]
}

export const bridgeControls=[]
for(const [seat,x,z,yaw,desk,arm,strip,left,right] of desks){
 const a=yaw*Math.PI/180,c=Math.cos(a),s=Math.sin(a)
 // Each point is on the face of the part. Hit dimensions are half extents
 // along right, up and aft in the seat frame, including key travel. They
 // cover the part and its open well, and never the blank desk beyond it.
 // A sweep extends the region forward for a part that changes position.
 function add(area,label,kind,u,h,v,w,t,d,sweep=0){
   const point=[x+c*u+s*v,deck+h,z-s*u+c*v]
   bridgeControls.push({id:seat+'.'+area+'.'+label,seat,area,label,kind,point,c,s,w,t,d,local:[u,h,v],sweep})
 }
 const edge=-.595 // Console datum after shifting the spar towards the seat.
 const skin=desk+.760,pod=arm+.750,gate=arm+.760
 strip.split(' ').forEach((label,i)=>{
   add('strip',label,'key',(i-2)*.078,skin-.0005,edge+.096,.039,.006,.050)
 })
 for(const sign of [-1,1]){
   const area=sign<0?'left':'right'
   const [dial,...keys]=(sign<0?left:right).split(' ')
   add(area,dial,'dial',sign*.2944,skin+.0172,edge+.111,.040,.030,.040)
   if(seat==='captain'&&sign>0){
     // Stay inside the cheeks. A touch on the guard must not release.
     add(area,'RELEASE','key',.3904,skin+.0078,edge+.157,.0225,.015,.0165)
     add(area,'HOLD','key',.4528,skin+.0050,edge+.178,.018,.010,.015)
   }else keys.forEach((label,i)=>{
     add(area,label,'key',sign*(.384+.0448*i),skin+.0036,edge+.162+.016*i,.018,.009,.015)
   })

   if(seat==='captain'){
     const unit=sign<0?'voice':'tactical'
     const buttons=sign<0?'ALL BRG AUX NET':'LINK ACK LOG MAP'
     buttons.split(' ').forEach((label,i)=>{
       add(unit,label,'key',sign*.284+(i%2 ? .017 : -.017),pod+.0036,-.278+(i>>1)*.032,.0145,.009,.0125)
     })
     add(unit,unit.toUpperCase(),'dial',sign*.284,pod+.0172,-.179,.034,.030,.034)
   }else if(seat!=='pilot'){
     // Two halves of one rocker, with a neutral ridge over the pin.
     const side=sign<0?'port':'starboard'
     for(const end of [-1,1])add(side,end<0?'FWD':'AFT','rocker',sign*.269,pod+.0033,-.218+end*.0165,.0155,.009,.015)
   }
 }
 if(seat==='captain'){
   // The GLB exports the top centres, footprints and travel with the armrest.
   for(const {label,point,width,depth} of thrustUnit.keys){
     bridgeControls.push({id:'captain.thrust.'+label,seat,area:'thrust',label,kind:'key',
       point,c,s,w:width/2,t:thrustUnit.travel+.003,d:depth/2})
   }
 }
 if(seat==='pilot'){
   // The lever is surveyed at Coast. Its region follows all five detents and
   // starts 27 mm above the gate, so the scale itself is not a control.
   add('port','THROTTLE','stick',-.269,gate+.085,-.182,.056,.058,.021,throttleTravel)
   add('starboard','THUMB','key',...onThumb(-.0088,-.0040,.0156),.009,.010,.0095)
   // Keep the forward edge of the raked cap on TRIM through its 2 mm stroke.
   add('starboard','TRIM','key',...onThumb(.0120,.0050,.0100),.0086,.010,.008,.002)
   add('starboard','TRIGGER','key',stick.u,stick.h+.1690,stick.v-.0360,.0072,.019,.009)
   add('starboard','STICK','stick',stick.u,stick.h+.2195,stick.v-.0090,.030,.192,.047)
 }
}

// Bind the picker to this console's own motion without changing the ship tags.
// The standalone GLB has no motion and is picked directly in exported space.
const gripFrames=new WeakMap(),surveys=new WeakMap()
export function bindGripFrame(tags,read){gripFrames.set(tags,read)}
// The fitted ship also knows which solid holds every vertex of the assembly.
// owner(position,index) gives the control whose moving part has that vertex,
// null on a fixed casting, false on passive trim or an annunciator, and
// undefined for a buffer it never surveyed. locate(x,y,z) finds the moving
// triangle under a bare contact point, as [position,a,b,c].
export function bindOwners(tags,owner,locate){surveys.set(tags,{owner,locate})}

const trimC=Math.cos(stick.rake),trimS=Math.sin(stick.rake)
const trim=bridgeControls.find(k=>k.id==='pilot.starboard.TRIM')
const grip=bridgeControls.find(k=>k.id==='pilot.starboard.STICK')
// 2 on the raked TRIM cap, 1 on its fixed sleeve or in the recess, else 0.
function trimZone(x,y,z){
 const {point,c,s,t}=trim,h=y-point[1]
 if(Math.abs(h)>t)return 0
 const dx=x-point[0],dz=z-point[2]
 const u=dx*c-dz*s,v=dx*s+dz*c
 const up=h*trimC-v*trimS,depth=-h*trimS-v*trimC
 const r2=u*u+up*up
 if(depth<-.001||depth>.0105||r2>.009**2)return 0
 return r2<=.00545**2&&depth<=.0087?2:1
}
// Surveyed regions in exported space. Each takes in a part and its open
// well, so on their own they cannot tell a cap from the casting around it.
function region(x,y,z,accept){
 for(const control of bridgeControls){
   if(accept&&!accept(control))continue
   if(control===trim){
     // The fixed sleeve and recess must swallow hits before the stick does.
     const zone=trimZone(x,y,z)
     if(zone>1)return control
     if(zone)return
     continue
   }
   const {point,c,s,w,t,d,sweep=0}=control
   if(Math.abs(y-point[1])>t)continue
   const dx=x-point[0],dz=z-point[2]
   const u=dx*c-dz*s,v=dx*s+dz*c
   if(Math.abs(u)>w||v>d||v<-d-sweep)continue
   if(control.kind==='dial'&&(u/w)**2+(v/d)**2>1)continue
   return control
 }
}
// A touch strip is a capacitive pad with no travel, so its fixed face is the
// contact. No other control answers from a casting.
const pad=control=>control.area==='strip'
// Two places on a moving solid stay neutral. A rocker has a ridge over its
// pin, 1.5 mm to either side. The sleeve round TRIM leans with the grip and
// must still swallow a near miss before the stick takes it.
function neutral(control,x,z,rx,ry,rz){
 if(control.kind==='rocker'){
   const {point,c,s,d}=control,aft=(x-point[0])*s+(z-point[2])*c
   return (control.label==='FWD'?aft:-aft)>d
 }
 return control===grip&&trimZone(rx,ry,rz)>0
}

// The GLB packs all desks into one part. Resolve only the first visible
// triangle supplied by the scene picker. Pass its intersection as well as
// the point. On the fitted ship the solid that owns all three corners of
// that triangle gives the order, wherever it has travelled. A key answers on
// its cap, skirt and lamp, a dial on its grip, a lever on its arms. Well
// walls, index rings, guards, lenses and every other fixed face are silent,
// however close they are to a control. A trigger precedes its parent grip.
export function bridgeHit({x,y,z},tags,hit){
 if(tags.system!=='consoles')return
 const rest=gripFrames.get(tags)?.(x,y,z)
 const rx=rest?rest[0]:x,ry=rest?rest[1]:y,rz=rest?rest[2]:z
 const survey=surveys.get(tags)
 if(survey){
   let a=null,b=null,c=null
   const face=hit?.face
   if(face){
     const position=hit.object.geometry.attributes.position
     a=survey.owner(position,face.a)
     b=survey.owner(position,face.b)
     c=survey.owner(position,face.c)
   }else{
     // A caller that kept only the point. Look its triangle up in the live
     // pose, so the answer never reverts to the wider exported regions.
     const at=survey.locate(x,y,z)
     if(at){
       a=survey.owner(at[0],at[1])
       b=survey.owner(at[0],at[2])
       c=survey.owner(at[0],at[3])
     }
   }
   if(a!==undefined){
     if(a===false||b===false||c===false)return
     if(!a&&!b&&!c)return region(x,y,z,pad)
     // The two halves of a rocker are one rigid bar and share triangles at
     // the pin. Any other triangle that straddles two owners, such as the
     // clamped foot of the boot, is fixed.
     const whole=a===b&&b===c
     if(!whole&&![a,b,c].every(k=>k&&k.kind==='rocker'&&k.seat===a.seat&&k.area===a.area))return
     for(const control of whole?[a]:[a,b,c])if(!neutral(control,x,z,rx,ry,rz))return control
     return
   }
 }
 // Unbound: the standalone GLB, or geometry this console never surveyed.
 return region(rx,ry,rz)
}
