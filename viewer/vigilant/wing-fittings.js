// Recess frames at the twelve wing switch packs. The four flashings end
// outside each moving key and its pick region, even on the narrow desks.
import * as T from 'three'
import {bridgeControls} from './bridge-layout.js'
import {die} from './cabinet.js'

const bezel=0x333637,edge=0x858780,liner=0x181b1c,aluminium=0xb2b2a4
function socket(w,h,guarded){
 const {plate:P,round:C,build}=die()
 const x=w+2.2,y=h+2.2
 for(const q of [-1,1]){
   // Raised sill, face gasket, fine inner land and socket-screw returns.
   const z=guarded?1.35:1
   P(x*q,0,.65,3.6,2*y+4,1,liner,1)
   P(x*q,0,z,3.0,2*y+3.1,.72,bezel,.85)
   P((x-1.1)*q,0,z+.2,.44,2*y-4,.22,edge)
   P(0,y*q,.65,2*x-3.6,3.6,1,liner)
   P(0,y*q,z,2*x-3.0,3.0,.71,bezel)
   P(0,(y-1.1)*q,z+.2,2*x-3,.44,.22,edge)
   for(const d of [-1,1]){
     C(x*q,y*d,z+.2,1.6,.44,liner,16)
     C(x*q,y*d,z+.56,1.27,.46,aluminium,16)
     C(x*q,y*d,z+.81,.74,.16,liner,6)
   }
   if(guarded){
     for(let j=0;j<5;j++)P((j-2)*3.4,y*q,z+.23,1.9,2.4,.21,0xc8924c,.2)
   }
 }
 return build()
}

export function fitWings(hull,spec){
 const root=hull.children.find(o=>spec.groups[o.name]?.system==='consoles')
 const stock=new T.MeshStandardMaterial({vertexColors:true,metalness:.48,roughness:.39})
 stock.name='Deck | switchplate'
 const dies=new Map()
 for(const b of bridgeControls){
   if(!['left','right'].includes(b.area))continue
   const dial=bridgeControls.find(k=>k.seat===b.seat&&k.area===b.area&&k.kind==='dial')
   const {point:[x,,z],w,d,c,s}=b
   const key=b===dial?'dial':w+' '+d
   if(!dies.has(key))dies.set(key,b===dial?dialPlate():socket(w*1000,d*1000,b.label==='RELEASE'))
   const part=new T.Mesh(dies.get(key),stock)
   part.name=(b===dial?'Dial plate / ':'Bezel / ')+b.id
   part.userData.passive=true
   part.position.set(x,dial.point[1]-.0172,z)
   part.rotation.set(-Math.PI/2,Math.atan2(s,c),0,'YXZ')
   part.matrixAutoUpdate=false;part.updateMatrix()
   root.add(part)
   if(b===dial){
     const strip=new T.Mesh(lampStrip(b),stock)
     strip.name='Lamp strip / '+b.id
     strip.userData.passive=true
     strip.matrixAutoUpdate=false
     strip.matrix.copy(part.matrix)
     root.add(strip)
   }
 }
}

// The countersunk plate slips under the GLB's 0.9 mm-high printed scale.
// Index ring, stop pins, dial and pointer retain their surveyed centres.
function dialPlate(){
 const {plate:P,round:C,build}=die()
 const finish=0x373b3d
 for(const x of [-43,43]){
   for(const y of [-51,43]){
     C(x,y,.5,2.5,.4,liner,16)
     C(x,y,.82,2.03,.32,aluminium,16)
     C(x,y,1.04,1.01,.16,liner,6)
   }
 }
 for(const q of [-1,1]){
   P(48*q,-4,.59,.44,78,.15,edge)
   if(q>0)P(0,-56,.59,76,.46,.15,edge)
   if(q>0)P(0,48,.59,72,.46,.15,edge)
   P(35*q,-48,.57,7,.5,.14,edge)
   for(let j=0;j<6;j++)P(q*(22+j*2.5),-33,.59,1,2,.16,liner)
 }
 P(0,-48,.57,58,11,.16,0x181c1f,1.2)
 const shape=new T.Shape()
 const outline=[[-50,41],[-41,50],[41,50],[50,41],[50,-52],[44,-58],[-44,-58],[-50,-52]]
 outline.forEach(([x,y],j)=>j?shape.lineTo(x,y):shape.moveTo(x,y))
 shape.closePath()
 const hole=new T.Path()
 hole.absarc(0,0,33.8,0,Math.PI*2,false)
 shape.holes.push(hole)
 const rim=new T.ExtrudeGeometry(shape,{steps:1,depth:.26,bevelThickness:.12,bevelSize:.12,bevelSegments:1,curveSegments:32})
 rim.translate(0,0,.12);rim.scale(.001,.001,.001)
 const fix=build(),out=new T.BufferGeometry()
 const tint=new T.Color(finish).toArray()
 for(const a of ['position','normal','color']){
   const data=fix.attributes[a].array,size=rim.attributes.position.count*3
   const attr=new Float32Array(data.length+size)
   attr.set(data)
   if(a==='color')for(let i=data.length;i<attr.length;i+=3)attr.set(tint,i)
   else attr.set(rim.attributes[a].array,data.length)
   out.setAttribute(a,new T.BufferAttribute(attr,3))
 }
 rim.dispose();fix.dispose()
 return out
}

// Fixed metal card under the three separate PWR / ACT / CAUT lenses.
// The inspection screws are outside the retracted warning lamp's stroke.
function lampStrip(a){
 const {plate:P,round:C,build}=die()
 const q=a.area==='left'?-1:1
 const x=q*(['captain','navigation'].includes(a.seat)?200.8:173.35)
 P(x-5*q,-77,.48,26.4,49,.69,liner,2.8)
 P(x-5*q,-77,.65,25.8,48,.33,0x434748,2.6)
 for(const v of [-1,1]){
   P(x-5*q,-77+v*8,.75,21,.45,.18,liner)
   C(x+5*q,-77+v*21,.85,1.47,.41,aluminium,10)
   C(x+5*q,-77+v*21,1.09,.82,.18,liner,6)
 }
 for(const y of [-61,-77,-93])for(const v of [-1,1]){
   P(x,y+v*3.45,1.67,12.55,.86,1.06,0x26292b)
   P(x,y+v*3.25,1.78,11.6,.27,.17,edge)
   P(x+v*6.32,y,1.67,.80,7.7,1.06,0x26292b)
 }
 return build()
}
