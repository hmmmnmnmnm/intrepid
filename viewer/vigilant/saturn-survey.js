// Decoded on the first visit to the rings. Longitude repeats, latitude clamps.
// The local maps require no external requests. See RING-SURVEY.md for credits.
import {RepeatWrapping,Texture} from 'three'
import belts from './saturn-belts.jpg'
import shell from './enceladus.jpg'

async function load(data,name,width,small){
  const bitmap=await createImageBitmap(new Blob([data],{type:'image/jpeg'}),{
    imageOrientation:'none',colorSpaceConversion:'none',
    ...(small?{resizeWidth:width/2,resizeQuality:'high'}:{})
  })
  const texture=new Texture(bitmap)
  texture.name=name
  texture.flipY=false
  texture.wrapS=RepeatWrapping
  texture.anisotropy=small?2:4
  texture.needsUpdate=true
  texture.addEventListener('dispose',()=>bitmap.close())
  return texture
}

export async function saturnSurvey(small){
  const maps=await Promise.allSettled([
    load(belts,'Vigilant / Saturn cloud belts',1800,small),
    load(shell,'Vigilant / Enceladus mosaic',1024,small)
  ])
  const failed=maps.find(m=>m.status==='rejected')
  if(!failed)return maps.map(m=>m.value)
  for(const m of maps)m.value?.dispose()
  throw failed.reason
}
