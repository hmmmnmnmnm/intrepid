import {staticLight} from './static-light.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {prepareFinish} from './finish-maps.js'
import {fitBulkheads,pressBulkheads} from './bulkhead-fit.js'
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
 const Blank=globalThis.OffscreenCanvas=class {
   getContext(){
     return {
       moveTo(){},lineTo(){},scale(){},setTransform(){},fillRect(){},rect(){},clip(){},rotate(){},closePath(){},stroke(){},
       createLinearGradient(){return {addColorStop(){}}},createRadialGradient(){return {addColorStop(){}}},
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
 assert.equal(sheet.image.data.byteLength,4096*2048*4)
 const sample=sheet.image.data.slice(0,4)
 assert.ok(Math.abs(sample[0]-128)<35&&Math.abs(sample[1]-128)<35&&Math.abs(sample[2]-87)<12&&sample[3]===39)
 assert.deepEqual(packMap(sheet),packMap(pressBulkheads(new Blank(),false)))
 assert.deepEqual(maps.field,deckField(lightLayout(spec),staticLight))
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
