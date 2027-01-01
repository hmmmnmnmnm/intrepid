import { add, clamp, cross, dot, len, mul, norm, seedRandom, sub } from './math.mjs'
import { edges, grit, soften, sunlight, weather } from './surface.mjs'

// Vesper. The shore controller walks on y=0. The three survey points are
// standing positions beside the instruments, clear of their solid footprints.
const stops = [
  ['mast', 'Recorder mast', -8.1, -69],
  ['fossil', 'Glass fossil', -18, -108],
  ['resonator', 'Resonator', 29, -121],
]
const footprints = [
  [-15.55,-71.35,-9.73,-67.3], // mast and field cases
  [-13.13,-72.7,-11.9,-71],    // rear stabiliser
  [-31.6,-126.4,-13.2,-113.7], // buried end of the coil
  [-24,-114,-14.9,-110.18],    // exposed section and optical bench
  [24.45,-129.8,33.55,-122.5], // sounding stones
]
const { sin, cos, PI } = Math, tau = 2 * PI
const X = [1,0,0], Y = [0,1,0], Z = [0,0,1], sides = [-1,1]
const slate = 0x3a3e40, black = 0x191a1b, steel = 0x6f7272, foil = 0x9b9a94
const chalk = 0xaaa28e, enamel = 0x93492a, yellow = 0xa97a34, brass = 0x82603f
const shale = 0x51463f, flint = 0x36383a, tar = 0x222120, bronze = 0x6e4f3a
const white = [2,1.82,1.5], amber = [3.5,1.12,.14], ice = [.34,1.72,2]
const tones = { mast: amber, fossil: white, resonator: ice, lift: [.28,1.3,1.6] }
const socketZ = -124.78

function centre(points) {
  return mul(points.reduce(add), 1 / points.length)
}
function between(a,b,t) {
  return add(a,mul(sub(b,a),t))
}

// Flat facets, hard paint edges and separate cut faces. Each finish is one
// indexed draw, including the small stencils, cable clips and instrument legs.
function batch(T, {alpha = false, scale = 0, dust = false} = {}) {
  const xyz = [], rgb = [], indices = [], coords = [], colours = new Map()
  function face(paint, points, inside, opacity, uv) {
    const base = xyz.length / 3, [a,b,c] = points
    const normal = cross(sub(b,a), sub(c,a))
    const flip = inside && dot(normal, sub(a,inside)) < 0
    if (!colours.has(paint)) colours.set(paint, Array.isArray(paint) ? paint : new T.Color(paint).toArray())
    const tint = colours.get(paint)
    if (uv) coords.push(...uv)
    // Choose one projection for the whole facet, including bent quads.
    if (scale) {
      const nx = Math.abs(normal[0]), ny = Math.abs(normal[1]), nz = Math.abs(normal[2])
      const side = nx > ny && nx > nz, top = ny >= nx && ny > nz
      for (const [x,y,z] of points) coords.push((side ? z : x)*scale,((top ? z : y)+x*.08)*scale)
    }
    for (let i = 0; i < points.length; i++) {
      xyz.push(...points[i])
      if (dust && points[i][1]<.3) {
        const amount = clamp(1-points[i][1]/.3,0,1)**2, shade = 1-.62*amount
        rgb.push(tint[0]*shade+.024*amount,tint[1]*shade+.009*amount,tint[2]*shade+.006*amount)
      } else rgb.push(...tint)
      if (alpha) rgb.push(opacity?.[i] ?? 1)
      if (i >= 2) indices.push(base, base + i - (flip ? 0 : 1), base + i - (flip ? 1 : 0))
    }
  }
  function loft(paint, rows, cleave = false) {
    const colour = typeof paint === 'function' ? paint : () => paint
    function cap(k, neighbour) {
      const rim = rows[k], c = centre(rim), inside = centre(rows[neighbour])
      if (!cleave && rim.length <= 12) return face(colour(k,-1),rim,inside)
      // Chipped edges on the exposed cross-section make it concave.
      for (let j = 0; j < rim.length; j++) face(colour(k,-1),[c,rim[j],rim[(j+1)%rim.length]],inside)
    }
    cap(0,1)
    for (let i = 0; i < rows.length - 1; i++) {
      const a = rows[i], b = rows[i+1]
      const inside = mul(add(centre(a), centre(b)), .5)
      for (let j = 0; j < a.length; j++) {
        const k = (j+1) % a.length
        const tint = colour(i,j)
        if (cleave) {
          face(tint,[a[j],a[k],b[k]],inside)
          face(tint,[a[j],b[k],b[j]],inside)
        } else face(tint,[a[j],a[k],b[k],b[j]],inside)
      }
    }
    cap(rows.length-1,rows.length-2)
  }
  function box(paint, p, width, height, depth, yaw = 0) {
    const x = mul([cos(yaw),0,-sin(yaw)], width/2), z = mul([sin(yaw),0,cos(yaw)], depth/2)
    loft(paint, sides.map(side => {
      const q = add(p, [0,side*height/2,0])
      return [sub(sub(q,x),z), add(sub(q,z),x), add(add(q,x),z), add(sub(q,x),z)]
    }))
  }
  function rod(paint, a, b, radius, tip = radius, count = 6) {
    const axis = norm(sub(b,a))
    const x = norm(cross(axis, Math.abs(axis[2]) > .94 ? X : Z)), z = cross(x,axis)
    const row = (p,r) => Array.from({ length: count }, (_,i) => {
      const t = i * tau / count
      return add(p, add(mul(x,r*cos(t)), mul(z,r*sin(t))))
    })
    loft(paint, [row(a,radius),row(b,tip)])
  }
  // Pressed housings have clipped corners and a light-catching return on
  // the face. p transforms local points into the instrument's frame.
  function panel(paint, p, u,h,v, width,height,depth, cut, lip = .014) {
    const row = (z,inset) => {
      const w = width/2-inset, b = height/2-inset, r = Math.min(cut-inset*.5,w*.93,b*.93)
      return [[-w,-b+r],[-w+r,-b],[w-r,-b],[w,-b+r],[w,b-r],[w-r,b],[-w+r,b],[-w,b-r]]
        .map(([x,y]) => p(u+x,h+y,v+z))
    }
    loft(paint,[row(-depth/2,0),row(depth/2-lip,0),row(depth/2,lip)])
  }
  function mount(root, name, material) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(xyz,3))
    g.setAttribute('color', new T.Float32BufferAttribute(rgb,alpha ? 4 : 3))
    g.setIndex(indices)
    if (!material.isMeshBasicMaterial) g.computeVertexNormals()
    if (coords.length) g.setAttribute('uv', new T.Float32BufferAttribute(coords,2))
    g.computeBoundingSphere()
    const mesh = new T.Mesh(g,material)
    mesh.name = name
    root.add(mesh)
    xyz.length = rgb.length = indices.length = coords.length = 0
    colours.clear()
    return mesh
  }
  return { face, loft, box, rod, panel, mount, get offset() { return rgb.length } }
}

function texture(T,name,pixels,w,h = w,format = T.RGBAFormat) {
  const map = new T.DataTexture(new Uint8Array(pixels.buffer),w,h,format)
  map.name = name
  if (w === h) map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}

function grain(n,random) {
  const values = Float32Array.from({length:n*n},random)
  return (u,v) => {
    const x = u*n, y = v*n, i = Math.floor(x), j = Math.floor(y)
    const a = i%n, b = (i+1)%n, c = (j%n)*n, d = ((j+1)%n)*n
    return (values[c+a]*(1-x+i)+values[c+b]*(x-i))*(1-y+j)
         + (values[d+a]*(1-x+i)+values[d+b]*(x-i))*(y-j)
  }
}

// Inclusions follow the folds in the glass but show through only where the
// weathered outer layer has worn thin. Pits on the alloy catch darker dust.
function finishes(T,random) {
  const size = 192, bytes = size*size*4
  const rock = new Uint8ClampedArray(bytes), light = new Uint8ClampedArray(bytes)
  const paint = new Uint8ClampedArray(bytes)
  const drift = grain(5,random), cloud = grain(16,random), grit = grain(63,random)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y*size+x)*4, u = x/size, v = y/size
      const a = drift(u,v), b = cloud(u,v), c = grit(u,v), dust = random()
      const fold = (v+.19*a+.041*b+.007*c)*tau
      const seam = Math.abs(sin(fold*3+u*tau+1.2*sin(v*tau)))
      const vein = Math.max(0,1-5*seam)
      const base = 126+62*a+73*b+36*c+30*dust+18*sin(28*fold)-86*vein
      rock.set([base,base+14,base+22,255],i)
      const lit = (172*vein+63*(1-seam)+18*c)*Math.max(0,a+b-.57)
      light.set([lit*.29,lit,lit*.92+9*b,255],i)
      const wear = 207+19*a+36*c+19*dust-128*Math.max(0,b+c-1.42)-(dust<.017 ? 92 : 0)
      paint.set([wear+3,wear,wear-5,255],i)
    }
  }
  // Broken, oblique scratches with an exposed metal lip, about 1–13 cm.
  for (let i = 0; i < 142; i++) {
    const a = (i%3 ? -.29 : 1.09)+.45*random(), n = 3+24*random()**2
    const x = size*random(), y = size*random()
    for (let j = 0; j < n; j++) {
      if (random() < .12) continue
      const u = Math.floor(x+j*cos(a)+size)%size, v = Math.floor(y+j*sin(a)+size)%size
      const k = (v*size+u)*4
      paint.set([116,103,98,255],k)
      paint.set([252,255,255,255],(k+4*size)%bytes)
    }
  }
  return [texture(T,'Wind-polished glass',rock,size),texture(T,'Buried inclusions',light,size),
    texture(T,'Scored powder coat',paint,size)]
}

// Pools of reflected work light on the shared ground.
function pool(layer, paint, x, z, rx, rz, strength, yaw = 0) {
  const centre = [x,.013,z]
  const edge = (t,r) => [x+r*(rx*cos(t)*cos(yaw)-rz*sin(t)*sin(yaw)),.013,
    z+r*(rx*cos(t)*sin(yaw)+rz*sin(t)*cos(yaw))]
  for (let i = 0; i < 18; i++) {
    const a = tau*i/18, b = tau*(i+1)/18
    layer.face(paint, [centre,edge(b,.53),edge(a,.53)], null, [strength,strength*.61,strength*.61])
    layer.face(paint, [edge(a,.53),edge(b,.53),edge(b,1),edge(a,1)], null, [strength*.61,strength*.61,0,0])
  }
}

// Vesper's ground is level and the sun is fixed. Project the static triangles
// once, outside the ship's shadow camera. Separate tiles keep the instrument
// shadows sharp without allocating a large texture for the whole play area.
function groundShadows(T,root,stone,kit,contacts) {
  const w = 640, h = 512, mask = new Uint8Array(w*h)
  // Three samples the green channel for alpha maps. RG8 keeps this atlas
  // at 640 KiB before mipmaps and leaves the colour to the contact mesh.
  const pixels = new Uint8Array(w*h*2), shade = batch(T,{alpha:true})
  function patch([u,v,width,height],x,z,rx,rz,strength,yaw = 0) {
    const at = (a,b) => [x+a*rx*cos(yaw)-b*rz*sin(yaw),.008,z+a*rx*sin(yaw)+b*rz*cos(yaw)]
    const l = u/w, r = (u+width)/w, f = v/h, b = (v+height)/h
    shade.face(0x170f22,[at(-1,-1),at(-1,1),at(1,1),at(1,-1)],null,
      [strength,strength,strength,strength],[l,f,l,b,r,b,r,f])
  }
  function project(g,tile,left,north,right,south,strength) {
    const [u,v,width,height] = tile
    const sx = width/(right-left), sz = height/(south-north)
    const p = g.attributes.position, indices = g.index.array
    const x = i => u+(p.getX(i)-Math.max(0,p.getY(i))*80/48-left)*sx
    const y = i => v+(p.getZ(i)+Math.max(0,p.getY(i))*55/48-north)*sz
    for (let i = 0; i < indices.length; i += 3) {
      let a = indices[i], b = indices[i+1], c = indices[i+2]
      if (Math.max(p.getY(a),p.getY(b),p.getY(c)) < .12) continue
      if (y(a)>y(b)) [a,b] = [b,a]
      if (y(b)>y(c)) [b,c] = [c,b]
      if (y(a)>y(b)) [a,b] = [b,a]
      const ya = y(a), yb = y(b), yc = y(c)
      if (yc < v || ya > v+height) continue
      const xa = x(a), xb = x(b), xc = x(c)
      for (let j = Math.max(v+3,Math.ceil(ya-.5)); j < v+height-3 && j+.5 < yc; j++) {
        const k = j+.5
        const s = xa+(xc-xa)*(k-ya)/(yc-ya)
        const t = k < yb ? xa+(xb-xa)*(k-ya)/(yb-ya) : xb+(xc-xb)*(k-yb)/(yc-yb)
        const start = Math.max(u+3,Math.ceil(Math.min(s,t)-.5))
        const end = Math.min(u+width-3,Math.ceil(Math.max(s,t)-.5))
        if (end > start) mask.fill(1,j*w+start,j*w+end)
      }
    }
    patch(tile,(left+right)/2,(north+south)/2,(right-left)/2,(south-north)/2,strength)
  }
  project(stone,[0,0,640,336],-121,-142,41,-45,.46)
  project(kit,[0,336,272,176],-35,-76,-7,-54,.55)
  project(kit,[272,336,160,112],-31,-116,-13,-104,.55)
  project(kit,[440,336,200,176],20,-132,36,-119,.55)
  // A soft penumbra for the projections and one reusable falloff for contact
  // under feet, skid plates and each length of armoured cable.
  for (let i = w; i < mask.length-w; i++) {
    pixels[2*i+1] = 127*mask[i]+32*(mask[i-1]+mask[i+1]+mask[i-w]+mask[i+w])
  }
  const spot = [320,448,64,64]
  for (let j = 0; j < 64; j++) {
    for (let i = 0; i < 64; i++) {
      const d = ((i-31.5)**2+(j-31.5)**2)/900
      pixels[((spot[1]+j)*w+spot[0]+i)*2+1] = 255*Math.max(0,1-d)**2
    }
  }
  for (const contact of contacts) patch(spot,...contact)
  const alphaMap = texture(T,'Vesper sunlight',pixels,w,h,T.RGFormat)
  const shadow = new T.MeshBasicMaterial({alphaMap,vertexColors:true,transparent:true,depthWrite:false})
  shade.mount(root,'Contact shadows',shadow).renderOrder = 1
  return shadow
}

// A broken, slightly twisted basalt prism. Its cross-section is deliberately
// irregular so the warm rim and the cold sky reflection split on separate faces.
function blade(b, foot, tip, radius, phase, paint = flint) {
  const axis = norm(sub(tip,foot))
  const u = norm(cross(axis, Math.abs(axis[2]) > .9 ? X : Z)), v = cross(axis,u)
  const rows = [[0,.81],[.22,1],[.8,.53],[1,.065]].map(([t,r]) => {
    const c = add(foot, mul(sub(tip,foot), t))
    return Array.from({ length: 6 }, (_,j) => {
      const a = phase + j*tau/6 + t*.24
      const w = radius * r * (j % 2 ? 1 : .82)
      return add(c, add(mul(u,w*cos(a)), mul(v,w*.72*sin(a))))
    })
  })
  b.loft((i,j) => j === 2 ? shale : j === 4 ? tar : paint, rows)
}

// A chambered organism fossilised in black glass. Follow its dorsal ridge
// from the buried tail up over the field and back through its own silhouette.
// The chamber walls roll about the spine as it recedes from the landing site.
function coil(t, across = 0, front = 0) {
  const a = -2.27 - 8.88*t, twist = .26*sin(12*t) - .11
  const width = 5.08 - 3.46*t
  const r = 29 - 23.4*t + width * (across*cos(twist) - front*sin(twist))
  const z = -120 - 15*t - 1.5*sin(8*t) + width * (front*cos(twist) + across*sin(twist))
  return [1 + r*cos(a), 20.65 + r*sin(a), z]
}

// Taper a vein along an actual triangle edge. The light stays in the plane of
// the cut, even on the oblique fracture faces seen through the coil.
function fissure(layer,colour,a,b,third,width,lift = .014,inside) {
  const n = norm(cross(sub(b,a),sub(third,a)))
  const facing = inside ? dot(n,sub(a,inside)) : n[2]
  const above = mul(n,facing < 0 ? -lift : lift)
  const points = [a,b,between(b,third,width*.18),between(a,third,width)]
  layer.face(colour,points.map(p => add(p,above)),sub(a,above))
}

function fossilSpine({ stone, glow, contacts, signal, random }) {
  // Only five faults run all the way through. The broken lips are cut on
  // different biases, with hanging flakes caught between the two faces.
  const runs = [[0,.083],[.093,.259],[.279,.445],[.457,.68],[.705,.839],[.869,1]]
  const section = [[-.94,-.29],[-.91,.28],[-.69,.6],[-.47,.82],[-.14,.9],[-.04,.99],
    [.08,.95],[.38,.87],[.7,.69],[.99,.15],[.87,-.45],[.44,-.83],[-.29,-.91]]
  const strata = [0x2a2826,0x3d3b39,0x555654,0x6a716e,0x3c4d52,0x40565c,0x566261,0x4a4c4b,
    0x35383a,0x3f3c39,0x62574c,0x594d43,0x443d38]
  for (const [i,[start,end]] of runs.entries()) {
    const count = Math.ceil((end-start)*(99-55*start))
    const rows = [], times = []
    for (let k = 0; k <= count; k++) {
      const f = (k + (k && k<count ? (random()-.5)*.54 : 0))/count
      const t = start+(end-start)*f
      times.push(t)
      const taper = 1-.91*Math.max(0,(t-.883)/.117)**1.4
      const bulk = .95+.072*sin(48*t)+.037*sin(106*t)
      const lean = .21*sin(31*t)+.12*cos(54*t)
      rows.push(section.map(([x,z],j) => {
        const tilt = .008*(x-.45*z)*cos(PI*(i+f))
        const chip = (k && k<count ? .002 : .004)*(random()-.5)
        const radius = taper*(bulk+.13*(random()-.5)+.047*sin(76*t+j))
        return coil(t+tilt+chip,(x+lean*z)*radius,z*radius)
      }))
    }
    stone.loft((k,j) => {
      if (j < 0) return random()<.23 ? 0x6d7a76 : 0x36474c
      if (j === 9 && random()<.42) return 0x74604f
      return strata[j]
    },rows,true)
    // On the torn ends the signal spreads into the exposed interior.
    for (const k of [0,count]) {
      if ((!k && !i) || (k && i===runs.length-1)) continue
      const rim = rows[k], c = centre(rim), inside = centre(rows[k ? k-1 : 1])
      signal('vein',() => {
        for (const j of [1,3,4,6,9,11]) {
          fissure(glow,[.15,1.02,1.21],rim[j],c,rim[j+1],j===4 ? .48 : .083,.026,inside)
        }
      },times[k])
    }
    for (let k = 0; k < count; k++) {
      const a = rows[k], b = rows[k+1]
      const t = (times[k]+times[k+1])/2
      // A fault forks across shallow terraces. The cracks vary from a
      // barely visible blue meniscus to a broad, opalescent exposed face.
      const j = sin(43*t)+.28*sin(228*t) > 0 ? 5 : 4
      const w = .08+.61*random()**2
      if (random()<.65) fissure(stone,random()<.5 ? bronze : 0x6d7674,a[j],b[j],b[j+1],w*.42)
      signal('vein',() => {
        fissure(glow,[.05,.6,.85],b[j],a[j],a[j-1],w,.025)
        if (w>.16) fissure(glow,[.48,2.1,2.4],b[j],a[j],a[j-1],w*.26,.041)
        if (random()<.43) {
          fissure(glow,[.13,1.32,1.34],a[j],b[j+1],b[j],.085,.029)
          fissure(glow,[.1,.85,1.04],b[j+1],b[j+2],a[j+1],.053,.029)
        }
        if (random()<.29) fissure(glow,[.23,.82,1.06],a[2],b[3],b[2],.055,.02)
      },t)
    }
    if (i === runs.length-1) continue
    const gap = runs[i+1][0]-end
    for (let j = 0; j < 9; j++) {
      const t = end+gap*random(), side = 2*random()-1, front = 1.6*random()-.7
      const scale = (.12+.65*random()**2)*(1-.57*t)
      blade(stone,coil(t,side,front),coil(t+.004,side+.38*scale,front+.28*scale),
        scale*.69,random()*tau,j%4 ? flint : 0x3f484a)
    }
  }
  // Unequal fans of thin cleaved vanes, swept back along the current.
  for (const [t,reach,n] of [[.107,2.14,4],[.166,1.49,2],[.218,2.39,6],[.303,1.57,2],
    [.361,1.96,4],[.475,1.48,2],[.759,1.39,3],[.934,1.62,2]]) {
    for (let i = 0; i < n; i++) {
      const u = t+i*.006, w = 1-.65*u, z = .95*random()-.34
      const length = (reach-.28*random())*(1-.41*i/n)
      blade(stone,coil(u,.58,z),coil(u-.015-.018*random(),length,z+.41*random()),
        w*(.52+1.03*random()),random()*tau,i%3 ? flint : 0x2f3436)
    }
  }
  contacts.push([-21,-118,13,8,.8])
  for (let i = 0; i < 23; i++) {
    const x = -30+random()*15, z = -124+8.6*random()
    blade(stone,[x,-.55,z],[x+random()*2-1,.3+random()**2*4,z-.8],
      .4+random()*.76,random()*tau,i%3 ? shale : flint)
  }
}

// The excavated cross-section repeats the skyline at hand scale. Aragonite
// walls curl between turns of the shell, dividing pockets of blue glass.
function sectionFace({ stone, glow, contacts, spill, scan, random, signal }) {
  const face = (a,r,z = 0) => [-19.5+1.83*r*cos(a),1.27+1.46*r*sin(a),-110.73+z]
  const back = [-19.5,1.27,-115]
  const edge = Array.from({length:39},(_,i) => .95+.15*random()+.06*sin(i*1.6))
  const cuts = [[1.69,-6.6],[1.27,-2.15],[1.16,-.55],[1.06,-.12],[.97,0]]
  const rings = cuts.map(([r,z],k) => edge.map((f,i) => face(i*tau/edge.length,
    r*f+(k===4 ? 0 : .078*random()),z-(k===4 ? 0 : .19*random()))))
  stone.loft((k,j) => j<0 ? 0x1c2e36 : k===3 ? (random()<.4 ? bronze : 0x826b60)
    : random()<.65 ? shale : 0x544349,rings,true)
  for (let i = 0; i < edge.length; i++) {
    const a = rings[4][i], b = rings[4][(i+1)%edge.length]
    const q = face((i+.56)*tau/edge.length,.57+.32*random(),.012)
    stone.face(i%3 ? 0x283c44 : 0x46545d,[a,b,q],back)
    if (random()<.5) fissure(stone,0xd6af7c,a,q,b,.08,.008)
  }
  const radius = t => .854*Math.max(.022,1-.82*t)**1.43*(1+.031*sin(36*t)+.019*cos(71*t))
  function shell(t,f,h) {
    const a = -.94+11.38*t+(.148+.036*sin(30*t))*sin(f*PI)
    const r = radius(t)*(1-f)+radius(t+tau/11.38)*f
    return face(a,r,.021+(1-.76*t)*h)
  }
  let t = 0
  for (let i = 0; i < 25; i++) {
    const end = i===24 ? 1 : ((i+1+.43*(random()-.5))/25)**1.24
    const nacre = [0xc49265,0xf2d2a5,0xa27052,0xdeb98b][i%4]
    const glass = [0x1e4550,0x35606a,0x34404b,0x354e58][Math.floor(random()*4)]
    const fractions = [0,.082,.4,.76,1]
    const rows = Array.from({length:4},(_,j) => fractions.map((f,k) =>
      shell(t+(end-t)*j/3,f,[.056,.039,.008,.032,.014][k]+.012*random())))
    for (let j = 0; j < 3; j++) {
      const a = rows[j], b = rows[j+1]
      for (let k = 0; k < 4; k++) {
        const c = k===0 ? nacre : k===3 ? 0x192933 : glass
        stone.face(c,[a[k],b[k],b[k+1]],back)
        stone.face(k===1 ? 0x4b696d : c,[a[k],b[k+1],a[k+1]],back)
      }
    }
    // Raised, branching growth sutures, with a moving reflection beneath.
    signal('wave',() => {
      for (let k = 0; k < 4; k++) {
        const a = rows[0][k], b = rows[0][k+1]
        fissure(stone,nacre,a,b,rows[1][k+1],.56,.005)
        fissure(glow,[.86,1.76,1.57],a,b,rows[1][k+1],.23,.011)
      }
      if (i%3) fissure(glow,[.27,1.02,1.29],rows[0][2],rows[1][3],rows[1][2],.18,.012)
      for (let j = 0; j < 3; j++)
        fissure(glow,[1.38,.8,.3],rows[j][1],rows[j+1][1],rows[j+1][2],.09,.008)
    },t)
    t = end
  }
  scan.box([.3,2.1,2.9],[-19.5,0,-110.575],3.96,.014,.024)
  scan.face([.09,.8,1.24],[[-21.46,-.28,-110.574],[-17.54,-.28,-110.574],
    [-17.54,0,-110.574],[-21.46,0,-110.574]],null,[0,0,.2,.2])
  for (const x of [-21.49,-17.51]) scan.box(ice,[x,0,-110.46],.17,.092,.054)
  contacts.push([-19.5,-111.7,4.45,2.7,.75])
  pool(spill,[1,.55,.23],-19.5,-110.2,2.6,1.74,.14)
}

// Loose spalls below the saw cut and the sounding stones. Keep every chip
// confined to the foot of the rock, well short of the standing positions.
function spalls({stone,contacts,random},x,z,rx,rz,count) {
  for (let i=0; i<count; i++) {
    const a = x+rx*(2*random()-1), b = z+rz*(2*random()-1)
    const r = .026+.116*random()**2, angle = random()*tau
    const p = (u,y,v) => [a+r*(u*cos(angle)-v*sin(angle)),r*y,b+r*(u*sin(angle)+v*cos(angle))]
    const lower = [p(-1,-.07,0),p(-.15,-.07,-.71),p(.75,-.07,-.43),p(.56,-.07,.74)]
    const top = p(.7*random()-.41,.23+.49*random(),.1)
    const chip = [shale,flint,0x716057,0x315361,0x534849][i%5]
    for (let j=0; j<4; j++) stone.face(chip,[lower[j],lower[(j+1)%4],top],[a,-.04,b])
    contacts.push([a-r*.38,b+r*.16,2*r,r*1.41,.84,angle])
  }
}

// A common field kit. Cut the lettering into the same batch as the lamps so
// the name and station number survive backlighting without a canvas or font.
const letters = {
  0:'10 30 41 45 36 16 05 01 10/05 41', 2:'01 10 30 41 42 05 06 46',
  3:'00 30 41 42 33 13/33 44 45 36 06', 4:'36 30 04 44',
  6:'30 20 02 05 16 36 45 44 33 03', 7:'00 40 16',
  A:'06 02 20 42 46/04 44', C:'40 10 01 05 16 46', E:'40 00 06 46/03 33',
  F:'40 00 06/03 33', I:'10 30/20 26/16 36', L:'00 06 46', M:'06 00 23 40 46',
  N:'06 00 46 40', O:'10 30 41 45 36 16 05 01 10',
  R:'06 00 30 41 42 33 03/23 46', S:'40 10 01 02 13 33 44 45 36 06', T:'00 40/20 26',
}

// Each point is a column and a row in a 5 by 7 stroke grid.
function stencil(b,p,paint,text,x,y,scale) {
  for (let i = 0; i < text.length; i++) {
    for (const path of letters[text[i]].split('/')) {
      const points = path.split(' ')
      for (let j = 1; j < points.length; j++) {
        const a = points[j-1], c = points[j]
        const [dx,dy] = mul(norm([c[0]-a[0],c[1]-a[1],0]),.394)
        const corner = (q,end,s) => p(
          x+(6*i+.5+Number(q[0])+end*dx-s*dy)*scale,
          y-(.5+Number(q[1])+end*dy+s*dx)*scale,.254)
        b.face(paint,[corner(a,-.72,1),corner(c,.72,1),corner(c,.72,-1),corner(a,-.72,-1)])
      }
    }
  }
}

// A few chips are wide enough to expose the bright metal under the coating.
// The smaller, higher-frequency scoring lives in the shared paint map.
function scuff({gear,random},p,x,y,z,w,h,n) {
  for (let i = 0; i < n; i++) {
    const a = x+w*random(), b = y+h*random()**2
    const l = .013+random()**2*.083, k = .004+.013*random(), r = (random()-.7)*l*.42
    gear.face(i%3 ? foil : slate,[p(a,b,z),p(a+l,b+r,z),p(a+.19*l,b+k,z)],p(a,b,z-.05))
  }
}

function instrument(field, index, x, z, yaw) {
  const { gear, glow, signal, contacts } = field
  const id = stops[index][0], tone = tones[id]
  const p = (u,h,v) => [x+u*cos(yaw)+v*sin(yaw),h,z-u*sin(yaw)+v*cos(yaw)]
  const box = (c,u,h,v,w,b,d) => gear.box(c,p(u,h,v),w,b,d,yaw)
  for (const s of sides) {
    const u = s*.59, foot = p(u,0,0)
    gear.rod(steel,p(u,.045,0),p(u,.54,0),.054)
    gear.rod(slate,p(u,.39,0),p(u,.81,0),.081)
    gear.rod(enamel,p(u,.38,0),p(u,.46,0),.087)
    gear.rod(black,p(u,.59,0),p(u,.64,0),.085)
    gear.rod(steel,p(u,.64,0),p(u*.54,.789,0),.027)
    gear.panel(steel,p,u,.079,0,.24,.081,.59,.029)
    for (const d of sides) {
      box(black,u,.032,d*.215,.26,.064,.19)
      gear.rod(black,p(u,.11,d*.23),p(u,.143,d*.23),.041)
    }
    contacts.push([foot[0],foot[2],.44,.72,.9,-yaw])
  }
  gear.panel(steel,p,0,1.27,0,1.72,1.01,.4,.107,.043)
  gear.panel(black,p,0,1.29,.195,1.66,.836,.065,.064)
  gear.panel(slate,p,0,1.29,.222,1.56,.752,.052,.044)
  gear.panel(0x080e17,p,.25,1.41,.242,.94,.343,.02,.038,.006)
  gear.panel(chalk,p,0,1.739,0,1.73,.098,.55,.036)
  gear.panel(steel,p,0,.825,.024,1.74,.106,.53,.041)
  box(enamel,-.797,1.27,.217,.047,.715,.065)
  for (const s of sides) {
    for (const h of [.953,1.611]) gear.rod(foil,p(s*.744,h,.243),p(s*.744,h,.259),.017)
    for (let i = 0; i < 6; i++) box(black,s*.856,1.35-i*.052,-.027,.02,.023,.205)
    box(slate,s*.709,1.737,.272,.065,.088,.038)
  }
  scuff(field,p,-.67,1.711,.278,1.18,.04,21)
  scuff(field,p,-.746,.799,.293,1.34,.043,12)
  // The field map reserves number 01 for the ship's lift.
  stencil(glow,p,[1.16,1.09,.9],'0'+(index+2),-.71,1.57,.037)
  stencil(glow,p,[.83,.92,.9],id.toUpperCase(),-.705,1.167,.026)
  // Each little scope repeats the signature the player will tune in the reader.
  if (id === 'resonator') {
    for (let i = 0; i < 5; i++) {
      const u = -.086+i*.17, h = i < 3 ? .095 : .212
      signal(i, () => glow.box(tone,p(u,1.32+h/2,.268),.052,h,.023,yaw))
    }
  } else {
    const peaks = id === 'mast' ? [.32,.45,.58] : [.39,.65]
    function trace(t,offset) {
      let h = 1.316 + offset
      for (const peak of peaks) {
        const d = (t-peak)/(id === 'mast' ? .019 : .081)
        h += .194*Math.exp(-d*d)
      }
      return p(-.18+.86*t,h,.266)
    }
    for (let i = 0; i < 48; i++) {
      const a = i/48, b = (i+1)/48
      glow.face(tone,[trace(a,0),trace(b,0),trace(b,.016),trace(a,.016)])
    }
  }
  for (let i = 0; i < 5; i++) box(i === 0 ? enamel : steel,-.086+i*.17,1.608,.245,.082,.022,.016)
  for (let i = 0; i < 9; i++) {
    const u = -.15+.1*i
    glow.face([.23,.3,.29],[p(u,1.264,.258),p(u+.008,1.264,.258),
      p(u+.008,1.285,.258),p(u,1.285,.258)])
  }
  signal(id, () => glow.box(tone,p(0,1.79,.04),1.26,.032,.31,yaw))
  contacts.push([x,z,1.73,.93,.48,-yaw])
}

function caseBox(field, x, z) {
  const { gear, contacts } = field
  const p = (u,h,v) => [x+u,h,z+v]
  gear.panel(slate,p,0,.305,0,1.14,.56,.71,.083,.03)
  gear.panel(black,p,0,.537,0,1.16,.049,.735,.02)
  gear.panel(enamel,p,0,.62,0,1.19,.137,.76,.042,.023)
  gear.panel(black,p,0,.335,.361,.41,.144,.034,.028,.009)
  gear.rod(steel,p(-.178,.355,.394),p(.178,.355,.394),.024)
  gear.rod(black,p(-.118,.355,.394),p(.118,.355,.394),.032)
  for (const s of sides) {
    gear.panel(black,p,s*.51,.34,0,.088,.68,.78,.031)
    gear.panel(foil,p,s*.36,.519,.376,.099,.168,.054,.021)
    gear.box(black,p(s*.36,.51,.406),.062,.072,.017)
    gear.box(steel,p(s*.36,.689,0),.09,.044,.68)
    for (let j=0; j<4; j++) gear.box(black,p(s*.573,.22+.063*j,0),.027,.029,.425)
  }
  scuff(field,p,-.422,.585,.383,.75,.066,17)
  contacts.push([x,z,1.23,.889,.93])
}

// The weather dish has seized with one sector torn away. Only the stripped
// signal lead below it still moves, tugging against the insulation at each tap.
function weatherStation({ gear, glow, lead, contacts }) {
  const hub = [-12.31,8.17,-69.38], axis = norm([.55,.29,.84])
  const right = norm(cross(Y,axis)), up = cross(axis,right)
  const at = d => add(hub,mul(axis,d))
  const rim = (a,r=1) => add(at(.47*r*r),add(mul(right,1.74*r*cos(a)),mul(up,1.74*r*sin(a))))
  gear.rod(slate,at(-.83),at(.07),.42,.24,12)
  gear.rod(enamel,at(-.34),at(-.21),.45,.45,12)
  for (let i = 0; i < 24; i++) {
    const a = tau*i/24, b = tau*(i+1)/24
    for (let j = 0; j < 4; j++) {
      if (i === 9 && j > 0) continue
      const r = .12+j*.22
      const panel = [rim(a,r),rim(a,r+.22),rim(b-.007,r+.22),rim(b-.007,r)]
      gear.face(i%6 ? (j===3 ? 0x8d877a : chalk) : foil,panel)
      gear.face(slate,panel.reverse())
    }
    if (i !== 9) gear.rod(i%6 === 0 ? enamel : black,rim(a),rim(b),.055)
    if (i%4 === 0) gear.rod(black,rim(a,.14),rim(a,.975),.015)
    if (i%8 === 0) gear.rod(steel,rim(a,.97),at(1.28),.041)
  }
  gear.rod(black,at(1.1),at(1.44),.19,.11,10)
  gear.rod(yellow,at(1.29),at(1.4),.159,.148,10)
  gear.box(black,[-12.67,3.06,-69.49],.71,.54,.12)
  stencil(glow,(x,y,z) => [-12.67+x,y,-69.67+z],[.85,.75,.58],'06',-.26,3.22,.047)
  contacts.push([-12.52,-69.91,1.7,1.94,.59])
  const point = t => [-12.44+1.43*t*t+.27*sin(PI*t),5.31-3.78*t,-69.72+.3*t+.38*sin(PI*t)]
  for (let i = 0; i < 20; i++) {
    const a = point(i/20), b = point((i+1)/20)
    if (i >= 11 && i < 15) {
      for (const s of [-1,0,1]) {
        const strand = p => add(p,[.027*s,0,.036*s])
        lead.rod(s ? 0xa5653c : brass,strand(a),strand(b),.017)
      }
    } else {
      const collar = i === 10 || i === 15
      lead.rod(collar ? yellow : black,a,b,collar ? .077 : .059)
    }
  }
}

function mast(field) {
  const { gear, glow, contacts, spill, signal } = field
  const x = -12.67, z = -70
  const p = (y,r = 0,a = 0) => [x+r*cos(a),y,z+r*sin(a)]
  const post = (paint,y,h,r,tip = r) => gear.rod(paint,p(y),p(y+h),r,tip,12)
  // Three outriggers, screw jacks, and a telescopic triangular lattice.
  for (let j = 0; j < 3; j++) {
    const a = .61 + j*tau/3
    const foot = p(0,2.23,a)
    contacts.push([foot[0],foot[2],.67,.64,.94])
    gear.rod(black,foot,p(.094,2.23,a),.31,.26,8)
    gear.rod(steel,p(.094,2.23,a),p(.16,2.23,a),.265,.173,8)
    gear.rod(steel,p(.12,2.23,a),p(.71,2.23,a),.1)
    gear.rod(slate,p(.34,2.23,a),p(.41,2.23,a),.126)
    const bottom = p(.55,2.23,a), top = p(3.18,.23,a)
    const axis = norm(sub(top,bottom)), u = norm(cross(axis,Z)), v = cross(u,axis)
    const at = f => between(bottom,top,f)
    gear.rod(chalk,bottom,top,.138,.1)
    gear.rod(enamel,at(-.02),at(.209),.162,.162)
    gear.rod(slate,at(.204),at(.229),.169)
    gear.rod(steel,at(.229),at(.251),.162,.141)
    gear.rod(slate,at(.62),at(.664),.144)
    gear.rod(yellow,at(.629),at(.648),.146)
    gear.rod(steel,at(.85),top,.123)
    const surface = (x,h,d) => add(add(bottom,mul(axis,h)),add(mul(u,x),mul(v,d)))
    scuff(field,surface,-.076,.035,.143,.085,.568,29)
    scuff(field,surface,-.07,.833,.114,.075,.345,10)
    gear.rod(slate,p(.59,2.23,a),p(.95,.22,a),.06)
    gear.rod(steel,p(2.94,.39,a),p(8.24,.19,a),.062)
    for (let i = 0; i < 7; i++) {
      const r = .39 - .2*i/7, y = 2.94 + i*.757
      gear.rod(i%2 ? chalk : steel,p(y,r,a),p(y+.757,r-.2/7,a+tau/3),.029)
    }
  }
  post(slate,.12,2.96,.29,.22)
  post(steel,.94,.57,.39)
  post(black,.906,.085,.412)
  post(brass,1.427,.079,.412)
  post(steel,2.69,.135,.425,.529)
  post(black,2.78,.52,.52)
  post(enamel,3.18,.22,.56)
  post(slate,3.35,4.8,.116)
  post(chalk,5.09,.57,.405,.38)
  post(enamel,5.64,.19,.4)
  post(black,8.06,.37,.39)
  post(chalk,8.25,2.75,.103,.055)
  post(slate,10.85,.24,.14)
  signal('mast', () => glow.rod(amber,p(11.07),p(11.38),.121,.078,10))

  weatherStation(field)
  // Split swallowtail in the prevailing wind, sewn stripe through both faces.
  const cloth = (u,v) => [x-.12-2.81*u,10.56-.86*v-.37*u+.11*sin(u*8),z+.23*sin(9*u)-.22*u]
  for (let i = 0; i < 12; i++) {
    const l = i/12, r = (i+1)/12
    for (const s of [0,1]) {
      const edge = t => .5 + (s-.5)*Math.max(0,(t-.71)*3.4)
      const points = [cloth(l,s),cloth(r,s),cloth(r,edge(r)),cloth(l,edge(l))]
      const paint = i === 1 || i === 8 ? chalk : enamel
      gear.face(paint,points)
      gear.face(paint,points.reverse())
    }
  }
  // Hinged battery panel, individual strings and a spare cable reel.
  gear.box(slate,[-14.67,1.23,-70.9],1.36,2.15,.14)
  gear.box(0x171f29,[-14.67,1.23,-70.8],1.25,2.03,.09)
  for (let j = -3; j <= 3; j++) gear.box(steel,[-14.67,1.23+j*.29,-70.744],1.25,.019,.022)
  for (let j = -1; j <= 1; j++) gear.box(brass,[-14.67+j*.31,1.23,-70.739],.018,2.03,.024)
  for (const s of sides) gear.box(steel,[-14.67+s*.51,.225,-70.9],.085,.45,.45)
  const reel = (u,h,v) => [-12.9+u,.46+h,-68.3+v]
  gear.rod(black,reel(0,0,-.6),reel(0,0,0),.382,.382,12)
  for (let i=1; i<=6; i++) {
    const d = -.59+i*.078
    gear.rod(0x283442,reel(0,0,d),reel(0,0,d+.054),.4,.397,12)
  }
  for (const d of [-.6,0]) gear.rod(enamel,reel(0,0,d),reel(0,0,d+.055),.46,.46,16)
  gear.rod(slate,reel(0,0,.05),reel(0,0,.069),.397,.389,16)
  gear.rod(enamel,reel(0,0,.069),reel(0,0,.087),.172,.142,12)
  gear.rod(black,reel(0,0,.087),reel(0,0,.099),.096,.092,10)
  for (let i = 0; i < 6; i++) {
    const a = tau*i/6
    gear.rod(steel,reel(.152*cos(a),.152*sin(a),.067),reel(.396*cos(a),.396*sin(a),.067),.025)
  }
  contacts.push([-12.9,-68.55,.71,.805,.89])
  instrument(field,0,-10.65,-69.72,.97)
  caseBox(field,-11.33,-67.93)
  contacts.push([x,z,3.85,3.1,.44])
  pool(spill,[1,.41,.1],-10.09,-69.3,1.9,1.1,.125,-.76)
}

function opticalBench(field) {
  const { gear, glow, signal, contacts } = field
  const rig = (u,h,v) => [-19.5+u,h,-110.65+v]
  for (const side of sides) {
    const x = -19.5+side*1.99
    gear.box(black,[x,.076,-110.64],.39,.15,.5)
    contacts.push([x,-110.64,.53,.615,.9])
    gear.rod(steel,[x,.145,-110.64],[x,.243,-110.64],.152,.121,8)
    gear.box(slate,[x,1.48,-110.64],.138,2.92,.14)
    gear.rod(steel,[x,.07,-112.72],[x,2.22,-110.66],.056)
    for (let i = 0; i < 13; i++) {
      gear.box(i%2 ? enamel : chalk,[x,.32+i*.2,-110.55],.138,.2,.05)
      gear.box(black,[x-side*.04,.38+i*.2,-110.516],.06,.019,.027)
    }
    gear.panel(yellow,rig,side*1.99,2.94,0,.26,.29,.34,.053)
    gear.panel(black,rig,side*1.99,2.94,.166,.203,.209,.037,.041,.01)
    glow.box(white,[x,2.94,-110.465],.12,.14,.045)
  }
  gear.box(slate,[-19.5,2.9,-110.65],3.97,.115,.146)
  gear.panel(black,rig,0,2.97,.04,2.08,.24,.44,.072)
  gear.panel(steel,rig,0,2.982,.257,1.86,.121,.052,.037)
  for (let i=0; i<12; i++) gear.box(slate,rig(-.779+.141*i,2.982,.29),.095,.054,.016)
  signal('fossil', () => glow.box(white,[-19.5,2.84,-110.48],1.92,.045,.18))
  caseBox(field,-23.08,-111.9)
  instrument(field,1,-15.94,-111.01,.04)
}

// The survey cell fits the open case below the resonator. The divots cut
// through the paint on the lid are a physical copy of the short/long clue.
function fieldCase(field) {
  const { gear, glow, contacts, signal, cell } = field
  const x = 29.45, z = -123.1
  const p = (u,h,v) => [x+u,h,z+v]
  gear.panel(slate,p,0,.29,0,1.36,.56,.64,.089,.038)
  gear.panel(black,p,0,.459,0,1.47,.108,.716,.036)
  gear.panel(enamel,p,0,.6,0,1.55,.24,.78,.07,.032)
  gear.panel(black,p,0,.724,0,1.38,.035,.66,.014,.006)
  gear.panel(enamel,p,0,1.05,-.33,1.55,.76,.13,.087,.026)
  gear.panel(slate,p,0,1.05,-.254,1.42,.61,.055,.064)
  gear.panel(black,p,.16,1.12,-.214,1.02,.22,.035,.04,.011)
  gear.panel(black,p,0,.583,.383,.529,.135,.04,.031)
  gear.rod(steel,p(-.235,.593,.427),p(.235,.593,.427),.027)
  gear.rod(slate,p(-.153,.593,.427),p(.153,.593,.427),.042)
  stencil(glow,(u,h,v) => p(u,h,v-.47),[1.2,.98,.65],'27',-.65,1.2,.022)
  stencil(glow,(u,h,v) => p(u,h,v-.47),[.76,.85,.82],'NACRE',-.297,1.334,.012)
  scuff(field,p,-.542,1.373,-.262,1.098,.04,26)
  scuff(field,p,-.663,.523,.393,1.21,.137,32)
  scuff(field,p,.096,1.264,-.222,.448,.039,14)
  for (const s of sides) {
    gear.panel(foil,p,s*.625,.62,.392,.105,.18,.045,.015)
    gear.box(black,p(s*.625,.603,.419),.06,.085,.02)
    gear.panel(black,p,s*.686,.28,0,.083,.56,.69,.031)
    gear.rod(steel,p(s*.638,1.29,-.233),p(s*.638,1.29,-.216),.021)
    gear.rod(steel,p(s*.613,.744,-.226),p(s*.383,.744,-.226),.044)
    gear.panel(steel,p,s*.509,.751,0,.217,.059,.357,.023)
    for (let j=0;j<4;j++) gear.box(black,p(s*.509,.78,.098-j*.066),.14,.03,.033)
    gear.box(steel,p(s*.33,.777,.025),.082,.112,.46)
    gear.box(brass,p(s*.28,.773,.025),.028,.082,.32)
    gear.rod(black,p(s*.69,.675,.21),p(s*.69,1.13,-.24),.024)
    gear.rod(steel,p(s*.69,.675,.21),p(s*.69,.857,.03),.031)
    for (let i=0; i<3; i++) gear.box(black,p(s*(.272+i*.111),.251,.327),.057,.21,.032)
  }
  let left = -.29
  for (let i = 0; i < 5; i++) {
    const w = i < 3 ? .07 : .205
    const u = left+w/2
    gear.box(foil,p(u,1.12,-.191),w+.018,.061,.017)
    signal(i, () => glow.box(amber,p(u,1.12,-.18),w,.031,.012))
    left += w+.063
  }
  for (let i = -2; i <= 2; i++) gear.box(brass,p(i*.087,.758,-.11),.032,.053,.133)
  cell.panel(chalk,p,0,.851,.03,.53,.215,.36,.039)
  cell.box(black,p(0,.967,.03),.39,.04,.266)
  cell.box(enamel,p(0,.997,.03),.28,.039,.081)
  for (const s of sides) cell.box(brass,p(s*.214,.947,.03),.058,.044,.38)
  contacts.push([x,z,1.34,.86,.98])
}

function resonator(field) {
  const { stone, glow, contacts, spill, signal, suspended, core, random } = field
  // Five lengths of sounding glass. Each pulse runs up one fork and catches
  // in the splinter above the hollow where the matching material is missing.
  const heights = [9.4,13.8,10.3,15.2,8.7]
  for (let i = 0; i < 5; i++) {
    const a = PI + i*PI/4, x = 29+2.51*cos(a), z = -125.28+3.24*sin(a)
    const h = heights[i]
    const rows = [[-.06,.98],[.15,.8],[.41,.7],[.67,.56],[.83,.39],[.94,.28],[1,.024]]
      .map(([t,w]) => {
        // Hold the roots inboard of the walkable edge until above a visor.
        const flare = (1.35*sin(t*PI)+.63*t)*cos(a)*(t<.5 ? .86 : 1)
        const point = [x+flare+.21*sin(t*13+i),h*t,z+.37*sin(4*t+i)-.72*t]
        return Array.from({length:8},(_,k) => {
          const q = k*tau/8+.37*sin(6*t+i), r = w*(.68+.55*random())
          return add(point,[r*sin(q),w*(.66*random()-.3),r*cos(q)])
        })
      })
    stone.loft((j,k) => k===0 || k===7 ? 0x222d31 : j===5 ? 0x475152 : k%3 ? flint : shale,rows,true)
    signal(i,() => {
      for (let j=0; j<rows.length-1; j++) {
        const a = rows[j], b = rows[j+1]
        fissure(glow,[.12,1.67,2.16],a[0],b[0],b[1],.18+.41*random(),.008)
        fissure(glow,ice,b[0],a[0],a[7],.139,.009)
        if ((j+i)%2) fissure(glow,[.22,1.69,1.7],a[0],b[1],b[0],.074,.011)
      }
    })
    contacts.push([x,z,1.7,1.49,.86])
  }
  for (let i = 0; i < 15; i++) {
    const a = PI*(.9+1.2*i/14), r = 1.67+random()*.69
    const x = 29+r*cos(a), z = -126+r*sin(a)
    blade(stone,[x,-.32,z],[x+.47*cos(a),.48+random()*.98,z+.26*sin(a)],.37+random()*.28,a)
  }
  const centre = [29,.04,socketZ]
  const rim = Array.from({length:17},(_,i) => {
    const a = tau*i/17, r = .62+.41*random()
    return [29+r*sin(a),.28+.41*random(),socketZ+r*.83*cos(a)]
  })
  for (const [i,a] of rim.entries()) {
    const b = rim[(i+1)%rim.length]
    const ground = q => [29+1.33*(q[0]-29),-.045,socketZ+1.24*(q[2]-socketZ)]
    stone.face(i%3 ? flint : 0x2a3335,[ground(a),ground(b),b,a],centre)
    stone.face(0x26363b,[a,b,centre],[29,-1,socketZ])
    fissure(glow,[.1,1.57,2.03],centre,a,b,.16+random()*.57,.008,[29,-1,socketZ])
  }
  contacts.push([29,socketZ,2.1,1.59,.93])

  const origin = [0,0,0]
  const rings = [[-1.85,.018,-.11],[-.74,.54,-.16],[-.37,.61,-.07],[.23,.73,.09],
    [.72,.54,.01],[1.49,.32,-.08],[2.27,.018,.18]]
    .map(([y,r,x]) => Array.from({length:7},(_,i) => {
      const a = i*tau/7+y*.27, w = (.72+.52*random())*r
      return [x+w*sin(a),y+(random()-.5)*r*.71,w*cos(a)]
    }))
  suspended.loft((j,k) => [0x26353a,0x4d6063,0x1a2024,0x202a2e,0x3f5256][(j+k+1)%5],rings,true)
  for (let j=0; j<rings.length-1; j++) {
    const a = rings[j], b = rings[j+1]
    for (let k=0; k<7; k++) {
      const q = (k+1)%7
      if (random()<.75) {
        fissure(core,[.08,1.1,1.52],a[k],b[k],b[q],.27+random()*.35,.004,origin)
        fissure(core,ice,a[k],b[k],b[q],.11,.009,origin)
      }
      if ((j+k)%3===1) fissure(core,[.57,2.62,2.2],a[k],b[q],a[q],.074,.006,origin)
    }
  }
  for (let i=0; i<11; i++) {
    const a = tau*i/11, r = 1.01+random()*.27, s = .11+.57*random()**2
    const p = [r*sin(a),.86*sin(2*a),r*cos(a)]
    blade(suspended,add(p,[0,-s*.46,0]),add(p,[.13*sin(a),s,.11*cos(a)]),s*.27,a)
    core.rod(white,add(p,[0,-s*.48,0]),add(p,[0,-s*.38,0]),s*.066,s*.03,4)
  }
  contacts.push([29,-126,5.1,4.7,.64])
  pool(spill,[.09,1,1.36],29,-124.49,2.49,2.1,.2)
  instrument(field,2,26.64,-123.55,.52)
  fieldCase(field)
  caseBox(field,31.88,-123.53)
}

// Armoured signal cable laid in four runs from the lift. The low saddles
// double as directional lamps. They are flush enough to walk straight over.
function trail({ gear, glow, signal, contacts }, from, to, source, destination) {
  const ray = sub(to,from), distance = len(ray), forward = norm(ray)
  const side = [forward[2],0,-forward[0]]
  const angle = Math.atan2(forward[2],forward[0])
  function point(t) {
    const bend = sin(PI*t)*(.74+.25*sin(t*11)+.17*sin(t*23))
    return add(add(from,mul(ray,t)),mul(side,-bend))
  }
  const count = Math.ceil(distance/5.8)
  const steps = Math.max(27,Math.ceil(distance/1.28))
  const cable = Array.from({length:steps+1},(_,i) => {
    const a = point(i/steps)
    if (i) {
      const b = point((i-1)/steps), c = between(a,b,.5), d = sub(a,b)
      contacts.push([c[0]-.018,c[2]+.012,len(d)*.94,.125,.65,Math.atan2(d[2],d[0])])
    }
    return [[-.027,-.031],[-.027,.006],[0,.026],[.027,.006],[.027,-.031]]
      .map(([x,y]) => add(add(a,mul(side,x)),[0,y,0]))
  })
  gear.loft(black,cable)
  for (let i = 0; i < count; i++) {
    const t = (i+.5)/count, p = point(t)
    const at = (u,v,h) => add(add(add(p,mul(side,u)),mul(forward,v)),[0,h,0])
    const edge = [[-.15,-.3],[.15,-.3],[.249,-.18],[.249,.18],[.15,.3],[-.15,.3],[-.249,.18],[-.249,-.18]]
    gear.loft((i,j) => j<0 ? black : steel,[-.032,.036].map(h =>
      edge.map(([x,z]) => at(x*(h>0 ? .86 : 1),z,h))))
    for (const s of sides) gear.face(brass,[at(.17*s,-.166,.04),at(.207*s,-.143,.04),
      at(.207*s,.143,.04),at(.17*s,.166,.04)],p)
    contacts.push([p[0]-.03,p[2]+.019,.59,.46,.77,angle])
    // Paired arrows let a manual map selection reverse the light sequence.
    for (const d of sides) {
      const id = d === 1 ? destination : source
      signal(id, () => {
        // A raised lens keeps the arrow visible at a grazing angle from the
        // lift, when a flat decal would be less than a pixel high.
        for (const s of sides) glow.loft(tones[id],[.035,.067].map(h =>
          [at(0,d*.262,h),at(s*.15,d*.105,h),at(s*.15,d*.014,h),at(0,d*.149,h)]))
      },d === 1 ? t : 1-t)
    }
  }
}

function paths(field) {
  const lift = [0,.032,-46.45]
  let prev = lift, source = 'lift'
  for (const [id,,x,z] of stops) {
    const p = [x,.032,z]
    trail(field,prev,p,source,id)
    prev = p
    source = id
    field.gear.rod(brass,[x,0,z],[x,.063,z],.133,.098,8)
    field.gear.rod(slate,[x,.06,z],[x,.078,z],.076,.068,8)
    // Three brass survey nails mark the safe standing position.
    for (let i = 0; i < 3; i++) {
      const a = (i+.25)*tau/3, q = [x+.86*cos(a),.045,z+.86*sin(a)]
      field.gear.rod(steel,add(q,[0,-.05,0]),q,.137,.108,8)
      field.contacts.push([q[0],q[2],.256,.276,.86])
      field.signal(id, () => field.glow.rod(tones[id],q,add(q,[0,.026,0]),.082,.084,8))
    }
  }
  trail(field,prev,lift,source,'lift')
}

export function createFieldsite(T, group, place, seed) {
  const root = new T.Group(), crystal = new T.Group()
  root.name = 'Vesper • Glass beds'
  crystal.name = 'Suspended resonator'
  root.add(crystal)
  const random = seedRandom(seed ^ 0xfee1d)
  const signals = [], glow = batch(T)
  function signal(key, draw, path) {
    const start = glow.offset
    draw()
    signals.push({ key, start, end: glow.offset, path })
  }
  const field = {
    random, signal, glow, contacts:[], spill:batch(T,{alpha:true}), scan:batch(T,{alpha:true}),
    gear:batch(T,{scale:1,dust:true}), lead:batch(T,{scale:1}), cell:batch(T,{scale:1}),
    stone:batch(T,{scale:.248}), suspended:batch(T,{scale:.61}), core:batch(T),
  }
  fossilSpine(field)
  sectionFace(field)
  mast(field)
  opticalBench(field)
  resonator(field)
  paths(field)
  spalls(field,-19.5,-110.404,1.735,.117,29)
  spalls(field,30.93,-124.69,.612,.48,17)
  spalls(field,27.62,-124.73,.42,.429,11)

  const [map, inclusions, wear] = finishes(T,random)
  const glass = new T.MeshStandardMaterial({
    vertexColors:true, roughness:.36, roughnessMap:map, metalness:0, map, bumpMap:map, bumpScale:.05,
    emissive:0x3a8791, emissiveMap:inclusions,
  })
  const paint = new T.MeshStandardMaterial({
    vertexColors:true, roughness:.66, metalness:.06, map:wear, roughnessMap:wear, bumpMap:wear, bumpScale:.008,
  })
  const lamp = new T.MeshBasicMaterial({ vertexColors:true })
  const shimmer = new T.MeshBasicMaterial({ vertexColors:true })
  const poolLight = new T.MeshBasicMaterial({
    vertexColors:true, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
  })
  const stone = field.stone.mount(root,'Vitrified chambers',glass)
  const kit = field.gear.mount(root,'Surface survey kit',paint)
  const lead = field.lead.mount(root,'Exposed copper lead',paint)
  const wire = lead.geometry.attributes.position.setUsage(T.DynamicDrawUsage)
  const rest = wire.array.slice()
  const flex = Float32Array.from({ length:wire.count }, (_,i) =>
    sin(PI*clamp((wire.getY(i)-1.53)/3.78,0,1)))
  lead.geometry.boundingSphere.radius += .16
  const cell = field.cell.mount(root,'Seated survey cell',paint)
  const scan = field.scan.mount(root,'Section scanner',poolLight)
  // The resonator spins in its own frame, clear of the static solar map.
  const floating = glass.clone()
  const hung = field.suspended.mount(crystal,'Suspended glass',floating)
  // Light escapes along hairline faults in the glass, not as neon piping.
  const faults = field.core.mount(crystal,'Resonator veins',shimmer).geometry.attributes.color
  for (let i=0; i<faults.array.length; i++) faults.array[i] *= .46
  // Merge only the shallowest joints so the coil keeps its cleavage. Rods and dish facets lose their six-sided silhouettes too.
  soften(T,stone.geometry,.9)
  soften(T,hung.geometry,.9)
  for (const mesh of [kit,lead,cell]) edges(T,soften(T,mesh.geometry,.46))
  const surface = grit(T), sun = sunlight(T,[stone,kit],[-136,-158,58,-38])
  const soil = 0x86492c
  weather(T,glass,{ grit:surface,sun,finish:'vitrified',soil,dust:.72,splash:.85,relief:1.15 })
  weather(T,paint,{ grit:surface,sun,soil,wear:.23,grime:.55,dust:.66,splash:.34,edge:.016 })
  weather(T,floating,{ grit:surface,finish:'vitrified',soil,dust:.18,splash:0,relief:.6 })
  const shadow = groundShadows(T,root,stone.geometry,kit.geometry,field.contacts)
  field.spill.mount(root,'Reflected work lights',poolLight).renderOrder = 2
  const lights = glow.mount(root,'Survey lamps and inclusions',lamp)
  const colors = lights.geometry.attributes.color.setUsage(T.DynamicDrawUsage)
  const basis = colors.array.slice()
  const pulses = new Float32Array(5)
  const tapAt = [.54,1.17,1.8,2.67,3.87]
  group.add(root)

  let time = 0, disposed = false, known, answered = -Infinity, origin = 0
  function update(s, dt = 0) {
    if (disposed) return
    if (!s.paused) time += dt
    const found = s.evidence?.found ?? {}
    const next = s.shore?.mark || s.evidence?.next || s.shore?.next || stops.find(([id]) => !found[id])?.[0] || 'lift'
    // On the first frame, adopt any readings restored with the save. Only a
    // new discovery sends a slow wave out from the corresponding fault.
    const readings = (found.mast ? 1 : 0)|(found.fossil ? 2 : 0)|(found.resonator ? 4 : 0)
    if (s.evidence && !s.paused) {
      const fresh = readings & ~known
      if (known !== undefined && fresh) {
        answered = time
        origin = fresh & 4 ? .55 : fresh & 2 ? .015 : .071
      } else if (known & ~readings) answered = -Infinity
      known = readings
    }
    const age = time-answered, rise = clamp(age/.48,0,1)
    const attack = rise*rise*(3-2*rise)
    const answer = attack*Math.exp(-((age-1.55)**2)*.81)
    const phase = time % 8.6
    let tap = 0
    for (let i = 0; i < 5; i++) {
      const delay = phase-tapAt[i]
      pulses[i] = Math.exp(-delay*delay*(i < 3 ? 29 : 6.1))
      tap += pulses[i]
    }
    const tug = tap*(.089+.032*sin(time*36))
    for (let i = 0; i < wire.count; i++) {
      wire.setX(i,rest[3*i]+tug*flex[i])
      wire.setZ(i,rest[3*i+2]+tug*flex[i]*.59)
    }
    wire.needsUpdate = true
    cell.visible = !!found.resonator
    scan.position.y = 1.31 + .88*sin(1.21*time)
    crystal.position.set(29,2.91+.123*sin(time*.93)+.044*tap-.19*answer,socketZ)
    crystal.rotation.set(.047*sin(time*.7),time*.186+.13*answer,.033*sin(time*.48)-.109*answer)
    shimmer.color.setScalar((found.resonator ? .85 : .57) + .58*tap)
    glass.emissiveIntensity = .045+.034*tap+.09*answer+(found.fossil ? .047 : 0)+(found.resonator ? .064 : 0)
    floating.emissiveIntensity = glass.emissiveIntensity
    const sweep = (time%5.1)/2.3
    for (const { key, start, end, path } of signals) {
      let gain
      if (typeof key === 'number') gain = .36 + pulses[key]*.96
      else if (key === 'vein') {
        const delay = age-.42-4.61*Math.abs(path-origin)
        const wave = Math.exp(-delay*delay*4.8)+.32*Math.exp(-((delay-.87)**2)*11)
        gain = .034+.02*sin(16*path-time*.82)+.045*tap+(found.resonator ? .06 : 0)+1.54*attack*wave
      } else if (key === 'wave') {
        const a = path-sweep, b = path+sweep-1.47
        gain = .27+.44*answer+1.3*(Math.exp(-a*a*140)+Math.exp(-b*b*140))
      } else if (path !== undefined) gain = key === next ? .82+.54*cos(tau*(path-time*.32)) : .038
      else gain = key === next ? 1+.28*sin(2.15*time) : found[key] ? .26 : .61
      for (let j = start; j < end; j++) colors.array[j] = basis[j]*gain
    }
    colors.needsUpdate = true
  }
  update({},0)

  function dispose() {
    if (disposed) return
    disposed = true
    root.removeFromParent()
    root.traverse(o => o.geometry?.dispose())
    for (const m of [glass,floating,paint,lamp,shimmer,shadow,poolLight,map,inclusions,wear,surface,sun,shadow.alphaMap]) m.dispose()
  }
  return {
    sites: stops.map(([id,name,x,z]) => ({ id, name, p:[x,1.3,z], range:3 })),
    colliders: footprints.map(bounds => [...bounds]), update, dispose,
  }
}
