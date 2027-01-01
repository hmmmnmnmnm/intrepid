// Offline toolbar previews in the same order as the numbered gallery.
import {catalog} from './tour.js'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import {tmpdir} from 'node:os'
import assert from 'node:assert/strict'

assert.equal(catalog.length,17*17,'Adjust the picker grid before adding new views')
const root=resolve(process.argv[2]||'docs/viewer/vigilant/guide/stills')
const dest=fileURLToPath(new URL('thumbnails.webp',import.meta.url))
const tmp=mkdtempSync(resolve(tmpdir(),'vigilant-atlas-'))
try{
  const list=resolve(tmp,'views.txt'),image=resolve(tmp,'atlas.jpg')
  writeFileSync(list,catalog.map(({id})=>"file '"+resolve(root,id+'.jpg').replaceAll("'","'\\''")+"'").join('\n')+'\n')
  execFileSync('ffmpeg',['-loglevel','error','-f','concat','-safe','0','-i',list,'-vf','scale=144:81:flags=lanczos,tile=17x17','-frames:v','1','-q:v','2',image])
  execFileSync('cwebp',['-quiet','-q','78',image,'-o',dest])
}finally{rmSync(tmp,{recursive:true,force:true})}
