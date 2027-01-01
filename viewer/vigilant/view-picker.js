import {directory,entries} from './inspection.js'
import {icon} from '../interface/markup.js'
import {createPreview} from '../interface/deck.js'
import {nextRow,normalize,reveal} from '../interface/navigation.js'
import {catalog,lists,chapters,labels,related,section} from './tour.js'

const chapter=new Map(chapters.flatMap(([title,keys])=>keys.split(' ').map(id=>[id,title])))
const hints={
 gear:'landing legs pad struts undercarriage',suits:'eva pressure spacesuit helmet rescue',
 command:'bridge',drive:'jump coil',crawlerBay:'damage control charger',bench:'tracked repair',
 berth:'sleep cabin',board:'game mess',quiet:'headset music',galley:'food kitchen'
}
const roomTerms=new Map()
for(const a of directory){
 if(!a.rect)continue
 const terms=[a.id,a.title,a.purpose,...a.equipment||[]]
 roomTerms.set(a.view,[...roomTerms.get(a.view)||[],...terms])
}
export function createPicker({picker,chart,state,on,select,act}){
 const get=q=>picker.querySelector(q)
 const list=get('.iv-scroll'),search=get('input'),empty=get('.iv-empty'),preview=get('.iv-preview')
 const pin=createPreview(get('.iv-preview svg'),chart)
 search.placeholder='Find any view by name or #'
 preview.insertAdjacentHTML('beforebegin','<div class="r-lists" role="group" aria-label="Collections"></div><div class="r-extras"><button></button><select aria-label="Related views"></select></div>')
 const tabs=get('.r-lists'),jump=get('.r-extras select'),resume=get('.r-extras button')
 let current,scope,candidate,visible,preferred
 function choose(v){if(v)select(v,search.value.trim()?'all':scope)}
 const views=catalog.map((v,index)=>{
   const button=document.createElement('button')
   button.type='button';button.className='iv-option';button.dataset.id=v.id
   button.innerHTML='<i aria-hidden="true"></i><span></span>'+icon('check')
   button.firstChild.style.backgroundPosition=(index%17)*6.25+'% '+Math.floor(index/17)*6.25+'%'
   button.querySelector('span').textContent=v.title
   const deck=v.zone==='upper'?'D3':v.zone==='service'?'D2':v.mode==='walk'?'D1':''
   const panel=entries.get(v.id)
   const terms=normalize([v.title,v.id,v.group,v.mode,deck,hints[v.id],labels[section(v)],
     panel?.hardwareTitle,panel?.address,panel?.task,...panel?.feeds||[],...roomTerms.get(v.id)||[]].join(' '))
   const view={...v,index,button,terms}
   on(button,'click',()=>choose(view))
   list.append(button)
   return view
 })
 const byId=new Map(views.map(v=>[v.id,v]))
 for(const [key,label] of Object.entries(labels)){
   const tab=document.createElement('button')
   tab.textContent=label;tab.dataset.list=key;tab.title=label+' · '+lists[key].length
   on(tab,'click',()=>{scope=key;search.value='';filter()})
   tabs.append(tab)
 }
 on(resume,'click',()=>act(state.list==='tour'?'leaveTour':'resume'))
 on(jump,'change',()=>{if(jump.value)select(byId.get(jump.value),'all')})
 function highlight(view){
   if(view===candidate)return
   candidate?.button.classList.remove('iv-candidate')
   candidate=view
   preview.hidden=!view
   if(!view)return
   view.button.classList.add('iv-candidate')
   get('.iv-preview strong').textContent=view.title
   get('.iv-preview span').innerHTML=icon(view.mode)+view.mode+' · '+(view.index+1)
   pin(view)
 }
 function filter(){
   const query=normalize(search.value),words=query.split(/\s+/)
   const key=query?'all':scope
   for(const tab of tabs.children)tab.setAttribute('aria-pressed',tab.dataset.list===key)
   const number=/^#?\d+$/.test(query)?Number(query.replace('#','')):0
   visible=lists[key].map(id=>byId.get(id)).filter(v=>!query||number===v.index+1||words.every(w=>v.terms.includes(w)))
   const fragment=document.createDocumentFragment()
   let group
   for(const v of visible){
     const name=key==='tour'?chapter.get(v.id):v.group
     if(group!==name){
       group=name
       const h=document.createElement('h3')
       h.textContent=name;fragment.append(h)
     }
     fragment.append(v.button)
   }
   list.replaceChildren(fragment)
   list.scrollTop=0
   empty.hidden=!!visible.length;list.hidden=!visible.length
   preferred=query?visible.find(v=>v.index+1===number||normalize(v.id)===query||normalize(v.title)===query)
       ||visible.find(v=>normalize(v.title).startsWith(query))
       ||visible.find(v=>words.every(w=>normalize(v.title).includes(w))):visible.find(v=>v===current)
   preferred??=visible[0]
   get('.iv-count').textContent=preferred?visible.length+' views, '+preferred.title:'No matching views'
   highlight(preferred)
   preferred?.button.scrollIntoView({block:'nearest'})
 }
 function clear(){search.value='';filter();search.focus({preventScroll:true})}
 on(search,'input',filter)
 on(empty.querySelector('button'),'click',clear)
 on(search,'keydown',e=>{
   if(e.isComposing||e.altKey||e.ctrlKey||e.metaKey)return
   if(e.key==='Enter'){e.preventDefault();if(!e.repeat)choose(candidate)}
   if(visible.length&&['ArrowDown','ArrowUp'].includes(e.key)){
     e.preventDefault();reveal((e.key==='ArrowDown'?preferred:visible.at(-1)).button)
   }
 })
 on(picker,'keydown',e=>{if(e.key==='Escape'&&search.value&&!e.isComposing){e.preventDefault();clear()}})
 on(list,'keydown',e=>{
   const next=nextRow(e,visible,byId.get(e.target.dataset.id))
   if(next)reveal(next.button)
 })
 function hover(e){
   const button=e.target.closest('.iv-option')
   if(button&&e.pointerType!=='touch')highlight(byId.get(button.dataset.id))
 }
 on(list,'focusin',hover);on(list,'pointermove',hover)
 on(list,'pointerleave',()=>highlight(byId.get(document.activeElement?.dataset?.id)||preferred))
 function open(view,searching){
   current=view;scope=state.list
   resume.textContent=scope==='tour'?'Exit tour':state.resume?'Resume tour':'Start tour'
   jump.replaceChildren(new Option('Related views',''))
   for(const id of related(view.id))jump.add(new Option(byId.get(id).title,id))
   jump.hidden=jump.length===1
   filter()
   if(searching)search.focus({preventScroll:true})
   else reveal(view.button)
 }
 function reset(){
   search.value=''
   // Keep the active option addressable even when a link or the keyboard
   // leaves a filtered set while the menu is closed.
   list.replaceChildren(...views.map(v=>v.button))
 }
 return {views,byId,open,reset}
}
