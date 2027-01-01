import test from 'node:test'
import assert from 'node:assert/strict'
import {byId} from './views.js'
import spec from './ship.json' with {type:'json'}

test('Bridge chair views, deck panels and loom sockets agree',()=>{
  const groups=Object.values(spec.groups)
  const sockets=spec.hotel.filter(run=>run.system==='loom')
  for(const seat of spec.seats.filter(s=>!s.id.startsWith('battle'))){
    const key=seat.id
    const view=byId.get('seat'+key[0].toUpperCase()+key.slice(1))
    assert.equal(view.seat,key)
    assert.deepEqual(view.eye,seat.eye,key)
    assert.equal(groups.filter(g=>g.system==='deck'&&g.screen==='panel/'+key).length,1,key)
    // Each socket lies ahead of its chair, within arm’s reach.
    // Use the chair axis. A camera preset can look slightly inboard.
    const [x,,z]=view.eye,[u,,v]=seat.target
    const dx=u-x,dz=v-z
    const matches=sockets.filter(run=>{
      const [a,,b]=run.path.at(-1)
      return Math.abs(Math.hypot(a-x,b-z)-.670)<.0001 && dx*(a-x)+dz*(b-z)>0 &&
        Math.abs(dx*(b-z)-dz*(a-x))<.001*Math.hypot(dx,dz)
    })
    const label=key==='systems'||key==='operations'?'watch stations':key
    assert.deepEqual(matches.map(run=>run.id),[(x>0?'S':'P')+' · '+label],key)
  }
})
