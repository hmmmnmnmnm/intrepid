// Offline only. Run node viewer/vigilant/track-survey.mjs [optional-report.json]
// from the release tree after packing the model. The tiny masks are all the
// viewer reads. No mesh loads, ray tests or moving geometry in its render loop.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {Ray,Triangle,Vector3 as V,Matrix4 as M,Box3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import spec from './ship.json' with {type:'json'}
import {readOrder,stations} from './orders.js'
import {systems} from './systems.js'

const data=readFileSync(new URL('../../docs/viewer/vigilant/Vigilant.glb',import.meta.url))
const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .register(()=>({name:'geometryOnly',loadTexture:async()=>null}))
  .parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
scene.updateMatrixWorld(true)
assert.deepEqual(scene.children.map(n=>n.name).sort(),Object.keys(spec.groups).sort())
const rad=Math.PI/180,ids=spec.hull.filter(x=>['rail','beam'].includes(x.kind)).map(x=>x.id).sort()
const centres=Object.fromEntries(ids.map(id=>[id,new V(...spec.hull.find(f=>f.id===id).p)]))
assert.equal(ids.length,16)
// As built in the original gimbal schedule (mounts.py, STATIONS). R13
// relocated some pivots, which always come from this export, never that table.
const scale={B1:.801,B2:.720,B3:.858,B4:.729,B5:.816,B6:.817,R1:1.005,R2:1.034}
const bits=id=>1<<ids.indexOf(id)
const near=(p,d,v,len)=>v.clone().sub(p).addScaledVector(d,-Math.max(0,Math.min(len,v.clone().sub(p).dot(d)))).lengthSq()
const tests=Object.entries(stations).map(([key,{offset}])=>[key,offset&&new V(...offset).add(new V(0,0,48))])

// Test a padded finite segment. A closest pair is either a piercing,
// a segment end projected onto the face, or adjacent to an edge.
const tri=new Triangle(),point=new V(),ray=new Ray(),end=new V()
function blocked(tree,pad){
  const {bounds,left,right,faces}=tree
  if(!ray.intersectsBox(bounds))return false
  if(left)return blocked(left,pad)||blocked(right,pad)
  for(const {a,b,c} of faces){
    if(ray.intersectTriangle(a,b,c,false,point)&&point.distanceToSquared(ray.origin)<=110**2)return true
    tri.set(a,b,c)
    if(tri.closestPointToPoint(ray.origin,point).distanceToSquared(ray.origin)<=pad||
       tri.closestPointToPoint(end,point).distanceToSquared(end)<=pad)return true
    for(const [x,y] of [[a,b],[b,c],[c,a]]){
      if(ray.distanceSqToSegment(x,y,point)<=pad&&ray.origin.distanceToSquared(point)<=110**2)return true
    }
  }
  return false
}
function treeOf(faces){
  const bounds=new Box3()
  for(const {a,b,c} of faces)bounds.expandByPoint(a).expandByPoint(b).expandByPoint(c)
  bounds.expandByScalar(.201)
  if(faces.length<=16)return {bounds,faces}
  const {x,y,z}=bounds.getSize(point),key=x>=y&&x>=z?'x':y>=z?'y':'z'
  faces.sort((a,b)=>a.centre[key]-b.centre[key])
  const m=faces.length>>1
  return {bounds,left:treeOf(faces.slice(0,m)),right:treeOf(faces.slice(m))}
}
function pack(node){
  const tags=spec.groups[node.name]
  const faces=[]
  node.traverse(m=>{
    if(!m.isMesh)return
    const {attributes:{position},index}=m.geometry
    const verts=Array.from({length:position.count},(_,i)=>new V().fromBufferAttribute(position,i).applyMatrix4(m.matrixWorld))
    for(let i=0;i<index.count;i+=3){
      const a=verts[index.getX(i)],b=verts[index.getX(i+1)],c=verts[index.getX(i+2)]
      faces.push({a,b,c,centre:new V().copy(a).add(b).add(c)})
    }
  })
  assert.ok(faces.length)
  const {gate,move}=tags
  let gun=null
  if(gate==='battery'){
    gun=ids.find(id=>centres[id].equals(new V().fromArray(move[0],9)))
    assert.ok(gun)
    if(tags.mount)assert.equal(gun,tags.mount)
  }
  return {gate,gun,move,tree:treeOf(faces),faces:faces.length,inverse:new M()}
}
const hull=scene.children.filter(({name})=>{
  const {layer,gate}=spec.groups[name]
  return ['service','skin'].includes(layer)&&!['station','apron'].includes(gate)
}).map(pack)
assert.equal(hull.filter(x=>x.gun).length,32)
assert.equal(hull.filter(x=>x.gate==='gear').length,7)
function setPose(group,opening){
  const m=group.inverse.identity()
  for(const [start,stop,x,y,z,a,b,c,angle,u,v,w] of group.move){
    let t=Math.min(1,Math.max(0,(opening-start)/(stop-start)))
    t=t*t*(3-2*t)
    if(angle){
      m.premultiply(new M().makeTranslation(-u,-v,-w))
      m.premultiply(new M().makeRotationAxis(new V(a,b,c),angle*rad*t))
      m.premultiply(new M().makeTranslation(u,v,w))
    }
    m.premultiply(new M().makeTranslation(x*t,y*t,z*t))
  }
  m.invert()
}
function clear(group,p,d,r){
  ray.origin.copy(p).applyMatrix4(group.inverse)
  ray.direction.copy(d).transformDirection(group.inverse)
  ray.at(110,end)
  return !blocked(group.tree,r*r)
}
// Aim either tube at a moving contact on the ship plane. The viewer's
// positive Z points aft. This is a line test, not a traverse-time model.
function sights(id,target){
  const rail=id.startsWith('R'),pivot=centres[id]
  const {x,y,z}=target.clone().sub(pivot)
  const lines=[]
  for(const side of [-1,1]){
    const b=side*.632*scale[id.slice(0,2)]
    const yaw=Math.atan2(x,-z)-Math.asin(b/Math.hypot(x,z))
    const el=Math.atan2(y,Math.sqrt(x*x+z*z-b*b))
    const outward=el/rad*Math.sign(pivot.y)
    if(outward<(rail?-2:-5)||outward>(rail?78:90))continue
    const d=new V(Math.sin(yaw)*Math.cos(el),Math.sin(el),-Math.cos(yaw)*Math.cos(el))
    const p=pivot.clone().addScaledVector(d,1.15).addScaledVector(new V(Math.cos(yaw),0,Math.sin(yaw)),b)
    assert.ok(near(p,d,target,1200)<1e-14)
    lines.push({p,d,r:rail?.201:.091})
  }
  return lines
}
function sweep(parked,moving,phase){
  const out=Object.fromEntries(tests.map(([key])=>[key,[]]))
  for(let az=0;az<360;az++){
    const target=new V(1110*Math.sin(az*rad),0,48-1110*Math.cos(az*rad))
    const stroke=moving?(phase??(1-Math.cos(az*rad))*.5):1
    for(const item of hull){
      if(item.gun)setPose(item,parked===item.gun?0:stroke)
      else if(item.gate==='gear')setPose(item,moving?stroke:0)
    }
    const masks=Object.fromEntries(tests.map(([key])=>[key,0]))
    for(const id of ids){
      if(id===parked||moving&&!['R2','B6'].includes(id.slice(0,2)))continue
      for(const {p,d,r} of sights(id,target)){
        if(!hull.every(group=>group.gun===id||clear(group,p,d,r)))continue
        for(const [key,scout] of tests){
          if(!scout||near(p,d,scout,p.distanceTo(target))>54**2)masks[key]|=bits(id)
        }
      }
    }
    for(const [key] of tests)out[key].push(masks[key])
  }
  return out
}
function spans(list){
  const intervals=[]
  for(const n of list){
    if(intervals.at(-1)?.[1]===n-1)intervals.at(-1)[1]=n
    else intervals.push([n,n])
  }
  return intervals.map(([a,b])=>a===b?String(a):a+'–'+b).join(', ')||'none'
}
function tally(row,group){
  const list=row.flatMap((mask,i)=>group.some(id=>mask&bits(id))?[]:[i])
  return {clear:360-list.length,blocked:list.length,gaps:spans(list)}
}
const cases={all:sweep(null,false),R1P:sweep('R1P',false),B1P:sweep('B1P',false)}
const gear=sweep(null,true).solo
const grid=Array.from({length:9},(_,i)=>sweep(null,true,i/8).solo)
const count=(row,prefix)=>tally(row,ids.filter(id=>id.startsWith(prefix)))
const tracks={}
for(const [name,rows] of Object.entries(cases)){
  tracks[name]={}
  for(const [key,row] of Object.entries(rows)){
    const prefix=name[0],alternates={}
    if(name!=='all')for(let az=0;az<360;az++){
      if(!(cases.all[key][az]&bits(name)))continue
      const next=ids.find(id=>id.startsWith(prefix)&&row[az]&bits(id))||'hold'
      ;(alternates[next]??=[]).push(az)
    }
    tracks[name][key]={rail:count(row,'R'),beam:count(row,'B'),takeover:Object.fromEntries(Object.entries(alternates).map(([k,v])=>[k,spans(v)]))}
  }
}
// The line survey deliberately bypasses operational holds. Separately put
// the drill's gear stroke through the location lock used in the viewer.
const state={pose:{},mode:'orbit',order:readOrder()}
const sys=systems(state)
sys.configure('earth')
assert.ok(sys.request('battery',true))
sys.configure('berth',true)
let operationalHolds=0
for(let az=0;az<360;az++){
  sys.g.gear.progress=(1-Math.cos(az*rad))*.5
  sys.tick(0)
  if(!sys.request('battery',true))operationalHolds++
  assert.ok(sys.g.battery.members.every(x=>!x.open&&!state.pose[x.station]))
}
assert.equal(operationalHolds,360)
const travel=Object.fromEntries(['R2','R2P','R2S','B6','B6P','B6S'].map(prefix=>{
  const members=ids.filter(id=>id.startsWith(prefix)).reduce((acc,id)=>acc|bits(id),0)
  const missed=gear.map((_,az)=>grid.filter(row=>!(row[az]&members)).length)
  return [prefix,{...count(gear,prefix),operationalHolds,grid:{
    alwaysClear:missed.filter(x=>x===0).length,sometimesClear:missed.filter(x=>x>0&&x<9).length,
    neverClear:missed.filter(x=>x===9).length,clearPerStroke:grid.map(row=>count(row,prefix).clear)
  }}]
}))
const summary={sha256:createHash('sha256').update(data).digest('hex'),triangles:hull.reduce((s,g)=>s+g.faces,0),tracks,travel}
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(summary,null,2)+'\n')
console.log(JSON.stringify(summary))
const encoded=JSON.stringify({ids,cases,gear})
writeFileSync(new URL('track-masks.json',import.meta.url),encoded+'\n')
