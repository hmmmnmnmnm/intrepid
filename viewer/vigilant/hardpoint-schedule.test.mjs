import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'meshoptimizer/decoder'
import spec from './ship.json' with {type:'json'}
import {hardpointSchedule} from './hardpoint-schedule.mjs'

// Run against the same packed ship that feeds both builds. Any accidental
// difference in location, winding, normals, ambient shade, finish, packing
// transform or geometry order must fail for the affected pointer quality.
test('baked hardpoints equal a fresh survey for fine and coarse pointers',async t=>{
  const bytes=readFileSync(new URL('../../docs/viewer/vigilant/Vigilant.glb',import.meta.url))
  const original=new Map(['matchMedia','__VIGILANT_HARDPOINTS__'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]))
  t.after(()=>{
    for(const [k,desc] of original)if(desc)Object.defineProperty(globalThis,k,desc)
    else delete globalThis[k]
  })
  const placements=gzipSync(JSON.stringify(await hardpointSchedule(bytes))).toString('base64')
  assert.ok(placements.length>0)
  globalThis.__VIGILANT_HARDPOINTS__=placements
  const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .register(()=>({name:'geometryOnly',loadTexture:async()=>null}))
    .parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
  let triangles=Infinity
  for(const coarse of [false,true]){
    globalThis.matchMedia=()=>({matches:coarse})
    const {fitHardpoints,loadHardpoints}=await import('./hardpoints.js?coarse='+coarse)
    const a=scene.clone(true),b=scene.clone(true)
    const local=fitHardpoints(a,spec),loaded=await loadHardpoints(b,spec)
    assert.equal(loaded.triangles,local.triangles)
    assert.deepEqual(loaded.mounts,local.mounts)
    assert.equal(loaded.pads,local.pads)
    assert.equal(loaded.meshes,local.meshes)
    assert.ok(loaded.meshes>0)
    assert.ok(loaded.triangles>0&&loaded.triangles<triangles)
    triangles=loaded.triangles
    let count=0
    b.traverse(m=>{
      if(!m.name.startsWith('Hardpoint / '))return
      const n=a.getObjectByName(m.name)
      assert.equal(m.parent.name,n.parent.name)
      assert.equal(m.userData.passive,true)
      assert.ok(m.matrix.equals(n.matrix),m.name)
      for(const [key,attribute] of Object.entries(n.geometry.attributes))
        assert.deepEqual(m.geometry.attributes[key].array,attribute.array,m.name+' '+key)
      assert.deepEqual(m.geometry.index.array,n.geometry.index.array,m.name+' index')
      count++
    })
    assert.equal(count,local.meshes)
    for(const fit of [local,loaded])fit.dispose()
  }
})
