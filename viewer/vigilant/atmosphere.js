// Kilometres, with the flight level at height zero. Each sky is built from the
// back: dome and high cirrus, cloud walls on the horizon, the surface or the
// deep gas, a low broken field, then the banks the ship is flying between.
// Every texture read names its own mip, so the loops stay stable at any size.
const shared=`
  uniform highp sampler3D vapour;
  uniform sampler2D weather;
  uniform bool hasMaps;
  uniform int detail;
  float lodFor(float tiles,float foot){return max(0.,log2(256.*tiles*foot));}
  float speck(vec2 p){return fract(sin(dot(p,vec2(41.31,289.17)))*43758.547);}
  vec3 flightEye(){return bodyToWorld*(cameraPosition-vec3(0.,1.,48.))*.001;}
  // Spreads the gaps between steps over neighbouring pixels.
  float weave(){return fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));}
`

// A bank needs three answers: where its front lies, how tall it stands there
// and how the sun reaches the sample. Erosion is added only inside the cloud.
const banks=({path,mass,limits,coarse,erode,light,reach,steps})=>`
  vec2 bank(vec3 p){
    vec2 front=textureLod(grain,p.xz*${mass.scale}+${mass.offset},0.).rg;
    float weight=front.r*.72+front.g*.28;
    ${limits}
    float body=textureLod(vapour,p*${coarse.scale}+${coarse.drift},0.).r;
    float density=body-${coarse.threshold};
    // The flight corridor stays open. Torn vapour inside it is drawn close to
    // the hull by weather.js, where it can pass in front.
    density-=.55*(1.-smoothstep(.20,.84,length(vec2(p.x-${path},p.y*1.25))));
    return vec2(density,h);
  }
  vec4 banked(vec3 ray,vec3 eye,vec3 horizon){
    float end=min(${reach},(ray.y>0.?CEILING-eye.y:eye.y-FLOOR)/max(.004,abs(ray.y)));
    float count=detail==2?${steps[2]}.:detail==1?${steps[1]}.:${steps[0]}.;
    float phase=.20+.60*weave();
    vec3 sum=vec3(0.);
    float clear=1.;
    float sunward=max(0.,dot(ray,sunAxis));
    float silver=1.+2.1*pow(sunward,9.);
    for(int i=0;i<${steps[2]};i++){
      if(float(i)>=count||clear<.025)break;
      float s=(float(i)+phase)/count;
      float dist=.06+(end-.06)*s*(.34+.66*s);
      float ds=(end-.06)*(.34+1.32*s)/count;
      vec3 p=eye+ray*dist;
      vec2 cell=bank(p);
      if(cell.x<-.135)continue;
      float knobs=textureLod(vapour,p*${erode.scale}+.13*cell.x,0.).g;
      float crumbs=textureLod(vapour,p*${erode.fine}+.31*knobs,0.).r;
      float density=cell.x+${erode.depth}*(knobs-.55)+.13*(crumbs-.5);
      if(density<0.)continue;
      float near1=max(0.,bank(p+sunAxis*.30).x+.05),far1=max(0.,bank(p+sunAxis*.98).x+.02);
      float shade=near1*${light.near}+far1*${light.far};
      float direct=.80*exp(-shade)+.20*exp(-shade*.21);
      // Thin edges scatter light forward. Hollows between knobs hold it back.
      float hollow=mix(.60,1.,smoothstep(.30,.74,knobs));
      float fringe=1.-smoothstep(0.,.16,density);
      vec3 radiance=mix(${light.low},${light.high},clamp(cell.y,0.,1.))*(.70+.30*hollow);
      radiance+=${light.sun}*direct*hollow*(.78+.22*crumbs)*(1.+.8*fringe*(silver-1.));
      radiance=mix(radiance,horizon,1.-exp(-dist*${light.haze}));
      float opacity=1.-exp(-density*ds*${light.sigma});
      sum+=clear*opacity*radiance;
      clear*=1.-opacity;
    }
    return vec4(sum,clear);
  }
`

// Trade-wind sky over a reef coast. The shape of the islands is unchanged.
export const maritime=shared+`
  const float CEILING=1.72;
  const float FLOOR=-2.02;
`+banks({
  path:'1.131',reach:'17.',steps:[17,23,33],
  mass:{scale:'.0213',offset:'vec2(.137,.618)'},
  limits:`
    float base=-1.84+.42*(front.g-.5);
    float tall=mix(-1.22,1.60,smoothstep(.49,.69,weight));
    float h=(p.y-base)/(tall-base);
    if(h<0.||h>1.)return vec2(-1.,h);
    float fill=smoothstep(.39,.60,weight)*smoothstep(0.,.08,h)*(1.-.62*h*h);`,
  coarse:{scale:'vec3(.171,.212,.171)',drift:'vec3(0.,.31,0.)',threshold:'(.655-.315*fill)'},
  erode:{scale:'.97',fine:'4.1',depth:'.235'},
  light:{near:'5.4',far:'6.6',sigma:'27.',haze:'.050',
    low:'vec3(.150,.215,.315)',high:'vec3(.375,.490,.650)',sun:'vec3(.93,.865,.755)'}
})+`
  vec3 dome(vec3 ray,vec3 eye){
    float mu=dot(ray,sunAxis),up=max(0.,ray.y);
    vec3 horizon=mix(vec3(.47,.68,.90),vec3(1.16,1.02,.82),pow(max(0.,mu),3.5));
    vec3 sky=mix(vec3(.026,.142,.40),horizon,exp(-5.1*up));
    if(ray.y>.006){
      // Two sheets of ice cloud drift at different heights and bearings.
      vec2 p=eye.xz+ray.xz*(5.4/ray.y),h=eye.xz+ray.xz*(7.9/ray.y);
      float far=1./max(.02,ray.y);
      vec2 comb=textureLod(grain,p*vec2(.016,.058),max(0.,log2(far*.21))).rg;
      float hair=textureLod(grain,p*vec2(.12,.31)+.34*comb,max(0.,log2(far*.9))).g;
      vec2 wool=textureLod(grain,mat2(.80,.60,-.60,.80)*h*.041,max(0.,log2(far*.13))).rg;
      float flakes=textureLod(grain,h*.46+.3*wool,max(0.,log2(far*1.4))).r;
      float cirrus=smoothstep(.42,.80,.66*comb.x+.44*hair);
      float mackerel=smoothstep(.53,.70,wool.x)*smoothstep(.40,.64,flakes);
      // One old condensation trail, already spreading, gives the height away.
      float lane=dot(h,vec2(.83,.56))-8.7+.34*(wool.y-.5);
      float trail=exp(-squared(lane/(.10+.09*wool.x)))*smoothstep(.36,.60,flakes+.12);
      float veil=clamp(.40*cirrus+.24*mackerel+.30*trail,0.,.72)*smoothstep(.006,.15,ray.y);
      sky=mix(sky,vec3(.98,1.,1.04)+vec3(.55,.46,.32)*pow(max(0.,mu),7.),veil);
    }
    float solar=length(ray-sunAxis);
    return sky+vec3(1.,.90,.72)*(.42*exp(-solar*3.6)+5.5*exp(-solar*33.)+34.*(1.-smoothstep(.0058,.0076,solar)));
  }

  // Cloud tops beyond the marched range. They cover the line where a flat
  // field would otherwise meet the sky.
  vec3 walls(vec3 sky,vec3 ray,vec3 eye,float pixel){
    if(abs(ray.y)>.17)return sky;
    vec2 b=ray.xz/max(.001,length(ray.xz));
    vec2 sunFlat=sunAxis.xz/max(.001,length(sunAxis.xz));
    for(int i=1;i>=0;i--){
      float k=float(i);
      vec2 at=b*(1.21+.83*k)+eye.xz*(.0052-.0031*k)+.37*k;
      float mass=textureLod(grain,at,0.).r;
      float heads=textureLod(grain,b*(6.3+5.1*k)+eye.xz*.019,0.).g;
      float curls=textureLod(grain,vec2(dot(b,vec2(23.,17.)),ray.y*(21.+9.*k)),max(0.,log2(pixel*7800.))).r;
      float top=-.016+(.66-.24*k)*squared(max(0.,mass-.315))+(.046-.016*k)*(heads-.5)+.009*(curls-.5);
      float side=.5-.5*dot(b,sunFlat);
      float lit=clamp(.34+.44*side+1.5*(curls-.5)+5.*(ray.y-top*.45),0.,1.);
      vec3 cloud=mix(vec3(.35,.47,.645),vec3(.98,.965,.935),lit);
      cloud=mix(cloud,vec3(.58,.765,.945),.38+.27*k);
      float body=smoothstep(-pixel,pixel,top-ray.y)*smoothstep(-.165,-.030,ray.y);
      sky=mix(sky,cloud,body*(.94-.12*k));
    }
    return sky;
  }

  // Reefs, surf, farmed ground and a harbour town under 4.5 km of clear air.
  // Blocks of 48 m and the wake of a working boat give the coast its size.
  vec3 coast(vec3 ray,vec3 eye,vec3 air,float pixel){
    float D=(4.55+eye.y)/max(.012,-ray.y);
    vec2 p=eye.xz+ray.xz*D;
    float foot=D*pixel*inversesqrt(max(.02,-ray.y));
    vec2 q=p*.017+vec2(.395,.201);
    vec2 fold=textureLod(grain,q*.592,lodFor(.0101,foot)).gr-.5;
    vec2 rock=textureLod(grain,q*1.76+.267*fold,lodFor(.030,foot)).rg-.5;
    vec2 reef=textureLod(grain,q*9.57+.22*rock,lodFor(.163,foot)).gr-.5;
    vec2 surf=textureLod(grain,p*.68,lodFor(.68,foot)).rg-.5;
    vec2 chop=textureLod(grain,p*vec2(3.1,2.3)+.4*surf,lodFor(3.1,foot)).rg-.5;
    float height=.49*fold.x+.45*rock.r+.108*reef.r+.024*surf.x-.067;
    float island=smoothstep(.0165,.0225,height);
    float shoal=smoothstep(-.065,.018,height);

    vec3 water=mix(vec3(.0024,.031,.110),vec3(.006,.205,.226),shoal*shoal*(.80+.9*reef.y));
    water=mix(water,vec3(.225,.345,.285),.62*smoothstep(.62,1.,shoal)*smoothstep(.02,.17,reef.y+.6*surf.y));
    water*=.94+.26*surf.x+.16*chop.x;
    float breaker=smoothstep(.0085,.0150,height+.012*chop.x)*(1.-smoothstep(.0170,.0215,height));
    float wash=0.;
    for(int i=0;i<3;i++){
      float k=float(i);
      vec2 span=vec2(13.7+2.9*k,11.3+3.7*k);
      vec2 c=mod(p+vec2(3.1,5.7)*k+vec2(.006,-.004)*(k-.6)*seconds,span)-.5*span;
      float a=.70+1.9*k;
      vec2 course=vec2(cos(a),sin(a));
      float astern=dot(c,course),side=abs(dot(c,vec2(-course.y,course.x)));
      float trail=step(0.,astern)*exp(-astern*1.7);
      wash+=trail*(.60*exp(-squared((side-.115*astern)/(.007+.011*astern)))+.75*exp(-squared(side/(.007+.013*astern))));
      wash+=1.7*(1.-smoothstep(.010,.016,max(side*2.1,abs(astern+.02)*.50)));
    }
    water+=vec3(.50,.54,.56)*(breaker*smoothstep(-.12,.16,surf.y+chop.y)+min(1.,wash)*(1.-shoal));
    vec3 wave=normalize(vec3(.11*surf.x+.17*chop.x,1.,.11*surf.y+.17*chop.y));
    float fresnel=.02+.98*pow(1.-clamp(-dot(ray,wave),0.,1.),5.);
    water=mix(water,air*.62,.72*fresnel);
    water+=vec3(1.,.90,.70)*pow(max(0.,dot(reflect(ray,wave),sunAxis)),95.)*2.3;

    vec3 hills=mix(vec3(.026,.060,.023),vec3(.145,.122,.058),smoothstep(.061,.24,height));
    hills*=.84+1.75*reef.y+.50*surf.y+.30*chop.x;
    vec2 lot=mat2(.86,.51,-.51,.86)*p;
    float keep=1.-smoothstep(.06,.30,foot*3.6);
    float tone=speck(floor(lot*3.6+.3*rock));
    float farmed=(1.-smoothstep(.070,.125,height))*smoothstep(-.03,.09,fold.y+.4*rock.y);
    hills=mix(hills,mix(vec3(.070,.098,.030),vec3(.215,.180,.078),tone)*(.9+.7*surf.x),.66*farmed*keep);
    float urban=smoothstep(.050,.115,rock.x-.35*reef.x+.10*fold.y)*(1.-smoothstep(.052,.078,height));
    if(urban*island>.01){
      vec2 block=lot*21.;
      vec2 within=abs(fract(block)-.5),avenue=abs(fract(block/7.)-.5);
      float id=speck(floor(block));
      float roof=(1.-smoothstep(.29,.37,max(within.x,within.y)))*step(.26,id);
      roof*=1.-smoothstep(.425,.450,max(avenue.x,avenue.y));
      vec3 tile=mix(vec3(.43,.415,.385),vec3(.335,.165,.105),step(.70,id))*(.66+.62*id);
      vec3 street=mix(vec3(.125,.122,.115),tile,roof);
      vec3 town=mix(street,vec3(.245,.222,.190),smoothstep(.22,.85,foot*21.));
      hills=mix(hills,town,.86*urban);
    }
    vec3 ground=mix(hills,vec3(.470,.385,.255),.80*(1.-smoothstep(.0195,.0330,height)));
    ground=mix(water,ground,island);

    // The same banks that stand over the coast shade it.
    vec2 above=p+sunAxis.xz*(2.95/sunAxis.y);
    vec2 front=textureLod(grain,above*.0213+vec2(.137,.618),1.).rg;
    ground*=1.10-.60*smoothstep(.41,.60,front.r*.72+front.g*.28);

    // Small trade cumulus, lit from one side, stands between the tall banks.
    float L=(2.72+eye.y)/max(.012,-ray.y);
    vec2 c=eye.xz+ray.xz*L;
    float cfoot=L*pixel*inversesqrt(max(.02,-ray.y));
    vec2 sunStep=sunAxis.xz*.16;
    vec2 puff=textureLod(grain,c*.171,lodFor(.171,cfoot)).rg;
    float tuft=textureLod(grain,c*.83+.35*puff,lodFor(.83,cfoot)).r;
    float ahead=textureLod(grain,(c+sunStep)*.171,lodFor(.171,cfoot)).r;
    float ahead2=textureLod(grain,(c+sunStep*.45)*.83+.35*puff,lodFor(.83,cfoot)).r;
    float cumulus=smoothstep(.545,.66,.62*puff.r+.40*tuft);
    float face=clamp(.58+3.1*(puff.r-ahead)+1.7*(tuft-ahead2),.10,1.);
    if(hasMaps){
      vec2 uv=vec2(.189+c.y*.011,.478+.17*sin(.071*c.x));
      cumulus=max(cumulus,.90*smoothstep(.16,.66,textureLod(weather,uv,1.).r+.42*(tuft-.5)));
    }
    ground=mix(ground,mix(vec3(.235,.325,.470),vec3(1.,.985,.955),face),.93*cumulus);
    vec3 haze=mix(vec3(.105,.255,.515),air,smoothstep(9.,62.,D));
    return mix(ground,haze,1.-exp(-.028*min(D,L*1.5)));
  }

  vec3 cloudscape(vec3 ray){
    vec3 eye=flightEye();
    eye.x+=1.131;
    eye.z-=.196*seconds;
    float pixel=max(.00002,max(length(dFdx(ray)),length(dFdy(ray))));
    vec3 level=normalize(vec3(ray.x,.012,ray.z));
    vec3 air=dome(vec3(level.x,max(ray.y,.012),level.z),eye);
    vec3 back=ray.y>0.?dome(ray,eye):coast(ray,eye,min(air,vec3(1.1)),pixel);
    back=walls(back,ray,eye,pixel);
    vec4 near0=banked(ray,eye,vec3(.58,.765,.945)+vec3(.34,.25,.11)*pow(max(0.,dot(ray,sunAxis)),5.));
    return near0.rgb+near0.a*back;
  }
`

// Ammonia cloud above, a dark water deck beneath, and the ship in the clear
// lane between. Bands run across the track and shear against each other.
export const giantSky=shared+`
  const float CEILING=2.55;
  const float FLOOR=-2.75;
`+banks({
  path:'.48',reach:'19.',steps:[16,22,32],
  mass:{scale:'vec2(.0147,.0269)',offset:'vec2(.0011*seconds+.27,.43)'},
  limits:`
    // Towers climb from the deep deck. Ragged shelves hang from the upper one.
    bool upper=p.y>.55;
    float base=upper?2.55:-2.75;
    float tall=upper?mix(2.10,1.02,smoothstep(.47,.68,front.g)):mix(-1.95,1.10,smoothstep(.50,.72,weight));
    float h=(p.y-base)/(tall-base);
    if(h<0.||h>1.)return vec2(-1.,h);
    float fill=smoothstep(.34,.58,upper?front.g:weight)*(1.-.72*h*h);
    h=upper?1.-.45*h:h;`,
  coarse:{scale:'vec3(.121,.187,.152)',drift:'vec3(.010*seconds+.117*p.y,0.,0.)',threshold:'(.64-.30*fill)'},
  erode:{scale:'vec3(.61,.83,.74)',fine:'3.3',depth:'.255'},
  light:{near:'4.6',far:'5.4',sigma:'17.',haze:'.066',
    low:'vec3(.150,.040,.018)',high:'vec3(.465,.215,.098)',sun:'vec3(1.02,.655,.335)'}
})+`
  vec3 belts(vec3 ray,vec3 eye,float pixel){
    float D=3.9/(.070+abs(ray.y));
    vec2 p=eye.xz+ray.xz*D;
    float foot=D*pixel*inversesqrt(.03+abs(ray.y));
    vec2 jet=mat2(.791,.612,-.612,.791)*p;
    // One long-lived oval turns in the shear between two bands.
    vec2 centre=vec2(-1.49,8.23);
    vec2 r=(jet-centre)*vec2(.50,1.17);
    float d2=dot(r,r);
    float twist=(2.9+.45*sin(.17*seconds))*exp(-d2*.48);
    jet=centre+mat2(cos(twist),sin(twist),-sin(twist),cos(twist))*r/vec2(.50,1.17);
    vec2 shear=textureLod(grain,jet*vec2(.024,.061)+vec2(.014*seconds,0.),lodFor(.061,foot)).rg-.5;
    vec2 uv=vec2(.027*jet.x+.026*seconds+.14*shear.x,.123*jet.y+.54*shear.y);
    vec2 eddy=textureLod(grain,uv,lodFor(.123,foot)).rg-.5;
    vec2 stream=textureLod(grain,uv*vec2(1.67,3.2)+.37*eddy,lodFor(.39,foot)).rg-.5;
    float threads=textureLod(grain,vec2(uv.y*.55+.17*eddy.x,.36*uv.x),lodFor(.07,foot)).b-.5;
    vec2 cells=textureLod(grain,uv*vec2(8.3,5.8)+1.32*stream+.37*shear,lodFor(.71,foot)).rg-.5;
    vec2 froth=textureLod(grain,uv*vec2(23.,17.)+.8*cells,lodFor(2.1,foot)).gr-.5;
    float lane=.465+1.43*shear.x+.77*eddy.x+.41*stream.y+.27*threads+.16*cells.x+.09*froth.x;
    vec3 gas=mix(vec3(.030,.0105,.0135),vec3(.460,.118,.030),smoothstep(.071,.61,lane));
    gas=mix(gas,vec3(1.18,.785,.505),smoothstep(.53,.90,lane));
    gas=mix(gas,vec3(.520,.132,.036),.80*exp(-d2*1.55));
    gas*=.70+.62*stream.x+.40*shear.y+.44*cells.y+.34*froth.y;
    gas+=vec3(.34,.205,.135)*smoothstep(.09,.34,cells.x+.6*froth.x+.4*stream.x);
    // Lightning inside the water deck. Two storms, seconds apart, never near.
    if(ray.y<0.)for(int i=0;i<2;i++){
      float k=float(i),beat=seconds*.19+.47*k,turnOf=floor(beat),age=fract(beat)*5.3;
      vec2 at=eye.xz+vec2(-7.+15.*speck(vec2(turnOf,k)),-6.-11.*speck(vec2(k+3.,turnOf)));
      float flash=exp(-9.*age)+.55*exp(-17.*abs(age-.21));
      vec2 away=p-at;
      gas+=vec3(.66,.62,.90)*flash*exp(-dot(away,away)*.34)*(.35+1.3*smoothstep(-.1,.3,cells.x))*1.15;
    }
    if(ray.y>0.)gas*=vec3(.52,.43,.44);
    return max(gas,vec3(.004));
  }
  vec3 cloudscape(vec3 ray){
    vec3 eye=flightEye();
    eye.x+=.48;
    eye.z-=.196*seconds;
    float pixel=max(.00002,max(length(dFdx(ray)),length(dFdy(ray))));
    float mu=max(0.,dot(ray,sunAxis));
    vec3 horizon=vec3(.90,.445,.180)+vec3(1.05,.60,.235)*pow(mu,4.);
    vec3 back=mix(belts(ray,eye,pixel),horizon,exp(-abs(ray.y)*8.2));
    // Distant anvils stand in the haze and hide the edge of the marched range.
    vec2 b=ray.xz/max(.001,length(ray.xz));
    for(int i=1;i>=0;i--){
      float k=float(i);
      float mass=textureLod(grain,b*(1.07+.71*k)+eye.xz*(.0047-.0026*k)+.41*k,0.).g;
      float heads=textureLod(grain,b*(5.1+4.3*k)+eye.xz*.016,0.).r;
      float curls=textureLod(grain,vec2(dot(b,vec2(19.,14.)),ray.y*17.),max(0.,log2(pixel*6400.))).g;
      float top=-.030+(.92-.34*k)*squared(max(0.,mass-.31))+.050*(heads-.5)+.010*(curls-.5);
      float body=smoothstep(-pixel,pixel,top-ray.y)*smoothstep(-.21,-.045,ray.y);
      float lit=clamp(.24+1.6*(curls-.5)+4.4*(ray.y-.4*top)+.30*(1.-mu),0.,1.);
      vec3 cloud=mix(vec3(.290,.108,.046),vec3(1.10,.69,.36),lit);
      back=mix(back,mix(cloud,horizon,.46+.24*k),body*(.90-.14*k));
    }
    back+=vec3(.90,.57,.30)*pow(mu,26.)+vec3(1.,.72,.44)*9.*exp(-length(ray-sunAxis)*36.);
    vec4 near0=banked(ray,eye,horizon);
    return near0.rgb+near0.a*back;
  }
`
