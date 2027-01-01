// Capture the 11 Location picker rows from a running Vigilant viewer.
// PLAYWRIGHT_PATH=/path/to/playwright CHROME_PATH=/path/to/chromium FLEET_URL=file:///path/to/Fleet/viewer/vigilant/index.html node viewer/vigilant/location-plates.mjs
import {createRequire} from 'node:module'
import {writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {strict as assert} from 'node:assert'
import {places} from './locations.js'

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:[]})
try {
 const page=await browser.newPage({viewport:{width:800,height:450},reducedMotion:'reduce'})
 const errors=[]
 page.on('pageerror',err=>errors.push(err.message))
 page.on('console',m=>{if(m.type()==='error') errors.push(m.text().slice(0,250))})
 const url=process.env.FLEET_URL||'http://127.0.0.1:8786/viewer/vigilant/index.html'
 await page.goto(url+'#orbit',{timeout:90000})
 await page.waitForSelector('.iv-surface:not([hidden])',{timeout:60000})
 if(await page.locator('.iv-sound').first().getAttribute('aria-pressed')==='true')await page.keyboard.press('n')
 await page.keyboard.press('h')
 const frames=[]
 for(const {id,title} of places){
   const view=id==='berth'?'landed':id==='dock'?'dock':'orbit'
   await page.evaluate(fragment=>location.hash=fragment,view+'?env='+id)
   await page.waitForFunction(({title,view})=>document.querySelector('.iv-location b').textContent===title&&document.querySelector('#iv-picker [aria-current=true]')?.dataset.id===view,{title,view},{timeout:12000})
   await page.waitForTimeout(id==='berth'?2000:450)
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
   assert(await page.locator('.iv').isHidden())
   const frame=await page.screenshot({type:'png'})
   frames.push(frame.toString('base64'))
   console.log(id,frame.length)
   assert.deepEqual(errors,[])
 }
 const atlas=await page.evaluate(async frames=>{
   const c=document.createElement('canvas')
   c.width=160;c.height=90*frames.length
   const ctx=c.getContext('2d')
   ctx.imageSmoothingQuality='high'
   for(const [i,src] of frames.entries()){
     const im=new Image()
     im.src='data:image/png;base64,'+src
     await im.decode()
     ctx.drawImage(im,0,i*90,160,90)
   }
   return c.toDataURL('image/webp',.9)
 },frames)
 assert.ok(atlas.startsWith('data:image/webp;base64,'))
 const file=fileURLToPath(new URL('locations.webp',import.meta.url))
 writeFileSync(file,Buffer.from(atlas.split(',')[1],'base64'))
 console.log(file)
} finally {await browser.close()}
