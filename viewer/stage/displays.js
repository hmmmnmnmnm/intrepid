import {
  Box3, Frustum, HalfFloatType, LinearMipmapLinearFilter, Matrix4, PerspectiveCamera,
  UnsignedByteType, Vector3, WebGLRenderTarget,
} from 'three';
import { displaySampler, displaySurfaces, showDisplay } from '../feeds.js';
import { earthrise, exteriorLayer, giant } from './worlds.js';

// Both walls use external cameras. The broad, curved bridge panorama crops
// about one eighth at each vertical edge. Keep the horizon in its middle band.
const feeds = {
  earth:      { hz: 24, gain: 1.42, bridge: [.446, -.252, .136, 36], lounge: [.88, -.44, .23, 38] },
  warp:       { hz: 30, gain: 1.14, bridge: [-.01, -.045, -1, 32], lounge: [.77, -.18, .76, 34] },
  rocky:      { hz: 24, gain: 1.04, bridge: [-.01, -.067, -1, 35], lounge: [.77, -.128, .76, 37] },
  berth:      { hz: 0, gain: 1.82, bridge: [-.41, -.086, -1, 28], lounge: [.76, -.081, 1, 33] },
  atmosphere: { hz: 25, gain: .97, bridge: [.08, -.172, -1, 35], lounge: [.82, -.37, .78, 41] },
  jovian:     { hz: 25, gain: 1.06, bridge: [-.09, -.118, -1, 34], lounge: [.83, -.273, .74, 38] },
  moon:       { hz: 20, gain: 1.47, bridge: [.23, -.101, 0, 29], lounge: [-.16, -.087, 0, 24] },
  rings:      { hz: 15, gain: 1.31, bridge: [.127, -.024, 0, 32], lounge: [-.126, -.019, 0, 30] },
  belt:       { hz: 25, gain: 1.67, bridge: [.076, -.124, -1, 33], lounge: [.57, -.352, .75, 36] },
  deep:       { hz: 20, gain: 1.83, bridge: [-.479, .482, -.756, 35], lounge: [.576, -.45, .68, 34] },
};

function bearing(place, bridge) {
  const [x, y, z] = feeds[place][bridge ? 'bridge' : 'lounge'];
  const view = new Vector3(x, y, z);
  if (place === 'moon' || place === 'rings') {
    // Follow the remote target with a slightly different composition on
    // the two cameras. Both use the actual star field and orbital geometry.
    const axis = place === 'moon' ? earthrise.axis : giant.axis;
    const right = new Vector3().crossVectors(axis, up).normalize();
    view.copy(axis).addScaledVector(right, x).addScaledVector(up, y);
  }
  return view;
}

// For flight, point the entire craft along the survey camera's original
// sightline. Pitch and roll now act about the bow in every environment,
// including those whose opening composition looks aft from the orbit camera.
const courses = new Map();
const up = new Vector3(0, 1, 0), origin = new Vector3();
export function course(place) {
  if (!courses.has(place)) courses.set(place, new Matrix4().lookAt(origin, bearing(place, true), up));
  return courses.get(place);
}

function aim(camera, place, bridge, flying) {
  const fov = feeds[place][bridge ? 'bridge' : 'lounge'][3];
  const view = flying ? (bridge ? new Vector3(0, 0, -1) : new Vector3(.85, -.23, .63)) : bearing(place, bridge);
  if (bridge) camera.position.set(0, 3.81, -2.35);
  else camera.position.set(5.5, 3.94, 13.1);
  camera.fov = fov;
  camera.lookAt(view.add(camera.position));
  camera.updateProjectionMatrix();
}

function inView(screen, frustum) {
  for (let node = screen.mesh; node; node = node.parent) if (!node.visible) return false;
  return frustum.intersectsBox(screen.bounds);
}

export function makeDisplays(ship, renderer, hdr) {
  const screens = displaySurfaces(ship);
  const frustum = new Frustum(), projection = new Matrix4();
  for (const screen of screens) {
    screen.original = screen.mat.color.clone();
    // Quantised GLB primitives can share a room-sized bounding sphere.
    // These fixed panels have just 4 and 363 vertices, so measure them once.
    screen.bounds = new Box3().setFromObject(screen.mesh, true);
    screen.bridge = screen.name === 'panorama';
    screen.camera = new PerspectiveCamera(32, screen.bridge ? 4 : 8 / 3, .07, 2400);
    screen.camera.layers.set(exteriorLayer);
  }
  function restore(s) {
    if (!s.place) return;
    if (s.mat.map === s.target.texture) showDisplay(s, s.still);
    s.mat.color.copy(s.original);
    s.place = null;
  }
  function update(camera, place, mode, seconds, high, renderView, section = Infinity, flying = false) {
    if (!screens.length) return;
    const feed = place === 'earth' && !flying ? null : feeds[place];
    for (const s of screens) if (s.place && (s.place !== place || s.flying !== flying)) restore(s);
    if (!feed || (mode !== 'walk' && mode !== 'cutaway')) return;
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projection, camera.coordinateSystem, camera.reversedDepth);
    for (const s of screens) {
      if (mode === 'walk' && Math.abs(camera.position.z - s.station) > 10) continue;
      if (mode === 'cutaway' && section < s.bounds.min.y) continue;
      if (!inView(s, frustum)) continue;
      // At a forward couch the wall extends well past both edges of the
      // frame. Reserve the finer image for this view and the high setting.
      // Hysteresis prevents reallocations while walking along the aisle.
      const front = camera.position.z < (s.close ? 34.75 : 34.25);
      s.close = front;
      const panelWidth = s.bridge ? (high ? 2048 : front ? 1536 : 1024) : (high ? 1024 : 768);
      const width = Math.min(renderer.capabilities.maxTextureSize, mode === 'cutaway' ? 384 : panelWidth);
      const height = Math.round(width / s.camera.aspect);
      if (!s.target) {
        s.target = new WebGLRenderTarget(width, height, {
          type: hdr ? HalfFloatType : UnsignedByteType,
          generateMipmaps: true, minFilter: LinearMipmapLinearFilter,
        });
        s.target.texture.name = 'Intrepid / external camera / ' + s.name;
        displaySampler(s.target.texture, s.still);
      }
      const changed = s.place !== place || s.target.width !== width;
      const rate = mode === 'cutaway' ? Math.min(8, feed.hz) : feed.hz;
      if (!flying && !changed && (!rate || seconds - s.stamp < 1 / rate - .00001)) continue;
      if (changed) {
        aim(s.camera, place, s.bridge, flying);
        s.target.setSize(width, height);
      }
      // Only the sky, field and outpost see this layer. The ship, displays,
      // shadow cache and post-processing are excluded from the extra pass.
      const original = renderer.getRenderTarget();
      const shadow = renderer.shadowMap.needsUpdate;
      try {
        renderer.shadowMap.needsUpdate = false;
        renderer.setRenderTarget(s.target);
        renderView(s.camera, s.bridge);
      } finally {
        renderer.setRenderTarget(original);
        renderer.shadowMap.needsUpdate = shadow;
      }
      s.flying = flying;
      s.place = place;
      s.stamp = seconds;
      s.mat.color.setScalar(feed.gain);
      showDisplay(s, s.target.texture);
    }
  }
  return {
    update,
    dispose() {
      for (const s of screens) {
        restore(s);
        s.target?.dispose();
      }
    },
  };
}
