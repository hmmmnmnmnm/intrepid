// The scanner looks along local -Z. Each rigid assembly has one vertex-colour
// mesh, shared across all six vehicles. Nothing here writes into flight state.
const ivory = 0xe3dfc9, amber = 0xf4a736, gunmetal = 0x384754, steel = 0x94a2a7
const slate = 0x152536, carbon = 0x081320, ceramic = 0xbebaa2
const halfPi = Math.PI / 2
// Fit the folded craft inside the 1.25 × 1.00 × 1.60 m bow tray. Bake the
// dimensions into the parts so the hinge rotations remain rigid.
const busHeight = .915, busDepth = .8, bladeLength = .87

function assembly(T, build) {
  const vertices = [], colours = [], tint = new T.Color()
  function part(shape, paint, x, y, z) {
    const position = shape.attributes.position, index = shape.index
    tint.setHex(paint)
    for (let i = 0; i < index.count; i++) {
      const j = index.getX(i)
      vertices.push(position.getX(j) + x, position.getY(j) + y, position.getZ(j) + z)
      colours.push(tint.r, tint.g, tint.b)
    }
    shape.dispose()
  }
  function box(paint, x, y, z, w, h, d, pitch = 0) {
    part(new T.BoxGeometry(w, h, d).rotateX(pitch), paint, x, y, z)
  }
  function drum(paint, x, y, z, radius, depth, axis = 'z') {
    const shape = new T.CylinderGeometry(radius, radius, depth, axis === 'y' ? 8 : 16)
    if (axis === 'z') shape.rotateX(halfPi)
    else shape.rotateY(Math.PI / 8).scale(1, 1, .8)
    part(shape, paint, x, y, z)
  }
  build(box, drum)
  const result = new T.BufferGeometry()
  result.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  result.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
  result.computeVertexNormals()
  return result
}

function scanner(box, drum) {
  // Octagonal pressure bus with bright load belts and a ventral capture collar.
  drum(slate, 0, 0, 0, .55, 1.2, 'y')
  for (const side of [-1, 1]) {
    drum(ivory, 0, side * .54, 0, .58, .16, 'y')
    drum(gunmetal, 0, side * .6, 0, .59, .045, 'y')
    box(steel, side * .455, 0, 0, .17, .95, .48)
    box(carbon, side * .51, .45, 0, .18, .21, .63)
    box(amber, side * .525, .45, 0, .14, .14, .69)
  }
  drum(gunmetal, 0, -.68, 0, .4, .12, 'y')
  drum(amber, 0, -.75, 0, .34, .04, 'y')
  drum(carbon, 0, -.775, 0, .235, .025, 'y')

  // Deep optical barrel, index mark and the split shutters below the lens.
  drum(ivory, 0, .09, -.387, .383, .155)
  drum(carbon, 0, .09, -.473, .337, .115)
  drum(amber, 0, .09, -.537, .298, .046)
  drum(slate, 0, .09, -.56, .24, .045)
  box(ivory, 0, .396, -.56, .067, .08, .05)
  for (const side of [-1, 1]) {
    box(ceramic, side * .185, -.365, -.412, .342, .136, .089)
    box(carbon, side * .178, -.366, -.461, .224, .062, .018)
  }

  // Canted telemetry panel on twin trunnions. Radiator and two ion cups aft.
  for (const side of [-1, 1]) {
    box(gunmetal, side * .22, .682, 0, .092, .16, .17)
    drum(gunmetal, side * .272, -.35, .412, .145, .23)
    drum(carbon, side * .272, -.35, .539, .114, .076)
  }
  box(ivory, 0, .755, 0, .74, .084, .49, .27)
  box(amber, -.19, .796, .01, .082, .018, .491, .27)
  box(carbon, 0, .135, .403, .71, .587, .09)
  for (let j = 0; j < 6; j++) box(steel, 0, -.08 + .087 * j, .456, .62, .032, .076, -.33)
  box(amber, -.218, .135, .483, .058, .57, .044)
}

function arrayWing(box) {
  // One hinged, two-leaf photovoltaic blade. The exposed rails and yellow
  // outer tab keep its outline legible against either ice or deep space.
  box(steel, .65, 0, 0, 1.3, .044, .14)
  box(amber, .094, 0, 0, .081, .099, .38)
  for (const x of [.43, 1.02]) {
    box(ceramic, x, 0, 0, .568, .052, .771)
    box(carbon, x, 0, 0, .525, .064, .705)
    for (const u of [-.125, .125]) {
      for (const v of [-.226, 0, .226]) {
        box(u > 0 ? 0x254970 : 0x18375b, x + u, 0, v, .236, .073, .211)
      }
    }
  }
  box(amber, 1.31, 0, 0, .075, .089, .78)
  box(ivory, 1.36, 0, 0, .035, .08, .53)
}

function lights(box, drum) {
  drum(0x54d7ed, 0, .09, -.586, .177, .024)
  drum(0x0e4658, 0, .09, -.602, .129, .013)
  drum(0xc6ffff, -.058, .146, -.612, .036, .012)
  for (const side of [-1, 1]) {
    drum(0x93fbff, side * .272, -.35, .585, .083, .03)
    box(0xffb940, side * .432, .56, .315, .067, .052, .058)
  }
}

// A soft coded position light stays visible after the hull goes subpixel.
function beaconMap(T) {
  const size = 32, data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x - 15.5) / 16, v = (y - 15.5) / 16
      const r = Math.hypot(u, v)
      const light = Math.exp(-36 * r * r) + .36 * Math.exp(-4 * r) + .38 * Math.exp(-3 * Math.abs(u) - 28 * Math.abs(v))
      const i = (y * size + x) * 4
      data[i] = data[i + 1] = data[i + 2] = 255
      data[i + 3] = Math.round(255 * Math.min(1, light))
    }
  }
  const map = new T.DataTexture(data, size, size)
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

function effects(T, root) {
  const map = beaconMap(T)
  const glow = {
    transparent: true, vertexColors: true, blending: T.AdditiveBlending,
    depthWrite: false, toneMapped: false, fog: false
  }
  function stream(object, count) {
    const geometry = object.geometry
    for (const key of ['position', 'color']) {
      geometry.setAttribute(key, new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage))
    }
    object.frustumCulled = false
    root.add(object)
    return geometry
  }
  const points = stream(new T.Points(new T.BufferGeometry(), new T.PointsMaterial({
    ...glow, map, size: 15, sizeAttenuation: false
  })), 6)
  const lines = stream(new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial(glow)), 6 * 6)
  const point = new T.Vector3(), end = new T.Vector3(), across = new T.Vector3()
  const cold = new T.Color(0x73f3ff), warm = new T.Color(0xffbd57)
  let n = 0
  function vertex(pos, tint, intensity) {
    lines.attributes.position.setXYZ(n, pos.x, pos.y, pos.z)
    lines.attributes.color.setXYZ(n++, tint.r * intensity, tint.g * intensity, tint.b * intensity)
  }
  function signal(p, i, frame) {
    const tint = p.phase === 'return' || p.phase === 'dock' ? warm : cold
    const pulse = .76 + .58 * Math.cos(p.age * 7 + p.bay) ** 6
    points.attributes.position.setXYZ(i, ...p.p)
    points.attributes.color.setXYZ(i, pulse * tint.r, pulse * tint.g, pulse * tint.b)
    if (p.phase === 'scanning') {
      // The illuminated edge sweeps back and forth across the contact.
      const y = Math.sin(p.progress * Math.PI * 3) * 6
      point.set(0, .09 * busHeight, -.61 * busDepth).applyMatrix4(frame)
      end.set(-8, y, -25.5).applyMatrix4(frame)
      across.set(8, y, -25.5).applyMatrix4(frame)
      vertex(point, cold, .18)
      vertex(end, cold, .65)
      vertex(end, cold, 1)
      vertex(across, cold, 1)
      vertex(across, cold, .65)
      vertex(point, cold, .18)
    } else if (p.speed > 0) {
      for (const side of [-1, 1]) {
        point.set(side * .272, -.35 * busHeight, .6 * busDepth).applyMatrix4(frame)
        end.set(side * .272, -.35 * busHeight, .6 * busDepth + p.speed * .082).applyMatrix4(frame)
        vertex(point, tint, .72)
        vertex(end, tint, 0)
      }
    }
  }
  function flush(count) {
    points.setDrawRange(0, count)
    lines.setDrawRange(0, n)
    for (const geometry of [points, lines]) {
      geometry.attributes.position.needsUpdate = true
      geometry.attributes.color.needsUpdate = true
    }
    n = 0
  }
  return { signal, flush, map }
}

function ease(t) {
  t = Math.max(0, Math.min(t, 1))
  return t * t * (3 - 2 * t)
}

export function createProbes(THREE, group) {
  const T = THREE, root = new T.Group()
  root.name = 'Survey craft'
  root.visible = false
  group.add(root)
  const skin = new T.MeshStandardMaterial({ vertexColors: true, roughness: .52, metalness: .3 })
  const lamps = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  function fleet(geometry, material, size) {
    const mesh = new T.InstancedMesh(geometry, material, size)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled = false
    root.add(mesh)
    return mesh
  }
  const bus = fleet(assembly(T, scanner).scale(1, busHeight, busDepth), skin, 6)
  const solar = fleet(assembly(T, arrayWing).scale(bladeLength, 1, 1), skin, 12)
  const lit = fleet(assembly(T, lights).scale(1, busHeight, busDepth), lamps, 6)
  const fx = effects(T, root)
  const body = new T.Object3D(), wing = new T.Object3D(), mount = new T.Matrix4()
  const origin = new T.Vector3(), dir = new T.Vector3(), up = new T.Vector3()
  const previous = new T.Quaternion()

  function update(s) {
    const active = s.survey.active
    root.visible = active.length > 0
    if (!root.visible) return
    for (let i = 0; i < active.length; i++) {
      const p = active[i]
      const open = p.phase === 'launch' ? ease((p.elapsed - .2) / .65)
        : p.phase === 'dock' ? 1 - ease((p.elapsed - .32) / .6) : 1
      body.position.fromArray(p.p)
      up.fromArray(p.up)
      body.quaternion.setFromRotationMatrix(mount.lookAt(origin, dir.fromArray(p.dir), up))
      if (p.prior && p.elapsed < .4) {
        previous.setFromRotationMatrix(mount.lookAt(origin, dir.fromArray(p.prior), up))
        body.quaternion.slerp(previous, 1 - ease(p.elapsed / .4))
      }
      body.rotateX((1 - open) * halfPi)
      body.rotateZ(open * .23 * Math.sin(1.6 * p.age + p.bay))
      body.updateMatrix()
      bus.setMatrixAt(i, body.matrix)
      lit.setMatrixAt(i, body.matrix)
      for (const side of [-1, 1]) {
        wing.position.set(side * .56, .45 * busHeight, 0)
        wing.rotation.set(open * .94, side < 0 ? Math.PI : 0, side * (open * (halfPi + .16) - halfPi), 'ZXY')
        wing.updateMatrix()
        solar.setMatrixAt(2 * i + (side > 0 ? 1 : 0), mount.multiplyMatrices(body.matrix, wing.matrix))
      }
      fx.signal(p, i, body.matrix)
    }
    bus.count = lit.count = active.length
    solar.count = active.length * 2
    for (const mesh of [bus, solar, lit]) mesh.instanceMatrix.needsUpdate = true
    fx.flush(active.length)
  }

  function dispose() {
    group.remove(root)
    for (const child of root.children) {
      child.geometry.dispose()
      if (child.isInstancedMesh) child.dispose()
      else child.material.dispose()
    }
    skin.dispose()
    lamps.dispose()
    fx.map.dispose()
  }
  return { update, dispose }
}
