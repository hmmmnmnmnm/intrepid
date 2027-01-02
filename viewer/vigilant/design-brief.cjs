'use strict';
const path=require('node:path'), os=require('node:os');
const {pathToFileURL}=require('node:url');
const home=os.homedir();
const runtime=path.join(home,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules');
const { chromium }=require(process.env.PLAYWRIGHT_PATH||require.resolve('playwright',{paths:[__dirname,process.cwd(),runtime]}));
const guide=path.resolve(process.argv[2]||path.join(__dirname,'../../docs/viewer/vigilant/guide'));
const output=path.resolve(process.argv[3]||path.join(guide,'Vigilant-Design-Brief.pdf'));
/** Build the offline print edition and check the same source on narrow screens. */
async function build(){
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM||undefined});
 try{
  const page=await browser.newPage({offline:true});
  await page.goto(pathToFileURL(path.join(guide,'design.html')).href);
  await page.evaluate(async()=>{
   await document.fonts.ready;
   await Promise.all([...document.images].map(img=>img.decode()));
   const effort=document.querySelector('#effort table');
   const hours=row=>[...row.cells].slice(1).flatMap(cell=>cell.textContent.replaceAll(',','').split('–').map(Number));
   const totals=hours(effort.tFoot.rows[0]);
   const rows=Array.from(effort.tBodies[0].rows,hours);
   if(totals.length!==3||rows.some(([mid,low,high])=>!(low<=mid&&mid<=high))||
      totals.some((total,i)=>total!==rows.reduce((sum,row)=>sum+row[i],0)))throw new Error('Check design hours');
   for(const link of document.querySelectorAll('a[href^="#"]')){
    if(!document.getElementById(link.hash.slice(1)))throw new Error('Missing '+link.hash);
   }
  });
  for(const width of [320,390,660,680,768,1080]){
   await page.setViewportSize({width,height:900});
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
   if(overflow>0)throw new Error('Overflow at '+width+'px by '+overflow+'px');
  }
  await page.setViewportSize({width:794,height:1123});
  await page.emulateMedia({media:'print'});
  const pages=await page.evaluate(async()=>{
   for(const a of [...document.links])if(!a.getAttribute('href').startsWith('#'))a.removeAttribute('href');
   await document.fonts.ready;
   return [...document.querySelectorAll('section')].map(section=>{
    const footer=section.querySelector('footer');
    const bottom=section.getBoundingClientRect().bottom-footer.getBoundingClientRect().bottom;
    const gap=footer.getBoundingClientRect().top-footer.previousElementSibling.getBoundingClientRect().bottom;
    return {id:section.id,bottom:Math.round(bottom),gap:Math.round(gap)};
   });
  });
  console.table(pages);
  if(pages.length!==7||pages.some(p=>p.bottom<36||p.gap<12))throw new Error('Check print fit');
  await page.pdf({path:output,preferCSSPageSize:true,printBackground:true,tagged:true,outline:true});
 } finally {await browser.close()}
}
build().catch(error=>{console.error(error);process.exitCode=1});
