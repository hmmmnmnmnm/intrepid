import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { createTerrain } from '../terrain.mjs'

const require = createRequire(new URL('../../viewer/package.json', import.meta.url))
let THREE
try {
  THREE = require('three')
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error
}

const options = { skip: !THREE && 'Requires the viewer Three.js dependency' }
const worlds = ['rocky', 'moon', 'atmosphere']

function checkScree(mesh, place) {
  const { gravel, contacts } = mesh.material.uniforms
  const grains = gravel.value.image.data
  assert(gravel.value.generateMipmaps && gravel.value.anisotropy >= 2)
  let glints = 0
  for (let i = 3; i < grains.length; i += 4) if (grains[i] > 200) ++glints
  assert(glints > 0 && glints < grains.length / 40, 'reflective facets are sparse')
  assert(mesh.count > 800 && mesh.count <= 1600)
  const matrix = new THREE.Matrix4()
  const p = new THREE.Vector3(), scale = new THREE.Vector3(), spin = new THREE.Quaternion()
  const route = [[0,-46.45], [-8.1,-69], [-18,-108], [29,-121], [0,-46.45]]
  const cables = route.slice(1).map(([x,z], i) =>
    new THREE.Line3(new THREE.Vector3(route[i][0],0,route[i][1]), new THREE.Vector3(x,0,z)))
  const closest = new THREE.Vector3()
  const { data, width } = contacts.value.image
  let near = 0, grounded = 0
  for (let i = 0; i < mesh.count; ++i) {
    mesh.getMatrixAt(i, matrix)
    matrix.decompose(p, spin, scale)
    const { x, y, z } = p
    const r = 1.25 * Math.max(scale.x, scale.z) // allow for vertex shader bevels
    assert(y < 0 && y > -scale.y && scale.y < .24, 'low, partially buried chips')
    assert(Math.abs(x) - r > 26 || z + r < -46 || z - r > 48, 'clear hull')
    if (z + r >= -53 && z <= -46) assert(Math.abs(x) - r > 2.3, 'clear lift')
    if (place === 'moon') {
      if (z - r <= -52.5 && z >= -64) assert(Math.abs(x) - r > 3.6, 'clear approach lights')
      if (z - r <= -63 && z + r >= -124) assert(Math.abs(x) - r > 25, 'clear station')
    } else {
      for (const cable of cables) {
        cable.closestPointToPoint(p, true, closest)
        assert(closest.distanceTo(p) > 1.7 + r, 'clear cable and markers')
      }
    }
    if (Math.abs(x) < 6 && z > -56 && z < -50) ++near
    if (Math.abs(x) < 44 && Math.abs(z + 86) < 44) {
      const u = Math.floor((x/96 + .5)*width), v = Math.floor(((z+86)/96 + .5)*width)
      assert(data[u + v*width] < 255, 'contact shadow registered to chip')
      ++grounded
    }
  }
  assert(near > 5 && grounded > 350)
}

function checkMarsh(sedge, basin, seaLevel) {
  const { marsh, soundings } = basin.material.uniforms
  const { data, width } = marsh.value.image
  const sample = (x,z,c) => data[4*(Math.floor((x+56)*width/128) + width*Math.floor((z+152)*width/128))+c]
  let wet = 0
  for (let i = 1; i < data.length; i += 4) if (data[i] > 0) ++wet
  assert(wet > 0 && wet < .03 * width*width, 'only isolated hollows retain water')
  for (const [x,z] of [[0,-48],[-5.3,-61.5],[7.35,-92.5],[33.1,-124.8]]) {
    assert(sample(x,z,0) > 235, 'wear follows the service lead')
  }
  // Intersect the ray to the mirrored landmark with the level ground.
  for (const [x,z,a,h,b] of [[0,-48,-2.86,23.23,-95.73], [-5.3,-61.5,-2.86,23.23,-95.73],
    [7.35,-92.5,34,17.01,-118.3]]) {
    const t = 1.68/(1.68+h)
    assert(sample(x+t*(a-x),z+t*(b-z),1) > 200, 'a wet spot catches the relay or glass ribs')
  }
  const { data: depth } = soundings.value.image
  const i = depth.findIndex(d => d > 80 && d < 210)
  assert(i >= 0)
  const start = new THREE.Vector3(((i%256)-127.5)*3, 1000, (Math.floor(i/256)-127.5)*3 - 37.5)
  const ray = new THREE.Raycaster(start, new THREE.Vector3(0,-1,0))
  const [hit] = ray.intersectObject(basin,false)
  assert(Math.abs((seaLevel-hit.point.y)/6 - depth[i]/255) <= 1/255, 'shallow band follows the seabed')

  const m = new THREE.Matrix4(), p = new THREE.Vector3(), size = new THREE.Vector3(), spin = new THREE.Quaternion()
  const sites = [[-16,-74,-5,-62],[-45,-99,-14,-81],[-5,-101,7.5,-93],[21,-143,47,-119]]
  assert(sedge.count > 1000 && sedge.count <= 2048)
  for (let j = 0; j < sedge.count; ++j) {
    sedge.getMatrixAt(j,m)
    m.decompose(p,spin,size)
    const { x, y, z } = p
    const r = .54*size.x + .24*size.y
    assert(y === 0 && z+r < -48 && size.y < .36, 'knee-high growth beyond the lift')
    assert(sample(x,z,0) < 108 && sample(x,z,1) < 81 && sample(x,z,3) > 0, 'roots clear the treads and pools')
    for (const [l,b,h,t] of sites) assert(x+r < l || x-r > h || z+r < b || z-r > t, 'clear station')
  }
}

for (const place of worlds) {
  test(place + ' has a level landing plain, unobstructed paths and a bounded scene', options, () => {
    const group = new THREE.Group()
    const api = createTerrain(THREE, group, place, 7)
    const part = name => group.children.find(o => o.name.endsWith('/ ' + name))
    assert(group.children.length <= 6)
    assert(group.children.every(o => o.isMesh && o.layers.mask === 1))
    assert.equal(part('Sky').material.transparent, false)
    assert.equal(part('Sky').material.depthWrite, false)
    assert.equal(part('Basin').receiveShadow, true)
    const resources = new Set()
    let triangles = 0
    for (const mesh of group.children) {
      const { geometry, material } = mesh
      resources.add(material).add(geometry)
      if (mesh.isInstancedMesh) resources.add(mesh)
      for (const uniform of Object.values(material.uniforms)) {
        if (!uniform.value?.isTexture) continue
        assert(uniform.value.isDataTexture)
        resources.add(uniform.value)
      }
      for (const a of Object.values(geometry.attributes)) assert(a.array.every(Number.isFinite))
      triangles += (geometry.index?.count ?? geometry.attributes.position.count) / 3 *
                   (geometry.instanceCount ?? mesh.count ?? 1)
    }
    assert(triangles < 125000)

    // Intersection tests use a probe with normal raycasting. Scene scenery
    // itself is excluded from gameplay picking.
    const basin = new THREE.Mesh(part('Basin').geometry, part('Basin').material)
    const ray = new THREE.Raycaster()
    const probes = [[-115, -175], [115, -175], [115, 100], [-115, 100],
      [0, -48], [0, 0], [0, 44], [-75, -155], [75, -65]]
    if (place === 'atmosphere') probes.push([-.19,-51.2], [-5.3,-61.5], [7.35,-92.5], [33.1,-124.8])
    for (const [x, z] of probes) {
      ray.set(new THREE.Vector3(x, 5, z), new THREE.Vector3(0, -1, 0))
      const [hit] = ray.intersectObject(basin, false)
      assert(hit && Math.abs(hit.point.y) < .00001, 'ground at ' + [x, z])
      assert(hit.face.normal.y > .99999)
    }
    const free = new THREE.Box3(new THREE.Vector3(-115, -5, -175), new THREE.Vector3(115, 50, 100))
    if (place !== 'atmosphere') checkScree(part('Scree'), place)
    for (const mesh of group.children.filter(o => o.isInstancedMesh)) {
      if (mesh === part('Scree') || mesh === part('Sedge')) continue
      const transform = new THREE.Matrix4(), bounds = new THREE.Box3()
      assert(mesh.count > 0)
      mesh.geometry.computeBoundingBox()
      for (let i = 0; i < mesh.count; ++i) {
        mesh.getMatrixAt(i, transform)
        bounds.copy(mesh.geometry.boundingBox).applyMatrix4(transform).expandByScalar(.5)
        assert(!free.intersectsBox(bounds), mesh.name + ' intrudes into the walking area')
      }
    }
    if (place === 'rocky') {
      const cap = part('Caprock')
      const p = cap.geometry.attributes.position
      for (let i = 0; i < p.count; ++i) assert(!free.containsPoint(new THREE.Vector3().fromBufferAttribute(p, i)))
      const cliffs = new THREE.Mesh(cap.geometry, cap.material)
      for (const landmark of [[.53, .155, -1], [-.36, .322, -1]]) {
        ray.set(new THREE.Vector3(0, 1.68, -48), new THREE.Vector3(...landmark).normalize())
        assert.equal(ray.intersectObjects([basin, cliffs], false).length, 0)
      }
    } else if (place === 'moon') {
      assert(!part('Wind'))
      const ice = part('Sky').material.uniforms.divisions.value
      assert(ice.generateMipmaps)
      const alpha = r => ice.image.data[4*Math.floor((r-1.1)*ice.image.width/1.2)+3]
      assert(alpha(1.73) > 160 && alpha(1.875) === 0 && alpha(2) > 128)
      ray.set(new THREE.Vector3(0, 1.68, -48), new THREE.Vector3(-.175, .267, -1).normalize())
      assert.equal(ray.intersectObject(basin, false).length, 0)
    } else {
      part('Lagoon').geometry.computeBoundingBox()
      basin.geometry.computeBoundingBox()
      const seaLevel = part('Lagoon').geometry.boundingBox.max.y
      assert(seaLevel < 0 && basin.geometry.boundingBox.min.y < seaLevel)
      assert(part('Shore pine').count > 30)
      checkMarsh(part('Sedge'), basin, seaLevel)
    }

    const uniforms = part('Basin').material.uniforms
    const flight = { approach: { active: true, kind: 'land', progress: .55 } }
    api.update(flight, .25, { position: { y: 180 } })
    assert.equal(uniforms.settled.value, 0)
    if (part('Wind')) assert(!part('Wind').visible)
    if (part('Scree')) assert(!part('Scree').visible)
    if (part('Sedge')) assert(!part('Sedge').visible)
    api.update({ paused: true }, 1, { position: { y: 1.68 } })
    assert.equal(uniforms.settled.value, 1)
    if (part('Wind')) assert(part('Wind').visible)
    if (part('Scree')) assert(part('Scree').visible)
    if (part('Sedge')) assert(part('Sedge').visible)
    assert.equal(uniforms.seconds.value, .25)

    const otherLayer = new THREE.Group()
    group.add(otherLayer)
    let disposed = 0
    for (const r of resources) r.addEventListener('dispose', () => { ++disposed })
    api.dispose()
    api.dispose()
    assert.equal(disposed, resources.size)
    assert.deepEqual(group.children, [otherLayer])
  })
}
