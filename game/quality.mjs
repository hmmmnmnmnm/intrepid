// The game can ask the shared renderer for fewer pixels without changing
// the measurements of the HUD, pointer picking or the existing ship viewer.
const presets=['balanced','high','fast']
export const qualityOf=value=>presets.includes(value)?value:presets[0]
export const nextQuality=value=>presets[(presets.indexOf(qualityOf(value))+1)%presets.length]
export function sceneRatio(value,w,h,dpr){
  if(value!=='fast')return dpr
  return Math.min(dpr,1,Math.sqrt(1280*720/(Math.max(w,1)*Math.max(h,1))))
}
