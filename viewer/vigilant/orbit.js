import {earthWeather,earthWeatherPars} from './earth-weather.js'
import {DataTexture,LinearFilter,LinearMipmapLinearFilter,RedFormat,Vector3} from 'three'
import {ringPlane} from '../stage/rings.js'
import {bodies,passes} from './worlds.js'

// Earth from about 500 km, the Moon from 50 km and the ringed world from seven
// of its own radii. The survey maps give continents and weather systems. Below
// one map texel the coast, cloud cells and relief are built here.
//
// Radiance is set for the film curve the ship is drawn with. Cloud tops, ice
// and sunlit regolith sit under white, so their own shading reaches the screen.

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
  uniform mat3 globe,groundAxes;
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
  // A short column of air scatters blue. A long one has scattered every colour
  // and pales to the white of a horizon.
  vec3 airLight(vec3 depth,float glare){
    vec3 gas=1.-exp(-depth*1.2);
    vec3 hue=mix(vec3(.46,.66,1.),vec3(.86,.93,1.),smoothstep(.45,.95,gas.r));
    return gas*mix(hue,vec3(1.),glare);
  }
  uniform bool hasSurvey;
  uniform sampler2D widePass,nearPass;
  // North-up VIIRS surveys centered at 24.5 N, 76 W. Fade to the wide
  // survey over 35 km and match the footprint at oblique angles.
  vec3 atlanticRGB(vec2 degrees,vec2 dx,vec2 dy){
    vec2 scale=vec2(1./54.,-1./47.);
    vec3 rgb=textureGrad(widePass,.5+degrees*scale,dx*scale,dy*scale).rgb;
    float edge=max(abs(degrees.x),abs(degrees.y));
    if(edge<5.){
      scale=vec2(.10,-.10);
      vec3 local=textureGrad(nearPass,.5+degrees*scale,dx*scale,dy*scale).rgb;
      rgb=mix(local,rgb,smoothstep(4.64,5.,edge));
    }
    return rgb;
  }
  // Neutral highlights separate trade cumulus from the blue-green banks.
  float cloudSignal(vec3 c){
    return min(c.r,min(c.g,c.b));
  }
  vec3 atlanticLight(vec3 n,vec3 ray,float cosine,float mu){
    vec2 degrees=(surveyUV(n)-.5)*vec2(360.,-180.)-vec2(-76.,24.5);
    vec2 dx=dFdx(degrees),dy=dFdy(degrees);
    vec3 color=atlanticRGB(degrees,dx,dy);
    // The source is a composite. Subtract the neutral contribution once
    // before reprojecting it at an estimated cloud altitude. The floor
    // keeps the low signal in deep water and the colour of the shoals.
    float cloud=max(0.,cloudSignal(color)-.082);
    vec3 ground=max(color-cloud,vec3(0.));
    float sea=1.-smoothstep(.035,.16,ground.r-ground.b+.046);
    ground=ground*ground*1.15+vec3(.014,.024,.036)*sea;
    // Intersect both the view and sunlight with a 2.2 km weather shell.
    // The derivative of lon/lat at n maps both offsets into the same datum.
    vec3 g=n*globe;
    vec3 east=normalize(vec3(-g.y,g.x,0.)),north=cross(g,east);
    mat3 frame=mat3(east,north,g);
    vec2 scale=57.29578*vec2(1./length(g.xy),1.);
    float height=2.2/6371.;
    float ds=2.*height/(sqrt(cosine*cosine+2.*height)+cosine);
    vec2 offset=((ray*globe)*frame).xy*scale;
    vec2 sun=((sunAxis*globe)*frame).xy*scale*height/max(.15,mu);
    vec3 top=atlanticRGB(degrees-offset*ds,dx,dy);
    float light=cloudSignal(top);
    float shade=cloudSignal(atlanticRGB(degrees+sun,dx,dy));
    float depth=max(0.,light-.082);
    float glint=pow(max(0.,dot(n,normalize(sunAxis-ray))),245.);
    ground+=vec3(.88,.83,.75)*sea*.82*glint;
    vec3 incoming=sunPath(mu,1.)*(.33+1.18*max(0.,mu));
    vec3 lit=ground*incoming*(1.-.60*smoothstep(.10,.73,shade));
    // Measured brightness already carries the cloud's own light and shade.
    // Increase extinction for longer paths without thresholding the image.
    float path=inversesqrt(max(.20,cosine));
    float opacity=1.-exp(-depth*depth*2.58*path);
    vec3 bright=vec3(.91,1.,1.12)*incoming*(.31+.87*light*light);
    return mix(lit,bright,opacity);
  }

  // North-up NOAA-20 VIIRS survey. Never warp the geographic footprint.
  vec3 nileRGB(vec2 p,vec2 dx,vec2 dy){
    float edge=max(abs(p.x),abs(p.y));
    vec2 nearScale=vec2(1.,-1.)/12.;
    vec2 farScale=vec2(1./56.,-1./48.);
    if(edge>=6.)return textureGrad(widePass,.5+p*farScale,dx*farScale,dy*farScale).rgb;
    vec3 local=textureGrad(nearPass,.5+p*nearScale,dx*nearScale,dy*nearScale).rgb;
    if(edge<=5.5)return local;
    vec3 wide=textureGrad(widePass,.5+p*farScale,dx*farScale,dy*farScale).rgb;
    return mix(local,wide,smoothstep(5.5,6.,edge));
  }
  vec3 nileLight(vec3 n,vec3 ray,float mu,out float cover){
    // surveyUV already applies passes.dock.frame, including its 28 degree bearing.
    vec2 p=(surveyUV(n)-.5)*vec2(360.,-180.)-vec2(30.5,27.5);
    vec2 dx=dFdx(p),dy=dFdy(p);
    vec3 rgb=nileRGB(p,dx,dy);
    // Preserve the source's own relief, light and shadow. The near-neutral
    // highlights over water and land are an estimate for obscuring night lights.
    float lo=min(rgb.r,min(rgb.g,rgb.b)),hi=max(rgb.r,max(rgb.g,rgb.b));
    cover=smoothstep(.46,.88,lo)*(1.-smoothstep(.065,.205,hi-lo));
    // Deep water in the satellite image is almost black.
    float sea=(1.-smoothstep(.12,.35,rgb.r))*smoothstep(.010,.066,rgb.b-rgb.r);
    vec3 albedo=rgb*rgb*vec3(.94,.99,1.05)+vec3(.003,.018,.047)*sea;
    float glint=max(0.,dot(n,normalize(sunAxis-ray)));
    albedo+=vec3(.75,.69,.62)*sea*pow(glint,180.);
    float elevation=max(0.,mu);
    vec3 direct=1.95*elevation*sunPath(mu,1.);
    vec3 skylight=vec3(.030,.056,.105)*smoothstep(-.12,.30,mu);
    vec3 ground=albedo*(direct+skylight);
    // High cloud still sees the low sun after the ground has lost it.
    vec3 top=rgb*rgb*(sunPath(mu+.018,.80)*(.16+1.64*elevation)+1.35*skylight);
    return mix(ground,top,cover);
  }

  ${earthWeatherPars}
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
    // Above the weather a shelf of dust and ice shows as its own fine line.
    sky+=vec3(.050,.080,.128)*exp(-squared((height-.0046)/.0010))*day;
    if(dusk)sky+=vec3(.021,.040,.015)*exp(-squared((d-1.0152)/.0017))*(1.-smoothstep(-.24,.03,over));
    if(d>1.+border)return sky;

    float cosine=sqrt(max(0.,1.-d*d));
    vec3 n=normalize(radial/planetRadius-ray*cosine);
    float mu=dot(n,sunAxis);
    vec3 groundPoint=groundAxes*n;
    vec2 q=groundPoint.xy;
    vec2 toSun=(groundAxes*sunAxis).xy;
    toSun/=max(.0001,length(toSun));
    vec3 lit;
    float cloudCover=0.;
    vec2 relativeGeo=(surveyUV(n)-.5)*vec2(360.,-180.)-(dusk?vec2(30.5,27.5):vec2(-76.,24.5));
    vec2 extent=abs(relativeGeo)/(dusk?vec2(28.,24.):vec2(27.,23.5));
    // Altitude and ground track can take the ship beyond either survey.
    // Transition back to the full globe before reaching a map border.
    float blend=hasSurvey?1.-smoothstep(.90,.995,max(extent.x,extent.y)):0.;
    vec3 measured=vec3(0.);
    if(blend>0.){
      if(dusk)measured=nileLight(n,ray,mu,cloudCover);
      else measured=atlanticLight(n,ray,cosine,mu);
    }
    lit=measured;
    if(blend<1.){
      vec3 right=vec3(1.,0.,0.)*groundAxes,ahead=vec3(0.,1.,0.)*groundAxes;
      ${earthWeather}
      cloudCover=mix(cover,cloudCover,blend);
      lit=mix(lit,measured,blend);
    }
    if(dusk&&mu<.10){
      vec2 b=texture2D(grain,q*71.).rg;
      float dark=1.-smoothstep(-.055,.060,mu);
      float glow=step(0.,groundPoint.z)*texture2D(cities,q*1.1904762+.5+(b-.5)*.0032).r;
      float street=texture2D(grain,q*143.).r;
      street=.30+3.4*squared(max(0.,street-.43)*2.1);
      vec3 lamp=mix(vec3(1.,.47,.15),vec3(1.,.83,.61),smoothstep(.42,.62,b.g));
      lit+=lamp*glow*glow*street*dark*1.55*(1.-.84*cloudCover);
      lit+=vec3(.0011,.0015,.0027)*dark*(.5+cloudCover);
    }
    // Air between the ship and the ground. The far cloud fields pale first and
    // the last of them sink into the white of the horizon.
    vec3 haze=scatter*1.08/(cosine+.034);
    vec3 veil=airLight(haze,0.)*sunPath(mu+.05,.62)*(.45+.9*pow(toward,8.));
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
    // Perspective supplies the ground track. Only sidereal spin remains.
    vec2 skyline=(groundAxes*radial).xz*inversesqrt(max(d2,.000001));
    float peaks=squared(texture2D(grain,skyline*5.3).r)*.0024+texture2D(grain,skyline*27.).g*.0007;
    float radius=moonRadius*(1.+(peaks-.0009)*smoothstep(.86,.94,d2));
    float disc=radius*radius-d2;
    float edge=max(fwidth(disc),.00001);
    if(along<=0.||disc<-edge)return sky;
    float cosine=sqrt(max(0.,disc));
    vec3 normal=normalize(radial-ray*cosine);
    vec2 track=(groundAxes*normal).xz;
    vec2 east=normalize(-sunAxis.xz);
    vec2 q=vec2(dot(track,east),dot(track,vec2(-east.y,east.x)));
    // SLDEM2015. One survey at its ground scale, 142 by 114 km after
    // feathering. The Sun is on the left of each scan line.
    vec2 uv=q*vec2(12.2300,15.2789)+vec2(.5401,.9270);
    vec4 survey=texture2D(regolith,uv,-.20);
    vec2 relief=(survey.rg*255.-128.)/127.;
    float slope=relief.x;
    float sun=dot(sunAxis,normal);
    float tangent=sun*inversesqrt(max(.03,1.-sun*sun));
    float shade=.035+.965*smoothstep(survey.a-.014,survey.a+.014,tangent);
    // Approximate albedo from elevation, exposed scarps and fine dust.
    float highland=smoothstep(.18,.68,survey.b);
    float rock=.79+.31*highland+.16*survey.b+.23*smoothstep(.10,.52,length(relief));
    rock+=.09*(texture2D(grain,q*62.).a-.5);

    // Keep the three impact populations below the dominant surveyed basins.
    vec2 span=fwidth(q);
    float pixel=max(span.x,span.y);
    float lowSun=2.5*max(0.,tangent);
    vec3 bowlA=pit(q+vec2(.113,.271),.0022,lowSun,pixel,.30+.36*highland);
    vec3 bowlB=pit(q+vec2(.517,.839),.00084,lowSun,pixel,.51+.37*highland);
    vec3 bowlC=pit(q+vec2(.771,.133),.0055,lowSun,pixel,.14+.19*highland);
    slope+=bowlA.x+bowlB.x+bowlC.x;
    shade*=(1.-.92*bowlA.y)*(1.-.92*bowlB.y)*(1.-.92*bowlC.y);
    rock*=1.+bowlA.z+bowlB.z+1.4*bowlC.z;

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

    // Project the relief gradient into the tangent plane of the curved Moon.
    vec2 offset=east*slope+vec2(-east.y,east.x)*relief.y;
    vec3 tilt=vec3(offset.x,0.,offset.y);
    vec3 localNormal=normalize(normal+tilt-normal*dot(tilt,normal));
    float direct=max(0.,dot(sunAxis,localNormal));
    // Dust scatters back towards the sun, so the ground keeps its value out to
    // the limb and brightens around the point opposite the sun.
    float lunarLaw=direct*(.62+.55/(direct+.55+cosine));
    float surge=1.+.55*exp(-9.*(1.-max(0.,-dot(ray,sunAxis))));
    float daylit=smoothstep(-.088,.081,sun);
    float light=.008+daylit*(.014+shade*(.068+.91*lunarLaw*surge));
    // Sunlit highland is held below the point where it burns out, so its
    // relief stays in the picture. Highland dust is warm and the basalt cooler.
    float value=rock*light;
    value*=(1.+.10*value)/(1.+.44*value);
    vec3 stone=mix(vec3(.452,.460,.470),vec3(.486,.462,.428),highland)*value;
    stone+=vec3(.0020,.0032,.0056)*(.5+.5*shade);
    return mix(sky,stone,smoothstep(-edge,edge,disc));
  }
`

export const ringed=`
  ${ringPlane}
  uniform vec3 iceAxis,giantStart;
  uniform float iceRadius;

  uniform sampler2D cloudBelts,iceShell;
  uniform bool hasRingSurvey;

  // Shortest longitude differences prevent a broad, blurred meridian.
  vec3 ringSample(sampler2D map,vec2 uv){
    vec2 dx=dFdx(uv),dy=dFdy(uv);
    dx.x-=floor(dx.x+.5);
    dy.x-=floor(dy.x+.5);
    return textureGrad(map,uv,dx,dy).rgb;
  }

  vec3 giantFace(vec3 n){
    float lat=clamp(dot(n,ringPole),-1.,1.);
    vec3 front=normalize(-giantStart+ringPole*dot(giantStart,ringPole));
    vec3 side=cross(ringPole,front);
    float lon=atan(dot(n,side),dot(n,front)+.000001)*.15915494;
    // The deck rotates and the neighbouring jets move past one another.
    // Bound the relative drift so a long visit cannot stretch a storm flat.
    float jet=.55*sin(lat*19.)+.45*sin(lat*41.+1.3);
    float at=lon+.64-seconds/38376.-.0048*jet*sin(.000625*seconds);
    vec2 uv=vec2(at,.5-asin(lat)*.31830989);
    if(!hasRingSurvey)return mix(vec3(.74,.53,.32),vec3(.21,.32,.33),smoothstep(.42,.98,abs(lat)));
    vec3 belt=ringSample(cloudBelts,uv);
    return belt*belt*1.12;
  }

  vec4 iceAt(vec3 offset){
    vec2 uv=ringUV(offset);
    float mip=clamp(log2(max(.001,fwidth(uv.x)*2048.)),0.,7.);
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
    // North-up, full-turn Cassini mosaic. The meridians converge at the vents.
    vec2 uv=vec2(.54+atan(body.x,body.z+.000001)*.15915494,
                 .5+asin(clamp(body.y,-1.,1.))*.31830989);
    float rock=hasRingSurvey?ringSample(iceShell,uv).r:.39;
    // The recorded relief already includes oblique illumination. Keep that
    // contrast in the crust while the ship's sun sets the day-night boundary.
    float relief=clamp((rock-.39)*2.6,-.65,.56);
    float day=dot(n,sunAxis);
    vec3 shell=mix(vec3(.68,.74,.80),vec3(.83,.86,.89),smoothstep(-.31,.12,relief));
    shell*=1.+relief;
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
    float span=fwidth(min(length(offset),40.));
    if(t>0.){
      // The outer sheet is nearly transparent and gains along a shallow path.
      // Like everything in the plane it lies in lanes round the giant.
      float rr=length(offset);
      float turn=atan(offset.z,offset.x)*.15915494;
      float sheet=smoothstep(2.9,3.8,rr)*(1.-smoothstep(5.6,9.8,rr));
      float lanes=textureLod(grain,vec2(rr*1.9,turn),max(1.,log2(max(1.,span*486.)))).r*.6
        +textureLod(grain,vec2(rr*7.3,turn*2.),max(2.,log2(max(1.,span*1869.)))).g*.4;
      float scatter=.10+1.25*pow(max(0.,.5+.5*dot(ray,sunAxis)),5.);
      sky+=vec3(.022,.029,.043)*sheet*(.40+1.05*lanes)*scatter/max(.16,abs(slant));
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
      float rr=length(offset);
      float turnAt=atan(offset.z,offset.x);
      // The measured radial profile carries the narrow divisions. Choose
      // the mip by footprint so the near and distant arcs stay registered.
      // Density waves and faint radial spokes ride on the main divisions.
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
      vec3 light=mix(vec3(.018,.026,.045),vec3(.64,.60,.55)*glare*dawn,lit);
      // The shepherd orbits in the gap outside the bright ring.
      sky=mix(sky,ice.rgb*light,ice.a);
      if(abs(rr-2.0395)<.16&&abs(turnAt-.94)<.12){
        vec3 center=vec3(cos(.94),0.,sin(.94));
        center.y=-dot(center,ringPole)/ringPole.y;
        center=normalize(center)*2.0395;
        vec3 delta=offset-center;
        vec3 disc=(delta-ray*dot(delta,ray))/.012;
        float r=length(disc);
        float edge=clamp(fwidth(r)*.5,.02,1.);
        vec3 normal=normalize(disc-ray*sqrt(max(0.,1.-r*r)));
        vec3 rock=vec3(.79,.74,.66)*(.065+lit*max(0.,dot(normal,sunAxis)));
        sky=mix(sky,rock,1.-smoothstep(1.-edge,1.+edge,r));
      }
    }
    return sky;
  }
`
