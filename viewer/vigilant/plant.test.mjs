import {test} from 'node:test'
import assert from 'node:assert/strict'
import {systems} from './systems.js'
import {createSCS,beds,plants} from './scs.js'
import {fixtures} from './fixtures.js'
import {readOrder} from './orders.js'
import {reading} from './instruments.js'
import {floor,fullStock,socketByPlant,couplings,seals,sealed} from './plant.js'
import {holdTrial,patrolTrial,tanks,processRate,recover} from './water.js'

function setup(crew=10){
 const s={order:{...readOrder(),crew},environment:'earth',pose:{},mode:'orbit',position:[0,0,0]}
 const sys=systems(s)
 sys.configure('earth')
 const c=createSCS(s,fixtures,sys)
 const set=id=>assert.equal(c.command(id),'',id)
 return {...c,set,s,sys,g:sys.g,o:c.os,d:c.os.drive}
}
function near(a,b){assert(Math.abs(a-b)<1e-6,a+' != '+b)}
function balanced(o){
 near(o.water+o.drawn,tanks.potable+o.returned)
 near(o.water+o.waste+o.cassette+o.consumed+o.reject+o.bagged,tanks.potable)
}

for(const [id,tonnes] of [['B2P','106.39'],['B7P','29.50']]){
 test(id+' alone at 1 g for six hours runs dry and trips without moving any isolated gauge',()=>{
   const {o,d,s,set,command,tick}=setup()
   assert.equal(o.stock[id].toFixed(2),tonnes)
   for(const k of beds)if(k!==id)set('feed:'+k)
   near(o.connected,fullStock[id])
   near(o.propellant,1200)
   set('thrust:1')
   near(d.thrust,3262*9.80665/1000)
   tick(21600)
   near(o.connected,0)
   near(o.propellant,1200-fullStock[id])
   assert.deepEqual(o.stock,{...fullStock,[id]:0})
   const plate=reading('FEED '+id[1],s)
   assert.equal(plate.stock[id[1]-1][0],0)
   near(plate.stock[id[1]-1][1],+fullStock[id.slice(0,-1)+'S'].toFixed(3))
   for(const key of ['pilot','reliefFlight']){
     const r=reading(key,s)
     assert.equal(r.left,o.propellant.toFixed(1))
     assert.equal(r.thrust,'0.0')
   }
   assert.equal(d.setting,0)
   assert.match(command('thrust:1'),/stocked bed/)
   set('feed:B1S');set('thrust:1');tick(2)
   assert(o.stock.B1S<fullStock.B1S)
   near(o.stock[id],0)
 })
}

test('independent twenty percent floors protect fuel and diamond and reset on shore service',()=>{
 const {o,d,sys,set,command,tick,permitted}=setup()
 for(const k of ['diamond','propellant'])assert(command('reserve:'+k))
 set('thrust:10');tick(5000)
 near(o.propellant,240)
 near(o.connected,240)
 assert.equal(d.setting,0)
 assert.match(command('thrust:1'),/240 t/)
 set('reserve:propellant');set('thrust:1')
 tick(3)
 assert(o.propellant<240)
 for(const k of plants)o.cartridges[k]=floor.diamond/4
 tick(.2)
 assert.equal(d.setting,0)
 assert.match(command('thrust:1'),/Diamond/)
 assert.match(permitted('warp'),/Diamond/)
 assert(!sys.request('battery',true))
 assert.equal(o.power,22)
 set('reserve:diamond');set('thrust:1')
 assert(d.thrust)
 sys.configure('berth',true,couplings)
 set('shore')
 assert(!o.override.propellant&&o.override.diamond)
 for(const k of couplings)assert(sys.request(k,false))
 sys.tick(3)
 set('plant:FP')
 assert(sys.request('reactP',true))
 sys.tick(3)
 set('reload:FP')
 assert(!o.override.diamond)
})

test('a port call requires two lines, an explicit fill, four independent exchanges and six proven seals',()=>{
 const {o,g,sys,s,set,command,permitted,tick}=setup()
 set('thrust:10');set('tapG:cold');tick(10);set('tapG:stop')
 assert(o.propellant<1200&&o.water<600)
 const fuel=o.propellant,water=o.water
 sys.configure('berth',true,seals,{camera:true})
 assert(seals.every(k=>sealed(g[k])))
 for(const k of plants)assert(!sys.request(socketByPlant[k],true))
 for(const k of couplings)assert(sys.request(k,true))
 assert(command('shore'))
 sys.tick(4)
 near(o.propellant,fuel);near(o.water,water)
 assert(permitted('earth'))
 assert.equal(sys.configure('earth',true),false)
 assert.equal(s.environment,'berth')
 sys.configure('berth',true,[],{restoring:true})
 assert(couplings.every(k=>g[k].progress===1))
 set('shore')
 assert.deepEqual(o.stock,fullStock)
 near(o.water,600)
 balanced(o)
 for(const k of couplings)assert(sys.request(k,false))
 sys.tick(.1)
 set('plant:FP');set('plant:FS')
 assert(!sys.request('reactP',true))
 assert(permitted('moon'))
 sys.tick(3)
 for(const k of plants){
   const door=socketByPlant[k]
   if(o.plants[k])set('plant:'+k)
   assert(sys.request(door,true))
   assert(command('reload:'+k))
   assert(command('plant:'+k))
   sys.tick(4)
   assert(!sys.request('fuelS',true))
   for(const j of plants)if(k!==j)assert(!sys.request(socketByPlant[j],true))
   sys.configure('berth',true,seals,{restoring:true})
   assert.deepEqual(seals.filter(k=>!sealed(g[k])),[door])
   set('reload:'+k)
   near(o.cartridges[k],4.42)
   assert(sys.request(door,false))
   sys.tick(.1)
   assert(command('plant:'+k))
   assert(permitted('earth'))
   sys.tick(4)
   set('plant:'+k)
 }
 assert(seals.every(k=>sealed(g[k])))
 assert.equal(permitted('earth'),'')
 sys.configure('earth')
 assert.equal(s.environment,'earth')
})

test('wet branches, sample hold, exchange and both bridges follow one mass balance',()=>{
 const {s,o,set,tick,command}=setup()
 set('sample');set('tapP:warm');set('tapS:cold');set('washer');set('tea');set('toiletS')
 tick(1)
 set('branch:P')
 assert.equal(o.fixtures.tapP,0)
 assert.equal(o.fixtures.washer,0)
 assert.equal(o.fixtures.tea,0)
 assert(command('tapP:cold'))
 assert.equal(o.mix.tapP,'warm')
 for(const id of ['tapP','tapG','washer','tea','toiletR','showerR'])assert(command(id),id)
 assert(o.fixtures.tapS>0)
 tick(2)
 near(o.cassette,.30)
 near(o.waste,.065*4+.12)
 near(o.consumed,.05)
 near(o.returned,0)
 balanced(o)
 set('branch:S')
 assert(!o.fixtures.tapS)
 assert(command('toiletS'))
 set('branch:P');set('cassette')
 near(o.bagged,.30)
 for(const key of ['pilot','reliefFlight']){
   const r=reading(key,s)
   assert.equal(r.treating,false)
   assert.equal(r.water,o.water.toFixed(1))
   assert.equal(r.grey,o.waste.toFixed(1))
 }
 set('sample');tick(15)
 near(o.returned,.38*.94);near(o.reject,.38*.06);near(o.waste,0)
 balanced(o)
})

for(const crew of [10,8])test(crew+' plus survivor, 48 h hold, restoration, delay and no-service refusal',()=>{
 const {o,set,tick}=setup(crew)
 const prior=structuredClone(o)
 const full=holdTrial(o,crew+1,false)
 if(crew===10)assert.match(full.reason,/Grey/)
 else near(full.waste,135.9)
 const hold=holdTrial(o,crew+1)
 near(hold.water,600-12*(crew+1));near(hold.waste,11.1*(crew+1));near(hold.cassette,.6*(crew+1))
 for(const days of [76,90,91,95]){
   const passenger=days===76?0:14
   assert.match(patrolTrial(o,{days,crew,passenger,port:0}).reason,/Potable/)
   const result=patrolTrial(o,{days,crew,passenger})
   const {stock}=result
   assert.equal(result.food,960-crew*days-passenger)
   assert.equal(result.reason,result.food<0?'Food exhausted':'')
   assert(result.exchanges>0&&result.unloaded>0)
   balanced(stock)
   if(days===76)near(stock.water,crew===10?218.13:294.504)
   if(days===90){
     near(stock.water,crew===10?68.874:170.532)
     near(stock.cassette,crew===10?19.8:27)
     near(stock.waste,crew===10?122.1:99.9)
     near(stock.bagged,crew===10?119.4:85.2)
     near(stock.reject,crew===10?200.226:161.268)
     recover(stock,stock.waste/processRate)
     near(stock.waste,0)
     balanced(stock)
   }
 }
 assert.deepEqual(o,prior)
 set('recovery')
 set('showerP');tick(30)
 const live=holdTrial(o,crew+1)
 near(live.water,hold.water-3.3);near(live.waste,hold.waste+3.3)
 set('recovery');set('air')
 assert.match(holdTrial(o,crew+1).reason,/air/)
 tick(crew===10?122:152)
 assert(o.air&&o.airReserve>=80)
 balanced(o)
})

test('A3 cartridge travel is isolated, clear of the crew and complete before either restart',()=>{
 const {o,sys,s,set,tick,command}=setup()
 Object.assign(s,{zone:'service',mode:'walk',position:[3.893,.5,62]})
 assert(command('filter:S'))
 set('recovery')
 assert.match(command('filter:S'),/Stand clear/)
 s.position[0]=6.583
 set('filter:S')
 assert(!sys.canWalk(3.893,62))
 tick(1);near(o.pull.S,.5)
 assert(command('recovery'))
 tick(1);near(o.pull.S,1)
 set('filter:S');tick(1)
 assert(command('recovery'))
 tick(1);set('recovery')
 assert(command('filter:P'))
 set('air');set('filter:P');tick(2)
 near(o.pull.P,1)
 tick(120)
 near(o.pull.P,0)
 assert(o.air)
})
