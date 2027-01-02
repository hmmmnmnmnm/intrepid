import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Quaternion,Scene,Vector3,Matrix3,Mesh,MeshStandardMaterial,DirectionalLight,HemisphereLight,PointLight} from 'three'
import {createTrajectory,c,orbits,speedText} from './trajectory.js'
import {encounters,crossing} from './encounters.js'
import {makeDrift,makeBeltField} from './skyline.js'
import {readOrder} from './orders.js'
import {systems} from './systems.js'
import {createSCS} from './scs.js'
import {fixtures} from './fixtures.js'
import {situation} from './instruments.js'
import {makeWorldLight} from './world-light.js'

const q=new Quaternion(),bow=new Vector3(0,0,-1)
function near(a,b,tolerance=1e-5){
 assert.ok(Math.abs(a-b)<tolerance,a+' outside tolerance of '+b)
}
function setup(env='earth'){
 const track=createTrajectory()
 const s={order:readOrder(),environment:env,attitude:q.clone(),pose:{},mode:'orbit',position:[0,0,0],track}
 systems(s).configure(env)
 track.setLocation(env)
 const control=createSCS(s,fixtures)
 return {...control,s,track,d:control.os.drive,set:id=>assert.equal(control.command(id),'',id)}
}

test('each altitude sets the physical circular rate, angle and apparent radius',()=>{
 const t=createTrajectory()
 for(const env of ['earth','moon','rings','dock']){
   const body=orbits[env]
   for(const high of [false,true]){
     t.setLocation(env,high)
     const r=body.radius+(high?body.high:body.low)
     const speed=Math.sqrt(body.mu/r)
     near(t.speed,speed)
     near(t.period,2*Math.PI*r/speed)
     near(t.primary.radius,body.radius/r)
     const start=t.primary.axis.clone()
     t.advance(20,0,q)
     near(t.primary.axis.angleTo(start),20*speed/r,1e-9)
     near(t.altitude,r-body.radius,.001)
     assert.ok(t.offset.length()<.001)
     if(body.frame){
       // Surface rotation and camera travel are separate quantities.
       const a=new Vector3(1,0,0)
       near(a.clone().applyMatrix3(body.frame).angleTo(a.applyMatrix3(t.frame)),20*2*Math.PI/body.day,1e-9)
     }
   }
 }
})

test('one Earth circuit closes at the opening bearing, while the ground has rotated',()=>{
 const t=createTrajectory(),start=t.p.clone(),frame=t.groundAxes.clone()
 near(t.speed,7616.556,.001)
 near(t.period,5668.155,.001)
 t.advance(t.period,0,q)
 assert.ok(t.p.distanceTo(start)<.1)
 assert.ok(!frame.equals(t.groundAxes))
 near(t.altitude,500000,.01)
})

test('exterior light follows the moving disc while bridge feeds leave cabin reflections fixed',()=>{
 const track=createTrajectory(),scene=new Scene(),axes=new Matrix3()
 const rim=new DirectionalLight(),key=new DirectionalLight(),fill=new HemisphereLight(),lamp=new PointLight()
 const light=makeWorldLight({scene,renderer:{shadowMap:{}},axes,key,rim,fill,lamp,track})
 const skin=new Mesh(undefined,new MeshStandardMaterial())
 const shader={uniforms:{},fragmentShader:''}
 light.bind(skin);skin.material.onBeforeCompile(shader)
 const map=shader.uniforms.worldBearing.value
 light.set('earth','outside')
 const start=track.primary.axis.clone()
 track.advance(90,0,q);light.turn(90)
 assert.ok(track.primary.axis.distanceTo(start)>.09)
 near(track.primary.axis.clone().applyMatrix3(map).distanceTo(start),0)
 near(fill.position.dot(track.primary.axis),-1)
 light.set('earth','inside')
 for(let i=0;i<3;i++){light.lend('earth');light.recall()}
 assert.ok(map.equals(new Matrix3()))
 light.dispose();skin.geometry.dispose();skin.material.dispose()
})

test('0.25c follows the bow, coasting through a turn and sweeping a planet in a single frame',()=>{
 for(const env of ['earth','moon','rings']){
   const t=createTrajectory()
   t.setLocation(env)
   const axis=t.primary.axis.clone(),radius=t.primary.radius
   t.order('quarter',new Quaternion().setFromUnitVectors(bow,axis.clone().negate()))
   t.advance(.16,0,q)
   assert.ok(t.primary.radius<radius)
   near(t.speed,c/4,3)
   assert.ok(t.velocity.dot(axis)<0)
   t.setLocation(env)
   const inward=new Quaternion().setFromUnitVectors(bow,axis)
   t.order('quarter',inward)
   assert.match(t.warning,/Projected/)
   const hit=t.advance(6,0,inward)
   assert.equal(hit.target,orbits[env].name)
   assert.equal(hit.zone,'Bow')
   near(t.altitude,48,.02)
   assert.equal(t.hull,0)
   assert.equal(t.speed,0)
   assert.ok(t.order('reset',q))
 }
 assert.equal(speedText(-c/4),'-0.2500 c')
})

test('the same delivered burn at 24 and 144 Hz changes the actual vector and both helm readings',()=>{
 const trials=[24,144].map(fps=>{
   const {s,set,tick,track:t,d}=setup('deep')
   set('plant:FP');set('plant:FS');set('thrust:10')
   for(let j=0;j<fps;j++)tick(1/fps)
   assert.ok(d.g>7&&d.g<8)
   near(t.speed,d.deltaV,.01)
   set('thrust:0')
   const at=t.p.clone(),v=t.velocity.clone()
   s.attitude.setFromAxisAngle(new Vector3(0,1,0),Math.PI/2)
   tick(1)
   near(t.p.distanceTo(at),v.length())
   near(v.distanceTo(t.velocity),0)
   for(const id of ['pilot','battleHelm']){
     s.seat={id}
     assert.equal(situation(s).support,speedText(t.speed))
   }
   return t
 })
 near(trials[0].velocity.distanceTo(trials[1].velocity),0)
 near(trials[0].p.distanceTo(trials[1].p),0,.001)
})

test('a short burn charges only its duration and reserve cutoff clips the impulse',()=>{
 const {track:t,set,tick,d,os}=setup('deep')
 set('thrust:1')
 const flow=d.flow
 tick(.035);set('thrust:0');tick(.065)
 near(t.speed,.035*9.80665)
 near(d.deltaV,t.speed)
 near(os.propellant,1200-.035*flow/1000,1e-8)
 const ids=Object.keys(os.stock)
 for(const id of ids)os.stock[id]=240.001/ids.length
 set('ack');set('thrust:10');tick(.1)
 near(os.propellant,240)
 near(t.speed,d.deltaV)
 assert.equal(d.setting,0)
})

test('the watch checks EVA, engine, authority and crew before changing velocity',()=>{
 const {command,set,s,track:t}=setup()
 const before=t.speed
 s.eva={locked:true}
 assert.match(command('trial:quarter'),/EVA/)
 s.eva.locked=false
 s.climbing={slot:1}
 assert.match(command('trial:quarter'),/ladder/)
 s.climbing=null
 s.seat={id:'battleHelm'}
 assert.match(command('trial:quarter'),/conn/)
 s.seat=null
 set('trial:slow');set('thrust:1')
 assert.match(command('trial:quarter'),/Coast/)
 set('trial:slow');assert.equal(t.slow,false)
 set('engine')
 assert.match(command('trial:quarter'),/engines/)
 assert.equal(t.speed,before)
})

test('the rendered belt gives a reproducible, survivable strike and a reduced drive ceiling',()=>{
 const {s,track:t,os,set,tick,d}=setup('belt')
 const scene=new Scene()
 makeDrift(scene,null,null,null,t)
 makeBeltField(scene,null,null,null,t)
 assert.ok(t.rocks.length>3)
 tick(15);assert.equal(t.impact,null)
 set('trial:survey');tick(3.5)
 assert.equal(t.impact.target,'Survey rock 351')
 assert.equal(t.impact.zone,'Starboard')
 assert.equal(t.hull,96)
 assert.match(os.trip,/Starboard/)
 assert.equal(d.run,false)
 assert.equal(d.flow,0)
 assert.equal(d.thrust,0)
 assert.equal(situation(s).mode,'Engines off')
 set('ack');set('engine');set('trial:reset');set('thrust:10')
 assert.equal(t.hull,96)
 assert.equal(d.power,1152)
 near(d.thrust,307.2)
 t.setLocation('moon')
 assert.equal(t.hull,96)
})

test('impact ends the watch, cuts thrust and latches the first contact across controls',()=>{
 const {s,os,track:t,d,set,command,permitted,tick}=setup()
 set('trial:inbound');set('thrust:1')
 tick(9)
 assert.equal(t.lost,true)
 assert.equal(t.impact.target,'Earth')
 assert.equal(d.setting+d.thrust+d.power+d.flow,0)
 assert.equal(d.run,false)
 assert.equal(situation(s).mode,'Hull lost')
 assert.match(command('engine'),/Hull lost/)
 assert.match(permitted('warp'),/Hull lost/)
 const at=t.p.clone()
 tick(2);assert.ok(t.p.equals(at))
})

test('swept contacts handle small moving targets, separation, terrain, ocean and ring gaps',()=>{
 const v=(...a)=>new Vector3(...a),h=encounters()
 assert.ok(crossing(0,0,10000,0,0,-c*.01,1)<1)
 assert.equal(crossing(1.1,0,10000,0,0,-c*.01,1),Infinity)
 assert.equal(crossing(1,0,0,1,0,0,5),Infinity)
 h.start(q)
 h.traffic([['deep',[0,0,-300],[0,0,0],1,10,'station']],'deep',v(),v(0,0,-500),0,.05,v(0,0,-10000))
 assert.equal(h.result().target,'Station')
 const t=createTrajectory()
 t.setLocation('rocky');t.height=()=>-20
 t.velocity.set(0,-1000,0)
 assert.equal(t.advance(.05,0,q).target,'Canyon')
 const sea=createTrajectory()
 sea.setLocation('atmosphere');sea.velocity.y=-100000
 assert.equal(sea.advance(.05,0,q).target,'Ocean')
 const b=orbits.rings
 for(const r of [1.2,1.61]){
   h.start(q)
   h.rings(v(r*b.radius,150,0),v(0,-200,0),v(0,-4000,0),v(0,1,0),b,[[1.15,1.28]])
   assert.equal(h.result()?.target,r===1.2?'Ring ice':undefined)
 }
})
