import {
  BufferGeometry, DepthTexture, Float32BufferAttribute, FloatType, HalfFloatType, Matrix4, Mesh, NoBlending,
  OrthographicCamera, ShaderMaterial, Vector2, Vector4, WebGLRenderTarget,
} from 'three';
import { cabinPars } from './cabin.js';

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Extract before downsampling. This keeps even thin navigation LEDs and the
// edges of the torch vanes bright, without lifting the black areas of the LCDs.
const highlight = (surface = '') => /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D image;
  uniform vec2 pixel;
  uniform sampler2D viewDepth;
  uniform vec4 lens;
  uniform float contact;
  uniform mat4 eyePose;
  ${cabinPars}

  // Recover view-space points from the ship's depth buffer. The baked vertex
  // occlusion handles seams, this short-range term handles large flat plates
  // where a chair foot or a tool falls between the vertices.
  vec3 cameraPoint(vec2 uv) {
    float depth = texture2D(viewDepth, uv).r;
    #ifndef USE_REVERSED_DEPTH_BUFFER
      depth = 1.0 - depth;
    #endif
    float z = lens.x / mix(lens.x / lens.y, 1.0, depth);
    return vec3((uv * 2.0 - 1.0) * lens.zw, -1.0) * z;
  }
  // Find very short cast shadows below objects smaller than a probe, such
  // as instruments and cups. March toward the local practical, in view space.
  // A narrow depth window rejects the silhouettes of unrelated foreground
  // objects. This is part of the existing half-resolution contact pass.
  float nearShadow(vec3 p, vec3 n) {
    vec3 point = (eyePose * vec4(p + n * 0.085, 1.0)).xyz;
    vec4 sampleDir = texture(cabinDirection, probeCoords(point));
    vec3 incident = (sampleDir.xyz * 2.0 - sampleDir.w) * mat3(eyePose);
    float nl = dot(incident, n);
    if (nl < 0.12 || p.z <= -8.0) return 0.0;
    float pixelSize = -2.0 * p.z * lens.w * pixel.y;
    vec3 offset = p + n * min(0.018, 0.002 + 0.54 * pixelSize);
    vec3 ray = normalize(incident + 0.09 * n) * min(0.32, 0.045 + 58.0 * pixelSize);
    float hit = 0.0;
    for (int j = 0; j < 8; ++j) {
      float t = (float(j) + 0.75) * 0.125;
      vec3 q = offset + ray * t * t;
      if (q.z > -lens.x) break;
      vec2 screen = 0.5 - 0.5 * q.xy / (lens.zw * q.z);
      if (any(greaterThan(abs(screen - 0.5), vec2(0.5)))) break;
      float distanceToSurface = cameraPoint(screen).z - q.z;
      float blocker = smoothstep(0.002 + 0.45 * pixelSize, 0.009 + pixelSize, distanceToSurface);
      hit += blocker * (1.0 - smoothstep(0.057, 0.16, distanceToSurface)) * (1.0 - 0.74 * t);
    }
    return 0.65 * smoothstep(0.12, 0.66, nl) * (1.0 - exp2(-0.72 * hit));
  }

  ${surface}
  float contactShade() {
    if (contact <= 0.0) return ${surface ? 'surfaceShade()' : '1.0'};
    vec2 uv = (floor(vUv / pixel + 0.001) + 0.5) * pixel;
    vec3 p = cameraPoint(uv);
    if (p.z < -16.0) return 1.0;
    vec3 dx = cameraPoint(uv + vec2(pixel.x, 0.0)) - p;
    vec3 dy = cameraPoint(uv + vec2(0.0, pixel.y)) - p;
    vec3 bx = p - cameraPoint(uv - vec2(pixel.x, 0.0));
    vec3 by = p - cameraPoint(uv - vec2(0.0, pixel.y));
    vec3 n = normalize(cross(abs(dx.z) < abs(bx.z) ? dx : bx, abs(dy.z) < abs(by.z) ? dy : by));
    float radius = clamp(0.124 / (-p.z * lens.w * pixel.y), 3.0, 43.0);
    vec2 axis = vec2(0.966, 0.259);
    float shade = 0.0;
    for (int j = 0; j < 10; ++j) {
      float t = (float(j) + 0.5) * 0.1;
      vec2 delta = round(axis * mix(1.2, radius, t * t)) * pixel;
      vec3 toSample = cameraPoint(uv + delta) - p;
      float d = max(0.001, length(toSample));
      float horizon = max(0.0, (dot(n, toSample) - 0.0013) / d - 0.095);
      shade += horizon * (1.0 - smoothstep(0.021, 0.25, d));
      axis = mat2(-0.73737, 0.67549, -0.67549, -0.73737) * axis;
    }
    float horizonShade = 1.0 - min(0.66, shade * 0.31);
    float contactShadow = nearShadow(p, n) * (1.0 - smoothstep(4.0, 8.0, -p.z));
    float weight = contact * (1.0 - smoothstep(10.0, 16.0, -p.z));
    return mix(1.0, horizonShade * (1.0 - contactShadow), weight);
  }
  vec3 peak(vec2 uv) {
    vec3 c = texture2D(image, uv).rgb;
    float m = max(c.r, max(c.g, c.b));
    float energy = min(24.0, max(m - mix(1.12, 0.83, contact), 0.0));
    return c * (energy / max(m, 0.001));
  }
  void main() {
    vec2 d = 0.5 * pixel;
    vec3 c = peak(vUv - d) + peak(vUv + d) +
      peak(vUv + vec2(d.x, -d.y)) + peak(vUv + vec2(-d.x, d.y));
    gl_FragColor = vec4(c * 0.25, contactShade());
  }
`;

// Overlapping bilinear footprints act as a low-pass filter at each scale.
const diffuse = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D image;
  uniform vec2 pixel;
  void main() {
    vec2 d = pixel * 1.45;
    vec3 c = texture2D(image, vUv).rgb * 4.0;
    c += texture2D(image, vUv - d).rgb + texture2D(image, vUv + d).rgb;
    c += texture2D(image, vUv + vec2(d.x, -d.y)).rgb + texture2D(image, vUv + vec2(-d.x, d.y)).rgb;
    c += 2.0 * (texture2D(image, vUv + vec2(d.x, 0.)).rgb + texture2D(image, vUv - vec2(d.x, 0.)).rgb +
      texture2D(image, vUv + vec2(0., d.y)).rgb + texture2D(image, vUv - vec2(0., d.y)).rgb);
    gl_FragColor = vec4(c / 16.0, 1.0);
  }
`;

// Each camera rig can define its own response after tonemapping and before
// the final output transform. The inspection camera is the default.
const finish = ({
  shoulder = '0.50, 1.4', tint = 'vec3(1.0)', grain = '1.0, 2.8',
  response = /* glsl */ `
    // Match the higher contrast photographic look while retaining colour in
    // dark navy panels and warm survey paint through AgX's shoulder.
    vec3 c = pow(max(gl_FragColor.rgb, vec3(0.0)), vec3(mix(1.065, 1.048, cabin)));
    gl_FragColor.rgb = clamp(mix(vec3(luminance(c)), c, mix(1.125, 1.025, cabin)), 0.0, 1.0);
  `,
}) => /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D image, closeGlow, farGlow, haze, highlights;
  uniform vec2 pixel;
  uniform float diffusion, cabin;
  uniform bool smoothEdges;
  uniform sampler2D mainDepth;
  uniform vec2 clipRange;
  float pathLength() {
    float z = texture2D(mainDepth, vUv).r;
    #ifndef USE_REVERSED_DEPTH_BUFFER
      z = 1.0 - z;
    #endif
    return clipRange.x / mix(clipRange.x / clipRange.y, 1.0, z);
  }

  // At resolutions too large for a multisampled HDR buffer, integrate across
  // high-contrast diagonals only. Keep fine axial lettering sharp.
  vec3 antialias(vec3 c) {
    vec3 n = texture2D(image, vUv + vec2(0., pixel.y)).rgb;
    vec3 s = texture2D(image, vUv - vec2(0., pixel.y)).rgb;
    vec3 w = texture2D(image, vUv - vec2(pixel.x, 0.)).rgb;
    vec3 e = texture2D(image, vUv + vec2(pixel.x, 0.)).rgb;
    vec2 slope = abs(vec2(luminance(e - w), luminance(n - s)));
    float low = min(slope.x, slope.y);
    float contrast = low / (max(slope.x, slope.y) + 0.018);
    return mix(c, (n + s + w + e) * 0.25, smoothstep(0.21, 0.89, contrast) * 0.37);
  }

  void main() {
    vec3 hdr = texture2D(image, vUv).rgb;
    if (smoothEdges) hdr = antialias(hdr);
    float shade = texture2D(highlights, vUv).a;
    hdr *= mix(shade, 1.0, smoothstep(${shoulder}, luminance(hdr)));
    vec3 halo = texture2D(closeGlow, vUv).rgb * 0.036 +
                texture2D(farGlow, vUv).rgb * 0.040 +
                texture2D(haze, vUv).rgb * 0.039;
    vec2 xy = vUv * 2.0 - 1.0;
    if (cabin > 0.0) {
      // A trace of atmospheric perspective keeps consecutive pressure doors
      // legible down the long spine. Do not veil space in free flight.
      float distanceToDeck = pathLength();
      float air = min(0.135, max(0.0, distanceToDeck - 1.72) * 0.0065);
      air *= 1.0 - smoothstep(45.0, 80.0, distanceToDeck);
      hdr = mix(hdr, vec3(0.026, 0.048, 0.070), air * cabin);
    }
    float lens = 1.0 - mix(0.118, 0.292, cabin) * smoothstep(0.18, 1.9, dot(xy, xy));
    gl_FragColor = vec4((hdr + halo * diffusion * ${tint}) * lens, 1.0);
    #include <tonemapping_fragment>
    ${response}
    #include <colorspace_fragment>
    float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    gl_FragColor.rgb += (noise - 0.5) * mix(${grain}, cabin) / 255.0;
  }
`;

export function makeOptics(renderer, profile = {}) {
  const gl = renderer.getContext();
  const samples = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES);
  // A floating-point reversed depth buffer keeps the millimetre-scale hull
  // details distinct from their backing plates even at the wide orbit lens.
  const reversed = renderer.capabilities.reversedDepthBuffer;
  const depthFormat = reversed ? gl.DEPTH_COMPONENT32F : gl.DEPTH_COMPONENT24;
  const depthSamples = gl.getInternalformatParameter(gl.RENDERBUFFER, depthFormat, gl.SAMPLES);
  const multisample = Array.from(samples ?? []).find(n => n <= 4 && n > 1 && depthSamples?.includes(n)) ?? 0;

  // One geometry pass. The alpha channel of the first downsample holds
  // short-range contact shading without a separate geometry or normals pass.
  function target(label, depthBuffer = false) {
    const buffer = new WebGLRenderTarget(1, 1, {
      type: HalfFloatType, depthBuffer, resolveDepthBuffer: false,
      storeMultisampledDepthBuffer: false,
    });
    buffer.texture.name = 'Intrepid / ' + label;
    return buffer;
  }
  const main = target('radiance', true);
  main.depthTexture = new DepthTexture(1, 1, reversed ? FloatType : undefined);
  const levels = ['highlights', 'near glow', 'far glow', 'haze'].map(name => target(name));
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const ortho = new OrthographicCamera(-1, 1, 1, -1, 0, 2);
  ortho.position.z = 1;
  function pass(fragmentShader, extra = {}) {
    return new ShaderMaterial({
      vertexShader, fragmentShader, blending: NoBlending, depthTest: false, depthWrite: false,
      uniforms: { image: { value: null }, pixel: { value: new Vector2() }, ...extra },
    });
  }
  const extract = pass(highlight(profile.surface), {
    ...profile.uniforms,
    viewDepth: { value: main.depthTexture }, lens: { value: new Vector4() }, contact: { value: 0 },
    cabinDirection: { value: null }, eyePose: { value: new Matrix4() },
  });
  const blur = pass(diffuse);
  const output = pass(finish(profile), {
    highlights: { value: levels[0].texture },
    closeGlow: { value: levels[1].texture },
    farGlow: { value: levels[2].texture },
    haze: { value: levels[3].texture },
    diffusion: { value: 1 },
    mainDepth: { value: main.depthTexture }, clipRange: { value: new Vector2() }, cabin: { value: 0 },
    smoothEdges: { value: false },
  });
  // A flight camera can use the same depth and highlight buffers for its
  // own lens treatment. The inspection rig keeps the standard passes.
  const triangle = new Mesh(geo, extract);
  function draw(input, destination, material) {
    triangle.material = material;
    material.uniforms.image.value = input.texture;
    material.uniforms.pixel.value.set(1 / input.width, 1 / input.height);
    renderer.setRenderTarget(destination);
    renderer.render(triangle, ortho);
  }
  return {
    resize(w, h, high) {
      // Keep 4x HDR MSAA for fine details when it fits, but avoid hundreds of
      // extra megabytes of colour and depth attachments at desktop 4K.
      const next = w * h <= (high ? 3_100_000 : 1_450_000) ? multisample : 0;
      if (main.samples !== next && w === main.width && h === main.height) main.dispose();
      main.samples = next;
      output.uniforms.smoothEdges.value = next === 0;
      main.setSize(w, h);
      for (const level of levels) {
        w = Math.max(1, Math.ceil(w / 2));
        h = Math.max(1, Math.ceil(h / 2));
        level.setSize(w, h);
      }
    },
    render(scene, camera, cabin, lamps) {
      const depth = profile.surfaceDepth?.(cabin) || cabin > 0;
      main.resolveDepthBuffer = main.storeMultisampledDepthBuffer = depth;
      extract.uniforms.contact.value = output.uniforms.cabin.value = Number(cabin);
      if (depth) {
        output.uniforms.clipRange.value.set(camera.near, camera.far);
        extract.uniforms.eyePose.value.copy(camera.matrixWorld);
        extract.uniforms.cabinDirection.value = lamps?.uniforms.cabinDirection.value ?? null;
        const projection = camera.projectionMatrix.elements;
        extract.uniforms.lens.value.set(camera.near, camera.far, 1 / projection[0], 1 / projection[5]);
      }
      renderer.setRenderTarget(main);
      renderer.render(scene, camera);
      draw(main, levels[0], extract);
      for (let i = 1; i < levels.length; i++) draw(levels[i - 1], levels[i], blur);
      output.uniforms.diffusion.value = 1 - .24 * cabin;
      draw(main, null, output);
    },
    dispose() {
      main.dispose();
      for (const level of levels) level.dispose();
      geo.dispose();
      extract.dispose();
      blur.dispose();
      output.dispose();
    },
  };
}
