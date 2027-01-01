import {activeMail,mailNext,mailBrief,mailNotes} from './dead-letter.mjs'
import {caseFor,docketNote,canHear,ruling} from './court.mjs'
import {fourNotes} from './four.mjs'
import {tallyNote,fieldLead,skyCount,notices,ports,witnessNotes} from './whispers.mjs'
import {watchLead,watchNotes} from './shipboard.mjs'
import {fieldWork} from './low-water.mjs'
import {hold,GOODS,PORTS,CAPACITY} from './trade.mjs'
import {bindMarkets} from './freight.mjs'

// The transcript rolls over during a long flight. Reconstruct the notebooks
// from physical discoveries, so a solved clue is always available to read.
const fieldNotes=[
  ['mast','Weather mast','The motor is jammed. The bare signal wire still taps against the casing.'],
  ['fossil','Glass vein','The second pulse starts before the first can reach the end of the seam.'],
  ['resonator','Instrument 27','Three short strokes, two long. The return comes through a disconnected pickup.'],
  ['airlock','Pressure log','At 03:17 the sample vault drew the last air from the crew quarters. The seal held.'],
  ['quarters','Bunk six','Two voices read the same stars in order. Only one pauses for breath.'],
  ['lab','Vacuum bell','The specimen is suspended in a vacuum. The loudspeaker cable is cut.'],
  ['recorder','Black box','One of the voices keeps speaking after the pressure falls to zero.']
]
const tides=[
  ['sounding','Prospector cache','A log of the sea level on a rock without an ocean.'],
  ['skiff','Skiff 12','Salt on the inside of every life vest. Wet sand on the roof.'],
  ['hydrophone','Deep hydrophone','The high tides on two worlds coincide exactly, six years apart.'],
  ['orchard','Glass orchard','When we reversed the rhythm, a sealed diving helmet answered.']
]
const signalRows=[
  ['buoy','Departure log','Caldera Exchange'],
  ['cache','Survey recorder','Far side of the rings'],
  ['reply','Return carrier','Earth orbit']
]

export function chapters(s){
  const f=s.evidence.found,r=s.voyage.records
  const chapter=(title,rows,flags)=>({title,rows:rows.map(([id,name,detail])=>({
    filed:!!flags[id],name,detail:flags[id]?detail:'Awaiting reading'
  }))})
  const all=[]
  if(r.bearing||r.thread)all.push(chapter('The Whispers',witnessNotes(s),r))
  if(r.sable||r.tetherOffer)all.push(chapter('Dead Letter',mailNotes(r),r))
  if(r.lowWater)all.push(chapter('Low Water',tides,r))
  if(s.mode!=='sandbox'||s.charter||Object.keys(f).length){
    all.push(chapter('Vesper',fieldNotes.slice(0,3),f),chapter('Nacre',fieldNotes.slice(3),f))
  }
  if(s.trade?.cell)all.push(chapter('The fourth cup',watchNotes(s),r))
  if(s.mode==='campaign'||s.charter)all.push(chapter('Optional signals',signalRows,s.charter?r:s.mission))
  for(const [place,port] of Object.entries(PORTS)){
    if(!r[place+'-scope']&&!r[place+'-notice'])continue
    all.push(chapter(port.name,[
      [place+'-notice','Notice board',r['charter-'+place]?notices.earth:notices[place]],
      [place+'-scope','Signal telescope',place==='earth'&&r.archive?'Survey sent to Meridian. Three skiffs have asked for the same charts under one registration.':
        place==='deep'&&r.refuge?'Lantern has hidden the survey under a screen of living leaves.':ports[place]]
    ],r))
  }
  return all
}

export function bindCasebook(root,s,radio,make,file=0){
  const nav=make('div','file-nav glass-controls')
  nav.setAttribute('aria-label','Flight records')
  const observations=make('section','scroll journal')
  const jobs=make('section','scroll journal')
  const label=(el,t)=>el.append(make('h4','',t))
  const task=fieldWork(s)
  const r=s.voyage.records
  if(r.sable||r.tetherOffer||s.place==='rings'){
    const labelText=r.wire&&!mailNext(r)&&(r.seal||r.galleyKey)?'Closed file':activeMail(r)&&s.mode==='sandbox'?'Tracking route':'Side investigation'
    label(observations,labelText+'  /  Dead Letter')
    observations.append(make('strong','','DSS Sable'),make('p','',mailBrief(r)))
    if(task&&!task.done&&mailNext(r)&&s.mode==='sandbox'){
      const control=make('div','glass-controls')
      const change=make('button','main',activeMail(r)?'Track Low Water':'Track postal route')
      change.type='button'
      change.dataset.do='trackRoute'
      control.append(change)
      observations.append(control)
    }
  }
  if(task){
    label(observations,task.done?'Closed file  /  Low Water':'Open file  /  Low Water')
    observations.append(make('strong','',task.title),make('p','',task.detail))
  }
  if(r.tern){
    label(observations,'Caldera Maritime   /   41–C')
    const docket=caseFor(s)
    observations.append(make('strong','','The second claimant'),make('p','',docketNote(s,docket)))
    if(docket.rounds.length){
      const minutes=make('details','minutes')
      minutes.append(make('summary','','Hearing record · Intrepid '+docket.ship+' / Vanguard '+docket.rival))
      for(const round of docket.rounds){
        const row=make('div','finding filed')
        row.append(make('b','',round.name),make('span','',round.text+' '+(round.good?'Intrepid':'Vanguard')+' +'+round.points))
        minutes.append(row)
      }
      if(docket.closed)minutes.append(make('p','',ruling(docket)))
      observations.append(minutes)
    }
    if(canHear(s)){
      const bar=make('div','glass-controls'),button=make('button','','Open the docket')
      button.type='button'
      button.dataset.do='court'
      bar.append(button)
      observations.append(bar)
    }
  }
  if(s.mode==='sandbox'&&r.secondWatch){
    label(observations,'Article VI   /   '+(r.tallyHeard?'Decision':'Crew petition'))
    observations.append(make('strong','','Eleven washers'),make('p','',tallyNote(r)))
  }
  const missing=fourNotes(s)
  if(missing){
    label(observations,'Nacre   /   '+(r.fourReceipt?'Signed receipt':'Personal favour'))
    observations.append(make('strong','','The lost probe'),make('p','',missing))
  }
  const skies=skyCount(s)
  if(skies||s.mode==='campaign'||s.charter){
    label(observations,'Intrepid   /   '+(r.secondWatch?'Second watch':skies+' '+(skies===1?'sky':'skies')))
    observations.append(make('strong','','The Whispers'),make('p','',fieldLead(s)))
  }
  const aboard=watchLead(s)
  if(aboard&&aboard.id!=='galleyKey'){
    label(observations,'Aboard Intrepid   /   Optional')
    observations.append(make('strong','','The fourth cup'),make('p','',aboard.hint))
  }
  if(s.mode==='campaign'||s.charter){
    label(observations,'Flight order 41   /   Kestrel-4')
    observations.append(make('strong','','The silence at Tern Basin'),make('p','',!r.tern?
      'A pair of missing surveyors and twelve seconds of wind. Open the field reconstruction to recover the earlier record.':
      (r.directive14?'Directive 14 filed. The Service covers relief tender costs.':'Raw trace sealed aboard. Ship and probe scans run twice as fast.')+
      (r.ternCore?' The entire core is aboard.':'')+(r.ternLog?' The original mast log predates the clamp.':'')+(r.ternCavity?' The cavity lies 810 m below the ledge.':'')+
      (r.ternVoice?' The empty channel holds a second voiceprint. +2 when Intrepid testifies.':'')+(r.ternLead?' Lin has a field lead. +2 on her opening argument.':'')))
    const recovery=make('div','glass-controls'),entry=make('button','',r.tern?'Review Order 41':'Open Order 41')
    entry.type='button'
    entry.dataset.do='basin'
    recovery.append(entry)
    observations.append(recovery)
  }
  const groups=chapters(s)
  if(!groups.length){
    label(observations,'Local survey')
    observations.append(make('p','','Look for a notice board on a concourse or scan the prospector cache in the asteroid belt.'))
  }
  for(const {title,rows} of groups){
    const complete=rows.filter(r=>r.filed)
    label(observations,title+'   ·   '+complete.length+' / '+rows.length)
    for(const note of rows){
      const entry=make('div',note.filed?'finding filed':'finding')
      entry.append(make('b','',note.name),make('span','',note.detail))
      observations.append(entry)
    }
  }
  const t=s.trade, bay=hold(t)
  label(jobs,'Patrol load   ·   '+(CAPACITY-bay.free)+' / '+CAPACITY+' TEU')
  jobs.append(make('strong','',t.credits.toLocaleString('en-US')+' cr on account'))
  const freight=make('div','locks')
  for(let i=0;i<CAPACITY;i++)freight.append(make('i',i<bay.sealed?'reserved':i<bay.sealed+bay.freight?'full':'empty'))
  jobs.append(freight)
  for(const good of GOODS)if(t.cargo[good.id]){
    const row=make('div','finding filed')
    row.append(make('b','',good.name),make('span','',t.cargo[good.id]+' TEU   ·   '+t.cost[good.id]+' cr paid'))
    jobs.append(row)
  }
  if(t.contract){
    const c=t.contract
    label(jobs,'Sealed consignment   ·   '+c.qty+' TEU')
    jobs.append(make('strong','',c.name),make('p','','Due at '+PORTS[c.to].name+'. The port pays '+c.reward+' cr on delivery.'))
  }
  if(mailNext(r)){
    label(jobs,'Route 17   ·   Dead Letter')
    jobs.append(make('p','',mailBrief(r)))
  }
  label(jobs,'Ledger')
  jobs.append(make('p','',t.deliveries+' hauls delivered   ·   '+t.sold+' TEU sold   ·   '+t.profit+' cr net trade'))
  if(!t.contract&&bay.free>1)jobs.append(make('p','','The exchange at each station offers a sealed two-container haul. No deposit required.'))
  const markets=make('section','scroll journal trade-board')
  const panes=[radio,observations,jobs,markets]
  function show(i){
    if(panes[i]===markets&&!markets.firstChild)bindMarkets(markets,s,make)
    panes.forEach((p,j)=>{
      p.hidden=j!==i
      nav.children[j].setAttribute('aria-pressed',String(i===j))
    })
  }
  for(const [i,name] of ['Radio','Case file','Cargo','Markets'].entries()){
    const b=make('button','',name)
    b.type='button'
    b.dataset.file=String(i)
    b.addEventListener('click',()=>show(i))
    nav.append(b)
    panes[i].tabIndex=0
    panes[i].setAttribute('aria-label',name)
  }
  root.append(nav,...panes)
  show(panes[file]?file:0)
}
