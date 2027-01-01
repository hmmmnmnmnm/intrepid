// A pilot's eye, the exterior tracking camera and the camera inside
// the ship's nose all see different subsets of the same GLB. A viewer
// cutaway could expose these spaces, but the flight camera never cuts
// through the shell. Never change transforms or drop a controller node.
import {cellAt,inCell,sectionBit} from '../viewer/stage/sight.js'
import {exteriorLayer} from '../viewer/stage/worlds.js'

const bridge=/^Crew deck \/ (Command(?: \/|$)|Transit \/ Command threshold|Doors \/ bridge[PS] |Pressure frames)/
const enclosed=/^(?:Vehicle deck|Load) \/ /
const rare=/^(Machinery \/ (?:Magazine|Escape pod|Tanks)|Airframe \/ (?:Orbital|Atmospheric) drone)/
const isJoined=name=>name.startsWith('Joined / ')

// The lab and lounge see small areas of exterior plating at joints, so
// hiding the hull outright would expose the sky. Keep the forward shell
// through the full breadth of the junction, plus straddling triangles.
// The compact index shares the model's quantized positions and normals.
function forwardShell(T,mesh){
  const {BufferAttribute,BufferGeometry,Vector3}=T
  const g=mesh.geometry,src=g.index?.array
  if(!src||src.length<3000||g.groups.length||g.drawRange.start||Number.isFinite(g.drawRange.count))return
  const pos=g.getAttribute('position'),past=new Uint8Array(pos.count)
  const v=new Vector3()
  for(let i=0;i<pos.count;i++)past[i]=v.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld).z>39?1:0
  const kept=new src.constructor(src.length)
  let n=0
  for(let i=0;i<src.length;i+=3){
    const a=src[i],b=src[i+1],c=src[i+2]
    if(past[a]&&past[b]&&past[c])continue
    kept[n++]=a
    kept[n++]=b
    kept[n++]=c
  }
  if(n>.85*src.length)return
  const close=new BufferGeometry()
  for(const [name,attribute] of Object.entries(g.attributes))close.setAttribute(name,attribute)
  close.setIndex(new BufferAttribute(kept.slice(0,n),1))
  if(!g.boundingSphere)g.computeBoundingSphere()
  close.boundingSphere=g.boundingSphere
  return {mesh,g,close}
}

export function sightlines(T,ship,meta,state,world,apron){
  const {Box3,Frustum,Matrix4,Vector3}=T
  const concealed=[],behindPanel=[],inside=[],magazine=[],airborne=[],survey=[],hidden=[]
  const shell=[],restored=[],service=[]
  const hullBounds=new Map(),suitView=new Frustum(),projection=new Matrix4()
  const doorIDs={orb:[],lid:[]}
  for(const gate of state.gates){
    if(gate.id.startsWith('orb'))doorIDs.orb.push(gate.id)
    if(gate.id.startsWith('lid'))doorIDs.lid.push(gate.id)
  }
  ship.traverse(o=>{
    if(isJoined(o.name)){behindPanel.push(o);return}
    const area=meta.groups[o.name]
    if(!area)return
    // These three groups are fixed in metre coordinates. Keep all moving
    // doors, mechanisms, their parents and shadow passes independent.
    if(/^Airframe \/ (Hull|Stern|Ventral)$/.test(area)&&meta.bounds?.[o.name]){
      const [lo,hi]=meta.bounds[o.name]
      hullBounds.set(o,new Box3(new Vector3(...lo),new Vector3(...hi)).expandByScalar(.04))
    }
    if(area==='Airframe / Hull')o.traverse(mesh=>{
      if(!mesh.isMesh||mesh.isSkinnedMesh)return
      const part=forwardShell(T,mesh)
      if(part)shell.push(part)
    })
    if(area==='Crew deck / Jeffries tubes')service.push({node:o,bit:sectionBit(o.name)})
    if(!bridge.test(area))behindPanel.push(o)
    if(enclosed.test(area))inside.push(o)
    if(rare.test(area)){
      if(area.startsWith('Machinery / Magazine'))magazine.push(o)
      else if(area.startsWith('Airframe / Atmospheric drone'))airborne.push(o)
      else if(area.startsWith('Airframe / Orbital drone'))survey.push(o)
      else concealed.push(o)
    }
  })
  const closed=id=>state.gateIndex[id]?.progress===0
  function hide(o){
    if(o.visible){hidden.push(o);o.visible=false}
  }
  function omit(list){for(const o of list)hide(o)}
  function before(camera,refreshShadow=true){
    const feed=camera.layers.mask===1<<exteriorLayer
    if(!feed&&!refreshShadow&&state.mode==='orbit'&&state.zone==='apron'){
      // At the foot of the lift the long hull's *sphere* still crosses
      // the near plane even with the whole ship behind the observer.
      suitView.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),
        camera.coordinateSystem,camera.reversedDepth)
      for(const [node,bounds] of hullBounds)if(!suitView.intersectsBox(bounds))hide(node)
    }
    if(state.mode==='walk'&&state.seat&&!feed){
      // The seat is bolted to the deck. Every line of sight in front of
      // the commander terminates on the wraparound display or a bulkhead.
      omit(behindPanel)
      hide(apron)
      hide(world)
      return
    }
    if(!feed&&state.mode==='walk'&&state.zone==='deck'&&!state.ghost){
      const eye=camera.position
      const cell=cellAt(state,eye)
      if(cell&&eye.z<19&&Math.abs(eye.x)<5&&eye.y>.8&&eye.y<2){
        for(const part of shell)if(part.mesh.visible&&part.mesh.geometry===part.g){
          part.mesh.geometry=part.close
          restored.push(part)
        }
        for(const {node,bit} of service)if(bit>=0&&!inCell(cell,bit))hide(node)
        hide(world)
      }
    }
    if(state.mode==='orbit'||state.zone==='apron'||feed){
      if(!state.rampProgress&&!state.pose?.cargo&&!state.handling)omit(inside)
      if(closed('separate')&&closed('podHatch')&&!state.roofUp)omit(concealed)
    }else if(state.zone!=='deck')return
    if(doorIDs.lid.length&&doorIDs.lid.every(closed))omit(magazine)
    if(doorIDs.orb.length&&doorIDs.orb.every(closed))omit(survey)
    if(closed('quad'))omit(airborne)
  }
  function after(){
    for(const part of restored)part.mesh.geometry=part.g
    restored.length=0
    for(const o of hidden)o.visible=true
    hidden.length=0
  }
  return {before,after,dispose(){after();for(const part of shell)part.close.dispose()}}
}
