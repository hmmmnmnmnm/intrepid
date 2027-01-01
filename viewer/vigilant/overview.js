import {icon} from '../interface/markup.js'

// These are inspection cameras. No posture or deployment command is needed
// to compare the hulls, visit a picket bay or inspect the shield sled.
const stops=[
  ['On patrol','pickets','Picket bays',
   'Vigilant can patrol a remote system alone. Her two pickets are recoverable sensor craft that watch the arrival lane while she searches for an overdue ship.'],
  ['With Intrepid','alongside','Compare hulls',
   'Intrepid maps the landing site and takes the survey team down. One of Vigilant’s pickets can relay their signals over a ridge. The other watches the route home while Vigilant covers the scout’s climb.'],
  ['Inside the armour','exploded','Separate decks',
   'The captain commands the armoured Bridge from a raised chair on the centreline. Four watchkeepers share the view through the bow display. The navigator works at the aft bulkhead beneath the common plot. The two-seat Relief bridge can take over flight and local defence if the Bridge loses pressure.'],
  ['The bow shield','hammerfall','Hammerfall',
   'The gold-striped sled between the railguns is designed to intercept a salvo meant for Intrepid. Launching it leaves Vigilant without a bow shield until the crew recover and inspect the sled.']
]

export function createOverview(root,on,toggle){
  const find=s=>root.querySelector(s)
  const open='<button type="button" aria-controls="r-overview" aria-expanded="false">'+icon('orbit')+'Ship Overview</button>'
  find('.iv-bottom').insertAdjacentHTML('beforeend','<div class="iv-bar r-overview-shortcut" hidden>'+open+'</div>')
  find('#iv-guide .r-guide-topics').insertAdjacentHTML('beforeend',open)
  for(const b of root.querySelectorAll('[aria-controls="r-overview"]'))
    on(b,'click',()=>toggle('r-overview',false,b))

  find('.iv-surface').insertAdjacentHTML('beforeend',`
    <section class="iv-panel" id="r-overview" aria-labelledby="r-overview-title" hidden>
      <div class="iv-panel-head">
        <h2 id="r-overview-title">Ship Overview</h2>
        <button type="button" class="iv-close" aria-label="Close ship overview">${icon('close')}</button>
      </div>
      <div class="iv-scroll" tabindex="0" role="region" aria-label="Vigilant design and role">
        <figure>
          <img src="guide/stills/escort.jpg" alt="Vigilant in formation with Intrepid over Earth" width="1440" height="810" loading="lazy">
          <figcaption><strong>Vigilant <small>R15</small></strong>Heavy picket destroyer</figcaption>
        </figure>
        <dl>
          <div><dt>Length</dt><dd>96 m</dd></div>
          <div><dt>Beam</dt><dd>44 m</dd></div>
          <div><dt>Crew</dt><dd>10</dd></div>
          <div><dt>Jump</dt><dd>450 c</dd></div>
        </dl>
        ${stops.map(([heading,id,label,description])=>`
          <section>
            <h3>${heading}</h3>
            <button type="button" data-view="${id}">${icon(id==='exploded'?'cutaway':'orbit')}${label}</button>
            <p>${description}</p>
          </section>`).join('')}
        <nav class="iv-links" aria-label="Further reading">
          <a href="guide/index.html#systems" target="_blank" rel="noopener">Technical readout ${icon('link')}</a>
          <a href="guide/duty.html#reach" target="_blank" rel="noopener">Patrol and escort ${icon('link')}</a>
        </nav>
      </div>
    </section>`)
  const shortcut=find('.r-overview-shortcut')
  const views=root.querySelectorAll('#r-overview [data-view]')
  return {
    current(view){
      shortcut.hidden=!['orbit','stern','underside','alongside','escort','exploded'].includes(view.id)
      for(const b of views){
        if(b.dataset.view===view.id)b.setAttribute('aria-current','true')
        else b.removeAttribute('aria-current')
      }
    },
    open(){
      const body=find('#r-overview .iv-scroll')
      body.scrollTop=0
      find('#r-overview .iv-close').focus({preventScroll:true})
    }
  }
}
