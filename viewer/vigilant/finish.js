import * as T from 'three'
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
 diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.29,.313,.325),.44*wear*scar);
 diffuseColor.rgb += cloth*vec3(.082,.067,.059)*pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);
 roughnessFactor=clamp(roughnessFactor+wear*(.37*pores+.33*brush+.13*stipple+.11*oxide-.17*scar+.059*tread)-.061+.25*cloth,.19,.97);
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

export function fitMaterials(hull,scene,spec,grain){
 const marks=makeWear()
 marks.anisotropy=4
 const seen=new Set()
 hull.traverse(child=>{
   const m=child.material
   if(!m?.isMeshStandardMaterial||seen.has(m)||m.emissive.getHex())return
   seen.add(m)
   const key=m.name.replace(/^Deck *\| */,'').split('.')[0]
   if(/visor|glass|ink|display/i.test(key))return
   const textile=/^(webbing|blanket|linen|leather|cot)$/.test(key)
   // Leave legible paint on narrow fittings. Keep the stronger weave
   // and grain on textiles and wood, and preserve the exterior finish.
   const grainStrength=textile||key==='wood' ? .95 : .74
   const flags=new T.Vector4(+textile,+(key==='wood'),+['floor','tile','rubber'].includes(key),
                              m.name.startsWith('Deck')?grainStrength:.63)
   m.customProgramCacheKey=()=> 'watch-metres-1'
   m.onBeforeCompile=shader=>{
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
 // Only four light uniforms, even when all the decks and tubes are in view.
 // Fade out at the fifth fixture's distance to avoid popping at crossings.
 const fittings=spec.fixtures.map(([x,y,s,p,warm])=>({
   v:new T.Vector3(x,y,s),p,c:new T.Color(warm?0xffc284:0xd9ecff)
 }))
 const nearby=Array.from({length:4},()=>{
   const l=new T.PointLight(0xffffff,0,4.8,1.6);scene.add(l);return l
 })
 const update=(camera,inside)=>{
   const pos=camera.position
   if(!inside){for(const l of nearby)l.intensity=0;return}
   for(const f of fittings){
     const off=f.v.y-pos.y
     f.d=f.v.distanceToSquared(pos)+(off<-.1||off>1.98?42:0)
   }
   fittings.sort((a,b)=>a.d-b.d)
   const stop=Math.min(28,fittings[4]?.d??28)
   nearby.forEach((l,i)=>{
     const f=fittings[i]
     if(!f){l.intensity=0;return}
     l.position.copy(f.v);l.position.y-=.119;l.color.copy(f.c)
     l.intensity=Math.min(1,Math.max(0,(stop-f.d)/2.4))*Math.min(5.32,f.p*.124)
     l.distance=f.p<12?1.97:4.62
   })
 }
 update.dispose=()=>marks.dispose()
 return update
}
