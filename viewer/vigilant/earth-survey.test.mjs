import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Texture,Vector3} from 'three'
import {bodies,passes,worlds} from './worlds.js'
import {makeCosmos} from './cosmos.js'

test('Daylight survey covers the whole visible cap but never replaces dusk or far Earth',()=>{
 const {axis,radius}=bodies.earth
 const convert=passes.earth.frame.clone().transpose()
 const centre=axis.clone().negate()
 const east=new Vector3(0,0,-1).cross(axis).normalize()
 const degrees=n=>{
   const g=n.applyMatrix3(convert)
   return [Math.atan2(g.y,g.x)*180/Math.PI,Math.asin(g.z)*180/Math.PI]
 }
 const [lon,lat]=degrees(centre.clone())
 assert.ok(Math.abs(lon+76)<1e-8&&Math.abs(lat-24.5)<1e-8)
 for(let n=0;n<720;n++){
   const radial=east.clone().applyAxisAngle(centre,n*Math.PI/360)
   const [x,y]=degrees(centre.clone().multiplyScalar(radius).addScaledVector(radial,Math.sqrt(1-radius**2)))
   assert.ok(x>-103&&x< -49&&y>1&&y<48,[x,y])
 }
 const scene=new Scene(),sky=makeCosmos(scene,new Texture(),worlds.earth.sun.clone())
 const uniforms=scene.getObjectByName('Orbital sky').material.uniforms
 const update=name=>sky.update(new Vector3(),false,false,name)
 update('earth')
 assert.equal(uniforms.dusk.value,false)
 assert.equal(uniforms.globe.value,passes.earth.frame)
 update('dock')
 assert.equal(uniforms.dusk.value,true)
 assert.equal(uniforms.globe.value,passes.dock.frame)
 update('moon')
 assert.notEqual(uniforms.globe.value,passes.dock.frame)
 assert.notEqual(uniforms.globe.value,passes.earth.frame)
 sky.dispose()
})

import {regions} from './regions.js'
import {together} from './charts.js'

test('the Nile survey covers the full docking limb and leaves room for filtering',()=>{
 const {axis,radius}=bodies.dusk,convert=passes.dock.frame.clone().transpose()
 const centre=axis.clone().negate(),east=new Vector3(0,0,-1).cross(axis).normalize()
 for(let n=0;n<720;n++){
   const radial=east.clone().applyAxisAngle(centre,n*Math.PI/360)
   const g=centre.clone().multiplyScalar(radius).addScaledVector(radial,Math.sqrt(1-radius**2)).applyMatrix3(convert)
   const x=Math.atan2(g.y,g.x)*180/Math.PI,y=Math.asin(g.z)*180/Math.PI
   assert.ok(Math.abs(x-30.5)<25&&Math.abs(y-27.5)<22.01,[x,y])
 }
})

test('one survey at a time, including racing and interrupted location changes',async()=>{
 const u={hasSurvey:{value:false},nearPass:{value:null},widePass:{value:null}}
 const pending=[],requested=[]
 let released=0,refreshes=0
 const cache=regions(u,false,()=>refreshes++,async name=>{
   requested.push(name)
   return new Promise(done=>pending.push(()=>done(['wide','near'].map(id=>{
     const t=new Texture()
     t.name=name+' '+id
     t.addEventListener('dispose',()=>released++)
     return t
   }))))
 })
 const finish=async index=>{pending[index]();await new Promise(r=>setImmediate(r))}
 cache.select('earth')
 cache.select('dock')
 cache.select('dock')
 await finish(1)
 assert.equal(u.nearPass.value.name,'dock near')
 assert.equal(u.widePass.value.name,'dock wide')
 assert.equal(u.hasSurvey.value,true)
 await finish(0)
 assert.equal(released,2)
 assert.equal(u.nearPass.value.name,'dock near')
 cache.select('moon')
 assert.equal(u.hasSurvey.value,false)
 assert.equal(u.widePass.value,null)
 cache.select('dock')
 assert.equal(u.nearPass.value.name,'dock near')
 assert.equal(refreshes,2)
 cache.select('earth')
 assert.equal(released,4)
 assert.equal(u.hasSurvey.value,false)
 assert.equal(u.nearPass.value,null)
 cache.dispose()
 cache.select('dock')
 await finish(2)
 assert.equal(released,6)
 assert.deepEqual(requested,['earth','dock','earth'])
 assert.equal(u.hasSurvey.value,false)
 assert.equal(refreshes,2)
})

test('an incomplete tile set is never installed and every decoded image is closed',async()=>{
 let closed=0
 const tile=()=>Promise.resolve({close:()=>closed++})
 await assert.rejects(together([tile(),Promise.reject(Error('bad map')),tile()]),/bad map/)
 assert.equal(closed,2)
})

import {Matrix3,Quaternion} from 'three'
import {createTrajectory} from './trajectory.js'

test('high orbit exposes the global map and both feeds keep the planet frame',()=>{
 const scene=new Scene(),track=createTrajectory(),origin=new Vector3()
 const sky=makeCosmos(scene,new Texture(),worlds.earth.sun.clone(),new Matrix3(),track)
 const mesh=scene.getObjectByName('Orbital sky')
 try{
   track.setLocation('earth',true)
   const before=track.frame.clone()
   track.advance(90,0,new Quaternion())
   assert.ok(!track.frame.equals(before))
   for(const feed of [false,true]){
     sky.update(origin,false,false,'earth',0,true,feed)
     const u=mesh.material.uniforms
     assert.equal(u.globe.value,track.frame)
     assert.equal(u.groundAxes.value,track.groundAxes)
     assert.equal(u.planetRadius.value,track.primary.radius)
     assert.ok(Math.acos(u.planetRadius.value)*180/Math.PI>27)
     assert.equal(u.detail.value,feed?0:2)
   }
   track.setLocation('dock')
   sky.update(origin,false,false,'dock')
   const u=mesh.material.uniforms
   assert.equal(u.dusk.value,true)
   assert.ok(u.globe.value.equals(passes.dock.frame))
 }finally{sky.dispose()}
})
