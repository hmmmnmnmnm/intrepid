// Keep the common lens, HDR targets and MSAA budget. Only the cabin's
// response changes. The shared contact pass traces ten discrete directions
// into a half-size buffer. At control inspection distances its separate
// samples can leave a staircase around the rim of a key.
import {makeOptics as flightOptics} from './radiance.js'

const cabinResponse=`
  vec3 c=max(gl_FragColor.rgb,vec3(0.));
  if(cabin>0. && shade<.997){
    // Resolve the penumbra in the existing contact buffer. Stay on the
    // shaded side of an edge so there is no new halo on the lit side.
    // Preserve the darkest joint under a switch or an instrument bezel.
    vec2 r=pixel*clamp(2.6/max(.20,pathLength()),1.5,6.);
    vec2 a=r*vec2(.93,.37),b=r*vec2(-.37,.93);
    vec4 ring=vec4(texture2D(highlights,vUv+a).a,
                   texture2D(highlights,vUv-a).a,
                   texture2D(highlights,vUv+b).a,
                   texture2D(highlights,vUv-b).a);
    float mean=dot(clamp(ring,shade-.18,shade+.20),vec4(.25));
    float soft=mix(shade,mean,.75*smoothstep(.24,.84,shade));
    // Keep the contact core and compress the outer steps. This is a
    // luminance correction after the lens. Do not spill onto live lamps.
    float ownLight=luminance(c);
    float fade=1.-smoothstep(.28,.80,ownLight);
    float weight=smoothstep(.41,1.,soft);
    float adjusted=mix(soft,1.,weight*.44);
    // Bed a part in its joint. Where the resolved core is dark the two faces
    // shade each other further than ten short rays can find. Leave what is
    // already near black alone so a seam keeps its detail, and stay off
    // anything bright enough to be a picture or a legend.
    float bedded=(1.-smoothstep(.30,.74,soft))*smoothstep(.016,.085,ownLight)*
                 (1.-smoothstep(.24,.56,ownLight));
    adjusted*=1.-.17*bedded;
    c*=1.+fade*clamp((adjusted-shade)/max(shade,.34),-.19,.17);
    // The light left in a joint has come off the faces that make it and
    // carries their colour. Plain grey there reads as soot.
    c=max(mix(vec3(luminance(c)),c,1.+.16*fade*bedded),vec3(0.));
  }
  c=pow(c,vec3(mix(1.065,1.048,cabin)));
  gl_FragColor.rgb=clamp(mix(vec3(luminance(c)),c,mix(1.125,1.025,cabin)),0.,1.);
`

export function makeOptics(renderer,profile={}){
  return flightOptics(renderer,{...profile,response:cabinResponse})
}
