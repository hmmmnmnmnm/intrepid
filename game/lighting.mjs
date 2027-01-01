// The inspection rig keeps lettering legible on every side of the hull.
// In flight the hard sun dominates. The small amount of indirect light
// comes from the planet and, when moored, the work lamps on the gantry.
// Change radiance only for this camera pass, never for the cabin or the
// photographs rendered by the independent ship viewer.
export function orbitalLight(scene){
  const sun=scene.getObjectByName('Sun')
  const bounce=scene.getObjectByName('Planet shine')
  const scatter=scene.getObjectByName('Scattered light')
  const hdr=!!scene.environment
  const reflected=bounce.color.clone()
  let direct,indirect,fill,environ,active=false
  function before(state,visible,mooring){
    if(state.mode!=='orbit'||state.landed||!visible||state.environment==='warp')return
    active=true
    direct=sun.intensity
    indirect=bounce.intensity
    fill=scatter.intensity
    environ=scene.environmentIntensity
    const sky=state.environment==='atmosphere'||state.environment==='jovian'
    const hard=sky ? .49 : 1
    const berth=Math.min(1,Math.max(0,mooring))
    sun.intensity=direct*(1+.16*hard-.19*berth)
    // Neutral-white gantry floodlights take over from planet shine as
    // the nose enters a freight collar. Preserve the direction of the sun.
    reflected.copy(bounce.color)
    if(berth>0)bounce.color.setRGB(.68,.84,1).lerp(reflected,1-berth)
    bounce.intensity=indirect*(1-.55*hard)*(1-berth)+2.05*berth
    scatter.intensity=fill*(1-(hdr ? .61 : .38)*hard+.12*berth)
    scene.environmentIntensity=environ*(1-.36*hard+.18*berth)
  }
  function after(){
    if(!active)return
    sun.intensity=direct
    bounce.intensity=indirect
    bounce.color.copy(reflected)
    scatter.intensity=fill
    scene.environmentIntensity=environ
    active=false
  }
  return {before,after}
}
