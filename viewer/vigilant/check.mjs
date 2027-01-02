import {searchAliases,viewTerms} from './view-picker.js'
import {tubeNames} from './terminology.js'
import {catalog,indexed} from './tour.js'
import {outside} from './hardware.js'
import {bridgeControls} from './bridge-layout.js'
// Check the deployed R15 at a subpath, with no network or graphics driver.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync, statSync, existsSync} from 'node:fs'
import {createRequire} from 'node:module'
import {runInNewContext} from 'node:vm'
import {fileURLToPath} from 'node:url'
import spec from './ship.json' with {type:'json'}
import {presets, aliases, byId, accessById, allViews, route} from './views.js'
import {directory,entries,trail,thresholds,stopTerms,hullReference,inspectLink,inspectShot,roomDetails,roomPosition} from './inspection.js'
import {deckRoute} from './routes.js'
import {weapons,weaponForView} from './weapons.js'
import {weaponBook} from './weapon-book.mjs'
import {systems, height, liftRect, eyeHeight} from './systems.js'
import {vigilantSound} from './sound.js'
import {compartment} from './acoustics.js'
import {environments} from '../environments.js'
import {template} from '../interface/markup.js'

const {Window} = createRequire(import.meta.url)('happy-dom')
const dir = 'viewer/vigilant/'
const local = path => 'docs/'+dir+path
const text = path => readFileSync(local(path),'utf8')
const beds = Array.from({length:7},(_,i)=>['B'+(i+1)+'P','B'+(i+1)+'S']).flat()
const tankIds = new Set([...beds,'WP','WS'])
const near = (actual,expected,tolerance=.0001) =>
  assert(Math.abs(actual-expected)<tolerance,actual+' should be close to '+expected)

function model(bytes,escort) {
  assert.equal(bytes.toString('ascii',0,4),'glTF')
  assert.equal(bytes.readUInt32LE(4),2)
  assert.equal(bytes.readUInt32LE(8),bytes.length)
  assert.equal(bytes.toString('ascii',16,20),'JSON')
  const end=20+bytes.readUInt32LE(12)
  const data=JSON.parse(bytes.toString('utf8',20,end))
  assert.equal(bytes.readUInt32LE(end+4),0x004e4942)
  assert.equal(end+8+bytes.readUInt32LE(end),bytes.length)
  assert(!data.buffers.some(b=>b.uri))
  assert(!data.images?.some(i=>i.uri))
  assert.equal(data.buffers[0].byteLength,bytes.readUInt32LE(end))
  for(const view of data.bufferViews) {
    const packed=view.extensions?.EXT_meshopt_compression
    for(const v of packed?[view,packed]:[view])
      assert((v.byteOffset||0)+v.byteLength <= data.buffers[v.buffer].byteLength)
  }
  assert(data.scenes[data.scene].nodes.length>0)
  assert(data.meshes.length>0 && data.materials.length>0)
  const paint=spec.livery
  const prefix=paint.name+' | '
  const coats=data.materials.filter(m=>m.name?.startsWith(prefix))
  if(!escort){
    assert.equal(coats.length,0,'Intrepid must retain its own finishes')
    return
  }
  // Compare the packed linear glTF colors with the sRGB design swatches.
  const roles={hull:'Hull',battery:'Battery',shoulder:'Shoulder',recognition:'Oxide red'}
  for(const [key,label] of Object.entries(roles)){
    const coat=coats.find(m=>m.name===prefix+label)
    assert(coat,'Missing '+prefix+label)
    const rgb=coat.pbrMetallicRoughness.baseColorFactor
    const bytes=Buffer.from(rgb.slice(0,3).map(v=>
      Math.round(255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055))))
    assert.equal('#'+bytes.toString('hex').toUpperCase(),paint.colors[key],label)
  }
  const groups={}, counts={}, gates=new Set(), tanks=[]
  for(const {name,mesh,extras} of data.nodes) {
    assert(!Object.hasOwn(groups,name),'Duplicate R15 group '+name)
    groups[name]=extras
    const {gate,move,layer,tank}=extras
    if(gate==='apron')assert.deepEqual(move,[])
    else if(gate){
      assert(spec.gates[gate],gate)
      assert(move?.length && move.every(m=>[5,12].includes(m.length)&&m.every(Number.isFinite)),name)
      gates.add(gate)
    }
    if(tank)tanks.push(tank)
    for(const p of data.meshes[mesh].primitives) {
      if(data.materials[p.material]?.name?.startsWith(prefix))
        assert.equal(layer,'skin','Exterior livery on '+name)
      assert.equal(p.mode??4,4)
      const n=data.accessors[p.indices??p.attributes.POSITION].count
      assert(n>0 && n%3===0)
      counts[layer]=(counts[layer]||0)+n/3
    }
  }
  // The downloadable ship must carry the controls and a self-contained
  // face, even when opened without the live renderer.
  const consoles=data.nodes.find(n=>n.extras.system==='consoles')
  const {thrust}=consoles.extras
  const [pod,...duplicates]=data.meshes[consoles.mesh].primitives.filter(p=>data.materials[p.material].name===thrust.material)
  assert(pod&&!duplicates.length&&pod.attributes.TEXCOORD_0!=null)
  const {baseColorTexture}=data.materials[pod.material].pbrMetallicRoughness
  const image=data.images[data.textures[baseColorTexture.index].source]
  assert.equal(image.mimeType,'image/png')
  const {byteOffset,byteLength}=data.bufferViews[image.bufferView]
  const face=bytes.subarray(end+8+byteOffset,end+8+byteOffset+byteLength)
  assert(face.equals(readFileSync('model/vigilant/captain_thrust.png')),'Re-export the Command thrust fascia')
  assert.deepEqual(groups,spec.groups,'Rebuild the ship metadata together with the mesh')
  assert.deepEqual(gates,new Set(Object.keys(spec.gates)))
  assert.deepEqual(tanks.sort(),[...tankIds].sort())
  // Source counts precede gltfpack, which removes degenerate triangles.
  for(const [layer,count] of Object.entries(spec.triangles)){
    assert(counts[layer]<=count && counts[layer]>count*.995,'Unexpected mesh count in '+layer)
  }
}

function testSystems(){
  const state={mode:'orbit',pose:{},position:[0,-1.24,64.2]}
  const {g,configure,request,tick,canWalk}=systems(state)
  const run=seconds=>{for(let n=0;n<seconds*20;n++)tick(.05)}
  configure('earth',true)
  for(const id of ['station','dock','lift','fuelP','fuelS','reactP2','gear','scoops'])assert(!request(id,true),id)
  assert(request('sled',true))
  configure('jovian',true)
  assert(!g.sled.open && g.scoops.open && !g.gear.open)
  assert(!request('forward',true))
  configure('berth',true,['liftIn','liftAft'])
  assert(g.gear.open && !g.scoops.open)
  for(const id of ['fuelP','fuelS'])assert(request(id,true),id)
  for(const id of ['reactP','reactS','reactP2','reactS2'])assert(!request(id,true),id)
  assert.equal(configure('dock',true),false)
  for(const id of ['fuelP','fuelS'])assert(request(id,false),id)
  assert(!request('sled',true))
  assert(request('lift',true))
  assert(!g.liftIn.open && !g.liftAft.open)
  run(1)
  assert.equal(g.lift.progress,0)
  run(15)
  assert.equal(g.lift.progress,1)
  near(height(1),spec.lift.deck-spec.lift.ground)
  near((liftRect[1]+liftRect[3])/2,spec.lift.s)
  assert(!canWalk(0,spec.lift.s))
  // Match the apron to the actual wells, including the relocated pairs.
  const zoneBeforeApron=state.zone
  state.zone='apron'
  for(const [i,[x,z]] of spec.feet.entries())for(const d of [-1,1]){
    const side=d<0?'P':'S'
    const well=spec.hull.find(f=>f.id==='gear'+(i+1)+side)
    assert.deepEqual(well.p,[d*x,-3.108,z])
    assert(!canWalk(d*x,z))
    assert(!canWalk(d*(x+.99),z+1.36))
    assert(canWalk(d*(x+1.4),z))
    if(i===1){
      assert.equal(z,53.8)
      assert(canWalk(d*12,59.7))
    }
    if(i===2){
      assert.equal(z,75.75)
      assert(canWalk(d*10.7,73.4))
    }
  }
  state.zone=zoneBeforeApron
  assert(!request('battery',true))
  configure('dock',true)
  assert(!g.gear.open && !g.lift.open && !g.fuelP.open)
  assert(!request('dock',true))
  assert(request('station',true))
  run(1)
  assert(!request('dock',true))
  run(10)
  assert(request('dockIn',true))
  run(3)
  assert(request('dock',true))
  run(1)
  assert.equal(g.dock.progress,0)
  run(8)
  assert(!g.dockIn.open && !g.liftAft.open && g.dock.progress===1)
  assert(!request('station',false))
  state.inTube=true
  assert(!request('dock',false))
  state.inTube=false
  assert(request('dock',false))
  run(6)
  assert(request('station',false))
  configure('earth',true)
  state.mode='walk'
  const [a,b,c,d]=g.watchP.rect
  state.position=[(a+c)/2,-1.24,(b+d)/2]
  assert(request('watchP',true))
  run(25)
  assert(g.watchP.open && !request('watchP',false))
  state.position=[0,-1.24,48]
  run(25)
  assert.equal(g.watchP.progress,0)

  // With the spine sealed, both detours must work during concurrent
  // operation of the Torch and Field shutters at the D2 junctions.
  for(const [side,sign] of [['P',-1],['S',1]]){
    configure('earth',true)
    const x=sign*8.99
    const doors=['plant','north','south','aft','jtwing','jtkeel'].map(id=>id+side)
    for(const id of doors)assert(request(id,true),id)
    run(.4)
    for(const id of doors)assert(g[id].progress>0 && g[id].progress<1)
    for(const seal of ['north','south']){
      const [l,z,r,t]=g[seal+side].rect
      near((l+r)/2,x)
      assert(r-l>=.899 && !canWalk(x,(z+t)/2))
    }
    for(const id of ['jtwing'+side,'jtkeel'+side]){
      const leaves=Object.values(spec.groups).filter(o=>o.gate===id)
      assert.equal(leaves.length,5)
      for(const leaf of leaves)
        assert(leaf.move.every(([, ,dx,dy,dz])=>dx===0 && dy>0 && dz===0),id)
    }
    run(1)
    assert(!g.splitFore.open && !g.splitAft.open)
    for(let i=0;i<=220;i++){
      const f=i/220
      assert(canWalk(x*f,51.105) && canWalk(x,51.105+10.845*f) && canWalk(x*f,61.95),side+' bypass')
    }
    run(22)
    for(const id of doors)assert.equal(g[id].progress,0)
    // The camera has crossed the seal but the back of the pack is still
    // in the track. Neither the timer nor a manual close may move the leaves.
    for(const id of doors.slice(0,4)){
      const [l,s,r,t]=g[id].rect
      for(const direction of [-1,1]){
        configure('earth',true,[id])
        const dx=r-l<t-s
        state.position=[(l+r)/2+(dx ? .56*direction : 0),-1.24,(s+t)/2+(dx ? 0 : .56*direction)]
        run(21)
        assert(g[id].open && g[id].progress===1 && !request(id,false),id)
        state.position=[0,-1.24,48]
        run(23)
        assert.equal(g[id].progress,0)
      }
    }
  }
}

function testRoute(fragment){
  const [id,params]=fragment.split('?')
  assert(byId.has(id)||accessById.has(id)||Object.hasOwn(aliases,id),'Unknown R15 view '+fragment)
  const view=route(id)
  assert.equal(view.id,aliases[id]||id)
  for(const [key,value] of new URLSearchParams(params)){
    if(key==='outside')assert.equal(outside(value)?.id,id,fragment)
    else if(key==='env')assert(value==='dock'||environments.some(e=>e.id===value),fragment)
    else if(key==='room')assert(roomPosition(value,view),fragment)
    else if(key==='from')assert.equal(entries.get(value)?.view,id,fragment)
    else if(key==='seat')assert(spec.seats.some(s=>s.id===value),fragment)
    else if(key==='tank')assert(tankIds.has(value),fragment)
    else if(key==='controls')assert(bridgeControls.some(c=>c.seat===view.seat && c.area===value),fragment)
    else {
      assert(['open','shut'].includes(key),fragment)
      for(const name of value.split(','))assert(spec.gates[name],fragment)
    }
  }
}
function cameras(){
  const locations=new Set([...environments.map(e=>e.id),'dock'])
  assert.equal(byId.size,presets.length)
  assert(presets.length>=145)
  assert.equal(accessById.size,spec.access.length)
  assert.equal(new Set(allViews.map(v=>v.id)).size,allViews.length)
  const state={mode:'walk',pose:{},position:[0,0,0],zone:'deck'}
  const sys=systems(state)
  sys.configure('earth',true)
  assert.equal(Object.keys(spec.levels).length,2)
  for(const zone of ['deck','service','upper']){
    state.zone=zone
    for(const [x,z] of spec.ladders)assert(sys.canWalk(x,z),zone+' ladder '+x)
  }
  for(const id of [...Object.keys(aliases),'orbit','escort','scoops','dock','lift','landed','command','section','deckplan'])testRoute(id)
  for(const v of catalog)testRoute(v.id)
  for(const {id} of spec.access)testRoute(outside(id).id+'?outside='+id)
  for(const v of allViews){
    assert(v.title && v.group && v.text,v.id)
    assert(!v.open||Array.isArray(v.open),v.id)
    if(v.mode==='walk'&&!v.seat&&!['apron','car'].includes(v.zone)){
      state.zone=v.zone||'deck'
      const level=spec.levels[state.zone]||spec
      near(v.eye[1],v.id==='command'?spec.deck+1.64:v.id==='watch'?spec.deck+1.65:eyeHeight(level,v.eye[0],v.eye[2]))
      assert(sys.canWalk(v.eye[0],v.eye[2]),'Blocked camera '+v.id)
      if(Object.hasOwn(tubeNames,v.id)){
        state.position=v.eye
        state.heading=Math.atan2(v.target[0]-v.eye[0],v.eye[2]-v.target[2])*180/Math.PI
        assert.equal(sys.focus(),v.id,'Wrong door prompt at '+v.id)
      }
    }
    for(const p of [v.eye,v.target])assert(p.length===3 && p.every(Number.isFinite),v.id)
    assert(!v.env||locations.has(v.env),v.id)
    for(const gate of v.open||[])assert(spec.gates[gate],v.id+' / '+gate)
    if(v.focus)assert(spec.gates[v.focus],v.id+' / '+v.focus)
  }
}

function serviceRoutes(){
  assert(spec.compartments.length>=46 && spec.access.length>=100)
  assert.equal(entries.size,directory.length)
  assert.equal(spec.access.length,spec.hull.length)
  assert.equal(new Set(spec.hull.map(f=>f.id)).size,spec.hull.length)
  for(const f of spec.hull){
    assert.equal(f.station,'svc'+f.id)
    const a=entries.get(f.station)
    assert(a?.task && hullReference(a),f.id)
    for(const vector of [f.p,f.accessPoint,f.connection])assert(vector.length===3&&vector.every(Number.isFinite),f.id)
    const [x,y,z]=f.accessPoint
    assert(Math.hypot(x-a.eye[0],y-a.eye[1],z-a.eye[2])<1.5,'Remote inspection point '+a.id)
  }
  assert(spec.runs.length)
  for(const run of spec.runs){
    for(const end of [run.a,run.b])assert(deckRoute(spec,'service',end),'Unreachable tube '+run.id+' / '+end)
  }
  const state={mode:'walk',pose:{},zone:'deck',position:[0,0,0]}
  const sys=systems(state)
  assert.equal(new Set(directory.map(inspectLink)).size,directory.length)
  for(const a of directory){
    const v=route(a.view)
    assert.equal(v.id,a.view,a.id)
    assert(v.mode==='walk'&&!v.seat,a.id)
    assert.equal(v.zone==='car'?'deck':v.zone||'deck',a.zone,a.id)
    if(a.purpose){
      assert(a.equipment.length && a.via.length,a.id)
      for(const id of a.via)assert(entries.get(id)?.via.includes(a.id),a.id+' → '+id)
      for(const id of a.gates)assert(spec.gates[id]?.rect,a.id+' / '+id)
    }else assert(v.access && a.task && a.route && a.feeds?.length,a.id)
    state.zone=a.zone
    const r=trail(a)
    assert(r && r.slot>=0 && r.path.length,'Unreachable stop '+a.id)
    // Open only pressure doors on the plotted path. Replay at the same
    // resolution as the navigation grid, including deck and moving obstacles.
    sys.configure('earth',true,thresholds(a).map(g=>g.id))
    for(let i=0;i<r.path.length;i++){
      const [x,z]=r.path[i],[u,t]=r.path[i+1]||r.path[i]
      assert(x===u||z===t,a.id)
      const n=Math.round((Math.abs(x-u)+Math.abs(z-t))*20)
      for(let j=0;j<=n;j++){
        const px=(Math.round(x*20)+j*Math.sign(u-x))/20
        const pz=(Math.round(z*20)+j*Math.sign(t-z))/20
        if(!sys.canWalk(px,pz))assert.fail('Blocked '+a.id+' at '+px+', '+pz)
      }
    }
    assert(sys.canWalk(...a.point),'Blocked approach '+a.id)
    const direct=roomPosition(a.id,v)
    if(direct){
      sys.configure('earth',true,direct.open)
      assert(sys.canWalk(...a.point),'Blocked inspection '+a.id)
      assert.deepEqual([direct.eye[0],direct.eye[2]],a.point)
    }
    assert(Math.hypot(...r.path.at(-1).map((p,i)=>p-a.point[i]))<.04,a.id)
  }
}

function guide(files,verify){
  const base='https://example.invalid/ships/'+dir
  const start=base+'guide/index.html'
  const settings={disableJavaScriptFileLoading:true,disableJavaScriptEvaluation:true,disableCSSFileLoading:true,disableIframePageLoading:true}
  const window=new Window({url:start,settings})
  const {document,history,location,FormData}=window
  const $=selector=>document.querySelector(selector)
  const all=selector=>Array.from(document.querySelectorAll(selector))
  const record='../../../films/Guardian-Onward'
  const media=new Set(['.mp4','-small.mp4','.jpg','.vtt'].map(ext=>record+ext))
  const asset=ref=>{
    if(media.has(ref))return verify(ref, 'viewer/vigilant/guide/')
    const url=new URL(ref,start)
    assert(url.href.startsWith(base) && files.has(url.href.slice(base.length)),ref)
  }
  document.write(text('guide/index.html'))
  const ids=all('[id]').map(e=>e.id)
  assert.equal(new Set(ids).size,ids.length)
  assert.equal(all('img:not([alt])').length,0)
  for(const el of all('[src],link[href]'))asset(el.getAttribute('src')||el.getAttribute('href'))
  const film=$('#guardian video')
  assert.equal($('#guardian .kicker span').textContent,'Vigilant R13')
  assert.match($('#guardian-log').textContent,/270 metres ahead of Intrepid/)
  assert(film.hasAttribute('controls') && film.hasAttribute('playsinline') && !film.hasAttribute('autoplay'))
  assert.equal(film.getAttribute('preload'),'none')
  assert.equal(film.getAttribute('poster'),record+'.jpg')
  asset(film.getAttribute('poster'))
  assert.equal(film.querySelector('track[kind="captions"]').getAttribute('src'),record+'.vtt')
  const sources=all('#guardian video source')
  assert.deepEqual(sources.map(s=>s.getAttribute('src')),[record+'-small.mp4',record+'.mp4'])
  assert.equal(sources[0].getAttribute('media'),'(max-width: 800px)')
  assert(!sources[1].hasAttribute('media'))
  assert.equal($('#guardian a[download]').getAttribute('href'),record+'.mp4')
  assert($('#guardian a[href="../index.html#escort"]'))
  for(const path of files)if(path.endsWith('.css'))
    for(const [,ref] of text(path).matchAll(/url\(['"]?([^'")]+)['"]?\)/g))asset(ref)

  const context={document,window,history,location,FormData,URLSearchParams,console,
    globalThis:window,requestAnimationFrame:f=>f(),
    Option:function(label,value){
      const el=document.createElement('option')
      el.textContent=label; el.value=value
      return el
    }}
  for(const script of all('script[src]')){
    const path='guide/'+script.getAttribute('src')
    runInNewContext(text(path),context,{filename:path})
  }
  const {STUDY}=window
  const mission=STUDY.flight('r11')
  assert(mission.pass && STUDY.flight('intrepid').pass)
  near(mission.wet,3262)
  near(mission.ledger.reduce((sum,p)=>sum+p.days,0),90)
  near(mission.energy-STUDY.flight('r11',{top:false}).energy,14400)
  for(const selector of ['#budget','#pickup','#ledger','#loss']){
    assert($(selector).textContent.length>30,selector)
    assert.doesNotMatch($(selector).textContent,/NaN|Infinity|undefined/)
  }
  assert.equal(all('#orders details').length,3)
  assert.deepEqual(all('#systems .instruments a').slice(0,4).map(a=>a.hash),
    ['#drive','#plant','#inlet','#processor'])
  assert.equal(all('#systems .station-tabs button').length,8)
  for(const button of all('#systems .station-tabs button')){
    button.click()
    const selected=all('#systems .station-info article:not([hidden])')
    assert.equal(selected.length,1)
    assert.equal(selected[0].id,button.getAttribute('aria-controls'))
    assert.equal(button.getAttribute('aria-pressed'),'true')
  }
  assert.deepEqual(all('#picket-watch [data-frame]').map(b=>Number(b.dataset.frame)),[55,98,158,196,224,313])
  for(const [key,held,single] of [['distant',10,0],['escort400',31,2],['escort120',156,8]]){
    const input=$('#watch-sweep input[value="'+key+'"]')
    input.click()
    assert.equal($('#watch-sweep tr[aria-current]').dataset.range,key)
    assert.equal(all('#watch-sweep svg path').length-1,held)
    assert.equal(all('#watch-sweep circle[fill="none"]').length,single)
  }
  assert.equal($('#watch-peak').textContent,'23.60 / 20 GJ')
  assert.equal($('#watch-end').textContent,'Order rejected')
  $('#watch-relief').click()
  assert.equal($('#watch-end').textContent,'0.00 GJ')
  const plans=new Map()
  const bridgeLinks={
    passagePDoor:['01-P13','bridgePass?open=passageP'],
    reliefHelm:['01-P07','backuphelm?seat=battleHelm'],
    reliefDefence:['01-P07','backuphelm?seat=battleDefence']
  }
  for(const btn of all('#sheets button')){
    btn.click()
    const list=all('#part option')
    const drawn=all('#chart svg [data-id]').map(g=>g.dataset.id)
    const parts=new Set(list.map(o=>o.value))
    assert.equal(parts.size,list.length)
    assert.deepEqual(new Set(drawn),parts)
    for(const option of list){
      testRoute(option.dataset.view)
      if(Object.hasOwn(bridgeLinks,option.value))
        assert.deepEqual([option.dataset.stop,option.dataset.view],bridgeLinks[option.value],option.value)
      if(option.dataset.stop)assert(entries.has(option.dataset.stop),option.dataset.stop)
    }
    const labels={command:'Bridge',dogleg:'Bridge passage',stationP:'Bed B1P isolation station',outP:'Relief bridge',outS:'Casualty station',
      fitP:'Galley',fitS:'Medical bay',washP:'Port cabin ensuite',washS:'Starboard cabin ensuite',
      jump:'Jump drive',lift:'Boarding lift',...tubeNames}
    for(const option of list)if(labels[option.value])
      assert.equal(option.textContent.replace(/^[A-F] · /,''),labels[option.value],btn.dataset.sheet+' / '+option.value)
    plans.set(btn.dataset.sheet,parts)
  }
  assert.deepEqual(Object.fromEntries([...plans].map(([k,set])=>[k,set.size])),{
    crew:64,watch:50,service:21,tubes:8,upper:21,rescue:29,longitudinal:42,transverse:33,after:41,
    battery:40,magazine:132,tankage:16,systems:26,heat:8,access:16})
  for(const side of ['P','S']){
    assert(plans.get('tankage').has('B6'+side))
    assert.deepEqual([...plans.get('magazine')].filter(k=>k.startsWith('Forward'+side)).sort(),Array.from({length:6},(_,i)=>'Forward'+side+(31+i)))
  }
  for(const name of Object.keys(bridgeLinks))assert(plans.get('watch').has(name),name)
  assert(plans.get('crew').has('passagePDoor'))
  for(const room of ['reliefBerths','dryStore'])for(const sheet of ['upper','transverse'])assert(plans.get(sheet).has(room),sheet+' '+room)
  // The after bypass seals now open on the rescue landing.
  for(const side of ['P','S'])assert(plans.get('rescue').has('south'+side+'Door'))
  assert.deepEqual(plans.get('tankage'),tankIds)
  for(const link of all('a[href]')){
    const href=link.getAttribute('href')
    const url=new URL(href,start)
    const fragment=url.hash.slice(1)
    if(href==='../../../index.html'||href==='../../../index.html#briefing')verify(href,'viewer/vigilant/guide/')
    else if(media.has(href)||href==='Vigilant-refit.pdf')asset(href)
    else if(/^(gallery|watchbook|duty|service|weapons|design)\.html(?:#|$)/.test(href)){
      asset(href.split('#')[0])
      if(fragment&&href.startsWith('service.html'))assert(entries.has(fragment),href)
      if(fragment&&href.startsWith('weapons.html'))assert(weapons.some(w=>w.id===fragment),href)
    }
    else if(url.href.startsWith(base+'index.html#'))testRoute(fragment)
    else {
      assert(url.href.startsWith(start+'#'),href)
      const [id,query]=fragment.split('?')
      assert(ids.includes(id),href)
      if(query){
        const q=new URLSearchParams(query)
        if(q.has('tank'))assert(tankIds.has(q.get('tank')),href)
        if(q.has('sheet')){
          const set=plans.get(q.get('sheet'))
          assert(set && (!q.has('part')||set.has(q.get('part'))),href)
        }
      }
    }
  }
  for(const name of ['design','duty','watchbook','service','gallery','weapons']){
    const chapter=new Window({url:base+'guide/'+name+'.html',settings})
    const doc=chapter.document
    doc.write(text('guide/'+name+'.html'))
    if(name==='duty'){
      assert(doc.querySelector('script[src="sprint.js"]'))
      const chapterContext={...context,document:doc,STUDY}
      runInNewContext(text('guide/sprint.js'),chapterContext)
      assert.equal(doc.querySelectorAll('#numbers tr').length,7)
      assert(doc.querySelector('#numbers').textContent.includes('12.94 km/s'))
      const boost=doc.querySelector('#boost')
      boost.checked=false
      boost.onchange()
      assert(doc.querySelector('#numbers').textContent.includes('11.77 km/s'))
    }
    if(name==='weapons'){
      assert.equal(text('guide/weapons.html'),weaponBook())
      assert.equal(new Set(weapons.map(w=>w.id)).size,weapons.length)
      for(const w of weapons){
        assert(doc.getElementById(w.id),w.id)
        for(const id of [...Object.keys(w.views),w.service]){
          testRoute(id)
          assert.equal(weaponForView(id),w.id,id)
        }
        if(w.plan){
          const q=new URLSearchParams('sheet='+w.plan)
          assert(plans.get(q.get('sheet'))?.has(q.get('part')),w.plan)
        }
      }
      for(const v of spec.access.filter(a=>a.kind==='Ordnance'))assert(weaponForView(v.id),v.id)
    }
    if(name==='gallery'){
      const views=catalog,terms=searchAliases(views)
      const cards=Array.from(doc.querySelectorAll('article[data-group]'))
      assert.equal(cards.length,views.length)
      for(const [i,v] of views.entries()){
        const card=cards[i]
        assert.equal(Number(card.dataset.number),i+1)
        assert.equal(card.dataset.group,v.group)
        assert.equal(card.dataset.search,viewTerms(v,terms),v.id)
        assert.equal(card.querySelector('.photo').id,v.id)
        assert.equal(card.querySelector('.legend span').textContent,v.title)
      }
    }
    if(name==='service'){
      const cards=Array.from(doc.querySelectorAll('article[data-deck]'))
      assert.equal(cards.length,directory.length)
      for(const a of directory){
        const card=doc.getElementById(a.id)
        assert.equal(card?.dataset.search,stopTerms(a),a.id)
        assert.equal(card.querySelector('h2').textContent,a.title,a.id)
        assert(card?.dataset.deck===a.zone && card.dataset.type===a.kind,a.id)
        assert(card.querySelector('img').getAttribute('src')==='stills/'+inspectShot(a)+'.jpg',a.id)
        assert(card.querySelector('a[href="../index.html#'+inspectLink(a)+'"]'),a.id)
        if(trail(a).distance)assert(card.querySelector('a[href="../index.html#'+a.view+'?from='+a.id+'"]'),a.id)
      }
    }
    for(const el of doc.querySelectorAll('img[src],link[href]'))asset(el.getAttribute('src')||el.getAttribute('href'))
    for(const a of doc.querySelectorAll('a[href]')){
      const href=a.getAttribute('href'),[part,id]=href.split('#')
      if(part==='../index.html'&&id)testRoute(id)
      else if(!part)assert(doc.getElementById(id),href)
      else if(part==='index.html'&&id)assert(ids.includes(id.split('?')[0]),href)
      else if(part.startsWith('../../../'))verify(href,'viewer/vigilant/guide/')
      else {asset(part);if(id)assert(text('guide/'+part).includes('id="'+id+'"'),href)}
    }
    chapter.close()
  }
  window.close()
}

// Exercise the actual control without a GPU. Only the camera driver is
// stubbed, so footer numbering, active rows and inspection links stay linked.
function checkViewControls(){
  const bundle=createRequire(import.meta.url)('esbuild').buildSync({
    entryPoints:[fileURLToPath(new URL('interface.js',import.meta.url))],bundle:true,
    write:false,format:'iife',globalName:'viewer',target:'es2022',
    loader:{'.css':'empty','.webp':'dataurl','.jpg':'binary'},define:{__SCOUT_PAGE_REV__:'"test"',__R12_REV__:'"mesh"'}
  })
  const window=new Window({url:'https://example.invalid/viewer/vigilant/'})
  const {document,location}=window
  function Option(title,id){
    const el=document.createElement('option')
    el.textContent=title;el.value=id
    return el
  }
  const {controls}=runInNewContext(bundle.outputFiles[0].text+'\nviewer',{window,document,location,Option,btoa,atob,clearTimeout,URLSearchParams,matchMedia:q=>window.matchMedia(q)})
  document.body.innerHTML='<canvas tabindex="0"></canvas><div id="ui"></div>'
  const find=s=>document.querySelector(s)
  const state={position:[0,0,0],pose:{},zone:'deck',heading:0}
  systems(state).configure('earth',true)
  const on=(el,event,fn)=>el.addEventListener(event,fn)
  function show(id){
    const view=route(id)
    Object.assign(state,{id,view,mode:view.mode,zone:view.zone||'deck',position:view.eye,section:view.section})
    ui.current()
  }
  const ui=controls(find('#ui'),find('canvas'),state,on,(key,id)=>{if(key==='view')show(id)})
  const rows=[...document.querySelectorAll('#iv-list [data-id]')]
  const active=()=>find('#iv-list [aria-current=true]').dataset.id
  const key=name=>document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown',{key:name,bubbles:true,cancelable:true}))
  try{
    show('orbit');ui.ready()
    for(const parent of ['.iv-links','.iv-failure'])
      assert.equal(find(parent+' a[download="Vigilant.glb"]').getAttribute('href'),'Vigilant.glb?v=mesh')
    assert.deepEqual(rows.map(b=>b.dataset.id),catalog.map(v=>v.id))
    assert.equal(find('.iv-category b').textContent,'Flight')
    assert.equal(find('.iv-category span').textContent,'01 / '+rows.length)
    assert.equal(find('#iv-picker select, #iv-list i, #iv-picker .r-lists'),null)
    assert(!rows.some(b=>accessById.has(b.dataset.id)))
    assert.equal(find('.iv-prev').dataset.hint,rows.at(-1).querySelector('span').textContent)
    find('.iv-prev').click();assert.equal(active(),rows.at(-1).dataset.id)
    find('.iv-next').click();assert.equal(active(),'orbit')
    find('[data-mode=orbit]').click()
    assert.equal(document.activeElement,rows[0])
    key('Escape');assert(find('#iv-picker').hidden)
    show('dcport')
    find('[data-mode=orbit]').click();assert.equal(active(),'orbit')
    find('[data-mode=walk]').click();assert.equal(active(),'dcport')
    find('[data-mode=orbit]').click();assert.equal(active(),'orbit')
    const chooser=find('.iv-choose')
    const touch=(type,x)=>chooser.dispatchEvent(new window.PointerEvent(type,{pointerType:'touch',pointerId:1,clientX:x,button:0,bubbles:true}))
    touch('pointerdown',120);touch('pointerup',56)
    chooser.dispatchEvent(new window.MouseEvent('click',{detail:1,bubbles:true}))
    assert.equal(active(),rows[1].dataset.id)
    assert(find('#iv-picker').hidden)
    key('1');assert.equal(active(),'orbit')
    key('v');assert.equal(document.activeElement,rows[0])
    key('ArrowUp');assert.equal(document.activeElement,rows.at(-1))
    key('/')
    const input=find('#iv-picker input')
    assert.equal(document.activeElement,input)
    const search=q=>{input.value=q;input.dispatchEvent(new window.Event('input'))}
    search('#00002');assert.deepEqual(rows.filter(b=>!b.hidden),[rows[1]])
    search('svcB1P');assert(!rows.some(b=>!b.hidden))
    for(const query of ['Jeffries tubes','Jefferies']){
      search(query)
      assert.deepEqual(rows.filter(b=>!b.hidden).map(b=>b.dataset.id),['routes','jtwingS','jtbowS','jtwaistS'])
      assert.deepEqual([...document.querySelectorAll('#r-inspection-views [data-view]')].map(b=>b.dataset.view).filter(id=>tubeNames[id]),Object.keys(tubeNames))
    }
    for(const [q,id] of [['Jeffries tubes','routes'],['Bridge','command'],['Ops','command'],['CIC','command'],['Relief bridge','backuphelm'],['Battle bridge','backuphelm'],['Reserve helm','backuphelm'],['Medical bay','medical'],['EVA','suits']]){
      search(q);key('Enter');assert.equal(active(),id,q)
      if(id!=='suits')key('/')
    }
    assert.equal(document.activeElement,find('canvas'))
    show('svcB1P')
    assert.equal(find('.iv-title').textContent,route('svcB1P').title)
    assert.equal(active(),indexed('svcB1P'))
    const parent=rows.findIndex(b=>b.dataset.id===active())
    assert(parent>=0)
    key(']');assert.equal(active(),rows[(parent+1)%rows.length].dataset.id)
    for(const id of ['fitB1P','fitintake2S','fitdock']){
      show(id)
      find('.r-access').click()
      assert.equal(find('#r-entries [aria-current=true]').dataset.stop,route(id).panelId)
      find('#r-directory .iv-close').click()
    }
    find('.r-access').click()
    const access=find('#r-directory input')
    const stops=term=>{
      access.value=term;access.dispatchEvent(new window.Event('input'))
      return [...document.querySelectorAll('#r-entries [data-stop]')].filter(b=>!b.hidden).map(b=>b.dataset.stop)
    }
    assert.deepEqual(stops('svcB1P'),['svcB1P'])
    assert.equal(stops('unlisted station').length,0)
    assert(stops('port ladder').includes('svcB1P'))
    assert.equal(stops('').length,directory.length)
    find('#r-directory .iv-close').click()
    // Unchanged frames must leave the HUD alone. A new reading still paints
    // on the next update, including when a different deck was just selected.
    function checkIdle(){
      const observer=new window.MutationObserver(()=>{})
      observer.observe(find('#ui'),{subtree:true,attributes:true,childList:true,characterData:true})
      ui.update()
      const writes=observer.takeRecords()
      observer.disconnect()
      assert.equal(writes.length,0,'idle HUD writes in '+state.id)
    }
    state.tank=''
    show('orbit');checkIdle()
    const ships=find('.fleet-menu')
    assert(!ui.busy());ships.showModal();assert(ui.busy());ships.close();assert(!ui.busy())
    show('deckplan');checkIdle()
    state.section=2.25;ui.update()
    assert.equal(find('#iv-cut').value,'2.25')
    assert.equal(find('output[for=iv-cut]').textContent,'2.25 m')
    show('upperdeck');checkIdle()
    assert.equal(find('#r-plan').getAttribute('href'),'guide/index.html#plans?sheet=upper')
    show('serviceFore');checkIdle()
    state.position=[1,0,25];state.heading=90;ui.update()
    assert.equal(find('.iv-scope svg').getAttribute('viewBox'),'-11 13 24 24')
    assert.equal(find('.escort-you').getAttribute('transform'),'translate(1 25) rotate(90)')
    assert.equal(find('.iv-scope [data-deck=deck]').style.display,'none')
    assert.equal(find('.iv-scope [data-deck=service]').style.display,'')
    state.seat=spec.seats.find(s=>s.id==='captain')
    state.instruments={pitch:0,heading:90,bank:0}
    show('command');checkIdle()
    state.instruments.bank=12;ui.update()
    assert.equal(find('.iv-attitude i').style.transform,'translateY(0px) rotate(-12deg)')
    assert.deepEqual([...document.querySelectorAll('.iv-axis output')].map(el=>el.textContent),['0°','90°','12°'])
    checkIdle()
  }finally{ui.dispose();window.close()}
}

export function checkVigilant(verify){
  assert.equal(spec.revision,'R15')
  assert.equal(spec.name,'Vigilant')
  assert.equal(spec.length,96)
  assert.equal(spec.beam,44)
  assert.equal(spec.collar.bore,1.556)
  assert.equal(spec.collar.seat,2.372)
  assert.equal(spec.feet.length,3)
  assert.equal(spec.compartments.length,50)
  assert.equal(spec.seats.length,8)
  for(const station of spec.seats){
    const id=station.id.startsWith('battle')?'01-P07':'01-C09'
    const [a,b,c,d]=spec.compartments.find(r=>r.id===id).rect
    const [x,,z]=station.eye
    assert(x>a&&x<c&&z>b&&z<d,station.id+' outside '+id)
  }
  // Test the model headings, independent of the inspection cameras.
  const forward=spec.seats.filter(s=>!s.id.startsWith('battle')&&s.target[2]<s.eye[2])
  assert.deepEqual(forward.map(s=>s.id).sort(),['captain','operations','pilot','sensor','systems'])
  const conn=forward.find(s=>s.id==='captain')
  near(conn.eye[0],0)
  near(conn.target[0],0)
  near(conn.eye[2],47.984)
  assert(forward.every(s=>s===conn||(s.eye[1]<conn.eye[1]&&s.eye[2]<conn.eye[2])))
  const navigator=spec.seats.find(s=>s.id==='navigation')
  near(navigator.eye[0],2.46)
  near(navigator.eye[2],48.526)
  near(navigator.target[0],navigator.eye[0])
  assert(navigator.target[2]>navigator.eye[2])
  for(const [port,starboard] of [['sensor','pilot'],['systems','operations']]){
    const left=spec.seats.find(s=>s.id===port),right=spec.seats.find(s=>s.id===starboard)
    for(const field of ['eye','target']){
      const [x,y,z]=left[field],[a,b,c]=right[field]
      assert(x<0&&a>0&&Math.abs(x+a)<1e-5,port+' and '+starboard+' lateral spacing')
      assert(Math.abs(y-b)<1e-5,port+' and '+starboard+' height')
      assert(Math.abs(z-c)<1e-5,port+' and '+starboard+' station')
    }
  }
  const files=new Set(['index.html','Vigilant.glb','Formation.glb','Berth.glb','concrete.jpg',
    ...['index.html','flight.css','field.css','escort.css','duty.css','duty.html','watchbook.css','watchbook.html','escort.webp','mark.svg','plans.js',
       'projection.js','ratings.js','sprint.js','watch.js','fonts/OFL.txt','fonts/barlow-Barlow-Bold.ttf',
       'fonts/barlowcondensed-BarlowCondensed-SemiBold.ttf'].map(f=>'guide/'+f)])
  files.add('guide/gallery.html')
  for(const asset of ['design.html','design.css','concept-02.png','model-05.png','endurance-10.png'])files.add('guide/'+asset)
  files.add('guide/Vigilant-Design-Brief.pdf')
  assert(readFileSync(local('guide/Vigilant-Design-Brief.pdf')).subarray(0,5).equals(Buffer.from('%PDF-')))
  files.add('guide/weapons.html')
  files.add('guide/service.html')
  files.add('guide/Vigilant-refit.pdf')
  assert(readFileSync(local('guide/Vigilant-refit.pdf')).subarray(0,5).equals(Buffer.from('%PDF-')))
  const album=text('guide/gallery.html')
  assert.deepEqual(new Set(roomDetails.map(inspectShot)),new Set(['room01-C04','room01-C05','room03-S09']))
  for(const a of roomDetails){
    const file='guide/stills/'+inspectShot(a)+'.jpg'
    const jpg=readFileSync(local(file))
    assert(jpg.readUInt16BE()===0xffd8&&jpg.readUInt16BE(jpg.length-2)===0xffd9&&jpg.length>5500,file)
    assert(!jpg.equals(readFileSync(local('guide/stills/'+a.view+'.jpg'))),file+' duplicates the survey still')
    files.add(file)
  }
  for(const v of allViews){
    const shot='stills/'+v.id+'.jpg'
    files.add('guide/'+shot)
    const listed=catalog.some(row=>row.id===v.id)
    assert.equal(album.includes('href="../index.html#'+v.id+'"'),listed,v.id)
    assert.equal(album.includes('src="'+shot+'"'),listed,v.id)
    const jpg=readFileSync(local('guide/'+shot))
    assert(jpg.readUInt16BE()===0xffd8&&jpg.readUInt16BE(jpg.length-2)===0xffd9&&jpg.length>5500,v.id)
  }
  for(const file of ['atlantic-far.jpg','atlantic-near.jpg','nile-near.jpg','nile-far.jpg','voyager-1.jpg','voyager-2.jpg','exuma-nw.jpg','exuma-ne.jpg','exuma-sw.jpg','exuma-se.jpg','cosmic-reef.jpg','crater.jpg']){
    const img=readFileSync(local(file))
    assert(img.equals(readFileSync(new URL(file,import.meta.url)))&&img.readUInt16BE()===0xffd8,file)
    assert(text('index.html').includes(createHash('sha256').update(img).digest('hex').slice(0,16)),file)
    if(existsSync(local('local.js')))assert(text('local.js').includes(img.toString('base64')),file)
    files.add(file)
  }
  if(existsSync(local('local.js')))files.add('local.js')
  for(const file of files)assert(statSync(local(file)).size>0,file)
  const page=text('index.html')
  const raw=['Vigilant.glb','Formation.glb'].map(file=>readFileSync(local(file)))
  const revision=createHash('sha256').update(raw[0]).update(raw[1]).digest('hex').slice(0,16)
  for(const name of ['Berth.glb','concrete.jpg']){
    const bytes=readFileSync(local(name))
    assert(bytes.equals(readFileSync('viewer/payload/'+name)),name+' differs from the original')
    assert(page.includes(name+'?v='+createHash('sha256').update(bytes).digest('hex').slice(0,16)))
    raw.push(bytes)
  }
  if(!files.has('local.js'))assert(page.includes('rel="preload" href="Vigilant.glb?v='+revision+'" as="fetch" crossorigin'))
  for(const str of ['Vigilant R15','id="scene"','guide/index.html','Vigilant.glb','Formation',revision])
    assert(page.includes(str),'Rebuild the viewer, missing '+str)
  if(files.has('local.js')){
    const encoded=text('local.js')
    for(const data of raw)assert(encoded.includes(data.toString('base64')),'Stale offline model')
  }
  model(raw[0],true)
  model(raw[1],false)
  cameras()
  checkViewControls()
  testSystems()
  serviceRoutes()
  guide(files,verify)
  return [...files].map(f=>dir+f)
}

// A future upstream sync must retain the homepage links and both viewer menus.
export function checkShipPicker({window,document,viewerUrl,version,text}){
  const $=selector=>document.querySelector(selector)
  const picker=$('#ship-picker')
  const links=[...picker.querySelectorAll('a')]
  const escort='viewer/vigilant/?v='+version('viewer/vigilant/index.html')+'#'
  const guide='viewer/vigilant/guide/?v='+version('viewer/vigilant/guide/index.html')
  assert.equal($('.hero h1').textContent.trim(),'Intrepid')
  for(const selector of ['.mast .entry','.hero .button'])
    assert.equal($(selector).getAttribute('href'),viewerUrl+'orbit')
  assert.equal(picker.querySelector('summary').textContent.trim(),'Choose ship')
  assert.deepEqual([...picker.querySelectorAll('strong')].map(el=>el.textContent),['Intrepid','Vigilant'])
  assert.deepEqual(links.map(a=>a.getAttribute('href')),
    [viewerUrl+'orbit',escort+'orbit',escort+'escort'])
  const scout=text('viewer/index.html'), escortPage=text('viewer/vigilant/index.html')
  assert.equal($('.mast .bar > .entry').getAttribute('href'),viewerUrl+'orbit')
  const role=$('#briefing .references a[href*="vigilant/guide/"]')
  assert.equal(role.getAttribute('href'),guide+'#orders')
  assert.match(role.textContent,/Vigilant · Taskforce escort/)
  assert(!scout.includes('Vigilant.glb'))
  const menu='viewer/vigilant/ships.js', style='viewer/vigilant/ships.css'
  const addition='<link rel="stylesheet" href="vigilant/ships.css?v='+version(style)+'">\n'+
    '<script defer src="vigilant/ships.js?v='+version(menu)+'"></script>\n'
  assert(scout.includes(addition),'The hosted Intrepid viewer must offer Ships')
  assert(text(menu).includes('fleet-choose')&&text(menu).includes('vigilant/'))
  assert(text(style).includes('fleet-choose'))
  // Exercise the actual published addon against the scout's UI mount. A link
  // to a closed-up scout must not apply those door settings to the escort.
  const port=new Window({url:'https://example.invalid/ships/viewer/#command?env=rocky&shut=med,lab'})
  port.document.body.innerHTML='<div id="ui"><div class="iv">'+template+'</div></div>'
  const original=port.document.querySelector('#ui').innerHTML
  runInNewContext(text(menu),{window:port,document:port.document,location:port.location,btoa,atob,URLSearchParams})
  const find=s=>port.document.querySelector(s)
  assert.equal(find('.fleet-choose').textContent,'Ships')
  const send=(key,code,shiftKey=false)=>port.document.body.dispatchEvent(new port.KeyboardEvent('keydown',
    {key,code,shiftKey,bubbles:true,cancelable:true}))
  assert(send('v','KeyV'))
  assert(!find('.fleet-menu').open)
  assert(!send('V','KeyV',true))
  assert(find('.fleet-menu').open)
  assert.equal(find('.fleet-row[aria-current] strong').textContent,'Intrepid')
  assert.equal(find('.fleet-row:not([aria-current])').getAttribute('href'),'vigilant/#command?env=rocky')
  const choices=[...find('.fleet-menu').querySelectorAll('a')]
  assert.equal(choices.length,3)
  assert.equal(choices[2].getAttribute('href'),'vigilant/#escort')
  assert.equal(choices[2].textContent,links[2].textContent.trim())
  send('ArrowUp','ArrowUp')
  assert.equal(port.document.activeElement,choices[2])
  send('ArrowDown','ArrowDown')
  assert.equal(port.document.activeElement,choices[0])
  const clean=find('#ui').cloneNode(true)
  clean.querySelector('.fleet-choose').remove()
  clean.querySelector('.fleet-menu').remove()
  assert.equal(clean.innerHTML,original,'Ships must leave the original Intrepid controls and Guide intact')
  send('Escape','Escape')
  assert(!find('.fleet-menu').open)
  port.location.hash='orbitalpair?shut=lab'
  find('.fleet-choose').click()
  assert.equal(find('.fleet-row:not([aria-current])').getAttribute('href'),'vigilant/#orbit')
  port.close()
  assert(escortPage.includes('fleet-choose') && escortPage.includes('Choose a ship'))
  assert(escortPage.includes('guide/index.html#orders'))
  assert(escortPage.includes(version('viewer/index.html')))
  assert(escortPage.includes('vigilant.sound.v1'))
  const scoutPreferences=JSON.stringify({enabled:false,volume:.32})
  window.localStorage.setItem('intrepid.sound.v1',scoutPreferences)
  const audioDoc={defaultView:{AudioContext:class {},localStorage:window.localStorage}}
  const state={}
  const sound=vigilantSound(state,null,audioDoc,()=>{})
  assert(state.sound)
  sound.change('sound',false)
  sound.dispose()
  assert.equal(window.localStorage.getItem('intrepid.sound.v1'),scoutPreferences)
  assert.equal(JSON.parse(window.localStorage.getItem('vigilant.sound.v1')).enabled,false)
  assert.equal(compartment(0,-1.24,47.74),'Bridge')
  assert.equal(compartment(-14.2,-1.24,51),'Bridge')
  assert.equal(compartment(-3.28,-1.24,33),'Main passage')
  assert.equal(compartment(0,.82,45),'Service plant')
  assert.equal(compartment(0,-4,68.42),'Transfer lock')
  assert.match(text('films/Guardian-Onward.vtt'),/^WEBVTT[\s\S]+00:00:19\.950/)
  for(const suffix of ['','-small']){
    const movie=readFileSync(local('../../films/Guardian-Onward'+suffix+'.mp4'))
    assert(movie.indexOf('moov')>0 && movie.indexOf('moov')<movie.indexOf('mdat'))
  }
  const script='viewer/vigilant/choose.js'
  assert($('script[src="'+script+'?v='+version(script)+'"]'))
  runInNewContext(text(script),{window,document})
  assert(!picker.open)
  document.dispatchEvent(new window.KeyboardEvent('keydown',{code:'KeyV',key:'V',shiftKey:true,bubbles:true}))
  assert(picker.open)
  assert.equal(document.activeElement,links[0])
  window.dispatchEvent(new window.Event('pageshow'))
  assert(picker.open)
  document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}))
  assert.equal(document.activeElement,links[1])
  document.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Escape',bubbles:true}))
  assert(!picker.open)
  assert.equal(document.activeElement,picker.querySelector('summary'))
  picker.open=true
  $('.hero h1').click()
  assert(!picker.open)
  console.log('Verified the Intrepid default, Vigilant ship picker and separate sound settings.')
}
