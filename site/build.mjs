import {readFileSync as read, existsSync, mkdirSync, writeFileSync, renameSync, statSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {dirname} from 'node:path'
import {fmt} from '../docs/field.mjs'
import {chart} from './chart.mjs'
import {drawings} from './drawings.mjs'
import {inspectionStations} from './stations.mjs'
import {checkExport, meshRecord} from './check-model.mjs'
import {flightRatings} from '../web/flight.mjs'

process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const flags = new Set(process.argv.slice(2))
for (const arg of flags) assert(['--briefing-only', '--new-mesh'].includes(arg), 'Unknown flag '+arg)
assert(flags.size<2, 'Choose a single build mode')
const run = (...args) => execFileSync(process.execPath, args, {stdio:'inherit'})
const stamp = path => createHash('sha256').update(read(path)).digest('hex').slice(0,12)
const load = path => JSON.parse(read(path))
function put(path,data) {
  const buffer = Buffer.from(data)
  if(existsSync(path) && read(path).equals(buffer))return
  mkdirSync(dirname(path), {recursive:true})
  writeFileSync(path+'.tmp', buffer)
  renameSync(path+'.tmp',path)
}

const mesh = 'viewer/payload/Intrepid.glb'
const docs = 'docs/'
if(!flags.has('--briefing-only')){
  if(flags.has('--new-mesh')) {
    const record=meshRecord()
    checkExport(record,read(mesh))
    put('site/mesh.json',JSON.stringify(record,null,2)+'\n')
  }
  run('build.mjs','--vectors')
  // These files have just one tracked copy, in the web edition.
  if(!flags.has('--new-mesh')) {
    if(existsSync(mesh))assert.equal(stamp(mesh),stamp(docs+mesh),
      'A different mesh is present. Use --new-mesh after testing the export.')
    else put(mesh,read(docs+mesh))
  }
  for(const feed of ['horizon','panorama']){
    const file='films/Intrepid-'+feed+'-loop.mp4'
    if(!existsSync(file))put(file,read(docs+file))
  }
  run('viewer/build.mjs','--served')
  run('web/test-plans.mjs')
  // Only the published page gets fleet navigation. Preserve the standalone scout.
  run('viewer/vigilant/selector.mjs')
  const selector = ['<link rel="stylesheet" href="vigilant/ships.css?v='+stamp(docs+'viewer/vigilant/ships.css')+'">',
    '<script defer src="vigilant/ships.js?v='+stamp(docs+'viewer/vigilant/ships.js')+'"></script>'].join('\n')
  const scout = read('viewer/index.html','utf8')
  assert(scout.includes('</head>'))
  put(docs+'viewer/index.html',scout.replace('</head>',selector+'\n</head>'))
  put(docs+'plans.html',read('index.html','utf8').replaceAll('viewer/index.html#',
    'viewer/?v='+stamp(docs+'viewer/index.html')+'#'))
  put(docs+'viewer/LICENSES.txt',read('viewer/LICENSES.txt'))
  put(docs+mesh,read(mesh))
  run('game/build.mjs')
  run('viewer/vigilant/build.mjs')
  for(const font of ['barlow-Barlow-Bold.ttf','barlowcondensed-BarlowCondensed-SemiBold.ttf'])
    put(docs+'fonts/'+font,read('model/assets/'+font))
  put(docs+'fonts/OFL.txt',read('model/assets/barlow-OFL.txt'))
}

// Routes and guide figures read the generated picking table. Load them only
// after the vector build has refreshed it, even when it exists from a prior fit.
const {viewRoute}=await import('../viewer/routes.js')
const {tankRegister}=await import('./tanks.mjs')
const {publishGuides}=await import('./guides.mjs')
const ledgerPath=docs+'diagrams/tankage.csv'
const tanks=tankRegister(flags.has('--briefing-only')?ledgerPath:'renders/sheets/tankage.csv')
put(ledgerPath,tanks.csv)

const icons = {
  play:'M6 3 20 12 6 21Z',
  cube:'M12 2 21 7V17L12 22 3 17V7ZM3 7 12 12 21 7M12 12V22M7.5 4.5 16.5 9.5',
  upRight:'M5 19 19 5M5 5H19V19',
  down:'M12 3V21M5 14 12 21 19 14',
  up:'M12 3V21M5 10 12 3 19 10',
  expand:'M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15',
  left:'M20 12H4M11 5 4 12 11 19',
  right:'M4 12H20M13 5 20 12 13 19',
  plus:'M4 12H20M12 4V20',
  minus:'M4 12H20',
  close:'M5 5 19 19M19 5 5 19',
  pin:'M12 2V7M12 17V22M2 12H7M17 12H22M20 12A8 8 0 1 1 4 12A8 8 0 1 1 20 12M13 12A1 1 0 1 1 11 12A1 1 0 1 1 13 12',
  layers:'M2 7 12 2 22 7 12 12ZM2 12 12 17 22 12M2 17 12 22 22 17'
}
function icon(key) {
  assert(key in icons)
  return `<svg class="ico" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7"><path d="${icons[key]}"/></svg>`
}
const pad = i => String(i+1).padStart(2,'0')
const e = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const id = key => (assert(/^[a-z0-9-]+$/.test(key)), key)
const photos = load('site/catalogue.json')
const byId = new Map(photos.map(p=>[p.id,p]))
assert.equal(byId.size,photos.length)
const hero = ['orbit','trailing','parked','winghead']
const medium = new Set([...hero,'cellcut','cellclosed','deck','world-orbit-rocky','section'])
const groups = ['All',...new Set(photos.map(p=>p.group))]
const chosen = ['orbit','deck','fuelcut','boarding','axon','world-orbit-rings','fieldteam','guestnight','sternlift','weathergate','tierlocks','world-command-rocky','crawlers','keelseal','workbench','crossstairs','rampsill','strut-main','trailing','cellcut','hold'].map(k=>byId.get(k))
const gallery = [...new Set([...chosen,...photos])]
const camera = route => {
  assert(viewRoute(route),'Bad camera '+route)
  return 'viewer/#'+e(route)
}
const grid = gallery.map(({id:key,title,group,caption,camera:route,width,height},i)=>{
  const base='photos/'+id(key)
  for(const suffix of medium.has(key)?['','-sm','-md']:['','-sm'])
    assert(existsSync(docs+base+suffix+'.webp'),key)
  const portrait = hero.includes(key) ? ` data-medium="${base}-md.webp"` : ''
  return `<a href="${base}.webp" class="photo"${portrait} data-open="photo/${key}" data-group="${e(group)}" data-title="${e(title)}" data-caption="${e(caption)}" data-visit="${camera(route)}">
    <div class="print"><img src="${base}-sm.webp" loading="lazy" decoding="async" alt="${e(caption)}" width="${width}" height="${height}">${icon('expand')}</div>
    <div class="legend"><span>${e(title)}</span><small>${pad(i)} / ${e(group)}</small></div></a>`
}).join('\n')
const filters=groups.map((name,i)=>`<button data-filter="${e(name)}" aria-pressed="${!i}">${e(name)}</button>`).join('')

const exposures=photos.filter(p=>p.group==='Flight log')
assert.equal(exposures.length,8)
const log=exposures.map(({id:key,title,caption},i)=>`<a data-log href="photos/${id(key)}.webp" data-open="photo/${id(key)}" aria-label="${pad(i)} · ${e(title)}" title="${e(title)}">
  <img src="photos/${key}-sm.webp" width="736" height="414" alt="${e(caption)}" loading="lazy"><span>${pad(i)}</span></a>`).join('\n')
const allSheets = new Map(Object.values(drawings).flat().map(row=>[row[0],row]))
let count = 0
const register = Object.entries(drawings).map(([name,rows],g)=>{
  const plates = rows.map(([key,title,caption])=>{
    const url='diagrams/'+id(key)+'.svg'
    if(!flags.has('--briefing-only')){
      const vector=read('renders/sheets/'+key+'.svg','utf8')
      assert(!/<(?:script|foreignObject|image)\b|\bon[a-z]+=|(?:href|src)="(?!#)|url\((?!#)/i.test(vector),'Unexpected SVG content '+key)
      const accessible=vector.replace(/<title>.*?<\/title>/,()=>`<title>Intrepid · ${e(title)}</title><desc>${e(caption)}</desc>`)
        .replace(/ (?:tabindex|aria-pressed)="[^"]*"/g,'').replaceAll('role="button"','role="group"')
      assert(accessible.includes('<desc>'))
      put(docs+url,accessible)
    }
    const ref=pad(count++)
    return `<li><a class="plate" href="${url}" data-open="plate/${key}" data-title="${e(title)}" data-caption="${e(caption)}" data-visit="plans.html#${key}"><b>${ref}</b> ${e(title)} ${icon('expand')}</a>
       <a href="plans.html#${key}" aria-label="Interactive drawing of ${e(title)}">Plan ${icon('upRight')}</a></li>`
  }).join('\n')
  return `<details name="sheets"${g?'':' open'}><summary>${e(name)}<small>${rows.length} sheets</small>${icon('plus')}</summary><ol>${plates}</ol></details>`
}).join('\n')
assert.equal(count,allSheets.size)
const prints = ['main','airframe'].map(key=>`<a href="diagrams/${key}.svg" data-open="plate/${key}"><img loading="lazy" src="diagrams/${key}.svg" alt="${e(allSheets.get(key)[2])}" width="720" height="${key==='main'?1352:1124}"><span>${e(allSheets.get(key)[1])} ${icon('expand')}</span></a>`).join('')
const stations=inspectionStations(tanks.groups.find(g=>g.view==='tailtanks'))
assert.equal(stations.filter(s=>s.primary).length,1)
const points = stations.map(({x,y,label},i)=>`<button class="point" data-station="${i}" style="left:${x}%;top:${y}%" aria-label="Inspect ${e(label)}" aria-pressed="${Boolean(stations[i].primary)}">${pad(i)}</button>`).join('')
const tabs = stations.map(({label},i)=>`<button data-station="${i}" aria-pressed="${Boolean(stations[i].primary)}" aria-controls="station-${i}"><b>${pad(i)}</b>${e(label)}</button>`).join('')
const sections = stations.map(({title,text,camera:route,photo,drawing},i)=>{
  assert(allSheets.has(drawing) && byId.has(photo))
  return `<article id="station-${i}">
    <a class="sample" href="photos/${photo}.webp" data-open="photo/${photo}"><img src="photos/${photo}-sm.webp" alt="${e(byId.get(photo).caption)}" loading="lazy" width="${byId.get(photo).width}" height="${byId.get(photo).height}">${icon('expand')}</a>
    <div><h3>${e(title)}</h3><p>${e(text)}</p><div class="actions"><a class="link" href="${camera(route)}">View in 3D ${icon('upRight')}</a><a class="link" href="plans.html#${drawing}">Deck plan ${icon('upRight')}</a></div></div>
  </article>`
}).join('\n')
const ship = load('ship.json')
const plan = load('model/plan.json')
const {torch} = ship.systems
const {jumpRating,tidalLimit} = flightRatings(ship.systems)
const {crew,engine,apc,magazine,bridge,missionBays,atmospheric,orbital,escapePod} = ship
assert.equal(Math.max(...ship.tailProfile.map(([station])=>station))+ship.bow.projection,88.2)
assert.deepEqual([crew.complement,crew.guestBerths,escapePod.seats],[3,2,6])
assert.deepEqual([magazine.doors,magazine.perDoor],[4,9])
assert.deepEqual(missionBays.map(b=>[b.id,b.default]),[['A','missiles'],['B','survey'],['C','missiles']])
assert.deepEqual([orbital.stations.length,atmospheric.columns,atmospheric.rows,ship.overhauls.length],[3,2,4,3])
assert(read('docs/diagrams/airframe.svg','utf8').includes('45.61 m over fittings'))
const cells=magazine.doors*magazine.perDoor
const magazines=missionBays.filter(b=>b.default==='missiles').length
const {side,centre,tiers}=ship.freight
const perHold=side.stations.length*tiers
const patrolTeu=side.stations.filter(y=>y+ship.freight.box[1]/2<ship.cargoAccess).length*tiers*2
assert.equal(patrolTeu,8)
const vehicle=centre.lanes.length*centre.stations.length*tiers
const teu=2*perHold+vehicle
assert.equal(teu,24)
const {sum}=tanks
const bots=ship.maintenanceBots
const [[foot,low],[head,high]]=ship.overhaulDeck
const machinerySlope=Math.atan2(high-low,head-foot)*180/Math.PI
const data = {
  'Flight systems': [
    ['Jump drive',jumpRating+' c · '+ship.systems.jump.drawGW+' GW · Velocity retained','jump'],
    ['Tidal limit','Below '+tidalLimit+' for each body along the entire route'],
    ['Twin plasma torches',torch.units+' × '+torch.thrustMNEach+' MN · '+torch.units*torch.thrustMNEach+' MN total · '+torch.sustainedG+' g limit','torchplan'],
    ['Torch gain',torch.reference.thrustGain+'× thrust per jet watt · '+torch.reference.drawGW+' GW combined draw','torchP'],
    ['Reaction mass',torch.propellant+' · Direct hydrogen feed','intake?env=jovian'],
    ['Power plants',torch.powerPlantType+' · '+ship.systems.power.plants+' × '+ship.systems.power.maxGWEach+' GW · '+(ship.systems.power.plants*ship.systems.power.maxGWEach)+' GW total','plant'],
    ['Peak allocation',ship.systems.peakAllocation.defenceGW+' GW shields and weapons · '+ship.systems.peakAllocation.servicesGW+' GW services','plantstatus'],
    ['Plant fuel',ship.systems.power.plants+' × '+ship.systems.power.rodKgEach+' kg synthetic diamond rods · Two ventral cartridge ports','canisters'],
    ['Jump endurance',ship.systems.jump.nominalDays+' days nominal · '+(ship.systems.jump.nominalDays*ship.systems.jump.ratingC/365.25).toFixed(2)+' ly at '+jumpRating+' c','jump'],
    ['Gravity control','Deck gravity, inertial compensation and null-g hover'],
    ['Exhaust geometry',engine.nozzle+' m ducts · '+(engine.exitWidth-engine.exitInset).toFixed(1)+' m outlets · '+engine.louvres+' vanes each','exhaust'],
    ['Wing roots','Three coolant lines beneath each service strip','wingroot'],
    ['Tail assembly','Twin fins canted '+ship.stabilizers.cant+'°','stabilizers'],
    ['Machinery access',ship.overhauls.length+' flush covers above drive and reactors','overhaulopen']
  ],
  'Crew and stores': [
    ['Complement',crew.complement+' crew · '+crew.guestBerths+' guest berths','quarters?bunks=1'],
    ['Bridge display',bridge.screen[0]+' × '+bridge.screen[1].toFixed(2)+' m · '+crew.jumpSeats+' folding seats','commandplan?bridgeSeats=1'],
    ['Workshop',crew.workshopSeats+' folding seats beside the observation windows','shopplan?shopSeats=1'],
    ['Medical bay','Autodoctor · Scan arch and two instruments','med'],
    ['Escape pod',escapePod.seats+' seats · Below the bridge at station '+escapePod.station+' m','lifeboat'],
    ['Propulsion tanks','137 combined · '+fmt(sum('volume'),3)+' m³ internal','tankage'],
    ['Reference load',fmt(sum('carbon')/1000,3)+' t graphite · '+fmt(sum('water')*1000,0)+' L torch water','attictanks?tank=A23C'],
    ['Crew water',fmt(sum('water',true)*1000,0)+' L · Six isolated tanks','water']
  ],
  'Mission equipment': [
    ['Mission deck','Three level bays aft of the '+machinerySlope.toFixed(1)+'° incline over the drive and reactors','baya'],
    ['Dorsal magazines',magazines+' × '+cells+' cells fitted · '+magazines*magazine.doors+' independent covers','magazine'],
    ['Survey fit','Bay B between magazines A and C · 1 m between packs','payload'],
    ['Scouts',2*orbital.stations.length+' orbital probes · '+atmospheric.rows*atmospheric.columns+' quadcopters','orbitalpair'],
    ['Sentry mounts','Four retractable wing posts · Landed only','guardlow'],
    ['Survey carrier',apc[1].toFixed(1)+' × '+apc[0]+' m · Rear ramp','hold?env=berth'],
    ['Patrol load','APC + '+patrolTeu+' TEU · '+patrolTeu/2+' per side forward of the doors','freight'],
    ['Freight capacity',teu+' TEU · '+perHold+' port, '+vehicle+' centre, '+perHold+' starboard · Two tiers','stowage'],
    ['Stern ramp',ship.ramp[0].toFixed(1)+' m clear · '+ship.rampCrest+' m crest radius','crest'],
    ['Landing plate','674 mm extension · 4 mm above a level apron','rampfoot'],
    ['Loading gear','Three overhead cranes · Four flush deck locks per stack','hoists'],
    ['Damage control',(bots.bays*bots.humanoidsPerBay)+' H6 repair units · '+(bots.bays*bots.spidersPerBay)+' D8 crawlers · '+bots.bays+' charging bays','store'],
    ['Boarding lift',ship.lift.travel+' m travel · Flush keel seal · '+Math.round(ship.lift.stepHeight*100)+' cm step','apronkeel'],
    ['Dorsal lift','Junction to weather deck via the attic airlock','rescue'],
    ['Vehicle bay',ship.bayWidth+' m wide · '+ship.bayHeight+' m high','bayplan'],
    ['Access points',plan.gates.length+' mapped doors and hatches','deckplan'],
    ['Landing gear','Two folding main shoes · 46 articulated tread blocks in all','gearrock']
  ]
}
const metrics = Object.entries(data).map(([title,rows])=>`<section><h3>${e(title)}</h3><dl>${rows.map(([key,val,route])=>`<div><dt>${route?`<a href="${camera(route)}" aria-label="${e(key)} in 3D">${e(key)} ${icon('upRight')}</a>`:e(key)}</dt><dd>${e(val)}</dd></div>`).join('')}</dl></section>`).join('')
const slots = {
  TEU:teu, FLIGHT_LOG:log, JUMP_RATING:jumpRating, TORCH_G:torch.sustainedG,
  CSS:stamp('docs/flight.css'), JS:stamp('docs/flight.js'), CHART:chart(),
  SHEETS:register, SHEET_COUNT:count, PRINTS:prints, PHOTOS:grid, FILTERS:filters, PHOTO_COUNT:photos.length, POINTS:points, TABS:tabs, STATIONS:sections, READOUT:metrics,
  GUIDE_STAMP:stamp(docs+'Intrepid-refit.pdf'),
  GUIDE_MB:(statSync(docs+'Intrepid-refit.pdf').size/1e6).toFixed(1),
  MB:Math.ceil(statSync(docs+mesh).size/1e6)
}
const page=read('site/briefing.html','utf8').replace(/\{\{(\w+)(?::(\w+))?\}\}/g,(_,slot,key)=>{
  if(slot==='ICON')return icon(key)
  assert(slot in slots,'Unknown template field '+slot)
  return slots[slot]
})
// A fragment alone does not invalidate a visitor's cached viewer. Key each
// link to its actual file, so a new hull, schematic or print travels with
// the briefing that describes it. Keep the station and its options intact.
const revisions = new Map()
function publishPage(file, html) {
  const resources = /(?<=[" ])(?:\.\.\/)?(viewer\/(?:vigilant\/(?:guide\/|choose\.(?:css|js))?)?|game\/|plans\.html|photos\/[\w-]+\.webp|diagrams\/[\w-]+\.(?:svg|csv))(?=[" #])/g
  put(file, html.replace(resources, (link, path) => {
    const target = path.endsWith('/') ? path+'index.html' : path
    if (!revisions.has(target)) revisions.set(target, stamp(docs+target))
    return link+'?v='+revisions.get(target)
  }))
}
publishPage(docs+'index.html',page)
publishGuides({put:publishPage,stamp,icon,e,byId,register:tanks})
console.log(`Built ${photos.length} photographs, ${count} sheets, ${stations.length} sections and two field guides.`)
