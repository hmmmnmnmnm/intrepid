import {
  AdditiveBlending,BoxGeometry,BufferGeometry,CylinderGeometry,Float32BufferAttribute,IcosahedronGeometry,
  InstancedBufferAttribute,InstancedMesh,Matrix4,Points,Quaternion,ShaderMaterial,Vector3
} from 'three'
import {randomSequence} from '../stage/textures.js'
import {exteriorLayer} from '../stage/worlds.js'

// Objects at the two ends of the depth scale. In the belt, gravel and one
// surveyed boulder cross in front of a cluster that holds its bearing. Around
// the worlds, a few running lights show where other people are going.

// A battered body with flat breaks and old impacts. The same function gives
// its normals, so facets stay crisp at any triangle count.
function rockShape(random){
  const axis=()=>new Vector3(random()-.5,random()-.5,random()-.5).normalize()
  const breaks=Array.from({length:10},()=>({n:axis(),d:.62+.36*random()}))
  const pits=Array.from({length:13},()=>({n:axis(),a:.10+.33*random()**2}))
  const q=random()*6.28
  return ({x,y,z})=>{
    let r=1+.105*Math.sin(4.1*x+1.9*z+q)*Math.cos(3.6*y+1.3*x)+.060*Math.sin(8.3*y-4.7*z+q)+.026*Math.cos(17.*x+13.*z-9.*y)
    for(const {n,d} of breaks){
      const c=x*n.x+y*n.y+z*n.z
      if(c>.05)r=Math.min(r,d/c)
    }
    for(const {n,a} of pits){
      const g=Math.acos(Math.min(1,Math.max(-1,x*n.x+y*n.y+z*n.z)))/a
      if(g<1.5)r+=a*(g<1?-.24*(1-g*g):0)+a*.085*Math.exp(-(((g-1.02)*5)**2))
    }
    return r+.011*Math.sin(31*x+q)*Math.sin(29*y)*Math.sin(33*z)
  }
}
function rock(detail,random){
  const shape=rockShape(random),base=new IcosahedronGeometry(1,detail),at=base.attributes.position
  const points=new Float32Array(at.count*3),normals=new Float32Array(at.count*3)
  const d=new Vector3(),u=new Vector3(),v=new Vector3(),p=new Vector3(),e=.35/(detail+1)
  const on=dir=>{dir.normalize();return dir.multiplyScalar(shape(dir))}
  for(let i=0;i<at.count;i++){
    d.fromBufferAttribute(at,i).normalize()
    u.set(d.z,0,-d.x)
    if(u.lengthSq()<.01)u.set(1,0,0)
    u.normalize();v.crossVectors(d,u)
    p.copy(d).multiplyScalar(shape(d))
    const a=on(d.clone().addScaledVector(u,e)).sub(p),b=on(d.clone().addScaledVector(v,e)).sub(p)
    a.cross(b).normalize()
    if(a.dot(d)<0)a.negate()
    p.toArray(points,i*3);a.toArray(normals,i*3)
  }
  base.dispose()
  return {shape,points:Array.from(points),normals:Array.from(normals)}
}
function geometryOf(points,normals,tints){
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(points,3))
  geometry.setAttribute('normal',new Float32BufferAttribute(normals,3))
  geometry.setAttribute('tint',new Float32BufferAttribute(tints,4))
  return geometry
}
const stone=count=>Array.from({length:count*4},()=>0)

// The marker on rock 351 is ordinary field equipment. A 3.4 m mast on three
// legs, a 1.5 m number plate, two reflectors, a tool case and a safety line.
function surveyed(radius){
  const {shape,points,normals}=rock(17,randomSequence(0x351a7))
  for(let i=0;i<points.length;i++)points[i]*=radius
  const tints=stone(points.length/3)
  const up=new Vector3(-.34,.78,-.52).normalize()
  const foot=up.clone().multiplyScalar(shape(up)*radius-.12)
  // Local axes at the site. The plate looks out towards the traffic lane.
  const face=new Vector3(-.80,-.02,-.60),right=new Vector3().crossVectors(up,face).normalize()
  face.crossVectors(right,up)
  const frame=new Matrix4().makeBasis(right,up,face).setPosition(foot)
  const m=new Matrix4(),q=new Quaternion(),p=new Vector3(),n=new Vector3(),one=new Vector3(1,1,1),y=new Vector3(0,1,0)
  function add(shape3,matrix,tint){
    const g=shape3.index?shape3.toNonIndexed():shape3,a=g.attributes.position,b=g.attributes.normal
    m.multiplyMatrices(frame,matrix)
    for(let i=0;i<a.count;i++){
      points.push(...p.fromBufferAttribute(a,i).applyMatrix4(m).toArray())
      normals.push(...n.fromBufferAttribute(b,i).transformDirection(m).toArray())
      tints.push(...tint)
    }
    if(g!==shape3)g.dispose()
    shape3.dispose()
  }
  const box=(x,h,z,w,t,d,tint)=>add(new BoxGeometry(w,t,d),new Matrix4().makeTranslation(x,h,z),tint)
  const rod=(a,b,r,tint)=>{
    const from=new Vector3(...a),to=new Vector3(...b),span=to.clone().sub(from),length=span.length()
    q.setFromUnitVectors(y,span.normalize())
    add(new CylinderGeometry(r,r,length,10),new Matrix4().compose(from.add(to).multiplyScalar(.5),q,one),tint)
  }
  const alloy=[.36,.37,.37,1],white=[.66,.64,.58,1],ochre=[.56,.29,.045,1],ink=[.035,.038,.042,1],lamp=[1,.48,.10,2]
  rod([0,-.2,0],[0,3.42,0],.042,alloy)
  for(let i=0;i<3;i++){
    const a=i*2.0944+.5,c=Math.cos(a),s=Math.sin(a)
    rod([.05*c,1.72,.05*s],[1.02*c,-.34,1.02*s],.026,alloy)
    box(1.02*c,-.02,1.02*s,.20,.045,.20,ochre)
  }
  box(0,2.28,.075,1.50,.90,.030,white)
  box(0,2.28,.050,1.56,.96,.024,ink)
  // Seven-bar numerals cut from plate and fixed proud of the board.
  const bars=[[0,.24,.20,.045],[.10,.12,.045,.20],[.10,-.12,.045,.20],[0,-.24,.20,.045],[-.10,-.12,.045,.20],[-.10,.12,.045,.20],[0,0,.20,.045]]
  ;[[0,1,2,3,6],[0,2,3,5,6],[1,2]].forEach((digit,i)=>{
    for(const k of digit){
      const [x,h,w,t]=bars[k]
      box((i-1)*.44+x,2.28+h,.098,w,t,.016,ink)
    }
  })
  for(const x of [-.34,.34])add(new CylinderGeometry(.15,.15,.05,18),
    new Matrix4().makeRotationX(Math.PI/2).setPosition(x,3.02,.07),[.72,.16,.07,1])
  box(0,3.02,.03,.86,.05,.05,alloy)
  add(new CylinderGeometry(.060,.075,.13,14),new Matrix4().makeTranslation(0,3.48,0),lamp)
  box(1.72,.20,-.55,.95,.44,.52,ochre)
  box(1.72,.20,-.27,.98,.06,.03,ink)
  box(1.72,.47,-.55,.40,.03,.06,alloy)
  // The line runs from the mast to a ring bolt and sags where it is slack.
  let last=[.03,1.15,0]
  for(let i=1;i<=8;i++){
    const t=i/8,next=[-2.7*t+.03,1.15-1.28*t-.42*Math.sin(Math.PI*t)*(1-.4*t),.75*t]
    rod(last,next,.013,[.62,.30,.05,1]);last=next
  }
  return geometryOf(points,normals,tints)
}

const rockVertex=`
  attribute vec4 motion,tint;
  uniform mat3 bodyToWorld;
  uniform float seconds;
  varying vec3 solid,facing,skyNormal,hue;
  varying float kind,salt,range;
  void main(){
    vec3 centre=instanceMatrix[3].xyz;
    float size=1.;
    if(motion.y>0.){
      // Each rock keeps one line past the ship and resets out of sight.
      float track=mod(centre.z+motion.x+seconds*motion.y,2.*motion.x)-motion.x;
      centre.z=track;
      size=1.-smoothstep(.86,1.,abs(track)/motion.x);
    }
    float a=seconds*motion.z+motion.w*6.2831853,c=cos(a),s=sin(a);
    vec3 pole=normalize(vec3(.31,motion.w-.5,.62));
    mat3 axes=mat3(instanceMatrix);
    vec3 stretch=vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2]));
    vec3 body=axes*position,n=normalize(axes*(normal/stretch));
    solid=body;facing=n;
    body=body*c+cross(pole,body)*s+pole*dot(pole,body)*(1.-c);
    n=n*c+cross(pole,n)*s+pole*dot(pole,n)*(1.-c);
    skyNormal=n;
    hue=tint.rgb;kind=tint.a;salt=motion.w;
    vec3 middle=centre*bodyToWorld+vec3(0.,0.,48.);
    range=distance(cameraPosition,middle);
    // Gravel shrinks away before it can fill the lens.
    if(motion.x<300.)size*=smoothstep(7.,26.,range);
    gl_Position=projectionMatrix*viewMatrix*vec4((centre+body*size)*bodyToWorld+vec3(0.,0.,48.),1.);
  }
`
const rockFragment=`
  uniform sampler2D grain;
  uniform vec3 sunAxis;
  uniform float seconds;
  varying vec3 solid,facing,skyNormal,hue;
  varying float kind,salt,range;
  void main(){
    vec3 smoothN=normalize(skyNormal),n=smoothN,albedo=hue;
    if(kind<.5){
      vec3 w=facing*facing;
      w/=max(.001,w.x+w.y+w.z);
      vec3 p=solid*.094+salt*3.7;
      vec3 broad=w.x*texture2D(grain,p.zy).rga+w.y*texture2D(grain,p.xz).rga+w.z*texture2D(grain,p.xy).rga;
      p*=5.7;
      vec3 chips=w.x*texture2D(grain,p.zy).grb+w.y*texture2D(grain,p.xz).grb+w.z*texture2D(grain,p.xy).grb;
      float vein=1.-smoothstep(.012,.05,abs(broad.y-.48+.22*(chips.x-.5)));
      albedo=mix(vec3(.118,.124,.136),vec3(.270,.184,.130),smoothstep(.22,.80,salt+.9*(broad.x-.5)));
      albedo*=.34+.82*broad.x+.52*chips.y+.55*vein;
      n=normalize(n+.62*(broad-.5)+.66*(chips-.5));
    }
    float day=max(0.,dot(n,sunAxis))*smoothstep(-.26,.14,dot(smoothN,sunAxis));
    vec3 light=vec3(1.66,1.49,1.32)*day+vec3(.013,.018,.030)
      +vec3(.032,.022,.015)*max(0.,dot(n,vec3(.71,-.22,-.67)));
    vec3 color=albedo*light;
    if(kind>1.5){
      float beat=fract(seconds*.55);
      color=hue*(.20+5.5*(exp(-19.*beat)+.8*step(.16,beat)*exp(-19.*(beat-.16))));
    }
    color=mix(color,vec3(.0045,.0055,.0085),.72*smoothstep(700.,2300.,range));
    gl_FragColor=vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function makeBeltField(scene,grain,sunAxis,bodyToWorld){
  const random=randomSequence(0x2f6e1b),seconds={value:0}
  const material=new ShaderMaterial({name:'Surveyed belt',vertexShader:rockVertex,fragmentShader:rockFragment,
    uniforms:{grain:{value:grain},sunAxis:{value:sunAxis},bodyToWorld:{value:bodyToWorld},seconds}})
  const meshes=[],matrix=new Matrix4(),turn=new Quaternion(),at=new Vector3(),size=new Vector3(),axis=new Vector3()
  function swarm(name,geometry,rows){
    const mesh=new InstancedMesh(geometry,material,rows.length)
    const motion=new InstancedBufferAttribute(new Float32Array(rows.length*4),4)
    rows.forEach(([x,y,z,r,limit,speed,spin,fixed],i)=>{
      axis.set(random()-.5,random()-.5,random()-.5).normalize()
      turn.setFromAxisAngle(axis,fixed?0:6.28*random())
      size.set(1,fixed?1:.62+.6*random(),fixed?1:.60+.55*random()).multiplyScalar(r)
      mesh.setMatrixAt(i,matrix.compose(at.set(x,y,z),turn,size))
      motion.setXYZW(i,limit,speed,spin,fixed?0:random())
    })
    geometry.setAttribute('motion',motion)
    mesh.name=name
    mesh.visible=mesh.frustumCulled=false
    mesh.raycast=()=>{}
    mesh.layers.enable(exteriorLayer)
    meshes.push(mesh)
    scene.add(mesh)
  }
  const plain=detail=>{
    const {points,normals}=rock(detail,random)
    return geometryOf(points,normals,stone(points.length/3))
  }
  // Gravel thins and thickens along the lane. Nothing crosses her 30 m radius.
  swarm('Belt gravel',plain(1),Array.from({length:230},(_,i)=>{
    const a=6.283*random(),r=35+118*random()**.72,knot=Math.floor(random()*5)*104-208
    const z=i%3?knot+(random()+random()-1)*74:(random()-.5)*520
    return [r*Math.cos(a),r*Math.sin(a),Math.max(-259,Math.min(259,z)),.10+1.15*random()**4,260,36+9*random(),(random()-.5)*1.1]
  }))
  // Two far groups hold still against the stars. They are the reference that
  // makes the drift of a near rock readable from the chair and from outside.
  swarm('Belt clusters',plain(2),Array.from({length:104},(_,i)=>{
    const ahead=i<46,c=ahead?[-430,-95,-1560]:[1010,-470,1120],s=ahead?240:330
    const g=()=>(random()+random()+random()-1.5)*.95
    return [c[0]+s*g(),c[1]+.34*s*g(),c[2]+.8*s*g(),5+34*random()**3,5000,0,(random()-.5)*.05]
  }))
  swarm('Survey rock 351',surveyed(11),[[57,16,-46,1,640,31,0,true]])
  return {
    update(show,time){
      seconds.value=time
      for(const mesh of meshes)mesh.visible=show
    },
    dispose(){
      for(const mesh of meshes){scene.remove(mesh);mesh.geometry.dispose();mesh.dispose()}
      material.dispose()
    }
  }
}

// Running lights. One draw holds every craft, and a number selects the place.
// Each row is a craft: middle of its lane, travel over the whole trip, trip in
// seconds, scale in metres and the kind of lights it shows.
const ids={earth:1,dock:2,berth:3,rings:4,belt:5,atmosphere:6,jovian:7}
const craft=[
  ['earth',[640,-250,-1480],[520,60,260],190,7,'ship'],['earth',[1180,-560,900],[-420,70,620],240,9,'ship'],
  ['earth',[330,-118,-1760],[0,0,0],1,12,'station'],
  ['dock',[-560,-210,-1380],[690,-30,210],160,8,'ship'],['dock',[930,-430,1240],[-260,190,-520],210,8,'ship'],
  ['berth',[880,265,-760],[-760,-210,1120],96,8,'ship'],['berth',[1240,390,1010],[520,150,-880],132,7,'ship'],
  ['rings',[-395,-120,-1610],[0,0,0],1,6,'buoy'],['belt',[690,55,-1180],[-260,-30,330],210,8,'ship'],
  ['atmosphere',[-690,330,-1420],[420,0,-360],150,6,'ship'],['jovian',[610,145,-1490],[-130,0,210],200,9,'buoy']
]
const fits={
  // offset, colour, size, blink period, lit fraction, phase
  ship:[[[0,0,0],[.85,.80,.70],3.1,1,1,0],[[-.9,0,.1],[1,.07,.04],2.4,1,1,0],[[.9,0,.1],[.05,.85,.32],2.4,1,1,0],
    [[0,.5,.3],[2.3,2.4,2.6],4.6,1.9,.035,0],[[0,-.4,.3],[2.1,.14,.08],3.9,1.9,.05,.46],[[0,0,1.2],[.25,.52,1],3,1,1,0]],
  station:[[[0,0,0],[.95,.86,.70],3.2,1,1,0],[[-1.1,.1,0],[.80,.74,.62],2.5,1,1,0],[[1.2,.05,0],[.80,.74,.62],2.5,1,1,0],
    [[0,1.9,0],[2,.12,.07],4,3.2,.10,0],[[0,-1.3,0],[.12,2.2,.75],4.8,3.2,.16,.5]],
  buoy:[[[0,0,0],[.62,.56,.46],2.4,1,1,0],[[0,.8,0],[2.6,2.5,2.2],5,4,.035,0],[[0,.8,0],[2.6,2.5,2.2],5,4,.035,.88]]
}
const trafficVertex=`
  attribute vec4 lane,lamp,blink;
  attribute float trip;
  uniform mat3 bodyToWorld;
  uniform float seconds,place,scale;
  varying vec3 vLight;
  void main(){
    if(abs(blink.x-place)>.5){
      gl_Position=vec4(0.,0.,2.,1.);gl_PointSize=1.;vLight=vec3(0.);
      return;
    }
    float t=lane.w>1.5?fract(seconds/lane.w+trip)-.5:0.;
    float beat=fract(seconds/blink.y+blink.z);
    float shown=blink.w>.99?1.:smoothstep(0.,.012,beat)*(1.-smoothstep(blink.w,blink.w+.03,beat));
    vLight=lamp.rgb*shown*(1.-smoothstep(.40,.5,abs(t)));
    gl_PointSize=scale*lamp.w;
    gl_Position=projectionMatrix*viewMatrix*vec4((position+lane.xyz*t)*bodyToWorld+vec3(0.,0.,48.),1.);
  }
`
const trafficFragment=`
  varying vec3 vLight;
  void main(){
    vec2 xy=gl_PointCoord*2.-1.;
    float r2=dot(xy,xy);
    gl_FragColor=vec4(vLight*(exp(-9.*r2)+.05*exp(-3.*r2)),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`
export function makeTraffic(scene,bodyToWorld){
  const position=[],lane=[],lamp=[],blink=[],trip=[]
  craft.forEach(([place,at,travel,period,size,kind],i)=>{
    for(const [offset,color,point,every,lit,phase] of fits[kind]){
      position.push(...at.map((v,k)=>v+offset[k]*size))
      lane.push(...travel,period)
      lamp.push(...color,point)
      blink.push(ids[place],every,phase+i*.37,lit)
      trip.push(i*.618%1)
    }
  })
  const geometry=new BufferGeometry()
  for(const [name,data,n] of [['position',position,3],['lane',lane,4],['lamp',lamp,4],['blink',blink,4],['trip',trip,1]])
    geometry.setAttribute(name,new Float32BufferAttribute(data,n))
  const uniforms={bodyToWorld:{value:bodyToWorld},seconds:{value:0},place:{value:0},scale:{value:1}}
  const lights=new Points(geometry,new ShaderMaterial({name:'Running lights',uniforms,transparent:true,
    blending:AdditiveBlending,depthWrite:false,vertexShader:trafficVertex,fragmentShader:trafficFragment}))
  lights.name='Running lights'
  lights.visible=lights.frustumCulled=false
  lights.raycast=()=>{}
  lights.layers.enable(exteriorLayer)
  scene.add(lights)
  return {
    update(place,seconds,show,scale=1){
      lights.visible=show&&!!ids[place]
      uniforms.place.value=ids[place]||0
      uniforms.seconds.value=seconds
      uniforms.scale.value=scale
    },
    dispose(){scene.remove(lights);geometry.dispose();lights.material.dispose()}
  }
}
