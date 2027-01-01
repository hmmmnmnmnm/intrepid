import {clamp,targetOf} from './math.mjs'

const bindings={
  KeyG:'assist',KeyT:'objectiveTarget',KeyV:'view',KeyC:'walk',KeyI:'interact',KeyJ:'jump',
  KeyR:'missile',KeyB:'probe',KeyH:'repair',KeyY:'isolate',KeyK:'skirmish',KeyZ:'defence',
  KeyN:'nav',KeyP:'engineering',KeyL:'logbook',KeyM:'mute',Backquote:'logbook',
  Tab:'cycle',Enter:'primary',NumpadEnter:'primary',Escape:'pause',F1:'help',F2:'photo'
}
const flightKeys=new Set(['KeyW','KeyS','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyA','KeyD','KeyQ','KeyE',
  'ShiftLeft','ShiftRight','KeyX','KeyF','Space','ControlLeft','ControlRight','KeyU','KeyO','KeyD','KeyA'])
const fields='input,textarea,select,[contenteditable="true"]'
const axis=n=>clamp(n,-1,1)

export function makeInput({doc,canvas,read,dispatch,unlock,pick}){
  const win=doc.defaultView
  const keys=new Set(),touch=new Map(),offs=[]
  let stick,inspect,stickyScan='',quickFire=0,stopping=false
  const orbit={yaw:0,pitch:0,zoom:1}
  const on=(el,name,fn,options)=>{
    el.addEventListener(name,fn,options)
    offs.push(()=>el.removeEventListener(name,fn,options))
  }
  function reset(){
    keys.clear();stick=inspect=null;touch.clear();stickyScan='';quickFire=0;stopping=false
    orbit.yaw=0;orbit.pitch=0
    canvas.style.cursor=''
  }
  function keydown(e){
    if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing||e.defaultPrevented)return
    const {s,page}=read()
    if(e.target?.closest?.(fields)&&e.code!=='Escape')return
    if(page){
      if(['nav','engineering','logbook','market','fieldmap'].includes(page)){
        const action=e.code==='KeyN'&&s.voyage.outside?'fieldmap':bindings[e.code]
        if(e.code==='Escape'||page===action){
          e.preventDefault();dispatch({type:'close'})
        }else if(['nav','engineering','logbook','fieldmap'].includes(action)&&!e.repeat){
          e.preventDefault();dispatch({type:action})
        }
      }
      return
    }
    if(e.target?.closest?.('button,a')&&(e.code==='Space'||e.key==='Enter'))return
    const active=s.view!=='walk'
    if(s.voyage.outside&&e.code==='KeyF'){
      e.preventDefault()
      if(!e.repeat)dispatch({type:'torch'})
      return
    }
    if(flightKeys.has(e.code)&&active){
      e.preventDefault()
      if(!e.repeat){
        keys.add(e.code)
        if(e.code==='Space')quickFire=2
        if(e.code==='KeyF')stickyScan=''
      }
      return
    }
    const type=bindings[e.code]
    if(!type)return
    if(!active&&!['pause','walk','interact','nav','logbook','engineering','mute','repair','isolate','help','primary','photo'].includes(type))return
    e.preventDefault()
    if(!e.repeat)dispatch({type})
  }
  function hold(e){
    const key=e.target.closest?.('[data-hold]')?.dataset.hold
    if(key){
      e.preventDefault()
      touch.set(e.pointerId,key)
      e.target.setPointerCapture?.(e.pointerId)
    }
    const action=e.target.closest?.('[data-do]')?.dataset.do
    if(action==='fire'&&!read().page){
      touch.set(e.pointerId,'Space')
      quickFire=2
    }
  }
  function pointer(e){
    const {s,page}=read()
    if(page||s.view==='walk')return
    const point={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0}
    canvas.focus({preventScroll:true})
    if(e.button===2&&s.view==='chase')inspect={...point,yaw:orbit.yaw,pitch:orbit.pitch}
    else if(e.button===0)stick=point
    else return
    canvas.setPointerCapture?.(e.pointerId)
  }
  function panel(e){
    const {s,page,graphics}=read()
    if(page||s.view!=='cockpit'||!graphics?.deck)return
    const box=canvas.getBoundingClientRect()
    return graphics.deck.pick(graphics.camera,2*(e.clientX-box.left)/box.width-1,1-2*(e.clientY-box.top)/box.height)
  }
  function move(e){
    if(!inspect&&!stick)canvas.style.cursor=panel(e)?'pointer':''
    if(inspect&&inspect.id===e.pointerId){
      orbit.yaw=inspect.yaw+(e.clientX-inspect.x)*.007
      orbit.pitch=clamp(inspect.pitch+(e.clientY-inspect.y)*.005,read().s.landed?-.26:-1.4,1.08)
    }
    if(stick&&stick.id===e.pointerId){
      stick.dx=e.clientX-stick.x
      stick.dy=e.clientY-stick.y
    }
  }
  function release(e){
    touch.delete(e.pointerId)
    if(stick&&stick.id===e.pointerId){
      if(e.type==='pointerup'&&Math.hypot(stick.dx,stick.dy)<6&&!read().page){
        const action=panel(e)
        if(action)dispatch({type:action})
        else{
          const closest=pick(e.clientX,e.clientY)
          if(closest)dispatch({type:'select',id:closest})
        }
      }
      stick=null
    }
    if(inspect&&inspect.id===e.pointerId)inspect=null
  }
  function wheel(e){
    if(read().s.view!=='chase'||read().page)return
    e.preventDefault()
    orbit.zoom=clamp(orbit.zoom*Math.exp(e.deltaY*.0008),.75,2.2)
  }
  on(win,'keydown',unlock,true)
  on(win,'pointerdown',unlock,true)
  on(win,'keydown',keydown)
  on(win,'keyup',e=>keys.delete(e.code))
  on(win,'blur',reset)
  on(doc,'pointerdown',hold)
  on(canvas,'pointerdown',pointer)
  on(canvas,'pointermove',move)
  on(canvas,'pointerleave',()=>{canvas.style.cursor=''})
  on(canvas,'wheel',wheel,{passive:false})
  on(canvas,'contextmenu',e=>e.preventDefault())
  on(win,'pointerup',release,true)
  on(win,'pointercancel',release,true)
  on(doc,'click',e=>{
    const action=e.target.closest?.('[data-do]')
    if(!action||action.disabled)return
    const type=action.dataset.do
    dispatch({type})
    if(!read().page)canvas.focus({preventScroll:true})
  })
  function held(k){
    if(keys.has(k))return 1
    for(const v of touch.values())if(v===k)return 1
    return 0
  }
  function sample(s,dt){
    if(s.view==='walk')return {}
    const easing=Math.exp(-dt*7)
    if(!inspect){orbit.yaw*=easing;orbit.pitch*=easing}
    const drag=n=>axis(Math.sign(n)*Math.max(0,Math.abs(n)-6)/115)
    if(stickyScan&&(s.target!==stickyScan||targetOf(s)?.scanned||s.nav.jumping))stickyScan=''
    if(stopping&&(s.flight.speed<.25||held('KeyW')||held('KeyS')||s.approach?.active||s.scoop?.active||s.landed))stopping=false
    const fire=!!held('Space')||quickFire>0
    if(quickFire>0)quickFire--
    return {
      pitch:axis(held('ArrowUp')-held('ArrowDown')-drag(stick?.dy||0)),
      yaw:axis(held('KeyD')+held('ArrowRight')-held('KeyA')-held('ArrowLeft')+drag(stick?.dx||0)),
      throttle:held('KeyW')-held('KeyS'),strafe:held('KeyO')-held('KeyU'),lift:0,
      roll:held('KeyE')-held('KeyQ'),brake:!!held('KeyX')||stopping,
      boost:!!(held('ShiftLeft')||held('ShiftRight')),focus:!!(held('ControlLeft')||held('ControlRight')),
      fire,scan:!!held('KeyF')||!!stickyScan
    }
  }
  return {sample,reset,orbit,
    scan:s=>{stickyScan=stickyScan?'':s.target},scanning:()=>!!stickyScan||!!held('KeyF'),
    brake:()=>{stopping=true},fire:()=>{quickFire=6},dispose:()=>offs.splice(0).forEach(off=>off())}
}
