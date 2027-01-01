import assert from 'node:assert/strict'
import test from 'node:test'
import {createGame} from '../core.mjs'
import {planLoad} from '../freight.mjs'
import {GOODS,PORTS,rates,tickTrade} from '../trade.mjs'

test('the purser keeps the survey fee and chooses a mixed load when the next filter pays less',()=>{
  const s=createGame(),before=structuredClone(s)
  const {best,offers,cell}=planLoad(s,'orbit','jovian')
  assert.equal(cell,120)
  assert.equal(best.profit,428)
  assert.deepEqual(best.items.map(line=>[line.good.id,line.count]),[['filters',7],['tea',1]])
  assert.equal(offers.find(o=>o.good.id==='filters').margin,74)
  assert.deepEqual(s,before)
  assert.equal(planLoad(s,'orbit','orbit'),undefined)
  assert.equal(planLoad(s,'unknown','earth'),undefined)
})

test('each suggested load can be bought at the advertised cost and sold at the next port for the forecast profit',()=>{
  for(const from of Object.keys(PORTS))for(const to of Object.keys(PORTS)){
    if(from===to)continue
    const s=createGame('sandbox')
    s.landed=false
    s.voyage.docked=true
    s.place=from
    tickTrade(s,0)
    const {best}=planLoad(s,from,to)
    const start=s.trade.credits
    const orders=type=>best.items.map(x=>({type,id:x.good.id,qty:x.count}))
    tickTrade(s,0,{actions:orders('buy')})
    assert.equal(s.trade.credits,start-best.outlay)
    s.place=to
    tickTrade(s,0,{actions:orders('sell')})
    assert.equal(s.trade.profit,best.profit)
    assert.equal(s.trade.credits,start+best.profit)
  }
})

test('quotes handle a sold-out quay, an empty account and a hold full of bonded and private freight',()=>{
  const s=createGame()
  s.trade.stock.orbit.filters=0
  const plan=()=>planLoad(s,'orbit','jovian')
  assert.equal(plan().offers[0].buy,null)
  assert.equal(plan().offers[0].margin,null)
  assert.equal(plan().best.items[0].good.id,'tea')
  s.trade.credits=129
  assert.equal(plan().best.used,0)
  s.trade.cell=true
  s.trade.contract={qty:2}
  s.trade.cargo.helium=5
  assert.equal(plan().best.used,1)
  s.trade.cargo.helium=6
  assert.equal(plan().best.used,0)
  assert.equal(plan().offers.length,5)
})

test('the planner matches exhaustive pricing for tight budgets and partial holds',()=>{
  const s=createGame('sandbox')
  for(const [from,to] of [['jovian','deep'],['orbit','jovian'],['deep','earth'],['earth','orbit']]){
    for(const credits of [90,165,345,750])for(const locked of [0,2,5]){
      s.trade.credits=credits
      s.trade.cargo.seeds=locked
      let max=0,least=0
      function consider(i,count,spent,net){
        if(spent>credits)return
        if(i===GOODS.length){
          if(net>max||net===max&&spent<least){max=net;least=spent}
          return
        }
        const good=GOODS[i]
        for(let n=0;n+count<=8;n++){
          const {buy}=rates(s.trade,from,good,n)
          if(buy===null)continue
          consider(i+1,count+n,spent+buy,net+rates(s.trade,to,good,n).sell-buy)
        }
      }
      consider(0,locked,0,0)
      const {best}=planLoad(s,from,to)
      assert.equal(best.profit,max)
      assert.equal(best.outlay,least)
    }
  }
})
