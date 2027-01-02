// Lamp lenses, printed legends and the laminated pane over the bow array.
import {Vector4} from 'three'
import {lightLayout} from './lighting.js'
import spec from './ship.json' with {type:'json'}

// Fraction of the normal practicals now burning on the Bridge. The finish
// pass writes it when SCS changes, and the reflections in the pane read it.
export const bridgeDuty={value:1}

// gain, brightness left at a glancing angle, follows the room supply, and
// the share of emission kept where the material is only a printed legend.
// A louvred strip is bright from below and quiet from along the passage.
// Legends take the room light as print does. They keep enough of their own to
// be found in the dark and no longer outshine a live readout.
// A lens seen square on is the brightest thing in its room and falls away
// sooner towards a glancing eye, so a strip reads as a source and not as
// white paint. Pictures and legends keep the levels they had.
const lenses={light:[.94,.18,1,1],lamp:[.92,.26,1,1],glass:[.50,1,0,1],ink:[1,.60,1,.36]}
export const lensFor=key=>Object.hasOwn(lenses,key)?lenses[key]:null

// The overhead strips that can appear in the pane, longest and strongest
// first. Lamps in line on one trunk are a single continuous lens.
export const paneStrips=6
export function overheads(rig=lightLayout(spec)){
 const rows=new Map()
 for(const f of rig.lights){
   if(f.room!=='01-C09'||f.task)continue
   const [x,y,z]=f.position,key=Math.round(20*x),run=f.span*Math.abs(f.axis[2])
   let row=rows.get(key)
   if(!row)rows.set(key,row={x,y,from:Infinity,to:-Infinity,power:0,flux:f.flux})
   row.from=Math.min(row.from,z-run);row.to=Math.max(row.to,z+run)
   row.power+=Math.max(...f.flux)
 }
 return [...rows.values()].sort((a,b)=>b.power-a.power).slice(0,paneStrips)
}

const paneVertex=`
 #include <begin_vertex>
 panePoint=(modelMatrix*vec4(transformed,1.)).xyz;
`
const panePars=`
 varying vec3 panePoint;
 uniform vec4 paneFrame, paneStrip[${paneStrips}], paneLamp[${paneStrips}];
 uniform float paneBow, paneDuty;
`
// The picture sits behind 12 mm of coated laminate. Trace the eye ray back to
// the louvred strips on the deckhead. The outer face returns a sharp image and
// the inner face a weaker copy, displaced by the thickness of the glass. A
// black ceramic margin hides the seal. Nothing here alters the feed itself.
const paneLight=`
 #include <color_fragment>
 {
   vec3 sight=normalize(panePoint-cameraPosition);
   vec3 face=normalize(vec3(-paneBow*panePoint.x,0.,1.));
   float square=clamp(-dot(sight,face),.02,1.);
   float film=.020+.98*pow(1.-square,5.);
   vec3 away=reflect(sight,face);
   vec3 glare=vec3(0.);
   if(away.y>.004&&paneDuty>0.){
     for(int leaf=0;leaf<2;leaf++){
       vec3 origin=panePoint+float(leaf)*.018*(sight+face*square);
       for(int j=0;j<${paneStrips};j++){
         float throwTo=(paneStrip[j].y-origin.y)/away.y;
         if(throwTo<=0.)continue;
         vec3 hit=origin+away*throwTo;
         float soft=.005+.004*throwTo+.014*float(leaf);
         float across=1.-smoothstep(paneLamp[j].w-soft,paneLamp[j].w+soft,abs(hit.x-paneStrip[j].x));
         float along=1.-smoothstep(paneStrip[j].w-.05,paneStrip[j].w+.05,abs(hit.z-paneStrip[j].z));
         glare+=paneLamp[j].rgb*across*along*(leaf==0?1.:.40);
       }
     }
   }
   vec2 inset=min(panePoint.xy-paneFrame.xy,paneFrame.zw-panePoint.xy);
   float clear=smoothstep(.007,.020,min(inset.x,inset.y));
   vec3 seen=diffuseColor.rgb*(1.-film)+glare*film*paneDuty;
   diffuseColor.rgb=mix(vec3(.0035,.005,.0075),seen,clear);
 }
`
// Fit over whatever program the stage has already given the glass, so the
// eye-to-window projection and its detail filter run first and unchanged.
export function fitPane(glass,{min,max}){
 const m=glass.material
 if(!m?.isMaterial||m.userData.pane)return
 m.userData.pane=true
 const strips=overheads(),blank=()=>Array.from({length:paneStrips},()=>new Vector4()),place=blank(),lamp=blank()
 strips.forEach((s,i)=>{
   const peak=Math.max(...s.flux)||1,level=3*Math.sqrt(s.power/strips[0].power)
   place[i].set(s.x,s.y,(s.from+s.to)/2,(s.to-s.from)/2)
   lamp[i].set(level*s.flux[0]/peak,level*s.flux[1]/peak,level*s.flux[2]/peak,.03)
 })
 const edge=Math.max(Math.abs(min.x),Math.abs(max.x),.01)
 const uniforms={
   paneFrame:{value:new Vector4(min.x,min.y,max.x,max.y)},
   // Slope of the face per metre off the centreline, from its depth of bow.
   paneBow:{value:2*(max.z-min.z)/(edge*edge)},
   paneStrip:{value:place},paneLamp:{value:lamp},paneDuty:bridgeDuty
 }
 const fitted=m.onBeforeCompile,key=m.customProgramCacheKey
 m.onBeforeCompile=function(shader,renderer){
   fitted.call(this,shader,renderer)
   if(!shader.vertexShader.includes('#include <begin_vertex>')||!shader.fragmentShader.includes('#include <color_fragment>'))return
   Object.assign(shader.uniforms,uniforms)
   shader.vertexShader='varying vec3 panePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',paneVertex)
   shader.fragmentShader=panePars+shader.fragmentShader.replace('#include <color_fragment>',paneLight)
 }
 m.customProgramCacheKey=function(){return key.call(this)+'-pane'}
 m.needsUpdate=true
}
