import * as T from 'three'
import {lightLayout,deckField} from './lighting.js'
import {makeWear} from '../stage/wear.js'

// The same two filtered, seeded fields as Intrepid. Map in metres in the
// part's reference frame so scratches stay on a leaf when it slides open.
const surface=`
 vec3 nShip = transformNormalByInverseViewMatrix(normal,viewMatrix);
 vec3 localN = abs(nShip * vFinishAxes);
 vec2 uv = localN.y > max(localN.x,localN.z) ? vFinishPoint.xz :
           localN.x > localN.z ? vFinishPoint.zy : vFinishPoint.xy;
 float cloth = coatType.x;
 float wood = coatType.y;
 float deck = coatType.z * smoothstep(.84,.99,nShip.y);
 float wear = coatType.w;
 vec4 stock = texture2D(baseGrain,uv * vec2(.74,.96));
 vec4 pore = texture2D(baseGrain,uv * (3.65 + 3.5*cloth));
 vec4 cuts = texture2D(wearMarks,uv*(1.08+.53*cloth));
 float brush = (cuts.g-.5)*(.48+.76*metalnessFactor)+.32*(stock.b-.5);
 float stipple = (cuts.b-.5)*.79 + (pore.a-.5)*.65;
 float scar = (1.-cloth)*cuts.r*(.53+stock.g+.57*deck);
 float tread = deck*(cuts.a-.126);
 float pores = .75*(stock.r-.5)+.24*(stock.g-.5)+.32*(pore.g-.5);
 float oxide = smoothstep(.59,.82,.62*stock.r+.38*pore.g);
 vec2 fibre = uv*1170.;
 vec2 weave = sin(fibre)*(1.-smoothstep(vec2(.32),vec2(2.6),fwidth(fibre)));
 float twill = cloth * weave.x*weave.y;
 float along = uv.y + uv.x*.089 + .018*stock.r + .005*stock.g;
 float growth = wood * (sin(along*359.+stock.g*9.)*.14 + sin(along*97.)*.088)
              * (1.-smoothstep(.002,.011,fwidth(uv.y)));
 float value = .62*pores + .32*brush + .23*stipple - .11*oxide + .45*tread + .17*twill + growth;
 diffuseColor.rgb *= clamp(.963+value*wear,.32,1.61);
 diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.29,.313,.325),.126*wear*scar);
 diffuseColor.rgb += cloth*vec3(.082,.067,.059)*pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);
 roughnessFactor=clamp(roughnessFactor+wear*(.37*pores+.33*brush+.13*stipple+.11*oxide-.17*scar+.059*tread)-.101+.26*cloth,.19,.97);
 // A shallow embossed tread, scored paint, cross weave and open wood pores.
 vec3 dp=dFdx(-vViewPosition),dq=dFdy(-vViewPosition);
 vec3 tp=cross(dq,normal),tq=cross(normal,dp);
 float detP=dot(dp,tp);
 float relief=wear*(.00135*tread-.00017*scar+.00015*twill+.00056*growth+.00019*brush);
 vec3 gradP=(tp*dFdx(relief)+tq*dFdy(relief))*sign(detP)/max(abs(detP),1.e-10);
 vec3 etch=mat3(viewMatrix)*vFinishAxes*vec3(stipple,brush,pore.g-.5)*wear*(.088+.135*cloth);
 normal=normalize(normal+etch-gradP*inversesqrt(1.+23.*dot(gradP,gradP)));
 #if defined(USE_COLOR_ALPHA) || defined(USE_COLOR)
   diffuseColor.rgb*=mix(vec3(1.),vColor.rgb,.56);
 #endif
`

// Strip reflection, using the closest point on the long axis to the reflected
// view ray. Keep this in the physical material pass, ahead of tone mapping.
// Four lamps are sufficient because distant rooms retain their diffuse field.
const lampPars=`
uniform highp sampler3D roomFlux;
uniform vec3 fieldOrigin, fieldScale;
uniform vec2 bridgeRooms;
uniform sampler2D bowRadiance;
uniform int stripCount;
uniform float interiorWeight;
uniform vec4 stripPoint[4], stripAxis[4], stripAim[4], stripColor[4];
`
const lampLight=`
if (interiorWeight>0.) {
  vec3 P=cameraPosition-vViewPosition*mat3(viewMatrix);
  vec3 N=normal*mat3(viewMatrix);
  vec3 V=geometryViewDir*mat3(viewMatrix);
  vec3 R=reflect(-V,N);
  vec3 uvw=clamp((P+N*.09-fieldOrigin)*fieldScale,vec3(.0001),vec3(.9999));
  vec3 probe=texture(roomFlux,uvw).rgb;
  vec3 bounce=2.*probe/max(vec3(.105),1.-probe);
  irradiance+=bounce*(.15+.39*max(0.,N.y)+.08*abs(N.x));
  ivec3 cell=ivec3(uvw*vec3(textureSize(roomFlux,0)));
  float receiver=round(texelFetch(roomFlux,cell,0).a*255.);
  // Let the console wash and overhead coves read on vertical bezels and
  // shoulder restraints even when the nearest four reflections change.
  if(receiver==bridgeRooms.x || receiver==bridgeRooms.y) {
    float edge=pow(1.-saturate(dot(N,V)),2.);
    irradiance+=min(bounce,vec3(5.))*(.18+.23*edge)*(1.-abs(N.y));
    irradiance+=vec3(.14,.21,.27)*(.6+edge);
  }
  if(receiver==bridgeRooms.x) {
    // Approximate the curved display as three broad luminous panels.
    // A high mip integrates the actual horizon, so the wash fades with
    // the planet when the ship turns away and never crosses the liner.
    for(int j=-1;j<=1;j++) {
      float offset=float(j);
      vec3 delta=vec3(2.37*offset,-1.63,43.82+.15*abs(offset))-P;
      float d2=dot(delta,delta);
      vec3 L=delta*inversesqrt(.01+d2);
      vec3 sky=textureLod(bowRadiance,vec2(.5+.31*offset,.42),8.4).rgb;
      float incidence=max(0.,dot(N,L));
      irradiance+=sky*(1.6+9.2*incidence)/(2.4+d2);
      // Broad, low-contrast reflection on the brushed deck and armrests.
      float glint=pow(max(0.,dot(R,L)),9.);
      reflectedLight.directSpecular+=sky*glint*incidence*.21/(1.+.15*d2);
    }
  }
  for(int j=0;j<stripCount;j++) {
    vec3 offset=stripPoint[j].xyz-P;
    float d2=dot(offset,offset);
    float fall=max(0.,1.-d2*stripColor[j].w);
    if(fall<=0.)continue;
    vec3 axis=stripAxis[j].xyz;
    float halfWidth=stripAxis[j].w;
    vec3 L=offset*inversesqrt(max(.0001,d2));
    float cone=max(0.,-dot(stripAim[j].xyz,L));
    bool task=stripAim[j].w<0.;
    float emitter=task?smoothstep(.40,.89,cone):.19+.81*cone;
    // A selected lamp on the far side of an open door is attenuated on
    // selection. Keep its pool local to the receiving compartment.
    float reach=receiver==abs(stripAim[j].w)?1.:.12;
    vec3 power=stripColor[j].rgb*fall*fall*emitter*reach/(d2+stripPoint[j].w);
    irradiance+=power*(.074+1.06*max(0.,dot(N,L)));
    vec3 projected=axis-R*dot(R,axis);
    float slide=-dot(offset,projected)/max(.001,dot(projected,projected));
    vec3 source=offset+axis*clamp(slide,-halfWidth,halfWidth);
    vec3 specL=source*inversesqrt(max(.0001,dot(source,source)));
    float spread=1./(1.+.56*halfWidth/max(.08,material.roughness*sqrt(d2)));
    reflectedLight.directSpecular+=power*spread*max(0.,dot(specL,N))
      *BRDF_GGX(mat3(viewMatrix)*specL,geometryViewDir,geometryNormal,material);
  }
  float peak=max3(reflectedLight.directSpecular);
  reflectedLight.directSpecular/=1.+.19*max(0.,peak-1.);
}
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
     if(d<.048)diffuseColor.rgb=d<.007?vec3(.086,.111,.138):vec3(.49,.57,.63);
   }
   `
 })
 return `
 vec3 bay=cameraPosition-vViewPosition*mat3(viewMatrix);
 if (bay.y>3.6&&bay.y<4.69&&abs(bay.x)<8.4) {
   ${banks.join('')}
 }
 `
}

export function fitMaterials(hull,scene,spec,grain){
 const marks=makeWear(),rig=lightLayout(spec),field=deckField(rig)
 marks.anisotropy=4
 const flux=new T.Data3DTexture(field.data,field.nx,field.ny,field.nz)
 flux.magFilter=flux.minFilter=T.LinearFilter
 flux.needsUpdate=true
 const slots=()=>({value:Array.from({length:4},()=>new T.Vector4())})
 const uniforms={
   bowRadiance:{value:null},roomFlux:{value:flux},fieldOrigin:{value:new T.Vector3(...field.origin)},fieldScale:{value:new T.Vector3(...field.scale)},
   bridgeRooms:{value:new T.Vector2(field.ids.get('01-C09')??-1,field.ids.get('01-P07')??-1)},
   stripCount:{value:0},interiorWeight:{value:0},stripPoint:slots(),stripAxis:slots(),stripAim:slots(),stripColor:slots()
 }
 const seen=new Set(),plates=new Map(),holes=coamings(spec),opened={value:new T.Vector3()}
 hull.traverse(child=>{
   let m=child.material
   if(!m?.isMeshStandardMaterial||m.emissive.getHex())return
   const tags=spec.groups[child.name]||spec.groups[child.parent.name]
   const plate=tags?.layer==='skin'&&!tags.gate
   if(plate){
     if(!plates.has(m))plates.set(m,m.clone())
     child.material=m=plates.get(m)
   }
   if(seen.has(m))return
   seen.add(m)
   const key=m.name.replace(/^Deck *\| */,'').split('.')[0]
   // Keep packed surface maps, metal visors and glass free of hull wear.
   const worn=!/visor|glass|ink|display|surfaceSuit/i.test(key)&&!m.normalMap
   const textile=/^(webbing|blanket|linen|leather|cot)$/.test(key)
   const grainStrength=textile||key==='wood' ? .95 : .74
   const flags=new T.Vector4(+textile,+(key==='wood'),+['floor','tile','rubber'].includes(key),
                              m.name.startsWith('Deck')?grainStrength:.63)
   m.customProgramCacheKey=()=>'escort-strip'+(worn?'-wear':'')+(plate?'-plate':'')
   m.onBeforeCompile=shader=>{
     Object.assign(shader.uniforms,uniforms)
     if(plate){
       shader.uniforms.bankOpen=opened
       shader.fragmentShader='uniform vec3 bankOpen;\n'+shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n'+holes)
     }
     shader.fragmentShader=lampPars+shader.fragmentShader.replace('#include <lights_fragment_end>',lampLight+'\n#include <lights_fragment_end>')
     if(!worn)return
     Object.assign(shader.uniforms,{coatType:{value:flags},wearMarks:{value:marks},baseGrain:{value:grain}})
     const declarations='varying vec3 vFinishPoint; flat varying mat3 vFinishAxes;\n'
     shader.vertexShader=declarations+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vFinishAxes=mat3(normalize(modelMatrix[0].xyz),normalize(modelMatrix[1].xyz),normalize(modelMatrix[2].xyz));
      vFinishPoint=transformed*vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));
     `)
     shader.fragmentShader=declarations+'uniform sampler2D baseGrain,wearMarks; uniform vec4 coatType;\n'+
       shader.fragmentShader.replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+surface)
   }
 })
 const forward=new T.Vector3()
 const update=(camera,inside,state)=>{
   opened.value.set(state.pose.forward||0,state.pose.aft||0,state.pose.strike||0)
   if(state.mode==='cutaway'||inside)opened.value.set(0,0,0)
   uniforms.interiorWeight.value=Number(inside)
   uniforms.stripCount.value=0
   if(!inside)return
   const {near,room}=rig.select(camera.position,camera.getWorldDirection(forward),state.zone,state.pose)
   uniforms.stripCount.value=near.length
   near.forEach(({light:f,weight},i)=>{
     const [r,g,b]=f.flux
     uniforms.stripPoint.value[i].set(...f.position,f.soft)
     uniforms.stripAxis.value[i].set(...f.axis,.5*f.size[0])
     uniforms.stripAim.value[i].set(...f.aim,(f.task?-1:1)*field.ids.get(f.room))
     uniforms.stripColor.value[i].set(r*weight,g*weight,b*weight,1/(f.radius*f.radius))
   })
   return room
 }
 // The shared optics pass accepts a direction field. Use its constant case
 // for short screen-space contact rays under overhead strips. A single texel
 // is independent of the scout's probe bounds and deck packing.
 const overhead=new T.Data3DTexture(new Uint8Array([128,255,128,255]),1,1,1)
 overhead.needsUpdate=true
 update.bow=uniforms.bowRadiance
 update.uniforms={cabinDirection:{value:overhead}}
 update.dispose=()=>{marks.dispose();flux.dispose();overhead.dispose()}
 return update
}
