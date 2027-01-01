import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { edges, grit, sunlight, weather } from '../surface.mjs'
import { createTerrain } from '../terrain.mjs'
import { createEstuary } from '../estuary.mjs'
import { createFieldsite } from '../fieldsite.mjs'
import { createOutpost } from '../outpost.mjs'
import { createConcourse } from '../concourse.mjs'
import { createMailroom } from '../mailroom.mjs'
import { createWorld } from '../draw-world.mjs'
import { loadSector } from '../sector.mjs'
import { compile, validator } from './surface-glsl.mjs'

const require = createRequire(new URL('../../viewer/package.json',import.meta.url))
let T
try {
  T = require('three')
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error
}
const geometry = {skip:!T && 'Requires the viewer Three.js dependency'}
const glsl = {skip:(!T && 'Requires the viewer Three.js dependency') || (!validator && 'Requires glslangValidator')}

// Merge several boxes the way the site builders do.
function slabs(...boxes) {
  const p = [], n = [], index = []
  for (const [w,h,d,x,y,z] of boxes) {
    const box = new T.BoxGeometry(w,h,d).translate(x,y,z), at = p.length/3
    p.push(...box.attributes.position.array)
    n.push(...box.attributes.normal.array)
    index.push(...Array.from(box.index.array,i => i+at))
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(n,3))
  return g.setIndex(index)
}

test('Edge wear measures each face in millimetres and leaves long axes alone', geometry, () => {
  const {rim} = edges(T,slabs([4,1,2,0,0,0],[90,1,2,0,9,0])).attributes
  for (let i = 0; i < 24; i++) {
    const half = [rim.getZ(i),rim.getW(i)]
    // Every corner lies on both edges of its own panel.
    assert.deepEqual([Math.abs(rim.getX(i)),Math.abs(rim.getY(i))],half)
    assert.ok(half.every(v => [2000,500,1000].includes(v)),String(half))
  }
  for (let i = 24; i < 48; i++) for (const [at,half] of [[rim.getX(i),rim.getZ(i)],[rim.getY(i),rim.getW(i)]])
    assert.ok(half === 32000 ? at === 0 : Math.abs(at) === half,at+' of '+half)
})

test('A roof casts one shadow along the sun and covers the floor from the sky', geometry, t => {
  const sun = sunlight(T,[slabs([6,.3,6,0,8,0])],[-32,-32,32,32],256)
  t.after(sun.dispose)
  assert.equal(sun.open(0,8.4,0),1,'the roof itself is lit')
  assert.equal(sun.open(0,0,0,1),0,'the sky is covered below it')
  assert.equal(sun.open(0,0,0),1,'low sun reaches under it')
  assert.equal(sun.open(-8*80/48,0,8*55/48),0,'its shadow lies away from the sun')
  assert.equal(sun.open(8*80/48,0,-8*55/48),1)
  assert.equal(sun.open(300,0,300),1,'open ground beyond the map')
})

test('Two sites share the wear pixels but own their texture lifetimes', geometry, () => {
  const left=grit(T), right=grit(T)
  assert.notEqual(left,right)
  assert.equal(left.image.data,right.image.data)
  let disposed=false
  right.addEventListener('dispose',()=>disposed=true)
  left.dispose()
  assert.equal(disposed,false)
  right.dispose()
  assert.equal(disposed,true)
})

test('The height field preserves subpixel rails, overlap and either face winding', geometry, t => {
  const ramp=new T.BufferGeometry()
  ramp.setAttribute('position',new T.Float32BufferAttribute([-4,2,-4, 4,6,-4, -4,2,4, 4,6,4],3))
  // Opposite windings on the two halves of an inclined four-metre rise.
  ramp.setIndex([0,1,2, 2,3,1])
  const rail=slabs([9,.03,.018,0,6.312,.04])
  const floor=slabs([13,.1,13,0,1,0])
  const sun=sunlight(T,[ramp,rail,floor],[-8,-8,8,8],128)
  t.after(()=>{sun.dispose();for(const g of [ramp,rail,floor])g.dispose()})
  for(const [x,z] of [[-2,-3],[2,3],[0,2]]){
    const surface=4+x*.5
    assert.equal(sun.open(x,surface-.25,z,1),0)
    assert.equal(sun.open(x,surface,z,1),1)
  }
  for(const x of [-3,0,3]){
    assert.equal(sun.open(x,6,.04,1),0)
    assert.equal(sun.open(x,6.5,.04,1),1)
    assert.equal(sun.open(x,6,.35,1),1)
  }
  for(const [x,z] of [[-8.01,2],[8,1],[.1,-8.01],[.1,8]])
    assert.equal(sun.open(x,-1,z,1),1)
})

test('Weathering keeps separate programs for separate finishes', geometry, t => {
  const wear = grit(T)
  t.after(() => wear.dispose())
  const paint = finish => weather(T,new T.MeshStandardMaterial(),{grit:wear,finish})
  const keys = ['coated','bark','vitrified'].map(f => paint(f).customProgramCacheKey())
  assert.equal(new Set(keys).size,3)
  assert.equal(paint('bark').customProgramCacheKey(),keys[1])
})

// A failed shader draws nothing, and no component test would notice.
test('Every site and contact material compiles', glsl, t => {
  const seen = new Set(), failed = []
  function check(root) {
    root.traverse(o => {
      if (!o.isMesh || seen.has(o.material)) return
      seen.add(o.material)
      const errors = compile(T,o)
      if (errors.length) failed.push(o.name+': '+errors.slice(0,3).join(' | '))
    })
  }
  for (const [create,place] of [[createTerrain,'atmosphere'],[createTerrain,'rocky'],[createTerrain,'moon'],
    [createEstuary,'atmosphere'],[createFieldsite,'rocky'],[createOutpost,'moon'],[createConcourse,'earth'],[createMailroom,'rings']]) {
    const group = new T.Group(), site = create(T,group,place,7)
    check(group)
    site.dispose?.()
  }
  const root = new T.Group(), world = createWorld(T,root)
  t.after(world.dispose)
  const s = {seed:17,time:0,flight:{},voyage:{records:{}}}
  for (const place of ['rings','orbit','jovian','earth','deep']) {
    loadSector(s,place)
    s.time++
    world.update(s,1/60)
    check(root)
  }
  assert.ok(seen.size > 40)
  assert.deepEqual(failed,[])
})
