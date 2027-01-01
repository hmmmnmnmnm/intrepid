import test from 'node:test'
import assert from 'node:assert/strict'
import spec from './ship.json' with {type:'json'}
import {systems,inside,liftRect} from './systems.js'
import {directory,entries,trail} from './inspection.js'
import {restrictedTree,eyeHeight} from './routes.js'
import {planClimb,advanceClimb,crewHazard,afterClosed,decks,trackParty,passageOrder,liveRoute,tubeExit,entryHold,casualties} from './safe-passage.js'

function fixture(){
 const s={zone:'deck',pose:{},position:[0,0,0],mode:'walk'}
 const sys=systems(s)
 return {s,sys}
}
function walk(s,zone,x,z){
 s.zone=zone;s.position=[x,eyeHeight(spec.levels[zone]||spec,x,z),z]
}
test('5 cm start grid · only unobstructed paths reach and leave a ladder',()=>{
 const {s,sys}=fixture()
 for(const open of [false,true]){
   const ids=s.gates.filter(a=>a.rect).map(a=>a.id)
   sys.configure('earth',true,open?ids:[])
   // Repeat the original 8,109 closed-door positions. The new upper dust
   // door now occupies part of the old sample grid and must refuse entry.
   let eligible=0,held=0,legs=0
   const checked=new Set()
   for(const [deck,zone] of decks.entries()){
     s.zone=zone
     for(const [slot,[u,t]] of spec.ladders.entries()){
       for(let i=-16;i<=16;i++)for(let j=-33;j<=33;j++){
         const x=u+i/20,z=t+j/20
         if(!(Math.abs(u-x)<.81&&Math.abs(t-z)<(t>70&&zone!=='deck'?1.65:1.17)&&(t<70||z>70.57||zone!=='deck')))continue
         if(!sys.canWalk(x,z)){
           if(open||zone!=='upper'||!sys.g.shopGuard)continue
           sys.g.shopGuard.progress=1
           const formerlyOpen=sys.canWalk(x,z)
           sys.g.shopGuard.progress=0
           if(!formerlyOpen)continue
         }
         eligible++
         walk(s,zone,x,z)
         for(const to of [decks[deck-1],decks[deck+1]].filter(Boolean)){
           const c=planClimb(s,sys,slot,to)
           if(c.reason){assert.match(c.reason,/approach|landing|obstructed/i);held++;continue}
           let dest=zone
           for(const {a,b,plug,goal} of c.stages){
             if(plug!==goal){assert.deepEqual(a,b);continue}
             if(a[1]!==b[1]&&a[0]===b[0]&&a[2]===b[2]){assert.equal(plug,1);dest=to;continue}
             legs++
             const key=[dest,...a,...b].join('/')
             if(checked.has(key))continue
             checked.add(key)
             for(let k=1;k<=40;k++){
               const X=a[0]+(b[0]-a[0])*k/40,Z=a[2]+(b[2]-a[2])*k/40
               if(!sys.canWalk(X,Z,dest))assert.fail(JSON.stringify({zone,to,slot,x,z,a,b,X,Z,dest}))
             }
           }
           assert.equal(dest,to)
         }
       }
     }
   }
   console.log({open,eligible,held,legs,excluded:0})
   assert.equal(eligible,open?8172:8109)
   assert.ok(legs>19000)
 }
})
test('Each well holds, reverses to the source and lands on both sides of both plugs',()=>{
 for(const [slot,[x,z]] of spec.ladders.entries())for(const [j,from] of decks.entries()){
   for(const to of [decks[j-1],decks[j+1]].filter(Boolean)){
     const {s,sys}=fixture()
     walk(s,from,x,slot===2?(from==='deck'?70.86:70.05):38.93)
     const c=s.climbing=planClimb(s,sys,slot,to)
     assert.equal(c.reason,undefined)
     const vertical=c.stages.find(k=>k.a[1]!==k.b[1])
     assert.equal(vertical.plug,1);assert.equal(vertical.goal,1)
     advanceClimb(c,vertical.start+vertical.seconds/2)
     assert.equal(c.plug,1)
     const saved=c.at.slice()
     c.detached=c.paused=true;s.mode='orbit'
     sys.configure('berth',true)
     advanceClimb(c,90)
     assert.deepEqual(c.at,saved)
     assert.match(crewHazard(s),/ladder occupied/)
     if(slot===2&&c.level===0)assert.equal(sys.request('lift'),false)
     c.paused=false;c.dir=-1
     assert.equal(advanceClimb(c,c.duration),from)
     assert.deepEqual(c.at,s.position);assert.equal(c.plug,0)
     c.dir=1
     assert.equal(advanceClimb(c,c.duration),to)
     assert.equal(c.plug,0);assert.ok(sys.canWalk(c.at[0],c.at[2],to))
     assert.equal(c.at[2],slot===2?(to==='deck'?70.86:70.05):38.93)
   }
 }
 const {s,sys}=fixture()
 walk(s,'deck',-1.8,37.4)
 assert.match(planClimb(s,sys,0,'service').reason,/Blocked approach/)
 walk(s,'service',1.8,38.93)
 s.os={crew:{cargo:{phase:'opening',plug:.1}}}
 assert.equal(sys.canWalk(1.8,37.87),false)
 assert.match(planClimb(s,sys,1,'deck').reason,/hoist/)
 assert.equal(planClimb(s,sys,0,'deck').reason!==undefined,true)
 assert.match(crewHazard(s),/cargo/)
})

test('D1 crossing excludes the after ladder on a pending lift, open collar hatch or EVA cycle. D2 and D3 remain linked',()=>{
 for(const k of ['lift','dock','eva']){
   const {s,sys}=fixture()
   sys.configure(k==='lift'?'berth':k==='dock'?'dock':'earth',true,k==='dock'?['station']:[])
   walk(s,'deck',0,61.9)
   if(k==='eva')s.eva={locked:true,phase:'venting'}
   else assert.ok(sys.request(k,true))
   assert.match(afterClosed(s),/After ladder closed/)
   walk(s,'deck',0,70.86)
   assert.match(planClimb(s,sys,2,'service').reason,/After ladder closed/)
   walk(s,'service',0,70.05)
   assert.match(planClimb(s,sys,2,'deck').reason,/After ladder closed/)
   assert.equal(planClimb(s,sys,2,'upper').reason,undefined)
   for(const id of ['01-P12','01-S10'])assert.ok(trail(entries.get(id),s).slot<2)
   walk(s,'upper',0,70.05)
   assert.equal(planClimb(s,sys,2,'service').reason,undefined)
   if(k!=='eva'){sys.tick(20);assert.match(afterClosed(s),/After ladder closed/)}
 }
})

test('Both lift thresholds hold crew and simulated cases. Removal permits a normal descent',()=>{
 for(const id of ['liftIn','liftAft'])for(const caseOnly of [true,false]){
   const {s,sys}=fixture()
   walk(s,'deck',0,61)
   sys.configure('berth',true,[id])
   if(caseOnly)assert.equal(passageOrder(s,sys,'case/'+id),'')
   else walk(s,'deck',0,id==='liftIn'?62.72:66.08)
   sys.tick(25)
   assert.equal(sys.g[id].progress,1)
   assert.equal(sys.request(id,false),false)
   assert.equal(sys.request('lift',true),false)
   assert.equal(sys.g.lift.progress,0)
   if(caseOnly)assert.equal(passageOrder(s,sys,'case'),'')
   walk(s,'deck',0,61)
   assert.ok(sys.request('lift',true))
   for(let i=0;i<140;i++)sys.tick(.1)
   assert.equal(sys.g.lift.progress,1)
 }
})

test('D1 bypasses work in both directions with the spine isolated, automatic door cycles and a 650 mm rear swing allowance',()=>{
 for(const side of ['P','S'])for(const reverse of [false,true]){
   const {s,sys}=fixture()
   const x=side==='P'?-8.99:8.99
   const path=[[0,51.105],[x,51.105],[x,61.95],[0,61.95]]
   if(reverse)path.reverse()
   const ids=['plant','north','south','aft'].map(k=>k+side)
   const crossed=new Set()
   sys.configure('earth',true)
   for(let i=1;i<path.length;i++){
     const [a,b]=path[i-1],[u,v]=path[i],n=Math.ceil(Math.hypot(u-a,v-b)*20)
     for(let j=0;j<=n;j++){
       const X=a+(u-a)*j/n,Z=b+(v-b)*j/n
       walk(s,'deck',X,Z)
       for(const id of ids){
         const gate=sys.g[id]
         if(!crossed.has(id)&&inside(gate.rect,X,Z,1.3)){
           assert.ok(sys.request(id,true));sys.tick(gate.seconds)
           crossed.add(id)
         }
         if(inside(gate.rect,X,Z,.65)){
           assert.equal(sys.request(id,false),false)
           assert.equal(gate.progress,1)
         }
       }
       assert.ok(sys.canWalk(X,Z))
       sys.tick(.1)
       assert.equal(sys.g.splitFore.progress+sys.g.splitAft.progress,0)
     }
   }
   assert.equal(crossed.size,4)
   sys.tick(25)
   assert.ok(ids.every(id=>sys.g[id].progress===0))
 }
})

test('Damage plan recalculates bypass distances and identifies the shared cuts',()=>{
 const link=closed=>restrictedTree(spec,'deck',[spec.ladders[0]],closed)(spec.ladders[2])
 assert.equal(link(['splitFore','northP']).distance,60.3)
 assert.equal(link(['splitFore','northS']).distance,51.6)
 for(const lost of [['splitFore','northP','northS'],['fore'],['liftIn'],['liftAft'],['dockIn']])assert.equal(link(lost),null)
 const {s,sys}=fixture()
 s.watch={landingClosed:true}
 assert.equal(sys.request('plantP',true),false)
 assert.equal(sys.request('northP',true),false)
 assert.equal(trail(entries.get('01-P06'),s),null)
 assert.ok(trail(entries.get('01-S06'),s))
})
test('Every hazard is injected separately. Six blocked variants lose 12, 10 and 7 stops a side and recover through their marked exits',()=>{
 const {s,sys}=fixture()
 const missing=()=>directory.filter(a=>!liveRoute(s,a.zone,a.point))
 const single=new Set()
 assert.deepEqual(missing(),[])
 for(const id of Object.keys(casualties)){
   assert.equal(passageOrder(s,sys,'fail/'+id),'')
   const lost=missing()
   assert.equal(lost.length,id.startsWith('bow')?12:id.startsWith('heat')?10:7)
   for(const a of lost){
     single.add(a.id)
     assert.ok(entryHold(s,...a.point),a.id)
     assert.equal(tubeExit(s,a.point),null)
   }
   assert.equal(passageOrder(s,sys,'clear'),'')
   assert.deepEqual(missing(),[])
   for(const a of lost)assert.ok(tubeExit(s,a.point)?.gate,a.id)
 }
 assert.equal(single.size,44)
 for(const r of spec.runs)for(const p of [r.a,r.b])assert.ok(tubeExit(s,p)?.gate,r.circuit)
 assert.equal(spec.rescuePoints.length,14)
})
test('Both rail tubes release from either side only on voice and equal pressure, then retrieve the party across the real coaming',()=>{
 for(const side of ['P','S'])for(const hand of ['inside','outside']){
   const {s,sys}=fixture(),gate='jtbow'+side
   sys.configure('earth',true,[gate])
   walk(s,'service',...entries.get('svcfixed'+side).point)
   trackParty(s)
   assert.equal(s.passage.party.gate,gate)
   s.mode='orbit';s.passage.party.detached=true
   sys.configure('earth',true)
   sys.tick(21)
   assert.ok(crewHazard(s));assert.equal(sys.g[gate].progress,1)
   assert.equal(sys.request(gate,false),false)
   const ask=k=>passageOrder(s,sys,k)
   assert.equal(ask('fail/bow'+side),'');sys.tick(1)
   assert.equal(sys.g[gate].progress,0)
   assert.equal(sys.request(gate,true),false)
   assert.match(ask('release/'+hand),/voice/)
   assert.equal(ask('voice'),'')
   assert.equal(ask('pressure'),'')
   assert.match(ask('release/'+hand),/Pressure/)
   assert.match(ask('retrieve'),/No exit/)
   assert.equal(ask('equalize'),'');sys.tick(4)
   assert.match(ask('release/'+hand),/Pressure/)
   sys.tick(1)
   assert.equal(ask('release/'+hand),'')
   sys.tick(1)
   assert.equal(sys.g[gate].progress,1)
   assert.match(entryHold(s,...s.passage.party.point),/exit only/)
   assert.equal(liveRoute(s,'service',s.passage.party.point),null)
   const dir=side==='P'?-1:1
   s.mode='walk'
   for(const z of [38.85,39.05,39.25]){
     walk(s,'service',dir*2.48,z)
     assert.equal(sys.canWalk(dir*2.54,z),false,'outboard entry blocked on '+side)
     for(let n=294;n>=240;n-=3){
       walk(s,'service',dir*n/100,z)
       assert.ok(sys.canWalk(dir*(n-3)/100,z),'inboard exit clear on '+side)
     }
   }
   s.mode='orbit'
   assert.equal(ask('retrieve'),'')
   for(let i=0;i<600&&s.passage.party;i++){
     sys.tick(.05)
     if(s.passage.party&&sys.g[gate].progress===1)assert.ok(sys.canWalk(...s.passage.party.point,'service'),String(s.passage.party.point))
   }
   assert.equal(crewHazard(s),'')
   assert.match(s.passage.log,/both clear/)
   assert.equal(ask('clear'),'')
 }
})
