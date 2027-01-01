import {icon} from '../interface/markup.js'
import {weapons, weaponForView, facts, notes, serial, references} from './weapons.js'
import './weapon-panel.css'

export function createWeaponPanel(root,on,toggle) {
  const find = selector => root.querySelector(selector)
  const open = '<button type="button" aria-controls="r-weapons" aria-expanded="false">'+icon('turret')+'Weapon systems</button>'
  find('.iv-bottom').insertAdjacentHTML('beforeend','<div class="iv-bar r-weapon-shortcut" hidden>'+open+'</div>')
  find('#iv-guide .iv-panel-head h2').insertAdjacentHTML('afterend',open)
  find('#r-operations .r-banks').insertAdjacentHTML('beforebegin',open)
  for(const b of root.querySelectorAll('[aria-controls="r-weapons"]'))
    on(b,'click',()=>toggle('r-weapons',false,b))

  const panel=document.createElement('section')
  panel.className='iv-panel'
  panel.id='r-weapons'
  panel.hidden=true
  panel.setAttribute('aria-labelledby','r-weapons-title')
  panel.innerHTML=`
    <div class="iv-panel-head"><h2 id="r-weapons-title">Weapon systems</h2>
      <button type="button" class="iv-close" aria-label="Close weapon systems">${icon('close')}</button>
    </div>
    <div class="r-weapon-switch">
      <button type="button" aria-label="Previous system">${icon('back')}</button>
      <select aria-label="Weapon system">${weapons.map((w,i)=>`<option value="${w.id}">${serial(i)} · ${w.title}</option>`).join('')}</select>
      <button type="button" aria-label="Next system">${icon('next')}</button>
    </div>
    <div class="iv-scroll" tabindex="0" role="region" aria-label="System details"></div>`
  find('.iv-surface').append(panel)
  const select=panel.querySelector('select')
  const body=panel.querySelector('.iv-scroll')
  // Build once so the standard data-view handlers perform every camera change.
  for(const w of weapons){
    const buttons=Object.entries(w.views).map(([id,label])=>
      `<button type="button" data-view="${id}">${label}</button>`).join('')
    body.insertAdjacentHTML('beforeend',`<article hidden>
      <p class="r-weapon-role">${w.role}</p>
      <div class="r-weapon-views" role="group" aria-label="Inspect in 3D">${buttons}</div>
      ${facts(w)}${notes(w)}
      <nav aria-label="Further reading">${references(w,'guide/')}
        <a href="guide/weapons.html#${w.id}">Illustrated guide ↗</a>
      </nav>
    </article>`)
  }
  function show(index){
    select.selectedIndex=(index+weapons.length)%weapons.length
    Array.from(body.children).forEach((article,i)=>article.hidden=i!==select.selectedIndex)
    body.scrollTop=0
  }
  on(select,'change',()=>show(select.selectedIndex))
  on(select.previousElementSibling,'click',()=>show(select.selectedIndex-1))
  on(select.nextElementSibling,'click',()=>show(select.selectedIndex+1))
  let subject
  return {
    current(view){
      subject=weaponForView(view.id)
      find('.r-weapon-shortcut').hidden=!subject||view.mode==='walk'
      for(const b of body.querySelectorAll('button[data-view]')){
        if(b.dataset.view===view.id)b.setAttribute('aria-current','true')
        else b.removeAttribute('aria-current')
      }
    },
    open(){
      show(subject?weapons.findIndex(w=>w.id===subject):0)
      select.focus({preventScroll:true})
    }
  }
}
