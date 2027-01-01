import ratings from '../../docs/viewer/vigilant/guide/ratings.js'

// The guide retains 'r11' as the profile key for the current R15 fit.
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
export function project({posture='patrol',mixed=false,cycles=0,load='watch',heat=0,crew=10,survivor=false,dash='none',legacy=false,outage=false,hold=false,officer='Tan'}={}){
 const joint=posture!=='patrol'
 const ahead=ratings.fit.reference
 const trip=!joint?patrol():ratings.flight('r11',{mixed,top:false,ahead,sprintEnabled:!legacy})
 const days=joint?90:76
 const food=ratings.fit.food-crew*days-(survivor?14:0)
 const rescue=ratings.diversion(ship,trip.left,dash==='slow'?5:10,dash==='slow'?1:.5)
 const left=dash==='none'?trip.left:rescue.left
 const propShare=left/ship.prop
 const {shiftMN}=trip
 const energy=trip.energy+cycles*48*300+(dash==='none'?0:rescue.power)
 const usable=ship.rods-(outage?4.42:0),capacity=ship.cap-(outage?450:0)
 const diamond=usable-energy*ratings.kgGWh,rodShare=diamond/usable
 const reasons=[]
 if(crew<8)reasons.push('Ferry crew only')
 else if(crew<10&&joint)reasons.push('Relief crew required')
 if(hold||officer==='Relief')reasons.push('Command hold')
 if(shiftMN>(trip.allowed||ship.mn))reasons.push('Thrust limit')
 if(joint&&legacy)reasons.push('10 g governor')
 if(joint&&capacity<trip.maxGW)reasons.push('Restore fourth plant')
 const hot=ratings.heatCheck().shiftPeak+heat*.2
 if(joint&&hot>20)reasons.push('Cool before shift')
 if(food<0)reasons.push('Food exhausted')
 if(propShare<.2)reasons.push('Propellant floor')
 if(rodShare<.2)reasons.push('Diamond floor')
 const pass=trip.pass&&!reasons.length
 const first=reasons[0]||('Food · '+(food/crew).toFixed(1)+' spare days')
 const {power,surplus,seconds:fromCold}=loads[load]??standby
 const fraction=Math.min(100,Math.max(0,heat))/100
 const seconds=fromCold===null?null:fromCold*(1-fraction)
 return {
   days,food,first,reasons,rescue,ahead,crew,
   energy:energy/1000,left,diamond,propShare,rodShare,shiftMN,thrustLimit:trip.allowed||ship.mn,sprint:ratings.pursuit('r11',120,!legacy),scout:ratings.pursuit('intrepid'),pass,
   power,usable,capacity,spare:capacity-power,surplus,seconds,recovery:watchRecovery*fraction,
   limit:load==='full'?Math.min(60,seconds):seconds
 }
}
