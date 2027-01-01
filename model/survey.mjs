// Original vector instrument for the command bulkhead. Rasterise with librsvg at 3072 x 768.
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {design} from '../viewer/stage/stations.js';
import {watch} from '../viewer/stage/watch.js';
const {jump,torch}=design.systems;
const reference=watch({environment:'earth'});
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const file=fileURLToPath(new URL('assets/lcd.track',import.meta.url));
let seed=19871;
const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
const {sin,cos,PI,hypot}=Math, tau=PI*2;
const a='#4b7b91',b='#b9dde2',c='#68c1d4',p='#e9a764',q='#203e4f',w='#d9e9ef',g='#77cfbe';
let s=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3072 768" width="3072" height="768">
<defs><radialGradient id="air" cx=".57" cy=".55" r=".542"><stop offset="0" stop-color="#04101c"/><stop offset=".86" stop-color="#10364c"/><stop offset=".972" stop-color="#216688"/><stop offset="1" stop-color="#56a0bf"/></radialGradient>
<linearGradient id="shade" x1=".45" x2="1"><stop offset="0" stop-color="#061624" stop-opacity="0"/><stop offset=".9" stop-color="#030d17" stop-opacity=".89"/></linearGradient>
<radialGradient id="sky"><stop stop-color="#0c2234"/><stop offset="1" stop-color="#030d16"/></radialGradient></defs>
<rect width="3072" height="768" fill="url(#sky)"/>`;
const line=(x,y,u,v,f=c,d=2)=>s+=`<path d="M${x} ${y} L${u} ${v}" fill="none" stroke="${f}" stroke-width="${d}"/>`;
const path=(pts,col=a,d=1.7,dash='')=>s+=`<path d="M${pts.map(v=>v.map(x=>x.toFixed(2)).join(' ')).join('L')}" fill="none" stroke="${col}" stroke-width="${d}" stroke-dasharray="${dash||'none'}"/>`;
const box=(x,y,u,v,f,stroke='none',t=2)=>s+=`<rect x="${x}" y="${y}" width="${u}" height="${v}" fill="${f}" stroke="${stroke}" stroke-width="${t}"/>`;
const dot=(x,y,r,col,fill='none',t=1.6)=>s+=`<circle cx="${x}" cy="${y}" r="${r}" stroke="${col}" stroke-width="${t}" fill="${fill}"/>`;
const text=(x,y,str,col=c,size=20,spacing=2,weight=600)=>s+=`<text x="${x}" y="${y}" font-family="Liberation Sans,sans-serif" fill="${col}" font-size="${size}" font-weight="${weight}" letter-spacing="${spacing}">${str}</text>`;
const seq=(n,fn)=>Array.from({length:n},(_,i)=>fn(i/n,i));
const plus=(x,y,l,col=c,d=2)=>{line(x-l,y,x+l,y,col,d);line(x,y-l,x,y+l,col,d)};
for(let i=0;i<1024;i++){
 let x=425+2222*rand(),y=66+rand()*617;
 dot(x,y,rand()*1.52,[a,q,'#407b93'][i%3],a,.3);
}
for(let i=0;i<27;i++)for(let j=0;j<9;j++)plus(494+i*80,76+j*78,3.6,'#38617a',1.4);
const x=969,y=375,r=226;
for(let k=1;k<6;k++)dot(x,y,r+43*k,k==2?a:q);
for(let i=0;i<144;i++){let v=i*tau/144,dx=cos(v),dy=sin(v);line(x+dx*312,y+dy*312,x+dx*(i%6?319:330),y+dy*(i%6?319:330),i%6?a:c,2)}
dot(x,y,r+4,c,'none',3); dot(x,y,r,'#449abc','url(#air)');
function proj(t,l){
 const u=cos(l)*sin(t),v=sin(l),j=cos(l)*cos(t);
 const f=v*.96+j*.28;
 return [x+r*(u*.9511-f*.309),y+r*(u*.309+f*.9511),j*.96-v*.28]
}
for(let il=0;il<23;il++){
 const l=il*PI/24-PI*.46;
 let points=seq(221,t=>proj(t*2*PI-PI,l)).filter(v=>v[2]>0).map(p=>p.slice(0,2));
 if(points.length)path(points,il%3?'#205373':'#4780a1',il%3?1.46:1.96)
}
for(let it=-12;it<=12;it++){
 const t=it*PI/18;
 let points=seq(181,l=>proj(t,l*PI-PI*.5)).filter(v=>v[2]>0).map(p=>p.slice(0,2));
 if(points.length)path(points,it%3?'#22516c':'#417d9c')
}
for(let i=0;i<6500;i++){
 let t=(rand()-.5)*PI,l=(rand()-.5)*PI*.92;
 let h=sin(t*6.78+sin(10*l))+cos(12*l-3*t)+sin(14*t+6*l)+.43*sin(23*l+16*t)+.5*rand();
 let [u,v,j]=proj(t,l);
 if(j>0&&h>.85)box(u,v,rand()*3+1.4,1.7+rand()*2.7,h>1.68?'#68a4b7':'#327293')
}
dot(x,y,r,'#486885','url(#shade)');
for(let i=0;i<3;i++){
 const offset=[0.89,-.293,-.362][i],sw=[306,478,607][i],sh=[117,127,249][i];
 function route(t){let u=sw*cos(t*tau),v=sh*sin(t*tau);return [x+u*cos(offset)-v*sin(offset),y+u*sin(offset)+v*cos(offset)]}
 path(seq(350,t=>route(t)),[a,p,b][i],i==1?3:1.8,i==1?'':'11 8');
 let [u,v]=route([.118,.003,.628][i]);
 dot(u,v,13,i==1?p:w,'#102735',3);
 plus(u,v,17,i==1?p:c);
 path([[u+12,v-12],[u+76,v-76],[u+194,v-76]],i==1?p:a,2.5);
 text(u+91,v-88,['SURVEY  B','SC–07','PERIAPSIS'][i],i==1?p:b,19);
}
// This is an orbital reference card, visible even with the bridge dark.
// Earth is the calibration orbit. The survey arc shows order, not scale.
for(let j=0;j<6;j++){
 const arr=seq(320,t=>[2076+cos(t*tau)*(108+j*91),392+sin(t*tau)*(52+32*j)-cos(t*tau)*87]);
 path([...arr,arr[0]],j===2?'#437285':'#244356',j===2?2.1:1.8,j===2?'':'10 8');
}
const nodes=[
 [1616,381,'CALDERA','#cb8964',24],[1808,218,'PELAGOS','#dbad73',42],
 [2100,149,'VESPER','#d07b54',22],[2364,221,'NACRE','#d9d4c3',19],
 [2488,402,'RINGS','#7fbcc8',34],[2162,569,'EARTH','#4ba2c8',29]
];
dot(2076,392,24,p,'#d8a64b');dot(2076,392,35,p);dot(2076,392,53,q);
plus(2076,392,71,p,2.5);
for(let i=1;i<nodes.length;i++){
 const [u,v]=nodes[i-1],[x,y]=nodes[i];
 line(u,v,x,y,'#201d1b',9);line(u,v,x,y,p,3.5);
 const angle=Math.atan2(y-v,x-u),cx=(x+u)/2,cy=(y+v)/2;
 const barb=a=>[cx-17*cos(a),cy-17*sin(a)];
 path([barb(angle-.73),[cx,cy],barb(angle+.73)],p,4);
}
for(const [i,[u,v,label,fill,r]] of nodes.entries()){
 dot(u,v,r+9,c,'#081724',2.4);
 s+='<defs><radialGradient id="body'+i+'" cx=".32" cy=".31" r=".72"><stop offset="0" stop-color="#d7dbce"/><stop offset=".36" stop-color="'+fill+'"/><stop offset=".91" stop-color="#0a1b2b"/><stop offset="1" stop-color="'+fill+'"/></radialGradient></defs>';
 dot(u,v,r,fill,'url(#body'+i+')',1);
 if(i===4)path(seq(112,t=>[u+69*cos(t*tau),v+10*sin(t*tau)-19*cos(t*tau)]),b,4.1);
 const x=u-(i===1?53:87),y=v+r+49;
 box(x-4,y-27,192,35,'#081724');
 text(x,y,'0'+(i+1),p,21,1);
 text(x+39,y,label,w,24,1);
}
for(const o of [0,2650]){
 box(o,0,422,768,'#061321');line(o==0?422:o,63,o==0?422:o,696,a);
 const left=o===0,x=o+39;
 const data=left?[['ALTITUDE',reference.value.split(' ')[0],'KM'],['ORBITAL RATE',(reference.speed/1000).toFixed(2),'KM/S'],['INCLINATION','42.1','DEG']]:
   [['JUMP RATING',jump.ratingC,'c'],['FIELD DRAW',jump.drawGW,'GW'],['TORCH LIMIT',torch.sustainedG,'G']];
 for(const [i,[name,val,unit]] of data.entries()){
  const y=124+144*i;
  text(x,y,name,b,24,2);text(x,y+75,val,w,74,1,700);text(x+255,y+72,unit,left?c:p,29,1);
  line(x,y+96,x+340,y+96,q,2);
  for(let j=0;j<36;j++)box(x+j*9.6,y+96,2,j%5?4:10,a);
 }
 text(x,565,left?'LONG RANGE  /  RF':'TIDAL CHECKS',b,21);
 if(left){
  for(let i=0;i<84;i++){let h=rand()**3*47+4;line(x+i*4,645,x+i*4,645-h,i===33?p:a,2.4)}
 }else{
  box(x,587,339,58,'#112736',a);
  text(x+16,625,jump.cutoff.checks.join('   /   ').toUpperCase(),b,20,1,600)
 }
}
for(const y of [0,697]){
 box(0,y,3072,71,'#071829');line(0,y?y:69,3072,y?y:69,a,2);
 for(let i=0;i<7;i++)box(37+i*13,y+23,7,23,i<4?c:a);
}
text(152,45,'EARTH    /    REF',w,25,2);
text(753,45,'01      LOW ORBIT     /     NADIR',c,26,2);
text(1871,45,'02      SURVEY SEQUENCE',b,26,2);
text(2690,45,'DRIVE LIMITS',g,24);dot(3010,36,8,g,g);
text(153,742,'SC–07   /   INTREPID',c,22);text(538,742,'EARTH     /     CALIBRATION ORBIT',b,20);
text(1865,742,'ROUTE     /     NOT TO SCALE',p,20);text(2690,742,'REFERENCE   07',b,21);
s+='</svg>';
const png=execFileSync('rsvg-convert',[],{input:s,maxBuffer:4*1024**2});
if(process.argv.includes('--check')){
 if(!readFileSync(file+'.png').equals(png))throw Error('Stale orbital reference chart');
}else{
 if(!existsSync(file+'.svg')||s!==readFileSync(file+'.svg','utf8'))writeFileSync(file+'.svg',s);
 if(!existsSync(file+'.png')||!readFileSync(file+'.png').equals(png))writeFileSync(file+'.png',png);
}
