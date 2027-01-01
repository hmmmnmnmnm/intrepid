import {hardwareName} from './panel-name.js'
import {byId} from './views.js'
import {entries,fittings,hullReference} from './inspection.js'

// Family angles are measured from each ship fitting, in metres. Offset X
// points outboard, Y points up and the last component increases aft. Where a
// preset already shows the correct socket in use, keep its authored pose.
function angle(f){
 const [x,y,z]=f.p,side=Math.sign(x)||1,up=Math.sign(y)||1
 const variant=f.id.replace(/[PS]$/,'')
 const frame=(id,dx,dy,dz,fov,options)=>({
   id,eye:[x+side*dx,y+dy,z+dz],target:f.p.slice(),fov,...options
 })
 switch(f.kind){
   case 'gear':{
     // Mirror the S3 apron camera about the actual well. Approach the
     // forward pair from the bow to stay clear of B4 under the hull.
     const place=(dx,h,dz)=>[+(x+side*dx).toFixed(4),h,+(z+dz).toFixed(4)]
     const fore=variant==='gear1'
     if(fore)return {id:'gear',env:'berth',eye:place(5.87,-6.70,-5.80),target:place(.45,-6.47,.72),fov:52,
       portrait:{eye:place(7.66,-6.50,-7.44),target:place(.15,-6.18,0),fov:66},
       text:'Follow the two telescoping struts up into the forward well. The controls are inside the raised bow tube on D2.'}
     // Look more nearly abeam at the aft pair to see both struts under B6.
     const aft=variant==='gear3'
     const eye=aft?place(7.90,-6.70,1.75):place(7.17,-6.70,3.91)
     return {id:'gear',env:'berth',eye,target:place(.70,-6.47,-.90),fov:52,
       portrait:{eye:aft?place(10.40,-6.5,2):place(9.27,-6.5,5.32),target:place(.15,-6.18,0),fov:66},
       text:'The two telescoping struts meet at one foot. Follow them up into the well. The controls are inside on D2.'}
   }
   case 'beam':return frame(y>0?'battery':'beamguard',5.85,up*4.32,z>70?5.1:-5.1,40,{focus:'battery'})
   case 'rail':return frame('railtrain',7.15,up*5.19,y>0?-6.51:6.51,44,{focus:'battery'})
   case 'magazine':
     // The short forward row opens toward the bow. Look over the wells
     // from aft, so none of the six lids masks the hardware it protects.
     if(variant==='forward')return frame('mixed',3.7,9.3,4.9,41,
       {focus:variant,open:[variant],portrait:{eye:[x+side*8.8,y+9.9,z+3.5],fov:59}})
     return frame(variant==='strike'?'strikeBank':'mixed',5.6,15.1,variant==='strike'?4.137:-3.04,43,
     {focus:variant,open:[variant]})
   case 'fixed':return {id:'bow',eye:[side*8.3,1.76,-8.15],target:[x,0,.3],fov:40,
     text:'The fixed rail runs from this muzzle to its breech inside the bow. The directory marks the internal breech stop.'}
   case 'sled':return {id:'hammerfall',eye:[20.7,12.2,-26],target:[0,0,6.4],fov:41,
     portrait:{eye:[18,30,-37],fov:69},
     text:'The sled slides out along the bow. The receiver is inside the hull at station 26.83 m.'}
   case 'em':return frame('emfaces',8.25,up*1.95,variant==='emFore'?-4.53:3.92,41,
     variant==='emFore'?{portrait:{eye:[x+side*14.8,y+up*3.4,z-7.9],fov:72}}:{portrait:{fov:74}})
   case 'decoy':return frame('decoy',4.87,up*5.61,-3.5,37)
   case 'tracker':
     switch(variant){
       case 'trackFore':return frame('foreEyes',2.27,-2.70,-4.65,39)
       case 'trackAft':return frame('tracker',.97,1.23,4.67,34)
       case 'trackLower':return frame('tracker',-1.3,-4.23,-1.95,36)
       case 'trackUpper':return frame('tracker',1.59,4.79,1.69,38)
       default:return frame('tracker',4.88,.63,variant==='trackOutboard'?-2.07:2.07,35)
     }
   case 'range':return frame('tracker',2.57,.43,-1.26,36)
   case 'picket':return frame('pickets',13.62,4.1,-8.18,44,{focus:f.id})
   case 'purge':return frame('flank',5.15,1.84,-2.77,38)
   case 'fuel':return {id:side>0?'refuel':'carbon'}
   case 'rod':return {id:variant==='react2'?(side>0?'afterstarboard':'aftercanisters'):(side>0?'canisters':'forwardport')}
   case 'scoop':return frame('scoops',1.02,-1.25,-3.39,44)
   case 'anchor':return frame('underside',1.34,-3.28,-1.45,38)
   case 'vent':return frame('underside',1.85,-4.97,2.56,42)
   case 'thermal':return frame('underside',1.72,-6.35,1.84,41)
   case 'hatch':return frame('stern',.92,-.54,4.8,37)
   case 'transom':return frame('stern',-.72,.91,5.61,37)
   case 'fin':return frame('stern',14.9,4.8,13.5,42,{portrait:{eye:[x+side*18.5,y+5.2,z+17],fov:79}})
   case 'torch':return frame('stern',3.92,2.16,12.29,49)
   case 'cool':return frame('stern',3.55,5.64,-2.39,44)
   case 'intake':
     if(variant==='intake2')return frame('underside',-3.21,-3.13,1.48,41,{portrait:{eye:[x-side*4.17,y-4.07,z+1.93],fov:79}})
     return frame(y>0?'stern':'underside',variant==='intake5'?-4.12:4.13,up*5.54,2.04,42)
   case 'sight':return frame('orbit',2.87,5.9,-4.68,39)
   case 'trunk':return frame('orbit',1.77,6.28,-4.57,43)
   case 'lift':return {id:'lift'}
   case 'dock':return {id:'collar'}
   default:throw Error('No equipment view for '+f.id)
 }
}

// Keep the view registry unchanged. The linked camera carries the returned
// preset's ID, environment and service state for navigation and reload.
export function outside(panelId){
 const f=fittings.get(panelId)
 if(!f)return
 const shot=angle(f),preset=byId.get(shot.id)
 if(preset?.mode!=='orbit')throw Error('Invalid equipment preset '+shot.id)
 const a=entries.get(panelId)
 return {...preset,env:preset.env||'earth',...shot,title:f.kind==='gear'?f.name:hardwareName(a),
   text:shot.text||[hardwareName(a)+'.',hullReference(a)+'.',a.task].join(' ')}
}

// The plan always shows the surveyed point. On the apron the well centrelines
// are above the skin, so mark a visible sleeve and the lift threshold instead.
const mounted=new WeakMap()
export function mountFitting(root,state){
 const pin=document.createElement('span')
 pin.className='r-hull-pin'
 pin.hidden=true
 pin.setAttribute('aria-hidden','true')
 root.querySelector('.iv').append(pin)
 mounted.set(state,{pin})
}
export function projectFitting(camera,state){
 const ui=mounted.get(state)
 if(!ui)return
 const f=state.outside&&fittings.get(state.outside)
 if(!f||f.kind==='fixed'||f.kind==='sled'){
   if(!ui.pin.hidden)ui.pin.hidden=true
   return
 }
 const point=ui.point??=camera.position.clone()
 point.fromArray(f.p)
 if(f.kind==='gear'){
   const t=state.pose.gear
   point.x+=Math.sign(point.x)*.355
   point.z+=f.id.startsWith('gear1')?-.645:.645
   point.y=-3.942-(4.8*3/7)*t*t*(3-2*t)
 }
 if(f.kind==='lift'){point.x=1.062;point.y=-4.498;point.z+=1.274}
 point.project(camera)
 const visible=point.z>-1&&point.z<1&&Math.abs(point.x)<.97&&Math.abs(point.y)<.96
 if(ui.pin.hidden===visible)ui.pin.hidden=!visible
 if(!visible)return
 const left=(50+50*point.x).toFixed(3)+'%',top=(50-50*point.y).toFixed(3)+'%'
 if(left!==ui.x){ui.pin.style.left=left;ui.x=left}
 if(top!==ui.y){ui.pin.style.top=top;ui.y=top}
}
