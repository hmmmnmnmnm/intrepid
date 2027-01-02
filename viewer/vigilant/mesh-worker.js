// Keep the decoder's high-water WASM memory in a short-lived worker.
// Bundle this entry separately so minification cannot break worker globals.
import {MeshoptDecoder} from 'meshoptimizer/decoder'

self.onmessage=async ({data:{count,stride,packed,mode,filter}})=>{
 try{
   const bytes=await MeshoptDecoder.decodeGltfBufferAsync(count,stride,packed,mode,filter)
   self.postMessage(bytes,[bytes.buffer])
 }catch{
   // The loader still owns the input and can retry with the stock decoder.
   self.postMessage(null)
 }
}
