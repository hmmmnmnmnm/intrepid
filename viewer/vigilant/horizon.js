import {Color,LinearSRGBColorSpace} from 'three'
import {worlds} from './worlds.js'

// Caldera 09 at dusk. The sun stands over the port quarter. Three ridges
// close the basin, and the relay road that leaves the yard climbs the nearest.
const flatSun=worlds.berth.sun.clone().setY(0).normalize()
// Starboard and aft of the berth, left of the ship from the landed camera.
const road=[.9007,.4344]

// The sky and the far ground use one colour for the air along each bearing.
// Without it the edge of the plain would show as a straight line.
const duskAir=`
  vec3 duskAir(vec2 b){
    float toward=clamp(.5+.5*dot(b,vec2(${flatSun.x.toFixed(5)},${flatSun.z.toFixed(5)})),0.,1.);
    return vec3(.030,.033,.055)+vec3(.030,.014,.011)*toward+vec3(.37,.150,.056)*pow(toward,6.);
  }
`

export const caldera=duskAir+`
  float ridge(vec2 b,float k){
    float broad=texture2D(grain,b*(.19+.071*k)+.23*k).r;
    float spur=texture2D(grain,b*(.97+.31*k)+.61*k).g;
    float crest=texture2D(grain,b*(4.9+1.7*k)).r;
    return -.030+.026*k+(.155+.030*k)*broad+.040*(spur-.5)+.0085*(crest-.5);
  }
  float segment(vec2 p,vec2 a,vec2 b,out float along){
    vec2 d=b-a;
    along=clamp(dot(p-a,d)/dot(d,d),0.,1.);
    return length(p-a-d*along);
  }

  vec3 calderaSky(vec3 ray){
    float pixel=max(.00002,max(length(dFdx(ray)),length(dFdy(ray))));
    vec2 b=ray.xz/max(.0001,length(ray.xz));
    float up=max(0.,ray.y),toward=clamp(.5+.5*dot(b,vec2(${flatSun.x.toFixed(5)},${flatSun.z.toFixed(5)})),0.,1.);
    vec3 air=duskAir(b);
    vec3 sky=mix(air*vec3(1.30,1.16,1.10),vec3(.030,.043,.092)+vec3(.13,.052,.030)*pow(toward,4.),smoothstep(0.,.20,up));
    sky=mix(sky,vec3(.0055,.0118,.040),smoothstep(.10,.80,up));
    sky+=vec3(.95,.335,.095)*pow(toward,15.)*exp(-7.5*abs(up-.06));
    float solar=length(ray-sunAxis);
    sky+=vec3(1.,.50,.20)*(.34*exp(-solar*5.5)+1.5*exp(-solar*34.))+vec3(1.,.66,.36)*17.*(1.-smoothstep(.0052-pixel,.0056+pixel,solar));

    // The first stars, high and away from the sun.
    vec3 lattice=ray*88.,cell=floor(lattice);
    float seed=fract(sin(dot(cell,vec3(12.99,78.23,37.72)))*43758.55);
    vec3 within=fract(lattice)-.5;
    sky+=vec3(.62,.72,.95)*step(.9835,seed)*(seed-.9835)*26.*smoothstep(.34,.82,up)*(1.-.8*toward)*exp(-dot(within,within)*95.);

    // Long rolls of cloud burn along their lower edges on the sunward side.
    vec2 p=ray.xz/(up+.085);
    vec2 wind=mat2(.94,.34,-.34,.94)*p;
    vec2 roll=texture2D(grain,wind*vec2(.021,.079)+vec2(.00041*seconds,0.)).rg;
    float shred=texture2D(grain,wind*vec2(.117,.33)+.33*roll).g;
    float fleece=texture2D(grain,wind*vec2(.61,1.07)+.5*shred).r;
    float mass=.62*roll.r+.27*shred+.16*fleece;
    float cloud=smoothstep(.475,.66,mass)*smoothstep(.012,.13,up);
    float belly=smoothstep(.46,.56,mass)*(1.-smoothstep(.56,.70,mass));
    vec3 shaded=mix(vec3(.024,.028,.049),vec3(.105,.062,.066),toward);
    vec3 burning=vec3(1.05,.365,.135)*pow(toward,3.2)+vec3(.120,.062,.072);
    sky=mix(sky,shaded+burning*belly*(.45+.9*fleece),cloud*.86);

    // Each ridge has its own colour of air. Faces turned to the sun keep a
    // last band of warm light while the gullies between them have lost it.
    vec2 side=vec2(-b.y,b.x);
    float spin=sign(dot(side,vec2(${flatSun.x.toFixed(5)},${flatSun.z.toFixed(5)})));
    for(int i=2;i>=0;i--){
      float k=float(i);
      float top=ridge(b,k);
      float beyond=ridge(normalize(b+side*spin*.011),k);
      float under=top-ray.y;
      float gully=texture2D(grain,b*(8.3+2.1*k)+vec2(.9,1.7)*under+.17*k).g-.5;
      float scar=texture2D(grain,vec2(dot(b,vec2(27.,19.)),ray.y*(13.+4.*k))).r-.5;
      float facing=clamp(.50+(top-beyond)*58.+1.7*gully+.9*scar,0.,1.);
      vec3 rock=mix(vec3(.0125,.0120,.0175),vec3(.030,.026,.030),.5+gully);
      rock+=vec3(.250,.088,.034)*facing*facing*(1.-.84*smoothstep(0.,.10,under))*(.22+.78*pow(1.-toward,.7));
      rock=mix(rock,air,.24+.22*k+.34*exp(-max(0.,ray.y)*46.));
      sky=mix(sky,rock,smoothstep(-pixel,pixel,under));
    }
    // Dust and scree soften the foot of the cliffs. Break up the long
    // horizontal gap between the ash plain and the distant ridge.
    float foot=texture2D(grain,b*3.4).r-.5;
    float drift=texture2D(grain,b*14.+ray.y*5.).g-.5;
    float low=ray.y-.041*foot-.017*drift;
    sky=mix(air,sky,smoothstep(-.026,.053,low));
    float haze=exp(-abs(low-.009)*39.);
    sky+=haze*(.16+.29*drift)*air;

    // The relay road. Lamps at even intervals give the climb its length.
    vec2 heading=vec2(${road[0]},${road[1]});
    float ahead=dot(b,heading);
    if(ahead>.94&&ray.y>-.002&&ray.y<.17){
      vec2 q=vec2(dot(b,vec2(-heading.y,heading.x)),ray.y);
      vec2 head=normalize(heading+vec2(-heading.y,heading.x)*.021);
      float crown=ridge(head,0.);
      vec2 turn0=vec2(-.118,.0015),turn1=vec2(.010,.17*crown),turn2=vec2(-.066,.40*crown),turn3=vec2(.046,.66*crown),turn4=vec2(.021,.985*crown);
      float lamps=0.,bed=0.,s;
      for(int i=0;i<4;i++){
        vec2 a=i==0?turn0:i==1?turn1:i==2?turn2:turn3;
        vec2 c=i==0?turn1:i==1?turn2:i==2?turn3:turn4;
        float d=segment(q,a,c,s);
        bed=max(bed,1.-smoothstep(.00022,.00060+pixel,d));
        float count=i==0?13.:i==1?8.:i==2?9.:4.;
        float gap=length(c-a)/count;
        vec2 near0=a+(c-a)*(floor(s*count)+.5)/count+vec2(0.,.0006);
        float r=length(q-near0)/max(.00034,pixel*.75);
        lamps+=exp(-r*r)*min(1.,gap/.004);
      }
      sky+=vec3(.022,.017,.015)*bed+vec3(1.35,.80,.36)*lamps*.55;
      // Lattice relay on the crest, with a slow red lamp.
      float mast=clamp((.00034-abs(q.x-.021))/pixel+.5,0.,1.)*step(.96*crown,q.y)*(1.-step(crown+.0265,q.y))*min(1.,.00068/pixel);
      sky=mix(sky,vec3(.020,.019,.024),.82*mast);
      vec2 tip=vec2(.021,crown+.0268);
      float r=length(q-tip)/max(.00045,pixel);
      sky+=vec3(1.7,.13,.06)*exp(-r*r)*(.18+.82*smoothstep(.35,.95,sin(seconds*1.6)));
    }
    // A second red lamp ahead of the bow marks the departure lane.
    vec2 lane=vec2(-.2798,-.9601);
    if(dot(b,lane)>.995){
      float crown=ridge(lane,1.);
      vec2 q=vec2(dot(b,vec2(-lane.y,lane.x)),ray.y-crown-.006);
      float r=length(q)/max(.00048,pixel);
      sky+=vec3(1.6,.13,.06)*exp(-r*r)*(.15+.85*smoothstep(.35,.95,sin(seconds*1.6+2.1)));
    }
    return sky;
  }
`

// Same curve the renderer applies to lit surfaces. Scene fog is added after
// tone mapping, so its colour has to arrive already mapped.
function developed([r,g,b]){
  const x=1/.6
  const fit=v=>(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081)
  const a=fit(x*(.59719*r+.35458*g+.04823*b)),c=fit(x*(.07600*r+.90834*g+.01566*b)),d=fit(x*(.02840*r+.13383*g+.83777*b))
  const unit=v=>Math.min(1,Math.max(0,v))
  return [unit(1.60475*a-.53108*c-.07367*d),unit(-.10208*a+1.10813*c-.00605*d),unit(-.00327*a-.07276*c+1.07602*d)]
}
export const calderaFog=()=>new Color().setRGB(...developed(worlds.berth.fog),LinearSRGBColorSpace)

// Poured slab inside the yard. Wind-blown ash, a graded road and raked relief
// outside it, out to the foot of the ridge.
export function dressPlain(material,grain){
  material.fog=false
  material.customProgramCacheKey=()=>'caldera-plain'
  material.onBeforeCompile=shader=>{
    shader.uniforms.plainGrain={value:grain}
    shader.vertexShader='varying vec3 plainPoint;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      plainPoint=(modelMatrix*vec4(transformed,1.)).xyz;
    `)
    shader.fragmentShader='varying vec3 plainPoint;\nuniform sampler2D plainGrain;\n'+duskAir+shader.fragmentShader
      .replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 plainAt=plainPoint.xz-vec2(0.,53.);
      vec2 plainEdge=abs(plainAt)-vec2(98.,116.);
      float beyond=length(max(plainEdge,0.))+min(max(plainEdge.x,plainEdge.y),0.);
      vec2 plainLay=texture2D(plainGrain,plainPoint.xz*.0093).rg-.5;
      vec2 plainGrit=texture2D(plainGrain,plainPoint.xz*.121).rg-.5;
      vec2 plainFine=texture2D(plainGrain,plainPoint.xz*1.37).rg-.5;
      float wild=smoothstep(-7.,13.,beyond+36.*plainLay.x+6.*plainGrit.x);
      vec3 ash=mix(vec3(.043,.039,.042),vec3(.158,.122,.100),smoothstep(-.11,.15,plainLay.y+.45*plainGrit.x));
      ash*=.82+.90*plainGrit.y+.55*plainFine.x;
      // The graded road leaves by the starboard gate and bears on the relay.
      vec2 gate=plainAt-vec2(88.,18.);
      float run=dot(gate,vec2(${road[0]},${road[1]}));
      float aside=dot(gate,vec2(-${road[1]},${road[0]}))+7.*sin(run*.013);
      float graded=smoothstep(-4.,9.,run)*(1.-smoothstep(3.1,4.3+.9*plainGrit.x,abs(aside)));
      vec3 bed=vec3(.135,.118,.108)*(.9+.7*plainGrit.x+.4*plainFine.y);
      bed*=1.-.36*exp(-9.*abs(abs(aside)-1.25));
      diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.86,.84,.83),mix(ash,bed,.86*graded),max(wild,graded*.9));
      `)
      .replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec2 heave=(plainLay*.55+plainGrit*.62)*(1.-.75*graded)+plainFine*.30;
      normal=normalize(normal+mat3(viewMatrix)*vec3(heave.x,0.,heave.y)*wild*.42);
      `)
      .replace('#include <tonemapping_fragment>',`
      vec2 plainAway=plainPoint.xz-cameraPosition.xz;
      float plainReach=length(vViewPosition)*.00235;
      gl_FragColor.rgb=mix(duskAir(plainAway/max(.01,length(plainAway))),gl_FragColor.rgb,exp(-plainReach*plainReach));
      #include <tonemapping_fragment>
      `)
  }
  material.needsUpdate=true
}
