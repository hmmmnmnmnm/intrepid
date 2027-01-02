// Skies with no planet under the keel. All of them are functions of direction
// in the place's own frame, so a bank turns them together with the sunlight.
// Nothing here knows where the camera stands: depth comes from true ranges,
// from what hides what, and from the size a thing keeps at that range.
//
// Shared by every sky program. Bodies, terrain and cloud are in orbit.js,
// terrain.js and atmosphere.js.
export const space=`
  varying vec3 vDirection;
  uniform mat3 bodyToWorld;
  uniform sampler2D grain;
  uniform vec3 sunAxis;
  uniform float seconds;
  uniform vec3 flightPosition;
  uniform bool fine;
  const vec3 galaxyPole=vec3(-.298,.727,.618);
  const vec3 galaxyCore=vec3(.856,-.082,.510);
  const vec3 galaxySide=vec3(.4215,.6810,-.5979);
  // One neighbouring spiral stands clear of the plane, off the starboard bow.
  const vec3 farSpiral=vec3(.3996,.2597,-.8791);
  float squared(float x){return x*x;}
  // Radians across one pixel, and the mip that holds so many tiles to the
  // radian steady at that size. A lookup that names its own mip crosses the
  // seam of a wrapped coordinate without a line, on any display.
  float skyPixel(vec3 ray){return clamp(max(length(dFdx(ray)),length(dFdy(ray))),.00002,.02);}
  float skyLod(float tiles,float pixel){return max(0.,log2(256.*tiles*pixel)-.5);}

  // Star cloud in galactic coordinates: turns round the axis from the core,
  // and the sine of the latitude. Whole tiles to the turn close the seam,
  // which lies at the faint anticentre. The bulge is warm and wide, the arms
  // thin and blue, and one rift with its threads reddens what it does not hide.
  vec3 milkyBand(vec3 ray,float pixel){
    float lat=dot(ray,galaxyPole);
    if(abs(lat)>.64)return vec3(0.);
    vec2 st=vec2(dot(ray,galaxyCore),dot(ray,galaxySide));
    float turn=atan(st.y,st.x+.000001)*.15915494;
    float inward=st.x*inversesqrt(max(.0009,dot(st,st)));
    vec2 flow=textureLod(grain,vec2(turn*3.,lat*.48)+vec2(.37,.11),0.).rg-.5;
    float b=lat+.046*flow.x+.012;
    vec2 q=vec2(turn,b);
    float clouds=textureLod(grain,q*vec2(5.,.80)+.13*flow,0.).r;
    float clumps=textureLod(grain,q*vec2(16.,2.55)+.17*flow.yx,skyLod(2.55,pixel)).g;
    float knots=textureLod(grain,q*vec2(50.,7.96)+.21*vec2(clumps,clouds),skyLod(7.96,pixel)).r;
    float stipple=textureLod(grain,q*vec2(151.,24.)+.27*vec2(knots,clumps),skyLod(24.,pixel)).g;
    vec2 veins=textureLod(grain,q*vec2(9.,2.3)+.31*flow+.5,skyLod(2.3,pixel)).rg;
    float bulge=exp(-squared(turn*7.2)-squared(b*6.4));
    float thin=exp(-abs(b)*mix(15.,9.5,.5+.5*inward));
    float stars=max(0.,.46*clouds+.30*clumps+.24*knots-.34);
    stars*=stars*(5.2+6.*stipple*stipple);
    vec3 light=vec3(.050,.058,.080)*thin*(.09+stars)*(.50+.50*smoothstep(-1.,1.,inward));
    light+=vec3(.078,.060,.040)*bulge*(.30+1.1*stars+.35*stipple);
    light+=vec3(.034,.009,.014)*thin*smoothstep(.70,.84,knots)*smoothstep(.50,.72,clumps);
    float rift=exp(-squared((b+.016-.05*(clouds-.5))*mix(30.,13.,bulge)));
    float threads=1.-abs(2.*veins.x-1.);
    float dust=1.9*rift*smoothstep(.22,.62,veins.y+.5*(knots-.5))
      +1.3*smoothstep(.70,.96,threads+.5*(clumps-.5))*exp(-abs(b)*7.5);
    dust*=.65+.7*knots;
    return light*exp(-dust*vec3(.80,1.,1.28));
  }

  // Nothing in any of these skies is further away. It is tilted 70 degrees
  // from face-on, and its arms are left out where a pixel cannot hold them.
  vec3 farIsland(vec3 ray,float pixel){
    float facing=dot(ray,farSpiral);
    if(facing<.9982)return vec3(0.);
    vec3 east=normalize(cross(farSpiral,galaxyPole)),north=cross(east,farSpiral);
    vec2 e=mat2(.829,.559,-.559,.829)*vec2(dot(ray,east),dot(ray,north));
    e.y*=2.9;
    float r=length(e)+.00001;
    float swing=atan(e.y,e.x+.0000001)-3.1*log(r*190.+.35);
    float arms=.5+.5*cos(2.*swing);
    arms=mix(.5,arms,smoothstep(.0035,.014,r)*(1.-smoothstep(.0009,.0024,pixel)));
    vec3 island=vec3(.030,.034,.046)*exp(-r*62.)*(.42+1.16*arms)+vec3(.070,.058,.040)*exp(-r*330.);
    return island*smoothstep(.9982,.9988,facing);
  }

  vec3 daystar(vec3 ray){
    float solar=length(ray-sunAxis);
    return vec3(1.,.93,.84)*(.036*exp(-solar*11.)+.30*exp(-solar*72.)
      +11.*(1.-smoothstep(.0043,.0056,solar)));
  }

  // The band and the spiral keep the same bearings at every stop, which
  // makes them the crew's furthest landmarks.
  vec3 night(vec3 ray){
    float pixel=skyPixel(ray);
    return vec3(.0013,.0018,.0032)+milkyBand(ray,pixel)+farIsland(ray,pixel)+daystar(ray);
  }
`

// The belt is a slab of rubble and dust 4.4 km deep with the ship at its
// middle. Beyond the rocks that are built as objects it is drawn in six
// shells, from 72 km in to 3.2 km. A shell only exists where it lies inside
// the slab, so the far ones close down to a line along the plane and the near
// ones stand wide of it. The far groups of built rock hold still against the
// stars and so does all of this. Only the tumbling moves.
export const belt=`
  uniform int detail;
  const vec3 beltPole=vec3(.1200,.9700,-.2115);
  const vec3 beltSide=vec3(.9924,-.1228,0.);
  const vec3 beltAft=vec3(.0260,.2099,.9775);
  const float beltDeep=2200.;

  vec3 rubbleSeed(vec2 cell,float salt){
    vec3 a=fract(vec3(cell.xyx)*vec3(.1031,.1030,.0973)+salt*.1271);
    a+=dot(a,a.yzx+33.33);
    return fract((a.xxy+a.yzz)*a.zyx);
  }

  // at holds turns round the belt's axis, the sine of the latitude and its
  // cosine. Dust at this range is laid over everything further out. Then each
  // cell of sky holds at most one body, metres across at its true range, lit
  // by the same sun as the hull and hiding what lies behind it. A body
  // smaller than a pixel keeps its light and loses only its shape.
  vec3 beltShell(vec3 sky,vec3 at,vec3 sunHere,vec3 dustLight,float pixel,float range,float cells,float girth,float salt){
    float z=at.y*range/beltDeep;
    if(abs(z)>1.5)return sky;
    float tiles=max(2.,floor(cells*.05+.5));
    float stretch=tiles*.15915494*(1.5+range/12000.);
    vec2 lump=textureLod(grain,vec2(at.x*tiles+salt*.37,at.y*stretch+salt*.21),max(0.,log2(256.*stretch*pixel)-.5)).rg;
    float depth=.052*sqrt(range/3200.)*exp(-2.2*z*z)*(.22+1.6*smoothstep(.30,.74,lump.r));
    sky+=(dustLight-sky)*(1.-exp(-depth));
    float pitch=6.2831853/cells;
    float keep=1.-smoothstep(.20,.40,pixel/pitch);
    vec2 uv=vec2(at.x*cells,at.y/pitch);
    vec2 id=floor(uv);
    vec3 h=rubbleSeed(id,salt);
    // Rubble gathers in swarms and leaves lanes between them.
    float crowd=.78*smoothstep(.36,.66,lump.g)*exp(-1.3*z*z)*(1.-smoothstep(.55,.78,abs(at.y)));
    if(h.z>=crowd||keep<=0.)return sky;
    vec3 g=rubbleSeed(id+vec2(37.,11.),salt+3.1),e=rubbleSeed(id-vec2(19.,53.),salt+7.7);
    float radius=girth*(7.+17.*h.x*h.x*h.x)/range;
    float drawn=max(radius,1.15*pixel);
    vec2 d=(fract(uv)-.5-.74*(g.xy-.5))*pitch*vec2(at.z,1./at.z);
    float resolved=smoothstep(1.2,3.,radius/pixel);
    float spin=6.2831853*e.y+seconds*(e.z-.5)*.34;
    float cs=cos(spin),sn=sin(spin),squash=1.+.85*e.x*resolved;
    vec2 o=vec2(cs*d.x+sn*d.y,(cs*d.y-sn*d.x)*squash)/drawn;
    float rr=dot(o,o),soft=pixel/drawn;
    float cover=1.-smoothstep(1.-soft,1.+soft,sqrt(rr));
    if(cover<=0.)return sky;
    vec3 n=vec3(o.x,o.y*squash,sqrt(max(0.,1.-rr)));
    vec3 stone=mix(vec3(.118,.124,.136),vec3(.270,.184,.130),h.y);
    if(resolved>0.&&detail>0){
      // Broken faces turn with the body, so its light changes as it tumbles.
      vec2 chip=textureLod(grain,o*.19+g.xy*9.,max(0.,log2(48.6*soft))).rg-.5;
      n.xy+=1.1*chip*resolved;
      stone*=1.+.9*chip.x*resolved;
    }
    n=normalize(vec3(cs*n.x-sn*n.y,sn*n.x+cs*n.y,n.z+.05));
    float day=max(0.,dot(n,sunHere));
    // A body with a visible face is dimmed like the furthest built rock. A
    // point keeps the light of its whole face, or the far belt would go out.
    vec3 body=stone*(vec3(1.66,1.49,1.32)*day+vec3(.013,.018,.030))*mix(1.,.30,resolved)*exp(-range*.000006);
    return mix(sky,body,cover*squared(radius/drawn)*keep);
  }

  vec3 beltSky(vec3 ray){
    float pixel=skyPixel(ray);
    vec3 sky=night(ray);
    float lat=dot(ray,beltPole);
    vec2 across=vec2(dot(ray,beltSide),dot(ray,beltAft));
    float level=max(.05,length(across));
    vec3 at=vec3(atan(across.y,across.x+.000001)*.15915494,lat,level);
    // The sun in this pixel's own frame: east along the belt, north, and
    // towards the eye. A body between the ship and the sun shows a crescent.
    float facing=dot(ray,sunAxis);
    vec3 sunHere=vec3((across.x*dot(sunAxis,beltAft)-across.y*dot(sunAxis,beltSide))/level,
      (dot(sunAxis,beltPole)-lat*facing)/level,-facing);
    // Dust throws most of its light forward, so the plane is brightest
    // towards the sun and the rubble there stands against it in silhouette.
    float toward=.5+.5*facing;
    vec3 dustLight=vec3(.190,.145,.100)*(.20+1.15*pow(toward,7.)+2.6*pow(toward,44.)+.10*squared(1.-toward));
    sky=beltShell(sky,at,sunHere,dustLight,pixel,72000.,440.,3.26,5.);
    sky=beltShell(sky,at,sunHere,dustLight,pixel,38000.,272.,2.56,4.);
    sky=beltShell(sky,at,sunHere,dustLight,pixel,20000.,168.,2.00,3.);
    sky=beltShell(sky,at,sunHere,dustLight,pixel,11000.,104.,1.60,2.);
    sky=beltShell(sky,at,sunHere,dustLight,pixel,6000.,64.,1.27,1.);
    return beltShell(sky,at,sunHere,dustLight,pixel,3200.,40.,1.00,0.);
  }
`

// Hydrogen in the arm of the galaxy and, ahead of the bow, one dark column
// against a blue cavity. The column is the landmark for this leg. The hot
// stars of that cavity light every cloud and every lane of dust from the same
// side, which is what sets one in front of another.
export const deep=`
  uniform sampler2D starNursery;
  uniform bool hasReef;
  uniform highp sampler3D vapour;
  const vec3 cavity=vec3(-.3400,-.0350,-.9398);
  const vec3 cavityRight=vec3(.9403,.0000,-.3402);
  const vec3 cavityUp=vec3(-.0119,.9994,-.0329);

  // A young star: a point with the light of a disc, never narrower than the
  // pixel that has to hold it.
  float ember(vec2 d,float pixel){
    float size=max(.0011,1.2*pixel);
    return exp(-dot(d,d)/(size*size))*squared(.0011/size);
  }

  vec3 column(vec3 ray,vec3 sky,float pixel){
    float along=dot(ray,cavity);
    if(along<.74)return sky;
    vec2 q=vec2(dot(ray,cavityRight),dot(ray,cavityUp))/along;
    float open=smoothstep(.74,.84,along);
    float foot=pixel/(along*along);
    vec2 w=textureLod(grain,q*.83+.17,0.).rg-.5;
    vec2 v=q+.049*w;
    float skein=textureLod(grain,v*2.9+.041*w.yx,skyLod(2.9,foot)).r;
    float shred=textureLod(grain,v*9.7+.029*w,skyLod(9.7,foot)).g;
    float fray=textureLod(grain,v*31.+.039*w+.036*vec2(skein,shred),skyLod(31.,foot)).r;
    float hall=exp(-8.*dot(v,v))*open;
    vec3 gas=vec3(.030,.175,.255)*hall*smoothstep(.26,.74,.55*skein+.33*shred+.12*fray)*1.55;
    vec2 s=q-vec2(.055,.085);
    gas+=vec3(.20,.37,.55)*exp(-58.*dot(s,s))*(.45+.8*shred);
    // Five of them stand clear of the column's lit side.
    vec2 young=q-vec2(.082,.098);
    float sparks=1.9*ember(young,foot)+1.1*ember(young-vec2(.013,-.006),foot)+.8*ember(young+vec2(.009,.012),foot)
      +.6*ember(young-vec2(-.004,.019),foot)+.5*ember(young+vec2(.021,-.003),foot);
    gas+=vec3(.72,.86,1.)*sparks*open;
    // Dense dust tapers towards the young stars that are wearing it away.
    // Its edge is frayed, and the side and the crown that face them are lit.
    float middle=v.x+.30*v.y-.045+.075*(skein-.5)+.014*(fray-.5);
    float wide=mix(.135,.030,smoothstep(-.36,.15,v.y))+.040*(shred-.5)+.016*(fray-.5);
    float top=v.y+.05*(skein-.5)+.02*(fray-.5);
    float body=(1.-smoothstep(.72*wide,wide,abs(middle)))*(1.-smoothstep(.115,.150,top));
    float facing=.42+.58*smoothstep(-.6,.6,middle/max(.01,wide));
    float lip=exp(-squared((abs(middle)-wide)*34.))*smoothstep(-.28,.06,v.y)*(1.-smoothstep(.12,.18,v.y));
    float brim=exp(-squared((abs(middle)-wide)*120.))*smoothstep(-.20,.08,v.y)*(1.-smoothstep(.12,.16,top));
    float crown=exp(-squared((top-.128)*70.))*(1.-smoothstep(.6*wide,1.3*wide,abs(middle)));
    sky=(sky+gas)*(1.-.94*body*open);
    return sky+vec3(.44,.25,.17)*hall*(.62*lip*facing+.50*brim*facing*(.5+fray)+.55*crown*(.4+1.2*shred));
  }

  vec3 nebula(vec3 ray){
    float pixel=skyPixel(ray);
    float lat=dot(ray,galaxyPole);
    vec2 st=vec2(dot(ray,galaxyCore),dot(ray,galaxySide));
    float turn=atan(st.y,st.x+.000001)*.15915494;
    float aftward=dot(ray,vec3(.52,-.06,.85));
    // Each scale of gas is carried by the one above it, so a filament follows
    // its cloud. The three large scales are read in space and have no seam or
    // pole. The two finest are read along the arm, where they are needed.
    vec3 p=ray*.61+vec3(.33,.18,.47);
    vec2 bend=textureLod(vapour,p*1.1,0.).rg-.5;
    p+=.037*vec3(bend.x,bend.y,-bend.x-bend.y);
    vec2 mass=textureLod(vapour,p*1.83,0.).rg;
    vec3 pm=p+.011*vec3(mass.x-.5,.5-mass.y,mass.y-mass.x);
    vec2 heap=textureLod(vapour,pm*4.7,0.).rg;
    vec3 pf=pm+.004*vec3(heap.y-.5,heap.x-.5,heap.x-heap.y);
    vec2 wisp=textureLod(vapour,pf*12.3,max(0.,log2(960.*pixel))).rg;
    vec2 q=vec2(turn,lat);
    vec2 fibre=textureLod(grain,q*vec2(44.,9.1)+.024*(wisp-.5)+.013*(heap-.5),skyLod(9.1,pixel)).rg;
    vec2 hair=textureLod(grain,q*vec2(131.,27.)+.027*(fibre-.5)+.016*(wisp-.5),skyLod(27.,pixel)).rg;
    float arm=exp(-5.6*abs(lat+.20*bend.x+.07*(mass.y-.5)));
    float body=.50*mass.x+.28*heap.x+.15*wisp.x+.07*fibre.x;
    float glow=smoothstep(.45,.72,body)*arm;
    // The same cloud one step nearer the cavity. Where it thins that way,
    // this face is lit, and the far face falls into its own shade.
    float lee=mass.x-textureLod(vapour,(p+.03*cavity)*1.83,0.).r;
    float lit=smoothstep(-.05,.05,lee);
    float vein=1.-abs(2.*fibre.y-1.),thread=1.-abs(2.*hair.x-1.);
    float fibrous=.42+1.1*(.66*vein*vein+.34*thread*thread);
    // Red hydrogen lies aft and to starboard, oxygen blue towards the cavity.
    // The hull is lit and mirrored on the same two bearings.
    float cool=smoothstep(.40,.68,.5*mass.y+.32*heap.y+.18*wisp.y-.15*aftward+.04);
    vec3 hue=mix(vec3(.64,.100,.052),vec3(.050,.16,.40),cool);
    vec3 light=hue*glow*sqrt(glow)*fibrous*(.70+.60*lit)*1.05;
    // A bright front stands only on the lit edge of a cloud, drawn out in threads.
    float shock=exp(-squared((body-.50)*16.))*arm;
    light+=mix(vec3(.66,.27,.17),vec3(.30,.50,.62),cool)*shock*smoothstep(-.012,.045,lee)*(.20+1.25*vein*vein*thread)*.55;
    // Thin gas far behind fills the arm, and the old starlight lies behind that.
    light+=vec3(.060,.013,.012)*arm*(.25+.75*smoothstep(.25,.75,bend.y+.5+.4*(mass.y-.5)))*(.65+.35*aftward);
    light+=.55*milkyBand(ray,pixel);
    // Dust in front cuts all of it. Small dense knots stand against the
    // brightest gas, and the edge of a lane that faces the cavity is lit.
    vec3 pd=pm*2.6+vec3(.41,.13,.77);
    float murk=textureLod(vapour,pd,0.).r;
    float dust=.60*murk+.22*heap.y+.12*fibre.x+.06*hair.y;
    float lane=smoothstep(.47,.585,dust)*exp(-3.1*abs(lat+.05));
    float face=smoothstep(0.,.07,murk-textureLod(vapour,pd+.052*cavity,0.).r);
    float brink=exp(-squared((dust-.50)*15.))*arm*(.35+.65*smoothstep(0.,.4,glow));
    float globule=smoothstep(.73,.78,.58*wisp.y+.42*fibre.x+.10*(hair.y-.5))*smoothstep(.25,.6,glow);
    light*=(1.-.93*lane)*(1.-.8*globule);
    light+=mix(vec3(.74,.33,.22),vec3(.36,.55,.70),cool)*brink*face*(.28+1.1*thread*vein)*.42;
    // A fixed bearing beyond the red arm. Gnomonic projection keeps the
    // stars registered across orbit, wide shots and the bridge cameras.
    // There is one cloud complex on the sphere, with no wrapping or flow.
    light*=.34;
    if(hasReef){
      vec3 pole=normalize(vec3(.55,-.24,.80));
      vec3 across=normalize(cross(pole,vec3(0.,1.,0.)));
      vec3 up=cross(across,pole);
      float z=dot(ray,pole);
      vec2 uv=vec2(.5,.5)+vec2(dot(ray,across),-dot(ray,up))*vec2(.527,.767)/max(z,.22);
      vec2 edge=smoothstep(vec2(.345),vec2(.49),abs(uv-.5));
      float gain=(1.-max(edge.x,edge.y))*smoothstep(.45,.69,z);
      if(gain>.0){
        float texels=float(textureSize(starNursery,0).x);
        vec3 reef=textureLod(starNursery,uv,max(0.,log2(pixel*.53*texels/(z*z))-.22)).rgb;
        vec3 distant=.54*reef*reef+.013*reef;
        light=mix(light,distant+light*.056,gain);
      }
    }
    return column(ray,light+.55*(vec3(.0013,.0018,.0032)+farIsland(ray,pixel)+daystar(ray)),pixel);
  }
`

// The ship runs down -Z. Log depth sends both vanishing points to infinity,
// so a streak crosses the whole sky on one track and never respawns in view.
// On entry the stars start as points and draw out while a front passes aft.
// Five layers of streak pass at five speeds. The furthest winds slowly round
// the axis and the nearest are few, broad and quick, so the field has depth
// without anything being moved for the camera.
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
    float ahead=.5-.5*ray.z;
    // Whole numbers of tiles round the axis close the seam at either side.
    vec2 g=textureLod(grain,vec2(uv.x*2.,uv.y*.085-.060*seconds),max(0.,log2(82.*px))).rg-.5;
    vec2 f=textureLod(grain,vec2(uv.x*7.+.022*g.x,uv.y*.173-.15*seconds+.014*g.y),max(0.,log2(285.*px))).rg-.5;
    float s=textureLod(grain,vec2(uv.x*31.+.014*f.x,uv.y*.151-.21*seconds),max(0.,log2(1262.*px))).r-.5;
    // The finest sheets are combed out along the track and run aft fastest.
    vec2 c=textureLod(grain,vec2(uv.x*89.+.018*f.y,uv.y*.123-.34*seconds),max(0.,log2(3626.*px))).rg-.5;
    float bank=dot(spoke,vec2(.61,.79))+.90*g.x+.34*f.y;
    float veil=exp2(-3.2*abs(bank))*(.28+max(0.,.5+1.5*g.y+.9*f.x+.7*s));
    float lip=exp2(-20.*abs(bank+.13+.06*f.x))*max(0.,.6+1.4*f.y+1.1*s);
    float second=exp2(-3.8*abs(dot(spoke,vec2(-.83,.55))+.8*f.x-.2));
    vec3 glow=vec3(.030,.185,.66)*(.46*veil+.85*lip);
    glow+=vec3(.016,.36,.44)*second*max(0.,.3+g.y+.8*f.x+.6*s);
    glow+=vec3(.50,.20,.065)*lip*smoothstep(-.1,.7,spoke.x)*.55;
    // Each bank is a stack of thin sheets with dark lanes between them, so
    // the field has an inside. Both fade to the plain bank where a pixel
    // cannot hold them.
    float comb=clamp(1.+2.1*(c.x+.55*s),.38,2.3);
    float rift=smoothstep(.05,.30,f.y-.55*g.x+.35*c.y);
    glow*=comb*(1.-.55*rift)*.82;
    // Light gathers ahead and thins to violet astern.
    glow*=mix(vec3(.86,.62,.98),vec3(.94,1.05,1.06),ahead);
    // Slow ripples cross the field from bow to stern, a few seconds apart.
    float phase=depth*.42-seconds*.23+.10*g.x;
    float ripple=exp2(-56.*abs(fract(phase)-.5))*max(0.,.45+1.5*f.x+.9*s)*smoothstep(.03,.14,r);
    glow+=vec3(.07,.27,.50)*ripple*.55;
    vec3 sky=vec3(.0022,.0055,.018)+glow*smoothstep(0.,.085,r)*mix(.18,1.,transit);

    sky+=.24*strand(vec2(fract(uv.x+.021*depth),depth),px,2381.,7.2,.21,.060,47.);
    sky+=.38*strand(uv,px,1193.,4.6,.40,.052,3.);
    sky+=1.2*strand(uv,px,487.,1.9,1.,.040,11.);
    sky+=2.3*strand(uv,px,181.,.9,1.9,.024,29.);
    sky+=2.0*strand(uv,px,67.,.52,3.0,.017,71.);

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
