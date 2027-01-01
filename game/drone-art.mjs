// Tithe Salvage tooling, in hundredths of a contact radius. +Z is the eye.
const iron = 0x273242, recess = 0x101825, steel = 0x71818e, brass = 0xca8850
const ceramic = 0xe6d7ba, rust = 0xbe452e, scarlet = 0xfc603c
const turn = Math.PI * 2

// Bake repeated fittings and paint into one flat-shaded, vertex-coloured mesh.
// No geometry utilities, external textures or per-fastener draws.
function batch(T) {
  const vertices = [], colours = []
  const colour = new T.Color()
  let angle = 0
  function add(geometry, paint, x, y, z, roll = 0) {
    geometry.rotateZ(roll).translate(x, y, z).rotateZ(angle)
    const pos = geometry.attributes.position, index = geometry.index
    colour.setHex(paint)
    for (let i = 0; i < (index ?? pos).count; i++) {
      const v = index ? index.getX(i) : i
      vertices.push(pos.getX(v), pos.getY(v), pos.getZ(v))
      colours.push(colour.r, colour.g, colour.b)
    }
    geometry.dispose()
  }
  return {
    set angle(value) { angle = value },
    box(paint, x, y, z, w, h, d, roll) {
      add(new T.BoxGeometry(w, h, d), paint, x, y, z, roll)
    },
    drum(paint, x, y, z, back, front, depth, sides = 12) {
      add(new T.CylinderGeometry(front, back, depth, sides).rotateX(Math.PI / 2), paint, x, y, z)
    },
    ring(paint, z, inside, outside) {
      add(new T.RingGeometry(inside, outside, 24), paint, 0, 0, z)
    },
    plate(paint, z, depth, points) {
      const shape = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)))
      add(new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false }), paint, 0, 0, z)
    },
    finish() {
      const geometry = new T.BufferGeometry()
      geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
      geometry.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
      geometry.computeVertexNormals()
      geometry.computeBoundingSphere()
      return geometry
    },
  }
}

function hub(T) {
  const b = batch(T)
  b.drum(steel, 0, 0, -27, 21, 25, 17)
  b.drum(iron, 0, 0, -7, 27, 34, 39)
  b.drum(rust, 0, 0, 15, 34, 29, 9)
  b.drum(recess, 0, 0, 21, 29, 27, 6)
  b.drum(brass, 0, 0, 25, 24, 22, 5)
  b.drum(recess, 0, 0, 27, 20, 19, 5)
  for (let i = 0; i < 12; i++) {
    b.angle = (i + .5) * turn / 12
    b.box(i % 3 ? steel : ceramic, 29, 0, 17, 8, 7, 14)
    b.box(iron, 29, 0, 24, 4, 3, 2)
    b.box(iron, 21, 0, 27, 4, 2, 3)
  }
  return b.finish()
}

// Two opposed grapples with insulated jaws, a pivot pin and three hazard bars.
function clasp(b, lamps) {
  b.box(iron, 43, 0, -3, 46, 22, 19)
  b.box(steel, 45, 0, 7, 37, 9, 5)
  b.plate(iron, -13, 25, [[50,-13],[65,-24],[48,-49],[68,-47],[92,-24],
    [92,24],[68,47],[48,49],[65,24],[50,13]])
  for (const side of [-1, 1]) {
    b.plate(ceramic, 12, 6, [[68,15],[87,13],[90,23],[67,44],[53,46],[72,25]]
      .map(([x,y]) => [x,y * side]))
    b.box(rust, 66, side * 38, 19, 14, 6, 3, -side * .74)
    b.box(recess, 80, side * 24, 19, 11, 3, 3, -side * .74)
    lamps.box(0xeeeeee, 80, side * 24, 21, 8, 1.7, 2, -side * .74)
  }
  b.drum(brass, 57, 0, 12, 15, 12, 9, 8)
  b.drum(recess, 57, 0, 17, 8, 8, 4, 8)
  b.drum(steel, 57, 0, 20, 5, 4, 3, 6)
  b.box(scarlet, 81, 0, 14, 14, 23, 6)
  for (let i = -1; i <= 1; i++) b.box(iron, 81, i * 7, 18, 14, 3, 2, .22)
  lamps.box(0xffffff, 90, 0, 14, 3.5, 19, 5)
}

// Three swept cutter heads. Leave open space behind each tooth.
function auger(b, lamps) {
  b.plate(iron, -10, 21, [[18,-12],[49,-22],[76,-24],[94,-9],[76,26],
    [38,54],[53,15],[19,10]])
  b.plate(rust, 11, 5, [[42,-17],[74,-22],[91,-8],[79,12],[49,20],[56,4]])
  b.plate(ceramic, 16, 5, [[55,-13],[76,-17],[89,-8],[73,22],[42,49],[61,8]])
  b.plate(brass, 21, 2, [[81,-11],[89,-8],[73,22],[60,33]])
  b.box(recess, 69, 1, 22, 8, 25, 4, -.39)
  lamps.box(0xffffff, 69, 1, 25, 4, 20, 2, -.39)
  for (let i = 0; i < 3; i++) b.box(steel, 37 + 5 * i, -5, 12, 2.6, 15, 4, -.16)
  b.box(scarlet, 55, -19, 13, 17, 4, 7, -.12)
}

// A six-sector magnetic lifting collar. The segmented rim shields the spokes.
function crown(b, lamps, i) {
  b.box(iron, 46, 0, -4, 44, 13, 17)
  b.box(brass, 46, 0, 6, 34, 5, 4)
  b.plate(iron, -13, 25, [[56,-32],[76,-43],[76,43],[56,32]])
  b.plate(i % 2 ? rust : ceramic, 12, 6, [[60,-26],[75,-37],[84,-14],
    [84,14],[75,37],[60,26],[68,12],[68,-12]])
  b.plate(steel, -6, 25, [[72,-11],[88,-11],[97,0],[88,11],[72,11]])
  b.box(recess, 78, 0, 20, 14, 17, 5)
  lamps.box(0xffffff, 78, 0, 23, 6, 13, 3)
  for (const side of [-1, 1]) {
    b.box(iron, 71, side * 23, 19, 8, 3, 3, side * .4)
    b.box(brass, 71, side * 28, 19, 6, 2, 3, side * .4)
  }
}

function tooling(T, model) {
  const b = batch(T), lamps = batch(T)
  lamps.ring(0xe7e7e7, 30, 13, 17)
  lamps.drum(0xffffff, 0, 0, 31, 10.5, 9, 4, 16)
  const [count, build] = model === 'Auger' ? [3, auger] : model === 'Crown' ? [6, crown] : [2, clasp]
  for (let i = 0; i < count; i++) {
    b.angle = lamps.angle = i * turn / count
    build(b, lamps, i)
  }
  return { rotor: b.finish(), lamps: lamps.finish() }
}

// A soft additive corona also works on the stage's single-pass path without bloom.
function corona(T) {
  const g = new T.PlaneGeometry(2, 2, 16, 16)
  const p = g.attributes.position, colours = []
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i), p.getY(i))
    const glow = Math.max(0, 1 - r) ** 3
    colours.push(glow, glow, glow)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
  return g
}

export function createDrones(T, group) {
  const player = new T.Vector3(), up = new T.Vector3(), facing = new T.Matrix4()
  const metal = new T.MeshStandardMaterial({
    vertexColors: true, metalness: .42, roughness: .54, emissive: 0x171216,
  })
  const tools = new Map(), slots = []
  let body, halo

  function makeSlot(parts) {
    body ??= hub(T)
    halo ??= corona(T)
    const root = new T.Group(), rotor = new T.Mesh(parts.rotor, metal)
    const lamps = new T.Mesh(parts.lamps, new T.MeshBasicMaterial({
      vertexColors: true, polygonOffset: true, polygonOffsetUnits: -2,
    }))
    const glow = new T.Mesh(halo, new T.MeshBasicMaterial({
      vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    }))
    glow.position.z = 34
    rotor.add(lamps)
    root.add(new T.Mesh(body, metal), rotor, glow)
    return { root, rotor, lamps, glow }
  }

  function update(s) {
    let used = 0
    player.fromArray(s.flight.p)
    up.fromArray(s.contacts?.up ?? [0, 1, 0])
    for (const e of s.entities) {
      if (e.kind !== 'drone' || !e.hostile || e.dead || e.hp <= 0) continue
      const { model, phase = 0, charge = 0, flash = 0 } = e
      if (!tools.has(model)) tools.set(model, tooling(T, model))
      const parts = tools.get(model)
      const { root, rotor, lamps, glow } = slots[used] ??= makeSlot(parts)
      used++
      if (!root.parent) group.add(root)
      root.name = e.name
      root.position.fromArray(e.p)
      root.scale.setScalar(e.r / 100)
      // Both points are inertial. Object3D.lookAt would apply the ship-frame
      // parent transform a second time.
      root.quaternion.setFromRotationMatrix(facing.lookAt(player, root.position, up))
      root.rotateZ(.13 * Math.sin(phase))
      rotor.geometry = parts.rotor
      lamps.geometry = parts.lamps
      rotor.rotation.z = model === 'Crown' ? -.47 * phase : model === 'Auger' ? 1.85 * phase : 0
      const open = .93 + .065 * charge - .10 * flash
      rotor.scale.set(model === 'Clasp' ? 1 - .15 * charge : open, open, 1)

      // The eye and the tool tips heat together. Brace, white-out, then recoil.
      const heat = charge ** 5 + flash
      const pulse = 2.6 + .45 * Math.sin(phase * 6) + 4 * charge
      lamps.material.color.setRGB(pulse + heat * 9, .055 + heat * 11, .035 + heat * 9)
      glow.material.color.copy(lamps.material.color)
      glow.material.opacity = .45 + charge * .22 + flash * .30
      glow.scale.setScalar(40 + 48 * charge + 72 * flash)
    }
    for (let i = used; i < slots.length; i++) slots[i].root.removeFromParent()
  }

  function dispose() {
    for (const { root, lamps, glow } of slots) {
      root.removeFromParent()
      lamps.material.dispose()
      glow.material.dispose()
    }
    for (const parts of tools.values()) {
      parts.rotor.dispose()
      parts.lamps.dispose()
    }
    body?.dispose()
    halo?.dispose()
    metal.dispose()
    slots.length = 0
    tools.clear()
  }
  return { update, dispose }
}
