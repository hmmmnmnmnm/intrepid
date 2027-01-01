import ratings from '../../docs/viewer/vigilant/guide/ratings.js'

// The guide retains 'r11' as the profile key for the current R13 fit.
const ship=ratings.profiles.r11
const {standby,transfer,fire,all,watchRecovery}=ratings.heatCheck()
const loads={watch:standby,drive:transfer,defence:fire,full:all}

// The independent order in duty.html has no formation shift. The optional
// 48-hour sled recharge runs alongside watch services, within the 16 days.
function patrol(){
 const days=76,jump=60*24,burn=12,defence=12
 const watch=days*24-jump-burn-defence
 const energy=jump*(100+ship.cruise)+burn*transfer.power+defence*fire.power+
   watch*standby.power
 const left=ratings.burn(ship.dry+ship.prop,burn,1,ship.torch)-ship.dry
 const diamond=ship.rods-energy*ratings.kgGWh
 const propShare=left/ship.prop,rodShare=diamond/ship.rods
 return {days,energy,left,diamond,propShare,rodShare,shiftMN:0,pass:Math.min(propShare,rodShare)>=.2}
}

// Return stores are a voyage budget. The instantaneous vacuum load and
// initial heat store are an independent preview, not another burn or debit.
export function project({posture='patrol',mixed=false,cycles=0,load='watch',heat=0}={}){
 const trip=posture==='patrol'?patrol():ratings.flight('r11',{mixed,top:false})
 const {left,propShare,shiftMN}=trip
 const energy=trip.energy+cycles*48*300
 const diamond=ship.rods-energy*ratings.kgGWh,rodShare=diamond/ship.rods
 const pass=trip.pass&&rodShare>=.2
 const {power,surplus,seconds:fromCold}=loads[load]??standby
 const fraction=Math.min(100,Math.max(0,heat))/100
 const seconds=fromCold===null?null:fromCold*(1-fraction)
 return {
   days:trip.days??trip.ledger.reduce((sum,leg)=>sum+leg.days,0),
   energy:energy/1000,left,diamond,propShare,rodShare,shiftMN,thrustLimit:ship.mn,pass,
   power,spare:ship.cap-power,surplus,seconds,recovery:watchRecovery*fraction,
   limit:load==='full'?Math.min(60,seconds):seconds
 }
}
