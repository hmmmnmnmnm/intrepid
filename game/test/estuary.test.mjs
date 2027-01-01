import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { createEstuary } from '../estuary.mjs'

let T
try {
  T = createRequire(new URL('../../viewer/package.json',import.meta.url))('three')
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error
}

const check = (name,fn) => test(name,{ skip:!T && 'Requires the viewer Three.js dependency' },fn)
const spawn = [0,1.68,-44], exit = [0,1.68,-48], lift = [0,1,-43]
const eye = ([x,,z]) => [x,1.68,z]

function estuary(t,seed=7) {
  const group = new T.Group()
  const api = createEstuary(T,group,'atmosphere',seed)
  t.after(api.dispose)
  group.updateMatrixWorld(true)
  return { group,part:name => group.getObjectByName('Estuary / '+name),...api }
}

// Intersect the entire path with a rectangle enlarged by the suit radius
// and a further 42 cm of steering room on either side.
function blocked(a,b,[x0,z0,x1,z1]) {
  let enter = 0, leave = 1
  for (const [axis,min,max] of [[0,x0-.72,x1+.72],[2,z0-.72,z1+.72]]) {
    const d = b[axis]-a[axis]
    if (d===0) {
      if (a[axis]<min || a[axis]>max) return false
      continue
    }
    const near = (min-a[axis])/d, far = (max-a[axis])/d
    enter = Math.max(enter,Math.min(near,far))
    leave = Math.min(leave,Math.max(near,far))
  }
  return enter<=leave
}

check('every survey position can be reached directly from the lift and in any order', t => {
  const {sites,colliders} = estuary(t)
  assert.deepEqual(sites.map(({id,name}) => [id,name]),[
    ['skiff','Survey skiff'],['hydrophone','Hydrophone'],['orchard','Glass orchard'],
  ])
  const first = new T.Vector3(...sites[0].p)
  assert.ok(first.distanceTo(new T.Vector3(...spawn))<=24)
  for (const {p:[x,y,z],range} of sites) {
    assert.equal(y,1.3)
    assert.equal(range,3)
    assert.ok(Math.abs(x)<=60 && z>=-153 && z<=-57)
  }
  for (const [x,z,u,v] of colliders) {
    assert.ok(-60<=x && x<u && u<=60 && -153<=z && z<v && v<=-57)
  }
  const points = [lift,spawn,exit,...sites.map(s => s.p)]
  for (const [i,a] of points.entries()) for (const b of points.slice(i+1)) {
    assert.ok(!colliders.some(box => blocked(a,b,box)), 'obstruction between '+a+' and '+b)
  }
})

check('the chevrons trace a clear route through all three interaction ranges and turn back towards the ship', t => {
  const {part,update,sites,colliders} = estuary(t)
  const {position,color} = part('Beacons').geometry.attributes
  const markers = []
  for (let i=0; i<position.count; i++) {
    if (position.getY(i)>.14) continue
    // The two luminous wings of each arrow share one mounting plate.
    const centre = new T.Vector3()
    for (let j=0; j<8; j++) centre.add(new T.Vector3().fromBufferAttribute(position,i+j))
    markers.push(eye(centre.divideScalar(8).toArray()))
    i+=7
  }
  let previous = spawn
  for (const p of markers) {
    assert.ok(!colliders.some(c => blocked(previous,p,c)))
    previous = p
  }
  for (const {p,range} of sites) {
    const goal = new T.Vector3(...p)
    assert.ok(markers.some(marker => goal.distanceTo(new T.Vector3(...marker))<range))
  }
  const outward = position.array.slice()
  assert.ok(position.getZ(2)<position.getZ(0) && color.getX(0)>color.getZ(0))
  update({voyage:{records:{skiff:true,hydrophone:true,orchard:true}}},0)
  assert.ok(position.getZ(2)>position.getZ(0) && color.getX(0)<color.getZ(0))
  update({shore:{mark:'skiff'}},0)
  assert.deepEqual(position.array,outward)
})

check('the solid geometry at suit height is inside its collision footprint', t => {
  const {group,colliders,update} = estuary(t,0xffffffff)
  update({voyage:{records:{hydrophone:true,orchard:true}}},1.2)
  group.updateMatrixWorld(true)
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3()
  function contains(x,z,name) {
    if (!colliders.some(([l,n,r,s]) => x>=l && x<=r && z>=n && z<=s)) {
      assert.fail(name+' outside collider at '+[x,z])
    }
  }
  // Check both ends of the part of each triangle edge in the walking volume.
  function edge(p,q,name) {
    if (p.y>=.14 && p.y<=2.45) contains(p.x,p.z,name)
    for (const h of [.14,2.45]) {
      if ((p.y-h)*(q.y-h)>=0) continue
      const k = (h-p.y)/(q.y-p.y)
      contains(p.x+k*(q.x-p.x),p.z+k*(q.z-p.z),name)
    }
  }
  group.traverse(node => {
    if (!node.isMesh || /Wind seeds|Brine vapour|Epiphytes|Ground shade|Reflected lights/.test(node.name)) return
    const pos = node.geometry.attributes.position, index = node.geometry.index.array
    for (let i=0; i<index.length; i+=3) {
      a.fromBufferAttribute(pos,index[i]).applyMatrix4(node.matrixWorld)
      b.fromBufferAttribute(pos,index[i+1]).applyMatrix4(node.matrixWorld)
      c.fromBufferAttribute(pos,index[i+2]).applyMatrix4(node.matrixWorld)
      for (const p of [a,b,c]) {
        if (p.y>.14) assert.ok(Math.abs(p.x)<=60 && p.z>=-153 && p.z<=-57)
      }
      if (Math.max(a.y,b.y,c.y)<.14 || Math.min(a.y,b.y,c.y)>2.45) continue
      edge(a,b,node.name)
      edge(b,c,node.name)
      edge(c,a,node.name)
    }
  })
})

check('all three landmarks are visible from the exit and the clues are readable up close', t => {
  const {group,sites,part} = estuary(t)
  const ray = new T.Raycaster()
  function visible(from,point,names,tolerance) {
    const origin = new T.Vector3(...from), target = new T.Vector3(...point)
    ray.set(origin,target.clone().sub(origin).normalize())
    const hit = ray.intersectObject(group,true)[0]
    assert.ok(hit && names.some(name => hit.object===part(name)) &&
      hit.point.distanceTo(target)<tolerance,'obscured '+point+' from '+from+' by '+hit?.object.name)
  }
  for (const from of [spawn,exit]) {
    visible(from,[-7.56,1.53,-62.91],['Beacons'],.12)
    visible(from,[4,2.43,-97.2],['Hydrophone cage','Pearl'],1.25)
    visible(from,[33.1,1.68,-127.42],['Glass chimes'],.45)
  }
  const [boat,well,orchard] = sites.map(site => eye(site.p))
  visible(boat,[-6.734,2.102,-65.665],['Enamel'],.02)
  visible(boat,[-6.444,2.145,-65.777],['Enamel'],.02)
  visible(boat,[-8.519,1.614,-62.894],['Glazing'],.08)
  visible(well,[5.72,1.29,-93.59],['Beacons','Fittings'],.06)
  visible(orchard,[34.43,1.57,-127.074],['Fittings'],.08)
  // The answer is visible in the lengths of the five small bells.
  for (let i=0; i<5; i++) {
    visible(orchard,[31.15+.274*i,i<2 ? 2.68 : 3.02,-127.38],['Glass chimes'],.08)
  }
})

check('the skiff wakes, the hoist shortens both ropes, and the answering rhythm is two long, three short', t => {
  const {part,update} = estuary(t)
  const cage = part('Hydrophone cage'), filament = part('Filaments')
  const rope = cage.geometry.attributes.position
  const tip = i => rope.getY(i)+cage.parent.position.y
  const anchors = []
  for (let i=0; i<rope.count; i++) {
    if (rope.getY(i)>10) anchors.push([i,tip(i)])
  }
  assert.ok(anchors.some(([i]) => rope.getX(i)<.1) && anchors.some(([i]) => rope.getX(i)>.9))
  const {position:lamp,color} = part('Beacons').geometry.attributes
  const iris = () => {
    let energy = 0
    for (let i=0; i<lamp.count; i++) {
      const r = Math.hypot(lamp.getX(i)+7.56,lamp.getY(i)-1.53,lamp.getZ(i)+62.91)
      // Separate the cyan iris from the fixed white reflection in the lens.
      if (r>.2 && r<.29 && color.getY(i)>2*color.getX(i)) energy += color.getY(i)
    }
    return energy
  }
  update({voyage:{records:{}}},0)
  const y = cage.parent.position.y, dim = iris()
  const records = Object.freeze({skiff:true,hydrophone:true,orchard:true})
  const s = Object.freeze({voyage:Object.freeze({records})})
  const beats = []
  let on = false
  for (let i=0; i<57; i++) {
    update(s,.1)
    for (const [vertex,upper] of anchors) assert.ok(Math.abs(tip(vertex)-upper)<.00001)
    if (i===16) assert.ok(cage.parent.position.y>y+.6 && cage.parent.position.y<y+1.6)
    if (filament.material.color.r>1) {
      if (!on) beats.push(0)
      beats[beats.length-1]++
      on = true
    } else on = false
  }
  assert.ok(dim>0 && iris()>dim*12)
  assert.ok(cage.parent.position.y>y+2.7)
  assert.equal(beats.length,5)
  assert.ok(Math.min(...beats.slice(0,2))>2*Math.max(...beats.slice(2)))
  const restored = estuary(t)
  restored.update(s,0)
  assert.ok(restored.part('Lower tackle').position.y>y+2.7)
})

check('wind, the helmet bubble, signals and seed drift animate in local space and freeze when paused', t => {
  const {part,update} = estuary(t)
  const camera = new T.PerspectiveCamera()
  camera.position.set(...spawn)
  const s = {voyage:{records:{skiff:true}},shore:{mark:'orchard'}}
  const snapshot = structuredClone(s)
  const state = () => [
    ...['Epiphytes','Glass chimes','Filaments','Brine vapour','Wind seeds'].map(name =>
      part(name).geometry.attributes.position.array.slice()),
    part('Beacons').geometry.attributes.color.array.slice(),
  ]
  update(s,.1,camera)
  const before = state()
  const bubble = part('Glass chimes').geometry.attributes.position
  // The earpiece is the only moving piece of glass at this point.
  const ear = Array.from({length:bubble.count},(_,i) => i).find(i =>
    Math.abs(bubble.getX(i)-34.06)<.08 && Math.abs(bubble.getZ(i)+127.38)<.08 && bubble.getY(i)<1.9)
  assert.ok(ear!==undefined)
  const initial = bubble.getY(ear)
  update(s,.7,camera)
  assert.ok(bubble.getY(ear)>initial+.56)
  const after = state()
  for (let i=0; i<after.length; i++) assert.notDeepEqual(after[i],before[i])
  update({...s,paused:true},1,camera)
  assert.deepEqual(state(),after)
  assert.deepEqual(s,snapshot)
  camera.position.y = 290
  update(s,0,camera)
  assert.equal(part('Wind seeds').visible,false)
  assert.equal(part('Brine vapour').visible,false)
})

check('the same seed produces the same batched meshes and all local resources release once', t => {
  const a = estuary(t), b = estuary(t)
  const sibling = new T.Group()
  a.group.add(sibling)
  let draws = 0, triangles = 0, disposed = 0
  const assets = new Set()
  a.group.traverse(node => {
    assert.ok(!node.isLight)
    assert.equal(node.layers.mask,1)
    if (!node.isMesh) return
    draws++
    triangles += node.geometry.index.count/3
    const other = b.group.getObjectByName(node.name)
    assert.deepEqual(node.geometry.attributes.position.array,other.geometry.attributes.position.array)
    for (const attr of Object.values(node.geometry.attributes)) assert.ok(attr.array.every(Number.isFinite))
    assert.ok(!Array.isArray(node.material))
    assets.add(node.geometry)
    assets.add(node.material)
    if (node.material.map) assets.add(node.material.map)
  })
  assert.ok(draws<=16 && triangles<80000)
  for (const asset of assets) asset.addEventListener('dispose',() => disposed++)
  a.dispose()
  a.dispose()
  a.update({},.1)
  assert.equal(disposed,assets.size)
  assert.deepEqual(a.group.children,[sibling])
  assert.equal(b.group.children.length,1)
})
