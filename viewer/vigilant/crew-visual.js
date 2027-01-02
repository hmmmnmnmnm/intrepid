import * as T from 'three'
import spec from './ship.json' with {type:'json'}
import {berthFeed} from './crew.js'
import {cue,sequence} from './foley.js'
import {Figure,kitMaterial,person,repairCase,mealCarrier,stowedBoots,workTags,parts} from './crew-kit.js'

const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
// Something done now and then: eased in, held and eased out once a period.
const spell=(time,period,start,length,edge=.8)=>{
  const u=((time-start)%period+period)%period
  return u>=length?0:ease(Math.min(u,length-u)/edge)
}
// The same separate stages and easing as the two exported hoist groups.
export function fallPosition(progress){
  return [2.48-.68*ease(progress/.2),3.31-5*ease((progress-.2)/.8),37.96]
}

export function bunkHit({x,y,z},tags){
  if(tags.layer!=='inside'||tags.gate||tags.suit||tags.screen)return ''
  const side=Math.sign(x)
  if(tags.system==='upper'&&Math.abs(z-40.930)<.005){
    // Facing the forward wall, CALL is left of the speaker on both racks.
    const dx=x-side*7.570,dy=y-spec.levels.upper.deck-.711
    const i=Math.round(dy/.945)
    if((i===0||i===1)&&Math.abs(dy-i*.945)<.019&&Math.abs(Math.abs(dx)-.125)<.019)
      return 'privacy:'+(dx<0?'call':'clear')+(7+(side>0?2:0)+i)
  }
  if(tags.system!=='deck')return ''
  const h=y-spec.deck
  if(Math.abs(z-35.402)<.005){
    // 32 mm call-board caps are offset 17 mm towards port in each well.
    // The legends, green lenses and crew name cards cannot raise an alarm.
    const u=x-side*5.921+.017,row=Math.round((1.695-h)/.206)
    if(row>=0&&row<3&&Math.abs(1.695-h-.206*row)<.0165&&Math.abs(u-.245)<.0165)
      return 'privacy:call'+(row+(side>0?4:1))
    const key=Math.round(u/.243)
    if(Math.abs(key)<=1&&Math.abs(u-.243*key)<.0165&&Math.abs(h-1.052)<.0165)
      return 'privacy:'+['fire','breach','acute'][key+1]+(side>0?'S':'P')
  }
  if(Math.abs(Math.abs(x)-7.383)<.004){
    // D1 intercoms face each other. CALL and ACK swap fore/aft positions.
    const u=side*(z-36.251),dy=h-.592,i=Math.round(dy/.864)
    if(i>=0&&i<3&&Math.abs(dy-i*.864)<.019&&Math.abs(Math.abs(u)-.201)<.019)
      return 'privacy:'+(u<0?'call':'clear')+(i+1+(side>0?3:0))
  }
  return ''
}

// ------------------------------------------------------------- Registration
// People have to fit hardware that is packed by material. Collect the few
// triangles around one seat or ladder, once, when somebody first needs it.
function around(scene,system,low,high){
  const box=new T.Box3(new T.Vector3(...low),new T.Vector3(...high)),bounds=new T.Box3(),found=[]
  const tri=[new T.Vector3(),new T.Vector3(),new T.Vector3()],hull=new T.Box3()
  for(const root of scene.children)for(const part of root.children){
    const tag=spec.groups[part.name]
    if(tag?.system!==system||tag.screen||tag.gate)continue
    part.updateWorldMatrix(true,true)
    part.traverse(mesh=>{
      const position=mesh.geometry?.getAttribute('position')
      if(!mesh.isMesh||!position)return
      if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox()
      if(!bounds.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld).intersectsBox(box))return
      const index=mesh.geometry.index,count=index?index.count:position.count
      for(let i=0;i+2<count;i+=3){
        for(let k=0;k<3;k++)tri[k].fromBufferAttribute(position,index?index.getX(i+k):i+k).applyMatrix4(mesh.matrixWorld)
        if(hull.setFromPoints(tri).intersectsBox(box))found.push(tri.map(v=>v.clone()))
      }
    })
  }
  return found
}
// Distance to the first face along a line, or a fallback outside its range.
function reachTo(faces,from,to,near,far,otherwise){
  const ray=new T.Ray(new T.Vector3(...from),new T.Vector3(...to)),hit=new T.Vector3()
  let best=Infinity
  for(const [a,b,c] of faces)if(ray.intersectTriangle(a,b,c,false,hit))best=Math.min(best,hit.distanceTo(ray.origin))
  return best>=near&&best<=far?best:otherwise
}
// Cushion, backrest, arm pads and footrest, relative to the sole and the eye.
function surveySeat(scene,[x,,z]){
  const d=spec.deck,faces=around(scene,'relief',[x-.45,d-.02,z-.85],[x+.45,d+1.35,z+.65])
  const down=(dx,from,dz,low,high,otherwise)=>{
    const t=reachTo(faces,[x+dx,d+from,z+dz],[0,-1,0],from-high,from-low,-1)
    return t<0?otherwise:from-t
  }
  const cushion=down(0,.98,.06,.36,.72,.51)
  const arms=Math.min(down(.27,1.06,-.08,.56,.88,0),down(-.27,1.06,-.08,.56,.88,0))
  return {cushion,arms,back:reachTo(faces,[x,d+cushion+.44,z-.05],[0,0,1],.13,.50,.29)-.05,
    foot:Math.max(0,down(.11,.42,-.42,-.01,.27,0))}
}
// Tread phase, plane and half width of a ladder from its own vertices. Fold
// every height by the tread interval and find where they stack.
const pitch=.283
function surveyLadder(scene,[x,z]){
  const faces=around(scene,'ladders',[x-.28,spec.deck,z-.75],[x+.28,spec.levels.upper.deck+.9,z+.75]),bins=new Float64Array(56),points=[]
  for(const face of faces)for(const p of face)if(Math.abs(p.x-x)<.21)points.push(p)
  const fold=y=>{const t=y/pitch;return Math.floor(56*(t-Math.floor(t)))%56}
  for(const p of points)bins[fold(p.y)]++
  let best=0,at=0
  for(let i=0;i<56;i++){
    let sum=0
    for(let k=-4;k<=4;k++)sum+=bins[(i+k+56)%56]
    if(sum>best){best=sum;at=i}
  }
  const aft=z>70,plain={phase:(spec.deck+.28)%pitch,depth:.36,half:.19,yaw:aft?Math.PI:0}
  if(points.length<60||best<1.7*9*points.length/56)return plain
  let depth=0,half=0,n=0
  for(const p of points){
    const off=Math.abs((fold(p.y)-at+84)%56-28)
    if(off>4)continue
    depth+=p.z-z;half=Math.max(half,Math.abs(p.x-x));n++
  }
  depth/=n
  // Too close to the middle of the well to say which wall carries it.
  if(Math.abs(depth)<.14)return {...plain,phase:at*pitch/56}
  return {phase:at*pitch/56,depth:Math.min(.48,Math.max(.27,Math.abs(depth))),half:Math.min(.26,Math.max(.15,half)),yaw:depth<0?0:Math.PI}
}

// ------------------------------------------------------------------ Poses
// Nobody sits square for a whole watch. The knee and toe on the side of the
// free hand fall a little outward. Both feet keep their surveyed places.
function sit(f,at,free=1){
  const k=1/f.size,seat=at.cushion*k,hip=seat+.088,z=at.back*k-.150
  f.pelvis[0]=0;f.pelvis[1]=hip;f.pelvis[2]=z
  f.lean=-.05;f.spine=.05;f.chest=.07
  for(const side of [1,-1]){
    const a=f.arm[side],l=f.leg[side]
    l.ankle.set(.118*side,at.foot*k+.078,z-.40)
    const out=side===free?1:0
    l.toe.set((.13+.08*out)*side,0,-1);l.knee.set((.10+.05*out)*side,.55,-1)
    if(at.arms){
      a.wrist.set(.262*side*k,at.arms*k+.030,z-.250);a.along.set(-.14*side,-.06,-1);a.palm.set(0,-1,0);a.elbow.set(.35*side,-.6,.8)
    }else{
      a.wrist.set(.125*side,hip+.118,z-.235);a.along.set(-.28*side,-.24,-1);a.palm.set(0,-1,.14);a.elbow.set(.7*side,-.5,.7)
    }
    a.curl=.30;a.tip=.34;a.thumb=.25
  }
}
// On a tube floor with crossed ankles, working at the height of the panel.
function settle(f){
  f.pelvis[0]=0;f.pelvis[1]=.112;f.pelvis[2]=.10
  f.lean=.06;f.spine=.20;f.chest=.16;f.nod=.22
  for(const side of [1,-1]){
    const a=f.arm[side],l=f.leg[side]
    l.ankle.set(-.060*side,.064+.030*(side+1)/2,-.215-.055*side);l.toe.set(-.8*side,-.06,-.55);l.up.set(.55*side,.78,-.2);l.knee.set(side,.42,-.55)
    a.wrist.set(.150*side,.335,-.195);a.along.set(-.35*side,-.30,-1);a.palm.set(-.25*side,-1,0);a.elbow.set(.8*side,-.5,.4)
    a.curl=.55;a.tip=.60;a.thumb=.45
  }
}
// Three points of contact on a vertical ladder. Feet stay on real treads
// and hands on the stiles until their own turn to move. The eye follows the
// recorded climb, so the body never runs ahead of the interlock.
const cycle=(height,first,p,offset)=>(height-first)/(2*p)+offset
function climb(f,eye,ladder,up){
  const k=1/f.size,e=eye*k,p=pitch*k,first=ladder.phase*k,d=ladder.depth*k
  const swing=Math.sin(Math.PI*2*cycle(e,first,p,0))
  f.pelvis[0]=.016*swing;f.pelvis[1]=e-.722;f.pelvis[2]=.115
  f.twist=.045*swing;f.lean=.10;f.spine=.05;f.chest=.02;f.nod=up?-.24:.30
  for(const side of [1,-1]){
    const a=f.arm[side],l=f.leg[side],half=side>0?0:.5
    // Right foot and port hand change over together.
    let q=cycle(e-1.42,first,p,half),n=Math.floor(q),b=ease((q-n-.62)/.38),arc=Math.sin(Math.PI*b)
    l.ankle.set(.105*side,first+2*p*(n-half)+p+2*p*b+.026*k+.078+.030*arc,-d+.115+.085*arc)
    l.toe.set(.10*side,-.10*arc,-1);l.up.set(0,1,-.10*arc);l.knee.set(.42*side,.25,-1)
    q=cycle(e+.18,first,p,.5-half);n=Math.floor(q);b=ease((q-n-.62)/.38);arc=Math.sin(Math.PI*b)
    a.wrist.set((ladder.half*k+.020)*side,first+2*p*(n-.5+half)+2*p*b,-d+.078+.060*arc)
    a.along.set(-.22*side,.30,-1);a.palm.set(-side,0,-.1);a.elbow.set(.7*side,-.85,.45)
    a.curl=1.32-.75*arc;a.tip=1.10-.6*arc;a.thumb=.85-.4*arc;a.shrug=.028*b
  }
}

// Seats at the Relief bridge. Each belongs to the person who has reported
// ready there. An empty chair means the post is open.
const relief=[
  {seat:'battleHelm',key:'park',name:'PARK',post:'07',size:.965,tone:0xc69a78,hair:0x15110f},
  {seat:'battleDefence',key:'adeyemi',name:'ADEYEMI',post:'08',size:1.030,tone:0x5f3f2d,hair:0x0e0b0a}
].map(post=>({...post,eye:spec.seats.find(a=>a.id===post.seat).eye}))
const shutters=Array.from({length:10},(_,i)=>'privacy'+(i+1))

// Panel frames: right, up and outward from the face a worker stands at.
const panels=new Map()
{
  const targets=new Map(spec.access.map(a=>[a.id,a.target]))
  for(const {station,accessPoint:p} of spec.hull){
    const t=targets.get(station)
    if(!t)continue
    const out=new T.Vector3(Math.sign(t[0]-p[0]),0,Math.sign(t[2]-p[2])).normalize(),up=new T.Vector3(0,1,0)
    if(out.lengthSq())panels.set(station,new T.Matrix4().makeBasis(new T.Vector3().crossVectors(up,out),up,out).setPosition(...p))
  }
}

export function mountCrew(scene,s){
  const cable=new T.Mesh(new T.CylinderGeometry(.006,.006,1,10),new T.MeshStandardMaterial({color:0xdcdcd8,metalness:.62,roughness:.39}))
  const parcel=new T.Group(),material=kitMaterial(scene),crate=repairCase()
  scene.add(cable,parcel)
  // Hard case in vertical travel orientation. Outer envelope .59 × .418 × .82 m.
  // One draw, with its bridle, latches and stores mark.
  parcel.add(new T.Mesh(crate,material))
  const lamps=new T.Group(),geometry=new T.SphereGeometry(.012,8,6)
  const glow=new T.MeshBasicMaterial({color:0xffb030})
  for(let n=1;n<=10;n++){
    const light=new T.Mesh(geometry,glow)
    if(n<=6)light.position.set(n<=3?-6.439:6.439,spec.deck+.709+.864*((n-1)%3),35.42)
    else light.position.set(n<=8?-7.57:7.57,spec.levels.upper.deck+.75+.945*((n-7)%2),40.922)
    lamps.add(light)
  }
  scene.add(lamps)
  // After unloading, the same case stands at the foot of the fall until it
  // is received at the bench.
  const landed=new T.Mesh(crate,material)
  landed.position.set(1.8,spec.deck+.82,37.96)
  landed.visible=false
  const tags=new T.Mesh(new T.BufferGeometry(),material)
  tags.visible=false
  const boots=new T.InstancedMesh(stowedBoots(),material,shutters.length+1)
  boots.count=0;boots.visible=false;boots.frustumCulled=false
  for(const mesh of [landed,tags,boots]){mesh.receiveShadow=true;mesh.raycast=()=>{};scene.add(mesh)}

  const rand=sequence(2203),chance=()=>.5+.5*rand()
  const watch=relief.map(()=>null),workers={ladder:null,tube:null},ladders=[]
  let workwear,clock=0,phase='',held,stamp=-1,stowed=-1,fitted=false
  const sway={x:0,z:0,vx:0,vz:0}
  // Where the observer was last seen inside a low tube. If the view leaves,
  // that is where the party still is.
  const tube={known:false,x:0,y:0,z:0,heading:0}

  function add(geometry,size){
    const figure=new Figure(geometry,material,size)
    scene.add(figure.mesh)
    return figure
  }
  const clear=(x,z,r)=>s.mode!=='walk'||Math.hypot(s.position[0]-x,s.position[2]-z)>r

  // A turn of the head or a hand to the headset follows something that
  // happened. Between times the watch reads the displays and breathes.
  function keeper(i,dt,now,room){
    const post=relief[i],x=post.eye[0],z=post.eye[2]
    // The chair belongs to the observer as soon as the observer takes it.
    const show=room&&!!s.watch?.[post.key]&&s.zone==='deck'&&s.seat?.id!==post.seat&&
      Math.abs(s.position[0]-x)<9&&Math.abs(s.position[2]-z)<5&&clear(x,z,.5)
    let w=watch[i]
    if(!show){if(w)w.figure.mesh.visible=false;return false}
    if(!w){
      // Fit one person per frame, so a full watch does not arrive as a stall.
      if(fitted)return true
      fitted=true
      const figure=add(person(post),post.size)
      figure.mesh.position.set(x,spec.deck,z)
      // Park keeps the right hand for the headset, so the left is free.
      const seat=surveySeat(scene,post.eye),free=i?1:-1
      sit(figure,seat,free)
      const copy=a=>({wrist:a.wrist.clone(),along:a.along.clone(),palm:a.palm.clone(),elbow:a.elbow.clone()})
      // Where the seat has arm pads, the free hand may leave its pad and lie
      // on the thigh, in the place a seat without pads gives both hands.
      const thigh=seat.arms?{wrist:new T.Vector3(.125*free,figure.pelvis[1]+.118,figure.pelvis[2]-.235),along:new T.Vector3(-.28*free,-.24,-1),
        palm:new T.Vector3(0,-1,.14),elbow:new T.Vector3(.7*free,-.5,.7)}:null
      w=watch[i]={figure,look:0,nod:.15,aim:0,drop:.15,wait:2+3*chance(),raise:0,hold:0,aux:null,alarm:null,door:1,
        rest:copy(figure.arm[1]),ear:new T.Vector3(),free,pad:copy(figure.arm[free]),thigh,lap:0,rests:0,bend:0,read:0,roll:0,idle:5+8*chance(),near:true}
    }
    const f=w.figure
    f.mesh.visible=true
    const aux=s.os.bridge?.record?.AUX||'',alarm=s.watch.alarm||0,door=s.pose.alcoveP||0
    // Park answers the auxiliary net. Both look up at a general alarm.
    if(w.aux!==null&&aux!==w.aux&&post.key==='park'){w.hold=3.4;rustle(x,z)}
    if(w.alarm!==null&&alarm!==w.alarm){w.aim=i?.42:-.42;w.drop=.02;w.wait=2.6}
    // Someone at the port landing: a look over the right shoulder.
    if(door>.35&&w.door<=.35){w.aim=-1.02;w.drop=.04;w.wait=1.7;rustle(x,z)}
    w.aux=aux;w.alarm=alarm;w.door=door
    w.wait-=dt
    if(w.wait<=0){
      w.aim=[0,.34,-.34,.12][Math.floor(chance()*3.999)]
      w.drop=.12+.10*chance()
      w.wait=3.5+6*chance()
    }
    w.hold=Math.max(0,w.hold-dt)
    // Someone walking up beside the seat gets a look, once.
    const dx=s.position[0]-x,dz=s.position[2]-z,near=s.mode==='walk'&&Math.hypot(dx,dz)<2.6
    if(near&&!w.near){
      const to=Math.atan2(-dx,-dz)
      if(Math.abs(to)<1.3){w.aim=.9*to;w.drop=.03;w.wait=1.6+chance();rustle(x,z)}
    }
    w.near=near
    // One piece of idle business at a time: lean in to read a display, move
    // the free hand between its arm pad and the thigh, or ease the shoulders.
    w.idle-=dt
    if(w.idle<=0&&w.hold<=0){
      const pick=Math.floor(chance()*64)%3
      if(pick===1&&w.thigh)w.rests=1-w.rests
      else if(pick===2)w.roll=1.6
      else w.read=2.4+2.2*chance()
      w.idle=7+9*chance()
    }
    w.read=Math.max(0,w.read-dt);w.roll=Math.max(0,w.roll-dt)
    const quick=1-Math.exp(-dt*5.2)
    w.look+=(w.aim-w.look)*quick;w.nod+=(w.drop-w.nod)*quick
    w.raise+=((w.hold>0?1:0)-w.raise)*(1-Math.exp(-dt*3.4))
    w.bend+=((w.read>0?1:0)-w.bend)*(1-Math.exp(-dt*1.9));w.lap+=(w.rests-w.lap)*(1-Math.exp(-dt*2.1))
    const breath=Math.sin(now*1.53+i*2.1),lean=ease(w.bend),open=w.roll>0?Math.sin(Math.PI*w.roll/1.6)**2:0
    f.look=w.look*.86;f.turn=w.look*.14;f.nod=w.nod-.05*lean-.04*open
    // The hips stay in the seat. The back leaves the rest and comes home.
    f.lean=-.05+.085*lean;f.spine=.05+.045*lean-.003*breath
    f.chest=.07+.006*breath-.025*open
    f.arm[1].shrug=.0032*breath+.030*w.raise+.012*open;f.arm[-1].shrug=.0032*breath+.012*open
    if(w.thigh){
      // The hand lifts clear of the pad, crosses and settles. The elbow follows.
      const h=f.arm[w.free],u=ease(w.lap)
      h.wrist.copy(w.pad.wrist).lerp(w.thigh.wrist,u);h.wrist.y+=.045*Math.sin(Math.PI*u)
      h.along.copy(w.pad.along).lerp(w.thigh.along,u);h.palm.copy(w.pad.palm).lerp(w.thigh.palm,u);h.elbow.copy(w.pad.elbow).lerp(w.thigh.elbow,u)
      h.curl=.30+.14*u
    }
    const a=f.arm[1],t=ease(w.raise)
    if(t>0){
      // Fingers on the cup. The elbow leads and the wrist slows last.
      f.pose()
      f.follow(parts.HEAD,w.ear.set(.132,1.500,-.034))
      a.wrist.copy(w.rest.wrist).lerp(w.ear,t);a.wrist.z-=.11*Math.sin(Math.PI*t)
      a.along.copy(w.rest.along).lerp(w.ear.set(-.13,1,.22),t)
      a.palm.copy(w.rest.palm).lerp(w.ear.set(-1,0,0),t)
      a.elbow.copy(w.rest.elbow).lerp(w.ear.set(.85,-.6,-.25),t)
    }
    f.pose()
    return Math.abs(w.aim-w.look)>.02||Math.abs((w.hold>0?1:0)-w.raise)>.02||
      Math.abs((w.read>0?1:0)-w.bend)>.02||Math.abs(w.rests-w.lap)>.02||w.roll>0
  }
  function rustle(x,z){cue('cloth',.16,x,spec.deck+1,z)}

  // The party left on a ladder when the view changed. Mother still counts
  // this person, so the ladder is never shown empty.
  function ladder(show){
    const c=s.climbing
    let f=workers.ladder
    if(!show||!c?.detached||!Array.isArray(c.at)||!clear(c.at[0],c.at[2],.55)){if(f)f.mesh.visible=false;return false}
    f=workers.ladder??=add(workwear??=person({role:'work',tone:0xa8745a}),.989)
    const slot=c.slot in spec.ladders?c.slot:0,at=ladders[slot]??=surveyLadder(scene,spec.ladders[slot])
    f.mesh.visible=true
    // Heights stay in ship coordinates here. Carry the culling bound along.
    f.mesh.position.set(c.at[0],0,c.at[2]);f.mesh.rotation.y=at.yaw
    f.mesh.boundingSphere.center.y=c.at[1]/f.size-.75
    climb(f,c.at[1],at,(c.to==='upper'||c.to==='service'&&c.from==='deck')===(c.dir??1)>=0)
    // Held on the treads, the worker still breathes. Nothing lets go.
    if(c.paused){
      const breath=Math.sin(performance.now()*.0015)
      f.chest+=.006*breath;f.arm[1].shrug+=.003*breath;f.arm[-1].shrug+=.003*breath
    }
    f.pose()
    return !c.paused
  }
  function confined(show,now){
    const p=s.passage?.party
    if(p&&!p.detached&&s.mode==='walk'&&s.zone==='service'&&s.crouched&&!s.climbing){
      [tube.x,tube.y,tube.z]=s.position;tube.heading=s.heading||0;tube.known=true
    }else if(!p)tube.known=false
    let f=workers.tube
    if(!show||!p?.detached||!tube.known||!clear(tube.x,tube.z,.85)){if(f)f.mesh.visible=false;return}
    if(!f){f=workers.tube=add(workwear??=person({role:'work',tone:0xa8745a}),.989);settle(f)}
    // The recorded eye is 650 mm above the grating in every low tube.
    f.mesh.visible=true
    f.mesh.position.set(tube.x,tube.y-.65,tube.z);f.mesh.rotation.y=-tube.heading*Math.PI/180
    // The right hand turns a fastener at the panel while the left steadies.
    // The work stops now and then, and a visitor a few metres off gets a look.
    const breath=Math.sin(now*1.47),work=1-spell(now,13,5,3.6),twist=Math.sin(now*3.1)*work,tool=f.arm[1]
    tool.wrist.set(.150+.006*twist,.335+.004*Math.cos(now*3.1)*work,-.195);tool.palm.set(-.25+.5*twist,-1,0)
    // Bearing of the visitor in the worker's own axes, to port of the bow.
    const spin=f.mesh.rotation.y,dx=s.position[0]-tube.x,dz=s.position[2]-tube.z
    const to=Math.atan2(dz*Math.sin(spin)-dx*Math.cos(spin),-dx*Math.sin(spin)-dz*Math.cos(spin))
    const see=s.mode==='walk'&&Math.hypot(dx,dz)<4&&Math.abs(to)<1.2?spell(now,11,3,2.8,.7):0
    f.chest=.16+.007*breath
    f.look=(.16*Math.sin(now*.23)+.07*Math.sin(now*.61))*(1-see)+.8*to*see
    f.nod=(.22-.08*(1-work))*(1-see)+.04*see
    f.arm[1].shrug=f.arm[-1].shrug=.003*breath
    f.pose()
  }

  // Rebuild the tags only when a tag, a request or a test link changes.
  function isolation(show){
    const m=s.os.service
    tags.visible=!!(show&&m?.held?.length)
    if(!tags.visible)return
    let sum=m.serial*977+m.held.length
    for(const id of m.held){const t=m.tags[id];if(t)sum=(sum*31+(t.requested?1:0)+(t.stroke>0?2:0))%1e9}
    if(held===m.held&&sum===stamp)return
    held=m.held;stamp=sum
    const list=[]
    for(const id of m.held){
      const t=m.tags[id],matrix=panels.get(id)
      if(t&&matrix)list.push({matrix,number:t.number,requested:t.requested,out:t.stroke>0})
    }
    tags.geometry.dispose()
    tags.geometry=list.length?workTags(list):new T.BufferGeometry()
    tags.visible=!!list.length
  }

  // Boots at a closed berth, and in the bay of a suit that is out.
  const spot=new T.Matrix4(),turn=new T.Matrix4(),box=new T.Box3()
  let bay=null,bayFor=0
  function footwear(show){
    const suit=s.eva?.suit||0
    boots.visible=show&&s.zone!=='service'
    if(!boots.visible)return
    let mask=suit<<shutters.length
    for(let n=1;n<=shutters.length;n++){
      const g=s.gateIndex?.[shutters[n-1]]
      if(n===6&&s.watch?.casualty||n===8&&s.watch?.park||n===9&&s.watch?.adeyemi)continue
      if(g?.open&&g.progress>.5)mask|=1<<(n-1)
    }
    if(mask===stowed)return
    stowed=mask
    let count=0
    for(let n=1;n<=6;n++)if(mask>>(n-1)&1){
      const side=n<=3?-1:1
      // Toes under the bunk, heels clear of the aisle.
      boots.setMatrixAt(count++,spot.makeRotationY(-side*Math.PI/2).setPosition(6.215*side,spec.deck,36.55+.36*((n-1)%3)))
    }
    // D3 racks run across the ship. Keep the pairs between the ladder
    // stiles and wash screen, facing forward under the sill.
    for(let n=7;n<=10;n++)if(mask>>(n-1)&1){
      const x=(n<9?-1:1)*(n%2?6.416:6.769)
      boots.setMatrixAt(count++,spot.makeTranslation(x,spec.levels.upper.deck,41.865))
    }
    if(suit){
      if(bayFor!==suit){
        bayFor=suit;bay=null
        for(const root of scene.children)for(const part of root.children)if(Number(spec.groups[part.name]?.suit)===suit)bay=part
      }
      if(bay){
        bay.updateWorldMatrix(true,true);box.setFromObject(bay)
        const face=suit<=6?-Math.PI/2:Math.PI
        turn.makeRotationY(face).setPosition((box.min.x+box.max.x)/2,box.min.y,(box.min.z+box.max.z)/2)
        boots.setMatrixAt(count++,turn)
      }
    }
    boots.count=count
    boots.instanceMatrix.needsUpdate=true
  }

  let testCase,carrier
  function prop(name,geometry){
    const mesh=new T.Mesh(geometry,material)
    mesh.name=name;mesh.receiveShadow=true;mesh.raycast=()=>{}
    scene.add(mesh)
    return mesh
  }
  function drills(inside){
    const id=s.passage?.caseAt
    const leaf=id==='liftIn'||id==='liftAft'?s.gateIndex[id]:null
    if(inside&&s.zone==='deck'&&leaf?.open&&leaf.progress===1){
      // Test only with the door fully open. Stand on the two 13 mm rails
      // to starboard, leaving the port side of the threshold passable.
      testCase??=prop('Lift test case',repairCase(true))
      testCase.position.set(leaf.rect[2]-.239,spec.deck+.833,(leaf.rect[1]+leaf.rect[3])/2)
      testCase.rotation.y=Math.PI/2
      testCase.visible=true
    }else if(testCase)testCase.visible=false
    // The runner's transit state has no fixed point on a deck. Only the
    // final two boxes remain on the table when the runner leaves.
    if(inside&&s.zone==='upper'&&s.os.crew.meal?.deck==='mess'){
      carrier??=prop('Mess carrier',mealCarrier())
      carrier.position.set(-6.302,spec.levels.upper.deck+.819,38.32)
      carrier.visible=true
    }else if(carrier)carrier.visible=false
  }

  // The fall stops and starts with its brake. The load swings a few
  // millimetres on the cable and damps out, always inside the plug opening.
  function pendulum(dt,length,stage){
    if(stage!==phase){
      phase=stage
      sway.vx+=stage==='Lowering'?-.020:.012;sway.vz+=.007
    }
    const w2=9.81/(length+.45),damp=Math.exp(-.34*dt)
    for(let left=dt;left>0;left-=.02){
      const h=Math.min(.02,left)
      sway.vx-=w2*sway.x*h;sway.vz-=w2*sway.z*h
      sway.x+=sway.vx*h;sway.z+=sway.vz*h
    }
    sway.vx*=damp;sway.vz*=damp
    sway.x=Math.max(-.014,Math.min(.014,sway.x));sway.z=Math.max(-.014,Math.min(.014,sway.z))
  }

  function update(inside,cut){
    const now=performance.now()/1000,dt=Math.min(.1,Math.max(0,now-clock))
    clock=now
    const {cargo,privacy,d8}=s.os.crew
    const visible=inside||cut&&s.id!=='exploded'&&!s.view.network&&(!s.view.only||s.view.only.includes('upper'))
    cable.visible=!!visible&&s.pose.cargoHoist!==undefined
    const bench=inside&&s.zone==='deck'&&d8.location==='D1 bench'
    parcel.visible=bench||cable.visible&&cargo.load
    if(bench){
      parcel.position.set(3.149,-1.148,63.445)
      parcel.rotation.set(0,Math.PI/2,0)
    }
    if(cable.visible){
      const [x,y,z]=fallPosition(s.pose.cargoHoist)
      const length=3.485-(y+.089)
      cable.scale.y=length
      cable.position.set(x,3.485-length*.5,z)
      if(cargo.load){
        parcel.position.set(x,y,z)
        pendulum(dt,length,cargo.phase)
        parcel.rotation.set(sway.z,0,sway.x)
      }
    }
    landed.visible=inside&&s.zone==='deck'&&d8.location==='D1 landing'&&!cargo.load&&clear(1.8,37.96,.78)
    lamps.visible=inside&&!!(privacy.active||s.watch?.casualty)
    if(lamps.visible)lamps.children.forEach((lamp,i)=>{lamp.visible=!!berthFeed(s,i+1).priority})

    const room=inside&&!s.ghost
    let moving=fitted=false
    for(let i=0;i<relief.length;i++)if(room||watch[i])moving=keeper(i,room?dt:0,now,room)||moving
    // The access plan shows where a worker still is. That is its purpose.
    const plan=cut&&s.id!=='exploded'&&!!s.view.network
    moving=ladder(inside||plan)||moving
    confined(inside&&s.zone==='service'||plan,now)
    isolation(inside&&s.zone==='service')
    footwear(inside)
    drills(inside)
    update.moving=moving
  }
  // True while a visible person is part way through a movement. A renderer
  // that reuses still frames can read this and draw the motion in full.
  update.moving=false
  return update
}
