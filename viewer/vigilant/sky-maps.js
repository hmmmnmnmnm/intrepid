import {restoreMap} from './texture-transfer.js'
import {samples} from './lunar-heights.js'
import {makeRegolith} from './lunar-survey.js'
import {ringProfile as makeRings} from './ring-profile.js'
import {makeVapour} from '../stage/vapour.js'
import {makeBadlands} from '../stage/rocky.js'
import {nightLights} from './orbit.js'
import {paintReflection} from './planet-light.js'
import {worlds} from './worlds.js'

// The same seeded generators run in either thread. Keep the texels on the
// CPU until first use, when the sky or its bridge feed needs that sampler.
export const generators={
  vapour:makeVapour,regolith:makeRegolith,badlands:makeBadlands,cities:nightLights,divisions:makeRings,
  // Painted HDR panoramas are independent of the pilot's current attitude.
  // Retain the same map orientation and let world-light apply the live bank.
  ...Object.fromEntries(Object.keys(worlds).map(id=>['mirror/'+id,()=>paintReflection(id)]))
}

export function skyMaps(grain,coarse,source=typeof __VIGILANT_SKY_WORKER__==='undefined'?'':__VIGILANT_SKY_WORKER__){
  const ready=new Map(),claimed=new Set()
  let worker,url,timer
  function stop(){
    clearTimeout(timer)
    worker?.terminate()
    if(url)URL.revokeObjectURL(url)
    worker=url=null
  }
  // Share the lunar survey with the worker during the hull download.
  // Small devices compute the requested maps on demand.
  const device=globalThis.navigator
  if(source&&!coarse&&typeof Worker==='function'&&device?.hardwareConcurrency>=4&&
      !(device.deviceMemory<=4)&&!device.connection?.saveData){
    try{
      const parts=Array.isArray(source)?[source[0],samples,source[1]]:[source]
      url=URL.createObjectURL(new Blob(parts,{type:'text/javascript'}))
      worker=new Worker(url)
      worker.onerror=event=>{event.preventDefault();stop()}
      worker.onmessageerror=stop
      worker.onmessage=({data})=>{
        if(!worker)return
        if(!data)return stop()
        if(!claimed.has(data.key))ready.set(data.key,data)
      }
      timer=setTimeout(stop,8000)
      // Copy just the small shared grain tile. The ship still uses it.
      worker.postMessage(grain.image.data)
    }catch{stop()} // Workers or blob URLs may be blocked in a local copy.
  }
  return {
    take(key){
      claimed.add(key)
      const packet=ready.get(key)
      if(!packet)return generators[key](grain)
      ready.delete(key)
      return restoreMap(packet)
    },
    dispose(){stop();ready.clear()}
  }
}
