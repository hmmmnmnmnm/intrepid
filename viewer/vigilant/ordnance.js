// A switch requests a group, but every mount or bank has its own lockout,
// direction and measured stroke. Use service IDs throughout. aftP and aftS
// without the prefix are D1 pressure doors.
import spec from './ship.json' with {type:'json'}

export const banks={forward:12,aft:72,strike:48}
const magazines=Object.entries(banks).flatMap(([bank,n])=>['P','S'].map(side=>({
  station:'svc'+bank+side,bank,side,count:n/2,name:bank+' '+(side==='P'?'port':'starboard')
})))
const mounts=spec.hull.filter(f=>f.kind==='rail'||f.kind==='beam')
  .map(({station,kind,id})=>({station,name:kind+' '+id}))
const members={battery:mounts}
for(const id of Object.keys(banks))members[id]=magazines.filter(m=>m.bank===id)
export function actuators(id){
  return members[id]?.map(f=>({...f,open:false,progress:0}))
}
export function isolated(state,m){
  return !!state.os?.isolated?.[m.station]||(m.station==='svcaftP'&&!!state.order?.isolate)
}

export function validSpent(used,spent){
  return Array.isArray(spent)&&spent.length===magazines.length&&
    spent.every((n,i)=>Number.isInteger(n)&&n>=0&&n<=magazines[i].count)&&
    spent.reduce((n,v)=>n+v,0)===used
}
function ledger(order){
  if(validSpent(order.used,order.spentByBank))return order.spentByBank
  // Old bookmarks only had a total. Allocate it once in the same fore,
  // aft, long-range order used by TEST, independent of subsequent tags.
  let left=order.used||0
  return magazines.map(({count})=>{
    const n=Math.min(left,count)
    left-=n
    return n
  })
}
export function inventory(order,pose,os){
  const state={order,os},spent=ledger(order)
  let fitted=0,aboard=0,locked=0,open=0,exposed=0
  const cells=magazines.map((m,i)=>{
    const loaded=m.count-spent[i],inhibited=isolated(state,m)
    const t=pose[m.station]??pose[m.bank]??0
    fitted+=m.count
    aboard+=loaded
    if(inhibited)locked+=loaded
    else if(t===1){open+=m.count;exposed+=loaded}
    const stroke=t===1?100:t>0?Math.max(1,Math.min(99,Math.round(t*100))):0
    return {bank:m.bank,side:m.side,loaded,inhibited,stroke}
  })
  let trained=0,available=0
  for(const m of mounts)if(!isolated(state,m)){
    available++
    if((pose[m.station]??pose.battery)===1)trained++
  }
  return {fitted,aboard,isolated:locked,ready:aboard-locked,open,exposed,cells,
    trained,available,blocked:!available}
}

// The same release check drives Mission's disabled state, its SCS command
// and Defence TEST. A close order cuts permission before the next frame.
function eligible(s,c){
  return !c.inhibited&&c.stroke===100&&s.gateIndex[c.bank].open
}
export function exerciseRefusal(s,b){
  if(s.eva?.locked)return 'Recover the EVA team first'
  if(s.missionStowed)return 'Equipment stowed for this location'
  if(b.refusal!=='ON WATCH')return b.refusal
  if(s.order.used+4>96)return 'Reload drill · 96-round limit'
  if(b.ready<4)return 'Fewer than 4 accessible rounds'
  if(b.cells.reduce((n,c)=>n+(eligible(s,c)?c.loaded:0),0)<4)return 'Fully open covers over 4 loaded rounds'
  return ''
}
export function exercise(s,action,b){
  if(action==='clear'){
    s.order.used=0
    delete s.order.spentByBank
    return ''
  }
  if(action!=='use')return 'Unknown exercise command'
  const reason=exerciseRefusal(s,b)
  if(reason)return reason
  let left=4
  const spent=ledger(s.order).slice()
  for(const [i,c] of b.cells.entries())if(eligible(s,c)){
    const n=Math.min(left,c.loaded)
    spent[i]+=n
    left-=n
    if(!left)break
  }
  s.order.spentByBank=spent
  s.order.used+=4
  return ''
}
