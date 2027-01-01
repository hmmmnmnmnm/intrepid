# Intrepid · Credits and rights

The vessel, interior fittings, vehicle, instruments, plans, mission narrative and images were created for Intrepid SC-07. No licence is granted here for original project material. Third-party components retain their own terms.

## Surface party

- The ground crew and EVA lockers share a field adaptation of Grab3D’s [Astronaut in Spacesuit](https://grab3d.com/models/characters/astronaut-in-spacesuit/), released under [CC0](https://grab3d.com/license/). The [rigged original](https://grab3d.com/dl/astronaut-in-spacesuit-rigged/astronaut-in-spacesuit-rigged.glb) was remeshed at two resolutions by [the suit converter](cinema/fit_crew.py). The poses, wearable identification plates, loading terminal and charging cradles were fitted for SC-07.

## Cartography and materials

- [Earth Day Map and Earth Clouds, Solar System Scope](https://www.solarsystemscope.com/textures/) are used under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). The Earth shader adapts their colour, relief, lighting, atmosphere and cloud layers. The viewer uses resampled maps. The two silent onboard display loops and orbital illustrations show these adaptations.
- [Poly Haven](https://polyhaven.com/license) supplies CC0 light probes and scans. The sets are Kloofendal 48d Partly Cloudy Puresky, Quarry 02, Sunset in the Chalk Quarry, Rocky Terrain 02, Hangar Concrete Floor, Metal Plate, Brown Leather and Wood Table 001.
- [ambientCG](https://docs.ambientcg.com/license/) supplies CC0 metal and wear maps from Metal050B, Metal054A, SurfaceImperfections008 and SurfaceImperfections015.
- [The texture manifest](model/assets/textures.json) identifies the files used by the native renderer. The web edition embeds or packages the reduced material and display assets it needs.

## Flight record

- Order 41 adapts the Tern Basin adventure, field tests, crew and ship intelligence from *Intrepid 2149*, Core Rulebook, Edition 0.3. The four portraits, survey team, satellite mosaic, Camp East, frontier council and freeport plates come from the same project. The field recorder and the continuing mysteries aboard SC-07 were written for *Dead Reckoning*.

- The eight action plates in the [flight log](docs/index.html#gallery) were composed with Curds and OpenAI image-to-image tools from views of Intrepid. The scale drawings and interactive ship provide the reference geometry.
- The [mission trailer](docs/films/Intrepid-trailer.mp4) is supplied in two resolutions with English captions. The walkthrough mixes ship, machinery and environmental sounds drawn from the original Intrepid film effects.

## Type and software

- Barlow and Barlow Condensed © 2017 The Barlow Project Authors. [Project](https://github.com/jpt/barlow) · [SIL Open Font License 1.1](docs/fonts/OFL.txt).
- Three.js © 2010–2026 three.js authors and meshoptimizer © 2016–2026 Arseny Kapoulkine. The MIT licence texts are included [with the source](viewer/LICENSES.txt), [beside the web viewer](docs/viewer/LICENSES.txt) and in the script bundle.
- Procedural modelling and still rendering use Blender and Cycles. Dependencies for rebuilding are listed in the [Python requirements](requirements.txt) and [Node lockfile](viewer/package-lock.json).
