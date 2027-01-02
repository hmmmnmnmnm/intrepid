import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'meshoptimizer/decoder'

function startWorker(){
 if(typeof Worker!=='function'||typeof __VIGILANT_MESH_WORKER__!=='string')return
 const url=URL.createObjectURL(new Blob([__VIGILANT_MESH_WORKER__],{type:'text/javascript'}))
 try{return new Worker(url)}
 finally{URL.revokeObjectURL(url)}
}

// GLTFLoader schedules every compressed view together. Vigilant's position
// stream alone decodes to 146 MB. Send one stream at a time so neither the
// source copies nor multiple WASM heaps pile up on smaller devices.
export async function parseHull(bytes,loader=new GLTFLoader()){
 let worker
 try{worker=startWorker()}catch{/* Browser policy may block blob workers. */}
 let pending=Promise.resolve()
 function stop(){
   worker?.terminate()
   worker=null
 }
 async function decode(count,stride,source,mode,filter){
   if(worker){
     let timer
     try{
       const result=await new Promise((resolve,reject)=>{
         worker.onmessage=e=>resolve(e.data)
         worker.onmessageerror=reject
         worker.onerror=e=>{e.preventDefault();reject(e)}
         timer=setTimeout(reject,30000)
         // The original view shares its buffer with every other stream.
         const packed=source.slice()
         worker.postMessage({count,stride,packed,mode,filter},[packed.buffer])
       })
       if(result instanceof Uint8Array&&result.byteLength===count*stride)return result
     }catch{/* Retry this stream and the remaining ones on the main thread. */}
     finally{clearTimeout(timer)}
     stop()
   }
   return MeshoptDecoder.decodeGltfBufferAsync(count,stride,source,mode,filter)
 }
 const decoder={
   supported:MeshoptDecoder.supported,
   decodeGltfBufferAsync(...args){
     return pending=pending.then(()=>decode(...args))
   }
 }
 try{return await loader.setMeshoptDecoder(worker?decoder:MeshoptDecoder).parseAsync(bytes,'')}
 finally{stop()}
}
