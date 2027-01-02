// Caldera beyond the fence. A viaduct fills the middle distance, housing
// climbs the rim behind it and one road leads to the relay tower. One draw
// for the built ground, one for a tram and one for every distant light.
import * as T from 'three'
import {worlds} from './worlds.js'
import {lampCount,lamp,sequence} from './apron.js'

const townVertex=`
 attribute vec3 tint;
 attribute vec4 front;
 varying vec3 vTint,vN;
 varying vec4 vFront;
 varying float vReach;
 void main(){
   vec4 eye=modelViewMatrix*vec4(position,1.);
   vTint=tint;vFront=front;vN=mat3(modelMatrix)*normal;vReach=-eye.z;
   gl_Position=projectionMatrix*eye;
 }
`
// Window bays are 3.6 by 3.2 m. Beyond the point where a pane is a pixel the
// pattern resolves to its own average, so it cannot crawl while orbiting.
const townFragment=`
 uniform vec3 mist,portSun,portKey;
 uniform float haze;
 varying vec3 vTint,vN;
 varying vec4 vFront;
 varying float vReach;
 float hash(vec2 p){return fract(sin(dot(p,vec2(41.37,289.13)))*23758.53);}
 void main(){
   vec3 n=normalize(vN);
   vec3 light=vec3(.1,.13,.195)*(.62+.38*n.y)+portKey*max(0.,dot(n,portSun));
   vec3 colour=vTint*light;
   vec2 bay=vFront.xy/vec2(3.6,3.2),wide=max(fwidth(bay),vec2(.001)),q=fract(bay),cell=floor(bay);
   if(vFront.w>0.){
     vec2 m=smoothstep(vec2(.15,.3)-wide,vec2(.15,.3)+wide,q)*(1.-smoothstep(vec2(.85,.8)-wide,vec2(.85,.8)+wide,q));
     float pane=m.x*m.y,home=hash(cell+vFront.z),room=hash(cell*1.7+vFront.z+4.1);
     float lit=step(1.-vFront.w,home)*(.3+.7*room);
     colour=mix(colour,vec3(.012,.018,.026),.72*pane);
     colour+=mix(vec3(1.,.57,.25),vec3(.63,.8,1.),step(.84,room))*lit*pane*.95;
     if(vFront.w>1.5)colour=vTint*.9;
   }
   colour=mix(mist,colour,exp(-haze*haze*vReach*vReach));
   gl_FragColor=vec4(colour,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }
`
const sparkVertex=`
 attribute vec4 glow,beat;
 attribute vec3 to;
 uniform float seconds,view,haze,portLamp[${lampCount}];
 varying vec4 vGlow;
 void main(){
   // Beat holds lamp channel, mode, phase and rate. Modes: 0 steady,
   // 1 slow obstruction flash, 2 approach sequence, 3 road traffic.
   float t=fract(seconds*beat.w+beat.z),level=portLamp[int(beat.x+.5)];
   vec3 p=position;
   if(beat.y>2.5){p=mix(position,to,t);level*=smoothstep(0.,.03,t)*(1.-smoothstep(.97,1.,t));}
   else if(beat.y>1.5)level*=.1+1.6*(1.-smoothstep(.03,.1,t));
   else if(beat.y>.5)level*=.04+smoothstep(0.,.1,t)*(1.-smoothstep(.34,.52,t));
   vec4 eye=modelViewMatrix*vec4(p,1.);
   float size=glow.w*projectionMatrix[1][1]*view/max(.1,-eye.z);
   gl_Position=projectionMatrix*eye;
   gl_PointSize=clamp(size,1.6,60.);
   float through=exp(-.24*haze*haze*eye.z*eye.z);
   vGlow=vec4(glow.rgb,level*through*min(1.,size*size/2.56));
 }
`
const sparkFragment=`
 varying vec4 vGlow;
 void main(){
   vec2 q=2.*gl_PointCoord-1.;
   float r=dot(q,q);
   if(r>1.||vGlow.a<.002)discard;
   float core=exp(-9.*r)+.24*exp(-2.4*r)*(1.-r);
   gl_FragColor=vec4(mix(vGlow.rgb,vec3(1.),.55*exp(-18.*r)),min(1.,core*vGlow.a));
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }
`
const colour=new T.Color()
function masonry(){
 const pos=[],nor=[],tint=[],front=[],index=[],frame=new T.Matrix4(),p=new T.Vector3(),n=new T.Vector3()
 let rgb=[1,1,1],seed=0
 const kit={
   at(x,y,z,turn=0){frame.makeRotationY(turn).setPosition(x,y,z);return kit},
   paint(hex,id=0){colour.set(hex);rgb=[colour.r,colour.g,colour.b];seed=id;return kit},
   vertex(x,y,z,a,b,c,u=0,v=0,lit=0){
     p.set(x,y,z).applyMatrix4(frame);n.set(a,b,c).transformDirection(frame)
     pos.push(p.x,p.y,p.z);nor.push(n.x,n.y,n.z);tint.push(...rgb);front.push(u,v,seed,lit)
     return pos.length/3-1
   },
   quad(a,b,c,d){index.push(a,b,c,a,c,d);return kit},
   // A block standing on y0. Its sides can carry rows of windows.
   block(x,y0,z,w,h,d,lit=0){
     const u=w/2,v=d/2
     for(const [ax,az,bx,bz,nx,nz,l] of [[-u,v,u,v,0,1,w],[u,v,u,-v,1,0,d],[u,-v,-u,-v,0,-1,w],[-u,-v,-u,v,-1,0,d]]){
       kit.quad(kit.vertex(x+ax,y0,z+az,nx,0,nz,0,0,lit),kit.vertex(x+bx,y0,z+bz,nx,0,nz,l,0,lit),
         kit.vertex(x+bx,y0+h,z+bz,nx,0,nz,l,h,lit),kit.vertex(x+ax,y0+h,z+az,nx,0,nz,0,h,lit))
     }
     return kit.quad(kit.vertex(x-u,y0+h,z+v,0,1,0),kit.vertex(x+u,y0+h,z+v,0,1,0),kit.vertex(x+u,y0+h,z-v,0,1,0),kit.vertex(x-u,y0+h,z-v,0,1,0))
   },
   // The harbour builds in vaults and drums. Both read from a long way off.
   vault(x,y0,z,w,rise,d,seg=8){
     const ring=i=>{const a=Math.PI*i/seg;return [Math.cos(a),Math.sin(a)]}
     for(let i=0;i<seg;i++){
       const [c,s]=ring(i),[e,f]=ring(i+1),u=w/2,v=d/2
       kit.quad(kit.vertex(x+u,y0+s*rise,z+c*v,0,s,c),kit.vertex(x+u,y0+f*rise,z+e*v,0,f,e),kit.vertex(x-u,y0+f*rise,z+e*v,0,f,e),kit.vertex(x-u,y0+s*rise,z+c*v,0,s,c))
       for(const q of [1,-1]){
         const a=kit.vertex(x+u*q,y0,z,q,0,0),b=kit.vertex(x+u*q,y0+s*rise,z+c*v,q,0,0),g=kit.vertex(x+u*q,y0+f*rise,z+e*v,q,0,0)
         if(q>0)index.push(a,g,b)
         else index.push(a,b,g)
       }
     }
     return kit
   },
   drum(x,y0,z,r,h,lit=0,top=r,seg=14){
     for(let i=0;i<seg;i++){
       const a=2*Math.PI*i/seg,b=2*Math.PI*(i+1)/seg,c=Math.cos(a),s=Math.sin(a),e=Math.cos(b),f=Math.sin(b),l=2*Math.PI*r/seg
       kit.quad(kit.vertex(x+r*c,y0,z+r*s,c,0,s,i*l,0,lit),kit.vertex(x+top*c,y0+h,z+top*s,c,0,s,i*l,h,lit),
         kit.vertex(x+top*e,y0+h,z+top*f,e,0,f,i*l+l,h,lit),kit.vertex(x+r*e,y0,z+r*f,e,0,f,i*l+l,0,lit))
       index.push(kit.vertex(x,y0+h,z,0,1,0),kit.vertex(x+top*e,y0+h,z+top*f,0,1,0),kit.vertex(x+top*c,y0+h,z+top*s,0,1,0))
     }
     return kit
   },
   bar(a,b,r){
     const d=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize(),u=new T.Vector3(0,Math.abs(d.y)>.9?0:1,Math.abs(d.y)>.9?1:0).cross(d).normalize(),v=new T.Vector3().crossVectors(d,u)
     const ring=q=>[0,1,2,3].map(i=>{
       const c=[1,0,-1,0][i],s=[0,1,0,-1][i],x=u.x*c+v.x*s,y=u.y*c+v.y*s,z=u.z*c+v.z*s
       return kit.vertex(q[0]+r*x,q[1]+r*y,q[2]+r*z,x,y,z)
     })
     const A=ring(a),B=ring(b)
     for(let i=0;i<4;i++){const j=(i+1)%4;kit.quad(A[i],A[j],B[j],B[i])}
     return kit
   },
   build(){
     const g=new T.BufferGeometry()
     g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
     g.setAttribute('normal',new T.Float32BufferAttribute(nor,3))
     g.setAttribute('tint',new T.Float32BufferAttribute(tint,3))
     g.setAttribute('front',new T.Float32BufferAttribute(front,4))
     g.setIndex(new T.BufferAttribute(pos.length/3>65535?new Uint32Array(index):new Uint16Array(index),1))
     return g
   }
 }
 return kit
}
export function sparks(){
 const pos=[],to=[],glow=[],beat=[]
 const list={
   // Radius in metres. Traffic supplies an end point and a rate.
   add(x,y,z,hex,size,{channel=lamp.steady,mode=0,phase=0,rate=0,end}={}){
     colour.set(hex)
     pos.push(x,y,z);to.push(...(end||[x,y,z]));glow.push(colour.r,colour.g,colour.b,size);beat.push(channel,mode,phase,rate)
     return list
   },
   build(){
     const g=new T.BufferGeometry()
     g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('to',new T.Float32BufferAttribute(to,3))
     g.setAttribute('glow',new T.Float32BufferAttribute(glow,4));g.setAttribute('beat',new T.Float32BufferAttribute(beat,4))
     return g
   }
 }
 return list
}

// Rim of the old caldera. It rises outside the working port and covers the
// square edge of the concrete. Left and right of the town it falls away.
const hill=(t,c,w)=>Math.exp(-(((t-c)/w)**2))
const rise=t=>35*hill(t,1.2,.31)+13*hill(t,.64,.17)+11*hill(t,1.83,.2)+6*hill(t,-1.5,.5)+4*hill(t,2.9,.4)+2.4
const swell=(t,r)=>.5+.5*Math.sin(t*23+r*.031)*Math.sin(t*9.3-r*.047+1.3)
function rim(t,r){
 if(r>353)return -1
 const climb=Math.min(1,Math.max(0,(r-206)/112)),bench=climb*climb*(3-2*climb)
 return rise(t)*bench*(.8+.34*swell(t,r))-.06
}
const polar=(t,r)=>[r*Math.sin(t),40+r*Math.cos(t)]
// Viaduct line, clear of the perimeter by at least twenty-five metres.
const rail={x:78,z:-130,u:.1228,v:.9924,length:350,height:8.6}
const railAt=s=>[rail.x+rail.u*s,rail.z+rail.v*s]

export function makeCity(group,finish,list){
 // The town mixes air before tone mapping. Use the linear dusk colour
 // and the same sun as the apron, including on the bridge feeds.
 const w=worlds.berth,kit=masonry(),random=sequence(0x51a09e)
 const uniforms={mist:{value:new T.Color().fromArray(w.fog)},haze:finish.haze,
   portSun:{value:w.sun},portKey:{value:new T.Color().fromArray(w.key).multiplyScalar(.5)}}
 // Terrain. Triangles stay broad: this is a silhouette with a few benches.
 const around=132,out=[206,219,234,250,266,283,302,324,352,368]
 kit.at(0,0,0)
 let previous
 for(let i=0;i<=around;i++){
   const t=-Math.PI+2*Math.PI*i/around,row=out.map(r=>{
     const [x,z]=polar(t,r),e=.012,[a,b]=polar(t+e,r),[c,d]=polar(t,r-4),y=rim(t,r)
     const one=new T.Vector3(a-x,rim(t+e,r)-y,b-z),two=new T.Vector3(x-c,y-rim(t,r-4),z-d),n=two.cross(one).normalize()
     if(n.y<0)n.negate()
     const band=.7+.5*swell(t*1.7,r*2.3)
     kit.paint(0x4a423d);colour.multiplyScalar(band)
     kit.paint('#'+colour.getHexString())
     return kit.vertex(x,y,z,n.x,n.y,n.z)
   })
   if(previous)for(let j=1;j<row.length;j++)kit.quad(previous[j-1],previous[j],row[j],row[j-1])
   previous=row
 }

 // Housing keeps to two benches. Blocks face the port and share stair drums.
 const homes=[[.74,232,34,4,0],[.89,229,42,5,1],[1.05,231,30,4,2],[1.18,228,46,6,3],[1.36,232,36,5,4],[1.52,229,28,3,5],
   [.97,262,30,4,6],[1.11,259,38,6,7],[1.27,262,32,5,8],[1.43,260,26,4,9],[1.34,288,24,4,10]]
 for(const [t,r,w,floors,id] of homes){
   const [x,z]=polar(t,r),h=floors*3.2,y=rim(t,r)-2.4
   kit.at(x,y,z,t+Math.PI).paint([0x77786f,0x5f6c69,0x837a6b][id%3],id*7.3)
   kit.block(0,0,0,w,h+2.4,11,id%4===3?.34:.44).vault(0,h+2.4,0,w,2.1,11)
   kit.paint(0x2f5751,id*3.1+50).drum(w/2+2.1,0,2.4,3.3,h+6,.66)
   kit.paint(0x565b5c).block(-w*.2,h+4,0,3.2,1.9,3)
   if(id%3===1)kit.paint(0x6c736f,id).block(-w/2-5,0,1.5,9,h*.55+2.4,9,.4).vault(-w/2-5,h*.55+2.4,1.5,9,1.6,9)
 }
 // The public hall spends its money on glass. The water drum marks its end.
 {
   const [x,z]=polar(1.13,207);kit.at(x,0,z,1.13+Math.PI)
   kit.paint(0x77786f,91).block(0,0,0,74,1.1,15).paint(0x3c5f59,92).block(0,1.1,0,71,6.4,12,.97).paint(0x8b8a7f).vault(0,7.5,0,76,3.3,16,10)
   for(let i=-5;i<=5;i++)kit.paint(0x2f5751).block(i*7,1.1,6.5,.7,6.6,.9)
   kit.paint(0x8a8a80).drum(48,0,-4,.9,17).drum(48,17,-4,3,2,0,5.6).drum(48,19,-4,5.6,5).paint(0x2f5751).drum(48,21,-4,5.72,1.3)
 }

 // Viaduct, tapered piers and a low parapet.
 const turn=Math.atan2(rail.u,rail.v)
 {
   const [mx,mz]=railAt(rail.length/2)
   kit.at(mx,rail.height,mz,turn).paint(0x6f7371).block(0,-1.1,0,5.2,.9,rail.length).paint(0x868982).block(-2.5,-.2,0,.22,.95,rail.length).block(2.5,-.2,0,.22,.95,rail.length)
   kit.paint(0x40484a).block(0,-.2,0,1.3,.34,rail.length)
   for(let s=14;s<rail.length;s+=25){
     const [x,z]=railAt(s)
     kit.at(x,0,z,turn).paint(0x6a6e6c).drum(0,0,0,1.15,5.9,0,.92,10).drum(0,5.9,0,.92,1.6,0,2.35,10)
   }
 }
 // A three-legged relay mast with real ties. Its base is on the crest bench.
 const [tx,tz]=polar(1.2,296),ty=rim(1.2,296)-1
 kit.at(tx,ty,tz).paint(0x7d8483)
 const leg=(i,y)=>{const a=i*Math.PI*2/3+.4,r=3.7-2.9*y/35;return [r*Math.cos(a),y,r*Math.sin(a)]}
 for(let i=0;i<3;i++)for(let y=0;y<35;y+=5){
   kit.bar(leg(i,y),leg(i,y+5),.24).bar(leg(i,y+5),leg((i+1)%3,y+5),.13).bar(leg(i,y),leg((i+1)%3,y+5),.11)
 }
 kit.bar([0,35,0],[0,43,0],.15).paint(0xa7aaa2).drum(1.2,23,0,1.6,.7).drum(-1,29,.8,1.2,.6).paint(0x5f6c69,120).block(8,-1,2,8,5,6,.6)

 // One road from the gate. It switches back twice before the mast.
 const gate=[74,106],way=[[...gate],[96,126],[128,139],...[[.83,202],[.94,214],[1.07,218],[1.24,219],[1.41,222],[1.58,238],[1.5,250],[1.36,250],[1.21,274],[1.3,279],[1.24,291]].map(v=>polar(...v))]
 const ground=(x,z)=>{const r=Math.hypot(x,z-40);return r<206?0:Math.max(0,rim(Math.atan2(x,z-40),r))}
 const curve=new T.CatmullRomCurve3(way.map(([x,z])=>new T.Vector3(x,0,z))).getSpacedPoints(72)
 kit.at(0,0,0).paint(0x35383a)
 let edge
 curve.forEach((p,i)=>{
   const a=curve[Math.max(0,i-1)],b=curve[Math.min(72,i+1)],l=Math.hypot(b.x-a.x,b.z-a.z)||1,u=(b.z-a.z)/l*3.1,v=-(b.x-a.x)/l*3.1
   p.y=ground(p.x,p.z)+.34
   const next=[kit.vertex(p.x+u,p.y,p.z+v,0,1,0),kit.vertex(p.x-u,p.y,p.z-v,0,1,0)]
   if(edge)kit.quad(edge[0],edge[1],next[1],next[0])
   edge=next
   if(i%3===1)list.add(p.x+u*1.25,p.y+6.4,p.z+v*1.25,0xffb066,1.05)
 })
 for(let i=0;i<curve.length-9;i+=9){
   const a=curve[i],b=curve[i+9],end=[b.x,b.y+.8,b.z]
   // Each vehicle covers one visible leg, out with red lamps and back with white.
   if(i%18===0)list.add(a.x,a.y+.8,a.z,0xff3a24,.42,{mode:3,phase:random(),rate:.034,end})
   else list.add(b.x,b.y+.8,b.z,0xfff0d2,.68,{mode:3,phase:random(),rate:.031,end:[a.x,a.y+.8,a.z]})
 }
 list.add(tx,ty+43.4,tz,0xff3322,1.5,{mode:1,rate:.5}).add(tx,ty+22,tz,0xff3322,.95,{mode:1,phase:.5,rate:.5})
 for(let i=-4;i<=4;i++){const [x,z]=polar(1.13,199);list.add(x+i*8*Math.cos(1.13),3.1,z-i*8*Math.sin(1.13),0xffd29a,.8)}
 // A handful of lower lights across the floor, grouped around real yards.
 for(const [cx,cz,n,spread,hex] of [[150,18,8,24,0xffc079],[-170,120,7,22,0xcfe2f4],[-185,-20,5,17,0xffc079],[40,-196,5,14,0xcfe2f4]]){
   for(let i=0;i<n;i++)list.add(cx+(random()-.5)*2*spread,4.5+random()*5,cz+(random()-.5)*2*spread,hex,.62+.3*random())
   kit.at(cx,0,cz,cx>0?-.5:.45).paint(0x666b69,cx).block(0,0,0,spread*.9,7,11,.14).vault(0,7,0,spread*.9,2.6,11).paint(0x747770).drum(-spread*.72,0,3,4.1,8.6).drum(-spread*.72,8.6,3,4.1,1.1,0,1)
 }

 const material=new T.ShaderMaterial({vertexShader:townVertex,fragmentShader:townFragment,uniforms})
 const town=new T.Mesh(kit.build(),material)
 town.name='Caldera rim and town'
 // Two rounded cars, 31 m in all, with one continuous window line.
 const cars=masonry()
 for(const z of [-7.9,7.9])cars.at(0,0,z).paint(0xa9a798,z+20).block(0,.5,0,2.5,1.1,14.8).paint(0xe0b275).block(0,1.6,0,2.46,1.05,14.5,2).paint(0xa9a798).block(0,2.65,0,2.5,.5,14.8).block(0,3.15,0,2,.2,14)
 const tram=new T.Mesh(cars.build(),material)
 tram.name='Rim tram';tram.rotation.y=turn;tram.visible=false
 for(const o of [town,tram]){o.raycast=()=>{};group.add(o)}
 return {
   material,uniforms,
   update(time){
     // A crossing takes 27 seconds and comes round every 84.
     const t=time%84,s=t*13
     tram.visible=s<rail.length
     if(tram.visible)tram.position.set(rail.x+rail.u*s,rail.height+.12,rail.z+rail.v*s)
   },
   dispose(){town.geometry.dispose();tram.geometry.dispose();material.dispose()}
 }
}

// The assigned lane, its bearing mast and a short approach. Solid parts go
// into the shared fixed plant. All of it is forward of the walking area.
export function approach(kit,list){
 const x=8.5,z=-64
 kit.finish('plinth').cyl(x,.3,z,1.5,.6,'y',24,undefined,.06)
 kit.finish('zinc').cyl(x,7.2,z,.34,13.2,'y',20,.24).finish('basalt').box(x+.42,1.5,z,.2,1,.44,.03)
 kit.finish('verd').box(x,12.1,z,4.5,4.5,.34,.07)
 kit.print(x,12.1,z+.176,4.1,4.1,kit.region.nine).print(x,12.1,z-.176,4.1,4.1,kit.region.nine,Math.PI)
 kit.finish('zinc').box(x,14.55,z+.5,4.5,.1,1.1,.02).lamp(0xfff0d4,lamp.steady,2.4).box(x,14.47,z+.84,3.9,.035,.14,.004)
 // Three stacked lanterns, aligned with the captain's forward picture.
 kit.finish('basalt').box(x,8.1,z+.34,.92,2.5,.3,.05)
 for(const [i,hex,channel] of [[0,0xff3b26,lamp.hold],[1,0xffa62d,lamp.service],[2,0x54e39a,lamp.clear]]){
   const y=8.84-i*.74
   kit.finish('basalt').turn(x,y,z+.49,[[.3,0],[.33,.02],[.33,.22],[.3,.22],[.28,.04]],20,'z')
   kit.lamp(hex,channel,3.4).cyl(x,y,z+.51,.255,.03,'z',20)
   list.add(x,y,z+.72,hex,.95,{channel})
 }
 for(let i=0;i<9;i++){
   const u=-44-i*14
   for(const s of i===0?[-9,-6,6,9]:[-9,9]){
     kit.finish('ochre').cyl(s,.05,u,.17,.1,'y',14)
     list.add(s,.24,u,i===0?0x6ee6a4:0xe9f2ff,.5)
   }
   kit.finish('ochre').cyl(0,.05,u,.17,.1,'y',14)
   list.add(0,.3,u,0xf4f8ff,.95,{channel:lamp.hold,mode:2,phase:i/9,rate:.9})
 }
}
export function makeSparks(list,finish,seconds){
 const view={value:405}
 const points=new T.Points(list.build(),new T.ShaderMaterial({vertexShader:sparkVertex,fragmentShader:sparkFragment,
   uniforms:{seconds,view,haze:finish.haze,portLamp:{value:finish.levels}},transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
 points.name='Caldera lights';points.frustumCulled=false;points.raycast=()=>{};points.renderOrder=6
 points.onBeforeRender=renderer=>{const target=renderer.getRenderTarget();view.value=.5*(target?target.height:renderer.domElement.height)}
 return points
}
