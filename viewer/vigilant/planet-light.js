import {
  DataTexture,DataUtils,EquirectangularReflectionMapping,HalfFloatType,LinearFilter,LinearSRGBColorSpace,
  RGBAFormat,RepeatWrapping,Vector3
} from 'three'
import {worlds} from './worlds.js'

// What painted plate and bare metal see at each place. Three prefilters the
// small panorama by roughness, so the same picture supplies the soft light a
// planet throws on the keel and the streak it leaves along a polished rod.
// Direct sunlight stays out of it. The key light owns the sun and its shadow.
const width=256,height=128

// A few broad sources keep folds and lips legible in empty space. They belong
// to the sky and turn with it, at a fraction of the strength used indoors.
const cards=[
  // axis, half width and half height as tangents, linear radiance
  [[.60,.41,.69],1.20,.20,[2.2,2.6,3.2]],
  [[-.83,.20,.36],.46,.52,[1.1,1.35,1.75]],
  [[-.20,.62,-.76],.82,.12,[2.6,2.5,2.35]]
].map(([axis,w,h,rgb])=>{
  const front=new Vector3(...axis).normalize()
  const right=new Vector3(front.z,0,-front.x).normalize()
  const up=new Vector3().crossVectors(front,right)
  return {front,right:right.divideScalar(w),up:up.divideScalar(h),rgb}
})
const unit=t=>Math.min(1,Math.max(0,t))
const ease=t=>{t=unit(t);return t*t*(3-2*t)}

// Radiance toward the hull along one direction, added into out.
function radiance(world,d,out){
  const {sun,mirror}=world,{space,dome,disc,lobes=[],studio=0,tint=[1,1,1]}=mirror
  out[0]=out[1]=out[2]=0
  if(space)for(let i=0;i<3;i++)out[i]=space[i]
  if(dome){
    const y=d.y,t=y>0?1-Math.exp(-4.1*y):1-Math.exp(6.4*y)
    const far=y>0?dome.zenith:dome.nadir
    // The bright side of the sky hugs the horizon under the sun.
    const across=Math.hypot(d.x,d.z)*Math.hypot(sun.x,sun.z)
    const toward=across>1e-4?Math.max(0,(d.x*sun.x+d.z*sun.z)/across):0
    const flare=toward**dome.tight*Math.exp(-4.4*Math.abs(y-.35*sun.y))
    for(let i=0;i<3;i++)out[i]+=dome.horizon[i]+(far[i]-dome.horizon[i])*t+dome.glow[i]*flare
  }
  for(const {axis,color,width:w} of lobes){
    const f=Math.exp((d.dot(axis)-1)/w)
    for(let i=0;i<3;i++)out[i]+=color[i]*f
  }
  if(studio)for(const c of cards){
    const k=c.front.dot(d)
    if(k<=0)continue
    const edge=Math.max(Math.abs(c.right.dot(d)),Math.abs(c.up.dot(d)))/k
    const f=studio*ease((1.35-edge)*1.7)
    if(f)for(let i=0;i<3;i++)out[i]+=c.rgb[i]*tint[i]*f
  }
  if(disc){
    const {axis,radius,day,night,limb}=disc
    const along=d.dot(axis),inside=radius*radius-1+along*along
    const cover=along>0?ease(.5+inside*22/radius):0
    if(!cover)return
    const t=along-Math.sqrt(Math.max(0,inside))
    const nx=(d.x*t-axis.x)/radius,ny=(d.y*t-axis.y)/radius,nz=(d.z*t-axis.z)/radius
    const lit=nx*sun.x+ny*sun.y+nz*sun.z
    const rim=unit(1+nx*d.x+ny*d.y+nz*d.z)**3*ease(.3+lit*1.4)
    const light=Math.max(0,lit)
    for(let i=0;i<3;i++)out[i]+=(day[i]*light+night[i]+limb[i]*rim-out[i])*cover
  }
}

export function paintReflection(id){
  const world=worlds[id],pixels=new Uint16Array(width*height*4)
  const d=new Vector3(),rgb=[0,0,0],one=DataUtils.toHalfFloat(1)
  for(let j=0,k=0;j<height;j++){
    const lat=((j+.5)/height-.5)*Math.PI,c=Math.cos(lat)
    for(let i=0;i<width;i++){
      const lon=((i+.5)/width-.5)*2*Math.PI
      radiance(world,d.set(c*Math.cos(lon),Math.sin(lat),c*Math.sin(lon)),rgb)
      for(let n=0;n<3;n++)pixels[k++]=DataUtils.toHalfFloat(Math.max(0,rgb[n]))
      pixels[k++]=one
    }
  }
  const map=new DataTexture(pixels,width,height,RGBAFormat,HalfFloatType)
  map.name='Vigilant / reflected '+id
  map.mapping=EquirectangularReflectionMapping
  map.colorSpace=LinearSRGBColorSpace
  map.wrapS=RepeatWrapping
  map.minFilter=map.magFilter=LinearFilter
  map.needsUpdate=true
  return map
}

// Acquire each reflection once, either from the sky worker or on demand.
export function reflections(paint=paintReflection){
  const ready=new Map()
  return {
    get(id){
      if(!ready.has(id))ready.set(id,paint(id))
      return ready.get(id)
    },
    dispose(){for(const map of ready.values())map.dispose();ready.clear()}
  }
}
