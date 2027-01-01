// All distances below are metres. The flight shell owns the transform from
// inertial coordinates to the ship, as well as the sun, sky and camera.
import { seedRandom } from './math.mjs'
import { edges, grit, weather } from './surface.mjs'

const tau = 2 * Math.PI
const { sin, cos } = Math
const sides = [-1, 1]
const chalk = 0x9b9a90, tin = 0x767c7d, slate = 0x474e52, steel = 0x2d3437
const carbon = 0x15191c, navy = 0x25323a, glass = 0x111a23, cell = 0x18233a
const brass = 0x876a4b, orange = 0x86442c, gold = 0x937442, teal = 0x35565a
// Lamp colours are linear radiance. The stage handles exposure and bloom.
const aqua = [.62,2.35,2.6], warm = [3.1,1.77,.85], red = [4,.19,.05]
const glow = [4.8,1.16,.12], pulse = [1,1,1], mint = [.26,4.2,1.96]
const cabin = [1.15,.78,.51], frost = [.55,1.06,1.37], sodium = [2.4,.83,.22]

function tile(T, size, pixel) {
  const bytes = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y*size + x) * 4
      bytes[i] = bytes[i+1] = bytes[i+2] = pixel(x,y)
      bytes[i+3] = 255
    }
  }
  const grain = new T.DataTexture(bytes, size, size)
  grain.wrapS = grain.wrapT = T.RepeatWrapping
  grain.magFilter = T.LinearFilter
  grain.minFilter = T.LinearMipmapLinearFilter
  grain.generateMipmaps = grain.needsUpdate = true
  return grain
}

function mineral(T) {
  // Periodic value noise from coarse fracture lines down to ice crystals.
  // The same samples drive albedo and bump so the dark seams catch a rim.
  const rng = seedRandom(0x1ce), size = 128
  const relief = new Float32Array(size*size)
  for (let n = 4; n <= size; n *= 2) {
    const grid = Float32Array.from({length:n*n},rng)
    const weight = 1/Math.sqrt(n)
    for (let i = 0; i < relief.length; i++) {
      const u = (i%size)*n/size, v = Math.floor(i/size)*n/size
      const x = Math.floor(u), y = Math.floor(v), next = (x+1)%n
      const a = y*n, b = (y+1)%n*n
      const top = grid[a+x] + (u-x)*(grid[a+next]-grid[a+x])
      const bottom = grid[b+x] + (u-x)*(grid[b+next]-grid[b+x])
      relief[i] += weight * (top + (v-y)*(bottom-top) - .5)
    }
  }
  return tile(T,size,(x,y) => {
    const h = relief[y*size+x]
    const crack = Math.max(0,1-Math.abs(h+.073)*24)
    return Math.min(255, 205 + h*108 - crack*93 + rng()*16)
  })
}

// Sixteen metres of fabricated plate. Cut sheets to unequal sizes around the
// frames instead of laying them in courses. Seams are hairlines and most of the
// tone comes from replacement sheets, weld heat and long run-off stains.
function plating(T) {
  const rng = seedRandom(0x5c07), size = 256
  const sheet = new Uint16Array(size*size), sheets = []
  function cut(x,y,w,h,depth) {
    const long = Math.max(w,h)
    if (long>24 && (long>112 || depth<3 || rng()<.42)) {
      const at = Math.round(long*(.34+.32*rng())/4)*4
      if (w>h || (w===h && rng()<.5)) {
        cut(x,y,at,h,depth+1)
        cut(x+at,y,w-at,h,depth+1)
      } else {
        cut(x,y,w,at,depth+1)
        cut(x,y+at,w,h-at,depth+1)
      }
      return
    }
    const id = sheets.push({ x,y,w,h,tone:rng(),vent:rng()<.07 && w>26 && h>26,patch:rng()<.1 })-1
    for (let j=y; j<y+h; j++) sheet.fill(id,j*size+x,j*size+x+w)
  }
  cut(0,0,size,size,0)
  const streak = Float32Array.from({length:size},() => rng()**3)
  const relief = new Uint8Array(size*size)
  const grain = tile(T,size,(x,y) => {
    const p = sheets[sheet[y*size+x]], u = x-p.x, v = y-p.y
    const dx = Math.min(u,p.w-1-u), dy = Math.min(v,p.h-1-v), d = Math.min(dx,dy)
    const pitch = (d===dx ? v : u)%7, bolt = d===3 && pitch===3
    const slot = p.vent && dx>7 && dy>7 && v%5<2
    // The bluish heat line beside a weld fades before the middle of a sheet.
    const heat = 13*Math.exp(-((d-2.4)**2)*.5), noise = 15*rng()
    const stain = 34*streak[x]*(1-v/p.h)+(rng()<.004 ? 46 : 0)
    relief[y*size+x] = d===0 ? 72 : slot ? 48 : (p.patch ? 192 : 150)+(bolt ? 40 : 0)+noise*.7
    return Math.max(24,Math.min(255,184+34*(p.tone-.5)+(p.patch ? 17 : 0)+noise-heat-stain
      -(d===0 ? 66 : slot ? 88 : bolt ? 24 : 0)))
  })
  const height = tile(T,size,(x,y) => relief[y*size+x])
  grain.anisotropy = height.anisotropy = 4
  return {grain,height}
}

// The berth is one rigid mesh in its own coordinate system. Attenuate the
// open-sky light inside the vault and pool local light around the fittings
// without adding lights to the ship's stage or allocating shadow maps.
function yardLighting(shader) {
  shader.vertexShader = 'varying vec3 vBerth;\n' + shader.vertexShader.replace(
    '#include <begin_vertex>', '#include <begin_vertex>\nvBerth = position;')
  shader.fragmentShader = 'varying vec3 vBerth;\n' + shader.fragmentShader.replace(
    '#include <opaque_fragment>', `
    vec3 p = vec3(abs(vBerth.x), vBerth.yz);
    float aperture = max(p.x, abs(p.y) * 1.45);
    float shade = (1.0 - smoothstep(29.0, 51.0, aperture))
        * smoothstep(-24.0, 0.0, p.z) * (1.0 - smoothstep(12.0, 72.0, p.z));
    outgoingLight *= 1.0 - shade * .78;
    vec3 rail = p - vec3(30.8, -13.8, clamp(p.z, 36.0, 106.0));
    vec3 flood = p - vec3(19.0, 23.6, 54.0);
    vec3 work = p - vec3(35.0, 9.4, 74.0);
    vec2 seal = vec2(length(p.xy) - 12.8, p.z - 23.0);
    vec3 spill = vec3(.07,.54,.83) / (1.0 + .088 * dot(rail,rail))
        + vec3(1.55,1.85,2.3) / (1.0 + .05 * dot(flood,flood))
        + vec3(2.2,1.06,.34) / (1.0 + .09 * dot(work,work))
        + vec3(.24,.66,.93) / (1.0 + .16 * dot(seal,seal));
    outgoingLight += (.024 + diffuseColor.rgb) * spill;
    #include <opaque_fragment>`)
}

// Heat damage follows the broken pressure hull, across otherwise separate
// plates and fittings. The lamps and their spill share the same live colours.
function sableLighting(shader, noise, fault, lock) {
  shader.uniforms.sableNoise = { value:noise }
  shader.uniforms.sableFault = { value:fault }
  shader.uniforms.sableLock = { value:lock }
  shader.vertexShader = 'varying vec3 vSable;\n' + shader.vertexShader.replace(
    '#include <begin_vertex>', '#include <begin_vertex>\nvSable = position;')
  shader.fragmentShader = `
    varying vec3 vSable;
    uniform sampler2D sableNoise;
    uniform vec3 sableFault, sableLock;
  ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
    vec2 plate = vSable.xy + vec2(.29,.66) * vSable.z;
    float ash = texture2D(sableNoise, plate * vec2(.024,.065)).r;
    float burn = abs(vSable.x+18.0) + 26.0 * (ash-.8);
    float charred = 1.0 - smoothstep(23.0,43.0,burn);
    float heat = 1.0 - smoothstep(1.0,10.0,abs(burn-37.0));
    outgoingLight *= mix(vec3(.52,.46,.41), vec3(1.03), smoothstep(.44,.90,ash));
    outgoingLight *= mix(vec3(1.0), vec3(.23,.18,.16), charred);
    outgoingLight *= mix(vec3(1.0), vec3(.91,.56,.36), heat);
    vec3 tear = vSable - vec3(-6.75,1.0,14.0);
    vec3 hatch = vSable - vec3(37.0,-14.0,24.0);
    vec2 ring = vec2(length(hatch.xy) - 8.8,hatch.z);
    vec3 spill = sableFault * .86 / (1.0 + .054 * dot(tear,tear))
      + sableLock * .59 / (1.0 + .14 * dot(ring,ring));
    outgoingLight += (.02 + diffuseColor.rgb) * spill;
    #include <opaque_fragment>`)
}

// Extinction in impact-darkened ice is much stronger than in exposed
// bright veins. Use local coordinates so the cuts rotate with each mass
// and don't show the split in spherical texture coordinates at the poles.
function fracture(shader) {
  shader.vertexShader='varying vec3 vCrag;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\nvCrag=position;')
  shader.fragmentShader='varying vec3 vCrag;\n'+shader.fragmentShader
    .replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 shelf = vec2(vCrag.x-.65*vCrag.z, vCrag.y+.21*vCrag.x);
      float rubble = texture2D(map,1.93*shelf).r;
      float strat = texture2D(map,vec2(1.57,6.24)*shelf+.14*rubble).r;
      float cleft = smoothstep(.642,.912,strat*.68+rubble*.32);
      float frost = smoothstep(.768,.912,.5*strat+.5*rubble);
      diffuseColor.rgb *= .18+.84*cleft;
      diffuseColor.rgb += vec3(.08,.092,.108)*frost*frost;
    `)
    .replace('#include <aomap_fragment>',`
      #include <aomap_fragment>
      reflectedLight.indirectDiffuse *= .17+.35*cleft;
      reflectedLight.indirectSpecular *= .19+.28*frost;
    `)
}

function materials(T) {
  const {grain,height} = plating(T)
  const hull = new T.MeshStandardMaterial({ vertexColors:true, metalness:.16, roughness:.71,
    map:grain, roughnessMap:grain, bumpMap:height, bumpScale:.09 })
  const yard = hull.clone()
  yard.onBeforeCompile = yardLighting
  const rock = mineral(T)
  const stone = new T.MeshStandardMaterial({vertexColors:true,roughness:.87,map:rock,bumpMap:rock,bumpScale:1.2})
  stone.name = 'Fractured minerals'
  stone.onBeforeCompile = fracture
  const lamp = () => new T.MeshBasicMaterial({ vertexColors:true })
  const sable = hull.clone(), breach = lamp(), transfer = lamp()
  sable.name = 'Sable plating'
  breach.name = 'Emergency bus'
  transfer.name = 'Transfer hatch'
  sable.onBeforeCompile = shader => sableLighting(shader,rock,breach.color,transfer.color)
  // The same wear at architectural scale. Chips are decimetres across and
  // run-off crosses several plates below each ledge and coupling.
  const wear = grit(T)
  for (const [material,limit,grime] of [[hull,.14,.68],[yard,.112,.735],[sable,.24,.85]]) {
    weather(T,material,{ grit:wear,wear:limit,grime,dust:0,splash:0,scale:7,edge:.13,relief:.8 })
  }
  return {
    grain, height, rock, wear, hull, yard, sable, breach, transfer,
    paper:new T.MeshStandardMaterial({ vertexColors:true, roughness:.92, side:T.DoubleSide }),
    stone,
    steady:lamp(), ping:lamp(), reply:lamp(), fault:lamp(),
    runway:new T.MeshBasicMaterial(),
    gas:new T.MeshBasicMaterial({ vertexColors:true, side:T.DoubleSide, forceSinglePass:true,
      transparent:true, depthWrite:false, blending:T.AdditiveBlending }),
    flecks:new T.LineBasicMaterial({ vertexColors:true, transparent:true, depthWrite:false, blending:T.AdditiveBlending }),
  }
}

// Bake all rigid fittings of a moving assembly into one indexed mesh per
// finish. A hundred window reveals or truss members cost no extra draws.
function assembly(T, paint, parent, name) {
  const node = new T.Group()
  node.name = name
  parent.add(node)
  const batches = new Map(), shapes = new Map(), colors = new Map()
  const up = new T.Vector3(0,1,0), v = new T.Vector3(), q = new T.Quaternion()
  const angles = new T.Euler(), matrix = new T.Matrix4()
  const cube = new T.BoxGeometry()
  const skin = name === 'station' ? paint.yard : paint.hull
  let flasher

  function batch(c) {
    const material = c === pulse ? paint.ping : Array.isArray(c) ? paint.steady : skin
    if (!batches.has(material)) batches.set(material, { xyz:[], rgb:[], index:[], tubes:[] })
    if (!colors.has(c)) colors.set(c, Array.isArray(c) ? c : new T.Color(c).toArray())
    return batches.get(material)
  }
  function stamp(c, geo, x,y,z, sx,sy,sz) {
    const { xyz, rgb, index, tubes } = batch(c)
    const color = colors.get(c), base = xyz.length / 3
    if (geo !== cube && !Array.isArray(c)) tubes.push({base,geo,sx,sy})
    matrix.makeRotationFromQuaternion(q).scale(v.set(sx,sy,sz)).setPosition(x,y,z)
    const position = geo.attributes.position
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position,i).applyMatrix4(matrix)
      xyz.push(v.x,v.y,v.z)
      rgb.push(...color)
    }
    for (const i of geo.index.array) index.push(i + base)
  }
  function box(c, x,y,z, w,h,d, roll=0, yaw=0, pitch=0) {
    q.setFromEuler(angles.set(pitch,yaw,roll,'ZYX'))
    stamp(c, cube, x,y,z, w,h,d)
  }
  function beam(c, a,b, width, depth=width) {
    v.set(b[0]-a[0], b[1]-a[1], b[2]-a[2])
    const length = v.length()
    q.setFromUnitVectors(up,v.normalize())
    stamp(c,cube,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,width,length,depth)
  }
  function tube(c, a,b, radius, end=radius, facets=10) {
    v.set(b[0]-a[0], b[1]-a[1], b[2]-a[2])
    const h = v.length()
    q.setFromUnitVectors(up, v.normalize())
    const key = facets + '/' + end/radius
    if (!shapes.has(key)) shapes.set(key, new T.CylinderGeometry(end/radius,1,1,facets))
    stamp(c, shapes.get(key), (a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2, radius,h,radius)
  }
  function hose(c, a,p,d,end,r) {
    const path = new T.CubicBezierCurve3(...[a,p,d,end].map(v => new T.Vector3(...v)))
    const shell = new T.TubeGeometry(path,20,r,6)
    shapes.set(path,shell)
    q.identity()
    stamp(c,shell,0,0,0,1,1,1)
    tube(tin,path.getPointAt(1-3*r/path.getLength()).toArray(),end,1.1*r,1.4*r,8)
  }
  function quad(c, a,b,d,e) {
    const { xyz, rgb, index } = batch(c), i = xyz.length / 3
    xyz.push(...a,...b,...d,...e)
    for (let j = 0; j < 4; j++) rgb.push(...colors.get(c))
    index.push(i,i+1,i+2, i,i+2,i+3)
  }
  // Solid annular sectors, including the cut faces between adjacent segments.
  function band(c, x,y,z, inner,outer,depth, start=0, arc=tau, steps=Math.ceil(arc*8)) {
    function cut(t) {
      const p = (r,d) => [x+cos(t)*r, y+sin(t)*r, z+d]
      return [p(inner,depth/2),p(outer,depth/2),p(outer,-depth/2),p(inner,-depth/2)]
    }
    let a = cut(start)
    if (arc < tau) quad(c,...a.slice().reverse())
    for (let i = 1; i <= steps; i++) {
      const b = cut(start+arc*i/steps)
      for (let j = 0; j < 4; j++) {
        const k = (j+1)%4
        quad(c,a[j],a[k],b[k],b[j])
      }
      a = b
    }
    if (arc < tau) quad(c,...a)
  }
  function finish(copies=0) {
    for (const [material,{ xyz,rgb,index,tubes }] of batches) {
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute(xyz,3))
      geo.setAttribute('color', new T.Float32BufferAttribute(rgb,3))
      geo.setIndex(index)
      geo.computeVertexNormals()
      if (material === skin) {
        const n = geo.attributes.normal, uv = new Float32Array(n.count*2)
        for (let i = 0; i < n.count; i++) {
          const x = xyz[i*3], y = xyz[i*3+1], z = xyz[i*3+2]
          const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i))
          uv[i*2] = (nx > ny && nx > nz ? z : x) / 16
          uv[i*2+1] = (ny >= nx && ny > nz ? z : y) / 16
        }
        // Use arc length on tubes so projected panels don't shear across
        // vertices shared by the curved sides.
        for (const {base,geo,sx,sy} of tubes) {
          const tex = geo.attributes.uv
          if (geo.parameters.path) {
            const length = geo.parameters.path.getLength(), circumference = tau*geo.parameters.radius
            for (let i = 0; i < tex.count; i++) {
              uv[(i+base)*2] = tex.getX(i)*length/16
              uv[(i+base)*2+1] = tex.getY(i)*circumference/16
            }
            continue
          }
          const barrel = 2*(geo.parameters.radialSegments+1)
          for (let i = 0; i < tex.count; i++) {
            uv[(i+base)*2] = tex.getX(i) * (i < barrel ? tau : 2) * sx/16
            uv[(i+base)*2+1] = tex.getY(i) * (i < barrel ? sy : sx*2)/16
          }
        }
        geo.setAttribute('uv', new T.BufferAttribute(uv,2))
        edges(T,geo)
      }
      const mesh = copies ? new T.InstancedMesh(geo,material,copies) : new T.Mesh(geo,material)
      if (copies) mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      if (material === paint.ping) flasher = mesh
      node.add(mesh)
    }
    cube.dispose()
    for (const shape of shapes.values()) shape.dispose()
    batches.clear()
    shapes.clear()
    colors.clear()
  }
  return { node, box, beam, tube, hose, quad, band, finish, flash(material) {
    if (flasher) flasher.material = material
  } }
}

// Narrow, chamfered registration strokes. Painted markings use the same
// finish as their backing and have no independent draw or font dependency.
const glyph = {
  A:[[0,0,0,4,2,6,4,4,4,0],[0,2,4,2]], B:[[0,0,0,6,3,6,4,5,4,4,3,3,4,2,4,1,3,0,0,0],[0,3,3,3]],
  C:[[4,6,1,6,0,5,0,1,1,0,4,0]],
  D:[[0,0,0,6,3,6,4,5,4,1,3,0,0,0]], E:[[4,6,0,6,0,0,4,0],[0,3,3,3]],
  G:[[4,6,1,6,0,5,0,1,1,0,4,0,4,3,2,3]], I:[[1,6,3,6],[2,6,2,0],[1,0,3,0]],
  L:[[0,6,0,0,4,0]], M:[[0,0,0,6,2,3,4,6,4,0]], N:[[0,0,0,6,4,0,4,6]],
  O:[[0,1,0,5,1,6,3,6,4,5,4,1,3,0,1,0,0,1]], P:[[0,0,0,6,3,6,4,5,4,4,3,3,0,3]],
  R:[[0,0,0,6,3,6,4,5,4,4,3,3,0,3],[2,3,4,0]],
  S:[[4,6,1,6,0,5,0,4,1,3,3,3,4,2,4,1,3,0,0,0]],
  T:[[0,6,4,6],[2,6,2,0]], V:[[0,6,0,4,2,0,4,4,4,6]],
  0:[[0,1,0,5,1,6,3,6,4,5,4,1,3,0,1,0,0,1],[0,1,4,5]],
  1:[[.5,4.5,2,6,2,0],[.5,0,3.5,0]], 7:[[0,6,4,6,1,0]], '-':[[1,3,3,3]],
}
function stencil(b, c, text, x,y,z, height) {
  const unit = height/6
  for (let j = 0; j < text.length; j++) {
    const left = x + (6*j - 3*text.length + 1)*unit
    for (const path of glyph[text[j]]) for (let i = 2; i < path.length; i += 2) {
      const a = left + path[i-2]*unit, d = y + (path[i-1]-3)*unit
      const u = left + path[i]*unit, v = y + (path[i+1]-3)*unit
      const width = .34*unit/Math.hypot(u-a,v-d), dx = (u-a)*width, dy = (v-d)*width
      b.quad(c,[a+dy-dx,d-dx-dy,z],[u+dy+dx,v-dx+dy,z],
        [u-dy+dx,v+dx+dy,z],[a-dy-dx,d+dx-dy,z])
    }
  }
}

function dish(b, x,y,z, r) {
  // Parabolic face, titanium backing, feed horn and three tripod legs.
  const p = (a,t) => [x+r*t*cos(a), y+r*t*sin(a), z+r*t*t*.32]
  for (let i = 0; i < 24; i++) {
    const a = tau*i/24, d = tau*(i+1)/24
    for (let j = 0; j < 4; j++) {
      const l = .12+.22*j, h = l+.22
      const v = [p(a,l), p(a,h), p(d,h), p(d,l)]
      b.quad(i%6 ? (j%2 ? 0x949da1 : tin) : 0x697782, ...v)
      b.quad(slate, ...v.reverse())
      if (i%2 === 0) {
        const edge = (t,f) => [x+r*t*cos(f), y+r*t*sin(f), z+r*(t*t*.32+.006)]
        b.quad(steel,edge(l,a),edge(h,a),edge(h,a+.012),edge(l,a+.012))
      }
    }
    if (i%8 === 0) b.tube(steel, p(a,.94), [x,y,z+r*.8], r*.022)
  }
  b.band(steel,x,y,z+r*.32,r*.97,r*1.02,r*.048)
  for (const t of [.4,.75]) b.band(slate,x,y,z+r*t*t*.32,r*(t-.009),r*(t+.009),r*.022,0,tau,24)
  b.tube(brass,[x,y,z-r*.13],[x,y,z+r*.12],r*.16)
  b.tube(orange,[x,y,z+r*.74],[x,y,z+r*.9],r*.115,r*.06)
  b.tube(steel,[x,y,z+r*.88],[x,y,z+r*.94],r*.076,r*.058,8)
}

// Photovoltaics: separate dark cover glass, cell strings and bus bars.
function array(b, x,y,z, w,h, columns) {
  b.box(steel,x,y,z,w,h,.74)
  b.box(cell,x,y,z+.4,w-.5,h-.5,.12)
  for (let j = 0; j <= columns; j++)
    b.box(j%3 ? slate : tin, x-w/2+j*w/columns,y,z+.52,.15,h,.1)
  for (let j = -2; j <= 2; j++)
    b.box(j ? brass : tin,x,y+j*h*.22,z+.54,w,j ? .065 : .22,.12)
  for (const side of sides) b.box(tin,x,y+side*h*.5,z,w,.18,1.2)
}

function jumpBeacon(b, place) {
  const { box, band, tube } = b
  // A clear bore framed by three widely separated range-finding heads. The
  // coil is bolted to an open truss, and some covers were never put back.
  const trim = ports[place]?.trim ?? teal
  const hoop = (r,t,z) => [r*cos(t),r*sin(t),z]
  band(steel,0,0,-2,71,77,7)
  band(carbon,0,0,1,69,71.4,5,0,tau,72)
  band(aqua,0,0,3.7,69.1,69.5,.5,0,tau,72)
  band(slate,0,0,-15,73.4,75.6,2.2,0,tau,48)
  band(brass,0,0,-7,79.1,80,1,0,tau,60)
  band(carbon,0,0,-9.3,79,80.4,1.3,0,tau,60)
  for (let i = 0; i < 36; i++) {
    const t = i*tau/36, x = cos(t), y = sin(t)
    const at = (r,z) => [r*x,r*y,z]
    const bare = i%12 === 5 || i%12 === 6 || i === 21
    if (bare) {
      // Three windings, their former and the clips that held the cover.
      band(brass,0,0,2.6,72.4,73.6,2,t-.085,.17,3)
      band(tin,0,0,2.6,74.2,75.3,2,t-.085,.17,3)
      band(brass,0,0,2.6,75.9,77,2,t-.085,.17,3)
      for (const d of [-.05,.05]) box(slate,...hoop(74.7,t+d,3),6.4,.9,2.6,t+d)
    } else {
      band(i%9 === 1 ? trim : i%5 ? chalk : tin,0,0,2.6,72,78.4,5.6,t-.081,.162,3)
      box(slate,...at(75.2,5.7),3.4,6.6,.7,t)
      box(i%4 ? carbon : gold,...at(75.2,6.2),1.5,4.6,.5,t)
      for (const d of [-.066,.066]) for (const r of [73,77.4]) box(steel,...hoop(r,t+d,5.6),.7,.7,.5,t+d)
    }
    if (i%3 === 0) box(i%2 ? frost : warm,...at(70.3,3.9),.7,2.4,.5,t)
    box(steel,...at(79.4,-8),2.6,1.6,5,t)
    tube(slate,at(74.6,-15),hoop(74.6,t+tau/72,-5),.55,.55,6)
    tube(slate,hoop(74.6,t+tau/72,-5),hoop(74.6,t+tau/36,-15),.55,.55,6)
  }
  for (let i = 0; i < 3; i++) {
    const t = (8*i+2)*tau/24, x = cos(t), y = sin(t)
    const at = (r,z,d=0) => [r*x-d*y,r*y+d*x,z]
    // Reactor casing, with the optical head carried forward of its shock mount.
    box(carbon,...at(80,-3),19,20,17,t)
    box(steel,...at(81,-3),14,23,13,t)
    box(slate,...at(86.6,-2),8,17,15,t)
    box(orange,...at(86,-2),3,17.6,15.6,t)
    box(chalk,...at(79,7.6),15,13,4,t)
    box(slate,...at(79,10),12,10,1.6,t)
    for (const d of [-5.4,5.4]) for (const r of [73,85]) box(tin,...at(r,10,d),1.2,1.2,.8,t)
    tube(steel,at(78,10),at(78,14),5.2,4.6,16)
    tube(tin,at(78,14),at(78,15),4.9,4.9,16)
    tube(carbon,at(78,15),at(78,21),3.8,3.3,16)
    band(slate,78*x,78*y,22,1.7,3.8,3.4,0,tau,16)
    tube(pulse,at(78,20),at(78,22),1.5,1.5,12)
    for (const s of sides) {
      // Radiator stack, coolant loop and tie rods into the rear truss.
      for (let j = 0; j < 7; j++) box(j%3 ? slate : tin,...at(82.5,-9+2.1*j,s*13.6),10,5.4,.5,t)
      box(steel,...at(82.5,-3,s*12),2.2,3,14,t)
      tube(brass,at(76,5,s*8),at(76,5,s*12),.7,.7,8)
      tube(brass,at(76,5,s*12),at(76,-7,s*17),.7,.7,8)
      tube(tin,at(87,-8,s*7),at(75,-15,s*20),.8,.8,8)
      tube(slate,at(82,8.6,s*4),at(78,15,s*4),.45,.45,6)
      box(carbon,...at(89.6,6,s*6),1.8,3.8,2,t)
      box(sodium,...at(89.6,7.2,s*6),.9,2.4,.6,t)
    }
    tube(tin,at(86,8),at(86,27),.34,.16,6)
    for (const z of [18,22,25]) box(tin,...at(86,z),.3,5-(z-18)*.4,.3,t)
  }
  // Split the angle between the inbound fix and the launch point, so the
  // aperture reads clearly both on arrival and after leaving the port.
  const yaw = {orbit:.7,jovian:.56,rocky:.49,moon:-.52,earth:-.53,belt:.42,deep:-.43,atmosphere:-.55}
  b.node.rotation.set(.14,yaw[place] ?? -.21,0)
}

function relay(b) {
  const { box, tube, band } = b
  tube(steel,[0,-41,0],[0,32,0],4)
  tube(tin,[0,-21,0],[0,16,0],8.5,10,8)
  for (const y of [-19,-14,-2,4,10]) tube(steel,[0,y-1,0],[0,y,0],10.1)
  for (const s of sides) {
    tube(slate,[s*8,-7,0],[s*61,-7,0],1.12)
    tube(tin,[s*6,-18,0],[s*26,-7,0],.5)
    array(b,s*37,-7,1,44,18,12)
    box(brass,s*13,-7,0,3,8,6)
    box(pulse,s*61,-7,0,2.2,2.3,2.4)
    tube(orange,[s*6,-18,3],[s*6,-34,3],2.1)
    tube(slate,[s*6,-34,3],[s*6,-50,3],.52)
    for (const y of [-32,-24]) tube(steel,[s*6,y,3],[s*6,y+1.2,3],2.37)
    tube(brass,[s*6,-30,5],[s*6,-12,8.1],.49)
    tube(steel,[s*7,9,-2],[s*17,27,11],.97,.51)
    tube(slate,[s*10,12,-2],[s*18,29,-5],.42)
    box(tin,s*18,29,-5,1.2,4.2,1.2)
  }
  fairing(b,steel,0,-10,10.1,14,19,5.2,3,.58)
  for (let i = 0; i < 8; i++) box(i === 4 ? frost : slate,0,-17+i*2,10.4,10,.82,1.1)
  tube(brass,[0,20,0],[0,20,8],6.5)
  dish(b,0,22,7,23)
  for (let i = 0; i < 6; i++) band(teal,0,22,14.5,21.7,23.9,1.2,i*tau/6-.19,.38,5)
  tube(tin,[0,-40,0],[0,-59,0],1.5,.42)
  box(red,0,-59,0,1.6,2,1.6)
  b.node.rotation.set(-.25,.16,.18)
}

function buoy(b) {
  const { box, tube } = b
  tube(steel,[0,-22,0],[0,23,0],.66)
  tube(chalk,[0,-8,0],[0,9,0],4,5.6,8)
  for (let i = 0; i < 4; i++) {
    const t = i*tau/4 + .4, x = cos(t), z = sin(t)
    box(orange,x*6,0,z*6,3,13,3,0,-t)
    tube(tin,[x*5,6,z*5],[x*13,14,z*13],.36)
    box(aqua,x*13,14,z*13,1,1.25,1)
  }
  for (const y of [-6,-4,5]) tube(navy,[0,y,0],[0,y+1,0],5.7)
  tube(tin,[0,-14,0],[0,-10,0],8,3.3,12)
  tube(pulse,[0,18,0],[0,21,0],1.95)
  box(carbon,0,0,5.5,7,5,2)
  box(gold,0,0,6.6,5,2.6,.3)
  b.node.rotation.z = -.25
}

function landingFix(b, place) {
  const { box, tube } = b
  const moon = place === 'moon', rocky = place === 'rocky'
  const trim = moon ? 0x446a91 : rocky ? orange : teal
  // The descending chevrons are structural, with two recessed sets of
  // lights. The code on the crossbar identifies the ground party.
  box(steel,0,10,0,91,16,12)
  box(trim,0,12,6,68,14,4)
  box(navy,0,12,8,58,12,2)
  stencil(b,cabin,moon ? 'NACRE' : rocky ? 'VESPER' : 'AERO',0,12,9.4,5.8)
  tube(tin,[0,16,0],[0,39,0],4.5,2.5)
  if (moon) dish(b,0,36,2,16)
  else {
    tube(steel,[0,29,0],[0,39,0],10,6)
    tube(aqua,[0,38,0],[0,40,0],7)
    tube(tin,[0,40,0],[0,55,0],1.6,.55)
    box(red,0,55,0,2,3,2)
  }
  for (const side of sides) {
    tube(chalk,[side*42,-15,0],[side*42,24,0],4.6,6)
    tube(trim,[side*42,16,0],[side*42,24,0],6.45)
    tube(pulse,[side*42,24,0],[side*42,28,0],4)
    if (moon) array(b,side*27,30,0,15,21,4)
    else if (rocky) {
      tube(slate,[side*34,14,0],[side*34,46,0],1)
      box(aqua,side*34,46,0,1.8,3,2)
    } else box(tin,side*49,6,-4,11,36,3,-side*.31)
    for (const h of [0,-18]) {
      tube(steel,[side*42,h+4,0],[0,h-31,0],4)
      tube(tin,[side*42,h+4,2.5],[0,h-31,2.5],2.8)
      tube(h ? glow : aqua,[side*37,h,5],[side*2,h-29,5],1.85)
    }
    tube(slate,[side*16,-17,-1],[side*16,-35,-1],2)
  }
  b.node.rotation.set(-.13,moon ? .23 : -.19,0)
}

function collectionPass(T, paint, b, seed) {
  // Two samplers bracket a fast vein of gas. The forks and their running
  // lights leave a clear flight path along the centre of the stream.
  for (const side of sides) {
    const mid = side > 0 ? 0 : Math.PI
    b.band(steel,0,0,0,132,147,16,mid-.69,1.38,20)
    b.band(chalk,0,0,8,135,144,7,mid-.66,1.32,20)
    b.band(mint,0,0,11,132,135,3,mid-.68,1.36,20)
    b.tube(slate,[side*154,-68,0],[side*154,68,0],6)
    b.box(teal,side*150,0,0,28,52,28)
    b.box(navy,side*150,0,15,19,39,4)
    for (let i = -2; i <= 2; i++) b.box(i ? aqua : pulse,side*150,i*7,18,14,3.8,3)
    for (const k of sides) {
      b.tube(brass,[side*154,k*50,0],[side*128,k*50,0],4)
      b.tube(chalk,[side*154,k*49,0],[side*154,k*70,0],10,7)
      b.tube(pulse,[side*154,k*70,0],[side*154,k*73,0],5.5)
      b.box(orange,side*110,88*k,0,15,18,22,side*k*.67)
    }
  }

  // Soft, folded sheets in the same 3D volume as the fast-moving grains.
  // Alpha falls off to zero on all four edges, including the wrap seam.
  const veil = new T.BufferGeometry(), xyz = [], rgba = [], index = []
  for (let layer = 0; layer < 4; layer++) {
    for (let i = 0; i <= 40; i++) {
      const v = i/40, z = (v-.5)*280, a = z*.024 + layer*1.55
      for (let j = -2; j <= 2; j++) {
        const k = xyz.length/3
        xyz.push(.36*z+32*cos(a)+j*6*sin(a), 23*sin(a)+j*12, z)
        rgba.push(.23,1.67,1.8, .16*sin(v*Math.PI)*(1-Math.abs(j)/2))
        if (i && j > -2) index.push(k-6,k-5,k, k,k-1,k-6)
      }
    }
  }
  veil.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  veil.setAttribute('color',new T.Float32BufferAttribute(rgba,4))
  veil.setIndex(index)
  const gas = new T.Mesh(veil,paint.gas)
  gas.name = 'Pelagos filaments'
  b.node.add(gas)

  const rng = seedRandom(seed ^ 0x5c00), count = 340
  const grains = Float32Array.from({length:count*3},rng)
  const geo = new T.BufferGeometry()
  const pos = new T.BufferAttribute(new Float32Array(count*6),3).setUsage(T.DynamicDrawUsage)
  const rgb = new T.BufferAttribute(new Float32Array(count*6),3).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position',pos)
  geo.setAttribute('color',rgb)
  geo.boundingSphere = new T.Sphere(new T.Vector3(),190)
  const flow = new T.LineSegments(geo,paint.flecks)
  flow.name = 'Pelagos current'
  b.node.add(flow)
  return (time,s) => {
    if (s.scoop?.complete) b.flash(paint.reply)
    gas.rotation.z = .12*sin(time*.57)
    for (let i = 0; i < count; i++) {
      const r = 12+grains[i*3]*36
      const v = (grains[i*3+1]+time*(.13+.097*grains[i*3]))%1
      const z = 139-v*278, a = grains[i*3+2]*tau+z*.018
      const intensity = Math.min(1,v*10,(1-v)*10) * (s.scoop?.active ? 2.5 : 1.4)
      for (let j = 0; j < 2; j++) {
        const h = z+j*6, angle = a+j*.108
        pos.setXYZ(2*i+j,.36*h+r*cos(angle),r*sin(angle),h)
        const light = intensity * (j ? .07 : 1)
        rgb.setXYZ(2*i+j,light*.51,light,light*1.08)
      }
    }
    pos.needsUpdate = rgb.needsUpdate = true
  }
}

// Local callsign Four. One sail failed to open after the flare. A bonded
// steel cage carries the plate magazine behind the optical head. The long
// boom is sized for a magnetic survey, out beyond the drive and bus currents.
function lostFour(b){
  const {box,band,tube}=b
  tube(slate,[0,0,-2],[0,0,1.8],2.32,2.32,8)
  tube(orange,[0,0,1.8],[0,0,2.48],2.32,1.85,8)
  for(const z of [-2,-1.4,1.54,1.81])band(tin,0,0,z,2.24,2.4,.13,0,tau,8)
  for(let i=0;i<8;i++){
    const a=i*tau/8
    tube(tin,[cos(a)*2.32,sin(a)*2.32,-2],[cos(a)*2.32,sin(a)*2.32,1.81],.062)
    box(i===2?pulse:gold,cos(a)*1.77,sin(a)*1.77,2.37,.18,.23,.26,a)
  }
  dish(b,-.82,.46,3.05,2.03)
  tube(steel,[1.32,-.65,1.97],[1.32,-.65,3.6],.56,.69,12)
  tube(glass,[1.32,-.65,3.59],[1.32,-.65,3.66],.56)
  band(brass,1.32,-.65,3.68,.48,.68,.07)
  tube(slate,[-.85,-1.1,-1.84],[-2,-5.4,-2.66],.16,.088)
  tube(tin,[-2,-5.4,-2.66],[-3.5,-10.8,-3.52],.088,.04)
  tube(gold,[-3.5,-10.8,-3.52],[-3.59,-11.13,-3.57],.22,.18)
  for(const side of sides){
    tube(tin,[side*1.85,0,0],[side*4.2,0,0],.188)
    tube(brass,[side*2.57,-.32,0],[side*2.57,.32,0],.26)
    tube(slate,[side*4.02,0,0],[side*4.02,side*1.74,0],.11)
    for(let j=0;j<(side>0?1:3);j++){
      const x=side*(5.43+j*2.94)
      box(cell,x,0,0,2.77,3.54,.14)
      for(let k=0;k<7;k++)box(k%3?slate:tin,x+1.38-k*.46,0,.085,.033,3.54,.032)
      for(let k=0;k<9;k++)box(k===0||k===8?tin:brass,x,1.7-k*.425,.105,2.75,.03,.023)
    }
  }
  for(let j=0;j<3;j++)box(j===0?tin:cell,7.05,0,-1.44,2.9,3.53,.093,0,1.46+j*.106)
  box(pulse,-12.86,0,0,.23,.33,.3)
  b.node.rotation.set(-.04,.25,-.17)
}

function recorder(b) {
  const { box, tube } = b
  box(orange,0,0,0,17,10,10)
  box(chalk,0,0,5.2,16.5,5,.6)
  box(steel,0,0,5.65,7.8,3,.4)
  box(aqua,0,0,5.9,5,.6,.2)
  for (const s of sides) {
    box(carbon,s*8,0,0,2,12,12)
    box(tin,s*8,0,0,.75,12.3,12.3)
    box(brass,s*5,0,0,.8,10.8,11.5)
    for (const k of sides) tube(tin,[-9,s*6,k*6],[9,s*6,k*6],.4)
    tube(slate,[s*3,5,0],[s*6,11,0],.22)
    box(pulse,s*6,11,0,.9,1,.9)
  }
  b.node.rotation.set(.32,-.48,-.22)
}

function lifeboat(b) {
  const { box, tube, band } = b
  tube(carbon,[0,-6,0],[0,-4,0],7.4,7.9,16)
  tube(orange,[0,-4,0],[0,3,0],7.7,6.15,16)
  tube(chalk,[0,3,0],[0,6.5,0],6.1,3.75,16)
  tube(steel,[0,6.5,0],[0,7.5,0],3.55,3.2,16)
  tube(tin,[0,7.5,0],[0,8,0],2.8)
  tube(steel,[0,2.52,0],[0,2.9,0],6.35,6.26,16)
  tube(tin,[0,-4.44,0],[0,-4.17,0],7.98,7.98,16)
  for (const s of sides) {
    tube(steel,[s*7,-6,0],[s*5,4.8,0],.78)
    tube(chalk,[s*7.55,-4,0],[s*6.1,3.6,0],.75)
    tube(slate,[s*4,5,0],[s*7,7.5,0],.18)
    box(pulse,s*7,7.5,0,.9,.96,.9)
    box(steel,s*4.32,.4,5.38,1.1,3.2,1.2,0,s*.61)
    tube(tin,[s*4.35,-.8,6.17],[s*4.35,1.6,6.17],.18)
    for (let i = 0; i < 3; i++) box(tin,s*5,-3+i*.6,5.1,1.3,.25,1.4)
  }
  box(glass,0,3.9,5.26,7,2.1,1.18,0,0,-.51)
  box(aqua,0,3.94,5.97,5,.5,.28,0,0,-.51)
  band(steel,0,-.84,6.8,2.8,3.41,1.4)
  tube(chalk,[0,-.84,6.64],[0,-.84,7.68],2.86,2.86,24)
  box(orange,0,-.84,7.72,4.3,1.24,.14)
  box(orange,0,-.84,7.72,1.24,4.3,.15)
  for (let i = 0; i < 12; i++) {
    const t = i*tau/12
    box(i%3 ? tin : brass,cos(t)*3.08,-.84+sin(t)*3.08,7.55,.34,.56,.24,t)
    tube(i%3 ? steel : warm,[cos(t)*7.6,-5.5,sin(t)*7.6],[cos(t)*7.6,-4.6,sin(t)*7.6],.25)
  }
  b.node.rotation.set(.05,-.58,.16)
}

function tornHull(b) {
  const { box, tube, beam, quad, hose } = b
  const rng = seedRandom(0xd5512)
  const scar = [0x54483e,slate,0x836f5f,steel,0x6c6862]
  for (const s of sides) {
    // The two pressure skins have buckled apart. Loft each ripped sheet
    // from its intact weld through a crease to two independent torn edges.
    const x = s > 0 ? 14 : -56
    const point = (t,d,r) => [x-s*d,cos(t)*r,sin(t)*r]
    const panel = (c,a,d,e,f) => {
      quad(c,a,d,e,f)
      quad(carbon,a,f,e,d)
    }
    for (let i = 0; i < 24; i++) {
      const t = tau*i/24, next = t + tau/24 - .014
      const bend = 19.4+rng()*3, length = 10+rng()*6
      const split = 17+rng()*7, warp = (rng()-.5)*.17
      const a = point(t,0,21.6), d = point(next,0,21.6)
      const e = point(t,7,bend), f = point(next,7,bend)
      const left = point(t+warp,length+rng()*8,split+rng()*4)
      const right = point(next+warp,length,split)
      const c = scar[i%scar.length]
      if (s < 0) {
        panel(c,a,d,f,e)
        panel(i%4 ? c : brass,e,f,right,left)
      } else {
        panel(c,d,a,e,f)
        panel(i%4 ? c : brass,f,e,left,right)
      }
      // A raw edge catches the sun beyond the soot-black undersurface.
      beam(i%3 ? slate : tin,left,right,.35,.39)
      if (i%3 === 0) {
        const tip = point(t+warp,length+8,split+4)
        beam(steel,a,e,1.6,1.9)
        beam(tin,e,tip,1.04,1.36)
        beam(carbon,point(t+.05,6,bend),tip,.71,.76)
      }
      if (i%7 < 5) beam(slate,point(t,2,22.2),point(next,2,22.2),1.5,1.1)
    }

    // Broken diagonal braces show daylight through the former sorting bay.
    beam(steel,[-56,-12,s*10],[18,-12,s*10],3.6,4.2)
    tube(brass,[-54,-9,s*11],[16,-9,s*11],.72)
    beam(steel,[-53,11,s*10],[-28,14,s*10],3.5,3.1)
    beam(tin,[-28,14,s*10],[-22,21,s*17],1.4,1.9)
    beam(steel,[14,12,s*10],[-7,13,s*10],2.8,3.3)
    tube(tin,[-7,13,s*10],[-13,9,s*12],1,.38)
    for (const d of [-52,-40,-6,6]) {
      beam(slate,[d,-12,s*10],[d+6,12,s*10],1.34,1.1)
      beam(tin,[d+6,12,s*10],[d+12,-12,s*10],1.14,1.1)
    }
  }
  box(carbon,-17,-15,0,72,5,19)
  for (let j = 0; j < 9; j++) {
    const x = -49+j*8
    box(j%3 ? slate : steel,x,-14,10,7.4,7,3)
    box(carbon,x,-14,11.6,5.6,3.7,.56)
    box(j === 6 ? [1,.53,.32] : brass,x,-15,12,3.7,.51,.37)
  }
  // A single recessed bank of failing breaker lamps illuminates the split.
  fairing(b,carbon,-5.75,1,14.2,10,13,7,2,.36)
  for (let i = 0; i < 4; i++) {
    box(slate,-5.75,-3.5+i*3,14.5,8,1.88,1)
    box(i === 2 ? carbon : [1,.57,.26],-6.75,-3.5+i*3,15.1,4.6,.83,.32)
  }
  // Two lines still cross the gap, the rest end at torn couplings.
  hose(brass,[-47,14,12],[-32,8,32],[-15,27,17],[6,10,11],.57)
  hose(steel,[-48,14,11],[-34,1,30],[-11,21,22],[5,10,11],.77)
  hose(tin,[-47,-9,15],[-28,9,30],[-37,-34,26],[-17,-28,8],.47)
  hose(steel,[-44,-10,15],[-25,5,34],[-40,-40,28],[-14,-30,8],.78)
  hose(0x884327,[8,-12,16],[-13,-1,35],[3,-49,20],[-21,-38,8],.62)
  hose(slate,[10,8,-11],[-15,4,-6],[-12,47,-12],[-29,33,-3],.55)
}

function transferHatch(b) {
  const { box, tube, band } = b
  const redLead = 0x9f442d, bone = 0xe3d6b4
  const at = (t,r,z) => [37+cos(t)*r,-14+sin(t)*r,z]
  // The mail lift sits in the old lifeboat cradle. Recess the two halves
  // of the shutter behind a split coaming and an interrupted strip of light.
  fairing(b,steel,37,-14,20.6,35,26,18,6,1.3)
  fairing(b,slate,37,-14,21.7,27,25,4,7,.6)
  tube(carbon,[37,-14,20],[37,-14,22.3],11.65,11.3,32)
  tube(steel,[37,-14,22],[37,-14,22.7],6.8,6.6,24)
  band(carbon,37,-14,23.15,6.3,8.3,2.7,0,tau,36)
  band(tin,37,-14,24.43,6.4,7,.61,0,tau,36)
  band(steel,37,-14,23.4,8.15,11.3,2.6,0,tau,36)
  for (let i = 0; i < 12; i++) {
    const t = i*tau/12
    band(i%3 ? redLead : tin,37,-14,24.97,9.6,11.1,1.13,t-.235,.47,4)
    band(i%3 ? pulse : steel,37,-14,24.88,8.18,9.28,.66,t-.217,.434,4)
    box(carbon,...at(t,10.3,25.59),.68,.76,.34,t)
    if (i%3 === 0) {
      box(steel,...at(t,8.8,25),3.42,2.48,1.77,t)
      box(brass,...at(t,8.8,25.94),1.6,1.51,.39,t)
    }
  }
  box(carbon,37,-14,22.76,.35,12.8,.31)
  for (const s of sides) {
    fairing(b,slate,37+s*2.91,-14,23,4.8,8.6,.53,1.74,.15)
    box(tin,37+s*1.6,-14,23.16,.32,3.9,.35)
    box(redLead,37+s*3,-11.9,23.1,2.81,.76,.22)
    const x = 37+s*14.2
    tube(steel,[x,-21,21],[x,-7,21],1.45)
    tube(brass,[x,-18,21],[x,-10,21],1.56)
    tube(tin,[x,-18,22.68],[x,-6.7,22.68],.32)
    for (const y of [-22,-6]) {
      fairing(b,carbon,x,y,23.15,5.2,3.8,4,1,.28)
      box(slate,x,y,23.41,3.66,2.64,.6)
      box(pulse,x,y,23.76,2.6,.64,.29)
    }
  }

  // Winged postmark above the hatch. The envelope flap and three
  // cancellation lines still read when the number is only a few pixels high.
  fairing(b,steel,37,7.25,21.9,37,15.4,8,4.2,.74)
  fairing(b,navy,37,7.25,22.38,32,12.7,2,3.8,.48)
  for (const s of sides) {
    fairing(b,carbon,37+s*16.6,7.25,22.74,2.5,10.3,2,1,.21)
    for (let j = 0; j < 3; j++) {
      box(j === 0 ? redLead : tin,37+s*(10.4-j*.64),9.6-j*2.1,22.53,10-j*1.4,1.09,.37)
    }
    b.beam(bone,[37+s*4,5.3,22.53],[37,3.5,22.53],.49,.36)
  }
  band(redLead,37,7.25,22.78,5.22,6.3,.75,0,tau,32)
  stencil(b,bone,'17',37,8.44,22.62,4.22)
}

function exhaustBell(b,y) {
  // Hollow throat with overlapping, heat-stained cooling petals.
  const at = (x,r,t) => [x,y+r*cos(t),r*sin(t)]
  for (let i = 0; i < 16; i++) {
    const t = i*tau/16, u = t+tau/16
    const lip = at(-133,12,t), next = at(-133,12,u)
    const inner = at(-133,10.6,t), inside = at(-133,10.6,u)
    b.quad(steel,lip,next,at(-112,7,u),at(-112,7,t))
    b.quad(tin,lip,inner,inside,next)
    b.quad(carbon,inner,at(-112,5.7,t),at(-112,5.7,u),inside)
    b.quad(i%3 ? slate : 0x605854,at(-130,11.79,t),at(-130,11.79,u-.024),
      at(-116,8.78,u-.024),at(-116,8.78,t))
    if (i%2 === 0) b.beam(tin,at(-126,11,t),at(-114,8,t),.57,.57)
  }
  b.tube(carbon,[-113,y,0],[-112,y,0],6.1,6.1,16)
}

function researchShip(b, debris) {
  const { box, tube } = b
  // The port elevation faces the approach from the relay. Two pressure
  // hulls still hang together by the lower keel. The broken side is open.
  const barrel = (c,l,r,a,d=a) => tube(c,[l,0,0],[r,0,0],a,d,12)
  barrel(steel,-116,-48,16,19)
  barrel(slate,-106,-84,21)
  barrel(tin,-79,-54,19.6)
  barrel(orange,-64,-60,20)
  barrel(carbon,-55,-49,21,17)
  barrel(steel,11,68,17,21)
  barrel(tin,17,55,20.5)
  barrel(teal,24,31,21)
  barrel(brass,54,62,21.5)
  barrel(0x989e9d,64,107,23,20)
  barrel(tin,107,125,20,14)
  barrel(steel,125,134,14,7)
  barrel(gold,132,136,9,6)
  for (const x of [-104,-99,-86,-77,-69,-58,14,20,46,52,63,105,115])
    barrel(x === 63 ? navy : slate,x-1,x+1,x > 110 ? 18.9 : x === 63 ? 23.3 : 21.6)
  for (const s of sides) {
    // Armoured bells, feed plumbing, and two outboard silos per engine.
    exhaustBell(b,13*s)
    tube(tin,[-116,13*s,0],[-88,13*s,0],8.8,9.5,12)
    tube(brass,[-109,s*14,14],[-64,s*14,14],5,5,12)
    tube(slate,[-111,s*14,14],[-108,s*14,14],2.8,5.3)
    for (const x of [-103,-94,-74,-66])
      tube(steel,[x,s*14,14],[x+1.7,s*14,14],5.35)
    tube(tin,[-111,s*11,19],[-75,s*11,19],.63)
    tube(tin,[-75,s*11,19],[-60,s*5,20],.63)
    box(steel,-92,s*24,-1,23,12,11)
    box(teal,-92,s*28,1,18,5,11)
    tube(tin,[-100,s*26,-3],[-95,s*46,-3],1.5)
    tube(tin,[-84,s*26,-3],[-89,s*46,-3],1.5)
    box(slate,-92,s*48,-3,6,35,4)
    array(b,-92,s*44,0,35,16,9)
    if (s === -1) array(b,-92,-62,0,35,16,9)
    else {
      // One radiator has been torn off its hinges.
      box(cell,-102,61,4,14,15,1,.31,.2,.38)
      tube(tin,[-93,52,0],[-85,61,-4],.55)
      tube(tin,[-96,60,0],[-98,67,4],.72)
    }
    fairing(b,steel,-88,s*4,21.2,48,7.6,4,2,.37)
    for (let j = 0; j < 6; j++) {
      const x = -108+j*8
      fairing(b,carbon,x,s*4,21.5,6.8,5.8,1,1.2,.32)
      if (j === 4 && s === 1) {
        box(slate,x+2,4,23,5,4.8,.41,.36,-.93)
        tube(brass,[x-2,6,21.7],[x+.7,2,21.7],.43)
      } else {
        for (const dy of [-1.3,0,1.3])
          box(j%3 ? slate : 0x806348,x,s*4+dy,21.8,5.4,.54,1,0,0,.36)
      }
    }
  }

  tornHull(b)
  transferHatch(b)

  // The wheelhouse and registry plate face the approach from the relay.
  fairing(b,steel,82,17,14.5,41,15,29,4,.8)
  fairing(b,tin,86,24,15.5,38,7,31,2.5,.62)
  fairing(b,glass,86,21,16.5,33,4,3,1.7,.3)
  for (let j = 0; j < 8; j++) {
    box(j === 2 || j === 6 ? [.35,.49,.46] : navy,72+j*4,21,16.6,3,1.9,.5)
    box(steel,73.84+j*4,21,16.76,.41,3.7,.55,-.18)
  }
  box(teal,86,26,16,24,1.4,1)
  fairing(b,steel,84,3,23.2,39,11,5.3,3,.64)
  fairing(b,navy,84,3,23.65,36,9,1.6,2,.25)
  stencil(b,0xe7ddca,'SABLE',84,3,23.78,5.93)
  fairing(b,teal,84,-4.1,22.86,32,4.1,5,1,.32)
  stencil(b,chalk,'DSS',73,-4.1,23,2.26)
  for (let j = 0; j < 8; j++) box(steel,81+j*2.3,-4.1,22.94,.76,2.6,.28,-.28)
  for (const s of sides) {
    box(brass,84+s*16.2,3,23.74,.62,4.5,.29)
    tube(slate,[64,s*9,20],[108,s*9,18],.92)
    for (let j = 0; j < 5; j++) box(tin,69+j*8,s*9,19.5,1.4,3.5,2.2)
  }
  for (const s of sides) {
    box(0x934429,84+s*15,-12,16,4,8,6,0,0,.42)
    tube(slate,[70,s*16,-8],[114,s*17,-8],2.8)
    tube(tin,[114,s*17,-8],[136,s*17,-8],.5)
  }
  box(slate,37,21,0,10,13,11)
  tube(steel,[37,23,0],[37,55,0],2.2,1)
  tube(tin,[23,15,0],[37,44,0],.75)
  tube(tin,[53,13,0],[37,44,0],.75)
  dish(b,37,42,1,11)
  box([.58,.13,.08],37,55.56,0,1.24,1.25,1.24)

  // The missing radiator and a bent mail cage turn slowly around the
  // breach. They give the smaller, independently tumbling pieces scale.
  debris.node.position.set(-16,2,2)
  const panel = (u,v) => [-8+.84*u+.28*v,45-.44*u+.84*v,14-.29*u-.43*v]
  const extent = [-6,-5.3,-5.7,-3.4,.12,-2.4,-1.5]
  for (let i = 0; i < extent.length-1; i++) {
    const a = -9+i*3, d = a+3
    const edge = panel(a,extent[i]), next = panel(d,extent[i+1])
    debris.quad(cell,edge,next,panel(d,5),panel(a,5))
    debris.quad(steel,edge,panel(a,5),panel(d,5),next)
    debris.beam(i%2 ? brass : slate,edge,panel(a,5),.21)
  }
  debris.beam(tin,panel(-10,5),panel(11,5),.66)
  debris.beam(steel,panel(-9,-7),panel(-9,6),.68)
  debris.beam(tin,panel(-9,-4),[-23,54,16],.58)
  debris.box(slate,-11,-49,25,10,1,7,.19)
  for (const s of sides) {
    debris.beam(tin,[-11+4*s,-49,27],[-12+5*s,-44,27],.61)
    debris.beam(steel,[-12+5*s,-44,27],[-11+4*s,-46,21],.71)
  }
  debris.beam(orange,[-17,-44,27],[-7,-44,27],.64)
  debris.box(0x755c40,-14,-47,25,3.9,2.75,4.23,.19,.14,.13)
  b.node.rotation.set(.05,.31,.13)
}

// Envelopes and flakes of buckled aluminium share two instanced meshes.
// Keep the spray aft of the transfer drum, inside the existing wreck radius.
function flotsam(T, paint, parent, rng, paper) {
  const count = paper ? 48 : 62
  const b = assembly(T,paper ? {...paint,hull:paint.paper} : paint,parent,
    paper ? 'Loose mail' : 'Torn metal')
  if (paper) {
    // Bent corner, folded flap, and a red postage stamp.
    b.quad(0xfff7dc,[-.55,-.34,0],[.29,-.34,0],[.29,.34,0],[-.55,.34,0])
    b.quad(0xe2d9bb,[.29,-.34,0],[.51,-.3,.19],[.51,.36,.19],[.29,.34,0])
    b.quad(0xe3d4af,[-.55,.34,.013],[-.1,-.06,.063],[.02,-.06,.063],[.29,.34,.013])
    b.quad(0xa3442b,[.06,.08,-.012],[.23,.08,-.012],[.23,.27,-.012],[.06,.27,-.012])
  } else {
    const sheet = [[-.58,-.19,0],[.34,-.24,.04],[.62,.09,0],[-.42,.25,-.03]]
    b.quad(0xf3ebe1,...sheet)
    b.quad(0x7d898e,sheet[0],sheet[3],sheet[2],sheet[1])
    b.beam(0xb2bfc5,[-.58,-.19,0],[.34,-.24,.04],.067,.12)
  }
  b.finish(count)
  const mesh = b.node.children[0], pose = new T.Object3D(), tint = new T.Color()
  mesh.boundingSphere = new T.Sphere(new T.Vector3(),144)
  const shades = paper ? [0xfffce8,0xd1c7af,0xe7decb] : [tin,brass,slate,steel,chalk,0x735447]
  const pieces = Array.from({length:count},(_,i) => {
    const reach = rng()**1.5, r = 30+reach*85
    const a = i%3 ? 1.1+(i%2)*1.67+(rng()-.5)*1.71 : rng()*tau
    const x = -22+(rng()-.71)*(22+28*reach)
    const size = paper ? .46+.92*rng() : .48+4.5*rng()**3
    const axis = new T.Vector3(rng()-.5,rng()-.5,rng()-.5).normalize()
    const tilt = new T.Quaternion().setFromEuler(new T.Euler(rng()*tau,rng()*tau,rng()*tau))
    const spin = (.072+.22*rng())/Math.sqrt(size)
    mesh.setColorAt(i,tint.setHex(shades[i%shades.length]))
    return {x,r,a,axis,tilt,spin,size,h:size*(.54+.91*rng()),drift:(rng()-.5)*.014}
  })
  let previous
  return time => {
    if (time === previous) return
    previous = time
    for (let i = 0; i < count; i++) {
      const p = pieces[i], angle = p.a+p.drift*time
      pose.position.set(p.x,p.r*cos(angle),p.r*sin(angle))
      pose.quaternion.setFromAxisAngle(p.axis,p.spin*time).multiply(p.tilt)
      pose.scale.set(p.size,p.h,p.size)
      pose.updateMatrix()
      mesh.setMatrixAt(i,pose.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  }
}

function wreckSystems(T, paint, parent, seed) {
  const rng = seedRandom(seed^0x5ab1e)
  const mail = flotsam(T,paint,parent,rng,true)
  const metal = flotsam(T,paint,parent,rng,false)
  const feeds = new T.InstancedMesh(new T.BoxGeometry(1.26,2.04,.52),paint.runway,6)
  feeds.name = 'Sorter feeds'
  parent.add(feeds)
  const matrix = new T.Matrix4(), tint = new T.Color()
  for (let i = 0; i < 6; i++) {
    feeds.setMatrixAt(i,matrix.makeTranslation(37+(i<3 ? -16.6 : 16.6),4.13+i%3*3.12,22.82))
  }
  feeds.setColorAt(0,tint)
  feeds.instanceColor.setUsage(T.DynamicDrawUsage)
  return (time,state,wreck) => {
    mail(time)
    metal(time)
    // The five distress taps come from the broken deck. A scan wakes
    // the lift. The three sorter feeds answer only after restoring power.
    const records = state.voyage?.records
    const live = records?.switchboard && !records.seal
    const tap = distressTaps(time)
    const reply = (.5+.5*cos((time-3.3)*tau/6))**6
    const alarm = (.23+3.7*tap)*(live ? .38 : 1)
    const lock = paint.transfer.color
    paint.breach.color.setRGB(alarm,.24*alarm,.079*alarm)
    if (records?.seal) {
      lock.setRGB(0,0,0)
      paint.breach.color.setRGB(0,0,0)
    } else if (live) lock.setRGB(.64+reply,2.28+reply,1.91+.8*reply)
    else if (wreck.scanned) lock.setRGB(.32+.5*reply,1.19+reply,1.66+1.4*reply)
    else lock.setRGB(.62+1.3*tap,.23+.49*tap,.078+.1*tap)
    for (let i = 0; i < 3; i++) {
      const wave = live ? (.5+.5*cos((time-3.3-i*.42)*tau/3))**10 : 0
      if (live) tint.setRGB(.72+3.3*wave,.35+1.7*wave,.1+.71*wave)
      else tint.setRGB(0,0,0)
      feeds.setColorAt(i,tint)
      feeds.setColorAt(i+3,tint)
    }
    feeds.instanceColor.needsUpdate = true
  }
}

// The yards share an axial docking standard. Their industrial superstructures
// and skylines are specific to the work that happens at each port.
const ports = {
  orbit:  { sign:'CALDERA',  trim:0x91572e, yaw:-.48 },
  jovian: { sign:'PELAGOS',  trim:0x247977, yaw:-.86 },
  earth:  { sign:'MERIDIAN', trim:0x43596d, yaw:.28 },
  deep:   { sign:'LANTERN',  trim:0x715977, yaw:.44 },
}

// Loft consecutive octagonal sections. The same profile produces closed
// fairings, an open pressure vault and deep, bevelled coamings.
function rim(x,y,z,w,h,cut) {
  return [[x-w+cut,y-h,z],[x+w-cut,y-h,z],[x+w,y-h+cut,z],[x+w,y+h-cut,z],
    [x+w-cut,y+h,z],[x-w+cut,y+h,z],[x-w,y+h-cut,z],[x-w,y-h+cut,z]]
}
function join(b,c,a,d) {
  for (let i = 0; i < 8; i++) {
    const j = (i+1)%8
    b.quad(c,a[i],a[j],d[j],d[i])
  }
}
function fairing(b,c,x,y,z,w,h,depth,cut,bevel=.32) {
  const back = rim(x,y,z-depth,w/2,h/2,cut)
  const edge = rim(x,y,z-bevel,w/2,h/2,cut)
  const face = rim(x,y,z,w/2-bevel,h/2-bevel,cut-.58*bevel)
  join(b,c,back,edge)
  join(b,c,edge,face)
  function cap(a) {
    b.quad(c,a[0],a[1],a[2],a[7])
    b.quad(c,a[7],a[2],a[3],a[6])
    b.quad(c,a[6],a[3],a[4],a[5])
  }
  cap(back.reverse())
  cap(face)
}

function container(b, x,y,z, paint) {
  const face = z < 0 ? -1 : 1
  b.box(paint,x,y,z,16,6.4,7)
  for (const s of sides) {
    b.box(steel,x+s*7.4,y,z,.8,6.8,7.6)
    b.box(steel,x,y+s*2.87,z+face*3.55,14,.36,.37)
    b.box(slate,x+s*4.2,y,z+face*3.57,.27,5.4,.32)
  }
  b.box(chalk,x-4,y+.8,z+face*3.69,2.6,.86,.31)
  b.box(carbon,x+2,y-1,z+face*3.62,4,.48,.3)
}

function exchange(b, crane, rng) {
  const { box, tube, beam } = b
  const freight = [0x844536,0x787a72,teal,brass,0x354d65,0x985d27]
  // Two working decks, with open truss towers supporting the travelling
  // spreader. The tracks clear the outboard galleries on its entire run.
  fairing(b,steel,0,-22,-6,362,28,43,10,2)
  fairing(b,steel,0,-84,-3,311,24,47,9,1.6)
  box(brass,0,-91,-2,282,1.6,4)
  box(slate,0,116,0,271,6,52)
  box(steel,0,139,-9,238,6,29)
  box(tin,0,114,22,234,2,9)
  for (const s of sides) {
    const x = s*136
    beam(steel,[s*152,-82,-32],[s*114,135,-30],19,26)
    beam(slate,[s*173,-23,-18],[s*130,112,-19],7,11)
    beam(tin,[s*150,-76,4],[s*103,130,3],2.6,3)
    beam(ports.orbit.trim,[s*155,-71,1],[s*108,129,0],5,6)
    tube(brass,[s*116,29,-9],[s*96,122,-4],2.6,2.1,8)
    tube(steel,[s*116,29,-9],[s*111,57,-7],4,3,8)
    // The legs are bolted box sections with flanges, access plates, a caged
    // ladder and the feeders for the travelling hoist.
    const lean = s*.1734, leg = (t,u=0,z=-31) => [s*(152-38*t)+u*cos(lean),-82+217*t+u*sin(lean),z]
    for (let i = 1; i < 12; i++) {
      const t = i/12
      box(i%4 ? slate : tin,...leg(t),20.8,1.5,27.6,lean)
      box(i%3 ? carbon : slate,...leg(t-.041,0,-37),19.8,8,7,lean)
      box(i%3 ? tin : carbon,...leg(t-.041,0,-26),19.7,5.4,5,lean)
      for (const z of [-42,-35,-27,-20]) box(steel,...leg(t+.0052,0,z),21.6,.8,1.2,lean)
      if (i%4 === 2) box(sodium,...leg(t+.012,0,-24),21.8,.5,1.6,lean)
    }
    for (const [u,c,r] of [[10.7,brass,.62],[12,carbon,.8],[13.3,slate,.55]])
      tube(c,leg(.04,s*u,-31),leg(.93,s*u,-31),r,r,8)
    for (const u of [-3.1,3.1]) tube(tin,leg(.36,u,-15.4),leg(.95,u,-15.4),.23,.23,6)
    for (let i = 0; i < 40; i++) box(tin,...leg(.37+i*.0147,0,-15.4),6.2,.24,.24,lean)
    // Vented machinery rooms close the two ends of the working deck.
    box(carbon,s*181,-22,-27,1.6,14,27)
    for (let i = 0; i < 7; i++) box(i%3 ? slate : steel,s*181.8,-27.6+i*1.9,-27,1.2,.8,25,0,0,0)
    box(tin,s*181.3,-13.4,-27,1.4,.9,33)
    box(sodium,s*182,-14.8,-16,.7,.6,3)
    // Flight control and workshop windows tucked beneath the cantilever.
    fairing(b,slate,x,68,6,34,59,36,13,2.6)
    fairing(b,steel,x,64,14,32,32,13,8,1.35)
    fairing(b,ports.orbit.trim,x,60,15,29,5,4,1.6,.4)
    // The outboard wall carries the plant that keeps this crew alive.
    const wall = x+s*17.1
    box(steel,wall,68,-13,.7,34,29)
    for (const [y,z,h,d] of [[78,-20,11,11],[78,-6,11,13],[61,-21,14,9]]) {
      box(tin,wall+s*.4,y,z,.7,h,d)
      box(carbon,wall+s*.7,y,z,.6,h-1.6,d-1.6)
    }
    for (let i = 0; i < 6; i++) box(slate,wall+s*1.1,73.9+i*1.65,-6,.9,.7,10.8)
    box(slate,wall+s*.8,61,-9,1.4,13,8)
    box(cabin,wall+s*1.6,64,-9,.3,1.6,3.2)
    box(tin,wall+s*1.9,54,-9,4,.6,11)
    for (const z of [-14,-4]) tube(tin,[wall+s*3.7,54,z],[wall+s*3.7,58,z],.22,.22,6)
    tube(tin,[wall+s*3.7,58,-14],[wall+s*3.7,58,-4],.22,.22,6)
    for (const z of [-27,-25.4]) tube(z < -26 ? brass : slate,[wall+s*1,48,z],[wall+s*1,88,z],.6,.6,8)
    fairing(b,carbon,x,80,17,35,12,14,4.7,.7)
    fairing(b,tin,x,86,19,33,3,15,1.1,.4)
    for (let i = -4; i <= 4; i++) {
      box(i%3 ? cabin : frost,x+i*3.35,82,17.1,2.48,1.33,.61)
      box(i%4 ? cabin : navy,x+i*3.35,78,17.1,2.48,.93,.61)
      box(steel,x+i*2.6,68,14.25,1.3,7,.9,-.32)
    }
    tube(steel,[s*113,131,-10],[s*113,165,-10],2.1,.51)
    box(pulse,s*113,165,-10,1.36,1.92,1.36)
    // Freight platform, its load-bearing knees and container guides.
    fairing(b,steel,s*139,-2,40,85,9,51,3.1,.84)
    beam(slate,[s*160,-27,-16],[s*161,-6,35],5,5)
    beam(slate,[s*113,-24,-16],[s*114,-6,35],5,5)
    box(gold,s*139,.9,40.2,78,.51,.66)
    for (let i = 0; i < 4; i++) {
      const tier = 2 + Math.floor(3*rng())
      const load = s*(110+18*i)
      box(carbon,load,-2,40.3,14,3,.9)
      box(i%2 ? frost : sodium,load,-2,40.9,6,.64,.55)
      for (let j = 0; j < tier; j++)
        container(b,load,6+7*j,32,freight[Math.floor(rng()*freight.length)])
    }
    for (let i = 0; i < 6; i++) {
      const u = 12+i*22, v = s*20*i
      beam(slate,[s*u,-34,-9],[s*(u+11),-74,-14],3)
      beam(slate,[s*(u+11),-74,-14],[s*(u+22),-34,-9],3)
      box(carbon,s*(u+5),-81,-2.5,19,10,4)
      for (let j = -2; j <= 2; j++) {
        box((i+j)%3 ? cabin : glass,s*(u+5)+j*3.2,-79,-.3,2.5,1.42,.8)
        box((i-j)%4 ? frost : slate,s*(u+5)+j*3.2,-83,-.3,2.5,.89,.8)
      }
      beam(steel,[v,117,7],[v+s*10,139,3],3.6,7)
      beam(slate,[v+s*10,139,3],[v+s*20,117,7],3.6,7)
      box(sodium,v+s*10,116,26.2,5.5,.7,.8)
    }
    fairing(crane,steel,s*11,0,6,10,7,12,2,.5)
    for (const u of [7,12]) crane.tube(slate,[s*u,0,0],[s*u,-19,0],.28)
    crane.box(sodium,s*14,-20,5,2,.91,1.3)
    container(crane,s*8.5,-25,0,s > 0 ? teal : orange)
  }
  crane.box(ports.orbit.trim,0,-2,0,36,3,11)
  crane.box(slate,0,-20,0,36,3,9)
  fairing(b,slate,0,128,16,58,13,21,5,.8)
  stencil(b,chalk,'CALDERA',0,128,16.13,4.4)
}

function anchorage(b) {
  const { box, tube } = b
  // A refinery: flared atmospheric intakes, ribbed separation column,
  // paired cryogenic farms and a copper return line to each manifold.
  const column = (c, y0,y1, r,d=r) => tube(c,[0,y0,-41],[0,y1,-41],r,d,16)
  column(slate,-186,178,21,26)
  column(teal,127,168,27,48)
  column(steel,168,177,50)
  column(frost,177,178.4,48)
  column(tin,178.4,188,50,46)
  column(brass,-194,-159,12,26)
  for (let i = 0; i < 8; i++) {
    const a = tau*i/8
    tube(tin,[27*cos(a),113,-41+27*sin(a)],[48*cos(a),168,-41+48*sin(a)],1.6)
    column(i%2 ? tin : steel,-153+11*i,-147+11*i,30)
  }
  for (const s of sides) {
    const x = 115*s
    const tank = (c,y0,y1,r,d=r) => tube(c,[x,y0,-19],[x,y1,-19],r,d,16)
    tank(tin,-95,93,29)
    tank(tin,93,116,29,16)
    tank(steel,-120,-95,14,29)
    tank(teal,67,85,30)
    tank(teal,-85,-67,30)
    tank(frost,115.5,117,16)
    tank(steel,117,124,14,7)
    for (const y of [-94,-60,-43,44,60,94]) tank(slate,y-2,y+2,30.5)
    for (const k of sides) {
      const y = k*64
      box(steel,s*54,y,-22,92,14,23)
      tube(tin,[s*19,y+k*38,-27],[s*92,y,-27],3.1)
      tube(brass,[s*24,y,-5],[s*99,y,14],3.4)
      tube(brass,[s*99,y,14],[x,y*1.36,14],3.4)
      tube(brass,[x,y*1.36,14],[x,y*1.36,-8],3.4)
      fairing(b,slate,s*51,y,-2,44,13,9,4,.67)
      box(carbon,s*51,y,-1.6,34,7,2)
      for (let j = -3; j <= 3; j++) box(j%3 ? frost : slate,s*51+j*4,y,-.4,2.84,1.56,.91)
    }
    tube(slate,[s*114,0,-24],[s*178,0,-24],11)
    for (const offset of [151,174]) {
      const a = offset*s
      tube(brass,[a,-59,-20],[a,59,-20],10.4)
      for (const y of [-52,-35,35,52]) tube(steel,[a,y-2,-20],[a,y+2,-20],11)
    }
    tube(brass,[x,119,-19],[x,142,-19],3.3)
    tube(brass,[x,142,-19],[s*36,142,-38],3.3)
    box(pulse,x,144,-19,3,4,4)
    tube(chalk,[s*8,56,-15],[s*8,128,-15],3)
    box(navy,s*8,96,-10,12,45,5)
    for (let j = 0; j < 6; j++) box(j%3 ? frost : teal,s*8,81+6*j,-6.5,7,1.22,3)
  }
}

function lantern(b, sails) {
  // Three folding, dichroic collectors form a slowly turning pinwheel.
  // Tension rails and feeder traces follow the changing chord of each blade.
  sails.node.position.z = -79
  for (let k = 0; k < 3; k++) {
    const a = k*tau/3 + tau/4, x = cos(a), y = sin(a)
    const at = (r,w,z) => [x*r-y*w,y*r+x*w,z]
    const profile = [[36,9],[69,32],[119,58],[150,63],[179,39],[198,4]]
    for (let i = 1; i < profile.length; i++) {
      const [p,u] = profile[i-1], [q,v] = profile[i]
      for (const s of sides) {
        const face = [at(p,-u,s*2),at(q,-v,s*2),at(q,v,s*2),at(p,u,s*2)]
        sails.quad(i%2 ? 0x544675 : 0x363e70,...(s>0 ? face : face.reverse()))
        sails.tube(tin,at(p,s*u,0),at(q,s*v,0),2.35)
        for (let j = 1; j <= 4; j++)
          sails.tube(j === 4 ? brass : slate,at(p,u*s*j/5,2.2),at(q,v*s*j/5,2.2),.47)
      }
      sails.tube(gold,at(q,-v,3),at(q,v,3),.92)
    }
    sails.tube(steel,at(20,0,0),at(201,0,0),5,3)
    sails.tube(cabin,at(58,0,5),at(197,0,5),.57)
    sails.box(sodium,...at(198,0,0),4,4,7,a)
  }
  for (const s of sides) {
    b.tube(slate,[s*60,10,25],[s*124,31,28],4)
    b.tube(tin,[s*102,-4,22],[s*124,31,28],2)
    dish(b,s*124,36,28,30)
    b.tube(steel,[s*17,-28,0],[s*17,-106,0],4)
    b.box(brass,s*17,-84,0,11,27,12)
  }
  b.box(steel,0,-101,0,30,6,5)
  b.box(cabin,0,-101,3,24,1.2,1.4)
}

function meridian(wheel) {
  // Rotating recovery wards with two inhabited decks between the armoured
  // rims. A recessed amber night shift is visible alongside the cool wards.
  wheel.node.position.z = -33
  wheel.band(steel,0,0,0,159,184,23)
  wheel.band(slate,0,0,8,152,157,8)
  wheel.band(brass,0,0,12,154,155.2,1.4)
  wheel.band(steel,0,0,-9,196,201,7)
  for (let i = 0; i < 36; i++) {
    const t = i*tau/36, x = cos(t), y = sin(t)
    const at = (r,z,d=0) => [r*x-d*y,r*y+d*x,z]
    wheel.band(i%6 ? tin : ports.earth.trim,0,0,0,164,194,32,t-.08,.16,3)
    wheel.band(carbon,0,0,16,169,185,4,t-.074,.148,3)
    wheel.band(slate,0,0,18,176,178,1.3,t-.077,.154,3)
    wheel.band(i%3 ? slate : ports.earth.trim,0,0,16,187,193,5,t-.08,.16,3)
    wheel.box(steel,...at(199,-2),15,9,19,t)
    wheel.box(slate,...at(199,8),13,5,4,t)
    for (let k = -3; k <= 3; k++) {
      const d = k*3.45
      for (const s of sides) {
        if ((k+i+s)%5 === 0) continue
        const r = 177+s*3.7
        wheel.quad((k+i)%3 ? (s === 1 ? cabin : frost) : [.21,.29,.36],
          at(r-.76,18.26,d-1.31),at(r+.76,18.26,d-1.31),
          at(r+.76,18.26,d+1.31),at(r-.76,18.26,d+1.31))
      }
    }
    if (i%6 !== 0) continue
    wheel.box(steel,...at(97,0),134,13,15,t)
    wheel.box(slate,...at(105,9),90,9,5,t)
    wheel.box(tin,...at(105,12),81,2,2,t)
    for (const s of sides) {
      wheel.tube(slate,at(52,0,s*18),at(160,0),2)
      wheel.tube(steel,at(39,0),at(158,0,s*53),2.4)
      wheel.tube(brass,at(60,9,s*6),at(146,9,s*6),.86)
      wheel.box(ports.earth.trim,...at(114,9,s*10),33,5,7,t)
      for (let j = 0; j < 4; j++) wheel.box(slate,...at(102+j*8,13,s*10),3.2,6.4,2,t)
    }
    wheel.tube(steel,at(154,5),at(154,18),14,10,12)
    wheel.tube(tin,at(154,17),at(154,20),9,7,12)
    wheel.box(orange,...at(154,20.3),10.5,3.1,.7,t)
    wheel.box(orange,...at(154,20.4),3.1,10.5,.84,t)
    wheel.box(red,...at(207,0),2,2.5,3,t)
  }
}

// +Z points towards arrivals. The centre of the pressure pad is at z=29 in
// station units. Keep the rest of the head behind it even at full travel.
function receiver(b, cam, trim) {
  const { tube, box, band } = b
  tube(carbon,[0,0,-5],[0,0,8],21,17,32)
  tube(steel,[0,0,6],[0,0,18],15.4,13.6,32)
  band(slate,0,0,4,17.8,20.4,5)
  band(tin,0,0,8,16.8,17.6,2)
  for (let i = 0; i < 5; i++) band(i%2 ? steel : carbon,0,0,11+1.4*i,14.5,15.8,1)
  band(slate,0,0,18,11.8,16,3)
  band(carbon,0,0,20,8,14.7,2.5)
  band(tin,0,0,21.5,12.2,13.3,.7)
  tube(steel,[0,0,17],[0,0,25.7],9.8,7.8,24)
  band(brass,0,0,25,7.8,8.5,1.1)
  band(carbon,0,0,26.4,4.5,7.9,1.9)
  band(tin,0,0,27.5,5.8,6.3,.7)
  tube(steel,[0,0,25],[0,0,28.1],5.5,4.4,24)
  tube(carbon,[0,0,28],[0,0,29],3.9,3.9,24)
  band(steel,0,0,28.6,3.8,4.6,.6)
  for (let i = 0; i < 12; i++) {
    const t = tau*i/12
    const at = (r,z) => [r*cos(t),r*sin(t),z]
    const major = i%3 === 0
    tube(steel,at(19,1),at(16,15),1.8,1.2,8)
    tube(major ? brass : tin,at(16.6,11),at(14.6,19),.68,.68,8)
    box(major ? trim : slate,...at(15,19),3.6,3.1,4.4,t)
    box(major ? sodium : frost,...at(15.3,21.25),.6,1.75,.22,t)
    band(i%2 ? steel : tin,0,0,27,6.5,7.4,1.1,t-.18,.36,3)
    box(brass,...at(4.2,28.9),.36,.52,.18,t)
    // The interrupted teeth turn behind the fixed sealing face.
    cam.band(i%2 ? slate : tin,0,0,22,9.5,12.2,3,t-.235,.47,4)
    cam.box(carbon,...at(10.7,23.55),1.7,3.5,.36,t)
    if (i%2 === 0) {
      cam.box(trim,...at(9.1,23.6),3.7,2.4,2.5,t)
      cam.box(steel,...at(8.5,25.1),1.5,2.7,.8,t)
    } else band(frost,0,0,22,12.45,12.95,.65,t-.17,.34,4)
  }
}

function vault(b, trim) {
  const section = (z,w,h,c) => rim(0,0,z,w,h,c)
  join(b,carbon,section(53,37,25,11),section(-5,27,18.5,8))
  for (const [z,w,h,c] of [[7,27,18.3,8],[21,30,20,9],[35,32,21.7,9.5],[52,35,23.4,10.5]]) {
    const back = section(z-4,w,h,c)
    const inside = section(z-.6,w,h,c)
    const lip = section(z,w+.6,h+.6,c+.3)
    const outside = section(z,w+4,h+4,c+2)
    const foot = section(z-4,w+5,h+5,c+2.5)
    join(b,steel,inside,back)
    join(b,tin,lip,inside)
    join(b,z === 52 ? slate : steel,outside,lip)
    join(b,z === 52 ? trim : slate,foot,outside)
    join(b,carbon,back,foot)
    for (const s of sides) {
      // Recessed light bars follow the bevels of the four shoulders.
      for (const k of sides) {
        const a = [s*(w-c+2),k*(h+.1),z+.1], d = [s*(w+.1),k*(h-c+2),z+.1]
        b.beam(carbon,a,d,1.1,.55)
        b.beam(k > 0 ? frost : sodium,[a[0],a[1],z+.44],[d[0],d[1],z+.44],.28,.16)
      }
      for (let j = -1; j <= 1; j++) {
        b.box(carbon,s*(w+2),j*6,z+.18,2.1,4.6,.48)
        b.box(j ? slate : trim,s*(w+2),j*6,z+.48,1.6,3.9,.32)
        b.box(j ? tin : cabin,s*(w+2),j*6+1.24,z+.69,1.1,.21,.17)
      }
    }
  }
  // Pipes run between frames in the ceiling and the recessed side bays.
  for (const s of sides) {
    for (let j = 0; j < 4; j++) {
      const x = s*(5+j*2)
      b.tube(j === 2 ? brass : slate,[x,18,-3],[x,23.7,52],j === 2 ? .6 : .39)
      b.tube(j%2 ? brass : steel,[s*26,-6+4*j,-2],[s*35,-6+4*j,53],.66)
    }
    for (const z of [13,27,41]) {
      b.box(steel,s*14,18.1+z*.106,z,5,1.35,7)
      b.box(cabin,s*14,17.37+z*.106,z,2.8,.2,2.1)
    }
  }
}

function gallery(b, port) {
  const { box, beam, tube } = b
  // Sloping spandrels support a sheltered observation gallery. Individual
  // mullions break up the lit decks, and the catwalk gives them scale.
  fairing(b,steel,0,36,42,55,21,40,7,1.5)
  fairing(b,slate,0,34,51,62,14,18,4.3,1.3)
  fairing(b,carbon,0,34,53,55,8,5,3,.65)
  fairing(b,navy,0,34,53.3,50,5.2,1,2,.25)
  for (let i = -10; i <= 10; i++) {
    const x = i*2.16
    box(glass,x,34,53.55,2.04,3.95,.45)
    if (i%5 !== 1 && i !== -4) {
      box(i%4 ? cabin : frost,x,34.64,53.81,1.74,.86,.18)
      box(i%3 ? [.18,.26,.33] : cabin,x,33.25,53.81,1.74,.45,.18)
    }
    box(steel,x+.99,34,53.93,.17,4.3,.84)
  }
  fairing(b,tin,0,37.4,55.3,51,2.1,6,.8,.25)
  fairing(b,steel,0,29.4,56,63,5.4,9,2,.48)
  fairing(b,port.trim,0,30.9,56.28,55,.86,1,.34,.11)
  fairing(b,slate,0,25.9,57,57,3.7,9,1.4,.44)
  stencil(b,0xeae3ce,port.sign,-15.7,29.12,56.08,1.9)
  stencil(b,0xc4c4b8,'SC-07',18,29.12,56.09,1.56)
  for (const s of sides) {
    const x = s*19
    box(carbon,x,24.6,56.92,9,1.5,1.24)
    box(frost,x,24.1,57.35,6.3,.43,.78)
    box(slate,s*28,33,52.7,2.1,7,3,.24*s)
    beam(steel,[s*11,42,32],[s*37,26,44],3.5,6)
    beam(tin,[s*22,40,43],[s*34,25,51],1.24,1.6)
    tube(brass,[s*31,23,49],[s*39,15,52],.8)
    tube(steel,[s*17,38,36],[s*17,55,36],.58,.17)
    box(s > 0 ? red : aqua,s*17,55,36,.53,.71,.53)
    for (let i = 0; i < 5; i++) {
      box(carbon,s*(5+i*.92),29,56.08,.48,1.65,.21,-.24)
      box(slate,s*(9+i*1.7),39.67,50.4,1.2,2.4,1)
    }
  }
  box(steel,0,31.7,55,51,.41,3)
  for (let i = -8; i <= 8; i++) box(tin,i*3,32.38,56.4,.11,1.15,.12)
  for (const y of [32.45,32.97]) box(brass,0,y,56.4,48,.078,.11)
}

function serviceBed(b, trim) {
  const { box, beam, tube } = b
  // A sunken maintenance trench stays open beneath the ventral service bay.
  // Runners and jack pads sit below the trimmed approach envelope.
  fairing(b,carbon,0,-27.6,101,38,9,65,3.1,.85)
  for (const s of sides) {
    fairing(b,steel,s*23,-23,108,13,11,66,3,.75)
    box(slate,s*24,-17.1,77,10,1.1,62)
    box(carbon,s*23,-16.42,80,6,.44,55)
    box(trim,s*19.5,-16.35,79,.36,.38,56)
    tube(brass,[s*16,-22,32],[s*16,-22,99],.92)
    tube(slate,[s*10,-22.5,32],[s*10,-22.5,99],.73)
    for (let i = 0; i < 10; i++) {
      const z = 47+i*6.3
      box(slate,s*23,-16.1,z,5.4,.37,5.89)
      box(steel,s*23,-15.9,z,3.3,.14,2)
      box(i%3 ? tin : cabin,s*26.7,-16.43,z,.6,.34,2.8)
      if (i%2 === 0) {
        beam(steel,[s*11,-27,z],[s*33,-16,z],2.8,4)
        box(slate,s*14,-22.1,z,5,3.1,3.6)
        box(carbon,s*14,-20.2,z,4,1.1,3.4)
        box(sodium,s*14,-19.62,z,1.4,.18,.47)
      }
    }
  }
  for (let i = 0; i < 12; i++) {
    const z = 39+i*5.3
    box(steel,0,-23.2,z,21,1,4.6)
    for (const dz of [-1,0,1]) box(slate,0,-22.57,z+dz,14,.33,.51)
  }
}

function receivingArm(b, port, s) {
  const { box, beam, tube } = b
  const trim = port.trim
  const at = (x,y,z) => [s*x,y,z]
  // Triangular open webs, three-sided end shoes and telescopic stays. The
  // observer can see the planet between the booms on final approach.
  fairing(b,steel,...at(46,0,47),17,49,46,6,1)
  fairing(b,slate,...at(45,3,58),14,41,16,5.3,1)
  fairing(b,carbon,...at(44,5,59),10,31,4,3,.42)
  fairing(b,steel,...at(38,-16,111),14,11,68,3.6,.85)
  fairing(b,slate,...at(37,-15,114),11,10,6,3.25,.55)
  fairing(b,carbon,...at(37,-15,114.6),8.4,7.5,1.3,2.4,.35)
  fairing(b,trim,...at(37,-13.1,114.9),6.3,1.45,1,.52,.19)
  box(frost,...at(37,-15,114.73),4.7,.45,.42)
  for (let k = -2; k <= 2; k++) box(slate,...at(37+.91*k,-16.36,114.76),.38,1.34,.4)
  beam(steel,at(45,20,52),at(39,-12,106),4.6,5)
  beam(trim,at(43,21,51),at(37,-12,106),1.32,3.1)
  beam(slate,at(51,14,52),at(43,-13,104),2.3,3.5)
  tube(steel,at(39,14,54),at(35,-3,81),1.54,1.12)
  tube(tin,at(36.7,4,70),at(32.5,-12,99),.68)
  tube(brass,at(36.4,2.9,71),at(35,-3,81),1.3)
  for (const z of [63,77,91]) {
    const top = 20-(z-52)*.57
    beam(steel,at(46,top,z),at(42,-14,z+2),2.9,3.4)
    beam(slate,at(43,-14,z),at(44,top-5,z+11),1.9,1.7)
    tube(steel,at(39,top,z),at(49,top,z),2.4)
    tube(tin,at(38.5,top,z),at(39.1,top,z),1.65)
    tube(brass,at(38.2,top,z),at(38.6,top,z),.82)
  }

  // Pressurised side passage, gantry rail, inner edge optics and ring mains.
  box(carbon,...at(35,-11,73),6,3,66)
  box(slate,...at(32,-14.9,72),4.3,2.2,79)
  box(tin,...at(30.2,-14.12,72),.46,.76,79)
  tube(brass,at(32.5,-12.2,43),at(32.5,-12.2,107),.74)
  tube(slate,at(33.2,-10.2,46),at(33.2,-10.2,103),.42)
  for (let i = 0; i < 9; i++) {
    const z = 37+9*i
    box(carbon,...at(30.8,-13.8,z),1.55,.58,5.7)
    box(steel,...at(33.5,-11.65,z),3.4,4.5,1.25)
    box(trim,...at(32.1,-10.7,z),.85,1.15,1.29)
    box(carbon,...at(33.45,-10.26,z+.68),2.05,.82,.26)
  }

  // Winch and hose manifolds share the same mounting points on each arm.
  fairing(b,steel,...at(42,12,69),16,18,11,5,.84)
  fairing(b,carbon,...at(42,12,70),13,15,3,4,.48)
  fairing(b,slate,...at(41,5,75),15,5,13,1.7,.57)
  box(steel,...at(36,9.8,74),4.5,1.2,3)
  box(sodium,...at(35,9.4,75.46),2.1,.34,.36)
  for (let j = 0; j < 3; j++) {
    const x = 35+j*.72
    tube(j ? steel : brass,at(x,5,75),at(x,1,75),.24)
    tube(j ? steel : brass,at(x,1,75),at(x,-10,86),.24)
    box(tin,...at(x,-8.9,85),.68,1.4,1.3)
  }
  if (port === ports.orbit) {
    // Powered cable winches below the travelling freight crane.
    tube(steel,at(42,13,68),at(42,13,73),5.5,5.5,16)
    for (let i = 0; i < 4; i++) b.band(i%2 ? brass : slate,...at(42,13,73.2),1.6+i*.79,2.27+i*.79,.53,0,tau,24)
    b.band(trim,...at(42,13,73.3),4.86,5.63,.9,0,tau,24)
    for (const y of [10.3,15.7]) box(steel,...at(42,y,74.06),9,1.04,1.02)
    tube(tin,at(42,13,73),at(42,13,75),1.45,1.15)
    for (const x of [37,38]) {
      tube(tin,at(x,12,72),at(x,31,49),.14)
      beam(trim,at(x,30,50),at(x,21,41),1.1,1.4)
    }
  } else if (port === ports.jovian) {
    // Cold traps with braided return lines and insulated necks.
    for (const x of [38,42,46]) {
      tube(tin,at(x,7,71),at(x,18,71),1.72,1.72,12)
      tube(trim,at(x,16,71),at(x,17.6,71),1.79)
      tube(steel,at(x,18,71),at(x,19.6,71),1.7,.74)
      tube(brass,at(x,19.5,71),at(x,22,71),.49)
      box(frost,...at(x,11,72.74),.27,4,.15)
    }
    tube(brass,at(38,22,71),at(46,22,71),.5)
    tube(brass,at(46,22,71),at(51,32,46),.5)
  } else if (port === ports.earth) {
    // Evacuation capsule, cradle and locator cross at each medical pier.
    fairing(b,chalk,...at(42,13,73),9,12,5,3.6,.8)
    fairing(b,trim,...at(42,13,73.3),8,8,1.3,2.8,.34)
    b.band(steel,...at(42,13,73.6),2.8,3.7,1,0,tau,18)
    tube(tin,at(42,13,73),at(42,13,74.3),2.82,2.67,18)
    box(orange,...at(42,13,74.42),4.3,1.21,.31)
    box(orange,...at(42,13,74.44),1.21,4.3,.35)
    for (const x of [37,47]) box(frost,...at(x,13,71),.34,7,.54)
  } else {
    // Lantern's paired trackers look down the lane between the sails.
    dish(b,s*42,13,71,5.4)
    for (let i = 0; i < 4; i++) {
      const x = 44+1.8*i
      beam(trim,at(x,15,64),at(x+6,34-i*3.2,57),1.3,3.6)
      box(cabin,...at(x+6,34-i*3.2,57),1.1,.44,3)
    }
  }
}

function terminal(b, cam, port) {
  const { box, tube, band, beam } = b
  tube(steel,[0,0,-84],[0,0,-4],49,54,24)
  band(slate,0,0,-63,49,58,12)
  band(port.trim,0,0,-10,46,60,9)
  band(steel,0,0,3,47,59,17)
  for (let i = 0; i < 16; i++) {
    const t = tau*i/16
    band(i%4 ? slate : tin,0,0,11,48,60,6,t-.17,.34,4)
    band(i%3 ? steel : port.trim,0,0,14.1,51,57,1.3,t-.135,.27,3)
    box(i%4 ? cabin : frost,54*cos(t),54*sin(t),15,1.4,4,.67,t)
  }

  // A recessed cargo lock and outward-facing transfer pallets keep the
  // opposite elevation legible when coming back from a jump beacon.
  tube(carbon,[0,0,-83],[0,0,-92],43,39,16)
  band(slate,0,0,-101,31,43,20)
  band(port.trim,0,0,-112,31,40,6)
  band(aqua,0,0,-115,31,32.4,2)
  for (let i = 0; i < 12; i++) {
    const t = tau*i/12
    box(i%3 ? chalk : glow,36*cos(t),36*sin(t),-116,5,10,3,t)
  }
  for (const side of sides) {
    box(slate,side*56,0,-97,42,12,17)
    box(steel,side*65,-4,-110,24,5,32)
    box(orange,side*76,1,-110,3,16,33)
    box(warm,side*76,7,-127,3,3,2)
    for (let i = 0; i < 3; i++) container(b,side*64,2+7*i,-118,i ? port.trim : chalk)
  }

  receiver(b,cam,port.trim)
  vault(b,port.trim)
  gallery(b,port)
  serviceBed(b,port.trim)
  for (const s of sides) {
    receivingArm(b,port,s)
    // Outboard ballast tanks and their structural saddle.
    beam(steel,[s*46,-7,25],[s*98,-7,10],11,13)
    beam(slate,[s*48,-29,0],[s*94,-8,10],5)
    beam(tin,[s*52,25,6],[s*85,-4,12],2)
    for (let j = 0; j < 3; j++) {
      const x = s*(63+11*j), y = 23-3*j
      tube(steel,[x,-y,22],[x,y,22],4.8,4.8,12)
      tube(j === 1 ? port.trim : tin,[x,-y+3,22],[x,y-4,22],5,5,12)
      tube(slate,[x,y,22],[x,y+3,22],4.8,2)
      tube(brass,[x,y+3,22],[x,y+3,11],1)
      tube(brass,[x,y+3,11],[s*49,12,6],1)
      for (const k of sides) tube(steel,[x,k*(y-7),22],[x,k*(y-5),22],5.4)
    }
    fairing(b,slate,s*92,-6,24,14,15,18,4,.7)
    fairing(b,carbon,s*92,-6,25,10,12,3,3,.6)
    for (let i = 0; i < 5; i++) box(i%3 ? slate : cabin,s*92,-9+1.5*i,25.4,7,.48,.9)
  }
  if (port === ports.earth || port === ports.deep) {
    tube(steel,[0,41,27],[0,85,27],2,.7)
    tube(tin,[-17,44,32],[0,70,27],.76)
    dish(b,0,67,28,13)
    box(pulse,0,85,27,1.35,1.8,1.35)
  }
  b.node.rotation.y = port.yaw
}

function landingLights(T, paint, parent) {
  // Ship-facing repeaters are visible even when looking down the rails.
  const lamps = new T.InstancedMesh(new T.BoxGeometry(),paint.runway,36)
  lamps.name = 'Arrival lights'
  parent.add(lamps)
  const matrix = new T.Matrix4(), tint = new T.Color()
  for (let i = 0; i < 18; i++) {
    const side = i%2 ? 1 : -1, step = Math.floor(i/2)
    lamps.setMatrixAt(i,matrix.makeScale(.73,.33,4.35).setPosition(side*30.8,-13.46,37+9*step))
    lamps.setMatrixAt(i+18,matrix.makeScale(1.51,.42,.23).setPosition(side*33.45,-10.26,37.83+9*step))
  }
  lamps.setColorAt(0,tint)
  lamps.instanceColor.setUsage(T.DynamicDrawUsage)
  return (time,s) => {
    const rate = s.approach?.kind === 'undock' && s.approach.active ? -.65 : .65
    for (let i = 0; i < 9; i++) {
      const wave = (.5+.5*cos(tau*(i/9+time*rate)))**5
      if (s.voyage?.docked) tint.setRGB(.18,2.25,1.05)
      else tint.setRGB(.11+1.7*wave,.81+3*wave,1.31+4*wave)
      lamps.setColorAt(i*2,tint)
      lamps.setColorAt(i*2+1,tint)
      lamps.setColorAt(i*2+18,tint)
      lamps.setColorAt(i*2+19,tint)
    }
    lamps.instanceColor.needsUpdate = true
  }
}

// Civilian hulls use +X forward. Opposite circuits are vertically separated,
// behind the port, well above and below all the inter-fix approach lines.
// They are scenery, so neither the contact list nor the helm sees targets.
function traffic(T, paint, parent, rng, freight) {
  const count = freight ? 3 : 5
  const b = assembly(T,paint,parent,freight ? 'Container feeders' : 'Passenger tenders')
  const { box, tube } = b
  if (freight) {
    box(steel,0,-3,0,57,6,16)
    box(chalk,21,2,0,11,14,17)
    box(navy,22,6,0,11,4,18)
    box(warm,27.8,6,0,1.1,2,14)
    box(orange,-22,2,0,9,12,14)
    for (const side of sides) {
      container(b,-9,3,side*4,side > 0 ? teal : gold)
      container(b,8,3,side*4,side > 0 ? orange : tin)
      box(aqua,20,6,side*9,6,1,1)
    }
  } else {
    tube(chalk,[-12,0,0],[10,0,0],4.1,3.3,8)
    tube(navy,[10,0,0],[17,0,0],3.3,1.4,8)
    box(warm,16,.3,0,2,1.4,3.8)
    box(orange,-9,4,0,5,7,1.5,-.46)
    for (const side of sides) {
      box(tin,-3,-1,side*6,9,1.5,12,0,-side*.58)
      box(teal,-6,0,side*10,11,2.4,2)
      for (let j = -2; j <= 2; j++) box(warm,3*j,1,side*3.6,1.8,1.2,1)
    }
  }
  for (const side of sides) {
    const x = freight ? -27 : -12, z = side*(freight ? 5 : 3), r = freight ? 3.3 : 1.85
    tube(carbon,[x+5,0,z],[x-2,0,z],r*.87,r)
    tube(aqua,[x-2,0,z],[x-6,0,z],r*.8,r*.26)
    box(side > 0 ? mint : red,x+6,1,side*(freight ? 8 : 11),1.7,1.7,1.7)
  }
  b.finish(count)
  const pose = new T.Object3D(), phase = rng()*tau
  for (const mesh of b.node.children) mesh.boundingSphere = new T.Sphere(new T.Vector3(),790)
  return time => {
    for (let i = 0; i < count; i++) {
      const t = phase + i*tau/count + time*(freight ? .063 : -.108)
      const side = freight ? 1 : -1
      const dx = -side*465*sin(t), dz = side*133*cos(t)
      pose.position.set(465*cos(t),side*198+10*sin(2*t),-405+133*sin(t))
      pose.rotation.set(.17*sin(t),Math.atan2(-dz,dx),
        Math.atan2(side*20*cos(2*t),Math.hypot(dx,dz)),'YZX')
      pose.updateMatrix()
      for (const mesh of b.node.children) mesh.setMatrixAt(i,pose.matrix)
    }
    for (const mesh of b.node.children) mesh.instanceMatrix.needsUpdate = true
  }
}

function portArt(T, paint, b, { place,seed }) {
  const port = ports[place]
  const rng = seedRandom(seed ^ 0xc409)
  const cam = assembly(T,paint,b.node,'Locking cam')
  terminal(b,cam,port)
  cam.finish()
  const moving = assembly(T,paint,b.node,'Port machinery')
  if (place === 'orbit') exchange(b,moving,rng)
  if (place === 'earth') meridian(moving)
  if (place === 'deep') lantern(b,moving)
  if (place === 'jovian') anchorage(b)
  moving.finish()
  const lights = landingLights(T,paint,b.node)
  const cargo = traffic(T,paint,b.node,rng,true)
  const ferry = traffic(T,paint,b.node,rng,false)
  return (time,s) => {
    const closing = s.approach?.active ? Math.max(0,1-(s.approach.clearance ?? 16)/16) : 0
    const travel = s.voyage?.docked ? 1 : Math.min(1,closing)
    const lock = travel*travel*(3-2*travel)
    cam.node.rotation.z = lock*tau/24
    cam.node.position.z = -1.55*(1-lock)
    if (place === 'orbit') moving.node.position.set(96*sin(time*.12),110,22)
    if (place === 'earth') moving.node.rotation.z = time*.011
    if (place === 'deep') moving.node.rotation.z = time*.022
    lights(time,s)
    cargo(time)
    ferry(time)
  }
}

// Broken ice, with cleavage planes, an impact bowl, a raised lip and pale
// mineral seams. Deform by direction so that coincident UV corners stay shut.
function outcrop(T, rng, basalt, detail) {
  const geo = new T.IcosahedronGeometry(1, detail)
  const { position, normal, uv } = geo.attributes
  const rgb = new Float32Array(position.count*3)
  const p = new T.Vector3(), n = new T.Vector3()
  const axis = () => new T.Vector3(rng()-.5,rng()-.5,rng()-.5).normalize()
  const scar = axis(), phase = rng()*tau
  const cuts = Array.from({length:6}, () => [axis(), .605+rng()*.29])
  const dark = new T.Color(basalt ? 0x352826 : 0x263135)
  const frost = new T.Color(basalt ? 0x9c846a : 0xa2afae)
  const color = new T.Color()
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position,i)
    const { x,y,z } = p
    const vein = sin(19*y+6*z+phase+1.7*cos(7*x))
    const ridge = sin(7*x-4*z+phase)*cos(6*y+2*x)
    const d = 1-scar.dot(p)
    const fold = sin(2.83*x+2.41*z+phase)*cos(3.8*y-phase)
    let r = .9 + .10*fold + .068*ridge + .047*vein + .044*cos(13*x+9*y+5*z)
    for (const [dir,offset] of cuts) r = Math.min(r,offset/Math.max(.1,p.dot(dir)))
    r += .054*Math.exp(-((d-.136)**2)*450) - .17*Math.exp(-d*17)
    r = Math.min(1,r)
    position.setXYZ(i,x*r,y*r*(.695+.144*cos(phase)),z*r*(.872+.103*sin(phase)))
    const ice = Math.min(1, .026 + .38*r**5 + .18*ridge + .4*Math.max(0,vein)**5)
    color.copy(dark).lerp(frost,Math.max(0,ice)).toArray(rgb,i*3)
    uv.setXY(i,uv.getX(i)*16,uv.getY(i)*8)
  }
  geo.computeVertexNormals()
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position,i).normalize()
    n.fromBufferAttribute(normal,i).lerp(p,.13).normalize()
    normal.setXYZ(i,n.x,n.y,n.z)
  }
  geo.setAttribute('color',new T.BufferAttribute(rgb,3))
  geo.boundingSphere = new T.Sphere(new T.Vector3(),1)
  return geo
}

function iceField(T, paint, parent, state, rocks) {
  const rng = seedRandom(state.seed ^ 0x1ce), basalt = state.place === 'belt'
  const pose = new T.Object3D(), tint = new T.Color()
  const field = new T.Group()
  field.name = 'Shoals'
  parent.add(field)
  function batch(detail, count) {
    const mesh = new T.InstancedMesh(outcrop(T,rng,basalt,detail),paint.stone,count)
    field.add(mesh)
    return mesh
  }
  const bodies = Array.from({length:Math.min(4,rocks.length)}, () => batch(8, Math.ceil(rocks.length/4)))
  const splinters = batch(0,rocks.length*24)
  const spins = new Map()
  let j = 0
  for (const [i,e] of rocks.entries()) {
    spins.set(e.id,{ mesh:bodies[i%bodies.length], phase:rng()*tau, rate:(rng()-.5)*.012 })
    for (let k = 0; k < 24; k++) {
      const t = rng()*tau, d = e.r + 14 + rng()*219
      pose.position.fromArray(e.p)
      pose.position.x += cos(t)*d
      pose.position.y += (rng()-.5)*d*.86 + .2*sin(t)*d
      pose.position.z += sin(t)*d
      pose.rotation.set(rng()*tau,rng()*tau,rng()*tau)
      const r = 1.5 + rng()**3 * Math.min(20,e.r*.14)
      pose.scale.set(r,r*(.37+rng()*.66),r*(.5+rng()*.74))
      pose.updateMatrix()
      splinters.setMatrixAt(j,pose.matrix)
      splinters.setColorAt(j++,tint.setScalar(.56+rng()*.88))
    }
  }
  return function update(entities,time) {
    for (const mesh of bodies) mesh.count = 0
    for (const e of entities) {
      if (e.dead || e.kind !== 'rock') continue
      const { mesh,phase,rate } = spins.get(e.id)
      pose.position.fromArray(e.p)
      pose.rotation.set(phase*.7+time*rate,phase,phase*.47-time*rate*.3)
      pose.scale.setScalar(e.r)
      pose.updateMatrix()
      mesh.setMatrixAt(mesh.count++,pose.matrix)
    }
    for (const mesh of bodies) {
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
    }
  }
}

// Short exposure tracks: fixed samples of space wrap at the invisible outer
// edge. The tail follows the actual velocity, including lateral translation.
function parallax(T, paint, parent) {
  const rng = seedRandom(0x5c07)
  const count = 1200, span = 860
  const seed = Float32Array.from({length:count*4}, rng)
  const geo = new T.BufferGeometry()
  const pos = new T.BufferAttribute(new Float32Array(count*6),3).setUsage(T.DynamicDrawUsage)
  const rgb = new T.BufferAttribute(new Float32Array(count*6),3).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position',pos)
  geo.setAttribute('color',rgb)
  const motes = new T.LineSegments(geo,paint.flecks)
  motes.name = 'Ice and dust'
  motes.frustumCulled = false
  parent.add(motes)
  function wrap(offset) {
    return (offset - Math.floor(offset) - .5) * span
  }
  return function update(s) {
    const { p,v } = s.flight
    const n = s.place === 'rings' || s.place === 'belt' ? count : count/3
    const x0 = p[0]/span, y0 = p[1]/span, z0 = p[2]/span
    motes.position.fromArray(p)
    let k = 0
    for (let j = 0; j < n*4; j += 4) {
      const x = wrap(seed[j]-x0), y = wrap(seed[j+1]-y0), z = wrap(seed[j+2]-z0)
      const d = Math.sqrt(x*x+y*y+z*z)
      // Keep the chase eye, as well as the pilot's eye, inside the near fade.
      if (d <= 125 || d >= span/2) continue
      const a = Math.min(1,(d-125)/52,(span/2-d)/162) * (.085+.58*seed[j+3]**3)
      pos.setXYZ(k,x,y,z)
      rgb.setXYZ(k++,a*.79,a*.94,a)
      pos.setXYZ(k,x+.28+.015*v[0],y-.16+.015*v[1],z+.015*v[2])
      rgb.setXYZ(k++,a*.12,a*.21,a*.28)
    }
    geo.setDrawRange(0,k)
    pos.needsUpdate = rgb.needsUpdate = true
  }
}

function distressTaps(time) {
  const beat = (time%6)/.6
  return beat < 5 ? sin(beat*Math.PI)**6 : 0
}

function makeContact(T, paint, parent, e, s) {
  const finish = e.kind === 'derelict'
    ? {...paint,hull:paint.sable,steady:paint.breach,ping:paint.transfer}
    : paint
  const b = assembly(T,finish,parent,e.id)
  let moving, radius, animate
  switch (e.kind) {
    case 'derelict':
      moving = assembly(T,paint,b.node,'Free wreckage')
      researchShip(b,moving)
      animate = wreckSystems(T,paint,b.node,s.seed)
      radius = 144
      break
    case 'station':
      animate = portArt(T,paint,b,s)
      radius = 220
      break
    case 'beacon':
      if (e.id === 'relay') { relay(b); radius = 64 }
      else { jumpBeacon(b,s.place); radius = 96 }
      break
    case 'pod': lifeboat(b); radius = 11; break
    case 'buoy':
      if (e.id === 'site') { landingFix(b,s.place); radius = 64 }
      else if (e.id === 'stream') { animate = collectionPass(T,paint,b,s.seed); radius = 190 }
      else { buoy(b); radius = 24 }
      break
    case 'cache':
      if(e.id==='four'){lostFour(b);radius=13}
      else {recorder(b);radius=14}
      break
  }
  b.finish()
  moving?.finish()
  const node = b.node, rest = node.rotation.clone()
  return { node, update(contact, time, state) {
    node.visible = true
    node.position.fromArray(contact.p)
    node.scale.setScalar(contact.r / radius)
    if (contact.kind !== 'derelict') b.flash(contact.scanned ? paint.reply : paint.ping)
    animate?.(time,state,contact)
    switch (contact.kind) {
      case 'derelict':
        moving.node.rotation.x = time*.022
        node.rotation.z = rest.z + .054*sin(time*.034)
        break
      case 'beacon':
        if (contact.id === 'relay') {
          if (!contact.scanned) b.flash(paint.fault)
        } else node.rotation.z = time*.028
        break
      case 'pod':
        node.rotation.z = rest.z + .23*sin(time*.15)
        node.rotation.x = rest.x + .13*sin(time*.24)
        b.flash(paint.fault)
        break
      case 'buoy':
        if (contact.id === 'buoy') node.rotation.y = rest.y + time*.12
        break
      case 'cache':
        if(contact.id==='four'){
          node.rotation.z=rest.z+time*.048
          node.rotation.y=rest.y+.19*sin(time*.31)
        }else node.rotation.x=rest.x+time*.11
        break
    }
  } }
}

export function createWorld(THREE, group) {
  const paint = materials(THREE), slots = new Map()
  const local = new THREE.Group()
  local.name = 'Inertial contacts'
  group.add(local)
  const dust = parallax(THREE,paint,local)
  const objects = new THREE.Group()
  local.add(objects)
  let place, seed, ice, disposed = false

  function clear() {
    objects.traverse(n => {
      n.geometry?.dispose()
      if (n.isInstancedMesh) n.dispose()
    })
    objects.clear()
    slots.clear()
    ice = undefined
  }
  function update(s, dt) {
    if (disposed) return
    if (s.place !== place || s.seed !== seed) {
      clear()
      place = s.place
      seed = s.seed
      const rocks = s.entities.filter(e => e.kind === 'rock')
      if (rocks.length) ice = iceField(THREE,paint,objects,s,rocks)
    }
    local.visible = !s.landed && !s.nav?.jumping && place !== 'warp'
    if (!local.visible) return

    // Absolute simulation time makes pauses, checkpoint loads and retries
    // agree. No simulation references are held by the visual assemblies.
    const t = s.time ?? 0
    const flash = (.5+.5*cos(t*3.9))**8
    // The same five taps recur on the relay, broken collar and lifeboat.
    const distress = distressTaps(t)
    paint.ping.color.setRGB(1.7+5*flash,.59+3.2*flash,.14+.85*flash)
    paint.fault.color.setRGB(1.6+6*distress,.09+1.2*distress,.04+.4*distress)
    paint.reply.color.setRGB(.21,2.8,2.55)
    for (const { node } of slots.values()) node.visible = false
    for (const e of s.entities) {
      if (e.dead || e.kind === 'rock' || e.kind === 'drone') continue
      if (!slots.has(e.id)) slots.set(e.id,makeContact(THREE,paint,objects,e,s))
      slots.get(e.id).update(e,t,s)
    }
    ice?.(s.entities,t)
    dust(s)
  }
  function dispose() {
    if (disposed) return
    disposed = true
    clear()
    group.remove(local)
    local.traverse(n => n.geometry?.dispose())
    for (const item of Object.values(paint)) item.dispose()
  }
  return { update, dispose }
}
