import {icon} from '../interface/markup.js'
import {normalize,nextRow,reveal} from '../interface/navigation.js'
import './hardware.css'
import {mountFitting} from './hardware.js'
import {fittings,deckName,ladderName,directory,entries,trail,thresholds,hullReference,inspectLink} from './inspection.js'
import {byId as views} from './views.js'
import {indexed} from './tour.js'
import spec from './ship.json' with {type:'json'}

const gates=a=>(a.gates||[]).map(id=>spec.gates[id]?.title||id)
const station=a=>a.address?'D2 · '+a.address.split('station ').at(-1):deckName[a.zone]+' · S '+a.point[1].toFixed(1)
const peer=a=>{
 const side=a.id.at(-1)
 return side==='P'||side==='S'?entries.get(a.id.slice(0,-1)+(side==='P'?'S':'P')):null
}
function markers(a,r){
 const f=fittings.get(a.id)
 if(!f)return ''
 const [x,,s]=f.p,[u,,t]=a.target
 const d=r*.96
 return '<g stroke-linejoin="round" stroke-linecap="round">'+
   '<path d="M'+u+' '+t+' L'+x+' '+s+'" stroke="#86f1e3" stroke-width="'+r*.33+'" stroke-dasharray=".6 .55" fill="none"/>'+
   '<path transform="translate('+x+' '+s+')" d="M0 '+(-d)+' L'+d+' 0 0 '+d+' '+(-d)+' 0Z" fill="#83efe3" stroke="#091823" stroke-width="'+r*.29+'"/></g>'
}
const chart=(a,wide=false)=>{
 const route=trail(a),[x,s]=a.point,r=wide?1.28:.58
 const line=route?'<polyline points="'+route.path.map(p=>p.join(',')).join(' ')+'" fill="none" stroke-linejoin="round" stroke-linecap="round"/>':''
 return '<g stroke="#061222" stroke-width="'+(r*1.35)+'">'+line+'</g>'+
   '<g stroke="#ffc451" stroke-width="'+(r*.76)+'">'+line+'</g>'+
   '<circle cx="'+x+'" cy="'+s+'" r="'+r+'" fill="#ffc451" stroke="#101a24" stroke-width="'+r*.42+'"/>'+
   '<circle cx="'+x+'" cy="'+s+'" r="'+r*1.95+'" fill="none" stroke="#ffc451" stroke-width="'+r*.32+'"/>'+markers(a,r)
}
const make=(parent,tag,text)=>{
 const el=document.createElement(tag)
 if(text)el.textContent=text
 parent.append(el)
 return el
}
function viewGroup(pane,title,ids){
 make(pane,'h3',title)
 const group=make(pane,'div')
 group.className='r-view-grid'
 for(const id of ids){
   const view=views.get(id),button=make(group,'button')
   button.className='iv-option';button.dataset.view=id
   button.innerHTML=icon(view.mode)+'<span></span>'+icon('next')
   button.querySelector('span').textContent=view.title
 }
}
export function createDirectory(root,state,on,act,locator){
 const $=sel=>root.querySelector(sel)
 mountFitting(root,state)
 const hud=make($('.iv-surface'),'aside')
 hud.className='iv-bar r-hardware';hud.hidden=true
 hud.setAttribute('aria-label','Linked inspection')
 const hudLabel=make(hud,'span'),hudTitle=make(hudLabel,'b'),hudAddress=make(hudLabel,'small')
 const jump=make(hud,'button')
 on(jump,'click',()=>{
   if(state.outside)act('backPanel')
   else if(state.id==='gear')act('inspect',entries.get('svcgear3S'))
   else act('outside',state.id)
 })
 function hardware(){
   const returning=!!state.outside,gear=!returning&&state.id==='gear'
   const key=state.outside||(gear?'svcgear3S':state.id)
   const item=entries.get(key),f=fittings.get(key)
   hud.hidden=!f||!!state.start
   if(hud.hidden)return
   const name=returning?'Back to panel':gear?'Open panel':'See outside'
   jump.innerHTML=icon(returning?'back':gear?'walk':'orbit')+'<span>'+name+'</span>'
   jump.title=(returning||gear?item.title:item.hardwareTitle)
   hudTitle.textContent=gear?item.title:returning?item.hardwareTitle:item.title
   const [deck,side,passage,distance]=item.address.split(' · ')
   hudAddress.textContent=returning?hullReference(item):[deck,distance,side,passage].join(' · ')
   hud.title=hudTitle.textContent+' · '+hudAddress.textContent
 }
 const trigger=document.createElement('button')
 trigger.className='r-access'
 trigger.setAttribute('aria-controls','r-directory')
 trigger.setAttribute('aria-expanded','false')
 trigger.setAttribute('aria-keyshortcuts','J')
 trigger.setAttribute('aria-label','Access')
 trigger.title='Access decks, inspections and compartments (J)'
 trigger.innerHTML=icon('map')+'<span>Access</span>'
 $('.iv-doors').before(trigger)
 const panel=make($('.iv-surface'),'section')
 panel.className='iv-panel';panel.id='r-directory';panel.hidden=true
 panel.setAttribute('aria-label','Ship access')
 panel.innerHTML='<div class="iv-panel-head"><h2>Ship access</h2><span class="iv-open-count" role="status"></span>'+
   '<button class="iv-close" aria-label="Close access panel">'+icon('close')+'</button></div>'+
   '<div class="r-access-switch" role="group" aria-label="Access tools">'+
   '<button data-access="directory" aria-controls="r-stops">Directory</button>'+
   '<button data-access="decks" aria-controls="r-deck-views">Decks</button>'+
   '<button data-access="inspection" aria-controls="r-inspection-views">Inspection</button></div>'+
   '<div id="r-deck-views" class="iv-scroll r-shortcuts" hidden></div>'+
   '<div id="r-inspection-views" class="iv-scroll r-shortcuts" hidden></div>'+
   '<div id="r-stops" class="r-columns"><div class="r-browser">'+
   '<div class="iv-filters"><label class="iv-search">'+icon('search')+
   '<input type="search" aria-label="Find equipment or compartment" placeholder="Find a stop" autocomplete="off" spellcheck="false" enterkeyhint="go" aria-controls="r-entries"></label>'+
   '<label class="iv-group"><select aria-label="Type or deck" aria-controls="r-entries"><option value="">All types</option><option value="rooms">Compartments</option></select>'+icon('up')+'</label></div>'+
   '<div id="r-entries" class="iv-scroll"></div><div class="iv-empty" hidden>No matching stops<button>Clear filters</button></div></div>'+
   '<section class="r-card" aria-label="Route details"><div class="iv-scroll"><button class="r-back">'+icon('back')+'All results</button>'+
   '<div class="r-location"></div><h3></h3><p class="r-purpose"></p>'+
   '<figure><svg viewBox="-2 -23 100 46" role="img" aria-label="Route from nearest ladder, bow to the left">'+
   '<g transform="matrix(0 1 1 0 0 0)"><g class="r-base"></g><g class="r-ink"></g></g></svg>'+
   '<figcaption></figcaption></figure><div class="r-fitting" hidden><div><h4></h4><p></p></div><button class="r-outside">'+icon('orbit')+'See outside</button></div><div class="r-notes"></div></div>'+
   '<div class="r-actions"><button class="r-inspect">'+icon('walk')+'Inspect</button>'+
   '<button class="r-depart">'+icon('map')+'Start at ladder</button></div></section></div>'
 const q=sel=>panel.querySelector(sel)
 const search=q('input'),filter=q('select'),list=q('#r-entries'),details=q('.r-card .iv-scroll')
 const decks=q('#r-deck-views'),inspection=q('#r-inspection-views')
 viewGroup(decks,'Three decks',['exploded','deckplan','serviceDeck','upperdeck','longitudinal','transverse','drivewatch'])
 viewGroup(decks,'Off watch and repair',['mess','exercise','quiet','fabrication','droneline','dcport'])
 viewGroup(inspection,'Inspection',['routes','foreHarness','junctions','aftHarness','bearing','lids','watchService'])
 const links=make(inspection,'nav')
 links.className='iv-links';links.setAttribute('aria-label','Service references')
 links.innerHTML='<a href="guide/service.html">Service index'+icon('link')+'</a>'+
   '<a href="guide/index.html#procedure">Service procedures'+icon('link')+'</a>'
 const tools=panel.querySelectorAll('[data-access]')
 function switchTool(name){
   for(const button of tools){
     const active=button.dataset.access===name
     button.setAttribute('aria-pressed',active)
     const pane=q('#'+button.getAttribute('aria-controls'))
     pane.hidden=!active
     if(active&&name!=='directory'){
       pane.scrollTop=0
       for(const view of pane.querySelectorAll('[data-view]')){
         if(view.dataset.view===state.id)view.setAttribute('aria-current','true')
         else view.removeAttribute('aria-current')
       }
     }
   }
   q('.iv-open-count').hidden=name!=='directory'
 }
 for(const button of tools)on(button,'click',()=>switchTool(button.dataset.access))
 const local=document.createElementNS('http://www.w3.org/2000/svg','g')
 locator.querySelector('.escort-you').before(local)
 const deck=locator.querySelector('.escort-chart').cloneNode(true)
 deck.removeAttribute('class');q('.r-base').append(deck)
 const types=new Map()
 for(const item of directory){
   const {kind}=item
   if(!types.has(kind)){
     types.set(kind,[])
     filter.add(new Option(kind,kind))
   }
   types.get(kind).push(item)
 }
 const rows=[],byItem=new Map(),itemsByView=new Map()
 let selected,visible=rows,previous,previousRoute
 function detail(row){
   if(!row||row===selected)return
   selected?.button.removeAttribute('aria-current')
   selected=row;row.button.setAttribute('aria-current','true')
   const a=row.item,route=trail(a)
   const fitting=fittings.get(a.id)
   q('.r-location').textContent=a.address||station(a)+' · '+a.id
   q('.r-card h3').textContent=a.title
   q('.r-purpose').textContent=a.task||a.purpose
   for(const layer of deck.querySelectorAll('[data-deck]'))layer.style.display=layer.dataset.deck===a.zone?'':'none'
   q('.r-ink').innerHTML=chart(a,true)
   const caption=q('figcaption'),link=q('.r-fitting')
   caption.textContent=route?ladderName[route.slot]+' · '+route.distance.toFixed(1)+' m to stop':'Inspection point'
   link.hidden=!fitting
   if(fitting){
     const key=make(caption,'span','◇ Hull fitting')
     key.className='r-marker-key'
     q('.r-fitting h4').textContent=fitting.name
     q('.r-fitting p').textContent=hullReference(a)
   }
   q('.r-depart').hidden=!route?.distance
   const body=q('.r-notes');body.replaceChildren()
   function note(caption,text){
     if(!text)return
     make(body,'h4',caption);make(body,'p',text)
   }
   if(fitting){
     const equipment=views.get(indexed(a.id))
     make(body,'h4','Equipment view')
     make(body,'button',equipment.title+' ›').dataset.equipment=equipment.id
     const opposite=peer(a)
     if(opposite){
       make(body,'h4','Opposite station')
       make(body,'button',opposite.title+' ›').dataset.goto=opposite.id
     }
   }else note('Approach',a.route)
   note('Services',a.feeds?.join(' · '))
   note('Equipment',a.equipment?.join(' · '))
   const doors=thresholds(a).map(g=>g.title)
   note('Doors along route',doors.join(' → '))
   note('Local doors',gates(a).filter(g=>!doors.includes(g)).join(' · '))
   if(a.via?.length){
     make(body,'h4','Connections')
     for(const id of a.via){
       const next=entries.get(id)
       if(next)make(body,'button',next.title+' ›').dataset.goto=id
     }
   }
   details.scrollTop=0
 }
 function show(row){
   detail(row)
   panel.classList.add('r-detail')
   q('.r-inspect').focus({preventScroll:true})
 }
 function inspect(){
   if(selected)act('inspect',selected.item)
 }
 function returnToList(){
   panel.classList.remove('r-detail')
   if(selected)reveal(selected.button)
 }
 on(q('.r-back'),'click',returnToList)
 on(q('.r-inspect'),'click',inspect)
 on(q('.r-outside'),'click',()=>act('outside',selected.item.id))
 on(q('.r-depart'),'click',()=>act('depart',selected.item))
 for(const [group,items] of types){
   const heading=make(list,'h3',group)
   for(const item of items){
     const button=make(list,'button')
     button.dataset.stop=item.id
     make(button,'span',item.title)
     make(button,'small',station(item))
     const crossed=thresholds(item)
     const tube=crossed.some(g=>g.id.startsWith('jt'))?'jefferies jeffries maintenance crawlspace':''
     const terms=normalize([group,item.id,item.title,item.address,item.hardwareTitle,station(item),hullReference(item),tube,item.purpose,item.task,item.route,...item.feeds||[],...item.equipment||[],...gates(item),...crossed.map(g=>g.title)].join(' '))
     const row={group,heading,button,terms,item}
     rows.push(row);byItem.set(item.id,row)
     if(inspectLink(item)===item.view)itemsByView.set(item.view,row)
     on(button,'click',()=>show(row))
     on(button,'focus',()=>detail(row))
   }
 }
 function refresh(preferred){
   panel.classList.remove('r-detail')
   const tokens=normalize(search.value).split(/\s+/).filter(Boolean),type=filter.value
   visible=[]
   for(const row of rows){
     const ok=!type||(type==='rooms'?row.item.rect:row.group===type)
     row.button.hidden=!ok||!tokens.every(t=>row.terms.includes(t))
     row.heading.hidden=true
     if(!row.button.hidden)visible.push(row)
   }
   for(const row of visible)row.heading.hidden=false
   q('.iv-open-count').textContent=visible.length+(visible.length===1?' stop':' stops')
   list.hidden=!visible.length;q('.iv-empty').hidden=!!visible.length
   q('.r-card').hidden=!visible.length
   const exact=visible.find(r=>normalize(r.item.id)===tokens.join(' '))
   if(exact&&tokens.length){
     for(const row of visible){row.button.hidden=row!==exact;row.heading.hidden=true}
     exact.heading.hidden=false;visible=[exact]
     q('.iv-open-count').textContent='1 stop'
   }
   const current=preferred&&visible.includes(preferred)?preferred:visible[0]
   if(!current)return
   detail(current)
   list.scrollTop=0;current.button.scrollIntoView({block:'nearest'})
 }
 function clear(current){
   search.value='';filter.value='';refresh(current)
 }
 on(q('.r-notes'),'click',e=>{
   if(e.target.dataset.equipment)return act('view',e.target.dataset.equipment)
   const row=byItem.get(e.target.dataset.goto)
   if(row){clear(row);show(row)}
 })
 on(search,'input',()=>refresh())
 on(filter,'change',()=>refresh())
 on(q('.iv-empty button'),'click',()=>{clear();search.focus()})
 on(search,'keydown',e=>{
   if(!visible.length||e.isComposing)return
   if(e.key==='Enter'&&!e.repeat){e.preventDefault();inspect()}
   if(e.key==='ArrowDown'||e.key==='ArrowUp'){
     e.preventDefault();reveal((e.key==='ArrowDown'?selected:visible.at(-1)).button)
   }
 })
 on(list,'keydown',e=>{
   const row=nextRow(e,visible,byItem.get(e.target.dataset.stop))
   if(row)reveal(row.button)
 })
 on(panel,'keydown',e=>{
   if(e.key==='Escape'&&panel.classList.contains('r-detail')&&q('.r-back').offsetWidth){
     e.preventDefault();returnToList()
   }
 })
 return {
   open(term=''){
     switchTool('directory')
     const linked=state.start?.entry.id||state.outside||views.get(state.id)?.panelId
     const closest=byItem.get(linked)||itemsByView.get(state.id)
     search.value=term;filter.value='';refresh(closest||selected)
     if(matchMedia('(pointer:fine)').matches){search.focus({preventScroll:true});search.select()}
     else q('.iv-close').focus({preventScroll:true})
   },
   locate(){
     hardware()
     const start=state.start
     const dest=start?.entry||itemsByView.get(state.id)?.item
     const entry=dest?.zone===state.zone?dest:null
     if(entry!==previous){local.innerHTML=entry?chart(entry):'';previous=entry}
     const activate=start&&previousRoute!==start
     previousRoute=start
     return activate
   }
 }
}
