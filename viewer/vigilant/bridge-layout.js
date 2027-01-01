import spec from './ship.json' with {type:'json'}

export const thrustUnit=Object.values(spec.groups).find(g=>g.system==='consoles').thrust

// Bridge survey in metres, matching watch_layout.py and flight_station.py.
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

export const bridgeControls=[]
for(const [seat,x,z,yaw,desk,arm,strip,left,right] of desks){
 const a=yaw*Math.PI/180,c=Math.cos(a),s=Math.sin(a)
 // Each point is on the face of the part. Hit dimensions are half extents
 // along right, up and aft in the seat frame, including key travel.
 function add(area,label,kind,u,h,v,w,t,d){
   const point=[x+c*u+s*v,deck+h,z-s*u+c*v]
   bridgeControls.push({id:seat+'.'+area+'.'+label,seat,area,label,kind,point,c,s,w,t,d})
 }
 const edge=-.745+.150 // Console origin after shifting the spar towards the seat.
 strip.split(' ').forEach((label,i)=>{
   add('strip',label,'key',(i-2)*.109*.8,desk+.777,edge+.087,.0436,.006,.073)
 })
 for(const sign of [-1,1]){
   const area=sign<0?'left':'right'
   const [dial,...keys]=(sign<0?left:right).split(' ')
   add(area,dial,'dial',sign*.368*.8,desk+.811,edge+.111,.056,.049,.068)
   if(seat==='captain'&&sign>0){
     add(area,'RELEASE','key',.488*.8,desk+.792,edge+.157,.030,.010,.027)
     add(area,'HOLD','key',.566*.8,desk+.793,edge+.170,.022,.014,.027)
   }else keys.forEach((label,i)=>{
     add(area,label,'key',sign*(.480+.056*i)*.8,desk+.773,edge+.162+.024*i,.022,.007,.038)
   })

   if(seat==='captain'){
     const pod=sign<0?'voice':'tactical'
     const buttons=sign<0?'ALL BRG AUX NET':'LINK ACK LOG MAP'
     buttons.split(' ').forEach((label,i)=>{
       add(pod,label,'key',sign*.284+(i%2 ? .017 : -.017),arm+.757,-.278+(i>>1)*.032,.016,.010,.0155)
     })
     add(pod,pod.toUpperCase(),'dial',sign*.284,arm+.777,-.179,.030,.029,.030)
   }else if(seat!=='pilot'){
     const side=sign<0?'port':'starboard'
     for(const end of [-1,1])add(side,end<0?'FWD':'AFT','rocker',sign*.269,arm+.804,-.218+end*.027,.033,.013,.026)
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
   add('port','THROTTLE','stick',-.269,arm+.899,-.206,.068,.104,.068)
   add('starboard','THUMB','key',.248,arm+.974,-.182,.016,.016,.014)
   add('starboard','TRIM','key',.275,arm+.969,-.191,.009,.009,.006)
   add('starboard','TRIGGER','key',.269,arm+.943,-.2745,.014,.018,.009)
   add('starboard','STICK','stick',.261,arm+.999,-.243,.050,.165,.070)
 }
}

// The GLB packs all desks into one part. Resolve only the first visible
// triangle supplied by the scene picker. A trigger precedes its parent grip.
export function bridgeHit({x,y,z},tags){
 if(tags.system!=='consoles')return
 for(const control of bridgeControls){
   const {point,c,s,w,t,d}=control
   if(Math.abs(y-point[1])>t)continue
   const dx=x-point[0],dz=z-point[2]
   const u=dx*c-dz*s,v=dx*s+dz*c
   if(Math.abs(u)>w||Math.abs(v)>d)continue
   if(control.kind==='dial'&&(u/w)**2+(v/d)**2>1)continue
   return control
 }
}
