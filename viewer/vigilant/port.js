// Caldera Harbour, berth 09. The terminal model keeps its yard. This adds the
// people who run it, the lines that feed the ship and the town they go home to.
//
// Everything near the ship is four merged draws (plant, paint, film, lights)
// plus one skinned draw for people and vehicles. State lamps are uniforms.
// No scene lights are added, so the ship's own shaders never recompile.
import * as T from 'three'
import {houseShift,yard,yardBays} from './port-blocks.js'
import {board,carbonRun,crossing,fabricate,filmStock,lamp,layApron,portFinish,sites,waterRun} from './apron.js'
import {approach,makeCity,makeSparks,sparks} from './port-city.js'
import {liftBase,makeCrew,serviceLoop,tractor,wheel} from './port-crew.js'
import {active,seals} from './plant.js'
import {smooth} from './systems.js'

const WARM=0xffc98a,WORK=0xf2f0e2,GREEN=0x58dc98,AMBER=0xffa62d
const curve=(half,base,rise,steps=14)=>Array.from({length:steps+1},(_,i)=>{const u=2*i/steps-1;return [u*half,base+rise*(1-u*u)]})

// Three vaulted bays and a round control room over the last. The ship owns
// the clipped corner. Harbour work turns corners on a radius.
function serviceHouse(kit,list){
 kit.finish('plinth').box(48.5,.06,-4,11.6,.16,18.8,.03)
 for(const z of [-10,-4,2]){
   kit.push(43.25,.14,z,-Math.PI/2).finish('cast')
   kit.plate([[-3,0],...curve(3,3.5,1.35),[3,0],[2.35,0],...curve(2.35,3.05,1.12).reverse(),[-2.35,0]],.5,.03)
   kit.pop().push(48.75,.14,z,-Math.PI/2).finish('verd')
   kit.plate([...curve(3,3.56,1.4),...curve(2.93,3.44,1.36).reverse()],10.6,.01)
   kit.pop().push(53.6,.14,z,-Math.PI/2).finish('inner').plate([...curve(2.94,3.4,1.34)],.16,.01).pop()
 }
 kit.finish('bone').box(53.85,1.86,-4,.3,3.6,18,.02)
 for(const z of [-13,5])kit.box(48.6,1.86,z,10.7,3.6,.28,.02)
 kit.finish('zinc')
 for(const z of [-7,-1])kit.box(48.5,3.7,z,10.9,.12,.34,.02)
 // Lit linings show the room is deep before anything inside can be read.
 const lining=(z,hex,level)=>{
   kit.lamp(hex,lamp.steady,level)
   kit.box(48.6,1.84,z-2.93,10.2,3.4,.06,.004).box(48.6,1.84,z+2.93,10.2,3.4,.06,.004).box(53.66,1.84,z,.06,3.4,5.8,.004)
   kit.lamp(hex,lamp.steady,level*.55).box(48.6,.148,z,10.1,.012,5.7,.002)
 }
 lining(-4,0xa98d62,.34);lining(-10,0x74858a,.17)
 for(const [z,c,l] of [[-5.2,WARM,2.2],[-2.8,WARM,2.2],[-10,WORK,1.1]])kit.finish('basalt').box(48.6,4.13,z,7.4,.05,.2,.01).lamp(c,lamp.steady,l).box(48.6,4.095,z,7.2,.03,.13,.004)
 // Workshop: bench, vice, parts wall, one stripped bearing ring on a stand.
 kit.finish('ply').box(52.85,1.07,-4,.78,.06,4.3,.008).finish('zinc')
 for(const z of [-5.95,-4,-2.05])kit.box(52.6,.6,z,.07,.9,.07,.006).box(53.15,.6,z,.07,.9,.07,.006)
 kit.box(52.85,.42,-4,.7,.03,4.1,.005).finish('basalt').box(52.62,1.2,-5.4,.2,.2,.15,.02).box(52.46,1.24,-5.4,.1,.13,.17,.012).rod(52.34,1.19,-5.5,52.34,1.19,-5.3,.01,6)
 kit.finish('ply').box(53.58,1.95,-4.5,.03,1.2,2.9,.004).finish('zinc')
 for(let i=0;i<8;i++)kit.box(53.54,2.05-.13*(i%3),-5.72+i*.35,.022,.34-.05*(i%4),.045,.005)
 for(const y of [.55,1.2,1.85,2.5]){
   kit.finish('zinc').box(50.3,y,-1.38,2.7,.035,.5,.005)
   for(let i=0;i<5;i++)if((i*3+y*20)%4>1.1)kit.finish(i%2?'verd':'bone').box(49.25+i*.52,y+.15,-1.36,.42,.26,.4,.025)
 }
 for(const x of [48.98,51.62])for(const z of [-1.16,-1.6])kit.finish('zinc').box(x,1.35,z,.045,2.5,.045,.005)
 kit.finish('mustard').box(46.7,.62,-5.9,.9,.08,.9,.02).rod(46.35,.14,-6.2,46.5,.6,-6,.03).rod(47.05,.14,-6.2,46.9,.6,-6,.03).rod(46.35,.14,-5.6,46.5,.6,-5.8,.03).rod(47.05,.14,-5.6,46.9,.6,-5.8,.03)
 kit.finish('bright').turn(46.7,.67,-5.9,[[.3,0],[.46,0],[.46,.05],[.42,.06],[.42,.13],[.46,.14],[.46,.19],[.3,.19],[.3,0]],32)
 // Charging recess. A second tug sits at the end of the older tyre marks.
 kit.push(48.5,.14,-10,Math.PI/2);tractor(kit,true);kit.pop()
 kit.finish('bone').box(51.4,.95,-12.35,.42,1.6,.3,.05).finish('basalt').box(51.4,1.3,-12.19,.28,.34,.03,.01).lamp(GREEN,lamp.steady,2).box(51.4,1.62,-12.19,.16,.03,.02,.005)
 kit.finish('ochre').tube([[51.3,1,-12.17],[51.15,.5,-11.9],[50.8,.22,-11.5],[50.3,.24,-11],[49.9,.55,-10.75]],.019,28,8)
 // A person-sized door in a real opening, and a lit window beside it.
 kit.finish('bone').box(43.55,1.68,-.03,.16,3.1,.72,.01).box(43.55,1.68,3.28,.16,3.1,2.12,.01).box(43.55,2.83,1.27,.16,.86,1.9,.01).push(43.55,.14,2,-Math.PI/2).plate(curve(2.5,3.09,1.2),.16,.01).pop()
 kit.finish('verd').box(43.68,1.24,1.75,.06,2.1,.92,.014).finish('zinc').box(43.63,1.2,1.38,.03,.03,.14,.01).box(43.64,.33,1.75,.02,.22,.8,.004)
 kit.finish('bone').box(43.55,.66,.8,.16,1.06,.92,.01).lamp(WARM,lamp.steady,.8).box(43.64,1.8,.8,.03,1.18,.9,.004)
 kit.finish('basalt').box(43.5,1.19,1.27,.24,.05,1.9,.01).box(43.5,1.25,1.27,.1,2.3,.06,.008).box(43.5,2.41,1.27,.24,.05,1.9,.01)
 kit.finish('zinc').box(43.3,2.62,1.75,.5,.04,1.1,.01).lamp(WARM,lamp.steady,2.6).box(43.28,2.59,1.75,.1,.03,.5,.004)
 list.add(43.1+houseShift,2.5,1.75,WARM,.5)
 for(const [z,key,w,h] of [[-6.95,'two',.72,.72],[-.95,'three',.62,.82],[4.66,'speed',.5,.5]])kit.finish('cast').print(42.985,2.2,z,w,h,kit.region[key],-Math.PI/2)

 const X=46.1,Z=1.7
 kit.finish('cast').turn(X,0,Z,[[1.7,4.3],[1.9,4.72],[2.95,5.16],[3.1,5.24],[3.1,5.34]],36).finish('bone').turn(X,0,Z,[[3.1,5.34],[3.1,6.2],[3.04,6.26],[2.9,6.26]],36)
 kit.finish('inner').turn(X,0,Z,[[2.9,6.26],[2.9,5.38],[0,5.38]],28)
 kit.finish('glass').turn(X,0,Z,[[3.02,6.26],[3.3,7.86]],18,'y',Math.PI*.96,-Math.PI*.48)
 kit.lamp(0xa9865a,lamp.steady,.5).turn(X,0,Z,[[3.2,7.84],[2.92,6.26]],18,'y',Math.PI*.96,-Math.PI*.48)
 kit.finish('basalt')
 for(let i=0;i<16;i++){const a=i*Math.PI/8+.12,c=Math.cos(a),s=Math.sin(a);kit.rod(X+3.02*c,6.24,Z+3.02*s,X+3.3*c,7.88,Z+3.3*s,.032,6)}
 kit.finish('verd').turn(X,0,Z,[[0,7.84],[3.62,7.84],[3.74,7.93],[3.66,8.1],[2.3,8.4],[0,8.5]],36)
 kit.lamp(WARM,lamp.steady,2).turn(X,0,Z,[[1.5,7.828],[1.9,7.828]],28)
 kit.finish('basalt').turn(X,0,Z,[[2.72,5.5],[2.72,6.22],[2.2,6.1],[2.2,5.5]],16,'y',Math.PI*.72,Math.PI*.64)
 for(const a of [.82,1,1.18])kit.push(X+2.45*Math.cos(Math.PI*a),6.38,Z+2.45*Math.sin(Math.PI*a),Math.PI/2-Math.PI*a+Math.PI).box(0,0,0,.5,.3,.05,.012).pop()
 kit.finish('zinc').rod(X,8.45,3.4,X,11.5,3.4,.045,10).rod(X-.9,8.35,.8,X-.9,10.7,.8,.018,6).rod(X+.6,8.4,.3,X+.6,10.1,.3,.014,6).finish('bone').cyl(X-1.7,8.75,2,.28,.5,'y',20,.24)
 // Open stair up the after wall. Twenty-nine risers of 180 mm.
 kit.finish('zinc')
 for(let i=0;i<29;i++)kit.box(57.6-i*.27,.18*(i+1),5.95,.285,.035,1.02,.005)
 kit.box(48.95,5.32,5.28,1.8,.06,2.36,.008).finish('verd')
 for(const z of [5.42,6.48]){
   kit.push(0,0,z).plate([[57.95,0],[49.85,5.4],[49.85,5.1],[57.5,0]],.05,.006).pop()
   kit.finish('ochre').path([[57.6,1.1,z],[50.05,6.12,z],[48.1,6.42,z]],.021).rod(57.6,.62,z,50.05,5.64,z,.014,6)
   for(let i=0;i<29;i+=7)kit.rod(57.6-i*.27,.18*(i+1),z,57.6-i*.27,.18*(i+1)+.94,z,.018,6)
   kit.rod(48.1,5.34,z,48.1,6.42,z,.018,6).finish('verd')
 }
 // The name sits across the two working bays and carries its own shade.
 kit.finish('verd').box(42.95,5.72,-7,.12,1.34,6.7,.03).print(42.885,5.72,-7,6.2,1.24,kit.region.harbour,-Math.PI/2).finish('basalt')
 for(const z of [-9.6,-7,-4.4])kit.rod(43.02,5.2,z,43.6,4.3,z,.03,8).rod(42.9,6.4,z,42.45,6.62,z,.014,6).lamp(WORK,lamp.steady,2.6).box(42.44,6.6,z,.09,.035,.7,.008).finish('basalt')
}

// A small gauge-free control face. Green is connected, amber is capped.
function face(kit,x,y,z,turn,name,on,off){
 kit.push(x,y,z,turn).finish('zinc').box(0,0,-.04,.94,.5,.09,.02).finish('basalt').print(0,.06,.0065,.8,.3,kit.region[name])
 for(const [u,hex,channel] of [[-.2,GREEN,on],[.2,AMBER,off]])kit.finish('bright').cyl(u,-.17,.014,.036,.024,'z',16).lamp(hex,channel,3).cyl(u,-.17,.027,.025,.012,'z',14)
 kit.pop()
}
const bolts=(kit,x,y,z,r,n,h,axis='x')=>{
 for(let i=0;i<n;i++){const a=2*Math.PI*i/n;axis==='x'?kit.cyl(x,y+r*Math.sin(a),z+r*Math.cos(a),.015,h,'x',6,undefined,.003):kit.cyl(x+r*Math.cos(a),y,z+r*Math.sin(a),.015,h,'y',6,undefined,.003)}
}
// Torch water. Pit, filter cart, dry break. The ship's hose meets this at
// 25.00 starboard, station 46.00, 140 mm above the concrete.
function hydrant(kit){
 const [x,z]=sites.hydrant
 kit.finish('verd').box(x+.1,.55,z,3.3,.13,1.34,.02).finish('basalt').box(x+.1,.44,z,2.9,.12,.5,.01)
 for(const u of [-.95,1.2])for(const v of [-.68,.68])wheel(kit,x+u,.29,z+v,.29,.19)
 // Filter vessel with flanged heads, legs and a vent.
 kit.finish('bone').turn(x+.35,1.14,z,[[0,-1.02],[.2,-1],[.33,-.9],[.36,-.78],[.36,.78],[.33,.9],[.2,1],[0,1.02]],28,'x')
 for(const u of [-.43,1.13]){
   kit.finish('zinc').turn(x+u,1.14,z,[[.36,-.045],[.43,-.045],[.43,.045],[.36,.045]],28,'x').finish('bright');bolts(kit,x+u,1.14,z,.396,14,.13)
 }
 kit.finish('verd')
 for(const u of [-.1,.8])kit.box(x+u,.72,z,.07,.28,.62,.01)
 kit.finish('zinc').cyl(x+.35,1.56,z,.045,.18,'y',12).cyl(x+.35,1.67,z,.075,.03,'y',14)
 // Inlet spool and quarter-turn valve. The crew module moves its handle.
 kit.finish('bright').turn(x-1.55,.43,z,[[.13,-.3],[.2,-.3],[.2,-.25],[.14,-.24],[.17,-.1],[.17,.1],[.14,.24],[.2,.25],[.2,.3],[.13,.3]],26,'x').cyl(x-1.55,.56,z+.02,.05,.14,'y',14)
 bolts(kit,x-1.825,.43,z,.172,8,.07);bolts(kit,x-1.275,.43,z,.172,8,.07)
 kit.finish('zinc').tube([[x-1.25,.43,z],[x-1.02,.44,z],[x-.9,.62,z],[x-.72,1.02,z],[x-.6,1.14,z]],.1,28,16)
 // Pit ring, lid on its hinge and the riser back to the cart.
 kit.finish('zinc').turn(x+2.5,0,z,[[.5,.02],[.62,.035],[.7,.006]],32).finish('seal').turn(x+2.5,0,z,[[0,.012],[.5,.012]],28)
 kit.push(x+2.5,.03,z-.56,0,-1.72).finish('zinc').cyl(0,.02,.5,.52,.035,'y',30).pop()
 kit.finish('hose').tube([[x+2.5,.01,z],[x+2.47,.5,z],[x+2.2,.86,z],[x+1.8,1.02,z],[x+1.42,1.14,z]],.095,34,16)
 // Deck ladder, hand rail and hose rack.
 kit.finish('ochre').path([[x-1.35,.6,z-.655],[x-1.35,1.52,z-.655],[x+1.7,1.52,z-.655],[x+1.7,.6,z-.655]],.02).rod(x-1.35,1.18,z-.655,x+1.7,1.18,z-.655,.014,6)
 kit.finish('zinc').box(x+.1,.33,z+.77,.66,.03,.24,.006).rod(x-.2,.33,z+.77,x-.2,.55,z+.66,.016,6).rod(x+.4,.33,z+.77,x+.4,.55,z+.66,.016,6)
 face(kit,x-.55,1.18,z+.52,0,'water',lamp.waterOn,lamp.waterOff)
 kit.finish('zinc').box(x-.55,.77,z+.43,.1,.42,.07,.01).finish('verd').print(x+.35,1.14,z+.3625,.34,.34,kit.region.mark)
 // Trench plates towards the tank farm, each with a lifting slot.
 for(let i=0;i<13;i++)kit.finish('zinc').box(x+3.85+i*1.2,.007,z,1.17,.014,.62,.004).finish('seal').box(x+3.45+i*1.2,.0152,z,.1,.002,.024,0)

 // Dry break on a two-wheel skate, aligned to the last metre of the run.
 const [ex,ez]=sites.hoseEnd,y=.14
 kit.push(ex,y,ez,.1187).finish('bright').turn(.1,0,0,[[.136,-.34],[.18,-.34],[.18,-.27],[.205,-.25],[.205,-.06],[.172,-.04],[.172,.3],[.2,.32],[.2,.4],[.136,.42]],30,'x')
 kit.finish('ochre').turn(.1,0,0,[[.172,.06],[.216,.07],[.216,.19],[.172,.2]],30,'x')
 for(let i=0;i<3;i++){const a=.5+i*2.1;kit.rod(.23,.21*Math.sin(a),.21*Math.cos(a),.23,.31*Math.sin(a),.31*Math.cos(a),.014,8)}
 kit.pop()
 kit.finish('hose').tube([[25.34,.18,45.96],[25.42,.23,45.95],[25.58,.399,45.94],[25.8,.405,45.91],[26,.398,45.9],[26.3,.257,45.86],[27.1,.24,45.83],[27.9,.4,45.82],[x-1.84,.43,z]],.132,60,16)
 kit.finish('zinc').box(ex+1.25,.05,ez-.15,.34,.05,.46,.01).box(ex+1.25,.425,ez-.15,.06,.02,.4,.005).box(ex+1.25,.235,ez+.05,.06,.37,.02,.004).box(ex+1.25,.235,ez-.35,.06,.37,.02,.004)
 kit.finish('bone').print(ex+2,.376,ez-.16,.5,.1,kit.region.ostrey,.06,-1.45)
 // Bond lead and reel.
 kit.finish('ochre').tube([[x-1.3,.86,z+.5],[x-1.6,.3,z+.9],[x-2.4,.02,z+1.3],[x-3.8,.02,z+1.2],[ex+.2,.05,ez+.25]],.009,40,6).turn(x-1.3,.86,z+.52,[[0,-.06],[.13,-.06],[.13,-.045],[.07,-.03],[.07,.03],[.13,.045],[.13,.06],[0,.06]],18,'z')
}
// Dry graphite. A tipping hopper feeds two cones and a blower-swept main.
function carbonSet(kit){
 const [x,z]=sites.carbon
 kit.finish('verd').box(x-.5,.66,z,5.4,.16,1.5,.02)
 for(const u of [-2.4,-1.55])for(const v of [-.86,.86])wheel(kit,x+u,.44,z+v,.44,.26)
 kit.finish('zinc').cyl(x+1.7,.33,z-.6,.05,.66,'y',12).cyl(x+1.7,.33,z+.6,.05,.66,'y',12).cyl(x+1.7,.03,z-.6,.16,.05,'y',16).cyl(x+1.7,.03,z+.6,.16,.05,'y',16)
 kit.finish('bone').turn(x-.45,2.35,z,[[0,-1.82],[.45,-1.78],[.82,-1.6],[.92,-1.4],[.92,1.4],[.82,1.6],[.45,1.78],[0,1.82]],34,'x')
 kit.finish('zinc')
 for(const u of [-1.55,-.45,.65])kit.turn(x+u,2.35,z,[[.92,-.05],[.965,-.05],[.965,.05],[.92,.05]],34,'x')
 for(const u of [-1.25,.35]){
   kit.finish('bone').turn(x+u,0,z,[[.13,1],[.72,1.78]],28).finish('zinc').turn(x+u,0,z,[[.13,.86],[.2,.86],[.2,.93],[.13,.94],[.13,1],[.2,1],[.2,1.06],[.14,1.07]],22)
   kit.finish('basalt').tube([[x+u,.92,z],[x+u,.72,z+.2],[x+u+.25,.52,z+.62],[x+u+.7,.5,z+.72]],.1,22,14)
   for(const v of [-.58,.58])for(const q of [-.55,.55])kit.finish('verd').rod(x+u+q,.74,z+v,x+u+q*.8,1.85,z+v*1.08,.04,8)
   kit.finish('zinc').cyl(x+u,3.3,z,.27,.07,'y',22).rod(x+u-.3,3.36,z,x+u+.3,3.36,z,.016,6)
 }
 kit.finish('zinc').rod(x-1,.5,z+.72,x+2.5,.5,z+.72,.1,16).finish('duct').tube([[x+2.45,.5,z+.72],[x+2.8,.48,z+.7],[x+3,.28,z+.35],[x+3.1,.19,z+.06],[x+3.4,.18,z]],.13,30,16)
 kit.finish('bright').turn(x+3.5,.18,z,[[.136,-.3],[.19,-.3],[.19,-.1],[.225,-.08],[.225,.1],[.19,.12],[.19,.28],[.136,.3]],28,'x').finish('zinc').box(x+3.5,.025,z,.44,.05,.5,.01)
 // Blower, exhaust riser, access ladder and walkway at the crown.
 kit.finish('mustard').box(x-2.72,1.28,z,.95,1.06,1.36,.07).finish('basalt')
 for(let i=0;i<7;i++)kit.box(x-2.72,.98+i*.095,z+.685,.66,.03,.03,.006)
 kit.finish('zinc').cyl(x-2.95,2.1,z-.42,.06,.62,'y',14).finish('ochre')
 for(const u of [1.16,1.52])kit.rod(x+u,.72,z+1,x+u,3.28,z+.36,.019,8)
 for(let i=0;i<8;i++)kit.rod(x+1.16,.98+i*.29,z+.935-i*.0725,x+1.52,.98+i*.29,z+.935-i*.0725,.014,6)
 kit.finish('zinc').box(x-.45,3.31,z+.42,3.3,.035,.4,.005).finish('ochre').path([[x-2.05,3.32,z+.64],[x-2.05,4.25,z+.64],[x+1.1,4.25,z+.64],[x+1.1,3.32,z+.64]],.019)
 face(kit,x+2.15,1.18,z+.99,0,'carbon',lamp.carbonOn,lamp.carbonOff)
 kit.finish('zinc').box(x+2.15,.82,z+.9,.1,.4,.06,.01)
 // The mark hangs on flat plates, clear of the vessel's curve.
 for(const s of [-1,1])kit.finish('verd').box(x-.45,2.35,z+.985*s,1.3,.86,.03,.012).print(x-.45,2.35,z+1.0035*s,.78,.78,kit.region.mark,s>0?0:Math.PI).finish('zinc').box(x-.45,2.35,z+.955*s,.9,.08,.06,.006)
}

// Six seals, two lamps each, where the shore crew can read them. Green SHUT
// is the test Mother applies before she allows departure. Amber OPEN needs
// proved full travel. Both are dim while a seal is requested or moving.
function shoreBoard(kit){
 const [x,z]=sites.board
 kit.push(x,1.78,z,-Math.PI/2+.22).finish('basalt').box(0,0,-.05,1.8,1.14,.1,.03).print(0,0,.0035,board.width,board.height,kit.region.board)
 board.rows.forEach((y,i)=>{
   for(const [u,hex,channel] of [[board.shut,GREEN,lamp.shut+i],[board.open,AMBER,lamp.open+i]])kit.finish('zinc').cyl(u,y,.008,.043,.02,'z',16).lamp(hex,channel,3).cyl(u,y,.019,.032,.012,'z',14)
 })
 kit.finish('verd').box(0,.63,.05,1.9,.04,.34,.012).lamp(WORK,lamp.steady,2).box(0,.606,.14,1.5,.02,.05,.003).finish('zinc')
 for(const u of [-.7,.7])kit.box(u,-.73,-.09,.08,2.06,.08,.01).box(u,-1.755,-.09,.3,.03,.34,.006)
 kit.pop()
}
// A road-tow lighting mast, 6.3 m up, guyed on its own outriggers.
function lightTower(kit,[x,z],turn){
 kit.push(x,0,z,turn).finish('mustard').box(0,.72,-.1,1,.62,1.5,.07).finish('basalt').box(0,.44,0,.5,.1,2.1,.01)
 for(const u of [-.58,.58])wheel(kit,u,.29,-.2,.29,.17)
 kit.finish('zinc')
 for(const [u,v] of [[-1.05,.85],[1.05,.85],[-1.05,-1.1],[1.05,-1.1]])kit.rod(u*.42,.46,v*.8,u,.42,v,.032,8).cyl(u,.23,v,.03,.44,'y',10).cyl(u,.02,v,.13,.04,'y',16)
 kit.cyl(0,2.2,.74,.07,2.9,'y',16).cyl(0,4.2,.74,.05,2.6,'y',14).cyl(0,5.9,.74,.034,1.3,'y',12).box(0,6.3,.74,1.5,.06,.06,.01)
 for(const u of [-.54,-.18,.18,.54])kit.push(u,6.22,.86,0,.62).finish('basalt').box(0,0,0,.31,.25,.11,.02).lamp(0xfff3d8,lamp.steady,3.8).box(0,0,.058,.265,.205,.01,.003).pop()
 kit.finish('mustard').print(.5025,.74,-.15,.58,.2175,kit.region.tarn,Math.PI/2).print(-.5025,.74,-.15,.58,.2175,kit.region.tarn,-Math.PI/2).pop()
}
// Somewhere to wait out the wind: a bench, two coats and tonight's sheet.
function shelter(kit){
 const [x,z]=sites.shelter
 kit.finish('plinth').box(x,.05,z,1.9,.1,3.7,.02).finish('verd')
 for(const v of [-1.62,0,1.62])kit.tube([[x+.78,.1,z+v],[x+.78,1.9,z+v],[x+.62,2.3,z+v],[x+.1,2.47,z+v],[x-.72,2.38,z+v]],.034,26,10)
 kit.push(x,0,z).plate([[.86,1.84],[.8,2.12],[.66,2.34],[.4,2.47],[0,2.54],[-.9,2.44],[-.9,2.41],[0,2.505],[.38,2.437],[.63,2.315],[.765,2.1],[.825,1.84]],3.6,.004).pop()
 kit.finish('bone').box(x+.82,1,z,.03,1.66,3.3,.006)
 for(const v of [-1.72,1.72])kit.finish('glass').box(x+.18,1.3,z+v,1.16,1.5,.014,.003).finish('zinc').box(x+.18,.52,z+v,1.2,.05,.04,.008).box(x+.18,2.07,z+v,1.2,.04,.04,.008)
 kit.finish('ply')
 for(const u of [.28,.42,.56])kit.box(x+u,.55,z-.25,.115,.032,2.5,.008)
 kit.finish('zinc')
 for(const v of [-1.2,.7])kit.rod(x+.3,.1,z+v,x+.3,.53,z+v,.02,8).rod(x+.56,.1,z+v,x+.56,.53,z+v,.02,8)
 kit.box(x+.79,1.84,z-.5,.03,.05,1.5,.006)
 // Coats hang from a pressed rail and keep the slump of a worn shoulder.
 for(const [v,c] of [[-.9,'fabric'],[-.42,'ochre']])kit.finish(c).push(x+.69,1.46,z+v,-Math.PI/2).plate([[-.06,.32],[.06,.32],[.2,.2],[.23,-.1],[.2,-.42],[.06,-.46],[-.08,-.43],[-.21,-.46],[-.235,-.08],[-.19,.2]],.1,.035).pop()
 kit.finish('bone').print(x+.8035,1.5,z+.85,.48,.31,kit.region.shift,-Math.PI/2).finish('zinc').cyl(x+.47,.72,z+.42,.045,.28,'y',16).finish('bone').cyl(x+.44,.62,z+.16,.041,.1,'y',16).finish('basalt').cyl(x-.2,.47,z+1.35,.21,.74,'y',22,.235)
 kit.lamp(WARM,lamp.steady,2.2).box(x+.1,2.43,z,.09,.02,2.7,.004)
}
function smallPlant(kit){
 // Hose bridge with a genuine tunnel. The run passes underneath.
 const {z,turn}=crossing(waterRun,17.4)
 kit.push(17.4,0,z,turn).push(0,0,0,-Math.PI/2).finish('zinc').plate([[-1.3,0],[-.36,.345],[.36,.345],[1.3,0],[1.12,0],[.33,.305],[-.33,.305],[-1.12,0]],1.34,.004).pop().finish('ochre')
 for(const u of [-.665,.665])kit.path([[u,.03,-1.22],[u,.94,-.95],[u,1.04,-.4],[u,1.04,.4],[u,.94,.95],[u,.03,1.22]],.019).rod(u,.34,-.36,u,1.04,-.36,.016,6).rod(u,.34,.36,u,1.04,.36,.016,6)
 kit.pop()
 // Cones mark the corners of a hose corridor and nothing else.
 for(const [u,v] of [[24.2,43.7],[14.3,44.5],[24.4,48.4],[13.6,49.9],[-27.6,45.6],[-27.4,40.9]]){
   kit.finish('basalt').box(u,.018,v,.38,.036,.38,.01).finish('ochre').turn(u,.036,v,[[.145,0],[.1,.25]],18).finish('white').turn(u,.036,v,[[.1,.25],[.07,.42]],18).finish('ochre').turn(u,.036,v,[[.07,.42],[.032,.66],[.018,.68],[0,.68]],18)
 }
 // Inspection light, case and mat beside foot S3.
 const [u,v]=sites.tripod
 kit.finish('zinc')
 for(let i=0;i<3;i++){const a=i*2.094+.3;kit.rod(u,1.15,v,u+.52*Math.cos(a),.02,v+.52*Math.sin(a),.014,6)}
 kit.cyl(u,1.55,v,.019,.95,'y',10).push(u,2.03,v,Math.atan2(6.3-u,75.75-v),.32).finish('mustard').box(0,0,0,.36,.25,.09,.03).lamp(0xfff3d8,lamp.steady,3.6).box(0,0,.048,.3,.19,.01,.003).pop()
 kit.finish('rubber').box(5.35,.008,72.42,.86,.016,.72,.004).finish('basalt').push(4.62,.12,72.55,.3).box(0,0,0,.52,.22,.3,.035).finish('zinc').box(-.13,.06,.155,.05,.05,.014,.004).box(.13,.06,.155,.05,.05,.014,.004).path([[-.1,.11,0],[-.08,.16,0],[.08,.16,0],[.1,.11,0]],.012,6).pop()
}

const YARD=0xfff0d8
// Stencil figures from the shared strip, centred on the given point.
function number(kit,x,y,z,size,n,ry=0,places=2){
 const [a,b,c,d]=kit.region.digits,w=(c-a)/10,text=String(n).padStart(places,'0')
 kit.push(x,y,z,ry)
 for(let i=0;i<text.length;i++)kit.print((i-(text.length-1)/2)*size*.66,0,0,size*.66,size,[a+text[i]*w,b,a+(+text[i]+1)*w,d])
 return kit.pop()
}
// Displaced air leaves the pad at the height of a person. A cast wall turns
// it upward before the yard. Counterforts and lamps stand on the lee side.
// Panel numbers, hazard bands and the notice face the ship.
function windWall(kit,list,film){
 const x=yard.wall,h=2.15
 let count=0
 yard.runs.forEach(([a,b],run)=>{
   const n=Math.round((b-a)/yard.panel),l=(b-a)/n,mid=(a+b)/2
   // The footing stops short of the bays, so stock stands on the slab.
   kit.finish('plinth').box(x-.15,.05,mid,.9,.1,b-a+.5,.02)
   for(let i=0;i<n;i++){
     // Panels were poured in lifts over several seasons and kept their tone.
     const z=a+(i+.5)*l,coat=count%4===2?[0x74777a,.94,0,1]:count%4===1?[0x8e8f8a,.92,0,1]:'cast'
     kit.finish(coat).box(x,.1+h/2,z,.3,h,l-.03,.016)
     number(kit,x+.1535,1.62,z,.34,++count,Math.PI/2)
     kit.finish('basalt').box(x+.151,1.12,z,.006,.02,l-.14,.002).box(x-.151,1.12,z,.006,.02,l-.14,.002)
     if(i%2===run%2){
       // A lamp on a swan neck over every second bay.
       kit.finish('zinc').path([[x-.06,h+.19,z],[x-.06,h+.98,z],[x-.22,h+1.16,z],[x-.9,h+1.2,z]],.026,8)
       kit.finish('basalt').box(x-1.02,h+1.18,z,.46,.07,.22,.02).lamp(YARD,lamp.steady,3.4).box(x-1.02,h+1.141,z,.38,.012,.15,.003)
       list.add(x-1.02,h+1.08,z,0xfff0d0,.6)
       film.pool(x-1.9,z,3.3,0xffdfb0,.3)
     }
   }
   kit.finish('inner').box(x,h+.145,mid,.42,.09,b-a+.06,.02)
   for(let i=0;i<=n;i++){
     const z=a+i*l
     kit.finish('cast').push(0,0,z).plate([[x-.15,0],[x-1.32,0],[x-1.32,.34],[x-.15,1.78]],.28,.014).pop()
     if(i&&i<n)kit.finish('seal').box(x,.1+h/2,z,.2,h-.04,.026,0)
   }
   for(const [z,s] of [[a,1],[b,-1]])kit.finish('mustard').push(x+.1535,1.18,z+s*.26,Math.PI/2,0,Math.PI/2).print(0,0,0,1.28,.16,kit.region.hazard).pop()
   kit.finish('zinc').box(x+.163,1.9,b-1.1,.024,.27,1.32,.008).finish('mustard').print(x+.1765,1.9,b-1.1,1.26,.216,kit.region.keep,Math.PI/2)
   film.contact(x-.5,mid,1.7,b-a,.5,1)
 })
}

// Lee bays, drawn in the wall's frame: x runs aft along it, z away from it.
function firePoint(kit){
 kit.finish('oxide').box(-1.2,1.22,.16,.86,1.2,.28,.03).print(-1.2,1.62,.3035,.74,.2,kit.region.fire)
 kit.finish('zinc').box(-.84,1.16,.31,.028,.15,.03,.008)
 for(const u of [-.05,.8]){
   for(const s of [-1,1])wheel(kit,u+.25*s,.19,.5,.19,.06,'zinc')
   kit.finish('oxide').turn(u,.1,.74,[[0,0],[.16,0],[.18,.03],[.18,.86],[.12,.98],[.055,1.02],[0,1.02]],16)
   kit.finish('white').turn(u,.1,.74,[[.183,.46],[.183,.6]],16)
   kit.finish('bright').cyl(u,1.17,.74,.034,.1,'y',10)
   kit.finish('basalt').tube([[u,1.2,.74],[u+.11,1.26,.8],[u+.2,1.02,.88],[u+.2,.5,.9]],.017,14,6).cyl(u+.2,.42,.9,.03,.16,'y',8,.018)
   kit.finish('zinc').path([[u-.25,.19,.5],[u-.21,1.1,.44],[u+.21,1.1,.44],[u+.25,.19,.5]],.016,6).box(u,.05,.74,.4,.1,.36,.012)
 }
 // Sand bin with a sloped lid.
 kit.finish('ochre').box(1.5,.36,.42,.62,.6,.62,.03).push(1.5,.69,.42,0,.2).box(0,0,0,.66,.04,.7,.012).pop()
 kit.finish('basalt').box(1.5,.61,.75,.2,.03,.03,.008)
}
function bottleStore(kit,lean){
 kit.finish('plinth').box(0,.03,.38,3.3,.06,.84,.012).finish('zinc')
 for(const u of [-1.58,0,1.58])for(const v of [.1,.66])kit.box(u,1.02,v,.05,1.92,.05,.008)
 for(const y of [.36,1.12,1.96])kit.box(0,y,.66,3.2,.04,.03,.006).box(0,y,.1,3.2,.04,.03,.006)
 kit.box(0,2,.38,3.26,.03,.66,.008)
 for(let i=0;i<(lean?4:8);i++){
   const u=-1.26+i*.36
   kit.finish(i<5?'bone':'verd').turn(u,.06,.38,[[0,0],[.108,0],[.115,.02],[.115,1.16],[.085,1.27],[.036,1.33],[.036,1.4],[0,1.4]],14)
   kit.finish(i<5?'verd':'ochre').cyl(u,1.53,.38,.06,.14,'y',10)
 }
 kit.finish('verd').print(1.3,1.55,.6765,.3,.3,kit.region.mark)
}
function lockers(kit){
 for(let i=0;i<4;i++){
   const u=-1.56+i*.62,coat=i===2?'bone':'verd'
   kit.finish(coat).box(u,1.01,.27,.6,1.9,.5,.02)
   number(kit,u,1.82,.5235,.11,i+1)
   kit.finish('basalt')
   for(const y of [1.5,1.56,1.62])kit.box(u,y,.522,.36,.014,.006,.002)
   kit.finish('bright').box(u+.2,1.02,.527,.028,.12,.018,.006)
 }
 // A bench of two planks on cast ends, a helmet and somebody's boots.
 kit.finish('cast').box(.98,.22,.45,.12,.44,.5,.02).box(1.82,.22,.45,.12,.44,.5,.02)
 kit.finish('ply').box(1.4,.47,.33,1.1,.05,.2,.012).box(1.4,.47,.57,1.1,.05,.2,.012)
 kit.finish([0xc79a2f,.36,0,.3]).turn(1.16,.495,.45,[[.13,0],[.128,.05],[.1,.11],[.05,.145],[0,.15]],12)
 kit.finish([0x2a2521,.78,0,.9]).box(1.58,.06,.74,.1,.12,.27,.03).box(1.71,.06,.76,.1,.12,.27,.03)
}
function coneStore(kit){
 for(const [u,n] of [[-1.42,6],[-.9,4]]){
   kit.finish('basalt').box(u,.018,.5,.38,.036,.38,.01).finish('ochre')
   for(let i=0;i<n;i++)kit.turn(u,.036+i*.085,.5,[[.145,0],[.032,.66],[0,.68]],14)
   kit.finish('white').turn(u,.036+(n-1)*.085,.5,[[.106,.25],[.077,.42]],14)
 }
 // Three folded barrier boards lean on the wall.
 for(let i=0;i<3;i++){
   kit.push(.8,0,.21+i*.09,0,-.2)
   kit.finish('zinc').box(-.95,.5,0,.04,1,.03,.006).box(.95,.5,0,.04,1,.03,.006)
   kit.finish('white').box(0,.5,.016,2.1,.12,.02,.006).finish('mustard').box(0,.86,.016,2.1,.2,.02,.006).print(0,.86,.0275,1.6,.2,kit.region.hazard)
   kit.pop()
 }
}
// Hose 2 lies on trestles with its coupling stripped. The new seal waits on
// a cloth and the tag says why, as the duty sheet in the shelter does.
function hoseStand(kit){
 for(const u of [-1.3,-.1,1.1]){
   kit.finish('zinc').box(u,.85,.7,.06,.04,.64,.008)
   for(const v of [.4,1])for(const s of [-1,1])kit.rod(u,.84,v,u+.17*s,.02,v+(v<.7?-.08:.08),.018,6)
 }
 kit.finish('hose').tube([[-1.56,1,.7],[-1.3,1,.7],[-.1,.998,.7],[1.1,1,.7],[1.5,.97,.74],[1.74,.72,.98],[1.6,.3,1.3],[1.1,.14,1.55],[.3,.135,1.66],[-.5,.135,1.52]],.128,56,12)
 kit.finish('bright').turn(-1.72,1,.7,[[.136,-.18],[.19,-.18],[.19,-.05],[.215,-.03],[.215,.12],[.136,.16]],20,'x').finish('seal').turn(-1.72,1,.7,[[0,-.17],[.136,-.17]],20,'x')
 kit.finish('ochre').turn(-.5,.135,1.52,[[0,-.06],[.14,-.06],[.14,.02],[0,.02]],16,'x')
 kit.finish('fabric').box(-1,.012,1.75,.7,.016,.5,.004).finish('rubber').add(new T.TorusGeometry(.165,.02,6,18).rotateX(Math.PI/2).translate(-1.05,.04,1.75))
 kit.finish('zinc').cyl(-1.72,1.2,.7,.014,.12,'y',6).finish('bone').cyl(-1.72,1.29,.7,.075,.03,'z',14).print(-.1,.76,1.026,.3,.072,kit.region.hose2)
 kit.finish('zinc').turn(1.2,0,2.2,[[.1,0],[.13,.26],[.12,.26],[.092,.01],[0,.01]],12)
}
// Tarn ground power cart, backed in with its cable wound and plug stowed.
function powerCart(kit){
 kit.finish('basalt').box(0,.45,1.2,1.2,.1,2.5,.02).rod(0,.45,2.45,0,.4,3.25,.03,8)
 for(const s of [-1,1])for(const v of [.6,1.8])wheel(kit,.7*s,.3,v,.3,.2)
 kit.finish('mustard').box(0,1.06,1.08,1.28,1.12,2.04,.08)
 kit.finish('basalt')
 for(let i=0;i<6;i++)for(const s of [-1,1])kit.box(.643*s,.8+i*.1,.72,.012,.034,.9,.004)
 kit.box(0,1.2,2.105,.5,.34,.012,.004)
 kit.finish('zinc').cyl(.34,1.8,.5,.06,.36,'y',12).cyl(.14,1.12,2.118,.04,.03,'z',12).cyl(-.12,1.26,2.118,.03,.02,'z',10)
 kit.turn(0,1.02,2.5,[[0,-.3],[.34,-.3],[.34,-.27],[.12,-.26],[.12,.26],[.34,.27],[.34,.3],[0,.3]],20,'x').box(.36,.78,2.5,.04,.56,.06,.01).box(-.36,.78,2.5,.04,.56,.06,.01)
 kit.finish('duct').turn(0,1.02,2.5,[[.26,-.25],[.27,-.24],[.27,.24],[.26,.25]],20,'x')
 kit.finish('mustard').print(.6435,1.3,1.5,.58,.2175,kit.region.tarn,Math.PI/2).print(-.6435,1.3,1.5,.58,.2175,kit.region.tarn,-Math.PI/2)
}
// Rolling steps: six treads of 270 mm to a deck at 1.9 m, rails at 1.1 m.
function stepStand(kit){
 kit.finish('zinc').box(0,1.9,.7,1.04,.04,1,.008)
 for(let i=0;i<6;i++)kit.box(0,.27+i*.27,2.86-i*.27,.96,.03,.26,.006)
 for(const s of [-1,1]){
   kit.finish('verd').push(.5*s,0,0,-Math.PI/2).plate([[2.98,.05],[1.2,1.9],[1.2,1.7],[2.78,.05]],.04,.006).pop()
   kit.finish('zinc').box(.5*s,.95,.24,.05,1.9,.05,.008).box(.5*s,.95,1.16,.05,1.9,.05,.008).rod(.5*s,.12,.24,.5*s,1.8,1.16,.016,6)
   kit.finish('ochre').path([[.52*s,.06,2.98],[.52*s,1.36,2.98],[.52*s,3,1.2],[.52*s,3,.2],[.52*s,1.92,.2]],.02).rod(.52*s,1.92,1.2,.52*s,3,1.2,.018,6).rod(.52*s,2.46,.2,.52*s,2.46,1.2,.014,6)
   wheel(kit,.5*s,.1,.3,.1,.05,'zinc');wheel(kit,.5*s,.1,2.7,.1,.05,'zinc')
 }
 kit.finish('ochre').rod(-.52,3,.2,.52,3,.2,.02,8).rod(-.52,2.46,.2,.52,2.46,.2,.014,6)
}
function pallet(kit,x,z){
 kit.finish('ply').box(x,.125,z,1.2,.03,1,.006)
 for(const v of [-.42,0,.42])kit.box(x,.055,z+v,1.2,.11,.1,.006)
}
// Dry carbon comes ashore in sealed one-tonne bags with four lifting loops.
function bag(kit,x,y,z,print){
 kit.finish([0xb9b5a6,.9,0,.8]).box(x,y+.48,z,1,.96,.98,.1).finish('webbing')
 for(const u of [-.4,.4])for(const v of [-.4,.4])kit.box(x+u,y+1,z+v,.05,.14,.05,.012)
 if(print)kit.finish('duct').print(x,y+.5,z+.4935,.62,.2325,kit.region.carbon)
}
function bagStore(kit,lean){
 for(const u of [-1.32,0,1.32]){pallet(kit,u,.74);bag(kit,u,.14,.74,true)}
 if(!lean)for(const u of [-.66,.7])bag(kit,u,1.1,.74,u>0)
 // The pallet truck is left under the last pallet with its tiller up.
 kit.finish('ochre').box(1.32,.09,1.55,.54,.05,1.1,.01).box(1.32,.3,2.06,.4,.38,.16,.03)
 kit.finish('basalt').rod(1.32,.45,2.1,1.32,1.18,2.34,.02,8).rod(1.16,1.18,2.34,1.48,1.18,2.34,.018,8)
 wheel(kit,1.32,.09,2.12,.09,.12,'zinc')
}

// A cast store with its shutter half up. The lit lining shows its depth.
function storeHut(kit,list,film){
 const [x,z]=yard.hut,w=4,d=6.4,h=2.9,top=.12+h,f=z-d/2+.125,e=x+w/2
 kit.finish('plinth').box(x,.06,z,w+.5,.12,d+.5,.03)
 kit.finish('cast').box(x-w/2+.125,.12+h/2,z,.25,h,d,.016).box(e-.125,.12+h/2,z,.25,h,d,.016).box(x,.12+h/2,z+d/2-.125,w-.5,h,.25,.016)
 for(const s of [-1,1])kit.box(x+s*1.525,.12+h/2,f,.45,h,.25,.016)
 kit.box(x,top-.3,f,2.6,.6,.25,.016)
 kit.finish('zinc')
 for(let i=0;i<7;i++)kit.box(x,2.34-i*.15,f-.02,2.58,.14,.03,.006)
 for(const s of [-1,1])kit.box(x+s*1.27,1.27,f-.03,.06,2.3,.07,.008)
 kit.finish('basalt').box(x,1.35,f-.02,2.58,.06,.05,.01)
 kit.lamp(0xa98d62,lamp.steady,.32).box(x,1.45,z+d/2-.262,w-.56,2.6,.02,.004).box(x-w/2+.262,1.45,z,.02,2.6,d-.56,.004).box(e-.262,1.45,z,.02,2.6,d-.56,.004)
 kit.lamp(0xa98d62,lamp.steady,.17).box(x,.128,z,w-.56,.012,d-.56,.002).lamp(WARM,lamp.steady,2.2).box(x,top-.04,z,.14,.03,3.2,.004)
 for(const y of [.6,1.3,2])kit.finish('zinc').box(x-1.42,y,z+.6,.5,.035,3.8,.005)
 for(let i=0;i<7;i++)kit.finish(i%3?'bone':'verd').box(x-1.42,.78+(i%3)*.7,z-.9+i*.5,.42,.3,.4,.025)
 // Roof slab, upstand, felt and the little plant a store needs.
 kit.finish('cast').box(x,top+.09,z,w+.6,.18,d+.6,.03).finish('inner')
 for(const s of [-1,1])kit.box(x,top+.24,z+s*(d/2+.2),w+.5,.12,.1,.02).box(x+s*(w/2+.2),top+.24,z,.1,.12,d+.3,.02)
 kit.finish('plinth').box(x,top+.186,z,w+.3,.012,d+.3,.002)
 kit.finish('zinc').cyl(x+.9,top+.45,z+1.8,.16,.5,'y',14).cyl(x+.9,top+.74,z+1.8,.26,.08,'y',14,.1).box(x-.8,top+.27,z-1.4,.8,.16,.8,.03).rod(x-1.5,top+.18,z+2.6,x-1.5,top+2.3,z+2.6,.02,6)
 // Sign and lamp over the shutter, a door and a lit pane on the aisle side.
 kit.finish('verd').box(x,top-.32,f-.14,2.2,.4,.03,.01).print(x,top-.32,f-.1565,1.86,.4,kit.region.gse,Math.PI)
 kit.finish('basalt').box(x,top-.05,f-.36,.5,.06,.3,.02).lamp(YARD,lamp.steady,3).box(x,top-.086,f-.36,.4,.014,.2,.003)
 list.add(x,top-.2,f-.46,0xffd9a0,.7)
 kit.finish('verd').box(e+.014,1.17,z+1.6,.05,2.1,.92,.014).finish('zinc').box(e+.05,1.14,z+1.25,.03,.03,.14,.01)
 kit.finish('basalt').box(e+.01,1.75,z-.7,.04,.92,1.56,.01).lamp(WARM,lamp.steady,.8).box(e+.034,1.75,z-.7,.012,.8,1.44,.003).finish('basalt').box(e+.042,1.75,z-.7,.014,.8,.04,.004)
 kit.finish('zinc').rod(x-w/2-.07,top+.1,z+2.7,x-w/2-.07,.2,z+2.7,.045,8)
 kit.finish('cast').print(x-w/2-.0035,1.85,z-.4,1,1,kit.region.mark,-Math.PI/2)
 film.contact(x,z,w+.5,d+.5,.7,1.3).pool(x,f-2.3,3.3,0xffc98a,.42).pool(x,f-.9,2,0xffb765,.3)
}
// Stores on the ground: a cable drum, cased parts, oil, spare wall units
// and six pipes for the next drain. One mast lights the aisle.
function laydown(kit,list,film,lean){
 const [x,z]=yard.laydown
 kit.finish('ply').turn(x,.72,z-8.3,[[0,-.42],[.72,-.42],[.72,-.36],[.3,-.35],[.3,.35],[.72,.36],[.72,.42],[0,.42]],24,'x').box(x,.05,z-9.06,.86,.1,.14,.01).box(x,.05,z-7.54,.86,.1,.14,.01)
 kit.finish('duct').turn(x,.72,z-8.3,[[.5,-.34],[.52,-.32],[.52,.32],[.5,.34]],24,'x')
 kit.finish('zinc').box(x+1.55,1.1,z-9.6,.06,2.2,.06,.008).finish('verd').box(x+1.58,1.95,z-9.6,.03,.32,1.46,.008).print(x+1.5965,1.95,z-9.6,1.4,.28,kit.region.stores,Math.PI/2)
 const goods=[[-6.3,'bone',.9,.74,1],[-4.6,'verd',1.05,.5,2],[-2.9,[0x556267,.51,.15,.4],.8,.62,1],[-1.2,'bone',1.1,.42,3]]
 goods.forEach(([v,c,w,h,n],k)=>{
   const rows=lean?1:n,pitch=h+.012
   pallet(kit,x,z+v)
   for(let i=0;i<rows;i++)kit.finish(c).box(x,.14+h/2+i*pitch,z+v,w,h,.9,.03).finish('basalt').box(x,.14+h*.8+i*pitch,z+v,w+.012,.016,.912,.003)
   kit.finish('webbing').box(x,.14+rows*pitch/2,z+v-.22,w+.03,rows*pitch+.03,.045,.006)
   kit.finish(c);number(kit,x+w/2+.0035,.14+h/2,z+v+.12,.2,352+k,Math.PI/2,3)
   kit.print(x-w/2-.0035,.14+h/2,z+v,.34,.34,kit.region.mark,-Math.PI/2)
 })
 const drum=[[0,0],[.28,0],[.29,.02],[.29,.29],[.3,.3],[.29,.31],[.29,.58],[.3,.59],[.29,.6],[.29,.86],[.27,.88],[.27,.86],[0,.86]]
 for(const [u,v,c] of [[-.45,1.4,'verd'],[.2,1.45,'verd'],[-.1,2.05,'basalt'],[.55,2.1,'verd'],[-.5,2.7,'bone']].slice(0,lean?3:5))kit.finish(c).turn(x+u,0,z+v,drum,14)
 // Spare wall units wait on timbers, two rows and one across them.
 const unit=[[-.28,0],[.28,0],[.28,.16],[.11,.4],[.085,.8],[-.085,.8],[-.11,.4],[-.28,.16]]
 for(const [u,y,v] of [[-.42,.08,4.2],[.42,.08,4.2],[-.42,.08,6.5],[.42,.08,6.5],[0,.96,5.35]])kit.finish('cast').push(x+u,y,z+v).plate(unit,2.1,.014).pop()
 kit.finish('ply')
 for(const v of [3.5,4.9,5.8,7.2])kit.box(x,.04,z+v,1.5,.08,.1,.01)
 for(const v of [4.8,5.9])kit.box(x,.92,z+v,1.1,.08,.1,.01)
 const [mx,mz]=yard.mast
 lightTower(kit,yard.mast,2.8)
 list.add(mx+.98*Math.sin(2.8),6.2,mz+.98*Math.cos(2.8),0xfff0d0,1.25)
 film.pool(mx+2,mz-5.6,6.2,0xffdfb0,.42).contact(mx,mz,1.4,2,.6,1.15)
 const [px,pz]=yard.pipes,ring=[[.5,-1.2],[.6,-1.2],[.6,1.2],[.5,1.2],[.5,-1.2]]
 for(const v of [-1.3,1.3]){
   for(const [u,y] of [[-.62,.68],[.62,.68],[0,1.71]].slice(0,lean?2:3))kit.finish(u?'cast':[0x8e8f8a,.92,0,1]).turn(px+u,y,pz+v,ring,20,'z')
   kit.finish('ply')
   for(const t of [-.7,.7])kit.box(px,.04,pz+v+t,2.7,.08,.12,.01).box(px-1.27,.13,pz+v+t,.14,.1,.12,.01).box(px+1.27,.13,pz+v+t,.14,.1,.12,.01)
 }
 film.contact(x,z-.75,1.3,16.7,.45,1).contact(px,pz,2.5,5,.55,1.1)
}
function portYard(kit,list,film,lean){
 windWall(kit,list,film)
 // One fitting per bay, from the bow. Empty bays keep their number.
 const fit=[firePoint,bottleStore,lockers,coneStore,hoseStand,powerCart,null,stepStand,null,bagStore,bagStore,firePoint,null,null,coneStore]
 yardBays.forEach((z,i)=>{
   if(!fit[i])return
   kit.push(yard.wall-.15,0,z,-Math.PI/2);fit[i](kit,lean);kit.pop()
   film.contact(yard.wall-1.5,z,2.4,3.4,.45,.9)
 })
 storeHut(kit,list,film);laydown(kit,list,film,lean)
}

// One bay forward of the port bow is under cure: lapped blankets, timber
// weights, boards on trestles and four lamps that flash on their own battery.
function trestle(kit,len){
 for(const u of [-len/2+.3,len/2-.3])kit.finish('zinc').rod(u,.98,0,u,.02,-.3,.016,6).rod(u,.98,0,u,.02,.3,.016,6)
 kit.finish('white').box(0,.86,0,len,.2,.024,.006).box(0,.48,0,len,.1,.02,.006).finish('ochre')
 for(let i=0;i<Math.floor(len/.8);i++)kit.box(-len/2+.4+i*.8,.86,0,.4,.204,.03,.006)
}
function recast(kit,list,film){
 const [x,z]=yard.recast
 for(let i=0;i<4;i++)kit.finish(i%2?[0x4c5650,.96,0,.6]:'fabric').push(x-2.8+i*1.87,.02+.008*(i%2),z,i%2?.03:-.025).box(0,0,0,1.98,.03,5.7,.012).pop()
 kit.finish('ply')
 for(const [u,v,t] of [[-2.2,-2.3,.2],[1.1,-2.5,-.1],[2.6,1.9,1.2],[-1.4,2.2,1.5],[.2,.1,.7]])kit.push(x+u,.075,z+v,t).box(0,0,0,2.4,.07,.12,.01).pop()
 for(const [u,v,t,l] of [[0,-3.35,0,3.5],[0,3.35,0,3.5],[-4.1,0,Math.PI/2,2.9],[4.1,0,Math.PI/2,2.9]])for(const s of [-1,1]){
   kit.push(x+u,0,z+v,t).push(s*(l/2+.12),0,0);trestle(kit,l);kit.pop().pop()
 }
 for(const u of [-4.1,4.1])for(const v of [-3.35,3.35]){
   kit.finish('basalt').box(x+u,.03,z+v,.3,.06,.3,.012).finish('zinc').rod(x+u,.05,z+v,x+u,1,z+v,.02,6)
   kit.finish('basalt').cyl(x+u,1.04,z+v,.05,.1,'y',10).lamp(0xff9a24,lamp.mast,3.2).cyl(x+u,1.14,z+v,.055,.1,'y',10,.04)
   list.add(x+u,1.16,z+v,0xff9a24,.4,{channel:lamp.mast})
 }
 kit.finish('zinc').box(x-1.9,.7,z-3.44,.04,1.4,.04,.006).box(x-.7,.7,z-3.44,.04,1.4,.04,.006)
 kit.finish('mustard').box(x-1.3,1.42,z-3.45,1.26,.28,.02,.006).print(x-1.3,1.42,z-3.4615,1.2,.24,kit.region.cure,Math.PI)
 // The last bags of the pour, a bucket and the screed board.
 for(let i=0;i<4;i++)kit.finish([0xa9a393,.92,0,.9]).box(x+2.9,.1+i*.12,z+2.4+.03*(i%2),.62,.11,.4,.03)
 kit.finish('zinc').turn(x+2.1,.04,z+2.5,[[.1,0],[.13,.26],[.12,.26],[.092,.01],[0,.01]],12).finish('ply').push(x+1.2,.125,z+2.55,.4).box(0,0,0,1.6,.03,.12,.006).pop()
 film.contact(x,z,7.7,6.2,.3,.8)
}
// Posts guard each jamb of the house. Rain leaves the valleys by two pipes.
function forecourt(kit){
 for(const z of [-13.05,-7,-1,5.05])kit.finish('mustard').cyl(42.86,.66,z,.085,1.04,'y',14).finish('white').turn(42.86,.14,z,[[.088,.7],[.088,.84]],14).finish('basalt').cyl(42.86,1.195,z,.09,.03,'y',14,.06)
 for(const [g,p] of [[-7,-7.48],[-1,-1.45]])kit.finish('zinc').path([[43.02,3.66,g],[42.96,3.44,p],[42.96,.44,p],[42.86,.26,p]],.045,8).box(43,2.3,p,.06,.05,.15,.01).box(43,1.1,p,.06,.05,.15,.01)
}
// Flush green fittings mark tug 14's lane wherever its edges are painted.
function laneLights(kit,list,track,lean){
 const n=track.length-1
 for(let i=0;i<n;i+=lean?56:28){
   // Leave the existing yellow transverse safety band clear.
   const j=track[i][0]<16.5&&Math.abs(track[i][1]+5)<.5?(i+9)%n:i
   const a=track[j],b=track[(j+4)%n],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,u=(b[1]-a[1])/l,v=-(b[0]-a[0])/l
   if(a[0]<16.5&&a[1]>-4)continue
   for(const s of [-1.62,1.62]){
     const x=a[0]+u*s,z=a[1]+v*s
     kit.finish('zinc').box(x,.011,z,.2,.022,.2,.008).lamp(0x6ee6a4,lamp.steady,2.8).cyl(x,.024,z,.05,.012,'y',10)
     list.add(x,.07,z,0x6ee6a4,.26)
   }
 }
}

// Lines out to the ship, in the connector's own coordinates. Each coupling
// shows one of two states: dressed at its cart, or run to a proved socket.
function lines(region,datum){
 const local=run=>run.map(([x,y,z])=>[x,y-datum,z]),stock=()=>Object.assign(fabricate(),{region})
 const carbon=stock().finish('duct').tube(local(carbonRun),.13,170,16)
 for(const [y,r,h,c] of [[-4.19,.225,.15,'bright'],[-4.34,.2,.12,'bone'],[-4.53,.168,.26,'duct'],[-4.69,.176,.07,'bright']])carbon.finish(c).cyl(-6.5,y-datum,43.37,r,h,'y',30)
 for(const x of [-10.5,-14,-17.5,-21,-24.5]){
   const {z,turn}=crossing(carbonRun,x)
   carbon.push(x,0,z,turn).finish('zinc').box(0,.022,0,.24,.044,.52,.008).box(0,.16,-.155,.06,.27,.025,.004).box(0,.16,.155,.06,.27,.025,.004).finish('webbing').box(0,.314,0,.05,.012,.33,.003).pop()
 }
 const [x,z]=sites.hydrant,[a,,b]=carbonRun.at(-1)
 // Flaked on the rack, with the cap on its chain at the dry break.
 const waterHome=stock().finish('hose').tube([[x-1.05,.76,z-.5],[x+1.3,.76,z-.5],[x+1.58,.9,z-.52],[x+1.3,1.04,z-.5],[x-.95,1.04,z-.5],[x-1.22,1.18,z-.52],[x-.95,1.32,z-.5],[x+1.25,1.32,z-.5]],.128,150,14)
 waterHome.finish('bright').cyl(x+1.36,1.32,z-.5,.17,.26,'x',26).finish('webbing')
 for(const u of [-.4,.7])waterHome.box(x+u,1.04,z-.5,.05,.86,.285,.004)
 waterHome.push(sites.hoseEnd[0],.14,sites.hoseEnd[1],.1187).finish('ochre').turn(-.3,0,0,[[0,-.05],[.19,-.05],[.2,-.03],[.2,.07],[.17,.08]],26,'x').finish('zinc').rod(-.34,.19,0,.02,.22,0,.007,6).pop()
 const carbonHome=stock().finish('ochre').turn(a+.03,.18,b,[[.17,-.08],[.2,-.07],[.2,.03],[.19,.05],[0,.05]],26,'x')
 carbonHome.finish('duct').tube([[a-6,.9,b-.95],[a-1.7,.9,b-.95],[a-1.35,1.04,b-.96],[a-1.7,1.18,b-.97],[a-5.8,1.18,b-.97]],.126,90,14).finish('zinc')
 for(const u of [-5.2,-2.4])carbonHome.rod(a+u,.7,b-.72,a+u,.74,b-1.12,.024,8).rod(a+u,.74,b-1.12,a+u,1.02,b-1.14,.024,8)
 return [waterHome,carbon,carbonHome].map(kit=>kit.build())
}

export {portBlocks} from './port-blocks.js'

export function makePort(scene,spec){
 let port=null,last=null
 const seconds={value:0}
 const work={time:0,dt:0,landing:false,lift:false,door:'',water:0,carbon:0,walker:null}

 // The ground crew's half of a landing. Nothing is made until the first one.
 function build(){
   const finish=portFinish(),group=new T.Group(),list=sparks(),track=serviceLoop()
   group.name='Caldera Harbour'
   const plant=Object.assign(fabricate(),{region:finish.region})
   plant.push(houseShift,0,0);serviceHouse(plant,list);plant.pop()
   hydrant(plant);carbonSet(plant);shoreBoard(plant);shelter(plant);smallPlant(plant)
   const [first,second]=sites.towers
   lightTower(plant,first,-2.55);lightTower(plant,second,2.85)
   plant.push(sites.boom[0],0,sites.boom[1]);liftBase(plant);plant.pop()
   approach(plant,list)
   for(const [[x,z],turn] of [[first,-2.55],[second,2.85]])list.add(x+.98*Math.sin(turn),6.2,z+.98*Math.cos(turn),0xfff0d0,1.25)
   list.add(47.2+houseShift,3.7,-4,WARM,1.2)

   const {paint,film}=layApron(finish,spec,track)
   for(const [x,z,w,d,k] of [[30.3,45.8,3.3,1.5,.72],[-34.1,43.37,5.3,1.9,.78],[...sites.boom,3.2,4.3,.72],[33.1,63.2,1.7,3.6,.6],[42.9+houseShift,-4,.5,18.6,.62],[31.9,53.4,1.4,2,.6],[-31.7,47.6,1.4,2,.6],[28.2,50.6,.5,1.8,.42],[53.9+houseShift,5.95,7.6,1,.45],[8.5,-64,3,3,.7],[25,46,.9,.5,.5]])film.contact(x,z,w,d,k,1.15)
   // Each pool has a visible fitting above it. The rest of the apron stays dim.
   film.pool(28.9,47.1,7.4,0xffdfb0,.5).pool(-31,44.4,6.4,0xffdfb0,.46).pool(6.6,73.6,5.2,0xffe6c0,.5)
   film.pool(39.9+houseShift,-4,6.2,0xffb765,.62,lamp.steady,4.6).pool(40.6+houseShift,-10,4.4,0xbfd4d8,.24).pool(41.7+houseShift,1.75,2.5,0xffc884,.5).pool(31.5,63.2,2.9,0xffc98a,.44,lamp.steady,3.4)
   film.pool(27.2,50.3,1.9,0xf2ead2,.28).pool(8.5,-61.6,4.2,0xf2ead2,.3)
   // R18. Wind wall, lee bays, store, laydown, the bay under cure and the
   // lane lights join the same four draws. A touch device keeps the
   // structures and leaves out the smaller stock.
   const lean=typeof matchMedia!=='undefined'&&matchMedia('(pointer: coarse)').matches
   plant.push(houseShift,0,0);forecourt(plant);plant.pop()
   portYard(plant,list,film,lean);recast(plant,list,film);laneLights(plant,list,track,lean)

   const plates=[]
   const add=(geometry,material,name,order=0,y=0)=>{
     const mesh=new T.Mesh(geometry,material)
     mesh.name=name;mesh.renderOrder=order;mesh.position.y=y;mesh.raycast=()=>{}
     mesh.receiveShadow=material!==finish.film;mesh.castShadow=material===finish.solid
     group.add(mesh);plates.push(mesh)
     return mesh
   }
   add(plant.build(),finish.solid,'Harbour plant')
   add(paint,finish.paint,'Harbour paint',1,.001)
   add(film.build(),finish.film,'Harbour ground film',2,.003)
   const [waterHome,carbon,carbonHome]=lines(finish.region,spec.apron).map((g,i)=>add(g,finish.solid,['Water line stowed','Carbon line','Carbon line stowed'][i]))
   const crew=makeCrew(group,finish,filmStock(),track),city=makeCity(group,finish,list)
   const lights=makeSparks(list,finish,seconds)
   group.add(lights)
   const drawn=[]
   group.traverse(o=>{if(o.isMesh||o.isPoints)drawn.push(o)})
   return {finish,group,waterHome,carbon,carbonHome,crew,city,drawn,mask:0,dispose(){
     scene.remove(group);crew.dispose();city.dispose()
     for(const mesh of plates)mesh.geometry.dispose()
     lights.geometry.dispose();lights.material.dispose();finish.dispose()
   }}
 }

 function indicate(state,gates){
   const {levels}=port.finish,pose=state.pose
   let busy=false
   work.door=''
   for(let i=0;i<seals.length;i++){
     // active() stays the departure interlock and drives the mast and crew.
     // The board lamps show the two proved stops and nothing in between.
     const g=gates[seals[i]],off=active(g),full=!!g?.open&&g.progress===1
     levels[lamp.open+i]=full?1:.03;levels[lamp.shut+i]=off?.03:1
     if(off){busy=true;if(i>1&&!work.door)work.door=seals[i]}
   }
   work.water=pose.fuelS||0;work.carbon=pose.fuelP||0
   work.landing=!!state.landing
   work.lift=!work.landing&&!!gates.lift?.open&&pose.lift===1
   // Repeat the board contacts even on a zero-time tick. The hose follows
   // physical travel while the lamps also account for a new order.
   const water=seals.indexOf('fuelS'),carbon=seals.indexOf('fuelP')
   levels[lamp.waterOn]=levels[lamp.open+water];levels[lamp.waterOff]=levels[lamp.shut+water]
   levels[lamp.carbonOn]=levels[lamp.open+carbon];levels[lamp.carbonOff]=levels[lamp.shut+carbon]
   busy||=active(gates.lift)
   levels[lamp.hold]=work.landing?1:.02
   levels[lamp.service]=!work.landing&&busy?1:.02
   levels[lamp.clear]=!work.landing&&!busy?1:.02
 }

 function update(state,clock,place,cut){
   const dt=last===null?0:Math.min(.1,Math.max(0,clock-last))
   last=clock
   const show=!!state.landed&&!cut&&place==='berth'
   if(!show){
     // Leave the scene entirely, so a flight never walks these joints.
     if(port?.group.parent)scene.remove(port.group)
     if(port&&state.portTraffic===port.crew.traffic)state.portTraffic=null
     return
   }
   port??=build()
   const {group,waterHome,carbon,carbonHome,finish,city,crew}=port
   if(!group.parent)scene.add(group)
   // The ground rises to the feet with the same travel as the floor and yard.
   group.position.y=spec.apron-(state.landing?(1-smooth(state.pose.gear||0))*10:0)
   work.time=seconds.value=clock;work.dt=dt
   work.walker=state.mode==='walk'&&state.zone==='apron'&&!state.ghost?state.position:null
   indicate(state,state.gateIndex||{})
   // Works barrier lamps run from their own battery and report nothing.
   finish.levels[lamp.mast]=.1+.9*Math.max(0,Math.sin(clock*3.1))**2
   // Cabins turn scene fog off. The outside cameras still see the air.
   finish.haze.value=scene.fog?.isFogExp2?scene.fog.density:.00235
   // Stage owns the single deployed water hose, including its feed layer.
   waterHome.visible=work.water!==1
   carbon.visible=work.carbon===1
   carbonHome.visible=!carbon.visible
   crew.update(work);city.update(clock)
   state.portTraffic=crew.traffic
   // In a sealed cabin only the two outside cameras can see the berth. They
   // read layer 1. Draw for the eye as well outdoors and on the open lift.
   const cabin=state.mode==='walk'&&!state.chase&&!state.eva?.exterior&&state.zone!=='apron'&&state.zone!=='car'
   const mask=cabin?2:3
   if(mask!==port.mask){port.mask=mask;for(const o of port.drawn)o.layers.mask=mask}
 }
 return {update,dispose(){port?.dispose();port=null}}
}
