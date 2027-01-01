// Only the camera and a compatible environment can travel between ships.
import { icon } from '../interface/markup.js'
import scout from './scout.webp'
import escortJpg from './vigilant.jpg'
import './fleet.css'
const ships=[
 ['Intrepid','SC-07','Deep survey scout','88.2 m',scout],
 ['Vigilant','R13','Picket destroyer','96 m','data:image/jpeg;base64,'+btoa(String.fromCharCode(...escortJpg))]
]
const shared = new Set('orbit stern bow deckplan command refuel canisters gear apronkeel tankage water payload magazine walkout ride suits bridge'.split(' '))
export function fleet(root,index,otherPage) {
 const bar=root.querySelector('.iv-brand')
 if(!bar)return ()=>{}
 const wrap=document.createElement('div'),trigger=document.createElement('button'),panel=document.createElement('dialog')
 wrap.className='fleet-toggle'
 bar.before(wrap);wrap.append(bar,trigger)
 trigger.className='fleet-choose'
 trigger.setAttribute('aria-label','Ships, current ship '+ships[index][0])
 trigger.setAttribute('aria-keyshortcuts','Shift+V')
 trigger.setAttribute('aria-haspopup','dialog')
 trigger.setAttribute('aria-expanded','false')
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
 const formation=document.createElement('a')
 formation.className='fleet-formation'
 formation.href=(index?'':otherPage)+'#escort'
 formation.textContent='See both ships in formation'
 formation.onclick=()=>panel.close()
 panel.lastElementChild.append(formation)
 const choices=[...rows,formation]

 // Both viewers start with the scout template. Keep its new-tab link with
 // the view description, before Vigilant replaces the other ship files.
 const briefing=root.querySelector('#iv-guide a[href$="#briefing"]')
 if(briefing){
   briefing.className='fleet-briefing'
   if(index)briefing.href='guide/index.html#orders'
   else if(location.protocol==='file:')briefing.href='../index.html#briefing'
   briefing.innerHTML=ships[index][0]+' briefing'+icon('link')
   root.querySelector('#iv-guide .iv-intro').append(briefing)
 }

 function show(){
   if(trigger.closest('[hidden]')||panel.open)return
   document.exitPointerLock?.()
   root.querySelectorAll('.iv-panel:not([hidden]):not(dialog) .iv-close').forEach(b=>b.click())
   const [id,q]=location.hash.slice(1).split('?'),env=new URLSearchParams(q).get('env')
   const sharedEnv=env && env!=='dock'?'?env='+encodeURIComponent(env):''
   rows[index].href=location.href
   const target=id==='landed'?'surface':id==='surface'?'landed':shared.has(id)?id:'orbit'
   const startTour=!index&&target==='orbit'&&!sharedEnv
   rows[1-index].href=otherPage+'#'+(startTour?'landed?list=tour':target+sharedEnv)
   trigger.setAttribute('aria-expanded','true');panel.showModal();rows[index].focus()
 }
 trigger.onclick=show
 panel.querySelector('button').onclick=()=>panel.close()
 panel.onclose=()=>{trigger.setAttribute('aria-expanded','false');trigger.focus()}
 panel.onclick=e=>{if(e.target===panel){const r=panel.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)panel.close()}}
 const key=e=>{
   if(panel.open){
     e.stopImmediatePropagation()
     if(e.key.startsWith('Arrow')){
       e.preventDefault()
       const step=e.key==='ArrowUp'||e.key==='ArrowLeft'?-1:1
       const current=choices.indexOf(document.activeElement)
       choices[current<0?index:(current+step+choices.length)%choices.length].focus()
     }
     if(e.key==='Escape'){e.preventDefault();panel.close()}
   }else if(e.shiftKey&&e.code==='KeyV'&&!e.isComposing&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.target.closest?.('input,textarea,select,[contenteditable]')){
     e.stopImmediatePropagation();e.preventDefault()
     if(!e.repeat)show()
   }
 }
 const resume=e=>{if(e.persisted&&panel.open)panel.close()}
 window.addEventListener('pageshow',resume)
 window.addEventListener('keydown',key,true)
 return ()=>{window.removeEventListener('pageshow',resume);window.removeEventListener('keydown',key,true);panel.remove();wrap.replaceWith(bar)}
}
