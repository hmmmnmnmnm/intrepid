// A slim projected compass uses the next clear leg, including corners.
// The two solution marks are separated only when the target is occluded.
export function paintSuit(c,w,h,s){
  const a=s.shore
  if(!a)return
  const lens=c.createRadialGradient(w/2,h*.47,Math.min(w,h)*.16,w/2,h*.47,Math.hypot(w,h)*.525)
  lens.addColorStop(0,'#050c1200')
  lens.addColorStop(.7,'#0612200c')
  lens.addColorStop(1,'#020a14ad')
  c.fillStyle=lens
  c.fillRect(0,0,w,h)
  const narrow=w<910
  const range=Math.min(162,w*(narrow?.26:.118))
  const y=narrow?h-155:Math.max(36,h*.055)
  const theta=a.yaw*180/Math.PI
  const origin=w/2
  c.save()
  c.translate(origin,y)
  c.shadowColor='#01121b'
  c.shadowBlur=4
  c.lineWidth=1
  const bar=c.createLinearGradient(-range,0,range,0)
  bar.addColorStop(0,'#00122000')
  bar.addColorStop(.22,'#04111bc2')
  bar.addColorStop(.78,'#04111bc2')
  bar.addColorStop(1,'#00122000')
  c.fillStyle=bar
  c.fillRect(-range,-21,range*2,42)
  c.font='bold 11px monospace'
  c.textAlign='center'
  c.textBaseline='middle'
  for(let dir=Math.ceil((theta-60)/5)*5;dir<theta+60;dir+=5){
    const x=(dir-theta)*range/60
    const deg=(dir%360+360)%360
    c.fillStyle='#c3dceb'
    c.globalAlpha=Math.min(.85,Math.max(0,(1-Math.abs(x/range))*3))
    c.fillRect(x,4,1,deg%30===0?10:deg%10===0?6:3)
    if(deg%30===0)c.fillText(['N','E','S','W'][deg/90]||String(deg),x,-6)
  }
  c.globalAlpha=1
  c.fillStyle='#edfaff'
  c.fillRect(-.75,14,1.5,5)
  if(a.next){
    const r=a.turn*3/Math.PI
    const x=Math.max(-1,Math.min(1,r))*range
    c.save()
    c.translate(x,6)
    c.rotate(Math.abs(r)<1?0:Math.sign(r)*Math.PI/2)
    c.beginPath()
    c.moveTo(0,-8)
    c.lineTo(6,5)
    c.lineTo(0,2)
    c.lineTo(-6,5)
    c.closePath()
    c.fillStyle=a.near===a.next?'#9affe0':'#ffc065'
    c.fill()
    c.restore()
    if(!narrow){
      c.fillStyle='#ffdc91'
      c.fillText((a.near===a.next?'IN REACH':Math.ceil(a.distance)+' M'),0,34)
    }
  }
  c.restore()
}
