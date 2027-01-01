import * as T from 'three'

// Frame the aperture, not a moving leaf. The mark stays in the doorway
// when it opens, is occluded by walls and never intercepts a control hit.
export function doorFocus(scene,parts,gates){
 const bounds=new Map()
 for(const {obj,tags:{gate}} of parts){
   if(gates[gate]?.kind!=='door')continue
   if(!bounds.has(gate))bounds.set(gate,new T.Box3())
   bounds.get(gate).expandByObject(obj)
 }
 const vertices=[]
 const rect=(x,y,u,v)=>vertices.push(x,y,0,u,y,0,u,v,0,x,y,0,u,v,0,x,v,0)
 for(const x of [-1,1])for(const y of [-1,1]){
   rect(x*.31,y*.45,x*.45,y*.438)
   rect(x*.43,y*.438,x*.45,y*.37)
 }
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 const mark=new T.Mesh(geometry,new T.MeshBasicMaterial({color:0xffcd67,side:T.DoubleSide,toneMapped:false}))
 scene.add(mark)
 mark.visible=false
 const size=new T.Vector3()
 return (id,eye)=>{
   const box=bounds.get(id)
   mark.visible=!!box&&!box.isEmpty()
   if(!mark.visible)return
   box.getCenter(mark.position)
   box.getSize(size)
   const axis=size.x<size.z?'x':'z'
   mark.rotation.y=axis==='x'?Math.PI/2:0
   mark.scale.set(Math.max(size.x,size.z),size.y,1)
   mark.position[axis]+=(eye[axis]<mark.position[axis]?-1:1)*(size[axis]/2+.015)
 }
}
