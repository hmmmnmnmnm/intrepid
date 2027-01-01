import {catalog as ordered} from './tour.js'
import {searchQuery} from './terminology.js'
import {searchAliases,viewTerms,matchingViews,roomLinks} from './view-picker.js'
import {normalize} from '../interface/navigation.js'
const aliases=searchAliases(ordered)
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const groups=[...new Set(ordered.map(v=>v.group))]
function photo(v,index){
 const number=String(index+1).padStart(2,'0')
 return '<article data-group="'+esc(v.group)+'" data-search="'+esc(viewTerms(v,aliases))+'" data-number="'+number+'"><a class="photo" href="stills/'+v.id+'.jpg" id="'+v.id+'"><div class="print"><img width="1440" height="810" loading="lazy" src="stills/'+v.id+'.jpg" alt="'+esc(v.title)+'"></div><div class="legend"><span>'+esc(v.title)+'</span><small>'+number+' · '+esc(v.group)+'</small></div></a><p hidden>'+esc(v.text)+'</p><a class="visit" href="../index.html#'+v.id+'">Open in 3D ↗</a></article>'
}
export function gallery(){
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#080e16"><title>Vigilant R15 · Ship gallery</title><link rel="icon" href="mark.svg"><link rel="stylesheet" href="flight.css"><style>'+
 '.heading input{width:min(32%,405px);background:var(--inset);color:var(--paper);border:1px solid var(--bright);font:16px/1.4 Arial,sans-serif;height:45px;padding:0 14px;border-radius:2px}.legend{flex-wrap:wrap;row-gap:4px}.legend span{overflow-wrap:anywhere}#tally{min-width:105px;text-align:right}.heading h1{margin-right:auto}@media(max-width:760px){.heading{flex-wrap:wrap}.heading input{width:100%;order:2}}html:not(.enhanced) .heading input{display:none}@media print{.heading input,.filters{display:none}}'+
 'body{min-height:100vh}main{padding:clamp(38px,5vw,98px) 0 72px}.heading{justify-content:space-between}h1{font:600 clamp(44px,5vw,77px)/1 var(--face);margin:8px 0 18px}.filters{gap:0 22px}.filters button{font-size:15px}.mast .visit{gap:20px}.mast .visit a{color:inherit}@media(max-width:490px){.mast .visit{display:flex;gap:19px;font-size:13px}}.visit{font:700 14px var(--sans);color:var(--amber);display:inline-flex;padding-block:9px;align-items:center;min-height:42px}article .photo{display:block}article[hidden]{display:none}.print{overflow:hidden}.print img{transition:transform .4s}.photo:hover img{transform:scale(1.045)}dialog{background:var(--night);color:var(--paper);border:1px solid var(--line);padding:0;width:min(1350px,96vw);max-height:96dvh;margin:auto}dialog::backdrop{background:#03080bed}dialog img{width:100%;height:min(70dvh,54vw);object-fit:contain;background:#030811}.cap{display:flex;align-items:center;gap:10px 22px;padding:12px 22px;flex-wrap:wrap}.cap b{font:700 22px var(--sans);flex:1}.cap p{width:100%;margin:0;color:var(--copy);max-width:90ch;padding-bottom:10px}.cap button{font-size:22px;min-height:44px;min-width:44px;border:1px solid var(--bright)}.cap button:hover{color:var(--amber)}@media(max-width:620px){.cap{padding:10px 14px;gap:9px}.cap b{min-width:100%}.cap p{font-size:14px}.filters{gap:0 14px}.filters button{min-height:38px;padding:8px 0}}'+
 '</style></head><body><header class="mast"><div class="frame bar"><a class="brand" href="index.html"><img src="mark.svg" alt="" width="38" height="38"> Field guide</a><nav class="visit"><a href="service.html">Service index ↗</a><a href="../index.html#orbit">Open viewer ↗</a></nav></div></header>'+
 '<main class="frame"><p class="folio"><span></span>R15 <i></i> Survey Command</p><div class="heading"><h1>Vigilant</h1><input type="search" aria-label="Find a view" autocomplete="off" placeholder="View name, number or ID"><output id="tally" aria-live="polite"></output></div><nav class="filters" aria-label="View group">'+['All',...groups].map(g=>'<button aria-pressed="'+(g==='All')+'">'+esc(g)+'</button>').join('')+'</nav><div class="grid">'+ordered.map(photo).join('')+'</div></main>'+
 '<dialog aria-labelledby="caption"><img alt=""><div class="cap"><b id="caption"></b><a class="visit"></a><button aria-label="Previous view">←</button><button aria-label="Next view">→</button><button aria-label="Close">×</button><p></p></div></dialog><script>('+start.toString()+')('+normalize.toString()+','+searchQuery.toString()+','+matchingViews.toString()+','+JSON.stringify([...roomLinks])+')</script></body></html>'
}
function start(normalize,searchQuery,matchingViews,links){
 const rooms=new Map(links)
 document.documentElement.classList.add('enhanced')
 const $=q=>document.querySelector(q),rows=Array.from(document.querySelectorAll('article')),buttons=Array.from(document.querySelectorAll('.filters button'))
 const modal=$('dialog'),[prev,next,close]=modal.querySelectorAll('button')
 const search=$('.heading input')
 const views=rows.map((row,index)=>({row,index,id:row.querySelector('.photo').id,visit:row.querySelector('.visit'),terms:row.dataset.search,caption:normalize(row.querySelector('p').textContent)}))
 let visible=rows,index=0,group=buttons[0],preferred
 function filter(b){
  group=b
  const query=searchQuery(normalize(search.value))
  for(const a of buttons)a.setAttribute('aria-pressed',a===b)
  const groupViews=b===buttons[0]?views:views.filter(v=>v.row.dataset.group===b.textContent)
  const results=matchingViews(groupViews,query)
  visible=results.map(v=>v.row)
  const link=rooms.get(query)
  preferred=results.find(v=>v.id===link?.split('?')[0])
  const included=new Set(results)
  for(const view of views){
   view.row.hidden=!included.has(view)
   view.visit.hash=view===preferred?link:view.id
  }
  $('#tally').textContent=visible.length+(visible.length===1?' view':' views')
 }
 function show(r){
  index=visible.indexOf(r)
  const img=r.querySelector('img')
  $('dialog img').src=img.src;$('dialog img').alt=img.alt
  $('#caption').textContent=img.alt
  $('.cap p').textContent=r.querySelector('p').textContent
  const link=$('.cap a')
  link.href=r.querySelector('.visit').href;link.textContent='Open in 3D ↗'
  if(!modal.open)modal.showModal()
  history.replaceState(null,'','#'+r.querySelector('.photo').id)
 }
 search.oninput=()=>filter(group)
 search.onkeydown=e=>{if(e.key==='Enter'&&(preferred||visible.length===1))show(preferred?.row||visible[0])}
 for(const b of buttons)b.onclick=()=>filter(b)
 for(const r of rows)r.querySelector('.photo').onclick=e=>{if(!e.metaKey&&!e.ctrlKey){e.preventDefault();show(r)}}
 filter(buttons[0])
 const hash=location.hash.slice(1)
 const current=rows.find(r=>r.querySelector('.photo').id===hash)||
   rows.find(r=>r.querySelector('.photo').id===rooms.get(searchQuery(normalize(hash))))
 if(current)show(current)
 close.onclick=()=>modal.close()
 prev.onclick=()=>show(visible[(index+visible.length-1)%visible.length])
 next.onclick=()=>show(visible[(index+1)%visible.length])
 modal.onclose=()=>history.replaceState(null,'',location.href.split('#')[0])
 modal.onkeydown=e=>{if(e.key==='ArrowLeft')prev.click();if(e.key==='ArrowRight')next.click()}
 let x
 modal.ontouchstart=e=>x=e.touches[0].clientX
 modal.ontouchend=e=>{const dx=e.changedTouches[0].clientX-x;if(Math.abs(dx)>70)(dx>0?prev:next).click()}
}
