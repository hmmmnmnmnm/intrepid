// Only the active location can bind external textures. A quick trip to
// the cutaway or to a location without a survey can reuse the last set.
// Do not keep a full-resolution atlas of every visited world in VRAM.
import {mapped,plate} from './charts.js'
import {orbital} from './earth-survey.js'
import {coast,storm} from './flight-survey.js'

const charts={
  earth:['hasSurvey','widePass','nearPass'],
  dock:['hasSurvey','widePass','nearPass'],
  atmosphere:['hasCoast','coastMap'],
  jovian:['hasStorm','lowerStorm','upperStorm'],
  rocky:['hasCrater','regolithDetail'],
  deep:['hasReef','starNursery'],
  rings:['hasRingSurvey','cloudBelts','iceShell']
}
async function load(name,small){
  switch(name){
    case 'earth':case 'dock':return orbital(name,small)
    case 'atmosphere':return [await coast(small)]
    case 'jovian':return storm(small)
    case 'rocky':return [mapped(await plate('crater.jpg',2048,small),small)]
    case 'deep':return [mapped(await plate('cosmic-reef.jpg',3840,small),small)]
    case 'rings':return (await import('./saturn-survey.js')).saturnSurvey(small)
  }
}
export function regions(uniforms,small,refresh,read=load){
  let active,entry,expire,closed=false
  const unbind=()=>{
    if(!entry)return
    const [flag,...keys]=charts[entry.name]
    uniforms[flag].value=false
    for(const k of keys)uniforms[k].value=null
  }
  const discard=()=>{
    unbind()
    entry?.textures?.forEach(t=>t.dispose())
    entry=undefined
  }
  function bind(item){
    if(item!==entry||active!==item.name||!item.textures)return
    const [flag,...keys]=charts[item.name]
    keys.forEach((k,i)=>{uniforms[k].value=item.textures[i]})
    uniforms[flag].value=true
    refresh(item.name)
  }
  return {
    select(name){
      if(closed||name===active)return
      clearTimeout(expire)
      active=name
      if(!Object.hasOwn(charts,name)){
        unbind()
        if(entry)expire=setTimeout(discard,small?3000:24000)
        return
      }
      if(entry?.name===name){bind(entry);return}
      discard()
      const item=entry={name}
      read(name,small).then(textures=>{
        if(entry!==item){textures.forEach(t=>t.dispose());return}
        item.textures=textures
        bind(item)
      }).catch(e=>{
        if(item===entry){
          discard()
          console.warn('Using the base sky for '+name,e)
        }
      })
    },
    dispose(){closed=true;clearTimeout(expire);discard()}
  }
}
