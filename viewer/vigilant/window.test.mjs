import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PerspectiveCamera,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {bowWindow} from './window.js'
import spec from './ship.json' with {type:'json'}

test('the curved bow window transmits each observer’s own rays at all six stations',async()=>{
  const data=readFileSync(new URL('../../docs/viewer/vigilant/Vigilant.glb',import.meta.url))
  const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .register(()=>({name:'geometryOnly',loadTexture:async()=>null}))
    .parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
  const panel=scene.children.find(n=>spec.groups[n.name].screen==='forward')
  let glass
  panel.traverse(m=>{if(m.isMesh)glass=m})
  const window=bowWindow(glass)
  const position=glass.geometry.attributes.position
  const wall=Array.from({length:position.count},(_,i)=>new Vector3()
    .fromBufferAttribute(position,i).applyMatrix4(glass.matrixWorld))
  const seats=spec.seats.filter(s=>['pilot','navigation','captain','systems','operations','sensor'].includes(s.id))
  assert.equal(seats.length,6)
  const view=new PerspectiveCamera(76,16/9,.025,4200)
  let translation
  function check(eye,target){
    view.position.fromArray(eye)
    view.lookAt(...target)
    assert.ok(window.moved(view))
    window.aim(view)
    const exterior=window.camera
    exterior.updateMatrixWorld()
    // The scene beyond the glass is stationary in the ship's frame.
    // Lens translation must equal eye translation, including height.
    const delta=exterior.position.clone().sub(view.position)
    translation??=delta
    assert.ok(delta.distanceTo(translation)<1e-7)
    let covered=0
    for(const point of wall){
      const ray=point.clone().sub(view.position)
      const uv=ray.clone().applyMatrix4(window.projection.value)
      if(Math.abs(uv.x)>1.00001||Math.abs(uv.y)>1.00001)continue
      covered++
      const direction=uv.unproject(exterior).sub(exterior.position).normalize()
      assert.ok(direction.distanceTo(ray.normalize())<1e-7)
    }
    return covered
  }
  for(const {id,eye,target} of seats){
    assert.equal(check(eye,target),wall.length,id)
    view.rotateY(.3)
    assert.ok(!window.moved(view),'a head turn leaves the full window in register')
  }
  // Walk up close enough that the display wraps past the viewport.
  const centre=new Vector3()
  for(const p of wall)centre.add(p)
  centre.divideScalar(wall.length)
  assert.ok(check([centre.x-.2,centre.y,centre.z+.8],centre.toArray())>0)
})
