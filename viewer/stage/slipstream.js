import {
  BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, ShaderMaterial, Sphere, Vector3,
} from 'three';
import { randomSequence } from './textures.js';
import { design, hullCentre, metres } from './stations.js';
import { exteriorLayer } from './worlds.js';

const { scoopStart: start, scoopEnd: end } = design.fuel;
const contour = design.hullHalfWidths;
const i = contour.findIndex(([station]) => station >= end);
const [a, half] = contour[i - 1], [b, outboard] = contour[i];
const sweep = (outboard - half) / (b - a);
const edge = z => half + (z - a) * sweep;

// The throat sits inside the leading-edge skin. Ingest the gas behind
// its rim and keep the converging streams inside the open shutter height.
const opening = /* glsl */ `
  vec2 mouth(float station) {
    return vec2(${metres(edge(start))} + (station - ${metres(start)}) * ${metres(sweep)}, 1.25);
  }
`;

export const capturePars = /* glsl */ `
  #ifdef AIRFRAME
    uniform float captureTime;
    ${opening}
  #endif
`;
export const captureLight = /* glsl */ `
  #ifdef AIRFRAME
    if (captureTime >= .0) {
      float station = vShipPoint.z;
      vec2 d = vec2(abs(vShipPoint.x), vShipPoint.y) - mouth(station) - vec2(.18, .0);
      float edge = min(station - ${metres(start)}, ${metres(end)} - station);
      float zone = smoothstep(.22, .61, edge) * (1.0 - smoothstep(.35, .56, abs(d.y)))
        * (1.0 - smoothstep(.18, .86, abs(d.x)));
      float flux = texture2D(surfaceTile, vec2(station * .228, .13 * d.y - captureTime * .56)).g;
      totalEmissiveRadiance += zone * (.108 + .425 * flux) * vec3(.79, .337, .094);
    }
  #endif
`;

const flowVertex = /* glsl */ `
  uniform float seconds;
  attribute vec4 plume;
  varying vec4 stream;
  varying vec2 grainUV;
  ${opening}
  void main() {
    float side = position.z;
    float station = plume.x, altitude = plume.y, seed = plume.z;
    float t = position.x;
    float distanceM = t * plume.w;
    // This phase moves towards t = 0. More of the gas is captured near the
    // inner end of each swept lip. The incoming fan narrows in all three axes.
    float travel = distanceM + seconds * (16.7 + 8.2 * seed);
    float wave = .37 * travel + seed * 37.0;
    vec2 intake = mouth(station);
    float width = .31 + .72 * seed;
    float curl = sin(wave * .47 + side) + .33 * sin(wave * 1.48);
    float lift = cos(wave * .69) + .46 * cos(wave * 1.713);
    float spread = 1.0 - exp(-distanceM * .36);
    vec3 p = vec3(
      side * (intake.x - .12 + spread * 1.17 + distanceM * (.088 + .227 * seed) + .71 * t * curl),
      intake.y + altitude * (.411 + distanceM * .143) + .98 * t * lift,
      station - distanceM);
    vec3 along = vec3(side * (.226 + .31 * (1.0 - spread)), .134 * altitude, -1.0);
    vec3 normal = normalize(cross(along, cameraPosition - p) + vec3(.0001));
    p += normal * position.y * width * (.324 + 2.39 * t);
    grainUV = vec2(.041 * travel + seed * 5.4, .251 * position.y + seed + .051 * curl);
    stream = vec4(t, position.y, seed, distanceM);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;
const flowFragment = /* glsl */ `
  uniform sampler2D grain;
  varying vec4 stream;
  varying vec2 grainUV;
  void main() {
    vec2 mist = texture2D(grain, grainUV).rg;
    float detail = texture2D(grain, grainUV * vec2(1.89, 3.84) + .22 * mist).g;
    float curling = stream.y + .71 * (mist.g - .5);
    float strands = exp(-6.31 * curling * curling) * smoothstep(.334, .756, mist.r * .74 + detail * .43);
    // MSAA can sample a thin, edge-on ribbon at a pixel centre outside
    // its triangle. An extrapolated negative distance would turn decay
    // into unbounded gain and corrupt the HDR glow even at zero opacity.
    float halo = exp(-.84 * max(0.0, stream.w));
    float taper = (1.0 - smoothstep(.34, 1.0, stream.x)) * (1.0 - smoothstep(.48, 1.0, abs(stream.y)));
    float alpha = taper * (.348 * strands + .064 * mist.r + .112 * halo) * (.51 + .49 * smoothstep(.0, .74, stream.w));
    vec3 light = mix(vec3(.918, .503, .189), vec3(1.62, 1.315, .778), mist.g);
    light += vec3(.95, .487, .123) * (halo + .45 * strands);
    gl_FragColor = vec4(light, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function intakes(uniforms) {
  const random = randomSequence(0x4798c);
  const pos = [], plume = [], indices = [];
  // Ribbons follow curved paths in world space. Depth tests against the
  // actual hull, edges and vanes hide the far flow where it enters the ship.
  for (const side of [-1, 1]) {
    for (let j = 0; j < 24; ++j) {
      const z = start + .17 + (end - start - .34) * (j + random()) / 24;
      const y = 2 * random() - 1, seed = random(), length = 13.7 + random() * 22.8;
      for (let k = 0; k <= 36; ++k) {
        const base = pos.length / 3;
        pos.push(k / 36, -1, side, k / 36, 1, side);
        for (let v = 0; v < 2; ++v) plume.push(z, y, seed, length);
        if (k) indices.push(base - 2, base - 1, base, base - 1, base + 1, base);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geometry.setAttribute('plume', new Float32BufferAttribute(plume, 4));
  geometry.setIndex(indices);
  geometry.boundingSphere = new Sphere(new Vector3(0, 1.25, 31), 43);
  const material = new ShaderMaterial({
    name: 'Intake mist', uniforms, transparent: true, depthWrite: false, side: DoubleSide,
    vertexShader: flowVertex, fragmentShader: flowFragment,
  });
  material.forceSinglePass = true;
  return new Mesh(geometry, material);
}

// Low optical depth wisps cross in front of the hull as well as behind it.
// A broad distribution of distances produces rapid lateral parallax in a bank.
const mistVertex = /* glsl */ `
  uniform float seconds;
  uniform bool giantWeather;
  attribute vec4 drift;
  varying vec2 corner;
  varying vec2 grainUV;
  varying float opacity;
  void main() {
    float seed = drift.w;
    float travel = seconds * (giantWeather ? 112.0 : 76.0) * (.84 + .32 * seed);
    float z = mod(drift.z + travel + 228.0, 456.0) - 228.0;
    vec3 centre = vec3(drift.xy, z + ${metres(hullCentre)});
    vec3 view = normalize(cameraPosition - centre);
    vec3 axis = normalize(vec3(-view.y, view.x, .0001));
    vec3 along = cross(axis, view);
    vec3 point = centre + position.x * axis * (2.3 + 8.8 * seed)
      + position.y * along * (5.0 + 26.1 * seed) * (.41 + .69 * length(view.xy));
    corner = position.xy;
    grainUV = vec2(.639, .39) * corner + vec2(seed * 4.18, .033 * seconds);
    opacity = (1.0 - smoothstep(179.0, 227.0, abs(z))) * smoothstep(3.1, 34.0, distance(cameraPosition, centre));
    gl_Position = projectionMatrix * viewMatrix * vec4(point, 1.0);
  }
`;

const mistFragment = /* glsl */ `
  uniform sampler2D grain;
  uniform bool giantWeather;
  varying vec2 corner;
  varying vec2 grainUV;
  varying float opacity;
  void main() {
    vec2 swirl = texture2D(grain, grainUV).gr;
    float strands = texture2D(grain, vec2(1.65, .57) * grainUV + .24 * swirl).r;
    float density = smoothstep(.39, .819, .54 * swirl.g + .27 * strands + .25 * swirl.r);
    density *= opacity * (1.0 - smoothstep(.021, 1.0, dot(corner, corner)));
    vec3 sun = giantWeather ? vec3(1.154, .721, .321) : vec3(.891, .956, 1.023);
    gl_FragColor = vec4(sun, density * (giantWeather ? .285 : .211));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function wisps(uniforms) {
  const random = randomSequence(0x9fb12a);
  const pos = [], drift = [], indices = [];
  for (let j = 0; j < 214; ++j) {
    const x = (random() - .5) * 284, y = (random() - .5) * 139, z = (random() - .5) * 456;
    const base = pos.length / 3, scale = random();
    pos.push(-1, -1, 0, -1, 1, 0, 1, -1, 0, 1, 1, 0);
    for (let k = 0; k < 4; ++k) drift.push(x, y, z, scale);
    indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geometry.setAttribute('drift', new Float32BufferAttribute(drift, 4));
  geometry.setIndex(indices);
  geometry.boundingSphere = new Sphere(new Vector3(0, 0, hullCentre), 326);
  const material = new ShaderMaterial({
    name: 'Passing vapour', uniforms, transparent: true, depthWrite: false,
    vertexShader: mistVertex, fragmentShader: mistFragment,
  });
  return new Mesh(geometry, material);
}

export function makeSlipstream(scene, grain) {
  const uniforms = { grain: { value: grain }, seconds: { value: 0 }, giantWeather: { value: false } };
  const mist = wisps(uniforms), intake = intakes(uniforms);
  mist.name = 'Cloud wisps';
  intake.name = 'Port and starboard collection';
  mist.layers.enable(exteriorLayer);
  mist.raycast = intake.raycast = () => {};
  scene.add(mist, intake);
  return {
    update(place, seconds, collecting) {
      uniforms.seconds.value = seconds;
      uniforms.giantWeather.value = place === 'jovian';
      intake.visible = place === 'jovian' && collecting;
      mist.visible = place === 'jovian' || place === 'atmosphere';
    },
    dispose() {
      for (const object of [mist, intake]) {
        scene.remove(object);
        object.material.dispose();
        object.geometry.dispose();
      }
    },
  };
}
