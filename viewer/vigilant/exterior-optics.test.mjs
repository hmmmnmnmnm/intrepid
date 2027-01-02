import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DirectionalLight} from 'three'
import {fitShadows} from './exterior-optics.js'

test('formation uses the original two-ship shadow map after any Vigilant lens',()=>{
 const {shadow}=new DirectionalLight()
 let releases=0
 const targets=()=>{shadow.map={dispose(){releases++}}}
 fitShadows(shadow,true,false)
 assert.deepEqual(shadow.mapSize.toArray(),[4096,4096])
 assert.ok(shadow.normalBias>114/4096)
 targets()
 fitShadows(shadow,true,false)
 assert.equal(releases,0)
 fitShadows(shadow,true,true)
 assert.equal(releases,1)
 assert.equal(shadow.map,null)
 assert.deepEqual(shadow.mapSize.toArray(),[2048,2048])
 assert.deepEqual([shadow.normalBias,shadow.bias,shadow.radius],[.012,-.00004,1])
 targets()
 fitShadows(shadow,false,false)
 assert.equal(releases,1)
 assert.ok(shadow.normalBias>114/2048)
 fitShadows(shadow,true,false)
 assert.equal(releases,2)
})
