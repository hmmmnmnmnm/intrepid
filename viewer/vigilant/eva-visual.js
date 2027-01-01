import {BufferGeometry,BufferAttribute,DynamicDrawUsage,Line,LineBasicMaterial,Vector3} from 'three'
import {tetherReel} from './eva.js'

// R15 packed the chest strips into the decks, separate from the suits.
// Bind these, the rack occupancy lights and connected purge gauges once
// using the same sparse index and meter batch as the rest of the ship.
export function bindSuitRacks(spec,link,dial){
 // The four rescue cylinders share one compressed-air reserve.
 for(let i=0;i<4;i++)dial('deck',[-3.23,spec.deck+2.032,68.092+.558*i],1,0,s=>s.os.airReserve/100,.057)
 for(let i=1;i<=10;i++){
   const empty=s=>s.eva.suit===i
   const pressure=s=>empty(s)?0:1
   if(i<=6){
     const y=spec.deck,z=63.349+(i-1)*.798
     link('deck','seam ink ochre',[-3.106,y+1.559,z],[.024,.033,.096],empty)
     link('deck','lime amber',[-2.999,y+2.225,z+.293],[.013,.023,.035],empty)
     link('deck','lime',[-2.997,y+.106,z+.208],[.012,.012,.082],empty)
     if(i===2||i===5)dial('deck',[-3.05,y+1.593,z+.304],1,0,pressure,.057)
   }else{
     const y=spec.levels.upper.deck,x=(i<9?-1:1)*(2.215+.8*((i-7)%2))
     link('upper','seam ink',[x,y+1.519,41.376],[.096,.033,.024],empty)
     link('upper','lime',[x-.288,y+2.12,41.48],[.035,.023,.013],empty)
     link('upper','lime',[x-.207,y+.079,41.507],[.082,.012,.012],empty)
     dial('upper',[x-.304,y+1.553,41.432],0,1,pressure,.057)
   }
 }
}

// A taut line from the collar reel to the right harness. Keep its width
// constant on screen, even as the harness passes close to the eye.
export function mountTether(scene,camera,state){
 const points=new BufferAttribute(new Float32Array(6),3).setUsage(DynamicDrawUsage)
 points.setXYZ(0,...tetherReel)
 const line=new Line(new BufferGeometry().setAttribute('position',points),
   new LineBasicMaterial({color:0xffbd55,toneMapped:false}))
 const harness=new Vector3()
 line.visible=false
 line.frustumCulled=false
 scene.add(line)
 return ()=>{
   line.visible=!!state.eva?.exterior
   if(!line.visible)return
   harness.set(.31,-.36,.04).applyQuaternion(camera.quaternion).add(camera.position)
   points.setXYZ(1,harness.x,harness.y,harness.z)
   points.needsUpdate=true
 }
}
