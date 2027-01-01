import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {tankFigures,installedStores} from './tanks.mjs'
import {flowMap,planetArt,waterRig,bedSection,burnPlot,stepPlot,transitPlot} from './field-figures.mjs'
import {example,loadText,assay,giants,fmt,patrol,passageText,powerText,burnText,stepText,routeText,
  routeHours,earth,moon,power,torch,jump,reference,ratings,peakAllocation,jetTW,effectiveTW,torchLimits,passage,nominal,capacityKg} from '../docs/field.mjs'

const guides={
  refuel:{
    number:'01',title:'Refuelling',heading:'Refuelling',photo:'world-orbit-jovian',
    lead:'Keep enough reaction mass to climb out with both scoops shut. Count the new load only after it reaches the tanks.',
    about:'Intrepid SC-07 collection orders for gas giants, open water and surface ice. Tank register, transfer connections and departure loads.',
    primary:['load','Plan a load'],secondary:['a23c','Inside a tank'],
    index:{flow:'Intake to torch',giants:'Gas giants',water:'Water & ice',titan:'Titan',stores:'Tankage',load:'Load planner'}
  },
  power:{
    number:'02',title:'Power plants &amp; jump drive',heading:'Power plants <br>&amp; jump drive',photo:'drives',
    lead:`The standard survey passage calls for ${jump.nominalDays} days in jump. At ${fmt(jump.ratingC,0)} c, that puts the crew ${fmt(passage(nominal).distance,2)} light-years from home.`,
    about:'Engineering and navigation orders for Intrepid SC-07. Check diamond consumption, the 10 g governor, exit velocity and tidal clearance before departure.',
    primary:['diamond','Calculate fuel'],secondary:['limits','Check a track'],
    index:{plants:'Twin plants',budget:'Energy budget',thrust:'Torch burn',steps:'Jump sequence',limits:'Tidal limits'}
  }
}
function ratingText(){
  const {reactantPorts,fuelPorts}=JSON.parse(readFileSync('ship.json','utf8'))
  assert.equal(peakAllocation.defenceGW+peakAllocation.servicesGW+reference.drawGW,power.plants*power.maxGWEach)
  assert.equal(power.plants*power.maxGWEach,reference.plantsTW*1000)
  assert.equal(power.fuel,'Synthetic diamond')
  assert(reference.drawGW>0 && reference.drawGW<=power.plants*power.maxGWEach)
  return {PLANT:fmt(power.maxGWEach,0)+' GW',JUMP_DRAW:fmt(jump.drawGW,0)+' GW',
    DIAMOND:fmt(capacityKg,1)+' kg',ROD:fmt(power.rodKgEach,1)+' kg',
    ONE_MARGIN:fmt(power.maxGWEach-reference.drawGW,0)+' GW',
    CANISTER_STATION:fmt(reactantPorts.station,3),TORCH_STATION:fmt(fuelPorts.station,3),
    DEFENCE:fmt(peakAllocation.defenceGW,0)+' GW',SERVICES:fmt(peakAllocation.servicesGW,0)+' GW',
    NOMINAL:jump.nominalDays,JUMP_RATING:fmt(jump.ratingC,0)+' c',GAIN:reference.thrustGain+'×',
    TORCH_DRAW:fmt(reference.drawGW,0)+' GW',HEADROOM:fmt(power.plants*power.maxGWEach-reference.drawGW,0)+' GW',
    JET:fmt(jetTW*1000,0)+' GW',EFFECTIVE:fmt(effectiveTW,1)+' TW',
    ROUTING:fmt(reference.jetEfficiency*100,0)+'%',DRY:fmt(reference.dryTonnes,0)+' t'}
}

function enduranceTable(){
  return [.5,.75,1,2,torch.sustainedG].map(g=>{
    const full=g===torch.sustainedG
    const duration=seconds=>full?fmt(seconds/60,2)+' min':fmt(seconds/3600,2)+' h'
    const stop=torchLimits(g)
    const used=stop.usedKg
    const fuel=used>=1?fmt(used,3)+' kg':fmt(used*1000,2)+' g'
    return `<tr><th scope="row">${full?'Max':g+' g'}</th><td>${duration(stop.seconds)}</td><td>${duration(torchLimits(g,0).seconds)}</td><td>${fuel}</td></tr>`
  }).join('\n')
}

// Keep archive material and attribution out of the operational orders.
const library={
  power:[
    ['Physical constants · NIST','https://physics.nist.gov/cuu/pdf/wallet_2022.pdf#page=1'],
    ['Thermal control · NASA','https://www.nasa.gov/smallsat-institute/sst-soa/thermal-control/'],
    ['Electric propulsion · JPL','https://descanso.jpl.nasa.gov/SciTechBook/series4/Electric_Propulsion_2nd_edition.pdf#page=44'],
    ['Gravitational parameters · JPL','https://ssd.jpl.nasa.gov/astro_par.html'],
    ['Lunar orbit · NASA','https://science.nasa.gov/moon/facts/']
  ],
  refuel:[
    ['Jupiter · Galileo probe','https://lasp.colorado.edu/mop/files/2015/08/jupiter_ch4.pdf#page=5'],
    ['Saturn · Cassini CIRS','https://doi.org/10.1016/j.icarus.2008.09.019'],
    ['Neptune · VLT MUSE','https://arxiv.org/abs/2101.01063'],
    ['Neptune · Latitude maps','https://ntrs.nasa.gov/citations/20230016814'],
    ['Titan · NASA','https://science.nasa.gov/saturn/moons/titan/facts/'],
    ['Titan · Methane seas','https://www.jpl.nasa.gov/news/cassini-explores-a-methane-sea-on-titan/'],
    ['Titan · Dissolved nitrogen','https://www.jpl.nasa.gov/news/experiments-show-titan-lakes-may-fizz-with-nitrogen/'],
    ['Methane · NIST','https://webbook.nist.gov/cgi/cbook.cgi?ID=C74828&Mask=1'],
    ['Methane pyrolysis · Energies','https://www.mdpi.com/1996-1073/14/11/3107'],
    ['Graphite · NOAA','https://cameochemicals.noaa.gov/chemical/25027'],
    ['Carbon and graphite · CeraMaterials','https://www.ceramaterials.com/wp-content/uploads/2026/03/CM_SDS_CarbonGraphite_Products_2_26.pdf#page=2'],
    ['Graphite grades · UKCG','https://www.uk-cg.com/wp-content/uploads/2024/04/specialty-graphites-2024.pdf#page=2'],
    ['Desalination · USGS','https://www.usgs.gov/water-science-school/science/desalination'],
    ['Water density · USGS','https://pubs.usgs.gov/wri/1984/4369/report.pdf#page=33']
  ]
}
function comparisons(icon){
  return Object.entries(giants).map(([id,g])=>{
    const perTonne=1000*assay(id).carbon
    return `<div class="planet">
      ${planetArt(id)}
      <div><h3>${g.name}</h3><span class="source">H₂ / He &nbsp; ${fmt(g.hydrogen*100,0)} / ${fmt((1-g.hydrogen)*100,0)}</span></div>
      <div class="fraction"><b>${fmt(g.methane,2)}%</b> CH₄</div>
      <div class="yield"><strong>${fmt(perTonne,1)} kg</strong><span><i style="width:${100*perTonne/210}%"></i></span></div>
      <a class="link" href="#load" data-planet="${id}" data-interactive hidden aria-label="Plan with ${g.name}">Use in planner ${icon('down')}</a>
    </div>`
  }).join('\n')
}

export function publishGuides({put,stamp,icon,e,byId,register}) {
  const installed={...ratingText(),...installedStores()}
  function photo(key,hero=false) {
    const p=byId.get(key)
    assert(p,'Unknown plate '+key)
    const path='../photos/'+p.id
    const width=Math.min(p.width,p.group==='Tankage'?4480:p.group==='Cutaways'?3200:2880)
    return `<a class="${hero?'cover-art':'plate-link'}" href="../#photo/${p.id}" aria-label="Enlarge ${e(p.title)}">
      <img width="${p.width}" height="${p.height}" src="${path}.webp" srcset="${path}-sm.webp 736w, ${path}.webp ${width}w" sizes="(max-width:850px) 100vw, ${hero?'75vw':'46vw'}" alt="${e(p.caption)}" ${hero?'fetchpriority="high"':'loading="lazy" decoding="async"'}>
      <span>${hero?e(p.title):''} ${icon('expand')}</span></a>`
  }
  for(const [id,g] of Object.entries(guides)){
    const companion=id==='refuel'?'power':'refuel', next=guides[companion]
    const readings=id==='refuel'?loadText(example):{...powerText(),...passageText(),...burnText(0),...stepText(1),...routeText('lunar')}
    const inserts={...installed,...(id==='refuel'?{...tankFigures(register,{e,icon,byId}),FLOW:flowMap(),HOSE:waterRig(),BED:bedSection(),WORLDS:comparisons(icon)}:
      {BURN:burnPlot(),STEPS:stepPlot(),ROUTE:transitPlot(),ENDURANCE:enduranceTable(),
        BALANCE:passage().balance/capacityKg*100,
        DURATION:fmt(routeHours,2),EARTH:fmt(earth,0),MOON:fmt(moon,0)})}
    const body=readFileSync('site/'+id+'.html','utf8').replace(/\{\{(\w+)(?::([\w-]+))?\}\}/g,(_,token,key)=>{
      if(token==='ICON')return icon(key)
      if(token==='photo')return photo(key)
      if(token==='patrol'){
        assert(Object.hasOwn(patrol,key),key)
        return patrol[key]
      }
      if(token==='read'){
        assert(key in readings,key)
        return `<span data-reading="${key}">${e(readings[key])}</span>`
      }
      assert(token in inserts,token)
      return inserts[token]
    }).replace(/[ \t]+$/gm,'')
    const chapters=Object.entries(g.index).map(([part,name],i)=>`<a href="#${part}"><span>0${i+1}</span> ${e(name)}</a>`).join('')
    const nav=(key,title)=>`<a href="${key===id?'#top':'../'+key+'/'}"${key===id?' aria-current="page"':''}>${title}</a>`
    put('docs/'+id+'/index.html',`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <meta name="theme-color" content="#080e16">
  <title>${g.title} · Intrepid SC-07</title>
  <meta name="description" content="${e(g.about)}">
  <meta property="og:title" content="Intrepid SC-07 · ${g.title}">
  <meta property="og:description" content="${e(g.about)}">
  <meta property="og:image" content="https://hmmmnmnmnm.github.io/intrepid/photos/${g.photo}.webp">
  <meta property="og:image:alt" content="${e(byId.get(g.photo).caption)}">
  <meta property="og:type" content="article">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="../mark.svg" type="image/svg+xml">
  <link rel="preload" href="../fonts/barlowcondensed-BarlowCondensed-SemiBold.ttf" as="font" type="font/ttf" crossorigin>
  <link rel="stylesheet" href="../flight.css?v=${stamp('docs/flight.css')}">
  <link rel="stylesheet" href="../field.css?v=${stamp('docs/field.css')}">
  <script id="guide-module" data-ratings="${e(JSON.stringify(ratings))}" type="module" src="../field.mjs?v=${stamp('docs/field.mjs')}"></script>
</head>
<body id="top" class="guide ${id}">
<a class="skip" href="#main">Skip to guide</a>
<header class="mast">
  <div class="frame bar">
    <a class="brand" href="../" aria-label="Survey Command, Intrepid home"><img src="../mark.svg" width="42" height="42" alt=""> Survey Command</a>
    <nav aria-label="Ship file"><a href="../#systems">Ship file</a>${nav('refuel','Refuelling')}${nav('power','Power &amp; jump')}<a href="../#plans">Plans</a></nav>
    <a class="entry" href="../viewer/#orbit">${icon('cube')} Ship viewer ${icon('upRight')}</a>
  </div>
</header>
<main id="main">
  <div class="cover">
    ${photo(g.photo,true)}
    <div class="frame">
      <div class="cover-copy">
        <p class="folio"><span></span>SC-07 <i></i> Field guide ${g.number}</p>
        <h1>${g.heading}</h1>
        <p class="intro">${e(g.lead)}</p>
        <div class="actions"><a class="button" href="#${g.primary[0]}">${g.primary[1]} ${icon('down')}</a>
          <a class="link" href="#${g.secondary[0]}">${g.secondary[1]} ${icon('down')}</a></div>
      </div>
    </div>
  </div>
  <nav class="chapters" aria-label="In this guide"><div class="frame">${chapters}</div></nav>
${body}
  <aside class="other">
    <div class="frame"><a href="../${companion}/">
      <img src="../photos/${next.photo}-sm.webp" width="736" height="${next.photo==='drives'?437:414}" alt="" loading="lazy">
      <div><span class="folio">Field guide ${next.number}</span><strong>${next.title}</strong></div>${icon('right')}
    </a></div>
  </aside>
</main>
<footer>
  <div class="frame">
    <div class="foot-line">
      <a class="brand" href="../"><img src="../mark.svg" alt="" width="36" height="36"> Intrepid <span>SC-07</span></a>
      <a href="../#briefing">Mission briefing ${icon('upRight')}</a><a href="#top">Back to top ${icon('up')}</a>
    </div>
    <div class="credits">
      <p>Survey Command &nbsp; / &nbsp; SC-07 &nbsp; / &nbsp; Field guide ${g.number}</p>
      <details class="library">
        <summary>Technical references</summary>
        <ul>${library[id].map(([name,url])=>`<li><a href="${e(url)}">${e(name)}</a></li>`).join('\n')}</ul>
      </details>
      <p><a href="https://github.com/hmmmnmnmnm/intrepid/blob/main/FLIGHT.md">Flight manual</a> &nbsp;·&nbsp; <a href="https://github.com/hmmmnmnmnm/intrepid/blob/main/CREDITS.md">Credits and licences</a></p>
    </div>
  </div>
</footer>
</body>
</html>
`)
  }
}
