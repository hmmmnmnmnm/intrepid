import {test} from 'node:test'
import assert from 'node:assert/strict'
import {bridgeFeedsActive,instrument,plateUV,reading} from './instruments.js'
import {BufferGeometry,Float32BufferAttribute,Uint16BufferAttribute} from 'three'
import {readOrder,applyPosture} from './orders.js'
import {project} from './endurance.js'
import {floor} from './plant.js'
import {systems} from './systems.js'
import {flightControls} from '../control/flight.js'
import spec from './ship.json' with {type:'json'}

test('helm, relief and navigation follow the flight axes independently of where the crew look',()=>{
  const state={seat:{id:'pilot'},heading:2.5,environment:'moon'}
  const flight=flightControls(state)
  const level=reading('pilot',state)
  assert.equal(level.heading,0)
  flight.update(.3,new Set(['KeyD','KeyW','KeyE']),0,0)
  const helm=reading('pilot',state)
  assert.deepEqual(helm,{...state.instruments,environment:'moon'})
  assert(helm.heading>0&&helm.pitch>0&&helm.bank>0)
  assert.deepEqual(reading('RELIEF HELM',state),helm)
  assert.deepEqual(reading('navigation',state),{environment:'moon',heading:helm.heading,pickets:[0,0]})
  assert.deepEqual(reading('battleHelm',state),helm)
  flight.reset()
  assert.deepEqual(reading('pilot',state),level)
  assert.equal(reading('FEED 1',state),null)
})

test('the command and defence desks distinguish the order from actual equipment travel',()=>{
  const state={order:readOrder(),pose:{},mode:'orbit'}
  const sys=systems(state)
  sys.configure('earth')
  assert.deepEqual(reading('captain',state).pickets,[0,0])
  assert.equal(reading('captain',state).station,'solo')
  applyPosture(state,sys,'intercept')
  state.order.heat=65
  assert.deepEqual(reading('systems',state),{load:'full',heat:65})
  assert.equal(reading('captain',state).station,'trail')
  assert.deepEqual(reading('operations',state).covers,[0,0,0])
  assert.equal(reading('operations',state).battery,0)
  sys.tick(2.199)
  assert.deepEqual(reading('operations',state).covers,[99,0,0])
  sys.tick(3)
  assert.deepEqual(reading('operations',state).covers,[100,0,0])
  assert.equal(reading('operations',state).battery,100)
  assert.deepEqual(reading('operations',state),reading('captain',state))
  assert.equal(reading('operations',state).open,12)
  assert.deepEqual(reading('sensor',state).pickets,[100,100])
  assert.deepEqual(reading('captain',state).pickets,[100,100])
})

test('both arrays run for the full bridge and its open approaches',()=>{
  const state={mode:'walk',zone:'deck',pose:{}}
  for(const x of [-3,0,3])for(const z of [44,49]){
    state.position=[x,-1.3,z]
    assert.equal(bridgeFeedsActive(state,'01-C09'),true)
  }
  for(const room of ['01-P02','01-S02','01-P07','01-C03','01-P13'])assert.equal(bridgeFeedsActive(state,room),false)
  state.pose.watchP=.5
  assert.equal(bridgeFeedsActive(state,'01-P13'),true)
  assert.equal(bridgeFeedsActive(state,'01-C03'),false)
  state.pose.watchS=1
  assert.equal(bridgeFeedsActive(state,'01-C03'),true)
  assert.equal(bridgeFeedsActive({...state,chase:true},'01-C09'),false)
  assert.equal(bridgeFeedsActive({...state,mode:'cutaway',id:'watchPlan'}),true)
})

test('merged desk and wall glass repeat the whole plate, only the aft target needs bottom-up V',()=>{
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute([
    2,0,47,3,0,47,3,1,47,2,1,47, 3.7,0,46,3.7,0,48,3.7,1,48,3.7,1,46
  ],3))
  const corners=[0,1,1,1,1,0,0,0]
  const set=values=>g.setAttribute('uv',new Uint16BufferAttribute(values.map(v=>709+v*1832),2,true))
  set([...corners,...corners])
  for(const key of ['operations','captain','systems','sensor','navigation','pilot','RELIEF HELM','LOOP P','BRIDGE DC','COMMAND NET']){
    assert.deepEqual([...plateUV(g,'panel/'+key)],[...corners,...corners])
  }
  const upright=[0,0,1,0,1,1,0,1]
  assert.deepEqual([...plateUV(g,'aft')],[...upright,...upright])
  set([...upright,...upright])
  assert.deepEqual([...plateUV(g,'aft')],[...upright,...upright])
})

test('Relief bridge reads real links, train and pressure state without release controls',()=>{
  const state={order:{...readOrder(),station:'port',posture:'screen',spent:true},
    pose:{battery:.999,watchP:1,watchS:.34,alcoveP:.002,picketP:1,picketS:.3,sled:.5}}
  const defence=reading('battleDefence',state)
  assert.deepEqual(defence,{contact:'B2 / 4.8 km',shield:'AWAY',station:'port',battery:99,
    pickets:[100,30],seal:1,sled:50,spent:true})
  assert.deepEqual(reading('captain',state).seals,[100,34])
  assert.equal(reading('battleNav',state).seal,1)
  assert.deepEqual(reading('navigation',state).pickets,defence.pickets)
  assert.equal(reading('sensor',state).contact,defence.contact)
})

test('Bridge pressure and voice panels track separate doors, relay strokes and the watch officer',()=>{
  const state={order:{station:'starboard',officer:'Okoro'},
    pose:{watchP:.002,watchS:.8,passageP:.45,plantP:.37,alcoveP:.999,splitFore:1,splitAft:0,picketP:1,picketS:.632}}
  assert.deepEqual(reading('BRIDGE DC',state),{seals:[1,80,45,37,99,100,0]})
  assert.deepEqual(reading('COMMAND NET',state),{station:'starboard',officer:'Okoro',seal:99,pickets:[100,63]})
  assert.deepEqual(reading('LOOP P',state),{seals:[100,0,0,0,99]})
  assert.deepEqual(reading('COMMAND NET'),{station:'solo',officer:'Tan',seal:0,pickets:[0,0]})
})

test('relief flight study pairs actual attitude with the ordered shift, return stores and heat study',()=>{
  const state={order:readOrder(),instruments:{heading:31,pitch:19,bank:-22}}
  assert.equal(reading('reliefFlight',state).thrust,'0.0')
  Object.assign(state.order,{posture:'intercept',load:'full',heat:95,outage:true})
  const {shiftMN,left,power,spare}=project(state.order)
  assert.ok(shiftMN>0&&spare<0)
  assert.deepEqual(reading('reliefFlight',state),{...reading('pilot',state),
    heat:95,power,spare,thrust:shiftMN.toFixed(1),left:left.toFixed(1)})
})

// Units per 500 vertical units, independent of texture resolution. A 2160 ×
// 800 picture spans a wider physical pane on the curved desk than at Relief.
const drawingWidth=(id,main,wide)=>{
  if(main)return 1634
  if(wide)return 1350
  if(id==='RELIEF HELM')return 1110
  if(['DC DISPATCH','SIGNALS'].includes(id))return 929
  if(['FP','FS','AP','AS','HP','HS'].includes(id))return 1056
  if(['WATCH','LIBRARY','LOAD'].includes(id)||/^FEED [1-7]$/.test(id))return 1068
  return 1000
}

test('all exported displays paint and update, including shared panel names on the relief system',()=>{
  const original=globalThis.document
  const labels=[],transforms=[],frames=[],rectangles=[]
  const desks=['pilot','navigation','captain','systems','sensor','operations']
  const ctx=new Proxy({
    setTransform(...args){transforms.push(args);frames.push([])},
    fillText(s,x,y){
      assert(Number.isFinite(x)&&Number.isFinite(y),'invalid text location for '+s)
      labels.push(String(s));frames.at(-1).push(String(s))
    },
    fillRect(x,y,w,h){rectangles.push([x,y,w,h])},
    measureText(s){return {width:String(s).length*16}},
    createLinearGradient(){return {addColorStop(){}}}
  },{get:(target,k)=>target[k]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  try{
    const panels=Object.values(spec.groups).filter(t=>t.screen?.startsWith('panel/'))
    for(const key of ['navigation','sensor','operations','RELIEF HELM','LOOP P'])panels.push({screen:'panel/'+key,system:'relief'})
    for(const key of ['BRIDGE DC','COMMAND NET'])panels.push({screen:'panel/'+key,system:'deck'})
    for(const {screen,system} of panels){
      labels.length=transforms.length=frames.length=rectangles.length=0
      const id=screen.slice(6)
      const tex=instrument(id,system)
      const wide=desks.includes(id)
      const main=wide&&system!=='relief'
      assert.deepEqual([tex.image.width,tex.image.height],main?[2160,800]:[wide?1350:1110,500],screen)
      const w=drawingWidth(id,main,wide),pixels=tex.image.width,lines=tex.image.height
      const transform=n=>[pixels*n/w,0,0,lines*n/500,0,0]
      assert.equal(tex.userData.aspect,w/500,screen)
      assert.deepEqual(transforms,[transform(1)],screen)
      assert.deepEqual(rectangles[0],[0,0,w,500],screen)
      const state={order:{...readOrder(),posture:'intercept',station:'trail',load:'full',outage:true},
        pose:{picketP:1,forward:1,battery:.43},instruments:{heading:359,pitch:12,bank:-17}}
      tex.updateWatch?.(state)
      const stamp=tex.version
      const paints=transforms.length
      tex.updateWatch?.(state)
      assert.equal(tex.version,stamp,screen)
      assert.equal(transforms.length,paints,screen+' must not repaint unchanged data')
      if(main)assert.deepEqual(transforms,[transform(1),transform(1)],screen)
      for(const frame of frames)assert.ok(frame.length>2&&!frame.some(s=>/NaN|undefined|Infinity/.test(s)),screen)
      assert.ok(labels.length>2&&!labels.some(s=>/NaN|undefined/.test(s)),screen)
      if(screen==='panel/captain'){
        assert.equal(floor.propellant,240)
        for(const [frame,order,step] of [[frames[0],{},25],[frames[1],state.order,100]]){
          const r=project(order)
          const i=frame.indexOf('RETURN PROPELLANT')
          assert.ok(i>=0)
          assert.deepEqual(frame.slice(i,i+6),['RETURN PROPELLANT',r.left.toFixed(1)+' / 240 t floor',
            'RETURN DIAMOND',r.diamond.toFixed(3)+' kg','ROD FLOOR',(r.usable*.2).toFixed(3)+' kg'])
          assert.ok(frame.includes(step+' m/div'))
          const last=frame.indexOf(3*step+' m')
          assert.ok(last>=2)
          assert.deepEqual(frame.slice(last-2,last+1),[String(step),String(2*step),3*step+' m'])
        }
        for(const [order,status] of [[{},'STANDBY'],[{hold:true},'HOLD'],[{officer:'Relief'},'LOCKED'],[{crew:8},'LOCKED']]){
          labels.length=0
          tex.updateWatch({order})
          const i=labels.indexOf('LR RELEASE')
          assert.ok(i>=0)
          assert.equal(labels[i+1],status)
        }
      }
      if(screen==='panel/WATCH'){
        assert.deepEqual(labels.filter(s=>s.includes(' / ')&&!s.includes('MESS')),
          ['BELL / COSTA / CHEN','PARK / ADEYEMI / SEN','OKORO / VARGA / VALE'])
        assert.ok(labels.some(s=>s.includes('FIVE PLACES')))
      }
      if(screen==='panel/operations'){
        const frame=frames.at(-1),i=frame.indexOf('MOUNT TRAVEL')
        assert.ok(i>=0)
        assert.deepEqual(frame.slice(i,i+3),['MOUNT TRAVEL','43','%'])
        assert.ok(rectangles.some(([x,y,w,h])=>x===34&&y===174&&w===129&&h===5))
        assert.equal(labels.includes('STRIKE'),system!=='relief')
        assert.equal(labels.includes('CLOSE DEFENCE'),system==='relief')
      }
      if(screen==='panel/RELIEF HELM'){
        const r=project(state.order)
        const frame=frames.at(-1),i=frame.indexOf('PROPELLANT')
        assert.ok(i>=0)
        assert.deepEqual(frame.slice(i,i+3),['PROPELLANT',r.left.toFixed(1),'t'])
        assert.ok(frame.includes('PLAN   ·   SHIFT THRUST, RETURN PROPELLANT'))
        assert.ok(r.spare<0)
        assert.ok(frame.includes('Bus '+r.power.toLocaleString('en-US')+' GW · overload'))
        assert.ok(frame.includes('HEAT  '+state.order.heat+'%'))
        state.order.heat=90
        tex.updateWatch(state)
        assert.ok(tex.version>stamp&&frames.at(-1).includes('HEAT  90%'))
      }
      if(screen==='panel/BRIDGE DC'||screen==='panel/LOOP P'){
        assert.ok(labels.some(s=>s.includes('ISOLATED')))
        state.pose[screen==='panel/BRIDGE DC'?'watchP':'alcoveP']=.001
        tex.updateWatch(state)
        assert.ok(tex.version>stamp&&labels.some(s=>s.includes('SHARED')))
      }
      if(screen==='panel/COMMAND NET'){
        assert.ok(labels.includes('TRAIL')&&labels.includes('OUT'))
        state.order.officer='Okoro'
        tex.updateWatch(state)
        assert.ok(tex.version>stamp&&labels.includes('OKORO'))
      }
      if(tex.updateWatch){
        tex.updateWatch(state)
        const expected=frames.at(-1)
        const base=tex.version
        const feed=/^FEED [1-7]$/.test(id)
        const normal=feed?1.5:1,best=feed?2:1.5
        for(const n of [best,normal]){
          const before=transforms.length
          const high=n===best
          tex.updateWatch({...state,high})
          assert.deepEqual([tex.image.width,tex.image.height],[pixels*n,lines*n],screen)
          assert.deepEqual(transforms.at(-1),transform(n),screen)
          assert.deepEqual(frames.at(-1),expected,screen)
          tex.updateWatch({...state,high})
          assert.equal(transforms.length,before+1,screen)
          assert.equal(tex.version,base+(high?1:2),screen)
        }
      }
      tex.dispose()
    }
  }finally{
    if(original===undefined)delete globalThis.document
    else globalThis.document=original
  }
})

test('dock inspection face, camera and feed remain forward of the port strike drawer',()=>{
  const station=id=>spec.hull.find(row=>row.id===id)
  const s=station('dock').accessPoint[2]
  const view=spec.access.find(row=>row.id===station('dock').station)
  assert.equal(s,65.85)
  assert.equal(view.eye[2],s)
  assert.equal(view.target[2],s)
  assert.equal(spec.conduits.find(c=>c.id==='dock').path[0][2],s)
  assert(station('strikeP').accessPoint[2]-s>.795)
})

test('repair and signals desks follow independent door and picket strokes',()=>{
  const state={order:{station:'port'},pose:{picketP:1,picketS:.46,splitFore:0,splitAft:.998}}
  assert.deepEqual(reading('DC DISPATCH',state),{seals:[0,99]})
  assert.deepEqual(reading('SIGNALS',state),{station:'port',pickets:[100,46]})
})

test('all six plant displays use the same load order and heat study as engineering',()=>{
  const state={order:{load:'full',heat:95}}
  for(const id of ['FP','FS','AP','AS','HP','HS'])assert.deepEqual(reading(id,state),reading('systems',state))
})
