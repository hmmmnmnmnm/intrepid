// Service trim for the jacket anchors. Millimetres: x right, y up, z toward the user.
const iron=0x3c4448,anod=0x697378,steel=0x989892,satin=0xb9b6aa,black=0x111516,shadow=0x080c0e
// As-built circuit colours, bottom lane to top: ochre, trace, blue, oxide.
const lanes=[0xcf8a3a,0x38b8dc,0x2a7fc0,0xa3553a]

export function cartridge(name,die,width=520){
 const {plate:P,round:C,wire:W,screw:S,build}=die()
 if(name==='loom'){
   const cut=270*(1-width/520)
   // One folded pan closes over the old bars, end clamps and keeper; its face is z=20.4.
   P(0,32.5,20.4,540-2*cut,283,34.4,iron,7)
   // Each lane carries two gasketed snap covers with a pressed bead; the outer
   // end of the raised land is a separate cap anodised in the lane colour.
   lanes.forEach((hue,j)=>{for(const s of [-1,1]){
     const y=j*65-65
     P(s*(126.5-cut/2),y,21.2,217-cut,62,1.2,shadow)
     P(s*(126.5-cut/2),y,22.4,215-cut,60,2.2,anod,2)
     P(s*(120.5-cut/2),y,23.6,197-cut,42,1.6,anod,1.5)
     P(s*(120.5-cut/2),y,23.95,160-cut,4,.7,anod,1.2)
     P(s*(225-cut),y,23.6,8,42,1.6,hue,1.5)
   }})
   // Clamp bars sit below the covers at both ends and over the keeper, screwed down between lanes.
   for(const x of [cut-251,0,251-cut]){
     P(x,32.5,21.4,30,277,1.6,steel,3)
     for(let k=0;k<5;k++)S(x,k*65-97.5,21.5,3.5)
   }
   return build()
 }
 // Coolant coupling: bolted flange, line-colour collar, threaded neck around a recessed valve face.
 const disc=(r,z0,z1,c,s=48,e=.5)=>{C(0,0,(z0+z1-e)/2,r,z1-z0-e,c,s);C(0,0,z1-e/2,r-e,e,c,s,'z',r)}
 // Rings overlap one span past a full turn so the seam at six o'clock stays buried.
 const ring=(R,z,r,c,k)=>W(Array.from({length:19},(_,i)=>{const a=(i-5)*Math.PI/8;return [R*Math.cos(a),R*Math.sin(a),z]}),r,c,k,6)
 disc(94.5,-12.6,-2.4,anod,48,.6)
 for(let i=0;i<8;i++){const a=(i+.5)*Math.PI/4;S(83*Math.cos(a),83*Math.sin(a),-2.3,3.4)}
 disc(67,-2.6,-1.5,name==='aqua'?0x4fc3d6:0xe3a143)
 disc(62,-2,1.4,steel,48,.6)
 for(const z of [2.9,5.1,7.3])ring(48,z,1.6,steel,54)   // thread crests, rim at z=8.9
 P(0,51.5,7.4,8,6,6.2,steel,1)                          // polarising key at twelve o'clock
 C(0,0,1.7,46.8,.9,shadow,48)                           // seal channel floor, 6.8 below the rim
 disc(31,2,4.6,steel,40)
 ring(24.5,4.8,1.2,black,36)                            // face O-ring, half seated
 disc(16,4.4,5.5,satin,32,.4)                           // flush poppet
 return build()
}
