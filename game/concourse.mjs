import {seedRandom} from './math.mjs'
import {edges,grit,weather} from './surface.mjs'

// All fittings are in metres relative to the passenger lift. The ship, sun
// and sky belong to the scene outside this layer.
const pi=Math.PI, half=pi/2, turn=pi*2
const {sin,cos,abs}=Math
const ink=0x15191c, recess=0x22292d, steel=0x454e53, pewter=0x7c8485, enamel=0xaeaa9a
const bronze=0x82603f, brass=0xa5814f, rubber=0x222324, wood=0x664835, leaf=0x3b5136
const chalk=[1.14,1.08,.91], blue=[.31,1.95,2.35], amber=[2.8,1.14,.23]
const warm=[3.4,2.1,1.14], red=[2.8,.13,.045], glass=Symbol('glass')
const ports={
  orbit:{name:'CALDERA',suffix:'EXCHANGE',code:'C09',cargo:'REFINERY',bar:'CITRUS',paint:0x8c462c,
    post:'ASSAY POST',stock:'ORE CORES',club:'KILN CLUB',
    cloth:0x65352b,light:[1.7,.78,.27],globe:0x9c6a3c,band:0xffbd67},
  jovian:{name:'PELAGOS',suffix:'ANCHORAGE',code:'P16',cargo:'SKIMMERS',bar:'BRINE',paint:0x346065,
    post:'COLD CHAIN',stock:'ICE GAS',club:'DIVE MEET',
    cloth:0x264650,light:[.42,1.4,1.24],globe:0xebbb8d,band:0xac5446},
  earth:{name:'MERIDIAN',suffix:'STATION',code:'M01',cargo:'NURSERY',bar:'ORCHARD',paint:0x43634f,
    post:'SEED VAULT',stock:'GRAFTS',club:'SEED SWAP',
    cloth:0x34483d,light:[.72,1.5,1],globe:0x3b6076,band:0xa7d4b5},
  deep:{name:'LANTERN',suffix:'DEPOT',code:'D05',cargo:'SALVAGE',bar:'NIGHT SHIFT',paint:0x594b5e,
    post:'DEAD LETTERS',stock:'ARCHIVE',club:'NIGHT NET',
    cloth:0x413744,light:[1.2,.82,1.7],globe:0x58456c,band:0xa285b9},
}

// Station sign enamel is cut from the same single-line lettering as the
// cargo stencils. Points are XY digit pairs on a six by eight unit grid.
const alphabet={
  A:'083068 1555',B:'08005061635404 045465675808',C:'6150100107185867',
  D:'08004062764808',E:'60000868 0454',F:'080060 0454',G:'61501001071858676434',
  H:'0008 6068 0464',I:'0060 3038 0868',J:'10606758180705',K:'0008 6005 2368',
  L:'000868',M:'0800346068',N:'08006860',O:'100107185867615010',P:'08005061635404',
  Q:'100107185867615010 4568',R:'08005061635404 3468',S:'615010010314546567581807',
  T:'0060 3038',U:'000718586760',V:'003860',W:'0018345860',X:'0068 6008',
  Y:'003460 3438',Z:'00600868',0:'100107185867615010 1661',1:'123038 1858',
  2:'01105061630868',3:'005061635465675808 2454',4:'5058 500565',
  5:'600004546567581807',6:'6050100107185867655404',7:'006018',8:'100103145463615010 1405071858676554',
  9:'64140301105061675818','-':'1454','/':'0860','.':'2838','+':'0454 3137',
  '<':'510457','>':'116417','^':'063066',
}

function texture(T,size,pixel){
  const data=new Uint8Array(size*size*4)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=4*(y*size+x),v=pixel(x,y)
    data[i]=data[i+1]=data[i+2]=Math.max(0,Math.min(255,v))
    data[i+3]=255
  }
  const map=new T.DataTexture(data,size,size)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=map.needsUpdate=true
  return map
}

// The same batch carries fabric, faces, foliage and curved safety glass.
// A negative width can never be a rectangular wear face. Reuse that lane
// so even the moving crew have a clean finish without another draw call.
function workwear(shader){
  shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',`
    bool softSurface = vRim.z < -.5;
    bool glassShield = vRim.z < -1.5;
    if (softSurface) {
      normal = normalize(vNormal);
      diffuseColor.rgb = vColor.rgb * (.81 + .27*fine.g + .1*stain.g);
      metalnessFactor = 0.;
      roughnessFactor = .87;
      surfaceSky = .81;
      if (glassShield) {
        // Reflect the port's long ceiling boxes in the double-curved visor.
        vec3 ray = reflect(-normalize(vViewPosition),normal) * mat3(viewMatrix);
        float strip = 1.-smoothstep(.011,.049,abs(ray.y-.46));
        float rail = 1.-smoothstep(.015,.061,abs(ray.y+.04));
        float panel = smoothstep(.39,.71,abs(sin(4.7*ray.x+3.1*ray.z)));
        vec3 ceiling = vec3(.29,.44,.52) * (strip+.33*rail) * (.21+.79*panel);
        totalEmissiveRadiance += ceiling + vec3(.019,.043,.058)*max(ray.y,0.);
        metalnessFactor = .61;
        roughnessFactor = .21;
      }
    }
    #include <lights_physical_fragment>
  `).replace('#include <aomap_fragment>',`
    #include <aomap_fragment>
    if (softSurface && !glassShield) {
      reflectedLight.indirectSpecular *= .12;
      reflectedLight.directSpecular *= .19;
    }
  `)
}

// Scuffed traffic lane beneath the arch lights. Project the worn enamel
// along its reflected sight line to the overhead strip. Keep it in the
// original deck pass so a second camera is unnecessary.
function trafficFilm(shader) {
  shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',`
    vec2 lane = vSurface.xz;
    float panel = texture2D(bumpMap,vBumpMapUv).r;
    vec2 bevel = abs(fract(vBumpMapUv+.5)-.5);
    vec2 aa = max(vec2(.0001),fwidth(vBumpMapUv));
    float seam = max(1.-smoothstep(.001,.002+aa.x,bevel.x),
                     1.-smoothstep(.001,.002+aa.y,bevel.y));
    seam *= 1.-smoothstep(.014,.087,max(aa.x,aa.y));
    vec2 mark = texture2D(surfaceGrit,lane*vec2(.64,.13)).rg;
    float brush = texture2D(surfaceGrit,lane*vec2(2.42,.11)).b;
    float polish = smoothstep(.29,.79,mark.r*.4+brush*.24+mark.g*.36);
    float path = 1.-smoothstep(.84,1.65,abs(lane.x));
    float stroke = clamp(1.+1.26*(panel-.84)-.5*seam+.18*(brush-.5),.18,1.21);
    diffuseColor.rgb *= stroke;
    roughnessFactor = mix(roughnessFactor,.26+.17*mark.g,.28*path+.49*polish);
    vec3 eye = vViewPosition * mat3(viewMatrix);
    vec2 aperture = lane-8.11*eye.xz/max(.12,eye.y);
    aperture += vec2(.74,1.8)*(mark-.5);
    float span = 1000.;
    ${bays.map(z=>'span = min(span,abs(aperture.y+'+Math.abs(z).toFixed(2)+'));').join('\n    ')}
    float spanGlow = exp2(-.021*span*span);
    vec2 off = aperture.x-vec2(-2.8,5.3);
    vec2 flood = exp2(-.37*off*off)*spanGlow;
    float glint = (1.-seam)*(.18+.67*polish+.19*path)*stroke;
    totalEmissiveRadiance += glint*(vec3(.039,.112,.159)*flood.x+vec3(.156,.08,.037)*flood.y);
    #include <lights_physical_fragment>
  `)
}

function finishes(T){
  const rng=seedRandom(1509)
  const streaks=Float32Array.from({length:128},rng)
  // Long rolled streaks with short nicks through the enamel.
  const grain=texture(T,128,(x,y)=>{
    const nick=streaks[y]<.08 && (x+29*y)%71<9
    return 204+streaks[y]*23+rng()*28-(nick?76:0)-(rng()<.005?87:0)
  })
  // Recessed fasteners, twin seams and an anti-slip insert on the deck panels.
  const plate=texture(T,256,(x,y)=>{
    const u=Math.min(x,255-x),v=Math.min(y,255-y),edge=Math.min(u,v)
    if(edge<1)return 68
    if(edge===1)return 245
    if(edge===4)return 144
    const d=Math.hypot(u-10,v-10)
    if(d<1.6)return 74
    if(d<2.5)return 234
    const grip=u>16 && v>16 && ((x+y)%9<2 || (256+x-y)%9<2)
    return 192+streaks[y%128]*12+rng()*32-(grip?16:0)
  })
  const metal=new T.MeshStandardMaterial({vertexColors:true,map:grain,roughness:.61,metalness:.08,emissive:0x040607})
  const deck=new T.MeshStandardMaterial({vertexColors:true,bumpMap:plate,bumpScale:.031,
    roughness:.5,metalness:.12,emissive:0x030405})
  const lit=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  const pane=new T.MeshStandardMaterial({color:0xaedbea,roughness:.13,metalness:.24,transparent:true,
    opacity:.032,side:T.DoubleSide,depthWrite:false,forceSinglePass:true})
  // A working port. Trolleys strip the lower edges, condensation runs down
  // the ribs, and the deck is polished along the queue but dull at the walls.
  const wear=grit(T)
  metal.onBeforeCompile=workwear
  weather(T,metal,{grit:wear,soil:0x3d3932,wear:.11,grime:.66,dust:.29,splash:.34,edge:.009,panel:1.9,relief:.245})
  deck.onBeforeCompile=trafficFilm
  weather(T,deck,{grit:wear,soil:0x2f2c28,wear:.03,grime:.72,dust:.3,splash:0,edge:.004,relief:.7})
  return {metal,deck,lit,pane,grain,plate,wearMask:wear}
}

// Project the metal grain after assembly. That lets us share the UV seams
// and cap centres of repeated parts, retaining the normals at hard edges.
function template(g){
  const {position,normal}=g.attributes,points=[],slots=[],seen=new Map()
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    const key=[x,y,z,normal.getX(i),normal.getY(i),normal.getZ(i)].map(n=>Math.round(n*1e6)).join()
    if(!seen.has(key)){
      seen.set(key,points.length/3)
      points.push(x,y,z)
    }
    slots.push(seen.get(key))
  }
  const indices=Array.from(g.index.array,i=>slots[i])
  g.dispose()
  return {points,indices}
}

// Merge the whole static building by finish. The few moving assemblies
// use this same set of templates and own only their final vertex buffers.
function workshop(T,paint){
  const templates=new Map(),colours=new Map()
  const cube=template(new T.BoxGeometry()),sphere=template(new T.SphereGeometry(1,12,8))
  const detail=template(new T.SphereGeometry(1,7,4)),globe=template(new T.SphereGeometry(1,24,16))
  const v=new T.Vector3(),up=new T.Vector3(0,1,0),q=new T.Quaternion()
  const euler=new T.Euler(),matrix=new T.Matrix4()
  function build(parent,name,draw){
    const node=new T.Group()
    node.name=name
    parent.add(node)
    const batches=new Map(),links=[]
    let frame=new T.Matrix4()
    function at(x,y,z,yaw,fn){
      const old=frame
      frame=new T.Matrix4().makeRotationY(yaw).setPosition(x,y,z).premultiply(old)
      fn()
      frame=old
    }
    function batch(c){
      const m=c===glass?paint.pane:Array.isArray(c)?paint.lit:paint.metal
      if(!batches.has(m))batches.set(m,{xyz:[],rgb:[],faces:[]})
      // Compress linear paint colours, but retain the full radiance of lamps.
      if(!colours.has(c) && c!==glass)
        colours.set(c,Array.isArray(c)?c:new T.Color(c).toArray().map(v=>Math.round(65535*v)))
      return batches.get(m)
    }
    const uncoated=[]
    function fabric(fn){
      const b=batch(steel),start=b.xyz.length/3
      const result=fn()
      uncoated.push([start,b.xyz.length/3])
      return result
    }
    // Samples run up the garment, with elliptical cross sections. Sharing
    // adjacent rings gives a continuous silhouette and soft fabric folds.
    function tailor(c,rows,n=10,visor=false){
      const {xyz,rgb,faces}=batch(c),start=xyz.length/3
      const stride=visor?n+1:n,paint=colours.get(c)
      for(const [j,[y,rx,rz,z=0,shade=1]] of rows.entries()){
        for(let i=0;i<stride;i++){
          const a=visor?(2*i/n-1)*1.36:turn*i/n
          v.set(rx*sin(a),y,z+rz*cos(a)).applyMatrix4(frame)
          xyz.push(v.x,v.y,v.z)
          for(const value of paint)rgb.push(Math.min(65535,Math.round(value*shade)))
          if(j && i<n){
            const last=start+(j-1)*stride,left=last+i,right=last+(i+1)%stride
            faces.push(left,right,left+stride,left+stride,right,right+stride)
          }
        }
      }
      if(visor)uncoated.push([start,xyz.length/3,-2000])
    }
    function stamp(c,shape,x,y,z,w,h,d){
      const {xyz,rgb,faces}=batch(c),base=xyz.length/3
      const {points,indices}=shape,rgb3=colours.get(c)
      matrix.makeRotationFromQuaternion(q).scale(v.set(w,h,d)).setPosition(x,y,z).premultiply(frame)
      for(let i=0;i<points.length;i+=3){
        v.fromArray(points,i).applyMatrix4(matrix)
        xyz.push(v.x,v.y,v.z)
        rgb.push(...rgb3)
      }
      for(const i of indices)faces.push(base+i)
    }
    function box(c,x,y,z,w,h,d,pitch=0,yaw=0,roll=0){
      q.setFromEuler(euler.set(pitch,yaw,roll,'YXZ'))
      stamp(c,cube,x,y,z,w,h,d)
    }
    function ball(c,x,y,z,rx,ry=rx,rz=rx){
      q.identity()
      const size=Math.max(rx,ry,rz)
      stamp(c,size<.1?detail:size>.9?globe:sphere,x,y,z,rx,ry,rz)
    }
    function span(c,shape,a,b,w,d){
      v.set(b[0]-a[0],b[1]-a[1],b[2]-a[2])
      const h=v.length()
      q.setFromUnitVectors(up,v.normalize())
      stamp(c,shape,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,w,h,d)
    }
    function beam(c,a,b,w,d=w){ span(c,cube,a,b,w,d) }
    function rod(c,a,b,r,end=r,n=8,open=false){
      const k=n+'/'+end/r+'/'+open
      if(!templates.has(k))templates.set(k,template(new T.CylinderGeometry(end/r,1,1,n,1,open)))
      span(c,templates.get(k),a,b,r,r)
    }
    // No end caps at internal joints or under the next section of a fitting.
    function tube(c,a,b,r,end=r,n=8){ rod(c,a,b,r,end,n,true) }
    function ring(c,x,y,z,r,t,pitch=0,yaw=0,roll=0){
      const n=r>5?20:r<.9?24:36
      const k='ring/'+t/r+'/'+n
      if(!templates.has(k))templates.set(k,template(new T.TorusGeometry(1,t/r,5,n)))
      q.setFromEuler(euler.set(pitch,yaw,roll,'YXZ'))
      stamp(c,templates.get(k),x,y,z,r,r,r)
    }
    function quad(c,a,b,d,e){
      const {xyz,rgb,faces}=batch(c),i=xyz.length/3
      for(const p of [a,b,d,e]){
        v.fromArray(p).applyMatrix4(frame)
        xyz.push(v.x,v.y,v.z)
        if(c!==glass)rgb.push(...colours.get(c))
      }
      faces.push(i,i+1,i+2,i,i+2,i+3)
    }
    // A double-sided blade uses two indexed strips. Reuse the vertices at
    // each bend and keep the darker underside's normals independent.
    function blade(colour,points){
      for(const back of [false,true]){
        const c=back?0x2d4233:colour,{xyz,rgb,faces}=batch(c)
        for(const [j,pair] of points.entries()){
          const i=xyz.length/3
          for(const side of [0,1]){
            v.fromArray(pair[back?1-side:side]).applyMatrix4(frame)
            xyz.push(v.x,v.y,v.z)
            rgb.push(...colours.get(c))
          }
          if(j)faces.push(i-2,i-1,i+1,i-2,i+1,i)
        }
      }
    }
    function face(c,x,y,z,w,h){
      const u=w/2,v=h/2
      quad(c,[x-u,y-v,z],[x+u,y-v,z],[x+u,y+v,z],[x-u,y+v,z])
    }
    // Author each moving part around its own pivot. A single rigid weight
    // per vertex keeps every link of the port machinery in one draw.
    function link(name,fn){
      const body=new T.Bone(),metal=batch(steel),start=metal.xyz.length/3
      body.name=name
      fn()
      links.push({body,start,end:metal.xyz.length/3})
      return body
    }
    function text(c,word,x,y,z,h,max=Infinity){
      const width=word.length*8-2,u=Math.min(h/8,max/width)
      for(let i=0;i<word.length;i++){
        if(word[i]===' ')continue
        const left=x+(8*i-width/2)*u
        for(const path of alphabet[word[i]].split(' ')){
          for(let j=2;j<path.length;j+=2){
            const a=left+path[j-2]*u,b=y+(4-path[j-1])*u
            const dx=(path[j]-path[j-2])*u,dy=(path[j-1]-path[j+1])*u
            const length=Math.hypot(dx,dy)
            if(!length)continue
            const nx=dx*u/length,ny=dy*u/length
            const point=(t,s)=>[a+dx*t+nx*(t-.5)*.5-ny*s,b+dy*t+ny*(t-.5)*.5+nx*s,z]
            quad(c,point(0,-.46),point(1,-.46),point(1,.46),point(0,.46))
          }
        }
      }
    }
    function stencil(c,word,x,z,h,max){
      const old=frame
      frame=new T.Matrix4().makeRotationX(-half).setPosition(x,.013,z).premultiply(old)
      text(c,word,0,0,0,h,max)
      frame=old
    }
    draw({at,box,beam,ball,rod,tube,ring,quad,face,text,stencil,link,fabric,tailor,blade})
    for(const [material,{xyz,rgb,faces}] of batches){
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
      if(rgb.length)g.setAttribute('color',material===paint.metal?
        new T.Uint16BufferAttribute(rgb,3,true):new T.Float32BufferAttribute(rgb,3))
      g.setIndex(faces)
      if(material!==paint.lit)g.computeVertexNormals()
      if(material===paint.metal){
        const n=g.attributes.normal,uv=new Float32Array(2*n.count)
        for(let i=0;i<n.count;i++){
          uv[2*i]=xyz[i*3+(abs(n.getX(i))>.7?2:0)]*.46
          uv[2*i+1]=xyz[i*3+(abs(n.getY(i))>.7?2:1)]*.46
        }
        g.setAttribute('uv',new T.BufferAttribute(uv,2))
        edges(T,g)
        // Apply the outer garment first, then its inset visor.
        for(let j=uncoated.length-1;j>=0;j--){
          const [start,end,finish=-1000]=uncoated[j]
          for(let i=start;i<end;i++)g.attributes.rim.setZ(i,finish)
        }
      }
      let mesh
      if(links.length && material===paint.metal){
        const n=g.attributes.position.count
        const ids=new Uint8Array(4*n),weights=new Uint8Array(4*n)
        const bones=links.map(({body,start,end},id)=>{
          for(let i=start;i<end;i++){
            ids[4*i]=id
            weights[4*i]=255
          }
          return body
        })
        g.setAttribute('skinIndex',new T.Uint8BufferAttribute(ids,4))
        g.setAttribute('skinWeight',new T.Uint8BufferAttribute(weights,4,true))
        mesh=new T.SkinnedMesh(g,material)
        mesh.add(...bones)
        mesh.bind(new T.Skeleton(bones),new T.Matrix4())
        // Includes the full flight path of the exterior courier.
        mesh.boundingSphere=new T.Sphere(new T.Vector3(-10,6,-88),72)
      }else mesh=new T.Mesh(g,material)
      mesh.name=name+(material===paint.lit?' / lamps':material===paint.pane?' / glazing':' / fittings')
      node.add(mesh)
    }
    return node
  }
  function close(){
    templates.clear()
    colours.clear()
  }
  return {build,close}
}

// Bake reflected colour into the fixed fittings. Warm task lights reach
// the counter lips and the parcels below them. The low sill casts blue.
function bounceLight(hall,metal,lights){
  const {position,color}=hall.children.find(mesh=>mesh.material===metal).geometry.attributes
  const lamps=lights.filter(light=>!light[4])
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    if(y>4 || y<0 || x< -8.5 || x>19 || z< -128 || z> -41)continue
    const base=.96-.48*Math.max(0,1-y/.72)
    const cool=Math.max(0,1-abs(x+7.78)*.44-y*.16)
    let heat=0
    for(let j=0;j<lamps.length;j++){
      const lamp=lamps[j],dz=z-lamp[2]
      if(abs(dz)>1.86)continue
      const intensity=1-(x-lamp[0])**2*.115-(y-lamp[1])**2*.097-dz*dz*.29
      heat=Math.max(heat,intensity)
    }
    color.setXYZ(i,Math.min(1,color.getX(i)*(base+.32*heat-.24*cool)),
      Math.min(1,color.getY(i)*(base+.09*heat+.11*cool)),
      Math.min(1,color.getZ(i)*(base-.17*heat+.39*cool)))
  }
}

// Leave a single unobstructed picture window opposite the scout's midships.
const bays=[-42,-52,-62,-74,-90.3,-93.7,-103,-114,-125]
const pools=[
  [0,-44,3,2], [4.8,-59.3,5,2.2], [7,-66,4,2], [3.2,-76,4,2],
  [8.6,-85,4,3], [-6.9,-92,2,3], [-5.7,-109,3.3,3], [9,-106,5,3],
  [13,-52,3,3], [13,-72,3,3], [13,-96,3,3], [13,-118,3,3],
]

// One non-repeating wear map for the full deck. A second UV set keeps the
// diamond tread sharp underfoot, independent of the much larger scuffs.
function deckWear(T,contacts,rng){
  const scale=12,w=27*scale,h=83*scale
  const tone=new Uint8Array(w*h).fill(244)
  function rub(x,z,a,b,strength,yaw=0){
    const c=cos(yaw),s=sin(yaw),u=abs(a*c)+abs(b*s),v=abs(a*s)+abs(b*c)
    const right=Math.min(w,(x+8+u)*scale),bottom=Math.min(h,(z+125+v)*scale)
    for(let j=Math.max(0,Math.floor((z+125-v)*scale));j<bottom;j++){
      const dz=(j+.5)/scale-125-z
      for(let i=Math.max(0,Math.floor((x+8-u)*scale));i<right;i++){
        const dx=(i+.5)/scale-8-x
        const r=1-((c*dx+s*dz)/a)**2-((c*dz-s*dx)/b)**2
        if(r>0)tone[j*w+i]*=1-strength*r*r
      }
    }
  }
  // Contact darkening and soft, oblique shadows. Preserve the light
  // beneath seats and the notice board by marking their legs separately.
  for(const [x,z,a,d,kind] of contacts){
    if(kind==='board'){
      for(const side of [-1,1])rub(x+side*2.78,z,.55,.96,.9)
    }else if(kind==='bench'){
      for(const side of [-1,1])rub(x,z+side*1.28,.69,.29,.84)
    }else{
      rub(x,z,a*1.32+.29,d*1.32+.27,.86)
      if(kind==='boots')for(const side of [-1,1])rub(x+side*.1,z,.2,.27,.83)
    }
    rub(x-.52,z+.32,a*1.33+1.23,d*1.21+.57,.49,-.47)
  }
  for(const z of bays)rub(-7.83,z,.68,.69,.89)
  for(const x of [3.8,6.2,9.3,13.7,16.4])for(let i=0;i<8;i++){
    const z=-47-9.2*i-rng()*4,a=(rng()-.5)*.35
    for(const side of [-1,1])rub(x+side*.43,z,.13,1.8+rng()*3,.46,a)
  }
  // More boot marks at the queue and the lift. Leave the viewing rail clear.
  for(let i=0;i<480;i++){
    const x=i%3?-.97+rng()*1.94:-6+rng()*22,z=-43-rng()*80
    rub(x,z,.06+rng()*.14,.14+.73*rng(),.1+.34*rng(),(rng()-.5)*1.7)
  }
  for(const [x,z] of [[0,-43],[3,-59],[4,-75],[-7,-92],[-5,-108]]){
    rub(x,z,2.45,1.21,.24)
    for(let i=0;i<32;i++)rub(x+3*rng()-1.5,z+1.7*rng()-.85,.089,.38,.48,rng()*pi)
  }
  const data=new Uint8Array(w*h*4)
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const n=j*w+i,edge=i%36===6 || j%36===0
    const v=tone[n]*(edge ? .75 : .915+rng()*.085)
    data[4*n]=v
    data[4*n+1]=v*.99
    data[4*n+2]=v*.97
    data[4*n+3]=255
  }
  const map=new T.DataTexture(data,w,h)
  map.channel=1
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=map.needsUpdate=true
  return map
}

// Bake the tungsten pools and slanting bands of sun across the roof lights.
function floor(T,root,paint,contacts,port,rng){
  const g=new T.PlaneGeometry(27,83,27,83)
  g.rotateX(-half).translate(5.5,0,-83.5)
  const {position,uv}=g.attributes,colors=new Float32Array(position.count*3)
  const wearUV=uv.clone()
  g.setAttribute('uv1',wearUV)
  paint.wear=paint.deck.map=deckWear(T,contacts,rng)
  const paintRGB=[.052,.056,.06],tungsten=[.2,.132,.074],sunlight=[.15,.12,.085],sill=[.022,.05,.064]
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),z=position.getZ(i)
    uv.setXY(i,(x+1.5)/3,(z+42)/3)
    wearUV.setXY(i,(x+8)/27,(z+125)/83)
    let light=0,bar=2
    for(const [cx,cz,w,h] of pools)light+=Math.exp(-(((x-cx)/w)**2+((z-cz)/h)**2))
    for(const frame of bays)bar=Math.min(bar,abs(z-10+.33*x-frame))
    const sun=Math.max(0,Math.min(1,bar*2-.2,(x+6.5)*2,(1.2-x)*2))
    const edge=Math.exp(-(((x+6.9)/1.6)**2))
    const tint=abs(x)<1.5 ? .59 : x>12 ? .77 : 1
    for(let k=0;k<3;k++){
      colors[i*3+k]=paintRGB[k]*tint+light*tungsten[k]+sun*sunlight[k]+
        edge*sill[k]+Math.max(0,light-.35)*port.light[k]*.08
    }
  }
  g.setAttribute('color',new T.BufferAttribute(colors,3))
  const mesh=new T.Mesh(g,paint.deck)
  mesh.name='Concourse / pressure deck'
  root.add(mesh)
}

function highlights(T,root,points){
  const map=texture(T,64,(i,j)=>{
    const x=(i-31.5)/32,y=(j-31.5)/32,d=Math.hypot(x,y)
    const rim=Math.max(0,1-d)
    return 255*(rim**5+.52*Math.exp(-abs(y)*32)*rim+.21*Math.exp(-abs(x)*34)*rim**2)
  })
  const g=new T.BufferGeometry(),c=new T.Float32BufferAttribute(new Float32Array(points.length*3),3)
  const positions=new T.Float32BufferAttribute(points.flatMap(a=>a.slice(0,3)),3)
  g.setAttribute('position',positions.setUsage(T.DynamicDrawUsage))
  g.boundingSphere=new T.Sphere(new T.Vector3(-10,6,-88),72)
  g.setAttribute('color',c.setUsage(T.DynamicDrawUsage))
  const material=new T.PointsMaterial({vertexColors:true,map,size:2.45,opacity:.59,
    transparent:true,depthWrite:false,blending:T.AdditiveBlending})
  const mesh=new T.Points(g,material),eye=new T.Vector3(),ray=new T.Vector3()
  mesh.name='Sun glints and work lamps'
  root.add(mesh)
  const reflected=new T.Vector3(80,-48,55).normalize()
  function update(s,camera,t){
    if(s?.shore?.p)eye.fromArray(s.shore.p)
    else if(camera?.isCamera)root.worldToLocal(camera.getWorldPosition(eye))
    else eye.set(0,1.68,-48)
    for(let i=0;i<points.length;i++){
      const [x,y,z,rgb,specular,body]=points[i]
      if(body){
        ray.set(x,y,z).applyQuaternion(body.quaternion).add(body.position)
        positions.setXYZ(i,ray.x,ray.y,ray.z)
      }
      // A fastener lights only where it reflects the sun into the eye.
      const cosine=specular?ray.set(x,y,z).sub(eye).normalize().negate().dot(reflected):0
      const strength=specular ? .02+2.7*Math.max(0,cosine)**112 :
        body ? .79+1.6*Math.max(0,cos(t*3.8))**18 : .24
      c.setXYZ(i,rgb[0]*strength,rgb[1]*strength,rgb[2]*strength)
    }
    positions.needsUpdate=c.needsUpdate=true
  }
  return {map,material,update}
}

function plaque(b,x,y,z,yaw,w,h,label,c=chalk){
  b.at(x,y,z,yaw,()=>{
    b.box(steel,0,0,0,w,h,.16)
    b.box(ink,0,0,.085,w-.08,h-.08,.025)
    b.text(c,label,0,0,.107,.6*h,w-.31)
  })
}

// Flush wayfinding strips run through the hall, with angled branches for
// the exchange, the dispatch board and the listening post at the far end.
function markings(b,p){
  function strip(c,x,z,u,v,w=.062){
    const k=w*.5/Math.hypot(u-x,v-z),dx=k*(v-z),dz=k*(x-u)
    b.quad(c,[x+dx,.012,z+dz],[u+dx,.012,v+dz],[u-dx,.012,v-dz],[x-dx,.012,z-dz])
  }
  const bone=[.47,.47,.38],paint=[.76,.39,.12]
  for(const side of [-1,1]){
    const x=side*1.44
    strip(bone,x,-43,x,-121)
    strip(paint,x*.905,-43,x*.905,-121,.032)
    for(let z=-45;z>-121;z-=3)strip(p.light,x,z,x,z-.31,.085)
  }
  for(let z=-46;z>-122;z-=6){
    for(const x of [-6.9,14.9]){
      strip(bone,x,z,x,z-4.8,.052)
      for(let i=0;i<4;i++)strip(paint,x-.15,z-i*.22,x+.15,z-i*.22-.14,.07)
    }
  }
  for(const [z,x] of [[-58.65,3.3],[-75.35,3.3],[-107.7,-4.8]]){
    const side=Math.sign(x)
    strip(p.light,side*1.44,z+1,side*2.44,z,.09)
    strip(p.light,side*2.44,z,x,z,.09)
    for(const sign of [-1,1])strip(p.light,x,z,x-side*.42,z+sign*.31,.09)
  }
  for(let z=-50;z>-119;z-=12){
    for(const side of [-1,1])strip(bone,0,z,side*.36,z+.31,.08)
  }
  b.stencil(0xaca68c,p.code,0,-52.16,.66,1.82)
  for(const z of [-58,-86,-110])b.stencil(0x9a8159,p.cargo,12.35,z,.46,3.76)
}

// Paired guild banners make the station identifiable from either end of
// the hall. Keep the tall silhouettes on the freight side of the aisle.
function banner(b,p,z){
  b.at(8.75,5.84,z,0,()=>{
    for(const side of [-1,1]){
      const x=side*1.04
      b.rod(bronze,[x,1.99,0],[x,2.96,0],.037)
      b.box(p.paint,side*1.23,0,0,.18,4.02,.092)
    }
    b.box(p.cloth,0,0,0,2.28,4.02,.078)
    for(const y of [-2,2])b.rod(brass,[-1.41,y,0],[1.41,y,0],.053)
    b.ring(chalk,0,.42,.079,.88,.035)
    const stroke=(x,y,u,v)=>b.beam(chalk,[x,y,.08],[u,v,.08],.065,.027)
    if(p===ports.orbit){
      stroke(-.72,-.07,-.19,.58)
      stroke(-.19,.58,.27,.07)
      stroke(.11,.24,.39,.49)
      stroke(.39,.49,.74,-.06)
      b.ball(p.light,.26,.89,.08,.172,.172,.043)
    }else if(p===ports.jovian){
      for(const y of [.08,.41,.74]){
        stroke(-.68,y-.05,-.22,y+.104)
        stroke(-.22,y+.104,.22,y-.104)
        stroke(.22,y-.104,.68,y+.05)
      }
    }else if(p===ports.earth){
      for(const s of [-1,1]){
        stroke(0,-.46,.36*s,.42)
        stroke(.36*s,.42,0,1.3)
        stroke(-.8,.42+.33*s,.8,.42+.33*s)
      }
      stroke(-.88,.42,.88,.42)
    }else{
      for(let i=-2;i<=2;i++)b.ball(p.light,i*.27,.42+sin(i*1.86)*.33,.08,.082)
    }
    b.text(chalk,p.code,0,-.98,.07,.48)
    b.text(p.light,p.name,0,-1.61,.07,.19,2.03)
    b.at(0,0,0,pi,()=>{
      b.text(chalk,p.code,0,.56,.062,.61)
      b.text(p.light,p.suffix,0,-.24,.062,.22,2.03)
      for(let i=-2;i<=2;i++)b.box(brass,.33*i,-1.38,.06,.106,.54,.029,0,0,-.32)
    })
  })
}

function shell(b,p,lights,rng){
  // A folded glazed roof on exposed transverse frames, carried entirely by
  // the gallery sill and the two-storey service arcade opposite it.
  const section=[[-7.98,.16],[-8.46,5.42],[-4.4,9.1],[6.8,9.1],[16.4,7.45],[18.85,7.45]]
  b.box(recess,5.5,-.41,-83.5,27,.8,83)
  b.box(steel,-7.98,.13,-83.5,.37,.35,83)
  b.box(bronze,-7.72,.86,-83.5,.073,.081,83)
  b.box(blue,-7.74,.17,-83.5,.038,.032,82.8)
  b.box(recess,18.85,3.8,-83.5,.42,7.6,83)
  b.box(steel,16.93,3.98,-83.5,3.9,.26,83)
  for(const y of [4.42,5.12])b.box(pewter,15.12,y,-83.5,.068,.07,83)
  for(let i=0;i<45;i++)b.box(steel,15.13,4.6,-43-1.84*i,.065,1.08,.067)
  // The freight sled runs under the amber rail, above head height.
  for(const x of [11.8,12.4]){
    b.box(steel,x,7.04,-83.5,.12,.54,82.8)
    b.box(pewter,x,6.79,-83.5,.35,.09,82.8)
  }
  for(let i=1;i<section.length;i++){
    const [x,y]=section[i]
    b.box(steel,x,y,-83.5,.31,.31,83.2)
    if(i===1 || i===3)b.box(pewter,x+.15,y-.17,-83.5,.08,.09,83)
  }
  for(const z of bays){
    for(let i=0;i<section.length-1;i++){
      const [x,y]=section[i],[u,v]=section[i+1]
      b.beam(steel,[x,y,z],[u,v,z],.28,.4)
      if(i>0)b.beam(enamel,[x,y-.25,z],[u,v-.25,z],.155,.46)
      b.box(bronze,u,v,z,.52,.53,.52)
    }
    b.beam(steel,[-8.13,4.16,z],[-3.38,8.86,z],.21,.42)
    b.beam(steel,[13.95,7.55,z],[17.99,4.26,z],.34,.48)
    b.beam(pewter,[-7.73,.1,z],[-7.73,.87,z],.064)
    b.box(p.paint,-7.98,.36,z,.55,.77,.53)
    b.box(steel,17.87,3.77,z,.66,7.48,.64)
    b.box(p.paint,17.48,1.52,z,.18,3,.48)
    for(const x of [-2.8,5.3,12.1]){
      const y=x===12.1?7.36:8.23
      for(const k of [-1,1])b.box(steel,x+k*.9,y+.37,z,.074,.7,.085)
      b.box(ink,x,y,z,2.4,.21,.44)
      b.box(x===5.3?warm:blue,x,y-.12,z,2.18,.052,.22)
    }
    for(const y of [3.8,4.8])lights.push([-8.12,y,z,warm,true])
  }
  for(let i=1;i<bays.length;i++){
    const a=bays[i-1],d=bays[i],z=(a+d)/2,w=a-d
    for(let k=0;k<4;k++){
      const [x,y]=section[k],[u,v]=section[k+1]
      b.quad(glass,[x,y,a],[u,v,a],[u,v,d],[x,y,d])
    }
    b.box(recess,17.62,7.43,z,2.48,.22,w)
    if(w<4)continue
    // Small engraved dashes at the sight rail, well below the panorama.
    b.at(-7.997,0,z,half,()=>{
      for(let j=-4;j<=4;j++)b.face(j===0?chalk:pewter,j*.19,.56,0,.022,j===0 ? .15 : .063)
    })
    b.at(18.37,0,z,-half,()=>{
      b.box(steel,0,1.91,0,w-.6,3.82,.45)
      b.box(ink,0,1.66,.255,w-1.22,3.32,.17)
      for(let k=0;k<8;k++)b.box(k===1?p.paint:steel,0,.22+.4*k,.36,w-1.58,.365,.065)
      b.box(recess,0,1.65,.43,.14,3.26,.14)
      b.box(warm,0,3.46,.49,w-2.08,.087,.13)
      b.text(chalk,'0'+i,1.49,1.95,.42,.95)
      for(const sign of [-1,1]){
        const x=sign*(w/2-.74)
        b.box(enamel,x,1.75,.39,.24,3.48,.22)
        for(let j=0;j<6;j++){
          const y=.19+j*.24
          b.quad(p.paint,[x-.115,y-.104,.505],[x+.115,y-.012,.505],
            [x+.115,y+.104,.505],[x-.115,y+.012,.505])
        }
      }
      // Inhabited upper windows with uneven blinds and mullions.
      b.box(ink,0,5.77,-.04,w-.94,2.55,.37)
      const count=Math.floor(w/1.35)
      for(let j=0;j<count;j++){
        const x=(j-(count-1)/2)*(w-1.1)/count
        const bright=rng()
        const colour=bright<.26?recess:bright<.55?[.26,.44,.53]:[.92,.59,.33]
        b.face(colour,x,5.79,.21,(w-1.4)/count-.075,1.68)
        b.face(steel,x,6.51,.275,(w-1.4)/count,.17+rng()*.79)
      }
      b.box(pewter,0,5.42,.25,w-.95,.07,.09)
    })
    for(let k=0;k<2;k++)b.box(k?brass:steel,15.11,3.72+k*.12,z,.17,.11,w-.07)
    for(let j=1;j<4;j++)b.box(steel,1.2,9.08,d+w*j/4,11.2,.063,.065)
  }
  b.box(steel,5.5,4.54,-42.02,27,9.1,.31)
  b.at(0,0,-42.21,pi,()=>{
    b.box(ink,0,1.82,0,4.22,3.65,.14)
    for(const sign of [-1,1]){
      b.box(pewter,sign*.72,1.37,.1,1.41,2.73,.09)
      b.box(steel,sign*.75,.57,.16,1.15,.91,.054)
      b.box(recess,sign*.75,1.91,.16,1.05,.29,.05)
      b.box(amber,sign*1.56,1.39,.11,.075,2.75,.11)
    }
    b.text(chalk,'LIFT  /  SC-07',0,3.15,.112,.33,3.75)
    b.box(blue,1.89,1.24,.11,.19,.38,.08)
    b.text(p.light,p.code,-9,4.56,.02,3.2)
    // Dispatch lockers recessed into the wall beside the passenger lift.
    b.box(ink,-9,1.33,.032,10.4,2.45,.118)
    for(let i=0;i<9;i++){
      const u=-13.56+1.14*i
      for(let j=0;j<2;j++){
        const y=.719+.948*j
        b.face((i+j)%4===0?p.cloth:steel,u,y,.098,1.113,.917)
        b.face(ink,u+.33,y,.112,.17,.348)
        b.face((i+j)%5===0?amber:p.light,u+.33,y+.104,.122,.086,.024)
        b.face(pewter,u-.238,y+.307,.111,.432,.074)
      }
    }
    b.text(chalk,p.post+'   /   01 - 18',-9,2.335,.117,.182)
    for(const y of [2.64,6.51])b.box(bronze,-9,y,.034,10.4,.105,.166)
    b.box(warm,-9,2.572,.106,10.07,.044,.113)
    for(let i=0;i<3;i++)b.rod(i===1?p.paint:steel,[-18,7.07+.286*i,.179],[7.89,7.07+.286*i,.179],.119)
    for(let i=0;i<8;i++)b.box(pewter,6.32-i*3.2,7.35,.194,.149,.93,.366)
  })
  b.box(steel,5.5,.25,-125,27,.5,.42)
  b.quad(glass,[-8,.25,-125],[18.76,.25,-125],[18.76,8.9,-125],[-8,8.9,-125])
  for(const x of [-4.4,6.8,15])b.box(steel,x,4.49,-125,.24,9,.28)
  for(const x of [-2.7,5.1])b.rod(pewter,[x,6.1,-124.5],[x,8.8,-124.5],.055)
  plaque(b,1.2,5.71,-124.5,0,11.9,1.36,p.name+' '+p.suffix,p.light)
  plaque(b,14.92,3.65,-69,-half,8.75,.99,p.cargo+' / 04',chalk)
  for(const z of [-74,-103])banner(b,p,z)
}

function gangway(b,p){
  // A low identification rail marks the best full-length view through the
  // centre pane. Keep the lettering below the ship even for a short observer.
  plaque(b,-7.65,.528,-84.18,half,3.08,.47,'SC-07  INTREPID',chalk)
  for(const side of [-1,1]){
    b.box(bronze,-7.7,.458,-84.18+side*1.28,.12,.798,.086)
    b.box(p.light,-5.83,.009,-84.18+side*1.78,3.22,.012,.04)
    b.box(p.light,-4.24,.009,-84.18+side*1.51,.04,.012,.58)
  }
  // A sealed, non-walkable boarding sleeve. Its final bell sits on the
  // sloping starboard hull at station 34.08, centred 1.25 m above the deck.
  b.at(-7.84,0,-92,half,()=>{
    b.box(steel,0,1.93,-.17,3.58,3.87,.56)
    b.box(ink,0,1.46,.14,2.81,2.93,.16)
    for(const side of [-1,1]){
      b.box(pewter,side*.608,1.33,.235,1.18,2.66,.07)
      b.box(p.paint,side*.608,.72,.28,1.17,.23,.035)
      b.box(red,side*1.31,1.72,.242,.052,1.17,.062)
    }
    b.text(chalk,'SC-07',0,3.37,.156,.42)
    b.box(ink,0,1.66,.3,1.82,.38,.08)
    b.text(amber,'SEALED',0,1.66,.353,.19)
  })
  const end=-39.82,start=-8.08,x=(start+end)/2,w=start-end
  b.box(steel,x,-.18,-92,w,.4,2.42)
  b.box(enamel,x,2.61,-92,w,.19,2.42)
  for(const side of [-1,1]){
    const z=-92+side*1.14
    b.quad(glass,[start,0,z],[end,0,z],[end,2.56,z],[start,2.56,z])
    b.box(brass,x,.93,z,w,.08,.09)
    b.box(ink,x,2.35,z,w,.22,.21)
    b.box(blue,x,2.22,z,w,.053,.07)
    for(let i=0;i<=10;i++){
      const u=start-i*w/10
      b.box(steel,u,1.26,z,.14,2.84,.15)
      b.box(p.paint,u,-.11,z,.74,.56,.34)
      if(i%2===0)b.box(amber,u,2.81,z,.19,.21,.2)
    }
  }
  // The contact face is tilted with the hatch normal, not the ship axes.
  const tilt=half+.18725
  b.rod(ink,[-39.78,1.25,-92],[-40.96,1.25,-92],1.71,1.19,16)
  for(let i=0;i<5;i++)b.ring(i===4?brass:steel,-39.88-i*.27,1.25,-92,1.63-i*.122,.084,0,i===4?tilt:half)
  b.ring(rubber,-41.10,1.25,-92,1.02,.104,0,tilt)
}

function casework(b,c,x,y,z,w,h,d){
  b.box(c,x,y,z,w,h,d)
  b.box(steel,x,y+.34*h,z,w+.016,.07*h,d+.016)
  for(const side of [-1,1])b.box(rubber,x+side*.33*w,y,z,.067*w,h+.011,d+.024)
  b.face(enamel,x,y+.044*h,z+.5*d+.008,w*.28,.22*h)
  b.face(ink,x,y+.044*h,z+.5*d+.012,w*.193,.071*h)
}

function bottle(b,c,x,y,z,r,h){
  b.tube(c,[x,y,z],[x,y+.8*h,z],r,r,6)
  b.tube(c,[x,y+.8*h,z],[x,y+.91*h,z],r,r*.49,6)
  b.rod(steel,[x,y+.91*h,z],[x,y+h,z],r*.49,r*.49,5)
  b.tube(enamel,[x,y+.58*h,z],[x,y+.68*h,z],r*1.03,r*1.03,6)
}

// The sample drawer belongs to the local guild. Its contents are kept
// behind the same low glass screen at each stop.
function samples(b,p){
  b.at(1.92,0,-.044,0,()=>{
    b.box(p.cloth,0,1.197,0,2.98,.19,.81)
    b.box(ink,0,1.307,0,2.86,.06,.73)
    b.text(chalk,p.stock,0,1.203,.42,.115)
    b.quad(glass,[-1.43,1.31,.39],[1.43,1.31,.39],[1.43,1.97,.39],[-1.43,1.97,.39])
    for(const x of [-1.43,1.43])b.box(pewter,x,1.628,.389,.038,.673,.04)
    b.box(bronze,0,1.969,.39,2.92,.045,.055)
    b.box(warm,0,1.942,.354,2.79,.019,.023)
    for(let i=-2;i<=2;i++){
      const x=.54*i,h=1.601+.097*cos(i*2.7)
      if(p===ports.orbit){
        b.rod(steel,[x,1.327,0],[x,1.4,0],.19,.165)
        b.tube(i%2?wood:recess,[x,1.396,0],[x,h,0],.122,.119,7)
        b.tube(brass,[x,h,0],[x,h+.043,0],.121,.124,7)
        b.rod(i%2?bronze:pewter,[x,h+.043,0],[x+.023,h+.152,0],.124,.116,7)
      }else if(p===ports.jovian){
        b.rod(steel,[x,1.323,0],[x,1.744,0],.121,.121,10)
        b.tube(pewter,[x,1.744,0],[x,1.807,0],.121,.059,10)
        b.tube(p.light,[x,1.604,0],[x,1.65,0],.124,.124,10)
        b.box(brass,x,1.815,0,.167,.048,.076)
      }else if(p===ports.earth){
        b.rod(wood,[x,1.334,0],[x,1.454,0],.094,.129)
        b.rod(leaf,[x,1.442,0],[x,h+.134,0],.016,.016,5)
        for(const s of [-1,1]){
          const y=h+.07*s
          const blade=[[x,y,0],[x+.115*s,y+.03,.07],[x+.21*s,y+.136,0],[x+.08*s,y+.12,-.08]]
          b.fabric(()=>b.quad(s>0?0x9ac249:leaf,...(s>0?blade:blade.reverse())))
        }
      }else{
        const y=h-.07
        b.box(i%2?wood:p.paint,x,(1.34+y)/2,0,.38,y-1.34,.51)
        b.box(enamel,x,y+.056,0,.386,.117,.51)
        b.box(brass,x,y+.121,0,.092,.025,.56)
        b.face(p.cloth,x,y+.056,.261,.31,.022)
      }
      b.face(pewter,x,1.307,.375,.153,.038)
    }
  })
}

function booth(b,p,market,rng,block){
  const x=market?6.04:8.6,z=market?-60.58:-86.35,w=market?8.82:6.7
  block(x,z-1.92,w+.1,5.17)
  b.at(x,0,z,0,()=>{
    b.box(recess,0,1.9,-4.24,w,3.8,.33)
    b.box(p.paint,0,1.55,-4.025,w-.22,2.7,.13)
    // Reverse wayfinding for the walk back from the telescope.
    plaque(b,0,2.83,-4.47,pi,w-.63,.88,market?'^ LIFT  22 M':'^ EXCHANGE  32 M',p.light)
    for(const side of [-1,1]){
      const u=side*(w*.5-.105)
      b.box(steel,u,1.9,-4.43,.162,3.8,.086)
      b.box(ink,u*.47,1.19,-4.42,w*.41,1.34,.063)
      for(let i=0;i<6;i++)b.box(steel,u*.47,.69+.19*i,-4.47,w*.39,.088,.09,.29)
      b.box(ink,u,1.69,.04,.2,3.38,.26)
      b.box(pewter,u,1.34,.18,.136,2.62,.055)
      b.box(p.light,u,2.35,.224,.095,.59,.035)
      b.box(steel,u,.47,-1.95,.16,.94,4.18)
      b.beam(brass,[u,2.51,0],[u,3.06,1.19],.096)
      b.beam(steel,[u,3.08,1.27],[u,3.8,-4.31],.12)
      b.box(steel,u,1.95,-4.05,.17,3.9,.34)
    }
    // Scalloped cloth shades, a rolled leading edge and brass stays.
    b.fabric(()=>{
      for(let i=0;i<12;i++){
        const u=(i-5.5)*w/12,c=i%3?market?p.cloth:wood:enamel
        b.box(c,u,3.51,-1.47,w/12-.008,.08,5.67,.126)
        b.box(c,u,3.036,1.32,w/12-.011,.26,.061)
      }
    })
    b.rod(brass,[-w*.51,3.17,1.365],[w*.51,3.17,1.365],.066)
    b.box(warm,0,2.94,.05,w-.5,.073,.19)
    b.box(ink,0,3.22,1.5,w-.18,.92,.2)
    b.text(chalk,market?'EXCHANGE':p.bar,0,3.21,1.618,.57,w-.84)
    if(market){
      b.box(p.paint,0,3.96,1.42,w-.18,.64,.174)
      b.text(chalk,p.name,0,3.96,1.532,.36,w-.52)
      for(const side of [-1,1])for(let i=0;i<3;i++)
        b.box(p.light,side*(w/2-.47-i*.22),3.22,1.625,.112,.49,.034,0,0,-.31)
    }
    b.box(steel,0,.51,0,w-.21,1.02,1.13)
    b.box(market?enamel:wood,0,1.045,0,w+.036,.108,1.32)
    b.rod(bronze,[-w/2,.985,.67],[w/2,.985,.67],.041)
    b.box(p.light,0,.91,.585,w-.39,.034,.048)
    for(let i=0;i<6;i++){
      const u=(i-2.5)*(w-.42)/6
      b.box(market?p.paint:wood,u,.52,.577,(w-.66)/6,.68,.066)
      b.box(recess,u,.737,.622,.38,.075,.051)
      b.box(pewter,u,.742,.66,.305,.038,.041)
    }
    // Stock on separate racks, visible behind the trader from the queue.
    for(let j=0;j<3;j++){
      const y=.73+j*.79
      b.box(steel,0,y,-3.69,w-.24,.094,.91)
      b.box(warm,0,y-.062,-3.4,w-.44,.035,.075)
      for(let i=0;i<9;i++){
        const u=(i-4)*(w-.46)/9
        const c=[pewter,brass,p.paint,enamel,p.cloth][Math.floor(rng()*5)]
        if(market && (i+j)%3)casework(b,c,u,y+.3,-3.73,.74,.49,.68)
        else for(const side of [-1,1])bottle(b,c,u+side*.16,y+.05,-3.64,.125,.38+rng()*.23)
      }
    }
    if(!market){
      for(let i=0;i<5;i++)bottle(b,i%2?p.paint:brass,-2.4+i*.29,1.1,.1,.101,.42)
      for(const u of [.73,1.47,2.21]){
        b.rod(pewter,[u,1.08,-.2],[u,1.52,-.2],.061)
        b.rod(brass,[u,1.52,-.2],[u,1.52,.12],.061)
        b.rod(enamel,[u,1.1,.12],[u,1.29,.12],.087)
      }
      return
    }
    // A survey cell on its charger beside the order terminal.
    const cell=-3.34
    b.rod(ink,[cell,1.1,0],[cell,1.22,0],.36,.32,16)
    b.rod(blue,[cell,1.22,0],[cell,1.69,0],.163,.163,16)
    for(const y of [1.27,1.69])b.rod(brass,[cell,y-.05,0],[cell,y+.05,0],.224,.215,16)
    for(const side of [-1,1])b.box(pewter,cell+side*.197,1.46,0,.046,.4,.073)
    b.box(ink,cell,.55,.66,1.34,.42,.073)
    b.text(chalk,'SURVEY CELL',cell,.55,.709,.1)
    // Recessed terminal with a separate keyshelf, receipt slot and a
    // two-sided reader mat for the clerk's freight tickets.
    b.box(ink,-.86,1.128,.191,.76,.057,.544)
    b.box(steel,-.86,1.212,.084,.232,.141,.163)
    b.box(pewter,-.86,1.512,.064,.814,.562,.088)
    b.box(ink,-.86,1.512,.12,.77,.522,.049)
    b.fabric(()=>b.face(0x0d181c,-.86,1.52,.146,.705,.458))
    b.text([.68,.99,1.03],'TRADE',-.98,1.663,.148,.073)
    b.text(p.light,p.code,-.598,1.667,.148,.032)
    b.face([.21,.43,.46],-.86,1.597,.149,.63,.006)
    for(let i=0;i<5;i++){
      const y=1.558-i*.05,m=.074+.18*(.5+.5*sin(i*2.1+p.name.length))
      b.face([.21,.37,.4],-1.089,y,.149,.133,.009)
      b.face(i===2?[1.14,.54,.13]:[.28,.72,.79],-.979+m/2,y,.149,m,.013)
      for(let j=0;j<3;j++)b.face([.36,.46,.48],-.615+.014*j,y,.149,.006,.019)
    }
    b.box(steel,-.86,1.157,.321,.714,.057,.201,.17)
    for(let j=0;j<2;j++)for(let i=0;i<8;i++)
      b.box(i===7?p.paint:recess,-1.154+i*.084,1.201-.017*j,.273+.09*j,.073,.019,.069,.17)
    b.box(recess,-1.713,1.108,-.049,.635,.018,.81)
    b.face(ink,-.86,1.129,.465,.534,.019)
    b.box(brass,-1.717,1.126,.33,.409,.014,.026)
    b.box(0xcac0a4,-1.686,1.122,-.12,.201,.008,.341,0,-.19)
    for(let j=0;j<6;j++)
      b.box(0x61574c,-1.676-.006*j,1.127,-.189+j*.032,.098+j%3*.025,.002,.006,0,-.19)
    samples(b,p)
  })
}

function handbills(b,p){
  // One large screen-printed club poster above a stamped letter and a chit.
  b.face(p.cloth,0,.333,.262,1.51,.919)
  b.face(p.paint,0,.747,.27,1.51,.072)
  b.text(chalk,p.club,0,.067,.278,.14,1.34)
  if(p===ports.orbit){
    b.quad(brass,[-.186,.248,.274],[.186,.248,.274],[.293,.557,.274],[-.293,.557,.274])
    b.face(ink,0,.49,.28,.442,.061)
    for(let i=-1;i<=1;i++)b.face(amber,i*.103,.628,.28,.038,.103)
  }else if(p===ports.jovian){
    for(let i=-2;i<=2;i++)b.face(i%2?chalk:blue,i*.169,.413,.28,.137,.188+.119*cos(i*2))
  }else if(p===ports.earth){
    for(const s of [-1,1])b.quad(p.light,[0,.235,.28],[s*.27,.286,.28],[s*.43,.624,.28],[s*.11,.533,.28])
  }else{
    for(let i=-2;i<=2;i++)b.face(p.light,.15*i,.419+.138*sin(i*2),.28,.087,.087)
  }
  b.quad(enamel,[-.755,-.718,.267],[-.021,-.65,.267],[-.034,-.143,.267],[-.777,-.211,.267])
  b.quad(pewter,[-.774,-.216,.277],[-.384,-.49,.277],[-.347,-.488,.277],[-.046,-.156,.277])
  b.face(p.paint,-.366,-.471,.287,.107,.11)
  b.face(brass,.403,-.458,.273,.664,.527)
  b.face(ink,.403,-.413,.281,.573,.16)
  b.text(chalk,p.code,.403,-.413,.29,.115)
  for(let i=0;i<12;i++)b.face(ink,.16+i*.044,-.598,.286,i%3 ? .017 : .03,.099)
  for(const x of [-.665,.665])for(const y of [-.198,.75])b.box(steel,x,y,.294,.066,.108,.026,0,0,x*.13)
}

function board(b,p,block){
  block(4.59,-76.55,5.98,1.04,'board')
  b.at(4.59,0,-76.55,0,()=>{
    for(const x of [-2.78,2.78]){
      b.box(steel,x,1.59,0,.18,3.18,.36)
      b.box(recess,x,.09,0,.43,.18,1.02)
      b.box(brass,x,1.92,.22,.093,1.46,.11)
    }
    b.box(ink,0,1.84,0,5.47,2.53,.34)
    b.box(p.paint,0,2.77,.19,5.3,.53,.066)
    b.text(chalk,'PORT NOTICES',0,2.77,.235,.308)
    const next=p===ports.jovian?'CALDERA':'PELAGOS'
    const routes=[['SC-07','DOCKED'],['VESPER','05.10'],['NACRE','LATE'],[next,'07.35']]
    for(let i=0;i<routes.length;i++){
      const y=2.22-i*.406,[ship,status]=routes[i]
      b.box(recess,-.91,y,.182,3.47,.366,.046)
      b.face(ink,-.818,y,.211,.023,.361)
      b.text(chalk,ship,-1.63,y,.221,.183)
      b.text(i===2?amber:blue,status,.11,y,.22,.169)
      b.box(i===2?red:blue,-2.462,y,.218,.067,.117,.03)
    }
    b.text(p.light,p.post+'  /  '+p.code,-1.61,.694,.187,.094,1.83)
    for(let i=0;i<16;i++)b.face(steel,-.53+i*.079,.694,.184,.033,.09)
    b.box(wood,1.73,1.63,.21,1.65,1.7,.079)
    b.at(1.73,1.63,0,0,()=>handbills(b,p))
    for(const x of [-2.78,2.78])for(const y of [.37,1.16,2.76]){
      b.rod(steel,[x,y,.18],[x,y,.232],.061)
      b.face(ink,x,y,.242,.071,.014)
    }
    b.box(steel,-1.26,.395,.053,2.42,.351,.54)
    b.box(ink,-1.26,.424,.332,2.25,.153,.036)
    for(let i=0;i<7;i++)b.box(i%3?enamel:bronze,-2.181+i*.234,.407,.351,.197,.112,.123,0,0,.073*(i%3-1))
    b.box(brass,-1.26,.289,.402,2.39,.035,.085)
    b.box(warm,0,3.089,.32,5.43,.071,.36)
    plaque(b,0,2.46,-.237,pi,5.34,.79,'^  LIFT  /  EXCHANGE',p.light)
    b.at(0,0,-.181,pi,()=>b.text(chalk,p.code,0,1.34,.016,.58))
  })
}

// Local +Z is forward. The stance sets the hip height and the reach of the hands.
function traveller(b,coat,pose,helmet=false,skin=0xb27050){
  b.fabric(()=>suit(b,coat,pose,helmet,skin))
}

function suit(b,coat,pose,helmet,skin){
  const seated=pose==='sit',operator=pose==='operator',hips=seated ? .56 : .925
  const officer=pose==='clerk'||pose==='sell',working=pose==='read'||operator
  const trousers=helmet?0x323c44:0x343737
  for(const side of [-1,1]){
    const x=side*.104,knee=[x,.478,seated ? .398 : side*.075+.054]
    const foot=[x*1.26,.12,seated ? .48 : side*.096]
    b.tube(trousers,[x,hips,0],knee,.104,.08)
    b.tube(trousers,knee,foot,.083,.056)
    b.tube(ink,[x,.51,knee[2]],[x,.417,knee[2]],.081,.079)
    b.box(0x45433c,x,.47,knee[2]+.065,.113,.117,.054,.12)
    b.at(foot[0],0,foot[2],side*.12,()=>{
      b.tailor(0x222221,[[.005,.076,.148,.049,.44],[.043,.078,.151,.049,.82],
        [.055,.074,.141,.049],[.093,.068,.127,.044],[.135,.068,.079],
        [.214,.074,.075,0,.6],[.222,.049,.05]],8)
      b.tube(0x625647,[0,.165,0],[0,.184,0],.077,.077,6)
    })
    const shoulder=[side*.197,hips+.432,0]
    const elbow=[side*.247,hips+.173,working ? .15 : .044]
    const hand=pose==='read'?[side*.141,hips+.326,.334]:
      officer?[side===1 ? .104 : -.184,hips+.225,side===1 ? .464 : .359]:seated?[side*.165,hips+.033,.28]:
        [side*.266,hips-.039,.13]
    b.tube(coat,shoulder,elbow,.087,.064)
    b.ball(coat,...shoulder,.088,.079,.095)
    b.ball(coat,...elbow,.071,.069,.071)
    if(!operator){
      b.tube(coat,elbow,hand,.074,.042)
      b.ball(rubber,...hand,.05,officer ? .031 : .063,officer ? .079 : .054)
      if(officer)b.ball(0x403b2e,hand[0]-side*.037,hand[1]+.004,hand[2]+.023,.022,.026,.037)
    }
    // Retroreflective braid follows the arm, including the raised sleeves.
    const cuff=t=>shoulder.map((a,i)=>a+(elbow[i]-a)*t)
    b.tube(helmet?pewter:0xb6a889,cuff(.31),cuff(.406),.084,.081)
    b.tube(recess,cuff(.428),cuff(.473),.081,.08,6)
  }
  b.at(0,hips,0,0,()=>{
    b.tailor(trousers,[[-.105,.127,.074],[-.062,.183,.127,0,.65],[.07,.16,.109]])
    b.tailor(coat,[[.042,.16,.113,0,.49],[.118,.177,.137,0,.83],
      [.127,.164,.129,0,.62],[.178,.17,.139],[.343,.207,.154,.008],
      [.437,.216,.134],[.477,.184,.122,-.003],[.512,.098,.082]])
    b.tailor(ink,[[.018,.184,.129],[.073,.182,.133],[.08,.168,.12]])
    b.box(0x726a59,0,.049,.133,.073,.049,.018)
    b.box(steel,-.16,.036,-.044,.091,.129,.114)
    b.tailor(0x272623,[[.464,.133,.125],[.502,.139,.125],[.549,.124,.106],
      [.558,.093,.086,0,.5],[.594,.072,.069,0,.56]])
    for(const side of [-1,1]){
      b.beam(recess,[side*.145,.47,.086],[side*.107,.321,.139],.045,.019)
      b.beam(rubber,[side*.107,.321,.139],[side*.071,.078,.123],.044,.023)
      b.box(pewter,side*.109,.337,.151,.047,.03,.013)
    }
    b.beam(recess,[0,.111,.135],[0,.36,.165],.014,.011)
    b.box(0x83785c,-.066,.367,.163,.084,.028,.012)
    if(!officer){
      b.tailor(0x353934,[[.128,.12,.05,-.16,.65],[.177,.156,.078,-.164],
        [.446,.139,.071,-.164],[.493,.104,.029,-.16]],8)
      b.box(ink,0,.248,-.235,.224,.086,.032)
      b.box(0xaba480,0,.396,-.235,.19,.019,.013)
    }
  })
  if(pose==='read')b.box(ink,0,hips+.343,.333,.297,.197,.034,-.5)
  if(operator){
    b.tube(steel,[0,1.421,0],[0,1.491,0],.153,.128,12)
    b.face(amber,-.059,1.202,.16,.068,.014)
    for(const side of [-1,1]){
      b.rod(steel,[side*.112,1.085,-.236],[side*.112,1.324,-.236],.046)
      b.box(brass,side*.154,1.008,-.046,.073,.109,.097)
    }
  }else if(pose!=='clerk')b.at(0,hips+.55,0,0,()=>portrait(b,coat,helmet,skin))
}

function portrait(b,coat,helmet,skin){
  if(helmet){
    // Rolled seal, painted composite shell and one continuous face shield.
    b.tailor(0x817f70,[[-.024,.099,.098],[.025,.13,.148,.016,.48],
      [.056,.139,.153,.016],[.173,.146,.162],[.229,.129,.143],
      [.276,.087,.097,-.01],[.294,.004,.005,-.016]],12)
    b.tailor(ink,[[.06,.141,.167,.015],[.097,.152,.171,.015],
      [.187,.149,.171,.012],[.206,.143,.168,.012]],12)
    b.tailor(0xc8ad74,[[.21,.144,.17,.012],[.223,.138,.158,.012]],12)
    b.tailor(0x192727,[[.071,.148,.18,.012],[.119,.157,.189,.012],
      [.164,.155,.185,.012],[.197,.147,.171,.012]],12,true)
    b.box(0x574e3d,0,.035,.164,.094,.037,.029)
    b.box(steel,0,.234,.147,.083,.039,.042,.44)
    b.box(0x1a2027,0,.234,.165,.064,.022,.015,.44)
    for(const side of [-1,1]){
      b.tube(recess,[side*.12,.119,-.019],[side*.158,.119,-.019],.061)
      b.rod(pewter,[side*.154,.119,-.019],[side*.166,.119,-.019],.044)
    }
  }else{
    // Dockhands wear sealed goggles, a half-mask and a low pressure cap.
    // Allow the jaw and cheeks to show between the mask and the headset.
    b.tailor(skin,[[.002,.045,.052,.022,.48],[.036,.062,.082,.035,.75],
      [.084,.083,.106,.021],[.151,.094,.109,.009],
      [.212,.087,.096,.004,.71],[.238,.048,.054]],12)
    b.tailor(0x242725,[[.111,.101,.118,.009],[.175,.103,.12,.008],
      [.182,.093,.107,.008]],12)
    b.tailor(0x292017,[[.115,.103,.125,.01],[.139,.107,.132,.01],
      [.17,.104,.125,.008]],10,true)
    b.tailor(0x393b34,[[.013,.054,.044,.082,.47],[.04,.068,.055,.086],
      [.077,.066,.057,.09],[.118,.034,.033,.112]],8)
    b.rod(ink,[0,.065,.134],[0,.065,.155],.029,.025)
    b.tailor(0x252827,[[.16,.102,.125,-.004,.58],[.2,.107,.127,-.007],
      [.244,.091,.109,-.01],[.265,.053,.055,-.016],[.269,.005,.006,-.016]],12)
    b.tailor(coat,[[.182,.104,.076,.092,.45],[.192,.107,.083,.092],[.197,.082,.06,.073]],10)
    for(const side of [-1,1]){
      b.tube(ink,[side*.075,.115,-.018],[side*.113,.115,-.018],.052)
      b.rod(steel,[side*.108,.115,-.018],[side*.124,.115,-.018],.039,.032)
    }
    b.rod(steel,[.115,.1,-.012],[.064,.065,.133],.005,.005,5)
    b.ball(ink,.064,.065,.133,.016,.012,.013)
  }
}

const operators=[
  {name:'Berth surveyor',x:-6.91,z:-68.77,yaw:-half,coat:enamel},
  {name:'Cargo inspector',x:7.61,z:-58.84,yaw:pi+.21,coat:0x294967},
]
const onDuty=p=>p===ports.deep?[operators[0]]:operators

// Boots and upper arms are planted. The forearms pivot together around the
// elbows when the inspector brings a manifest up to their visor.
function manifestReader(b,worker){
  return b.fabric(()=>readerRig(b,worker))
}
function readerRig(b,{name,x,z,yaw,coat}){
  const head=b.link(name+' / helmet',()=>portrait(b,coat,true))
  const arms=b.link(name+' / slate',()=>{
    for(const side of [-1,1]){
      const hand=[side*.141,.153,.184]
      b.rod(coat,[side*.247,0,0],hand,.071,.047)
      b.ball(rubber,...hand,.05,.058,.049)
      b.ball(0x403b2e,hand[0]-side*.032,.132,.22,.019,.025,.033)
    }
    b.box(ink,0,.17,.183,.327,.21,.034,-.5)
    b.box(pewter,0,.178,.16,.249,.16,.011,-.5)
    b.box(steel,0,.162,.202,.2,.154,.009,-.5)
    b.box(brass,0,.148,.213,.158,.016,.01,-.5)
  })
  head.position.set(x,1.475,z)
  arms.position.set(x+.15*sin(yaw),1.098,z+.15*cos(yaw))
  return t=>{
    const check=.5+.5*sin(.79*t+x)
    arms.rotation.set(.19-.68*check,yaw,0,'YXZ')
    head.rotation.set(.24+.12*check+.046*sin(t*2.26),yaw+.51*(1-check)*sin(t*.57+z),.046*cos(.94*t),'YXZ')
  }
}

function planter(b,rng,x,z,block){
  block(x,z,1.04,1.04)
  b.tube(steel,[x,0,z],[x,.68,z],.38,.51,12)
  b.rod(brass,[x,.63,z],[x,.71,z],.52,.52,12)
  b.rod(rubber,[x,.701,z],[x,.726,z],.45,.45,12)
  // The station grows hardy bromeliads. Each double-sided leaf bends
  // under its own weight, twists along the ribs and narrows at the tip.
  b.fabric(()=>{
    for(let i=0;i<12;i++){
      const a=i*2.4+.29*rng(),d=.135+.037*i,h=.96-.044*i+.19*rng()
      const colour=i%4===0?0x87914b:i%2?leaf:0x506a40
      const points=[]
      for(let j=0;j<=5;j++){
        const t=j/5,w=[.017,.055,.073,.062,.042,.001][j],u=.043+d*t**1.57
        const y=.71+h*(1.84*t-(.79+i*.074)*t*t)
        const angle=a+.18*t,twist=sin(i-t*2.7)*w*.59
        const left=[x+cos(angle)*u+w*sin(angle),y+twist,z+sin(angle)*u-w*cos(angle)]
        const right=[x+cos(angle)*u-w*sin(angle),y-twist,z+sin(angle)*u+w*cos(angle)]
        points.push([left,right])
      }
      b.blade(colour,points)
    }
  })
}

function bench(b,x,z,yaw,block){
  block(x-.07,z,1.12,3.33,'bench')
  b.at(x,0,z,yaw,()=>{
    for(const k of [-1,1]){
      b.box(steel,1.28*k,.23,0,.135,.46,.64)
      b.box(steel,1.28*k,.65,-.278,.124,.7,.118)
    }
    for(let i=0;i<4;i++)b.box(wood,0,.438,i*.154-.232,3.25,.058,.14)
    for(let i=0;i<3;i++)b.box(wood,0,.61+i*.178,-.314,3.25,.161,.064)
    b.box(warm,0,.324,0,2.32,.05,.32)
    if(x<0){
      casework(b,z< -100?recess:0x975433,.85,.669,.021,.681,.399,.391)
      for(const u of [.733,.967])b.rod(rubber,[u,.867,0],[u,.952,0],.021)
      b.rod(rubber,[.718,.952,0],[.982,.952,0],.022)
      b.box(enamel,1.086,.615,.242,.112,.197,.021,0,0,-.24)
      b.rod(enamel,[.221,.469,.079],[.221,.669,.079],.066,.084)
      b.rod(ink,[.221,.668,.079],[.221,.687,.079],.089)
    }
  })
}

function pallet(b,p,x,z,block,tall){
  block(x,z,2.56,1.65)
  b.at(x,0,z,0,()=>{
    for(const side of [-1,1])for(const k of [-1,1]){
      const u=side*.934,v=.61*k
      b.rod(rubber,[u-.084,.145,v],[u+.084,.145,v],.143)
      b.rod(steel,[u-.097,.145,v],[u+.097,.145,v],.076,.076,6)
    }
    b.box(pewter,0,.304,0,2.55,.16,1.6)
    b.box(bronze,0,.303,.814,2.53,.11,.05)
    casework(b,p.paint,0,.844,0,2.41,.89,1.45)
    if(tall)for(let i=0;i<2;i++)casework(b,i?pewter:wood,i*1.14-.57,1.721,0,1.06,.818,1.26)
  })
}

function bazaar(b,p,rng,block,lights){
  booth(b,p,true,rng,block)
  booth(b,p,false,rng,block)
  board(b,p,block)
  b.at(4.43,0,-61.47,-.28,()=>traveller(b,p.paint,'clerk'))
  const quiet=p===ports.deep
  const person=(x,z,yaw,c,pose,helmet)=>{
    block(x,z,.78,.81,'boots')
    b.at(x,0,z,yaw,()=>traveller(b,c,pose,helmet))
  }
  const [surveyor,inspector]=onDuty(p)
  const reader=({x,z,yaw,coat})=>person(x,z,yaw,coat,'operator',true)
  for(const x of [7.1,8.6,10.1]){
    block(x,-84.8,.94,1.17)
    b.tube(pewter,[x,.06,-84.8],[x,.69,-84.8],.061)
    b.rod(steel,[x,0,-84.8],[x,.078,-84.8],.293,.24)
    b.rod(p.cloth,[x,.68,-84.8],[x,.783,-84.8],.251,.259,12)
    b.ring(pewter,x,.29,-84.8,.449,.023,half)
  }
  b.at(8.62,0,-87.28,0,()=>traveller(b,wood,'sell',false,0x75452f))
  for(const [x,z,stack] of [[13.5,-52,true],[13.5,-54,false],[12.86,-93.5,true],
    [4.94,-100.8,true],[7.67,-100.8,false],[12.86,-112.9,true]])pallet(b,p,x,z,block,stack)
  for(const [x,z] of [[-3.95,-57.15],[-3.95,-119.1],[4.35,-90.55],[6.55,-115]])bench(b,x,z,-half,block)
  for(const [x,z] of [[-4,-54.5],[4.35,-93.1],[-4,-116.6],[6.55,-112.58]])planter(b,rng,x,z,block)
  if(p===ports.earth)for(let i=0;i<6;i++)planter(b,rng,11.74+i%2*1.35,-63.8-1.4*Math.floor(i/2),block)
  if(!quiet){
    reader(inspector)
    person(11.67,-72.19,.87,p.paint,'idle',false)
    person(12.81,-71.43,-2.14,enamel,'read',true)
    person(9.87,-105.1,-.64,brass,'read',true)
    b.at(-3.95,0,-57.67,-half,()=>traveller(b,p.paint,'sit',false,0xd09469))
    b.at(16.11,4.11,-79,-half,()=>traveller(b,brass,'idle',false))
    b.at(7.1,.285,-84.8,pi,()=>traveller(b,pewter,'sit',false))
  }
  reader(surveyor)
  for(const [x,z,w] of [[6,-60.5,7],[8.6,-86.5,5],[4.59,-76.12,4.4]]){
    for(const side of [-1,1])lights.push([x+side*w*.42,2.86,z,warm])
  }
}

const scope=[-6.09,1.866,-109.11]
const sight=t=>[scope[0]-.79*t,scope[1]+.329*t,scope[2]-.516*t]
function telescope(b,p,block){
  const [x,,z]=scope
  block(x,z,2.17,2.1)
  b.rod(steel,[x,0,z],[x,.09,z],1.03,.98,32)
  b.ring(brass,x,.097,z,.91,.032,half)
  for(let i=0;i<24;i++){
    const a=i*turn/24
    b.box(i%6?enamel:blue,x+.812*sin(a),.099,z+.812*cos(a),.028,.019,i%6 ? .092 : .18,0,a)
  }
  for(let i=0;i<3;i++){
    const a=i*turn/3
    const leg=t=>[x+.69*t*cos(a),1.32-1.21*t,z+.69*t*sin(a)]
    b.rod(pewter,leg(1),leg(0),.045,.087)
    b.tube(rubber,leg(.57),leg(.13),.078,.094)
    b.rod(brass,leg(.61),leg(.53),.086)
    b.rod(ink,leg(1),leg(.92),.091,.073)
    b.rod(steel,leg(.72),[x,.418,z],.021)
  }
  b.rod(ink,[x,1.15,z],[x,1.42,z],.218,.241,16)
  b.rod(brass,[x,1.303,z],[x,1.365,z],.245,.245,16)
  b.rod(steel,sight(-.98),sight(-.41),.082,.144,16)
  b.tube(rubber,sight(-.983),sight(-.785),.094,.104,16)
  b.rod(enamel,sight(-.44),sight(1.07),.18,.267,16)
  b.rod(ink,sight(1.07),sight(1.5),.292,.314,16)
  b.rod(blue,sight(1.505),sight(1.515),.255,.255,16)
  for(const t of [-.91,-.48,.05,.71,1.05,1.4]){
    const r=t<-.5 ? .112 : t<0 ? .195 : t<.6 ? .226 : t<1 ? .267 : .319
    b.rod(bronze,sight(t),sight(t+.066),r,r,16)
  }
  b.at(x,0,z,.993,()=>{
    // Fork mount, worm drive and strain relief beneath the azimuth dial.
    b.box(steel,0,1.414,0,.713,.115,.22)
    b.rod(ink,[-.417,1.866,0],[.417,1.866,0],.107,.107,16)
    for(const s of [-1,1]){
      b.box(p.paint,s*.309,1.639,0,.104,.484,.178)
      b.rod(brass,[s*.352,1.866,0],[s*.387,1.866,0],.156,.156,16)
      b.rod(pewter,[s*.42,1.866,0],[s*.432,1.866,0],.062)
      b.beam(steel,[s*.11,1.208,.066],[s*.29,1.015,.411],.05)
    }
    const wire=[[-.427,1.844,0],[-.463,1.327,.065],[-.48,.808,.146],
      [-.37,.647,.284],[-.281,.677,.437],[-.274,.868,.437]]
    for(let i=1;i<wire.length;i++)b.tube(rubber,wire[i-1],wire[i],.021)
    b.box(steel,0,1.02,.421,.89,.398,.11)
    b.box(ink,0,1.02,.489,.86,.366,.045)
    b.box(steel,0,.781,.42,.89,.129,.11)
    b.face(p.cloth,0,.778,.478,.83,.097)
    b.text(chalk,p.code+'  /  AZ',0,.778,.484,.055)
    for(const s of [-1,1]){
      b.rod(bronze,[s*.365,1.062,.51],[s*.365,1.062,.567],.047)
      b.face(chalk,s*.365,1.08,.571,.009,.031)
      b.face(p.light,s*.356,.787,.487,.052,.023)
    }
    b.text(chalk,'SIGNAL',0,1.087,.519,.093)
    for(let i=-2;i<=2;i++)b.face(recess,i*.133,.96,.515,.089,.148)
  })
  for(const u of [-3.72,1.48])b.rod(pewter,[u,3.81,-99],[u,9.1,-99],.03)
  plaque(b,-1.12,3.54,-99,0,5.94,.84,'< SIGNAL SCOPE',p.light)
  plaque(b,-1.12,3.54,-99.19,pi,5.94,.84,'^ LIFT  56 M',chalk)
}

// The planets in the hanging brass armillary are physical models. The
// little moons travel on eccentric hoops with the whole mechanism turning.
function armillary(b,p){
  b.ball(p.globe,0,0,0,.957)
  b.rod(brass,[0,-1.18,0],[0,1.26,0],.067)
  b.ring(brass,0,0,0,1.15,.047)
  b.ring(pewter,0,0,0,1.71,.031,1.19)
  b.ring(p.light,0,0,0,1.96,.016,-.93)
  b.ball(enamel,1.71,0,0,.153)
  b.ball(p.light,-1.96,0,0,.094)
  if(p===ports.orbit){
    for(let i=0;i<16;i++){
      const a=i*turn/16
      b.box(i%4?brass:p.light,1.27*cos(a),1.27*sin(a),0,.193,.058,.066,0,0,a)
    }
    b.ring(p.light,0,0,0,.967,.038,.46)
  }else if(p===ports.jovian){
    for(let i=-2;i<=2;i++)b.ring(i%2?enamel:p.band,0,i*.243,0,Math.sqrt(.91-(i*.243)**2),.074,half)
    b.ring(brass,0,0,0,1.49,.11,1.19)
  }else if(p===ports.earth){
    for(let i=0;i<4;i++)b.ring(p.band,0,0,0,.965,.018,0,i*pi*.25)
    for(const y of [-.6,0,.6])b.ring(enamel,0,y,0,Math.sqrt(.93-y*y),.022,half)
  }else{
    for(let i=0;i<5;i++)b.ball(p.light,0,.34*(i-2),.97,.061)
    b.ring(p.band,0,0,0,1.43,.047,-.93)
  }
}

function carrier(b,p){
  b.box(steel,0,-.064,0,1.29,.245,2.32)
  b.box(p.paint,0,-.29,0,.49,.28,1.68)
  casework(b,enamel,0,-1.32,0,1.54,1.25,2.15)
  for(const side of [-1,1]){
    for(const k of [-1,1])b.beam(bronze,[side*.53,-.13,k*.91],[side*.827,-2.08,k*1.14],.089)
    b.box(ink,side*.84,-2,0,.18,.176,2.47)
    b.box(amber,side*.948,-1.96,0,.044,.059,2.36)
  }
  b.box(steel,0,-2.06,0,1.87,.157,2.53)
  b.box(warm,0,-2.16,0,.73,.067,.84)
}

// A glassed-in transfer lock beyond the end of the public deck. Both ends
// of the belt disappear inside steel cabinets before the next consignment.
function sortingBay(b,p,lights){
  b.at(1.2,0,-126.37,0,()=>{
    b.box(ink,0,1.9,-1.11,10.7,3.6,.23)
    b.box(recess,0,3.52,0,10.7,.24,2.73)
    b.box(steel,0,.21,0,10.7,.42,2.73)
    b.box(pewter,0,.73,0,9.8,.18,.98)
    b.box(ink,0,.55,.49,9.8,.12,.04)
    for(let i=-8;i<=8;i++){
      b.box(i%4?steel:p.paint,i*.56,.55,.534,.45,.067,.029)
      b.box(steel,i*.56,1.93,-.92,.041,2.57,.12)
    }
    for(const side of [-1,1]){
      b.box(steel,side*5.24,1.92,0,.26,3.44,2.74)
      b.box(p.cloth,side*4.74,1.57,.19,1.18,1.96,1.89)
      b.box(bronze,side*4.74,2.53,.27,1.27,.12,1.98)
      b.text(chalk,side>0?'OUT':'IN',side*4.74,1.75,1.159,.248)
      b.box(side>0?blue:amber,side*4.74,1.36,1.159,.73,.064,.046)
      b.box(warm,side*2.27,3.33,.79,3.96,.09,.17)
      lights.push([1.2+side*2.27,3.22,-125.56,warm])
      for(let i=0;i<3;i++)b.box(i===1?brass:steel,side*3.54,1.41+i*.21,-.78,2.83,.095,.104)
    }
    b.box(steel,0,3.08,0,9.6,.27,.56)
    b.box(enamel,0,3.11,.301,9.54,.048,.06)
    plaque(b,0,3.63,1.17,0,7.56,.65,p.post+'  /  '+p.code,p.light)
  })
}

// The little customs tug has a pressure cabin up front, exposed feed
// lines, a tow saddle, opposed pods and a pair of external running lights.
function courier(b,p){
  b.box(ink,0,0,0,1.38,1.18,5.57)
  b.box(enamel,0,.24,-2.01,1.62,1.21,1.67)
  b.box(recess,0,.44,-2.78,1.67,.53,.4,-.24)
  b.box(p.paint,0,-.34,-2.49,1.75,.32,1.28)
  b.box(steel,0,-.62,.88,2.16,.23,3.81)
  b.box(p.cloth,0,.39,.81,1.63,1.06,3.46)
  for(const z of [-.85,.83,2.49])b.box(brass,0,.38,z,1.76,1.24,.12)
  for(const side of [-1,1]){
    const x=1.35*side
    for(const z of [-1.44,1.58])b.beam(steel,[0,.13,z],[x,-.26,z],.36,.48)
    b.rod(enamel,[x,-.13,-1.78],[x,-.13,1.91],.42,.48)
    b.rod(p.paint,[x,-.13,-1.49],[x,-.13,-.92],.446,.46)
    b.rod(ink,[x,-.13,1.96],[x,-.13,2.63],.37,.54)
    b.rod(pewter,[x,-.13,2.62],[x,-.13,2.68],.422)
    b.box(bronze,x+.418*side,-.1,0,.064,.1,3.36)
    b.box(steel,x,.53,.89,.14,.67,.46)
  }
}

function portTraffic(kit,root,p,lights){
  let slide,upper,lower,grab,parcel,tug
  const readers=[]
  kit.build(root,'Port operations',b=>{
    for(const worker of onDuty(p))readers.push(manifestReader(b,worker))
    slide=b.link('Transfer carriage',()=>{
      b.box(p.paint,0,.144,0,.94,.362,.758)
      b.box(steel,0,.164,.39,.78,.188,.047)
      for(let j=-1;j<=1;j++)b.box(enamel,j*.165,.16,.423,.067,.15,.019,0,0,-.26)
    })
    function hinge(name,colour){
      return b.link(name,()=>{
        b.rod(ink,[0,0,-.194],[0,0,.197],.164,.164,12)
        b.rod(brass,[0,0,.195],[0,0,.237],.103,.103,12)
        b.box(colour,0,-.46,0,.194,.77,.163)
        b.box(recess,0,-.46,.09,.076,.51,.045)
        b.rod(pewter,[.139,-.19,0],[.139,-.79,0],.029)
      })
    }
    upper=hinge('Sorter shoulder',p.paint)
    lower=hinge('Sorter elbow',pewter)
    grab=b.link('Magnetic shoe',()=>{
      b.rod(steel,[0,.14,-.164],[0,.14,.164],.124)
      b.box(ink,0,.061,0,.63,.117,.48)
      b.face(brass,0,.063,.249,.57,.05)
    })
    parcel=b.link('Consignment',()=>casework(b,p.paint,0,0,0,.78,.49,.62))
    tug=b.link('Customs tug',()=>courier(b,p))
  })
  for(const side of [-1,1])lights.push([side*1.35,-.13,2.74,blue,false,tug])
  lights.push([-1.35,.91,.89,red,false,tug],[1.35,.91,.89,p.light,false,tug])
  return t=>{
    for(const animate of readers)animate(t)
    // Dock the shoe before lifting. The free return stroke starts only
    // after the load has touched down and the magnet has cleared it.
    const cycle=(t+5.06)%11.2
    const ease=(a,b)=>{
      const u=Math.max(0,Math.min(1,(cycle-a)/(b-a)))
      return u*u*(3-2*u)
    }
    const lift=ease(3.1,4.2)-ease(6.3,7.4),carry=ease(4.15,6.35)
    const load=-.28+2.96*carry,z=-126.37
    parcel.position.set(load+3.26*(ease(.15,2.2)-1+ease(8.35,10.5)),1.071+.73*lift,z)
    const x=load-2.96*ease(8.7,11.1)
    const y=1.321+.73*(1-ease(2.05,2.93)+lift+ease(7.59,8.42))
    const angle=Math.acos((2.92-y-.14)/1.84)
    slide.position.set(x,2.92,z)
    upper.position.set(x,2.92,z-.068)
    upper.rotation.z=angle
    lower.position.set(x+.92*sin(angle),(2.92+y+.14)/2,z+.068)
    lower.rotation.z=-angle
    grab.position.set(x,y,z)

    // The long axis of the orbit follows the berth. Slow into the turn
    // and stay high enough to clear the telescope's line to the beacon.
    const a=t*.063-.32
    tug.position.set(-18.5+5.25*cos(a),11.7+.31*sin(2*a),-89-55*sin(a))
    tug.rotation.y=Math.atan2(5.25*sin(a),55*cos(a))
  }
}

function harbour(b,p,rng){
  // Keep the entire projected hull clear. The neighbouring berths sit
  // well beyond Intrepid, with the service truss below her keel.
  for(const [x,y,z,yaw] of [[-144,14,-22,half],[-144,-7,-172,half],[33,13,-202,-.24]]){
    b.at(x,y,z,yaw,()=>{
      b.rod(steel,[0,-45,0],[0,24,0],1.74,.88)
      b.rod(enamel,[0,-4,0],[0,3,0],6.3,5.4,12)
      b.rod(p.paint,[0,-3.3,0],[0,-.7,0],6.43,6.22,12)
      b.rod(pewter,[0,12,0],[0,19,0],1.92,1.4,12)
      b.ring(bronze,0,-1,0,7.1,.28,half)
      b.ball(red,0,24.14,0,.28)
      for(let j=0;j<24;j++){
        const a=j*turn/24
        b.box(rng()<.31?ink:warm,5.7*sin(a),1.59,5.7*cos(a),1.03,.38,.28,0,a)
      }
      for(const s of [-1,1]){
        b.beam(pewter,[0,7,0],[s*26,7,0],.66)
        b.rod(steel,[0,-6,0],[s*19,7,0],.29)
        for(let i=0;i<4;i++){
          const u=s*(5.9+i*5.14)
          b.box(0x223c5e,u,7,-.51,4.86,12.2,.22,-.27)
          for(const v of [-1,1])b.box(pewter,u+v*2.44,7,-.51,.072,12.25,.27,-.27)
        }
      }
    })
  }
  for(const y of [-29,-35])b.box(steel,-144,y,-97,1.3,1.22,150)
  for(let i=0;i<15;i++){
    const z=-22-10*i
    b.beam(pewter,[-144,-29,z],[-144,-35,z-5],.68)
    b.beam(pewter,[-144,-35,z-5],[-144,-29,z-10],.68)
    b.box(amber,-143.14,-29,z,.47,.52,1.1)
  }
  // The five-tap beacon is precisely on the telescope's optical axis.
  const [x,y,z]=sight(128)
  b.rod(pewter,[x,y-10,z],[x,y,z],.37,.16)
  b.rod(steel,[x,y-5,z],[x,y-1.7,z],1.55,.82)
  for(const side of [-1,1])b.box(0x394969,x,y-4,z+side*4.5,.32,2.49,6)
}

export function createConcourse(T,group,place,seed=7){
  const p=Object.hasOwn(ports,place)?ports[place]:ports.orbit,rng=seedRandom(seed^0x47cab)
  const root=new T.Group(),paint=finishes(T),kit=workshop(T,paint),lights=[]
  root.name=p.name+' / '+p.suffix
  group.add(root)
  const sites=[
    {id:'exchange',name:'Market exchange',p:[2.51,1.24,-58.64],range:3},
    {id:'notice',name:'Port notices',p:[2.56,1.53,-75.35],range:3},
    {id:'scope',name:'Signal telescope',p:[-4.56,1.51,-107.85],range:3},
  ]
  const colliders=[
    [-8.8,-126,-7.63,-41],[17.35,-126,19.5,-41],
    [-8.8,-126,19.5,-124.71],[-8.8,-42.41,19.5,-41],
    [-7.95,-93.8,-7.42,-90.2],
  ]
  const contacts=[]
  function block(x,z,w,d,kind){
    colliders.push([x-w/2,z-d/2,x+w/2,z+d/2])
    contacts.push([x,z,w/2,d/2,kind])
  }
  const hall=kit.build(root,'Trading hall',b=>{
    shell(b,p,lights,rng)
    markings(b,p)
    gangway(b,p)
    bazaar(b,p,rng,block,lights)
    telescope(b,p,block)
    sortingBay(b,p,lights)
    harbour(b,p,rng)
    b.rod(brass,[-.64,6.69,-64],[-.64,9.1,-64],.047)
    b.box(steel,-.64,9.045,-64,.32,.27,5.22)
  })
  bounceLight(hall,paint.metal,lights)
  floor(T,root,paint,contacts,p,rng)
  const planets=kit.build(root,'Armillary',b=>armillary(b,p))
  planets.position.set(-.64,5.53,-64)
  const freight=kit.build(root,'Overhead freight',b=>carrier(b,p))
  const traffic=portTraffic(kit,root,p,lights)
  const merchant=kit.build(root,'Exchange clerk',b=>b.fabric(()=>portrait(b,p.paint,false,0xbd7958)))
  merchant.position.set(4.43,1.475,-61.47)
  const signal=kit.build(root,'Five taps',b=>{
    b.ball(blue,...sight(128),.72)
    b.rod(blue,sight(-1.01),sight(-.978),.068)
    b.at(scope[0],0,scope[2],.993,()=>{
      for(let j=-2;j<=2;j++)b.box(blue,j*.133,.96,.531,.066,.112,.021)
    })
  })
  const pulse=paint.lit.clone()
  signal.children[0].material=pulse
  const shine=highlights(T,root,lights)
  kit.close()
  let t=0,disposed=false
  function update(s,dt,camera){
    if(disposed || s?.paused)return
    if(Number.isFinite(dt) && dt>0)t+=Math.min(.25,dt)
    planets.rotation.y=-.34+.093*t
    freight.position.set(12.1,6.73,-83.6+34.3*sin(.061*t+.35))
    traffic(t)
    // The clerk looks up from the till when a visitor joins the queue.
    const visitor=s?.shore?.p
    const dx=visitor?visitor[0]-merchant.position.x:0,dz=visitor?visitor[2]-merchant.position.z:0
    const attention=Math.max(0,Math.min(1,dz,(7-Math.hypot(dx,dz))/3))
    const turnTo=Math.max(-1,Math.min(.7,Math.atan2(dx,dz)))
    merchant.rotation.y=attention*turnTo+(1-attention)*(.08+.18*sin(t*.82))
    merchant.rotation.x=.16*(1-attention)+.027*sin(t*2)
    const beat=t%8.5
    let brightness=.08
    for(const tap of [0,.38,.76,1.69,2.31])if(beat>=tap)brightness+=1.82*Math.exp(-10*(beat-tap))
    pulse.color.setScalar(brightness)
    shine.update(s,camera,t)
  }
  function dispose(){
    if(disposed)return
    disposed=true
    root.removeFromParent()
    root.traverse(o=>{
      o.geometry?.dispose()
      o.skeleton?.dispose()
    })
    root.clear()
    for(const part of Object.values(paint))part.dispose()
    pulse.dispose()
    shine.map.dispose()
    shine.material.dispose()
  }
  update(null,0)
  return {sites,colliders,update,dispose}
}
