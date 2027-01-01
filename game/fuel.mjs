// The exchange quotes credits per fifty tonnes. These are the ship's
// live torch tanks, independent of the TEU locks and of the ship's water.
import {orders,rating} from './power.mjs'

export const lot=50_000, reserve=800_000
export const pumpPrices={
  orbit:{ask:86,bid:44},jovian:{ask:62,bid:24},
  earth:{ask:109,bid:59},deep:{ask:140,bid:84}
}
export const pumpOrders=['buyFuel','sellFuel','replaceRods']
export const tonnes=kg=>(kg/1000).toLocaleString('en-US',{maximumFractionDigits:1})+' t'
const rods=2*rating.rod

// tradeQuote verifies the actual port and the exchange window first.
// Round the last partial fill up to the nearest credit, never overfill.
export function fuelQuote(s,place,type){
  const p=s.power,rate=pumpPrices[place]
  if(!p||!rate)return {reason:'Fuel pier unavailable.'}
  const charge=(price,kg)=>({price,kg,reason:price>s.trade.credits?'Short '+(price-s.trade.credits)+' cr.':''})
  if(type==='sellFuel'){
    return {price:rate.bid,kg:lot,reason:p.propellant<reserve+lot?'Keep 800 t in reserve.':''}
  }
  if(type==='buyFuel'){
    const kg=Math.max(0,Math.min(lot,rating.propellant-p.propellant))
    return kg>0?charge(Math.ceil(rate.ask*kg/lot),kg):{reason:'Tanks full.'}
  }
  if(type==='replaceRods'){
    const kg=rods-p.diamond
    if(kg<.1)return {reason:'Cartridges full.'}
    return charge(Math.ceil(kg*60),kg)
  }
  return {reason:'No such transfer.'}
}

function startPlants(p,kg){
  // A depleted core trips every breaker. Pick a working distribution on
  // a cold start. Preserve the pilot's allocations at all other times.
  if(p.diamond<=0)Object.assign(p,orders.balanced,{draw:orders.balanced.services})
  p.diamond=kg
}

export function transferFuel(s,type,{kg,price}){
  const p=s.power,t=s.trade
  if(type==='replaceRods'){
    t.credits-=price
    startPlants(p,rods)
    return 'Both reactor cartridges exchanged. Yard fee −'+price+' cr.'
  }
  const sale=type==='sellFuel'
  const amount=sale?price:-price
  p.propellant+=sale?-kg:kg
  t.credits+=amount
  t.profit+=amount
  return (sale?'Pumped ashore ':'Took aboard ')+tonnes(kg)+' of torch propellant. '+(sale?'+':'−')+price+' cr.'
}

// The pilot can always get off the drift, even on an empty credit line.
// A relief load is too small to sell and can never pay for another one.
export function tenderQuote(s){
  if(!s.power||s.view==='walk'||s.voyage?.outside||s.nav?.jumping||
    s.scoop?.active||s.approach?.active||s.mission?.result!=='playing')return
  const tanks=s.power.propellant<10_000,plants=s.power.diamond<.05
  if(!tanks&&!plants)return
  const price=s.voyage?.records?.directive14?0:Math.min(90,s.trade.credits)
  const load=[tanks&&'120 t of propellant',plants&&'an emergency cartridge pair'].filter(Boolean).join(' and ')
  return {tanks,plants,price,load}
}

export function callTender(s){
  const order=tenderQuote(s)
  if(!order)return
  if(order.tanks)s.power.propellant+=120_000
  if(order.plants)startPlants(s.power,1.04)
  s.trade.credits-=order.price
  const fee=order.price?'Charged '+order.price+' cr.':'The Service covered the call.'
  s.events.push({type:'log',speaker:'DSS · Relief tender',tone:'good',
    text:'Transfer complete. You have '+order.load+'. '+fee})
}
