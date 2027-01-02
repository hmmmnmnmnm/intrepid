// Skies with no planet under the keel. All three are functions of direction
// in the place's own frame, so a bank turns them together with the sunlight.
//
// Shared by every sky program. Bodies, terrain and cloud are in orbit.js,
// terrain.js and atmosphere.js.
export const space=`
  varying vec3 vDirection;
  uniform mat3 bodyToWorld;
  uniform sampler2D grain;
  uniform vec3 sunAxis;
  uniform float seconds;
  uniform bool fine;
  const vec3 galaxyPole=vec3(-.298,.727,.618);
  const vec3 galaxyCore=vec3(.856,-.082,.510);
  const vec3 galaxySide=vec3(.4215,.6810,-.5979);
  float squared(float x){return x*x;}

  // A broken band of star cloud split by one dust lane. It keeps the same
  // bearing at every stop, which makes it the crew's furthest landmark.
  vec3 night(vec3 ray){
    float lat=dot(ray,galaxyPole);
    vec2 st=vec2(dot(ray,galaxyCore),dot(ray,galaxySide));
    vec2 flow=texture2D(grain,st*.61+lat*.43).rg-.5;
    vec2 lane=vec2(dot(st,vec2(.82,.57)),lat*2.6)+.16*flow;
    float cloud=texture2D(grain,lane*.47+.21*st.yx).r;
    float threads=texture2D(grain,lane*1.9-.33*st).g;
    float knots=texture2D(grain,st*5.7+lat*3.1+.2*flow).r;
    float thick=exp(-8.4*abs(lat+.11*flow.x));
    float rift=smoothstep(.41,.65,.6*threads+.4*cloud)*exp(-22.*abs(lat+.07*flow.y-.015));
    float body=max(0.,.62*cloud+.38*knots-.33);
    vec3 sky=vec3(.0013,.0018,.0032);
    sky+=vec3(.065,.073,.100)*thick*body*(1.-.84*rift);
    sky+=vec3(.021,.016,.012)*thick*thick*smoothstep(.46,.76,knots)*(1.-.7*rift);
    float solar=length(ray-sunAxis);
    sky+=vec3(1.,.93,.84)*(.036*exp(-solar*11.)+.30*exp(-solar*72.)
      +11.*(1.-smoothstep(.0043,.0056,solar)));
    return sky;
  }
`

// Sunlit dust fills the plane of the belt. Its bright lobe lies toward the sun.
export const belt=`
  vec3 beltSky(vec3 ray){
    vec3 sky=night(ray);
    float lat=dot(ray,vec3(.1200,.9700,-.2115));
    vec2 st=vec2(dot(ray,vec3(.83,.05,.55)),dot(ray,vec3(-.54,.12,.83)));
    float lumps=texture2D(grain,st*1.3+lat*.7).r*.6+texture2D(grain,st*4.7-lat*2.1).g*.4;
    float sheet=exp(-19.*lat*lat)*smoothstep(.28,.72,lumps);
    float toward=clamp(.5+.5*dot(ray,sunAxis),0.,1.);
    sky+=vec3(.060,.046,.034)*sheet*(.20+1.1*pow(toward,7.));
    return sky;
  }
`

// Hydrogen in the arm of the galaxy and, ahead of the bow, one dark column
// against a blue cavity. The column is the landmark for this leg.
export const deep=`
  uniform highp sampler3D vapour;
  const vec3 cavity=vec3(-.3400,-.0350,-.9398);
  const vec3 cavityRight=vec3(.9403,.0000,-.3402);
  const vec3 cavityUp=vec3(-.0119,.9994,-.0329);

  vec3 column(vec3 ray,vec3 sky){
    float along=dot(ray,cavity);
    if(along<.74)return sky;
    vec2 q=vec2(dot(ray,cavityRight),dot(ray,cavityUp))/along;
    vec2 w=texture2D(grain,q*.83+.17).rg-.5;
    vec2 v=q+.19*w;
    float skein=texture2D(grain,v*2.9+.4*w.yx).r;
    float shred=texture2D(grain,v*9.7+.6*w).g;
    float hall=exp(-8.*dot(v,v))*smoothstep(.74,.84,along);
    vec3 gas=vec3(.030,.175,.255)*hall*smoothstep(.26,.74,.6*skein+.4*shred)*1.55;
    vec2 s=q-vec2(.055,.085);
    gas+=vec3(.20,.37,.55)*exp(-58.*dot(s,s))*(.45+.8*shred);
    // Dense dust tapers towards the young stars that are wearing it away.
    float middle=v.x+.30*v.y-.045+.075*(skein-.5);
    float wide=mix(.135,.030,smoothstep(-.36,.15,v.y))+.040*(shred-.5);
    float body=(1.-smoothstep(.55*wide,wide,abs(middle)))*(1.-smoothstep(.10,.155,v.y+.05*(skein-.5)));
    float lip=exp(-squared((abs(middle)-wide)*34.))*smoothstep(-.28,.06,v.y)*(1.-smoothstep(.12,.18,v.y));
    sky=(sky+gas)*(1.-.94*body*smoothstep(.74,.84,along));
    return sky+vec3(.44,.25,.17)*lip*hall*.62;
  }

  vec3 nebula(vec3 ray){
    float lat=dot(ray,galaxyPole);
    vec2 st=vec2(dot(ray,galaxyCore),dot(ray,galaxySide));
    vec3 p=ray*.61+vec3(.33,.18,.47);
    vec2 bend=textureLod(vapour,p*1.1,.0).rg-.5;
    vec2 curl=texture2D(grain,st*1.13+.31*lat+.22*bend).rg-.5;
    p+=.27*vec3(bend.x,curl.x,curl.y)+.09*bend.y;
    float gas=textureLod(vapour,p*1.83,.0).r;
    float lumps=textureLod(vapour,p*4.7+.17*gas,.0).r;
    vec2 shred=texture2D(grain,st*6.1+lat*2.7+.41*curl).rg-.5;
    vec2 dustling=texture2D(grain,st*17.3-lat*6.2+.5*shred).rg-.5;
    float density=.60*gas+.28*lumps+.24*shred.x+.10*dustling.x;
    float arm=exp(-5.6*abs(lat+.24*curl.x+.10*bend.x));
    float glow=smoothstep(.36,.68,density);
    float front=exp(-squared((density-.47)*23.));
    float cool=smoothstep(.40,.64,lumps+.42*curl.y);
    vec3 hue=mix(vec3(.64,.100,.052),vec3(.050,.16,.40),cool);
    vec3 light=hue*glow*glow*arm*.98+vec3(.66,.27,.17)*front*glow*arm*.40;
    // Old starlight lies behind the gas. Dust in front cuts both.
    light+=vec3(.155,.130,.118)*exp(-11.*abs(lat+.06*curl.y))*(.15+.72*max(0.,lumps+shred.y-.28));
    float dust=textureLod(vapour,p*2.6+vec3(.41,.13,.77),.0).r*.72+.28*(shred.y+.5)+.12*dustling.y;
    light*=1.-.93*smoothstep(.45,.62,dust)*exp(-3.1*abs(lat+.05));
    return column(ray,light+night(ray)*.55);
  }
`

// The ship runs down -Z. Log depth sends both vanishing points to infinity,
// so a streak crosses the whole sky on one track and never respawns in view.
// On entry the stars start as points and draw out while a front passes aft.
export const warp=`
  uniform float transit;
  vec3 strand(vec2 uv,float footprint,float count,float pitch,float speed,float width,float salt){
    float w=footprint*count*.15915494;
    if(w>.68)return vec3(0.);
    float lane=uv.x*count,id=floor(lane);
    vec3 a=fract(vec3(id+salt)*vec3(.1031,.1137,.0973));
    a+=dot(a,a.yzx+19.19);
    a=fract((a.xxy+a.yzz)*a.zyx);
    float track=(uv.y-seconds*speed*(.72+.56*a.x))*pitch+a.y*17.3;
    vec3 b=fract(vec3(floor(track)+id*.173+salt)*vec3(.1217,.0931,.1479));
    b+=dot(b,b.yzx+23.71);
    b=fract((b.xxy+b.yzz)*b.zyx);
    float behind=.88-fract(track);
    float reach=mix(.016,.17+.66*b.x,transit);
    float tail=clamp(1.-max(0.,behind)/reach,0.,1.);
    float head=smoothstep(-.11,.012,behind);
    float energy=b.y*b.y;
    energy=.06+2.7*energy*energy*b.y;
    // Keep the energy of a strand thinner than one pixel on the bow display.
    float fat=width*(.62+.55*b.y+.26*tail);
    float span=inversesqrt(fat*fat+.28*w*w);
    float x=fract(lane)-.5,d=(x-.5*(a.z-.5))*span;
    float core=exp2(-1.6*d*d)+.07*exp2(-.19*d*d);
    core*=fat*span*(1.-smoothstep(.38,.5,abs(x)))*(1.-smoothstep(.22,.68,w));
    float hue=fract(a.z*7.31+b.z*2.9);
    vec3 tint=mix(vec3(.15,.42,1.15),vec3(.38,.97,1.08),hue);
    tint=mix(tint,vec3(1.22,.66,.24),smoothstep(.93,.96,hue));
    return mix(tint,vec3(1.),.5*tail*tail)*head*tail*(.35+.65*tail)*energy*core;
  }

  vec3 passage(vec3 ray){
    float r=max(.00001,length(ray.xy));
    float pixel=max(length(dFdx(ray)),length(dFdy(ray)));
    float px=max(.000001,pixel/r);
    vec2 spoke=ray.xy/r;
    float depth=sign(ray.z)*log((1.+abs(ray.z))/r);
    vec2 uv=vec2(atan(spoke.y,spoke.x+.000001)*.15915494+.5,depth);
    // Whole numbers of tiles round the axis close the seam at either side.
    vec2 g=textureLod(grain,vec2(uv.x*2.,uv.y*.21-.060*seconds),max(0.,log2(82.*px))).rg-.5;
    vec2 f=textureLod(grain,vec2(uv.x*7.+.30*g.x,uv.y*.46-.15*seconds+.2*g.y),max(0.,log2(285.*px))).rg-.5;
    float s=textureLod(grain,vec2(uv.x*31.+.50*f.x,uv.y*.33-.21*seconds),max(0.,log2(1262.*px))).r-.5;
    float bank=dot(spoke,vec2(.61,.79))+.90*g.x+.34*f.y;
    float veil=exp2(-3.2*abs(bank))*(.28+max(0.,.5+1.5*g.y+.9*f.x+.7*s));
    float lip=exp2(-20.*abs(bank+.13+.06*f.x))*max(0.,.6+1.4*f.y+1.1*s);
    float second=exp2(-3.8*abs(dot(spoke,vec2(-.83,.55))+.8*f.x-.2));
    vec3 glow=vec3(.030,.185,.66)*(.46*veil+.85*lip);
    glow+=vec3(.016,.36,.44)*second*max(0.,.3+g.y+.8*f.x+.6*s);
    glow+=vec3(.50,.20,.065)*lip*smoothstep(-.1,.7,spoke.x)*.55;
    vec3 sky=vec3(.0022,.0055,.018)+glow*smoothstep(0.,.085,r)*mix(.18,1.,transit);

    sky+=.38*strand(uv,px,1193.,4.6,.40,.052,3.);
    sky+=1.2*strand(uv,px,487.,1.9,1.,.040,11.);
    sky+=2.3*strand(uv,px,181.,.9,1.9,.024,29.);

    float ahead=.5-.5*ray.z;
    vec3 pole=mix(vec3(.22,.45,.96),vec3(.25,.83,1.20),ahead);
    sky+=pole*(.15*exp2(-5.1*r)+.66*exp2(-26.*r));
    sky+=vec3(.94,1.13,1.30)*(2.*exp2(-144.*r)+8.6*exp2(-600.*r))*mix(.35,1.,ahead);
    // The boundary sweeps from the bow to the stern and leaves the ship inside.
    float settling=1.-transit;
    sky+=vec3(.34,.74,1.25)*settling*(1.6*exp2(-5.5*abs(depth-9.*transit+4.5))+.10*settling);
    return sky;
  }
`

// Leaving transit, the last of the field drains forward over the new sky.
export const wakeLight=`
  uniform float wake;
  vec3 afterglow(vec3 light,vec3 ray){
    float r=length(ray.xy),ahead=.5-.5*ray.z;
    float ring=exp(-squared((r-.95*wake)*9.))*ahead;
    vec3 field=vec3(.20,.52,.98)*(.14+1.5*exp(-r*4.2)*ahead+.55*ring);
    return mix(light,light*.35+field,wake*wake);
  }
`
