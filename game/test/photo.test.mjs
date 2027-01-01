import {test as run} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {surveyCamera} from '../photo.mjs'

const require=createRequire(new URL('../../viewer/package.json',import.meta.url))
let dom
try{dom=require.resolve('happy-dom')}catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e}
const test=(name,fn)=>run(name,{skip:!dom&&'Requires the viewer test packages'},fn)

function setup(t,view='chase'){
  const win=new (require(dom).Window)(),doc=win.document
  const html=readFileSync(new URL('../page.html',import.meta.url),'utf8')
  doc.body.innerHTML=html.slice(html.indexOf('<main'),html.indexOf('</main>')+7)
  const root=doc.getElementById('photo'), canvas=doc.getElementById('scene')
  const s={view,time:17.2,place:'berth',landed:true},orbit={yaw:.51,pitch:.16,zoom:1.2}
  const events=[]
  const camera=surveyCamera(root,canvas,{
    draw:()=>events.push('expose'),redraw:()=>events.push('dirty'),exit:()=>{root.hidden=true}
  })
  const key=code=>win.dispatchEvent(new win.KeyboardEvent('keydown',{code,cancelable:true}))
  const button=op=>root.querySelector('[data-lens="'+op+'"]')
  root.hidden=false
  camera.open(s,orbit)
  t.after(()=>{camera.dispose();win.close()})
  return {win,camera,canvas,root,events,button,key,s,orbit}
}

test('the survey lens uses local angles, has stops for land and preserves the helm',t=>{
  const {camera,button,key,s,orbit,root}=setup(t)
  assert.deepEqual(camera.lens.orbit,orbit)
  for(let k=0;k<80;k++){
    key('Minus')
    key('ArrowDown')
    key('ArrowLeft')
  }
  assert.deepEqual(orbit,{yaw:.51,pitch:.16,zoom:1.2})
  assert.equal(camera.lens.orbit.pitch,-.16)
  assert.equal(camera.lens.zoom,.8)
  assert.equal(button('out').disabled,true)
  key('KeyV')
  assert.equal(camera.lens.view,'cockpit')
  assert.equal(s.view,'chase')
  key('KeyH')
  assert.ok(root.classList.contains('clean'))
  key('Escape')
  assert.ok(root.hidden)
  key('KeyV')
  assert.equal(camera.lens.view,'cockpit')
})

test('walking locks the camera to the suit and resets framing on the next watch',t=>{
  const {camera,button,key,s,orbit,root}=setup(t,'walk')
  assert.ok(button('view').hidden)
  key('KeyV')
  assert.equal(camera.lens.view,'walk')
  key('Equal')
  key('ArrowRight')
  key('KeyR')
  assert.equal(camera.lens.zoom,1.2)
  assert.ok(camera.lens.yaw>0)
  assert.equal(root.querySelector('.thirds').hidden,false)
  camera.open(s,orbit)
  assert.equal(camera.lens.yaw,0)
  assert.equal(camera.lens.zoom,1)
  assert.ok(root.querySelector('.thirds').hidden)
})

test('a single fresh frame is requested for each exposure and failure releases the shutter',t=>{
  const {camera,canvas,button,key,events}=setup(t)
  let release
  canvas.toBlob=(fn,format)=>{
    assert.equal(format,'image/png')
    assert.equal(events.at(-1),'expose')
    release=fn
  }
  key('Enter')
  key('Enter')
  assert.equal(events.filter(e=>e==='expose').length,1)
  assert.ok(button('save').disabled)
  release(null)
  assert.equal(button('save').disabled,false)
  key('NumpadEnter')
  assert.equal(events.filter(e=>e==='expose').length,2)
  camera.dispose()
  release({})
})
