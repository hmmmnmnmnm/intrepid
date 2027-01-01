import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {Window} from 'happy-dom'
import {template} from '../interface/markup.js'
import {allViews,byId} from './views.js'
import {weaponForView} from './weapons.js'
import {createOverview} from './overview.js'

function setup(t){
  const window=new Window()
  t.after(()=>window.close())
  const root=window.document.body
  root.innerHTML=template
  const find=s=>root.querySelector(s)
  find('#iv-guide .iv-scroll').insertAdjacentHTML('beforebegin','<nav class="r-guide-topics"></nav>')
  const calls=[]
  const overview=createOverview(root,(el,event,fn)=>el.addEventListener(event,fn),(...args)=>calls.push(args))
  return {root,find,calls,overview}
}

test('Ship Overview opens from Guide and orbit without overlapping the weapon shortcut',t=>{
  const {find,calls,overview}=setup(t)
  const shortcut=find('.r-overview-shortcut')
  overview.current(byId.get('orbit'))
  assert.equal(shortcut.hidden,false)
  for(const b of [shortcut.querySelector('button'),find('#iv-guide [aria-controls="r-overview"]')]){
    b.click()
    assert.deepEqual(calls.pop(),['r-overview',false,b])
  }
  for(const view of allViews){
    overview.current(view)
    if(view.mode!=='walk' && weaponForView(view.id))assert.ok(shortcut.hidden,view.id)
  }
})

test('overview stops use inspection views and link to the published illustration and chapters',t=>{
  const {find,overview}=setup(t)
  const panel=find('#r-overview')
  const stops=[...panel.querySelectorAll('[data-view]')]
  assert.deepEqual(stops.map(b=>b.dataset.view),['pickets','alongside','exploded','hammerfall'])
  for(const button of stops){
    const view=byId.get(button.dataset.view)
    assert.ok(view && !view.open && view.id!=='escort',button.dataset.view)
    overview.current(view)
    assert.deepEqual([...panel.querySelectorAll('[aria-current=true]')],[button])
  }
  const docs=new URL('../../docs/viewer/vigilant/',import.meta.url)
  assert.ok(existsSync(new URL(panel.querySelector('img').getAttribute('src'),docs)))
  for(const link of panel.querySelectorAll('a')){
    const [page,id]=link.getAttribute('href').split('#')
    assert.ok(readFileSync(new URL(page,docs),'utf8').includes('id="'+id+'"'),id)
  }
})
