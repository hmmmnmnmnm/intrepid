// Physical wear for the walkable worlds. The builders merge thousands of
// fittings into a few flat-coloured draws. Everything that makes a surface
// read as material is derived here, from where a point really sits on its
// part: paint fails at true edges, water runs down true walls, soil settles
// on true ledges and the sun is blocked by the true neighbouring geometry.
import { seedRandom } from './math.mjs'

const clamp = (v,a,b) => v<a ? a : v>b ? b : v
const FREE = 32000 // no measurable edge, in millimetres
const uses = new WeakMap()

// Periodic value noise, equalised so a shader threshold is a coverage.
function octaves(size,random,first,last,sx=1,sy=1,ridge=false) {
  const out = new Float32Array(size*size)
  for (let n=first,gain=1; n<=last; n*=2,gain*=.56) {
    const w = n*sx, h = n*sy, grid = Float32Array.from({length:w*h},random)
    for (let y=0; y<size; y++) {
      const v = y*h/size, j = Math.floor(v), t = v-j, b = t*t*(3-2*t), k = (j+1)%h
      for (let x=0; x<size; x++) {
        const u = x*w/size, i = Math.floor(u), s = u-i, a = s*s*(3-2*s), l = (i+1)%w
        const p = grid[j*w+i]*(1-a)+grid[j*w+l]*a, q = grid[k*w+i]*(1-a)+grid[k*w+l]*a
        const value = p+(q-p)*b
        out[y*size+x] += gain*(ridge ? 1-Math.abs(2*value-1) : value)
      }
    }
  }
  // The octave sum is in [0, 1/(1-.56)]. A histogram finer than
  // the eight-bit output avoids sorting a quarter million samples at boot.
  const bins = new Uint32Array(8192)
  for (let i=0; i<out.length; i++) bins[Math.floor(out[i]*3584)]++
  let total = 0
  for (let i=0; i<bins.length; i++) {
    const n = bins[i]
    bins[i] = total+(n>>1)
    total += n
  }
  for (let i=0; i<out.length; i++) out[i] = bins[Math.floor(out[i]*3584)]/(out.length-1)
  return out
}

// R broad stain, G pitting, B long vertical runs, A ridged fracture.
// The noise is identical for every port and moon. Share just its pixels,
// giving each site its own GPU lifetime and sampler state.
const gritSize = 256
let fixedGrit
function gritPixels(size) {
  const random = seedRandom(0x67726974), bytes = new Uint8Array(size*size*4)
  const planes = [octaves(size,random,4,64),octaves(size,random,32,128),
    octaves(size,random,2,8,16,1),octaves(size,random,6,96,1,1,true)]
  for (let i=0; i<size*size; i++) for (let k=0; k<4; k++) bytes[4*i+k] = 255*planes[k][i]
  return bytes
}

export function grit(T) {
  fixedGrit ??= gritPixels(gritSize)
  const map = new T.DataTexture(fixedGrit,gritSize,gritSize)
  map.name = 'Surface wear'
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  map.anisotropy = 4
  return map
}

// Faceted lofts and rods keep separate vertices per face. Share the normal
// across a joint below the crease angle, leaving machined corners sharp.
export function soften(T,geometry,crease=.8) {
  const p = geometry.attributes.position, n = geometry.attributes.normal
  const source = n.array.slice(), joints = new Map()
  for (let i=0; i<p.count; i++) {
    const key = Math.round(p.getX(i)*2000)+','+Math.round(p.getY(i)*2000)+','+Math.round(p.getZ(i)*2000)
    const joint = joints.get(key)
    if (joint) joint.push(i)
    else joints.set(key,[i])
  }
  for (const joint of joints.values()) {
    if (joint.length<2) continue
    for (const i of joint) {
      const x = source[3*i], y = source[3*i+1], z = source[3*i+2]
      let u = 0, v = 0, w = 0
      for (const j of joint) {
        const a = source[3*j], b = source[3*j+1], c = source[3*j+2], d = a*x+b*y+c*z
        // Double-sided batches can wind two halves of one part differently.
        const s = d<0 ? -1 : 1
        if (d*s<crease) continue
        u += s*a
        v += s*b
        w += s*c
      }
      const length = Math.hypot(u,v,w) || 1
      n.setXYZ(i,u/length,v/length,w/length)
    }
  }
  n.needsUpdate = true
  return geometry
}

// Position across each flat rectangular face and its half extents, in
// millimetres. Curved shells and irregular facets opt out of edge wear.
export function edges(T,geometry) {
  const p = geometry.attributes.position, n = geometry.attributes.normal, index = geometry.index.array
  const count = p.count, parent = new Uint32Array(count)
  for (let i=0; i<count; i++) parent[i]=i
  const find = i => {
    while (parent[i]!==i) i = parent[i] = parent[parent[i]]
    return i
  }
  for (let i=0; i<index.length; i+=3) {
    const a = find(index[i])
    parent[find(index[i+1])] = a
    parent[find(index[i+2])] = a
  }
  const faces = new Map(), rim = new Int16Array(4*count).fill(FREE)
  for (let i=0; i<count; i++) {
    const root = find(i), face = faces.get(root)
    if (face) face.push(i)
    else faces.set(root,[i])
  }
  for (const face of faces.values()) {
    if (face.length!==4) continue
    const [i] = face, x = n.getX(i), y = n.getY(i), z = n.getZ(i)
    if (face.some(j => n.getX(j)*x+n.getY(j)*y+n.getZ(j)*z<.999)) continue
    const ox = p.getX(i), oy = p.getY(i), oz = p.getZ(i)
    // Work from the nearest corner, so a rectangle's diagonal is never an axis.
    let j = face[1], best = Infinity
    for (const k of face.slice(1)) {
      const d = Math.hypot(p.getX(k)-ox,p.getY(k)-oy,p.getZ(k)-oz)
      if (d>1e-5 && d<best) {
        best = d
        j = k
      }
    }
    if (best===Infinity) continue
    const ux = (p.getX(j)-ox)/best, uy = (p.getY(j)-oy)/best, uz = (p.getZ(j)-oz)/best
    const vx = y*uz-z*uy, vy = z*ux-x*uz, vz = x*uy-y*ux
    const at = face.map(k => {
      const a = p.getX(k)-ox, b = p.getY(k)-oy, c = p.getZ(k)-oz
      return [a*ux+b*uy+c*uz,a*vx+b*vy+c*vz]
    })
    const l = Math.min(...at.map(q => q[0])), r = Math.max(...at.map(q => q[0]))
    const b = Math.min(...at.map(q => q[1])), t = Math.max(...at.map(q => q[1]))
    const slack = .13*Math.min(r-l,t-b)
    if (!at.every(q => Math.min(q[0]-l,r-q[0])<slack && Math.min(q[1]-b,t-q[1])<slack)) continue
    face.forEach((k,m) => {
      // A hull run longer than 64 m has no measurable end on that axis.
      const w = (r-l)*500, h = (t-b)*500
      rim[4*k] = w>FREE ? 0 : Math.round((at[m][0]-(l+r)/2)*1000)
      rim[4*k+1] = h>FREE ? 0 : Math.round((at[m][1]-(b+t)/2)*1000)
      rim[4*k+2] = Math.max(1,Math.min(FREE,Math.round(w)))
      rim[4*k+3] = Math.max(1,Math.min(FREE,Math.round(h)))
    })
  }
  geometry.setAttribute('rim',new T.BufferAttribute(rim,4))
  return geometry
}

// One 16-bit atlas in ground coordinates. Red holds the highest point on
// each solar ray, green the highest point overhead. Every landing site uses
// the sun at (80,48,-55), outside the ship's own moving shadow frustum.
const drift = [-80/48,55/48]
function bakeHeights(T,meshes,[left,north,right,south],size) {
  const sx = size/(right-left), sz = size/(south-north)
  const height = new Float32Array(2*size*size).fill(-9)
  function trace(layer,x,y,z,i,j) {
    const dx = x[j]-x[i], dz = z[j]-z[i], dy = y[j]-y[i]
    const steps = Math.ceil(Math.max(Math.abs(dx),Math.abs(dz)))+1
    for (let k=0; k<=steps; k++) {
      const t = k/steps, u = Math.floor(x[i]+dx*t), v = Math.floor(z[i]+dz*t)
      if (u<0 || v<0 || u>=size || v>=size) continue
      const q = 2*(v*size+u)+layer
      height[q] = Math.max(height[q],y[i]+dy*t)
    }
  }
  function raster(layer,x,y,z,a,b,c,thin) {
    const x0 = x[a], x1 = x[b], x2 = x[c], z0 = z[a], z1 = z[b], z2 = z[c]
    const area = (x1-x0)*(z2-z0)-(x2-x0)*(z1-z0)
    const lo = Math.max(0,Math.floor(Math.min(x0,x1,x2))), hi = Math.min(size-1,Math.ceil(Math.max(x0,x1,x2)))
    const top = Math.max(0,Math.floor(Math.min(z0,z1,z2))), end = Math.min(size-1,Math.ceil(Math.max(z0,z1,z2)))
    if (lo>hi || top>end) return
    const span2 = Math.max((x1-x0)**2+(z1-z0)**2,(x2-x1)**2+(z2-z1)**2,(x0-x2)**2+(z0-z2)**2)
    // Rails and wires are thinner than a texel. Avoid allocating three
    // edge pairs for each of the thousands of thin or edge-on triangles.
    if (area*area<=1.69*span2) {
      trace(layer,x,y,z,a,b)
      trace(layer,x,y,z,b,c)
      trace(layer,x,y,z,c,a)
      return
    }
    const inverse = 1/area
    const da = (z1-z2)*inverse, db = (z2-z0)*inverse
    for (let v=top; v<=end; v++) {
      // Barycentric weights are linear along each scan line.
      let s = ((x1-lo-.5)*(z2-v-.5)-(x2-lo-.5)*(z1-v-.5))*inverse
      let t = ((x2-lo-.5)*(z0-v-.5)-(x0-lo-.5)*(z2-v-.5))*inverse
      for (let u=lo; u<=hi; u++,s+=da,t+=db) {
        if (s < -1e-10 || t < -1e-10 || s+t > 1+1e-10) continue
        // Foliage is mostly air. Its cards let through a stable dapple.
        if (thin && ((Math.imul(Math.imul(u,0x9e3779b1)^Math.imul(v,0x85ebca6b),0xc2b2ae35)>>>27)&15)>thin) continue
        const q = 2*(v*size+u)+layer
        height[q] = Math.max(height[q],s*y[a]+t*y[b]+(1-s-t)*y[c])
      }
    }
  }
  for (const {geometry,thin=0} of meshes.map(m => m.geometry ? {geometry:m.geometry,thin:m.thin} : {geometry:m})) {
    const p = geometry.attributes.position, index = geometry.index.array
    const x = new Float32Array(p.count), y = new Float32Array(p.count), z = new Float32Array(p.count)
    for (let i=0; i<p.count; i++) y[i]=p.getY(i)
    for (const layer of [0,1]) {
      const dx = layer ? 0 : drift[0], dz = layer ? 0 : drift[1]
      for (let i=0; i<p.count; i++) {
        x[i] = (p.getX(i)+y[i]*dx-left)*sx
        z[i] = (p.getZ(i)+y[i]*dz-north)*sz
      }
      for (let i=0; i<index.length; i+=3) raster(layer,x,y,z,index[i],index[i+1],index[i+2],thin)
    }
  }
  const half = new Uint16Array(height.length)
  for (let i=0; i<half.length; i++) half[i] = T.DataUtils.toHalfFloat(height[i])
  return half
}

export function sunlight(T,meshes,bounds,size=1024) {
  const [left,north,right,south] = bounds
  const sx = size/(right-left), sz = size/(south-north)
  const half = bakeHeights(T,meshes,bounds,size)
  const map = new T.DataTexture(half,size,size,T.RGFormat,T.HalfFloatType)
  map.name = 'Site sun and sky'
  map.magFilter = map.minFilter = T.NearestFilter
  map.needsUpdate = true
  return {
    map,frame:new T.Vector4(left,north,1/(right-left),1/(south-north)),
    // Read the same packed height the shader sees. Retaining the staging
    // array for these occasional queries would cost 8 MiB per 1024² site.
    open(x,y,z,layer=0) {
      const u = Math.floor((x+(layer ? 0 : y*drift[0])-left)*sx), v = Math.floor((z+(layer ? 0 : y*drift[1])-north)*sz)
      if (u<0 || v<0 || u>=size || v>=size) return 1
      return T.DataUtils.fromHalfFloat(half[2*(v*size+u)+layer])>y+.16 ? 0 : 1
    },
    dispose() { map.dispose() },
  }
}

export const sunPars = /* glsl */ `
  uniform sampler2D siteHeight;
  uniform vec4 siteFrame;
  float siteTap(vec2 uv, float y, vec2 layer) {
    vec2 inside = step(vec2(0.), uv) * step(uv, vec2(1.));
    float h = dot(textureLod(siteHeight, uv, 0.).rg, layer);
    return 1. - inside.x * inside.y * smoothstep(.1, .34, h - y);
  }
  // Rotate a small disc per pixel. Penumbrae soften without a regular band.
  float siteSun(vec3 p) {
    vec2 uv = (p.xz + p.y * vec2(${drift[0].toFixed(6)}, ${drift[1].toFixed(6)}) - siteFrame.xy) * siteFrame.zw;
    float a = 6.2832 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
    vec2 r = vec2(cos(a), sin(a)), q = vec2(-r.y, r.x), s = .17 * siteFrame.zw;
    vec2 layer = vec2(1., 0.);
    return .2 * (siteTap(uv, p.y, layer) + siteTap(uv + r * s, p.y, layer) + siteTap(uv - r * s, p.y, layer)
      + siteTap(uv + q * 1.6 * s, p.y, layer) + siteTap(uv - q * 1.6 * s, p.y, layer));
  }
  float siteSky(vec3 p) {
    vec2 uv = (p.xz - siteFrame.xy) * siteFrame.zw;
    float a = 6.2832 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.00584, .06711))));
    vec2 r = vec2(cos(a), sin(a)), q = vec2(-r.y, r.x), s = 1.15 * siteFrame.zw;
    vec2 layer = vec2(0., 1.);
    return .25 * (siteTap(uv + r * s, p.y, layer) + siteTap(uv - r * .55 * s, p.y, layer)
      + siteTap(uv + q * .8 * s, p.y, layer) + siteTap(uv - q * s, p.y, layer));
  }
`

const pars = /* glsl */ `
  varying vec3 vSurface, vSurfaceNormal;
  varying vec4 vRim;
  uniform sampler2D surfaceGrit;
  uniform vec3 surfaceSoil;
  // Wear at edges, grime, settled soil and height of the splash band.
  uniform vec4 surfaceWear;
  // Metres per unit of detail, width of failed paint, panel pitch, relief.
  uniform vec4 surfaceScale;
  float surfaceHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  vec3 surfaceRelief(vec3 n, vec3 dx, vec3 dy, float h, float facing) {
    vec3 a = cross(dy, n), b = cross(n, dx);
    float det = dot(dx, a) * facing;
    return normalize(abs(det) * n - sign(det) * (dFdx(h) * a + dFdy(h) * b) + n * 1e-9);
  }
`

const shared = /* glsl */ `
  float surfaceFacing = 1.;
  #ifdef DOUBLE_SIDED
    surfaceFacing = gl_FrontFacing ? 1. : -1.;
  #endif
  vec3 sp = vSurface, sn = normalize(vSurfaceNormal) * surfaceFacing, sa = abs(sn);
  vec3 sdx = dFdx(sp), sdy = dFdy(sp);
  // One planar projection per facet. Pass its gradients to keep the change
  // of plane around a pipe from selecting a tiny mip along the seam.
  bool flat_ = sa.y > max(sa.x, sa.z);
  bool side_ = sa.x > sa.z;
  vec2 sq = (flat_ ? sp.xz : side_ ? sp.zy : sp.xy) / surfaceScale.x;
  vec2 sx = (flat_ ? sdx.xz : side_ ? sdx.zy : sdx.xy) / surfaceScale.x;
  vec2 sy = (flat_ ? sdy.xz : side_ ? sdy.zy : sdy.xy) / surfaceScale.x;
  vec4 broad = textureGrad(surfaceGrit, sq * .057 + sp.yx * .013 / surfaceScale.x, sx * .057, sy * .057);
  vec4 stain = textureGrad(surfaceGrit, sq * .39 + .09 * broad.rg, sx * .39, sy * .39);
  vec4 fine = textureGrad(surfaceGrit, sq * 2.3, sx * 2.3, sy * 2.3);
  float upright = 1. - sa.y * sa.y;
  // Suspended and moving parts pass no splash height.
  float low = surfaceWear.w > 0. ? exp2(-max(0., sp.y) / surfaceWear.w) : 0.;
`

// Coated steel, bare alloy, concrete and rubber all share this finish. The
// batch's own colour and base metalness decide which one a part belongs to.
const coated = /* glsl */ `
  // An unset attribute reads (0,0,0,1). Treat it as a face without edges.
  float edge = vRim.z <= 0. ? 32. : min(vRim.z - abs(vRim.x), vRim.w - abs(vRim.y));
  float joint = 0., bolt = 0., plateTone = .5;
  if (surfaceScale.z > 0. && vRim.z < 30. && min(vRim.z, vRim.w) > .42 * surfaceScale.z) {
    vec2 pitch = max(vec2(1.), floor(2. * vRim.zw / surfaceScale.z + .5));
    vec2 size = 2. * vRim.zw / pitch, at = (vRim.xy + vRim.zw) / size;
    vec2 margin = min(fract(at), 1. - fract(at)) * size;
    float gap = min(margin.x, margin.y), px = max(fwidth(vRim.x), fwidth(vRim.y));
    float width = .006 * surfaceScale.x;
    joint = (1. - smoothstep(width, width + px + .002, gap)) * clamp(3. * width / (px + .0001), 0., 1.);
    plateTone = surfaceHash(floor(at) + floor(vRim.zw * 7.));
    vec2 along = (fract(at * size / (.31 * surfaceScale.x)) - .5) * .31 * surfaceScale.x;
    float inset = .055 * surfaceScale.x;
    float head = min(length(vec2(margin.x - inset, along.y)), length(vec2(along.x, margin.y - inset)));
    bolt = (1. - smoothstep(.011, .015 + px, head / surfaceScale.x)) * clamp(.03 * surfaceScale.x / (px + .0001), 0., 1.);
    edge = min(edge, gap + .016 * surfaceScale.x);
  }
  float field = .32 * stain.r + .33 * fine.r + .17 * broad.a + .18 * fine.g;
  float exposed = field + .30 * exp2(-edge / surfaceScale.y) + .035 * low;
  float limit = 1. - surfaceWear.x;
  float chip = smoothstep(limit, limit + .035, exposed);
  float blister = smoothstep(limit - .088, limit - .01, exposed) * (1. - chip);
  float runs = textureGrad(surfaceGrit, vec2(sq.x * .31, sq.y * .034), vec2(sx.x * .31, sx.y * .034), vec2(sy.x * .31, sy.y * .034)).b;
  float grime = surfaceWear.y * clamp(
    upright * smoothstep(.52, .97, runs) * (.35 + .65 * stain.r)
    + .62 * smoothstep(.45, .95, broad.r * .62 + stain.g * .38)
    + .48 * smoothstep(.15, .8, -sn.y)
    + .55 * low * upright + .5 * exp2(-edge / (.011 * surfaceScale.x)), 0., 1.);
  float ledge = smoothstep(.56, .96, sn.y);
  float dust = clamp(surfaceWear.z * (ledge * smoothstep(.22, .84, .55 * broad.g + .45 * stain.r + .12)
    + .8 * low * upright * smoothstep(.2, .75, stain.r)), 0., .93);
  vec3 pigment = diffuseColor.rgb;
  float luma = dot(pigment, vec3(.2126, .7152, .0722));
  // Sun-bleached patches lose chroma, and separate plates came in separate lots.
  pigment = mix(pigment, vec3(luma) * vec3(1.03, 1., .95), .13 + .3 * ledge * broad.r);
  pigment *= (.7 + .52 * broad.r) * (.87 + .22 * stain.r) * (.93 + .15 * plateTone) * (.94 + .12 * fine.g);
  pigment = mix(pigment, vec3(.108, .067, .048) * (.55 + .9 * fine.r), blister * .55);
  vec3 steelTone = mix(vec3(.2, .19, .18), vec3(.4, .39, .37), fine.b);
  // Only a third of old scars are still bright. The rest have oxidised.
  float bright = smoothstep(.42, .75, stain.a);
  pigment = mix(pigment, mix(vec3(.122, .077, .051) * (.6 + .8 * fine.g), steelTone, bright), chip);
  pigment = mix(pigment, vec3(.026, .024, .022) + .22 * pigment, .71 * grime);
  pigment = mix(pigment, surfaceSoil * (.7 + .5 * fine.r), dust);
  pigment *= 1. - .8 * joint;
  pigment = mix(pigment, vec3(.15, .145, .135) * (.6 + .6 * fine.g), .7 * bolt * (1. - dust));
  diffuseColor.rgb = pigment;
  float coatRough = mix(.82 + .36 * stain.r, 1.35, grime * .7);
  float metalAt = max(chip * bright, .65 * bolt) * (1. - dust);
  float relief = surfaceScale.w * surfaceScale.x * (.0032 * stain.r + .0011 * fine.g + .0006 * fine.r
    - .0019 * chip + .0016 * blister - .009 * joint + .006 * bolt) ;
`

// Fibrous bark, weathered timber and roots. Ridges follow the grain upward.
const bark = /* glsl */ `
  vec2 bq = vec2(sq.x * .83, sq.y * .13) + .05 * broad.rg;
  vec4 ridge = textureGrad(surfaceGrit, bq, vec2(sx.x * .83, sx.y * .13), vec2(sy.x * .83, sy.y * .13));
  float fissure = smoothstep(.05, .62, .7 * ridge.a + .3 * stain.a);
  vec3 pigment = diffuseColor.rgb * mix(.24, 1.24, fissure) * (.66 + .5 * broad.r) * (.85 + .3 * fine.g);
  float lichen = smoothstep(.71, .86, .6 * stain.r + .4 * broad.g) * fissure;
  pigment = mix(pigment, vec3(.21, .22, .165), .52 * lichen);
  float moss = smoothstep(.35, .9, low + .4 * sn.y + .35 * broad.b - .2) * surfaceWear.y;
  pigment = mix(pigment, vec3(.036, .048, .017) * (.6 + .9 * fine.r), .72 * moss);
  diffuseColor.rgb = pigment;
  float coatRough = 1.04, metalAt = 0., dust = 0., grime = 1. - fissure, chip = 0.;
  float relief = surfaceScale.w * (.021 * fissure + .003 * fine.g);
`

// Volcanic glass. Conchoidal ripples and hackle on the faces, with powder
// packed into every shelf that the wind can't reach.
const vitrified = /* glsl */ `
  float hackle = abs(sin(31. * stain.r + 17. * broad.a + 2.7 * sq.y));
  float crust = smoothstep(.34, .83, .5 * broad.r + .34 * stain.r + .16 * fine.r);
  vec3 pigment = diffuseColor.rgb * (.5 + .75 * stain.a) * (.8 + .34 * fine.g);
  float luma = dot(pigment, vec3(.2126, .7152, .0722));
  pigment = mix(pigment, vec3(luma) * vec3(1.02, 1., .98), .34);
  pigment = mix(pigment, vec3(.082, .071, .062) * (.6 + .7 * fine.r), .74 * crust);
  float ledge = smoothstep(.2, .82, sn.y + .34 * (stain.r - .5));
  float dust = clamp(surfaceWear.z * (ledge * (.55 + .5 * broad.g) + low * smoothstep(.12, .7, stain.r)), 0., .95);
  pigment = mix(pigment, surfaceSoil * (.68 + .5 * fine.r), dust);
  diffuseColor.rgb = pigment;
  float coatRough = mix(.62 + .5 * stain.g, 2.3, max(crust * .85, dust));
  float metalAt = 0., grime = crust, chip = 0.;
  float relief = surfaceScale.w * (.012 * stain.a + .0035 * hackle * (1. - crust) + .0022 * fine.r + .006 * crust * stain.r);
`

const finishes = { coated,bark,vitrified }

// Extend a built-in material without replacing its lights, shadow or tone
// mapping. An earlier onBeforeCompile (a baked light bank) still runs first.
export function weather(T,material,{
  grit:map,sun,finish='coated',soil=0x6b5a45,wear=.17,grime=.62,dust=.45,splash=.55,
  scale=1,edge=.022,panel=0,relief=1,
}={}) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey?.() ?? ''
  const uniforms = {
    surfaceGrit:{value:map},surfaceSoil:{value:new T.Color(soil)},
    surfaceWear:{value:new T.Vector4(wear,grime,dust,splash)},
    surfaceScale:{value:new T.Vector4(scale,edge,panel,relief)},
  }
  if (sun) Object.assign(uniforms,{siteHeight:{value:sun.map},siteFrame:{value:sun.frame}})
  material.onBeforeCompile = (shader,renderer) => {
    before?.call(material,shader,renderer)
    Object.assign(shader.uniforms,uniforms)
    shader.vertexShader = `
      attribute vec4 rim;
      varying vec3 vSurface, vSurfaceNormal;
      varying vec4 vRim;
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vSurface = position;
      vSurfaceNormal = normal;
      vRim = rim * .001;
    `)
    const direct = T.ShaderChunk.lights_fragment_begin.replace(
      'getDirectionalLightInfo( directionalLight, directLight );',`getDirectionalLightInfo( directionalLight, directLight );
      #if UNROLLED_LOOP_INDEX == 0
        directLight.color *= surfaceSun;
      #endif`)
    let fragment = shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      ${shared}
      ${finishes[finish]}
      ${sun ? `
        vec3 lifted = sp + sn * .15;
        float surfaceSun = siteSun(lifted), surfaceSky = mix(.34, 1., siteSky(lifted));
      ` : 'float surfaceSun = 1., surfaceSky = 1.;'}
      surfaceSky *= mix(1., .55, low * upright) * mix(1., .62, smoothstep(.1, .9, -sn.y)) * (1. - .22 * grime);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor = clamp(mix(roughnessFactor * coatRough, .96, dust), .16, 1.);
      roughnessFactor = mix(roughnessFactor, .3 + .34 * fine.g, metalAt);
    `).replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      metalnessFactor = mix(metalnessFactor * (1. - .8 * grime), .88, metalAt) * (1. - dust);
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      normal = surfaceRelief(normal, dFdx(-vViewPosition), dFdy(-vViewPosition), relief, surfaceFacing);
    `).replace('#include <aomap_fragment>',`
      #include <aomap_fragment>
      reflectedLight.indirectDiffuse *= surfaceSky;
      reflectedLight.indirectSpecular *= surfaceSky * (.35 + .65 * surfaceSun);
    `)
    if (sun) fragment = fragment.replace('#include <lights_fragment_begin>',direct)
    shader.fragmentShader = pars+(sun ? sunPars : '')+fragment
  }
  const tag = ['surface',finish,!!sun,key].join('|')
  material.customProgramCacheKey = () => tag
  uses.set(material,uniforms)
  return material
}

export const surfaceOf = material => uses.get(material)

// Old glazing. Thin salt film and dried runs scatter light, clean patches
// mirror the sky, and any sheet turns opaque towards a grazing angle.
export function glaze(T,material,{grit:map,film=.4,scale=1}={}) {
  const uniforms = {surfaceGrit:{value:map},glazeFilm:{value:film},glazeScale:{value:scale}}
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,uniforms)
    shader.vertexShader = 'varying vec3 vGlaze;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvGlaze = position;')
    shader.fragmentShader = `
      varying vec3 vGlaze;
      uniform sampler2D surfaceGrit;
      uniform float glazeFilm, glazeScale;
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 gq = vec2(vGlaze.x + .73 * vGlaze.z, vGlaze.y) / glazeScale;
      float smear = texture2D(surfaceGrit, gq * vec2(.21, .031)).b;
      float spot = texture2D(surfaceGrit, gq * .47).r;
      float film = glazeFilm * smoothstep(.3, .95, .6 * smear + .4 * spot);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.29, .28, .235), film);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor + .62 * film + .08 * spot, .05, 1.);
    `).replace('#include <opaque_fragment>',`
      float rimLight = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.);
      diffuseColor.a = clamp(diffuseColor.a * (.62 + .9 * film) + .1 * film + .55 * rimLight, 0., .94);
      #include <opaque_fragment>
    `)
  }
  material.customProgramCacheKey = () => 'surface-glaze'
  return material
}

// A flat sheet just above the walking plane receives the same solar map as
// the fittings, so a pylon and its shadow meet at the pylon's foot.
export function groundShade(T,sun,{tint=0x0a0d10,strength=.62,sky=.5,y=.012}={}) {
  const {x,y:north,z,w} = sun.frame, width = 1/z, depth = 1/w
  const geometry = new T.PlaneGeometry(width,depth).rotateX(-Math.PI/2).translate(x+width/2,y,north+depth/2)
  const material = new T.MeshBasicMaterial({color:tint,transparent:true,depthWrite:false})
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,{siteHeight:{value:sun.map},siteFrame:{value:sun.frame}})
    shader.vertexShader = 'varying vec3 vSurface;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvSurface = position;')
    shader.fragmentShader = 'varying vec3 vSurface;\n'+sunPars+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      diffuseColor.a = 1. - (1. - ${strength.toFixed(3)} * (1. - siteSun(vSurface)))
        * (1. - ${sky.toFixed(3)} * (1. - siteSky(vSurface)));
      if (diffuseColor.a < .004) discard;
    `)
  }
  material.customProgramCacheKey = () => ['surface-ground',strength,sky].join()
  const mesh = new T.Mesh(geometry,material)
  mesh.renderOrder = 1
  mesh.raycast = () => {}
  return mesh
}
