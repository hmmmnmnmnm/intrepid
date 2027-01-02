import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {pickRanges} from './pick-ranges.js'

test('Vigilant click ranges preserve visible hit order, face indices, points and UVs',()=>{
 const parent=new T.Group()
 const sheet=new T.PlaneGeometry(3,2,65,48),steel=new T.MeshBasicMaterial({side:T.DoubleSide})
 const front=new T.Mesh(sheet,steel),back=new T.Mesh(sheet,steel),door=new T.Mesh(new T.BoxGeometry(.3,2,.2),steel)
 front.position.z=1;back.rotation.y=.19;door.position.z=2
 parent.add(front,back,door);parent.updateMatrixWorld()
 const parts=[front,back,door],pick=pickRanges(parts)
 const row=h=>[h.object.uuid,h.distance,h.faceIndex,h.point.toArray(),h.uv.toArray()]
 const compare=(x,y)=>{
   const probe=new T.Raycaster(new T.Vector3(x,y,4),new T.Vector3(0,0,-1))
   const expected=probe.intersectObjects(parts,false).filter(h=>parent.visible&&h.object.visible).map(row)
   const initial={...sheet.drawRange}
   assert.deepEqual(pick(probe).map(row),expected)
   assert.deepEqual(sheet.drawRange,initial)
 }
 for(let i=0;i<=12;i++)compare((i-6)/4,.085)
 door.visible=false;compare(0,.416)
 front.layers.set(2);compare(-1.162,-.003)
 parent.visible=false;compare(0,0)
 parent.visible=true;front.layers.set(0)
 // Same overall bounds, different local runs. Simulate a moved control.
 const p=sheet.attributes.position
 for(let i=0;i<p.count;i++)p.setY(i,-p.getY(i))
 p.needsUpdate=true
 for(const y of [-.832,.214,.892])compare(.081,y)
 // An explicit partial draw must keep its exact authored range.
 sheet.setDrawRange(0,900);compare(.24,-.951)
})

test('a click before idle work is exact and teardown cancels the next slice',t=>{
 let next,token=0,cancelled
 globalThis.requestIdleCallback=fn=>{next=fn;return ++token}
 globalThis.cancelIdleCallback=id=>{cancelled=id}
 t.after(()=>{delete globalThis.requestIdleCallback;delete globalThis.cancelIdleCallback})
 const sheet=new T.Mesh(new T.PlaneGeometry(3,2,65,48))
 const probe=new T.Raycaster(new T.Vector3(.23,.08,4),new T.Vector3(0,0,-1))
 const pick=pickRanges([sheet])
 assert.equal(token,1)
 next({timeRemaining:()=>0})
 assert.equal(token,2)
 assert.deepEqual(pick(probe),probe.intersectObject(sheet))
 pick.dispose()
 assert.equal(cancelled,2)
 const warm=pickRanges([sheet])
 next({timeRemaining:()=>10})
 assert.equal(token,3)
 assert.deepEqual(warm(probe),probe.intersectObject(sheet))
 warm.dispose()
 assert.equal(cancelled,2)
})
