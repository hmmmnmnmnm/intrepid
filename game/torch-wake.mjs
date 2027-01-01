// The four blades in model/nozzle.py divide the recessed manifold into five
// slots. Work in ship metres, with the jet travelling aft along positive Z.
const PITCH = (2.25 - .671) / 5
const MAX_LENGTH = 22
const unit = x => Number.isFinite(x) ? Math.max(0, Math.min(x, 1)) : 0

const throatVertex = /* glsl */ `
  attribute vec2 slot;
  uniform float aperture, pitch;
  varying vec3 vFace;
  void main() {
    vec2 p = vec2(position.x, 2.0 * position.y - 1.0);
    vFace = vec3(p, slot.y * 9.0 + sign(slot.x) * 2.1);
    vec2 face = slot + p * vec2(aperture, 0.5 * pitch);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(face, 0.0, 1.0);
  }
`

const throatFragment = /* glsl */ `
  uniform float burn, cycle;
  varying vec3 vFace;
  void main() {
    // Keep the emitter between the vanes, with a white arc inside a blue rim.
    float x = vFace.x;
    float ripple = 0.72 * sin(13.0 * x + vFace.z + 6.0 * cycle)
                 + 0.28 * sin(31.0 * x + 3.4 * vFace.z - 23.0 * cycle);
    float y = vFace.y + 0.065 * ripple;
    // Broaden subpixel arcs while preserving their integrated brightness.
    float pixel = fwidth(y);
    float variance = 1.0 + pixel * pixel;
    float core = exp2(-9.0 * y * y / variance) * inversesqrt(variance);
    float rim = 1.0 - smoothstep(0.2, 1.0, abs(vFace.y));
    float edge = 1.0 - smoothstep(0.63, 1.0, abs(x));
    vec3 light = vec3(0.05, 0.94, 3.7) * rim
               + vec3(4.2, 9.4, 12.8) * core * (0.42 + 0.58 * burn);
    gl_FragColor = vec4(light, edge * burn * (0.94 + 0.06 * ripple));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const jetVertex = /* glsl */ `
  attribute vec2 slot;
  uniform float aperture, reach, cycle;
  varying vec4 vJet;
  varying float vCell;
  void main() {
    float t = position.y;
    float z = t * reach;
    float seed = sign(slot.x) * 2.1 + slot.y * 3.0;
    // The first compression is broad. Successive cells shorten and weaken.
    vCell = 6.2831853 * (t * (3.1 + 1.35 * t) - 0.5)
          + 0.14 * sin(5.0 * cycle + seed + 9.0 * t);
    float pinch = (0.5 + 0.5 * cos(vCell)) * (1.0 - t);
    float blend = smoothstep(0.0, 6.0, z);
    float wave = sin(17.0 * t - 8.0 * cycle + seed);
    vec2 radii = vec2(aperture, 0.12 + 0.55 * blend)
               * (1.0 - 0.52 * t - 0.18 * pinch + 0.035 * t * wave);

    // Support point of a flat elliptical stream, perpendicular to the sight
    // line in cross section. The sheet has the full slot width from above
    // and only its thickness in profile, even as the chase camera orbits.
    vec3 eye = -modelViewMatrix[3].xyz * mat3(modelViewMatrix);
    vec2 axis = vec2(eye.y - slot.y, slot.x - eye.x) * radii;
    vec2 across = radii * axis / max(length(axis), 0.0001);
    vec2 centre = vec2(slot.x, slot.y * (1.0 - 0.76 * blend));
    centre.y += t * 0.16 * wave;
    vec3 p = vec3(centre + position.x * across, z);
    vJet = vec4(position.xy, slot.y, seed);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`

const jetFragment = /* glsl */ `
  uniform float burn, cycle;
  varying vec4 vJet;
  varying float vCell;
  void main() {
    float x = vJet.x, t = vJet.y;
    // Fine advected strands move through the standing recompression fronts.
    float flow = 24.0 * t - 11.0 * cycle + vJet.w;
    float shear = sin(7.0 * x + flow);
    float strand = 24.0 * x + 1.4 * shear + 9.0 * t - 4.0 * cycle + 0.36 * vJet.w;
    float silk = sin(strand) * (1.0 - smoothstep(1.0, 3.0, fwidth(strand)));
    float r = abs(x + 0.045 * t * shear);
    float core = exp2(-3.8 * r * r);
    float front = vCell + 2.4 * r * r + 0.16 * shear;
    float shock = 0.5 + 0.5 * cos(front);
    shock *= shock;
    shock *= shock;
    // Nearly end-on views resolve the mean energy of a cell instead of a strobe.
    float band = mix(shock * shock, 0.196, smoothstep(0.6, 1.9, fwidth(front)));
    float edge = 1.0 - smoothstep(0.59, 1.0, r);
    float thread = 0.825 + 0.165 * silk + 0.06 * shear;
    float tail = exp2(-2.9 * t) * (1.0 - smoothstep(0.52, 1.0, t));
    // The outer four sheets hand off to a single hot spine downstream.
    float outer = smoothstep(0.0, 0.6, abs(vJet.z));
    float density = 1.0 - outer * smoothstep(0.03, 0.26, t) * 0.88;
    vec3 gas = mix(vec3(0.009, 0.16, 0.84), vec3(0.017, 0.53, 0.76), t);
    vec3 light = gas * (0.15 + 0.85 * core) * thread
               + vec3(0.056, 1.18, 1.48) * core * band
               + vec3(0.99, 2.65, 3.7) * exp2(-23.0 * t) * thread;
    float alpha = burn * edge * tail * density * smoothstep(0.0, 0.023, t);
    #ifdef TONE_MAPPING
      // Direct sRGB fallback blends after tone mapping. Reserve headroom
      // where the five sheets overlap brightest at the lip.
      alpha *= mix(0.34, 0.76, smoothstep(0.13, 0.54, t));
    #endif
    gl_FragColor = vec4(light, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

// One instanced strip for all ten slots in each pass. Only uniforms change.
function strips(T, offset, segments, length, aperture) {
  const positions = [], indices = [], slots = []
  for (let i = 0; i <= segments; i++) {
    positions.push(-1, i / segments, 0, 1, i / segments, 0)
    const j = 2 * i
    if (i) indices.push(j - 2, j - 1, j, j, j - 1, j + 1)
  }
  for (const side of [-1, 1]) {
    for (let i = -2; i <= 2; i++) slots.push(side * offset, i * PITCH)
  }
  const geometry = new T.InstancedBufferGeometry()
  geometry.setIndex(indices)
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('slot', new T.InstancedBufferAttribute(new Float32Array(slots), 2))
  geometry.instanceCount = slots.length / 2
  geometry.boundingSphere = new T.Sphere(new T.Vector3(0, 0, length / 2),
    Math.hypot(offset + aperture, 1.6, length / 2))
  return geometry
}

export function createTorchWake(T, group, { nozzleStation, nozzleWidth, nozzleOffset }) {
  const aperture = (nozzleWidth - .554) / 2
  const uniforms = {
    aperture: { value: aperture }, pitch: { value: PITCH },
    burn: { value: 0 }, reach: { value: 0 }, cycle: { value: 0 },
  }
  function add(name, depth, segments, length, vertexShader, fragmentShader) {
    const geometry = strips(T, nozzleOffset, segments, length, aperture)
    const material = new T.ShaderMaterial({
      uniforms, vertexShader, fragmentShader,
      transparent: true, blending: T.AdditiveBlending, depthWrite: false,
      side: T.DoubleSide, forceSinglePass: true,
    })
    const mesh = new T.Mesh(geometry, material)
    mesh.name = name
    mesh.position.set(0, 1.25, nozzleStation + depth)
    mesh.visible = false
    mesh.raycast = () => {}
    group.add(mesh)
    return mesh
  }
  const face = add('Torch throats', .024, 1, 0, throatVertex, throatFragment)
  const jets = add('Torch wake', .12, 48, MAX_LENGTH, jetVertex, jetFragment)

  const last = new T.Vector3(), delta = new T.Vector3(), forward = new T.Vector3()
  const attitude = new T.Quaternion()
  let axial = 1, fresh = true, place, disposed = false

  function update(s, dt, reduce = false) {
    if (disposed) return
    const f = s?.flight, voyage = s?.voyage
    if (!f || s.landed || voyage?.docked || voyage?.outside || voyage?.landedAt ||
        s.approach?.active || s.nav?.jumping || s.place === 'warp' || s.place === 'berth') {
      face.visible = jets.visible = false
      fresh = true
      return
    }

    if (place !== s.place) fresh = true
    place = s.place
    const step = !s.paused && dt > 0 ? Math.min(dt, .25) : 0
    if (fresh || step) {
      // Thrust includes manoeuvring jets and braking. Project the delivered
      // impulse on ship -Z, retaining its direction between simulation ticks.
      if (fresh) axial = 1
      if (f.v && f.q) {
        delta.fromArray(f.v)
        if (!fresh) delta.sub(last)
        last.fromArray(f.v)
        const magnitude = delta.length()
        if (magnitude > 1e-7) {
          forward.set(0, 0, -1).applyQuaternion(attitude.fromArray(f.q))
          axial = unit(delta.dot(forward) / magnitude)
        }
      }
      let power = unit(f.thrust) * axial
      const skim = s.scoop
      if (skim?.active) {
        // Orbital velocity is frozen during a pass. Hydrogen from the open
        // scoops feeds the torches directly, up to 8.8 t/s plus steady bonus.
        power = unit(skim.open) * (.18 + .24 * unit((skim.speed - 170) / 230))
              + .32 * unit(skim.flow / 11440)
      }
      // The throat answers first. Residual gas keeps moving after cut-off.
      const { burn, reach, cycle } = uniforms
      const distance = 1.6 + (MAX_LENGTH - 1.6) * Math.sqrt(power)
      const start = fresh ? power : burn.value
      const response = power > start ? .055 : .12
      burn.value = power + (start - power) * Math.exp(-step / response)
      reach.value = fresh ? distance : distance + (reach.value - distance) * Math.exp(-step / .15)
      if (!reduce) {
        // Integrate the exponential response so frame rate cannot change the flow.
        const impulse = power * step + (start - burn.value) * response
        cycle.value = (cycle.value + .8 * step + .85 * impulse) % (2 * Math.PI)
      }
      fresh = false
    }
    // The viewer's subdued discharge remains on its own in a glide.
    face.visible = jets.visible = s.view === 'chase' && uniforms.burn.value > .002
  }

  function dispose() {
    if (disposed) return
    disposed = true
    for (const mesh of [face, jets]) {
      mesh.removeFromParent()
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  }
  return { update, dispose }
}
