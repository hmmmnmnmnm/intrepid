// Berth access ladders, lee rails and boarding sills for racks 01 to 06.
// Built in millimetres like the cabinet family and merged into two meshes.
// Rung heights, post stations, the ladder footprint and everything bound to
// the viewer stay where they were. Nothing here crosses the shutter leaves:
// every standoff lands on a rim face or the top header, outside their travel.
import * as T from 'three'
import {die} from './cabinet.js'

const alu=0xc1c3bf,slot=0x737a7d,inox=0xcfd1cd,gun=0x4b5155,fix=0x9b9d99,shade=0x0b0e10,
      poly=0x1b1e20,rub=0x121415,grip=0x2b3033,mark=0xc98531
const TIERS=[.10,.964,1.828]

// The tube ladder, its standoffs, the pipe lee rails and their stubs, as |X|,
// station and height above the deck. Stop short of the adjacent sole bolt
// at 36.7344 m and catch the full 28.8 mm radius of each original cap.
function legacy(){
 const b=[[6.38,6.468,36.285,36.7335,-.005,2.64],
          [6.41,6.553,36.29,36.742,.295,.371],[6.41,6.553,36.29,36.742,2.561,2.637]]
 for(const h of TIERS)b.push(
  [6.553,6.62,36.43,37.36,h+.105,h+.33],
  [6.52,6.62,36.45,36.53,h-.012,h+.30],[6.545,6.62,37.275,37.345,h-.012,h+.30],
  [6.52,6.632,36.466,36.508,h-.004,h+.036],[6.52,6.632,37.286,37.328,h-.004,h+.036])
 return b
}

// Collapse every triangle or edge that lies wholly inside one legacy volume.
// Counts, groups and node names are untouched, so nothing bound can move.
function strip(hull,deck){
 const gone=legacy(),m=new T.Matrix4(),v=new T.Vector3(),box=new T.Box3()
 const zone=new T.Box3(new T.Vector3(-6.64,deck-.02,36.27),new T.Vector3(6.64,deck+2.65,37.37))
 hull.updateWorldMatrix(true,true)
 const inv=hull.matrixWorld.clone().invert()
 hull.traverse(o=>{
  const g=o.geometry,p=g&&g.attributes&&g.attributes.position
  const step=o.isMesh?3:o.isLineSegments?2:0
  if(!p||!step||o.isInstancedMesh||o.isSkinnedMesh||o.isBatchedMesh)return
  if(!/^Deck \| (steel|ochre|rubber|frame)$/.test(o.material?.name))return
  m.multiplyMatrices(inv,o.matrixWorld)
  if(!g.boundingBox)g.computeBoundingBox()
  if(!box.copy(g.boundingBox).applyMatrix4(m).intersectsBox(zone))return
  const n=p.count,tag=new Uint32Array(n)
  let any=0,cut=0
  for(let i=0;i<n;i++){
   v.fromBufferAttribute(p,i).applyMatrix4(m)
   const a=Math.abs(v.x),h=v.y-deck,s=v.z
   if(a<6.38||a>6.632||s<36.285||s>37.36||h<-.012||h>2.64)continue
   // Preserve belt anchor ferrules next to each aft cap.
   if(s<37.281&&s>37.21&&a>=6.584&&a<=6.597&&TIERS.some(base=>h>base+.037&&h<base+.065))continue
   let t=0
   for(let j=0;j<gone.length;j++){
    const b=gone[j]
    if(a>=b[0]&&a<=b[1]&&s>=b[2]&&s<=b[3]&&h>=b[4]&&h<=b[5])t|=1<<j
   }
   any|=tag[i]=t
  }
  if(!any)return
  const ix=g.index
  if(ix){
   const a=ix.array
   for(let i=0;i+step<=a.length;i+=step){
    let t=tag[a[i]]
    for(let k=1;k<step;k++)t&=tag[a[i+k]]
    if(!t)continue
    for(let k=1;k<step;k++)a[i+k]=a[i]
    cut++
   }
   if(cut)ix.needsUpdate=true
  }else{
   for(let i=0;i+step<=n;i+=step){
    let t=tag[i]
    for(let k=1;k<step;k++)t&=tag[i+k]
    if(!t)continue
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    for(let k=1;k<step;k++)p.setXYZ(i+k,x,y,z)
    cut++
   }
   if(cut)p.needsUpdate=true
  }
 })
}

// Socket screw at a third of the cabinet screw's triangles. z is the seat.
function bolt(q,x,y,z,r){
 q.round(x,y,z+.1,r*1.5,.8,shade,12)
 q.round(x,y,z+.9,r,1.5,fix,12,'z',r*1.18)
 q.round(x,y,z+1.72,r*.5,.16,shade,6)
}

// Ladder. x aft from the centreline of the rungs, y up from the deck, z out
// toward the aisle from the old rail axis. Two 38 x 19 slotted extrusions,
// eight 30 x 22 rungs at the original heights, 353 mm clear between stiles.
function ladder(A,B){
 const P=A.plate,C=A.round
 const stand=(x,y,f,R)=>{
  // Isolator, flange, 17 mm neck and a saddle on the back of the stile.
  B.round(x,y,f-1,R+2.2,7,rub,24)
  C(x,y,f+6.5,R-1.2,9,alu,24,'z',R)
  C(x,y,(f-8)/2,8.5,-30-f,alu,16)
  P(x,y,-19,19.6,44,6,gun,2.5,1.2)
  for(let j=0;j<3;j++){
   const t=(j/3+.25)*2*Math.PI
   bolt(A,x+(R-4.6)*Math.cos(t),y+(R-4.6)*Math.sin(t),f+11,2)
  }
  // The slot bolt sits below the lands, where a sleeve cannot catch it.
  bolt(A,x,y,16.4,3.1)
 }
 for(const k of [-1,1]){
  const x=186*k
  for(const e of [-1,1])P(x+7*e,1363,19,5,2698,38,alu,1.5,1)
  P(x,1363,16.4,9.6,2694,35,slot)
  B.plate(x,2716,19.6,20.2,12,39.2,poly,3,1.6)
  B.plate(x,10,24,28,20,48,rub,4,2.4)
  // One standoff per rim, 9 mm above its centre, and one on the top header.
  for(const h of TIERS)stand(x,1000*h+9,-123.5,20)
  stand(x,2659,-90,17)
 }
 for(let i=0;i<8;i++){
  // Ochre treads keep the old marking: the first rung and each step-off.
  const y=231+288*i,c=i%3?grip:mark
  P(0,y+1,15,357,22,30,alu,2.6,1.4)
  B.plate(0,y+12.6,11.5,332,1.6,23,c)
  for(let j=-2;j<3;j++)B.plate(0,y+13.75,4.4*j+.95,326,.9,1.9,c)
  for(const k of [-1,1]){
   B.plate(176*k,y+1,16.2,1.6,25.6,32.4,poly)
   C(196.2*k,y+1,0,k>0?3.4:4.3,1.5,fix,12,'x',k>0?4.3:3.4)
   C(197.03*k,y+1,0,1.7,.16,shade,6,'x')
  }
 }
}

// Lee rail. x aft from mid-span, y outboard, z up from the rim centre. One
// 22 mm tube bent at 46 mm, on two pedestals at the original post stations
// so both belts still reach their eyes. Top of tube 283 mm, 5 mm under the old.
function lee(A,B){
 const P=A.plate,C=A.round
 for(const k of [-1,1]){
  const x=410*k,arc=[[x,0,214],[x,0,226]]
  for(const t of [22.5,45,67.5]){
   const a=t*Math.PI/180
   arc.push([k*(364+46*Math.cos(a)),0,226+46*Math.sin(a)])
  }
  arc.push([364*k,0,272],[352*k,0,272])
  A.wire(arc,11,inox,10,18)
  C(x,0,137.5,11,153,inox,18)
  C(x,0,64,12.8,6,gun,20,'z',14.6)
  P(x,0,61,46,34,21,gun,6,2)
  B.plate(x,0,40.6,50,38,3.6,rub,7,.8)
  for(const e of [-1,1])for(const f of [-1,1])bolt(A,x+16.5*e,10.5*f,61,2.2)
 }
 C(0,0,272,11,704,inox,18,'x')
}

// Boarding sill. x aft, y outboard from the rim face, z up from the rim top.
// A let-in wear strip where knees and boots cross forward of the ladder.
function sill(A,B){
 A.plate(0,16.5,2.2,585,27,7,alu,5,1.1)
 for(const y of [7.5,12,21,25.5])B.plate(0,y,2.9,560,2.2,1.4,grip)
 for(const x of [-272,0,272])bolt(A,x,16.5,2.2,2.2)
}

// A mirrored frame turns every triangle over. Turn them back.
function rewind(g){
 for(const k of ['position','normal','color']){
  const a=g.attributes[k].array
  for(let i=0;i<a.length;i+=9)for(let j=3;j<6;j++){const t=a[i+j];a[i+j]=a[i+j+3];a[i+j+3]=t}
 }
}

function weld(list){
 let n=0
 for(const g of list)n+=g.attributes.position.count
 const out=new T.BufferGeometry()
 for(const k of ['position','normal','color']){
  const a=new Float32Array(n*3)
  let at=0
  for(const g of list){a.set(g.attributes[k].array,at);at+=g.attributes[k].array.length}
  out.setAttribute(k,new T.BufferAttribute(a,3))
 }
 for(const g of list)g.dispose()
 out.computeBoundingBox();out.computeBoundingSphere()
 return out
}

export function fitBerths(hull,spec){
 const deck=spec&&Number.isFinite(spec.deck)?spec.deck:-2.86
 const root=hull.children.find(o=>spec.groups[o.name]?.system==='deck'&&!spec.groups[o.name].gate&&!spec.groups[o.name].screen&&o.name==='inside_86')
 if(!root||root.getObjectByName('berth fittings • alloy'))return
 strip(root,deck)
 // Blender x, station, height to the hull: X = x, Y = deck + h, Z = s.
 // face: x aft, y up, z inboard. top: x aft, y outboard, z up. Metres.
 const face=(d,x,s,h)=>new T.Matrix4().set(0,0,-d,d*x, 0,1,0,deck+h, 1,0,0,s, 0,0,0,1)
 const top=(d,x,s,h)=>new T.Matrix4().set(0,d,0,d*x, 0,0,1,deck+h, 1,0,0,s, 0,0,0,1)
 const bins=[[],[]]
 const make=(m,fn)=>{
  const q=[die(),die()]
  fn(q[0],q[1])
  q.forEach((t,i)=>{
   const g=t.build()
   if(!g.attributes.position.count)return
   g.applyMatrix4(m)
   if(m.determinant()<0)rewind(g)
   bins[i].push(g)
  })
 }
 for(const d of [-1,1]){
  make(face(d,6.425,36.516,0),ladder)
  for(const h of TIERS){
   make(top(d,6.589,36.897,h),lee)
   make(top(d,6.5485,35.9925,h+.039),sill)
  }
 }
 let like=null
 root.traverse(o=>{if(!like&&o.isMesh)like=o})
 if(root.matrixAutoUpdate)root.updateMatrix()
 const home=root===hull?new T.Matrix4():root.matrix.clone().invert()
 const finish=[['berth fittings • alloy',.55,.38],['berth fittings • polymer',0,.7]]
 finish.forEach(([name,metalness,roughness],i)=>{
  const mesh=new T.Mesh(weld(bins[i]),new T.MeshStandardMaterial({vertexColors:true,metalness,roughness}))
  mesh.name=mesh.material.name=name
  mesh.applyMatrix4(home)
  if(like){
   mesh.castShadow=like.castShadow;mesh.receiveShadow=like.receiveShadow
   mesh.layers.mask=like.layers.mask
  }
  root.add(mesh)
 })
}
