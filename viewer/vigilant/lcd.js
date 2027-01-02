export function drawService(c,id,r,stroke){
  // 960 × 388 px, columns at x = 36, 300, 600 and 924.
  // Warm grey is fixed nomenclature, phosphor is a live reading, sand is any state other than Clear.
  const grey='#a9a193',rule='#7a7265',phosphor='#a6dcb6';
  const font=z=>{c.font=`500 ${z}px "Helvetica Neue",Arial,sans-serif`}; // equal-width figures keep readouts steady
  const width=s=>c.measureText(s).width;
  const rect=(color,x,y,w,h)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
  const text=(s,x,y,z,color,align='left',max=888)=>{ // shrinks to fit max, never truncates
    s??='—';font(z);font(z*Math.min(1,max/width(s)));
    c.fillStyle=color;c.textAlign=align;c.fillText(s,x,y);
  };
  c.save();c.globalAlpha=1;c.textBaseline='alphabetic';
  // The lit active area never reaches the black of its mask. The bezel laps the outer 2 mm.
  rect('#0d0c0a',0,0,960,388);rect('#1b1914',16,16,928,356);rect('#4a453c',36,212,888,2);
  text(id,36,78,60,'#e2dacb','left',524);
  [['Supply',r.supply],['Return',r.back],['Available',`${r.available??'—'} of ${r.total??'—'}`]].forEach(([k,v],i)=>{
    text(k,600,78+50*i,32,grey);
    text(v,924,78+50*i,36,phosphor,'right',304-width(k));
  });
  // State: one line, else the most even two-line break, scaled to fit its column.
  font(44);
  const state=String(r.state||'—'),words=state.split(/\s+/),longest=a=>Math.max(...a.map(width));
  const lines=width(state)<=524?[state]:words.map((_,k)=>[words.slice(0,k).join(' '),words.slice(k).join(' ')])
    .sort((a,b)=>longest(a)-longest(b))[0].filter(Boolean);
  const size=44*Math.min(1,524/longest(lines));
  lines.forEach((s,i)=>text(s,36,128+50*i,size,state==='Clear'?phosphor:'#e8cc98'));
  // Travel: both rules share zero, numerals and scale (6 px per mm, 1 mm graduations). d is the tick direction.
  const travel=(name,mm,end,y,d)=>{
    const x=300.5+6*mm;
    rect(rule,299,y-1.5,6*end+3,3);
    for(let i=0;i<=end;i++)i%10?rect(rule,300+6*i,y,1,d*(i%5?7.5:12.5)):rect(grey,299+6*i,y,3,d*18.5);
    rect(phosphor,299,y-2.5,x-299,5);rect(phosphor,x-1.5,y,3,d*18.5);
    c.beginPath();c.moveTo(x,y-d*1.5);c.lineTo(x-8,y-d*22.5);c.lineTo(x+8,y-d*22.5);c.fill();
    text(name,36,y+13.5,32,grey,'left',240);
    text(mm.toFixed(1),858,y+13.5,44,phosphor,'right');text('mm',924,y+13.5,32,grey,'right');
  };
  travel('Cover drop',70*Math.min(1,stroke),70,262.5,1);
  travel('Link withdrawal',50*Math.max(0,stroke-1),50,334.5,-1);
  for(let i=0;i<=70;i+=10)text(i,300.5+6*i,308,26,grey,'center');
  c.restore();
}
