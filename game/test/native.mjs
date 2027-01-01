// Exercise the integrated game and both live feeds on an offscreen WebGL 2
// context. No network, browser or desktop. Run from game with npm run check.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {Window} from 'happy-dom'
import {createCanvas,GlobalFonts} from '@napi-rs/canvas'
import jpeg from 'jpeg-js'
import {PNG} from 'pngjs'
import * as THREE from 'three'
import {PerspectiveCamera,Group} from 'three'
import {initializeGates,advanceGates,refreshGates,isolate} from '../../viewer/control/gates.js'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
import {playSurvey} from './play-survey.mjs'
import {start} from '../runtime.mjs'
import {loadStage} from '../graphics.mjs'
import {saveGame,loadGame,step} from '../core.mjs'
import {newBasin,basinSave} from '../tern.mjs'

const W=Number(process.env.WIDTH||1280),H=Number(process.env.HEIGHT||Math.round(W*9/16))
const ratio=1
const dir='../renders/work/game'
mkdirSync(dir,{recursive:true})
const window=new Window({url:'https://flight.invalid/intrepid/game/',width:W,height:H})
const doc=window.document
doc.body.innerHTML=readFileSync('page.html','utf8').split('<body>')[1].split('<script>')[0]
const canvas=doc.getElementById('scene')
const hud=createCanvas(W,H)
GlobalFonts.registerFromPath('../model/assets/barlow-Barlow-Bold.ttf','Flight')
GlobalFonts.registerFromPath('../model/assets/barlowcondensed-BarlowCondensed-SemiBold.ttf','Deck')
doc.getElementById('instruments').getContext=()=>hud.getContext('2d')
const planes=new WeakMap()
window.HTMLCanvasElement.prototype.getContext=function(kind){
  if(kind!=='2d')return null
  if(!planes.has(this))planes.set(this,createCanvas(this.width||300,this.height||150))
  return planes.get(this).getContext('2d')
}
Object.assign(globalThis,{window,self:globalThis,document:doc,history:window.history,location:window.location,
  innerWidth:W,innerHeight:H,requestAnimationFrame:fn=>setImmediate(()=>fn(performance.now())),cancelAnimationFrame:clearImmediate,
  createImageBitmap:async b=>{
    const bytes=Buffer.from(await b.arrayBuffer())
    const {width,height,data}=bytes[0]===255?jpeg.decode(bytes,{useTArray:true}):PNG.sync.read(bytes)
    return {width,height,data:new Uint8Array(data),close(){}}
  }})
const controlsOnly=!!process.env.CONTROLS_ONLY
async function testRig(canvas,{builders}){
  const v={pose:{},load:'apc',landed:true}
  initializeGates(v)
  return {
    camera:new PerspectiveCamera(),viewerState:v,
    landscape:{camera:new PerspectiveCamera(),load(s){
      const factory=s.voyage.wreck?builders.mailroom:s.voyage.docked?builders.concourse:s.place==='moon'?builders.outpost:s.place==='atmosphere'?builders.estuary:builders.fieldsite
      const layout=factory(THREE,new Group(),s.place,s.seed)
      const {sites,colliders}=layout
      layout.dispose()
      return {sites:[...sites,{id:'lift',p:[0,1,-44],range:5}],colliders}
    }},
    reset(){},resize(){},dispose(){},project:()=>[],event(){},add(){},
    openDoors:secure=>isolate(v,secure),
    render(s,dt){v.landed=s.landed;advanceGates(v,dt);refreshGates(v)}
  }
}
function makeDriver(){
const {createWebGLRenderingContext}=createRequire(process.cwd()+'/build.mjs')('node-gles-webgl2')
const attrs={width:Math.ceil(W*ratio),height:Math.ceil(H*ratio),majorVersion:3,minorVersion:0,alpha:false,antialias:true,preserveDrawingBuffer:true}
const gl=createWebGLRenderingContext(attrs)
console.log('GPU',gl.getParameter(gl.RENDERER))
gl.canvas=canvas
// Native EGL can recycle numeric object names after a framebuffer resize.
// Three's binding cache needs distinct WebGL handles even if GL reuses an
// integer when switching quality or reallocating the weather textures.
function wrapHandles(kind,calls) {
 const name='create'+kind
 const alloc=gl[name].bind(gl)
 Object.defineProperty(gl,name,{value:()=>({handle:alloc()})})
 for(const [fn,i] of Object.entries(calls)) {
  if(!gl[fn])continue
  const call=gl[fn].bind(gl)
  Object.defineProperty(gl,fn,{value:(...params)=>{params[i]=params[i]?.handle??params[i];return call(...params)}})
 }
}
wrapHandles('Framebuffer',{bindFramebuffer:1,deleteFramebuffer:0,isFramebuffer:0})
wrapHandles('Texture',{bindTexture:1,deleteTexture:0,isTexture:0,framebufferTexture2D:3,framebufferTextureLayer:2})
// This adapter accepts decoded image planes as WebGL DOM image sources.
for(const fn of ['texImage2D','texSubImage2D']){
 const orig=gl[fn].bind(gl)
 Object.defineProperty(gl,fn,{value:function(...a) {
  let p=a.at(-1)
  if(planes.has(p)){
    const {width,height}=p
    const bytes=planes.get(p).getContext('2d').getImageData(0,0,width,height).data
    p={width,height,data:new Uint8Array(bytes.buffer,bytes.byteOffset,bytes.byteLength)}
  }
  if(p && p.data instanceof Uint8Array){
   if(fn==='texImage2D'&&a.length===6)return orig(...a.slice(0,3),p.width,p.height,0,...a.slice(3,5),p.data)
   if(fn==='texSubImage2D'&&a.length===7)return orig(...a.slice(0,4),p.width,p.height,...a.slice(4,6),p.data)
   a[a.length-1]=p.data
  }
  return orig(...a)
 }})
}
return gl
}
const gl=controlsOnly?null:makeDriver()
Object.assign(canvas,{width:W,height:H,getContext:()=>gl})
Object.defineProperties(canvas,{clientWidth:{get:()=>W},clientHeight:{get:()=>H}})
canvas.getBoundingClientRect=()=>({left:0,top:0,width:W,height:H})
const errors=[]
const fail=console.error
console.error=(...a)=>{errors.push(a.join(' '));fail(...a)}
const requested=process.argv.slice(2)
const shouldCapture=name=>!requested.length||requested.includes(name)
const prefix=process.env.PREFIX||''
const readBinary=async()=>{
  const b=readFileSync(process.env.GAME_MODEL)
  return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)
}
async function loadTestStage(canvas,options){
  const graphics=await loadStage(canvas,options)
  trackRadiance(graphics.stage.renderer)
  return graphics
}
// Pick a fresh field dispatch with an exceptional landing. The crew,
// route, award and use of the recording all go through the visible orders.
if(process.env.BASIN)window.localStorage.setItem('intrepid.2149.order41.v1',basinSave(newBasin(7)))
const app=start(doc,{animate:false,readBinary,load:controlsOnly?testRig:loadTestStage})
const get=()=>app.read().s
const dispatch=(type,args={})=>app.dispatch({type,...args})
const frame=(dt=.1)=>app.frame(dt)
function key(code,type='keydown'){
  canvas.dispatchEvent(new window.KeyboardEvent(type,{code,key:code,bubbles:true,cancelable:true}))
}
const tap=code=>{key(code);key(code,'keyup')}
function action(type,args={}){
  dispatch(type,args)
  frame()
}
// Optional offscreen profiling. Resolve each call to its stable GLTF group
// without editing the viewer model or timing shader compilation.
function sample(id,graphics){
  if(!(process.env.PROFILE||'').split(' ').includes(id))return
  const r=graphics.stage.renderer
  const g=app.read().s
  const source=r.renderBufferDirect
  const groups=new Map()
  function draw(){graphics.render(g,1/60,{title:id==='title'});gl.finish()}
  draw();draw()
  const start=performance.now()
  for(let i=0;i<4;i++)draw()
  const ms=(performance.now()-start)/4
  r.renderBufferDirect=function(...args){
    const [,scene,geo,mat,o]=args
    let node=o
    while(node.parent&&node.parent!==graphics.ship&&!node.parent.isScene)node=node.parent
    const name=(mat.isMeshDepthMaterial?'shadow ':'')+(node.name||node.type)
    const entry=groups.get(name)||{name,count:0,tri:0}
    entry.count++
    entry.tri+=Math.round((geo.index?.count||geo.attributes.position?.count||0)*(o.isInstancedMesh?o.count:1)/3)
    groups.set(name,entry)
    return source.apply(r,args)
  }
  draw()
  r.renderBufferDirect=source
  const {triangles,calls}=r.info.render
  const items=[...groups.values()].sort((a,b)=>b.tri-a.tri)
  console.log('Timing',id,ms.toFixed(2),triangles,calls)
  writeFileSync(dir+'/'+prefix+id+'-draws.json',JSON.stringify({ms,triangles,calls,items}))
}
function compass(id,graphics,s){
  // Human-height views in every direction, independent of the HUD.
  // The suit camera owns the viewpoint outside. The main lens copies
  // from it every draw, so turning only that lens repeats the same view.
  const camera=s.voyage.outside?graphics.landscape.camera:graphics.camera
  const at=camera.position.clone(),q=camera.quaternion.clone()
  const file=dir+'/'+prefix+id+'-directions.json'
  const hashes=[]
  const px=new Uint8Array(W*H*4)
  try{
    const locations=id==='interior-lab'?[[at.x,at.y,at.z],[0,1.54,6.4],[-1.65,1.54,8],[0,1.54,13],[2.4,1.54,14],[0,1.54,17],[-2.23,1.54,17.6]]:[[at.x,at.y,at.z]]
    for(const [x,y,z] of locations){
      camera.position.set(x,y,z)
      for(let j=0;j<6;j++){
        camera.quaternion.copy(q)
        if(j<4)camera.rotateY(Math.PI*.5*j)
        else camera.rotateX(j===4?1.3:-1.3)
        camera.updateMatrixWorld()
        graphics.render(s,0)
        graphics.render(s,0)
        gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,px)
        hashes.push(createHash('sha256').update(px).digest('hex'))
      }
    }
    writeFileSync(file,JSON.stringify(hashes))
    console.log('Compass',id,hashes.length)
  }finally{
    camera.position.copy(at)
    camera.quaternion.copy(q)
    camera.updateMatrixWorld()
    graphics.render(s,0)
  }
}
// Deliberate portrait distances around the port counter. Leave the
// pilot's route, live camera and serialized position intact.
function quayViews(graphics,s){
  const camera=graphics.landscape.camera
  const original=camera.clone()
  try{
    for(const [id,x,z,tx,ty,tz] of [
      ['clerk',4,-58.95,4.43,1.53,-61.47],
      ['inspector',6.64,-60.39,7.56,1.38,-58.83],
      ['porter',10.39,-71.66,11.98,1.48,-72.07],
      ['planter',-2.9,-52.94,-4.11,1.02,-54.62]
    ]){
      if(!requested.includes(id))continue
      camera.position.set(x,1.68,z)
      camera.lookAt(tx,ty,tz)
      camera.updateMatrixWorld()
      graphics.render({...s,shore:{...s.shore,p:[x,1.68,z]}},0)
      checkFrame(id)
    }
  }finally{
    camera.copy(original)
    graphics.render(s,0)
  }
}

// Inspect the resolved half-float image, before glow spreads a bad sample
// through the lower-resolution levels. The 8-bit screenshot hides NaNs.
let radiance,readback
function trackRadiance(renderer){
  const hdr=renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float')
  if(!hdr)return
  const set=renderer.setRenderTarget
  renderer.setRenderTarget=function(target,...args){
    if(target?.texture.name==='Intrepid / radiance')radiance=target
    return set.call(this,target,...args)
  }
}
function verifyRadiance(id,renderer){
  assert.ok(radiance,'Missing HDR target for '+id)
  const {width,height}=radiance
  assert.equal(radiance.texture.type,THREE.HalfFloatType)
  const count=width*height*4
  if(!readback||readback.length!==count)readback=new Uint16Array(count)
  readback[0]=0x7e00 // fail if the driver skips the read
  renderer.readRenderTargetPixels(radiance,0,0,width,height,readback)
  for(let i=0;i<count;i++){
    // A half with all five exponent bits set is infinity or NaN.
    if((readback[i]&0x7c00)===0x7c00)
      assert.fail(id+' non-finite radiance at '+((i>>2)%width)+','+(height-1-Math.floor(i/4/width))+' channel '+(i%4))
  }
}

function checkFrame(id) {
  const {s,page,markers,graphics}=app.read()
  assert.notEqual(page,'fault')
  assert(!errors.length,errors[0])
  assert.ok(markers.every(m=>[m.x,m.y,m.angle,m.range].every(Number.isFinite)))
  assert.equal(loadGame(saveGame(s)).place,s.place)
  if(gl&&id==='orbit-eva'&&requested.some(k=>['clerk','inspector','porter','planter'].includes(k)))quayViews(graphics,s)
  if(!shouldCapture(id)||!gl)return
  if(process.env.COMPASS){
    // Let the lift finish its move before comparing shadow refreshes.
    if(s.voyage.outside)for(let j=0;j<24;j++)graphics.render(s,.1)
    compass(id,graphics,s)
  }
  sample(id,graphics)
  if(process.env.CHECK_FINITE||(radiance&&id==='skim'))verifyRadiance(id,graphics.stage.renderer)
  const data=new Uint8Array(W*H*4)
  gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,data)
  const pic=new PNG({width:W,height:H})
  let mean=0
  for(let y=0;y<H;y++)pic.data.set(data.subarray(y*W*4,(y+1)*W*4),(H-1-y)*W*4)
  for(let i=0;i<data.length;i+=4)mean+=data[i+1]
  const tone=mean/W/H
  const status=gl.getError()
  const meter=graphics.stage.renderer.info.render
  console.log(id,page||s.view,s.place,s.target,Math.round(10*tone)/10,'mean green',meter.triangles,'triangles',meter.calls,'calls',status)
  assert.equal(status,gl.NO_ERROR)
  assert.ok(tone>.6&&tone<245,id+' blank')
  // A missing albedo input can leave the marsh black while the clouds,
  // puddles and structures still give a perfectly good whole-frame mean.
  if(id==='atmosphere-eva'&&Math.abs(W/H-16/9)<.02){
    let samples=0,exposed=0
    for(let y=Math.floor(.76*H);y<.94*H;y+=4)for(let x=Math.floor(.04*W);x<.31*W;x+=4){
      samples++
      if(pic.data[4*(y*W+x)+1]>14)exposed++
    }
    assert.ok(exposed>samples/2,'The marsh below the lift is underexposed')
  }
  const path=dir+'/'+prefix+id
  writeFileSync(path+'.png',PNG.sync.write(pic,{deflateLevel:3}))
  writeFileSync(path+'-hud.png',hud.toBuffer('image/png'))
  const copy=doc.body.cloneNode(true)
  // The live value of a select is not in the HTML fragment by default.
  const selects=doc.querySelectorAll('select')
  copy.querySelectorAll('select').forEach((select,i)=>{
    for(const option of select.options)option.toggleAttribute('selected',option.value===selects[i].value)
  })
  for(const el of copy.querySelectorAll('canvas')){
    const img=doc.createElement('img')
    img.id=el.id
    img.src=prefix+id+(el.id==='scene'?'':'-hud')+'.png'
    if(planes.has(doc.getElementById(el.id)))continue
    el.replaceWith(img)
  }
  copy.querySelector('#curtain').classList.remove('blackout')
  writeFileSync(path+'.html',doc.head.innerHTML+copy.innerHTML)
}
function flyFor(seconds){
  for(let i=0;i<seconds*60;i++)step(get(),1/60,{})
  frame()
}

function plate(id) {
  const {s,graphics}=app.read()
  const time=s.time, view=s.view
  tap('F2')
  frame()
  assert.equal(app.read().page,'photo')
  assert.ok(doc.getElementById('chrome').hidden)
  const eye=graphics.camera.quaternion.clone()
  const gameZoom=graphics.camera.zoom
  const press=code=>{tap(code);frame()}
  press('KeyV')
  press('KeyR')
  assert.equal(doc.querySelector('[data-lens=grid]').getAttribute('aria-pressed'),'true')
  tap('Equal')
  tap('ArrowUp')
  for(let k=0;k<8;k++)tap('ArrowRight')
  frame()
  checkFrame(id)
  press('KeyH')
  assert.ok(doc.getElementById('photo').classList.contains('clean'))
  assert.equal(s.time,time)
  assert.equal(s.view,view)
  assert.equal(graphics.camera.zoom,gameZoom)
  if(view==='walk')assert.ok(eye.equals(graphics.camera.quaternion))
  tap('Escape')
  assert.equal(app.read().page,'')
  frame()
  assert.equal(s.view,view)
}

async function test(){
  assert.ok(await app.ready,errors[0])
  assert.equal(app.read().page,'title')
  checkFrame('title')
  if(process.env.CHECK_QUALITY){
    for(const value of ['high','fast','balanced']){
      doc.querySelector('#menus [data-action="quality"]').click()
      frame()
      const g=app.read().graphics
      assert.equal(g.viewerState.quality,value)
      assert.equal(doc.querySelector('#menus [data-action="quality"]').dataset.quality,value)
      if(gl){
        const size=g.stage.renderer.getDrawingBufferSize(new THREE.Vector2())
        console.log('Flight camera',value,size.x,size.y)
        if(value==='fast')assert.ok(size.x*size.y <= 1280*720)
        else if(W*H<=2500000)assert.deepEqual(size.toArray(),[W,H])
        assert.equal(gl.getError(),gl.NO_ERROR)
      }
    }
  }
  if(process.env.BASIN){
    doc.querySelector('#menus [data-action="basin"]').click()
    const take=id=>{
      const button=doc.querySelector('#basin [data-tern="'+id+'"]')
      assert.ok(button&&!button.disabled,'Order 41 · '+id)
      button.click()
    }
    // A lawful stand-down and a filed report complement the browser's
    // contested recovery and private trace.
    for(const id of 'lin tomas launch continue silt'.split(' '))take(id)
    assert.equal(doc.querySelectorAll('#basin .tb-orders button').length,3)
    take('recordLead')
    assert.match(doc.querySelector('#basin .tb-main').textContent,/empty channel/i)
    for(const id of 'continue camp writ continue fan writLaw continue splint continue return continue file bridge'.split(' '))take(id)
    const r=get().voyage.records
    assert.ok(r.ternWrit&&r.directive14&&r.ternLead&&r.ternVoice)
  }else doc.querySelector('#menus [data-action="start"]').click()
  frame()
  assert.equal(app.read().page,'')
  assert.equal(get().place,'berth')
  checkFrame('bridge')
  if(gl&&shouldCapture('bridge')&&Math.abs(W/H-16/9)<.01){
    const {deck,camera}=app.read().graphics
    assert.equal(deck.pick(camera,-.44,-.52),'nav')
    assert.equal(deck.pick(camera,.17,-.69),'nav','captain’s hand chart')
    assert.equal(deck.pick(camera,-.17,-.69),undefined,'keyboard beside the hand chart')
    assert.equal(deck.pick(camera,.44,-.52),'engineering')
    assert.equal(deck.pick(camera,0,-.38),undefined)
    assert.equal(deck.pick(camera,0,.62),undefined)
  }
  if(gl&&shouldCapture('caldera')){
    tap('KeyV')
    frame()
    assert.equal(get().view,'chase')
    checkFrame('caldera')
    tap('KeyV')
    frame()
    assert.equal(get().view,'cockpit')
  }
  tap('Enter')
  frame()
  assert.equal(get().place,'orbit')
  checkFrame('depart')
  tap('KeyG')
  frame()
  assert.ok(get().flight.assist)
  checkFrame('burn')
  flyFor(1.75)
  checkFrame('torch')
  flyFor(33.25)
  assert.ok(get().flight.speed<2)
  checkFrame('arrive')
  tap('KeyV')
  frame()
  assert.equal(get().view,'cockpit')
  checkFrame('station-bridge')
  plate('plate-exterior')
  tap('KeyN')
  frame()
  assert.equal(app.read().page,'nav')
  checkFrame('chart')
  tap('Escape')
  frame()
  assert.equal(app.read().page,'')
  tap('KeyP')
  frame()
  assert.equal(app.read().page,'engineering')
  checkFrame('power')
  tap('Escape')
  frame()
  tap('KeyL')
  frame()
  assert.equal(app.read().page,'logbook')
  checkFrame('logbook')
  const wire=doc.querySelector('#logbook [data-file="3"]')
  wire.click()
  const market=doc.querySelector('#logbook .trade-board')
  const from=market.querySelector('[data-port="from"]'),to=market.querySelector('[data-port="to"]')
  assert.equal(from.value,'orbit')
  assert.equal(to.value,'jovian')
  assert.ok(market.textContent.includes('Torch fuel'))
  checkFrame('route-plan')
  market.querySelector('button').click()
  assert.equal(to.value,'orbit')
  from.value='orbit'
  from.dispatchEvent(new doc.defaultView.Event('change'))
  assert.equal(to.value,'jovian')
  doc.querySelector('[data-do="station-lounge"]').click()
  frame()
  assert.equal(get().view,'walk')
  checkFrame('mess')
  plate('plate-cabin')
  action('station-bay')
  checkFrame('hold')
  action('station-engineering')
  checkFrame('workshop')
  tap('KeyC')
  frame()
  assert.equal(get().view,'cockpit')
  tap('Escape')
  frame()
  assert.equal(app.read().page,'pause')
  checkFrame('pause')
  const flightTime=get().time
  frame()
  assert.equal(flightTime,get().time)
  doc.querySelector('#menus [data-action="photo"]').click()
  frame()
  assert.equal(app.read().page,'photo')
  assert.equal(flightTime,get().time)
  tap('F2')
  assert.equal(app.read().page,'')
  action('pause')
  action('title')
  assert.ok(doc.querySelector('#menus [data-action="continue"]'))
  action('continue')
  assert.equal(get().place,'orbit')
  assert.ok(get().time>=flightTime)
  action('title')
  action('sandbox')
  assert.equal(get().place,'rings')
  checkFrame('rings')
  action('skirmish')
  assert.ok(get().entities.some(t=>t.hostile))
  checkFrame('contacts')
  for(const place of ['deep','rocky','moon','jovian','atmosphere','belt','earth']){
    if(!shouldCapture(place))continue
    action('travel',{place})
    assert.equal(get().place,place)
    checkFrame(place)
  }
  action('title')
  action('continue')
  assert.equal(get().place,'orbit')
  assert.equal(get().mode,'campaign')
  if(controlsOnly||process.env.SURVEY_RUN)playSurvey({app,doc,key,tap,checkFrame,shouldCapture,gl})
  assert.equal(errors.length,0,errors.join(' / '))
  app.dispose()
  await window.happyDOM.close()
}
test().then(()=>{console.log('Flight and control checks passed');process.exit(0)}).catch(e=>{fail(e);process.exit(1)})
