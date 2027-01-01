// Both camera feeds are linear HDR. Extend the shared highlight pass once
// after compositing, leaving optical instruments and text outside the lens.
const contactField=/* glsl */ `
  uniform float flightContact;
  // Reject background, grazing silhouettes and points on disconnected
  // hulls. A tangent-plane bias scaled by pixel footprint keeps a shallow
  // landing pad from darkening as the camera moves back.
  float horizon(vec3 p, vec3 n, vec2 uv, float span, float bias) {
    vec3 delta = cameraPoint(uv) - p;
    float length2 = max(1e-8, dot(delta,delta));
    float height = max(0.0, dot(delta,n) - bias);
    float falloff = max(0.0, 1.0 - length2 / (span * span));
    return max(0., height * inversesqrt(length2) - .046) * falloff;
  }

  float surfaceShade() {
    if(flightContact <= 0.0) return 1.0;
    vec2 uv = (floor(vUv / pixel + .001) + .5) * pixel;
    vec3 point = cameraPoint(uv);
    float z = -point.z;
    if (z > 950.0) return 1.0;
    vec2 a = vec2(pixel.x, 0.);
    vec2 b = vec2(0., pixel.y);
    vec3 x1 = cameraPoint(uv+a) - point;
    vec3 x2 = point - cameraPoint(uv-a);
    vec3 y1 = cameraPoint(uv+b) - point;
    vec3 y2 = point - cameraPoint(uv-b);
    vec3 dx = abs(x1.z)<abs(x2.z) ? x1 : x2;
    vec3 dy = abs(y1.z)<abs(y2.z) ? y1 : y2;
    float footprint = 2.0 * z * lens.w * pixel.y;
    if(max(abs(dx.z),abs(dy.z)) > 14.0 * footprint) return 1.0;
    vec3 n = normalize(cross(dx,dy));
    float span = clamp(.39 + .069 * z, .39, 21.0);
    float radius = clamp(.81 * span / footprint, 4., 39.);
    // Two staggered rings in six directions, interleaved at half size.
    // Stay pixel-locked, so a paused scene and a photograph match.
    vec2 axis = vec2(.985,.174);
    if (mod(floor(gl_FragCoord.y) + floor(gl_FragCoord.x),2.)>.5)
      axis = vec2(.766,.643);
    float sum = 0.;
    for (int j=0;j<6;j++) {
      vec2 offset = axis * radius;
      float close = horizon(point,n,uv+round(offset*.21)*pixel,span*.56,.26*footprint);
      float farSide = horizon(point,n,uv+round(offset*.78)*pixel,span*1.22,.62*footprint);
      sum += max(close,farSide*.87);
      axis = mat2(.5,.8660254,-.8660254,.5)*axis;
    }
    float weight = flightContact * (1.0-smoothstep(425.0,950.0,z));
    return mix(1.,max(.38,exp2(-.615*sum)),weight);
  }
`

// AgX has already rolled off the sun. Print mids at a steeper slope,
// keeping separation in dark equipment and neutral whites on the screens.
// Keep the flight HUD and the station menus out of this transform.
const response=/* glsl */ `
    vec3 light = max(gl_FragColor.rgb,vec3(0.));
    float y = luminance(light);
    float body = smoothstep(.004,.15,y);
    float outboard = 1.0 - cabin;
    float sat = mix(.91,.76,outboard) + .072*body;
    vec3 negative = mix(vec3(y), light, sat);
    float black = 1.0 - smoothstep(.002,.12,y);
    float silver = smoothstep(.20,.85,y);
    vec3 density = vec3(mix(1.070,1.092,outboard)) - .024*black;
    vec3 c = pow(max(negative,vec3(0.0)), density);
    c *= mix(1.04,1.09,body) * (1.0 - .074*silver);
    // Slightly cool reflected light, warm halation at hard highlights.
    c *= vec3(1.) + vec3(-.046,.006,.040)*black + vec3(.025,.001,-.035)*silver;
    gl_FragColor.rgb = clamp(c + vec3(.00074,.00088,.00112),0.,1.);
`

export function flightOptics(state){
  const flightContact={value:0}
  return {
    surface:contactField, response,
    shoulder:'.56, 1.82', tint:'vec3(1.085,.90,.80)', grain:'4.2, 3.6',
    uniforms:{flightContact},
    surfaceDepth(cabin){
      const enabled=cabin<=0 && state.quality!=='fast' && state.environment!=='warp'
      flightContact.value=Number(enabled)
      return enabled
    }
  }
}
