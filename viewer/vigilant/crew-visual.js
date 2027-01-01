import * as T from 'three'
import spec from './ship.json' with {type:'json'}
import {berthFeed,replacementSerial} from './crew.js'

const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
// The same separate stages and easing as the two exported hoist groups.
export function fallPosition(progress){
  return [2.48-.68*ease(progress/.2),3.31-5*ease((progress-.2)/.8),37.96]
}

export function bunkHit({x,y,z},tags){
  if(tags.system==='upper'){
    const dx=x-Math.sign(x)*7.57,dy=y-spec.levels.upper.deck-.711
    const i=Math.round(dy/.945)
    if((i===0||i===1)&&Math.abs(dy-i*.945)<.046&&Math.abs(z-40.931)<.027&&Math.abs(Math.abs(dx)-.125)<.046)
      return 'privacy:'+(dx<0?'call':'clear')+(7+(x>0?2:0)+i)
  }
  if(tags.system==='hotel'||tags.system==='deck'){
    const h=y-spec.deck,u=x-Math.sign(x)*5.921
    if(Math.abs(z-35.407)<.018){
      const row=Math.round((1.695-h)/.206)
      if(row>=0&&row<3&&Math.abs(1.695-h-.206*row)<.06&&Math.abs(u-.245)<.098)
        return 'privacy:call'+(row+(x>0?4:1))
      const key=Math.round(u/.243)
      if(Math.abs(key)<=1&&Math.abs(u-.243*key)<.111&&Math.abs(h-1.052)<.064)
        return 'privacy:'+['fire','breach','acute'][key+1]+(x>0?'S':'P')
    }
    const dy=h-.604,i=Math.round(dy/.864)
    if(i>=0&&i<3&&Math.abs(dy-i*.864)<.14&&Math.abs(Math.abs(x)-7.402)<.024&&Math.abs(z-36.251)<.28)
      return 'privacy:call'+(i+1+(x>0?3:0))
  }
  return ''
}

export function mountCrew(scene,s){
  const cable=new T.Mesh(new T.CylinderGeometry(.006,.006,1,10),new T.MeshStandardMaterial({color:0xdcdcd8,metalness:.62,roughness:.39}))
  const parcel=new T.Group()
  scene.add(cable,parcel)
  // Hard case in vertical travel orientation. Outer envelope .59 × .418 × .82 m.
  const box=(x,y,z,w,h,d,color)=>{
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color,roughness:.51,metalness:.24}))
    mesh.position.set(x,y,z)
    parcel.add(mesh)
  }
  box(0,-.447,0,.568,.702,.41,0x556267)
  for(const y of [-.1,-.79])box(0,y,0,.59,.06,.418,0x384550)
  for(const x of [-.19,.19]){
    box(x,-.445,0,.041,.65,.414,0xe6ad42)
    box(x,-.057,0,.045,.047,.067,0x343e46)
  }
  box(0,-.021,0,.421,.039,.052,0x8e9fa5)
  // The forward and aft faces each carry two contrasting closure latches.
  for(const z of [-.204,.204])for(const x of [-.19,.19])box(x,-.17,z,.061,.073,.01,0xb1bbc0)
  // The D1 handover leaves the marked case under the workshop spanners.
  if(typeof document!=='undefined'){
    const label=document.createElement('canvas')
    label.width=256;label.height=128
    const ctx=label.getContext('2d')
    ctx.fillStyle='#f6c558';ctx.fillRect(0,0,256,128)
    ctx.fillStyle='#102034';ctx.font='bold 62px monospace';ctx.textAlign='center'
    ctx.fillText(replacementSerial,128,72)
    ctx.font='bold 25px monospace';ctx.fillText('D1   /   REPAIR',128,106)
    const map=new T.CanvasTexture(label)
    map.colorSpace=T.SRGBColorSpace
    for(const sign of [-1,1]){
      const plate=new T.Mesh(new T.PlaneGeometry(.256,.128),new T.MeshBasicMaterial({map}))
      plate.position.set(0,-.36,sign*.206)
      if(sign<0)plate.rotation.y=Math.PI
      parcel.add(plate)
    }
  }
  const lamps=new T.Group(),geometry=new T.SphereGeometry(.012,8,6)
  const material=new T.MeshBasicMaterial({color:0xffb030})
  for(let n=1;n<=10;n++){
    const light=new T.Mesh(geometry,material)
    if(n<=6)light.position.set(n<=3?-6.439:6.439,spec.deck+.709+.864*((n-1)%3),35.42)
    else light.position.set(n<=8?-7.57:7.57,spec.levels.upper.deck+.75+.945*((n-7)%2),40.922)
    lamps.add(light)
  }
  scene.add(lamps)
  return (inside,cut)=>{
    const {cargo,privacy,d8}=s.os.crew
    const visible=inside||cut&&s.id!=='exploded'&&!s.view.network&&(!s.view.only||s.view.only.includes('upper'))
    cable.visible=!!visible&&s.pose.cargoHoist!==undefined
    const bench=inside&&s.zone==='deck'&&d8.location==='D1 bench'
    parcel.visible=bench||cable.visible&&cargo.load
    if(bench){
      parcel.position.set(3.149,-1.148,63.445)
      parcel.rotation.y=Math.PI/2
    }
    if(cable.visible){
      const [x,y,z]=fallPosition(s.pose.cargoHoist)
      const length=3.485-(y+.089)
      cable.scale.y=length
      cable.position.set(x,3.485-length*.5,z)
      if(cargo.load)parcel.position.set(x,y,z)
    }
    lamps.visible=inside&&!!(privacy.active||s.watch?.casualty)
    if(lamps.visible)lamps.children.forEach((lamp,i)=>{lamp.visible=!!berthFeed(s,i+1).priority})
  }
}
