import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fitHardpoints} from './hardpoints.js'
import {Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import spec from './ship.json' with {type:'json'}

test('landing gear clears the lower R2 and B6 mounts at any rotation without the interlock',async()=>{
  const data=readFileSync(new URL('../../docs/viewer/vigilant/Vigilant.glb',import.meta.url))
  const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .register(()=>({name:'geometryOnly',loadTexture:async()=>null}))
    .parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
  scene.updateMatrixWorld(true)
  assert.deepEqual(scene.children.map(n=>n.name).sort(),Object.keys(spec.groups).sort())
  // Fit the same hardware that the viewer puts on the moving carriers.
  // Include every fitting in the all-angle gear clearance proof below.
  const fit=fitHardpoints(scene,spec)
  assert.equal(fitHardpoints(scene,spec),fit)
  assert.equal(Object.keys(fit.mounts).length,16)
  for(const [id,skips] of Object.entries(fit.mounts))assert.deepEqual(skips,[],id)
  assert.equal(fit.pads,14*2*spec.feet.length)
  const batches=new Map(),materials=new Set()
  let triangles=0
  for(const group of scene.children){
    const tag=spec.groups[group.name]
    const added=group.children.filter(m=>m.isMesh&&m.name.startsWith('Hardpoint / '))
    const expected=tag.mount?(tag.move.length===1||tag.mount.startsWith('R')):
      tag.gate==='gear'?Math.abs(tag.move[0][3]+4.8)<.01:null
    if(expected!==null)assert.equal(added.length,Number(expected),group.name)
    assert.ok(added.length<=1,group.name)
    for(const m of added){
      assert.equal(m.userData.passive,true)
      assert.equal(m.matrixAutoUpdate,false)
      const g=m.geometry
      assert.ok(g.boundingSphere.radius>0&&Number.isFinite(g.boundingSphere.radius))
      assert.ok(!g.boundingBox.isEmpty())
      for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite),group.name)
      for(const i of g.index.array)if(i>=g.attributes.position.count)assert.fail(group.name+' index out of range')
      assert.ok(m.matrixWorld.elements.every((v,i)=>Math.abs(v-scene.matrixWorld.elements[i])<1e-6))
      batches.set(group.name,m)
      triangles+=g.index.count/3
      materials.add(m.material)
    }
  }
  assert.equal(batches.size,fit.meshes)
  assert.equal(materials.size,1)
  assert.equal(triangles,fit.triangles)
  assert.ok(triangles>0&&triangles<300000)
  const [material]=materials
  assert.equal(material.roughnessMap,material.metalnessMap)
  let releases=0
  material.roughnessMap.addEventListener('dispose',()=>releases++)
  fit.dispose()
  assert.equal(releases,1)
  const groups=gate=>scene.children.filter(n=>spec.groups[n.name].gate===gate)
  const moves=n=>spec.groups[n.name].move
  const point=new Vector3()
  function meshes(node,visit){
    let count=0
    node.traverse(m=>{
      if(!m.isMesh)return
      const {attributes:{position},index}=m.geometry
      assert.ok(position.count>0)
      visit(position.count,i=>point.fromBufferAttribute(position,i).applyMatrix4(m.matrixWorld),index)
      count++
    })
    assert.ok(count,node.name)
  }

  // Train and elevation share a pivot, so all rotations preserve vertex radii.
  const mounts=['R2P','R2S','B6P','B6S'].map(id=>{
    const pivot=new Vector3(...spec.hull.find(f=>f.id===id).p)
    const parts=groups('battery').filter(n=>moves(n).some(k=>pivot.equals(new Vector3().fromArray(k,9))))
    assert.deepEqual(parts.map(n=>moves(n).length).sort(),[1,2],id)
    let radius=0
    for(const n of parts){
      for(const k of moves(n)){
        assert.deepEqual(k.slice(2,5),[0,0,0])
        assert.deepEqual(k.slice(9),pivot.toArray())
      }
      meshes(n,(count,vertex)=>{
        for(let i=0;i<count;i++)radius=Math.max(radius,vertex(i).distanceTo(pivot))
      })
    }
    return {id,pivot,radius}
  })

  // Gear travels vertically. Each triangle keeps its horizontal bounds
  // throughout extension and retraction, even when a command reverses.
  const stages=groups('gear')
  assert.equal(stages.length,7)
  for(const n of stages){
    assert.equal(moves(n).length,1)
    const [k]=moves(n)
    assert.ok(k.length===5&&k[2]===0&&k[3]<0&&k[4]===0)
    meshes(n,(count,vertex,index)=>{
      const vertices=Array.from({length:count},(_,i)=>vertex(i).clone())
      assert.ok(index.count>0&&index.count%3===0)
      for(let i=0;i<index.count;i+=3){
        const a=vertices[index.getX(i)],b=vertices[index.getX(i+1)],c=vertices[index.getX(i+2)]
        const x0=Math.min(a.x,b.x,c.x),x1=Math.max(a.x,b.x,c.x)
        const z0=Math.min(a.z,b.z,c.z),z1=Math.max(a.z,b.z,c.z)
        for(const {id,pivot:{x,z},radius} of mounts){
          const gap=Math.hypot(Math.max(0,x0-x,x-x1),Math.max(0,z0-z,z-z1))-radius
          assert.ok(gap>=.1,`${n.name} triangle ${i/3} lacks 100 mm clearance from ${id}`)
        }
      }
    })
  }
})
