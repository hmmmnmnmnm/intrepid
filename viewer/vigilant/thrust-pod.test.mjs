import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PNG} from 'pngjs'
import {MeshStandardMaterial,PerspectiveCamera,Texture,SRGBColorSpace,Vector3} from 'three'
import {thrustUnit} from './bridge-layout.js'
import {frameControls} from './bridge-focus.js'
import {bridgeField} from './bridge.js'
import {bindThrustDisplay} from './thrust-pod.js'

const {face}=thrustUnit
const near=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b)
const ink='#0b151d',ivory='#e6eef0',ice='#e3f2fa',aqua='#91ffe3',gold='#ffc163',glass='#070d12'
const blue='#172d42',teal='#2f5f64',ochre='#cf8f33',plate='#16222c',dim='#1d3340'
function contrast(a,b){
 function luma(color){
   return .05+[.2126,.7152,.0722].reduce((v,k,i)=>{
     const s=parseInt(color.slice(1+2*i,3+2*i),16)/255
     return v+k*(s<=.04045?s/12.92:((s+.055)/1.055)**2.4)
   },0)
 }
 return Math.max(luma(a),luma(b))/Math.min(luma(a),luma(b))
}

test('Command standby sheet has separate readable legends, lens and mouldings',()=>{
 const png=PNG.sync.read(readFileSync(new URL('../../model/vigilant/captain_thrust.png',import.meta.url)))
 assert.deepEqual([png.width,png.height],[888,624])
 const tone=(x,y)=>{
   const i=4*(Math.floor(y*6)*png.width+Math.floor(x*6))
   return '#'+png.data.subarray(i,i+3).toString('hex')
 }
 // Check solid interiors, including the black margin around the glow block.
 for(const [x,y,color] of [[1,1,'#000000'],[3,3,glass],[5,55,gold],[6,75,ochre],
   [81,6,teal],[111,29,ivory],[81,44,blue],[92.5,56,ivory],[126.5,52,ivory],[92.5,52,blue]])
   assert.equal(tone(x,y),color,'Sheet mm '+[x,y])
 // Check that each patch has actual stroke ink as well as its ground.
 for(const [name,foreground,background] of [['COAST',ivory,teal],['title',ivory,plate],
   ['engines',ivory,plate],['lens',ink,gold],['glass',aqua,glass],['glass',ice,glass]]){
   const [x,y,w,h]=face[name]
   const target=Buffer.from(foreground.slice(1),'hex')
   let n=0
   for(let j=y+1;j<y+h-1;j+=.25)for(let i=x+1;i<x+w-1;i+=.25){
     // The 3.3 mm engraved legends have Lanczos-filtered stroke edges.
     const k=4*(Math.floor(j*6)*png.width+Math.floor(i*6))
     if(target.every((value,c)=>Math.abs(value-png.data[k+c])<=8))n++
   }
   assert.ok(n>80,name+' missing '+foreground)
   assert.ok(contrast(foreground,background)>6,name)
 }
 assert.ok(contrast(blue,ivory)>10)
})

// Record the actual vector paths. These are tests of source colors and sheet
// geometry. Lighting, tone mapping and image filtering need a viewer check.
function canvas(){
 const marks=[]
 let points,moves,rect
 const ctx={
   scale(x,y){this.density=[x,y]},translate(x,y){this.origin=[x,y]},
   beginPath(){points=[];moves=0},
   roundRect(x,y,w,h){rect=[x,y,w,h]},
   fill(){marks.push({rect,color:this.fillStyle})},
   moveTo(x,y){points.push([x,y]);moves++},
   lineTo(x,y){points.push([x,y])},
   quadraticCurveTo(a,b,x,y){points.push([a,b],[x,y])},
   stroke(){
     const x=points.map(p=>p[0]),y=points.map(p=>p[1]),r=this.lineWidth/2
     marks.push({color:this.strokeStyle,moves,width:this.lineWidth,
       x1:Math.min(...x)-r,y1:Math.min(...y)-r,x2:Math.max(...x)+r,y2:Math.max(...y)+r})
   }
 }
 return {getContext:()=>ctx,marks,ctx}
}

test('Command live ink, detents and delivered bar follow Coast, Set, Limit, Offline and restart',()=>{
 const material=new MeshStandardMaterial({map:new Texture()})
 const {map}=material
 map.flipY=false;map.colorSpace=SRGBColorSpace
 map.offset.set(.01,.02);map.repeat.set(15.4,14.9)
 const old=globalThis.document
 globalThis.document={createElement:canvas}
 try{bindThrustDisplay({material})}
 finally{if(old===undefined)delete globalThis.document;else globalThis.document=old}
 const lamp=material.emissiveMap,finish=material.roughnessMap
 assert.equal(material.map,map)
 assert.deepEqual([map.image.width,map.image.height,lamp.image.width,lamp.image.height],[888,624,592,528])
 assert.equal(lamp.flipY,false)
 assert.equal(lamp.colorSpace,SRGBColorSpace)
 assert.ok(material.emissiveIntensity>0)
 for(const [axis,i] of [['x',0],['y',1]]){
   const factor=face.sheet[i]/face.glow[i+2]
   near(lamp.repeat[axis],map.repeat[axis]*factor)
   near(lamp.offset[axis],map.offset[axis]*factor)
   near(finish.repeat[axis],map.repeat[axis]);near(finish.offset[axis],map.offset[axis])
 }
 const {data,width,height}=finish.image
 assert.deepEqual([width,height],[74,52])
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)
   assert.equal(data[4*(y*width+x)+1],x<37&&y<33?64:255)
 const print=map.image.marks,marks=lamp.image.marks
 assert.deepEqual(print.filter(m=>m.rect).map(m=>m.color),
   [ink,blue,ivory,blue,ivory,ivory,teal,ivory,ochre,plate,plate,glass])
 const staticVersion=map.version
 const update=(run,setting,g)=>map.updateWatch({os:{drive:{run,setting,g}}})
 function check(mode,count,bar){
   const on=mode!=='OFFLINE',tint=on&&mode!=='LIMIT'?aqua:gold
   const boxes=marks.filter(m=>m.rect),letters=marks.filter(m=>m.moves)
   assert.deepEqual(boxes.slice(0,2).map(m=>m.color),['#000',glass])
   const divider=boxes[2]
   assert.equal(divider.color,dim)
   assert.deepEqual(divider.rect,[face.glass[0]+5,face.glass[1]+20.9,60.2,.25])
   assert.deepEqual(boxes.slice(3,8).map(m=>m.color),Array.from({length:5},(_,i)=>i<count?tint:dim))
   assert.equal(boxes.at(-1).color,on?gold:aqua)
   assert.equal(boxes.length,bar?10:9)
   if(bar){near(boxes[8].rect[2],bar);assert.equal(boxes[8].color,ice)}
   const [digits,unit,status]=letters,lens=letters.at(-1)
   assert.equal(digits.color,tint);assert.equal(unit.color,tint)
   assert.ok(digits.x2<unit.x1&&unit.y2<status.y1,'Separated digits, unit, and mode')
   assert.ok(unit.y2<divider.rect[1]&&divider.rect[1]+divider.rect[3]<status.y1,'Rule touches the reading')
   assert.equal(status.color,tint===gold?gold:ice)
   // Number of pen lifts in each engraved word, including crossbars.
   assert.equal(status.moves,{COAST:7,SET:5,LIMIT:6,OFFLINE:10}[mode],mode)
   assert.equal(lens.moves,on?5:9,on?'STOP':'START')
   assert.equal(lens.color,ink)
   assert.ok(contrast(lens.color,boxes.at(-1).color)>11)
   assert.ok(contrast(status.color,glass)>10)
   assert.equal(letters.length,count>1?10:9)
   if(count>1)assert.ok(status.x2<letters[3].x1,'Mode and requested g collide')
   for(const mark of letters){
     const [x,y,w,h]=mark===lens?face.lens:face.glass
     assert.ok(mark.x1>x&&mark.x2<x+w&&mark.y1>y&&mark.y2<y+h,'Ink outside glass')
     assert.ok(mark.width*8>=3,'Live stroke under three source pixels')
   }
   assert.equal(map.version,staticVersion,'A live change repainted the fixed layer')
   marks.length=0
 }
 check('COAST',1,0)
 for(const [run,setting,g,mode,count,bar] of [
   [true,.25,.25,'SET',2,12.2],[true,1,1,'SET',3,24.4],[true,5,5,'SET',4,36.6],
   [true,10,10,'SET',5,48.8],[true,10,7.5,'LIMIT',5,42.7],[false,0,0,'OFFLINE',0,0],
   [true,0,0,'COAST',1,0]]){
   const v=lamp.version
   update(run,setting,g)
   assert.equal(lamp.version,v+1)
   // At short viewport heights the existing station report is the larger
   // readback of the same delivered value, mode and requested detent.
   const os={drive:{run,setting,g,thrust:1},bridge:{record:{}}}
   const line=bridgeField({os},'captain','THRUST')
   assert.ok(line.startsWith(g.toFixed(2)+' g · '))
   assert.ok(line.endsWith(setting?'Set '+setting+' g':mode))
   assert.equal(line.includes('Limited'),mode==='LIMIT')
   check(mode,count,bar)
   update(run,setting,g);update(run,setting,g+.0001)
   assert.equal(lamp.version,v+1,'Identical visible values must leave lamp unchanged')
   assert.equal(marks.length,0)
 }
 let disposed=0
 for(const tex of [lamp,finish])tex.addEventListener('dispose',()=>disposed++)
 material.dispose();map.dispose()
 assert.equal(disposed,2)
})

test('Command close-up preserves primary reading and key label sizes on phone and desktop',()=>{
 const [x,y,z]=thrustUnit.keys.find(k=>k.label==='ENGINE').point
 for(const [w,h] of [[320,568],[390,844],[844,390],[1440,810],[2560,1080]]){
   const camera=new PerspectiveCamera(60,w/h,.01,4200)
   camera.rotation.order='YXZ'
   assert.ok(frameControls(camera,'captain','thrust'))
   function pixels(from,height,below){
     const py=v=>h*(1-new Vector3(x,y-below/1000,z+(v-174)/1000).project(camera).y)/2
     const a=py(from),b=py(from+height)
     assert.ok(a>0&&b<h,'Clipped inscription '+[w,h,from])
     return b-a
   }
   // Regression floors in projected CSS pixels. The small detent labels
   // remain secondary to the station report, especially in landscape.
   const short=w<=420||h<=540
   assert.ok(pixels(short?19.8:22,14,4.9)>=16,'Delivered g')
   assert.ok(pixels(short?38.2:41.4,short?8.2:5,4.9)>=9.8,'Mode')
   assert.ok(pixels(122.5,8.4,1.2)>=11,'Coast on the printed standby sheet')
   assert.ok(pixels(short?169.8:171,short?8.4:6,1.7)>=12,'Stop or Start')
 }
})

test('Narrow or short layouts enlarge fixed and live labels once per layout change without shifting keys',()=>{
 const material=new MeshStandardMaterial({map:new Texture()}),map=material.map
 const old=globalThis.document,oldMedia=globalThis.matchMedia
 const media={matches:false}
 globalThis.document={createElement:canvas}
 globalThis.matchMedia=q=>{
   assert.equal(q,'(max-height: 540px), (max-width: 420px)')
   return media
 }
 const refresh=[]
 try{bindThrustDisplay({material},(_,face,compact)=>refresh.push(compact))}
 finally{
   if(old===undefined)delete globalThis.document;else globalThis.document=old
   if(oldMedia===undefined)delete globalThis.matchMedia;else globalThis.matchMedia=oldMedia
 }
 const lamp=material.emissiveMap,marks=lamp.image.marks,v=map.version
 let compact=false,changes=0
 function feed(run,setting,g){
   if(compact!==media.matches){changes++;compact=media.matches}
   marks.length=0
   map.updateWatch({os:{drive:{run,setting,g}}})
 }
 function bounds(){
   const paths=marks.filter(m=>m.moves),boxes=marks.filter(m=>m.rect)
   const [digits,unit,mode]=paths,labels=paths.slice(-6,-1),engine=paths.at(-1)
   near(digits.y2-digits.y1,14)
   const first=media.matches?2:3
   const weight=media.matches?1.55:1.2
   near(digits.width,14*weight/(10+weight))
   near(unit.width,8.4*weight/(10+weight))
   // The smaller g has a descender, with its baseline at the figures' feet.
   near(unit.y2-digits.y2,2.7*8.4/(10+weight))
   near(mode.y2-mode.y1,media.matches?8.2:5)
   near(engine.y2-engine.y1,media.matches?8.4:6)
   assert.ok(paths.every(p=>p.width*8>=3))
   assert.ok(digits.x2<unit.x1)
   assert.ok(unit.y2+.9<mode.y1)
   assert.ok(Math.max(...paths.slice(2,-6).map(m=>m.y2))+.8<boxes[first].rect[1])
   assert.ok(labels[0].y1>boxes.at(-2).rect[1]+boxes.at(-2).rect[3]+.9)
   for(const [i,p] of labels.entries()){
     const [x,,width]=boxes[first+i].rect
     assert.ok(p.x1>x&&p.x2<x+width)
     assert.ok(p.y2<face.glass[1]+face.glass[3]-1)
     near(p.width,media.matches?1.55*7/11.55:1.45*3/11.45)
   }
   assert.equal(map.version,v+changes)
   assert.equal(refresh.length,changes+1)
   assert.equal(refresh.at(-1),compact)
   assert.equal(material.map,map)
   return {mode,labels}
 }
 for(const [run,setting,g] of [[true,0,0],[true,.25,.25],[true,1,1],[true,5,5],[true,10,10],[true,10,7.5],[false,0,0]]){
   media.matches=true
   feed(run,setting,g)
   const {mode,labels}=bounds()
   const [x,y,z]=thrustUnit.keys.find(k=>k.label==='ENGINE').point
   for(const [w,h] of [[320,568],[390,844],[844,390]]){
     const camera=new PerspectiveCamera(60,w/h,.01,4200)
     camera.rotation.order='YXZ'
     assert.ok(frameControls(camera,'captain','thrust'))
     const py=v=>h*(1-new Vector3(x,y-.0049,z+(v-face.glass[1]+18-174)/1000).project(camera).y)/2
     const number=labels[0]
     assert.ok(py(mode.y2)-py(mode.y1)>9.8)
     assert.ok(py(number.y2)-py(number.y1)>8.5)
     assert.ok(py(number.y1+number.width)-py(number.y1)>1.13)
   }
   const version=lamp.version
   feed(run,setting,g)
   assert.equal(lamp.version,version)
   assert.equal(map.version,v+changes)
   media.matches=false
   feed(run,setting,g)
   assert.equal(lamp.version,version+1)
   bounds()
 }
 material.dispose();map.dispose()
})
