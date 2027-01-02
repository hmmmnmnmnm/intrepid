// One opaque render. The non-transmissive metal and paint materials leave
// their remaining specular response in the unused alpha of the HDR target.
// Translucent lenses, screen printing and emissive materials don't opt in.
// Reflected light always comes from this frame and this particular camera.
import {
 BufferGeometry,DepthTexture,Float32BufferAttribute,HalfFloatType,Matrix4,Mesh,
 NoBlending,OrthographicCamera,ShaderMaterial,Vector2,Vector4,WebGLRenderTarget
} from 'three'
import {cabinPars} from '../stage/cabin.js'

export const reflectance=`
 #include <opaque_fragment>
 #ifdef OPAQUE
 if(localReflections){
   float gloss=1.-smoothstep(.18,.64,roughnessFactor);
   float grazing=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.);
   float fresnel=mix(.038,.35,metalnessFactor);
   gl_FragColor.a=1.-gloss*mix(fresnel,.62,grazing);
 }
 #endif
`

const vertexShader=`
 varying vec2 vUv;
 void main(){
   vUv=.5+.5*position.xy;
   gl_Position=vec4(position.xy,0.,1.);
 }
`
const common=`
 varying vec2 vUv;
 uniform sampler2D image, mainDepth;
 uniform vec2 pixel;
 uniform float cabin;
 uniform vec4 lens;
 float rangeAt(vec2 uv){
   float z=texture2D(mainDepth,uv).x;
   return lens.x/mix(1.,lens.x/lens.y,z);
 }
 float pathLength(){return rangeAt(vUv);}
 vec3 cameraPoint(vec2 uv){
   return vec3((2.*uv-1.)*lens.zw,-1.)*rangeAt(uv);
 }
 vec3 faceAt(vec2 uv,vec3 p){
   vec2 u=vec2(pixel.x,0.),v=vec2(0.,pixel.y);
   vec3 a=cameraPoint(uv+u)-p,b=p-cameraPoint(uv-u);
   vec3 c=cameraPoint(uv+v)-p,d=p-cameraPoint(uv-v);
   vec3 n=cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d);
   return n*inversesqrt(max(dot(n,n),1.e-23));
 }
 vec2 projectPoint(vec3 p){return .5-.5*p.xy/(p.z*lens.zw);}
`

const gather=surface=>common+cabinPars+surface+`
 uniform mat4 pose;
 // Directions are the average of nearby practicals in the compartment.
 float cabinShade(vec2 uv,vec3 p,vec3 n){
   float pitch=-2.*p.z*lens.w*pixel.y;
   vec3 loc=(pose*vec4(p+.085*n,1.)).xyz;
   vec4 dir=texture(cabinDirection,probeCoords(loc));
   vec3 light=(2.*dir.xyz-dir.w)*mat3(pose);
   float hit=0.,nl=dot(n,light);
   if(nl>.12&&p.z> -8.){
     vec3 start=p+n*min(.018,.002+.54*pitch);
     vec3 ray=normalize(light+.09*n)*min(.32,.045+58.*pitch);
     for(int i=0;i<8;i++){
       float t=(float(i)+.75)/8.;
       vec3 q=start+ray*t*t;
       vec2 st=projectPoint(q);
       if(q.z> -lens.x||any(greaterThan(abs(st-.5),vec2(.5))))break;
       float dz=-rangeAt(st)-q.z;
       hit+=smoothstep(.002+.45*pitch,.009+pitch,dz)*(1.-smoothstep(.057,.16,dz))*(1.-.74*t);
     }
   }
   float contactLoss=.67*smoothstep(.12,.66,nl)*(1.-exp2(-.72*hit))*(1.-smoothstep(4.,8.,-p.z));
   float horizon=0.,radius=clamp(.248/pitch,3.,43.);
   vec2 arm=vec2(.966,.259);
   for(int j=0;j<10;j++){
     float t=(float(j)+.5)/10.;
     vec3 v=cameraPoint(uv+round(arm*mix(1.2,radius,t*t))*pixel)-p;
     float d=max(.001,length(v));
     horizon+=max(0.,(dot(n,v)-.0013)/d-.095)*(1.-smoothstep(.021,.25,d));
     arm=mat2(-.73737,.67549,-.67549,-.73737)*arm;
   }
   return mix(max(.34,1.-horizon*.31)*(1.-contactLoss),1.,smoothstep(10.,16.,-p.z));
 }
 vec3 bright(vec2 uv){
   vec3 c=texture2D(image,uv).rgb;
   float m=max(max(c.r,c.g),c.b);
   return c*(clamp(m-mix(1.12,.83,cabin),0.,24.)/max(.001,m));
 }
 void main(){
   vec2 d=.5*pixel;
   vec3 c=bright(vUv+d)+bright(vUv-d)+bright(vUv+d*vec2(1.,-1.))+bright(vUv+d*vec2(-1.,1.));
   float shade=1.;
   if(cabin<.5)shade=surfaceShade();
   else{
     vec2 uv=(floor(vUv/pixel+.001)+.5)*pixel;
     vec3 p=cameraPoint(uv);
     if(p.z> -16.)shade=cabinShade(uv,p,faceAt(uv,p));
   }
   gl_FragColor=vec4(c*.25,shade);
 }
`
const spread=`
 uniform sampler2D image;
 uniform vec2 pixel;
 varying vec2 vUv;
 void main(){
   vec2 d=pixel*1.46,e=d*vec2(1.,-1.);
   vec3 c=4.*texture2D(image,vUv).rgb;
   c+=texture2D(image,vUv+d).rgb+texture2D(image,vUv-d).rgb+texture2D(image,vUv+e).rgb+texture2D(image,vUv-e).rgb;
   c+=2.*(texture2D(image,vUv+vec2(d.x,0.)).rgb+texture2D(image,vUv-vec2(d.x,0.)).rgb+
          texture2D(image,vUv+vec2(0.,d.y)).rgb+texture2D(image,vUv-vec2(0.,d.y)).rgb);
   gl_FragColor=vec4(c/16.,1.);
 }
`
const resolve=({tint,response})=>common+`
 uniform sampler2D highlights,gleam,scatter,haze;
 uniform bool filterEdges;
 // Trace in metres. Require a front-to-back crossing against a surface
 // within a short slab. Reject self hits, backfaces and foreground cutouts.
 // The existing prefiltered sky and room field remain when a ray escapes.
 vec3 localRay(float depth,float power){
   vec3 p=vec3((2.*vUv-1.)*lens.zw,-1.)*depth;
   vec3 v=normalize(p),n=faceAt(vUv,p);
   float incidence=-dot(v,n);
   if(incidence<.055||incidence>.992)return vec3(0.);
   vec3 r=reflect(v,n);
   float pixelSize=2.*lens.w*depth*pixel.y;
   float limit=mix(clamp(depth*.94,2.5,10.),clamp(depth*1.4,.45,3.2),cabin);
   float bias=max(.002,pixelSize*1.15);
   vec3 origin=p+n*bias;
   float last=0.;
   for(int i=0;i<9;i++){
     float t=(float(i)+1.)/9.;
     float stepLength=limit*t*t+2.*bias;
     vec3 q=origin+r*stepLength;
     if(q.z>=-lens.x)break;
     vec2 st=projectPoint(q);
     float edge=.5-max(abs(st.x-.5),abs(st.y-.5));
     if(edge<=0.)break;
     float gap=-q.z-rangeAt(st);
     if(gap>=0.){
       float thick=.009+3.*bias+.38*(stepLength-last);
       if(gap>thick||i==0)break;
       float farHit=stepLength;
       for(int j=0;j<3;j++){
         float m=(farHit+last)*.5;
         vec3 z=origin+r*m;
         if(-z.z>rangeAt(projectPoint(z)))farHit=m;
         else last=m;
       }
       q=origin+r*farHit;
       st=projectPoint(q);
       vec3 actual=cameraPoint(st);
       float err=abs(q.z-actual.z);
       float fade=1.-smoothstep(.002+bias,thick*.62,err);
       fade*=smoothstep(.005,.09,edge)*(1.-smoothstep(.58,1.,t));
       fade*=smoothstep(bias,bias*4.,dot(actual-p,n));
       if(fade<=0.)break;
       // Scatter the return over the projected footprint. Limit exceptionally
       // bright hits so moving past a lamp never blows out a polished cap.
       vec2 d=pixel*clamp(.011*farHit/pixelSize,.54,3.6),e=d*vec2(1.,-1.);
       vec3 light=texture2D(image,st).rgb*.4;
       light+=.15*(texture2D(image,st+d).rgb+texture2D(image,st-d).rgb+
                    texture2D(image,st+e).rgb+texture2D(image,st-e).rgb);
       return min(light,vec3(2.7))*power*fade;
     }
     last=stepLength;
   }
   return vec3(0.);
 }
 void main(){
   vec4 ray=texture2D(image,vUv);
   vec3 hdr=ray.rgb;
   if(filterEdges){
     vec2 a=vec2(pixel.x,0.),b=vec2(0.,pixel.y);
     vec3 l=texture2D(image,vUv-a).rgb,r=texture2D(image,vUv+a).rgb;
     vec3 u=texture2D(image,vUv+b).rgb,d=texture2D(image,vUv-b).rgb;
     vec2 grad=abs(vec2(luminance(l-r),luminance(u-d)));
     float diagonal=min(grad.x,grad.y)/(.018+max(grad.x,grad.y));
     hdr=mix(hdr,.25*(l+r+u+d),.37*smoothstep(.21,.89,diagonal));
   }
   float depth=pathLength(),power=1.-ray.a;
   if(power>.044&&depth<mix(48.,10.,cabin))hdr+=localRay(depth,power);
   float shade=texture2D(highlights,vUv).a;
   hdr*=mix(shade,1.,smoothstep(.50,1.4,luminance(hdr)));
   if(cabin>0.){
     float air=min(.135,max(0.,depth-1.72)*.0065)*(1.-smoothstep(45.,80.,depth));
     hdr=mix(hdr,vec3(.026,.048,.070),air);
   }
   vec3 glow=.036*texture2D(gleam,vUv).rgb+.04*texture2D(scatter,vUv).rgb+.039*texture2D(haze,vUv).rgb;
   vec2 xy=2.*vUv-1.;
   float field=1.-mix(.118,.292,cabin)*smoothstep(.18,1.9,dot(xy,xy));
   gl_FragColor=vec4((hdr+glow*(1.-.24*cabin)*${tint})*field,1.);
   #include <tonemapping_fragment>
   ${response}
   #include <colorspace_fragment>
   float noise=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
   gl_FragColor.rgb+=(noise-.5)*mix(1.,2.8,cabin)/255.;
 }
`

export function makeOptics(renderer,profile){
 const gl=renderer.getContext()
 const samples=format=>Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER,format,gl.SAMPLES)??[])
 const depthSamples=samples(gl.DEPTH_COMPONENT24)
 const count=samples(gl.RGBA16F).find(n=>n>1&&n<=4&&depthSamples.includes(n))||0
 const buffers=['scene','highlights','gleam','scatter','haze'].map((id,i)=>{
   const rt=new WebGLRenderTarget(1,1,{type:HalfFloatType,depthBuffer:i===0})
   rt.texture.name='Vigilant / '+id
   return rt
 })
 const [main,...levels]=buffers
 main.depthTexture=new DepthTexture(1,1)
 const geo=new BufferGeometry(),ortho=new OrthographicCamera(-1,1,1,-1,0,2)
 geo.setAttribute('position',new Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
 ortho.position.z=1
 const uniform=value=>({value})
 const lens=uniform(new Vector4()),pose=uniform(new Matrix4()),cabin=uniform(0)
 const cabinDirection=uniform(null),filterEdges=uniform(false)
 const shared={lens,cabin,mainDepth:uniform(main.depthTexture)}
 const pass=(fragmentShader,extra)=>new ShaderMaterial({
   vertexShader,fragmentShader,depthTest:false,depthWrite:false,blending:NoBlending,
   uniforms:{pixel:uniform(new Vector2()),image:uniform(null),...extra}
 })
 const extract=pass(gather(profile.surface),{...shared,pose,cabinDirection})
 const blur=pass(spread)
 const combine=pass(resolve(profile),{...shared,filterEdges,
   highlights:uniform(levels[0].texture),gleam:uniform(levels[1].texture),
   scatter:uniform(levels[2].texture),haze:uniform(levels[3].texture)})
 const quad=new Mesh(geo,extract)
 function draw(src,out,material){
   quad.material=material
   material.uniforms.image.value=src.texture
   material.uniforms.pixel.value.set(1/src.width,1/src.height)
   renderer.setRenderTarget(out)
   renderer.render(quad,ortho)
 }
 return {
   resize(w,h,high){
     const next=w*h<=(high?3100000:1450000)?count:0
     if(next!==main.samples&&w===main.width&&h===main.height)main.dispose()
     main.samples=next
     filterEdges.value=!next
     for(const buffer of buffers){
       buffer.setSize(w,h)
       w=Math.ceil(w/2);h=Math.ceil(h/2)
     }
   },
   render(scene,camera,inside,finish){
     const m=camera.projectionMatrix.elements
     lens.value.set(camera.near,camera.far,1/m[0],1/m[5])
     pose.value.copy(camera.matrixWorld)
     cabin.value=inside
     cabinDirection.value=finish.uniforms.cabinDirection.value
     renderer.setRenderTarget(main)
     finish.uniforms.localReflections.value=true
     try{renderer.render(scene,camera)}
     finally{finish.uniforms.localReflections.value=false}
     draw(main,levels[0],extract)
     for(let n=1;n<levels.length;n++)draw(levels[n-1],levels[n],blur)
     draw(main,null,combine)
   },
   dispose(){
     for(const item of [...buffers,geo,extract,blur,combine])item.dispose()
   }
 }
}
