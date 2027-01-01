import {equipment} from './equipment.js'
import {cameras} from './framing.js'
import {panelName} from './panel-name.js'
import {stations} from './stations.js'
import spec from './ship.json' with {type:'json'}
const ship=(id,title,eye,target,text,extra={})=>({id,title,eye,target,text,group:'Flight',mode:'orbit',fov:38,...extra})
const bank=(id,title,eye,target,text,focus)=>ship(id,title,eye,target,text,{group:'Mission',focus})
export const aliases={bridge:'command',docking:'dock',crew:'berth',jump:'drive',power:'plant',surface:'landed',bays:'payload',intake:'scoops',hold:'workshop',lounge:'galley'}
const list=[
 ship('orbit','Vigilant in orbit',[-65,38,-35],[0,0,42],'Look for the oxide-red bands and fin tips of Vigilant’s Red Watch livery. Drag to orbit and scroll to approach.'),
 ship('ringplane','Ring plane crossing',[-79,51,-7],[0,0,43],'Look down the port armor seam toward the ring plane beyond the stern.',{env:'rings',fov:40}),
 ship('moonpass','Above the lunar rim',[-22,104,123],[0,0,55],'Follow the spine from the raised tail fins to the forward observation ports against the lunar surface.',{env:'moon',fov:45}),
 ship('debris','Belt patrol',[-46,14,122],[0,1,64],'The outer stabilizers flank the two torch housings as Vigilant crosses the asteroid belt.',{env:'belt',fov:46}),
 ship('cloudbreak','Above the cloud deck',[-72,30,-19],[0,-1,40],'The leading edges of the shoulders stand out against the clouds.',{env:'atmosphere',fov:39}),
 ship('lowpass','Canyon run',[-102,9,76],[0,0,52],'Follow the low profile of the hull against the canyon walls.',{env:'rocky',fov:36}),
 ship('apronBow','Under the bow',[-25,-6.9,-22],[0,-.9,16],'From the apron the shield sled and twin bores sit high above the forward landing pads.',{env:'berth',fov:47}),
 ship('stern','Twin torch housings',[58,23,161],[0,1,66],'The two low torch housings sit under the stabilizers. The four converters feed a common power bus.'),
 ship('bow','Cold Bore bow',[-14,10,-56],[0,0,24],'The parallel bores and narrow gold line frame the shield sled.'),
 ship('flank','Long Shoulder',[-105,6,34],[0,0,48],'The silver shoulder follows the armor seam above the blue electronic arrays.'),
 ship('underside','Keel and service stations',[55,-62,-36],[0,-1,47],'Locate the two collectors, divided fuel trunks, boarding lift, orbital collar and six stowed feet.'),
 ship('escort','With Intrepid',[-66,55,-76],[25,5,47],'SC-07 holds the far station. Both ships use true dimensions. The escort is 7.8 m longer and 1.6 m narrower.',{formation:true}),
 ship('alongside','Both ships at scale',[29,208,47.5],[29,0,48],'Intrepid and Vigilant at equal camera distance. Compare the scout’s swept wings and the escort’s armored bow.',{formation:true,fov:32}),
 ship('landed','Caldera 09 apron',[-71,15,-51],[0,-1,46],'Six footpads support the escort. The ventral service covers and lift are enabled only on the apron.',{group:'Landed',env:'berth'}),
 ship('walkout','Walk the apron',[-21,-7.38,21],[0,-3,47],'Walk underneath the hull to reach the lift. The empty floor markings show the landing footprint.',{group:'Landed',env:'berth',mode:'walk',zone:'apron',fov:70}),
 ship('ride','Ride the boarding lift',[0,-1.24,64.2],[0,-1.32,61],'L cycles the lock. The car waits for both inner thresholds to seal. Step off at the bottom or return to the deck.',{group:'Landed',env:'berth',mode:'walk',zone:'car',fov:78,focus:'lift'}),
 ship('approach','Approach the station',[6.4,-11.72,61.36],[0,-6.66,68.61],'I brings the transfer head onto the collar in two stages. Choose Transfer lock under Doors when capture is complete.',{group:'Orbital transfer',env:'dock',open:[],focus:'station',fov:52}),
 ship('transfer','Descend the docking tube',[0,-1.24,67.55],[0,-4.82,68.85],'Q descends the ladder to the closed station bulkhead. E returns to the crew deck. The hatch and collar are locked while the shaft is occupied.',{group:'Orbital transfer',mode:'walk',env:'dock',open:['station','dock'],fov:80}),
 ship('deckplan','D1 · Main deck',[-0.25,39,54],[0,-2,54],'Slide the section plane past the watch rooms, cabins and machinery aisles. Choose Walk to enter the port watch.',{mode:'cutaway',group:'Sections',section:-1.02,fov:49,only:'deck bypass isolation repair signals relief lockers ladders service'.split(' ')}),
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
export const presets=list.filter(v=>!used.has(v.id)&&used.add(v.id)).map(v=>({...v,...cameras[v.id]}))
export const byId=new Map(presets.map(v=>[v.id,v]))
// Service routes have stable addresses, separate from the public catalogue.
export const accessById=new Map((spec.access||[]).map(a=>[a.id,{
 id:a.id,title:panelName(a),group:a.kind,mode:'walk',zone:a.zone||'service',
 eye:a.eye,target:a.target,fov:a.fov||78,open:a.open,
 text:[a.task,a.route,a.feeds?.join(' · ')].filter(Boolean).join(' '),
 access:true
}]))
export const allViews=[...presets,...accessById.values()]
export function route(id){return byId.get(id)||accessById.get(id)||byId.get(aliases[id])||presets[0]}
