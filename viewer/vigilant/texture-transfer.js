import {DataArrayTexture,DataTexture,Data3DTexture} from 'three'

// Only CPU-generated data maps cross the worker boundary. Transfer the image
// buffer directly and recreate Three's bookkeeping in the rendering thread.
export function packMap(map){
  const {image,name,mapping,type,format,internalFormat,colorSpace,wrapS,wrapT,wrapR,magFilter,minFilter,
    generateMipmaps,anisotropy,flipY,unpackAlignment}=map
  return {image,array:!!map.isDataArrayTexture,settings:{
    name,mapping,type,format,internalFormat,colorSpace,wrapS,wrapT,wrapR,magFilter,minFilter,
    generateMipmaps,anisotropy,flipY,unpackAlignment
  }}
}

export function restoreMap({image:{data,width,height,depth},array,settings}){
  const map=array?new DataArrayTexture(data,width,height,depth):
    depth?new Data3DTexture(data,width,height,depth):new DataTexture(data,width,height)
  Object.assign(map,settings)
  map.needsUpdate=true
  return map
}
