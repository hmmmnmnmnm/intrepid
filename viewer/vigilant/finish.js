import {metallurgy} from './metallurgy.js'
import * as T from 'three'
import {lightLayout,deckField,practicals,fixtureDuty} from './lighting.js'
import {makeWear} from '../stage/wear.js'
import {layers,finishKey,recipe,finishUniforms,setPly,leafFinishes,grainAttribute,
  makeStock,planTexture,trafficPlan,exposurePlan} from './stock.js'
import {lensFor,bridgeDuty} from './optical-fit.js'
import {thrustLevel} from './drive-effects.js'
import {cabinWidth,cabinHeight,cabinLength,cabinRuns} from '../stage/cabin.js'
export {prepareFinish} from './finish-maps.js'

// Shared by every variant. Keep the lamps in the physical material pass,
// ahead of tone mapping. Four are sufficient because distant rooms retain
// their diffuse field.
const lampPars=`
uniform highp sampler3D roomFlux;
uniform highp sampler2D roomDuty;
uniform vec3 fieldOrigin, fieldScale, soles;
uniform vec2 bridgeRooms;
uniform sampler2D bowRadiance;
uniform int stripCount;
uniform float interiorWeight;
uniform vec4 stripPoint[4], stripAxis[4], stripAim[4], stripColor[4];
uniform vec4 stripCut, lens;
// The surface pass runs first and leaves these for the lights.
float finishShade=1., finishGloss=1., finishStretch=0., finishFoot=0.;
vec3 finishGroove=vec3(0.);
// Registry number of the compartment that owns a point, or zero outside.
float roomAt(vec3 p){
  vec3 cell=clamp((p-fieldOrigin)*fieldScale,vec3(0.),vec3(.9999))*vec3(textureSize(roomFlux,0));
  return round(texelFetch(roomFlux,ivec3(cell),0).a*255.);
}
// One lobe for plain and grooved finishes. Brushing and turning scatter a
// highlight across the grooves and leave it tight along them. With no
// groove this is the ordinary GGX lobe.
vec3 workedLobe(vec3 L,vec3 V,vec3 N,vec3 groove,float stretch,float rough,vec3 f0){
  vec3 H=normalize(L+V);
  float nl=clamp(dot(N,L),0.,1.),nv=clamp(abs(dot(N,V)),.001,1.);
  float nh=clamp(dot(N,H),0.,1.),vh=clamp(dot(V,H),0.,1.);
  float a=max(.0036,rough*rough);
  float broad=mix(a,1.,.7*stretch*stretch),tight=a*(1.-.35*stretch);
  float g=dot(groove,H);
  float q=max(0.,1.-nh*nh-g*g)/(broad*broad)+g*g/(tight*tight)+nh*nh;
  float e=broad*tight;
  float shade=nl*sqrt(e+(1.-e)*nv*nv)+nv*sqrt(e+(1.-e)*nl*nl);
  return (f0+(1.-f0)*pow(1.-vh,5.))*(.5/max(.0001,shade))/(3.14159265*e*q*q);
}
`

// Louvred lenses cut off towards a glancing eye and follow the supply of
// their own room. Legends cut from the same material are only printed.
const lensLight=`
#include <emissivemap_fragment>
if(lens.x>0.){
  vec3 at=cameraPosition-vViewPosition*mat3(viewMatrix);
  vec3 face=normal*mat3(viewMatrix);
  float rise=at.y-(at.y>soles.z-.12?soles.z:at.y>soles.y-.12?soles.y:soles.x);
  // A line let into the deckhead or the sole is a lamp in any material.
  float strip=(face.y<-.85||(face.y>.85&&abs(rise)<.05))?1.:0.;
  float lit=max(strip,step(.995,lens.w));
  float cut=mix(lens.y,1.,smoothstep(.03,.46,abs(dot(normal,normalize(vViewPosition)))));
  float supply=mix(1.,texelFetch(roomDuty,ivec2(int(roomAt(at+.12*face)),0),0).r,lens.z);
  totalEmissiveRadiance*=lens.x*cut*mix(lens.w,supply,lit);
}
`

// The two filtered, seeded fields come from Intrepid. The relief array and the
// plans of cause are Vigilant's own. Map in metres in the part's reference
// frame so a mark stays on a leaf when it slides open.
const finishPars=`
uniform sampler2D baseGrain,wearMarks,causeMap;
uniform highp sampler2DArray stockRelief;
uniform vec4 coatType,stockCut,stockWork,stockSkin,stockWide,causeFrame;
`
// Inside, wear needs a boot, a hand or a corner that nobody can reach.
const deckCauses=`
 float sole=here.y>soles.z-.12?soles.z:here.y>soles.y-.12?soles.y:soles.x;
 float rise=here.y-sole,upward=smoothstep(.84,.99,shipN.y);
 // Checker plate is for walking on. Accept the sole itself and the two steps
 // of the command dais. A desk, a cushion or a stick crown is never a deck.
 float treadway=coatType.z*upward*max((1.-smoothstep(.028,.045,abs(rise)))*step(stockSkin.y,.2),
   1.-smoothstep(.004,.009,min(abs(rise-.14),abs(rise-.28))));
 if(treadway>0.){
   float matted=texelFetch(roomDuty,ivec2(int(roomAt(here+vec3(0.,.12,0.))),0),0).g;
   vec4 bar=textureGrad(stockRelief,vec3(at*6.25,${layers.tread.toFixed(1)}),gx*6.25,gy*6.25);
   vec3 plan=textureLod(causeMap,(here.xz-causeFrame.xy)*causeFrame.zw,0.).rgb;
   float traffic=sole==soles.x?plan.r:sole==soles.y?plan.g:plan.b;
   vec2 lozenge=2.*bar.xy-1.;
   float raised=treadway*(1.-matted);
   // Crests cover about an eighth of the plate. Hold that share once they
   // are too small to draw, or a worn route would darken with distance.
   float crest=mix(smoothstep(.55,.85,bar.b),.13,smoothstep(.010,.030,finishFoot));
   hidden+=max(0.,bar.a-dot(lozenge,lozenge))*.30*raised*raised;
   tilt=mix(tilt,lozenge*.55,raised);
   // Boots polish the crests along the route. Grit stays between them and
   // along the walls, where nobody steps.
   rub=raised*traffic;
   cover=mix(1.,crest,raised);
   polish=.7*treadway*matted*traffic;
   grime=treadway*(.16+.5*(1.-traffic))*(1.-.85*crest*(1.-matted));
 }
 // Hands find round things between hip and shoulder height.
 polish=max(polish,stockWork.z*smoothstep(.60,.80,rise)*(1.-smoothstep(1.30,1.62,rise))*smoothstep(9.,34.,bend));
 // Skin oils polish a grip. Keep abrasion at a nick scale instead of
 // stripping the coating from every moulded radius in reach.
 rub=max(rub,.16*polish*film*smoothstep(.3,.9,cuts.r));
 kick=(1.-upward)*(1.-smoothstep(.08,.36,rise))*step(-.02,rise);
 grime=max(grime,stockWide.z*(1.-smoothstep(.34,.74,open))*(.45+.8*field.g));
`
// Outside, the plates stay quiet except under a mount, at the ventral
// services and around the torches.
const hullCauses=`
 vec4 plan=texture2D(causeMap,(here.xz-causeFrame.xy)*causeFrame.zw);
 float crown=smoothstep(.55,.92,shipN.y)*step(0.,here.y),keel=smoothstep(.55,.92,-shipN.y)*step(here.y,0.);
 float seat=crown*plan.r+keel*plan.g;
 open=1.-.58*seat;
 rub=.50*keel*plan.b*film;
 grime=.34*seat+.20*keel*plan.b;
 scorch=plan.a;
`
// Relief a few pixels across throws its glint at one pixel and misses the
// next, and the pattern crawls as the eye moves. Widen the lobe by how far
// the relief turns the normal between neighbouring pixels. At arm's length
// that is nothing, so a knurl or a tread crest keeps its own sharp highlight.
const glintSpread=`
 {
   vec3 turn=normal-lookN;
   vec3 tx=dFdx(turn),ty=dFdy(turn);
   float wide=roughnessFactor*roughnessFactor;
   roughnessFactor=min(.97,sqrt(sqrt(wide*wide+min(.18,.3*(dot(tx,tx)+dot(ty,ty))))));
 }
`
const surface=(plate,craft='')=>`
 {
 // Start from the face as modelled. Everything after this is relief left by
 // a tool, a mould or a boot.
 vec3 lookN=normal;
 vec3 shipN=lookN*mat3(viewMatrix);
 vec3 partN=abs(shipN*vFinishAxes);
 vec3 here=cameraPosition-vViewPosition*mat3(viewMatrix);
 vec3 px=dFdx(vFinishPoint),py=dFdy(vFinishPoint);
 finishFoot=max(length(px),length(py));
 // Bend of the real surface in radians per metre, positive on the outside.
 vec3 nx=dFdx(lookN),ny=dFdy(lookN),ex=dFdx(vViewPosition),ey=dFdy(vViewPosition);
 float bend=-(dot(nx,ex)+dot(ny,ey))/max(1.e-9,dot(ex,ex)+dot(ey,ey));
 bool flatlay=partN.y>max(partN.x,partN.z);
 bool sideways=!flatlay&&partN.x>partN.z;
 vec3 U=sideways?vec3(0.,0.,1.):vec3(1.,0.,0.);
 vec3 W=flatlay?vec3(0.,0.,1.):vec3(0.,1.,0.);
 // Sheet is brushed level. A turned part is grooved around its own axis, which
 // is the way its normal swings. Timber follows the board it was sawn from.
 vec3 curl=dot(nx,nx)>dot(ny,ny)?nx:ny;
 bool turned=stockWork.x>0.&&abs(bend)>5.&&dot(curl,curl)>1.e-10;
 vec3 lay=coatType.y>0.?vGrainAxis:turned?(curl*mat3(viewMatrix))*vFinishAxes:U;
 if(abs(dot(lay,W))>abs(dot(lay,U))){vec3 swap=U;U=W;W=swap;}
 vec2 at=vec2(dot(vFinishPoint,U),dot(vFinishPoint,W));
 // Take the gradients before choosing a plane, so the change of plane on a
 // rounded pad does not draw a line of the coarsest mip.
 vec2 gx=vec2(dot(px,U),dot(px,W)),gy=vec2(dot(py,U),dot(py,W));
 vec4 micro=textureGrad(stockRelief,vec3(at*stockCut.y,stockCut.x),gx*stockCut.y,gy*stockCut.y);
 vec2 tilt=2.*micro.xy-1.;
 float relief=stockCut.z*coatType.w;
 float hidden=max(0.,micro.a-dot(tilt,tilt))*relief*relief;
 tilt*=relief;
 // Two turned copies of one field, so no metre repeats down a 96 m flank.
 vec4 field=texture2D(baseGrain,at*stockWide.x);
 vec4 other=texture2D(baseGrain,mat2(.82,.57,-.57,.82)*at*(.43*stockWide.x)+vec2(.37,.11));
 vec4 cuts=texture2D(wearMarks,at*1.08);
 float film=max(0.,stockSkin.x);
 float open=1.,rub=0.,cover=1.,grime=0.,polish=0.,kick=0.,scorch=0.;
 #if defined(USE_COLOR_ALPHA) || defined(USE_COLOR)
   // The colour stage has already multiplied the paint by the baked shade.
   // Take it out again and give it to the lights, where occlusion belongs.
   vec3 baked=clamp(vColor.rgb,.08,1.);
   diffuseColor.rgb/=baked;
   open=baked.g;
 #endif
 ${plate?hullCauses:deckCauses}
 // The cabin wall colour is also a quilt. A face that is dead flat and
 // upright is painted sheet, and keeps no weave.
 float flatPaint=stockWide.w*smoothstep(.985,.9995,max(partN.x,partN.z));
 float cloth=coatType.x*(1.-flatPaint);
 float sawn=coatType.y*smoothstep(.70,.92,dot(partN,vGrainAxis));
 tilt*=(1.-.86*flatPaint)*(1.-.7*sawn);
 float scar=cuts.r*stockWork.y*(.14+.9*max(kick,rub))*(1.-smoothstep(.0014,.007,finishFoot));
 // Paint goes in two stages, to primer and then to metal, and only where
 // something rubs it. An edge that nobody touches keeps its coat.
 float loss=rub*1.2-(.55*field.g+.45*cuts.b);
 float primer=film*cover*smoothstep(0.,.05,loss),bare=film*cover*smoothstep(.11,.18,loss);
 float cavity=micro.b-.5,mottle=.6*field.r+.4*other.g-.5;
 grime=clamp(grime,0.,1.);
 vec3 tint=diffuseColor.rgb*stockSkin.z;
 tint*=max(.25,1.+stockCut.w*(1.-.9*flatPaint)*cavity+stockWide.y*mottle)*(1.-.26*sawn);
 tint=mix(tint,vec3(.200,.195,.155),primer);
 tint=mix(tint,vec3(.46,.475,.485),bare);
 tint=mix(tint,vec3(.30,.32,.335),.22*scar*(1.-metalnessFactor));
 tint=mix(tint,tint*.46+vec3(.009,.008,.0065),.72*grime);
 tint=mix(tint,tint*vec3(.60,.56,.54),.55*scorch);
 tint*=mix(1.,open,.16);
 float rim=1.-clamp(abs(dot(lookN,normalize(vViewPosition))),0.,1.);
 tint+=cloth*stockSkin.w*open*vec3(.064,.056,.050)*rim*rim*rim;
 diffuseColor.rgb=tint;
 // Clear guards show at their edges and where they have been wiped.
 if(stockSkin.x<0.)diffuseColor.a=clamp(.045+.6*rim*rim*rim*rim+.10*cuts.r,0.,.8);
 float lip=${plate?'finishLip':'0.'};
 metalnessFactor=mix(mix(metalnessFactor,1.,bare),.9,lip);
 float r=roughnessFactor+stockWork.w*(mottle+.5*cavity)-.09*scar;
 r=mix(r,.56,flatPaint);
 r=mix(r,.80,primer*(1.-bare));
 r=mix(r,.41,max(bare,lip));
 r*=1.-.34*polish*(1.-primer);
 r=mix(r,.93,.55*grime);
 r=mix(r,.76,.5*scorch);
 ${craft}
 // Hold bare metal off a mirror finish as its facets shrink with range.
 r=clamp(max(r,metalnessFactor*(.12+.20*smoothstep(.003,.04,finishFoot))),.06,.97);
 // Relief lost below a pixel still scatters. Carry its spread as roughness.
 float spread=r*r;
 roughnessFactor=min(.97,sqrt(sqrt(spread*spread+2.*hidden)));
 // Stuffing and cloth settle a little between the seams.
 tilt+=cloth*stockSkin.w*.05*(vec2(field.g,other.r)-.5);
 vec3 fall=mat3(viewMatrix)*(vFinishAxes*(U*tilt.x+W*tilt.y));
 fall-=lookN*dot(fall,lookN);
 normal=normalize(lookN-fall);
 ${plate?'':glintSpread}
 finishStretch=stockWork.x*(1.-.8*grime);
 vec3 groove=turned?curl:mat3(viewMatrix)*(vFinishAxes*U);
 groove-=normal*dot(groove,normal);
 finishGroove=groove*inversesqrt(max(1.e-9,dot(groove,groove)));
 finishShade=open*mix(1.,open,.28);
 // A gasket stays a dark line from a low angle, where a plain dielectric
 // would turn as bright as the paint on either side of it.
 finishGloss=clamp(.09+1.02*open,0.,1.)*(1.-.88*stockSkin.y);
 }
`

// Lean the reflection with the grooves before the environment is sampled.
const groovedMaps=`
vec3 finishFacing=geometryNormal;
if(finishStretch>0.){
  float hold=1.-finishStretch*(1.-material.roughness);
  vec3 bent=normalize(geometryViewDir-finishGroove*dot(finishGroove,geometryViewDir)+.001*normal);
  geometryNormal=normalize(mix(bent,normal,hold*hold*hold*hold));
}
#include <lights_fragment_maps>
geometryNormal=finishFacing;
`
const lampLight=`
vec3 finishBase=mix(vec3(.04),diffuseColor.rgb,metalnessFactor);
if (interiorWeight>0.) {
  vec3 P=cameraPosition-vViewPosition*mat3(viewMatrix);
  vec3 N=normal*mat3(viewMatrix);
  vec3 V=geometryViewDir*mat3(viewMatrix);
  vec3 groove=finishGroove*mat3(viewMatrix);
  vec3 facing=N;
  if(finishStretch>0.){
    float hold=1.-finishStretch*(1.-material.roughness);
    facing=normalize(mix(normalize(V-groove*dot(groove,V)+.001*N),N,hold*hold*hold*hold));
  }
  vec3 R=reflect(-V,facing);
  vec3 uvw=clamp((P+N*.09-fieldOrigin)*fieldScale,vec3(.0001),vec3(.9999));
  vec3 probe=textureLod(roomFlux,uvw,0.).rgb;
  float receiver=roomAt(P+N*.09);
  float level=texelFetch(roomDuty,ivec2(int(receiver),0),0).r;
  vec3 bounce=level*2.*probe/max(vec3(.105),1.-probe);
  // There is no sky below decks. Where a compartment's own lamps are strong,
  // its fill and the room its steel mirrors are their light come round
  // again. Both keep the level they had and take the colour of those lamps,
  // half way once the lamps deliver as much as the fill. A warm pool then
  // stays warm up its walls and a cool one cool, in place of one blue wash.
  vec3 luma=vec3(.2126,.7152,.0722);
  float own=dot(bounce,luma);
  float theirs=own/(1.2+own);
  vec3 lampHue=bounce/max(.001,own);
  irradiance=mix(irradiance,lampHue*dot(irradiance,luma),theirs);
  radiance=mix(radiance,lampHue*dot(radiance,luma),theirs);
  irradiance+=bounce*(.15+.39*max(0.,N.y)+.08*abs(N.x));
  // Bare metal needs something close by to reflect. Read the same field
  // ahead of the mirror ray, so a lit bench or a dark corner slides across
  // a casting as the eye moves and steel stays apart from grey paint.
  // Roughness varies continuously across a powder coated surface. A
  // binary threshold here used to print hard-edged islands on blue paint.
  float localReturn=max(smoothstep(.12,.56,metalnessFactor),1.-smoothstep(.28,.58,material.roughness));
  if(localReturn>0.){
    vec3 ahead=clamp((P+N*.06+R*(.40+.55*material.roughness)-fieldOrigin)*fieldScale,vec3(.0001),vec3(.9999));
    vec3 seen=textureLod(roomFlux,ahead,0.).rgb;
    // Deckhead and sole have very different reflectances. The dark lower
    // hemisphere gives turned metal a rolled edge rather than a grey fill.
    float gloss=1.-material.roughness;
    float overhead=smoothstep(-.49+.40*gloss,.56-.43*gloss,R.y);
    radiance*=1.-.45*localReturn*(1.-overhead)*gloss;
    radiance+=level*localReturn*min(2.*seen/max(vec3(.105),1.-seen),vec3(7.))*
       (.037+.074*overhead)*(.46+.65*gloss);
  }
  // The coves reach vertical bezels and shoulder restraints on both bridges
  // even when the nearest four reflections change. It is the same light on
  // every face. Turning away from the eye no longer earns a pale outline.
  if(receiver==bridgeRooms.x || receiver==bridgeRooms.y) {
    irradiance+=min(bounce,vec3(5.))*.24*(1.-abs(N.y))+level*vec3(.035,.050,.062);
  }
  if(receiver==bridgeRooms.x) {
    // Approximate the curved display as three broad luminous panels.
    // A high mip integrates the actual horizon, so the wash fades with
    // the planet when the ship turns away and never crosses the liner.
    for(int j=-1;j<=1;j++) {
      float offset=float(j);
      vec3 delta=vec3(2.37*offset,-1.63,43.82+.15*abs(offset))-P;
      float d2=dot(delta,delta);
      vec3 sky=textureLod(bowRadiance,vec2(.5+.31*offset,.42),8.4).rgb;
      irradiance+=sky*(1.6+9.2*max(0.,dot(N,delta*inversesqrt(.01+d2))))/(2.4+d2);
    }
    // Decks, desk tops and armrests also mirror the picture itself, in
    // the right place and only as sharply as their finish allows.
    if(R.z<-.02){
      vec3 hit=P+R*((43.86-P.z)/R.z);
      vec2 pane=vec2(.5+hit.x/7.12,(hit.y+2.634)/2.);
      float soft=.03+.5*material.roughness*material.roughness;
      vec2 framed=smoothstep(vec2(-soft),vec2(soft),pane)*(1.-smoothstep(vec2(1.-soft),vec2(1.+soft),pane));
      vec3 picture=textureLod(bowRadiance,clamp(pane,0.,1.),log2(1280.*soft)).rgb;
      radiance+=1.2*picture*framed.x*framed.y;
    }
  }
  // Strip reflection, using the closest point on the long axis to the
  // reflected view ray.
  for(int j=0;j<stripCount;j++) {
    vec3 offset=stripPoint[j].xyz-P;
    vec3 axis=stripAxis[j].xyz;
    float span=stripAxis[j].w;
    // Diffuse light leaves the nearest part of the lamp, so the pool takes
    // the length of the fitting before it fades with distance.
    vec3 nearest=offset+axis*clamp(-dot(offset,axis),-span,span);
    float d2=dot(nearest,nearest);
    float fall=max(0.,1.-d2*stripColor[j].w);
    if(fall<=0.)continue;
    float d=sqrt(d2);
    vec3 L=nearest/max(.01,d);
    float cone=max(0.,-dot(stripAim[j].xyz,L));
    bool task=stripAim[j].w<0.;
    float emitter=task?smoothstep(stripCut[j],stripCut[j]+.49,cone):.19+.81*cone;
    // A selected lamp on the far side of an open door is attenuated on
    // selection. Keep its pool local to the receiving compartment.
    float reach=receiver==abs(stripAim[j].w)?1.:.12;
    vec3 power=stripColor[j].rgb*fall*fall*emitter*reach/(d2+stripPoint[j].w+.8*span*d);
    irradiance+=power*(.038+1.09*max(0.,dot(N,L)));
    vec3 projected=axis-R*dot(R,axis);
    float slide=-dot(offset,projected)/max(.001,dot(projected,projected));
    vec3 source=offset+axis*clamp(slide,-span,span);
    // Give the lens its own width. Close to, the highlight is a bar with two
    // edges and not a hairline.
    vec3 miss=R*max(0.,dot(source,R))-source;
    source+=miss*min(1.,(task?.030:.055)/max(.001,length(miss)));
    float away=max(.05,length(source));
    vec3 specL=source/away;
    float bar=1./(1.+.48*span/max(.08,material.roughness*away));
    vec3 lobe=workedLobe(specL,V,N,groove,finishStretch,material.roughness,finishBase);
    reflectedLight.directSpecular+=power*bar*max(0.,dot(specL,N))*min(lobe,vec3(24.));
  }
  float peak=max3(reflectedLight.directSpecular);
  reflectedLight.directSpecular/=1.+.145*max(0.,peak-1.);
}
`
// The two slots light their own housing in proportion to delivered thrust.
// Metal beside them stays warm for a while after the flame has gone. Both
// fall off within a few metres, and a cold nozzle keeps its plain finish.
const torchSpill=`
if(torchLight.x+torchLight.y>.002){
  vec3 at=cameraPosition-vViewPosition*mat3(viewMatrix);
  vec3 o=vec3(abs(at.x),at.yz)-torchCentre;
  if(o.z>-.6&&abs(o.x)<9.&&abs(o.y)<7.){
    vec3 hand=vec3(at.x<0.?-1.:1.,1.,1.);
    vec3 N=hand*(normal*mat3(viewMatrix)),V=hand*(geometryViewDir*mat3(viewMatrix));
    vec3 toward=vec3(clamp(o.x,-2.5,2.5),0.,clamp(o.z,.05,2.4))-o;
    float d2=dot(toward,toward),mouth=smoothstep(-.6,.1,o.z);
    vec3 L=toward*inversesqrt(max(.0001,d2));
    vec3 spill=vec3(.40,.68,1.)*6.5*torchLight.x*mouth/(.35+d2);
    float square=max(0.,dot(N,L));
    irradiance+=spill*(.12+.88*square);
    reflectedLight.directSpecular+=.3*spill*square*min(vec3(24.),
      workedLobe(L,V,N,hand*(finishGroove*mat3(viewMatrix)),finishStretch,material.roughness,finishBase));
    totalEmissiveRadiance+=vec3(1.,.24,.045)*1.1*torchLight.y*torchLight.y*mouth*exp(-6.*d2);
  }
}
`
// Occlusion acts on the light that arrives from all round, and on half of a
// direct lamp, so a section view keeps the depth of its corners. A highlight
// that has shrunk below the pixel would flicker as the ship or the eye moves.
// Past inspection range its peak is traded for stability.
const settle=`
float finishGlint=max3(reflectedLight.directSpecular);
reflectedLight.directSpecular/=1.+.85*smoothstep(.004,.06,finishFoot)*max(0.,finishGlint-.55);
reflectedLight.directDiffuse*=mix(1.,finishShade,.5);
irradiance*=finishShade;
radiance*=finishGloss;
reflectedLight.directSpecular*=finishGloss;
#include <lights_fragment_end>
`

// The original exterior uses several solid plates below the hinged lids.
// Open only the holes above the real collars from access.bank. The mixed
// banks have unequal row and column intervals, so use the exported centres.
function coamings(spec){
 const delta=(members,i,coord)=>[...new Set(members.map(m=>m.p[i]))]
   .map(t=>'abs('+coord+'-'+t.toFixed(5)+')').reduce((a,b)=>'min('+a+','+b+')')
 const banks=['forward','aft','strike'].map((k,i)=>{
   const {members}=spec.hull.find(h=>h.id===k+'S')
   const r=k==='strike'?.47:.434
   return `
   if (bankOpen[${i}]>0. && abs(bay.z-${((members[0].p[2]+members.at(-1).p[2])/2).toFixed(5)})<4.5) {
     float d=length(vec2(${delta(members,0,'abs(bay.x)')},${delta(members,2,'bay.z')}))-${r};
     if(d<-.012)discard;
     // A machined lip with a dark chamfer inside it. Resolve both edges over
     // at least a pixel, so the ring thins with range and does not sparkle.
     float lip=1.-smoothstep(.044-baySoft,.044+baySoft,d);
     vec3 ring=mix(vec3(.086,.111,.138),vec3(.42,.47,.51),smoothstep(.007-baySoft,.007+baySoft,d));
     diffuseColor.rgb=mix(diffuseColor.rgb,ring,lip);
     finishLip=max(finishLip,lip*smoothstep(.007-baySoft,.007+baySoft,d));
   }
   `
 })
 return `
 vec3 bay=cameraPosition-vViewPosition*mat3(viewMatrix);
 float baySoft=max(.0015,.6*max(length(dFdx(bay)),length(dFdy(bay))));
 if (bay.y>3.6&&bay.y<4.69&&abs(bay.x)<8.4) {
   ${banks.join('')}
 }
 `
}

// The contact pass uses the common probeCoords layout, three lengths of
// cabin packed vertically. Reconstruct each texel's location in that frame
// at 1/3 resolution (two samples per metre). The one-texel guard at each end
// of a full-size run is included in the inverse transform below.
// The direction is static. Fixture power and faults still use the dynamic
// strip uniforms. There is no camera-dependent texture or per-frame upload.
function contactField({lights},field){
 const nx=cabinWidth*2,ny=cabinHeight*2,runs=cabinRuns
 const length=cabinLength/runs,nz=Math.round(2*(length+2/6))
 const voxels=new Uint8Array(4*nx*ny*runs*nz)
 const lamps=[]
 for(const f of lights){
   const id=field.ids.get(f.room)
   if(!id)continue
   ;(lamps[id]??=[]).push(f)
 }
 const [x0,y0,z0]=field.origin,[sx,sy,sz]=field.scale
 const {nx:w,ny:h,nz:d,data}=field
 for(let r=0;r<runs;r++)for(let k=0;k<nz;k++){
   const z=r*length+(k+.5)*(length+2/6)/nz-1/6
   const iz=Math.floor((z-z0)*sz*d)
   for(let j=0;j<ny;j++){
     const y=(j+.5)/2-3,iy=Math.floor((y-y0)*sy*h)
     for(let i=0;i<nx;i++){
       const x=(i+.5)/2-cabinWidth/2,ix=Math.floor((x-x0)*sx*w)
       const off=4*(i+nx*(j+ny*(r+runs*k)))
       const local=iy<h&&iy>=0&&lamps[data[4*(ix+w*(iy+h*iz))+3]]
       let a=0,b=.10,c=0
       if(local)for(const f of local){
         const axis=f.axis,p=f.position
         let u=p[0]-x,v=p[1]-y,t=p[2]-z
         const shift=Math.max(-f.span,Math.min(f.span,u*axis[0]+v*axis[1]+t*axis[2]))
         u-=axis[0]*shift;v-=axis[1]*shift;t-=axis[2]*shift
         const dist=u*u+v*v+t*t,reach=1-dist/(f.radius*f.radius)
         if(reach<=0||v<-.08)continue
         const force=reach*reach*f.flux[1]*f.norm/((f.soft+dist)*Math.sqrt(.02+dist))
         a+=force*u;b+=force*v;c+=force*t
       }
       b=Math.max(b,.10)
       const scale=127/Math.sqrt(a*a+b*b+c*c)
       voxels[off]=Math.round(127.5+scale*a)
       voxels[off+1]=Math.round(127.5+scale*b)
       voxels[off+2]=Math.round(127.5+scale*c)
       voxels[off+3]=255
     }
   }
 }
 const tex=new T.Data3DTexture(voxels,nx,ny*runs,nz)
 tex.magFilter=tex.minFilter=T.LinearFilter
 tex.needsUpdate=true
 return tex
}

export function fitMaterials(hull,scene,spec,grain,maps){
 // The worker bakes only fixed texels. Live lamp selection, power and
 // faults always follow this watch's rig and the current ship state.
 const rig=lightLayout(spec),field=maps?.field??deckField(rig)
 const marks=maps?.marks??makeWear()
 marks.anisotropy=4
 const flux=new T.Data3DTexture(field.data,field.nx,field.ny,field.nz)
 flux.magFilter=flux.minFilter=T.LinearFilter
 flux.needsUpdate=true
 const stock=maps?.stock??makeStock(),walked=maps?.walked??trafficPlan(spec),flown=maps?.flown??exposurePlan(spec)
 const traffic=planTexture(walked),exposure=planTexture(flown)
 const supply=practicals(field.ids),duty=new T.DataTexture(supply.data,supply.size,1)
 duty.needsUpdate=true
 bridgeDuty.value=supply.level('01-C09')
 const decks=[spec.deck??-2.86,spec.levels?.service?.deck??-.31,spec.levels?.upper?.deck??1.57]
 const slots=()=>({value:Array.from({length:4},()=>new T.Vector4())})
 const uniforms={
   bowRadiance:{value:null},roomFlux:{value:flux},roomDuty:{value:duty},
   fieldOrigin:{value:new T.Vector3(...field.origin)},fieldScale:{value:new T.Vector3(...field.scale)},
   soles:{value:new T.Vector3(...decks)},
   bridgeRooms:{value:new T.Vector2(field.ids.get('01-C09')??-1,field.ids.get('01-P07')??-1)},
   stripCount:{value:0},interiorWeight:{value:0},stripPoint:slots(),stripAxis:slots(),stripAim:slots(),stripColor:slots(),
   stripCut:{value:new T.Vector4()}
 }
 const shop={wearMarks:{value:marks},baseGrain:{value:grain},stockRelief:{value:stock}}
 const deckPlan={causeMap:{value:traffic},causeFrame:{value:new T.Vector4(...walked.frame)}}
 const hullPlan={causeMap:{value:exposure},causeFrame:{value:new T.Vector4(...flown.frame)}}
 const torch=spec.hull.find(h=>h.kind==='torch')
 const torches={torchLight:{value:new T.Vector2()},
   torchCentre:{value:torch?new T.Vector3(Math.abs(torch.exit[0]),torch.exit[1],torch.p[2]+.04):new T.Vector3(0,0,1e4)}}
 const dark={value:new T.Vector4()}
 const seen=new Set(),plates=new Map(),leaves=new Map(),consoleLenses=new Map(),holes=coamings(spec),opened={value:new T.Vector3()}
 hull.traverse(child=>{
   let m=child.material
   if(!m?.isMeshStandardMaterial)return
   const key=finishKey(m.name),deck=/^Deck *\|/.test(m.name),lit=!!m.emissive.getHex()
   const lensed=lit&&deck?lensFor(key):null
   // Indicators belong to the systems that drive them. Lamps and printed
   // legends join the shared program, so they answer to their own room.
   if(lit&&!lensed){if(deck)setPly(m,key);return}
   const tags=spec.groups[child.name]||spec.groups[child.parent?.name]
   // The console cover has an anti-glare finish. Separate its shared
   // material once so portholes and other lenses retain their polish.
   const touchGlass=key==='glass'&&tags?.system==='consoles'
   if(touchGlass){
     if(!consoleLenses.has(m))consoleLenses.set(m,m.clone())
     child.material=m=consoleLenses.get(m)
   }
   const plate=tags?.layer==='skin'&&!tags.gate
   const leaf=deck&&!lit&&tags?.layer==='inside'&&!!tags.gate&&leafFinishes.has(key)
   if(plate||leaf){
     const own=plate?plates:leaves
     if(!own.has(m))own.set(m,m.clone())
     child.material=m=own.get(m)
   }
   if(key==='wood'&&child.geometry&&!child.geometry.hasAttribute('grainAxis')){
     const axis=grainAttribute(child.geometry)
     if(axis)child.geometry.setAttribute('grainAxis',axis)
   }
   if(seen.has(m))return
   seen.add(m)
   m.polygonOffset=false
   if(deck&&!plate)setPly(m,key,leaf)
   // Keep packed surface maps, metal visors and glass free of hull wear.
   const worn=!lit&&!/visor|glass|display|surfaceSuit|^ink$/i.test(key)&&!m.normalMap
   // The Bridge cushions are exported as carbon. They are upholstery too.
   const textile=/^(webbing|blanket|linen|leather|cot|carbon)$/.test(key)
   const grainStrength=textile||key==='wood' ? .95 : .74
   const flags=new T.Vector4(+textile,+(key==='wood'),+['floor','tile','rubber'].includes(key),
                              m.name.startsWith('Deck')?grainStrength:.63)
   let finish
   if(worn){
     // Opaque paint is a dielectric over metal, and cloth is never metal.
     // Names outside the schedule keep their exported response.
     const made=recipe(m.name)
     if(made.metal!==undefined)m.metalness=made.metal
     if(made.rough!==undefined)m.roughness=made.rough
     finish=finishUniforms(made)
   }else if(key==='glass'&&lit){m.metalness=0;m.roughness=touchGlass ? .44 : .08}
   const lensUniform=lensed?{value:new T.Vector4(...lensed)}:dark
   const craft=worn&&!plate?metallurgy(key):null
   const dieFinish=m.name==='Deck | machined'&&Object.hasOwn(m,'onBeforeCompile')?m.onBeforeCompile:null
   m.customProgramCacheKey=()=>'escort-strip'+(dieFinish?'-die':'')+(worn?'-wear':'')+(plate?'-plate':'')+(craft?.program||'')
   m.onBeforeCompile=shader=>{
     dieFinish?.(shader)
     Object.assign(shader.uniforms,uniforms,{lens:lensUniform})
     if(plate){
       Object.assign(shader.uniforms,torches,{bankOpen:opened})
       shader.fragmentShader='uniform vec3 bankOpen,torchCentre;\nuniform vec2 torchLight;\nfloat finishLip=0.;\n'+
         shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n'+holes)
     }
     shader.fragmentShader=lampPars+shader.fragmentShader
       .replace('#include <emissivemap_fragment>',lensLight)
       .replace('#include <lights_fragment_maps>',groovedMaps)
       .replace('#include <lights_fragment_end>',lampLight+(plate?torchSpill:'')+settle)
     if(!worn)return
     Object.assign(shader.uniforms,shop,plate?hullPlan:deckPlan,finish,{coatType:{value:flags}},craft?.uniforms)
     const declarations='varying vec3 vFinishPoint; flat varying mat3 vFinishAxes; flat varying vec3 vGrainAxis;\n'
     shader.vertexShader='attribute vec3 grainAxis;\n'+declarations+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vFinishAxes=mat3(normalize(modelMatrix[0].xyz),normalize(modelMatrix[1].xyz),normalize(modelMatrix[2].xyz));
      vFinishPoint=transformed*vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));
      vGrainAxis=grainAxis;
     `)
     shader.fragmentShader=declarations+finishPars+(craft?.pars||'')+
       shader.fragmentShader.replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+surface(plate,craft?.body))
   }
 })
 const forward=new T.Vector3(),picked={room:'',near:[],count:0}
 let heat=0,burned
 const update=(camera,inside,state)=>{
   opened.value.set(state.pose.forward||0,state.pose.aft||0,state.pose.strike||0)
   if(state.mode==='cutaway'||inside)opened.value.set(0,0,0)
   // The housing takes seconds to come up to temperature and longer to lose
   // it. Both rates are for the picture. SCS has no nozzle temperature.
   const drive=state.os?.drive,level=drive&&thrustLevel(drive)||0,now=state.os?.time
   if(now!==undefined){
     const dt=burned===undefined?0:Math.max(0,now-burned)
     burned=now
     heat+=(level-heat)*(1-Math.exp(-dt/(level>heat?4.5:13)))
   }
   torches.torchLight.value.set(level,heat)
   // The exploded study lifts D2 and D3 off D1. Take their soles with them.
   const apart=state.id==='exploded'
   uniforms.soles.value.set(decks[0],decks[1]+(apart?9:0),decks[2]+(apart?16.5:0))
   if(supply.update(state)){duty.needsUpdate=true;bridgeDuty.value=supply.level('01-C09')}
   uniforms.interiorWeight.value=Number(inside)
   uniforms.stripCount.value=0
   if(!inside)return
   const {near,room,count}=rig.select(camera.position,camera.getWorldDirection(forward),state.zone,state.pose,picked)
   uniforms.stripCount.value=count
   for(let i=0;i<count;i++){
     const f=near[i].light,weight=near[i].weight*f.norm*supply.level(f.room)*fixtureDuty(f,state)
     const p=f.position,a=f.axis,b=f.beam,c=f.flux
     uniforms.stripPoint.value[i].set(p[0],p[1],p[2],f.soft)
     uniforms.stripAxis.value[i].set(a[0],a[1],a[2],f.span)
     uniforms.stripAim.value[i].set(b[0],b[1],b[2],(f.task?-1:1)*field.ids.get(f.room))
     uniforms.stripColor.value[i].set(c[0]*weight,c[1]*weight,c[2]*weight,1/(f.radius*f.radius))
     uniforms.stripCut.value.setComponent(i,f.cut)
   }
   return room
 }
 // Short contact rays point to the local luminaires, including lamps
 // offset from a vertical switch rack or a handhold.
 const overhead=contactField(rig,field)
 update.bow=uniforms.bowRadiance
 update.uniforms={cabinDirection:{value:overhead}}
 update.dispose=()=>{for(const map of [marks,flux,overhead,stock,traffic,exposure,duty])map.dispose()}
 return update
}
