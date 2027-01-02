import {BufferAttribute,DataTexture,LinearFilter,LinearMipmapLinearFilter} from 'three'

// The blank sheet faces of the ship's internal panelling carry one common
// stamping schedule. Key it to the actual joined face islands so cutaways,
// shadows, picks and the travel of both sliding leaves keep the GLB surface.
const sole=[0,0,1024,1024],cover=[0,1024,1024,1024],leaf=[1024,0,512,1696],
      post=[1536,0,512,1056],returnAir=[1536,1056,512,640],kick=[1024,1696,1024,352]

const plates=[sole,cover,leaf,post,returnAir,kick]

// Running mean over 2r+1 texels along the rows, then down the columns.
function soften(h,n,r,t){
  const k=1/(2*r+1),last=n-1
  for(const [from,to,step,line] of [[h,t,1,n],[t,h,n,1]])for(let j=0;j<n;j++){
    const o=j*line
    let sum=0
    for(let i=-r;i<=r;i++)sum+=from[o+Math.min(last,Math.max(0,i))*step]
    for(let i=0;i<n;i++){
      to[o+i*step]=sum*k
      sum+=from[o+Math.min(last,i+r+1)*step]-from[o+Math.max(0,i-r)*step]
    }
  }
  return h
}

// R stores die depth, G the ratio of paint to substrate, B the finish.
// Derive two tangent slopes at bake time, then upload just one RGBA texture.
export function pressBulkheads(canvas=document.createElement('canvas')){
  const size=2048
  canvas.width=canvas.height=size
  const c=canvas.getContext('2d',{willReadFrequently:true})
  // A formed edge wears the same paint as the sheet. It shows by its radius
  // and the shade at its foot, so no lip is drawn pale or rubbed to metal.
  const flat='#808000',reveal='#1d1600',edge='#b68600',lip='#ab8600',well='#594b16'
  function box(x,y,w,h,r,ink){
    c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=ink;c.fill()
  }
  function dot(x,y,r,ink){
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=ink;c.fill()
  }
  // Flush machine screws with a drive recess. The head is 10 mm across on a
  // metre of sheet, where the old slotted ones were the size of a coin.
  function screw(x,y,r=9){
    r*=.56
    dot(x,y,r+1.5,'#6a660a');dot(x,y,r,reveal)
    dot(x,y,r-1,'#87afbb');dot(x,y,r-1.8,'#758eaf')
    dot(x,y,r*.34,'#392b42')
  }
  function seam(x,y,w,h,r,inner=flat){
    box(x-3,y-3,w+6,h+6,r+3,'#797100')
    box(x,y,w,h,r,edge)
    box(x+2,y+2,w-4,h-4,r-2,reveal)
    box(x+6,y+6,w-12,h-12,r-6,lip)
    box(x+9,y+9,w-18,h-18,r-9,inner)
  }
  function flange(w,h,spans=1){
    box(0,0,w,h,0,'#848000')
    box(9,9,w-18,h-18,9,'#513a0a')
    box(13,13,w-26,h-26,7,'#95926c')
    box(16,16,w-32,h-32,7,'#6e746c')
    box(22,22,w-44,h-44,7,edge)
    box(25,25,w-50,h-50,6,flat)
    // Screws run down both side flanges, at the corners and at each span between.
    for(const x of [46,w-46])for(let k=0;k<=spans;k++)screw(x,46+k*(h-92)/spans)
  }
  function tray(sheet,draw){
    const [x,y,w,h]=sheet
    c.save();c.translate(x,y);draw(w,h);c.restore()
  }
  function vent(x,y,w,n){
    const h=n*14+44
    seam(x,y,w,h,15,'#657733')
    for(const u of [x+20,x+w-20])for(const v of [y+20,y+h-20])screw(u,v,6)
    for(let j=0;j<n;j++){
      const v=y+24+j*14
      box(x+37,v,w-74,9,4,'#170c00')
      box(x+38,v+8,w-76,2,1,'#a39a23')
      box(x+38,v,w-76,2,1,'#352300')
    }
    box(x+w*.5-5,y+20,10,h-40,2,'#727328')
  }
  function swage(x,y,w,h,r){
    box(x-2,y-2,w+4,h+4,r+2,'#918600')
    box(x,y,w,h,r,'#696600')
    box(x+5,y+5,w-10,h-10,r-5,'#556600')
    box(x+10,y+10,w-20,h-20,r-10,'#566600')
  }
  // Deck plates. The outer track is continuous around each real tile.
  tray(sole,(w,h)=>{
    flange(w,h)
    seam(80,68,w-160,h-136,28,'#707300')
    box(100,88,w-200,h-176,15,'#715f00')
    // A bonded nonslip field dies back into the aluminium extrusion.
    for(let y=104;y<915;y+=6)box(108,y,w-216,1,.5,'#696a00')
    for(const x of [48,w-48]){
      for(const y of [245,h-245])screw(x,y,9)
      box(x-10,h/2-145,20,290,6,'#604700')
      box(x-7,h/2-142,14,284,5,'#667d74')
      for(let i=-10;i<=10;i++)box(x-6,h/2+12*i,12,4,1,'#372e00')
    }
    for(const x of [125,w-125])for(const y of [111,h-111])screw(x,y,8)
  })
  // Broad removable sheets and deckhead access.
  tray(cover,(w,h)=>{
    // A broad sheet drums unless it is held a forearm apart.
    flange(w,h,4)
    swage(89,86,w-178,h-172,55)
    for(const x of [46,w-46])for(const y of [204,h-244]){
      box(x-7,y,14,40,6,well);box(x-5,y+2,10,36,5,'#85778c')
      box(x-4,y+6,8,4,1,reveal)
    }
    for(const y of [109,h-127])box(w/2-102,y,204,18,8,'#545600')
  })
  // The middle band of each leaf is reserved for the existing hardware.
  tray(leaf,(w,h)=>{
    flange(w,h,2)
    swage(70,96,w-140,476,44)
    for(const x of [42,w-42])for(const y of [305,525,h-425,h-233])screw(x,y,8)
    swage(70,h-585,w-140,378,38)
    seam(35,h-174,w-70,99,14,'#627491')
    for(const x of [58,w-58])screw(x,h-125)
    for(let i=0;i<4;i++)box(88,h-153+i*16,w-176,7,3,'#403b27')
    for(const x of [78,w-78])box(x-6,654,12,110,3,well)
  })
  tray(post,(w,h)=>{
    flange(w,h,2);swage(63,87,w-126,h-174,33)
    for(const x of [46,w-46])for(const y of [203,h-203])screw(x,y,7)
    for(let j=0;j<3;j++)box(w/2-116,128+j*13,232,6,3,'#493600')
  })
  tray(returnAir,(w,h)=>{
    flange(w,h)
    vent(69,h-236,w-138,10)
    swage(65,82,w-130,257,37)
  })
  tray(kick,(w,h)=>{
    flange(w,h)
    swage(103,64,w-206,h-128,36)
    for(const y of [95,124,153,182,211,240])box(155,y,w-310,12,6,'#424014')
  })
  const pixels=c.getImageData(0,0,size,size).data
  canvas.width=canvas.height=1
  // A die leaves a radius, never a cliff one texel wide. Round the depth
  // before taking its slope. A wider mean then shades the foot of each step
  // and the bottom of each gap, where the sheet stands in its own light.
  const depth=new Float32Array(size*size),spare=new Float32Array(size*size)
  for(let i=0;i<depth.length;i++)depth[i]=pixels[4*i]
  soften(soften(depth,size,1,spare),size,1,spare)
  const around=soften(depth.slice(),size,9,spare)
  // Each result depends only on its own paint and finish channels plus
  // the two depth fields. Reuse the 16 MiB readback for the upload.
  for(let i=0,p=0;i<depth.length;i++,p+=4){
    // Twice the old gain over twice the width keeps the steepest slope as it was.
    pixels[p+3]=pixels[p+2]
    pixels[p+2]=pixels[p+1]*Math.min(1.04,Math.max(.5,1-.008*(around[i]-depth[i])))
    pixels[p]=128+((depth[i-1]??128)-(depth[i+1]??128))*1.6
    pixels[p+1]=128+((depth[i-size]??128)-(depth[i+size]??128))*1.6
  }
  const map=new DataTexture(new Uint8Array(pixels.buffer,pixels.byteOffset,pixels.byteLength),size,size)
  map.magFilter=LinearFilter
  map.minFilter=LinearMipmapLinearFilter
  map.generateMipmaps=true;map.anisotropy=4;map.needsUpdate=true
  return map
}

// Mesh compression subdivides the old planar faces into irregular triangles
// for baked ambient occlusion. Reassemble by shared vertices, never by
// coincident positions (opposite sides of seals can be millimetres apart).
function project(geometry,stock,gate){
  const {position:p,normal}=geometry.attributes
  const index=geometry.index?.array
  if(!index||!normal||p.count<4)return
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
      if((stock==='floor'||stock==='tile'&&[-2.86,-.31,1.57].some(y=>Math.abs(y-bounds[j+1])<.005))&&normal.getY(i)>.99)sheet=sole
      else if(stock==='tile'&&normal.getY(i)<-.99)sheet=w<h*.68?post:cover
    }else if(gate){
      if(h>1.68&&w<.87)sheet=leaf
      else if(h<1.1&&w<.68)sheet=post
    }else if(w>h*2.2)sheet=kick
    else if(h>w*2.9)sheet=leaf
    else if(h>w*1.62)sheet=post
    else if(seed%4===0&&w<=1.28&&h<1.55&&w<=1.33*h&&['tile','frame','rib'].includes(stock))sheet=returnAir
    else sheet=cover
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
    const vec4 schedule[6]=vec4[6](${plates.map(rect=>'vec4('+rect.join(',')+')').join(',')});
    vec4 stamp=schedule[int(clamp(round(vTrimUV.z),0.,5.))];
    vec2 origin=stamp.xy,size=stamp.zw;
    vec2 at=vTrimUV.xy;
    vec2 side=step(.5,at);
    vec2 inset=abs(side-at);
    vec2 factor=clamp(vec2(vTrimUV.w,1./max(.01,vTrimUV.w)),1.,2.2);
    vec2 border=vec2(62.)/size;
    vec2 edge=min(inset*factor, border+(inset-border/factor)*(.5-border)/(.5-border/factor));
    vec2 address=(origin+4.+abs(side-edge)*(size-8.))*(1./2048.);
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
      if(!stock||original.map||original.normalMap||original.emissive.getHex()||!project(mesh.geometry,stock,tags.gate))return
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
