// Build-time only. The arrangement is measured anew after every refit.
// Repeated parts, including the common subset of both qualities, share one
// dictionary. No geometry buffer or texture is embedded in the schedule.
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'meshoptimizer/decoder'
import spec from './ship.json' with {type:'json'}
import {fitHardpoints} from './hardpoints.js'

export async function hardpointSchedule(bytes){
 const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
   .register(()=>({name:'geometryOnly',loadTexture:async()=>null}))
   .parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
 const parts=[],ids=new Map()
 const survey=coarse=>{
   const kits=[]
   const {mounts,pads,gear}=fitHardpoints(scene,spec,null,{coarse,kits})
   if(gear||!pads||!kits.length||Object.values(mounts).some(left=>left.length))
     throw Error('Incomplete hardpoint fit '+JSON.stringify({mounts,pads,gear}))
   for(const [,,,,,ops] of kits)for(let i=0;i<ops.length;i++){
     const key=JSON.stringify(ops[i])
     if(!ids.has(key)){ids.set(key,parts.length);parts.push(ops[i])}
     ops[i]=ids.get(key)
   }
   return {mounts,pads,kits}
 }
 return {desktop:survey(false),touch:survey(true),parts}
}
