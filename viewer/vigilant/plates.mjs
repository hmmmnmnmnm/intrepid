// Optional local visual regression pass. Run with Playwright and a local HTTP build.
import {createRequire} from 'node:module'
import {mkdirSync,existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {presets} from './views.js'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const dir=resolve(process.argv[2]||'docs/viewer/vigilant/guide/stills')
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:[]})
const page=await browser.newPage({viewport:{width:1440,height:810},reducedMotion:'reduce'})
const errors=[]
page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,210))})
page.on('requestfailed',req=>errors.push(req.url().slice(0,100)))
try{
  await page.goto((process.env.FLEET_URL||'http://127.0.0.1:8786/viewer/vigilant/index.html')+'#orbit')
  await page.waitForSelector('.iv-surface:not([hidden])',{timeout:85000})
  if(await page.locator('.iv-sound').first().getAttribute('aria-pressed')==='true')await page.keyboard.press('n')
  await page.keyboard.press('h')
  for(const view of presets){
    const {id,title}=view
    const output=dir+'/'+id+'.jpg'
    if(existsSync(output)&&!process.argv.slice(3).includes(id))continue
    await page.evaluate(id=>location.hash=id,id)
    await page.waitForFunction(title=>document.querySelector('.iv-title').textContent===title,title,{timeout:35000}).catch(async e=>{console.error('Failed to frame',id,await page.title(),await page.locator('.iv-title').textContent(),errors);throw e})
    await page.waitForTimeout(view.formation?1750:['refuel','landed','jovian'].includes(id)?1400:300)
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
    if(!await page.locator('.iv').isHidden())throw Error('Controls visible')
    await page.screenshot({path:output,quality:93})
    console.log(id)
    if(errors.length)throw Error(errors.join(' '))
  }
  console.log('Checked',presets.length,'cameras')
} finally {await browser.close()}
