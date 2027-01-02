// Fixed galley hardware. Dimensions follow the appliance faces in cabin_kit,
// habitat and habitation. Plate Z is the finished surface in millimetres.
// The labels, moving water, controls, glass and their pick targets stay native.
import * as T from 'three'
import {die} from './cabinet.js'
import {cutters,stow,weld} from './berth-fittings.js'

const steel=0xbfc1bd, satin=0x8c938f, enamel=0xd0cbbc, iron=0x434b50,
      black=0x181e21, gap=0x080d10, trim=0x696f72, grip=0x293135

function stud(q,x,y,z){
 q.round(x,y,z,4.5,1.6,satin,10,'z',5.3)
 q.round(x,y,z+.93,2.1,.35,black,6)
}

// Folded blades with a dark back, return flange and a narrow bright edge.
function grille(q,x,y,z,w,h,count){
 const P=q.plate
 P(x,y,z,w,h,8,iron,4,1)
 P(x,y,z+1,w-10,h-6,3,gap,2)
 for(let i=0;i<count;i++){
  const v=y+(i-(count-1)/2)*(h-5)/count
  P(x,v,z+6,w-14,2.8,5.8,trim)
  P(x,v+.9,z+6.6,w-14,1.2,1.5,steel)
 }
 for(const d of [-1,1])P(x+d*(w/2-3),y,z+7,3,h-4,9,satin)
}

function locker(q){
 // D1 datum on the steel door casing. The door seal is 544 x 437.
 const P=q.plate,C=q.round
 for(const d of [-1,1]){
  const x=d*295
  P(x,1248,5,44,435,13,gap,8,2)
  P(x,1248,14,39,430,11,enamel,6,2)
  P(x+11*d,1248,19,8,414,7,satin,2)
  P(x,1248,16,12,142,3,iron,3)
  for(const y of [1048,1448])stud(q,x,y,14)
  // Side returns of the stainless glass carrier, clear of the door pull.
  P(5+d*219,1280,49,13,143,27,iron,4,1.3)
  P(5+d*218,1280,66,8,133,19,satin,2)
  for(const y of [1116,1380]){
   if(d<0){
    // Pair of split knuckle hinges, vertical pin and turned ends.
    P(-286,y,34,34,78,23,trim,5,1.4)
    P(-267,y,39,42,37,14,satin,3)
    C(-282,y,43,6,85,trim,12,'y')
    for(const j of [-1,1])C(-282,y+29*j,43,10,19,steel,16,'y')
    C(-282,y,43,10,34,satin,16,'y')
    stud(q,-254,y,39)
   }else{
    P(294,y,23,34,86,11,trim,4)
    P(289,y,31,36,44,10,black,4)
    P(280,y,37,47,23,8,steel,3)
    P(275,y,39,24,4,3,iron)
    for(const e of [-1,1])stud(q,294,y+31*e,23)
   }
  }
  // Separate intake and discharge plenums, with a centre web.
  for(const y of [991,1505]){
   if(d<0)P(0,y,8,506,50,18,satin,7,1.6)
   grille(q,112*d,y,12,211,38,4)
   stud(q,236*d,y,8)
  }
 }
}

// Three overhead stores. The shock cords, cans and shelf lips are clear.
function stores(q){
 const P=q.plate
 for(const u of [51,634,1217]){
  const x=102-u
  P(x,1780,71,524,54,10,satin,5,1)
  P(x,1780,73,489,40,4,iron,3)
  grille(q,x,1780,76,401,30,3)
  for(const d of [-1,1]){
   P(x+d*233,1780,77,14,39,7,steel,2)
   stud(q,x+d*233,1780,77)
   // Shallow corner shoes on the drawer carcass below the name slips.
   for(const h of [229,480]){
    P(x+d*247,h-19,168,16,139,11,trim,4)
    P(x+d*247,h-19,170,6,88,3,black)
   }
  }
 }
 // Steel front edge lets the exposed timber stay clear of the table hinge.
 const mid=-541
 P(mid,900,181,1710,21,7,iron,3)
 P(mid,903,184,1704,11,5,steel,2)
 for(const d of [-1,1])for(const x of [275,813])stud(q,mid+d*x,903,184)
}

function pantry(q){
 // D3 datum at the middle heater. The dispenser at left has a narrower
 // landing to leave the pump flask handle clear.
 const P=q.plate,C=q.round
 for(const x of [-813,0,813]){
  const tea=x<0
  for(const sign of [-1,1]){
   const u=x+sign*353
   const low=tea&&sign<0?1290:1070, high=1762, y=(low+high)/2
   P(u,y,95,53,high-low,80,iron,11,2.5)
   P(u,y,108,45,high-low-8,18,enamel,8,2)
   P(u+sign*14,y,112,7,high-low-35,12,satin,2)
   P(u-sign*3,y,111,13,high-low-193,6,black,4)
   P(u-sign*3,y,116,7,high-low-220,7,satin,3)
   for(const h of [low+38,high-38]){
    P(u,h,120,43,48,15,trim,5,1.5)
    for(const j of [-1,1])stud(q,u+11*j,h,120)
   }
   // Bolted feet above the pass, inside the bounds of the wall boxes.
   P(x+sign*249,996,35,112,37,187,grip,6)
   P(x+sign*249,993,39,114,12,191,satin,3)
   // Drawer guides lie outside the swept grip and the four heater keys.
   if(!tea){
    const a=x+sign*276
    P(a,1092,165,54,79,13,iron,5)
    P(a,1092,171,38,74,10,satin,3)
    C(a,1092,173,12,8,black,16)
    C(a,1092,178,8,4,steel,8)
    P(a,1092,181,2.8,11,2,trim)
   }
   // Retainers at the outer ends of the two open plate racks.
   for(const h of [230,504]){
    P(x+sign*343,h,229,25,103,15,trim,3)
    P(x+sign*343,h,236,17,63,9,steel,3)
    stud(q,x+sign*343,h,236)
   }
  }
  if(!tea){
   P(x,1730,127,622,43,81,trim,7)
   for(const d of [-1,1])grille(q,x+d*146,1730,131,282,31,3)
   P(x,1292,152,577,19,90,black,3)
   grille(q,x,1292,157,573,20,2)
  }else{
   // Split guard around the nozzle. The centre stream falls between the ears.
   for(const d of [-1,1]){
    P(x+d*226,1380,121,67,248,11,satin,6)
    P(x+d*253,1380,149,13,239,31,steel,4)
   }
   P(x,1192,263,401,34,10,trim,5)
   grille(q,x,1192,268,355,24,2)
  }
  // Each shelf's metal lip stops well short of the backlit title.
  grille(q,x+104,777,226,392,52,5)
 }
 // Removable fan cover on the exposed right side of warmer B.
 const side=813+373
 P(side+1,1410,-51,6,641,284,black,2)
 P(side+5,1410,-57,7,629,272,satin,3)
 P(side+9,1410,-70,5,568,246,trim)
 for(const y of [1223,1597]){
  P(side+12,y,-89,4,156,208,gap)
  for(let i=-5;i<=5;i++){
   P(side+17,y+13*i,-94,8,5,198,iron)
   P(side+18,y+13*i+2,-94,2,2,198,steel)
  }
 }
 for(const y of [1110,1710])for(const z of [-77,-309]){
  C(side+9,y,z,5,3,steel,10,'x')
  C(side+11,y,z,2,2,black,6,'x')
 }
}

// ------------------------------------------------------------ cook's own kit
// Nothing below is an appliance, a store or a load. q cuts bright metal into
// the hardware mesh. S cuts cloth, hide, ash and food for the shared stowage
// meshes, where a part is white and its material gives the colour.
const WHITE=0xffffff,bright=0xf3f3f0

// The slats between the hot locker and the recipe carry a short rail: ladle,
// turner and the oven mitt. The board hangs between the recipe and the water
// reading. Wall frame as the locker: x forward, y up, z out from the casing.
// Everything ends above the canister lids and clear of the tap and its levers.
function cookware(q,S){
 const wall=-408.5,M=S('metal')
 q.round(-467,1592,wall+22,4.5,250,bright,12,'x')
 for(const x of [-350,-584]){
  q.round(x,1592,wall+11,5,22,steel,10)
  q.round(x,1592,wall+1.5,11,3,steel,14)
 }
 for(const x of [-368,-452,-548])q.wire([[x,1598,wall+22],[x,1603,wall+26],[x,1597,wall+31],[x,1580,wall+30],[x,1568,wall+27]],1.6,bright,8,6)
 // Ladle. A flat shank, and a spun bowl that faces the cook.
 M.band([[-368,1570,wall+27],[-368,1556,wall+24],[-368,1440,wall+18],[-368,1352,wall+17],[-368,1338,wall+30]],13,2.4)
 M.lathe(-368,1298,wall+8,[[0,2],[5,24],[16,36],[30,41],[31.5,41],[31.5,38.5],[18,33.5],[8,22],[5.5,2]],20)
 // Slotted turner.
 M.band([[-452,1570,wall+27],[-452,1556,wall+24],[-452,1425,wall+17],[-452,1390,wall+15.5]],15,2.6)
 q.plate(-452,1335,wall+16,70,112,1.8,bright,7)
 for(const k of [-1,0,1])q.plate(-452+k*18,1335,wall+16.5,6.5,70,1,gap,3)
 // Quilted mitt by its cuff loop, thumb side to the wall.
 const quilt=(u,v)=>2.2*Math.sin(.11*u+.09*v)*Math.sin(.11*u-.09*v)
 S('blanket.ochre').slab(-548,1392,wall+4,116,250,26,.04,{square:.62,lump:quilt})
 S('leather.tan').slab(-548,1504,wall+3,120,38,29,.04,{square:.62})
 S('leather.tan').tube([[-548,1520,wall+17],[-555,1546,wall+22],[-548,1568,wall+27],[-541,1546,wall+22],[-548,1520,wall+17]],2.4,6)
 // Ash board on a peg by a hide loop.
 S('oat.ash').plate(-898,1400,wall+18,168,286,14,WHITE,20,2)
 q.round(-898,1574,wall+10,4,20,bright,10)
 S('leather.tan').tube([[-906,1536,wall+19],[-909,1558,wall+16],[-898,1577,wall+14],[-887,1558,wall+16],[-890,1536,wall+19]],2.2,6)
}

// Table frame: x inboard, y forward, z up from the top, at the empty place
// opposite Costa's tray. Root for the pot, half of it diced. The board sits
// on a wrung cloth, which is how it stays where it was put.
function prep(q,S){
 const C=S('carrot.fresh'),top=20
 S('linen.cream').slab(0,0,0,286,174,5,.02)
 S('oat.ash').plate(0,0,top,260,150,16,WHITE,14,2)
 C.lathe(-118,48,top+12.5,[[0,2],[4,11],[30,13],[92,10.5],[142,6],[166,2.5],[171,.4]],14,{axis:'x'})
 S('leather.tan').lathe(-125,48,top+12.5,[[0,2],[4,5],[7,6.5]],8,{axis:'x'})
 C.lathe(-112,-38,top+11,[[0,1],[3,10],[26,11.5],[64,10.5],[66,1]],14,{axis:'x'})
 for(let i=0;i<6;i++)C.lathe(-26+19*i,-38+5*Math.sin(2.3*i),top,[[0,.5],[.2,10-.35*i],[3.6,10-.35*i],[3.8,.5]],12)
 // Paring knife, laid down with its edge away from the hand.
 q.plate(72,8,top+1.8,104,19,1.8,bright,3)
 q.plate(-26,8,top+11,84,19,11,black,5)
 // What is already cut waits in a bowl on a landing ring.
 q.round(196,8,2,36,4,iron,24)
 S('ice.enamel').lathe(196,8,2,[[0,24],[2,29],[7,31],[30,52],[45,60],[47,60],[47,57],[32,49],[10,27],[8,2]],24)
 C.lathe(196,8,2,[[30,46],[34,36],[37,18],[38,1]],16)
}

// A cloth folded in three, z up, w across and l long. The length lies fore
// and aft, or along x when `athwart`. One stripe is woven in near an end.
function cloth(S,w,l,athwart=false){
 const L=S('linen.cream'),wave=k=>(u,v)=>1.2*Math.sin(.07*(athwart?u:v)+k)
 if(athwart){
  L.slab(0,0,0,l,w,9,.03,{lump:wave(0)})
  L.slab(-5,3,7,l-14,w-6,8,-.02,{lump:wave(1)})
  S('blanket.ochre').plate(l*.3,3,16.8,13,w-12,1.8,WHITE,2)
 }else{
  L.slab(0,0,0,w,l,9,.03,{lump:wave(0)})
  L.slab(3,-5,7,w-6,l-14,8,-.02,{lump:wave(1)})
  S('blanket.ochre').plate(3,l*.3,16.8,w-12,13,1.8,WHITE,2)
 }
}

export function fitGalley(hull,spec){
 function mount(key,system,parts){
  const root=hull.children.find(o=>o.name===key&&spec.groups[o.name]?.system===system)
  const name='galley hardware • '+system
  if(!root||root.getObjectByName(name))return
  if(root.matrixAutoUpdate)root.updateMatrix()
  const home=root.matrix.clone().invert(),hard=[],soft=new Map()
  for(const [frame,make] of parts){
   const q=die(),S=cutters(),m=home.clone().multiply(frame)
   make(q,S)
   const g=q.build()
   if(g.attributes.position.count)hard.push(g.applyMatrix4(m))
   else g.dispose()
   S.each((k,part)=>{
    part.applyMatrix4(m)
    if(k==='metal')hard.push(part)
    else{
     if(!soft.has(k))soft.set(k,[])
     soft.get(k).push(part)
    }
   })
  }
  const mesh=new T.Mesh(weld(hard),new T.MeshStandardMaterial({vertexColors:true,metalness:.48,roughness:.39}))
  mesh.name=mesh.material.name=name
  const sample=root.children.find(o=>o.isMesh)
  if(sample){
   mesh.layers.mask=sample.layers.mask
   mesh.castShadow=sample.castShadow
   mesh.receiveShadow=sample.receiveShadow
  }
  root.add(mesh)
  stow(root,sample,soft)
 }
 // Level frame for things that lie on a top: x inboard, y forward, z up.
 const flat=(x,h,s,deck)=>new T.Matrix4().set(1,0,0,x, 0,0,1,deck+h, 0,-1,0,s, 0,0,0,1)
 const upper=spec.levels.upper.deck
 mount('inside_86','deck',[
  [new T.Matrix4().set(0,0,1,-7.082,0,1,0,spec.deck,-1,0,0,38.102,0,0,0,1),(q,S)=>{locker(q);stores(q);cookware(q,S)}],
  [flat(-6.47,.828,38.21,spec.deck),prep],
  // Wiping cloth on the counter strip inboard of the spill bowl.
  [flat(-6.972,.928,39.12,spec.deck),(q,S)=>cloth(S,78,210)]])
 mount('inside_87','upper',[
  [new T.Matrix4().makeTranslation(-6.312,upper,35.924),q=>pantry(q)],
  // Tea towel on the pass beside the first warmer, below every key and pull.
  [flat(-6.552,.978,36.149,upper),(q,S)=>cloth(S,86,200,true)]])
}
