// The gold trace is a single physical route. The blue overlay is static
// deck context. Neither changes gates, ship posture or the inspection map.
import {deckRoute,eyeHeight,roomFootprint} from './routes.js'

const plans=new Set(['ring','aidPlan','routes','foreHarness','junctions','aftHarness','bearing','lids','watchService'])
export function networkRoute(spec,id){
  if(!plans.has(id))return null
  const path=(name,source=spec.conduits)=>source.find(a=>a.id===name).path
  const tap=name=>path('tap/'+name)
  const desk=name=>path('S · '+name,spec.hotel)
  const route=(level,from,to,points,extra={})=>({level,from,to,points,...extra})
  if(id==='ring'||id==='aidPlan'){
    const start=id==='ring'?'01-C05':'01-P07',end=id==='ring'?'01-P07':'01-S07'
    const room=k=>spec.compartments.find(a=>a.id===k)
    // The two split doors are closed in this exercise. Reuse the real
    // five-centimetre navigation grid with a single source at the first room.
    const closed=['splitFore','splitAft'].map(k=>spec.gates[k].rect)
    const floor={...spec,ladders:[room(start).point],blocks:[...spec.blocks,...closed]}
    const travel=deckRoute(floor,'deck',room(end).point)
    return route('deck',room(start).title,room(end).title,
      travel.path.map(([x,z])=>[x,spec.deck+.08,z]),{closed:id==='ring'?closed:[]})
  }
  if(id==='routes'){
    const [x,,z]=spec.access.find(a=>a.id==='svcgear3S').eye
    const travel=deckRoute(spec,'service',[x,z])
    return route('service','Aft ladder','S3 controls',travel.path.map(([x,z])=>[x,eyeHeight(spec.levels.service,x,z)-.49,z]))
  }
  if(id==='foreHarness'){
    const paths=spec.runs.filter(r=>r.id==='Breech bridge P').map(r=>path(r.circuit))
    return route('service','Inboard rail','Picket branch',[...paths[0],...paths[1].slice(1)])
  }
  if(id==='junctions'){
    const branch=path('converter 2S')
    // The first riser node lies on the straight starboard converter feed.
    return route('service','D2 crossfeed','Converter riser',[...path('outboard tie 51.47S'),...branch])
  }
  if(id==='aftHarness'){
    const runs=spec.runs.filter(r=>r.id==='Heat S'||r.id==='Torch S')
    const hose=runs.map(r=>path(r.circuit)[0])
    const station=tap('torchS')
    return route('service','Cooling aisle','Nozzle inlet',[...hose,...station.slice(0,-1),...path('torchS').slice(1)])
  }
  if(id==='bearing'){
    return route('service','R2 panel','R2 bearing',[...tap('R2S').slice(-2).reverse(),...path('R2S').slice(1)])
  }
  if(id==='lids'){
    const driver=path('forwardS-35')
    const lid=spec.hull.find(h=>h.id==='forwardS').members.find(m=>m.id==='forwardS-35')
    return route('service','Row 06','Lid 35',[path('forwardS/row1')[0],...driver],
                 {lid:[lid.p[0],lid.lid,lid.p[2]]})
  }
  // The defence socket and forward display branch from the same starboard
  // feeder. Follow the actual socket run back to its tap before turning fore.
  const feed=desk('watch stations').slice().reverse()
  return route('deck','Defence console','Forward display',[...feed,...desk('panorama')])
}

// Sample the actual outer shell in half-metre station bins. Suppress all
// moving attachments. Intersect edges with every crossed station so sparse
// hull plates contribute their full width between longitudinal frames.
function traceHull(hull,spec){
  const outline=new Float32Array(Math.ceil(spec.length*2)+1)
  hull.updateMatrixWorld(true)
  for(const root of hull.children){
    const tags=spec.groups[root.name]||root.userData
    if(!tags.shell||tags.move)continue
    root.traverse(mesh=>{
      if(!mesh.isMesh)return
      const a=mesh.geometry.getAttribute('position'),m=mesh.matrixWorld.elements
      const index=mesh.geometry.index?.array
      const X=new Float32Array(a.count),Z=new Float32Array(a.count)
      for(let i=0;i<a.count;i++){
        const x=a.getX(i),y=a.getY(i),z=a.getZ(i)
        X[i]=m[0]*x+m[4]*y+m[8]*z+m[12]
        Z[i]=2*(m[2]*x+m[6]*y+m[10]*z+m[14])
      }
      function edge(i,j){
        if(Z[i]>Z[j]){const swap=i;i=j;j=swap}
        const dx=X[j]-X[i],dz=Z[j]-Z[i]
        if(dz<.0001)return
        for(let n=Math.ceil(Z[i]);n<=Z[j];n++){
          const width=Math.abs(X[i]+dx*(n-Z[i])/dz)
          if(width>outline[n])outline[n]=width
        }
      }
      for(let i=0;i<(index?.length??a.count);i+=3){
        const a0=index?index[i]:i,a1=index?index[i+1]:i+1,a2=index?index[i+2]:i+2
        edge(a0,a1);edge(a1,a2);edge(a2,a0)
      }
    })
  }
  const half=[]
  for(let j=0;j<outline.length;j++){
    if(outline[j])half.push([outline[j],spec.deck,j*.5])
  }
  return [...half,...half.slice().reverse().map(([x,y,z])=>[-x,y,z])]
}

export function mountNetworkContext(sceneCanvas,hull,spec){
  let canvas,trace,previous='',shape
  const roomBounds=spec.compartments.map(room=>{
    const {zone}=room
    const h=spec.levels[zone]?.deck??spec.deck
    return {zone,points:roomFootprint(spec,room).outline.map(([x,z])=>[x,h,z])}
  })
  function clear(){canvas?.remove();canvas=null;previous='';trace=null}
  function draw(state,camera){
    if(state.mode!=='cutaway'||!plans.has(state.id)){
      if(canvas)clear()
      return
    }
    const w=sceneCanvas.clientWidth,h=sceneCanvas.clientHeight
    const dpr=Math.min(devicePixelRatio,2)
    const stamp=[state.id,w,h,dpr,...camera.matrixWorld.elements,...camera.projectionMatrix.elements].join('/')
    if(stamp===previous||!w||!h)return
    if(!canvas){
      canvas=document.createElement('canvas')
      canvas.setAttribute('aria-hidden','true')
      canvas.style.cssText='position:fixed;inset:0;pointer-events:none;width:100%;height:100%'
      sceneCanvas.after(canvas)
      shape??=traceHull(hull,spec)
    }
    if(!previous.startsWith(state.id+'/'))trace=networkRoute(spec,state.id)
    previous=stamp
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)
    }
    const g=canvas.getContext('2d')
    g.setTransform(dpr,0,0,dpr,0,0)
    g.clearRect(0,0,w,h)
    g.lineCap=g.lineJoin='round'
    const p=camera.position.clone(),mobile=w<720||h<485
    const project=([x,y,z])=>{
      p.set(x,y,z).applyMatrix4(camera.matrixWorldInverse)
      if(p.z>=-camera.near)return null
      p.applyMatrix4(camera.projectionMatrix)
      return [(p.x+1)*w*.5,(1-p.y)*h*.5]
    }
    function line(points,color,width,fill){
      if(!points.length||points.some(a=>!a))return
      g.beginPath();points.forEach(([x,y])=>g.lineTo(x,y))
      if(fill){g.closePath();g.fillStyle=fill;g.fill()}
      g.strokeStyle=color;g.lineWidth=width;g.stroke()
    }
    const {level,points,from,to,closed,lid}=trace
    line(shape.map(project),'#8bcfff54',1.2,'#40789715')
    for(const r of roomBounds)if(r.zone===level)line(r.points.map(project),'#9cdbff5c',1,'#8fcfff12')
    const path=points.map(project),gold='#ffc462',ice='#98eaff',dark='#081624e8'
    if(path.every(Boolean)){
      line(path,dark,5);line(path,gold,2.4)
      if(lid){g.setLineDash([2,3]);line([path.at(-1),project(lid)],ice,1.5);g.setLineDash([])}
      for(const [x,z,u,v] of closed||[]){
        const seal=[[x,spec.deck+.08,(z+v)/2],[u,spec.deck+.08,(z+v)/2]].map(project)
        line(seal,dark,7);line(seal,'#ff8664',4)
      }
      const used=[]
      function annotate([x,y],label,color,sign){
        if(x<0||x>w||y<0||y>h)return
        g.beginPath();g.arc(x,y,5,0,Math.PI*2)
        g.fillStyle=color;g.fill();g.strokeStyle=dark;g.lineWidth=2;g.stroke()
        g.font='700 '+(mobile?12:14)+'px Flight, sans-serif'
        const width=Math.ceil(g.measureText(label).width)+20
        const l=Math.max(7,Math.min(w-width-7,x-width/2))
        const low=h<480?52:mobile?155:125,high=h-(mobile?113:96)
        if(high-low<36)return
        let t=Math.max(low,Math.min(high-26,y+sign*(mobile?31:40)-13))
        if(used.some(([a,b,c])=>a<l+width&&l<a+c&&Math.abs(b-t)<29)){
          t=t+32<=high-26?t+32:t-32
        }
        used.push([l,t,width])
        line([[x,y],[l+width/2,t+13]],color,1.1)
        g.fillStyle=dark;g.beginPath();g.roundRect(l,t,width,26,5);g.fill()
        g.fillStyle=color;g.textBaseline='middle';g.textAlign='center'
        g.fillText(label,l+width/2,t+13)
      }
      annotate(path[0],from,ice,1)
      annotate(path.at(-1),to,gold,-1)
    }
    // Orient from the view matrix so the cue follows arbitrary orbit angles.
    const m=camera.matrixWorldInverse.elements
    const angle=Math.atan2(-m[8],-m[9])
    g.save();g.translate(mobile?32:53,Math.min(h*.44,mobile?187:156))
    g.beginPath();g.arc(0,0,22,0,Math.PI*2);g.fillStyle=dark;g.fill()
    g.rotate(angle);line([[-6,4],[0,-12],[6,4],[0,1]],ice,1,ice);g.restore()
    g.textAlign='center';g.textBaseline='middle';g.font='600 11px Deck,sans-serif'
    g.fillStyle=ice;g.fillText('BOW',mobile?32:53,Math.min(h*.44,mobile?187:156)+29)
  }
  return {draw,dispose:clear}
}
