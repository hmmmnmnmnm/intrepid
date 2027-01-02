import {Color,LinearSRGBColorSpace} from 'three'
import {worlds} from './worlds.js'

// Caldera 09 at dusk. The sun stands over the port quarter. Three walls
// close the basin, and the relay road that leaves the yard climbs the nearest.
const flatSun=worlds.berth.sun.clone().setY(0).normalize()
const sx=flatSun.x.toFixed(5),sz=flatSun.z.toFixed(5)
// Starboard and aft of the berth, left of the ship from the landed camera.
const road=[.9007,.4344]

// The loop road outside the fence, in apron metres: a rounded rectangle that
// passes between two piers of the viaduct at each end. The ground shader
// paints it and port-city.js stands its lamps on the same kerb.
export const loop={x:0,z:53,hx:130,hz:158.6,r:50,half:3.6}
export function loopLamps(off=4.6){
  const {x,z,hx,hz,r}=loop,out=[],gx=(hx-r)/3,gz=(hz-r)/4
  for(const s of [-1,1]){
    for(let i=-4;i<=4;i++)out.push([x+s*(hx+off),z+i*gz])
    for(let i=-3;i<=3;i++)out.push([x+i*gx,z+s*(hz+off)])
    for(const t of [-1,1])for(const a of [Math.PI/6,Math.PI/3])out.push([x+s*(hx-r+(r+off)*Math.cos(a)),z+t*(hz-r+(r+off)*Math.sin(a))])
  }
  return out
}
// Working yards on the loop: centre, half width across, half depth along z,
// and the colour their floodlights leave on the ground.
export const yards=[
  {id:'freight',x:166,z:10,w:24,d:46,hue:[.170,.115,.060]},
  {id:'steam',x:60,z:246,w:34,d:20,hue:[.105,.125,.135]},
  {id:'tanks',x:-168,z:96,w:22,d:30,hue:[.160,.110,.058]},
  {id:'works',x:-170,z:-6,w:24,d:32,hue:[.170,.120,.065]},
  {id:'foundry',x:-96,z:-150,w:30,d:20,hue:[.200,.105,.045]},
  {id:'station',x:120,z:-146,w:26,d:16,hue:[.090,.115,.140]}
]

// The sky and the far ground use one colour for the air along each bearing.
// Without it the edge of the plain would show as a straight line.
export const duskAir=`
  vec3 duskAir(vec2 b){
    float toward=clamp(.5+.5*dot(b,vec2(${sx},${sz})),0.,1.);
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
  float calderaHash(float n){return fract(sin(n*12.9898)*43758.5453);}

  // Relief of one wall as distance towards the eye, then how far the scree
  // fan has buried it, then the chute on its own. Chutes wander a little on
  // the way down. Where they open, their fans stand proud of the spurs.
  vec3 wallRelief(vec2 b,float v,float k,float lod){
    vec2 q=b*(3.3+.9*k)*(1.+.04*v)+.37*k+.11;
    float chute=textureLod(grain,q,lod+1.8).r-.5;
    float rib=textureLod(grain,q*3.9+vec2(.13,-.29)*v+.21,lod+3.8).g-.5;
    float fan=smoothstep(.58,.80,v-.30*chute);
    return vec3(mix(chute+.36*rib,.08*rib-.55*chute,fan),fan,chute);
  }

  // One wall of the caldera. Lava beds stand as cliffs, the ash between them
  // lies back as slope, and both are cut by the same level planes with one
  // regional dip. The face normal is built from that: a flank turned to the
  // low sun lights, the spur beside it throws its shadow into the chute.
  vec3 wallFace(vec2 b,float y,float top,float k,float toward,float pixel){
    float lod=log2(256.*pixel);
    float under=max(0.,top-y),v=clamp(under/max(.02,top+.014),0.,1.);
    vec2 side=vec2(-b.y,b.x);
    vec2 sunSide=dot(side,vec2(${sx},${sz}))<0.?-side:side;
    vec3 here=wallRelief(b,v,k,lod);
    float sunny=wallRelief(normalize(b+sunSide*.0055),v,k,lod).x;
    float beyond=wallRelief(normalize(b+sunSide*.021),v,k,lod).x;
    float fan=here.y;

    float scale=19.+7.*k;
    float across=dot(b,vec2(.78,.62));
    float level=(y+.010*dot(b,vec2(.62,-.78))+.0035*here.x)*scale;
    vec3 beds=textureLod(grain,vec2(level,.37*k+.21*across),lod+4.3+.4*k).rgb;
    float lamina=textureLod(grain,vec2(level*4.3,.61+.5*across),lod+6.4).g-.5;
    float flute=textureLod(grain,b*(31.+9.*k)+vec2(.7,-.4)*level*.12,lod+5.1).b-.5;
    // An old slide has taken the beds with it and left pale broken rock.
    float slide=smoothstep(.60,.72,textureLod(grain,b*(.55+.2*k)+.47*k+.05,1.).b);
    float hard=smoothstep(.46,.56,beds.r+.10*here.z)*(1.-.75*slide)*(1.-fan);

    vec3 lava=mix(vec3(.150,.128,.125),vec3(.245,.172,.140),beds.g)*(1.+1.1*hard*flute);
    vec3 ash=mix(vec3(.405,.300,.215),vec3(.440,.215,.135),smoothstep(.45,.62,beds.b));
    vec3 stone=mix(ash,lava,hard)*(.88+.55*lamina);
    stone=mix(stone,vec3(.47,.40,.33)*(.9+.45*here.z),.8*slide*(1.-fan));
    stone=mix(stone,vec3(.335,.290,.262)*(.94+.5*flute),fan);
    // Dykes cross every bed at their own lean.
    float turnAt=atan(b.x,b.y)*(5.+2.*k),cellAt=floor(turnAt);
    float pick=calderaHash(cellAt+31.*k+.5);
    float stray=abs(turnAt-cellAt-.35-.3*pick-(calderaHash(cellAt*1.3+9.)-.5)*.5*under*(5.+2.*k))/(5.+2.*k);
    float dike=step(.45,pick)*(1.-smoothstep(.0006,.0010+pixel,stray))*(1.-fan)*smoothstep(0.,.010,under);
    stone=mix(stone,vec3(.085,.078,.082),.75*dike);

    // Cliffs face the eye. Slopes and fans lie back and take more sky.
    float pitch=mix(mix(1.15,.10,hard),1.45,fan);
    float d=clamp((here.x-sunny)*5.5,-2.5,2.5);
    float inv=inversesqrt(1.+d*d+pitch*pitch);
    float face=2.*toward-1.;
    float Lo=-.974*face,Ls=.974*sqrt(max(0.,1.-face*face));
    float direct=max(0.,(d*Ls+Lo+.2247*pitch)*inv);
    direct*=1.-smoothstep(-.02,.10,beyond-here.x-.40*Lo/max(.06,Ls));
    vec3 ambient=(vec3(.050,.053,.080)*(.55+.55*pitch*inv)+vec3(.036,.019,.011)*toward)*(.72+.56*clamp(.5+here.x,0.,1.));
    return stone*(ambient+vec3(.78,.30,.115)*direct);
  }

  // Steam from one vent on the near wall. It leans downwind as it rises and
  // is brightest with the sun behind it.
  vec3 fumarole(vec3 sky,vec2 b,float y,vec2 at,float seat,float toward,float pixel){
    if(dot(b,at)<.9965)return sky;
    float h=y-ridge(at,0.)*seat;
    if(h<0.||h>.11)return sky;
    float x=dot(b,vec2(-at.y,at.x))-.3*h-1.8*h*h;
    float wide=.0022+.16*h,lod=log2(256.*pixel);
    vec2 curl=textureLod(grain,vec2(x*7.+at.x,h*9.-.013*seconds),lod+3.2).rg-.5;
    float puff=textureLod(grain,vec2(x*23.+.4*curl.x,h*31.-.031*seconds+at.y),lod+4.7).r;
    float body=exp(-squared((x+.5*wide*curl.x)/wide))*smoothstep(0.,.004,h)*exp(-h*21.)*smoothstep(.16,.62,puff+.5*curl.y+.25);
    vec3 steam=vec3(.060,.066,.098)+vec3(.62,.27,.12)*(.16+.5*toward*toward*toward);
    return mix(sky,steam,min(.6,.9*body));
  }

  vec3 calderaSky(vec3 ray){
    float pixel=max(.00002,max(length(dFdx(ray)),length(dFdy(ray))));
    vec2 b=ray.xz/max(.0001,length(ray.xz));
    float up=max(0.,ray.y),toward=clamp(.5+.5*dot(b,vec2(${sx},${sz})),0.,1.);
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

    // Each wall has its own colour of air. Only the nearest wall on a ray is
    // worked out in full, so the far ones cost nothing where they are hidden.
    float tops[3];
    for(int i=0;i<3;i++)tops[i]=ridge(b,float(i));
    for(int i=2;i>=0;i--){
      float k=float(i),under=tops[i]-ray.y;
      if(under<=-pixel)continue;
      if((i>0&&tops[0]-ray.y>pixel)||(i>1&&tops[1]-ray.y>pixel))continue;
      vec3 rock=wallFace(b,ray.y,tops[i],k,toward,pixel);
      rock=mix(rock,air,.24+.22*k+.34*exp(-max(0.,ray.y)*46.));
      sky=mix(sky,rock,smoothstep(-pixel,pixel,under));
    }
    sky=fumarole(sky,b,ray.y,vec2(.5218,.8530),.40,toward,pixel);
    sky=fumarole(sky,b,ray.y,vec2(-.6,.8),.52,toward,pixel);
    sky=fumarole(sky,b,ray.y,vec2(.5524,-.8336),.34,toward,pixel);

    // Dust and scree soften the foot of the cliffs. Break up the long
    // horizontal gap between the ash plain and the distant ridge.
    float foot=texture2D(grain,b*3.4).r-.5;
    float drift=texture2D(grain,b*14.+ray.y*5.).g-.5;
    float low=ray.y-.041*foot-.017*drift;
    sky=mix(air,sky,smoothstep(-.026,.053,low));
    float haze=exp(-abs(low-.009)*39.);
    sky+=haze*(.16+.29*drift)*air;

    // Farm and digging lamps on the benches of the near wall. They gather
    // where the ground allows a settlement and thin out between. The count
    // wraps on the sun's own bearing, where the glare covers the join.
    if(ray.y>-.012&&ray.y<.16){
      float crowd=smoothstep(.50,.72,textureLod(grain,b*1.1+.31,2.).b);
      float turnAt=atan(dot(b,vec2(${sz},${(-flatSun.x).toFixed(5)})),-dot(b,vec2(${sx},${sz})));
      float size=max(.00042,pixel*.8);
      vec3 lamps=vec3(0.);
      for(int i=0;i<3;i++){
        float row=float(i),count=61.+23.*row;
        float n=turnAt*count+7.3*row,at=floor(n);
        float h1=calderaHash(at+17.*row),h2=calderaHash(at*1.7+3.1+row),h3=calderaHash(at*2.3+row*5.+.7);
        if(h1>.05+.55*crowd)continue;
        vec2 q=vec2((n-at-.2-.6*h2)/count,ray.y-tops[0]*(.08+.16*row+.18*h3)-.002);
        float r=length(q)/size;
        lamps+=mix(vec3(1.35,.80,.36),vec3(.80,.95,1.15),step(.86,h3))*exp(-r*r)*squared(.00042/size)*(.35+.65*h2);
      }
      sky+=lamps*.62*(.4+.6*smoothstep(0.,.03,ray.y));
    }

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

const f=(v,n=3)=>v.toFixed(n)
// Each yard is compacted ground with its own pool of floodlight.
const yardPaint=yards.map(({x,z,w,d,hue},i)=>`
      vec2 yard${i}=abs(plainPoint.xz-vec2(${f(x,1)},${f(z,1)}))-vec2(${f(w,1)},${f(d,1)});
      plainPad=max(plainPad,1.-smoothstep(-1.5,3.,max(yard${i}.x,yard${i}.y)+5.*plainGrit.x));
      plainLamp+=vec3(${hue.map(v=>f(v)).join(',')})*exp(-dot(max(yard${i},0.),max(yard${i},0.))*.0075);`).join('')

// Poured slab inside the yard. Outside it wind-blown ash lies over old lava,
// crossed by the loop road, the graded relay road and the worked ground of
// each yard, out to the foot of the rim.
export function dressPlain(material,grain){
  material.fog=false
  material.customProgramCacheKey=()=>'caldera-plain-r18'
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
      vec3 plainVast=texture2D(plainGrain,plainPoint.xz*.0017+.37).rgb-.5;
      vec2 plainLay=texture2D(plainGrain,plainPoint.xz*.0093).rg-.5;
      vec2 plainGrit=texture2D(plainGrain,plainPoint.xz*.121).rg-.5;
      vec2 plainFine=texture2D(plainGrain,plainPoint.xz*1.37).rg-.5;
      float wild=smoothstep(-7.,13.,beyond+36.*plainLay.x+6.*plainGrit.x);
      vec3 ash=mix(vec3(.043,.039,.042),vec3(.158,.122,.100),smoothstep(-.11,.15,plainLay.y+.45*plainGrit.x));
      ash*=(.82+.90*plainGrit.y+.55*plainFine.x)*(1.+.7*plainVast.g);
      // Old flows from the rim lie across the plain as black clinker. Ash has
      // drifted pale against their edges.
      float plainTongue=plainVast.r+.16*plainLay.x+.04*plainGrit.y;
      float plainLava=smoothstep(.050,.078,plainTongue)*smoothstep(24.,70.,beyond);
      ash*=1.+.45*smoothstep(.016,.050,plainTongue)*(1.-plainLava);
      ash=mix(ash,vec3(.036,.033,.035)*max(.3,1.2+1.5*plainGrit.y+.9*plainFine.x),.88*plainLava);
      // The graded road leaves by the starboard gate and bears on the relay.
      vec2 gate=plainAt-vec2(88.,18.);
      float run=dot(gate,vec2(${road[0]},${road[1]}));
      float aside=dot(gate,vec2(-${road[1]},${road[0]}))+7.*sin(run*.013);
      float graded=smoothstep(-4.,9.,run)*(1.-smoothstep(3.1,4.3+.9*plainGrit.x,abs(aside)));
      vec3 bed=vec3(.135,.118,.108)*(.9+.7*plainGrit.x+.4*plainFine.y);
      bed*=1.-.36*exp(-9.*abs(abs(aside)-1.25));
      diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.86,.84,.83),mix(ash,bed,.86*graded),max(wild,graded*.9));
      // Worked ground of each yard, and the light that spills from it.
      float plainPad=0.;
      vec3 plainLamp=vec3(0.);${yardPaint}
      plainPad*=wild;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.098,.092,.090)*(.86+.8*plainGrit.y+.5*plainFine.y),.9*plainPad);
      // The loop road. Lamps stand on its outer kerb at the spacing used by
      // the town, so each pool lies under a real lantern.
      vec2 loopFrom=plainPoint.xz-vec2(${f(loop.x,1)},${f(loop.z,1)});
      vec2 loopArm=abs(loopFrom)-vec2(${f(loop.hx-loop.r,2)},${f(loop.hz-loop.r,2)});
      float loopOff=length(max(loopArm,0.))+min(max(loopArm.x,loopArm.y),0.)-${f(loop.r,1)};
      float loopTurn=atan(max(loopArm.y,0.),max(loopArm.x,.0001))*${f(loop.r,1)};
      float loopRun=loopArm.x>0.&&loopArm.y>0.?min(abs(loopTurn-${f(loop.r*Math.PI/6)}),abs(loopTurn-${f(loop.r*Math.PI/3)}))
        :loopArm.x>loopArm.y?abs(fract(loopFrom.y/${f((loop.hz-loop.r)/4)}+.5)-.5)*${f((loop.hz-loop.r)/4)}
        :abs(fract(loopFrom.x/${f((loop.hx-loop.r)/3)}+.5)-.5)*${f((loop.hx-loop.r)/3)};
      float loopFoot=max(.0001,fwidth(loopOff)),loopOpen=smoothstep(-2.,6.,beyond);
      float paved=(1.-smoothstep(${f(loop.half-.45,2)},${f(loop.half+.55,2)}+loopFoot,abs(loopOff)))*loopOpen;
      vec3 tar=vec3(.052,.052,.056)*(.9+.6*plainGrit.x+.4*plainFine.y);
      float kerb=1.-smoothstep(.10,.22+loopFoot,abs(abs(loopOff)-${f(loop.half-.5,2)}));
      float dash=(1.-smoothstep(.07,.16+loopFoot,abs(loopOff)))*step(.5,fract((loopFrom.x+loopFrom.y)*.0833));
      tar=mix(tar,vec3(.36,.34,.30),.8*max(kerb,dash)*min(1.,.25/loopFoot));
      diffuseColor.rgb=mix(diffuseColor.rgb,tar,paved);
      plainLamp+=vec3(.215,.128,.056)*exp(-(loopRun*loopRun+(loopOff-4.)*(loopOff-4.))*.011)*loopOpen;
      `)
      .replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec2 heave=(plainLay*.55+plainGrit*.62)*(1.-.75*graded)*(1.+1.5*plainLava)+plainFine*.30;
      normal=normalize(normal+mat3(viewMatrix)*vec3(heave.x,0.,heave.y)*wild*.42*(1.-.85*max(paved,plainPad)));
      `)
      .replace('#include <tonemapping_fragment>',`
      gl_FragColor.rgb+=diffuseColor.rgb*plainLamp;
      vec2 plainAway=plainPoint.xz-cameraPosition.xz;
      float plainReach=length(vViewPosition)*.00235;
      gl_FragColor.rgb=mix(duskAir(plainAway/max(.01,length(plainAway))),gl_FragColor.rgb,exp(-plainReach*plainReach));
      #include <tonemapping_fragment>
      `)
  }
  material.needsUpdate=true
}
