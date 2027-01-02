// Service trim for the jacket anchors. Millimetres: x right, y up, z toward the user.
const iron=0x3c4448,anod=0x697378,steel=0x989892,satin=0xb9b6aa,black=0x111516,shadow=0x080c0e
// As-built circuit colours, bottom lane to top: ochre, trace, blue, oxide.
const lanes=[0xcf8a3a,0x38b8dc,0x2a7fc0,0xa3553a]
const tagged=0xcfcbb8,fresh=0x7d878c,lanyard=0x8c8e89

// A fitting may carry a service variant after '#'. Nought is the as-built
// part. Along a run the others record what maintenance leaves behind: a
// patch lead between two lanes, a replaced cover under its inspection tag,
// a spare lane closed by plain blanks, a capped port or a wired flange.
// Lane colours, clamp bars and the coupling faces keep their places.
export function cartridge(name,die,width=520){
 const {plate:P,round:C,wire:W,screw:S,build}=die()
 const [kind,mark]=name.split('#'),variant=+mark||0
 if(kind==='loom'){
   const cut=270*(1-width/520),mid=126.5-cut/2,span=215-cut
   // One folded pan closes over the old bars, end clamps and keeper; its face is z=20.4.
   P(0,32.5,20.4,540-2*cut,283,34.4,iron,7)
   // Each lane carries two gasketed snap covers with a pressed bead; the outer
   // end of the raised land is a separate cap anodised in the lane colour.
   lanes.forEach((hue,j)=>{for(const s of [-1,1]){
     const y=j*65-65,tone=variant===2&&j===1&&s<0?fresh:anod
     P(s*mid,y,21.2,span+2,62,1.2,shadow)
     P(s*mid,y,22.4,span,60,2.2,tone,2)
     if(variant===3&&j===2){
       // Unpopulated lane: a plain blank on four screws in place of the snap cover.
       for(const e of [-1,1])for(const t of [-1,1])S(s*mid+e*(span/2-9),y+t*21,22.4,2.4)
     }else{
       P(s*(120.5-cut/2),y,23.6,197-cut,42,1.6,tone,1.5)
       P(s*(120.5-cut/2),y,23.95,160-cut,4,.7,tone,1.2)
       // Slotted quarter-turn stud at the inboard end of the land.
       C(s*30,y,24.1,3.4,1,steel,16);P(s*30,y,24.75,5,1,.3,shadow)
     }
     P(s*(225-cut),y,23.6,8,42,1.6,hue,1.5)
   }})
   // Clamp bars sit below the covers at both ends and over the keeper, screwed down between lanes.
   for(const x of [cut-251,0,251-cut]){
     P(x,32.5,21.4,30,277,1.6,steel,3)
     for(let k=0;k<5;k++)S(x,k*65-97.5,21.5,3.5)
   }
   if(variant===1){
     // Patch lead from lane 2 down to lane 0, glanded through both covers and saddled where it crosses lane 1.
     const x=64
     for(const y of [65,-65]){C(x,y,24.6,7,2,black,16);C(x,y,26.4,4.6,3.2,satin,12)}
     W([[x,65,26],[x,63,34],[x+5,50,38.5],[x+12,20,39],[x+14,-20,39],[x+8,-50,38.5],[x,-63,34],[x,-65,26]],3.2,0x232528,22,8)
     C(x+13.5,0,30,2,12.8,steel,8);P(x+13.5,0,43.4,5,11,1.6,steel,1)
   }else if(variant===2){
     // Inspection tag wired to the keeper, beside the cover that was changed.
     P(3,13,23.4,20,30,.8,tagged,2)
     W([[0,32.5,23.95],[1.2,30,24.5],[3,27.4,23.6]],.5,lanyard,4,4)
     for(let i=0;i<3;i++)P(3,17-i*6,23.5,13,.7,.1,shadow)
   }
   return build()
 }
 // Coolant coupling: bolted flange, line-colour collar, threaded neck around a recessed valve face.
 const disc=(r,z0,z1,c,s=48,e=.5)=>{C(0,0,(z0+z1-e)/2,r,z1-z0-e,c,s);C(0,0,z1-e/2,r-e,e,c,s,'z',r)}
 // Rings overlap one span past a full turn so the seam at six o'clock stays buried.
 const ring=(R,z,r,c,k)=>W(Array.from({length:19},(_,i)=>{const a=(i-5)*Math.PI/8;return [R*Math.cos(a),R*Math.sin(a),z]}),r,c,k,6)
 const bolt=i=>{const a=(i+.5)*Math.PI/4;return [83*Math.cos(a),83*Math.sin(a)]}
 disc(94.5,-12.6,-2.4,anod,48,.6)
 for(let i=0;i<8;i++)S(...bolt(i),-2.3,3.4)
 disc(67,-2.6,-1.5,kind==='aqua'?0x4fc3d6:0xe3a143)
 disc(62,-2,1.4,steel,48,.6)
 for(const z of [2.9,5.1,7.3])ring(48,z,1.6,steel,54)   // thread crests, rim at z=8.9
 P(0,51.5,7.4,8,6,6.2,steel,1)                          // polarising key at twelve o'clock
 C(0,0,1.7,46.8,.9,shadow,48)                           // seal channel floor, 6.8 below the rim
 disc(31,2,4.6,steel,40)
 ring(24.5,4.8,1.2,black,36)                            // face O-ring, half seated
 disc(16,4.4,5.5,satin,32,.4)                           // flush poppet
 if(variant===1){
   // Blanking cap run down over the threads, kept by a lanyard on a flange bolt. The collar stays in view.
   disc(53,6.4,15.4,0x2a2d2f,48,.9)
   for(let j=0;j<24;j++){const a=j*Math.PI/12;C(53.3*Math.cos(a),53.3*Math.sin(a),10.8,1.5,8,black,6)}
   disc(30,15.2,16.8,anod,32,.5)
   const [u,v]=bolt(6)
   W([[37,-38,12],[41,-52,9],[37,-66,4],[u,v,.6]],.9,lanyard,8,5)
   C(u,v,.5,4.4,.7,steel,12)
 }else if(variant===2){
   // Flange bolts wired after torque, with the inspection tag that goes with it.
   W(Array.from({length:9},(_,i)=>{const [u,v]=bolt(i);return [u,v,.6]}),.5,satin,40,4)
   const [u,v]=bolt(5)
   P(u,v-13,-1.4,17,24,.8,tagged,2)
   W([[u,v,.6],[u+1,v-3,1],[u,v-5,-1.2]],.45,lanyard,4,4)
 }
 return build()
}
