import {DataUtils,Vector3} from 'three'
import {outpost} from './landscape.js'

// The canyon keeps its surveyed 10.24 km height map. Three sizes are added:
// a 37 km swell so no mesa returns unchanged, ledges, joints and rubble from
// 20 m down to 2 m as real displacement, and grain below one pixel as colour.
//
// Find a level shelf near each seed for the survey works. Searching the map
// once keeps buildings on the rock even if the landforms are revised.
const seeds=[[.864,-1.079],[.394,1.73]]
export function surveySites(map){
  const {data,width:size}=map.image,mask=size-1,cell=.02
  const at=(i,j)=>DataUtils.fromHalfFloat(data[4*((i&mask)+(j&mask)*size)])
  return seeds.map(([x,z])=>{
    const ci=Math.round(x/cell)+size/2,cj=Math.round((z-.28*x)/cell)+size/2
    let best=-Infinity,site=null
    for(let j=cj-7;j<=cj+7;j++)for(let i=ci-7;i<=ci+7;i++){
      let low=Infinity,high=-Infinity
      for(let v=-1;v<=1;v++)for(let u=-1;u<=1;u++){
        const h=at(i+u,j+v)
        low=Math.min(low,h);high=Math.max(high,h)
      }
      const score=at(i,j)-4.5*(high-low)-.0016*Math.hypot(i-ci,j-cj)
      if(score<=best)continue
      best=score
      const u=(i-size/2)*cell
      site=new Vector3(u,low+.0006,(j-size/2)*cell+.28*u)
    }
    return site
  })
}

// Sample the same bilinear, sheared height field as rockUV. The fine
// procedural ledges and distant swell remain visual detail.
export function terrainHeight(map,sites){
  const {width:n,data}=map.image,mask=n-1
  const at=(i,j)=>DataUtils.fromHalfFloat(data[4*((i&mask)+(j&mask)*n)])*1000
  return (x,z)=>{
    const u=x/20+n/2,w=(z-.28*x)/20+n/2
    const i=Math.floor(u),j=Math.floor(w),a=u-i,b=w-j
    let h=(1-b)*((1-a)*at(i,j)+a*at(i+1,j))+b*((1-a)*at(i,j+1)+a*at(i+1,j+1))
    for(const site of sites){
      const dz=z-site.z*1000
      const d=Math.hypot(x-site.x*1000,dz-10240*Math.round(dz/10240))
      if(d<90){
        const k=Math.max(0,(d-42)/48)
        h+=(site.y*1000-.1-h)*(1-k*k*(3-2*k))
      }
    }
    return h
  }
}

const surface=`
  uniform sampler2D badlands;
  uniform vec3 sites[2];
  uniform int detail;

  vec2 rockUV(vec2 p){return vec2(p.x,p.y-.28*p.x)*.09765625+.5009765625;}
  float swell(vec2 p){
    return .31*(textureLod(grain,p*.0271+.13,3.).r-.5)*smoothstep(.55,1.45,abs(p.x));
  }
  vec2 fromSite(vec2 p,int i){
    vec2 d=p-sites[i].xz;
    return vec2(d.x,mod(d.y+5.12,10.24)-5.12);
  }
  // Height and the steepest rise to anything beyond it. The shelf under each
  // survey site has been graded level.
  vec2 crag(vec2 p){
    vec2 field=textureLod(badlands,rockUV(p),0.).rg;
    for(int i=0;i<2;i++)field.x=mix(sites[i].y-.0001,field.x,smoothstep(.042,.090,length(fromSite(p,i))));
    return vec2(field.x+swell(p),field.y+.10);
  }
  // The same map through a cubic B-spline: four reads that take out the
  // creases between its 20 m cells. Only the shading normal uses it. The
  // march keeps the bilinear surface and its proven cone bound.
  float cragSoft(vec2 p){
    vec2 st=rockUV(p)*512.-.5,cell=floor(st),f=st-cell;
    vec2 w0=(1.-f)*(1.-f)*(1.-f)/6.,w3=f*f*f/6.;
    vec2 w1=(4.-6.*f*f+3.*f*f*f)/6.,w2=1.-w0-w1-w3;
    vec2 g0=w0+w1,g1=w2+w3;
    vec2 h0=(cell-.5+w1/g0)/512.,h1=(cell+1.5+w3/g1)/512.;
    float h=g0.y*(g0.x*textureLod(badlands,vec2(h0.x,h0.y),0.).r+g1.x*textureLod(badlands,vec2(h1.x,h0.y),0.).r)
      +g1.y*(g0.x*textureLod(badlands,vec2(h0.x,h1.y),0.).r+g1.x*textureLod(badlands,vec2(h1.x,h1.y),0.).r);
    for(int i=0;i<2;i++)h=mix(sites[i].y-.0001,h,smoothstep(.042,.090,length(fromSite(p,i))));
    return h+swell(p);
  }
  // One tilted bedding plane runs through every spire. A bed keeps its
  // thickness for hundreds of metres, so ledges and colour run level.
  vec2 bedding(vec3 p,vec2 fault){
    return vec2(p.y+.047*p.x-.021*p.z+.014*fault.x,dot(p.xz,vec2(.27,.174)));
  }
  // Hard beds stand out as ledges. Joints split the face into columns, and
  // the blocks they shed collect wherever the ground is level enough.
  float chisel(vec3 p){
    vec2 fault=textureLod(grain,p.xz*.675+p.y*.09,0.).rg-.5;
    vec2 bed=bedding(p,fault);
    float seam=textureLod(grain,bed*vec2(.63,.09),0.).b-.5;
    vec2 joint=textureLod(grain,p.xz*7.1+.034*fault,0.).rg;
    float proud=smoothstep(-.085,.105,seam)-.5;
    float split=1.-smoothstep(0.,.11,abs(joint.x-.5));
    float block=smoothstep(.545,.655,joint.y);
    float keep=smoothstep(.030,.085,length(fromSite(p.xz,0)))*smoothstep(.041,.096,length(fromSite(p.xz,1)));
    return (.0078*proud-.0023*split+.0028*block)*keep;
  }
  float ground(vec3 p,float near0){
    float h=crag(p.xz).x;
    return near0>0.?h+chisel(p)*near0:h;
  }

  // Cone steps cross open air. Inside a thin shell over the map the ray slows
  // and tests the displaced rock. Near misses are kept to smooth the skyline.
  float rockTrace(vec3 eye,vec3 ray,float pixel,out vec2 graze){
    float rate=max(abs(ray.x),abs(ray.z-.28*ray.x));
    float t=.06,last=.06,above=.5,gap=1.;
    float reach=detail==0?1.15:2.4;
    vec2 low=vec2(9.,0.);
    graze=low;
    int limit=detail==2?168:detail==1?132:98;
    bool struck=false,clear=false;
    for(int i=0;i<168;i++){
      if(i>=limit)break;
      vec3 p=eye+ray*t;
      if(p.y>.76||t>=6.35){clear=true;break;}
      vec2 field=crag(p.xz);
      gap=p.y-field.x;
      float w=1.-smoothstep(.42*reach,reach,t),shell=.0112*w;
      float climb=max(.14,rate*field.y-ray.y),advance;
      // A ray that skims a flat summit lengthens its shortest stride.
      float stride=1.+.045*float(i);
      if(gap>=shell){
        advance=max((gap-shell)/climb,(.0016+.0017*t)*stride);
      }else{
        gap-=chisel(p)*w;
        advance=max(gap*.52/(climb+.35),max(.0010,.9*pixel*t)*stride);
      }
      if(gap<=0.){struck=true;break;}
      float pixels=gap/(t*pixel);
      if(pixels<low.x)low=vec2(pixels,t);
      else if(pixels>3.){
        if(low.x<1.&&low.x<graze.x)graze=low;
        low=vec2(pixels,t);
      }
      last=t;above=gap;
      t+=min(advance,.72);
    }
    if(!struck&&!clear)return t;
    if(!struck){
      if(low.x<1.&&low.x<graze.x)graze=low;
      return 6.35;
    }
    float w=1.-smoothstep(.42*reach,reach,t);
    for(int i=0;i<5;i++){
      float middle=mix(last,t,clamp(above/(above-gap),.18,.82));
      vec3 p=eye+ray*middle;
      float h=p.y-ground(p,w);
      if(h>0.){last=middle;above=h;}
      else{t=middle;gap=h;}
    }
    return mix(last,t,clamp(above/(above-gap+.0000001),0.,1.));
  }

  // The ship's own outline, carried down the sun's rays onto the rock. Metres
  // in her frame, so the shadow banks and yaws with her.
  float shipShadow(vec3 offset,float foot){
    vec3 at=cameraPosition+offset*1000.*bodyToWorld,light=sunAxis*bodyToWorld;
    if(light.y<.06||at.y>-4.)return 1.;
    float lit=1.;
    for(int i=0;i<4;i++){
      float s=(-3.1+2.7*float(i)-at.y)/light.y;
      vec3 q=at+light*s;
      float wide=min(9.2+.27*q.z,22.)-.21*max(0.,q.z-72.);
      float d=max(abs(q.x)-wide,max(-q.z,q.z-96.));
      d=max(d,min(2.8-abs(q.x),29.-q.z));
      float soft=.35+s*.0047+foot*600.;
      lit=min(lit,smoothstep(-soft,soft,d));
    }
    float s=(9.6-at.y)/light.y;
    vec3 q=at+light*s;
    float fin=max(abs(abs(q.x)-17.)-1.,max(83.-q.z,q.z-95.));
    float soft=.35+s*.0047+foot*600.;
    return min(lit,smoothstep(-soft,soft,fin));
  }
`

const faces=`
  uniform sampler2D regolithDetail;
  uniform bool hasCrater;
  // Directional relief from a HiRISE survey, not its original lighting.
  // Remove the soft part of the image, retaining only local contrasts.
  // Fold within the valid part of the strip to exclude black projection edges.
  float debris(vec2 st,float lod){
    vec2 at=vec2(.205,.065)+abs(fract(st*.5)*2.-1.)*vec2(.590,.870);
    float mid=textureLod(regolithDetail,at,lod+3.35).r;
    float fineRock=textureLod(regolithDetail,at,lod).r;
    return clamp((fineRock-mid)/max(.24,mid),-.52,.43);
  }
  vec3 stoneAt(vec3 p,vec3 ray,vec3 offset,float foot,float w){
    float e=max(.0020,.85*foot);
    // Landform from the smooth map, ledges and joints from the carving.
    float base=cragSoft(p.xz),bx=cragSoft(p.xz+vec2(e,0.)),bz=cragSoft(p.xz+vec2(0.,e));
    float c0=0.,cx=0.,cy=0.,cz=0.;
    if(w>0.){
      c0=chisel(p)*w;cx=chisel(p+vec3(e,0.,0.))*w;cy=chisel(p+vec3(0.,e,0.))*w;cz=chisel(p+vec3(0.,0.,e))*w;
    }
    float g0=base+c0;
    vec3 normal=normalize(vec3(g0-bx-cx,max(.06*e,e-(cy-c0)),g0-bz-cz));
    vec2 open=textureLod(badlands,rockUV(p.xz),0.).ba;
    float lod=log2(max(.001,256.*foot/max(.29,-dot(normal,ray))));
    vec2 fault=textureLod(grain,p.xz*.675+p.y*.09,max(0.,lod-.57)).rg-.5;
    vec2 bed=bedding(p,fault);
    vec3 seam=textureLod(grain,bed*vec2(.63,.09),max(0.,lod-.67)).rgb-.5;
    float lamina=textureLod(grain,bed*vec2(2.57,.23),max(0.,lod+1.24)).b-.5;
    vec2 q=p.xz+p.y*vec2(-.61,.83);
    vec3 grit=textureLod(grain,q*3.48+.018*fault,max(0.,lod+1.78)).rgb-.5;
    vec2 pebble=textureLod(grain,q*29.,max(0.,lod+4.86)).rg-.5;
    float cliff=1.-smoothstep(.36,.84,normal.y);
    float strata=seam.b+.39*seam.r+.48*lamina;
    vec2 chip=.34*grit.rg+.30*pebble;
    normal=normalize(normal+vec3(chip.x,cliff*(.42*lamina+.22*seam.b),chip.y)*.8);

    // Iron beds, pale sandstone and a dark skin that runs down from the joints.
    float rust=smoothstep(-.24,.22,fault.y+.64*seam.g+.64*cliff*strata+.31*grit.x);
    vec3 stone=mix(vec3(.108,.064,.066),vec3(.405,.168,.074),rust);
    float pale=smoothstep(.082,.26,strata+.21*grit.g);
    stone=mix(stone,vec3(.600,.365,.205),(.12+.55*cliff)*pale);
    stone*=max(.22,.94+.70*grit.g+.45*grit.b+.55*pebble.x+(.28+.74*cliff)*strata);
    float runs=textureLod(grain,vec2(dot(p.xz,vec2(3.1,2.3)),p.y*.37),max(0.,lod+1.6)).r;
    stone*=1.-.36*cliff*smoothstep(.53,.69,runs+.35*grit.y);
    // Scree lies at its own angle along the foot of every wall, sorted into
    // streaks by the chutes that feed it.
    float scree=smoothstep(.50,.66,normal.y)*(1.-smoothstep(.80,.93,normal.y))*(1.-smoothstep(.35,.75,open.x));
    stone=mix(stone,vec3(.330,.205,.140)*(.82+.6*grit.b+.5*pebble.y+.5*(runs-.5)),.7*scree);

    // Wind from the west strips the brow and fills the lee. A dry wash keeps
    // its pale braid along the lowest ground.
    float settle=normal.y-.17*normal.x+.17*grit.x+.10*fault.x;
    float dust=smoothstep(.71,.90,settle)*(1.-.55*smoothstep(.10,.30,abs(pebble.y)+.1));
    vec3 sand=vec3(.385,.215,.118)*(.88+.55*grit.y+.34*pebble.x);
    stone=mix(stone,sand,.80*dust);
    float braid=abs(textureLod(grain,p.xz*vec2(1.9,.47)+.3*fault,max(0.,lod-.4)).r-.5);
    float wash=(1.-smoothstep(-.690,-.610,p.y))*(1.-smoothstep(.012,.052,braid))*smoothstep(.80,.93,normal.y);
    stone=mix(stone,vec3(.505,.375,.265)*(.9+.4*pebble.y),.62*wash);
    float breakup=0.;
    if(hasCrater){
      // Project onto each exposed face so vertical scarps retain scale.
      vec3 wt=normal*normal;wt*=wt;wt/=max(.01,wt.x+wt.y+wt.z);
      float mip=max(0.,log2(foot*1720.));
      vec2 scale=vec2(1.38,.55);
      if(wt.y>.006)breakup+=wt.y*debris(p.xz*scale+vec2(.87,.62),mip);
      if(wt.z>.006)breakup+=wt.z*debris(p.xy*scale+vec2(.29,.45),mip);
      if(wt.x>.006)breakup+=wt.x*debris(p.zy*scale+vec2(.38,.91),mip);
      if(detail>0)breakup+=.52*debris((p.xz+p.y*vec2(.44,-.68))*vec2(.46,.183)+vec2(.17,.29),max(0.,mip-1.58));
      stone*=clamp(1.+1.75*breakup,.22,1.74);
    }
    stone*=1.-.30*wheelTracks(p,foot);

    float sun=max(0.,dot(normal,sunAxis))*open.y*shipShadow(offset,foot);
    float hollow=.62+.38*smoothstep(-.012,.006,c0);
    vec3 bounce=mix(vec3(.036,.015,.014),vec3(.024,.044,.076),normal.y*.5+.5);
    vec3 shade=(bounce+stone*mix(vec3(.118,.096,.094),vec3(.080,.112,.185),normal.y*.5+.5))*(.20+.80*open.x)*hollow;
    return shade*(.94+.5*grit.r+.45*breakup)+stone*vec3(1.80,1.14,.745)*sun;
  }
`

const sky=`
  vec3 rockMoon(vec3 sky,vec3 ray,vec3 axis,float radius,float pixel,float age){
    float along=dot(ray,axis);
    vec3 radial=ray*along-axis;
    float d=length(radial);
    if(along<=0.||d>radius+pixel)return sky;
    vec3 n=radial/radius-ray*sqrt(max(0.,1.-d*d/(radius*radius)));
    vec2 uv=n.xy+n.z*vec2(.317,-.271)+age;
    float lod=max(0.,log2(256.*pixel/radius));
    vec2 basin=textureLod(grain,uv*.66,lod).rg-.5;
    float crags=textureLod(grain,uv*2.87+.17*basin,lod+1.49).g-.5;
    float rim=abs(textureLod(grain,uv*1.43+.3*basin,lod+.5).r-.5);
    float rock=.88+.62*basin.x-.40*abs(basin.y)+.52*crags-.18*(1.-smoothstep(.01,.05,rim));
    float light=sqrt(max(0.,dot(n,sunAxis)+.10*crags))*rock;
    vec3 disc=sky*.72+vec3(.010,.026,.050)+vec3(1.25,1.12,.95)*light;
    return mix(disc,sky,smoothstep(radius-pixel,radius+pixel,d));
  }

  vec3 rockSky(vec3 ray,vec3 eye,float pixel,float sunward){
    float up=max(0.,ray.y);
    vec3 high=mix(vec3(.026,.185,.255),vec3(.009,.036,.098),smoothstep(.25,.93,up));
    vec3 horizon=vec3(.86,.362,.215)+vec3(.74,.475,.228)*sunward;
    vec3 light=mix(high,horizon,exp2(-10.36*up));
    light+=vec3(.105,.021,.070)*exp2(-12.*abs(up-.113));
    light=rockMoon(light,ray,normalize(vec3(-.211,.084,-1.)),.097,pixel,0.);
    light=rockMoon(light,ray,normalize(vec3(.496,.111,1.)),.052,pixel,.37);
    vec2 q=ray.xz/(up+.127)+.178*eye.xz;
    q=mat2(.868,.497,-.497,.868)*q;
    vec2 lane=vec2(.073,.237)*q-vec2(.0031*seconds,0.);
    float lod=max(0.,log2(69.*pixel/((up+.127)*(up+.127))));
    vec2 jet=textureLod(grain,lane,lod).rg-.5;
    float cirrus=textureLod(grain,lane*3.43+.31*jet,lod+1.62).r-.5;
    float wisp=textureLod(grain,lane*vec2(7.9,13.1)+.6*jet,lod+3.3).g-.5;
    float plume=smoothstep(.031,.35,jet.x+.57*cirrus+.30*wisp)*smoothstep(0.,.092,up);
    light=mix(light,vec3(1.10,.650,.405)+.46*sunward,.37*plume);
    float solar=length(ray-sunAxis);
    light+=vec3(1.,.624,.326)*(.55*exp2(-4.2*solar)+3.2*exp2(-32.*solar)+24.*(1.-smoothstep(.0115-pixel,.0115+pixel,solar)));
    if(ray.y>.26)return light;

    // Three ranges, each cooler and flatter than the one in front. Their beds
    // follow the height of the face, so distance never smears into columns.
    vec2 b=ray.xz/max(.001,length(ray.xz));
    vec3 flare=vec3(.54,.315,.135)*sunward;
    float side=.5+.5*dot(b,normalize(sunAxis.xz));
    for(int i=2;i>=0;i--){
      float k=float(i);
      vec2 along=b*(1.13+.47*k)+eye.xz*(.060-.020*k)+.29*k;
      vec2 mass=textureLod(grain,along,1.).rg-.5;
      vec2 tooth=textureLod(grain,b*(5.3+2.9*k)+eye.xz*(.147-.045*k),max(0.,log2(pixel*(1350.+740.*k)))).rg-.5;
      float flank=smoothstep(.12,.85,abs(b.x));
      float peak=-.024+.027*k+.050*flank+.150*max(mass.x,-.17)+.030*tooth.x;
      // Flat caps where a hard bed has held the summit.
      peak=mix(peak,min(peak,.018+.026*k+.05*flank),.72);
      float level=ray.y*(5.1+1.7*k)+.21*mass.y;
      float beds=textureLod(grain,vec2(level,dot(b,vec2(1.7,1.1))+.3*k),max(0.,log2(pixel*(1306.+435.*k)))).b-.5;
      float face=.5+.9*(tooth.y+.4*mass.x)+.30*(side-.5);
      vec3 rock=mix(vec3(.205,.108,.112),vec3(.640,.315,.190),clamp(face+.62*beds,0.,1.));
      vec3 air=mix(vec3(.400,.205,.190),vec3(.620,.305,.245),.5*k)+(.55+.2*k)*flare;
      rock=mix(rock,air,.50+.17*k);
      light=mix(light,rock,smoothstep(ray.y-pixel,ray.y+pixel,peak)*(.97-.06*k));
    }
    return light;
  }
`

export const canyon=surface+outpost+faces+sky+`
  vec3 dusty(vec3 stone,float dist,float sunward){
    vec3 haze=mix(vec3(.170,.125,.165),vec3(.515,.240,.182),smoothstep(.4,6.2,dist));
    haze+=vec3(.455,.236,.122)*sunward;
    return mix(stone,haze,1.-exp2(-dist*(.105+.055*dist)));
  }
  vec3 rockyWorld(vec3 ray){
    vec3 eye=bodyToWorld*(cameraPosition-vec3(0.,1.,48.))*.001;
    eye+=flightPosition*.001;
    float pixel=max(.00001,max(length(dFdx(ray)),length(dFdy(ray))));
    float sunward=pow(max(0.,dot(ray,sunAxis)),5.);
    float reach=detail==0?1.15:2.4;
    vec2 graze;
    float dist=rockTrace(eye,ray,pixel,graze);
    bool open=dist>=6.35;
    vec3 back=vec3(0.);
    if(dist>4.36)back=rockSky(ray,eye,pixel,sunward);
    vec3 view=back;
    if(!open){
      vec3 p=eye+ray*dist;
      view=dusty(stoneAt(p,ray,ray*dist,dist*pixel,1.-smoothstep(.42*reach,reach,dist)),dist,sunward);
    }
    // A ridge that passes within a pixel of the ray covers part of it.
    if(graze.x<1.&&graze.y<dist*.93){
      vec3 p=eye+ray*graze.y;
      vec3 brow=dusty(stoneAt(p,ray,ray*graze.y,graze.y*pixel*1.5,0.),graze.y,sunward);
      view=mix(brow,view,smoothstep(0.,1.,graze.x));
    }
    vec4 works=surveyWorks(eye,ray,pixel,dist);
    if(works.a>0.)view=mix(view,dusty(works.rgb,min(dist,1.2),sunward),works.a);

    // Crosswind lifts low streamers of ochre off the valley floor. They stop
    // at the first rock, so the tall outcrops stand clear of them.
    float crossing=min(.81*dist,(.32+eye.y)/max(.068,-ray.y));
    vec3 mist=eye+crossing*ray;
    vec2 drift=(mist.xz-vec2(.016,.003)*seconds)*vec2(.324,1.17);
    vec2 cloud=textureLod(grain,drift+.17*mist.y,0.).rg-.5;
    float wisp=textureLod(grain,2.74*drift+.38*cloud+.37*mist.y,.37).g-.5;
    float veil=smoothstep(-.127,.292,cloud.x+.57*wisp)*smoothstep(.083,.414,-mist.y);
    view=mix(view,vec3(.575,.295,.150)+.29*sunward,.225*veil);
    return open?view:mix(view,back,smoothstep(4.36,6.35,dist));
  }
`
