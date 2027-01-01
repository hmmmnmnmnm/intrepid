import spec from './ship.json' with {type:'json'}

// The 101 internal work faces keep their original svc addresses. These are
// separate cuts and exterior cameras for the fittings each face operates.
export const equipment=[]
export const equipmentPortrait={}
const sockets=new Map(spec.hull.map(f=>[f.id,f]))
const panels=new Map(spec.access.map(a=>[a.id,a]))
const zero=[0,0,0]
const moon={env:'moon'},rings={env:'rings'},belt={env:'belt'},apron={env:'berth'}
const train={focus:'battery',open:['battery']}
const bay=gate=>({focus:gate,open:[gate]})
const ground=gate=>({...apron,...bay(gate)})
const cut=(section,only)=>({mode:'cutaway',section,only:only.split(' ')})

// Widths in multiples of the desktop frame height. Long rails and arrays
// need extra room across the narrow axis. Avoid extreme wide angles by
// moving the lens back in open space. Keep the apron camera above ground.
const phoneAspect=390/844
const width={
 B1P:1.25,B1S:1.05,B2P:1.16,B3P:1.31,B3S:1.12,B4P:1.11,B4S:1.03,
 B5S:1.42,B6P:1.12,B6S:1.16,R1P:1.37,R1S:1.48,R2P:1.4,R2S:1.1,
 fixedP:1.12,forwardS:1.14,aftS:1.21,strikeP:1.15,
 emForeP:1.08,emForeS:1.58,emWaistP:1.52,emWaistS:1.06,emQuarterP:1.13,
 emQuarterS:1.46,decoyLowerP:1.49,decoyUpperP:1.09,decoyUpperS:1.14,
 trackForeP:1.29,trackForeS:1.49,trackUpperS:1.31,trackLowerP:1.14,trackOutboardS:1.11,
 trackQuarterP:1.16,rangeP:1.13,purgeP:1.22,picketS:1.24,
 fuelP:.92,fuelS:1.12,react2S:1.13,scoopP:1.08,
 anchor1S:1.16,anchor2P:.98,anchor2S:.98,transomP:1.15,
 finP:1.27,finS:1.36,torchP:1.57,torchS:1.15,ventP:1.1,ventS:1.14,
 intake1P:1.13,intake2P:1.1,intake3P:1.17,intake5P:1.12,
 intake2S:1.54,intake5S:1.23,sled:1.46,lift:.94
}

// Offset from the surveyed fitting. X points outboard on either side,
// Y up, Z aft. Housing studies share a datum with their Access counterpart.
function shot(key,title,eye,target,fov,text,extras={}){
 const fitting=sockets.get(key),panelId=fitting.station,panel=panels.get(panelId)
 const id='fit'+key,[x,y,z]=fitting.p,sign=Math.sign(x)||1
 const offset=([u,v,w])=>[x+sign*u,y+v,z+w].map(n=>+n.toFixed(4))
 const view={id,panelId,group:panel.kind,mode:'orbit',env:'earth',title,
   eye:offset(eye),target:offset(target),fov,text,...extras}
 equipment.push(view)
 const span=Math.tan(fov*Math.PI/360)*(width[key]??.8)/phoneAspect
 const lens=Math.min(80,Math.round(Math.atan(span)*360/Math.PI))
 const distance=(lens<80||view.env==='berth')?1:Math.max(1,span/Math.tan(lens*Math.PI/360))
 const mobileEye=view.eye.map((n,i)=>+(n+(n-view.target[i])*(distance-1)).toFixed(4))
 equipmentPortrait[id]={eye:mobileEye,fov:lens}
}

// Defensive mounts. The same bearing carries the two barrels. Present the
// trunnions, traverse ring and muzzle from different heights along each row.
shot('B1P','B1P · Twin emitters',[4.51,2.91,-5.33],[0,0.22,-0.56],40,
 'Look into the two emitter heads above the port picket bay. The pair elevates together.',train)
shot('B1S','B1S · Shoulder guard',[6.7,2.1,8.4],[0,.12,-1.55],39,
 'Follow the shoulder forward from B1S to the higher rail mount above the forward deck.',{...moon,focus:'battery'})
shot('B2P','B2P · Beam traverse ring',[4.51,1.05,1.25],[0,-0.07,0.15],44,
 'The lower collar stays fixed to the hull as the housing turns on its bearing.',{...train,...rings})
shot('B2S','B2S · Flank coverage',[-1.4,5.8,-8.3],[0,.1,1.76],43,
 'Look aft along the starboard beam mounts. The magazines occupy the strip inboard of the row.',train)
shot('B3P','B3P · Above the arrays',[12.85,3.16,-5.8],[2.32,-0.95,-0.31],39,
 'Look back over the high port face to the trained pair above the shoulder.',train)
shot('B3S','B3S · Drive approach',[-2.67,3.69,6.2],[0,0.07,-0.48],40,
 'Look forward from the drive housing across the back of the after mount.',{focus:'battery',...belt})
shot('B4P','B4P · Bow underside',[3.8,-2.4,-7.2],[-.13,0,.4],45,
 'This low pair sits between the forward landing wells and the methane collectors.',{...train,...moon})
shot('B4S','B4S · Forward clearance',[-2.49,-3.65,-5.21],[0,-0.11,-1.21],50,
 'On the ground the forward struts extend beside the stowed ventral mount.',apron)
shot('B5P','B5P · Keel guard',[-4.5,-3.63,-6.44],[0,-0.18,0.22],42,
 'The waist pair occupies the shallow strip between the central vents and the rod receivers.',{...train,...belt})
shot('B5S','B5S · Lower bearing',[4.25,-1.63,4.63],[0,-0.19,0.66],40,
 'View the trunnions from outside the waist. The fixed collar meets the sloped belly plating.',train)
shot('B6P','B6P · Torch defence',[1.46,-4.2,7.75],[0,0,-.42],38,
 'Look into the aft emitter pair. The rail carriage sits farther forward on the same side.',{...train,...rings})
shot('B6S','B6S · Under the drive',[6.2,-3.94,-6.83],[0,0.05,1.71],43,
 'The outer skin curves up toward the starboard nozzle behind the last beam pair.',{focus:'battery'})
shot('R1P','R1P · Twin carriage',[5.45,2.4,6.47],[0,-0.1,-1.67],42,
 'Sight along the moving carriage from behind. The elevated rail assembly turns above the low beam row.',train)
shot('R1S','R1S · Rail profile',[12.5,4.48,-1.58],[0.08,0.3,-2.28],43,
 'Seen abeam, the forward rails project beyond their circular support over the bow.',{...train,...moon})
shot('R2P','R2P · Below the strike bank',[6.78,-3.38,7.1],[0,0,-.7],44,
 'Look beneath the aft magazine at the rotating rail assembly and its clear space under the hull.',train)
shot('R2S','R2S · Rail mouths',[3.22,-8.1,-11.21],[0,-0.93,-3.63],43,
 'Both rails share an underside mounting outboard of the transfer collar. Look toward their forward tips.',{...train,...rings})
shot('fixedP','Port muzzle',[3.74,-2.99,-35.26],[0,-0.15,-26.69],37,
 'Sight into the port rail channel past the successive layers of its armour.')
shot('fixedS','Starboard rail stop',[-2.77,3.28,-4.47],[0,.1,.88],43,
 'The end stop closes the straight rail line ahead of the sealed B1S bed. The side frame carries the load.',cut(1.41,'frames breech'))

// Magazine banks. Two eyes are down among the rows. The oblique sections
// show how the mixed and strike sleeves occupy the hull below the lids.
shot('forwardP','Forward row hinges',[4.37,4.38,-2.7],[1.1,0,-.65],45,
 'Look across the single row of six independent covers aft of B6P.',bay('forward'))
shot('forwardS','Short forward bank',[-2.95,8.62,-1.98],[-.22,.02,0],37,
 'Look aft over B6S to the six cells in the starboard forward bank.',{...bay('forward'),...moon})
shot('aftP','Aft sleeve depth',[7.47,3.05,4.74],[.7,-1.61,.18],44,
 'This section removes the skin around the port bank. Compare the height of a cell with the row pitch.',cut(4.25,'cells ordnance'))
shot('aftS','Aft bank coaming',[5.65,7.53,9.65],[0,0,-.84],44,
 'The raised frames around the aft mixed cells end where the narrower strike group begins.',bay('aft'))
shot('strikeP','Port strike wells',[-.89,12.9,1.04],[0,0,.09],43,
 'Count four wells across each row in this narrower field. The two strike banks hold forty-eight positions.',{...bay('strike'),...rings})
shot('strikeS','Strike canisters',[-4.7,3.5,-4.26],[-1,-.79,-.8],40,
 'The section exposes the marked tops of the canisters and the sleeve walls below them.',cut(3.78,'cells'))

// Side arrays and optics. The edge trackers are only 1.68 m apart.
// Frame one against the other from along the chine and isolate the second.
shot('emForeP','Port bow array',[6,.88,-9.3],[0,0,.25],39,
 'The long electronic face follows the widening bow. Look down the line of eight separate segments.',moon)
shot('emForeS','Starboard array edge',[4.94,0.43,6.69],[0.59,-0.14,3.21],41,
 'The forward array ends above the registry. Its last segments point aft toward the purge vanes.')
shot('emWaistP','Port waist segments',[4.8,-2.3,-1.72],[0,.03,-.32],39,
 'These eight segments sit low on the side armour. The next face is set higher on the quarter.')
shot('emWaistS','Lower electronic face',[6.4,.84,7.25],[0,.6,.88],43,
 'Look forward along the starboard armour from the upper face to the waist array.',rings)
shot('emQuarterP','Port upper face',[7.3,2.84,-4.95],[0,-.34,-.86],39,
 'The upper array follows the port shoulder just below a row of six decoy shutters.',belt)
shot('emQuarterS','Quarter segment edges',[4.3,-1.38,3.16],[0.23,0.28,0.63],39,
 'From just below the rim, follow the starboard quarter segments around the slight turn of the shoulder.')
shot('decoyLowerP','Lower cassette feed',[3.61,-2.49,-0.68],[0.06,0.38,0.06],41,
 'The vertical feed turns under the floor of the port service passage and divides into six branches.',cut(1.24,'tubes stations harness distribution fitting'))
shot('decoyLowerS','Lower starboard cassette',[4.06,-5.65,-5.13],[.12,.13,.82],40,
 'The starboard bank sits under the waist array and outside the landing well.',moon)
shot('decoyUpperP','Upper port cassette',[3.15,5.32,2.83],[0.04,-0.33,0],39,
 'The six upper shutters face away from the deck edge, just below the after beam mount.')
shot('decoyUpperS','Starboard decoy arc',[6.38,3.82,-6.95],[0,.12,.92],42,
 'The upper row follows the break in the shoulder above the fixed electronic array.',rings)
shot('trackForeP','Port bow tracker lead',[0.83,-2.43,-3.91],[-0.78,0.33,0.51],41,
 'Two short leads run through the lower lip of the rail mouth to the fore tracker.',cut(1.41,'harness stations frames distribution fitting tubes'))
shot('trackForeS','Bow optic housing',[-1.32,-2.01,-1.83],[0,-0.41,0.14],38,
 'The starboard tracking window sits on the lower bevel of the rail mouth.',belt)
shot('trackAftP','Port stern eye',[2.5,-0.97,1.96],[0,0,0],31,
 'The aft tracker occupies the shallow recess above the pressure door handle.')
shot('trackAftS','Stern sight line',[-2.83,1.85,5.19],[-.58,-.35,0],37,
 'Look across the two tracking windows between the drive housings.',moon)
shot('trackLowerP','Port belly window',[1.17,-2.45,1.19],[.06,0,.09],39,
 'The lower tracker looks out between the service coupler and the forward rod receiver.')
shot('trackLowerS','Under the waist',[-3.47,-4.97,2.45],[.05,.07,-.6],44,
 'Seen from below, the starboard tracker shares the underside with the water socket and cooling vents.',rings)
shot('trackUpperP','Port dorsal tracker',[-2.1,3.28,-7.1],[0,-0.22,1.51],49,
 'Look over the port dorsal eye toward the taper of the central afterbody.',belt)
shot('trackUpperS','Starboard dorsal eye',[1.09,2.13,1.87],[0,.05,0],37,
 'A low housing lifts the starboard tracking window above the plating behind the strike bank.')
shot('trackOutboardP','Port edge pair',[2.43,1.16,-3.89],[0,0,.56],34,
 'Follow the chine aft from the forward window to the second tracker at the edge of the wing.')
shot('trackOutboardS','Starboard edge eye',[2.06,-.36,-.53],[0,0,.02],38,
 'The forward of the two starboard windows looks almost directly abeam.',moon)
shot('trackQuarterP','Port quarter feeds',[2.96,3.33,1.7],[-1.28,0.3,-0.71],41,
 'The two short branches leave the wing passage a little over a metre and a half apart.',cut(.68,'tubes stations harness distribution fitting'))
shot('trackQuarterS','Quarter sight line',[3.9,1.64,5.22],[0,.07,-.53],37,
 'Look forward from the narrowing afterbody along the two starboard outboard windows.',rings)
shot('rangeP','Port rangefinder',[1.99,0.18,0.89],[0,0,0],34,
 'Look across the four closely spaced optical windows in the port shoulder.')
shot('rangeS','Starboard optical bench',[4.1,-1.03,-5.12],[0,.01,-.91],34,
 'The four windows sit just aft of the purge vanes. The two fittings follow the same slope.',belt)
shot('picketP','Port picket optic',[2.44,-0.91,-12.82],[-0.78,-0.02,-9.09],37,
 'Three optical windows sit in the nose of the folded craft. Release the picket to clear the cradle.',{...moon,focus:'picketP'})
shot('picketS','Starboard picket deployment',[29.8,11.08,-24.91],[12.06,2.76,-8.17],44,
 'The picket moves outboard before it flies forward of the cradle. Its three lenses face the bow.',bay('picketS'))
shot('purgeP','Port purge vanes',[3.56,1.72,-2.17],[0,0.09,0.1],38,
 'Three horizontal purge vanes share a single frame just ahead of the port rangefinder.')
shot('purgeS','Starboard purge group',[3.64,1.1,4.22],[0,0,.69],39,
 'Look ahead from the rangefinder to the three purge vanes between it and the forward array.',moon)

// Ground service. Gate IDs at the after receivers put the side before
// the number. On each approach allow for the fully extended landing pads.
shot('fuelP','Dry carbon doors',[1.44,-3.8,-2.43],[0,-.33,.12],41,
 'Look up through the split dust gate. Dry graphite enters on the port side of the keel.',ground('fuelP'))
shot('fuelS','Water hose seat',[-0.32,-2.4,0.02],[0,-0.34,0],43,
 'Three stops locate the hose fitting. The smaller bond and bleed connections flank the socket.',ground('fuelS'))
shot('reactP','Port rod guide',[.3,-1.5,-.58],[0,-.33,0],49,
 'The forward converter takes a single synthetic diamond cartridge through this port guide.',ground('reactP'))
shot('reactS','Starboard loading line',[2.17,-3.35,3.8],[0.21,-0.31,-0.74],45,
 'The forward rod receiver lies between the scoop and the central starboard landing well.',ground('reactS'))
shot('react2P','Aft converter access',[1.44,-2.94,2.04],[0,-.32,-.24],38,
 'Look forward beneath the aft port receiver toward the central landing supports.',ground('reactP2'))
shot('react2S','Aft rod seal',[2.21,-3.67,-2.01],[0.05,-0.32,0.23],43,
 'The covers of the starboard cartridge receiver part just aft of the central landing struts.',ground('reactS2'))
shot('scoopP','Port fuel scoop shutters',[3.13,-1.76,-4.11],[0,0,0.39],38,
 'Six horizontal shutters close across the port scoop outside atmospheric flight.',apron)
shot('scoopS','Starboard fuel scoop fairing',[4.55,-3.1,-4.72],[-.08,.09,.81],42,
 'The starboard fairing carries the intake aft to the separator beneath the crew deck.',{env:'jovian'})
shot('gear1P','P1 · Bow legs',[5.11,-4.31,-5.53],[0,-3.3,0.38],54,
 'Look past the forward foot toward the paired telescoping supports under the bow.',apron)
shot('gear1S','S1 · Shared foot',[-3.15,-5.22,-2.82],[0,-5.45,0],44,
 'From apron height, follow the two lowest sleeves into their shared landing foot.',apron)
shot('gear2P','P2 · Outer support',[7.42,-4.14,2.4],[0,-3.5,0.21],51,
 'The wide midships pair takes its load near the outer edge of the machine spaces.',apron)
shot('gear2S','S2 · Stowed pad',[3.48,-6.21,-3.94],[0,-.82,.11],39,
 'In orbit the foot tucks against the underside, between the two rod receivers.',moon)
shot('gear3P','P3 · Aft stance',[-5.87,-3.37,5.94],[0,-3.38,-0.13],49,
 'View the aft port leg from between the torches. Its foot clears the curve of the afterbody.',apron)
shot('gear3S','S3 · Upper sleeves',[3.38,-3.37,-1.06],[0,-2.02,.1],47,
 'Look up the starboard sleeves to the point where the struts enter the after well.',apron)

// Docking hard points and the centreline ventral run.
shot('anchor1P','Port forward hard point',[2.48,-2.84,-1.35],[0,0.02,0.38],43,
 'The first port anchor sits ahead of the lift. Compare the anchor clearance with the sliding keel doors.',ground('lift'))
shot('anchor1S','Forward cradle spacing',[-4.01,-7.88,-2.83],[-2.34,.16,1.22],46,
 'The forward pair of hard points straddles the centreline on the bow side of the lift.',moon)
shot('anchor2P','Port collar clearance',[3.42,-4.53,3.06],[-1.14,0,.07],42,
 'Look inward from the aft port anchor toward the perimeter of the docking ring.')
shot('anchor2S','Starboard rear anchor',[3.6,-5.82,3.57],[-0.4,0.03,0.2],41,
 'The docking tube seats into the hull between the rear hard points.',{env:'dock',open:['station'],focus:'dock'})
shot('ventP','Port vent plumbing',[-7.1,-2.6,3.65],[-.15,2.2,1.4],47,
 'Follow the riser down just aft of the bridge. The feed turns forward beneath the armour to the seven port vanes.',cut(1.13,'harness loops stations distribution fitting tubes serviceDeck'))
shot('ventS','Keel cooling pair',[3.35,-3.98,-2.56],[-1.56,0,.06],43,
 'Look across both vent chambers from beneath the starboard service sockets.',rings)
shot('thermalP','Port heat exchange',[1.38,-3.49,7.88],[0,-.08,-2.32],37,
 'The long port slat bank rises with the underside of the central tail.',moon)
shot('thermalS','Afterbody slats',[1.82,-5.79,4.43],[0.08,0.24,2.7],43,
 'The slats follow the rising skin of the afterbody. Each set ends just short of the next panel.')
shot('hatchP','Port pressure seal',[0.03,-0.25,4.63],[0,-0.09,0],39,
 'The hatch frame sits inboard of the port louvres and below the stern tracker.')
shot('hatchS','Starboard transom door',[4.91,-2.81,9.6],[-0.7,0.34,0.53],39,
 'Look across the pressure doors in the recess between the two torches.',rings)
shot('transomP','Port tail grille',[-1.22,1.01,4.47],[0,0.08,0],44,
 'The seven slats end just inside the turn toward the drive collar.')
shot('transomS','Recessed stern vents',[-3.89,-1.49,5.77],[-.52,.03,0],38,
 'The starboard grille fills the space between the pressure hatch and the inner wall of the drive housing.',moon)
shot('finP','Port stabilizer foot',[5.54,3.6,-7.93],[0,1.08,0.34],45,
 'Follow the sweep of the port stabilizer up from the drive housing and its bank of cooling slots.')
shot('finS','Starboard stabilizer',[14.9,3.23,13.5],[0,1.61,0.01],42,
 'Seen from astern, the stabilizer rises over the upper intake on the curved drive housing.',rings)
shot('torchP','Port nozzle collar',[-3.5,-1.05,9.9],[0,-0.13,0.03],43,
 'Look into the nozzle from just inside its axis. The annular collar joins it to the drive pack.')
shot('torchS','Starboard exhaust rim',[9.52,4.83,10.42],[0,.08,-1.64],39,
 'The outer casing folds around the nozzle below the root of the starboard fin.',belt)
shot('cool1P','Forward cooler slots',[5.1,5.4,-2.46],[0.85,0.02,0.06],41,
 'The five forward slots span the port drive housing where it rises out of the shoulder.')
shot('cool1S','Cooler approach',[-2.34,3.01,-6.4],[0,.19,1.5],37,
 'Look along both groups of slots toward the leading edge of the starboard stabilizer.',moon)
shot('cool2P','Aft coolant branch',[6.82,3.74,4],[1.68,-2.39,0.09],46,
 'The vertical feed reaches up beside the port drive before turning inboard to the second bank.',cut(6.15,'drive harness loops stations distribution fitting'))
shot('cool2S','Cooling bank profile',[6.78,4.1,-2.71],[0,0.01,0.18],41,
 'Seen abeam, the rim stands above the curved upper surface of the drive pack.',rings)

// Different facets face opposite sides of a nacelle. A negative first
// coordinate puts the camera in the gap between the two drive packs.
shot('intake1P','Outer port inlet',[4.71,-3.99,-3.17],[0,0,0.42],40,
 'Look across the six leaves where the port drive bends below the outboard armour.')
shot('intake1S','Starboard inlet row',[6.82,-5.68,7.14],[0,.06,1.82],42,
 'Look forward below the outer shutter bank toward the trailing edge of the wing.',moon)
shot('intake2P','Port inner throat',[-4.03,-3.23,-4.32],[0.71,0.36,0.21],40,
 'The port drive coil sits above four short blades and two full-length leaves beside the landing well.',cut(1.47,'drive fitting distribution harness tubes'))
shot('intake2S','Inner intake linkage',[-2.32,-2.72,1.59],[-0.14,0.18,0.08],35,
 'Follow the starboard feed as it splits into six branches, one for each blade of the inner shutter.',cut(1.15,'stations tubes harness distribution fitting drive serviceDeck'))
shot('intake3P','High port intake',[5.12,3.52,-2.02],[0,0.45,-0.15],38,
 'The high intake sits outboard of the stabilizer, above the aftermost lower bank.',moon)
shot('intake3S','Upper starboard vanes',[4.21,2.02,-7.21],[0,0.45,0.72],40,
 'Look down the aft outer bevel at the upper bank of six shutters.')
shot('intake4P','Lower port vanes',[7.64,-3.72,6.92],[0,0.72,1.47],45,
 'Compare the angled lower bank with the broad lip of the port exhaust.',belt)
shot('intake4S','Starboard drive flank',[6.53,-3.42,-6.71],[0,1.17,.52],47,
 'Both the lower intake and the upper bevel narrow as they approach the exhaust.')
shot('intake5P','Port exhaust approach',[-3.71,-2.53,1.2],[0,-0.02,0.04],41,
 'Look up at the inlet on the inboard bevel of the port nozzle.',rings)
shot('intake5S','Aft shutter manifold',[-3.05,-4.97,0.92],[-0.24,0.56,0.08],39,
 'This branch runs out from the tail passage to the last shutter group beside the starboard nozzle.',cut(1.12,'drive stations distribution fitting tubes harness'))

shot('sight','Forward optical sight',[2.35,3.52,-4.11],[0,0,0.18],40,
 'The centreline sight sits between the two rail pedestals on the crown of the forward deck.')
shot('trunk','Magazine cableway',[1.66,4.48,-5.28],[0,0,0.75],46,
 'Look along the raised centreline run separating the port and starboard banks.',{open:['aft'],focus:'aft'})
shot('sled','Recovery crosshead',[-6.92,5.87,12.05],[0,0.19,3.81],44,
 'The recovery drums sit behind the crosshead. The guides bring the returning sled into line between the fixed rails.',cut(1.63,'yoke'))
shot('lift','Lift suspension',[-4.82,-4.98,2.51],[0,-3.17,0.43],60,
 'Look up from beside the platform toward the open keel doors. The inner passage stays sealed while the car descends.',ground('lift'))
shot('dock','Collar capture',[4.57,-2.82,-3.54],[0,-1.06,.13],43,
 'With the station head seated against the hull, the outer hatch can open onto the docking tube.',{env:'dock',open:['station'],focus:'dock'})
