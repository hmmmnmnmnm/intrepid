import {qualityOf} from './quality.mjs'
import {loadGame,saveGame} from './core.mjs'

// A campaign has a safe checkpoint in addition to its resumable flight.
// Free play has its own pair of records. An open charter following
// the rescue keeps the voyage's ledger instead of overwriting free play.
export const freeSlot=s=>s.mode==='sandbox'&&!s.charter

export function recorder(storage){
  const prefix='intrepid.dead-reckoning.v1.'
  const memory=new Map()
  let durable=!!storage
  function get(key){
    if(memory.has(key))return memory.get(key)
    try{return storage?.getItem(prefix+key)??null}catch{durable=false;return null}
  }
  function put(key,v) {
    memory.set(key,v)
    try{storage?.setItem(prefix+key,v)}catch{durable=false}
  }
  function read(key='resume',free=false){
    try{
      const data=get((free?'free.':'')+key)
      if(!data||data.length>2500000)return null
      const {state,log}=JSON.parse(data)
      const s=loadGame(state)
      if(s.mission.result==='lost'||freeSlot(s)!==free)return null
      const records=Array.isArray(log)?log.filter(r=>r&&typeof r.text==='string'&&typeof r.from==='string'&&Number.isFinite(r.time)).slice(-120):[]
      return {s,records}
    }catch{return null}
  }
  function write(s,log,checkpoint=false) {
    if(s.mission.result==='lost')return
    const slot=freeSlot(s)?'free.':''
    const data=JSON.stringify({state:saveGame(s),log:log.slice(-120)})
    if(checkpoint)put(slot+'checkpoint',data)
    put(slot+'resume',data)
  }
  return {
    write,read,durable:()=>durable,available:(free=false)=>!!(read('resume',free)||read('checkpoint',free)),
    preferences:()=>({muted:get('muted')==='1',quality:qualityOf(get('quality'))}),
    configure:(muted,quality)=>{put('muted',muted?'1':'0');put('quality',quality)}
  }
}
