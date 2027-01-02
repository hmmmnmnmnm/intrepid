import {test} from 'node:test'
import assert from 'node:assert/strict'
import {systems} from './systems.js'
import {createSCS} from './scs.js'
import {readOrder} from './orders.js'
import {beds,fullStock} from './plant.js'
import {instrument} from './instruments.js'
import {bridgeField} from './bridge.js'

test('FEED 1, Systems FLOW and the governor agree at rounding boundaries, isolation and recovery',()=>{
 const s={order:readOrder(),pose:{},mode:'walk',zone:'deck',position:[0,-1.2,48],
   seat:{id:'systems'},environment:'earth',eva:{suit:0,pressure:101,phase:'idle'}}
 const sys=systems(s)
 sys.configure('earth')
 const {command,tick,os}=createSCS(s,[],sys)
 const set=id=>{assert.equal(command(id),'',id);sys.tick(0);tick(0)}
 for(let i=0;i<3;i++)set('bridge:systems.right.FLOW:-1')
 for(const id of beds)if(id!=='B1S')set('feed:'+id)
 const old=globalThis.document,labels=[]
 const ctx=new Proxy({
   measureText:text=>({width:String(text).length*15}),
   setTransform(){labels.length=0},
   fillText(text,x,y){labels.push([String(text),x,y])}
 },{get:(o,k)=>o[k]??(()=>{})})
 globalThis.document={createElement:()=>({getContext:()=>ctx})}
 let tex
 try{
   tex=instrument('FEED 1','serviceDeck',s)
   function check(stage){
     tex.updateWatch(s)
     const version=tex.version
     tex.updateWatch(s)
     assert.equal(tex.version,version,'no redundant upload')
     const at=(x,y)=>labels.filter(([,u,v])=>x===u&&y===v).map(([value])=>value)
     const flow=bridgeField(s,'systems','FLOW')
     assert.ok(flow.startsWith('Bed B1 · '),flow)
     let isolated=0
     for(const [side,x] of [['P',160],['S',672]]){
       const id='B1'+side,stock=os.stock[id],open=os.feeds[id]
       assert.ok(flow.includes(side+' '+stock.toFixed(2)+' t '+(open?'open':'closed')),flow)
       assert.deepEqual(at(x,130),[stock.toFixed(2)],stage+' '+id+' tonnes vs '+flow)
       assert.deepEqual(at(x,164),[(100*stock/fullStock[id]).toFixed(1)],stage+' '+id+' level')
       const graphite=stock*.51/.999118
       assert.deepEqual(at(x,192),[graphite.toFixed(2)],stage+' '+id+' graphite')
       assert.deepEqual(at(x,220),[(stock-graphite).toFixed(2)],stage+' '+id+' water')
       assert.deepEqual(at(x,310),[open?'OPEN':'SHUT'])
       const rate=open&&stock>0&&os.beds?os.drive.flow/os.beds:0
       assert.deepEqual(at(x,350),[rate.toFixed(2)],stage+' '+id+' delivered flow')
       if(!open)isolated+=stock
     }
     assert.deepEqual(at(1042,125),[(os.stock.B1P+os.stock.B1S).toFixed(2)+' t'],stage+' pair')
     assert.deepEqual(at(1042,236),isolated?[isolated.toFixed(2)+' t']:[],stage+' isolated')
     const pair=os.stock.B1P+os.stock.B1S,carbon=pair*.51/.999118
     assert.deepEqual(at(850,173),[carbon.toFixed(2)],stage+' pair graphite')
     assert.deepEqual(at(1042,173),[(pair-carbon).toFixed(2)],stage+' pair water')
     assert.deepEqual(at(1042,206),[(pair-isolated).toFixed(2)+' t'],stage+' connected')
     assert.deepEqual(at(1042,274),[os.propellant.toFixed(1)+' t'],stage+' ship tonnes')
     assert.deepEqual(at(818,391),[beds.filter(id=>os.feeds[id]).length+' / 14'],stage+' open valves')
     assert.deepEqual(at(818,412),[os.drive.flow.toFixed(2)+' kg/s'],stage+' ship flow')
     assert.deepEqual(at(452,415),[os.drive.flow.toFixed(2)],stage+' B1 only')
     assert.ok(flow.endsWith(os.drive.flow.toFixed(2)+' kg/s'),flow)
   }
   check('isolated port')
   const initial={...os.stock}
   set('thrust:5')
   assert.equal(os.drive.thrust,40)
   for(let i=1;i<=11;i++)tick(.1)
   assert.equal(os.stock.B1S.toFixed(2),'76.30')
   check('1.1 s')
   for(let i=12;i<=240;i++){tick(.1);check(i/10+' s')}
   for(const id of beds)if(id!=='B1S')assert.equal(os.stock[id],initial[id])
   set('feed:B1S')
   assert.equal(os.drive.setting,0)
   assert.match(os.trip,/feed/i)
   check('both isolated')
   set('ack');set('feed:B1S')
   assert.equal(os.drive.thrust,0)
   check('starboard restored')
   set('feed:B1P')
   check('both open')
 }finally{
   tex?.dispose()
   if(old===undefined)delete globalThis.document
   else globalThis.document=old
 }
})
