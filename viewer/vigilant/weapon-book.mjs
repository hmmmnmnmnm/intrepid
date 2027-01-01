import {weapons,serial,facts,notes,references} from './weapons.js'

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

export function weaponBook(){
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#080e16">
<title>Vigilant R14 · Weapon systems</title>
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
.end{padding:32px 0 55px;max-width:78ch}
@media(max-width:1020px),(max-height:570px){
  .armament{display:block}
  #contents{position:static;display:grid;grid-template-columns:repeat(3,1fr);padding-top:8px;gap:0 18px}
}
@media(max-width:710px){
  .equipment{grid-template-columns:auto;gap:10px}
  .notes{display:block}.notes p+p{margin-top:18px}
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
    <p class="folio"><span></span>R14 <i></i> Picket destroyer</p>
    <h1>Weapon systems</h1>
    <p>Intrepid is still taking her survey party aboard. Vigilant can turn her guns to cover the climb, send interceptors out ahead or put her own bow shield between the scout and an incoming salvo.</p>
  </div>
  <div class="armament">
    <nav id="contents" aria-label="Weapon systems">${index}</nav>
    <div>${weapons.map(entry).join('\n')}
      <p class="end"><strong>Reading the figures</strong> The R14 study specifies installation, load and power. It leaves weapon ranges, rates of fire, impact energies and interception probabilities open. Guardian shows one scripted encounter.</p>
    </div>
  </div>
</main>
</body></html>`
}
