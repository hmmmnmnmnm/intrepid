import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {createReader} from '../field-console.mjs'
import {fixOf,duct,route,leads,isLife} from '../whispers.mjs'
import {plotSite} from '../field-map.mjs'
import {controls} from '../helm.mjs'
const require=createRequire(new URL('../../viewer/package.json',import.meta.url))
const {Window}=require('happy-dom')

function setup(t){
  const window=new Window()
  const root=window.document.createElement('div')
  window.document.body.append(root)
  const actions=[]
  const dispatch=action=>actions.push(action)
  const reader=createReader(root,dispatch)
  const s={evidence:{found:{}},voyage:{outside:true},place:'moon',shore:{p:[0,1.68,-48],yaw:0}}
  const find=q=>root.querySelector(q)
  const click=name=>find('[data-reader="'+name+'"]').click()
  const press=code=>window.dispatchEvent(new window.KeyboardEvent('keydown',{code,cancelable:true}))
  t.after(()=>{reader.dispose();window.close()})
  return {s,root,reader,actions,dispatch,find,click,press}
}

test('read the instruments manually, backtrack a crawler and keep the two signatures in the captain’s hands',t=>{
  const {s,reader,actions,find,click,press}=setup(t)
  Object.assign(s,{view:'walk',seed:7,room:'avionics'})
  const r={tern:true,'orbit-scope':true,'jovian-scope':true}
  s.voyage={outside:false,records:r}
  const ready=()=>!find('[data-reader=accept]').disabled
  const signed=()=>actions.filter(e=>e.type==='record')
  assert.ok(reader.open(s,'bearing'))
  click('node-0')
  press('Enter')
  assert.ok(!ready()&&!signed().length)
  click('node-'+fixOf(s))
  press('Enter')
  press('Enter')
  assert.deepEqual(signed(),[{type:'record',id:'bearing',answer:fixOf(s)}])
  r.bearing=true
  s.room='med bay'
  assert.ok(reader.open(s,'breath'))
  const live=leads(s).findIndex(isLife)
  press('Digit'+(1+(live+1)%3))
  assert.ok(!ready())
  press('Digit'+(1+live))
  press('Enter')
  assert.equal(signed().at(-1).answer,live)
  r.breath=true
  s.room='port robot bay'
  assert.ok(reader.open(s,'thread'))
  const d=duct(s),path=d.stops.slice(1).flatMap((stop,i)=>route(d,d.stops[i],stop))
  for(const op of path)press('Arrow'+op[0].toUpperCase()+op.slice(1))
  assert.ok(ready())
  press('Backspace')
  assert.ok(!ready())
  click('step-'+d.stops[3])
  assert.ok(ready())
  press('KeyR')
  assert.ok(!ready())
  for(let i=0;i<3;i++)press('KeyG')
  press('Enter')
  assert.deepEqual(signed().at(-1).answer,path)
  r.thread=true
  for(const id of ['contact','tally']){
    s.room=id==='contact'?'avionics':'port robot bay'
    assert.ok(reader.open(s,id))
    const n=signed().length
    press('KeyG')
    press('Enter')
    assert.ok(!ready()&&signed().length===n)
    if(id==='tally'){
      click('voice-2')
      assert.equal(find('[data-speaker="2"]').hidden,false)
      assert.ok(!ready())
    }
    press('Digit2')
    assert.ok(ready())
    press('Escape')
    assert.ok(reader.open(s,id))
    assert.ok(!ready()&&signed().length===n)
    press('Digit1')
    press('Enter')
    assert.deepEqual(signed().at(-1),{type:'record',id,answer:id==='contact'?'knocked':'tallyPublic'})
    s.mode='sandbox'
    r.knocked=r.secondWatch=true
  }
})

test('the emergency bus restores only three intact feeds and powers the mailroom',t=>{
  const {s,reader,actions,find,click,press}=setup(t)
  s.voyage.wreck=true
  s.voyage.records={sable:true}
  reader.open(s,'post')
  assert.match(find('.tablet').textContent,/emergency bus/)
  press('Enter')
  assert.deepEqual(actions.pop(),{type:'close'})
  assert.ok(reader.open(s,'switchboard'))
  const ready=()=>!find('[data-reader=accept]').disabled
  assert.ok(!ready())
  press('Digit1')
  press('Enter')
  assert.ok(!ready())
  click('3')
  assert.ok(ready())
  click('2')
  assert.ok(!ready())
  press('Numpad2')
  press('Enter')
  assert.equal(actions.at(-1).id,'switchboard')
  s.voyage.records.switchboard=true
  reader.open(s,'post')
  assert.ok(find('.mail-envelope'))
  click('accept')
  assert.equal(actions.at(-1).id,'post')
  reader.open(s,'switchboard')
  assert.ok(find('[data-reader="2"]').disabled)
  press('Enter')
  assert.deepEqual(actions.at(-1),{type:'close'})
})

test('the enlarger needs registration, and the mail route requires a deliberate choice without assist',t=>{
  const {s,reader,actions,find,click,press}=setup(t)
  s.voyage.wreck=true
  s.voyage.records={sable:true,switchboard:true}
  reader.open(s,'darkroom')
  assert.ok(find('.enlarger img'))
  for(let i=0;i<10;i++)press('ArrowRight')
  press('Enter')
  assert.ok(!actions.length)
  click('right')
  assert.match(find('.match').textContent,/Registered/)
  press('Enter')
  assert.equal(actions.pop().id,'darkroom')
  s.voyage.records.darkroom=true
  reader.open(s,'wire')
  press('Enter')
  assert.deepEqual(actions.pop(),{type:'close'})
  s.voyage.records.post=true
  reader.open(s,'wire')
  press('KeyG')
  press('Enter')
  assert.ok(!actions.length)
  assert.ok(!find('[data-reader=guide]'))
  press('Digit1')
  assert.match(find('.match').textContent,/420 cr/)
  click('courier')
  assert.equal(find('[data-reader=courier]').getAttribute('aria-pressed'),'true')
  assert.match(find('.match').textContent,/Caldera/)
  click('accept')
  assert.deepEqual(actions.pop(),{type:'record',id:'wire',answer:'courier'})
  reader.hide()
  press('Enter')
  assert.ok(!actions.length)
  s.voyage.wreck=false
  reader.open(s,'airlock')
  press('KeyG')
  click('accept')
  assert.deepEqual(actions.pop(),{type:'record',id:'airlock'})
})

test('suit recorder matches the time of pressure loss with keyboard trim',t=>{
  const {s,reader,actions,find,press}=setup(t)
  assert.ok(reader.open(s,'airlock'))
  press('Enter')
  assert.equal(actions.length,0)
  for(let i=0;i<10;i++)press('ArrowRight')
  assert.equal(find('output').textContent,'03:17')
  press('Enter')
  press('Enter')
  assert.deepEqual(actions,[{type:'record',id:'airlock'}])
})

test('a bad knock can be cleared and the cell tries again',t=>{
  const {s,reader,actions,find,click,press}=setup(t)
  reader.open(s,'resonator')
  for(let i=0;i<5;++i)click('short')
  assert.ok(find('[data-reader="accept"]').disabled)
  click('clear')
  for(const k of '11122')press('Digit'+k)
  click('accept')
  assert.equal(actions.length,11)
  assert.deepEqual(actions.at(-1),{type:'record',id:'resonator'})
})

test('assisted recovery, field review and unknown sources',t=>{
  const {s,reader,actions,find,click}=setup(t)
  for(const id of ['mast','fossil','quarters','lab','recorder','scope','notice']){
    reader.open(s,id)
    assert.ok(!find('.sample').innerHTML.includes('NaN'))
    if(id!=='notice')click('guide')
    click('accept')
    assert.deepEqual(actions.at(-1),{type:'record',id})
    s.evidence.found[id]=true
    reader.open(s,id)
    assert.ok(!find('[data-reader="accept"]').disabled)
    assert.ok(find('.dial').hidden)
  }
  assert.equal(reader.open(s,'constructor'),false)
})

test('Estuary bearings, paired tides and reversed knocks work without automatic tuning',t=>{
  const {s,reader,actions,find,press}=setup(t)
  s.place='atmosphere'
  for(const [id,count,key] of [['skiff',13,'ArrowRight'],['hydrophone',7,'ArrowLeft']]){
    assert.ok(reader.open(s,id))
    assert.ok(find('[data-reader="accept"]').disabled)
    for(let i=0;i<count;i++)press(key)
    const graph=find('.sample').innerHTML
    assert.ok(graph.includes('<svg')&&!/NaN|undefined/.test(graph))
    assert.equal(find('output').textContent,id==='skiff'?'255°':'9 h')
    press('Enter')
    assert.deepEqual(actions.at(-1),{type:'record',id})
  }
  reader.open(s,'orchard')
  for(const k of '22111')press('Digit'+k)
  press('Enter')
  assert.deepEqual(actions.at(-1),{type:'record',id:'orchard'})
})

test('map marks a destination without resetting the survey trail',t=>{
  const {s,root,dispatch,actions,find}=setup(t)
  plotSite(root,s,{colliders:[[-5,-67,1,-60]],sites:[
    {id:'lift',p:[0,1,-43],name:'Board'},
    {id:'lab',p:[2,1,-88],name:'Vacuum bell'},
  ]},dispatch)
  assert.equal(find('h2').textContent,'Nacre outpost')
  root.querySelectorAll('.sites button')[1].click()
  assert.deepEqual(actions.pop(),{type:'mark',id:'lab'})
  find('.route').click()
  assert.deepEqual(actions.pop(),{type:'mark',id:''})
  assert.equal(s.evidence.next,undefined)
  assert.equal(controls(s)[0][0],'interact')
})
