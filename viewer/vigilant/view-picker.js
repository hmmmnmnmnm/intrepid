import {normalize} from '../interface/navigation.js'
import {deckTitles,tubeNames,tubeTerms,synonyms,searchQuery} from './terminology.js'
import {directory,inspectLink} from './inspection.js'
import {aliases} from './views.js'
import {indexed} from './tour.js'

// Two neighbouring rooms can share a camera. Preserve the exact inspection
// link on a search by room number or by the full compartment name.
export const roomLinks=new Map()
for(const room of directory.filter(a=>a.rect)){
 for(const key of [room.title,room.id])roomLinks.set(normalize(key),inspectLink(room))
 if(inspectLink(room)===room.view)roomLinks.set(normalize(room.view),room.view)
}
// Resolve the former room names before matching incidental mentions in
// descriptions, door lists or equipment names. #watch remains its own view.
for(const [alias,id] of Object.entries(aliases)){
 if(roomLinks.get(normalize(id))===id)roomLinks.set(alias,id)
}
roomLinks.set('watch','watch')
for(const name of ['flight control','cic flight','flight cic','combat information centre','combat information center'])roomLinks.set(name,'command')
for(const name of ['relief helm','reserve helm','backup bridge','battle bridge'])roomLinks.set(name,'backuphelm')
roomLinks.set('b1p','b1Port')
roomLinks.set('b1s','b1Starboard')
export const roomLink=q=>roomLinks.get(searchQuery(normalize(q)))

export const shortcuts=['orbit','stern','deckplan','command','galley','workshop','magazine']

// Only annotate the visible cameras. The separate Access directory searches
// panel numbers, routes and equipment at every maintenance stop.
export function searchAliases(catalog){
 const terms=new Map(catalog.map(v=>[v.id,[deckTitles[v.zone]||(v.mode==='walk'?deckTitles.deck:''),synonyms[v.id],v.id==='routes'||tubeNames[v.id]?tubeTerms:'']]))
 const hints={
   ringplane:'Ring plane crossing',moonpass:'Above the lunar rim',debris:'Belt patrol',jovian:'Jovian collection pass',
   cloudbreak:'Above the cloud deck',lowpass:'Canyon run',withdrawal:'Shield sled released',picketOut:'Port picket away',
   gear:'landing legs pad struts undercarriage',workshop:'tracked repair',
   drivewatch:'engine room stop shutdown throttle torches',command:'Mother SCS shipboard control systems',
   wash:'toilet flush sink faucet tap shower',washS:'toilet flush sink faucet tap shower',
   galley:'microwave heater oven washer faucet tap',pantry:'microwave tea oven heater',
   suits:'spacesuit EVA airlock',transferLock:'EVA spacewalk airlock hatch jump',
   berth:'sleep cabin',board:'game mess',quiet:'headset music'
 }
 for(const [id,hint] of Object.entries(hints))terms.get(id)?.push(hint)
 for(const [id,name] of Object.entries(tubeNames))terms.get(indexed(id))?.push(id,name)
 for(const [alias,id] of Object.entries(aliases))terms.get(indexed(id))?.push(alias)
 for(const room of directory){
   if(room.rect)terms.get(room.view)?.push(room.id,room.title,room.purpose,...room.equipment||[])
 }
 for(const [id,words] of terms)terms.set(id,words.join(' '))
 return terms
}

export function viewTerms(v,terms){
 return normalize([v.title,v.group,v.mode,v.id,terms.get(v.id)].join(' '))
}

// Also serialized into the offline gallery. A mention in another view's
// caption should only be a fallback when no name or keyword matches.
export function matchingViews(views,query){
 if(!query)return views
 if(/^#?\d+$/.test(query))return views.filter(v=>v.index+1===Number(query.replace('#','')))
 if(/^0[123] [cps]\d\d$/.test(query))return views.filter(v=>(' '+v.terms+' ').includes(' '+query+' '))
 const words=query.split(/\s+/)
 const matches=text=>words.every(word=>text.includes(word))
 const direct=views.filter(v=>matches(v.terms))
 return direct.length?direct:views.filter(v=>matches(v.terms+' '+v.caption))
}
