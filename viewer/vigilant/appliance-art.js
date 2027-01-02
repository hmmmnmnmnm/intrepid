// Glass for the wash, galley and pantry fittings, set out in millimetres on the
// real face. Grey is print and colour is live. Every mark comes from the label's
// text, which is also the caller's repaint key, so a bar or pointer can never
// outlast the figure beside it. os is accepted but not read for that reason.
const grey='#a9bcc6',amber='#ffc063'

// Run times, portions and limits are those in scs.js. A limit is the level at
// which the plant refuses the next flush or drain. RETURN is rounded up to whole
// litres, so only the cassette can tell that it has passed its own (full).
// Stops are the settings a fitting offers. Under is the least margin, in mm, of
// a face with its scale below the reading instead of beside it.
const dials={
 VACUUM:{to:3,step:1,mid:1,mark:1,unit:'s'},
 CASSETTE:{to:30,step:1,mid:5,mark:10,unit:'L',limit:29.7,full:29.7},
 H2O:{from:10,to:50,step:2,mid:10,mark:10,unit:'°C',stops:{12:'COLD',38:'MIX',42:'WARM'}},
 RETURN:{to:150,step:5,mid:25,mark:50,unit:'L',limit:149.7},
 TEA:{to:250,step:10,mid:50,mark:50,unit:'ml',stops:{150:'',250:''}},
 MICROWAVE:{to:30,step:1,mid:5,mark:10,unit:'s',under:24},
 TANK:{to:600,step:20,mid:100,mark:200,unit:'L',under:16}
}
const modes=new Set(['OFF','READY','FULL','FLUSH','RINSE','HEAT','HOLD','POUR'])

// Two faces carry no name in their text. The drinking tap is the narrow one.
// Text that is not understood in full returns null and is set as it stands.
function reading(label,text){
 const r={name:'',mode:'',value:'',unit:''}
 for(const part of text.split(/\s*\/\s*|\s{2,}/)){
   const q=/^(\d+(?:\.\d+)?) (L|s|ml|°C)$/.exec(part)
   if(q){r.value=q[1];r.unit=q[2]}
   else if(Object.hasOwn(dials,part))r.name=part
   else if(modes.has(part))r.mode=part
   else return null
 }
 if(!r.name)r.name=r.unit==='L'||!r.unit&&label.w<.32?'TANK':'MICROWAVE'
 return r.unit&&r.unit!==dials[r.name].unit?null:r
}

// A single-stroke engraving alphabet, the same on every platform. Cap height is
// 1 and y runs down. Each entry is a width, then its strokes. A pair is a point,
// a five is an arc (centre, radius, degrees) and a 0 closes the stroke. Figures
// share one width. Diagonals overrun, to be cut level at cap line and baseline.
const weight=.135
const glyphs={
 A:[.70,[[-.04,1.12],[.35,-.05],[.74,1.12]],[[.16,.68],[.54,.68]]],
 C:[.60,[[.31,.31,.31,-36,-180],[.31,.69,.31,180,36]]],
 D:[.60,[[0,0],[.29,.31,.31,-90,0],[.29,.69,.31,0,90],[0,1],0]],
 E:[.50,[[.50,0],[0,0],[0,1],[.50,1]],[[0,.48],[.43,.48]]],
 F:[.48,[[.48,0],[0,0],[0,1]],[[0,.50],[.41,.50]]],
 G:[.62,[[.31,.31,.31,-36,-180],[.31,.69,.31,180,0],[.62,.54],[.38,.54]]],
 H:[.62,[[0,0],[0,1]],[[.62,0],[.62,1]],[[0,.49],[.62,.49]]],
 I:[0,[[0,0],[0,1]]],
 K:[.58,[[0,0],[0,1]],[[.684,-.12],[.05,.547]],[[.275,.387],[.64,1.12]]],
 L:[.46,[[0,0],[0,1],[.46,1]]],
 M:[.80,[[0,0],[0,1]],[[.80,0],[.80,1]],[[-.032,-.15],[.40,.64],[.832,-.15]]],
 N:[.64,[[0,0],[0,1]],[[.64,0],[.64,1]],[[-.031,-.15],[.671,1.15]]],
 O:[.62,[[.31,.31,.31,180,360],[.31,.69,.31,0,180],0]],
 P:[.54,[[0,1],[0,0],[.27,.27,.27,-90,90],[0,.54]]],
 R:[.56,[[0,1],[0,0],[.28,.265,.265,-90,90],[0,.53]],[[.29,.56],[.652,1.15]]],
 S:[.56,[[.31,.245,.245,-32,-90],[.25,.245,.245,-90,-270],[.30,.745,.255,-90,90],[.26,.745,.255,90,148]]],
 T:[.58,[[0,0],[.58,0]],[[.29,0],[.29,1]]],
 U:[.60,[[0,0],[.30,.70,.30,180,0],[.60,0]]],
 V:[.70,[[-.04,-.12],[.35,1.05],[.74,-.12]]],
 W:[1,[[-.03,-.12],[.26,1.055],[.50,.10],[.74,1.055],[1.03,-.12]]],
 X:[.62,[[-.074,-.12],[.694,1.12]],[[.694,-.12],[-.074,1.12]]],
 Y:[.66,[[-.071,-.12],[.33,.56],[.731,-.12]],[[.33,.56],[.33,1]]],
 0:[.54,[[.27,.27,.27,180,360],[.27,.73,.27,0,180],0]],
 1:[.54,[[.33,0],[.33,1]],[[.08,.24],[.30,.03]]],
 2:[.54,[[.27,.27,.27,-165,40.6],[0,1],[.54,1]]],
 3:[.54,[[.28,.245,.245,-155,90],[.19,.49]],[[.19,.49],[.285,.745,.255,-90,155]]],
 4:[.54,[[.427,-.12],[.03,.72],[.55,.72]],[[.41,.42],[.41,1]]],
 5:[.54,[[.49,0],[.05,0],[.05,.42],[.25,.71,.29,-90,148]]],
 6:[.54,[[.27,.69,.27,180,360],[.27,.73,.27,0,180],0],[[.36,.36,.36,-70,-180],[0,.73]]],
 7:[.54,[[0,0],[.54,0],[.126,1.12]]],
 8:[.54,[[.28,.235,.235,-90,90],[.26,.235,.235,90,270],0],[[.275,.735,.265,-90,90],[.265,.735,.265,90,270],0]],
 9:[.54,[[.27,.27,.27,180,360],[.27,.31,.27,0,180],0],[[.18,.64,.36,110,0],[.54,.27]]],
 '.':[.03,[[0,.97],[.03,.97]],[[0,1],[.03,1]]],
 '°':[.34,[[.17,.17,.17,0,360],0]],
 l:[.16,[[0,0],[.14,.86,.14,180,90],[.16,1]]],
 m:[.74,[[0,.29],[0,1]],[[.185,.475,.185,180,360],[.37,1]],[[.555,.475,.185,180,360],[.74,1]]],
 s:[.44,[[.25,.46,.17,-32,-90],[.175,.46,.17,-90,-270],[.255,.815,.185,-90,90],[.19,.815,.185,90,148]]]
}
const slack={A:.035,V:.035,W:.03,Y:.035,T:.02,X:.02,L:.015,'.':.04}

// Pen positions along a word, then its set width, all in cap heights.
function setting(text,track){
 const pens=[]
 let x=0
 for(let i=0;i<text.length;i++){
   const a=text[i-1],b=text[i]
   if(i)x+=track-(slack[a]||0)-(slack[b]||0)-(/[VWTY]A|A[VWTY]/.test(a+b)?.08:0)
   pens.push(x)
   x+=glyphs[b][0]*(1-weight)+weight
 }
 return [...pens,x]
}
const width=(text,cap)=>setting(text,.16).at(-1)*cap

function trace(ctx,path,x,y,u){
 let open=false
 for(const p of path){
   if(!p)ctx.closePath()
   else if(p.length===2)ctx[open?'lineTo':'moveTo'](x+p[0]*u,y+p[1]*u)
   else{
     const [cx,cy,r,a,b]=p,start=a*Math.PI/180
     if(!open)ctx.moveTo(x+(cx+r*Math.cos(start))*u,y+(cy+r*Math.sin(start))*u)
     ctx.arc(x+cx*u,y+cy*u,r*u,start,b*Math.PI/180,b<a)
   }
   open=true
 }
}

// The outer edges of a letter, not its centreline, meet the cap line and the
// baseline. One stroke per word, so crossings never double up in brightness.
function word(ctx,text,x,base,cap,align=0,track=.16){
 const pens=setting(text,track),span=pens.pop()*cap,half=cap*weight/2
 x=Math.round(x-align*span)
 ctx.save()
 ctx.beginPath();ctx.rect(x-cap,base-cap,span+2*cap,cap);ctx.clip()
 ctx.beginPath()
 pens.forEach((pen,i)=>{
   for(const path of glyphs[text[i]].slice(1))trace(ctx,path,x+pen*cap+half,base-cap+half,cap-2*half)
 })
 ctx.lineWidth=2*half;ctx.lineCap='square';ctx.lineJoin='miter';ctx.miterLimit=1.9
 ctx.stroke()
 ctx.restore()
 return span
}

// Three sizes on every face: 20 mm readings, 13 mm units, 9 mm legends.
function paint(ctx,tint,r,W,H,mm){
 const d=dials[r.name],from=d.from||0,n=(d.to-from)/d.step
 const big=mm(20),small=mm(13),note=mm(9)
 const off=r.mode==='OFF'
 const live=r.mode==='FULL'||+r.value>d.full?amber:tint
 const tail=width(String(d.to),note)/2+mm(2.7)+width(d.unit,note)
 const ink=(colour,alpha)=>{ctx.fillStyle=ctx.strokeStyle=colour;ctx.globalAlpha=alpha}

 function title(x,base){
   ink(grey,.78)
   if(r.name!=='H2O'){word(ctx,r.name,x,base,note,0,.24);return}
   x+=word(ctx,'H',x,base,note)+.13*note
   x+=word(ctx,'2',x,base+Math.round(.2*note),Math.round(.7*note))+.13*note
   word(ctx,'O',x,base,note)
 }
 function state(x,base,align){
   ink(off?grey:live,off?.9:1)
   return word(ctx,r.mode,x,base,big,align)
 }
 function quantity(x,base,align=0){
   const figures=width(r.value,big),gap=mm(4.5),span=figures+gap+width(r.unit,small)
   x-=align*span
   ink(live,1);word(ctx,r.value,x,base,big)
   ink(grey,.85);word(ctx,r.unit,x+figures+gap,base,small)
   return span
 }
 // Graduations fall on whole pixels. The bar stands on the axis, its bright edge
 // or the lit pointer is the reading, and an amber line is the limit. OFF dims
 // the scale alone. The name and the word stay readable.
 function scale(x,axis,pitch){
   const at=v=>x+Math.round((v-from)/d.step*pitch),foot=axis+mm(17),lamp=off?.5:1
   const fine=Math.max(1,mm(.7)),bold=Math.max(1,mm(1.3)),lane=mm(3),rise=mm(2)
   ink(grey,.5*lamp);ctx.fillRect(x,axis,n*pitch+bold,fine)
   for(let i=0;i<=n;i++){
     const v=from+i*d.step,mark=!(v%d.mark)
     ink(grey,(mark?.66:.4)*lamp)
     ctx.fillRect(x+i*pitch,axis+fine,mark?bold:fine,mm(mark?5:v%d.mid?2.6:3.8)-fine)
     if(mark)word(ctx,String(v),x+i*pitch+bold/2,foot,note,.5)
   }
   word(ctx,d.unit,x+n*pitch+bold/2+tail-width(d.unit,note),foot,note)
   if(d.limit){ink(amber,.85*lamp);ctx.fillRect(at(d.limit),axis-lane-rise,bold,lane+rise)}
   if(!from){
     ink(grey,.1*lamp);ctx.fillRect(x,axis-lane,n*pitch+bold,lane)
     if(r.value){
       const end=at(Math.min(+r.value,d.to))
       // Half lit while the heater is held or a portion is only selected.
       ink(live,r.mode==='HOLD'||d.stops&&r.mode!=='POUR'?.3:.62)
       ctx.fillRect(x,axis-lane,end-x,lane)
       if(!d.stops){ink(live,1);ctx.fillRect(end,axis-lane-rise,bold,lane+rise)}
     }
   }
   for(const stop in d.stops){
     const on=stop===r.value,u=at(+stop)+bold/2,tip=axis-(from?0:lane)-mm(1),top=tip-mm(4.4)
     ink(on?live:grey,on?1:.45*lamp)
     ctx.beginPath();ctx.moveTo(u,tip);ctx.lineTo(u-mm(2.6),top);ctx.lineTo(u+mm(2.6),top);ctx.fill()
   }
 }

 if(d.under){
   // The full-width scale has a whole-pixel pitch, which settles the margins.
   const pitch=Math.floor((W-2*mm(d.under)-tail)/n),edge=Math.round((W-n*pitch-tail)/2)
   const heater=r.name==='MICROWAVE'
   const base=Math.round((H-mm(heater?84:53))/2)+mm(heater?40:20)
   title(edge,heater?base-mm(31):base)
   if(heater)state(edge,base)
   else if(off)state(W-edge,base,1)
   if(r.value){
     if(heater){ink(grey,.78);word(ctx,'REMAINING',W-edge,base-mm(31),note,1,.24)}
     quantity(W-edge,base,1)
   }
   scale(edge,base+mm(heater?27:16),pitch)
 }else{
   // Reading at the left, scale at the right, on one baseline. The name goes
   // above the reading, or ahead of it on a face too shallow for two lines.
   const left=mm(16),end=W-left-tail,pitch=Math.floor((end-.39*W)/n)
   const deep=H>mm(55),block=mm(deep?36:20),base=Math.round((H-block)/2)+block
   title(left,deep?base-mm(27):base)
   let x=deep?left:mm(72)
   if(r.mode&&r.mode!=='POUR')x+=state(x,base)+mm(11)
   if(r.value)x+=quantity(x,base)+mm(11)
   const minor=r.mode==='POUR'?r.mode:d.stops?.[r.value]
   if(minor){ink(live,1);word(ctx,minor,x,base,small)}
   scale(Math.round(end)-n*pitch,base-mm(17),pitch)
 }
}

// Call once per changed text, after the dark fill. Paints only inside the
// label's own rows and leaves the context as it was found.
export function drawAppliance(ctx,label,text,os){
 const W=ctx.canvas.width,H=label.lines,k=W/label.w/1000,mm=v=>Math.round(v*k)
 const r=reading(label,text)
 ctx.save()
 ctx.beginPath();ctx.rect(0,label.row,W,H);ctx.clip()
 ctx.translate(0,label.row)
 if(r)paint(ctx,label.tint,r,W,H,mm)
 else{
   ctx.fillStyle=label.tint;ctx.textAlign='center';ctx.textBaseline='middle'
   ctx.font='600 '+Math.min(mm(28),Math.round(H*.6))+'px "DIN Alternate",Bahnschrift,"Roboto Condensed",sans-serif'
   ctx.fillText(text,W/2,H/2,W-2*mm(16))
 }
 ctx.restore()
}
