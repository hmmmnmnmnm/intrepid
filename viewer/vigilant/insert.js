// Formed reference cards share a datum with the index-buffer instruments.
// Leave the changing contact lamps, fluid columns and flags in machinery.js.
const rows={
 gear:['FOOT','BRAKE','LOCK'],lift:['INNER','OUTER','BRAKE'],
 dock:['CLAMP','SEAL','HATCH'],picket:['PIN','DATA','BUS'],purge:['01','02','03']
}
const iron=0x404448,anod=0x727678,steel=0xbcb7a7,shadow=0x101213,seal=0x202124
const columns=new Set(['thermal','beam','torch','fin','hatch'])
const shutters=new Set(['vent','intake'])
const unions=new Set(['cool','transom','trunk'])

export function insertType(f){
 const k=f.kind
 if(rows[k])return 'contacts'
 if(columns.has(k))return 'columns'
 if(shutters.has(k)||unions.has(k)||['em','magazine','decoy'].includes(k))
   return (shutters.has(k)?'shutter':unions.has(k)?'union':'row')+(k==='magazine'?6:f.members.length)
 return ''
}
export function keepIndicator(type,mat){
 if(!type)return true
 if(type==='columns')return ['water','lime','aqua','amber'].includes(mat)
 return mat==='lime'||mat==='aqua'
}
// All locations are in mm in the common service socket frame.
function each(type,fn){
 if(type==='contacts'){
   for(let i=0;i<3;i++)fn(i,-70,48-i*67)
 }else if(type==='columns'){
   for(let i=0;i<2;i++)fn(i,-223+i*114,-3)
 }else{
   const count=Number(type.at(-1))
   for(let i=0;i<count;i++)fn(i,-125+(i%2-.5)*121,-23+(((count-1)>>1)*.5-(i>>1))*55)
 }
}
// Draws into a die the caller owns, so one cabinet's insert, family module
// and stowed part share a batch. The coarse cut is the bare carrier, which
// keeps the live lamps and columns on a plate down the passage.
export function instrumentParts(type,{plate:P,round:C,wire:W,screw:S},kind,lo){
 P(-150,-23,73,238,222,8,anod,4)
 P(-150,-23,76,234,218,4,seal,2)
 if(lo)return
 for(const x of [-262,-38])for(const y of [81,-127])S(x,y,76.8,2.5)
 each(type,(i,x,y)=>{
   if(type==='columns'){
     // Ferrules clear the live bore. Conceal below-scale fluid in the lower sump.
     P(x,y,94,30,154,17,iron,2)
     P(x,y,95,21,144,2,shadow,1)
     for(const s of [-1,1]){
       P(x+s*13,y,103,3,142,15,steel,1)
       C(x,y+s*71,102,13,16,anod,24,'y')
       for(const d of [67,73,77])C(x,y+s*d,102,13.6,1.6,steel,24,'y')
       S(x+56,y+s*70,77,2.6)
     }
     P(x,-98,116,36,66,38,iron,3)
     for(let j=0;j<6;j++)P(x,-77-5*j,117,24,2,1,shadow)
     S(x,-115,116,3)
     return
   }
   if(type==='contacts'){
     // Removable test blocks. The 28 mm original lamps stay on their axes.
     P(x-74,y,85,39,43,8,iron,2)
     P(x-74,y,88,33,34,5,shadow,2)
     for(let j=0;j<6;j++)P(x-74,y-12.5+5*j,89,24,1,2,anod)
     for(const d of [-1,1]){
       C(x-49,y+d*9,82,5,10,steel,12)
       W([[x-49,y+d*9,85],[x-48,y+d*10,94],[x-33,y+d*9,97],[x-22,y+d*7,85]],2.1,d===1?0x915639:0x242627,10,7)
     }
     C(x,y,83,21,12,anod,6)
     C(x,y,90,18.6,5,steel,32)
     C(x,y,93,16,2.5,shadow,32)
     S(x-181,y,77,3);S(x+27,y,77,3)
     // Saddle over the test pair on its own post, between the terminals and the lamp.
     C(x-40,y,86.5,2.4,21,steel,8);P(x-40,y,99.4,5,27,2.4,steel,1);S(x-40,y,99.4,1.7)
   }else if(type.startsWith('shutter')){
     C(x,y,83,22,12,iron,8)
     C(x,y,89,19.5,2.5,steel,32)
     C(x,y,92,17,4,shadow,32)
     for(let j=0;j<=6;j++){
       const a=j*Math.PI/12
       C(x+19*Math.cos(a),y+19*Math.sin(a),91,1,1.6,seal,8)
     }
     S(x-61,y,77,2.6)
   }else if(type.startsWith('union')){
     C(x,y,83,17.5,12,anod,6)
     C(x,y,92,14,7,steel)
     C(x,y,96,12,3,shadow)
     S(x-61,y,77,2.5)
   }else{
     P(x-1,y,88,38,39,12,iron,2)
     P(x-1,y,99,31,34,12,anod,1)
     P(x-1,y,105,25,27,7,seal,1)
     P(x-1,y-4,106,17,3,1,steel)
     S(x-61,y,77,2.5)
   }
 })
 // Fitting-specific parts stand only where no live bore, lamp or witness is bound.
 if(type==='columns'&&kind==='beam'){
   // Paired emitter return pockets with armoured tails, outboard of column B.
   for(const v of [28,-30]){
     C(-56,v,84,9,16,anod,6);C(-56,v,94,7,4,steel,20);C(-56,v,97,3.2,2.4,seal,12)
     W([[-56,v-8,88],[-53,v-15,90],[-46,v-20,86],[-42,v-23,79]],1.7,0x8a8d88,8,6)
     C(-42,v-24,78,3,4,seal,10)
   }
 }else if(type==='columns'&&(kind==='thermal'||kind==='torch')){
   // Cold-side junction for the two temperature references. The torch carries gimbal feedback as well.
   const h=kind==='torch'?84:64,foot=-2-h/2
   P(-56,-2,90,26,h,14,iron,3);P(-56,-2,91.5,21,h-6,1.5,anod,2)
   for(const e of [-1,1]){
     S(-56,-2+e*(h/2-7),91.5,1.8)
     C(-56+e*6,foot-3,84,3.4,6,steel,10,'y')
     W([[-56+e*6,foot-5,84],[-56+e*7,foot-11,83],[-56+e*12,foot-16,79]],1.6,0x202122,6,6)
   }
 }else if(type.startsWith('shutter')){
   const count=Number(type.at(-1)),row=(count-1)>>1
   if(count%2){
     // The odd place carries the parking boss for the header blank.
     const y=-23-row*.5*55
     C(-64.5,y,83,17,12,anod,6);C(-64.5,y,91,13,4,steel,32);C(-64.5,y,94,5,2.4,seal,6)
   }else if(count<7){
     // Differential pressure pickup across the throat, on two impulse lines.
     P(-150,70,88,40,22,12,anod,3);P(-150,70,89.5,30,14,1.5,seal,2)
     for(const q of [-1,1]){
       C(-150+q*23,70,83,3.6,6,steel,6,'x')
       W([[-150+q*26,70,83],[-150+q*40,70,83],[-150+q*50,66,81],[-150+q*54,60,78]],1.6,steel,8,6)
       C(-150+q*54,59,78,3,4,seal,10)
     }
   }
 }
}
export function instrumentCase(type,die,kind){
 const tools=die()
 instrumentParts(type,tools,kind)
 return tools.build()
}

// A single print pass with the actual test-point names and channel counts.
// No illuminated static marks, all live readings come from the original rig.
export function instrumentPrint(c,f,type){
 if(!type)return
 c.save()
 c.translate(512,1080);c.scale(4,-4)
 c.translate(150,23)
 const line=(x,y,w,h,color='#83817a')=>{c.fillStyle=color;c.fillRect(x,y,w,h)}
 const text=(t,x,y,h)=>{
   c.save();c.translate(x,y);c.scale(1,-1);c.textAlign='center'
   c.font='600 '+h+'px Helvetica,Arial,sans-serif';c.fillStyle='#e1ddcf';c.fillText(t,0,0)
   c.restore()
 }
 line(-266,-131,232,216,'#353839')
 each(type,(i,x,y)=>{
   if(type==='columns'){
     text(i?'B':'A',x+34,-99,12)
     for(let j=0;j<=24;j++)line(x+18,y+62-j*124/24,j%4?6:15,j%4?.6:1,'#e1ddcf')
     line(x+50,-61,1,116)
   }else if(type==='contacts'){
     line(x-172,y-10,73,21,'#222628')
     line(x-171,y-9,2,19,'#b99c64')
     text(rows[f.kind][i],x-135,y-3.5,10)
     if(i<2)line(-255,y-34,210,.9)
   }else{
     line(x-49,y-10,23,21,'#202426')
     text(String(i+1).padStart(2,'0'),x-38,y-3.5,10)
   }
 })
 c.restore()
}
