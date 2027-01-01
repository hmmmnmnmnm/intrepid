// Check every inherited path against the merged Gersham release. The index
// and revision modes never substitute an unstaged file for a committed one.
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {git,original,scoutPages,stamp,upstream} from './intrepid.mjs'

const digest=data=>createHash('sha256').update(data).digest('hex')
// Reviewed fork integration only. Do not exempt entire site or guide trees.
const reviewed=new Map([
  ['README.md','fc7218e7b5582d16487883e7c1a3948af4800c1558a6d702fac30fe9d3f161c5'],
  ['site/briefing.html','b1599d48961d408cbaae1d0a02031998d7560d3c7651dc0f190621bfc09f04bf'],
  ['site/build.mjs','ef92b14ca1ded730c5efee515dd4cd725b6163087c73b0157e908eb9c13e2fc0'],
  ['site/check.mjs','ead76d5ae4a87f885ff5710ba2cbe697f8eb216a2204ea15e0c73fcbac691484']
])
const outputs=new Set(['docs/index.html','docs/viewer/index.html','docs/plans.html',
                       'docs/refuel/index.html','docs/power/index.html'])
const addition=path=>path==='AGENTS.md' || /^(?:viewer|docs\/viewer|model)\/vigilant\//.test(path)
  || /^docs\/films\/Guardian-Onward(?:-small\.mp4|\.(?:jpg|mp4|vtt))$/.test(path)

function checkHome(read){
  // Only the six versioned destinations below may vary in this reviewed
  // briefing. Check their hashes before removing the cache keys.
  const versions=new Map()
  const page=read('docs/index.html').toString().replace(
    /(viewer\/(?:vigilant\/(?:guide\/|choose\.(?:css|js))?)?|plans\.html)\?v=([0-9a-f]{12})/g,
    (link,path,rev)=>{
      if(!versions.has(path))versions.set(path,stamp(read('docs/'+path+(path.endsWith('/')?'index.html':''))))
      if(versions.get(path)!==rev)throw Error('Stale docs/index.html link to '+path+'. Run node site/build.mjs')
      return path
    })
  return versions.size===6 && digest(page)==='fa3ef95f99489d2040ff007470125331a541751ff229575695d5d81004c89da6'
}

export function verifyIntrepid({cached=false,revision,inputsOnly=false}={}){
  if(revision)git('merge-base','--is-ancestor',upstream,revision)
  const read=cached||revision ? path=>git('show',(revision||'')+':'+path) : readFileSync
  const options=cached?['--cached']:[]
  const bad=new Set()
  const changes=git('diff','--raw','--no-renames','--ignore-submodules=none','-z',...options,
                    upstream,...(revision?[revision]:[]),'--').toString().split('\0')
  for(let i=0;i<changes.length-1;i+=2){
    const [from,to,,,status]=changes[i].split(' ')
    const path=changes[i+1]
    if(status==='A' && addition(path))continue
    if(status==='M' && from.slice(1)===to && (reviewed.has(path)||outputs.has(path)))continue
    bad.add(path)
  }
  if(!cached&&!revision){
    for(const path of git('ls-files','--others','--exclude-standard','-z').toString().split('\0'))
      if(path&&!addition(path))bad.add(path)
  }
  for(const [path,hash] of reviewed)
    if(!bad.has(path)&&digest(read(path))!==hash)bad.add(path)
  if(!inputsOnly&&!bad.size){
    const {viewer,plans,withLinks}=scoutPages(read)
    const exact=(file,expected)=>{if(!read(file).equals(Buffer.from(expected)))bad.add(file)}
    exact('docs/viewer/index.html',viewer)
    exact('docs/plans.html',plans)
    for(const file of ['docs/power/index.html','docs/refuel/index.html'])exact(file,withLinks(original(file)))
    if(!bad.size&&!checkHome(read))bad.add('docs/index.html')
  }
  if(bad.size)throw Error('Intrepid is read-only outside a Gersham merge. Unexpected changes against '
    +upstream.slice(0,7)+':\n  '+[...bad].join('\n  '))
  if(!inputsOnly)console.log('Intrepid verified against Gersham '+upstream.slice(0,7)+' including the hosted viewer and picker links.')
}

if(import.meta.main){
  const [mode,revision,...extra]=process.argv.slice(2)
  if(extra.length||!(mode==='--commit'?/^[\da-f]{40}$/.test(revision):!revision&&(!mode||mode==='--cached')))
    throw Error('Usage: node viewer/vigilant/guard.mjs [--cached | --commit SHA]')
  try{verifyIntrepid({cached:mode==='--cached',revision})}
  catch(error){console.error(error.message);process.exitCode=1}
}
