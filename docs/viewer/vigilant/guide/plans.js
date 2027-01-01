// The upper and lower traces share the station frame of the fitted R11 assembly.
// All diagram elevations are projections. Upright scale is the same as horizontal.
'use strict';
(() => {
const $=id=>document.getElementById(id), D=window.R11, m=14;
const n=(v,k=2)=>v.toLocaleString('en-US',{minimumFractionDigits:k,maximumFractionDigits:k});
const color={access:'#91c1d6',crew:'#68decd',support:'#b0adc7',tank:'#7ecff3',water:'#afcfff',plant:'#f4be61',drive:'#82d9cd',heat:'#ff9f76',cell:'#b8bace',buffer:'#cbace1',gear:'#90b7ce',scoop:'#8ed1df',slot:'#82d6c6'};
const sheets={
 crew:['Crew deck','At 2.86 m below the centre of the muzzles. The crew spaces lead into a shared passage between the ten beds.','command'],
 access:['Dock & apron','Through the deck to the keel. Rectangles mark service covers and landing footprints. The circular outline marks the docking ring.','dock'],
 tankage:['Tankage','Each number identifies a pair. A B code denotes a flooded propulsion bed. W serves the crew only.','B1P'],
 systems:['Power & drive','Projected machinery envelopes. The long centre leads carry power above the passage. The cold feeds lie between the plants and beds.','gen1P'],
 heat:['Cooling','Full-height projection. Primary and return lines overlap in plan. Select a loop to read its elevation span.','storeP'],
 magazine:['Magazines','From the dorsal side, showing individual sleeves. The two smaller aft groups hold long-range rounds.','ForwardP01']
};
const items=Object.fromEntries(Object.keys(sheets).map(s=>[s,[]]));
function add(sheet,id,label,box,view,reason,code='',shape='rect'){
 const [name,kind,x1,a,z1,x2,b,z2]=box;
 const entry={id,label,kind,x1,x2,a,b,z1,z2,view,reason,code,shape};
 if(items[sheet].some(v=>v.id===id))throw Error('Duplicate ID '+id);
 items[sheet].push(entry);
 return entry;
}
function service(id,label,kind,x,s,w,l,z,view,reason,code='',shape='rect'){
 return add('access',id,label,['',kind,x-w/2,s-l/2,z,x+w/2,s+l/2,z],view,reason,code,shape);
}
const tanks=[];
for(const side of ['P','S']){
 const p=side==='P', dir=p?-1:1, word=p?'Port':'Starboard', sideName=p?'port':'starboard';
 const read=stem=>D.boxes.find(b=>b[0]===stem+' '+side);
 const part=(sheet,id,name,stem,view,description,code)=>add(sheet,id+side,word+' '+name,read(stem),view,description,code);
 const crew=(id,name,stem,view,desc,code)=>part('crew',id,name,stem,view,desc,code);
 add('crew',p?'command':'watch',word+' watch',read('Watch floor'),p?'command':'watch',p?'The buried bridge takes a live view from the prow. Check the approach track and confirm the watch handover.':'Hand over the traffic picture and confirm both remote pickets against the local feed.','W');
 crew('cab','berths','Three berths',p?'berth':'berths',p?'Three bunks and the shared galley serve the staggered watch.':'Three bunks with the medical station nearby. Leave the aisle clear for a casualty.','3');
 crew('air','life support','Life support','life','Air treatment lies outboard of the sleeping spaces. Preserve the breathable side during isolation.','LS');
 crew('craft','picket support','Picket support','pickets','Recover both observation craft before a jump or a port approach. Confirm restraint and feed handover.','PK');
 for(const [stem,id] of [['Crew corridor','crew'],['Crossing','cross'],['Plant aisle','plant'],['Aft aisle','aft']]){
   crew(id,stem.toLowerCase(),stem,id==='plant'?'engineering':'spine',id==='plant'?'Cross here for the forward and aft converter faces. Verify isolation before opening the service route.':'Keep the pressure route clear. A closed leaf can isolate the passage during a casualty.','');
 }
 const l=p?-3.8:1.2;
 add('crew','work'+side,p?'EVA & utility':'Workshop',['','crew',l,62.84,-2.86,l+2.6,70.80,-.51],p?'suits':'workshop',p?'Use the port space to prepare the surface party and inspect equipment before entering the lift.':'Stow loose tools and retain the centre aisle for passage to the after lock.',p?'EVA':'W/S');
 for(let i=1;i<=5;i++){
   const id='B'+i+side, box=read('Bed '+i);
   const t=add('tankage',id,id+' · '+sideName+' bed',box,'tankage?tank='+id,'Screened graphite pellets and torch water share this bed. Match the opposite tank before proceeding aft.',id);
   const net=(t.x2-t.x1-.16)*(t.b-t.a-.16)*(t.z2-t.z1-.16);
   t.net=net;t.cap=net*.95*.999118;
   tanks.push(t);
 }
 add('tankage','W'+side,word+' crew water',read('Crew water'),'water','Isolated potable supply. The box marks the tank allocation. No part of this volume counts toward the 1,120 t torch order.','W'+side);
 for(const [id,name,stem,view,desc,code] of [
   ['gen1','forward converter','Forward converter','engineering','450 GW plant. Isolate its rod and prove the field down before exchange.','G1'],
   ['gen2','aft converter','After converter','power','Second pair, each on its own 5.2 kg cartridge. The 15% heel stays under the clamps.','G2'],
   ['feed','cold feed','Cold feed','section','Two mirrored feed runs supply the torch inlets. Keep treated water separate from crew water.',''],
   ['torch','torch','Torch pack','stern','One of two propulsion units. Together the pair can draw 1,200 GW with a thrust ceiling of 320 MN.','TORCH'],
   ['line','power trunk','Power trunk','power','An overhead bus alongside the passage carries the common plant supply.',''],
   ['cap1','forward capacitor','Fore capacitor','battery','Pulse equipment lies outboard of the forward plant. Stored charge can remain after shutdown.',''],
   ['cap2','aft capacitor','Aft capacitor','battery','This bank serves transient loads. The generator rating is a sustained bus limit.',''],
   ['shield','shield bus','Shield bus','hammerfall','Check the sled before relying on bow protection. A replacement charge is a separate 14.4 TWh order.','SH']
 ])part('systems',id,name,stem,view,desc,code);
 for(const [stem,id,desc,code] of [
   ['Heat store','store','The paired buffers can absorb 20 GJ in the reference case. Recover the margin before the next peak.','BUF'],
   ['Heat lift','heat','The cold loop lifts service heat into the high-temperature circuit. Include the pump draw in services.','HT'],
   ['Primary loop','loop','Supply run between converters and thermal stores. Compare the elevation with the return above it.',''],
   ['Return loop','return','Runs directly above the primary loop. The thermal ledger assumes the two sides remain available.','']
 ])part('heat',id,stem.toLowerCase(),stem,'thermal',desc,code);
 service('fuel'+side,word+(p?' · carbon P 01':' · water S 02'),'tank',dir*6.5,43.37,1.392,1.694,-4.12,p?'carbon?open=fuelP':'refuel?open=fuelS',p?'Match the dry pellet hose to the port key. Check filtration and electrical bonding before transfer.':'Only treated torch water belongs here. The raw pickup and drinking-water lines remain separate.');
 for(const [i,s] of [[1,47.20],[2,56.76]]){
   const key='react'+side+(i===2?'2':'');
   const view=i===1?(p?'forwardport':'canisters'):(p?'aftercanisters':'afterstarboard');
   service(key,word+(i===1?' forward':' aft')+' rod','plant',dir*11,s,.854,.88,-4.12,view+'?open='+key,'One keyed crystal cartridge. Isolate the corresponding 450 GW machine, exchange one rod, seat and verify before moving on.');
 }
 service('intake'+side,word+' scoop','scoop',dir*10.38,36.57,1.875,.646,-4.463,'scoops','The mouth is 1.875 m wide and 0.646 m high. Both sets of six shutters share one methane processor.');
 for(const [i,x,s] of [[1,3.05,31.68],[2,12,59.7],[3,10.7,73.4]]){
   service('gear'+i+side,word+' landing pad '+i,'gear',dir*x,s,2.1,2.8,-9,'gear','One of three mirrored pairs. Verify apron bearing capacity, extension and individual contact before unloading.',String(i));
 }
}
add('crew','spine','Centre passage',D.boxes.find(b=>b[0]==='Passage'),'spine','Two metres across between the beds. Follow this route to the plant aisles, lift and after machinery.','SPINE');
add('crew','lift','Lift compartment',D.boxes.find(b=>b[0]==='Service lift'),'lift','Seal both neighbouring passages before descent. The platform moves down to the surface team.','L');
for(const [stem,id,desc] of [['Jump coil','jump','The 100 GW jump field holds 450 c. Check entry, path and exit against every tidal boundary.'],['Cold restart','restart','Keep the emergency starting supply isolated from the routine watch load.']]){
 add('systems',id,stem,D.boxes.find(b=>b[0]===stem),'jump',desc,id==='jump'?'JUMP':'R');
}
for(const [i,box] of D.boxes.entries())if(box[1]==='cell'){
 const [bank,_,index,side]=box[0].split(' ');
 add('magazine',bank+side+index,bank+' '+side+' · cell '+index,box,'payload',bank==='Strike'?'Long-range sleeve in one of two 24-round banks. Verify the door and clearance before any launch.':'One mixed-load sleeve in a bank of 36. Keep covers seated in the berth and during jump.');
}
service('dock','Orbital collar','slot',0,68.61,2.372,2.372,-4.57,'docking','The 1.556 m clear bore matches the scout. The arm approaches from below. Confirm full capture before cycling the outer leaves.','','circle');
service('lift','Boarding lift','slot',0,64.415,1.94,3.05,-2.86,'lift','The car descends to 0.20 m above the apron. Seal the shared aft gate and forward passage before moving.','L');
const cap=tanks.reduce((sum,b)=>sum+b.cap,0);
for(const b of tanks){
 b.load=1120*b.cap/cap;
 b.graphite=b.load*.51/.999118;
 b.litres=(b.load-b.graphite)*1000/.9982;
}
if(Math.abs(cap-1150.11635)>.01||items.magazine.length!==192)throw Error('Review register geometry');
const labels={crew:'Crew spaces',access:'Pressure route',support:'Service',tank:'Torch feed',water:'Potable',plant:'Power plant',drive:'Propulsion',heat:'Thermal',cell:'Sleeve',buffer:'Pulse storage',gear:'Landing pad',scoop:'Intake',slot:'Transfer'};
for(const [key,s] of Object.entries(sheets)){
 const btn=document.createElement('button');btn.textContent=s[0];btn.dataset.sheet=key;
 btn.onclick=()=>{zoom=false;show(key,s[2]);};
 $('sheets').append(btn);
}
let sheet='',choice='',zoom=false;
function findPart(id){return items[sheet].find(v=>v.id===id)}
function show(key,id,write=true){
 const changed=key!==sheet;
 if(!Object.hasOwn(sheets,key))key='crew';
 sheet=key;
 const row=findPart(id)||findPart(sheets[key][2]);choice=row.id;
 if(changed){
   $('part').replaceChildren(...items[key].map(v=>{const option=new Option(v.label,v.id);option.dataset.view=v.view;return option}));
   for(const btn of $('sheets').children)btn.setAttribute('aria-pressed',String(key===btn.dataset.sheet));
   $('sheetlabel').textContent='R11 / '+String(Object.keys(sheets).indexOf(key)+1).padStart(2,'0')+' · '+sheets[key][0];
   $('caption').textContent=sheets[key][1];
 }
 $('part').value=choice;
 const link='#plans?'+(key==='tankage'?'tank='+choice:'sheet='+key+'&part='+choice);
 if(write&&location.hash!==link)history.replaceState(null,'',link);
 const centre=(row.x1+row.x2)/2,s=(row.a+row.b)/2;
 const dims=[row.b-row.a,row.x2-row.x1,...(row.z1!==row.z2?[row.z2-row.z1]:[])].map(v=>n(v,3)).join(' × ');
 const records=[['Station',n(s,3)+' m'],['Offset',Math.abs(centre)<.001?'Centreline':n(Math.abs(centre),3)+' m '+(centre<0?'P':'S')]];
 if(row.net)records.push(['Working liner',n(.95*row.net)+' m³'],['Graphite',n(row.graphite)+' t'],['Torch water',n(row.litres,0)+' L'],['Combined',n(row.load)+' t']);
 else records.push([row.z1===row.z2?'Datum':'Height',row.z1===row.z2?n(row.z1,2)+' m':n(row.z1)+' to '+n(row.z2)+' m']);
 const dimensionName=row.kind==='scoop'?'Mouth height × width':row.kind==='gear'?'Pad length × width':row.shape==='circle'?'Ring diameter':row.z1!==row.z2?'Length × width × height':'Length × width';
 $('record').innerHTML='<h3>'+row.label+'</h3><p>'+row.reason+'</p><dl class="values">'+records.map(([l,r])=>'<div><dt>'+l+'</dt><dd>'+r+'</dd></div>').join('')+'</dl><span class="label">'+dimensionName+'</span><p class="dimension">'+(row.shape==='circle'?n(row.x2-row.x1,3):dims)+' m</p>';
 $('inspect').href='../index.html#'+row.view;
 draw(row);
}
function draw(row){
 const x=m*(row.a+row.b)/2,y=m*(22-(row.x1+row.x2)/2);
 const w=zoom?Math.min(1344,Math.max(226,(row.b-row.a)*m*1.5,(row.x2-row.x1)*m*3)):1428;
 const h=w*.5,X=zoom?Math.max(-42,Math.min(x-w/2,1386-w)):-42,Y=zoom?Math.max(-49,Math.min(y-h/2,665-h)):-49;
 const parts=items[sheet].filter(v=>v.id!==row.id).concat(row);
 const fonts=zoom?Math.max(6,16*w/1428):16;
 const focus=document.activeElement===$('chart').firstElementChild;
 let g='<svg xmlns="http://www.w3.org/2000/svg" tabindex="0" role="group" aria-label="'+sheets[sheet][0]+' drawing. Use arrow keys to change selection. Press Enter to inspect." viewBox="'+[X,Y,w,h].join(' ')+'"><title>Vigilant R11 · '+sheets[sheet][0]+' · '+row.label+'</title><rect x="-42" y="-49" width="1428" height="714" fill="#071420"/>';
 for(let s=0;s<=96;s+=2){
  g+='<path d="M'+s*m+' -10v636" stroke="#172d40" stroke-width="'+(s%10===0?2:1)+'"/>';
  if(!(s%10)||s===96)g+='<text x="'+s*m+'" y="-18" font-family="monospace" font-size="18" text-anchor="middle" fill="#99b0c2">'+s+'</text>';
 }
 for(let i=0;i<=44;i+=2)g+='<path d="M-8 '+i*m+'h1360" stroke="#172d40"/>';
 g+='<path d="'+D.outline+'" fill="#13293b" stroke="#7b93a8" stroke-width="2" fill-rule="evenodd"/><path d="'+(sheet==='access'?D.lower:D.upper)+'" stroke="#425c73" stroke-linejoin="round" fill="none" stroke-width=".95"/>';
 g+='<path d="M-15 308h1374" stroke="#7294a7" stroke-dasharray="21 4 3 4"/><path d="M0 645v-12m0 6h140m0 6v-12" stroke="#b4ccde" stroke-width="2"/><g font-size="18" font-family="monospace" fill="#9ab0bf"><text x="154" y="645">10 m</text><text x="1344" y="645" text-anchor="end">PORT  /  STATION (m)</text><text x="0" y="40">STARBOARD</text></g>';
 for(const a of parts){
   const l=a.a*m,t=(22-a.x2)*m,b=(a.b-a.a)*m,d=(a.x2-a.x1)*m;
   const active=a.id===row.id,ink=active?'#f8b334':color[a.kind];
   const shape=a.shape==='circle'?'<circle cx="'+(l+b/2)+'" cy="'+(t+d/2)+'" r="'+b/2+'"':'<rect x="'+l+'" y="'+t+'" width="'+b+'" height="'+d+'" rx="'+Math.min(3,b*.1,d*.1)+'"';
   g+='<g data-id="'+a.id+'" style="cursor:pointer"><title>'+a.label+'</title>'+shape+' fill="'+(active?'#eeac32':ink)+'" fill-opacity="'+(active?1:.27)+'" stroke="'+ink+'" stroke-width="'+(active?1.65:1.2)*Math.min(1,fonts/12)+'"/>';
   if(a.shape==='circle')g+='<circle cx="'+(l+b/2)+'" cy="'+(t+d/2)+'" r="'+m*.778+'" fill="#071420" stroke="'+ink+'"/>';
   if(!active&&a.code&&b>a.code.length*fonts*.63&&d>fonts*1.1)g+='<text x="'+(l+b/2)+'" y="'+(t+d/2+fonts*.32)+'" fill="'+(active?'#080e16':'#e2eff7')+'" font-size="'+fonts+'" font-family="monospace" text-anchor="middle">'+a.code+'</text>';
   g+='</g>';
 }
 const length=Math.max(28,Math.min(w*.115,155)),dx=x<672?-1:1,dy=y<=308?-1:1;
 const anchor=x+dx*length;
 const f=w*.0146;
 const estimatedLabelWidth=(row.label.length*.61+1.2)*f;
 const align=dx<0?'end':'start';
 const hub=Math.max(X+(dx<0?estimatedLabelWidth:0)+5,Math.min(anchor,X+w-(dx>0?estimatedLabelWidth:0)-5));
 const ly=Math.max(Y+f,Math.min(Y+h-f,y+dy*length*.81));
 const tagX=dx<0?hub-estimatedLabelWidth:hub;
 g+='<g pointer-events="none"><path d="M'+x+' '+y+' L'+hub+' '+ly+'" fill="none" stroke="#ffbc44" stroke-width="'+f*.095+'"/><circle cx="'+x+'" cy="'+y+'" r="'+f*.18+'" stroke="#101922" fill="#f8b334"/><rect x="'+tagX+'" y="'+(ly-f*.8)+'" width="'+estimatedLabelWidth+'" height="'+f*1.6+'" fill="#080e16" stroke="#f8b334" stroke-width="'+f*.055+'"/><text x="'+(hub+dx*f*.55)+'" y="'+(ly+.33*f)+'" font-family="monospace" font-size="'+f+'" fill="#f8b334" text-anchor="'+align+'">'+row.label.replaceAll('&','&amp;')+'</text></g></svg>';
 $('chart').innerHTML=g;
 $('zoom').setAttribute('aria-pressed',String(zoom));$('zoom').textContent=zoom?'Fit drawing':'Enlarge part';
 if(focus)$('chart').firstElementChild.focus({preventScroll:true});
}
$('zoom').onclick=()=>{zoom=!zoom;draw(findPart(choice))};
$('part').onchange=e=>show(sheet,e.target.value);
function shift(d){const list=items[sheet],i=list.findIndex(v=>v.id===choice);show(sheet,list[(i+d+list.length)%list.length].id)}
$('chart').onclick=e=>{const pick=e.target.closest('[data-id]');if(pick)show(sheet,pick.dataset.id)};
$('chart').onkeydown=e=>{
 if(e.key.startsWith('Arrow')){e.preventDefault();shift(['ArrowRight','ArrowDown'].includes(e.key)?1:-1)}
 if(['Enter',' '].includes(e.key)){e.preventDefault();$('inspect').click()}
};
$('next').onclick=()=>shift(1);$('prev').onclick=()=>shift(-1);
function save(data,type,name){
 const link=document.createElement('a'),url=URL.createObjectURL(new Blob([data],{type}));
 link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
$('vector').onclick=()=>{
 const clone=$('chart').firstElementChild.cloneNode(true);
 clone.removeAttribute('tabindex');clone.querySelectorAll('[data-id]').forEach(g=>{g.removeAttribute('style');g.removeAttribute('data-id')});
 save(new XMLSerializer().serializeToString(clone),'image/svg+xml','Vigilant-R11-'+sheet+'-'+choice+'.svg');
};
$('manifest').onclick=()=>save(['code,station_m,starboard_m,net_liner_m3,working_m3,capacity_t,graphite_t,water_litres,loaded_t',...tanks.map(t=>[t.id,...[(t.a+t.b)/2,(t.x1+t.x2)/2,t.net,.95*t.net,t.cap,t.graphite,t.litres,t.load].map(v=>v.toFixed(6))].join(','))].join('\r\n'),'text/csv','Vigilant-R11-torch-beds.csv');
function readHash(){
 const [page,query]=location.hash.slice(1).split('?');
 if(page!=='plans'&&sheet)return;
 const params=new URLSearchParams(query),tank=params.get('tank'),key=tank?'tankage':params.get('sheet')||'crew';
 zoom=false;show(key,tank||params.get('part'),false);
 if(page==='plans'&&query)requestAnimationFrame(()=>$('plans').scrollIntoView());
}
window.addEventListener('hashchange',readHash);readHash();
})();
