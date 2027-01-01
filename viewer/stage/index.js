import {
  AgXToneMapping, Box3, Color, DirectionalLight, HemisphereLight, MathUtils, Matrix3, Matrix4, PCFShadowMap, Quaternion,
  Plane, Scene, SRGBColorSpace, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { cellAt, inCell, sectionBit } from './sight.js';
import { makeEnvironment, makeGrain } from './textures.js';
import { makeBerth } from './berth.js';
import { makeSky } from './sky.js';
import { makeChase } from './chase.js';
import { environmentFor, exteriorLayer, lighting as defaultLights, sunlight } from './worlds.js';
import { makeLamps } from './lamps.js';
import { makeDepthPass } from './depth.js';
import { makeWalkView } from './walk.js';
import { makeJoins } from './join.js';
import { finishShip } from './materials.js';
import { makeOptics } from './optics.js';
import { makeExhaust } from './exhaust.js';
import { course, makeDisplays } from './displays.js';
import { makeBelt } from './belt.js';
import { makeSlipstream } from './slipstream.js';
import { tankInspection } from '../tanks.js';
import { makeTankCut } from './tanks.js';
import { hullCentre, rampStation, rampToe, design } from './stations.js';

function lighting(scene, renderer, hdr, lightProfiles) {
  const key = new DirectionalLight(new Color(1, 0.878, 0.735));
  const rim = new DirectionalLight(new Color(0.458, 0.685, 1));
  const ambient = new HemisphereLight(new Color(0.81, 0.90, 1), new Color(0.38, 0.45, 0.57));
  key.name = 'Sun';
  key.target.position.set(0, 1, hullCentre);
  key.position.copy(key.target.position).addScaledVector(sunlight, 95);
  rim.name = 'Planet shine';
  rim.position.set(56, 39, -60);
  ambient.name = 'Scattered light';
  scene.add(key, key.target, rim, ambient);
  for (const light of [key, rim, ambient]) light.layers.enable(exteriorLayer);

  // One fixed, ship-sized shadow. Orbiting a static hull never reruns the
  // shadow pass. Section and interior views have their own soft illumination.
  key.castShadow = true;
  const shadow = key.shadow;
  Object.assign(shadow.camera, { left: -40, right: 40, top: 23, bottom: -22, near: 59, far: 133 });
  shadow.camera.updateProjectionMatrix();
  shadow.bias = -0.000065;
  shadow.normalBias = 0.015;
  shadow.radius = 1.33;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const previousAxes = new Matrix3(), toBody = new Matrix3(), world = new Matrix4();
  const identity = new Matrix3(), reflection = new Quaternion();
  let previous, previousFace = 0;
  function update(mode, high, cabin, place, seconds, display = false, axes = identity, face = 0) {
    const cut = mode === 'cutaway', landed = mode === 'landed';
    const profile = !cut && cabin === 0 ? lightProfiles[place] : null;
    if (profile !== previous || !previousAxes.equals(axes) || face !== previousFace) {
      previousFace = face;
      previousAxes.copy(axes);
      toBody.copy(axes).transpose();
      previous = profile;
      const direction = profile?.sun ?? sunlight;
      key.position.copy(key.target.position).addScaledVector(direction, 95);
      // Rake light across the engraved plates, including the ones facing down.
      if (face) key.position.set(-48, 76 * face, 31).add(key.target.position);
      // Fit the long axis of the ship even under raking or overhead light.
      const tilted = !axes.equals(identity);
      const w = profile || tilted ? 49 : 40, h = tilted ? 49 : profile ? 43 : 23;
      Object.assign(shadow.camera, { left: -w, right: w, top: h, bottom: 1 - h,
        near: profile || tilted ? 43 : 59, far: profile || tilted ? 147 : 133 });
      shadow.camera.updateProjectionMatrix();
      renderer.shadowMap.needsUpdate = true;
      scene.environmentRotation.set(0, profile?.rotation ?? 0, 0);
      if (profile) {
        key.color.fromArray(profile.key);
        rim.color.fromArray(profile.rim);
        rim.position.set(-direction.x * 79, 32, -direction.z * 84);
        ambient.color.fromArray(profile.sky);
        ambient.groundColor.fromArray(profile.ground);
      } else {
        rim.color.setRGB(.458, .685, 1);
        rim.position.set(56, 39, -60);
        ambient.color.setRGB(.81, .90, 1);
        ambient.groundColor.setRGB(.38, .45, .57);
      }
      key.position.sub(key.target.position).applyMatrix3(toBody).add(key.target.position);
      rim.position.applyMatrix3(toBody);
      ambient.position.set(0, 1, 0).applyMatrix3(toBody);
      if (tilted) {
        reflection.setFromRotationMatrix(world.setFromMatrix3(toBody));
        scene.environmentRotation.setFromQuaternion(
          reflection.multiply(new Quaternion().setFromEuler(scene.environmentRotation)));
      }
    }
    if (profile) {
      // A passing bank changes irradiance without invalidating the shadow map.
      const cloud = place === 'jovian' ? .153 : place === 'atmosphere' ? .096 : 0;
      const shade = cloud * (.63 * Math.sin(seconds * 1.42) + .37 * Math.sin(seconds * 3.24 + 1.18));
      key.intensity = profile.power * (1 + shade);
      rim.intensity = profile.bounce * (1 - shade * .48);
      ambient.intensity = profile.fill + (hdr ? 0 : .88);
      scene.environmentIntensity = profile.probe * (1 + shade * .41);
      renderer.toneMappingExposure = profile.exposure;
    } else {
      const sky = landed ? 1 - cabin : 0;
      key.color.setRGB(1 - .347 * sky, .878 - .104 * sky, .735 + .265 * sky);
      key.intensity = MathUtils.lerp(cut ? 2.45 : landed ? 1.723 : 8.9, .011, cabin);
      rim.intensity = MathUtils.lerp(cut ? .87 : landed ? .92 : 1.97, .026, cabin);
      const fill = (cut ? .82 : landed ? .31 : .54) + (hdr ? 0 : .88);
      ambient.intensity = MathUtils.lerp(fill, hdr ? .027 : .064, cabin);
      scene.environmentIntensity = MathUtils.lerp(cut ? .60 : landed ? .496 : 1.33, .051, cabin);
      renderer.toneMappingExposure = MathUtils.lerp(cut ? 1.07 : 1.08, 1.095, cabin);
    }
    shadow.intensity = cut || display ? 0 : .92 * (1 - cabin);
    const side = Math.min(renderer.capabilities.maxTextureSize, high ? 3072 : 2048);
    if (shadow.mapSize.x !== side) {
      shadow.mapSize.set(side, side);
      renderer.shadowMap.needsUpdate = true;
    }
  }
  return {
    update,
    dispose() {
      scene.remove(key, key.target, rim, ambient);
      key.dispose();
      rim.dispose();
    },
  };
}

// The ramp zone begins just inside the ship. Ease the lighting, material
// response and lens together before reaching daylight halfway down the ramp.
// Position rather than elapsed time keeps pauses and reversals continuous.
function cabinWeight(state, eye) {
  if (state.mode !== 'walk') return 0;
  if (!state.landed || state.zone === 'deck' || state.zone === 'tube' || state.zone === 'pod') return 1;
  if (state.zone === 'roof') return 1 - MathUtils.smoothstep(state.roofProgress, .74, 1);
  if (state.zone === 'ramp')
    return 1 - MathUtils.smoothstep(eye.z, rampStation - .6, (rampStation + rampToe) * .5);
  return state.zone === 'car' && state.lockHeight < 1.4 ? 1 : 0;
}

// The driver's hinge transforms invalidate the cached shadow. The named group
// bounds are in metres, independent of the quantized GLB child transforms.
function trackGroups(ship, meta, furniture) {
  const groups = [];
  const moving = [];
  let turretVisible = false, lastPacks, rocky, lastLoad;
  const mechanisms = new Set((meta.mechanisms ?? []).map(e => e.name));
  const shutters = new Set([...meta.scoops, ...(meta.fuel ?? [])].map(part => part.name));
  const freight = new Set((meta.deployment?.cargo ?? []).map(part => part.name));
  const articulated = new Set([...furniture, ...freight]);
  for (const part of [...(meta.lock ?? []), ...(meta.landing ?? [])]) articulated.add(part.name);
  const rooms = new Map(Object.entries(meta.groups ?? {}).map(([name, area]) => [area, name]));
  function enclosingRoom(area) {
    // Exported groups may be siblings in the GLB even when their names are
    // nested. Find the nearest fixed section in the authored hierarchy.
    while (area.includes(' / ')) {
      area = area.slice(0, area.lastIndexOf(' / '));
      const name = rooms.get(area);
      if (name && !furniture.has(name)) return name;
    }
  }
  let holdIndex = -1;
  ship.traverse(node => {
    const area = meta.groups?.[node.name] ?? node.userData.section;
    if (!area) return;
    // Sliders are culled when fully inside the pocket by the live controller.
    // Never restore the stowed bounds over their moving positions.
    if (node.name === meta.apc || area.startsWith('Load / ') || area.startsWith('Roof lift / ')) {
      articulated.add(node.name);
      moving.push({ node, orientation: node.quaternion.clone(), position: node.position.clone() });
      return;
    }
    if (area.includes(' / Doors / ')) {
      articulated.add(node.name);
      if (area.startsWith('Airframe /')) moving.push({ node, orientation: node.quaternion.clone(), position: node.position.clone() });
      return;
    }
    const lid = area.startsWith('Airframe / Magazine / Lid');
    const hatch = freight.has(node.name) || area.startsWith('Airframe / Cargo hatch /');
    if (mechanisms.has(node.name) || shutters.has(node.name) || lid || hatch || area === 'Airframe / Swing ramp' || area === 'Airframe / Ramp toe plate' || area.startsWith('Airframe / Ramp actuator /')) {
      articulated.add(node.name);
      moving.push({ node, orientation: node.quaternion.clone(), position: node.position.clone() });
    }
    // Dynamic bounds and fitted pack visibility belong to the model controller.
    if (lid || mechanisms.has(node.name) || meta.modules?.[node.name]) return;
    // A stowed bounding box cannot describe a folded-out jump seat. Use
    // the room for the whole motion, retaining any extra baked sightlines
    // to the fitting itself. Without a parent rely on frustum culling.
    const dynamic = furniture.has(node.name);
    const owner = dynamic ? enclosingRoom(area) : node.name;
    const box = meta.bounds?.[owner];
    if (!box) return;
    const index = sectionBit(owner);
    if (area === 'Vehicle deck / Hold') holdIndex = index;
    groups.push({
      area, index, extra: dynamic ? sectionBit(node.name) : -1,
      node, visible: node.visible, bounds: new Box3(new Vector3(...box[0]), new Vector3(...box[1])),
      exterior: hatch || area.startsWith('Airframe /') || area.startsWith('Machinery / Magazine') || area === 'Machinery / Escape dock',
      shell: area === 'Airframe / Hull' || area === 'Airframe / Stern',
      // The front wall of the bay, and what shows through its doorways.
      backdrop: /^Crew deck \/ (Workshop|Transit \/|Pressure frames)/.test(area),
    });
  });
  // GLTFLoader has already evaluated the quantization matrices. The ship
  // stays in deck coordinates, with all moving pivots owned by the driver.
  // A moving parent still propagates its world matrix to every fixed child.
  const fixed = [];
  if (meta.groups) ship.traverse(node => {
    if (articulated.has(node.name) || !node.matrixAutoUpdate || node.isBone || node.isSkinnedMesh) return;
    node.matrixAutoUpdate = false;
    fixed.push(node);
  });
  function update(eye, state, ramp, cargo) {
    // Ray-tested at eye height. Unknown cells, free flight, changed assets
    // and walk locations close to a section keep conservative visibility.
    const outside=state.landed&&state.mode==='walk'&&state.zone!=='deck'&&state.zone!=='tube'
    const cells = cellAt(state, eye);
    // The visibility bake has a sealed stern. Include sightlines through
    // either hatch and the ramp from the hold, stairheads and workshop.
    const seesHold = cells && inCell(cells, holdIndex);
    const openStern = (ramp > 0 || cargo > 0) && (eye.z > design.bayStairs.fore - 1 || seesHold);
    const servicing=state.gates?.some(g => g.group==='Engineering access' && g.progress>0);
    for (const { node, area, index, extra, visible, bounds, exterior, shell, backdrop } of groups) {
      let show = true;
      if (state.mode === 'cutaway') show = bounds.min.y <= state.section + 0.01;
      else if (state.mode === 'orbit') show = exterior || bounds.distanceToPoint(eye) < 4.5;
      else if (cells && index >= 0 && index < cells.length * 32)
        show = inCell(cells, index) || inCell(cells, extra) || bounds.distanceToPoint(eye) < 1.55;
      else if (!state.ghost) show = shell || bounds.distanceToPoint(eye) < 31;
      if (servicing && /^Machinery \/ (Power plants|Jump drive)/.test(area)) show=true;
      if (state.mode === 'orbit' && /EVA/.test(area) && state.gates?.some(g=>g.kind==='external'&&g.progress>0)) show = true;
      if (state.landed) {
        if (exterior && (outside || openStern)) show = true;
        if (backdrop && !cells && openStern && state.mode !== 'cutaway') show = true;
        if (area === 'Airframe / Landing covers') show=false;
        if (area === 'Crew deck / Dorsal well' && (state.roofUp || state.roofProgress)) show=true;
        if (area.startsWith('Crew deck / Fore lift') || area.startsWith('Vehicle deck /')) show=true;
      }
      node.visible = visible && show && (node.name !== meta.turret || !!state.turret);
    }
    let changed = turretVisible !== !!state.turret || state.packs !== lastPacks || rocky !== state.rough;
    changed ||= lastLoad !== state.tally;
    lastLoad = state.tally;
    lastPacks = state.packs;
    rocky = state.rough;
    turretVisible = !!state.turret;
    for (const { node, orientation, position } of moving) {
      if (orientation.equals(node.quaternion) && position.equals(node.position)) continue;
      orientation.copy(node.quaternion);
      position.copy(node.position);
      changed = true;
    }
    return changed;
  }
  return {
    update, articulated,
    dispose() {
      for (const group of groups) group.node.visible = group.visible;
      for (const node of fixed) node.matrixAutoUpdate = true;
    },
  };
}

export function createStage({ canvas, camera: eyes, state, opticsProfile, skies = {} }) {
  const chase = makeChase();
  const options = { alpha: false, antialias: true, stencil: false, powerPreference: 'high-performance' };
  const context = canvas.getContext('webgl2', options);
  if (!context) throw new Error('The Intrepid viewer requires WebGL 2.');
  const renderer = new WebGLRenderer({
    canvas, context, ...options, reversedDepthBuffer: !!context.getExtension('EXT_clip_control'),
  });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = AgXToneMapping;
  renderer.setClearColor(0x030713);
  renderer.info.autoReset = false;
  // Floating-point render targets also underpin Three's prefiltered probe.
  // Keep the single-pass, sRGB path available on less capable WebGL 2 devices.
  const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const scene = new Scene();
  // The root is always identity. Recomputing it forces world-matrix
  // multiplication for every primitive, even in invisible compartments.
  scene.matrixAutoUpdate = false;
  const grain = makeGrain();
  const sunAxis = sunlight.clone();
  const axes = new Matrix3(), rotation = new Matrix4();
  const lightProfiles = skies.rings?.light ? { ...defaultLights, rings: skies.rings.light } : defaultLights;
  const sky = makeSky(scene, grain, sunAxis, axes, skies);
  if (hdr) scene.environment = makeEnvironment();
  const rig = lighting(scene, renderer, hdr, lightProfiles);
  const depth = makeDepthPass(scene);
  const optics = hdr ? makeOptics(renderer, opticsProfile) : null;
  const plane = new Plane(new Vector3(0, -1, 0), 0);
  const eye = new Vector3(), forward = new Vector3();
  const size = new Vector2();
  let lamps, finish, groups, walkView, joins, tankCut, exhaust, previousMode, berth, lockPhase;
  let belt, slipstream, displays, rockfield;
  let high = state.quality === 'high', seconds = 0, previousPlace;
  let width = canvas.width || 1, height = canvas.height || 1, dpr = 1, filtered = true, joining = true;

  function mount(ship, meta = {}, apron = null) {
    rockfield=meta.terrain;
    if (apron) {
      berth?.dispose();
      berth = makeBerth(scene, grain, apron, rockfield);
    }
    // Desks travel with their own screens. A fixed depth proxy at the
    // raised position would cut black silhouettes into the lowered panels.
    const furniture = new Set([...(meta.deployment?.cabin ?? []), ...(meta.consoles ?? [])].map(part => part.name));
    const leaf = meta.landing?.find(part => part.leaf);
    const loose = new Set([...furniture,...(meta.mechanisms??[]).map(m=>m.name)]);
    lamps = makeLamps(meta.lights, ship, meta.groups, depth, loose, leaf);
    depth.commit();
    const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    groups = trackGroups(ship, meta, furniture);
    walkView = makeWalkView(ship, meta, apron);
    finish = finishShip(ship, grain, lamps, anisotropy, [plane], groups.articulated);
    joins = makeJoins(ship, meta.groups, finish.joined);
    tankCut = makeTankCut(ship, meta);
    displays = makeDisplays(ship, renderer, hdr);
    if (finish.hasThroats) exhaust = makeExhaust(scene, grain, finish.time);
    renderer.shadowMap.needsUpdate = true;
  }

  function resize(w, h, devicePixelRatio = 1) {
    width = Math.max(1, w);
    height = Math.max(1, h);
    dpr = devicePixelRatio || 1;
    const budget = high ? 8_400_000 : 2_500_000;
    const ratio = Math.min(dpr, high ? 2.25 : 1.5, Math.sqrt(budget / (width * height)),
      renderer.capabilities.maxTextureSize / Math.max(width, height));
    renderer.setDrawingBufferSize(width, height, ratio);
    renderer.getDrawingBufferSize(size);
    sky.resize(size.y);
    optics?.resize(size.x, size.y, high);
  }

  function draw(camera, cabin) {
    if (optics) optics.render(scene, camera, cabin, lamps);
    else renderer.render(scene, camera);
  }

  function render(dt = 0, current = state) {
    const camera = chase(dt, current, eyes);
    if (camera !== eyes) current = { ...current, mode: 'orbit' };
    if ((current.quality === 'high') !== high) {
      high = current.quality === 'high';
      resize(width, height, dpr);
    }
    const cut = current.mode === 'cutaway';
    const inspection = tankInspection(current);
    // The normal ship finishes share this plane. The tank inspection liner
    // has a lower cut of its own. Sky and post-processing are never clipped.
    plane.constant = current.section;
    renderer.localClippingEnabled = cut;
    camera.getWorldPosition(eye);
    camera.getWorldDirection(forward);
    const place = environmentFor(current);
    // Enter each location at its composed opening. Changing the camera or
    // walking to another display within the same world never restarts it.
    seconds = previousPlace === place ? seconds + dt : 0;
    previousPlace = place;
    // The isolated banks use the section backdrop even on the ground.
    // In particular the apron would cover the entire view up at the keel.
    const landed = place === 'berth' && !inspection;
    const flying = !cut && !landed && !!(current.seat || current.manoeuvred);
    if (flying) axes.setFromMatrix4(rotation.makeRotationFromQuaternion(current.attitude).premultiply(course(place)));
    else axes.identity();
    sunAxis.copy(lightProfiles[place]?.sun ?? sunlight);
    const cargo = landed ? current.pose?.cargo ?? 0 : 0;
    const ramp = landed ? current.rampProgress ?? 0 : 0;
    const cabin = cabinWeight(current, eye);
    const indoors = cabin === 1;
    const mode = landed && !indoors && !cut ? 'landed' : current.mode;
    if(landed && !berth) berth=makeBerth(scene,grain,null,rockfield);
    berth?.update(landed,current.lockHeight,ramp,current.rough);
    if (place === 'belt') belt ??= makeBelt(scene, grain, sunAxis, axes);
    const collecting = place === 'jovian' && current.pose?.scoops >= .99;
    if (place === 'atmosphere' || place === 'jovian') slipstream ??= makeSlipstream(scene, grain);
    if (finish) {
      finish.time.value += dt;
      finish.captureTime.value = mode === 'orbit' && collecting ? seconds : -1;
      exhaust?.update(mode === 'orbit');
      if (landed) lamps.uniforms.lightBands.value.copy(berth.bands);
      lamps.update(eye, forward, cabin, high, cargo, ramp, current.gateIndex?.separate?.progress, landed, current.gateIndex?.guard?.progress);
      if (mode !== previousMode) finish.receiveSun(!cut && !indoors);
      const moved = groups.update(eye, current, ramp, cargo);
      joins.update(joining);
      if (cut || indoors) renderer.shadowMap.needsUpdate = false;
      else if (moved || mode !== previousMode || (landed && current.lockProgress!==lockPhase)) {
        renderer.shadowMap.needsUpdate = true;
      }
      previousMode = mode;
      lockPhase=current.lockProgress;
    }
    renderer.info.reset();
    if (!inspection) displays?.update(camera, place, current.mode, seconds, high, (displayCamera, bridge) => {
      sky.update(displayCamera.position, false, landed, place, seconds, high, true, bridge);
      belt?.update(place === 'belt', seconds);
      slipstream?.update(place, seconds, collecting);
      if (landed) rig.update('landed', high, 0, place, seconds, true);
      renderer.shadowMap.needsUpdate = false;
      renderer.render(scene, displayCamera);
    }, current.section, flying);
    belt?.update(!cut && (!indoors || current.ghost) && place === 'belt', seconds);
    slipstream?.update(mode === 'orbit' ? place : null, seconds, collecting);
    sky.update(eye, cut, landed, place, seconds, high);
    const face = inspection ? Math.sign(inspection.eye[1] - inspection.target[1]) : 0;
    rig.update(mode, high, cabin, place, seconds, false, indoors ? undefined : axes, face);
    if (cut || indoors) renderer.shadowMap.needsUpdate = false;
    if (!indoors || current.ghost) sky.prepareWeather(renderer, camera, size, high, hdr);
    if (walkView && (current.mode === 'walk' || current.mode === 'orbit') && !inspection) {
      try {
        // Never filter casters when refreshing the shared exterior shadow.
        if (filtered && !renderer.shadowMap.needsUpdate) {
          walkView.prepare(camera, eye, current);
          joins.update(joining);
        }
        depth.update(current.mode === 'walk' && (indoors || current.zone === 'ramp' || (current.zone === 'apron' && eye.z > rampStation - 1)));
        draw(camera, cabin);
      } finally {
        walkView.restore();
      }
    } else {
      depth.update(false);
      if (inspection && tankCut) tankCut.render(inspection, current.section, () => {
        // The cut hides sections of its own.
        joins.update(joining);
        draw(camera, cabin);
      }, current.tank);
      else draw(camera, cabin);
    }
  }

  function dispose() {
    berth?.dispose();
    exhaust?.dispose();
    displays?.dispose();
    slipstream?.dispose();
    belt?.dispose();
    groups?.dispose();
    walkView?.dispose();
    joins?.dispose();
    tankCut?.dispose();
    finish?.dispose();
    lamps?.dispose();
    depth.dispose();
    sky.dispose();
    grain.dispose();
    scene.environment?.dispose();
    scene.environment = null;
    optics?.dispose();
    rig.dispose();
    renderer.dispose();
  }

  resize(width, height);
  // The regression test also draws each view with nothing left out, and part by part.
  return { scene, renderer, mount, resize, render, dispose, setPlanet: sky.setPlanet, filter(on, join = true) { filtered = on; joining = join; } };
}
