import { CanvasTexture, SRGBColorSpace } from 'three'
import { displaySampler } from './feeds.js'
import { design } from './stage/stations.js'
import { makePanels } from './stage/panels.js'
import { watch } from './stage/watch.js'

// The model tour only flies a reference profile. The game attaches its
// own flight computer to the same meshes, never both at once.
export function bridgeInstruments(ship,doc){
  const screens=makePanels({CanvasTexture,SRGBColorSpace},ship,doc,displaySampler)
  let time=0, tick, wasInside=false, lastMode, fontsReady=false
  if(doc.fonts?.load){
    Promise.all([doc.fonts.load('700 32px Flight'),doc.fonts.load('600 24px Deck')])
      .then(()=>{fontsReady=true}).catch(()=>{}) // system face if unavailable
  }
  function update(s,dt){
    time+=dt
    const [x,y,z]=s.position
    const inside=s.mode==='walk'&&!s.chase&&Math.abs(x)<4.2&&y>-.5&&y<2.8&&
      z>design.stations[6]-.4&&z<design.stations[7]+.4
    if(!inside){
      if(wasInside)screens.update(false)
      wasInside=false
      return
    }
    const now=Math.floor(time*10)
    const mode=s.environment+' '+s.load+' '+s.tally?.count+' '+!!s.seat+' '+fontsReady
    if(wasInside&&tick===now&&lastMode===mode)return
    wasInside=true;tick=now;lastMode=mode
    const r=watch(s,time)
    screens.update('bridge',r,key=>{
      if(key==='overhead')return mode+' '+Math.floor(time)
      if(key==='console3')return mode
      if(r.mode==='jump')return mode+' '+Math.floor(time*5)
      if(key==='console4')return mode+' '+r.heading
      return mode+' '+r.heading+' '+r.pitch+' '+r.bank
    })
  }
  return {update,dispose:screens.dispose}
}
