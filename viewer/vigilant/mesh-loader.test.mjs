import test from 'node:test'
import assert from 'node:assert/strict'
import {resolveObjectURL} from 'node:buffer'
import {Worker as Thread} from 'node:worker_threads'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {parseHull} from './mesh-loader.js'

// The smaller berth fixture has the same seven meshopt streams as the ship.
async function geometry(bytes){
 const loader=new GLTFLoader().register(()=>({name:'geometryOnly',loadTexture:async()=>null}))
 const {scene}=await parseHull(bytes,loader)
 const hash=createHash('sha256')
 scene.traverse(({geometry:g})=>{
   if(!g)return
   for(const a of [g.index,...Object.values(g.attributes)])if(a)hash.update(a.array)
 })
 return hash.digest('hex')
}

test('transient mesh decoder preserves the packed model and recovers from blocked or failed workers',async t=>{
 const bytes=readFileSync(new URL('../payload/Berth.glb',import.meta.url)).buffer
 const expected=await geometry(bytes)
 let sent=0,terminated=0
 const entry=fileURLToPath(new URL('mesh-worker.js',import.meta.url))
 globalThis.__VIGILANT_MESH_WORKER__=(await build({entryPoints:[entry],bundle:true,write:false,
   format:'iife',platform:'browser',minify:true,target:'es2022',legalComments:'none'})).outputFiles[0].text
 const original=globalThis.Worker
 t.after(()=>{
   delete globalThis.__VIGILANT_MESH_WORKER__
   if(original)globalThis.Worker=original
   else delete globalThis.Worker
 })
 globalThis.Worker=class {
   constructor(url){
     this.thread=new Thread(`
       const {parentPort,workerData}=require('node:worker_threads')
       globalThis.self={postMessage:(data,transfer)=>parentPort.postMessage(data,transfer)}
       workerData.text().then(source=>{
         eval(source)
         parentPort.on('message',data=>self.onmessage({data}))
       })
     `,{eval:true,workerData:resolveObjectURL(url)})
     this.thread.on('message',data=>this.onmessage({data}))
     this.thread.on('error',error=>this.onerror({error,preventDefault(){}}))
   }
   postMessage(data,transfer){sent++;this.thread.postMessage(data,transfer)}
   terminate(){terminated++;this.thread.terminate()}
 }
 assert.equal(await geometry(bytes),expected)
 assert.ok(sent>1)
 assert.equal(terminated,1)
 globalThis.Worker=class {constructor(){throw new Error('Blocked by browser policy')}}
 assert.equal(await geometry(bytes),expected)
 globalThis.Worker=class {
   postMessage(){queueMicrotask(()=>this.onerror({preventDefault(){}}))}
   terminate(){terminated++}
 }
 assert.equal(await geometry(bytes),expected)
 assert.equal(terminated,2)
})
