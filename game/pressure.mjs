// The pressure circuit shares the ship's baked light field. Change the
// light reaching the crew, including near-field reflections, without extra
// lights, compositing passes or new shader variants when a seam opens.
const strips=/^(?:softL|whiteL|silkL|coveL|warmL)(?:\.\d{3})?$/
const lightField=/* glsl */ `
  if (alarmLevel > 0.0 && cabinLight > 0.0) {
    // Keep the lower work lights cool. The emergency circuit is strongest
    // at the ceiling and on upward-facing surfaces beneath a fitting.
    float spill = smoothstep(-0.1, 2.16, vShipPoint.y);
    float level = alarmLevel * (0.56 + 0.34 * spill + 0.10 * max(0.0, shipNormal.y));
    vec3 tint = mix(vec3(1.0), vec3(2.05, 0.149, 0.054), level);
    irradiance *= tint;
    radiance *= tint;
    reflectedLight.directSpecular *= tint;
  }
`

export function pressureLevel(s,reduced){
  const d=s.damage
  if(!d?.breach||s.voyage?.outside||!(s.view==='walk'||s.view==='cockpit'))return 0
  // A slow, shallow pulse settles on clamping. No flashing on isolation,
  // reduced motion, pause or in the photographs.
  const secure=d.isolated||d.repair>=.5
  const level=secure ? .89 : .97-(reduced?0:.03*Math.cos(2.45*s.time))
  return level*(1-.82*d.repair**4)
}

export function createPressureLights(root){
  const alarm={value:0},lamps=[],surfaces=[],seen=new Set()
  root.traverse(o=>{
    if(!o.isMesh)return
    for(const m of [].concat(o.material||[])){
      if(seen.has(m))continue
      seen.add(m)
      if(m.isMeshBasicMaterial&&strips.test(m.name)){
        lamps.push({m,base:m.color.clone()})
      }else if(m.isMeshStandardMaterial&&!m.defines?.AIRFRAME&&m.customProgramCacheKey?.()==='intrepid-finish'){
        const compile=m.onBeforeCompile,key=m.customProgramCacheKey
        surfaces.push({m,compile,key})
        m.onBeforeCompile=function(shader,renderer){
          compile.call(this,shader,renderer)
          shader.uniforms.alarmLevel=alarm
          const end='#include <lights_fragment_end>'
          shader.fragmentShader='uniform float alarmLevel;\n'+shader.fragmentShader.replace(end,lightField+'\n'+end)
        }
        m.customProgramCacheKey=()=> 'intrepid-finish-pressure'
        m.needsUpdate=true
      }
    }
  })
  function set(level){
    if(alarm.value===level)return
    alarm.value=level
    for(const {m,base} of lamps){
      // Opal strips in the aft compartment run on the same pair of buses.
      const intensity=base.r
      m.color.setRGB(intensity*(1+.16*level),base.g+(intensity*.074-base.g)*level,
        base.b+(intensity*.017-base.b)*level)
    }
  }
  function dispose(){
    set(0)
    for(const {m,compile,key} of surfaces){
      m.onBeforeCompile=compile
      m.customProgramCacheKey=key
      m.needsUpdate=true
    }
  }
  return {set,dispose}
}
