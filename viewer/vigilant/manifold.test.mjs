import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Group,PerspectiveCamera} from 'three'
import spec from './ship.json' with {type:'json'}
import {createSCS} from './scs.js'
import {readOrder} from './orders.js'
import {systems} from './systems.js'
import {mountManifold} from './manifold.js'

test('Every feed command changes the right pair of line indicators, including both B5 repeaters',()=>{
 const hull=new Group(),root=new Group(),camera=new PerspectiveCamera()
 root.name=Object.keys(spec.groups).find(id=>{
   const t=spec.groups[id]
   return t.system==='serviceDeck'&&!t.gate&&!t.screen&&!t.plug&&!t.cartridge
 })
 hull.add(root)
 const s={order:readOrder(),environment:'earth',mode:'walk',zone:'service',pose:{},position:[0,0,47.5]}
 const sys=systems(s)
 sys.configure('earth')
 const {os,command,tick}=createSCS(s,[],sys)
 const update=mountManifold(hull,spec)
 assert.equal(root.children.length,16)
 const cases=root.children.map(g=>({id:g.name.split(' / ')[1],lcd:g.children.find(o=>o.material.name==='Maintenance LCD')}))
 assert.equal(new Set(cases.map(c=>c.id)).size,14)
 for(const id of Object.keys(os.feeds)){
   assert.equal(cases.filter(c=>c.id===id).length,id.startsWith('B5')?2:1)
   for(const expected of [false,true]){
     assert.equal(command('feed:'+id),'')
     sys.tick(0);tick(0);update(camera,s)
     for(const c of cases){
       const uv=c.lcd.geometry.attributes.uv
       const upper=uv.getY(0)===1&&uv.getY(2)===.5
       assert.equal(upper,c.id===id?expected:true,c.id+' on '+id)
       assert.equal(upper,os.feeds[c.id])
     }
   }
 }
 update.dispose()
})
