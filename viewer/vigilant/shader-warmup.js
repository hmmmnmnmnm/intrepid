import {Mesh,Scene,WebGLRenderTarget} from 'three'

// Most of the interior uses the same handful of costly deck finishes. One
// real material per variant keeps the program in Three's normal cache.
function deckFinishes(meshes){
  const variants=new Map()
  for(const mesh of meshes){
    const m=mesh.material
    if(mesh.userData.info?.layer!=='inside'||!m?.isMeshStandardMaterial||
       m.transparent||m.map||m.normalMap||mesh.isInstancedMesh||mesh.isSkinnedMesh)continue
    const finish=m.customProgramCacheKey()
    if(!finish.startsWith('escort-strip'))continue
    const key=[finish,m.side,m.vertexColors&&mesh.geometry.attributes.color?.itemSize].join('/')
    if(!variants.has(key))variants.set(key,mesh)
    if(variants.size===14)break
  }
  return [...variants.values()]
}

// Schedule once after the first exterior paint. compileAsync still visits
// every submitted mesh synchronously, including hidden ones. Submit a pair
// per idle slot and wait for the driver before starting another pair.
export function warmCabinShaders(renderer,scene,camera,meshes,state,useOptics,openPlane){
  let task,queue,probe,target,stopped=false,slots=24
  function stop(){
    if(stopped)return
    stopped=true
    if(task!==undefined)cancelIdleCallback(task)
    target?.dispose()
    queue=probe=target=undefined
  }
  if(state.mode!=='orbit'||typeof requestIdleCallback!=='function'||matchMedia('(pointer: coarse)').matches||
     !(navigator.hardwareConcurrency>=4)||navigator.deviceMemory<=4||navigator.connection?.saveData||
     !renderer.extensions.has('KHR_parallel_shader_compile'))return stop
  async function batch(deadline){
    task=undefined
    if(stopped||slots--<=0||document.hidden||state.mode!=='orbit'||state.landed||renderer.getRenderTarget()||
       renderer.localClippingEnabled||renderer.clippingPlanes.length)return stop()
    if(deadline.timeRemaining()<3){task=requestIdleCallback(batch);return}
    try{
      if(!queue){
        queue=deckFinishes(meshes)
        // Match the cabin's light counts without changing the live shadow
        // or its lights. Both environments use the same 256×128 HDR format.
        probe=new Scene()
        probe.environment=scene.environment
        for(const light of scene.children)if(light.isLight){
          const copy=light.clone(false)
          copy.castShadow=false
          probe.add(copy)
        }
        // Any offscreen target selects the linear, untonemapped HDR variant.
        if(useOptics())target=new WebGLRenderTarget(1,1,{depthBuffer:false})
      }
      if(!queue.length||!!target!==useOptics())return stop()
      const pair=queue.splice(0,2).map(m=>new Mesh(m.geometry,m.material))
      probe.add(...pair)
      let ready
      const planes=renderer.clippingPlanes
      try{
        renderer.clippingPlanes=[openPlane]
        if(target)renderer.setRenderTarget(target)
        ready=renderer.compileAsync(probe,camera)
      }finally{
        renderer.clippingPlanes=planes
        if(target)renderer.setRenderTarget(null)
      }
      await ready
      if(stopped||!queue.length)return stop()
      probe.remove(...pair)
      task=requestIdleCallback(batch)
    }catch{stop()} // Optional. Normal rendering always compiles missing variants.
  }
  task=requestIdleCallback(batch)
  return stop
}
