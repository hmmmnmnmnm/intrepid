// Kilometres, with the flight level at height zero. Each sky is built from the
// back: dome and high cirrus, distant convection, the surface or the
// deep gas, a low broken field, then the banks the ship is flying between.
// Every texture read names its own mip, so the loops stay stable at any size.
//
// Radiance is set for the film curve the ship is drawn with. Sunlit cloud sits
// just under white and a shaded flank near a sixth of that, so the relief of a
// bank reaches the screen.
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
  // The distant layer lies beyond the close banks. Sample the weather in
  // kilometres along the sight line. A height profile sets the condensation
  // level and thins the crowns. No screen-aligned tiles or height cut-offs.
  vec3 distant(vec3 back,vec3 ray,vec3 eye,float pixel,vec3 haze,
               vec3 shade,vec3 sunlit,float size){
    float slope=ray.y/size;
    float altitude=eye.y/size;
    if((altitude+17.*slope>4.5&&slope>0.)||
       (altitude+17.*slope< -4.5&&slope<0.))return back;
    vec3 sum=vec3(0.);
    float clear=1.;
    float silver=.33*pow(max(0.,dot(ray,sunAxis)),6.);
    int layers=detail==0?6:10;
    for(int i=0;i<10;i++){
      if(i>=layers||clear<.035)break;
      float t=(float(i)+.37)/float(layers);
      float d=17.+t*(26.+19.*t);
      vec3 p=eye+ray*d;
      p.y/=size;
      float h=(p.y+.64)*.35;
      if(abs(h)>1.26)continue;
      // Rotate about the vertical to keep wind rows off the map axes.
      p.xz=mat2(.80,.60,-.60,.80)*p.xz;
      vec3 uv=p*vec3(.036,.055,.042)+vec3(.19,.48,.07);
      vec2 field=textureLod(vapour,uv,0.).rg;
      float body=field.r+.15*(field.g-.50)-.573-.38*h*h;
      if(body<-.16)continue;
      float mip=max(0.,log2(pixel*d*26.));
      vec3 fine=p*.292;
      vec2 tuft=textureLod(vapour,fine,mip).rg;
      float fleck=textureLod(vapour,p*.93,mip+1.2).g;
      float rho=body+.23*(tuft.x-.5)+.14*(tuft.y-.5)+.106*(fleck-.5);
      float opacity=smoothstep(-.024,.132,rho);
      if(opacity<.001)continue;
      vec3 toward=sunAxis;
      toward.xz=mat2(.80,.60,-.60,.80)*toward.xz;
      float lee=textureLod(vapour,uv+.044*toward,0.).r;
      float edge=textureLod(vapour,fine+.043*toward,mip).g;
      float direct=clamp(.59+.41*h+1.6*(field.x-lee)+.74*(tuft.y-edge)+.35*(fleck-.5)-1.51*rho,0.,1.);
      vec3 c=mix(shade,sunlit,direct*(1.+silver));
      float mist=1.-exp(-d*.023);
      sum+=clear*opacity*mix(c,haze,mist);
      clear*=1.-opacity;
    }
    return sum+clear*back;
  }
`

// A bank needs three answers: where its front lies, how tall it stands there
// and how the sun reaches the sample. The march finds the face of each bank
// between two steps, lights it there and keeps that relief for the whole body.
const banks=({path,mass,limits,coarse,erode,light,reach,steps})=>`
  vec2 bank(vec3 p){
    vec2 front=textureLod(grain,p.xz*${mass.scale}+${mass.offset},0.).rg;
    float weight=front.r*.72+front.g*.28;
    ${limits}
    float body=textureLod(vapour,p*${coarse.scale}+${coarse.drift},0.).r;
    float density=body-${coarse.threshold};
    // The flight corridor stays open. Torn vapour inside it is drawn close to
    // the hull by weather.js, where it can pass in front.
    float trade=p.x-${path}+.78*sin(.46*p.z);
    density-=.46*(1.-smoothstep(.70,2.86,abs(trade)));
    density-=.55*(1.-smoothstep(.20,.84,length(vec2(p.x-${path},p.y*1.25))));
    return vec2(density,h);
  }
  // The body after the wind has worked on it. Knobs a tenth of its size stand
  // out of the face and the hollows between them reach back into it.
  float carved(vec3 p,out vec2 cell){
    cell=bank(p);
    if(cell.x<-.135)return cell.x;
    float knobs=textureLod(vapour,p*${erode.scale}+.13*cell.x,0.).g;
    return cell.x+${erode.depth}*(knobs-.55);
  }
  vec4 banked(vec3 ray,vec3 eye,vec3 horizon){
    float end=min(${reach},(ray.y>0.?CEILING-eye.y:eye.y-FLOOR)/max(.004,abs(ray.y)));
    float count=detail==2?${steps[2]}.:detail==1?${steps[1]}.:${steps[0]}.;
    float phase=.02+.96*weave();
    vec3 sum=vec3(0.);
    float clear=1.;
    float sunward=max(0.,dot(ray,sunAxis));
    float silver=1.+2.1*pow(sunward,9.);
    // The last distance known to lie in clear air, and the relief of the face
    // the ray went in by: x how it is turned to the sun, y how far back in a
    // hollow it sits. Every later sample of the same body keeps that relief.
    float before=.06;
    bool inside=false;
    int faces=0;
    vec2 skin=vec2(1.,.85);
    for(int i=0;i<${steps[2]};i++){
      if(float(i)>=count||clear<.025)break;
      float s=(float(i)+phase)/count;
      float dist=.06+(end-.06)*s*(.34+.66*s);
      float ds=(end-.06)*(.34+1.32*s)/count;
      vec3 p=eye+ray*dist;
      vec2 cell;
      float density=carved(p,cell);
      if(density<0.){inside=false;before=dist;continue;}
      vec3 lightFrom=p;
      float span=ds;
      if(!inside){
        inside=true;
        skin=vec2(1.,.85);
        if(faces<2){
          faces++;
          // Halve the gap three times. The face then lies within an eighth of
          // a step, and the slab behind it starts there for every pixel.
          float lo=before,hi=dist,under=-.1,over=density;
          vec2 probe=cell,trial;
          for(int k=0;k<3;k++){
            float mid=.5*(lo+hi),found=carved(eye+ray*mid,trial);
            if(found<0.){lo=mid;under=found;}else{hi=mid;over=found;probe=trial;}
          }
          // The body is smooth at this size. A straight line between the last
          // two probes lands within a few metres of the face.
          hi=mix(lo,hi,clamp(under/(under-over-.00001),0.,1.));
          lightFrom=eye+ray*(hi+.02);
          span=dist-hi+.5*ds;
          float k0=textureLod(vapour,lightFrom*${erode.scale},0.).g;
          float k1=textureLod(vapour,(lightFrom+sunAxis*.085)*${erode.scale},0.).g;
          float c0=textureLod(vapour,lightFrom*${erode.fine},0.).r;
          float c1=textureLod(vapour,(lightFrom+sunAxis*.021)*${erode.fine},0.).r;
          skin=vec2(clamp(1.+${light.relief}*(k0-k1)+${light.grit}*(c0-c1),.30,1.70),
            (1.-.50*smoothstep(-.05,.13,probe.x))*(.82+.36*c0));
        }
      }
      float near1=max(0.,bank(lightFrom+sunAxis*.30).x+.05),far1=max(0.,bank(lightFrom+sunAxis*.98).x+.02);
      // A third look, far up-sun, finds the tower that shades a whole field.
      float beyond=max(0.,bank(lightFrom+sunAxis*2.6).x);
      float shade=near1*${light.near}+far1*${light.far}+beyond*${light.far};
      float direct=.86*exp(-shade)+.14*exp(-shade*.21);
      // Thin edges scatter light forward. The base of a bank sees less sky
      // than its crown.
      float fringe=1.-smoothstep(0.,.16,density);
      vec3 radiance=mix(${light.low},${light.high},clamp(cell.y,0.,1.))*skin.y;
      radiance+=${light.sun}*direct*skin.x*skin.y*(1.+.8*fringe*(silver-1.));
      radiance=mix(radiance,horizon,1.-exp(-dist*${light.haze}));
      float opacity=1.-exp(-density*span*${light.sigma});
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
    float fill=smoothstep(.41,.61,weight)*smoothstep(0.,.08,h)*(1.-.62*h*h);`,
  coarse:{scale:'vec3(.171,.212,.171)',drift:'vec3(0.,.31,0.)',threshold:'(.72-.25*fill)'},
  erode:{scale:'.97',fine:'4.1',depth:'.235'},
  light:{near:'5.4',far:'6.6',sigma:'27.',haze:'.034',relief:'3.0',grit:'1.7',
    low:'vec3(.036,.058,.100)',high:'vec3(.105,.150,.235)',sun:'vec3(.56,.525,.465)'}
})+`
  vec3 dome(vec3 ray,vec3 eye){
    float mu=dot(ray,sunAxis),up=max(0.,ray.y);
    vec3 horizon=mix(vec3(.25,.42,.70),vec3(.95,.82,.62),pow(max(0.,mu),3.5));
    // Air scatters least at right angles to the sun. The blue is deepest there.
    vec3 sky=mix(vec3(.018,.098,.32)*(.84+.30*mu*mu),horizon,exp(-5.1*up));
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
      sky=mix(sky,vec3(.64,.67,.72)+vec3(.46,.38,.25)*pow(max(0.,mu),7.),veil);
    }
    float solar=length(ray-sunAxis);
    return sky+vec3(1.,.90,.72)*(.30*exp(-solar*3.6)+5.5*exp(-solar*33.)+34.*(1.-smoothstep(.0058,.0076,solar)));
  }

  uniform sampler2D coastMap;
  uniform bool hasCoast;
  // Reefs, surf, farmed ground and a harbour town under 4.5 km of clear air.
  // Blocks of 48 m and the wake of a working boat give the coast its size.
  vec3 coast(vec3 ray,vec3 eye,vec3 air,float pixel){
    float D=(4.55+eye.y)/max(.012,-ray.y);
    vec2 p=eye.xz+ray.xz*D;
    float foot=D*pixel*inversesqrt(max(.02,-ray.y));
    vec2 q=p*.017+vec2(.395,.201);
    vec2 fold=textureLod(grain,q*.592,lodFor(.0101,foot)).gr-.5;
    vec2 rock=textureLod(grain,q*1.76+.016*fold,lodFor(.030,foot)).rg-.5;
    vec2 reef=textureLod(grain,q*9.57+.014*rock,lodFor(.163,foot)).gr-.5;
    vec2 surf=textureLod(grain,p*.68,lodFor(.68,foot)).rg-.5;
    vec2 chop=textureLod(grain,p*vec2(3.1,2.3)+.023*surf,lodFor(3.1,foot)).rg-.5;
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
      // Blocks of 48 m between lanes, seven to a ward between avenues. Each
      // ward keeps its own roofing, so the town still reads as districts
      // after the single roofs have closed up with distance.
      vec2 block=lot*21.;
      vec2 within=abs(fract(block)-.5),avenue=abs(fract(block/7.)-.5);
      float id=speck(floor(block)),ward=speck(floor(block/7.)+.37);
      float soft=foot*21.;
      float roof=(1.-smoothstep(.39-soft,.43+soft,max(within.x,within.y)))*step(.14,id);
      roof*=1.-smoothstep(.440-.14*soft,.462+.14*soft,max(avenue.x,avenue.y));
      vec3 tile=mix(vec3(.33,.32,.30),vec3(.30,.17,.115),step(.78,fract(id*7.3+ward)))*(.74+.42*id)*(.80+.40*ward);
      vec3 street=mix(mix(vec3(.105,.102,.098),vec3(.050,.098,.034),.8*step(id,.14)),tile,roof);
      vec3 far=mix(vec3(.215,.200,.180),vec3(.235,.165,.125),step(.5,ward))*(.82+.36*ward);
      vec3 town=mix(street,far,smoothstep(.16,.62,soft));
      hills=mix(hills,town,.86*urban);
    }
    vec3 ground=mix(hills,vec3(.470,.385,.255),.80*(1.-smoothstep(.0195,.0330,height)));
    ground=mix(water,ground,island);

    // Sentinel-2A in WGS84. Fly along the bank with east on the right.
    // Retain the continuous deck beyond the survey instead of tiling islands.
    if(hasCoast){
      vec2 eastSouth=mat2(.883,-.469,.469,.883)*(p-vec2(1.13,0.));
      vec2 chart=vec2(.466,.512)+eastSouth/vec2(41.05,40.98);
      float edge=max(abs(chart.x-.5),abs(chart.y-.5));
      if(edge<.5){
        float texel=41./float(textureSize(coastMap,0).x);
        float mip=max(0.,log2(foot/texel)-.15);
        vec3 measured=textureLod(coastMap,chart,mip).rgb;
        vec3 colour=measured*measured*vec3(.57,.52,.57);
        float wet=smoothstep(.01,.19,measured.b-measured.r);
        float sea=max(wet,1.-smoothstep(.07,.21,max(measured.r,measured.g)));
        colour+=vec3(.002,.016,.054)*sea;
        colour*=1.+sea*(.17*chop.y+.12*surf.x);
        colour+=sea*(vec3(.36,.33,.27)*wash+
            vec3(1.,.9,.72)*1.6*pow(max(0.,dot(reflect(ray,wave),sunAxis)),95.));
        ground=mix(colour,ground,smoothstep(.405,.495,edge));
      }
    }

    // The same banks that stand over the coast shade it, and so does the
    // small cumulus between them, a little over three kilometres down-sun.
    vec2 above=p+sunAxis.xz*(2.95/sunAxis.y);
    vec2 front=textureLod(grain,above*.0213+vec2(.137,.618),1.).rg;
    ground*=1.10-.60*smoothstep(.43,.61,front.r*.72+front.g*.28);
    vec2 under=p+sunAxis.xz*(1.83/sunAxis.y);
    vec2 umbra=textureLod(grain,under*.171,lodFor(.171,foot)+1.).rg;
    float umbraTuft=textureLod(grain,under*.83+.022*umbra,lodFor(.83,foot)+1.).r;
    ground*=1.-.46*smoothstep(.62,.744,.62*umbra.r+.40*umbraTuft);

    // Small trade cumulus stands between the tall banks. Each one is white
    // on the side that faces the sun, grey at its thin edge and blue behind.
    float L=(2.72+eye.y)/max(.012,-ray.y);
    vec2 c=eye.xz+ray.xz*L;
    float cfoot=L*pixel*inversesqrt(max(.02,-ray.y));
    vec2 sunStep=sunAxis.xz*.16;
    vec2 puff=textureLod(grain,c*.171,lodFor(.171,cfoot)).rg;
    float tuft=textureLod(grain,c*.83+.022*puff,lodFor(.83,cfoot)).r;
    float ahead=textureLod(grain,(c+sunStep)*.171,lodFor(.171,cfoot)).r;
    float ahead2=textureLod(grain,(c+sunStep*.45)*.83+.022*puff,lodFor(.83,cfoot)).r;
    float crest=.62*puff.r+.40*tuft;
    float cumulus=smoothstep(.63,.744,crest);
    float face=clamp(.56+3.4*(puff.r-ahead)+2.0*(tuft-ahead2)+1.2*(crest-.62),.06,1.);
    if(hasMaps&&!hasCoast){
      vec2 uv=vec2(.189+c.y*.011,.478+.17*sin(.071*c.x));
      cumulus=max(cumulus,.90*smoothstep(.16,.66,textureLod(weather,uv,1.).r+.42*(tuft-.5)));
    }
    ground=mix(ground,mix(vec3(.070,.105,.175),vec3(.74,.725,.70),face),.93*cumulus);
    vec3 haze=mix(vec3(.075,.190,.420),air,smoothstep(9.,62.,D));
    return mix(ground,haze,1.-exp(-.018*min(D,L*1.5)));
  }

  vec3 cloudscape(vec3 ray){
    vec3 eye=flightEye();
    eye.x+=1.131;
    eye+=flightPosition*.001;
    float pixel=max(.00002,max(length(dFdx(ray)),length(dFdy(ray))));
    vec3 level=normalize(vec3(ray.x,.012,ray.z));
    vec3 air=dome(vec3(level.x,max(ray.y,.012),level.z),eye);
    vec3 back=ray.y>0.?dome(ray,eye):coast(ray,eye,min(air,vec3(1.1)),pixel);
    back=distant(back,ray,eye,pixel,min(air,vec3(1.1)),
      vec3(.095,.146,.23),vec3(.89,.865,.815),1.);
    vec4 near0=banked(ray,eye,vec3(.22,.37,.64)+vec3(.30,.22,.10)*pow(max(0.,dot(ray,sunAxis)),5.));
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
    float fill=smoothstep(.35,.59,upper?front.g:weight)*(1.-.72*h*h);
    h=upper?1.-.45*h:h;`,
  coarse:{scale:'vec3(.121,.187,.152)',drift:'vec3(.010*seconds+.117*p.y,0.,0.)',threshold:'(.733-.267*fill)'},
  erode:{scale:'vec3(.61,.83,.74)',fine:'3.3',depth:'.255'},
  light:{near:'4.6',far:'5.4',sigma:'17.',haze:'.044',relief:'3.0',grit:'1.6',
    low:'vec3(.040,.013,.006)',high:'vec3(.120,.052,.020)',sun:'vec3(.42,.235,.090)'}
})+`
  uniform sampler2D lowerStorm,upperStorm;
  uniform bool hasStorm;
  // Cross the edge of one weather field under cover of a second.
  // Keep the Voyager detail in its own coordinates at all scales.
  vec3 deckColour(vec2 uv,float lod){
    vec2 local=abs(fract(uv)-.5);
    float crossfade=smoothstep(.35,.49,max(local.x,local.y));
    vec3 soft=textureLod(upperStorm,uv*.63+.27,lod).rgb*vec3(.73,.46,.31);
    return mix(textureLod(lowerStorm,uv,lod).rgb,soft,crossfade);
  }
  vec3 belts(vec3 ray,vec3 eye,float pixel){
    float D=3.9/(.070+abs(ray.y));
    vec2 p=eye.xz+ray.xz*D;
    float foot=D*pixel*inversesqrt(.03+abs(ray.y));
    vec2 jet=mat2(.791,.612,-.612,.791)*p;
    float drift=seconds*.0025;
    vec2 uv=jet/vec2(24.,25.)+vec2(.48+drift,.53);
    float lod=max(0.,log2(foot*38.));
    vec2 cells=textureLod(grain,jet*.41,lodFor(.41,foot)).rg-.5;
    vec2 detailCell=textureLod(grain,p*1.72,lodFor(1.72,foot)).rg-.5;
    vec3 gas=vec3(.38,.174,.060)*(1.+.56*cells.y+.20*detailCell.x);
    if(hasStorm){
      if(ray.y>0.)gas=textureLod(upperStorm,jet/34.+vec2(.48-drift,.44),lod).rgb*vec3(.33,.16,.095);
      else gas=deckColour(uv,lod)*vec3(1.15,1.04,1.00);
    }
    gas*=1.+.13*cells.y+.22*detailCell.x;
    if(ray.y<0.){
      vec2 lean=mat2(.791,.612,-.612,.791)*sunAxis.xz;
      float cells1=textureLod(grain,(jet+.13*lean)*.41,lodFor(.41,foot)).r-.5;
      if(hasStorm){
        vec3 ahead=deckColour(uv+.006*lean,lod+.6)*vec3(1.15,1.04,1.);
        gas*=clamp(1.+1.75*dot(gas-ahead,vec3(.32,.57,.11)),.60,1.40);
      }
      vec2 over=p+sunAxis.xz*(3.2/max(.25,sunAxis.y));
      vec2 front=textureLod(grain,over*vec2(.0147,.0269)+vec2(.0011*seconds+.27,.43),1.).rg;
      gas*=.90*clamp(1.+1.3*(cells.x-cells1),.50,1.55)*(1.06-.50*smoothstep(.47,.69,front.r*.72+front.g*.28));
      // Lightning inside the water deck. Two storms, seconds apart, never near.
      for(int i=0;i<2;i++){
        float k=float(i),beat=seconds*.19+.47*k,turnOf=floor(beat),age=fract(beat)*5.3;
        vec2 at=eye.xz+vec2(-7.+15.*speck(vec2(turnOf,k)),-6.-11.*speck(vec2(k+3.,turnOf)));
        float flash=exp(-9.*age)+.55*exp(-17.*abs(age-.21));
        vec2 away=p-at;
        gas+=vec3(.66,.62,.90)*flash*exp(-dot(away,away)*.34)*(.35+1.3*smoothstep(-.1,.3,cells.x))*1.15;
      }
    }
    return max(gas,vec3(.004));
  }
  vec3 cloudscape(vec3 ray){
    vec3 eye=flightEye();
    eye.x+=.48;
    eye+=flightPosition*.001;
    float pixel=max(.00002,max(length(dFdx(ray)),length(dFdy(ray))));
    float mu=max(0.,dot(ray,sunAxis));
    vec3 horizon=vec3(.66,.33,.130)+vec3(.80,.46,.18)*pow(mu,4.);
    vec3 back=mix(belts(ray,eye,pixel),horizon,exp(-abs(ray.y)*8.2));
    back=distant(back,ray,eye,pixel,horizon,
      vec3(.11,.043,.017),vec3(.80,.45,.193),1.26);
    back+=vec3(.70,.44,.23)*pow(mu,26.)+vec3(1.,.72,.44)*9.*exp(-length(ray-sunAxis)*36.);
    vec4 near0=banked(ray,eye,horizon);
    return near0.rgb+near0.a*back;
  }
`
