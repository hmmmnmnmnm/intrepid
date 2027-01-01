# Vigilant R13

[Open the viewer](../../docs/viewer/vigilant/index.html#orbit) · [Find a service route](../../docs/viewer/vigilant/guide/service.html) · [Browse 289 cameras](../../docs/viewer/vigilant/guide/gallery.html) · [Open the mission briefing](../../docs/viewer/vigilant/guide/index.html)

## Inspect the ship

**J · Access** opens a searchable directory of 46 compartments and 101 hull fittings. Enter a room number, equipment name, door, or service. The card shows the job, installed equipment or feeds, and route from the nearest ladder on that deck. The route assumes operable doors and a stowed lift. The small map puts the bow at left and port above.

- **Inspect** opens the room or the working face inside the hull. **Start at ladder** puts you at the beginning of the gold trace. Blue dots mark the ladders. The gold ring marks the destination.
- The [bed isolation aisle](../../docs/viewer/vigilant/index.html#seal?room=01-C04) and [after crossing](../../docs/viewer/vigilant/index.html#afterCross?room=01-C05) have their own inspection positions. The survey views on either side remain available in **V**.
- Drag to look. Use **W A S D** to walk, **I** at a door and **E / Q** to ascend or descend at a ladder. The camera crouches automatically in a tube. **R** returns to the start of the current view or route.
- **V · Views** includes all the working positions, the tube thresholds and the deck sections. **M · Mission** lists the network views. Weapon and magazine controls demonstrate inspection poses and cover travel. They cannot fire.
- On the [briefing page](../../docs/index.html), use **Choose ship** or **Shift + V** to board either ship. The original **3D viewer** link still opens Intrepid SC-07.
- In either web viewer, use **Ships** or **Shift + V** to change vessels at a corresponding view when available. The same menu links to formation and the Vigilant briefing. Each ship keeps its own sound preferences.

Station distances increase aft from the bow. The observer is the working position inside the ship. The hull reference locates the fitting itself, with height measured from the muzzle axis. Example links for B1P lead to the [route card](../../docs/viewer/vigilant/guide/service.html#svcB1P), [inspection point](../../docs/viewer/vigilant/index.html#svcB1P) and [start of the walk](../../docs/viewer/vigilant/index.html#svcB1P?from=svcB1P).

## Briefing and model limits

The [mission briefing](../../docs/viewer/vigilant/guide/index.html) links an independent courier search, a formation exercise, the film and an eight-station watch. The [duty book](../../docs/viewer/vigilant/guide/duty.html) gives the load assumptions. These assignments are companion fiction. The scout’s playable missions stay with Intrepid.

The briefing, duty book and watchbook are authored in `docs/viewer/vigilant/guide/`. Edit `watch.js` for the film cues, sampled geometry and exercises, and `ratings.js` for the reference calculations. The watch panoramas respond to flight. The desk instruments show fixed examples.

Walk mode hides exterior geometry. The route checks describe the interior in that configuration. An assembled-hull review found exterior surfaces crossing service runs, the dock and port strike inspection panels overlapping, and some moving parts intersecting fixed lines. Review the physical clearances in the source model before treating a route as a maintenance instruction.

## Run locally

Use Node 26 and the [scout viewer dependencies](../../README.md#build-the-web-edition). Run these commands from the fleet repository root.

```sh
node site/build.mjs
node site/check.mjs
python3 -m http.server --bind 127.0.0.1 --directory docs 8786
```

[Open R13](http://127.0.0.1:8786/viewer/vigilant/index.html#orbit) · [Compare the hulls](http://127.0.0.1:8786/viewer/vigilant/index.html#alongside) · [Separate the decks](http://127.0.0.1:8786/viewer/vigilant/index.html#exploded)

For a copy that opens directly from disk, build the site first, then run `node viewer/vigilant/build.mjs --portable=/absolute/path/to/new-folder`. Keep the resulting directory together. Open `viewer/vigilant/index.html` in that copy. The portable build includes both models as local scripts for browsers with file access restrictions. The hosted edition uses binary glTF.

## Maintain the viewer

- `ship.json` and [Vigilant.glb](../../docs/viewer/vigilant/Vigilant.glb) come from one model export. Replace them together. `Formation.glb` is a lightweight exterior of Intrepid from refit `6e4645e` at native scale for two comparison views. The separate SC-07 viewer always loads the project's current Intrepid model.
- `fleet.js` and `fleet.css` provide the ship picker for both vessels. The site build adds the menu from `selector.mjs` to the published scout HTML. Intrepid’s standalone build stays independent. The briefing uses its own `choose.js` and `choose.css` in the published Vigilant directory. Vigilant imports Intrepid’s interface, environment and sound modules. Its build supplies `acoustics.js` for room identification in the sound mixer. `stage.js` handles the deck separation and sections. `finish.js` supplies the material and light treatments.
- `systems.js` models motion, isolation and passage. `routes.js` searches the deck clearances on a 5 cm grid. `inspection.js` identifies doors along each route. The live panel in `directory.js` and the printed diagrams draw from these same records.
- `views.js` combines the ship cameras, the studies in `stations.js` and the exported crew and equipment views. The build generates the gallery and service index from `gallery.mjs` and `service.mjs`.
- With the server running on port 8786 and Playwright installed, `node viewer/vigilant/plates.mjs` renders missing stills for the 289 gallery views and two room details. To refresh specific frames append the stills directory and camera IDs. The two detail IDs are `room01-C04` and `room01-C05`. Set `PLAYWRIGHT_PATH`, `CHROME_PATH` or `FLEET_URL` to override local defaults.
- `check.mjs` checks the models, cameras, fittings, operating interlocks and guide links. It replays every indexed route with only the listed thresholds open and checks both ends of each tube run. It does not calculate structural loads or fluid flow.
