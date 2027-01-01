import { clamp, seedRandom } from './math.mjs'

// The sky already supplies the kilometre-scale cloud deck. These are the
// moving walls of the shear layer, in metres relative to Intrepid.
const STEP = 320, ROWS = 10, PUFFS = 8
const LEAD = 137.5, SAMPLES = 9
const LEVEL = 1200, WIND = 280, MAX_FLOW = 8800 * 1.3 // scoop.mjs
const STRIKE_RANGE = 3 * STEP
const TAU = Math.PI * 2
const unit = x => clamp(x, 0, 1)

// One small repeating tile. RG advect the vapour, B is the envelope of
// overlapping cells, A their relief under the Jovian sun (upper port).
function weatherTile(T) {
  const size = 128, random = seedRandom(0x71ee)
  const bytes = new Uint8Array(size * size * 4)
  const grid = Float32Array.from({ length: size * size }, random)
  function noise(x, y, n) {
    const i = Math.floor(x), j = Math.floor(y)
    const a = i % n, b = (i + 1) % n, c = (j % n) * size, d = ((j + 1) % n) * size
    let u = x - i, v = y - j
    u *= u * (3 - 2 * u)
    v *= v * (3 - 2 * v)
    return (1 - v) * (grid[c + a] * (1 - u) + grid[c + b] * u) +
           v * (grid[d + a] * (1 - u) + grid[d + b] * u)
  }
  function curl(x, y) {
    return .56 * noise(x, y, 8) + .29 * noise(2 * x + 5, 2 * y, 16) +
           .15 * noise(4 * x, 4 * y + 9, 32)
  }
  const index = (x, y) => 4 * ((x & 127) + size * (y & 127))
  for (let y = 0; y < size; ++y) for (let x = 0; x < size; ++x) {
    const u = x / 16, v = y / 16, i = index(x, y)
    const r = curl(u, v), g = curl(u + 3.72, v + 5.18)
    const px = u + .94 * (r - .5), py = v + .94 * (g - .5)
    let cap = 0
    for (let b = Math.floor(py) - 1; b <= Math.floor(py) + 1; ++b) {
      for (let a = Math.floor(px) - 1; a <= Math.floor(px) + 1; ++a) {
        const k = (a & 7) + 8 * (b & 7)
        const dx = px - a - .11 - .78 * grid[k + 64], dy = py - b - .11 - .78 * grid[k + 128]
        cap = Math.max(cap, 1 - (dx * dx + dy * dy) * (1.05 + grid[k + 192]))
      }
    }
    bytes[i] = 255 * r
    bytes[i + 1] = 255 * g
    bytes[i + 2] = 255 * (.70 * cap + .30 * g)
  }
  const h = (x, y) => bytes[index(x, y) + 2]
  for (let y = 0; y < size; ++y) for (let x = 0; x < size; ++x) {
    const near = h(x + 1, y - 1) - h(x - 1, y + 1)
    const shade = h(x, y) - h(x - 5, y + 3)
    bytes[index(x, y) + 3] = clamp(128 + 1.42 * near + .62 * shade, 0, 255)
  }
  const texture = new T.DataTexture(bytes, size, size)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.magFilter = T.LinearFilter
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

const output = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`

const bankVertex = /* glsl */ `
  uniform vec3 drift;
  attribute vec4 bank, shape;
  varying vec2 disc;
  varying vec3 point;
  varying vec4 shade;
  void main() {
    float depth = -bank.z - drift.z;
    float cover = smoothstep(50., 165., depth) * (1. - smoothstep(1460., 2850., depth));
    if (cover == 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
    disc = position.xy;
    vec2 slope = vec2(.16 + .22 * shape.z, .29 * shape.z - .145);
    vec2 offset = (disc + disc.yx * slope) * shape.xy;
    point = bank.xyz + drift + vec3(offset, position.z * shape.y);
    shade = vec4(bank.w * cover, shape.zw, smoothstep(290., 2580., depth));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(point, 1.);
  }
`
const bankFragment = /* glsl */ `
  uniform sampler2D grain;
  uniform vec4 travel, pulse;
  varying vec2 disc;
  varying vec3 point;
  varying vec4 shade;
  void main() {
    // Unequal shears break up the silhouette and expose hot, scalloped
    // edges. The three scales share the same baked directional occlusion.
    vec2 uv = disc * vec2(.42, .32) + shade.y * vec2(5.7, 2.3);
    float clock = travel.y;
    vec4 a = texture2D(grain, uv - vec2(.005, .008) * clock);
    vec4 b = texture2D(grain, uv * 3.31 + .26 * a.rg + vec2(.023, -.011) * clock);
    vec4 c = texture2D(grain, uv * 12.7 + .47 * b.gr - .035 * clock);
    vec2 p = disc + .48 * (a.rg - .5) + .13 * (b.gr - .5);
    float depth = .55 - dot(p, p) + dot(vec3(a.b, b.b, c.b) - .60, vec3(.68, .33, .12));
    float opacity = shade.x * smoothstep(-.14, .16, depth) * (1. - smoothstep(.74, .92, dot(disc, disc)));
    // A clear sightline down the valley, including on the narrower bridge feed.
    vec2 angle = point.xy / max(50., -point.z);
    opacity *= smoothstep(.075, .185, length(angle * vec2(1., 1.32)));
    float face = dot(p, vec2(-.64, .87));
    float relief = dot(vec3(a.a, b.a, c.a) - .5, vec3(.72, .41, .23));
    float light = clamp(shade.z + .51 * face + relief, 0., 1.);
    float rim = (1. - smoothstep(.01, .26, depth)) * smoothstep(-.28, .65, face);
    vec3 shadow = mix(vec3(.042, .029, .053), vec3(.27, .077, .032), .53 + .47 * p.y);
    vec3 sun = mix(vec3(.97, .344, .081), vec3(2.72, 1.61, .74), light * light);
    vec3 gas = mix(shadow, sun, light * light) + vec3(2.65, 1.63, .65) * rim;
    gas = mix(gas, vec3(1.03, .48, .21), .66 * shade.w);
    if (pulse.w > 0.) {
      vec3 cell = (point - pulse.xyz) * vec3(.0054, .0037, .0046);
      gas += vec3(.46, 1.25, 2.66) * pulse.w * exp2(-2.1 * dot(cell, cell)) * (.6 + b.b);
    }
    gl_FragColor = vec4(gas, opacity);
    ${output}
  }
`

// A shallow dome gives each puff parallax as the ship passes its flank.
// Emit whole rows far to near. The instance buffer only changes on crossing
// a 320 m boundary, when both the incoming and outgoing rows are invisible.
function cloudBanks(T) {
  const g = new T.InstancedBufferGeometry()
  const points = [0, 0, .28], indices = []
  for (let i = 0; i < 12; ++i) {
    const x = Math.cos(i * TAU / 12), y = Math.sin(i * TAU / 12)
    const a = 2 * i + 1, b = 2 * ((i + 1) % 12) + 1
    points.push(x * .58, y * .58, .207, x, y, 0)
    indices.push(0, a, b, a, a + 1, b, b, a + 1, b + 1)
  }
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setIndex(indices)
  g.instanceCount = ROWS * PUFFS
  for (const key of ['bank', 'shape']) {
    const attr = new T.InstancedBufferAttribute(new Float32Array(g.instanceCount * 4), 4)
    g.setAttribute(key, attr.setUsage(T.DynamicDrawUsage))
  }
  return g
}

function fillBanks(geometry, row, seed) {
  const { bank, shape } = geometry.attributes
  let count = 0
  for (let i = ROWS - 1; i >= 0; --i) {
    const id = row + i, rand = seedRandom(seed ^ Math.imul(id, 0x920e7))
    const storm = id % 8 === 7
    const side = storm ? stormSide(id) : (id % 2 ? 1 : -1)
    const rise = storm ? 195 : 24 + rand() ** 1.6 * 314
    const gap = 160 + 105 * rand()
    function puff(z, x, y, rx, ry, opacity, light) {
      bank.setXYZW(count, x, y, -i * STEP - z, opacity)
      shape.setXYZW(count++, rx, ry, rand(), light)
    }
    // Broad anvil, dark wall and the sun-facing, broken cauliflower crest.
    puff(306, side * (710 + 90 * rand()), rise + 69, 505, 112 + 82 * rand(), .62, .48)
    puff(267, side * (gap + 404), -78, 403, 257 + 83 * rand(), .98, .21)
    puff(222, side * (gap + 278), rise * .66, 276, 188 + 117 * rand(), .98, .34)
    puff(189, side * (gap + 225), rise, 193, 105 + 66 * rand(), .91, .57)
    puff(147, -side * (550 + 107 * rand()), -85 + 116 * rand(), 367, 150 + 110 * rand(), .92, .32)
    puff(103, side * (gap + 111), -90 + rand() * 158, 130, 64 + rand() * 80, .76, .42)
    // Sheared billows peel away below the wings. Leave the keel clear even
    // at the 1116 m floor of a manual pass.
    puff(56, -side * (140 + 150 * rand()), -276, 347 + 150 * rand(), 143, .84, .51)
    puff(10, side * (68 + 147 * rand()), -215 - rand() * 65, 238 + 123 * rand(), 104, .83, .42)
  }
  bank.needsUpdate = shape.needsUpdate = true
}

// Sample the same bends as the scoop sight at 0, 275 and 550 m, with
// intermediate knots to round the turns. The throat uses the actual target.
function readStream(out, q) {
  out[0] = q.targetX - q.x
  out[1] = q.targetAltitude - q.altitude
  for (let i = 1; i < SAMPLES; ++i) {
    const t = (q.distance + i * LEAD) / WIND, p = q.phase
    const u = unit((t - .65) / 3.25), swell = u * u * (3 - 2 * u)
    out[i * 2] = swell * (56 * Math.sin(.39 * t + p) + 17 * Math.sin(.73 * t - p)) - q.x
    out[i * 2 + 1] = LEVEL + swell * (38 * Math.sin(.31 * t - p) + 12 * Math.sin(.69 * t + p)) - q.altitude
  }
}

const current = /* glsl */ `
  uniform vec4 travel;
  uniform vec2 path[${SAMPLES}];
  attribute vec4 eddy;
  vec2 stream(float z) {
    float u = clamp(-z / ${LEAD}, 0., ${SAMPLES - 1}.);
    int k = min(int(u), ${SAMPLES - 2});
    return mix(path[k], path[k+1], u - float(k));
  }
`

// Broken filaments along the two shoulders of the current. Their cross
// section follows the actual 44 × 29 m collection ellipse. Coherent flow
// catches pale green light when the separators are running well.
const wispVertex = /* glsl */ `
  ${current}
  varying vec4 ribbon;
  varying vec2 tile;
  void main() {
    float t = position.y;
    float z = mod(eddy.x * 1440. + travel.x, 1440.) - 1190. + t * (58. + 114. * eddy.y);
    float turn = (z - travel.x) * .014 + 23. * eddy.w;
    float theta = eddy.z * 6.2832 + .28 * sin(turn) + .09 * cos(2.8 * turn + travel.y);
    vec2 outwards = vec2(cos(theta), sin(theta));
    float width = 2.4 + 12. * eddy.w * eddy.w;
    float radius = .96 + 1.47 * eddy.w * eddy.w + .17 * sin(.74 * turn - travel.y * .67);
    vec2 p = stream(z) + outwards * vec2(44., 29.) * radius;
    p += vec2(-outwards.y, outwards.x) * position.x * width;
    float cover = smoothstep(20., 111., -z) * (1. - smoothstep(510., 978., -z));
    cover *= smoothstep(.054, .18, length(p) / max(40., -z));
    ribbon = vec4(position.xy, cover, eddy.w);
    tile = vec2(t * .53 + eddy.z * 9. + travel.y * .044, position.x * .21 + eddy.y);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, z, 1.);
  }
`
const wispFragment = /* glsl */ `
  uniform sampler2D grain;
  uniform float capture;
  varying vec4 ribbon;
  varying vec2 tile;
  void main() {
    vec4 curls = texture2D(grain, tile);
    vec4 fine = texture2D(grain, tile * vec2(1.71, 3.84) + .28 * curls.gr);
    float filament = ribbon.x + .84 * (curls.g - .5) + .21 * (fine.g - .5);
    float vein = exp2(-34. * filament * filament) * smoothstep(.31, .87, fine.b);
    float mist = smoothstep(.24, .79, curls.r * .67 + .33 * fine.r);
    float cover = ribbon.z * (1. - smoothstep(.03, .97, dot(ribbon.xy, ribbon.xy)));
    vec3 vapour = mix(vec3(2.4, 1.35, .51), vec3(.48, 1.86, 2.06), capture * (1. - ribbon.w));
    gl_FragColor = vec4(vapour + vein * vec3(.91, .85, .73), cover * (.17 * mist + .48 * vein));
    ${output}
  }
`

// Condensate in ragged squalls. Streaks are aligned with the projected
// velocity in each lens. At higher airspeed the shutter catches longer tails.
const rainVertex = /* glsl */ `
  ${current}
  varying vec4 fleck;
  void main() {
    float z = mod(eddy.x * 792. + travel.x, 792.) - 698.;
    float theta = eddy.y * 6.2832;
    float scatter = eddy.z * eddy.z;
    vec2 xy = stream(z) + vec2(cos(theta), sin(theta)) * (vec2(46., 30.) + scatter * vec2(176., 113.));
    float gust = sin(.031 * (z - travel.x) + .038 * xy.x + .061 * xy.y);
    xy += vec2(7.6, 3.9) * gust + vec2(4.8, 6.3) * sin(eddy.w * 35. + travel.y);
    vec3 p = (modelViewMatrix * vec4(xy, z, 1.)).xyz;
    if (p.z >= -13. || z <= -670. || z >= 80.) { gl_Position = vec4(2., 2., 2., 1.); return; }
    vec3 wind = mat3(modelViewMatrix) * vec3(.027 * gust, -.043, 1.);
    vec2 motion = wind.xy * -p.z + p.xy * wind.z;
    vec2 axis = motion / max(.001, length(motion));
    float unit = max(.1, -p.z / projectionMatrix[1][1]);
    float width = max(.14 + .19 * eddy.w, .0031 * unit);
    float lengthM = travel.z * (.005 + .022 * eddy.w * eddy.w);
    float run = lengthM * length(motion) / max(1., -p.z);
    p.xy += position.y * axis * (run + width) + vec2(-axis.y, axis.x) * position.x * width;
    float veil = smoothstep(13., 56., -p.z) * (1. - smoothstep(305., 670., -z));
    veil *= smoothstep(.075, .245, length(p.xy) / max(20., -p.z));
    float hull = smoothstep(1., 1.36, length(xy / vec2(38., 17.)));
    veil *= mix(1., hull, smoothstep(-75., -38., z));
    veil *= 1. - smoothstep(24., 80., z);
    float burst = smoothstep(.34, .95, gust);
    fleck = vec4(position.xy, veil * (.16 + .34 * burst + .18 * travel.w), eddy.w);
    gl_Position = projectionMatrix * vec4(p, 1.);
  }
`
const rainFragment = /* glsl */ `
  varying vec4 fleck;
  void main() {
    float taper = (1. - smoothstep(.35, 1., fleck.y)) * (.5 + .5 * fleck.y);
    float filterWidth = clamp(1.85 * fwidth(fleck.x), 1., 3.);
    float x2 = fleck.x * fleck.x;
    float sharp = exp2(-16. * x2 / (filterWidth * filterWidth)) / filterWidth;
    vec3 glint = mix(vec3(1.7, .93, .38), vec3(3.16, 2.59, 1.73), fleck.w);
    gl_FragColor = vec4(glint, fleck.z * (sharp + .13 * (1. - x2)) * taper);
    ${output}
  }
`

function strips(T, count, segments, seed) {
  const g = new T.InstancedBufferGeometry()
  const positions = [], indices = []
  for (let i = 0; i <= segments; ++i) {
    const y = 2 * i / segments - 1
    positions.push(-1, y, 0, 1, y, 0)
    const k = 2 * i
    if (i) indices.push(k - 2, k - 1, k, k, k - 1, k + 1)
  }
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setIndex(indices)
  g.setAttribute('eddy', new T.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, seedRandom(seed)), 4))
  g.instanceCount = count
  return g
}

// Shafts through gaps in the upper deck run parallel to the stage key.
// These spans live between the banks, so even the broad light has parallax.
const shaftVertex = /* glsl */ `
  uniform vec4 travel;
  uniform vec3 drift;
  attribute vec4 eddy;
  varying vec4 shaft;
  varying vec3 point;
  void main() {
    float z = mod(eddy.x * 2380. + travel.x, 2380.) - 2380.;
    float cover = smoothstep(380., 780., -z) * (1. - smoothstep(1560., 2360., -z));
    if (cover == 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
    float span = 266. + 322. * eddy.w;
    point = vec3(1370. * (eddy.y - .58) + drift.x, 28. + 115. * eddy.z + drift.y, z);
    point += vec3(.81, -.29, -.54) * span * position.y;
    point.xy += vec2(.35, 1.) * (36. + eddy.z * 86.) * position.x;
    shaft = vec4(position.xy, cover, eddy.y + .009 * travel.y);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(point, 1.);
  }
`
const shaftFragment = /* glsl */ `
  uniform sampler2D grain;
  varying vec4 shaft;
  varying vec3 point;
  void main() {
    vec2 uv = vec2(shaft.x * .31, shaft.y * .035 + shaft.w);
    vec2 gap = texture2D(grain, uv).rg;
    float slit = texture2D(grain, uv * vec2(4.7, .24)).r;
    float sun = smoothstep(.4, .78, .45 * gap.x + .33 * gap.y + .22 * slit);
    float edge = 1. - smoothstep(.07, .99, dot(shaft.xy, shaft.xy));
    edge *= smoothstep(.05, .21, length(point.xy) / max(50., -point.z));
    gl_FragColor = vec4(1.59, .96, .44, shaft.z * edge * (.045 + .26 * sun));
    ${output}
  }
`

// A branching discharge lights its source cloud and dies away before the
// next cell. Both the fork and the scattered light share a local envelope.
function stormSide(row) {
  return Math.floor(row / 8) % 2 ? 1 : -1
}

function lightning(T) {
  const random = seedRandom(0x8ced), vertices = [], indices = [], branches = []
  function channel(x, y, dx, dy, segments, power) {
    const start = vertices.length / 3
    for (let i = 0; i <= segments; ++i) {
      const t = i / segments, arc = start + 2 * i
      const jitter = (random() - .5) * 7 * power
      const offset = x + dx * t + jitter
      const height = y + dy * t
      const w = power * Math.min(1, (1 - t) * 3, power === 1 ? t * 7 : 1)
      vertices.push(offset, height, -w, offset, height, w)
      if (i) indices.push(arc - 2, arc - 1, arc, arc, arc - 1, arc + 1)
      if (power === 1 && (i === 14 || i === 31 || i === 39 || i === 52)) {
        const sign = i % 2 ? -1 : 1
        branches.push([offset, height, sign * (29 + random() * 46), -52 - random() * 42, 26, .46])
      }
      x += (random() - .5) * 12 * power
    }
  }
  channel(62, 158, -128, -351, 78, 1)
  for (const branch of branches) channel(...branch)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setIndex(indices)
  return g
}
const boltVertex = /* glsl */ `
  uniform vec4 pulse;
  varying vec2 arc;
  void main() {
    vec3 p = pulse.xyz;
    p.x += sign(p.x) * position.x + 18. * position.z + 9. * sin(position.y * .075 + sign(p.x));
    p.y += position.y;
    float leader = smoothstep(0., .16, (pulse.z + ${STRIKE_RANGE}.) / 26. - (158. - position.y) / 351.);
    arc = vec2(sign(position.z), abs(position.z) * leader);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
  }
`
const boltFragment = /* glsl */ `
  uniform vec4 pulse;
  varying vec2 arc;
  void main() {
    float x = arc.x * arc.x;
    float core = exp2(-180. * x);
    float energy = pulse.w * pulse.w * arc.y;
    gl_FragColor = vec4(vec3(5.4, 7.9, 10.) * core + vec3(.21, .68, 1.47) * exp2(-7. * x), energy);
    ${output}
  }
`

export function createCurrent(THREE, group) {
  const field = new THREE.Group()
  field.name = 'Pelagos / shear layer'
  field.layers.enable(1)
  field.visible = false
  field.renderOrder = -10 // behind the viewer's hull-scale intake mist
  group.add(field)

  const drift = new THREE.Vector3(), travel = new THREE.Vector4(), pulse = new THREE.Vector4()
  const path = new Float32Array(SAMPLES * 2), grain = weatherTile(THREE)
  const uniforms = {
    drift: { value: drift }, travel: { value: travel }, path: { value: path },
    pulse: { value: pulse }, grain: { value: grain }, capture: { value: 0 },
  }
  function layer(name, geometry, vertexShader, fragmentShader, additive = false) {
    const material = new THREE.ShaderMaterial({
      name, uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false,
      side: THREE.DoubleSide, forceSinglePass: true,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = name
    mesh.layers.enable(1) // isolated exterior cameras on the bridge and in the lounge
    mesh.frustumCulled = false
    mesh.raycast = () => {}
    mesh.renderOrder = field.children.length
    field.add(mesh)
    return mesh
  }

  const banks = layer('Storm banks', cloudBanks(THREE), bankVertex, bankFragment)
  const bolt = layer('Sheet lightning', lightning(THREE), boltVertex, boltFragment, true)
  layer('Sun columns', strips(THREE, 12, 1, 0x91d7), shaftVertex, shaftFragment, true)
  layer('Stream filaments', strips(THREE, 92, 16, 0x72ad), wispVertex, wispFragment)
  layer('Condensate', strips(THREE, 1152, 1, 0x98cf), rainVertex, rainFragment, true)

  let lastRow, lastSeed
  function update(s, dt) {
    const q = s.scoop
    field.visible = !!q?.active
    if (!field.visible) return
    // Sample simulation distance, never integrate a second clock from dt.
    // Pausing, switching lenses and loading a mid-pass save preserve the sky.
    const row = Math.floor(q.distance / STEP), seed = s.seed ^ Math.imul(q.pass, 0x7319)
    if (row !== lastRow || seed !== lastSeed) {
      fillBanks(banks.geometry, row, seed)
      lastRow = row
      lastSeed = seed
    }
    field.rotation.set(-q.pitch, q.x * .00035, q.bank, 'ZXY')
    drift.set(-q.x, LEVEL - q.altitude, q.distance - row * STEP)
    travel.set(q.distance, q.time, q.speed, unit(q.pressure / 58))
    readStream(path, q)
    uniforms.capture.value = unit(q.flow / MAX_FLOW)

    const storm = row - row % 8 + 7
    const age = q.distance - storm * STEP + STRIKE_RANGE
    const flash = unit(age / 26) * unit((164 - age) / 110)
    pulse.set(stormSide(storm) * 370 + drift.x, drift.y + 16, age - STRIKE_RANGE, flash)
    bolt.visible = flash > 0
  }
  function dispose() {
    if (!field.children.length) return
    field.removeFromParent()
    for (const mesh of field.children) {
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    grain.dispose()
    field.clear()
  }
  return { update, dispose }
}
