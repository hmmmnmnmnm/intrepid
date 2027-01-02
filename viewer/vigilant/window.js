import {Box3,Matrix4,PerspectiveCamera,Vector3} from 'three'
import {fitPane} from './optical-fit.js'

// Relay the observer's position one-for-one to the bow. Keep the optical
// axes parallel to the ship. Moving off centre reveals a different part
// of the sky, while a nearby object also changes its apparent bearing.
export function bowWindow(glass){
  glass.updateWorldMatrix(true,false)
  const bounds=new Box3().setFromObject(glass,true)
  const offset=new Vector3(0,2,-1).sub(bounds.getCenter(new Vector3()))
  const camera=new PerspectiveCamera(45,1,.05,2200)
  camera.layers.set(1)
  const eye=new Vector3(),rotation=new Matrix4(),projection={value:new Matrix4()}
  const close=view=>view.position.z<=bounds.max.z+1
  let laminated=false

  function moved(view){
    return !eye.equals(view.position)||(close(view)&&(!camera.quaternion.equals(view.quaternion)||
      !camera.projectionMatrix.equals(view.projectionMatrix)))
  }
  function aim(view){
    // The stage finishes the glass after this relay is made. Lay the pane
    // over it on the first exposure, before the array is first drawn.
    if(!laminated){laminated=true;fitPane(glass,bounds)}
    eye.copy(view.position)
    camera.position.copy(eye).add(offset)
    const p=camera.projectionMatrix
    if(close(view)){
      // Within arm's reach the entire curved aperture can exceed 180°.
      // Only the rays inside the current camera frustum are needed.
      camera.quaternion.copy(view.quaternion)
      p.copy(view.projectionMatrix)
      projection.value.multiplyMatrices(p,rotation.makeRotationFromQuaternion(view.quaternion).transpose())
    }else{
      camera.quaternion.identity()
      // Bound the angular extent of the glass, including its return at
      // either end. A head turn alone doesn't change the incident rays.
      const a=bounds.min,b=bounds.max
      const near=camera.near
      const k=near/(eye.z-b.z),j=near/(eye.z-a.z)
      const low=d=>Math.min(k*d,j*d),high=d=>Math.max(k*d,j*d)
      p.makePerspective(low(a.x-eye.x),high(b.x-eye.x),high(b.y-eye.y),low(a.y-eye.y),near,camera.far)
      projection.value.copy(p)
    }
    camera.projectionMatrixInverse.copy(p).invert()
  }
  return {camera,projection,moved,aim}
}
