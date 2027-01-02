import {Matrix3,Vector3} from 'three'
import {giant,moon,ringPole,lighting} from '../stage/worlds.js'

// One record per place, in the inertial frame that the sky, the hull's light,
// her reflections and both exterior feeds all share. At rest that frame lies
// along the ship: starboard +x, up +y, aft +z. A turn rotates all of it.
//
// The orbit camera stands off the port bow and looks aft, about 136 degrees
// from the bow display. Large bodies are placed so that both see the same one.
// Small ones keep a single bearing and the aft array surveys them.
const rad=Math.PI/180
const dir=(x,y,z)=>new Vector3(x,y,z).normalize()
const bow=new Vector3(0,0,-1)

export const bodies={
  // 68 degrees of arc puts the horizon about 500 km below a low orbit.
  earth:{axis:dir(.1835,-.9271,-.326),radius:Math.sin(68*rad)},
  dusk:{axis:dir(0,-.962,-.272),radius:Math.sin(68*rad)},
  moon,giant,ringPole,
  earthrise:{axis:dir(.42,.092,-.90),radius:.0325},
  // An ice moon leads the ship at the ringed world. Its vents feed the haze.
  ice:{axis:dir(-.27,.015,-.963),radius:.112}
}

// Put a latitude and longitude under the keel with the bow on a true heading.
// The columns are longitude 0, longitude 90 east and the north pole.
export function globe(axis,latitude,longitude,heading){
  const up=axis.clone().negate()
  const ahead=bow.clone().addScaledVector(up,-bow.dot(up)).normalize()
  const right=new Vector3().crossVectors(ahead,up)
  const h=heading*rad,a=latitude*rad,b=longitude*rad
  const north=ahead.clone().multiplyScalar(Math.cos(h)).addScaledVector(right,-Math.sin(h))
  const east=ahead.clone().multiplyScalar(Math.sin(h)).addScaledVector(right,Math.cos(h))
  const mix=(u,e,n)=>up.clone().multiplyScalar(u).addScaledVector(east,e).addScaledVector(north,n)
  const x=mix(Math.cos(a)*Math.cos(b),-Math.sin(b),-Math.sin(a)*Math.cos(b))
  const y=mix(Math.cos(a)*Math.sin(b),Math.cos(b),-Math.sin(a)*Math.sin(b))
  const z=mix(Math.sin(a),0,Math.cos(a))
  return new Matrix3().set(x.x,y.x,z.x, x.y,y.y,z.y, x.z,y.z,z.z)
}
// Day pass over the Bahamas. The station is met at dusk above the Nile, with
// the night to starboard. Both passes run north-north-east on the same orbit.
export const passes={
  earth:{centre:[24.5,-76],heading:12},
  dock:{centre:[27.5,30.5],heading:28}
}
for(const [id,body] of [['earth',bodies.earth],['dock',bodies.dusk]]){
  const p=passes[id]
  p.frame=globe(body.axis,...p.centre,p.heading)
}

// power    sunlight on a plate facing it, and its colour
// fill     broad light from above and below the local horizon
// rim      one secondary direction, only where a real source lies there
// veil     air between the eye and the hull, linear colour and loss per metre
// shade    how deeply passing cloud cuts the sun on the deck
// survey   the line the aft array watches
// mirror   what polished metal sees, painted once in planet-light.js
export const worlds={
  earth:{
    sun:dir(-.72,.42,.55),key:[1,.957,.90],power:5.2,
    fill:{up:bodies.earth.axis.clone().negate(),sky:[.05,.06,.09],ground:[.42,.62,.95],power:.30},
    rim:{axis:bodies.earth.axis,color:[.48,.70,1],power:.20},
    survey:[.55,-.34,.76],stars:.5,
    mirror:{space:[.012,.016,.024],studio:.35,tint:[.88,.96,1.08],
      disc:{...bodies.earth,day:[.40,.52,.74],night:[.004,.006,.012],limb:[.20,.42,.95]}}
  },
  dock:{
    sun:dir(-.875,.135,.465),key:[1,.93,.84],power:5.4,
    fill:{up:bodies.dusk.axis.clone().negate(),sky:[.06,.07,.11],ground:[.34,.36,.50],power:.24},
    rim:{axis:dir(-.62,-.34,.44),color:[1,.70,.46],power:.16},
    survey:[.34,-.38,.86],stars:.72,
    mirror:{space:[.011,.014,.022],studio:.25,tint:[.92,.97,1.05],
      disc:{...bodies.dusk,day:[.56,.50,.52],night:[.010,.009,.011],limb:[.50,.36,.34]}}
  },
  moon:{
    sun:dir(-.78,.35,.593),key:[1,.985,.96],power:6.2,
    fill:{up:moon.axis.clone().negate(),sky:[.075,.085,.102],ground:[.52,.51,.49],power:.54},
    rim:{axis:moon.axis,color:[.86,.843,.82],power:.10},
    survey:[.16,-.13,.98],stars:.42,
    mirror:{space:[.008,.010,.014],studio:.37,tint:[1,1,1],
      disc:{...moon,day:[.62,.61,.585],night:[.004,.004,.005],limb:[0,0,0]}}
  },
  rings:{
    sun:lighting.rings.sun,key:[1,.905,.77],power:4.3,
    fill:{up:dir(0,1,0),sky:[.30,.32,.36],ground:[.18,.17,.16],power:.39},
    rim:{axis:giant.axis,color:[1,.82,.60],power:.34},
    survey:[.64,-.29,.71],stars:.75,
    mirror:{space:[.011,.013,.018],studio:.34,tint:[1.08,1,.90],
      disc:{...giant,day:[1.15,.90,.62],night:[.01,.014,.02],limb:[.10,.24,.30]},
      lobes:[{axis:giant.axis,color:[.34,.27,.19],width:.055}]}
  },
  belt:{
    sun:lighting.belt.sun,key:[1,.90,.80],power:5.3,
    fill:{up:dir(0,1,0),sky:[.24,.27,.34],ground:[.30,.23,.18],power:.17},
    rim:{axis:dir(.71,-.22,-.67),color:[.80,.62,.48],power:.14},
    survey:[0,0,1],stars:.86,
    mirror:{space:[.014,.015,.019],studio:.22,tint:[1,.96,.92],
      lobes:[{axis:dir(.71,-.22,-.67),color:[.07,.052,.038],width:.5}]}
  },
  deep:{
    sun:lighting.deep.sun,key:[.80,.88,1],power:2.7,
    fill:{up:dir(.34,.36,.87),sky:[.42,.20,.21],ground:[.13,.18,.33],power:.24},
    rim:{axis:dir(.59,-.12,.80),color:[.90,.36,.27],power:0},
    survey:[.20,.06,.98],stars:1.5,
    mirror:{space:[.010,.013,.024],studio:.13,tint:[.92,.97,1.10],
      lobes:[{axis:dir(.52,-.06,.85),color:[.30,.085,.055],width:.16},
        {axis:dir(-.34,-.035,-.94),color:[.045,.11,.19],width:.13}]}
  },
  warp:{
    sun:dir(-.34,.42,-.84),key:[.56,.83,1],power:4.1,
    fill:{up:dir(0,.30,-.95),sky:[.30,.60,1],ground:[.10,.15,.38],power:.62},
    rim:{axis:dir(.30,-.34,-.89),color:[.35,.75,1],power:1.15},
    survey:[0,0,1],stars:0,
    mirror:{space:[.015,.045,.13],studio:.10,tint:[.60,.86,1.2],
      lobes:[{axis:dir(0,0,-1),color:[1.9,2.9,3.5],width:.022},
        {axis:dir(0,0,-1),color:[.16,.42,.72],width:.20},
        {axis:dir(0,0,1),color:[.10,.19,.48],width:.12}]}
  },
  atmosphere:{
    sun:dir(-.62,.52,.587),key:[1,.945,.86],power:5.5,
    fill:{up:dir(0,1,0),sky:[.50,.72,1],ground:[.80,.87,.95],power:1.25},
    rim:{axis:dir(.10,-.99,.06),color:[.86,.93,1],power:.35},
    veil:{color:[.72,.84,.97],loss:.00045,torn:.76},shade:.66,
    survey:[0,-.06,1],stars:0,
    mirror:{studio:.05,tint:[1,1,1],
      dome:{zenith:[.085,.225,.50],horizon:[.74,.87,1.02],nadir:[.46,.54,.62],glow:[.62,.52,.38],tight:5}}
  },
  jovian:{
    sun:lighting.jovian.sun,key:[1,.75,.47],power:5.1,
    fill:{up:dir(0,1,0),sky:[.75,.52,.34],ground:[1,.45,.165],power:.95},
    rim:{axis:dir(.18,-.97,-.10),color:[1,.50,.19],power:.62},
    veil:{color:[.86,.47,.21],loss:.00066,torn:1.15},shade:.46,
    survey:[0,-.07,1],stars:0,
    mirror:{studio:.04,tint:[1.1,.9,.7],
      dome:{zenith:[.34,.225,.145],horizon:[1.02,.58,.255],nadir:[.60,.235,.080],glow:[1.05,.62,.26],tight:4}}
  },
  rocky:{
    sun:lighting.rocky.sun,key:[1,.73,.475],power:5.3,
    fill:{up:dir(0,1,0),sky:[.44,.56,.70],ground:[.95,.46,.25],power:.82},
    rim:{axis:dir(.34,-.93,.10),color:[1,.50,.28],power:.50},
    veil:{color:[.63,.34,.235],loss:.00019,torn:.5},shade:0,
    survey:[0,-.06,1],stars:0,
    mirror:{studio:.06,tint:[1,.95,.9],
      dome:{zenith:[.085,.145,.205],horizon:[.82,.46,.30],nadir:[.41,.19,.105],glow:[1.0,.56,.25],tight:4}}
  },
  // Dusk on the poster in the mess. The sun stands 13 degrees up, clear of the
  // ridge, so the apron is raked and the masts and work lamps have a job.
  berth:{
    sun:dir(-.81,.21,.416),key:[1,.64,.36],power:4.4,
    fill:{up:dir(0,1,0),sky:[.30,.40,.66],ground:[.21,.17,.165],power:1.28},
    rim:{axis:dir(.52,.44,-.73),color:[.40,.50,.78],power:.30},
    survey:[0,-.02,1],stars:0,fog:[.052,.046,.066],
    mirror:{studio:.26,tint:[1,.96,.94],
      dome:{zenith:[.020,.038,.098],horizon:[.19,.145,.18],nadir:[.030,.030,.036],glow:[1.9,.74,.25],tight:7}}
  }
}

// The scene calls the dock 'earth' because they share a planet. Their light,
// horizon and time of day differ.
export const worldFor=(environment,landed=false)=>landed?'berth':worlds[environment]?environment:'earth'
