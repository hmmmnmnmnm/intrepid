(() => {
  const wrap = (index, count) => (index+count)%count
  // The disclosure and its viewer links also work without JavaScript.
  const picker = document.querySelector('#ship-picker')
  const trigger = picker.querySelector('summary')
  const choices = Array.from(picker.querySelectorAll('a'))
  picker.addEventListener('toggle',()=>{
    if(picker.open && window.matchMedia('(max-height:530px)').matches)
      picker.scrollIntoView({block:'start'})
  })
  function dismissPicker(event){
    if(picker.open && !picker.contains(event.target))picker.open=false
  }
  document.addEventListener('click',dismissPicker)
  document.addEventListener('focusin',dismissPicker)
  document.addEventListener('keydown',event=>{
    if(event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing || document.querySelector('#lightbox').open)return
    if(event.shiftKey && event.code==='KeyV' && !event.repeat && !event.target.closest?.('input,textarea,select,[contenteditable]')){
      event.preventDefault()
      picker.open=true
      picker.scrollIntoView({block:'start'})
      choices[0].focus({preventScroll:true})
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
  window.addEventListener('pageshow',event=>{if(event.persisted)picker.open=false})
})()
