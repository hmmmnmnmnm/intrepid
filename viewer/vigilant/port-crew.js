// People and moving plant on the apron. Everything here shares one skinned
// buffer and one draw. A machine is a rigid bone, a person is fifteen.
import * as T from 'three'
import {houseShift} from './port-blocks.js'
import {fabricate,lamp,sites} from './apron.js'

// Joints of a 1.76 m adult, boots on and arms down, facing +z. A hard hat
// brings the overall height to 1.81 m. Left is +x. Stature varies about the
// hips for those who stand free.
const HIPS=0,CHEST=1,HEAD=2,ARM_L=3,FORE_L=4,HAND_L=5,ARM_R=6,FORE_R=7,HAND_R=8,LEG_L=9,SHIN_L=10,FOOT_L=11,LEG_R=12,SHIN_R=13,FOOT_R=14
const skeleton=[[-1,0,.94,0],[HIPS,0,.16,0],[CHEST,0,.41,.005],
 [CHEST,.19,.32,0],[ARM_L,.012,-.29,0],[FORE_L,0,-.255,0],[CHEST,-.19,.32,0],[ARM_R,-.012,-.29,0],[FORE_R,0,-.255,0],
 [HIPS,.095,-.04,0],[LEG_L,0,-.425,0],[SHIN_L,0,-.39,0],[HIPS,-.095,-.04,0],[LEG_R,0,-.425,0],[SHIN_R,0,-.39,0]]

// Cloth and limbs as a stack of soft-cornered sections, lowest first. Each
// section can share its weight between two joints so sleeves fold at an elbow.
function loft(kit,sections,seg=12,cap=false){
 const rows=sections.map(([y,x,z,a,b])=>Array.from({length:seg},(_,j)=>{
   const t=2*Math.PI*j/seg,c=Math.cos(t),s=Math.sin(t)
   return [x+a*Math.sign(c)*Math.abs(c)**.84,y,z+b*Math.sign(s)*Math.abs(s)**.84]
 }))
 const sub=(p,q)=>[p[0]-q[0],p[1]-q[1],p[2]-q[2]],base=kit.count
 rows.forEach((row,i)=>{
   const [,,,,,a=0,b=a,w=0]=sections[i]
   kit.bone(kit.figure+a,kit.figure+b,w)
   row.forEach((p,j)=>{
     const [ax,ay,az]=sub(rows[Math.min(rows.length-1,i+1)][j],rows[Math.max(0,i-1)][j])
     const [bx,by,bz]=sub(row[(j+1)%seg],row[(j+seg-1)%seg])
     const n=[ay*bz-az*by,az*bx-ax*bz,ax*by-ay*bx],l=Math.hypot(...n)||1
     kit.vertex(...p,n[0]/l,n[1]/l,n[2]/l)
   })
   if(i)for(let j=0;j<seg;j++){const k=base+(i-1)*seg,e=(j+1)%seg;kit.quad(k+j,k+seg+j,k+seg+e,k+e)}
 })
 if(cap){
   const last=base+(rows.length-1)*seg,[y,x,z]=sections.at(-1),c=kit.vertex(x,y+.004,z,0,1,0)
   for(let j=0;j<seg;j++)kit.index.push(last+(j+1)%seg,last+j,c)
 }
}
const at=(kit,joint)=>kit.bone(kit.figure+joint)

// Work gloves: a cuff over the sleeve end, a palm with the fingers a little
// curled and a thumb lying forward. A closed fist holds a wand.
function glove(kit,s,fore,hand,fist){
 const y=.202*s,t=y-.004*s
 at(kit,hand).finish([0x6d5a3c,.86,0,.6])
 loft(kit,[[.846,y,.001,.0335,.038,hand],[.866,y,0,.0375,.041,hand],[.898,y,0,.0405,.0435,hand,fore,.6],[.903,y,0,.036,.039,fore]],10)
 if(fist){
   loft(kit,[[.746,y,.02,.004,.012,hand],[.754,y,.02,.0195,.036,hand],[.79,y,.016,.022,.041,hand],[.83,y,.008,.021,.041,hand],[.86,y,.002,.019,.037,hand]],10)
   at(kit,hand).box(y-.006*s,.802,.052,.024,.034,.026,.009)
   return
 }
 loft(kit,[[.69,y,.034,.004,.014,hand],[.7,y,.032,.0095,.03,hand],[.73,y,.026,.0115,.036,hand],[.765,y,.017,.0125,.039,hand],[.8,y,.009,.0145,.042,hand],
   [.835,y,.004,.0165,.041,hand],[.86,y,.001,.018,.037,hand]],10)
 loft(kit,[[.77,t,.062,.003,.004,hand],[.78,t,.06,.0095,.0105,hand],[.815,t,.052,.011,.012,hand],[.85,t,.036,.0125,.0145,hand]],8)
}

// A coverall under a hi-vis vest, built over a body of adult proportions.
// Every closed end is a real surface: hems turn under and caps are drawn.
function dress(kit,{suit,vest,shell,skin=0x8c6650,hair=0x241d19,print,bare,wands}){
 const cloth=[suit,.94,0,.55],hi=[vest,.8,0,.45],flesh=[skin,.6,0,0],locks=[hair,.9,0,0]
 for(const [s,leg,shin,foot] of [[1,LEG_L,SHIN_L,FOOT_L],[-1,LEG_R,SHIN_R,FOOT_R]]){
   const x=.095*s
   // Trousers break over the boot. The calf sits behind the line of the shin.
   kit.finish(cloth)
   loft(kit,[[.185,x,-.014,.06,.066,shin],[.215,x,-.016,.066,.072,shin],[.25,x,-.016,.06,.068,shin],[.31,x,-.017,.061,.072,shin],[.37,x,-.01,.058,.066,shin],
     [.43,x,-.003,.0585,.064,shin,leg,.2],[.475,x,.003,.062,.067,shin,leg,.5],[.52,x,.004,.0645,.07,shin,leg,.8],[.6,x,.002,.072,.08,leg],[.7,x,0,.082,.092,leg],
     [.79,x,-.004,.09,.102,leg],[.865,x*.97,-.007,.093,.111,leg,HIPS,.5],[.93,x*.85,-.007,.09,.112,HIPS],[.96,x*.72,-.006,.086,.112,HIPS]])
   // Bellows pocket and flap on the outside of the thigh.
   at(kit,leg).box(x+.083*s,.69,-.004,.016,.15,.105,.006).box(x+.089*s,.748,-.004,.008,.034,.111,.003)
   // Strapped knee pad. It stays with the shin when the knee goes down.
   kit.finish('basalt')
   loft(kit,[[.402,x,.024,.044,.044,shin],[.42,x,.03,.054,.05,shin],[.475,x,.037,.058,.052,shin],[.53,x,.03,.054,.05,shin],[.548,x,.024,.044,.044,shin]],10)
   // Welted boot: sole, toe cap and a shaft that shares the ankle.
   kit.finish('rubber')
   loft(kit,[[.003,x,.046,.045,.136,foot],[.012,x,.046,.05,.142,foot],[.035,x,.046,.05,.142,foot]],14)
   kit.finish([0x2a2521,.78,0,.9])
   loft(kit,[[.031,x,.044,.047,.136,foot],[.06,x,.04,.047,.13,foot],[.082,x,.022,.046,.106,foot],[.105,x,-.004,.047,.074,foot],[.135,x,-.016,.049,.06,foot,shin,.5],
     [.17,x,-.018,.051,.057,shin],[.215,x,-.016,.052,.057,shin]],14)
 }
 kit.finish(cloth)
 loft(kit,[[.83,0,-.006,.16,.116,HIPS],[.88,0,-.006,.172,.126,HIPS],[.94,0,-.004,.17,.124,HIPS],[1,0,-.002,.162,.119,HIPS,CHEST,.4],[1.06,0,0,.158,.117,CHEST]],16)
 // The vest stands off the coverall: narrow waist, full chest, sloped shoulders.
 kit.finish(hi)
 loft(kit,[[.966,0,-.003,.168,.125,HIPS,CHEST,.3],[.968,0,-.003,.178,.134,HIPS,CHEST,.3],[1,0,-.002,.176,.133,HIPS,CHEST,.45],[1.06,0,0,.17,.128,CHEST],[1.13,0,.002,.172,.13,CHEST],
   [1.2,0,.004,.18,.136,CHEST],[1.29,0,.006,.192,.142,CHEST],[1.36,0,.004,.197,.138,CHEST],[1.405,0,0,.192,.126,CHEST],[1.44,0,-.002,.164,.108,CHEST],
   [1.468,0,-.002,.118,.088,CHEST],[1.49,0,0,.078,.074,CHEST]],16,true)
 // Patch pockets with flaps, and a zip that follows the chest.
 at(kit,CHEST)
 for(const s of [1,-1])kit.push(.092*s,1.168,.1265,.325*s).box(0,0,0,.086,.098,.009,.003).box(0,.04,.003,.09,.026,.009,.003).pop()
 kit.finish('basalt').box(0,1.065,.1315,.011,.13,.006,.002).push(0,1.215,.1405,0,.1).box(0,0,0,.011,.17,.006,.002).pop()
 // Two reflective bands. They answer the floodlights and stay dark at rest.
 kit.lamp(0xb9c0b4,lamp.steady,.22)
 loft(kit,[[1.075,0,.001,.1745,.132,CHEST],[1.118,0,.002,.1755,.133,CHEST]],16)
 loft(kit,[[1.243,0,.005,.1895,.1425,CHEST],[1.287,0,.006,.1955,.1455,CHEST]],16)
 // Belt with a buckle, a pouch and a holster. Its edges turn in to the cloth.
 kit.finish('basalt')
 loft(kit,[[.918,0,-.005,.169,.123,HIPS],[.922,0,-.005,.1775,.1315,HIPS],[.96,0,-.005,.1775,.1315,HIPS],[.964,0,-.005,.169,.123,HIPS]],16)
 at(kit,HIPS).box(.176,.895,.018,.046,.125,.1,.014).box(-.18,.91,-.02,.042,.1,.115,.014).finish('zinc').box(0,.941,.1285,.05,.034,.01,.003)
 at(kit,CHEST)
 // Radio at the shoulder strap, filter pack between the shoulder blades.
 kit.finish('basalt').box(.088,1.335,.147,.052,.1,.03,.008).rod(.1,1.385,.15,.1,1.49,.15,.005,6)
 kit.finish([0x4b524f,.66,.05,.6]).box(0,1.29,-.168,.25,.27,.075,.026)
 kit.finish('basalt').box(0,1.155,-.16,.16,.035,.06,.01)
 kit.finish(hi).print(0,1.31,-.2065,.215,.06,print,Math.PI)
 // Stand collar of the coverall, clear of the neck.
 kit.finish(cloth)
 loft(kit,[[1.47,0,-.002,.074,.074,CHEST],[1.5,0,-.004,.068,.071,CHEST],[1.516,0,-.004,.061,.066,CHEST]],12)
 for(const [s,arm,fore,hand] of [[1,ARM_L,FORE_L,HAND_L],[-1,ARM_R,FORE_R,HAND_R]]){
   const x=.19*s,y=.202*s,m=.198*s
   // Forearm, elbow crease and a sleeve head that rounds over the shoulder.
   kit.finish(cloth)
   loft(kit,[[.868,y,0,.031,.034,fore],[.888,y,0,.036,.039,fore],[.94,y,-.001,.04,.043,fore],[1.01,y,-.003,.0445,.048,fore],[1.07,y,-.004,.0465,.05,fore],
     [1.1,y,-.004,.0465,.05,fore,arm,.25],[1.13,y,-.004,.047,.051,fore,arm,.5],[1.16,y,-.003,.048,.052,fore,arm,.75],[1.2,m,-.002,.0515,.0555,arm],[1.25,x,0,.055,.059,arm],
     [1.33,x,0,.0605,.065,arm],[1.385,x+.003*s,0,.064,.068,arm],[1.425,x*.97,0,.061,.067,arm,CHEST,.4],[1.47,x*.8,0,.04,.05,CHEST]],10,true)
   kit.lamp(0xb9c0b4,lamp.steady,.18)
   loft(kit,[[1.207,m,-.002,.0555,.0595,arm],[1.247,x,0,.0585,.0625,arm]],10)
   glove(kit,s,fore,hand,wands)
   if(wands){
     at(kit,hand).finish('basalt').rod(y,.8,0,y,.72,.06,.016,8)
     kit.lamp(0xff7a32,lamp.wand,3).rod(y,.72,.06,y,.5,.225,.019,8).cyl(y,.49,.232,.018,.02,'y',8)
   }
 }
 // Neck and head. Chin, jaw, cheek, brow and crown are separate sections.
 kit.finish(flesh)
 loft(kit,[[1.462,0,-.004,.052,.056,CHEST],[1.5,0,-.002,.05,.054,CHEST,HEAD,.5],[1.538,0,.004,.05,.055,HEAD]],12)
 loft(kit,[[1.526,0,.024,.03,.046,HEAD],[1.545,0,.016,.052,.074,HEAD],[1.575,0,.018,.064,.082,HEAD],[1.61,0,.012,.071,.092,HEAD],[1.65,0,.006,.0745,.097,HEAD],
   [1.69,0,.002,.076,.099,HEAD],[1.725,0,-.002,.073,.096,HEAD],[1.75,0,-.004,.062,.082,HEAD],[1.768,0,-.006,.038,.052,HEAD]],14,true)
 // Hair at the nape, below a cap line or the rim of a shell.
 kit.finish(locks)
 loft(kit,[[1.575,0,-.02,.06,.05,HEAD],[1.6,0,-.028,.0705,.054,HEAD],[1.65,0,-.034,.0775,.064,HEAD],[1.688,0,-.034,.078,.066,HEAD]],14)
 at(kit,HEAD)
 if(bare){
   // The two who work indoors: ears, nose, brow, eyes and a full head of hair.
   loft(kit,[[1.652,0,-.03,.0735,.058,HEAD],[1.655,0,-.03,.0775,.078,HEAD],[1.7,0,-.004,.0795,.098,HEAD],[1.728,0,-.005,.077,.103,HEAD],[1.752,0,-.006,.0685,.092,HEAD],
     [1.772,0,-.008,.05,.066,HEAD],[1.785,0,-.01,.026,.034,HEAD]],14,true)
   at(kit,HEAD).box(.031,1.671,.098,.032,.008,.01,.003).box(-.031,1.671,.098,.032,.008,.01,.003)
   kit.finish(flesh).box(.0765,1.632,-.006,.012,.056,.03,.005).box(-.0765,1.632,-.006,.012,.056,.03,.005).box(0,1.618,.107,.027,.05,.03,.011)
   kit.finish('seal').box(.031,1.654,.097,.02,.009,.008,.003).box(-.031,1.654,.097,.02,.009,.008,.003).box(0,1.574,.0975,.034,.005,.008,.002)
   // Headset: two cups, a band over the crown and a boom to the mouth.
   kit.finish('basalt').cyl(.085,1.638,-.004,.031,.026,'x',12).cyl(-.085,1.638,-.004,.031,.026,'x',12)
   kit.path([[-.09,1.655,-.004],[-.083,1.715,-.005],[-.066,1.762,-.007],[-.036,1.788,-.009],[0,1.796,-.01],[.036,1.788,-.009],[.066,1.762,-.007],[.083,1.715,-.005],[.09,1.655,-.004]],.006,6)
   kit.rod(.085,1.622,.018,.034,1.578,.104,.004,6)
   return
 }
 // Goggles wrap the eyes and a half mask carries two filters. Their straps
 // run round the head. The face shows between them.
 kit.finish('glass')
 loft(kit,[[1.632,0,.03,.066,.074,HEAD],[1.638,0,.03,.076,.083,HEAD],[1.669,0,.03,.076,.083,HEAD],[1.675,0,.03,.066,.074,HEAD]],14)
 kit.finish('basalt')
 loft(kit,[[1.645,0,.006,.0795,.105,HEAD],[1.662,0,.005,.0795,.105,HEAD]],14)
 loft(kit,[[1.582,0,.0168,.0674,.086,HEAD],[1.596,0,.0144,.0702,.09,HEAD]],14)
 at(kit,HEAD).box(0,1.58,.103,.08,.07,.05,.02).cyl(.05,1.562,.113,.026,.03,'z',12).cyl(-.05,1.562,.113,.026,.03,'z',12)
 // Ear defenders clip to a hard hat with a short peak. The rim turns under.
 kit.cyl(.084,1.64,-.004,.034,.03,'x',12).cyl(-.084,1.64,-.004,.034,.03,'x',12).rod(.094,1.655,-.004,.096,1.7,-.004,.006,6).rod(-.094,1.655,-.004,-.096,1.7,-.004,.006,6)
 kit.finish([shell,.36,0,.3])
 loft(kit,[[1.686,0,.002,.0775,.1005,HEAD],[1.688,0,.002,.094,.118,HEAD],[1.7,0,.002,.0965,.121,HEAD],[1.74,0,0,.094,.117,HEAD],[1.775,0,-.002,.082,.102,HEAD],
   [1.797,0,-.003,.058,.074,HEAD],[1.808,0,-.004,.026,.034,HEAD]],14,true)
 loft(kit,[[1.683,0,.034,.004,.006,HEAD],[1.685,0,.034,.088,.124,HEAD],[1.693,0,.034,.088,.124,HEAD]],14,true)
}

const turnTowards=(from,to,most)=>{
 const d=Math.atan2(Math.sin(to-from),Math.cos(to-from))
 return from+Math.max(-most,Math.min(most,d))
}
// A pose writes joint angles in place. Flexion forward is negative x.
const set=(f,i,x=0,y=0,z=0)=>f.joint[i].rotation.set(x,y,z)
const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
// Something done now and then: eased in, held and eased out once a period.
const spell=(time,period,start,length,edge=.8)=>{
 const u=((time-start)%period+period)%period
 return u>=length?0:ease(Math.min(u,length-u)/edge)
}
// Standing easy. Weight settles on one leg and later the other: that hip
// rises, the free knee gives and the shoulders level themselves. Both feet
// stay where they were put, flat on the ground.
function rest(f,time,calm=1){
 const s=Math.sin(time*f.pace+f.seed),side=calm*s/Math.sqrt(s*s+.05),breath=Math.sin(time*1.46+f.seed*2)
 const d=.026*side,roll=.03*side,lean=-d/.815,l=Math.max(0,-side),r=Math.max(0,side)
 f.joint[HIPS].position.set(d*f.tall,(.9373-.004*Math.abs(side))*f.tall,0)
 set(f,HIPS,0,.05*side,roll);set(f,CHEST,.032+.008*breath,-.04*side,-roll-.012*side);set(f,HEAD,.04,0,.012*side)
 set(f,LEG_L,-.03-.13*l,.1+.08*l,.035+lean-roll);set(f,SHIN_L,.05+.26*l);set(f,FOOT_L,-.02-.13*l,0,-.035-lean)
 set(f,LEG_R,-.05-.13*r,-.1-.08*r,-.045+lean-roll);set(f,SHIN_R,.08+.26*r);set(f,FOOT_R,-.03-.13*r,0,.045-lean)
 set(f,ARM_L,-.07+.012*breath,0,.09+.012*side);set(f,FORE_L,-.22-.05*l);set(f,HAND_L,-.06,-.3,0)
 set(f,ARM_R,-.05+.012*breath,0,-.09+.012*side);set(f,FORE_R,-.26-.05*r);set(f,HAND_R,-.06,.3,0)
}
// The head leads a look and the chest gives a share of it.
function gaze(f,dt,yaw,nod,share=.25){
 const k=1-Math.exp(-4.2*dt)
 f.look+=(clamp(yaw,-1.2,1.2)-f.look)*k;f.nod+=(clamp(nod,-.6,.7)-f.nod)*k
 const head=f.joint[HEAD].rotation
 head.x=f.nod;head.y=(1-share)*f.look
 f.joint[CHEST].rotation.y+=share*f.look
}
// Bearing of a point from a standing figure, to its left. Null when the
// point is out of reach or behind.
function bearing(f,x,z,reach){
 const dx=x-f.x,dz=z-f.z,d=Math.hypot(dx,dz)
 if(d>reach||d<.6)return null
 const a=wrap(Math.atan2(dx,dz)-f.turn)
 return Math.abs(a)<1.9?a:null
}
// One pose held while another is written, then carried part of the way to it.
const held=Array.from({length:15},()=>new T.Euler()),heldAt=new T.Vector3()
function keep(f){
 for(let i=0;i<15;i++)held[i].copy(f.joint[i].rotation)
 heldAt.copy(f.joint[HIPS].position)
}
function carry(f,k){
 for(let i=0;i<15;i++){const a=held[i],b=f.joint[i].rotation;b.set(a.x+(b.x-a.x)*k,a.y+(b.y-a.y)*k,a.z+(b.z-a.z)*k)}
 f.joint[HIPS].position.lerpVectors(heldAt,f.joint[HIPS].position,k)
}
// One stride pair covers 1.38 m, so feet hold the ground at any speed.
function stride(f,distance,amount){
 const t=distance/1.38*2*Math.PI,s=Math.sin(t),c=Math.cos(t),a=.4*amount
 f.joint[HIPS].position.set(.014*c*amount,.934-.02*amount*(1-Math.cos(2*t))*.5,0)
 set(f,HIPS,.03*amount,.07*s*amount,.02*c*amount);set(f,CHEST,.06*amount,-.1*s*amount,-.02*c*amount);set(f,HEAD,0,.03*s*amount)
 for(let leg=LEG_L;leg<=LEG_R;leg+=3){
   const k=leg===LEG_L?1:-1,swing=Math.max(0,k*c),x=-a*k*s-.04*amount,y=.1+.82*amount*swing*swing
   set(f,leg,x,0,.02*k);set(f,leg+1,y);set(f,leg+2,-.5*(x+y)*(1-.5*swing))
 }
 set(f,ARM_L,.72*a*s-.05,0,.09);set(f,FORE_L,-.3-.14*amount);set(f,ARM_R,-.72*a*s-.05,0,-.09);set(f,FORE_R,-.3-.14*amount)
}
// Solve in chest space after any look or stride. The grip is measured on
// the inside of each glove, between the palm and the base of the fingers.
const target=new T.Vector3(),jointEnd=new T.Vector3(),elbow=new T.Vector3(),heading=new T.Vector3(),axis=new T.Vector3(),inverse=new T.Quaternion()
function seatGrip(f,side,x,y,z,weight=1,tips=false){
 const root=f.joint[HIPS],chest=f.joint[CHEST],i=side>0?ARM_L:ARM_R
 const arm=f.joint[i],fore=f.joint[i+1],hand=f.joint[i+2]
 target.set(x,y,z).sub(root.position).divideScalar(f.tall).applyQuaternion(inverse.copy(root.quaternion).invert())
 target.sub(chest.position).applyQuaternion(inverse.copy(chest.quaternion).invert()).sub(arm.position)
 if(tips)jointEnd.set(0,-.185,.034)
 else jointEnd.set(-.012*side,-.089,.024)
 jointEnd.applyQuaternion(hand.quaternion).add(hand.position)
 const l=fore.position.length(),r=jointEnd.length(),d=clamp(target.length(),Math.abs(l-r)+.001,l+r-.001)
 const a=(l*l-r*r+d*d)/(2*d)
 heading.copy(target).normalize()
 elbow.set(.28*side,-1,-.3)
 elbow.addScaledVector(heading,-elbow.dot(heading)).setLength(Math.sqrt(Math.max(0,l*l-a*a))).addScaledVector(heading,a)
 inverse.setFromUnitVectors(axis.copy(fore.position).normalize(),elbow.normalize())
 arm.quaternion.slerp(inverse,weight)
 target.copy(heading).multiplyScalar(d).addScaledVector(elbow,-l).applyQuaternion(inverse.copy(arm.quaternion).invert())
 inverse.setFromUnitVectors(jointEnd.normalize(),target.normalize())
 fore.quaternion.slerp(inverse,weight)
}
// Place the lower boot's sole on the apron through push-off and heel strike.
const footPose=new T.Quaternion(),footPoint=new T.Vector3()
function plantFoot(f,i){
 const j=f.joint
 footPose.copy(j[HIPS].quaternion)
 let y=footPoint.copy(j[i].position).applyQuaternion(footPose).y
 for(let a=i;a<i+2;a++){
   footPose.multiply(j[a].quaternion)
   y+=footPoint.copy(j[a+1].position).applyQuaternion(footPose).y
 }
 footPose.multiply(j[i+2].quaternion)
 y+=footPoint.set(0,-.082,.046).applyQuaternion(footPose).y
 const x=footPoint.set(.045,0,0).applyQuaternion(footPose).y,z=footPoint.set(0,0,.136).applyQuaternion(footPose).y
 return y-Math.hypot(x,z)
}
const both=(f,arm,fore,out=.06,inward=0)=>{
 set(f,ARM_L,arm,0,out);set(f,FORE_L,fore,0,-inward);set(f,ARM_R,arm,0,-out);set(f,FORE_R,fore,0,inward)
}
function sit(f,time){
 rest(f,time,0);f.joint[HIPS].position.set(0,.57,0)
 set(f,HIPS,-.08);set(f,CHEST,.05+.008*Math.sin(time*1.46+f.seed*2))
 set(f,LEG_L,-1.464,0,.1);set(f,SHIN_L,1.414);set(f,FOOT_L,.13);set(f,LEG_R,-1.464,0,-.1);set(f,SHIN_R,1.414);set(f,FOOT_R,.13)
}
function kneel(f,time){
 rest(f,time,0);f.joint[HIPS].position.set(0,.5405*f.tall,0)
 set(f,HIPS,.06);set(f,CHEST,.3+.02*Math.sin(time*.6))
 set(f,LEG_L,-1.564,0,.12);set(f,SHIN_L,1.504);set(f,FOOT_L,0);set(f,LEG_R,.16,0,-.09);set(f,SHIN_R,1.5);set(f,FOOT_R,.37)
}

// Tarn vehicles use pressed fenders and round lamps. A profile is drawn from
// the side, nose to the right, then given its width.
const profile=(kit,x,points,depth,r=.012)=>kit.push(x,0,0,-Math.PI/2).plate(points,depth,r).pop()
const arch=(c,y,r)=>Array.from({length:9},(_,i)=>{const a=Math.PI*(1-i/8);return [c+r*Math.cos(a),y+r*Math.sin(a)]})
export function wheel(kit,x,y,z,r,w,hub='bone'){
 kit.finish('rubber').turn(x,y,z,[[r*.6,-w/2],[r*.9,-w/2],[r,-w*.3],[r,w*.3],[r*.9,w/2],[r*.6,w/2]],22,'x')
 kit.finish(hub).turn(x,y,z,[[0,-w*.38],[r*.2,-w*.38],[r*.48,-w*.2],[r*.61,-w*.46],[r*.61,w*.46],[r*.48,w*.2],[r*.2,w*.38],[0,w*.38]],16,'x')
 kit.finish('basalt')
 for(let i=0;i<5;i++){const a=i*Math.PI*.4;kit.cyl(x,y+r*.33*Math.sin(a),z+r*.33*Math.cos(a),r*.045,w*.74,'x',6,undefined,.002)}
}
export function tractor(kit,parked=false){
 kit.finish('basalt')
 profile(kit,0,[[-1.4,.3],[1.36,.3],[1.42,.38],[1.42,.64],[.46,.64],[.44,.46],[-.44,.46],[-.46,.64],[-1.4,.64]],.9)
 kit.finish('mustard')
 profile(kit,0,[[.46,.64],[1.43,.64],[1.43,.71],[1.33,.81],[.52,.97]],1.3,.03)
 profile(kit,0,[[-1.41,.64],[-.43,.64],[-.49,.89],[-1.35,.89],[-1.41,.83]],1.3,.03)
 for(const s of [-1,1]){
   profile(kit,.667*s,[[-1.4,.3],...arch(-.8,.3,.335),...arch(.82,.3,.335),[1.4,.3],[1.43,.38],[1.43,.66],[.48,.66],[.44,.52],[-.4,.52],[-.45,.66],[-1.41,.66]],.046,.012)
   kit.finish('zinc').box(.62*s,.475,.02,.2,.026,.78,.006)
   for(let i=-2;i<3;i++)kit.box(.62*s,.492,.02+i*.14,.16,.008,.022,.002)
   kit.finish('basalt').rod(.56*s,.95,.46,.52*s,2.06,.2,.026,8).rod(.56*s,.87,-.46,.53*s,2.06,-.52,.026,8).rod(.52*s,2.06,.2,.53*s,2.06,-.52,.026,8)
   kit.finish('zinc').cyl(.43*s,.55,1.425,.085,.05,'z',18).lamp(0xfff0cf,lamp.steady,parked===true?.06:2.2).cyl(.43*s,.55,1.45,.066,.012,'z',18)
   kit.lamp(0xa82820,lamp.steady,parked===true?.08:.9).box(.52*s,.78,-1.415,.13,.055,.018,.008)
   kit.finish('basalt').rod(.55*s,1.42,.37,.76*s,1.5,.42,.01,6).box(.79*s,1.46,.42,.03,.19,.12,.014)
   kit.finish('mustard').print(.6525*s,.765,-.93,.47,.176,kit.region.tarn,s*Math.PI/2)
 }
 kit.finish('mustard').box(0,2.09,-.16,1.26,.062,1.02,.028)
 // The pane leans back between its posts. Entry sides stay open.
 kit.finish('glass').push(0,1.5,.335,0,-.233).box(0,0,0,1.03,.98,.012,.003).pop()
 kit.finish('basalt').rod(-.54,1.01,.45,.54,1.01,.45,.022,8).rod(-.5,2,.215,.5,2,.215,.02,8)
 kit.box(0,.95,.4,1.1,.1,.17,.03).rod(0,.68,.42,0,1.15,.19,.022,8).rod(.06,1.06,.452,.34,1.6,.326,.006,5)
 kit.add(new T.TorusGeometry(.165,.014,7,20).rotateX(-.95).translate(0,1.16,.18))
 kit.finish([0x33302c,.9,0,.5]).box(0,.85,-.24,.48,.11,.44,.045).push(0,1.12,-.44,0,-.14).box(0,0,0,.46,.48,.085,.04).pop().box(0,.63,-.24,.36,.34,.34,.02)
 kit.finish('rubber').box(0,.42,1.46,1.34,.15,.08,.035).box(0,.42,-1.44,1.2,.13,.06,.026)
 kit.finish('zinc').box(0,.46,-1.5,.17,.035,.16,.008).box(0,.34,-1.5,.17,.035,.16,.008).finish('bright').cyl(0,.42,-1.53,.019,.23,'y',10)
 kit.finish('basalt').print(0,.77,-1.413,.31,.1,kit.region.fleet,Math.PI).cyl(.4,2.145,-.46,.058,.05,'y',14)
 kit.lamp(0xff9a24,parked===true?lamp.steady:lamp.tug,parked===true?.06:3.4).cyl(.4,2.205,-.46,.046,.075,'y',14,.036)
}
function dolly(kit,second){
 kit.finish('verd').box(0,.5,0,1.48,.06,2.98,.014)
 for(const s of [-1,1])kit.box(.73*s,.47,0,.05,.13,3,.01).finish('zinc').rod(.38*s,.42,1.46,0,.4,2.24,.026,8).finish('verd')
 kit.finish('zinc').rod(-.56,.2,1,.56,.2,1,.028,8).rod(-.56,.2,-1,.56,.2,-1,.028,8).box(0,.33,1,.3,.24,.3,.02).box(0,.33,-1,.5,.24,.2,.02)
 kit.add(new T.TorusGeometry(.045,.016,6,14).rotateX(Math.PI/2).translate(0,.4,2.28))
 if(!second){
   // A second clevis carries the bottle cart. The eye moves between the cheeks.
   kit.finish('zinc').box(0,.46,-1.55,.17,.035,.2,.008).box(0,.34,-1.55,.17,.035,.2,.008)
   kit.box(0,.4,-1.46,.12,.15,.06,.01).finish('bright').cyl(0,.42,-1.56,.019,.23,'y',10)
 }
 if(second){
   // Six purge bottles upright in a caged rack.
   for(const x of [-.34,0,.34])for(const z of [.58,.94]){
     kit.finish('bone').turn(x,.53,z,[[0,0],[.108,.0],[.115,.02],[.115,1.04],[.085,1.14],[.036,1.2],[.036,1.26],[0,1.26]],16)
     kit.finish('verd').cyl(x,1.52,z,.1165,.12,'y',16,undefined,.002).finish('bright').cyl(x,1.82,z,.024,.07,'y',10)
   }
   kit.finish('zinc')
   for(const y of [.95,1.42])for(const z of [.44,.76,1.08])kit.box(0,y,z,1.04,.045,.02,.004)
   for(const x of [-.53,.53])for(const z of [.43,1.09])kit.box(x,1,z,.045,.96,.045,.006)
   kit.finish('ply').box(0,.84,-.72,1.1,.56,1,.006)
   for(const z of [-1.08,-.72,-.36])kit.box(0,.84,z,1.13,.58,.09,.006)
   return
 }
 for(const [x,y,z,w,h,d,c] of [[-.34,.74,.72,.62,.42,.82,'bone'],[.34,.74,.72,.62,.42,.82,'bone'],[0,.89,-.56,1.22,.72,1.1,'verd'],[-.3,1.14,.72,.58,.36,.8,'basalt']]){
   kit.finish(c).box(x,y,z,w,h,d,.028)
   kit.finish('basalt').box(x,y+h*.28,z,w+.012,.016,d+.012,.003)
   for(const s of [-1,1])kit.finish('zinc').box(x+s*w*.28,y+h*.2,z+d/2+.006,.06,.085,.014,.004)
 }
 kit.finish('webbing').box(0,.9,-.3,1.25,.75,.045,.006).box(0,.9,-.82,1.25,.75,.045,.006)
 kit.finish('verd').print(.6135,.9,-.56,.42,.42,kit.region.mark,Math.PI/2).print(-.6135,.9,-.56,.42,.42,kit.region.mark,-Math.PI/2)
}
// A platform truck carrying the hard case. Same envelope as the ship's own
// travel case, so a fitting on the apron keeps its size in the lift.
function trolley(kit,rod){
 kit.finish('zinc').box(0,.2,.04,.62,.035,.98,.01).path([[-.27,.21,-.42],[-.27,1.06,-.5],[.27,1.06,-.5],[.27,.21,-.42]],.014,8)
 kit.rod(-.27,.62,-.455,.27,.62,-.455,.011,6)
 for(const x of [-.25,.25])for(const z of [-.34,.42])wheel(kit,x,.085,z,.085,.045,'zinc')
 if(rod){
   // A lead-grey cradle presents the rod guide to the socket overhead.
   kit.finish([0x565d5f,.6,.25,.5]).box(0,.52,.06,.5,.58,.74,.05).finish('verd').box(0,.82,.06,.52,.04,.76,.012)
   kit.finish('bright').turn(0,.84,.12,[[.055,0],[.085,0],[.085,.03],[.066,.05],[.066,.42],[.088,.44],[.088,.5],[.055,.5],[.055,0]],20)
   kit.finish('webbing').box(0,.52,.06,.515,.6,.05,.006).finish('basalt').cyl(.18,.865,-.2,.042,.05,'y',12)
   kit.lamp(0xff9a24,lamp.rod,3.2).cyl(.18,.915,-.2,.034,.06,'y',12,.028)
   return
 }
 kit.finish([0x556267,.51,.15,.4]).box(0,.422,.04,.568,.41,.79,.03).finish('basalt')
 for(const z of [-.3,.38])kit.box(0,.422,z,.59,.418,.06,.012)
 kit.finish('ochre')
 for(const x of [-.19,.19])kit.box(x,.422,.04,.041,.414,.82,.008)
 kit.finish('zinc').box(0,.645,.04,.05,.03,.28,.01).box(0,.63,-.08,.06,.03,.03,.006).box(0,.63,.16,.06,.03,.03,.006)
 kit.finish('bone').print(.2865,.42,.2,.24,.15,kit.region.caseTag,Math.PI/2).print(-.2865,.42,.2,.24,.15,kit.region.caseTag,-Math.PI/2).print(0,.6285,.3,.24,.15,kit.region.caseTag,0,-Math.PI/2)
}
// The boom lift's road wheels, counterweight and outriggers stay put and
// cast a real shadow. Port.js adds this to the fixed plant.
export function liftBase(kit){
 kit.finish('basalt').box(0,.62,0,1.5,.34,3.7,.03).box(0,.94,0,1.15,.3,1.5,.03)
 for(const x of [-.96,.96])for(const z of [-1.28,1.28])wheel(kit,x,.42,z,.42,.3,'mustard')
 kit.finish('mustard')
 for(const z of [-1.98,1.98])kit.box(0,.64,z,1.9,.3,.24,.05)
 for(const x of [-1.45,1.45])for(const z of [-1.98,1.98]){
   kit.finish('mustard').box(x*.83,.62,z,.72,.15,.15,.02).finish('zinc').cyl(x,.36,z,.055,.56,'y',14).finish('basalt').cyl(x,.05,z,.21,.05,'y',20).finish('ply').box(x,.014,z,.62,.028,.62,.004)
 }
 kit.finish('zinc').cyl(0,1.15,0,.62,.14,'y',30).print(0,.64,2.105,1.3,.16,kit.region.hazard).print(0,.64,-2.105,1.3,.16,kit.region.hazard,Math.PI)
}
function turret(kit){
 kit.finish('mustard').box(0,1.46,-.5,1.2,.44,1.7,.06).finish('basalt').box(0,1.55,-1.33,1.24,.66,.42,.12)
 for(const s of [-1,1])kit.finish('mustard').push(.22*s,0,0,-Math.PI/2).plate([[-.5,1.3],[.72,1.3],[.72,1.44],[.18,1.86],[-.18,1.86]],.05,.012).pop().finish('zinc').cyl(.25*s,1.72,0,.085,.05,'x',18)
 kit.finish('mustard').print(.602,1.5,-.55,.5,.1875,kit.region.tarn,Math.PI/2).print(-.602,1.5,-.55,.5,.1875,kit.region.tarn,-Math.PI/2)
}
function basket(kit){
 // Toe board, mid rail and hand rail at 1.1 m. Entry bar on the boom side.
 kit.finish('zinc').box(0,-.55,.5,1.8,.045,.78,.008)
 const x=.89,a=.12,b=.88
 for(const [y,r] of [[-.02,.017],[.55,.021]])kit.path([[-x,y,a],[x,y,a],[x,y,b],[-x,y,b],[-x,y,a]],r,8)
 kit.finish('mustard').box(0,-.47,a,1.8,.12,.012,.002).box(0,-.47,b,1.8,.12,.012,.002).box(-x,-.47,.5,.012,.12,.76,.002).box(x,-.47,.5,.012,.12,.76,.002)
 for(const u of [-x,-.3,.3,x])for(const z of [a,b])kit.rod(u,-.53,z,u,.55,z,.017,7)
 kit.finish('basalt').box(.58,.5,.18,.34,.16,.2,.02).box(0,-.12,.03,.3,.72,.1,.02)
 kit.lamp(0xf5f1e2,lamp.steady,3).box(-.55,.64,.9,.2,.11,.05,.014).finish('basalt').rod(-.55,.55,.88,-.55,.6,.88,.012,6)
}

// Tug 14 goes bay, container stack, starboard side and home under the prongs.
// It crosses between bollards and never passes station 40, where the hoses lie.
const lane=[[38.5,-5.4],[38.5,-1],[38.2,1.4],[36.2,4.6],[31.4,6.2],[25.6,8.2],[21.9,13],[21.1,20],[21,27],[20.6,32.4],[18.3,36.6],[14.9,37],
 [12.5,33.6],[12,27],[12,10],[12,-3],[13.2,-9],[17.4,-12.9],[24,-13.6],[31,-13.4],[36.4,-10.8]]
export function serviceLoop(){
 const curve=new T.CatmullRomCurve3(lane.map(([x,z])=>new T.Vector3(x,0,z)),true)
 return curve.getSpacedPoints(420).map(p=>[p.x,p.z])
}
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))

// Foot traffic follows short legs between marked stops, turning before it
// pushes off. Coordinates stay in one reused list.
function walkTo(f,...points){f.route.length=0;f.route.push(...points);f.leg=0}
function advance(f,dt,facing,pace=1.12){
 const i=f.leg*2
 let want=0,heading=facing
 if(i<f.route.length){
   const dx=f.route[i]-f.x,dz=f.route[i+1]-f.z,d=Math.hypot(dx,dz),last=i+2>=f.route.length
   if(d<(last?.04:.3))f.leg++
   else{
     heading=Math.atan2(dx,dz)
     want=Math.abs(wrap(heading-f.turn))>.5?0:last?Math.min(pace,.25+1.1*d):pace
   }
 }
 f.turn=turnTowards(f.turn,heading,1.7*dt)
 f.speed+=clamp(want-f.speed,-2.4*dt,1.2*dt)
 const step=f.speed*dt
 f.x+=Math.sin(f.turn)*step;f.z+=Math.cos(f.turn)*step;f.run+=step
 f.root.position.set(f.x,0,f.z);f.root.rotation.y=f.turn
}

// Where the rod technician stands for each receiver, just outboard of it, and
// the heading that puts the cradle guide beneath the socket.
// Approach the forward starboard socket from aft of the water line. A rapid
// change to the hose then clears the returning technician's trailing boot.
const rodStops={reactS:[11.651,48.037,-2.48],reactS2:[12.06,56.83,-1.637],reactP:[-11.85,47.83,2.206],reactP2:[-12.06,56.83,1.637]}
const people=[
 {suit:0x3a4244,vest:0xb39a35,shell:0xd9d5c6,wands:true,at:[-.6,-15.2,0]},          // marshaller
 {suit:0x39443f,vest:0x2b625a,shell:0xd9d5c6,at:[28.27,46.29,2.46]},               // water hose
 {suit:0x514a40,vest:0x8d8f88,shell:0xc79a2f,at:[5.5,72.35,.23]},                     // gear inspection, S3
 {suit:0x39443f,vest:0x2b625a,shell:0xd9d5c6,at:[...sites.hold,.62]},                 // stores, case 351-7
 {suit:0x4b4034,vest:0xb39a35,shell:0x7d8382},                                        // tug driver
 {suit:0x514a40,vest:0xb39a35,shell:0xc79a2f},                                        // boom inspection
 {suit:0x33423f,vest:0x33423f,shell:0xd9d5c6,bare:true,at:[44.285+houseShift,1.7,-Math.PI/2,5.38]},      // berth controller
 {suit:0x45494c,vest:0x8d8f88,shell:0xb9bdb7,at:[...sites.rod,-2.4]},                 // rod cradle
 {suit:0x4b4034,vest:0x4b4034,shell:0x7d8382,bare:true,sleeve:true,at:[51.95+houseShift,-5.2,Math.PI/2,.154]},      // fitter at the bench
 {suit:0x39443f,vest:0x2b625a,shell:0xd9d5c6,at:[-31.22,45,Math.PI]}                // carbon line
]
// Complexion, hair and stature of the same ten, in the order listed above.
// Anyone who holds a handle, a wheel or a rail keeps the standard height.
const looks=[[0xa8745a,0x241d19,1],[0x6b4a38,0x15110f,.965],[0xc49a7c,0x5a4632,1.03],[0x8c6650,0x241d19,1],[0xb98768,0x3a2c22,1],
 [0x7a523c,0x120e0c,1],[0xc08e70,0x77736b,.955],[0x9a6a4e,0x2a211b,1],[0x74503c,0x17120f,1.02],[0xd0a483,0x8a6a42,1.035]].map(([skin,hair,tall])=>({skin,hair,tall}))
export function makeCrew(group,finish,film,track){
 const kit=fabricate(true),bones=[],rig=new T.Group()
 kit.region=finish.region
 const bone=(parent,x=0,y=0,z=0)=>{const b=new T.Bone();b.position.set(x,y,z);parent.add(b);bones.push(b);return b}
 const crew=people.map((role,i)=>{
   const root=new T.Group(),joint=[]
   rig.add(root)
   for(const [p,x,y,z] of skeleton)joint.push(bone(p<0?root:joint[p],x,y,z))
   kit.figure=i*15;dress(kit,{...role,...looks[i],print:kit.region.vest})
   if(role.sleeve){
     // A flanged sleeve resting in the fitter's left glove.
     at(kit,HAND_L).finish('bright').turn(.19,.786,.024,[[.019,-.035],[.038,-.035],[.038,-.022],[.030,-.022],[.030,.032],[.019,.032],[.019,-.035]],14,'x')
   }
   // Pace of the weight shift, stature, where the head is turned and the
   // bearing of the ship from the working position.
   return {root,joint,seed:i*1.73,pace:.17+.05*(i*.37%1),tall:looks[i].tall,look:0,nod:0,ship:0,x:0,z:0,turn:0,facing:-2.4,speed:0,run:0,leg:0,route:[],goal:''}
 })
 const [marshal,water,gear,runner,driver,inspector,controller,rodder,fitter,carbon]=crew
 const machine=(parent,x,y,z,make)=>{const b=bone(parent,x,y,z);kit.bone(bones.length-1);make(kit);return b}
 const wheels=(parent,places,r,w)=>places.map(([x,z])=>{const b=machine(parent,x,r,z,k=>wheel(k,x,r,z,r,w));b.rotation.order='YXZ';return b})
 const tug=machine(rig,0,0,0,tractor)
 const tyres=wheels(tug,[[-.56,.82],[.56,.82],[-.56,-.8],[.56,-.8]],.27,.19)
 const carts=[false,true].map(second=>{
   const body=machine(rig,0,0,0,k=>dolly(k,second))
   return {body,tyres:wheels(body,[[-.6,1],[.6,1],[-.6,-1],[.6,-1]],.2,.13)}
 })
 for(const [f,rods] of [[runner,false],[rodder,true]])machine(f.root,0,0,.94,k=>{k.push(0,0,.94);trolley(k,rods);k.pop()})
 const mast=machine(rig,0,0,0,turret)
 const boom=machine(mast,0,1.72,0,k=>k.finish('mustard').box(0,1.72,2.45,.34,.42,6.3,.03).finish('basalt').box(0,1.72,5.55,.38,.46,.12,.02).finish('mustard').print(.1725,1.72,3.3,.75,.28,k.region.tarn,Math.PI/2).print(-.1725,1.72,3.3,.75,.28,k.region.tarn,-Math.PI/2))
 const fly=machine(boom,0,0,0,k=>k.finish('bone').box(0,1.72,3.05,.25,.31,5.45,.018).finish('seal').rod(.09,1.9,1,.09,1.9,5.6,.018,6).finish('basalt').box(0,1.72,5.8,.3,.36,.14,.03))
 const cage=machine(fly,0,0,5.9,k=>{k.push(0,1.72,5.9);basket(k);k.pop()})
 const ram=machine(mast,0,1.2,.6,k=>k.finish('basalt').cyl(0,1.2,1.35,.078,1.5,'z',16).cyl(0,1.2,.6,.09,.3,'x',14))
 const rod=machine(ram,0,0,0,k=>k.finish('bright').cyl(0,1.2,1.6,.046,1.6,'z',14))
 // The dry break's handle lies across the line when shut, along it when open.
 const [hx,hz]=sites.hydrant
 const lever=machine(rig,hx-1.55,.56,hz+.02,k=>{k.push(hx-1.55,.56,hz+.02).finish('bright').cyl(0,.265,0,.025,.53,'y',14).cyl(0,.50,0,.045,.08,'y',14).finish('ochre').rod(0,.53,0,0,.56,.265,.017,8).cyl(0,.561,.285,.026,.1,'z',10).pop()})
 const sock=machine(rig,46.1+houseShift,11.35,3.4,k=>{k.push(46.1+houseShift,11.35,3.4).finish('ochre').turn(0,0,0,[[.2,0],[.165,.55]],14,'z').finish('bone').turn(0,0,0,[[.165,.55],[.13,1.1]],14,'z').finish('ochre').turn(0,0,0,[[.13,1.1],[.1,1.6]],14,'z').pop()})
 tug.add(driver.root);driver.root.position.set(0,0,0)
 rig.updateMatrixWorld(true)
 const joints=new T.Skeleton(bones),mesh=new T.SkinnedMesh(kit.build(),finish.solid)
 mesh.name='Harbour crew';mesh.bind(joints,new T.Matrix4());mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.raycast=()=>{}
 group.add(rig,mesh)
 cage.add(inspector.root);inspector.root.position.set(.1,-.527,.5)
 driver.root.position.set(0,.41,-.24)
 crew.forEach((f,i)=>{
   const p=people[i].at
   if(p){f.x=p[0];f.z=p[1];f.turn=p[2];f.root.position.set(p[0],p[3]||0,p[1]);f.root.rotation.y=p[2]}
   // Stature is applied after the bind, so it scales the body about the hips.
   f.joint[HIPS].scale.setScalar(f.tall)
   f.ship=clamp(wrap(Math.atan2(-f.x,40-f.z)-f.turn),-1.1,1.1)
 })
 both(driver,-.62,-.62,.1);sit(driver,0)

 // A soft contact blot travels with each moving thing that touches ground.
 const grounded=[marshal,water,gear,runner,rodder,carbon],count=grounded.length+5
 const blots=new T.InstancedMesh(film.rect(0,0,2,2,5,.72).build(),finish.film,count),m=new T.Matrix4(),v=new T.Vector3()
 blots.name='Harbour contact';blots.instanceMatrix.setUsage(T.DynamicDrawUsage);blots.frustumCulled=false;blots.renderOrder=3;blots.raycast=()=>{}
 group.add(blots)
 const blot=(i,x,z,turn,w,d)=>blots.setMatrixAt(i,m.makeRotationY(turn).scale(v.set(w,1,d)).setPosition(x,.004,z))

 // Route samples by distance. Stops are the nearest samples to the marks.
 const last=track.length-1
 let span=0
 for(let i=1;i<=last;i++)span+=Math.hypot(track[i][0]-track[i-1][0],track[i][1]-track[i-1][1])
 const pitch=span/last,near=(x,z)=>track.reduce((best,p,i)=>Math.hypot(p[0]-x,p[1]-z)<Math.hypot(track[best][0]-x,track[best][1]-z)?i:best,0)*pitch
 const stops=[[near(38.5,-1),21],[near(21,27),17]]
 // Acoustics follows this same tug, silent while parked or yielding.
 const traffic=[{x:0,z:0,level:0}],topSpeed=2.25
 const drive={s:stops[0][0],speed:0,stop:1,wait:9},a={x:0,z:0},b={x:0,z:0},c={x:0,z:0}
 function locate(s,out){
   const u=((s%span)+span)%span/pitch,i=Math.min(last-1,Math.floor(u)),f=u-i,p=track[i],q=track[i+1]
   out.x=p[0]+(q[0]-p[0])*f;out.z=p[1]+(q[1]-p[1])*f
   return out
 }
 function couple(body,s,base,i,w,d){
   locate(s,a);locate(s-base,b)
   const x=(a.x+b.x)/2,z=(a.z+b.z)/2,turn=Math.atan2(a.x-b.x,a.z-b.z)
   body.position.set(x,0,z);body.rotation.y=turn;blot(i,x,z,turn,w,d)
   return turn
 }
 // Each eye stays on its own tow pin. Aim the trailing axle along the
 // lane, limiting articulation to leave the inside corners clear.
 function tow(lead,offset,body,s,i){
   const angle=lead.rotation.y,x=lead.position.x-offset*Math.sin(angle),z=lead.position.z-offset*Math.cos(angle)
   locate(s,b)
   const turn=turnTowards(angle,Math.atan2(x-b.x,z-b.z),.70)
   body.position.set(x-2.28*Math.sin(turn),0,z-2.28*Math.cos(turn))
   body.rotation.y=turn;blot(i,body.position.x,body.position.z,turn,1.2,2.1)
 }
 function haul(w){
   const dt=w.dt
   // Yield to a landing ship and to anyone walking into the next six metres.
   let hold=w.landing
   if(w.walker)for(let ahead=1.6;ahead<6;ahead+=2.1){
     locate(drive.s+ahead,c)
     if(Math.hypot(c.x-w.walker[0],c.z-w.walker[2])<2.2)hold=true
   }
   if(drive.wait>0){if(!hold)drive.wait-=dt;drive.speed=0}
   else{
     const left=((stops[drive.stop][0]-drive.s)%span+span)%span
     const want=hold?0:Math.min(topSpeed,.06+Math.sqrt(.82*left))
     drive.speed+=clamp(want-drive.speed,-(hold?1.9:1.1)*dt,.48*dt)
     const step=Math.min(drive.speed*dt,left)
     drive.s+=step
     if(left<.03){drive.wait=stops[drive.stop][1];drive.stop=(drive.stop+1)%stops.length}
     for(let i=0;i<4;i++){
       tyres[i].rotation.x+=step/.27
       carts[0].tyres[i].rotation.x+=step/.2;carts[1].tyres[i].rotation.x+=step/.2
     }
   }
   const s=drive.s,turn=couple(tug,s,1.62,6,1.15,2.1)
   traffic[0].x=tug.position.x;traffic[0].z=tug.position.z;traffic[0].level=drive.speed/topSpeed
   locate(s+.7,c)
   const steer=clamp(wrap(Math.atan2(c.x-a.x,c.z-a.z)-turn),-.6,.6)
   tyres[0].rotation.y=tyres[1].rotation.y=steer
   tow(tug,1.53,carts[0].body,s-5.62,7);tow(carts[0].body,1.56,carts[1].body,s-9.46,8)
   // Hands at nine and three follow the wheel and the eyes lead the turn.
   // Parked, the driver looks about and back along the load.
   sit(driver,w.time);both(driver,-.5,-.9,.1,.35)
   driver.joint[ARM_L].rotation.x+=.14*steer;driver.joint[ARM_R].rotation.x-=.14*steer
   set(driver,HAND_L,0,-.9,0);set(driver,HAND_R,0,.9,0)
   const parked=drive.wait>0
   gaze(driver,dt,parked?.45*Math.sin(w.time*.4)+.8*spell(w.time,16,3,4.5,1):steer*.9,parked?.05:.02,.3)
   // The rim leans towards the driver's lap. Keep the grip on its plane.
   for(const s of [-1,1]){
     const h=s*.165*Math.sin(steer)
     seatGrip(driver,s,s*.165*Math.cos(steer),.75+h*Math.cos(.95),.42-h*Math.sin(.95))
   }
   finish.levels[lamp.tug]=drive.speed>.02?.16+.84*Math.max(0,Math.sin(w.time*7.4))**3:.05
 }

 // Keep the cage two metres clear of the outboard tracker at all times.
 let reach=0
 function lift(w){
   if(!w.landing)reach+=w.dt
   const t=reach%46,u=t<14?0:t<20?(t-14)/6:t<38?1:t<44?(44-t)/6:0,f=u*u*(3-2*u)
   const x=sites.basket[0]+.5,z=sites.basket[1]-.45+.9*f,floor=7.42-.95*f
   const dx=x-sites.boom[0],dz=z-sites.boom[1],flat=Math.hypot(dx,dz),rise=floor+.55-1.72
   const yaw=Math.atan2(dx,dz),p=Math.atan2(rise,flat)
   mast.position.set(sites.boom[0],0,sites.boom[1]);mast.rotation.y=yaw
   boom.rotation.x=-p;fly.position.z=Math.hypot(rise,flat)-5.9
   cage.rotation.x=p;cage.rotation.y=wrap(-Math.PI/2-yaw)
   const y=1.72-.24*Math.cos(p)+2.35*Math.sin(p)-1.2,q=.24*Math.sin(p)+2.35*Math.cos(p)-.6
   ram.rotation.x=-Math.atan2(y,q);rod.position.z=Math.hypot(y,q)-1.8
   // The inspector traces the hull with one hand. Both hands go to the rail
   // while the boom moves, and now and then to check the platform controls.
   rest(inspector,w.time,.5)
   const trace=Math.sin(w.time*.55),grip=Math.max(spell(reach,46,13,8.5,1),spell(reach,46,37,8.5,1),spell(w.time,23,6,5,1)),free=1-grip
   set(inspector,CHEST,.16-.05*grip,.14*trace*free)
   set(inspector,ARM_R,-1.32-.1*trace*free+.62*grip,.1*trace*free,-.08-.08*grip);set(inspector,FORE_R,-.38-.52*grip)
   set(inspector,ARM_L,-.7,0,.16);set(inspector,FORE_L,-.9)
   gaze(inspector,w.dt,(.16*trace-.2)*free+.1*grip,-.2*free+.3*grip,0)
   seatGrip(inspector,1,.278,1.077,.38)
   if(grip)seatGrip(inspector,-1,-.25,1.077,.38,grip)
 }

 // A passer-by draws a look now and then. So does the tug while it is close
 // and moving. Otherwise the eyes stay with the work.
 function regard(f,w,yaw,nod,share=.25){
   const who=w.walker?bearing(f,w.walker[0],w.walker[2],6.5):null
   const glance=who===null?0:spell(w.time,9.5+f.seed%3,f.seed*4,3.4,.6)
   const tugAt=drive.speed>.3?bearing(f,traffic[0].x,traffic[0].z,11):null
   if(glance>0){yaw+=(who-yaw)*glance;nod+=(.02-nod)*glance}
   else if(tugAt!==null){yaw+=(tugAt-yaw)*.8;nod+=(.08-nod)*.8}
   gaze(f,w.dt,yaw,nod,share)
 }
 // Both hands stay on the handle, palms down, elbows bent at the sides.
 // Standing gives way to the stride as the load starts to roll.
 function push(f,w){
   const amount=Math.min(1,f.speed/1.05),go=ease(f.speed/.35)
   rest(f,w.time,.45)
   if(go>0){
     keep(f);stride(f,f.run,amount);carry(f,go)
     f.joint[HIPS].position.y=-Math.min(plantFoot(f,LEG_L),plantFoot(f,LEG_R))*f.tall
   }
   f.joint[CHEST].rotation.x=.1+.05*amount
   both(f,-.39,-1.09,.02);set(f,HAND_L,0,-1.2,0);set(f,HAND_R,0,1.2,0)
   regard(f,w,.28*(1-go)*Math.sin(w.time*.19+f.seed),.05,0)
   for(const s of [-1,1])seatGrip(f,s,s*.193,1.06,.44)
 }
 // One hand stays at the dead-man handle while its coupling is off its seat.
 // Between times the tender watches the line out to the ship and now and
 // then bends to read the set.
 function tend(f,busy,w){
   const time=w.time,read=busy>0?0:spell(time,21+f.seed,f.seed*5,4.6)
   let yaw=f.ship*(.62+.2*Math.sin(time*.13+f.seed)),nod=.04
   rest(f,time)
   if(busy>0){
     set(f,CHEST,.17);set(f,ARM_R,-.92*busy,0,-.05);set(f,FORE_R,-.5);set(f,HAND_R,0,1.1*busy,0)
     yaw=.12*Math.sin(time*.33);nod=.24
   }else if(read>0){
     f.joint[CHEST].rotation.x+=.15*read
     set(f,ARM_R,-.05-.4*read,0,-.09);set(f,FORE_R,-.26-.55*read)
     yaw=yaw*(1-read)-.18*read;nod+=.3*read
   }
   if(f===water){
     // Reach around the valve without pulling the hand off the turning grip.
     set(f,CHEST,.34+.43*busy)
     set(f,HAND_R,0,1.1,0)
     regard(f,w,yaw,nod,0)
     const u=lever.rotation.y,c=Math.cos(f.turn),s=Math.sin(f.turn)
     const dx=lever.position.x+.285*Math.sin(u)-f.x,dz=lever.position.z+.285*Math.cos(u)-f.z
     seatGrip(f,-1,c*dx-s*dz,lever.position.y+.561,s*dx+c*dz)
   }else{
     regard(f,w,yaw,nod)
     // Check the carbon board at its edge. Keep both lamps visible.
     if(busy>0)seatGrip(f,-1,-.20,1.16,.598+.035*busy,ease(busy),true)
   }
 }
 let signal=0,poise=1
 function update(w){
   const {time,dt}=w
   haul(w);lift(w)
   // Landing: slow the descent, then cross wands and hold. Later stand easy.
   signal=w.landing?8:Math.max(0,signal-dt)
   // Signalling, the stance is square and the eyes are on the ship. At
   // ease the marshaller watches the apron.
   poise+=((w.landing||signal>0?.3:1)-poise)*(1-Math.exp(-2*dt))
   rest(marshal,time,poise)
   let scan=.5*Math.sin(time*.21)+.22*Math.sin(time*.53+1),tip=.03
   if(w.landing){
     const beat=.28*Math.sin(time*2.5)
     set(marshal,ARM_L,-.25,0,1.42+beat);set(marshal,ARM_R,-.25,0,-1.42-beat);set(marshal,FORE_L,0,0,.3+beat);set(marshal,FORE_R,0,0,-.3-beat)
     marshal.joint[CHEST].rotation.x=-.04;scan=0;tip=-.38
   }else if(signal>0){
     const up=Math.min(1,signal,8.6-signal)
     set(marshal,ARM_L,-2.72*up,0,-.3*up+.09);set(marshal,ARM_R,-2.72*up,0,.3*up-.09);set(marshal,FORE_L,-.24);set(marshal,FORE_R,-.24)
     marshal.joint[CHEST].rotation.x=.032-.07*up;scan*=1-up;tip=.03-.2*up
   }
   if(w.landing||signal>0)gaze(marshal,dt,scan,tip,.15)
   else regard(marshal,w,scan,tip)
   finish.levels[lamp.wand]=signal>0?1:.1

   // One hand stays at the dead-man handle while its coupling is off its seat.
   lever.rotation.y=w.water*.5*Math.PI
   tend(water,w.water,w);tend(carbon,w.carbon,w)
   // The gear inspector works up the leg with a raised hand, then looks
   // down at the other to note what was found.
   kneel(gear,time)
   const note=spell(time,17,3,5.5,1),sweep=Math.sin(time*.8)*(1-note)
   set(gear,ARM_R,-1.08+.06*sweep+.6*note,0,-.05);set(gear,FORE_R,-.42-.5*note);set(gear,ARM_L,-.92+.2*note,0,.1);set(gear,FORE_L,-.95-.2*note)
   regard(gear,w,(.1*Math.sin(time*.4)-.1*sweep)*(1-note)+.28*note,-.2+.62*note,.15)

   // Case 351-7 waits behind the line until the boarding platform is proved
   // down, then stops short of its edge and leaves the bow side open.
   const call=w.lift?'lift':'hold'
   if(runner.goal!==call){runner.goal=call;walkTo(runner,...sites[call])}
   advance(runner,dt,.62);push(runner,w)
   if(rodder.goal!==w.door){
     // Keep the loaded cradle clear while the stores trolley turns at its stop.
     const stop=rodStops[w.door],from=rodder.x<0?-1:1,to=stop?Math.sign(stop[0]):1,hub=[sites.rod[0]-1.3,56.12]
     const [x,z,facing]=stop||[...sites.rod,-2.4]
     rodder.goal=w.door;rodder.facing=facing
     if(from===to)walkTo(rodder,hub[0]*to,hub[1],x,z)
     else walkTo(rodder,hub[0]*from,hub[1],hub[0]*to,hub[1],x,z)
   }
   advance(rodder,dt,rodder.facing,1.28);push(rodder,w)
   finish.levels[lamp.rod]=w.door?.14+.86*Math.max(0,Math.sin(time*6.1))**3:.04

   // The controller keys the desk and looks out at the berth, steadily
   // while a ship is coming down.
   rest(controller,time,.6)
   const key=Math.sin(time*.9)*spell(time,9,1,5.5),out=w.landing?1:spell(time,26,8,7,1.2)
   set(controller,ARM_L,-.5,0,.1);set(controller,FORE_L,-.7)
   set(controller,HAND_L,0,-1.1,0);set(controller,HAND_R,0,1.1,0)
   gaze(controller,dt,controller.ship*out+(.2*Math.sin(time*.31)-.12)*(1-out),.24-.18*out,.2)
   seatGrip(controller,-1,-.125+.05*key,1.024,.588+.018*key,1,true)
   // The fitter turns a sleeve over the vice and lifts it for inspection.
   rest(fitter,time,.5)
   const look=spell(time,15,4,4.6,1),stroke=Math.sin(time*5.4)*(1-look)
   set(fitter,CHEST,.24+.018*stroke)
   regard(fitter,w,.16*look,.3+.1*look,.1)
   set(fitter,HAND_L,-.12,-.45+.36*stroke)
   seatGrip(fitter,1,.2-.08*look,1.225+.28*look,.51-.15*look)
   seatGrip(fitter,-1,.067,1.045,.36)
   const gust=Math.sin(time*.37)+.6*Math.sin(time*.93)
   sock.rotation.y=.62+.16*gust;sock.rotation.x=.3-.1*gust
   for(let i=0;i<grounded.length;i++){const f=grounded[i];blot(i,f.x,f.z,f.turn,.42,f===gear?.56:.36)}
   blot(9,runner.x+.96*Math.sin(runner.turn),runner.z+.96*Math.cos(runner.turn),runner.turn,.46,.66)
   blot(10,rodder.x+.96*Math.sin(rodder.turn),rodder.z+.96*Math.cos(rodder.turn),rodder.turn,.46,.66)
   blots.instanceMatrix.needsUpdate=true
 }
 return {update,traffic,dispose(){mesh.geometry.dispose();joints.dispose();blots.geometry.dispose();blots.dispose()}}
}
