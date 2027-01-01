// Check the exact static files at a project subpath. No web server required.
import {readFileSync,existsSync,statSync,readdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
import {checkVigilant} from '../viewer/vigilant/check.mjs'
import {viewRoute} from '../viewer/routes.js'
import {tankRegister} from './tanks.mjs'
import {presets} from '../viewer/presets.js'
import {checkGuides} from './check-guides.mjs'
import {checkExport, checkModel} from './check-model.mjs'
import {drawings} from './drawings.mjs'
import {environments} from '../viewer/environments.js'

const require=createRequire(new URL('../viewer/package.json',import.meta.url))
const {Window}=require('happy-dom')
const base='https://example.invalid/intrepid/'
const root=fileURLToPath(new URL('../docs/',import.meta.url))
const local=name=>resolve(root,name)
const text=name=>readFileSync(local(name),'utf8')
const fingerprint=body=>createHash('sha256').update(body).digest('hex')
const file=path=>assert(existsSync(local(path)) && statSync(local(path)).isFile(),path)
const links=new Set()
const versions=new Map()
function version(path) {
  if (!versions.has(path)) versions.set(path, fingerprint(readFileSync(local(path))).slice(0,12))
  return versions.get(path)
}
const viewerUrl='viewer/?v='+version('viewer/index.html')+'#'
const planUrl='plans.html?v='+version('plans.html')+'#'
const entries=new Set()
const sheets=Object.values(drawings).flat().map(a=>a[0])
const source=text('index.html')
const register=tankRegister(local('diagrams/tankage.csv'))
const tankIds=new Set(register.groups.flatMap(g=>g.cells.map(c=>c.id)))
assert.equal(register.csv,text('diagrams/tankage.csv'))
assert.equal(tankIds.size,143)
const settings={disableJavaScriptFileLoading:true,disableJavaScriptEvaluation:true,disableCSSFileLoading:true,disableIframePageLoading:true}
function fixture(hash=''){
  const window=new Window({url:base+hash,settings})
  const {document,history,location}=window
  document.write(source)
  const $=s=>document.querySelector(s), all=s=>Array.from(document.querySelectorAll(s))
  const evaluate=()=>runInNewContext(text('flight.js'),{window,document,history,location,performance,
    requestAnimationFrame:f=>f(),console})
  return {window,document,history,location,$,all,evaluate}
}
const {window,document,$,all,evaluate}=fixture()
for(const item of all('[id]')){
  assert(!entries.has(item.id),'Duplicate id '+item.id)
  entries.add(item.id)
}
assert.equal(all('h1').length,1)
assert.match($('.facts').textContent,/Freight capacity\s*24 TEU/)
assert.match($('.instruments').textContent,/APC \+ 8 TEU · 4 per side forward of the doors/)
assert.match($('.instruments').textContent,/24 TEU · 6 port, 12 centre, 6 starboard/)
assert.match($('.instruments').textContent,/6.4 m clear · 3 m crest radius/)
assert($('.instruments').textContent.includes('8.5 m ducts · 5.1 m outlets · 4 vanes each'))
assert($('.instruments').textContent.includes('Three level bays aft of the 7.3° incline'))
assert.match($('.instruments').textContent,/4 H6 repair units · 8 D8 crawlers · 2 charging bays/)
for (const camera of ['apronkeel','rescue','stowage','hoists','store','crest','rampfoot','baya','exhaust','wingroot']) {
  assert($('.instruments a[href="'+viewerUrl+camera+'"]'), 'Missing technical readout link to '+camera)
}
const tailBank=register.groups.find(g=>g.view==='tailtanks')
assert(source.includes(tailBank.cells.reduce((v,c)=>v+c.volume,0).toFixed(3)+' m³'))
assert.equal(all('#trailer [data-log]').length,8)
assert.equal(all('.photo[data-group="Flight log"]').length,8)
const film=$('#trailer video')
assert(film.hasAttribute('controls') && film.hasAttribute('playsinline') && !film.hasAttribute('autoplay'))
assert.equal(film.getAttribute('preload'),'none')
assert.equal(film.querySelector('track[kind="captions"]').getAttribute('src'),'films/Intrepid-trailer.vtt')
assert.match(text('films/Intrepid-trailer.vtt'),/^WEBVTT[\s\S]+Then we don’t run/)
assert.equal($('#trailer .next-reel').getAttribute('href'),'viewer/vigilant/guide/?v='+version('viewer/vigilant/guide/index.html')+'#guardian')
assert.match(text('films/Guardian-Onward.vtt'),/^WEBVTT[\s\S]+00:00:19\.950/)
for(const suffix of ['','-small']){
  const movie=readFileSync(local('films/Guardian-Onward'+suffix+'.mp4'))
  assert(movie.indexOf('moov')>0 && movie.indexOf('moov')<movie.indexOf('mdat'))
}
for(const suffix of ['','-720p']){
  const name='films/Intrepid-trailer'+suffix+'.mp4'
  assert(film.querySelector('source[src="'+name+'"]'))
  const data=readFileSync(local(name))
  assert(data.indexOf('moov')>0 && data.indexOf('moov')<data.indexOf('mdat'))
}
assert.match($('.facts').textContent,/Acceleration limit\s*10 g/)
assert.match($('.instruments').textContent,/450 c · 100 GW · Velocity retained/)
assert.match($('.instruments').textContent,/2 × 450 GW · 900 GW total/)
assert.match($('.instruments').textContent,/100× thrust per jet watt · 360 GW combined draw/)
assert.match($('.instruments').textContent,/Below 10⁻¹¹ s⁻² for each body/)
assert.match($('.instruments').textContent,/2 × 100 MN · 200 MN total · 10 g limit/)
assert(!source.includes('{{'))
assert(!source.includes('Intrepid.glb'),'Briefing must not preload the model')
assert.equal(all('.plate').length,sheets.length)
assert.equal(all('img:not([alt])').length,0)
for(const item of all('[aria-labelledby],[aria-controls],[aria-describedby]'))
  for(const attr of ['aria-labelledby','aria-controls','aria-describedby'])
    for(const id of (item.getAttribute(attr)||'').split(' ').filter(Boolean))
      assert(entries.has(id),'No accessible target '+id)
function verify(href,from=base){
  assert(href,'Empty link')
  const url=new URL(href,from)
  if(url.origin!==new URL(base).origin){
    assert.equal(url.protocol,'https:')
    assert(['github.com','www.solarsystemscope.com','creativecommons.org','hmmmnmnmnm.github.io'].includes(url.hostname),url.hostname)
    return
  }
  assert(url.href.startsWith(base),url.href)
  const rel=url.pathname.slice(new URL(base).pathname.length)
  const path=rel.endsWith('/')||!rel?rel+'index.html':rel
  file(path)
  links.add(path)
  if(url.searchParams.has('v') || path==='viewer/index.html' || path==='plans.html' || /^(?:photos|diagrams)\//.test(path))
    assert.equal(url.searchParams.get('v'),version(path),'Stale or unversioned link to '+path)
  if(!url.hash)return
  const fragment=url.hash.slice(1)
  if(path==='viewer/index.html'){
    const route=viewRoute(fragment)
    assert(route,href)
    const q=new URLSearchParams(fragment.split('?')[1])
    if(q.has('env'))assert.equal(route.environment,q.get('env'),href)
    if(q.has('tank'))assert.equal(route.pose.tank,q.get('tank'),href)
    for(const action of ['open','shut'])if(q.has(action)){
      for(const gate of q.get(action).split(','))assert.equal(route.changes.get(gate),action==='open',href)
    }
    for(const bay of ['A','B','C'])if(q.has('bay'+bay))assert.equal(route.pose.packs[bay],q.get('bay'+bay),href)
    for(const key of ['bunks','bridgeSeats','shopSeats','doors','lift','cargo','ramp'])
      if(q.has(key))assert.equal(route.pose[key],q.get(key)==='1',href)
  }else if(path==='plans.html'){
    const [drawing,query]=fragment.split('?')
    assert(sheets.includes(drawing),href)
    if(query){
      const id=new URLSearchParams(query).get('tank')
      assert(drawing==='tankage'&&tankIds.has(id)&&query==='tank='+id,href)
    }
  }
  else if(path==='index.html'){
    if(/^(?:photo|plate)\/[a-z0-9-]+$/.test(fragment))assert($('[data-open="'+fragment+'"]'),href)
    else assert(entries.has(fragment),href)
  }
}
for(const node of all('[href],[src],[data-visit],[srcset],[poster],[data-medium]')){
  for(const name of ['href','src','data-visit','poster','data-medium'])if(node.hasAttribute(name))verify(node.getAttribute(name))
  if(node.srcset)for(const entry of node.srcset.split(','))verify(entry.trim().split(' ')[0])
}
for(const [,url] of text('flight.css').matchAll(/url\(([^)]+)\)/g))verify(url)
for(const item of all('[data-open]')){
  const source=$('.photo[data-open="'+item.dataset.open+'"],.plate[data-open="'+item.dataset.open+'"]')
  assert(source && item.href===source.href,item.dataset.open)
}
for(const {id} of environments)assert($('.photo[data-open="photo/world-orbit-'+id+'"]'),id)
for(const sheet of sheets){
  const svg=text('diagrams/'+sheet+'.svg')
  assert.match(svg,/<svg [^>]*role="img"><title>Intrepid · [^<]+<\/title><desc>[^<]+<\/desc>/)
  assert(!/<script|<foreignObject|data:image|javascript:|aria-pressed=|tabindex=|\bon\w+=|(?:href|src)="(?!#)/i.test(svg),sheet)
}
for(const path of ['viewer/index.html','plans.html']){
  const page=text(path)
  for(const [,url] of page.slice(0,page.indexOf('<script>')).matchAll(/(?:src|href)="([^"]+)"/g))
    if(path==='plans.html' && url.startsWith('data:text/csv;charset=utf-8;base64,')){
      assert.equal(Buffer.from(url.split(',')[1],'base64').toString().replaceAll('\r\n','\n'),register.csv)
    }else verify(url,base+path)
  assert(!/\.\.\/(?:films|renders)\/index\.html/.test(page))
}
const viewer=text('viewer/index.html')
for(const name of ['payload/Intrepid.glb','../plans.html','../#briefing','../#gallery','../#photo/world-orbit-','../films/','THREE','WebGL']){
  assert(viewer.includes(name),'Missing viewer destination '+name)
}
for(const p of presets)assert.equal(viewRoute('#'+p.id).preset,p)
const glb=readFileSync(local('viewer/payload/Intrepid.glb'))
assert(viewer.includes(fingerprint(glb).slice(0,16)), 'Viewer cache key must match the release')
assert.equal(glb.readUInt32LE(8),glb.length)
assert.equal(glb.toString('utf8',0,4),'glTF')
const model=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)))
assert(model.buffers.every(b=>!b.uri)&&model.images.every(i=>!i.uri))
checkExport(JSON.parse(readFileSync(new URL('./mesh.json', import.meta.url))), glb)
checkModel(model, require('../viewer/payload/manifest.json'))
for(const file of ['films/Intrepid-panorama-loop.mp4','films/Intrepid-horizon-loop.mp4','viewer/LICENSES.txt'])verify(file)
for(const href of ['refuel/','power/']){
  assert($('#briefing a[href="'+href+'"]'))
  assert($('#systems a[href="'+href+'"]'))
}
checkGuides({base,text,verify,settings,Window,register,ship:JSON.parse(readFileSync(resolve(root,'../ship.json'))),viewerUrl,planUrl})
const publicFiles=[]
const guide = 'Intrepid-refit.pdf'
const guideLink = $('#plans a.manual[download]')
assert.equal(guideLink.getAttribute('href'), guide+'?v='+version(guide))
assert(guideLink.textContent.includes('38 pages · PDF · '+(statSync(local(guide)).size/1e6).toFixed(1)+' MB'))
assert.equal(readFileSync(local(guide)).subarray(0,5).toString(), '%PDF-')
for (const route of Object.values(JSON.parse(readFileSync(new URL('./guide-views.json',import.meta.url))))) verify(viewerUrl+route)
const escortUrl='viewer/vigilant/?v='+version('viewer/vigilant/index.html')+'#'
assert.equal($('.hero h1').textContent.trim(),'Intrepid')
assert.equal($('.hero .button').getAttribute('href'),viewerUrl+'orbit')
assert.equal($('.mast #ship-picker summary').textContent.trim(),'Choose ship')
assert.deepEqual(all('#ship-picker a').map(a=>a.getAttribute('href')),[viewerUrl+'orbit',escortUrl+'orbit',escortUrl+'escort'])
assert.deepEqual(all('#ship-picker strong').map(a=>a.textContent),['Intrepid','Vigilant'])
for(const id of ['orbit','escort'])assert($('.hero a[href="'+escortUrl+id+'"]'),'Missing Vigilant link to '+id)
for(const path of ['viewer/index.html','viewer/vigilant/index.html']){
  for(const textToFind of ['fleet-choose','Choose a ship','Vigilant','Intrepid'])
    assert(text(path).includes(textToFind),'Missing ship picker in '+path)
}
const expectedExtra=new Set([...checkVigilant((url,from)=>verify(url,base+from)),'.nojekyll','cover.jpg','viewer/payload/Intrepid.glb'])
for(const name of readdirSync(root,{recursive:true})){
  const info=statSync(local(name))
  if(!info.isFile())continue
  if(name!=='.nojekyll')publicFiles.push(name)
  assert(info.size < 100*1024*1024,'Oversize file '+name)
  assert(links.has(name)||expectedExtra.has(name)||/^photos\/(?:orbit|deck|section|winghead|trailing|parked|world-orbit-rocky)-md\.webp$/.test(name),'Unused file '+name)
}
console.log('Resolved',links.size,'static files,',sheets.length,'vectors and',presets.length,'camera links.')

// Exercise the production script via DOM events, including a pasted link and history.
evaluate()
const click=s=>{const el=$(s);assert(el,'Missing '+s);el.click()}
const key=(name,shiftKey=false)=>$('#lightbox').dispatchEvent(new window.KeyboardEvent('keydown',{key:name,shiftKey,bubbles:true,cancelable:true}))
const picker=$('#ship-picker')
assert(!picker.open)
document.dispatchEvent(new window.KeyboardEvent('keydown',{code:'KeyV',key:'V',shiftKey:true,bubbles:true}))
assert(picker.open)
assert.equal(document.activeElement,$('#ship-picker a'))
document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}))
assert.equal(document.activeElement,all('#ship-picker a')[1])
document.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Escape',bubbles:true}))
assert(!picker.open)
assert.equal(document.activeElement,$('#ship-picker summary'))
picker.open=true
click('.hero h1')
assert(!picker.open)
const visible=()=>all('.photo:not([hidden])')
assert.equal(visible().length,12)
assert.equal(all('.station-tabs button').length,8)
assert.match($('.station-tabs [aria-pressed=true]').textContent,/Bridge/)
assert.match($('.instruments').textContent,/2 × 36 cells fitted · 8 independent covers/)
assert.match($('.instruments').textContent,/Bay B between magazines A and C · 1 m between packs/)
assert.match($('.instruments').textContent,/27,131 L · Six isolated tanks/)
assert.match($('.instruments').textContent,/569.223 t graphite · 546,901 L torch water/)
click('#more')
assert.equal(visible().length,24)
for(const btn of all('.filters button')){
  btn.click()
  const group=btn.dataset.filter
  assert(visible().length)
  if(group!=='All')assert(visible().every(el=>el.dataset.group===group))
  assert.equal(all('.filters [aria-pressed=true]').length,1)
}
for(const btn of all('.station-tabs button')){
  btn.click()
  assert.equal(all('.point[aria-pressed=true]').length,1)
  assert.equal(all('.station-info article:not([hidden])').length,1)
  assert.equal($('.station-info article:not([hidden])').id,btn.getAttribute('aria-controls'))
}
for(let i=0;i<4;i++){
  click('[data-portrait="1"]')
  verify($('#portrait').src)
  for(const entry of $('#portrait').srcset.split(','))verify(entry.trim().split(' ')[0])
  assert.equal($('#enlarge').getAttribute('href').split('/').pop().split('.')[0],$('#enlarge').dataset.open.split('/')[1])
}
click('[data-filter="Interior"]')
const first=visible()[0], second=visible()[1]
first.click()
assert($('#lightbox').open)
assert.equal(window.location.hash,'#'+first.dataset.open)
key('ArrowRight')
assert.equal($('#light-img').src,second.href)
key('Home')
assert.equal($('#light-img').src,first.href)
key('End')
assert.equal($('#light-img').src,all('.photo[data-group="Interior"]').at(-1).href)
key('ArrowRight')
assert.equal($('#light-img').src,first.href)
Object.defineProperties($('#viewport'),{clientWidth:{value:375},clientHeight:{value:375}})
key('+')
key('ArrowDown',true)
assert.equal($('#light-img').src,first.href)
assert.match($('#light-img').style.transform,/translate\(0px,\s*-75px\)/)
assert($('#viewport').classList.contains('zoomed'))
key('0')
assert(!$('#viewport').classList.contains('zoomed'))
key('Escape')
await new Promise(r=>setTimeout(r,20))
assert(!$('#lightbox').open)
assert.equal(document.activeElement,first)
click('.plate')
assert.equal($('#visit').href,base+planUrl+'main')
const slide=$('#viewport')
for(const [type,x] of [['pointerdown',210],['pointermove',102],['pointerup',60]])
  slide.dispatchEvent(new window.PointerEvent(type,{clientX:x,clientY:70,pointerId:4,pointerType:'touch',bubbles:true}))
assert.equal($('#visit').href,base+planUrl+'main-stowed')
click('#prev')
assert.equal($('#visit').href,base+planUrl+'main')
await window.happyDOM.close()
for(const [route,target] of [['#photo/world-orbit-rocky',viewerUrl+'orbit?env=rocky'],['#plate/bridge',planUrl+'bridge'],['#photo/absent',null]]){
  const f=fixture(route)
  f.evaluate()
  assert.equal(f.$('#lightbox').open,Boolean(target))
  if(target){
    assert.equal(f.$('#visit').href,base+target)
    f.$('#close').click()
    assert(!f.$('#lightbox').open)
    assert.equal(f.location.hash,route.startsWith('#plate')?'#plans':'#gallery')
  }
  await f.window.happyDOM.close()
}
for(const [photo,choices] of [
  ['cellcut',['cellclosed','cellcut']],
  ['intake-earth',['intake-earth','intake-jovian']],
  ['groundcrew',['suit','groundcrew']],
  ['crawlers',['fieldteam','crawlers','quadout']],
  ['overhaulopen',['overhaul','overhaulopen']],
  ['baydoors',['bays','baydoors','payload']],
  ['exhaust',['sideaft','exhaust','tailbelly']],
  ['rampfoot',['boarding','rampfoot','rampsill']],
  ['dorsal',['baya','dorsal','wingroot']],
  ['lash',['hold','lash','crossstairs']],
  ['command',['bridge','command','jumpopen']],
  ['plantfeed',['plantcross','plantfeed','jumpstatus']],
  ['overlook',['workbench','overlook']],
  ['refuelopen',['refuel','refuelmid','refuelopen']],
  ['strut-partial',['strut-main','strut-partial','strut-stow']],
  ['world-orbit-rocky',['world-orbit-rocky','world-command-rocky','world-lounge-rocky']]
]){
  const f=fixture('#photo/'+photo)
  f.evaluate()
  assert(!f.$('#angles').hidden)
  const buttons=f.all('#angles button:not([hidden])')
  assert.equal(buttons.length,choices.length)
  for(const [i,id] of choices.entries()){
    buttons[i].click()
    assert.equal(f.location.hash,'#photo/'+id)
    assert.equal(f.$('#light-img').src,base+'photos/'+id+'.webp?v='+version('photos/'+id+'.webp'))
    assert.equal(f.$('#angles [aria-pressed=true]'),buttons[i])
    assert.equal(f.$('#visit').href,base+f.$('.photo[data-open="photo/'+id+'"]').dataset.visit)
  }
  f.$('#close').click()
  assert.equal(f.location.hash,'#gallery')
  await f.window.happyDOM.close()
}
console.log('Passed filters, stations, portraits, lightbox, keyboard, swipe, history and deep links.')

// Read the same directory URLs and versioned GLB a visitor receives. Keep
// ordinary local checks offline and report every stale file in one pass.
if (process.argv.includes('--live')) {
  const origin = 'https://hmmmnmnmnm.github.io/intrepid/'
  // Also check bookmarks that go straight to the plan or the ship, and
  // the return trip from the viewer to the same plan.
  const requests = publicFiles.map(file => [file, versions.get(file)])
  requests.push(['viewer/index.html'], ['viewer/vigilant/index.html'], ['plans.html'], ['plans.html', version('viewer/index.html')])
  const pending = requests.values()
  const failures = []
  async function verifyPublishedFiles() {
    for (const [file,revision] of pending) {
      const hash = fingerprint(readFileSync(local(file)))
      const url = new URL(file.replace(/(^|\/)index\.html$/, '$1'), origin)
      if (file === 'viewer/payload/Intrepid.glb') url.searchParams.set('v', hash.slice(0,16))
      else if (revision) url.searchParams.set('v', revision)
      try {
        const response = await fetch(url, {signal: AbortSignal.timeout(90_000)})
        if (!response.ok) throw Error('HTTP '+response.status)
        const state = createHash('sha256')
        for await (const block of response.body) state.update(block)
        const actual = state.digest('hex')
        if (actual !== hash) throw Error('received '+actual.slice(0,16)+', expected '+hash.slice(0,16))
      } catch (error) {
        failures.push(url.href+' — '+error.message)
      }
    }
  }
  await Promise.all(Array.from({length:4}, verifyPublishedFiles))
  assert(!failures.length, failures.sort().join('\n'))
  console.log('Matched all', publicFiles.length, 'published files at', origin)
}
