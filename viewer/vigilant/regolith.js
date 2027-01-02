// Aerial Rocks 02 by Rob Tuytel (CC0), https://polyhaven.com/a/aerial_rocks_02.
// RG = OpenGL normal XY, B = ambient occlusion. No directional light is baked in.
// Keep the decode and GPU allocation off the launch path and share the mip chain
// between the survey marker, gravel, clusters and the nine drift populations.
import {DataTexture,RepeatWrapping,Texture} from 'three'


const maps=new WeakMap()
export function regolithMap(scene){
  let shared=maps.get(scene)
  if(!shared){
    shared=loadMap()
    maps.set(scene,shared)
  }
  shared.users++
  return {uniform:shared.uniform,dispose(){
    if(!--shared.users){
      maps.delete(scene)
      shared.dispose()
    }
  }}
}

function loadMap(){
  const value=new DataTexture(new Uint8Array([128,128,200,255]),1,1)
  value.needsUpdate=true
  const uniform={value}
  let retired=false
  async function decode(){
    const {default:relief}=await import('./chondrite.jpg')
    const bitmap=await createImageBitmap(new Blob([relief],{type:'image/jpeg'}),{
      imageOrientation:'flipY',colorSpaceConversion:'none'
    })
    if(retired){bitmap.close();return}
    const map=new Texture(bitmap)
    map.name='Vigilant / fracture normals and occlusion'
    map.wrapS=map.wrapT=RepeatWrapping
    map.flipY=false
    map.anisotropy=2
    map.needsUpdate=true
    map.addEventListener('dispose',()=>bitmap.close())
    uniform.value=map
    value.dispose()
  }
  // A failed or unavailable decoder leaves the actual faceted geometry lit.
  if(typeof createImageBitmap==='function')decode().catch(()=>{})
  return {uniform,users:0,dispose(){retired=true;uniform.value.dispose()}}
}

export const regolith=`
  uniform sampler2D strata;
  // Three projections on the unspun surface. The two normal components are
  // signed slopes along the two axes of each projection. Flat areas contribute
  // zero slope, even where projections blend. Mips average distant roughness.
  vec4 facets(vec3 p,vec3 w){
    vec3 a=texture2D(strata,p.yz).rgb;
    vec3 b=texture2D(strata,p.zx+vec2(.28,.62)).rgb;
    vec3 c=texture2D(strata,p.xy+vec2(.81,.17)).rgb;
    vec2 x=a.rg*2.-1.,y=b.rg*2.-1.,z=c.rg*2.-1.;
    vec3 slope=w.x*vec3(0.,x)+w.y*vec3(y.y,0.,y.x)+w.z*vec3(z,0.);
    return vec4(slope,dot(w,vec3(a.b,b.b,c.b)));
  }
  float chipped(vec3 p,vec3 localN,vec3 point,vec3 face,out vec3 n){
    vec3 w=localN*localN;
    w*=w;
    w/=max(.0001,w.x+w.y+w.z);
    vec4 plates=facets(p,w);
    vec4 debris=facets(p.yzx*3.63+vec3(.63,.25,.12),w.yzx);
    // Transform the slopes through the actual moving, nonuniformly scaled
    // surface. The direction of the sun and the normal are in the same frame.
    vec3 dx=dFdx(point),dy=dFdy(point);
    mat3 basis=outerProduct(cross(dy,face),dFdx(p))+outerProduct(cross(face,dx),dFdy(p));
    float len2=dot(basis[0],basis[0])+dot(basis[1],basis[1])+dot(basis[2],basis[2]);
    vec3 grain=basis*(plates.xyz+.56*debris.zxy)*inversesqrt(max(.5*len2,1.e-20));
    n=normalize(face+1.14*grain);
    float cavity=.72*plates.w+.28*debris.w;
    return clamp(1.+2.0*(cavity-.78),.24,1.36);
  }
`

// The common drift generator still owns the flight paths, spin, scale and fade.
// This is installed only on the material it creates for a Vigilant scene.
export const driftFragment=`
  uniform vec3 sunAxis;
  uniform mat3 bodyToWorld;
  varying vec3 localPoint,localNormal,stoneNormal,point;
  varying float iron;
  ${regolith}
  void main(){
    vec3 face=normalize(stoneNormal),n;
    vec3 p=localPoint*.57+iron*vec3(1.21,3.83,2.17);
    float shade=chipped(p,localNormal,bodyToWorld*point,face,n);
    vec3 basalt=mix(vec3(.147,.161,.184),vec3(.326,.212,.147),iron);
    float day=max(.0,dot(n,sunAxis))*smoothstep(-.31,.21,dot(face,sunAxis));
    vec3 eye=normalize(bodyToWorld*(cameraPosition-point));
    float edge=pow(1.-clamp(dot(n,eye),.0,1.),4.);
    vec3 sky=vec3(.016,.032,.067)*(.52+.48*n.y+.25*edge);
    vec3 color=basalt*shade*(sky+day*vec3(1.26,1.11,1.046));
    float depth=smoothstep(240.,1760.,length(cameraPosition-point));
    color=mix(color,vec3(.006,.008,.014),.51*depth);
    gl_FragColor=vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`
