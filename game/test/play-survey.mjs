// Drive the public interface with keyboard and click events. No writes to
// the flight state. The renderer can skip intermediate video frames while
// the helm, recorder, suit physics and overlay run at their ordinary rates.
import assert from 'node:assert/strict'
import {dist,byId} from '../math.mjs'

export function playSurvey({app,doc,key,tap,checkFrame,shouldCapture,gl}){
  const {graphics}=app.read()
  const render=graphics.render
  let draw=false,skipped=0
  const renderStamp=(state,dt,options={})=>{
    render(state,dt+skipped,options)
    skipped=0
  }
  graphics.render=(state,dt,options)=>{
    if(draw||!gl)renderStamp(state,dt,options)
    else skipped+=dt
  }
  const s=()=>app.read().s, page=()=>app.read().page
  const frame=(d=.13)=>app.frame(d)
  const press=(code='Enter')=>{tap(code);frame()}
  const click=selector=>{
    const el=doc.querySelector(selector)
    assert.ok(el&&!el.disabled&&!el.closest('[hidden]'),selector+' unavailable on '+page())
    el.click()
    frame()
  }
  const shot=id=>{
    if(gl&&shouldCapture(id)){
      draw=true
      // Force the frozen backdrop through the real renderer as well.
      if(page())renderStamp(s(),0)
      else frame(.02)
      draw=false
    }
    draw=true
    checkFrame(id)
    draw=false
  }
  // Use the same camera switch as a pilot, preserving the exterior
  // view on return. These moments test glass the chase view cannot see.
  const bridgeShot=id=>{
    if(!gl||!shouldCapture(id))return
    const outside=s().view==='chase'
    if(outside)press('KeyV')
    assert.equal(s().view,'cockpit')
    shot(id)
    if(outside)press('KeyV')
  }
  const diagnostic=()=>{
    const g=s()
    return [page(),g.place,g.target,g.mission.phase,g.approach.phase,g.mission.hint,g.shore?.hint,g.shore?.p].join(' / ')
  }
  const wait=(until,t=70)=>{
    for(let i=0;i<Math.ceil(t/.14)&&!until()&&!page();i++)frame(.14)
    assert.ok(until(),diagnostic())
  }
  const main=()=>doc.querySelector('#actions button.main')?.dataset.do
  const reload=()=>{
    const g=s(),p=g.shore?.p.slice()
    press('Escape')
    assert.equal(page(),'pause')
    app.dispatch({type:'title'})
    frame()
    click('#menus [data-action="continue"]')
    assert.equal(s().place,g.place)
    if(p)assert.ok(dist(p,s().shore.p)<.01)
  }
  const rendezvous=(id)=>{
    const g=s()
    if(g.target!==id)press('KeyT')
    assert.equal(s().target,id,diagnostic())
    if(!s().flight.assist)press('KeyG')
    wait(()=>s().flight.speed<1&&dist(s().flight.p,byId(s(),id).p)<byId(s(),id).r+245,105)
    frame(.07)
  }
  const mainPress=name=>{
    assert.equal(main(),name,diagnostic())
    press()
  }
  function approach(name){
    const dest=s().place
    if(name==='undock'&&main()!=='undock')click('#actions [data-do=undock]')
    else mainPress(name)
    assert.ok(s().approach.active,diagnostic())
    if(!s().approach.guided)press('KeyG')
    if(['dock','land'].includes(name)){
      wait(()=>s().approach.progress>.46)
      shot(dest+'-approach')
      bridgeShot(dest+'-director')
      if(dest==='orbit')reload()
      wait(()=>s().approach.progress>.80)
      shot(dest+'-final')
    }
    wait(()=>!s().approach.active)
    frame()
    if(name==='land'||name==='dock')shot(dest+'-secured')
    if(name==='dock'&&dest==='orbit'){
      press('KeyV')
      shot('dock-feed')
      press('KeyV')
    }
  }
  function jump(to){
    rendezvous('gate')
    mainPress('jump')
    wait(()=>s().nav.progress>.4)
    if(to==='jovian'){
      shot('transit')
      bridgeShot('field-bridge')
    }
    wait(()=>!s().nav.jumping)
    assert.equal(s().place,to,diagnostic())
    frame()
  }
  const mark=id=>{
    press('KeyN')
    assert.equal(page(),'fieldmap')
    click('#fieldmap [data-site="'+id+'"]')
    assert.equal(page(),'')
  }
  const hold=(code,dt)=>{
    key(code)
    frame(dt)
    key(code,'keyup')
  }
  function walkTo(id) {
    const a=s().shore
    if(a.next!==id&&a.near!==id)mark(id)
    const from=a.p.slice()
    let middle=false
    for(let i=0;i<900&&a.near!==id;i++){
      assert.equal(a.next,id,diagnostic())
      if(Math.abs(a.turn)>.084)hold(a.turn>0?'ArrowRight':'ArrowLeft',Math.min(.138,Math.abs(a.turn)/1.95))
      else hold('KeyW',.093)
      if(!middle&&dist(from,a.p)>8){
        shot(s().place+'-to-'+id)
        middle=true
      }
    }
    assert.equal(a.near,id,diagnostic()+' / '+a.turn)
    frame()
  }
  function read(id) {
    walkTo(id)
    shot(s().place+'-'+id)
    press('KeyI')
    assert.equal(page(),'reader',diagnostic())
    shot('read-'+id)
    if(id==='resonator'||id==='orchard'){
      for(const code of id==='orchard'?'22111':'11122')press('Digit'+code)
    }else if(id!=='notice')press('KeyG')
    press()
    assert.equal(page(),'')
    assert.ok(s().evidence.found[id]||s().voyage.records[id]||s().voyage.records[s().place+'-'+id])
  }
  function board(){
    walkTo('lift')
    shot(s().place+'-return')
    press()
    assert.ok(!s().voyage.outside)
    frame()
  }
  function away(){
    if(s().voyage.docked)click('#actions [data-do=disembark]')
    else mainPress('disembark')
    assert.ok(s().voyage.outside)
    frame()
    shot(s().place+'-eva')
    press('KeyF')
    assert.equal(s().shore.torch,false)
    press('KeyF')
    press('KeyN')
    assert.equal(page(),'fieldmap')
    shot(s().place+'-map')
    press('Escape')
  }
  function surface(to,sites){
    jump(to)
    if(to==='moon'){
      press('KeyN')
      click('#nav [data-cmd=local]')
      click('#nav button[data-contact=four]')
      shot('four-chart')
      click('#nav [data-cmd=assist]')
      assert.equal(s().target,'four')
      scan('four')
      assert.ok(s().voyage.records.fourLog)
      shot('four-fix')
      mainPress('recoverFour')
      assert.equal(s().voyage.records.fourHome,true)
      assert.equal(s().stats.rescued,0)
      reload()
      assert.ok(byId(s(),'four').dead)
    }
    rendezvous('site')
    approach('land')
    away()
    for(const id of sites){
      read(id)
      if(id==='mast'||id==='lab')reload()
    }
    board()
    approach('launch')
  }
  function listen(station,room,id,control,decision){
    press('KeyL')
    const sel='#logbook [data-do=station-'+station+']'
    assert.ok(doc.querySelector(sel)?.classList.contains('memory'),id+' / '+diagnostic())
    click(sel)
    assert.equal(s().room,room)
    shot('interior-'+station)
    press('KeyI')
    assert.equal(page(),'reader',id)
    assert.ok(doc.querySelector('#reader .'+control))
    shot('listen-'+id)
    const next='#reader [data-reader=accept]'
    assert.equal(doc.querySelector(next).disabled,true)
    if(id==='contact'||id==='tally'){
      if(id==='tally'){
        click('#reader [data-reader=voice-1]')
        assert.equal(doc.querySelector('#reader [data-speaker="1"]').hidden,false)
        click('#reader [data-reader=voice-2]')
      }
      press('KeyG')
      press()
      assert.equal(page(),'reader')
      click('#reader [data-reader='+decision+']')
    }else{
      if(id==='bearing'){
        click('#reader [data-reader=node-0]')
        assert.equal(doc.querySelector(next).disabled,true)
      }
      for(let i=0;i<(id==='thread'?3:1);i++)press('KeyG')
    }
    assert.equal(doc.querySelector(next).disabled,false,id)
    shot('listen-'+id+'-fix')
    click(next)
    assert.equal(page(),'')
    assert.ok(s().voyage.records[decision||id])
  }
  function visitSable(){
    const tether='#actions [data-do=tether]'
    if(!doc.querySelector(tether)){
      if(s().target!=='wreck')click('#actions [data-do=selectWreck]')
      rendezvous('wreck')
    }
    shot('tether')
    click(tether)
    assert.ok(s().voyage.wreck&&s().voyage.outside,diagnostic()+' / '+s().flight.speed+' / '+dist(s().flight.p,byId(s(),'wreck').p))
    frame()
    shot('rings-entry')
    press('KeyN')
    shot('rings-map')
    press('Escape')
    const record=s().voyage.records
    walkTo('switchboard')
    shot('rings-bus')
    press('KeyI')
    shot('bus-before')
    press('Digit1')
    press()
    assert.equal(page(),'reader','A broken fuse must not energise the circuit')
    press('Digit3')
    shot('bus-after')
    press()
    assert.ok(record.switchboard)
    shot('rings-powered')
    read('post')
    reload()
    assert.ok(s().voyage.wreck)
    walkTo('darkroom')
    shot('rings-darkroom')
    press('KeyI')
    shot('negative')
    for(let i=0;i<11;i++)press('ArrowRight')
    shot('registered')
    press()
    assert.ok(s().voyage.records.darkroom)
    walkTo('wire')
    shot('rings-wire')
    press('KeyI')
    press('KeyG')
    press()
    assert.equal(page(),'reader','Guidance cannot choose a route')
    click('#reader [data-reader=courier]')
    shot('post-route')
    press()
    assert.ok(s().voyage.records.courier)
    reload()
    board()
    assert.ok(!s().voyage.wreck&&s().mission.phase==='pod')
  }
  function finishPost(){
    let paid=0,cost=0
    const funds=s().trade.credits
    // This pilot still has her original Pelagos consignment and one
    // private filter. The next visit must release only the bonded freight.
    const prior={...s().trade.cargo}
    const haul=s().trade.contract
    assert.equal(haul?.to,'jovian')
    for(const [port,good] of [['orbit','optics'],['jovian','filters'],['earth','helium'],['deep','tea']]){
      assert.equal(s().mission.title,'Dead Letter')
      approach('undock')
      jump(port)
      rendezvous('station')
      approach('dock')
      if(port==='orbit'){
        mainPress('market')
        click('#market [data-cmd=buy][data-id=optics]')
        cost=funds-s().trade.credits
        press('Escape')
      }
      assert.equal(s().trade.cargo[good],prior[good]+1,port)
      away()
      walkTo('notice')
      shot('desk-'+port)
      press('KeyI')
      shot('order-'+port)
      const before=s().trade.credits
      press()
      assert.ok(s().voyage.records['mail-'+port],port)
      assert.equal(s().trade.cargo[good],prior[good],port)
      paid+=s().trade.credits-before
      board()
      reload()
      assert.ok(s().voyage.records['mail-'+port])
    }
    assert.deepEqual(s().trade.cargo,prior)
    assert.equal(paid,1440)
    assert.equal(s().trade.credits,funds+paid+haul.reward-cost)
    assert.equal(s().trade.deliveries,1)
    assert.equal(s().trade.contract,null)
    assert.equal(s().stats.kills,0)
    assert.equal(s().stats.rescued,1)
    assert.ok(s().voyage.records.refuge)
    assert.ok(s().voyage.records.tallyHeard)
    assert.equal(s().mission.title,'Independent charter')
    press('KeyL')
    click('#logbook [data-file="1"]')
    shot('letter-return')
    click('#logbook [data-do=station-lounge]')
    press('KeyI')
    shot('brass-key')
    press()
    assert.ok(s().voyage.records.galleyKey)
    reload()
    assert.ok(s().voyage.records.galleyKey)
    press('KeyC')
    console.log('Dead Letter complete',s().time.toFixed(1),'s · four ports',s().trade.credits,'cr')
  }
  function scan(id){
    rendezvous(id)
    shot(id)
    mainPress('scan')
    wait(()=>byId(s(),id).scanned,8)
    frame()
  }

  console.log('Beginning survey at Caldera',s().mission.phase)
  rendezvous('station')
  if(s().view!=='chase')press('KeyV')
  approach('dock')
  away()
  read('notice')
  read('scope')
  walkTo('exchange')
  shot('ticket-counter')
  press()
  assert.equal(page(),'market')
  shot('exchange')
  click('#market [data-cmd=cell]')
  click('#market [data-cmd=buy][data-id=filters]')
  click('#market [data-cmd=haul]')
  assert.ok(s().trade.cell&&s().trade.contract)
  shot('contract')
  click('#market [data-cmd=fuelTab]')
  shot('pier')
  assert.equal(doc.querySelector('#market [data-cmd=sellFuel]').disabled,true)
  assert.equal(doc.querySelector('#market [data-cmd=buyFuel]').disabled,false)
  click('#market [data-cmd=freightTab]')
  press('Escape')
  reload()
  board()
  if(process.env.BASIN){
    const call=id=>click('#court [data-do=argue-'+id+']')
    const balance=s().trade.credits
    press('KeyL')
    click('#logbook [data-do=court]')
    call('both')
    assert.match(doc.querySelector('#court').textContent,/expired writ/)
    assert.match(doc.querySelector('#court').textContent,/Persuasion \+15/)
    call('law')
    press('Escape')
    assert.equal(page(),'logbook')
    press('Escape')
    reload()
    press('KeyL')
    click('#logbook [data-do=court]')
    call('office')
    assert.match(doc.querySelector('#court').textContent,/second voiceprint/)
    for(let i=0;i<6&&!doc.querySelector('#court [data-do=argue-cash]');i++)press('Digit1')
    call('cash')
    assert.ok([60,180].includes(s().trade.credits-balance))
    assert.equal(s().voyage.hearing.history.at(-1),'cash')
    press('Escape')
    assert.match(doc.querySelector('#logbook .minutes').textContent,/eleven minutes/)
    assert.ok(doc.querySelectorAll('#logbook .minutes .finding').length>=3)
    press('Escape')
    console.log('Caldera · docket 41-C settled',s().trade.credits-balance,'cr')
  }
  // Follow physical evidence on the ship while the helm is idle. Resolve
  // the locker only with the two printed references from the other rooms.
  let references=''
  for(const [station,id] of [['lounge','ticket'],['bay','locker'],['lab','ceramic']]){
    press('KeyL')
    assert.equal(page(),'logbook')
    const selector='#logbook [data-do=station-'+station+']'
    assert.ok(doc.querySelector(selector).classList.contains('lead-found'))
    if(id==='ticket')shot('shipboard-log')
    click(selector)
    assert.equal(s().room,station)
    shot('interior-'+station)
    press('KeyI')
    assert.equal(page(),'reader',id)
    shot('read-'+id)
    if(id==='ceramic'){
      assert.match(references,/^\d{4}$/)
      for(const code of '0000')press('Digit'+code)
      press()
      assert.equal(page(),'reader')
      for(const code of references)press('Digit'+code)
      assert.equal(doc.querySelector('#reader .playback').hidden,false)
      shot('read-voice')
    }else{
      const tag=[...doc.querySelectorAll('#reader .sample-plate text')].find(t=>/^\d\d$/.test(t.textContent))
      assert.ok(tag)
      references+=tag.textContent
    }
    press()
    assert.ok(s().voyage.records[id])
    if(id==='locker')reload()
  }
  listen('avionics','avionics','bearing','wp-bus')
  reload()
  press('KeyC')
  press('KeyV')
  assert.equal(s().view,'chase')
  approach('undock')
  jump('jovian')
  rendezvous('stream')
  mainPress('scoop')
  press('KeyG')
  wait(()=>s().scoop.progress>.19)
  shot('skim')
  press('KeyV')
  assert.equal(s().view,'cockpit')
  shot('intake-feed')
  press('KeyV')
  reload()
  wait(()=>s().scoop.progress>.57)
  shot('intake-cruise')
  wait(()=>s().scoop.complete&&!s().scoop.active)
  listen('med','med bay','breath','wp-patients')
  press('KeyC')
  press('KeyV')
  surface('rocky',['mast','fossil','resonator'])
  listen('robot','port robot bay','thread','wp-route')
  listen('avionics','avionics','contact','wp-reply','knocked')
  press('KeyC')
  press('KeyV')
  surface('moon',['airlock','quarters','lab','recorder'])
  assert.ok(!s().voyage.records.secondWatch,'A landing is not a hard dock')
  jump('rings')
  scan('relay')
  scan('wreck')
  assert.ok(s().damage.breach)
  shot('breach')
  press('KeyV')
  shot('alarm-bridge')
  press('KeyV')
  press('KeyL')
  click('#logbook [data-file="1"]')
  shot('casebook')
  click('#logbook [data-file="2"]')
  shot('manifest')
  press('Escape')
  press('KeyY')
  click('#actions [data-do=station-engineering]')
  assert.equal(s().view,'walk')
  shot('workshop-repair')
  press('KeyI')
  assert.ok(s().damage.manual,'The repair bench should be within reach at the workshop station')
  wait(()=>s().damage.repair>.45||!s().damage.breach)
  shot('workshop-fixing')
  wait(()=>!s().damage.breach)
  shot('workshop-sealed')
  press('KeyC')
  press('KeyV')
  if(process.env.SABLE)visitSable()
  rendezvous('pod')
  shot('kit')
  mainPress('interact')
  assert.equal(s().stats.rescued,1)
  jump('earth')
  rendezvous('station')
  approach('dock')
  const checkDebrief=()=>{
    assert.equal(page(),'won')
    assert.equal(doc.querySelector('#menus .drm-objective').textContent,s().mission.hint)
    assert.equal(doc.querySelector('#menus .drm-leg').textContent,s().mission.debrief)
  }
  checkDebrief()
  shot('home')
  assert.match(s().mission.hint,/spoon/)
  assert.ok(s().voyage.records.fourReceipt)
  assert.ok(s().voyage.records.secondWatch)
  assert.match(s().mission.hint,/every empty ship/)
  assert.match(s().mission.debrief,/2 port logs/)
  assert.equal(s().stats.kills,0)
  assert.equal(Object.keys(s().evidence.found).length,7)
  console.log('Survey complete',s().time.toFixed(1),'s',s().mission.debrief)
  const credits=s().trade.credits
  click('#menus [data-action=title]')
  click('#menus [data-action=continue]')
  checkDebrief()
  click('#menus [data-action=charter]')
  assert.equal(page(),'')
  assert.ok(s().charter&&s().voyage.docked)
  assert.equal(s().trade.credits,credits)
  assert.equal(s().stats.rescued,1)
  reload()
  assert.equal(s().mode,'sandbox')
  assert.ok(s().charter&&s().place==='earth')
  press('KeyL')
  click('#logbook [data-file="1"]')
  shot('charter')
  press('Escape')
  listen('robot','port robot bay','tally','wp-art','tallyPublic')
  assert.equal(s().voyage.records.tallyHeard,undefined)
  press('KeyC')
  press('KeyV')
  // Continue from the returned ship with the original crew and hold.
  approach('undock')
  jump('belt')
  scan('cache')
  assert.ok(s().voyage.records.sounding)
  surface('atmosphere',['skiff','hydrophone','orchard'])
  assert.equal(s().mission.jumpTo,'')
  rendezvous('gate')
  press('KeyN')
  assert.equal(page(),'nav')
  const sector=doc.querySelector('#nav [data-ui="sector"]')
  sector.value='deep'
  sector.dispatchEvent(new doc.defaultView.Event('change',{bubbles:true}))
  shot('lantern-course')
  click('#nav [data-cmd="depart"]')
  wait(()=>!s().nav.jumping)
  assert.equal(s().place,'deep')
  rendezvous('station')
  approach('dock')
  mainPress('market')
  click('#market [data-cmd=buy][data-id=seeds]')
  const before=s().power.propellant,account=s().trade.credits
  click('#market [data-cmd=fuelTab]')
  shot('fuel-pier')
  click('#market [data-cmd=sellFuel]')
  assert.equal(s().trade.credits,account+84)
  assert.equal(s().power.propellant,before-50_000)
  shot('pump')
  press('Escape')
  assert.ok(s().trade.cargo.seeds)
  const balance=s().trade.credits
  away()
  read('scope')
  assert.ok(s().voyage.records.refuge)
  assert.ok(s().voyage.records.tallyHeard)
  board()
  reload()
  assert.equal(s().trade.credits,balance+1260)
  assert.ok(s().voyage.records.refuge&&s().charter)
  assert.equal(s().stats.kills,0)
  press('KeyL')
  click('#logbook [data-file="1"]')
  shot('resolved')
  press('Escape')
  console.log('Low Water complete',s().time.toFixed(1),'s · sanctuary',s().trade.credits,'cr')
  if(process.env.SABLE)finishPost()
  press('Escape')
  click('#menus [data-action=title]')
  click('#menus [data-action=start]')
  assert.equal(page(),'replace')
  click('#menus [data-action=title]')
  click('#menus [data-action=continue-free]')
  assert.equal(s().mode,'sandbox')
  assert.equal(s().charter,undefined)
  assert.ok(s().stats.rescued===0)
  press('Escape')
  click('#menus [data-action=sandbox]')
  assert.equal(page(),'replace')
  click('#menus [data-action=confirm]')
  assert.equal(s().place,'rings')
  graphics.render=render
}
