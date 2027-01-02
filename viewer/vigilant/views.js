import {labelView,deckTitles} from './terminology.js'
import {equipment} from './equipment.js'
import {cameras} from './framing.js'
import {longShot,logbook} from './locations.js'
import {panelName,panelTask} from './panel-name.js'
import {stations} from './stations.js'
import spec from './ship.json' with {type:'json'}
const ship=(id,title,eye,target,text,extra={})=>({id,title,eye,target,text,group:'Flight',mode:'orbit',fov:38,...extra})
const bank=(id,title,eye,target,text,focus)=>ship(id,title,eye,target,text,{group:'Mission',focus})
export const aliases={
 bridge:'command',ops:'command',operations:'command',cic:'command',helm:'seatPilot',
 reliefbridge:'backuphelm',reliefhelm:'backuphelm',battlebridge:'backuphelm',
 med:'medical',boarding:'lift',airlock:'suits',tubeplan:'routes',commandplan:'watchPlan',
 docking:'dock',crew:'berth',jump:'drive',power:'plant',surface:'landed',bays:'payload',
 intake:'scoops',hold:'workshop',lounge:'galley'
}
const list=[
 ship('orbit','Vigilant in orbit',[-65,38,-35],[0,0,42],'Look for the oxide-red bands and fin tips of Vigilant’s Red Watch livery. Drag to orbit and scroll to approach.'),
 ship('ringplane','High port quarter',[-79,51,-7],[0,0,43],'Look down the port armour seam toward the stern.',{env:'rings',fov:40}),
 ship('moonpass','Dorsal profile',[-22,104,123],[0,0,55],'Follow the spine from the raised tail fins to the forward sensor ports.',{env:'moon',fov:45}),
 ship('debris','Aft stabilizers',[-46,14,122],[0,1,64],'The outer stabilizers flank the two torch housings.',{env:'belt',fov:46}),
 ship('cloudbreak','Leading edges',[-72,30,-19],[0,-1,40],'The leading edges of the shoulders meet the bow armour ahead of the arrays.',{env:'atmosphere',fov:39}),
 ship('lowpass','Port beam',[-102,9,76],[0,0,52],'Follow the low profile of the hull between the bow and the aft stabilizers.',{env:'rocky',fov:36}),
 ship('apronBow','Under the bow',[-25,-6.9,-22],[0,-.9,16],'From the apron the shield sled and twin bores sit high above the forward landing pads.',{env:'berth',fov:47}),
 ship('stern','Plasma torches',[58,23,161],[0,1,66],'The two low torch housings sit under the stabilizers. The four converters feed a common power bus.'),
 ship('bow','Cold Bore bow',[-14,10,-56],[0,0,24],'The parallel bores and narrow gold line frame the shield sled.'),
 ship('flank','Long Shoulder',[-105,6,34],[0,0,48],'The silver shoulder follows the armour seam above the blue electronic arrays.'),
 ship('underside','Keel and service stations',[55,-62,-36],[0,-1,47],'Locate the two fuel scoops, divided fuel trunks, boarding lift, orbital collar and six stowed feet.'),
 ship('escort','With Intrepid',[-66,55,-76],[25,5,47],'SC-07 holds the far station. Both ships use true dimensions. The escort is 7.8 m longer and 1.6 m narrower.',{formation:true}),
 ship('alongside','Both ships at scale',[29,208,47.5],[29,0,48],'Intrepid and Vigilant at equal camera distance. Compare the scout’s swept wings and the escort’s armoured bow.',{formation:true,fov:32}),
 ship('landed','Caldera 09 apron',[-71,15,-51],[0,-1,46],'Six footpads support the escort. The ventral service covers and lift are enabled only on the apron.',{group:'Landed',env:'berth'}),
 ship('walkout','Walk the apron',[-21,-7.38,21],[0,-3,47],'Walk underneath the hull to reach the lift. The empty floor markings show the landing footprint.',{group:'Landed',env:'berth',mode:'walk',zone:'apron',fov:70}),
 ship('ride','Ride the lift',[0,-1.24,64.2],[0,-1.32,61],'L cycles the lock. The car waits for both inner thresholds to seal. Step off at the bottom or return to the deck.',{group:'Landed',env:'berth',mode:'walk',zone:'car',fov:78,focus:'lift'}),
 ship('approach','Approach the station',[6.4,-11.72,61.36],[0,-6.66,68.61],'I brings the transfer head onto the collar in two stages. Choose Transfer lock under Doors when capture is complete.',{group:'Orbital transfer',env:'dock',open:[],focus:'station',fov:52}),
 ship('transfer','Descend the docking tube',[0,-1.24,67.55],[0,-4.82,68.85],'Q descends the ladder to the closed station bulkhead. E returns to the crew deck. The hatch and collar are locked while the shaft is occupied.',{group:'Orbital transfer',mode:'walk',env:'dock',open:['station','dock'],fov:80}),
 ship('deckplan',deckTitles.deck,[-0.25,39,54],[0,-2,54],'Follow the forward spine past B7 and around the port side of the Bridge. The Relief bridge lies at the port end of the crossing. Choose Walk to enter the Bridge.',{mode:'cutaway',group:'Sections',section:-1.02,fov:49,only:'deck protection beds bypass isolation repair signals relief lockers ladders service'.split(' ')}),
 ship('section','Hull section',[-46,37,8],[0,-1,52],'Drag to change the angle. Raise the cut to inspect the magazine footprint above the crew deck.',{mode:'cutaway',group:'Sections',section:1.05,fov:48}),
 bank('payload','Six magazine banks',[-16,33,31],[0,4,55],'The two short rows carry 12 cells. The after and long-range pairs add 72 and 48. B operates all three pairs of covers. The motion is an inspection pose.','forward'),
 bank('battery','Low Guard mounts',[-16,13,19],[-5,5,37],'Inspect the fitted collars and low rail pedestals. A bounded training pose moves all sixteen twins together.','battery'),
 bank('pickets','Recoverable pickets',[-46,24,8],[-13,0,40],'Two independent sensor craft leave the shoulders laterally. Recover both before the next jump.','picketP'),
 bank('hammerfall','Hammerfall cradle',[17,18,-37],[0,0,7],'Inspect straight withdrawal and recovery. With the sled away, Vigilant loses bow protection. A spent projector needs inspection and 14.4 TWh to recharge.','sled'),
 ...stations,
 ...equipment,
 ...spec.views.map(v=>({mode:'orbit',fov:v.mode==='walk'?76:43,...v}))
]
const used=new Set()
export const presets=list.filter(v=>!used.has(v.id)&&used.add(v.id)).map(v=>labelView({...v,...cameras[v.id]}))
export const byId=new Map(presets.map(v=>[v.id,v]))
// Service routes have stable addresses, separate from the public catalogue.
export const accessById=new Map((spec.access||[]).map(a=>[a.id,{
 id:a.id,title:panelName(a),group:a.kind,mode:'walk',zone:a.zone||'service',
 eye:a.eye,target:a.target,fov:a.fov||78,open:a.open,
 text:[panelTask(a),a.route,a.feeds?.join(' · ')].filter(Boolean).join(' '),
 access:true
}]))
export const allViews=[...presets,...accessById.values()]

// One optional long shot for each location. They have permanent addresses but
// stay out of the public tour, the picker and the gallery. `anchor` is the
// public view whose neighbours the previous and next controls use.
//
// The hull is always the target, so orbit, pinch and spin turn about her.
// `offset` places her off centre by shifting the lens: fractions of the half
// frame, right and up positive. She spans about a tenth of a wide frame and a
// quarter of a phone's. The two moored shots are closer, with the port lost in
// haze beyond 200 m and the docking head only a few metres across.
//
// Bearings are in ship axes [starboard, up, aft] and were solved from the R15
// exterior sky at rest. Turn a bearing with its subject if that sky is turned.
const heart=[0,1,48]
function back(along,metres,fov,offset,target=heart){
 const k=metres/Math.hypot(...along)
 return {eye:target.map((v,i)=>+(v-along[i]*k).toFixed(1)),target,fov,offset}
}
const wide=(env,anchor,landscape,portrait,extra)=>({
 id:longShot(env),env,anchor,mode:'orbit',group:'Long shot',scenic:true,title:logbook[env].shot,
 text:logbook[env].look+' '+logbook[env].scene,...landscape,portrait,...extra
})
export const longShots=[
 // Earth's centre lies along [.43,-.89,.11]. The limb climbs from the lower
 // right, peaks left of centre and passes well clear beneath the bow.
 wide('earth','orbit',back([.66,-.30,.69],620,40,[.36,.24]),back([.66,-.30,.69],760,52,[.12,.30])),
 // Look past the container stack to the two bow prongs and the hillside lights.
 wide('berth','landed',
   {eye:[-110,14,-62],target:[0,0,46],fov:40,offset:[.04,-.1]},
   {eye:[-130,33,-77],target:[0,0,46],fov:68,offset:[0,-.04]}),
 // Cloud, rock and asteroids all stream past along the keel. Stand astern or
 // ahead inside the same clear lane, never abeam in their path.
 wide('atmosphere','cloudbreak',back([.36,-.22,-.906],480,38,[.30,-.24]),back([.36,-.22,-.906],470,54,[.10,-.16])),
 // The great storm lies along [.20,-.19,.96], to the right of her stern.
 wide('jovian','jovian',back([.53,-.17,.831],540,40,[-.32,-.08]),back([.36,-.38,.85],600,54,[-.20,-.22])),
 // The horizon is highest forward and falls away behind the stern.
 wide('moon','moonpass',back([.93,-.10,.355],790,36,[.34,.22]),back([.93,-.10,.355],910,50,[.08,.28])),
 // The planet lies along [.77,-.33,.55]. Her hull hangs in black sky beyond
 // the outer ring, 14 degrees from the centre of the disc.
 wide('rings','ringplane',back([.68,-.176,.712],700,36,[.40,.36]),back([.776,-.084,.626],770,54,[.10,.30])),
 // No rock is centred within 146 m of the keel line. Stay within 100 m of it.
 wide('belt','debris',back([.23,-.13,.965],370,38,[.28,.08]),back([.23,-.13,.965],370,52,[.08,.16])),
 // A dark gap along [.69,-.10,.72] parts two banks of red dust.
 wide('deep','flank',back([.69,-.10,.72],640,40,[.22,.14]),back([.86,.03,.51],780,54,[.10,.24])),
 // The streaks meet dead ahead. She leaves the eye a clear line to them.
 wide('warp','stern',back([.22,-.16,-.962],330,44,[.30,-.28]),back([.10,-.17,-.98],320,60,[.20,-.22])),
 wide('rocky','lowpass',back([.29,-.085,-.953],330,44,[.24,-.20]),back([.25,-.085,-.964],370,60,[.10,-.14])),
 // Nearly level, so the head, tube and collar show in profile below the keel.
 wide('dock','approach',back([.90,-.035,.434],240,50,[.16,.34],[0,-1,56]),back([.90,-.035,.434],410,62,[-.38,.25],[0,-1,56]),
   {focus:'station'})
]
const farById=new Map(longShots.map(v=>[v.id,v]))
export function route(id){return byId.get(id)||accessById.get(id)||farById.get(id)||byId.get(aliases[id])||presets[0]}
