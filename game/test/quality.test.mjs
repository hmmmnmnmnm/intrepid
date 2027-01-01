import test from 'node:test'
import assert from 'node:assert/strict'
import {nextQuality,qualityOf,sceneRatio} from '../quality.mjs'
import {recorder} from '../recorder.mjs'

test('the light camera keeps the aspect ratio and avoids oversampling a laptop display',()=>{
  for(const [w,h,dpr] of [[2880,1800,2],[1920,1080,1.25],[3840,2160,2],[900,1440,1],[728,310,2]]){
    const r=sceneRatio('fast',w,h,dpr)
    assert.ok(w*r*h*r<=1280*720+.001)
    assert.ok(r>0&&r<=1)
    assert.equal(sceneRatio('balanced',w,h,dpr),dpr)
    assert.equal(sceneRatio('high',w,h,dpr),dpr)
  }
  assert.equal(sceneRatio('fast',1280,720,1),1)
  assert.equal(sceneRatio('fast',640,360,.9),.9)
})

test('quality cycles on a pilot console, persists independently and tolerates old settings',()=>{
  const mem=new Map()
  const storage={setItem:(k,v)=>mem.set(k,v),getItem:k=>mem.get(k)}
  const archive=recorder(storage)
  let quality=archive.preferences().quality
  assert.equal(quality,'balanced')
  for(const q of ['high','fast','balanced']){
    quality=nextQuality(quality)
    assert.equal(quality,q)
    archive.configure(true,quality)
    assert.deepEqual(recorder(storage).preferences(),{muted:true,quality:q})
    assert.equal(recorder(storage).available(),false)
  }
  for(const unusable of ['low','__proto__',null,{},''])assert.equal(qualityOf(unusable),'balanced')
})
