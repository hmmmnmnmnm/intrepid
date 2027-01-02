import * as T from 'three'

// How each surface aboard was made, and what has happened to it since.
// A finish is a process (the tool that left the grain), a maker and a list
// of causes that may wear it. Names follow the materials in the GLB, so a
// new export picks up the same schedule. Lengths are metres.
//
// The four makers stay apart at every scale. The yard sprays folded plate
// and castings. Machinists leave bare round metal. Suppliers mould, glaze
// and powder coat. The crew bring cloth, hide and timber.
//
// Quilt and fold are not grain. They are what the cloth was made into and how
// it lies, and the bedding shop in metallurgy.js lays them over a weave.
export const layers={enamel:0,rolled:1,cast:2,woven:3,hide:4,timber:5,tread:6,quilt:7,fold:8}

// relief  steepest common slope of the grain     pitch  width of one tile
// tone    how far the grain colours the surface   stretch  grooved highlight
// film    paint that can chip, -1 for clear sheet  seal  dull elastomer gap
// hand    polish within reach of a hand            dirt  gathers in corners
// value   keeps the painted ship as dark as it was now that paint is dielectric
// plating hull armour laid in strakes and bays    strake, bay  their pitch in metres
// age     weather and service since the yard, none on a legend
const plain={maker:'yard',layer:'enamel',pitch:.3,relief:0,tone:0,stretch:0,scar:0,hand:0,gloss:0,
 film:0,seal:0,value:1,sheen:0,span:.74,mottle:0,dirt:0,flat:0,plating:0,strake:1.7,bay:6.4,age:1}
const processes={
 enamel:{pitch:.128,relief:.11,tone:.065,scar:.31,hand:.68,gloss:.076,film:1,mottle:.055,dirt:.44,metal:0,rough:.46},
 powder:{layer:'cast',pitch:.044,relief:.19,tone:.135,scar:.24,hand:.70,gloss:.084,film:1,mottle:.08,dirt:.6,metal:0,rough:.52},
 armour:{pitch:.62,relief:.05,tone:.03,scar:.35,gloss:.07,film:1,span:.17,mottle:.075,dirt:.3,metal:0,rough:.52},
 // Sprayed lining sheet. The tooth of the gun is under 3 mm, not a hammered finish.
 plate:{layer:'cast',pitch:.048,relief:.12,tone:.05,scar:.7,hand:.3,gloss:.09,film:1,mottle:.12,dirt:.8,metal:0,rough:.60},
 casting:{layer:'cast',pitch:.059,relief:.19,tone:.12,scar:.25,hand:.6,gloss:.09,film:1,mottle:.065,dirt:.6,metal:0,rough:.52},
 primer:{layer:'cast',pitch:.09,relief:.12,tone:.08,scar:.3,gloss:.05,mottle:.14,dirt:.5,metal:0,rough:.78},
 refractory:{layer:'cast',pitch:.10,relief:.16,tone:.06,scar:.2,gloss:.05,mottle:.08,dirt:.3,metal:0,rough:.74},
 rolled:{maker:'machinist',layer:'rolled',pitch:.094,relief:.097,tone:.18,stretch:.44,scar:.42,hand:.45,gloss:.12,mottle:.08,dirt:.40,metal:.95,rough:.30},
 turned:{maker:'machinist',layer:'rolled',pitch:.068,relief:.075,tone:.14,stretch:.46,scar:.21,hand:.42,gloss:.08,mottle:.05,dirt:.30,metal:1,rough:.245},
 blacked:{maker:'machinist',layer:'cast',pitch:.06,relief:.09,tone:.05,scar:.5,hand:.5,gloss:.10,mottle:.08,dirt:.4,metal:.55,rough:.50},
 elastomer:{maker:'supplier',layer:'cast',pitch:.035,relief:.20,tone:.16,hand:.8,gloss:.09,mottle:.085,dirt:.55,seal:.3,metal:0,rough:.73},
 seal:{maker:'supplier',layer:'cast',pitch:.05,relief:.10,tone:.03,gloss:.02,mottle:.03,dirt:.2,seal:1,metal:0,rough:.95},
 polymer:{maker:'supplier',layer:'cast',pitch:.055,relief:.13,tone:.03,scar:.3,hand:.5,gloss:.06,mottle:.04,dirt:.45,metal:0,rough:.46},
 ceramic:{maker:'supplier',pitch:.24,relief:.035,tone:.02,scar:.15,gloss:.05,mottle:.04,dirt:.4,metal:0,rough:.32},
 clear:{maker:'supplier',pitch:.9,relief:.006,scar:.35,film:-1,metal:0,rough:.07},
 print:{maker:'supplier',pitch:.3,relief:0,scar:.2,gloss:.03,mottle:.03,metal:0,rough:.72},
 woven:{maker:'crew',layer:'woven',pitch:.064,relief:.58,tone:.34,gloss:.04,sheen:1,mottle:.10,dirt:.35,metal:0,rough:.88},
 trim:{maker:'crew',layer:'woven',pitch:.048,relief:.42,tone:.22,hand:.35,gloss:.05,sheen:.55,mottle:.08,dirt:.4,metal:0,rough:.83},
 hide:{maker:'crew',layer:'hide',pitch:.125,relief:.36,tone:.16,hand:.45,gloss:.10,sheen:.35,mottle:.10,dirt:.45,metal:0,rough:.60},
 timber:{maker:'crew',layer:'timber',pitch:.42,relief:.07,tone:.62,hand:.4,gloss:.10,mottle:.10,dirt:.3,metal:0,rough:.50},
 food:{maker:'crew',layer:'hide',pitch:.05,relief:.12,tone:.10,gloss:.08,mottle:.08,metal:0,rough:.56}
}
const schedule={
 seam:['seal',{value:.82}],rubber:['elastomer',{}],
 tile:['plate',{value:.84}],floor:['plate',{value:.90}],
 rib:['enamel',{value:.76}],frame:['casting',{value:.78}],panel:['powder',{value:.82,rough:.49}],
 coat:['powder',{value:.79,rough:.45}],blue:['enamel',{value:.86,rough:.42}],water:['enamel',{value:.80,rough:.40}],
 ochre:['enamel',{value:.90,rough:.48,hand:1}],oxide:['primer',{value:.74}],
 ice:['ceramic',{value:.92,rough:.40}],ceramic:['ceramic',{value:.92}],
 shell:['polymer',{value:.94}],tape:['polymer',{value:.92,rough:.50}],paint:['print',{value:.94}],
 steel:['rolled',{}],alloy:['rolled',{stretch:.32,relief:.115,metal:.78,rough:.37}],
 machined:['turned',{value:.94,stretch:.42,rough:.27}],brass:['turned',{rough:.34}],
 elastomer:['elastomer',{}],putty:['powder',{value:.91,rough:.48}],
 // The command inks, glass and keytops have their own roughness atlas.
 CommandThrust:['polymer',{metal:0,rough:.52,tone:.018,relief:.068,scar:0}],
 nickel:['turned',{}],bronze:['turned',{rough:.33}],copper:['turned',{rough:.31,mottle:.14}],inkwell:['blacked',{}],
 // The Bridge cushions share a name with the spall liner. Nobody sees the
 // liner. Both are a bonded technical fabric, never a third metal.
 // Sheets are a close cotton at 0.8 mm a thread and the cover is 1.2 mm.
 // Only the wool blanket is coarse enough to count its yarns across a bunk.
 carbon:['trim',{}],leather:['hide',{}],linen:['woven',{pitch:.026,relief:.34}],blanket:['woven',{pitch:.085,relief:.66,rough:.92}],
 // Sage is the cabin wall colour as well as a quilt. Keep dead-flat faces painted.
 cot:['woven',{flat:1,pitch:.04,relief:.5}],webbing:['woven',{pitch:.034,relief:.5,tone:.24,sheen:.5}],
 wood:['timber',{}],shield:['clear',{}],
 herb:['food',{}],oat:['food',{}],carrot:['food',{}]
}
// Red Watch 02. The approved colours are paint colours. Vary only the sheen.
const livery={
 Hull:{},Slate:{rough:.50},Denim:{rough:.50},Panel:{rough:.56},Navy:{rough:.60},'Blue steel':{rough:.46},
 Return:{rough:.58},Collar:{rough:.58},Battery:{rough:.48},Shoulder:{rough:.44,value:.92},
 'Oxide red':{rough:.50,value:.94},Lettering:{rough:.52,value:.97}
}
export const finishKey=name=>name.replace(/^Deck *\| */,'').split('.')[0]

// Flight and ground fittings keep the older names from the combined study.
// Assign a process where the word is plain, and otherwise leave the exported
// response alone and only add a quiet coat.
function fitting(name){
 const coat=/^Red Watch \| (.+)$/.exec(name)?.[1]
 // A legend is paint on the plating and never plating. It stays whole and clean.
 const laid=/letter|legend|stencil|mark|decal|label|sign|numeral|number|logo|emblem|insignia|placard|print|hazard|caution/i.test(name)
   ?{plating:0,age:0}:{plating:1}
 if(coat)return ['armour',{value:.88,...livery[coat],...laid}]
 if(/rubber|gasket|\bseal\b/i.test(name))return ['elastomer',{}]
 if(/brass|bronze|copper/i.test(name))return ['turned',{rough:.34}]
 if(/graphite|ceramic|black/i.test(name))return ['refractory',{}]
 if(/steel|alloy|titanium|nickel|tungsten/i.test(name))return ['rolled',{span:.30}]
 if(/^(Panel|Slate|Denim|Blue|Navy)$/.test(name))return ['armour',{value:.88,...laid}]
 return ['armour',{metal:undefined,rough:undefined,...laid}]
}
export function recipe(name){
 const key=finishKey(name)
 const [process,own]=Object.hasOwn(schedule,key)?schedule[key]:fitting(name)
 return {...plain,...processes[process],...own,process}
}

// Pack a recipe for the surface pass. Every finish runs the same program.
export function finishUniforms(r){
 return {
   stockCut:{value:new T.Vector4(layers[r.layer],1/r.pitch,r.relief,r.tone)},
   stockWork:{value:new T.Vector4(r.stretch,r.scar,r.hand,r.gloss)},
   stockSkin:{value:new T.Vector4(r.film,r.seal,r.value,r.sheen)},
   stockWide:{value:new T.Vector4(r.span,r.mottle,r.dirt,r.flat)},
   // Read by the hull pass alone. Every other program leaves it unbound.
   stockPlate:{value:new T.Vector4(r.plating,r.strake,r.bay,r.age)}
 }
}

// Wall linings and legends are authored a millimetre apart. Packing rounds
// some pairs onto one plane, where the two tessellations fight and leave
// square dark shards or break a letter. Put the plies back in order with a
// depth bias of a few units. Across a compartment that is well under one
// packing step between neighbours, so a part that really stands proud stays
// in front. It is pipeline state and adds no program.
const fixedPlies={linen:-1,rib:1,coat:2,tile:2,floor:2,blue:2,water:2,oxide:2,glass:2,
 steel:3,rubber:3,ochre:3,visor:3,seam:4,tape:4,light:4,lamp:4,
 trace:5,amber:5,aqua:5,lime:5,warn:5,paint:5,ice:5,ink:6}
// The armoured shutters stack their skins in a different order.
const leafPlies={tile:1,panel:2,rib:2,frame:3,seam:4,visor:5,steel:5,ochre:6,rubber:7}
export const leafFinishes=new Set(['coat','tile','panel','rib','frame','seam','visor','steel','ochre','rubber'])
export function setPly(material,key,leaf=false){
 const ply=(leaf?leafPlies:fixedPlies)[key]||0
 if(!ply)return
 material.polygonOffset=true
 material.polygonOffsetFactor=-.04*ply
 material.polygonOffsetUnits=-2*ply
}

function generator(seed){
 let a=seed
 return ()=>{
   a=a+0x6d2b79f5|0
   let t=Math.imul(a^a>>>15,1|a)
   t=t+Math.imul(t^t>>>7,61|t)^t
   return ((t^t>>>14)>>>0)/4294967296
 }
}
const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t)

// Add one octave of periodic value noise with its own count on each axis.
function ripple(h,n,random,nx,ny,gain){
 const grid=Float32Array.from({length:nx*ny},()=>2*random()-1)
 const left=new Uint16Array(n),right=new Uint16Array(n),blend=new Float32Array(n)
 for(let i=0;i<n;i++){
   const u=i*nx/n,k=Math.floor(u)
   left[i]=k%nx;right[i]=(k+1)%nx;blend[i]=ease(u-k)
 }
 for(let j=0,o=0;j<n;j++){
   const v=j*ny/n,k=Math.floor(v),b=ease(v-k),r=(k%ny)*nx,s=((k+1)%ny)*nx
   for(let i=0;i<n;i++,o++){
     const p=left[i],q=right[i],a=blend[i]
     const near=grid[r+p]+a*(grid[r+q]-grid[r+p]),far=grid[s+p]+a*(grid[s+q]-grid[s+p])
     h[o]+=gain*(near+b*(far-near))
   }
 }
}

// Plain weave, 32 ends across the tile. Each thread dives under the next.
function weave(h,n,random){
 const ends=32,w=n/ends,thread=Float32Array.from({length:2*ends},()=>random()-.5)
 for(let j=0,o=0;j<n;j++)for(let i=0;i<n;i++,o++){
   const x=(i+.5)/w,y=(j+.5)/w,a=Math.floor(x),b=Math.floor(y),warp=(a+b)%2===0
   const u=x-a-.5,v=y-b-.5,across=warp?u:v,along=warp?v:u
   h[o]=Math.cos(Math.PI*.94*across)*(.42+.58*Math.cos(Math.PI*along))*(1+.22*thread[warp?a:ends+b])
 }
}

// Pebbled hide. The crease is where the two nearest cells are equally far.
function pebble(h,n,random){
 const cells=46,at=Float32Array.from({length:2*cells*cells},()=>.15+.7*random())
 for(let j=0,o=0;j<n;j++)for(let i=0;i<n;i++,o++){
   const x=(i+.5)*cells/n,y=(j+.5)*cells/n,a=Math.floor(x),b=Math.floor(y)
   let first=9,second=9
   for(let q=b-1;q<=b+1;q++)for(let p=a-1;p<=a+1;p++){
     const k=2*((p+cells)%cells+cells*((q+cells)%cells))
     const d=(p+at[k]-x)**2+(q+at[k+1]-y)**2
     if(d<first){second=first;first=d}else if(d<second)second=d
   }
   const t=Math.min(1,2.6*(Math.sqrt(second)-Math.sqrt(first)))
   h[o]=t*(2-t)
 }
}

// A sewn-through cover. Two runs of stitching on the bias close four diamonds
// across the tile, 71 mm between seams when it is laid at 200 mm. Each stitch
// gathers the cloth, so short puckers leave the seam square to it. Returns
// how far the cover stands clear of the thread, which shades the crease.
function quilt(h,n,random){
 const gather=Float32Array.from({length:48},()=>random()-.5),clear=new Float32Array(n*n)
 const pucker=(t,k)=>{
   const u=12*(t-2*Math.floor(t/2)),i=Math.floor(u)
   return gather[k+i%24]+ease(u-i)*(gather[k+(i+1)%24]-gather[k+i%24])
 }
 for(let j=0,o=0;j<n;j++)for(let i=0;i<n;i++,o++){
   const a=2*(i+j+1)/n,b=2*(i-j)/n,da=Math.abs(a-Math.round(a)),db=Math.abs(b-Math.round(b))
   clear[o]=(1-Math.exp(-da/.04))*(1-Math.exp(-db/.04))
   h[o]=(1-Math.exp(-da/.14))*(1-Math.exp(-db/.14))+.3*(Math.exp(-da/.07)*pucker(b,0)+Math.exp(-db/.07)*pucker(a,24))
 }
 return clear
}

// Plain-sawn board with the grain along U. Ring widths are drawn at random,
// so a post no longer reads as corduroy. Returns the figure for the colour.
function board(h,n,random){
 const warp=new Float32Array(n*n),figure=new Float32Array(n*n),rings=[]
 ripple(warp,n,random,3,5,7.5)
 ripple(warp,n,random,7,11,2.2)
 let total=0
 while(total<n){const w=5+random()*random()*26;rings.push(w);total+=w}
 const fine=1024,phase=new Float32Array(fine),depth=new Float32Array(fine)
 let k=0,start=0,shade=.7+.3*random()
 for(let i=0;i<fine;i++){
   const v=(i+.5)*total/fine
   while(k<rings.length-1&&v>=start+rings[k]){start+=rings[k++];shade=.7+.3*random()}
   phase[i]=(v-start)/rings[k];depth[i]=shade
 }
 ripple(h,n,random,12,230,.5)
 ripple(h,n,random,26,120,.35)
 for(let j=0,o=0;j<n;j++)for(let i=0;i<n;i++,o++){
   const v=(j+warp[o])/n,c=Math.floor((v-Math.floor(v))*fine)%fine
   // Pale early wood darkens towards the edge of the ring, then breaks.
   const late=phase[c]**3*(1-ease((phase[c]-.93)/.07))
   figure[o]=.74-.52*late*depth[c]+.10*h[o]
   h[o]-=.55*late
 }
 return figure
}

// Raised lozenges on a 40 mm pitch, alternately handed, for traffic only.
function lozenges(h,n){
 const w=n/4
 for(let j=0,o=0;j<n;j++)for(let i=0;i<n;i++,o++){
   const x=(i+.5)/w,y=(j+.5)/w,a=Math.floor(x),b=Math.floor(y),hand=(a+b)%2?1:-1
   const u=x-a-.5,v=y-b-.5,along=(u+hand*v)*Math.SQRT1_2,across=(u-hand*v)*Math.SQRT1_2
   h[o]=ease((.105*(1-(along/.46)**2)-Math.abs(across))/.045)
 }
}

// R and G hold the slope, B the height (or timber figure) and A the squared
// slope. Mip levels average all four. As the grain falls below a pixel its
// slope cancels and A keeps the lost spread, which the shader turns into
// roughness. Fine surfaces therefore go calm with distance, not noisy.
function pack(out,h,n,layer,limit,figure){
 const m=n-1,size=n*n,dx=new Float32Array(size),dy=new Float32Array(size)
 let mean=0,spread=0,energy=0
 for(let o=0;o<size;o++)mean+=h[o]/size
 for(let j=0,o=0;j<n;j++){
   const row=j*n,up=((j+1)&m)*n,down=((j-1)&m)*n
   for(let i=0;i<n;i++,o++){
     dx[o]=.5*(h[row+((i+1)&m)]-h[row+((i-1)&m)])
     dy[o]=.5*(h[up+i]-h[down+i])
     energy+=dx[o]**2+dy[o]**2
     spread+=(h[o]-mean)**2
   }
 }
 const steep=limit*Math.sqrt(energy/(2*size))||1,tall=6*Math.sqrt(spread/size)||1
 const byte=v=>Math.max(0,Math.min(255,Math.round(v)))
 for(let o=0,p=4*size*layer;o<size;o++,p+=4){
   const x=dx[o]/steep,y=dy[o]/steep
   out[p]=byte(127.5+127.5*x)
   out[p+1]=byte(127.5+127.5*y)
   out[p+2]=byte(255*(figure?figure[o]:.5+(h[o]-mean)/tall))
   out[p+3]=byte(255*(x*x+y*y))
 }
}

// One array texture serves the whole ship. 2.4 MB before mips at 256 square.
export function stockData(n=256){
 const count=Object.keys(layers).length,data=new Uint8Array(4*n*n*count),random=generator(0x52574632)
 const cut=(layer,limit,draw)=>{
   const h=new Float32Array(n*n)
   pack(data,h,n,layers[layer],limit,draw(h))
 }
 const noise=(...octaves)=>h=>{for(const [nx,ny,gain] of octaves)ripple(h,n,random,nx,ny,gain)}
 cut('enamel',3,noise([44,44,1],[96,96,.34],[6,6,2.2]))
 cut('rolled',3,noise([4,180,1],[9,240,.7],[2,70,.8]))
 cut('cast',3,noise([58,58,1],[120,120,.6],[17,17,1.1]))
 cut('woven',2.2,h=>weave(h,n,random))
 cut('hide',3,h=>{pebble(h,n,random);ripple(h,n,random,20,20,.12)})
 cut('timber',3,h=>board(h,n,random))
 cut('tread',4.5,h=>lozenges(h,n))
 cut('quilt',2.2,h=>quilt(h,n,random))
 // Slack in a made bed. Long ridges where the cover was pulled, crossed by
 // shorter ones, standing up from cloth that otherwise lies flat.
 cut('fold',3,h=>{
   noise([3,7,1],[8,4,.55],[15,19,.14])(h)
   for(let o=0;o<h.length;o++)h[o]+=.6*Math.abs(h[o])
 })
 return {data,n,count}
}
export function makeStock(size){
 const {data,n,count}=stockData(size),map=new T.DataArrayTexture(data,n,n,count)
 map.wrapS=map.wrapT=T.RepeatWrapping
 map.magFilter=T.LinearFilter
 map.minFilter=T.LinearMipmapLinearFilter
 map.generateMipmaps=true
 // Enough to hold checker plate along a passage without a heavy tap on phones.
 map.anisotropy=4
 map.needsUpdate=true
 return map
}

// Run the grain along each board. The packed deck batches every timber part,
// so find the separate solids once at load and give each vertex the long
// axis of its own piece. Only the joinery meshes are visited.
export function grainAttribute(geometry){
 const p=geometry?.getAttribute('position'),n=p?.count||0
 if(!n)return null
 const index=geometry.getIndex(),root=new Uint32Array(n),at=new Float64Array(3*n)
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
 for(let i=0;i<n;i++){
   root[i]=i
   at[3*i]=p.getX(i);at[3*i+1]=p.getY(i);at[3*i+2]=p.getZ(i)
   for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],at[3*i+k]);hi[k]=Math.max(hi[k],at[3*i+k])}
 }
 const extent=Math.max(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2])
 if(!(extent>0))return null
 const find=i=>{while(root[i]!==i){root[i]=root[root[i]];i=root[i]}return i}
 const join=(a,b)=>{a=find(a);b=find(b);if(a!==b)root[Math.max(a,b)]=Math.min(a,b)}
 // Hard edges split the vertices. Weld by position before following faces.
 const weld=new Map(),grid=100000/extent,cell=(i,k)=>Math.round((at[3*i+k]-lo[k])*grid)
 for(let i=0;i<n;i++){
   const key=cell(i,0)+131072*(cell(i,1)+131072*cell(i,2)),first=weld.get(key)
   if(first===undefined)weld.set(key,i)
   else join(first,i)
 }
 const count=index?index.count:n,corner=i=>index?index.getX(i):i
 for(let i=0;i+2<count;i+=3){join(corner(i),corner(i+1));join(corner(i+1),corner(i+2))}
 const boxes=new Map()
 for(let i=0;i<n;i++){
   const r=find(i)
   let b=boxes.get(r)
   if(!b)boxes.set(r,b=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity])
   for(let k=0;k<3;k++){b[k]=Math.min(b[k],at[3*i+k]);b[k+3]=Math.max(b[k+3],at[3*i+k])}
 }
 const out=new Uint8Array(4*n)
 for(let i=0;i<n;i++){
   const b=boxes.get(find(i)),x=b[3]-b[0],y=b[4]-b[1],z=b[5]-b[2]
   // A nearly square upright, such as the end of a bunk, is sawn on end.
   out[4*i+(y>=.7*Math.max(x,z)?1:x>z?0:2)]=255
 }
 return new T.BufferAttribute(out,4,true)
}

// Plans of cause. A boot, a hose or a mount marks the plate under it, so
// draw those places once from the ship register and project them down.
function blur(f,nx,nz,r){
 let from=f.slice(),to=new Float32Array(f.length)
 for(const [step,inner,outer,stride] of [[1,nx,nz,nx],[nx,nz,nx,1]]){
   for(let b=0;b<outer;b++)for(let a=0;a<inner;a++){
     let sum=0
     for(let k=-r;k<=r;k++)sum+=from[b*stride+Math.max(0,Math.min(inner-1,a+k))*step]
     to[b*stride+a*step]=sum/(2*r+1)
   }
   [from,to]=[to,from]
 }
 return from
}
function sheet(nx,nz,x0,z0,w,l){
 const sx=nx/w,sz=nz/l
 // Visit the texels of a box in ship metres with the centre of each.
 const visit=(a,b,c,d,fn)=>{
   const i0=Math.max(0,Math.ceil((a-x0)*sx-.5)),i1=Math.min(nx-1,Math.floor((c-x0)*sx-.5))
   const j0=Math.max(0,Math.ceil((b-z0)*sz-.5)),j1=Math.min(nz-1,Math.floor((d-z0)*sz-.5))
   for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++)fn(i+nx*j,x0+(i+.5)/sx,z0+(j+.5)/sz)
 }
 return {data:new Uint8Array(4*nx*nz),nx,nz,frame:[x0,z0,1/w,1/l],visit}
}

// Foot traffic on D1, D2 and D3 in R, G and B. Wear follows the lines people
// take between the doors of a room and turns with them through the opening.
export function trafficPlan(spec){
 const plan=sheet(256,384,-17.6,28,35.2,52),{data,nx,nz,visit}=plan
 const decks=[['deck',spec],['service',spec.levels?.service],['upper',spec.levels?.upper]]
 decks.forEach(([zone,level],channel)=>{
   const rooms=(spec.compartments||[]).filter(r=>r.zone===zone)
   const walk=level?.walk||rooms.map(r=>r.rect),open=new Float32Array(nx*nz),lanes=new Float32Array(nx*nz)
   for(const [a,b,c,d] of walk)visit(a,b,c,d,o=>{open[o]=1})
   for(const [a,b,c,d] of level?.blocks||[])visit(a,b,c,d,o=>{open[o]=0})
   const soft=blur(blur(open,nx,nz,2),nx,nz,2)
   const lane=(ax,az,bx,bz,w,gain)=>{
     const u=bx-ax,v=bz-az,l2=u*u+v*v,r=2.2*w
     visit(Math.min(ax,bx)-r,Math.min(az,bz)-r,Math.max(ax,bx)+r,Math.max(az,bz)+r,(o,x,z)=>{
       const t=l2?Math.max(0,Math.min(1,((x-ax)*u+(z-az)*v)/l2)):0
       const d2=(x-ax-t*u)**2+(z-az-t*v)**2
       lanes[o]=Math.max(lanes[o],gain*Math.exp(-d2/(w*w)))
     })
   }
   for(const r of rooms){
     if(!r.point)continue
     for(const id of r.gates||[]){
       const rect=spec.gates?.[id]?.rect
       if(rect)lane((rect[0]+rect[2])/2,(rect[1]+rect[3])/2,r.point[0],r.point[1],.42,.62)
     }
   }
   for(const [x,z] of spec.ladders||[])lane(x,z-.5,x,z+.5,.45,.55)
   for(let o=0;o<nx*nz;o++)data[4*o+channel]=Math.round(255*open[o]*Math.min(1,.5*ease((soft[o]-.45)/.5)+lanes[o]))
 })
 for(let o=0;o<nx*nz;o++)data[4*o+3]=255
 return plan
}

// The flight hull, on two sheets stacked along the ship. In the first, R and
// G are the shade a mount throws on the plate that carries it, above and
// below. B marks ground crew at the ventral services, heaviest on the
// starboard water coupling. A is the heated stern. The second is what a
// fitting leaves in its wake. R and G are soot above and below the chine,
// B and A the paint a warm fitting has cooked.
export function exposurePlan(spec){
 const nx=192,nz=384,plan=sheet(nx,nz,-23,-1,46,98),wake=sheet(nx,nz,-23,-1,46,98)
 const mark=(to,a,b,c,d,channel,shape)=>to.visit(a,b,c,d,(o,u,v)=>{
   const value=Math.round(255*Math.max(0,Math.min(1,shape(u,v))))
   to.data[4*o+channel]=Math.max(to.data[4*o+channel],value)
 })
 const stain=(x,z,r,channel,shape)=>mark(plan,x-r,z-r,x+r,z+r,channel,(u,v)=>shape(Math.hypot(u-x,v-z),u,v))
 const scuffs={fuel:.72,rod:.5,dock:.6,lift:.85,scoop:.3,anchor:.4}
 // Reach of the trail aft, its half width at the fitting and its weight.
 const trails={purge:[7.5,.42,.85],vent:[5.5,.7,.5],thermal:[4.5,1,.45],cool:[6,.8,.45],intake:[3,.6,.4],
   decoy:[3.2,.5,.6],transom:[1.6,1.5,.5],magazine:[3,1.7,.32]}
 // Radius and weight of the paint a warm fitting has cooked around itself.
 const warmth={vent:[1.9,.5],thermal:[2.5,.6],cool:[2.3,.5],transom:[2,.45],decoy:[1.1,.5]}
 for(const {kind,p,id,exit} of spec.hull||[]){
   const [x,y,z]=p
   if(kind==='beam'||kind==='rail'){
     const r=kind==='rail'?3:1.72
     stain(x,z,2.1*r,y>0?0:1,d=>Math.exp(-(Math.max(0,d-.7*r)**2)/(2*(.4*r)**2)))
   }else if(Object.hasOwn(scuffs,kind)){
     const gain=id==='fuelS'?1:scuffs[kind]
     stain(x,z,2.6,2,d=>gain*Math.exp(-d*d/2.1))
   }else if(kind==='torch'&&exit){
     stain(x,exit[2],6,3,(d,u,v)=>ease((v-exit[2]+2.1)/2.3)*ease((5.6-Math.abs(u-x))/1.2))
   }
   // A trail starts at the fitting, widens as it runs aft and thins to nothing.
   const low=y<0?1:0
   if(Object.hasOwn(trails,kind)){
     const [reach,width,gain]=trails[kind]
     mark(wake,x-6*width,z-.12*reach-.3,x+6*width,z+reach,low,(u,v)=>{
       const s=(v-z)/reach,spread=width*(1+1.4*Math.max(0,s))
       return gain*ease((s+.1)/.12)*Math.max(0,1-s)**1.4*Math.exp(-((u-x)**2)/(2*spread*spread))
     })
   }
   if(Object.hasOwn(warmth,kind)){
     const [r,gain]=warmth[kind]
     mark(wake,x-2.6*r,z-2.6*r,x+2.6*r,z+2.6*r,2+low,(u,v)=>gain*Math.exp(-((u-x)**2+(v-z)**2)/(2*r*r)))
   }
 }
 for(const [x,z] of spec.feet||[])for(const side of [-1,1]){
   stain(side*x,z,2.3,1,(d,u,v)=>.55*ease((1.9-Math.hypot(Math.max(0,Math.abs(u-side*x)-.9),Math.max(0,Math.abs(v-z)-1.2)))/1.5))
 }
 // One texture, twice as long. The hull pass reads each half with the frame
 // of a single sheet and keeps half a texel clear of the join.
 const data=new Uint8Array(8*nx*nz)
 data.set(plan.data)
 data.set(wake.data,4*nx*nz)
 return {data,nx,nz:2*nz,frame:plan.frame}
}
export function planTexture({data,nx,nz}){
 const map=new T.DataTexture(data,nx,nz)
 map.magFilter=map.minFilter=T.LinearFilter
 map.needsUpdate=true
 return map
}
