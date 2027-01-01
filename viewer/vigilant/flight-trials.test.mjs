import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {runInNewContext} from 'node:vm'
import {fileURLToPath} from 'node:url'
import {readFileSync} from 'node:fs'
import {dutyTrials,guardian} from './flight-trials.mjs'
import {project} from './endurance.js'
import {trackReading} from './track-sample.js'
import {stations} from './orders.js'
import {weaponBook} from './weapon-book.mjs'
import survey from './track-masks.json' with {type:'json'}
import ratings from '../../docs/viewer/vigilant/guide/ratings.js'
const require=createRequire(import.meta.url)
const near=(a,b,e=1e-7)=>assert.ok(Math.abs(a-b)<e,a+' ≠ '+b)

test('continuous intercept stops twice, accounts for turns and stays inside both ratings',()=>{
  const {baseline,scout}=dutyTrials()
  for(const [record,profile] of [[baseline,ratings.profiles.r11],[scout,ratings.profiles.intrepid]]){
    const {mass,continuous,cutoffKmS,coast,brakingKm,brakingSeconds,maxAheadWith4gAcross}=record
    near(brakingKm*2+coast*cutoffKmS,1000)
    near(cutoffKmS*1000,continuous*ratings.g*brakingSeconds)
    near(Math.hypot(maxAheadWith4gAcross,4),continuous)
    for(let i=0;i<4;i++){
      assert.ok(mass[i]>mass[i+1]&&mass[i+1]>profile.dry+.2*profile.prop)
      assert.ok(mass[i]*ratings.g*continuous/1000<=profile.mn+1e-8)
    }
  }
  near(baseline.roundTripSeconds,405.90,.005)
  near(scout.roundTripSeconds,415.91,.005)
  near(baseline.used,184.01,.005)
  near(scout.used,232.69,.005)
  near(baseline.thermalMarginMW,240,.1)
  assert.equal(scout.thermalMarginMW,null)
})

test('10 kg either side of 10 g mass limit changes burn and braking solution',()=>{
  const {baseline,extra,minus10kg:a,plus10kg:b}=dutyTrials()
  near(extra,1.09188152937)
  assert.equal(a.continuous,10)
  assert.ok(a.secondsAt10gToReserve<baseline.secondsAt10gToReserve)
  assert.ok(b.continuous<10)
  assert.equal(b.secondsAt10gToReserve,null)
  assert.ok(b.accelerationSeconds>a.accelerationSeconds&&b.brakingSeconds>a.brakingSeconds)
  assert.ok(b.brakingKm>a.brakingKm&&b.used>a.used)
})

test('warm joint order with emergency feeds withheld defers the crossing',()=>{
  for(const posture of ['escort','screen','intercept'])for(const mixed of [false,true]){
    const r=project({posture,mixed,cycles:1,legacy:true,heat:50,load:'full'})
    assert.equal(r.pass,false)
    assert.deepEqual(r.reasons,['Thrust limit','10 g governor','Cool before shift'])
    near(r.limit,38.45,.005)
    assert.ok(r.shiftMN>r.thrustLimit)
  }
})

test('jump preserves velocity and straight burn balances independent duty order',()=>{
  const {passage:p}=dutyTrials()
  near(p.ly,36.96,.005)
  near(p.energyGWh,84960)
  near(p.usedKg,3.403,.0005)
  assert.equal(p.deltaVJump,0)
  near(p.propellantLeft,project({posture:'patrol'}).left)
  near(p.propellantUsed,215.07,.005)
  near(p.deltaVkmS,423.65,.005)
  near(p.burnGWh,14880)
  const duty=readFileSync(new URL('../../docs/viewer/vigilant/guide/duty.html',import.meta.url),'utf8')
  assert.ok(duty.includes('8.6-day passage over 10.63 light-years'))
  assert.ok(duty.includes('Intrepid flies the survey independently'))
})

test('matched coasting watch does not debit the carriage or assume SC-07 cooling',()=>{
  const {scoutWatch:s,escortWatch:v}=dutyTrials()
  for(const r of [v,s]){
    assert.equal(r.seconds,1800)
    assert.equal(r.peakGW,540)
    assert.equal(r.rounds,4)
    assert.equal(r.remaining,r.start-4)
  }
  near(v.energyGWh,19.63,.005)
  near(s.energyGWh,14.8)
  near(v.heatGJ,8.4,.005)
  assert.equal(s.heatGJ,null)
  assert.deepEqual([v.fullDriveMarginGW,s.fullDriveMarginGW],[60,0])
})

test('R13 ledger covers every cue without treating glow or flight time as measured power',()=>{
  const film=guardian()
  assert.equal(film.rows.length,18)
  assert.equal(film.peakAllocationGW,1740)
  assert.equal(film.spareGW,60)
  near(film.heatRoomGJ,6.80,.005)
  assert.ok(guardian(15).heatRoomGJ<0)
  assert.ok(guardian(14).heatRoomGJ>0)
  let prev=0
  for(const r of film.rows){
    assert.ok(r.start>prev)
    prev=r.end
    assert.equal(r.bankChargeGJ,null)
    assert.equal(r.actualDrawGJ,null)
    assert.equal(r.actualPeakGW,null)
    assert.equal(r.actualHeatGJ,null)
    near(r.heatRoomGJ,12-film.fillMW*r.end/1000)
    near(r.freeBusGJ,60*(r.end-r.start))
    if(r.kind.startsWith('B'))near(r.lineGJ,100*4/24)
    else if(r.kind==='interceptor')near(r.lineGJ,0)
    else near(r.lineGJ,3.75)
  }
  assert.deepEqual(film.rows.filter(r=>r.kind.startsWith('R2')).map(r=>r.launch),[224,232,241,250])
  const html=weaponBook()
  assert.ok(html.includes('6.25 GJ')&&html.includes('id="crossing"')&&html.includes('id="film-ledger"'))
})

function watch(offline){
  const s={gateIndex:{battery:{open:true},gear:{open:false}},order:{posture:'intercept'},
    pose:{battery:1},os:{isolated:{}}}
  if(offline){s.pose['svc'+offline]=0;s.os.isolated['svc'+offline]=true}
  return s
}

test('all 4,320 sampled handovers preserve scout and isolated mount holds',()=>{
  const {ids,cases,gear}=survey
  for(const [name,rows] of Object.entries(cases)){
    const state=watch(name==='all'?null:name)
    assert.deepEqual(Object.keys(rows),Object.keys(stations))
    for(const [station,row] of Object.entries(rows)){
      assert.equal(row.length,360)
      for(let az=0;az<360;az++){
        const {lines,condition}=trackReading(station,az,state)
        assert.match(condition,/trained/)
        const mask=row[az]
        if(name!=='all')assert.ok(!(mask&(1<<ids.indexOf(name))))
        assert.equal(mask&cases[name].solo[az],mask)
        for(const [k,label] of [['R','Rail held'],['B','Beam held']]){
          const next=ids.find((id,i)=>id.startsWith(k)&&(mask&(1<<i)))
          assert.ok(lines.includes(next||label))
        }
      }
    }
  }
  const group=prefix=>ids.reduce((m,id,i)=>id.startsWith(prefix)?m|(1<<i):m,0)
  const gaps=(row,k)=>row.flatMap((m,i)=>m&group(k)?[]:[i])
  assert.equal(gaps(cases.R1P.port,'R').length,102)
  assert.equal(gaps(cases.R1P.starboard,'R').length,87)
  assert.equal(gaps(cases.B1P.trail,'B').length,9)
  assert.equal(gaps(cases.R1P.solo,'R').length,0)
  assert.equal(gaps(cases.B1P.solo,'B').length,0)
  assert.deepEqual(gaps(gear,'R2'),[163,196,197])
  assert.deepEqual(gaps(gear,'B6'),[])
})

test('coverage control changes station, parked member and angle without changing orders',()=>{
  const {Window}=require('happy-dom')
  const window=new Window()
  try{
    const bundle=require('esbuild').buildSync({
      entryPoints:[fileURLToPath(new URL('coverage.js',import.meta.url))],bundle:true,
      write:false,format:'iife',globalName:'viewer',target:'es2022',loader:{'.css':'empty'}
    })
    const context={URLSearchParams}
    runInNewContext(bundle.outputFiles[0].text,context)
    const panel=window.document.createElement('div')
    const paint=context.viewer.createCoverage(panel,(el,type,on)=>el.addEventListener(type,on))
    const read=id=>panel.querySelector('[data-'+id+']').textContent
    const angle=value=>{
      const el=panel.querySelector('[data-track]')
      el.value=String(value)
      el.dispatchEvent(new window.Event('input'))
    }
    const rail=watch('R1P'),original=structuredClone(rail)
    paint('solo',rail)
    angle(170)
    assert.match(read('handoff'),/R1P → R2P/)
    paint('port',rail)
    assert.match(read('handoff'),/Rail held/)
    assert.deepEqual(rail,original)
    const beam=watch('B1P')
    paint('trail',beam)
    angle(207)
    assert.match(read('handoff'),/B1P → B5P/)
    beam.pose.gear=.42
    paint('trail',beam)
    assert.equal(read('restriction'),'Gear hold')
    beam.pose.gear=0
    beam.order.hold=true
    paint('trail',beam)
    assert.equal(read('restriction'),'HOLD')
    beam.os.isolated.svcR1P=true
    paint('trail',beam)
    assert.match(read('handoff'),/No survey/)
    assert.equal(panel.querySelectorAll('button').length,3)
    assert.ok(panel.textContent.includes('156'))
  }finally{window.close()}
})
