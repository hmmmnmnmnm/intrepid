import { DoubleSide, MeshBasicMaterial, Vector3, Vector4 } from 'three';
import { lampPars, lampLighting } from './lamps.js';
import { workLights } from './worklights.js';
import { makeWear } from './wear.js';
import { capturePars, captureLight } from './slipstream.js';
import { metres, design, nozzleOffset, nozzleWidth } from './stations.js';

const painted = new Set('mustard primer ochre oxide flake safety orange stencil'.split(' '));
const textile = new Set('aniline bedding cloth cushion moss strap tan leather bolster strapwelt'.split(' '));
const tread = new Set(['nonslip', 'grip', 'basaltMat']);
const floorPaint = new Set(['walk', 'deck', 'slate']);
const smooth = new Set('visor panelglass sensor mirror glass canopy paint ink void surfaceSuit'.split(' '));

function projectPoint(shader) {
  // Use the already transformed view position. This includes parent pivots,
  // quantization decode transforms, and any instancing introduced by gltfpack.
  shader.vertexShader = /* glsl */ `
    varying vec3 vShipPoint;
    #ifdef JOINED
      attribute vec3 partOrigin;
      attribute vec4 partTurn;
      varying vec3 vPartPoint;
      flat varying vec3 vPartX, vPartY;
    #endif
  ` + shader.vertexShader.replace(
    '#include <project_vertex>', /* glsl */ `
      #include <project_vertex>
      vShipPoint = cameraPosition + (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;
      #ifdef JOINED
        vec4 q = normalize(partTurn);
        vPartX = vec3(1.0 - 2.0 * (q.y * q.y + q.z * q.z), 2.0 * (q.x * q.y + q.w * q.z), 2.0 * (q.x * q.z - q.w * q.y));
        vPartY = vec3(2.0 * (q.x * q.y - q.w * q.z), 1.0 - 2.0 * (q.x * q.x + q.z * q.z), 2.0 * (q.y * q.z + q.w * q.x));
        vPartPoint = (transformed - partOrigin) * mat3(vPartX, vPartY, cross(vPartX, vPartY));
      #endif
    `);
  shader.fragmentShader = /* glsl */ `
    varying vec3 vShipPoint;
    uniform sampler2D surfaceTile;
  ` + shader.fragmentShader;
}

const coatingPars = /* glsl */ `
  uniform vec3 finishFlags;
  uniform vec4 service;
  #ifdef JOINED
    varying vec3 vPartPoint;
    flat varying vec3 vPartX, vPartY;
  #elif defined(ARTICULATED)
    uniform mat4 modelMatrix;
  #endif
  #ifndef AIRFRAME
    uniform sampler2D handlingMarks;
  #endif
  vec4 surfaceField(sampler2D tile, vec3 p, vec3 n) {
    vec3 w = n * n;
    w *= w;
    w /= max(w.x + w.y + w.z, 0.0001);
    return w.x * texture2D(tile, p.yz) +
           w.y * texture2D(tile, p.xz) +
           w.z * texture2D(tile, p.xy);
  }
`;

const coating = /* glsl */ `
  vec3 shipNormal = transformNormalByInverseViewMatrix(normal, viewMatrix);
  // Follow the part as it folds. Unit axes remove the quantization scale
  // while retaining metres for scratches, tread and upholstery. Lighting
  // still samples the true world point and the rotated surface normal.
  #ifdef JOINED
    mat3 axes = mat3(vPartX, vPartY, cross(vPartX, vPartY));
    vec3 finishPoint = vPartPoint;
    vec3 finishNormal = shipNormal * axes;
  #elif defined(ARTICULATED)
    mat3 axes = mat3(normalize(modelMatrix[0].xyz), normalize(modelMatrix[1].xyz), normalize(modelMatrix[2].xyz));
    vec3 finishPoint = (vShipPoint - modelMatrix[3].xyz) * axes;
    vec3 finishNormal = shipNormal * axes;
  #else
    vec3 finishPoint = vShipPoint;
    vec3 finishNormal = shipNormal;
  #endif
  #ifdef AIRFRAME
    vec4 coat = surfaceField(surfaceTile, finishPoint * vec3(0.33, 0.36, 0.25), finishNormal);
    vec4 micro = texture2D(surfaceTile, 2.83 * (finishPoint.xz + finishPoint.y * vec2(0.79, -0.64)));
    float streak = coat.b * 0.67 + micro.g * 0.33;
    float patina = 0.86 * (coat.r - 0.5) + 0.43 * (streak - 0.5);
    float exposed = smoothstep(0.71, 0.98, 0.59 * coat.g + 0.41 * micro.a);
    float chipped = smoothstep(0.38, 0.455, streak * (micro.a * 0.35 + micro.r * 0.65));
    float scuff = max(0.0, coat.g - 0.56) * 0.14 + 0.24 * exposed;
    diffuseColor.rgb *= (1.055 + 0.14 * finishFlags.y) - 0.65 * patina;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.26, 0.31, 0.36), scuff);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.060, 0.083, 0.107), finishFlags.y * chipped);
    metalnessFactor = mix(metalnessFactor, 0.95, scuff);
    if (finishFlags.z > 0.5) {
      vec3 heat = mix(vec3(0.179,0.085,0.048), vec3(0.041,0.065,0.151),
        smoothstep(0.22, 0.67, coat.g));
      diffuseColor.rgb = mix(diffuseColor.rgb, heat, 0.71);
    }
    roughnessFactor += 0.016 + 0.26 * patina + 0.15 * (coat.g - 0.5) - 0.115 * scuff;
    vec3 etch = (micro.agr - 0.5) * vec3(0.042, 0.025, 0.034);
  #else
    // Soft goods have a finer stipple than the brushed wall and floor plates.
    float fabric = finishFlags.x;
    float wear = finishFlags.y;
    vec4 coat = surfaceField(surfaceTile, finishPoint * vec3(0.91, 0.77, 0.61), finishNormal);
    vec4 micro = texture2D(surfaceTile,
      (finishPoint.xz + vec2(0.83, -0.73) * finishPoint.y) * (3.2 + 4.4 * fabric));
    float patina = dot(coat.rgb - 0.5, vec3(0.62, 0.18, 0.20));
    float sheen = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
    vec3 etch = (micro.agr - 0.5) * (0.035 + 0.103 * fabric) * wear;
    vec3 baseCoat = diffuseColor.rgb;
    float baseRoughness = roughnessFactor;
    if (cabinLight > 0.0) {
      // Separate the enamel, bare metal, textiles and floor mats by the way
      // they catch a grazing reflection. Keep the authored colour underneath.
      float tread = float(finishFlags.z == 1.0);
      float deck = float(finishFlags.z == 2.0);
      float wood = float(finishFlags.z == 3.0);
      vec3 p = finishPoint * (1.068 + 0.72 * fabric + 0.32 * tread);
      vec4 marks = surfaceField(handlingMarks, p, finishNormal);
      float grain = marks.g - 0.5, grit = marks.b - 0.5;
      float bruise = smoothstep(0.61, 0.79, 0.71 * coat.r + 0.29 * micro.g);
      float scratch = marks.r * wear * (1.0 - fabric) * (0.42 + coat.r + 0.55 * deck);
      float tooth = (marks.a - 0.13) * tread;
      float brush = grain * metalnessFactor + (coat.b - 0.5) * 0.38;
      float pore = (micro.g - 0.5) * 0.87 + grit * 0.79 + micro.a * 0.34 - 0.17;
      float timber = 0.0;
      if (wood > 0.0) {
        float along = p.x + p.z * 0.073 + p.y * 0.53;
        timber = sin((along + 0.017 * coat.g) * 298.0 + coat.r * 10.0)
          * (1.0 - smoothstep(0.004, 0.012, fwidth(along)));
      }
      float variance = 0.72 * patina + 0.28 * brush + 0.255 * pore - 0.24 * bruise +
                       0.31 * tooth + 0.083 * timber;
      diffuseColor.rgb *= max(0.22, 1.0 + wear * (variance - 0.074));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.218, 0.233, 0.24), 0.27 * scratch);
      diffuseColor.rgb += fabric * sheen * vec3(0.068, 0.059, 0.053);
      float rough = 0.31 * patina + 0.18 * brush + 0.096 * pore + 0.10 * bruise;
      roughnessFactor += wear * (rough - 0.031 - 0.059 * deck + 0.105 * tooth) - 0.19 * scratch;
      // Surface relief is measured in metres. Derivatives avoid tangent seams
      // on bevels and on mapped triangles with no exported texture coordinates.
      vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
      vec3 tx = cross(dy, normal), ty = cross(normal, dx);
      float det = dot(dx, tx);
      // Only the millimetre-scale tread and cuts need height derivatives.
      // Filter the finer stipple in texture space to avoid sparkling in motion.
      float height = 0.00107 * tooth - 0.00012 * scratch;
      etch += vec3(grain, grit, micro.g - 0.5) * wear * (0.076 + 0.16 * fabric) * cabinLight;
      roughnessFactor = max(roughnessFactor, 0.215 * wear);
      vec3 gradient = (tx * dFdx(height) + ty * dFdy(height)) * sign(det) / max(abs(det), 1e-10);
      normal = normalize(normal - gradient * cabinLight * inversesqrt(1.0 + 50.0 * dot(gradient, gradient)));
      #if defined(USE_COLOR_ALPHA) || defined(USE_COLOR)
        // Bring back the narrow seams in the model’s vertex-baked occlusion.
        diffuseColor.rgb *= mix(vec3(1.0), vColor.rgb, 0.62);
      #endif
    }
    if (cabinLight < 1.0) {
      baseCoat *= 1.0 + wear * (0.46 * patina + 0.095 * (micro.a - 0.5) - 0.092);
      baseCoat += fabric * sheen * vec3(0.041, 0.038, 0.036);
      baseRoughness += wear * (0.27 * patina + 0.115 * (coat.b - 0.5));
      diffuseColor.rgb = mix(baseCoat, diffuseColor.rgb, cabinLight);
      roughnessFactor = mix(baseRoughness, roughnessFactor, cabinLight);
    }
    // Equipment that works outside: x chips, y grease, z mud, w deck height.
    if (service.x + service.y + service.z > 0.0) {
      float bot = 1.0 - service.z;
      vec4 field = surfaceField(surfaceTile, finishPoint * (0.92 + 1.1 * bot), finishNormal);
      vec4 flake = surfaceField(surfaceTile, finishPoint * (3.7 + 3.4 * bot) + 0.37, finishNormal);
      vec4 score = surfaceField(handlingMarks, finishPoint * (0.71 + 0.8 * bot), finishNormal);
      // Rolled edges turn quickly over a short distance. That is where paint goes first.
      float bend = length(fwidth(normal)) / max(length(fwidth(vViewPosition)), 1e-5);
      float edge = smoothstep(45.0 + 45.0 * bot, 230.0, bend);
      float loss = 0.55 * flake.r + 0.30 * flake.g + 0.15 * field.g + 0.20 * edge;
      float primer = service.x * smoothstep(0.672, 0.690, loss);
      float chip = service.x * smoothstep(0.698, 0.716, loss);
      float line = service.x * score.r * smoothstep(0.42, 0.68, field.g) * 0.62;
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.150, 0.068, 0.031), vec3(0.068, 0.078, 0.090), bot), 0.85 * primer);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.150, 0.158, 0.160), max(chip, line));
      metalnessFactor = max(metalnessFactor, 0.86 * chip);
      roughnessFactor = mix(roughnessFactor, 0.40, chip);
      vec4 drip = texture2D(surfaceTile, vec2(dot(finishPoint.xz, vec2(3.7, 3.1)), finishPoint.y * 0.23));
      float smear = 0.62 * smoothstep(0.50, 0.74, 0.7 * field.r + 0.3 * flake.b);
      float runs = 0.34 * smoothstep(0.54, 0.72, drip.r) * (1.0 - abs(finishNormal.y));
      #if defined(USE_COLOR_ALPHA) || defined(USE_COLOR)
        smear = max(smear, 0.7 * (1.0 - vColor.g));
      #endif
      float dirt = service.y * max(smear, runs);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.017, 0.012, 0.0092), dirt);
      roughnessFactor = mix(roughnessFactor, 0.56, 0.6 * dirt);
      if (service.z > 0.0) {
        float height = finishPoint.y - service.w;
        float low = saturate(-0.62 * height + 1.35 * flake.r + 0.55 * field.r - 0.10);
        float dust = 0.62 * saturate(finishNormal.y * (1.1 * field.r - 0.24));
        float cake = service.z * 0.84 * max(low, dust);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.089, 0.056, 0.028), vec3(0.266, 0.184, 0.100), flake.g), cake);
        metalnessFactor *= 1.0 - cake;
        roughnessFactor = mix(roughnessFactor, 0.93, cake);
      }
    }
  #endif
  #ifdef ARTICULATED
    etch = axes * etch;
  #endif
  normal = normalize(normal + mat3(viewMatrix) * etch);
  roughnessFactor = clamp(roughnessFactor, 0.06, 1.0);
`;

// Five blue discharge sheets behind four physical vanes. Reconstruct the
// nozzle coordinates in metres so these also work on UV-less exports.
const discharge = /* glsl */ `
  vec2 throat = vec2(abs(vShipPoint.x) - ${metres(nozzleOffset)}, vShipPoint.y - 1.25);
  vec2 q = throat / vec2(${metres(nozzleWidth - .554)}, ${metres(design.engine.exitHeight - .604)});
  vec2 a = abs(q);
  float fade = saturate(3.048 - a.x * 6.46) * saturate(3.11 - a.y * 6.35);
  float ripple = texture2D(surfaceTile, q * vec2(1.1, 8.4) + vec2(thrust * 0.06, 0.0)).r;
  vec2 flow = texture2D(surfaceTile, q * vec2(2.1, 1.2) - vec2(0.0, thrust * 0.05)).rg;
  float banding = 0.5 + 0.5 * cos(32.74 * a.y + 2.74 * (ripple - 0.5));
  float core = pow(banding, 6.89);
  float heat = fade * (0.48 + flow.x + ripple * 0.34) * (0.56 + 0.88 * flow.y)
    * (0.23 + 0.35 * banding + 2.84 * core);
  vec3 plasma = mix(vec3(0.002,0.009,0.021), vec3(0.004,0.227,1.145), saturate(heat * 1.17));
  plasma = mix(plasma, vec3(0.067,1.238,3.52), smoothstep(0.85, 2.16, heat));
  plasma = mix(plasma, vec3(1.38,5.21,8.84), smoothstep(2.16, 4.0, heat));
  diffuseColor.rgb = plasma * 1.52;
`;

// Restrain the point-like solar reflection on grazing panels. Let the broad
// light cards and luminous fixtures keep their full dynamic range.
const highlightShoulder = /* glsl */ `
  #ifdef AIRFRAME
    float peak = max3(reflectedLight.directSpecular);
    reflectedLight.directSpecular /= 1.0 + 0.42 * max(peak - 0.62, 0.0);
  #endif
`;

// An opal strip loses output toward a grazing angle. LCD blacks pick up
// a small reflection from the cover glass, with a slight edge roll-off.
const emitterSurface = /* glsl */ `
  if (cabinLight > 0.0) {
    vec3 outdoor = diffuseColor.rgb;
    vec3 face = cross(dFdx(vShipPoint), dFdy(vShipPoint));
    vec3 sight = normalize(cameraPosition - vShipPoint);
    float front = saturate(abs(dot(sight, face)) * inversesqrt(max(1e-20, dot(face, face))));
    #ifdef USE_MAP
      vec2 frame = vMapUv * 2.0 - 1.0;
      float edge = smoothstep(0.43, 1.81, dot(frame, frame));
      float angle = (1.0 - front) * (1.0 - front);
      diffuseColor.rgb *= (1.0 - 0.145 * edge) * (1.0 - 0.39 * angle);
      diffuseColor.rgb += vec3(0.034, 0.049, 0.072) * angle;
      #ifdef BONDED_LCD
        // Broad reflection of the bridge cove under the brow, feathered
        // across the cover. Fade the fine grain before it can shimmer.
        vec2 uv = vMapUv;
        float dust = texture2D(surfaceTile, uv * vec2(4.5, 1.1)).r;
        float band = (uv.y + .29 * sight.y + .09 * sight.x - .12);
        float sheen = exp(-55. * band * band) * (.35 + .65 * dust);
        diffuseColor.rgb += vec3(.014, .021, .031) * (sheen + angle * dust);
      #endif
    #else
      vec2 local = 1.8 * (vShipPoint.xz + vShipPoint.y * vec2(0.88, -0.49));
      float opal = texture2D(surfaceTile, local).g;
      diffuseColor.rgb *= lampTint * (0.72 + 0.25 * front + 0.15 * (opal - 0.5));
    #endif
    diffuseColor.rgb = mix(outdoor, diffuseColor.rgb, cabinLight);
  }
`;

function emitterFinish(material, key, grain, cabinLight, time) {
  const bus = key.startsWith('busLed') ? Number(key.slice(6)) : -1;
  const tint = new Vector3(0.84, 0.84, 0.84);
  if (key === 'whiteL' || key === 'softL') tint.set(0.52, 0.62, 0.76);
  if (key === 'warmL' || key === 'silkL' || key === 'coveL') tint.set(0.79, 0.617, 0.441);
  if (key === 'led' || key === 'dim' || key === 'sign') tint.setScalar(1.15);
  material.onBeforeCompile = shader => {
    projectPoint(shader);
    shader.uniforms.cabinLight = cabinLight;
    shader.uniforms.surfaceTile = { value: grain };
    shader.uniforms.lampTint = { value: tint };
    shader.fragmentShader = 'uniform float cabinLight; uniform vec3 lampTint;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>', '#include <color_fragment>\n' + emitterSurface);
  };
  if (bus >= 0) {
    const prepare = material.onBeforeCompile;
    material.onBeforeCompile = shader => {
      prepare(shader);
      shader.uniforms.busChannel = { value: bus };
      shader.uniforms.trafficTime = time;
      shader.fragmentShader = 'uniform float busChannel, trafficTime;\n' + shader.fragmentShader.replace(
        '#include <color_fragment>', `#include <color_fragment>
        float tick = 24.0 * trafficTime;
        float load = sin(tick * (.173 + .037 * busChannel) + 13.0 * busChannel)
                   + .52 * sin(tick * (.671 + .029 * busChannel) + busChannel);
        diffuseColor.rgb *= mix(.038, 1., smoothstep(.04, .30, load));`);
    };
  }
  if (key === 'lcd.9') {
    // The wall display and the smaller, cropped footboard repeater share
    // one clock and texture space. Sweep only the three trace windows.
    const prepare = material.onBeforeCompile;
    material.onBeforeCompile = shader => {
      prepare(shader);
      shader.uniforms.monitorTime = time;
      shader.fragmentShader = 'uniform float monitorTime;\n' + shader.fragmentShader.replace(
        '#include <map_fragment>', `#include <map_fragment>
        vec2 panel = vMapUv * vec2(1024., 576.);
        float row = round((panel.y - 155.) / 139.);
        if (row >= 0. && row <= 2. && abs(panel.y - (155. + row * 139.)) < 43.
            && panel.x >= 36. && panel.x <= 684.) {
          float age = fract(monitorTime / 7.5 + .37 - (panel.x - 36.) / 648.);
          float glow = .86 + 1.5 * exp(-31. * age);
          diffuseColor.rgb *= glow * (1. - .85 * smoothstep(.964, .993, age));
        }`);
    };
  }
  material.customProgramCacheKey = () => key === 'lcd.9' ? 'intrepid-vitals' :
    bus < 0 ? 'intrepid-emitters' : 'intrepid-traffic';
}

function finish(source, grain, lamps, time, anisotropy, screens, wearTile, captureTime) {
  const name = source.name.replace(/\.\d{3}$/, '');
  const hull = name.startsWith('hull.');
  const outside = name.match(/^(bot|truck)\.(.+)$/);
  const key = hull ? name.slice(5) : outside ? outside[2] : name;
  const emitter = source.emissive && source.emissiveIntensity > 0 && source.emissive.getHex() !== 0;
  const display = key.startsWith('lcd.') && (source.emissiveMap || source.map);
  let material;
  // Bypass incident light on the actual emitting surfaces. Keep embedded
  // maps and their glTF UV transforms, including the quantization scale.
  if (emitter || display || key === 'arc') {
    material = new MeshBasicMaterial({ side: DoubleSide });
    if (display) {
      material.map = display;
      const bridge = /^lcd\.(console\d+|overhead|limits|trim)$/.test(key);
      if (bridge) material.defines = { ...material.defines, BONDED_LCD: 1 };
      material.color.setScalar(key === 'lcd.track' ? 1.4 : bridge ? 1.54 : 2.05);
      if (display.anisotropy < anisotropy) {
        screens.set(display, display.anisotropy);
        display.anisotropy = anisotropy;
        display.needsUpdate = true;
      }
    } else if (key !== 'arc') {
      material.color.copy(source.emissive).multiplyScalar(Math.min(52, source.emissiveIntensity));
    } else {
      material.onBeforeCompile = shader => {
        projectPoint(shader);
        shader.uniforms.surfaceTile = { value: grain };
        shader.uniforms.thrust = time;
        shader.fragmentShader = 'uniform float thrust;\n' + shader.fragmentShader.replace(
          '#include <color_fragment>', '#include <color_fragment>\n' + discharge);
      };
      material.customProgramCacheKey = () => 'intrepid-throat';
    }
    if (key !== 'arc') emitterFinish(material, key, grain, lamps.uniforms.cabinLight, time);
  } else {
    material = source.clone();
    if (material.isMeshStandardMaterial) {
      // The hull's markings are painted geometry. Weather only the exported
      // paint, leaving the underlying gunmetal plates free of extra stripes.
      const flags = hull ?
        new Vector3(0, +painted.has(key), +(key === 'patinated')) :
        new Vector3(+textile.has(key), smooth.has(key) ? 0 : 1,
          tread.has(key) ? 1 : floorPaint.has(key) ? 2 : key === 'wood' ? 3 : 0);
      // Glass and rubber collect dirt without losing any paint. Match finish.py.
      const chips = +!/^(visor|panelglass|sensor|rubber|grip|strap)$/.test(key);
      const service = outside?.[1] === 'truck' ? new Vector4(chips, 0.35, chips || key === 'rubber' ? 1 : 0.45, -2.466) :
        outside ? new Vector4(chips, 1, 0, 0) : new Vector4();
      if (hull) material.defines.AIRFRAME = 1;
      material.onBeforeCompile = shader => {
        projectPoint(shader);
        Object.assign(shader.uniforms, lamps.uniforms, {
          surfaceTile: { value: grain }, finishFlags: { value: flags }, service: { value: service }, handlingMarks: { value: wearTile }, captureTime,
        });
        workLights(shader);
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\n' + coatingPars + lampPars + capturePars)
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + coating)
          .replace('#include <lights_fragment_end>', lampLighting + '\n#include <lights_fragment_end>\n' + highlightShoulder + captureLight);
      };
      material.customProgramCacheKey = () => 'intrepid-finish';
    }
    if (hull && ['stencil', 'mustard', 'flake'].includes(key)) {
      // Coplanar registry strokes are separated by millimetres in the model.
      material.polygonOffset = true;
      material.polygonOffsetUnits = -1;
    }
    if (key === 'glass' || key === 'canopy') {
      material.transparent = true;
      material.depthWrite = false;
      material.opacity = key === 'glass' ? 0.165 : 0.36;
      material.forceSinglePass = true;
    }
  }
  material.name = source.name;
  return material;
}

export function finishShip(ship, grain, lamps, anisotropy, planes, articulated) {
  const time = { value: 0 }, captureTime = { value: -1 };
  const wearTile = makeWear();
  const finishes = new Map(), moving = new Map(), joined = new Map(), screens = new Map();
  const meshes = [];
  const receivers = [];
  function prepare(source, mobile) {
    const cache = mobile ? moving : finishes;
    if (!cache.has(source)) {
      const material = finish(source, grain, lamps, time, anisotropy, screens, wearTile, captureTime);
      if (mobile && material.isMeshStandardMaterial) material.defines.ARTICULATED = 1;
      material.clippingPlanes = planes;
      cache.set(source, material);
    }
    return cache.get(source);
  }
  ship.traverse(mesh => {
    if (!mesh.isMesh) return;
    const { material, castShadow, receiveShadow } = mesh;
    meshes.push({ mesh, material, castShadow, receiveShadow });
    let node = mesh;
    while (node && !articulated?.has(node.name)) node = node.parent;
    mesh.material = Array.isArray(material) ? material.map(m => prepare(m, node)) : prepare(material, node);
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    // The pressure shell already occludes all crew-deck geometry in flight.
    mesh.castShadow = materials.some(m => m.name.startsWith('hull.') && !m.transparent);
    mesh.receiveShadow = materials.some(m => m.isMeshStandardMaterial);
    if (mesh.receiveShadow) receivers.push(mesh);
  });
  return {
    time, captureTime,
    hasThroats: Array.from(finishes.values()).some(m => m.name === 'arc'),
    // The same finish for several moving parts in one mesh (see join.js).
    joined(material) {
      if (!material.defines?.ARTICULATED) return material;
      if (!joined.has(material)) {
        const [source] = [...moving].find(([, m]) => m === material);
        const copy = finish(source, grain, lamps, time, anisotropy, screens, wearTile, captureTime);
        Object.assign(copy.defines, { ARTICULATED: 1, JOINED: 1 });
        copy.clippingPlanes = planes;
        joined.set(material, copy);
      }
      return joined.get(material);
    },
    receiveSun(enabled) {
      for (const mesh of receivers) mesh.receiveShadow = enabled;
    },
    dispose() {
      for (const { mesh, material, castShadow, receiveShadow } of meshes) {
        mesh.material = material;
        mesh.castShadow = castShadow;
        mesh.receiveShadow = receiveShadow;
      }
      for (const [texture, original] of screens) {
        texture.anisotropy = original;
        texture.needsUpdate = true;
      }
      wearTile.dispose();
      for (const material of finishes.values()) material.dispose();
      for (const material of moving.values()) material.dispose();
      for (const material of joined.values()) material.dispose();
    },
  };
}
