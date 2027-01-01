# Intrepid viewer

The four entry points are `app.js`, `control/index.js`, `interface/index.js` and `stage/index.js`. The viewer runs in a WebGL 2 canvas beside the interface root. Its ES modules are bundled with esbuild. For build commands see the [studio guide](../README.md).

## Coordinates and cameras

The design and the plans use metres with X positive to starboard and the station number increasing aft. A viewer point is **[starboard, height, station]**. The crew deck is at 0 m, the vehicle deck at −2.5 m and the apron at −5 m. In the Blender scene these become **[starboard, −station, height]**.

`presets.js` lists each camera's stable fragment ID, group, mode, eye, target, vertical field of view and guide text. `forAspect` frames the selected composition at the current viewport size. On narrow screens the command deck and lift views pan toward the captain’s chair and the in-car button so both remain reachable by touch. Orbit cameras follow a pivot. A cutaway also specifies a horizontal clipping height through viewer state. A walk camera selects a starting position and gaze. Its movement constraints come from the baked maps in `control/` and the dynamic surfaces in `control/surface.js`.

A preset in the Landed group activates the apron and landing mechanisms. A local cutaway can name a walk destination with `walkTo` and an operable fitting with `fitting`. Preserve the stable IDs in `site/catalogue.json` and shared deep links when renaming a view.

## Seating and flight

The glTF export supplies 37 seat anchors in deck coordinates. The six additional pod seats follow the capsule vertically by `podDrop(state)`. `control/seats.js` constrains selection by distance, compartment and gaze. The controller keeps a standing position for exit, deploys a folded seat before boarding and inhibits stowage while occupied. Shared routes accept `seat=captain` or any other seat ID and optionally `chase=1` in flight. The pilot shortcut goes to the captain’s chair.

In flight, `control/flight.js` integrates pitch, heading and bank into the attitude quaternion. The stage applies the inverse rotation to the surroundings and feeds while cabin geometry and collision surfaces remain in deck coordinates. The chase camera holds the horizon level. Touch and keyboard inputs share the same axes. Landing clears attitude and disables steering. These controls do not integrate translation.

Select `#bridge?seat=helm`, `#bridge?seat=operations` or `#bridge?seat=captain` to inspect a station. The tour has reference flight profiles for the ten locations. The instruments respond to the actual attitude, location and freight load. Dead Reckoning supplies its own flight state, contacts, approach and power. Both use the same instrument faces and retain the baked texture outside the bridge. In the game the route repeats the assigned destination and current sector on the port wall and the captain’s tablet. The orbital reference above the folding seats, evacuation plan and two procedure cards are fixed references.

For future translation or navigation work, follow [Flight and navigation](../FLIGHT.md) and the `systems` section of [ship.json](../ship.json). Preserve the inertial velocity vector across a jump and test the entire trajectory against each body’s tidal limit. Camera changes, environment selections and the bridge jump seats have no effect on propulsion.

## Maintenance access

Each combined storeroom has one passage door and two ladder shafts. At a ladder, `E` goes up and `Q` goes down. Both the on-screen controls and the ladder itself can initiate the climb. `control/tubes.js` derives the climb limits and crawl paths from the ship data. Both levels cross at avionics. A single upper run continues forward, and the port and starboard runs climb over the freight beams to the stern. Return to the stores to leave the shafts.

The roof lift is a separate route. At `#rescue`, `L` starts a fourteen-second transit from the junction. The platform stops inside the lock while the inner gate seals. Only then may the two outer leaves unseat. Return the rider to the ring before descent. The roof and ground lifts have separate controls and interlocks.

## Freight and ship sound

Patrol trim carries the APC and eight 20-foot containers. Each side hold has two forward stacks of two, leaving the cross-aisle doors clear. `#stowage` selects 24 containers, with six per side and twelve in the centre bay. `#hoists` and `#gantry` share a loading position, including the four deck locks and four tier locks per stack. The centre positions occupy the carrier bay, so never display the carrier in freight trim. `HANDLING=1` in the offscreen rig checks the roof ride, gate sequence, unloading apron, both hoist views and return to the carrier.

Ship ambience starts on user input. Use `N` for sound and the volume control for level. On a change of compartment, crossfade the sound beds and update the machinery level. Underway the torch rumble follows flight state. Keep the cabin, maintenance and exterior zones distinct.

## Locations and pressure doors

The viewer keeps the location separate from its camera. `environments.js` supplies stable IDs for the picker, route parser and gallery. Flight cameras leave the berth. Landed cameras restore it. Walk and cutaway cameras keep the current location when possible. A shared URL can request a different location with `env`. Changing to a flight location from the apron returns the camera to the ship.

`control/gates.js` combines the plan openings and external mechanisms. `open` is a requested end state, `progress` is the actual clear fraction and `blocked` explains why the next command is unavailable. Use `commandGate` for one opening and `isolate` to isolate or release compartments. The collision test, map, visible door and button must use the same state. Both inboard hatches have to reach their closed stops before the outer door opens. Camera jumps and shared links must preserve that interlock. Each stairhead and the inner door of its bay lock have matching `mate` IDs. A pending opening must wait for a complete seal and an equalisation interval of 1.35 seconds. A ladder in use holds the corresponding hatch open.

The plan uses `sealed` and `released`, while the 3D viewer uses `shut` and `open`. The values are comma-separated IDs relative to the default configuration of each opening. Never serialize a partially open moving leaf as a safe destination.

## Mission equipment

`control/mission.js` builds the mission controls from `ship.json`. The patrol fit places 36-cell magazines in A and C and the survey array in B. All three sockets take either cartridge. Keep four cover transforms per socket in the export. The patrol fit exposes eight working covers, and three magazines expose all twelve. A swap resets only the selected bank. A survey cartridge has no working launch covers. Close both pod hatches before separation and keep the capsule seated on the ground. A flight location clears the wing mounts.

The six orbital probes live under the sloping bow skin, three to each side. Use the assembled stations directly. Odd numbers are port and even numbers starboard. The hatch unseats and slides aft first. The probe travels only on X until the bank is clear, then turns around its own centre. Keep `probeplan` above the vehicles and below the roof. A shared view restores explicit per-probe choices over the camera defaults. The eight atmospheric drones use a separate control and common foredeck opening.

## State and actions

- `app.js` owns state. Camera changes, keyboard shortcuts and interface actions go through `go` and `action`. An action sets a target, while `model.js` moves individual hinge nodes and updates normalized `state.pose` values each frame.
- `createControls` handles orbit, walking, free flight and touch input. `read()` returns position, yaw and pointer lock state. Landing surfaces and movement gates use the actual pose, including the motion of the ramp and lift.
- `createUI` builds the picker, section control, route map, help and contextual buttons. It sends actions and projects the current state into the interface. Both the button and shortcut must agree with the availability check in the app. Each of the three fitting groups retains its deployment when changing cameras.
- `createStage` owns the renderer, sky, lighting, shadows and clipping. `mount` receives the ship, manifest and berth. `feeds.js` uses local orbital footage for Earth with a still fallback. In other locations `stage/displays.js` renders two exterior camera feeds, each with a view frustum that excludes the ship.
- Every input listener, renderer resource, media URL and pending animation must be releasable on disposal. Keep the scene and UI update loops independent of page navigation.

## Tank selection

The plan accepts a tank code in its fragment, for example `#tankage?tank=A23C`. The corresponding camera is `#attictanks?tank=A23C`. Only select codes that belong to the visible bank. The general `tankage` camera accepts all 143. The five bank cameras are `attictanks` (A), `keeltanks` (K), `tailtanks` (T), `wingtanks` (F) and `water` (W). The six W vessels serve the crew.

[The layout generator](tank_layout.py) derives each jacket’s four sections from the installed tank frames. [The picking table](tank-table.js) stores the swept contours in millimetres, plus internal cubic metres, kilograms of graphite and litres of water. Use [vesselFor and vesselAt](tanks.js) for route and pointer selection. The drawing link carries the code back to the plan. A wing tank appears in both plan projections and contributes to the inventory once.

## Generated files

`refresh.py` stages the model, glTF packing, ambient occlusion, walk maps, browser bundle and single-file viewer. It reuses unchanged mesh outputs and checks the staged bundle before publication. A camera or CSS change normally needs only the bundle and tests. `--stage-only` leaves the public files untouched. `--check` checks the published input and output digests.

After editing the glass, run `node model/consoles.mjs` from the repository root with the game dependencies installed. The `--check` option verifies the eight printed maps without writing files. Use `node model/survey.mjs` with librsvg to print the ninth map on the aft wall. It also accepts `--check`. Print the maps before exporting a new model. The PNGs travel in the design kit, so the renderer needs no canvas package to use them. For live frame captures the offscreen harness needs `@napi-rs/canvas` 1.0.8, available through the game dependencies or on `NODE_PATH`.

The HTTP build fetches `payload/Intrepid.glb`. A local file can load the same bytes from `payload/scout.js`. The portable viewer embeds that payload and the two display clips. The apron, maps and static textures are bundled. Ship geometry and all the articulation pivots remain available in the downloadable GLB, while walking, lighting, button logic and the media feeds run in the viewer.

## Checks

`interface/test.mjs` covers search, routes, section-to-room transitions, keyboard focus, deployment controls and map markers. `motion.test.mjs` exercises independent, reversible hinges. `control/verify.mjs` checks sight lines and camera transitions against the packed mesh. Keep the shallow probes at the fore lift, the drive casings, the locks and the ramp hinge. Compression can expose a join even when the original panels meet. `check.js` renders real frames through headless GLES and can exercise the same inputs as the interactive viewer.

## Wing intakes and optional bow fit

The manifest has twelve shutter transforms, six for each wing. The first 36% of opening travel retracts the curved leaves inboard and aft. The rest of the stroke stacks three in each lip. `environment` selects their target and `pose.scoops` measures the 1.65 second stroke from 0 closed to 1 open. The atmosphere, Jovian and rocky locations admit gas during flight. Only a fully open intake in the Jovian pass shows collection trails. The intake shutters operate independently of the crew door controls.

The twin turret is fitted by default. The viewer uses `turret` to control visibility. `#foredeck` shows the twin mount and `#foredeck?turret=0` shows the bare deck. The camera reserves clearance for both fits while switching.

## Ground fuel ports

The four ventral covers are independent. Port `fuelP` takes carbon and starboard `fuelS` takes water. `reactP` and `reactS` each serve one 5.2 kg synthetic diamond rod. Each cover has two leaves with overlapping seals along the centre joint. The manifest expresses the inward and longitudinal vectors in world metres. Use the linear `time` fraction for the two smooth steps, with `release` as their common stop. The reversed motion brings the leaves together before seating them.

The ground-only links `#refuel?open=fuelS` and `#canisters?open=reactS` expose the starboard fittings separately. Use the same gate state for picking on the apron, the Doors panel and the corresponding plan. All four covers seal on departure.
