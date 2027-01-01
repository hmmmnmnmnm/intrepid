import { clamp, seedRandom } from './math.mjs'

// All colours are linear radiance. Let the stage's optics diffuse the hot cores.
const ice = [.06, .74, 1], blue = [.13, .29, 1], mint = [.09, 1, .72]
const coral = [1, .058, .024], gold = [1, .46, .095], copper = [1, .21, .029]
const pearl = [1, .85, .62], zero = [0, 0, 0]
const shieldRadius = 49, boltLimit = 128, tracerExposure = .037
const point = p => Number.isFinite(p?.[0]) && Number.isFinite(p[1]) && Number.isFinite(p[2])

const streakVertex = /* glsl */ `
  attribute vec3 aTail, aHead;
  attribute vec4 aLight;
  attribute vec2 aWidth;
  varying vec3 vStrip;
  varying vec4 vLight;
  void main() {
    vec3 a = (modelViewMatrix * vec4(aTail, 1.0)).xyz;
    vec3 b = (modelViewMatrix * vec4(aHead, 1.0)).xyz;
    // Clip before finding the screen tangent, including when flying through
    // a spray of debris. Width is measured perpendicular to the projected ray.
    if (min(a.z, b.z) >= -.4) { gl_Position = vec4(2., 2., 2., 1.); return; }
    if (a.z > -.4) a = mix(a, b, (-.4 - a.z) / (b.z - a.z));
    if (b.z > -.4) b = mix(b, a, (-.4 - b.z) / (a.z - b.z));
    vec2 delta = b.xy / -b.z - a.xy / -a.z;
    vec2 side = vec2(-delta.y, delta.x) / max(.000001, length(delta));
    float t = position.x * .5 + .5;
    vec3 p = mix(a, b, t);
    float unit = -p.z / projectionMatrix[1][1];
    float width = clamp(aWidth.x, .0048 * unit, .038 * unit);
    p.xy += side * position.y * width * mix(aWidth.y, 1., t);
    vStrip = vec3(t, position.y, aWidth.y);
    vLight = aLight;
    gl_Position = projectionMatrix * vec4(p, 1.);
  }
`
const streakFragment = /* glsl */ `
  varying vec3 vStrip;
  varying vec4 vLight;
  void main() {
    float x = vStrip.x, y2 = vStrip.y * vStrip.y;
    float hot = exp2(-20. * y2);
    float body = hot + .16 * exp2(-5.5 * y2);
    float ramp = vStrip.z > .99 ? 1. : x * (1. - smoothstep(.90, 1., x));
    vec3 tint = mix(vLight.rgb, vec3(1.), .38 * hot * x * x * (1. - vStrip.z));
    gl_FragColor = vec4(tint * vLight.a, body * ramp);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const glowVertex = /* glsl */ `
  attribute vec3 aCentre;
  attribute vec4 aLight;
  attribute vec3 aShape;
  varying vec2 vDisc;
  varying vec4 vLight;
  varying vec2 vShape;
  void main() {
    vec3 p = (modelViewMatrix * vec4(aCentre, 1.)).xyz;
    float unit = max(.001, -p.z / projectionMatrix[1][1]);
    // A distant round keeps a visible pinhead. Close flashes stay local.
    p.xy += position.xy * clamp(aShape.x, .012 * unit, .48 * unit);
    vDisc = position.xy;
    vLight = aLight;
    vLight.a *= smoothstep(.45, 3., -p.z);
    vShape = aShape.yz;
    gl_Position = projectionMatrix * vec4(p, 1.);
  }
`
const glowFragment = /* glsl */ `
  varying vec2 vDisc;
  varying vec4 vLight;
  varying vec2 vShape;
  void main() {
    float r2 = dot(vDisc, vDisc);
    float core = exp2(-58. * r2);
    float veil = .24 * exp2(-18. * r2) + .062 * exp2(-6. * r2);
    float glint = exp2(-5. * abs(vDisc.x) - 74. * abs(vDisc.y));
    float light = core + veil + vShape.x * glint;
    if (vShape.y > 0.) {
      // A thin leading shell with a looser, cooling inner wake.
      float r = sqrt(r2);
      float w = max(.012, fwidth(r));
      float ring = (r - .82) / w;
      light += vShape.y * (.012 / w * exp2(-ring * ring) +
                           .14 * exp2(-34. * abs(r - .75)));
    }
    vec3 tint = mix(vLight.rgb, vec3(1.), .48 * core);
    gl_FragColor = vec4(tint * vLight.a, light * (1. - smoothstep(.90, 1., r2)));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

// One tessellated field, even under simultaneous fire. A facet samples the
// impulse at its centre so its three corners lift and go dark together.
const shieldVertex = /* glsl */ `
  uniform vec4 hits[4];
  attribute vec3 facet, bary;
  varying vec3 vBary, vNormal, vEye;
  varying vec2 vField;
  void main() {
    vec2 field = vec2(0.);
    for (int i = 0; i < 4; ++i) {
      float t = hits[i].w;
      if (t >= 1.) continue;
      float power = length(hits[i].xyz);
      float d = length(facet - hits[i].xyz / power);
      float front = .09 + 1.25 * t * (1.45 - .55 * t);
      float wave = exp2(-91. * (d - front) * (d - front));
      float wake = exp2(-5. * abs(d - front + .17));
      field += vec2(wave, wake) * power * (1. - smoothstep(.18, 1., t));
    }
    if (field.x + field.y < .025) { gl_Position = vec4(2., 2., 2., 1.); return; }
    vField = min(field, vec2(1.5));
    vBary = bary;
    vNormal = normalMatrix * facet;
    vEye = (modelViewMatrix * vec4(position + facet * (.48 * vField.x), 1.)).xyz;
    gl_Position = projectionMatrix * vec4(vEye, 1.);
  }
`
const shieldFragment = /* glsl */ `
  varying vec3 vBary, vNormal, vEye;
  varying vec2 vField;
  void main() {
    vec3 edge = vBary / max(fwidth(vBary), vec3(.00001));
    float seam = min(edge.x, min(edge.y, edge.z));
    vec3 ray = normalize(vEye);
    vec3 n = faceforward(normalize(vNormal), ray, vNormal);
    vec3 bent = refract(ray, n, .76);
    // Varying optical path across each pane separates two caustic bands.
    float path = dot(bent, vec3(.61, .74, -.25)) + .12 * vField.y;
    float fold = sin(14. * path);
    float rim = pow(max(0., 1. - abs(dot(ray, n))), 3.);
    vec3 pane = vec3(.012, .115, .24) * (.24 + rim);
    pane += vec3(.04, .58, .53) * exp2(-36. * fold * fold);
    pane += vec3(.22, .06, .58) * exp2(-45. * (fold - .33) * (fold - .33));
    vec3 join = vec3(.13, 1.5, 1.86) * exp2(-1.5 * seam * seam);
    join += vec3(.24, .12, .68) * exp2(-2.2 * (seam - 1.9) * (seam - 1.9));
    gl_FragColor = vec4(pane * (.60 * vField.x + .24 * vField.y) +
                        join * (vField.x + .32 * vField.y), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

function layer(THREE, group, name, geometry, vertexShader, fragmentShader, uniforms = {}) {
  const material = new THREE.ShaderMaterial({
    name, uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = name
  mesh.frustumCulled = mesh.visible = false
  mesh.raycast = () => {}
  group.add(mesh)
  return mesh
}

function quads(THREE, group, name, capacity, layout, vertex, fragment) {
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -1,-1,0, 1,-1,0, 1,1,0, -1,1,0,
  ], 3))
  geometry.setIndex([0,1,2, 0,2,3])
  geometry.instanceCount = 0
  const stride = Object.values(layout).reduce((a,b) => a+b)
  const data = new THREE.InstancedInterleavedBuffer(new Float32Array(capacity * stride), stride)
  data.setUsage(THREE.DynamicDrawUsage)
  let offset = 0
  for (const [key, width] of Object.entries(layout)) {
    geometry.setAttribute(key, new THREE.InterleavedBufferAttribute(data, width, offset))
    offset += width
  }
  const mesh = layer(THREE, group, name, geometry, vertex, fragment)
  return {
    mesh, attrs: geometry.attributes, capacity, count: 0,
    flush() {
      mesh.visible = this.count > 0
      geometry.instanceCount = this.count
      if (this.count) {
        data.clearUpdateRanges()
        data.addUpdateRange(0, this.count * stride)
        data.needsUpdate = true
      }
      this.count = 0
    },
  }
}

function shieldField(THREE, group, hits) {
  const shell = new THREE.IcosahedronGeometry(shieldRadius, 7)
  const p = shell.attributes.position
  const bary = new Float32Array(p.count * 3), facet = new Float32Array(p.count * 3)
  const centre = new THREE.Vector3(), corner = new THREE.Vector3()
  for (let i = 0; i < p.count; i += 3) {
    centre.set(0, 0, 0)
    for (let j = 0; j < 3; ++j) centre.add(corner.fromBufferAttribute(p, i+j))
    centre.normalize()
    for (let j = 0; j < 3; ++j) {
      centre.toArray(facet, 3*(i+j))
      bary[3*(i+j)+j] = 1
    }
  }
  shell.setAttribute('facet', new THREE.BufferAttribute(facet, 3))
  shell.setAttribute('bary', new THREE.BufferAttribute(bary, 3))
  return layer(THREE, group, 'Shield facets', shell, shieldVertex, shieldFragment, { hits: { value: hits } })
}

// Dense, reusable slots. Live rounds have their own draw budget.
function pool(Vector3, limit) {
  const slots = Array.from({ length: limit }, () => ({ p: new Vector3(), v: new Vector3() }))
  let count = 0, cursor = 0
  return {
    clear() { count = cursor = 0 },
    emit(kind, p, v, tint, size, gain, life, delay = 0) {
      const item = slots[count < limit ? count++ : cursor++ % limit]
      item.kind = kind
      item.p.copy(p)
      if (v) item.v.copy(v)
      else item.v.set(0, 0, 0)
      item.tint = tint
      item.size = size
      item.gain = gain
      item.life = life
      item.age = -delay
    },
    advance(dt, draw) {
      for (let i = 0; i < count;) {
        const item = slots[i]
        item.age += dt
        if (item.age >= item.life) {
          slots[i] = slots[--count]
          slots[count] = item
        } else {
          if (item.age >= 0) draw(item, item.age / item.life)
          ++i
        }
      }
    },
  }
}

export function createEffects(THREE, group) {
  const { Vector3, Vector4, Quaternion } = THREE
  const strips = quads(THREE, group, 'Flight trails', 576,
    { aTail: 3, aHead: 3, aLight: 4, aWidth: 2 }, streakVertex, streakFragment)
  const glows = quads(THREE, group, 'Plasma light', 288,
    { aCentre: 3, aLight: 4, aShape: 3 }, glowVertex, glowFragment)
  const hits = Array.from({ length: 4 }, () => new Vector4(0, 0, 0, 1))
  const shield = shieldField(THREE, group, hits)
  const fragments = pool(Vector3, 320), flashes = pool(Vector3, 80)
  const wakes = Array.from({ length: 16 }, () => ({ id: null, p: new Vector3(), time: -1 }))
  const ship = new Vector3(), velocity = new Vector3(), attitude = new Quaternion()
  const start = new Vector3(), end = new Vector3(), axis = new Vector3(), drift = new Vector3()
  const head = new Vector3(), tail = new Vector3()
  const random = seedRandom(0x5c07)
  const lanes = Array.from({ length: 112 }, (_, i) => {
    const angle = i * 2.399963 + random() * .18, radius = 35 + random() ** 2 * 205
    return {
      x: radius * Math.cos(angle), y: radius * Math.sin(angle),
      depth: 320 + random() * 640, delay: random() * .27, life: .55 + random() * .42,
      width: .38 + random() ** 2 * 1.52, tint: i % 13 === 0 ? gold : i % 3 ? ice : blue,
    }
  })
  let now = 0, previousTime, place, nextHit = 0, jumpAge = 2, arriving = false, disposed = false

  function reset() {
    fragments.clear()
    flashes.clear()
    for (const hit of hits) hit.w = 1
    for (const w of wakes) {
      w.id = null
      w.time = -1
    }
    jumpAge = 2
  }

  // Events can arrive before the first draw in the new inertial frame.
  function sync(s) {
    if (!s) return
    if ((place !== undefined && s.place !== undefined && place !== s.place) ||
        s.time < previousTime) reset()
    place = s.place ?? place
    previousTime = s.time ?? previousTime
    const flight = s.flight
    ship.fromArray(point(flight?.p) ? flight.p : zero)
    velocity.fromArray(point(flight?.v) ? flight.v : zero)
    if (point(flight?.q) && Number.isFinite(flight.q[3])) attitude.fromArray(flight.q).normalize()
    else attitude.identity()
  }

  function line(a, b, width, tint, gain, taper = .36) {
    if (strips.count >= strips.capacity || a.distanceToSquared(b) < .000001) return
    const i = strips.count++, attrs = strips.attrs
    attrs.aTail.setXYZ(i, a.x, a.y, a.z)
    attrs.aHead.setXYZ(i, b.x, b.y, b.z)
    attrs.aLight.setXYZW(i, tint[0], tint[1], tint[2], gain)
    attrs.aWidth.setXY(i, width, taper)
  }

  function glow(p, radius, tint, gain, glint = 0, ring = 0) {
    if (glows.count >= glows.capacity) return
    const i = glows.count++, attrs = glows.attrs
    attrs.aCentre.setXYZ(i, p.x, p.y, p.z)
    attrs.aLight.setXYZW(i, tint[0], tint[1], tint[2], gain)
    attrs.aShape.setXYZ(i, radius, glint, ring)
  }

  function spray(p, normal, inherit, count, scale, cold) {
    for (let i = 0; i < count; ++i) {
      const angle = random() * 2 * Math.PI, z = random() * 2 - 1
      const xy = Math.sqrt(1 - z*z)
      drift.set(Math.cos(angle) * xy, Math.sin(angle) * xy, z)
      if (normal && drift.dot(normal) < 0) drift.reflect(normal)
      const speed = 18 + 95 * random() ** 2
      drift.multiplyScalar(speed * scale)
      if (inherit) drift.add(inherit)
      const tint = cold ? (i % 3 ? ice : blue) : (i % 5 ? copper : gold)
      const width = tint === gold ? .52 : .14 + random() * .3
      fragments.emit('spark', p, drift, tint, width * scale,
        2 + random() * 5, (.24 + random() * .62) * Math.sqrt(scale))
      if (!normal && i < 7 && count >= 40) {
        // Staggered knots of expanding gas separate in depth from the flash.
        drift.multiplyScalar(.26)
        flashes.emit('plasma', p, drift, i % 3 ? copper : pearl,
          10 + random() * 17, 2 + random() * 3, .42 + random() * .46, .02 * i)
      }
    }
  }

  // The shell can drain a launch cue after the first 60 Hz movement step.
  // A live projectile already carries its own travelling tracer.
  function launched(bolts, enemy) {
    if (!bolts) return false
    for (let i = 0; i < Math.min(bolts.length, boltLimit); ++i) {
      const b = bolts[i]
      if (!point(b?.p) || b.ttl <= 0 || b.kind === 'missile' || !!b.enemy !== !!enemy) continue
      if (end.fromArray(b.p).distanceToSquared(start) < 16) return true
      if (point(b.v) && end.addScaledVector(drift.fromArray(b.v), -1/60).distanceToSquared(start) < 16) return true
    }
    return false
  }

  function event(e, s) {
    if (disposed || !e) return
    sync(s)
    const p = point(e.p) ? e.p : null
    const from = point(e.from) ? e.from : null, to = point(e.to) ? e.to : null
    const power = Number.isFinite(e.amount) ? clamp(Math.sqrt(Math.abs(e.amount) / 12), .65, 1.65) : 1
    if (p || to || from) start.fromArray(p || to || from)
    else start.copy(ship)
    switch (e.type) {
      case 'fire':
      case 'missile': {
        const missile = e.type === 'missile'
        const tint = e.enemy ? coral : missile ? gold : ice
        if (from || p) start.fromArray(from || p)
        else start.set(0, missile ? 7 : 2, missile ? 16 : -45).applyQuaternion(attitude).add(ship)
        const inherit = e.enemy ? null : velocity
        flashes.emit('flare', start, inherit, tint, missile ? 9 : 5, 6, missile ? .21 : .105)
        if (missile) {
          spray(start, null, inherit, 8, .54, false)
        } else if ((to || e.enemy) && !launched(s?.combat?.bolts, e.enemy)) {
          if (to) end.fromArray(to)
          else end.copy(ship)
          drift.subVectors(end, start)
          const flight = clamp(drift.length() / 8500, .065, .18)
          fragments.emit('tracer', start, drift.multiplyScalar(1 / flight), tint, .81, 5, flight + tracerExposure)
        }
        break
      }
      case 'impact':
      case 'blast': {
        const blast = e.type === 'blast', scale = power * (blast ? 1.55 : .85)
        flashes.emit('flare', start, null, blast ? pearl : gold, 17 * scale, 12, blast ? .29 : .15)
        flashes.emit('shell', start, null, copper, (blast ? 44 : 17) * scale, 2.6, blast ? .68 : .32)
        const normal = !blast && from ? axis.fromArray(from).sub(start).normalize() : null
        spray(start, normal, null, blast ? 66 : 21, scale, false)
        break
      }
      case 'shield':
      case 'damage': {
        axis.subVectors(start, ship)
        if (axis.lengthSq() < .001 && from) axis.fromArray(from).sub(ship)
        if (axis.lengthSq() < .001) axis.set(0, 0, -1).applyQuaternion(attitude)
        axis.normalize()
        const deflected = e.type === 'shield'
        if (deflected) hits[nextHit++ % hits.length].set(axis.x * power, axis.y * power, axis.z * power, 0)
        start.copy(ship).addScaledVector(axis, deflected ? shieldRadius : 32)
        flashes.emit('flare', start, velocity, deflected ? mint : coral, 7 * power, 6, .17)
        spray(start, axis, velocity, deflected ? 12 : 24, .65 * power, deflected)
        break
      }
      case 'scan':
        if (p || to) flashes.emit('shell', start, null, mint, 78, 1.25, .74)
        break
      case 'jump':
      case 'arrival':
        reset()
        arriving = e.type === 'arrival'
        jumpAge = 0
        break
    }
  }

  function drawFragment(item, t) {
    const { kind, p, v, age, tint, size, gain } = item
    if (kind === 'wake') {
      // Wake slots hold the two points the engine actually passed through.
      line(p, v, size * (1 + t), tint, gain * (1 - t) ** 2, 1)
      return
    }
    if (kind === 'tracer') {
      head.copy(p).addScaledVector(v, Math.min(age, item.life - tracerExposure))
      tail.copy(p).addScaledVector(v, Math.max(0, age - tracerExposure))
      const power = gain * Math.min(1, (item.life - age) / tracerExposure)
      line(tail, head, size, tint, power)
      glow(head, 2.7, tint, power, .32)
      return
    }
    head.copy(p).addScaledVector(v, age)
    tail.copy(head).addScaledVector(v, -Math.min(age, .048 * (1 - .7 * t)))
    const power = gain * (1 - t) ** 1.6
    line(tail, head, size, tint, power)
    // The largest hot chips keep a visible ember even when viewed end-on.
    if (tint === gold) glow(head, 2.2 * size, copper, power * Math.min(.55, 4 * age))
  }

  function drawFlash(item, t) {
    const { kind, p, v, age, tint, size, gain } = item
    head.copy(p).addScaledVector(v, age)
    if (kind === 'flare') glow(head, size * (.72 + t), tint, gain * (1 - t) ** 2, 1.2)
    else if (kind === 'shell') glow(head, size * (.12 + .88 * t * (2 - t)), tint, gain * (1 - t), 0, .78)
    else glow(head, size * (.2 + t), tint, gain * (1 - t) ** 2)
  }

  function wake(id, tint) {
    if (typeof id !== 'string' && !Number.isFinite(id)) return
    let slot = wakes[0]
    for (const w of wakes) {
      if (w.id === id) { slot = w; break }
      if (w.time < slot.time) slot = w
    }
    const gap = now - slot.time
    if (slot.id === id && gap < .15 && slot.p.distanceToSquared(head) < 40000) {
      if (gap < 1/30) {
        line(slot.p, head, .92, tint, .74, 1)
        return
      }
      fragments.emit('wake', slot.p, head, tint, .92, .74, .28)
    }
    slot.id = id
    slot.p.copy(head)
    slot.time = now
  }

  function drawBolts(bolts) {
    if (!bolts) return
    for (let i = 0; i < Math.min(bolts.length, boltLimit); ++i) {
      const bolt = bolts[i]
      if (!point(bolt?.p) || bolt.ttl <= 0) continue
      const missile = bolt.kind === 'missile'
      const tint = bolt.enemy ? coral : missile ? gold : ice
      head.fromArray(bolt.p)
      glow(head, missile ? 4.8 : 2.8, tint, missile ? 9 : 5, missile ? .74 : .28)
      if (missile) wake(bolt.id, tint)
      if (!point(bolt.v)) continue
      axis.fromArray(bolt.v)
      const speed = axis.length()
      if (speed < .01) continue
      axis.multiplyScalar(1 / speed)
      let span = missile ? Math.min(26, speed * .055) : Math.min(108, speed * .045)
      if (!bolt.enemy) span = Math.min(span, Math.max(0, drift.subVectors(head, ship).dot(axis)))
      tail.copy(head).addScaledVector(axis, -span)
      line(tail, head, missile ? 1.15 : .68, tint, missile ? 4 : 3.4)
    }
  }

  function drawJump() {
    // A short acceleration into the stage's transit sky, then the inverse
    // exposure on exit. All tracks run parallel to the ship's local Z axis.
    for (const lane of lanes) {
      const t = (jumpAge - lane.delay) / lane.life
      if (t < 0 || t >= 1) continue
      const speed = arriving ? (1 - t) ** 2 : t * t
      const z = arriving ? -lane.depth * (.32 + .68 * (1 - t) ** 3)
                         : -lane.depth + (lane.depth + 400) * t ** 3
      head.set(lane.x, lane.y, z).applyQuaternion(attitude).add(ship)
      tail.set(lane.x, lane.y, z - lane.depth * (.014 + .73 * speed)).applyQuaternion(attitude).add(ship)
      const gain = Math.min(1, t * 10, (1 - t) * 5) * (.76 + 4 * speed)
      line(tail, head, lane.width, lane.tint, gain, .52)
    }
    const t = Math.min(1, jumpAge / .85)
    if (t < 1) {
      head.set(0, 0, -450).applyQuaternion(attitude).add(ship)
      const phase = arriving ? 1 - t : t
      glow(head, 34 + 92 * phase, arriving ? mint : ice,
        (arriving ? 8 : 2 + 21 * t) * (1 - t) ** 2, 1.6, .14)
    }
  }

  function update(s, dt = 0) {
    if (disposed) return
    sync(s)
    if (s?.paused || !Number.isFinite(dt) || dt < 0) dt = 0
    now += dt
    if (!s?.nav?.jumping) drawBolts(s?.combat?.bolts)
    flashes.advance(dt, drawFlash)
    fragments.advance(dt, drawFragment)
    shield.visible = false
    for (const hit of hits) {
      hit.w = Math.min(1, hit.w + dt / .64)
      if (hit.w < 1) shield.visible = true
    }
    shield.position.copy(ship)
    jumpAge += dt
    if (jumpAge < 1.24) drawJump()
    strips.flush()
    glows.flush()
  }

  function dispose() {
    if (disposed) return
    disposed = true
    for (const mesh of [strips.mesh, glows.mesh, shield]) {
      group.remove(mesh)
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  }

  return { update, event, dispose }
}
