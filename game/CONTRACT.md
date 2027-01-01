# Dead Reckoning · Flight software

The [field guide](VOYAGE.md) is for pilots. This page describes the software behind the game.

## Release layout

The game and viewer are independent pages. The game has its own HTML, controls, fixed-step simulation, save slots and rendering loop. The two pages load the same pressure hull from `../viewer/payload/Intrepid.glb`. Both use its content fingerprint for cache invalidation. Moving the game under a different site prefix works as long as these two directories stay adjacent.

On Node 26, install the locked dependencies for the viewer and the game. The second dependency set supplies the native canvas used for testing.

```sh
npm ci --prefix viewer
npm ci --prefix game
node game/build.mjs
node game/build.mjs --check
```

The game build bundles the page, fonts, license notices and code into `docs/game/index.html`. The current hull must already be issued. For local inspection against a working hull, `--stage` writes only to `renders/work/game/index.html`. The full website build and checks are in the [shipyard guide](../README.md#build-the-web-edition).

## Flight and persistence

- `runtime.mjs` translates keyboard, mouse, touch and console events into orders. The chart, recorder, exchange and field instruments suspend time while open. Every activity, including a transfer between shipside and the surface, goes through the same dispatch function.
- `tern.mjs` runs Order 41 on a separate expedition clock. `basin-board.mjs` and `tern-map.mjs` present its illustrated map, crew, time costs and evidence. A direct `#order-41` visit defers the WebGL context and hull fetch until the player leaves the field map. The `intrepid.2149.order41.v1` recorder stores a seed and a bounded sequence of decisions. It replays and validates those decisions on load. A signed report is imported once per voyage. An independent free flight never imports it.
- The original field recorder format and unmarked hearings retain their original dice. New dispatches and hearings use record version 2 for the Edition 0.4 Effect threshold and margin cap. Strong or exceptional field rolls offer a choice of skill stunts. A recorded voiceprint and an unused lead travel with the signed report. Stunt choices do not advance the dice sequence.
- `whispers.mjs` counts distinct sky observations and validates the instruments in `whisper-reader.mjs`. A Tern crew brings its own puzzle seed into the voyage unless a bearing has already been filed. Existing ships keep the flight seed. `four.mjs` tracks the missing probe separately from the six reusable vehicles. Both the courier and Tally’s petition resolve at a station docking.
- `court.mjs` reconstructs each reciprocal hearing from the expedition evidence, flight seed and at most nine signed decisions. `hearing.mjs` presents the bench. The court settles at signature or, for a sealed pouch, when a different station hard-docks. A landing or return to the same port cannot collect a second fee.
- `core.mjs` advances the ship in ticks of 1/60 s. Distances are metres, velocities are m/s, quaternions are XYZW and the hull points down local −Z. Jump arrival establishes a new sector origin before the distance tally runs. Only one of normal flight, an approach or a gas pass owns motion at a time.
- `sector.mjs` supplies the contacts for each location. `navigation.mjs`, `flight.mjs`, `approach.mjs` and `scoop.mjs` run the helm. The reactor, drive and fuel ratings live in `power.mjs`. Ship damage and a voluntary free-flight exercise use the same repair and power systems as the voyage.
- `campaign.mjs` advances the rescue. `evidence.mjs` tracks the seven physical sites. `low-water.mjs` tracks the follow-on charter and mutually exclusive survey offers. The port ledger in `trade.mjs` owns the hold, locked freight, quotes and settlement. The panel code shows those values without keeping a second balance. The planner in `freight.mjs` prices stacks with the exchange’s own rates and searches the affordable combinations that fit the free locks. Quotes assume one direct crossing. They never place an order.
- `dead-letter.mjs` checks the tether, inspection order, choice and four postal windows. It keeps the contract with the discoveries, consumes freight through the shared trade ledger and never replaces the main rescue order. `mailroom.mjs` builds Sable’s deck and `mail-reader.mjs` operates the emergency bus, archive and wire.
- `shipboard.mjs` derives both printed references from the existing flight seed. The case file and debrief use the same ledger. `photo.mjs` owns a paused, temporary lens. It saves just the current WebGL image at the renderer’s resolution without running a second renderer or preserving buffers between frames.
- `step` returns single-use events for the log, sound, visual effects and checkpoint recorder. Saves contain data only. `loadGame` validates the state before use. `recorder.mjs` keeps a resume record and a safe checkpoint per flight. Choosing **Keep flying** carries the primary voyage into open flight. An independent free-play voyage has separate keys. The recorder is local to the origin and browser profile.

Propellant sales move 50,000 kg from the live tanks to the exchange. The 800,000 kg sale floor keeps the opening load and emergency transfers out of the market. Propellant purchases and sales contribute to trade net. Cartridge exchange, relief and repairs count as operating costs. All pump orders are quoted again when the action reaches the simulation.

## Compartments and exterior

The flight camera has three quality settings. Balanced and High use the shared viewer’s original budgets. Fast caps the 3D pass at 921,600 pixels, preserving aspect ratio and keeping the panel layout and HUD independent. The ship viewer has its own preferences. A survey photograph uses the flight camera’s current resolution.

`graphics.mjs` attaches the ship, exterior layers and two in-world camera feeds to the Three.js stage. `visibility.mjs` temporarily excludes hidden compartments per camera. Restore visibility after each pass, including the bridge and lounge feeds. Changes to the game should leave the standalone viewer controls and camera presets intact.

The flight stage opts into its own sky and lens. `penumbra.mjs` renders the planet and ring shadow. `hull.mjs` binds a seeded plate texture to the moving hull. `optics.mjs` reuses the reduced highlight buffer to shade near-surface contacts on Balanced and High. Fast and jump transit skip the exterior depth pass. None of these changes rewrite the model, camera presets or inspection materials in the standalone viewer.

`surface.mjs` bakes two height fields from the site's fixed geometry when the pilot goes ashore. The moving ship casts its own shadows. `concourse.mjs` batches port equipment and workers together. The steel shader reads rectangular face extents in millimetres, with negative widths reserved for cloth and plants (−1000) and curved visors (−2000). These tags also follow the moving helmet and slate assemblies.

`walk.mjs` operates the ship interior. `landscape.mjs` owns one surface or port at a time. Site builders return points of interest, static collision rectangles and a disposable scene. In this frame the ground is Y = 0, the ship is centred over the origin and the forward lift exits toward −Z. The EVA controller routes around obstacles, checks reach and line of sight, and exposes the same directions to the field map and suit visor. Position and heading survive a reload.

The game adds a pressure warning to the shared lamp field through `pressure.mjs`. It touches only the interior camera pass. `command-deck.mjs` operates the helm, overhead repeaters and the two displays in the workshop. Leaving the workshop restores the original reactor texture used in avionics.

## Verification

```sh
npm test --prefix game
npm run controls --prefix game
SURVEY_RUN=1 node game/build.mjs --test dock-feed skim moon-lab atmosphere-orchard
BASIN=1 SABLE=1 node game/build.mjs --controls
SURVEY_RUN=1 SABLE=1 node game/build.mjs --test rings-entry rings-post registered brass-key
SURVEY_RUN=1 COMPASS=1 node game/build.mjs --test interior-lab interior-lounge interior-bay mess
SURVEY_RUN=1 CHECK_QUALITY=1 CHECK_FINITE=1 node game/build.mjs --test orbit-eva clerk inspector porter planter skim atmosphere-eva
```

The first command runs the unit and component tests serially. The second flies both expeditions with keyboard and click events against a simulated display. The third uses a real EGL renderer and the model, drawing only the requested inspection frames. Add `SABLE=1` to the controls or survey run to take the optional detour through the sorting room, complete the postal run and return to the lounge. The compass run records 60 frame hashes across four rooms and connecting spaces for visibility checks. The `BASIN=1` controls run challenges an expired writ, files Directive 14 and takes immediate payment. The browser route takes the private trace and delivers a sealed dossier. Use the same driver, seed and resolution when comparing them. The final run switches lens settings, checks the exposure at Estuary and records eye-level views in the exchange. The fuel scoop check scans the resolved HDR image for non-finite pixels before the glow pass. With `CHECK_FINITE=1` the test requires HDR and scans every captured frame. The native graphics driver is optional. Images and instrument layouts go under `renders/work/game`.

For an isolated browser check, install Python Playwright and its bundled Chromium in a test environment. The runner fulfils just the issued HTML and model requests from disk. No HTTP listener or existing browser profile is used.

```sh
python game/test/browser.py --basin-only --capture field
python game/test/browser.py --hearing --capture tribunal
python game/test/browser.py --post --basin --capture complete
python game/test/browser.py --capture checkout
python game/test/browser.py --voyage --capture expedition
python game/test/browser.py --resume expedition nacre --capture replay
python game/test/browser.py --resume expedition ring --post --capture post
```

The first command checks direct entry, field notes, crew selection, reload, narrow displays and the handoff to the bridge. The second checks the hearing, the narrow layout and delivery to Pelagos. The third plays the field expedition and the full voyage, including the hearing, the Whispers instruments, missing probe, postal detour and the petition after the return.

The short flight covers undocking preparations, a trade, a contract, the camera download, a real page reload and a walk aboard. A detached Web Audio analyser measures the final output in the isolated test page. The longer flight uses the same visible buttons, map directions and prompts as a pilot. Recorded leg files contain only the isolated test profile's browser storage. The replay example requires the longer flight to have reached Nacre. The last command resumes at the rings and takes the postal detour. Use `--post` without `--resume` to fly that entire route from Caldera.
