import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import test from 'node:test'
import {createMailroom} from '../mailroom.mjs'

// A renderer and a DOM are unnecessary. Use the viewer install or NODE_PATH.
const require=createRequire(new URL('../../viewer/package.json',import.meta.url))
let T
try {
  T=require('three')
} catch (error) {
  if (error.code!=='MODULE_NOT_FOUND') throw error
}

function check(name,run,seed=73) {
  test(name,{skip:!T&&'Requires the viewer Three.js dependency'},t=>{
    const parent=new T.Group()
    const room=createMailroom(T,parent,'rings',seed)
    t.after(room.dispose)
    parent.updateMatrixWorld(true)
    const root=parent.children[0], part=id=>root.getObjectByName('Sable / '+id)
    run({parent,root,part,...room})
  })
}

// Positions on entering inspection range, following the shore wayfinder.
const approaches=[[-1.58,-53.79],[-.12,-62.75],[-21.45,-75.64],[-.46,-96.57]]
const lift=[0,1,-43]

check('both sides of the drum, the archive and the return collar form one enclosed walk',({sites,colliders})=>{
  assert.deepEqual(sites.map(({id,name})=>[id,name]),[
    ['switchboard','Emergency bus'],['post','Dead letter office'],
    ['darkroom','Plate archive'],['wire','Listening booth']
  ])
  for (const [a,b,c,d] of colliders) {
    assert.ok(a>=-45&&c<=45&&b>=-124&&d<=-42&&a<c&&b<d)
  }
  const scale=4,w=4*90+1,h=4*82+1
  const ix=x=>Math.round((x+45)*scale), iz=z=>Math.round((z+124)*scale)
  const cell=(x,z)=>ix(x)+w*iz(z)
  // Flood a quarter-metre lattice twice. The larger box demands more
  // clearance than a suit. The smaller one looks for leaks in the hull.
  function walk(r) {
    const grid=new Uint8Array(w*h)
    for (const [x0,z0,x1,z1] of colliders) {
      for (let row=iz(z0-r);row<=iz(z1+r);row++) {
        grid.fill(1,row*w+ix(x0-r),row*w+ix(x1+r)+1)
      }
    }
    const start=cell(0,-48)
    assert.equal(grid[start],0)
    const queue=[start]
    grid[start]=2
    for (let i=0;i<queue.length;i++) {
      const k=queue[i]
      assert.ok(k>=w&&k<w*(h-1)&&k%w!==0&&k%w!==w-1,'walk escaped the deck')
      for (const n of [k-1,k+1,k-w,k+w]) if (!grid[n]) {
        grid[n]=2
        queue.push(n)
      }
    }
    return (x,z)=>grid[cell(x,z)]===2
  }
  const inside=walk(.1), clear=walk(.39)
  for (const [x,z] of [...approaches,[0,-45],[-7,-71],[8,-71],[-19,-86],[-9,-90],[0,-94]]) {
    assert.ok(clear(x,z),[x,z].join(',')+' must be walkable')
  }
  assert.ok(!inside(7,-51)&&!inside(14,-72))
  // Inspection segments require a clear line with zero radius.
  for (const [i,{p:[u,v,t],range}] of [...sites,{p:lift,range:5}].entries()) {
    const [x,z]=approaches[i]??[0,-47.75]
    assert.ok(v>=1&&v<=2&&Math.hypot(x-u,1.68-v,z-t)<range)
    for (let j=0;j<=50;j++) {
      const px=x+(u-x)*j/50,pz=z+(t-z)*j/50
      assert.ok(!colliders.some(([a,b,c,d])=>a<px&&px<c&&b<pz&&pz<d))
    }
  }
})

check('each inspection has a visible subject and both ruptures open onto the sky',({root,sites,part,colliders})=>{
  const opaque=root.children.filter(m=>!m.material.transparent)
  function view([x,z],to,extra=0) {
    const start=new T.Vector3(x,1.68,z), target=new T.Vector3(...to).sub(start)
    const d=target.length()
    const ray=new T.Raycaster(start,target.normalize(),.04,d+extra)
    const [first]=ray.intersectObjects(opaque,false)
    return first?first.distance-d:Infinity
  }
  for (const [i,{p,id}] of sites.entries()) {
    const beyond=view(approaches[i],p,.58)
    assert.ok(beyond>=0&&beyond<.58,id+' must have an instrument behind the marker')
  }
  const collar=view([0,-48],lift,1)
  assert.ok(collar>0&&collar<1)
  assert.equal(view([0,-48],sites[1].p),Infinity)
  assert.equal(view([2,-49],[42,1.68,-49]),Infinity)
  assert.equal(view([8,-68],[42,5,-68]),Infinity)
  assert.equal(view([1.1,-89],[0,1.93,-76.79]),Infinity)
  assert.equal(view([2,-85],[0,2.57,-76.48]),Infinity)
  // Both rows of hanging glass must stay over the wet benches. Leave a
  // near-plane margin even for a player walking right up to a tray.
  const glass=part('glass').geometry.attributes.position
  let checked=0
  for (let i=0;i<glass.count;i++) {
    const x=glass.getX(i),y=glass.getY(i),z=glass.getZ(i)
    if (x>=-13||y<1.13||y>2.36) continue
    assert.ok(colliders.some(([a,b,c,d])=>a-.2<x&&x<c+.2&&b-.2<z&&z<d+.2))
    checked++
  }
  assert.ok(checked>0)
})

function state(p=[0,1.68,-48]) {
  return {place:'rings',view:'walk',shore:{p},voyage:{wreck:true,outside:true,records:{}}}
}

check('the restored service circuit brightens its fixtures and their spill, keeping the suit light',({part,update})=>{
  const metal=part('metal'), {vertexShader,fragmentShader}=T.ShaderLib.lambert
  const shader={uniforms:{},vertexShader,fragmentShader}
  metal.material.onBeforeCompile(shader)
  assert.match(shader.fragmentShader,/NUM_SPOT_LIGHTS/)
  assert.doesNotMatch(shader.fragmentShader,/NUM_(DIR|HEMI|POINT|SUN)_LIGHTS/)
  assert.match(shader.vertexShader,/sableBus \* restored/)
  const {standby,restored}=metal.geometry.attributes
  assert.ok(standby.normalized&&restored.normalized)
  assert.ok(standby.array.some(v=>v>0))
  assert.ok(restored.array.some(v=>v>0)&&restored.array.some(v=>v===0))
  const s=state()
  function level() {
    const power=shader.uniforms.sableBus.value
    assert.equal(part('service').material.color.r,power)
    assert.equal(part('bloom').material.opacity,power)
    return power
  }
  update(s,.1)
  assert.equal(level(),0)
  s.voyage.records.switchboard=true
  update(s,.71)
  assert.equal(level(),.5)
  update({...s,paused:true},5)
  assert.equal(level(),.5)
  update(s,1)
  assert.equal(level(),1)
  const status=id=>part(id).material.color
  assert.ok(status('switchboard').g>status('switchboard').r)
  assert.ok(status('post').g<status('post').r)
  s.voyage.records.post=true
  update(s,0)
  assert.ok(status('post').g>status('post').r)
},21)

check('one letter feeds backwards on leaving the booth, without moving the observer',({root,part,update})=>{
  const camera=new T.PerspectiveCamera(72,16/9,.04,62000)
  const letter=part('letter'), start=letter.position.clone()
  const pose=()=>[...camera.position.toArray(),...camera.quaternion.toArray(),camera.fov]
  const s=state(), records=s.voyage.records
  function step(z,dt) {
    s.shore.p[2]=z
    camera.position.fromArray(s.shore.p)
    const before=structuredClone(s),cameraBefore=pose()
    update(s,dt,camera)
    assert.deepEqual(s,before)
    assert.deepEqual(pose(),cameraBefore)
  }
  records.switchboard=true
  step(-97,.1)
  assert.equal(part('service').material.color.r,1,'restore power immediately on re-entry')
  step(-89,.9)
  records.wire=true
  step(-89,.9)
  s.voyage.outside=false
  step(-97,.1)
  s.voyage.outside=true
  step(-89,.9)
  assert.deepEqual(letter.position,start)
  step(-97,.1)
  step(-92,.5)
  assert.deepEqual(letter.position,start)
  step(-90,.97)
  assert.ok(letter.visible&&letter.position.y>start.y+.4&&letter.position.z<start.z)
  const middle=letter.position.clone()
  s.paused=true
  step(-89,8)
  assert.deepEqual(letter.position,middle)
  s.paused=false
  step(-87,1.29)
  assert.ok(letter.visible&&letter.position.y>middle.y&&letter.position.z>start.z)
  step(-84,1)
  assert.ok(!letter.visible)
  step(-97,.1)
  step(-89,.65)
  assert.ok(!letter.visible)
  for (const mesh of root.children) if (mesh!==letter) assert.equal(mesh.position.length(),0)
},8)

check('the wreck fits the mesh budget and releases its buffers and shared sheets once',({parent,root,dispose})=>{
  const sibling=new T.Group()
  parent.add(sibling)
  const resources=new Map()
  let triangles=0,calls=0
  for (const mesh of root.children) {
    assert.ok(mesh.isMesh&&!Array.isArray(mesh.material))
    const {material,geometry}=mesh
    calls+=material.transparent&&material.side===T.DoubleSide&&!material.forceSinglePass?2:1
    triangles+=geometry.index.count/3
    const {position,normal,uv}=geometry.attributes
    assert.ok(geometry.index.array.every(i=>i<position.count))
    for (const a of Object.values(geometry.attributes)) {
      assert.equal(a.count,position.count)
      assert.ok(a.array.every(Number.isFinite))
    }
    if (normal) for (let i=0;i<normal.count;i++) {
      const sq=normal.getX(i)**2+normal.getY(i)**2+normal.getZ(i)**2
      assert.ok(Math.abs(sq-1)<.001)
    }
    if (uv&&material.map.wrapS===T.ClampToEdgeWrapping) assert.ok(uv.array.every(v=>v>=0&&v<=1))
    const bounds=new T.Box3().setFromObject(mesh)
    assert.ok(bounds.min.x>=-45&&bounds.max.x<=45&&bounds.min.z>=-124&&bounds.max.z<=-42)
    for (const r of [geometry,material,material.map]) if (r&&!resources.has(r)) {
      resources.set(r,0)
      r.addEventListener('dispose',()=>resources.set(r,resources.get(r)+1))
    }
  }
  assert.ok(triangles<=140000&&calls<=35)
  dispose()
  dispose()
  assert.deepEqual(parent.children,[sibling])
  for (const count of resources.values()) assert.equal(count,1)
},1)
