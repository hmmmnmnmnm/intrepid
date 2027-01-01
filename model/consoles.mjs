// Print the same glass at native resolution with 2× supersampling.
// Run node model/consoles.mjs after changing the bridge artwork.
import {createRequire} from 'node:module'
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {faces,paintFace} from '../viewer/stage/avionics.js'
import {plate, surveyRoute} from '../viewer/stage/itinerary.js'
import {text, cool, line, dim, white, green, amber, black, tau} from '../viewer/stage/lcd.js'
import {airframe} from '../viewer/stage/flightplot.js'
import {design, hullCentre} from '../viewer/stage/stations.js'
import {watch} from '../viewer/stage/watch.js'

const {createCanvas,GlobalFonts}=createRequire(new URL('../game/package.json',import.meta.url))('@napi-rs/canvas')
const source=file=>fileURLToPath(new URL('assets/'+file,import.meta.url))
GlobalFonts.registerFromPath(source('barlow-Barlow-Bold.ttf'),'Flight')
GlobalFonts.registerFromPath(source('barlowcondensed-BarlowCondensed-SemiBold.ttf'),'Deck')

function print(key,w,h,draw){
  const paper=createCanvas(w*2,h*2)
  const brush=paper.getContext('2d')
  brush.scale(2,2)
  draw(brush)
  const canvas=createCanvas(w,h),c=canvas.getContext('2d')
  c.imageSmoothingQuality='high'
  c.drawImage(paper,0,0,w,h)
  const image=canvas.toBuffer('image/png')
  const file=source('lcd.'+key+'.png')
  if(existsSync(file)&&readFileSync(file).equals(image))return
  if(process.argv.includes('--check'))throw Error('Stale flight instrument '+file)
  writeFileSync(file,image)
  console.log(key,w,h,image.length)
}

const portrait=watch()
for(const [key,[w,h]] of Object.entries(faces)){
  const width=key==='overhead'?1280:2048
  print(key,width,width*h/w,c=>{
    c.scale(width/w,width/w)
    paintFace(c,key,portrait)
  })
}

// The port and starboard bulkhead screens act as route and emergency
// repeaters. The survey chart also sits under the captain's right hand.
// These are the printed fallback faces.
const {power,torch,jump,peakAllocation}=design.systems
print('console1',1024,576,c=>surveyRoute(c))

print('console2',1024,576,c=>{
  const p=plate(c,'EMERGENCY EGRESS','SC–07    /    DECK 01')
  const {path,mark,box,circle}=p
  c.save()
  c.translate(512,294)
  airframe(p,portrait,9.1,true,false)
  c.restore()
  const station=z=>512+9.1*(z-hullCentre)
  const pod=station(design.escapePod.station),fore=station(design.lift.station)
  const roof=station((design.stations[5]+design.stations[6])/2)
  const bay=station(design.stations.at(-1))
  for(const s of [-1,1]){
    const lane=294+s*42
    path(green,4,roof,294,roof,lane,pod,lane,pod,294)
    path(green,4,pod,294+s*74,pod,lane,station(design.stations[11]),lane,station(design.stations[11]),294,bay,294)
    box(green,pod-9,294+s*74-5,18,10)
  }
  path(green,4,fore,294,roof,294)
  for(const x of [roof,fore,bay,pod]){
    circle(black,0,x,294,12);circle(x===pod?amber:green,4,x,294,10)
  }
  path(amber,2,pod,305,pod+60,434,pod+208,434)
  mark(amber,23,pod+68,456,'RESCUE POD',154)
  path(text,2,roof,280,roof-50,139,157,139)
  mark(white,25,157,117,'DORSAL LIFT',166)
  path(text,2,fore,308,fore,418,80,418);mark(white,24,78,444,'BOW LIFT',158)
  path(text,2,pod,212,pod+66,140,pod+204,140)
  mark(white,24,pod+69,118,'SIDE LOCKS',150)
  path(text,2,bay,306,bay+57,457,965,457)
  mark(white,24,962,479,'RAMP',110,'right')
  mark(text,22,36,544,'POD ACCESS   /   BRIDGE SOLE',416)
  mark(amber,24,982,544,design.escapePod.seats+' SEATS',180,'right')
})

print('trim',800,512,c=>{
  const {box,mark,circle,path}=plate(c,'DOCKING','HELM   /   REF',800,512)
  const x=236,y=253
  for(let i=0;i<4;i++){
    circle(i===1?green:line,i===1?4:2,x,y,44+i*36)
    circle(dim,1.8,x,y,48+i*36)
  }
  c.save();c.translate(x,y)
  for(let j=0;j<72;j++){
    box(j%9?line:cool,-1.5,-168,j%9?2:4,j%9?9:29)
    c.rotate(tau/72)
  }
  c.restore()
  for(const s of [-1,1]){
    path(cool,3,x+28*s,y,x+155*s,y);path(cool,3,x,y+s*28,x,y+s*155)
  }
  path(amber,5,x-19,y+11,x,y-15,x+19,y+11,x,y+3,x-19,y+11)
  for(const [i,k,v] of [[0,'BEACON EDGE','≤ 450 m'],[1,'ENTRY SPEED','< 45 m/s'],[2,'LOCK TIME','0.32 s']]){
    mark(text,23,468,121+i*120,k,264)
    mark(white,44,466,169+i*120,v,264)
    box(line,469,209+i*120,263,1.7)
  }
  mark(green,23,36,480,'ALIGN  /  MATCH DRIFT  /  CLOSE',580)
})

print('limits',800,512,c=>{
  const {path,mark,box}=plate(c,'BUS LIMITS','OPS  /  REF',800,512)
  const max=power.maxGWEach
  for(let i=0;i<2;i++){
    const x=118+i*155
    mark(white,23,x,116,(i?'S':'P')+'   '+max,119,'center')
    box(line,x-4,148,8,246)
    for(let j=0;j<10;j++){
      const y=156+j*23
      path('#143748',0,x-55,y,x-38,y-8,x+38,y-8,x+55,y,x+55,y+12,x-55,y+12)
      path(cool,2,x-55,y+12,x-55,y,x-38,y-8,x+38,y-8,x+55,y,x+55,y+12)
      box(text,x-31,y+3,62,3)
    }
    path(amber,5,x,387,x,406,196,406,196,429)
  }
  for(const [i,name,value] of [[0,'TORCH PAIR',torch.reference.drawGW],[1,'DEFENCE',peakAllocation.defenceGW],[2,'SERVICES',peakAllocation.servicesGW],[3,'JUMP FIELD',jump.drawGW]]){
    const y=138+i*80
    mark(text,25,394,y,name,182);mark(white,31,747,y,value+' GW',155,'right')
    box(dim,394,y+26,350,7);box(i===3?amber:cool,394,y+26,350*value/(power.plants*max),7)
  }
  mark(amber,23,38,479,'JUMP REPLACES TORCH LOAD',540)
  mark(white,27,754,479,power.plants*max+' GW',163,'right')
})
