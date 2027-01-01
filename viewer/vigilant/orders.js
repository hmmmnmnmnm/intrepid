// Presets set actual equipment targets. A manual change keeps the voyage
// plan and never commands the independent Hammerfall exercise.
export const banks={forward:72,aft:72,strike:48}
export const pickets=['picketP','picketS']
const fittings=[...pickets,'battery',...Object.keys(banks)]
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
export function readOrder(query=new URLSearchParams()){
  const option=(key,map,fallback)=>Object.hasOwn(map,query.get(key))?query.get(key):fallback
  const posture=option('posture',postures,'patrol')
  const flag=key=>query.get(key)==='1'
  const count=(key,max)=>Math.min(max,Math.max(0,Math.floor(Number(query.get(key)))||0))
  return {posture,station:option('station',stations,'solo'),load:option('load',loads,'watch'),
    mixed:flag('mixed'),heat:Math.round(count('heat',100)/5)*5,check:flag('check'),spent:flag('spent'),cycles:count('cycles',maxRecharges)}
}
const defaults=readOrder()
export function writeOrder(q,order){
  for(const k of Object.keys(defaults)){
    if(order[k]!==defaults[k])q.set(k,order[k]===true?'1':order[k])
  }
}
export function matches(order,g){
  const p=postures[order.posture]
  return order.station===p.station&&fittings.every(id=>g[id].open===p.open.includes(id))
}
export function readiness(g){
  const observers=pickets.filter(id=>g[id].open&&g[id].progress===1).length
  let exposed=0
  for(const [id,count] of Object.entries(banks))if(g[id].open&&g[id].progress===1)exposed+=count
  const active=Object.values(g).some(a=>a.kind==='mission'&&(a.open||a.progress>0))
  return {observers,exposed,active}
}
export function applyPosture(state,sys,id){
  const p=postures[id]
  if(!p||sys.g.forward.blocked)return false
  for(const key of fittings)sys.request(key,p.open.includes(key))
  Object.assign(state.order,{posture:id,station:p.station,load:p.load})
  return true
}
export function stow(sys){
  for(const id of [...fittings,'sled'])sys.request(id,false)
}

// The shield and projector charge are separate. Only a fully withdrawn sled
// can use its charge. Recovery requires an explicit inspection acknowledgement.
export function sledStep(order,sled,command){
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
