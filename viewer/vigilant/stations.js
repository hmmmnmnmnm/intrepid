// Survey coordinates are metres from the muzzle. Walking targets use heights above the local floor.
import spec from './ship.json' with {type:'json'}
import {deckTitles} from './terminology.js'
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
cut('serviceDeck',deckTitles.service,[-.1,61,48],[0,0,48],.51,'The inspection passage runs straight over the Bridge. Follow the open gratings into the Jeffries tubes, or choose a fitting in Access to trace a route from a ladder.',48,service)
cut('upperdeck',deckTitles.upper,[-.1,32,51.5],[0,2,51.5],3.18,'The relief and rescue cabins flank the gangway aft of the ladders. B6 sits between the cabins and the forward launch strips.',46,crown+' beds cells protection')
cut('upperForward','D3 · Forward rooms',[0,15.8,35.46],[0,2,35.45],3.42,'Read across from the port rest space and mess to the fabrication room and drone shop. Twin ladder wells leave a connecting passage against the aft bulkhead.',43,crown)
cut('longitudinal','Centreline section',[-77,1,48],[0,0,48],0,'The centreline passes through the captain’s chair and its raised platform. D2 and D3 continue overhead. Move X to −4.8 m to follow the D1 passage around the port side of the Bridge.',43,undefined,'x')
cut('transverse','Midships section',[0,1,23],[0,0,51],50.76,'Move the S control along the hull from the bow. Just aft of the second beds, the lower cross-aisle passes under a second, lower-clearance valve gallery.',44,undefined,'s')
cut('stack','Three decks at the ladders',[-10.8,1.37,39.1],[0,.05,38.95],-1.77,'The port ladder climbs past the low service landing. The overhead clearance changes here. Look for the second ladder across the landing.',49,main+' upper '+service,'x')
cut('bridgeSlice','Bridge cross-section',[-.5,.10,37.65],[-.51,-.98,47.93],45.60,'The section at S45.60 looks aft towards the raised command chair. Navigation faces the common plot on the starboard side of the aft shutter. The port passage runs between the armour and B2P. The D2 inspection passage runs directly above the Bridge, beneath the gap between the B6 beds.',44,undefined,'s')
cut('quartersSlice','Through the bunks',[0,.5,22.54],[0,0,36.4],36.46,'Three racks stack at each outer cabin wall. Keep them clear of the water and oxygen service cases outboard. Dry stores and the upper sole close the top of each cabin.',46,undefined,'s')
cut('wellSlice','Refuge cross-section',[0,.16,24.4],[0,0,41.1],41,'At S41 the B7 sight glasses face each other across the spine. The two short beds sit inboard of B2, below the relief and rescue cabins. B7P ends first to leave room for the turn to port.',43,undefined,'s')
cut('bedSlice','Through a bypass',[-10.35,-.44,39.72],[-9.9,-.22,55.1],55.2,'The port repair route runs under the cold line, just inboard of the after converter. Only one suited person can pass at a time.',38,undefined,'s')
cut('liftSlice','Through the lift',[0,-1.2,49.9],[0,-1,64.3],64.42,'The boarding platform lowers between rescue and workshop. The smaller B5 beds let the deeper long-range sleeves descend alongside the upper gallery.',46,undefined,'s')
cut('coilSlice','Field room and torches',[0,0,50],[0,0,76.5],75.29,'The two field-service racks sit between the centre coil and pressure rooms. The torch paths remain outside the rooms on both sides.',44,undefined,'s')
cut('plantSlice','Port machinery line',[-48,.6,55.73],[-11,.01,55.73],-11,'Look along the inboard faces of the port converters. The heat store rides over the shield distribution cabinet beside the torch inlet.',38,undefined,'x')
cut('rackSlice','Port tanks and quarters',[-18,.01,35.57],[-5.7,.01,35.57],-5.75,'B1P sits below the port processor. Aft of the sealed bed, the galley and bunks share a short supply route with the mess above.',43,undefined,'x')
cut('spineSlice','Passages between banks',[-26,.15,55],[0,0,55],-.08,'Read upward from the two wheel-free pressure seals on D1 to the low inspection run on D2 and the magazine telltales on D3. Use the aft escape ladder if the forward wells are blocked.',45,main+' upper '+service,'x')
group='Watch stations'
const briefs={
 pilot:'Match velocity before transition. A jump changes position and leaves velocity intact. The escort cannot use the jump to make a landing burn disappear.',
 navigation:'Compare the crossing on the touch console with the common plot above it. The navigator checks the tidal corridor and both recovery flags before signing off on the jump.',
 captain:'The captain assigns the rescue or screening task and records release authority. An immediate threat to the ship is the standing exception. Press T for the throttle beside Voice.',
 systems:'Keep the four converter channels and heat clock in sight. Report a failed channel before the helm asks for the next burn.',
 sensor:'Correlate both picket reports with the twelve hull windows. A report from one remote craft can arrive too late to clear an approach.',
 operations:'Assign defensive coverage and watch the no-fire sectors around the scout. The captain retains release authority.',
 battleHelm:'Confirm the handover by voice with the Bridge. The relief helm has independent steering, throttle and navigation controls.',
 battleDefence:'Coordinate local defence with the helm beside you. This station has no long-range release.'}
// Use the same seated eye and lens whether boarding by address or by
// changing chairs. The outboard watch looks slightly inboard, keeping
// both ends of the panorama in sight above the near edge of the desk.
export const chairs=spec.seats.map(seat=>{
 const [x,y,z]=seat.eye
 // Keep the working glass between the location bar and seat controls.
 // The two relief stations carry different pairs of raked instruments.
 if(seat.id.startsWith('battle')){
   const helm=seat.id==='battleHelm'
   return {...seat,target:[x,y+(helm?.028:.049),z-.67],fov:helm?92:89,
     portrait:{target:[x,y+.04,z-.67],horizontal:87,fov:76}}
 }
 // The navigator reads both the transition plan and the plot above it.
 if(seat.id==='navigation')return {...seat,target:[x,y-.213,z+.98],fov:103,
   portrait:{target:[x,y-.20,z+.98],horizontal:96,fov:86}}
 const centre=seat.id==='captain'
 const outer=seat.id==='systems'||seat.id==='operations'
 const drop=centre?.946:outer?.715:.755
 // Leave room for the minimap below the desk on portrait displays.
 const portrait={target:[seat.target[0],y-(centre?.95:.835),seat.target[2]],fov:centre?76:81}
 return {...seat,portrait,target:[x*.74,y-drop,z-1.92],fov:centre?84:outer?102:101}
})
for(const s of chairs)stations.push({...s,id:'seat'+s.id[0].toUpperCase()+s.id.slice(1),title:s.title+' chair',group,mode:'walk',seat:s.id,text:briefs[s.id]+' Press X to stand.'})
group='Upper deck'
const top=(id,title,p,q,text,open,fov)=>walk(id,title,p,q,text,open,'upper',fov)
top('companion','Upper landing',[0,39.41],[0,37.18,1.23],'Port for meals, starboard for parts. Move beside either ladder and press Q to step down to the service landing. The aisle behind you leads aft.')
top('mess','Mess',[-3.387,39.13],[-6.318,37.7,1.01],'Four chairs and a stool seat half the watch bill. Each sitting gets five sealed boxes from the port galley. The crew serve three hot plates, then the last two.',['rec'],69)
top('board','Interrupted game',[-5.046,36.69],[-6.29,37.84,.842],'A handover can leave a game suspended for hours. The discs grip the board when the thrust alarm sounds. A closed lid over the board turns it back into a dining table.',undefined,54)
top('pantry','Tea and hot lockers',[-4.68,37.47],[-6.25,35.69,1.11],'Two warmers hold late plates. The third door is for tea. The wet work stays beside the isolated potable circuit on D1.')
top('exercise','Exercise station',[-4.226,34.879],[-6.58,33.802,.94],'Lock the feet into the short ergometer and clip the belt before starting. The load display lets the medic compare recovery on successive watches.',['rec'],65)
top('quiet','Listening desk',[-4.857,33.848],[-5.716,31.496,1.13],'Letters from home play through a headset behind the mess door. The archive demo lets you hear the cartridge rack as it works.',undefined,63)
top('library','Cartridge shelves',[-5.043,33.612],[-3.204,32.45,1.047],'The removable library mixes recordings, medical refreshers and printed service cards. The crew can read a drawing here when a link to the ship is down.')
top('fabrication','Fabrication shop',[3.348,38.625],[6.421,36.609,1.015],'A deposition arm builds a twelve-vane impeller. The spindle on the right turns a pair of D8 track pins. Shut both doors and the machine guard before starting either job.',['shop'],65)
top('printer','Deposition table',[5.221,37.713],[5.969,36.009,1.291],'The rotor fixture indexes each vane under the deposition head. A finished part still needs a dimensional check before assembly.',undefined,56)
top('lathe','Machine bench',[4.906,37.317],[7.041,37.822,1.187],'The short spindle accepts valve stems and hinge pins. The chip pan keeps swarf out of the return air and the neighbouring drone assembly.',undefined,58)
top('materials','Reclaim and feedstock',[4.624,36.701],[5.971,39.431,1.095],'Keep recovered stock separate from the certified billet drawers. A melted hull patch cannot be assumed to have its old strength.',undefined,62)
top('droneline','Repair drone assembly',[4.294,34.823],[5.787,31.585,1.121],'The D8 line takes a frame through track fitting and controller installation. Build a replacement for a lost unit here. Check it on the rollers before adding it to the working six.',['shop'],62)
top('chassis','Chassis and tracks',[4.675,32.98],[5.11,31.712,1.19],'The bare side members on the left become a rolling chassis in the second fixture. A pair of end stops checks that the crawler will clear a service opening.',undefined,58)
top('droneTest','Acceptance rollers',[5.529,33.037],[7.092,33.692,1.088],'Run the treads against braked rollers and check steering under load. The fixture carries a test frame. Working drones return to D1 after acceptance.',undefined,60)
top('parts','Electronics bins',[5.238,33.976],[3.291,32.818,1.113],'Local fabrication can replace a frame or a cover. A failed imager, drive or logic module draws on the spares carried from port.')
top('topside','Refuge junction',[0,40.815],[.18,46.358,1.17],'The relief and rescue cabins open off the gangway before it passes between the B6 beds. Read the bank indicators here without crossing a launch cover.')
top('strikeWatch','Long-range indicators',[-.173,66.389],[.849,68.571,1.095],'The deep banks have separate telltales aft. A suspect indication goes to defence for isolation. The gallery has no firing control.',undefined,64)
top('escapeTop','After descent',[0,69.679],[0,71.798,.567],'The third ladder descends just forward of the field room. It gives the repair party a way down after a casualty at the crew junction.')
group='Service deck'
const low=(...args)=>walk(...args.slice(0,5),undefined,'service',args[5])
low('serviceFore','Service landing',[.02,39.36],[.35,37.45,.838],'The deck changes height in two steps. Press E beside a ladder to ascend and Q to descend. Only 1.72 metres separate the sole from the overhead here.')
low('serviceRun','Bridge inspection passage',[.28,46.32],[-.845,47.5,.98],'Check the B2P repeater above the Bridge at S47.5, then turn to compare B2S. The B7 sight glasses are on D1 at S41.',69)
low('galleryP','Port feed gallery',[-1.822,51.689],[-5.326,50.525,.892],'Five local taps report to the converter watch one deck below. This landing keeps the crew out of the pressure aisle during a feed check.')
low('galleryS','Starboard isolation',[5.609,51.82],[5.779,50.434,.785],'The guarded handles let a technician tag the suspect feed and compare its indication with the matching port tap.',63)
low('junctionLow','Above the cross-aisle',[.062,49.22],[-.269,51.92,.753],'The first transverse service run fits in the gap between beds two and three. The wide route for a stretcher is underneath.')
low('airPlant','Air recirculation',[-2.803,62.238],[-6.723,61.747,.824],'The port return filters collect lint and workshop dust. Their change dates go in the same watch log as the two forward life support racks.')
low('reclaim','Water recovery',[6.583,62.324],[3.87,61.537,.809],'Five pairs of service canisters separate the dirty return from condensate ready for testing. Reclaimed water waits for clearance before transfer to crew storage.')
low('aftLadder','After ladder',[0,69.831],[0,71.736,.724],'Step up to the magazine gangway or down to the drive lock. The docking tube is a separate descent from the crew deck.')
group='Jeffries tubes'
for(const [side,d,label] of [['P',-1,'Port'],['S',1,'Starboard']]){
 low('jtbow'+side,label+' rail tube',[.96*d,39.25],[2.68*d,39.05,1.05],'The raised grating clears the sealed B1 bed. Follow the inboard run to the breech crossover and take the outer rail to the picket bay.')
 if(d>0)walk('jtwaistS','Starboard array tube',[8.68,51.47],[12.85,51.47,.544],'Look outboard from the open array door. The overhead tray leads past the beam isolator to the converter taps and the array.',['jtwaistS'],'service',83)
 else low('jtwaist'+side,label+' array tube',[6.58*d,51.51],[8.36*d,51.47,.73],'The feed taps end at the tube door. Follow the trough outboard to the converter and the electronic array.')
 if(d<0)walk('jtwingP','Port torch tube',[-8.72,62],[-13.71,62,.512],'The port heat run passes the converter jacket and the cold side of the torch. Follow the grating outboard to the turn at the wing.',['jtwingP'],'service',85)
 else low('jtwing'+side,label+' torch tube',[6.64*d,62.17],[8.36*d,62,.75],'The outboard door leads to the heat plant, wing trackers and torch. The other door here takes the field route aft.')
 if(d>0)walk('jtkeelS','Starboard field tube',[7.74,63.31],[7.81,66.91,.584],'The first service panels on the way aft are the tether and lower rail. The return route turns inboard behind the starter.',['jtkeelS'],'service',84)
 else low('jtkeel'+side,label+' field tube',[7.74*d,64.07],[7.74*d,62.58,.58],'Looking forward from the field tube. The open door leads to the after crossing. Turn around to follow the field run to the stern.',78)
}
group='Crew deck'
walk('ladderP','Forward ladders',[-3.434,38.978],[-1.544,37.596,1.832],'The paired ladders leave a clear cross-passage behind the rungs. Step under a well and use E to ascend. The lower pressure seal stays clear.')
walk('flightHall','Port cabin passage',[-3.36,37.62],[-3.907,33.98,1.37],'Follow the port passage past the fire bottle to the B1P isolation panel. The bed stays sealed behind the outboard wall.',undefined,'deck',64)
walk('watchHall','Starboard cabin passage',[3.36,37.62],[3.907,33.98,1.37],'The starboard cabin opens off this passage. Continue forward to the B1S isolation panel or return to the ladders for the crew junction.',undefined,'deck',64)
walk('wash','Port cabin ensuite',[-5.794,36.344],[-4.622,36.456,.959],'Vacuum head forward, basin aft and shower above. One drain serves the compartment. The sliding door clears the berth ladder.',['washP'])
walk('washS','Starboard cabin ensuite',[4.677,36.194],[4.635,37.296,1.097],'A small fold-down basin and mirror sit beside the medical bay. The recovery circuit lifts the wash water to D2.',['washS'],undefined,86)
walk('locker','Personal lockers',[-5.89,37.118],[-5.819,39.442,1.256],'Each watch has a full-height locker. Clothing and small effects stay on the dry side of the ensuite.')
walk('shutter','Privacy shutters',[5.755,37.345],[6.811,36.525,1.325],'Check the middle rack from the cabin side of the medical screen. A latched shutter blocks ordinary monitoring. Breach, fire, medical collapse and a direct call still get through.',['privacy5'])
walk('aidRoute','Medical bay approach',[3.369,38.561],[6.907,38.521,1.154],'Bring the rescue chair through the starboard cabin door. Stop the scanner and clear the marked working side of the couch.',['cabinS'])
walk('sightGlass','B7P sight glass',[.32,40.67],[-.877,41.06,1.45],'Check B7P at S41. The matching B7S glass is on the opposite wall. The Bridge passage turns to port just aft of the risers.',undefined,'deck',62)
walk('seal','Spine isolation',[0,51.37],[0,52.79,1.279],'The closed doors isolate the section between the converters and the heat controls. One outboard bypass can keep a repair party moving.',['plantP','plantS'])
walk('aftPlant','After converter panel',[10.556,50.549],[11.101,52.066,1.301],'The aft starboard panel shows converter output, cartridge mass and usable fraction. The other three units can stay online while this one is isolated.')
walk('diagnostics','Environmental panel',[4.636,51.787],[5.32,50.106,1.29],'Check oxygen and water indications first. A simultaneous change on both sides can point to a shared service fault.',['plantS'])
walk('backuphelm','Relief bridge',[-14.215,51.95],[-14.215,50.28,1.18],'At the port end of the converter crossing, two crew can take over steering, thrust, navigation, communications and local defence. Long-range release stays on the Bridge.',['alcoveP'],'deck',76)
walk('trauma','Casualty station',[13.174,51.704],[14.345,51.016,1.16],'Use the wrap and rescue chair beside the oxygen rack. Unfold the rigid litter at the four anchors just outside the door. It cannot make the turns to Medical.',['alcoveS'])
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
cut('watchPlan','Bridge plan',[0,10.35,46.66],[0,-1.83,46.65],-.91,'The captain sits on the centreline. Sensors and Engineering are to port, Helm and Defence to starboard. Navigation faces aft beneath the common plot.',36,main+' protection')
cut('quarters','Cabins and galley',[0,12.49,37.47],[0,-2.17,37.46],-.98,'The two three-tier cabins share a crossing. Food stays to port and medicine to starboard. The ladder pair leads to the mess and workshops.',42,main)
cut('ring','Damage control circuit',[-.48,26,56.24],[-.48,-2,56.2],-1.07,'With the spine sealed, follow the port bypass to the converter crossing. Turn outboard at the crossing to reach the Relief bridge through its own door.',42,main)
cut('aidPlan','Relief bridge and casualty station',[-.48,21.6,51.11],[-.48,-2,51.1],-.88,'The Relief bridge opens onto the port end of the crossing. Follow the route inboard past the bypass seal and across the ship to the casualty station.',48,main)
cut('afterPlan','After pressure rooms',[0,17.3,69.172],[0,-2,69.16],-1.05,'From port to starboard, trace the repair lockers, suit store, boarding trunk, workshop and signals supply route.',47,main)
cut('repairPlan','Repair party route',[-14,7.31,76.549],[-7.624,-1.541,71.621],-.906,'A full-height passage runs from patch stores to the ready rack. Bed B5 separates it from the suit store. The two teams meet in the cooling aisle.',40,main+' beds')
cut('robotPlan','Drone production',[5.147,8.183,35.632],[5.16,2.439,33.155],3.646,'A bare chassis enters the long bench at the inboard end. Track testing is outboard, beyond the cassette station. Components return to the bins opposite.',44,crown)
cut('machinePlan','Parts manufacture',[4.192,8.154,35.992],[5.39,2.543,37.789],3.612,'Billet and polymer drawers feed separate machines. The access aisle stays open between the ladder landing and the clean assembly room.',44,crown)
cut('offwatch','Crew commons',[-8.893,10.442,40.336],[-5.137,2.373,35.567],3.571,'The mess shares a partition with the exercise and listening room. Five places let the ten crew eat in two sittings.',47,crown)
group='Structure'
cut('frames','Load paths',[-54,29,21],[0,0,45],3.13,'Isolated structure study. The bow saddles hold the two fixed lines, the keel cradles support the beds and the after ties carry loads from the paired torches.',54,'frames thrust yoke breech')
cut('yoke','Bore saddles',[-16,14,2.72],[-5.89,0,14.373],1.25,'The slideways run inside paired longitudinal members. Eleven transverse saddles support each tube. The orange collars leave a clear route for the side conduits.',45,'frames breech')
cut('breech','Fixed rail breech',[-9.92,4.45,32.929],[-5.888,0,28.94],1.52,'The end drum finishes ahead of B1P. The striped datum measures one metre. The two hard points take the load into the framing on either side of the tube.',44,'breech frames')
cut('receiver','Sled receiver',[4.436,8.718,26.97],[0,.02,31.799],1.371,'Four buffered guides line up the returning sled. The twin recovery drums sit behind the crosshead between the two B1 beds.',43,'yoke')
cut('cradle','Keel cradles',[-15.9,-7.5,40.33],[-6.34,-1.21,45.05],1.11,'Three crossmembers carry B2P over the keel. The narrow centre strap follows the outboard jacket below the cold line. B7P ends inboard at the turn into the Bridge passage.',46,'beds thrust frames loops')
cut('thrust','Torch load ties',[.175,13.332,86.628],[8.634,-.24,81.134],2.052,'Four saddles bridge the gap from the field service space to the starboard torch pack. The narrow inboard members end before the cold restart enclosure.',41,'thrust drive')
group='Engineering'
walk('engineeringPanel','Forward port converter panel',[-10.03,51.62],[-11.30,50.235,1.351],'Read the FP channel on the local board. Check the other three channels on the common bus before isolating this plant.',[], 'deck',69)
cut('liner','B2P · Flooded liner',[-8.99,3.42,47.91],[-7,.82,45.11],.91,'The centre screen holds graphite outboard of the water header and paired strainers. Water circulates through the gaps between pellets, shown enlarged here.',38,'beds')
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
cut('exploded','Three decks separated',[-74,39,40],[0,8.1,48],1.34,'Trace the D1 passage around the Bridge. The D2 inspection passage and D3 gangway stay on the centreline above it. Slide the cut to lift the roofs. The decks are spread apart for inspection.',42,main+' upper '+service)

group='Bridge'
walk('throne','Captain’s chair',[-1.19,47.18],[0,47.86,1.12],'Two steps raise the captain’s chair 280 mm above the deck. Use the port armrest for thrust and voice, and the starboard armrest to acknowledge a contact.',[],'deck',64)
// Direct the captain’s gaze down to the touch glass without moving the eye.
const commandEye=chairs.find(s=>s.id==='captain').eye
stations.push({id:'plot',seat:'captain',title:'Common command plot',group,mode:'walk',zone:'deck',eye:commandEye,target:[commandEye[0],spec.deck+1.137,commandEye[2]-.650],fov:56,text:'The captain’s return estimate also appears above the Navigation console. Change posture or isolate an after bank in Mission to compare the figures. Contacts belong to the exercise.'})
group='Quarters'
top('reliefBerths','Port relief cabin',[-5.05,42.40],[-6.78,41.20,.93],'Berths 07 and 08 sit across the aisle from the third cabin ensuite. Each sleeper has a restraint, a reading light and a screen. Berths 09 and 10 are across the gangway in the starboard rescue cabin.',[],68)
group='Off watch'
top('dryStore','Ration lockers',[5.66,41.96],[3.97,42.68,1.12],'Twenty sealed drawers carry the additional dry ration packs. The galley and these lockers together supply 960 person-days. Keep the raft hatch clear when taking stores.',[],69)
group='Rescue'
top('raft','Forward escape station',[3.88,42.40],[3.23,41.43,1.66],'Find two suits and six survival wraps. The overhead ring leads to the starboard raft. Its port twin has a separate release. Each takes six people.',[],78)
group='Sections'
cut('citadel','Bridge protection',[-7.75,6.95,43.8],[-.5,-1.64,46.85],-.93,'A 16 mm gap separates the 50 mm strike tiles from the 25 mm pressure liner. Inside, 15 mm of backing catches spall. Independent shutters guard the 1.2 m openings to port at S45.35 and aft on the centreline.',44,main+' protection')
group='Tankage'
cut('fuelCrown','Crown beds B6',[-4.2,18.1,39.8],[0,2.62,45.83],3.78,'Each B6 bed carries 50 t above the Bridge. The forward stop separates the beds from the relief and rescue cabins. The aft stop faces the six launch covers on each side.',48,'beds protection upper cells')
group='Machinery'
cut('converter','Forward converter',[5.8,-1.24,51.11],[10.82,.64,45.4],2.81,'At eye level in the starboard crossing with the intervening wall cut away. The 8.80 m machine stretches forward to station 41.02. Isolating it removes 450 GW and its remaining rod.',73,'power')
group='Flight'
orbit('sledCheck','Sled recovery gear',[-5.2,5.03,-14.44],[0,.19,-8.25],'Inspect the recovery rails and shield carrier before restoring the bow. A missing sled needs replacement at a berth.',['sled'],45)
group='Arrival'
stations.push({id:'transferLine',mode:'orbit',group,title:'Water connection',env:'berth',open:['fuelS'],eye:[8.9,-7.68,40.52],target:[6.47,-5.27,43.35],fov:51,text:'Use Systems → Service to open the starboard water coupling. Connect both lines and select Top up, then seal both before departure.'})
