// The viewer and the illustrated chapter share the same R15 fit. Power figures
// are allocations in the watchbook's cover drill, never ratings per barrel.
export const weapons = [
  {
    id:'hammerfall', name:'Hammerfall', title:'Hammerfall shield ram',
    role:'Vigilant can launch her bow shield to catch a salvo meant for Intrepid or try to break another ship’s shield.',
    facts:[['Sled width','4.50 m'],['Full charge','14.4 TWh'],['At 300 GW','48 hours · ≈577 g of diamond']],
    notes:[
      ['Launch','The gold-striped sled between the bow guns carries the shield projector and its own power supply. During launch, a crescent of shield takes the hit and the sled turns clear under its own thrust.'],
      ['Recovery','Vigilant loses her forward shield as soon as the sled leaves. The pickets guide it home to two recovery drums in the centreline receiver. The crew inspect the latches and emitter before restoring the bow shield.'],
      ['Second discharge','The ram needs a fresh charge even after the bow shield returns. In Mission → Operations, try a discharge, recover the sled and confirm inspection. The drill tracks the recharge cost. The shield impact remains a design proposal.']
    ],
    views:{withdrawal:'Sled clear',hammerfall:'Cradle',receiver:'Recovery gear'},
    alt:'The gold-striped projector sled clear of the bow, between the two fixed railguns',
    service:'svcsled', plan:'battery&part=sled', related:['#patrol','Recharge budget']
  },
  {
    id:'fixed', name:'Bow guns', title:'Cold Bore railguns',
    role:'Vigilant aims her two heavy railguns by turning the whole ship. The bores stay parallel on either side of Hammerfall.',
    facts:[['Fixed barrels','2'],['Axis spacing','11.80 m'],['Support','11 saddles per tube']],
    notes:[
      ['Inside the bow','Each bore runs 5.90 m from the centreline. Follow the tube aft through its transverse saddles to the breech at station 30.55. The paired hard points take the load into the hull framing.'],
      ['On escort','Turning the bow also turns the shield and changes the scout’s position relative to every mount. The turrets can cover a crossing while the helm holds the formation. All ten rail barrels share the 90 GW rail allocation in the cover drill.']
    ],
    views:{bow:'Bow line',yoke:'Saddles',breech:'Breech'},
    alt:'Two square armoured gun collars flanking the stowed shield sled',
    service:'svcfixedP', plan:'battery&part=yokeP', related:['#guardian','Escort film']
  },
  {
    id:'rails', name:'Twin rails', title:'Low Guard rail turrets',
    role:'Four twin turrets let Vigilant keep her bow on the route home while the guns turn to cover Intrepid.',
    facts:[['Upper pair','R1 · forward'],['Lower pair','R2 · aft'],['Moving barrels','8 on 4 pedestals']],
    notes:[
      ['The R13 refit','Moving each lower rail 1.30 m outboard and the B4 and B5 beam mounts inboard opened more forward bearings. In a level sweep at one-degree intervals, at least one lower rail cleared 350 of 360 bearings, up from 340. Both could cover 188, down from 196.'],
      ['Why the lower guns wait','At 8.13 seconds in Guardian, a B5 beam turret crosses the lower rails’ path. Both R2 mounts hold while the upper guns remain available. The first lower gun fires on a fresh order at 9.29 seconds.']
    ],
    views:{railtrain:'Upper twin',battery:'Battery',bearing:'Lower bearing'},
    alt:'A pair of rail barrels on the low forward port pedestal',
    service:'svcR2S', plan:'battery&part=R2S', related:['#guardian','Watch the interlock']
  },
  {
    id:'missiles', name:'Missiles', title:'Six missile banks',
    role:'Vigilant carries 132 rounds at full load. The 72 interceptors protect the formation. The other 60 positions carry anti-ship and long-range rounds.',
    facts:[['Area interceptors','48'],['Close interceptors','24'],['Anti-ship rounds','12'],['Long-range rounds','48']],
    notes:[
      ['Four mixed banks','Two six-cell strips remain forward. A pair of 36-cell banks sits farther aft. Together they hold the interceptors and anti-ship rounds. In Guardian, four interceptors take the first four incoming missiles. The beam crews take the remaining four.'],
      ['Two deep banks','The long-range rounds need deeper sleeves. Each side of the aft passage holds 24. From Deck 3 the watch can check the indicators without opening a cover. A closed lid can hide an empty or isolated cell.']
    ],
    views:{magazine:'Cutaway',mixed:'Mixed bank',strikeBank:'Deep bank',sleeves:'Sleeves'},
    alt:'Six banks split along the centre passage with gold rims on the two deep banks',
    service:'svcstrikeS', plan:'magazine&part=StrikeS01', related:['#plans?sheet=magazine&part=ForwardP31','Mixed cell plan']
  },
  {
    id:'beams', name:'Beams', title:'Twin beam mounts',
    role:'Six twin mounts above the hull and six below it cover steep approaches and intercept missiles that reach the inner defence.',
    facts:[['Emitters','24 on 12 mounts'],['Upper / lower','B1–B3 / B4–B6 on each side'],['Beam allocation','100 GW across the battery']],
    notes:[
      ['Under the engines','The last pair, B6, looks back beneath the torch housings. The exhaust and the scout can mask parts of that view. Both emitters turn together, while fixed tracking windows keep watching the contact.'],
      ['Behind Intrepid','In the Guardian formation study, only one mount had a clear line at eight of the 2,522 sampled positions 120 m from the scout. Another 156 positions were off limits because of Intrepid. These counts describe the geometry of that formation.']
    ],
    views:{beamguard:'After guard',svcB5S:'B5 isolator',seatOperations:'Defence desk'},
    alt:'The two emitters of the starboard aft beam guard below a torch housing',
    service:'svcB6S', plan:'battery&part=B6S', related:['#picket-watch','Coverage study']
  },
  {
    id:'arrays', name:'EM arrays', title:'Electronic countermeasures',
    role:'The blue panels along Vigilant’s shoulders carry the electronic countermeasures. Each panel looks out in a fixed direction while the gun turrets turn.',
    facts:[['Fixed faces','3 per flank · 6 total'],['Segment drivers','8 per face'],['Array allocation','110 GW across all six']],
    notes:[
      ['Along the flank','On either side, the forward, waist and quarter faces sit at different points on the shoulder. The waist face sits lower than the other two. A cold plate carries heat away from the segment drivers behind each face.'],
      ['Shared power','The arrays compete with the shield, guns and torches for converter output. The design leaves interference range and effectiveness open.']
    ],
    views:{emfaces:'Waist array',flank:'Flank',jtwaistS:'Starboard array tube'},
    alt:'Blue electronic countermeasure panels set flush in the starboard shoulder',
    service:'svcemWaistS', plan:'battery&part=E2S', related:['watchbook.html#battery','Power drill']
  },
  {
    id:'decoys', name:'Decoys', title:'Decoy shutters',
    role:'The six small shutters above the blue panel belong to a decoy bank. They release expendable decoys to draw attention away from the formation.',
    facts:[['Cassettes','4 · upper and lower, both sides'],['Channels','6 per cassette'],['Shutters','24 separate from the 132 cells']],
    notes:[
      ['Two systems in one view','The blue array stays in the hull and draws electrical power. The shutter bank above it has an ejector and a removable cassette. Firing a decoy leaves the missile inventory unchanged.'],
      ['On the other side','The handling tray and the cover switch are accessible from inside the hull. The shutter count tells the crew how many channels are fitted. It cannot tell them how many decoys remain.']
    ],
    views:{decoy:'Upper bank',svcdecoyLowerP:'Lower cassette',svcdecoyUpperS:'Upper cassette'},
    alt:'Six shutter openings in the port shoulder above a blue countermeasure panel',
    service:'svcdecoyUpperP', related:['duty.html#reach','Defence inventory']
  },
  {
    id:'tracking', name:'Tracking', title:'Tracking and release',
    role:'Vigilant can see a contact that none of her guns can reach. A remote picket can look past Intrepid while the scout still blocks every local line of fire.',
    facts:[['Hull windows','12 · 6 per side'],['Sensor pickets','2 recoverable craft'],['Watch stations','Sensors and defence']],
    notes:[
      ['Independent bearings','The bow windows look along the fixed guns. Outboard, quarter, aft, upper and lower windows complete each side. Their optics stay fixed as the turrets turn. The watch compares the time of each return with the reports from both pickets.'],
      ['On the bridge','Costa checks identity at the sensor desk. Varga checks the projected track of the scout and the path past the hull. Captain Tan authorises release except in immediate self-defence. The crew recover both pickets before jumping.']
    ],
    views:{picketOut:'Port picket',foreEyes:'Bow window',tracker:'Outboard pair',seatSensor:'Sensor desk'},
    alt:'The port sensor picket flying clear of Vigilant’s shoulder cradle',
    service:'svctrackForeS', plan:'battery&part=T1S', related:['#picket-watch','Escort exercise']
  },
  {
    id:'power', name:'Power and heat', title:'The defence budget',
    role:'The cover drill sets aside 500 GW for defence. The figures below give the power each system draws from the ship during that drill.',
    facts:[['Ship shields','200 GW'],['EM arrays','110 GW'],['Beam battery','100 GW'],['All railguns','90 GW']],
    notes:[
      ['One plant down','Four converters supply 1,800 GW. Allow 40 GW for services and 1,200 GW for the torches. That leaves 60 GW spare at full defence. With one converter offline the same defence order cuts the torch feed to 810 GW. Hammerfall’s stored charge is separate.'],
      ['One minute at full draw','The pulse banks cover short demands. Heat keeps accumulating. At 1,740 GW in the vacuum study, a minute adds 15.6 GJ to a 20 GJ store. Start with 8 GJ already aboard and the store fills in about 46 seconds.']
    ],
    views:{pulse:'Pulse bank',shield:'Switchgear',thermal:'Heat stores'},
    alt:'The pulse bank beside the forward starboard converter in cutaway',
    service:'svcthermalP', related:['#relief-drill','Heat exercise']
  }
]

// Route related cameras and the port and starboard inspection stops to the same sheet.
export function weaponForView(id){
  if(/^svcB[1-6]/.test(id))return 'beams'
  if(/^svcR[12]/.test(id))return 'rails'
  if(/^(svcfixed|jtbow)/.test(id))return 'fixed'
  if(/^(svc(forward|aft|strike)|payload|lids|strikeWatch|topside|wellSlice|spineSlice)/.test(id))return 'missiles'
  if(/^(svcem|jtwaist)/.test(id))return 'arrays'
  if(/^svcdecoy/.test(id))return 'decoys'
  if(/^(svc(track|range|picket|sight)|pickets|coreS)/.test(id))return 'tracking'
  return weapons.find(w=>w.service===id||Object.hasOwn(w.views,id))?.id
}

export const serial = index => String(index+1).padStart(2,'0')
export const facts = w => '<dl>'+w.facts.map(([term,value])=>
  '<div><dt>'+term+'</dt><dd>'+value+'</dd></div>').join('')+'</dl>'
export const notes = w => w.notes.map(([topic,text])=>
  '<p><strong>'+topic+'</strong> '+text+'</p>').join('')
export const references = (w,prefix='') => {
  const links=[['service.html#'+w.service,'Service route'],w.related]
  if(w.plan)links.unshift(['#plans?sheet='+w.plan,'Locate on plan'])
  if(w.id==='rails'||w.id==='beams')links.push(['weapons.html#crossing','Track handover'])
  if(w.id==='power')links.push(['weapons.html#film-ledger','Film ledger'])
  return links.map(([url,name])=>'<a href="'+prefix+(url.startsWith('#')?'index.html':'')+url.replaceAll('&','&amp;')+'">'+name+' ↗</a>').join('')
}
