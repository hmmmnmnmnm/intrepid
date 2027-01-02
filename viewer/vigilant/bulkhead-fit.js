import {BufferAttribute,DataTexture,LinearFilter,LinearMipmapLinearFilter} from 'three'

// The blank sheet faces of the ship's internal panelling carry one common
// stamping schedule. Key it to the actual joined face islands so cutaways,
// shadows, picks and the travel of both sliding leaves keep the GLB surface.
//
// Every die is drawn near a millimetre a texel for the sheet it fits, so a
// fixing head stays about 9 mm across on a liner, a leaf, a post or a sole.
// Square and wide wall sheets each come as a plain liner and as an access
// sheet, and deck plates with or without a lid, so a compartment chooses its
// own mix. The deckhead has a die of its own. The attribute, the one biased
// fetch and the four channels are as they were. Only the table is longer.
const sheetW=4096,sheetH=2048
const soleA=[0,0,1024,1024],soleB=[0,1024,1024,1024],
      coverA=[1024,0,1024,1024],coverB=[1024,1024,1024,1024],
      wideA=[2048,0,1024,640],wideB=[2048,640,1024,640],overhead=[2048,1280,1024,768],
      leaf=[3072,0,512,1696],post=[3584,0,512,1056],returnAir=[3584,1056,512,640],kick=[3072,1696,1024,352]

const plates=[soleA,soleB,coverA,coverB,wideA,wideB,overhead,leaf,post,returnAir,kick]
const TAU=Math.PI*2

// Running mean over 2r+1 texels along the rows, then down the columns.
function soften(a,w,h,r,t){
  const k=1/(2*r+1)
  for(const [from,to,count,length,step,line] of [[a,t,h,w,1,w],[t,a,w,h,w,1]])for(let j=0;j<count;j++){
    const o=j*line,last=length-1
    let sum=0
    for(let i=-r;i<=r;i++)sum+=from[o+Math.min(last,Math.max(0,i))*step]
    for(let i=0;i<length;i++){
      to[o+i*step]=sum*k
      sum+=from[o+Math.min(last,i+r+1)*step]-from[o+Math.max(0,i-r)*step]
    }
  }
  return a
}

// The same marks on every load. Wear is part of the die, not of the session.
function generator(seed){
  let a=seed
  return ()=>{
    a=a+0x6d2b79f5|0
    let t=Math.imul(a^a>>>15,1|a)
    t=t+Math.imul(t^t>>>7,61|t)^t
    return ((t^t>>>14)>>>0)/4294967296
  }
}

// R stores die depth, G the ratio of paint to substrate, B the finish.
// Derive two tangent slopes at bake time, then upload just one RGBA texture.
export function pressBulkheads(canvas=document.createElement('canvas'),compact=globalThis.matchMedia?.('(pointer: coarse)').matches){
  const scale=compact?.75:1
  const c=canvas.getContext('2d',{willReadFrequently:true})
  const random=generator(0x56494731)
  const ink=(depth,paint=128,metal=0)=>'rgb('+Math.round(depth)+','+Math.round(paint)+','+Math.round(metal)+')'
  // A formed edge wears the same paint as the sheet. It shows by its radius
  // and the shade at its foot. Nothing is drawn pale or rubbed to metal
  // unless a boot, a hand or a driver reaches it.
  const reveal=ink(29,22),edge=ink(182,134),lip=ink(171,134),well=ink(89,75,22)
  function box(x,y,w,h,r,style){
    c.beginPath();c.roundRect(x,y,w,h,Math.max(0,r));c.fillStyle=style;c.fill()
  }
  function dot(x,y,r,style){
    c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle=style;c.fill()
  }
  // One outline drawn further in at each step gives a pressing its profile.
  // A corner is a press radius or a 45 degree cut, each cut its own length.
  const round=(x,y,w,h,r)=>d=>{c.beginPath();c.roundRect(x+d,y+d,w-2*d,h-2*d,Math.max(0,r-d))}
  const cham=(x,y,w,h,cuts)=>d=>{
    const [a,b,e,f]=cuts.map(k=>Math.max(0,k-.586*d)),l=x+d,t=y+d,r=x+w-d,u=y+h-d
    c.beginPath()
    c.moveTo(l+a,t);c.lineTo(r-b,t);c.lineTo(r,t+b);c.lineTo(r,u-e)
    c.lineTo(r-e,u);c.lineTo(l+f,u);c.lineTo(l,u-f);c.lineTo(l,t+a);c.closePath()
  }
  // The lower sheet laps the upper along a joint that steps down once.
  const lap=(l,r,b,y0,x0,jog)=>d=>{
    c.beginPath();c.moveTo(l,y0+d);c.lineTo(x0,y0+d);c.lineTo(x0+jog,y0+jog+d);c.lineTo(r,y0+jog+d)
    c.lineTo(r,b);c.lineTo(l,b);c.closePath()
  }
  function form(path,...steps){
    for(const [d,style] of steps){path(d);c.fillStyle=style;c.fill()}
  }
  // A rolled lip, a wall and a floor a few millimetres down.
  const sunk=(paint=104,deep=86)=>[[-2,ink(145,134)],[0,ink(105,paint)],[5,ink(deep-1,paint)],[10,ink(deep,paint)]]
  const tray=paint=>[[-2,ink(146,paint+4)],[0,ink(124,paint+2)],[5,ink(116,paint)]]
  const proud=(paint,high)=>[[-2,ink(116,112)],[0,ink(high-12,paint)],[4,ink(high,paint)]]
  // A loose plate in its own opening: a shadow gap all round and a broken edge.
  function lid(path,level=138,paint=136){
    form(path,[0,ink(34,24)],[3.5,ink(level+10,paint)],[6,ink(level,paint)])
  }
  // Flush machine screws with a drive recess, 9 mm across on a metre of sheet.
  function screw(x,y,r=4.4){
    dot(x,y,r+1.8,ink(107,103,10));dot(x,y,r+.5,reveal)
    dot(x,y,r-.4,ink(135,175,187));dot(x,y,r-1.3,ink(117,142,175))
    dot(x,y,r*.38,ink(57,43,66))
  }
  // Quarter-turns hold what comes off. No two slots are left at one angle.
  function turn(x,y,r=5.4){
    dot(x,y,r+2.2,ink(105,101,8));dot(x,y,r+.6,reveal)
    dot(x,y,r-.3,ink(137,172,182));dot(x,y,r-1.4,ink(121,146,172))
    c.save();c.translate(x,y);c.rotate((x*.37+y*.23)%3.14)
    box(1.4-r,-1,2*r-2.8,2,1,ink(54,42,64));c.restore()
  }
  // A 5 mm dome under the paint.
  function rivet(x,y,base=128,paint=128){
    dot(x,y,3.4,ink(base-8,paint-10));dot(x,y,2.5,ink(base+20,paint+2));dot(x,y,1.3,ink(base+28,paint+6))
  }
  // A bead pressed out of the sheet, or into it, with a full round crown.
  function bead(x,y,w,h,base,rise,paint){
    const r=Math.min(w,h)/2
    box(x,y,w,h,r,ink(base+rise*.5,paint))
    box(x+2.5,y+2.5,w-5,h-5,r-2.5,ink(base+rise*.85,paint))
    box(x+5,y+5,w-10,h-10,r-5,ink(base+rise,paint))
  }
  function slot(x,y,w,h,base=128){
    box(x-1.5,y-1.5,w+3,h+3,h/2+1.5,ink(base-12,108));box(x,y,w,h,h/2,ink(30,20))
  }
  // Punched sound sheet. At range the holes merge into a darker, duller field.
  function perf(x,y,w,h,pitch,r){
    c.beginPath()
    for(let j=0,v=y;v<=y+h;j++,v+=pitch*.866)for(let u=x+(j%2)*pitch/2;u<=x+w;u+=pitch){c.moveTo(u+r,v);c.arc(u,v,r,0,TAU)}
    c.fillStyle=ink(64,44);c.fill()
  }
  function pull(x,y,w,h,base=128){
    box(x-2,y-2,w+4,h+4,h/2+2,ink(base+8,124));box(x,y,w,h,h/2,ink(50,38))
    box(x+7,y+h/2-2,w-14,4,2,ink(118,150,150))
  }
  function hinge(x,y,w,h){
    const along=h>w
    box(x-1.5,y-1.5,w+3,h+3,4,ink(110,104));box(x,y,w,h,3,ink(158,140,76))
    for(const t of [1/3,2/3])along?box(x,y+h*t-1,w,2,0,ink(74,62,20)):box(x+w*t-1,y,2,h,0,ink(74,62,20))
  }
  // A stamped data plate. Two engraved rules, no lettering to read backwards
  // on the sheets that face the other way.
  function tag(x,y,w,h){
    box(x-1.5,y-1.5,w+3,h+3,3,ink(116,106));box(x,y,w,h,2,ink(140,166,150))
    box(x+9,y+h*.34,w-18,1.4,0,ink(132,120,120));box(x+9,y+h*.64,(w-18)*.55,1.4,0,ink(132,120,120))
    dot(x+4.5,y+h/2,1.5,ink(120,110,90));dot(x+w-4.5,y+h/2,1.5,ink(120,110,90))
  }
  function seam(x,y,w,h,r,inner){
    box(x-3,y-3,w+6,h+6,r+3,ink(121,113))
    box(x,y,w,h,r,edge)
    box(x+2,y+2,w-4,h-4,r-2,reveal)
    box(x+6,y+6,w-12,h-12,r-6,lip)
    box(x+9,y+9,w-18,h-18,r-9,inner)
  }
  function vent(x,y,w,n){
    const h=n*14+44
    seam(x,y,w,h,15,ink(101,119,51))
    for(const u of [x+20,x+w-20])for(const v of [y+20,y+h-20])screw(u,v,3.4)
    for(let j=0;j<n;j++){
      const v=y+24+j*14
      box(x+37,v,w-74,9,4,ink(23,12))
      box(x+38,v+8,w-76,2,1,ink(163,154,35))
      box(x+38,v,w-76,2,1,ink(53,35))
    }
    box(x+w*.5-5,y+20,10,h-40,2,ink(114,115,40))
  }
  function flange(w,h,rows,fix=screw){
    box(0,0,w,h,0,ink(132))
    box(9,9,w-18,h-18,9,ink(81,58,10))
    box(13,13,w-26,h-26,7,ink(149,146,108))
    box(16,16,w-32,h-32,7,ink(110,116,108))
    box(22,22,w-44,h-44,7,edge)
    box(25,25,w-50,h-50,6,ink(128))
    // Fixings run down both side flanges, inside the border that keeps its scale.
    for(const x of [46,w-46])for(const y of rows)fix(x,y)
  }

  // Marks in the paint alone. Depth and metal pass through untouched.
  const dim=g=>'rgb(255,'+Math.round(g)+',255)',lift=g=>'rgb(0,'+Math.round(g)+',0)'
  function mark(mode,style,draw){
    c.save();c.globalCompositeOperation=mode;c.fillStyle=c.strokeStyle=style;draw();c.restore()
  }
  const tri=(x,y,s,dir=1)=>{c.beginPath();c.moveTo(x-s,y);c.lineTo(x+s,y);c.lineTo(x,y+dir*1.5*s);c.closePath();c.fill()}
  // Tone on tone hazard ticks. They show on a pale coat and on a dark one.
  function chevrons(x,y,w,h,step=14){
    c.save();c.beginPath();c.rect(x,y,w,h);c.clip()
    for(let pass=0;pass<2;pass++){
      c.globalCompositeOperation=pass?'lighter':'multiply'
      c.fillStyle=pass?lift(24):dim(150)
      c.beginPath()
      for(let u=x-h+pass*step/2;u<x+w;u+=step){
        c.moveTo(u,y+h);c.lineTo(u+h,y);c.lineTo(u+h+step/2,y);c.lineTo(u+step/2,y+h);c.closePath()
      }
      c.fill()
    }
    c.restore()
  }
  // Dirt that has settled one way across a band.
  function shade(x,y,w,h,from,to,across=false){
    const g=across?c.createLinearGradient(x,0,x+w,0):c.createLinearGradient(0,y,0,y+h)
    g.addColorStop(0,dim(from));g.addColorStop(1,dim(to))
    mark('multiply',g,()=>c.fillRect(x,y,w,h))
  }
  function smudge(x,y,rx,ry,g){
    c.save();c.translate(x,y);c.scale(rx,ry);c.globalCompositeOperation='multiply'
    const grad=c.createRadialGradient(0,0,0,0,0,1)
    grad.addColorStop(0,dim(g));grad.addColorStop(1,dim(255))
    c.fillStyle=grad;c.beginPath();c.arc(0,0,1,0,TAU);c.fill();c.restore()
  }
  // Positive g rubs the paint pale. Negative leaves the dark drag of a heel.
  function scuffs(x,y,w,h,n,long,lean,g){
    c.save();c.beginPath();c.rect(x,y,w,h);c.clip();c.lineCap='round'
    c.globalCompositeOperation=g>0?'lighter':'multiply'
    for(let k=0;k<n;k++){
      const u=x+random()*w,v=y+random()*h,l=long*(.25+random()),a=lean+(random()-.5)*.5
      c.strokeStyle=g>0?lift(g*(.4+.6*random())):dim(255+g*(.4+.6*random()))
      c.lineWidth=.8+2.4*random()
      c.beginPath();c.moveTo(u,v);c.lineTo(u+l*Math.cos(a),v+l*Math.sin(a));c.stroke()
    }
    c.restore()
  }
  // Paint knocked through to the metal in flakes of a few millimetres.
  function chips(x,y,w,h,n,size){
    mark('lighter','rgb(0,24,170)',()=>{
      for(let k=0;k<n;k++){
        const u=x+random()*w,v=y+random()*h,s=size*(.5+random())
        c.beginPath()
        for(let q=0;q<6;q++){
          const a=q*TAU/6+random(),r=s*(.45+.55*random())
          q?c.lineTo(u+r*Math.cos(a),v+r*Math.sin(a)):c.moveTo(u+r*Math.cos(a),v+r*Math.sin(a))
        }
        c.closePath();c.fill()
      }
    })
  }

  // Deck plates. The outer track is continuous around each real tile.
  function deckPlate(w,h){
    const insert=cham(80,68,w-160,h-136,[64,64,64,64])
    flange(w,h,[46,h-46])
    // A bolted tread insert with its corners cut. Each web takes a hold-down.
    form(insert,[-3,ink(121,113)],[0,edge],[2,reveal],[6,lip],[9,ink(112,115)],[20,ink(113,95)])
    for(const x of [101,w-101])for(const y of [89,h-89])screw(x,y,5)
    for(const x of [48,w-48]){
      for(const y of [245,h-245])screw(x,y)
      box(x-10,h/2-145,20,290,6,ink(96,71))
      box(x-7,h/2-142,14,284,5,ink(102,125,116))
      for(let i=-10;i<=10;i++)box(x-6,h/2+12*i,12,4,1,ink(55,46))
    }
    mark('multiply',dim(168),()=>{for(let k=-1;k<=1;k++)c.fillRect(w/2-2+26*k,34,4,k?12:18)})
    // Grit packs against the lip where no boot scrubs it. The lip and the
    // plain margins lose paint to the boots that cross them.
    c.save();insert(20);c.clip()
    shade(100,88,w-200,34,224,255);shade(100,h-122,w-200,34,255,224)
    shade(100,88,34,h-176,224,255,true);shade(w-134,88,34,h-176,255,224,true)
    c.restore()
    chips(86,70,w-172,7,16,1.5);chips(86,h-77,w-172,7,16,1.5)
    chips(81,150,7,h-300,12,1.5);chips(w-88,150,7,h-300,12,1.5)
    scuffs(28,110,48,h-220,9,48,Math.PI/2,12);scuffs(w-76,110,48,h-220,9,48,Math.PI/2,12)
  }
  function plateA(w,h){
    deckPlate(w,h)
    // Three drains low on one side and a sounding plug high on the other.
    for(let k=0;k<3;k++)slot(136,h-182+17*k,74,7,113)
    form(cham(w-214,150,58,58,[9,9,9,9]),[-2,ink(100,86)],[0,ink(38,26)],[3,ink(124,152,150)],[6,ink(118,140,150)])
    box(w-203,177,36,4,2,ink(58,48,60))
  }
  function plateB(w,h){
    deckPlate(w,h)
    // A lifting lid over the services below, hinged on its far edge with two
    // flush rings near. The cut corner says which way round it goes back.
    lid(cham(356,300,440,330,[14,14,48,14]),120,104)
    for(const x of [430,570,710])hinge(x,293,40,13)
    for(const x of [424,636])pull(x,578,92,22,120)
    for(const [x,y] of [[381,326],[771,326],[381,604],[744,598]])screw(x,y,3.8)
    chevrons(374,360,16,210)
    chips(360,622,300,8,12,1.6)
  }
  // Liner sheet for the crew spaces. One pressed field with a corner cut, a
  // doubler behind a joggled joint and three beads to stop it drumming. The
  // middle stays plain for whatever the yard hangs on it.
  function linerSquare(w,h){
    const l=86,t=84,r=w-86,b=h-84,y0=b-300,x0=l+470,jog=64
    flange(w,h,[46,279,512,745,978])
    form(cham(l,t,r-l,b-t,[14,104,14,14]),...sunk(106))
    c.beginPath();c.moveTo(r-14,t+14);c.lineTo(r-72,t+14);c.lineTo(r-14,t+72);c.closePath()
    c.fillStyle=ink(104,112);c.fill()
    screw(r-32,t+32,3.8)
    form(lap(l+10,r-10,b-10,y0,x0,jog),[-3.5,ink(44,32)],[0,ink(98,112)])
    for(let x=l+40;x<x0-20;x+=58)rivet(x,y0+15,98,112)
    for(let x=x0+jog+34;x<r-24;x+=58)rivet(x,y0+jog+15,98,112)
    for(const y of [b-188,b-142,b-96])bead(150,y,w-300,20,98,32,114)
    tag(l+40,t+40,84,26)
    for(let k=0;k<3;k++)slot(r-98,t+150+16*k,46,7,86)
    mark('multiply',dim(160),()=>tri(r-75,t+126,6))
    shade(l+10,b-210,r-l-20,200,255,240)
    scuffs(l+20,b-250,r-l-40,230,9,70,0,9)
  }
  // Access sheet. A hinged hatch on quarter-turns, a cable chase down one
  // side and a return louvre below.
  function accessSquare(w,h){
    flange(w,h,[46,279,512,745,978],turn)
    form(round(92,96,94,564,8),...proud(122,156))
    for(let y=126;y<650;y+=72)for(const x of [105,173])rivet(x,y,156,122)
    tag(113,367,52,22)
    lid(cham(230,92,w-316,568,[84,16,16,16]))
    form(cham(274,136,w-404,480,[60,10,10,10]),...tray(134))
    form(round(w-340,170,176,100,6),[0,ink(104,118)],[3,ink(110,122)])
    perf(w-328,182,152,76,9,1.7)
    for(const y of [476,514,552])bead(312,y,250,18,116,24,134)
    for(const y of [178,354,530])hinge(222,y,16,44)
    for(const [x,y] of [[w-110,116],[w-110,376],[w-110,636],[600,116]])turn(x,y)
    pull(512,628,120,18,138)
    chevrons(286,629,180,16)
    vent(92,700,400,14)
    form(round(530,700,w-616,240,10),...sunk(106,90))
    for(const y of [742,788,834])bead(566,y,w-688,20,90,34,112)
    for(let x=572;x<w-124;x+=54)rivet(x,896,90,106)
    mark('multiply',dim(158),()=>{tri(292,670,7);c.fillRect(314,671,40,3);c.fillRect(314,679,24,3)})
    // A driver slips off a quarter-turn and a thumb finds the pull.
    for(const y of [100,360,620])chips(w-126,y,32,32,5,1.6)
    chips(500,622,150,30,7,1.6)
    for(const x of [300,452,640,806])smudge(x,678,6,24,232)
    smudge(292,820,170,104,238)
  }
  function linerWide(w,h){
    const l=86,t=80,r=w-86,b=h-80,y0=b-218,x0=r-330,jog=48
    flange(w,h,[46,h/2,h-46])
    form(cham(l,t,r-l,b-t,[96,14,14,14]),...sunk(106))
    c.beginPath();c.moveTo(l+14,t+14);c.lineTo(l+58,t+14);c.lineTo(l+14,t+58);c.closePath()
    c.fillStyle=ink(104,112);c.fill()
    screw(l+29,t+29,3.8)
    form(lap(l+10,r-10,b-10,y0,x0,jog),[-3.5,ink(44,32)],[0,ink(98,112)])
    for(let x=l+40;x<x0-20;x+=58)rivet(x,y0+15,98,112)
    for(let x=x0+jog+34;x<r-24;x+=58)rivet(x,y0+jog+15,98,112)
    for(const y of [b-140,b-94,b-48])bead(150,y,w-300,20,98,32,114)
    tag(r-128,t+36,84,26)
    for(let k=0;k<3;k++)slot(r-100,t+84+16*k,46,7,86)
    mark('multiply',dim(160),()=>tri(r-77,t+68,5))
    // A wide sheet is usually the one next to the deck.
    shade(l+10,b-170,r-l-20,160,255,238)
    scuffs(l+20,b-200,r-l-40,180,14,80,0,10)
    scuffs(l+20,b-90,r-l-40,70,5,50,0,-26)
  }
  function accessWide(w,h){
    flange(w,h,[46,h/2,h-46],turn)
    vent(88,92,352,22)
    for(const y of [478,516])bead(100,y,328,20,128,30,124)
    lid(cham(476,88,w-562,330,[16,72,16,16]))
    form(cham(516,128,w-642,250,[10,50,10,10]),...tray(134))
    form(round(540,152,150,202,6),[0,ink(104,118)],[3,ink(110,122)])
    perf(552,164,126,178,9,1.7)
    tag(736,168,90,26)
    pull(732,300,124,18,116)
    chevrons(726,338,140,16)
    for(const [x,y] of [[500,112],[700,112],[w-138,137],[w-110,253],[w-110,394],[700,394],[500,394],[500,253]])turn(x,y)
    form(round(476,456,w-562,92,8),...proud(122,156))
    for(let x=504;x<w-94;x+=68)for(const y of [469,535])rivet(x,y,156,122)
    mark('multiply',dim(158),()=>{c.fillRect(520,499,46,3);c.fillRect(520,507,28,3)})
    chips(486,98,30,30,4,1.6);chips(w-126,238,32,32,5,1.6);chips(720,294,150,30,7,1.6)
    shade(26,h-160,w-52,134,255,240)
    scuffs(30,h-130,w-60,100,16,80,0,10);scuffs(30,h-80,w-60,52,6,50,0,-28)
    smudge(264,268,150,150,238)
  }
  // Deckhead. A punched sound sheet rivetted into the pan and a slot diffuser
  // along one side, with the soot its draught has drawn across the paint.
  function deckhead(w,h){
    flange(w,h,[46,h/2,h-46])
    form(round(84,80,w-168,h-160,16),...sunk(110,94))
    perf(152,142,w-508,h-284,10,1.8)
    for(let y=150;y<h-128;y+=68)for(const x of [126,w-330])rivet(x,y,94,110)
    for(let x=194;x<w-344;x+=72)for(const y of [116,h-116])rivet(x,y,94,110)
    form(round(w-282,124,160,h-248,10),[-2,ink(82,100)],[0,ink(118,118)],[4,ink(126,122)])
    for(let k=0;k<3;k++){
      const x=w-258+44*k
      box(x,150,24,h-300,8,ink(26,14));box(x+19,156,3,h-312,1,ink(150,150,44));box(x+2,156,3,h-312,1,ink(52,34))
    }
    shade(w-318,124,36,h-248,255,230,true)
  }
  // The middle band of each leaf is reserved for the existing hardware. It
  // carries only what hands, shoulders and kit leave there.
  function doorLeaf(w,h){
    flange(w,h,[46,305,525,848,h-425,h-233,h-46])
    form(round(70,96,w-140,476,16),...sunk(104))
    for(const y of [148,190])bead(108,y,w-216,18,86,34,110)
    for(let x=118;x<w-100;x+=55)rivet(x,546,86,104)
    for(const x of [78,w-78])box(x-6,654,12,110,3,well)
    form(round(70,h-585,w-140,378,16),...sunk(104))
    for(const y of [h-324,h-288,h-252])bead(108,y,w-216,18,86,34,110)
    seam(35,h-174,w-70,99,14,ink(98,116,145))
    for(const x of [58,w-58])screw(x,h-125)
    for(let i=0;i<4;i++)box(88,h-153+i*16,w-176,7,3,ink(64,59,39))
    smudge(118,880,64,170,240);smudge(w-118,880,64,170,240)
    scuffs(70,600,w-140,480,12,70,.3,7)
    chips(20,690,7,430,14,1.5);chips(w-27,690,7,430,14,1.5)
    // The kick plate takes every boot that shoulders the leaf.
    scuffs(44,h-168,w-88,86,26,70,0,14);scuffs(44,h-168,w-88,86,8,46,0,-40)
    scuffs(76,h-360,w-152,120,7,60,0,-22)
  }
  function pilaster(w,h){
    flange(w,h,[46,203,h/2,h-203,h-46])
    form(round(63,87,w-126,h-174,14),...sunk(104))
    for(let j=0;j<3;j++)slot(w/2-116,128+j*13,232,6,86)
    // Two long flutes keep a narrow sheet straight and read as an upright.
    for(const x of [168,w-186])bead(x,236,18,h-386,86,-26,98)
    for(let y=252;y<h-156;y+=72)rivet(w/2,y,86,104)
    scuffs(70,h-230,w-140,140,7,50,0,-20)
  }
  function airReturn(w,h){
    flange(w,h,[46,h-46])
    vent(69,h-236,w-138,10)
    // The filter door above comes off by hand.
    lid(round(65,82,w-130,257,10))
    form(round(99,116,w-198,189,8),...tray(134))
    for(const y of [146,186,226])bead(131,y,w-262,18,116,24,134)
    for(const x of [85,w-85])for(const y of [101,320])turn(x,y)
    pull(w/2-50,311,100,18,138)
    mark('multiply',dim(158),()=>{tri(w/2,352,8);c.fillRect(w/2-34,378,68,3)})
    smudge(w/2,h-150,150,80,236)
    chips(72,88,28,28,3,1.5);chips(w-100,306,28,28,3,1.5)
  }
  function skirting(w,h){
    flange(w,h,[46,h-46])
    form(round(103,64,w-206,h-128,12),...sunk(104))
    for(const y of [95,124,153,182,211,240])for(const x of [155,w-475]){
      box(x,y,320,12,6,ink(66,64,20));box(x+4,y+9.5,312,2,1,ink(150,140,30))
    }
    for(const y of [120,232])screw(w/2,y,3.8)
    bead(w/2-9,140,18,72,86,30,110)
    chips(30,h-27,w-60,5,40,1.6)
    scuffs(30,h-110,w-60,84,30,70,0,12);scuffs(30,h-90,w-60,66,9,52,0,-36)
  }

  // Strike each die on its own, so nothing bleeds across a joint in the sheet
  // and the working arrays stay the size of one die.
  const art=[plateA,plateB,linerSquare,accessSquare,linerWide,accessWide,deckhead,doorLeaf,pilaster,airReturn,skirting]
  const wide=Math.round(sheetW*scale),tall=Math.round(sheetH*scale)
  const data=new Uint8ClampedArray(wide*tall*4)
  const tooth=18,gain=1.6*scale
  let grit=0x2545f491
  plates.forEach((sheet,index)=>{
    const [x0,y0,w,h]=sheet.map(v=>Math.round(v*scale)),n=w*h
    canvas.width=w;canvas.height=h
    c.setTransform(scale,0,0,scale,0,0)
    art[index](sheet[2],sheet[3])
    const pixels=c.getImageData(0,0,w,h).data
    const depth=new Float32Array(n),spare=new Float32Array(n)
    // Sprayed sheet has a tooth of two or three millimetres. Seed it under
    // the die. The rounding below leaves a degree or two of it at arm's
    // length, and the mips let it go before it could crawl.
    for(let i=0;i<n;i++){
      grit^=grit<<13;grit^=grit>>>17;grit^=grit<<5
      depth[i]=pixels[4*i]+tooth*((grit>>>0)/2147483648-1)
    }
    // A die leaves a radius, never a cliff one texel wide. Round the depth
    // before taking its slope. Two wider means then shade the foot of each
    // step and the floor of each pan, where the sheet stands in its own light.
    soften(soften(depth,w,h,1,spare),w,h,1,spare)
    const near=soften(depth.slice(),w,h,Math.round(9*scale),spare)
    const far=soften(near.slice(),w,h,Math.round(22*scale),spare)
    for(let j=0,i=0;j<h;j++){
      let p=4*((y0+j)*wide+x0)
      for(let k=0;k<w;k++,i++,p+=4){
        const level=depth[i]
        data[p]=128+(depth[k?i-1:i]-depth[k<w-1?i+1:i])*gain
        data[p+1]=128+(depth[j?i-w:i]-depth[j<h-1?i+w:i])*gain
        data[p+2]=pixels[4*i+1]*Math.min(1.05,Math.max(.46,1-.0055*(near[i]-level)-.0045*(far[i]-level)))
        data[p+3]=pixels[4*i+2]
      }
    }
  })
  canvas.width=canvas.height=1
  const map=new DataTexture(new Uint8Array(data.buffer),wide,tall)
  map.magFilter=LinearFilter
  map.minFilter=LinearMipmapLinearFilter
  map.generateMipmaps=true;map.anisotropy=4;map.needsUpdate=true
  return map
}

// Workshops and service runs are mostly access sheets. Crew spaces are mostly
// plain liner. The count is how many panels in four come off.
const works=new Set(['serviceDeck','bypass','repair','signals'])

// Mesh compression subdivides the old planar faces into irregular triangles
// for baked ambient occlusion. Reassemble by shared vertices, never by
// coincident positions (opposite sides of seals can be millimetres apart).
function project(geometry,stock,gate,system){
  const {position:p,normal}=geometry.attributes
  const index=geometry.index?.array
  if(!index||!normal||p.count<4)return
  const busy=works.has(system)?2:1
  const root=new Int32Array(p.count)
  for(let i=0;i<p.count;i++)root[i]=i
  function parent(i){
    while(root[i]!==i){root[i]=root[root[i]];i=root[i]}
    return i
  }
  for(let j=0;j<index.length;j+=3){
    const a=parent(index[j])
    root[parent(index[j+1])]=a
    root[parent(index[j+2])]=a
  }
  const bounds=new Float32Array(p.count*6),seen=new Uint8Array(p.count)
  for(let i=0;i<p.count;i++){
    const j=parent(i)*6
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    if(!seen[root[i]]){
      seen[root[i]]=1
      bounds[j]=bounds[j+3]=x;bounds[j+1]=bounds[j+4]=y;bounds[j+2]=bounds[j+5]=z
    }else{
      bounds[j]=Math.min(x,bounds[j]);bounds[j+3]=Math.max(x,bounds[j+3])
      bounds[j+1]=Math.min(y,bounds[j+1]);bounds[j+4]=Math.max(y,bounds[j+4])
      bounds[j+2]=Math.min(z,bounds[j+2]);bounds[j+5]=Math.max(z,bounds[j+5])
    }
  }
  const panels=[]
  for(let i=0;i<p.count;i++){
    if(root[i]!==i)continue
    const j=i*6,dx=bounds[j+3]-bounds[j],dy=bounds[j+4]-bounds[j+1],dz=bounds[j+5]-bounds[j+2]
    const axis=dx<.001?0:dz<.001?2:dy<.001?1:-1
    if(axis<0)continue
    const w=axis===0?dz:dx,h=axis===1?dz:dy
    if(w<.32||h<.32||w>1.98||h>2.68)continue
    const u=bounds[j+(axis===0?2:0)],v=bounds[j+(axis===1?2:1)]
    const seed=Math.round(Math.abs(u*851+v*913+bounds[j+axis]*761))
    let sheet
    if(stock==='cot'&&(axis===1||h<.68||w<.62))continue
    if(axis===1){
      if(gate)continue
      if((stock==='floor'||stock==='tile'&&[-2.86,-.31,1.57].some(y=>Math.abs(y-bounds[j+1])<.005))&&normal.getY(i)>.99)sheet=seed%(busy>1?3:5)?soleA:soleB
      else if(stock==='tile'&&normal.getY(i)<-.99)sheet=w<h*.68?post:overhead
    }else if(gate){
      if(h>1.68&&w<.87)sheet=leaf
      else if(h<1.1&&w<.68)sheet=post
    }else if(w>h*2.2)sheet=kick
    else if(h>w*2.9)sheet=leaf
    else if(h>w*1.62)sheet=post
    // A louvre die is half the size, so it goes only on the sheets it fits.
    else if(seed%4===0&&w<=.8&&h<1.55&&w<=1.33*h&&['tile','frame','rib'].includes(stock))sheet=returnAir
    else{
      // The quilt-coloured cabin sheets and the small ones stay plain liner.
      const access=seed%4<busy&&stock!=='cot'&&Math.min(w,h)>=.6
      sheet=w>1.26*h?(access?wideB:wideA):(access?coverB:coverA)
    }
    if(sheet)panels[i]={u,v,w,h,axis,sheet}
  }
  if(!panels.length)return
  const uv=new Uint16Array(p.count*4)
  for(let i=0;i<p.count;i++){
    const s=panels[root[i]]
    if(!s)continue
    const [,,w,h]=s.sheet
    const u=((s.axis===0?p.getZ(i):p.getX(i))-s.u)/s.w
    const v=((s.axis===1?p.getZ(i):p.getY(i))-s.v)/s.h
    // Keep circular screws circular when a stamping is stretched to fit.
    // XY use the full unsigned range. Z indexes the die, W encodes the
    // ratio of the physical sheet aspect to the die aspect.
    uv[i*4]=Math.round(u*65535)
    uv[i*4+1]=Math.round((1-v)*65535)
    uv[i*4+2]=1+plates.indexOf(s.sheet)
    uv[i*4+3]=Math.min(65535,Math.round(10000*(s.w/s.h)*(h/w)))
  }
  geometry.setAttribute('trimUV',new BufferAttribute(uv,4))
  return true
}
const relief=`
  {
    const vec4 schedule[${plates.length}]=vec4[${plates.length}](${plates.map(rect=>'vec4('+rect.join(',')+')').join(',')});
    vec4 stamp=schedule[int(clamp(round(vTrimUV.z),0.,${plates.length-1}.))];
    vec2 origin=stamp.xy,size=stamp.zw;
    vec2 at=vTrimUV.xy;
    vec2 side=step(.5,at);
    vec2 inset=abs(side-at);
    vec2 factor=clamp(vec2(vTrimUV.w,1./max(.01,vTrimUV.w)),1.,2.2);
    vec2 border=vec2(62.)/size;
    vec2 edge=min(inset*factor, border+(inset-border/factor)*(.5-border)/(.5-border/factor));
    vec2 address=(origin+4.+abs(side-edge)*(size-8.))/vec2(${sheetW}.,${sheetH}.);
    vec4 die=texture2D(dieSheet,address,.20);
    if(vTrimUV.z>-.5){
      vec2 slope=(die.rg-vec2(.50196))*1.72;
      vec3 a=abs(normalize(vNormal)*mat3(viewMatrix));
      vec3 U=a.x>.80?vec3(0.,0.,1.):vec3(1.,0.,0.);
      vec3 W=a.y>.80?vec3(0.,0.,-1.):vec3(0.,-1.,0.);
      normal=normalize(normal+mat3(viewMatrix)*(U*slope.x+W*slope.y));
      float openness=min(1.,die.b*3.);
      diffuseColor.rgb=mix(diffuseColor.rgb*die.b*1.992,vec3(.32,.31,.28)*die.b,die.a);
      metalnessFactor=mix(metalnessFactor,.78,die.a);
      roughnessFactor=mix(roughnessFactor,.37,die.a);
      finishShade*=openness;
      finishGloss*=openness;
    }
  }
`

const architecture=new Set(['deck','upper','serviceDeck','bypass','lockers','repair','signals','relief','hotel'])
export function fitBulkheads(hull,spec,map=pressBulkheads()){
  const dies=new Map()
  for(const part of hull.children){
    const tags=spec.groups[part.name]||part.userData
    if(tags.layer!=='inside'||!architecture.has(tags.system)||tags.cartridge||tags.plug||tags.screen)continue
    part.traverse(mesh=>{
      if(!mesh.isMesh)return
      const original=mesh.material
      const stock=/^Deck \| (tile|frame|floor|coat|panel|rib|shell|cot)$/.exec(original.name)?.[1]
      if(!stock||original.map||original.normalMap||original.emissive.getHex()||!project(mesh.geometry,stock,tags.gate,tags.system))return
      if(!dies.has(original)){
        const m=original.clone()
        m.customProgramCacheKey=()=>original.customProgramCacheKey()+'/liner'
        m.onBeforeCompile=(shader,gl)=>{
          original.onBeforeCompile(shader,gl)
          shader.uniforms.dieSheet={value:map}
          shader.vertexShader='attribute vec4 trimUV; varying vec4 vTrimUV;\n'+
            shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvTrimUV=vec4(trimUV.xy/65535.,trimUV.z-1.,trimUV.w/10000.);')
          shader.fragmentShader='uniform sampler2D dieSheet; varying vec4 vTrimUV;\n'+
            shader.fragmentShader.replace('#include <clearcoat_normal_fragment_begin>',relief+'\n#include <clearcoat_normal_fragment_begin>')
        }
        dies.set(original,m)
      }
      mesh.material=dies.get(original)
    })
  }
  return map
}
