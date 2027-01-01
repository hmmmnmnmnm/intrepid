// Check the deployed R12 at a subpath, with no network or graphics driver.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync, statSync, existsSync} from 'node:fs'
import {createRequire} from 'node:module'
import {runInNewContext} from 'node:vm'
import spec from './ship.json' with {type:'json'}
import {presets, aliases, byId, route} from './views.js'
import {systems, height, liftRect} from './systems.js'
import {environments} from '../environments.js'

const {Window} = createRequire(import.meta.url)('happy-dom')
const dir = 'viewer/vigilant/'
const local = path => 'docs/'+dir+path
const text = path => readFileSync(local(path),'utf8')
const beds = Array.from({length:5},(_,i)=>['B'+(i+1)+'P','B'+(i+1)+'S']).flat()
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
  if(!escort)return
  const groups={}, counts={}, gates=new Set(), tanks=[]
  for(const {name,mesh,extras} of data.nodes) {
    assert(!Object.hasOwn(groups,name),'Duplicate R12 group '+name)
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
      assert.equal(p.mode??4,4)
      const n=data.accessors[p.indices??p.attributes.POSITION].count
      assert(n>0 && n%3===0)
      counts[layer]=(counts[layer]||0)+n/3
    }
  }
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
  for(const id of ['fuelP','fuelS','reactP','reactS','reactP2','reactS2'])assert(request(id,true),id)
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
}

function testRoute(fragment){
  const [id,params]=fragment.split('?')
  assert(byId.has(id)||Object.hasOwn(aliases,id),'Unknown R12 view '+fragment)
  const view=route(id)
  assert.equal(view.id,aliases[id]||id)
  for(const [key,value] of new URLSearchParams(params)){
    if(key==='seat')assert(spec.seats.some(s=>s.id===value),fragment)
    else if(key==='tank')assert(tankIds.has(value),fragment)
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
  const state={mode:'walk',pose:{},position:[0,0,0],zone:'deck'}
  const sys=systems(state)
  sys.configure('earth',true)
  assert.equal(Object.keys(spec.levels).length,2)
  for(const zone of ['deck','service','upper']){
    state.zone=zone
    for(const [x,z] of spec.ladders)assert(sys.canWalk(x,z),zone+' ladder '+x)
  }
  for(const id of [...Object.keys(aliases),'orbit','escort','scoops','dock','lift','landed','command','section','deckplan'])testRoute(id)
  for(const v of presets){
    assert(v.title && v.group && v.text,v.id)
    assert(!v.open||Array.isArray(v.open),v.id)
    if(v.mode==='walk'&&!v.seat&&!['apron','car'].includes(v.zone)){
      state.zone=v.zone||'deck'
      const level=spec.levels[state.zone]||spec
      near(v.eye[1],level.deck+(level.eye||1.62))
      assert(sys.canWalk(v.eye[0],v.eye[2]),'Blocked camera '+v.id)
    }
    for(const p of [v.eye,v.target])assert(p.length===3 && p.every(Number.isFinite),v.id)
    assert(!v.env||locations.has(v.env),v.id)
    for(const gate of v.open||[])assert(spec.gates[gate],v.id+' / '+gate)
    if(v.focus)assert(spec.gates[v.focus],v.id+' / '+v.focus)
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
  assert.equal($('#guardian .kicker span').textContent,'Vigilant R11')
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
  near(mission.wet,3160)
  near(mission.ledger.reduce((sum,p)=>sum+p.days,0),90)
  near(mission.energy-STUDY.flight('r11',{top:false}).energy,14400)
  for(const selector of ['#budget','#pickup','#ledger','#loss']){
    assert($(selector).textContent.length>30,selector)
    assert.doesNotMatch($(selector).textContent,/NaN|Infinity|undefined/)
  }
  const plans=new Map()
  for(const btn of all('#sheets button')){
    btn.click()
    const list=all('#part option')
    const drawn=all('#chart svg [data-id]').map(g=>g.dataset.id)
    const parts=new Set(list.map(o=>o.value))
    assert.equal(parts.size,list.length)
    assert.deepEqual(new Set(drawn),parts)
    for(const option of list)testRoute(option.dataset.view)
    plans.set(btn.dataset.sheet,parts)
  }
  assert.deepEqual(Object.fromEntries([...plans].map(([k,set])=>[k,set.size])),{
    crew:59,watch:34,service:13,upper:19,rescue:27,longitudinal:46,transverse:42,after:41,
    battery:40,magazine:192,tankage:12,systems:26,heat:8,access:16})
  assert.deepEqual(plans.get('tankage'),tankIds)
  for(const link of all('a[href]')){
    const href=link.getAttribute('href')
    const url=new URL(href,start)
    const fragment=url.hash.slice(1)
    if(media.has(href)||href==='Vigilant-refit.pdf')asset(href)
    else if(/^(gallery|watchbook|duty)\.html(?:#|$)/.test(href))asset(href.split('#')[0])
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
  for(const name of ['duty','watchbook']){
    const chapter=new Window({url:base+'guide/'+name+'.html',settings})
    const doc=chapter.document
    doc.write(text('guide/'+name+'.html'))
    for(const el of doc.querySelectorAll('img,link[href]'))asset(el.getAttribute('src')||el.getAttribute('href'))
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

export function checkVigilant(verify){
  assert.equal(spec.revision,'R12')
  assert.equal(spec.name,'Vigilant')
  assert.equal(spec.length,96)
  assert.equal(spec.beam,44)
  assert.equal(spec.collar.bore,1.556)
  assert.equal(spec.collar.seat,2.372)
  assert.equal(spec.feet.length,3)
  const files=new Set(['index.html','Vigilant.glb','Formation.glb',
    ...['index.html','flight.css','field.css','escort.css','duty.css','duty.html','watchbook.css','watchbook.html','escort.webp','mark.svg','plans.js',
       'projection.js','ratings.js','watch.js','fonts/OFL.txt','fonts/barlow-Barlow-Bold.ttf',
       'fonts/barlowcondensed-BarlowCondensed-SemiBold.ttf'].map(f=>'guide/'+f)])
  files.add('guide/gallery.html')
  files.add('guide/Vigilant-refit.pdf')
  assert(readFileSync(local('guide/Vigilant-refit.pdf')).subarray(0,5).equals(Buffer.from('%PDF-')))
  const album=text('guide/gallery.html')
  for(const v of presets){
    const shot='stills/'+v.id+'.jpg'
    files.add('guide/'+shot)
    assert(album.includes('href="../index.html#'+v.id+'"')&&album.includes('src="'+shot+'"'),v.id)
    const jpg=readFileSync(local('guide/'+shot))
    assert(jpg.readUInt16BE()===0xffd8&&jpg.readUInt16BE(jpg.length-2)===0xffd9&&jpg.length>5500,v.id)
  }
  if(existsSync(local('local.js')))files.add('local.js')
  for(const file of files)assert(statSync(local(file)).size>0,file)
  const page=text('index.html')
  const raw=['Vigilant.glb','Formation.glb'].map(file=>readFileSync(local(file)))
  const revision=createHash('sha256').update(raw[0]).update(raw[1]).digest('hex').slice(0,16)
  for(const str of ['Vigilant R12','id="scene"','guide/index.html','Vigilant.glb','Formation',revision])
    assert(page.includes(str),'Rebuild the viewer, missing '+str)
  if(files.has('local.js')){
    const encoded=text('local.js')
    for(const data of raw)assert(encoded.includes(data.toString('base64')),'Stale offline model')
  }
  model(raw[0],true)
  model(raw[1],false)
  cameras()
  testSystems()
  guide(files,verify)
  return [...files].map(f=>dir+f)
}
