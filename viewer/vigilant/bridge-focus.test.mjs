import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {bridgeControls} from './bridge-layout.js'
import {frameControls} from './bridge-focus.js'

test('desk and armrest closeups clear the HUD and separate adjacent keys',()=>{
 const views=[[320,568],[390,844],[844,390],[1280,720],[1440,810],[2560,1080]]
 for(const [width,height] of views){
   const camera=new PerspectiveCamera(60,width/height,.025,4200)
   camera.rotation.order='YXZ'
   const groups=new Map()
   for(const {id,seat,area,label,point} of bridgeControls){
     const view=label==='TRIGGER'?'trigger':area
     assert.ok(frameControls(camera,seat,view),id)
     const {x,y,z}=new Vector3(...point).project(camera)
     assert.ok(Math.abs(x)<.85&&Math.abs(y)<.5&&Math.abs(z)<1,width+' '+id)
     const key=seat+'.'+view
     if(!groups.has(key))groups.set(key,[])
     const group=groups.get(key)
     for(const p of group){
       const gap=Math.hypot(width*(x-p.x),height*(y-p.y))/2
       assert.ok(gap>=44,width+' '+id+' to '+p.id+' only '+gap+' px')
     }
     group.push({x,y,id})
   }
   assert.equal(groups.size,32)
 }
})

test('unknown closeups leave the seated camera unchanged',()=>{
 const camera=new PerspectiveCamera(70,1.8,.025,4200)
 camera.position.set(1,2,3)
 const before=camera.clone()
 for(const args of [['pilot','voice'],['captain','trigger'],['battleHelm','left'],['captain','']]){
   assert.equal(frameControls(camera,...args),false)
 }
 assert.ok(camera.position.equals(before.position))
 assert.ok(camera.projectionMatrix.equals(before.projectionMatrix))
})
