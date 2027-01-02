/**
 * Rebuild the A3 field book from a finished local copy of the guide.
 *   node viewer/vigilant/refit-book.cjs [guide-directory] [destination.pdf]
 * Requires Playwright and its Chromium headless shell. Set CHROMIUM to override.
 * HTML sources and stills are read only. PDF generation is entirely offline.
 */
'use strict';
const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const {pathToFileURL}=require('node:url');
const home=os.homedir();
const runtime=path.join(home,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules');
const { chromium }=require(process.env.PLAYWRIGHT_PATH||require.resolve('playwright',{paths:[__dirname,process.cwd(),runtime]}));
const guide=path.resolve(process.argv[2]||path.join(__dirname,'../../docs/viewer/vigilant/guide'));
const output=path.resolve(process.argv[3]||path.join(guide,'Vigilant-refit.pdf'));
const url=file=>pathToFileURL(path.join(guide,file)).href;
const read=name=>fs.readFileSync(path.join(guide,name),'utf8');
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const n=v=>String(v).padStart(2,'0');
const used=new Set();
function photo(id) {
 const src='stills/'+id+'.jpg';
 if(!fs.existsSync(path.join(guide,src)))throw Error('Missing still '+src);
 used.add(id);
 return '<img data-view="'+id+'" src="'+url(src)+'" alt="">';
}
async function extract(page){
 await page.goto(url('index.html'),{waitUntil:'domcontentloaded'});
 await page.waitForSelector('#chart svg');
 return page.evaluate(({watch,duty,gallery,service})=>{
   const doc=s=>new DOMParser().parseFromString(s,'text/html');
   const W=doc(watch),D=doc(duty);
   const text=e=>e.textContent.replace(/\s+/g,' ').replace(/ *↗/g,'').trim();
   const crew=Array.from(W.querySelectorAll('.pair')).flatMap(p=>Array.from(p.querySelectorAll(':scope > div')).map(o=>({
     team:text(p.querySelector('.hour span')),seat:text(o.querySelector('.seat')),name:text(o.querySelector('h3')),bio:text(o.querySelector('p'))
   })));
   const incidents=Array.from(W.querySelectorAll('#log .incident')).map(e=>({
     name:text(e.querySelector('h2')),intro:text(e.querySelector('.standfirst')),label:text(e.querySelector('.label')),
     lines:Array.from(e.querySelectorAll('.loglines div')).map(l=>[text(l.querySelector('time')),text(l.querySelector('p'))])
   }));
   const rows=table=>Array.from(table.rows,r=>Array.from(r.cells,text));
   const comparison=rows(D.querySelector('#reach table'));
   const ledgers=Object.fromEntries(['stations-roll','plate-weights','trim-schedule'].map(id=>[id,rows(document.querySelector('#'+id+' table'))]));
   const notes=Object.fromEntries(Array.from(document.querySelectorAll('#manning p[id],#protection p[id],#bridge-isolation p[id],#trim p[id]'),p=>[p.id,text(p)]));
   const order={};
   for(const tag of ['reach','independent','formation','order41','handover']){
     const a=D.querySelector('#'+tag);
     order[tag]=Array.from(a.querySelectorAll('p')).map(text);
   }
   const drawings={};
   for(const button of document.querySelectorAll('#sheets button')){
     const id=button.dataset.sheet;
     button.click();
     const svg=document.querySelector('#chart svg').cloneNode(true);
     for(const g of svg.querySelectorAll('[data-id]')){g.removeAttribute('data-id');g.removeAttribute('style')}
     svg.removeAttribute('tabindex');
     for(const pat of svg.querySelectorAll('pattern')){
       const a=pat.id, b=id+'-'+a;pat.id=b;
       for(const v of svg.querySelectorAll('[fill="url(#'+a+')"]'))v.setAttribute('fill','url(#'+b+')');
     }
     const [, ,w,h]=svg.getAttribute('viewBox').split(' ').map(Number);
     drawings[id]={svg:svg.outerHTML,aspect:w/h};
   }
   const G=doc(gallery),R=doc(service);
   const views=Array.from(G.querySelectorAll('article[data-group]'),e=>({
     id:e.querySelector('.photo').id,title:text(e.querySelector('.legend span')),body:text(e.querySelector('p'))
   }));
   const diagrams=R.querySelector('svg[aria-hidden]').outerHTML;
   const stops=Array.from(R.querySelectorAll('article[data-deck]'),e=>({
     id:e.id,view:e.querySelector('img').getAttribute('src').slice(7,-4),
     deck:e.dataset.deck,kind:e.dataset.type,title:text(e.querySelector('h2')),
     task:text(e.querySelector('p')),location:text(e.querySelector('figcaption')),
     distance:text(e.querySelector('button span')),diagram:e.querySelector('button svg').outerHTML,
     details:Object.fromEntries(Array.from(e.querySelectorAll('dl>div'),r=>[text(r.querySelector('dt')),text(r.querySelector('dd'))]))
   }));
   const credits=Array.from(document.querySelectorAll('#image-sources p'),p=>[text(p.querySelector('b')),text(p).slice(text(p.querySelector('b')).length).trim()]);
   return {credits,production:text(W.querySelector('#production span')),crew,incidents,drawings,comparison,ledgers,notes,order,views,diagrams,stops};
 },{watch:read('watchbook.html'),duty:read('duty.html'),gallery:read('gallery.html'),service:read('service.html')});
}
const css=`
@font-face{font-family:B;src:url("${url('fonts/barlow-Barlow-Bold.ttf')}");font-weight:700}
@font-face{font-family:C;src:url("${url('fonts/barlowcondensed-BarlowCondensed-SemiBold.ttf')}");font-weight:600}
@page{size:A3 landscape;margin:0}
:root{--night:#081621;--ink:#ecf4f8;--dim:#aecbdc;--line:#345166;--gold:#ffbd59;--sea:#66e2d0;--copy:#cddfe9}
*{box-sizing:border-box;print-color-adjust:exact;-webkit-print-color-adjust:exact}
body,h1,h2,h3,p,figure{margin:0} html,body{background:var(--night);color:var(--ink);font:13pt/1.37 Arial,sans-serif}
a{text-decoration:none;color:inherit}strong,b{font:700 1em/1.2 B}
section{position:relative;break-after:page;break-inside:avoid;width:419.9mm;height:296.8mm;padding:10mm 13mm}
section:last-child{break-after:auto}
header{display:flex;justify-content:space-between;align-items:center;color:var(--gold);font:600 12.5pt/1 C;letter-spacing:.55pt;text-transform:uppercase}
header b{color:var(--sea);font:600 11pt/1 C;letter-spacing:1pt}
h2{font:700 32pt/1.1 B;letter-spacing:-.45pt;margin-top:3.2mm}
footer{position:absolute;left:13mm;right:13mm;bottom:7mm;height:9mm;border-top:.28mm solid var(--line);display:flex;align-items:end;gap:13mm;font:600 10.5pt/1 C;color:var(--sea);letter-spacing:.5pt;text-transform:uppercase}
footer a{color:var(--dim)}footer span{margin-left:auto}footer b{font:600 13pt/1 C;color:var(--gold)}
main{position:absolute;inset:36mm 13mm 22mm}
img{display:block;width:100%;object-fit:cover}
.highlight{color:var(--sea)}.gold{color:var(--gold)}
.cover{padding:0}.cover>img{height:216mm;object-position:center 51%}
.cover main{inset:226mm 13mm 10mm;display:grid;grid-template-columns:1.13fr repeat(3,.3fr);gap:11mm}
.cover small,.small{display:block;font:600 13pt/1.1 C;letter-spacing:.65pt;color:var(--sea);text-transform:uppercase}
.cover h1{font:700 91pt/.96 B;letter-spacing:-2pt;margin:3mm 0 5mm}
.cover p,.cover label{display:block;color:var(--dim);font:600 13pt/1.15 C;letter-spacing:.53pt;text-transform:uppercase}
.metric{border-top:.4mm solid var(--line);margin-top:5mm;padding-top:10mm}
.metric b{color:var(--gold);font:700 33pt/1 B;display:block;white-space:nowrap;margin-bottom:4.3mm}
.exploded{display:grid;grid-template-columns:265mm 1fr;gap:10mm;align-items:start}
.exploded img{height:149mm}
.exploded aside{display:flex;flex-direction:column;gap:8.4mm}
.exploded .story p{font-size:14.2pt}
.exploded .story h3{color:var(--sea);font-size:19pt}
.exploded table{margin-top:6mm}.exploded th{padding-top:1mm}
.exploded td:first-child{width:23%}.exploded td:nth-child(2){width:16%}
.exploded td,.exploded th{padding-bottom:3.2mm}
.exploded .story+.story{border-top:.26mm solid var(--line);padding-top:6mm}
.photos,.crew{display:grid;grid-template-columns:1fr 1fr;column-gap:8mm;row-gap:5.7mm;grid-template-rows:repeat(2,minmax(0,1fr))}
.photos img{height:99.3mm}
figcaption{color:var(--copy);font:12pt/1.26 Arial;margin-top:2.1mm}
figcaption b{color:var(--ink);font:700 12.6pt/1.18 B}
figcaption i{font:600 12.4pt/1.1 C;color:var(--sea);font-style:normal;letter-spacing:.3pt;padding-right:2mm}
.crew{grid-template-columns:repeat(3,1fr);gap:6mm 8mm;grid-auto-flow:column}
.crew img{height:70mm}
.crew .small{font-size:10pt;margin-top:2.6mm;display:flex;justify-content:space-between}
.crew h3{font:700 17pt/1.15 B;margin:1.5mm 0}
.crew p{font:11.9pt/1.28 Arial;color:var(--copy)}
.plate{display:grid;grid-template-columns:270mm 1fr;gap:9mm}
.drawing{display:flex;flex-direction:column;justify-content:space-between;align-items:center}
.rail{display:flex;flex-direction:column;justify-content:space-between}
.rail figure img{height:64.6mm}
.rail figcaption{font-size:11.6pt}
.drawing svg{display:block;overflow:hidden}
.mount{flex:1;display:flex;align-items:center;justify-content:center;width:100%;background:#071420}
.drawing .note{width:100%;display:flex;align-items:flex-start;gap:6mm;padding-top:4mm;color:var(--dim);font:12.1pt/1.3 Arial;min-height:17mm}
.note b{color:var(--gold);font:600 12.4pt/1.2 C;letter-spacing:.44pt;white-space:nowrap}
.story{color:var(--copy);font:13.2pt/1.37 Arial}
.story h3{font:700 18pt/1.12 B;margin:0 0 2.2mm;color:var(--ink)}
.contents{display:grid;grid-template-columns:1fr 1fr 1fr;gap:10mm}
.list{display:flex;flex-direction:column;justify-content:stretch}
.list a{flex:1;display:flex;gap:4mm;align-items:center;border-top:.24mm solid var(--line);color:var(--ink);font:700 13.1pt/1.16 B}
.list i{font:600 12.4pt/1 C;color:var(--gold);font-style:normal;min-width:5mm}
.list span{margin-left:auto;color:var(--dim);font:600 10.4pt/1.1 C;letter-spacing:.36pt}
.reader{display:flex;flex-direction:column;gap:6mm}
.reader p{font:13pt/1.37 Arial;color:var(--copy)}
.reader h3{font:700 17pt/1.2 B;margin:0 0 2mm}
.readout{display:grid;grid-template-columns:1fr 1fr;gap:10mm}
.readout aside,.brief aside{display:flex;flex-direction:column;gap:6mm}
.readout img,.brief img{height:108mm}
.readout.sources img{height:84mm}
.readout .story,.brief .story{font:14.1pt/1.43 Arial}
.readout h3,.brief h3{margin:0 0 2mm;font:700 19pt/1.06 B}
table{border-collapse:collapse;width:100%;font:12.4pt/1.24 Arial;color:var(--copy)}
td,th{padding:3.45mm 2.5mm 3.45mm 0;text-align:left;border-bottom:.26mm solid var(--line)}
td:first-child{color:var(--ink);font:700 12.3pt/1.1 B;width:29%}td:nth-child(2){color:var(--sea);width:28%}
th{font:600 13.5pt/1 C;color:var(--gold);letter-spacing:.55pt;text-transform:uppercase}
.brief,.incident{display:grid;grid-template-columns:1fr 1.04fr;gap:12mm}
.brief aside{gap:7mm}
.schedule aside{gap:5mm}
.schedule .story p{font:12.8pt/1.35 Arial}
.schedule td,.schedule th{padding-block:3.5mm}
.schedule td:nth-child(2){width:42%}
.schedule .weights td:nth-child(2){width:52%}
.schedule .weights td:last-child,.schedule .weights th:last-child{text-align:right}
.schedule .weights tr:last-child td{font-weight:bold;color:var(--gold)}
.schedule .cut img{height:94mm}
.schedule .story+.story{padding-top:4.4mm}
.brief .story p+p{margin-top:3mm}
.brief .story+.story{border-top:.27mm solid var(--line);padding-top:6.6mm}
.incident{grid-template-columns:.9fr 1.1fr}
.incident .scene img{height:98mm}
.incident .scene{display:flex;flex-direction:column;gap:7mm}
.incident .scene p{font:16.4pt/1.4 Georgia,serif;color:var(--ink)}
.incident .scene .story{padding-top:5mm;border-top:.28mm solid var(--line)}
.entries{display:flex;flex-direction:column;justify-content:space-between}
.entries div{display:grid;grid-template-columns:19mm 1fr;gap:2.5mm;border-top:.25mm solid var(--line);padding-top:3.1mm}
.entries time{color:var(--gold);font:600 14pt/1.2 C}
.entries p{font:13.2pt/1.31 Arial;color:var(--copy)}
.equipment-list{grid-template-columns:repeat(4,1fr);gap:6mm}
.equipment-list .list a{font:600 11.55pt/1.1 C;gap:2.5mm}
.equipment-list .list i{font-size:11.55pt}
.register{display:grid;grid-template-columns:1fr 1fr;gap:4mm 8mm;grid-template-rows:repeat(3,minmax(0,1fr))}
.register article{display:grid;grid-template-columns:65mm 1fr;border-top:.32mm solid var(--line);padding-top:3.3mm;gap:5.2mm;align-items:start}
.register img{height:36.56mm}
.register svg{display:block;width:65mm;height:29.9mm;margin-top:1.4mm}
.register .code{display:flex;gap:2mm;justify-content:space-between;color:var(--sea);letter-spacing:.2pt;font:600 11.2pt/1.1 C}
.register .code i{color:var(--gold);font-style:normal}
.register h3{margin:2.2mm 0 1.6mm;font:700 16.5pt/1.06 B}
.register p{color:var(--copy);font:12pt/1.25 Arial;margin:0 0 1.6mm}
.register .track{font:600 12pt/1.16 C;color:var(--gold)}
.register .parts{font:11.3pt/1.25 Arial;color:var(--dim)}
.register .parts b{color:var(--ink)}
.register .dense h3{font-size:15pt;margin-top:1.5mm}
.register .dense p{font-size:11.1pt;line-height:1.2;margin-bottom:1.15mm}
.paths{display:flex;flex-direction:column;gap:2mm}
.paths a{display:flex;align-items:center;justify-content:space-between;border-top:.3mm solid var(--line);padding:2mm 0;color:var(--sea);font:700 12.5pt/1.15 B}
.paths i{font:600 12pt/1 C;color:var(--gold);font-style:normal}
`;
function compose({credits,production,crew,incidents,drawings,comparison,ledgers,notes,order,views,diagrams,stops,studies}){
 const pages=[null,null],seen=new Set();
 let volume='01',chapter='The escort',slug='SHIP';
 function section(code,title,id){volume=code;chapter=title;slug=id}
 function add(title,style,content,tag=''){
   pages.push({title,style,content,tag,volume,chapter,slug});
 }
 function story(title,...paras){
   return '<div class="story"><h3>'+esc(title)+'</h3>'+paras.map(p=>'<p>'+esc(p)+'</p>').join('')+'</div>';
 }
 function plate(item,i=0){
   let [key,name,body]=item.split('|');
   return '<figure>'+photo(key)+'<figcaption>'+(i?'<i>'+n(i)+'</i>':'')+'<b>'+esc(name)+'</b> &nbsp;'+esc(body)+'</figcaption></figure>';
 }
 function photos(title,...items){
   if(items.length!==4)throw Error(title);
   add(title,'photos',items.map((v,i)=>plate(v,i+1)).join(''),'On board');
 }
 function plan(id,title,head,summary,focus,rightA,rightB){
   seen.add(id);
   const {svg,aspect}=drawings[id];
   const w=Math.min(270,219*aspect);
   const fig=svg.replace('<svg ','<svg style="width:'+w+'mm;height:'+w/aspect+'mm" ');
   const no=n(seen.size);
   const body='<div class="drawing"><div class="mount">'+fig+'</div><div class="note"><b>PLATE '+no+'</b><p>'+esc(focus)+'</p></div></div>';
   add(title,'plate',body+'<aside class="rail">'+story(head,summary)+plate(rightA,1)+plate(rightB,2)+'</aside>','Drawing '+no+'   /   Metres');
 }
 const tabulate=rows=>'<table>'+rows.map((tr,i)=>'<tr>'+tr.map(v=>i?'<td>'+esc(v)+'</td>':'<th>'+esc(v)+'</th>').join('')+'</tr>').join('')+'</table>';
 const table=tabulate(comparison);
 add('Two ships at the same scale','readout','<aside>'+plate('alongside|Common scale|Intrepid carries a survey party and its vehicle. Vigilant spends much of her beam on ammunition and protected machinery.')+story('An independent watch',order.reach[1])+story('On expedition',order.reach[2])+'</aside><aside>'+table+story('Reference loads','Full crew water, survey fit on SC-07 and no discretionary freight. The 1 g comparison allows 80% jet efficiency and retains a fifth of each ship’s reaction mass. Check the usable diamond separately.')+'</aside>','Survey Command   /   2149');
 add('A bridge on the centreline','brief','<aside>'+plate('citadel|Protected command|The bridge spans stations 43.48–49.86. The port passage keeps the route from the crew seal to the converter aisle outside the armour.')+
 story('Inside the hull','A 16 mm gap separates the 50 mm cellular strike tiles from the continuous 25 mm pressure liner. A 15 mm backing catches spall. The two 1.20 m shutters slide into the port and after bulkheads. A heavy strike can still disable the Bridge.')+'</aside><aside>'+
 story('Protection allowance','The mass account assigns 24 t to local plating and command protection. The Relief bridge takes power from a separate port branch and filtered air from the after gallery.')+
 story('At full load','2,062 t before propellant plus 1,200 t makes 3,262 t. Protect 240 t and 3.536 kg of usable diamond. The reference burn to reserve lasts 70.90 h at 1 g or 42 min 32 s at 10 g.')+
 story('Transverse trim','The lower beds leave a nominal 285.86 t·m to starboard. Of the 40 t of thermal medium, start with 32.97 t to port and 7.03 t to starboard at 11.02 m from centre. Check all six pad scales before departure.')+'</aside>','R15   /   Weight and protection');
 add('Protection weights and trim','brief schedule',
   '<aside><div class="weights">'+tabulate(ledgers['plate-weights'])+'</div>'+
   story('Bridge enclosure',notes.protector)+
   story('Dock access',notes['service-plates'],notes['service-risers'])+'</aside><aside>'+
   '<div class="cut">'+plate('tankage|B2 and B7|The port passage reduces capacity in both port beds. Reversible pumps adjust trim through the crossfeed at station 62.')+'</div>'+
   tabulate(ledgers['trim-schedule'])+
   story('Holding the centreline',notes['trim-reference'],notes['trim-procedure'])+'</aside>','Cellular panels   /   40 t thermal medium');
 add('Two minutes to get ahead','brief','<aside>'+plate('nozzle|Feed assembly|At 1,200 GW, increasing peak thrust from 320 to 360 MN takes up to 26.6% more mass flow. Fit reinforced paths and parallel feeds. The allowance is 12 t.')+
 story('Release conditions','Use emergency authority only with a restrained crew, cold enough store, clear track and braking margin. Ten g is continuous. Eleven g for 120 s is a design target requiring qualification.')+'</aside><aside>'+
 story('At departure','Vigilant holds 11 g under sprint authority. At 200 MN, SC-07 starts at 9.52 g. By cutoff they gain 12.945 and 11.427 km/s. The escort has travelled 776.69 km, about 95.6 km farther. The common jump limit remains 450 c.')+
 story('Pay for the stop','Vigilant spends 75.59 t accelerating. Turning the velocity gain back to zero at 10 g needs 132 s. The beds finish with 1,058.66 t. Allow separately for turning the ship.')+
 story('On the 90-day order','After nine hours at 1 g the 100 km change of station needs 327.21 MN for 106.1 s. Fire for at most 60 s from cold, then retain shields alone. Four converters are necessary. Return after one recharge with 835.91 t and 9.641 kg.')+
 story('A late call','A half-hour at 10 g would miss the mass floor by 4.39 t. One hour at 5 g gives the same total velocity change, with half for braking. Return with 501.08 t if the casualty can wait.')+'</aside>','R15   /   Emergency authority');
 photos('The hull in flight',
 'bow|Cold Bore|The fixed guns sit 11.80 m apart. The gap between them carries a detachable shield projector.',
 'stern|Plasma torches|Both housings sit beneath the fins. The jump drive occupies the protected space between the engines.',
 'underside|Keel|From the bow, follow the scoops and divided supply covers to the lift and the circular orbital collar.',
 'section|Inside the shoulder|A deep centre body carries the pressure rooms. The wider flanks take the converters, weapons and radiators.');
 plan('longitudinal','Two routes through the hull','Parallel cuts','Read from the muzzle to the stern. The inboard plane passes through a fixed rail and the port cabin. Move 5.40 m outboard to cut the converters and torch.',
 'A runs 5.60 m to port. B is 11.00 m to port. Each horizontal broken line marks muzzle height. The drawings use the same scale in both directions.',
 'longitudinal|On the centreline|The shield receiver ends ahead of the ladder wells. On D1 the route turns to port around the bridge.',
 'plantSlice|On the plant line|A cross-aisle separates the forward and after converters. The cold inlet lies farther aft.');
 plan('transverse','From the receiver to the bridge','Looking forward','The library and exercise equipment sit above B1P. Across the receiver, a repair drone line sits above the sensor processor. Farther aft the port passage takes a turn around the bridge.',
 'C crosses the B1 isolation stations at 33 m. D shows the relief and rescue cabins above the turn at 43 m. Starboard is on the right. Heights refer to the axis of the bow guns.',
 'bridgeSlice|Bridge cross-section|The service passage runs overhead. Look for the port passage between the bridge and B2P.',
 'wellSlice|Forward spine|A cut at station 41 crosses B7P and B7S. Their sight glasses face each other across the passage.');
 plan('after','Between the torches','Two different depths','The tall strike wells leave less height for the last pair of beds. At the end of the crew routes the propulsion spaces open into a field room between two separate thrust lines.',
 'E cuts the lift at station 65. F crosses the field plant at station 73. D1, D2 and D3 stack on the centreline. The rooms at the feet of the torches are still on D1.',
 'liftSlice|The keel opening|The boarding lift descends between the rescue bay and the workshop. Its lower sill sits below the crew deck.',
 'coilSlice|The after plant|The field winding takes the centre. Service racks flank it inside the torch supports.');
 photos('Carrying the loads',
 'frames|Looking through the frame|Follow the forward saddles, the cradles under the flooded beds and the two after engine supports.',
 'yoke|Gun yokes|A line of short saddles braces each fixed bore. The two runs stop ahead of B1P and B1S.',
 'cradle|Keel cradles|Fore-and-aft members carry the beds. Crosspieces meet them at the breaks between tanks.',
 'thrust|Torch saddles|The ties run inboard from each engine. They leave a separate service space beside the jump drive.');
 add('Three decks separated','exploded','<div>'+plate('exploded|Assembly order|The decks are spread vertically for inspection. Installed heights are measured from the axis of the fixed guns.')+
   '<table><tr><th>Level</th><th>Floor</th><th>Principal spaces</th></tr>'+
   '<tr><td>D3 &nbsp; Upper deck</td><td>+1.57 m</td><td>Mess, exercise, fabrication, drone shop, relief and rescue cabins</td></tr>'+
   '<tr><td>D2 &nbsp; Service deck</td><td>−0.31 m</td><td>Feed galleries, inspection panels, return air and water recovery</td></tr>'+
   '<tr><td>D1 &nbsp; Crew deck</td><td>−2.86 m</td><td>Bridge, Relief bridge, cabins, machinery aisles and transfer</td></tr></table></div><aside>'+
   story('Beside the receiver','The upper rooms flank the receiver. Their first connection is the landing behind it. Both forward ladders stand in that opening.')+
   story('Above the bridge','The low service deck crosses between the same beds as the crew deck aisles. A fitter can check the valves above while the repair party works below.')+
   story('Beside the magazines','The broad upper rooms end at the B6 liners. Only the centre gangway continues between the wells. The crew read the indicators from inside the pressure boundary.')+
   story('An after route','At station 71.24 the last ladder joins all three passages. It is the way back down when the forward junction is inaccessible.')+'</aside>','Exploded view   /   Vertical spacing enlarged');
 photos('Three decks, three clearances',
 'stack|The forward wells|Two ladders rise behind the sled receiver. Each passes through the service landing to the upper rooms.',
 'rackSlice|Cabin profile|Three bunks share the height of a cabin. The overhead cassettes separate the sleepers from the deck above.',
 'spineSlice|Three passages|Deck floors stand at −2.86 m, −0.31 m and +1.57 m relative to the gun axes.',
 'transverse|Across the beds|At the converter aisle D1 and D2 each have an outboard crossing. On D3 the centre gangway runs aft.');

 section('02','The crew deck','D1');
 plan('crew','D1   /   The pressure circuit','Two ways through','The centre route connects both cross-aisles. Close the paired spine doors and a crew member can still get between them by taking a repair pack through either bypass beside beds 3 and 4.',
 'Starboard is above the centreline. Follow the dashed circulation line through the white sliding leaves. The amber outline marks the bridge. Faint machinery shows adjacent spaces.',
 'deckplan|The crew deck|The cabins lie forward. Follow the port passage around the bridge to the converter crossing at station 51.',
 'ring|Damage control circuit|The passages around beds 3 and 4 give Varga a route to the far side of an isolated section.');
 plan('watch','D1   /   Bridge','The forward window','The 7.12 × 2.00 m display gives each observer a view from their own position. The captain and both wings face forward. Navigation faces aft.',
 'Bow up. An 800 mm aisle runs along each side of the command platform. Navigation sits at deck level aft to starboard. Follow the broken line to the Relief bridge.',
 'watchPlan|Flight and combat control|Two steps raise the captain’s chair 280 mm. Each desk has a high-resolution touchscreen and a dedicated touch strip.',
 'quarters|Both cabins|The port table seats two. Across the junction a patient can lie beneath the starboard scanner.');
 const crewIds=['seatPilot','seatSensor','seatCaptain','seatSystems','seatNavigation','seatOperations'];
 add('Six seats on the bridge','crew',crew.map((p,i)=>'<figure>'+photo(crewIds[i])+'<div class="small">'+esc(p.seat)+'<span class="gold">'+esc(p.team)+'</span></div><h3>'+esc(p.name)+'</h3><p>'+esc(p.bio)+'</p></figure>').join(''),'Action stations   /   Duty teams');
 photos('From a quiet watch to quarters',
 'command|Bridge|Bell flies with a stick and throttle. Tan controls thrust and voice on the left armrest and the tactical plot on the right.',
 'watch|Bridge · Tactical overview|Sen and Costa take the port wing. Bell and Varga sit to starboard. Okoro checks the next leg beneath the common plot on the after bulkhead.',
 'flightHall|Port cabin passage|Follow this passage forward to the isolation panel for Bed B1P. The galley opens behind the bunks.',
 'watchHall|Starboard cabin passage|Keep the turn into the medical bay clear. The B1S panel lies farther forward.');
 photos('A protected watch',
 'throne|The captain’s station|The guarded HOLD / RELEASE keys follow Hold order and Resume order in Mission → Command. Each engagement needs separate clearance. The exercise fires no weapons.',
 'plot|One report|Flight control and the combat information centre share a track history, handover record and the captain’s current order.',
 'watchService|Below the deck|Port and starboard looms feed six sockets. Filtered air enters aft and returns forward.',
 'bridgePass|Bridge passage|Both shutters can stay closed while engineers pass between the forward seal and the converter aisle.');
 add('Transfer of control','brief schedule',
   '<aside>'+tabulate(ledgers['stations-roll'])+
   story('Taking the con',notes['relief-order'],notes['relief-set'])+
   story('Local control',notes['relief-limits'])+'</aside><aside>'+
   '<div class="cut">'+plate('seatBattleHelm|Relief helm|At the inboard station Park can steer on the inertial reference. Adeyemi takes close defence to port.')+'</div>'+
   story('Port passage',notes['port-loss'])+
   story('Forward crossing',notes['crossing-loss'])+
   story('Port landing',notes['common-loss'])+'</aside>','First alarm   /   Assignments by complement');
 add('Three watches and a captain','brief','<aside>'+plate('reliefBerths|Upper port|Chen and Park sleep in the port cabin. Adeyemi and Vale take the opposite racks. Keep the treatment couch available.')+
 story('Quiet routine','00–08 Bell, Costa and Chen. 08–16 Park, Adeyemi and Sen. 16–24 Okoro, Varga and Vale. Protect eight hours of sleep and allow fifteen minutes to hand over. Tan stays clear of the roster.')+'</aside><aside>'+
 story('When the recall and injury coincide','Varga is down. Bell has helm and track, Tan commands, Costa holds contact, Sen monitors the plant. Eli Park and Sol Adeyemi keep 07 and 08. Jo Vale treats Varga. May Chen handles isolation. Defer paired repairs while Vale is occupied.')+
 story('How long can they hold?','Nine able people can give 72 watch hours a day. Five continuous posts need 120 before repairs and nursing. Hand back the escort duty, reduce to two quiet posts and request relief. With eight aboard accept quiet work only. Six is a ferry crew.')+
 story('Behind the smoke stops','Use a clear bypass with the centre shut at 52.76 and 60.66. Assist a walking patient through the seals. Shelter a stretcher case and arrange transfer. Do not count an aft ladder as an exit.')+
 story('Abandonment','Ten suits and twelve wraps support two six-place raft stations. Take the forward ladders up to the relief and rescue cabins. A lost exit leaves fewer places than people. Test assisted transfer, pressure seals and release before relying on either route.')+'</aside>','R15   /   Relief team');
 photos('Beyond the forward ladders',
 'dryStore|Dry stores|Twenty drawers share the rescue cabin with two bunks and a restraint couch. Ten people and a fourteen-day rescue need 914 of 960 person-days.',
 'raft|Breakout station|Each forward refuge has six wraps and a raft. Keep the overhead opening clear.',
 'fuelCrown|Upper pair|B6 holds 50 tonnes on each side. Inspect the forward and aft isolation barriers before filling.',
 'aidRoute|Hand over a patient|At the forward crossing a walking patient can continue through the Bridge passage to the medical bay.');
 photos('Three bunks to a cabin',
 'berth|Port cabin|Bell sleeps at the bottom, Okoro in the middle and Tan above them. The bunk ladder faces the aisle.',
 'berths|Starboard cabin|Sen, Costa and Varga share this stack beside the autodoctor. The treatment aisle stays clear.',
 'locker|Personal kit|Each watch changes in the same narrow cabin. The lockers take loose gear before the next burn.',
 'shutter|Privacy|The shutter cuts routine sound and video. Fire, pressure loss, medical collapse and a named call still get through.');
 photos('The first pot',
 'galley|Galley|Each watch cooks a pot on relief and edits Bell’s recipe. By day four Tan can smell pepper oil through her pillow.',
 'wash|Port cabin ensuite|Basin, head and overhead shower share one enclosure. The screen slides past the edge of the bunk ladder.',
 'water|Drinking supply|The two crew tanks stay separate from the graphite beds. The galley draws from the potable circuit.',
 'stores|Overhead cassettes|Sen saves the noisy inventory for the short interval when all three watches are awake.');
 photos('A casualty at the converter aisle',
 'aidPlan|Opposite ends|The Relief bridge sits to port. The casualty station faces it across the width of the converter aisle.',
 'trauma|Casualty station|Hold at the starboard alcove. A compact chair can make the turns forward. A rigid litter cannot.',
 'aidRoute|Clearing the turn|A walking casualty can pass through the 840 mm seal in the Bridge passage. Turn starboard at the crew junction for the medical bay.',
 'medical|Medical bay|When Okoro attends a patient, Bell takes her track and Tan keeps the con. One couch must serve the ship.');
 photos('When the spine closes',
 'seal|Isolation|Two leaves at stations 52.76 and 60.66 separate the middle passage from the crossings.',
 'bedSlice|Outside the liner|The deck runs between the flooded bed and the recessed feet of the after converter.',
 'bypassP|Port route|Open both seals fully. The straight run clears 840 mm between the rails with 2 m of headroom.',
 'backuphelm|Relief bridge|Park and Adeyemi must both reach 01-P07 and acknowledge. 07 takes flight, 08 local defence. Long-range release stays locked.');
 plan('rescue','D1   /   The after crossing','Before the drive lock','The central pair of rooms serve people entering or leaving the ship. Two separate locker galleries take the repair and signals parties around the outside of the narrow beds.',
 'Bow up. The lift is at station 64.42 and the transfer ring at 68.61. The after ladder at 71.24 joins the crew deck to both upper passages.',
 'afterPlan|The last pressure rooms|Two offices extend aft beside the field plant. Reach each through its own gallery.',
 'repairPlan|Sending help|Leave the crossing clear for the suit party. Patches and tools travel down the port side.');
 photos('Damage control and signals',
 'resupplyP|Repair lockers|The repair party collects material beside the port bed. The narrow gallery opens into damage control.',
 'dcport|Damage control|Varga compares the report from the converter watch with the view from a crawler before reopening a seal.',
 'relayS|Signals office|Costa checks a lost picket link against the local return. The other picket keeps listening.',
 'mail|Bonded mail|A physical copy can leave with a relief ship. Each delivery records who heard the last transmission and when.');
 photos('Suits and field repair',
 'suits|Port EVA room|The rescue party dresses on the port side of the lift. The opposite bench remains available for repairs.',
 'manifold|Before release|Check the purge line at the numbered suit before taking it off the rack.',
 'rescuePacks|Survival stores|The rescue packs stay together aft of the breathing bottles. Their route to the boarding lift is short.',
 'workshop|Across the shaft|Two small crawlers fit on the work surface. Service jobs here leave the production fixtures upstairs free.');
 photos('A machine goes first',
 'patchPanel|Dispatch|Log the breach side, the last cleared door and the machine sent through. Keep a route back to the rack.',
 'crawlerBay|D8 ready rack|Six working crawlers are accounted for separately from the test frame in the upper shop.',
 'bench|Recovery bench|Check tracks and seals on a returned unit before deciding whether the shop needs to make another frame.',
 'toolroom|Small repairs|The field fabricator handles local work. Send larger blanks to the printer and lathe on D3.');

 section('03','The service deck','D2');
 plan('service','D2   /   The service deck','One deck above the crew','The service landing opens into a passage with 1.72 m of headroom. Go outboard at the first crossing for the propulsion taps. At the second, turn to port for air or starboard for water.',
 'The upper strip shows D2. The lower strip shows the D3 passage at the same stations for comparison. The forward ladder pair and single after ladder join all three decks.',
 'serviceDeck|Service deck|Eight doors lead to the Jeffries tubes. Three steps take the rail tubes over the forward cabin passages.',
 'serviceFore|Head clearance|The twin wells pass straight through. Go aft for the low passage or take a side door for the rail tubes.');
 plan('tubes','D2   /   Jeffries tubes','Beneath the grating','The tubes carry a fitter or a D8 to machinery outside the walking passages. The grating lifts for access to the lines below. Each tube has a pressure door at the service deck.',
 'Amber marks the forward tubes at +0.16 m. Blue marks the runs at −0.31 m. Broken lines join the eight entrances by way of the service deck. Port appears below the centreline.',
 'jtbowP|Forward entrance|Take the steps up over the cabin passage. The crossover at station 31.71 leads out to the picket bay.',
 'jtkeelS|After entrance|Take the field door for the starter and the stern crossover. The adjacent torch door opens outboard.');
 photos('Climbing through the ship',
 'junction|D1 at the forward seal|Both cabins and the two ladder wells meet beside the entrance to the forward spine.',
 'ladderP|Nineteen rungs|From the crew junction it is 2.55 m up to the service landing and another 1.88 m to the upper deck.',
 'junctionLow|D2 at the first crossing|The plant connections are at either end. Keep the central route clear for the crew returning aft.',
 'aftLadder|One way up aft|The after well stands directly above the drive lock. Its top opens beside the last strike indicators.');
 photos('Checking a suspect reading',
 'sightGlass|The local reading|Check the B7P glass at station 41. The starboard glass is on the opposite side of the spine.',
 'serviceRun|The repeater|Compare the B2 repeaters above the bridge. The port bed carries less than the starboard bed.',
 'galleryP|Ten valve stems|Five pairs line the forward wall. The rail opposite lets the fitter steady both feet before working.',
 'galleryS|Across the ship|Check each side against its loading order. Allow for the different working volumes before reporting a loss.');
 photos('Air, water and waste',
 'life|Beside the cabins|The forward life-support racks sit outboard of the sleepers. Each bank has a short run to its cabin.',
 'airPlant|Return air|Five pairs of canisters fit in the port after gallery. The filters collect lint and dust from the work spaces.',
 'reclaim|Recovery circuit|Starboard canisters treat the return. Check the sample and release the treated return to an open branch.',
 'diagnostics|Environmental desk|Check local airflow against the cabin reading. A closed pressure door changes which spaces can share air.');

 section('04','The upper deck','D3');
 plan('upper','D3   /   The forward rooms','Meals to port, work to starboard','Two five-metre wings sit over the cabins and processors. The landing joins them behind the sled receiver. Close the two forward doors to separate exercise from meals and assembly from machining.',
 'Bow up. The mess has five places. A clear route runs inboard of the chairs, through the open landing and into the shop. The centre passage continues aft between the magazines.',
 'upperForward|Deckhead lifted|The forward rooms stop at the sides of the receiver. Only the after landing crosses the centreline.',
 'companion|The upper landing|Both ladder wells share one space. The opening behind the wells leads aft to the long-range indicators.');
 photos('Five places at the table',
 'offwatch|The port rooms|A watch of three stays on duty while the others eat, exercise and rest in shifts.',
 'mess|Mess|Five sealed meals come up from the galley. Serve three hot, then two. Repeat for the second sitting.',
 'board|Interrupted game|Magnetic pieces hold their squares between watches. A lid closes over the game for dinner.',
 'pantry|Hot lockers|Two compartments take late plates and the third holds tea. Wet work stays beside the crew water circuit below.');
 photos('Keeping time off watch',
 'exercise|Short ergometer|Feet and belt stay secured on the cycle. Okoro compares recovery after successive watches.',
 'quiet|Listening desk|Close the door to the mess to hear a letter from home over the ventilation fans.',
 'library|Cartridge shelves|Recordings share space with medical refreshers and printed service cards that a crew member can carry to a fault.',
 'quartersSlice|Back below|The three racks in each cabin let one pair sleep through the rounds. An interrupted night changes the next exercise.');
 photos('From stock to a finished part',
 'machinePlan|Work sequence|Stock comes off the after wall. The deposition table faces forward and the spindle occupies the outer wall.',
 'materials|Four drawer stacks|Recovered metal, billet, polymer and filters have separate drawers. Check the lot before accepting a pressure fitting.',
 'printer|Layer by layer|A travelling head makes the blank from sealed stock. Leave enough material for the final cut.',
 'lathe|Last pass|The short spindle takes pins and valve stems. The tray below catches chips before they can reach the assembly line.');
 photos('Building a D8 crawler',
 'droneline|Three fixtures|A new unit moves from frame to tracks to control electronics. A field repair can start at the affected stage.',
 'chassis|Go or no go|After track fitting, use the end stops to check whether the chassis will clear a service opening.',
 'parts|Finite spares|The shop makes covers and frames. Drives, imagers and controllers still have to come from the bins.',
 'droneTest|Acceptance rollers|Correct port slip and repeat the loaded reverse. Issue D8-07, charge, then lower its case through the starboard well.');

 section('05','Guard and battery','GUARD');
 plan('battery','Fixed and trainable mounts','Two faces projected','The port and starboard guns fire along the ship’s axis. The circular positions are training pivots. Upper twins have a solid edge, lower twins a broken edge. Diamonds locate tracking windows.',
 'R marks a twin rail mount and B a twin beam mount. Six violet bars identify electronic array faces. The symbols mark centres. The plot gives no guarantee of clearance to fire.',
 'battery|Low Guard|During gear travel the R2 pair clears 357 of 360 projected bearings and B6 all 360. Landing holds both pairs throughout.',
 'breech|Behind the fixed bore|The breeches finish at station 30.55, just ahead of the forward pair of propulsion beds.');
 photos('Who has the shot?',
 'railtrain|Rail pair|At 170° in the 1,110 m drill R2P can relieve R1P when alone. With the scout close to port, hold the rails.',
 'beamguard|Beam pair|With B1P isolated at Guardian spacing, hold from 198° through 206°. B5P takes the level track at 207°.',
 'tracker|Outboard eyes|Fixed windows can see a contact through a firing hold. Keep the scout’s 54 m sphere clear in the drill.',
 'emfaces|Electronic cover|The six faces share 110 GW under the full defence order. They draw on the same bus as the torches.');
 photos('Hammerfall and the open bow',
 'receiver|Receiver|The central frame between the cabin passages carries the guides and recovery machinery.',
 'hammerfall|Projector in place|The sled occupies the slot between the bores. Its projector supplies the forward shield.',
 'withdrawal|Sled clear|Releasing the sled takes the bow shield away. Protection returns only after recovery and inspection.',
 'shield|Switchgear|A second discharge costs 14.4 TWh. At 300 GW, the recharge alone takes 48 hours and about 577 g of diamond.');
 plan('magazine','Six banks, 132 positions','Four mixed, two strike','Two six-cell forward strips carry area rounds. Each after bank holds 18 area, 12 close and six anti-ship rounds. Each deep bank carries 24 long-range rounds. Lose one after bank and 96 positions remain.',
 'Read from inboard to outboard and then aft within each bank. The port and starboard sets are numbered independently. The deeper strike sleeves have amber inner rings.',
 'payload|Plan above the decks|Two mixed pairs flank the upper passage. The last pair uses fewer, larger openings.',
 'sleeves|Strike wells|The deeper sleeves make the step down beside the passage. The crew work spaces remain below.');
 photos('The dry passage',
 'upperdeck|Through the magazines|The broad upper rooms stop at the B6 liners. A two-metre passage continues to the after ladder.',
 'topside|Mixed bank indicators|The watch can read the condition of both banks from inside the pressure boundary.',
 'strikeWatch|Long-range indicators|A doubtful return goes to Defence for isolation. The indicator panel has no firing control.',
 'escapeTop|The final well|The single after ladder descends past the service landing to the crew deck beside the drive lock.');
 photos('Covers and expendables',
 'mixed|A mixed bank|The forward strip retains one row of six sleeves. The crew identify the side and bank before naming a cell.',
 'strikeBank|A strike bank|The long-range array is four across and six deep. Its rounds cannot refill an empty close-defence slot.',
 'magazine|Behind the covers|The individual wells leave narrow webs between the openings. A fault can cost the watch an entire bank.',
 'decoy|Decoy shutters|Check the separate shutters on return. The count of 132 refers to the magazine cells.');
 photos('The bridge picture',
 'core|Ship intelligence|The cognitive core sits above B1P. A listening ship can hold a course and call out exceptions.',
 'coreS|Sensor processor|The rack across the receiver combines the remote and hull pictures. Costa keeps the origin time with each track.',
 'foreEyes|Forward window|A second bearing can resolve an uncertain return. Repeating the same message does not add another witness.',
 'radio|Emergency patchboard|The signals office can move a voice circuit to a surviving link while the first receiver remains on watch.');
 section('06','Propulsion and cooling','PLANT');
 plan('tankage','Fourteen flooded beds','Graphite under water','The twelve lower beds share 1,100 t in proportion to working volume. The B6 pair holds another 100 t. The W pair outboard of B1 supplies the crew and stays off the propulsion ledger.',
 'The B2P cut shows the pellet screen and water baffles. Port is below centre. Deduct 80 mm at each face and 5% for corners and manifolds. The fourteen liners allow 1,208.31 t.',
 'tankage|Seven pairs|The port passage leaves less room for B7P and B2P. Check both axes of trim before departure.',
 'liner|Inside B2P|The screen retains the pellets outboard. Baffles on the inboard side limit the movement of water.');
 photos('Working between the beds',
 'spine|The protected route|The B7 glasses mark the turn to port. Take the passage beside B2P to the converter aisle.',
 'bypassS|Starboard route|Blue pipework leads forward to the casualty station. The handholds still work when the ship loses thrust.',
 'afterCross|The after exit|The bypass returns to the crossing opposite the lockers. Leave space at the rail to carry a breathing pack.',
 'narrowBeds|The final pair|The last beds narrow beside the working bays. The high strike wells pass above them.');
 plan('systems','Four converters on a common bus','Power after a trip','With 40 GW for services and 500 GW for defence, all four plants can supply a 1,200 GW drive order with 60 GW left. Lose a plant and only 810 GW remains for thrust. Lose two and the figure falls to 360 GW.',
 'The cross-ties pass above the converter aisle. The paired cold lines pass outboard of the beds. PS marks the pulse stores and SH the shield switchgear.',
 'plant|Four plants|Each converter delivers 450 GW. An isolated plant takes its remaining cartridge out of the available supply.',
 'restart|Cold restart|Port and starboard racks share a central breaker. Restore essential feeds before taking the main load.');
 photos('Following a power order',
 'engineering|Plant watch|One crossing serves the four faces. Turn between the forward and after plants to compare outputs.',
 'aftPlant|Remaining fuel|The local panel separates installed mass from usable material. One converter can come off line independently.',
 'pulse|Pulse bank|Guardian’s R13 allocation leaves 60 GW spare. The film gives no bank charge, shot energy or peak draw.',
 'inlet|Cold feed|A transverse manifold meters the cold line into the torch just aft of the heat plant.');
 photos('Arrival velocity',
 'drivewatch|The drive lock|The last pressure seal stands near the foot of the after ladder. Close the transfer route before a jump.',
 'drive|Jump drive|The coil draws 100 GW before services. At 450 c, a standard 24-day leg spans about 29.57 light-years.',
 'winding|Field service|The racks beside the winding leave the centreline clear. The navigator checks the full route for tidal limits.',
 'nozzle|Braking|A jump preserves velocity. Allow conventional flight at each end and leave a way home before committing to the leg.');
 plan('heat','The heat clock','A minute at full order','At 1,740 GW the ship retains about 828 MW as heat. At 1,600 K the skin rejects about 568 MW. The difference adds 15.6 GJ in a minute. Starting with 8 GJ in a 20 GJ store leaves roughly 46 seconds.',
 'The centre strips separate the pipes in elevation. The return sits above the primary at the same station. The side projections show the stores beside the temperature lifts.',
 'thermal|Guardian · R13|Starting at 8 GJ, the 20 s film projection leaves 6.80 GJ free. Individual burst heat remains unknown.',
 'control|Before another burn|Quiet watch can shed 15.6 GJ in about 39 seconds in the vacuum study. Read the actual margin before committing again.');
 photos('A collection pass',
 'jovian|Upper atmosphere|Use a collection pass to extend the reaction supply. It cannot replenish diamond or replace an expended round.',
 'scoops|Fuel scoops|Duty and standby feeds serve one processor. Both scoops together deliver at most 2.5 tonnes of methane per hour.',
 'separation|Starboard separator|The processor separates the incoming feed. The crew check the useful fractions before booking a gain.',
 'press|Port press|Recovered carbon enters the pellet line. The working beds still need water and room to accept the load.');

 photos('Four circuits to keep apart',
 'processor|Methane|The port processor extracts carbon and hydrogen. A fault in this shared machine can stop both fuel scoops.',
 'routing|Heat and feed|The cold line passes below the coolant pipes. The cut lifts out the beds and banks to expose all three runs.',
 'washS|Domestic water|All three cabin ensuites draw from the crew circuit. Recovered water waits for clearance before returning to use.',
 'dockshaft|Transfer air|The pressure in the orbital trunk must match the receiving side before a bulkhead opens.');
 section('07','Alongside and ashore','PORT');
 plan('access','The underside of the ship','Two kinds of arrival','On the apron, six pads take the ship before the lift descends. In orbit a station arm approaches the keel directly. A shared ring size lets the same port serve both ships if its arm can reach the underside.',
 'Looking through the hull from above. The pad outlines mark contact areas. Supply ports lie on either side of the centreline. The orbital collar has a 1.556 m clear bore.',
 'landed|Caldera 09|The ship lands on three pairs of pads. Check the bearing surface for the 3,262 t departure case.',
 'apronkeel|Under the keel|Separate covers serve the lift and the orbital trunk. The supply covers lie farther forward.');
 photos('Cartridges and reaction mass',
 'refuel|Station 43.37|Graphite goes to the port socket marked P 01. Treated torch water goes to S 02 on the other side.',
 'carbon|Carbon connection|The dark pellet line feeds propulsion. The crew water service is separate.',
 'canisters|Forward sockets|The forward pair at station 47.20 each take one 5.2 kg synthetic diamond rod.',
 'aftercanisters|After sockets|The after pair sit at station 56.76. Retaining 780 g per rod leaves 17.68 kg usable across all four.');
 photos('Walking the apron',
 'walkout|Under the shoulder|The service party can reach the divided supply points from the ground. Keep carts clear of crew access.',
 'gear|Nested struts|Two nested struts carry each pad. Confirm full extension and level contact at all six feet.',
 'forwardport|Forward port|Match the cartridge to its converter. Isolate that unit before exchanging its rod from beneath the hull.',
 'afterstarboard|After starboard|The last cartridge belongs to the after starboard converter. Account for the retained material on return.');
 photos('The boarding lift',
 'lift|Boarding lift|The lift sits ahead of the orbital collar. Both upper thresholds must close before the car moves.',
 'ride|At deck level|The suit bay opens to one side and the workshop to the other. The forward doorway leads to the crossing.',
 'liftride|At ground level|The lowered car stands 200 mm above the apron. Raise the car before releasing an upper threshold.',
 'transferLock|Separate plugs|The orbital transfer lies between the car and the drive lock. The two arrangements have separate interlocks.');
 photos('A berth in orbit',
 'approach|Approach|Bring the station head below the keel. Check clearance around the after pads and lift covers.',
 'collar|Station 68.61|The 2.372 m ring matches the scout’s interface. Intrepid takes her connection at the side.',
 'dock|Capture|Confirm a full seat before transferring pressure. A compatible bore alone cannot establish the seal.',
 'transfer|The station end|The shaft stays protected while occupied. The closed lower bulkhead is the last boundary before the station.');

 section('08','Duty orders','DUTY');
 photos('What goes back to the yard',
 'resupplyS|Inventory|Keep mail and precision cassettes in their indexed pockets. The wet return has its own route.',
 'fabrication|Local work|Replace worn seals and brackets from carried stock. A reclaimed blank still needs a material check.',
 'robotPlan|A limited production line|A new crawler needs a spare drive, imager and controller. Count those as carefully as the frames.',
 'support|Picket cradle|The crew can service the guides and restraints. A lost observation craft needs a replacement from the yard.');
 add('An overdue courier','brief','<aside>'+plate('pickets|Independent patrol|The destroyer can stay with a casualty while a remote craft guards the next arrival.')+story('The last chart',order.independent[0],order.independent[1])+'</aside><aside>'+
 story('One source or two?',order.independent[2],'Place a second receiver on a different bearing. Keep one listener on any survivor and call the nearest tug or medical boat before moving the destroyer.')+
 story('When does relief become urgent?','Allow thirty days each way at 450 c and sixteen days in system. The 76-day patrol leaves twenty days of food for ten. The far end is about 36.96 light-years away.')+
 story('An extra fortnight','The extension at 22 GW costs about 296 g of diamond and leaves sixty person-days of provisions. A fourteen-day rescue leaves forty-six. Book fresh water and waste service on day 45.')+'</aside>','Planning exercise   /   Independent patrol');
 add('Six hours of light','brief','<aside>'+plate('escort|With Intrepid|Qiao controls the survey. Tan accepts a sector, a rendezvous and the conditions for breaking away.')+story('The issued briefing',order.order41[0],order.order41[1])+'</aside><aside>'+
 story('If Vigilant is assigned','Before separation exchange clocks, tracks, planned burns, the last safe lift time and a second meeting point. Agree who will keep listening if the first relay fails.')+
 story('Two paths home','Leave one picket where it can hear the survey party across the ridge. Put the other on the return route. The same twelve seconds of wind on both circuits prove only that both receivers work.')+
 story('If a courier calls','Compare the two survival clocks. Before moving Vigilant, have the scout put a probe or quadcopter on the party and confirm both voices. Record who accepted the watch and when.')+
 story('Open questions','Order 41 leaves the cause of the repeated wind and the fate of the two researchers unresolved. Vigilant’s watch order covers the escort exercise.')+'</aside>','Order 41   /   Kestrel-4');

 add('Two days without recovery','brief','<aside>'+plate('reclaim|Starboard return|Close the inlet, draw the cartridge and clear the sample before admitting treated water to storage.')+
 story('The ledger','Ten people and a survivor can fill a 150 L grey tank in under two days. Ration at six litres per person-day during a 48-hour outage. Start the drill with room for 122.1 L of grey water. Use the Crew projection to check actual headroom before closing the line.')+'</aside><aside>'+
 story('The port call','For the 90-day plan take water on day 45 and land the sealed waste. Both potable branches together hold 600 L. Never include the flooded graphite beds in the drinking supply.')+
 story('On the apron','Open both couplings fully. Select Top up beds and service water tanks. Confirm 1,200 t and 600 L. Shut both lines before exchanging a cartridge.')+
 story('One unit at a time','Stop the selected converter, open its door and fit the cartridge. Prove the door shut before restarting. Confirm closure of all six covers before departure.')+
 story('Back on watch','A valve can strand fuel without lightening the ship. Check each bed, open a stocked pair of feeds, acknowledge the trip and order thrust again.')+'</aside>','Service order   /   Caldera 09');
 add('The worker holds the tag','brief','<aside>'+plate('svcR1P|Rail R1P|Read the gauge, press ISO and check the numbered tag. Confirm that the other drives can still train.')+
 story('At the panel','Withdraw the test link only after isolation. The cover parks below the gauge. Reseat the link before clearing the tag here. A remote request cannot release the circuit.')+'</aside><aside>'+
 story('At the fitting','The printed index gives the panel position and a separate hull reference. Open the Service index for access at the fitting, part handling and jobs reserved for the yard. An inspection of a passive anchor cannot shut down a powered circuit.')+
 story('At the crossing','Check the amber door corners before pressing I. A closed port converter landing blocks both routes into Relief. A lowered lift or vented lock cuts D1 off from the after ladder. The upper two levels remain connected.')+
 story('Before thrust','Check in the workers from the ladders and tubes. Changing cameras leaves their report on the board. The emergency override covers one named risk for one burn. EVA and docking inhibits remain in force.')+
 story('At the armament desk','Defence TEST and Mission share a drill ledger. A refused order spends nothing. Check the covers and the authority before trying again.')+'</aside>','Work order   /   Systems');
 section('09','The watchbook','LOG');
 for(const [i,a] of incidents.entries()){
   const pic=i?'alongside|Recovery exercise|The interval depends on the climb, the clear sectors and each ship’s route out.':'picketOut|A second bearing|Costa gives each receiver a column in the log. One reply heard twice still counts as one person.';
   const lesson=i?story('The new handover','People counted. Vehicle secured. Ramp sealed. A report that the party is aboard leaves two of those questions open.'):story('Last heard','Anyone can add a name to the board. Whoever removes it signs for where that person went.');
   add(a.name,'incident','<aside class="scene"><p>'+esc(a.intro)+'</p>'+plate(pic)+lesson+'</aside><div class="entries">'+a.lines.map(([t,p])=>'<div><time>'+esc(t)+'</time><p>'+esc(p)+'</p></div>').join('')+'</div>',a.label);
 }
 if(seen.size!==15||crew.length!==6||incidents.length!==2)throw Error('Incomplete book inputs');
 // Chapter 10 is generated from the same service cards and camera registry
 // as the interactive guide. Keep the source diagrams as vector paths.
 section('10','Routes and equipment','ACCESS');
 const rooms=stops.filter(a=>a.details.Equipment);
 const fittings=stops.filter(a=>!a.details.Equipment);
 if(!rooms.length||!fittings.length||!views.length)throw Error('Missing service or gallery records');
 const roomIndex=pages.length+1,fitIndex=roomIndex+1;
 add('Compartment index','contents','',rooms.length+' spaces   /   D1 to D3');
 add('Equipment index','contents equipment-list','',fittings.length+' fittings   /   D2');
 const keys=new Map(views.map(v=>[v.id,v]));
 const highlights=[];
 function survey(title,ids){
   const at=pages.length+1;
   const content=ids.map((id,i)=>{
     const view=keys.get(id)||studies.get(id);
     if(!view)throw Error('Missing survey '+id);
     return plate([id,view.title,view.body].join('|'),i+1);
   }).join('');
   highlights.push('<a href="#p'+at+'">'+esc(title)+'<i>'+n(at)+'</i></a>');
   add(title,'photos',content,'Service routes   /   D2');
 }
 const routePlan=keys.get('routes');
 const routePage=pages.length+1;
 highlights.push('<a href="#p'+routePage+'">'+esc(routePlan.title)+'<i>'+n(routePage)+'</i></a>');
 add(routePlan.title,'exploded','<div>'+plate('routes|Eight doors|Each branch has one entrance to port and another to starboard. Station numbers give the distance aft of the bow.')+
   '<table><tr><th>Branch</th><th>Station</th><th>Where it leads</th></tr>'+
   '<tr><td>Rail</td><td>39.05 m</td><td>Bow, breech crossover and picket bay</td></tr>'+
   '<tr><td>Array</td><td>51.47 m</td><td>Feed taps, converters and electronic array</td></tr>'+
   '<tr><td>Torch</td><td>62.00 m</td><td>Heat exchanger, wing trackers and plasma torch</td></tr>'+
   '<tr><td>Field</td><td>62.53 m</td><td>Jump drive, starter and stern</td></tr></table></div><aside>'+
   story('Forward landing','Climb three steps to the rail tubes. Each runs above a cabin passage and the B1 isolation station. Cross over the bed for the outer rail.')+
   story('At the galleries','Follow the feed taps at the first gallery to find the array tube. At the second gallery, go outboard for the torch or turn aft for the jump drive.')+
   story('Find a door','Press J and search for Jeffries tubes. Check the escape route and the door marked in amber before pressing I.')+
   story('Follow a route','Press J to find a fitting. Choose Inspect to see it up close or Start at ladder to follow the gold line. The camera lowers as you enter a tube.')+'</aside>','Service routes   /   D2');
 survey('Jeffries tubes · Rail and array',['jtbowP','jtbowS','jtwaistP','jtwaistS']);
 survey('Jeffries tubes · Torch and field',['jtwingP','jtwingS','jtkeelP','jtkeelS']);
 const supplements=views.filter(v=>!used.has(v.id))
 for(let i=0;i<supplements.length;i+=4){
   const group=supplements.slice(i,i+4)
   add('On the route   /   '+n(1+i/4),'photos',group.map((v,k)=>plate([v.id,v.title,v.body].join('|'),k+1)).join(''),'Companion views')
 }
 function card(a){
   a.page=pages.length+1;
   const info=a.details;
   const gates=[info.Thresholds,info['Local doors']].filter(Boolean).join(' · ');
   const lines=[];
   function detail(tag,words){
     if(words)lines.push('<p class="parts"><b>'+tag+'</b> &nbsp;'+esc(words)+'</p>');
   }
   if(info.Approach)detail('Route',info.Approach);
   detail('Hull',info['Hull reference']);
   detail('Doors',gates);
   detail(info.Equipment?'Equipment':'Services',info.Equipment||info.Services);
   const note=a.task.length+a.title.length+lines.join('').length;
   return '<article><figure>'+photo(a.view)+a.diagram+'</figure><div class="'+(note>400?'dense':'')+'">'+
     '<div class="code"><i>'+esc(a.id)+'</i><span>'+esc(a.location)+'</span></div><h3>'+esc(a.title)+'</h3>'+
     '<p class="track">'+esc(a.distance)+'</p><p>'+esc(a.task)+'</p>'+lines.join('')+'</div></article>';
 }
 const compare=(a,b)=>a.localeCompare(b,'en',{numeric:true});
 rooms.sort((a,b)=>compare(a.id,b.id));
 fittings.sort((a,b)=>compare(a.kind,b.kind)||compare(a.id,b.id));
 function sheets(title,rows){
   for(let i=0;i<rows.length;i+=6){
     const part=rows.slice(i,i+6);
     const types=Array.from(new Set(part.map(a=>a.kind.split(' · ')[0])));
     add(title+'   /   '+types.join(' + '),'register',part.map(card).join(''),
       'Bow left   /   Port above   /   '+n(i+1)+'–'+n(i+part.length)+' of '+rows.length);
   }
 }
 sheets('Compartments',rooms);
 sheets('Inspection stops',fittings);
 function index(rows,columns,equipment){
   const width=Math.ceil(rows.length/columns);
   return Array.from({length:columns},(_,i)=>'<div class="list">'+rows.slice(i*width,(i+1)*width).map(a=>{
     const title=equipment?a.title.replace(/ · (Port|Starboard)$/,(_,side)=>' · '+side[0]):a.title;
     const code=equipment?a.id.replace(/^svc/,''):a.id;
     return '<a href="#p'+a.page+'"><i>'+n(a.page)+'</i>'+esc(title)+'<span>'+esc(code)+'</span></a>';
   }).join('')+'</div>').join('');
 }
 pages[roomIndex-1].content=index(rooms,2,false)+'<aside class="reader">'+
   story('Choose a destination','Select a compartment here or a fitting on the next sheet. In the viewer press J to search by name, identifier, door or service. Select Inspect to go directly to the working face.')+
   story('Walking the route','Choose Start at ladder. The gold trace runs from the blue ladder to the ring on the same deck. Bow is left and port is above on these maps. Press I to open a door.')+
   story('Reading the stations','S increases aft from the bow. Observer marks where you stand to inspect a fitting. Hull gives its reference position and height above or below the muzzle axis.')+
   story('Under the deckhead','At the two forward ladders and the after well use E to ascend and Q to descend. The crew passage is on D1, tubes and taps on D2 and the mess, shops and magazine gangway on D3.')+
   '<nav class="paths"><a href="#p'+fitIndex+'">Equipment index<i>'+n(fitIndex)+'</i></a>'+highlights.join('')+'</nav></aside>';
 pages[fitIndex-1].content=index(fittings,4,true);
 const cover='<section class="cover" id="p1">'+photo('orbit')+'<main><div><small>Survey Command &nbsp; / &nbsp; Heavy picket destroyer</small><h1>VIGILANT</h1><p>R15 &nbsp; / &nbsp; Three decks, ship systems and the watchbook &nbsp; / &nbsp; 2149</p></div>'+[['96.00 m','Overall'],['10','Crew'],['132','Cells']].map(([v,k])=>'<div class="metric"><b>'+v+'</b><label>'+k+'</label></div>').join('')+'</main></section>';
 // Append the sources without renumbering any operating procedure or drawing.
 if(credits.length!==6)throw Error('Check the image credits in the field guide');
 section('11','Sources','SKY');
 const column=(image,items)=>'<aside>'+photo(image)+items.map(([heading,body])=>story(heading,body)).join('')+'</aside>';
 add('Scenery and observations','readout sources',column('orbit',credits.slice(0,3))+column('ringplane',credits.slice(3)),'Viewer R18   /   Equipment fit R15');
 const entries=pages.slice(2,fitIndex).map((v,k)=>'<a href="#p'+(k+3)+'"><i>'+n(k+3)+'</i>'+esc(v.title)+'<span>'+v.slug+'</span></a>');
 const split=Math.ceil(entries.length/2);
 const content='<div class="list">'+entries.slice(0,split).join('')+'</div><div class="list">'+entries.slice(split).join('')+'</div><aside class="reader">'+photo('flank')+
 story('Reading the drawings','Stations run aft in metres from the gun mouths. Heights refer to the muzzle axis. In broad plans, starboard is up. In the forward-looking sections and bow-up room plans it is on the right.')+
 story('Finding a route','Paired strokes mark sliding doors. Use the compartment and equipment indexes in chapter 10 for the walks to each room and fitting. The small route maps put the bow to the left and port above.')+
 story('Meridian Reach, 2149','Survey Command issues these exercises with the ship’s watch bill. The logs cover the Pelagos rescue and the Caldera exercise. The charter applies to both ships.')+
 story('Production note  /  R15',production)+'<a class="highlight" href="#p'+pages.length+'">Scenery and image credits · '+pages.length+'</a>'+'</aside>';
 pages[1]={title:'Aboard Vigilant',style:'contents',content,volume:'00',chapter:'Contents',tag:seen.size+' scale drawings   /   '+pages.length+' sheets'};
 function page(v,k){
   if(k===0)return cover;
   return '<section id="p'+(k+1)+'"><header>'+v.volume+' &nbsp; / &nbsp; '+esc(v.chapter)+'<b>'+esc(v.tag)+'</b></header><h2>'+esc(v.title)+'</h2><main class="'+v.style+'">'+v.content+'</main><footer>R15 &nbsp; / &nbsp; Vigilant<a href="#p2">Contents</a><a href="#p'+roomIndex+'">Compartments</a><a href="#p'+fitIndex+'">Equipment</a><span>Meridian Reach &nbsp; / &nbsp; 2149</span><b>'+n(k+1)+'</b></footer></section>';
 }
 const expected=new Set([...views.map(v=>v.id),...stops.map(a=>a.view)]);
 console.log(pages.length+' pages, '+views.length+' gallery views, '+(expected.size-views.length)+' additional route images, '+seen.size+' vector plans');
 const missing=[...expected].filter(id=>!used.has(id));
 if(missing.length)throw Error('Unplaced or unlisted views '+missing.join(', '));
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Vigilant R15 / Heavy picket destroyer / Deck plans and watchbook</title><style>'+css+'</style></head><body>'+diagrams+pages.map(page).join('')+'</body></html>';
}
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM||undefined});
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'vigilant-book-'));
 try{
   const page=await browser.newPage({offline:true,viewport:{width:1600,height:1140}});
   page.on('pageerror',e=>console.error(e.message));
   const meta=await extract(page);
   const {byId}=await import('./views.js');
   // The directory retains the specialist tube shots outside the main tour.
   meta.studies=new Map([...byId].map(([id,v])=>[id,{title:v.title,body:v.text}]));
   const html=compose(meta);
   const source=path.join(tmp,'book.html');
   fs.writeFileSync(source,html);
   await page.emulateMedia({media:'print'});
   await page.goto(pathToFileURL(source).href,{waitUntil:'load'});
   const issues=await page.evaluate(async()=>{
     await document.fonts.ready;
     const result=[];
     for(const img of document.images)if(!img.naturalWidth)result.push('Missing '+img.dataset.view);
     for(const m of document.querySelectorAll('main')){
       const id=m.parentElement.id,b=m.getBoundingClientRect();
       for(const e of m.querySelectorAll('p, h3, figcaption, .small, a, td, img, svg')){
         const r=e.getBoundingClientRect();
         if(r.bottom>b.bottom+2||r.right>b.right+2||r.left<b.left-1)result.push([id,e.tagName,e.textContent.slice(-45),Math.ceil(r.bottom-b.bottom)]);
       }
       if(m.matches('.register'))for(const a of m.children){
         if(a.scrollHeight>a.clientHeight+2)result.push([id,'register',a.querySelector('h3').textContent,a.scrollHeight-a.clientHeight]);
       }
       if(m.matches('.photos,.crew'))for(const f of m.children)if(f.scrollHeight>f.clientHeight+3)result.push([id,'caption',f.querySelector('img').dataset.view,f.scrollHeight-f.clientHeight]);
     }
     return result;
   });
   if(issues.length)console.warn('Check layout:',issues);
   if(issues.length&&!process.env.PROOF)throw Error('Page layout out of tolerance');
   const bytes=await page.pdf({preferCSSPageSize:true,printBackground:true,displayHeaderFooter:false,outline:true,tagged:true,timeout:90000});
   fs.writeFileSync(output,bytes);
   console.log(output,Math.round(bytes.length/1e4)/100+' MB');
 }finally{
   await browser.close();
   fs.rmSync(tmp,{recursive:true,force:true});
 }
})().catch(e=>{console.error(e);process.exitCode=1});
