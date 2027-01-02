// Earth's surface and weather for the low orbit pass.
//
// Nothing here displaces a map or bends one noise with another. The survey
// places coasts, banks and weather systems. Cloud stands in two shells at true
// altitude: each is read where the line of sight crosses it and again where
// the sun's ray to the ground crosses it, so tops lean with the view and
// shadows fall down-sun by height over the sun's slope.

export const earthWeatherPars=`
  uniform float detail;
  // One kilometre in Earth radii.
  const float kilometre=.00015696;
  // Each scale of grain is turned against the others, so tiles never line up.
  const mat2 turnCluster=mat2(.7986,.6018,-.6018,.7986);
  const mat2 turnPuff=mat2(.4540,-.8910,.8910,.4540);
  // The trade wind blows from the east-north-east and draws cells out along it.
  const mat2 tradeWind=mat2(.819*150.,-.574*260.,.574*150.,.819*260.);
  // The jet aloft holds another bearing. Ice falls out of it in long fibres.
  const mat2 jetBroad=mat2(.934*6.,.358*52.,-.358*6.,.934*52.);
  const mat2 jetFine=mat2(.934*21.,.358*330.,-.358*21.,.934*330.);

  // A point above the ground, on the flat chart of the visible cap.
  vec2 chart(vec3 p,vec3 east,vec3 north){
    return vec2(dot(p,east),dot(p,north))*inversesqrt(dot(p,p));
  }
  // Length of a straight line from the ground to a shell that much higher,
  // leaving at this cosine from the vertical. Exact on the sphere.
  float climb(float slant,float rise){
    float gain=rise*(2.+rise);
    return gain/(sqrt(slant*slant+gain)+slant);
  }
  // Blue against red: near .75 for open water, below zero for soil and near
  // zero for ice.
  float wetness(vec3 soil){
    return (soil.b-1.02*soil.r)/(soil.b+soil.r+.5*soil.g+.01);
  }
  // Green that neither deep water nor forest has. It is sunlit sand under a
  // few metres of sea.
  float shoal(vec3 soil){
    return soil.g-.225*soil.b-1.6*soil.r;
  }
  // Two channels of one tile change places across the map, so a repeat of the
  // tile is never a repeat of the pattern. Centred, with the grain's spread.
  float motif(vec3 tile,float blend){
    return dot(tile.rg-.5,vec2(1.-blend,blend))*inversesqrt(1.-2.*blend*(1.-blend));
  }
  // Cloud top as a share of the layer's depth. More water builds higher.
  float cloudTop(float excess){
    float e=max(0.,excess);
    return e/(e+.22);
  }
  // Ice in broad bands, combed into narrow fibres. No threshold, no edge.
  float fibres(float wide,float narrow){
    return max(0.,wide-.40)*(.35+1.3*max(0.,narrow-.36));
  }
  // A cubic B-spline from four bilinear reads. One survey texel spans fifty
  // pixels from low orbit and must not show its corners.
  vec4 cubicSurvey(sampler2D map,vec2 uv){
    vec2 size=vec2(textureSize(map,0));
    vec2 st=uv*size-.5,cell=floor(st),f=st-cell;
    vec2 f2=f*f,f3=f2*f;
    vec2 w1=(4.-6.*f2+3.*f3)/6.,w3=f3/6.;
    vec2 share=(1.-3.*f+3.*f2-f3)/6.+w1;
    vec2 lo=(cell-.5+w1/share)/size,hi=(cell+1.5+w3/(1.-share))/size;
    return mix(
      mix(textureLod(map,hi,0.),textureLod(map,vec2(lo.x,hi.y),0.),share.x),
      mix(textureLod(map,vec2(hi.x,lo.y),0.),textureLod(map,lo,0.),share.x),share.y);
  }
`

export const earthWeather=`
    // One pixel's footprint on the chart. Every read of the grain is filtered
    // to it by hand, so a read inside a branch is as clean as one outside.
    vec2 gx=dFdx(q),gy=dFdy(q);
    float pixel=max(length(gx),length(gy)),pixelKm=pixel/kilometre;
    bool rich=detail>.5;

    // Grain at sea level on four separate scales: weather regimes, cloud
    // clusters, ten kilometres of ground and the last kilometre.
    vec3 broad=textureGrad(grain,q*9.1+vec2(.37,.11),gx*9.1,gy*9.1).rgb;
    vec3 cluster=textureGrad(grain,turnCluster*q*47.+vec2(.61,.23),turnCluster*gx*47.,turnCluster*gy*47.).rgb;
    vec3 middle=textureGrad(grain,q*71.,gx*71.,gy*71.).rgb;
    vec2 px=turnPuff*gx*930.,py=turnPuff*gy*930.;
    vec3 small=vec3(.5);
    if(rich)small=textureGrad(grain,turnPuff*q*930.+vec2(.77,.31),px,py).rgb;

    // The survey, read straight. Far off the sampler filters it. Close in it
    // is rebuilt smooth, and open ocean costs one read of the land map.
    vec3 soil=vec3(.004,.013,.036);
    float system=clamp(.16+1.5*(broad.r-.5)+.7*(cluster.g-.5),0.,1.);
    if(hasMaps){
      vec2 uv=surveyUV(n);
      vec2 dx=surveyStep(dFdx(uv)),dy=surveyStep(dFdy(uv));
      vec2 size=vec2(textureSize(terrain,0));
      float texels=max(length(dx*size),length(dy*size));
      float magnified=rich?1.-smoothstep(.12,.45,texels):0.;
      if(magnified<1.){
        soil=textureGrad(terrain,uv,dx,dy).rgb;
        system=textureGrad(weather,uv,dx,dy).r;
      }
      if(magnified>0.){
        system=mix(system,cubicSurvey(weather,uv).r,magnified);
        vec3 probe=textureLod(terrain,uv,1.6).rgb;
        if(wetness(probe)<.70||shoal(probe)>.012)probe=cubicSurvey(terrain,uv).rgb;
        soil=mix(soil,probe,magnified);
      }
    }
    // Slope of the weather across the chart, taken from the smooth survey. It
    // carries the coverage to where a raised or a shadowing layer stands.
    vec2 sx=vec2(dFdx(system),dFdy(system));
    float area=gx.x*gy.y-gx.y*gy.x;
    vec2 trend=vec2(gy.y*sx.x-gx.y*sx.y,gx.x*sx.y-gy.x*sx.x)*(area/(area*area+1e-24))*smoothstep(.05,.25,cosine);

    // Cumulus. The base stands at 650 m. Tops reach two kilometres in the
    // trades and far higher where the survey shows a deep system. The line of
    // sight is followed from the top of the layer to its base.
    float towering=smoothstep(.40,.90,system);
    float base=.65*kilometre,depth=mix(2.1,8.5,towering)*kilometre;
    vec2 qb=chart(n-ray*climb(cosine,base),right,ahead);
    vec2 qt=chart(n-ray*climb(cosine,base+depth),right,ahead);
    vec2 qm=mix(qb,qt,.35);
    if(!rich){qb=qm;qt=qm;}
    // The sun's ray to this piece of ground crosses the layer further up-sun.
    float sunStep=max(mu,.03);
    vec2 qs=chart(n+sunAxis*climb(sunStep,base+.3*depth),right,ahead);

    // Water available to the layer: the survey, then regimes and clusters.
    // Warm land raises a little more than the sea beside it.
    float offshore=smoothstep(.10,.60,wetness(soil));
    float amount=-.235+.66*(system-.12)+.76*(cluster.r-.5)+.74*(broad.r-.5)+.08*(1.-offshore);
    float trade=smoothstep(.40,.60,broad.b),tuft=smoothstep(.38,.62,cluster.b);
    float body=amount+.58*clamp(dot(trend,qm-q),-.2,.2)
      +.9*motif(textureGrad(grain,tradeWind*qm+vec2(.13,.71),tradeWind*gx,tradeWind*gy).rgb,trade);
    float f0=motif(textureGrad(grain,turnPuff*qb*930.+vec2(.29,.83),px,py).rgb,tuft),f1=f0;
    if(rich)f1=motif(textureGrad(grain,turnPuff*qt*930.+vec2(.29,.83),px,py).rgb,tuft);
    float e0=body+.8*f0,e1=body+.8*f1;
    float h0=cloudTop(e0),h1=cloudTop(e1);
    // Height at which the line of sight meets cloud, as a share of the layer.
    float level=h0/(1.+h0-h1);
    float excess=mix(e0,e1,level);

    // What a pixel cannot resolve becomes a spread of thresholds. A far field
    // keeps its true share of cloud and a near edge is one pixel wide.
    float seenPuff=1.-smoothstep(.04,.30,pixel*930.),seenCell=1.-smoothstep(.04,.30,pixel*205.);
    float edge=.030+.4*pixelKm*(.355*seenPuff+.088*seenCell)+.228*sqrt(.64*(1.-seenPuff)+.81*(1.-seenCell));
    float cumulus=smoothstep(-edge,edge,excess);
    level=max(level,.30*(1.-seenCell));
    // Thin cloud spreads between the towers of a cluster.
    float opacity=cumulus*(1.-.65*exp(-8.*level));
    float low=1.-(1.-opacity)*(1.-.20*smoothstep(-.06,.16,body));

    // One step along the tops toward the sun. Cloud that stands above the
    // sun's ray there leaves this flank in shade. A low sun shades more.
    float direct=1.;
    if(low>.004){
      float reach=max(.30*kilometre,1.6*pixel);
      vec2 qh=mix(qb,qt,level)+toSun*reach;
      float hs=cloudTop(body+.8*motif(textureGrad(grain,turnPuff*qh*930.+vec2(.29,.83),px,py).rgb,tuft));
      float rise=max(.02,reach*max(mu,0.)*inversesqrt(max(.0004,1.-mu*mu))/depth);
      float lee=(hs-level)/rise;
      direct=(1.-smoothstep(.15,1.35,lee))*(1.+.14*clamp(-lee,0.,1.));
    }
    // The same field up-sun of the ground is the shadow on it. Thin edges
    // pass half the light and a full tower almost none.
    float es=amount+.58*clamp(dot(trend,qs-q),-.2,.2)
      +.9*motif(textureGrad(grain,tradeWind*qs+vec2(.13,.71),tradeWind*gx,tradeWind*gy).rgb,trade)
      +.8*motif(textureGrad(grain,turnPuff*qs*930.+vec2(.29,.83),px,py).rgb,tuft);
    float pass=1.-smoothstep(-edge,edge,es)*(.24+.64*smoothstep(0.,.14,es));

    // Cirrus at ten and a half kilometres. It leans furthest with the view
    // and throws its shadow furthest. A slanting path crosses more ice.
    float ceiling=10.5*kilometre;
    vec2 qc=chart(n-ray*climb(cosine,ceiling),right,ahead);
    vec2 qz=chart(n+sunAxis*climb(sunStep,ceiling),right,ahead);
    float shield=smoothstep(.47,.70,broad.g+.42*smoothstep(.15,.60,system));
    float w0=textureGrad(grain,jetBroad*qc+vec2(.43,.07),jetBroad*gx,jetBroad*gy).b;
    float z0=textureGrad(grain,jetBroad*qz+vec2(.43,.07),jetBroad*gx,jetBroad*gy).b;
    float w1=.5,z1=.5;
    if(rich&&shield>.004){
      w1=textureGrad(grain,jetFine*qc+vec2(.19,.57),jetFine*gx,jetFine*gy).g;
      z1=textureGrad(grain,jetFine*qz+vec2(.19,.57),jetFine*gx,jetFine*gy).g;
    }
    float veiling=1.-exp(-3.2*shield*fibres(w0,w1)*inversesqrt(cosine*cosine+2.*ceiling));
    float iceShade=exp(-3.2*shield*fibres(z0,z1)*inversesqrt(sunStep*sunStep+2.*ceiling));

    // The shore is the survey's own line. Grain only decides where inside one
    // texel the water stops, which leaves bays, spits and a few islets.
    float wet=wetness(soil)+.45*(middle.g-.5)+.32*(small.b-.5);
    float firm=max(.009,.02*pixelKm);
    float sea=smoothstep(.27-firm,.27+firm,wet);
    float fringe=1.-smoothstep(.27,.36,wet);
    // A bank ends at a wall, so its edge is sharp. On top of it the colour is
    // white sand seen down and back through a few metres of clear water,
    // which takes the red first, then the green.
    float teal=shoal(soil);
    float crisp=max(.0022,.008*pixelKm);
    float bank=smoothstep(.058-crisp,.058+crisp,teal+.055*(middle.b+small.g-1.));
    float metres=34.*exp(-13.*max(0.,teal)+1.5*(middle.b-.5)+1.1*(small.r-.5));
    const vec3 murk=vec3(.62,.125,.06);
    vec3 seabed=vec3(.62,.60,.50)*(bank*exp(-metres*murk)+.5*fringe*fringe*exp(-8.*murk));
    // Deep water is one blue. Plankton greens it a little over whole regions.
    vec3 water=vec3(.0032,.0190,.0580)*mix(vec3(1.),vec3(.86,1.10,1.02),.5*smoothstep(.42,.66,broad.b))+seabed;
    // Far out the sea mirrors the pale sky.
    water=mix(water,vec3(.050,.085,.125),.45*pow(1.-cosine,4.));
    // The sun's track on the water. Wave facets tilt by a few degrees, more
    // where the wind is up, and a rougher sea spreads a wider, fainter track.
    vec3 halfway=normalize(sunAxis-ray);
    float tilt=max(.001,dot(n,halfway));
    tilt*=tilt;
    float chop=mix(.020,.034,smoothstep(.30,.70,.55*broad.b+.45*middle.r))*(1.+.5*(small.r-.5));
    float facets=exp((tilt-1.)/(tilt*chop))/(chop*tilt*tilt);
    float mirror=.02+.98*pow(1.-clamp(dot(-ray,halfway),0.,1.),5.);
    vec3 glitter=vec3(1.,.93,.82)*min(4.,facets*mirror*.25/max(cosine,.12));

    float grey=dot(soil,vec3(.24,.66,.10));
    vec3 land=mix(vec3(grey),soil,1.14)*(.80+.28*middle.g+.16*small.g)*vec3(1.05,1.,.93);
    // Ranges take the sun on one flank. The lower it stands the deeper they cut.
    if(sea<.995){
      float ridge=1.5*(middle.r-textureGrad(grain,(q+toSun*.0008)*71.,gx*71.,gy*71.).r);
      if(rich)ridge+=.9*(small.r-textureGrad(grain,turnPuff*(q+toSun*.00011)*930.+vec2(.77,.31),px,py).r);
      land*=clamp(1.+ridge*(2.5-1.6*max(0.,mu)),.50,1.55);
    }
    vec3 ground=mix(land,water,sea);

    float gain=dusk?1.95:1.34;
    vec3 sunlight=sunPath(mu,1.)*gain;
    float height0=max(0.,mu);
    vec3 dome=vec3(.030,.056,.105)*smoothstep(-.12,.30,mu);
    float sunlit=pass*iceShade;
    lit=ground*(sunlight*height0*sunlit+dome)+glitter*sea*sunlight*sunlit;
    // Cloud scatters light many times, so a shaded flank keeps two fifths of
    // it and a deep tower is whiter than a thin edge. Tops stand above a fifth
    // of the air and hold the sun a little past the ground's sunset.
    vec3 cloud=vec3(.80,.825,.86)*(sunPath(mu+.03,.78)*gain*(.07+.93*max(0.,mu+.02))
      *(.40+.72*direct)*(.35+.65*iceShade)*(.55+.45*(1.-exp(-4.5*level)))+dome*1.25);
    lit=mix(lit,cloud,low);
    // High ice cloud is thin enough to see through and is the last to lose the sun.
    vec3 icy=vec3(.84,.87,.92)*(sunPath(mu+.06,.30)*gain*(.16+.84*max(0.,mu+.05))+dome*1.25);
    lit=mix(lit,icy,veiling);
    float cover=clamp(low+.55*veiling,0.,1.);
`
