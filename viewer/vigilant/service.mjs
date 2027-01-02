import {normalize} from '../interface/navigation.js'
import {gateTitle,deckTitles,searchQuery} from './terminology.js'
import {outside} from './hardware.js'
import {indexed} from './tour.js'
// Build route cards and printable deck diagrams from the same walk planes,
// doors, equipment stations and compartment records used by the live viewer.
import spec from './ship.json' with {type:'json'}
import {directory,entries,deckName,ladderName,trail,hullPlan,thresholds,hullReference,inspectLink,inspectShot,stopTerms} from './inspection.js'
import {route} from './views.js'
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const groups=[...new Set(directory.map(a=>a.kind))]
const rect=([a,b,c,d])=>'<rect x="'+a+'" y="'+b+'" width="'+(c-a).toFixed(4)+'" height="'+(d-b).toFixed(4)+'"/>'
function base(zone){
 const level=spec.levels[zone]||spec
 const doors=Object.values(spec.gates).filter(g=>g.rect&&(g.zone||'deck')===zone)
 return '<g id="base-'+zone+'"><path d="'+hullPlan+'" fill="#1a3044" stroke="#68829a" stroke-width=".26"/>'+
 '<g stroke="#40576b" stroke-width=".11">'+Array.from({length:9},(_,i)=>'<path d="M-20 '+10*(i+1)+'h40"/>').join('')+'</g>'+
 '<g fill="#b6ccd9">'+level.walk.map(rect).join('')+'</g><g fill="#50677e">'+level.blocks.map(rect).join('')+'</g>'+
 '<g fill="#fa9755">'+doors.map(g=>rect(g.rect)).join('')+'</g>'+
 spec.ladders.map(([x,s])=>'<circle cx="'+x+'" cy="'+s+'" r=".67" fill="#7be9e9" stroke="#112e43" stroke-width=".29"/>').join('')+'</g>'
}
function map(a,r){
 const [x,s]=a.point,[u,t]=spec.ladders[r.slot],points=r.path.map(p=>p.join(',')).join(' ')
 return '<svg role="img" aria-label="'+esc(deckName[a.zone]+' route to '+a.title)+'" viewBox="-2 -23 100 46"><g transform="matrix(0 1 1 0 0 0)">'+
 '<use href="#base-'+a.zone+'"/><g fill="none" stroke-linejoin="round" stroke-linecap="round">'+
 '<polyline points="'+points+'" stroke="#081425" stroke-width="1.42"/><polyline points="'+points+'" stroke="#ffbc39" stroke-width=".79"/></g>'+
 '<circle cx="'+u+'" cy="'+t+'" r="1.34" fill="#7be9e9" stroke="#153047" stroke-width=".4"/>'+
 '<circle cx="'+x+'" cy="'+s+'" r="1.18" fill="#ffbc39" stroke="#142032" stroke-width=".4"/>'+
 '<circle cx="'+x+'" cy="'+s+'" r="2.01" fill="none" stroke="#ffbc39" stroke-width=".31"/></g></svg>'
}
function row(label,value){
 return value?'<div><dt>'+label+'</dt><dd>'+value+'</dd></div>':''
}
function card(a){
 const r=trail(a)
 if(!r||route(a.view).id!==a.view)throw Error('Missing access route or camera for '+a.id)
 const [x,s]=a.point,view='../index.html#'+inspectLink(a),via=a.via?.map(id=>'<a href="#'+id+'">'+esc(entries.get(id).title)+'</a>').join(' · ')
 const linked=outside(a.id)
 const equipment=linked&&route(indexed(a.id))
 const hardware=linked?'<a href="../index.html#'+linked.id+'?outside='+a.id+'">See outside ↗</a>'+
   '<a href="../index.html#'+equipment.id+'" title="'+esc(equipment.title)+'">Equipment view ↗</a>':''
 const passed=thresholds(a)
 const nearby=a.gates?.filter(id=>!passed.some(g=>g.id===id)).map(id=>esc(gateTitle(id))).join(' · ')
 const doors=passed.map(g=>esc(g.title)).join(' → ')
 const caption=ladderName[r.slot]+' · '+r.distance.toFixed(1)+' m'
 const title=esc(a.title),station=(a.task?'Observer · ':'')+deckName[a.zone]+' · S '+s.toFixed(2)+' · '+(Math.abs(x)<.005?'Centreline':Math.abs(x).toFixed(2)+' m '+(x<0?'port':'starboard'))
 return '<article id="'+a.id+'" data-search="'+esc(stopTerms(a,passed))+'" data-type="'+esc(a.kind)+'" data-deck="'+a.zone+'">'+
 '<figure><a href="'+view+'"><img width="1440" height="810" loading="lazy" src="stills/'+inspectShot(a)+'.jpg" alt="'+title+' in the 3D viewer"></a>'+
 '<figcaption>'+station+'</figcaption></figure>'+
 '<section><a class="code" href="#'+a.id+'">'+esc(a.id)+' <span> / </span> '+esc(a.kind)+'</a>'+
 '<h2>'+title+'</h2><p>'+(a.work?'<strong>D2 panel</strong> · ':'')+esc(a.task||a.purpose)+'</p><dl>'+
 (a.work?row('Test link',esc(a.work.handling))+row('Local display','The cover drops 70 mm before the link moves out 50 mm. Reseat the link and wait for both readings to return to zero before clearing the tag.')+row('At fitting',esc(a.work.fitting))+row('Yard',esc(a.work.yard))+row('Separation',esc(a.work.separation)):'')+
 row('Approach',a.route&&esc(a.route))+row('Hull reference',hullReference(a))+row('Thresholds',doors)+row('Services',a.feeds?.map(esc).join(' · '))+
 row('Equipment',a.equipment?.map(esc).join(' · '))+row('Local doors',nearby)+row('Connections',via)+
 '</dl><div class="go"><a href="'+view+'">Inspect in 3D ↗</a>'+hardware+(r.distance?'<a href="../index.html#'+a.view+'?from='+a.id+'">Start at ladder ↗</a>':'')+'</div></section>'+
 '<button class="schematic" type="button" aria-label="Enlarge '+title+' route">'+map(a,r)+'<span>'+caption+'</span></button></article>'
}
const style=`
:root{--bar:75px;scroll-padding-top:calc(var(--header) + var(--bar) + 8px)}
.mast .bar{justify-content:space-between}
.register{max-width:1470px;padding-block:44px 80px}
.introduction{display:grid;grid-template-columns:1fr 1fr;align-items:end;gap:10px 60px;margin-bottom:30px}
.introduction h1{font-size:clamp(50px,5.6vw,94px);margin:10px 0 0}
.introduction p{font-size:15px}
.introduction .folio{font:600 12px/1.45 var(--mono)}
.counts{font:600 13px var(--mono);letter-spacing:.02em;color:var(--quiet);margin-top:15px}
.counts b{color:var(--paper)}
.key{display:flex;flex-wrap:wrap;gap:5px 20px;font:12px var(--mono);color:var(--quiet);margin-top:16px}
.key span{display:flex;gap:8px;align-items:center}
.key i{width:9px;height:9px;border-radius:50%;background:#7be9e9}
.key i.end{background:var(--amber)}
.find{display:flex;gap:10px;align-items:center;position:sticky;top:var(--header);z-index:10;background:var(--bg);padding-block:14px;border-block:1px solid var(--line)}
.find :is(input,select,button){background:var(--inset);color:var(--paper);border:1px solid var(--bright);font:15px/1.4 Arial,sans-serif;min-width:0;height:45px;padding:0 14px;border-radius:2px}
.find input{flex:1;max-width:490px;min-width:120px}
.find select{cursor:pointer;max-width:24%}
.find #matches{margin-left:auto;text-align:right;color:var(--quiet);font:12px var(--mono)}
.find button{background:transparent;color:var(--amber)}
#blank{padding-block:56px}
.register article{padding:28px 0;border-bottom:1px solid var(--line);display:grid;grid-template-columns:minmax(0,26%) 1fr minmax(0,26%);gap:clamp(16px,2vw,42px);align-items:start;break-inside:avoid}
.register article:target{background:linear-gradient(90deg,#f8b3340c,transparent);border-color:var(--amber)}
.register article img{width:100%;height:auto;aspect-ratio:16/9;object-fit:cover;background:var(--night)}
.register article figcaption,.code,.schematic span{font:12px/1.45 var(--mono);letter-spacing:.025em;color:var(--amber)}
.register article figcaption{margin-top:9px;color:var(--quiet)}
.register h2{font-size:clamp(26px,2.3vw,43px);line-height:1.06;margin:6px 0 10px;overflow-wrap:anywhere}
.code span{color:var(--bright)}
.register article p{font-size:15px;line-height:1.5}
.register dl{margin:10px 0}
.register dl>div{display:grid;grid-template-columns:94px 1fr;gap:9px;padding-block:3px;font:14px/1.48 "Helvetica Neue",Arial,sans-serif}
.register dt{color:var(--quiet);font-weight:600}
.register dd{overflow-wrap:anywhere;color:var(--copy)}
.register dd a{text-decoration:underline;text-decoration-color:var(--bright);text-underline-offset:3px}
.go{display:flex;gap:4px 20px;flex-wrap:wrap}
.go a{font:700 15px/2.15 var(--sans);color:var(--amber)}
.schematic{flex-direction:column;gap:8px;width:100%;border:1px solid var(--line);padding:8px 10px 10px;background:var(--night);cursor:zoom-in}
.schematic svg{width:100%}
.schematic:hover{border-color:var(--amber)}
.register a:hover{color:var(--paper);text-decoration:underline}
dialog{background:var(--night);color:var(--paper);padding:18px;width:min(1100px,96vw);border:1px solid var(--bright);max-height:94dvh}
dialog::backdrop{background:#040c15ca}
dialog h3{font-size:clamp(22px,2.2vw,36px)}
dialog button{color:var(--amber);padding:5px 10px;float:right;font-size:23px}
dialog svg{width:100%;height:min(45vw,56dvh);margin:14px 0}
dialog p{font:13px/1.6 var(--mono)}
@media(max-width:1040px){
 .register article{grid-template-columns:33% 1fr;align-content:start;gap:18px 24px}
 .register article section{grid-area:1/2/3/3;min-width:0}
 .register article figure{align-self:end}
 .register article figcaption,.schematic span{font-size:11px}
 .register dl>div{grid-template-columns:84px 1fr;font-size:13px}
 .introduction{column-gap:24px}
 .find :is(input,select,button){padding-inline:8px;font-size:14px}
}
@media(max-width:760px){
 :root{--bar:116px}
 .register{padding-top:24px}
 .introduction{display:block;margin-bottom:16px}
 .introduction .folio{font-size:11px}
 .counts{margin-top:10px;margin-bottom:16px}
 .introduction p{font-size:14px}
 .find{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr) auto;gap:7px;padding-block:9px}
 .find input{grid-column:1/3;width:100%;max-width:none;font-size:16px}
 .find select{max-width:100%;width:100%}
 .find #matches{font-size:11px}
 .find button{grid-area:1/3/2/4}
 .register article{grid-template-columns:1fr 1fr;gap:15px;padding:20px 0}
 .register article section{grid-area:2/1/3/3}
 .register article figure{align-self:start}
 .register article figcaption,.schematic span{font-size:10.5px}
 .register article p{font-size:14px}
 .go a{line-height:2.65}
 .schematic{padding:4px 4px 6px;gap:4px}
 .register h2{font-size:29px}
}
@media(max-height:580px){.find{position:static}.register{--bar:0px}}
@media print{
 @page{margin:12mm}
 :root{--bar:0;--night:#fff}
 .register{padding:0;max-width:none;width:100%}
 .find,.go,dialog{display:none!important}
 .introduction{display:block;margin:0 0 4mm}
 .introduction h1{font-size:24pt;margin:2mm 0}
 .introduction p,.introduction .folio,.counts,.key{font-size:8pt;margin:1mm 0}
 .register article{display:grid;grid-template-columns:24% 1fr 23%;gap:4mm;align-items:center;padding:4mm 0}
 .register article section{grid-area:auto}
 .register article figure{align-self:center}
 .register article:target{background:none}
 .register h2{font-size:15pt;margin:1mm 0}
 .register article p,.register dl>div{font-size:8pt;line-height:1.28}
 .register dl{margin:1mm 0}
 .register dl>div{grid-template-columns:19mm 1fr;gap:1mm;padding-block:.45mm}
 .register article figcaption,.register .code,.register .schematic span{font-size:7pt;line-height:1.28}
 .register article figcaption{margin-top:1mm}
 .register .schematic{padding:0;gap:1.5mm;background:none;border:none}
 .register dd a{text-decoration:none}
}
`
export function service(){
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
 '<meta name="theme-color" content="#080e16"><title>Vigilant R15 · Service index</title><link rel="icon" href="mark.svg"><link rel="stylesheet" href="flight.css"><style>'+style+'</style></head><body>'+
 '<svg width="0" height="0" aria-hidden="true" style="position:absolute"><defs>'+Object.keys(deckName).map(base).join('')+'</defs></svg>'+
 '<header class="mast"><div class="frame bar"><a class="brand" href="index.html"><img src="mark.svg" alt="" width="38" height="38">Field guide</a>'+
 '<nav><a href="index.html#plans">Deck plans</a><a href="gallery.html">Gallery</a><a href="service.html" aria-current="page">Service index</a></nav><a class="entry" href="../index.html#serviceDeck">3D viewer ↗</a></div></header>'+
 '<main class="frame register"><div class="introduction"><div><p class="folio"><span></span>Vigilant R15 <i></i> Survey Command</p><h1>Service index</h1>'+
 '<div class="counts"><b>'+spec.compartments.length+'</b> spaces &nbsp; / &nbsp; <b>'+spec.access.length+'</b> equipment stops</div></div>'+
 '<div><p>Choose a stop to inspect it in 3D or follow the gold line from the nearest ladder. Search for <a href="../index.html#routes">Jeffries tubes</a> to find routes through the eight service doors. In the viewer, press <strong>I</strong> for doors and <strong>J</strong> for Access. Stations run aft from the bow. Hull heights refer to the muzzle axis. Routes assume the doors can open and the boarding lift is aboard.</p><p>The route ends at the panel. Use ISO to hold a tag and select the gauge to open Service. The viewer models the local test link. Fitting and yard notes describe work at the remote end of the lines.</p>'+
 '<div class="key"><span>← Bow</span><span><i></i>Ladder</span><span><i class="end"></i>Stop</span><span>Port above</span></div></div></div>'+
 '<div class="find"><input type="search" placeholder="Find a room, fitting, feed or door" aria-label="Search service index" autocomplete="off">'+
 '<select aria-label="Deck" id="zone"><option value="">All decks</option>'+Object.entries(deckTitles).map(([id,name])=>'<option value="'+id+'">'+name+'</option>').join('')+'</select>'+
 '<select aria-label="Equipment or room type" id="kind"><option value="">All types</option><option value="rooms">Compartments</option>'+groups.map(g=>'<option>'+esc(g)+'</option>').join('')+'</select>'+
 '<button id="clear">Reset</button><output id="matches" aria-live="polite"></output></div>'+
 '<p id="blank" hidden>No stops match these filters. Reset to browse all decks.</p>'+
 directory.map(card).join('')+'</main><dialog aria-labelledby="selected"><button aria-label="Close diagram">×</button><h3 id="selected"></h3><div></div><p></p></dialog>'+
 '<script>('+start.toString()+')('+normalize.toString()+','+searchQuery.toString()+')</script></body></html>'
}
function start(terms,searchQuery){
 const $=s=>document.querySelector(s),search=$('.find input'),kind=$('#kind'),zone=$('#zone'),dialog=$('dialog')
 const rows=[...document.querySelectorAll('.register article')].map(el=>({el,text:el.dataset.search,title:terms(el.querySelector('h2').textContent)}))
 let promoted
 function filter(){
   const query=searchQuery(terms(search.value)),keys=query.split(/\s+/)
   const exact=rows.find(({el})=>terms(el.id)===query)
   let n=0
   for(const {el,text} of rows){
     const group=el.dataset.type
     el.hidden=!!(zone.value&&zone.value!==el.dataset.deck||kind.value&&(kind.value==='rooms'?!group.includes('Compartments'):group!==kind.value)||(exact?el!==exact.el:!keys.every(k=>text.includes(k))))
     if(!el.hidden)n++
   }
   // A door or route can name an adjoining compartment. Give the room's
   // own card priority, while retaining the other matching stops below it.
   const first=rows.find(row=>!row.el.hidden)
   const named=rows.find(row=>!row.el.hidden&&row.title===query)
   const preferred=named!==first?named:undefined
   if(promoted!==preferred){
     if(promoted)rows[rows.indexOf(promoted)-1].el.after(promoted.el)
     if(preferred)rows[0].el.before(preferred.el)
     promoted=preferred
   }
   $('#matches').textContent=n+' / '+rows.length
   $('#blank').hidden=!!n
 }
 function clear(){search.value=zone.value=kind.value='';filter()}
 function focus(){
   const id=location.hash.slice(1)
   const target=id&&document.getElementById(id)
   if(target?.hidden){clear();target.scrollIntoView()}
 }
 for(const control of [search,kind,zone])control.addEventListener('input',()=>{
   filter()
   $('.find').scrollIntoView({block:'start'})
 })
 $('#clear').onclick=()=>{clear();search.focus({preventScroll:true});scrollTo(0,0)}
 addEventListener('hashchange',focus)
 for(const {el} of rows)el.querySelector('button').onclick=()=>{
   $('#selected').textContent=el.querySelector('h2').textContent
   $('dialog div').replaceChildren(el.querySelector('svg').cloneNode(true))
   $('dialog p').textContent=el.querySelector('figcaption').textContent+' · '+el.querySelector('button span').textContent+' · Bow left · Port above'
   dialog.showModal()
 }
 $('dialog button').onclick=()=>dialog.close()
 dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
 addEventListener('beforeprint',()=>document.querySelectorAll('article img').forEach(img=>img.loading='eager'))
 filter();focus()
}
