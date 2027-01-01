import { add, clamp, cross, dot, mul, norm, seedRandom, sub } from './math.mjs'
import { edges, glaze, grit, groundShade, soften, sunlight, sunPars, weather } from './surface.mjs'
import { foliageMaterial, fronds, spray } from './foliage.mjs'

// Estuary. The tide runs down the west side of the clearing. All three
// sampling positions are on the dry side, just outside the machinery.
const stops = [
  ['skiff', 'Survey skiff', -5.3, -61.5],
  ['hydrophone', 'Hydrophone', 7.35, -92.5],
  ['orchard', 'Glass orchard', 33.1, -124.8],
]
const { PI, cos, sin } = Math, tau = PI*2
const Y = [0,1,0], Z = [0,0,1], sides = [-1,1]
// Coastal paint after decades outdoors: chalked whites, oxide primer under a
// dead orange, and zinc. The only saturated colour left is in working lamps.
const carbon = 0x1f2122, blue = 0x343d3f, iron = 0x565b5a, nickel = 0x858983
const bone = 0xaca794, salt = 0x8b8d81, orange = 0x8a4a2e, ochre = 0xa37a34
const rust = 0x69402b, copper = 0x806045, verdigris = 0x4a6259, black = 0x0b0d0e
const warm = [2.9,1.12,.24], mint = [.3,1.75,1.42], pearl = [1.35,1.62,1.55], rose = [2.7,.36,.17]
const timber = [0x5d5243,0x4d463b,0x665b4a]
const mix = (a,b,t) => add(a,mul(sub(b,a),t))
const up = (p,h) => [p[0],p[1]+h,p[2]]
const radial = (p,angle,r,h=0) => [p[0]+r*cos(angle),p[1]+h,p[2]+r*sin(angle)]
const samples = (n,fn) => Array.from({length:n},(_,i) => fn(i))
const smooth = t => t*t*(3-2*t)

function circle(p,axis,r,n) {
  const u = norm(cross(axis,Math.abs(axis[1]) > .95 ? Z : Y)), v = cross(axis,u)
  return circleRow(p,u,v,r,n)
}

function circleRow(p,u,v,r,n) {
  return samples(n,i => add(p,add(mul(u,r*cos(tau*i/n)),mul(v,r*sin(tau*i/n)))))
}

// Faces keep their hard edges. Tubes share normals around and along the
// section, so a catenary or a bent water main can be one continuous sweep.
function batch(T, rgba = false) {
  const xyz = [], rgb = [], index = [], colours = new Map()
  function vertex(p,c,alpha) {
    if (!colours.has(c)) colours.set(c,Array.isArray(c) ? c : new T.Color(c).toArray())
    xyz.push(...p)
    rgb.push(...colours.get(c))
    if (rgba) rgb.push(alpha)
  }
  function face(c,points,alpha=1,tip=c) {
    const start = xyz.length/3
    for (let i=0; i<points.length; i++) {
      vertex(points[i],i<2 ? c : tip,Array.isArray(alpha) ? alpha[i] : alpha)
      if (i>1) index.push(start,start+i-1,start+i)
    }
  }
  function loft(c,rows,cap=true) {
    if (cap) face(c,rows[0])
    for (let j=1; j<rows.length; j++) {
      const a = rows[j-1], b = rows[j]
      for (let i=0; i<a.length; i++) {
        const k = (i+1)%a.length
        face(c,[a[i],a[k],b[k],b[i]])
      }
    }
    if (cap) face(c,rows.at(-1))
  }
  function box(c,p,w,h,d,yaw=0) {
    const u = mul([cos(yaw),0,-sin(yaw)],w/2), v = [0,h/2,0]
    const z = mul([sin(yaw),0,cos(yaw)],d/2)
    loft(c,sides.map(s => rectangle(add(p,mul(z,s)),u,v)))
  }
  function beam(c,a,b,w,d,front=Z) {
    const dir = norm(sub(b,a)), x = norm(cross(dir,front))
    const u = mul(x,w/2), v = mul(cross(x,dir),d/2)
    loft(c,[rectangle(a,u,v),rectangle(b,u,v)])
  }
  function tube(c,path,r,n=6,cap=true) {
    const end = path.length-1, loop = path[0]===path[end]
    let u, first
    for (let j=0; j<path.length; j++) {
      const p = path[j], start = xyz.length/3
      const dir = norm(sub(path[j+1] ?? (loop ? path[1] : p),path[j-1] ?? (loop ? path[end-1] : p)))
      u = u ? norm(sub(u,mul(dir,dot(u,dir)))) : norm(cross(dir,Math.abs(dir[1]) > .94 ? Z : Y))
      const v = cross(dir,u), width = Array.isArray(r) ? r[j] : r
      const rim = circleRow(p,u,v,width,n)
      if (!j) first = rim
      for (let i=0; i<n; i++) {
        vertex(rim[i],c,1)
        if (!j) continue
        const a = start+i, b = start+(i+1)%n
        index.push(a-n,b-n,b,b,a,a-n)
      }
      if (cap && j===end) face(c,rim)
    }
    if (cap) face(c,first)
  }
  function rod(c,a,b,r,n=7,tip=r) { tube(c,[a,b],[r,tip],n) }
  function hoop(c,p,axis,r,thickness,n=24) {
    const path = circle(p,axis,r,n)
    tube(c,[...path,path[0]],thickness,5,false)
  }
  function mount(root,name,mat) {
    const g = new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,rgba ? 4 : 3))
    g.setIndex(index)
    if (mat.isMeshStandardMaterial) g.computeVertexNormals()
    if (mat.map) {
      const uv = new Float32Array(g.attributes.position.count*2)
      for (let i=0; i<uv.length/2; i++) {
        const x = xyz[3*i], y = xyz[3*i+1], z = xyz[3*i+2]
        // A continuous projection over curved panels and pipe bends.
        uv[2*i] = .44*x+.37*z
        uv[2*i+1] = .51*y+.061*z-.092*x
      }
      g.setAttribute('uv',new T.BufferAttribute(uv,2))
    }
    g.computeBoundingSphere()
    const mesh = new T.Mesh(g,mat)
    mesh.name = name
    root.add(mesh)
    xyz.length = rgb.length = index.length = 0
    colours.clear()
    return mesh
  }
  return { face, loft, box, beam, tube, rod, hoop, mount, get count() { return xyz.length/3 } }
}

function rectangle(p,u,v) {
  return [sub(sub(p,u),v),add(sub(p,v),u),add(add(p,u),v),add(sub(p,u),v)]
}

function sag(a,b,h,n=12) {
  return samples(n+1,i => {
    const t = i/n
    return up(mix(a,b,t),-4*h*t*(1-t))
  })
}

// Baked contact falloff and long penumbrae opposite the landing sun. The
// ship's real-time shadow camera stops short of the industrial compound.
function pool(layer,p,w,d,tint,gain,yaw=0) {
  const rim = samples(16,i => {
    const x = w*cos(tau*i/16), z = d*sin(tau*i/16)
    return add(p,[x*cos(yaw)+z*sin(yaw),0,z*cos(yaw)-x*sin(yaw)])
  })
  for (let i=0; i<rim.length; i++) layer.face(tint,[p,rim[i],rim[(i+1)%rim.length]],[gain,0,0])
}

function shadow(field,x,z,w,d,height=0) {
  pool(field.shade,[x,.019,z],w,d,0x071615,.88)
  if (height) pool(field.shade,[x-.61*height,.016,z+.43*height],w*.83,d+height,0x0a1e24,.48,-.96)
}

function signal(field,key,build,phase,centre) {
  const start = field.light.count
  build(field.light)
  field.signals.push({ key, start, end:field.light.count, phase,centre })
}

// The local terrain is perfectly flat. The service lead is inlaid flush
// beside the lift, then runs on enamel saddles across the old floodplain.
function trail(f) {
  const { metal, paint } = f
  const route = [
    ['skiff',0,-49.4,-5.3,-61.5,5,-.74],
    ['hydrophone',-5.3,-61.5,7.35,-92.5,12,2.25],
    ['orchard',7.35,-92.5,33.1,-124.8,14,1.68],
  ]
  let step = 0
  for (const [key,x,z,x1,z1,count,bend] of route) {
    const path = t => [x+(x1-x)*t+bend*sin(PI*t),.033,z+(z1-z)*t]
    const points = samples(count*2+1,i => path(i/(count*2)))
    for (let i=1; i<points.length; i++) {
      const a = points[i-1], b = points[i], side = mul(norm(cross(sub(b,a),Y)),.041)
      metal.face(carbon,[add(a,side),sub(a,side),sub(b,side),add(b,side)])
    }
    for (let i=0; i<count; i++) {
      const t = (i+.45)/count, p = path(t), inset = p[2]>-57.5
      const v = norm(sub(path(t+.01),path(t-.01))), u = cross(v,Y)
      const point = (x,y,z) => up(add(p,add(mul(u,x),mul(v,z))),y)
      const strip = (batch,c,x,y,z,w,d) => batch.face(c,rectangle(point(x,y,z),mul(u,w/2),mul(v,d/2)))
      // Recessed anti-slip treads. Beyond the skiff, sections have washed
      // away, leaving just a mounting flange beside the unbroken cable.
      for (const s of sides) {
        if (step>4 && (step+s)%4===0) continue
        metal.face(blue,[[.09,-.29],[.68,-.29],[.81,-.16],[.81,.21],[.72,.3],[.09,.3]]
          .map(([x,z]) => point(s*x,-.021,z)))
        for (let k=0; k<5; k++) strip(paint,k===4 ? iron : nickel,s*.536,-.016,.195-.094*k,.374,.046)
        strip(paint,step%3 ? copper : ochre,s*.754,-.014,0,.036,.27)
      }
      if (!inset) metal.box(blue,p,.64,.081,.48,Math.atan2(v[0],v[2]))
      const y = inset ? .005 : .045
      strip(paint,salt,0,y,0,.56,.4)
      strip(metal,carbon,0,y+.005,0,.45,.36)
      for (const s of sides) strip(metal,copper,s*.25,y+.005,0,.03,.14)
      signal(f,key,l => {
        for (const s of sides) {
          l.face(warm,[[s*.19,-.144],[0,.017],[0,.145],[s*.19,-.016]].map(([x,z]) => point(x,y+.011,z)))
        }
      },step++,p)
      pool(f.spill,up(p,-.007),.86,.62,warm,.03)
      pool(f.shade,up(p,-.014),.61,.38,black,.85)
    }
  }
}

// Fold each leaf around a pale midrib. Capture only the flexible vertices
// so the growth can move without moving its industrial support.
function foliage(f,anchor,scale,build,drop=false) {
  const start = f.leaf.count
  build(f.leaf)
  f.breezes.push({ start,end:f.leaf.count,base:anchor[1],scale,drop,phase:anchor[0]*.38+anchor[2]*.23 })
}

// Understorey. Each clump is a few crossed cards from the specimen sheet,
// tipped outward so there is depth from the path and from standing height.
const greens = [[.92,.95,.84],[.8,.86,.78],[1.12,1.02,.78],[.98,.88,.66]]
function rosette(f,p,size,count=10) {
  const { random } = f, phase = random()*tau, cards = Math.max(3,Math.round(count*.42))
  const tile = random()<.24 ? spray.fern : spray.sedge
  foliage(f,p,size,leaf => {
    for (let i=0; i<cards; i++) {
      const a = phase+i*PI/cards+.3*(random()-.5), lean = size*(.12+.24*random())*(i%2 ? 1 : -1)
      const w = size*(.43+.24*random()), h = size*(.74+.5*random())
      const u = [cos(a),0,sin(a)], out = [-sin(a),0,cos(a)]
      const row = (t,wide) => {
        const mid = add(p,[out[0]*lean*t*t,h*(t-.13*t*t)-.03,out[2]*lean*t*t])
        return [sub(mid,mul(u,w*wide)),add(mid,mul(u,w*wide))]
      }
      const tint = greens[Math.floor(random()*greens.length)], k = .72+.5*random()
      leaf.card(tile,[row(0,.94),row(.55,1),row(1,1.06)],tint.map(c => c*k),
        norm([out[0]*Math.sign(lean)*.45,1,out[2]*Math.sign(lean)*.45]),.3)
    }
  })
}

function creeper(f,p,h) {
  const { random } = f, phase = random()*tau
  foliage(f,p,h,leaf => {
    const w = .15+.11*random(), k = .66+.42*random()
    for (const turn of [0,PI*.46]) {
      const a = phase+turn, u = [cos(a)*w,0,sin(a)*w]
      const rows = samples(4,i => {
        const t = i/3, c = add(p,[.13*sin(phase+t*4)*t,-h*t,.1*sin(phase*2+t*5)*t])
        return [sub(c,u),add(c,u)]
      })
      leaf.card(spray.vine,rows,[.92*k,.95*k,.8*k],norm([-sin(a),.65,cos(a)]),.8)
    }
  },true)
}

function skiff(f) {
  const { paint,metal,light,glass,random } = f
  // Stranded on the port sponson with the nose down in the sedge.
  const yaw = .37, roll = .135
  function point(x,y,z) {
    const u = x*cos(roll)-y*sin(roll)
    return [-9.7+u*cos(yaw)+z*sin(yaw),y*cos(roll)+x*sin(roll)-.042*z,-68-u*sin(yaw)+z*cos(yaw)]
  }
  const shell = (layer,c,rows) => layer.loft(c,rows.map(([z,y,w,h,x=0]) =>
    [[-.63,-1],[.63,-1],[1,-.28],[1,.42],[.63,1],[-.63,1],[-1,.42],[-1,-.28]]
      .map(([u,v]) => point(x+w*u,y+h*v,z))))
  const lens = (layer,c,x,y,z,r,d,n=16) => layer.rod(c,point(x,y,z),point(x,y,z+d),r,n)
  shadow(f,-9.7,-68,6.3,7.7,3)
  for (const side of sides) shadow(f,-9.7+side*2.32,-68-side,2.1,5.2)
  shell(metal,carbon,[[-4.5,1.45,1.72,.76],[-2,1.52,2.23,1.12],[2.87,1.54,1.74,.92],[4.83,1.5,.93,.52]])
  shell(paint,bone,[[-4.65,1.91,1.68,.51],[-3.84,1.93,2.12,.92],[.62,1.94,2.09,.85],[3.51,1.84,1.69,.69],[4.63,1.66,.94,.48]])
  shell(paint,orange,[[-4.69,2.34,1.37,.21],[-3.64,2.68,1.62,.4],[1.4,2.65,1.59,.37],[2.68,2.49,1.27,.24]])
  shell(metal,blue,[[-.46,3.01,1.31,.25],[.21,3.27,1.02,.59],[1.29,3.27,.98,.51],[2.47,2.94,.77,.26]])
  shell(paint,salt,[[.05,3.75,.83,.13],[1.15,3.75,.83,.13],[1.55,3.58,.95,.075]])
  for (const s of sides) {
    const x = s*2.43
    // Twin flooded impellers with recessed vanes and sacrificial anodes.
    metal.tube(blue,[point(x,1,-4.55),point(x,1,-3.7),point(x,1,2.32),point(x,1,3.43)],[.62,.95,.91,.66],14)
    shell(paint,s===1 ? orange : rust,[[-4.27,1.35,.79,.49,x],[-2.83,1.4,.99,.73,x],[1.94,1.4,.96,.67,x],[3.12,1.18,.78,.41,x]])
    for (const z of [-3.72,-2.99,1.83,2.33]) {
      const y = z<0 ? 1.3 : 1.26
      shell(metal,iron,[[z,y,1.01,.89,x],[z+.12,y,1.01,.89,x]])
    }
    lens(metal,nickel,x,1,3.29,.695,.23)
    lens(metal,black,x,1,3.51,.54,.02)
    for (let i=0; i<9; i++) {
      const blade = (r,a) => point(x+r*cos(a),1+r*sin(a),3.56)
      const a = tau*i/9
      metal.face(iron,[blade(.13,a),blade(.49,a+.23),blade(.49,a+.55),blade(.14,a+.42)])
    }
    lens(paint,ochre,x,1,3.52,.18,.12,10)
    const rail = [point(x,2,-3.7),point(x,2.47,-3.48),point(x,2.45,.92),point(x,2,1.44)]
    metal.tube(nickel,rail,.052)
    for (let i=0; i<7; i++) {
      metal.beam(carbon,point(x-.51,2.142,-2.57+i*.31),point(x+.51,2.142,-2.57+i*.31),.043,.14)
    }
    metal.tube(carbon,[point(s*1.36,2.98,.09),point(s*1.94,2.46,1.32),point(x,2.31,2.12),point(s*1.38,1.89,3.98)],.086)
    paint.beam(orange,point(s*1.58,2.03,3.5),point(s*.74,1.66,4.76),.36,.13,Y)
    const nav = x+s*.59
    light.rod(s>0 ? mint : rose,point(nav,1.61,3.02),point(nav,1.61,3.23),.05)
  }

  // Wreck 12. The six empty flotation collars are still buckled to their
  // rail. The pale seams on their *inner* edges are deposits of salt.
  shell(metal,blue,[[3,1.97,.63,.36,2.43],[3.24,1.97,.63,.36,2.43]])
  const stripe = (x,y,w,h) => paint.face(bone,[
    point(x,y,3.25),point(x+w,y,3.25),point(x+w,y+h,3.25),point(x,y+h,3.25),
  ])
  stripe(2.17,1.74,.092,.46)
  stripe(2.08,2.1,.09,.1)
  for (const y of [1.74,1.929,2.12]) stripe(2.41,y,.316,.08)
  stripe(2.644,2.009,.082,.111)
  stripe(2.41,1.82,.082,.109)
  metal.tube(iron,[point(3.02,1.68,-3.33),point(3.57,2.47,-3.33),point(3.57,2.47,1.38),point(3.02,1.68,1.38)],.053)
  for (let i=0; i<6; i++) {
    const z = -2.94+i*.779
    const buckle = (x,y,d) => point(x,y,d+z)
    paint.tube(i===2 ? rust : orange,[
      buckle(3.59,1.55,-.18),buckle(3.64,2.21,-.15),buckle(3.59,2.43,0),
      buckle(3.64,2.21,.15),buckle(3.59,1.55,.18),
    ],[.133,.113,.087,.113,.133],7)
    for (const s of sides) {
      paint.rod(bone,buckle(3.66,2.03,.15*s),buckle(3.67,2.13,.15*s),.122)
      paint.rod(salt,buckle(3.71,1.56,.102*s),buckle(3.7,1.94,.064*s),.036,5,.016)
    }
    metal.rod(carbon,buckle(3.74,1.69,-.26),buckle(3.74,1.69,.26),.046,5)
  }

  // Pressure-sealed camera bar. The outer iris and three tiny ranging
  // apertures survive under a lip of chipped paint.
  shell(metal,blue,[[4.48,1.72,1.14,.61],[5.08,1.72,1.08,.56]])
  shell(paint,orange,[[4.48,2.25,.99,.1],[5.27,2.25,.94,.09]])
  for (const [c,z,r,d] of [[nickel,5.05,.495,.09],[carbon,5.14,.431,.19],[copper,5.33,.37,.046],[black,5.38,.335,.087]]) {
    lens(metal,c,.34,1.73,z,r,d,24)
  }
  lens(metal,0x18292c,.34,1.73,5.47,.285,.028,24)
  lens(metal,black,.34,1.73,5.5,.19,.014)
  for (let i=0; i<18; i++) {
    const a = tau*i/18
    signal(f,'iris',l => lens(l,mint,.34+.245*cos(a),1.73+.245*sin(a),5.494,.022,.016,5),a)
  }
  // A compass needle trapped in a lens of glass.
  lens(metal,copper,-.492,1.916,5.068,.236,.082,20)
  lens(metal,black,-.492,1.916,5.151,.196,.012,20)
  for (let i=0; i<12; i++) {
    const a = tau*i/12
    lens(paint,bone,-.492+sin(a)*.168,1.916+cos(a)*.168,5.164,.013,.012,5)
  }
  for (const s of sides) {
    paint.face(s===1 ? orange : bone,[point(-.54,1.916,5.179),point(-.444,1.916,5.179),point(-.492+s*.047,1.916+s*.153,5.179)])
  }
  glass.face(0xa9bdb8,samples(12,i => point(-.492+.214*sin(tau*i/12),1.916+.214*cos(tau*i/12),5.187)),.34)
  signal(f,'skiff',l => {
    lens(l,mint,.34,1.73,5.52,.052,.016)
    for (let i=0; i<3; i++) lens(l,warm,-.78+i*.21,1.59,5.089,.021,.034,8)
  })
  lens(light,pearl,.221,1.87,5.516,.034,.014,8)
  for (const s of sides) {
    for (const y of [1.45,1.98]) lens(metal,nickel,s*.957,y,5.062,.047,.044,6)
    const pane = [point(s*.84,3.79,1.45),point(s*.7,3.17,2.61),point(s*.06,3.17,2.61),point(s*.06,3.79,1.45)]
    glass.face(0x2f4744,pane,.78)
    metal.tube(iron,pane,.041,5,false)
  }
  // A single wet trail disappears up the windscreen and over the roof.
  for (let i=0; i<65; i++) {
    const t = i/64, x = .29+.126*sin(11*t)+.13*sin(66*t)
    const centre = t<.54 ? point(x,3.2+1.15*t,2.63-2.15*t) : point(x,3.895,1.13-(t-.54)*2.06)
    const h = .019+.016*cos(25*t)
    paint.face(i%4 ? 0x6d604a : 0x453a2d,rectangle(centre,[.019,0,0],t<.54 ? [0,h,-h] : [0,0,h]))
  }
  // Bent survey spar and a fractured folding collector still wired to it.
  const hinge = point(-1.13,2.43,-2.81), knee = point(-1.75,5.42,-3.24), top = point(-2.62,8.86,-3.04)
  metal.rod(iron,hinge,knee,.176,8,.122)
  paint.rod(bone,knee,top,.116,8,.066)
  metal.rod(carbon,top,up(top,1.06),.026)
  paint.rod(orange,up(top,-.39),top,.172)
  light.rod(warm,top,up(top,.17),.14)
  for (const [a,b] of [[top,point(2.1,2.27,-2.74)],[knee,point(-2.8,1.67,1.97)]]) {
    metal.tube(carbon,sag(a,b,.82),.023,5,false)
  }
  const panel = (u,v) => point(-2.86-u*2.38,1.72+u*3.39-.26*v,-3.96+v*4.21)
  metal.face(blue,[panel(0,0),panel(1,0),panel(1,1),panel(0,1)])
  for (let i=0; i<6; i++) for (let j=0; j<5; j++) {
    if (i+j>8 || (i===4 && j===2)) continue
    const chip = (u,v) => up(panel((i+u)/6,(j+v)/5),.032)
    metal.face((i+j)%3 ? 0x141d24 : 0x1c2a33,[chip(.02,.03),chip(.98,.03),chip(.98,.97),chip(.02,.97)])
  }
  for (const u of [0,.5,1]) metal.rod(copper,panel(u,0),panel(u,1),.076)
  for (const v of [0,1]) paint.rod(orange,panel(0,v),panel(1,v),.081)
  for (let i=0; i<18; i++) {
    const z = random()*4.64-3.37
    rosette(f,point(-2.23+random()*.64,1.94,z),.65+random()*1.21,8)
    if (i<10) creeper(f,point(-2.16+random()*.48,2.07,z+1.66),.8+random()*.87)
  }
  for (let i=0; i<12; i++) {
    const x = -.36-random()*1.18
    rosette(f,point(x,2.85,1.58+random()*.93),.38+random()*.87,7)
    if (i<6) creeper(f,point(-.79+x*.143,2.37,5.29),.42+random()*.8)
  }
  rosette(f,point(-1.43,2.8,-2.08),2.1,14)
  for (let i=0; i<7; i++) creeper(f,panel(1,random()),1.2+random()*1.76)
}

// A parabolic reflector assembled from mismatched replacement panels,
// with a separate feed horn suspended at the focus.
function reflector(f,p) {
  const { metal,paint,light } = f, axis = norm([-.56,.48,.79])
  const u = norm(cross(Y,axis)), v = cross(axis,u)
  function dish(i,r) {
    const a = tau*i/24
    return add(add(p,mul(axis,r*r*.055)),add(mul(u,r*cos(a)),mul(v,r*sin(a))))
  }
  const focus = add(p,mul(axis,4.52))
  for (let i=0; i<24; i++) {
    const c = i===16 || i===17 ? orange : i%5===0 ? nickel : bone
    for (const [r,R] of [[.65,2.5],[2.5,4.35],[4.35,6.24],[6.24,7.32]]) {
      if (i===21 && r>4) continue
      paint.face(c,[dish(i+.026,r),dish(i+.974,r),dish(i+.974,R),dish(i+.026,R)])
    }
    metal.rod(blue,dish(i,7.31),dish(i+1,7.31),.095)
    if (i%2===0) metal.tube(iron,[.65,2.5,4.35,6.24,7.25].map(r => dish(i,r)),.061,5,false)
    if (i%6===0) metal.rod(blue,dish(i,5.96),focus,.076)
  }
  metal.rod(carbon,sub(p,mul(axis,1.77)),add(p,mul(axis,.24)),1.06,16,.89)
  paint.rod(orange,sub(focus,mul(axis,1.2)),focus,.77,12,.53)
  light.rod(mint,focus,add(focus,mul(axis,.19)),.38,12)
}

function derrick(f) {
  const { paint,metal,light } = f
  const x = -1.86, z = -97.2
  shadow(f,x,z,5.7,5.3,16)
  // Four-legged battered tower. The crosshead is cantilevered over the well.
  paint.box(iron,[x,.31,z],5.8,.63,5.63)
  for (const s of sides) for (const t of sides) {
    const foot = [x+2.17*s,.54,z+2.09*t], head = [x+.85*s,19.67,z+.86*t]
    metal.box(carbon,up(foot,.36),1.16,.92,1.16)
    paint.rod(orange,foot,head,.276,8,.152)
    paint.rod(bone,mix(foot,head,.1),mix(foot,head,.24),.28)
    for (let i=0; i<6; i++) {
      const a = mix(foot,head,i/6), b = mix(foot,head,(i+1)/6)
      const across = i%2===0
      metal.rod(iron,a,across ? [2*x-b[0],b[1],b[2]] : [b[0],b[1],2*z-b[2]],.081,5)
      metal.rod(nickel,a,[2*x-a[0],a[1],a[2]],.078,5)
    }
  }
  for (const h of [6.8,15.3,19.56]) {
    const w = h<9 ? 5.25 : 4.13
    metal.box(blue,[x,h,z],w+.35,.29,w+.33)
    paint.box(ochre,[x,h+.19,z],w+.38,.095,w+.34)
    for (const s of sides) {
      for (const t of sides) metal.rod(iron,[x+s*w/2,h,z+t*w/2],[x+s*w/2,h+1.24,z+t*w/2],.047)
      metal.rod(bone,[x-w/2,h+1.24,z+s*w/2],[x+w/2,h+1.24,z+s*w/2],.053)
      metal.rod(bone,[x+s*w/2,h+1.24,z-w/2],[x+s*w/2,h+1.24,z+w/2],.053)
    }
  }
  for (const s of sides) {
    metal.rod(iron,[x+s*.37,.65,z+2.39],[x+s*.37,7.95,z+2.39],.056)
    paint.beam(orange,[-5.23,15.54,z+s*.44],[4.97,15.54,z+s*.44],.62,.32)
    metal.rod(blue,[x,20.04,z+s*.44],[4.84,15.65,z+s*.44],.117)
    metal.rod(iron,[x,11.53,z+s*.44],[2.06,15.48,z+s*.44],.13)
  }
  for (let i=0; i<20; i++) {
    const y = 1+i*.342
    metal.rod(nickel,[x-.37,y,z+2.39],[x+.37,y,z+2.39],.04)
  }
  paint.box(blue,[-4.52,14.48,z],2.34,1.99,2.24)
  for (let i=0; i<5; i++) paint.box(ochre,[-5.38+i*.425,14.48,z+1.15],.16,1.8,.09)
  metal.rod(iron,[x,18.9,z],[x,22.22,z],.76,10)
  metal.rod(nickel,[x,21.82,z],[x-1.3,23,z+2.17],.38,10)
  reflector(f,[x-1,23.23,z+1.47])
  metal.rod(carbon,[x,18.9,z-1.5],[x+1.9,29.96,z-1.5],.059)
  light.rod(rose,[x+1.9,29.94,z-1.5],[x+1.9,30.39,z-1.5],.128)
  // Drum, guide wheel and two exposed halves of the same wire rope.
  for (const [cx,y,r] of [[x,8.68,.89],[x,16.24,.55],[4.42,16.24,.55]]) {
    const hub = [cx,y,z]
    metal.rod(carbon,sub(hub,mul(Z,.48)),add(hub,mul(Z,.48)),r,16)
    for (const s of sides) {
      const side = add(hub,mul(Z,.5*s))
      paint.rod(ochre,side,add(side,mul(Z,.09*s)),r+.079,16)
      metal.rod(blue,side,add(side,mul(Z,.19*s)),r*.56,12)
    }
  }
  metal.tube(carbon,[[-2.74,8.68,z],[-2.41,16.24,z],[-2.19,16.69,z],[x,16.79,z],[4.42,16.79,z],[4.86,16.54,z],[4.97,16.24,z]],.071)
  paint.box(bone,[4.42,15.06,z],1.6,1.04,1.47)
  for (const s of sides) light.box(warm,[4.42+s*.54,14.92,z+.742],.18,.54,.023)
}

const well = [4,0,-97.2]
function hydrophone(f) {
  const { paint,metal,light,tackle,pulse } = f
  derrick(f)
  shadow(f,well[0],well[2],4.72,4.65)
  const level = h => up(well,h)
  // A recessed wet iris seen through the open sampling collar.
  metal.rod(blue,level(-.09),level(.17),3.11,36)
  metal.rod(black,level(.17),level(.218),2.29,36)
  for (const [h,r,w,c] of [[.31,2.14,.13,iron],[.39,2.36,.084,copper],[.17,3,.11,carbon]]) {
    metal.hoop(c,level(h),Y,r,w,36)
  }
  light.hoop(mint,level(.242),Y,1.98,.035,36)
  for (let i=0; i<24; i++) {
    const a = tau*i/24
    const tile = h => [[a-.115,2.38],[a-.115,3.04],[a+.115,3.04],[a+.115,2.38]]
      .map(([t,r]) => radial(well,t,r,h))
    paint.loft(i%3===0 ? ochre : salt,[tile(.23),tile(.47)])
    const bolt = radial(well,a,2.87,.46)
    metal.rod(carbon,bolt,up(bolt,.072),.073,6)
    const tip = radial(well,a-.21,1.27,.234)
    metal.face(blue,[radial(well,a,1.91,.239),radial(well,a+.23,1.91,.239),tip])
    if (i%3===0) light.rod(mint,radial(well,a,2.44,.478),radial(well,a,2.76,.48),.034)
  }
  pool(f.spill,level(.254),1.91,1.91,mint,.1)
  // Bed-mounted acoustic preamplifier, braided lead and exposed level meters.
  const x = 5.72, z = -94.08
  metal.box(carbon,[x,.52,z],.94,1.02,.67)
  paint.box(orange,[x,1.22,z],1.42,.91,.84)
  metal.box(blue,[x,1.26,z+.43],1.24,.67,.049)
  metal.box(black,[x-.18,1.29,z+.458],.719,.437,.044)
  for (let i=0; i<3; i++) {
    const p = [x+.381,1.06+i*.197,z+.45]
    metal.rod(i===2 ? copper : nickel,p,add(p,[0,0,.116]),.072,10)
  }
  signal(f,'hydrophone',l => {
    // Two tide records share a single high-water mark.
    for (let i=-12; i<=12; i++) {
      for (const [period,c] of [[.74,mint],[.45,warm]]) {
        const y = 1.29+.146*cos(period*i)
        if (i!==0) l.box(c,[x-.18+i*.026,y,z+.486],.019,.038,.012)
      }
    }
    l.box(pearl,[x-.18,1.29,z+.486],.014,.36,.012)
  })
  for (const s of sides) {
    metal.tube(carbon,[[x+s*.67,1.02,z],[x+s*.86,.98,z],[x+s*.91,.58,z-.19],[x+s*.74,.34,z-.62]],.067)
  }
  // Lower tackle. Only the free length of the rope changes during the lift.
  const first = tackle.count
  for (const s of sides) {
    const a = [.48+.48*s,13.8,0], b = [s*.21,1.83,0]
    tackle.rod(blue,a,b,.037)
  }
  f.hoist = { first, end:tackle.count }
  tackle.rod(iron,[0,1.63,-.27],[0,1.63,.26],.394,14)
  tackle.rod(ochre,[0,1.63,.22],[0,1.63,.37],.276,14)
  tackle.rod(carbon,[0,1.63,.37],[0,1.63,.42],.131,10)
  tackle.rod(copper,[0,1.36,0],[0,.96,0],.19,10,.46)
  // A pearl suspended inside interleaved swept fins, still trailing roots.
  for (let i=0; i<9; i++) {
    const a = tau*i/9
    const row = (t,r,y,w) => [-w,0,w].map(s => radial([0,y,0],a+t+s,r*(s===0 ? 1.14 : 1)))
    const rows = [row(0,.31,1.06,.19),row(.43,.87,.53,.27),row(1,.96,-.26,.23),row(1.62,.51,-.97,.18),row(2,.26,-1.39,.02)]
    for (let j=1; j<rows.length; j++) for (let s=0; s<2; s++) {
      tackle.face(s ? 0x3d5450 : 0x2c3d40,[rows[j-1][s],rows[j-1][s+1],rows[j][s+1],rows[j][s]])
    }
    pulse.tube(i%3 ? mint : warm,rows.map(r => r[1]),[.004,.011,.008,.006,.003],5,false)
    const end = rows[4][1]
    tackle.tube(verdigris,[end,radial(end,a,.17,-.19),radial(end,a+.51,.21,-.36-i*.036)],[.037,.018,.003],5,false)
  }
  pulse.tube(pearl.map(c => c*.62),[[0,.85,0],[0,.45,0],[0,.19,0],[0,-.1,0],[0,-.36,0],[0,-.72,0],[0,-.99,0]],[.05,.31,.46,.5,.43,.21,.03],18)
  for (const y of [-.49,0,.49]) tackle.hoop(copper,[0,y,0],Y,1.078-.55*y*y,.038)
}

// Water works on the far bank. Sludge cones and filter columns share a
// maintenance deck. Two flanged elbows dive into the shallow tidal channel.
function works(f) {
  const { metal,paint,light } = f
  shadow(f,-34,-90,15,10,10)
  metal.box(blue,[-34,.51,-91],20,1.04,12)
  paint.box(salt,[-34,1.26,-91],20.1,.46,12.13)
  const columns = [[-38.8,-91.4,3.92,11.3],[-30.9,-93.65,3.37,15.45],[-26.5,-88.1,1.31,9.47],[-29.52,-87.9,1.24,8.15]]
  for (const [x,z,r,h] of columns) {
    const centre = y => [x,y,z]
    const n = r>2 ? 24 : 14
    metal.rod(iron,centre(1.32),centre(3.56),r*.56,n,r)
    paint.rod(r>2 ? bone : verdigris,centre(3.52),centre(h),r,n)
    metal.rod(blue,centre(h),centre(h+.94),r,n,r*.42)
    paint.rod(orange,centre(h+.94),centre(h+1.34),r*.44,n)
    metal.rod(iron,centre(h+1.34),centre(h+1.6),r*.29,n)
    for (const y of [3.54,h*.68,h-.23]) metal.rod(nickel,centre(y-.13),centre(y+.13),r+.085,n)
    paint.rod(r>2 ? orange : ochre,centre(h-1.71),centre(h-.77),r+.041,n)
    if (r>2) {
      const y = h-2.64
      // The two tide gauges carry the same red high-water line.
      const mark = (a,b,lo,hi,radius,c) => paint.face(c,[
        radial(centre(lo),a,radius),radial(centre(lo),b,radius),
        radial(centre(hi),b,radius),radial(centre(hi),a,radius),
      ])
      mark(1.018,1.279,3.78,y-.39,r+.055,blue)
      for (let i=0; 4+i*.34<y-.5; i++) {
        const h = 4+i*.34
        mark(1.044,i%3 ? 1.163 : 1.248,h,h+.068,r+.083,salt)
      }
      mark(.979,1.295,6.13,6.29,r+.126,orange)
      metal.rod(blue,centre(y-.26),centre(y),r+.67,n)
      metal.hoop(ochre,centre(y+1.09),Y,r+.61,.058,n)
      for (let i=0; i<12; i++) {
        const post = radial(centre(y),tau*i/12,r+.61)
        metal.rod(iron,post,up(post,1.1),.051,5)
      }
      for (const s of sides) {
        const a = [x+s*.44,1.48,z+r+.76]
        metal.rod(blue,a,up(a,y-.57),.08)
      }
      for (let i=0; i<(y-1.44)/.43; i++) {
        const step = [x-.44,1.67+i*.43,z+r+.76]
        metal.rod(nickel,step,add(step,[.88,0,0]),.045,5)
      }
      light.rod(rose,centre(h+1.61),centre(h+1.93),.16)
      for (const s of sides) {
        const a = radial(centre(1.45),PI/2+s*.76,r+.13)
        metal.rod(s>0 ? rust : blue,a,up(a,h-1.48),.137)
      }
    }
  }
  // Elevated manifold and a shaded pump house with louvred vents.
  metal.tube(iron,[[-38.8,12.78,-91.4],[-38.8,18.01,-91.4],[-38.07,18.73,-91.4],[-31.7,18.73,-93.65],[-30.9,18,-93.65],[-30.9,16.8,-93.65]],.38,12)
  paint.box(blue,[-35.33,2.91,-84.37],9.65,5.1,4.34)
  paint.box(orange,[-35.33,5.47,-84.37],10.04,.35,4.85)
  for (let i=0; i<4; i++) {
    const x = -38.82+i*2.34
    paint.box(salt,[x,2.84,-82.16],2.23,4.62,.22)
    metal.box(carbon,[x,3.36,-82.02],1.91,2.24,.15)
    for (let j=0; j<7; j++) metal.box(iron,[x,2.58+j*.257,-81.91],1.79,.12,.18)
    light.box(warm,[x,1.36,-82.024],.62,.045,.09)
  }
  for (let i=0; i<2; i++) {
    const z = -87.7+2.52*i, x = -15.74-i*2.76, y = 2.64-i*.84
    const inlet = [x,0,z]
    const path = [[i ? -31 : -29.42,y,z],[x-1.33,y,z],[x-.54,y-.19,z],[x,y-.87,z],[x,.06,z]]
    metal.tube(i ? verdigris : iron,path,.51,14)
    for (let k=-27; k<x-1.6; k+=2.36) metal.rod(i ? copper : nickel,[k,y,z],[k+.14,y,z],.608,12)
    paint.rod(ochre,inlet,up(inlet,.84),.83,16,.65)
    for (const k of [-23.38,-20.35]) {
      const a = [k,0,z]
      metal.box(blue,up(a,.26),1.35,.51,1.29)
      paint.rod(salt,a,up(a,y-.33),.33,8)
    }
    shadow(f,x,z,1.84,1.62)
    pool(f.spill,up(inlet,.026),2.92,1.78,mint,.064)
    // Broken sky reflections where the tide meets the intake baskets.
    for (let j=0; j<4; j++) {
      const r = 1.09+j*.37, angle = j*2.43+i
      for (let k=0; k<7; k++) {
        const a = angle+k*.21, b = a+.21, w = .056*sin((k+.5)*PI/7)
        f.spill.face(pearl,[radial(inlet,a,r,.029),radial(inlet,b,r,.029),
          radial(inlet,b,r+w,.029),radial(inlet,a,r+w,.029)],.13-j*.022)
      }
    }
  }
  // Cable sag leaves the water and the western service road clear.
  const pylon = [-24.77,11.72,-93.21]
  metal.rod(blue,[-24.77,1.36,-93.21],pylon,.23,8,.14)
  metal.box(iron,pylon,.54,.28,2.73)
  for (const i of [-1,0,1]) {
    const a = add(pylon,[0,.31,i]), b = [-3.61,15.68,-97.2+i]
    paint.rod(orange,up(a,-.23),up(a,.19),.129)
    metal.tube(carbon,sag(a,b,3.4+.32*i,18),.047,5,false)
  }
}

// A bell is a hollow, fluted seed case. Its stem, transparent skirt and
// luminous clapper share a pivot but not the same material.
function chime(f,p,length,r,i) {
  const { bell, thread } = f, start = bell.count, first = thread.count
  const colour = [0x9db5ab,0xa3b0b4,0xb59d82,0x94a894][i%4]
  const flame = i%4===2 ? warm : mint, at = t => up(p,-length*t)
  thread.rod(flame,p,at(.98),r*.021,5)
  const rings = [[.16,.15],[.23,.94],[.32,.71],[.74,.62],[.89,1.04]]
    .map(([t,w]) => circle(at(t),Y,r*w,8))
  for (let j=1; j<rings.length; j++) {
    const a = rings[j-1], b = rings[j]
    for (let k=0; k<8; k++) {
      const next = (k+1)%8
      bell.face(k%3===0 ? bone : colour,[a[k],a[next],b[next],b[k]],k%3===0 ? .5 : j===3 ? .2 : .32)
    }
  }
  for (let k=0; k<8; k+=2) {
    thread.tube(k===2 ? pearl.map(c => c*.3) : flame.map(c => c*.2),rings.map(row => row[k]),r*.013,4,false)
    const tip = radial(at(.99),-tau*(k+.5)/8,1.19*r)
    bell.face(colour,[rings[4][k],rings[4][k+1],tip],.42)
  }
  thread.rod(flame,at(.92),at(.958),r*.2,9)
  bell.rod(copper,at(.113),at(.171),.44*r,8)
  f.swings.push({ start, end:bell.count, first, last:thread.count, y:p[1], phase:p[0]*.56+p[2]*.34 })
}

function helmet(f) {
  const { metal,paint,wood,bell,thread } = f
  const p = [34.43,1.57,-127.38], at = (x,y,z) => add(p,[x,y,z])
  metal.rod(blue,at(0,-.92,0),at(0,-.31,0),.22,10,.31)
  paint.rod(ochre,at(0,-.41,0),at(0,-.27,0),.38,16)
  metal.tube(copper,[at(0,-.29,0),p,at(0,.23,0),at(0,.32,0)],[.3,.34,.251,.111],16)
  metal.rod(iron,at(0,0,.114),at(0,0,.294),.281,20)
  metal.rod(black,at(0,0,.29),at(0,0,.306),.234,20)
  metal.hoop(nickel,at(0,0,.311),Z,.238,.022,20)
  for (let i=0; i<10; i++) {
    const x = .266*cos(tau*i/10), y = .266*sin(tau*i/10)
    metal.rod(copper,at(x,y,.283),at(x,y,.315),.014,6)
  }
  for (const s of sides) {
    paint.rod(orange,at(.28*s,0,0),at(.39*s,0,0),.131,12)
    metal.rod(blue,at(.39*s,0,0),at(.43*s,0,0),.092,10)
    metal.rod(iron,at(.12*s,-.176,.32),at(.12*s,.176,.32),.012)
  }
  wood.tube(verdigris,[[35.9,.65,-129],at(.84,-.22,-.72),at(.77,.11,-.15),at(.56,.12,0),at(.392,0,0)],[.104,.091,.067,.049,.028])
  // A single bubble detaches from the open earpiece at a time.
  const origin = at(-.39,.107,0), start = bell.count, first = thread.count
  const rim = circle(origin,Y,.063,8)
  for (let i=0; i<8; i++) {
    const a = rim[i], b = rim[(i+1)%8]
    for (const s of sides) bell.face(0x89fcf4,[a,b,up(origin,.073*s)],[.77,.77,.14])
  }
  thread.rod(pearl,add(origin,[-.03,.021,.035]),add(origin,[-.01,.042,.033]),.011,5)
  f.bubble = { origin,start,end:bell.count,first,last:thread.count }
}

// Old wood between the grafted glass. A spline through the same joints with
// burls and a slight wander, so no limb reads as a turned cone.
function limb(wood,c,joints,radii,n,phase) {
  const last = joints.length-1, count = last*4
  const at = i => joints[clamp(i,0,last)]
  const path = samples(count+1,k => {
    const u = k/4, i = Math.min(last-1,Math.floor(u)), t = u-i
    const [a,b,c1,d] = [at(i-1),at(i),at(i+1),at(i+2)]
    return b.map((v,q) => v+.5*t*(c1[q]-a[q]+t*(2*a[q]-5*v+4*c1[q]-d[q]+t*(3*(v-c1[q])+d[q]-a[q]))))
  })
  // Keep both ends on the exact joints used by the chimes and helmet lead.
  wood.tube(c,path,path.map((_,k) => {
    const u = k/4, i = Math.min(last-1,Math.floor(u)), t = u-i
    return (radii[i]+(radii[i+1]-radii[i])*t)*(1+.13*sin(k*2.3+phase)+.08*sin(k*5.1+phase*3))
  }),n)
}

function orchard(f) {
  const { paint,metal,glass,light,random,wood } = f
  // The roof follows a sequence of shell ribs, with missing panes on the
  // windward end. The middle aisle is deliberately left open to the sky.
  const rib = (i,j) => {
    const a = PI*j/16, rise = sin(a)
    return [34-11.66*cos(a),.61+(16.4+2.36*sin(i*.84))*rise,-120-i*4.18+rise*1.7]
  }
  for (let i=0; i<=5; i++) {
    const path = samples(17,j => rib(i,j))
    paint.tube(i===0 ? bone : verdigris,path,i===0 ? .29 : .194,8)
    for (const j of [0,16]) {
      const a = rib(i,j)
      metal.box(blue,a,1.62,1.27,1.73)
      paint.box(ochre,up(a,.81),1.23,.52,1.24)
      shadow(f,a[0],a[2],3.23,3.45,5)
    }
    if (i===5) continue
    for (let j=0; j<16; j++) {
      const a = rib(i,j), b = rib(i+1,j)
      if (j%2===0) metal.rod(iron,a,b,.1)
      if (j<1 || (j>=7 && j<=8) || j===15 || (j<6 && (j+i*5)%4===1)) continue
      const c = rib(i+1,j+1), d = rib(i,j+1)
      glass.face(j%3 ? 0x5d6f69 : 0x7b8a82,[a,b,c,d],[.24,.28,.2,.17])
      if ((j+i)%3===0) metal.rod(nickel,a,c,.041,5)
      if (i===0 && j%2===0) light.rod(mint,add(a,[0,0,.3]),add(d,[0,0,.3]),.035)
    }
    metal.rod(iron,rib(i,16),rib(i+1,16),.1)
    for (const j of [2,14]) {
      if (i===0) continue
      const anchor = rib(i,j)
      for (let k=0; k<4; k++) creeper(f,add(anchor,[0,0,k*.49]),1.02+random()*3.56)
    }
  }
  for (const x of [22.34,45.66]) {
    metal.box(blue,[x,.16,-130.46],.96,.34,20.92)
    paint.box(verdigris,[x,.41,-130.46],.41,.22,20.92)
  }
  metal.box(blue,[34,.36,-141.16],24.82,.78,1.67)
  for (let j=1; j<16; j++) {
    const top = rib(5,j), base = [top[0],.64,-141.16]
    metal.rod(iron,base,top,.113)
    if (j%2) metal.rod(copper,[22.32,.78,-141.16],top,.053)
  }
  // Rings of a hydroponic tank are all that hold the root mass in.
  const bed = [35,0,-131.8]
  shadow(f,35,-131.8,9.36,8.65,12)
  metal.rod(blue,bed,up(bed,.73),4.43,30)
  paint.rod(salt,up(bed,.23),up(bed,.54),4.48,30)
  metal.hoop(copper,up(bed,.72),Y,4.38,.146,32)
  for (let i=0; i<24; i++) {
    const a = i*tau/24, p = radial(bed,a,3.96,.67)
    const size = .51+random()*.97
    rosette(f,p,p[2]>-128.56 && p[0]<36 ? .26*size : size,8)
    if (i%3===0) {
      const clamp = radial(bed,a,4.42,.48)
      metal.box(iron,clamp,.38,.93,.32,-a)
      light.box(mint,up(clamp,.49),.23,.034,.18,-a)
    }
  }
  // A spiral of living branches curls up, then unfurls into hanging organs.
  for (let i=0; i<12; i++) {
    const a = i*2.4, h = 6.1+i*.68, spread = 5.4+1.26*cos(i*1.45)
    const p = radial(bed,a,2.87,.68), trunk = radial(bed,a+.52,1.01,h*.34)
    const joint = radial(bed,a+1.1,2.16,h*.78), end = radial(bed,a+1.49,spread,h)
    const tip = radial(end,a+1.61,.88,.94)
    limb(wood,timber[i%3],[p,trunk,joint,end,tip],[.4,.31,.2,.105,.02],9,i)
    for (const s of sides) {
      const elbow = radial(mix(joint,end,.63),a+s*.91,1.36,.96)
      limb(wood,timber[(i+1)%3],[mix(joint,end,.51),mix(mix(joint,end,.57),elbow,.55),elbow],[.1,.068,.03],6,i+s)
      const fan = radial(elbow,a+s*.42,1.28,.89)
      glass.face(s>0 ? 0x8d9a7c : 0x7f9488,[mix(joint,elbow,.45),elbow,fan],.3)
      chime(f,elbow,Math.min(elbow[1]-2.72,2.57+random()*2.47),.153+random()*.131,i*2+(s>0 ? 1 : 0))
    }
    chime(f,end,Math.min(h-2.72,3.28+random()*3.18),.27+random()*.13,i)
  }
  // The low branch presents one full-size instrument at visor height.
  const fork = [33.1,5.36,-127.42]
  limb(wood,timber[0],[[36,.64,-131.4],[34.92,3.25,-130.38],[33.66,5.93,-128.75],fork],[.3,.22,.125,.05],9,3)
  chime(f,fork,4.61,.44,0)
  const twig = [31.15,3.36,-127.38]
  wood.tube(verdigris,[fork,[32.26,3.36,-127.38],twig],[.046,.044,.019])
  for (let i=0; i<5; i++) chime(f,add(twig,[.274*i,0,0]),i<2 ? 1.37 : .65,.076,i)
  helmet(f)
  signal(f,'orchard',l => {
    for (let i=0; i<11; i++) {
      const p = radial(bed,PI*.43+i*.064,4.52,.39)
      l.box(i===5 ? warm : mint,p,.126,.17,.103)
    }
  })
}

// Sitka on the storm line. The lower trunk is bare with broken stubs, then
// uneven whorls of drooping boughs close over a dark core. Each bough is a
// bent spray with a second hanging spray beneath it.
function pine(f,x,z,h) {
  const { wood,fir,random } = f
  const lean = h*(.012+random()*.034), width = .0205*h, root = [x,0,z], wander = random()*tau
  const stem = t => [x+lean*t*t+.012*h*sin(t*5+wander)*t,h*t,z-.3*sin(t*3)]
  const angles = samples(7,i => i*tau/7+.28*random())
  wood.tube(timber[1],[0,.06,.17,.34,.51,.68,.82,.94,1].map(stem),
    [1.42,1.1,1,.84,.63,.42,.25,.11,.03].map(t => width*t),10)
  for (const a of angles) {
    // Buttress roots enter the silt well inside the collision footprint.
    const reach = 1.06+.16*random()
    wood.tube(timber[2],[radial(root,a,reach,-.12),radial(root,a+.09,.62,.1),radial(root,a,width*.9,.42),stem(.075)],
      [.05,.12,.17,width*.62],6,false)
  }
  f.colliders.push([x-1.44,z-1.45,x+1.44,z+1.45])
  shadow(f,x,z,width*7,width*6.6)
  // Dead snags below the live crown.
  for (let i=0; i<7; i++) {
    const p = stem(.2+.022*i), a = i*2.4+wander, l = .5+random()*1.25
    if (p[1]<3) continue
    wood.tube(timber[0],[p,radial(p,a,l*.6,-.05),radial(p,a+.15,l,-.24*l)],[.055,.032,.008],5,false)
  }
  const whorls = Math.round(12+h*.23)
  for (let j=0; j<whorls; j++) {
    const s = j/(whorls-1), t = .27+.7*s, n = s>.82 ? 5 : s>.5 ? 6 : 7
    // A crown shades itself. Keep only the sunward shell light in tone.
    const reach = (.055+.205*(1-s)**.86)*h
    for (let i=0; i<n; i++) {
      if (s<.6 && random()<.13) continue
      const a = i*tau/n+j*1.13+.45*(random()-.5), p = stem(t+.018*(random()-.5))
      const r = reach*(.62+.5*random()), droop = r*(.2+.3*random())*(1-.55*s), lift = r*(s>.8 ? .5 : .1)
      const across = [-sin(a),0,cos(a)], w = r*(.33+.1*random())
      const at = (k,side,drop=0) => {
        const c = add(p,[r*k*cos(a),lift*k-droop*k*k-drop,r*k*sin(a)])
        const q = add(c,mul(across,w*side))
        q[1] = Math.max(2.72,q[1]-.17*w*side*side)
        return q
      }
      const tone = (.6+.5*random())*(.78+.3*s), warmth = random()<.12 ? 1.25 : 1
      const tint = [tone*warmth,tone*1.01,tone*.9]
      const normal = [[cos(a)*.35,.94,sin(a)*.35],[cos(a)*.6,.8,sin(a)*.6],[cos(a)*.85,.52,sin(a)*.85]].map(norm)
      fir.card(spray.fir,[.02,.52,1.03].map(k => [at(k,-1),at(k,1)]),tint,normal,.34)
      if (s<.86) {
        // Secondary branchlets hang from the same limb.
        const under = k => [at(k,0,w*.62),at(k,0,-.1*w)]
        fir.card(spray.fir,[.08,.55,.94].map(under),tint.map(c => c*.72),normal,.3)
      }
    }
  }
  const top = stem(.985)
  for (const a of [wander,wander+PI/2]) {
    const u = [cos(a)*.036*h,0,sin(a)*.036*h]
    fir.card(spray.fir,[[sub(up(top,-.07*h),u),add(up(top,-.07*h),u)],[sub(up(top,.03*h),u),add(up(top,.03*h),u)]],
      [.95,1,.82],[0,1,0],.5)
  }
  if (z>-90) {
    for (let i=0; i<5; i++) {
      const a = angles[i]
      rosette(f,radial(root,a,1.16,.04),.84+random()*1.4)
      if (i<3) creeper(f,radial(stem(.34),a,width*.9),h*(.1+.1*random()))
    }
  }
}

function banks(f) {
  const { random } = f
  // Leave windows onto the two horizon silhouettes, especially the broken
  // roof behind the near trees on the east bank.
  for (const tree of [
    [-19,-64.3,18.4],[-23,-69.8,13.7],[16.9,-63.2,19.7],[20.8,-67.3,14.8],
    [-49.9,-79,20.9],[-52,-91,15.1],[-49.6,-107,23.5],[-44.2,-112,15.8],
    [-12.7,-119,24.3],[-9,-127.4,17.2],[-16.5,-131,18.5],[6.3,-145.1,22.1],
    [12.8,-139.3,28.3],[15.9,-146,16.8],[48.9,-97.7,24],[44.6,-102,17.2],
    [51,-112,20.1],[51.9,-139,16.4],
  ]) pine(f,...tree)
  for (const [x,z,size,n] of [
    [-12.8,-64.1,1.42,15],[-6.4,-68.7,1.29,8],[-9.6,-62.6,.67,9],[-14.6,-86.3,1.26,9],
    [-24.1,-84.6,1.85,11],[-40,-82.4,1.4,12],[-2.7,-94.5,1.21,11],[.68,-98.8,1.14,9],
    [22.6,-121.6,2.23,12],[45.3,-121.7,1.96,8],[41.9,-137,2.56,12],
    [10.1,-60.7,1.61,9],[14.4,-72.7,1.96,10],[-12.7,-75.1,1.76,8],[29.6,-101.1,1.98,10],
  ]) {
    shadow(f,x,z,3.21,2.37)
    for (let i=0; i<n; i++) {
      const p = radial([x,0,z],i*2.4,random()*2.25), r = size*(.41+random()*.73)
      rosette(f,p,r,8)
      if (i%3) continue
      // Last season's stand, gone to straw and leaning with the wind.
      foliage(f,p,r*1.5,leaf => {
        const a = random()*tau, u = [cos(a)*r*.34,0,sin(a)*r*.34], k = .8+.3*random()
        const row = t => {
          const c = add(p,[.34*r*t*t,r*1.55*t,.16*r*t*t])
          return [sub(c,u),add(c,u)]
        }
        leaf.card(spray.sedge,[row(0),row(.5),row(1)],[1.28*k,1.03*k,.66*k],norm([.2,1,.1]),.34)
      })
    }
  }
}

// Tiny in-memory maps, shared across all the fittings and all the air sprites.
// Albedo and relief follow the same runnels in the oxidised paint.
function texture(T,size,sample,repeat=false) {
  const pixels = new Uint8Array(size*size*4)
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const [value,alpha] = sample((x+.5)*2/size-1,(y+.5)*2/size-1,x)
    const i = (y*size+x)*4
    pixels[i] = pixels[i+1] = pixels[i+2] = Math.round(255*clamp(value,0,1))
    pixels[i+3] = Math.round(255*clamp(alpha,0,1))
  }
  const map = new T.DataTexture(pixels,size,size)
  if (repeat) map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

function patina(T,random) {
  const streak = samples(128,() => random()**5)
  return texture(T,128,(x,y,i) => {
    const salt = sin(PI*(7*x+3*y)+sin(PI*6*y))*sin(PI*(x-5*y))
    const run = streak[i]*(.5+.5*cos(PI*y+6*streak[i]))
    return [.8+.16*random()+.054*salt-.18*run-.24*random()**28,1]
  },true)
}

// Camera-facing wisps sit low over the water. A second draw carries the
// windborne seeds and tiny specular flashes on the wet glass and fittings.
function air(T,root,random,materials,haze) {
  const map = haze ? texture(T,96,(x,y) => {
    const drift = sin(11*x+sin(8*y))+sin(18*y+3*x)+sin(32*x-19*y)
    return [1,Math.max(0,1-x*x-y*y)**2*(.82+.117*drift+.09*random())]
  }) : texture(T,48,(x,y) => {
    const r = x*x+y*y
    return [1,Math.max(0,1-r)**2*(.45+.55*Math.exp(-r*9))]
  })
  const sprites = []
  function addSprite(p,w,h,c,gain,drift=0,hoisted=false) {
    sprites.push({p,w,h,c,gain,drift,hoisted,phase:random()*tau})
  }
  if (haze) {
    for (const [x,z,w] of [[-20,-87,18],[-35,-82,14],[-39,-110,24],[-13,-127,21],[16,-142,26],[48,-108,17]]) {
      for (let i=0; i<3; i++) addSprite([x,1.13+i*1.66,z-i*1.67],w,2.84+i,0xaab6b4,.29,4.8)
    }
    for (const [x,y,z,r] of [[-30.9,17.01,-93.65,2.8],[-38.8,12.88,-91.4,2.1],[4,.44,-97.2,1.06]]) {
      for (let i=0; i<6; i++) addSprite([x+i*r*.39,y+i*r*.39,z],r*(1+i*.22),r*.82,0xb3bcb8,.2-i*.021,r*.46)
    }
  } else {
    for (const [x,y,z,r] of [[-8,2,-63,11],[10,1,-64,8],[-17,1,-84,12],[4,3,-97,9],[34,6,-130,10],[22,1,-107,12]]) {
      for (let i=0; i<45; i++) {
        const p = radial([x,y,z],random()*tau,r*random(),(random()-.23)*4.82)
        p[1] = Math.max(.79,p[1])
        const size = .064+random()*.153
        addSprite(p,size*.21,size*.26,random()>.43 ? [.62,.6,.5] : [.72,.6,.36],.5,1.63+random()*1.84)
      }
    }
    for (let i=0; i<22; i++) {
      addSprite(radial([35,0,-131.8],i*2.4,random()*4.61,1.82+random()*8.2),.17,.18,mint,.16)
    }
    addSprite([-7.56,1.54,-62.85],.27,.25,mint,.2)
    addSprite([4,2.56,-96.03],1.5,1.5,mint,.11,0,true)
  }
  const geometry = new T.BufferGeometry(), uv = [], indices = []
  const pos = new T.BufferAttribute(new Float32Array(12*sprites.length),3).setUsage(T.DynamicDrawUsage)
  const colour = new T.BufferAttribute(new Float32Array(16*sprites.length),4).setUsage(T.DynamicDrawUsage)
  for (let i=0; i<sprites.length; i++) {
    const b = 4*i, tint = sprites[i].c
    indices.push(b,b+1,b+2,b,b+2,b+3)
    uv.push(0,0,1,0,1,1,0,1)
    const rgb = Array.isArray(tint) ? tint : new T.Color(tint).toArray()
    for (let j=b; j<b+4; j++) colour.setXYZW(j,...rgb,1)
  }
  geometry.setAttribute('position',pos)
  geometry.setAttribute('color',colour)
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  const material = new T.MeshBasicMaterial({
    map,transparent:true,vertexColors:true,depthWrite:false,
    blending:haze ? T.NormalBlending : T.AdditiveBlending,
  })
  materials.add(material)
  materials.add(map)
  const mesh = new T.Mesh(geometry,material)
  mesh.name = haze ? 'Estuary / Brine vapour' : 'Estuary / Wind seeds'
  mesh.renderOrder = haze ? 4 : 5
  mesh.frustumCulled = false
  mesh.raycast = () => {}
  root.add(mesh)
  const right = new T.Vector3(), vertical = new T.Vector3()
  return (time,camera,hoist) => {
    const eye = camera?.position
    mesh.visible = !eye || eye.y<110
    if (!mesh.visible) return
    right.set(1,0,0)
    vertical.set(0,1,0)
    if (camera?.quaternion) {
      right.applyQuaternion(camera.quaternion)
      vertical.applyQuaternion(camera.quaternion)
    }
    for (let i=0; i<sprites.length; i++) {
      const {p,w,h,gain,phase,drift,hoisted} = sprites[i]
      const a = time*(haze ? .22 : .41)+phase
      const x = p[0]+drift*sin(a)
      const y = p[1]+drift*.146*sin(2.32*a)+(hoisted ? hoist : 0)
      const z = p[2]+drift*.31*cos(a*.86)
      const range = eye ? Math.hypot(x-eye.x,y-eye.y,z-eye.z) : 80
      const fade = clamp((range-.62)/Math.max(w,1.86),0,1)*clamp((138-range)/48,0,1)
      const glint = haze ? .92+.08*sin(a) : .62+.38*cos(a*1.7)
      for (let k=0; k<4; k++) {
        const u = k===0 || k===3 ? -w : w, v = k<2 ? -h : h
        pos.setXYZ(i*4+k,x+right.x*u+vertical.x*v,y+right.y*u+vertical.y*v,z+right.z*u+vertical.z*v)
        colour.setW(i*4+k,gain*fade*glint)
      }
    }
    colour.needsUpdate = pos.needsUpdate = true
  }
}

function movable(T,mesh) {
  const attr = mesh.geometry.attributes.position.setUsage(T.DynamicDrawUsage)
  mesh.geometry.boundingSphere.radius += 1
  return { attr, rest:attr.array.slice() }
}

function swing({attr,rest},start,end,pivot,dx,dz) {
  const lift = 1-Math.sqrt(1-dx*dx-dz*dz)
  for (let i=start; i<end; i++) {
    const lever = pivot-rest[i*3+1]
    attr.setXYZ(i,rest[i*3]+dx*lever,rest[i*3+1]+lift*lever,rest[i*3+2]+dz*lever)
  }
}

function rise({attr,rest},start,end,p,t) {
  const scale = Math.sin(t*PI)**.38, drift = .123*sin(t*tau)
  for (let i=start; i<end; i++) {
    attr.setXYZ(i, p[0]+drift+(rest[3*i]-p[0])*scale,
      p[1]+t*2.03+(rest[3*i+1]-p[1])*scale, p[2]+(rest[3*i+2]-p[2])*scale)
  }
}

const rhythm = [[.1,.83],[1.3,.83],[2.73,.26],[3.34,.26],[3.95,.26]]
function knocks(time) {
  const t = time%5.7
  for (const [start,duration] of rhythm) {
    const beat = (t-start)/duration
    if (beat>0 && beat<1) return Math.min(1,5*beat,5*(1-beat))
  }
  return 0
}

export function createEstuary(T,group,place='atmosphere',seed=7) {
  const root = new T.Group(), catchFrame = new T.Group()
  root.name = 'Estuary / Listening station'
  catchFrame.name = 'Estuary / Lower tackle'
  root.add(catchFrame)
  const random = seedRandom(seed ^ 0x54494445)
  const colliders = [
    [-15.79,-73.78,-5.38,-64.1],[-12.64,-64.1,-6.22,-62.04], // skiff
    [-44.26,-97.29,-23.81,-84.59],[-40.61,-86.12,-29.95,-81.69],[-28,-88.64,-14.77,-84.23],
    [-4.83,-100.12,1.12,-94.24],[.84,-100.36,7.16,-94.04],[4.73,-94.91,6.71,-93.49],
    [21.42,-142.12,23.38,-119.07],[44.62,-142.12,46.59,-119.07],
    [21.42,-142.12,46.59,-140.19],[30.26,-136.51,39.75,-126.68],
  ]
  const f = {
    random,colliders,signals:[],swings:[],breezes:[],
    paint:batch(T),metal:batch(T),wood:batch(T),leaf:fronds(T),fir:fronds(T),glass:batch(T,true),
    shade:batch(T,true),spill:batch(T,true),light:batch(T),bell:batch(T,true),
    thread:batch(T),tackle:batch(T),pulse:batch(T),
  }
  trail(f)
  skiff(f)
  hydrophone(f)
  works(f)
  orchard(f)
  banks(f)

  const map = patina(T,random), wear = grit(T)
  const materials = new Set([map,wear])
  const make = (type,params={}) => {
    const material = new type({ vertexColors:true,side:T.DoubleSide,forceSinglePass:true,...params })
    materials.add(material)
    return material
  }
  // Enamel and zinc have very different highlights. Keep a coating dielectric
  // and let the wear mask expose metal, instead of tinting plastic with gloss.
  const paint = make(T.MeshStandardMaterial,{ metalness:.02,roughness:.62,map })
  const metal = make(T.MeshStandardMaterial,{ metalness:.62,roughness:.52 })
  const wood = make(T.MeshStandardMaterial,{ metalness:0,roughness:.92 })
  const clear = { transparent:true,depthWrite:false }
  const glass = glaze(T,make(T.MeshStandardMaterial,{ ...clear,roughness:.11,metalness:0,envMapIntensity:1.35 }),{ grit:wear,film:.46 })
  const light = make(T.MeshBasicMaterial)
  const lumen = make(T.MeshBasicMaterial)
  const resonance = make(T.MeshBasicMaterial)
  const coat = f.paint.mount(root,'Estuary / Enamel',paint)
  const fittings = f.metal.mount(root,'Estuary / Fittings',metal)
  const trunks = f.wood.mount(root,'Estuary / Salt pines',wood)
  for (const mesh of [coat,fittings]) edges(T,soften(T,mesh.geometry,.82))
  // The cage hangs from a moving hoist, so its own shadow is left to the
  // contact pool. Everything rigid is measured once from its real triangles.
  const fir = f.fir.mount(root,'Estuary / Spruce boughs',wood)
  const sun = sunlight(T,[coat,fittings,trunks,{ geometry:fir.geometry,thin:9 }],[-94,-153,58,-38])
  materials.add(sun)
  const needles = foliageMaterial(T,sunPars,sun)
  materials.add(needles).add(needles.map)
  fir.material = needles
  const soil = 0x51493a
  weather(T,paint,{ grit:wear,sun,soil,wear:.2,grime:.78,dust:.5,splash:.62,panel:1.45,edge:.026 })
  weather(T,metal,{ grit:wear,sun,soil,wear:.13,grime:.7,dust:.52,splash:.5,edge:.018 })
  weather(T,wood,{ grit:wear,sun,finish:'bark',grime:.9,splash:.9,relief:1 })
  const cast = groundShade(T,sun,{ tint:0x0b0f10,strength:.6,sky:.42 })
  cast.name = 'Estuary / Sun shadow'
  root.add(cast)
  materials.add(cast.material)
  f.glass.mount(root,'Estuary / Glazing',glass).renderOrder = 3
  f.shade.mount(root,'Estuary / Ground shade',make(T.MeshBasicMaterial,clear)).renderOrder = 1
  f.spill.mount(root,'Estuary / Reflected lights',make(T.MeshBasicMaterial,{ ...clear,blending:T.AdditiveBlending })).renderOrder = 2
  const bells = f.bell.mount(root,'Estuary / Glass chimes',glass)
  bells.renderOrder = 3
  const chimes = movable(T,bells)
  const strings = movable(T,f.thread.mount(root,'Estuary / Filaments',resonance))
  const leaves = movable(T,f.leaf.mount(root,'Estuary / Epiphytes',needles))
  const hung = weather(T,make(T.MeshStandardMaterial,{ metalness:.55,roughness:.5 }),
    { grit:wear,wear:.2,grime:.8,dust:.1,splash:0,edge:.02 })
  const cage = f.tackle.mount(catchFrame,'Estuary / Hydrophone cage',hung)
  edges(T,cage.geometry)
  const rig = movable(T,cage)
  f.pulse.mount(catchFrame,'Estuary / Pearl',lumen)
  const lamps = f.light.mount(root,'Estuary / Beacons',light)
  const colours = lamps.geometry.attributes.color.setUsage(T.DynamicDrawUsage)
  const baseline = colours.array.slice()
  const arrows = lamps.geometry.attributes.position, outbound = arrows.array.slice()
  const seeds = air(T,root,random,materials,false), mist = air(T,root,random,materials,true)
  const flex = new Float32Array(leaves.attr.count)
  for (const {start,end,base,scale,drop} of f.breezes) {
    for (let i=start; i<end; i++) {
      const t = clamp((leaves.attr.getY(i)-base)*(drop ? -1 : 1)/scale,0,1)
      flex[i] = scale*t*t
    }
  }

  let time = 0, lift = 0, chorus = 0, returning = false, disposed = false, started = false
  function update(s,dt=0,localCamera) {
    if (disposed || (started && s?.paused)) return
    const records = s?.voyage?.records ?? {}
    const delta = !s?.paused && Number.isFinite(dt) && dt>0 ? dt : 0
    time += delta
    const raised = records.hydrophone ? 1 : 0, ringing = records.orchard ? 1 : 0
    lift = !started ? raised : clamp(raised, lift-delta/3.8, lift+delta/3.8)
    chorus = !started ? ringing : clamp(ringing,chorus-delta,chorus+delta)
    if (s?.voyage) started = true
    const height = smooth(lift)*2.87+.06*sin(.88*time)
    catchFrame.position.set(well[0],2.43+height,well[2])
    // Keep both fixed points in the upper sheave as the payload rises.
    for (let i=f.hoist.first; i<f.hoist.end; i++) {
      const y = rig.rest[3*i+1]
      if (y>10) rig.attr.setY(i,y-height)
    }
    rig.attr.needsUpdate = true
    lumen.color.setScalar(.68+.19*sin(2.3*time)+.42*lift)
    resonance.color.setScalar(.43+.76*knocks(time)+.36*chorus)
    for (const {start,end,first,last,y,phase} of f.swings) {
      const a = 1.68*time+phase, swell = .026+.052*chorus
      const dx = swell*(sin(a)+.33*cos(2.12*a)), dz = swell*.56*cos(.84*a)
      swing(chimes,start,end,y,dx,dz)
      swing(strings,first,last,y,dx,dz)
    }
    const bubble = f.bubble, t = time*.54%1
    rise(chimes,bubble.start,bubble.end,bubble.origin,t)
    rise(strings,bubble.first,bubble.last,bubble.origin,t)
    chimes.attr.needsUpdate = strings.attr.needsUpdate = true
    for (const {start,end,phase} of f.breezes) {
      const a = 1.44*time+phase, wind = .081*sin(a)+.036*cos(2.13*a)
      for (let i=start; i<end; i++) {
        const d = wind*flex[i]
        leaves.attr.setX(i,leaves.rest[3*i]+d)
        leaves.attr.setZ(i,leaves.rest[3*i+2]+.47*d)
      }
    }
    leaves.attr.needsUpdate = true

    const next = s?.shore?.mark || s?.shore?.next || stops.find(([id]) => !records[id])?.[0] || 'lift'
    const back = next==='lift'
    for (const {key,start,end,phase,centre} of f.signals) {
      if (key==='iris') {
        const gain = records.skiff ? .38+1.31*(.5+.5*cos(phase+time*3.2))**6 : .018
        for (let i=start*3; i<end*3; i++) colours.array[i] = gain*baseline[i]
        continue
      }
      if (centre && back!==returning) {
        for (let i=start; i<end; i++) {
          const x = outbound[3*i], z = outbound[3*i+2]
          arrows.setX(i,back ? 2*centre[0]-x : x)
          arrows.setZ(i,back ? 2*centre[2]-z : z)
        }
        arrows.needsUpdate = true
      }
      const found = records[key], target = key===next || (back && centre)
      const wave = centre ? cos(phase*1.26+(back ? 1 : -1)*3.26*time) : sin(2.3*time)
      const gain = target ? .92+.49*wave : found ? .49 : .29
      for (let i=start; i<end; i++) {
        for (let k=0; k<3; k++) colours.array[3*i+k] = gain*(found ? mint[k] : baseline[3*i+k])
      }
    }
    returning = back
    colours.needsUpdate = true
    seeds(time,localCamera,height)
    mist(time,localCamera,height)
  }
  group.add(root)
  update({},0)

  function dispose() {
    if (disposed) return
    disposed = true
    root.removeFromParent()
    root.traverse(o => o.geometry?.dispose())
    for (const material of materials) material.dispose()
  }
  return {
    sites:stops.map(([id,name,x,z]) => ({ id,name,p:[x,1.3,z],range:3 })),
    colliders,update,dispose,
  }
}
