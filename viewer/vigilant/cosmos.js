import {
  AdditiveBlending,BufferAttribute,BufferGeometry,Float32BufferAttribute,HalfFloatType,Matrix3,Mesh,Points,
  ShaderMaterial,UnsignedByteType,Vector2,Vector3,Vector4,WebGLRenderTarget
} from 'three'
import {randomSequence} from '../stage/textures.js'
import {exteriorLayer} from '../stage/worlds.js'
import {ringPlane} from '../stage/rings.js'
import {skyMaps} from './sky-maps.js'
import {bodies,globe,passes,worlds} from './worlds.js'
import {space,belt,deep,warp,wakeLight} from './universe.js'
import {earth,lunar,ringed} from './orbit.js'
import {maritime,giantSky} from './atmosphere.js'
import {canyon,surveySites} from './terrain.js'
import {caldera} from './horizon.js'

// Vigilant's own sky. It fills the pixels that solid objects leave empty, for
// the outside camera and for both feeds, from one direction per pixel. Every
// place has its own program, compiled on the first visit.
const views={
  earth:[earth,'lowOrbit(ray)'],
  moon:[lunar,'lunarPass(ray)'],
  rings:[ringed,'ringedWorld(ray)'],
  belt:[belt,'beltSky(ray)'],
  deep:[deep,'nebula(ray)'],
  warp:[warp,'passage(ray)'],
  atmosphere:[maritime,'cloudscape(ray)'],
  jovian:[giantSky,'cloudscape(ray)'],
  rocky:[canyon,'rockyWorld(ray)'],
  berth:[caldera,'calderaSky(ray)'],
  // Section drawings keep their plain dark ground.
  chart:['','mix(vec3(.0037,.0068,.0112),night(ray),.16)']
}
// Marched skies are drawn on a smaller target when the window is large.
const marched=new Set(['atmosphere','jovian','rocky'])
// The bow display clips above white. Roll bright daylight off before it does,
// so cloud keeps its shape and the cabin is not flooded.
const rolled={atmosphere:1,jovian:.8,rocky:.45}

const vertexShader=`
  uniform mat3 bodyToWorld;
  varying vec3 vDirection;
  varying vec2 sensorUV;
  void main(){
    sensorUV=position.xy*.5+.5;
    vec2 lens=vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
    vec2 sensor=position.xy+projectionMatrix[2].xy;
    vDirection=bodyToWorld*(vec3(sensor/lens,-1.)*mat3(viewMatrix));
    #ifdef USE_REVERSED_DEPTH_BUFFER
      gl_Position=vec4(position.xy,0.,1.);
    #else
      gl_Position=vec4(position.xy,1.,1.);
    #endif
  }
`
const output=`
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    // Less than one code of noise keeps long dark gradients from stepping.
    float fleck=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    gl_FragColor.rgb+=(fleck-.5)*.0039;
`
function skyProgram(name,uniforms){
  const [body,radiance]=views[name]
  return new ShaderMaterial({
    name:'Vigilant sky / '+name,depthWrite:false,uniforms,vertexShader,
    fragmentShader:space+wakeLight+body+`
  uniform float relay;
  void main(){
    vec3 ray=normalize(vDirection);
    vec3 light=clamp(${radiance},vec3(0.),vec3(64.));
    if(wake>0.)light=afterglow(light,ray);
    if(relay>0.)light*=(1.+.10*relay*light)/(1.+.62*relay*light);
    gl_FragColor=vec4(light,1.);
    ${output}
  }`
  })
}

const resolveShader=`
  uniform sampler2D skyLayer;
  uniform vec2 skySize;
  varying vec2 sensorUV;
  vec4 tap(vec2 uv,float weight){
    vec3 c=texture2D(skyLayer,uv).rgb;
    return vec4(c/(1.+max(c.r,max(c.g,c.b))),1.)*weight;
  }
  // Five reads of a Catmull-Rom filter. It holds cloud edges and bedding
  // lines next to a hull that is drawn at the full resolution.
  void main(){
    vec2 p=sensorUV*skySize,c=floor(p-.5)+.5,f=p-c;
    vec2 w0=f*(-.5+f*(1.-.5*f));
    vec2 w1=1.+f*f*(-2.5+1.5*f);
    vec2 w2=f*(.5+f*(2.-1.5*f));
    vec2 w3=f*f*(-.5+.5*f);
    vec2 w12=w1+w2,mid=(c+w2/w12)/skySize,lo=(c-1.)/skySize,hi=(c+2.)/skySize;
    vec4 sum=tap(vec2(mid.x,lo.y),w12.x*w0.y)+tap(vec2(lo.x,mid.y),w0.x*w12.y)
      +tap(mid,w12.x*w12.y)+tap(vec2(hi.x,mid.y),w3.x*w12.y)+tap(vec2(mid.x,hi.y),w12.x*w3.y);
    vec3 light=clamp(sum.rgb/sum.a,vec3(0.),vec3(.985));
    light/=1.-max(light.r,max(light.g,light.b));
    gl_FragColor=vec4(light,1.);
    ${output}
  }
`

// Fixed stars, star cloud along the galactic plane, then motes in metres that
// drift past at the belt, the rings and in the nebula.
const fieldCount=17000,armCount=15000,moteCount=1150
function starGeometry(){
  const random=randomSequence(0x3b9ac1),count=fieldCount+armCount+moteCount
  const positions=new Float32Array(count*3),stars=new Float32Array(count*3)
  const pole=new Vector3(-.298,.727,.618).normalize()
  const east=new Vector3(1,0,0).cross(pole).normalize(),north=new Vector3().crossVectors(pole,east)
  const d=new Vector3()
  for(let i=0;i<count;i++){
    const y=2*random()-1,r=Math.sqrt(1-y*y),a=random()*2*Math.PI
    if(i<fieldCount)d.set(r*Math.cos(a),y,r*Math.sin(a))
    else if(i<fieldCount+armCount){
      d.copy(east).multiplyScalar(Math.cos(a)).addScaledVector(north,Math.sin(a)).addScaledVector(pole,y*random()*.40).normalize()
    }else{
      const radial=42+random()*415
      d.set(radial*Math.cos(a),radial*Math.sin(a),432*y)
    }
    d.toArray(positions,i*3)
    const mote=i>=fieldCount+armCount
    stars[i*3]=mote?random()**2:random()**5
    stars[i*3+1]=mote?random():random()**2.2
    stars[i*3+2]=mote?2:i<fieldCount?0:1
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new BufferAttribute(positions,3))
  geometry.setAttribute('star',new BufferAttribute(stars,3))
  return geometry
}
const starVertex=`
  ${ringPlane}
  attribute vec3 star;
  uniform mat3 bodyToWorld;
  uniform float scale,luminosity,seconds,limbGlow;
  uniform vec4 primaryMask,secondaryMask;
  uniform bool ringsOn;
  varying vec3 vLight;
  void main(){
    if(star.z>1.5){
      vec3 mote=position;
      float track=mod(mote.z+432.+seconds*(23.7+8.5*star.y),864.)-432.;
      mote.z=track;
      mote=mote*bodyToWorld;
      mote.z+=48.;
      float depth=distance(cameraPosition,mote);
      float fade=smoothstep(12.,54.,depth)*(1.-smoothstep(369.,432.,abs(track)));
      vLight=vec3(.88,.89,.96)*fade*(.030+.235*star.x);
      gl_PointSize=scale*clamp(1.7+(210.+250.*star.x)/max(1.,depth),1.7,7.);
      gl_Position=projectionMatrix*viewMatrix*vec4(mote,1.);
      return;
    }
    vec3 ray=normalize(position);
    vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*(ray*32.*bodyToWorld),1.);
    #ifdef USE_REVERSED_DEPTH_BUFFER
      clip.z=0.;
    #else
      clip.z=clip.w;
    #endif
    gl_Position=clip;
    // Stars go out in the bright air above a limb, before they reach it.
    float through=1.-smoothstep(primaryMask.w-limbGlow,primaryMask.w+.0004,dot(primaryMask.xyz,ray));
    if(dot(secondaryMask.xyz,ray)>secondaryMask.w)through=0.;
    if(ringsOn){
      float t=ringDistance(ray);
      if(t>0.)through*=1.-textureLod(divisions,ringUV((ray*t-giantAxis)/giantRadius),0.).a;
    }
    float power=star.x;
    vec3 hue=mix(vec3(.58,.74,1.),vec3(1.,.82,.62),star.y);
    vLight=hue*(.040+.40*power+.66*pow(power,8.))*through*luminosity*(1.-.55*star.z);
    gl_PointSize=scale*(3.2+3.3*power-.7*star.z);
  }
`
const starFragment=`
  varying vec3 vLight;
  void main(){
    vec2 xy=gl_PointCoord*2.-1.;
    float r2=dot(xy,xy);
    gl_FragColor=vec4(vLight*(exp(-13.*r2)+.020*exp(-4.5*r2)),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`
function mask(v,body){
  if(!body)v.set(0,0,0,1)
  else v.set(body.axis.x,body.axis.y,body.axis.z,Math.sqrt(1-body.radius**2))
}

export function makeCosmos(scene,grain,sunAxis,bodyToWorld=new Matrix3()){
  const coarse=typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches
  const uniforms={
    bodyToWorld:{value:bodyToWorld},grain:{value:grain},sunAxis:{value:sunAxis},
    seconds:{value:0},fine:{value:false},detail:{value:1},relay:{value:0},transit:{value:1},wake:{value:0},
    terrain:{value:grain},weather:{value:grain},hasMaps:{value:false},globe:{value:passes.earth.frame},
    planetAxis:{value:bodies.earth.axis},planetRadius:{value:bodies.earth.radius},cities:{value:null},dusk:{value:false},
    moonAxis:{value:bodies.moon.axis},moonRadius:{value:bodies.moon.radius},regolith:{value:null},
    giantAxis:{value:bodies.giant.axis},giantRadius:{value:bodies.giant.radius},ringPole:{value:bodies.ringPole},
    divisions:{value:null},ringsOn:{value:false},iceAxis:{value:bodies.ice.axis},iceRadius:{value:bodies.ice.radius},
    vapour:{value:null},badlands:{value:null},sites:{value:[new Vector3(),new Vector3()]},
    primaryMask:{value:new Vector4()},secondaryMask:{value:new Vector4()},limbGlow:{value:.0005},
    scale:{value:1},luminosity:{value:1}
  }
  const farHome=globe(bodies.earthrise.axis,14,-32,20)
  const maps=skyMaps(grain,coarse)
  const programs=new Map()
  const program=name=>{
    if(!programs.has(name))programs.set(name,skyProgram(name,uniforms))
    return programs.get(name)
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
  const sky=new Mesh(geometry,program('earth'))
  sky.name='Orbital sky'
  sky.renderOrder=1000
  const stars=new Points(starGeometry(),new ShaderMaterial({
    name:'Vigilant starlight',uniforms,transparent:true,blending:AdditiveBlending,depthWrite:false,
    vertexShader:starVertex,fragmentShader:starFragment
  }))
  stars.name='Fixed stars'
  stars.renderOrder=-1000
  for(const ob of [sky,stars]){
    ob.frustumCulled=false
    ob.raycast=()=>{}
    ob.layers.enable(exteriorLayer)
  }
  scene.add(sky,stars)
  let disposed=false,pixelScale=1,current='earth',layer,resolve

  function prepareWeather(renderer,camera,size,high,hdr){
    const budget=high?1_900_000:coarse?560_000:1_170_000
    const ratio=Math.sqrt(budget/Math.max(1,size.x*size.y))
    if(!marched.has(current)||ratio>=.96){
      if(layer&&layer.width>1)layer.setSize(1,1)
      return
    }
    if(!layer){
      layer=new WebGLRenderTarget(1,1,{type:hdr?HalfFloatType:UnsignedByteType,depthBuffer:false})
      layer.texture.name='Vigilant / marched sky'
      resolve=new ShaderMaterial({
        name:'Vigilant sky layer',depthWrite:false,vertexShader,fragmentShader:resolveShader,
        uniforms:{bodyToWorld:uniforms.bodyToWorld,skyLayer:{value:layer.texture},skySize:{value:new Vector2(1,1)}}
      })
    }
    layer.setSize(Math.ceil(size.x*ratio),Math.ceil(size.y*ratio))
    resolve.uniforms.skySize.value.set(layer.width,layer.height)
    const target=renderer.getRenderTarget(),shadow=renderer.shadowMap.needsUpdate
    try{
      renderer.shadowMap.needsUpdate=false
      renderer.setRenderTarget(layer)
      renderer.render(sky,camera)
      sky.material=resolve
    }finally{
      renderer.setRenderTarget(target)
      renderer.shadowMap.needsUpdate=shadow
    }
  }
  function releaseMaps(){
    if(!uniforms.hasMaps.value)return
    uniforms.terrain.value.dispose()
    uniforms.weather.value.dispose()
    uniforms.terrain.value=uniforms.weather.value=grain
    uniforms.hasMaps.value=false
  }
  function prepare(name){
    if(name==='rocky'&&!uniforms.badlands.value){
      const map=uniforms.badlands.value=maps.take('badlands')
      uniforms.sites.value=surveySites(map)
    }
    if(name==='moon')uniforms.regolith.value??=maps.take('regolith')
    if(name==='rings')uniforms.divisions.value??=maps.take('divisions')
    if(name==='dock')uniforms.cities.value??=maps.take('cities')
    if(name==='atmosphere'||name==='jovian'||name==='deep')uniforms.vapour.value??=maps.take('vapour')
  }
  return {
    prepareWeather,
    reflection:id=>maps.take('mirror/'+id),
    setPlanet(terrain,weather){
      if(disposed){terrain.dispose();weather.dispose();return}
      releaseMaps()
      // The surface is seen at a shallow angle almost everywhere.
      terrain.anisotropy=weather.anisotropy=coarse?2:8
      uniforms.terrain.value=terrain
      uniforms.weather.value=weather
      uniforms.hasMaps.value=true
    },
    // Transit draws the streaks out. A wake drains off the next sky.
    travel(transit,wake){uniforms.transit.value=transit;uniforms.wake.value=wake},
    update(eye,section,landed=false,place='earth',seconds=0,high=false,display=false,bridge=false){
      const name=landed?'berth':section?'chart':worlds[place]?place:'earth'
      current=name
      prepare(name)
      sky.material=program(name==='dock'?'earth':name)
      sky.position.copy(eye)
      const body=name==='dock'?bodies.dusk:name==='moon'?bodies.earthrise:bodies.earth
      uniforms.planetAxis.value=body.axis
      uniforms.planetRadius.value=body.radius
      uniforms.globe.value=name==='dock'?passes.dock.frame:name==='moon'?farHome:passes.earth.frame
      uniforms.dusk.value=name==='dock'
      uniforms.seconds.value=seconds
      uniforms.detail.value=display||coarse&&!high?0:high?2:1
      uniforms.fine.value=high&&!display
      uniforms.relay.value=display?rolled[name]||0:0
      uniforms.ringsOn.value=name==='rings'
      uniforms.luminosity.value=worlds[name]?.stars||0
      // The panoramic display magnifies each texel from the forward chairs.
      uniforms.scale.value=bridge?(high?.66:.54):display?.82:pixelScale
      const globeBelow=name==='earth'||name==='dock'
      mask(uniforms.primaryMask.value,globeBelow?body:name==='moon'?bodies.moon:name==='rings'?bodies.giant:null)
      mask(uniforms.secondaryMask.value,name==='moon'?bodies.earthrise:name==='rings'?bodies.ice:null)
      uniforms.limbGlow.value=globeBelow?.052:.0005
      stars.visible=!section&&!landed&&uniforms.luminosity.value>0
      const motes=name==='deep'||name==='rings'||name==='belt'
      stars.geometry.setDrawRange(0,fieldCount+armCount+(motes?moteCount:0))
    },
    resize(pixelHeight){pixelScale=Math.min(2.1,Math.max(.95,pixelHeight/980))},
    dispose(){
      disposed=true
      maps.dispose()
      scene.remove(sky,stars)
      releaseMaps()
      layer?.dispose()
      resolve?.dispose()
      for(const id of ['badlands','regolith','divisions','vapour','cities'])uniforms[id].value?.dispose()
      for(const material of programs.values())material.dispose()
      geometry.dispose()
      stars.geometry.dispose()
      stars.material.dispose()
    }
  }
}
