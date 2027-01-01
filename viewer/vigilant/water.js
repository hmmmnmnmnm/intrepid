// One live domestic account, in litres. Torch water never enters this book.
import ratings from '../../docs/viewer/vigilant/guide/ratings.js'
import spec from './ship.json' with {type:'json'}
export const tanks={potable:600,grey:150,cassette:30}
export const yieldFraction=.94
export const processRate=.04
// Include the full 440 mm sweep and a standing person's clearance.
export function filterPath(side,x,z){
 const {center:[u,,w],stroke}=spec.levels.service.cartridges[side]
 return z>=w+.16&&z<=w+stroke+.285&&Math.abs(x-u)<.34
}
export const branch=id=>id.endsWith('S')?'S':'P'
export const supplied=(o,id)=>o.supply&&o.branches[branch(id)]
export const treating=o=>o.recovery&&o.sample
export function waterState(){
 return {water:tanks.potable,waste:0,cassette:0,recovery:true,supply:true,sample:true,
   branches:{P:true,S:true},drawn:0,returned:0,reject:0,bagged:0,consumed:0}
}
export function exchange(o){
 o.bagged+=o.cassette
 o.cassette=0
}
export function serviceWater(o){
 // The apron crew takes sealed waste and empties both traps. Start a
 // new leg at full capacity, retaining the operator's valve positions.
 o.water=tanks.potable
 o.waste=o.cassette=o.returned=o.drawn=o.reject=o.bagged=o.consumed=0
}
export function dispense(o,gross,grey,black,drink){
 if(o.water+1e-8<gross)return 'Potable tank low'
 if(o.waste+grey>tanks.grey+1e-8)return 'Grey tank full'
 if(o.cassette+black>tanks.cassette+1e-8)return 'Exchange the toilet cassette'
 o.water=Math.max(0,o.water-gross)
 o.drawn+=gross
 o.waste+=grey
 o.cassette+=black
 o.consumed+=drink
 return ''
}
export function recover(o,dt){
 if(!treating(o)||!o.waste)return
 const treated=Math.min(o.waste,processRate*dt,(tanks.potable-o.water)/yieldFraction)
 const reclaimed=treated*yieldFraction
 o.returned+=reclaimed
 o.water+=reclaimed
 o.waste-=treated
 o.reject+=treated-reclaimed
}

// Projections use the actual starting levels but leave all controls and
// stores untouched. Of 3 L for meals and drinks, assume 2.85 L returns
// indirectly as condensate and distillate. The live viewer models no
// physiology. A manual pour there debits the entire cup.
function daily(o,people,rationed){
 const gross=(rationed?6:8)*people,black=.30*people,drink=.15*people
 if(!o.supply||!o.branches.P&&!o.branches.S)return 'Water supply isolated'
 if(!o.air)return 'Restore air return'
 return dispense(o,gross,gross-black-drink,black,drink)
}
export function holdTrial(o,people,rationed=true){
 const stock={...o}
 const reason=daily(stock,people*2,rationed)
 return {reason,water:stock.water,waste:stock.waste,cassette:stock.cassette}
}

export function patrolTrial(o,{days=90,crew=10,passenger=14,port=45,outage=2,rationed=true}={}){
 const stock={...o}
 let exchanges=0,peopleDays=0,unloaded=0
 for(let day=1;day<=days;day++){
   const people=crew+Number(day>days-passenger)
   const hold=day>days-outage
   // Exchange ahead of a watch. Never count a full cassette twice or
   // send its contents through the grey plant.
   if(stock.cassette+.30*people>tanks.cassette+1e-8){exchange(stock);exchanges++}
   const reason=daily(stock,people,hold&&rationed)
   if(reason)return {reason,day,stock}
   peopleDays+=people
   if(!hold)recover(stock,86400)
   if(day===port){
     unloaded+=stock.waste+stock.cassette+stock.bagged+stock.reject
     serviceWater(stock)
   }
 }
 const food=ratings.fit.food-peopleDays
 return {reason:food<0?'Food exhausted':'',peopleDays,food,stock,exchanges,unloaded}
}
