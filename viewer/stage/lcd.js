// Ink is sRGB, before the transmissive cover and the cabin's exposure pass.
// Leave some headroom for the sunlit edge and the warning annunciators.
export const white='#d7dfda', cool='#79b9cb', amber='#eda651', green='#80c2a7', red='#ff6e4e'
export const text='#8ca2ac', line='#3c5865', dim='#203642', black='#050c11'
export const tau=Math.PI*2, degree=Math.PI/180
export const limit=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v))
export const percent=f=>Math.round(100*limit(f))
export const bearing=n=>n==null?'---':String((Math.round(n)+360)%360).padStart(3,'0')
export const signed=(n,f=0)=>{const v=Number(n.toFixed(f));return (v>0?'+':'')+v.toFixed(f)}
export const clock=t=>[t/3600,t/60%60,t%60].map(v=>String(Math.floor(v)).padStart(2,'0')).join(':')

// All drawings have a fixed design space. The same paths are used for the
// supersampled native prints, the glTF fallback and the working instruments.
export function glass(c) {
  const box=(ink,x,y,w,h)=>{c.fillStyle=ink;c.fillRect(x,y,w,h)}
  function mark(ink,size,x,y,value,max=1600,align='left',condensed=false){
    c.font=condensed?'600 '+size+'px Deck,Arial,sans-serif':'700 '+size+'px Flight,Arial,sans-serif'
    c.textAlign=align;c.fillStyle=ink
    c.fillText(String(value),x,y,max)
  }
  function path(ink,width,...p){
    c.beginPath();c.moveTo(p[0],p[1])
    for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1])
    if(width){c.lineWidth=width;c.strokeStyle=ink;c.stroke()}
    else{c.fillStyle=ink;c.fill()}
  }
  function circle(ink,w,x,y,r,start=0,end=tau){
    c.beginPath();c.arc(x,y,r,start,end)
    if(w){c.lineWidth=w;c.strokeStyle=ink;c.stroke()}
    else{c.fillStyle=ink;c.fill()}
  }
  function fade(x,y,u,v,...stops){
    const g=c.createLinearGradient(x,y,u,v)
    for(let i=0;i<stops.length;i++)g?.addColorStop(i/(stops.length-1),stops[i])
    return g||stops[0]
  }
  function scale(x,y,w,f,ink=green,h=9){
    const dx=w*limit(f)
    box(dim,x,y,w,h);if(dx)box(ink,x,y,dx,h)
    for(let i=1;i<10;i++)box(black,x+i*w/10-1,y,2,h)
    if(dx>0&&dx<w)box(white,x+dx-1,y-3,2,h+6)
  }
  function frame(w,h){
    c.textBaseline='middle'
    box(fade(0,0,0,h,'#101e27',black,'#050e14'),0,0,w,h)
    // The edge seal is deliberately dark. In particular, keep white strokes
    // off the very lip of the two swept wings where the texture minifies.
    box('#020608',0,0,w,5);box('#020608',0,h-5,w,5)
    for(const x of [0,w-5])box('#020608',x,0,5,h)
  }
  function window(x,y,w,h) {
    c.save();c.beginPath();c.rect(x,y,w,h);c.clip()
  }
  function grid(x,y,w,h,step){
    for(let u=x;u<=x+w;u+=step)for(let v=y;v<=y+h;v+=step){
      box('#1a303a',u-3,v-.65,6,1.3);box('#1a303a',u-.65,v-3,1.3,6)
    }
  }
  return {c,box,mark,path,circle,fade,scale,frame,window,grid}
}
