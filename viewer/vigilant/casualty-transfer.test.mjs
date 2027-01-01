// Offline dimensional trial. Packed mesh positions and door travel, never pathfinder cells.
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {systems} from './systems.js'
import {Vector3, Triangle, Box3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import spec from './ship.json' with {type:'json'}

const gates=['alcoveS','plantS','plantP','passageP','watchS','watchP','fore','cabinS','liftAft','liftIn','splitFore','splitAft','medicalScreen']
const file=new URL('../../docs/viewer/vigilant/Vigilant.glb',import.meta.url)
const buff=readFileSync(file)
const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .register(()=>({name:'geometryOnly',loadTexture:async()=>null}))
  .parseAsync(buff.buffer.slice(buff.byteOffset,buff.byteOffset+buff.byteLength),'')
const {min,max,floor,cos,sin,abs,hypot,PI}=Math
const grid=new Map(),v=new Vector3(),t=new Triangle(),bounds=new Box3()
let total=0
const pleats=[]
for(const root of scene.children){
  const {gate,move}=spec.groups[root.name]
  if(gates.includes(gate))for(const step of move){
    if(step.length!==5)throw Error('Expected a sliding door')
    root.position.add(v.fromArray(step,2))
  }
  const [slot,level,sign]=spec.groups[root.name].plug?.split(',').map(Number)||[]
  if(slot===0||slot===1)root.position.x+=sign*.631
  root.position.y-=spec.deck
  root.updateMatrixWorld(true)
  if(gate==='medicalScreen')pleats.push({box:new Box3().setFromObject(root,true),stroke:move[0][3]})
  root.traverse(m=>{
    if(!m.isMesh)return
    const {attributes:{position:p},index}=m.geometry
    const points=new Float32Array(3*p.count)
    for(let i=0;i<p.count;i++)v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).toArray(points,3*i)
    const name=root.name+' '+m.material.name
    for(let i=0;i<index.count;i+=3){
      const a=index.getX(i)*3,b=index.getX(i+1)*3,c=index.getX(i+2)*3
      const y0=min(points[a+1],points[b+1],points[c+1]),y1=max(points[a+1],points[b+1],points[c+1])
      if(y0>6.645||y1<.014)continue
      const x0=min(points[a],points[b],points[c]),x1=max(points[a],points[b],points[c])
      const z0=min(points[a+2],points[b+2],points[c+2]),z1=max(points[a+2],points[b+2],points[c+2])
      if(y0>2.71&&(z0>43.4||z1<36.5||x0>5.3||x1< -5.3))continue
      if(x0>14.6||x1< -6||z0>71||z1<36.5||z0>53&&x0>1.5||z0>53&&x1< -1.5)continue
      total++
      const tri={name,gate,points,a,b,c,x0,x1,y0,y1,z0,z1}
      for(let x=floor(x0);x<=floor(x1);x++)for(let z=floor(z0);z<=floor(z1);z++){
        const key=x*128+z
        if(!grid.has(key))grid.set(key,[])
        grid.get(key).push(tri)
      }
    }
  })
}
function hits(x,s,w,l,y0=.035,y1=1.82,angle=0,omit=null){
  const rc=cos(angle),rs=sin(angle),dx=(abs(rc)*w+abs(rs)*l)/2,dz=(abs(rc)*l+abs(rs)*w)/2
  const first=new Map()
  bounds.min.set(-w/2,y0,-l/2)
  bounds.max.set(w/2,y1,l/2)
  function set(dest,arr,i){
    const a=arr[i]-x,b=arr[i+2]-s
    dest.set(rc*a+rs*b,arr[i+1],rc*b-rs*a)
  }
  for(let u=floor(x-dx);u<=floor(x+dx);u++)for(let z=floor(s-dz);z<=floor(s+dz);z++){
    for(const row of grid.get(u*128+z)||[]){
      if(row.x1<x-dx||row.x0>x+dx||row.y1<y0||row.y0>y1||row.z1<s-dz||row.z0>s+dz||omit&&row.gate===omit||first.has(row.name))continue
      set(t.a,row.points,row.a);set(t.b,row.points,row.b);set(t.c,row.points,row.c)
      if(bounds.intersectsTriangle(t))first.set(row.name,[row.x0,row.x1,row.z0,row.z1,row.y0,row.y1].map(n=>n.toFixed(3)).join(' '))
    }
  }
  return [...first].map(([k,v])=>k+' '+v)
}
const hold=[13.60,51.105],start=[0,51.105],elbow=[-4.72,45.28],dest=[5.944,38.56]
const paths={
  hold:[hold,start],
  lock:[[0,68.25],[0,64.415],start],
  port:[start,[-4.72,51.105],elbow],
  bridge:[start,[0,48.99],[-1.1,48.99],[-1.1,45.28],elbow],
  bay:[elbow,[-4.72,42.81],[0,42.81],[0,38.56],dest]
}
const legs=(path,callback)=>path.slice(1).map((b,i)=>callback(path[i],b,i))
function straight([x,s],[u,z],width,depth,y0,y1){
 if((u-x)*(z-s))throw Error('Non-orthogonal segment')
 return hits((u+x)/2,(z+s)/2,abs(u-x)+(s===z?depth:width),abs(z-s)+(s===z?width:depth),y0,y1)
}
const report={
  glb:createHash('sha256').update(buff).digest('hex'),trianglesInStudy:total,
  bounds:'All dimensions in metres on D1 unless stated. Seating and packed fittings in rest pose. All thresholds fully open for passage, both outside plugs shut. Forward interdeck plugs translated to the fully open endpoint only for the vertical sweep.',
  limitations:'Fictional clearance study at coast. Lower 35 mm (sole joints and restraint pads) treated as traversable. No dynamic body, line strength, clinical suitability, hatch release, atmosphere or launch test.',
  routes:{},evacuation:[]
}
const chair={width:.54,length:.66,height:1.62}
const carrier={width:.48,length:.36,height:1.82}
const frame=2.085
const stand=.30 // circumradius of a bearer
const turn=.43 // encloses chair at every yaw
const assertClear=(label,contacts)=>assert.deepEqual(contacts.slice(0,3),[],label)
const adjacent=(p,q)=>hypot(q[0]-p[0],q[1]-p[1])
const travel=path=>legs(path,adjacent).reduce((a,b)=>a+b,0)
const doorSets={
  hold:['alcoveS','plantS'],lock:['liftAft','liftIn','splitAft','splitFore'],
  lift:['liftIn','splitAft','splitFore'],bridge:['watchS','watchP'],port:['plantP','passageP'],bay:['fore','cabinS']
}
const joins=(source,mid)=>{
  const from=source==='lift'?paths.lock.slice(1):paths[source]
  return [...from,...paths[mid].slice(1),...paths.bay.slice(1)]
}
// Body envelopes sweep the same track successively. With the chair's rollers
// down the team can pay out the leads, stop and pivot without lifting. A metre
// and a tenth of line measured along a single right-angle elbow leaves at least
// 778 mm centre separation. Staging and set-down at either end are separate.
function compact(label,path,level=0){
  assert.ok(1.1/Math.SQRT2>stand+turn)
  legs(path,(a,b,i)=>{
    for(const body of [chair,carrier]){
      assertClear(label+' leg '+i,straight(a,b,body.width,body.length,level+.035,level+body.height))
    }
    assertClear(label+' guide rotation '+i,straight(a,b,stand*2,stand*2,level+.035,level+carrier.height))
    for(const p of [a,b])assertClear(label+' steering '+p,hits(...p,turn*2,turn*2,level+.035,level+chair.height))
  })
}
// Failing even one of the sampled poses rejects an in-place rigid turn. A
// clear sample is not a guarantee for arbitrary pivots. Test end bearers
// separately, so a rail clipping a corner cannot mask a bearer collision.
function rigid(path){
  const errors=[]
  legs(path,([x,z],[u,s],i)=>{
    const angle=Math.atan2(s-z,u-x)
    const entry=i?Math.atan2(z-path[i-1][1],x-path[i-1][0]):angle
    const yaw=Math.atan2(sin(angle-entry),cos(angle-entry))
    const first=abs(yaw)>1e-8?0:90
    for(const role of ['frame','head','foot']){
      const body=role==='frame'
      const delta=body?0:(role==='head'?1:-1)*(frame/2+.22)
      const length=body?frame:carrier.length,width=body ? .54 : carrier.width
      const bottom=body ? .65 : .035,top=body?1.42:carrier.height
      let failure
      for(let step=first;step<=90;step+=5){
        const t=entry+yaw*step/90
        const sample=hits(x+cos(t)*delta,z+sin(t)*delta,length,width,bottom,top,t)
        if(sample.length){failure={leg:i,role,degree:step,witness:sample[0]};break}
      }
      const segment=straight([x,z],[u,s],width,length+2*abs(delta),bottom,top)
      if(!failure&&segment.length)failure={leg:i,role,travel:true,witness:segment[0]}
      if(failure)errors.push(failure)
    }
  })
  return errors
}
test('S07 and both locks to the couch through the two independent Bridge approaches',()=>{
  // The main watch stays seated. Reserve a 640 × 640 mm square at each seat
  // in addition to the packed chairs, consoles and command platform.
  const keep=spec.seats.filter(seat=>['sensor','captain','systems','pilot','navigation','operations'].includes(seat.id))
  assert.equal(keep.length,6)
  for(const seat of keep){
    const [x,,z]=seat.eye
    legs(paths.bridge,([u,v],[a,b])=>{
      const gap=max(min(u,a)-x,x-max(u,a),min(v,b)-z,z-max(v,b))
      assert.ok(gap>=.32+turn,seat.id+' working station')
    })
  }
  for(const origin of ['hold','lock','lift'])for(const pass of ['port','bridge']){
    const label=origin+' via '+pass,path=joins(origin,pass)
    compact(label,path)
    const rigidPath=origin==='hold'?[[11.20,51.105],...path.slice(1)]:path
    const rigidFailures=rigid(rigidPath)
    assert.ok(rigidFailures.some(f=>f.role==='frame'),label)
    assert.ok(rigidFailures.some(f=>f.role!=='frame'),label)
    const doors=[...doorSets[origin],...doorSets[pass],...doorSets.bay]
    const distance=travel(path)
    const turns=path.slice(1,-1).filter(([x],i)=>(path[i][0]===x)!==(path[i+2][0]===x)).length
    // A planning clock, including one door cycle per seal plus time to
    // check the threshold, and a clear-for-traffic call on the main Bridge.
    const delay=doors.reduce((n,d)=>n+2*spec.gates[d].seconds+3.5,0)
    report.routes[label]={distance:+distance.toFixed(3),doors,turns,path,rigidStart:rigidPath[0],rigidFailures,
      secondsAtHalfMetrePerSecond:Math.ceil(distance/.5+turns*4+delay+(pass==='bridge'?15:0))}
  }
  assertClear('rigid team aligned astride 840 mm seal',straight([-4.72,50.5],[-4.72,48.2],.54,2.965,.035,1.82))
  assertClear('rigid team between lock and raised lift',straight([0,68.25],[0,64.415],.54,2.965,.035,1.82))
  for(const x of [10.19,12.21])for(const z of [50.81,51.4]){
    assert.ok(hits(x,z,.022,.04,.016,.026).some(row=>row.includes('ochre')),'S06 anchor')
  }
  assertClear('unfold and set down on S06 anchors',hits(11.20,51.105,3.01,.76))
  assertClear('S07 occupied hold',hits(...hold,.66,.54))
  assertClear('hold attendant',hits(13.60,51.67,.54,.42))
  assertClear('second bearer at threshold',hits(12.57,51.105,.4,.54))
  assertClear('900 × 1740 working side',hits(5.955,38.558,.9,1.74))
  // Separate slide after the chair is braked and its foot stays folded.
  // A 1.70 m dummy crosses the handles below the parked array. Its head
  // remains inboard of the oxygen coupling. Taller cases need assessment.
  const slide=(label,s,depth,width)=>assertClear(label,
    hits((5.95+6.82)/2,s,6.82-5.95+width,depth,1.087,1.367))
  slide('slide body',38.44,1.44,.54)
  slide('slide head',39.29,.26,.22)
  assertClear('head bearer',hits(5.944,39.156,.54,.4))
  assertClear('foot bearer',hits(5.944,37.96,.54,.4))
  assert.ok(hits(...dest,.54,frame,.65,1.42).length,'do not promise rigid set-down')
})
test('medical screen remains inside its guides and holds its setting through camera changes',()=>{
  assert.equal(pleats.length,11)
  for(const {box,stroke} of pleats){
    const p=box.getCenter(v)
    assertClear('telescoping screen',hits(p.x,p.z,box.max.x-box.min.x,box.max.z-box.min.z,box.min.y,box.max.y-stroke,0,'medicalScreen'))
  }
  const state={mode:'walk',pose:{},position:[5.81,-1.24,38.5],zone:'deck'}
  const sys=systems(state)
  sys.configure('earth',true)
  for(const a of [true,false]){
    assert.ok(sys.request('medicalScreen',a))
    sys.tick(.95);assert.equal(state.pose.medicalScreen,.5)
    sys.tick(.95);assert.equal(state.pose.medicalScreen,+a)
    sys.configure('earth',true,[],{camera:true})
    assert.equal(state.pose.medicalScreen,+a)
  }
})
test('both forward wells pass a restrained chair to either raft station, including one lost approach',()=>{
  assert.deepEqual(spec.refit.rafts,[6,6])
  const upper=spec.levels.upper.deck-spec.deck
  for(const side of [-1,1]){
    const x=side*1.8
    const lower=[[0,38.56],[0,39.09],[x,39.09],[x,37.96]]
    compact('D1 embarkation',lower)
    assertClear('D1 to D3 fall '+side,hits(x,37.96,.60,.74,.035,upper+chair.height))
    for(const raft of [-1,1]){
      const deck3=[[x,37.96],[x,39.09],[0,39.09],[0,42.055],[4.53*raft,42.055]]
      compact('D3 '+side+' to '+raft,deck3,upper)
      report.evacuation.push({well:side,raft,path:deck3,loadingStation:'clear'})
    }
  }
  const shelter=[]
  for(const s of [66.81,69.83])for(const x of [-.36,.36]){
    assertClear('C07 shelter '+x+' '+s,hits(x,s,.64,.56,.035,1.91))
    // A suited occupant stays clear of the collar even at the nearest edge.
    assert.ok(abs(s-spec.collar.s)-.28>spec.collar.bore/2)
    assert.ok(hits(Math.sign(x)*.866,s,.06,.042,.938,.983).some(row=>row.includes('ochre')),'shelter grab rail')
    shelter.push({x,s})
  }
  report.shelter={room:'01-C07',standing:shelter,pressure:'101 kPa required',perPerson:[.64,.56,1.91]}
  if(process.env.VIGILANT_MEDICAL_EVIDENCE)writeFileSync(process.env.VIGILANT_MEDICAL_EVIDENCE,JSON.stringify(report,null,2)+'\n')
})
