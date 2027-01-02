// Short sounds with a cause. Each clip is struck modes and filtered noise,
// synthesised once. There are no recordings here and nothing plays on a
// timer of its own. The detector compares the last state of the ship with
// the present one and reports what touched, latched, moved or let go.
import spec from './ship.json' with {type:'json'}
import {AIR,HULL,BODY,SUIT,compartment,outlets,upstairs,work} from './acoustics.js'

export const HZ=24000
// Most ladder treads repeat at this interval. The climber uses it too.
export const RUNG=.283
const TAU=2*Math.PI

// Seeded, so a captured take and a test hear the same latch.
export function sequence(seed){
 return ()=>{
   seed=seed+0x6d2b79f5|0
   let t=Math.imul(seed^seed>>>15,1|seed)
   t=t+Math.imul(t^t>>>7,61|t)^t
   return ((t^t>>>14)>>>0)/2147483648-1
 }
}

// One resonance of a struck part. Frequency in Hz, decay to 1/e in seconds.
function ring(o,at,hz,decay,gain){
 const start=Math.floor(at*HZ),w=TAU*hz/HZ,r=Math.exp(-1/(decay*HZ))
 const a=2*r*Math.cos(w),b=-r*r,end=Math.min(o.length,start+Math.ceil(decay*HZ*7))
 let u=0,v=gain*r*Math.sin(w)
 for(let i=start;i<end;i++){
   o[i]+=u
   const next=a*v+b*u
   u=v;v=next
 }
}
// A band of noise: gas, grit, cloth or a sliding face. The upper edge can
// fall as the pressure behind it is spent.
const pole=f=>1-Math.exp(-TAU*Math.min(f,HZ*.45)/HZ)
function puff(o,at,rand,gain,lo,hi,attack,decay,to=hi){
 const start=Math.floor(at*HZ),n=Math.min(o.length-start,Math.ceil((attack+6*decay)*HZ))
 if(n<=0)return
 const low=pole(lo),fall=(pole(to)/pole(hi))**(1/n)
 // Narrow bands lose level in the filter. Restore it before the envelope.
 const level=gain*Math.min(6,1/Math.sqrt(pole(hi)))
 let high=pole(hi),a=0,b=0,c=0
 for(let i=0;i<n;i++){
   const t=i/HZ,e=t<attack?t/attack:Math.exp((attack-t)/decay)
   a+=high*(rand()-a);b+=high*(a-b);c+=low*(b-c)
   o[start+i]+=level*e*(b-c)
   high*=fall
 }
}
function tone(o,at,len,hz,gain){
 const start=Math.floor(at*HZ),n=Math.min(o.length-start,Math.floor(len*HZ))
 for(let i=0;i<n;i++){
   const t=i/HZ,e=Math.min(1,t*110,(len-t)*60)
   o[start+i]+=gain*e*(Math.sin(TAU*hz*t)+.16*Math.sin(3*TAU*hz*t))
 }
}
// A field building or letting go. Pitch moves evenly in octaves.
function sweep(o,at,len,from,to,gain,peak){
 const start=Math.floor(at*HZ),n=Math.min(o.length-start,Math.floor(len*HZ))
 let phase=0
 for(let i=0;i<n;i++){
   const t=i/n
   phase+=TAU*from*(to/from)**(t*t)/HZ
   o[start+i]+=gain*Math.sin(phase)*(t<peak?(t/peak)**1.6:(1-t)/(1-peak))
 }
}
// Loaded frames stick and slip. A train of small releases excites the panel.
function creak(o,rand,from,to,modes){
 const drive=new Float32Array(o.length)
 let phase=0
 for(let i=0;i<o.length;i++){
   const t=i/o.length
   phase+=(from+(to-from)*t*t)*(1+.16*rand())/HZ
   if(phase<1)continue
   phase-=1
   drive[i]=Math.sin(Math.PI*t)**1.4*(.72+.28*rand())
 }
 for(const [hz,decay,gain] of modes){
   const w=TAU*hz/HZ,r=Math.exp(-1/(decay*HZ)),a=2*r*Math.cos(w),b=-r*r,k=gain*Math.sin(w)
   let u=0,v=0
   for(let i=0;i<o.length;i++){
     const y=drive[i]+a*u+b*v
     v=u;u=y
     o[i]+=k*y
   }
 }
}

const recipes=new Map()
let seed=1201
function clip(name,seconds,peak,draw,{count=1,loop=0,hum=false}={}){
 for(let i=0;i<count;i++)recipes.set(count>1?name+i:name,{seconds,peak,draw,loop,hum,seed:seed+=97})
}
// Doors, covers and the boundary itself.
clip('latch',.2,.62,(o,r)=>{
 puff(o,0,r,.5,1400,7200,.0006,.006)
 ring(o,0,1930,.016,.55);ring(o,.0008,3140,.010,.30);ring(o,.001,655,.026,.40)
 // The bolt clears its keeper, then meets the end of its own slot.
 puff(o,.052,r,.36,900,5600,.0008,.010)
 ring(o,.052,1510,.021,.50);ring(o,.053,2420,.013,.28);ring(o,.052,236,.048,.70)
})
clip('stop',.32,.5,(o,r)=>{
 ring(o,0,92,.052,1);ring(o,0,148,.040,.6)
 puff(o,0,r,.4,60,760,.002,.028)
 for(let i=1;i<4;i++)ring(o,.021*i+.004*r(),(820+170*i)*(1+.05*r()),.012,.13/i)
})
clip('seal',.46,.6,(o,r)=>{
 ring(o,0,118,.055,1);ring(o,0,74,.075,.8)
 puff(o,0,r,.5,90,900,.0015,.030)
 // The gasket gives up its air before the bolts go home.
 puff(o,.012,r,.34,700,3600,.020,.055,1500)
 ring(o,.128,1640,.022,.5);ring(o,.129,2710,.013,.3);ring(o,.128,262,.050,.8)
 puff(o,.128,r,.3,800,5200,.0008,.011)
})
clip('crack',.34,.4,(o,r)=>{
 puff(o,0,r,.8,900,5200,.006,.055,1700)
 ring(o,0,410,.020,.2)
})
clip('slat',.38,.4,(o,r)=>{
 for(let i=0;i<7;i++){
   const t=.046*i+.008*(1+r()),j=1+.16*r()
   ring(o,t,940*j,.012,.32);ring(o,t+.001,2050*j,.007,.16)
   puff(o,t,r,.16,700,3600,.001,.010)
 }
})
clip('heavy',1.3,.78,(o,r)=>{
 ring(o,0,47,.19,1);ring(o,0,71,.15,.8);ring(o,.002,128,.10,.5)
 ring(o,.004,311,.060,.22);ring(o,.004,742,.040,.12)
 puff(o,0,r,.5,40,520,.003,.060)
})
clip('plug',.72,.7,(o,r)=>{
 ring(o,0,61,.11,1);ring(o,0,104,.08,.8);ring(o,.002,287,.04,.3)
 puff(o,0,r,.45,60,800,.002,.045)
 for(let i=0;i<4;i++){
   const t=.17+.058*i+.005*r(),j=1+.05*r()
   ring(o,t,1320*j,.020,.34);ring(o,t,205*j,.040,.42)
   puff(o,t,r,.2,700,4600,.0008,.009)
 }
})
clip('capture',2.5,.86,(o,r)=>{
 // Guides rub, the ring seats, then four hooks take the load in turn.
 puff(o,0,r,.34,120,1500,.090,.090,500)
 ring(o,.24,39,.34,1);ring(o,.24,58,.29,.8);ring(o,.243,97,.20,.5)
 puff(o,.24,r,.5,40,480,.004,.080)
 for(let i=0;i<4;i++){
   const t=.66+.17*i,j=1+.05*r()
   ring(o,t,1180*j,.030,.30);ring(o,t,188*j,.070,.5)
   puff(o,t,r,.22,500,3600,.001,.013)
 }
 ring(o,1.42,66,.14,.55)
})
clip('valve',.4,.5,(o,r)=>{
 puff(o,0,r,.34,1200,6000,.0008,.008)
 ring(o,0,870,.018,.5);ring(o,.001,2150,.010,.3);ring(o,0,204,.040,.5)
 puff(o,.012,r,.34,1800,7500,.010,.050,2600)
})
clip('sigh',1.5,.42,(o,r)=>puff(o,0,r,1,300,3400,.030,.23,700))

// Electrical gear. A trip drops a bank, then speaks once.
clip('relay',.1,.42,(o,r)=>{
 ring(o,0,1420,.009,.6);ring(o,.0006,3280,.006,.35);ring(o,.0005,310,.020,.4)
 puff(o,0,r,.4,1500,8000,.0004,.003);ring(o,.021,1580,.008,.35)
})
clip('contactor',.34,.66,(o,r)=>{
 for(const [t,g] of [[0,1],[.038,.5]]){
   ring(o,t,96,.050,g);ring(o,t,233,.035,.6*g);ring(o,t+.001,910,.020,.3*g)
   puff(o,t,r,.45*g,200,3200,.001,.012)
 }
})
clip('trip',.62,.58,(o,r)=>{
 for(const [t,g] of [[0,1],[.019,.6],[.043,.8]]){
   ring(o,t,182,.040,g);ring(o,t,1240,.014,.4*g)
   puff(o,t,r,.3*g,400,4200,.0008,.010)
 }
 tone(o,.19,.24,620,.34)
})
clip('brake',.34,.56,(o,r)=>{
 puff(o,0,r,.3,300,2400,.004,.040)
 ring(o,0,140,.045,.8);ring(o,.002,520,.030,.3);ring(o,.075,960,.020,.25)
})
clip('done',.5,.3,o=>{for(const t of [0,.16,.32])tone(o,t,.075,1760,1)})

// A hand on hardware: paddles, drawers, cases and webbing.
clip('paddle',.18,.5,(o,r)=>{
 ring(o,0,760,.022,.6);ring(o,.0006,1890,.012,.4);puff(o,0,r,.3,900,5200,.0006,.006)
 ring(o,.061,690,.028,.7);ring(o,.0615,1710,.014,.4);ring(o,.061,190,.040,.5)
})
clip('slide',.62,.34,(o,r)=>{
 puff(o,0,r,.6,500,3800,.070,.090,1900)
 for(let i=0;i<9;i++)ring(o,.05+.052*i+.01*r(),(2100+260*i)*(1+.1*r()),.006,.10)
})
clip('seat',.24,.5,(o,r)=>{
 ring(o,0,430,.030,.6);ring(o,.001,1370,.018,.4);ring(o,0,160,.050,.7)
 puff(o,0,r,.4,300,3600,.001,.014)
})
clip('case',.46,.7,(o,r)=>{
 ring(o,0,104,.055,1);ring(o,.002,262,.050,.6);ring(o,.003,590,.035,.35);ring(o,.004,1320,.020,.2)
 puff(o,0,r,.6,80,1600,.001,.022)
 // The far edge follows the near one down.
 ring(o,.07,128,.040,.35);ring(o,.074,810,.020,.15)
})
clip('clip',.16,.4,(o,r)=>{
 ring(o,0,3850,.018,.5);ring(o,.0007,5230,.012,.3)
 ring(o,.034,3420,.020,.6);ring(o,.0345,6100,.009,.25);ring(o,.034,980,.014,.25)
 puff(o,.034,r,.2,2400,8000,.0005,.004)
})
clip('buckle',.26,.44,(o,r)=>{
 puff(o,0,r,.34,900,3800,.045,.022)
 ring(o,.115,2140,.013,.6);ring(o,.116,3510,.009,.3);ring(o,.115,480,.020,.4)
 puff(o,.115,r,.24,1200,6400,.0006,.005)
})

// Boots and sleeves. Heel, then toe.
clip('deck',.24,.5,(o,r)=>{
 const j=1+.08*r(),toe=.062+.012*r()
 ring(o,0,86*j,.033,1);ring(o,0,171*j,.026,.5);ring(o,.001,402*j,.014,.2)
 puff(o,0,r,.5,70,900,.0015,.016)
 puff(o,toe,r,.26,240,2400,.003,.018);ring(o,toe,128*j,.022,.3)
},{count:4})
clip('grate',.34,.5,(o,r)=>{
 const j=1+.07*r(),toe=.068+.012*r()
 ring(o,0,118*j,.030,.8);ring(o,0,524*j,.046,.36);ring(o,.001,893*j,.036,.26);ring(o,.001,1466*j,.022,.16)
 puff(o,0,r,.34,120,1900,.001,.014)
 ring(o,toe,612*j,.030,.16);puff(o,toe,r,.22,300,3000,.003,.016)
},{count:3})
clip('soft',.22,.34,(o,r)=>{
 const j=1+.08*r()
 ring(o,0,72*j,.030,1);puff(o,0,r,.5,50,430,.003,.022)
 puff(o,.07+.01*r(),r,.24,90,900,.006,.022)
},{count:2})
clip('grit',.26,.46,(o,r)=>{
 const j=1+.08*r()
 ring(o,0,78*j,.026,.8);puff(o,0,r,.34,90,1100,.0015,.018)
 for(let i=0;i<14;i++)puff(o,.004+.0095*i+.003*(1+r()),r,.13+.07*r(),1100,6400,.0004,.0026)
},{count:3})
clip('rung',.34,.52,(o,r)=>{
 const j=1+.05*r()
 ring(o,0,92*j,.034,.9);ring(o,0,312*j,.046,.44);ring(o,.001,744*j,.034,.26);ring(o,.001,1490*j,.020,.14)
 puff(o,0,r,.36,120,1900,.001,.014)
},{count:3})
clip('palm',.2,.3,(o,r)=>{
 puff(o,0,r,.6,140,1500,.002,.020);ring(o,0,112,.022,.5)
 puff(o,.05,r,.24,700,3200,.016,.018)
})
clip('cloth',.44,.24,(o,r)=>{
 puff(o,0,r,.6,800,4200,.050,.034);puff(o,.17+.03*r(),r,.5,1000,4600,.045,.030)
},{count:2})

// Structure taking and releasing load, and the two ends of a burn.
clip('creak',.95,.5,(o,r)=>{
 const j=1+.16*r()
 creak(o,r,34*j,82*j,[[212*j,.030,1],[388*j,.022,.6],[690*j,.015,.34],[1120*j,.010,.16]])
},{count:3})
clip('tick',.1,.36,(o,r)=>{
 const j=1+.18*r()
 ring(o,0,2350*j,.016,.6);ring(o,.0005,4120*j,.009,.3);ring(o,0,880*j,.014,.25)
},{count:3})
clip('touchdown',2.3,.9,(o,r)=>{
 ring(o,0,34,.27,1);ring(o,0,52,.22,.9);ring(o,.01,83,.16,.5)
 puff(o,0,r,.5,30,360,.006,.10)
 // Six feet never find the pad together.
 for(const t of [0,.052,.091,.163,.212,.304]){
   ring(o,t,124*(1+.1*r()),.060,.34);puff(o,t,r,.16,300,2600,.002,.045)
 }
})
clip('ignite',2,.6,(o,r)=>{
 ring(o,0,870,.018,.4);ring(o,0,164,.050,.7);ring(o,.11,690,.020,.3)
 puff(o,.08,r,.7,45,620,.34,.22,240);ring(o,.16,41,.28,.5)
})
clip('quench',2.1,.6,(o,r)=>{
 ring(o,0,62,.18,1);ring(o,.002,214,.060,.5);ring(o,.003,980,.022,.24)
 puff(o,.02,r,.7,40,1400,.012,.30,110)
})
clip('warpIn',2.5,.72,(o,r)=>{
 sweep(o,0,1.9,37,104,.6,.9);sweep(o,0,1.9,37.7,106.2,.5,.9)
 puff(o,.2,r,.32,60,900,1.45,.10,2400)
 ring(o,1.72,44,.11,1);ring(o,1.72,71,.09,.7)
})
clip('warpOut',2.4,.72,(o,r)=>{
 ring(o,0,49,.24,1);ring(o,0,83,.17,.7)
 sweep(o,0,1.7,98,31,.6,.05);puff(o,0,r,.4,50,1900,.020,.30,160)
})

// Four loops that stay silent until their cause exists.
clip('breath',4.6,.4,(o,r)=>{
 ring(o,.22,640,.012,.35);ring(o,.221,1710,.006,.16)
 puff(o,.24,r,.42,760,3900,.62,.11,2600)
 puff(o,1.95,r,.34,260,1900,.50,.30,900)
},{loop:.001})
clip('collar',2.6,.5,(o,r)=>{
 for(let i=0;i<o.length;i++){
   const t=i/HZ
   o[i]+=.5*Math.sin(TAU*50*t)+.26*Math.sin(TAU*100*t+.7)+.1*Math.sin(TAU*300*t)
 }
 bed(o,r,.24,140,720)
},{loop:.2,hum:true})
clip('cutting',2,.5,(o,r)=>{
 const chip=new Float32Array(o.length)
 bed(chip,r,1,1500,5200)
 for(let i=0;i<o.length;i++){
   const t=i/HZ
   o[i]+=chip[i]*(.55+.45*Math.sin(TAU*16.5*t))+.13*Math.sin(TAU*246*t)*(1+.3*Math.sin(TAU*16.5*t))
 }
},{loop:.2})
clip('gust',6,.5,(o,r)=>{
 bed(o,r,1,90,620)
 for(let i=0;i<o.length;i++){
   const t=TAU*i/(6*HZ)
   o[i]*=.52+.26*Math.sin(t)+.14*Math.sin(2*t+1.9)+.08*Math.sin(5*t+.6)
 }
},{loop:.5})
function bed(o,rand,gain,lo,hi){
 const high=pole(hi),low=pole(lo),level=gain/Math.sqrt(high)
 let a=0,b=0,c=0
 for(let i=0;i<o.length;i++){
   a+=high*(rand()-a);b+=high*(a-b);c+=low*(b-c)
   o[i]+=level*(b-c)
 }
}

export const clips=[...recipes.keys()]
export const clipLength=name=>Math.ceil(recipes.get(name).seconds*HZ)
// Fill a channel supplied by the audio context. A loop is rendered past its
// end and folded back, so the join has no edge. Noise folds at equal power.
// A hum repeats in phase and needs the two halves to sum to one.
export function synthesise(name,channel){
 const {seconds,peak,draw,loop,hum,seed}=recipes.get(name),n=Math.ceil(seconds*HZ)
 const fold=Math.floor(loop*HZ),o=fold?new Float32Array(n+fold):channel,power=hum?2:1
 draw(o,sequence(seed))
 if(fold){
   for(let i=0;i<fold;i++){
     const t=Math.PI*i/(2*fold)
     o[i]=o[i]*Math.sin(t)**power+o[n+i]*Math.cos(t)**power
   }
   channel.set(o.subarray(0,n))
 }
 let top=0
 for(let i=0;i<n;i++)top=Math.max(top,Math.abs(channel[i]))
 const k=top?peak/top:0
 for(let i=0;i<n;i++)channel[i]*=fold?k:k*Math.min(1,(i+1)/8,(n-1-i)/96)
 return channel
}

// Movement that only the renderer knows about, such as a hand on a headset.
// A fixed ring, emptied by the next mix. Nothing is queued while muted.
const ringSize=12,queue=Array.from({length:ringSize},()=>({name:'',gain:0,x:0,y:0,z:0}))
let head=0,tail=0
export function cue(name,gain,x,y,z){
 const q=queue[head%ringSize]
 q.name=name;q.gain=gain;q.x=x;q.y=y;q.z=z
 head++
 if(head-tail>ringSize)tail=head-ringSize
}

const d1=spec.deck,d2=spec.levels.service.deck,d3=spec.levels.upper.deck
const sole={deck:d1,service:d2,upper:d3}
const fittings={
 lift:[0,-3.6,64.4],dock:[0,-3.7,68.61],station:[0,-5,68.61],gear:[0,-4.6,53.8],scoops:[0,-4.4,37.1],
 picketP:[-17,2.2,42],picketS:[17,2.2,42],sled:[0,1.5,12],battery:[0,4.4,50],
 forward:[0,4.6,47.5],aft:[0,4.6,56.6],strike:[0,4.6,66.8],
 fuelP:[-6.5,-4.1,43.4],fuelS:[6.5,-4.1,43.4],
 reactP:[-11,-4.1,47.2],reactP2:[-11,-4.1,56.76],reactS:[11,-4.1,47.2],reactS2:[11,-4.1,56.76],
 printGuard:[5.6,d3+1.1,36.5],latheGuard:[6.5,d3+1.1,37.8],medicalScreen:[6.5,d1+1.2,38],privacyWash:[-7,d3+1.1,42.5]
}
function anchor({id,zone,rect}){
 if(rect)return [(rect[0]+rect[2])/2,sole[zone||'deck']+1.1,(rect[1]+rect[3])/2]
 if(fittings[id])return fittings[id]
 const n=Number(/^privacy(\d+)$/.exec(id)?.[1])
 if(n<7)return [n<4?-6.44:6.44,d1+.5+.864*((n-1)%3),36.4]
 if(n)return [n<9?-6.85:6.85,d3+.6+.945*((n-7)%2),41.6]
 return null
}
// First movement, open stop, shut stop, level, path, pitch.
const families={
 door:['latch','stop','seal',.5,AIR,1],tube:['latch','stop','seal',.42,AIR,1.2],
 slats:['slat','clip','clip',.28,AIR,1],guard:['clip','stop','seat',.32,AIR,1],
 mission:['brake','heavy','heavy',.5,HULL,1],ground:['valve','seat','plug',.5,HULL,1],
 lift:['brake','heavy','plug',.62,HULL,1],dock:['plug','heavy','plug',.62,HULL,1.1],
 station:['brake','capture','brake',.85,HULL,1],gear:['brake','','plug',.6,HULL,.9],
 scoops:['brake','heavy','plug',.44,HULL,1.1]
}
const family=g=>g.kind==='door'?families[g.zone==='service'?'tube':'door']:
 g.kind==='fitting'?families[/^privacy|Screen$/.test(g.id)?'slats':'guard']:families[g.kind]

const posts=new Map(spec.hull.map(f=>[f.station,f.accessPoint]))
const hoist={'Opening plugs':['plug',.5,1],Deploying:['brake',.4,1],Lowering:['brake',.5,1],Unloading:['case',.62,0],
 Raising:['clip',.45,0],Stowing:['brake',.4,1],'Closing plugs':['plug',.45,1],'':['latch',.5,1]}
const plants=[['FP',-11,50.16],['FS',11,50.16],['AP',-11,52.06],['AS',11,52.06]]
const places=new Map([...outlets.map(([id,x,z])=>[id,[x,(upstairs.has(id)?d3:d1)+1,z]]),
 ...work.map(([id,x,z,zone='upper'])=>[id,[x,sole[zone]+1,z]])])
const feedPoint=(n,d)=>n<6?[d*(1.79+1.176*(n-1)),d2+.6,50.73]:n===6?[.85*d,d3+1.28,45]:[.87*d,d1+1.2,41.06]
const feeds=[1,2,3,4,5,6,7].flatMap(n=>[['B'+n+'P',feedPoint(n,-1)],['B'+n+'S',feedPoint(n,1)]])
const variants={deck:4,grate:3,soft:2,grit:3,rung:3,cloth:2,creak:3,tick:3}

export function createFoley(emit){
 const rand=sequence(7717),chance=()=>.5+.5*rand(),last={}
 // Never the same footfall twice running.
 function vary(name){
   const n=variants[name]
   return name+(last[name]=((last[name]??0)+1+Math.floor(chance()*(n-1)*.999))%n)
 }
 let started=false,gates,points=[],sounds=[],was=new Float64Array(0),waiting=new Uint8Array(0)
 const timers=new Float32Array(48),sides={P:0,S:0}
 const m={view:null,x:0,z:0,travel:.3,still:0,effort:0,rung:null,
   seat:undefined,suit:0,phase:'',pressure:101,exterior:false,environment:'',landing:false,
   run:true,setting:0,g:0,trip:'',version:-1,mask:0,valves:0,serial:0,held:0,moving:0,link:null,
   cargo:'',hold:'',minute:-1,heat:0,strain:0,wait:0}

 function mechanisms(s,live){
   if(gates!==s.gates){
     gates=s.gates
     points=gates.map(anchor);sounds=gates.map(family)
     // Double precision, so 0 and 1 remain the exact end stops.
     was=Float64Array.from(gates,g=>g.progress);waiting=new Uint8Array(gates.length)
     return
   }
   for(let i=0;i<gates.length;i++){
     const g=gates[i],p0=was[i],p1=g.progress,asked=g.pending?1:0
     was[i]=p1
     const first=asked&&!waiting[i]
     waiting[i]=asked
     const at=points[i],voice=sounds[i]
     if(!live||!at||!voice||g.id==='cargoHoist')continue
     const [start,open,shut,level,path,pitch]=voice
     // An interlocked request answers at once. The motor waits its turn.
     if(first)emit('relay',.3,at[0],at[1],at[2],AIR,1,0)
     // A view preset can place a leaf. That is not a movement.
     if(p0===p1||Math.abs(p1-p0)>.5)continue
     if((p0===0||p0===1)&&start){
       emit(start,level*.8,at[0],at[1],at[2],path,pitch,0)
       if(p0===0&&g.kind==='door')emit('crack',level*.5,at[0],at[1],at[2],path,pitch,.05)
     }
     if(p1===1&&open)emit(open,level*.8,at[0],at[1],at[2],path,pitch,0)
     if(p1===0&&shut)emit(shut,level,at[0],at[1],at[2],path,pitch,0)
   }
 }

 function surface(s){
   if(s.zone==='apron')return 'grit'
   if(s.zone==='car')return 'grate'
   const [x,y,z]=s.position
   if(s.zone==='deck'&&Math.abs(Math.abs(x)-8.99)<.6&&z>52.2&&z<61.2)return 'grate'
   const room=compartment(x,y,z)
   return room==='Crew cabin'||room==='Mess'||room==='Med bay'?'soft':'deck'
 }
 function footfall(s,level){
   const [x,y,z]=s.position,boots=s.eva?.suit?.86:1
   if(s.crouched){
     emit('palm',.3*level,x,y,z,BODY,.94+.1*chance(),0)
     if(chance()<.5)emit(vary('cloth'),.16*level,x,y,z,BODY,1,.08)
     return
   }
   const kind=surface(s)
   emit(vary(kind),(kind==='soft'?.26:.34)*level,x,y,z,BODY,boots*(.95+.1*chance()),0)
   if(s.eva?.suit)emit(vary('cloth'),.15*level,x,y,z,BODY,.8,.04)
 }
 function walking(s,dt,live){
   const x=s.position[0],z=s.position[2],d=Math.hypot(x-m.x,z-m.z)
   m.x=x;m.z=z
   const moved=s.view===m.view&&d<.9
   m.view=s.view
   m.effort+=((moved?Math.min(1,d/Math.max(dt,.001)/2.6):0)-m.effort)*Math.min(1,dt/3.2)
   if(!live||!moved||s.mode!=='walk'||s.ghost||s.seat||s.chase||s.climbing||s.inTube||s.eva?.exterior||!(dt>0)){
     m.travel=.3
     return
   }
   if(d<1e-4){
     m.still+=dt
     // Bring the trailing foot up, once.
     if(m.still>.14&&m.travel>.46){footfall(s,.5);m.travel=.3}
     return
   }
   m.still=0
   m.travel+=d
   const speed=d/dt,stride=s.crouched?.44:Math.min(1.25,.52+.18*speed)
   if(m.travel<stride)return
   m.travel=0
   footfall(s,Math.min(1.25,.72+.12*speed))
 }
 function climbing(s,live){
   const c=s.climbing
   if(!c?.at){m.rung=null;return}
   const rung=Math.floor(c.at[1]/RUNG)
   if(live&&m.rung!==null&&rung!==m.rung&&Math.abs(rung-m.rung)<3){
     const [x,y,z]=c.at,path=c.detached?AIR:BODY
     emit(vary('rung'),c.detached?.5:.34,x,y-1.3,z,path,.94+.12*chance(),0)
     emit(vary('cloth'),c.detached?.2:.15,x,y-.4,z,path,1,.11)
   }
   m.rung=rung
 }

 function outside(s,live){
   const e=s.eva,[x,y,z]=s.position
   const suit=e?.suit||0,phase=e?.phase||'',pressure=e?.pressure??101,exterior=!!e?.exterior
   if(live){
     if(suit!==m.suit){
       // Waist ring, wrist cuffs and collar, or the hose going back on.
       for(let i=0;i<3;i++)emit('clip',.3,x,y,z,BODY,.72+.08*i,.02+.31*i)
       emit(suit?'seat':'valve',.3,x,y,z,BODY,1,1)
     }
     if(phase!==m.phase&&(phase==='venting'||phase==='filling'))emit('valve',.7,0,d1+1.5,67.1,AIR,.84,0)
     // The equalising valve seats at either end of the cycle.
     if(pressure!==m.pressure&&(pressure<=0||pressure>=101))emit('seat',.5,0,d1+1.5,67.1,HULL,.8,0)
     if(exterior!==m.exterior){
       emit(vary('cloth'),.5,x,y,z,SUIT,.8,0)
       emit('clip',.3,x,y,z,SUIT,.66,exterior?.18:0)
     }
   }
   m.suit=suit;m.phase=phase;m.pressure=pressure;m.exterior=exterior

   const seat=s.seat?.id||''
   if(live&&m.seat!==undefined&&seat!==m.seat&&s.mode==='walk'&&!s.chase){
     emit(vary('cloth'),.3,x,y,z,BODY,.9,0)
     emit(seat?'buckle':'clip',.36,x,y,z,BODY,1,.14)
   }
   m.seat=seat
   if(live&&m.environment&&s.environment!==m.environment){
     if(s.environment==='warp')emit('warpIn',.75,0,-1,60,HULL,1,0)
     else if(m.environment==='warp'){emit('warpOut',.75,0,-1,60,HULL,1,0);m.strain+=1.6}
   }
   m.environment=s.environment
   if(live&&m.landing&&!s.landing&&s.landed&&s.pose?.gear===1){
     emit('touchdown',.95,0,-6,53,HULL,1,0)
     emit('sigh',.4,0,-5,53,HULL,.8,.42)
     m.strain+=3.4
   }
   m.landing=!!s.landing
 }

 function machinery(s,dt,live){
   const o=s.os,d=o.drive
   if(live){
     if(d.run!==m.run)emit(d.run?'ignite':'quench',.62,0,-.5,86,HULL,1,0)
     else if(d.setting!==m.setting)emit('valve',.4,0,-.5,84,HULL,.7,0)
     m.strain+=Math.min(3,Math.abs(d.g-m.g)*.55)
     if(o.trip&&o.trip!==m.trip){
       const [x,y,z]=s.position,suit=s.eva?.suit&&(s.eva.exterior||s.eva.pressure<50)
       emit('trip',.5,x,y,z,suit?SUIT:BODY,1,0)
     }else if(!o.trip&&m.trip)emit('relay',.2,s.position[0],s.position[1],s.position[2],BODY,1,0)
   }
   m.run=d.run;m.setting=d.setting;m.g=d.g;m.trip=o.trip

   // Frames settle after a change of load. The torch casings tick as they
   // cool and only after they have been hot.
   if(m.strain>.25){
     m.wait-=dt
     if(m.wait<=0){
       if(live)emit(vary('creak'),.1+.09*Math.min(2.4,m.strain),11*rand(),-.5+1.5*rand(),50+32*rand(),HULL,.84+.3*chance(),0)
       m.strain=m.strain*.66-.05
       m.wait=.3+2.3*chance()
     }
   }else if(m.strain){m.strain=0;m.wait=.35}
   const fire=d.run?Math.sqrt(Math.max(0,d.thrust)/spec.refit.continuousMN):0
   m.heat+=(fire-m.heat)*(1-Math.exp(-dt/(fire>m.heat?7:21)))
   if(live&&!fire&&m.heat>.02&&chance()<2.4*m.heat*dt)
     emit(vary('tick'),.13+.16*chance(),(rand()<0?-1:1)*12.7,-.3,89+4*rand(),HULL,.8+.5*chance(),0)

   // Two-position equipment changes only on a command. Skip it otherwise.
   if(o.version===m.version)return
   m.version=o.version
   let mask=0,valves=0
   for(let i=0;i<4;i++)if(o.plants[plants[i][0]])mask|=1<<i
   for(let i=0;i<feeds.length;i++)if(o.feeds[feeds[i][0]])valves|=1<<i
   const flags=(o.loops.P?1:0)|(o.loops.S?2:0)|(o.branches?.P?4:0)|(o.branches?.S?8:0)|(o.air?16:0)|(o.recovery?32:0)|
     (o.supply?64:0)|(o.sample?128:0)
   if(live&&m.flags!==undefined){
     for(let i=0;i<4;i++)if((mask^m.mask)>>i&1)emit('contactor',.6,plants[i][1],d1+1.1,plants[i][2],AIR,1,0)
     // One lever drives the paired water and carbon cocks.
     for(let i=0;i<feeds.length;i++)if((valves^m.valves)>>i&1){
       const p=feeds[i][1]
       emit('paddle',.5,p[0],p[1],p[2],AIR,.8,0);emit('valve',.3,p[0],p[1],p[2],AIR,.72,.07)
     }
     const turned=flags^m.flags,hub=spec.sampleValve?.hub
     if(turned&1)emit('valve',.5,-11,d1+1.1,61.35,AIR,.78,0)
     if(turned&2)emit('valve',.5,11,d1+1.1,61.35,AIR,.78,0)
     if(turned&4)emit('valve',.4,-4.6,d2+.8,62.4,AIR,1,0)
     if(turned&8)emit('valve',.4,4.6,d2+.8,62.4,AIR,1,0)
     if(turned&16)emit('paddle',.45,-4.2,d2+.72,61.85,AIR,.9,0)
     if(turned&32)emit('paddle',.45,4.2,d2+.72,61.85,AIR,.9,0)
     if(turned&64)emit('valve',.4,6.04,d1+1.1,50.1,AIR,.9,0)
     if(turned&128&&hub)emit('paddle',.4,hub[0],hub[1],hub[2],AIR,1.1,0)
   }
   m.mask=mask;m.valves=valves;m.flags=flags
 }

 // Work orders and domestic timers all advance with the 100 ms watch.
 function labour(s,live){
   const o=s.os
   if(o.time===m.minute&&o.version===m.seen)return
   m.minute=o.time;m.seen=o.version
   const service=o.service
   if(service){
     const held=service.held?.length||0,moving=service.moving?.size||0,at=posts.get(service.last)
     if(live&&at){
       if(service.serial>m.serial){
         // Isolate, then hang the tag.
         emit('paddle',.5,at[0],at[1],at[2],AIR,1,0);emit('clip',.3,at[0],at[1],at[2],AIR,1.1,.5)
       }else if(held<m.held)emit('paddle',.5,at[0],at[1],at[2],AIR,1.06,0)
       if(moving>m.moving){m.link=at;emit('slide',.34,at[0],at[1],at[2],AIR,1,.05)}
     }
     if(live&&moving<m.moving&&m.link)emit('seat',.36,m.link[0],m.link[1],m.link[2],AIR,1.15,0)
     m.serial=service.serial||0;m.held=held;m.moving=moving
   }
   if(o.pull)for(const side of ['P','S']){
     const p0=sides[side],p1=o.pull[side]||0,x=side==='P'?-4.2:4.2
     sides[side]=p1
     if(!live||p0===p1)continue
     if(p0===0||p0===1)emit('slide',.42,x,d2+.8,61.9,AIR,.7,0)
     if(p1===0)emit('seat',.5,x,d2+.8,61.9,AIR,.72,0)
     if(p1===1)emit('stop',.34,x,d2+.8,61.9,AIR,1.1,0)
   }
   let i=0
   for(const id in o.fixtures)i=timer(o,id,o.fixtures[id],i,live)
   for(const id in o.jobs)i=timer(o,id,o.jobs[id],i,live)
   const c=o.crew?.cargo
   if(!c)return
   if(live&&c.phase!==m.cargo){
     const [name,level,high]=hoist[c.phase]||hoist['']
     emit(name,level,1.8,high?d3+1.6:d1+.3,37.96,AIR,1,0)
   }
   if(live&&c.phase&&!!c.held!==!!m.hold)emit('brake',.45,1.8,d3+1.7,37.96,AIR,1.1,0)
   m.cargo=c.phase;m.hold=c.held
 }
 function timer(o,id,left,i,live){
   const before=timers[i]
   timers[i]=left
   const at=places.get(id)
   if(live&&at&&!!left!==!!before){
     const oven=id.startsWith('oven'),machine=Object.hasOwn(o.jobs,id)
     if(left)emit(machine?'contactor':oven?'relay':'valve',machine?.36:.3,at[0],at[1],at[2],AIR,1.1,0)
     // Only a timer that ran out announces itself. STOP is silent.
     else if(oven&&before<=.11)emit('done',.34,at[0],at[1],at[2],AIR,1,0)
     else emit(machine?'brake':oven?'relay':'valve',.28,at[0],at[1],at[2],AIR,.94,0)
   }
   return i+1
 }

 return {
   get effort(){return m.effort},
   // Pass live=false while muted, hidden or loading. Memory still follows the
   // ship, so unmuting never replays a door that shut a minute ago.
   update(s,dt,live){
     if(!s.os||!s.gates||!s.position)return
     live=live&&started
     started=true
     mechanisms(s,live)
     walking(s,dt,live)
     climbing(s,live)
     outside(s,live)
     machinery(s,dt,live)
     labour(s,live)
     while(tail<head){
       const q=queue[tail++%ringSize]
       if(live)emit(q.name in variants?vary(q.name):q.name,q.gain,q.x,q.y,q.z,AIR,1,0)
     }
   }
 }
}
