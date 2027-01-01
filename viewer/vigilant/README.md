# Vigilant R12

Open the [fleet viewer](../../docs/viewer/vigilant/index.html#orbit) through the local web server below. **Ships** or **Shift + V** swaps between Vigilant and Intrepid SC-07. The selector preserves corresponding views and compatible environments. Locks and equipment are initialised for the receiving ship.

## Run locally

Use the same Node and viewer dependencies as [the scout](../../README.md#build-the-web-edition). From the repository root, run the following commands with Node 26.

```sh
node site/build.mjs
node site/check.mjs
python3 -m http.server --bind 127.0.0.1 --directory docs 8786
```

[Open R12](http://127.0.0.1:8786/viewer/vigilant/index.html#orbit) · [Compare the hulls](http://127.0.0.1:8786/viewer/vigilant/index.html#alongside) · [Read the guide](http://127.0.0.1:8786/viewer/vigilant/guide/index.html) · [Browse all cameras](http://127.0.0.1:8786/viewer/vigilant/guide/gallery.html)

To make a copy for opening directly from disk, build the site first, then run `node viewer/vigilant/build.mjs --portable=/absolute/path/to/new-folder`. Keep the resulting directory together. Open `viewer/vigilant/index.html` in that copy. The portable build includes both model payloads as local scripts for browsers with file access restrictions. The hosted edition uses binary glTF.

## What to edit

- `fleet.js` and `fleet.css` provide the shared ship picker. Both ships use Intrepid’s interface, environment and sound modules.
- `views.js` defines the principal camera positions, imports the compartment, frame and deck studies in `stations.js` and includes the crew and service views exported in `ship.json`. The groups in that file match the [Vigilant model](../../docs/viewer/vigilant/Vigilant.glb). Replace them together. Formation.glb is a lighter exterior of Intrepid at native scale, used only for the two paired views.
- `systems.js` models travel, capture, isolation and safe passage. The guide describes the shared scoop, hose and cartridge procedures. The ventral station adapter uses SC-07 collar dimensions. Port reach, loads, seals and flow need yard acceptance.
- The [field guide](../../docs/viewer/vigilant/guide/index.html), plans, stills and models live with the static site. Edit the gallery template in `gallery.mjs`. With the site running on port 8786 and Playwright installed, `node viewer/vigilant/plates.mjs` fills in missing stills. To refresh specific frames, supply the stills directory and camera IDs as arguments. Set PLAYWRIGHT_PATH and CHROME_PATH to use external installations.
- `check.mjs` runs under the site checker. It checks the two glTF containers, motion groups, routes, operating interlocks and guide links. It does not simulate loads or fluid flow.
