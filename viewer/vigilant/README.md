# Vigilant R15

[Open the viewer](../../docs/viewer/vigilant/index.html#orbit) · [Find a service route](../../docs/viewer/vigilant/guide/service.html) · [Browse the gallery](../../docs/viewer/vigilant/guide/gallery.html) · [Open the mission briefing](../../docs/viewer/vigilant/guide/index.html)

## Loading and performance

The viewer preloads the original ship and fetches the terminal mesh and concrete texture on a landing visit. Publish the entire generated directory together. The portable build carries both ship models, the terminal mesh and concrete texture, and twelve regional images in its local script. Short-lived workers decode the ship and prepare surface maps. On capable desktops the sky worker prepares the five sky maps and per-world reflection panoramas. The build fits the service boards and stencils against the packed hull and stores their measured positions and axes inline. The viewer assembles them with live instruments and computes wear against the actual hull. Small devices and browsers without workers use the same generators locally. The viewer prepares click ranges in idle slices and resolves missing ranges on demand.

For a performance check, use a fresh browser context for each build and the same viewport and GPU. Measure first paint with the ship visible, the first visit and return to Command, D1 plan, section, lunar orbit, approach and the terminal. Include time until the terminal is complete. Compare idle CPU separately from frame intervals while dragging the camera. Confirm the default and high settings still draw the same feed and instrument detail.

## Shipboard Control System

Choose **Guide → Manuals** to read the operating procedures, [Vigilant Design Brief](../../docs/viewer/vigilant/guide/design.html), field guide, duty orders, watchbook, weapon systems, service index, gallery or A3 refit guide. **Systems → Manuals** opens the procedure for the active tab. Close the reader to return to the same watch. The simulation continues while you read.

Press **K** or choose **Systems**. Mother supervises the common bus, thermal limits, life support, service interlocks and EVA. The [operating guide and design plan](SCS.md) covers command paths, approximations, testing and the required review after every ship change.

- Sit at any main Bridge station and press **C** or choose **Controls**. Inspect the [Voice arm](../../docs/viewer/vigilant/index.html#seatCaptain?controls=voice), [Tactical arm](../../docs/viewer/vigilant/index.html#seatCaptain?controls=tactical) or [Helm throttle](../../docs/viewer/vigilant/index.html#seatPilot?controls=port). Click the left or right half of a knob to turn it one step. The cursor shows the direction. In close-up, tap either arrow or drag the knob. Use **Back to seat** or Escape to leave the close-up.
- At Command, select **Thrust** or press **T** for the [left armrest](../../docs/viewer/vigilant/index.html#seatCaptain?controls=thrust). The shortcuts work from the chair with panels closed. Press comma to reduce thrust, period to increase, **0** to coast and **Shift+T** to shut down or restart at idle. Command has priority for an increase until Coast. Under Relief, 07 holds the conn. STOP and reduced demand remain available. **Guide → 3D model** downloads the fitted armrest with a static 0.00 g coast indication.
- Press **N** for ship ambience. A stopped engine falls silent. Coast leaves it idling. The **Bridge** and **Sound** chapters in Manuals cover the controls and their effects.
- At **Drive lock**, click the stop pad or choose **Drive → Shut down engines**. Check the actual load and thrust at the Bridge. Mission endurance figures describe a separate plan.
- At **Port cabin ensuite**, click **FLUSH** or the basin tap. For the kitchen, choose **Crew → Galley** or **Mess**.
- At **EVA and rescue**, put on a suit, go to the orbital transfer lock and coast in Earth orbit. Seal and depressurize, open the outer hatch and jump out. Use **Return to lock**, close the hatch, then repressurize.

- Use **J → Safety** for a damaged route. A camera change leaves any recorded work party in place. The crew interlock, local tag custody and pressure rules still apply.
- Press **I** at a doorway outlined in amber. At crossings, look towards the leaf you intend to operate. The boarding lift is the apron lift. The paired fuel scoops are the methane collectors.
- Open the [design brief](../../docs/viewer/vigilant/guide/design.html) from Guide or Manuals. Its printable edition is [Vigilant-Design-Brief.pdf](../../docs/viewer/vigilant/guide/Vigilant-Design-Brief.pdf).

## Choosing a view

A fresh visit opens in orbit. Vigilant has its own copy of Intrepid’s grouped view list with escort shortcuts, search terms and numbered views. The category and position in the lower left follow the active view. Use the arrows, bracket keys or a swipe across the name to step through the gallery. **V** opens the index. **/** searches by number, room or task.

Choose **Location** to set the surroundings. Changing the camera keeps the selected sky. A view of deployed ground hardware takes you to Caldera 09, a transfer camera needs the station, and returning from the apron requires all six service covers proved shut. Inside the ship, changing Location keeps your seat or walking position. Orbit framing, section height and tank selection also carry over where the camera is compatible. An unqualified link such as `#ringplane` opens the original photograph’s sky. `#ringplane?env=earth` opens the same angle over Earth.

**J** opens Access. Search for the S3 landing pad to inspect its brake and downlock. **See outside** shows both struts and their shared foot. **Back to panel** restores the inspection. Service positions, alternate camera angles and transfer routes retain their direct links. When you arrive by one of these links, the arrows continue at the related gallery view.

The [Bridge](../../docs/viewer/vigilant/index.html#command) at 01-C09 combines flight control, navigation and combat operations. From port to starboard the five stations facing the window are Engineering, Sensors, the [captain’s chair](../../docs/viewer/vigilant/index.html#throne), Helm and Defence. Navigation faces aft beneath the common plot to starboard. The smaller [Relief bridge](../../docs/viewer/vigilant/index.html#backuphelm) at 01-P07 provides independent steering, thrust control, navigation, communications and close defence. Long-range release stays on the Bridge. Search **Jeffries tubes** in Views or the gallery for the plan, torch door, rail passage and tracker connection. Open **Access → Inspection** for all eight entrances. The service index lists the fittings reached through each one. The alternate spelling **Jefferies** also works. All 50 compartment names and numbers are indexed in Views and the gallery.

The [command station](../../docs/viewer/vigilant/index.html#seatCaptain) sits on the centreline at station 48.04. Its 1.50 × 1.44 m platform is centred at 47.82 and rises 280 mm in two steps. An 800 mm aisle separates each wing from the platform. Sensors and Helm sit 40 mm above the standard setting, Engineering and Defence 40 mm below it. Navigation sits at deck level at station 48.47, 2.46 m to starboard.

The 7.12 × 2.00 m forward display behaves like a window. Move across the Bridge or change seats to see the view from a different angle. Each desk carries a 2160 × 800 touchscreen with an active width of 883 mm and a dedicated touch strip. The pilot has a stick and throttle. The captain’s armrests carry thrust and voice on the left and tactical controls on the right.

On alert, Park and Adeyemi report separately to 07 and 08, via 01-P06. Isolating the landing prevents new arrivals. Both operators must acknowledge before the transfer. The [watch bill](../../docs/viewer/vigilant/guide/index.html#relief-order) covers the ten-person complement and the restricted watch of eight. The long-range release indicator follows Mission → Command. A hold, a transfer to the Relief bridge or a reduced crew precludes normal release. The exercise does not fire weapons.

## Escort refit

Ten crew in four cabins, six Bridge stations, two Relief bridge stations, 132 sleeves and 1,200 t of propellant in fourteen beds. The relief and rescue cabins and B6 liners replace the first five rows on each side. Two forward strips retain numbers 31 to 36. Use Mission → Endurance to test one plant down, a hot start, a reduced complement or a rescue. [Compare full-store speed gain and the braking bill](../../docs/viewer/vigilant/guide/duty.html#sprint). Emergency feed, local armour and life support figures are proposed design ratings.

## Red Watch

Vigilant wears a navy hull (`#23374D`), dark batteries (`#111F2C`), grey shoulder stripes (`#81909C`) and oxide-red recognition marks (`#AD4037`). Compare the [two ships in formation](../../docs/viewer/vigilant/index.html#escort). The Hammerfall sled keeps its gold centreline.

The [Blender paint pass](../../model/vigilant/red_watch.py) runs on the R15 assembly after the clearance work and before export and section cuts. Assign its return value to `meta['livery']`. For object-linked slots, export the object's assigned material in place of the shared mesh default. The Red Watch materials store linear RGB, metallic and roughness on the material and the Panel shader group. The viewer check compares the packed colors with the manifest and checks that the paint stays on Vigilant’s exterior.

## Ship Overview

Open [Ship Overview](../../docs/viewer/vigilant/index.html#orbit?panel=overview) from **Guide** or the shortcut above the view name in orbit, formation or the separated deck view. Compare the two hulls at the same scale, visit the picket bays, separate the decks and inspect Hammerfall. The panel stays beside exterior views on wide displays. Closing it keeps the selected view.

The four stops and their cameras are in `overview.js`. Append `panel=overview` to a view’s fragment parameters to share the panel with that view.

## Operate Vigilant

**M · Mission** opens Operations. Select a posture to set Intrepid’s station, command the equipment and choose an initial power load. These presets are exercises. Adjust the station and each fitting independently to try another arrangement.

| Posture | Intrepid | Pickets | Mounts and covers | Load |
| --- | --- | --- | --- | --- |
| Patrol | Solo | Aboard | Stowed | Watch |
| Escort | Starboard | Port out | Stowed | Watch |
| Screen | Port | Both out | Mounts trained | Defence |
| Intercept | Trailing | Both out | Mounts trained, forward pair open | Full |

**Operations** shares the moving equipment with **O · Doors**, the hull controls and **B** for all three magazine pairs. The counts show fully deployed pickets and exposed cells. A tagged mount or bank stays parked independently of its neighbours. Read the exception against the requested posture. Mission and the Defence TEST key debit the same four accessible rounds per successful drill. **Stow all for warp** recovers the sled and pickets, parks the mounts and closes the covers. Wait for travel to finish before selecting warp. The three Guardian beam samples use the recorded formation. Picket feeds and changes of station do not recalculate those bearings.

**Hammerfall** runs independently of posture. Deploy the sled, optionally simulate a discharge, recover it and confirm inspection to restore the bow shield. After a discharge, model a 48-hour recharge before redeploying. **Endurance** debits 14.4 TWh per recharge, up to seven in the shorter patrol’s 360 watch hours. It compares the 76-day independent patrol and 90-day joint exercise. Initial heat also gates the joint crossing. The load preview gives the momentary bus and cooling margins. After a simulated loss, replace the sled while landed or hard docked. A reset leaves it lost. Reset the exercise here to clear the ledger and stow the equipment. **Support** has the duty orders, flight, docking and surface views.

## Weapon systems

In **Guide** or **Mission → Operations → Weapons readiness**, choose **Weapon systems**. On weapon close-ups and cutaways the same shortcut appears above the view name. The panel follows the current fitting. Browse other systems without moving the camera, then choose a view to inspect it. The [illustrated guide](../../docs/viewer/vigilant/guide/weapons.html) links the plans, service routes and watch exercises.

Edit the R15 entries in `weapons.js`. The viewer panel and the chapter generated by `weapon-book.mjs` share those entries. The cover drill gives group power allocations. Hammerfall’s shield impact is a design concept. The escort film illustrates one encounter.

## Inspect the ship

**J · Access** opens a searchable directory of 50 compartments and 101 hull fittings. Enter a room number, equipment name, door, or service. The card shows the job, installed equipment or feeds, and route from the nearest ladder on that deck. The route assumes operable doors and a stowed lift. The small map puts the bow at left and port above.

- **Inspect** opens the room or the working face inside the hull. **Start at ladder** puts you at the beginning of the gold trace. Blue dots mark the ladders. The gold ring marks the destination.
- The [bed isolation aisle](../../docs/viewer/vigilant/index.html#seal?room=01-C04), [after crossing](../../docs/viewer/vigilant/index.html#afterCross?room=01-C05) and [starboard rescue cabin](../../docs/viewer/vigilant/index.html#dryStore?room=03-S09) have their own inspection positions. Use **J** to look up the adjoining compartments.
- Drag to look. Use **W A S D** to walk, **I** at a door and **E / Q** to ascend or descend at a ladder. The camera crouches automatically in a Jeffries tube. **R** returns to the start of the current view or route.
- In Access, **Decks** groups the three levels, sections and off-watch spaces. **Inspection** includes all eight Jeffries tubes, the feed and converter panels, service circuits, index and procedures. **V · Views** opens the same 160 views as the gallery, with 46 exterior scenes, 87 walk-throughs and 27 cutaways. Each of the 101 D2 panels also links directly to its equipment view.
- On the [briefing page](../../docs/index.html), use **Choose ship** or **Shift + V** to board either ship. The original **3D viewer** link still opens Intrepid SC-07.
- In either web viewer, use **Ships** or **Shift + V** to change vessels at a corresponding view when available. Choose **See both ships in formation** for the joint view. Open **Guide** or press **?** for the current ship’s briefing. It opens in a new tab so you keep your place in 3D. Each ship keeps its own sound preferences.

Station distances increase aft from the bow. The observer is the working position inside the ship. The hull reference locates the fitting itself, with height measured from the muzzle axis. Example links for B1P lead to the [route card](../../docs/viewer/vigilant/guide/service.html#svcB1P), [inspection point](../../docs/viewer/vigilant/index.html#svcB1P) and [start of the walk](../../docs/viewer/vigilant/index.html#svcB1P?from=svcB1P).

## Briefing and model limits

The [mission briefing](../../docs/viewer/vigilant/guide/index.html) links an independent courier search, a formation exercise, the film and an eight-station watch. The [duty book](../../docs/viewer/vigilant/guide/duty.html) gives the load assumptions. These assignments are companion fiction. The scout’s playable missions stay with Intrepid.

The briefing, duty book and watchbook are authored in `docs/viewer/vigilant/guide/`. Edit `watch.js` for the film cues, sampled geometry and exercises, and `ratings.js` for the reference calculations. The forward window, view astern, helm, Relief bridge repeater and navigation desk follow flight. Command and Defence share the track, authority, headcount, inventory, estimates and hold status. Engineering shows the selected load and initial heat. Sensors and defence follow the pickets, mounts and covers. The navigation diagram, service gauges and workshop diagrams remain references.

The walk renderer hides the outer shell. Separate tests on the assembled Blender model check the Jeffries tubes and aisles with the shell present. The dock panel moved to station 65.85 m, forward of the port strike panel. Both D1 bypasses clear an 840 mm wide, 2 m high probe on the straight run. The route checks cover one suited crew member with a 660 × 390 × 800 mm pack, 1.10 m turns and both spine seals closed. Open the crossing and bypass doors fully before transit. Their hold-open sensors include the rear corners of the pack. Each D2 Torch and Field corner has independent overhead shutters. The midship and aft feet land at stations 53.80 m and 75.75 m, clear of the lower R2 mounts even at unrestricted rotation. Their D2 controls remain at 62.00 m and 73.40 m respectively. The landing interlock still parks the mounts before the legs extend. These model checks address geometry only.

## Run locally

Use Node 26 and the [scout viewer dependencies](../../README.md#build-the-web-edition). Run these commands from the fleet repository root.

```sh
node site/build.mjs
node --test viewer/vigilant/*.test.mjs
node site/check.mjs
python3 -m http.server --bind 127.0.0.1 --directory docs 8786
```

[Open R15](http://127.0.0.1:8786/viewer/vigilant/index.html#orbit) · [Compare the hulls](http://127.0.0.1:8786/viewer/vigilant/index.html#alongside) · [Separate the decks](http://127.0.0.1:8786/viewer/vigilant/index.html#exploded)

For Vigilant alone, use `node viewer/vigilant/build.mjs`. Before checking or releasing the site, run `node site/build.mjs` to refresh the picker and its links. The [Intrepid guard](../../AGENTS.md) verifies the scout against the merged Gersham commit.

For a copy that opens directly from disk, run `node viewer/vigilant/build.mjs --portable=/absolute/path/to/new-folder`. Keep the resulting directory together. Open `viewer/vigilant/index.html` in that copy. The portable build includes both models as local scripts for browsers with file access restrictions. The hosted edition uses binary glTF.

## Viewer R18 and hull R15

The registration names the exported hull. The tab title and watch manual identify the viewer revision. Keep the same ship export and service tags when rebuilding the runtime fittings. The page includes the hardpoint schedule, cabinet positions, workers, optical effects and nearby sky assets. Host the versioned JPEG surveys beside the Vigilant viewer. The portable build embeds the same plates in its local data script.

Exercise the orbit, dock, moon, coast, gas giant, belt, rings, canyon, yard, deep space and warp views. Check the Earth's horizon from high orbit and the feed after changing locations. A slow response from a previous location must never displace a later selection. Check the orbit and the same view with a survey missing. A damaged survey should leave global coverage in place. Over Earth the global pass uses separate low cloud and ice layers. The Atlantic composite uses an estimated cloud height of 2.2 km. Both are visual approximations. The guide thumbnails and field photographs must come from the rendered viewer.

## Maintain the viewer

- `ship.json` and [Vigilant.glb](../../docs/viewer/vigilant/Vigilant.glb) come from one model export. Replace them together. `Formation.glb` is a lightweight exterior of Intrepid from refit `6e4645e` at native scale for two comparison views. The separate SC-07 viewer always loads the project's current Intrepid model.
- `fleet.js` and `fleet.css` provide the ship picker for both vessels. The site build adds the menu from `selector.mjs` to the published scout HTML. Intrepid’s standalone build stays independent. The briefing uses its own `choose.js` and `choose.css` in the published Vigilant directory. Vigilant imports Intrepid’s interface, environment and sound modules. Its build supplies `acoustics.js` for room identification in the sound mixer. `stage.js` handles the deck separation and sections. `finish.js` supplies the material and light treatments.
- `systems.js` models motion, isolation and passage. `routes.js` searches the deck clearances on a 5 cm grid. `inspection.js` identifies doors along each route. The live panel in `directory.js` and the printed diagrams draw from these same records.
- `mission.js` binds Operations, Endurance and Support to the viewer. `orders.js` holds the presets, station offsets and exercise state. `endurance.js` uses the guide’s ratings. `coverage.js` draws the sampled Guardian beam sectors.
- `terminology.js` applies display names to the paired export. Keep the view, compartment and gate IDs stable. The viewer and generated guides share search terms through `view-picker.js` and `inspection.js`.
- After refreshing the stills, run `node viewer/vigilant/design-brief.cjs` to check the responsive [Vigilant Design Brief](../../docs/viewer/vigilant/guide/design.html) and typeset its seven-page A4 PDF offline. Both books use the same Playwright setup.
- After building the site, run `node viewer/vigilant/refit-book.cjs` with Playwright and Chromium installed to rebuild the [field book](../../docs/viewer/vigilant/guide/Vigilant-refit.pdf) from the local plans, gallery, service index and stills. Set `CHROMIUM` to override the browser path.
- The [Command armrest](../../model/vigilant/captain_thrust.py) and [instrument artwork](../../model/vigilant/captain_thrust.png) belong to the Blender assembly. Fit the controller beside Voice in the chair frame. Preserve its UVs, add the returned `thrust` record to the console group before writing the manifest and call `embed` after the suit textures. Verify the downloadable model and live indications using the [SCS checklist](SCS.md).
- `views.js` combines the ship cameras, the studies in `stations.js` and the exported crew and equipment views. The build generates the gallery and service index from `gallery.mjs` and `service.mjs`.
- With the server running on port 8786 and Playwright installed, `node viewer/vigilant/plates.mjs` renders missing stills for the 160 public views, 151 additional studies, 101 inspection panels and three room details. To refresh specific frames append the stills directory and camera IDs. The detail IDs are `room01-C04`, `room01-C05` and `room03-S09`. Set `PLAYWRIGHT_PATH`, `CHROME_PATH` or `FLEET_URL` to override local defaults.
- Use `PORTRAIT=1` with `plates.mjs` for a 390 × 844 review. Use `ACCESS_EXTERIOR=1` for the 101 linked exterior angles. Supply a separate output directory as the first argument for each set, such as `ACCESS_EXTERIOR=1 PORTRAIT=1 node viewer/vigilant/plates.mjs /tmp/vigilant-outside-phone`. The standard desktop gallery uses 1440 × 810.
- `tour.js` defines one public sequence for the viewer and gallery, plus the parents of unlisted locations. `framing.js` contains camera retakes and narrow-screen variants. `lighting.js` ranks compartment fixtures and accounts for door positions. `hardware.js` frames fittings from surveyed points. After changing views, regenerate the affected stills and rebuild the site.
- `gear-clearance.test.mjs` checks the packed mesh independently of the controller. It requires 100 mm of horizontal clearance between the full reach of each lower R2 and B6 mount and every moving gear triangle at any extension.
- `check.mjs` checks the models, cameras, fittings, operating interlocks and guide links. It replays every indexed route with only the listed thresholds open and checks both ends of each tube run. It does not calculate structural loads or fluid flow.
