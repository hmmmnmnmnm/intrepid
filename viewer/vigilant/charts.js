// Independent, versioned local plates. Serving a view needs only its own maps.
// The file-based build supplies the same bytes from the local model script.
import {Texture} from 'three'

export async function plate(file,width,small){
  let blob
  if(location.protocol==='file:'){
    const encoded=globalThis.VIGILANT_MAPS[file]
    const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(encoded):
      Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))
    blob=new Blob([bytes],{type:'image/jpeg'})
  }else{
    const response=await fetch(file+'?v='+__CHARTS__[file])
    if(!response.ok)throw Error('Failed to load '+file)
    blob=await response.blob()
  }
  return createImageBitmap(blob,{imageOrientation:'none',colorSpaceConversion:'none',
    ...(small?{resizeWidth:Math.floor(width/2),resizeQuality:'high'}:{})})
}

export function mapped(image,small){
  const t=new Texture(image)
  t.flipY=false
  t.anisotropy=small?2:4
  t.needsUpdate=true
  t.addEventListener('dispose',()=>image.close())
  return t
}

// All tiles have to refer to the same pass. Never mix a previous scene
// with a half-fetched one, including after a rapid location change.
export async function together(parts){
  const result=await Promise.allSettled(parts)
  if(result.every(p=>p.status==='fulfilled'))return result.map(p=>p.value)
  for(const p of result)p.value?.close()
  throw result.find(p=>p.status==='rejected').reason
}
