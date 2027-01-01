// Bundle with no remote imports. Use the native graphics harness with --test.
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs'
import {dirname, resolve} from 'node:path'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import {execFileSync,spawnSync} from 'node:child_process'
const dir=dirname(fileURLToPath(import.meta.url))
process.chdir(dir)
const require=createRequire(import.meta.url)
const esbuild=require('esbuild')
const qa=process.argv.includes('--test')
const root=resolve(dir,'../renders/work')
mkdirSync(root,{recursive:true})
const nodePaths=[dirname(dirname(require.resolve('esbuild/package.json')))]
const options={bundle:true,loader:{'.ttf':'dataurl','.mp3':'binary','.jpg':'binary','.glb':'binary','.webp':'dataurl'},nodePaths,legalComments:'none',target:'es2022',logLevel:'warning',charset:'utf8'}
function put(path,data) {
  if(existsSync(path)&&readFileSync(path).equals(Buffer.from(data)))return
  writeFileSync(path,data)
}
const modules=['three','meshoptimizer']
const license=modules.map(m=>{
 const entry=require.resolve(m)
 const path=m==='three'?resolve(dirname(entry),'../LICENSE'):resolve(dirname(entry),'LICENSE.md')
 return m+'\n\n'+readFileSync(path,'utf8')
}).join('\n\n')
put('LICENSES.txt',license)
const blob=readFileSync('payload/Intrepid.glb')
const version=(await import('node:crypto')).createHash('sha256').update(blob).digest('hex').slice(0,16)
const build=await esbuild.build({define:{'__INTREPID_REV__':JSON.stringify(version)},...options,entryPoints:['main.js'],outfile:'display.js',platform:'browser',format:'iife',write:false,minify:true})
const css=build.outputFiles.find(f=>f.path.endsWith('css')).text
const js=build.outputFiles.find(f=>f.path.endsWith('.js')).text
if(/<\/script/i.test(js)||/<\/style/i.test(css))throw new Error('Unsafe inline terminator')
const page=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#07111c"><link rel="icon" href="../mark.svg"><title>Intrepid • 3D ship viewer</title>
<style>${css}</style></head><body>
<canvas id="scene" tabindex="0"></canvas><div id="ui"></div>
<noscript>This viewer requires JavaScript and WebGL 2. <a href="../#gallery">Open stills</a></noscript>
<script>/*!\n${license}\n${readFileSync('../model/assets/barlow-OFL.txt','utf8')}\n*/\n${js}</script>
</body></html>`
put('index.html',page)
if(!process.argv.includes('--served'))put('payload/scout.js','globalThis.SC07_DATA="'+blob.toString('base64')+'"\n')
if(process.argv.includes('--single')) {
 const feeds=Object.fromEntries(['panorama','horizon'].map(name=>[name,readFileSync('../films/Intrepid-'+name+'-loop.mp4').toString('base64')]))
 const portable=page.replace('<head>', '<head><style>#ui a:not([download]):not([href^="https:"]){display:none!important}</style>')
   .replace('<script>/*!', '<script>globalThis.SC07_SINGLE=true;globalThis.SC07_FEEDS='+JSON.stringify(feeds)+';'+readFileSync('payload/scout.js','utf8')+'</script><script>/*!')
 put('../Intrepid.html',portable)
}
console.log('Local viewer built',Buffer.byteLength(page),'bytes. GLB',blob.byteLength,'bytes.')
if(qa){
 const out=resolve(root,'viewer-test.cjs')
 // A/B the renderer with identical controls, payload, camera track and native GL.
 // Only the offscreen test bundle can load a historical stage.
 const ref=process.env.BAY_STAGE
 const plugins=[]
 if(ref){
   if(!/^[0-9a-f]{7,40}$/.test(ref))throw Error('BAY_STAGE requires a commit hash')
   // The current picking code also imports joinedLayer. On revisions
   // before batching, only that code needs join.js. Keep the historical
   // renderer intact and use today's layer constant for the picker.
   const hasJoins=execFileSync('git',['ls-tree',ref,'--','stage/join.js']).length>0
   plugins.push({name:'reference-stage',setup(build){
     build.onLoad({filter:/\/viewer\/stage\/.*\.js$/},({path})=>{
       if(!hasJoins&&path===resolve(dir,'stage/join.js'))return
       return {contents:execFileSync('git',['show',ref+':viewer/'+path.slice(dir.length+1)]),loader:'js'}
     })
   }})
 }
 await esbuild.build({...options,plugins,entryPoints:['check.js'],outfile:out,platform:'node',format:'cjs',
   loader:{...options.loader,'.css':'empty'},external:['node-gles-webgl2','pngjs','happy-dom','gltf-validator']})
 const r=spawnSync(process.execPath,[out,...process.argv.slice(process.argv.indexOf('--test')+1)],{
   stdio:'inherit',env:{...process.env,NODE_PATH:[process.env.NODE_PATH,...nodePaths].filter(Boolean).join(':'),EGL_PLATFORM:'surfaceless'}})
 if(r.error) throw r.error
 if(r.status!==0){console.error('Test failed',r.signal||r.status);process.exit(1)}
}
