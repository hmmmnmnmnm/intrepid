// Survey coordinates are metres from the muzzle. Walking targets use heights above the local floor.
import spec from './ship.json' with {type:'json'}
import {eyeHeight} from './routes.js'
export const stations=[]
let group
function walk(id,title,[x,s],[u,t,h],text,open,zone='deck',fov=74){
 const level=spec.levels[zone]||spec
 stations.push({id,title,group,mode:'walk',zone,eye:[x,eyeHeight(level,x,s),s],target:[u,level.deck+h,t],text,fov,open})
}
function cut(id,title,eye,target,section,text,fov=42,only,axis){
 stations.push({id,title,group,mode:'cutaway',eye,target,section,text,fov,axis,only:only?.split(' ')})
}
function orbit(id,title,eye,target,text,open,fov=38){
 stations.push({id,title,group,mode:'orbit',eye,target,text,open,fov,env:'earth'})
}
const main='deck bypass isolation repair signals relief lockers ladders service'
const crown='upper ladders'
const service='serviceDeck ladders tubes stations harness'
group='Sections'
cut('serviceDeck','D2 · Service deck',[-.1,61,48],[0,0,48],.51,'The inspection galleries cross both working aisles. Follow the service tubes out to the hull. Open Access to choose a fitting and trace the walk from a ladder.',48,service)
cut('upperdeck','D3 · Upper deck',[-.1,32,51.5],[0,2,51.5],3.18,'The relief cabins flank the central passage aft of the ladders. B6 and the surviving launch strips lie beyond their aft bulkheads.',46,crown)
cut('upperForward','D3 · Forward rooms',[0,15.8,35.46],[0,2,35.45],3.42,'Read across from the port rest space and mess to the fabrication room and drone shop. Twin ladder wells leave a connecting passage against the aft bulkhead.',43,crown)
cut('longitudinal','Centreline section',[-77,1,48],[0,0,48],0,'Drag the X control across the ship. The three stacked passages follow the receiver aft and end at the jump coil. The crown narrows between the two rows of launch wells.',43,undefined,'x')
cut('transverse','Midships section',[0,1,23],[0,0,51],50.76,'Move the S control along the hull from the bow. Just aft of the second beds, the lower cross-aisle passes under a second, lower-clearance valve gallery.',44,undefined,'s')
cut('stack','Three decks at the ladders',[-10.8,1.37,39.1],[0,.05,38.95],-1.77,'The port ladder climbs past the low service landing. The overhead clearance changes here. Look for the second ladder across the landing.',49,main+' upper '+service,'x')
cut('bridgeSlice','Under the forward mounts',[0,.04,16.46],[0,0,33],32.73,'The bridge and operations sections sit below the two processor racks. A fitting shop and off-watch room use the space left under the upper armour.',48,undefined,'s')
cut('quartersSlice','Through the bunks',[0,.5,22.54],[0,0,36.4],36.46,'Three racks stack at each outer cabin wall. Keep them clear of the water and oxygen service cases outboard. Dry stores and the upper sole close the top of each cabin.',46,undefined,'s')
cut('wellSlice','Refuge cross-section',[0,1,14.8],[0,0,43],42.82,'The deepest part of each flooded bed lies below the inhabited deck. Look up to the two refuge cabins above B1. The first launch sleeves begin more than five metres aft of this plane.',46,undefined,'s')
cut('bedSlice','Through a bypass',[-10.35,-.44,39.72],[-9.9,-.22,55.1],55.2,'The port repair route runs under the cold line, just inboard of the after converter. Only one suited person can pass at a time.',38,undefined,'s')
cut('liftSlice','Through the lift',[0,-1.2,49.9],[0,-1,64.3],64.42,'The boarding platform lowers between rescue and workshop. The smaller B5 beds let the deeper long-range sleeves descend alongside the upper gallery.',46,undefined,'s')
cut('coilSlice','Field room and torches',[0,0,50],[0,0,76.5],75.29,'The two field-service racks sit between the centre coil and pressure rooms. The torch paths remain outside the rooms on both sides.',44,undefined,'s')
cut('plantSlice','Port machinery line',[-48,.6,55.73],[-11,.01,55.73],-11,'Look along the inboard faces of the port converters. The heat store rides over the shield distribution cabinet beside the torch inlet.',38,undefined,'x')
cut('rackSlice','Cabin and works profile',[-18,.01,35.57],[-5.7,.01,35.57],-5.75,'Across the port wing, the sleeping spaces and mess share a short vertical supply route. The flat middle layer holds core equipment and dry lockers.',43,undefined,'x')
cut('spineSlice','Passages between banks',[-26,.15,55],[0,0,55],-.08,'Read upward from the two wheel-free pressure seals on D1 to the low inspection run on D2 and the magazine telltales on D3. Use the aft escape ladder if the forward wells are blocked.',45,main+' upper '+service,'x')
group='Watch stations'
const briefs={
 pilot:'Match velocity before transition. A jump changes position and leaves velocity intact. The escort cannot use the jump to make a landing burn disappear.',
 navigation:'Check the full tidal corridor and both recovery flags. The survey ship can recommend a crossing. The local navigator signs this one.',
 captain:'The captain assigns the rescue or screening task and records release authority. An immediate threat to the ship is the standing exception.',
 systems:'Keep the four converter channels and heat clock in sight. Report a failed channel before the helm asks for the next burn.',
 sensor:'Correlate both picket reports with the twelve hull windows. A report from one remote craft can arrive too late to clear an approach.',
 operations:'Assign defensive coverage and watch the no-fire sectors around the scout. The bridge retains release authority.'}
for(const s of spec.seats)stations.push({...s,id:'seat'+s.id[0].toUpperCase()+s.id.slice(1),title:s.title+' chair',group,mode:'walk',seat:s.id,fov:76,text:briefs[s.id]+' Press X to stand.'})
group='Upper deck'
const top=(id,title,p,q,text,open,fov)=>walk(id,title,p,q,text,open,'upper',fov)
top('companion','Upper landing',[0,39.41],[0,37.18,1.23],'Port for meals, starboard for parts. Move beside either ladder and press Q to step down to the service landing. The aisle behind you leads aft.')
top('mess','Watch mess',[-3.387,39.13],[-6.318,37.7,1.01],'The port galley sends up three hot meals at a time. The table holds a magnetic board and three cups with tether lids. The relief heats a late plate here after handover.',['rec'],69)
top('board','Interrupted game',[-5.046,36.69],[-6.29,37.84,.842],'A handover can leave a game suspended for hours. The discs grip the board when the thrust alarm sounds. A closed lid over the board turns it back into a dining table.',undefined,54)
top('pantry','Tea and hot lockers',[-4.68,37.47],[-6.25,35.69,1.11],'Two warmers hold late plates. The third door is for tea. The wet work stays beside the isolated potable circuit on D1.')
top('exercise','Exercise station',[-4.226,34.879],[-6.58,33.802,.94],'Lock the feet into the short ergometer and clip the belt before starting. The load display lets the medic compare recovery on successive watches.',['rec'],65)
top('quiet','Listening desk',[-4.857,33.848],[-5.716,31.496,1.13],'The archive plays through a headset. With the door to the mess shut, a crewmember can hear a letter from home over the ventilation fans.',undefined,63)
top('library','Cartridge shelves',[-5.043,33.612],[-3.204,32.45,1.047],'The removable library mixes recordings, medical refreshers and printed service cards. The crew can read a drawing here when a link to the ship is down.')
top('fabrication','Fabrication shop',[3.348,38.625],[6.421,36.609,1.015],'A deposition arm lays down the vanes of a new impeller. The spindle on the right holds a valve stem for its finishing pass. Both stations draw from the same certified stock.',['shop'],65)
top('printer','Deposition table',[5.221,37.713],[5.969,36.009,1.291],'The rotor fixture indexes each vane under the deposition head. A finished part still needs a dimensional check before assembly.',undefined,56)
top('lathe','Machine bench',[4.906,37.317],[7.041,37.822,1.187],'The short spindle accepts valve stems and hinge pins. The chip pan keeps swarf out of the return air and the neighbouring drone assembly.',undefined,58)
top('materials','Reclaim and feedstock',[4.624,36.701],[5.971,39.431,1.095],'Keep recovered stock separate from the certified billet drawers. A melted hull patch cannot be assumed to have its old strength.',undefined,62)
top('droneline','Repair drone assembly',[4.294,34.823],[5.787,31.585,1.121],'The D8 line takes a frame through track fitting and controller installation. Build a replacement for a lost unit here. Check it on the rollers before adding it to the working six.',['shop'],62)
top('chassis','Chassis and tracks',[4.675,32.98],[5.11,31.712,1.19],'The bare side members on the left become a rolling chassis in the second fixture. A pair of end stops checks that the crawler will clear a service opening.',undefined,58)
top('droneTest','Acceptance rollers',[5.529,33.037],[7.092,33.692,1.088],'Run the treads against braked rollers and check steering under load. The fixture carries a test frame. Working drones return to D1 after acceptance.',undefined,60)
top('parts','Electronics bins',[5.238,33.976],[3.291,32.818,1.113],'Local fabrication can replace a frame or a cover. A failed imager, drive or logic module draws on the spares carried from port.')
top('topside','Refuge junction',[0,40.815],[.18,46.358,1.17],'Enter the relief cabins on either side before continuing between the new beds. A crew member can read both sides without opening a magazine or crossing a launch cover.')
top('strikeWatch','Long-range indicators',[-.173,66.389],[.849,68.571,1.095],'The deep banks have separate telltales aft. A suspect indication goes to defence for isolation. The gallery has no firing control.',undefined,64)
top('escapeTop','After descent',[0,69.679],[0,71.798,.567],'The third ladder descends just forward of the field room. It gives the repair party a way down after a casualty at the forward junction.')
group='Service deck'
const low=(...args)=>walk(...args.slice(0,5),undefined,'service',args[5])
low('serviceFore','Service landing',[.02,39.36],[.35,37.45,.838],'The deck changes height in two steps. Press E beside a ladder to ascend and Q to descend. Only 1.72 metres separate the sole from the overhead here.')
low('serviceRun','Bed inspection run',[0,44.914],[.829,47.52,.895],'The B2 repeaters sit above the main deck sight glasses. Compare both readings before asking engineering to check a suspected blockage.')
low('galleryP','Port feed gallery',[-1.822,51.689],[-5.326,50.525,.892],'Five local taps report to the converter watch one deck below. This landing keeps the crew out of the pressure aisle during a feed check.')
low('galleryS','Starboard isolation',[5.609,51.82],[5.779,50.434,.785],'The guarded handles let a technician tag the suspect feed and compare its indication with the matching port tap.',63)
low('junctionLow','Above the cross-aisle',[.062,49.22],[-.269,51.92,.753],'The first transverse service run fits in the gap between beds two and three. The wide route for a stretcher is underneath.')
low('airPlant','Air recirculation',[-2.803,62.238],[-6.723,61.747,.824],'The port return filters collect lint and workshop dust. Their change dates go in the same watch log as the two forward life support racks.')
low('reclaim','Water recovery',[6.583,62.324],[3.87,61.537,.809],'Five pairs of service canisters separate the dirty return from condensate ready for testing. Reclaimed water waits for clearance before transfer to crew storage.')
low('aftLadder','After ladder',[0,69.831],[0,71.736,.724],'Step up to the magazine gangway or down to the drive lock. The docking tube is a separate descent from the main deck.')
group='Tube doors'
for(const [side,d,label] of [['P',-1,'Port'],['S',1,'Starboard']]){
 low('jtbow'+side,label+' rail tube',[.96*d,39.25],[2.68*d,39.05,1.05],'Three steps raise the grating above the watch room. Follow the inboard run to the breech bridge and take the outer rail to the picket bay.')
 if(d>0)walk('jtwaistS','Starboard array tube',[8.68,51.47],[12.85,51.47,.544],'Look outboard from the open array door. The overhead tray leads past the beam isolator to the converter taps and the array.',['jtwaistS'],'service',83)
 else low('jtwaist'+side,label+' array tube',[6.58*d,51.51],[8.36*d,51.47,.73],'The feed taps end at the tube door. Follow the trough outboard to the converter and the electronic array.')
 if(d<0)walk('jtwingP','Port torch tube',[-8.72,62],[-13.71,62,.512],'The port heat run passes the converter jacket and the cold side of the torch. Follow the grating outboard to the turn at the wing.',['jtwingP'],'service',85)
 else low('jtwing'+side,label+' torch tube',[6.64*d,62.17],[8.36*d,62,.75],'The outboard door leads to the heat plant, wing trackers and torch. The other door here takes the field route aft.')
 if(d>0)walk('jtkeelS','Starboard field tube',[7.74,63.31],[7.81,66.91,.584],'The first service panels on the way aft are the tether and lower rail. The return route turns inboard behind the starter.',['jtkeelS'],'service',84)
 else low('jtkeel'+side,label+' field tube',[7.74*d,64.07],[7.74*d,62.58,.58],'Looking forward from the field tube. The open door leads to the after crossing. Turn around to follow the field run to the stern.',78)
}
group='Main deck'
walk('ladderP','Forward ladders',[-3.434,38.978],[-1.544,37.596,1.832],'The paired ladders leave a clear cross-passage behind the rungs. Step under a well and use E to ascend. The lower pressure seal stays clear.')
walk('flightHall','Port flight passage',[-3.29,37.794],[-3.663,33.92,1.278],'The numbered end plate identifies the flight side in smoke. The command hatch opens just beyond the fire bottle.',['watchP'])
walk('watchHall','Operations threshold',[2.995,34.25],[5.08,34.293,1.285],'A pressure leaf isolates the three systems stations. The extinguisher is in the corridor so the relief can reach it from outside.',['watchS'])
walk('wash','Port wet cell',[-5.794,36.344],[-4.622,36.456,.959],'Vacuum head forward, basin aft and shower above. One drain serves the compartment. The sliding door clears the berth ladder.',['washP'])
walk('washS','Starboard wash station',[4.677,36.194],[4.635,37.296,1.097],'A small fold-down basin and mirror sit beside the medical cabin. The recovery circuit lifts the wash water to D2.',['washS'],undefined,86)
walk('locker','Personal lockers',[-5.89,37.118],[-5.819,39.442,1.256],'Each watch has a full-height locker. Clothing and small effects stay on the dry side of the wet cell.')
walk('shutter','Privacy shutters',[5.574,37.737],[6.811,36.525,1.325],'Compare the closed middle rack with the open ones. A latched shutter blocks ordinary monitoring. Breach, fire, medical collapse and a direct call still get through.',['privacy5'])
walk('aidRoute','Medical approach',[3.369,38.561],[6.907,38.521,1.154],'Clear the cabin door before moving a litter through. The scanner parks on the outboard rail to leave a straight approach from the landing.',['cabinS'])
walk('sightGlass','Bed isolation',[-.145,46.133],[-.897,47.515,1.301],'Match the B2P label with the service repeater overhead. A positive local indication is required before opening the connecting feed.')
walk('seal','Spine isolation',[0,51.37],[0,52.79,1.279],'The closed doors isolate the section between the converters and the heat controls. One outboard bypass can keep a repair party moving.',['plantP','plantS'])
walk('aftPlant','After converter panel',[10.556,50.549],[11.101,52.066,1.301],'The after starboard watch reads converter output, cartridge mass and usable fraction. The other three units can stay online while this one is isolated.')
walk('diagnostics','Environmental panel',[4.636,51.787],[5.32,50.106,1.29],'Check oxygen and water indications first. A simultaneous change on both sides can point to a shared service fault.',['plantS'])
walk('backuphelm','Relief helm',[-13.592,51.738],[-13.712,50.171,1.298],'The protected repeater on the port side can hold a heading and trim a departure if command is cut off. It has no release circuit.',['alcoveP'])
walk('trauma','Casualty station',[13.174,51.704],[14.345,51.016,1.16],'Open the litter at the starboard end of the aisle. Stabilise a casualty here before clearing a path to the auto-doctor.',['alcoveS'])
walk('bypassP','Port bypass',[-8.99,52.91],[-8.99,57.932,1.154],'The cold feed passes overhead. Carry the repair case between the rails and follow the red pipe to the after heat controls. Turn back with a litter and use the wide spine.',['northP','southP'])
walk('bypassS','Starboard bypass',[8.99,60.47],[8.99,55.309,1.041],'The blue pipe leads forward to the casualty station. Keep the case inside the floor lights. Handholds line both walls for a transfer without thrust.',['northS','southS'])
walk('afterCross','Cooling cross-aisle',[-10.194,62.019],[-6.274,61.953,1.072],'The bypass exits opposite the port repair lockers. Keep the rail clear so an air pack can be moved without blocking the aisle.',['southP','annexP','aftP'])
walk('resupplyP','Patch lockers',[-7.699,63.069],[-8.13,66.391,1.132],'Pull a hull patch, a shore and a breathing pack here. The locker numbers run aft toward damage control.',['officeP'])
walk('resupplyS','Ship stores',[7.586,70.792],[8.183,67.604,1.211],'Sealed stores share a route to signals. Keep mail and precision cassettes in their own indexed pockets, away from the wet returns.',['officeS'])
walk('dcport','Damage control',[-7.773,71.895],[-8.486,74.457,1.131],'Crawlers 03 through 06 live here. The other two occupy the working bench. Check a strip of hull before committing a person in a suit.')
walk('crawlerBay','D8 ready rack',[-7.421,73.923],[-8.91,73.081,1.073],'Four numbered cradles keep the drive treads free of load while the batteries charge. The fastest replacement for a lost crawler is already on this wall.')
walk('patchPanel','Repair dispatch',[-8.346,74.934],[-6.915,74.201,1.337],'Local pressure, crawler control and strain reports share this board. Match the frame number on a remote image to the hull map before sending out a patch.')
walk('relayS','Signals office',[7.7,71.963],[8.516,74.449,1.195],'Picket receivers and the write-once record live across the ship from damage control. The courier safe is at the far end.')
walk('mail','Bonded mail safe',[7.414,74.763],[8.682,75.442,1.217],'A fast hull carries the news across the Reach long before a radio signal arrives. The receiving clerk returns a signed custody slip.')
walk('radio','Optical cross-connect',[8.225,73.639],[6.901,74.319,1.454],'The optical matrix routes the picket feeds to the relay and the local archive.')
walk('bench','Crawler service',[2.134,65.763],[3.375,64.861,1.188],'Strip a fouled track or exchange a drive module on D1. Frames too damaged to repair go to the reclaim drawer on D3.')
walk('toolroom','Field fabricator',[2.141,68.63],[3.346,69.507,1.143],'The small after machine makes a clamp at the point of use. Save measured work and large runs for the full upper shop.')
walk('manifold','Suit checks',[-2.143,66.973],[-3.27,65.658,1.33],'The rescue lead checks the umbilical and helmet seals before releasing a suit from the wall. Count the six numbered packs again on return.')
walk('transferLock','Orbital lock',[0,69.697],[0,67.649,.506],'The ventral plugs sit between the ground car and drive access. The outer transfer waits for sealed inner thresholds before the boarding head moves.')
group='Deck details'
cut('watchPlan','Flight and operations',[0,16.6,33.255],[0,-2,33.25],-.87,'The six stations face displays on solid bulkheads. The centreline receiver keeps the two watch rooms apart.',40,main+' yoke')
cut('quarters','Cabins and galley',[0,12.49,37.47],[0,-2.17,37.46],-.98,'The two three-tier cabins share a crossing. Food stays to port and medicine to starboard. The ladder pair leads to the mess and workshops.',42,main)
cut('ring','Damage control circuit',[0,25.78,56.24],[0,-2,56.2],-1.07,'Follow either side of the loop around a sealed spine. The narrow legs leave the wide cross-aisles clear for casualty handling.',42,main)
cut('aidPlan','Casualty and conning',[0,20.291,51.106],[0,-2,51.1],-.88,'Independent stations cap the converter aisle. A forward escort watch can lose the bridge and still keep someone at a protected helm.',48,main)
cut('afterPlan','After pressure rooms',[0,17.3,69.172],[0,-2,69.16],-1.05,'From port to starboard, trace the repair lockers, suit store, boarding trunk, workshop and signals supply route.',47,main)
cut('repairPlan','Repair party route',[-14,7.31,76.549],[-7.624,-1.541,71.621],-.906,'A full-height passage runs from patch stores to the ready rack. Bed B5 separates it from the suit store. The two teams meet in the cooling aisle.',40,main+' beds')
cut('robotPlan','Drone production',[5.147,8.183,35.632],[5.16,2.439,33.155],3.646,'A bare chassis enters the long bench at the inboard end. Track testing is outboard, beyond the cassette station. Components return to the bins opposite.',44,crown)
cut('machinePlan','Parts manufacture',[4.192,8.154,35.992],[5.39,2.543,37.789],3.612,'Billet and polymer drawers feed separate machines. The access aisle stays open between the ladder landing and the clean assembly room.',44,crown)
cut('offwatch','Crew commons',[-8.893,10.442,40.336],[-5.137,2.373,35.567],3.571,'The mess shares a partition with the exercise and listening room. Five places let the ten crew eat in two sittings.',47,crown)
group='Structure'
cut('frames','Load paths',[-54,29,21],[0,0,45],3.13,'Isolated structure study. The bow saddles hold the two fixed lines, the keel cradles support the beds and the after ties carry loads from the paired torches.',54,'frames thrust yoke breech')
cut('yoke','Bore saddles',[-16,14,2.72],[-5.89,0,14.373],1.25,'The slideways run inside paired longitudinal members. Eleven transverse saddles support each tube. The orange collars leave a clear route for the side conduits.',45,'frames breech')
cut('breech','Fixed rail breech',[-9.92,4.45,32.929],[-5.888,0,28.94],1.52,'The end drum finishes ahead of the port watch room. The striped datum measures one metre. The two hard points take the load into the framing on either side of the tube.',44,'breech frames')
cut('receiver','Sled receiver',[4.436,8.718,26.97],[0,.02,31.799],1.371,'Four buffered guides line up the returning sled. The twin recovery drums are behind the crosshead between the watch rooms.',43,'yoke')
cut('cradle','Keel cradles',[-16.489,11.904,47.69],[-3.4,-2.086,50.28],-.65,'Crossmembers fit below the flooded beds and the uprights land in the gaps beside them. This view strips away the pressure corridors.',45,'beds thrust frames')
cut('thrust','Torch load ties',[.175,13.332,86.628],[8.634,-.24,81.134],2.052,'Four saddles bridge the gap from the field service space to the starboard torch pack. The narrow inboard members end before the cold restart enclosure.',41,'thrust drive')
group='Engineering'
cut('liner','B2P · Flooded liner',[-7.75,8.65,51.38],[-4.88,.61,47.515],.88,'The study bed exposes its inner liner and baffles. Graphite pellets are enlarged to show the spaces occupied by water. They do not show the true grain size.',39,'beds')
cut('restart','Cold restart',[4.3,9.01,89.52],[0,1,83.29],2.05,'Two starter channels sit behind the coil and meet at a centre breaker. Restart brings essential services back before the main flight loads.',39,'loops drive')
cut('pulse','Forward pulse bank',[19.5,9.3,51.1],[14,.9,45.5],1.72,'The forward starboard capacitor bank sits outboard of its converter. A buffer covers short pulse demand and draws from the same bus to recharge.',47)
cut('shield','Shield switchgear',[-13.4,7.9,69.11],[-11,-.68,65.22],.16,'The port distribution cabinet lies directly below the heat reservoir. The ship’s shield allocation remains separate from the sled’s stored charge.',39)
cut('inlet','Torch inlet',[15.95,6.47,72.82],[11.74,.47,68.85],1.52,'The transverse feed enters the starboard torch housing behind the heat plant. Compare the cold line with the overhead return.',40)
cut('support','Picket support',[15.22,8.09,41.02],[10.46,.58,36.72],1.64,'Restraints and chargers support a recovered picket. The D8 shop can machine a replacement clamp here, while lost flight electronics require a yard.',39)
cut('sleeves','Deep sleeves',[8.22,7.73,68.66],[4.05,2.86,65.82],3.37,'The long-range banks descend farther than the mixed banks. Each sleeve has its own throat and closure. Twenty-four fit on each side.',42,'cells')
cut('routing','Heat and feed lines',[-24,23,55],[0,1,54.67],3.39,'Two separate heights carry the hot and return lines past the flooded beds. The cold feed runs beneath them. This view removes the beds and launch banks.',47,'loops power drive')
cut('separation','Starboard separator',[15.819,1.879,41.185],[11.17,-2.531,37.814],-1.843,'The two blue separator drums take the wet fraction from the collector circuit. The equalisation line crosses beneath the crew junction.',41,'intake')
cut('press','Port pellet press',[-14.415,2.271,39.164],[-11.165,-2.6,37.994],-1.764,'The methane stream passes through the port cracking train. The press produces graphite for the flooded beds. Diamond cartridges still come through a port.',42,'intake')
cut('narrowBeds','B5 · After pair',[0,14.434,66.862],[0,-1,66.84],-.78,'The final pair narrows beside the workshop. Deep wells occupy the space above, with an access route outboard of each bed.',43,'beds deck lockers')
cut('coreS','Sensor processor',[8.58,6.982,29.138],[5.233,.884,33.23],1.445,'Starboard receives the picket and hull returns. A processor can compare observations when a link fails without carrying a second live copy of the ship.',39)
cut('stores','Overhead stores',[-8.236,6.737,41.199],[-5.438,.945,37.539],1.445,'The low rack over the port cabin takes rations, linen and patches. A technician checks the contents from the service landing.',39)
cut('winding','Field service rack',[9.792,8.905,79.665],[4.641,.488,76.398],2.376,'Each side has its own field service path. Both report to the same jump coil. Two service racks do not confer an independent second jump.',39,'loops drive')
cut('nozzle','Sprint feed and thrust ties',[-21.336,13.51,88.787],[-12.573,.09,83.55],1.016,'Look for the paired surge lines and orange keepers alongside the reinforced pack. Emergency command allows 11 g for 120 seconds. Flight requires both an electrical allocation and expendable reaction mass.',43,'drive')
group='Mission'
orbit('railtrain','Forward twin rails',[-15.581,11.094,26.641],[-5.91,5.813,36.292],'The trainable twin sits over the port crew rooms. Compare the low pedestal with the fixed bow line below it.',['battery'])
orbit('beamguard','After beam guard',[20.055,-11.416,86.938],[12.754,-5.035,79.63],'The last ventral beam pair covers the approach below the torch housing. The nearby exhaust and friendly craft restrict the usable arc.',['battery'])
orbit('emfaces','Electronic arrays',[31.744,4.357,54.495],[18.505,.657,55.727],'Six fixed faces share one electronic allocation. Compare the waist array with the higher face on the quarter. Neither is a trainable mount.')
orbit('tracker','Outboard trackers',[26.996,-1.084,68.687],[21.928,-.087,70.309],'The two edge windows observe across the starboard quarter. Their bearings remain useful while the nearby mounts turn.')
orbit('decoy','Decoy shutters',[-24.129,8.351,55.924],[-18.511,2.706,58.91],'The shoulder bank covers the upper quarter. Count six shutters here and three matching banks distributed around the hull.')
orbit('foreEyes','Bow tracking window',[3.513,-5.076,-5.727],[5.9,-1.403,.42],'The forward window looks along the fixed line from below the mouth. A separate return can confirm what the picket reported.')
orbit('strikeBank','Starboard strike bank',[14.726,17.66,71.626],[4.197,4.073,66.997],'A single long-range bank has twenty-four positions. Both can open independently of the mixed cover groups.',['strike'])
orbit('mixed','Forward mixed bank',[-14.768,17.529,41.78],[-5.028,4.175,44.974],'The six covers stand behind B6 and its aft stop. Compare this single row with the 36-cell bank beyond it.',['forward'])
orbit('withdrawal','Sled clear',[21.207,10.946,-53.437],[0,.4,-20.415],'Hammerfall leaves along the centreline. Its own energy reserve must cover the detached interval. The bow loses its shield until recovery.',['sled'])
orbit('picketOut','Port picket away',[-52.255,13.563,22.562],[-33.411,4.779,35.128],'One scout craft can extend the observing baseline while the other remains docked. The returning picket has to be secured before transition.',['picketP'])

// The slider changes the section height on all three decks together.
group='Sections'
cut('exploded','Three decks separated',[-74,39,40],[0,8.1,48],1.34,'From bottom to top, D1 holds the watches and bunks, D2 the inspection galleries and hull access tubes and D3 the mess and production shops. Slide the cut to lift the roofs. The vertical spacing here is for inspection only.',42,main+' upper '+service)

group='Bridge'
walk('throne','Captain’s chair',[-7.92,34.53],[-7.14,33.59,1.18],'Look for the amber trim at shoulder height. The command seat and its controls rise together on a 180 mm platform. The aisle behind the seat stays open for watch changes.',[],'deck',73)
stations.push({id:'plot',seat:'captain',title:'Common command plot',group,mode:'walk',zone:'deck',eye:[-7.14,-1.417,33.28],target:[-7.14,-1.853,32.56],fov:55,text:'Flight and Operations share this return estimate. Change posture or isolate an after bank in Mission to compare the watch picture. Contacts belong to the exercise.'})
group='Quarters'
top('reliefBerths','Port relief cabin',[-5.05,42.40],[-6.78,41.20,.93],'Berths 07 and 08 sit across the aisle from the third washroom. Each sleeper has a restraint, a reading light and a screen. Two more bunks face the starboard casualty station.',[],68)
group='Off watch'
top('dryStore','Ration lockers',[5.66,41.96],[3.97,42.68,1.12],'Twenty sealed drawers carry the additional dry ration packs. The galley and these lockers together supply 960 person-days. Keep the raft hatch clear when taking stores.',[],69)
group='Rescue'
top('raft','Forward escape station',[3.88,42.40],[3.23,41.43,1.66],'Find two suits and six survival wraps. The overhead ring leads to the starboard raft. Its port twin has a separate release. Each takes six people.',[],78)
group='Sections'
cut('citadel','Command protection',[-18,10.5,23],[-2,-.62,33.95],-.87,'The two inner shells sit on opposite sides of the receiver. Flight ends at station 35.05. The first launch sleeves begin at 48.216, beyond the refuge, two stops and B6.',49,main+' protection cells yoke')
group='Tankage'
cut('fuelCrown','Crown beds B6',[-11.34,12.71,37.19],[-3.52,2.14,45.78],3.78,'The short upper liners add 40 tonnes each. A transverse stop at each end separates them from the relief cabins and the six remaining covers on each side.',46,'beds protection upper cells')
group='Machinery'
cut('converter','Forward converter',[5.8,-1.24,51.11],[10.82,.64,45.4],2.81,'At eye level in the starboard crossing with the intervening wall cut away. The 8.80 m machine stretches forward to station 41.02. Isolating it removes 450 GW and its remaining rod.',73,'power')
group='Flight'
orbit('sledCheck','Sled recovery gear',[-5.2,5.03,-14.44],[0,.19,-8.25],'Inspect the recovery rails and shield carrier before restoring the bow. A missing sled needs replacement at a berth.',['sled'],45)
group='Arrival'
stations.push({id:'transferLine',mode:'orbit',group,title:'Connected water line',env:'berth',open:['fuelS'],eye:[8.9,-7.68,40.52],target:[6.47,-5.27,43.35],fov:51,text:'The shore crew bonds the fitting and connects a water hose after the cover opens. Check the separate carbon connection before booking any increase in torch reserves.'})
