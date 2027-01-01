// Layout.json spans. The crown pair take 50 t per liner. The remaining
// load follows the flooded volume, with asymmetric bays at B2 and B7.
import ratings from '../../docs/viewer/vigilant/guide/ratings.js'
const ship=ratings.profiles.r11
export const spans=[
  [30.73,35.05,6.09,3.44],[40.13,49.95,2.79,4.60,4.23],
  [52.26,56.56,7.02,4.60],[56.80,61.04,7.02,4.60],[62.80,70.87,2.94,3.50],
  [43.84,47.82,6.51,2.36],[40.13,42,4.28,4.60,2.90,43.43]
]
const volumes=spans.map(([a,b,w,h,s=w,t=b])=>[w,s].map((width,i)=>
  (width-.16)*(h-.16)*((i?t:b)-a-.16)))
const lower=volumes.reduce((sum,[p,s],i)=>i===5?sum:sum+p+s,0)
export const load=volumes.map((pair,i)=>pair.map(v=>i===5?50:(ship.prop-100)*v/lower))
export const beds=spans.flatMap((_,i)=>['B'+(i+1)+'P','B'+(i+1)+'S'])
export const fullStock=Object.fromEntries(beds.map((id,i)=>[id,load[i>>1][i%2]]))
export const floor={propellant:ship.prop/5,diamond:ship.rods/5}
const epsilon=1e-9

export function weigh(o){
 let total=0,available=0,count=0
 for(const id of beds){
   const t=o.stock[id]
   total+=t
   if(o.feeds[id]&&t>0){available+=t;count++}
 }
 o.propellant=Math.abs(total-ship.prop)<epsilon?ship.prop:Math.abs(total-floor.propellant)<epsilon?floor.propellant:total
 o.connected=count===beds.length?o.propellant:available
 o.beds=count
}
export const diamondStop=o=>o&&!o.override?.diamond&&o.rods<=floor.diamond+epsilon?'Diamond reserve · authorise diamond in Plant':''
export function reserveStop(o){
 if(!o.override.propellant&&o.propellant<=floor.propellant)return '240 t reserve · authorise propellant in Plant'
 return diamondStop(o)
}
// Equal flow per open water/graphite pair. If the smallest bed runs dry,
// return only the mass actually delivered during that fraction of the step.
// The governor sees the new feed count immediately and rerates the next step.
export function draw(o,request){
 const limit=o.override.propellant?o.propellant:o.propellant-floor.propellant
 let share=Math.min(request,limit)/o.beds
 for(const id of beds)if(o.feeds[id]&&o.stock[id])share=Math.min(share,o.stock[id])
 const delivered=share*o.beds
 for(const id of beds)if(o.feeds[id]&&o.stock[id])o.stock[id]-=share
 weigh(o)
 return delivered
}

export const socketByPlant={FP:'reactP',AP:'reactP2',FS:'reactS',AS:'reactS2'}
export const couplings=['fuelP','fuelS']
const doors=Object.values(socketByPlant)
export const seals=[...couplings,...doors]
export const active=g=>!!(g&&(g.open||g.pending||g.progress>0))
export const sealed=g=>!active(g)
export function departureReason(gates){
 const id=seals.find(k=>active(gates[k]))
 return id?'Seal '+gates[id].title+' before departure · Systems / Service':''
}
export function groundReason(id,gates,o){
 if(doors.some(k=>k!==id&&active(gates[k])))return 'Seal the open cartridge door first'
 if(couplings.includes(id))return ''
 if(couplings.some(k=>active(gates[k])))return 'Cap both water and carbon lines first'
 const plant=Object.keys(socketByPlant).find(k=>socketByPlant[k]===id)
 if(o?.plants?.[plant]!==false)return 'Stop converter '+plant+' first'
 return ''
}
