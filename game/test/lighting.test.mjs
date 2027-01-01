import test from 'node:test'
import assert from 'node:assert/strict'
import {orbitalLight} from '../lighting.mjs'
import {createRequire} from 'node:module'
const {Scene,DirectionalLight,HemisphereLight}=createRequire(new URL('../../viewer/package.json',import.meta.url))('three')

function rig(hdr){
  const scene=new Scene()
  const key=new DirectionalLight(0xffc892,7.87)
  const rim=new DirectionalLight(0x6785cc,3.38)
  const sky=new HemisphereLight(0xbeecfc,0x877161,.81)
  key.name='Sun'
  rim.name='Planet shine'
  sky.name='Scattered light'
  scene.add(key,rim,sky)
  if(hdr)scene.environment={}
  scene.environmentIntensity=1.37
  const meter=()=>[key.intensity,rim.intensity,sky.intensity,scene.environmentIntensity,...rim.color.toArray()]
  return {sun:orbitalLight(scene),meter}
}

for(const hdr of [true,false]){
  test('orbital light leaves no colour cast on the next camera, HDR '+hdr,()=>{
    const {sun,meter}=rig(hdr)
    const original=meter(),view={mode:'orbit',environment:'rings',landed:false}
    for(const [state,visible] of [[{...view,mode:'walk'},true],[view,false],[{...view,environment:'warp'},true],[{...view,landed:true},true]]){
      sun.before(state,visible,1)
      assert.deepEqual(meter(),original)
      sun.after()
    }
    sun.before(view,true,0)
    const flying=meter()
    assert.ok(flying[0]>original[0]&&flying[1]<original[1]&&flying[2]<original[2])
    sun.after()
    assert.deepEqual(meter(),original)
    sun.before(view,true,1)
    assert.ok(meter()[1]>flying[1])
    assert.notDeepEqual(meter().slice(4),original.slice(4))
    sun.after()
    sun.after()
    assert.deepEqual(meter(),original)
  })
}
