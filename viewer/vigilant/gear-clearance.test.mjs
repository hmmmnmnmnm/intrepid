import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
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
