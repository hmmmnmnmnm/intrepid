import {createSound} from '../sound/index.js'

// The shared player gets only this ship's preferences. Bind its events
// to the real document so the browser's visibility and gesture rules apply.
const soundKey='vigilant.sound.v1'
export function vigilantSound(state,bank,doc,on) {
  const win=doc.defaultView
  const audioDocument={
    get hidden(){return doc.hidden},
    defaultView:{
      AudioContext:win.AudioContext||win.webkitAudioContext,
      localStorage:{
        getItem:()=>win.localStorage.getItem(soundKey),
        setItem:(_,value)=>win.localStorage.setItem(soundKey,value)
      }
    }
  }
  return createSound(state,bank,audioDocument,(_,type,fn)=>on(doc,type,fn))
}
