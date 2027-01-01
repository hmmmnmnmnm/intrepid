import {faces, paintFace} from './avionics.js'
import {surveyRoute} from './itinerary.js'

// Keep the glTF sampler (including the meshopt UV transform) on the glass
// until an observer enters the room. Shared materials, e.g. the paired
// ceiling displays, get exactly one canvas and one upload per change.
export function makePanels(T,root,doc,copySampler,simulation=false){
  const screens=new Map(),charts=[]
  root.traverse(mesh=>{
    if(!mesh.isMesh)return
    for(const mat of [].concat(mesh.material||[])){
      if(!mat?.map)continue
      const key=/^lcd\.(\w+)(?:\.\d+)?$/.exec(mat.name)?.[1]
      if(simulation&&key==='console1')charts.push({mat,mesh})
      if(screens.has(mat))continue
      const size=simulation&&(key==='10'||key==='console1')?[1024,576]:Object.hasOwn(faces,key)&&faces[key]
      if(!size)continue
      screens.set(mat,{key,mesh,mat,size,still:mat.map})
    }
  })
  function allocate(screen){
    const {key,still,size}=screen
    const plane=doc.createElement('canvas')
    plane.width=size[0];plane.height=size[1]
    const c=plane.getContext('2d',{alpha:false})
    if(!c){screen.unavailable=true;return}
    const image=new T.CanvasTexture(plane)
    copySampler(image,still)
    image.colorSpace=T.SRGBColorSpace
    image.anisotropy=Math.min(4,still.anisotropy||1)
    image.name=key==='10'?'Engineering / pressure':'Bridge / '+key
    Object.assign(screen,{image,c})
  }
  function update(room,r,token,workshop){
    for(const screen of screens.values()){
      const {key,mat,still}=screen
      if(!room||((key==='10')!==(room==='workshop'))){
        mat.map=still
        continue
      }
      if(screen.unavailable)continue
      if(!screen.image)allocate(screen)
      const {image,c}=screen
      if(!image)continue
      const stamp=token(key)
      if(stamp!==screen.stamp||mat.map===still){
        if(key==='10')workshop(c)
        else if(key==='console1')surveyRoute(c,r.leg)
        else paintFace(c,key,r)
        mat.map=image
        image.needsUpdate=true
        screen.stamp=stamp
      }
    }
  }
  function dispose(){
    for(const {mat,still,image} of screens.values()){mat.map=still;image?.dispose()}
    charts.length=0
    screens.clear()
  }
  return {update,dispose,charts,command:[...screens.values()].find(s=>s.key==='console4')}
}
