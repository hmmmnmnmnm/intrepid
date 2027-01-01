// Flight-deck centre instruments. Coordinates here are relative to the
// middle of the straight part of the glass. The shoulders begin at ±330.
import {design, hullCentre, nozzleStation, nozzleOffset, nozzleWidth} from './stations.js'
import {white, cool, amber, green, red, text, line, dim, black, degree, tau, limit, bearing, percent} from './lcd.js'

const {sin,cos,PI}=Math
function cursor({path},x,y,ink,size=12){
  path(black,0,x-size,y,x,y-size,x+size,y,x,y+size)
  path(ink,3.5,x-size,y,x,y-size,x+size,y,x,y+size,x-size,y)
}
function rose({c,box,circle},r,angle=0){
  circle(line,2,0,0,r)
  c.save();c.rotate(-angle*degree)
  for(let i=0;i<72;i++){
    const major=i%6===0
    box(major?text:line,major?-2:-1,-r-3,major?4:2,major?15:7)
    c.rotate(tau/72)
  }
  c.restore()
}

// Draw from the same bow, stations, bays, torch exits and struts as the
// model. Plan orientation is bow-up on the pad, bow-left on the bus mimic.
export function airframe(p,r,scale,across=false,showBus=across){
  const {c,path,box,circle}=p
  c.save()
  if(across)c.rotate(-PI/2)
  c.scale(scale,scale);c.translate(0,-hullCentre)
  const fore=-design.bow.projection
  for(const s of [1,-1]){
    c.save();c.scale(s,1)
    const outline=design.hullHalfWidths
    const edge=[design.bow.faceWidth/2,fore]
    for(const [z,w] of outline)edge.push(w,z)
    const end=edge.at(-1)
    path('#133342',0,0,fore,...edge,0,end)
    path('#25566a',0,8.1,40,21.5,65.4,20.9,69,15,74,10.8,61)
    path('#1d4657',0,3,7,6.5,30,9.2,43,10,57,6.2,49)
    path(line,.26,1.4,4,5.2,32,7.6,44,10,54,20.1,64.8)
    // Wing ribs, the intake run, folded vanes and cargo lanes.
    path('#447184',.32,11,46.5,12,49,20.4,64.2,21.4,65,21.1,69.6,16.2,74.1)
    for(let j=0;j<5;j++){
      const z=56+j*2.4
      path('#173f50',.38,12.9,z,15.8+j*1.23,z+1.9)
    }
    path('#47768b',.35,15.4,61,17.8,68.3,17.1,71.2)
    path(cool,.46,0,fore,...edge,0,end)
    path('#071622',0,1.7,9,4.7,29,6,33,6,49,8.4,61,8.4,77,4.2,83,0,83,0,9)
    path(line,.27,1.7,9,4.7,29,6,33,6,49,8.4,61,8.4,77,4.2,83)
    for(const z of design.stations.slice(1,11))box(line,.1,z,Math.min(5,z*.15),.22)
    for(const bay of design.missionBays){
      box('#2f5970',.25,bay.station-2.58,3.02,5.16)
      box(line,.55,bay.station-2.36,2.4,.33)
      box('#153343',.25,bay.station-.15,3.02,.3)
    }
    path(line,.35,5.65,59,7.45,61,7.45,75,5.65,77,5.65,59)
    for(const z of design.freight.side.stations)box(line,5.65,z,1.8,.29)
    path(text,.43,4.7,70,6.4,77,6.9,77,5.35,67)
    box(dim,.1,77,4,4)
    for(let i=0;i<4;i++)box(line,.2,77.2+i,3.9,.29)
    // The two linear exhausts sit outside the cargo spine.
    const x=nozzleOffset, w=nozzleWidth/2, z=nozzleStation
    const throat=[x-w,59,x-1.35,54,x+1.3,54,x+w,59,x+w,z,x-w,z,x-w,59]
    path(black,0,...throat);path(text,.29,...throat)
    box('#2e5260',x-w+.6,60,w*2-1.2,z-61)
    for(let i=0;i<5;i++)box(dim,x-w,61+i*3.4,w*2,.47)
    const hot=r.breach&&s<0
    const ink=hot?red:r.thrust>0?amber:cool
    box(ink,x-w,z-.5,w*2,.92)
    if(r.thrust>0)box(p.fade(0,z,0,z+6,ink,'#7da1b000'),x-w+.2,z+.9,w*2-.4,5)
    if(showBus){
      path(hot?red:cool,.51,0,44,3,44,3,52,8.6,52,x,57,x,z-3)
      for(let j=0;j<3;j++)box(hot?red:'#6baac1',x-.88,62+3.4*j,1.76,.68)
      circle(black,0,3,52,2.25);circle(hot?red:green,.48,3,52,1.95)
      circle(hot?red:green,0,3,52,.87)
      path(text,.27,0,34,3.4,34,3.4,37.5,0,37.5)
    }
    c.restore()
  }
  path(showBus?cool:line,.4,0,5,0,showBus?52:77)
  if(r.mode==='land'&&!across){
    for(const [x,z] of design.landingGear){
      const gear=x?design.mainGear:design.noseGear
      const a=gear.halfPad,b=gear.halfLength
      circle(black,0,x,z,5.15);circle(green,.5,x,z,4.76)
      box(green,x-a,z-b,a*2,b*2)
    }
  }
  c.restore()
}

export function systemsPlot(p,r){
  const {mark,path,circle,box}=p
  airframe(p,r,6.14,true)
  for(const s of [-1,1]){
    const fault=s<0&&r.breach, ink=fault?red:cool
    const y=s*133
    path(ink,2,63,s*15,22,y,-63,y)
    circle(ink,0,63,s*15,4)
    mark(ink,21,-74,y-13,s<0?'P  /  01':'S  /  02',129,'right')
    mark(white,26,-74,y+15,(r.watts/2).toFixed(1)+' GW',136,'right')
    const x=(nozzleStation-hullCentre)*6.14
    path(ink,2,x,s*nozzleOffset*6.14,x+48,y,345,y)
    box(ink,340,y-3,6,6)
    mark(ink,18,344,y+s*20,fault?'FEED  /  FAULT':r.thrust>0&&!r.skim?'DRIVE':'IDLE',100,'right',true)
  }
}

// Oblique wire globe in the model viewer. It is an inertial reference
// sphere, not a simulated altimeter or a claim about measured geography.
function globe(p,heading){
  const {c,path,circle,fade}=p
  const radius=124
  rose(p,156,heading)
  c.save();c.rotate(-.37)
  c.beginPath();c.ellipse(0,0,247,72,0,PI,tau)
  c.strokeStyle='#996b41';c.lineWidth=3;c.stroke()
  const sea=c.createRadialGradient(-58,-71,12,0,0,radius)
  sea?.addColorStop(0,'#305f74');sea?.addColorStop(.75,'#173d51');sea?.addColorStop(1,'#305f76')
  circle(sea||dim,0,0,0,radius)
  for(let i=-5;i<=5;i++){
    const a=i*PI/12
    const lat=[],lon=[]
    for(let j=-24;j<=24;j++){
      const t=j*PI/48
      lat.push(radius*cos(a)*sin(t),radius*sin(a))
      lon.push(radius*sin(a)*cos(t),radius*sin(t))
    }
    path(i?line:text,i?1.3:2,...lat)
    path(i?line:text,i?1.3:2,...lon)
  }
  circle(fade(-110,-80,98,42,'#0e202600','#06152530','#030d19ed'),0,0,0,radius)
  circle(cool,2.3,0,0,radius)
  circle('#83bfca55',7,0,0,radius+3,PI,tau-.58)
  // Inclination trace and north/south nodes on the reference sphere.
  c.save()
  c.rotate(1.18)
  c.beginPath();c.ellipse(0,0,radius*1.11,radius*.53,0,0,PI)
  c.strokeStyle=cool;c.lineWidth=2;c.stroke()
  circle(white,0,-radius*1.11,0,4.7);circle(cool,1.7,-radius*1.11,0,9)
  c.restore()
  for(let i=0;i<35;i++){
    const a=i*PI/34
    path(amber,2.3,247*cos(a),72*sin(a),255*cos(a),79*sin(a))
  }
  c.beginPath();c.ellipse(0,0,247,72,0,0,PI)
  c.strokeStyle=amber;c.lineWidth=4;c.stroke()
  const t=(heading+42)*degree
  cursor(p,247*cos(t),72*sin(t),amber,14)
  c.restore()
}

function jumpPlot(p,r){
  const {c,circle,mark,path}=p
  const u=r.progress
  const ink=r.watts>0?cool:red
  for(let i=0;i<23;i++){
    const a=(i/23+r.time*.13)%1,q=a*a
    c.beginPath();c.ellipse(0,0,80+318*q,51+148*q,0,0,tau)
    c.strokeStyle=i%4?dim:line;c.lineWidth=1+q*2;c.stroke()
  }
  for(let i=0;i<20;i++){
    const a=tau*i/20
    path(i%5?line:ink,1.7,111*cos(a),80*sin(a),357*cos(a),179*sin(a))
  }
  circle(black,0,0,0,115);rose(p,122)
  if(u!=null)circle(amber,6,0,0,102,-PI/2,tau*(u-.25))
  mark(text,21,0,-42,'FIELD',146,'center')
  mark(white,54,0,0,r.speed+' c',174,'center')
  mark(ink,23,0,43,u!=null?percent(u)+'%':'STABLE',146,'center')
}

function approach(p,r){
  const {path,mark,circle}=p
  const scoop=r.mode==='skim'
  const ink=r.lock>=1?green:cool
  for(let i=1;i<=3;i++)circle(i===1?ink:line,i===1?3.5:1.2,0,0,i*50)
  for(const s of [1,-1]){
    path(text,2,16*s,0,149*s,0)
    path(text,2,0,16*s,0,149*s)
    path(cool,3,s*144,-62,s*144,-98,s*108,-98)
    path(cool,3,s*144,62,s*144,98,s*108,98)
  }
  // A ship symbol for docking/landing, a moving target for the scoop.
  const [x,y]=r.offset, k=50/Math.max(1,Math.hypot(x,y)/2.65)
  if(scoop)cursor(p,k*x,k*y,amber,14)
  else {
    path(amber,4,k*x-17,k*y+12,k*x,k*y-15,k*x+17,k*y+12,k*x,k*y+5,k*x-17,k*y+12)
    if(r.lock>0)circle(green,5,0,0,56,-PI/2,tau*(r.lock-.25))
  }
  mark(text,18,0,-172,scoop?'STREAM':r.surface?'FWD':'UP',115,'center')
  mark(ink,18,0,173,r.phase.toUpperCase(),168,'center')
}

function traffic(p,r){
  const {c,box,path,circle}=p
  for(let i=1;i<4;i++)circle(dim,1.5,0,0,40*i)
  rose(p,157,r.heading)
  for(let i=0;i<8;i++){
    const a=PI*i/4
    path(i%2?dim:line,1.5,30*cos(a),30*sin(a),142*cos(a),142*sin(a))
  }
  // A slow sweep gives the pilot a scan cadence without animated clutter
  // on the whole glass. Draw the selected contact over surrounding debris.
  c.save()
  c.rotate(r.time*tau/9)
  for(let i=0;i<14;i++){
    c.globalAlpha=.012+i*.013
    path(cool,0,0,0,-8,-143,0,-144)
    c.rotate(.053)
  }
  c.globalAlpha=1;path(cool,1.8,0,-25,0,-144)
  c.restore()
  for(const m of r.contacts){
    const {x,y}=m
    const ink=m.hostile?red:m.selected?amber:m.scanned?green:m.rock?line:cool
    if(m.selected){
      path(ink,2,0,0,x,y)
      cursor(p,x,y,ink,11)
    }else if(m.rock)box(ink,x-3,y-3,6,6)
    else circle(ink,2.5,x,y,5)
    // Contacts on the same bearing can sit above or below the bow plane.
    if(Math.abs(m.elevation)>6)path(ink,2,x+9,y,x+9,y-limit(m.elevation,-25,25))
  }
  path(black,0,-13,14,0,-19,13,14,0,9)
  path(white,3,-13,14,0,-19,13,14,0,9,-13,14)
}

export function commandPlot(p,r){
  const {circle,mark,path}=p
  if(r.mode==='jump')return jumpPlot(p,r)
  if(r.mode==='land'||r.mode==='dock'){
    rose(p,165)
    airframe(p,r,3.34)
    const dock=r.mode==='dock'
    for(const s of [1,-1]){
      if(dock)path(green,5,s*8,-157,s*34,-157,s*34,-139)
      path(line,2,s*157,0,s*120,0)
    }
    circle(green,3,0,0,177,-.29,.29)
    circle(green,3,0,0,177,PI-.29,PI+.29)
  }else if(r.offset)approach(p,r)
  else if(r.contacts)traffic(p,r)
  else globe(p,r.heading)
  const fixed=r.mode==='land'||r.mode==='dock'
  const left=r.skim?'AIR SPD':r.offset?'CLOSING':'SPEED'
  const v=r.offset&&!r.skim?r.closing:r.speed
  const big=Math.abs(v)>=1000
  const value=(big?v/1000:v).toFixed(big?2:Math.abs(v)<50?1:0)
  const wing=r.contacts||fixed||r.offset?248:290
  mark(text,22,-wing,-73,left,141,'center',true)
  mark(white,48,-wing,-25,value,145,'center')
  mark(cool,20,-wing,17,big?'KM/S':'M/S',116,'center')
  const low=r.fuel<=.2
  mark(text,22,wing,-73,'TORCH',130,'center',true)
  mark(low?amber:white,48,wing,-25,percent(r.fuel),125,'center')
  mark(low?amber:cool,20,wing,17,'FUEL %',121,'center')
  if(r.contacts){
    mark(cool,17,0,178,'RNG   '+r.scope,140,'center')
    mark(text,17,0,-178,bearing(r.heading)+'°',82,'center')
  }
  for(const s of [-1,1]){
    const x=s*wing, val=s<0?r.thrust:r.fuel
    const caption=r.skim?'SCOOP':'THRUST'
    if(s<0)mark(text,17,x,92,caption+'  '+percent(r.thrust)+'%',132,'center',true)
    else path(amber,2,x-34,70,x-34,77)
    for(let i=0;i<14;i++)p.box(i<Math.round(14*limit(val))?(s>0&&low?amber:cool):line,x-57+i*8.3,51,5.4,16)
  }
}

// The sky rolls around the airframe reference, with the pitch scale riding
// on the horizon. Positive pitch lowers the zero line. No heading at a pole.
export function horizon(p,r){
  if(r.mode==='jump')return jumpPlot(p,r)
  const {c,path,box,mark,fade}=p
  const pitch=r.pitch, roll=-r.bank*degree
  p.window(-291,-141,582,290)
  c.rotate(roll)
  const h=limit(pitch*6.3,-370,370)
  box(fade(0,h-200,0,h,'#09192a','#133951','#25637c'),-372,-780,744,h+780)
  box(fade(0,h,0,h+202,'#554432','#30261f','#151b20'),-372,h,744,780-h)
  // Pitch lines recede towards the zero datum. An illuminated comb at
  // the bottom distinguishes the ground half even when rolled inverted.
  for(const s of [-1,1]){
    for(let i=1;i<=9;i++){
      path('#ab835833',1.6,s*i*18,h+1,s*i*82,h+292)
    }
  }
  for(const v of [13,31,57,96,150,230,343])path('#ab83583a',1.4,-368,h+v,368,h+v)
  path(white,3,-370,h,370,h)
  for(let t=Math.floor(pitch/5)*5-45;t<=pitch+45;t+=5){
    if(t===0||Math.abs(t)>90)continue
    const y=(pitch-t)*6.3,w=t%10?49:64
    for(const side of [-1,1]){
      const x=w*side
      if(t<0)c.setLineDash([10,5])
      path(white,2,x,y,24*side,y)
      c.setLineDash([])
      if(!(t%10)){
        path(white,2,x,y,x,y+Math.sign(t)*8)
        mark(white,18,x+side*24,y,Math.abs(t),32,'center')
      }
    }
  }
  c.restore()
  c.save()
  for(let i=-6;i<=6;i++){
    const a=i*10*degree
    const q=i%3?161:155
    path(i?text:white,i%3?2.3:4,q*sin(a),-.79*q*cos(a),168*sin(a),-133*cos(a))
  }
  const ax=150*sin(roll),ay=-117*cos(roll)
  c.translate(ax,ay);c.rotate(roll)
  path(black,0,-10,-7,10,-7,0,11)
  path(amber,0,-8,-6,8,-6,0,8)
  c.restore()
  // Fixed wings with a dark keyline survive both halves of the horizon.
  for(const s of [-1,1])for(const [ink,width] of [[black,12],[amber,6]]){
    path(ink,width,s*158,0,s*70,0,s*51,20,s*28,0,s*14,0)
  }
  box(black,-8,-8,16,16);box(amber,-5,-5,10,10)
  // A target below the nose moves down the glass. Aft fixes are called
  // out on the wing instead of projecting through the pilot's head.
  const fix=r.director
  if(fix&&!fix.aft){
    const k=Math.max(1,Math.abs(fix.x)/209,Math.abs(fix.y)/124)
    cursor(p,fix.x/k,fix.y/k,green,12)
  }
  for(const s of [-1,1]){
    const x=s*283, v=s<0?r.speed:pitch
    const step=s<0?(r.speed>=1000?100:10):5
    box('#071521de',s<0?-291:228,-141,63,290)
    for(let i=-4;i<=4;i++){
      const value=(Math.round(v/step)+i)*step,y=(v-value)*35/step
      if(Math.abs(y)>134||Math.abs(y)<26||s<0&&value<0||s>0&&Math.abs(value)>90)continue
      path(text,2,s*228,y,s*238,y)
      if(!(value%(step*2)))mark(text,17,s*262,y,value,41,'center',true)
    }
    path(cool,0,x+s*17,-22,x-s*61,-22,x-s*74,0,x-s*61,22,x+s*17,22)
    mark(black,26,s*254,0,s<0?Math.round(v):v.toFixed(1),71,'center')
  }
  if(r.heading!=null){
    const h=r.heading
    for(let v=Math.round(h/5)*5-35;v<=h+35;v+=5){
      const x=(v-h)*8
      if(Math.abs(x)<54||Math.abs(x)>270)continue
      const major=v%10===0
      box(major?text:line,x-1,-153,2,major?10:6)
      if(major)mark(text,19,x,-171,bearing(v),45,'center')
    }
  }
  path('#b8d8dc',0,-43,-191,43,-191,43,-153,8,-153,0,-145,-8,-153,-43,-153)
  mark(black,29,0,-173,bearing(r.heading),65,'center')
  mark(cool,18,-285,172,'M/S',80)
  mark(white,23,0,171,'BANK   '+r.bank.toFixed(1)+'°',181,'center')
  mark(cool,18,285,172,'PITCH',87,'right')
}
