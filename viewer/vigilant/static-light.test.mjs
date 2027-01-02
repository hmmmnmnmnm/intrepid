import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {staticLight} from './static-light.js'
import {source,maps} from './cabin-transfer.js'
import {deckField,lightLayout} from './lighting.js'
import spec from './ship.json' with {type:'json'}

test('Static light still matches the model, room owners and light sources',()=>{
 const data=readFileSync(new URL('../../docs/viewer/vigilant/Vigilant.glb',import.meta.url))
 assert.equal(createHash('sha256').update(data).digest('hex'),source,'rebake after geometry changes')
 let field
 deckField(lightLayout(spec),f=>{field={...f,data:f.data.slice()}})
 const before=field.data.slice(),ids=new Set(maps.map(([id])=>field.ids.get(id)))
 const count=maps.reduce((sum,m)=>sum+m[4].length/4,0)
 assert.equal(staticLight(field),count,'rebake after changes to the analytic field')
 let n=0,bright=0,shade=0,differentColor=0
 for(let i=0;i<before.length;i+=4){
   const owner=before[i+3]
   if(owner!==field.data[i+3])assert.fail('Modified room ownership')
   const r=field.data[i]-before[i],g=field.data[i+1]-before[i+1],b=field.data[i+2]-before[i+2]
   if(!ids.has(owner)){
     if(r||g||b)assert.fail('Modified an untraced room')
     continue
   }
   n++
   bright+=r+g+b>0
   shade+=r+g+b<0
   differentColor+=r!==g||g!==b
   if(Math.max(Math.abs(r),Math.abs(g),Math.abs(b))>96)assert.fail('Unbounded illumination change')
 }
 assert.ok(bright>.05*n&&shade>.05*n&&differentColor>.25*n)
 assert.equal(staticLight(field),0,'never apply twice or after lighting changes')
})
