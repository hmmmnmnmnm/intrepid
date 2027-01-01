// Run on a staged release, or directly from viewer/ after publication.
// No WebGL, network, external assets or browser are required.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inside } from './control/deck.js'
import { tubeContains, tubeEye } from './control/trunks.js'
import { presets } from './presets.js'
import { covers } from './control/mission.js'

const read = path => readFileSync(new URL(path, import.meta.url))
const json = path => JSON.parse(read(path))
const binary = read('payload/Intrepid.glb')
const end = 20 + binary.readUInt32LE(12)
const gltf = JSON.parse(binary.subarray(20, end))
const meta = json('payload/manifest.json')
const nav = json('control/deck.json')
const ship = json('../ship.json')
const plan = json('../model/plan.json')
const names = Object.keys(meta.groups)

test('compressed geometry, lights, door pivots and visibility refer to the same export', () => {
  assert.equal(binary.toString('ascii', 0, 4), 'glTF')
  assert.equal(binary.readUInt32LE(4), 2)
  assert.equal(binary.readUInt32LE(8), binary.length)
  assert.equal(binary.readUInt32LE(end) + end + 8, binary.length)
  assert.ok(gltf.extensionsRequired.includes('EXT_meshopt_compression'))
  assert.ok(gltf.buffers.every(buffer => !buffer.uri))
  assert.equal(meta.doors.length, ship.magazine.doors*ship.missionBays.length)
  assert.ok(meta.lights.length > 0)
  assert.deepEqual(json('payload/visibility.json').names, names)
  for (const name of names) {
    const node = gltf.nodes.find(n => n.name === name)
    assert.equal(node?.extras?.section, meta.groups[name], name)
    assert.ok(meta.bounds[name].flat().every(Number.isFinite), name)
  }
  const mount=gltf.nodes.findIndex(n=>n.name===meta.turret)
  assert(mount>=0 && gltf.scenes[gltf.scene??0].nodes.includes(mount))
  assert.equal(meta.fuel.length,8)
  for(const gate of ['fuelP','fuelS','reactP','reactS']){
    const cfg=gate.startsWith('react')?ship.reactantPorts:ship.fuelPorts
    const leaves=meta.fuel.filter(m=>m.gate===gate)
    assert.equal(leaves.length,2)
    assert(Math.abs(leaves[0].slide[2]+leaves[1].slide[2])<.0001)
    for(const {name,drop,slide,release} of leaves){
      assert(meta.bounds[name]&&drop[1]>0&&Math.abs(Math.hypot(...drop)-cfg.setback)<.0001)
      assert(Math.abs(Math.hypot(...slide)-cfg.slide)<.0001&&release>0&&release<1)
    }
  }
  assert.equal(meta.scoops.length,12)
  for(const {name,delta,upper,inboard,setback,side} of meta.scoops){
    const [lo,hi]=meta.bounds[name]
    assert(side<0 ? hi[0]<-10 : lo[0]>10)
    assert(inboard*side<0 && setback>0)
    assert(Math.abs((lo[1]+hi[1])*.5+delta-1.25-(upper?1:-1)*.566)<.004)
  }
  assert.equal(meta.deployment.cargo.length, 2)
  assert.equal(meta.deployment.cabin.length, 8)
  for (const {name, pivot} of [...meta.doors,...meta.deployment.cargo,...meta.deployment.cabin]) {
    const node = gltf.nodes.find(n => n.name === name)
    assert.ok(node.translation.every((x, i) => Math.abs(x - pivot[i]) < .001), name)
  }
})

test('plan, interchangeable cartridges and hinge axes agree at every dorsal station', () => {
  const {missionBays, magazine} = ship
  assert.deepEqual(plan.missionBays, missionBays)
  assert.deepEqual(plan.overhaulDeck,ship.overhaulDeck)
  // Every pack finishes flush with the level deck at the head of the slope.
  const deck=ship.overhaulDeck[1][1]
  for (const [i, {id, station, rise}] of missionBays.entries()) {
    // Each deck opening runs 40 mm past both ends of its cartridge.
    if (i) assert.ok(Math.abs(station-missionBays[i-1].station-magazine.length-.08-1)<1e-9, 'one metre between packs')
    const slot = plan.areas.find(a => a.id === (i ? 'magazine'+id : 'magazine'))
    assert.equal(slot.y, station)
    const modules = names.filter(n => meta.modules[n]?.bay === id)
    const lids = meta.doors.filter(d => modules.includes(d.name))
    assert.equal(lids.length, magazine.doors)
    for (const {pivot, gate, name} of lids) {
      const cover = covers.find(c => c.id===gate)
      assert.ok(Math.abs(cover.y-(magazine.roof+rise+.403))<1e-6)
      {
        assert.ok(Math.abs(pivot[1]+.056-deck)<.001,gate)
        assert.ok(Math.abs(meta.bounds[name][1][1]-deck)<.004,name)
        assert.ok(Math.abs(cover.y-deck)<.001,gate)
      }
      const j = Number(gate.slice(3)) - (i * magazine.doors + 1)
      assert.ok(j >= 0 && j < magazine.doors)
      assert.ok(Math.abs(pivot[2]-station-(j < 2 ? -.5 : .5)*magazine.doorSpan[1]) < .001, gate)
    }
    for (const pack of ['missiles', 'survey']) {
      const body = modules.find(n => !lids.some(d => d.name===n) && meta.modules[n].pack===pack)
      const [lo,hi] = meta.bounds[body]
      assert.ok(Math.abs(.5*(lo[2]+hi[2])-station)<.001,body+' is off centre')
      assert.ok(lo[2]>=station-magazine.length/2-.001 && hi[2]<=station+magazine.length/2+.001,body)
      assert.ok(lo[1]>=magazine.base+rise-.001 && lo[1]>ship.crewHeight,body)
      if(pack==='survey') assert.ok(Math.abs(hi[1]-deck)<.003,body)
    }
  }
  const gap = ship.stations.at(-1)-missionBays.at(-1).station-(magazine.length+.663)/2
  assert.ok(gap>=.048 && gap<.049, 'aft coaming to fixed stern shield')
})

function primitives(node) {
  const own = gltf.meshes[node.mesh]?.primitives ?? []
  return own.concat((node.children ?? []).flatMap(i => primitives(gltf.nodes[i])))
}

test('EVA banks and surface party carry the same survey suit maps', () => {
  const pad = read('payload/Berth.glb')
  for (const [bytes, locker] of [[binary, true], [pad, false]]) {
    const start = 20 + bytes.readUInt32LE(12)
    const doc = locker ? gltf : JSON.parse(bytes.subarray(20, start))
    const suit = doc.materials.findIndex(m => m.name === 'surfaceSuit')
    assert.ok(suit >= 0)
    const material = doc.materials[suit]
    const pbr = material.pbrMetallicRoughness
    for (const [key, map] of [['base', pbr.baseColorTexture], ['metalrough', pbr.metallicRoughnessTexture], ['normal', material.normalTexture]]) {
      const image = doc.images[doc.textures[map.index].source]
      assert.equal(image.mimeType, 'image/jpeg')
      const view = doc.bufferViews[image.bufferView]
      const offset = start + 8 + (view.byteOffset ?? 0)
      assert.ok(bytes.subarray(offset, offset + view.byteLength).equals(read('../model/assets/crew/' + key + '.jpg')), key)
    }
    const meshes = new Set()
    let copies = 0
    for (const node of doc.nodes) {
      const surfaces = doc.meshes[node.mesh]?.primitives.filter(p => p.material === suit)
      if (!surfaces?.length) continue
      meshes.add(node.mesh)
      for (const { attributes } of surfaces) {
        assert.ok(attributes.TEXCOORD_0 != null)
        const tangent = doc.accessors[attributes.TANGENT]
        assert.equal(tangent?.type, 'VEC4', 'carry the fabric tangent basis into the viewer')
        assert.equal(tangent.count, doc.accessors[attributes.POSITION].count)
      }
      if (locker) {
        const instance = node.extensions.EXT_mesh_gpu_instancing.attributes
        copies += doc.accessors[instance.TRANSLATION].count
      }
    }
    assert.ok(meshes.size)
    if (locker) {
      assert.equal(meshes.size, 1)
      assert.equal(copies, 8)
    }
  }
})

for (const [section, key] of [
  ['Crew deck / Command', 'lcd.panorama'],
  ['Crew deck / Command', 'lcd.console1'],
  ['Crew deck / Command', 'lcd.console2'],
  ['Crew deck / Command', 'lcd.overhead'],
  ['Crew deck / Command', 'lcd.track'],
  ['Crew deck / Command / Helm / Flight console', 'lcd.console0'],
  ['Crew deck / Command / Helm / Flight console', 'lcd.trim'],
  ['Crew deck / Command / Operations / Flight console', 'lcd.console3'],
  ['Crew deck / Command / Operations / Flight console', 'lcd.limits'],
  ['Crew deck / Command / Command / Flight console', 'lcd.console4'],
  ['Crew deck / Command / Command / Flight console', 'lcd.console1'],
  ['Crew deck / Accommodation / Lounge', 'lcd.horizon']
]) {
  test(key + ' uses the current image in ' + section, () => {
    const name = names.find(n => meta.groups[n] === section)
    const node = gltf.nodes.find(n => n.name === name)
    const primitive = primitives(node).find(p => gltf.materials[p.material].name === key)
    assert.ok(primitive && primitive.attributes.TEXCOORD_0 != null, section)
    const surface = gltf.materials[primitive.material]
    assert.ok(surface.emissiveFactor.some(v => v > 0))
    const image = gltf.images[gltf.textures[surface.emissiveTexture.index].source]
    assert.equal(image.mimeType, 'image/png')
    const view = gltf.bufferViews[image.bufferView]
    const offset = end + 8 + (view.byteOffset ?? 0)
    const png = binary.subarray(offset, offset + view.byteLength)
    assert.ok(png.equals(read('../model/assets/' + key + '.png')), 'outdated screen image')
  })
}

test('all camera starts, passages, stairs and cargo extensions match the ship', () => {
  assert.deepEqual(nav.stairs, plan.stairs)
  assert.deepEqual(nav.tubes,plan.tubes)
  assert.deepEqual(nav.tubes,ship.tubes)
  assert.equal(nav.stairs.offset, ship.bayStairs.offset)
  assert.equal(nav.bayFore, ship.stations.at(-2))
  assert.equal(nav.halfBay * 2, ship.bayWidth)
  assert.equal(nav.crossing, ship.bridge.exitStation)
  assert.equal(inside(0, ship.stations[6]), false)
  for (const sign of [-1, 1]) {
    assert.ok(inside(sign * 3.8, nav.crossing))
    assert.ok(inside(sign * (ship.cargoHatches.inner + ship.cargoHatches.outer) / 2, ship.cargoEnd - 1.05))
    assert.ok(inside(sign * ship.bayStairs.entry, ship.bayStairs.station))
    assert.ok(inside(sign * ship.bayStairs.bottom, ship.bayStairs.station))
  }
  const hold = names.find(n => meta.groups[n] === 'Vehicle deck / Hold')
  assert.ok(meta.bounds[hold][1][2] >= ship.cargoEnd - .01)
  for (const p of presets) {
    if(p.pod){
      assert.ok(Math.abs(p.eye[2]-ship.escapePod.station)<ship.escapePod.length/2)
      assert.ok(p.eye[1]<ship.escapePod.top && p.eye[1]>ship.escapePod.base)
    } else if (p.tube) {
      assert.ok(tubeContains(p.eye[0],p.eye[2],p.tube),p.id)
      assert.ok(Math.abs(p.eye[1]-tubeEye(p.tube,p.eye[2]))<.003,p.id)
    } else if (p.mode === 'walk') assert.ok(inside(p.eye[0], p.eye[2]), p.id)
  }
})

test('web, local and single-file pages carry the same viewer and ship', () => {
  const page = read('index.html').toString()
  const single = read('../Intrepid.html').toString()
  const fallback = read('payload/scout.js').toString()
  assert.ok(fallback.includes('globalThis.SC07_DATA="' + binary.toString('base64') + '"'))
  assert.ok(single.includes(fallback))
  assert.ok(single.includes('SC07_SINGLE=true'))
  assert.ok(page.includes('payload/Intrepid.glb'))
  assert.ok(page.includes('iv-bridge'))
  assert.ok(single.includes(page.slice(page.indexOf('<script>/*!'))))
  for (const name of names) assert.ok(page.includes(name), name)
})

import { viewHash, viewRoute } from './routes.js'

test('shared fitting links preserve each commanded position at a valid camera', () => {
  for (const [fragment, expected] of [
    ['#foredeck?turret=0',{turret:false}],
    ['#orbit?turret=0',{turret:false}],
    ['#guest?bunks=1', {bunks:true}],
    ['#quarters?bunks=1', {bunks:true}],
    ['#commandplan?bridgeSeats=1', {bridgeSeats:true}],
    ['#auxseat?shopSeats=1', {shopSeats:true}],
    ['#deckplan?bunks=1&bridgeSeats=1&shopSeats=1', {bunks:true,bridgeSeats:true,shopSeats:true}],
    ['#loadingplan?cargo=0&ramp=0', {cargo:false,ramp:false}],
    ['#rampfoot?ramp=0', {ramp:false}],
    ['#apron?cargo=1', {cargo:true}],
    ['#magazine?doors=0', {doors:false}],
    ['#boarding?lift=0', {lift:false}],
    ['#surface?lift=1', {lift:true}],
    ['#apron?cargo=1&ramp=0&lift=1', {cargo:true,ramp:false,lift:true}],
    ['#ride', {}]
  ]) {
    const {preset,pose} = viewRoute(fragment)
    assert.deepEqual(pose, expected)
    assert.equal(viewHash(preset, pose),fragment)
  }
  for (const preset of presets) assert.equal(viewRoute(viewHash(preset, {})).preset, preset)
})

test('deep links cannot override walk safety or deploy freight hatches in flight', () => {
  for (const id of ['orbit','walkout','receiving','guest','ride','bayplan']) {
    assert.deepEqual(viewRoute(id+'?cargo=1&ramp=0&lift=1&zone=car&landed=1&section=-3&bunks=.72&__proto__=1').pose,{})
  }
  assert.equal(viewRoute('#unknown?cargo=1'),undefined)
})
