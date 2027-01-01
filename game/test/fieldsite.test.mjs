import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { createFieldsite } from '../fieldsite.mjs'

let T
try { T = createRequire(new URL('../../viewer/package.json',import.meta.url))('three') } catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error
}
const check = (name, fn) => test(name, { skip: !T && 'Three.js unavailable in this checkout' }, fn)
const spawn = [0,1.68,-48], lift = [0,1,-42]

function field(t, place = 'rocky', seed = 7) {
  const group = new T.Group()
  const api = createFieldsite(T,group,place,seed)
  t.after(() => api.dispose())
  group.updateMatrixWorld()
  return { group, ...api }
}

// Clip the entire walk segment against a padded rectangle. This also checks
// the route back to the lift when the player investigates in a different order.
function crosses(a,b,[x0,z0,x1,z1],radius) {
  let start = 0, end = 1
  for (const [axis,min,max] of [[0,x0,x1],[2,z0,z1]]) {
    const v = b[axis]-a[axis]
    if (v === 0) {
      if (a[axis] < min-radius || a[axis] > max+radius) return false
      continue
    }
    const l = (min-radius-a[axis])/v, h = (max+radius-a[axis])/v
    start = Math.max(start,Math.min(l,h))
    end = Math.min(end,Math.max(l,h))
  }
  return start <= end
}

check('all sites have direct walking routes to each other, the spawn and the lift', t => {
  const { sites,colliders } = field(t)
  assert.deepEqual(sites.map(s => s.id), ['mast','fossil','resonator'])
  for (const { name,p:[x,y,z],range } of sites) {
    assert.ok(name && Math.abs(x) <= 75 && z <= -65 && z >= -155)
    assert.equal(range,3)
    assert.ok(Math.abs(y-spawn[1]) < range)
  }
  for (const [x0,z0,x1,z1] of colliders) {
    assert.ok(-115 <= x0 && x0 < x1 && x1 <= 115)
    assert.ok(-175 <= z0 && z0 < z1 && z1 < -48)
  }
  const points = [spawn,lift,...sites.map(s => s.p)]
  for (const [i,a] of points.entries()) {
    for (const b of points.slice(i+1)) {
      assert.ok(!colliders.some(c => crosses(a,b,c,.72)), `blocked between ${a} and ${b}`)
    }
  }
})

check('the low parts of the actual meshes fit the collision footprints, including sloping fins', t => {
  const { group,colliders } = field(t,'atmosphere',0xffffffff)
  const low = .14, high = 2.45
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3()
  function checkPoint(x,z) {
    if (!colliders.some(([l,n,r,f]) => x >= l && x <= r && z >= n && z <= f))
      assert.fail(`solid geometry outside the footprints at ${x}, ${z}`)
  }
  function edge(p,q) {
    if (p.y >= low && p.y <= high) checkPoint(p.x,p.z)
    for (const height of [low,high]) {
      if ((p.y-height)*(q.y-height) >= 0) continue
      const k = (height-p.y)/(q.y-p.y)
      checkPoint(p.x+(q.x-p.x)*k,p.z+(q.z-p.z)*k)
    }
  }
  group.traverse(o => {
    if (!o.isMesh) return
    const p = o.geometry.attributes.position, index = o.geometry.index.array
    for (let i = 0; i < index.length; i += 3) {
      a.fromBufferAttribute(p,index[i]).applyMatrix4(o.matrixWorld)
      b.fromBufferAttribute(p,index[i+1]).applyMatrix4(o.matrixWorld)
      c.fromBufferAttribute(p,index[i+2]).applyMatrix4(o.matrixWorld)
      if (Math.max(a.y,b.y,c.y) < low || Math.min(a.y,b.y,c.y) > high) continue
      edge(a,b)
      edge(b,c)
      edge(c,a)
    }
  })
})

check('the landmarks are visible from the ship and their survey positions', t => {
  const { group,sites,update } = field(t)
  const ray = new T.Raycaster()
  const landmarks = {
    mast: [-10.45,1.39,-69.55], fossil: [-19.5,1.25,-110.76], resonator: [29,2.91,-124.78],
  }
  for (const { id,p } of sites) {
    for (const start of [spawn,[p[0],spawn[1],p[2]]]) {
      const eye = new T.Vector3(...start), target = new T.Vector3(...landmarks[id])
      ray.set(eye,target.clone().sub(eye).normalize())
      const hit = ray.intersectObject(group,true)[0]
      assert.ok(hit && hit.point.distanceTo(target) < .95, `obstructed ${id} from ${start}`)
    }
  }
  const fossil = group.getObjectByName('Vitrified chambers')
  fossil.geometry.computeBoundingBox()
  assert.ok(fossil.geometry.boundingBox.max.y > 44)

  // A player standing at the resonator can read all five cuts in case 27.
  const lights = group.getObjectByName('Survey lamps and inclusions')
  const p = lights.geometry.attributes.position, edges = new Set()
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(p.getZ(i)+123.28) < .01 && Math.abs(p.getY(i)-1.12) < .02 &&
        Math.abs(p.getX(i)-29.45) < .6) edges.add(p.getX(i))
  }
  const xs = [...edges].sort((a,b) => a-b)
  assert.equal(xs.length,10)
  const eye = new T.Vector3(29,1.68,-121)
  for (let i = 0; i < xs.length; i += 2) {
    assert.equal(xs[i+1]-xs[i] > .13,i >= 6)
    const target = new T.Vector3((xs[i]+xs[i+1])/2,1.12,-123.28)
    ray.set(eye,target.clone().sub(eye).normalize())
    const hit = ray.intersectObject(group,true)[0]
    assert.ok(hit?.object === lights && hit.point.distanceTo(target) < .02)
  }
  // Kit's destination is revealed when the player fits the cell. Trace the
  // actual strokes, including the ends of the stencil, from standing height.
  update({ evidence:{found:{resonator:true}} },0)
  const index = lights.geometry.index.array
  let strokes = 0
  for (let i = 0; i < index.length; i += 3) {
    const a = new T.Vector3().fromBufferAttribute(p,index[i])
    if (Math.abs(a.z+123.316) > .001 || a.y < 1.24 || Math.abs(a.x-29.45) > .36) continue
    const b = new T.Vector3().fromBufferAttribute(p,index[i+1])
    const c = new T.Vector3().fromBufferAttribute(p,index[i+2])
    const target = a.add(b).add(c).divideScalar(3)
    ray.set(eye,target.clone().sub(eye).normalize())
    const hit = ray.intersectObject(group,true)[0]
    assert.ok(hit?.object === lights && hit.point.distanceTo(target)<.01)
    strokes++
  }
  assert.ok(strokes>20)
})

check('map selection reverses the illuminated trail back to the lift', t => {
  const { group,update } = field(t)
  const { position, color } = group.getObjectByName('Survey lamps and inclusions').geometry.attributes
  function arrows(mark) {
    update({ shore:{mark}, evidence:{next:'mast'} },0)
    let red = 0, blue = 0, z = 0, count = 0
    for (let i = 0; i < position.count; i++) {
      // The western cable between the ship and the mast.
      if (position.getX(i) >= -1 || position.getY(i) > .14 || position.getZ(i) >= -52 || position.getZ(i) <= -66) continue
      red = Math.max(red,color.getX(i))
      blue = Math.max(blue,color.getZ(i))
      if (Math.max(color.getX(i),color.getZ(i)) > .6) {
        z += position.getZ(i)
        count++
      }
    }
    return { red, blue, z:z/count }
  }
  const outbound = arrows(''), inbound = arrows('lift')
  assert.ok(outbound.red > 2 && outbound.blue < .2)
  assert.ok(inbound.blue > 1 && inbound.red < .4)
  assert.ok(inbound.z > outbound.z+.15)
})

check('three short and two long taps move the cable, the cell seats and pause freezes the field', t => {
  const { group,update } = field(t)
  const light = group.getObjectByName('Resonator veins')
  const lead = group.getObjectByName('Exposed copper lead').geometry.attributes.position
  const wire = lead.array.slice()
  const cell = group.getObjectByName('Seated survey cell')
  const scan = group.getObjectByName('Section scanner')
  const { position, color } = group.getObjectByName('Survey lamps and inclusions').geometry.attributes
  const tip = Array.from({ length:position.count },(_,i) => i).find(i =>
    position.getY(i) > 11 && position.getZ(i) > -72)
  assert.ok(tip >= 0)
  const initial = color.getX(tip)
  const state = { evidence: { next:'fossil', found:{ mast:true } } }
  const beats = []
  let bright = false
  assert.equal(cell.visible,false)
  for (let i = 0; i < 86; i++) {
    update(state,.1)
    const lit = light.material.color.r > .95
    if (lit && !bright) beats.push(0)
    if (lit) beats[beats.length-1]++
    if (i === 4) assert.ok(lead.array.some((v,j) => Math.abs(v-wire[j]) > .04))
    bright = lit
  }
  assert.equal(beats.length,5)
  assert.ok(Math.max(...beats.slice(0,3)) < Math.min(...beats.slice(3)))
  assert.ok(color.getX(tip) < initial*.5)
  assert.notEqual(scan.position.y,1.31)
  const pose = [scan.position.y,light.parent.position.y]
  const before = color.array.slice()
  update({ ...state, paused:true },1)
  assert.deepEqual(pose,[scan.position.y,light.parent.position.y])
  assert.deepEqual(before,color.array)
  assert.deepEqual(state,{ evidence: { next:'fossil', found:{ mast:true } } })
  update({ shore:{mark:'mast'},evidence:{next:'lift',found:{resonator:true}} },0)
  assert.ok(color.getX(tip) > initial*.7)
  assert.equal(cell.visible,true)
})

check('only fresh readings send a wave through the glass, then the field settles', t => {
  const live = field(t), saved = field(t)
  const state = {evidence:{found:{mast:true}}}
  live.update({evidence:{found:{}}},0)
  live.update(state,0)
  saved.update(state,0)
  const lights = site => site.group.getObjectByName('Survey lamps and inclusions').geometry.attributes
  const crystal = site => site.group.getObjectByName('Suspended resonator')
  function peak(site,side) {
    const {position,color} = lights(site)
    let blue = 0
    for (let i=0; i<position.count; i++) {
      // The lower limbs of the coil, clear of the crest and the sounding stones.
      const x = position.getX(i), y = position.getY(i)
      if (position.getZ(i)<-113 && y>4 && y<30 && side*x>12 && x<23)
        blue = Math.max(blue,color.getZ(i))
    }
    return blue
  }
  for (const site of [live,saved]) site.update(state,.5)
  assert.ok(peak(live,-1)>3 && peak(live,1)<1)
  assert.ok(peak(saved,-1)<1 && peak(saved,1)<1)
  for (const site of [live,saved]) site.update(state,1.5)
  assert.ok(peak(live,-1)<1 && peak(live,1)>3)
  assert.ok(crystal(live).position.y<crystal(saved).position.y-.1)
  const pause = lights(live).color.array.slice()
  live.update({...state,paused:true},1)
  assert.deepEqual(lights(live).color.array,pause)
  for (const site of [live,saved]) site.update(state,6)
  assert.deepEqual(lights(live).color.array,lights(saved).color.array)
  state.evidence.found.resonator = true
  live.update(state,0)
  live.update(state,.8)
  assert.ok(peak(live,1)>2 && peak(live,-1)<1)
})

check('projected sunlight follows the stage sun and tight contact shadows anchor the kit', t => {
  const { group } = field(t)
  const shade = group.getObjectByName('Contact shadows')
  const ray = new T.Raycaster()
  const { data,width,height } = shade.material.alphaMap.image
  assert.equal(shade.material.alphaMap.format,T.RGFormat)
  function darkness(x,z) {
    ray.set(new T.Vector3(x,1,z),new T.Vector3(0,-1,0))
    let alpha = 0
    for (const {face,uv} of ray.intersectObject(shade)) {
      const i = Math.floor(uv.x*width)+width*Math.floor(uv.y*height)
      alpha = Math.max(alpha,shade.geometry.attributes.color.getW(face.a)*data[2*i+1]/255)
    }
    return alpha
  }
  assert.equal(shade.material.depthWrite,false)
  for (const [x,y,z] of [[-12.31,8.17,-69.38],[-15.94,1.27,-111.01],[0,43,-125]]) {
    assert.ok(darkness(x-y*80/48,z+y*55/48)>.4)
  }
  for (const [x,z] of [[-11.33,-67.93],[29.45,-123.1],[31.88,-123.53]]) {
    assert.ok(darkness(x,z)>.85)
  }
  assert.equal(darkness(0,-48),0)
})

check('seeded geometry is batched and disposing the field leaves sibling layers intact', t => {
  const a = field(t), b = field(t,'atmosphere')
  const sibling = new T.Group()
  a.group.add(sibling)
  const resources = new Set()
  let draws = 0, triangles = 0
  a.group.traverse(node => {
    assert.equal(node.layers.mask,1)
    assert.ok(!node.isLight)
    if (!node.isMesh) return
    draws++
    assert.ok(!Array.isArray(node.material))
    triangles += node.geometry.index.count/3
    for (const attr of Object.values(node.geometry.attributes)) assert.ok(attr.array.every(Number.isFinite))
    const peer = b.group.getObjectByName(node.name)
    assert.deepEqual(node.geometry.attributes.position.array,peer.geometry.attributes.position.array)
    resources.add(node.geometry)
    resources.add(node.material)
    for (const [key,value] of Object.entries(node.material)) {
      if (!value?.isTexture || resources.has(value)) continue
      resources.add(value)
      assert.deepEqual(value.image.data,peer.material[key].image.data)
    }
    if (node.material.map || node.material.alphaMap) {
      const {position,uv} = node.geometry.attributes
      assert.equal(uv.count,position.count)
    }
  })
  assert.ok(draws <= 10 && triangles < 35000)
  const bytes = [...resources].reduce((n,r) => n+(r.isTexture ? r.image.data.byteLength : 0),0)
  assert.ok(bytes<2*1024*1024)
  let releases = 0
  for (const resource of resources) resource.addEventListener('dispose', () => releases++)
  a.dispose()
  a.dispose()
  assert.equal(releases,resources.size)
  assert.deepEqual(a.group.children,[sibling])
  assert.equal(b.group.children.length,1)
})
