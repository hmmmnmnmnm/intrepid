import {environments} from '../environments.js'

export const places=[...environments,{id:'dock',title:'Orbital docking',symbol:'bulkhead'}]
export const moored=env=>env==='berth'||env==='dock'

// The watch log gives each place one order, one thing to find and one plain
// description of the scene. Live readings come from Systems and shipLine.
export const logbook={
 earth:{shot:'Above the limb',order:'On picket. Listening for the scout.',
  look:'Find her split bow and red fin tips above the blue limb.',
  scene:'Earth turns under the orbit. Check speed and altitude in Systems → Drive.'},
 berth:{shot:'Berth 09 after dark',order:'Take on water and carbon. Check R1P.',
  look:'Find container 351, then the hillside lights beyond the bow.',
  scene:'The town is scenery. The shore lamps follow her seals and the port crew respond to the lift.'},
 atmosphere:{shot:'Between the towers',order:'Climb out between the cloud towers.',
  look:'Find the reefs through the breaks in the cloud.',
  scene:'The ocean is the impact surface. The ship starts in level flight with lift assumed.'},
 jovian:{shot:'Along the storm',order:'Work the collectors along the storm.',
  look:'Open Twin collectors to see gas bend into the scoop mouths.',
  scene:'Storm motion is illustrative. Only the processor adds methane.'},
 moon:{shot:'Over the crater line',order:'Search the crater line for a beacon.',
  look:'Hold still and watch the craters slide beneath her.',
  scene:'The ground follows the lunar orbit. Earth rises and sets as you fly.'},
 rings:{shot:'Outside the rings',order:'Screen the scout’s ring survey.',
  look:'Count the dark gaps in the rings.',
  scene:'The giant has Saturn’s gravity. The bright bands of ice can strike the hull.'},
 belt:{shot:'Through the gap',order:'Hold the gap until the scout is through.',
  look:'Watch a near rock cross a distant cluster.',
  scene:'Rocks can damage the ship. Try Intercept rock 351 in Drive → Flight trials.'},
 deep:{shot:'Between the dust lanes',order:'Long watch. Nothing near but dust.',
  look:'Use the red dust as a bearing and find her bow against the gap.',
  scene:'Nearby dust moves past the hull. The distant stars keep their bearings.'},
 warp:{shot:'Down the field',order:'In transit. Field up, torches cold.',
  look:'Find the bright point ahead where the streaks meet.',
  scene:'The streaks are drawn. Distance and arrival are not modelled.'},
 rocky:{shot:'Canyon run',order:'Cover the survey party in the canyon.',
  look:'Follow one pale band of rock along both walls.',
  scene:'Drive shows clearance above the surveyed terrain. Banks and ridges can strike the hull.'},
 dock:{shot:'Collar watch',order:'Change the watch at the collar.',
  look:'Find the transfer head below her after keel.',
  scene:'The station and ship share an Earth orbit. The tube ends at a closed station bulkhead.'}
}

// Every place has one long shot, kept outside the public tour, and an
// ordinary exterior that leaves the doors and docking head as they are.
export const longShot=env=>'far'+env[0].toUpperCase()+env.slice(1)
export const closeShot=env=>env==='berth'?'landed':env==='dock'?'collar':'orbit'

// A preset's sky is the original photograph's setting. Use it only when
// opening a link without a location. Apron and transfer shots need real
// hardware, even when filed under another heading in the public tour.
export function viewLocation(view,env){
 // A long shot is composed around one sky and always brings its own.
 if(view.scenic)return view.env
 const stowed=['fitB4S','fitscoopP','fitanchor1P','transferLock'].includes(view.id)
 if(moored(view.env)&&(!stowed||view.env===env))return view.env
 return view.mode==='orbit'&&env==='berth'?'earth':env
}

export function linkLocation(view,env){
 return viewLocation(view,places.some(place=>place.id===env)?env:view.env||'earth')
}

// Only relocate the camera if its floor or machinery would disappear.
export function replacementView(state,env){
 const {view,zone,inTube}=state
 // Stay wide when the place changes under a long shot.
 if(view.scenic)return view.env===env?undefined:longShot(env)
 if(viewLocation(view,env)===env&&!inTube&&zone!=='car'&&zone!=='apron')return
 return env==='berth'?'landed':env==='dock'?'dock':'orbit'
}
