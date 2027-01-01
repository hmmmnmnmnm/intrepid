import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { createWorld } from '../draw-world.mjs'
import { byId } from '../math.mjs'
import { loadSector } from '../sector.mjs'

// Use the viewer's actual geometry library without a canvas or a renderer.
const require = createRequire(new URL('../../viewer/package.json',import.meta.url))
let T
try {
  T = require('three')
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error
}
const geometry = {skip:!T && 'Requires the viewer Three.js dependency'}

function visit(t) {
  const root = new T.Group(), world = createWorld(T,root)
  t.after(world.dispose)
  const s = {seed:17,flight:{},voyage:{records:{}}}
  loadSector(s,'rings')
  s.entities = s.entities.filter(e => ['wreck','relay','pod'].includes(e.id))
  function update(time) {
    s.time = time
    world.update(s,1/60)
    root.updateMatrixWorld(true)
  }
  update(0)
  const wreck = root.getObjectByName('wreck')
  const finish = name => wreck.children.find(o => o.material?.name === name).material
  return {s,root,world,wreck,finish,update}
}

test('Sable and its debris stay inside the contact sphere throughout the roll', geometry, t => {
  const {s,wreck,update} = visit(t)
  const contact = byId(s,'wreck')
  const meshes = []
  wreck.traverse(o => {
    assert.equal(o.layers.mask,1)
    assert.ok(!o.isLight)
    if (o.isMesh) meshes.push(o)
  })
  // The four original batches plus the budget for the postal deck.
  assert.ok(meshes.length <= 16)
  const point = new T.Vector3(), transform = new T.Matrix4(), instance = new T.Matrix4()
  const centre = new T.Vector3().fromArray(contact.p)
  for (const time of [0,46,136,713,3600]) {
    update(time)
    assert.deepEqual(wreck.position.toArray(),contact.p)
    assert.deepEqual(wreck.scale.toArray(),[1,1,1])
    assert.equal(wreck.rotation.z,.13+.054*Math.sin(time*.034))
    let max = 0
    for (const mesh of meshes) {
      const vertices = mesh.geometry.attributes.position
      for (let j = 0; j < (mesh.isInstancedMesh ? mesh.count : 1); j++) {
        transform.copy(mesh.matrixWorld)
        if (mesh.isInstancedMesh) {
          mesh.getMatrixAt(j,instance)
          transform.multiply(instance)
        }
        for (let i = 0; i < vertices.count; i++) {
          point.fromBufferAttribute(vertices,i).applyMatrix4(transform)
          max = Math.max(max,point.distanceTo(centre))
        }
      }
    }
    assert.ok(max > 130 && max <= contact.r,'Unexpected radius '+max)
  }
})

test('the relay approach has a clear view of the shutter, rim and emergency lights', geometry, t => {
  const {s,wreck,update} = visit(t)
  const toRelay = new T.Vector3().fromArray(byId(s,'relay').p).sub(wreck.position).normalize()
  const eye = new T.Vector3(), target = new T.Vector3(), ray = new T.Raycaster()
  function first(x,y,z) {
    wreck.localToWorld(target.set(x,y,z))
    ray.set(eye,target.sub(eye).normalize())
    return ray.intersectObject(wreck)[0]
  }
  for (const [time,clearance] of [[0,310],[46,240],[139,33],[1200,240]]) {
    update(time)
    eye.copy(wreck.position).addScaledVector(toRelay,byId(s,'wreck').r+clearance)
    const door = first(37,-14,22.9)
    assert.ok(Math.abs(wreck.worldToLocal(door.point).z-22.9)<.1)
    for (const sign of [-1,1]) {
      assert.equal(first(37+sign*7.5,-9.65,25.2).object.material.name,'Transfer hatch')
      assert.equal(first(37+sign*16.6,7.25,23).object.name,'Sorter feeds')
    }
    assert.equal(first(-6.75,-3.5,15.1).object.material.name,'Emergency bus')
  }
})

test('the scan wakes the lift, restoring power sequences the feeds and cutting the wire silences Sable', geometry, t => {
  const {s,root,wreck,finish,update} = visit(t)
  const lock = finish('Transfer hatch').color, fault = finish('Emergency bus').color
  const feeds = wreck.getObjectByName('Sorter feeds').instanceColor.array
  const pod = root.getObjectByName('pod')
  const podLights = () => pod.children.filter(o => o.material?.isMeshBasicMaterial)
    .map(o => o.material.color.toArray())
  const dim = fault.r
  update(.3)
  assert.ok(fault.r > dim && lock.r > lock.b)
  byId(s,'wreck').scanned = true
  update(.3)
  assert.ok(lock.b > lock.r)
  assert.ok(feeds.every(c => c === 0))

  s.voyage.records = {sable:true,switchboard:true}
  update(3.3)
  const answer = feeds.slice()
  assert.ok(lock.g > lock.b && feeds[0] > feeds[3])
  update(3.72)
  assert.ok(feeds[3] > feeds[0])
  const podSignal = podLights()
  Object.assign(s.voyage.records,{post:true,darkroom:true,wire:true,seal:true})
  const before = structuredClone(s)
  update(3.72)
  assert.deepEqual(s,before)
  assert.ok(feeds.every(c => c === 0))
  assert.deepEqual(lock.toArray(),[0,0,0])
  assert.deepEqual(fault.toArray(),[0,0,0])
  assert.deepEqual(podLights(),podSignal)
  s.voyage.records = {sable:true,switchboard:true}
  update(3.3)
  assert.deepEqual(feeds,answer)
})

test('the wreck shader uses live lamp colours and releases its shared texture once', geometry, t => {
  const {world,finish} = visit(t)
  const shader = {...T.ShaderLib.standard,uniforms:{}}
  finish('Sable plating').onBeforeCompile(shader)
  assert.match(shader.vertexShader,/vSable = position/)
  assert.match(shader.fragmentShader,/texture2D\(sableNoise/)
  assert.match(shader.fragmentShader,/#include <opaque_fragment>/)
  assert.equal(shader.uniforms.sableLock.value,finish('Transfer hatch').color)
  assert.equal(shader.uniforms.sableFault.value,finish('Emergency bus').color)
  let releases = 0
  shader.uniforms.sableNoise.value.addEventListener('dispose',()=>releases++)
  world.dispose()
  world.dispose()
  assert.equal(releases,1)
})

test('individual sheets and shards replay from simulation time and release their buffers', geometry, t => {
  const {s,root,world,wreck,update} = visit(t)
  const fragments = ['Loose mail','Torn metal'].map(name => wreck.getObjectByName(name).children[0])
  const initial = fragments.map(mesh => mesh.instanceMatrix.array.slice())
  let releases = 0
  for (const mesh of fragments) {
    assert.ok(mesh.isInstancedMesh && mesh.count>1)
    mesh.addEventListener('dispose',()=>releases++)
    mesh.geometry.addEventListener('dispose',()=>releases++)
  }
  update(180)
  fragments.forEach((mesh,i) => assert.notDeepEqual(mesh.instanceMatrix.array,initial[i]))
  update(0)
  fragments.forEach((mesh,i) => assert.deepEqual(mesh.instanceMatrix.array,initial[i]))
  loadSector(s,'berth')
  update(1)
  assert.equal(root.getObjectByName('wreck'),undefined)
  assert.equal(releases,4)
  loadSector(s,'rings')
  update(0)
  for (const [i,name] of ['Loose mail','Torn metal'].entries()) {
    const rebuilt = root.getObjectByName(name).children[0]
    assert.notEqual(rebuilt,fragments[i])
    assert.deepEqual(rebuilt.instanceMatrix.array,initial[i])
  }
  world.dispose()
  assert.equal(releases,4)
})
