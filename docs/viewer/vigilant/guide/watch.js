// These calculations are self-contained so the handheld copy works without a network.
'use strict';
(() => {
const $=id=>document.getElementById(id), S=window.STUDY;
const n=(v,k=2)=>v.toLocaleString('en-US',{minimumFractionDigits:k,maximumFractionDigits:k});
const values=rows=>'<dl class="values">'+rows.map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+value+'</dd></div>').join('')+'</dl>';
const readout=(left,value,right,sub)=>'<div class="totals"><div><span class="label">'+left+'</span><strong>'+value+'</strong></div><p>'+right+'<br><b>'+sub+'</b></p></div>';
const columns=(first,second)=>'<div class="manifest">'+[first,second].map(([title,total,rows])=>'<div><h3>'+title+'</h3><p>'+total+'</p>'+values(rows)+'</div>').join('')+'</div>';
const note=s=>'<p class="limit-line">'+s+'</p>';
const warn=(ok,text)=>'<span class="'+(ok?'pass':'fail')+'">'+text+'</span>';
function connect(id,refresh,units){
 const form=$(id);
 function recalc(){
  const args=Object.fromEntries(new FormData(form).entries());
  for(const field of form.querySelectorAll('input[type=range]')){
   const v=Number(field.value);args[field.name]=v;
   field.parentElement.querySelector('b').textContent=String(v)+units[field.name];
  }
  refresh(args);
 }
 form.addEventListener('input',recalc);
 form.addEventListener('reset',()=>requestAnimationFrame(recalc));
 form.onsubmit=e=>e.preventDefault();
 recalc();
}
// The same H2/He carrier mixture and methane volume percentages as SC-07's field.mjs.
const atmospheres={jupiter:[.20,.86],saturn:[.47,.90],neptune:[5,.85]};
connect('collector',a=>{
 const [mol,h]=atmospheres[a.giant],x=mol/100,methane=16.043;
 const gasFraction=x*methane/(x*methane+(1-x)*(h*2.016+(1-h)*4.003));
 const total=1200*(1-a.remaining/100),c=total*.51/.999118,water=total-c;
 const feed=c*methane/12.011,raw=feed/(gasFraction*a.capture/100),source=water*100/a.yield;
 const crack=feed/2.5,gas=raw/100,time=Math.max(crack,gas),scout=Math.max(feed/5,gas),hours=source/20;
 const desc=total===0?'No pickup needed':crack>gas?'Methane cracker':'Gas separator';
 $('pickup').innerHTML=readout('Combined pickup',n(total,1)+' t','Controlling gas stage',desc)+columns(
  ['Graphite pellets',n(c)+' t',[['Methane by volume',n(mol)+'%'],['Raw atmosphere',n(raw,1)+' t'],['Pure methane',n(feed)+' t'],['Hydrogen from cracker',n(feed-c)+' t'],['Vigilant · gas pass',n(time,1)+' h'],['Intrepid · same parcel',n(scout,1)+' h']]],
  ['Torch water',n(water)+' t',[['Raw pickup',n(source)+' t'],['Held concentrate',n(source-water)+' t'],['Water to load',n(water*1000/.9982,0)+' L'],['Water stop',n(hours,1)+' h'],['Both stops',n(hours+time,1)+' h'],['Departure order','1,200 t']]]
 )+note((a.remaining<20?warn(false,'Below the 20% arrival reserve. '):'')+'Allow 100 t/h of atmosphere through separation in parallel with the 2.5 t/h cracker. The separate water stop takes 20 t/h raw. These are steady processing hours. Add time for climbing, cooling, melting and the mass consumed underway.');
},{remaining:'%',capture:'%',yield:'%'});
connect('passage',a=>{
 const p=Number(a.plants),cap=p*450,k=4.42*p,torch=Math.min(1200,cap-40);
 const distance=a.days*450/365.25;
 const bus=(100+a.service)*a.days*24,burn=(torch+40)*a.hours,spent=(bus+burn)*S.kgGWh;
 const maxTorch=S.hours(3262,.8*1200,torch)/(a.g*a.g);
 const maxRod=Math.max(0,(k*.8/S.kgGWh-bus)/(torch+40));
 const time=Math.min(maxTorch,maxRod),d=k-spent,prop=S.burn(3262,a.hours,a.g,torch)-2062;
 const ok=d>=.2*k-1e-8&&prop>=240-1e-8;
 const message=d<0||prop<0?'Stores exhausted':ok?'Both reserves intact':'Below reserve';
 const stat=(qty,u)=>qty<0?warn(false,n(-qty)+' '+u+' short'):n(qty)+' '+u;
 $('budget').innerHTML=readout('Passage at 450 c',n(distance)+' ly',p+' online · '+n(cap,0)+' GW',warn(ok,message))+columns(
 ['Usable diamond',stat(d,'kg'),[['Starting rods',n(k)+' kg'],['Jump and services',n(bus/1000)+' TWh'],['Burn and services',n(burn/1000)+' TWh'],['Total consumed',n(spent,3)+' kg'],['Rod reserve',n(k*.2,3)+' kg']]],
 ['Torch load',stat(prop,'t'),[['Burn input',n(torch,0)+' GW'],['Required thrust at start',n(3.262*S.g*a.g)+' MN'],['Requested burn',n(a.hours,1)+' h'],['Propellant reserve','240 t'],['Burn to first reserve',n(time)+' h']]]
 )+note((maxRod===0?'Jump alone reaches or exceeds the usable rod allowance. ':maxTorch<=maxRod?'The beds set the burn limit. ':'The rods set the burn limit. ')+(a.days+a.hours/24>90?'Allow for a stores stop beyond day 90. ':'')+'The order assumes full tanks, 40 GW of ship services while burning and no simultaneous defence load.');
},{days:' d',service:' GW',hours:' h',g:' g'});
function ledger(){
 const id=document.querySelector('[name=sortie]:checked').value,escort=id==='r11';
 $('topup').disabled=!escort;
 const r=S.flight(id,{top:$('topup').checked});
 let sum=0;
 const stages=r.ledger.map(p=>{
   sum+=p.days;
   const bar=f=>'<div class="gauge" style="--fill:'+Math.max(0,100*f)+'%"><b>'+n(f*100,1)+'%</b></div>';
   return '<tr><th>'+p.label+'</th><td>'+sum+'</td><td>'+n(p.step/1000,2)+'</td><td>'+bar(p.propShare)+'</td><td>'+bar(p.rodShare)+'</td></tr>';
 }).join('');
 $('ledger').innerHTML='<div class="table-wrap"><table><thead><tr><th>Phase</th><th>Day</th><th>TWh</th><th>Beds left</th><th>Rods left</th></tr></thead><tbody>'+stages+'</tbody></table></div>'+
 '<div class="return">'+[['At departure',n(r.wet,1)+' t'],['Total draw',n(r.energy/1000)+' TWh'],['Beds at return',n(r.left)+' t'],['Rods at return',n(r.diamond,3)+' kg']].map(([l,v])=>'<div><span class="label">'+l+'</span><strong>'+v+'</strong></div>').join('')+'</div>'+
 note(warn(r.pass,r.pass?'Within the reference reserves and power limits. ':'Check the reference reserves and power limits. ')+(escort?'The lateral shift requires '+n(r.shiftMN)+' MN on the 360 MN emergency feed after nine hours of burn. The return ledger '+($('topup').checked?'includes':'excludes')+' a sled charge in Watch II.':'Intrepid continues on its forward course. The escort pays for its own shift and sled charge.')+' Both bars mark 20% with a white tick. Each energy entry covers that phase only.');
}
$('joint').addEventListener('input',ledger);ledger();
connect('heat',a=>{
 const peak=S.thermal(a),standby=S.thermal({...a,services:22,torch:0,defence:0});
 const minutes=standby.surplus>0?Math.min(20000,peak.fill*60)/standby.surplus/60:null;
 const burst=peak.seconds===null?60:Math.min(60,peak.seconds);
 $('loss').innerHTML=values([['Peak draw',n(peak.power,0)+' GW'],['Retained load',n(peak.waste,1)+' MW'],['Skin rejection',n(peak.sink,1)+' MW'],['Store fills in',peak.seconds===null?'No net gain':n(peak.seconds,1)+' s'],['After 60 s',peak.fill*60>20000?warn(false,'Store exceeded'):n(peak.fill*.060)+' GJ'],['Watch recovery',minutes===null?warn(false,'Cannot recover'):n(minutes)+' min']])+note(warn(burst>=60&&minutes!==null,burst>=60&&minutes!==null?'Reference peak fits. ':minutes===null?'Hold the next peak. ':'Shorten the peak. ')+'From an empty buffer the order permits up to '+n(Math.floor(burst*10)/10,1)+' s. Recovery assumes 22 GW watch power.');
},{area:' m²',temp:' K'});
})();


// Station photos and their destinations remain visible without scripting.
;(() => {
  const buttons = [...document.querySelectorAll('#systems .station-tabs button')]
  function inspect(active) {
    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(button === active))
      document.getElementById(button.getAttribute('aria-controls')).hidden = button !== active
    }
  }
  for (const button of buttons) button.addEventListener('click', () => inspect(button))
  inspect(buttons[0])
  document.documentElement.classList.add('enhanced')

  const steps = [...document.querySelectorAll('#orders details')]
  const photo = document.querySelector('.watch-photo')
  const captions = [
    ['Vigilant and the deployed sensor picket','01 · Approach watch','A picket can keep the warning on the air while the ship moves to assist.'],
    ['Sensors desk in the starboard watch room','02 · Operations','Keep both reports on the board until the watch can match their times and bearings.'],
    ['Passage along the casualty transfer route','03 · Recovery','Clear a path before bringing the survivor through the lock.']
  ]
  function show(step, i) {
    if (!step.open) return
    const href = step.querySelector('a').getAttribute('href')
    const img = photo.querySelector('img')
    const [alt, label, caption] = captions[i]
    photo.querySelector('a').setAttribute('href', href)
    img.src = 'stills/'+href.split('#')[1]+'.jpg'
    img.alt = alt
    photo.querySelector('figcaption span').textContent = label
    photo.querySelector('figcaption').lastChild.textContent = ' '+caption
  }
  steps.forEach((step, i) => {
    step.addEventListener('toggle', () => show(step, i))
    show(step, i)
  })
})()


// Replay the recorded action. Guardian uses one-based frame numbers at 24 fps.
;(() => {
  const root = document.getElementById('picket-watch')
  if (!root) return
  const find = selector => root.querySelector(selector)
  const film = document.querySelector('#guardian video')
  if (film) {
    const cues = Array.from(root.querySelectorAll('[data-frame]'))
    const help = find('#cue-help')
    const time = cue => (Number(cue.dataset.frame) - 1) / 24
    let pending
    function seek() {
      if (pending === undefined) return
      film.currentTime = pending
      pending = undefined
    }
    function highlight() {
      const active = cues.filter(cue => time(cue) <= film.currentTime + .001).at(-1)
      for (const cue of cues) {
        if (cue === active) cue.setAttribute('aria-current', 'time')
        else cue.removeAttribute('aria-current')
      }
    }
    help.textContent = 'Choose a time to pause the film at that point. Press play to continue.'
    film.addEventListener('loadedmetadata', seek)
    film.addEventListener('timeupdate', highlight)
    film.addEventListener('seeked', highlight)
    film.addEventListener('error', () => {
      help.textContent = 'The film could not load. The times above follow the flight record.'
    })
    for (const cue of cues) {
      cue.disabled = false
      cue.addEventListener('click', () => {
        film.pause()
        pending = time(cue)
        if (film.readyState) seek()
        else film.load()
        film.scrollIntoView({block:'center'})
        film.focus({preventScroll:true})
      })
    }
  }

  // R13-coverage.json, noBeamDirections. Each row is a contiguous span at
  // one elevation. Comparison.json supplies the isolated single-mount points.
  // Unwrap azimuth about the stern so 175° and -180° are neighbours.
  const sweeps = {
    distant: {centre:'Vigilant',low:0,holds:[[200,205],[195,205],[195,205],[200,205]],single:[]},
    escort400: {centre:'Intrepid',low:-5,holds:[[195,210],[190,215],[190,215],[190,215],[190,210],[195,210]],
      single:[[215,15],[190,-5]]},
    escort120: {centre:'Intrepid',low:-25,holds:[[190,210],[185,220],[180,225],[175,230],[170,230],[170,230],
      [170,235],[170,235],[170,235],[170,230],[170,230],[175,225],[180,220],[185,215]],
      single:[[225,-20],[235,0],[230,30],[225,35],[215,-25],[180,-20],[175,-15],[170,-10]]}
  }
  const map = find('#watch-sweep svg')
  function plot(event) {
    const id = event ? event.target.value : find('[name="watch-range"]:checked').value
    const sweep = sweeps[id]
    for (const row of root.querySelectorAll('[data-range]')) {
      if (row.dataset.range === id) {
        row.setAttribute('aria-current','true')
        find('#watch-centre').textContent = row.querySelector('th').textContent+' from '+sweep.centre+' · Aft sector'
      } else row.removeAttribute('aria-current')
    }
    let cells = ''
    for (let el = -30; el <= 45; el += 5) {
      const range = sweep.holds[(el-sweep.low)/5]
      for (let az = 155; az <= 245; az += 5) {
        const x = 50 + (az-155)*3.8, y = 134 - el*2.4
        if (range && az >= range[0] && az <= range[1]) {
          cells += '<path d="M'+(x-3)+' '+(y-3)+'l6 6m-6 0l6-6" stroke="var(--amber)" stroke-width="1.8"/>'
        } else if (sweep.single.some(([a,e]) => az === a && el === e)) {
          cells += '<circle cx="'+x+'" cy="'+y+'" r="4" fill="none" stroke="var(--paper)" stroke-width="2"/>'
        } else cells += '<circle cx="'+x+'" cy="'+y+'" r="2" fill="var(--aqua)"/>'
      }
    }
    map.innerHTML = '<path d="M145 12V218M36 134H408" stroke="var(--bright)"/>'+cells+
      '<g fill="var(--copy)" font-size="13" font-family="var(--mono)"><text x="0" y="31">+45°</text>'+
      '<text x="15" y="139">0°</text><text x="0" y="211">−30°</text>'+
      '<text x="42" y="239">STBD</text><text x="145" y="239" text-anchor="middle">STERN</text>'+
      '<text x="402" y="239" text-anchor="end">PORT</text></g>'
  }
  find('#watch-sweep fieldset').addEventListener('change',plot)
  plot()
  map.removeAttribute('hidden')
  find('#watch-sweep fieldset').hidden = false

  // Compare a full-power interval and shielded coast against the same
  // reference skin. A rejected order stops at the store limit.
  const order = find('#watch-order')
  if (!window.STUDY?.thermal) return
  const full = window.STUDY.thermal()
  const coast = window.STUDY.thermal({torch:0,defence:200})
  const initial = order.elements.namedItem('initial')
  const peak = order.elements.namedItem('peak')
  function report() {
    const start = Number(initial.value), seconds = Number(peak.value)
    const high = start + seconds*full.fill/1000
    const safe = high <= 20
    const allowed = Math.min(60, Math.floor((20-start)*1000/full.fill))
    const left = Math.max(0, high - (90-seconds)*coast.surplus/1000)
    initial.previousElementSibling.textContent = start+' GJ'
    peak.previousElementSibling.textContent = seconds+' s'
    const verdict = find('#watch-verdict')
    verdict.textContent = safe ? 'Within heat limit' : 'Shorten the burn'
    verdict.className = safe ? 'pass' : 'fail'
    find('#watch-advice').textContent = 'This starting load allows '+allowed+' s at full power. '+
      (safe ? 'The shield stays up throughout the wait.' : 'The crew would stop before the planned coast.')
    find('.watch-meter').style.setProperty('--warm',start*5+'%')
    find('.watch-meter').style.setProperty('--dose',(Math.min(20,high)-start)*5+'%')
    find('#watch-peak').textContent = high.toFixed(2)+' / 20 GJ'
    find('#watch-coast').textContent = (90-seconds)+' s planned'
    find('#watch-end').textContent = safe ? left.toFixed(2)+' GJ' : 'Order rejected'
  }
  order.addEventListener('input',report)
  order.addEventListener('submit',event=>event.preventDefault())
  order.addEventListener('reset',()=>requestAnimationFrame(report))
  find('#watch-relief').addEventListener('click',()=>{ initial.value='8'; peak.value='0'; report() })
  report()
  order.hidden = false
})()
