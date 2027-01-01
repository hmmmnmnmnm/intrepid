// Make up a loose-cargo manifest from the latest station bulletins. Quote
// whole stacks at the exchange's stepped rates, including both sets of fees.
// Five cargoes and eight locks give at most 1,287 different allocations.
import {CELL_PRICE,GOODS,PORTS,hold,rates} from './trade.mjs'
import {pumpPrices} from './fuel.mjs'

export function planLoad(s,from,to){
  if(!Object.hasOwn(PORTS,from)||!Object.hasOwn(PORTS,to)||from===to)return
  const t=s.trade,{free}=hold(t)
  const cell=!t.cell&&from==='orbit'&&s.mode==='campaign'?Math.min(CELL_PRICE,t.credits):0
  const budget=t.credits-cell
  const offers=[],choices=[]
  for(const good of GOODS){
    const options=[]
    for(let count=1;count<=Math.max(free,1);count++){
      const {buy}=rates(t,from,good,count)
      const {sell}=rates(t,to,good,count)
      const margin=buy===null?null:sell-buy
      if(count===1)offers.push({good,buy,sell,margin})
      // The next container of the same kind always costs at least as much
      // as this one did and can fetch no more on delivery.
      if(buy===null||buy>budget||count>free||margin<=(options.at(-1)?.margin??0))break
      options.push({good,count,buy,margin})
    }
    if(options.length)choices.push(options)
  }
  let best={profit:0,outlay:0,used:0,items:[]}
  const items=[]
  function price(i,used,outlay,profit){
    if(profit>best.profit||profit===best.profit&&outlay<best.outlay){
      best={profit,outlay,used,items:items.slice()}
    }
    if(used===free||i===choices.length)return
    price(i+1,used,outlay,profit)
    for(const line of choices[i]){
      if(line.count+used>free||line.buy+outlay>budget)break
      items.push(line)
      price(i+1,used+line.count,outlay+line.buy,profit+line.margin)
      items.pop()
    }
  }
  price(0,0,0,0)
  return {free,cell,budget,offers,best}
}

const signed=x=>x===null?'—':x<0?'−'+(-x):x?'+'+x:'0'
const cities=Object.keys(PORTS)

export function bindMarkets(root,s,make){
  const route=make('div','trade-route')
  function station(label,id){
    const field=make('label','',label)
    const select=make('select')
    select.dataset.port=id
    for(const key of cities){
      const option=make('option','',PORTS[key].short)
      option.value=key
      select.append(option)
    }
    field.append(select)
    route.append(field)
    return select
  }
  const source=station('Load at','from')
  const swap=make('button','','⇄')
  swap.type='button'
  swap.title='Reverse route'
  swap.setAttribute('aria-label','Reverse route')
  route.append(swap)
  const target=station('Deliver to','to')
  const quote=make('div','trade-quote')
  quote.setAttribute('aria-live','polite')
  root.append(route,quote)
  let lastFrom,lastTo
  function update(from,to){
    lastFrom=from
    lastTo=to
    source.value=from
    target.value=to
    const {free,cell,offers,best}=planLoad(s,from,to)
    const {used,profit,outlay,items}=best
    const recommendation=make('div','load-order')
    const summary=make('div','')
    summary.append(make('b','',profit?'+'+profit+' cr':'No load'),make('span','',outlay+' cr cost   ·   '+used+' of '+free+' TEU'))
    recommendation.append(summary,make('span','',profit?items.map(o=>o.count+' × '+o.good.name).join('   ·   '):
      !free?'All locks occupied. Sell cargo or deliver a consignment.':'No profitable purchase within budget. Check the sealed hauls.'))
    const table=make('table')
    const header=make('tr')
    for(const label of ['Per TEU','Buy','Sell','Net'])header.append(make('th','',label))
    const body=make('tbody')
    function add(name,buy,sell,margin,cls=''){
      const row=make('tr',cls)
      row.append(make('th','',name),make('td','',buy===null?'Out':String(buy)),make('td','',String(sell)),
        make('td',margin>0?'gain':margin<0?'loss':'',signed(margin)))
      body.append(row)
    }
    for(const {good,buy,sell,margin} of offers)add(good.name,buy,sell,margin)
    const ask=pumpPrices[from].ask,bid=pumpPrices[to].bid
    add('Torch fuel · 50 t',ask,bid,bid-ask,'fuel-line')
    const head=make('thead')
    head.append(header)
    table.append(head,body)
    const info=make('p','',(cell?cell+' cr held for a survey cell. ':'')+
      'Direct route, before flight costs. The first unit sets the opening price. Each extra unit changes it. Fuel uses separate tanks.')
    quote.replaceChildren(recommendation,table,info)
  }
  const local=Object.hasOwn(PORTS,s.place)?s.place:'orbit'
  update(local,PORTS[local].to)
  swap.addEventListener('click',()=>update(target.value,source.value))
  source.addEventListener('change',()=>update(source.value,source.value===target.value?lastFrom:target.value))
  target.addEventListener('change',()=>update(source.value===target.value?lastTo:source.value,target.value))
}
