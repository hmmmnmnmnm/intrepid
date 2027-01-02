// Offline only. Run with Node from viewer/vigilant. No browser or GPU.
// This accelerator works on the decoded, static triangles and material
// diffuse reflectance. Never mutate the file or the geometry used in play.
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const here=process.env.SOURCE?pathToFileURL(resolve(process.env.SOURCE)+'/'):new URL('./',import.meta.url)
const get=path=>import(new URL(path,here))
const req=createRequire(here)
const T=await import(pathToFileURL(req.resolve('three/addons/loaders/GLTFLoader.js')))
const {MeshoptDecoder}=await import(pathToFileURL(req.resolve('three/addons/libs/meshopt_decoder.module.js')))
const {Vector3,Box3}=await import(new URL('three.module.js',pathToFileURL(req.resolve('three'))))
const {lightLayout,deckField}=await get('lighting.js')
const {recipe}=await get('stock.js')
const {bindBridge}=await get('bridge-motion.js')
const {bindMachinery}=await get('machinery.js')
const {fitWings}=await get('wing-fittings.js')
const {fitSeats}=await get('seat-fittings.js')
const {fitBridgeArchitecture}=await get('bridge-architecture.js')
const spec=JSON.parse(readFileSync(new URL('ship.json',here)))
const blob=readFileSync(new URL('../../docs/viewer/vigilant/Vigilant.glb',here))
const fingerprint=createHash('sha256').update(blob).digest('hex')
const {scene}=await new T.GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .register(()=>({name:'geometryOnly',loadTexture:async()=>null}))
  .parseAsync(blob.buffer.slice(blob.byteOffset,blob.byteOffset+blob.byteLength),'')
let core
const rig=lightLayout(spec),field=deckField(rig,layout=>{core=layout.data.slice()})
if(!core)throw Error('Missing transfer hook before extending the volume into the liner')
field.data=core
const {nx,ny,nz,origin:[x0,y0,z0],scale,data}=field
const dx=1/(scale[0]*nx),dy=1/(scale[1]*ny),dz=1/(scale[2]*nz)
const moving=new Map()
function exclude(links){
 for(const {groups} of links)for(const {p,indices} of groups){
   if(!moving.has(p))moving.set(p,new Uint8Array(p.count))
   const bits=moving.get(p)
   for(const i of indices)bits[i]=1
 }
}
fitWings(scene,spec)
fitSeats(scene,spec)
fitBridgeArchitecture(scene,spec)
bindMachinery(scene,spec,exclude)
bindBridge(scene,spec,{},exclude)
scene.updateMatrixWorld(true)
const objects=[]
for(const group of scene.children){
 const t=spec.groups[group.name]||group.userData
 if(t.layer!=='inside'||t.gate||t.move||t.screen||t.plug||t.suit||t.cartridge||t.bank||t.mount)continue
 group.traverse(m=>{
   if(!m.isMesh||!m.visible)return
   const mat=m.material
   if(!mat?.isMeshStandardMaterial||mat.transparent||mat.emissive?.getHex()||
      /ink|visor|glass|display|signage|surfaceSuit/i.test(mat.name))return
   const g=m.geometry
   if(!g.boundingBox)g.computeBoundingBox()
   const bounds=g.boundingBox.clone().applyMatrix4(m.matrixWorld)
   const stock=recipe(mat.name),rho=(1-(stock.metal??mat.metalness))*(stock.value??1)
   // Linear pigment color, after removing the metal fraction. Imported
   // vertex colors are AO and must not reduce the bounce a second time.
   const color=mat.color.toArray().map(a=>Math.min(.85,a*rho))
   objects.push({g,bounds,color,matrix:m.matrixWorld,colors:!m.userData.architecture&&(m.userData.seatTrim||m.userData.passive)?g.attributes.color:null})
 })
}
const stride=12
function treeFor(box){
 const {x:l,y:b,z:n}=box.min,{x:r,y:t,z:f}=box.max
 let triangles=new Float32Array(stride*32768),size=0
 for(const {g,bounds,color,matrix,colors} of objects){
   if(!box.intersectsBox(bounds))continue
   const p=g.attributes.position,idx=g.index?.array,cut=moving.get(p),len=idx?.length??p.count
   const a=new Vector3(),u=new Vector3(),v=new Vector3()
   for(let i=0;i<len;i+=3){
     const ia=idx?idx[i]:i,ib=idx?idx[i+1]:i+1,ic=idx?idx[i+2]:i+2
     if(cut&&(cut[ia]||cut[ib]||cut[ic]))continue
     a.fromBufferAttribute(p,ia).applyMatrix4(matrix)
     u.fromBufferAttribute(p,ib).applyMatrix4(matrix)
     v.fromBufferAttribute(p,ic).applyMatrix4(matrix)
     if(Math.max(a.x,u.x,v.x)<l||Math.min(a.x,u.x,v.x)>r||
        Math.max(a.y,u.y,v.y)<b||Math.min(a.y,u.y,v.y)>t||
        Math.max(a.z,u.z,v.z)<n||Math.min(a.z,u.z,v.z)>f)continue
     u.sub(a);v.sub(a)
     const ax=u.y*v.z-u.z*v.y,ay=u.z*v.x-u.x*v.z,az=u.x*v.y-u.y*v.x
     if(ax*ax+ay*ay+az*az<1.e-11)continue
     if(size===triangles.length){
       const next=new Float32Array(size*2);next.set(triangles);triangles=next
     }
     a.toArray(triangles,size);u.toArray(triangles,size+3);v.toArray(triangles,size+6)
     for(let j=0;j<3;j++)triangles[size+j+9]=color[j]*(colors?colors.getComponent(ia,j):1)
     size+=stride
   }
 }
 const count=size/stride
 if(!count)throw Error('Empty static scene')
 const order=new Uint32Array(count),D=triangles
 for(let i=0;i<count;i++)order[i]=stride*i
 const nodes=[]
 function split(lo,hi){
   let x=Infinity,y=x,z=x,X=-x,Y=-x,Z=-x
   for(let j=lo;j<hi;j++){
     const k=order[j],a=D[k],b=D[k+1],c=D[k+2]
     x=Math.min(x,a,a+D[k+3],a+D[k+6]);X=Math.max(X,a,a+D[k+3],a+D[k+6])
     y=Math.min(y,b,b+D[k+4],b+D[k+7]);Y=Math.max(Y,b,b+D[k+4],b+D[k+7])
     z=Math.min(z,c,c+D[k+5],c+D[k+8]);Z=Math.max(Z,c,c+D[k+5],c+D[k+8])
   }
   const id=nodes.length,axis=(X-x>Y-y?(X-x>Z-z?0:2):(Y-y>Z-z?1:2))
   const node={x,y,z,X,Y,Z,lo,hi,axis,left:-1,right:-1}
   nodes.push(node)
   if(hi-lo<=10)return id
   const pivot=1.5*(axis===0?x+X:axis===1?y+Y:z+Z)
   let at=lo
   for(let i=lo;i<hi;i++){
     const k=order[i]+axis
     if(D[k]*3+D[k+3]+D[k+6]<pivot){
       const q=order[at];order[at++]=order[i];order[i]=q
     }
   }
   if(at===hi||at===lo)at=(lo+hi)>>1
   node.left=split(lo,at);node.right=split(at,hi)
   return id
 }
 split(0,count)
 const stack=new Int32Array(192)
 let result=-1,examined=0
 function trace(x,y,z,u,v,w,limit,any=false){
   examined++
   const U=1/(u||1e-19),V=1/(v||1e-19),W=1/(w||1e-19)
   result=-1
   let top=1
   stack[0]=0
   while(top>0){
     const node=nodes[stack[--top]]
     const ax=(node.x-x)*U,bx=(node.X-x)*U,ay=(node.y-y)*V,by=(node.Y-y)*V,
       az=(node.z-z)*W,bz=(node.Z-z)*W
     if(Math.max(0,Math.min(ax,bx),Math.min(ay,by),Math.min(az,bz))>
        Math.min(limit,Math.max(ax,bx),Math.max(ay,by),Math.max(az,bz)))continue
     if(node.left>=0){
       const forward=(node.axis===0?u:node.axis===1?v:w)>=0
       stack[top++]=forward?node.right:node.left
       stack[top++]=forward?node.left:node.right
       continue
     }
     for(let i=node.lo;i<node.hi;i++){
       const k=order[i]
       const a=D[k+3],b=D[k+4],c=D[k+5],A=D[k+6],B=D[k+7],C=D[k+8]
       const px=v*C-w*B,py=w*A-u*C,pz=u*B-v*A,det=px*a+py*b+pz*c
       if(Math.abs(det)<1.e-12)continue
       const l=x-D[k],m=y-D[k+1],n=z-D[k+2],s=(l*px+m*py+n*pz)/det
       if(s<0||s>1)continue
       const qx=m*c-n*b,qy=n*a-l*c,qz=l*b-m*a,t=(u*qx+v*qy+w*qz)/det
       if(t<0||t+s>1)continue
       const dist=(A*qx+B*qy+C*qz)/det
       if(dist<=.0006||dist>=limit)continue
       result=k;limit=dist
       if(any)return limit
     }
   }
   return limit
 }
 return {trace,D,count,index:()=>result,rays:()=>examined}
}
// World-space flux transfer, offline only. A sample on a strip's long
// axis sees the static scene with a small clearance for its own cove.
// A first-hit surface returns its diffuse fraction of incident light.
// The live four strongest strips, screens and lamp duty all remain live.
const rays=Number(process.env.RAYS||64),gold=2.399963229728653
const layers=process.argv.slice(2)
if(!layers.length)layers.push('01-C09','01-P07')
const maps=[],stats=[]
for(const room of layers){
 const start=performance.now(),owner=field.ids.get(room)
 if(!owner)throw Error('Unknown room '+room)
 const box=new Box3(),samples=[]
 for(let i=0;i<data.length;i+=4)if(data[i+3]===owner){
   const k=i/4,x=k%nx,y=Math.floor(k/nx)%ny,z=Math.floor(k/(nx*ny))
   const at=new Vector3(x0+(x+.5)*dx,y0+(y+.5)*dy,z0+(z+.5)*dz)
   samples.push({i,x,y,z,at});box.expandByPoint(at)
 }
 if(!samples.length)throw Error('No probes for '+room)
 box.expandByVector(new Vector3(dx*.73,dy*.73,dz*.73))
 const tree=treeFor(box),{trace,D}=tree
 const lamps=[...rig.lights,...rig.spill,...rig.glow].filter(f=>f.room===room)
  .map(f=>({...f,dir:f.beam||f.aim,axis:f.axis||[0,0,1],len:f.span||0}))
 const total=[0,0,0],visible=[0,0,0]
 function light(x,y,z,nx,ny,nz,axis){
   const probe=axis===null
   visible.fill(0);total.fill(0)
   for(const f of lamps){
     const u=f.position[0]-x,v=f.position[1]-y,w=f.position[2]-z
     const [ax,ay,az]=f.axis
     const along=-Math.max(-f.len,Math.min(f.len,u*ax+v*ay+w*az))
     const X=u+along*ax,Y=v+along*ay,Z=w+along*az
     const d2=X*X+Y*Y+Z*Z,R=f.radius
     if(d2>=R*R)continue
     if(y>f.position[1]+(f.rise??(f.aim[2]>.9?R:.25)))continue
     const d=Math.sqrt(d2+.01)
     const cone=Math.min(1,Math.max(0,-(X*f.dir[0]+Y*f.dir[1]+Z*f.dir[2])/d))
     const source=(.12+.88*cone**(f.focus||(f.task?3:1)))*(f.norm||1)*
             (1-d2/(R*R))**2/(d2+.38+.8*f.len*d)
     const count=probe&&f.len?5:1
     let weight=0
     for(let j=0;j<count;j++){
       const t=probe?((j+.5)*2/count-1)*f.len:axis*f.len
       const A=u+t*ax,B=v+t*ay,C=w+t*az
       const distance=Math.sqrt(A*A+B*B+C*C)+.00001
       const cosine=probe?1:(A*nx+B*ny+C*nz)/distance
       if(cosine<=0)continue
       const limit=distance-.04
       if(limit<=0||trace(x,y,z,A/distance,B/distance,C/distance,limit,true)>=limit)
         weight+=cosine
     }
     for(let j=0;j<3;j++){
       const e=source*f.flux[j]
       total[j]+=e;visible[j]+=e*weight/count
     }
   }
 }
 let bounces=0,near=0,ambient=0
 const sampleMap=new Map(samples.map(s=>[s.i,s]))
 for(const s of samples){
   const {x,y,z}=s.at
   light(x,y,z,0,0,0,null)
   s.power=total.slice()
   s.vis=visible.map((q,j)=>total[j]>1e-6?q/total[j]:1)
   const indirect=s.indirect=[0,0,0]
   let occ=0
   for(let j=0;j<rays;j++){
     // Uniform solid angle around the probe. Rotate the Fibonacci set
     // at every probe to avoid imprinted spokes along flat surfaces.
     const a=j*gold+s.i*.2863,v=1-2*(j+.5)/rays,r=Math.sqrt(1-v*v)
     const u=r*Math.cos(a),w=r*Math.sin(a)
     const dist=trace(x,y,z,u,v,w,5)
     const k=tree.index()
     if(k<0)continue
     bounces++
     if(dist<.95){near++;occ+=(1-dist/.95)**2}
     let X=D[k+4]*D[k+8]-D[k+5]*D[k+7]
     let Y=D[k+5]*D[k+6]-D[k+3]*D[k+8]
     let Z=D[k+3]*D[k+7]-D[k+4]*D[k+6]
     const inv=(X*u+Y*v+Z*w>0?-1:1)/Math.sqrt(X*X+Y*Y+Z*Z)
     X*=inv;Y*=inv;Z*=inv
     const ox=x+dist*u+.002*X,oy=y+dist*v+.002*Y,oz=z+dist*w+.002*Z
     light(ox,oy,oz,X,Y,Z,((j*.38196601125+s.i*.0471)%1)*2-1)
     // Hemisphere cosine enters at the receiving side of the hit.
     // 4π sphere / π Lambertian normalization = 4.
     for(let c=0;c<3;c++)indirect[c]+=4/rays*D[k+9+c]*visible[c]
   }
   s.occ=occ/rays;ambient+=s.occ
 }
 // Average the noisy single scattering term in its own room only.
 // A surface between two probes prevents the kernel crossing that wall.
 const offsets=[4,-4,4*nx,-4*nx,4*nx*ny,-4*nx*ny]
 const measures={direct:0,bounce:0,n:0,darker:0,lighter:0,low:0,high:0}
 const correction=[]
 for(const s of samples){
   const {at:{x,y,z},i}=s
   const local=[]
   for(const d of offsets){
     const a=sampleMap.get(i+d)
     if(!a)continue
     const u=a.at.x-x,v=a.at.y-y,w=a.at.z-z,l=Math.hypot(u,v,w)
     if(l<.5&&trace(x,y,z,u/l,v/l,w/l,l,true)>=l)local.push(a)
   }
   s.flux=[]
   for(let c=0;c<3;c++){
     const d=data[i+c],base=2*d/Math.max(1,255-d)
     const mean=local.reduce((sum,p)=>sum+p.indirect[c],4*s.indirect[c])/(local.length+4)
     // Use the visibility of the extended source for illumination. Only the
     // isotropic remnant uses proximity of static surfaces in all directions.
     const shade=.65*s.vis[c]+.35*(1-s.occ)
     const corrected=s.power[c]*shade+mean
     // Leave some of the analytic solution to cover light paths missed by
     // the one-bounce estimate and the finite probe spacing.
     s.flux.push(.62*corrected+.38*base)
     measures.n++;measures.direct+=s.vis[c];measures.bounce+=mean
   }
 }
 // Match the room's mean stored level, exactly as in lighting.js. This
 // redistributes the previous fill instead of adding a second layer of AO.
 const target=samples.reduce((a,s)=>a+data[s.i+1],0)
 let low=.4,high=3
 for(let iteration=0;iteration<18;iteration++){
   const gain=(low+high)/2
   let have=0
   for(const s of samples){
     const e=s.flux[1]*gain
     have+=255*e/(2+e)
   }
   if(have<target)low=gain
   else high=gain
 }
 const gain=(low+high)/2
 let result=0
 for(const s of samples){
   const before=[],after=[]
   for(let c=0;c<3;c++){
     const d=data[s.i+c],flux=gain*s.flux[c]
     const change=Math.min(127,Math.max(-127,Math.round(255*flux/(flux+2))-d))
     correction.push(change)
     before.push(d);after.push(d+change)
     if(c===1)result+=d+change
     measures.darker+=change<0;measures.lighter+=change>0
     measures.low=Math.min(change,measures.low);measures.high=Math.max(change,measures.high)
   }
   s.before=before;s.after=after
 }
 const source=Buffer.from(samples.flatMap(({i})=>[...data.subarray(i,i+4)]))
 let check=0
 for(const n of source)check=(Math.imul(31,check)+n)>>>0
 maps.push([room,samples[0].i,samples.at(-1).i,check,Buffer.from(correction).toString('base64')])
 const n=measures.n
 const report={room,triangles:tree.count,probes:samples.length,lamps:lamps.length,rayTests:tree.rays(),hitRate:bounces/(rays*samples.length),
    near:near/(rays*samples.length),occlusion:ambient/samples.length,visibility:measures.direct/n,indirect:measures.bounce/n,
    gain,greenBefore:target/samples.length,greenAfter:result/samples.length,darker:measures.darker/n,lighter:measures.lighter/n,
    minStep:measures.low,maxStep:measures.high,seconds:(performance.now()-start)/1000}
 stats.push(report);console.log(report)
 if(process.env.DIAGNOSTICS)writeFileSync(room+'.json',JSON.stringify(samples))
}
const header='// Generated from Vigilant.glb by trace-static.mjs. Do not edit.\n'
writeFileSync('cabin-transfer.js',header+'export const source='+JSON.stringify(fingerprint)+'\nexport const maps='+JSON.stringify(maps)+'\n')
writeFileSync('static-report.json',JSON.stringify({fingerprint,rays,stats},null,2))
