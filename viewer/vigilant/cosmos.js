import {regions} from './regions.js'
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
import {canyon,surveySites,terrainHeight} from './terrain.js'
import {caldera} from './horizon.js'

// The star cloud keeps its bearing in transit. Its light is drawn out along
// the track with everything else, so the band crosses the passage as a lane of
// finer, closer streaks split by the same rift. The crew's furthest landmark
// stays where it was.
const transitLane=`
  vec3 transitSky(vec3 ray){
    vec3 sky=passage(ray);
    float r=max(.00001,length(ray.xy));
    float px=max(.000001,max(length(dFdx(ray)),length(dFdy(ray)))/r);
    vec2 spoke=ray.xy/r;
    float turn=atan(spoke.y,spoke.x+.000001)*.15915494+.5;
    float depth=sign(ray.z)*log((1.+abs(ray.z))/r);
    float lat=dot(ray,galaxyPole);
    vec2 st=vec2(dot(ray,galaxyCore),dot(ray,galaxySide));
    vec2 flow=texture2D(grain,st*.61+lat*.43).rg-.5;
    vec2 lane=vec2(dot(st,vec2(.82,.57)),lat*2.6)+.16*flow;
    float cloud=texture2D(grain,lane*.47+.21*st.yx).r;
    float threads=texture2D(grain,lane*1.9-.33*st).g;
    float rift=smoothstep(.41,.65,.6*threads+.4*cloud)*exp(-22.*abs(lat+.07*flow.y-.015));
    float band=exp(-7.4*abs(lat+.11*flow.x))*(.35+.65*smoothstep(.30,.62,cloud))*(1.-.80*rift);
    // Whole numbers of tiles round the axis close the seam at either side.
    float comb=textureLod(grain,vec2(turn*23.,depth*.19-.11*seconds),max(0.,log2(936.*px))).g;
    float hair=textureLod(grain,vec2(turn*61.+.012*comb,depth*.27-.19*seconds),max(0.,log2(2483.*px))).r;
    float drawn=max(0.,.55*comb+.75*hair-.42);
    vec3 lit=vec3(.40,.62,1.)*band*(.045+1.5*drawn*drawn)*mix(.25,1.,transit);
    return sky*(.88+.30*band)+lit*smoothstep(0.,.085,r);
  }
`

// Vigilant's own sky. It fills the pixels that solid objects leave empty, for
// the outside camera and for both feeds, from one direction per pixel. Every
// place has its own program, compiled on the first visit.
const views={
  earth:[earth,'lowOrbit(ray)'],
  moon:[lunar,'lunarPass(ray)'],
  rings:[ringed,'ringedWorld(ray)'],
  belt:[belt,'beltSky(ray)'],
  deep:[deep,'nebula(ray)'],
  warp:[warp+transitLane,'transitSky(ray)'],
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
  uniform bool cloudBanks;
  // Adjacent rays sample different depths. Integrate the interleaved banks
  // in linear light before the film curve. Nine bilinear reads cover 5 x 5
  // samples. Only the distant sky is in this buffer, never the ship or HUD.
  vec3 gatherBanks(vec2 uv){
    vec2 dx=vec2(1.34/skySize.x,0.),dy=vec2(0.,1.34/skySize.y);
    vec3 middle=texture2D(skyLayer,uv).rgb;
    vec3 axes=texture2D(skyLayer,uv-dx).rgb+texture2D(skyLayer,uv+dx).rgb
      +texture2D(skyLayer,uv-dy).rgb+texture2D(skyLayer,uv+dy).rgb;
    vec3 corners=texture2D(skyLayer,uv-dx-dy).rgb+texture2D(skyLayer,uv+dx-dy).rgb
      +texture2D(skyLayer,uv-dx+dy).rgb+texture2D(skyLayer,uv+dx+dy).rgb;
    return .16*middle+.12*axes+.09*corners;
  }
  varying vec2 sensorUV;
  vec4 tap(vec2 uv,float weight){
    vec3 c=texture2D(skyLayer,uv).rgb;
    return vec4(c/(1.+max(c.r,max(c.g,c.b))),1.)*weight;
  }
  // Five reads of a Catmull-Rom filter. It holds cloud edges and bedding
  // lines next to a hull that is drawn at the full resolution.
  void main(){
    if(cloudBanks){
      gl_FragColor=vec4(gatherBanks(sensorUV),1.);
      ${output}
      return;
    }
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

// Fixed stars, the nearer stars of the galactic plane, then motes in metres
// that drift past at the belt, the rings and in the nebula. On a desktop the
// plane also carries its unresolved star cloud, thickest towards the core, and
// a handful of open clusters. A phone keeps the short catalogue.
const fieldCount=17000,armCount=15000,moteCount=1150
const cloudCount=34000,clusterSizes=[96,54,120,40,72,64,150,48,88,110]
function starGeometry(rich){
  const random=randomSequence(0x3b9ac1)
  const cloud=rich?cloudCount:0,clustered=rich?clusterSizes.reduce((sum,size)=>sum+size,0):0
  const fixed=fieldCount+armCount+cloud+clustered,count=fixed+moteCount
  const positions=new Float32Array(count*3),stars=new Float32Array(count*3)
  const pole=new Vector3(-.298,.727,.618).normalize()
  const east=new Vector3(1,0,0).cross(pole).normalize(),north=new Vector3().crossVectors(pole,east)
  const d=new Vector3()
  // The first three groups are drawn from the sequence in their old order, so
  // every star of the short catalogue keeps its place. Motes go last in the
  // buffer, where the draw range can leave them out.
  for(let i=0;i<fieldCount+armCount+moteCount;i++){
    const y=2*random()-1,r=Math.sqrt(1-y*y),a=random()*2*Math.PI
    const mote=i>=fieldCount+armCount,at=mote?i+cloud+clustered:i
    if(i<fieldCount)d.set(r*Math.cos(a),y,r*Math.sin(a))
    else if(!mote){
      d.copy(east).multiplyScalar(Math.cos(a)).addScaledVector(north,Math.sin(a)).addScaledVector(pole,y*random()*.40).normalize()
    }else{
      const radial=42+random()*415
      d.set(radial*Math.cos(a),radial*Math.sin(a),432*y)
    }
    d.toArray(positions,at*3)
    stars[at*3]=mote?random()**2:random()**5
    stars[at*3+1]=mote?random():random()**2.2
    stars[at*3+2]=mote?2:i<fieldCount?0:1
  }
  let next=fieldCount+armCount
  const put=(power,hue,kind)=>{
    d.toArray(positions,next*3)
    stars[next*3]=power
    stars[next*3+1]=hue
    stars[next*3+2]=kind
    next++
  }
  if(rich){
    // Old yellow-white stars too faint to count singly. The disc is thin and
    // swells into the bulge round the core.
    const core=new Vector3(.856,-.082,.510).normalize()
    const a0=Math.atan2(core.dot(north),core.dot(east))
    for(let i=0;i<cloud;i++){
      let turn
      do{turn=(2*random()-1)*Math.PI}while(random()>.30+.70*Math.exp(-((turn/1.15)**2)))
      const lat=(random()+random()+random()-1.5)*(.075+.10*Math.exp(-((turn/.55)**2)))
      d.copy(east).multiplyScalar(Math.cos(a0+turn)).addScaledVector(north,Math.sin(a0+turn)).addScaledVector(pole,lat).normalize()
      put(random()**3,.22+.62*random(),3)
    }
    // Open clusters lie near the plane. The last is the young one inside the
    // cavity ahead of the deep-space leg, whose light is wearing the column away.
    const centre=new Vector3(),t1=new Vector3(),t2=new Vector3()
    clusterSizes.forEach((size,k)=>{
      const young=k===clusterSizes.length-1
      if(young){
        centre.set(-.3400,-.0350,-.9398).addScaledVector(t1.set(.9403,0,-.3402),.055)
          .addScaledVector(t2.set(-.0119,.9994,-.0329),.085).normalize()
      }else{
        const a=random()*2*Math.PI
        centre.copy(east).multiplyScalar(Math.cos(a)).addScaledVector(north,Math.sin(a))
          .addScaledVector(pole,(random()-.5)*.36).normalize()
      }
      const spread=young?.024:.010+.022*random(),giants=young?0:.04+.07*random()
      t1.crossVectors(centre,pole).normalize()
      t2.crossVectors(centre,t1)
      for(let i=0;i<size;i++){
        // Most of a cluster sits in its core. A few members stray well out.
        const u=(random()+random()+random()-1.5)*spread*(random()<.2?2.6:1)
        const v=(random()+random()+random()-1.5)*spread*(random()<.2?2.6:1)
        d.copy(centre).addScaledVector(t1,u).addScaledVector(t2,v).normalize()
        put(.04+.80*random()**2.6,random()<giants?.96:.40*random()**2,4)
      }
    })
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new BufferAttribute(positions,3))
  geometry.setAttribute('star',new BufferAttribute(stars,3))
  geometry.userData.fixed=fixed
  return geometry
}
// star.z names the population: 0 field, 1 plane, 2 mote, 3 star cloud, 4 cluster.
const starVertex=`
  ${ringPlane}
  uniform vec3 travel;
  attribute vec3 star;
  uniform mat3 bodyToWorld;
  uniform sampler2D grain;
  uniform float scale,luminosity,seconds,limbGlow;
  uniform vec4 primaryMask,secondaryMask;
  uniform bool ringsOn;
  varying vec3 vLight;
  // The plane, the core and the dust lane of the painted band in universe.js.
  const vec3 starPole=vec3(-.298,.727,.618);
  const vec3 starCore=vec3(.856,-.082,.510);
  const vec3 starSide=vec3(.4215,.6810,-.5979);
  void main(){
    if(star.z>1.5&&star.z<2.5){
      vec3 mote=position;
      float track=mod(mote.z-travel.z+432.+seconds*(23.7+8.5*star.y),864.)-432.;
      mote.xy=mod(mote.xy-travel.xy+480.,960.)-480.;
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
    // A few cool giants burn orange among the white.
    hue=mix(hue,vec3(1.,.62,.38),smoothstep(.90,1.,star.y));
    float gain=1.,size=3.2+3.3*power;
    if(star.z>.5&&star.z<3.5){
      // Stars of the plane stand behind its dust. The lane dims them and lets
      // the red ones through, and the faint cloud gathers where the painted
      // band is bright, so points and glow make one structure.
      float lat=dot(ray,starPole);
      vec2 st=vec2(dot(ray,starCore),dot(ray,starSide));
      vec2 flow=textureLod(grain,st*.61+lat*.43,0.).rg-.5;
      vec2 lane=vec2(dot(st,vec2(.82,.57)),lat*2.6)+.16*flow;
      float cloud=textureLod(grain,lane*.47+.21*st.yx,0.).r;
      float threads=textureLod(grain,lane*1.9-.33*st,0.).g;
      float rift=smoothstep(.41,.65,.6*threads+.4*cloud)*exp(-22.*abs(lat+.07*flow.y-.015));
      hue*=mix(vec3(1.),vec3(1.,.74,.50),.85*rift);
      if(star.z>2.5){
        float knots=textureLod(grain,st*5.7+lat*3.1+.2*flow,0.).r;
        float crowd=smoothstep(.30,.60,.62*cloud+.38*knots);
        // Too small to hold still on the bridge displays, so it is left out there.
        gain=.60*(.18+.82*crowd)*(1.-.93*rift)*smoothstep(.50,.90,scale);
        size=2.5+1.6*power;
      }else{
        gain=.45*(1.-.80*rift);
        size-=.7;
      }
    }
    vLight=hue*(.040+.40*power+.66*pow(power,8.))*through*luminosity*gain;
    gl_PointSize=scale*size;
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

export function makeCosmos(scene,grain,sunAxis,bodyToWorld=new Matrix3(),track,limit=4096,refresh=()=>{}){
  const coarse=typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches
  const uniforms={
    travel:{value:new Vector3()},flightPosition:{value:track?.displacement||new Vector3()},
    groundAxes:{value:track?.groundAxes||new Matrix3()},giantStart:{value:bodies.giant.axis},
    bodyToWorld:{value:bodyToWorld},grain:{value:grain},sunAxis:{value:sunAxis},
    seconds:{value:0},fine:{value:false},detail:{value:1},relay:{value:0},transit:{value:1},wake:{value:0},
    regolithDetail:{value:null},hasCrater:{value:false},starNursery:{value:null},hasReef:{value:false},
    coastMap:{value:null},lowerStorm:{value:null},upperStorm:{value:null},hasCoast:{value:false},hasStorm:{value:false},
    widePass:{value:null},nearPass:{value:null},hasSurvey:{value:false},
    terrain:{value:grain},weather:{value:grain},hasMaps:{value:false},globe:{value:passes.earth.frame},
    planetAxis:{value:bodies.earth.axis},planetRadius:{value:bodies.earth.radius},cities:{value:null},dusk:{value:false},
    moonAxis:{value:bodies.moon.axis},moonRadius:{value:bodies.moon.radius},regolith:{value:null},
    giantAxis:{value:bodies.giant.axis},giantRadius:{value:bodies.giant.radius},ringPole:{value:bodies.ringPole},
    cloudBelts:{value:null},iceShell:{value:null},hasRingSurvey:{value:false},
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
  const stars=new Points(starGeometry(!coarse),new ShaderMaterial({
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
    const banks=current==='atmosphere'||current==='jovian'
    const ratio=Math.min(1,Math.sqrt(budget/Math.max(1,size.x*size.y)))
    if(!marched.has(current)||(!banks&&ratio>=.96)){
      if(layer&&layer.width>1)layer.setSize(1,1)
      return
    }
    if(!layer){
      layer=new WebGLRenderTarget(1,1,{type:hdr?HalfFloatType:UnsignedByteType,depthBuffer:false})
      layer.texture.name='Vigilant / marched sky'
      resolve=new ShaderMaterial({
        name:'Vigilant sky layer',depthWrite:false,vertexShader,fragmentShader:resolveShader,
        uniforms:{bodyToWorld:uniforms.bodyToWorld,skyLayer:{value:layer.texture},cloudBanks:{value:false},skySize:{value:new Vector2(1,1)}}
      })
    }
    layer.setSize(Math.ceil(size.x*ratio),Math.ceil(size.y*ratio))
    resolve.uniforms.cloudBanks.value=banks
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
  const images=regions(uniforms,coarse||limit<4096,refresh)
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
      if(track)track.height=terrainHeight(map,uniforms.sites.value)
    }
    if(name==='moon')uniforms.regolith.value??=maps.take('regolith')
    if(name==='rings')uniforms.divisions.value??=maps.take('divisions')
    if(name==='dock')uniforms.cities.value??=maps.take('cities')
    if(name==='atmosphere'||name==='jovian'||name==='deep')uniforms.vapour.value??=maps.take('vapour')
  }
  return {
    prepareWeather,
    selectRegion:images.select,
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
      const orbit=track?.env===name&&track.body?track:null
      const home=name==='earth'||name==='dock'
      const body=name==='moon'?orbit?.secondary||bodies.earthrise:
        home&&orbit?orbit.primary:name==='dock'?bodies.dusk:bodies.earth
      const moon=name==='moon'&&orbit?orbit.primary:bodies.moon
      const giant=name==='rings'&&orbit?orbit.primary:bodies.giant
      const ice=name==='rings'&&orbit?orbit.secondary:bodies.ice
      uniforms.moonAxis.value=moon.axis
      uniforms.moonRadius.value=moon.radius
      uniforms.giantAxis.value=giant.axis
      uniforms.giantRadius.value=giant.radius
      uniforms.iceAxis.value=ice.axis
      uniforms.iceRadius.value=ice.radius
      uniforms.planetAxis.value=body.axis
      uniforms.planetRadius.value=body.radius
      uniforms.globe.value=home&&orbit?orbit.frame:name==='dock'?passes.dock.frame:name==='moon'?farHome:passes.earth.frame
      uniforms.dusk.value=name==='dock'
      uniforms.seconds.value=track?.free||orbit?track.time:seconds
      uniforms.detail.value=display||coarse&&!high?0:high?2:1
      uniforms.fine.value=high&&!display
      uniforms.relay.value=display?rolled[name]||0:0
      uniforms.ringsOn.value=name==='rings'
      uniforms.luminosity.value=worlds[name]?.stars||0
      // The panoramic display magnifies each texel from the forward chairs.
      uniforms.scale.value=bridge?(high?.66:.54):display?.82:pixelScale
      const globeBelow=home
      mask(uniforms.primaryMask.value,globeBelow?body:name==='moon'?moon:name==='rings'?giant:null)
      mask(uniforms.secondaryMask.value,name==='moon'?body:name==='rings'?ice:null)
      uniforms.limbGlow.value=globeBelow?.052*body.radius*body.radius:.0005
      stars.visible=!section&&!landed&&uniforms.luminosity.value>0
      const motes=name==='deep'||name==='rings'||name==='belt'
      // Wrap in double precision before the GPU receives the offsets.
      // At 0.25c an unwrapped float loses metre precision in a fraction of a second.
      if(motes&&track){
        const {x,y,z}=track.offset
        uniforms.travel.value.set(x%960,y%960,z%864)
      }
      stars.geometry.setDrawRange(0,stars.geometry.userData.fixed+(motes?moteCount:0))
    },
    resize(pixelHeight){pixelScale=Math.min(2.1,Math.max(.95,pixelHeight/980))},
    dispose(){
      disposed=true
      maps.dispose()
      scene.remove(sky,stars)
      releaseMaps()
      layer?.dispose()
      resolve?.dispose()
      images.dispose()
      for(const id of ['badlands','regolith','divisions','vapour','cities'])uniforms[id].value?.dispose()
      for(const material of programs.values())material.dispose()
      geometry.dispose()
      stars.geometry.dispose()
      stars.material.dispose()
    }
  }
}
