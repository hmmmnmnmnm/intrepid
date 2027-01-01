import {weapons,serial,facts,notes,references} from './weapons.js'
import {guardian} from './flight-trials.mjs'
import survey from './track-masks.json' with {type:'json'}

const index = weapons.map((w,i)=>
  `<a href="#${w.id}"><small>${serial(i)}</small>${w.name}</a>`).join('')

function entry(w,i) {
  const views=Object.entries(w.views)
  const photo=views[0][0]
  return `<article id="${w.id}" aria-labelledby="title-${w.id}">
    <div class="kicker"><span>${serial(i)}</span> ${w.name} <i></i> <a href="#contents">Index ↑</a></div>
    <h2 id="title-${w.id}">${w.title}</h2>
    <p class="lead">${w.role}</p>
    <div class="equipment">
      <figure>
        <a class="photo" href="../index.html#${photo}" aria-label="Inspect ${w.title} in 3D">
          <img src="stills/${photo}.jpg" alt="${w.alt}" width="1440" height="810" loading="${i===0?'eager':'lazy'}">
          <span>Inspect in 3D ↗</span>
        </a>
        <figcaption>${views.slice(1).map(([id,name])=>`<a href="../index.html#${id}">${name} ↗</a>`).join('')}</figcaption>
      </figure>
      ${facts(w)}
    </div>
    <div class="notes">${notes(w)}</div>
    <nav class="related" aria-label="${w.name} references">${references(w)}</nav>
  </article>`
}

// Compare the two separate single-failure projections on the same compass.
// A taller bar also marks each hold for readers who cannot distinguish hues.
function holds(station){
  function ribbon(name,type,y){
    const row=survey.cases[name][station]
    const mask=survey.ids.reduce((m,id,i)=>id.startsWith(type)?m|(1<<i):m,0)
    const spans=[]
    for(let i=0;i<360;){
      if(row[i]&mask){i++;continue}
      const start=i
      while(i<360&&!(row[i]&mask))i++
      spans.push(`<rect x="${start}" y="${y-4}" width="${i-start}" height="13" fill="var(--amber)"/>`)
    }
    return `<text x="-58" y="${y+8}">${name}</text><rect y="${y}" width="360" height="5" fill="#84d9d5"/>${spans.join('')}`
  }
  return `<svg viewBox="-60 -4 432 80" aria-hidden="true" class="hold-plot">
    ${ribbon('R1P','R',8)}${ribbon('B1P','B',33)}
    <path d="M0 46V51M90 46V51M180 46V51M270 46V51M360 46V51" stroke="currentColor"/>
    <text y="69">0°</text><text x="90" y="69" text-anchor="middle">90°</text>
    <text x="180" y="69" text-anchor="middle">180°</text><text x="270" y="69" text-anchor="middle">270°</text>
    <text x="360" y="69" text-anchor="end">360°</text>
  </svg>`
}

function crossing(){
  const {gear,ids}=survey
  const transit=['R2P','R2S','R2','B6P','B6S','B6'].map(name=>{
    const clear=gear.filter(mask=>ids.some((id,i)=>id.startsWith(name)&&(mask&(1<<i)))).length
    const label=name.length===2?'Either '+name:name
    return `<tr><th scope="row">${label}</th><td>${clear}</td><td>${360-clear}</td><td>360</td></tr>`
  }).join('')
  return `<article id="crossing" aria-labelledby="track-title">
    <div class="kicker">R15 · Track exercise <i></i> <a href="#contents">Index ↑</a></div>
    <h2 id="track-title">Pass the contact</h2>
    <p class="lead">At 170° the contact is ten degrees short of the stern. Alone, Vigilant can pass the track from R1P to R2P. Put Intrepid close to port and take R1P out for repair. Now the rail watch has to let it go.</p>
    <p>Each strip runs clockwise from the bow. Tall amber bars mark holds. The upper strip shows rail coverage with R1P parked. The lower repeats the run for beams with B1P parked instead.</p>
    <div class="notes passes">
      <p><strong>Alone</strong>${holds('solo')}R1P and B1P hand a contact at the bow to R1S and B1S respectively. With either port mount parked, each family still has a line at every whole degree in the ship plane.</p>
      <p><strong>Scout to port</strong>${holds('port')}Take R1P out and the rails lose 164–173° and 215–306°. The beam watch holds at 230–287° with or without B1P. The scout already masks B1P.</p>
      <p><strong>Scout to starboard</strong>${holds('starboard')}With R1P offline, hold rails from 59° to 145°. With B1P out, B4P takes the bow. The beam hold remains 73–130°.</p>
      <p><strong>Guardian spacing</strong>${holds('trail')}Park B1P and B5P takes the line at 207°, just clear of the scout. Hold beams at 198–206° and rails at 197–206°. Neither single loss widens these gaps.</p>
    </div>
    <p>In Mission, open the coverage exercise and move the contact around the ship. Each sample aims one bore at a time at 1,110 m. Other mounts are trained, the nominated casualty is parked and the ship’s covers and pickets are stowed. Every line allows for hull and mount clearance and a 54 m sphere around the scout. Takeovers name the first clear mount in register order. Traverse time, plume, terrain, slewing between samples and weapons effects remain outside the projection.</p>
    <details class="trial"><summary>Landing drill · clearance and gear holds</summary>
      <p>Run the contact clockwise. Extend the gear and train the battery together from bow to stern, then reverse both strokes on the way back. At each whole degree, test a line past the moving neighbours. The landing order keeps every mount inhibited throughout this simulated crossing.</p>
      <div class="sheet" tabindex="0" role="region" aria-label="Landing drill bearings by mount"><table>
        <thead><tr><th scope="col">Mount</th><th scope="col">Clear</th><th scope="col">Blocked</th><th scope="col">Held by order</th></tr></thead>
        <tbody>${transit}</tbody>
      </table></div>
      <p>R2 loses 163°, 196° and 197° in this pass. Repeat every bearing at nine positions along the stroke and 349 keep a rail line at all nine. Eleven depend on timing. B6 keeps a line at every sample. These are lines past the ship. The separate test of the moving metal leaves at least 100 mm to the gear at every rotation.</p>
    </details>
    <nav class="related" aria-label="Crossing exercise"><a href="duty.html#same-watch">Compare both watches ↗</a><a href="../index.html#bearing">Inspect the bearing ↗</a></nav>
  </article>`
}

function filmLedger(){
  const trial=guardian()
  const rows=trial.rows.map(({kind,launch,start,lineGJ,freeBusGJ,heatRoomGJ})=>
    `<tr><th scope="row">${kind==='interceptor'?'Cell':kind.replace('Fixed','Bow')}</th><td>${launch}</td><td>${start.toFixed(2)}</td><td>${lineGJ?lineGJ.toFixed(2):'—'}</td><td>${freeBusGJ.toFixed(2)}</td><td>${heatRoomGJ.toFixed(2)}</td></tr>`).join('')
  return `<article id="film-ledger" aria-labelledby="ledger-title">
    <div class="kicker">Guardian · R13 <i></i> <a href="#contents">Index ↑</a></div>
    <h2 id="ledger-title">Twenty seconds on the bus</h2>
    <p class="lead">The lower guns wait. Varga sees the first rail leave from above the hull, then a second. At 9.29 seconds R2S finally gets its line. What does the delay buy the engineers?</p>
    <p>Run all four converters at the R13 watch allocation throughout the film. Reserve 1,200 GW for thrust and 40 for services. Shields take 200, the arrays 110, the beam battery 100 and the rails 90. That leaves 60 GW of 1,800. Start with 8 GJ already in the heat store. The vacuum estimate adds 260 MW of heat beyond cooling and leaves ${trial.heatRoomGJ.toFixed(2)} GJ free after the last frame.</p>
    <details class="trial"><summary>Check all eighteen release cues</summary>
      <p>Times start at frame 1, at 24 frames a second. Read each beam from first light through contact, four frames. Allow one frame for each cell or rail release as a comparison window. That window does not establish pulse length. All energy columns are in GJ.</p>
      <div class="sheet" tabindex="0" role="region" aria-label="Projected allocation and heat margin at each film cue"><table>
        <thead><tr><th scope="col">Cue</th><th scope="col">Frame</th><th scope="col">Time (s)</th><th scope="col">Feed</th><th scope="col">Bus spare</th><th scope="col">Heat room</th></tr></thead><tbody>${rows}</tbody>
      </table></div>
      <p><strong>Feed</strong> gives the entire family allocation during the window. No dedicated launcher allocation is recorded. <strong>Bus spare</strong> is the most the remaining 60 GW could add in that interval, assuming the connections can carry it. <strong>Heat room</strong> is the space left in a 20 GJ store at the end of that window under the continuous allocation.</p>
      <p>For R2S at frame 224 the rail feed can supply 3.75 GJ in one frame. Even diverting every spare watt adds only 2.50 GJ. Any excess over 6.25 GJ must already be in the pulse banks, and a shorter pulse has less time to draw on the bus. Hammerfall’s 14.4 TWh belongs to the sled.</p>
    </details>
    <p><strong>Engineering verdict.</strong> The scheduled allocation fits the bus. The heat estimate fits if the store starts below ${trial.largestSafeStartGJ.toFixed(2)} GJ. The film records neither bank capacity and recharge nor the peak draw, energy and retained heat of individual shots. Actual burst margins remain unknown. A launch cue alone cannot clear a repeat salvo.</p>
    <nav class="related" aria-label="Guardian references"><a href="index.html#guardian">Watch Guardian ↗</a><a href="../index.html#pulse">Pulse banks ↗</a></nav>
  </article>`
}

export function weaponBook(){
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#080e16">
<title>Vigilant R15 · Weapon systems</title>
<link rel="icon" href="mark.svg">
<link rel="stylesheet" href="flight.css">
<style>
.frame{max-width:1420px}
.mast .bar{display:flex}
.intro{padding:clamp(30px,4vw,64px) 0 36px;border-bottom:1px solid var(--bright)}
h1{font-size:clamp(48px,6.4vw,108px);margin:16px 0}
.intro p:last-child{max-width:74ch;font-size:clamp(16px,1.25vw,19px)}
.armament{display:grid;grid-template-columns:clamp(185px,17vw,245px) minmax(0,1fr);gap:clamp(28px,5vw,86px);align-items:start}
#contents{position:sticky;top:var(--header);padding-top:36px}
#contents a{min-height:45px;display:flex;align-items:center;gap:16px;border-bottom:1px solid var(--line);color:var(--copy);font:700 16px var(--sans)}
#contents small{font:12px var(--mono);color:var(--quiet)}
#contents a:hover,#contents a:focus-visible,.kicker a:hover{color:var(--amber)}
article{border-bottom:1px solid var(--bright);padding:36px 0 42px}
.kicker{margin-bottom:18px}
article .kicker a{color:var(--quiet);font-size:11px}
h2{font-size:clamp(38px,4vw,68px);overflow-wrap:anywhere}
.lead{margin:14px 0 23px;font-size:clamp(17px,1.35vw,21px);max-width:74ch}
.equipment{display:grid;grid-template-columns:1.42fr 1fr;gap:clamp(22px,3vw,44px);align-items:start}
.photo{display:block;position:relative;overflow:hidden;background:var(--night)}
.photo img{width:100%}
.photo span{position:absolute;bottom:10px;right:10px;background:#050a11ed;border:1px solid var(--bright);padding:8px 12px;font:700 14px var(--sans)}
.photo:hover span{background:var(--amber);color:var(--night)}
figcaption,.related{display:flex;flex-wrap:wrap;column-gap:22px}
figcaption a,.related a{display:flex;align-items:center;color:var(--amber);min-height:44px;font:700 16px var(--sans)}
figcaption a:hover,.related a:hover{color:var(--paper)}
dl div{padding:12px 0 14px;border-top:1px solid var(--bright)}
dt{color:var(--quiet);text-transform:uppercase;font:12px/1.4 var(--mono);letter-spacing:.09em}
dd{margin-top:4px;font:600 clamp(23px,2vw,32px)/1.14 var(--face)}
.notes{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:clamp(16px,2vw,32px);margin:20px 0 23px}
.notes p{margin:0}
.notes strong{display:block;color:var(--paper);font:600 25px/1.18 var(--face);margin-bottom:8px}
.related{border-top:1px solid var(--line);padding-top:5px}
.trial{margin:24px 0;padding:0 16px 4px;background:var(--inset);border-block:1px solid var(--bright)}
.passes{grid-template-columns:1fr 1fr}
.hold-plot{width:100%;display:block;margin:17px 0 14px;color:var(--quiet);fill:currentColor;font:16px var(--mono)}
.trial summary{padding:16px 0;color:var(--amber);cursor:pointer;font-weight:700}
.sheet{overflow:auto;margin:20px 0}
.sheet table{width:100%;border-collapse:collapse;color:var(--paper);font:14px var(--mono)}
.sheet th,.sheet td{text-align:right;white-space:nowrap;border-bottom:1px solid var(--line);padding:10px 8px}
.sheet th:first-child{text-align:left;color:var(--amber)}
.sheet tbody tr:nth-child(even){background:#142330}
#crossing p,#film-ledger p{max-width:76ch;margin-bottom:18px}
.end{padding:32px 0 55px;max-width:78ch}
@media(max-width:1020px),(max-height:570px){
  .armament{display:block}
  #contents{position:static;display:grid;grid-template-columns:repeat(3,1fr);padding-top:8px;gap:0 18px}
}
@media(max-width:710px){
  .equipment{grid-template-columns:auto;gap:10px}
  .notes{display:block}.notes p+p{margin-top:18px}
  .trial{padding-inline:8px}
  .sheet table{font-size:clamp(12px,3.4vw,14px);table-layout:fixed}
  .sheet th,.sheet td{white-space:normal;padding:9px 2px}
  .sheet thead th{vertical-align:bottom}
  dl div{display:flex;align-items:baseline;justify-content:space-between;gap:10px;padding:9px 0}
  dd{margin:0;text-align:right;font-size:21px}
  #contents{gap:0 12px}#contents a{font-size:14px;gap:6px}
  .intro{padding-bottom:20px}
  article{padding:27px 0}
  .mast .brand{font-size:16px}
  .mast .entry{padding:0 10px}
}
@media(max-width:480px){#contents small{display:none}#contents a{font-size:13px}dt{font-size:11px}}
@media print{
  .mast,.kicker a,#contents{display:none}
  .armament{display:block}article{break-inside:avoid}
}
</style>
</head>
<body>
<a class="skip" href="#contents">Skip to weapon systems</a>
<header class="mast"><div class="frame bar">
  <a class="brand" href="index.html"><img src="mark.svg" alt="" width="38" height="38">Vigilant</a>
  <nav aria-label="Ship file"><a href="index.html#systems">Technical readout</a><a href="index.html#plans?sheet=battery">Battery plan</a><a href="index.html#guardian">Escort film</a></nav>
  <a class="entry" href="../index.html#hammerfall">Ship viewer ↗</a>
</div></header>
<main class="frame">
  <div class="intro">
    <p class="folio"><span></span>R15 <i></i> Picket destroyer</p>
    <h1>Weapon systems</h1>
    <p>Intrepid is still taking her survey party aboard. Vigilant can turn her guns to cover the climb, send interceptors out ahead or put her own bow shield between the scout and an incoming salvo.</p>
  </div>
  <div class="armament">
    <nav id="contents" aria-label="Weapon systems">${index}<a href="#crossing">Handover</a><a href="#film-ledger">Film ledger</a></nav>
    <div>${weapons.map(entry).join('\n')}
      ${crossing()}
      ${filmLedger()}
      <p class="end"><strong>Reading the figures</strong> This register gives the installation, load and power. It leaves weapon ranges, rates of fire, impact energies and interception probabilities open. Guardian shows one scripted encounter.</p>
    </div>
  </div>
</main>
</body></html>`
}
