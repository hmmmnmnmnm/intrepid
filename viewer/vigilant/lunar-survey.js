import {DataTexture,LinearFilter,LinearMipmapLinearFilter,RepeatWrapping} from 'three'
import {width,height,samples} from './lunar-heights.js'

// SLDEM2015. Each symbol is a zig-zag signed difference of east-west
// differences, unary below 12 or twelve zeros and a 12-bit literal.
function elevations(){
  let bytes
  if(Uint8Array.fromBase64)bytes=Uint8Array.fromBase64(samples)
  else{
    const raw=atob(samples)
    bytes=new Uint8Array(raw.length)
    for(let i=0;i<raw.length;++i)bytes[i]=raw.charCodeAt(i)
  }
  const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  const z=new Int16Array(width*height)
  for(let y=0,i=0,bit=0;y<height;++y){
    let h=0
    for(let x=0;x<width;++x,++i){
      const word=data.getUint32(bit>>3)<<(bit&7)
      const zeros=Math.clz32(word)
      const v=zeros<12?zeros:(word>>>8)&4095
      bit+=zeros<12?zeros+1:24
      h+=(v>>1)^-(v&1)
      z[i]=h+(y?z[i-width]:0)
    }
  }
  return z
}

// Row by row, keep only the sunward ridges on the upper convex hull.
// The last visible ridge gives this sample's horizon for any solar height.
// Measure slopes in metres and subtract the Moon's curvature before scanning.
export function makeRegolith(){
  const z=elevations(), dx=58.4130545,dy=59.2252938,bend=dx/1737400
  const overlap=128,w=width-overlap,h=height-overlap
  const ridge=new Float64Array(width), hull=new Uint16Array(width)
  const row=new Uint8ClampedArray(4*width),field=new Uint8ClampedArray(4*w*h)
  for(let y=0;y<height;++y){
    let count=0
    for(let x=0,i=y*width;x<width;++x,++i){
      const altitude=z[i]*2
      const level=ridge[x]=altitude/dx-.5*bend*x*x
      while(count>=2){
        const a=hull[count-1],b=hull[count-2]
        if((ridge[a]-level)*(x-b)>(ridge[b]-level)*(x-a))break
        --count
      }
      const top=count?hull[count-1]:0
      const horizon=x?(ridge[top]-level)/(x-top)-bend*x:0
      hull[count++]=x
      // Horizontal normal components, elevation, tangent of horizon angle.
      // Elevations use 2 m units so the central difference already includes 1/2.
      row[4*x]=128+127*(z[x?i-1:i]-z[x<width-1?i+1:i])/dx
      row[4*x+1]=128+127*(z[y?i-width:i]-z[y<height-1?i+width:i])/dy
      row[4*x+2]=128+(altitude+1600)*.045
      row[4*x+3]=255*horizon
    }
    // Feather the derived fields at the two joins. Blending the original
    // elevations first would introduce artificial slopes across each seam.
    for(let i=0;i<4*overlap;++i)
      row[i]+=(row[4*w+i]-row[i])*(1.-(i>>2)/overlap)
    if(y<h)field.set(row.subarray(0,4*w),4*w*y)
    else for(let i=0,j=4*w*(y-h);i<4*w;++i,++j)
      field[j]+=(row[i]-field[j])*(1.-(y-h)/overlap)
  }
  const map=new DataTexture(new Uint8Array(field.buffer),w,h)
  map.name='Vigilant / SLDEM2015 lunar slopes and horizon'
  map.wrapS=map.wrapT=RepeatWrapping
  map.minFilter=LinearMipmapLinearFilter
  map.magFilter=LinearFilter
  map.anisotropy=4
  map.generateMipmaps=map.needsUpdate=true
  return map
}
