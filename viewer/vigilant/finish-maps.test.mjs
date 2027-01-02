import test from 'node:test'
import assert from 'node:assert/strict'
import {prepareFinish} from './finish-maps.js'
import {fitBulkheads} from './bulkhead-fit.js'
import {packMap} from './texture-transfer.js'
import {makeWear} from '../stage/wear.js'
import {makeStock,trafficPlan,exposurePlan} from './stock.js'
import {lightLayout,deckField} from './lighting.js'
import spec from './ship.json' with {type:'json'}

test('worker maps retain every room, sampler and texel of the original finish',async t=>{
 const {Worker,self:previous,OffscreenCanvas}=globalThis
 t.after(()=>Object.assign(globalThis,{Worker,self:previous,OffscreenCanvas}))
 let stopped=0
 // A flat test stamping isolates the in-place channel conversion from
 // browser-specific antialiasing. The press still runs at full size.
 globalThis.OffscreenCanvas=class {
   getContext(){
     return {
       save(){},restore(){},translate(){},beginPath(){},roundRect(){},arc(){},fill(){},
       getImageData(x,y,w,h){
         const data=new Uint8ClampedArray(4*w*h)
         for(let i=0;i<data.length;i+=4){data[i]=128;data[i+1]=87;data[i+2]=39;data[i+3]=255}
         return {data}
       }
     }
   }
 }
 globalThis.self={}
 await import('./finish-worker.js')
 globalThis.Worker=class {
   constructor(){
     self.postMessage=(result,transfer)=>{
       const data=structuredClone(result,{transfer})
       for(const buffer of transfer)assert.equal(buffer.byteLength,0)
       this.onmessage({data})
     }
   }
   postMessage(data){self.onmessage({data:structuredClone(data)})}
   terminate(){stopped++}
 }
 const maps=await prepareFinish(spec,'worker')
 assert.equal(stopped,1)
 const sheet=fitBulkheads({children:[]},spec,maps.bulkheads)
 assert.equal(sheet,maps.bulkheads)
 assert.equal(sheet.image.data.byteLength,2048*2048*4)
 assert.deepEqual([...sheet.image.data.slice(0,4)],[128,128,87,39])
 assert.deepEqual(maps.field,deckField(lightLayout(spec)))
 assert.deepEqual(packMap(maps.marks),packMap(makeWear()))
 assert.deepEqual(packMap(maps.stock),packMap(makeStock()))
 for(const [map,paint] of [[maps.walked,trafficPlan],[maps.flown,exposurePlan]]){
   const {data,nx,nz,frame}=paint(spec)
   assert.deepEqual(map,{data,nx,nz,frame})
 }
})

test('worker startup and reply errors return control to synchronous generation',async t=>{
 const {Worker}=globalThis
 t.after(()=>{globalThis.Worker=Worker})
 let stopped=0
 globalThis.Worker=class {constructor(){throw Error('Blob workers blocked')}}
 assert.equal(await prepareFinish(spec,'worker'),undefined)
 globalThis.Worker=class {
   postMessage(){this.onmessageerror()}
   terminate(){stopped++}
 }
 assert.equal(await prepareFinish(spec,'worker'),undefined)
 assert.equal(stopped,1)
})
