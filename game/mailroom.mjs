// DSS Sable • interstation post and photographic survey deck.
// +Z is towards the boarding collar. A fitting's local +Z faces its reader.
import {seedRandom} from './math.mjs'
import {edges,grit,weather} from './surface.mjs'

const pi=Math.PI, half=pi/2, tau=pi*2, both=[-1,1]
const ink=0x14171a, coal=0x25282b, steel=0x474d51, tin=0x787f80, silver=0x9ba19e
const enamel=0xb3b3a2, milk=0xd6cdb3, teal=0x2f5553, jade=0x4a7069, sea=0x23393b
const brass=0x92704a, gold=0xbd9862, copper=0x7f5240, brown=0x4c3127, ox=0x6e2f27
const signal=0xc0592f, safety=0xb07a3c, blue=0x3c5470, cord=0x2a1f21, wine=0x4b2a2e
const warm=0xffcd88, cream=0xffebc2, polar=0x99ddff, green=0x8af3c8, ruby=0xff3524
const glow=(hex,gain=1,layer='lamps')=>({hex,gain,layer})
const service=(hex=cream,gain=2.6)=>glow(hex,gain,'service')
const glint=glow(0xc7ffdc,2.3,'silk')
const smooth=t=>t<=0 ? 0 : t>=1 ? 1 : t*t*(3-2*t)
const two=n=>String(n).padStart(2,'0')
const carouselZ=-71.5
const instruments=[
  ['switchboard','Emergency bus',-2.36,1.54,-56.65],
  ['post','Dead letter office',0,1.36,-65.58],
  ['darkroom','Plate archive',-24.31,1.59,-76],
  ['wire','Listening booth',0,1.53,-99.42]
]

function texture(T,pixels,w,h,srgb=false) {
  const map=new T.DataTexture(pixels,w,h)
  if (srgb) map.colorSpace=T.SRGBColorSpace
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.anisotropy=4
  map.generateMipmaps=map.needsUpdate=true
  return map
}

// All impressions share a sheet, including the address sides of the mail
// and the images on the glass. Coordinates below run up from the left foot.
const tiles=['letter','seal','airmail','tape','saturn','exposure','negative','dots',
  'deck','panel','felt','slats','clock','coil','serial','crest',
  'gouge','soot','mesh','canvas']
const span=160, gutter=4, pitch=span+2*gutter, width=4*pitch, height=5*pitch
function impressions(T,seed) {
  const rand=seedRandom(seed^0x5341424c)
  const sheet=new Uint8Array(width*height*4)
  let origin
  function put(x,y,c,opacity=255) {
    if (x<0||x>=span||y<0||y>=span) return
    const i=origin+4*(width*(y|0)+(x|0))
    sheet[i]=c>>16
    sheet[i+1]=c>>8
    sheet[i+2]=c
    sheet[i+3]=opacity
  }
  function rect(x,y,w,h,c) {
    for (let j=y;j<y+h;j++) for (let i=x;i<x+w;i++) put(i,j,c)
  }
  function line(x,y,u,v,c,r=1) {
    const n=Math.ceil(Math.max(Math.abs(u-x),Math.abs(v-y)))||1
    for (let i=0;i<=n;i++) rect(x+(u-x)*i/n,y+(v-y)*i/n,r,r,c)
  }
  function arc(x,y,r,h,c,slope=0,pen=1,start=0,end=tau) {
    for (let a=start;a<end;a+=.71/r) {
      const dx=r*Math.cos(a)
      rect(x+dx,y+h*Math.sin(a)+dx*slope,pen,pen,c)
    }
  }
  function grain(power) {
    for (let y=0;y<span;y++) {
      const scan=rand()*power*.2
      for (let x=0;x<span;x++) {
        const j=origin+4*(width*y+x)
        const dust=(rand()-.56)*power+scan
        for (let k=0;k<3;k++) sheet[j+k]=Math.min(255,Math.max(0,sheet[j+k]+dust))
      }
    }
  }
  function hand(x,y,n,c) {
    let v=y
    for (let i=0;i<n;i++) {
      const h=y+rand()*6+(rand()<.11?5:0)
      if (rand()>.13) line(x+i*2,v,x+i*2+2,h,c,1.5)
      v=h
    }
  }
  function frame() {
    for (const x of [6,148]) for (let y=7;y<156;y+=12) rect(x,y,6,7,milk)
    rect(16,6,128,1,tin)
    rect(16,151,128,1,tin)
    for (let i=0;i<18;i++) rect(22+6*i,9,1+rand()*4,4,brass)
  }
  for (const [index,id] of tiles.entries()) {
    origin=4*((index%4*pitch+gutter)+(Math.floor(index/4)*pitch+gutter)*width)
    if (index<4) {
      rect(0,0,160,160,id==='tape'?0xe7c896:0xfff4d6)
      if (id==='seal') {
        for (const x of [0,159]) {
          line(x,0,80,99,0xb88a68,2)
          line(x,159,80,69,0xae775e,3)
          line(x,159,80,74,milk,2)
        }
        for (let i=1;i<19;i++) arc(80,72,i,i*1.4,i===16?signal:ox,0,2)
        arc(80,72,9,13,0xd77b52)
        line(75,70,85,81,gold,2)
      } else if (id==='tape') {
        for (let y=0;y<160;y+=10) for (let x=7;x<155;x+=10) {
          if (x===57||rand()<.49) rect(x,y,x===57?3:5,5,cord)
        }
      } else {
        const stamp=id==='letter'?teal:ox
        if (id==='airmail') for (let i=-8;i<166;i+=8) for (const y of [0,152]) {
          line(i,y,i+4,y+6,i%16?blue:ox,4)
        }
        rect(119,101,32,45,stamp)
        for (let i=0;i<3;i++) arc(135,122,6+3*i,6+i,milk,-.64)
        for (const r of [18,21]) arc(113,117,r,r*1.47,steel,0,1.6)
        for (let i=0;i<4;i++) for (let j=0;j<52;j++) put(52+j,105+6*i+Math.sin(j*.28)*2,steel)
        hand(9,133,28,teal)
        hand(9,121,20,steel)
        for (let i=0;i<3;i++) hand(37,72-16*i,28+rand()*22,cord)
        for (let i=0;i<38;i++) rect(69+i*2,14,rand()*1.6,rand()*9,steel)
      }
      grain(17)
    } else if (index<8) {
      // Three distinct exposures. The last has been attacked in the emulsion.
      rect(0,0,160,160,0x18141f)
      for (let i=0;i<190;i++) rect(16+rand()*126,16+rand()*130,rand()*1.5,1,silver)
      if (id==='dots') {
        for (let i=0;i<16;i++) for (let j=0;j<12;j++) {
          const c=[0x455451,0x5a5649,0xdabee5,0xd2964a,0xb9ceac][rand()*5|0]
          rect(19+i*7.65,18+j*10.7,4.5,6.5,c)
        }
      } else {
        const inverted=id==='negative', sign=inverted?1:-1
        for (let i=0;i<37;i++) {
          const r=36+i*1.25
          if (i===21||i===22||rand()<.13) continue
          arc(78,81,r,.217*r,rand()>.57?0xc78453:0xf9bd86,.44*sign)
        }
        for (let y=-36;y<36;y++) for (let x=-36;x<36;x++) {
          if (x*x+y*y>=1296) continue
          const height=Math.sqrt(1296-x*x-y*y)
          const f=Math.max(0,(x*sign*.84+y*.42-height*.19)/36)
          const k=Math.min(255,14+f*234+Math.sin((y-sign*x*.44)*.84)*f*23)
          put(78+x,81+y,(k|0)*0x010101)
        }
        for (let i=0;i<29;i++) if (i!==14&&i!==15) {
          const r=36+i*1.47
          arc(78,81,r,r*.217,rand()>.35?0xd69862:0x885540,.44*sign,1,pi,tau)
        }
        rect(0,0,16,160,ink)
        rect(144,0,16,160,ink)
        if (id==='exposure') {
          for (let j=0;j<18;j++) {
            let x=76,y=68
            const a=rand()*tau
            for (let i=0;i<22;i++) {
              const u=x+Math.sin(a)*3+rand()*4-2,v=y+Math.cos(a)*3+rand()*5-2.5
              line(x,y,u,v,rand()<.5?0xa8e6c6:milk,i<6?2:1)
              x=u
              y=v
            }
          }
        }
        if (inverted) for (let i=0;i<160;i++) for (let j=0;j<160;j++) {
          const lo=origin+4*(i+j*width)
          for (let k=0;k<3;k++) sheet[lo+k]=255-sheet[lo+k]
        }
      }
      frame()
      grain(29)
    } else if (index<12) {
      rect(0,0,160,160,0x434343)
      rect(2,2,156,156,0xf1f1f1)
      for (const i of [6,151]) {
        rect(i,6,2,147,0x999999)
        rect(6,i,147,2,0x999999)
      }
      for (let y=10;y<152;y+=id==='slats'?8:14) for (let x=10;x<152;x+=14) {
        if (id==='deck') {
          if ((x+y)%28) line(x+1,y,x+9,y+9,0x959595,3)
          else line(x+1,y+9,x+9,y,0xa0a0a0,3)
        }
        if (id==='felt') for (let i=1;i<7;i++) {
          const c=(65+i*29)*0x010101
          rect(x+6-i,y+6-i,2*i,2,c)
          rect(x+6-i,y+6-i,2,2*i,c)
        }
        if (id==='slats') rect(x,y,14,5,0x303030)
      }
      for (const x of [12,147]) for (const y of [12,147]) {
        rect(x-2,y-2,5,5,0x575757)
        line(x-1,y+1,x+1,y-1,silver)
      }
      for (let i=0;i<88;i++) {
        const x=rand()*159,y=rand()*159
        line(x,y,x+rand()*8,y+rand()*3,rand()<.6?0x999999:0xffffff)
      }
      grain(id==='felt'?41:21)
    } else if (id==='clock'||id==='coil') {
      rect(0,0,160,160,ink)
      const dial=id==='clock'
      for (let r=1;r<77;r++) {
        const c=dial?(r<67?milk:brass):(r<21?gold:r%3?copper:brown)
        arc(79,79,r,r,c,0,2)
      }
      if (dial) {
        for (let i=0;i<=40;i++) {
          const a=-.83*pi+.0415*pi*i, x=Math.sin(a), y=Math.cos(a), r=i%5?51:43
          line(79+r*x,79+r*y,79+58*x,79+58*y,i>=32?ox:ink,i%5?1:3)
        }
        line(86,70,46,119,ox,3)
        rect(75,75,9,9,ink)
        rect(63,45,33,9,steel)
      } else {
        for (let i=0;i<3;i++) {
          const a=i*tau/3
          line(77,77,76+Math.sin(a)*71,76+Math.cos(a)*71,gold,7)
        }
        arc(79,79,11,11,ink,0,2)
      }
      grain(19)
    } else if (id==='serial') {
      rect(0,0,160,160,0xfff9d0)
      for (let i=6;i<152;i+=3+rand()*4) rect(i,56,rand()*3,95,ink)
      for (let i=8;i<144;i+=10) rect(i,15,rand()*7,25,ink)
      grain(12)
    } else if (id==='crest') {
      // Sable's cancellation mark, a split circle crossed by a paper dart.
      for (let r=53;r<65;r++) arc(80,80,r,r,0xffffff,0,2,.28,tau-.45)
      for (let i=0;i<52;i++) line(3+i,59+i*.28,156,100,0xffffff,2.5)
      for (let i=0;i<27;i++) line(50+i,46+i*.55,152,95,0xffffff,2)
    } else if (id==='gouge') {
      for (let i=0;i<236;i++) {
        const x=12+120*rand(), y=6+148*rand(), d=2+19*rand()
        const c=rand()<.26?0xc0b8a4:0x372c27
        line(x,y,x+d,y+d*.17,c,i<17?3:1)
      }
      for (let i=0;i<12;i++) {
        const x=12+17*rand(), y=42+67*rand()
        line(x,y,x+94,y+17,ink,2)
        line(x,y+2,x+94,y+19,tin)
      }
    } else if (id==='soot') {
      for (let x=0;x<span;x++) {
        const tail=rand()**4*.6
        for (let y=0;y<span;y++) {
          const r=Math.hypot((x-80)/74,(y-95)/(56+71*tail))
          if (r<.62+rand()*.37) put(x,y,Math.floor(14+rand()*34+r*r*51)*0x010101)
        }
      }
    } else if (id==='mesh') {
      for (let i=-160;i<320;i+=16) for (const s of both) line(i,0,i+160*s,159,tin,1.6)
    } else {
      for (let y=0;y<span;y++) for (let x=0;x<span;x++) {
        const k=226+Math.sin(x*1.7)*11+Math.cos(y*1.5)*8-29*rand()
        put(x,y,(k|0)*0x010101)
      }
      for (let i=0;i<span;i+=7) for (const x of [5,153]) rect(x,i,2,4,0x8e7f67)
    }
    // Pad the opaque edge before mip generation to protect small mail.
    for (let y=-gutter;y<span+gutter;y++) for (let x=-gutter;x<span+gutter;x++) {
      if (x>=0&&x<span&&y>=0&&y<span) continue
      const src=origin+4*(Math.max(0,Math.min(span-1,y))*width+Math.max(0,Math.min(span-1,x)))
      sheet.copyWithin(origin+4*(y*width+x),src,src+4)
    }
  }
  return texture(T,sheet,width,height,true)
}

// Condensed sign enamel. Reuse the same type on the sort indices and hull.
const letters={
  A:'090311405359 0656', B:'09004051534404 4455574909', C:'5240100108194957',
  D:'09003052573909', E:'50000959 0444', F:'500009 0444', G:'52401001081949585434',
  H:'0009 5059 0454', I:'0040 2029 0949', J:'10505849190806',
  K:'0009 5006 2459', L:'000959', M:'0900255059', N:'09005950',
  O:'100108194958514010', P:'09004051544505', Q:'100108193948413010 3659',
  R:'09004051544505 2559', S:'524010010314445557491907',
  T:'0050 2029', U:'000819495850', V:'0004295450', W:'00081925495850',
  X:'0059 0950', Y:'002529 5025', Z:'005052070959',
  0:'100108194958514010 0752', 1:'022029 0949', 2:'021040515325070959',
  3:'005023445558491908', 4:'4049 40050656', 5:'500003435457491908',
  6:'4020020819495855441405', 7:'00505219', 8:'100103144453514010 1405081949585544',
  9:'5445140301104051563919', '-':'0454', '.':'2829', '/':'0950',
  '<':'510457','>':'015407','+':'0454 2227',':':'2223 2627'
}
const alphabet=Object.keys(letters)
function typecase(T) {
  const pixels=new Uint8Array(8*32*8*48*4).fill(255)
  for (let i=3;i<pixels.length;i+=4) pixels[i]=0
  alphabet.forEach((letter,k)=>{
    const left=k%8*32+6, top=Math.floor(k/8)*48+42
    for (const stroke of letters[letter].split(' ')) {
      let x=left+4*stroke[0], y=top-4*stroke[1]
      for (let j=2;j<stroke.length;j+=2) {
        const u=left+4*stroke[j], v=top-4*stroke[j+1]
        const a=u-x, b=v-y
        for (let i=Math.min(x,u)-3;i<=Math.max(x,u)+3;i++) {
          for (let l=Math.min(y,v)-3;l<=Math.max(y,v)+3;l++) {
            const f=Math.max(0,Math.min(1,((i-x)*a+(l-y)*b)/(a*a+b*b||1)))
            const d=Math.hypot(i-x-f*a,l-y-f*b)
            const q=(l*256+i)*4+3
            pixels[q]=Math.max(pixels[q],Math.min(255,(2.88-d)*255))
          }
        }
        x=u
        y=v
      }
    }
  })
  return texture(T,pixels,256,384)
}

function finishes(T,seed) {
  const rand=seedRandom(seed)
  const atlas=impressions(T,seed), type=typecase(T)
  const n=128, metal=new Uint8Array(n*n*4), soft=new Uint8Array(n*n*4).fill(255)
  const occlusion=soft.slice()
  for (let y=0;y<n;y++) {
    const brush=rand()*14
    for (let x=0;x<n;x++) {
      const i=4*(y*n+x)
      const grain=200+brush+rand()*41-(rand()<.017?89:0)
      metal[i]=metal[i+1]=metal[i+2]=grain
      metal[i+3]=255
      const r2=((x-63.5)**2+(y-63.5)**2)/4096, w=Math.max(0,1-r2)
      soft[i+3]=255*w*w/(1+7*r2)
      occlusion[i+3]=255*Math.min(1,1.75*w)**2
    }
  }
  const grain=texture(T,metal,n,n), flare=texture(T,soft,n,n), shade=texture(T,occlusion,n,n)
  grain.wrapS=grain.wrapT=T.RepeatWrapping
  const bus={value:0}
  const basic=params=>new T.MeshBasicMaterial({vertexColors:true,...params})
  const spill=()=>basic({map:flare,blending:T.AdditiveBlending,transparent:true,depthWrite:false})
  // The suit's real spotlight remains live. The rest of the lighting comes
  // from two independent vertex bakes and ring light through the ripped skin.
  const helmet=T.ShaderChunk.lights_fragment_begin.replace(/NUM_(DIR|HEMI|SUN|POINT)_LIGHTS/g,'0')
  function indoor(map) {
    const material=new T.MeshLambertMaterial({map,vertexColors:true,alphaTest:map===grain?0:.32})
    material.onBeforeCompile=shader=>{
      shader.uniforms.sableBus=bus
      shader.vertexShader='uniform float sableBus;\n'+
        'attribute vec3 standby, restored, incident;\nvarying vec3 vDeckLight, vIncident, vDeck;\n'+
        shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          vDeck = position;
          vDeckLight = 8.0 * (standby * standby + sableBus * restored * restored);
          vIncident = normalMatrix * incident;
        `)
      shader.fragmentShader='varying vec3 vDeckLight, vIncident, vDeck;\n'+shader.fragmentShader
        .replace('#include <lights_fragment_begin>',helmet)
        .replace('#include <lights_fragment_end>',`
          vec3 eye = normalize(vViewPosition);
          vec3 beam = vIncident * inversesqrt(max(.001, dot(vIncident,vIncident)));
          float gloss = pow(max(0., dot(normal, normalize(beam + 1.001*eye))), 34.);
          vec3 light = vDeckLight;
          // Long, broken shadows of the surviving radiator mount. The
          // empty bay casts these oblique slits across the sorting floor.
          if (vDeck.x > 3.6 && vDeck.z < -59.0 && vDeck.z > -85.0) {
            float t = 13.0 - vDeck.x;
            float z = vDeck.z - .51*t;
            float h = vDeck.y + .67*t;
            float slot = abs(fract((z+80.25)/3.5)-.5);
            float clear = smoothstep(.04,.14,slot) *
              smoothstep(-80.,-78.7,z)*(1.-smoothstep(-64.1,-62.6,z)) *
              smoothstep(.61,1.2,h)*(1.-smoothstep(7.7,8.5,h));
            light += vec3(.34,.68,1.04) * clear * smoothstep(3.6,5.3,vDeck.x);
          }
          reflectedLight.indirectDiffuse = diffuseColor.rgb * light;
          reflectedLight.indirectDiffuse += .105 * gloss * min(vec3(1.9), light);
        `)
    }
    return material
  }
  const mats={
    metal:indoor(grain), print:indoor(atlas), type:indoor(type),
    signs:basic({map:type,alphaTest:.3}), lightbox:basic({map:atlas,alphaTest:.3}),
    glass:basic({side:T.DoubleSide,forceSinglePass:true,transparent:true,depthWrite:false,opacity:.16}),
    shade:basic({map:shade,transparent:true,depthWrite:false,opacity:.84}),
    haze:spill(), bloom:spill(), lamps:basic(), service:basic(),
    silk:basic(), letter:basic({map:atlas,side:T.DoubleSide,alphaTest:.32})
  }
  for (const [id] of instruments) mats[id]=basic()
  // Two centuries of trolleys and hands. The paint is thin at every folded
  // edge, oily below waist height and streaked under each fastener.
  const wear=grit(T)
  weather(T,mats.metal,{grit:wear,soil:0x3f3a33,wear:.215,grime:.8,dust:.42,splash:.3,edge:.013,relief:1.1})
  weather(T,mats.print,{grit:wear,soil:0x3b362f,wear:.12,grime:.5,dust:.36,splash:.05,edge:.009,relief:.8})
  return {mats,bus,dispose(){
    wear.dispose()
    for (const m of Object.values(mats)) m.dispose()
    for (const t of [atlas,type,grain,flare,shade]) t.dispose()
  }}
}

// Encode static irradiance rather than carrying dozens of active fixtures
// around the scene. Keep a dominant incident direction for moving highlights.
const encode=n=>Math.min(255,Math.round(255*Math.sqrt(n*.125)))
function bake(pos,n,lights,standby,restored,incident,i) {
  const dark=pos.x<-13&&pos.z>=-86, booth=pos.z<-94
  const back=.058+.044*n.y
  let r=back*(dark?1.3:.86), g=back*(dark ? .43 : 1.15), b=back*(dark ? .58 : 1.63)
  let sr=0,sg=0,sb=0,x=0,y=0,z=0
  for (const l of lights) {
    const dx=l.x-pos.x, dy=l.y-pos.y, dz=l.z-pos.z, d2=dx*dx+dy*dy+dz*dz
    if (d2>=l.limit) continue
    // Don't leak the archive's red safelight through the double partitions.
    if (l.dark!==dark || l.booth!==booth) continue
    const inv=1/Math.sqrt(d2+.05)
    const k=(.137+Math.max(0,(n.x*dx+n.y*dy+n.z*dz)*inv))*(1-d2/l.limit)**2/(1+.23*d2)
    const weight=(l.r+l.g+l.b)*k*inv
    x+=dx*weight
    y+=dy*weight
    z+=dz*weight
    if (l.bus) {
      sr+=l.r*k
      sg+=l.g*k
      sb+=l.b*k
    } else {
      r+=l.r*k
      g+=l.g*k
      b+=l.b*k
    }
  }
  const edge=n.y>.8?1:.55+.45*Math.min(1,Math.max(0,pos.y*1.45))
  standby[i]=encode(r*edge)
  standby[i+1]=encode(g*edge)
  standby[i+2]=encode(b*edge)
  restored[i]=encode(sr*edge)
  restored[i+1]=encode(sg*edge)
  restored[i+2]=encode(sb*edge)
  const scale=127/Math.sqrt(x*x+y*y+z*z+.002)
  incident[i]=x*scale
  incident[i+1]=y*scale
  incident[i+2]=z*scale
}

// Batch instances in deck coordinates. Keep only the final indexed arrays,
// shared paints and one independently moving piece of mail after assembly.
function foundry(T,root,paint,colliders,seed) {
  const batches=new Map(), primitives=new Map(), palette=new Map(), lights=[]
  const q=new T.Quaternion(), e=new T.Euler(), up=new T.Vector3(0,1,0)
  const dir=new T.Vector3(), size=new T.Vector3()
  const rand=seedRandom(seed^0x706f7374)
  let frame=new T.Matrix4()
  function at(x,y,z,yaw,draw,rx=0,rz=0) {
    const previous=frame
    const rotation=new T.Matrix4().makeRotationFromEuler(e.set(rx,yaw,rz,'YXZ'))
    frame=rotation.setPosition(x,y,z).premultiply(previous)
    draw()
    frame=previous
  }
  function shape(id,build) {
    if (!primitives.has(id)) primitives.set(id,build())
    return primitives.get(id)
  }
  function stamp(c,g,x,y,z,w,h,d,slot) {
    const layer=c.layer??(slot===undefined?'metal':'print'), hex=c.hex??c
    if (!palette.has(hex)) palette.set(hex,new T.Color(hex))
    if (!batches.has(layer)) batches.set(layer,{parts:[],count:0,length:0})
    const batch=batches.get(layer)
    const matrix=new T.Matrix4().compose(dir.set(x,y,z),q,size.set(w,h,d)).premultiply(frame)
    batch.parts.push({g,matrix,tint:palette.get(hex),gain:c.gain??1,slot})
    batch.count+=g.attributes.position.count
    batch.length+=g.index.count
  }
  const cube=new T.BoxGeometry(), plane=new T.PlaneGeometry()
  function box(c,x,y,z,w,h,d,rx=0,ry=0,rz=0) {
    q.setFromEuler(e.set(rx,ry,rz,'YXZ'))
    stamp(c,cube,x,y,z,w,h,d)
  }
  function face(c,x,y,z,w,h,rx=0,ry=0,rz=0,slot) {
    q.setFromEuler(e.set(rx,ry,rz,'YXZ'))
    stamp(c,plane,x,y,z,w,h,1,slot)
  }
  function print(id,x,y,z,w,h,c=0xffffff,rx=0,ry=0,rz=0) {
    face(c,x,y,z,w,h,rx,ry,rz,tiles.indexOf(id))
  }
  function text(c,words,x,y,z,h,tracking=.82) {
    const paint=typeof c==='number'?glow(c,1,'type'):c
    for (let i=0;i<words.length;i++) {
      const slot=alphabet.indexOf(words[i])
      if (slot<0) continue
      face(paint,x+(i-words.length*.5+.5)*tracking*h,y,z,h*.89,h*1.333,0,0,0,slot)
    }
  }
  function sign(c,words,x,y,z,h,tracking) {
    text(glow(c,.92,'signs'),words,x,y,z,h,tracking)
  }
  function round(c,x,y,z,r,inner=0,rx=0,ry=0,rz=0,arc=tau) {
    const n=r<.18?16:r<.6?24:r<2?36:64
    const ratio=inner/r
    const disc=shape([n,ratio,arc].join('/'),()=>inner?
      new T.RingGeometry(ratio,1,n,1,0,arc):new T.CircleGeometry(1,n,0,arc))
    q.setFromEuler(e.set(rx,ry,rz,'YXZ'))
    stamp(c,disc,x,y,z,r,r,r)
  }
  function pipe(c,a,b,r,end=r,sides=r<.05?6:r<.2?10:16) {
    dir.set(b[0]-a[0],b[1]-a[1],b[2]-a[2])
    const n=dir.length()
    if (!n) return
    q.setFromUnitVectors(up,dir.normalize())
    const cylinder=shape('p'+sides+'/'+(end/r),()=>new T.CylinderGeometry(end/r,1,1,sides))
    stamp(c,cylinder,(a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5,r,n,r)
  }
  function line(c,r,...points) {
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
    const tube=shape(curve,()=>new T.TubeGeometry(curve,points.length*2,r,r<.024?4:6,false))
    q.identity()
    stamp(c,tube,0,0,0,1,1,1)
  }
  function turn(c,x,y,z,profile,steps=32,rx=0) {
    const g=shape(profile,()=>new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),steps))
    q.setFromAxisAngle(dir.set(1,0,0),rx)
    stamp(c,g,x,y,z,1,1,1)
  }
  function panel(c,a,b,u,v) {
    const g=shape([a,b,u,v],()=>{
      const strip=new T.BufferGeometry()
      const face=[...a,...b,...u,...v]
      strip.setAttribute('position',new T.Float32BufferAttribute([...face,...face],3))
      strip.setIndex([0,1,2,0,2,3,6,5,4,7,6,4])
      strip.computeVertexNormals()
      return strip
    })
    q.identity()
    stamp(c,g,0,0,0,1,1,1)
  }
  function halo(c,x,y,z,w,h,gain,rx=0,bus=false,ry=0,rz=0) {
    face(glow(c,gain,bus?'bloom':'haze'),x,y,z,w,h,rx,ry,rz)
  }
  function shadow(x,z,w,d,y=.032) { face(glow(0,1,'shade'),x,y,z,w,d,-half) }
  function lamp(hex,x,y,z,radius,gain,bus=false) {
    dir.set(x,y,z).applyMatrix4(frame)
    const c=new T.Color(hex).multiplyScalar(gain)
    lights.push({x:dir.x,y:dir.y,z:dir.z,limit:radius**2,r:c.r,g:c.g,b:c.b,bus,
      dark:dir.x<-13&&dir.z>=-86,booth:dir.z<-94})
  }
  function block(x,z,w,d) {
    const m=frame.elements
    const dx=.5*(Math.abs(w*m[0])+Math.abs(d*m[8]))
    const dz=.5*(Math.abs(w*m[2])+Math.abs(d*m[10]))
    dir.set(x,0,z).applyMatrix4(frame)
    colliders.push([dir.x-dx,dir.z-dz,dir.x+dx,dir.z+dz])
  }
  function finish() {
    const p=new T.Vector3(), n=new T.Vector3(), normal=new T.Matrix3()
    for (const [layer,{parts,count,length}] of batches) {
      const material=paint.mats[layer], indoor=material.isMeshLambertMaterial
      const geo=new T.BufferGeometry()
      function attribute(name,Type,channels=3,normalize=false) {
        const array=new Type(count*channels)
        geo.setAttribute(name,new T.BufferAttribute(array,channels,normalize))
        return array
      }
      const xyz=attribute('position',Float32Array)
      const rgb=attribute('color',indoor?Uint16Array:Float32Array,3,indoor)
      const normals=indoor&&attribute('normal',Int16Array,3,true)
      const fixed=indoor&&attribute('standby',Uint8Array,3,true)
      const extra=indoor&&attribute('restored',Uint8Array,3,true)
      const incident=indoor&&attribute('incident',Int8Array,3,true)
      const uv=material.map&&attribute('uv',Float32Array,2)
      const indices=count>65535?new Uint32Array(length):new Uint16Array(length)
      let base=0,offset=0
      for (const {g,matrix,tint,gain,slot} of parts) {
        const a=g.attributes, factor=indoor?65535:gain
        if (indoor) normal.getNormalMatrix(matrix)
        for (let i=0;i<a.position.count;i++) {
          const k=3*(base+i), j=2*(base+i)
          p.fromBufferAttribute(a.position,i).applyMatrix4(matrix)
          // Trim the feathered skirt at the transfer bulkhead.
          if (layer==='shade') p.z=Math.min(p.z,-42.33)
          p.toArray(xyz,k)
          rgb[k]=tint.r*factor
          rgb[k+1]=tint.g*factor
          rgb[k+2]=tint.b*factor
          if (indoor) {
            n.fromBufferAttribute(a.normal,i).applyMatrix3(normal).normalize()
            bake(p,n,lights,fixed,extra,incident,k)
            if (slot===undefined) {
              uv[j]=(Math.abs(n.x)>.7?p.z:p.x)*.87
              uv[j+1]=(Math.abs(n.y)>.7?p.z:p.y)*.87
            }
            n.multiplyScalar(32767).toArray(normals,k)
          }
          if (!uv) continue
          if (layer==='type'||layer==='signs') {
            uv[j]=(slot%8+a.uv.getX(i))/8
            uv[j+1]=(Math.floor(slot/8)+a.uv.getY(i))/8
          } else if (slot!==undefined) {
            uv[j]=(slot%4*pitch+gutter+a.uv.getX(i)*span)/width
            uv[j+1]=(Math.floor(slot/4)*pitch+gutter+a.uv.getY(i)*span)/height
          } else if (!indoor) {
            uv[j]=a.uv.getX(i)
            uv[j+1]=a.uv.getY(i)
          }
        }
        for (const index of g.index.array) indices[offset++]=base+index
        base+=a.position.count
      }
      geo.setIndex(new T.BufferAttribute(indices,1))
      if (layer==='metal'||layer==='print') edges(T,geo)
      const mesh=new T.Mesh(geo,material)
      mesh.name='Sable / '+layer
      mesh.renderOrder=layer==='shade'?1:layer==='glass'?2:material.transparent?3:0
      root.add(mesh)
    }
    cube.dispose()
    plane.dispose()
    for (const g of primitives.values()) g.dispose()
    primitives.clear()
    batches.clear()
  }
  return {at,box,face,print,text,sign,round,pipe,line,turn,panel,halo,shadow,lamp,block,rand,finish}
}

// Structural bays, pressure frames and optical baffles. No invisible
// perimeter fence. Even the two holes in the hull have a physical coaming.
function deck(b,x0,z0,x1,z1,h,finish) {
  const w=x1-x0,d=z1-z0,x=(x1+x0)/2,z=(z1+z0)/2
  const nx=Math.ceil(w/1.55), nz=Math.ceil(d/1.55), dx=w/nx, dz=d/nz
  b.box(ink,x,-.13,z,w,.23,d)
  b.box(coal,x,h+.18,z,w,.32,d)
  for (let i=0;i<nx;i++) for (let j=0;j<nz;j++) {
    const u=x0+(i+.5)*dx,v=z0+(j+.5)*dz
    const grate=i===0||i===nx-1
    const c=grate?steel:b.rand()<.15?0x697277:finish
    b.print(grate?'slats':'deck',u,0,v,dx,dz,c,-half)
    b.print(h>8?'slats':'panel',u,h,v,dx,dz,steel,half)
  }
  // Pairs of folded edge rails hold a black rubber expansion joint.
  for (const s of both) {
    const u=x+s*(w/2-dx)
    b.box(ink,u,.007,z,.13,.02,d)
    b.box(tin,u,.017,z,.035,.011,d)
    b.box(sea,x+s*(w/2-.58),h-.33,z,1.1,.6,d)
    b.box(ink,x+s*(w/2-1.22),h-.14,z,.26,.24,d)
  }
  if (h<8) for (let v=z0+1;v<z1;v+=3.2) {
    b.box(steel,x,h-.155,v,w,.29,.31)
    b.box(ink,x,h-.29,v,w,.08,.44)
    for (const s of both) b.box(tin,x+s*(w/2-1),h-.92,v,2.68,.23,.35,0,0,s*-.73)
  }
}

function partition(b,x,z,angle,w,h) {
  b.at(x,0,z,angle,()=>{
    b.box(coal,0,h/2,0,w,h,.3)
    b.block(0,0,w,.52)
    b.shadow(0,0,w*1.77,2.15)
    const count=Math.ceil(w/2.12), dx=w/count, rows=Math.ceil(h/2.2)
    for (const side of [0,pi]) b.at(0,0,0,side,()=>{
      b.box(ink,0,.22,.193,w,.44,.084)
      b.box(brass,0,.385,.247,w,.036,.028)
      b.box(teal,0,2.81,.176,w,.47,.046)
      b.box(tin,0,2.525,.18,w,.052,.052)
      for (let i=0;i<count;i++) {
        const u=(i+.5)*dx-w/2
        for (let j=0;j<rows;j++) {
          const y=(j+.5)*h/rows
          const louver=j>=1&&j%3===1&&i%4===1
          b.print(louver?'slats':'panel',u,y,.157,dx-.031,h/rows-.028,
            louver?steel:j%2===0?0x596568:0x717a76)
        }
        b.box(steel,u-dx/2+.053,h/2,.203,.106,h,.115)
        b.face(tin,u-dx/2+.058,2.1,.266,.041,2.71)
      }
    })
  })
}

function gate(b,x,z,yaw,w,h,ceiling,label,back,c=teal) {
  b.at(x,0,z,yaw,()=>{
    b.box(coal,0,(ceiling+h)*.5,0,w,ceiling-h,.41)
    b.box(ink,0,h+.36,0,w+.32,.72,.9)
    b.box(tin,0,.012,0,w,.024,.9)
    for (let i=-1;i<=1;i++) b.box(ink,0,.027,i*.24,w,.016,.086)
    for (const s of both) {
      const u=s*(w/2-.14)
      b.block(u,0,.36,1.01)
      b.box(ink,u,h/2,0,.35,h,.97)
      b.box(c,u,h/2,0,.235,h,1.05)
      b.box(tin,u,h-.29,0,1.4,.33,.84,0,0,-s*.77)
      b.box(ink,u-s*.21,h-.4,0,1.45,.26,.72,0,0,-s*.77)
      b.box(safety,u,.62,0,.27,.54,1.07)
      b.box(ink,u,.71,0,.28,.08,1.08)
    }
    for (const side of [0,pi]) b.at(0,0,0,side,()=>{
      const sign=side?back:label
      b.box(c,0,h+.42,.47,w+.19,.63,.13)
      b.box(ink,0,h+.42,.55,w-.44,.46,.05)
      b.sign(cream,sign,0,h+.412,.579,Math.min(.23,(w-.7)/sign.length))
      b.box(service(),0,h+.094,.55,w*.59,.043,.052)
      b.halo(warm,0,h+.094,.61,w*1.32,.7,.42,0,true)
      for (const s of both) {
        const u=s*(w/2-.14)
        b.box(ink,u,1.92,.58,.174,1.77,.115)
        b.face(glow(green,1.85),u,1.88,.64,.043,1.5)
        b.halo(green,u,1.88,.655,.44,2.4,.29)
        for (let i=0;i<3;i++) b.face(enamel,u,.43+.11*i,.54,.186,.047,0,0,-s*.34)
      }
      b.lamp(green,0,1.3,1.1,4.8,.72)
      b.lamp(cream,0,h-.22,1.35,6.8,4.3,true)
      b.halo(green,0,.03,1,w*1.35,3.1,.065,-half)
    })
  })
}

function shell(b) {
  deck(b,-6,-58,6,-42.33,5.7,0x626a6d)
  deck(b,-13,-86,13,-58,13.4,0x737b79)
  deck(b,-26,-86,-13,-68,5.15,0x635154)
  deck(b,-26,-94,8,-86,5.15,0x555d61)
  deck(b,-4,-102,4,-94,4.55,0x595454)
  const east=(x,a,c,h)=>partition(b,x,(a+c)/2,half,c-a,h)
  const north=(z,a,c,h)=>partition(b,(a+c)/2,z,0,c-a,h)
  north(-42.33,-6,6,5.7)
  east(-6,-58,-42.33,5.7)
  east(6,-58,-54.75,5.7)
  east(6,-46.95,-42.33,5.7)
  north(-58,-13,-1,13.4)
  north(-58,4.7,13,13.4)
  gate(b,1.85,-58,0,5.7,4.15,13.4,'INTERSTATION POST','TRANSFER COLLAR',teal)
  east(13,-86,-80,13.4)
  east(13,-62.5,-58,13.4)
  east(-13,-86,-78.25,13.4)
  east(-13,-73.75,-58,13.4)
  gate(b,-13,-76,half,4.5,3.35,13.4,'PLATE ARCHIVE','SORTING HALL',ox)
  north(-68,-26,-13,5.15)
  east(-26,-94,-68,5.15)
  north(-86,-26,-21.1,5.15)
  north(-86,-16.9,-13,5.15)
  gate(b,-19,-86,0,4.2,3.28,5.15,'WIRE EXCHANGE','PLATE ARCHIVE',ox)
  north(-86,-13,-2.25,13.4)
  north(-86,2.25,13,13.4)
  gate(b,0,-86,0,4.5,3.7,13.4,'WIRE EXCHANGE','SORTING HALL')
  east(8,-94,-86,5.15)
  north(-94,-26,-1.76,5.15)
  north(-94,1.76,8,5.15)
  gate(b,0,-94,0,3.52,3.14,5.15,'LISTENING BOOTH','RETURN TO POST',brass)
  for (const s of both) east(4*s,-102,-94,4.55)
  north(-102,-4,4,4.55)
}

// The open frames stop at the sill. Peeled laminates, a scorched blue
// quick-release and a ragged length of heat pipe are all that remain of
// the radiator. The view beyond belongs to the actual orbital sky.
function breach(b,x,z,w,h,high) {
  b.at(x,0,z,-half,()=>{
    const lip=w/2, top=high?8.64:4.67
    b.block(0,0,w,1.12)
    b.box(sea,0,.39,0,w,.78,.73)
    b.box(steel,0,.77,0,w,.11,.86)
    b.box(coal,0,(top+h)*.5,0,w,h-top,.42)
    b.box(teal,0,top+.35,.16,w,.7,.47)
    b.box(tin,0,top+.16,.41,w,.22,.09)
    b.box(ink,0,.23,.396,w,.32,.089)
    b.box(glow(polar,.74),0,.805,.435,w,.031,.03)
    b.shadow(0,0,w*1.77,2.68)
    wreckage(b,w,top,high)
    const n=high?29:15
    for (let i=0;i<n;i++) {
      const u=-lip+i*w/n,v=u+w/n
      const a=.06+.38*b.rand(), k=.33+b.rand()*1.42
      const c=[enamel,steel,tin,teal,coal][i%5]
      b.panel(c,[u,.74,.25],[v,.74,.23],[v+.17,.74+a*.43,-.63],
        [u+.1,.74+a,-.3-b.rand()])
      b.panel(c,[u,top+.15,.29],[v,top+.15,.26],[v-.14,top-.23,-1],
        [u-.12,top-k,-.72-b.rand()])
      if (i%3===1) {
        b.box(coal,u,top+.4,-.41,.16,3.2,.54,-.36,0,.18)
        b.box(copper,u,top-.36,-.81,.18,.1,.52,-.36,0,.18)
      }
      if (i%4===0) b.box(safety,u,.35,.453,.42,.09,.025,0,0,-.67)
    }
    for (const s of both) {
      const edge=s*(lip-.22)
      b.box(ink,edge,top*.49,0,.39,top,.88)
      b.box(enamel,edge,top*.5,.46,.34,top,.08)
      b.box(blue,edge,1.62,.52,.35,.41,.1)
      b.pipe(tin,[edge,1.62,.56],[edge,1.62,.68],.13)
      b.round(ink,edge,1.62,.685,.097)
      b.box(sea,edge-s*.65,top-.89,-.3,.41,3.32,1,.2,0,-s*.69)
      for (let i=0;i<6;i++) {
        const y=1+i*(top-1)/6
        b.panel(i%2?teal:tin,[edge,y,.3],[edge,y+1,.27],
          [edge-s*(.21+b.rand()),y+.82,-.92],[edge-s*.17,y-.2,-1.4])
      }
      b.lamp(polar,edge-s*.4,1.83,.9,6.3,2.9)
    }
    b.lamp(polar,0,3,1,w*.75,5.1)
    // Broken, oblique ribs outside the ship's envelope.
    const count=high?5:2
    for (let i=0;i<count;i++) {
      const u=-lip+(i+.5)*w/count
      const extent=high?3.6+b.rand()*3.3:1.7
      b.box(steel,u,top+.03-extent/2,-1.6,.23,extent,.49,.23,0,.14)
      b.box(jade,u-.16,top+.13-extent/2,-1.47,.15,extent,.18,.23,0,.14)
      b.box(blue,u+.31,.96,-1.16,.49,.54,2.32,.13)
      b.box(tin,u+.31,1.26,-2.23,.52,.24,.42,.13)
      b.box(ink,u+.31,1.36,-2.23,.26,.15,.31,.13)
    }
    b.line(ink,.066,[-lip,top-.3,.1],[-lip+1.36,top-2.29,-1.3],
      [-lip+2.43,top-2.32,-1.9],[-lip+2.84,top-.36,-.68])
    b.line(copper,.039,[lip-.21,top+.1,.2],[lip-2.23,top-1.2,-1.2],
      [lip-2.9,top-2.19,-1.8],[lip-2.23,top-3,-2.6])
    // A detached tongue of teal-and-ivory shell lists out of plane. Set
    // the name where it can be seen edge-on from the entry to the hall.
    b.at(high?-4.4:-1.19,high?2.4:1.24,high?-7.6:-4.2,high ? .51 : .36,()=>{
      const d=high?10.6:5.1, height=high?4.1:2.4
      b.box(teal,0,0,0,d,height,.41)
      b.box(enamel,0,.18,.24,d,1.76,.16)
      b.box(tin,0,-.77,.215,d,.067,.12)
      b.print('crest',-.37*d,.18,.327,1.39,1.39,teal)
      b.text(sea,high?'DSS  SABLE':'SABLE',.09*d,.18,.334,high ? .87 : .53,.893)
      b.print('gouge',-.26*d,.23,.337,d*.42,1.631,silver,0,0,.177)
      b.print('soot',.418*d,-.416,.339,d*.174,1.418,0xb8a392)
      for (let i=0;i<8;i++) {
        const u=d*(i/8-.5)
        b.box(steel,u,-height*.5,.12,.11,.94,.36,.33,0,.16)
        b.box(ink,u,height*.5,-.11,.14,.82,.27,-.3,0,-.17)
        b.face(tin,u,0,.326,.013,height)
        const l=d/8
        b.panel(i%2?teal:steel,[u,height/2,.2],[u+l,height/2,.2],
          [u+l-.32,height/2+b.rand(),-.5],[u-.29,height/2+b.rand()*1.3,-.4])
      }
      b.lamp(0xd4eaff,1,3.2,3.4,11,9)
    },-.23,high?-.32:.27)
  })
}

// Torn-back coolant manifold. A fan of bright metal flakes and loose mail
// marks the decompression path into the gap left by the missing radiator.
function wreckage(b,w,top,high) {
  const lip=w*.5
  for (const s of both) {
    const x=s*(lip-.811)
    b.print('gouge',x,.382,.467,1.716,.536,milk)
    b.print('soot',x,.036,1.381,2.168,3.287,tin,-half,.231*s)
    b.print('gouge',x-s*.481,.039,2.376,1.427,2.987,milk,-half,-.828*s)
    b.print('soot',s*(lip-.35),top+.493,.477,1.862,.847)
    b.line(steel,.144,[x,top+.31,-.063],[x-s*1.226,top+.129,-.324],
      [x-s*1.645,top-.694,-.67],[x-s*1.787,top-1.607,-1.713])
    for (let i=0;i<4;i++) {
      const u=x-s*(1.771+i*.029),y=top-1.581
      b.line([safety,ink,tin,copper][i],.019,[u,y,-1.707],
        [u+i*.099-.21,y-.354,-2.024],[u+s*.56,y-.69-i*.253,-2.56],
        [u+s*.72,y-.762-i*.184,-3.37-i*.49])
    }
    for (let i=0;i<7;i++) {
      const y=top-.1-i*.287,u=x+.327*s
      b.panel(i%2?brass:tin,[u,y,-.157],[u+s*.287,y+.122,-.239],
        [u-s*.609,y-.23,-1.261],[u-s*.441,y-.296,-1.58])
    }
  }
  for (let i=0;i<(high?129:51);i++) {
    const u=(b.rand()-.5)*w*.94,v=-1.369-9.346*b.rand()
    const y=.793+b.rand()*(top-1.097)
    const r=.014+.047*b.rand()**3
    if (high&&i%13===2) {
      b.print(i%2?'letter':'airmail',u,y,v,.333,.211,glow(polar,.781,'lightbox'),
        (b.rand()-.5)*2.637,b.rand()-.5,tau*b.rand())
    } else {
      const c=i%4?glow(polar,.411+b.rand()*1.51):silver
      b.face(c,u,y,v,r,r*(1.14+b.rand()),0,.549*b.rand(),tau*b.rand())
    }
  }
  // Floor chips stay below the suit's step height and out of the aisle.
  for (let i=0;i<68;i++) {
    const x=(b.rand()-.5)*w*.913, z=.48+2.215*b.rand()**3,r=.022+.082*b.rand()**3
    b.box([tin,brass,teal,steel,enamel][i%5],x,.038,z,r,.024,r*1.607,
      b.rand()*.326,tau*b.rand(),b.rand()*.284)
  }
}

function tell(b,id,x,y,z) {
  b.box(ink,x,y,z,.185,.079,.025)
  b.face(glow(0xffffff,1,id),x,y,z+.014,.119,.038)
}
function gauge(b,x,y,z,r) {
  b.pipe(ink,[x,y,z],[x,y,z+.052],r*1.08,r*1.08,20)
  b.print('clock',x,y,z+.054,r*2,r*2)
  b.round(brass,x,y,z+.058,r,r*.918)
  b.face(glow(polar,1,'glass'),x,y,z+.06,r*1.21,r*.148,0,0,.49)
}
function bar(b,x,y,z,w,c,bus=false) {
  b.box(ink,x,y,z,w+.16,.17,.16)
  b.box(tin,x,y+.105,z,w+.27,.064,.34)
  b.box(bus?service(c):glow(c,2.55),x,y,z+.087,w,.081,.049)
  for (const s of both) b.box(steel,x+s*w*.385,y,z+.126,.038,.19,.021)
  b.halo(c,x,y,z+.144,w*2.2,.92,.38,0,bus)
  b.lamp(c,x,y-.21,z+.42,3.8+w,1.91+w*.48,bus)
}
function collar(b) {
  b.at(0,0,-42.64,pi,()=>{
    b.block(0,.08,5.6,.4)
    b.box(sea,0,2.53,.024,6.66,5.06,.046)
    b.round(steel,0,2.28,.056,2.35)
    b.round(ink,0,2.28,.058,2.06,1.7)
    b.round(signal,0,2.28,.077,2.48,2.09)
    b.turn(signal,0,2.28,0,[[2.34,.046],[2.31,.227],[2.22,.316],[2.01,.316],
      [1.98,.26],[1.95,.079]],64,half)
    b.round(ink,0,2.28,.319,2.209,2.178)
    b.round(glow(warm,1.65),0,2.28,.32,2.066,2.024)
    for (let i=0;i<28;i++) {
      const a=i*tau/28,x=Math.sin(a),y=Math.cos(a)
      b.box(i%4?steel:coal,2.28*x,2.28+2.28*y,.319,.137,.254,.129,0,0,-a)
      b.box(i%4?enamel:safety,2.28*x,2.28+2.28*y,.389,.072,.114,.02,0,0,-a)
      b.box(i%2?steel:ink,1.823*x,2.28+1.823*y,.088,.19,.18,.05,0,0,-a)
    }
    b.box(ink,0,2.28,.078,.12,3.37,.045)
    for (const s of both) {
      b.box(teal,s*.729,2.28,.101,1.26,2.05,.065)
      b.box(ink,s*.729,2.28,.144,1.14,.203,.052)
      b.box(brass,s*.229,2.31,.192,.129,.57,.087)
      b.print('slats',s*1.011,1.61,.135,.51,.37,steel)
      b.print('panel',s*1.011,2.87,.135,.51,.37,tin)
      b.lamp(signal,s*2.2,2.46,.66,4.6,2.9)
    }
    b.box(ink,0,2.91,.196,1.39,.48,.115)
    b.sign(cream,'TRANSFER',0,2.91,.257,.145)
    b.sign(green,'03',0,3.54,.11,.28)
    b.text(milk,'ESCAPE COLLAR',0,4.954,.08,.195)
    b.shadow(0,.1,6,2.2)
  })
  // Restraint webbing still hangs over one folded jump seat.
  b.at(-5.7,0,-50.6,half,()=>{
    b.block(0,.32,7.5,.68)
    b.box(teal,0,2.41,.038,7.6,3.52,.105)
    b.box(enamel,0,2.86,.13,7.6,1.08,.111)
    b.print('crest',-2.83,2.86,.19,.92,.92,sea)
    b.text(sea,'DSS SABLE',.44,2.86,.193,.577,.901)
    b.text(milk,'SURVEY   /   INTERSTATION MAIL',0,3.766,.099,.182)
    for (let i=-2;i<=2;i++) {
      const u=i*1.45
      b.box(steel,u,1.31,.17,1.15,1.72,.15)
      b.box(ink,u,1.38,.27,.89,1.31,.21)
      b.print('felt',u,1.48,.38,.82,.96,0x997155)
      b.box(brown,u,.74,.43,.87,.23,.61)
      b.box(ink,u,1.99,.34,.53,.19,.16)
      for (const s of both) {
        b.box(tin,u+.51*s,1.12,.36,.094,1.01,.23)
        b.box(brass,u+.51*s,.73,.47,.124,.141,.18)
        b.box(ink,u+.18*s,1.462,.401,.101,1.09,.04,0,0,s*.161)
        b.box(steel,u+.129*s,1.013,.436,.122,.118,.051)
      }
      b.text(gold,'0'+(i+3),u,.74,.743,.064)
    }
    b.line(brass,.031,[-1.18,1.51,.42],[-1.23,.94,.66],[-1.31,.62,.83],[-1.59,.11,.81])
    bar(b,0,4.32,.12,2.74,cream,true)
    b.shadow(0,.4,11.72,1.9)
  })
  for (const z of [-45.66,-55.72]) {
    b.box(sea,0,4.67,z,11.9,.51,.39)
    b.box(ink,0,4.43,z,11.9,.12,.56)
    for (const s of both) {
      b.box(safety,s*4.46,3.86,z,2.88,.46,.36,0,0,-s*.58)
      b.box(steel,s*5.51,1.65,z,.36,3.31,.38)
      b.block(s*5.51,z,.42,.44)
      b.box(tin,s*5.51,.92,z,.47,.55,.42)
      b.box(ink,s*5.51,.92,z,.48,.112,.44)
    }
    b.box(glow(warm,2.24),0,4.336,z,1.68,.071,.22)
    b.lamp(warm,0,4.11,z,6,3.91)
    b.halo(warm,0,4.28,z,4.11,1.53,.43,half)
  }
  for (const s of both) {
    b.box(tin,s*2.11,4.98,-50.15,.62,.51,15.54)
    b.box(ink,s*2.11,4.68,-50.15,.34,.15,15.54)
    b.face(safety,s*2.46,.023,-49.76,.082,12.73,-half)
    b.face(milk,s*2.62,.024,-49.76,.024,12.73,-half)
    for (let i=0;i<6;i++) b.face(glow(warm,.85),s*1.35,.026,-46.8-i*1.62,.28,.053,-half)
  }
}

function emergencyBus(b) {
  b.at(-2.36,0,-57.71,0,()=>{
    b.block(0,.51,2.63,1.01)
    b.shadow(0,.41,4.5,2.49)
    b.box(ink,0,1.63,.28,2.61,3.26,.56)
    b.box(teal,0,1.63,.514,2.43,3.08,.21)
    b.box(coal,0,1.47,.648,2.13,2.19,.116)
    b.box(brown,0,1.57,.709,1.09,1.68,.067)
    b.print('slats',0,.514,.716,1.91,.152,steel)
    b.box(ink,0,2.859,.649,2.2,.43,.19)
    b.sign(warm,'EMERGENCY BUS',0,2.866,.751,.157)
    b.text(milk,'AUX   /   ISOLATOR',0,2.189,.75,.058)
    for (const s of both) {
      const x=s*1.19
      b.box(copper,x,1.81,.675,.06,2.69,.069)
      for (let i=0;i<4;i++) b.box(gold,x,.57+i*.84,.72,.122,.068,.08)
      gauge(b,s*.792,2.173,.72,.177)
      b.print('panel',s*.793,1.243,.713,.427,1.1,tin)
      b.print('serial',s*.793,.84,.719,.281,.096)
      b.box(steel,s*.793,1.267,.753,.32,.489,.08)
      for (let i=-1;i<=1;i++) b.box(ink,s*.793,1.267+i*.14,.821,.231,.043,.061)
      b.box(safety,s*.794,1.908,.726,.36,.045,.024)
    }
    for (let i=-1;i<=1;i++) {
      const x=i*.303
      b.box(copper,x,1.521,.771,.11,1.07,.063)
      for (const y of [1.068,1.966]) {
        b.pipe(milk,[x,y,.796],[x,y,.913],.095,.077)
        b.round(brass,x,y,.918,.06)
      }
      b.box(brass,x,1.455,.943,.068,.79,.052,.088)
      b.box(enamel,x,1.1,.961,.129,.088,.039)
    }
    b.box(ink,0,1.54,.99,1.02,.272,.059)
    b.box(signal,0,1.54,1.021,.944,.144,.047)
    b.box(gold,0,1.581,1.046,.81,.017,.006)
    tell(b,'switchboard',0,.904,.794)
    b.text(silver,'DC',-.217,.901,.755,.046)
    bar(b,0,3.21,.752,1.76,warm)
    b.lamp(signal,0,1.51,1.37,3,.65)
    for (let i=0;i<3;i++) {
      const y=3.71+i*.26
      b.line(i===1?ink:copper,.081,[-.88+.38*i,2.86,.28],[-.93+.38*i,y,.33],
        [-1.39,y+.1,.28],[-2.13,y+.09,.28],[-3.48,y+.09,.27])
      b.box(tin,-1.96,y+.08,.27,.11,.24,.28)
    }
  })
  b.at(5.71,0,-56.55,-half,()=>{
    b.box(ink,0,1.95,.07,2.73,2.49,.128)
    b.box(blue,0,1.86,.152,2.42,1.98,.093)
    b.text(milk,'RADIATOR  02',0,2.52,.207,.177)
    b.text(milk,'STBD',-.76,2.093,.209,.117)
    b.print('slats',0,1.46,.21,2.146,.72,coal)
    b.sign(signal,'DETACHED',.44,2.094,.211,.119)
    b.block(0,.1,2.78,.24)
  })
}

// Three storeys of individually recessed pigeonholes around the stationary
// rotor. The first tier gives up two bays to the manual desk and return slot.
function sortBank(b,sector,tier) {
  const base=.89+tier*3.08, pitch=.224, h=11*pitch
  const archived=tier===2
  b.face(ink,0,base+h*.5,3.865,1.224,h+.08)
  for (let j=-2;j<=2;j++) b.box(j%2?steel:brass,j*.294,base+h*.5,4.006,.026,h+.02,.325)
  for (let j=0;j<=11;j++) {
    const y=base+j*pitch
    b.box(j%3?0x875c3e:0xbd8751,0,y,4.016,1.169,.025,.27)
    if (j===11) break
    for (let k=0;k<4;k++) {
      const x=(k-1.5)*.294
      const filled=b.rand()<(archived ? .72 : .44)
      const tone=b.rand()
      if (filled) {
        const f=3.976+b.rand()*.159
        const c=tone<.13?0xe2af72:tone<.33?0xc0b9a5:milk
        const tilt=(b.rand()-.5)*.26
        b.print(tone<.2?'seal':tone<.65?'letter':'airmail',x,y+.092,f,.237,.151,c,
          -.23-b.rand()*.61,b.rand()*.165-.082,tilt)
        // The edges of bundled, unclaimed letters beside the last one.
        if (tone>.51) {
          b.face(enamel,x-.009,y+.041,f+.092,.23,.054,0,0,tilt*.5)
          b.face(copper,x,y+.042,f+.0927,.197,.009,0,0,tilt*.5)
        }
      }
      if (tier===0||k===1||k===2) {
        b.face(filled?0xf0c991:0x816755,x,y,4.156,.142,.019)
        if (tier===0&&filled) b.face(tone<.24?ox:teal,x-.037,y,4.157,.035,.017)
      }
    }
  }
  b.box(sea,0,base+h+.231,4.067,1.291,.415,.231)
  b.box(ink,0,base+h+.238,4.205,.734,.304,.062)
  b.text(gold,two(sector+1)+' / '+(tier+1),0,base+h+.235,4.243,.124)
  b.face(tin,0,base+h+.423,4.21,1.28,.021)
  if (sector%3===tier) {
    b.box(service(),0,base+h+.042,4.23,1.051,.035,.102)
    b.halo(warm,0,base+h+.023,4.312,2.39,.66,.4,0,true)
    b.lamp(warm,0,base+h-.33,4.771,3.52,2.76,true)
  } else b.box(brass,0,base+h+.044,4.22,1.041,.032,.064)
}

function carousel(b) {
  b.at(0,0,carouselZ,0,()=>{
    for (const [x,z] of [[1.53,4.34],[2.68,3.85],[3.46,3.09],[3.92,2.39],[4.36,1.49]]) {
      b.block(0,0,x*2,z*2)
    }
    b.shadow(0,0,12.83,12.83)
    b.round(ink,0,.019,0,5.48,4.2,-half)
    b.round(brass,0,.022,0,5.44,5.31,-half)
    b.round(milk,0,.023,0,6.58,6.54,-half)
    b.round(steel,0,.023,0,6.47,6.27,-half)
    b.round(ink,0,.024,0,4.91,4.67,-half)
    b.turn(steel,0,0,0,[[4.32,.021],[4.32,.188],[4.17,.309],[4.17,.72],[4.28,.812],[4.28,.86]],60)
    b.turn(brass,0,0,0,[[4.21,.28],[4.21,.322],[4.07,.401]],60)
    b.pipe(coal,[0,.777,0],[0,10.49,0],3.846,3.846,40)
    b.turn(teal,0,0,0,[[3.69,9.941],[4.36,10.016],[4.56,10.21],[4.56,10.97],
      [4.13,11.17],[3.82,11.32],[3.82,11.68]],60)
    b.turn(brass,0,0,0,[[4.53,10.87],[4.615,10.939],[4.615,11.021],[4.12,11.3]],60)
    b.turn(service(),0,0,0,[[4.33,9.991],[4.55,10.153],[4.565,10.204]],60)
    b.pipe(sea,[0,11.33,0],[0,13.34,0],3.53,2.41,32)
    b.turn(brass,0,0,0,[[2.52,11.72],[3.82,11.73],[3.82,11.94],[2.56,12.1]],40)
    b.round(glow(warm,1.55),0,11.954,0,4.73,4.62,half)
    // The guide ring carries numbered chutes, ceramic contact strips and
    // a second register above the operator's eye line.
    for (let i=0;i<20;i++) b.at(0,0,0,i*tau/20,()=>{
      for (let tier=0;tier<3;tier++) {
        if (tier!==0||i%10!==0) sortBank(b,i,tier)
      }
      b.box(steel,0,.554,4.166,1.21,.341,.205)
      b.print('slats',0,.541,4.276,.941,.198,coal)
      b.box(ink,.651,5.366,4.062,.094,9.276,.357)
      b.box(brass,.66,5.384,4.236,.039,9.063,.084)
      for (const y of [.91,3.95,7.08,9.92]) b.box(gold,.656,y,4.257,.161,.105,.094)
      b.box(ink,0,10.549,4.54,1.244,.516,.1)
      b.sign(i%2?gold:cream,two(i+1),0,10.545,4.604,.324,.938)
      b.box(tin,0,11.473,3.961,.68,.483,.37)
      b.box(ink,0,11.567,4.158,.491,.089,.064)
      b.box(teal,0,12.631,3.77,.51,1.48,.59,-.41)
      b.box(copper,0,.122,4.387,.328,.205,.319)
      b.face(gold,0,.029,5.904,.055,.62,-half)
      for (let j=-2;j<=2;j++) b.face(enamel,j*.263,.031,6.38,.043,j ? .139 : .26,-half)
      if (i%2===0) {
        b.lamp(cream,0,10.33,5.89,5,5.4,true)
        b.lamp(i%4?warm:0xec9854,0,3.27,5.74,4.6,2.35)
        b.box(glow(warm,1.4),0,.289,4.241,.63,.034,.061)
        b.halo(warm,0,.303,4.33,1.74,.59,.32)
      }
    })
    // Part of the retrieval elevator has stopped between the upper floors.
    b.at(0,0,0,.937,()=>{
      for (const s of both) {
        b.box(coal,s*.957,5.45,4.286,.24,10.59,.33)
        b.box(tin,s*.957,5.45,4.468,.085,10.59,.095)
        b.box(steel,s*.957,5.28,4.64,.351,2.16,.314)
        b.box(safety,s*.957,5.34,4.821,.306,.886,.075)
      }
      b.box(steel,0,4.22,4.812,2.4,.176,1.29)
      b.box(brass,0,5.44,5.416,2.4,.069,.061)
      b.box(tin,0,4.84,5.416,2.4,.041,.041)
      for (let i=-2;i<=2;i++) b.box(tin,i*.557,4.835,5.416,.051,1.19,.052)
      b.box(ox,-.37,4.662,4.88,.86,.711,.68)
      b.text(enamel,'MAIL',-.37,4.69,5.23,.149)
      b.lamp(warm,0,5.74,5.94,4.6,3.2,true)
    })
  })
}

function catcher(b) {
  b.at(0,0,carouselZ,pi,()=>{
    b.block(0,4.587,1.61,1.178)
    b.box(ink,0,2.178,4.04,1.369,3.51,.394)
    b.box(teal,0,1.999,4.23,1.269,3.52,.171)
    b.box(ink,0,2.57,4.34,1.011,.34,.103)
    b.box(ink,0,1.921,4.37,1.02,.739,.108)
    b.print('slats',0,1.921,4.431,.786,.6,steel)
    for (const s of both) {
      b.box(brass,0,2.57+s*.133,4.423,1.178,.066,.142)
      b.box(steel,s*.694,1.59,4.43,.126,2.93,.37)
      b.box(tin,s*.652,1.15,4.782,.087,.48,.701)
      b.box(glow(cream,1.27),s*.709,2.169,4.622,.043,1.18,.025)
    }
    b.sign(cream,'RETURN',0,3.062,4.329,.163,.94)
    b.box(coal,0,.939,4.791,1.36,.15,.891)
    b.box(brass,0,1.017,5.177,1.39,.064,.089)
    b.print('letter',-.289,1.037,4.778,.318,.222,milk,-half,.22)
    b.print('seal',.249,1.039,4.736,.311,.215,gold,-half,-.21)
    b.shadow(0,4.69,2.67,2.63)
    bar(b,0,3.45,4.391,1.15,cream)
    b.lamp(green,0,1.32,5.36,3.6,1.11)
  })
}

// The luminous threads follow real surfaces, with the fine strands
// branching from the same knots as the larger, pearly main filaments.
function filament(b,scale,x,y,z,angle,reach,count) {
  const points=[[x,y,z]]
  let a=angle
  for (let j=1;j<=count;j++) {
    a+=.94*(b.rand()-.5)
    x+=reach*Math.cos(a)/count
    y+=reach*Math.sin(a)/count
    z+=(b.rand()-.49)*.053*scale
    points.push([x,y,z])
    if (j%2===1) {
      const s=j%4===1?1:-1, u=x+Math.cos(a+s)*scale*.096,v=y+Math.sin(a+s)*scale*.096
      b.line(glow(0x83dbbb,1.61,'silk'),.0027*scale,[x,y,z],[u,v,z+.032*scale],
        [u+.109*scale*Math.cos(a),v+.064*scale*Math.sin(a),z-.013*scale])
      b.round(glint,u,v,z+.03*scale,.01*scale)
    }
  }
  b.line(glint,.0056*scale,...points)
  b.round(glint,x,y,z,.015*scale)
  b.halo(green,x,y,z+.023,.164*scale,.164*scale,.41)
}

function spill(b,x,z,angle,n,range) {
  b.at(x,0,z,angle,()=>{
    for (let i=0;i<n;i++) {
      const u=(b.rand()-.5)*(1+range*.55),v=b.rand()*range
      const tilt=tau*b.rand(), w=.274+b.rand()*.127
      const y=.041+.0011*i
      b.shadow(u+.017,v+.018,w*1.36,w)
      b.print(['airmail','letter','seal'][i%3],u,y,v,w,w*.644,i%6?milk:0xd09456,-half,tilt)
      if (i%8===0) b.at(u,y,v,tilt,()=>{
        b.print('letter',0,.042,-.083,w,.158,enamel,-1.01)
      })
    }
  })
}

function dispatchDesk(b) {
  b.at(0,0,-67.38,0,()=>{
    b.block(0,.778,3.78,1.89)
    b.shadow(0,1.05,6.02,3.39)
    b.box(ink,0,1.721,.082,1.498,3.357,.51)
    b.box(sea,0,1.867,.441,3.316,2.878,.181)
    b.box(teal,0,2.879,.598,3.451,.785,.31)
    b.box(ink,0,2.895,.776,3.286,.609,.081)
    b.print('crest',-1.307,2.901,.821,.393,.393,glow(gold,1.25,'lightbox'))
    b.sign(cream,'DEAD LETTER OFFICE',.212,2.895,.826,.172)
    b.sign(warm,'UNCLAIMED   /   HOLD FOR RETURN',0,2.278,.542,.071)
    b.box(brass,0,2.042,.594,2.64,.106,.117)
    b.box(ink,0,1.634,.575,1.428,.55,.061)
    b.print('slats',0,1.635,.609,1.306,.468,steel)
    for (const s of both) {
      b.box(steel,s*1.709,1.746,.535,.135,3.423,.49)
      b.box(brass,s*1.713,2.519,.794,.179,1.881,.069)
      b.box(ink,s*1.38,.552,1.086,.89,1.102,1.131)
      b.box(teal,s*1.38,.564,1.619,.83,.928,.113)
      for (let i=0;i<4;i++) {
        b.box(i===2?0x754438:sea,s*1.38,.237+.211*i,1.687,.745,.199,.046)
        b.box(tin,s*1.38,.237+.211*i,1.724,.209,.043,.065)
        b.face(gold,s*1.16,.237+.211*i,1.713,.086,.033)
      }
      for (let j=0;j<5;j++) {
        const y=1.173+j*.172
        b.box(ink,s*1.227,y,.802,.695,.151,.494)
        b.box(brass,s*1.227,y-.067,1.061,.708,.024,.041)
        b.face(milk,s*1.227,y-.028,1.048,.533,.057)
        b.face(brass,s*1.194,y-.028,1.05,.076,.056)
      }
      b.lamp(warm,s*1.51,1.961,1.356,3.3,1.23)
    }
    b.box(brown,0,1.023,1.121,3.764,.139,1.201)
    b.box(brass,0,1.015,1.727,3.76,.065,.031)
    b.box(sea,0,1.101,1.191,3.68,.023,1.039)
    // A sprung letter clip on a tilted bed, the handset's inspection point.
    b.box(ink,0,1.198,1.361,1.06,.191,.67)
    b.at(0,1.407,1.454,0,()=>{
      b.box(brass,0,0,0,1.111,.564,.131)
      b.box(brown,0,0,.074,1.061,.524,.031)
      b.print('airmail',-.064,0,.094,.636,.398,milk,0,0,-.077)
      b.box(tin,-.06,.191,.108,.242,.078,.037)
      b.print('serial',.401,.061,.094,.156,.052,gold)
      tell(b,'post',.401,-.096,.101)
    },-.71)
    b.print('seal',-.981,1.128,1.373,.369,.249,milk,-half,.36)
    b.print('letter',-.739,1.131,1.373,.353,.229,milk,-half,-.31)
    // Hand cancel, ink pad, docket book and a folded canvas mail strap.
    b.box(ink,-1.434,1.154,1.372,.372,.081,.276)
    b.box(ox,-1.434,1.201,1.372,.304,.026,.221)
    b.turn(brown,-1.428,1.223,1.377,[[.081,0],[.077,.049],[.029,.081],[.031,.155],
      [.057,.208],[.061,.261],[.021,.288],[.003,.288]],14)
    b.box(ox,1.141,1.171,1.407,.703,.104,.361,0,-.121)
    b.box(milk,1.141,1.192,1.407,.674,.053,.373,0,-.121)
    b.box(brown,1.141,1.227,1.407,.702,.018,.381,0,-.121)
    b.print('serial',1.141,1.239,1.407,.285,.094,gold,-half,-.121)
    b.line(brass,.022,[1.52,1.147,1.279],[1.66,1.151,1.63],[1.614,1.066,1.789],[1.704,.69,1.771])
    bar(b,0,2.485,1.074,2.688,cream)
    b.lamp(warm,0,3.112,1.633,5.72,2.4,true)
    b.lamp(green,.44,1.442,.992,1.3,.73)
    for (let i=0;i<3;i++) filament(b,.69,.53,1.561,.671,i*2.14,.408,5)
  })
  spill(b,-1.311,-65.3,-.78,31,3.763)
  spill(b,1.113,-65.5,.41,14,2.29)
}

function trolley(b,x,z,yaw) {
  b.at(x,0,z,yaw,()=>{
    b.block(0,0,2.271,1.171)
    b.shadow(0,0,3.54,1.954)
    for (const s of both) for (const t of both) {
      b.pipe(ink,[s*.897,.154,t*.353],[s*.897,.154,t*.489],.151)
      b.round(tin,s*.897,.154,t*.497,.092,0,0,t===1?0:pi)
      b.box(tin,s*1.011,.809,t*.524,.072,1.024,.081)
    }
    b.box(steel,0,.299,0,2.231,.143,1.151)
    b.box(copper,0,.537,0,1.869,.341,.911)
    for (const s of both) b.at(0,0,0,s===1?0:pi,()=>{
      b.box(ox,0,.786,.479,2.079,.809,.097)
      b.box(brass,0,1.198,.531,2.173,.046,.053)
      b.box(tin,0,.438,.532,2.173,.057,.049)
      b.print('crest',-.536,.818,.533,.589,.589,milk)
      b.text(enamel,'MAIL',.386,.868,.536,.254)
      b.text(gold,'NO. 08',.373,.613,.535,.085)
    })
    for (const s of both) b.box(brown,s*.973,.788,0,.073,.859,1.052)
    for (let i=0;i<4;i++) {
      const u=(i-1.5)*.462,y=.825+b.rand()*.267
      b.box(i%2?brass:enamel,u,y,0,.44,.531,.847,.097)
      b.box(brown,u,y+.004,0,.061,.542,.864,.097)
      b.print('serial',u+.029,y+.271,.131,.291,.128,milk,-half+.097)
    }
    b.line(tin,.037,[1,1.21,.51],[1.048,1.487,.48],[1.048,1.487,-.48],[1,1.21,-.51])
  })
}

function sack(b,x,z,yaw,c,n) {
  b.at(x,0,z,yaw,()=>{
    b.block(0,0,.938,.91)
    b.shadow(0,0,1.734,1.691)
    b.turn(c,0,0,0,[[.321,.021],[.409,.071],[.453,.197],[.431,.248],[.448,.321],
      [.402,.821],[.377,.926],[.288,1.012],[.211,1.061],[.137,1.181],
      [.167,1.242],[.193,1.309],[.109,1.317],[.021,1.258]],18)
    b.pipe(brown,[0,1.167,0],[0,1.221,0],.154,.174,14)
    for (const s of both) {
      b.line(brown,.016,[s*.357,.088,.191],[s*.388,.343,.217],[s*.318,.918,.183],
        [s*.221,1.031,.162],[s*.122,1.177,.083])
      b.line(brass,.011,[s*.17,1.199,.012],[s*.312,1.128,.094],[s*.44,.87,.134],
        [s*.461,.51,.1])
      b.box(tin,s*.461,.49,.1,.029,.058,.026)
    }
    b.print('canvas',0,.611,.439,.503,.537,enamel,-.078)
    b.print('crest',0,.677,.451,.249,.251,sea,-.078)
    b.text(sea,'S '+two(n),0,.453,.461,.082)
    b.line(ink,.029,[-.368,.899,-.082],[-.492,.401,-.266],[-.331,.067,-.531],
      [.318,.181,-.487],[.381,.886,-.024])
  })
}
function mailbags(b) {
  sack(b,-9.475,-63.201,.886,0x956845,17)
  sack(b,10.721,-81.237,-.497,0x936045,23)
  sack(b,10.938,-68.041,-1.061,0xa7754d,29)
  sack(b,11.219,-66.863,-1.826,0x744233,30)
  spill(b,10.228,-67.903,-1.692,17,2.516)
  b.print('gouge',-7.683,.037,-64.11,2.473,2.614,milk,-half,-.674)
  b.print('gouge',.434,.038,-65.093,2.763,1.546,milk,-half,.27)
  // Intermediate mail lift behind woven wire at the far end of the hall.
  b.at(9.821,0,-85.583,0,()=>{
    b.block(0,.47,4.594,.981)
    b.shadow(0,.657,6.934,2.36)
    b.box(ink,0,2.49,.129,4.593,4.903,.243)
    for (let i=-1;i<=1;i++) {
      const u=i*1.415
      b.box(teal,u,2.063,.271,1.256,3.982,.293)
      b.print('slats',u,2.378,.436,1.044,3.047,steel)
      b.box(steel,u,1.055,.673,1.263,.957,.506)
      b.text(milk,two(i+1),u,1.131,.934,.318)
      for (const y of [2.163,3.474]) b.print('mesh',u,y,.929,1.337,1.286,enamel)
      for (const s of both) b.box(brass,u+s*.661,2.056,.917,.059,3.997,.073)
    }
    b.box(teal,0,4.493,.419,4.319,.681,.549)
    b.sign(warm,'BAGGAGE LIFT',0,4.492,.707,.251)
    bar(b,0,4.116,.911,2.517,cream,true)
  })
}

// The drum hides the next hatch. A pair of original route boards and
// enamel trolley lanes point round opposite sides of it, even on battery.
function routeBoards(b) {
  for (const side of both) {
    const red=side===-1, turn=red?0:pi
    b.at(4.91*side,0,carouselZ-4.994*side,turn+.53,()=>{
      b.box(ink,0,3.426,0,3.359,.637,.219)
      b.box(steel,0,3.78,0,3.539,.089,.326)
      b.box(brass,0,3.092,0,3.372,.041,.245)
      for (const s of both) {
        b.box(coal,1.317*s,8.46,0,.057,9.326,.059)
        b.box(tin,1.317*s,4.027,0,.104,.538,.089)
      }
      for (const face of [0,pi]) b.at(0,0,0,face,()=>{
        const label=face?(red?'TRANSFER  >':'WIRE EXCHANGE'):(red?'<  PLATE ARCHIVE':'03  /  TRANSFER')
        b.face(face?teal:red?ox:brass,0,3.424,.112,3.231,.501)
        b.face(ink,0,3.424,.115,3.131,.397)
        b.sign(cream,label,0,3.426,.122,.193,.909)
      })
      b.box(service(),0,3.044,0,2.824,.048,.157)
      b.halo(warm,0,3.01,0,3.973,1.041,.369,half,true)
      b.lamp(cream,0,2.831,0,4.131,1.832,true)
    })
    b.at(0,0,carouselZ,turn,()=>{
      b.round(red?ox:brass,0,.025,0,7.186,6.837,-half,0,pi-.217,half-.093)
      for (let i=0;i<7;i++) b.at(0,0,0,-.399-i*.218,()=>{
        for (const s of both) b.face(milk,0,.029,7.012+s*.071,.262,.054,-half,-s*.61)
      })
    })
  }
}

function sortingHall(b) {
  routeBoards(b)
  // Upper service balconies. The trusses step around the drum instead of
  // passing through the machinery. One broken run leads out to the breach.
  for (const s of both) {
    b.at(0,0,s===1?-85.68:-58.32,s===1?0:pi,()=>{
      b.box(steel,0,6.05,1.061,25.75,.47,2.16)
      b.box(ink,0,5.81,2.08,25.69,.184,.33)
      b.box(brass,0,6.462,2.096,25.69,.132,.16)
      for (let u=-12;u<=12;u+=2) {
        b.box(tin,u,6.973,2.131,.069,1.327,.093)
        b.box(ink,u,5.181,.966,.22,2.239,.257,-.794)
        b.box(steel,u,10.351,.318,.31,5.961,.573)
      }
      for (const y of [7.046,7.587]) b.box(gold,0,y,2.131,25.78,.061,.067)
      for (const u of [-9,0,9]) {
        b.box(teal,u,9.643,.118,6.373,2.501,.168)
        b.print('crest',u-2.041,9.646,.215,1.634,1.634,enamel)
        b.text(milk,'SABLE',u+.84,9.652,.223,.873)
        b.lamp(polar,u,9,3.29,7.88,4.32)
        b.box(service(),u,5.654,1.92,3.34,.103,.48)
        b.halo(cream,u,5.577,1.92,7,3.24,.45,half,true)
        b.lamp(cream,u,5.097,2.2,7.8,6.81,true)
      }
    })
    for (let i=0;i<5;i++) {
      const u=s*(5.79+i*1.22)
      b.box(i%2?steel:sea,u,12.91,-72,.66,.96,27.91)
      b.box(ink,u,12.42,-72,.8,.186,27.91)
      b.box(i%2?brass:tin,u,12.29,-72,.107,.111,27.91)
    }
    for (let i=0;i<4;i++) {
      const u=s*(6.42+1.137*i), v=-62.8-5.77*i
      b.box(steel,s*8.6,11.89,v,8.69,.359,.531)
      b.box(teal,s*11.49,10.413,v,4.386,.41,.511,0,0,s*-.795)
      b.pipe(brass,[u,12.22,-83.42],[u,12.22,-60.38],.126)
      b.box(service(polar),s*8.01,11.68,v,3.55,.113,.45)
      b.lamp(polar,s*8,10.7,v,8.9,5.46,true)
    }
  }
  // The wide turns at the ends of the aisles stay clear for hand trucks.
  for (const s of both) {
    b.at(-12.681,0,s===1?-65.282:-82.27,half,()=>{
      const w=s===1?11.5:6.14
      b.block(0,.36,w,.75)
      b.shadow(0,.4,w*1.77,2.76)
      const n=s===1?8:4
      for (let i=0;i<n;i++) {
        const u=(i+.5-n/2)*w/n
        b.box(sea,u,2.164,.224,w/n-.059,4.201,.497)
        b.box(steel,u,2.341,.515,w/n-.179,3.623,.119)
        for (let j=0;j<4;j++) {
          const y=.931+j*.86
          b.print('panel',u,y,.58,1.134,.802,j%2?teal:0x487073)
          b.box(ink,u,y,.611,.561,.226,.071)
          b.face(brass,u,y+.121,.654,.712,.062)
          b.text(gold,two(i*4+j+1),u,y-.017,.655,.101)
        }
        b.pipe(steel,[u,4.17,.29],[u,8.395,.29],.306)
        b.pipe(copper,[u,6.23,.29],[u,6.61,.29],.387)
        b.box(tin,u,8.541,.31,.96,.67,.82)
      }
      bar(b,0,4.33,.79,w*.59,warm,true)
    })
  }
  b.at(-12.538,0,-76,half,()=>{
    b.box(wine,0,5.012,.061,5.141,1.061,.203)
    b.sign(ruby,'DARKROOM',0,5.019,.172,.466)
    b.lamp(ruby,0,3.6,.972,5.73,3.9)
    b.halo(ruby,0,4.934,.29,7.03,2.23,.3)
  })
  b.line(ink,.094,[-10.2,12.3,-66.7],[-9.168,8.4,-70.2],[-9.33,8.9,-76.8],[-8.89,12.4,-79.7])
  b.line(copper,.056,[-10.45,12.3,-66.7],[-9.27,8.017,-70.34],[-9.5,8.644,-76.8],[-8.97,12.4,-79.7])
  trolley(b,-7.76,-63.96,.23)
  trolley(b,9.16,-81.914,-.32)
  mailbags(b)
  spill(b,-7.41,-63.44,.78,11,1.98)
  for (const x of [-10.4,10.4]) {
    b.face(brass,x,.023,-72,.053,26,-half)
    b.face(ink,x+.17,.023,-72,.149,26,-half)
    for (let i=0;i<9;i++) b.face(glow(polar,.69),x+.17,.025,-60.36-2.94*i,.082,.452,-half)
  }
  for (const z of [-60.15,-83.72]) b.face(brass,0,.023,z,20.8,.053,-half)
  for (const x of [-8.97,8.96]) b.lamp(warm,x,3.42,-69.21,8.41,3.027)
}

// The photographic shop. The glass hangs by spring clips in staggered
// rows with two clear aisles for the route into the exchange.
function safeLight(b,u,v,h) {
  b.at(u,h,v,0,()=>{
    b.pipe(ink,[0,.15,0],[0,5.1-h,0],.029)
    b.turn(coal,0,0,0,[[.362,.141],[.381,.187],[.173,.357],[.116,.359],
      [.116,.486],[.052,.492]],20)
    b.pipe(glow(ruby,3.45),[0,-.36,0],[0,.14,0],.194,.222,18)
    b.pipe(ink,[0,-.379,0],[0,-.326,0],.244,.239)
    b.round(glow(ruby,1.8),0,-.382,0,.181,0,half)
    for (let i=0;i<6;i++) {
      const x=.225*Math.cos(i*pi/3), z=.225*Math.sin(i*pi/3)
      b.box(brass,x,-.099,z,.029,.534,.029)
    }
    for (const yaw of [0,pi,half,-half]) b.halo(ruby,0,-.134,0,2.73,2.22,.61,0,false,yaw)
    b.halo(ruby,0,-.38,0,2.38,2.38,.63,half)
    b.lamp(ruby,0,-.46,0,5.42,4.77)
    b.halo(ruby,0,.027-h,0,3.727,3.727,.2,-half)
  })
}

function negative(b,id,w,h,j,bright=false) {
  const rim=bright?gold:silver
  b.face(glow(0xb1c8da,1,'glass'),0,0,0,w,h)
  for (const s of both) {
    b.box(rim,s*w*.495,0,0,.009,h,.016)
    b.box(rim,0,s*h*.496,0,w,.008,.016)
    b.box(ink,s*w*.324,h*.485,0,.059,.108,.052)
    b.box(tin,s*w*.324,h*.457,.028,.031,.039,.007)
    b.face(glow(cream,1,'glass'),s*.373*w,.113*h,.013,w*.044,h*.448,0,0,-.272)
  }
  for (const side of [0,pi]) b.at(0,0,0,side,()=>{
    const color=bright?glow(0xfff3cb,1.54,'lightbox'):
      glow(j%3?0xfad3c0:0xf2b7b6,.64,'lightbox')
    b.print(id,0,.018*h,.005,w*.827,h*.774,color)
    b.face(coal,0,-h*.422,.011,w*.556,h*.068)
    b.sign(cream,'PL. '+two(j),0,-h*.422,.012,h*.038)
  })
}

function dryingLine(b,u,v,count,spacing,side) {
  b.box(ink,u,4.167,v,.143,.164,(count-1)*spacing+.93)
  b.box(brass,u,4.071,v,.078,.047,(count-1)*spacing+.91)
  for (const s of both) b.box(tin,u,4.62,v+s*(count-1)*spacing*.5,.049,.93,.056)
  for (let i=0;i<count;i++) {
    const z=v+(i-(count-1)/2)*spacing
    const y=1.743+b.rand()*.562, w=.521+b.rand()*.15, h=w*1.164
    const angle=side*(.767+b.rand()*.749)
    b.at(u,y,z,angle,()=>{
      for (const s of both) b.box(copper,s*w*.324,(4.1-y+h*.5)*.5,0,.008,4.1-y-h*.5,.009)
      b.at(0,0,0,0,()=>negative(b,i%3?'saturn':'negative',w,h,1+i+(side>0?0:12)),
        .046*b.rand(),.068*b.rand()-.034)
    })
  }
}

// Ground glass, the bellows and focus rail of a photographic enlarger.
function enlarger(b,u,v) {
  b.at(u,1.02,v,0,()=>{
    b.box(ink,0,.047,0,.995,.094,.769)
    b.box(tin,0,.101,0,.817,.031,.629)
    b.print('negative',0,.119,0,.449,.523,glow(0xf59666,.656,'lightbox'),-half)
    for (const s of both) {
      b.box(coal,s*.161,.968,-.286,.099,1.83,.094)
      b.box(tin,s*.161,.974,-.223,.044,1.777,.055)
    }
    b.box(teal,0,1.619,-.033,.644,.537,.69)
    b.box(ink,0,1.365,0,.687,.071,.631)
    b.print('slats',0,1.614,.316,.479,.284,steel)
    for (let i=0;i<9;i++) {
      const w=.406+.023*i
      b.box(i%2?cord:0x6b4141,0,.791+i*.065,.018,w,.066,w*.85)
    }
    b.box(tin,0,.737,.018,.554,.074,.44)
    b.turn(ink,0,.429,.037,[[.116,0],[.133,.063],[.106,.133],[.106,.21],[.192,.242],[.192,.311]],16)
    b.pipe(brass,[0,.548,.037],[0,.583,.037],.117)
    b.round(glow(ruby,2.1),0,.425,.037,.093,0,half)
    b.halo(ruby,0,.13,0,1,.81,.79,-half)
    b.line(ink,.018,[.211,1.598,.19],[.411,1.597,.167],[.495,.782,.179],[.517,.122,-.171])
    b.pipe(coal,[.211,.768,0],[.414,.768,0],.039)
    b.pipe(tin,[.369,.768,0],[.443,.768,0],.091)
  })
}

function chemistry(b,u,v,height,c) {
  b.at(u,height,v,0,()=>{
    b.turn(c,0,0,0,[[.091,0],[.091,.236],[.044,.279],[.044,.324],[.008,.324]],12)
    b.pipe(ink,[0,.303,0],[0,.361,0],.051)
    b.print('serial',0,.129,.093,.133,.104,milk)
    b.box(copper,0,.206,.094,.137,.017,.005)
  })
}

function wetBench(b,x,z,yaw,w) {
  b.at(x,0,z,yaw,()=>{
    b.block(0,0,w,1.43)
    b.shadow(0,0,w*1.7,2.76)
    b.box(ink,0,.447,0,w-.078,.87,1.29)
    b.box(tin,0,.914,0,w,.106,1.411)
    const count=Math.max(2,Math.round(w/1.39))
    const d=w/count
    for (let i=0;i<count;i++) {
      const u=(i+.5-count*.5)*d
      b.print('panel',u,.48,.654,d-.05,.678,wine)
      b.box(brass,u,.667,.699,.355,.054,.074)
      b.box(i%2?enamel:ox,u,1.01,.063,d*.846,.09,.849)
      b.face(ink,u,1.058,.063,d*.761,.742,-half)
      b.print(i%3?'negative':'saturn',u,1.062,.071,.412,.519,tin,-half,-.229)
      b.face(glow(0xdc4656,1,'glass'),u,1.068,.063,d*.753,.738,-half)
      b.box(silver,u-.181,1.075,.184,.086,.013,.429,0,-.711)
      if (i%2===0) {
        b.line(tin,.03,[u,.95,-.526],[u,1.441,-.526],[u,1.532,-.29],[u,1.36,-.201])
        b.box(ox,u-.174,1.087,-.517,.119,.061,.063)
      } else chemistry(b,u,-.519,.976,brown)
    }
  })
}

function plateStation(b) {
  b.block(0,1.012,5.29,1.293)
  b.shadow(0,1.16,7.864,2.997)
  b.box(coal,0,.509,.95,5.12,.946,1.217)
  b.box(tin,0,.962,.974,5.317,.098,1.364)
  b.box(wine,0,1.341,.392,4.897,2.322,.249)
  for (let i=-2;i<=2;i++) {
    b.print('panel',i,.521,1.564,.942,.783,0x834439)
    b.box(brass,i,.719,1.597,.351,.052,.063)
  }
  enlarger(b,-1.69,.982)
  b.box(ink,0,1.776,.609,1.657,1.432,.203)
  b.box(brass,0,1.799,.731,1.529,1.377,.109)
  b.face(glow(0xffb18a,.77),0,1.801,.793,1.448,1.204)
  b.face(glow(0x83f7e2,.93),0,1.705,.801,1.06,1.075)
  b.sign(cream,'PLATE ARCHIVE',0,2.808,.552,.201,.919)
  b.box(ink,0,2.823,.477,2.963,.488,.133)
  b.box(tin,0,2.364,1.25,1.493,.046,.048)
  for (const s of both) {
    b.box(ink,s*.621,1.668,1.228,.059,1.309,.121)
    b.box(brass,s*.348,2.267,1.253,.024,.229,.023)
  }
  b.at(0,1.726,1.278,0,()=>negative(b,'exposure',1.048,1.157,27,true))
  b.box(ink,0,1.09,1.41,1.363,.146,.299)
  b.text(gold,'GLASS   /   027',-.141,1.083,1.564,.054)
  tell(b,'darkroom',.503,1.099,1.565)
  for (let i=0;i<9;i++) filament(b,.761,-.021,1.671,1.307,i*tau/9,.24+.219*b.rand(),5)
  b.halo(green,-.021,1.671,1.368,1.568,1.629,.399)
  b.lamp(green,.009,1.639,1.717,2.95,1.279)
  b.box(coal,1.372,1.77,.682,.76,.966,.312)
  gauge(b,1.372,1.92,.848,.244)
  b.text(enamel,'EXPOSURE',1.372,1.412,.845,.069)
  b.line(ink,.029,[1.704,1.817,.851],[1.941,1.298,.78],[1.389,1.07,1.332],[.632,1.092,1.229])
  for (let i=0;i<4;i++) chemistry(b,1.166+i*.284,1.436-i*.116,1.022,i%2?brown:teal)
  bar(b,0,3.16,.66,2.467,ruby)
}

function darkroom(b) {
  b.at(-26,0,-76,half,()=>{
    plateStation(b)
    wetBench(b,-3.562,6.411,half,8.751)
    wetBench(b,3.494,2.946,-half,3.136)
    wetBench(b,3.494,10.376,-half,2.88)
    dryingLine(b,-3.094,6.386,9,.975,1)
    dryingLine(b,3.048,2.985,3,1.057,-1)
    dryingLine(b,3.048,10.316,3,1.057,-1)
    for (const u of [-2.634,2.634]) for (const v of [3.076,9.398]) safeLight(b,u,v,3.302)
    safeLight(b,-5.975,6.215,3.044)
    safeLight(b,7.617,7.116,3.022)
    b.box(ink,0,4.131,6.57,1.129,.243,12.677)
    for (let i=0;i<6;i++) {
      const v=1.41+i*2.007
      b.box(steel,0,3.975,v,1.019,.132,1.921)
      b.print('slats',0,3.903,v,.882,1.799,steel,half)
      b.box(service(ruby),0,3.899,v,.031,.082,1.384)
      b.lamp(0xff5937,0,3.638,v,4.7,1.337,true)
    }
    for (const s of both) {
      b.face(brass,s*1.572,.019,6.749,.033,11.977,-half)
      for (let i=0;i<8;i++) b.print('slats',s*1.829,.018,1.852+i*1.404,.294,1.339,steel,-half)
      b.lamp(0xff5637,s*5.812,2.412,2.71,6,2.61)
    }
    b.at(-7.672,0,6.681,half,()=>{
      b.block(0,.273,10.781,.58)
      b.box(ink,0,1.716,.108,10.713,3.337,.36)
      for (let i=0;i<9;i++) {
        const u=(i-4)*1.157
        b.box(wine,u,1.746,.281,1.108,3.16,.34)
        b.print('slats',u,2.59,.464,.887,.648,steel)
        b.print('panel',u,1.353,.466,.908,1.471,0x985252)
        b.box(ink,u,1.713,.497,.653,.297,.052)
        b.text(enamel,two(40+i),u,1.72,.53,.157)
      }
      b.shadow(0,.31,16.01,2.323)
      bar(b,0,3.553,.39,3.277,ruby)
    })
    b.at(8.066,0,1.451,0,()=>{
      b.block(0,0,2.589,1.614)
      b.box(sea,0,.826,0,2.536,1.61,1.554)
      b.box(tin,0,1.661,0,2.621,.104,1.576)
      b.print('slats',0,.992,.792,2.113,.642,ink)
      b.text(enamel,'FIXER',0,.442,.793,.139)
      for (const s of both) b.pipe(steel,[s*.603,1.721,0],[s*.603,4.923,0],.287)
      b.shadow(0,0,4.4,3.2)
    })
    b.at(7.342,0,12.835,pi,()=>{
      b.box(wine,0,1.966,.121,4.456,2.783,.144)
      b.text(milk,'CONTACT SHEET',0,2.974,.21,.156)
      for (let i=0;i<6;i++) b.print('dots',(i%3-1)*1.322,1.399+.878*Math.floor(i/3),
        .211,.861,.747,glow(0xff9c83,.46,'lightbox'))
    })
    b.lamp(0x97aed4,1.116,1.338,7.174,6.913,1.219)
  })
}

// Patch gallery runs across the back of the sort. The amber wire loom
// bends overhead into the small padded booth, visible from either approach.
function exchange(b) {
  b.at(-19,0,-93.658,0,()=>{
    b.block(0,.412,6.834,.899)
    b.shadow(0,.406,10.9,2.84)
    b.box(ink,0,2.043,.328,6.673,4.076,.597)
    b.box(teal,0,3.413,.642,6.668,.909,.174)
    b.sign(cream,'LISTENING BOOTH   >',0,3.436,.741,.322,.923)
    for (let i=-2;i<=2;i++) {
      const x=i*1.268
      b.box(i%2?brass:tin,x,1.537,.698,1.199,2.627,.139)
      b.print('slats',x,.739,.779,.996,.737,steel)
      b.box(ink,x,1.994,.78,1.029,1.437,.137)
      b.print('coil',x,2.176,.853,.864,.864,0xcab8a2)
      b.box(steel,x,1.537,.872,.856,.266,.053)
      b.text(gold,'WIRE '+two(i+3),x,1.538,.904,.093)
      b.face(glow(polar,1,'glass'),x,2.176,.868,.928,.926)
    }
    bar(b,0,4.042,.747,4.381,warm)
  })
  b.at(-9.553,0,-93.664,0,()=>{
    b.block(0,.299,11.213,.711)
    b.shadow(0,.48,17.373,2.738)
    for (let i=-4;i<=4;i++) {
      const x=i*1.214
      b.box(i%2?teal:sea,x,1.865,.251,1.144,3.695,.528)
      b.print('panel',x,2.364,.522,1.023,1.839,steel)
      b.print('slats',x,.809,.522,1.026,.853,ink)
      b.box(ink,x,2.365,.553,.683,1.641,.127)
      for (let j=0;j<6;j++) {
        const y=1.732+j*.254
        b.box(copper,x,y,.641,.563,.094,.129)
        b.face(i===3||j===4?glow(warm,.62):service(green),x-.145,y,.708,.141,.04)
      }
      b.text(enamel,'TR '+two(i+5),x,3.502,.534,.109)
      b.pipe(steel,[x,3.58,.341],[x,4.864,.341],.229)
    }
    for (const x of [-3.07,3.07]) bar(b,x,3.776,.619,2.784,cream,true)
  })
  b.at(-9.354,0,-86.341,pi,()=>{
    b.block(0,.468,11.03,1.081)
    b.shadow(0,.47,15.806,2.821)
    b.box(brown,0,1.099,.237,11.012,2.186,.467)
    b.box(brass,0,.983,.668,11.02,.146,.684)
    for (let i=0;i<5;i++) {
      const u=(i-2)*2.165
      b.box(sea,u,1.966,.334,2.095,2.739,.524)
      b.print('panel',u,2.179,.604,1.893,2.052,steel)
      b.box(ink,u,2.081,.639,1.702,1.724,.076)
      for (let j=0;j<5;j++) {
        const y=1.452+j*.318
        b.box(brass,u,y,.671,1.488,.174,.088)
        for (let k=0;k<6;k++) {
          const x=u+(k-2.5)*.251
          b.face(ink,x,y,.717,.124,.116)
          b.face(j===k&&i%2?glow(warm,.84):tin,x,y-.092,.725,.089,.023)
        }
      }
      for (let j=0;j<3;j++) {
        const x=u-.627+j*.251, v=u+.627-j*.251, y=2.723-(i+j)%3*.318
        b.box(tin,x,y,.757,.096,.096,.143)
        b.box(tin,v,1.453,.757,.096,.096,.143)
        b.line([signal,copper,ink][j],.022,[x,y,.791],[x,y-.071,.962],
          [x+.031,.667+j*.068,1.043],[(x+v)/2,.56+j*.14,1.073],
          [v-.03,1.177,.937],[v,1.453,.792])
      }
      b.text(milk,'LINE  '+two(i+11),u,3.069,.619,.122)
      bar(b,u,3.384,.687,1.213,i%2?cream:warm,i%2===1)
    }
  })
  // Wire drums in shipping cradles at both blind ends of the passage.
  for (const side of both) {
    b.at(side===1?7.631:-25.628,0,-89.97,side===1?-half:half,()=>{
      b.block(0,.777,6.748,1.642)
      b.shadow(0,.812,9.531,3.416)
      b.box(steel,0,.324,.67,6.541,.574,1.5)
      for (let j=-1;j<=1;j++) {
        const u=j*2.051
        b.box(ink,u,1.641,.223,1.892,2.159,.327)
        b.pipe(brown,[u,1.683,.36],[u,1.683,1.433],.793,.793,24)
        b.print('coil',u,1.683,1.442,1.722,1.722)
        b.round(steel,u,1.683,1.46,.952,.818)
        b.round(tin,u,1.683,1.466,.109)
        b.box(safety,u,.425,1.434,.84,.112,.11)
      }
      bar(b,0,3.272,.337,3.179,polar,true)
      b.lamp(warm,0,2.8,2.211,6,2.037)
    })
  }
  // The loom loops down in discrete suspended bays. It turns towards the
  // recording head at the intersection, giving the exchange a low vault.
  for (let i=-3;i<=3;i++) {
    const z=-90+i*.194
    const c=i%2?ink:brass
    b.line(c,.057,[-24.32,3.565,z],[-19.2,4.061,z],[-15.23,3.373,z],
      [-11.082,4.058,z],[-6.789,3.307,z],[-3.09,4.029,z],
      [-.569+i*.153,3.818,z-.547],[i*.18,3.931,-93.993])
  }
  for (const x of [-19.23,-11.07,-3.129]) {
    b.box(steel,x,3.873,-90,.132,.171,2.372)
    for (const s of both) b.box(tin,x,4.484,-90+s,.076,1.274,.076)
    b.box(service(),x,3.762,-90,.13,.061,1.372)
    b.lamp(warm,x,3.428,-90,6.237,4.149,true)
  }
  for (const s of both) {
    b.face(brass,-9.72,.017,-90+s*1.162,19.546,.041,-half)
    b.face(brass,s*1.132,.019,-90,.044,7.847,-half)
  }
  for (let i=0;i<6;i++) for (const s of both) {
    b.face(glow(warm,.66),-17.328+i*2.888,.024,-90+s*.173,.032,.389,-half,s*.48)
  }
  b.at(4.286,0,-93.57,0,()=>{
    b.box(coal,0,1.934,.051,3.843,3.547,.207)
    b.box(teal,0,1.91,.153,3.632,3.186,.133)
    b.print('crest',0,2.208,.224,1.617,1.617,brass)
    b.text(milk,'WIRE EXCHANGE',0,.947,.227,.224)
    b.lamp(cream,0,2.687,1.888,6.3,1.937)
    b.block(0,.104,3.852,.25)
  })
}

function headphones(b,x,y,z) {
  b.at(x,y,z,0,()=>{
    b.line(tin,.024,[-.172,0,0],[-.222,.268,0],[-.137,.427,0],[0,.456,0],
      [.137,.427,0],[.222,.268,0],[.172,0,0])
    b.line(ink,.034,[-.191,.341,0],[-.117,.434,0],[0,.457,0],[.117,.434,0],[.191,.341,0])
    b.pipe(brass,[0,.396,-.392],[0,.396,.028],.041)
    for (const s of both) {
      b.pipe(coal,[s*.098,0,0],[s*.172,0,0],.139)
      b.pipe(copper,[s*.172,0,0],[s*.213,0,0],.118,.068)
      b.pipe(ink,[s*.194,0,-.087],[s*.194,.121,-.087],.013)
    }
    b.line(ink,.012,[-.157,-.097,0],[-.249,-.373,.147],[-.063,-.683,.327],
      [.124,-.617,.412],[.327,-.427,.212],[.397,-.427,.086])
  })
}

function voiceReel(b,x,y,z) {
  b.at(x,y,z,0,()=>{
    b.pipe(ink,[0,0,-.32],[0,0,0],.482,.482,32)
    b.print('coil',0,0,.004,.92,.92)
    b.round(brass,0,0,.012,.469,.407)
    b.round(gold,0,0,.016,.421,.412)
    for (let i=0;i<5;i++) {
      const a=i*tau/5+x
      b.box(tin,.264*Math.sin(a),.264*Math.cos(a),.033,.059,.404,.036,0,0,-a)
      b.box(ink,.294*Math.sin(a),.294*Math.cos(a),.052,.013,.204,.006,0,0,-a)
    }
    b.pipe(steel,[0,0,.012],[0,0,.068],.114)
    b.round(tin,0,0,.072,.076)
    b.face(ink,0,0,.074,.097,.018,0,0,.96)
    b.face(glow(silver,1,'glass'),.069,.201,.082,.391,.051,0,0,-.493)
  })
}

function horn(b) {
  b.at(0,2.712,.283,0,()=>{
    // Inner and outer profiles of a spun brass exponential horn. The
    // aperture is deep enough to hide the roots of the glowing growth.
    b.turn(copper,0,0,0,[[.209,.032],[.281,.392],[.394,.706],[.606,.899],
      [1.031,1.122],[1.26,1.211],[1.255,1.289]],48,half)
    b.turn(0x84603d,0,0,0,[[1.255,1.289],[1.161,1.283],[.831,1.17],[.57,1.036],
      [.359,.812],[.249,.584],[.139,.059]],48,half)
    b.round(brass,0,0,1.301,1.268,1.197)
    b.round(gold,0,0,1.303,1.247,1.226)
    b.round(ink,0,0,.131,.19)
    b.round(glint,0,0,.139,.124,.102)
    b.round(glow(green,.83),0,0,.603,.249,.225)
    for (let i=0;i<16;i++) {
      const a=i*tau/16,x=Math.sin(a),y=Math.cos(a)
      b.box(ink,x*1.228,y*1.228,1.304,.047,.089,.028,0,0,-a)
      b.box(gold,x*1.228,y*1.228,1.322,.024,.039,.012,0,0,-a)
      if (i%2===0) b.line(brass,.012,[x*.317,y*.317,.777],[x*.587,y*.587,1.054],
        [x*.851,y*.851,1.189],[x*1.19,y*1.19,1.311])
    }
    for (let i=0;i<13;i++) {
      const a=i*tau/13,x=Math.sin(a),y=Math.cos(a)
      b.line(glint,.0068,[x*.081,y*.081,.182],[x*.118,y*.118,.537],
        [x*.204,y*.204,.816],[x*.355,y*.355,1.018],[x*.576,y*.576,1.204])
      filament(b,.926,x*.557,y*.557,1.203,half-a,.316+b.rand()*.367,6)
    }
    b.halo(green,0,0,1.016,1.403,1.403,.79)
    b.halo(green,0,0,1.343,2.982,2.969,.231)
    b.lamp(green,0,.121,1.49,3.4,2.88)
  })
}

function recordingHead(b) {
  b.block(0,1.172,4.87,2.117)
  b.shadow(0,1.44,7.4,4.146)
  b.box(ink,0,.518,1.029,4.696,1.027,1.987)
  b.box(brown,0,1.032,1.127,4.89,.134,2.097)
  b.box(brass,0,1.016,2.184,4.881,.038,.047)
  b.box(teal,0,1.603,1.397,3.092,1.137,.424)
  b.box(ink,0,1.593,1.61,2.998,1.03,.161)
  b.box(sea,0,1.587,1.693,2.927,.982,.079)
  for (const s of both) {
    b.print('slats',s*1.603,.517,2.039,1.217,.684,steel)
    b.box(steel,s*2.187,.529,2.077,.082,.931,.105)
    b.box(ink,s*1.871,2.281,.693,.791,2.391,.591)
    b.print('felt',s*1.871,2.284,.997,.683,2.251,brown)
    b.box(brass,s*1.87,3.576,.875,.883,.173,.534)
    b.box(service(warm),s*1.87,3.511,1.144,.719,.052,.047)
    b.lamp(cream,s*1.875,3.106,1.682,4.367,3.327,true)
    voiceReel(b,s*.926,1.627,1.919)
    b.box(brass,s*1.528,1.531,1.659,.056,.936,.202)
    // One continuous wire from each reel over its ceramic guide.
    b.pipe(milk,[s*.389,1.277,1.771],[s*.389,1.277,1.955],.075)
    b.round(steel,s*.389,1.277,1.959,.032)
    b.line(gold,.007,[s*.936,1.214,1.964],[s*.465,1.217,1.957],
      [s*.382,1.211,1.958],[s*.323,1.287,1.964],[s*.214,1.542,1.961],[0,1.552,1.949])
  }
  b.box(steel,0,1.578,1.844,.519,.736,.342)
  b.box(ink,0,1.551,2.022,.421,.471,.139)
  b.face(glow(warm,.93),0,1.571,2.093,.327,.142)
  for (let i=-6;i<=6;i++) {
    const h=.028+.082*Math.abs(Math.cos(i*5.3))
    b.face(ink,i*.023,1.579,2.095,.012,h)
  }
  tell(b,'wire',0,1.389,2.102)
  b.text(gold,'VOICE',0,1.732,2.095,.05)
  b.box(ink,0,.532,2.047,1.837,.711,.078)
  b.sign(cream,'WIRE RECORDER',0,.634,2.091,.127)
  b.text(gold,'SABLE    /    03',0,.402,2.091,.073)
  b.print('tape',-1.851,1.109,1.641,.364,.788,enamel,-half,-.151)
  headphones(b,-1.88,1.873,1.359)
  gauge(b,1.872,2.664,1.021,.247)
  b.box(ink,1.881,1.334,1.369,.567,.525,.724)
  for (let i=0;i<6;i++) b.box(copper,1.874,1.134+i*.077,1.741,.478,.037,.038)
  b.lamp(green,0,1.818,2.353,3.063,1.327)
  b.lamp(warm,-1.936,1.76,2.683,3.79,1.263)
  for (let i=0;i<5;i++) {
    const x=.603+i*.059
    b.line(glint,.004,[x-.287,2.504,1.614],[x-.41,2.313,1.851],
      [x-.116,2.082,2.096],[x,1.826,2.039],[x+.331,1.691,2.042])
    if (i%2) filament(b,.626,x-.102,2.091,2.111,-.497,.421,4)
  }
}

function listeningBooth(b) {
  b.at(0,0,-101.656,0,()=>{
    b.box(ink,0,2.127,.082,7.168,4.237,.153)
    for (let i=-3;i<=3;i++) b.print('felt',i,2.288,.166,.984,3.874,brown)
    horn(b)
    recordingHead(b)
    for (const s of both) b.at(s*3.657,0,3.754,-s*half,()=>{
      b.block(0,.187,6.93,.464)
      b.box(ink,0,2.107,.072,6.942,4.208,.158)
      for (let i=-3;i<=3;i++) for (let j=0;j<4;j++) {
        const x=i*.959,y=.727+j*.917
        b.print('felt',x,y,.16,.91,.876,j%2?0x643f35:0x463137)
        for (let k=-2;k<=2;k++) {
          const d=k*.171
          b.box(j%2?0x34252a:0x513634,x+(j%2?0:d),y+(j%2?d:0),.222,
            .171,.816,.17,0,.713,j%2?half:0)
        }
      }
      b.box(brass,0,.246,.312,6.943,.063,.191)
      b.box(ink,0,3.972,.312,6.943,.203,.187)
      b.box(glow(warm,1.08),0,3.959,.418,5.967,.038,.048)
      b.box(glow(warm,.93),0,.178,.263,5.967,.031,.041)
      b.halo(warm,0,3.917,.424,8.732,.691,.33)
      b.shadow(0,.363,11.281,1.91)
      for (const u of [-1.739,1.739]) b.lamp(warm,u,3.601,.883,4.117,1.89)
    })
    for (let i=-2;i<=2;i++) {
      b.box(ink,i*.799,4.279,4.331,.557,.316,6.256)
      b.print('felt',i*.799,4.114,4.373,.472,5.757,brown,half)
    }
    b.round(ink,0,.017,4.119,2.047,1.741,-half)
    b.round(brass,0,.019,4.119,1.955,1.931,-half)
    for (let i=0;i<50;i++) {
      const a=i*tau/50
      b.face(i%5?tin:gold,Math.sin(a)*1.837,.024,4.119+Math.cos(a)*1.837,
        .024,i%5 ? .072 : .149,-half,a)
    }
    b.lamp(0x95b9ce,0,2.163,5.633,4.779,1.291)
  })
}

// A single piece of undeliverable post lifts out of the catcher and feeds
// itself, edge first, back into the drum. Leaving the booth puts this in the
// sightline through the exchange doors even after a long inspection.
function returnLetter(mesh) {
  const start=-76.61
  let armed=false,elapsed=-1
  mesh.position.set(0,1.16,start)
  mesh.rotation.set(-1.12,pi,.16,'YXZ')
  return (s,dt)=>{
    const v=s.voyage, p=s.shore?.p
    if (!p||!v?.outside||!v.wreck||s.place!=='rings'||!v.records?.wire||!mesh.visible) return
    if (elapsed<0) {
      if (Math.abs(p[0])<4&&p[2]<-94) armed=true
      if (!armed||p[2]<-90.8||p[2]>-81||Math.abs(p[0])>3.7) return
      elapsed=0
    }
    elapsed+=dt
    const rise=smooth(elapsed/1.87), feed=smooth((elapsed-1.73)/1.09)
    const roll=Math.sin(pi*rise), fold=smooth((elapsed-1.46)/.8)
    mesh.position.set(.33*roll,1.16+1.41*rise,start-.26*roll+1.59*feed)
    mesh.rotation.set(-1.12+.97*rise-(half-.15)*fold,pi+.39*roll,.16*(1-rise)-.66*roll,'YXZ')
    if (feed===1) mesh.visible=false
  }
}

export function createMailroom(T,group,place,seed=7) {
  const root=new T.Group()
  root.name='DSS Sable / survey and post'
  const colliders=[], sites=instruments.map(([id,name,...p])=>({id,name,p,range:3}))
  const paint=finishes(T,seed)
  const b=foundry(T,root,paint,colliders,seed)
  shell(b)
  breach(b,6,-50.85,7.8,5.7,false)
  breach(b,13,-71.25,17.5,13.4,true)
  collar(b)
  emergencyBus(b)
  carousel(b)
  catcher(b)
  dispatchDesk(b)
  sortingHall(b)
  darkroom(b)
  exchange(b)
  listeningBooth(b)
  b.print('airmail',0,0,0,.56,.342,glow(0xfff3cb,1.02,'letter'))
  b.finish()
  const retrieve=returnLetter(root.getObjectByName('Sable / letter'))
  group.add(root)
  const {mats,bus}=paint
  let disposed=false, first=true, charge=0
  function illuminate(records) {
    bus.value=smooth(charge)
    mats.service.color.setScalar(bus.value)
    mats.bloom.opacity=bus.value
    for (const {id} of sites) {
      const read=records?.[id]
      mats[id].color.setHex(read?green:warm).multiplyScalar(read ? .76 : 1.6)
    }
  }
  illuminate()
  function update(s,dt,localCamera) {
    if (disposed||s.paused) return
    const step=Number.isFinite(dt)?Math.max(0,dt):0
    const records=s.voyage?.records
    charge=records?.switchboard ? (first?1:Math.min(1,charge+step/1.42)) : 0
    first=false
    illuminate(records)
    retrieve(s,step)
  }
  function dispose() {
    if (disposed) return
    disposed=true
    root.removeFromParent()
    for (const mesh of root.children) mesh.geometry.dispose()
    root.clear()
    paint.dispose()
  }
  return {colliders,sites,update,dispose}
}
