import {
  AdditiveBlending,BoxGeometry,BufferGeometry,CylinderGeometry,Float32BufferAttribute,IcosahedronGeometry,
  InstancedBufferAttribute,InstancedMesh,Matrix4,Mesh,Points,Quaternion,ShaderMaterial,Vector3,Vector4
} from 'three'
import {worlds} from './worlds.js'
import {calderaFog} from './horizon.js'
import {rockGroup} from './encounters.js'
import {makeBelt} from '../stage/belt.js'
import {regolithMap,regolith,driftFragment} from './regolith.js'
import {randomSequence} from '../stage/textures.js'
import {exteriorLayer} from '../stage/worlds.js'

// Objects at the two ends of the depth scale. In the belt, gravel and one
// surveyed boulder cross in front of a cluster that holds its bearing. Around
// the worlds, a few running lights show where other people are going.

// Seed the chipped edges in three dimensions. Sampling along surface directions
// makes the field continuous across the original icosahedron's UV seams.
function chip(k){
  k=Math.imul(k^(k>>>16),0x7feb352d)
  k=Math.imul(k^(k>>>15),0x846ca68b)
  return (k^(k>>>16))/2147483648
}
const blend=(a,b,t)=>a+t*(b-a)
function relief(x,y,z,rate,seed){
  x*=rate;y*=rate;z*=rate
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z)
  x-=i;y-=j;z-=k
  const row=seed+i+67*j+4489*k
  const slab=h=>blend(blend(chip(h),chip(h+1),x),blend(chip(h+67),chip(h+68),x),y)
  return blend(slab(row),slab(row+4489),z)
}

function rockShape(random){
  const axis=()=>new Vector3(random()-.5,random()-.5,random()-.5).normalize()
  const breaks=Array.from({length:10},()=>({n:axis(),d:.62+.36*random()}))
  const pits=Array.from({length:13},()=>({n:axis(),a:.10+.33*random()**2}))
  const seed=Math.floor(random()*2147483648)
  return ({x,y,z})=>{
    let r=1+.16*relief(x,y,z,2.3,seed)+.08*relief(y,z,x,4.9,seed+37)
    for(const {n,d} of breaks){
      const c=x*n.x+y*n.y+z*n.z
      if(c>.05)r=Math.min(r,d/c)
    }
    for(const {n,a} of pits){
      const c=x*n.x+y*n.y+z*n.z
      if(c<1-1.125*a*a)continue
      const g=Math.acos(Math.min(1,c))/a
      if(g<1.5)r+=a*(g<1?-.24*(1-g*g):0)+a*.085*Math.exp(-(((g-1.02)*5)**2))
    }
    return r+.039*relief(z,x,y,6.5,seed+73)+.019*relief(x,y,z,12.6,seed+98)
  }
}
function carve(geometry,shape){
  const {position,normal}=geometry.attributes
  const v=new Vector3(),corners=new Map(),smooth=[]
  for(let i=0;i<position.count;++i){
    v.fromBufferAttribute(position,i).normalize()
    const key=Math.round(v.x*4096)+16384*(Math.round(v.y*4096)+16384*Math.round(v.z*4096))
    let corner=corners.get(key)
    if(!corner){
      corner={p:v.clone().multiplyScalar(shape(v)),n:new Vector3()}
      corners.set(key,corner)
    }
    const {x,y,z}=corner.p
    position.setXYZ(i,x,y,z)
    smooth.push(corner.n)
  }
  geometry.computeVertexNormals()
  for(let i=0;i<normal.count;i++)smooth[i].add(v.fromBufferAttribute(normal,i))
  for(const {n} of corners.values())n.normalize()
  for(let i=0;i<normal.count;i++){
    v.fromBufferAttribute(normal,i)
    // Retain hard breaks but lose the fine triangular tessellation on slopes.
    const weight=Math.min(.96,Math.max(.26,3.6*(v.dot(smooth[i])-.68)))
    v.lerp(smooth[i],weight).normalize()
    normal.setXYZ(i,v.x,v.y,v.z)
  }
}
function rock(detail,random,site){
  const shape=rockShape(random),base=new IcosahedronGeometry(1,detail)
  carve(base,v=>{
    const r=shape(v)
    if(!site)return r
    // Flat bearing for the tripod and tool case. The survey datum is fixed.
    const c=v.dot(site.up),t=Math.min(1,Math.max(0,(c-.90)/.064))
    return t>0?blend(r,site.height/c,t*t*(3-2*t)):r
  })
  const points=Array.from(base.attributes.position.array),normals=Array.from(base.attributes.normal.array)
  base.dispose()
  return {points,normals}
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
  const up=new Vector3(-.34,.78,-.52).normalize(),datum=7.067912967499019
  const {points,normals}=rock(17,randomSequence(0x351a7),{up,height:datum/radius})
  for(let i=0;i<points.length;i++)points[i]*=radius
  const tints=stone(points.length/3)
  const foot=up.clone().multiplyScalar(datum)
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
  uniform vec3 travel;
  attribute vec4 motion,tint;
  uniform mat3 bodyToWorld;
  uniform float seconds;
  varying vec3 solid,facing,skyNormal,hue,surface;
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
    centre-=travel;
    float a=seconds*motion.z+motion.w*6.2831853,c=cos(a),s=sin(a);
    vec3 pole=normalize(vec3(.31,motion.w-.5,.62));
    mat3 axes=mat3(instanceMatrix);
    vec3 stretch=vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2]));
    vec3 body=axes*position,n=normalize(axes*(normal/stretch));
    solid=body;facing=n;
    body=body*c+cross(pole,body)*s+pole*dot(pole,body)*(1.-c);
    n=n*c+cross(pole,n)*s+pole*dot(pole,n)*(1.-c);
    skyNormal=n;surface=body;
    hue=tint.rgb;kind=tint.a;salt=motion.w;
    vec3 middle=centre*bodyToWorld+vec3(0.,0.,48.);
    range=distance(cameraPosition,middle);
    // Gravel shrinks away before it can fill the lens.
    if(motion.x<300.)size*=smoothstep(7.,26.,range);
    gl_Position=projectionMatrix*viewMatrix*vec4((centre+body*size)*bodyToWorld+vec3(0.,0.,48.),1.);
  }
`
const rockFragment=`
  ${regolith}
  uniform vec3 sunAxis;
  uniform float seconds;
  varying vec3 solid,facing,skyNormal,hue,surface;
  varying float kind,salt,range;
  void main(){
    vec3 smoothN=normalize(skyNormal),n=smoothN,albedo=hue;
    if(kind<.5){
      vec3 p=solid*.048+salt*vec3(1.4,3.2,5.1);
      float shade=chipped(p,facing,surface,smoothN,n);
      albedo=mix(vec3(.118,.124,.136),vec3(.270,.184,.130),smoothstep(.22,.80,salt))*shade;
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

// The drift generator still owns the instance layout and animation. Adapt only
// the new meshes returned to this Vigilant scene, before their first draw.
function register(track,mesh){
  if(!track)return
  const group=rockGroup(mesh)
  track.rocks.push(group)
  mesh.addEventListener('dispose',()=>{
    const i=track.rocks.indexOf(group)
    if(i>=0)track.rocks.splice(i,1)
  })
}
export function makeDrift(scene,grain,sunAxis,bodyToWorld,track){
  const strata=regolithMap(scene)
  let index=0
  const adapter={
    add(mesh){
      carve(mesh.geometry,rockShape(randomSequence(0x4ee137+index++)))
      register(track,mesh)
      const m=mesh.material
      if(!m.uniforms.travel){
        m.uniforms.travel={value:track?.offset||new Vector3()}
        m.uniforms.strata=strata.uniform
        m.fragmentShader=driftFragment
        const anchor='centre = pivot +'
        if(!m.vertexShader.includes(anchor))throw Error('Check belt coordinates after upstream merge')
        m.vertexShader='uniform vec3 travel;\n'+m.vertexShader.replace(anchor,'centre -= travel; '+anchor)
      }
      scene.add(mesh)
    },
    remove:mesh=>scene.remove(mesh)
  }
  const drift=makeBelt(adapter,grain,sunAxis,bodyToWorld)
  return {update:drift.update,dispose(){drift.dispose();strata.dispose()}}
}

export function makeBeltField(scene,grain,sunAxis,bodyToWorld,track){
  const strata=regolithMap(scene)
  const random=randomSequence(0x2f6e1b),seconds={value:0}
  const material=new ShaderMaterial({name:'Surveyed belt',vertexShader:rockVertex,fragmentShader:rockFragment,
    uniforms:{travel:{value:track?.offset||new Vector3()},strata:strata.uniform,sunAxis:{value:sunAxis},bodyToWorld:{value:bodyToWorld},seconds}})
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
    register(track,mesh)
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
      strata.dispose()
      for(const mesh of meshes){scene.remove(mesh);mesh.geometry.dispose();mesh.dispose()}
      material.dispose()
    }
  }
}

// Traffic. Each sky holds its own few craft and every one of them is a hull,
// built once in its own frame (nose +z, decks +y, port +x, metres) and laid on
// a route in the place's frame. Two draws cover the sky in use: the hulls and
// their lights. Both fly the same routes, so a lamp stays on its wingtip.
const HUE={
  white:[.60,.60,.56],bone:[.46,.44,.38],grey:[.20,.21,.23],dark:[.045,.05,.058],navy:[.045,.075,.17],
  oxide:[.40,.085,.045],amber:[.62,.36,.035],teal:[.04,.24,.26],green:[.09,.27,.12],orange:[.66,.21,.03],
  alloy:[.40,.41,.43],foil:[.56,.40,.13],glass:[.018,.026,.045],cell:[.016,.026,.085],
  warm:[1,.74,.42],cold:[.62,.82,1],drive:[.46,.70,1],torch:[1,.62,.30]
}
const FREIGHT=['oxide','teal','bone','amber','grey','navy','green','white']
const plus=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k]
const crossed=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const inner=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const unit=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l]}
// An eight-sided frame, counter-clockwise seen from ahead. The chamfers are a
// fraction of the smaller half-size, deck and keel separately.
const section=(z,w,h,y=0,top=.3,low=top)=>{
  const a=w/2,b=h/2,t=top*Math.min(a,b),u=low*Math.min(a,b)
  return [[a-u,y-b,z],[a,y-b+u,z],[a,y+b-t,z],[a-t,y+b,z],[t-a,y+b,z],[-a,y+b-t,z],[-a,y-b+u,z],[u-a,y-b,z]]
}

class Hull{
  constructor(random,lite,air){
    this.random=random;this.lite=lite;this.air=air;this.p=[];this.n=[];this.c=[];this.i=[];this.lamps=[]
    this.f=[1,0,0,0,1,0,0,0,1,0,0,0];this.flip=false;this.tone=[.5,.5,.5,0]
  }
  // Finish: 0 coating, 1 alloy, 2 glazing, 3 foil, 4 lit from within, 5 drive.
  paint(name,finish=0,k=1){
    const j=k*(.93+.14*this.random())
    this.tone=[...HUE[name].map(v=>v*j),finish]
    return this
  }
  put([x,y,z]){const f=this.f;return [f[0]*x+f[3]*y+f[6]*z+f[9],f[1]*x+f[4]*y+f[7]*z+f[10],f[2]*x+f[5]*y+f[8]*z+f[11]]}
  within(o,X,Y,Z,fn){
    const f=this.f,flip=this.flip,col=(a,w)=>[0,1,2].map(i=>f[i]*a[0]+f[3+i]*a[1]+f[6+i]*a[2]+w*f[9+i])
    this.f=[...col(X,0),...col(Y,0),...col(Z,0),...col(o,1)]
    if(inner(crossed(X,Y),Z)<0)this.flip=!flip
    fn();this.f=f;this.flip=flip
  }
  at(x,y,z,fn){this.within([x,y,z],[1,0,0],[0,1,0],[0,0,1],fn)}
  // Port, then the same again to starboard.
  sides(fn){fn(1);this.within([0,0,0],[-1,0,0],[0,1,0],[0,0,1],()=>fn(-1))}
  roll(deg,fn){const a=deg*Math.PI/180,c=Math.cos(a),s=Math.sin(a);this.within([0,0,0],[c,s,0],[-s,c,0],[0,0,1],fn)}
  // Local z turned to stand on the deck, or to look out abeam.
  upright(x,y,z,fn){this.within([x,y,z],[1,0,0],[0,0,-1],[0,1,0],fn)}
  abeam(x,y,z,fn){this.within([x,y,z],[0,0,-1],[0,1,0],[1,0,0],fn)}
  vert(q,n){const t=this.tone;this.p.push(q[0],q[1],q[2]);this.n.push(n[0],n[1],n[2]);this.c.push(t[0],t[1],t[2],t[3])}
  // A flat plate, counter-clockwise from outside.
  face(pts){
    const q=pts.map(p=>this.put(p)),n=[0,0,0],base=this.p.length/3
    if(this.flip)q.reverse()
    q.forEach((a,k)=>{const b=q[(k+1)%q.length];n[0]+=(a[1]-b[1])*(a[2]+b[2]);n[1]+=(a[2]-b[2])*(a[0]+b[0]);n[2]+=(a[0]-b[0])*(a[1]+b[1])})
    const m=unit(n)
    for(const a of q)this.vert(a,m)
    for(let k=1;k<q.length-1;k++)this.i.push(base,base+k,base+k+1)
  }
  // A curved panel: four corners with their own normals.
  curved(pts,nors){
    const f=this.f,q=pts.map(p=>this.put(p)),base=this.p.length/3
    const m=nors.map(([x,y,z])=>unit([f[0]*x+f[3]*y+f[6]*z,f[1]*x+f[4]*y+f[7]*z,f[2]*x+f[5]*y+f[8]*z]))
    if(this.flip){q.reverse();m.reverse()}
    q.forEach((a,k)=>this.vert(a,m[k]))
    this.i.push(base,base+1,base+2,base,base+2,base+3)
  }
  box(x,y,z,w,h,d){
    const a=w/2,b=h/2,c=d/2,P=(i,j,k)=>[x+i*a,y+j*b,z+k*c]
    this.face([P(-1,-1,1),P(1,-1,1),P(1,1,1),P(-1,1,1)]);this.face([P(1,-1,-1),P(-1,-1,-1),P(-1,1,-1),P(1,1,-1)])
    this.face([P(1,-1,1),P(1,-1,-1),P(1,1,-1),P(1,1,1)]);this.face([P(-1,-1,-1),P(-1,-1,1),P(-1,1,1),P(-1,1,-1)])
    this.face([P(-1,1,1),P(1,1,1),P(1,1,-1),P(-1,1,-1)]);this.face([P(-1,-1,-1),P(1,-1,-1),P(1,-1,1),P(-1,-1,1)])
  }
  // Frames from aft to the nose, plated between. cap: 1 aft, 2 ahead.
  loft(rings,cap=3){
    for(let k=0;k<rings.length-1;k++){
      const A=rings[k],B=rings[k+1]
      A.forEach((a,i)=>{const j=(i+1)%A.length;this.face([a,A[j],B[j],B[i]])})
    }
    if(cap&1)this.face([...rings[0]].reverse())
    if(cap&2)this.face(rings.at(-1))
  }
  // Round work along z at the local origin, from z0 aft to z1 ahead.
  tube(z0,z1,r0,r1=r0,seg=10,cap=3){
    if(this.lite)seg=Math.max(6,seg>>1)
    const ring=(r,z)=>Array.from({length:seg},(_,k)=>{const q=2*Math.PI*k/seg;return [r*Math.cos(q),r*Math.sin(q),z]})
    const A=ring(r0,z0),B=ring(r1,z1),N=ring(1,(r0-r1)/(z1-z0))
    for(let k=0;k<seg;k++){const j=(k+1)%seg;this.curved([A[k],A[j],B[j],B[k]],[N[k],N[j],N[j],N[k]])}
    if(cap&1)this.face([...A].reverse())
    if(cap&2)this.face(B)
  }
  // A tank or dome, poles fore and aft, stretched in height and length.
  ball(r,sy=1,sz=1,rows=5,seg=10){
    if(this.lite){rows=Math.max(3,rows-2);seg=Math.max(6,seg>>1)}
    const P=(i,k)=>{const v=Math.PI*(i/rows-.5),q=2*Math.PI*k/seg,c=Math.cos(v);return [c*Math.cos(q),c*Math.sin(q),Math.sin(v)]}
    const S=([x,y,z])=>[r*x,r*sy*y,r*sz*z],N=([x,y,z])=>[x,y/sy,z/sz]
    for(let i=0;i<rows;i++)for(let k=0;k<seg;k++){
      const a=P(i,k),b=P(i,k+1),c=P(i+1,k+1),d=P(i+1,k)
      this.curved([S(a),S(b),S(c),S(d)],[N(a),N(b),N(c),N(d)])
    }
  }
  // A flat convex outline pushed through v: wings, fins, panels.
  slab(pts,v){
    const n=[0,0,0]
    pts.forEach((a,k)=>{const b=pts[(k+1)%pts.length];n[0]+=(a[1]-b[1])*(a[2]+b[2]);n[1]+=(a[2]-b[2])*(a[0]+b[0]);n[2]+=(a[0]-b[0])*(a[1]+b[1])})
    if(inner(n,v)<0)pts=[...pts].reverse()
    const far=pts.map(p=>plus(p,v))
    this.face([...pts].reverse());this.face(far)
    pts.forEach((a,k)=>{const j=(k+1)%pts.length;this.face([a,pts[j],far[j],far[k]])})
  }
  // A boom or brace between two points.
  strut(a,b,r,seg=4){
    const z=unit(plus(b,a,-1)),x=unit(crossed(Math.abs(z[1])>.9?[1,0,0]:[0,1,0],z)),y=crossed(z,x),l=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])
    const ring=w=>Array.from({length:seg},(_,k)=>{const q=2*Math.PI*(k+.5)/seg;return [r*Math.cos(q),r*Math.sin(q),w]})
    this.within(a,x,y,z,()=>this.loft([ring(0),ring(l)],0))
  }
  // colour, size, seconds between flashes, lit fraction, phase
  lamp(p,rgb,size,every=1,lit=1,phase=0){this.lamps.push([this.put(p),rgb,size,every,lit,phase])}
}

// A drive bell looking aft from the local origin, its throat alight.
function bell(H,r,l,tone='drive'){
  H.paint('alloy',1,.6);H.tube(-l,0,r,.5*r,10,0)
  H.flip=!H.flip;H.paint(tone,5,.12);H.tube(-l,0,.96*r,.46*r,10,0);H.flip=!H.flip
  H.paint(tone,5);H.tube(-.5*l,-.46*l,.71*r,.71*r,10,1)
  H.lamp([0,0,-1.08*l],HUE[tone],1.6+1.1*r)
}
// What every craft shows: red to port, green to starboard, a white strobe
// above and a red beacon below.
function running(H,x,y,z,top,keel){
  H.sides(s=>H.lamp([x,y,z],s>0?[1,.07,.04]:[.05,.85,.32],2.4))
  H.lamp(top,[2.3,2.4,2.6],4.6,1.9,.035);H.lamp(keel,[2.1,.14,.08],3.9,1.9,.05,.46)
}
// Lockers, hatches and vents standing proud of a deck between two frames.
function fit(H,z0,z1,half,y,count){
  for(let k=H.lite?count>>1:count;k-->0;){
    const r=H.random,w=.5+1.5*r(),d=.5+1.8*r(),metal=r()<.3
    H.paint(metal?'alloy':r()<.4?'dark':'grey',metal?1:0,.9)
    H.box((r()*2-1)*(half-w/2),y+.1,z0+(z1-z0)*r(),w,.2+.3*r(),d)
  }
}

// Cargo lighter, 30 to 43 m. A keel box between two racks of standard boxes,
// the cab ahead of them and two drives behind. No two carry the same load.
function lighter(H,livery){
  const r=H.random,rows=3+(r()*3|0),L=6.3*rows,a=-L/2,f=L/2
  H.paint('grey');H.loft([section(a-1.2,2,3,0,.2),section(f+.4,2,3,0,.2)],0)
  for(let k=0;k<=rows;k++){H.paint('alloy',1,.55);H.box(0,0,a+6.3*k,7.7,6.2,.3)}
  for(let k=0;k<rows;k++)H.sides(()=>{for(const y of [-1.5,1.5]){
    if(r()<.13)continue
    const z=a+3.15+6.3*k
    H.paint(FREIGHT[r()*8|0],0,.8);H.box(2.42,y,z,2.6,2.8,5.8)
    H.paint('dark');for(const i of H.lite?[0]:[-1.7,0,1.7])H.box(3.74,y,z+i,.05,2.5,.22)
  }})
  H.paint(livery);H.loft([section(f+.4,6.6,4.8,0,.26),section(f+3.6,6.2,4.4,.1,.3),section(f+6.6,3.4,2.4,.6,.4,.22)])
  H.paint('glass',2);H.box(0,1.42,f+5.4,4.5,.8,2.2)
  H.sides(()=>{const lit=r()>.3;H.paint(lit?'warm':'glass',lit?4:2,.8);H.box(3.27,.9,f+2,.05,.5,1.9)})
  H.paint('white');H.box(0,2.5,f+1.6,1.6,.5,2.2)
  H.paint('alloy',1);H.strut([.4,2.7,f+1.2],[.4,5.2,f+.7],.05);H.strut([-.5,2.7,f+2],[-.5,4.1,f+2],.04)
  fit(H,f+.8,f+3.2,2.4,2.3,5)
  H.paint('grey',0,.8);H.loft([section(a-5.2,4.4,3.6,0,.3),section(a-1.2,5.6,4.6,0,.25)])
  H.sides(()=>{
    H.at(1.45,0,a-5.2,()=>bell(H,1.25,2.4))
    H.paint('white',0,.9);H.slab([[2.8,2.2,a-1.4],[2.8,2.2,a-4.8],[6.6,3.3,a-4.4],[6.6,3.3,a-2.2]],[0,.1,0])
    H.paint('alloy',1);H.box(2.95,-1.6,a-3.2,.5,.6,.9)
  })
  running(H,3.95,0,f+.4,[0,2.95,f+1.6],[0,-3.3,a])
  if(H.air)H.lamp([0,-1,f+6.8],[2.6,2.5,2.2],5.2)
}

// Crew shuttle, 23 m. A lifting body on a dark belly with two canted fins.
function shuttle(H,livery){
  const r=H.random
  H.paint('white');H.loft([section(-10,4.6,3.2,0,.35,.15),section(-4,5.4,3.6,0,.4,.15),section(5,4.8,3.3,0,.45,.15),section(9.5,3.2,2.2,-.3,.5,.2),section(12.6,.9,.7,-.75,.5)])
  H.paint('dark');H.loft([section(-9.7,4.2,.5,-1.72,.2),section(8.6,3,.45,-1.5,.2)])
  H.paint(livery);H.loft([section(-3,5.39,.9,.15,.1),section(4,4.93,.9,.15,.1)],0)
  H.paint('glass',2);H.box(0,.72,9.3,2.5,.62,2.1)
  H.sides(()=>{
    for(let i=0;i<5;i++){
      const z=-2.4+1.5*i,dark=r()<.25
      H.paint(dark?'glass':'warm',dark?2:4,.5+.5*r());H.box(2.7-.0333*(z+4),.95,z,.07,.42,.8)
    }
    H.paint('white',0,.92);H.slab([[2.4,-1.15,-9.3],[2.4,-1.15,2.6],[8.6,-1.15,-7.4],[8.6,-1.15,-9.5]],[0,.26,0])
    H.paint(livery);H.slab([[1.9,1.4,-9.7],[1.9,1.4,-5.2],[3.2,4.6,-8.2],[3.2,4.6,-9.95]],[.16,0,0])
    H.paint('alloy',1);H.at(2.25,1.15,-8.3,()=>H.tube(-1.8,1.5,.72,.5,8))
    H.paint('dark');H.box(8.62,-1.02,-8.4,.1,.1,2)
  })
  H.paint('alloy',1);H.upright(0,1.78,1.5,()=>H.tube(0,.3,.95,.95,10,2))
  fit(H,-8,-1,1.8,1.75,4)
  for(const [x,y,s] of [[-1.3,.1,.8],[1.3,.1,.8],[0,1,.62]])H.at(x,y,-10,()=>bell(H,s,1.5,'torch'))
  running(H,8.75,-1,-8.3,[0,1.95,-3],[0,-2.05,1])
  if(H.air){H.lamp([0,-1.6,10],[2.6,2.5,2.2],5.4);H.sides(()=>H.lamp([4,-1.3,-2],[2.2,2.1,1.8],3.8))}
}
// Patrol cutter, 55 m. Slender, with a raised bridge and her drives on pylons.
function cutter(H,livery){
  const r=H.random
  H.paint('grey',0,1.2);H.loft([section(-22,5.2,4.4,0,.3),section(-12,7.2,5.2,0,.3),section(6,6.4,4.6,0,.32),section(19,3.4,2.6,-.2,.36),section(27,.7,.6,-.5,.4)])
  H.paint(livery);H.loft([section(-3,6.86,1.2,.3,.1),section(1,6.68,1.2,.3,.1)],0)
  H.paint('white');H.loft([section(-3.9,6.9,1.2,.3,.1),section(-3.3,6.87,1.2,.3,.1)],0)
  H.loft([section(-10,4.2,2.2,3.5,.3),section(-3,4,2,3.4,.35),section(.5,2.6,1,2.9,.4)])
  H.paint('glass',2);H.loft([section(-3,4.06,.5,3.6,.2),section(.3,2.76,.45,3.1,.2)],0);H.box(0,3,.45,2.2,.5,.2)
  H.sides(()=>{
    for(let i=0;i<4;i++){const z=-9+1.6*i,lit=r()>.3;H.paint(lit?'warm':'glass',lit?4:2,.7);H.box(2.1-.0143*(z+10),3.75,z,.06,.45,.9)}
    H.paint('grey');H.slab([[3.4,.3,-19],[3.4,.3,-13],[7.2,1.6,-15],[7.2,1.6,-19.5]],[0,.35,0])
    H.at(7.6,1.8,-14,()=>{
      H.paint('white');H.tube(-9,2,1.5,1.25,10,1);H.paint(livery);H.tube(2,4.6,1.25,.4,10,2)
      H.at(0,0,-9,()=>bell(H,1.45,2.6))
    })
    H.paint('white',0,.8);H.slab([[1.6,2.5,-21],[1.6,2.5,-13.5],[2.6,6.2,-16],[2.6,6.2,-21]],[.12,0,0])
  })
  H.paint('alloy',1);H.strut([0,4.5,-7],[0,8.5,-7.6],.12);H.box(0,8.6,-7.6,3.4,.25,.5);H.strut([0,-.5,26.5],[0,-.5,33],.1)
  H.paint('white');H.upright(0,4.4,-4.8,()=>H.ball(.85,1,.8,4,8))
  H.paint('grey');H.slab([[-.1,-2.4,-20],[-.1,-2.4,-10],[-.1,-4.1,-13],[-.1,-4.1,-19]],[.2,0,0])
  fit(H,-20,-11,2.2,2.5,7);fit(H,2,7,1.6,2.2,4)
  H.lamp([0,4.95,-6],[.25,.45,2.6],4.2,1.1,.12);H.lamp([0,-2.95,-6],[.25,.45,2.6],4.2,1.1,.12,.5)
  H.lamp([0,-.5,33.2],[.85,.80,.70],3.1)
  running(H,9.25,1.8,-14,[0,8.95,-7.6],[0,-4.25,-14])
}

// Tanker, 60 to 70 m. Pressure spheres strung on a spine, radiators in an X
// round the drive and a small cab kept well ahead of the cargo.
function tanker(H,livery){
  const r=H.random,n=3+(r()*2|0),a=-5*n,f=5*n+4
  H.paint('alloy',1,.7);H.tube(a-6,f,.9,.9,8,0)
  for(let k=0;k<n;k++)H.at(0,0,a+5+10*k,()=>{
    const gold=r()<.3
    H.paint(gold?'foil':k&1?'bone':'white',gold?3:0);H.ball(4.5,1,1.04,6,12)
    H.paint('alloy',1,.8);H.tube(-.35,.35,4.58,4.58,12,0)
    H.paint(livery);H.tube(1.3,1.9,4.35,4.14,12,0)
    H.paint('alloy',1,.6);for(const q of [45,135,225,315])H.roll(q,()=>H.strut([3.7,0,-2.6],[.8,0,-5],.12))
  })
  H.paint(livery);H.loft([section(f,4.2,3.6,0,.3),section(f+4,4,3.4,0,.35),section(f+7,2.2,1.8,.3,.45)])
  H.paint('glass',2);H.box(0,.95,f+5.9,3,.6,1.9)
  H.sides(()=>{H.paint('warm',4,.7);H.box(2.06,.5,f+2,.06,.45,2.2)})
  H.paint('alloy',1);H.strut([1.2,-1.2,f+6],[1.2,-1.6,f+13],.14);H.at(1.2,-1.6,f+13,()=>H.tube(0,.8,.32,.18,8))
  H.paint('grey',0,.85);H.loft([section(a-10,4.6,4.6,0,.32),section(a-5,5.6,5.6,0,.3),section(a-.6,3,3,0,.3)])
  H.at(0,0,a-10,()=>bell(H,2.1,3.6,'torch'))
  for(const q of [45,135,225,315])H.roll(q,()=>{
    H.paint('white',0,.85);H.slab([[2.6,-.06,a-9.5],[2.6,-.06,a-2],[11,-.06,a-3.5],[11,-.06,a-8.5]],[0,.12,0])
    H.paint('alloy',1,.7);H.strut([2.6,0,a-5.7],[11,0,a-6],.1)
  })
  running(H,2.15,.2,f+1,[0,4.75,a+5],[0,-4.75,a+5])
  H.lamp([0,.4,f+7.3],[.85,.80,.70],3.1)
}

// Ore hauler, 75 m. Bins hung either side of an open spine, a high cab
// forward and three drives aft. How full each bin rides is her own business.
function hauler(H,livery){
  const r=H.random
  H.paint('alloy',1,.5);for(const [x,y] of [[-2.2,2.4],[2.2,2.4],[0,-2.6]])H.strut([x,y,-31],[x,y,24],.3)
  H.paint('alloy',1,.45)
  for(let z=-28;z<=24;z+=6.4){H.strut([-2.2,2.4,z],[2.2,2.4,z],.15,3);H.strut([-2.2,2.4,z],[0,-2.6,z],.15,3);H.strut([2.2,2.4,z],[0,-2.6,z],.15,3)}
  for(let k=0;k<8;k++)H.sides(()=>H.at(5,-.3,-24.8+6.4*k,()=>{
    const full=r()
    H.paint(k%3?'grey':livery,0,.85);H.box(0,0,0,4.6,4.4,5.5);H.paint('dark',0,1.5);H.box(0,1.9,0,4.75,.5,5.65)
    if(full>.25){H.paint(r()<.5?'oxide':'bone',0,.3);H.loft([section(-2.5,4,.3,2.2,.1),section(0,3.2,.3+2.4*full,2.2+1.2*full,.5,.1),section(2.5,4,.3,2.2,.1)])}
    H.paint('alloy',1,.6);H.strut([-2.3,1.2,0],[-2.9,2.5,0],.12,3)
  }))
  H.paint('grey');H.box(0,3.2,24.5,2.6,2.4,4)
  H.paint(livery);H.loft([section(22,5,4,5.4,.3),section(27,4.6,3.6,5.3,.35),section(30.5,2.6,2,4.9,.45)])
  H.paint('glass',2);H.box(0,6.1,29.3,3.4,.6,2)
  H.sides(()=>{H.paint('warm',4,.7);H.box(2.42,5.6,24.5,.06,.5,3)})
  H.paint('alloy',1);H.strut([1.2,7.3,25],[1.2,11,24],.07);H.upright(-1,7.3,24,()=>H.tube(0,.5,.8,.8,8,2))
  H.paint('grey',0,.8);H.loft([section(-40,7.5,6,0,.3),section(-31,9,7,0,.28)])
  for(const [x,y] of [[-2.6,-1],[2.6,-1],[0,1.7]])H.at(x,y,-40,()=>bell(H,1.7,3.2,'torch'))
  H.sides(()=>{H.paint('white',0,.8);H.slab([[4.6,-.07,-39],[4.6,-.07,-31.5],[14,-.07,-33.5],[14,-.07,-38]],[0,.14,0])})
  H.lamp([0,6.4,30.8],[.85,.80,.70],3.4)
  for(const z of [-18.4,.8,13.6])H.sides(()=>H.lamp([7.5,2.2,z],[1,.55,.15],2.2))
  running(H,7.5,-.3,20,[0,11.2,24],[0,-3.2,-30])
}

// Courier, 19 m. Mostly drive, with four swept fins and room for two.
function courier(H,livery){
  H.paint(livery);H.loft([section(-6.5,2.6,2.4,0,.45),section(-1,2.9,2.5,0,.45),section(5,1.9,1.6,0,.5),section(10,.4,.4,-.1,.5)])
  H.paint('white');H.loft([section(-5,2.74,.5,0,.2),section(-2,2.91,.5,0,.2)],0)
  H.paint('glass',2);H.box(0,.85,3.4,1.45,.5,2.8)
  for(const q of [45,135,225,315])H.roll(q,()=>{
    H.paint('white');H.slab([[1.1,-.07,-6.8],[1.1,-.07,-1.5],[3.9,-.07,-6],[3.9,-.07,-7.6]],[0,.14,0])
    H.paint('alloy',1);H.at(3.9,0,-6.6,()=>H.tube(-1,1.2,.22,.12,6))
  })
  H.at(0,0,-6.5,()=>bell(H,1.15,2))
  H.paint('alloy',1);H.strut([0,-.1,9.8],[0,-.1,12.4],.05,3)
  running(H,2.8,2.8,-6.6,[0,1.55,-2],[0,-1.55,-2])
  if(H.air)H.lamp([0,-.6,10.2],[2.6,2.5,2.2],4.8)
}

// Local z along d from o.
function aim(H,o,d,fn){const z=unit(d),x=unit(crossed(Math.abs(z[1])>.9?[1,0,0]:[0,1,0],z));H.within(o,x,crossed(z,x),z,fn)}
// A reflector looking along local z, plated on both faces.
function dish(H,r,depth){
  const seg=H.lite?8:12,ring=(q,z)=>Array.from({length:seg},(_,k)=>{const a=2*Math.PI*k/seg;return [q*Math.cos(a),q*Math.sin(a),z]})
  const A=ring(.12*r,0),B=ring(r,depth)
  H.paint('white',0,.95);for(let k=0;k<seg;k++){const j=(k+1)%seg;H.face([A[k],B[k],B[j],A[j]])}
  H.paint('grey');for(let k=0;k<seg;k++){const j=(k+1)%seg;H.face([A[k],A[j],B[j],B[k]])}
  H.face([...A].reverse())
  H.paint('alloy',1);H.strut([0,0,0],[0,0,1.6*depth],.03*r,3)
}
// Survey tender, 30 m over the wings. A foil-wrapped bus, cells either side
// and a dish on a boom.
function tender(H,livery){
  const r=H.random
  H.paint('foil',3);H.tube(-7,4,2.3,2.3,12,0);H.paint('white');H.tube(4,8,2.3,1.5,12,2);H.paint(livery);H.tube(-9,-7,1.9,2.3,12,1)
  H.paint('alloy',1);H.tube(-1.2,-.8,2.42,2.42,12,0);H.tube(2.6,3,2.42,2.42,12,0)
  H.paint('glass',2);H.box(0,1.5,6.6,1.6,.5,1.6)
  H.sides(()=>{
    H.paint('alloy',1,.7);H.strut([2.2,0,-2],[14.8,0,-2],.12)
    for(let k=0;k<3;k++){H.paint('cell',2,.8+.5*r());H.slab([[3.4+3.8*k,-.04,-5],[3.4+3.8*k,-.04,1],[6.9+3.8*k,-.04,1],[6.9+3.8*k,-.04,-5]],[0,.08,0])}
    H.paint('alloy',1);H.box(2.5,0,-7.6,.5,.5,.7)
  })
  H.paint('alloy',1);H.strut([0,2.2,-4],[0,6.4,-5.5],.1);H.strut([.9,-2.1,5],[.9,-3.4,12.5],.07,3);H.box(.9,-3.5,12.6,.6,.5,.9)
  aim(H,[0,6.7,-5.5],[.3,.55,.78],()=>dish(H,2.7,.8))
  H.at(0,0,-9,()=>bell(H,.95,1.7))
  running(H,14.9,0,-2,[0,2.5,1],[0,-2.5,1])
}

// Relay platform, 130 m over the arrays. Two drums on a common axis, a truss
// through them with twelve blankets of cells, and freight waiting at her arm.
function relay(H,livery){
  const r=H.random
  H.paint('white');H.tube(-16,16,6,6,14,0);H.paint('bone');H.tube(16,24,6,3.2,14,2);H.tube(-24,-16,3.2,6,14,1)
  H.paint(livery);H.tube(-3,3,6.08,6.08,14,0)
  H.paint('alloy',1);for(const z of [-12,12])H.tube(z-.4,z+.4,6.3,6.3,14,0)
  if(!H.lite)for(const z of [-9,-6.5,6.5,9])for(let k=0;k<14;k++)if(r()>.35)H.roll(12.86+k*360/14,()=>{H.paint('warm',4,.4+.6*r());H.box(5.86,0,z,.1,.9,1)})
  for(const s of [-1,1]){
    H.paint('alloy',1,.6)
    for(const [x,z] of [[-1.4,-1.4],[1.4,-1.4],[1.4,1.4],[-1.4,1.4]])H.strut([x,5.6*s,z],[x,64*s,z],.16)
    for(let y=8;y<64;y+=7){
      const a=y*s,b=(y+7)*s
      H.strut([-1.4,a,-1.4],[1.4,b,-1.4],.09,3);H.strut([1.4,a,1.4],[-1.4,b,1.4],.09,3);H.strut([-1.4,a,1.4],[-1.4,b,-1.4],.09,3);H.strut([1.4,a,-1.4],[1.4,b,1.4],.09,3)
    }
    for(const y of [22,38,54])H.sides(()=>{
      H.paint('alloy',1,.7);H.strut([1.4,y*s,0],[30,y*s,0],.14)
      H.paint('cell',2,.8+.5*r());H.slab([[3,y*s-6,-.05],[30,y*s-6,-.05],[30,y*s+6,-.05],[3,y*s+6,-.05]],[0,0,.1])
      H.paint('alloy',1,.8);for(const x of [3,12,21,30])H.box(x,y*s,0,.18,12.2,.22)
    })
  }
  H.sides(()=>{H.paint('white',0,.85);H.slab([[6.2,-.06,-14],[6.2,-.06,-4],[22,-.06,-5.5],[22,-.06,-12.5]],[0,.12,0])})
  aim(H,[0,0,24.5],[.2,.3,.93],()=>dish(H,4.2,1.3));aim(H,[5.5,3.5,10],[.85,.45,.28],()=>dish(H,2.4,.8))
  H.paint('alloy',1);H.strut([0,-5.6,-8],[0,-15,-8],.45)
  for(const [x,z,hue] of [[-1.4,-8,FREIGHT[r()*8|0]],[1.4,-8,FREIGHT[r()*8|0]],[0,-14.2,'white']]){H.paint(hue,0,.85);H.box(x,-16.5,z,2.6,2.8,5.8)}
  H.lamp([0,0,24.6],[.95,.86,.70],3.2);H.lamp([0,0,-24.2],[.80,.74,.62],2.5);H.lamp([6.4,0,0],[.80,.74,.62],2.5)
  H.lamp([0,64.6,0],[2,.12,.07],4,3.2,.10);H.lamp([0,-64.6,0],[.12,2.2,.75],4.8,3.2,.16,.5)
  H.sides(()=>{H.lamp([30.4,54,0],[2,.12,.07],3,3.2,.10,.25);H.lamp([30.4,-54,0],[2,.12,.07],3,3.2,.10,.75)})
}

// Lane buoy, 9 m over the mast. Cells round the waist, a radar reflector and
// a lantern whose colour tells which side of the lane it keeps.
function buoy(H,livery){
  H.upright(0,0,0,()=>{
    H.paint(livery);H.tube(-1,1,1.35,1.35,8,0);H.paint('white');H.tube(1,1.7,1.35,.6,8,2);H.tube(-1.7,-1,.6,1.35,8,1)
    H.paint('dark');H.tube(-.25,.25,1.38,1.38,8,0)
    H.paint('alloy',1);H.tube(1.7,4.8,.09,.07,6,0);H.tube(-3.4,-1.7,.12,.12,6,1);H.tube(3,3.05,.95,.95,8)
    H.paint('white',0,1.1);H.tube(4.8,5.3,.28,.28,8)
    for(const q of [0,90,180,270])H.roll(q,()=>{
      H.paint('cell',2);H.slab([[1.45,-.8,-.9],[3.5,-.8,-.9],[3.5,.8,-.9],[1.45,.8,-.9]],[0,0,.06])
      H.paint('alloy',1,.9);H.slab([[.1,-.02,2.3],[1,-.02,2.3],[1,-.02,3.7],[.1,-.02,3.7]],[0,.04,0])
    })
  })
  const tone=livery==='oxide'?[2.4,.16,.09]:livery==='green'?[.12,2.3,.7]:[2.6,2.5,2.2]
  H.lamp([0,5.5,0],[.62,.56,.46],2.4);H.lamp([0,5.5,0],tone,5,4,.035);H.lamp([0,5.5,0],tone,5,4,.035,.88)
}

// Harvest aerostat, 96 m. Lift cells over a keel gondola, scoops open ahead
// and two ducted fans to hold her head to the wind.
function aerostat(H,livery){
  const r=H.random
  H.paint('bone');H.ball(15,.62,3.2,8,14)
  H.paint('grey');H.loft([section(-16,5,3.4,-10.4,.3),section(10,5.4,3.6,-10.6,.3),section(17,3,2.2,-10.2,.4)])
  H.paint('glass',2);H.box(0,-10.1,15.2,3.6,.7,2.6)
  H.sides(()=>{
    for(let i=0;i<8;i++){const z=-13+3*i,lit=r()>.3;H.paint(lit?'warm':'glass',lit?4:2,.7);H.box(2.51+.0077*(z+16),-10.2,z,.06,.5,1.6)}
    H.at(6.4,-8.4,6,()=>{H.paint('alloy',1,.8);H.tube(-9,3,1.7,2.4,10,1);H.flip=!H.flip;H.paint('dark');H.tube(-9,3,1.62,2.32,10,0);H.flip=!H.flip})
    H.paint('alloy',1);H.strut([2.6,-10.4,-10],[10.4,-10.4,-10],.28)
    H.at(11.6,-10.4,-10,()=>{H.paint('grey');H.tube(-1.5,1.5,2.2,2.2,10,0);H.paint('dark');H.tube(-.25,.25,2.12,.3,10)})
    H.paint(livery);H.slab([[2,-.25,-47],[2,-.25,-36],[15,-.25,-44],[15,-.25,-48.5]],[0,.5,0])
    H.paint('alloy',1,.7);for(const z of [-14,-4,6])H.strut([2.2,-8.9,z],[5.5,-7.2,z],.14,3)
    for(const z of [-12,-2,8])H.lamp([2.8,-11.4,z],[1,.55,.15],2.2)
  })
  H.paint(livery);H.slab([[-.25,2,-47],[-.25,2,-36],[-.25,14,-44],[-.25,14,-48.5]],[.5,0,0]);H.slab([[-.25,-2,-47],[-.25,-2,-37],[-.25,-11,-44],[-.25,-11,-48]],[.5,0,0])
  H.lamp([0,-.3,-48.6],[.85,.80,.70],3.1)
  running(H,15.3,0,0,[0,9.6,0],[0,-12.6,-3])
}

// Routes, in the place's frame. The ship rides at its centre.
const SHIP=[0,0,48]
// A lane runs straight past the ship. Its heading is squared off against the
// bearing it passes on, so `range` is the nearest it ever comes. `half` is the
// run either side in metres, long enough that a hull is lost to the eye
// before the lane closes and sends it round again.
function lane(bearing,range,heading,speed,half,up){
  const b=unit(bearing),nose=unit(plus(heading,b,-inner(heading,b))),at=plus(SHIP,b,range)
  return {at,nose,up,side:crossed(nose,b),turn:nose.map(v=>v*2*half),period:2*half/speed,pivot:at}
}
// A holding circuit about a fixed point, banked toward it.
function hold(centre,axis,radius,period,bank=.28){
  const k=unit(axis),out=unit(crossed(k,Math.abs(k[2])>.9?[1,0,0]:[0,0,1]))
  return {at:plus(centre,out,radius),nose:crossed(k,out),up:plus(k.map(v=>v*Math.cos(bank)),out,-Math.sin(bank)),turn:k,period:-period,pivot:centre}
}
// Something that keeps its place and may turn slowly about its own mast.
function moor(at,nose=[0,0,1],up=[0,1,0],spin=0){
  const z=unit(nose),y=crossed(z,unit(crossed(up,z)))
  return {at,nose:z,up:y,turn:spin?y:[0,0,0],period:spin?-spin:0,pivot:at}
}
const post=at=>moor(at,[0,0,1],[0,1,0],46)
// A buoy beside a lane: metres along it from the nearest point, then abeam.
const beside=(way,along,abeam)=>post(plus(plus(way.at,way.nose,along),way.side,abeam))

// Who is in each sky: builder, livery, route and how far round the route the
// clock finds it. Lanes keep 500 m or more from the ship close in and hold to
// the old bearings far out. Circuits and moorings keep 260 m or more.
const SKIES=(()=>{
  const e1=lane([.382,-.149,-.912],1676,[520,60,260],38,5200),e2=lane([.757,-.359,.546],1560,[-420,70,620],32,5000)
  const e3=lane([.10,-.10,-.99],640,[-.93,.05,-.36],46,5600),e4=lane([.50,-.42,.76],560,[.55,.2,-.81],40,5200)
  const d1=lane([-.362,-.136,-.922],1548,[690,-30,210],36,5000),d2=lane([.592,-.274,.758],1572,[.8,.2,-.55],30,4800)
  const d3=lane([.80,-.12,.58],620,[-.45,.1,.89],34,5200),d4=lane([-.12,-.10,-.99],700,[.95,.1,-.2],44,5600),d5=lane([.724,-.556,.409],500,[-.76,0,.65],30,5000)
  const b1=lane([.62,.40,-.67],520,[.72,-.05,.68],42,2600),b2=lane([.45,.50,.74],640,[.80,.06,-.57],55,2600)
  const a1=lane([-.35,.28,-.90],820,[.75,0,-.66],70,4200),a2=lane([.30,-.20,-.93],560,[-.9,.02,-.3],60,4200),a3=lane([.55,.12,.83],900,[-.8,0,.55],6,3000)
  const j1=lane([.367,.087,-.926],900,[.9,0,.4],5,2600),j2=lane([.45,-.12,.88],1100,[.6,0,-.8],5,2600),j3=lane([.25,.02,-.97],620,[.9,.1,.2],35,3000)
  const r1=lane([.45,-.35,.82],720,[.8,.1,-.5],28,5200),r2=lane([-.2,-.1,-.97],900,[.97,0,-.2],40,5600)
  const k1=lane([.55,.12,-.83],560,[-.5,-.05,-.86],26,5000),m1=lane([.75,-.25,.61],640,[-.5,.1,.85],36,5400)
  return {
    earth:[
      [relay,'amber',moor([330,-118,-1760],[-.72,.42,.55],[-.25,.9,.1])],
      [tanker,'oxide',e1,.03],[lighter,'teal',e1,.52],[lighter,'amber',e2,.47],[cutter,'navy',e2,.93],
      [shuttle,'oxide',e3,.46],[courier,'amber',e3,.83],[lighter,'white',e3,.14],[lighter,'bone',e4,.49],[tanker,'teal',e4,.02],
      [tender,'white',hold([368,-60,255],[.2,.9,.38],70,230),.1],[cutter,'oxide',hold([-146,52,-446],[.1,1,.1],110,280),.6],
      [buoy,'oxide',beside(e3,-1900,45)],[buoy,'green',beside(e3,-700,-45)],[buoy,'oxide',beside(e3,500,45)],[buoy,'green',beside(e3,1700,-45)],
      [buoy,'white',beside(e4,-900,50)],[buoy,'white',beside(e4,800,50)]
    ],
    dock:[
      [lighter,'oxide',d1,.05],[tanker,'white',d1,.55],[cutter,'navy',d2,.2],[lighter,'green',d2,.7],
      [shuttle,'teal',d3,.48],[lighter,'amber',d3,.9],[courier,'oxide',d3,.22],[lighter,'bone',d4,.44],[shuttle,'white',d4,.86],
      [tanker,'amber',d5,.5],[lighter,'navy',d5,.12],
      // Two wait their turn in the roads while a cutter walks the boundary.
      [tanker,'white',moor([373,-42,233],[-.8,.05,-.6])],[lighter,'teal',moor([335,35,47],[-.9,0,.43])],
      [cutter,'oxide',hold([-20,120,110],[.15,1,.1],400,440),.3],
      [buoy,'oxide',beside(d3,-2200,50)],[buoy,'green',beside(d3,-900,-50)],[buoy,'oxide',beside(d3,400,50)],[buoy,'green',beside(d3,1700,-50)],
      [buoy,'white',beside(d5,-700,55)],[buoy,'white',beside(d5,900,55)]
    ],
    berth:[
      [shuttle,'oxide',b1,.45],[lighter,'amber',b1,.95],[courier,'teal',b2,.3],[shuttle,'navy',b2,.8],
      [shuttle,'white',hold([60,175,20],[0,1,0],380,150,.3),.2]
    ],
    atmosphere:[[shuttle,'teal',a1,.47],[shuttle,'amber',a1,.97],[courier,'white',a2,.2],[lighter,'oxide',a2,.7],[aerostat,'oxide',a3,.5]],
    jovian:[[aerostat,'amber',j1,.5],[aerostat,'oxide',j2,.42],[lighter,'amber',j3,.4]],
    rings:[
      [buoy,'white',post([-395,-120,-1610])],[buoy,'oxide',post([-215,-150,-1180])],[buoy,'green',post([-590,-95,-2050])],
      [tender,'amber',hold([381,24,286],[.1,1,.2],70,240),.4],[hauler,'teal',r1,.5],[lighter,'white',r1,.08],[tanker,'bone',r2,.45]
    ],
    belt:[
      [hauler,'amber',k1,.5],[hauler,'oxide',k1,.93],[cutter,'navy',k1,.22],[tender,'white',hold([-194,108,418],[.2,1,0],60,260),.7],
      [buoy,'white',post([-150,-60,-1150])],[buoy,'white',post([690,-330,760])]
    ],
    moon:[[lighter,'bone',m1,.47],[tanker,'white',m1,.95],[tender,'oxide',hold([112,-84,-494],[0,1,.15],80,250),.25]]
  }
})()

// Routes are authored in model metres. Both the collisions and the two draws
// need inertial offsets about the same hull centre before the helm rotates.
function routeFrame(way){
  const z=unit(way.nose),o=plus(way.at,SHIP,-1),pivot=plus(way.pivot,SHIP,-1)
  let x=crossed(way.up||[0,1,0],z)
  if(Math.hypot(x[0],x[1],x[2])<.05)x=crossed([1,0,0],z)
  x=unit(x)
  const y=crossed(z,x),turned=(a,b,c)=>[x[0]*a+y[0]*b+z[0]*c,x[1]*a+y[1]*b+z[1]*c,x[2]*a+y[2]*b+z[2]*c]
  return {o,pivot,turned}
}
const hullSeed=(place,k)=>0x7ac1+977*k+131*place.length

// Overlapping spheres follow the spine, wings and arrays, in the same local
// coordinates as each builder. Lighter and tanker lengths use the builder's
// first random draw. LoD, camera, lamps and paint cannot change the contacts.
function contactPoints(build,seed){
  const points=[],add=(x,y,z,r)=>points.push([x,y,z,r])
  function spine(a,b,r){
    const count=Math.ceil((b-a)/(1.65*r))
    for(let i=0;i<=count;i++)add(0,0,a+(b-a)*i/count,r)
  }
  const pair=(x,y,z,r)=>{add(x,y,z,r);add(-x,y,z,r)}
  if(build===lighter){
    const f=3.15*(3+Math.floor(randomSequence(seed)()*3))
    spine(-f-4,f+3,4)
    pair(5,2.8,-f-3,1.6)
  }else if(build===tanker){
    const f=5*(3+Math.floor(randomSequence(seed)()*2))
    spine(-f+4,f-4,4.6)
    spine(-f-11,-f-3,3)
    spine(f,f+9,2.2)
    for(const y of [-6,6])pair(6,y,-f-6,2.6)
  }else if(build===shuttle){
    spine(-9,10,2.6);pair(6.2,-1,-7,2.2)
  }else if(build===courier){
    spine(-6,9,1.5);pair(2.5,0,-6,2)
  }else if(build===cutter){
    spine(-21,24,3.3)
    for(const z of [-23,-18,-12])pair(7.6,1.8,z,2)
    add(0,5,-7,2.5)
  }else if(build===hauler){
    for(let k=0;k<8;k++)pair(4,0,-24.8+6.4*k,3.7)
    spine(-39,-29,4.4);pair(10,0,-36,3.4);add(0,5,26,4)
  }else if(build===tender){
    spine(-8,6,2.4);pair(6,0,-2,2.7);pair(12,0,-2,2.7);add(0,7,-5,2.7)
  }else if(build===aerostat){
    spine(-34,34,10);add(0,0,43,5);add(0,0,-43,5)
    for(const z of [-20,0,20])pair(8,0,z,6)
    pair(11,-10,-10,2.5);pair(11,0,-44,3)
  }else if(build===relay){
    spine(-18,19,6.3)
    for(const sign of [-1,1]){
      for(let y=10;y<=64;y+=6)add(0,sign*y,0,2.2)
      for(const y of [22,38,54])for(const x of [7,16,25])pair(x,y*sign,0,5)
    }
    pair(17,0,-9,5)
  }else if(build===buoy){
    add(0,0,0,2.5);add(0,4,0,1)
  }
  return points
}
function trafficLanes(){
  const lanes=[]
  for(const [place,craft] of Object.entries(SKIES))craft.forEach(([build,,way,phase=0],k)=>{
    const {o,pivot,turned}=routeFrame(way)
    const kind=build===relay?'station':build===buoy?'buoy':'traffic'
    const parts=contactPoints(build,hullSeed(place,k)).map(([x,y,z,r])=>[...turned(x,y,z),r])
    const radius=Math.max(...parts.map(([x,y,z,r])=>Math.hypot(x,y,z)+r))
    lanes.push([place,o,way.turn,way.period,radius,kind,phase,pivot,parts])
  })
  return lanes
}

// Lay every hull of a sky on its route and gather the two draws.
function muster(place,lite){
  const position=[],normal=[],tint=[],body=[],route=[],pivot=[],index=[],spot=[],lamp=[],blink=[],lampRoute=[],lampPivot=[]
  SKIES[place].forEach(([build,livery,way,phase=0],k)=>{
    const H=new Hull(randomSequence(hullSeed(place,k)),lite,place==='berth'||place==='atmosphere')
    build(H,livery)
    const {o,turned,pivot:centre}=routeFrame(way)
    const r4=[...way.turn,way.period],v4=[...centre,phase],base=position.length/3,seed=k*.618%1
    for(let i=0;i<H.p.length;i+=3){
      const a=H.p[i],b=H.p[i+1],c=H.p[i+2],q=turned(a,b,c),n=turned(H.n[i],H.n[i+1],H.n[i+2])
      position.push(o[0]+q[0],o[1]+q[1],o[2]+q[2]);normal.push(n[0],n[1],n[2])
      body.push(a,b,c,seed);route.push(r4[0],r4[1],r4[2],r4[3]);pivot.push(v4[0],v4[1],v4[2],v4[3])
    }
    for(const v of H.c)tint.push(v)
    for(const i of H.i)index.push(base+i)
    for(const [p,rgb,size,every,lit,beat] of H.lamps){
      const q=turned(p[0],p[1],p[2])
      spot.push(o[0]+q[0],o[1]+q[1],o[2]+q[2]);lamp.push(rgb[0],rgb[1],rgb[2],size);blink.push(every,lit,beat+k*.37)
      lampRoute.push(...r4);lampPivot.push(...v4)
    }
  })
  return {index,hulls:[['position',position,3],['normal',normal,3],['tint',tint,4],['body',body,4],['route',route,4],['pivot',pivot,4]],
    lamps:[['position',spot,3],['lamp',lamp,4],['blink',blink,3],['route',lampRoute,4],['pivot',lampPivot,4]]}
}
// Shared by both draws. A lane closes at its two far ends, a circuit turns
// about its pivot and a mooring at most about its own mast.
const flight=`
  uniform vec3 travel;
  attribute vec4 route,pivot;
  uniform mat3 bodyToWorld;
  uniform float seconds;
  float live;
  vec3 spun(vec3 v,vec3 k,float a){float c=cos(a),s=sin(a);return v*c+cross(k,v)*s+k*dot(k,v)*(1.-c);}
  vec3 fly(vec3 p,inout vec3 n){
    live=1.;
    if(route.w>0.){
      float t=fract(seconds/route.w+pivot.w)-.5;
      live=1.-smoothstep(.47,.5,abs(t));
      return pivot.xyz+(p-pivot.xyz)*live+route.xyz*t;
    }
    if(route.w<0.){
      float a=6.2831853*fract(-seconds/route.w+pivot.w);
      n=spun(n,route.xyz,a);
      return pivot.xyz+spun(p-pivot.xyz,route.xyz,a);
    }
    return p;
  }
`
const hullVertex=flight+`
  attribute vec4 tint,body;
  varying vec3 vNormal,vBody,vPlace;
  varying vec4 vTint;
  varying float vSeed;
  void main(){
    vec3 n=normal,p=fly(position,n)-travel;
    vNormal=n;vBody=body.xyz;vSeed=body.w;vTint=tint;vPlace=p;
    gl_Position=projectionMatrix*viewMatrix*vec4(p*bodyToWorld+vec3(0.,0.,48.),1.);
  }
`
// Lit in the place's own frame by its sun, the light off its world and what
// little the sky gives. Nothing else fills a shadow out here.
const hullFragment=`
  uniform mat3 bodyToWorld;
  uniform vec3 sunAxis,sunTone,upAxis,skyTone,groundTone,rimAxis,rimTone;
  uniform vec4 haze;
  varying vec3 vNormal,vBody,vPlace;
  varying vec4 vTint;
  varying float vSeed;
  float hash(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
  void main(){
    vec3 n=normalize(vNormal),eye=bodyToWorld*(cameraPosition-vec3(0.,0.,48.))-vPlace;
    float range=length(eye),kind=floor(vTint.a+.5);
    eye/=range;
    vec3 albedo=vTint.rgb,color;
    if(kind>3.5)color=albedo*(kind>4.5?7.:2.4);
    else{
      float gloss=.9,shine=90.;
      if(kind<1.5){
        // Plating: seams on the three body planes and a tone for each plate.
        vec3 facet=cross(dFdx(vBody),dFdy(vBody)),facing=abs(facet)/max(length(facet),.000001);
        vec3 g=vBody/vec3(2.1,1.45,2.9)+vSeed*7.,w=fwidth(g);
        vec3 seam=smoothstep(.5-max(vec3(.016),1.3*w),vec3(.5),abs(fract(g)-.5))*(1.-facing)*clamp(.05/max(w,vec3(.0001)),0.,1.);
        float plate=hash(floor(g)+vSeed);
        albedo*=(.86+.28*plate)*(1.-.6*max(seam.x,max(seam.y,seam.z)));
        gloss=kind>.5?.6:.09+.08*plate;shine=kind>.5?26.:9.;
      }else if(kind>2.5){gloss=.8;shine=16.;}
      float day=max(0.,dot(n,sunAxis));
      vec3 light=sunTone*day+mix(groundTone,skyTone,.5+.5*dot(n,upAxis))+rimTone*max(0.,dot(n,rimAxis));
      float glint=pow(max(0.,dot(n,normalize(sunAxis+eye))),shine)*gloss*(shine+8.)/24.*step(0.,dot(n,sunAxis));
      vec3 bright=(kind>.5&&kind<1.5)||kind>2.5?albedo*2.4:vec3(.45);
      color=albedo*light+sunTone*glint*bright;
      if(kind>1.5&&kind<2.5){
        // Glass and cells throw back whichever half of the sky they face.
        vec3 back=reflect(-eye,n);
        color+=mix(groundTone,skyTone,.5+.5*dot(back,upAxis))*(.25+3.*pow(1.-max(0.,dot(n,eye)),4.));
      }
    }
    gl_FragColor=vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    float air=haze.w<0.?exp(-range*range*haze.w*haze.w):exp(-range*haze.w);
    gl_FragColor.rgb=mix(haze.rgb,gl_FragColor.rgb,air);
  }
`
const trafficVertex=flight+`
  attribute vec4 lamp;
  attribute vec3 blink;
  uniform float scale;
  uniform vec4 haze;
  varying vec3 vLight;
  void main(){
    vec3 none=vec3(0.),p=fly(position,none)-travel;
    vec4 view=viewMatrix*vec4(p*bodyToWorld+vec3(0.,0.,48.),1.);
    float range=length(view.xyz),beat=fract(seconds/blink.x+blink.z);
    float shown=blink.y>.99?1.:smoothstep(0.,.012,beat)*(1.-smoothstep(blink.y,blink.y+.03,beat));
    float air=haze.w<0.?exp(-range*range*haze.w*haze.w):exp(-range*haze.w);
    vLight=lamp.rgb*shown*live*(.3+.7*air);
    // A lamp keeps its few pixels however far off, and grows with its craft.
    gl_PointSize=scale*lamp.w*max(1.,245.*projectionMatrix[1][1]/range);
    gl_Position=projectionMatrix*view;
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
// A sky is built the first time the ship is under it and kept. Only the one
// in use is drawn: its hulls in one call, their lights in another.
export function makeTraffic(scene,bodyToWorld,track){
  const travel={value:track?.offset||new Vector3()}
  const lanes=track?trafficLanes():null
  if(track)track.lanes=lanes
  const lite=typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches
  const seconds={value:0},scale={value:1},haze={value:new Vector4()},axes={value:bodyToWorld}
  const light={sunAxis:{value:new Vector3(0,1,0)},sunTone:{value:new Vector3()},upAxis:{value:new Vector3(0,1,0)},
    skyTone:{value:new Vector3()},groundTone:{value:new Vector3()},rimAxis:{value:new Vector3(0,1,0)},rimTone:{value:new Vector3()}}
  const plating=new ShaderMaterial({name:'Traffic hulls',uniforms:{travel,bodyToWorld:axes,seconds,haze,...light},
    vertexShader:hullVertex,fragmentShader:hullFragment,extensions:{derivatives:true}})
  const lamps=new ShaderMaterial({name:'Running lights',uniforms:{travel,bodyToWorld:axes,seconds,scale,haze},transparent:true,
    blending:AdditiveBlending,depthWrite:false,vertexShader:trafficVertex,fragmentShader:trafficFragment})
  const skies=new Map()
  let shown=null,lit=''
  function open(place){
    const made=muster(place,lite),parts=[new Mesh(new BufferGeometry(),plating),new Points(new BufferGeometry(),lamps)]
    for(const [name,data,n] of made.hulls)parts[0].geometry.setAttribute(name,new Float32BufferAttribute(data,n))
    parts[0].geometry.setIndex(made.index)
    for(const [name,data,n] of made.lamps)parts[1].geometry.setAttribute(name,new Float32BufferAttribute(data,n))
    parts.forEach((part,i)=>{
      part.name=(i?'Running lights / ':'Traffic / ')+place
      part.visible=part.frustumCulled=false
      part.raycast=()=>{}
      part.layers.enable(exteriorLayer)
      scene.add(part)
    })
    skies.set(place,parts)
    return parts
  }
  // The same sun, world-light and air as the hull gets in this place.
  function illuminate(place){
    const w=worlds[place],f=w.fill,q=f.power/Math.PI
    light.sunAxis.value.copy(w.sun);light.sunTone.value.fromArray(w.key).multiplyScalar(w.power/Math.PI)
    light.upAxis.value.copy(f.up);light.skyTone.value.fromArray(f.sky).multiplyScalar(q);light.groundTone.value.fromArray(f.ground).multiplyScalar(q)
    light.rimAxis.value.copy(w.rim.axis);light.rimTone.value.fromArray(w.rim.color).multiplyScalar(w.rim.power/Math.PI)
    if(w.fog){
      // Aloft the dusk haze is thinner than on the apron, and squared like it.
      const c=calderaFog()
      haze.value.set(c.r,c.g,c.b,-.0011)
    }else if(w.veil)haze.value.set(...w.veil.color,w.veil.loss)
    else haze.value.set(0,0,0,0)
  }
  return {
    update(place,time,show,size=1){
      const sky=show&&SKIES[place]&&worlds[place]?skies.get(place)||open(place):null
      if(sky!==shown){
        if(shown)for(const part of shown)part.visible=false
        if(sky)for(const part of sky)part.visible=true
        shown=sky
      }
      if(!sky)return
      if(lit!==place){lit=place;illuminate(place)}
      seconds.value=time
      scale.value=size
    },
    dispose(){
      for(const parts of skies.values())for(const part of parts){scene.remove(part);part.geometry.dispose()}
      if(track&&track.lanes===lanes)track.lanes=[]
      skies.clear();shown=null
      plating.dispose();lamps.dispose()
    }
  }
}
