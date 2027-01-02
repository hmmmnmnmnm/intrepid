// Survey works in the canyon. A 38 m lattice mast and its instrument hut stand
// on a mesa. Two shelter modules, a parked carrier and a marked pad occupy the
// lower bench. They are solved along the same view ray as the rock, in
// kilometres, so a cliff can hide them and haze treats them alike.
//
// Sizes: door 2.1 m, hut 6.4 x 4 x 3.2 m, module 13 x 4.4 x 3.8 m, pad 30 m.
export const outpost=`
  vec2 siteTurn(vec2 p,int i){
    float a=i==0?.62:-.38,c=cos(a),s=sin(a);
    return vec2(c*p.x+s*p.y,c*p.y-s*p.x);
  }
  float toLine(vec2 p,vec2 a,vec2 b){
    vec2 d=b-a;
    return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.));
  }
  // Paired wheel marks from each door to the edge of its shelf. At range they
  // merge into one pale scar before they fade.
  float wheelTracks(vec3 p,float foot){
    float mark=0.;
    for(int i=0;i<2;i++){
      vec2 q=fromSite(p.xz,i);
      if(dot(q,q)>.0484)continue;
      q=siteTurn(q,i);
      float side=i==0?1.:-1.;
      float d=toLine(q,vec2(-.010,.009),vec2(-.034,.021*side));
      d=min(d,toLine(q,vec2(-.034,.021*side),vec2(-.071,.014)));
      d=min(d,toLine(q,vec2(-.071,.014),vec2(-.128,.047*side)));
      float soft=.0004+foot;
      float pair=1.-smoothstep(.0003,.0003+soft,abs(d-.0010)-.00022);
      float scar=1.-smoothstep(.0012,.0026+soft,d);
      mark=max(mark,mix(pair,.55*scar,smoothstep(.0003,.0012,foot))*(1.-smoothstep(.09,.19,length(q))));
    }
    return mark;
  }

  float slab(vec3 o,vec3 d,vec3 size,out vec3 n){
    vec3 m=1./(d+vec3(.0000007,.0000011,.0000013));
    vec3 k=abs(m)*size,a=-m*o-k,b=-m*o+k;
    float near0=max(max(a.x,a.y),a.z),far0=min(min(b.x,b.y),b.z);
    n=vec3(0.,1.,0.);
    if(near0>far0||near0<0.)return 100.;
    n=-sign(d)*step(a.yzx,a.xyz)*step(a.zxy,a.xyz);
    return near0;
  }

  // Colour and cover of whatever stands in front of the rock on this ray.
  vec4 surveyWorks(vec3 eye,vec3 ray,float pixel,float limit){
    vec4 found=vec4(0.);
    float nearest=limit;
    for(int i=0;i<2;i++){
      vec3 s=sites[i];
      vec2 flat0=-fromSite(eye.xz,i);
      s=vec3(flat0.x,s.y+swell(eye.xz+flat0)-eye.y,flat0.y);
      vec3 heart=s+vec3(0.,.018,0.);
      float along=dot(heart,ray);
      if(along<.05||along>nearest+.06||length(heart-ray*along)>.046)continue;
      // Work in the frame of the site, with doors facing local +z.
      vec3 o=-s,d=ray,light=sunAxis;
      o.xz=siteTurn(o.xz,i);d.xz=siteTurn(d.xz,i);light.xz=siteTurn(light.xz,i);
      vec3 n,hitN=vec3(0.,1.,0.),paint=vec3(0.);
      float hit=100.,glow=0.;
      for(int k=0;k<3;k++){
        vec3 at=i==0?(k==0?vec3(.0070,.0016,.0030):k==1?vec3(-.0105,.00125,.0085):vec3(.0070,.0041,.0030))
                    :(k==0?vec3(.0000,.0021,.0000):k==1?vec3(.0125,.0018,.0102):vec3(-.0130,.00145,.0105));
        vec3 size=i==0?(k==0?vec3(.0032,.0016,.0020):k==1?vec3(.0024,.00105,.0011):vec3(.0025,.00008,.0015))
                      :(k==0?vec3(.0065,.0019,.0022):k==1?vec3(.0041,.0016,.0020):vec3(.0031,.00125,.0013));
        float t=slab(o-at,d,size,n);
        if(t>=hit)continue;
        hit=t;hitN=n;
        vec3 q=(o+d*t-at)/size;
        bool vehicle=i==0?k==1:k==2;
        bool panel=i==0&&k==2;
        paint=vehicle?vec3(.36,.215,.055):panel?vec3(.018,.026,.048):vec3(.46,.425,.365);
        glow=0.;
        if(!panel&&abs(n.y)<.5){
          // A dark skirt, one seam per bay and a lit strip at standing height.
          float skirt=1.-smoothstep(-.86,-.76,q.y);
          float u=abs(n.x)>.5?q.z*size.z:q.x*size.x;
          float seam=1.-smoothstep(.00005,.00005+t*pixel,abs(fract(u/.0022+.5)-.5)*.0022);
          paint*=(1.-.62*skirt)*(1.-.34*seam);
          float pane=step(abs(q.y-.24),vehicle?.34:.17)*step(.5,n.z+.6*float(vehicle))*step(abs(fract(u/.0022)-.5),.34);
          paint=mix(paint,vec3(.030,.036,.044),pane);
          glow=pane*(vehicle?.10:.85);
        }
      }
      if(hit<nearest&&hit<50.){
        vec3 above=vec3(.20,.20,.235)*(.55+.45*hitN.y);
        vec3 lit=paint*(vec3(1.80,1.14,.745)*max(0.,dot(hitN,light))+above)+glow*vec3(1.05,.66,.30);
        found=vec4(lit,1.);
        nearest=hit;
      }
      // Landing circle and its cross on the lower bench. Flat to the ground.
      if(i==1&&d.y<-.002){
        float t=(.0005-o.y)/d.y;
        vec2 q=(o+d*t).xz-vec2(-.0035,-.0205);
        float r=length(q),soft=max(.00012,t*pixel);
        if(t>0.&&t<nearest&&r<.0152+soft){
          float ring=1.-smoothstep(.00035,.00035+soft,abs(r-.0132));
          vec2 m=abs(q);
          float cross0=1.-smoothstep(.00042,.00042+soft,min(m.x,m.y)+step(.0062,r));
          vec3 pad=mix(vec3(.165,.148,.138),vec3(.62,.56,.47),max(ring,cross0));
          pad*=vec3(1.80,1.14,.745)*max(0.,light.y)+vec3(.20,.20,.235);
          found=mix(found,vec4(pad,1.),1.-smoothstep(.0152,.0152+soft,r));
          nearest=min(nearest,t);
        }
      }
      if(i==0){
        // The mast is thinner than a pixel at most ranges, so integrate it.
        float flat1=max(.000001,dot(d.xz,d.xz));
        float t=-dot(o.xz,d.xz)/flat1;
        float y=o.y+d.y*t,tall=clamp(y/.038,0.,1.);
        if(t>0.&&t<nearest&&y>-.001&&y<.0385){
          float off=abs(o.x*d.z-o.z*d.x)/sqrt(flat1);
          float wide=mix(.00135,.00040,tall),soft=max(.00002,t*pixel);
          float body=clamp((wide-off)/soft+.5,0.,1.)*min(1.,2.*wide/soft);
          // Legs at the edges and one diagonal to each 2.4 m bay.
          float bay=fract(y/.0024),lean=off/max(.00001,wide);
          float web=max(smoothstep(.68,.86,lean),1.-smoothstep(.10,.24,abs(abs(bay*2.-1.)-lean)));
          float seen=1.-smoothstep(.0006,.0016,soft);
          body*=mix(.48,max(.10,web),seen);
          vec3 band=mix(vec3(.44,.070,.040),vec3(.60,.575,.53),step(.5,fract(y/.0110)));
          vec3 lit=band*(vec3(1.80,1.14,.745)*.52+vec3(.20,.20,.235));
          // Instrument arms at two heights and a strobe on the crown.
          float arm=step(abs(abs(y-.0245)-.0065),.00022)*(1.-smoothstep(.0046,.0050,off));
          lit=mix(lit,vec3(.24,.235,.23),arm);
          body=max(body,.8*arm*min(1.,.00044/soft));
          found=mix(found,vec4(lit,1.),body);
        }
        vec3 crown=s+vec3(0.,.0384,0.);
        float cAlong=dot(crown,ray);
        if(cAlong>0.&&cAlong<limit){
          float r=length(crown-ray*cAlong)/max(.00055,cAlong*pixel*1.3);
          float beat=fract(seconds*.62);
          float flash=exp(-22.*beat)+.7*exp(-90.*squared(beat-.17))*step(.1,beat);
          vec3 lamp=vec3(3.2,.55,.28)*(.10+flash)*exp(-r*r);
          found=vec4(found.rgb*found.a+lamp,min(1.,found.a+.9*exp(-r*r)*(.10+flash)));
          found.rgb/=max(.0001,found.a);
        }
      }
    }
    return found;
  }
`
