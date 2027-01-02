import test from 'node:test'
import assert from 'node:assert/strict'
import {systems} from './systems.js'
import {readOrder} from './orders.js'
import {createSCS,circuits} from './scs.js'
import {entries} from './inspection.js'
import {status} from './service-state.js'
import {drawService} from './lcd.js'

test('D2 local LCD reports actual cover and link in millimetres, including a refused release',()=>{
 const id='svcR1P',f=circuits.get(id)
 const s={order:readOrder(),environment:'earth',pose:{},mode:'walk',zone:'service',position:entries.get(id).eye}
 const sys=systems(s)
 sys.configure('earth')
 const {os,command,tick}=createSCS(s,[],sys)
 const words=[]
 const ctx=new Proxy({
   fillText(text,x,y){
     assert(x>=0&&x<=960&&y>=0&&y<=388)
     words.push(String(text))
   },
   measureText(t){return {width:String(t).length*18}}
 },{get:(o,k)=>o[k]??(()=>{})})
 function check(cover,travel){
   words.length=0
   const r=status(os,f,s.order)
   drawService(ctx,f.id,r,os.service.tags[id]?.stroke||0)
   for(const t of [f.id,r.back,r.supply,cover.toFixed(1),travel.toFixed(1),'mm'])assert(words.includes(t),t)
   if(os.isolated[id])assert(words.join(' ').includes(os.service.tags[id].number))
 }
 check(0,0)
 assert.equal(command('service:'+id),'')
 assert.equal(command('serviceLink:'+id),'')
 tick(.4);check(35,0)
 tick(.4);check(70,0)
 tick(.4);check(70,25)
 tick(.4);check(70,50)
 assert.match(command('service:'+id),/Reseat/)
 check(70,50)
 assert.equal(command('serviceLink:'+id),'')
 tick(.8);check(70,0)
 tick(.8);check(0,0)
 assert.equal(command('service:'+id),'')
 check(0,0)
})
