import {DataTexture,LinearFilter,LinearMipmapLinearFilter,RedFormat,Vector3} from 'three'
import {ringPlane} from '../stage/rings.js'
import {bodies,passes} from './worlds.js'

// Earth from about 500 km, the Moon from 50 km and the ringed world from seven
// of its own radii. The survey maps give continents and weather systems. Below
// one map texel the coast, cloud cells and relief are built here.

// Lights of the Nile, the Levant and the Gulf under the dusk pass.
// Latitude, longitude, brightness.
const towns=[
  [30.05,31.25,1],[31.20,29.92,.62],[30.79,31,.34],[31.04,31.38,.31],[30.59,31.50,.28],[31.26,32.30,.30],
  [30.60,32.27,.22],[29.97,32.53,.25],[29.31,30.84,.20],[29.07,31.10,.20],[28.10,30.75,.23],[27.18,31.18,.26],
  [26.56,31.69,.21],[26.16,32.72,.20],[25.69,32.64,.27],[24.98,32.87,.13],[24.09,32.90,.24],[27.26,33.81,.20],
  [32.08,34.79,.66],[31.77,35.21,.42],[32.80,35,.38],[31.95,35.93,.52],[29.53,35,.17],[33.89,35.50,.47],
  [33.51,36.29,.42],[34.73,36.72,.22],[36.20,37.16,.34],[35.52,35.79,.18],[35.17,33.36,.24],[34.70,33.03,.20],
  [33.31,44.37,.72],[36.34,43.13,.28],[35.47,44.39,.24],[30.51,47.81,.36],[29.37,47.98,.64],[24.71,46.68,.95],
  [21.49,39.19,.68],[21.39,39.86,.50],[24.52,39.57,.43],[26.43,50.10,.56],[26.22,50.58,.44],[25.29,51.53,.58],
  [28.38,36.57,.23],[27.52,41.69,.20],[26.33,43.97,.29],[18.22,42.51,.27],[15.37,44.19,.24],[12.79,45.02,.17],
  [15.50,32.56,.36],[19.62,37.22,.13],[15.32,38.93,.14],[9.01,38.75,.28],[11.59,43.15,.13],
  [41.01,28.98,.92],[39.93,32.86,.55],[38.42,27.14,.47],[36.90,30.70,.34],[37,35.32,.36],[37.87,32.49,.27],
  [40.19,29.06,.32],[37.07,37.38,.32],[37.98,23.73,.60],[40.64,22.94,.36],[35.34,25.14,.18],[42.70,23.32,.36],
  [44.43,26.10,.46],[44.79,20.45,.38],[41.33,19.82,.18],[42,21.43,.22],[46.48,30.73,.30],[41.72,44.79,.29],
  [40.18,44.51,.27],[40.41,49.87,.38],[35.69,51.39,.90],[38.08,46.29,.33],[32.65,51.67,.35],[31.32,48.67,.33],
  [40.85,14.27,.52],[41.90,12.50,.60],[41.12,16.87,.28],[38.12,13.36,.28],[37.50,15.09,.27],[36.80,10.18,.34],
  [32.89,13.19,.34],[32.38,15.09,.18],[32.12,20.07,.25],[35.90,14.51,.19]
]
// The river, the delta and the trunk roads read as continuous threads.
const threads=[
  [.13,[24.09,32.90],[24.98,32.87],[25.69,32.64],[26.16,32.72],[26.05,32.24],[26.56,31.69],[27.18,31.18],[28.10,30.75],[29.07,31.10],[30.05,31.25]],
  [.15,[30.05,31.25],[30.47,31.18],[30.79,31],[31.20,29.92]],[.15,[30.05,31.25],[30.59,31.50],[31.04,31.38],[31.42,31.81]],
  [.07,[30.05,31.25],[30.60,32.27],[31.26,32.30]],[.05,[31.26,32.30],[29.97,32.53]],
  [.08,[31.52,34.45],[32.08,34.79],[32.80,35],[33.89,35.50],[34.44,35.84],[35.52,35.79]],
  [.04,[31.95,35.93],[33.51,36.29],[34.73,36.72],[36.20,37.16],[37.07,37.38]],
  [.05,[24.71,46.68],[26.33,43.97],[24.52,39.57],[21.39,39.86],[21.49,39.19]],[.06,[29.37,47.98],[26.43,50.10],[25.29,51.53]],
  [.05,[33.31,44.37],[30.51,47.81]],[.04,[33.31,44.37],[36.34,43.13]],[.06,[41.01,28.98],[40.19,29.06],[39.93,32.86]]
]
// Half the chart's width, as a fraction of the planet's radius.
const chartReach=.42

export function nightLights(){
  const size=512,sum=new Float32Array(size*size),{frame}=passes.dock
  const up=bodies.dusk.axis.clone().negate()
  const right=new Vector3(0,0,-1).cross(up).normalize(),ahead=new Vector3().crossVectors(up,right)
  const p=new Vector3()
  function place(lat,lon){
    const a=lat*Math.PI/180,b=lon*Math.PI/180
    p.set(Math.cos(a)*Math.cos(b),Math.cos(a)*Math.sin(b),Math.sin(a)).applyMatrix3(frame)
    return p.dot(up)<.6?null:[(.5+.5*p.dot(right)/chartReach)*size,(.5+.5*p.dot(ahead)/chartReach)*size]
  }
  function spot([x,y],power,spread){
    const reach=Math.ceil(spread*3)
    for(let j=Math.floor(y)-reach;j<=y+reach;j++)for(let i=Math.floor(x)-reach;i<=x+reach;i++){
      if(i<0||j<0||i>=size||j>=size)continue
      const r=((i+.5-x)**2+(j+.5-y)**2)/(spread*spread)
      sum[i+j*size]+=power*Math.exp(-r)
    }
  }
  for(const [lat,lon,power] of towns){
    const at=place(lat,lon)
    if(!at)continue
    spot(at,power*.95,.55+.75*power)
    spot(at,power*.16,1.6+2.7*power)
  }
  for(const [power,...points] of threads)for(let k=1;k<points.length;k++){
    const a=place(...points[k-1]),b=place(...points[k])
    if(!a||!b)continue
    const n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.8))
    for(let i=0;i<=n;i++)spot([a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n],power,.62)
  }
  const map=new DataTexture(Uint8Array.from(sum,v=>255*Math.sqrt(Math.min(1,v))),size,size,RedFormat)
  map.name='Vigilant / towns under the dusk pass'
  map.magFilter=LinearFilter
  map.minFilter=LinearMipmapLinearFilter
  map.generateMipmaps=map.needsUpdate=true
  return map
}

const planet=`
  uniform sampler2D terrain,weather;
  uniform bool hasMaps;
  uniform mat3 globe;
  uniform vec3 planetAxis;
  uniform float planetRadius;
  // Equirectangular survey. The third pair closes the seam in longitude.
  vec2 surveyUV(vec3 n){
    vec3 g=n*globe;
    return vec2(.5+atan(g.y,g.x)*.15915494,.5-asin(clamp(g.z,-1.,1.))*.31830989);
  }
  vec2 surveyStep(vec2 d){return vec2(d.x-floor(d.x+.5),d.y);}
`

export const earth=planet+`
  uniform sampler2D cities;
  uniform bool dusk;
  const vec3 scatter=vec3(.038,.092,.235);

  // Sunlight left after the long path through the air at a low sun.
  vec3 sunPath(float mu,float density){
    return exp(-scatter*.62*density/(max(0.,mu)+.038))*smoothstep(-.11,.035,mu);
  }
  float seaMask(vec3 soil){
    return smoothstep(.0015,.011,soil.b-1.02*soil.r)*(1.-smoothstep(.16,.34,soil.g));
  }
  // A short column of air scatters blue. A long one has scattered every colour
  // and pales to the white of a horizon.
  vec3 airLight(vec3 depth,float glare){
    vec3 gas=1.-exp(-depth*1.2);
    vec3 hue=mix(vec3(.46,.66,1.),vec3(.86,.93,1.),smoothstep(.45,.95,gas.r));
    return gas*mix(hue,vec3(1.),glare);
  }

  vec3 lowOrbit(vec3 ray){
    vec3 sky=night(ray);
    float along=dot(ray,planetAxis);
    vec3 radial=ray*along-planetAxis;
    float d=length(radial)/planetRadius;
    float border=max(fwidth(d),.00002);
    if(along<=0.||d>1.06)return sky;
    float toward=max(0.,dot(ray,sunAxis));

    // The limb, one layer at a time. Dust and cloud tops lie white along the
    // horizon, then cyan, then a blue that thins to black. A low sun reddens
    // it from the bottom.
    float height=max(0.,d-1.);
    float over=dot(normalize(radial+.000001),sunAxis);
    float thin=exp(-height/.0027);
    vec3 path=scatter*42.*thin+.6*exp(-height/.0008);
    vec3 day=sunPath(over+.055+1.9*sqrt(height),.60*thin+.10);
    sky=sky*exp(-path*.9)+airLight(path,.35*pow(toward,6.))*day*(.62+1.5*pow(toward,10.));
    if(dusk)sky+=vec3(.021,.040,.015)*exp(-squared((d-1.0152)/.0017))*(1.-smoothstep(-.24,.03,over));
    if(d>1.+border)return sky;

    float cosine=sqrt(max(0.,1.-d*d));
    vec3 n=normalize(radial/planetRadius-ray*cosine);
    float mu=dot(n,sunAxis);
    vec3 up=-planetAxis,right=normalize(cross(vec3(0.,0.,-1.),up)),ahead=cross(up,right);
    // Plane coordinates in Earth radii. Smooth over the whole visible cap.
    vec2 q=vec2(dot(n,right),dot(n,ahead));
    vec2 toSun=vec2(dot(sunAxis,right),dot(sunAxis,ahead));
    toSun/=max(.0001,length(toSun));

    vec2 curl=texture2D(grain,q*7.3).rg-.5;
    vec2 a=texture2D(grain,q*23.+.35*curl).rg;
    vec2 b=texture2D(grain,q*71.+.50*(a-.5)).rg;
    vec2 a1=texture2D(grain,(q+toSun*.0021)*23.+.35*curl).rg;
    vec2 b1=texture2D(grain,(q+toSun*.0008)*71.+.50*(a-.5)).rg;
    float cells=abs(texture2D(grain,q*29.+.22*curl.yx).g-.5)*2.;
    // Trade-wind rows and the ice fibres of high cloud both lie along the flow.
    vec2 flow=vec2(dot(q,vec2(.819,.574)),dot(q,vec2(-.574,.819)));
    float rows=texture2D(grain,flow*vec2(13.,61.)+.7*curl).g;
    float fibre=texture2D(grain,flow*vec2(5.3,31.)+1.1*curl.yx).b;

    vec3 soil=vec3(.004,.013,.036),shelf=soil;
    float system=.34+.9*curl.x;
    if(hasMaps){
      vec2 uv=surveyUV(n);
      vec2 dx=surveyStep(dFdx(uv)),dy=surveyStep(dFdy(uv));
      // Less than a texel of displacement gives a smooth coast real inlets.
      vec2 inlet=(a-.5)*vec2(.0009,.0018)+(b-.5)*vec2(.0005,.0010);
      soil=textureGrad(terrain,uv+inlet,dx*.6,dy*.6).rgb;
      shelf=textureLod(terrain,uv,3.).rgb;
      system=textureGrad(weather,uv+curl*vec2(.0030,.0060),dx*.8,dy*.8).r;
    }
    float sea=smoothstep(.36,.64,seaMask(soil)+.34*(b.g-.5));
    float shallows=(1.-seaMask(shelf))*smoothstep(.30,.72,.6*a.g+.4*b.r);
    vec3 water=mix(vec3(.0032,.0190,.0580),vec3(.010,.135,.165),.82*shallows);
    water*=.84+.36*a.g;
    // Currents carry a greener water. Far out the sea mirrors the pale sky.
    water*=mix(vec3(1.),vec3(.82,1.22,1.04),.55*smoothstep(-.08,.30,curl.y));
    water=mix(water,vec3(.050,.085,.125),.45*pow(1.-cosine,4.));
    // Broad swell and wind lanes spread the sun's track on the water.
    vec3 halfway=normalize(sunAxis-ray);
    float glint=pow(max(0.,dot(n,halfway)),mix(70.,320.,a.g));
    water+=vec3(1.,.86,.66)*glint*(.05+.95*pow(1.-clamp(dot(-ray,halfway),0.,1.),5.))*9.;
    float grey=dot(soil,vec3(.24,.66,.10));
    vec3 land=mix(vec3(grey),soil,1.14)*(.62+.50*b.g+.34*a.r)*vec3(1.05,1.,.93);
    // Ranges take the sun on one flank. The lower it stands the deeper they cut.
    float ridge=(a.g-a1.g)*1.25+(b.g-b1.g)*.95;
    land*=clamp(1.+ridge*(2.5-1.6*max(0.,mu)),.50,1.55);
    vec3 ground=mix(land,water,sea);

    // Frontal systems follow the map. Closed cells and fair-weather cumulus
    // fill in beneath them, each row lit and shaded along the sun's bearing.
    float torn=.36*(a.r-.5)+.24*(b.r-.5);
    float deck=smoothstep(.07,.80,system+torn);
    float marine=sea*smoothstep(.10,.26,system)*(1.-smoothstep(.34,.58,system));
    deck=max(deck,marine*.72*smoothstep(.05,.24,cells+.30*(b.g-.5))*smoothstep(.38,.60,a.g));
    float lane=.16*system+.26*(rows-.5);
    float puffs=smoothstep(.61,.72,b.g+.34*(a.g-.5)+lane)*(1.-deck);
    float cover=clamp(deck+.78*puffs,0.,1.);
    float upwind=smoothstep(.07,.80,system+.36*(a1.r-.5)+.24*(b1.r-.5));
    // Every small cloud lays its own shadow on the sea, down-sun of it.
    float fallen=smoothstep(.61,.72,b1.g+.34*(a1.g-.5)+lane)*(1.-upwind);
    float dim=clamp(.66*upwind+.50*fallen,0.,.80);
    float facing=mix((a.r-a1.r)*1.5+(b.r-b1.r)*1.15,(b.g-b1.g)*2.1+(a.g-a1.g)*.8,puffs);
    float crown=clamp(.70+facing*(2.9-1.9*max(0.,mu))+.22*(b.g-.5),.16,1.3);

    vec3 sunlight=sunPath(mu,1.)*(dusk?1.95:1.34);
    float height0=max(0.,mu);
    vec3 dome=vec3(.030,.056,.105)*smoothstep(-.12,.30,mu);
    vec3 lit=ground*(sunlight*height0*(1.-dim)+dome);
    vec3 cloud=vec3(.79,.815,.85)*(sunlight*(.06+.94*height0)*crown*smoothstep(-.06,.05,mu)+dome*1.25);
    lit=mix(lit,cloud,cover*(.50+.46*smoothstep(.16,.62,deck+.5*puffs)));
    // High ice cloud is thin enough to see through and is the last to lose the sun.
    float wisps=.40*smoothstep(.52,.80,fibre+.20*(a.r-.5))*smoothstep(.10,.44,system+.30*curl.y)*(1.-.55*cover);
    vec3 icy=vec3(.84,.87,.92)*(sunlight*(.16+.84*height0)*smoothstep(-.09,.03,mu)+dome*1.25);
    lit=mix(lit,icy,wisps);

    if(dusk&&mu<.10){
      float dark=1.-smoothstep(-.055,.060,mu);
      float glow=texture2D(cities,q*1.1904762+.5+(b-.5)*.0032).r;
      float street=texture2D(grain,q*143.).r;
      street=.30+3.4*squared(max(0.,street-.43)*2.1);
      vec3 lamp=mix(vec3(1.,.47,.15),vec3(1.,.83,.61),smoothstep(.42,.62,b.g));
      lit+=lamp*glow*glow*street*dark*1.55*(1.-.84*cover);
      lit+=vec3(.0011,.0015,.0027)*dark*(.5+cover);
    }

    // Air between the ship and the ground. The far cloud fields pale first and
    // the last of them sink into the white of the horizon.
    vec3 haze=scatter*1.08/(cosine+.034);
    vec3 veil=airLight(haze,0.)*sunPath(mu+.05,.62)*(.50+.9*pow(toward,8.));
    lit=lit*exp(-haze*.78)+veil;
    return mix(lit,sky,smoothstep(1.-border,1.+border,d));
  }
`

export const lunar=planet+`
  uniform sampler2D regolith;
  uniform vec3 moonAxis;
  uniform float moonRadius;

  vec3 homeWorld(vec3 sky,vec3 ray){
    float along=dot(ray,planetAxis);
    vec3 radial=ray*along-planetAxis;
    float d=length(radial)/planetRadius;
    float border=max(fwidth(d),.0001);
    if(along<=0.||d>1.4)return sky;
    float light=dot(normalize(radial+.000001),sunAxis);
    sky+=vec3(.040,.125,.30)*exp(-27.*abs(d-1.))*smoothstep(-.2,.5,light);
    if(d>1.+border)return sky;
    vec3 n=normalize(radial/planetRadius-ray*sqrt(max(0.,1.-d*d)));
    float mu=dot(n,sunAxis);
    vec3 face=vec3(.017,.062,.15);
    float cloud=.34;
    if(hasMaps){
      vec2 uv=surveyUV(n);
      vec2 dx=surveyStep(dFdx(uv)),dy=surveyStep(dFdy(uv));
      face=textureGrad(terrain,uv,dx,dy).rgb*1.1+vec3(.004,.016,.034);
      cloud=smoothstep(.12,.72,textureGrad(weather,uv,dx,dy).r);
    }
    face=mix(face,vec3(.74,.78,.83),.9*cloud)*sqrt(max(0.,mu))*1.15;
    face+=vec3(.06,.18,.44)*pow(d,7.)*smoothstep(-.12,.5,mu);
    return mix(face,sky,smoothstep(1.-border,1.+border,d));
  }

  // Three numbers that belong to one square of a grid and to no other.
  vec3 cellSeed(vec2 id){
    vec3 s=fract(id.xyx*vec3(.1031,.1030,.0973));
    s+=dot(s,s.yxz+33.33);
    return fract((s.xxy+s.yzz)*s.zyx);
  }
  // One impact to a square, young or worn. x is the slope it adds away from
  // the sun, y the shadow its rim lays in the bowl and z the pale dust thrown
  // out of a young one. It leaves before it is small enough to flicker.
  vec3 pit(vec2 p,float cell,float lowSun,float pixel,float crowd){
    vec2 g=p/cell,id=floor(g);
    vec3 h=cellSeed(id);
    float size=.07+.23*h.z*h.z;
    vec2 c=(g-id-.5-(h.xy-.5)*(1.-2.7*size))/size;
    float r=length(c);
    float worn=fract(h.x*17.3+h.y*5.7);
    float deep=mix(1.,.38,worn);
    float speck=pixel/(size*cell);
    float show=clamp((crowd-fract(h.z*31.7+h.x*3.1))*5.,0.,1.)*(1.-smoothstep(.28,.70,speck));
    float wall=r*(1.-smoothstep(.88,1.03,r));
    float skirt=(1.-smoothstep(1.06,1.27,r))*smoothstep(.93,1.05,r);
    float flank=exp(-5.5*max(0.,r-1.))*skirt;
    float lip=sqrt(max(0.,1.-c.y*c.y));
    float dark=smoothstep(0.,.16+1.5*speck,lip-lowSun/deep-c.x)*(1.-smoothstep(.90,1.,r));
    float dust=(1.-worn)*(1.-worn)*exp(-2.2*max(0.,r-1.))*skirt;
    return vec3(-(.80*wall-.42*flank)*deep*c.x/max(r,.0001),dark,.30*dust)*show;
  }

  vec3 lunarPass(vec3 ray){
    vec3 sky=homeWorld(night(ray),ray);
    float along=dot(ray,moonAxis);
    vec3 radial=ray*along-moonAxis;
    float d2=dot(radial,radial);
    // Ground speed. Everything on the surface shares it, peaks included.
    vec2 drift=vec2(.00021,.00192)*seconds;
    vec2 skyline=radial.xz*inversesqrt(max(d2,.000001))-drift;
    float peaks=squared(texture2D(grain,skyline*5.3).r)*.0024+texture2D(grain,skyline*27.).g*.0007;
    float radius=moonRadius*(1.-.0009+peaks);
    float disc=radius*radius-d2;
    float edge=max(fwidth(disc),.00001);
    if(along<=0.||disc<-edge)return sky;
    float cosine=sqrt(max(0.,disc));
    vec3 normal=normalize(radial-ray*cosine);
    vec2 track=normal.xz-drift;
    vec2 east=normalize(-sunAxis.xz);
    vec2 q=vec2(dot(track,east),dot(track,vec2(-east.y,east.x)));
    vec2 uv=q*4.1+vec2(.523,.633);
    vec4 large=texture2D(regolith,uv,-.3);
    vec4 middle=texture2D(regolith,uv*4.63+.243);
    vec4 small=texture2D(regolith,uv*19.9+.611);
    vec2 folds=texture2D(grain,q*2.51+.16).rg-.5;
    vec2 massif=texture2D(grain,uv*.73+folds*.39).rg-.5;
    // Lava stopped against the old relief, so the shore follows it.
    float highland=smoothstep(-.16,.22,folds.x+.32*folds.y+.20*(large.b-.5));

    // Basalt plains stay smoother and darker. Low wrinkle ridges cross them.
    float seams=texture2D(grain,q*11.7+.6*massif).r-.5;
    float wrinkle=(1.-highland)*exp(-squared(seams*21.));
    float rock=(.66+.60*large.b)*(.74+.34*middle.b+.16*small.b);
    rock*=.76+.50*highland+.30*massif.y;
    vec2 relief=(large.rg-.502)*1.62+(middle.rg-.502)*(.56+.46*highland)+(small.rg-.502)*.42;
    float slope=relief.x+.073*massif.x-.13*wrinkle*sign(seams);
    float shade=(.05+.95*smoothstep(.02,.86,large.a))*(.44+.56*smoothstep(0.,.9,middle.a))*(.66+.34*small.a);

    // Two sizes of impact between the survey's relief and the pixel. The old
    // highlands carry far more of them than the plains.
    float sun=dot(sunAxis,normal);
    vec2 span=fwidth(q);
    float pixel=max(span.x,span.y);
    float lowSun=2.5*max(0.,sun)*inversesqrt(max(.03,1.-sun*sun));
    vec3 bowlA=pit(q+vec2(.113,.271),.0155,lowSun,pixel,.12+.78*highland);
    vec3 bowlB=pit(q+vec2(.517,.839),.0046,lowSun,pixel,.30+.62*highland);
    slope+=bowlA.x+bowlB.x;
    shade*=(1.-.92*bowlA.y)*(1.-.92*bowlB.y);
    rock*=1.+bowlA.z+bowlB.z;

    // One fresh crater to a stretch of track. Rays make it legible from the
    // horizon, then terraces and a shadowed wall as it passes under the keel.
    float leg=floor((track.y-.235)*3.2258+.5);
    vec2 c=track-vec2(.004+.062*sin(leg*2.399),.235+leg*.31);
    float size=.0135+.0075*fract(leg*.618+.3);
    float r=length(c)/size;
    if(r<11.){
      vec2 bearing=c/max(.000001,length(c));
      float spokes=textureLod(grain,vec2(atan(c.y,c.x+.0000001)*.47746483,.37),2.).r;
      float skirt=exp(-.33*r)*smoothstep(.94,1.5,r);
      rock*=1.+1.5*skirt*(.24+smoothstep(.49,.66,spokes));
      float wall=smoothstep(.60,.76,r)*(1.-smoothstep(.95,1.04,r));
      float flank=exp(-3.3*max(0.,r-1.))*smoothstep(.96,1.06,r);
      float steps=.72+.28*sin(r*58.+6.*spokes);
      float keep=smoothstep(.95,1.25,r);
      float mound=(1.-smoothstep(.04,.17,r))*smoothstep(.01,.05,r);
      float radialSlope=1.15*wall*steps-.36*flank-.75*mound;
      slope=mix(.22*slope,slope,keep)-radialSlope*dot(bearing,east);
      float sunward=-dot(c,east)/size;
      float under=(1.-smoothstep(.93,1.,r))*smoothstep(.30,.42,sunward+.12*(spokes-.5));
      shade=mix(mix(.92,shade,keep),.05,under);
      rock=mix(rock*.90,rock,keep);
    }

    float direct=max(0.,sun-slope)*inversesqrt(1.+dot(relief,relief));
    // Dust scatters back towards the sun, so the ground keeps its value out to
    // the limb and brightens around the point opposite the sun.
    float lunarLaw=direct*(.62+.55/(direct+.55+cosine));
    float surge=1.+.55*exp(-9.*(1.-max(0.,-dot(ray,sunAxis))));
    float daylit=smoothstep(-.088,.081,sun);
    float light=.017+daylit*(.037+shade*(.052+1.07*lunarLaw*surge));
    // Sunlit highland is held below the point where it burns out, so its
    // relief stays in the picture. Highland dust is warm and the basalt cooler.
    float value=rock*light;
    value*=(1.+.12*value)/(1.+.34*value);
    vec3 stone=mix(vec3(.452,.460,.470),vec3(.486,.462,.428),highland)*value;
    stone+=vec3(.0020,.0032,.0056)*(.5+.5*large.a);
    return mix(sky,stone,smoothstep(-edge,edge,disc));
  }
`

export const ringed=`
  ${ringPlane}
  uniform vec3 iceAxis;
  uniform float iceRadius;

  vec3 giantFace(vec3 n){
    float lat=dot(n,ringPole);
    vec3 front=normalize(-giantAxis+ringPole*dot(giantAxis,ringPole));
    vec3 side=cross(ringPole,front);
    float lon=atan(dot(n,side),dot(n,front))*.15915494;
    // Neighbouring jets run at different speeds and fray where they meet.
    float jet=.55*sin(lat*19.)+.45*sin(lat*41.+1.3);
    float at=lon+seconds*(.00016+.00009*jet);
    // Eddies are strongest in the shear between two jets, where they break
    // the long threads of cloud into short ones.
    float shear=abs(.55*cos(lat*19.)+.45*cos(lat*41.+1.3));
    vec2 wave=texture2D(grain,vec2(at*3.,lat*1.9)).rg-.5;
    vec2 eddy=texture2D(grain,vec2(at*9.+.18*wave.x,lat*5.3+.22*wave.y)).rg-.5;
    float y=lat+.021*wave.x*(1.+.8*jet)+.0075*eddy.y*(1.+1.6*shear);
    float band=texture2D(grain,vec2(at*.9+.05*eddy.x,y*3.9)).b;
    float threads=texture2D(grain,vec2(at*2.+.11*wave.y+.07*eddy.x*shear,y*15.7)).g;
    float hazeBand=texture2D(grain,vec2(.23,y*1.27)).r;
    float gold=smoothstep(.20,.78,.40*band+.32*threads+.46*hazeBand+.15*eddy.x-.04);
    vec3 face=mix(vec3(.325,.318,.270),vec3(.985,.715,.430),gold);
    face+=vec3(.24,.205,.140)*smoothstep(.47,.74,threads+.24*eddy.y)*(1.-.5*abs(lat));
    // A white storm head and the churned wake it has drawn round one latitude.
    float trail=fract(at-.31);
    vec2 storm=vec2((trail-.62)*5.2,(y-.34)*15.);
    float head=exp(-dot(storm,storm));
    float wake0=smoothstep(.02,.58,trail)*(1.-smoothstep(.60,.66,trail))*exp(-squared((y-.34)*19.));
    face=mix(face,vec3(1.08,1.01,.86),clamp(head*.9+wake0*smoothstep(.44,.66,threads+.5*eddy.x)*.8,0.,1.));
    // Cooler, clearer gas at the winter pole.
    face=mix(face,vec3(.145,.315,.345)*(.8+.5*threads),.82*smoothstep(.50,.94,abs(lat)));
    return face*(.72+.30*threads+.24*band);
  }

  vec4 iceAt(vec3 offset){
    vec2 uv=ringUV(offset);
    float mip=clamp(log2(max(.001,fwidth(uv.x)*1400.)),0.,4.);
    if(uv.x<.05||uv.x>.962)return vec4(0.);
    return textureLod(divisions,uv,mip);
  }

  // A broken white shell. Jets rise from the southern fissures and feed the
  // thin outer sheet. They show only because the sun stands behind them.
  vec3 iceMoon(vec3 sky,vec3 ray){
    float along=dot(ray,iceAxis);
    vec3 radial=(ray*along-iceAxis)/iceRadius;
    float d=length(radial);
    float border=max(fwidth(d),.0002);
    if(along<=0.||d>2.9)return sky;
    vec3 south=normalize(vec3(.22,-1.,0.)-iceAxis*dot(vec3(.22,-1.,0.),iceAxis));
    vec3 across=cross(iceAxis,south);
    vec2 plane=vec2(dot(radial,across),dot(radial,south));
    float angle=atan(plane.x,plane.y),high=max(0.,d-1.);
    if(plane.y>0.){
      float jets=0.;
      for(int i=0;i<5;i++){
        float k=float(i);
        float root=-.37+.185*k+.045*sin(k*2.4);
        float lean=(angle-root-.30*(root+.05)*high)*d;
        float wide=.014+.165*high;
        jets+=(.55+.45*sin(k*1.9+.6))*exp(-squared(lean/wide))*exp(-high*(2.5+.7*sin(k*3.1)))*.030/wide;
      }
      float grainy=.72+.56*texture2D(grain,vec2(angle*1.7,high*1.1-seconds*.013)).r;
      float mist=.11*exp(-high*1.7)*exp(-5.*angle*angle);
      sky+=vec3(.60,.735,.92)*(.50*jets*grainy+mist)*step(1.-border,d);
    }
    if(d>1.+border)return sky;
    vec3 n=normalize(radial-ray*sqrt(max(0.,1.-d*d)));
    vec3 body=vec3(dot(n,across),dot(n,south),-dot(n,iceAxis));
    // The survey wraps the globe, so the fractures crowd together at the limb.
    float rim=length(body.xy);
    vec2 uv=body.xy*(asin(min(rim,.9995))/max(rim,.001))+vec2(.31,.17);
    vec2 warp=texture2D(grain,uv*.9).rg-.5;
    float crack=abs(texture2D(grain,uv*1.3+.35*warp).r-.5);
    float stripe=abs(texture2D(grain,vec2(uv.x*2.9+.3*warp.y,uv.y*.7)+.19).g-.5);
    float fissure=(1.-smoothstep(.004,.022,crack))*.6+(1.-smoothstep(.006,.030,stripe))*smoothstep(.15,.7,body.y);
    float frost=texture2D(grain,uv*5.1+.6*warp).r;
    // Hairline cracks run between the great ones. The frost itself lies even.
    fissure+=.32*(1.-smoothstep(.004,.026,abs(frost-.5)));
    float day=dot(n,sunAxis)+.07*(frost-.5)-.10*fissure;
    vec3 shell=mix(vec3(.80,.83,.87),vec3(.36,.52,.63),clamp(fissure,0.,1.)*.75)*(.85+.24*frost);
    // The giant behind the ship lights the night side a dull gold.
    vec3 shine=vec3(.060,.046,.030)*pow(max(0.,.5+.5*dot(n,-iceAxis+.6*giantAxis)),2.);
    vec3 face=shell*(vec3(1.28,1.19,1.05)*max(0.,day)+shine);
    return mix(face,sky,smoothstep(1.-border,1.+border,d));
  }

  vec3 ringedWorld(vec3 ray){
    vec3 sky=night(ray);
    float slant=dot(ray,ringPole);
    float t=ringDistance(ray);
    vec3 offset=(ray*max(t,0.)-giantAxis)/giantRadius;
    // How much of the ring plane one pixel spans. Far lanes blur. They never crawl.
    float reach=clamp(log2(max(1.,fwidth(min(length(offset),40.))*110.)),0.,8.);
    if(t>0.){
      // The outer sheet is nearly transparent and gains along a shallow path.
      float rr=length(offset);
      float sheet=smoothstep(2.9,3.8,rr)*(1.-smoothstep(5.6,9.8,rr));
      vec2 lane=vec2(rr*.43,atan(offset.z,offset.x)*.95492966);
      float lumps=textureLod(grain,lane,max(1.,reach)).r*.6+textureLod(grain,lane*vec2(5.3,1.),max(2.,reach+2.4)).g*.4;
      float scatter=.10+1.25*pow(max(0.,.5+.5*dot(ray,sunAxis)),5.);
      sky+=vec3(.031,.037,.046)*sheet*(.44+.98*lumps)*scatter/max(.16,abs(slant));
    }
    sky=iceMoon(sky,ray);
    float along=dot(ray,giantAxis);
    vec3 radial=ray*along-giantAxis;
    float d=length(radial)/giantRadius;
    float border=max(fwidth(d),.00002);
    vec4 ice=iceAt(offset);
    if(along<0.||d>2.61)return sky;
    float nearFace=10000.;
    if(d<1.26){
      float mu=sqrt(max(0.,1.-d*d));
      vec3 n=normalize(radial/giantRadius-mu*ray);
      float day=dot(n,sunAxis);
      vec3 rimAir=vec3(.22,.40,.47)*smoothstep(-.24,.46,day);
      sky+=rimAir*(.40*exp(-92.*abs(d-1.))+.050*exp(-17.*abs(d-1.)));
      if(d<1.+border){
        nearFace=along-giantRadius*mu;
        // The far half of the rings lays its own striped shadow on the globe.
        float s=-dot(n,ringPole)/dot(sunAxis,ringPole);
        float striped=iceAt(n+sunAxis*s).a*step(0.,s);
        float sun=pow(max(0.,day),.78)*(1.-.87*striped);
        float ringshine=.030*smoothstep(-.1,.8,dot(n,ringPole))*(1.-max(0.,day));
        // Sunlight crosses more gas towards the terminator and arrives amber,
        // then rust.
        vec3 lowSun=exp(-vec3(.018,.055,.130)*(1./(max(0.,day)+.07)-.93));
        // The cloud deck lies under a haze that thickens towards the limb and
        // takes the banding with it. The winter pole keeps its clear air.
        float pole=smoothstep(.50,.94,abs(dot(n,ringPole)));
        vec3 gas=mix(giantFace(n),mix(vec3(.76,.62,.42),vec3(.20,.36,.40),.8*pole),1.-exp(-.07/(mu+.06)));
        vec3 face=gas*(vec3(1.13,1.04,.91)*lowSun*sun+vec3(.012,.019,.030)+ringshine);
        // Limb darkening, with a thin forward-scattered haze outside it.
        face*=.60+.40*pow(mu,.55);
        face+=rimAir*pow(1.-mu,3.6)*.55;
        sky=mix(face,sky,smoothstep(1.-border,1.+border,d));
      }
    }
    if(t>0.&&t<nearFace){
      // Density waves and faint radial spokes ride on the main divisions.
      float rr=length(offset);
      float turnAt=atan(offset.z,offset.x);
      float spoke=textureLod(grain,vec2(turnAt*1.9098593,.61+rr*.11),1.).r;
      ice.a*=1.-.16*smoothstep(.55,.72,spoke)*smoothstep(1.50,1.64,rr)*(1.-smoothstep(1.86,1.95,rr));
      // A shallow line of sight passes more ice, so the thin rings fill in.
      ice.a=1.-pow(max(0.,1.-ice.a),clamp(.45/max(.12,abs(slant)),1.,3.));
      float shadow=length(offset-sunAxis*min(0.,dot(offset,sunAxis)));
      float lit=smoothstep(.972,1.036,shadow);
      // Ice grains hide their own shadows when the sun is straight behind the eye.
      float glare=.90+.34*pow(max(0.,dot(ray,sunAxis)),4.)+.16*pow(max(0.,-dot(ray,sunAxis)),8.);
      // The last light into the shadow has crossed the giant's air and is amber.
      vec3 dawn=mix(vec3(1.,.50,.22),vec3(1.),smoothstep(.10,.90,lit));
      vec3 light=mix(vec3(.018,.026,.045),vec3(.70,.655,.60)*glare*dawn,lit);
      // One shepherd keeps the gap outside the bright ring. It casts a shadow.
      sky=mix(sky,ice.rgb*light,ice.a);
      vec2 moonlet=vec2(rr-2.0395,(turnAt-.94)*rr);
      sky+=vec3(.82,.79,.74)*(1.-smoothstep(.0095,.0145,length(moonlet)))*lit;
    }
    return sky;
  }
`
