// Presets set actual equipment targets. A manual change keeps the voyage
// plan and never commands the independent Hammerfall exercise.
import {banks,inventory,isolated,validSpent} from './ordnance.js'
export {banks}
export const pickets=['picketP','picketS']
const covers=Object.keys(banks)
const fittings=[...pickets,'battery',...covers]
export const postures={
  patrol:{name:'Patrol',station:'solo',open:[],load:'watch'},
  escort:{name:'Escort',station:'starboard',open:['picketP'],load:'watch'},
  screen:{name:'Screen',station:'port',open:[...pickets,'battery'],load:'defence'},
  intercept:{name:'Intercept',station:'trail',open:[...pickets,'battery','forward'],load:'full'}
}
// Distances between ship centres in viewer axes (starboard, up, aft).
// The close stations mirror the original escort view. Trail is Guardian.
export const stations={
  solo:{name:'Solo',offset:null},
  port:{name:'Port',offset:[-56,8,20.1]},
  starboard:{name:'Starboard',offset:[56,8,20.1]},
  trail:{name:'Trail',offset:[-102,39,270]}
}
export const loads={watch:'Watch',drive:'Drive',defence:'Defence',full:'Full'}
// The shorter patrol has 360 watch hours available for 48 h recharges.
export const maxRecharges=Math.floor(360/48)
// The restricted watch bill leaves Okoro ashore. Preserve a transfer to Park.
export function officerFor(crew,officer){
  return crew===8&&officer==='Okoro'?'Tan':officer
}
export function readOrder(query=new URLSearchParams()){
  const option=(key,map,fallback)=>Object.hasOwn(map,query.get(key))?query.get(key):fallback
  const posture=option('posture',postures,'patrol')
  const flag=key=>query.get(key)==='1'
  const count=(key,max)=>Math.min(max,Math.max(0,Math.floor(Number(query.get(key)))||0))
  const crew=[6,8,10].includes(+query.get('crew'))?+query.get('crew'):10
  const used=count('used',96)
  const spentByBank=query.get('spentByBank')?.split(',').map(Number)
  return {posture,station:option('station',stations,'solo'),load:option('load',loads,'watch'),
    crew,...(validSpent(used,spentByBank)&&{spentByBank}),
    survivor:flag('survivor'),dash:option('dash',{none:1,fast:1,slow:1},'none'),legacy:flag('legacy'),outage:flag('outage'),
    officer:officerFor(crew,option('officer',{Tan:1,Okoro:1,Relief:1},'Tan')),hold:flag('hold'),used,isolate:flag('isolate'),
    lost:flag('lost'),mixed:flag('mixed'),heat:Math.round(count('heat',100)/5)*5,check:flag('check'),spent:flag('spent'),cycles:count('cycles',maxRecharges)}
}
const defaults=readOrder()
export function bridgeState(order,pose,os){
  // A scripted event reaches the watch only through a working observer.
  const observed=os?.sensors!==0||pickets.some(id=>pose[id]===1)
  const contact=!observed?'NO SIGNAL':order.posture==='intercept'?'K4 / 1.11 km':order.posture==='screen'?'B2 / 4.8 km':'CLEAR'
  const shield=order.lost?'LOST':pose.sled>0?'AWAY':order.check?'INSPECT':'READY'
  const officer=officerFor(order.crew,order.officer||'Tan')
  const refusal=officer==='Relief'?'DEFENCE ONLY':(order.crew||10)<10?'RESTRICTED':order.hold?'HOLD':'ON WATCH'
  return {...inventory(order,pose,os),shield,officer,refusal,contact}
}
// URL values describe the drill. A missing sled belongs to the local ship and
// survives bookmark changes, resetting the mission, inspection and recharging.
const lossKey='vigilant.r14.sled'
export function rememberLoss(lost){
 try{if(lost)localStorage.setItem(lossKey,'1');else localStorage.removeItem(lossKey)}catch{}
}
export function missing(){
 try{return localStorage.getItem('vigilant.r14.sled')==='1'}catch{return false}
}
export function writeOrder(q,order){
  if(validSpent(order.used,order.spentByBank))q.set('spentByBank',order.spentByBank.join(','))
  for(const k of Object.keys(defaults)){
    const value=k==='officer'?officerFor(order.crew,order.officer):order[k]
    if(value!==defaults[k])q.set(k,value===true?'1':value)
  }
}
export function matches(order,g){
  const p=postures[order.posture]
  return order.station===p.station&&fittings.every(id=>{
    const target=p.open.includes(id),a=g[id]
    return a.open===target&&(!a.members||a.members.every(m=>m.open===target))
  })
}
export function readiness(g){
  const observers=pickets.filter(id=>g[id].open&&g[id].progress===1).length
  let exposed=0
  for(const id of Object.keys(banks))if(g[id].open){
    for(const m of g[id].members)if(m.open&&m.progress===1)exposed+=m.count
  }
  const active=Object.values(g).some(a=>a.kind==='mission'&&(a.open||a.progress>0))
  return {observers,exposed,active}
}
function setEquipment(sys,ids,targets){
  const refused=[]
  for(const key of ids){
    const a=sys.g[key],open=targets.includes(key)
    if(!open&&!a.open&&!a.pending)continue
    if(!sys.request(key,open)){
      refused.push(a.title+' · '+(a.blocked||'unavailable'))
    }else if(open&&a.members){
      for(const m of a.members)if(!m.open)refused.push(m.name+' isolated')
    }
  }
  return refused
}
// The B shortcut must still close the working covers if an entire pair
// is tagged. A newly restored side waits for an explicit open request.
export function coversSelected(state){
  const g=state.gateIndex
  return covers.some(id=>g[id].open)&&covers.every(id=>g[id].members.every(m=>m.open||isolated(state,m)))
}
export function cycleCovers(state,sys){
  return setEquipment(sys,covers,coversSelected(state)?[]:covers)
}
export function applyPosture(state,sys,id){
  const p=postures[id]
  if(!p||state.missionStowed||state.eva?.locked)return false
  const refused=setEquipment(sys,fittings,p.open)
  Object.assign(state.order,{posture:id,station:p.station,load:p.load})
  state.lastPosture={order:state.order,refused}
  return state.lastPosture
}
export function stow(sys){
  for(const id of [...fittings,'sled'])sys.request(id,false)
}

// The shield and projector charge are separate. Only a fully withdrawn sled
// can use its charge. Recovery requires an explicit inspection acknowledgement.
export function sledStep(order,sled,command,inPort=false){
  if(order.lost){
    if(command==='replace'&&inPort){
      Object.assign(order,{lost:false,check:true,spent:false})
      rememberLoss(false)
    }
    return
  }
  if(command==='loss'&&sled.progress===1&&sled.open){
    Object.assign(order,{lost:true,check:true,spent:true})
    Object.assign(sled,{open:false,progress:0,pending:false})
    rememberLoss(true)
    return
  }
  if(command==='discharge'&&sled.open&&sled.progress===1&&!order.spent){
    order.spent=true
  }else if(!sled.open&&sled.progress===0){
    if(command==='inspect'&&order.check)order.check=false
    else if(command==='recharge'&&!order.check&&order.spent&&order.cycles<maxRecharges){
      order.spent=false
      order.cycles++
    }
  }
}
