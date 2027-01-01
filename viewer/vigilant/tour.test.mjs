import test from 'node:test'
import assert from 'node:assert/strict'
import {catalog,indexed} from './tour.js'
import {gallery} from './gallery.mjs'
import {networkRoute} from './network-context.js'
import {normalize} from '../interface/navigation.js'
import {doorDirectory,gateTitle,searchQuery,tubeNames} from './terminology.js'
import {shortcuts,searchAliases,matchingViews,viewTerms,roomLink} from './view-picker.js'
import {allViews,aliases,byId,accessById,route} from './views.js'
import {cameras,portrait} from './framing.js'
import {entries,fittings,hullReference,stopTerms,thresholds,departure,inspectLink,roomPosition,walkingLocation} from './inspection.js'
import {panelName,panelAddress} from './panel-name.js'
import {outside} from './hardware.js'
import {systems} from './systems.js'
import {eyeHeight} from './routes.js'
import spec from './ship.json' with {type:'json'}

const publicIds=new Set(catalog.map(v=>v.id))
const delta=(a,b)=>a.map((v,i)=>v-b[i])
const distance=(a,b)=>Math.hypot(...delta(a,b))
function checkFrame(v,id){
  for(const p of [v.eye,v.target])assert.ok(p.length===3&&p.every(Number.isFinite),id)
  assert.ok(distance(v.eye,v.target)>.05,id)
  assert.ok(v.fov>0&&v.fov<180,id)
  for(const gate of v.open||[])assert.ok(spec.gates[gate],id+' / '+gate)
  if(v.focus)assert.ok(spec.gates[v.focus],id+' / '+v.focus)
}

test('one grouped sequence starts in Flight with the orbit view',()=>{
  assert.equal(catalog[0].id,'orbit')
  assert.equal(catalog[0].group,'Flight')
  assert.equal(publicIds.size,catalog.length)
  const groups=new Set()
  let previous
  for(const view of catalog){
    const {id,group}=view
    assert.ok(group&&byId.has(id)&&!accessById.has(id),id)
    assert.deepEqual(view,{...route(id),group},id)
    assert.equal(indexed(id),id)
    checkFrame(view,id)
    if(group!==previous){
      assert.ok(!groups.has(group),'split group '+group)
      groups.add(group)
      previous=group
    }
  }
})

test('deep links preserve the original camera and use its visible neighbour context',()=>{
  assert.equal(new Set(allViews.map(v=>v.id)).size,allViews.length)
  for(const view of allViews){
    const {id}=view,anchor=indexed(id)
    assert.equal(route(id),view,id)
    assert.ok(publicIds.has(anchor),id)
    assert.equal(indexed(anchor),anchor,id)
    if(anchor==='orbit')assert.equal(id,'orbit')
  }
  assert.equal(catalog.length,160)
  assert.deepEqual(catalog.slice(49,61).map(v=>v.id),[
    'command','throne','seatPilot','seatNavigation','seatCaptain','plot',
    'watch','seatSensor','seatSystems','seatOperations','watchHall','backuphelm'
  ])
  assert.ok(catalog.slice(49,59).every(v=>v.group==='Bridge'))
  assert.equal(catalog[144].id,'winding')
  assert.deepEqual(catalog.slice(116,118).map(v=>v.id),['plant','engineering'])
  assert.equal(indexed('engineeringPanel'),'engineering')
  assert.deepEqual(catalog.slice(145,149).map(v=>v.id),['routes','jtwingS','jtbowS','jtwaistS'])
  assert.deepEqual(catalog.slice(157).map(v=>v.id),['escapeTop','b1Starboard','bridgePass'])
  for(const id of ['seatBattleHelm','seatBattleDefence'])assert.equal(indexed(id),'backuphelm')
  for(const [mode,count] of Object.entries({orbit:46,walk:87,cutaway:27}))
    assert.equal(catalog.filter(v=>v.mode===mode).length,count,mode)
  for(const id of accessById.keys()){
    const study=[...byId.values()].find(v=>v.panelId===id)
    assert.ok(study,id)
    assert.equal(indexed(study.id),indexed(id))
    assert.ok(!publicIds.has(id),id)
  }
  for(const [alias,id] of Object.entries(aliases)){
    assert.equal(route(alias),route(id),alias)
    assert.equal(indexed(alias),indexed(id),alias)
  }
  for(const name of ['unknown','constructor','__proto__',''])assert.equal(indexed(name),'orbit')
})

test('keyboard shortcuts and search terms target only the visible views',()=>{
  assert.equal(new Set(shortcuts).size,shortcuts.length)
  for(const id of shortcuts)assert.ok(publicIds.has(id),id)
  const terms=searchAliases(catalog)
  assert.deepEqual([...terms.keys()],[...publicIds])
  assert.match(terms.get('suits'),/\bspacesuit\b/i)
  assert.match(terms.get('suits'),/01-P10/)
  assert.match(terms.get('dcport'),/\bD8\b/i)
  for(const [alias,id] of Object.entries(aliases))
    assert.ok(terms.get(indexed(id)).split(' ').includes(alias),alias)
  const keywords=[...terms.values()].join(' ').toLowerCase()
  for(const id of accessById.keys())assert.ok(!keywords.includes(id.toLowerCase()),id)
})

test('room names agree across the picker, Access and their own doors',()=>{
  for(const [id,gate,name] of [
    ['01-C09',null,'Bridge'],['01-P13',null,'Bridge passage'],
    ['01-P01',null,'Port cabin passage'],['01-S01',null,'Starboard cabin passage'],
    ['01-P02',null,'Bed B1P isolation station'],['01-S02',null,'Bed B1S isolation station'],
    ['01-P07','alcoveP','Relief bridge'],['01-S07','alcoveS','Casualty station'],
    ['01-P10','workP','Port EVA room'],['01-S10','workS','Workshop'],
    ['01-P04','washP','Port cabin ensuite'],['01-S04','washS','Starboard cabin ensuite'],
    ['01-S05',null,'Medical bay'],['01-P05',null,'Galley'],['03-P01',null,'Mess']
  ]){
    const entry=entries.get(id)
    assert.equal(entry.title,name,id)
    assert.equal(route(entry.view).title,name,id)
    if(gate)assert.equal(gateTitle(gate),name,gate)
  }
  assert.equal(gateTitle('watchP'),'Bridge port shutter')
  assert.equal(gateTitle('watchS'),'Bridge aft shutter')
  assert.equal(gateTitle('passageP'),'Bridge passage seal')
  assert.match(route('backuphelm').text,/long-range release stays on the Bridge/i)
  assert.match(route('sightGlass').title,/B7/)
  assert.match(route('watch').title,/tactical/i)
  assert.equal(roomLink('#watch'),'watch')
  assert.ok(route('watch').target[2]>route('watch').eye[2])
  assert.ok(route('command').target[2]<route('command').eye[2])
  assert.equal(route('watchPlan').title,'Bridge plan')
  assert.equal(route('watchService').title,'Bridge services')
  assert.ok(route('citadel').only.includes('protection'))
  const service=networkRoute(spec,'watchService')
  assert.deepEqual(service.points[0],spec.hotel.find(h=>h.id==='S · watch stations').path.at(-1))
  assert.deepEqual(service.points.at(-1),spec.hotel.find(h=>h.id==='S · panorama').path.at(-1))
  for(const id of ['flightHall','watchHall','b1Port','b1Starboard','svcsight','fitsight','fitfixedS','fitB1S']){
    const v=route(id)
    assert.doesNotMatch(v.title+' '+v.text,/\b(bridge|command|operations|citadel)\b/i,id)
  }
  assert.equal(route('tubeplan').title,'Jeffries tube plan')
})

test('old watch routes and saved Bridge walks start at the same ladder',()=>{
  const bridge=departure('01-C09',route('command'))
  assert.equal(bridge.entry.title,'Bridge')
  for(const [camera,oldId,isolation,opposite] of [
    ['command','01-P02','b1Port','01-S02'],['watch','01-S02','b1Starboard','01-P02']
  ]){
    const view=route(camera)
    const walk=departure(oldId,view)
    assert.deepEqual(walk,bridge)
    assert.deepEqual(departure(walk.entry.id,view),bridge)
    assert.equal(departure(opposite,view),undefined)
    assert.equal(departure(oldId,route(isolation)).entry.id,oldId)
    assert.equal(departure(oldId,route('seatPilot')),undefined)
  }
})

test('Access indexes the corresponding room for each primary camera and its shortcuts',()=>{
  for(const room of entries.values()){
    if(!room.rect||inspectLink(room)!==room.view)continue
    const terms=stopTerms(room)
    const names=[room.view,route(room.view).title]
    for(const [alias,id] of Object.entries(aliases))if(id===room.view)names.push(alias)
    for(const name of names){
      const tokens=searchQuery(normalize(name)).split(' ')
      assert.ok(tokens.every(word=>terms.includes(word)),room.id+' / '+name)
    }
  }
  for(const [query,id] of [['engineering','01-P06'],['airlock','01-P10'],['suits','01-P10'],
    ['reclaim','02-S02'],['hold','01-S10'],['lounge','01-P05']]){
    assert.equal(roomLink(query),entries.get(id).view,query)
    assert.ok(stopTerms(entries.get(id)).includes(query),query)
  }
  assert.doesNotMatch(stopTerms(entries.get('01-C04')),/isolation doors/)
  assert.doesNotMatch(stopTerms(entries.get('01-C05')),/cooling cross aisle/)
  assert.doesNotMatch(stopTerms(entries.get('01-C02')),/b2p/)
})

test('the legacy relief room name stays confined to search and permanent links',()=>{
  const former=/\bbattle\s+bridge\b/i
  for(const view of allViews)
    assert.doesNotMatch([view.group,view.title,view.text].join(' '),former,view.id)
  for(const room of entries.values())
    assert.doesNotMatch([room.title,room.purpose,room.task,...room.equipment||[]].join(' '),former,room.id)
  for(const id of Object.keys(spec.gates))assert.doesNotMatch(gateTitle(id),former,id)
})

test('the Bridge is the main search result in Views, Access and the gallery',()=>{
  const bridge=entries.get('01-C09')
  const terms=searchAliases(catalog)
  const views=catalog.map((v,index)=>({index,id:v.id,terms:viewTerms(v,terms),caption:normalize(v.text)}))
  for(const alias of ['command','ops','operations','bridge','cic']){
    const query=searchQuery(normalize(alias))
    assert.equal(route(alias).id,bridge.view,alias)
    assert.equal(roomLink(alias),bridge.view,alias)
    assert.equal(matchingViews(views,query)[0].id,bridge.view,alias)
    assert.ok(stopTerms(bridge).includes(query),alias)
  }
  for(const [id,key] of [['01-C09','command'],['01-P02','b1Port'],['01-S02','b1Starboard'],['01-P13','bridgePass'],['01-P07','backuphelm']]){
    assert.equal(roomLink(id),key)
    assert.equal(roomLink(entries.get(id).title),key)
  }
  const html=gallery()
  assert.match(html,/Vigilant R15/)
  const links=[...html.matchAll(/<a class="photo" href="stills\/([^"]+)\.jpg" id="([^"]+)">/g)]
  assert.deepEqual(links.map(m=>m[1]),catalog.map(v=>v.id))
  assert.ok(links.every(m=>m[1]===m[2]))
})

test('every room inspection places the locator inside the named compartment at both widths',()=>{
  const rooms=[...entries.values()].filter(a=>a.rect)
  assert.equal(rooms.length,50)
  for(const room of rooms){
    const view=route(room.view)
    for(const survey of [view,{...view,...portrait[view.id]}]){
      const shot=roomPosition(room.id,view)||survey
      assert.equal(walkingLocation({zone:shot.zone||'deck',position:shot.eye}),room.title,room.id)
    }
  }
})

test('gallery and Access distinguish tube entrances from unrelated equipment',()=>{
  const terms=searchAliases(catalog)
  const views=catalog.map((v,index)=>({index,id:v.id,terms:viewTerms(v,terms),caption:normalize(v.text)}))
  const find=q=>matchingViews(views,searchQuery(normalize(q))).map(v=>v.id)
  for(const room of entries.values()){
    if(!room.rect)continue
    assert.deepEqual(find(room.id),[room.view],room.id)
    assert.ok(find(room.title).includes(room.view),room.title)
  }
  assert.equal(roomLink('01C04'),'seal?room=01-C04')
  assert.equal(roomLink('After crossing'),'afterCross?room=01-C05')
  assert.equal(roomLink('Starboard rescue cabin'),'dryStore?room=03-S09')
  const tubes=Object.keys(tubeNames)
  for(const q of ['Jeffries tubes','Jefferies tubes','Jeffries','service tubes'])
    assert.deepEqual(find(q),['routes','jtwingS','jtbowS','jtwaistS'])
  for(const id of tubes){
    assert.ok(find(tubeNames[id]).includes(indexed(id)),id)
    assert.equal(indexed(id),publicIds.has(id)?id:'routes')
  }
  for(const name of ['relief bridge','battle bridge','backup bridge','relief helm','reserve helm','reliefbridge','battlebridge']){
    assert.equal(roomLink(name),'backuphelm',name)
    assert.equal(find(name)[0],'backuphelm',name)
    assert.ok(name.split(' ').every(word=>stopTerms(entries.get('01-P07')).includes(word)),name)
  }
  for(const name of ['flight control','CIC+Flight','Flight + CIC','combat information centre','combat information center']){
    assert.equal(roomLink(name),'command',name)
    assert.equal(find(name)[0],'command',name)
  }
  assert.deepEqual(find('tactical reverse'),['watch'])
  assert.deepEqual(find('B1P isolation station'),['b1Port'])
  assert.deepEqual(find('B1S isolation station'),['b1Starboard'])
  assert.deepEqual(find('ops'),find('operations'))
  assert.deepEqual(find('#145'),['winding'])
  for(const i of [50,56,60,61,146,147,148,149,155,157,159,160])assert.deepEqual(find('#'+i),[catalog[i-1].id])
  for(const id of tubes)assert.equal(route(id).title,gateTitle(id))
  const state={}
  systems(state)
  const gates=doorDirectory(state).gates
  assert.equal(gates.filter(g=>g.group==='Jeffries tubes').length,8)
  for(const [gate,id] of [['watchP','01-C09'],['watchS','01-C09'],['passageP','01-P13'],['alcoveP','01-P07']]){
    const words=gates.find(g=>g.id===gate).kind.split(' ')
    assert.ok(words.includes(id)&&words.includes(id.replace('-','')),gate)
  }
  const door=gates.find(g=>g.id==='jtwingP')
  assert.match(door.kind,/jefferies/i)
  assert.equal(state.gateIndex.jtwingP.kind,'door')
  state.gateIndex.jtwingP.open=true
  assert.equal(door.open,true)
  for(const entry of entries.values()){
    const crossed=thresholds(entry)
    const through=crossed.some(g=>tubes.includes(g.id))
    for(const spelling of ['jeffries','jefferies'])
      assert.equal(stopTerms(entry,crossed).includes(spelling),through,entry.id)
  }
  for(const [id,labels] of [['svcscoopP',['fuel scoop','methane collector']],['svctorchS',['plasma torch','vector nozzle']]])
    for(const label of labels)assert.ok(stopTerms(entries.get(id)).includes(label),label)
})

test('the directory and direct links identify each D2 panel independently of its hull fitting',()=>{
  assert.equal(fittings.size,spec.access.length)
  assert.equal(accessById.size,fittings.size)
  const titles=new Set()
  for(const a of spec.access){
    const {id}=a,entry=entries.get(id),f=fittings.get(id),v=route(id)
    assert.equal(f.id,a.fitting,id)
    assert.equal(entry.hardwareTitle,a.title,id)
    assert.equal(entry.title,panelName(a),id)
    assert.equal(v.title,entry.title,id)
    assert.match(v.title,/\b(controls|panel)\b/,id)
    assert.ok(v.access&&!publicIds.has(id),id)
    assert.equal(v.zone,'service',id)
    assert.deepEqual(v.eye,a.eye,id)
    assert.deepEqual(v.target,a.target,id)
    assert.equal(entry.address,panelAddress(a),id)
    assert.ok(entry.address.startsWith('D2 · '+(a.panelSide==='P'?'port':'starboard')),id)
    assert.equal(Number(/station ([\d.]+) m/.exec(entry.address)?.[1]),a.panelStation,id)
    assert.ok(hullReference(entry).startsWith('S '+f.p[2].toFixed(2)+' m · '),id)
    titles.add(v.title)
  }
  assert.equal(titles.size,fittings.size)
  // The midships panel, its standing eye and its well have three different stations.
  const a=entries.get('svcgear2S')
  assert.equal(a.title,'S2 pad controls')
  assert.equal(a.eye[2],62.156)
  assert.match(a.address,/starboard midships .*station 62\.00 m/)
  assert.match(hullReference(a),/^S 53\.80 m/)
})

test('every service link uses an exterior preset without changing its regular camera',()=>{
  const originals=structuredClone([...byId.values()])
  for(const [id,f] of fittings){
    const v=outside(id)
    assert.equal(v.mode,'orbit',id)
    assert.equal(byId.get(v.id)?.mode,'orbit',id)
    assert.ok(v.text&&v.title&&v.env,id)
    checkFrame(v,id)
    if(f.kind==='gear')continue
    if(f.kind==='fixed'||f.kind==='sled'){
      // A muzzle or sled viewed from outside is forward of its concealed receiver.
      assert.ok(v.eye[2]<0&&v.target[2]<f.p[2],id)
      assert.equal(v.target[0],f.p[0],id)
    }else if(f.kind==='lift'){
      assert.ok(v.open.includes('lift')&&v.env==='berth',id)
      assert.equal(v.target[2],f.p[2],id)
    }else{
      assert.ok(distance(v.target,f.p)<.5,id)
      if(f.kind==='magazine')assert.deepEqual(v.open,[f.id.slice(0,-1)],id)
      if(f.kind==='picket')assert.equal(v.focus,f.id,id)
      if(f.kind==='scoop')assert.equal(v.env,'jovian',id)
    }
  }
  assert.deepEqual([...byId.values()],originals)
  for(const id of ['suits','01-P10','svcunknown',''])assert.equal(outside(id),undefined)
})

test('each deployed pad frames its own well in landscape and portrait',()=>{
  const pads=[...fittings].filter(([,f])=>f.kind==='gear')
  assert.equal(pads.length,spec.feet.length*2)
  for(const [id,f] of pads){
    const v=outside(id),[x,,z]=f.p
    assert.equal(v.id,'gear')
    assert.equal(v.env,'berth')
    assert.ok(v.portrait,id)
    for(const shot of [v,v.portrait]){
      checkFrame(shot,id)
      assert.ok(Math.sign(x)*shot.eye[0]>Math.abs(x),id)
      assert.ok(shot.eye[1]>spec.apron&&shot.eye[1]<f.p[1],id)
      assert.ok(Math.hypot(shot.target[0]-x,shot.target[2]-z)<1.2,id)
      assert.ok(shot.target[1]>spec.apron&&shot.target[1]<f.p[1],id)
      assert.equal(shot.eye[2]<z,f.id.startsWith('gear1'),id)
    }
  }
  const s3=outside('svcgear3S')
  for(const field of ['eye','target','fov'])assert.deepEqual(s3[field],route('gear')[field])
  assert.deepEqual(s3.portrait,portrait.gear)
})

test('framing overrides preserve walkable eye positions and keep EVA close-ups in the bay',()=>{
  const state={mode:'walk',pose:{},position:[0,0,0],zone:'deck'}
  const sys=systems(state)
  sys.configure('earth',true)
  for(const id of new Set([...Object.keys(cameras),...Object.keys(portrait)])){
    const view=byId.get(id)
    assert.ok(view,id)
    for(const [key,value] of Object.entries(cameras[id]||{}))assert.deepEqual(view[key],value,id)
    for(const v of [view,{...view,...portrait[id]}]){
      checkFrame(v,id)
      if(v.mode!=='walk'||v.seat)continue
      state.zone=v.zone||'deck'
      if(!['apron','car'].includes(v.zone))assert.ok(sys.canWalk(v.eye[0],v.eye[2]),id)
      if(['apron','car'].includes(v.zone))continue
      const level=spec.levels[v.zone]||spec,[x,y,z]=v.eye
      const contains=([a,b,c,d])=>a<=x&&x<=c&&b<=z&&z<=d
      assert.ok(level.walk.some(contains)&&!level.blocks.some(contains),id)
      const height=id==='command'?level.deck+1.64:id==='watch'?level.deck+1.65:eyeHeight(level,x,z)
      assert.ok(Math.abs(y-height)<.001,id)
    }
  }
  const [left,fore,right,aft]=entries.get('01-P10').rect
  for(const id of ['suits','manifold','rescuePacks']){
    const v=route(id)
    for(const [x,,z] of [v.eye,v.target,portrait[id]?.target||v.target])
      assert.ok(x>left&&x<right&&z>fore&&z<aft,id)
  }
  assert.ok(route('manifold').fov<route('suits').fov)
})
