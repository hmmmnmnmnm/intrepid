import {DoubleSide,InstancedBufferAttribute,InstancedBufferGeometry,Float32BufferAttribute,Mesh,ShaderMaterial,Vector3} from 'three'
import {randomSequence} from '../stage/textures.js'
import {exteriorLayer} from '../stage/worlds.js'

// Air close enough to pass in front of the ship. The marched banks can only
// fill the pixels behind her, so these veils carry the weather across her
// shoulder. One instanced draw serves cloud, gas and valley dust. They move
// with the place's own axes and stay out of vacuum.
const places={
  // colour in sun, colour in shade, opacity, speed aft, low and high limits
  atmosphere:{sun:[.99,.975,.94],shade:[.49,.60,.76],strength:.36,speed:84,low:-44,high:50,reach:1},
  jovian:{sun:[1.12,.70,.34],shade:[.42,.185,.085],strength:.40,speed:104,low:-52,high:44,reach:1.2},
  rocky:{sun:[.74,.42,.235],shade:[.30,.160,.115],strength:.17,speed:61,low:-64,high:-17,reach:1.5}
}
const vertexShader=`
  attribute vec4 drift;
  uniform mat3 bodyToWorld;
  uniform float seconds,speed,low,high,reach;
  varying vec2 corner,cloudUV;
  varying vec3 spot;
  varying float presence;
  void main(){
    float seed=drift.w,other=fract(seed*7.31+.17);
    float track=mod(drift.z+seconds*speed*(.82+.36*other)+215.,430.)-215.;
    vec3 centre=vec3(drift.x,mix(low,high,drift.y),track)*bodyToWorld+vec3(0.,0.,48.);
    vec3 toEye=cameraPosition-centre;
    float range=length(toEye);
    vec3 view=toEye/max(.01,range),flow=vec3(0.,0.,1.)*bodyToWorld;
    // Long streaks seen from the side shrink to round puffs seen end-on.
    vec3 run=flow-view*dot(flow,view);
    float slant=length(run);
    run=slant>.001?run/slant:normalize(cross(view,vec3(.31,.95,.07)));
    vec3 across=normalize(cross(run,view));
    float wide=(5.5+14.*seed)*reach;
    float span=wide*mix(1.15,1.5+2.8*other,slant);
    spot=centre+across*position.x*wide+run*position.y*span;
    corner=position.xy;
    cloudUV=vec2(position.x*.21,position.y*.21*span/wide)+vec2(seed*5.17,other*3.9-.011*seconds);
    presence=(1.-smoothstep(150.,212.,abs(track)))*smoothstep(13.,58.,range);
    gl_Position=projectionMatrix*viewMatrix*vec4(spot,1.);
  }
`
const fragmentShader=`
  uniform sampler2D grain;
  uniform vec3 lit,shaded;
  uniform vec3 sunward;
  uniform float strength;
  varying vec2 corner,cloudUV;
  varying vec3 spot;
  varying float presence;
  void main(){
    float edge=1.-dot(corner,corner);
    if(edge<=0.||presence<=.002)discard;
    vec2 swirl=texture2D(grain,cloudUV).rg;
    float tear=texture2D(grain,cloudUV*vec2(2.7,1.9)+.33*swirl).g;
    float fibre=texture2D(grain,cloudUV*vec2(7.9,3.1)+.24*tear).r;
    float body=.52*swirl.x+.32*tear+.18*fibre;
    float density=smoothstep(.40,.72,body+.15*(edge-.45))*smoothstep(0.,.55,edge);
    // Thin out at the plating instead of cutting a straight line across it.
    float wide=min(9.2+.27*spot.z,22.)-.21*max(0.,spot.z-72.);
    float clear=max(max(abs(spot.x)-wide,abs(spot.y-.8)-5.),max(-spot.z,spot.z-96.));
    density*=smoothstep(.1,6.5,clear)*presence;
    float light=clamp(.50+.42*dot(normalize(vec3(corner.x,corner.y,.35)),sunward)+1.15*(swirl.y-.5)+.7*(fibre-.5),0.,1.);
    gl_FragColor=vec4(mix(shaded,lit,light),density*strength);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function makeWeather(scene,grain,bodyToWorld){
  const coarse=typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches
  const random=randomSequence(0x61c93f),count=coarse?38:86
  const drift=new Float32Array(count*4)
  for(let i=0;i<count;i++){
    // Most pass well clear. A third are drawn close to her track.
    const spread=i%3?150:58
    drift.set([(random()-.5)*2*spread,random(),(random()-.5)*430,random()],i*4)
  }
  const geometry=new InstancedBufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3))
  geometry.setIndex([0,1,2,2,1,3])
  geometry.setAttribute('drift',new InstancedBufferAttribute(drift,4))
  geometry.instanceCount=count
  const uniforms={
    bodyToWorld:{value:bodyToWorld},grain:{value:grain},seconds:{value:0},speed:{value:0},low:{value:0},high:{value:0},
    reach:{value:1},strength:{value:0},lit:{value:new Vector3()},shaded:{value:new Vector3()},sunward:{value:new Vector3(0,1,0)}
  }
  const veils=new Mesh(geometry,new ShaderMaterial({
    name:'Passing weather',uniforms,vertexShader,fragmentShader,transparent:true,depthWrite:false,side:DoubleSide,forceSinglePass:true
  }))
  veils.name='Passing weather'
  veils.visible=veils.frustumCulled=false
  veils.raycast=()=>{}
  veils.layers.enable(exteriorLayer)
  scene.add(veils)
  let current=''
  return {
    // From a cabin only the two feeds look at the weather.
    update(place,seconds,sun,show,outside=true){
      const p=places[place]
      veils.visible=!!p&&show
      if(!veils.visible)return
      if(outside)veils.layers.enable(0)
      else veils.layers.disable(0)
      uniforms.seconds.value=seconds
      if(place===current)return
      current=place
      uniforms.lit.value.fromArray(p.sun)
      uniforms.shaded.value.fromArray(p.shade)
      uniforms.sunward.value.copy(sun)
      for(const key of ['strength','speed','low','high','reach'])uniforms[key].value=p[key]
    },
    dispose(){scene.remove(veils);geometry.dispose();veils.material.dispose()}
  }
}
