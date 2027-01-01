import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { add, byId, clamp, dist, dot, len, mul, norm, sub } from '../math.mjs'
import { createWorld } from '../draw-world.mjs'
import { initSector, loadSector, tickSector } from '../sector.mjs'

const ports = ['orbit','jovian','earth','deep']
const landings = ['rocky','moon','atmosphere']
const sectors = [...ports,...landings,'rings','belt']

function flight(place='berth', seed=7) {
  const s = {
    place, seed, time:0, events:[], nav:{jumping:false}, flight:{},
    combat:{missiles:72}, damage:{hits:[]}, survey:{probes:6},
  }
  initSector(s)
  return s
}

test('Caldera, the rings and Earth have the published approach fixes', () => {
  const s = flight()
  assert.equal(s.landed,true)
  assert.deepEqual(s.entities,[])
  loadSector(s,'orbit')
  assert.equal(s.landed,false)
  assert.deepEqual(byId(s,'gate').p,[0,0,-5000])
  assert.equal(byId(s,'buoy').kind,'buoy')
  loadSector(s,'rings')
  for (const [id,kind,p] of [
    ['relay','beacon',[300,160,-4300]], ['wreck','derelict',[-2900,400,-9400]],
    ['pod','pod',[2200,-480,-15700]], ['gate','beacon',[3100,-150,-21100]],
  ]) {
    assert.equal(byId(s,id).kind,kind)
    assert.deepEqual(byId(s,id).p,p)
  }
  assert.equal(byId(s,'cache').kind,'cache')
  assert.ok(byId(s,'gate').r+240 < 650)
  assert.ok(byId(s,'pod').r+120 < 400)
  assert.ok(len(byId(s,'pod').v) < 25)
  loadSector(s,'earth')
  assert.deepEqual(byId(s,'station').p,[0,0,-5600])
  assert.equal(byId(s,'station').kind,'station')
  assert.equal(byId(s,'pod'),undefined)
})

test('all flight sectors have one reachable exit and the right kind of approach', () => {
  for (const place of sectors) {
    const s = flight(place)
    const gate = byId(s,'gate')
    assert.equal(gate.kind,'beacon')
    assert.ok(gate.r+240 < 650)
    assert.equal(!!byId(s,'station'),ports.includes(place))
    assert.equal(!!byId(s,'site'),landings.includes(place))
    assert.equal(!!byId(s,'stream'),place === 'jovian')
    if (ports.includes(place)) assert.equal(byId(s,'station').kind,'station')
    if (landings.includes(place)) assert.equal(byId(s,'site').kind,'buoy')
    for (const id of ['gate','station','site','stream']) {
      const e = byId(s,id)
      if (e) assert.deepEqual(e.v,[0,0,0])
    }
  }
  assert.equal(byId(flight('orbit'),'station').name,'Caldera Exchange')
  assert.equal(byId(flight('jovian'),'station').name,'Pelagos Anchorage')
  assert.equal(byId(flight('earth'),'station').name,'Meridian Station')
  assert.equal(byId(flight('jovian'),'stream').kind,'buoy')
})

test('a change of origin drops local references and motion but preserves supplies', () => {
  const s = flight('orbit')
  const oldGate = byId(s,'gate')
  oldGate.scanned = true
  s.target = 'gate'
  Object.assign(s.flight, { p:[1,2,3], v:[4,0,0], q:[1,0,0,0], omega:[1,2,3],
    assist:true, speed:4, thrust:1 })
  Object.assign(s.combat,{ bolts:[{}], incoming:[{}], lock:.85, missiles:35 })
  Object.assign(s.survey,{ active:[{target:'gate'}], progress:.75, probes:2 })
  loadSector(s,'rings')
  assert.deepEqual(s.flight,flight().flight)
  assert.equal(s.target,'')
  assert.deepEqual(s.combat,{ bolts:[], incoming:[], lock:0, missiles:35 })
  assert.deepEqual(s.survey,{ active:[], progress:0, probes:2 })
  assert.notEqual(byId(s,'gate'),oldGate)
  assert.equal(byId(s,'gate').scanned,false)
})

test('every location has unique, reproducible, serializable contacts', () => {
  for (const place of ['berth','warp',...sectors]) {
    const { entities } = flight(place)
    assert.deepEqual(JSON.parse(JSON.stringify(entities)),flight(place).entities)
    assert.equal(new Set(entities.map(e=>e.id)).size,entities.length)
    for (const e of entities) {
      assert.ok(e.id && e.name && e.r > 0 && e.hp === e.maxHp && e.hp > 0)
      assert.equal(e.dead || e.scanned || e.hostile,false)
      assert.ok([e.p,e.v].every(a => a.length === 3 && a.every(Number.isFinite)))
      assert.ok(len(e.p) > e.r + 33)
    }
  }
  assert.notDeepEqual(flight('rings',0).entities, flight('rings',1).entities)
})

function separation(p,a,b) {
  const v = sub(b,a)
  return dist(p,add(a,mul(v,clamp(dot(sub(p,a),v)/dot(v,v),0,1))))
}

test('assisted transfers clear colliders, terminals and collection hardware', () => {
  for (const place of sectors) {
    const s = flight(place)
    const fixes = s.entities.filter(e => e.kind !== 'rock')
    const obstacles = s.entities.filter(e => ['rock','derelict','station'].includes(e.kind)
      || e.id === 'site' || e.id === 'stream')
    for (const dt of [0,1800,1800]) {
      tickSector(s,dt)
      for (const from of fixes) {
        const stop = from.r + (from.kind === 'pod' ? 120 : 240)
        const arrival = sub(from.p,mul(norm(from.p),stop))
        for (const to of fixes) {
          if (from === to) continue
          for (const obstacle of obstacles) {
            if (obstacle === to) continue
            const gap = separation(obstacle.p,arrival,to.p)-obstacle.r
            assert.ok(gap > 33,place+' '+from.id+' to '+to.id+' via '+obstacle.id)
          }
        }
        for (const obstacle of s.entities) if (obstacle !== from)
          assert.ok(separation(obstacle.p,s.flight.p,from.p) > obstacle.r+33)
      }
    }
  }
})

test('clear sight lines between all fixes and room to manoeuvre around the wreck, even after drift', () => {
  for (const seed of [0,1,7,2027,0xffffffff]) {
    const s = flight('rings',seed)
    const rocks = s.entities.filter(e=>e.kind==='rock')
    assert.ok(rocks.length > 0)
    const fixes = [s.flight.p,...s.entities.filter(e=>e.kind!=='rock').map(e=>e.p)]
    for (const dt of [0,300,600,900,1800]) {
      tickSector(s,dt)
      for (const rock of rocks) {
        assert.ok(dist(rock.p,byId(s,'wreck').p) > rock.r + 1500)
        for (let i = 0; i < fixes.length; i++) for (let j = i+1; j < fixes.length; j++)
          assert.ok(separation(rock.p,fixes[i],fixes[j]) > rock.r + 350, rock.id)
      }
    }
  }
})

test('only live local contacts drift, with the same result on checkpoint reload', () => {
  const s = flight('rings')
  const pod = byId(s,'pod'), cache = byId(s,'cache')
  const drone = { ...cache, id:'d', kind:'drone', p:[10,0,0] }
  s.entities.push(drone)
  cache.dead = true
  const original = structuredClone(s)
  tickSector(s,1/60)
  assert.deepEqual(pod.p,add(byId(original,'pod').p,mul(pod.v,1/60)))
  assert.deepEqual(cache.p,byId(original,'cache').p)
  assert.deepEqual(drone,byId(original,'d'))
  const reload = JSON.parse(JSON.stringify(s))
  tickSector(s,1/60)
  tickSector(reload,1/60)
  assert.deepEqual(reload,s)
  s.nav.jumping = true
  tickSector(s,1/60)
  assert.deepEqual(s.entities,reload.entities)
})

test('impact resolves on the surface, preserves tangential motion and queues a single spatial hit', () => {
  for (const id of ['wreck','rock-01']) {
    const s = flight('rings'), e = byId(s,id)
    s.flight.p = add(e.p,[0,0,e.r+30])
    s.flight.v = [12,3,-280]
    tickSector(s,1/60)
    assert.ok(dist(s.flight.p,e.p) >= e.r+33)
    assert.deepEqual(s.flight.v.slice(0,2),[12,3])
    assert.ok(s.flight.v[2] > 0 && s.flight.v[2] < 280)
    assert.equal(s.flight.speed,len(s.flight.v))
    tickSector(s,1/60)
    assert.equal(s.damage.hits.length,1)
    const hit = s.damage.hits[0]
    assert.ok(hit.amount > 0 && hit.source === e.name)
    assert.deepEqual(hit.p,add(e.p,[0,0,e.r]))
    assert.deepEqual(s.events,[{type:'impact',amount:hit.amount,p:hit.p}])
  }
})

test('resting and separating overlaps recover without damage and dead contacts are inert', () => {
  const s = flight('rings'), wreck = byId(s,'wreck')
  s.flight.p = wreck.p.slice()
  tickSector(s,1/60)
  assert.ok(dist(s.flight.p,wreck.p) >= wreck.r+33)
  s.flight.p = add(wreck.p,[wreck.r,0,0])
  s.flight.v = [180,0,0]
  tickSector(s,1/60)
  assert.deepEqual(s.flight.v,[180,0,0])
  wreck.dead = true
  s.flight.p = wreck.p.slice()
  tickSector(s,1/60)
  assert.deepEqual(s.flight.p,wreck.p)
  assert.deepEqual(s.damage.hits,[])
})

// These are geometry checks only. Use the existing viewer package when
// present, while keeping the simulation tests runnable in a bare checkout.
const require = createRequire(new URL('../../viewer/package.json',import.meta.url))
let T
try {
  T = require('three')
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error
}
const geometry = {skip:!T && 'Requires the viewer Three.js dependency'}

test('the axial seal sits at the flight contact with a clear 58 by 30 metre corridor', geometry, t => {
  const root = new T.Group(), world = createWorld(T,root)
  t.after(world.dispose)
  const triangle = new T.Triangle(), matrix = new T.Matrix4(), instance = new T.Matrix4()
  const yaw = { orbit:-.48, jovian:-.86, earth:.28, deep:.44 }
  for (const place of ports) {
    const s = flight(place), station = byId(s,'station'), k = station.r/220
    s.voyage = {docked:true}
    world.update(s,0)
    root.updateMatrixWorld(true)
    const port = root.getObjectByName('station')
    assert.equal(port.rotation.y,yaw[place])
    assert.deepEqual(port.scale.toArray(),[k,k,k])
    const toPort = port.matrixWorld.clone().invert()
    const eye = port.localToWorld(new T.Vector3(0,0,150))
    const forward = new T.Vector3(0,0,-1).transformDirection(port.matrixWorld)
    const [hit] = new T.Raycaster(eye,forward).intersectObject(port)
    assert.ok(hit && Math.abs(hit.point.applyMatrix4(toPort).z-29) < 1e-5,place)

    // The port scales with its contact sphere but the spacecraft doesn't.
    // Check complete triangles, including cross-braces and instanced lamps.
    const lane = new T.Box3(new T.Vector3(-29/k,-15/k,29.01),new T.Vector3(29/k,15/k,150))
    port.traverse(mesh => {
      if (!mesh.isMesh) return
      const {index,attributes:{position}} = mesh.geometry
      for (let j = 0; j < (mesh.isInstancedMesh ? mesh.count : 1); j++) {
        matrix.multiplyMatrices(toPort,mesh.matrixWorld)
        if (mesh.isInstancedMesh) {
          mesh.getMatrixAt(j,instance)
          matrix.multiply(instance)
        }
        for (let i = 0; i < index.count; i += 3) {
          triangle.a.fromBufferAttribute(position,index.getX(i)).applyMatrix4(matrix)
          triangle.b.fromBufferAttribute(position,index.getX(i+1)).applyMatrix4(matrix)
          triangle.c.fromBufferAttribute(position,index.getX(i+2)).applyMatrix4(matrix)
          if (lane.intersectsTriangle(triangle)) assert.fail(place+' obstructed by '+mesh.parent.name)
        }
      }
    })
  }
})

test('the berth camera sees the hull and the locking cam reverses with clearance', geometry, t => {
  const root = new T.Group(), world = createWorld(T,root)
  t.after(world.dispose)
  const lens = new T.PerspectiveCamera(58,16/9,.25,62000)
  const ray = new T.Raycaster()
  for (const place of ports) {
    const s = flight(place), k = byId(s,'station').r/220
    s.approach = {active:true,kind:'dock',clearance:16}
    world.update(s,0)
    const port = root.getObjectByName('station'), cam = port.getObjectByName('Locking cam')
    const open = cam.position.z
    s.approach.clearance = 8
    world.update(s,0)
    const halfway = cam.position.z, angle = cam.rotation.z
    s.approach.active = false
    s.voyage = {docked:true}
    world.update(s,0)
    root.updateMatrixWorld(true)
    assert.ok(open < halfway && halfway < cam.position.z && angle < cam.rotation.z)

    // Station-local lens just inboard of the middle rib, looking out at
    // the moored ship. Sample the nose, wingtips, fin and aft corners.
    const point = (x,y,z) => new T.Vector3(x,y,z).applyMatrix4(port.matrixWorld)
    lens.position.copy(point(24,14,26))
    lens.lookAt(point(0,1,54))
    lens.updateMatrixWorld()
    for (const [x,y,z] of [[0,0,.9],[-22.6,0,68],[22.6,0,68],[0,10,62],[-12,-2,89],[12,-2,89]]) {
      const target = point(x/k,y/k,29+z/k)
      const delta = target.clone().sub(lens.position)
      ray.far = delta.length()-.01
      ray.set(lens.position,delta.normalize())
      assert.equal(ray.intersectObject(port).length,0,place)
      const screen = target.project(lens)
      assert.ok(Math.abs(screen.x)<1 && Math.abs(screen.y)<1 && Math.abs(screen.z)<1,place)
    }
    s.voyage.docked = false
    s.approach = {active:true,kind:'undock',clearance:8}
    world.update(s,0)
    assert.equal(cam.position.z,halfway)
    assert.equal(cam.rotation.z,angle)
  }
})

test('moving port traffic clears the yard and every local transfer lane', geometry, t => {
  const root = new T.Group(), world = createWorld(T,root)
  t.after(world.dispose)
  const transform = new T.Matrix4(), point = new T.Vector3()
  for (const place of ports) {
    const s = flight(place), station = byId(s,'station')
    world.update(s,0)
    const port = root.getObjectByName('station')
    assert.deepEqual(port.position.toArray(),station.p)
    const lights = port.getObjectByName('Arrival lights')
    const guidance = lights.instanceColor.array.slice()
    const fixes = [s.flight.p,...s.entities.map(e => e.p)]
    const routes = ['Container feeders','Passenger tenders'].map(name => {
      const group = port.getObjectByName(name)
      let radius = 0
      for (const mesh of group.children) {
        assert.ok(mesh.isInstancedMesh)
        const vertices = mesh.geometry.attributes.position
        for (let i = 0; i < vertices.count; i++)
          radius = Math.max(radius,point.fromBufferAttribute(vertices,i).length())
      }
      return {mesh:group.children[0],r:radius*port.scale.x}
    })
    const first = routes[0].mesh.instanceMatrix.array.slice()
    for (s.time = 0; s.time <= 100; s.time += 4) {
      world.update(s,1/60)
      root.updateMatrixWorld(true)
      for (const {mesh,r} of routes) for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i,transform)
        const p = point.setFromMatrixPosition(transform.premultiply(mesh.matrixWorld)).toArray()
        assert.ok(dist(p,station.p) > station.r+r)
        for (let j = 0; j < fixes.length; j++) for (let k = 0; k < j; k++)
          assert.ok(separation(p,fixes[j],fixes[k]) > r+33,place)
      }
    }
    assert.notDeepEqual(routes[0].mesh.instanceMatrix.array,first)
    s.voyage = {docked:true}
    world.update(s,0)
    assert.notDeepEqual(lights.instanceColor.array,guidance)
    world.update({...s,time:0,voyage:{docked:false}},0)
    assert.deepEqual(routes[0].mesh.instanceMatrix.array,first)
    assert.deepEqual(lights.instanceColor.array,guidance)
  }
})

test('landing and collection markers follow simulation time and release owned resources', geometry, t => {
  const root = new T.Group(), sibling = new T.Group()
  root.add(sibling)
  const world = createWorld(T,root)
  t.after(world.dispose)
  const s = flight('jovian')
  const before = structuredClone(s)
  world.update(s,0)
  assert.deepEqual(s,before)
  const stream = root.getObjectByName('stream')
  const current = stream.getObjectByName('Pelagos current').geometry
  const initial = current.attributes.position.array.slice()
  let released = 0
  current.addEventListener('dispose',()=>released++)
  s.time = .5
  s.scoop = {active:true}
  world.update(s,1/60)
  assert.notDeepEqual(current.attributes.position.array,initial)
  world.update(s,0)
  assert.deepEqual(stream.position.toArray(),byId(s,'stream').p)
  for (const place of landings) {
    loadSector(s,place)
    world.update(s,0)
    const site = root.getObjectByName('site')
    assert.deepEqual(site.position.toArray(),byId(s,'site').p)
    assert.equal(site.layers.mask,1)
    s.landed = true
    world.update(s,0)
    assert.equal(root.getObjectByName('Inertial contacts').visible,false)
    s.landed = false
    world.update(s,0)
    assert.equal(root.getObjectByName('site'),site)
    assert.equal(root.getObjectByName('Inertial contacts').visible,true)
  }
  assert.equal(released,1)
  world.dispose()
  assert.deepEqual(root.children,[sibling])
})
