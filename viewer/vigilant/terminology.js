// Labels belong to the escort UI. Keep the paired model export, permanent
// view IDs, gate IDs and room numbers intact when changing the vocabulary.
import spec from './ship.json' with {type:'json'}

export const deckTitles={deck:'D1 · Crew deck',service:'D2 · Service deck',upper:'D3 · Upper deck'}
const names={
 command:'Bridge',watch:'Bridge · Tactical overview',backuphelm:'Relief bridge',bridgePass:'Bridge passage',
 flightHall:'Port cabin passage',watchHall:'Starboard cabin passage',
 b1Port:'B1P isolation station',b1Starboard:'B1S isolation station',
 berth:'Port cabin',berths:'Starboard cabin',wash:'Port cabin ensuite',washS:'Starboard cabin ensuite',
 galley:'Galley',mess:'Mess',medical:'Medical bay',trauma:'Casualty station',
 suits:'Port EVA room',workshop:'Workshop',relayS:'Signals office',dcport:'Damage control',
 transferLock:'Orbital transfer lock',engineering:'Engineering',drive:'Jump drive',
 topside:'Magazine gangway',plant:'Power plants',scoops:'Fuel scoops',water:'Fresh water',stern:'Plasma torches',
 galleryP:'Port feed gallery',galleryS:'Starboard feed gallery',serviceRun:'Inspection passage',
 resupplyP:'Repair lockers',droneline:'Crawler assembly',airPlant:'Air recirculation',
 routes:'Jeffries tube plan',watchPlan:'Bridge plan',watchService:'Bridge services',
 fitsight:'Forward optical sight'
}

export const tubeNames={}
for(const [key,branch] of Object.entries({bow:'rail',waist:'array',wing:'torch',keel:'field'})){
 for(const side of ['P','S'])tubeNames['jt'+key+side]=(side==='P'?'Port':'Starboard')+' '+branch+' tube'
}
const doors={
 watchP:'Bridge port shutter',watchS:'Bridge aft shutter',passageP:'Bridge passage seal',alcoveP:names.backuphelm,alcoveS:names.trauma,
 washP:names.wash,washS:names.washS,cabinP:names.berth,cabinS:names.berths,
 workP:names.suits,workS:names.workshop,officeS:names.relayS,fore:'Crew seal',
 liftIn:'Boarding lift door',scoops:'Fuel scoop shutters',...tubeNames
}
export const gateTitle=id=>doors[id]||spec.gates[id].title

// A room and its inspection camera may have different subjects. Only use
// the camera name for views of the room itself (not e.g. the ration lockers).
const purposes={
 command:'Fly the ship, plot jumps and coordinate defence from six stations on one armoured Bridge. The captain authorises long-range release from the raised chair on the centreline.',
 backuphelm:'Two crew can take over steering, thrust, navigation, communications and local defence if the Bridge is cut off. The Relief bridge has no long-range release.',
 junction:'Cross between the cabin passages at the forward ladders. Keep the route to the medical bay clear for stretchers.',
 sightGlass:'Check the B7 sight glasses and service risers at station 41. Follow the turn to port for the Bridge passage.',
 b1Port:'Check and isolate the sealed B1P tank from the forward end of the port cabin passage.',
 b1Starboard:'Check and isolate the sealed B1S tank from the forward end of the starboard cabin passage.',
 medical:'Receive patients from the casualty station. Park the autodoctor’s scanner against the outboard rail before transfer.',
 flightHall:'Reach the port cabin and galley from the forward ladders. Continue forward for the tank isolation station.',
 watchHall:'Reach the starboard cabin and medical bay from the forward ladders. Continue forward for the tank isolation station.'
}
export function compartment(c){
 const title=c.view==='engineering'?c.title:names[c.view]||c.title
 return {...c,title,
   purpose:purposes[c.view]||c.purpose,
   equipment:c.equipment.map(e=>e.replace('auto-doctor','autodoctor').replace('Wet cell 3','Cabin ensuite 3'))}
}

const descriptions={
 command:'The captain looks forward between two pairs of touch consoles. The bow display acts as a window. The view shifts as you cross the Bridge. Press X to sit.',
 watch:'The captain’s platform stands between the two aisles. Navigation faces the common plot to starboard of the aft shutter. The stern array is to port.',
 junction:'The port cabin leads to the galley and the starboard cabin to the medical bay. Go aft through the crew seal for the Bridge. Press E at a ladder for D2, then again for D3.',
 b1Port:'Read the water and carbon gauges on the outboard wall of the port cabin passage. The B1P tank stays sealed behind the isolation panel.',
 b1Starboard:'Use the starboard isolation panel to check the water and carbon feeds. The B1S tank stays sealed behind the outboard wall.',
 berth:'Three bunks share a cabin ensuite and individual lockers. The privacy shutters let through emergency alarms and calls by name.',
 berths:'Bunks four to six share the starboard cabin beside the medical bay. The cabin ensuite opens beside the ladder.',
 medical:'Bring a casualty through the starboard cabin door. The autodoctor’s scanner travels along the outboard rail, leaving the aisle clear.',
 drive:'The jump drive preserves velocity at transition. The coil sits between the field service racks. Recover both pickets and verify the tidal corridor before jumping.',
 plant:'Four 450 GW power plants flank the flooded beds. A sealed cross-aisle connects both pairs of converters.',
 routes:'Eight doors on the service deck lead to the Jeffries tubes. Follow the rail, array, torch or field run on either side. Press J to trace a route to a fitting.',
 foreHarness:'Follow the inboard run past the fixed breech to the shoulder. The raised grating clears the sealed forward tanks.',
 watchService:'Independent looms feed the six Bridge stations. Follow the gold trace along the starboard feeder to the forward display.',
 tankage:'Fourteen flooded beds carry 1,200 t. The two B6 beds carry 50 t each. The other twelve share 1,100 t in proportion to capacity.',
 spine:'The forward spine passes the B7 sight glasses and turns to port around the Bridge. Continue through the passage seal to the port converter aisle.'
}
export function labelView(view){
 const title=names[view.id]||tubeNames[view.id]||view.title
 return {...view,title,text:descriptions[view.id]||view.text}
}

// Preserve old names as search terms, including the former guide spelling.
// Docking, gun barrels and the maintenance network are distinct systems.
export const tubeTerms='Jeffries tubes Jefferies tubes service tubes maintenance tunnels crawlspace access'
const operations='operations watch starboard watch aft watch ops'
export const synonyms={
 command:'command deck command watch port watch flight watch flight control helm navigation integrated main bridge forward window viewscreen bow array panorama touchscreen tactical systems CIC combat information centre center '+operations,
 watch:operations+' tactical reverse view bridge services operations services',
 seatCaptain:'command chair armrests window viewscreen',seatNavigation:'navigator aft starboard jump planning tidal corridor',plot:'touchscreen command plot',
 seatSensor:'operations',seatSystems:'operations',seatOperations:'operations defense',
 watchPlan:'bridge plan flight and operations watch rooms',
 backuphelm:'reserve helm auxiliary emergency backup conning position relief conn relief helm steering course thrust communications defence battlebridge reliefbridge reliefhelm seatBattleHelm seatBattleDefence',
 flightHall:'port flight passage',watchHall:'operations passage starboard',
 b1Port:'b1Port B1 port flooded bed tank isolation panel',b1Starboard:'b1Starboard B1 starboard flooded bed tank isolation panel',
 bridgePass:'bridgePass port dogleg forward spine bypass',sightGlass:'B2P sight glass bed isolation B7 B7P B7S',
 bridgeSlice:'under the forward mounts',rackSlice:'cabin and works profile',
 foreEyes:'citadel optical sight glass bow tracking window observation ports',
 svcsight:'citadel optical sight bow sensor',citadel:'armour armor strike tiles pressure liner spall backing plug shutters',
 deckplan:'main deck full deck',dryStore:'starboard refuge',reliefBerths:'port refuge',routes:'full inspection circuit service runs',
 berth:'port sleeping racks bunks',berths:'starboard bunks sleeping racks',
 wash:'port wet cell washroom wash station shower head wc',washS:'starboard wet cell washroom wash station shower head wc',
 galley:'off-watch meal food kitchen',mess:'watch mess table crew lounge',
 medical:'med bay medical station medical scanner sickbay auto-doctor autodoctor',
 trauma:'first aid triage trauma station',suits:'eva and rescue suit bay suit racks pressure spacesuit helmet',
 relayS:'signals and records relay station',workshop:'repair workshop',dcport:'D8 damage control charger spider robots',
 drive:'jump coil jump field',plant:'four converters power plant',engineering:'converter watches power plant',
 topside:'refuge junction upper passage',airPlant:'air return air plant',reclaim:'waste recovery',galleryP:'port taps converter feeds',galleryS:'starboard taps starboard isolation',
 resupplyP:'patch lockers',resupplyS:'starboard locker gallery',droneline:'drone assembly robot',serviceRun:'bed inspection run service passage',
 water:'crew water potable drinking freshwater',scoops:'ventral intakes intake fuel scoops collectors methane gas shutters',
 debris:'aft stabilisers',fitfinS:'starboard stabiliser',
 stern:'twin torch housings engine exhaust vector nozzle',ride:'ride the boarding lift',jtwingP:'torch access tube'
}

// Expand standalone abbreviations before matching substrings (e.g. "scoops").
export function searchQuery(query){
 return query.replace(/^#(?=[a-z])/,'').replace(/\s*\+\s*/g,' ').replace(/^(0[123])([cps]\d\d)$/,'$1 $2').replace(/\bops\b/g,'operations').replace(/\bjefferies\b/g,'jeffries')
}

// The original door list indexes each gate's kind alongside the title. Give
// the list its own search labels while inheriting the live gate positions,
// interlocks and actions. Simulation kinds and permanent IDs stay unchanged.
export function doorDirectory(state){
 const rooms={watchP:'command',watchS:'command',passageP:'bridgePass',alcoveP:'backuphelm',alcoveS:'trauma',
   washP:'wash',washS:'washS',workP:'suits',officeS:'relayS',scoops:'scoops'}
 const gates=state.gates.map(gate=>{
   const view=rooms[gate.id]
   const room=view&&spec.compartments.find(c=>c.view===view)
   const address=room&&[room.id,room.id.replace('-','')].join(' ')
   const words=tubeNames[gate.id]?tubeTerms:[address,synonyms[view]].filter(Boolean).join(' ')
   return words?Object.create(gate,{kind:{value:gate.kind+' '+words}}):gate
 })
 return Object.create(state,{gates:{value:gates}})
}
