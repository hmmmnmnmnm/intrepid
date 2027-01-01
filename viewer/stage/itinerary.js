import {glass, text, cool, line, dim, white, green, amber, tau} from './lcd.js'

export function plate(c,title,tag,w=1024,h=576,inset=27){
  const p=glass(c)
  p.frame(w,h)
  p.grid(36,96,w-58,h-164,42)
  p.box('#162e39',inset,17,w-2*inset,48)
  p.box(amber,inset,17,6,48)
  p.mark(white,27,inset+22,41,title,w-2*inset-192)
  p.mark(cool,23,w-inset-18,41,tag,174,'right',true)
  p.box(line,inset,h-60,w-inset*2,2)
  return p
}
// The captain’s table and the port bulkhead share the same survey chart.
// Keep the route inside the common area of the two glass sizes.
export function surveyRoute(c,leg){
  const {path,mark,circle}=plate(c,'SURVEY RUN',leg?.linked?'N   /   CHART':'INTREPID   /   07',1024,576,72)
  // The same six stops as the navigation chart. Schematic, no distances.
  let seed=731
  const rand=()=>((seed=1664525*seed+1013904223>>>0)/4294967296)
  for(let n=0;n<710;n++)circle(n%6?line:text,0,22+rand()*980,78+rand()*425,.5+rand()**3*1.32)
  c.save()
  c.translate(460,294);c.rotate(-.22)
  for(let j=0;j<6;j++){
    c.beginPath();c.ellipse(0,0,104+j*81,53+21*j,0,0,tau)
    c.lineWidth=j===2?2:1.5;c.strokeStyle=j===2?line:dim;c.stroke()
  }
  const halo=c.createRadialGradient(0,0,1,0,0,86)
  halo.addColorStop(0,'#ffefbe');halo.addColorStop(.10,'#f6b052')
  halo.addColorStop(.28,'#c878356b');halo.addColorStop(1,'#a9602200')
  circle(halo,0,0,0,86)
  path(amber,1.5,-61,0,61,0);path(amber,1.5,0,-37,0,37)
  c.restore()
  const nodes=[
    [149,308,21,'CALDERA','#df8461'],[273,156,40,'PELAGOS','#e6ac6f'],
    [505,122,19,'VESPER','#cf8150'],[720,169,17,'NACRE','#c9dadc'],
    [857,311,28,'RINGS','#72bfc6'],[577,415,29,'EARTH','#519ac6']
  ]
  for(let i=1;i<nodes.length;i++){
    const [a,b]=nodes[i-1],[x,y]=nodes[i]
    path('#402f21',7,a,b,x,y);path(amber,2.8,a,b,x,y)
    c.save();c.translate((x+a)*.5,(y+b)*.5);c.rotate(Math.atan2(y-b,x-a))
    path(amber,0,-6,-7,8,0,-6,7);c.restore()
  }
  nodes.forEach(([x,y,r,name,color],i)=>{
    circle('#06131d',0,x,y,r+5);circle(line,1.6,x,y,r+8)
    const g=c.createRadialGradient(x-r*.47,y-r*.48,0,x,y,r)
    g.addColorStop(0,'#e3dfc4');g.addColorStop(.36,color);g.addColorStop(.94,'#0b2031');g.addColorStop(1,color)
    circle(g,0,x,y,r)
    if(i===4){
      c.beginPath();c.ellipse(x,y,56,10,-.28,0,Math.PI)
      c.strokeStyle=cool;c.lineWidth=5;c.stroke()
    }
    // A white-green ring denotes the present location, amber brackets
    // an assigned jump. Never imply that the next leg is cleared.
    if(leg?.from===name)circle(green,6,x,y,r+12)
    if(leg?.to===name){
      const d=r+15
      for(const a of [-1,1])for(const b of [-1,1])
        path(amber,5,x+a*d,y+b*(d-16),x+a*d,y+b*d,x+a*(d-16),y+b*d)
    }
    const labelX=x+(i===1?32:i===3?-34:0)
    mark(white,25,labelX,y+r+33,name,138,'center')
  })
  if(leg){
    mark(green,26,79,543,(leg.crossing?'FROM   /   ':'HERE   /   ')+leg.from,390)
    mark(leg.to?amber:text,26,943,543,leg.to?'TO   /   '+leg.to:'LOCAL FLIGHT',420,'right')
  }else{
    mark(text,23,79,543,'TRANSFER SEQUENCE',316)
    mark(amber,25,943,543,'06  /  MERIDIAN STATION',355,'right')
  }
}
