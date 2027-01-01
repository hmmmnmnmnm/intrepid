import {directory,deckName} from './inspection.js'
import {aliases} from './views.js'
import {indexed} from './tour.js'

export const shortcuts=['orbit','stern','deckplan','command','galley','workshop','magazine']

// Only annotate the visible cameras. The separate Access directory searches
// panel numbers, routes and equipment at every maintenance stop.
export function searchAliases(catalog){
 const terms=new Map(catalog.map(v=>[v.id,[v.zone?deckName[v.zone]:v.mode==='walk'?'D1':'']]))
 const hints={
   ringplane:'Ring plane crossing',moonpass:'Above the lunar rim',debris:'Belt patrol',jovian:'Jovian collection pass',
   cloudbreak:'Above the cloud deck',lowpass:'Canyon run',withdrawal:'Shield sled released',picketOut:'Port picket away',
   gear:'landing legs pad struts undercarriage',suits:'eva pressure spacesuit helmet rescue',
   command:'helm',dcport:'damage control charger D8 spider robots',workshop:'tracked repair',
   jtwingP:'jefferies jeffries access maintenance crawlspace',
   berth:'sleep cabin',board:'game mess',quiet:'headset music',galley:'food kitchen'
 }
 for(const [id,hint] of Object.entries(hints))terms.get(id)?.push(hint)
 for(const [alias,id] of Object.entries(aliases))terms.get(indexed(id))?.push(alias)
 for(const room of directory){
   if(room.rect)terms.get(room.view)?.push(room.id,room.title,room.purpose,...room.equipment||[])
 }
 for(const [id,words] of terms)terms.set(id,words.join(' '))
 return terms
}
