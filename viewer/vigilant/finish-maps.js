import {restoreMap} from './texture-transfer.js'

// Bake the surface maps while the ship is in transit. A blocked or failed
// worker leaves fitMaterials free to use the same generators synchronously.
export async function prepareFinish(spec,source=typeof __VIGILANT_FINISH_WORKER__==='string'?__VIGILANT_FINISH_WORKER__:''){
 if(!source||typeof Worker!=='function')return
 let worker,url,timer
 try{
   url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}))
   worker=new Worker(url)
   const maps=await new Promise((resolve,reject)=>{
     worker.onmessage=e=>resolve(e.data)
     worker.onerror=e=>{e.preventDefault();reject(e)}
     worker.onmessageerror=reject
     timer=setTimeout(reject,15000)
     // Leave the ship's conduits, controls and mesh registry on the bridge.
     const {walk,blocks,levels,compartments,gates,ladders,hull,feet,seats,lighting,fixtures,deck}=spec
     worker.postMessage({compact:!!globalThis.matchMedia?.('(pointer: coarse)').matches,walk,blocks,levels,compartments,gates,ladders,hull,feet,seats,lighting,fixtures,deck})
   })
   maps.stock=restoreMap(maps.stock)
   maps.marks=restoreMap(maps.marks)
   if(maps.bulkheads)maps.bulkheads=restoreMap(maps.bulkheads)
   return maps
 }catch{
   return undefined
 }finally{
   clearTimeout(timer)
   worker?.terminate()
   if(url)URL.revokeObjectURL(url)
 }
}
