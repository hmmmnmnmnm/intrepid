// Offline integration test, using an offscreen WebGL 2 context. No desktop or server.
import {createRequire} from 'node:module'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {Window} from 'happy-dom'
import jpeg from 'jpeg-js'
import {PNG} from 'pngjs'
import {createWebGLRenderingContext} from 'node-gles-webgl2'
import {validateBytes} from 'gltf-validator'
import {Box3, Matrix4, Raycaster, Vector3} from 'three'
import {presets,byId} from './presets.js'
import {vessels,vesselAt} from './tanks.js'
import {environments} from './environments.js'
import {viewHash,viewRoute} from './routes.js'
import {viewer} from './app.js'
import {inside} from './control/deck.js'
import {tubeContains, shafts} from './control/tubes.js'
import {refreshGates} from './control/gates.js'
import {meta} from './model.js'
import design from '../ship.json' with {type:'json'}
import {survey} from './survey.mjs'
import {pilotTest} from './pilot.test.js'
import {bayBenchmark} from './bay.test.mjs'
import {sightCheck} from './sight.test.mjs'
const dir='../renders/realtime'
mkdirSync(dir,{recursive:true})
const W=Number(process.env.WIDTH||1040),H=Number(process.env.HEIGHT||Math.round(W*9/16))
const frames=process.argv.slice(2)
const samples=frames.length?frames:['orbit','stern','registry','wing','magazine','lounge','mess','bridge','section','hold']
const window=new Window({url:'https://example.invalid/intrepid/viewer/index.html'+(process.env.WALKTHROUGH?'#quarters?bunks=1':'')})
const doc=window.document
doc.body.innerHTML='<canvas id="scene" tabindex="0"></canvas><div id="ui"></div>'
const canvas=doc.getElementById('scene')
// Use the game's existing native Canvas2D test driver for the live tour.
// Other runs exercise the GLB fallbacks with no optional dependencies.
const planes=new WeakMap()
if(process.env.BRIDGE){
 const {createCanvas,GlobalFonts}=createRequire(process.cwd()+'/../game/package.json')('@napi-rs/canvas')
 GlobalFonts.registerFromPath('../model/assets/barlow-Barlow-Bold.ttf','Flight')
 GlobalFonts.registerFromPath('../model/assets/barlowcondensed-BarlowCondensed-SemiBold.ttf','Deck')
 window.HTMLCanvasElement.prototype.getContext=function(kind){
   if(kind!=='2d')return null
   if(!planes.has(this))planes.set(this,createCanvas(this.width,this.height))
   return planes.get(this).getContext('2d')
 }
}
let active=false,queued
const raf=fn=>{
 if(active){queued=fn;return 1}
 return setImmediate(()=>fn(performance.now()))
}
Object.assign(globalThis,{window,self:globalThis,document:doc,history:window.history,location:window.location,
  innerWidth:W,innerHeight:H,requestAnimationFrame:raf,cancelAnimationFrame:()=>{},
  createImageBitmap:async b=>{
    const bytes=Buffer.from(await b.arrayBuffer())
    const {width,height,data}=bytes[0]===255?jpeg.decode(bytes,{useTArray:true}):PNG.sync.read(bytes)
    return {width,height,data:new Uint8Array(data),close(){}}
  }})
const ratio=Number(process.env.BAY_DPR||1)
if(process.env.BAY_BENCH||process.env.BAY_DPR)Object.defineProperty(window,'devicePixelRatio',{value:ratio})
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
   const d=planes.get(p).getContext('2d').getImageData(0,0,width,height).data
   p={width,height,data:new Uint8Array(d.buffer,d.byteOffset,d.byteLength)}
  }
  if(p && p.data instanceof Uint8Array){
   if(fn==='texImage2D'&&a.length===6)return orig(...a.slice(0,3),p.width,p.height,0,...a.slice(3,5),p.data)
   if(fn==='texSubImage2D'&&a.length===7)return orig(...a.slice(0,4),p.width,p.height,...a.slice(4,6),p.data)
   a[a.length-1]=p.data
  }
  return orig(...a)
 }})
}
Object.assign(canvas,{width:W,height:H,getContext:()=>gl})
Object.defineProperties(canvas,{clientWidth:{get:()=>W},clientHeight:{get:()=>H}})
canvas.getBoundingClientRect=()=>({left:0,top:0,width:W,height:H})
globalThis.SC07_DATA=readFileSync('payload/scout.js','utf8').split('"')[1]
const errors=[]
const fail=console.error
console.error=(...a)=>{ errors.push(a.join(' '));fail(...a) }
// Box3.setFromObject only bounds the box of an instanced mesh. Visit each placed vertex.
function extent(root) {
 const box=new Box3(),v=new Vector3(),m=new Matrix4()
 root.traverse(mesh=>{
  if(!mesh.isMesh)return
  const p=mesh.geometry.attributes.position
  for(let k=0;k<(mesh.isInstancedMesh?mesh.count:1);k++){
   m.copy(mesh.matrixWorld)
   if(mesh.isInstancedMesh){mesh.getMatrixAt(k,m);m.premultiply(mesh.matrixWorld)}
   for(let i=0;i<p.count;i++)box.expandByPoint(v.fromBufferAttribute(p,i).applyMatrix4(m))
  }
 })
 return box
}
// Check the packed, simplified geometry, where a full-width slab beneath a
// thin decorative surface can quantize onto the same depth sample in motion.
function verifyTables(lounge) {
 const down=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.019)
 let samples=0
 for(const [name,x,z,h,xs,zs] of [
  ['Mess',-2.404,12.942,.789,[-.313,-.17,-.043,.064,.231,.316],[-1.216,-1.114,1.114,1.216]],
  ['Lounge',2.777,13.897,.3985,[-.343,-.18,.08,.19],[.124,.185]]
 ]){
  for(const u of xs)for(const v of zs){
   down.ray.origin.set(x+u,h+.006,z+v)
   const hits=down.intersectObject(lounge,true)
   const label=name+' table '+[u,v]+': '+hits.map(hit=>hit.object.material.name+' '+hit.point.y.toFixed(5)).join(', ')
   assert.ok(hits.length && Math.abs(hits[0].point.y-h)<.0016,label)
   assert.equal(hits.length,1,label)
   samples++
  }
 }
 console.log('Verified',samples,'exposed points across the two recessed tabletops in the packed ship.')
}

async function test(){
 assert.equal(meta.doors.length,design.missionBays.length*design.magazine.doors)
 assert.equal(meta.doors.filter(d=>design.missionBays.some(b=>b.default==='missiles'&&b.id===meta.modules[d.name].bay)).length,8)
 assert.equal(presets.length,byId.size)
 assert.deepEqual(presets.filter(p=>p.mode==='walk'&&!p.pod&&!(p.tube?tubeContains:inside)(p.eye[0],p.eye[2])).map(p=>p.id),[])
 console.log('Preset starts',presets.length,'clear')
 if(process.env.VALIDATE) {
  const fn=process.env.VALIDATE==='raw'?'../renders/work/Intrepid-ao.glb':'payload/Intrepid.glb'
  const report=await validateBytes(new Uint8Array(readFileSync(fn)),{maxIssues:200,uri:fn})
  console.log('GLB',report.issues.numErrors,'errors',report.issues.numWarnings,'warnings',report.issues.messages.slice(0,4))
  writeFileSync('../renders/work/validator-'+process.env.VALIDATE+'.json',JSON.stringify(report,null,2))
 }
 const t=performance.now()
 const app=viewer({canvas,root:doc.getElementById('ui')})
 const result=await app.ready
 active=true
 // Allow the first animation frame to register the next frame callback.
 await new Promise(resolve=>setImmediate(resolve))
 if(!result)throw Error(doc.body.textContent.slice(-450))
 const {ship,state,stage,controls,camera,model,action}=result
 if(process.env.BAY_BENCH||process.env.SIGHT){
   if(process.env.SIGHT)sightCheck(result,gl,canvas)
   else bayBenchmark(result,gl,canvas)
   assert.equal(errors.length,0)
   app.dispose()
   window.close()
   return
 }
 const total=Object.values(meta.meshStats).reduce((n,m)=>n+m.triangles,0)
 // The stage adds batches for moving fittings. Their original GLB nodes
 // remain in the ship for picking and already count towards the manifest.
 let tri=0,primitive=0,screen=0,batchTriangles=0
 ship.traverse(m=>{if(m.isMesh){
  const {position,partOrigin,partTurn}=m.geometry.attributes
  if(partOrigin||partTurn){
   assert.equal(partOrigin?.count,position.count)
   assert.equal(partTurn?.count,position.count)
   assert.equal(m.parent,ship)
   batchTriangles+=m.geometry.index.count/3
   return
  }
  primitive++
  tri+=m.geometry.index.count/3*(m.isInstancedMesh?m.count:1)
  if(m.material.name.startsWith('lcd.')) {
   assert.ok(m.material.map?.image?.width, m.material.name)
   screen++
  }
 }})
 // The two self-contained files must share one set of decoded maps.
 const suits=[]
 stage.scene.traverse(o=>{if(o.isMesh&&o.material.name==='surfaceSuit')suits.push(o)})
 assert.equal(suits.filter(o=>o.isInstancedMesh).reduce((n,o)=>n+o.count,0),8)
 assert.ok(suits.some(o=>!o.isInstancedMesh),'apron duty')
 for(const key of ['map','metalnessMap','roughnessMap','normalMap']) {
   // KHR_texture_transform clones the wrapper for each set of UVs.
   // Three keys its WebGL texture cache on the underlying Source and sampler.
   const first=suits[0].material[key]
   assert.equal(first?.image?.width,2048,key)
   assert.equal(first.image.height,2048,key)
   for(const suit of suits) {
     const texture=suit.material[key]
     assert.equal(texture.source,first.source,key)
     for(const field of ['magFilter','minFilter','wrapS','wrapT','flipY','colorSpace'])
       assert.equal(texture[field],first[field],key+' '+field)
   }
 }
 for(const {material} of suits)
   assert.equal(material.roughnessMap.source,material.metalnessMap.source)
 assert.ok(screen>=14)
 console.log('Loaded in',Math.round(performance.now()-t),'ms',tri,'source triangles',primitive,'meshes',screen,'mapped displays',batchTriangles,'triangles in draw batches')
 assert.equal(tri,total)
 // The manifest describes the stowed ship. Check the initial link against
 // the actual hinges before measuring that neutral geometry.
 if(process.env.WALKTHROUGH) {
   assert.equal(state.id,'quarters')
   assert.equal(state.pose.bunks,1)
   for(const e of model.cabin.filter(d=>d.kind==='bunks'))
     assert.ok(Math.abs(e.node.rotation[e.axis]-e.angle)<1e-6)
   action('bunks',false)
   model.update(3,state)
   ship.updateMatrixWorld(true)
   assert.equal(state.pose.bunks,0)
 }
 for(const a of model.areas){
  const bounds=extent(a.node)
  if(a.group.includes(' / Doors / '))bounds.translate(a.node.position.clone().negate())
  const [lo,hi]=meta.bounds[a.node.name]
  assert.ok(new Vector3(...lo).distanceTo(bounds.min)<.01&&new Vector3(...hi).distanceTo(bounds.max)<.01,a.group+' has incorrect bounds')
 }
 verifyTables(model.areas.find(a=>a.group==='Crew deck / Accommodation / Lounge').node)
 const snap=id=>{
  const data=new Uint8Array(W*H*4)
  gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,data)
  const pic=new PNG({width:W,height:H})
  for(let y=0;y<H;y++)pic.data.set(data.subarray(y*W*4,(y+1)*W*4),(H-1-y)*W*4)
  writeFileSync(dir+'/'+(process.env.PREFIX||'')+id+'.png',PNG.sync.write(pic))
  let mean=0
  for(let i=0;i<data.length;i+=4)mean+=data[i+1]
  const status=gl.getError()
  console.log(id,Math.round(mean/W/H),'mean green',stage.renderer.info.render.triangles,'triangles',stage.renderer.info.render.calls,'draws','GL status',status)
  assert.equal(status,gl.NO_ERROR)
  assert.ok(mean/W/H>1 && mean/W/H<230,id+' has a blank frame')
 }
 function verifyVisibility(id) {
  const views=Number(process.env.VIEWCHECK)
  const initial=camera.quaternion.clone()
  const frame=()=>{
   stage.render(0,state)
   const rgba=new Uint8Array(W*H*4)
   gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,rgba)
   return rgba
  }
  let worst=0, total=0
  const vertical=new Vector3(0,1,0)
  for(let i=0;i<views;i++){
   camera.quaternion.copy(initial)
   camera.rotateOnWorldAxis(vertical,Math.PI*2*i/views)
   const culled=frame()
   const hidden=model.areas.filter(a=>!a.node.visible)
   state.ghost=true
   const full=frame()
   if(process.env.DIFF){
    const diff=[]
    for(let p=0;p<full.length;p+=4)if([0,1,2].some(c=>Math.abs(full[p+c]-culled[p+c])>4))diff.push(p)
    if(diff.length) {
     for(const a of hidden){
      stage.render(0,state)
      a.node.visible=false
      const original=a.node.children.map(m=>m.visible)
      for(const m of a.node.children)m.visible=false
      const without=frame()
      a.node.children.forEach((m,j)=>m.visible=original[j])
      const count=diff.filter(p=>[0,1,2].some(c=>Math.abs(full[p+c]-without[p+c])>4)).length
      if(count)console.log('Missing',id,i,a.group,count)
     }
    }
   }
   state.ghost=false
   for(let p=0;p<full.length;p+=4) {
    const d=Math.max(Math.abs(full[p]-culled[p]),Math.abs(full[p+1]-culled[p+1]),Math.abs(full[p+2]-culled[p+2]))
    if(d>4)total++
    worst=Math.max(worst,d)
   }
  }
  console.log('Visibility',id,'max difference',worst,'changed pixels',total,'of',W*H*views)
  camera.quaternion.copy(initial)
  stage.render(0,state)
  return total
 }
 let mismatched=0
 function show(id){
  const p=byId.get(id.replace(/-(closed|unfold)$/,''))
  assert.ok(p,'Unknown camera '+id)
  action('id',p.id)
  // A missing bank can still produce a plausible frame of the lower hull.
  if(p.tanks)for(const group of p.tanks){
   const bank=model.areas.find(a=>a.group===group)
   assert.ok(bank,id+' is missing '+group)
   assert.ok(meta.bounds[bank.node.name][1][1]<=state.section,id+' clips '+group)
  }
  if(id.endsWith('-closed')&&!['hatches','receiving','loadingplan'].includes(p.id))action(['boarding','sleeves'].includes(p.id)?'lift':p.walkTo==='walkout'?'ramp':'doors',false)
  for(let i=0;i<(state.landed?148:state.gates.some(g=>g.kind==='mission'&&(g.open||g.time))?98:40);i++) {
   controls.update(.05,state)
   Object.assign(state,controls.read())
   model.update(.05,state)
  }
  if(id.endsWith('-unfold')||['hatches','receiving','loadingplan'].includes(p.id)){
   // Drive the same keyboard handler as a visitor. Run the application loop
   // once on arrival to refresh the contextual action at the new position.
   queued(performance.now())
   const isCargo=['hatches','receiving','loadingplan'].includes(p.id)
   const group=isCargo?'cargo':state.fitting
   assert.ok(group,'No fitting in '+p.id)
   const wanted=!id.endsWith('-closed')
   if(state[group]!==wanted){
    const key=isCargo?'c':'u'
    for(const event of ['keydown','keyup'])window.dispatchEvent(new window.KeyboardEvent(event,{code:'Key'+key.toUpperCase(),key,bubbles:true,cancelable:true}))
   }
   assert.equal(state[group],wanted)
   for(let i=0;i<82;i++)model.update(.05,state)
   assert.equal(state.pose[group],Number(wanted))
   const members=isCargo?model.cargo:model.cabin.filter(d=>d.kind===group)
   assert.ok(members.length>=2)
   for(const d of members)assert.ok(Math.abs(d.node.rotation[d.axis]-(wanted?d.angle:0))<1e-6)
  }
  stage.render(.016,state)
  if(p.id==='magazine')for(const d of model.doors)assert.ok(Math.abs(d.node.rotation.z-(state.gateIndex[d.gate].open?d.angle:0))<.0001)
  snap(id)
  if(p.tanks && process.env.TANKS) {
    const picker=doc.querySelector('#iv-tank')
    const matching=vessels.filter(t=>p.tanks.has(t.group))
    assert.equal(picker.options.length,1+matching.length)
    const probe=camera.clone(),centre={clientX:W/2,clientY:H/2}
    const visible=[]
    for(const cell of matching) {
      const c=new Vector3()
      for(const row of cell.loft) for(let j=1;j<row.length;j+=2)c.add(new Vector3(row[j],row[j+1],row[0]))
      c.multiplyScalar(.001/32)
      if(id!=='tankage') {
        probe.position.copy(c)
        probe.position.y+=id==='keeltanks'?-7:7
        probe.lookAt(c)
        probe.updateMatrixWorld(true)
        const point=model.rayHit(centre,probe,canvas)?.point
        assert.equal(vesselAt(p,point)?.id,cell.id,'Jacket pick '+cell.id)
      }
      const v=c.project(camera)
      const event={clientX:(1+v.x)*W/2,clientY:(1-v.y)*H/2,button:0,bubbles:true,pointerId:9}
      if(vesselAt(p,model.rayHit(event,camera,canvas)?.point)===cell)visible.push({cell,event})
    }
    assert.ok(visible.length,id+' has no selectable tanks')
    // Tap the end of each bank, then use the list to select another vessel.
    for(const pointerType of ['mouse','touch']) {
      const {cell,event}=pointerType==='mouse'?visible[0]:visible.at(-1)
      for(const kind of ['pointerdown','pointerup'])
        canvas.dispatchEvent(new window.PointerEvent(kind,{...event,pointerType}))
      assert.equal(state.tank,cell.id)
      assert.equal(viewRoute(location.hash).pose.tank,cell.id)
      assert.equal(picker.value,cell.id)
      assert.ok(doc.querySelector('[data-plan]').href.includes('#tankage?tank='+cell.id))
    }
    const sample=matching.find(c=>c.id==='A23C'||c.id==='T06S'||c.id==='K05P'||c.id==='F04S'||c.id==='W02C')||matching[0]
    action('section',-3)
    picker.value=sample.id
    picker.dispatchEvent(new window.Event('change'))
    assert.equal(state.tank,sample.id)
    assert.equal(state.section,p.section)
    stage.render(.016,state)
    snap(id+'-selected')
    assert.equal(ship.getObjectByName('Tank locator'),undefined)
    action('tank','')
    assert.equal(viewRoute(location.hash).pose.tank,undefined)
    console.log('Checked',matching.length,'tank options and',visible.length,'unobstructed picks in',id)
  }
  if(id==='med' && process.env.VITALS) {
   // The two readouts have different extents and UV crops. Find each on
   // the actual frame, then check for a moving trace with the camera fixed.
   // Both panels can share one draw call after batching. Classify each
   // vertex by its height above the deck before projecting to the screen.
   const panels=[new Box3(),new Box3()],point=new Vector3()
   ship.traverseVisible(m=>{
    if(!m.isMesh||m.material.name!=='lcd.9')return
    const pos=m.geometry.attributes.position
    for(let i=0;i<pos.count;i++){
     point.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld)
     panels[point.y>1?0:1].expandByPoint(point.project(camera))
    }
   })
   assert.ok(panels.every(b=>!b.isEmpty()),'medical wall and footboard displays')
   const read=()=>{const p=new Uint8Array(W*H*4);gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,p);return p}
   const start=read(),changed=new Set()
   for(const dt of [1.7,2.3,1.5,2]){
    stage.render(dt,state)
    const after=read()
    for(let i=0;i<after.length;i+=4){
     if(Math.abs(after[i+1]-start[i+1])<8)continue
     const x=(i/4%W+.5)*2/W-1,y=(Math.floor(i/4/W)+.5)*2/H-1
     for(const b of panels)if(x>b.min.x&&x<b.max.x&&y>b.min.y&&y<b.max.y)changed.add(b)
    }
   }
   assert.equal(changed.size,2,'both medical readouts should animate')
   assert.equal(gl.getError(),gl.NO_ERROR)
   console.log('Both medical displays show a moving trace in their projected bounds.')
  }
  if(id==='mess' && process.env.TABLEPASS) {
   const old=camera.position.clone(),rot=camera.quaternion.clone()
   for(let step=0;step<=8;step++) {
    const t=step/8
    camera.position.set(-.675+.32*t,1.475,15.1-4.11*t)
    assert.ok(inside(camera.position.x,camera.position.z))
    camera.lookAt(-2.404,.789,12.942)
    stage.render(1/24,state)
    snap('table-pass-'+step)
   }
   camera.position.copy(old)
   camera.quaternion.copy(rot)
  }
  if(process.env.VIEWCHECK && state.mode==='walk')mismatched+=verifyVisibility(id)
  if(process.env.BENCH){
   const n=Number(process.env.BENCH)
   for(let j=0;j<3;j++)stage.render(1/60,state)
   gl.finish()
   const start=performance.now()
   for(let j=0;j<n;j++){
    camera.rotation.y+=.001
    stage.render(1/60,state)
   }
   gl.finish()
   console.log('Timing',id,((performance.now()-start)/n).toFixed(2),'ms per frame')
  }
  assert.ok(!errors.length,'WebGL errors')
 }
 if(process.env.SURVEY) {
  survey(result,gl,snap,dir,W,H)
  assert.equal(errors.length,0)
  app.dispose()
  window.close()
  return
 }
 if(process.env.HIGH)action('quality','high')
 if(process.env.WALKTHROUGH){
  const tick=(n,label)=>{
    for(let j=0;j<n;j++) {
      model.update(1/30,state)
      controls.update(1/30,state)
      Object.assign(state,controls.read())
    }
    if(label){
      stage.render(0,state)
      console.log('Route',label,state.zone,state.position.map(x=>x.toFixed(2)))
      snap(label)
    }
  }
  const key=(name,pressed)=>window.dispatchEvent(new window.KeyboardEvent(pressed?'keydown':'keyup',{code:'Key'+name,key:name.toLowerCase(),bubbles:true,cancelable:true}))
  const press=name=>{key(name,true);key(name,false)}
  // Load a shared, deployed configuration, enter at floor level with the UI
  // and reverse it. Do the same from the other two local section cameras.
  assert.equal(state.id,'quarters')
  for(const [cutaway,group,destination] of [
    ['quarters','bunks','guest'], ['commandplan','bridgeSeats','command'], ['shopplan','shopSeats','auxseat']
  ]) {
    action('id',cutaway+'?'+group+'=1')
    tick(125,'route-'+cutaway)
    assert.equal(state.fitting,group)
    assert.equal(state.pose[group],1)
    queued(performance.now())
    doc.querySelector('[data-mode=walk]').click()
    tick(125,'route-'+destination)
    queued(performance.now())
    assert.equal(state.id,destination)
    assert.equal(state.fitting,group)
    assert.equal(state.pose[group],1)
    press('U');tick(125)
    assert.equal(state.pose[group],0)
  }
  action('id','loadingplan?cargo=0&ramp=0')
  tick(230,'route-sealed')
  assert.equal(state.pose.cargo,0)
  assert.equal(state.rampProgress,0)
  press('C');tick(135,'route-open')
  assert.equal(state.pose.cargo,1)
  assert.equal(state.rampProgress,0)
  press('T');tick(205,'route-loading')
  assert.equal(state.rampProgress,1)
  press('C');tick(145)
  assert.equal(state.pose.cargo,0)
  assert.equal(state.rampProgress,1)
  console.log('Verified deployed plan links, entry to the correct rooms, reversible seats, bunks and independent loading hinges.')
  action('id','ride')
  tick(2,'ride-top')
  press('L')
  tick(101,'ride-mid')
  assert.equal(state.zone,'car')
  assert.ok(camera.position.y<.1 && camera.position.y>-1.6)
  tick(120,'ride-low')
  assert.equal(state.lockProgress,1)
  // Narrow screens frame the button to the right of the opening. Turn
  // through the regular input path to look out before crossing the step.
  if(W/H<16/9 && state.yaw>.12){
    const left=type=>window.dispatchEvent(new window.KeyboardEvent(type,{code:'ArrowLeft',key:'ArrowLeft',bubbles:true,cancelable:true}))
    left('keydown')
    tick(Math.round(state.yaw/(1.65/30)))
    left('keyup')
    tick(1,'ride-egress')
  }
  assert.ok(Math.abs(state.yaw)<.125,'facing the exit')
  key('W',true)
  tick(24,'ride-step')
  assert.ok(camera.position.y<-2.9)
  press('L')
  assert.equal(state.lift,true)
  tick(32,'ride-apron')
  assert.equal(state.zone,'apron')
  key('W',false)
  tick(15)
  key('S',true);tick(56);key('S',false);tick(22)
  assert.equal(state.zone,'car')
  press('L');tick(215,'ride-return')
  assert.equal(state.zone,'deck')
  assert.ok(camera.position.y>1.48)
  action('id','walkout');tick(5,'walkout-start')
  key('W',true);tick(57,'walkout-middle')
  assert.equal(state.zone,'ramp')
  press('T');assert.equal(state.ramp,true)
  tick(67,'walkout-end')
  assert.equal(state.zone,'apron')
  key('W',false);tick(15)
  key('S',true);tick(124);key('S',false);tick(15,'walkout-back')
  assert.equal(state.zone,'deck')
  press('T');tick(205,'walkout-sealed')
  assert.equal(state.rampProgress,0)
  console.log('Verified boarding routes in both directions with the real controls and animated model.')
 }
 if(process.env.WORLDS) {
  const settle=(label)=>{
    for(let j=0;j<60;j++){
      model.update(1/20,state)
      controls.update(1/20,state)
      Object.assign(state,controls.read())
    }
    // Let the real application update the two live screens.
    queued(performance.now())
    stage.render(.44,state)
    if(label)snap(label)
    const pixels=new Uint8Array(W*H*4)
    gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
    return pixels
  }
  function choose(id){
    doc.querySelector('.iv-location').click()
    const btn=doc.querySelector('[data-environment="'+id+'"]')
    assert(btn&&!doc.querySelector('#iv-locations').hidden)
    btn.click()
    assert.equal(state.environment,id)
    assert.equal(state.landed,id==='berth')
    assert.equal(btn.getAttribute('aria-pressed'),'true')
    assert(doc.querySelector('#iv-locations').hidden)
    const route=viewRoute(viewHash(byId.get(state.id),state))
    assert.equal(route.environment??(route.preset.group==='Landed'?'berth':'earth'),id)
  }
  const different=(a,b)=>{
    let changed=0
    for(let i=0;i<a.length;i+=4){
      if(Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))>6)changed++
    }
    return changed/(a.length/4)
  }
  assert.equal(environments.length,10)
  for(const view of process.env.WORLDS==='command'?['command']:['orbit','command','lounge']){
    action('id',view)
    settle()
    const seen={}
    for(const {id} of environments){
      choose(id)
      const frame=settle('world-'+view+'-'+id)
      const open=id==='atmosphere'||id==='jovian'||id==='rocky'
      assert.equal(state.pose.scoops,Number(open),view+' scoop state in '+id)
      for(const {node,delta,setback,inboard} of model.scoops)
        assert(node.position.distanceTo(new Vector3(inboard,delta,setback).multiplyScalar(Number(open)))<.00001)
      if(view!=='orbit')assert.equal(state.id,view)
      for(const [other,image] of Object.entries(seen)){
        const fraction=different(frame,image)
        assert(fraction>(view==='orbit'?.006:.002),view+' matched '+other+' and '+id+' at '+fraction)
      }
      seen[id]=frame
    }
  }
  choose('earth')
  action('id','orbit')
  settle()
  if(process.env.FOREDECK){
    action('id','foredeck')
    const withTurret=settle('trial-twin')
    assert.equal(state.turret,true)
    const control=doc.querySelector('[data-tool="turret"]')
    assert(!control.parentElement.hidden)
    control.click()
    const bare=settle('trial-bare')
    assert.equal(state.turret,false)
    assert(different(withTurret,bare)>.08)
    assert.equal(viewRoute(viewHash(byId.get(state.id),state)).pose.turret,false)
    action('id','intake')
    for(const id of ['earth','jovian','atmosphere','moon','deep']){
      choose(id)
      settle('intake-'+id)
    }
    choose('earth')
    action('id','orbit')
    settle()
  }
  console.log(process.env.WORLDS==='command'
    ? 'Verified the forward wall and intake positions across all ten bridge views.'
    : 'Verified two automatic intakes in ten environments outside and on both display walls.')
 }
 if(process.env.SEAL){
  const tail=(name,eye,target,fov)=>{
   camera.position.fromArray(eye)
   camera.lookAt(...target)
   camera.fov=fov
   camera.updateProjectionMatrix()
   state.position=eye
   stage.render(.016,state)
   snap(name)
  }
  for(const [place,view] of [['pad','apron?ramp=0'],['bay','walkout?shut=ramp'],['sky','ramp?env=atmosphere']]){
    action('id',view)
    controls.update(.01,state)
    model.update(8,state)
    assert.equal(state.rampProgress,0)
    if(place==='pad'){
      tail('seal-aft',[0,-3.38,87.67],[0,-.95,77.6],34)
      tail('seal-quarter',[-4.55,-3.71,83.25],[.42,-.94,77.2],42)
      tail('seal-lower',[.09,-4.22,79.73],[0,-1.1,77.31],70)
    }else{
      tail('seal-'+place,[0,-.88,72.66],[0,-.444,77.4],69)
      tail('seal-'+place+'-jamb',[2.839,-.784,73.5],[3.28,-.53,77.17],76)
      tail('seal-'+place+'-lintel',[0,.3,74.3],[0,.7,79],57)
    }
  }
  action('id','apron?ramp=1')
  model.update(8,state)
  assert.equal(state.rampProgress,1)
  tail('seal-open',[0,-3.38,87.67],[0,-.95,77.6],34)
  action('id','orbit')
 }
 if(process.env.BRIDGE){
  const glass=new Map()
  ship.traverse(o=>{ if(o.isMesh&&/^lcd\.(console[034]|overhead)\b/.test(o.material.name))glass.set(o.material.name,o.material) })
  assert.equal(glass.size,4)
  let time=performance.now()
  const settle=()=>{
    for(let i=0;i<73;i++){model.update(1/60,state);controls.update(1/60,state)}
    for(let i=0;i<3;i++)queued(time+=60)
  }
  for(const id of ['captain','operations','helm']){
    action('id','bridge?env=earth&seat='+id)
    settle()
    assert.equal(state.seat.id,id)
    for(const m of glass.values())assert.ok(m.map.isCanvasTexture,m.name)
    snap('lcd-'+id)
  }
  const helm=glass.get('lcd.console0').map
  const ops=glass.get('lcd.console3').map
  const rev=[helm.version,ops.version]
  const key=(code,down)=>window.dispatchEvent(new window.KeyboardEvent(down?'keydown':'keyup',{code:'Key'+code,key:code.toLowerCase(),bubbles:true,cancelable:true}))
  for(const down of [true,false]){
    key('E',down);key('W',down)
    for(let i=0;i<13;i++)controls.update(1/60,state)
  }
  settle()
  assert.ok(state.instruments.bank>0&&state.instruments.pitch>0)
  assert.ok(helm.version>rev[0])
  assert.equal(ops.version,rev[1])
  snap('lcd-bank')
  action('id','bridge?env=berth&seat=captain')
  settle()
  snap('lcd-pad')
  action('id','bridge?env=warp&seat=captain')
  settle()
  snap('lcd-field')
  action('id','mess')
  settle()
  for(const m of glass.values())assert.ok(!m.map.isCanvasTexture,m.name)
  console.log('Bridge glass verified at all three seats, after steering, on the ground, in jump and asleep in the mess.')
 }
 if(process.env.PILOT)pilotTest(result,canvas,snap,queued)
 if(process.env.REFUEL){
   const tick=(seconds,label)=>{
     for(let j=0;j<seconds*30;j++){
       model.update(1/30,state)
       controls.update(1/30,state)
       Object.assign(state,controls.read())
     }
     queued(performance.now())
     result.ui.update(state)
     if(label)snap(label)
   }
   action('id','refuel')
   tick(5,'fuelclosed')
   const button=doc.querySelector('.iv-near')
   const {fuelS,fuelP}=state.gateIndex
   assert.equal(model.fuel.length,8)
   assert.equal(state.gateFocus,'fuelS')
   assert(button&&!button.hidden&&button.title.includes('Starboard fuel cover'))
   const rect=canvas.getBoundingClientRect()
   const centre={clientX:rect.left+rect.width/2,clientY:rect.top+rect.height/2}
   assert.equal(model.pickGate(centre,camera,canvas),'fuelS')
   button.click()
   tick(.24)
   for(const m of model.fuel){
     assert.equal(m.node.position.length()>0,m.gate==='fuelS')
     assert(Math.abs(m.node.position.z)<.0001)
   }
   tick(.82,'fuelmid')
   assert(fuelS.progress>0&&fuelS.progress<1)
   assert.equal(fuelP.progress,0)
   tick(1,'fuelopen')
   assert.equal(fuelS.progress,1)
   assert.equal(viewRoute(location.hash).changes.get('fuelS'),true)
   assert.equal(model.pickGate(centre,camera,canvas),'fuelS')
   button.click()
   tick(2)
   assert.equal(fuelS.progress,0)
   window.dispatchEvent(new window.KeyboardEvent('keydown',{key:'i',code:'KeyI',bubbles:true,cancelable:true}))
   tick(.77)
   assert(fuelS.progress>0&&fuelS.progress<1)
   action('gate','fuelP')
   tick(2)
   assert(fuelP.progress===1&&fuelS.progress===1)
   action('environment','earth')
   tick(.05)
   assert(!state.landed&&button.hidden&&model.fuel.every(m=>m.node.position.length()===0))
   assert(!viewRoute(location.hash).changes.has('fuelS'))
   assert(!viewRoute(location.hash).changes.has('fuelP'))
   action('id','canisters')
   tick(4,'canisters')
   assert.equal(state.gateFocus,'reactS')
   assert.equal(model.pickGate(centre,camera,canvas),'reactS')
   button.click()
   tick(2,'canistersopen')
   assert.equal(state.gateIndex.reactS.progress,1)
   assert.equal(state.gateIndex.reactP.progress,0)
   assert.equal(state.gateIndex.fuelS.progress,0)
   assert.equal(model.pickGate(centre,camera,canvas),'reactS')
   action('gate','reactP')
   tick(2)
   assert.equal(state.gateIndex.reactP.progress,1)
   action('id','orbit')
   tick(.1)
   assert(model.fuel.every(m=>m.node.position.length()===0))
   console.log('Verified both independent diamond rod and torch fuel sockets, two-stage translation, local control, hardware picking, link and automatic flight seal.')
 }
 if(process.env.SERVICE){
   const button = selector => {
     const target=doc.querySelector(selector)
     assert(target&&!target.hidden&&!target.disabled,selector)
     target.click()
   }
   const key = key => {
     for(const type of ['keydown','keyup'])window.dispatchEvent(new window.KeyboardEvent(type,{
       key,code:'Key'+key.toUpperCase(),bubbles:true,cancelable:true}))
   }
   const tick=(seconds,label)=>{
     for(let frame=0;frame<seconds*30;frame++){
       model.update(1/30,state)
       controls.update(1/30,state)
       Object.assign(state,controls.read())
       refreshGates(state)
       for(const side of ['P','S']){
         const inner=state.gateIndex['baylock'+side],outer=state.gateIndex['stair'+side]
         assert.equal(inner.progress*outer.progress,0,side+' lock lost its seal')
       }
     }
     queued(performance.now())
     // Offscreen ticks can run faster than the UI's 40 ms paint throttle.
     result.ui.update(state)
     if(label)snap(label)
   }
   // The action wiring, live UI, camera and the animated GLB use the same
   // state. Exercise button and keyboard routes via both ends of each run.
   for(const [index,shaft] of shafts.entries()){
     action('id',shaft.preset)
     tick(.2)
     assert.equal(state.ladder?.gate,shaft.gate)
     assert.equal(state.gateFocus,shaft.gate)
     if(index===0){
       button('[data-ladder-gate]');tick(1.4,'ladder-entry')
       assert.equal(state.gateIndex[shaft.gate].progress,1)
     }
     key('e')
     assert.equal(state.climb?.level,'upper')
     tick(1.3)
     action('isolate',true)
     tick(3,index===0?'ladder-upper':null)
     assert.equal(state.zone,'tube')
     assert.equal(state.tubeLevel,'upper')
     assert.equal(state.ladder.gate,shaft.gate)
     button('[data-climb="down"]')
     tick(5)
     assert.equal(state.zone,'deck')
     assert(!state.tubeLevel)
     button('[data-climb="down"]')
     tick(5,index===1?'ladder-lower':null)
     assert.equal(state.tubeLevel,'lower')
     key('e')
     tick(5)
     assert.equal(state.zone,'deck')
     assert.equal(state.id,shaft.preset)
   }
   for(const side of ['P','S']){
     const inner='baylock'+side,outer='stair'+side
     action('id',inner)
     action('isolate',false);tick(3.8)
     assert.equal(state.gateFocus,outer)
     key('i')
     assert(state.gateIndex[outer].pending)
     tick(1.4)
     assert.equal(state.gateIndex[inner].progress,0)
     assert.equal(state.gateIndex[outer].progress,0)
     tick(2.5,'bay-open-'+side)
     assert.equal(state.gateIndex[outer].progress,1)
     action('gate',inner)
     tick(3.9)
     assert.equal(state.gateIndex[inner].progress,1)
   }
   console.log('Verified ladder keyboard and touch controls at all four shafts, both decks and two bay lock cycles.')
   action('id','orbit')
 }
 if (process.env.HANDLING) {
  const {roofLift:lock, crossroads:{rescue:axis}} = JSON.parse(readFileSync('../ship.json'))
  const {hatch,cargoRig,vehicle}=model.handling
  const boxes=cargoRig.filter(r=>r.role==='lower'||r.role==='upper')
  const byRole=role=>hatch.filter(r=>r.role===role)
  const platen=byRole('platen')[0]
  const tick=(seconds,label)=>{
   for(let j=0;j<Math.round(seconds*30);j++){
    model.update(1/30,state)
    controls.update(1/30,state)
    Object.assign(state,controls.read())
    if(state.zone==='roof'){
     const released=byRole('outer').some(r=>r.node.position.y>r.pivot[1]+.001)
     const closed=byRole('inner').every(r=>Math.abs(r.node.position.x-r.pivot[0])<1e-5)
     assert(!released||closed,'outer gate moved with the inner hatch unsealed')
     if(state.roofProgress<1)assert(Math.abs(camera.position.y-platen.node.position.y-1.54)<.002,'roof rider lost contact')
    }
   }
   queued(performance.now())
   result.ui.update(state)
   if(label)snap(label)
  }
  const key=(name,down)=>window.dispatchEvent(new window.KeyboardEvent(down?'keydown':'keyup',{
   code:'Key'+name.toUpperCase(),key:name,bubbles:true,cancelable:true}))
  const press=keyName=>{key(keyName,true);key(keyName,false)}
  action('id','rescue')
  tick(3)
  assert.equal(state.zone,'deck')
  assert(Math.abs(axis-camera.position.z)<.05)
  press('l')
  tick(lock.seconds*.55,'lock-inner')
  assert(state.landed&&state.roofUp&&state.zone==='roof')
  assert.equal(platen.node.position.y,lock.lock)
  tick(lock.seconds*.5,'lock-roof')
  assert.equal(state.roofProgress,1)
  assert.equal(platen.node.position.y,lock.roof)
  assert(camera.getWorldDirection(new Vector3()).y<0,'the guided lift view must show the weather deck')
  key('w',true)
  tick(.8)
  key('w',false)
  tick(.4,'lock-walk')
  assert(axis-camera.position.z>.53)
  press('l')
  tick(.25)
  assert(state.roofUp,'cannot lower the lift while off the platform')
  key('s',true)
  for(let step=0;step<130 && camera.position.z<axis-.23;step++)tick(1/30)
  key('s',false)
  press('l')
  tick(lock.seconds+1)
  assert(!state.roofUp&&state.roofProgress===0&&state.zone==='deck')
  assert(Math.abs(camera.position.z-axis)<.02)
  action('id','hoists')
  tick(6)
  const seek=progress=>{
   const input=doc.querySelector('.iv-transfer input')
   input.value=String(Math.round(progress*1440))
   input.dispatchEvent(new window.Event('input',{bubbles:true}))
   assert(!state.loadingRun)
  }
  seek(.37)
  tick(.2,'apron-cargo')
  assert(state.handling&&state.landed&&!vehicle.visible)
  const position=state.handlingAt
  assert(state.tally.count>0&&state.tally.count<24)
  doc.querySelector('[data-change-hoist]').click()
  tick(3,'crane-travel')
  assert.equal(state.id,'gantry')
  assert.equal(state.handlingAt,position)
  doc.querySelector('[data-run-hoist]').click()
  tick(.5)
  assert(state.loadingRun&&state.handlingAt>position)
  seek(1)
  tick(.2,'cargo-complete')
  assert.equal(state.tally.count,24)
  assert.equal(doc.querySelector('.iv-transfer output').value,'24 / 24')
  assert.equal(boxes.filter(b=>b.node.visible).length,24)
  for(const r of cargoRig.filter(r=>['seat','upper'].includes(r.role))){
   assert(r.heads.length>=4)
   assert.equal(r.turn,Math.PI/2)
  }
  doc.querySelector('[data-run-hoist]').click()
  tick(.3)
  assert(state.loadingRun&&state.tally.count===0)
  action('id','loadingplan?load=apc')
  tick(3)
  assert(!state.handling&&vehicle.visible&&state.tally.count===8)
  for(const b of boxes)assert.equal(b.node.visible,['P1','P2','S1','S2'].includes(b.slot))
  console.log('Roof ride, return interlock, hoist playback, camera change, 24 TEU, twistlocks and APC with 8 TEU passed.')
 }
 if(process.env.GATES) {
  const tick=(seconds,label)=>{
    for(let j=0;j<seconds*30;j++){
      model.update(1/30,state)
      controls.update(1/30,state)
      Object.assign(state,controls.read())
    }
    queued(performance.now())
    result.ui.update(state)
    if(label)snap(label)
  }
  const press=name=>window.dispatchEvent(new window.KeyboardEvent('keydown',{key:name,code:'Key'+name.toUpperCase(),bubbles:true,cancelable:true}))
  const click=selector=>{
    const el=doc.querySelector(selector)
    assert(el,selector)
    el.click()
  }
  const row=id=>{
    if(doc.querySelector('#iv-doors').hidden)click('.iv-doors')
    click('#iv-gate-list [data-gate="'+id+'"]')
  }
  assert.equal(model.sliders.length,128)
  assert.equal(state.gates.length,89)
  // Restore an open route after the independent walk and location sweeps.
  action('isolate',false)
  action('id','containment')
  tick(2,'passage-free')
  assert.equal(state.gateFocus,'fwdP')
  doc.dispatchEvent(new window.KeyboardEvent('keydown',{key:'o',bubbles:true,cancelable:true}))
  assert(!doc.querySelector('#iv-doors').hidden)
  assert.equal(doc.querySelectorAll('#iv-gate-list [data-gate]').length,state.gates.length)
  row('fwdP')
  click('#iv-doors .iv-close')
  tick(1.4,'passage-sealed')
  assert(!state.gateIndex.fwdP.open)
  const event={clientX:W/2,clientY:H/2,button:0,bubbles:true,pointerId:7,pointerType:'mouse'}
  assert.equal(model.pickGate(event,camera,canvas),'fwdP')
  for(const kind of ['pointerdown','pointerup'])canvas.dispatchEvent(new window.PointerEvent(kind,event))
  tick(.5,'passage-moving')
  assert(state.gateIndex.fwdP.open)
  assert(state.gateIndex.fwdP.progress>0&&state.gateIndex.fwdP.progress<1)
  press('i')
  tick(1.3)
  assert.equal(state.gateIndex.fwdP.progress,0)
  action('id','sealed')
  click('[data-isolate="true"]')
  tick(1.5,'bridge-isolated')
  assert(!state.gates.some(g=>g.kind==='pressure'&&g.open))
  action('id','docking')
  tick(.2,'collar-sealed')
  row('outerS')
  tick(2.2,'collar-open')
  assert.equal(state.gateIndex.outerS.progress,1)
  row('lockS')
  assert(!state.gateIndex.lockS.open)
  click('[data-isolate="false"]')
  tick(3.7)
  assert(state.gateIndex.lockS.open&&!state.gateIndex.outerS.open)
  action('id','hatches')
  tick(5)
  row('cargoP')
  tick(4.1,'cargo-single')
  assert.equal(state.gateIndex.cargoP.progress,0)
  assert.equal(state.gateIndex.cargoS.progress,1)
  action('id','magazine')
  tick(2)
  row('lid1')
  row('lid4')
  tick(2,'covers-pair')
  assert.equal(state.gateIndex.lid1.progress,0)
  assert.equal(state.gateIndex.lid3.progress,1)
  // Exercise every real row in both directions, including the opposite
  // side of each interlock. Check the GLB transforms as well as the UI.
  const tested=new Set()
  function change(items,open){
    for(const g of items){
      assert.equal(g.blocked,'',g.id)
      assert.equal(g.open,!open,g.id)
      const before=state.gates.map(q=>q.open||q.pending)
      row(g.id)
      assert.deepEqual(state.gates.filter((q,k)=>(q.open||q.pending)!==before[k]).map(q=>q.id),[g.id])
      tested.add(g.id+'/'+open)
    }
    tick(7)
    for(const g of items){
      assert.equal(g.progress,Number(open),g.id)
      assert.equal(doc.querySelector('#iv-gate-list [data-gate="'+g.id+'"]').getAttribute('aria-pressed'),String(open),g.id)
    }
    const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-5,actual+' vs '+expected)
    for(const {node,gate,delta,rest} of model.sliders) {
      const value=state.gateIndex[gate].progress
      assert.equal(node.visible,value<1,gate)
      near(node.position.distanceTo(new Vector3(...delta).multiplyScalar(value-rest)),0)
    }
    for(const m of model.fuel)near(m.node.position.distanceTo(new Vector3(...m.drop)
      .add(new Vector3(...m.slide)).multiplyScalar(state.gateIndex[m.gate].progress)),0)
    for(const m of model.cargo)near(m.node.rotation[m.axis],m.angle*state.gateIndex[m.pivot[0]<0?'cargoP':'cargoS'].progress)
    model.doors.forEach((m,i)=>near(m.node.rotation.z,m.angle*state.gateIndex['lid'+(i+1)].progress))
    const ramp=model.arms.find(m=>m.leaf)
    near(ramp.node.rotation.x,ramp.angle*state.gateIndex.ramp.progress)
    for(const m of model.lock)if(m.action==='open'||m.action==='close'){
      const p=m.action==='open'?state.gateIndex.lower.progress:1-state.gateIndex.upper.progress
      if(m.axis)near(m.node.rotation[m.axis],m.angle*p)
      if(m.shift)near(m.node.position.x,m.pivot[0]+p*m.shift)
    }
  }
  action('id','surface')
  // Synchronize the stops. Several previously opened doors may otherwise
  // complete their own 20-second holds while testing the group commands.
  click('[data-isolate="true"]')
  tick(2)
  click('[data-isolate="false"]')
  tick(8)
  const stairs=state.gates.filter(g=>g.id.startsWith('stair'))
  const aboard=state.gates.filter(g=>g.passage&&!stairs.includes(g))
  const outside=state.gates.filter(g=>g.kind==='external')
  // The middle survey cartridge has no moving lids. Confirm its lockout,
  // then swap it for a third magazine to exercise all twelve covers.
  const middle=state.gates.filter(g=>g.bay==='B')
  assert.equal(middle.length,design.magazine.doors)
  for(const g of middle){
    assert.equal(g.blocked,'Survey package fitted')
    row(g.id)
    assert(!g.open&&!g.pending,g.id)
  }
  click('[data-pack="B missiles"]')
  tick(1)
  assert.equal(state.packs.B,'missiles')
  const loading=state.gates.filter(g=>g.kind==='cargo'||g.kind==='cover'||g.kind==='fuel')
  change(aboard,false)
  change(stairs,true)
  change(stairs,false)
  change(outside,true)
  change(outside,false)
  change(aboard,true)
  change(loading,true)
  change(loading,false)
  click('[data-pack="B survey"]')
  tick(1)
  assert.equal(state.packs.B,'survey')
  assert.ok(middle.every(g=>g.blocked&&!g.open&&!g.progress))
  const equipment=state.gates.filter(g=>g.kind==='mission'&&g.id!=='separate')
  change(equipment,true)
  change(equipment,false)
  change([state.gateIndex.ramp],false)
  change([state.gateIndex.ramp],true)
  action('lift',true)
  tick(8)
  change([state.gateIndex.lower],false)
  change([state.gateIndex.lower],true)
  action('id','orbit')
  tick(2)
  change([state.gateIndex.separate],true)
  change([state.gateIndex.separate],false)
  action('id','surface')
  tick(2)
  assert.equal(tested.size,2*state.gates.length)
  action('id','command')
  tick(1)
  assert.equal(state.environment,'berth')
  row('cargoP')
  row('ramp')
  tick(7)
  const link=viewRoute(location.hash)
  assert.equal(link.environment,'berth')
  assert.equal(link.changes.get('cargoP'),true)
  assert.equal(link.changes.get('ramp'),false)
  assert.equal(state.gateIndex.cargoP.progress,1)
  assert.equal(state.gateIndex.ramp.progress,0)
  action('id','liftbutton')
  tick(.9,'pad-top')
  const panel=model.lock.find(m=>m.button)
  const lamps=new Map()
  panel.node.traverse(m=>{if(m.material?.name.startsWith('car'))lamps.set(m.material.name,m.material)})
  assert.equal(lamps.size,4)
  const lit=key=>lamps.get(key).color.g>.15
  const push=type=>{
    const v=new Vector3(.948,1.189-state.lockHeight,1.431).project(camera)
    assert(Math.abs(v.x)<1&&Math.abs(v.y)<1)
    const click={...event,clientX:(1+v.x)*W/2,clientY:(1-v.y)*H/2,pointerType:type}
    assert.equal(model.pickGate(click,camera,canvas),'carCall')
    for(const kind of ['pointerdown','pointerup'])canvas.dispatchEvent(new window.PointerEvent(kind,click))
  }
  assert(lit('carReady')&&lit('carSurface')&&!lit('carDeck')&&!lit('carTravel'))
  push('mouse')
  assert(state.lift)
  tick(3.8,'pad-transit')
  assert.equal(state.zone,'car')
  assert(!lit('carReady')&&lit('carTravel'))
  push('mouse')
  assert(state.lift)
  tick(3.8,'pad-low')
  assert.equal(state.lockProgress,1)
  assert(lit('carReady')&&lit('carDeck')&&!lit('carSurface')&&!lit('carTravel'))
  push('touch')
  assert(!state.lift)
  tick(7.3)
  assert.equal(state.zone,'deck')
  assert.equal(state.lockProgress,0)
  // A complete cycle starting with touch also works from the main ride view.
  action('id','ride')
  tick(.3)
  push('touch')
  tick(7.3)
  assert.equal(state.zone,'car')
  assert.equal(state.lockProgress,1)
  push('mouse')
  tick(7.3)
  assert.equal(state.zone,'deck')
  assert.equal(state.lockProgress,0)
  action('isolate',true)
  tick(2)
  action('isolate',false)
  tick(2)
  const fwd=state.gateIndex.fwdP
  assert(fwd.open&&fwd.progress===1)
  tick(17)
  assert(fwd.open)
  tick(4.5)
  assert(!fwd.open&&fwd.progress===0)
  assert.equal(viewRoute(location.hash).changes.get('fwdP'),false)
  console.log('Verified mouse and touch calls in the cabin, indicators, rider return, automatic seals and shared door state.')
  action('id','orbit')
  tick(2.2)
  console.log('Verified all',state.gates.length,'door and mission buttons at both stops,',model.sliders.length,'sliding leaves, 3D picking, local key and interlocks.')
 }
 for(const id of (samples[0]==='all'?presets.map(p=>p.id):samples))show(id)
 assert.equal(mismatched,0,'Visibility mask removes geometry')
 // Inspect a known hull target. Some walking views intentionally look
 // straight out through an open hatch and therefore have no centre hit.
 action('id','orbit')
 for(let i=0;i<120;i++){
  controls.update(.05,state)
  Object.assign(state,controls.read())
  model.update(.05,state)
 }
 stage.render(.016,state)
 assert.ok(model.pick({clientX:W/2,clientY:H/2},camera,canvas),'Hull target is selectable from orbit')
 console.log('Verified clip, materials, camera, ship bounds and mesh counts')
 app.dispose()
 window.close()
}
test().then(()=>process.exit(0)).catch(e=>{fail(e);process.exit(1)})
