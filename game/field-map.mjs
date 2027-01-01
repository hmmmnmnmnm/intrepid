import {readingsAt} from './low-water.mjs'
const destinations={rings:'DSS Sable · postal deck',orbit:'Caldera Exchange',jovian:'Pelagos Anchorage',rocky:'Vesper field station',moon:'Nacre outpost',atmosphere:'Estuary · tide station',earth:'Meridian Station',deep:'Lantern Depot'}
const ns='http://www.w3.org/2000/svg'

function svg(owner,name,props) {
  const el=owner.createElementNS(ns,name)
  for(const [k,v] of Object.entries(props))el.setAttribute(k,String(v))
  return el
}

export function plotSite(root,s,layout,dispatch){
  const doc=root.ownerDocument
  const shore=s.shore
  const [x,,z]=shore.p
  const points=layout.sites
  const xs=points.map(p=>p.p[0]).concat(x)
  const zs=points.map(p=>p.p[2]).concat(z)
  const x0=Math.min(...xs)-13,x1=Math.max(...xs)+13,z0=Math.min(...zs)-14,z1=Math.max(...zs)+14
  const w=Math.max(85,x1-x0,(z1-z0)*.69),h=Math.max(94,z1-z0)
  const cx=(x0+x1)/2
  root.innerHTML=`<section class="tablet map" role="dialog" aria-modal="true" aria-labelledby="map-title">
    <div class="kicker">Away team · local survey<span>North up</span></div>
    <h2 id="map-title"></h2>
    <div class="map-grid">
      <div class="site-chart"></div>
      <div class="sites glass-controls"></div>
    </div>
    <footer class="glass-controls">
      <button type="button" data-do="close">Back <kbd>Esc</kbd></button>
      <button type="button" class="main route">Follow orders</button>
    </footer></section>`
  const get=q=>root.querySelector(q)
  get('#map-title').textContent=destinations[s.place]||'Surface detail'
  const chart=svg(doc,'svg',{viewBox:[cx-w/2,z0,w,h].join(' '),role:'img','aria-label':'Survey fixes and your heading'})
  get('.site-chart').append(chart)
  for(let i=Math.floor((cx-w/2)/10)*10;i<cx+w/2;i+=10){
    chart.append(svg(doc,'path',{d:'M'+i+' '+z0+'v'+h,class:'grid-line'}))
  }
  for(let i=Math.floor(z0/10)*10;i<z0+h;i+=10){
    chart.append(svg(doc,'path',{d:'M'+(cx-w/2)+' '+i+'h'+w,class:'grid-line'}))
  }
  for(const [a,b,c,d] of layout.colliders){
    chart.append(svg(doc,'rect',{x:a,y:b,width:c-a,height:d-b,class:'wall'}))
  }
  const auto=shore.mark||shore.next
  const list=get('.sites')
  for(const [index,site] of points.entries()){
    const active=site.id===auto,known=site.id==='lift'||readingsAt(s,site.id)
    const [px,,pz]=site.p
    const distance=Math.round(Math.hypot(x-px,z-pz))
    const number=String(index+1).padStart(2,'0')
    const b=doc.createElement('button')
    b.type='button'
    b.dataset.site=site.id
    b.setAttribute('aria-pressed',String(active))
    const name=doc.createElement('span'),range=doc.createElement('small'),idx=doc.createElement('i')
    idx.textContent=number
    name.textContent=site.name
    range.textContent=distance+' m'
    b.append(idx,name,range)
    list.append(b)
    const g=svg(doc,'g',{class:active?'waypoint selected':known?'waypoint known':'waypoint',transform:'translate('+px+' '+pz+')'})
    g.append(svg(doc,'circle',{r:3.12}))
    const text=svg(doc,'text',{y:.83})
    text.textContent=number
    g.append(text)
    chart.append(g)
    const mark=()=>dispatch({type:'mark',id:site.id})
    b.addEventListener('click',mark)
    g.addEventListener('click',mark)
  }
  chart.append(svg(doc,'path',{d:'M0 -4L2.25 2.8 0 1.6 -2.25 2.8Z',fill:'#fff',stroke:'#102937','stroke-width':.38,
    transform:'translate('+x+' '+z+') rotate('+(shore.yaw*180/Math.PI)+')','pointer-events':'none'}))
  const hint=doc.createElement('p')
  hint.className='tips'
  hint.textContent='Select a site for directions. The white arrow is your position. Grid spacing is 10 metres.'
  list.append(hint)
  get('.route').addEventListener('click',()=>dispatch({type:'mark',id:''}))
  get('footer button').focus()
}
