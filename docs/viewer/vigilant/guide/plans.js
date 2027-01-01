// The shell projection uses the approved 96 m exterior at 14 samples per metre.
// Assemblies are measured from the bow plane. Positive X is starboard and Z is up.
'use strict';
(() => {
const $=id=>document.getElementById(id), D=window.R11;
const color={access:'#8ac7e0',crew:'#67decd',support:'#b0adc7',tank:'#72bee9',water:'#a6cbff',plant:'#f4be61',drive:'#79dcbe',heat:'#ff936a',cell:'#bea9e8',buffer:'#d9a6d9',gear:'#92cce7',scoop:'#9de2e5',slot:'#67dbcb',rail:'#f6c16b',beam:'#63dada',em:'#d7a4ff',sensor:'#9bd7ff'};
const n=(v,k=2)=>v.toLocaleString('en-US',{minimumFractionDigits:k,maximumFractionDigits:k});
const sheets={
 crew:['D1 · Crew deck','Follow the lit route between the two cross-aisles. The narrow passages outside beds 3 and 4 allow a second approach from either side. Paired white strokes mark sliding doors.','command'],
 watch:['D1 · Bridge','Bow up. Command (03) faces the bow window from the centreline. Navigation (02) faces aft at the common plot. The Relief bridge occupies the port end of the converter aisle. Park and Adeyemi staff 07 and 08 on alert. Select a numbered seat to take that post.','captain'],
 service:['D2 · Service deck','Midships detail. Follow D2 over the bridge to the galleries or out through the Jeffries tube doors. The lower strip shows D3 above the same stations. The Jeffries tubes sheet follows each run beyond the galleries.','galleryP'],
 tubes:['Jeffries tubes','Bow to the left. Amber identifies the raised forward tubes. Blue marks the lower runs. Broken lines show the walking route on D2. Select a ring to inspect the entrance.','jtbowP'],
 upper:['D3 · Upper deck','The ladders rise from D1 through D2 behind the sled receiver. Follow the broken lines to the mess on the port side or the machine shop to starboard. The two sliding doors separate the forward rooms.','mess'],
 rescue:['D1 · Aft stations','Bow up. Follow the locker galleries past the narrow beds to damage control and the signals office. The lift, transfer trunk and field controls have separate thresholds.','resupplyP'],
 longitudinal:['Long sections','Two port cuts at a common scale. A passes through a fixed gun, B1P, the port relief cabin, the B6 liner and three banks of sleeves. B passes through the plant faces and torch. The outlines include stowed fittings.','breechP'],
 transverse:['Fore sections','Looking forward. C crosses the receiver and the forward pair of beds. D cuts the relief and rescue cabins above the bridge approach. The broken horizontal line marks muzzle height.','coreP'],
 after:['Aft sections','Looking forward. E crosses the lift, rescue bays, locker galleries and stacked heat and pulse equipment. F crosses the jump drive between the two torches.','storeP'],
 battery:['Battery','Both faces projected. Solid circles locate upper twins and dashed circles locate lower twins. Diamonds mark tracking windows. Violet bars mark array faces. Symbols identify centres and do not show clearance.','breechP'],
 magazine:['Magazines','Numbering runs inboard to outboard, then aft. Select a sleeve for its location and depth. Each forward strip has six positions. Each after bank has 36. Each strike bank has 24.','ForwardP31'],
 tankage:['Tankage','Fourteen B liners share 1,200 tonnes of graphite and water. The W pair serves the crew. B6 sits above the bridge and appears separately at right. Select B2P for a cut through the screened bed.','B2P'],
 systems:['Power & drive','Longitudinal buses pass above the centre passage. Follow a cross-tie out to a pair of converters. Each cold line enters a transverse manifold ahead of its torch.','gen1P'],
 heat:['Cooling','The upper pipe carries the return. The primary sits directly below it. The two side elevations between the banks separate the pipes at true height and station.','storeP'],
 access:['Dock & apron','Keel fittings projected from above. The pad symbols show contact footprints. The circular collar has a 1.556 m clear bore. Choose a supply port to inspect it with the cover open.','dock']
};

const items=Object.fromEntries(Object.keys(sheets).map(s=>[s,[]]));
function add(sheet,id,label,box,view,reason,code='',shape='rect'){
 const [name,kind,x1,a,z1,x2,b,z2]=box;
 const entry={id,name,label,kind,x1,x2,a,b,z1,z2,view,reason,code,shape,origin:sheet};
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
 const read=stem=>{
   const box=D.boxes.find(b=>b[0]===stem+' '+side);
   // The forward end of each cabin passage serves the B1 valve station.
   if(stem!=='Crew corridor')return box;
   const corridor=box.slice();corridor[3]=34.95;
   return corridor;
 };
 const part=(sheet,id,name,stem,view,description,code)=>add(sheet,id+side,id==='crew'?name:word+' '+name,read(stem),view,description,code);
 const crew=(id,name,stem,view,desc,code)=>part('crew',id,name,stem,view,desc,code);
 add('crew','station'+side,'Bed B1'+side+' isolation station',['','access',p?-3.96:2.62,31.10,-2.86,p?-2.62:3.96,34.95,-.51],p?'b1Port':'b1Starboard','Follow the cabin passage forward beside the receiver. Read the local isolation panel before working on the forward bed.','');
 crew('cab','cabin','Three berths',p?'berth':'berths',p?'Three bunks and the shared galley serve the staggered watch.':'Three bunks with the medical bay nearby. Leave the aisle clear for a casualty.','3');
 crew('air','life support','Life support','life','Air treatment lies outboard of the sleeping spaces. Preserve the breathable side during isolation.','LS');
 crew('craft','picket support','Picket support','support','Recover both observation craft before a jump or a port approach. Confirm restraint and feed handover.','PK');
 for(const [stem,id] of [['Crew corridor','crew'],['Crossing','cross'],['Plant aisle','plant'],['Aft aisle','aft']]){
   const label={crew:word+' cabin passage',cross:'crossing',plant:'converter aisle',aft:'cooling aisle'}[id];
   const view={crew:p?'flightHall':'watchHall',cross:'junction',plant:p?'engineering':'aftPlant',aft:p?'afterCross':'control'}[id];
   crew(id,label,stem,view,id==='plant'?'Cross here for the forward and aft converter faces. Verify isolation before opening the service route.':'Keep the pressure route clear. A closed leaf can isolate the passage during a casualty.','');
 }
 const l=p?-3.8:1.2;
 add('crew','work'+side,p?'Port EVA room':'Workshop',['','crew',l,62.74,-2.86,l+2.6,70.80,-.30],p?'suits':'workshop',p?'Use the port space to prepare the surface party and inspect equipment before entering the lift.':'Stow loose tools and retain the centre aisle for passage to the after lock.',p?'EVA':'W/S');
 for(let i=1;i<=7;i++){
   const id='B'+i+side, box=read('Bed '+i);
   const t=add('tankage',id,id+' · '+sideName+' bed',box,(id==='B2P'?'liner':i===6?'fuelCrown':'tankage')+'?tank='+id,'Screened graphite pellets and torch water share this bed. Check the scheduled load on each side before balancing trim.',id);
   const net=(t.x2-t.x1-.16)*(t.b-t.a-.16)*(t.z2-t.z1-.16);
   t.net=net;t.cap=net*.95*.999118;
   tanks.push(t);
 }
 add('tankage','W'+side,word+' fresh water',read('Crew water'),'water?tank=W'+side,'Isolated potable supply. The box marks the tank allocation. No part of this volume counts toward the 1,200 t torch order.','W'+side);
 for(const [id,name,stem,view,desc,code] of [
   ['gen1','forward converter','Forward converter','engineering','450 GW plant. Isolate its rod and prove the field down before exchange.','G1'],
   ['gen2','aft converter','After converter','plant','Second pair, each on its own 5.2 kg cartridge. The 15% heel stays under the clamps.','G2'],
   ['feed','cold feed','Cold feed','inlet','Two mirrored feed runs supply the torch inlets. Keep treated water separate from crew water.',''],
   ['torch','torch','Torch pack','stern','The twin propulsion units draw up to 1,200 GW. Combined thrust is 320 MN continuous or 360 MN for a 120 s sprint.','TORCH'],
   ['line','power trunk','Power trunk','transverse','An overhead bus alongside the passage carries the common plant supply.',''],
   ['cap1','forward capacitor','Fore capacitor','pulse','Pulse equipment lies outboard of the forward plant. Stored charge can remain after shutdown.',''],
   ['cap2','aft capacitor','Aft capacitor','pulse','This bank serves transient loads. The generator rating is a sustained bus limit.',''],
   ['shield','shield bus','Shield bus','shield','Check the sled before relying on bow protection. A replacement charge is a separate 14.4 TWh order.','SH']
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
 service('intake'+side,word+' fuel scoop','scoop',dir*10.38,36.57,1.875,.646,-4.463,'scoops','The mouth is 1.875 m wide and 0.646 m high. Both sides share the same 2.5 t/h processing limit.');
 for(const [i,x,s] of [[1,3.05,31.68],[2,11.6,53.8],[3,6.3,75.75]]){
   service('gear'+i+side,word+' landing pad '+i,'gear',dir*x,s,2.1,2.8,-9,'gear','One of three mirrored pairs. Verify apron bearing capacity, extension and individual contact before unloading.',String(i));
 }
}
// The bridge passage runs between the port shutter and B2P.
// The two legs of the port passage share one compartment and service card.
const base=(kind,x1,s1,x2,s2,z1=-2.86,z2=-.51)=>['',kind,x1,s1,z1,x2,s2,z2];
add('crew','approach','Forward spine',base('access',-1,37.17,1,42.14),'sightGlass','From the forward ladders, pass the crew seal and the B7 sight glasses. Turn to port for the bridge.','');
add('crew','turn','Bridge passage · Forward turn',base('access',-5.38,42.14,1,43.40),'spine','Follow the turn to port, then turn aft along the outside of the armour. The port bridge shutter is on the inboard wall.','');
add('crew','dogleg','Bridge passage',base('access',-5.38,43.40,-4.20,49.95),'bridgePass','This 1.18 m passage connects the forward spine to the port converter aisle without entering the Bridge. The 840 mm seal at station 49.95 separates the port and aft approaches. Pass through it single file.','');
add('crew','spine','Transfer spine',base('access',-1,49.95,1,72.07,-2.86,-.22),'seal','The bed isolation aisle runs between the crossings at the converters and the cooling plant. Continue aft through the lift and orbital transfer lock to reach the drive lock.','SPINE');
add('crew','command','Bridge',D.boxes.find(b=>b[0]==='Bridge'),'command','The armoured Bridge combines flight control and combat operations. An 800 mm aisle runs along each side of the raised command chair. Navigation faces the common plot on the starboard side of the after bulkhead. The 7.12 m bow window presents the outside scene from each observer’s position. A repeater on the after bulkhead carries the view astern.','');

add('crew','lift','Boarding lift',D.boxes.find(b=>b[0]==='Service lift'),'lift','Seal both neighbouring passages before descent. The platform moves down to the surface team.','L');
for(const [stem,id,desc] of [['Jump coil','jump','The 100 GW jump field holds 450 c. Check entry, path and exit against every tidal boundary.'],['Cold restart','restart','Keep the emergency starting supply isolated from the routine watch load.']]){
 add('systems',id,id==='jump'?'Jump drive':stem,D.boxes.find(b=>b[0]===stem),id==='jump'?'drive':'restart',desc,id==='jump'?'JUMP':'R');
}
for(const [i,box] of D.boxes.entries())if(box[1]==='cell'){
 const [bank,_,index,side]=box[0].split(' ');
 add('magazine',bank+side+index,bank+' '+side+' · cell '+index,box,'magazine',bank==='Strike'?'Long-range sleeve in one of two 24-round banks. Verify the door and clearance before any launch.':bank==='Forward'?'One of six forward launch positions behind B6.': 'One mixed-load sleeve in a bank of 36. Keep covers seated in the berth and during jump.');
}
service('dock','Orbital docking collar','slot',0,68.61,2.372,2.372,-4.57,'docking','The 1.556 m clear bore matches the scout. The arm approaches from below. Confirm full capture before cycling the outer leaves.','','circle');
service('lift','Boarding lift','slot',0,64.415,1.94,3.05,-2.86,'lift','The car descends to 0.20 m above the apron. Seal the shared aft gate and forward passage before moving.','L');
const cap=tanks.reduce((sum,b)=>sum+b.cap,0);
for(const b of tanks){
 b.load=b.id.startsWith('B6')?50:1100*b.cap/tanks.filter(t=>!t.id.startsWith('B6')).reduce((n,t)=>n+t.cap,0);
 b.graphite=b.load*.51/.999118;
 b.litres=(b.load-b.graphite)*1000/.9982;
}
if(cap<1200||tanks.some(b=>b.cap<b.load)||items.magazine.length!==132)throw Error('Review register geometry');

// Each row retains its measured box in (X, station, Z), even on an elevation.
// Seats use the footprint of the console and seat rails together.
const lookup=(key,id)=>items[key].find(v=>v.id===id);
for(const id of ['turn','dogleg','command'])copyTo('watch',lookup('crew',id));
add('watch','approach','Forward spine',base('access',-1,39.74,1,42.14),'sightGlass','Turn to port at B7, then aft for the port bridge shutter.','');
add('watch','crossing','Forward crossing',base('access',-1,49.95,1,52.26),'seal','The aft Bridge shutter opens on the centreline. Turn to port and pass the converter door for the Relief bridge.','');
function copyTo(sheet,row,attrs={}) {
 const it=Object.assign({},row,attrs);
 if(items[sheet].some(q=>q.id===it.id))throw Error('Duplicate '+sheet+' / '+it.id);
 items[sheet].push(it);
 return it;
}
// Bearings from the bow rotate opposite to the plan’s (S, −X) axes.
const bridgeLayout={
 pilot:     {x: 2.23,s:46.98,bearing: 10,panel:.96,lift:.04},
 navigation:{x: 2.46,s:48.47,bearing:180,panel:1.0576},
 captain:   {x:    0,s:48.04,bearing:  0,panel:1.0576,lift:.045,step:.28},
 systems:   {x:-3.26,s:46.75,bearing:-16,panel:.96,lift:-.04},
 sensor:    {x:-2.23,s:46.98,bearing:-10,panel:.96,lift:.04},
 operations:{x: 3.26,s:46.75,bearing: 16,panel:.96,lift:-.04}
};
function watchStation(id,num,label,help,view){
 const {x,s,bearing,panel,lift=0,step=0}=bridgeLayout[id];
 const yaw=-bearing,a=yaw*Math.PI/180;
 const xs=[],ss=[];
 function include(width,fore,aft){
   for(const dx of [-width/2,width/2])for(const ds of [fore,aft]){
     xs.push(x+dx*Math.cos(a)-ds*Math.sin(a));
     ss.push(s+ds*Math.cos(a)+dx*Math.sin(a));
   }
 }
 include(panel,-.951,-.335);
 include(.668,-.349,.349);
 // The command platform is drawn separately from the seat and desk.
 const aboveDeck=step+lift+(id==='captain'?1.459:1.3455);
 const box=base('crew',Math.min(...xs),Math.min(...ss),Math.max(...xs),Math.max(...ss),-2.86,-2.86+aboveDeck);
 const row=add('watch',id,num+' · '+label,box,view+'?seat='+id,help,num,'seat');
 row.seat={x,s,yaw,step,panel,lift};
}
for(const side of ['P','S']){
 const p=side==='P',d=p?-1:1,word=p?'Port':'Starboard',cabin=p?'berth':'berths';
 const sideBox=(l,a,r,b,kind='crew',z1,z2)=>base(kind,p?-r:l,a,p?-l:r,b,z1,z2);
 const fitted=(name)=>D.boxes.find(b=>b[0]===name+' '+side);
 const room=(sheet,id,title,box,view,why,tag)=>add(sheet,id+side,title,box,view,why,tag);
 room('crew','bypass',word+' bypass',sideBox(8.46,52.26,9.52,61.16,'access'),'bypass'+side,'Pass between beds 3 and 4 and the after converter with a repair pack. Each end has its own seal. Allow one person at a time between the handrails.','');
 room('crew','resupply',p?'Repair lockers':'Ship stores',sideBox(7.05,62.74,8.41,71.30,'access'),'resupply'+side,'Enter from the after cross-aisle. The narrow bed lies inboard. The racks serve '+(p?'the repair party at the port control post.':'the watch in the signals office.'),'');
 room('crew','post',p?'Damage control':'Signals office',sideBox(6.60,71.30,9.32,76.65),p?'dcport':'relayS',p?'Compare the after report with the converter watch before reopening a sealed run. The port locker gallery is the way back to the crossing.':'Check the picket feed against the local picture. Report loss of a link to the bridge before switching sources.',p?'DC':'COM');
 room('crew','out',p?'Relief bridge':'Casualty station',p?D.boxes.find(b=>b[0]==='Relief bridge'):sideBox(12.79,49.95,14.58,52.26),p?'backuphelm':'trauma',p?'Two stations provide helm, thrust, navigation, communications and local defence. Long-range release remains on the Bridge.':'Receive a casualty at the starboard end of the converter aisle. The medical bay is farther forward beside the starboard bunks.',p?'':'✚');
 room('systems','pulse',word+' pulse store',fitted('Pulse store'),'pulse','Four induction drums sit under the temperature lift. A cold converter does not prove that the pulse bank has discharged.','PS');
 room('systems','tie',word+' cross-tie',fitted('Rail tie'),'plant','This transverse run crosses the plant aisle overhead. Check the state of the adjacent bus before connecting either side.','');
 room('systems','inlet',word+' torch inlet',fitted('Torch inlet'),'inlet','Two metering valves sit on the transverse manifold between the cold feed and the first torch ring.','');
 room('systems','field',word+' field service',fitted('Field service'),'drive','Access to the field plant lies aft of the pressure deck. The jump coil sits between the two service racks.','');
 for(const id of ['station','cab','air','crew','cross','out','plant'])copyTo('watch',lookup('crew',id+side));
 copyTo('watch',lookup('tankage','W'+side));
 for(const [i,[id,label,help]] of (p?[
   ['pilot','Helm','Hold the assigned station. A clear range report from the pickets leaves the helm responsible for the scout’s flight path.'],
   ['navigation','Navigation','Carry the pre-jump velocity through transition. Budget braking before committing to the jump.'],
   ['captain','Command','Confirm identity and the scout’s separation. The guarded HOLD / RELEASE control governs long-range authority. Each engagement needs separate clearance.']
 ]:[
   ['systems','Engineering','Read the four converter states and the heat stores before accepting a request for full thrust.'],
   ['sensor','Sensors','Resolve disagreements between the two pickets and the twelve independent tracking windows.'],
   ['operations','Defence','Compare the line of fire with the scout’s track. A picket can restore sight past a friendly hull. It cannot clear that line.']
 ]).entries()){
   const num='0'+(1+i+(p?0:3));
   watchStation(id,num,label,help,p?'command':'watch');
 }
 room('watch','bunk',p?'Berths 01–03':'Berths 04–06',sideBox(6.5485,35.418,7.5635,37.644,'crew',-2.799,-.18),cabin,'Three racks share a ladder. Closing the screen preserves emergency and spoken-call channels. The bottom shutter is down in the inspection view.',p?'1–3':'4–6').view+='?open=privacy'+(p?'1':'4');
 room('watch','wash',word+' cabin ensuite',sideBox(4.053,35.326,5.353,37.24,'water',-2.86,-.30),(p?'wash':'washS')+'?open=wash'+side,'The basin, vacuum head and overhead shower share a small enclosure. The sliding screen opens toward the bunk ladder.','');
 room('watch','fit',p?'Galley':'Medical bay',p?sideBox(6.10,37.702,7.535,39.584,'crew',-2.86,-.51):sideBox(6.40,37.71,7.49,39.67,'crew',-2.86,-.83),p?'galley':'medical',p?'Two stools and a short worktop serve a watch pair at a time. The drinking supply comes from the outboard potable liner.':'The autodoctor’s scanner rides the outboard rail. Keep the cabin aisle clear between the treatment couch and the shared junction.','');
 for(const id of ['work','resupply','post'])copyTo('rescue',lookup('crew',id+side));
 copyTo('rescue',lookup('tankage','B5'+side));
 room('rescue','gear',p?'Suits 01–06':'Repair bench',p?sideBox(2.97,62.97,3.73,67.72):sideBox(2.93,63.066,3.73,68.556),p?'suits':'workshop',p?'Disconnect the numbered suit at its purge line. Keep the route to the crossing clear for the next pair.':'Two crawlers occupy the forward worktop. Inspect wheels and seals here before returning them to station.','');
 room('rescue','stock',p?'Breathing bottles':'Fabricator',p?sideBox(3.02,67.851,3.72,70.007):sideBox(2.70,68.70,3.75,70.24),p?'rescuePacks':'workshop',p?'Four local bottles stand just forward of the survival locker. The six packs remain together at the end of the bay.':'Clamp small parts on the bed and secure the travelling head before departure. Precision jump optics remain yard items.','');
 room('battery','yoke',word+' fixed bore',sideBox(5.42,0,6.38,27.28,'rail',-.48,.48),'yoke','The bow line is fixed at 5.90 m off centre. The supporting structure runs aft to the breech. This line marks the axis.','').axis=true;
 room('battery','breech',word+' breech',sideBox(4.45,27.30,7.35,30.55,'rail',-1.48,1.48),'breech','The breech ends just forward of B1'+side+'. Its support is separate from the shield sled’s centreline receiver.','');
 function point(id,title,kind,x,s,z,view,reason,r){
   room('battery',id,title,sideBox(x-r,s-r,x+r,s+r,kind,z,z),view,reason,id).datum=true;
 }
 // Pivot coordinates from the grouped mount transforms, with an index per side.
 for(const [code,x,s,z] of [['B1',13.19,43.39,4.990],['B2',13.87,51.83,4.869],['B3',13,61.84,4.994],['B4',6.76,32.44,-4.871],['B5',6.95,50.71,-5.001],['B6',12.754,79.63,-5.035],['R1',5.90,36.27,6.148],['R2',9.83,65.38,-5.237]]){
    const rail=code.startsWith('R');
    point(code,code+side+' · '+(z>0?'upper':'lower')+' twin '+(rail?'rail':'beam'),rail?'rail':'beam',x,s,z,rail?'railtrain':'beamguard',(p?'Port':'Starboard')+' training pivot. '+(rail?'The rail pair turns on a low pedestal.':'Two emitters share one pedestal.')+' The tracker windows remain independent of the moving mount.',rail?1.64:1.35);
 }
 for(const [i,[name,x,s,z]] of [['Fore',12.156,15.88,2.047],['Waist',18.230,53.168,-1.421],['Quarter',19.734,58.965,1.419]].entries()){
   point('E'+(i+1),word+' '+name.toLowerCase()+' EM array','em',x,s,z,'emfaces','Face reference on the shoulder. Six flush panels share the 110 GW allocation for electronic countermeasures.',1.15);
 }
 for(const [i,[name,x,s,z]] of [['Fore',5.9,0,-1.058],['Outboard',22,69.518,-.087],['Quarter',22,71.202,-.087],['Aft',1.182,90.539,1.012],['Upper',4.683,75.113,4.183],['Lower',7.481,46.124,-4.130]].entries()){
   point('T'+(i+1),word+' '+name.toLowerCase()+' tracker','sensor',x,s,z,'tracker','A fixed tracking window feeds the bridge independently of the twin mounts. Compare its line of sight with the remote picket picture.',.79);
 }
}
add('battery','receiver','Hammerfall receiver',base('buffer',-2.49,26.83,2.49,36.92,-1.49,2.23),'receiver','The centreline receiver sits between the B1 isolation stations. The shield projector moves forward, leaving the bow exposed until a sound sled is recovered.','');
add('battery','sled','Hammerfall sled',base('buffer',-2.25,.96,2.25,26.75,-1.315,2.132),'hammerfall','The 4.50 m sled travels between the bores. A spent projector needs inspection and 14.4 TWh of charging.','');
// The local pair use the same seat identifiers as the exported model.
for(const [role,num,x,label,help] of [
 ['Helm','07',-13.635,'Relief helm','Park takes this seat on alert. Cross-check the inertial reference and report the transfer of steering and thrust over the command net.'],
 ['Defence','08',-14.795,'Relief defence','Adeyemi takes this seat on alert. Maintain local tracks and direct close defence. Long-range release is unavailable here.']
]){
 const row=add('watch','relief'+role,num+' · '+label,base('crew',x-.5675,49.95,x+.5675,51.352,-2.86,-.8765),'backuphelm?seat=battle'+role,help,num,'seat');
 row.seat={x,s:50.97,yaw:0,step:0};
}
add('watch','fore','Crew seal',base('access',-.575,39.93,.575,40.07,-2.86,-.73),'junction?open=fore','The crew seal isolates the cabins and ladder wells from the bridge approach at station 40.','');
add('watch','junction','Crew junction',base('access',-1,37.17,1,39.74),'junction','Both cabin passages converge here. The single seal to the spine is just aft of the junction.','');
copyTo('rescue',lookup('access','lift'));
copyTo('rescue',lookup('access','dock'));
add('rescue','drivewatch','Drive lock',base('access',-1,70.42,1,72.07),'drivewatch','Check the field panel aft of the last pressure seal. Close the orbital route before committing to jump.','');
// D3 crosses behind the receiver. Its trunks open onto the two D1 crossings.
function upper(id,label,x1,a,x2,b,view,desc,kind='crew'){
 return add('upper',id,label,base(kind,x1,a,x2,b,1.57,3.82),view,desc);
}
upper('reliefBerths','D3 · Port relief cabin',-8.19,40.72,-1,43.38,'reliefBerths','Berths 07 and 08, cabin ensuite 3, two suits and the port raft.');
upper('dryStore','D3 · Starboard rescue cabin',1,40.72,8.19,43.38,'dryStore','Berths 09 and 10, survival gear, dry stores and a casualty restraint. The starboard raft lies above the aisle.');
upper('companion','D3 · Upper landing',-2.68,37.18,2.68,39.76,'companion','Both ladders rise from the forward junction. Turn aft of the trunk to cross into the mess or the shop. Keep the landing clear of stock.','access');
upper('mess','D3 · Mess',-7.68,35.45,-2.68,39.76,'mess','Five places surround the table. Magnetic pieces hold the game in position during a change of thrust. A pantry backs onto the sports room. The small galley below serves the working watch.');
upper('exercise','D3 · Library and exercise',-7.68,31.14,-2.68,35.45,'exercise','The cycle sits against the port wall. A crewmember can use the forward desk without blocking the passage to the mess.');
upper('fabrication','D3 · Fabrication shop',2.68,35.45,7.68,39.76,'fabrication','Load stock from the after lockers. Print the blank at the forward wall and finish the mating surfaces at the outboard lathe. Carry the cleaned part forward for fitting.');
upper('droneline','D3 · Crawler assembly',2.68,31.14,7.68,35.45,'droneline','Inboard bins feed the D8 chassis, drive and link jigs from left to right. Test the assembled unit at the outboard stand before sending it below.');
for(const side of ['P','S']){
 const p=side==='P',x=p?-1.8:1.8,word=p?'Port':'Starboard';
 const trunk=add('upper','ladder'+side,word+' ladder',base('access',x-.48,37.32,x+.48,38.42,-2.86,1.57),'upperForward','Nineteen rungs link the three decks. From the D1 crossing it is 2.55 m to D2, then another 1.88 m to D3. Both routes are aft of the receiver.','');
 copyTo('watch',trunk);
 const id=p?'rec':'shop',X=p?-4.25:4.25;
 const door=add('upper',id+'Door',p?'Recreation door':'Assembly door',base('access',X-.57,35.38,X+.57,35.52,1.57,3.7),(p?'mess':'fabrication')+'?open='+id,'Clear width 1.14 m. The twin leaves retract into the wall between the forward and after rooms.','','gate');
 door.normal='s';
}
// Equipment dimensions give its footprint. Machinery relief and tier heights
// are visible in the attached inspection views.
for(const [id,label,x,s,w,l,desc] of [
 ['quiet','Listening desk',-5.644,31.62,2.863,.754,'The desk faces the forward wall. Take a headset here to hear a recording without disturbing a crewmate on the cycle.'],
 ['board','Magnetic board',-6.318,37.928,1.06,1.729,'Close the lid over the unfinished game to serve the next three meals. The pieces hold their places between watches.'],
 ['pantry','Pantry',-6.331,35.854,2.556,.708,'Two hot lockers hold meals sent from the galley below. The third locker holds tea. Return the cups to D1 for washing.'],
 ['library','Library',-3.091,32.593,.618,2.322,'Audio letters share the cartridge shelves with refreshers and printed service cards. The paper cards are useful when a local display fails.'],
 ['printer','Deposition table',6.036,36.009,2.232,.942,'The travelling head lays down the blank. Leave enough stock for a final pass at the outboard machine bench.'],
 ['lathe','Machine bench',7.078,37.808,.964,2.2,'Turn short pins and valve stems here. The tray below the spindle catches metal chips before they can reach the assembly jigs.'],
 ['materials','Stock drawers',5.862,39.404,3.416,.537,'Recovered metal, billet, polymer and filters occupy four separate stacks. Check the lot before cutting a pressure fitting.'],
 ['chassis','D8 assembly jigs',5.62,31.761,3.551,1.008,'Three fixtures take the crawler frame, track drive and communications link in order. Check width against the end stops.'],
 ['droneTest','Acceptance rollers',7.099,33.692,.939,1.935,'The test frame stays on the stand. Check both tracks under braking before sending a finished crawler to the D1 repair bay.'],
 ['parts','Electronics bins',3.062,32.889,.566,3.026,'The shop makes the frame. Cameras, drive units and controllers still come from the finite supply carried aboard.']
]){
 const row=add('upper',id,label,base('crew',x-w/2,s-l/2,x+w/2,s+l/2,1.57,1.57),id,desc);
 row.fixture=true;
}
// D2 and D3 use identical station coordinates. The lower strip is the D3
// through passage, shifted down on paper so both deck plans share a scale.
function passage(id,label,x1,a,x2,b,view,desc,high=false){
 const box=base('access',x1,a,x2,b,high?1.57:-.31,high?3.82:1.41);
 const row=add('service',id,label,box,view,desc);
 if(high)row.strip=true;
 return row;
}
passage('serviceFore','D2 · Service landing',-2.68,37.18,2.68,39.76,'serviceFore','Both forward ladders stop here. Leave space to turn aft onto the low service deck.');
passage('serviceDeck','D2 · Inspection passage',-1,39.76,1,72,'serviceRun','Four galleries open off the 1.72 m passage above the bridge. Eight pressure doors give access to the Jeffries tubes. At the forward landing three steps take the rail tubes above the cabin passages.');
passage('galleryP','D2 · Port feed gallery',-8.36,50.06,-1,52.15,'galleryP','Five pairs of feed valves line the forward wall between beds 2 and 3. Hold the rail opposite the valves while taking a reading.');
passage('galleryS','D2 · Starboard feed gallery',1,50.06,8.36,52.15,'galleryS','Follow the starboard gallery to check the plant taps. The bed valves are accessible from here without descending to the converter aisle.');
passage('airPlant','D2 · Air recirculation',-8.36,61.19,-1,62.58,'airPlant','Five pairs of recirculation cylinders fit between beds 4 and 5. The port unit can be serviced while the starboard plant recovers water.');
passage('reclaim','D2 · Water recovery',1,61.19,8.36,62.58,'reclaim','Waste treatment is on the opposite side from the air plant. Access is from the service passage just forward of the last pair of beds.');
for(const id of ['ladderP','ladderS'])copyTo('service',lookup('upper',id),{view:'serviceFore'});
copyTo('service',lookup('upper','companion'),{view:'upperForward',strip:true});
passage('topside','D3 · Magazine gangway',-1,39.76,1,62.66,'topside','The relief and rescue cabins open off this walk before the beds and launch banks. Stay on the centreline to reach the strike watch and the after ladder.',true);
passage('strikeWatch','D3 · Strike watch',-1,62.66,1,72,'strikeWatch','The deeper strike sleeves flank the last stretch of passage. The after ladder returns to the drive lock below.',true);
const aftTrunk=add('service','ladderA','After ladder',base('access',-.48,70.69,.48,71.79,-2.86,1.57),'aftLadder','The single after trunk links the D1 drive lock, D2 service passage and the D3 strike watch. Forward there are two separate ladders.');
copyTo('service',aftTrunk,{id:'ladderTop',strip:true,view:'upperdeck',label:'D3 · After descent'});
copyTo('rescue',aftTrunk);
for(const id of ['ladderP','ladderS','ladderA'])copyTo('crew',lookup('service',id));
// Register true intersections only. The same tank can occur in two different cuts.
const panels={
 longitudinal:[[-5.6,'A   /   5.60 m PORT'],[-11,'B   /   11.00 m PORT']],
 transverse:[[33,'C   /   STATION 33'],[43,'D   /   STATION 43']],
 after:[[65,'E   /   STATION 65'],[73,'F   /   STATION 73']]
};
for(const [key,pair] of Object.entries(panels)){
 const long=key==='longitudinal';
 const pool=['crew','systems','heat','magazine','tankage','battery','upper'].flatMap(t=>items[t])
  .filter(row=>!row.datum&&!row.fixture&&row.shape!=='gate'&&!['sled','lift','spine','receiver'].includes(row.id));
 for(const side of ['P','S']){
   for(const [id,stem,label,view,reason,kind] of [
     ['core','Sensor fusion',side==='P'?'Cognitive core':'Sensor fusion',side==='P'?'core':'transverse',side==='P'?'The port rack sits above B1P and below the low rail mount. A separate processor to starboard handles sensor traffic.':'The starboard processor merges data from the hull and remote pickets. The port core remains the only live ship intelligence.','crew'],
     ['stores','Mission stores','Mission stores','longitudinal','Shallow overhead cassettes above the cabin hold sealed mission supplies.','support'],
     ['rail','Rail stores','Rail stores','transverse','The narrow row of stores lies over the forward beds and aft of the breech bridge. The forward tube gives access to the rail fittings.','buffer']
   ]){
     const [name,,l,fore,z1,r,b,z2]=D.boxes.find(b=>b[0]===stem+' '+side);
     // Keep the breech bridge and its inboard approach clear.
     const a=id==='stores'?fore:32.38;
     const x1=id!=='rail'&&side==='S'?4.03:l,x2=id!=='rail'&&side==='P'?-4.03:r;
     pool.push({name,kind,id:id+side,x1,a,z1,x2,b,z2,label,view,reason,code:''});
   }
 }
 pool.push(...items.service.filter(e=>!e.id.startsWith('ladder')&&e.id!=='companion'));
 if(!long){
   pool.push(lookup('battery','receiver'),lookup('crew','spine'),lookup('crew','lift'));
 }
 for(const [i,[plane]] of pair.entries()){
   const selected=pool.filter(e=>long?e.x1<plane&&e.x2>plane:e.a<plane&&e.b>plane);
   selected.sort((a,b)=>long?a.a-b.a:a.x1-b.x1||b.z2-a.z2);
   for(const row of selected){
     copyTo(key,row,{panel:i,id:lookup(key,row.id)?row.id+i:row.id,label:pair[i][1][0]+' · '+row.label});
   }
 }
}
// Sliding leaves. Width is measured at the opening and depth across the jamb.
function gate(id,title,X,S,width,normal,view){
 const w=normal==='x'?.14:width,d=normal==='x'?width:.14;
 const row=add('crew',id.replace('Door','')+'Door',title,base('access',X-w/2,S-d/2,X+w/2,S+d/2,-2.86,-.726),view+'?open='+id.replace('Door',''),'Threshold width '+n(width,3)+' m. Stand clear of the sill. The inspection view shows this opening from inside.','','gate');
 row.normal=normal;
 if((S<=40&&id!=='fore')||/^(watch|plant|alcove|passageP)/.test(id))copyTo('watch',row);
 if(S>61.2&&Math.abs(X)<9.5)copyTo('rescue',row);
}
for(const s of ['P','S']){
 const p=s==='P',d=p?-1:1;
 const side=p?'Port':'Starboard';
 for(const [key,label,x,a,approach] of [
   ['bow','rail',2.68,39.05,'Take three steps up from the landing and follow the inboard tube over the '+side.toLowerCase()+' cabin passage. The crossover at station 31.71 leads to the outer run.'],
   ['waist','array',8.36,51.47,'Pass the feed taps and go outboard for the converter service run. It turns aft to meet the heat plant.'],
   ['wing','torch',8.324,62,'Raise the overhead shutter and continue outboard from the after gallery to reach the heat exchanger, wing trackers and torch.'],
   ['keel','field',7.74,62.53,'Raise the separate field shutter and turn aft beside the outboard door to follow the field plant to the starter and the stern.']
 ]){
   const id='jt'+key+s,through=key==='keel',half=through?.54:.067,depth=through?.067:.54,floor=key==='bow'?.16:-.31;
   const box=base('access',x*d-half,a-depth,x*d+half,a+depth,floor,floor+1.16);
   const door=add('service',id,side+' '+label+' tube',box,id,approach+' Press I to open the Jeffries tube.','','gate');
   door.normal=through?'s':'x';
   copyTo('tubes',door);
 }
 gate('watch'+s,p?'Bridge port shutter':'Bridge aft shutter',p?-3.90:0,p?45.35:49.70,1.20,p?'x':'s',p?'bridgePass':'command');
 gate('cabin'+s,side+' cabin door',d*3.96,38.56,1.12,'x',p?'berth':'berths');
 gate('wash'+s+'Door',side+' cabin ensuite screen',d*5.329,36.276,.847,'x',p?'berth':'berths');
 gate('plant'+s,side+' plant door',d*1.25,51.105,1.25,'x','seal');
 gate('alcove'+s,p?'Relief bridge door':'Casualty station door',d*12.79,51.105,1.05,'x',p?'backuphelm':'trauma');
 gate('north'+s,side+' bypass forward',d*8.99,52.01,.90,'s','bypass'+s);
 gate('south'+s,side+' bypass aft',d*8.99,61.32,.90,'s','bypass'+s);
 gate('aft'+s,side+' after crossing',d*1.25,61.95,1.09,'x',p?'afterCross':'control');
 gate('work'+s,p?'EVA room door':'Workshop door',d*2.4,62.74,1.1,'s',p?'suits':'workshop');
 gate('annex'+s,side+' gallery door',d*7.73,62.74,.94,'s','resupply'+s);
 gate('office'+s,p?'Damage control door':'Signals office door',d*7.73,71.30,.94,'s',p?'dcport':'relayS');
}
gate('passageP','Bridge passage seal',-4.72,49.95,.84,'s','bridgePass');
for(const [id,title,s,w,view] of [
 ['fore','Crew seal',40,1.15,'junction'],['splitFore','Spine forward seal',52.76,1.14,'seal'],
 ['splitAft','Spine after seal',60.66,1.14,'afterCross'],['liftIn','Boarding lift door',62.74,1.11,'ride'],
 ['liftAft','Transfer door',66.07,1.11,'ride'],['dockIn','Drive lock door',70.42,1.11,'drivewatch']
])gate(id,title,0,s,w,'s',view);

// Exterior envelopes, stowed, in metres. Sampled at 25 mm from the flight mesh.
// Positive keys are stations, negative keys are port offsets.
const shell={
 '33':'M-17.19,-0.21 -16.64,-0.52 -15.56,-0.77 -15.49,-1.24 -14.84,-2.35 -14.14,-3.25 -14.09,-3.53 -13.64,-4.1 -13.56,-4.14 -13.44,-4 -10.34,-4 -10.09,-4.22 -9.11,-4.27 -7.79,-5.04 -6.94,-5.09 -6.91,-6.41 -6.81,-6.52 -6.26,-6.52 -6.14,-6.37 -6.11,-5.09 -5.69,-5.07 -5.64,-6.41 -5.54,-6.52 -4.99,-6.52 -4.89,-6.41 -4.86,-5.05 -4.01,-5.04 -3.36,-4.79 -2.71,-4.27 -2.56,-3.97 -2.54,-1.32 -2.46,-1.54 -1.71,-2.27 1.71,-2.27 2.46,-1.54 2.54,-1.32 2.56,-3.97 2.71,-4.27 4.01,-5.04 4.86,-5.09 4.89,-6.41 4.99,-6.52 5.54,-6.52 5.64,-6.41 5.69,-5.09 6.11,-5.07 6.14,-6.37 6.26,-6.52 6.81,-6.52 6.91,-6.41 6.94,-5.05 7.79,-5.04 8.44,-4.79 9.11,-4.27 10.09,-4.22 10.34,-4 13.44,-4 13.56,-4.14 13.64,-4.1 14.09,-3.53 14.14,-3.25 14.84,-2.35 15.49,-1.24 15.56,-0.77 16.64,-0.52 17.19,-0.21 17.19,0.26 16.64,0.57 15.56,0.77 15.54,1.15 14.29,2.2 11.61,4 10.16,4 9.96,4.23 9.66,4.35 9.54,5.05 9.31,5.24 9.01,5.24 8.99,4.91 8.81,5.04 7.31,5.04 7.14,4.91 7.11,5.24 6.81,5.24 6.59,5.07 6.46,4.35 6.16,4.23 5.96,4 4.79,4.09 4.76,4 4.26,4 4.24,4.15 4.14,4.14 4.11,3.13 3.86,3.13 3.84,4.16 2.26,4.16 2.24,3.13 1.99,3.13 1.94,4.15 1.86,4.15 1.84,4 -1.84,4 -1.86,4.15 -1.94,4.15 -1.99,3.13 -2.24,3.13 -2.26,4.16 -3.84,4.16 -3.86,3.13 -4.11,3.13 -4.14,4.14 -4.24,4.15 -4.26,4 -5.29,4.09 -5.31,4 -5.96,4 -6.16,4.23 -6.46,4.35 -6.59,5.07 -6.81,5.24 -7.11,5.24 -7.14,4.91 -7.31,5.04 -8.81,5.04 -8.99,4.91 -9.01,5.24 -9.31,5.24 -9.54,5.05 -9.66,4.35 -9.96,4.23 -10.16,4 -11.61,4 -14.29,2.2 -15.54,1.15 -15.56,0.77 -16.64,0.57 -17.19,0.26Z',
 '43':'M-18.89,-0.3 -18.44,-0.67 -17.36,-0.97 -16.59,-2.31 -15.86,-3.23 -15.59,-3.7 -15.54,-4.06 -15.34,-4.29 -15.01,-4.41 -14.94,-4.51 -14.79,-5.24 -14.44,-5.41 -14.24,-5.4 -14.19,-4.99 -14.01,-4.99 -13.94,-5.18 -13.76,-5.29 -13.51,-5.23 -13.39,-4.99 -13.01,-4.99 -12.86,-5.24 -12.69,-5.3 -12.46,-5.2 -12.36,-4.99 -12.19,-4.99 -12.14,-5.4 -11.81,-5.4 -11.56,-5.17 -11.44,-4.51 -11.36,-4.41 -11.04,-4.28 -10.81,-4.04 -10.11,-4 -8.96,-4.04 -8.76,-4.37 -8.74,-4.61 -8.29,-4.69 -6.16,-4.64 -1.54,-4.69 -1.09,-4.6 -1.06,-4.34 -0.89,-4.04 -0.74,-4.12 0.74,-4.12 0.89,-4.04 1.06,-4.34 1.09,-4.6 1.54,-4.69 3.69,-4.64 8.29,-4.69 8.74,-4.61 8.76,-4.37 8.96,-4.04 10.11,-4 10.81,-4.04 11.04,-4.28 11.36,-4.41 11.44,-4.51 11.56,-5.17 11.81,-5.4 12.14,-5.4 12.19,-4.99 12.36,-4.99 12.46,-5.2 12.69,-5.3 12.86,-5.24 13.01,-4.99 13.39,-4.99 13.46,-5.18 13.64,-5.29 13.89,-5.23 14.01,-4.99 14.19,-4.99 14.24,-5.4 14.56,-5.4 14.79,-5.24 14.94,-4.51 15.01,-4.41 15.34,-4.29 15.54,-4.06 15.59,-3.7 15.86,-3.23 16.59,-2.31 17.36,-0.97 18.44,-0.67 18.89,-0.3 18.89,0.37 18.34,0.78 17.34,1 15.94,2.09 15.81,2.12 15.64,2.34 12.79,4.03 12.74,3.98 12.66,4.06 12.01,4.06 11.99,4.14 11.74,4.25 11.59,4.47 9.16,4.47 9.01,4.25 8.74,4.06 7.39,4.06 7.31,4.13 7.19,4.06 7.16,4.12 5.84,4.12 5.81,4.06 5.64,4.13 5.61,4.06 5.31,4.06 5.29,4.14 5.09,4.14 5.06,4.06 4.31,4.06 4.24,4.29 3.76,4.3 3.71,4.44 3.26,4.48 0.11,4.5 -0.06,4.44 -0.11,4.5 -2.66,4.5 -2.71,4.44 -3.71,4.44 -3.76,4.3 -4.26,4.28 -4.31,4.06 -5.06,4.06 -5.09,4.14 -5.29,4.14 -5.31,4.06 -5.61,4.06 -5.69,4.13 -5.81,4.06 -5.84,4.12 -7.16,4.12 -7.19,4.06 -7.36,4.13 -7.39,4.06 -8.74,4.06 -9.01,4.25 -9.16,4.47 -11.59,4.47 -11.74,4.25 -11.99,4.14 -12.01,4.06 -12.66,4.06 -12.74,3.98 -12.79,4.03 -15.64,2.34 -15.81,2.12 -15.94,2.09 -17.34,1 -18.34,0.78 -18.89,0.37Z',
 '65':'M-21.41,-0.62 -19.89,-2.1 -19.81,-2.08 -19.69,-2.26 -17.14,-4.11 -17.09,-4 -17.06,-4.06 -7.29,-4.04 -7.26,-4.15 -7.09,-4.24 -7.06,-4.48 -6.79,-4.57 -5.54,-4.57 -5.51,-4.51 -5.41,-4.57 -4.16,-4.57 -4.14,-4.51 -4.04,-4.57 -2.79,-4.57 -2.76,-4.51 -2.69,-4.57 -1.41,-4.57 -1.14,-4.46 -1.11,-4.23 -0.96,-4.16 -0.94,-4.04 -0.74,-4.12 0.74,-4.12 0.94,-4.04 0.96,-4.16 1.11,-4.23 1.14,-4.46 1.41,-4.57 2.69,-4.57 2.71,-4.51 2.79,-4.57 4.04,-4.57 4.09,-4.51 4.16,-4.57 5.41,-4.57 5.46,-4.51 5.54,-4.57 6.79,-4.57 7.06,-4.48 7.09,-4.24 7.24,-4.17 7.29,-4.04 17.06,-4.06 17.09,-4 17.14,-4.11 19.69,-2.26 19.81,-2.08 19.89,-2.1 21.41,-0.62 21.41,0.61 18.74,1.96 13.44,4.1 13.36,3.99 13.29,4.06 11.54,4.06 11.36,4.34 10.89,4.49 10.86,4.62 10.79,4.62 10.76,5.04 10.61,5.54 10.31,5.76 9.89,5.76 9.84,5.56 9.59,5.66 8.79,5.66 8.66,5.56 8.39,5.56 8.29,5.66 7.49,5.66 7.36,5.56 7.21,5.56 7.19,5.76 6.74,5.76 6.46,5.55 6.26,4.62 6.11,4.46 5.69,4.33 5.51,4.06 5.31,4.06 5.29,4.14 4.79,4.14 4.41,4 4.21,4.22 3.24,4.28 3.06,4.22 2.76,4.28 2.74,4.4 2.54,4.45 -1.09,4.49 -2.54,4.45 -2.74,4.4 -2.76,4.28 -3.06,4.22 -3.89,4.28 -3.91,4.22 -4.24,4.21 -4.29,4.06 -4.49,4 -4.56,4.1 -4.79,4.14 -5.29,4.14 -5.31,4.06 -5.51,4.06 -5.69,4.33 -6.16,4.49 -6.26,4.62 -6.46,5.55 -6.74,5.76 -7.19,5.76 -7.21,5.56 -7.36,5.56 -7.49,5.66 -8.29,5.66 -8.39,5.56 -8.66,5.56 -8.79,5.66 -9.59,5.66 -9.84,5.56 -9.89,5.76 -10.14,5.78 -10.34,5.75 -10.61,5.54 -10.76,5.04 -10.79,4.62 -10.86,4.62 -10.89,4.49 -11.36,4.34 -11.54,4.06 -13.29,4.06 -13.36,3.99 -13.44,4.1 -18.74,1.96 -21.41,0.61Z',
 '73':'M-21.59,-0.43 -19.89,-2.12 -18.41,-3.18 -16.89,-4.71 -16.81,-4.93 -16.34,-5.38 -15.64,-5.31 -15.39,-5.33 -15.36,-5.4 -12.74,-5.44 -9.96,-5.4 -9.94,-5.33 -9.36,-5.29 -9.34,-5.22 -9.26,-5.27 -8.54,-4.04 -6.84,-4.04 -6.79,-4.13 -2.81,-4.13 -2.79,-4.04 -2.66,-4.13 -0.06,-4.13 -0.04,-4 0.04,-4 0.06,-4.13 2.66,-4.13 2.71,-4.04 2.79,-4.04 2.81,-4.13 6.79,-4.13 6.84,-4.04 8.54,-4.04 9.26,-5.27 9.34,-5.22 9.36,-5.29 9.94,-5.33 9.96,-5.4 12.74,-5.44 15.36,-5.4 15.39,-5.33 15.94,-5.31 16.16,-5.32 16.26,-5.41 16.81,-4.93 16.89,-4.71 18.41,-3.18 19.89,-2.12 21.59,-0.43 21.59,0.43 21.54,0.51 19.04,1.55 18.66,1.64 18.61,1.77 17.46,2.1 16.66,3.37 16.34,4.06 16.26,4.01 16.24,4.08 11.91,4.08 11.81,4.15 11.76,3.13 11.74,4.12 11.66,4.19 9.76,4.2 9.66,4.12 9.64,3.13 9.59,4.15 9.49,4.08 9.11,4.08 9.06,4 8.99,4.04 8.74,3.65 4.49,3.65 4.46,3.79 3.71,3.87 3.69,3.79 2.61,3.79 2.54,3.65 2.51,3.75 1.51,3.75 1.44,3.85 0.29,3.85 0.26,3.75 0.06,3.75 -0.01,3.59 -0.06,3.75 -0.26,3.75 -0.29,3.85 -1.44,3.85 -1.51,3.75 -2.51,3.75 -2.54,3.65 -2.61,3.79 -3.69,3.79 -3.71,3.87 -3.96,3.87 -3.99,3.79 -4.46,3.79 -4.49,3.65 -8.74,3.65 -8.99,4.04 -9.06,4 -9.11,4.08 -9.49,4.08 -9.59,4.15 -9.64,3.13 -9.66,4.12 -9.74,4.19 -11.64,4.2 -11.74,4.12 -11.76,3.13 -11.81,4.15 -11.91,4.08 -16.24,4.08 -16.26,4.01 -16.34,4.06 -16.66,3.37 -17.46,2.1 -18.61,1.77 -18.66,1.64 -19.04,1.55 -21.54,0.51 -21.59,0.43Z',
 '-5.6':'M0.01,-1.39 0.61,-1.76 4.04,-1.99 4.11,-1.89 4.19,-2 9.66,-2.4 9.71,-2.28 9.74,-2.4 10.29,-2.44 10.34,-2.56 10.49,-2.6 10.66,-2.47 18.56,-3.11 18.59,-3.04 18.69,-3.12 25.69,-3.73 25.76,-3.73 25.81,-3.52 25.84,-3.73 26.06,-3.75 26.16,-3.96 26.31,-3.93 26.34,-3.77 27.91,-3.88 27.99,-6.36 28.56,-6.44 28.86,-6.38 28.89,-3.95 29.64,-3.99 29.66,-4.06 29.89,-4.08 30.21,-4.26 32.44,-5.02 32.46,-6.39 33.61,-6.5 36.01,-6.56 36.26,-6.64 36.56,-6.54 36.74,-6.29 36.76,-5.6 36.94,-5.61 37.09,-6.53 37.39,-6.6 38.21,-6.59 38.44,-6.21 38.56,-5.43 38.89,-5.28 39.29,-5.28 39.69,-5.04 40.09,-5.03 40.26,-4.64 49.51,-4.69 50.04,-4.61 50.06,-4.37 50.29,-4.04 50.49,-4 51.44,-4.04 51.49,-4.29 51.69,-4.37 51.71,-4.61 52.24,-4.69 55.06,-4.64 61.06,-4.69 61.59,-4.61 61.61,-4.37 61.84,-4.04 62.11,-4.04 62.26,-4.23 62.29,-4.46 62.76,-4.57 63.84,-4.57 63.89,-4.51 64.19,-4.51 64.24,-4.57 65.34,-4.57 65.36,-4.51 65.69,-4.51 65.71,-4.57 66.81,-4.57 66.84,-4.51 67.16,-4.51 67.19,-4.57 68.29,-4.57 68.34,-4.51 68.64,-4.51 68.69,-4.57 69.76,-4.57 69.81,-4.51 71.26,-4.57 71.29,-4.51 71.71,-4.46 71.74,-4.23 71.89,-4.13 73.71,-4.13 73.76,-4.04 73.86,-4.13 74.89,-4.18 77.91,-4.13 77.96,-4.02 78.14,-4.11 83.26,-3.3 83.41,-3.14 83.51,-3.26 86.61,-2.77 86.71,-2.75 86.79,-2.61 86.86,-2.73 89.89,-2.25 90.09,-1.69 90.31,-1.61 90.34,-1.3 90.44,-1.3 90.44,0.68 90.34,0.68 90.31,1.01 90.09,1.09 89.91,1.59 89.16,1.68 89.04,1.63 88.99,1.7 86.86,1.96 86.79,1.9 86.71,1.98 83.51,2.37 83.41,2.31 83.19,2.41 77.86,3.06 77.79,3 77.69,3.08 72.29,3.74 72.19,3.68 72.11,3.76 68.61,4.06 68.49,4 68.46,4.06 67.46,4.06 67.14,4.19 63.81,4.19 63.54,4.06 62.24,4.06 62.21,4 62.16,4.06 56.44,4.06 56.39,4 56.36,4.06 50.54,4.06 50.49,4 50.46,4.06 43.24,4.06 43.19,4 43.16,4.06 38.19,4.06 38.14,4 38.11,4.06 33.04,4.06 32.99,4 32.96,4.06 32.74,4.06 29.49,4 28.31,3.91 28.11,4.01 27.01,3.91 26.99,4.02 26.89,4.05 26.74,3.99 26.71,3.88 25.96,3.81 25.81,3.52 25.69,3.73 22.21,3.42 22.06,3.24 21.96,3.39 21.81,3.44 19.16,3.21 18.96,3 18.79,3.17 17.99,3.11 17.86,3.23 17.71,3.19 17.69,3.08 13.46,2.74 13.29,2.55 13.16,2.67 9.81,2.41 9.71,2.28 9.61,2.39 7.64,2.29 7.49,2.13 7.31,2.26 6.79,2.22 6.74,2.3 6.59,2.31 6.49,2.2 4.26,2.04 4.11,1.89 3.89,1.98 1.44,1.81 1.34,1.7 1.21,1.79 0.84,1.77 0.66,1.71 0.31,1.27 0.26,-0.74 0.09,-0.85 0.01,-1.04Z',
 '-11':'M9.56,0.6 9.66,0.34 9.69,-1.2 9.81,-1.3 10.99,-1.57 11.06,-1.58 11.09,-1.49 11.16,-1.61 11.49,-1.68 11.56,-2.42 12.26,-2.43 12.29,-1.84 12.36,-1.83 14.86,-2.35 14.89,-2.43 15.16,-2.53 17.96,-3.11 18.46,-3.08 21.71,-3.35 21.84,-3.3 22.06,-3.38 28.16,-3.92 28.31,-3.87 28.34,-3.93 32.91,-4.06 32.99,-4 42.44,-4.04 42.94,-4.23 43.34,-4.28 43.81,-4.24 44.36,-4.04 58.11,-4 60.31,-4.04 60.61,-4.23 60.84,-4.23 61.01,-4.35 61.51,-4.38 62.66,-4.35 62.84,-4.23 63.09,-4.22 63.36,-4.04 67.69,-4.04 67.81,-4.19 70.21,-4.89 70.39,-4.88 70.86,-5.12 71.04,-5.06 71.34,-5.1 71.46,-5.2 71.56,-5.13 71.86,-5.17 71.91,-5.25 72.09,-5.2 72.54,-5.33 72.61,-5.27 72.89,-5.31 73.11,-5.42 73.14,-5.35 73.59,-5.41 73.79,-5.33 73.86,-5.41 74.19,-5.48 74.24,-5.58 74.39,-5.58 74.41,-5.5 75.06,-5.57 75.09,-5.67 75.24,-5.68 75.34,-5.6 75.91,-5.66 75.94,-5.76 76.09,-5.77 76.19,-5.69 76.76,-5.75 76.89,-5.86 77.04,-5.78 77.61,-5.84 77.74,-5.95 77.84,-5.87 78.59,-5.95 78.79,-5.86 78.94,-5.93 83.36,-5.8 83.39,-5.73 83.54,-5.78 88.44,-5.07 94.41,-3.77 94.46,-3.65 94.69,-3.65 94.84,-3.55 95.06,-3.49 95.09,-3.54 95.99,-3.25 95.99,1.61 95.09,1.9 95.06,1.85 94.84,1.91 94.69,2.01 94.46,2.01 94.36,2.12 92.36,2.38 92.31,2.33 91.94,2.46 88.56,3.11 88.51,3.06 88.41,3.14 83.49,4.09 83.39,4.04 83.36,4.1 81.29,4.1 81.14,4.21 81.09,4.61 80.94,4.91 79.94,4.91 79.84,5.14 79.59,5.23 79.41,5.13 79.34,4.91 78.56,4.91 78.36,4.32 77.96,4.1 74.86,4.15 74.81,3.13 74.79,4.12 74.61,4.2 72.04,4.16 71.99,3.13 71.94,4.15 71.86,4.15 71.84,4.04 70.46,4 70.41,3.93 70.36,3.99 69.81,3.95 68.61,4.06 68.49,4 68.46,4.06 67.91,4.06 67.26,4.34 66.49,4.34 66.16,4.46 64.59,4.46 64.29,4.34 63.69,4.34 63.06,4.06 62.24,4.06 62.19,4 62.16,4.06 61.26,4.06 61.24,4.15 61.16,4.15 61.11,3.13 60.84,3.13 60.81,4.16 58.59,4.16 58.56,3.13 58.29,3.13 58.24,4.15 58.16,4.15 58.14,4.06 57.79,4.06 57.76,4.13 55.74,4.13 55.71,4.06 50.54,4.06 50.51,4 50.46,4.06 47.66,4.12 47.64,3.77 47.61,4.12 46.79,4.12 46.76,3.77 46.74,4.12 45.09,4.06 45.01,4.33 40.89,4.61 40.76,4.68 40.54,4.63 40.26,4.65 40.24,4.71 39.99,4.66 39.71,4.74 39.44,4.69 39.19,4.77 38.91,4.72 38.71,4.73 38.66,4.8 38.36,4.75 38.14,4.83 37.81,4.78 36.71,4.85 36.69,4.17 36.61,4.17 36.59,4.79 36.51,4.78 36.44,4.06 33.04,4.06 32.99,4 32.96,4.06 32.74,4.06 28.61,3.95 28.34,3.93 28.31,3.86 28.19,3.93 24.79,3.61 24.09,3.47 23.46,3.47 21.94,3.26 21.84,3.16 21.81,3.24 12.91,1.86 12.84,1.77 11.16,1.52 11.09,1.43 11.04,1.5 9.79,1.29 9.66,1.14 9.56,1.14Z'
};
// All marks use ship metres. The detailed floor plans rotate the same work so
// that the bow is above the watch stations. Lettering stays level on the paper.
const paper='#071420',line='#627f91',light='#d1e9ee',amber='#ffbd53',cyan='#77ded4',deep='#0d2132';
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const round=x=>+x.toFixed(4);
const esc=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;');
function rect(x,y,w,h,fill=deep,c=line,t=.05,r=.06,extra=''){
 return '<rect x="'+round(x)+'" y="'+round(y)+'" width="'+round(w)+'" height="'+round(h)+'" rx="'+round(Math.min(Math.max(0,r),w/2,h/2))+'" fill="'+fill+'" stroke="'+c+'" stroke-width="'+round(t)+'" '+extra+'/>';
}
function dot(x,y,r,fill=deep,c=line,t=.04,extra=''){
 return '<circle cx="'+round(x)+'" cy="'+round(y)+'" r="'+round(r)+'" fill="'+fill+'" stroke="'+c+'" stroke-width="'+round(t)+'" '+extra+'/>';
}
function path(d,c=line,t=.04,fill='none',extra=''){
 return '<path d="'+d+'" fill="'+fill+'" stroke="'+c+'" stroke-linecap="round" stroke-linejoin="round" stroke-width="'+round(t)+'" '+extra+'/>';
}
function seg(x,y,X,Y,c,t,dash=''){
 return path('M'+[x,y].map(round)+'L'+[X,Y].map(round),c,t,'none',dash?'stroke-dasharray="'+dash+'"':'');
}
function txt(x,y,text,size,c=light,anchor='middle',extra=''){
 return '<text x="'+round(x)+'" y="'+round(y+size*.34)+'" fill="'+c+'" stroke="none" font-family="ui-monospace, Menlo, monospace" font-weight="600" font-size="'+round(size)+'" text-anchor="'+anchor+'" '+extra+'>'+esc(text)+'</text>';
}
function repeat(k,fn){return Array.from({length:k},(_,i)=>fn(i)).join('')}
function centered(x,y,w,h,fill,c,t,r,extra){return rect(x-w/2,y-h/2,w,h,fill,c,t,r,extra)}
function isRotated(){return sheet==='upper'||sheet==='watch'||sheet==='rescue'}
// Enlarged details often put neighbouring equipment under the scale rail.
let labelBottom=Infinity;
function note(x,y,word,size,c=light) {
 if((isRotated()?x:y)+.68*size>labelBottom)return '';
 return txt(x,y,word,size,c,'middle',isRotated()?'transform="rotate(-90 '+x+' '+y+')"':'');
}
function projection(row){
 if(panels[sheet]) {
   const long=sheet==='longitudinal',y=(long?23:18)*row.panel;
   return [long?row.a:row.x1,y-row.z2,long?row.b:row.x2,y-row.z1];
 }
 if(sheet==='tankage'&&/^B6/.test(row.id))return [row.a+35,-row.x2,row.b+35,-row.x1];
 const dy=sheet==='service'&&row.strip?14:0;
 return [row.a,dy-row.x2,row.b,dy-row.x1];
}
// A pressurised room and the deck equipment are drawn separately. An active
// outline never hides a seat, door or shutter. Machinery symbols fit their boxes.
function part(row,active,shadow=false) {
 const [l,t,r,b]=projection(row),w=r-l,h=b-t,x=(l+r)/2,y=(t+b)/2;
 const id=row.id,ink=active?amber:/^W[PS]$/.test(id)?color.water:color[row.kind],bg=active?'#62451e':row.kind==='crew'?'#103a40':'#102b3e';
 const isSection=!!panels[sheet],front=isSection&&sheet!=='longitudinal';
 const stroke=clamp(Math.min(w,h)*.05,.025,.073),dim='#233e50';
 let body=rect(l,t,w,h,bg,ink,stroke,.07);
 const cross=(X,Y,d)=>seg(X-d,Y,X+d,Y,ink,d*.36)+seg(X,Y-d,X,Y+d,ink,d*.36);
 const cbar=(dx,dy,a,c)=>centered(x+dx*w,y+dy*h,w*a,h*c,dim,ink,.033);
 const ring=(X,Y,R)=>dot(X,Y,R,'#0a1e29',ink,R*.09)+dot(X,Y,R*.70,dim,ink,R*.055)+dot(X,Y,R*.38,ink,'none');
 const label=(value,size,offset=0)=>{
   if(!value)return '';
   const f=Math.min(size,(isRotated()?h:w)/(.67*value.length+1),(isRotated()?w:h)*.58);
   return centered(x,y+offset,isRotated()?1.35*f:f*(value.length*.62+.7),isRotated()?f*(value.length*.62+.7):f*1.35,paper,'none',0,.08)+note(x,y+offset,value,f,active?amber:light);
 };
 if(row.datum){
   if(row.kind==='sensor')body=path('M'+[x,t]+'L'+[r,y]+' '+[x,b]+' '+[l,y]+'Z',ink,.15,bg)+dot(x,y,w*.13,ink,'none');
   else if(row.kind==='em')body=cbar(0,0,1.6,.63)+repeat(6,i=>seg(x+w*(i-2.5)*.24,y-h*.2,x+w*(i-2.5)*.24,y+h*.2,ink,.15));
   else{
     const dash=row.z1<0?'stroke-dasharray=".53 .31"':'';
     body=dot(x,y,w*.5,bg,ink,.19,dash)+dot(x,y,w*.35,dim,ink,.09)+repeat(2,i=>centered(x-w*.61,y+(i-.5)*w*.25,w*.86,w*.105,paper,ink,.1))+note(x,y,row.code,.85);
   }
 }else if(row.kind==='cell'){
   if(isSection){
     body+=cbar(0,-.43,.9,.07)+cbar(0,.43,.9,.07)+cbar(0,.085,.67,.6);
     body+=path('M'+[x-w*.33,y-h*.22]+'L'+[x,y-h*.365]+' '+[x+w*.33,y-h*.22],ink,.04,dim);
   }else{
     body+=dot(x,y,w*.38,dim,ink,.045)+dot(x,y,w*.3,paper,id.startsWith('Strike')?'#da9854':line,.032);
     body+=seg(l+.05,t+.085,l+.05,b-.085,light,.055)+note(x,y,id.slice(-2),.35);
   }
 }else if(row.kind==='tank'&&id[0]==='B'||/^W[PS]/.test(id)){
   const codes=sheet==='crew'||sheet==='rescue'||sheet==='tankage';
   const railCount=id[0]==='W'?2:id[1]==='5'?3:5;
   body+=centered(x,y,w-.16,h-.16,'#17374c',ink,.041,.1);
   if(id==='B2P'&&sheet==='tankage'){
     body+=rect(l+.18,y,w-.36,h/2-.18,'url(#pellets)',line,.04,.02);
     body+=seg(l+.11,y,r-.11,y,ink,.082);
     for(let i=1;i<5;i++)body+=seg(l+w*i/5,t+.11,l+w*i/5,y-.37,ink,.053);
   }else{
     body+=repeat(railCount,i=>{
       const q=t+(i+.5)*h/railCount;
       return centered(x,q,w-.42,h/railCount*.72,'#183f59',line,.035,.08)
         +seg(l+w*.15,q,r-w*.15,q,ink,.036);
     });
   }
   for(const X of [l+.29,r-.29])for(const Y of [t+.28,b-.28])body+=ring(X,Y,.155);
   if(codes||w>3.5&&h>2.4)body+=label(row.code,sheet==='rescue'?.45:sheet==='crew'?1.01:.86);
 }else if(id.startsWith('gen')||['jump','torchP','torchS'].includes(id)){
   const jump=id==='jump',torch=id.startsWith('torch');
   const rad=jump?2.49:torch?1.911:1.47;
   if(front){
     const z=y-(torch||jump?0:.263);
     body+=ring(x,z,rad)+repeat(12,i=>{
        const a=i*Math.PI/6;
        return seg(x+rad*.73*Math.cos(a),z+rad*.73*Math.sin(a),x+rad*.95*Math.cos(a),z+rad*.95*Math.sin(a),ink,.046);
     });
     if(!torch&&!jump)body+=centered(x,b-.52,.64,1.02,'#183339',ink,.06)+cbar(0,.45,.26,.043);
     else for(const d of [-1,1])body+=centered(x+d*w*.41,y,w*.11,h*.88,dim,ink,.07);
   }else{
     const count=jump?13:torch?22:11;
     const length=w-.43,z=y-(isSection&&!torch?.263:0);
     body+=centered(x,z,length,rad*1.26,'#223344',ink,.06,.14);
     body+=repeat(count,i=>{
        const d=(i+.5)/count;
        return centered(l+.22+d*length,z,length/count*.82,rad*1.93*(torch?.72+.28*d:1),i%3?dim:'#3c5360',ink,.052,.11);
     });
     for(const d of [-1,1])body+=centered(x,y+d*h*.448,w*.85,h*.049,deep,ink,.033);
     if(isSection&&!torch&&!jump)body+=centered(id.startsWith('gen1')?47.20:56.76,b-.59,.72,1.18,dim,ink,.071);
     if(!isSection||w>6)body+=label(jump?'JUMP':torch?'TORCH':'450 GW',isSection?.91:1);
   }
 }else if(/^(feed|loop|return|line|tie|inlet)/.test(id)){
   if(front&&!id.startsWith('tie'))body=ring(x,y,Math.min(w,h)*.46);
   else{
     const along=w>h;
     const length=Math.max(w,h),num=Math.ceil(length/2.71);
     body+=along?seg(l,y,r,y,ink,.066):seg(x,t,x,b,ink,.066);
     body+=repeat(num,i=>along?centered(l+(i+.5)*w/num,y,.12,h*.92,ink,paper,.014):centered(x,t+(i+.5)*h/num,w*.87,.12,ink,paper,.014));
     if(id.startsWith('inlet'))for(const d of [-1,1])body+=ring(x,y+d*h*.27,.37);
   }
 }else if(/^(cap[12]|pulse|store[PS]|heat)/.test(id)){
   if(id.startsWith('store')){
     body+=repeat(4,i=>front?centered(x,t+(i+.5)*h/4,w*.90,h*.19,dim,ink,.055,.13):isSection?ring(l+(i+.5)*w/4,y,.51):centered(l+(i+.5)*w/4,y,w*.19,h*.90,dim,ink,.052,.23));
   }else if(id.startsWith('heat')){
      body+=front?ring(x-w*.25,y,.48)+ring(x+w*.25,y,.48):repeat(2,i=>centered(x,y+(i-.5)*h*.46,w*.87,h*.36,dim,ink,.042,.21));
   }else{
      const k=id.startsWith('pulse')?2:Math.ceil(w/.94);
      body+=repeat(k,i=>repeat(2,j=>ring(l+(i+.5)*w/k,t+(j+.5)*h/2,Math.min(w/k,h/2)*.39)));
   }
   if(sheet==='systems'||sheet==='heat')body+=label(row.code,.89);
 }else if(id==='restart'||/^(core|stores|rail|shield|field)/.test(id)){
   for(const sign of [-1,1])body+=repeat(6,i=>centered(l+(i+.5)*w/6,y+sign*h*.222,w/7,h*.35,i%2?dim:deep,ink,.04,.03));
   if(!isSection&&row.code)body+=label(row.code,.84);
 }else if(/^air[PS]$/.test(id)){
   body+=repeat(4,i=>repeat(2,j=>ring(l+(i+.5)*w/4,t+(j+.5)*h/2,.397)));
 }else if(id.startsWith('craft')){
   body+=repeat(2,i=>cbar(0,(i-.5)*.71,.85,.091)+cbar(-.3,(i-.5)*.43,.18,.3)+cbar(.3,(i-.5)*.43,.18,.3));
   body+=cbar(.01,0,.43,.28);
 }else if(id.startsWith('yoke')){
   body=rect(l,t,w,h,deep,ink,.114);
   for(const d of [-1,1])body+=seg(l,y+d*.19,r,y+d*.19,ink,.085);
   body+=repeat(12,i=>centered(l+w*(i+.5)/12,y,.32,h*1.57,dim,ink,.066));
 }else if(id.startsWith('breech')){
   body+=cbar(.28,0,.29,.84)+cbar(-.125,0,.52,.55)+repeat(3,i=>cbar(-.36+i*.16,0,.076,.74));
 }else if(id==='sled'||id==='receiver'){
   for(const d of [-1,1])body+=cbar(0,d*.38,.95,.074);
   body+=cbar(0,0,.96,.122)+repeat(id==='sled'?8:4,i=>centered(l+(i+.5)*w/(id==='sled'?8:4),y,w*.043,h*.62,dim,ink,.062));
 }else if(id==='dock'){
   body=dot(x,y,1.186,deep,ink,.085)+dot(x,y,.778,paper,ink,.056)+repeat(10,i=>dot(x+.979*Math.cos(i*Math.PI/5),y+.979*Math.sin(i*Math.PI/5),.071,ink,'none'));
 }else if(id==='lift'&&!isSection){
   body+=centered(64.415,0,3.05,1.94,'url(#floor)',ink,.039,.087);
   for(const d of [-1,1])body+=seg(63.23,d*.89,65.58,d*.89,ink,.097);
 }else if(id.startsWith('gear')&&sheet==='access'){
   body+=cbar(0,0,.88,.68)+ring(x,y,.57)+repeat(2,i=>cbar((i-.5)*.65,0,.11,.82));
 }else if(/^(react|fuel|intake)/.test(id)){
   body+=id.startsWith('intake')?repeat(6,i=>cbar(0,(i-2.5)/6,.79,.115)):ring(x,y,Math.min(w,h)*.36);
 }else if(id==='command'&&['watch','crew'].includes(sheet)){
   body+=centered(47.82,0,1.44,1.50,'#493922',amber,.038,.15)
      +centered(47.82,0,1.24,1.17,deep,amber,.023,.12);
 }else if(row.shape==='seat'){
   const command=id==='captain',relief=id.startsWith('relief'),trim=ink;
   const {s,yaw}=row.seat,v=-row.seat.x;
   const panel=relief?1.135:row.seat.panel,desk=s-(relief?1.02:.951),depth=relief?.57:.616;
   body='<g transform="rotate('+yaw+' '+s+' '+v+')">';
   // The two console wings sweep aft, following the curve of the bow glass.
   if(relief){
     body+=centered(desk+depth/2,v,depth,panel,dim,trim,.036,.046)+centered(desk+.206,v,.136,panel-.185,ink,paper,.024);
     body+=repeat(5,i=>centered(desk+depth-.155,v+(i-2)*panel/5,.075,.17,ink,paper,.01,.014));
   }else{
     const sweep=(a,r,bow)=>'M'+(a+bow)+' '+(v-r)+' Q'+(a-bow)+' '+v+' '+(a+bow)+' '+(v+r);
     body+=path(sweep(desk,panel/2,.194)+'H'+(desk+depth)+'V'+(v-panel/2)+'Z',trim,.036,dim);
     body+=path(sweep(desk+.153,.4416,.14),ink,.099);
     // Continuous touch strip between the paired encoders. The command
     // interlock sits on the starboard edge of the captain’s console.
     body+=centered(s-.501,v,.145,panel*.44,paper,ink,.019,.022);
     for(const d of [-1,1])body+=dot(s-.484,v+d*panel*.28,.043,paper,ink,.016);
     if(command)body+=centered(s-.438,v-panel*.39,.078,.123,amber,paper,.014,.011);
   }
   body+=centered(s,v,.57,.518,'#1e4a55',trim,.046,.107)+centered(s+.278,v,.14,.491,dim,light,.026,.06);
   for(const d of [-1,1])body+=centered(s,v+d*.296,.409,.076,deep,trim,.031,.024);
   body+='</g>'+note(s,v,row.code,.304,active?amber:light);
 }else if(id.startsWith('ladder')){
   body+=centered(x,y,w-.11,h-.13,paper,ink,.051)+repeat(5,i=>centered(l+.15+i*.2,y,.055,h-.16,light,'none',0));
 }else if(row.fixture&&id!=='quiet'){
   body=rect(l,t,w,h,active?bg:'transparent','none',0);
 }else if(id==='quiet'){
   body+=cbar(0,0,.47,.34)+cbar(0,-.314,.54,.196);
 }else if(id.startsWith('wash')){
   body+=ring(l+.452,y,.224)+centered(r-.245,y,.347,.777,dim,ink,.024)+centered(r-.245,y,.21,.56,deep,ink,.021)+dot(l+1.12,y,.088,deep,ink,.032);
 }else if(id.startsWith('bunk')){
   body+=cbar(-.323,0,.177,.604)+cbar(.154,0,.62,.86);
   body+=centered(x,y+(id==='bunkP'?-.5:.5),.49,.061,ink,paper,.01);
   body+=label(row.code,.304);
 }else if(id==='fitP'){
   body=centered(x,7.22,1.88,.63,deep,ink,.043)+ring(39.18,7.19,.19)+centered(38.10,7.245,.66,.42,dim,ink,.04);
   body+=centered(38.41,6.55,.73,.87,dim,ink,.04)+dot(38.48,6.54,.141,ink,'none');
   for(const s of [37.827,39.001])body+=dot(s,6.43,.187,dim,ink,.038);
 }else if(id==='fitS'){
   body+=centered(38.67,-6.97,1.85,.78,dim,ink,.03)+centered(39.29,-6.97,.393,.57,ink,'none',0);
   body+=seg(37.8,-7.43,39.55,-7.43,ink,.047)+seg(38.25,-7,38.65,-7,'#f69c83',.102)+seg(38.45,-7.2,38.45,-6.8,'#f69c83',.102);
 }else if(id==='gearP'||id==='stockP'){
   const k=id==='gearP'?6:4;
   body+=repeat(k,i=>ring(l+(i+.5)*w/k,y,id==='gearP'?.27:.212));
 }else if(id==='gearS'){
   body+=repeat(6,i=>centered(l+(i+.5)*w/6,y,w/6-.08,h*.76,dim,ink,.03));
   for(const s of [64.17,65.545])body+=centered(s,y,.536,.404,paper,light,.04)+dot(s+.15,y,.083,cyan,'none');
 }else if(id==='stockS'){
   body+=ring(x,y,.265)+seg(x,t+.087,x,b-.087,ink,.048);
 }else if(id==='fore'){
   body+=seg(x,t,x,b,light,.047);
 }else if(isSection){
   if(row.kind==='crew'||row.kind==='access'){
     body+=seg(l,b-.062,r,b-.062,ink,.111);
     if(['mess','exercise','fabrication','droneline'].includes(id)){
        body+=cbar(0,.26,.81,.088)+cbar(.31,.1,.14,.66)+cbar(-.31,.1,.14,.66);
        body+=label('D3',.72);
     }
     if(id.startsWith('cab'))body+=repeat(3,i=>centered(l+1.2,b-.374-i*.864,2.19,.249,dim,ink,.057,.131));
     if(id.startsWith('work'))body+=centered(x,b-.603,w*.87,.81,dim,ink,.047);
     if(id==='serviceDeck'||id==='topside'||id==='strikeWatch'||id==='spine'||id.startsWith('plant')||id.startsWith('aft'))body+=centered(x,y,w*.57,h*.68,paper,line,.031);
     if(front&&['spine','serviceDeck','topside','strikeWatch'].includes(id))body+=label(id==='spine'?'D1':id==='serviceDeck'?'D2':'D3',.69);
     if(id==='airPlant'||id==='reclaim'||id.startsWith('gallery'))body+=cbar(-.31,.02,.23,.82)+cbar(-.13,.05,.126,.38);
   }
 }
 const title='<title>'+esc(row.label)+'</title>';
 // A fixed-axis frame on a canted desk would overlap the adjacent seat.
 // The chair, control strip and console edge already take the selection colour.
 const frame=active&&row.shape!=='seat'?rect(l-.05,t-.05,w+.10,h+.1,'none',amber,.102,.1):'';
 return shadow?body:'<g data-id="'+id+'" style="cursor:pointer">'+title+'<g>'+body+frame+'</g></g>';
}

function door(row,active){
 const [l,t,r,b]=projection(row),x=(l+r)/2,y=(t+b)/2;
 const horizontal=row.normal==='x',w=Math.max(r-l,b-t),ink=active?amber:light;
 let body=centered(0,0,w+.09,.197,paper,'none',0);
 for(const q of [-1,1]){
   body+=centered(q*w*.247,0,w*.451,.077,ink,'none',0);
   body+=centered(q*w*.484,0,.062,.21,ink,'none',0);
   body+=seg(q*w*.15,.105,q*w*.402,.105,ink,.036);
 }
 body+=centered(0,0,w,.41,active?'#ffb34a59':'transparent',active?amber:'none',.05);
 return '<g data-id="'+row.id+'" style="cursor:pointer"><title>'+esc(row.label)+'</title><g transform="translate('+x+' '+y+') rotate('+(horizontal?0:90)+')">'+body+'</g></g>';
}
// Plan projection of the grated runs. The two elevations meet only by way
// of their own D2 thresholds. Members are drawn on the duct centreline.
function tubeFit(row){
 let g=rect(37.17,-1,34.8,2,deep,line,.132);
 for(const d of [-1,1]){
    const point=([s,x])=>s+','+(-d*x);
    const run=(ink,...nodes)=>{
      const route='M'+nodes.map(point).join('L');
      g+=path(route,ink,1.10)+path(route,deep,.78);
      g+=path(route,ink,.52,'none','stroke-dasharray=".069 .285"');
    };
    for(const s of [51.47,62]){
      g+=seg(s,0,s,-d*8.3,line,1.36)+seg(s,0,s,-d*8.3,deep,1.13);
    }
    const walk='M'+[[39.05,2.68],[39.05,0],[62,0],[62,8.324]].map(point).join('L')+'M51.47 0V'+(-d*8.36)+'M62 '+(-d*7.74)+'H62.53';
    g+=path(walk,light,.192,'none','stroke-dasharray=".56 .39"');
    run(amber,[39.05,2.68],[39.05,3.425],[1.87,3.425]);
    run(amber,[31.71,3.425],[31.71,13.15],[40.29,13.15]);
    run(amber,[31.71,8.64],[2.3,8.64]);
    run(amber,[26.8,8.64],[26.8,10.08]);
    run(cyan,[51.47,8.36],[51.47,16.46],[62,16.46]);
    run(cyan,[62,8.324],[62,17.65],[72.25,17.65],[72.25,15.99],[81.49,15.99]);
    run(cyan,[69.52,17.65],[69.52,20.44],[71.21,20.44]);
    run(cyan,[62.53,7.74],[75.94,7.74],[75.94,6.97],[82.05,6.97],[82.05,4.61],[88.74,4.61],[88.74,0]);
    for(const [s,x] of [[31.71,3.425],[31.71,8.64],[26.8,8.64],[62,16.46],[69.52,17.65]]){
       g+=dot(s,-d*x,.53,paper,x>15?cyan:amber,.15);
    }
    for(const [s,x] of [[1.87,3.425],[2.3,8.64],[26.8,10.08],[40.29,13.15],[71.21,20.44],[81.49,15.99]]){
       g+=centered(s,-d*x,.845,1.23,line,light,.16,.096);
    }
 }
 for(const q of items.tubes){
    const s=(q.a+q.b)/2,side=-(q.x1+q.x2)/2;
    // Offset the adjacent wing and field rings to keep independent targets.
    const x=q.id.startsWith('jtkeel')?s+1.51:s;
    const y=q.id.startsWith('jtwing')?side+Math.sign(side)*1.41:side;
    if(x!==s||y!==side)g+=seg(s,side,x,y,light,.17);
    const fill=row===q?'#684717':'#0a1626';
    g+='<g pointer-events="auto" data-id="'+q.id+'" style="cursor:pointer"><title>'+esc(q.label)+'</title><g>'+dot(x,y,.99,fill,row===q?amber:light,row===q?.26:.157)+'</g></g>';
 }
 return g;
}
function fitted(){
 // Wall cabinets, local readouts, transfer locks, and approaches.
 let body='';
 const unit=(s,x,l,w,c=cyan)=>centered(s,-x,l,w,'#153141',c,.03,.04);
 const trace=(d)=>path(d,'#86faca',.077,'none','stroke-dasharray=".25 .22"');
 for(const d of [-1,1]){
   const x=d*5.785;
   for(let i=-1;i<=1;i++)body+=unit(39.502,x+i*.456,.336,.448,light);
   body+=unit(35.569,d*2.77,.452,.287,'#f88c72');
   body+=trace('M32.24 '+(-3.29*d)+'H38.451V0');
   body+=unit(33.98,d*3.83,1.51,.257,amber);
   body+=trace('M38.56 '+(-4.77*d)+'V'+(-3.29*d));
   for(const s of sheet==='watch'?[41.06]:[41.06,54.41,58.92])body+=unit(s,d*.894,1.141,.164,amber);
   for(const s of [50.156,52.055,61.35]){
     body+=unit(s,d*11,.27,2.189);
     for(let i=-1;i<=1;i++)body+=dot(s,-d*11+i*.544,.107,cyan,'none');
   }
   // The port alarm bank clears the bridge passage at station 49.95.
   const alarms=d<0?[2.36,3.413,6.04,7.39,8.715]:[3.075,4.465,5.855,7.245,8.635];
   for(const v of alarms)body+=unit(50.108,v*d,.21,.732,cyan);
   if(d<0){
      body+=unit(52.09,-14.215,.19,2.12,line);
   }else{
      for(const i of [13.16,13.49])body+=dot(50.222,-i,.123,light,'none');
      body+=unit(51.475,14.412,.571,.18,amber)+unit(52.097,13.823,.21,1.177);
      body+=seg(51,-13.74,51.48,-13.74,'#ffab89',.162)+seg(51.24,-13.5,51.24,-13.98,'#ffab89',.162);
   }
   if(sheet==='watch'){
     body+=trace('M51.105 0V'+(-d*8.99));
     continue;
   }
   for(let i=0;i<7;i++)body+=unit(53.1+1.2*i,d*8.99,.402,.342,line);
   body+=trace('M51.105 0V'+(-d*8.99)+'H61.95V0');
   body+=trace('M61.95 '+(-d*7.73)+'H71.97');
   for(let i=0;i<9;i++)body+=unit(63.427+i*.902,d*8.181,.796,.393,i%3?cyan:amber);
   for(let i=0;i<6;i++)body+=unit(63.572+i*1.153,d*1.479,1.043,.437,line);
   body+=unit(70.61,d*2.5,.229,1.448,amber);
   for(let i=0;i<3;i++){
     const s=73.132+i*1.121;
     body+=unit(s,d*6.967,1.07,.63);
     for(let j=0;j<4;j++)body+=unit(s+(j-1.5)*.187,d*7,.11,.23,line);
   }
   body+=unit(76.13,d*7.987,.606,1.372)+unit(76.387,d*7.987,.299,1.38,light);
   if(d<0){
      for(const s of [72.652,73.556])body+=unit(s,-8.931,.864,.627)+unit(s,-8.915,.584,.447,amber);
      for(const s of [74.492,75.346])body+=unit(s,-9.047,.796,.302);
   }else{
     for(const s of [72.456,73.439,74.422])body+=unit(s,8.961,.951,.52)+unit(s,8.615,.718,.141,light);
     body+=unit(75.508,8.957,1.034,.63,amber);
   }
 }
 // The offset shutters leave a continuous path around the port side.
 body+=trace('M38.45 0H42.77V4.79H48.97L49.7 4.72H51.105V0'+(sheet==='watch'?'':'H61.95'));
 body+=rect(43.48,-4.08,6.38,8.16,'none',amber,.053,.115);
 body+=rect(43.58,-3.975,6.18,7.95,'none',light,.032,.064);
 for(const d of [-1,1]){
    for(let i=0;i<8;i++)body+=unit(43.9+i*.79,d*4.02,.715,.081,amber);
    if(d>0)body+=unit(45.29,3.76,1.84,.146);
    body+=unit(47.44,d*3.76,1.879,.146);
    body+=unit(49.54,d*2.46,.141,1.813);
 }
 body+=path('M44.16 3.56Q43.48 0 44.16 -3.56',cyan,.14);
 body+=rect(49.70,-.60,.26,1.2,deep,'none',0);
 body+=rect(44.75,3.90,1.2,.30,deep,'none',0);
 // Both aisles connect the forward and after crossings.
 body+=trace('M45.35 4.79V-2.95M48.99 3.15V-1.27M48.99 0H51.105M47.75 -1.27V-2.46');
 for(const d of [-1,1])body+=trace('M45.35 '+d*1.13+'H46.63L47.11 '+d*1.27+'H48.99');
 // Calibration marks set into the foredeck at half-metre intervals.
 body+=seg(44.51,-3.1,44.51,3.1,line,.026);
 body+=repeat(13,i=>seg(44.55,i*.5-3,44.65,i*.5-3,line,.032));
 body+=trace('M51.105 8.99V12.2L51.63 13.21V14.8');
 body+=unit(71.944,0,.163,1.673);
 return '<g pointer-events="none">'+body+'</g>';
}
// Elevation labels follow the real profile. Lines are clipped to panel limits.
function cuts(){
 let body='';
 const long=sheet==='longitudinal',size=long?1.35:.749;
 for(const [i,[plane,title]] of panels[sheet].entries()){
   const y=(long?23:18)*i;
   const [l,r]=long?[0,96]:[-22,22];
   body+=path(shell[plane],'#8eaec1',long?.153:.101,'url(#hatch)','transform="translate(0 '+y+')"');
   body+=seg(l,y,r,y,'#819aaa',long?.068:.045,'1 .44 .15 .44');
   body+=seg(long?31:-12,y+2.86,long?72:12,y+2.86,'#8bc9c4',long?.054:.037,'.36 .21');
   body+=txt(l,y-(long?8.27:7.12),title,size,cyan,'start');
   body+=txt(r,y-(long?8.27:7.12),long?'BOW ←     → AFT':'PORT     /     STARBOARD',size,'#a3c1d1','end');
   for(const z of [4,0,-4]){
     const x=long?-1.32:-22.74;
     body+=txt(x,y-z,String(z),size*.894,line)+seg(x+.49,y-z,x+.70,y-z,line,.052);
   }
   if(!long)body+=seg(0,y-6.12,0,y+5.61,'#6395a8',.046,'.39 .27');
 }
 return body;
}
function additional(){
 let body='';
 const stage=(k,ids)=>items[k].filter(row=>ids.test(row.id)).map(r=>part(r,false,true)).join('');
 if(sheet==='service'){
   body+=stage('tankage',/^B[2-57]/);
   // Show the inboard launch sleeves beside the D3 inspection gangway.
   for(const row of items.magazine)if(Math.max(Math.abs(row.x1),Math.abs(row.x2))<2.7){
     body+=part({...row,strip:true},false,true);
   }
 }
 if(sheet==='crew')body+=stage('tankage',/^B[1-57]|^W/)+stage('systems',/^gen|^jump/);
 if(sheet==='tankage')body+=rect(75.65,-12,10.36,24,deep,line,.11)+stage('crew',/^(spine|command|turn|approach|dogleg|plant|aft|bypass|resupply)/);
 if(sheet==='systems')body+=stage('tankage',/^B/);
 if(sheet==='heat')body+=stage('systems',/^(gen|inlet)/);
 if(sheet==='battery')body+=stage('magazine',/./);
 if(sheet==='rescue')body+=stage('crew',/^(aft|spine)/)+stage('systems',/^jump/);
 if(sheet==='watch')body+=stage('battery',/^receiver/)+stage('tankage',/^B[127]/);
 return '<g opacity="'+(sheet==='crew'?.39:sheet==='rescue'?.52:.24)+'" pointer-events="none">'+body+'</g>';
}
function details(row){
 let g='';
 if(sheet==='crew') {
   const details=items.watch.filter(q=>q.shape==='seat'||/^(fit|wash[PS]$|bunk)/.test(q.id))
    .concat(items.rescue.filter(q=>/^(dock|stock|gear)/.test(q.id)));
   g+='<g pointer-events="none">'+details.map(q=>part(q,false,true)).join('')+'</g>';
 }
 if(['crew','watch','rescue'].includes(sheet))g+=fitted();
 if(sheet==='upper')g+=upperFit();
 if(sheet==='tubes')g+=tubeFit(row);
 if(sheet==='service')g+=serviceFit();
 if(sheet==='heat'){
    for(const [suffix,y] of [['S',-1.14],['P',6.4]]){
      g+=txt(40.33,y-4.433,suffix==='P'?'PORT  /  HEIGHT (m)':'STARBOARD  /  HEIGHT (m)',.757,light,'start');
      g+=seg(40.33,y,67.36,y,line,.048,'.5 .37');
      g+=txt(68.28,y,'0',.71,line);
      for(const [id,label] of [['loop','PRIMARY'],['return','RETURN']]){
         const v=lookup('heat',id+suffix),z=(v.z1+v.z2)/2,ink=v.id===row.id?amber:id==='loop'?'#ff946c':'#8ac4e9';
         const lane=rect(v.a,y-v.z2,v.b-v.a,v.z2-v.z1,deep,ink,.036)
          +seg(v.a,y-z,v.b,y-z,ink,.073)
          +repeat(10,i=>centered(v.a+(i+.5)*(v.b-v.a)/10,y-z,.17,.77,ink,'none',0))
          +centered(53.845,y-z,11,.87,paper,'none',0)+txt(53.845,y-z,label+'   '+n(v.z1)+'–'+n(v.z2),.73,ink);
         g+='<g data-id="'+v.id+'" style="cursor:pointer"><g>'+lane+'</g></g>';
      }
    }
 }
 return g;
}
// D3 plan symbols use the layout origin of each fitted assembly.
function upperFit(){
 let g='';
 const unit=(x,s,w,l,c=cyan,fill='#1b394b')=>centered(s,-x,l,w,fill,c,.036,.061);
 const wheel=(x,s,r)=>dot(s,-x,r,deep,light,.041)+dot(s,-x,r*.45,cyan,'none');
 const run=d=>path(d,'#86faca',.066,'none','stroke-dasharray=".23 .19"');
 // Through route to both rooms and down the length of the ship.
 for(const d of [-1,1]){
   g+=unit(2.68*d,38.92,.14,1.14,'none','#174758');
   g+=run('M38.45 '+(-1.8*d)+'H38.92V'+(-4.25*d)+'H34.76');
 }
 g+=unit(0,41.62,2,3.72,'none','#164759')+run('M38.92 -1.8V1.8 M38.92 0H43.48');
 // Each cabin has two suit bays, two stacked berths and an overhead raft hatch.
 for(const d of [-1,1]){
   for(const x of [2.215,3.015])g+=unit(d*x,41.143,.797,.756)+wheel(d*x,41.1,.174);
   g+=unit(d*4.53,41.099,1.913,.643)+wheel(d*4.53,42.09,.514);
   g+=unit(d*6.854,41.236,2.414,.934)+unit(d*7.62,41.236,.463,.777,light);
   for(let j=-2;j<=2;j++)g+=unit(d*(3.378+j*.67),42.993,.627,.708,line);
   g+=run('M42.09 0V'+(-3.85*d));
 }
 g+=unit(-7.44,42.687,1.312,1.15)+wheel(-7.57,42.823,.235);
 g+=unit(6.7,42.958,2.36,.722)+unit(7.467,42.96,.439,.52,light);
 for(const x of [5.949,6.551,7.051])g+=unit(x,42.963,.083,.662,amber);
 // Pantry, table and seats, exercise cycle, library and reading chair.
 g+=unit(-6.331,35.854,2.556,.708);
 for(let i=0;i<3;i++)g+=unit(-7.11+i*.779,35.731,.746,.389,line);
 g+=wheel(-5.65,35.91,.123);
 g+=unit(-6.318,37.928,1.06,1.729);
 for(let i=0;i<8;i++)for(let j=0;j<8;j++)if((i+j)%2)g+=centered(37.613+.083*j,6.612-.083*i,.083,.083,cyan,'none',0,0);
 for(const [x,s] of [[-7.189,37.47],[-7.189,38.38],[-5.429,37.96]]){
   g+=unit(x,s,.536,.612,cyan,'#246472')+unit(x+Math.sign(x+6.28)*.276,s,.075,.543,light);
 }
 g+=unit(-6.695,34.115,.661,1.793)+unit(-6.74,34.43,.32,.443,light)+unit(-6.74,33.77,.81,.09);
 g+=unit(-5.62,32.334,.742,.604)+unit(-5.62,32.649,.748,.105,light);
 for(let k=0;k<6;k++)g+=unit(-3.1,31.54+k*.375,.532,.33,line);
 // The travelling print head, mill, stock bins and filter cartridges.
 g+=unit(6.036,36.009,2.232,.942)+unit(5.65,35.98,1.39,.5,line)+unit(5.77,35.98,.164,.693,light);
 g+=unit(7.078,37.808,.964,2.2)+wheel(7.05,37.72,.335);
 for(const q of [-1,1])g+=unit(7.05,37.72+q*.695,.727,.205,light);
 for(let i=0;i<4;i++)g+=unit(4.567+i*.863,39.404,.827,.537,i===3?amber:cyan);
 // Drone fixture with two guide rails, parts shelves and outboard test stand.
 g+=unit(5.62,31.761,3.551,1.008,line);
 for(const x of [4.497,5.627,6.772]){
   g+=unit(x,31.761,1.073,.876)+unit(x,31.761,.42,.54,light);
   for(const d of [-1,1])g+=unit(x+.42*d,31.726,.08,.606,amber);
 }
 g+=unit(7.099,33.692,.939,1.935)+wheel(7.16,33.54,.232);
 for(const q of [-1,1])g+=unit(7.16,33.54+q*.53,.431,.25,amber);
 for(let i=0;i<4;i++)g+=unit(3.062,31.79+i*.728,.566,.684,line)+unit(3.062,31.79+i*.728,.223,.062,light);
 return '<g pointer-events="none">'+g+'</g>';
}
function serviceFit(){
 let g='';
 const run=d=>path(d,'#86faca',.081,'none','stroke-dasharray=".31 .24"');
 for(const d of [-1,1]){
   g+=run('M51.47 0V'+d*8.97+' M62 0V'+d*8.97+' M62 '+d*7.74+'H64.21 M39.05 0V'+d*3.425+'H35.84');
   for(const s of [51.47,62])g+=path('M'+(s-.26)+' '+d*8.78+'l.26 '+d*.4+' .26 '+(-d*.4),cyan,.081);
   g+=path('M63.96 '+d*7.47+'l.4 '+d*.27+' -.4 '+d*.27+' M36.1 '+d*3.155+'l-.4 '+d*.27+' .4 '+d*.27,cyan,.081);
   for(const s of [50.31,61.44]){
     const aft=s>60;

     for(let i=0;i<5;i++){
       const y=d*(2.07+i*1.217);
       g+=centered(s,y,.38,1.114,deep,line,.051);
       for(const k of [-1,1]){
         const Y=y+k*.26;
         if(aft)g+=dot(s+.197,Y,.17,deep,d<0?'#78c5ff':cyan,.044);
         else g+=seg(s+.1,Y,s+.534,Y,cyan,.129)+seg(s+.534,Y-.14,s+.534,Y+.14,amber,.083);
       }
       if(!aft)g+=seg(52.001,y-.52,52.001,y+.52,line,.087);
     }
   }
 }
 for(const t of [0,14]){
   g+=run('M38.56 '+(t-1.8)+'V'+(t+1.8)+' M38.56 '+t+'H70.60');
   for(const d of [-1,1]){
     if(t)g+=part({...lookup('upper',d<0?'ladderS':'ladderP'),strip:true},false,true);
     const panels=t?[47.5,54.4,58.92,64.56,68.57]:[40.72,42.5,45,47.5,54.4,58.92,64.56,68.57];
     if(t)g+=centered(45,t+d*.934,1.041,.16,amber,light,.023);
     for(const s of panels){
       g+=centered(s,t+d*.863,1.74,.204,deep,cyan,.033);
       for(let i=0;i<(t?6:3);i++)g+=centered(s+(t?.24*i-.6:.48*i-.48),t+d*.837,.163,.117,t?light:amber,'none',0,.014);
     }
   }
 }
 return '<g pointer-events="none">'+g+'</g>';
}

const areas={
 crew:[27,-18.7,80,18.4],
 service:[34.4,-11.33,74.8,19.45],
 upper:[-9.8,29.25,9.8,45.65],
 tubes:[-4,-29,100,29.4],
 watch:[-17.1,29.05,17.1,55.27],
 rescue:[-11.6,59.5,11.6,78.51],
 longitudinal:[-3,-13,99,36],
 transverse:[-24,-9.8,24,27.62],after:[-24,-9.8,24,27.62],
 battery:[-4,-29,100,29.4],
 magazine:[37,-11.7,75,11.7],
 tankage:[27,-15.1,87.5,15.1],
 systems:[26,-21,98,21],
 heat:[28,-20.73,80,20.73],
 access:[24,-17.65,81,17.65]
};
function background(x,y,w,h,f){
 const cut=panels[sheet],rotated=isRotated();
 const step=w>70?5:w>25?2:1;
 let g='';
 for(let s=Math.ceil(x/step)*step;s<=x+w;s+=step)g+=seg(s,y,s,y+h,'#142b3d',w*.00078);
 for(let s=Math.ceil(y/step)*step;s<=y+h;s+=step)g+=seg(x,s,x+w,s,'#142b3d',w*.00078);
 if(cut)return g+cuts();
 if(!rotated) {
   if(sheet!=='service'&&sheet!=='tankage'){
   g+='<g transform="translate(0 -22) scale(0.07142857143)" pointer-events="none">';
   g+=path(D.outline,'#587c92',1.5,'#10283a','fill-rule="evenodd"');
   g+=path(sheet==='access'?D.lower:D.upper,'#365268',.88);
   g+='</g>';
   g+=seg(Math.max(0,x),0,Math.min(96,x+w),0,'#7e99ac',w*.0011,'1 .41 .2 .41');
   }
   if(!zoom){
     const a=y+1.08*f,unit=w>75?10:5;
     for(let i=Math.max(0,Math.ceil((x+.75*f)/unit)*unit);i<Math.min(sheet==='tankage'?75:97,x+w-.55*f);i+=unit){
       g+=txt(i,a,i,f,line)+seg(i,a+.64*f,i,y+h-f*2,'#486478',w*.00094,'.19 .45');
     }
   }
 } else if(!zoom) {
   for(let s=Math.ceil(y/2)*2;s<y+h-3.08*f;s+=2){
     g+=txt(x+.75*f,s,s,f,line)+seg(x+1.62*f,s,x+2.57*f,s,line,.033);
   }
 }
 return g;
}
// Permanent labels live on leaders in the margins. Positioning is independent
// of the selected station. Enlarged views keep a scale and selection legend.
function lettering(row,f){
 if(zoom)return '';
 let g='';
 function key(x,y,t,X=x,Y=y,u=.95){
    const size=f*u;
    if(X!==x||Y!==y){
      g+=seg(x,y,X,Y,'#a1bbc8',f*.061)+dot(X,Y,f*.096,light,'none');
    }
    g+=centered(x,y,size*(t.length*.624+.63),size*1.216,paper,'none',0,.028);
    g+=txt(x,y,t,size,light);
 }
 if(sheet==='crew'){
    key(35.75,-14.17,'STBD CABIN',37.1,-5.5);
    key(35.75,14.17,'PORT CABIN',37.1,5.5);
    key(41.53,-5.19,'BRIDGE',43.76,-2.5);
    key(46.45,-15.07,'CASUALTY STATION',51.1,-13.69);
    key(45.49,15.07,'RELIEF BRIDGE',51.1,13.69,.87);
    key(57.54,-13.42,'BYPASS S',56.6,-8.8);
    key(57.54,13.42,'BYPASS P',56.6,8.8);
    key(73.18,-13.02,'SIGNALS OFFICE',74,-7.96);
    key(73.18,13.02,'DAMAGE CONTROL',74,7.96);
    key(56.55,0,'SPINE');
 }else if(sheet==='watch'){
    key(-7.14,30.43,'PORT  /  BED B1P');
    key(7.14,30.43,'STARBOARD  /  BED B1S');
    key(0,31.4,'↑ BOW');key(0,33.08,'SLED');key(0,34.34,'RECEIVER');
    key(-8.14,40.44,'GALLEY',-6.69,38.41);
    key(8.14,40.44,'MEDICAL BAY',7.16,38.66);
    key(0,39.07,'JUNCTION');
    key(0,37.71,'↑ D2');
    key(-10.64,43.02,'BRIDGE PASSAGE',-4.74,44.75);
    key(-10.64,46.61,'PORT SHUTTER',-3.9,45.35);
    key(-10.64,49.05,'AFT REPEATER',-2.46,49.54);
    key(10.64,43.02,'BOW WINDOW',2.34,43.94);
    key(10.64,46.61,'BRIDGE',3.96,46.61);
    key(10.64,49.05,'COMMON PLOT',2.46,49.54);
    key(-12.64,52.96,'RELIEF BRIDGE',-14.16,51.83);
    key(11.28,52.96,'CASUALTY STATION',13.61,51.68);
    key(0,52.96,'CONVERTER AISLE',0,51.1);
 }else if(sheet==='tubes'){
    key(12,-15.45,'OUTER RAIL',12,-8.64);
    key(31.71,-19.8,'CROSSOVER',31.71,-8.64);
    key(49.7,-22.87,'CONVERTER',51.47,-16.46);
    key(65,-22.87,'WING',69.52,-20.44);
    key(81,-20.1,'TORCH',81.49,-15.99);
    key(84,-10.9,'STARTER',85.45,-4.61);
    key(12,13.87,'INBOARD RAIL',13,3.425);
    key(24.14,17.9,'RANGE BAY',26.8,10.08);
    key(37,20.21,'PICKET',37,13.15);
    key(50,20.21,'ARRAY',51.47,12.25);
    key(62,22.5,'HEAT',62,16.46);
    key(72.34,12.6,'FIELD',72.34,7.74);
    key(86.64,8.55,'TRANSOM',88.74,1.46);
    key(44.5,3.61,'D2',44.5,0);
 }else if(sheet==='service'){
    key(38.47,-7.73,'D2 / SERVICE');
    key(38.47,-4.9,'LADDERS',37.86,-1.8);
    key(45.8,-4.58,'STBD FEED GALLERY',51.08,-6.3);
    key(45.8,4.58,'PORT FEED GALLERY',51.08,6.3);
    key(66.2,-7.13,'WATER RECOVERY',61.88,-6.43);
    key(66.2,7.13,'AIR RECIRCULATION',61.88,6.43);
    key(71.35,-4.94,'DOWN',71.24,0);
    key(39.68,10.51,'D3 / UPPER');
    key(47.19,10.51,'FWD MIXED',48.84,11.44);
    key(56.65,10.51,'AFT MIXED',55.95,11.44);
    key(66.72,10.51,'STRIKE',66.26,11.38);
    key(72.32,10.51,'DOWN',71.24,14);
 }else if(sheet==='upper'){
    key(-5.2,30.46,'PORT  /  RECREATION');
    key(5.2,30.46,'STBD  /  CRAWLER ASSEMBLY');
    key(0,30.46,'↑ BOW');
    key(0,32.05,'HEADSET',-5.64,31.62,.89);
    key(0,33.25,'ASSEMBLY JIG',5.43,31.73,.89);
    key(0,34.41,'CYCLE',-6.72,34.17);
    key(0,35.57,'PRINTER',5.62,35.98);
    key(0,37.89,'↓ D2');
    key(0,44.03,'↓ STRIKE');
    key(-5.25,44.03,'RELIEF CABIN');
    key(5.25,44.03,'RESCUE CABIN');
    key(-5.51,40.43,'MESS',-6.28,38.51);
    key(5.51,40.43,'FABRICATION',7.05,37.78);
 }else if(sheet==='rescue'){
    key(-5.37,60.56,'PORT  /  DAMAGE CONTROL');
    key(5.37,60.56,'STBD  /  SIGNALS OFFICE');
    key(0,60.56,'↑ BOW');
    key(0,64.4,'LIFT');
    key(0,68.61,'DOCK');
    key(-4.47,71.61,'EVA ROOM',-3.28,66.52);
    key(4.47,71.61,'WORKSHOP',3.26,66.44);
    key(-4.5,74.66,'DAMAGE CONTROL',-7.4,74.66);
    key(4.5,74.66,'SIGNALS OFFICE',7.4,74.66);
 }else if(sheet==='longitudinal'){
    key(12.97,6.49,'FIXED BORE',14,0);key(33.82,6.49,'B1P',33.3,1.56);
    key(50,6.49,'B6P',47.2,-2.19);key(69,6.49,'STRIKE',66,-2.78);
    key(33,30.01,'PICKET',36,23.4);key(51.1,30.01,'CROSSING',51.1,24.7);
    key(66,30.01,'SHIELD BUS',65,24.1);key(82,30.01,'TORCH',83,22.64);
 }else if(sheet==='transverse'){
    key(-12,5.94,'WATER',-11.38,1.68);key(-3.86,5.94,'BED B1P',-3.29,1);
    key(3.86,5.94,'BED B1S',3.29,1);key(12,5.94,'WATER',11.38,1.68);
    key(-12.52,24.11,'CONVERTER',-11,19.65);key(0,24.11,'BRIDGE PASSAGE',-2.5,20.52);
    key(12.52,24.11,'CAPACITORS',14,19.21);
    key(0,-4.9,'RECEIVER',0,-1.7);key(0,12.17,'RELIEF CABIN',-3.12,15.34);
 }else if(sheet==='after'){
    key(0,6.22,'LIFT',0,3.36);key(-8.26,6.22,'LOCKERS',-7.73,1.2);
    key(8.26,6.22,'B5S',5.5,1.77);key(15.96,6.22,'PULSE',15,18*.01);
    key(0,-5.22,'STRIKE CELLS',3.43,-2.1);
    key(-12.43,23.62,'PORT TORCH',-12.43,18.21);
    key(0,23.62,'JUMP DRIVE',0,18.9);key(12.43,23.62,'STBD TORCH',12.43,18.21);
 }else if(sheet==='battery'){
    key(11.44,0,'SLED');key(28,-16.49,'BREECH',28.9,-5.8);
    key(15,16.91,'EM FACE',15.88,12.16);key(41.54,20.64,'UPPER TWIN',43.39,13.19);
    key(66.03,24.18,'LOWER TWIN',65.38,9.83);key(86,-23.33,'TRACKER',71.2,-22);
    key(54,0,'MAGAZINES');
 }else if(sheet==='magazine'){
    key(47.43,0,'FWD   2 × 6');key(56.65,0,'AFT   2 × 36');key(67.05,0,'STRIKE   2 × 24');
 }else if(sheet==='access'){
    for(const d of [-1,1]){
      key(33.35,d*7,'PAD 1',31.68,d*3.05);key(50.75,d*14,'RODS',47.2,d*11);
      key(53.8,d*8.88,'PAD 2',53.8,d*11.6);key(75.75,d*14.37,'PAD 3',75.75,d*6.3);
      key(36,d*13.38,'FUEL SCOOP',36.57,d*10.38);
      key(44,d*3.07,d>0?'CARBON':'WATER',43.37,d*6.5);
    }
    key(60,-3.36,'BOARDING LIFT',64.415,0);key(73,3.67,'COLLAR',68.61,0);
 }else if(sheet==='systems'){
    key(35,-14.6,'CAPACITORS',44,-14.01);key(38,14.27,'POWER BUS',44,1.24);
    key(71.24,-17.86,'FEED INLET',68.75,-11);
 }else if(sheet==='tankage'){
    key(34.87,0,'POTABLE',32.61,-11.3);key(66.61,0,'AFT PAIR',66.61,-4.6);
    key(46.65,0,'BRIDGE');
    key(80.83,-10.16,'D3  /  B6');
    key(80.83,10.16,'S 43.84–47.82');
    key(80.83,0,'50 t EACH');
 }else if(sheet==='heat'){
    key(45.59,-14.5,'HEAT STORE',64.8,-11.28);key(49.24,14,'TEMPERATURE LIFT',64.8,14.8);
 }
 return '<g pointer-events="none">'+g+'</g>';
}
function draw(row){
 const focus=document.activeElement===$('chart').firstElementChild;
 const [left,top,right,bottom]=areas[sheet];
 const [l,t,r,b]=projection(row),rot=isRotated();
 let x=left,y=top,w=right-left,h=bottom-top;
 const narrow=$('chart').clientWidth>0&&$('chart').clientWidth<525;
 if(zoom){
   const cx=rot?-(t+b)/2:(l+r)/2,cy=rot?(l+r)/2:(t+b)/2;
   const aspect=narrow?1.18:1.75;
   w=Math.min(w,Math.max(5.66,1.58*(rot?b-t:r-l),1.65*aspect*(rot?r-l:b-t)));
   h=w/aspect;
   x=clamp(cx-w/2,left,Math.max(left,right-w));y=clamp(cy-h/2,top,Math.max(top,bottom-h));
 }
 // Reserve the larger mobile scale rail and station ruler outside the drawn zones.
 if(narrow&&!zoom){
   h+=w*.026;
   if(!rot&&!panels[sheet]){y-=w*.012;h+=w*.012;}
 }
 const unit=w*(narrow?.022:.0171);
 const head=w*(narrow?.0305:.019),scale=w>65?10:w>26?5:w>12?2:1;
 labelBottom=zoom?y+h-head*1.69:Infinity;
 let g='<svg xmlns="http://www.w3.org/2000/svg" tabindex="0" role="group" aria-label="'+esc(sheets[sheet][0])+' drawing. Arrow keys select a part. Enter inspects." viewBox="'+[x,y,w,h].map(round).join(' ')+'"><title>Vigilant R15 · '+esc(sheets[sheet][0]+' · '+row.label)+'</title>';
 g+='<defs><pattern id="hatch" width=".43" height=".43" patternUnits="userSpaceOnUse">'+rect(0,0,.43,.43,'#102b3c','none',0,0)+seg(0,.43,.43,0,'#24465c',.049)+'</pattern>';
 g+='<pattern id="pellets" width=".43" height=".43" patternUnits="userSpaceOnUse">'+dot(.11,.11,.072,'#577e93','none')+dot(.32,.32,.066,'#577e93','none')+'</pattern>';
 g+='<pattern id="floor" width=".23" height=".23" patternUnits="userSpaceOnUse">'+seg(0,.23,.23,0,'#497586',.048)+'</pattern></defs>';
 g+=rect(x,y,w,h,paper,'none',0,0)+background(x,y,w,h,unit);
 if(rot)g+='<g transform="rotate(90)">';
 g+=additional();
 for(const q of items[sheet])if(q.shape!=='gate')g+=part(q,q===row);
 g+=details(row);
 for(const q of items[sheet])if(q.shape==='gate')g+=door(q,q===row);
 if(rot)g+='</g>';
 g+=lettering(row,w*(narrow?.025:.0171));
 // The lower rail always displays a paper scale, orientation and selection.
 const low=y+h-head*.83,x0=x+head*.65;
 const legend=panels[sheet]?(sheet==='longitudinal'?'PORT':'FWD'):rot?'↑ BOW':'↑ STBD';

 const guide='S '+n((row.a+row.b)/2,2);
 const space=(w-scale)/head-7.5;
 const text=row.label.length*.61+legend.length*.61+3.4<space?row.label:guide;
 g+='<g pointer-events="none">'+rect(x,low-.86*head,w,head*1.72,paper,'none',0,0);
 g+=seg(x0,low,x0+scale,low,light,head*.091);
 for(const q of [x0,x0+scale])g+=seg(q,low-head*.28,q,low+head*.28,light,head*.078);
 g+=txt(x0+scale+head*.48,low,scale+' m',head,light,'start');
 g+=txt(x+w*.522,low,text,head,amber);
 g+=txt(x+w-head*.6,low,legend,head,cyan,'end')+'</g></svg>';
 $('chart').innerHTML=g;
 $('zoom').setAttribute('aria-pressed',String(zoom));$('zoom').textContent=zoom?'Fit drawing':'Enlarge part';
 if(focus)$('chart').firstElementChild.focus({preventScroll:true});
}

for(const [key,s] of Object.entries(sheets)){
 const btn=document.createElement('button');btn.textContent=s[0];btn.dataset.sheet=key;
 btn.onclick=()=>{zoom=false;show(key,s[2]);};
 $('sheets').append(btn);
}
let sheet='',choice='',zoom=false;
function findPart(id){return items[sheet].find(v=>v.id===id)}
// Resolve the service card by its actual bank or fitting. Tank codes reuse
// battery numbers, so each copied section preserves its sheet of origin.
function serviceStop(row){
 const id=row.id;
 if(row.kind==='cell')return 'svc'+id[0].toLowerCase()+id.slice(1).replace(/\d+$/,'');
 if(row.origin==='battery'){
   const side=id.slice(-1),prefix=id.slice(0,-1);
   if(row.kind==='sensor')return 'svctrack'+['Fore','Outboard','Quarter','Aft','Upper','Lower'][Number(id[1])-1]+side;
   if(row.kind==='em')return 'svcem'+['Fore','Waist','Quarter'][Number(id[1])-1]+side;
   if(prefix==='breech'||prefix==='yoke')return 'svcfixed'+side;
   return 'svc'+(id==='receiver'?'sled':id);
 }
 if(row.origin==='access')return 'svc'+id.replace('intake','scoop').replace(/^react([PS])2$/,'react2$1');
 if(/^jt/.test(id)){
   const stop={bow:'fixed',waist:'emWaist',wing:'torch',keel:'trackAft'}[id.slice(2,-1)];
   return 'svc'+stop+id.slice(-1);
 }
 const named={
   command:'01-C09',pilot:'01-C09',navigation:'01-C09',captain:'01-C09',watchPDoor:'01-C09',watchSDoor:'01-C09',
   systems:'01-C09',sensor:'01-C09',operations:'01-C09',fore:'01-C01',junction:'01-C01',approach:'01-C02',spine:'01-C04',
   crossP:'01-C01',crossS:'01-C01',foreDoor:'01-C01',splitForeDoor:'01-C03',splitAftDoor:'01-C05',
   liftInDoor:'01-C06',liftAftDoor:'01-C07',dockInDoor:'01-C08',
   dogleg:'01-P13',turn:'01-P13',passagePDoor:'01-P13',stationP:'01-P02',stationS:'01-S02',crossing:'01-C03',alcovePDoor:'01-P07',alcoveSDoor:'01-S07',
   reliefHelm:'01-P07',reliefDefence:'01-P07',
   lift:'01-C06',drivewatch:'01-C08',serviceFore:'02-C01',serviceDeck:'02-C02',airPlant:'02-P02',reclaim:'02-S02',
   companion:'03-C01',topside:'03-C02',strikeWatch:'03-C02',ladderA:'02-C03',ladderTop:'03-C03',
   reliefBerths:'03-P09',dryStore:'03-S09',mess:'03-P01',board:'03-P01',exercise:'03-P02',quiet:'03-P02',fabrication:'03-S01',
   printer:'03-S01',lathe:'03-S01',materials:'03-S01',droneline:'03-S02',chassis:'03-S02',
   droneTest:'03-S02',parts:'03-S02'
 };
 if(named[id])return named[id];
 const door=id.match(/^(cabin|wash|plant|north|south|aft|work|annex|office)([PS])Door$/);
 if(door)return '01-'+door[2]+{cabin:'03',wash:'04',plant:'06',north:'08',south:'08',aft:'09',work:'10',annex:'11',office:'12'}[door[1]];
 const side=id.at(-1),name=id.slice(0,-1);
 if(!['P','S'].includes(side))return '';
 if(name==='gallery')return '02-'+side+'01';
 if(name==='ladder')return '02-C01';
 if(name==='craft')return 'svcpicket'+side;
 if(name==='torch'||name==='inlet')return 'svctorch'+side;
 const room={crew:'01',cab:'03',bunk:'03',wash:'04',fit:'05',plant:'06',out:'07',bypass:'08',aft:'09',work:'10',resupply:'11',stock:'10',gear:'10',post:'12'}[name];
 return room?'01-'+side+room:'';
}
for(const rows of Object.values(items))for(const row of rows)row.stop=serviceStop(row);
function show(key,id,write=true){
 if(!Object.hasOwn(sheets,key))key='crew';
 const changed=key!==sheet;
 sheet=key;
 const row=findPart(id)||findPart(sheets[key][2]);choice=row.id;
 if(changed){
   $('part').replaceChildren(...items[key].map(v=>{const option=new Option(v.label,v.id);option.dataset.view=v.view;option.dataset.stop=v.stop;return option}));
   for(const btn of $('sheets').children)btn.setAttribute('aria-pressed',String(key===btn.dataset.sheet));
   $('sheetlabel').textContent='R15 / '+String(Object.keys(sheets).indexOf(key)+1).padStart(2,'0')+' · '+sheets[key][0];
   $('caption').textContent=sheets[key][1];
 }
 $('part').value=choice;
 const link='#plans?'+(key==='tankage'?'tank='+choice:'sheet='+key+'&part='+choice);
 if(write&&location.hash!==link)history.replaceState(null,'',link);
 const centre=row.seat?.x??(row.x1+row.x2)/2,s=row.seat?.s??(row.a+row.b)/2;
 const dims=[row.b-row.a,row.x2-row.x1,...(row.z1!==row.z2?[row.z2-row.z1]:[])].map(v=>n(v,3)).join(' × ');
 const records=[['Station',n(s,3)+' m'],['Offset',Math.abs(centre)<.001?'Centreline':n(Math.abs(centre),3)+' m '+(centre<0?'P':'S')]];
 if(row.seat?.yaw)records.push(['Orientation',Math.abs(row.seat.yaw)===180?'Facing aft':Math.abs(row.seat.yaw)+'° inboard']);
 if(row.seat?.lift)records.push(['Seat height',n(Math.abs(row.seat.lift)*1000,0)+' mm '+(row.seat.lift>0?'above':'below')+' nominal']);
 if(row.seat?.step)records.push(['Platform rise',n(row.seat.step*1000,0)+' mm']);
 if(row.net)records.push(['Working liner',n(.95*row.net)+' m³'],['Graphite',n(row.graphite)+' t'],['Torch water',n(row.litres,0)+' L'],['Combined',n(row.load)+' t']);
 else if(!row.datum&&!row.axis)records.push([row.z1===row.z2?'Datum':'Height',row.z1===row.z2?n(row.z1,2)+' m':n(row.z1)+' to '+n(row.z2)+' m']);
 const dimensionName=row.axis?'Bore run':row.datum?'Elevation at reference point':row.kind==='scoop'?'Mouth height × width':row.kind==='gear'?'Pad length × width':row.shape==='circle'?'Ring diameter':row.z1!==row.z2?'Length × width × height':'Length × width';
 $('record').innerHTML='<h3>'+row.label+'</h3><p>'+row.reason+'</p><dl class="values">'+records.map(([l,r])=>'<div><dt>'+l+'</dt><dd>'+r+'</dd></div>').join('')+'</dl><span class="label">'+dimensionName+'</span><p class="dimension">'+(row.axis?n(row.b-row.a):row.datum?n(row.z1,3):row.shape==='circle'?n(row.x2-row.x1,3):dims)+' m</p>';
 $('inspect').href='../index.html#'+row.view;
 $('approach').href='service.html'+(row.stop?'#'+row.stop:'');
 $('approach').textContent=row.stop?'Trace access route ↗':'Find a service route ↗';
 draw(row);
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
 save(new XMLSerializer().serializeToString(clone),'image/svg+xml','Vigilant-R15-'+sheet+'-'+choice+'.svg');
};
$('manifest').onclick=()=>save(['code,station_m,starboard_m,net_liner_m3,working_m3,capacity_t,graphite_t,water_litres,loaded_t',...tanks.map(t=>[t.id,...[(t.a+t.b)/2,(t.x1+t.x2)/2,t.net,.95*t.net,t.cap,t.graphite,t.litres,t.load].map(v=>v.toFixed(6))].join(','))].join('\r\n'),'text/csv','Vigilant-R15-torch-beds.csv');
function readHash(){
 const [page,query]=location.hash.slice(1).split('?');
 if(page!=='plans'&&sheet)return;
 const params=new URLSearchParams(query),tank=params.get('tank'),key=tank?'tankage':params.get('sheet')||'crew';
 let part=tank||params.get('part');
 const old=key==='magazine'&&/^Forward([PS])(0[1-9]|[12][0-9]|30)$/.exec(part);
 if(old)part='Forward'+old[1]+(31+(Number(old[2])-1)%6);
 zoom=false;show(key,part,!!old);
 if(old)$('record').querySelector('p').prepend('This cell was removed. Showing the surviving position in its column. ');
 if(page==='plans'&&query)requestAnimationFrame(()=>$('plans').scrollIntoView());
}
window.addEventListener('hashchange',readHash);readHash();
let smallChart=$('chart').clientWidth<525;
if('ResizeObserver' in window)new window.ResizeObserver(()=>{
 const small=$('chart').clientWidth<525;
 if(small===smallChart)return;
 smallChart=small;
 draw(findPart(choice));
}).observe($('chart'));
})();
