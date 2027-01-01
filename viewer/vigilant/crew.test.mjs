import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Scene,Box3,Vector3} from 'three'
import {systems} from './systems.js'
import {createSCS} from './scs.js'
import {readOrder} from './orders.js'
import {berths,exceptions,berthFeed,carryMeal} from './crew.js'
import {bunkHit,mountCrew,fallPosition} from './crew-visual.js'
import {reading} from './instruments.js'
import {planClimb,advanceClimb} from './safe-passage.js'
import {route} from './views.js'
import spec from './ship.json' with {type:'json'}

function setup(){
 const s={order:readOrder(),environment:'earth',pose:{},mode:'orbit',position:[0,0,0]}
 const sys=systems(s)
 sys.configure('earth')
 const c=createSCS(s,['ovenA','ovenB','ovenG'].map(id=>({id})),sys)
 const set=id=>assert.equal(c.command(id),'',id)
 const fail=(id,re)=>assert.match(c.command(id),re,id)
 const visit=id=>{
   const v=route(id)
   Object.assign(s,{id,view:v,mode:'walk',zone:v.zone||'deck',position:v.eye.slice()})
 }
 const advance=seconds=>{sys.tick(seconds);c.tick(seconds)}
 return {...c,s,sys,set,fail,visit,advance,read:key=>reading(key,s),...c.os.crew}
}
test('all ten shutters cut both ordinary channels while carrying addressed priority traffic',()=>{
 const {s,sys,set,advance}=setup()
 for(let n=1;n<=10;n++){
   assert.ok(sys.request('privacy'+n,true))
   assert.equal(berthFeed(s,n).audio,null)
 }
 advance(2)
 sys.configure('earth',true)
 for(let n=1;n<=berths.length;n++){
   set('privacy:'+n)
   assert.equal(s.pose['privacy'+n],1)
   for(const event of Object.keys(exceptions)){
     set('privacy:'+event)
     assert.deepEqual(berthFeed(s,n),{muted:true,picture:null,audio:null,priority:event})
     assert.equal(berthFeed(s,n===1?2:1).priority,'')
     advance(10)
     assert.equal(berthFeed(s,n).priority,'')
   }
   sys.request('privacy'+n,false)
   advance(1);assert.equal(berthFeed(s,n).audio,null)
   advance(1);assert.ok(berthFeed(s,n).audio&&berthFeed(s,n).picture)
 }
 for(let n=1;n<=10;n++){
   const upper=n>6,side=upper?n<9?-1:1:n<4?-1:1
   const x=upper?side*7.57-.125:side*7.402
   const y=upper?spec.levels.upper.deck+.711+((n-7)%2)*.945:spec.deck+.604+((n-1)%3)*.864
   const call=bunkHit({x,y,z:upper?40.931:36.251},{system:upper?'upper':'hotel'})
   assert.equal(call,'privacy:call'+n)
   set(call)
   assert.equal(berthFeed(s,n).priority,'call')
   set('privacy:clear'+n)
   assert.equal(berthFeed(s,n).priority,'')
 }
 set('privacy:fireP');set('privacy:breachS')
 set('privacy:clear5');set('privacy:call7')
 assert.deepEqual(berths.map((_,i)=>berthFeed(s,i+1).priority),['fire','fire','fire','breach','','breach','call','','',''])
 advance(10)
 assert.equal(s.os.crew.privacy.active,false)
})
test('a stopped oven cannot be released or held, a set timer waits for release',()=>{
 const {set,advance,os,fail}=setup()
 for(const id of ['ovenA','ovenB','ovenG']){
   fail(id+':hold',/Start/)
   fail(id+':release',/hold/)
   set(id+':set');advance(2)
   assert.equal(os.fixtures[id],30)
   set(id+':release');advance(1)
   assert.equal(os.fixtures[id],29)
   fail(id+':release',/hold/)
   set(id+':hold');advance(1)
   assert.equal(os.fixtures[id],29)
   set(id+':stop')
   fail(id+':release',/hold/)
   assert.equal(os.fixtures[id],0)
 }
})
test('D3 tools reject open doors, open or moving guards, interrupted extraction and spent stock',()=>{
 const {advance,sys,read,set,fail,s,work}=setup()
 for(const [id,guard] of [['SPINDLE','latheGuard'],['DEPOSITION','printGuard']]){
   for(const key of [guard,'shop','shopGuard']){
     assert.ok(sys.request(key,true))
     fail('job:'+id,/Close/)
     advance(2)
     sys.request(key,false);advance(.3)
     fail('job:'+id,/Close/)
     advance(2)
   }
   set('job:'+id);advance(5)
   assert.equal(read(id).seconds,25)
   for(const key of [guard,'shop','shopGuard'])assert.equal(sys.request(key,true),false)
   sys.configure('earth',true,[guard,'shop','shopGuard'])
   assert.equal(s.pose[guard]+s.pose.shop+s.pose.shopGuard,0)
   if(id==='DEPOSITION'){
     set('air');fail('job:'+id,/air/)
     set('air')
   }else set('job:'+id)
   advance(2)
   assert.equal(read(id).paused,true)
   assert.equal(read(id).seconds,25)
   set('job:'+id);advance(25)
   assert.deepEqual(work[id],{stock:0,held:0,done:true})
   assert.equal(read(id).done,true)
   fail('job:'+id,/spent/)
 }
})
test('empty rollers do not sign off a crawler, missing specialist stock stops assembly',()=>{
 const {set,fail,advance,d8:d}=setup()
 set('job:ROLLER');advance(30)
 fail('d8:serial',/reverse/)
 d.stock.kit=0
 fail('d8:chassis',/Missing/)
 assert.equal(d.stock.frame,1)
 d.stock.kit=1
 set('d8:chassis')
 fail('d8:drive',/pins/)
 set('job:SPINDLE');advance(30)
 set('d8:drive')
 d.stock.kit=0
 fail('d8:link',/Missing/)
 fail('job:ROLLER',/cassette/)
 assert.equal(d.serial,'')
})
test('finite D8 production, failed and interrupted rolls, charge, guarded hoist, D1 release',()=>{
 const {s,advance,sys,visit,set,read,fail,cargo:c,d8:d}=setup()
 const scene=new Scene(),update=mountCrew(scene,s)
 const [,parcel]=scene.children
 set('d8:chassis');assert.equal(read('01 CHASSIS').frame,0)
 set('job:SPINDLE');advance(30)
 set('d8:drive');assert.equal(read('02 DRIVE').track,0)
 set('d8:link');assert.equal(read('03 LINK').kits,0)
 assert.deepEqual(d.stock,{frame:0,track:0,kit:0,pins:0})
 fail('d8:tension',/slip/)
 set('job:ROLLER');advance(16)
 assert.equal(read('ROLLER').direction,'REVERSE')
 assert.equal(read('ROLLER').brake,'LOADED')
 assert.equal(read('ROLLER').result,'Port slip')
 advance(14)
 fail('d8:serial',/reverse/)
 fail('job:ROLLER',/Re-tension/)
 set('d8:tension');set('job:ROLLER');advance(29.9)
 assert.equal(d.reverse,14.9)
 set('job:ROLLER')
 fail('d8:serial',/reverse/)
 set('job:ROLLER');advance(30)
 assert.equal(d.test,'Pass')
 set('d8:serial');set('d8:charge');advance(19.9)
 fail('d8:hoist',/Charge/)
 advance(.1)
 assert.equal(read('03 LINK').charge,100)
 assert.equal(sys.request('cargoHoist'),false)
 sys.configure('earth',true,['cargoHoist'])
 assert.equal(s.pose.cargoHoist,0)
 s.climbing={slot:1}
 fail('d8:hoist',/Clear/)
 s.climbing=null
 visit('ladderP');s.position=[1.8,-1.24,37.87]
 fail('d8:hoist',/Clear/)
 visit('companion');set('d8:hoist')
 assert.match(planClimb(s,sys,1,'service').reason,/hoist/i)
 assert.equal(sys.canWalk(1.8,37.87,'deck'),false)
 fail('d8:receive',/Wait/)
 for(let i=1;i<=260;i++){
   advance(.1);update(true,false)
   const a=s.pose.cargoHoist
   if(a)assert.equal(c.plug,1)
   if(i===20||i===120){
     const bounds=new Box3().setFromObject(parcel)
     const size=bounds.getSize(new Vector3())
     assert.ok(parcel.visible&&size.x<=.60&&size.y<=.85&&size.z<=.42)
     assert.ok(Math.abs(bounds.max.y-fallPosition(a)[1])<.003)
     assert.ok(Math.abs(bounds.max.y-(i===20?3.31:-1.69))<.003)
   }
   if(i===50){
     sys.configure('earth',true)
     assert.equal(s.pose.cargoHoist,a)
   }
 }
 assert.equal(c.phase,'')
 assert.equal(c.plug,0)
 assert.equal(s.pose.cargoHoist,0)
 assert.equal(parcel.visible,false)
 fail('d8:receive',/workshop/)
 visit('workshop')
 set('d8:receive')
 assert.equal(d.fleet,6)
 assert.equal(read('DC DISPATCH').serial,'D8-07')
 assert.equal(read('DC DISPATCH').d8,'D1 bench')
 update(true,false)
 const bounds=new Box3().setFromObject(parcel)
 assert.ok(parcel.visible&&bounds.min.y>=-1.969&&bounds.max.y<=-1.11)
 assert.ok(bounds.min.x>=2.939&&bounds.max.x<=3.359)
 assert.ok(bounds.min.z>=63.145&&bounds.max.z<=63.745)
 visit('companion');update(true,false)
 assert.equal(parcel.visible,false)
 fail('d8:chassis',/exhausted/)
 fail('d8:receive',/Wait/)
})
test('only two completed climbs carry each sealed five-place sitting to the mess',()=>{
 const {s,set,sys,fail,visit,meal,read}=setup()
 for(const count of [5,10]){
   visit('galley')
   set('meal:pack')
   fail('meal:pack',/sealed/)
   visit('mess');fail('meal:serve',/both ladder/)
   visit('ladderP')
   for(const to of ['service','upper']){
     s.position=[-1.8,s.position[1],38.93]
     const c=planClimb(s,sys,0,to)
     assert.equal(c.reason,undefined)
     assert.equal(advanceClimb(c,c.duration),to)
     carryMeal(s,c.from,c.to)
     s.zone=to
     assert.equal(meal.deck,to)
   }
   fail('meal:serve',/mess/)
   visit('mess');set('meal:serve')
   assert.equal(read('WATCH').served,count-2)
   carryMeal(s,'upper','service')
   assert.equal(meal.deck,'mess')
   visit('galley');fail('meal:serve',/mess/)
   visit('mess');set('meal:serve')
   assert.equal(read('WATCH').served,count)
 }
 visit('galley');fail('meal:pack',/Both/)
})
