import {MirroredRepeatWrapping,SRGBColorSpace} from 'three'
import {plate,together,mapped} from './charts.js'

// North up, WGS 84, centred on 24.173 N 76.438 W. Four quadrants from
// one Sentinel-2A pass on 13 February 2024. No browser readback.
export async function coast(small){
  const tiles=await together(['nw','ne','sw','se'].map(q=>plate('exuma-'+q+'.jpg',2048,small)))
  try{
    const size=tiles[0].width
    const sheet=new OffscreenCanvas(2*size,2*size)
    const context=sheet.getContext('2d',{alpha:false})
    tiles.forEach((tile,i)=>context.drawImage(tile,(i%2)*size,(i>>1)*size))
    return mapped(sheet.transferToImageBitmap(),small)
  }finally{for(const tile of tiles)tile.close()}
}

// Reference colours and density only. The distant deck is a fictional
// atmospheric layer. The scale and drift do not model Jupiter's weather.
export async function storm(small){
  const images=await together([plate('voyager-2.jpg',916,small),plate('voyager-1.jpg',915,small)])
  return images.map(frame=>{
    const t=mapped(frame,small)
    t.colorSpace=SRGBColorSpace
    t.wrapS=t.wrapT=MirroredRepeatWrapping
    return t
  })
}
