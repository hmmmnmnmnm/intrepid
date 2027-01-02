// Original dial artwork shared by the flight displays and the round gauges.
// Fixed print is a fine line, a command is an open mark, a measured value is
// solid, and a plan or drill carries an outlined tag or a broken line. None of
// them relies on hue.
import {CanvasTexture,SRGBColorSpace} from 'three'

const pi=Math.PI,tau=2*pi
// Arial and its metric equivalents give every digit the same advance. The
// printed gauge sheet keeps this face. The glass has its own, in draft().
const family='px Arial,Helvetica,sans-serif'
export const ink={
  // The gauge sheet is printed with these four as well. Leave them in step.
  mask:'#010203',rule:'#3d6a78',quiet:'#96b8c3',white:'#f2f5ee',
  // One blue-black, from unlit glass up to the keyline of a solid part.
  glass:'#10181d',well:'#0b1013',faint:'#172329',hair:'#30434b',line:'#586d74',edge:'#839ba4',
  strip:'#0d1b21',local:'#20160f',
  // Print. Then colour, which only ever marks a condition or a fluid.
  legend:'#afbec1',soft:'#d3dad6',brass:'#d0bf9c',ivory:'#e8d8b5',
  live:'#93ddc5',warn:'#ffb568',plan:'#bdcce2',dim:'#596a70',
  carbon:'#e4b384',water:'#97cde3'
}

// Drawing primitives over one 2D context. Text takes an optional width, so a
// long live message shrinks inside its own space and never crosses a neighbour.
export function makePen(ctx){
  const box=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
  function path(points,c,w=2,fill='',dash=null){
    ctx.beginPath()
    for(const [x,y] of points)ctx.lineTo(x,y)
    if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill()}
    if(!c)return
    ctx.strokeStyle=c;ctx.lineWidth=w
    if(dash)ctx.setLineDash(dash)
    ctx.stroke()
    if(dash)ctx.setLineDash([])
  }
  function arc(x,y,r,a,b,c,w=2,fill=''){
    ctx.beginPath();ctx.ellipse(x,y,r,r,0,a,b)
    if(fill){ctx.fillStyle=fill;ctx.fill()}
    if(c){ctx.strokeStyle=c;ctx.lineWidth=w;ctx.stroke()}
  }
  const ring=(x,y,r,c,w=2,fill='')=>arc(x,y,r,0,tau,c,w,fill)
  function measure(s,size){
    ctx.font='600 '+size+family
    return ctx.measureText(String(s)).width
  }
  function text(s,x,y,size=24,c=ink.white,align='left',max=0){
    s=String(s)
    let width=measure(s,size)
    if(max&&width>max){
      size=Math.max(size*.74,size*max/width)
      width=measure(s,size)
    }
    ctx.textBaseline='middle';ctx.textAlign=align;ctx.fillStyle=c
    if(max&&width>max){ctx.fillText(s,x,y,max);return max}
    ctx.fillText(s,x,y)
    return width
  }
  const mid=(s,x,y,size,c,max)=>text(s,x,y,size,c,'center',max)
  const end=(s,x,y,size,c,max)=>text(s,x,y,size,c,'right',max)
  // A figure and its smaller unit stand on one baseline.
  function figure(v,x,y,size,unit='',c=ink.white){
    const w=text(v,x,y,size,c)
    if(!unit)return w
    const small=Math.max(17,size*.44),gap=size*.13
    return w+gap+text(unit,x+w+gap,y+.35*(size-small),small,c)
  }
  const frame=(x,y,w,h,c,line=2,fill='')=>path([[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]],c,line,fill)
  // Outlined tag for a scenario, plan, drill or limit.
  function tag(s,x,y,c=ink.plan,size=15){
    const w=text(s,x+7,y+.5,size,c)+14,h=size*.76
    frame(x,y-h,w,2*h,c,1.7)
    return w
  }
  const caution=(x,y,r,c=ink.warn)=>path([[x,y-r],[x+r*1.08,y+r*.8],[x-r*1.08,y+r*.8]],'',0,c)
  // State marks keep separate outlines for a glance without colour.
  function lamp(x,y,c){
    if(c===ink.warn)caution(x,y,12)
    else if(c===ink.live)box(x-7,y-10,14,20,c)
    else frame(x-6,y-9,12,18,c,2.4)
  }
  // Continuous measured bar. Divisions sit on the edge and leave it unbroken.
  function bar(x,y,w,h,t,c,parts=4){
    box(x,y,w,h,ink.hair)
    if(t>0)box(x,y,w*Math.min(1,t),h,c)
    for(let i=0;i<=parts;i++)box(x+w*i/parts-1,y+h+2,2,i%parts?5:9,ink.rule)
  }
  return {ctx,box,path,arc,ring,measure,text,mid,end,figure,frame,tag,caution,lamp,bar}
}

// Type for the glass. A narrow grotesque, close to the ship's engraved plates,
// carries the legends and the words. Figures use a face whose digits share one
// advance, lighter as they grow. Every family here ships with a platform.
const narrow='"Avenir Next Condensed","Roboto Condensed",sans-serif-condensed,"Bahnschrift SemiCondensed","Arial Narrow",Arial,sans-serif'
const lining='"Helvetica Neue","Segoe UI",Roboto,Arial,sans-serif'
const type={
  title:{font:lining,weight:500,track:.045},
  legend:{font:narrow,weight:600,track:.058},
  strong:{font:narrow,weight:600,track:.035},
  note:{font:narrow,weight:500,track:.014},
  value:{font:lining,weight:500,track:0},
  display:{font:lining,weight:400,track:-.018}
}
// Capitals and figures stand .71 em tall in all of these faces. Half of that
// puts their centre on the authored line, whichever family is installed.
const rise=.355

// Drafting pen. It keeps the shapes above and adds type, rules, scales and the
// double lines of a pipe run. Coordinates stay in face units throughout.
export function draft(ctx){
  const {box,path,arc,ring,frame,caution}=makePen(ctx)
  let sx=1,sy=1
  // Resizing a canvas clears its state, so set this again for every picture.
  function scale(x,y){
    sx=x;sy=y
    ctx.textBaseline='alphabetic';ctx.fontKerning='normal';ctx.textRendering='geometricPrecision'
    ctx.lineCap='butt';ctx.lineJoin='miter';ctx.miterLimit=4
  }
  // Rules land on whole pixels at every density, so a hairline stays a hairline.
  function hline(x,y,w,c=ink.line,t=1){
    if(!(w>0))return
    const h=Math.max(1,Math.round(t*sy))/sy
    box(x,Math.round((y-h/2)*sy)/sy,w,h,c)
  }
  function vline(x,y,h,c=ink.line,t=1){
    if(!(h>0))return
    const w=Math.max(1,Math.round(t*sx))/sx
    box(Math.round((x-w/2)*sx)/sx,y,w,h,c)
  }

  function span(style,s,size){
    const {font,weight,track}=type[style]
    ctx.font=weight+' '+size+'px '+font
    ctx.letterSpacing=track*size+'px'
    return ctx.measureText(s).width
  }
  // Move the sheet rather than the anchor. The last letter's tracking hangs
  // outside a right-hand margin, and the recorded point remains the authored one.
  function write(style,s,x,y,size,c,align,max){
    s=String(s)
    let w=span(style,s,size)
    if(max>0&&w>max){
      size=Math.max(size*.72,size*max/w)
      w=span(style,s,size)
    }
    // Seat the baseline on a whole row of the picture, so the feet of small
    // capitals and figures keep one clean edge at every density. A figure and
    // its unit share a baseline and therefore the same row.
    const track=type[style].track*size,foot=y+size*rise,drop=Math.round(foot*sy)/sy-y
    const hang=align==='right'?track:align==='center'?track/2:0
    ctx.textAlign=align;ctx.fillStyle=c
    ctx.translate(hang,drop)
    if(max>0&&w>max){ctx.fillText(s,x,y,max);w=max}
    else ctx.fillText(s,x,y)
    ctx.translate(-hang,-drop)
    return w-track
  }
  const styled=style=>(s,x,y,size,c=ink.white,align='left',max=0)=>write(style,s,x,y,size,c,align,max)
  const name=styled('title'),cap=styled('legend'),strong=styled('strong'),say=styled('note')
  const value=styled('value'),display=styled('display')
  const num=(s,x,y,size,...rest)=>(size<50?value:display)(s,x,y,size,...rest)
  // A word takes the narrow face. Anything that opens with a figure keeps its column.
  const show=(s,...at)=>(/^[\d.+−-]/.test(s)?num:strong)(s,...at)
  const mid=(s,x,y,size,c,max)=>num(s,x,y,size,c,'center',max)
  const end=(s,x,y,size,c,max)=>num(s,x,y,size,c,'right',max)
  const measure=(s,size,style='value')=>span(style,String(s),size)
  // Figure and unit share a baseline. The unit steps back unless the value is
  // out of limits, when both change together.
  const unitSize=size=>Math.max(13,size*.38)
  function figure(v,x,y,size,unit='',c=ink.white,max=0){
    const w=num(v,x,y,size,c,'left',max)
    if(!unit)return w
    const small=unitSize(size),gap=3+size*.1
    return w+gap+value(unit,x+w+gap,y+rise*(size-small),small,c===ink.white?ink.legend:c)
  }
  function total(v,x,y,size,unit,c=ink.white){
    const small=unitSize(size),gap=3+size*.1
    const u=value(unit,x,y+rise*(size-small),small,c===ink.white?ink.legend:c,'right')
    return u+gap+num(v,x-u-gap,y,size,c,'right')
  }
  // Outlined tag for a scenario, plan, drill or limit.
  function tag(s,x,y,c=ink.plan,size=13){
    const w=cap(s,x+7,y,size,c)+14,h=size*.74
    frame(x,y-h,w,2*h,c,1.1)
    return w
  }
  // State marks keep separate outlines for a glance without colour.
  function lamp(x,y,c){
    if(c===ink.warn)caution(x,y,8.5,c)
    else if(c===ink.live)box(x-3.5,y-8,7,16,c)
    else frame(x-4,y-8,8,16,c,1.3)
  }

  // Dotted leader from a legend to its value. Each dot is a whole pixel
  // square at the working density and the pitch a whole number of them, so
  // the row neither blurs nor beats. It is counted back from the value.
  function lead(a,b,y,c=ink.line){
    if(!(b-a>16))return
    const w=Math.max(1,Math.round(1.1*sx))/sx,h=Math.max(1,Math.round(1.1*sy))/sy
    const v=Math.round((y-h/2)*sy)/sy,pitch=Math.max(2,Math.round(6.1*sx))/sx
    for(let u=Math.round((b-w)*sx)/sx;u>=a;u-=pitch)box(u,v,w,h,c)
  }
  // Scale on one edge. Major, half and unit divisions differ in length and weight.
  // A step of nine has no half, so it is read in thirds: 150 GW to a converter.
  function graticule(x,y,w,major,minor=10,size=9,c=ink.edge){
    hline(x,y,w,ink.line)
    const n=major*minor
    for(let i=0;i<=n;i++){
      const on=i%minor===0,half=2*i%minor===0||minor%3===0&&3*i%minor===0
      vline(x+w*i/n,y,size*(on?1:half?.66:.4),on?c:ink.line)
    }
  }
  // Measured quantity against its full scale. A stop is a limit, never a reading.
  // Without parts it is a plain run, for a column that has no room for a scale.
  function meter(x,y,w,t,c=ink.live,stop=null,parts=10){
    const k=Math.max(0,Math.min(1,t||0))
    box(x,y,w,5,ink.hair)
    if(k)box(x,y,w*k,5,c)
    // Both ends of the full scale stand proud of the run, so an empty or a
    // full one still shows its range. A knife edge marks the reading itself,
    // in white whatever the condition, and keeps within the depth of a stop.
    for(const u of [x,x+w])vline(u,y-2,9,ink.line)
    if(k)vline(x+w*k,y-2.5,10,ink.white,1.3)
    if(parts)for(let i=0;i<=parts;i++){
      const on=2*i%parts===0
      vline(x+w*i/parts,y+7,on?5:3,on?ink.edge:ink.line)
    }
    if(stop==null)return
    vline(x+w*stop,y-3,11,ink.warn,1.6)
    if(parts)path([[x+w*stop-3.5,y+15],[x+w*stop+3.5,y+15],[x+w*stop,y+9]],'',0,ink.warn)
  }

  // Dimension between extension lines, with obliques as on a building plan.
  function across(a,b,y,label,size=12,c=ink.legend){
    for(const u of [a,b]){
      vline(u,y-6,12,ink.edge)
      path([[u-3.2,y+3.2],[u+3.2,y-3.2]],ink.edge,1.2)
    }
    const m=(a+b)/2,w=measure(label,size)/2+5,inside=b-a>2*w+10
    if(inside){hline(a,y,m-w-a,ink.line);hline(m+w,y,b-m-w,ink.line)}
    else hline(a,y,b-a,ink.line)
    num(label,m,inside?y:y-11,size,c,'center')
  }
  function along(s,x,y,angle,size=12,c=ink.legend,style=num){
    ctx.save();ctx.translate(x,y);ctx.rotate(angle)
    style(s,0,0,size,c,'center')
    ctx.restore()
  }
  function upright(x,a,b,label,size=12,c=ink.legend){
    for(const v of [a,b]){
      hline(x-6,v,12,ink.edge)
      path([[x-3.2,v+3.2],[x+3.2,v-3.2]],ink.edge,1.2)
    }
    const m=(a+b)/2,w=measure(label,size)/2+5
    vline(x,a,m-w-a,ink.line);vline(x,m+w,b-m-w,ink.line)
    along(label,x,m,-pi/2,size,c)
  }

  // A run turns on one radius, held to half of its shorter leg.
  function bend(points,r){
    const last=points.length-1
    ctx.beginPath();ctx.moveTo(points[0][0],points[0][1])
    for(let i=1;i<last;i++){
      const [a,b]=points[i],[u,v]=points[i-1],[s,t]=points[i+1]
      ctx.arcTo(a,b,s,t,Math.min(r,Math.hypot(a-u,b-v)/2,Math.hypot(a-s,b-t)/2))
    }
    ctx.lineTo(points[last][0],points[last][1])
  }
  function run(points,c,w=1.4,r=8,dash=null){
    bend(points,r)
    ctx.strokeStyle=c;ctx.lineWidth=w
    if(dash)ctx.setLineDash(dash)
    ctx.stroke()
    if(dash)ctx.setLineDash([])
  }
  // Two passes join every branch of a header before its bore is filled.
  function manifold(runs,w,r=w){
    for(const bore of [false,true])for(const {points,edge,fill} of runs){
      bend(points,r)
      ctx.strokeStyle=bore?fill:edge;ctx.lineWidth=bore?w-2.6:w
      ctx.stroke()
    }
  }
  function hatch(x,y,w,h,step=6,c=ink.line,t=1){
    ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip()
    ctx.beginPath()
    for(let u=x-h;u<x+w;u+=step){ctx.moveTo(u,y+h);ctx.lineTo(u+h,y)}
    ctx.strokeStyle=c;ctx.lineWidth=t;ctx.stroke()
    ctx.restore()
  }
  // Arrowhead at the end of a run. One of dx and dy is zero.
  function arrow(x,y,dx,dy,c=ink.edge,size=8){
    const h=size*.42
    path([[x,y],[x-dx*size-dy*h,y-dy*size-dx*h],[x-dx*size+dy*h,y-dy*size+dx*h]],'',0,c)
  }
  return {ctx,scale,box,path,arc,ring,frame,caution,hline,vline,name,cap,strong,say,value,display,num,show,
    text:num,mid,end,measure,figure,total,tag,lamp,lead,graticule,meter,across,along,upright,bend,run,manifold,hatch,arrow}
}

// Governor detents at equal spacing, as on the throttle. The solid bar is the
// delivered acceleration, cut at each fifth of an interval so it reads against
// the scale. The open mark is the request. Dots between them are the shortfall
// when Mother limits the burn.
export function detents(p,x,y,w,{g,set,run,limit},stops){
  const {box,path,mid}=p,last=stops.length-1,n=5*last
  const at=v=>{
    let i=1
    while(i<last&&v>stops[i])i++
    return x+w*Math.max(0,Math.min(1,(i-1+(v-stops[i-1])/(stops[i]-stops[i-1]))/last))
  }
  const from=at(Number(g)),to=at(set)
  box(x,y-2,w,1,ink.line);box(x,y+13,w,1,ink.line)
  if(limit)for(let u=from+5;u<to-3;u+=7)box(u,y+4.8,2.4,2.4,ink.warn)
  if(from>x)box(x,y,from-x,12,limit?ink.warn:ink.live)
  for(let i=0;i<=n;i++){
    const u=x+w*i/n
    if(i%5)box(u-.6,y,1.2,12,ink.glass)
    box(u-.5,i%5?y+13:y-5,1,i%5?4:25,i%5?ink.line:ink.edge)
  }
  stops.forEach((v,i)=>mid(v,x+w*i/last,y+31,14.5,ink.legend))
  mid('g',x+w+20,y+31,14.5,ink.legend)
  if(run)path([[to-9,y-18],[to+9,y-18],[to,y-4],[to-9,y-18]],ink.ivory,1.7)
}

// Inertial attitude. Draw only the rungs that can show inside the aperture.
// Rungs below the reference plane are broken, as well as on a different ground,
// and their ends always turn towards the horizon.
export function attitude(p,x,y,r,pitch,bank){
  const {ctx,box,path,arc,ring,mid}=p,k=r/26,turn=bank*pi/180
  ctx.save()
  ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.clip()
  ctx.translate(x,y);ctx.rotate(-turn);ctx.translate(0,pitch*k)
  box(-2*r,-220*k,4*r,220*k,'#0b1b23');box(-2*r,0,4*r,220*k,'#15110e')
  box(-2*r,-13*k,4*r,13*k,'#102732');box(-2*r,0,4*r,13*k,'#1e1712')
  box(-2*r,-5*k,4*r,5*k,'#17343f');box(-2*r,0,4*r,5*k,'#2a2018')
  for(let n=Math.ceil((pitch-30)/2.5);n<=(pitch+30)/2.5;n++){
    const t=-2.5*n*k
    if(!n){box(-2*r,-.9,4*r,1.8,ink.live);continue}
    // The ladder ends at the poles and never counts past 90. Zenith is an
    // open ring about a point and nadir a crossed one, so neither can be
    // taken for a rung.
    if(Math.abs(n)>36)continue
    if(Math.abs(n)===36){
      ring(0,t,r*.085,ink.white,1.5)
      if(n>0)ring(0,t,1.7,'',0,ink.white)
      else for(const d of [-1,1])path([[-r*.06,t-d*r*.06],[r*.06,t+d*r*.06]],ink.white,1.5)
      continue
    }
    const major=n%4===0,w=r*(major?.35:n%2?.07:.17),gap=major?r*.11:0
    for(const d of [-1,1]){
      path([[d*gap,t],[d*w,t]],major?ink.white:ink.edge,major?1.5:1.1,'',n<0?[5,3.5]:null)
      if(!major)continue
      path([[d*w,t],[d*w,t+(n>0?5:-5)]],ink.white,1.5)
      mid(Math.abs(2.5*n),d*(w+14),t,13,ink.white)
    }
  }
  ctx.restore()
  ring(x,y,r,ink.edge,1.3);ring(x,y,r+4,ink.hair,1)
  arc(x,y,r+8,-5*pi/6,-pi/6,ink.line,1)
  for(const a of [-60,-45,-30,-20,-10,0,10,20,30,45,60]){
    const s=Math.sin(a*pi/180),c=Math.cos(a*pi/180),major=a%30===0,o=r+(major?19:13)
    path([[x+(r+8)*s,y-(r+8)*c],[x+o*s,y-o*c]],major?ink.soft:ink.edge,major?1.7:1.1)
    if(major&&a)mid(Math.abs(a),x+(r+30)*s,y-(r+30)*c,12.5,ink.legend)
  }
  // The index follows the reference plane. The ship symbol stays with the glass.
  const s=Math.sin(-turn),c=Math.cos(-turn),tip=r+6,base=r-7
  path([[x+tip*s,y-tip*c],[x+base*s+6*c,y-base*c+6*s],[x+base*s-6*c,y-base*c-6*s]],'',0,ink.ivory)
  for(const [tone,w] of [[ink.mask,6.5],[ink.ivory,2.4]]){
    for(const d of [-1,1])path([[x+d*r*.64,y],[x+d*r*.25,y],[x+d*r*.25,y+r*.085]],tone,w)
    ring(x,y,3.2,tone,w)
  }
}

// Six units per degree. The fixed index marks the nose.
export function headingTape(p,x,y,w,heading){
  const {box,path,mid}=p,centre=x+w/2,n=Math.floor(w/12),nose=Math.round(heading)
  box(x,y-1,w,1,ink.edge)
  for(let a=-n;a<=n;a++){
    const angle=((nose+a)%360+360)%360,u=centre+6*a,ten=angle%10===0
    box(u-(ten?.8:.5),y,ten?1.6:1,ten?15:angle%5?5:9,ten?ink.soft:ink.line)
    if(ten)mid(String(angle).padStart(3,'0'),u,y+29,14,ink.legend)
  }
  path([[centre-6,y-14],[centre+6,y-14],[centre,y-3]],'',0,ink.ivory)
  box(centre-.7,y-3,1.4,21,ink.ivory)
}

// Round service gauges. Readings 0 to 100 share one immutable sheet and the
// gauge batch moves only UVs, so the needle and its figure cannot disagree.
// Keep the 11 x 11 cells and both legend strips where that batch samples them.
// Coordinates are for a 704 unit sheet. Phones get 96 pixels across a cell and
// other screens 128, against 64 before. The UVs are fractions of the sheet.
const sweep=2.12
export function gaugeAtlas(){
  if(typeof document==='undefined')return null
  const density=typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches?1.5:2
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=704*density
  const ctx=canvas.getContext('2d'),{box,path,ring,text,mid}=makePen(ctx)
  ctx.setTransform(density,0,0,density,0,0)
  box(0,0,704,704,'#101516')
  for(let n=0;n<=100;n++){
    const x=n%11*64+32,y=Math.floor(n/11)*64+32
    const at=(a,r)=>[x+r*Math.sin(a),y-r*Math.cos(a)]
    // Recessed enamel plate, open scale at the bottom. Only fixed
    // divisions and actual stroke appear here. No implied alarm zones.
    ring(x,y,30.5,'#434949',.65,'#191e1e')
    ring(x,y,29.2,'#070b0c',.95,'#101516')
    ctx.beginPath();ctx.arc(x,y,27.8,-pi/2-sweep,sweep-pi/2)
    ctx.lineWidth=.6;ctx.strokeStyle='#c1bba8';ctx.stroke()
    for(let i=0;i<=20;i++){
      const a=(i/10-1)*sweep,major=i%10===0
      path([at(a,28.6),at(a,major?21.6:i%2?26:24.2)],i%2?'#a69f8d':'#e3dec9',major?1.6:1)
    }
    for(const [i,s] of ['0','50','100'].entries())mid(s,...at((i-1)*sweep,16.4),6.4,ink.quiet)
    const a=(n/50-1)*sweep,s=Math.sin(a),c=Math.cos(a),[u,v]=at(a,-6.5)
    path([at(a,24.6),[u+1.7*c,v+1.7*s],[u-1.7*c,v-1.7*s]],'',0,ink.white)
    ring(x,y,3.3,'#adad9f',.8,ink.mask)
    ring(x,y,1.3,'',0,'#b6ad96')
    mid(n,x,y+16.6,11,ink.white)
    mid('% FS',x,y+25,4.9,ink.quiet)
  }
  // Graphite and water flank the reader at each D1 spine panel.
  const carbon=ink.carbon,water=ink.water,paired=ink.ivory
  path([[158,608],[180,595],[180,621]],'',0,carbon)
  text('GRAPHITE',192,608,32,carbon,'left',190)
  text('WATER',620,608,32,water,'right',130)
  path([[654,608],[632,595],[632,621]],'',0,water)
  // One action turns both B1 handles. The arrows reach towards each hub.
  path([[214,672],[238,658],[238,686]],'',0,paired)
  mid('LINKED',352,672,38,paired,200)
  path([[490,672],[466,658],[466,686]],'',0,paired)
  const atlas=new CanvasTexture(canvas)
  atlas.colorSpace=SRGBColorSpace
  atlas.anisotropy=4
  return atlas
}
