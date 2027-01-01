// Ship a standalone game document at the same depth as the existing viewer.
// Both pages cache the identical mission mesh by its content fingerprint.
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
import {spawnSync} from 'node:child_process'
import {statSync,readFileSync,writeFileSync,mkdirSync,existsSync,renameSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {resolve,dirname} from 'node:path'
const root=dirname(fileURLToPath(import.meta.url))
process.chdir(root)
const fromViewer=createRequire(resolve(root,'../viewer/package.json'))
const esbuild=fromViewer('esbuild')
const controls=process.argv.includes('--controls')
const test=controls||process.argv.includes('--test')
const check=process.argv.includes('--check')
const preview=process.argv.includes('--stage')
const stamp=buf=>createHash('sha256').update(buf).digest('hex').slice(0,16)
const source=existsSync('../viewer/payload/Intrepid.glb')?'../viewer/payload/Intrepid.glb':'../docs/viewer/payload/Intrepid.glb'
const rev=stamp(readFileSync(source))
const nodePaths=[resolve(root,'node_modules'),dirname(dirname(fromViewer.resolve('esbuild/package.json')))]
const base={
  absWorkingDir:root,bundle:true,legalComments:'none',target:'es2022',logLevel:'warning',nodePaths,
  loader:{'.jpg':'binary','.jpeg':'dataurl','.glb':'binary','.webp':'dataurl'},
  define:{'__INTREPID_REV__':JSON.stringify(rev),'__INTREPID_BYTES__':String(statSync(source).size)}
}
function publish(path,data) {
  if(existsSync(path)&&readFileSync(path).equals(Buffer.from(data)))return
  if(check)throw Error('Outdated flight data at '+path+' — run node game/build.mjs')
  mkdirSync(dirname(path),{recursive:true})
  writeFileSync(path+'.new',data)
  renameSync(path+'.new',path)
}
const cache=resolve('../renders/work/game')
if(test){
  const entry=resolve(cache,'flight-test.cjs')
  mkdirSync(cache,{recursive:true})
  await esbuild.build({...base,entryPoints:['test/native.mjs'],platform:'node',format:'cjs',outfile:entry,
    external:['node-gles-webgl2','happy-dom','jpeg-js','pngjs','@napi-rs/canvas']})
  const args=process.argv.slice(2).filter(k=>!k.startsWith('--'))
  const result=spawnSync(process.execPath,[entry,...args],{stdio:'inherit',
    env:{...process.env,CONTROLS_ONLY:controls?'1':'',GAME_MODEL:source,NODE_PATH:[process.env.NODE_PATH,...nodePaths].filter(Boolean).join(':'),EGL_PLATFORM:process.env.EGL_PLATFORM||'surfaceless'}})
  if(result.error)throw result.error
  process.exitCode=result.status??1
}else{
  const bundle=await esbuild.build({...base,entryPoints:['main.mjs'],platform:'browser',format:'iife',minify:true,write:false})
  const js=bundle.outputFiles[0].text
  const text=p=>readFileSync(p,'utf8')
  const title='Dead Reckoning · Intrepid SC-07'
  const font=(file,family,weight)=>'@font-face{font-family:'+family+';font-style:normal;font-weight:'+weight+';font-display:swap;src:url(data:font/ttf;base64,'+readFileSync('../model/assets/'+file).toString('base64')+') format("truetype")}'
  const css=font('barlow-Barlow-Bold.ttf','Flight',700)+font('barlowcondensed-BarlowCondensed-SemiBold.ttf','Deck',600)+text('flight.css')+text('basin.css')+text('whispers.css')+text('hearing.css')
  const license=[text('../viewer/LICENSES.txt'),text('../model/assets/barlow-OFL.txt')].join('\n')
  const html=text('page.html').replaceAll('@TITLE@',title).replaceAll('@REV@',rev).replace('@CSS@',()=>css)
    .replace('@CODE@',()=>'/*!\n'+license+'\n*/\n'+js.replace(/<\/script/gi,'<\\/script'))
  if(!preview&&stamp(readFileSync('../docs/viewer/payload/Intrepid.glb'))!==rev)throw Error('Issue the matching viewer model first')
  const dest=preview?resolve(cache,'index.html'):resolve('../docs/game/index.html')
  publish(dest,html)
  console.log('Game ready',stamp(html),Buffer.byteLength(html),'bytes · shared hull',rev)
}
