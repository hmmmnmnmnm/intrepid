import {clamp} from './math.mjs'

const keys={
  Escape:'exit',F2:'exit',KeyV:'view',KeyH:'hide',KeyR:'grid',
  Equal:'in',Minus:'out',NumpadAdd:'in',NumpadSubtract:'out',
  Digit0:'reset',Numpad0:'reset',Enter:'save',NumpadEnter:'save'
}
const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}

// The shutter borrows the existing WebGL buffer during a paused frame.
// No second renderer, off-screen copy, persistent bitmap or upload.
export function surveyCamera(root,canvas,{draw,redraw,exit}){
  const doc=root.ownerDocument,win=doc.defaultView
  const el=id=>root.querySelector('[data-lens="'+id+'"]')
  const note=root.querySelector('.camera-note'),grid=root.querySelector('.thirds')
  const clean=()=>root.classList.contains('clean')
  const live=new Map(),off=[]
  let setup,lens,drag,gone=false,pending=false
  function listen(node,type,fn,options){
    node.addEventListener(type,fn,options)
    off.push(()=>node.removeEventListener(type,fn,options))
  }
  function update(){
    const {view,zoom}=lens
    el('view').hidden=view==='walk'
    el('view').querySelector('span').textContent=view==='chase'?'Bridge':'Exterior'
    el('reset').textContent=zoom.toFixed(1)+'×'
    el('out').disabled=zoom<=.8
    el('in').disabled=zoom>=3.5
    root.querySelector('.kicker span').textContent=setup.location+' · '+canvas.width+' × '+canvas.height
    note.textContent='Drag to '+(view==='chase'?'orbit':'look around')+'  ·  Scroll to zoom  ·  0 resets the frame'
    redraw()
  }
  function reset(view){
    lens={view,yaw:0,pitch:0,zoom:1,orbit:{...setup.orbit}}
    update()
  }
  function open(s,orbit){
    setup={location:doc.getElementById('mission-code')?.textContent||s.place,
      place:s.place,time:Math.floor(s.time),landed:s.landed||s.approach?.surface,orbit:{...orbit}}
    grid.hidden=true
    el('grid').setAttribute('aria-pressed','false')
    root.classList.remove('clean')
    reset(s.view)
    root.focus({preventScroll:true})
  }
  function turn(dx,dy){
    const f=1/lens.zoom
    if(lens.view==='chase'){
      const a=lens.orbit
      a.yaw+=dx*f
      a.pitch=clamp(a.pitch+dy*f,setup.landed?-.16:-1.43,1.03)
    }else{
      // The viewpoint remains at the eye in the suit, or at the headrest.
      lens.yaw+=dx*f
      lens.pitch=clamp(lens.pitch+dy*f,-1.28,1.28)
    }
    redraw()
  }
  function zoom(scale){
    lens.zoom=clamp(lens.zoom*scale,.8,3.5)
    update()
  }
  function release(url){
    win.URL.revokeObjectURL(url)
    win.clearTimeout(live.get(url))
    live.delete(url)
  }
  function expose(){
    if(pending)return
    const name='Intrepid-'+setup.place+'-'+String(setup.time).padStart(5,'0')+'-'+lens.view+'.png'
    pending=el('save').disabled=true
    const finish=blob=>{
      pending=el('save').disabled=false
      if(gone)return
      if(!blob){note.textContent='Camera unavailable. Try another frame.';return}
      const a=doc.createElement('a')
      const url=win.URL.createObjectURL(blob)
      a.download=name
      a.href=url
      live.set(url,win.setTimeout(()=>release(url),30000))
      doc.body.append(a)
      a.click()
      a.remove()
      note.textContent='Plate recorded  ·  '+name
    }
    // preserveDrawingBuffer stays off. Read back in the render task.
    draw()
    try{canvas.toBlob(finish,'image/png')}catch{finish(null)}
  }
  function use(op){
    if(op==='exit'){drag=null;exit();return}
    if(op==='view'&&lens.view!=='walk')reset(lens.view==='chase'?'cockpit':'chase')
    if(op==='reset')reset(lens.view)
    if(op==='in'||op==='out')zoom(op==='in'?1.2:1/1.2)
    if(op==='grid'){
      grid.hidden=!grid.hidden
      el('grid').setAttribute('aria-pressed',String(!grid.hidden))
    }
    if(op==='hide')root.classList.toggle('clean')
    if(op==='save')expose()
  }
  listen(root,'click',e=>{
    const op=e.target.closest('[data-lens]')?.dataset.lens
    if(op)use(op)
    if(root.hidden||!e.detail||!op)return
    root.focus({preventScroll:true})
  })
  listen(win,'keydown',e=>{
    if(root.hidden||e.ctrlKey||e.altKey||e.metaKey||e.defaultPrevented)return
    if(e.code==='Enter'&&e.target?.closest?.('button'))return
    if(e.code==='Tab'){
      if(clean())use('hide')
      const options=[...root.querySelectorAll('button')].filter(b=>!b.hidden&&!b.disabled)
      const i=options.indexOf(doc.activeElement)
      e.preventDefault()
      options[(i<0?(e.shiftKey?options.length-1:0):(i+(e.shiftKey?-1:1)+options.length)%options.length)].focus()
      return
    }
    const d=directions[e.code],op=keys[e.code]
    if(!d&&!op)return
    e.preventDefault()
    if(d)turn(d[0]*.05,d[1]*.05)
    else if(!e.repeat||op==='in'||op==='out')use(op)
  })
  listen(root,'pointerdown',e=>{
    if(e.button!==0||drag||e.target.closest('button'))return
    root.focus({preventScroll:true})
    root.setPointerCapture?.(e.pointerId)
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,travel:0}
  })
  listen(root,'pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    drag.travel+=Math.abs(dx)+Math.abs(dy)
    drag.x=e.clientX;drag.y=e.clientY
    const rate=3.1/Math.max(280,root.clientHeight)
    turn(dx*rate,dy*rate)
  })
  function releaseDrag(e){
    if(!drag||drag.id!==e.pointerId)return
    if(e.type==='pointerup'&&drag.travel<5&&clean())use('hide')
    drag=null
  }
  for(const type of ['pointercancel','pointerup','lostpointercapture'])listen(root,type,releaseDrag)
  listen(root,'wheel',e=>{
    e.preventDefault()
    zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode?15:1),-240,240)*.0014))
  },{passive:false})
  return {open,update,get lens(){return lens},dispose(){
    gone=true
    for(const fn of off)fn()
    for(const url of live.keys())release(url)
  }}
}
