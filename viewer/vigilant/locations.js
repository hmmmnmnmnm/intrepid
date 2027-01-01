import {environments} from '../environments.js'

export const places=[...environments,{id:'dock',title:'Orbital docking',symbol:'bulkhead'}]
export const moored=env=>env==='berth'||env==='dock'

// A preset's sky is the original photograph's setting. Use it only when
// opening a link without a location. Apron and transfer shots need real
// hardware, even when filed under another heading in the public tour.
export function viewLocation(view,env){
 const stowed=['fitB4S','fitscoopP','fitanchor1P','transferLock'].includes(view.id)
 if(moored(view.env)&&(!stowed||view.env===env))return view.env
 return view.mode==='orbit'&&env==='berth'?'earth':env
}

export function linkLocation(view,env){
 return viewLocation(view,places.some(place=>place.id===env)?env:view.env||'earth')
}

// Only relocate the camera if its floor or machinery would disappear.
export function replacementView(state,env){
 const {view,zone,inTube}=state
 if(viewLocation(view,env)===env&&!inTube&&zone!=='car'&&zone!=='apron')return
 return env==='berth'?'landed':env==='dock'?'dock':'orbit'
}
