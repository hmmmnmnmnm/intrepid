// Fixed galley hardware. Dimensions follow the appliance faces in cabin_kit,
// habitat and habitation. Plate Z is the finished surface in millimetres.
// The labels, moving water, controls, glass and their pick targets stay native.
import * as T from 'three'
import {die} from './cabinet.js'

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

export function fitGalley(hull,spec){
 function mount(key,system,frame,make){
  const root=hull.children.find(o=>o.name===key&&spec.groups[o.name]?.system===system)
  const name='galley hardware • '+system
  if(!root||root.getObjectByName(name))return
  const q=die()
  make(q)
  const geo=q.build()
  if(root.matrixAutoUpdate)root.updateMatrix()
  geo.applyMatrix4(root.matrix.clone().invert().multiply(frame))
  geo.computeBoundingBox()
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,metalness:.48,roughness:.39}))
  mesh.name=mesh.material.name=name
  const sample=root.children.find(o=>o.isMesh)
  if(sample){
   mesh.layers.mask=sample.layers.mask
   mesh.castShadow=sample.castShadow
   mesh.receiveShadow=sample.receiveShadow
  }
  root.add(mesh)
 }
 mount('inside_86','deck',new T.Matrix4().set(0,0,1,-7.082,0,1,0,spec.deck,-1,0,0,38.102,0,0,0,1),q=>{locker(q);stores(q)})
 mount('inside_87','upper',new T.Matrix4().makeTranslation(-6.312,spec.levels.upper.deck,35.924),pantry)
}
