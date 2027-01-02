import * as T from 'three'
import {layers} from './stock.js'

// Close work. stock.js says how a surface was made. This says how the part was
// finished, fitted and handled, at the scale of a bolt head or a thumb.
//
// Wiring in finish.js, for worn materials that are not hull plate:
//   const craft=worn&&!plate?metallurgy(key):null
//   cache key    +(craft?craft.program:'')
//   uniforms     Object.assign(shader.uniforms,…,craft?.uniforms)
//   globals      declarations+finishPars+(craft?.pars||'')+shader.fragmentShader
//   surface      craft.body goes just before '// Hold bare metal off a mirror'
//
// A shop is one program. Its strings never vary with the key, so materials that
// share a shop share a program and differ only in metStock. Keys that are not
// listed return empty strings and stay on the stock program.
//
// pars sits above lampPars, so it may not name soles, finishFoot or roomAt. The
// body runs inside main and can. It leaves its answer in diffuseColor,
// metalnessFactor, r, tilt, hidden, open, lookN, curl, turned and grime. After
// this point finish.js reads grime only to weaken the grooved highlight, so a
// negative value there means a freshly cut face.

const tools=`
uniform vec4 metStock;
const vec3 metUp=vec3(0.,1.,0.);
// Share of a pixel f wide that lies under a stroke of half width h, x from its
// middle. A line finer than the pixel keeps its weight and does not crawl.
float metLine(float x,float h,float f){return clamp((h-abs(x))/f+.5,0.,min(1.,2.*h/f));}
// The same for a single edge. Positive x is inside.
float metStep(float x,float f){return clamp(x/f+.5,0.,1.);}
// Width of this pixel measured along one direction on the part.
float metSpan(vec3 a,vec3 b,vec3 way){return max(1.e-6,abs(dot(a,way))+abs(dot(b,way)));}
float metHash(float n){n=fract(n*.1031+.137);n*=n+33.33;n*=n+n;return fract(n);}
`
// The ten bed feed stations, in the u, v and w of feed_station.py. w of the
// result numbers the bay from 1, or is zero anywhere else in the ship.
const station=`
vec4 metBay(vec3 p,float sole){
  float d=p.x<0.?-1.:1.,i=clamp(floor((abs(p.x)-1.79)/1.176+.5),0.,4.);
  vec3 q=vec3(p.x-d*(1.79+1.176*i),p.y-sole,p.z-50.31);
  bool home=abs(q.x)<.489&&abs(q.y-.580)<.185&&abs(q.z-.195)<.155;
  return vec4(q,home?1.+i+(d>0.?5.:0.):0.);
}
// Flow arrow along +x, 17 mm long at size 1.
float metArrow(vec2 p,float size,float f){
  p/=size;f/=size;
  float shaft=metLine(p.y,.0016,f)*metLine(p.x+.0040,.0045,f);
  float tip=metStep(.0056*(1.-p.x/.0085)-abs(p.y),f)*metStep(p.x,f);
  return max(shaft,tip)*min(1.,.006/f);
}
`
// A run comes off the bulkhead, turns once through R and goes in to the valve.
// x is the distance along its centre line from the start of the bend and y the
// offset out of the bend. e points out of the bend in the plane of the run.
const bentRun=`
vec2 metRun(vec2 g,float R,out vec2 e){
  if(g.y<0.){e=vec2(1.,0.);return vec2(g.y,g.x-R);}
  if(g.x<0.){e=vec2(0.,1.);return vec2(1.5708*R-g.x,g.y-R);}
  float L=max(length(g),1.e-5);
  e=g/L;
  return vec2(R*atan(g.y,g.x),L-R);
}
`
// The nearest quarter-turn handle from plant_fit.lever, in the frame of its own
// face: right, up and out from the grip axis. A handle turns by rewriting its
// vertices, so a mark fixed in the ship would slide over it. length(arm.xy) and
// arm.z do not change through the stroke. make holds the radius of the index
// ring, the letter size, and the start and length of the sleeve.
const handle=`
bool metHand(vec3 p,vec3 sole,out vec3 arm,out vec3 right,out vec4 make){
  float d=p.x<0.?-1.:1.,up=p.y-sole.y;
  float u=p.x-d*(1.79+1.176*clamp(floor((abs(p.x)-1.79)/1.176+.5),0.,4.));
  arm=vec3(9.);right=vec3(1.,0.,0.);make=vec4(0.);
  if(abs(p.z-50.69)<.13&&abs(up-.613)<.29){
    // An open graphite handle reaches 27 mm past the middle of the station.
    arm=vec3(u<.06?u+.245:u-.245,up-.613,p.z-50.733);
    make=vec4(.100,.015,.131,.132);
    return true;
  }
  if(abs(p.z-61.87)<.12&&abs(up-.716)<.16&&abs(u)<.16){
    arm=vec3(u,up-.716,p.z-61.899);
    make=vec4(.062,.011,.056,.075);
    return true;
  }
  if(abs(p.z-61.56)<.12&&abs(up-1.273)<.20&&abs(p.x-7.6)<.20){
    arm=vec3(p.x-7.6,up-1.273,p.z-61.6);
    make=vec4(.075,.013,.071,.085);
    return true;
  }
  if(abs(abs(p.x)-3.76)<.12&&abs(p.y-sole.x-1.238)<.23&&abs(p.z-33.98)<.54){
    float v=d*(p.z-33.98);
    right=vec3(0.,0.,d);
    arm=vec3(v<0.?v+.3:v-.3,p.y-sole.x-1.238,3.724-abs(p.x));
    make=vec4(.085,.013,.086,.105);
    return true;
  }
  return false;
}
`
// finish.js averages the bend over both screen axes, which halves it on a pipe.
// Measure square to the axis here, so that 1/curve is the radius in metres.
const measure=`
 vec3 shipX=vFinishAxes*px,shipY=vFinishAxes*py,lean=vec3(0.);
 vec3 about=curl*inversesqrt(max(dot(curl,curl),1.e-12));
 float curve=(abs(dot(nx,about))+abs(dot(ny,about)))/max(1.e-7,abs(dot(ex,about))+abs(dot(ey,about)));
 if(bend<0.)curve=0.;
 float grey=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
`
// lean is the slope of the drawn relief, in ship axes.
const settle=`
 lookN=normalize(lookN-mat3(viewMatrix)*lean);
`

// Lines. Water runs in a sewn glass-cloth jacket, closed with a stitched flap
// and press studs. Graphite runs in bare duct, pressed in halves and welded.
// Colour is left to one identification band on each.
const pipe=`
 {
 ${measure}
 bool wet=metStock.x>.5,fitted=false;
 // Sight columns on the spine and the isolate buttons on the converter desks
 // share these materials. They are read from across the room, so keep them.
 bool told=abs(here.x)<.9||(abs(abs(here.x)-11.)<.85&&abs(rise-.944)<.08);
 float mute=told?0.:1.-smoothstep(115.,150.,curve);
 // Flat water blue is a level behind a window. Leave every one as drawn.
 if(wet)mute*=smoothstep(.5,2.,curve);
 diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(grey),diffuseColor.rgb,metStock.y)*metStock.z,mute);
 vec4 bay=metBay(here,soles.y);
 if(bay.w>0.){
   float c=bay.x-(wet?.245:-.245),hand=c<0.?-1.:1.,m=abs(c),y=bay.y-.613;
   float own=2.*bay.w+step(0.,c);
   vec2 e;
   vec2 run=metRun(vec2(m,bay.z)-(wet?vec2(.103,.123):vec2(.107,.127)),wet?.062:.058,e);
   float s=run.x,off=run.y;
   vec3 E=vec3(hand*e.x,0.,e.y),A=vec3(-hand*e.y,0.,e.x);
   float fs=metSpan(shipX,shipY,A);
   if(wet&&abs(length(vec2(off,y))-.043)<.005){
     fitted=true;
     vec2 cs=normalize(vec2(off,y));
     vec3 T=metUp*cs.x-E*cs.y;
     // Four gores make the bend. They close up at the throat as real ones do.
     float grow=s>0.&&s<.0974?1.+off/.062:1.,fa=metSpan(shipX,shipY,T),f=max(fs,fa);
     float theta=atan(cs.y,cs.x);
     float cell=clamp(floor(s/.02435),-1.,4.),n=clamp(floor(s/.02435+.5),0.,4.);
     float x=(s-n*.02435)*grow,pull=exp(-abs(x)/.0030);
     lean+=A*(x<0.?-1.:1.)*.38*pull*smoothstep(0.,fs+.0005,abs(x));
     // The closing flap laps downward so that a spill runs off it.
     float z=.043*(theta-.95-.5*metHash(own+9.)),under=z<0.?exp(z/.0016):0.;
     lean+=T*.5*metLine(z,.0007,fa);
     float knot=max(metLine(x-.0036,.00042,fs)*metLine((fract(theta*8.594+.5*n)-.5)*.0050,.0016,fa),
       metLine(z-.0040,.00042,fa)*metLine((fract(s*192.)-.5)*.0052*grow,.0016*grow,fs));
     vec2 q=vec2((s-(cell+.5)*.02435)*grow,z-.0098);
     float snap=length(q),has=step(cell,3.5),stud=has*metStep(.0031-snap,f)*min(1.,3.e-5/(f*f));
     lean-=stud*190.*(A*q.x+T*q.y);
     // One gore is dyed. Its arrow points the way the water goes.
     float band=1.+step(.5,metHash(own+4.));
     float dyed=metStep((s-band*.02435)*grow,fs)*metStep(((band+1.)*.02435-s)*grow,fs);
     float ink=dyed*metArrow(vec2(((band+.5)*.02435-s)*grow*hand,.043*(theta-.36)),1.2,f);
     // Dark where the jacket tucks under a strap, a flange, the flap or a stud.
     float strap=min(abs(s+.028),abs(s-.1144))-.005,end=min(s+.057,.1334-s);
     float tuck=1.-(1.-.50*exp(-max(0.,strap)/.0030))*(1.-.68*exp(-max(0.,end)/.0075))
       *(1.-.34*pull)*(1.-.45*under)*(1.-.5*has*exp(-max(0.,snap-.0031)/.0013));
     float below=1.-smoothstep(-.95,.15,cs.y);
     // Some runs have had a gore replaced. It is paler and has less dirt on it.
     float fresh=step(.6,metHash(own+17.))*step(abs(cell-floor(4.*metHash(own+23.))),.5);
     float soil=clamp(.60*tuck+below*(.15+.60*field.g)+.30*smoothstep(.50,.72,other.r),0.,1.)*(1.-.7*fresh);
     vec3 jacket=vec3(.124,.126,.116)*(.90+.20*metHash(5.*own+cell+2.)+.24*fresh);
     jacket=mix(jacket,vec3(.016,.076,.094)*(1.+.5*mottle),dyed);
     jacket=mix(jacket,vec3(.27,.275,.25),.80*ink);
     jacket=mix(jacket,vec3(.21,.205,.18),.75*knot);
     // Cloth at 1.2 mm a thread. Past a few metres it is only roughness.
     if(finishFoot<.004){
       vec4 weft=textureGrad(stockRelief,vec3(27.*vec2(x+.013*n,.043*theta),3.),
         27.*vec2(dot(shipX,A),dot(shipX,T)),27.*vec2(dot(shipY,A),dot(shipY,T)));
       vec2 knit=2.*weft.xy-1.;
       lean+=(1.-stud)*.34*(A*knit.x+T*knit.y);
       hidden+=max(0.,weft.a-dot(knit,knit))*.115;
       jacket*=1.+.30*(weft.b-.5);
     }else hidden+=.0475;
     jacket*=mix(vec3(1.),vec3(.40,.365,.31),soil);
     // Hard water dries white below a joint that has wept.
     float crust=below*exp(-max(0.,s+.057)/.011)*smoothstep(.48,.62,field.g)*step(.5,metHash(own+31.));
     jacket=mix(jacket,vec3(.25,.26,.25),.7*crust);
     diffuseColor.rgb=mix(jacket,vec3(.42,.42,.40),stud);
     metalnessFactor=stud;
     r=mix(mix(.80,.60,dyed)+.10*soil,.30,stud);
     open*=1.-.85*tuck*(1.-stud);
     tilt=vec2(0.);
   }else if(!wet&&abs(off)<.037&&abs(y)<.053){
     fitted=true;
     float grow=s>0.&&s<.0911?1.+off/.058:1.,fe=metSpan(shipX,shipY,E),fy=metSpan(shipX,shipY,metUp);
     bool lid=abs(shipN.y)>.85;
     float edge=1.-smoothstep(.10,.20,abs(abs(shipN.y)-.707));
     // A bead joins the two pressings along the middle of the lid. Two more join
     // the bend to its straights.
     float across=(s<.0456?s:s-.0911)*grow;
     bool mid=lid&&abs(off)<abs(across);
     float x=mid?off:across,f=mid?fe:fs,l=mid?s*grow:(lid?off:y);
     vec3 over=mid?E:A,path=mid?A:(lid?E:metUp);
     float bead=metStep(.0023-abs(x),f),seen=1.-smoothstep(.30,.80,metSpan(shipX,shipY,path)/.0018);
     lean+=bead*(path*(.32*seen*cos((l+140.*x*x)*3490.7))-over*340.*x);
     hidden+=.05*bead*(1.-seen);
     // Temper colours run out from the bead: blue, then brown, then straw.
     float heat=exp(-15000.*x*x)*(.72+.5*field.r);
     vec3 temper=mix(vec3(1.),vec3(.95,.76,.50),smoothstep(.10,.42,heat));
     temper=mix(temper,vec3(.60,.47,.50),smoothstep(.42,.70,heat));
     temper=mix(temper,vec3(.50,.60,.76),smoothstep(.70,.95,heat));
     vec3 duct=vec3(.215,.217,.220)*(1.+.35*mottle)*mix(temper,vec3(1.18),bead);
     float metal=.72,keen=edge*(.30+.70*smoothstep(.40,.62,other.r));
     duct=mix(duct,vec3(.36,.36,.355),.75*keen);
     r=.43+.20*mottle-.12*keen-.08*bead;
     // Sprayed band, rubbed through first at the corners.
     float lost=smoothstep(.56,.66,.6*other.r+.4*field.g+.18*edge);
     float band=metStep((.0118-abs(s-.0456))*grow,fs)*(1.-lost);
     float ink=off>.02&&!lid?band*metArrow(vec2((.0456-s)*grow*hand,y),1.35,max(fs,fy)):0.;
     duct=mix(duct,vec3(.170,.052,.022)*(1.+.6*mottle),band);
     duct=mix(duct,vec3(.31,.30,.27),.85*ink);
     metal*=1.-band;
     r=mix(r,.56,band);
     // Dry graphite settles on the lid and packs into the corner at each flange.
     float gap=s<.112?.1061-s:s-.1181;
     float tuck=max(.66*exp(-max(0.,min(s+.065,gap))/.0075),.35*metLine(abs(x)-.0026,.0006,f));
     float dust=clamp(smoothstep(.5,.9,shipN.y)*(.12+.45*smoothstep(.35,.70,field.g))+.45*tuck,0.,1.);
     diffuseColor.rgb=mix(duct,vec3(.030,.030,.032),dust);
     metalnessFactor=mix(metal,.35,dust);
     r=mix(r,.60,.7*dust);
     open*=1.-.85*tuck;
     tilt*=.3;
   }
 }
 // Every other line between 28 and 215 mm in radius wears the same jacket, with
 // a strap at each lap. Smaller lines and vessels stay painted.
 float sleeved=told||fitted?0.:smoothstep(4.5,4.75,curve)*(1.-smoothstep(30.,38.,curve));
 if(sleeved>0.){
   vec3 Np=shipN*vFinishAxes,Tp=(about*mat3(viewMatrix))*vFinishAxes,Ap=abs(cross(Np,Tp));
   vec3 pick=step(vec3(.9),Ap);
   float sure=smoothstep(.975,.992,max(Ap.x,max(Ap.y,Ap.z)));
   float l=dot(vFinishPoint,pick),fl=metSpan(px,py,pick),lap=floor(l/.36+.5),x=l-.36*lap;
   float strap=sure*metLine(x,.0065,fl),tuck=sure*.55*exp(-max(0.,abs(x)-.0065)/.0055)*(1.-strap);
   float band=sure*metLine(x-.050,.025,fl)*(curve>12.4?1.:step(mod(lap,3.),.5));
   vec2 q=pick.x>.5?Np.zy:pick.y>.5?Np.xz:Np.xy;
   float seam=sure*(1.-strap)*metLine((atan(q.y,q.x)+.62)/curve,.0007,metSpan(px,py,Tp));
   float soil=clamp(.6*tuck+.45*seam+.35*smoothstep(.50,.72,other.r),0.,1.);
   vec3 jacket=(wet?vec3(.108,.112,.106):vec3(.070,.070,.073))*(1.+.35*mottle);
   jacket=mix(jacket,wet?vec3(.016,.076,.094):vec3(.170,.052,.022),band);
   jacket*=mix(vec3(1.),vec3(.40,.365,.31),soil);
   jacket=mix(jacket,vec3(.38,.38,.37),strap);
   diffuseColor.rgb=mix(diffuseColor.rgb,jacket,sleeved);
   metalnessFactor=mix(metalnessFactor,.95*strap,sleeved);
   r=mix(r,mix((wet?.76:.60)-.10*band,.34,strap),sleeved);
   open*=1.-.7*sleeved*max(tuck,.5*seam);
   tilt*=1.-.6*sleeved;
 }
 ${settle}
 }
`

// One extra tap of the shared grain, five times finer, for chips and smears.
// It is taken within about 2.5 m and fades to its mean before it stops.
const closeGrain=`
 vec4 fine=vec4(.5);
 if(!swings&&finishFoot<.003)fine=mix(textureGrad(baseGrain,at*5.3,gx*5.3,gy*5.3),vec4(.5),smoothstep(.0012,.003,finishFoot));
 // A large inclined plate is not a bundle of worn edges. Confine exposed
 // primer to narrow facets, and vary the stroke at a grain's scale.
 float bevel=(1.-smoothstep(.74,.88,max(partN.x,max(partN.y,partN.z))))*(1.-smoothstep(1.5,4.,curve));
 float nick=bevel*smoothstep(.61,.78,.32*fine.g+.24*other.r+.44*micro.b);
 float within=smoothstep(.15,.40,rise)*(1.-smoothstep(1.60,1.95,rise));
`

// Bare steel and painted castings. They share every joint on a valve, so they
// share a program: the face is cut in one and the bolt stands in the other.
const metal=`
 {
 ${measure}
 bool painted=metStock.x<.5;
 vec3 arm,right;
 vec4 make;
 bool lever=metHand(here,soles,arm,right,make);
 float rho=length(arm.xy);
 bool swings=lever&&!painted&&arm.z>-.078&&arm.z<.021&&rho<make.z+make.w+.013;
 ${closeGrain}
 diffuseColor.rgb=mix(diffuseColor.rgb,grey*vec3(1.035,1.,.955),metStock.y);
 if(painted){
   // Shot-blasted and sprayed. The stock grain is coarse enough to read as
   // plaster at arm's length.
   tilt*=.74;hidden*=.55;
   float chip=film*within*nick;
   diffuseColor.rgb=mix(diffuseColor.rgb*(1.+.09*bevel),vec3(.35,.355,.36),chip);
   metalnessFactor=mix(metalnessFactor,.92,chip);
   r=mix(r-.035+.065*(fine.r-.5)-.045*bevel,.36,chip);
 }else{
   // Skin oil darkens and dulls the corners that a rag does not reach.
   float nook=1.-smoothstep(.30,.78,open);
   diffuseColor.rgb*=mix(vec3(1.),vec3(.70,.655,.59),.75*nook)*(1.+.10*bevel+.08*polish);
   r+=.17*nook+.094*(fine.g-.5)-.044*bevel;
   r*=1.-.08*polish;
   tilt*=.82;hidden*=.67;
 }
 if(swings){
   // Forged and bead-blasted along the shank, turned bright at both ends.
   vec3 face=cross(right,metUp);
   float shank=smoothstep(.030,.038,rho)*(1.-smoothstep(make.z-.016,make.z-.011,rho));
   diffuseColor.rgb*=mix(1.05,.72,shank);
   r=mix(.27,.48,shank);
   tilt*=.2;hidden*=.05;
   if(rho<.0258&&dot(shipN,face)>.85){
     vec2 way=arm.xy/max(rho,1.e-4);
     float seen=1.-smoothstep(.3,.8,finishFoot/.0009);
     curl=mat3(viewMatrix)*(metUp*way.x-right*way.y);
     turned=true;grime=-.4;
     lean+=(right*way.x+metUp*way.y)*.10*seen*cos(rho*6981.3);
   }
 }
 if(painted&&lever&&arm.z<-.070&&arm.z>-.094){
   // Index ring and its two legends are black anodised, with the edge cut bare
   // afterwards. The engraved marks are a separate material and stay as drawn.
   vec2 size=make.y*vec2(2.15,.95);
   vec2 shutD=abs(arm.xy-vec2(0.,make.x+size.y-.003))-size,openD=abs(arm.xy-vec2(.003-make.x-size.x,0.))-size;
   float legend=min(max(shutD.x,shutD.y),max(openD.x,openD.y));
   bool tag=legend<.0015;
   float pin=min(length(arm.xy-vec2(0.,.012-make.x)),length(arm.xy-vec2(make.x-.012,0.)));
   float f=max(metSpan(shipX,shipY,right),metSpan(shipX,shipY,metUp));
   if(tag||(rho>make.x-.0265&&rho<make.x+.0025)){
     float cut=(tag?metStep(legend+.0012,f):metStep(rho-make.x+.0012,f))*(.45+.55*smoothstep(.38,.56,fine.g));
     diffuseColor.rgb=mix(vec3(.0185,.0195,.0215)*(1.+.3*mottle),vec3(.37,.372,.37),cut);
     metalnessFactor=.95*cut;
     r=mix(.36+.14*(fine.r-.5),.28,cut);
     tilt*=.1;hidden*=.02;
     if(!tag)open*=1.-.45*exp(-max(0.,pin-.0095)/.0022);
   }
   if(pin<.0102||(rho<.0135&&arm.z>-.0785)){
     // Bronze bushes for the spindle and the detent pin, bright at the mouth.
     float mouth=pin<.0102?1.-smoothstep(.0050,.0078,pin):0.;
     diffuseColor.rgb=vec3(.33,.245,.130)*(1.+.35*mouth+.25*(fine.g-.5));
     metalnessFactor=1.;
     r=.38-.14*mouth;
     tilt=vec2(0.);hidden=0.;
   }
 }
 vec4 bay=metBay(here,soles.y);
 if(bay.w>0.){
   bool wet=bay.x>0.,disc=wet;
   float c=bay.x-(wet?.245:-.245),hand=c<0.?-1.:1.,m=abs(c),y=bay.y-.613,w=bay.z;
   // Each bolted joint has one visible face. a lies in it, measured from its
   // middle. b is measured from the nearest bolt.
   vec2 a=vec2(9.),b=vec2(9.),flip=vec2(1.),plate=vec2(.0585,.0745);
   vec3 X=vec3(hand,0.,0.),Z=vec3(0.,0.,1.);
   float lift=9.,count=6.,pcd=.055,head=.0062,bore=.043,limit=.0672,id=0.;
   if(w<.084&&m>.080){
     a=vec2(m-.165,y);lift=w-(wet?.066:.062);
   }else if(!wet&&m<.080&&w>.260&&w<.285){
     a=vec2(c,y);X.x=1.;lift=w-.268;disc=true;
     count=8.;pcd=.060;head=.0058;bore=.041;limit=.0745;
   }else if(m>.060&&m<.104&&w>.095&&w<.275){
     a=vec2(w-.185,y);X=vec3(0.,0.,1.);Z=vec3(hand,0.,0.);lift=m-(wet?.067:.092);
     count=4.;pcd=.073;head=wet?.0085:.0052;limit=.0815;plate=vec2(.0505,.0655);
   }
   float q=length(a),f=max(metSpan(shipX,shipY,X),metSpan(shipX,shipY,metUp));
   if(disc){
     float turn=(floor(atan(a.y,a.x)*count/6.28319)+.5)*6.28319/count;
     b=a-pcd*vec2(cos(turn),sin(turn));id=turn;
   }else if(Z.z>.5){
     float row=clamp(floor(a.y/.058+.5),-1.,1.);
     flip.x=a.x<0.?-1.:1.;
     b=vec2(abs(a.x)-.045,a.y-.058*row);id=flip.x+3.*row;
   }else{
     flip=vec2(a.x<0.?-1.:1.,a.y<0.?-1.:1.);
     b=abs(a)-vec2(.036,.053);id=flip.x+3.*flip.y;
   }
   float off=length(b),seal=0.;
   bool mounted=lift>-.003&&lift<.0125&&off<.0150;
   bool bolt=painted&&mounted&&off<head+.0018;
   bool faced=!painted&&abs(lift)<.0030&&abs(dot(shipN,Z))>.85&&(disc?q<limit:all(lessThan(abs(a),plate)));
   if(mounted){
     // Torque lacquer, one thin stroke from the head on to the joint. A broken
     // line means the bolt has moved. No two were struck at the same angle.
     float ray=6.28319*metHash(bay.w*7.3+id*1.37+hand*3.+Z.x*5.+(wet?31.:0.));
     vec2 dir=vec2(cos(ray),sin(ray));
     seal=metLine(b.x*dir.y-b.y*dir.x,.00085,f)*metLine(dot(b,dir)-.0054,.0068,f);
   }
   if(bolt){
     // Zinc-plated, chamfered, with the centre mark of the header.
     float crown=step(.8,abs(dot(shipN,Z))),pip=crown*metLine(off,.0014,f);
     diffuseColor.rgb=vec3(.265,.268,.255)*(.86+.28*metHash(id*2.7+bay.w))*(1.-.6*pip);
     metalnessFactor=.92;
     r=.40+.14*(fine.g-.5);
     tilt=vec2(0.);hidden=0.;
     lean-=crown*70.*smoothstep(.62,.95,off/head)*(X*flip.x*b.x+metUp*flip.y*b.y);
     open*=(1.-.5*exp(-max(0.,lift)/.0020))*(1.-.5*pip);
   }
   if(faced){
     // Discs are faced in the lathe. Plates are fly-cut, so their marks are
     // arcs. Every bolt then gets its own spot face, cut across either.
     vec2 way=vec2(1.,0.);
     float ridge=q,pitch=.0011,spot=metStep(.0102-off,f);
     if(disc)way=a/max(q,1.e-4);
     else{
       float drop=sqrt(max(1.e-4,.0090-a.y*a.y));
       way=vec2(drop,a.y)/.0949;ridge=a.x-drop;pitch=.0026;
     }
     if(spot>.5){way=flip*b/max(off,1.e-4);ridge=off;pitch=.0009;}
     float seen=1.-smoothstep(.3,.8,f/pitch);
     curl=mat3(viewMatrix)*(metUp*way.x-X*way.y);
     turned=true;
     tilt*=.12;
     hidden=.05*hidden+.006*(1.-seen);
     lean+=(X*way.x+metUp*way.y)*.11*seen*cos(ridge*6.28319/pitch);
     // Contact shadow where the run passes through and around each head.
     float hug=disc?q-bore:length(max(abs(a)-vec2(.033,.049),0.));
     float tuck=1.-(1.-.62*exp(-max(0.,hug)/.0055))*(1.-.55*exp(-max(0.,off-head)/.0017));
     diffuseColor.rgb*=(1.+.10*spot-.5*metLine(off-.0102,.00035,f))*mix(vec3(1.),vec3(.52,.47,.40),.8*tuck);
     r=.29+.18*(fine.g-.5)+.24*tuck-.05*spot;
     open*=1.-.8*tuck;
     grime=-.40+1.1*tuck;
     if(!wet&&disc){
       // The gland weeps a little grease on some bays. It hangs straight down.
       float drip=-y-.037,fall=.012+.020*metHash(bay.w+41.);
       float wide=mix(.0040,.0014,clamp(drip/fall,0.,1.));
       float grease=step(.4,metHash(bay.w+40.))*metStep(drip,f)*(1.-smoothstep(.8*fall,fall,drip))
         *metLine(c-.012*(metHash(bay.w+42.)-.5)-.0015*sin(y*240.),wide,f);
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.030,.022,.012),.82*grease);
       metalnessFactor*=1.-.8*grease;
       r=mix(r,.17,grease);
       lean*=1.-grease;
     }
   }
   if(seal>0.&&(faced||bolt)){
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.40,.235,.030),.9*seal);
     metalnessFactor*=1.-seal;
     r=mix(r,.38,seal);
   }
   if(!painted&&wet){
     // The two straps on each jacket are slotted worm-drive clips.
     vec2 g=vec2(m-.165,y),h=vec2(w-.185,y);
     bool root=abs(w-.095)<.0075&&abs(length(g)-.0455)<.0035;
     bool neck=abs(m-.086)<.0075&&abs(length(h)-.0455)<.0035;
     if(root||neck){
       if(neck)g=h;
       float x=root?w-.095:m-.086,ang=atan(g.y,g.x);
       vec3 axle=root?vec3(0.,0.,1.):vec3(hand,0.,0.),side=root?vec3(hand,0.,0.):vec3(0.,0.,1.);
       float fx=metSpan(shipX,shipY,axle),ft=metSpan(shipX,shipY,metUp*cos(ang)-side*sin(ang));
       float row=metLine(x,.0027,fx)*step(ang,.9)*step(-2.4,ang);
       float slot=row*mix(metLine((fract((.0455*ang+.16*x)/.0036)-.5)*.0036,.00065,ft),.36,smoothstep(.5,1.,ft/.0036));
       diffuseColor.rgb*=1.-.85*slot;
       metalnessFactor*=1.-.6*slot;
       r=mix(r,.70,slot);
       open*=1.-.5*slot;
       lean-=axle*x*60.;
     }
   }
   if(painted&&!bolt){
     // Bodies and bonnets. The rough casting is painted. Registers and lands
     // that locate another part were turned afterwards and stay bare.
     float barrel=length(vec2(c,y)),ball=length(vec2(w-.185,y)),body=0.,land=0.,ridge=w;
     vec3 spin=vec3(0.,0.,1.);
     if(w>(wet?.237:.261)&&w<.3390&&barrel<.0435){
       land=max(smoothstep(.3160,.3180,w),smoothstep(.0380,.0395,barrel));
       open*=1.-.45*exp(-max(0.,.339-w)/.005);
     }else if(!wet&&w>.094&&w<.263&&barrel>.057&&barrel<.0755){
       body=1.;land=smoothstep(.0642,.0660,barrel);
     }else if(wet&&m<.0560&&ball>.042&&ball<.0695){
       body=1.;land=smoothstep(.0445,.0460,m);ridge=c;spin=vec3(1.,0.,0.);
     }
     float raw=body*(1.-land);
     if(raw>0.){
       // Parting line of the mould, and a flow arrow cast proud of the crown.
       lean+=raw*metUp*(y>0.?-.35:.35)*metLine(y,.0010,metSpan(shipX,shipY,metUp));
       if(shipN.y>.25){
         vec2 p=vec2(c,w-(wet?.185:.172));
         float fp=max(metSpan(shipX,shipY,vec3(1.,0.,0.)),metSpan(shipX,shipY,vec3(0.,0.,1.)));
         float mark=metArrow(p,1.7,fp);
         lean+=raw*.9*vec3(metArrow(p+vec2(.0009,0.),1.7,fp)-mark,0.,metArrow(p+vec2(0.,.0009),1.7,fp)-mark);
         float worn=raw*mark*smoothstep(.36,.60,fine.g);
         diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.335,.335),.7*worn);
         metalnessFactor=mix(metalnessFactor,.9,.7*worn);
         r=mix(r,.38,.7*worn);
       }
     }
     if(land>0.){
       float seen=1.-smoothstep(.3,.8,metSpan(shipX,shipY,spin)/.0010);
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.335,.338,.335)*(1.+.2*(fine.r-.5)),land);
       metalnessFactor=mix(metalnessFactor,.95,land);
       r=mix(r,.29+.16*(fine.g-.5),land);
       tilt*=1.-land;
       hidden=mix(hidden,.005*(1.-seen),land);
       lean+=spin*.10*land*seen*cos(ridge*6283.19);
     }
   }
 }
 ${settle}
 }
`

// Painted sheet, safety paint and moulded grips.
const coat=`
 {
 ${measure}
 // 0 sheet, 1 panel grey, which also coats the link bars, 2 ochre, 3 rubber.
 bool gum=metStock.x>2.5,safety=metStock.x>1.5&&!gum;
 vec3 arm=vec3(9.),right=vec3(1.,0.,0.);
 vec4 make=vec4(0.);
 bool lever=metStock.x>.5&&metHand(here,soles,arm,right,make);
 if(gum){
   // Carbon black, not navy. Checker mats keep the stock tread and its grit.
   float calm=1.-step(.001,treadway);
   diffuseColor.rgb=mix(diffuseColor.rgb,grey*vec3(1.14,1.10,1.05),.85*calm);
   tilt*=1.-.10*calm;hidden*=1.-.19*calm;
   if(lever&&abs(arm.z)<.021){
     // Step back from the skin to the axis of the sleeve. Everything below is
     // in the frame of the handle and travels with it.
     vec3 face=cross(right,metUp);
     vec2 lie=vec2(dot(shipN,right),shipN.y),stem=arm.xy-.0165*lie;
     float along=max(length(stem),1.e-4),z=along-make.z;
     if(z>-.006&&z<make.w+.006){
       vec2 dir=stem/along;
       vec3 A=right*dir.x+metUp*dir.y,T=cross(A,shipN);
       float f=metSpan(shipX,shipY,A),t=z/make.w,toward=dot(shipN,face);
       float psi=atan(lie.y*dir.x-lie.x*dir.y,toward);
       // Each grip is worn by different hands. Seed it from its fixed spindle.
       float hub=floor(10.*(dot(here,abs(right))-arm.x*(right.x+right.z))+.5);
       vec4 skin=textureGrad(baseGrain,7.*vec2(z,.0165*psi)+vec2(metHash(hub),metHash(hub+50.)),
         7.*vec2(dot(shipX,A),dot(shipX,T)),7.*vec2(dot(shipY,A),dot(shipY,T)));
       // Two scored fields on a 5.4 mm pitch, with plain lips and a plain waist.
       float zone=metStep(z-.0135,f)*metStep(make.w-.0135-z,f)*metStep(abs(z-.5*make.w)-.0090,f);
       float x=(fract(z/.0054)-.5)*.0054,blur=smoothstep(.35,.90,f/.0054),cut=zone*metLine(x,.0011,f);
       lean+=A*cut*(1.-blur)*clamp(x*900.,-.9,.9);
       cut=mix(cut,.40*zone,blur);
       hidden+=.08*zone*blur;
       // The palm closes the crests to a dull shine. Pale dust stays in the cuts.
       float palm=smoothstep(.05,.30,t)*(1.-smoothstep(.74,.98,t))*(.60+.40*toward);
       float shine=clamp(palm*(.75+1.2*(skin.g-.5)),0.,1.)*(1.-cut);
       float scuff=(1.-cut)*smoothstep(.60,.74,skin.r+.17*smoothstep(.82,1.,t));
       vec3 tone=vec3(.0205,.0208,.0210)*(1.+.6*(skin.r-.5));
       tone=mix(tone,vec3(.052,.049,.043),cut*(.62-.38*palm));
       tone=mix(tone,vec3(.046,.045,.043),.55*scuff)*(1.-.18*shine);
       // Flash from the two halves of the mould, on either flank.
       tone*=1.+.8*(1.-.6*zone)*metLine(.0165*toward,.0004,metSpan(shipX,shipY,T));
       float lip=max(metLine(z-.0068,.00045,f),metLine(make.w-.0068-z,.00045,f));
       diffuseColor.rgb=tone;
       r=.79-.26*shine+.05*scuff+.05*cut;
       tilt*=.35;
       open*=(1.-.50*cut)*(1.-.55*lip)*(1.-.60*exp(-max(0.,z)/.0020))*(1.-.50*exp(-max(0.,make.w-z)/.0016));
     }
   }
 }else if(treadway<.01){
   float rho=length(arm.xy);
   // Only the two linked pairs have a bar. The single valves have smaller rings.
   bool rod=lever&&!safety&&make.x>.08&&abs(arm.z+.052)<.020&&arm.y>.030&&arm.y<.094;
   bool swings=rod||(lever&&arm.z>-.078&&arm.z<.021&&rho<make.z+make.w+.013);
   ${closeGrain}
   diffuseColor.rgb=mix(vec3(grey),diffuseColor.rgb,metStock.y)*metStock.z;
   // Preserve the stipple in the powder coat, but let hand-polished areas
   // lose some texture. Never paint a stationary scratch on a moving lever.
   float chip=film*within*nick*float(!swings&&!safety);
   float touched=(1.-upward)*smoothstep(.80,1.05,rise)*(1.-smoothstep(1.35,1.60,rise))*smoothstep(.42,.81,.6*fine.g+.4*field.r);
   float reliefScale=swings?.28:.78-.22*touched;
   tilt*=reliefScale;hidden*=reliefScale*reliefScale;
   diffuseColor.rgb=mix(diffuseColor.rgb*(1.+.08*bevel-.05*touched),vec3(.35,.355,.36),chip);
   metalnessFactor=mix(metalnessFactor,.92,chip);
   r=mix(r,metStock.w+.075*(fine.r-.5)+.065*mottle+.24*grime,.50);
   r=mix(r-.045*bevel-.058*touched,.36,chip);
   if(rod){
     // The link bar is plated. It slides, so it carries no mark of place.
     diffuseColor.rgb=vec3(.315,.322,.325);
     metalnessFactor=.94;
     r=.31;
     tilt=vec2(0.);hidden=0.;
   }else if(safety&&swings){
     // Two fingers take the paint off the outside of the trigger.
     float z=rho-make.z,patchy=.5+.30*sin(rho*431.)+.20*sin(rho*1130.+1.7);
     vec2 dir=arm.xy/max(rho,1.e-4);
     float outer=smoothstep(.3,.8,dot(shipN,right)*dir.y-shipN.y*dir.x);
     float through=outer*smoothstep(.010,.026,z)*(1.-smoothstep(.40*make.w,.56*make.w,z))*smoothstep(.35,.75,patchy);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.37,.365,.35),through);
     metalnessFactor=mix(metalnessFactor,.95,through);
     r=mix(r,.31,through);
   }
 }
 ${settle}
 }
`

// Bedding. stock.js weaves the cloth. This is what was made of it and how it
// lies: a cover quilted on the bias, and the slack left in a made bed. Both are
// tiles of the stock array, so they calm with range exactly as the weave does.
const bedding=`
 {
 // Sage is the cabin paint too. Only a face that lies open to the deckhead is
 // bedding. A bulkhead, a deckhead and the side of a mattress stay as they were.
 float laid=cloth*smoothstep(.05,.5,shipN.y);
 if(laid>0.){
   mat2 turn=mat2(.8,.6,-.6,.8);
   vec4 slack=textureGrad(stockRelief,vec3(turn*at*1.3,${layers.fold.toFixed(1)}),turn*gx*1.3,turn*gy*1.3);
   vec2 form=metStock.z*((2.*slack.xy-1.)*turn);
   if(metStock.x>0.){
     vec4 sewn=textureGrad(stockRelief,vec3(at*metStock.x,${layers.quilt.toFixed(1)}),gx*metStock.x,gy*metStock.x);
     form+=metStock.y*(2.*sewn.xy-1.);
     // The cover shades itself where the thread pulls it down. The crown of
     // each diamond gains what the crease loses, so the quilt is no darker.
     diffuseColor.rgb*=mix(1.,.60+.47*sewn.b,laid);
   }
   tilt+=laid*form;
 }
 }
`

// metStock by shop:
//   pipe   1 if the line is wet · colour the plain paint keeps · its value
//   metal  0 painted casting, 1 bare · how far it is drawn to neutral
//   coat   kind · colour the paint keeps · its value · roughness it settles to
//   cloth  quilt tiles to the metre, 0 if plain · depth of its seams · depth of the slack
const shops={
 pipe:{pars:tools+station+bentRun,body:pipe},
 metal:{pars:tools+station+handle,body:metal},
 coat:{pars:tools+handle,body:coat},
 cloth:{pars:tools,body:bedding}
}
const schedule={
 water:['pipe',1,.62,.82,0],blue:['pipe',1,.66,.86,0],oxide:['pipe',0,.62,.80,0],
 frame:['metal',0,.45,0,0],steel:['metal',1,.78,0,0],alloy:['metal',1,.16,0,0],
 nickel:['metal',1,.30,0,0],bronze:['metal',1,0,0,0],copper:['metal',1,0,0,0],inkwell:['metal',1,.20,0,0],
 rib:['coat',0,.84,1,.43],coat:['coat',0,.82,.96,.39],tile:['coat',0,.84,1,.45],tape:['coat',0,.82,.82,.42],
 panel:['coat',1,.80,.94,.40],ochre:['coat',2,.78,.76,.43],rubber:['coat',3,1,1,0],
 // The sage cover is quilted. Sheets, pillows and the spare blanket are plain.
 cot:['cloth',5,.7,.3,0],linen:['cloth',0,0,.5,0],blanket:['cloth',0,0,.42,0]
}

export function metallurgy(key){
 if(!Object.hasOwn(schedule,key))return {program:'',pars:'',body:'',uniforms:{}}
 const [shop,...stock]=schedule[key]
 return {program:'-'+shop,...shops[shop],uniforms:{metStock:{value:new T.Vector4(...stock)}}}
}
