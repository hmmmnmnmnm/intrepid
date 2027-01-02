import {generators} from './sky-maps.js'
import {packMap} from './texture-transfer.js'

self.onmessage=({data})=>{
  const grain={image:{data}}
  for(const [key,generate] of Object.entries(generators)){
    const packet=packMap(generate(grain))
    self.postMessage({key,...packet},[packet.image.data.buffer])
  }
  self.postMessage(null)
}
