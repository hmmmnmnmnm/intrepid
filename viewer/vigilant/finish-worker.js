import {staticLight} from './static-light.js'
import {makeWear} from '../stage/wear.js'
import {makeStock,trafficPlan,exposurePlan} from './stock.js'
import {deckField,lightLayout} from './lighting.js'
import {packMap} from './texture-transfer.js'
import {pressBulkheads} from './bulkhead-fit.js'

// The visit function belongs to the painter, not the finished sheet.
const sheet=({data,nx,nz,frame})=>({data,nx,nz,frame})

self.onmessage=({data:spec})=>{
 const field=deckField(lightLayout(spec),staticLight)
 const stock=packMap(makeStock()),marks=packMap(makeWear())
 const walked=sheet(trafficPlan(spec)),flown=sheet(exposurePlan(spec))
 const maps={field,stock,marks,walked,flown}
 const transfer=[field.data.buffer,stock.image.data.buffer,marks.image.data.buffer,walked.data.buffer,flown.data.buffer]
 // Some browsers expose OffscreenCanvas without a worker 2D drawing
 // context. Keep the other maps and let fitBulkheads use its DOM canvas.
 if(typeof OffscreenCanvas==='function'){
   try{
     maps.bulkheads=packMap(pressBulkheads(new OffscreenCanvas(1,1),spec.compact))
     transfer.push(maps.bulkheads.image.data.buffer)
   }catch{}
 }
 self.postMessage(maps,transfer)
}
