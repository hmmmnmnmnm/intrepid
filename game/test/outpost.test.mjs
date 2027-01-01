import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { createOutpost } from '../outpost.mjs'

// Use the viewer's installed Three or NODE_PATH. No renderer or DOM needed.
const require = createRequire(new URL('../../viewer/package.json', import.meta.url))
let THREE
try {
  THREE = require('three')
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error
}

function check(name, run) {
  test(name, {skip: !THREE && 'Requires the viewer Three.js dependency'}, t => {
    const parent = new THREE.Group()
    const post = createOutpost(THREE, parent, 'moon', 7)
    t.after(post.dispose)
    parent.updateMatrixWorld(true)
    const root = parent.children[0]
    const part = id => root.getObjectByName('Nacre / ' + id)
    run({parent, root, part, ...post})
  })
}

check('a suited walker has clearance from the lift through both wing doors and into Control', ({sites, colliders}) => {
  assert.deepEqual(sites.map(s => s.id), ['airlock', 'quarters', 'lab', 'recorder'])
  for (const [x0,z0,x1,z1] of colliders) {
    assert.ok(-75 <= x0 && x0 < x1 && x1 <= 75)
    assert.ok(-155 <= z0 && z0 < z1 && z1 <= -65)
  }
  // Intersect the full swept rectangle with each wall. Include an extra
  // 10 cm beyond the .3 m shore controller radius on either side.
  function clear(x,z,u,v) {
    const obstacle = colliders.find(([a,b,c,d]) =>
      Math.min(x,u)-.4 < c && Math.max(x,u)+.4 > a &&
      Math.min(z,v)-.4 < d && Math.max(z,v)+.4 > b)
    assert.equal(obstacle, undefined, 'obstruction along ' + [x,z,u,v])
  }
  clear(0,-48,0,-104.68)
  for (const {p:[x,y,z],range} of sites) {
    assert.equal(range, 3)
    assert.ok(y >= 1 && y <= 2)
    clear(0,z,x,z)
  }
})

check('the marked instruments are visible from their approaches and the windows open onto the moon', ({root,sites}) => {
  const solid = root.children.filter(m => !m.material.transparent && !m.material.alphaTest)
  function sight(from, to, extra = 0) {
    const eye = new THREE.Vector3(...from)
    const aim = new THREE.Vector3(...to).sub(eye)
    const distance = aim.length()
    const ray = new THREE.Raycaster(eye, aim.normalize(), .04, distance + extra)
    const [first] = ray.intersectObjects(solid, false)
    return first ? first.distance - distance : Infinity
  }
  for (const {id,p} of sites) {
    const from = [0,1.68,id === 'airlock' ? p[2] : -86]
    const beyond = sight(from, p, 3)
    assert.ok(beyond >= 0 && beyond < 3, id + ' needs a visible instrument behind its marker')
  }
  assert.equal(sight([0,1.68,-48], [0,1.68,-104.68]), Infinity)
  // Reproduce the approaches to the three-way sign and Control. Both
  // recording channels must clear the top of the instrument housing.
  assert.equal(sight([-.73,1.68,-68.26], [0,3.13,-74.456]), Infinity)
  for (const [x,y] of [[.88,2.841],[-.51,3.607]]) {
    assert.equal(sight([.21,1.68,-101.75], [x,y,-111.062]), Infinity)
  }
  // On the way back the return duct and the way out above it must be
  // visible through the pressure frame and below the ceiling fixtures.
  for (const z of [-99.3,-96.4,-92.87]) {
    assert.equal(sight([.13,1.68,z], [0,3.29,-89.214]), Infinity)
    for (const x of [-.43,.43]) assert.equal(sight([.13,1.68,z], [x,2.704,-89.164]), Infinity)
  }
  for (const s of [-1,1]) {
    assert.equal(sight([s*4.55,1.68,-105.52], [s*19,2.1,-105.52]), Infinity)
  }
  // Nacre's giant lies along (-.175,.267,-1). It must clear the dishes
  // at the lift and the port observation frame above the watch desk.
  for (const [x,z] of [[0,-48],[-3.62,-104.28]]) {
    assert.equal(sight([x,1.68,z], [x-17.5,28.38,z-100]), Infinity)
  }
})

check('five taps answer across the station and the selected route follows the field map', ({part,update}) => {
  const s = {time:0, evidence:{next:'airlock', found:{}}, shore:{}}
  const sample = part('specimen')
  const spool = part('takeup')
  assert.equal(spool.material.map, part('inlay').material.map)
  assert.ok(spool.geometry.attributes.uv.array.every(v=>v>0 && v<1))
  const lamp = id => part(id).material.color
  update(s,0)
  assert.ok(lamp('airlock').r > lamp('quarters').r)
  s.evidence.found.airlock = true
  s.evidence.next = 'quarters'
  s.shore.mark = 'lab'
  const peaks = []
  let high = false
  for (let i=0;i<430;i++) {
    s.time = i/50
    update(s,.02)
    const next = lamp('echo').r > .75
    if (!high && next) peaks.push(0)
    if (next) peaks[peaks.length-1]++
    high = next
    assert.equal(lamp('echo').r, part('response').material.opacity)
  }
  assert.equal(peaks.length,5)
  assert.ok(Math.min(...peaks.slice(3)) > 1.75*Math.max(...peaks.slice(0,3)))
  assert.ok(lamp('airlock').g > lamp('airlock').r)
  assert.ok(lamp('lab').r > lamp('quarters').r)
  const y = sample.position.y, angle = spool.rotation.z
  update({...s, paused:true, time:2},1)
  assert.equal(sample.position.y,y)
  assert.equal(spool.rotation.z,angle)
  update({...s, time:2},1)
  assert.notEqual(sample.position.y,y)
  assert.notEqual(spool.rotation.z,angle)
})

check('reserve lamps and their pools sag together as the air return stalls', ({part,update}) => {
  const {vertexShader,fragmentShader} = THREE.ShaderLib.lambert
  const shader = {vertexShader,fragmentShader,uniforms:{}}
  const cabin = part('cabin')
  cabin.material.onBeforeCompile(shader)
  assert.match(shader.fragmentShader, /NUM_SPOT_LIGHTS/)
  assert.doesNotMatch(shader.fragmentShader, /NUM_DIR_LIGHTS/)
  assert.match(shader.fragmentShader, /indirectDiffuse = diffuseColor.rgb \* vNacreLight/)
  assert.match(shader.vertexShader, /nacrePower\*nacreFailing/)
  const {nacreFixed,nacreFailing,nacreDirection} = cabin.geometry.attributes
  assert.ok(nacreFixed.normalized && nacreFailing.normalized && nacreDirection.normalized)
  assert.ok(nacreDirection.array.some(v=>v<0) && nacreDirection.array.some(v=>v>0))
  assert.ok(nacreFailing.array.some(v=>v>0) && nacreFailing.array.some(v=>v===0))
  const rotation = part('impeller').rotation
  function travel(time) {
    update({time},0)
    const start = rotation.x
    update({time:time+.16},.16)
    const light = shader.uniforms.nacrePower.value
    assert.equal(light, part('fault').material.color.r)
    assert.equal(light, part('flutter').material.opacity)
    return {light, angle: Math.abs(rotation.x-start)}
  }
  const normal = travel(0), sag = travel(4.82)
  assert.ok(sag.angle < normal.angle/5)
  assert.ok(sag.light < normal.light/2)
})

check('one shadow crosses the sealed duct only when leaving Control after the discovery', ({part,update}) => {
  const {position,color} = part('return duct').geometry.attributes
  const baseline = color.array.slice()
  const camera = new THREE.PerspectiveCamera(72,16/9,.04,62000)
  camera.position.set(-3,1.68,-104)
  camera.rotation.y = Math.PI
  const pose = () => [...camera.position.toArray(), ...camera.quaternion.toArray(), camera.fov]
  const before = pose()
  function step(z,dt,nacre=true,outside=true,paused=false) {
    const s = {view:'walk',paused,shore:{p:[.2,1.68,z]},voyage:{outside},evidence:{nacre}}
    const snapshot = structuredClone(s)
    update(s,dt,camera)
    assert.deepEqual(s,snapshot)
    assert.deepEqual(pose(),before)
    // The effect can only interrupt the existing emission.
    assert.ok(color.array.every((v,i)=>v>=0 && v<=baseline[i]))
  }
  function light(region) {
    let now = 0, rest = 0
    for (let i=0;i<position.count;i++) {
      if (region(position.getX(i),position.getY(i),position.getZ(i))) {
        now += color.getY(i)
        rest += baseline[3*i+1]
      }
    }
    assert.ok(rest>0)
    return now/rest
  }
  const left = (x,y,z)=>x>1.9 && y>1 && z<-89.28
  const right = (x,y,z)=>x< -1.9 && y>1 && z<-89.28
  const top = (x,y)=>Math.abs(x)<.32 && y>2.45 && y<2.95
  const deck = (x,y)=>Math.abs(x)<.28 && y<.2
  step(-103,.1,false)
  step(-99,.5,false)
  step(-97,.5)
  step(-103,.2,true,false)
  step(-99,.5)
  step(-103,.2)
  step(-99.72,.5)
  assert.equal(color.version,0)
  step(-99.3,.5)
  assert.ok(light(left)<.6 && light(right)===1 && light(top)===1)
  step(-97.4,.6)
  assert.ok(light(top)<.15 && light(deck)<.15)
  const held = color.version
  step(-97.4,6,true,true,true)
  assert.equal(color.version,held)
  step(-95.2,.8)
  assert.ok(light(right)<.6 && light(left)===1 && light(top)===1)
  step(-93,.6)
  assert.deepEqual(color.array,baseline)
  const finished = color.version
  step(-103,4)
  step(-99,.5)
  step(-97,.6)
  assert.equal(color.version,finished)
})

check('the projected shell shades the ground to port without covering the landing strip', ({part}) => {
  const shadow = part('penumbra')
  const {width,height,data} = shadow.material.map.image
  function opacity(x,z) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x,1,z), new THREE.Vector3(0,-1,0))
    const [{uv}] = ray.intersectObject(shadow)
    return data[4*(Math.floor(uv.y*height)*width+Math.floor(uv.x*width))+3]
  }
  assert.equal(opacity(-21,-81),255)
  assert.equal(opacity(19,-81),0)
  assert.equal(opacity(0,-55),0)
})

check('batches fit the surface budget and release only their own resources', ({parent,root,dispose}) => {
  const sibling = new THREE.Group()
  parent.add(sibling)
  const objects = new Map()
  let triangles = 0, bytes = 0
  const n = new THREE.Vector3()
  assert.ok(root.children.length <= 22)
  for (const mesh of root.children) {
    assert.ok(mesh.isMesh && !Array.isArray(mesh.material))
    const {geometry,material} = mesh
    const {attributes,index} = geometry
    bytes += index.array.byteLength
    for (const a of Object.values(attributes)) {
      assert.equal(a.count,attributes.position.count)
      assert.ok(a.array.every(Number.isFinite))
      bytes += a.array.byteLength
    }
    if (attributes.normal) {
      for (let i=0;i<attributes.normal.count;i++) {
        const length = n.fromBufferAttribute(attributes.normal,i).length()
        assert.ok(Math.abs(length-1)<.001)
      }
    }
    assert.ok(index.array.every(i => i < attributes.position.count))
    triangles += index.count / 3
    for (const resource of [geometry, material, material.map]) {
      if (resource && !objects.has(resource)) {
        objects.set(resource, 0)
        resource.addEventListener('dispose', () => objects.set(resource, objects.get(resource)+1))
      }
    }
  }
  assert.ok(triangles < 100000)
  assert.ok(bytes < 8*1024*1024)
  dispose()
  dispose()
  assert.deepEqual(parent.children, [sibling])
  for (const count of objects.values()) assert.equal(count,1)
})
