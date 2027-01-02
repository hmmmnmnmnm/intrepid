// Build after viewer/build.mjs. All runtime resources are local.
import {readFileSync as read,writeFileSync,cpSync,existsSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {hardpointSchedule} from './hardpoint-schedule.mjs'
import {samples} from './lunar-heights.js'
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
// Bake from the exact bytes shipped by both viewer editions.
const mounts=gzipSync(JSON.stringify(await hardpointSchedule(blobs[0]))).toString('base64')
const workers={__VIGILANT_HARDPOINTS__:JSON.stringify(mounts)}
for(const id of ['mesh','sky','finish']){
  const {outputFiles}=await require('esbuild').build({
    entryPoints:['viewer/vigilant/'+id+'-worker.js'],bundle:true,write:false,
    format:'iife',platform:'browser',minify:true,charset:'utf8',target:'es2022',
    legalComments:'none',alias:{three:'three/src/Three.Core.js'},nodePaths:[resolve('viewer/node_modules')]
  })
  // The sky worker and its synchronous fallback share one inline survey.
  // Save only the portions before and after it. Blob joins them at startup.
  const text=outputFiles[0].text,source=id==='sky'?text.split(samples):text
  if(id==='sky'&&source.length!==2)throw Error('Expected one survey in the sky worker')
  workers['__VIGILANT_'+id.toUpperCase()+'_WORKER__']=JSON.stringify(source)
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
// Load scene imagery on first use. The portable copy keeps the same
// bytes in local.js for browsers that disallow fetch from a file URL.
const charts=['atlantic-far.jpg','atlantic-near.jpg','nile-near.jpg','nile-far.jpg','voyager-1.jpg','voyager-2.jpg','exuma-nw.jpg','exuma-ne.jpg','exuma-sw.jpg','exuma-se.jpg','cosmic-reef.jpg','crater.jpg']
const revision={}
for(const name of charts){
  const bytes=read('viewer/vigilant/'+name)
  put(out+name,bytes)
  revision[name]=createHash('sha256').update(bytes).digest('hex').slice(0,16)
}
const result=await require('esbuild').build({bundle:true,plugins:[locations],entryPoints:['viewer/vigilant/app.js'],write:false,format:'iife',platform:'browser',minify:true,charset:'utf8',target:'es2022',legalComments:'none',outfile:'vigilant.js',nodePaths:[dirname(dirname(require.resolve('esbuild/package.json')))],loader:{'.ttf':'dataurl','.jpg':'binary','.mp3':'binary','.webp':'dataurl','.glb':'binary'},define:{...workers,__VIGILANT_YARD_TAGS__:JSON.stringify(placements),__CHARTS__:JSON.stringify(revision),__R12_REV__:JSON.stringify(rev),__VIGILANT_URLS__:JSON.stringify(urls),__SCOUT_PAGE_REV__:JSON.stringify(scoutRev)}})
const script=result.outputFiles.find(f=>f.path.endsWith('js')).text
if(script.split(samples).length!==2)throw Error('Expected one inline lunar survey')
const css=result.outputFiles.find(f=>f.path.endsWith('css')).text
if(/<\/script/i.test(script)||/<\/style/i.test(css))throw Error('Unsafe inline content')
const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#07111c"><title>Vigilant R15 · Viewer R18</title><meta name="vigilant-viewer" content="R18"><link rel="icon" href="../../mark.svg"><style>'+css+'</style></head><body><canvas id="scene" tabindex="0" aria-label="Vigilant 3D viewer. Press V for views, O for doors or ? for controls"></canvas><div id="ui"></div><noscript>Enable JavaScript and WebGL 2 or <a href="guide/index.html">open the ship manual</a>.</noscript><script>/*!\n'+'Hubble’s Cosmic Reef, NASA, ESA, and STScI (CC BY 4.0). Projected into the fictional Deep Space sky. https://esahubble.org/images/heic2007a/ https://creativecommons.org/licenses/by/4.0/\nSaturn cloud belts adapted and recolored from NASA/ESA Hubble OPAL data, Simon et al., GO13937, STScI/MAST, https://doi.org/10.17909/T9G593 (CC BY 4.0, https://creativecommons.org/licenses/by/4.0/). The Association of Universities for Research in Astronomy operates STScI under NASA contract NAS 5-26555.\nStorm reflectance from Cassini PIA14904, Fig. 1, NASA/JPL-Caltech/Space Science Institute. Ring profile derived from PIA11142, NASA/JPL/Space Science Institute.\nEnceladus Cassini Global Mosaic 110m, USGS Astrogeology, Bland et al. (2018), https://doi.org/10.1029/2018EA000399.\nAsteroid surface derived from Aerial Rocks 02 by Rob Tuytel, Poly Haven CC0. https://polyhaven.com/a/aerial_rocks_02\nMartian surface reflectance adapted from HiRISE, PSP_001503_1645, PIA09578, NASA/JPL-Caltech/University of Arizona.\nAtmospheric flight over the Exumas. Contains modified Copernicus Sentinel data 2024.\nJovian cloud reference adapted from Voyager PIA00360 and PIA01369, courtesy NASA/JPL.\nAtlantic and Nile imagery from NOAA-20 VIIRS, 20 March 2024, provided by NASA Global Imagery Browse Services (GIBS), part of NASA’s Earth Science Data and Information System (ESDIS).\n'+'Lunar relief derived from SLDEM2015, NASA LRO/LOLA and JAXA Kaguya/TC, NASA PDS LRO-L-LOLA-4-GDR-V1.0. Barker et al. (2016), Icarus 273, 346–355, https://doi.org/10.1016/j.icarus.2015.07.039.\n'+read('viewer/LICENSES.txt','utf8')+'\n'+read('model/assets/barlow-OFL.txt','utf8')+'\n*/\n'+script+'</script></body></html>'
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
  const plates=Object.fromEntries(charts.map(name=>[name,read('viewer/vigilant/'+name).toString('base64')]))
  put('viewer/vigilant/local.js','globalThis.VIGILANT_MAPS='+JSON.stringify(plates)+
    ';globalThis.R12_FILES='+JSON.stringify(blobs.map(b=>b.toString('base64'))))
  put('viewer/payload/scout.js','globalThis.SC07_DATA="'+read('viewer/payload/Intrepid.glb').toString('base64')+'"')
}
console.log('Vigilant R15 viewer',rev,html.length,'characters')
