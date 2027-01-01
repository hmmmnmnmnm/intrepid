# Intrepid is read-only

Gersham owns the SC-07 implementation. Preserve the model, simulation, game, plans, art, viewer, controls, styles, Guide, camera picker, locations and generated files exactly as released. Apply implementation changes only by merging commits from [Gersham’s repository](https://github.com/gersham/intrepid). Keep all Vigilant features in the Vigilant directories, including changes made for parity between ships.

- The ship picker may select Intrepid, Vigilant or the formation. Keep it separate from Intrepid’s controls. Never hide, move, rename or restyle those controls to fit it. The deployed viewer may add only the two picker imports. Keep `viewer/interface/picker.js` unchanged. It controls cameras.
- Brief references to Vigilant and its taskforce role are welcome in mission and guide text. Preserve the original missions, guide layout and interactions.
- For a fleet build use Node 26, the installed viewer dependencies and a Git checkout containing the merged release. Run `node site/build.mjs` followed by `node site/check.mjs` from the repository root. Avoid exporting or regenerating Intrepid. Only the picker, approved references and their dependent cache keys belong in the published Intrepid pages.

## Verify a change

`node viewer/vigilant/guard.mjs` compares the working tree with the merged upstream commit pinned in `viewer/vigilant/intrepid.mjs`. Use `--cached` for the staged snapshot or `--commit <full SHA>` for a release. Run the site checks as well. They exercise both ship pickers and check that removing the picker leaves the original Intrepid controls intact.

Git hooks are local to a clone. To enable the staged check in another clone, copy the executable `viewer/vigilant/hooks/pre-commit` into the repository’s hooks directory as `pre-commit` and `pre-merge-commit`. Preserve any existing hooks by invoking the check from them.

## Merge a Gersham update

Verify the upstream URL, fetch and review the new commits, then merge the selected revision. Take Gersham’s exact implementation and generated assets. Update the pin only as part of that merge. Review the small fleet integration changes against the new release, rebuild, and compare the result with upstream before updating any reviewed checksums in `viewer/vigilant/guard.mjs`. Keep approvals specific to the reviewed content. Never relax a check to accept a local change to Intrepid.

## Vigilant systems after every refit

Every Vigilant modification requires a Shipboard Control System (SCS) review. Reconfigure SCS and its supervisory agent **Mother** in the same change wherever the ship, its equipment, operating limits or layout change. Follow the design and refit checklist in `viewer/vigilant/SCS.md` in the protected checkout.

Reconcile the exported geometry and tags with the service registry, control targets, valve and actuator travel, collision and pressure interlocks, local indicators, Bridge and Relief bridge displays, Systems panel and guide. Trace each affected command through the actual resulting state to every readout and audible effect. Check individual Bridge keys, dials, armrests, close-up views and local equipment audio on desktop and touch. Update the in-viewer operating manual alongside the hardware. Keep projections explicitly labelled and preserve real-time performance. Run the Vigilant tests against the new model, exercise changed controls in the viewer, compare frame timings and complete the Intrepid guard and site checks before release.
