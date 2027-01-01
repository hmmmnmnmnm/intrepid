import {seedRandom} from './math.mjs'

// One metre-scaled field shared by all three projection axes. The channels
// carry plate tint, joint height, aft-running deposits and bare alloy.
// Drawing it into bytes keeps the game independent of the browser canvas
// implementation. All sub-pixel details get mip-filtered together.
const size=1024, mask=size-1
export function plateField(){
  const rand=seedRandom(0x731c054)
  const pixels=new Uint8ClampedArray(size*size*4)
  const at=(x,y)=>4*((x&mask)+size*(y&mask))
  const pick=(lo,hi)=>Math.floor(lo+rand()*(hi-lo+1))
  // A skinned panel with a returned edge. Broken highlights rather than
  // outlining every panel. Short scarf joints meet the longitudinal ones.
  function sheet(x,y,w,h,tint,lip,cut){
    for(let j=0;j<h;j++){
      const inset=Math.max(0,cut-Math.min(j,h-j-1))
      for(let i=inset;i<w-inset;i++){
        const k=at(x+i,y+j),d=Math.min(i-inset,w-1-i-inset,j,h-1-j)
        pixels[k]=tint
        pixels[k+1]=128
        if(d<1){
          pixels[k+1]=19
          pixels[k+2]=Math.max(212,pixels[k+2])
        }else if(d<=3){
          pixels[k+1]=d===1?92:150
          const flaked=rand()>.79
          pixels[k+3]=d===2?lip*(flaked?1:.26):flaked?lip*.17:0
          pixels[k+2]=Math.max(pixels[k+2],d===1?85:23)
        }
      }
    }
  }
  function rivet(x,y){
    const k=at(x,y)
    pixels[k+1]=0
    pixels[k+2]=252
    pixels[at(x+1,y)+2]=202
    pixels[at(x,y+1)+3]=145
  }
  function run(x,y,r,length,amount){
    for(let i=-r;i<=r;i++){
      const load=(1-Math.abs(i)/(r+1))*amount*(.57+.62*rand())
      for(let j=0;j<length;j++){
        const k=at(x+i,y+j)+2
        pixels[k]=Math.max(pixels[k],load*(1-j/length)**2)
      }
    }
  }
  function strip(x,y,w,h,strength){
    for(let j=0;j<h;j++)for(let i=0;i<w;i++)
      pixels[at(x+i,y+j)+3]=strength*(.46+.54*rand())
  }
  let x=0
  while(x<size){
    let w=pick(54,129)
    if(size-x-w<52)w=size-x
    const shift=pick(0,511)
    let t=0
    while(t<size){
      const y=shift+t
      let h=pick(106,318)
      if(size-t-h<88)h=size-t
      const skin=pick(89,163)+(rand()<.12?pick(25,58):0)
      sheet(x,y,w,h,skin,pick(29,144),0)
      if(rand()<.36){
        const l=pick(24,Math.min(62,w-19)),d=pick(43,Math.min(97,h-21))
        const a=x+pick(8,w-l-7),b=y+pick(8,h-d-7)
        sheet(a,b,l,d,pick(73,200),126,6)
        for(const p of [a+5,a+l-6])for(const q of [b+6,b+d-7])rivet(p,q)
        strip(a+10,b+5,8,2,84)
        run(a+l-4,b+d,4,pick(34,112),97)
      }
      if(rand()<.4){
        const step=pick(12,22)
        for(let j=9;j<h-5;j+=step)rivet(x+6,y+j)
      }
      if(rand()<.44){
        // Three surviving strokes of a maintenance stencil.
        const a=x+pick(10,w-27),b=y+7
        strip(a,b,11,2,168)
        strip(a,b+4,6,1,142)
        strip(a+8,b+4,5,1,143)
      }
      for(let j=0;j<4;j++)run(x+pick(1,w-2),y+pick(-2,5),pick(1,9),pick(30,201),pick(45,142))
      run(x+3,y+1,6,pick(40,h),132)
      t+=h
    }
    x+=w
  }
  return new Uint8Array(pixels.buffer)
}

const serviceFilm=/* glsl */ `
  // Project from the dominant plate axis, moving with the original
  // articulated part. Sheens soften through the chamfers with the bevel.
  vec3 plateP = finishPoint;
  vec3 plateN = abs(finishNormal);
  float foreAft = plateP.z;
  float lateral = plateP.x;
  float hot = 0.;
  #ifndef ARTICULATED
    // Blue temper staining is confined to the two nozzle shrouds.
    float axisGap = abs(abs(lateral)-throatSection.x);
    hot = (1.-smoothstep(throatSection.y,throatSection.y+1.,axisGap))*
       smoothstep(throatSection.z-13.,throatSection.z,foreAft);
  #endif
  vec2 surfaceUV = vec2(lateral,foreAft);
  if(plateN.x>max(plateN.y,plateN.z)) surfaceUV = vec2(plateP.y+5.,foreAft-9.);
  if(plateN.z>max(plateN.y,plateN.x)) surfaceUV = vec2(lateral,plateP.y-2.);
  vec4 plate = texture2D(serviceFilm, surfaceUV / vec2(24.,29.));
  float smoothPanel = smoothstep(.53,.87,max(plateN.x,max(plateN.y,plateN.z)));
  float enamel = finishFlags.y;
  float plates = smoothPanel * (1.-enamel);
  float recess = max(0.,(.5-plate.g)*1.96);
  float lip = pow(max(.0,plate.a),.87) * (.54+.91*micro.a);
  float dull = plate.b * (.55+.9*coat.r) + .64*recess;
  // A long run of soot trails a fastener even when the camera no longer
  // resolves the joint. Oxides settle in the vertex-baked hollows.
  vec4 oxide = texture2D(surfaceTile, vec2(surfaceUV.x*.27,surfaceUV.y*.078));
  float stain = smoothstep(.38,.78, .62*oxide.g+.38*coat.b);
  float dirt = .155*stain + .22*hot;
  #if defined(USE_COLOR_ALPHA) || defined(USE_COLOR)
    dirt += .35*smoothstep(.04,.58,1.-vColor.g);
  #endif
  float alloy = plate.r-.5;
  float oxideWear = min(1.,dull*plates + dirt);
  float chippedEdge = min(1.,lip*plates + .08*stain*enamel);
  diffuseColor.rgb *= 1.02+plates*(1.26*alloy + .28*(oxide.r-.5));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.010,.009,.008), oxideWear*.67);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.268,.296,.305), chippedEdge*.76);
  diffuseColor.rgb *= mix(vec3(1.),vec3(.77,.73,.76)+
      vec3(.25,-.02,-.14)*(oxide.r-.36),hot);
  roughnessFactor = clamp(roughnessFactor + .26*alloy*plates +
      .15*oxideWear - .18*chippedEdge + .079*(oxide.r-.5), .145, .89);
  metalnessFactor = mix(metalnessFactor,.92,chippedEdge);
  // Convert the relief in metres to a view-space normal. Differentiating
  // the prefiltered height naturally removes the lip at a distance.
  float relief = .030*plate.g*plates;
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 rx = cross(sy,normal), ry = cross(normal,sx);
  float area = dot(sx,rx);
  vec3 reliefGradient = (rx*dFdx(relief)+ry*dFdy(relief))*sign(area)/max(abs(area),1e-9);
  normal = normalize(normal-reliefGradient*inversesqrt(1.+6.*dot(reliefGradient,reliefGradient)));
`

export function markHull(THREE,root,{nozzleOffset,nozzleWidth,nozzleStation}){
  const changed=new Map()
  const sheet=new THREE.DataTexture(plateField(),size,size)
  sheet.name='SC-07 / weathered plates'
  sheet.wrapT=sheet.wrapS=THREE.RepeatWrapping
  sheet.minFilter=THREE.LinearMipmapLinearFilter
  sheet.magFilter=THREE.LinearFilter
  sheet.anisotropy=2
  sheet.generateMipmaps=sheet.needsUpdate=true
  const section=new THREE.Vector3(nozzleOffset,nozzleWidth/2,nozzleStation)
  root.traverse(node=>{
    if(!node.isMesh)return
    for(const m of [].concat(node.material||[])){
      if(changed.has(m)||!m.isMeshStandardMaterial||!m.defines?.AIRFRAME||
          m.customProgramCacheKey?.()!=='intrepid-finish'||m.transparent)continue
      if(/^hull\.(?:stencil|radome|black|foil|ceramic2?|ember)(?:\.|$)/.test(m.name))continue
      const compile=m.onBeforeCompile,key=m.customProgramCacheKey
      changed.set(m,{compile,key})
      m.onBeforeCompile=function(shader,renderer){
        compile.call(this,shader,renderer)
        shader.uniforms.serviceFilm={value:sheet}
        shader.uniforms.throatSection={value:section}
        const marker='#include <clearcoat_normal_fragment_begin>'
        shader.fragmentShader='uniform sampler2D serviceFilm;\nuniform vec3 throatSection;\n'+
          shader.fragmentShader.replace(marker,serviceFilm+'\n'+marker)
      }
      m.customProgramCacheKey=()=> 'intrepid-finish-journey'
      m.needsUpdate=true
    }
  })
  return {dispose(){
    for(const [m,{compile,key}] of changed){
      m.onBeforeCompile=compile
      m.customProgramCacheKey=key
      m.needsUpdate=true
    }
    changed.clear()
    sheet.dispose()
  }}
}
