import {seedRandom} from './math.mjs'
import {sites} from './tern.mjs'

// Relief is generated once, on opening the field chart. Shade the same
// height samples for rock facets and contours so the lines follow the ridges.
export function relief(doc){
  const canvas=doc.createElement('canvas')
  const w=canvas.width=960,h=canvas.height=580
  canvas.setAttribute('aria-hidden','true')
  const ctx=canvas.getContext('2d')
  if(!ctx)return canvas
  const image=ctx.createImageData(w,h)
  const seed=seedRandom(4109)
  const field=Float32Array.from({length:65536},()=>seed()*2-1)
  const at=(x,y)=>field[(x&255)+((y&255)<<8)]
  const ease=t=>t*t*(3-2*t)
  function noise(x,y){
    const i=Math.floor(x),j=Math.floor(y)
    const u=ease(x-i),v=ease(y-j)
    return ((1-u)*at(i,j)+u*at(i+1,j))*(1-v)+((1-u)*at(i,j+1)+u*at(i+1,j+1))*v
  }
  const hills=new Float32Array(w*h)
  for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++){
    const dx=noise(x*.008,y*.008)*32,dy=noise(x*.0043+42,y*.006)*68
    const u=x+dx,v=y+dy
    let z=0
    for(let scale=136;scale>1;scale*=.48){
      const n=noise((u+v*.6)/scale,(v-u*.43)/scale)
      z+=(.55-Math.abs(n))*scale**.78
    }
    const seam=Math.abs(u-790-68*Math.sin(v*.014))
    const floor=173-Math.abs(v-367-68*Math.sin(u*.008))
    const plain=Math.min(1,Math.max(0,(floor-Math.abs(u-399)*.25)/105))
    hills[k]=z*(1-.89*plain)+Math.max(0,196-v)*.27+Math.max(0,254-u)*.26+
      Math.min(seam,74)*.64+Math.min(seam,21)*1.75-plain*42
  }
  for(let i=0;i<hills.length;i++){
    const z=hills[i],slope=(hills[i+1]??z)-z+((hills[i+w]??z)-z)*.82
    const contour=Math.abs(z/14-Math.round(z/14))<.034
    const lum=31+.29*z+Math.atan(slope*.45)*18+(contour?10:0)+seed()*5
    const earth=Math.max(0,Math.min(1,(z-54)/69))
    image.data.set([lum*(.59+earth*.52),lum*.9+4,lum*(1-earth*.37)+10,255],i*4)
  }
  ctx.putImageData(image,0,0)
  return canvas
}

const coords={west:[125,293],silt:[403,365],relay:[421,178],camp:[625,246],coulee:[700,96],fan:[673,404],ledge:[849,338],seam:[849,338]}
export function plot(q,opts){
  const moveHere=id=>opts.find(c=>c.dest===id)
  const fixing=q.site==='seam'?'ledge':q.site
  const line=q.path.filter(key=>coords[key]).map(key=>coords[key].join(',')).join(' ')
  const unseen=!q.marks.alive
  const labels=Object.entries(coords).filter(([id])=>id!=='seam'&&(id!=='silt'||q.phase==='orbit'||q.path.includes('silt')))
  const pins=labels.map(([id,[x,y]])=>{
    const op=moveHere(id),active=id===fixing
    const mark=active?'here':op?'next':q.path.includes(id)?'past':'unknown'
    const label=id==='ledge'&&unseen?'Heat return':sites[id]
    const tag=op?'button':'span',action=op?'type="button" data-map="'+op.id+'" aria-label="'+op.name+'"':''
    return '<'+tag+' '+action+' class="tb-pin '+mark+'" style="left:'+(x/9.6)+'%;top:'+(y/5.8)+'%"><i></i><b>'+label+'</b></'+tag+'>'
  }).join('')
  const links=coords[q.site]?opts.filter(c=>coords[c.dest]).map(c=>'<polyline points="'+coords[q.site].join(',')+' '+coords[c.dest].join(',')+'" />').join(''):''
  return `<div class="tb-plot">
    <svg viewBox="0 0 960 580" aria-hidden="true">
      <defs>
        <pattern id="tb-grid" patternUnits="userSpaceOnUse" width="90" height="90">
          <path d="M90 0H0V90" stroke="#94cbdb" stroke-width="1" fill="none" opacity=".4"/>
          <path d="M0 7V0H7" stroke="#cfeaf5" stroke-width="2"/>
        </pattern>
      </defs>
      <rect width="960" height="580" fill="url(#tb-grid)"/>
      <g fill="none" stroke-linejoin="round">
        <path d="M127 295 Q288 296 418 179 L509 188 626 244 660 276 665 364 674 403 754 380 850 336" stroke="#c3dadd" stroke-width="2" opacity=".46" stroke-dasharray="6 5"/>
        <g stroke="#f9c26c" opacity=".85" stroke-width="2" stroke-dasharray="8 8">${links}</g>
        <polyline points="${line}" stroke="#98e4d8" stroke-width="4"/>
        <path d="M57 502v9h141v-9m-70 0v6M885 84l11 -32 11 32 -11 -8z" stroke="#d2e4ee" stroke-width="2"/>
      </g>
      <g fill="#d2e4ee" font-family="monospace" font-size="18" letter-spacing="2"><text x="57" y="536">1 KM</text><text x="891" y="42">N</text></g>
    </svg>${pins}
    <div class="tb-cross">+ &nbsp; K4 &nbsp; / &nbsp; BAY B &nbsp; · &nbsp; LIDAR + VIS</div>
  </div>`
}
