import {test} from 'node:test'
import assert from 'node:assert/strict'
import {systems} from './systems.js'
import {readOrder} from './orders.js'
import {createSCS,circuits} from './scs.js'
import {reading} from './instruments.js'
import {atPanel,classification,status} from './service-state.js'
import {entries,stopTerms,trail} from './inspection.js'
import spec from './ship.json' with {type:'json'}

function station(){
 const s={order:readOrder(),environment:'earth',pose:{},mode:'walk',zone:'deck',position:[0,-1.24,48]}
 const sys=systems(s)
 sys.configure('earth')
 const scs=createSCS(s,[],sys)
 const set=id=>assert.equal(scs.command(id),'',id)
 const visit=id=>Object.assign(s,{mode:'walk',zone:'service',position:entries.get(id).eye})
 const report=()=>{
   const main=reading('operations',s).service
   assert.equal(main,reading('battleDefence',s).service)
   return main
 }
 return {...scs,s,sys,visit,set,report}
}

test('101 service jobs have a worker, tagged state, inhibited test, guarded withdrawal, return and identical reports on both bridges',()=>{
 const counts={},jobs=new Set()
 for(const [id,f] of circuits){
   const {s,os,command,set,visit,report,tick}=station()
   const kind=classification(f)
   counts[kind]=(counts[kind]||0)+1
   const a=entries.get(id)
   assert.ok(trail(a)&&a.work.panel&&a.work.fitting&&a.work.yard&&a.work.handling)
   jobs.add(a.work.panel)
   if(f.kind==='rod')set('plant:'+({reactP:'FP',react2P:'AP',reactS:'FS',react2S:'AS'})[f.id])
   if(['torch','intake','purge'].includes(f.kind))set('engine')
   set('service:'+id)
   assert.equal(os.offline,1)
   assert.match(command('serviceTest:'+id),/blocked/)
   assert.match(report(),/D2-001 HELD/)
   if(f.kind!=='anchor')assert.match(report(),/SUP OFF \/ RTN OPEN/)
   assert.match(command('service:'+id),/Worker/)
   set('requestRelease:'+id)
   assert.match(report(),/D2-001 REQUEST/)
   assert.match(command('serviceLink:'+id),/local/)
   visit(id)
   s.ghost=true
   assert.match(command('service:'+id),/Worker/)
   s.ghost=false
   assert(atPanel(s,id))
   set('serviceLink:'+id)
   const t=os.service.tags[id]
   assert.match(command('service:'+id),/Reseat/)
   tick(.8);assert.equal(t.stroke,1)
   tick(.8);assert.equal(t.stroke,2)
   assert.match(report(),/LINK OUT/)
   assert.match(command('service:'+id),/Reseat/)
   set('serviceLink:'+id)
   tick(.8);assert.equal(t.stroke,1)
   assert.match(command('service:'+id),/Reseat/)
   tick(.8);assert.equal(t.stroke,0)
   set('service:'+id)
   assert.equal(os.offline,0)
   assert.match(report(),/D2-001 RELEASED LOCALLY/)
   if(f.kind!=='anchor')assert.match(report(),/SUP ON \/ RTN CONNECTED/)
   set('serviceTest:'+id)
   tick(8)
   assert.match(status(os,f).state,f.kind==='anchor'?/inspection logged/:/returned/)
 }
 assert.deepEqual(counts,{'Operating circuit':75,'Test circuit':22,'Inspection record':4})
 assert.equal(jobs.size,28)
 assert.match(entries.get('svcfuelP').work.separation,/9.86 m .*8.10 m/)
 assert.match(entries.get('svcgear2P').work.separation,/8.49 m .*8.20 m/)
 assert.match(stopTerms(entries.get('svcB1P')),/b1p beam controls/)
})

test('a lost tracker and occupied threshold retain a worker tag without blocking independent checks',()=>{
 const {s,os,set,report,visit,command,tick}=station()
 set('service:svctrackForeP')
 assert.equal(os.sensors,11)
 assert.match(report(),/11\/12 CLEAR/)
 s.position=[0,-1.24,66.06]
 assert.match(command('service:svclift'),/thresholds/)
 assert.match(command('service:svcdock'),/thresholds/)
 set('serviceTest:svcemForeP')
 tick(.2)
 assert.equal(os.service.scan.index,1)
 set('service:svcemForeP')
 assert.equal(os.service.scan,null)
 assert.equal(os.offline,2)
 visit('svctrackForeP')
 assert.match(command('service:svcemForeP'),/Worker/)
 set('service:svctrackForeP')
 assert.equal(os.sensors,12)
 tick(13)
 assert.match(report(),/D2-002 HELD/)
 assert.equal(os.offline,1)
})

test('shared D2 aisle requires the worker to face the correct panel',()=>{
 const {s,set,command,visit}=station()
 set('service:svcforwardP')
 visit('svcforwardS')
 s.heading=90
 assert(atPanel(s,'svcforwardS'))
 assert.match(command('service:svcforwardP'),/Worker/)
 assert.match(command('serviceLink:svcforwardP'),/local/)
 visit('svcforwardP')
 s.heading=-90
 assert(!atPanel(s,'svcforwardS'))
 set('service:svcforwardP')
})

test('ending a Mission drill cannot release a worker tag or mask an interrupted return',()=>{
 const {s,set,command,tick,report,visit}=station()
 const id='svcaftP'
 set('serviceTest:'+id)
 s.order.isolate=true
 tick(.1)
 assert.match(report(),/SUP OFF .* MISSION DRILL .*5\/6 CLEAR/)
 assert.match(command('serviceTest:'+id),/End the aft port drill/)
 s.order.isolate=false
 assert.match(report(),/INTERRUPTED/)
 set('service:'+id)
 s.order.isolate=true
 assert.match(report(),/D2-001 HELD/)
 s.order.isolate=false
 assert.match(report(),/D2-001 HELD/)
 visit(id)
 s.order.isolate=true
 set('service:'+id)
 assert.match(report(),/SUP OFF .* MISSION DRILL/)
 s.order.isolate=false
 assert.match(report(),/SUP ON .* RELEASED LOCALLY/)
})
