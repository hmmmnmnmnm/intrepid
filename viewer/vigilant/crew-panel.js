import {berths,berthFeed,d8Status,exceptions} from './crew.js'

export function stationText(o,id,name){
  const work=o.crew.work[id],run=o.jobs[id],d=o.crew.d8
  if(id==='ROLLER')name=d.chassis?'04 · Loaded test':'Calibrate · empty rollers'
  return (run?'Stop · ':work?.held?'Resume · ':'')+name+(work?.done?' · complete':run||work?.held?' · '+Math.ceil(run||work.held)+' s':'')
}
const whichSpace={
  workshop:['workshop','chassis','droneline','fabrication','droneTest','lathe','printer','parts','companion','materials','bench','crawlerBay'],
  mess:['galley','pantry','mess','board','ladderP','serviceFore'],
  privacy:['berth','berths','shutter','reliefBerths','wash','washS']
}
export function crewRoom(id){
  return Object.keys(whichSpace).find(k=>whichSpace[k].includes(id))
}

export function crewControls(s,jobs,{heading,action,go,row,live,toggleButton,gauges}){
  const o=s.os,{d8:d,work,privacy:p,meal:m,cargo:c}=o.crew
  const group=crewRoom(s.id)
  const section=(key,title,legend,contents)=>'<details class="scs-drill"'+(key===group?' open':'')+'><summary>'+title+'<small>'+legend+'</small></summary>'+contents+'</details>'
  const line=read=>'<p>'+live(read)+'</p>'
  const gate=(id,label,screen=false)=>{
    const a=s.gateIndex[id]
    if(!a)return ''
    return toggleButton('gate:'+id,live(()=>label+' · '+(a.progress>0&&a.progress<1?'Moving':screen?(a.open?'Drawn':'Open'):(a.open?'Open':'Shut'))),()=>a.open)
  }
  const station=id=>{
    const [name,view]=jobs[id]
    return row(toggleButton('job:'+id,live(()=>stationText(o,id,name)),()=>!!o.jobs[id]),go(view,'Visit'))
  }
  const step=(id,label)=>toggleButton('d8:'+id,label,()=>d[id])
  const workshop=section('workshop','D8 replacement drill',live(()=>d.fleet+' / 6 ready'),
    '<p>Replace one damaged unit. The fixtures show each build stage. The drill draws on one set of spares.</p>'+
    gauges([['Frame',()=>d.stock.frame],['Spare track',()=>d.stock.track],['Logic kit',()=>d.stock.kit],
      ['Pin blank',()=>work.SPINDLE.stock],['Pin pairs',()=>d.stock.pins],['Serial',()=>d.serial||'—']])+
    heading('D3 workshop','Shut doors and guards')+
    row(gate('shopGuard','Dust door'),gate('shop','Assembly'))+
    row(gate('latheGuard','Spindle guard'),gate('printGuard','Print guard'))+
    station('SPINDLE')+
    row(step('chassis','01 · Chassis'),step('drive','02 · Drive'),step('link','03 · Link'))+
    row(go('chassis','Frame jig'),go('droneline','Assembly'),go('parts','Bins'))+
    heading('Acceptance',live(()=>d.test||'Untested'))+
    station('ROLLER')+
    row(action('d8:tension','Re-tension'),action('d8:serial','Record serial'),action('d8:charge','Charge'))+
    line(()=>d8Status(o))+
    gauges([['Reverse',()=>Math.floor(d.reverse)+' / 15 s'],['Charge',()=>Math.floor(d.charge)+'%'],['Location',()=>d.location||'—']])+
    row(action('d8:hoist','Hoist to D1'),go('companion','Landing'),action('d8:receive','Receive'),go('workshop','D1 bench'))+
    '<p>Fold the toolhead. Pack the D8 nose up. Keep the starboard forward well clear. A runner takes the case to the workshop. Sign for it there once the plugs close.</p>'+
    heading('Impeller order',live(()=>work.DEPOSITION.stock+' blank left'))+
    station('DEPOSITION')+
    '<p>Independent job · 12 vanes. Keep both workshop doors shut and return air on for extraction.</p>')
  const mess=section('mess','Meal drill',live(()=>m.served+' / 10 served'),
    '<p>Seal five boxes in the galley. Keep one hand on the ladder. Climb twice with E, then serve three hot plates and two more at the mess. Repeat for the second sitting.</p>'+
    line(()=>m.deck==='mess'?'D3 · two boxes left at the mess':m.deck?'Sealed · '+({deck:'D1 · climb to service',service:'D2 · climb to mess',upper:'D3 · ready to serve'})[m.deck]:
      m.served===10?'Both sittings complete.':'Sitting '+(1+m.served/5)+' · collect at D1.')+
    row(action('meal:pack','Pack five'),action('meal:serve',live(()=>m.deck==='mess'?'Serve two':'Serve three')))+
    row(go('galley','Galley'),go('ladderP','Ladders'),go('mess','Mess')))
  const selected=()=>berthFeed(s,p.berth),seconds=()=>p.signals[p.berth]?.seconds
  const privacy=section('privacy','Berth feed drill','10 sleepers',
    '<p>Choose a sleeper to inspect the simulated picture and sound channels. Each shutter cuts both feeds. Priority signals still reach the assigned bunk.</p>'+
    [1,6].map(start=>row(...berths.slice(start-1,start+4).map((_,i)=>{
      const n=i+start
      return toggleButton('privacy:'+n,String(n).padStart(2,'0'),()=>p.berth===n)
    }))).join('')+
    heading(live(()=>'Berth '+String(p.berth).padStart(2,'0')+' · '+berths[p.berth-1]),live(()=>p.berth<=6?'D1':'D3'))+
    gauges([['Picture',()=>selected().picture||'Off'],['Sound',()=>selected().audio||'Off'],['Signal',()=>selected().priority.toUpperCase()||'Quiet']])+
    row(action('privacy:shutter',live(()=>s.gateIndex['privacy'+p.berth]?.open?'Open shutter':'Draw shutter')),gate('privacyWash','D3 wash',true))+
    heading('Priority test','10 seconds')+
    row(action('privacy:breach',exceptions.breach),action('privacy:fire',exceptions.fire))+
    row(action('privacy:acute',exceptions.acute),action('privacy:call',live(()=>'Call '+berths[p.berth-1])))+
    row(action('privacy:clear','Acknowledge'))+
    line(()=>selected().priority?exceptions[selected().priority]+' · delivered to '+berths[p.berth-1]+(seconds()?' · '+Math.ceil(seconds())+' s':''):'No priority traffic.'))
  return heading('Crew drills','Simulation')+workshop+mess+privacy+
    heading('Station demos','30 seconds')+['MEDICAL','LOAD','LIBRARY'].map(station).join('')
}
