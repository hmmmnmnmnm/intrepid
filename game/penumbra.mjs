import {ringPlane} from '../viewer/stage/rings.js'

// Concentrate detail on the narrow region where the sun passes through the
// upper atmosphere. Keep the location of every gap in the radial ice atlas
// in agreement with its shadow on the cloud deck and the star occultation.
const clouds=/* glsl */ `
  vec2 roll(vec2 uv, vec2 centre, vec2 ratio, float angle) {
    vec2 q = (uv-centre) * ratio;
    float r = dot(q,q);
    float a = angle * exp2(-r);
    float cs = cos(a), sn = sin(a);
    return centre + (mat2(cs,-sn,sn,cs)*q) / ratio;
  }
  vec3 cloudDeck(vec3 n) {
    float lat = dot(n,ringPole);
    float east = dot(n, normalize(cross(giantAxis,ringPole)));
    vec2 flow = vec2(east,lat);
    flow.x += .00069*seconds;
    // Sheared anticyclones in the shear layer between two streams.
    flow = roll(flow,vec2(.55,.174),vec2(8.9,19.),-2.8);
    flow = roll(flow,vec2(-.38,-.27),vec2(6.3,14.3),3.45);
    vec2 billow = texture2D(grain,flow*vec2(1.3,2.8)).rg-.5;
    vec2 shear = texture2D(grain,flow*vec2(4.7,6.1)+.18*billow).rg-.5;
    flow += .026*billow + .009*shear;
    vec2 detail = texture2D(grain,flow*vec2(3.8,12.9) + .25*shear).rg-.5;
    float y = flow.y + .006*detail.x;
    float belt = texture2D(grain,vec2(y*2.18+.31, .2)).g;
    vec2 eddy = texture2D(grain,vec2(flow.x*.49, y*12.6)+.13*billow).rg;
    float high = texture2D(grain,vec2(y*23.8+.04*eddy.g,.15)).g;
    float breaks = smoothstep(.24,.78,.49*belt+.38*eddy.y+.13*high+
        .27*billow.x+.23*shear.y+.23*detail.y);
    vec3 haze = mix(vec3(.175,.104,.070),vec3(.88,.748,.58),breaks);
    vec3 cold = vec3(.21,.318,.39)*(.74+.66*eddy.x);
    haze = mix(haze,cold,.72*smoothstep(.46,.87,abs(lat)));
    return haze * (.72+.43*eddy.r+.21*high+.20*detail.x);
  }

  vec4 ice(vec3 offset) {
    vec2 uv = ringUV(offset);
    float mip = clamp(log2(max(1.,fwidth(uv.x)*1540.)),0.,6.);
    if (uv.x<.05 || uv.x>.97) return vec4(0.);
    return textureLod(divisions,uv,mip);
  }

  vec3 penumbra(vec3 ray) {
    vec3 result = .76 * night(ray);
    float axial = dot(ray,giantAxis);
    vec3 radial = (ray*axial-giantAxis)/giantRadius;
    float r = length(radial);
    float edge = max(.00004,fwidth(r));
    if (axial <= 0. || r>2.59) return result;
    float hit = 1e4;
    float tilt = dot(sunAxis,ringPole);
    if(r<1.16) {
      float mu = sqrt(max(0.,1.-r*r));
      vec3 n = normalize(radial-ray*mu);
      float nl = dot(n,sunAxis);
      float dz = abs(1.-r);
      float day = smoothstep(-.12,.75,nl);
      vec3 scatter = mix(vec3(.016,.057,.149), vec3(.214,.51,.748),day) * smoothstep(-.32,.04,nl);
      vec3 air = scatter*(.81*exp(-250.*dz) + .12*exp(-61.*dz) + .035*exp(-21.*dz));
      if(r<1.+edge) {
        hit = axial-giantRadius*mu;
        float shadowDistance = -dot(n,ringPole)/tilt;
        vec4 band = ice(n+sunAxis*shadowDistance);
        float direct = pow(max(0.,nl),.76) * (1.-.9*band.a*step(0.,shadowDistance));
        float bounce = 1.-smoothstep(.0,.75,abs(dot(n,ringPole)));
        vec3 illumination = vec3(1.08,.957,.859)*direct +
          vec3(.006,.013,.024)*(.33+bounce) + vec3(.056,.017,.006)*exp(-18.*abs(nl));
        vec3 mist = scatter*(.36*pow(1.-mu,3.)+.012);
        vec3 radiance = cloudDeck(n)*illumination + mist + vec3(.0011,.0019,.0033);
        result = mix(radiance,result,smoothstep(1.-edge,1.+edge,r));
      }
      result += air;
    }
    float t = ringDistance(ray);
    if(t>0. && t<hit) {
      vec3 p = (ray*t-giantAxis)/giantRadius;
      vec4 grains = ice(p);
      float sunDistance = length(p-sunAxis*min(0.,dot(p,sunAxis)));
      float lit = smoothstep(.983,1.019,sunDistance);
      // Grazing sunlight only illuminates the top of a dense belt. The
      // volume seen through each lane grows with the obliquity of the view.
      float view = abs(dot(ray,ringPole));
      float mu0 = abs(tilt);
      float density = 1.-pow(max(.0,1.-grains.a),.61/max(.23,view));
      float phase = mu0 / (mu0 + view);
      vec3 inscatter = vec3(.355,.323,.314)*phase*(.28+.72*grains.a)*lit;
      vec3 reflected = vec3(.015,.025,.044)*max(.05,1.-.45*(length(p)-1.));
      result = mix(result, grains.rgb*(inscatter+reflected),density);
    }
    return result;
  }
`

// The salvage route cuts just outside the outermost ice band. Give the
// shepherd moon's sky, the hull shadow and both bridge feeds the same sun.
export function satellite({Vector3}){
  const axis=(x,y,z)=>new Vector3(x,y,z).normalize()
  return {
    view:[ringPlane+clouds,'penumbra(ray)'],
    giant:{axis:axis(.532,-.178,.826),radius:.307},
    ringPole:axis(-.235,.934,.272),
    starlight:.39,
    light:{
      sun:axis(.834,.488,-.26),key:[1,.806,.61],power:11.35,
      rim:[.59,.72,1],bounce:2.21,sky:[.46,.58,.82],ground:[.50,.52,.69],
      fill:.64,probe:1.12,rotation:-.31,exposure:1.08
    }
  }
}
