import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {Window} from 'happy-dom'
import {createManuals} from './manuals.js'

function reader(t){
  const win=new Window({url:'https://fleet.example/viewer/vigilant/',settings:{disableIframePageLoading:true}})
  t.after(()=>win.close())
  const root=win.document.body
  root.innerHTML=`<div class="iv">
    <nav class="r-guide-topics"></nav>
    <section id="r-scs"><button class="iv-close"></button><button data-scs-tab="eva" aria-pressed="true"></button></section>
    <a href="guide/index.html#plans?sheet=service">Plans</a>
  </div>`
  const dialog=createManuals(root,(el,type,fn)=>el.addEventListener(type,fn))
  return {win,dialog,find:q=>root.querySelector(q)}
}

test('Guide and Systems open the operating manual at the watch or active station without loading files',t=>{
  const {dialog,find}=reader(t)
  find('.r-guide-topics button').click()
  assert.ok(dialog.open)
  assert.match(find('article').textContent,/Mother/)
  dialog.close()
  find('#r-scs .r-read').click()
  assert.match(find('article').textContent,/Jump out/)
  for(const tab of ['watch','bridge','relief','shop','drive','power','water','eva','service','sound']){
    const b=find('[data-chapter="'+tab+'"]')
    b.click()
    assert.equal(b.getAttribute('aria-pressed'),'true')
    assert.ok(dialog.querySelectorAll('ol li').length>=3)
    if(tab==='bridge')assert.match(find('article').textContent,/left half.*right half.*Command thrust.*Shift\+T/s)
    assert.equal(find('iframe'),null)
  }
})

test('published references open on demand, preserve the requested sheet and unload on close',t=>{
  const {win,dialog,find}=reader(t)
  find('a[href^="guide/"]').click()
  assert.equal(find('iframe').src,'https://fleet.example/viewer/vigilant/guide/index.html#plans?sheet=service')
  const picker=find('select')
  for(const ref of ['design.html','index.html','duty.html','watchbook.html','weapons.html','service.html','gallery.html','Vigilant-refit.pdf']){
    picker.value=ref
    picker.dispatchEvent(new win.Event('change'))
    const url=find('iframe').src
    assert.equal(url,'https://fleet.example/viewer/vigilant/guide/'+ref)
    assert.equal(find('#r-manuals a').href,url)
    assert.equal(dialog.querySelectorAll('iframe').length,1)
    assert.ok(existsSync(new URL('../../docs/viewer/vigilant/guide/'+ref,import.meta.url)))
  }
  find('#r-manuals header button').click()
  assert.equal(dialog.open,false)
  assert.equal(find('iframe'),null)
})
