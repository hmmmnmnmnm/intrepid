import test from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {Worker as Thread} from 'node:worker_threads'
import {build} from 'esbuild'
import {makeGrain} from '../stage/textures.js'
import {worlds} from './worlds.js'
import {generators,skyMaps} from './sky-maps.js'

function mockDevice(t){
  const original=globalThis.Worker,device=Object.getOwnPropertyDescriptor(globalThis,'navigator')
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{hardwareConcurrency:8,deviceMemory:8}})
  t.after(()=>{
    if(original)globalThis.Worker=original
    else delete globalThis.Worker
    if(device)Object.defineProperty(globalThis,'navigator',device)
    else delete globalThis.navigator
  })
}

test('sky maps and every reflection panorama transfer once, byte-identical to the original generators and with the same samplers',async t=>{
  const options={entryPoints:[fileURLToPath(new URL('sky-worker.js',import.meta.url))],
    bundle:true,write:false,format:'iife',platform:'browser',minify:true,target:'es2022',legalComments:'none',
    alias:{three:'three/src/Three.Core.js'},nodePaths:[fileURLToPath(new URL('../node_modules',import.meta.url))]}
  const source=(await build(options)).outputFiles[0].text
  const thread=new Thread(`
    const {parentPort}=require('node:worker_threads')
    globalThis.self={postMessage:(data,transfer)=>parentPort.postMessage(data,transfer)};
    ${source}
    parentPort.once('message',data=>self.onmessage({data}))
  `,{eval:true})
  t.after(()=>thread.terminate())
  const grain=makeGrain(),packets=new Map()
  await new Promise((resolve,reject)=>{
    thread.once('error',reject)
    thread.on('message',packet=>packet?packets.set(packet.key,packet):resolve())
    thread.postMessage(grain.image.data)
  })
  assert.equal(packets.size,5+Object.keys(worlds).length)
  for(const id of Object.keys(worlds))assert.ok(packets.has('mirror/'+id))
  assert.equal(grain.image.data.byteLength,256*256*4)
  mockDevice(t)
  let stopped=0
  globalThis.Worker=class {
    postMessage(data){
      assert.equal(data,grain.image.data)
      for(const packet of packets.values())this.onmessage({data:packet})
      this.onmessage({data:null})
    }
    terminate(){stopped++}
  }
  const maps=skyMaps(grain,false,source)
  assert.equal(stopped,1)
  for(const [id,packet] of packets){
    const map=maps.take(id),original=generators[id](grain)
    assert.equal(map.image.data,packet.image.data)
    assert.equal(map.constructor,original.constructor)
    assert.deepEqual(map.image,original.image)
    for(const key of ['name','mapping','format','type','wrapS','wrapT','wrapR','magFilter','minFilter','generateMipmaps',
      'colorSpace','flipY','unpackAlignment','anisotropy','version'])assert.equal(map[key],original[key],id+' '+key)
  }
  maps.dispose()
  assert.equal(stopped,1)
})

test('touch and small devices stay lazy, and blocked or late workers never delay or replace a view',t=>{
  mockDevice(t)
  let created=0,stopped=0
  globalThis.Worker=class {constructor(){created++;throw Error('worker blocked')}}
  const expected=generators.divisions().image,grain=makeGrain()
  for(const [coarse,memory] of [[true,8],[false,4],[false,8]]){
    navigator.deviceMemory=memory
    const maps=skyMaps(grain,coarse,'worker')
    assert.deepEqual(maps.take('divisions').image,expected)
    maps.dispose()
  }
  assert.equal(created,1)
  let worker
  globalThis.Worker=class {
    postMessage(){worker=this}
    terminate(){stopped++}
  }
  const maps=skyMaps(grain,false,'worker')
  const first=maps.take('divisions')
  worker.onmessage({data:{key:'divisions'}})
  worker.onerror({preventDefault(){}})
  assert.deepEqual(first.image,expected)
  maps.dispose()
  assert.equal(stopped,1)
  skyMaps(grain,false,'worker').dispose()
  assert.equal(stopped,2)
})
