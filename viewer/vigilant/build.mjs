// Build after viewer/build.mjs. All runtime resources are local.
import {readFileSync as read,writeFileSync,cpSync,existsSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'meshoptimizer/decoder'
import {measureYard} from './watch-marks.js'
import spec from './ship.json' with {type:'json'}
import {service} from './service.mjs'
import {gallery} from './gallery.mjs'
import {weaponBook} from './weapon-book.mjs'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
import {dirname,resolve} from 'node:path'
process.chdir(fileURLToPath(new URL('../..',import.meta.url)))
const require=createRequire(new URL('../package.json',import.meta.url))
const out='docs/viewer/vigilant/'
const scoutRev=createHash('sha256').update(read('docs/viewer/index.html')).digest('hex').slice(0,12)
const blobs=['Vigilant','Formation'].map(id=>read(out+id+'.glb'))
// Reviewed SC-07 and its exterior-only formation proxy. A changed source
// requires a new silhouette, attitude and fit check before updating this pair.
const expected=[
  '8b060d88d7181995e06baea70e35463a03cb644c873324019e56cfeb12f84a19',
  '9cfd00e823f252b636b7556971420af348890ed6088ae091eca161ce97cf0001'
]
for (const [i,data] of [read('docs/viewer/payload/Intrepid.glb'),blobs[1]].entries()) {
  if (createHash('sha256').update(data).digest('hex')!==expected[i])
    throw Error('SC-07 or its formation exterior changed. Check both meshes and renew the reviewed pair.')
}
const rev=createHash('sha256').update(blobs[0]).update(blobs[1]).digest('hex').slice(0,16)
const urls=['Vigilant.glb?v='+rev,'Formation.glb?v='+rev]
for(const name of ['Berth.glb','concrete.jpg']){
  const data=read('viewer/payload/'+name)
  put(out+name,data)
  urls.push(name+'?v='+createHash('sha256').update(data).digest('hex').slice(0,16))
  blobs.push(data)
}
// Keep the portable edition self-contained. Workers use only Three's core
// data types and can run directly from the same inline sources over file:.
const workers={}
for(const id of ['mesh','sky','finish']){
  const {outputFiles}=await require('esbuild').build({
    entryPoints:['viewer/vigilant/'+id+'-worker.js'],bundle:true,write:false,
    format:'iife',platform:'browser',minify:true,charset:'utf8',target:'es2022',
    legalComments:'none',alias:{three:'three/src/Three.Core.js'},nodePaths:[resolve('viewer/node_modules')]
  })
  workers['__VIGILANT_'+id.toUpperCase()+'_WORKER__']=JSON.stringify(outputFiles[0].text)
}
// Derive the fixed service plate seats from the same GLB we publish.
async function plateSeats(bytes){
  const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .register(()=>({name:'geometryOnly',loadTexture:async()=>null}))
    .parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
  return measureYard(scene,spec)
}
const placements=await plateSeats(blobs[0])
// Preserve the independent Vigilant sky atlas.
const locations={name:'vigilant-locations',setup(build){
  build.onResolve({filter:/^\.\.\/payload\/locations\.webp$/},()=>({path:resolve('viewer/vigilant/locations.webp')}))
}}
const result=await require('esbuild').build({bundle:true,plugins:[locations],entryPoints:['viewer/vigilant/app.js'],write:false,format:'iife',platform:'browser',minify:true,charset:'utf8',target:'es2022',legalComments:'none',outfile:'vigilant.js',nodePaths:[dirname(dirname(require.resolve('esbuild/package.json')))],loader:{'.ttf':'dataurl','.jpg':'binary','.mp3':'binary','.webp':'dataurl','.glb':'binary'},define:{...workers,__VIGILANT_YARD_TAGS__:JSON.stringify(placements),__R12_REV__:JSON.stringify(rev),__VIGILANT_URLS__:JSON.stringify(urls),__SCOUT_PAGE_REV__:JSON.stringify(scoutRev)}})
const script=result.outputFiles.find(f=>f.path.endsWith('js')).text
const css=result.outputFiles.find(f=>f.path.endsWith('css')).text
if(/<\/script/i.test(script)||/<\/style/i.test(css))throw Error('Unsafe inline content')
const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#07111c"><title>Vigilant R15 · 3D ship viewer</title><link rel="icon" href="../../mark.svg"><style>'+css+'</style></head><body><canvas id="scene" tabindex="0" aria-label="Vigilant 3D viewer. Press V for views, O for doors or ? for controls"></canvas><div id="ui"></div><noscript>Enable JavaScript and WebGL 2 or <a href="guide/index.html">open the ship manual</a>.</noscript><script>/*!\n'+read('viewer/LICENSES.txt','utf8')+'\n'+read('model/assets/barlow-OFL.txt','utf8')+'\n*/\n'+script+'</script></body></html>'
function put(dest,data){if(!existsSync(dest)||!read(dest).equals(Buffer.from(data)))writeFileSync(dest,data)}
const preload='<link rel="preload" href="'+urls[0]+'" as="fetch" crossorigin>'
put(out+'index.html',html.replace('<style>',preload+'<style>'))
put(out+'guide/gallery.html',gallery())
put(out+'guide/weapons.html',weaponBook())
put(out+'guide/service.html',service())
const portable=process.argv.find(arg=>arg.startsWith('--portable='))
if(portable){
  const root=resolve(portable.slice('--portable='.length))
  if(root.startsWith(resolve('docs'))||!portable.slice(11).trim())throw Error('Choose a new directory outside docs')
  cpSync('docs',root,{recursive:true})
  process.chdir(root)
  // Local files have no web server to resolve the picker and briefing URLs.
  let home=read('index.html','utf8')
  for(const path of ['viewer/','viewer/vigilant/','viewer/vigilant/guide/'])
    home=home.replaceAll('"'+path+'?v=','"'+path+'index.html?v=')
  put('index.html',home)
  put('viewer/vigilant/index.html',html)
  put('viewer/vigilant/local.js','globalThis.R12_FILES='+JSON.stringify(blobs.map(b=>b.toString('base64'))))
  put('viewer/payload/scout.js','globalThis.SC07_DATA="'+read('viewer/payload/Intrepid.glb').toString('base64')+'"')
}
console.log('Vigilant R15 viewer',rev,html.length,'characters')
