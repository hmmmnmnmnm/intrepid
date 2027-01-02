// People and moving plant on the apron. Everything here shares one skinned
// buffer and one draw. A machine is a rigid bone, a person is fifteen.
import * as T from 'three'
import {houseShift} from './port-blocks.js'
import {fabricate,lamp,sites} from './apron.js'

// Joints of a 1.76 m adult, boots on and arms down, facing +z. The shell and
// pack bring the overall height to 1.84 m. Left is +x.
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

function dress(kit,{suit,vest,shell,print,bare,wands}){
 const cloth=[suit,.94,0,.55],hi=[vest,.8,0,.45]
 // Trousers blouse over the boot. Knees are padded and slightly broader.
 for(const [s,leg,shin,foot] of [[1,LEG_L,SHIN_L,FOOT_L],[-1,LEG_R,SHIN_R,FOOT_R]]){
   const x=.095*s
   kit.finish(cloth)
   loft(kit,[[.15,x,0,.056,.06,shin],[.19,x,0,.069,.072,shin],[.29,x,-.008,.066,.071,shin],[.38,x,-.004,.06,.064,shin],
     [.45,x,.002,.064,.07,shin,leg,.3],[.5,x,.004,.067,.073,shin,leg,.7],[.62,x,.002,.076,.082,leg],[.76,x,-.002,.088,.098,leg],[.87,x*.96,-.006,.093,.112,leg,HIPS,.5],[.95,x*.8,-.006,.09,.112,HIPS]])
   at(kit,shin).finish('basalt').box(x,.475,.066,.088,.13,.032,.014)
   at(kit,foot).finish('rubber').box(x,.015,.045,.1,.03,.288,.008)
   kit.finish([0x2a2521,.78,0,.9]).box(x,.066,.01,.092,.075,.2,.028).box(x,.056,.125,.095,.056,.115,.025)
   loft(kit,[[.08,x,-.022,.046,.054,foot],[.14,x,-.022,.05,.056,foot,shin,.6],[.2,x,-.012,.053,.057,shin]])
 }
 kit.finish(cloth)
 loft(kit,[[.83,0,-.004,.163,.118,HIPS],[.9,0,-.004,.172,.126,HIPS],[1,0,0,.163,.121,HIPS,CHEST,.4],[1.06,0,0,.16,.12,CHEST]],14)
 kit.finish(hi)
 loft(kit,[[.985,0,0,.176,.133,HIPS,CHEST,.4],[1.06,0,0,.171,.13,CHEST],[1.18,0,.002,.178,.134,CHEST],[1.3,0,.004,.193,.14,CHEST],[1.39,0,.002,.197,.132,CHEST],[1.445,0,0,.166,.111,CHEST],[1.482,0,0,.1,.086,CHEST],[1.5,0,.002,.07,.07,CHEST]],14,true)
 // Two reflective bands. They answer the floodlights and stay dark at rest.
 kit.lamp(0xb9c0b4,lamp.steady,.22)
 loft(kit,[[1.065,0,0,.177,.136,CHEST],[1.11,0,.001,.179,.138,CHEST]],14)
 loft(kit,[[1.245,0,.003,.193,.144,CHEST],[1.285,0,.004,.196,.145,CHEST]],14)
 at(kit,HIPS).finish('basalt').box(0,.945,0,.352,.05,.262,.012).box(.172,.9,.02,.05,.13,.1,.014).box(-.178,.915,-.02,.045,.1,.12,.014)
 at(kit,CHEST)
 // Radio at the shoulder strap, filter pack between the shoulder blades.
 kit.finish('basalt').box(.088,1.335,.146,.052,.1,.03,.008).rod(.1,1.385,.15,.1,1.49,.15,.005,6)
 kit.finish([0x4b524f,.66,.05,.6]).box(0,1.29,-.166,.25,.27,.075,.026)
 kit.finish('basalt').box(0,1.155,-.16,.16,.035,.06,.01)
 kit.finish(hi).print(0,1.31,-.2045,.215,.06,print,Math.PI)
 for(const [s,arm,fore,hand] of [[1,ARM_L,FORE_L,HAND_L],[-1,ARM_R,FORE_R,HAND_R]]){
   const x=.19*s,y=.202*s
   kit.finish(cloth)
   loft(kit,[[.885,y,0,.034,.037,fore],[.92,y,0,.04,.043,fore],[1.02,y,0,.045,.049,fore],[1.1,y,-.002,.047,.05,fore,arm,.3],[1.16,y,-.003,.05,.052,fore,arm,.72],
     [1.25,x,0,.055,.059,arm],[1.36,x,0,.062,.067,arm],[1.425,x*.97,0,.06,.067,arm,CHEST,.4],[1.47,x*.8,0,.04,.05,CHEST]],10,true)
   kit.lamp(0xb9c0b4,lamp.steady,.18)
   loft(kit,[[1.215,x,0,.0565,.0585,arm],[1.25,x,0,.0575,.061,arm]],10)
   at(kit,hand).finish([0x6d5a3c,.86,0,.6]).cyl(y,.872,0,.041,.05,'y',10)
   kit.box(y,.822,.006,.034,.08,.078,.014)
   kit.push(y,.772,.016,0,-.5).box(0,0,0,.036,.055,.07,.014).pop()
   kit.rod(y-.012*s,.842,.036,y-.02*s,.797,.064,.012,6)
   if(wands){
     kit.finish('basalt').rod(y,.8,0,y,.72,.06,.016,8)
     kit.lamp(0xff7a32,lamp.wand,3).rod(y,.72,.06,y,.5,.225,.019,8).cyl(y,.49,.232,.018,.02,'y',8)
   }
 }
 at(kit,HEAD)
 if(bare){
   kit.finish([0x8c6650,.62,0,0])
   loft(kit,[[1.47,0,0,.05,.052,HEAD],[1.53,0,.008,.053,.06,HEAD],[1.56,0,.02,.062,.08,HEAD],[1.62,0,.012,.073,.094,HEAD],[1.68,0,.004,.076,.097,HEAD]],12)
   kit.finish([0x241d19,.9,0,0])
   loft(kit,[[1.645,0,-.02,.079,.088,HEAD],[1.7,0,-.004,.081,.103,HEAD],[1.745,0,-.006,.07,.088,HEAD],[1.772,0,-.008,.038,.048,HEAD]],12,true)
   kit.finish('basalt').cyl(.083,1.64,0,.031,.026,'x',12).cyl(-.083,1.64,0,.031,.026,'x',12).rod(.083,1.625,.02,.03,1.575,.1,.004,6)
   return
 }
 kit.finish('seal')
 loft(kit,[[1.47,0,0,.066,.068,HEAD],[1.53,0,.006,.072,.08,HEAD],[1.6,0,.01,.086,.1,HEAD]],12)
 kit.finish([shell,.36,0,.3])
 loft(kit,[[1.575,0,-.014,.112,.118,HEAD],[1.61,0,-.006,.121,.134,HEAD],[1.68,0,0,.123,.145,HEAD],[1.745,0,-.002,.111,.132,HEAD],[1.79,0,-.006,.081,.098,HEAD],[1.812,0,-.008,.036,.046,HEAD]],14,true)
 // Peak, hinge and a curved visor. The jaw stays inside the filter mask.
 kit.add(new T.SphereGeometry(1,16,7,Math.PI/2-1.12,2.24,1.16,.84).scale(.126,.157,.152).translate(0,1.668,.002).toNonIndexed())
 kit.finish('glass').add(new T.SphereGeometry(1,16,6,Math.PI/2-1.02,2.04,1.24,.66).scale(.1285,.157,.1555).translate(0,1.668,.002))
 kit.finish('basalt').cyl(.126,1.652,-.008,.033,.026,'x',14).cyl(-.126,1.652,-.008,.033,.026,'x',14)
 kit.box(0,1.557,.108,.086,.066,.062,.022).cyl(.047,1.545,.122,.027,.034,'z',12).cyl(-.047,1.545,.122,.027,.034,'z',12)
}

const turnTowards=(from,to,most)=>{
 const d=Math.atan2(Math.sin(to-from),Math.cos(to-from))
 return from+Math.max(-most,Math.min(most,d))
}
// A pose writes joint angles in place. Flexion forward is negative x.
const set=(f,i,x=0,y=0,z=0)=>f.joint[i].rotation.set(x,y,z)
function rest(f,time){
 const sway=Math.sin(time*.71+f.seed),breath=Math.sin(time*1.46+f.seed*2)
 f.joint[HIPS].position.set(.012*sway,.934,0)
 set(f,HIPS,0,.03*sway,.014*sway);set(f,CHEST,.035+.009*breath,0,-.016*sway);set(f,HEAD,.05,.2*Math.sin(time*.23+f.seed*3),0)
 set(f,LEG_L,-.03,0,.035-.014*sway);set(f,SHIN_L,.05);set(f,FOOT_L,-.02);set(f,LEG_R,-.05,0,-.045-.014*sway);set(f,SHIN_R,.08);set(f,FOOT_R,-.03)
 set(f,ARM_L,-.08+.012*breath,0,.1);set(f,FORE_L,-.24);set(f,HAND_L,0);set(f,ARM_R,-.06,0,-.1);set(f,FORE_R,-.28);set(f,HAND_R,0)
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
const both=(f,arm,fore,out=.06,inward=0)=>{
 set(f,ARM_L,arm,0,out);set(f,FORE_L,fore,0,-inward);set(f,ARM_R,arm,0,-out);set(f,FORE_R,fore,0,inward)
}
function sit(f,time){
 rest(f,time);f.joint[HIPS].position.set(0,.57,0)
 set(f,HIPS,-.08);set(f,CHEST,.05)
 set(f,LEG_L,-1.34,0,.1);set(f,SHIN_L,1.16);set(f,FOOT_L,.1);set(f,LEG_R,-1.34,0,-.1);set(f,SHIN_R,1.16);set(f,FOOT_R,.1)
}
function kneel(f,time){
 rest(f,time);f.joint[HIPS].position.set(0,.51,0)
 set(f,HIPS,.06);set(f,CHEST,.3+.02*Math.sin(time*.6))
 set(f,LEG_L,-1.6,0,.12);set(f,SHIN_L,1.54);set(f,FOOT_L,0);set(f,LEG_R,.16,0,-.09);set(f,SHIN_R,1.5);set(f,FOOT_R,.62)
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
const rodStops={reactS:[11.85,47.83,-2.206],reactS2:[12.06,56.83,-1.637],reactP:[-11.85,47.83,2.206],reactP2:[-12.06,56.83,1.637]}
const people=[
 {suit:0x3a4244,vest:0xb39a35,shell:0xd9d5c6,wands:true,at:[-.6,-15.2,0]},          // marshaller
 {suit:0x39443f,vest:0x2b625a,shell:0xd9d5c6,at:[29.25,47.85,Math.PI]},               // water hose
 {suit:0x514a40,vest:0x8d8f88,shell:0xc79a2f,at:[5.5,72.35,.23]},                     // gear inspection, S3
 {suit:0x39443f,vest:0x2b625a,shell:0xd9d5c6,at:[...sites.hold,.62]},                 // stores, case 351-7
 {suit:0x4b4034,vest:0xb39a35,shell:0x7d8382},                                        // tug driver
 {suit:0x514a40,vest:0xb39a35,shell:0xc79a2f},                                        // boom inspection
 {suit:0x33423f,vest:0x33423f,shell:0xd9d5c6,bare:true,at:[44.7+houseShift,1.7,-1.5,5.38]},      // berth controller
 {suit:0x45494c,vest:0x8d8f88,shell:0xb9bdb7,at:[...sites.rod,-2.4]},                 // rod cradle
 {suit:0x4b4034,vest:0x4b4034,shell:0x7d8382,bare:true,at:[51.95+houseShift,-4.6,1.5,.15]},      // fitter at the bench
 {suit:0x39443f,vest:0x2b625a,shell:0xd9d5c6,at:[-31.3,45.35,Math.PI]}                // carbon line
]
export function makeCrew(group,finish,film,track){
 const kit=fabricate(true),bones=[],rig=new T.Group()
 kit.region=finish.region
 const bone=(parent,x=0,y=0,z=0)=>{const b=new T.Bone();b.position.set(x,y,z);parent.add(b);bones.push(b);return b}
 const crew=people.map((role,i)=>{
   const root=new T.Group(),joint=[]
   rig.add(root)
   for(const [p,x,y,z] of skeleton)joint.push(bone(p<0?root:joint[p],x,y,z))
   kit.figure=i*15;dress(kit,{...role,print:kit.region.vest})
   return {root,joint,seed:i*1.73,x:0,z:0,turn:0,facing:-2.4,speed:0,run:0,leg:0,route:[],goal:''}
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
 const lever=machine(rig,hx-1.55,.56,hz+.02,k=>{k.push(hx-1.55,.56,hz+.02).finish('bright').cyl(0,0,0,.045,.08,'y',14).finish('ochre').rod(0,.03,0,0,.06,.34,.017,8).cyl(0,.061,.36,.026,.1,'z',10).pop()})
 const sock=machine(rig,46.1+houseShift,11.35,3.4,k=>{k.push(46.1+houseShift,11.35,3.4).finish('ochre').turn(0,0,0,[[.2,0],[.165,.55]],14,'z').finish('bone').turn(0,0,0,[[.165,.55],[.13,1.1]],14,'z').finish('ochre').turn(0,0,0,[[.13,1.1],[.1,1.6]],14,'z').pop()})
 tug.add(driver.root);driver.root.position.set(0,0,0)
 rig.updateMatrixWorld(true)
 const joints=new T.Skeleton(bones),mesh=new T.SkinnedMesh(kit.build(),finish.solid)
 mesh.name='Harbour crew';mesh.bind(joints,new T.Matrix4());mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.raycast=()=>{}
 group.add(rig,mesh)
 cage.add(inspector.root);inspector.root.position.set(.1,-.527,.5)
 driver.root.position.set(0,.41,-.24)
 crew.forEach((f,i)=>{const p=people[i].at;if(p){f.x=p[0];f.z=p[1];f.turn=p[2];f.root.position.set(p[0],p[3]||0,p[1]);f.root.rotation.y=p[2]}})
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
   couple(carts[0].body,s-3.57,2,7,1.2,2.1);couple(carts[1].body,s-7.37,2,8,1.2,2.1)
   sit(driver,w.time);both(driver,-.62,-.62,.1)
   driver.joint[FORE_L].rotation.y=-steer*.5;driver.joint[FORE_R].rotation.y=-steer*.5
   driver.joint[HEAD].rotation.y=drive.wait>0?.5*Math.sin(w.time*.4):steer*.7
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
   rest(inspector,w.time)
   const trace=Math.sin(w.time*.55)
   set(inspector,CHEST,.16,.14*trace);set(inspector,ARM_R,-1.32-.1*trace,.1*trace,-.08);set(inspector,FORE_R,-.38);set(inspector,ARM_L,-.7,0,.16);set(inspector,FORE_L,-.9)
 }

 function push(f){
   const amount=Math.min(1,f.speed/1.05)
   if(f.speed>.03)stride(f,f.run,amount)
   else rest(f,0)
   f.joint[CHEST].rotation.x=.08+.05*amount
   both(f,-.78,-.46,.02)
 }
 function tend(f,busy,time){
   rest(f,time)
   if(busy>0){set(f,CHEST,.17);set(f,ARM_R,-.92*busy,0,-.05);set(f,FORE_R,-.5);set(f,HEAD,.24,.12*Math.sin(time*.33))}
 }
 let signal=0
 function update(w){
   const {time,dt}=w
   haul(w);lift(w)
   // Landing: slow the descent, then cross wands and hold. Later stand easy.
   signal=w.landing?8:Math.max(0,signal-dt)
   rest(marshal,time)
   if(w.landing){
     const beat=.28*Math.sin(time*2.5)
     set(marshal,ARM_L,-.25,0,1.42+beat);set(marshal,ARM_R,-.25,0,-1.42-beat);set(marshal,FORE_L,0,0,.3+beat);set(marshal,FORE_R,0,0,-.3-beat)
   }else if(signal>0){
     const up=Math.min(1,signal,8.6-signal)
     set(marshal,ARM_L,-2.72*up,0,-.3*up+.09);set(marshal,ARM_R,-2.72*up,0,.3*up-.09);set(marshal,FORE_L,-.24);set(marshal,FORE_R,-.24)
   }
   finish.levels[lamp.wand]=signal>0?1:.1

   // One hand stays at the dead-man handle while its coupling is off its seat.
   tend(water,w.water,time);tend(carbon,w.carbon,time)
   lever.rotation.y=w.water*.5*Math.PI
   kneel(gear,time)
   set(gear,ARM_R,-1.08+.06*Math.sin(time*.8),0,-.05);set(gear,FORE_R,-.42);set(gear,ARM_L,-.92,0,.1);set(gear,FORE_L,-.95);set(gear,HEAD,.1,.1*Math.sin(time*.4))

   // Case 351-7 waits behind the line until the boarding platform is proved
   // down, then stops short of its edge and leaves the bow side open.
   const call=w.lift?'lift':'hold'
   if(runner.goal!==call){runner.goal=call;walkTo(runner,...sites[call])}
   advance(runner,dt,.62);push(runner)
   if(rodder.goal!==w.door){
     const stop=rodStops[w.door],from=rodder.x<0?-1:1,to=stop?Math.sign(stop[0]):1,hub=[sites.rod[0]-1.3,56.5]
     const [x,z,facing]=stop||[...sites.rod,-2.4]
     rodder.goal=w.door;rodder.facing=facing
     if(from===to)walkTo(rodder,hub[0]*to,hub[1],x,z)
     else walkTo(rodder,hub[0]*from,hub[1],hub[0]*to,hub[1],x,z)
   }
   advance(rodder,dt,rodder.facing,1.28);push(rodder)
   finish.levels[lamp.rod]=w.door?.14+.86*Math.max(0,Math.sin(time*6.1))**3:.04

   rest(controller,time);set(controller,ARM_R,-.72,0,-.06);set(controller,FORE_R,-.9);set(controller,ARM_L,-.5,0,.1);set(controller,FORE_L,-.7)
   rest(fitter,time);const turn=Math.sin(time*1.9)
   set(fitter,CHEST,.24);set(fitter,ARM_L,-.72,0,.05);set(fitter,FORE_L,-.72);set(fitter,ARM_R,-.66,.1*turn,-.08);set(fitter,FORE_R,-.78+.12*turn)
   const gust=Math.sin(time*.37)+.6*Math.sin(time*.93)
   sock.rotation.y=.62+.16*gust;sock.rotation.x=.3-.1*gust
   for(let i=0;i<grounded.length;i++){const f=grounded[i];blot(i,f.x,f.z,f.turn,.42,f===gear?.56:.36)}
   blot(9,runner.x+.96*Math.sin(runner.turn),runner.z+.96*Math.cos(runner.turn),runner.turn,.46,.66)
   blot(10,rodder.x+.96*Math.sin(rodder.turn),rodder.z+.96*Math.cos(rodder.turn),rodder.turn,.46,.66)
   blots.instanceMatrix.needsUpdate=true
 }
 return {update,traffic,dispose(){mesh.geometry.dispose();joints.dispose();blots.geometry.dispose();blots.dispose()}}
}
