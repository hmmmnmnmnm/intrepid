import {test} from 'node:test'
import assert from 'node:assert/strict'
import {instrument,watchPanels} from './instruments.js'
import {readOrder} from './orders.js'
import {createSCS} from './scs.js'
import {systems} from './systems.js'
import spec from './ship.json' with {type:'json'}

test('live panes paint the current sample on first draw and release only cold faces',()=>{
  const state={order:readOrder(),pose:{},environment:'earth',mode:'orbit',eva:{phase:'idle',pressure:101}}
  systems(state).configure('earth')
  const {command,tick}=createSCS(state,[{id:'ovenA'},{id:'ovenB'}])
  const watch=watchPanels(state),faces=[]
  const original=globalThis.document
  let canvases=0
  globalThis.document={createElement(){
    canvases++
    const ctx=new Proxy({
      setTransform(...args){this.frame=[args]},
      fillText(...args){this.frame.push(args)},
      measureText(s){return {width:String(s).length*15}},
      createLinearGradient(){return {addColorStop(){}}}
    },{get:(target,k)=>target[k]??(()=>{})})
    return {getContext:()=>ctx}
  }}
  try{
    for(const {screen,system} of Object.values(spec.groups)){
      if(!screen?.startsWith('panel/'))continue
      const mesh={},id=screen.slice(6),map=watch.bind(mesh,id,system)
      assert.equal(map.image,null)
      map.flipY=false
      faces.push({mesh,id,system,map})
    }
    assert.equal(canvases,0)
    const frame=m=>[m.image.width,m.image.height,m.image.getContext('2d').frame]
    const check=({mesh,id,system,map})=>{
      mesh.onBeforeRender()
      const reference=instrument(id,system,state)
      reference.updateWatch?.(state)
      assert.deepEqual(frame(map),frame(reference),id)
      assert.equal(map.flipY,false)
      assert.equal(map.userData.aspect,reference.userData.aspect)
      const version=map.version
      mesh.onBeforeRender()
      assert.equal(map.version,version)
      reference.dispose()
    }
    assert.equal(command('thrust:1'),'')
    tick(.2)
    watch.frame(.2,'bridge')
    for(const face of faces)check(face)
    const helm=faces.find(f=>f.id==='pilot'),cold=faces.find(f=>f.id==='FEED 2')
    const image=helm.map.image
    let freed=0
    cold.map.addEventListener('dispose',()=>freed++)
    watch.frame(29,'bridge')
    helm.mesh.onBeforeRender()
    assert.equal(freed,0)
    watch.frame(31,'bridge')
    assert.equal(helm.map.image,image)
    assert.equal(freed,1)
    assert.equal(cold.map.image,null)
    assert.equal(cold.map.updateWatch,undefined)
    assert.equal(command('feed:B2P'),'')
    assert.equal(command('engine'),'')
    state.high=true
    watch.frame(31.1,'high')
    for(const face of faces)check(face)
    assert.ok(frame(cold.map)[2].some(row=>row[0]==='PORT SHUT'))
    assert.ok(frame(helm.map)[2].some(row=>row[0]==='SHUT DOWN'))
  }finally{
    for(const {map} of faces)map.dispose()
    if(original===undefined)delete globalThis.document
    else globalThis.document=original
  }
})
