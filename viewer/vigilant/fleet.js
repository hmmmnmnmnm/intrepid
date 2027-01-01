// Leave the scout viewer independent. Carry only compatible views and environments.
import { icon } from '../interface/markup.js'
import scout from './scout.webp'
import escortJpg from './vigilant.jpg'
import './fleet.css'
const ships=[
 ['Intrepid','SC-07','Deep survey scout','88.2 m',scout],
 ['Vigilant','R13','Picket destroyer','96 m','data:image/jpeg;base64,'+btoa(String.fromCharCode(...escortJpg))]
]
const shared = new Set('orbit stern bow deckplan command refuel canisters gear apronkeel tankage water payload magazine walkout ride suits bridge'.split(' '))
export function fleet(root) {
 const index=1
 const bar=root.querySelector('.iv-brand')
 if(!bar)return ()=>{}
 const wrap=document.createElement('div'),trigger=document.createElement('button'),panel=document.createElement('dialog')
 wrap.className='fleet-toggle'
 bar.before(wrap);wrap.append(bar,trigger)
 trigger.className='fleet-choose'
 trigger.setAttribute('aria-label','Choose ship, '+ships[index][0])
 trigger.setAttribute('aria-haspopup','dialog')
 trigger.title='Choose ship · Shift + V'
 trigger.innerHTML='<span>Ships</span>'+icon('up')
 panel.className='iv-panel fleet-menu'
 panel.setAttribute('aria-label','Choose a ship')
 panel.innerHTML='<div class="iv-panel-head"><h2>Choose a ship</h2><button aria-label="Close ship picker">'+icon('close')+'</button></div><div class="iv-scroll"></div>'
 root.querySelector('.iv').append(panel)
 const rows=ships.map(([name,rev,role,length,img],i)=>{
   const row=document.createElement('a')
   row.className='fleet-row'
   row.innerHTML='<img alt="" src="'+img+'"><span><small>'+rev+' &nbsp; / &nbsp; '+length+'</small><strong>'+name+'</strong><span>'+role+'</span></span>'+icon(i===index?'check':'next')
   if(i===index){
     row.setAttribute('aria-current','true')
     row.onclick=e=>{e.preventDefault();panel.close()}
   }
   panel.lastElementChild.append(row)
   return row
 })
 function show(){
   document.exitPointerLock?.()
   root.querySelectorAll('.iv-panel:not([hidden]):not(dialog) .iv-close').forEach(b=>b.click())
   const [id,q]=location.hash.slice(1).split('?'),env=new URLSearchParams(q).get('env')
   const sharedEnv=env && env!=='dock'?'?env='+encodeURIComponent(env):''
   rows[index].href=location.href
   const scoutPage=location.protocol==='file:'?'../index.html':'../?v='+__SCOUT_PAGE_REV__
   rows[0].href=scoutPage+'#'+(shared.has(id)?id:'orbit')+sharedEnv
   trigger.setAttribute('aria-expanded','true');panel.showModal();rows[index].focus()
 }
 trigger.onclick=show
 panel.querySelector('button').onclick=()=>panel.close()
 panel.onclose=()=>{trigger.setAttribute('aria-expanded','false');trigger.focus()}
 panel.onclick=e=>{if(e.target===panel){const r=panel.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)panel.close()}}
 const key=e=>{
   if(panel.open){
     e.stopImmediatePropagation()
     if(e.key.startsWith('Arrow')){e.preventDefault();rows[document.activeElement===rows[0]?1:0].focus()}
     if(e.key==='Escape'){e.preventDefault();panel.close()}
   }else if(e.shiftKey&&e.code==='KeyV'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.target.matches('input,textarea')){
     e.stopImmediatePropagation();e.preventDefault();show()
   }
 }
 window.addEventListener('keydown',key,true)
 return ()=>{window.removeEventListener('keydown',key,true);panel.remove();wrap.replaceWith(bar)}
}
