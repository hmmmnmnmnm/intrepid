import ship from '../ship.json' with { type: 'json' }
const {jump:jumpDrive,power:plants}=ship.systems
import { orbits, portProbes, starboardProbes, services } from './control/mission.js'
import { shafts } from './control/tubes.js'
import { cabinPresets } from './control/cabins.js'
import { tankPresets } from './tanks.js'
// Viewer coordinates [starboard, height, aft]. Lens angles here are VERTICAL.
const presets = []
const view = (group, mode) => (id, title, eye, target, fov, note, options) =>
  presets.push({ id, title, group, mode, eye, target, fov, note, ...options })
const orbit = view('Flight', 'orbit')
const deck = view('Sections', 'cutaway')
const live = view('Crew deck', 'walk')
const tech = view('Systems', 'walk')
const cargo = view('Vehicle deck', 'walk')
orbit('orbit','Port bow', [-64,51,-37], [0,1.12,39.1], 29.99, 'The blue gunmetal skin follows the pressure hull. Mustard bands fold over the leading edges of the cranked wings.')
orbit('stern','Plasma torches', [-34.1,15.68,124.8], [0,1.1,59.3], 32.7, 'Four horizontal vanes cross each 100 MN torch exhaust. The pair can deliver 200 MN, throttling back as the ship lightens to keep acceleration at or below 10 g.')
// Pivot at the flat end of the nozzle transition so a close orbit clears the fins.
const outlet = [-(ship.engine.offset+ship.engine.exitInset/2),1.25,ship.engine.throat+ship.engine.nozzle-1.38]
orbit('exhaust','Exhaust vanes',[-23.9,8.59,87.4],outlet,33.2,'The four vanes sit 3 m aft of the wing. Follow the heat shield forward to the fixed section of the torch.')
orbit('sternmark','Stern nameplate',[-3.26,4.986,94.02],[0,4.543,85.87],25.7,'The recessed nameplate sits between the aft position lamps on the short transom.')
orbit('transom','Tail profile', [-38.17,2.94,91.32], [0,5.82,73.6], 33.94, 'One straight slope runs from the top of the raised ramp to the transom, 6.5 m aft. The freight hatches sit to either side.')
orbit('stabilizers','Aft stabilizers', [-27.85,15.473,100.1],[0,6.3,72.69],31.5, 'Two straight-edged fins cant outwards 32 degrees above the aft deck. Mustard stripes mark their clipped tips.')
orbit('registry','Port registry', [-29.6,8.1,8.3], [-3.63,1.41,29.8], 29.4, 'The hull carries the SC-07 survey registration. A sealed docking collar sits just aft of the bridge.')
orbit('foredeck','Foredeck turret',[-7.42,9.26,9.02],[0,5.45,16.38],30.3,'The twin rails rest at a 2° rake. The casing rises 0.88 m above its bearing. Use Turret to compare the bare deck.',{turret:true})
orbit('intake','Fuel scoops',[-23.42,3.76,39.58],[-12.89,1.27,48.29],25.1,'Six shutters per wing retract in atmosphere. During collection, hydrogen from the scoops or from cracking methane can feed the torches directly. The ship stores no hydrogen.')
orbit('wing','Wingtip optics', [-26.78,4.264,53.471], [-20.226,1.63,63.526], 27.6, 'The emitter is inset into a faceted shroud at the tip. Its two outer faces follow the same angle as the fins.')
orbit('wingline','Outer wing', [-39.8,16.2,85.4], [-11.4,2.75,60.75], 35.2, 'Outboard of each torch, the wing tapers to a thin trailing edge. Drag towards the bow to follow the recessed scoop along the leading edge.')
orbit('wingroot','Wing root',[-12.06,12.27,53.52],[-8.24,4.39,60.76],30.6,'Three insulated lines run under the narrow plates between the engine and the port rail. The plates come off from above for service.')
orbit('winghead','Head-on profile', [0,7.58,-45], [0,.88,52], 20.45, 'Flat panels run from the chisel nose to each wing root. The emitter shrouds span 45.61 m from tip to tip.')
orbit('bays','Mission deck',[16.618,22.944,70.453],[0,5.25,65.008],41.2,'Three matching sockets each take a 36-cell missile pack or a survey cartridge. One metre of flat deck separates them. Change any bay in Mission.',{framing:1.28})
orbit('baya','Bay A covers',[2.74,10.32,44.09],[.15,6.17,56.2],31,'All three packs lie flush in one level deck. One gentle slope carries the three machinery hatches up to it.',{focus:'lid1'})
orbit('magazine','Launch magazines',[-13.176,25.972,70.513],[0,5.917,64.713],43.2,'The fore and aft packs carry 72 cells under eight covers, either side of the survey cartridge. Select a cover to move it independently.',{framing:1.3})
orbit('payload','Survey cartridge',[4.157,13.698,71.384],[0,6.04,65.2],36.3,'A sensor cartridge fits the middle bay on the same supports as a missile pack. Mission lets you switch each bay independently.',{packs:{A:'missiles',B:'survey',C:'missiles'},framing:1.3})
orbit('overhaul','Machinery access',[6.51,12.353,56.3],[.025,5.794,49.51],35,'The centre hatch sits directly above the jump drive. The two smaller openings serve the port and starboard power plants.',{focus:'driveHatch'})
orbit('overhaulopen','Open service deck',[4.635,14.39,54.491],[.15,6.432,49.028],51.5,'Three sealed access plates clear the machinery below. Select a plate to close it.',{focus:'driveHatch',preview:services})
orbit('orbitalrack','Bow launch hatches',[-25.673,10.736,-4.66],[-3.291,2.496,10.286],34.6,'Six flush doors follow the upper bow. Survey probes lie flat above medical, the lab and the lounge. Select a hatch to deploy one.',{focus:'orb1'})
orbit('orbitalout','Port launch',[-16.95,7.67,2.76],[-4.782,3.146,9.239],36.7,'The port shutters slide aft and the three probes launch horizontally. Their optics turn outboard once clear.',{preview:portProbes,focus:'orb1'})
orbit('orbitalprobe','Starboard probes',[15.77,7.103,2.928],[6.042,3.125,8.95],37.7,'Probes 02, 04 and 06 leave from the starboard shoulder. Each craft takes up two cubic metres above the cabin ceiling.',{preview:starboardProbes,focus:'orb4'})
orbit('probeclose','Survey probe 02',[9.97,4.12,6.79],[6.345,3.176,5.812],31.5,'The starboard probe has turned its optics outward. Close its hatch to follow it back into the forward tray.',{preview:['orb2'],focus:'orb2'})
orbit('orbitalpair','Both banks',[-.012,17.9,-14.45],[0,2.16,5.57],38.5,'Six probes clear the bow in three opposed pairs. The centreline optics stay clear of their paths.',{preview:orbits,focus:'orb1',framing:1.5})
orbit('bellyseal','Pod shield',[-3.674,-8.207,29.444],[0,-2.552,34.144],34.7,'The pod shield continues the lower hull behind the nose gear. It leaves with the pressure shell.',{focus:'separate'})
orbit('eject','Pod separation',[11.974,-9.775,21.591],[.002,-5.316,34.521],36.6,'Reversible separation preview. Both halves of the escape trunk seal before the six-seat capsule clears the keel.',{focus:'separate',preview:['separate']})
orbit('capsule','Rescue capsule',[5.89,-4.683,27.431],[0,-7.49,34.505],31.8,'The upper lid, pressure shell, seating and thermal shield travel together.',{focus:'separate',preview:['separate']})
orbit('bow','Chisel nose', [-6.98,3.94,-11.31], [-.48,1.39,-.07], 31.6, 'The creases in the foredeck run straight into a narrow vertical face. The optical cluster and two sensor tiles sit between the cheek plates.')
orbit('ventral','Underside', [66,-38,-24], [0,1.1,38.1], 34.9, 'The main skids fold inward under engineering. The nose gear swings forward ahead of the escape pod.')
const pad = view('Landed', 'orbit')
pad('surface','Survey berth',[-48,11.08,-25.74], [0,0.37,30.7], 33.13, 'Intrepid rides on two main skids and a nose skid. The outboard struts pivot in from their wells below engineering.')
pad('rescuelid','Dorsal lift doors',[1.553,8.478,32.453],[0,5.112,29.775],26.4,'The two weather doors lift off their seats and part over the bridge junction. Press L to run the lift at the berth.')
pad('guardclosed','Wing closures',[19.336,5.012,60.525],[16.604,3.203,64.201],28.6,'Paired covers close flush with the cambered wing surface in flight.',{focus:'guard'})
pad('guardtop','Upper wing post',[19.615,5.347,60.622],[16.603,3.493,64.301],31,'The two upper mounts unfold from recessed wing bays. The mustard stripe continues across the closed shutters.',{preview:['guard'],focus:'guard'})
pad('guardlow','Lower wing post',[-20.496,-2.259,58.116],[-16.625,-.49,61.645],40.4,'Two more mounts lower beneath the wings. All four retract when the ship leaves the ground.',{preview:['guard'],focus:'guard'})
pad('quadrack','Atmospheric bay',[-3.19,8.681,28.643],[0,4.89,24.329],33,'One flush hatch serves a magazine of eight short-range survey quadcopters.',{focus:'quad'})
pad('quadout','Quadcopter release',[-5.07,11.81,30.31],[0,6.622,24.1],51,'Eight quadcopters spread above the foredeck. Return them to the single shared magazine in Mission.',{preview:['quad'],focus:'quad'})
pad('quadflight','Scout quadcopter',[1.713,8.619,19.404],[1.4,7.843,21.991],26.7,'One of eight atmospheric scouts ahead of the foredeck.',{preview:['quad'],focus:'quad'})
pad('gearrock','Main tread test',[11.85,-3.74,52.67],[6.8,-4.12,57.3],43,'The blocks sit at different heights and angles. Follow the lower edge across the fault line.',{rough:true,framing:1.16})
pad('noserock','Nose tread test',[-5.34,-3.79,26.23],[0,-4.091,31.5],40.9,'The nose shoe settles on its own rock bed while the strut stays vertical.',{rough:true,framing:1.2})
pad('nosepad','Nose gear',[-6.78,-3.79,24.77],[0,-3.53,31.5],33.5,'The rigid nose leg swings aft onto a 5.37 by 5.58 metre shoe. The tread stays level as the shoe retracts.')
pad('keel','Lift closure',[-3.41,-3.739,-2.29],[0,-1.411,1.97],34.1,'The armoured base sits flush with the nose. Use Lift to watch the car pick up the base and descend to the apron.')
pad('apronkeel','Forward keel',[2.135,-3.798,7.62],[.15,-1.45,4.73],49.5,'From the apron, look forward beneath the lift. This plating encloses the service trays between the lift well and the nose gear. Press L to lower the airlock.')
pad('boarding','Boarding lift',[-4.863,-3.096,-6.03],[.11,-2.648,2.178],36.6,'Use Lift or L to watch the two sleeves telescope over the guides. The step extends once the car is clear of the hull.')
pad('sleeves','Lift collar',[-3.94,-3.395,-2.33],[0,-2.08,2.01],35,'Two overlapping steel sleeves close the gap above the cabin. Press L to watch them nest as the lift rises.')
pad('apron','Ramp floodlights',[-6.432,-2.823,92.427],[-0.997,-1.318,76.13],33.6,'The lower ramp swings down under the fixed overhang. Paired floods cover the ramp and both sides of the marshalling area.',{walkTo:'walkout'})
pad('groundcrew','Load inspector',[1.535,-3.736,83.52],[4.06,-4.04,83.45],48.5,'Starboard of the ramp, the load inspector checks the manifest on a sealed terminal. Look for the survey suit number on the chest and the life-support pack.',{walkTo:'walkout'})
pad('rampfoot','Ramp foot',[7.11,-3.415,83.83],[1.14,-4.32,81.71],33.2,'The plate extends 674 mm past the ramp, leaving 4 mm above the level apron. Press T to stow it and raise the ramp. Choose Walk to follow the carrier route.',{walkTo:'walkout'})
pad('hatches','Freight hatches',[0,.98,99.49],[0,.79,80.9],43.4,'Each freight bay opens independently of the ramp. Use C to swing both doors sideways and clear the crane rails.',{framing:1.45,walkTo:'receiving'})
pad('canisters','Diamond rod ports',[.507,-3.787,51.483],[1.34,-3.131,51.075],65,'Press I for the starboard cartridge or select either port from Doors. Each cartridge holds a '+plants.rodKgEach+' kg synthetic diamond rod. The cut end sits inside the locking ring.')
pad('refuel','Ground refuelling',[3.785,-3.79,43.944],[4.761,-2.807,43.7],58.6,'Press I to reveal the starboard socket for torch water. The port socket takes dry carbon pellets. The two ports farther aft take diamond rods. Use Doors for either side. Both keyed connectors seal in flight.')
pad('gear','Main landing gear',[12.41,-3.79,51.69],[6.8,-3.49,57.3],40.12,'The main legs pivot from the outer edges of the wells below the workshop. The 7.80 m shoes have hinged wings that stay level while the centre sections fold inward.',{framing:1.11})
view('Landed','cutaway')('loadingplan','Loading plan',[-2.637,21.742,70.67],[0,-.84,70.68],46.9,'Four containers ride in each side hold with the APC. Use Mission to clear the deck or load all 24 containers.',{walkTo:'receiving',framing:1.44,section:3.07,load:'apc'})
pad('hoists','Stern cargo transfer',[-6.42,3.03,105.31],[0,.28,80.31],41.3,'The two side hoists reach over the apron. A level carrier takes the centre loads up the ramp under the fixed brow.',{handling:true,framing:1.31,portrait:{eye:[-3.48,2.81,99.35],framing:1.1}})
view('Landed','cutaway')('gantry','Crane movements',[-8.6,27.41,80.31],[0,1.12,74.1],52,'The centre bridge fills the forward row first. Watch the slings hold the last upper box clear while the carrier seats the lower one.',{handling:true,framing:1.4,section:4.05,walkTo:'stairs'})
const aboard = view('Landed', 'walk')
aboard('ride','Ride the lift',[0,1.59,2.272],[.29,1.218,-.59],72,'Tap the lit button on the right or press L. Face the opening to its left and walk onto the apron. Return to the cabin to go back up.')
aboard('liftbutton','Lift controls',[-.046,1.55,2.042],[.94,1.31,1.433],51,'Tap PUSH to ride. The lit arrow shows the next destination. Amber bars indicate that the lift is moving.')
aboard('crest','Ramp crest',[-2.64,-1.48,73.98],[.12,-2.58,75.39],54.2,'The tread follows a 3 m radius across the hinge. Check that the plate at the far end has settled on a level apron before releasing the carrier.')
aboard('walkout','Walk down the ramp',[-0.284,-0.906,73.57],[0.1,-2.131,79.65],67,'Walk down the ramp to the apron. You can return by the fore lift or climb back into the vehicle bay. T operates the ramp from clear ground.')
aboard('receiving','Inside the freight hatch',[7.11,-.895,74.31],[7.06,-1.053,81.04],61.4,'Press C to cycle the two hatches. The loading sill sits 2.5 m above the apron. Use the centre ramp to walk off the ship.',{load:'apc'})
deck('deckplan','Full deck', [0,109,41.61], [0,1.26,41.61], 54.44, 'Bow up. Move the cut down to see the lower vehicle deck, or lift it to see the machinery above the crew.')
deck('stowage','Freight stowage',[-5.1,19.7,73.66],[0,-.32,69.94],56,'Full stowage is 24 TEU. Six containers ride in each side hold and twelve take the carrier’s place in the centre bay.',{load:'freight',walkTo:'stairs',section:3.07,framing:1.35})
deck('section','Oblique section', [-70.6,61.2,29.36], [0,0.95,40.83], 36.37, 'Orbit the open hull and raise the section plane to reveal the twin plants and the jump drive.')
deck('habitation','Living spaces', [-10.5,18.3,13.37], [0,1.03,15.44], 50.1, 'The mess joins the cabins to the science passage. The lift is in the nose.')
deck('quarters','Cabin plan',[-3.18,20.19,22.34],[0,.37,22.46],45.1,'Press U to lower the guest bunks. Three crew cabins have private washrooms. Guests use the shared head. Choose Walk to step inside the office.',{ fitting:'bunks',walkTo:'guest',framing:1.06 })
deck('commandplan','Bridge plan',[-.86,14.6,38.74],[0,.39,34.481],42.2,'Two lowered workstations face the curved screen. Press U to lower the four forward-facing seats on the aft wall.',{ fitting:'bridgeSeats',walkTo:'command',framing:1.24 })
deck('plant','Machinery deck', [-13.2,17.3,51.8], [0,1.36,48.12], 48.2, 'The two '+plants.maxGWEach+' GW matter converters feed a common '+(plants.plants*plants.maxGWEach)+' GW bus. Each advances one '+plants.rodKgEach+' kg diamond rod into its field. Graphite and water provide reaction mass for the torches.')
deck('torchplan','Torch service plan',[9.314,8.3,56.87],[7.81,1.22,56.33],42.6,'The inboard tanks stop on either side of each access room. Follow the passage through S4 to the actual torch casing.',{section:1.875,walkTo:'torchS'})
deck('probeplan','Survey attic',[-2.41,18.05,9.4],[0,3.11,9.4],40.5,'The bow points left. Three probes per side rest above the sealed cabin ceilings. Select a probe to watch it leave the tray.',{section:3.705,walkTo:'lab',framing:1.33,focus:'orb1'})
deck('tubeplan','Jeffries tube plan',[0,23.5,47],[0,3.43,46.3],52,'The four ladder shafts connect the crew deck to two grated service networks. The crossovers meet above and below avionics.',{section:3.75,walkTo:'overhead'})
deck('shopplan','Workshop plan',[-.78,12.25,53.429],[0,.24,57.811],44.25,'Press U to lower the two crash seats beside the observation windows. The stairs run across the bay just aft of the glass.',{ fitting:'shopSeats',walkTo:'auxseat',framing:1.22 })
deck('bayplan','Bay and cargo plan',[-4.195,22.314,67.76],[0,-1.16,67.899],45.7,'The APC travels with eight 20-foot containers. Two stacks sit forward of each hold doorway, leaving the aft stations open.',{load:'apc',walkTo:'crossstairs',framing:1.38,section:3.07})
presets.push(...tankPresets)
live('bridge','Bridge',[0,1.664,35.035],[0,1.15,30.909],66,'The helm and operations desks sit in recessed wells beneath a single wraparound display. The captain has a raised station on the centreline.')
live('command','Command deck',[2.72,1.63,37.135],[-1.07,1.13,34.74],72,'Four forward-facing jump seats fold against the aft bulkhead behind the captain. Press U to deploy them.')
live('jumpseats','Aft jump seats',[.078,1.71,34.51],[.012,1.065,37.95],67,'Four seats fold against the back wall and face forward. Press U to deploy them, then approach a seat to sit down.')
live('consoles','Watch stations',[-1.09,1.72,37.639],[.22,1.02,31.767],67,'From the command couch, read the flight plot between the navigation fix and the freight board. Press U to unfold the four seats behind you.')
live('helm','At the helm',[-1.07,1.413,33.93],[-2.127,1.012,32.071],63,'The amber wing marks level flight. Take the helm and bank with Q or E to see the horizon turn. The operations desk opposite tracks both reactors.')
live('junction','Cross passage',[4.55,1.52,29.775],[-3,1.32,29.775],61,'The roof lift sits between the two maintenance robot bays. Stand on its yellow ring and press L.')
live('rescue','Roof lift',[0,1.54,29.775],[0,2.77,28.81],74,'Press L to ride through the attic airlock. The inner gate seals before the roof opens. Return to the centre of the yellow ring and press L to descend.')
live('lounge','Crew lounge', [-.42,1.51,10.98], [2.245,1.29,14.13], 65.8, 'The starboard lounge looks out over the wing through a wide camera display. The dining table is across the aisle.')
live('nameplate','Lounge nameplate',[1.981,1.565,14.274],[4.444,1.532,14.731],29.1,'Raised metal lettering and a compass rose mark Intrepid’s starboard lounge wall.')
live('mess','Mess table', [-.68,1.494,15.01], [-2.57,1.127,12.176], 61.5, 'Six seats lock to deck rails. The provisions counter and galley leave the forward passage clear.')
live('galley','Galley',[1.57,1.57,14.398],[2.427,1.203,10.472],61,'The sideboard divides the smaller lounge from the aisle. Look back past the settee for the wing camera.')
presets.push(...cabinPresets)
live('med','Medical bay', [-1.285,1.459,8.87], [-2.72,.96,6.67], 58, 'The autodoctor’s scanner and twin instruments park at the head of the cradle, leaving the transfer side open.')
live('lab','Survey laboratory', [1.283,1.53,8.748], [2.115,1.209,5.836], 66, 'The lab shares the short passage between the lift and the crew mess.')
live('lift','Surface lift', [0,1.59,4.45], [0,1.098,1.31], 72.5, 'The pressure car descends through the hull on two guides. A retractable step bridges the last 20 cm to the ground.')
live('sealed','Port bridge door',[-1.299,1.5,34.297],[-3.798,1.14,34.08],56.8,'Use the local panel or open Doors with O. The commander can leave the bridge through either side passage.')
live('rescuedeck','Bridge floor hatch',[-.63,1.675,35.407],[0,.014,34.454],55.1,'The two leaves beneath the command aisle mark the way to the rescue capsule.',{focus:'podHatch'})
live('rescueopen','Escape trunk',[.29,1.565,35.277],[0,-.441,34.446],60,'Both sets of seals slide away. Choose Inside pod in Mission to board.',{preview:['podHatch'],focus:'podHatch'})
live('lifeboat','Inside pod',[-.014,-.869,35.574],[.052,-1.293,34.186],78.6,'Two rows of three crash couches face one another under the bridge. Sit with X. Mission returns you to the bridge.',{pod:true,focus:'podHatch'})
tech('airlock','Port EVA room',[-5.939,1.543,36.497],[-7.153,1.21,40.036],66.2,'Suit racks and weapons lockers line the walls. The forward hatch leads to the docking lock.')
tech('suits','Starboard suit racks',[5.812,1.612,38.98],[7.258,1.429,40.402],59,'Survey suits 05–08 hang from the starboard rack. Each chest unit connects to a purge line. The inboard exit opens into the long passage.')
tech('lockers','Weapon lockers',[5.89,1.383,38.458],[7.109,1.304,37.357],70,'Both EVA rooms hold three lockable weapon cabinets beside the suit racks.')
tech('docking','Docking chamber',[5.791,1.41,35.388],[7.218,1.18,33.996],67.4,'The docking plugs line up with the bridge doors. Seal both inner hatches before releasing the outer plug.')
tech('core','Avionics',[-3.234,1.355,40.208],[2.374,1.166,40.19],64.9,'Staggered status lights mark rack activity on both sides of the avionics aisle.')
tech('containment','Isolation bulkhead',[-4.529,1.395,39.734],[-4.501,1.127,41.46],64.6,'Amber chevrons mark the doors that retract overhead. The sign on each side names the space beyond.')
tech('grating','Between the plants',[.087,1.426,48.815],[-.04,-.057,50.481],63.8,'Open steel grating spans the pipe trench. Walk aft between the two plant jackets.')
tech('store','Port robot bay',[-5.738,1.48,29.655],[-6.709,1.23,30.97],77,'Patch and Tally recharge in P1. Look for a replacement shin guard on Patch and a weld on Tally. Four D8 crawlers occupy the forward shelves.')
tech('stores','Starboard robot bay',[5.791,1.451,31.345],[6.484,1.286,29.914],75,'Grease and Lefty take the starboard watch. Four D8 crawlers charge in the rack forward of the two H6 units.')
tech('crawlers','D8 crawler rack',[5.708,1.346,30.021],[6.536,1.299,29.833],64,'Four D8 crawlers ride in shallow charging trays in S1. Field spares sit below them. Four more charge across the ship in P1.')
tech('service','Service runs',[0,1.46,48.38],[0,1.152,53.12],69,'Three transverse grates and one central aisle link the service panels around the machinery.')
tech('jump','Jump drive',[2.937,1.448,48.425],[-1.995,1.246,48.154],67,'The grated crossover aft of the jump coil faces the twin plant banks.')
tech('drivefore','Forward service crossing',[-3.311,1.413,42.402],[.517,1.24,42.56],73,'The forward service run links both side passages between avionics and the jump drive.')
tech('jumpstatus','Jump telemetry',[-.092,1.43,42.31],[0,1.44,42.837],78,'The field draws '+jumpDrive.drawGW+' GW at '+jumpDrive.ratingC+' c. The '+jumpDrive.nominalDays+'-day survey range is '+(jumpDrive.nominalDays*jumpDrive.ratingC/365.25).toFixed(2)+' light-years. The jump lock checks every body along the route.')
tech('plantstatus','Power telemetry',[-2.053,1.459,54.472],[-2.107,1.483,53.93],78,'Read diamond mass, feed rate and combined bus capacity here. Losing the field stops conversion. One plant can carry both torches.')
tech('workshop','Engineering',[0,1.585,58.879],[.029,1.201,55.83],71,'Enter from either side passage. Two crash seats fold up next to the observation windows.')
tech('workbench','Repair bench',[-2.18,1.58,58.794],[.37,1.127,56.752],67,'The hoist holds a drive cartridge over the cradle. Beside it, an H6 forearm is open for repair.')
tech('overlook','Bay windows',[.23,1.62,58.88],[-.038,.56,62.493],68,'The bay floor is 2.5 m below the workshop. The two stairs meet just under these windows.')
tech('auxseat','Workshop seats',[-1.974,1.497,56.935],[-3.069,1.117,59.353],56,'Press U to unfold the pair of seats beside the windows.')
tech('passage','Port passage',[-4.56,1.47,43.6],[-4.59,1.12,51.1],64.2,'One door leads to the port stores. Both ladder hatches are inside, one at each end of the picking aisle.')
tech('torchP','Port torch access',[-6.933,1.521,56.18],[-8.944,1.177,56.959],72,'The torch pair draws '+ship.systems.torch.reference.drawGW+' GW. The '+ship.systems.torch.reference.thrustGain+'× field delivers 200 MN at full thrust. Feed couplings and the diagnostic screen flank the aisle.')
tech('torchS','Starboard torch access',[5.946,1.476,56.503],[9.284,1.284,56.427],68,'The aisle between the forward and aft fuel cells reaches the starboard torch jacket.')
for (const shaft of shafts) {
  const {x, z, name, preset, approach} = shaft
  tech(preset,'Ladder '+name,[x,1.535,approach],[x,1.155,z],72,
    'Climb to the upper tube with E or descend to the bilge with Q. Follow the grating forward to cross over at avionics.')
}
tech('supplyp','Port stores',[-6.113,1.6,44.265],[-7.397,1.24,47.226],71,'The supply aisle runs from ladder P1 to P2. One door returns to the port passage.')
tech('supplys','Starboard stores',[5.966,1.54,50.99],[6.648,1.263,46.123],72,'The upper and lower maintenance trunks share two ladders inside this storeroom.')
tech('bowtrunk','Bow service tube',[1.49,3.667,17.63],[1.49,3.507,14.92],72,'Turn to port past the last survey tray, then follow the centreline to the sensor bus.',{tube:'upper'})
tech('tailtrunk','Aft service tube',[-4.53,5.303685,63],[-4.53,5.152685,72],72,'These trunks climb above the crane beams and continue to the tail frame on each side.',{tube:'upper'})
tech('overhead','Upper Jeffries tube',[-5.828,3.667,41.273],[-5.891,3.461,49.454],73,'Follow the cool lights over the port passage. Past the second ladder, turn inboard and climb over the cranes to the tail.',{tube:'upper'})
tech('bilge','Lower Jeffries tube',[5.842,-.923,53.056],[5.927,-1.088,43.57],73,'Amber lights mark the lower runs. At a shaft, climb up to the crew deck or continue to the other side.',{tube:'lower'})
tech('crossover','Overhead crossover',[5.819,3.667,40.222],[-3.993,3.532,40.204],72,'This transverse tube passes over avionics. The second one crosses below the racks.',{tube:'upper'})
for(const [sign,side,label] of [[-1,'P','Port'],[1,'S','Starboard']])
  tech('baylock'+side,label+' bay lock',[sign*4.55,1.5,58.701],[sign*4.55,1.30,59.66],75,'Open the stairhead door to cycle the lock. The inner door seals first. Use the passage door for the return trip.')
cargo('stairs','Bay stairs',[4.55,1.548,60.30],[.256,-1.14,60.429],71,'Each side passage turns in toward the centreline and descends 12 open risers. The two flights share a 2.76 m landing on the vehicle deck.')
cargo('crossstairs','Lower landing',[0,-.94,63.385],[0,-.375,60.12],83.2,'The two flights meet below the workshop. The ramp hydraulics sit under the port stairs and the air compressor under the starboard stairs.')
cargo('hydraulics','Ramp hydraulics',[-2.72,-1.425,61.585],[-3.224,-1.82,60.35],69,'The port pump charges two accumulators. Read the reservoir level at the sight glass above the motor.')
cargo('compressor','Workshop air',[2.72,-1.425,61.585],[3.224,-1.82,60.35],69,'The starboard compressor feeds the workshop tools and the carrier tyre line. The orange hose coils beside the receiver.')
cargo('hold','Vehicle bay', [-3.315,-0.95,73.585], [-0.11,-0.79,68.18], 64.3, 'Two metres of working room surround the survey carrier. Release the chains and chocks before lowering the ramp.',{load:'apc'})
cargo('restraints','Carrier restraints', [1.63,-1.49,73.805], [0.32,-1.955,72.12], 49.8, 'Crossed chains secure the carrier to recessed deck anchors. Wheel chocks and side restraints keep it aligned with the ramp.',{load:'apc'})
cargo('ramp','Loading ramp', [3.36,-0.95,69.69], [0.65,-0.48,74.98], 61.5, 'The ramp seals the stern in flight. The side-mounted rams keep the entire 6.4 m driving lane clear.')
cargo('freight','Port freight',[-7.515,-1.01,77.91],[-7.055,.105,72.639],64.4,'Four 20-foot containers sit two high ahead of the doorway. Turn right at the end of the stack to return to the vehicle bay.',{load:'apc'})
cargo('freightentry','Freight doors',[2.476,-.896,72.337],[4.61,-1.253,73.554],71,'Both cargo rooms now open into the vehicle bay at the foot of the ramp.')
export { presets }
export const byId = new Map(presets.map(p => [p.id,p]))
export const keys = ['orbit','stern','deckplan','bridge','lounge','hold','magazine']
export function forAspect(p,aspect) {
  if(p.mode === 'walk') {
    const fov=Math.min(94,p.fov+Math.max(0,1.27-aspect)*20)
    let target=p.target
    if(p.id==='command' && aspect<1.62) {
      // Pan toward the captain as horizontal space runs out.
      const t=Math.min(1,(1.62-aspect)/1.13)
      target=[0,1.15,37.09].map((v,i)=>p.target[i]+(v-p.target[i])*t)
    }
    if(p.id==='ride') {
      // Keep as much of the exit in view as possible while leaving room
      // on the right to tap the button, including with the car lowered.
      const [x,,z]=p.eye, [tx,ty,tz]=p.target
      const button=Math.atan2(.948-x,z-1.431)
      const yaw=button-Math.atan(.69*aspect*Math.tan(fov*Math.PI/360))
      if(yaw>Math.atan2(tx-x,z-tz)) {
        const d=Math.hypot(tx-x,z-tz)
        target=[x+d*Math.sin(yaw),ty,z-d*Math.cos(yaw)]
      }
    }
    return { ...p, target, fov }
  }
  // Turn long banks along the phone before applying the usual pullback.
  if(p.portrait && aspect<1)p={...p,...p.portrait}
  // In portrait, ease toward the keel before the normal pullback.
  // It keeps the underside close-up clear of the two main skids.
  if(p.id==='refuel' && aspect<1.4) {
    const t = Math.min(1,(1.4-aspect)/.5)
    const blend = (a,b) => a.map((value,i)=>value+(b[i]-value)*t)
    p = {...p,eye:blend(p.eye,[3.355,-3.79,44.057]),fov:p.fov-4.1*t}
  }
  const factor = Math.max(p.id==='deckplan' && aspect<.98 ? 1.215 : 1, (p.framing ?? (p.id==='deckplan' ? .64 : p.id==='magazine' ? 1 : 1.67)) / Math.max(.22,aspect))
  if(factor===1) return p
  // Pull back without turning a phone into a fisheye.
  const fov=Math.min(69,2*Math.atan(factor*Math.tan(p.fov*Math.PI/360))*180/Math.PI)
  const ratio=factor*Math.tan(p.fov*Math.PI/360)/Math.tan(fov*Math.PI/360)
  const eye=p.eye.map((n,i)=>p.target[i]+(n-p.target[i])*ratio)
  // A portrait pullback under the nose must keep the camera above the apron.
  if(p.group==='Landed')eye[1]=Math.max(-3.79,eye[1])
  return {...p,fov,eye}
}

