// Vegetation as alpha-tested sprays instead of folded paper. One sheet of
// pressed specimens supplies the fir needles, sedge, ferns and hanging vines.
import { seedRandom } from './math.mjs'

const { PI, sin, cos } = Math, tau = 2*PI
const span = 256
export const spray = { fir:0,sedge:1,fern:2,vine:3 }

let specimensSheet
function press(size) {
  const random = seedRandom(0x666972)
  const rgb = new Float32Array(size*size*3), cover = new Uint8Array(size*size)
  const lerp = (a,b,t) => a+(b-a)*t
  // Tapered stroke, lit along one shoulder so a blade has a rib at 1:1.
  function stroke(tile,x0,y0,x1,y1,w0,w1,a,b=a) {
    const ox = tile%2*span, oy = (tile>>1)*span
    const dx = x1-x0, dy = y1-y0, length = Math.hypot(dx,dy) || 1, r = Math.max(w0,w1)+1
    for (let y=Math.max(2,Math.floor(Math.min(y0,y1)-r)); y<=Math.min(span-3,Math.max(y0,y1)+r); y++) {
      for (let x=Math.max(2,Math.floor(Math.min(x0,x1)-r)); x<=Math.min(span-3,Math.max(x0,x1)+r); x++) {
        const t = Math.max(0,Math.min(1,((x+.5-x0)*dx+(y+.5-y0)*dy)/(length*length)))
        const side = ((x+.5-x0)*dy-(y+.5-y0)*dx)/length, d = Math.hypot(x+.5-x0-dx*t,y+.5-y0-dy*t)
        const w = lerp(w0,w1,t), alpha = Math.min(1,Math.max(0,w-d+.5))
        if (alpha<=0) continue
        const i = (oy+y)*size+ox+x, shade = .84+.24*Math.max(-1,Math.min(1,side/Math.max(w,.7)))
        const k = Math.max(alpha,.35)
        for (let c=0; c<3; c++) rgb[3*i+c] = lerp(rgb[3*i+c],lerp(a[c],b[c],t)*shade,k)
        cover[i] = Math.max(cover[i],255*alpha)
      }
    }
  }
  const vary = (c,f) => {
    const k = 1-f+2*f*random()
    return c.map(v => v*k*(.96+.08*random()))
  }
  // Fir: a woody leader, forward-swept laterals and two ranks of needles.
  // Some needles have browned or dropped, chiefly near the trunk.
  const needles = (x0,y0,x1,y1,length,step) => {
    const dx = x1-x0, dy = y1-y0, run = Math.hypot(dx,dy), a = Math.atan2(dy,dx)
    for (let s=0; s<run; s+=step) for (const side of [-1,1]) {
      if (random()<.09) continue
      const t = s/run, l = length*(.7+.5*random())*(1-.45*t), b = a+side*(.78+.32*random())
      const x = x0+dx*t, y = y0+dy*t, dead = random()<.055
      const base = vary(dead ? [116,82,48] : [40,57,36],.24), tip = vary(dead ? [137,101,60] : [82,98,62],.2)
      stroke(0,x,y,x+l*cos(b),y+l*sin(b),1.15,.55,base,tip)
    }
    stroke(0,x0,y0,x1,y1,1.5,.7,[69,52,37],[82,68,45])
  }
  for (let j=0; j<17; j++) for (const side of [-1,1]) {
    const y = 14+j*13.2+6*random(), reach = (91*(1-.72*(j/17)**1.25)+14*random())*(j<2 ? .62 : 1)
    if (random()<.08) continue
    const a = PI/2-side*(.93-.25*j/17+.16*random())
    needles(128,y,128+reach*cos(a),Math.min(249,y+reach*sin(a)),12,2.15)
  }
  needles(128,3,128+5*random(),250,12,2.3)
  stroke(0,128,2,130,170,3.1,1.3,[62,47,35],[76,60,41])
  // Sedge: a dense clump of this year's blades through last year's straw.
  for (let i=0; i<150; i++) {
    const old = i<62, x = 128+46*(random()+random()-1), lean = (x-128)*1.15+72*(random()-.5)
    const h = (old ? 78 : 95)+(old ? 95 : 148)*random(), bend = (random()-.5)*58, w = .9+1.5*random()
    const a = vary(old ? [92,78,51] : [48,58,31],.17), b = vary(old ? [156,136,92] : i%3 ? [98,108,57] : [128,119,68],.18)
    let px = x, py = 3
    for (let k=1; k<=7; k++) {
      const t = k/7, u = x+lean*t+bend*t*t, v = 3+h*(t-.16*t**3)
      const f = (k-1)/7
      stroke(1,px,py,u,v,w*(1-.72*f),w*(1-.72*t),a.map((c,j) => lerp(c,b[j],f)),a.map((c,j) => lerp(c,b[j],t)))
      px = u
      py = v
    }
    if (!old && i%9===0) for (let k=0; k<11; k++) {
      const c = vary([122,92,55],.2)
      stroke(1,px-1+2*random(),py-k*3,px+(k%2 ? 5 : -5),py-k*3+7,1.5,.7,c)
    }
  }
  // Fern: alternating pinnae, each cut into lobes, with a browned margin.
  for (const [x,lean,height] of [[128,-6,238],[118,-62,176],[139,66,188]]) {
    const at = t => [x+lean*t*t,3+height*(t-.08*t*t)]
    for (let j=0; j<27; j++) for (const side of [-1,1]) {
      const t = .13+.85*j/27, [u,v] = at(t), length = 47*sin(PI*Math.min(1,.17+t*.85))*(.85+.25*random())
      const a = PI/2-side*(1.12+.12*random())
      for (let k=0; k<9; k++) {
        const s = length*k/9, c = vary(k>7 && random()<.3 ? [118,96,53] : [57,76,38],.17), d = c.map(q => q*1.32)
        const lx = u+s*cos(a), ly = v+s*sin(a), r = 5.6*(1-k/10)
        for (const e of [-1,1]) stroke(2,lx,ly,lx+r*cos(a+e*.95),ly+r*sin(a+e*.95),1.75,.8,c,d)
      }
    }
    for (let k=0; k<10; k++) stroke(2,...at(k/10),...at((k+1)/10),1.7,1.1,[73,66,39])
  }
  // Vine: hangs from the top of its tile. Leaves turn face-out on short stalks.
  for (const start of [79,128,171]) {
    let x = start
    for (let y=252; y>8; y-=5) {
      const next = x+4*sin(y*.045+start)+3*(random()-.5)
      stroke(3,x,y,next,y-5,1.4,1.3,[72,61,42])
      if (random()<.56) {
        const side = random()<.5 ? -1 : 1, a = -PI/2+side*(.45+.8*random()), l = 9+11*random()
        const c = vary(random()<.16 ? [126,99,54] : [54,74,40],.18)
        for (let k=0; k<6; k++) {
          const t = k/6, r = l*.31*sin(PI*(t+.09))
          stroke(3,next+l*t*cos(a),y+l*t*sin(a),next+l*(t+.17)*cos(a),y+l*(t+.17)*sin(a),r,r*.86,c,c.map(q => q*1.18))
        }
      }
      x = next
    }
  }
  // Bleed the average leaf tone under the transparent texels before mipping.
  const bytes = new Uint8Array(size*size*4)
  for (let tile=0; tile<4; tile++) {
    const ox = tile%2*span, oy = (tile>>1)*span, mean = [0,0,0]
    let n = 0
    for (let y=0; y<span; y++) for (let x=0; x<span; x++) {
      const i = (oy+y)*size+ox+x
      if (cover[i]<200) continue
      n++
      for (let c=0; c<3; c++) mean[c] += rgb[3*i+c]
    }
    for (let y=0; y<span; y++) for (let x=0; x<span; x++) {
      const i = (oy+y)*size+ox+x
      for (let c=0; c<3; c++) bytes[4*i+c] = Math.min(255,cover[i] ? rgb[3*i+c] : mean[c]/n)
      bytes[4*i+3] = cover[i]
    }
  }
  return bytes
}

function specimens(T) {
  const size = 2*span
  specimensSheet ??= press(size)
  const map = new T.DataTexture(specimensSheet,size,size)
  map.name = 'Pressed foliage'
  map.colorSpace = T.SRGBColorSpace
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  map.anisotropy = 4
  return map
}

// Cards carry authored normals. Light then follows the volume of a crown
// rather than flipping between the two sides of each flat sheet.
export function fronds(T) {
  const xyz = [], rgb = [], normals = [], uv = [], index = []
  function card(tile,rows,tint,normal,root=.45) {
    const start = xyz.length/3, last = rows.length-1
    const u0 = (tile%2*span+2)/(2*span), v0 = ((tile>>1)*span+2)/(2*span), w = (span-4)/(2*span)
    rows.forEach(([a,b],j) => {
      const t = j/last, v = tile===spray.vine ? 1-t : t, shade = root+(1-root)*Math.min(1,t*1.7)
      xyz.push(...a,...b)
      for (let k=0; k<2; k++) {
        rgb.push(tint[0]*shade,tint[1]*shade,tint[2]*shade)
        normals.push(...(Array.isArray(normal[0]) ? normal[j] : normal))
        uv.push(u0+k*w,v0+v*w)
      }
      if (j) {
        const k = start+2*j
        index.push(k-2,k-1,k+1,k-2,k+1,k)
      }
    })
  }
  function mount(root,name,material) {
    const g = new T.BufferGeometry()
    for (const [key,data,size] of [['position',xyz,3],['color',rgb,3],['normal',normals,3],['uv',uv,2]]) {
      g.setAttribute(key,new T.Float32BufferAttribute(data,size))
    }
    g.setIndex(index)
    g.computeBoundingSphere()
    const mesh = new T.Mesh(g,material)
    mesh.name = name
    root.add(mesh)
    return mesh
  }
  return { card,mount,get count() { return xyz.length/3 } }
}

export function foliageMaterial(T,sunPars,sun) {
  const map = specimens(T)
  const material = new T.MeshStandardMaterial({
    map,vertexColors:true,side:T.DoubleSide,forceSinglePass:true,alphaTest:.44,roughness:.86,metalness:0,
  })
  const light = T.ShaderChunk.lights_fragment_begin.replace(
    'getDirectionalLightInfo( directionalLight, directLight );',`getDirectionalLightInfo( directionalLight, directLight );
    #if UNROLLED_LOOP_INDEX == 0
      directLight.color *= leafSun;
      // Thin blades pass a little warm light through from the far side.
      reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3(.074, .083, .026)
        * (.4 + .6 * pow(max(0., dot(-normalize(vViewPosition), directLight.direction)), 3.));
    #endif`)
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,{siteHeight:{value:sun.map},siteFrame:{value:sun.frame}})
    shader.vertexShader = 'varying vec3 vLeaf, vCrown;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvLeaf = position;\nvCrown = normal;')
    shader.fragmentShader = 'varying vec3 vLeaf, vCrown;\n'+sunPars+shader.fragmentShader
      .replace('#include <map_fragment>',`
        #include <map_fragment>
        // Keep the same coverage as a crown recedes through the mip chain.
        vec2 texel = max(abs(dFdx(vMapUv)), abs(dFdy(vMapUv))) * ${(2*span).toFixed(1)};
        diffuseColor.a *= 1. + .34 * max(0., log2(max(texel.x, texel.y)));
      `)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        normal = normalize(vNormal);
        vec3 crown = vLeaf + normalize(vCrown) * .3;
        float leafSun = mix(.12, 1., siteSun(crown)), leafSky = mix(.3, 1., siteSky(crown));
      `)
      .replace('#include <lights_fragment_begin>',light)
      .replace('#include <aomap_fragment>',`
        #include <aomap_fragment>
        reflectedLight.indirectDiffuse *= leafSky;
        // Many needles share one normal. Suppress the broad Fresnel
        // reflection from the otherwise flat underside of each spray.
        reflectedLight.directSpecular *= .12;
        reflectedLight.indirectSpecular *= .085 * leafSky;
      `)
  }
  material.customProgramCacheKey = () => 'surface-foliage'
  return material
}
