import {DoubleSide,InstancedBufferAttribute,InstancedBufferGeometry,Float32BufferAttribute,Mesh,ShaderMaterial,Vector3} from 'three'
import {randomSequence} from '../stage/textures.js'
import {exteriorLayer} from '../stage/worlds.js'

// Air close enough to pass in front of the ship. The marched banks can only
// fill the pixels behind her, so this carries the weather across her
// shoulder and shows what she does to it. One instanced draw holds three
// kinds of thing, all in metres and all moving with the place's own axes:
//
//   veils   torn vapour, gas or valley dust drifting aft past her
//   eddies  shed at the transom and along the chines, spinning down astern
//   spray   fast shreds close to the hull, which trace the stream round it
//
// Air parts round the hull and closes behind it, so nothing is drawn through
// the plating. None of it exists in vacuum.
const places={
  // colour in sun, colour in shade, opacity, speed aft, low and high limits
  // of the veils, then the share of that opacity given to eddies and spray
  atmosphere:{sun:[.99,.975,.94],shade:[.49,.60,.76],strength:.225,speed:84,low:-44,high:50,reach:1,wake:.50,spray:.55},
  jovian:{sun:[1.12,.70,.34],shade:[.42,.185,.085],strength:.255,speed:104,low:-52,high:44,reach:1.2,wake:.55,spray:.50},
  rocky:{sun:[.74,.42,.235],shade:[.30,.160,.115],strength:.135,speed:61,low:-64,high:-17,reach:1.5,wake:.45,spray:1.1}
}
const vertexShader=`
  uniform vec3 travel;
  attribute vec4 drift,shed;
  uniform mat3 bodyToWorld;
  uniform vec3 sunward;
  uniform float seconds,speed,low,high,reach;
  varying vec2 corner,cloudUV;
  varying vec3 spot,beam;
  varying vec4 trait;

  // Each stream tube keeps its area as it opens round the hull, as it does
  // round any slender body. Air on her centreline is lifted just clear of the
  // deck, air further out is hardly moved, and all of it closes in her wake.
  vec3 part(vec3 p){
    float open=smoothstep(-46.,8.,p.z)*(1.-smoothstep(84.,150.,p.z));
    vec2 h=vec2(p.x/25.,(p.y-.7)/7.5);
    float r2=dot(h,h);
    if(r2<.0009){h=vec2(0.,.03);r2=.0009;}
    h*=sqrt(1.+1.45*open/r2);
    return vec3(h.x*25.,.7+h.y*7.5,p.z);
  }

  void main(){
    float kind=shed.x,seed=drift.w,other=fract(seed*7.31+.17);
    vec3 flow=vec3(0.,0.,1.)*bodyToWorld;
    vec3 centre,axis=flow;
    float shown=1.,age=0.,whirl=0.,track=0.;
    if(kind<.5){
      track=mod(drift.z-travel.z+seconds*speed*(.82+.36*other)+215.,430.)-215.;
      centre=part(vec3(drift.x-travel.x,mix(low,high,drift.y)-travel.y,track)*bodyToWorld+vec3(0.,0.,48.));
      shown=1.-smoothstep(150.,212.,abs(track));
    }else if(kind<1.5){
      // Born against the hull and slow at first, then carried off at the
      // speed of the stream while it swells and winds itself up.
      age=fract(seconds/shed.z+shed.y);
      float side=step(16.5,abs(drift.x))*sign(drift.x);
      centre=drift.xyz+flow*(speed*shed.z*age*(.42+.58*age));
      centre+=vec3(side*(2.+5.*other)+2.6*sin(seed*40.+seconds*1.7),(1.5+3.5*other)*cos(other*31.+seconds*1.3),0.)*age;
      shown=smoothstep(0.,.09,age)*(1.-age)*(1.-age);
      whirl=(other>.5?1.:-1.)*(3.+4.*seed)*shed.z*age;
    }else{
      track=mod(drift.z-travel.z+seconds*speed*(.96+.16*other)+130.,260.)-130.;
      vec3 home=vec3(drift.x-travel.x,drift.y-travel.y,track)*bodyToWorld+vec3(0.,.7,48.);
      centre=part(home);
      axis=normalize(part(home+flow*2.)-centre);
      shown=1.-smoothstep(96.,130.,abs(track));
    }
    vec3 toEye=cameraPosition-centre;
    float range=length(toEye);
    vec3 view=toEye/max(.01,range);
    // Long streaks seen from the side shrink to round puffs seen end-on.
    vec3 run=axis-view*dot(axis,view);
    float slant=length(run);
    run=slant>.001?run/slant:normalize(cross(view,vec3(.31,.95,.07)));
    vec3 across=normalize(cross(run,view));
    float wide,span;
    if(kind<.5){
      wide=(5.5+14.*seed)*reach;
      span=wide*mix(1.15,1.5+2.8*other,slant);
      cloudUV=vec2(position.x*.21,position.y*.21*span/wide)+vec2(seed*5.17,other*3.9-.011*seconds);
      shown*=smoothstep(13.,58.,range);
    }else if(kind<1.5){
      wide=shed.w*(1.+4.2*age);
      span=wide*(1.+.5*slant);
      cloudUV=vec2(seed*5.17,other*3.9);
      shown*=smoothstep(9.,34.,range);
    }else{
      wide=shed.w;
      span=max(wide,shed.z*slant);
      cloudUV=vec2(seed*5.17,other*3.9);
      shown*=smoothstep(7.,24.,range);
    }
    spot=centre+across*position.x*wide+run*position.y*span;
    corner=position.xy;
    // The sun in the sprite's own frame: across it, along it and towards the eye.
    vec3 sun=sunward*bodyToWorld;
    beam=vec3(dot(sun,across),dot(sun,run),dot(sun,view));
    trait=vec4(kind,shown,age,whirl);
    gl_Position=projectionMatrix*viewMatrix*vec4(spot,1.);
  }
`
const fragmentShader=`
  uniform sampler2D grain;
  uniform vec3 lit,shaded;
  uniform float strength,wake,spray;
  varying vec2 corner,cloudUV;
  varying vec3 spot,beam;
  varying vec4 trait;
  void main(){
    float edge=1.-dot(corner,corner);
    if(edge<=0.||trait.y<=.002)discard;
    // Thin out at the plating instead of cutting a straight line across it.
    float wide=min(9.2+.27*spot.z,22.)-.21*max(0.,spot.z-72.);
    float clear=max(max(abs(spot.x)-wide,abs(spot.y-.8)-5.),max(-spot.z,spot.z-96.));
    float density,light;
    if(trait.x<.5){
      vec2 swirl=texture2D(grain,cloudUV).rg;
      float tear=texture2D(grain,cloudUV*vec2(2.7,1.9)+.035*swirl).g;
      float fibre=texture2D(grain,cloudUV*vec2(7.9,3.1)+.013*tear).r;
      float body=.52*swirl.x+.32*tear+.18*fibre;
      // The same vapour one step nearer the sun. Where it thins that way this
      // face is lit, and where it thickens the veil stands in its own shade.
      vec2 sunStep=beam.xy*.05;
      float sunSide=.52*texture2D(grain,cloudUV+sunStep).r
        +.32*texture2D(grain,(cloudUV+sunStep)*vec2(2.7,1.9)+.035*swirl).g+.18*fibre;
      vec2 lean=corner+beam.xy*.22;
      float relief=body-sunSide+.15*(edge-1.+dot(lean,lean));
      float mass=smoothstep(.40,.72,body+.15*(edge-.45))*smoothstep(0.,.55,edge);
      density=mass*smoothstep(.1,6.5,clear)*trait.y*strength;
      // Thin vapour between the eye and the sun glows at its torn edges.
      float backlit=max(0.,-beam.z);
      light=clamp(.50+3.2*relief+.26*beam.z+.5*(fibre-.5)+1.3*backlit*backlit*(1.-mass),0.,1.);
    }else if(trait.x<1.5){
      // The middle of an eddy has turned further than its rim, which winds
      // the vapour into arms. It tears apart as it ages.
      float r=sqrt(max(0.,1.-edge));
      float wind=trait.w*(1.-r)*(1.-r);
      float cs=cos(wind),sn=sin(wind);
      vec2 uv=vec2(cs*corner.x-sn*corner.y,sn*corner.x+cs*corner.y)*.17+cloudUV;
      vec2 curl=texture2D(grain,uv).rg;
      float shred=texture2D(grain,uv*2.9+.034*curl).g;
      float mass=smoothstep(.40+.24*trait.z,.74,.58*curl.x+.42*shred+.22*(edge-.5))*smoothstep(0.,.5,edge);
      density=mass*smoothstep(.2,3.4,clear)*trait.y*strength*wake;
      light=clamp(.52+.26*beam.z+.42*dot(corner,beam.xy)+.8*(shred-.5)+.5*max(0.,-beam.z)*(1.-mass),0.,1.);
    }else{
      float streak=texture2D(grain,cloudUV+corner*vec2(.04,.13)).r;
      density=edge*edge*(.45+1.1*streak)*smoothstep(.15,2.6,clear)*trait.y*min(.62,strength*spray);
      light=clamp(.60+.28*beam.z+.35*dot(corner,beam.xy)+.6*(streak-.5),0.,1.);
    }
    gl_FragColor=vec4(mix(shaded,lit,light),density);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function makeWeather(scene,grain,bodyToWorld,offset=new Vector3()){
  const coarse=typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches
  const random=randomSequence(0x61c93f)
  const veilCount=coarse?38:86,eddyCount=coarse?20:55,sprayCount=coarse?56:170
  const count=veilCount+eddyCount+sprayCount
  const drift=new Float32Array(count*4),shed=new Float32Array(count*4)
  let n=0
  for(let i=0;i<veilCount;i++,n++){
    // Most pass well clear. A third are drawn close to her track.
    const spread=i%3?150:58
    drift.set([(random()-.5)*2*spread,random(),(random()-.5)*430,random()],n*4)
  }
  for(let i=0;i<eddyCount;i++,n++){
    // birth point in the ship's own metres, then phase, life in seconds and
    // radius at birth. Three in five leave the transom, the rest the chines.
    if(i%5<3)drift.set([(random()-.5)*31,-3.4+8.4*random(),97.5+3*random(),random()],n*4)
    else{
      const z=36+58*random(),half=Math.min(9.2+.27*z,22)-.21*Math.max(0,z-72)
      drift.set([(i%2?1:-1)*(half+.9),.8+(random()-.5)*6,z,random()],n*4)
    }
    shed.set([1,random(),1.4+1.1*random(),.9+1.1*random()],n*4)
  }
  for(let i=0;i<sprayCount;i++,n++){
    // Within 62 m of her track and thickest along it, so some are always
    // being turned aside by the hull. Then half length and half width.
    drift.set([(random()+random()-1)*62,2+(random()+random()-1)*32,(random()-.5)*260,random()],n*4)
    shed.set([2,0,1.6+1.8*random(),.2+.3*random()],n*4)
  }
  const geometry=new InstancedBufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3))
  geometry.setIndex([0,1,2,2,1,3])
  geometry.setAttribute('drift',new InstancedBufferAttribute(drift,4))
  geometry.setAttribute('shed',new InstancedBufferAttribute(shed,4))
  geometry.instanceCount=count
  const uniforms={
    travel:{value:offset},bodyToWorld:{value:bodyToWorld},grain:{value:grain},seconds:{value:0},speed:{value:0},low:{value:0},high:{value:0},
    reach:{value:1},strength:{value:0},wake:{value:0},spray:{value:0},
    lit:{value:new Vector3()},shaded:{value:new Vector3()},sunward:{value:new Vector3(0,1,0)}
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
      for(const key of ['strength','speed','low','high','reach','wake','spray'])uniforms[key].value=p[key]
    },
    dispose(){scene.remove(veils);geometry.dispose();veils.material.dispose()}
  }
}
