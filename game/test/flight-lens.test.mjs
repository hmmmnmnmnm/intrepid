import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {markHull,plateField} from '../hull.mjs'
import {flightOptics} from '../optics.mjs'
import {satellite} from '../penumbra.mjs'
import {sightlines} from '../visibility.mjs'
import {dressBerth} from '../caldera.mjs'
import {exteriorLayer} from '../../viewer/stage/worlds.js'

const T=createRequire(new URL('../../viewer/package.json',import.meta.url))('three')

test('Exterior shadows follow camera, quality and jump state without leaking across feeds',()=>{
  const state={quality:'balanced',environment:'rings'}
  const profile=flightOptics(state)
  const contact=profile.uniforms.flightContact
  function check(cabin,enabled){
    assert.equal(profile.surfaceDepth(cabin),enabled)
    assert.equal(contact.value,Number(enabled))
  }
  check(0,true)
  check(1,false)
  check(0,true)
  state.quality='fast'
  check(0,false)
  state.quality='high'
  check(0,true)
  state.environment='warp'
  check(0,false)
  state.environment='moon'
  check(0,true)
  assert.equal(flightOptics(state).uniforms.flightContact.value,0)
})

test('The orbital camera lies outside the ice field and sees its illuminated plane',()=>{
  const {giant,ringPole,light}=satellite(T)
  for(const v of [giant.axis,ringPole,light.sun])assert.ok(Math.abs(v.length()-1)<1e-6)
  // The radial lookup covers 1.0 to 2.6 planetary radii.
  assert.ok(giant.radius>0&&giant.radius*2.6<1)
  assert.ok(Math.abs(giant.axis.dot(ringPole))>.04)
  assert.ok(Math.abs(light.sun.dot(ringPole))>.03)
})

test('Fixed and moving plates share a persistent finish while markings and glass stay clean',()=>{
  const root=new T.Group()
  const panel=new T.BoxGeometry()
  const original=function(shader){shader.appliedTo=this}
  const key=()=> 'intrepid-finish'
  function paint(name,defines,transparent=false){
    const material=new T.MeshStandardMaterial({name,transparent})
    material.defines={...material.defines,...defines}
    material.onBeforeCompile=original
    material.customProgramCacheKey=key
    return material
  }
  const airframe={AIRFRAME:1}
  const body=paint('hull.navy',airframe)
  const flap=paint('hull.blue',{...airframe,ARTICULATED:1})
  const keep=[paint('hull.stencil.002',airframe),paint('hull.radome',airframe),
    paint('hull.glass',airframe,true),paint('cabin.wall',{})]
  root.add(new T.Mesh(panel,[body,...keep]),new T.Mesh(panel,body),new T.Mesh(panel,flap))
  const finish=markHull(T,root,{nozzleOffset:11,nozzleWidth:4,nozzleStation:74})
  for(const m of keep)assert.equal(m.onBeforeCompile,original)
  function compile(m){
    assert.notEqual(m.customProgramCacheKey(),key())
    const shader={uniforms:{},fragmentShader:'#include <clearcoat_normal_fragment_begin>'}
    m.onBeforeCompile(shader)
    assert.equal(shader.appliedTo,m)
    assert.deepEqual(shader.uniforms.throatSection.value.toArray(),[11,2,74])
    assert.equal(shader.fragmentShader.match(/uniform sampler2D serviceFilm/g)?.length,1)
    return shader.uniforms.serviceFilm.value
  }
  const sheet=compile(body)
  assert.equal(compile(flap),sheet)
  assert.equal(sheet.wrapS,T.RepeatWrapping)
  assert.equal(sheet.generateMipmaps,true)
  assert.deepEqual(sheet.image.data,plateField(),'the same vessel keeps its wear after a reload')
  let disposals=0
  sheet.addEventListener('dispose',()=>disposals++)
  finish.dispose()
  assert.equal(disposals,1)
  for(const m of [body,flap,...keep]){
    assert.equal(m.customProgramCacheKey,key)
    assert.equal(m.onBeforeCompile,original)
    m.dispose()
  }
  panel.dispose()
})

test('The suit culls only the fixed shell behind the wearer and restores every camera pass',()=>{
  const ship=new T.Group()
  const area=name=>{const o=new T.Group();o.name=name;ship.add(o);return o}
  const shell=area('shell'),wing=area('wing'),ramp=area('ramp')
  const meta={groups:{shell:'Airframe / Hull',wing:'Airframe / Ventral',ramp:'Airframe / Swing ramp'},
    bounds:{shell:[[-23,-3,-2.2],[23,15,86]],wing:[[-3,-1,50],[3,1,80]],ramp:[[-3,-5,76],[3,0,86]]}}
  const state={mode:'orbit',zone:'apron',gates:[],gateIndex:{}}
  const rig=sightlines(T,ship,meta,state,new T.Group(),new T.Group())
  const cam=new T.PerspectiveCamera(75,16/9,.05,62000)
  cam.position.set(0,1.68,-6)
  cam.updateMatrixWorld()
  wing.visible=false
  rig.before(cam,false)
  assert.equal(shell.visible,false)
  assert.equal(ramp.visible,true,'the animated part is outside the static bounds')
  rig.after()
  assert.equal(shell.visible,true)
  assert.equal(wing.visible,false,'a hidden component stays hidden')
  rig.before(cam,true)
  assert.equal(shell.visible,true,'the shell still casts a shadow')
  rig.after()
  cam.layers.set(exteriorLayer)
  rig.before(cam,false)
  assert.equal(shell.visible,true,'the pilot feed has its own transform')
  rig.after()
  cam.layers.set(0)
  cam.rotateY(Math.PI)
  cam.updateMatrixWorld()
  rig.before(cam,false)
  assert.equal(shell.visible,true,'looking back at the lift')
  rig.dispose()
})

test('Caldera fits the handling lane and retires its own materials, clock and instances',()=>{
  const berth=new T.Group(),structure=new T.Group(),grain={value:new T.Texture()}
  const pad=new T.Mesh(new T.PlaneGeometry(430,430),new T.MeshStandardMaterial())
  const old=pad.material.onBeforeCompile
  const wall=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({name:'iron'}))
  structure.add(wall)
  berth.add(pad,structure)
  const yard=dressBerth(T,structure,exteriorLayer,grain)
  const batches=berth.children.filter(o=>o.isInstancedMesh)
  assert.equal(batches.length,4)
  const matrix=new T.Matrix4(),box=new T.Box3(),lane=new T.Box3(new T.Vector3(-26,-5,-12),new T.Vector3(26,18,102))
  let triangles=0,disposed=0
  for(const mesh of batches){
    mesh.addEventListener('dispose',()=>disposed++)
    assert.ok(mesh.count>0&&mesh.layers.isEnabled(exteriorLayer))
    triangles+=mesh.count*mesh.geometry.index.count/3
    mesh.geometry.computeBoundingBox()
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix)
      assert.ok(!box.copy(mesh.geometry.boundingBox).applyMatrix4(matrix).intersectsBox(lane),mesh.name)
    }
  }
  assert.ok(triangles<60000,'the whole pressure farm fits inside the scenery budget')
  const vapour=berth.getObjectByName('Caldera / Relief stacks')
  yard.advance(.125)
  assert.equal(vapour.material.uniforms.clock.value,.125)
  assert.equal(vapour.material.uniforms.grain,grain)
  const shader={uniforms:{},fragmentShader:'#include <lights_physical_fragment>\n#include <fog_fragment>'}
  pad.material.onBeforeCompile(shader)
  assert.equal(shader.uniforms.gritMap,grain)
  assert.match(shader.fragmentShader,/shiftMist\(ray,gritMap\)/)
  yard.dispose()
  assert.equal(disposed,batches.length)
  assert.equal(pad.material.onBeforeCompile,old)
  assert.deepEqual(berth.children,[pad,structure])
  for(const object of [wall,pad]){object.material.dispose();object.geometry.dispose()}
  grain.value.dispose()
})
