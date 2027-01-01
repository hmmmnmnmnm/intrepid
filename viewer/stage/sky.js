import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Float32BufferAttribute,
  HalfFloatType, Matrix3, Mesh, Points, ShaderMaterial, UnsignedByteType, Vector3, Vector4, WebGLRenderTarget,
} from 'three';
import { randomSequence } from './textures.js';
import { hullCentre, metres } from './stations.js';
import { dustPole, earth, earthrise, exteriorLayer, giant as defaultGiant, moon, ringPole as defaultPole } from './worlds.js';
import { makeRegolith, lunar } from './lunar.js';
import { makeRings, ringPlane, rings } from './rings.js';
import { makeVapour, galactic } from './vapour.js';
import { weatherSky } from './weather.js';
import { warp } from './warp.js';
import { rocky, makeBadlands } from './rocky.js';

const farVertex = /* glsl */ `
  vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * (position * bodyToWorld), 1.0);
  #ifdef USE_REVERSED_DEPTH_BUFFER
    clip.z = 0.0;
  #else
    clip.z = clip.w;
  #endif
  gl_Position = clip;
`;

const backdrop = /* glsl */ `
  varying vec3 vDirection;
  uniform sampler2D grain;
  uniform sampler2D terrain;
  uniform sampler2D weather;
  uniform bool hasMaps;
  uniform vec3 sunAxis;
  uniform vec3 planetAxis;
  uniform float planetRadius;
  uniform float flight, seconds;

  vec3 night(vec3 ray) {
    // Project continuous directions, avoiding the discontinuity at longitude ±π.
    vec2 uv = vec2(ray.x + 0.44 * ray.z, ray.y + 0.24 * ray.x + 0.67 * ray.z);
    vec2 flow = texture2D(grain, uv * 0.61 + ray.yz * 0.28).rg - 0.5;
    vec2 lane = uv * vec2(0.49, 1.47) + 0.14 * flow;
    vec3 dust = texture2D(grain, lane + 0.21 * ray.zx).rgb;
    float veil = texture2D(grain, lane * 3.8 - ray.xz).g;
    float belt = 1.0 - smoothstep(0.08, 0.61, abs(uv.y - 0.13 + 0.16 * flow.x));
    float body = max(0.0, dust.r * 0.54 + dust.g * 0.28 + veil * 0.18 - 0.39);
    float wisp = body * body * (0.25 + 0.75 * belt);
    vec3 tint = mix(vec3(0.019, 0.041, 0.091), vec3(0.063, 0.063, 0.091), dust.b * veil);
    vec3 sky = vec3(0.0027, 0.0039, 0.0068) + tint * wisp * 2.04;
    float sun = length(ray - sunAxis);
    sky += vec3(1.0, 0.90, 0.78) * (0.043 * exp(-sun * 12.0) +
      0.32 * exp(-sun * 75.0) + 6.0 * (1.0 - smoothstep(0.004, 0.0058, sun)));
    return sky;
  }

`;

const bluePlanet = /* glsl */ `
  vec3 orbit(vec3 sky, vec3 ray) {
    float along = dot(ray, planetAxis);
    vec3 normal = ray * along - planetAxis;
    float d = length(normal) / planetRadius;
    float border = max(fwidth(d), 0.0001);
    if (along <= 0.0 || d > 1.14) return sky;
    float sunset = smoothstep(-0.17, 0.39, dot(normalize(normal + 1e-6), sunAxis));
    vec3 air = mix(vec3(0.005, 0.021, 0.064), vec3(0.12, 0.47, 1.02), sunset);
    sky += air * (0.53 * exp(-116.0 * abs(d - 1.0)) + 0.057 * exp(-24.0 * abs(d - 1.0)));
    if (d > 1.0 + border) return sky;

    float cosine = sqrt(max(0.0, 1.0 - d * d));
    vec3 n = normalize(normal / planetRadius - ray * cosine);
    float sun = dot(n, sunAxis);
    vec2 q = n.xz + vec2(0.18, -0.40) * n.y;
    vec2 drift = texture2D(grain, q * 1.7).rg - 0.5;
    vec2 ice = texture2D(grain, q * 4.6 + drift * 0.23).rg;
    vec2 ridge = texture2D(grain, 20.0 * q - 0.46 * drift).rg;
    float ocean = smoothstep(0.42, 0.51, ice.r * 0.68 - drift.x * 0.34 + ridge.y * 0.32);
    float cloud = smoothstep(0.46, 0.72, 0.63 * ice.y + 0.37 * ridge.x + 0.19 * drift.y);
    vec3 land = mix(vec3(0.09,0.119,0.127), vec3(0.005,0.033,0.069), ocean);
    vec3 surface = mix(land, vec3(0.37, 0.45, 0.52), cloud * (0.6 + ridge.y * 0.4));
    if (hasMaps) {
      // The cartographic pole is tilted relative to the orbital plane.
      vec3 pole = normalize(vec3(-0.325, 0.555, 0.766));
      vec3 zero = normalize(cross(pole, vec3(1.0, 0.0, 0.0)));
      vec3 meridian = cross(pole, zero);
      vec2 uv = vec2(0.487 + atan(dot(n,meridian), dot(n,zero)) * 0.15915494,
                     0.5 - asin(clamp(dot(n,pole), -1.0, 1.0)) * 0.31830989);
      // Wrap the longitude derivative at the meridian, preserving mip levels.
      vec2 dx = dFdx(uv), dy = dFdy(uv);
      dx.x -= floor(dx.x + 0.5);
      dy.x -= floor(dy.x + 0.5);
      vec3 soil = textureGrad(terrain, uv, dx * .64, dy * .64).rgb;
      float density = textureGrad(weather, uv + vec2(0.047,0.0), dx, dy).r;
      float haze = smoothstep(0.01,0.82,density + .35*(ridge.y-.5));
      vec3 ground = mix(soil, vec3(dot(soil,vec3(.24,.66,.10))),.38) * vec3(0.84,0.91,1.0) + vec3(0.006,0.029,0.047);
      ground *= 0.62 + 0.82 * ridge.x;
      surface = mix(ground, vec3(0.584,0.658,0.706), haze);
    }
    surface *= max(0.0, sun) * 1.04;
    surface += vec3(0.0008, 0.0019, 0.0042);
    surface += vec3(0.083,0.211,0.447) * smoothstep(-0.15, 0.5, sun) * pow(1.0 - cosine, 2.3);
    surface += air * (0.77 * exp(-11.0 * cosine) + 0.056 * exp(-3.8 * cosine));
    return mix(surface, sky, smoothstep(1.0 - border, 1.0 + border, d));
  }

`;

const localSky = /* glsl */ `
  void main() {
    vec3 ray = normalize(vDirection);
    vec3 sky = night(ray);
    vec3 chart = mix(vec3(0.0037, 0.0068, 0.0112), sky, 0.16);
    if (flight < -0.5) {
      float sunHalo=pow(max(0.0,dot(ray,normalize(vec3(-.81,.131,.416)))),14.0);
      vec3 glow=vec3(.567,.183,.065)*sunHalo;
      vec3 haze=mix(vec3(.064,.085,.166)+glow,vec3(.0048,.012,.044),smoothstep(-.028,.37,ray.y));
      float vapour=texture2D(grain,ray.xz/(max(.033,ray.y+.09))*.045).g;
      haze *= .51+.783*vapour;
      float ridge=texture2D(grain,ray.xz*.377).r*.106+texture2D(grain,ray.xz*.12).r*.114;
      haze=mix(vec3(.014,.024,.062)*(.44+.6*vapour)+.028*glow,haze,smoothstep(ridge-.062,ridge-.058,ray.y));
      gl_FragColor=vec4(haze+sky*.75,1.);
    } else gl_FragColor = vec4(mix(chart, orbit(sky, ray), flight), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const earthCount = 24000, fieldCount = 26800, iceCount = 1240, armCount = 19000;
function starGeometry() {
  const random = randomSequence(0x71da71);
  const count = fieldCount + iceCount + armCount;
  const positions = new Float32Array(count * 3);
  const stars = new Float32Array(count * 3);
  const dir = new Vector3();
  const east = new Vector3(1, 0, 0).cross(dustPole).normalize();
  const north = new Vector3().crossVectors(dustPole, east);
  const limb = Math.sqrt(1 - earth.radius * earth.radius);
  for (let i = 0; i < count;) {
    const y = 2 * random() - 1, r = Math.sqrt(1 - y * y);
    const theta = random() * Math.PI * 2;
    const arm = i >= fieldCount + iceCount;
    if (i >= fieldCount && !arm) {
      // Nearby motes are in metres, the stellar catalogue is directional.
      // Reuse the point pass for parallax without moving the distant stars.
      const radial = 42 + random() * 415;
      dir.set(radial * Math.cos(theta), radial * Math.sin(theta), 432 * y);
      dir.toArray(positions, i * 3);
      stars.set([random() ** 2, random(), 2], i * 3);
      ++i;
      continue;
    }
    if (arm) {
      dir.copy(east).multiplyScalar(Math.cos(theta)).addScaledVector(north, Math.sin(theta));
      dir.addScaledVector(dustPole, y * random() * .42).normalize();
    } else {
      dir.set(r * Math.cos(theta), y, r * Math.sin(theta));
      // Preserve Earth's original seeded field exactly. Append only the
      // stars formerly hidden by its disc for the other sky directions.
      if ((dir.dot(earth.axis) > limb) === (i < earthCount)) continue;
    }
    dir.multiplyScalar(32).toArray(positions, i * 3);
    stars[3 * i] = random() ** 5;
    stars[3 * i + 1] = random() ** 3;
    stars[3 * i + 2] = arm ? 1 : 0;
    ++i;
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(positions, 3));
  geo.setAttribute('star', new BufferAttribute(stars, 3));
  return geo;
}

const starVertex = /* glsl */ `
  ${ringPlane}
  attribute vec3 star;
  uniform mat3 bodyToWorld;
  uniform float scale;
  uniform float luminosity, seconds;
  uniform vec4 primaryMask, secondaryMask;
  uniform bool ringsOn;
  varying vec3 vLight;
  void main() {
    if (star.z > 1.5) {
      vec3 dust = position;
      float track = mod(dust.z + 432.0 + seconds * (23.7 + 8.5 * star.y), 864.0) - 432.0;
      dust.z = track;
      dust = dust * bodyToWorld;
      dust.z += ${metres(hullCentre)};
      float depth = distance(cameraPosition, dust);
      float fade = smoothstep(12.0, 54.0, depth) * (1.0 - smoothstep(369.0, 432.0, abs(track)));
      vLight = vec3(.82, .88, 1.0) * fade * (.038 + .293 * star.x);
      gl_PointSize = scale * clamp(2.16 + (272.0 + 311.0 * star.x) / max(1.0, depth), 2.1, 8.8);
      gl_Position = projectionMatrix * viewMatrix * vec4(dust, 1.0);
      return;
    }
    ${farVertex}
    vec3 ray = normalize(position);
    float transmission = 1.0;
    if (dot(primaryMask.xyz, ray) > primaryMask.w || dot(secondaryMask.xyz, ray) > secondaryMask.w)
      transmission = .0;
    if (ringsOn) {
      float t = ringDistance(ray);
      if (t > 0.0) transmission *= 1.0 - textureLod(divisions, ringUV((ray*t - giantAxis) / giantRadius), .0).a;
    }
    float power = star.x;
    vec3 hue = mix(vec3(0.56, 0.78, 1.0), vec3(1.0, 0.81, 0.62), star.y);
    vLight = hue * (0.047 + 0.43 * power + 0.61 * pow(power, 8.0)) * transmission * luminosity;
    vLight *= 1.0 - .56 * star.z;
    gl_PointSize = scale * (4.3 + 3.5 * power - 1.1 * star.z);
  }
`;

const views = {
  atmosphere: [weatherSky, 'cloudscape(ray)'],
  moon: [bluePlanet + lunar, 'lunarOrbit(ray)'],
  rings: [rings, 'ringSystem(ray)'],
  deep: [galactic, 'nebula(ray)'],
  belt: ['', 'night(ray)'],
  warp: [warp, 'warpTransit(ray)'],
  rocky: [rocky, 'rockyWorld(ray)'],
};

const skyVertex = /* glsl */ `
  uniform mat3 bodyToWorld;
  varying vec3 vDirection;
  varying vec2 sensorUV;
  void main() {
    sensorUV = position.xy * .5 + .5;
    vec2 lens = vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
    vec2 sensor = position.xy + projectionMatrix[2].xy;
    vDirection = bodyToWorld * (vec3(sensor / lens, -1.0) * mat3(viewMatrix));
    #ifdef USE_REVERSED_DEPTH_BUFFER
      gl_Position = vec4(position.xy, 0.0, 1.0);
    #else
      gl_Position = vec4(position.xy, 1.0, 1.0);
    #endif
  }
`;

function skyProgram(name, uniforms, view = views[name]) {
  return new ShaderMaterial({
    name: 'Sky / ' + name,
    depthWrite: false, uniforms,
    vertexShader: skyVertex,
    fragmentShader: backdrop + (view ? view[0] + /* glsl */ `
      void main() {
        vec3 ray = normalize(vDirection);
        gl_FragColor = vec4(${view[1]}, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    ` : bluePlanet + localSky),
  });
}

function mask(vector, body) {
  if (!body) vector.set(0, 0, 0, 1);
  else vector.set(body.axis.x, body.axis.y, body.axis.z, Math.sqrt(1 - body.radius ** 2));
}

export function makeSky(scene, grain, sunAxis, bodyToWorld = new Matrix3(), profiles = {}) {
  // The sky, the ring shadow and the star mask share the same ephemeris.
  const { giant = defaultGiant, ringPole = defaultPole } = profiles.rings ?? {};
  const uniforms = {
    bodyToWorld: { value: bodyToWorld },
    grain: { value: grain }, terrain: { value: grain }, weather: { value: grain }, hasMaps: { value: false },
    planetAxis: { value: earth.axis }, planetRadius: { value: earth.radius }, sunAxis: { value: sunAxis },
    moonAxis: { value: moon.axis }, moonRadius: { value: moon.radius }, regolith: { value: null },
    giantAxis: { value: giant.axis }, giantRadius: { value: giant.radius }, ringPole: { value: ringPole },
    divisions: { value: null }, ringsOn: { value: false }, dustPole: { value: dustPole },
    primaryMask: { value: new Vector4() }, secondaryMask: { value: new Vector4() },
    flight: { value: 1 }, scale: { value: 1 }, luminosity: { value: 1 }, seconds: { value: 0 },
    badlands: { value: null }, vapour: { value: null }, giantWeather: { value: false }, fine: { value: false },
  };
  const original = skyProgram('earth', uniforms);
  const programs = new Map([['earth', original]]);
  if (!profiles.berth) programs.set('berth', original);
  // A single far-plane triangle keeps gradients continuous, including at
  // the silhouette of a planet or a cloud bank crossing the camera frustum.
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const sky = new Mesh(geometry, original);
  sky.name = 'Orbital sky';
  sky.renderOrder = 1000; // fill only pixels left uncovered by opaque geometry
  const stars = new Points(starGeometry(), new ShaderMaterial({
    name: 'Starlight', uniforms,
    transparent: true, blending: AdditiveBlending, depthWrite: false,
    vertexShader: starVertex,
    fragmentShader: /* glsl */ `
      varying vec3 vLight;
      void main() {
        vec2 xy = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(xy, xy);
        gl_FragColor = vec4(vLight * (exp(-17.0 * r2) + 0.022 * exp(-5.0 * r2)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }));
  stars.name = 'Fixed stars';
  stars.renderOrder = -1000;
  sky.raycast = stars.raycast = () => {};
  sky.layers.enable(exteriorLayer);
  stars.layers.enable(exteriorLayer);
  scene.add(sky, stars);
  let disposed = false, pixelScale = 1, clouds, resolve;
  // A metre-scale wisp is drawn separately at native resolution. Cap the
  // more expensive kilometre-scale volume on high-DPI panels. Never allocate
  // this pass for a wall feed or a normal-sized single-pass view.
  function prepareWeather(renderer, camera, size, high, hdr) {
    const budget = high ? 1_880_000 : 846_000;
    const ratio = Math.sqrt(budget / (size.x * size.y));
    if ((sky.material !== programs.get('atmosphere') && sky.material !== programs.get('rocky')) || ratio >= .96) {
      if (clouds && clouds.width > 1) clouds.setSize(1, 1);
      return;
    }
    if (!clouds) {
      clouds = new WebGLRenderTarget(1, 1, { type: hdr ? HalfFloatType : UnsignedByteType, depthBuffer: false });
      clouds.texture.name = 'Intrepid / distant weather';
      resolve = new ShaderMaterial({
        name: 'Cloud layer', depthWrite: false, vertexShader: skyVertex,
        uniforms: { cloudLayer: { value: clouds.texture } },
        fragmentShader: /* glsl */ `
          uniform sampler2D cloudLayer;
          varying vec2 sensorUV;
          void main() {
            gl_FragColor = texture2D(cloudLayer, sensorUV);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
      });
    }
    clouds.setSize(Math.ceil(size.x * ratio), Math.ceil(size.y * ratio));
    const destination = renderer.getRenderTarget();
    const shadow = renderer.shadowMap.needsUpdate;
    try {
      renderer.shadowMap.needsUpdate = false;
      renderer.setRenderTarget(clouds);
      renderer.render(sky, camera);
      sky.material = resolve;
    } finally {
      renderer.setRenderTarget(destination);
      renderer.shadowMap.needsUpdate = shadow;
    }
  }
  function releaseMaps() {
    if (!uniforms.hasMaps.value) return;
    uniforms.terrain.value.dispose();
    uniforms.weather.value.dispose();
    uniforms.hasMaps.value = false;
  }
  return {
    prepareWeather,
    setPlanet(terrain, weather) {
      if (disposed) {
        terrain.dispose();
        weather.dispose();
        return;
      }
      releaseMaps();
      uniforms.terrain.value = terrain;
      uniforms.weather.value = weather;
      uniforms.hasMaps.value = true;
    },
    update(eye, section, landed = false, place = 'earth', seconds = 0, high = false, display = false, bridge = false) {
      // Only the selected shader and its textures are prepared. An interior
      // camera can see another part of the same sky without duplicating it.
      const name = landed ? 'berth' : section ? 'earth' : place;
      const weather = name === 'atmosphere' || name === 'jovian';
      if (name === 'rocky') uniforms.badlands.value ??= makeBadlands(grain);
      if (name === 'moon') uniforms.regolith.value ??= makeRegolith(grain);
      if (name === 'rings') uniforms.divisions.value ??= makeRings();
      if (weather || name === 'deep') uniforms.vapour.value ??= makeVapour();
      const program = weather ? 'atmosphere' : name;
      if (!programs.has(program)) programs.set(program, skyProgram(program, uniforms, profiles[program]?.view));
      sky.material = programs.get(program);
      sky.position.copy(eye);
      stars.position.copy(eye);
      const planet = name === 'moon' ? earthrise : earth;
      uniforms.planetAxis.value = planet.axis;
      uniforms.planetRadius.value = planet.radius;
      uniforms.seconds.value = seconds;
      uniforms.flight.value = landed ? -1 : section ? 0 : 1;
      uniforms.fine.value = high && !display;
      uniforms.giantWeather.value = name === 'jovian';
      uniforms.ringsOn.value = name === 'rings';
      uniforms.luminosity.value = name === 'deep' ? 1.62 : name === 'moon' ? .56 : profiles[name]?.starlight ?? 1;
      // The panoramic wall magnifies a texel several times from the two
      // forward chairs. Keep stars pin-sized without changing the orbit view.
      uniforms.scale.value = bridge ? (high ? .61 : .49) : display ? .781 : pixelScale;
      mask(uniforms.primaryMask.value, name === 'moon' ? moon : name === 'rings' ? giant : name === 'earth' ? earth : null);
      mask(uniforms.secondaryMask.value, name === 'moon' ? earthrise : null);
      stars.visible = !section && !landed && !weather && name !== 'warp' && name !== 'rocky';
      const drifting = name === 'deep' || name === 'rings';
      const catalog = name === 'earth' ? earthCount : fieldCount;
      stars.geometry.setDrawRange(0, catalog + (drifting ? iceCount : 0) + (name === 'deep' ? armCount : 0));
    },
    resize(pixelHeight) {
      pixelScale = Math.min(2.25, Math.max(0.92, pixelHeight / 980));
    },
    dispose() {
      disposed = true;
      scene.remove(sky, stars);
      releaseMaps();
      clouds?.dispose();
      resolve?.dispose();
      uniforms.badlands.value?.dispose();
      uniforms.regolith.value?.dispose();
      uniforms.divisions.value?.dispose();
      uniforms.vapour.value?.dispose();
      for (const material of new Set(programs.values())) material.dispose();
      sky.geometry.dispose();
      stars.geometry.dispose();
      stars.material.dispose();
    },
  };
}
