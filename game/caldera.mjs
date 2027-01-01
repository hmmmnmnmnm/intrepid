// Caldera 09 at shift change. The wind is blowing out of the pass, and
// light from the terminal falls across the rain-darkened service apron.
// The apron covers 430 metres. Fade the last empty strip into the same
// directional mist the sky draws below the foothills. Match the horizon
// through the bridge camera and from high astern without a second dome.
const distantYard=/* glsl */ `
  vec3 shiftMist(vec3 ray,sampler2D tex) {
    vec2 bearing = ray.xz/max(.0001,length(ray.xz));
    vec2 uv = bearing*.41+ray.y*vec2(.316,1.85);
    vec2 bank = texture2D(tex,uv).rg;
    float wind = texture2D(tex,2.6*uv+bank*.051).r;
    float slant = pow(max(0.,dot(ray,normalize(vec3(-.69,.067,-1.)))),12.);
    float limit = -.26+.13*(bank.x-.5)+.04*wind;
    float haze = smoothstep(limit,.036,ray.y)*(.49+.48*bank.g+.25*wind);
    return vec3(.0086,.0212,.045) + haze*(vec3(.064,.079,.101) +
        slant*vec3(.232,.103,.029));
  }
`
const dawn=distantYard+/* glsl */ `
  float ridgeAt(vec2 dir, float layer) {
    vec2 p = dir * (.37+.029*layer) + vec2(.43,.27)*layer;
    float shoulder = texture2D(grain,p*.21).g;
    float face = texture2D(grain,p).r;
    float scree = abs(texture2D(grain,p*4.7).r-.5);
    return .17*shoulder + .064*face + .04*scree + .009*texture2D(grain,p*16.).g;
  }
  vec3 badWeather(vec3 ray) {
    vec2 bearing = ray.xz/max(.0001,length(ray.xz));
    vec3 east = normalize(vec3(-.69,.067,-1.));
    float a = max(0.,dot(ray,east));
    float slant = pow(a,14.);
    float horizon = smoothstep(-.017,.16,ray.y);
    vec2 uv = .037*ray.xz / max(.042,ray.y+.068);
    vec2 scud = texture2D(grain,uv*2.09).rg;
    float vapour = texture2D(grain,(uv+scud*.039)*.93).r;
    float light = .42+.68*scud.g;
    vec3 result = mix(vec3(.22,.279,.386),vec3(.048,.098,.186),horizon);
    result += vec3(.86,.393,.116)*slant*(.34+.77*(1.-horizon));
    result += vec3(1.65,.883,.315)*pow(a,430.);
    float cloud = smoothstep(.29,.758,.72*vapour+.28*scud.x);
    result *= light*(1.-.8*cloud);
    result += vec3(.29,.161,.081)*slant*smoothstep(.54,.78,vapour);
    // Layered caldera rim. The foremost ridge falls into the fog colour
    // of the actual apron where the last concrete slab ends.
    float back = ridgeAt(bearing,1.)-.031;
    float front = ridgeAt(bearing,2.)*.81-.048;
    float lit = max(.0,back-ridgeAt(bearing + .0021*vec2(-bearing.y,bearing.x),1.)+.031);
    vec3 ash = vec3(.059,.097,.151)+slant*vec3(.351,.155,.036);
    ash += lit * vec3(3.8,2.4,1.4);
    result = mix(ash,result,smoothstep(back-.002,back+.002,ray.y));
    vec3 ridge = vec3(.011,.025,.057)+.31*ash;
    result = mix(ridge,result,smoothstep(front-.001,front+.001,ray.y));
    vec3 veil = (.64+.64*scud.x)*vec3(.077,.101,.14)+vec3(.285,.136,.052)*slant;
    result = mix(result,veil,.71*exp(-abs(ray.y-.023)*40.));
    return mix(shiftMist(ray,grain),result,smoothstep(-.013,.051,ray.y));
  }
`
export const calderaSky={view:[dawn,'badWeather(ray)']}

// Intersect reflected sight lines with the physical floodlight stations.
// Break up their highlights with the existing aggregate texture. No mirror
// camera, planar render target or shadow pass.
const wetApron=/* glsl */ `
  float runoff = smoothstep(.372,.648,stain.g*.71+micro.r*.29);
  vec2 reflection = (p-cameraPosition.xz)/max(.6,cameraPosition.y+5.);
  vec2 sheen = p + reflection * 6.85;
  float wear = .28*stain.b + .44*micro.r + .28*texture2D(berthDetail,p*vec2(.5,.086)).g;
  sheen += (micro.rg-.5)*vec2(2.7,3.1);
  float catchLight = falloff(vec2(abs(sheen.x)-26.,abs(mod(sheen.y,10.)-5.)-3.53),vec2(.93,1.82));
  float bar = band(abs(sheen.x)-3.28,2.1)*falloff(vec2(.0,sheen.y+34.),vec2(1.,4.6));
  vec2 sodium = sheen + reflection * (9.53 - 6.85);
  float lamp = falloff(vec2(abs(abs(sodium.x)-15.245)-3.145,sodium.y+34.94),vec2(1.16,3.6));
  float pool = falloff(vec2(abs(p.x)-3.3,p.y+33.42),vec2(2.5,4.21));
  float train = falloff(vec2(abs(q.x)-4.68, mod(p.y+3.3,6.35)-3.175),vec2(1.08,2.92));
  float tyre = max(band(q.x-4.,1.45),band(q.x-1.93,.56));
  diffuseColor.rgb *= (.56 + .27*wear) * (1.-.49*runoff-.13*tyre);
  roughnessFactor = mix(roughnessFactor,.125+.14*wear,runoff*.8*(1.-seam));
  totalEmissiveRadiance += (.63*runoff+.12)*(.29+wear)*
      (vec3(.81,.447,.175)*(bar*.41+lamp*.8) + vec3(.34,.56,.87)*catchLight*.27);
  totalEmissiveRadiance += vec3(.182,.102,.043)*pool*wear + .008*train*vec3(.42,.52,1.);
`

const wallWear=/* glsl */ `
  vec3 spot = cameraPosition-(vViewPosition*mat3(viewMatrix));
  float altitude = spot.y + 5.;
  vec2 plane = vec2(spot.x+.82*spot.z,spot.y);
  vec3 fleck = texture2D(gritMap,.32*plane).rgb;
  vec3 drips = texture2D(gritMap,vec2(.15,.022)*plane).rgb;
  float streak = smoothstep(.47,.68,.35*fleck.r+.65*drips.g);
  float dirt = smoothstep(.0,.91,.49*(1.-smoothstep(.26,3.,altitude))+.6*streak);
  float clearance = smoothstep(.0,.58,altitude);
  diffuseColor.rgb *= (.82-.43*dirt-.32*drips.r)*(.74+.28*clearance);
  roughnessFactor = clamp(roughnessFactor + .23*dirt + .17*(fleck.r-.5),.18,.88);
  // Pairs of recessed downlights above the pressure doors, plus the
  // old orange sodium lamps under the flanking equipment galleries.
  vec3 sh = vec3(abs(spot.x), altitude, spot.z+37.);
  float gate = smoothstep(-5.,1.,sh.z)*(1.-smoothstep(1.2,8.,sh.z));
  vec2 dl = vec2(sh.x-3.28,sh.y-5.5);
  vec2 wl = vec2(abs(sh.x-15.245)-3.145,sh.y-8.52);
  float arc = exp(-dot(dl*vec2(.62,.43),dl*vec2(.62,.43))) * gate;
  float heater = exp(-dot(wl*vec2(.85,.34),wl*vec2(.85,.34))) * gate;
  totalEmissiveRadiance += (diffuseColor.rgb+.017) * (arc*vec3(3.89,3.12,2.06)+heater*vec3(4.85,1.71,.39));
`

// Thin, wind-sheared condensation from a handful of pressure relief stacks.
// The plume axes bend in world space, even on the bridge's other cameras.
// All vents share one draw, the orbital sky's grain and the game clock.
function steam(T,vents,grain,clock){
  const mat=new T.ShaderMaterial({
    uniforms:{grain,clock},transparent:true,depthWrite:false,
    vertexShader:/* glsl */ `
      varying vec3 column;
      varying float distanceFade;
      void main(){
        vec3 vent = instanceMatrix[3].xyz;
        float rise = instanceMatrix[1].y;
        float h = uv.y;
        vec3 p = vent + rise*vec3(.68*h*h, h, .225*h*h);
        vec3 axis = normalize(cross(vec3(0.,1.,0.),cameraPosition-vent));
        vec3 offset = axis * (uv.x-.5) * rise;
        float seed = fract(vent.x*.074 + vent.z*.035);
        distanceFade = .94 - .53 * smoothstep(105.,300.,length(cameraPosition-p));
        column = vec3(uv.x-.5,h,seed);
        gl_Position = projectionMatrix * viewMatrix * vec4(p+offset,1.);
      }`,
    fragmentShader:/* glsl */ `
      uniform sampler2D grain;
      uniform float clock;
      varying vec3 column;
      varying float distanceFade;
      void main(){
        float h = column.y;
        vec2 st = column.xy * vec2(.92,.71) + column.z;
        st.y -= .044*clock;
        vec2 curl = texture2D(grain,st).rg - .5;
        vec2 wisp = texture2D(grain,st*1.87+.27*curl).rg;
        float vapour = texture2D(grain,st*4.1+.29*wisp).g;
        float radius = (.018+h*.363)*(.88+.69*wisp.g);
        float r = abs(column.x - (.027+h*.36)*curl.x)/radius;
        float soft = 1.-smoothstep(.08,1.,r);
        float density = .32+.53*smoothstep(.19,.81,vapour*.42+wisp.x*.58);
        float fade = (1.-smoothstep(.03,1.,h))*(1.-smoothstep(.36,.49,abs(column.x)));
        vec3 shade = mix(vec3(.075,.108,.137),vec3(.397,.33,.261),
                         .25+.65*wisp.y+.1*column.z);
        gl_FragColor = vec4(shade,distanceFade*density*fade*soft*.72);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const batch=new T.InstancedMesh(new T.PlaneGeometry(1,1,1,9),mat,vents.length)
  batch.name='Caldera / Relief stacks'
  const placement=new T.Matrix4()
  for(const [i,[x,y,z,h]] of vents.entries())batch.setMatrixAt(i,placement.makeScale(h,h,h).setPosition(x,y,z))
  // The bend runs beyond the nominal quad. Cull with the berth as a whole.
  batch.frustumCulled=false
  return batch
}

// The fore gate sits at station -37. Keep the transfer crane, heat
// exchangers and pipe bridges behind the gate, clear of the flight line.
function serviceLine(T,apron,layer,grain,clock){
  const iron=0x232c33,lead=0x3e4548,primer=0x9b542c,alloy=0x697071
  const frames=[],lamps=[],drums=[],vents=[]
  const up=new T.Vector3(0,1,0),colour=new T.Color()
  const v=(x,y,z)=>new T.Vector3(x,y,z)
  function item(list,tint,pos,size,q){
    list.push([new T.Matrix4().compose(pos,q||new T.Quaternion(),size),tint])
  }
  function block(tint,x,y,z,w,h,d){item(frames,tint,v(x,y,z),v(w,h,d))}
  function barrel(tint,x,y,z,r,h){item(drums,tint,v(x,y,z),v(r,h,r))}
  function light(tint,x,y,z,w,h,d){item(lamps,tint,v(x,y,z),v(w,h,d))}
  function bar(tint,a,b,width,depth=width){
    const axis=b.clone().sub(a)
    item(frames,tint,a.clone().lerp(b,.5),v(width,axis.length(),depth),
      new T.Quaternion().setFromUnitVectors(up,axis.normalize()))
  }
  function cable(a,b,sag,gauge=.097){
    let point=a
    for(let j=1;j<=14;j++){
      const t=j/14,next=a.clone().lerp(b,t)
      next.y-=4*sag*t*(1-t)
      bar(iron,point,next,gauge)
      point=next
    }
  }
  // A trussed travelling hoist, including tie rods and a dormant block.
  function truss(a,y,z,count,span,h){
    block(iron,a+count*span*.5,y,z,count*span,.41,1.43)
    for(const s of [-1,1]){
      const edge=z+s*.82
      block(lead,a+count*span*.5,y+h,edge,count*span,.24,.27)
      for(let j=0;j<=count;j++){
        const x=a+j*span
        block(iron,x,y+h*.5,edge,.21,h,.22)
        if(j<count)bar(lead,v(x,y+(j%2)*h,edge),v(x+span,y+((j+1)%2)*h,edge),.19)
      }
    }
  }
  function mast(x,z,h){
    block(iron,x,-.4,z,5.35,9.2,4.6)
    for(const s of [-1,1])for(const t of [-1,1]){
      block(lead,x+s*1.51,h/2,z+t*1.36,.33,h,.36)
      for(let j=3;j<h-2.9;j+=3)bar(iron,v(x+s*1.51,j,z+t*1.36),v(x-s*1.51,j+3,z+t*1.36),.16)
    }
    for(let j=5;j<h-1;j+=4)block(lead,x,j,z,3.52,.16,3.1)
    block(primer,x,h+.12,z,3.74,.78,3.54)
    block(lead,x,h+1.1,z,.73,2.1,1)
    block(iron,x,h+2.58,z,.18,3.8,.16)
    light(0xff3711,x,h+4.5,z,.26,.27,.23)
  }
  // Rows of separators follow the utility line. Each shell has a ring
  // deck, a narrow return riser and a header going to the next vessel.
  function separator(x,z,top,r,side,band){
    const shell=band?0x626967:0x495358
    barrel(iron,x,-4.12,z,r*1.13,1.85)
    barrel(shell,x,(top-3.5)*.5,z,r,top+3.5)
    for(const [y,d,mat,h] of [
      [-2.31,1.02,iron,.43],[(top-2.64)*.5,1.02,lead,.23],
      [top-1.47,1.008,band?primer:iron,.82],[top-.75,1.015,iron,.2],
      [top+.12,1.17,iron,.35],[top+.44,.83,alloy,.36],
      [top+.81,.62,lead,.42],[top+1.29,.24,iron,.62]
    ])barrel(mat,x,y,z,r*d,h)
    // The two posts also carry conduit trays. Face the work lights
    // at the inboard ladder, with a red beacon on the tallest vessel.
    for(const s of [-1,1]){
      const a=x-side*r*1.05,b=z+s*r*.39
      block(iron,a,(top-3.42)*.5,b,.16,top+5.87,.18)
      bar(lead,v(a,top+1.27,b),v(x-side*r*.61,top+1.27,z+s*r*.95),.12)
      bar(lead,v(a,top+1.27,b),v(a,top+1.27,z),.12)
    }
    const feed=x+side*(r+.68)
    barrel(lead,feed,(top-3.8)*.5,z,.27,top+6.55)
    block(lead,(feed+x)/2,top+1.43,z,r+1.13,.43,.51)
    block(iron,x,top-.17,z+r,.91,.41,.43)
    light(0xffd79f,x,top-.36,z+r+.22,.65,.21,.1)
    if(top>12){
      if(side*x<86&&x<60){
        const a=x+side*r*.71
        barrel(lead,a,top+1.52,z-.58,.28,2.83)
        barrel(iron,a,top+2.84,z-.58,.39,.36)
        vents.push([a,top+3,z-.58,top*1.71])
      }
      barrel(lead,x,top+2.72,z,.112,2.46)
      light(0xff4c26,x,top+4,z,.24,.28,.26)
    }
  }
  function plant(x,z,side,heights,span){
    const start=x-(heights.length-1)*span*.5
    const y=Math.min(...heights)-2.9
    const width=span*heights.length
    const r=span*.344
    for(const [i,top] of heights.entries()){
      const a=start+i*span
      separator(a,z,top,r,side,i%2)
      if(i){
        const h=Math.min(top,heights[i-1])+.92
        block(lead,a-span*.5,h,z-.6,span,.54,.69)
      }
    }
    const edge=z+r+1.18
    truss(start-span*.44,y,edge,heights.length*2,span*.48,1.24)
    for(const s of [-1,1]){
      const end=x+s*(width*.5-.73)
      block(iron,end,(y-5)*.5,edge,.52,y+5,.53)
      block(lead,end,y,edge-1.48,.43,.49,3.65)
    }
    block(iron,x,-3.11,edge,width+1.34,3.87,3.16)
    block(lead,x,-1.18,edge,width+1.59,.31,3.48)
    for(let n=0;n<heights.length;n++){
      const a=start+span*n
      block(lead,a,-3.03,edge+1.58,span*.78,2.45,.45)
      for(let j=0;j<4;j++)block(iron,a,-2.14-j*.49,edge+1.85,span*.74,.28,.18)
      if(n%2)light(0xffc782,a,y-.37,edge+.57,2,.23,.14)
    }
  }
  plant(-69,-83,-1,[7.1,15.7,13.3],7.75)
  plant(62,-75,1,[13.4,10.8],8.84)
  plant(37,-102.5,1,[17.87,12.8,9.2],6.42)
  plant(-26,-102,-1,[6.1,8.9,8.9,5.5],8.3)
  // The high-pressure manifold crosses the road on outriggers.
  truss(20,7.27,-86,13,3.35,1.7)
  for(const x of [20,40.1,60.2])mast(x,-86,8.6)
  for(const s of [-1,1])block(lead,41.7,8.13,-86+s*.31,43.5,.53,.45)
  mast(-43,-82,14)
  truss(-65,9,-82,16,3.25,1.76)
  for(const x of [-64,-57,-24,-14])bar(lead,v(-43,15,-82),v(x,10.83,-82),.136)
  block(lead,-37,8.25,-81.2,3.91,2.28,2.42)
  light(0xffb868,-37,8.37,-79.96,3.25,.45,.059)
  for(const x of [-21.45,-20.55])block(iron,x,6.76,-82,.114,4.51,.108)
  block(primer,-21,4.54,-82,1.66,.84,.91)
  block(iron,-21,3.86,-82,.29,.85,.29)
  for(const side of [-1,1]){
    const z=-56
    const x=side*21.55
    mast(x,z,7.14)
    for(const n of [0,1,2])cable(v(x,6.19+n*.55,z),v(side*50,4.47+n*.53,-38.65),2.27+n*.23)
    for(const a of [0,.73])cable(v(x,6.21+a,z),v(3.46*side,3.68+a,-43.68),1.34+a*.36)
    block(iron,x,5.57,z+1.9,3.44,.91,.53)
    for(const dx of [-1,0,1])light(0xffd59b,x+dx,5.57,z+2.21,.82,.42,.27)
    for(const d of [0,1]){
      const px=side*(12.1+d*6.29)
      block(lead,px,2.87,-36.51,.25,2.81,.23)
      bar(iron,v(px,4.16,-36.49),v(px,4.75,-35.2),.22)
      block(iron,px,4.68,-35.14,1.53,.31,.58)
      light(0xffb166,px,4.53,-34.94,1.31,.15,.32)
    }
    // The roads break up into warehouse bays and workshops. Stagger
    // the spans, roof heights and lit offices along the two elevations.
    let cursor=side===1?-6:-3
    const widths=side===1?[13.7,19.8,9.4,16.1,25.7,11]:[17.7,23,14,11.4,21.1,12.8]
    for(const [n,w] of widths.entries()){
      const px=side*(cursor+w*.5),pz=-123-(n*17+(side+1)*3)%23
      cursor+=w+1.5
      const h=4+(n*7+side+1)%5*1.46
      block(lead,px,h*.5-5,pz,w,h,21)
      block(iron,px,h-4.9,pz,w+.6,.53,21.53)
      block(iron,px,h-6.3,pz+10.62,w-.5,1.88,.48)
      for(let j=1;j<w-2;j+=1.64){
        const dx=px-w/2+j
        if((n+Math.floor(j))%3)light(n%2?0xffae57:0xb0cfdb,dx,h-6.3,pz+10.91,1.28,.8,.11)
      }
      for(const a of [-.34,.18])block(lead,px+w*a,h-4.27,pz+6.28,w*.15,1.34,4.2)
    }
    // Keep the gap between the tank farm and the handling deck.
    // Racks carry the dark return line under the insulated feed.
    const centre=side*92
    for(const [j,z] of [-44,13,69,117].entries()){
      const tower=side===1?j%2:1-j%2
      const x=centre+side*(tower?1.76:8.3)
      const h=[6.2,8.83,5.64,7.2][j]
      plant(x,z+side*3.9,side,tower?[h*1.65,h,h+.9]:[h,h+1.81],tower?6.92:8.1)
      for(const n of [0,1]){
        block(n?lead:iron,(x+side*76)*.5,1.1+n*1.08,z+side*3.9,Math.abs(x)-76,.64,.79)
      }
    }
    for(let j=0;j<=14;j++){
      const z=-54+j*13
      for(const s of [-1,1])block(iron,side*(76+s*1.21),-1.44,z,.39,7.12,.5)
      block(lead,side*76,.46,z,3.23,.49,.8)
      for(const n of [0,1]){
        if(j<14)block(n?alloy:iron,side*76,1.1+n*1.08,z+6.5,1,.76,13.02)
      }
      if(!(j%3))light(0xffb575,side*74.74,.39,z,.25,.25,.66)
    }
  }
  const geometry=new T.BoxGeometry()
  const cylinder=new T.CylinderGeometry(1,1,1,12)
  const plumes=steam(T,vents,grain,clock)
  plumes.layers.enable(layer)
  apron.add(plumes)
  const fixtures=[plumes]
  for(const [items,mat,label,shape=geometry] of [
    [frames,new T.MeshStandardMaterial({roughness:.73,metalness:.46}),'Process line'],
    [drums,new T.MeshStandardMaterial({roughness:.53,metalness:.58}),'Separators',cylinder],
    [lamps,new T.MeshBasicMaterial({color:new T.Color(4.1,3.27,2.41)}),'Gantry lights']
  ]){
    const batch=new T.InstancedMesh(shape,mat,items.length)
    batch.name='Caldera / '+label
    for(let i=0;i<items.length;i++){
      batch.setMatrixAt(i,items[i][0])
      batch.setColorAt(i,colour.setHex(items[i][1]))
    }
    batch.layers.enable(layer)
    fixtures.push(batch)
    apron.add(batch)
  }
  return ()=>{
    for(const group of fixtures){
      group.removeFromParent()
      group.dispose()
      group.material.dispose()
    }
    geometry.dispose()
    cylinder.dispose()
    plumes.geometry.dispose()
  }
}

export function dressBerth(T,ground,layer,grain){
  const apron=ground.parent
  const floor=apron.children.find(n=>n.geometry?.isPlaneGeometry||n.geometry?.type==='PlaneGeometry')
  const modified=new Map()
  function treat(mat,slab){
    if(!mat?.isMeshStandardMaterial||modified.has(mat))return
    const key=mat.customProgramCacheKey,compile=mat.onBeforeCompile
    modified.set(mat,{compile,key})
    mat.onBeforeCompile=function(shader,renderer){
      compile.call(this,shader,renderer)
      shader.uniforms.gritMap=grain
      const start='#include <lights_physical_fragment>'
      shader.fragmentShader='uniform sampler2D gritMap;\n'+(slab?distantYard:'')+
        shader.fragmentShader.replace(start,(slab?wetApron:wallWear)+'\n'+start)
      if(slab)shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',`
        #include <fog_fragment>
        float beyond = max(abs(p.x),abs(p.y-39.));
        if(beyond>143.){
          vec3 ray = normalize(vec3(p.x,-5.002,p.y)-cameraPosition);
          gl_FragColor.rgb = mix(gl_FragColor.rgb,shiftMist(ray,gritMap),smoothstep(143.,211.,beyond));
        }
      `)
    }
    mat.customProgramCacheKey=()=>slab?'caldera-apron':'caldera-steel'
    mat.needsUpdate=true
  }
  treat(floor?.material,true)
  ground.traverse(o=>{
    if(o.isMesh&&/^(black|steel|silt|iron|safety|orange|metal|rim|chalk)(\.|$)/.test(o.material?.name))treat(o.material,false)
  })
  const clock={value:0}
  const dismantle=serviceLine(T,apron,layer,grain,clock)
  return {advance(dt){clock.value+=dt},dispose(){
    dismantle()
    for(const [mat,{compile,key}] of modified){
      mat.onBeforeCompile=compile
      mat.customProgramCacheKey=key
      mat.needsUpdate=true
    }
    modified.clear()
  }}
}
