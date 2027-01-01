// Optional local visual regression pass. Run with Playwright and a local HTTP build.
import {createRequire} from 'node:module'
import {mkdirSync,existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {indexed} from './tour.js'
import {allViews as presets} from './views.js'
import {outside} from './hardware.js'
import {fittings,roomDetails,inspectShot,inspectLink} from './inspection.js'
const details=roomDetails.map(a=>({id:inspectShot(a),preset:a.view,title:a.title,fragment:inspectLink(a)}))
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const dir=resolve(process.argv[2]||'docs/viewer/vigilant/guide/stills')
mkdirSync(dir,{recursive:true})
const requested=new Set(process.argv.slice(3))
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:process.platform==='darwin'?(process.env.SOFTWARE_GL?['--enable-unsafe-swiftshader','--use-angle=swiftshader','--allow-file-access-from-files']:['--allow-file-access-from-files','--enable-gpu','--use-angle=metal']):[]})
const phone=process.env.PORTRAIT==='1'
const viewport=phone?{width:390,height:844}:{width:1440,height:810}
const page=await browser.newPage({viewport,isMobile:phone,hasTouch:phone,reducedMotion:'reduce'})
const errors=[]
page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(0,210));errors.push(m.text().slice(0,210))}})
page.on('requestfailed',req=>errors.push(req.url().slice(0,100)))
try{
  if(process.env.FLEET_URL?.startsWith('file:')){
    await page.route('http://fleet.local/**',route=>{
      const file=resolve('docs/viewer/vigilant','.'+new URL(route.request().url()).pathname)
      if(!file.startsWith(resolve('docs/viewer/vigilant')+'/'))return route.abort()
      return route.fulfill({path:file})
    })
    process.env.FLEET_URL='http://fleet.local/index.html'
  }
  await page.goto((process.env.FLEET_URL||'http://127.0.0.1:8786/viewer/vigilant/index.html')+'#orbit')
  await page.waitForSelector('.iv-surface:not([hidden])',{timeout:85000})
  if(await page.locator('.iv-sound').first().getAttribute('aria-pressed')==='true')await page.keyboard.press('n')
  await page.keyboard.press('h')
  // Render requested proofs first. A partially completed batch can resume
  // without replacing successful plates from the same model revision.
  // Access uses a separate exterior angle at each surveyed location.
  const exterior=process.env.ACCESS_EXTERIOR==='1'
  const cameras=exterior?[...fittings.keys()].map(panel=>{
    const {id,title}=outside(panel)
    return {id:panel,title,preset:id,fragment:id+'?outside='+panel}
  }):[...presets,...details]
  const order=new Map([...requested].map((id,i)=>[id,i]))
  const queue=cameras.sort((a,b)=>(order.get(a.id)??Infinity)-(order.get(b.id)??Infinity))
  for(const view of queue){
    const {id,title}=view
    const output=dir+'/'+id+'.jpg'
    if(!requested.has(id)&&(existsSync(output)||process.env.PROOF_ONLY))continue
    await page.evaluate(id=>location.hash=id,view.fragment||id)
    await page.waitForFunction(([id,title])=>document.querySelector('.iv-title').textContent===title&&document.querySelector('#iv-picker button[aria-current=true]')?.dataset.id===id,[indexed(view.preset||id),title],{timeout:35000}).catch(async e=>{console.error('Failed to frame',id,await page.title(),await page.locator('.iv-title').textContent(),errors);throw e})
    await page.waitForTimeout(view.formation?1750:['refuel','landed','jovian'].includes(id)?1400:view.mode==='walk'?290:190)
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
    if(!await page.locator('.iv').isHidden())throw Error('Controls visible')
    await page.screenshot({path:output,quality:93})
    console.log(id)
    if(errors.length)throw Error(errors.join(' '))
  }
  console.log('Finished',exterior?'exterior inspection':'gallery',queue.length,'available angles')
} finally {await browser.close()}
