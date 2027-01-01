(() => {
  'use strict'
  const one = selector => document.querySelector(selector)
  const all = selector => Array.from(document.querySelectorAll(selector))
  const show = (el, yes) => {el.hidden = !yes}
  const press = (el, yes) => el.setAttribute('aria-pressed',String(yes))
  const two = value => String(value).padStart(2,'0')
  const wrap = (n, count) => (n+count)%count
  const photos = all('.photo')
  const plates = all('.plate')
  const entries = new Map([...photos,...plates].map(a=>[a.dataset.open,a]))
  document.documentElement.classList.add('enhanced')

  // The disclosure and its viewer links also work without JavaScript.
  const picker = one('#ship-picker')
  const trigger = picker.querySelector('summary')
  const choices = all('#ship-picker a')
  function dismissPicker(event){
    if(picker.open && !picker.contains(event.target))picker.open=false
  }
  document.addEventListener('click',dismissPicker)
  document.addEventListener('focusin',dismissPicker)
  document.addEventListener('keydown',event=>{
    if(event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing || one('#lightbox').open)return
    if(event.shiftKey && event.code==='KeyV' && !event.repeat && !event.target.closest?.('input,textarea,select,[contenteditable]')){
      event.preventDefault()
      picker.open=true
      choices[0].focus()
    }else if(event.key==='Escape' && picker.open){
      picker.open=false
      trigger.focus({preventScroll:true})
    }else if(picker.contains(event.target) && ['ArrowDown','ArrowUp'].includes(event.key)){
      event.preventDefault()
      picker.open=true
      const index=choices.indexOf(event.target)
      const step=event.key==='ArrowDown'?1:-1
      choices[wrap((index<0 && step<0?0:index)+step,choices.length)].focus()
    }
  })
  window.addEventListener('pageshow',()=>{picker.open=false})

  // Change the portrait only on request. None of the other hero shots are preloaded.
  const portraits = [['orbit','Port bow'],['trailing','Torch wake'],['parked','Caldera 09'],['winghead','Bow elevation']]
  let frame = 0
  for (const control of all('[data-portrait]')) control.addEventListener('click',()=>{
    frame = wrap(frame+Number(control.dataset.portrait), portraits.length)
    const [key,name] = portraits[frame]
    const shot = entries.get('photo/'+key)
    const img = one('#portrait')
    img.alt = shot.dataset.caption
    img.srcset = [shot.querySelector('img').src+' 736w', shot.dataset.medium+' 1700w', shot.href+' 2880w'].join(', ')
    img.src = shot.dataset.medium
    one('#enlarge').href = shot.href
    one('#enlarge').dataset.open = shot.dataset.open
    one('#pno').textContent = two(frame+1)
    one('#pname').textContent = name
  })

  for (const order of all('.orders details')) order.addEventListener('toggle',()=>{
    if(order.open)one('.plot').dataset.phase=order.dataset.point
    else if(!one('.orders details[open]'))one('.plot').dataset.phase=''
  })

  function inspect(index) {
    for(const button of all('[data-station]'))press(button, button.dataset.station===index)
    for(const panel of all('.station-info article'))show(panel, panel.id==='station-'+index)
  }
  for (const button of all('[data-station]'))
    button.addEventListener('click',()=>inspect(button.dataset.station))
  inspect(one('.station-tabs [aria-pressed=true]').dataset.station)

  const more = one('#more')
  const pageSize = 12
  let selection = photos, limit = pageSize
  function display() {
    const kept = new Set(selection.slice(0,limit))
    for(const photo of photos)show(photo,kept.has(photo))
    one('#tally').textContent = kept.size + ' of ' + selection.length
    show(more,kept.size<selection.length)
  }
  for (const button of all('[data-filter]')) button.addEventListener('click',()=>{
    for(const b of all('[data-filter]'))press(b,b===button)
    const name = button.dataset.filter
    selection = name==='All' ? photos : photos.filter(a=>a.dataset.group===name)
    limit = pageSize
    display()
  })
  more.addEventListener('click',()=>{
    const first = selection[limit]
    limit+=pageSize
    display()
    first?.focus({preventScroll:true})
    first?.scrollIntoView({block:'nearest'})
  })
  display()

  const nav = all('.mast nav a')
  let scrollPending = false
  function syncNav(){
    const edge = one('.mast').getBoundingClientRect().height+65
    for(const a of nav){
      const r=one(a.hash).getBoundingClientRect()
      if(r.top<=edge && r.bottom>edge)a.setAttribute('aria-current','location')
      else a.removeAttribute('aria-current')
    }
    scrollPending=false
  }
  function requestSync(){
    if(!scrollPending){scrollPending=true;requestAnimationFrame(syncNav)}
  }
  window.addEventListener('scroll',requestSync,{passive:true})
  window.addEventListener('resize',requestSync)
  requestSync()

  const dialog=one('#lightbox')
  if(!dialog.showModal)return
  const image=one('#light-img'), view=one('#viewport'), full=one('#full')
  let active=null, sequence=[], opener=null, moved=false
  let zoom=1, tx=0, ty=0
  const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n))

  function constrain(){
    const {clientWidth:w,clientHeight:h}=view
    const ratio=image.naturalWidth/image.naturalHeight || 1
    const dx=Math.max(0,(Math.min(w,h*ratio)*zoom-w)/2)
    const dy=Math.max(0,(Math.min(h,w/ratio)*zoom-h)/2)
    tx=clamp(tx,-dx,dx)
    ty=clamp(ty,-dy,dy)
    image.style.transform=`translate(${tx}px,${ty}px) scale(${zoom})`
    view.classList.toggle('zoomed',zoom>1)
    one('#zoom-out').disabled=zoom<=1
    one('#zoom-in').disabled=zoom>=12
    one('#zoom-fit').textContent=zoom===1?'Fit':Math.round(zoom*100)+'%'
  }
  function magnify(amount,x,y){
    const scale=clamp(amount,1,12)
    const rect=view.getBoundingClientRect()
    const px=x==null?0:x-rect.left-rect.width/2
    const py=y==null?0:y-rect.top-rect.height/2
    tx=px-(px-tx)*scale/zoom
    ty=py-(py-ty)*scale/zoom
    zoom=scale
    if(zoom===1)tx=ty=0
    constrain()
  }
  image.addEventListener('load',constrain)
  image.addEventListener('error',()=>show(one('#image-error'),true))
  one('#zoom-in').onclick=()=>magnify(zoom*1.6)
  one('#zoom-out').onclick=()=>magnify(zoom/1.6)
  one('#zoom-fit').onclick=()=>magnify(1)
  window.addEventListener('resize',()=>{if(dialog.open)constrain()})
  view.addEventListener('wheel',ev=>{
    if(ev.ctrlKey)return
    ev.preventDefault()
    magnify(zoom*Math.exp(-ev.deltaY*(ev.deltaMode===1?.06:.0016)),ev.clientX,ev.clientY)
  },{passive:false})

  // One history entry per visit to the lightbox, however many plates are seen.
  // Pasted fragments also work, even for images beyond the current grid page.
  const pointers = new Map()
  let start=null, pinch=0, lastTap=null
  // Keep one history entry when switching sightlines at the same location,
  // or comparing the same fitting in different positions.
  const angles=one('#angles')
  const matches=new Map()
  function pair(list){
    const choices=list.map(([key,name])=>[entries.get('photo/'+key),name])
    if(choices.every(([item])=>item))for(const [item] of choices)matches.set(item,choices)
  }
  for(const item of photos){
    const prefix='photo/world-orbit-'
    if(!item.dataset.open.startsWith(prefix))continue
    const id=item.dataset.open.slice(prefix.length)
    pair([['world-orbit-'+id,'Exterior'],['world-command-'+id,'Bridge'],['world-lounge-'+id,'Lounge']])
  }
  pair([['cellclosed','Jacket'],['cellcut','Section']])
  pair([['intake-earth','Sealed'],['intake-jovian','Open']])
  pair([['refuel','Sealed'],['refuelmid','Travel'],['refuelopen','Open']])
  pair([['strut-main','Down'],['strut-partial','Travel'],['strut-stow','Stowed']])
  pair([['strut-nose','Level'],['strut-nosebed','Rock']])
  pair([['suit','In the rack'],['groundcrew','On the apron']])
  pair([['fieldteam','H6'],['crawlers','D8'],['quadout','Survey flight']])
  pair([['overhaul','Plates shut'],['overhaulopen','Raised']])
  pair([['bays','Sealed'],['baydoors','Open'],['payload','Array']])
  pair([['sideaft','Fairing'],['exhaust','Louvres'],['tailbelly','Underside']])
  pair([['boarding','Apron'],['rampfoot','Toe'],['rampsill','Sill']])
  pair([['baya','Bay A'],['dorsal','Dorsal'],['wingroot','Wing root']])
  pair([['hold','Bay'],['lash','Restraint'],['crossstairs','Stairs']])
  pair([['bridge','Bridge'],['command','Command'],['jumpopen','Seats']])
  pair([['plantcross','Power'],['plantfeed','Diamond rod'],['jumpstatus','Jump']])
  pair([['workbench','Bench'],['overlook','Overlook']])
  function sightlines(item){
    const choices=matches.get(item)
    if(!choices){
      if(angles.contains(document.activeElement))one('#visit').focus()
      show(angles,false)
      return
    }
    while(angles.children.length<choices.length){
      const button=document.createElement('button')
      button.type='button'
      button.setAttribute('aria-controls','light-img')
      angles.append(button)
    }
    Array.from(angles.children).forEach((button,i)=>{
      if(i>=choices.length&&button===document.activeElement)angles.firstElementChild.focus()
      show(button,i<choices.length)
      if(i>=choices.length)return
      const [target,label]=choices[i]
      button.textContent=label
      press(button,target===item)
      button.onclick=()=>{if(target!==active)replace(target)}
    })
    show(angles,true)
  }
  function present(item, group){
    if(!item)return
    const isDrawing=item.classList.contains('plate')
    if(group)sequence=group
    if(!sequence.includes(item))sequence=isDrawing?plates:photos
    active=item
    const {title,caption,visit}=item.dataset
    pointers.clear()
    start=lastTap=null
    show(one('#image-error'),false)
    one('#light-title').textContent=title
    one('#light-text').textContent=caption
    one('#light-order').textContent=(isDrawing?'SVG ':'')+two(sequence.indexOf(item)+1)+' / '+two(sequence.length)
    one('#visit').href=visit
    one('#visit span').textContent=isDrawing?'Interactive plan':'View in 3D'
    one('#original').href=item.href
    sightlines(item)
    image.alt=title+' — '+caption
    image.src=item.href
    if(!dialog.open)dialog.showModal()
    magnify(1)
  }
  function move(delta){replace(sequence[wrap(sequence.indexOf(active)+delta,sequence.length)])}
  function replace(item){
    history.replaceState(history.state,'','#'+item.dataset.open)
    present(item)
  }
  let ownFull=false
  show(full,Boolean(document.fullscreenEnabled && document.documentElement.requestFullscreen))
  async function toggleFull(){
    if(full.hidden)return
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else {await document.documentElement.requestFullscreen();ownFull=true}
    }catch{show(full,false)}
  }
  full.onclick=toggleFull
  document.addEventListener('fullscreenchange',()=>{
    if(!document.fullscreenElement)ownFull=false
    const label=document.fullscreenElement?'Exit full screen':'Enter full screen'
    full.setAttribute('aria-label',label)
    full.title=label+' (F)'
    if(dialog.open)constrain()
  })
  function dismiss(){
    if(!dialog.open)return
    if(ownFull && document.fullscreenElement)document.exitFullscreen().catch(()=>{})
    dialog.close()
    opener?.focus({preventScroll:true})
    opener=active=null
    sequence=[]
  }
  function close(){
    if(history.state?.plateVisit){history.back();return}
    const target=active.classList.contains('plate')?'#plans':'#gallery'
    history.replaceState(null,'',target)
    dismiss()
    one(target).scrollIntoView()
  }
  function route(){
    const item=entries.get(location.hash.slice(1))
    if(!item)dismiss()
    else if(item!==active)present(item)
  }
  document.addEventListener('click',ev=>{
    const a=ev.target.closest?.('a[data-open]')
    if(!a||ev.defaultPrevented||ev.button||ev.metaKey||ev.altKey||ev.shiftKey||ev.ctrlKey)return
    const item=entries.get(a.dataset.open)
    if(!item)return
    ev.preventDefault()
    opener=a
    history.pushState({plateVisit:true},'','#'+a.dataset.open)
    const group=a.hasAttribute('data-log') ? photos.filter(p=>p.dataset.group==='Flight log')
      : a.classList.contains('photo') ? selection : item.classList.contains('plate') ? plates : photos
    const video=one('#trailer video')
    if(video && !video.paused)video.pause()
    present(item,group)
  })
  window.addEventListener('popstate',route)
  window.addEventListener('hashchange',route)
  dialog.addEventListener('cancel',ev=>{ev.preventDefault();close()})
  one('#close').onclick=close
  one('#prev').onclick=()=>move(-1)
  one('#next').onclick=()=>move(1)
  dialog.addEventListener('keydown',ev=>{
    if(ev.altKey||ev.ctrlKey||ev.metaKey)return
    if(ev.shiftKey && zoom>1 && ev.key.startsWith('Arrow')){
      const step=Math.max(40,Math.min(view.clientWidth,view.clientHeight)/5)
      if(ev.key==='ArrowUp')ty+=step
      if(ev.key==='ArrowDown')ty-=step
      if(ev.key==='ArrowLeft')tx+=step
      if(ev.key==='ArrowRight')tx-=step
      ev.preventDefault()
      constrain()
      return
    }
    const actions={ArrowRight:()=>move(1),ArrowLeft:()=>move(-1),
      Home:()=>move(-sequence.indexOf(active)),End:()=>move(sequence.length-1-sequence.indexOf(active)),
      '+':()=>magnify(zoom*1.6),'=':()=>magnify(zoom*1.6),'-':()=>magnify(zoom/1.6),'0':()=>magnify(1),
      f:toggleFull,F:toggleFull,Escape:close}
    if(Object.hasOwn(actions,ev.key)){
      ev.preventDefault()
      actions[ev.key]()
    }
  })

  const distance=()=>{
    const [a,b]=pointers.values()
    return Math.hypot(a.x-b.x,a.y-b.y)
  }
  view.addEventListener('pointerdown',ev=>{
    if(ev.button!==0)return
    const pos={x:ev.clientX,y:ev.clientY}
    view.setPointerCapture?.(ev.pointerId)
    pointers.set(ev.pointerId,pos)
    if(pointers.size===1){start=pos;moved=false}
    else if(pointers.size===2){pinch=distance();start=null;lastTap=null}
  })
  view.addEventListener('pointermove',ev=>{
    const old=pointers.get(ev.pointerId)
    if(!old)return
    const x=ev.clientX,y=ev.clientY
    pointers.set(ev.pointerId,{x,y})
    if(pointers.size===2){
      const [a,b]=pointers.values(), next=distance()
      if(pinch>0)magnify(zoom*next/pinch,(a.x+b.x)/2,(a.y+b.y)/2)
      pinch=next
    }else if(pointers.size===1){
      if(start && Math.hypot(start.x-x,start.y-y)>6)moved=true
      if(zoom>1){tx+=x-old.x;ty+=y-old.y;constrain()}
    }
  })
  view.addEventListener('pointercancel',ev=>{pointers.delete(ev.pointerId);start=lastTap=null})
  view.addEventListener('pointerup',ev=>{
    if(!pointers.delete(ev.pointerId)||!start||pointers.size)return
    const dx=ev.clientX-start.x,dy=ev.clientY-start.y
    start=null
    if(zoom===1 && Math.abs(dx)>55 && Math.abs(dx)>Math.abs(dy)*1.45){
      move(dx>0?-1:1)
    }else if(!moved){
      const now=performance.now()
      if(ev.pointerType==='mouse'||(lastTap && now-lastTap.time<340 && Math.hypot(ev.clientX-lastTap.x,ev.clientY-lastTap.y)<28)){
        magnify(zoom>1?1:2.5,ev.clientX,ev.clientY)
        lastTap=null
      }else lastTap={time:now,x:ev.clientX,y:ev.clientY}
    }
  })
  route()
})()
