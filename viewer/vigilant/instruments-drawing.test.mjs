import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BufferGeometry,Float32BufferAttribute,SRGBColorSpace} from 'three'
import {instrument,plateUV,situation} from './instruments.js'
import {places} from './locations.js'
import {reliefRows,reliefHit} from './relief.js'
import {gaugeAtlas,ink} from './dial-art.js'
import {project} from './endurance.js'
import {systems} from './systems.js'
import {readOrder} from './orders.js'
import {createSCS} from './scs.js'

// Record drawing commands without rendering or requiring installed fonts.
// All geometric checks below use authored paths and coordinates, never
// glyph widths from this approximate measureText fixture.
function record(fn){
  const texts=[],boxes=[],paths=[],transforms=[]
  let points=[]
  const ctx=new Proxy({
    setTransform(...args){transforms.push(args)},
    measureText(text){return {width:String(text).length*Number(this.font.match(/([\d.]+)px/)[1])*.55}},
    fillText(text,x,y){texts.push([String(text),x,y])},
    fillRect(x,y,w,h){boxes.push([x,y,w,h,this.fillStyle])},
    beginPath(){points=[]},
    lineTo(x,y){points.push([x,y])},
    stroke(){paths.push([this.strokeStyle,points,'stroke'])},
    fill(){paths.push([this.fillStyle,points,'fill'])}
  },{get:(o,k)=>o[k]??(()=>{})})
  const old=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  try{
    fn({texts,boxes,paths,transforms,clear(){texts.length=boxes.length=paths.length=transforms.length=0}})
  }finally{
    if(old===undefined)delete globalThis.document
    else globalThis.document=old
  }
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,a+' differs from '+b)

test('indexed repeaters preserve the complete desk image and add equal inactive margins on either side',()=>{
  // Six desk vertices make a split strip. Each repeater is a separate quad.
  const g=new BufferGeometry()
  const desk=[0,0,3.268,0,3.268,1,0,1,1.634,0,1.634,1]
  const flat=w=>[0,0,w,0,w,1,0,1]
  const vertices=(xy,z)=>xy.flatMap((x,i)=>i%2?[]:[x,xy[i+1],z])
  g.setAttribute('position',new Float32BufferAttribute([
    ...vertices(desk,0),...vertices(flat(2.89),2),...vertices(flat(4),4)
  ],3))
  g.setIndex([0,4,5,0,5,3,4,1,2,4,2,5,6,7,8,6,8,9,10,11,12,10,12,13])
  const uv=[0,1,1,1,1,0,0,0],strip=[...uv,.5,1,.5,0]
  g.setAttribute('uv',new Float32BufferAttribute([...strip,...uv,...uv],2))
  const result=plateUV(g,'panel/captain')
  assert.deepEqual([...result.slice(0,12)],strip)
  for(const [offset,axis,ratio] of [[12,1,3.268/2.89],[20,0,4/3.268]]){
    for(let i=0;i<uv.length;i++)
      near(result[offset+i],i%2===axis?.5+(uv[i]-.5)*ratio:uv[i])
  }
  assert.deepEqual([...g.attributes.uv.array],[...strip,...uv,...uv])
  g.dispose()
})

test('all 19 Relief labels and painted key edges address their matching controls',()=>{
  record(({texts,paths,clear})=>{
    const state={order:readOrder(),pose:{},environment:'earth',mode:'orbit',eva:{phase:'idle',pressure:101}}
    systems(state).configure('earth')
    createSCS(state,[])
    let count=0
    for(const [id,row] of Object.entries(reliefRows)){
      clear()
      const tex=instrument(id,'relief',state)
      const panel={system:'relief',screen:'panel/'+id}
      const width=id==='RELIEF HELM'?1110:1350
      const keys=paths.filter(([,p])=>p.length===5&&p[0][1]===429&&p[2][1]===485)
      const frames=keys.filter(([,p,mode])=>mode==='stroke')
      assert.deepEqual(keys.filter(([,p,mode])=>mode==='fill').map(row=>row[1]),frames.map(row=>row[1]))
      assert.equal(frames.length,row.length)
      row.forEach(([action,label],i)=>{
        const [x1,y1]=frames[i][1][0],[x2,y2]=frames[i][1][2]
        const x=(x1+x2)/2
        assert.ok(texts.some(([s,u,v])=>s===label&&u===x&&v===458))
        for(const u of [x1,x,x2])for(const v of [y1,458,y2])
          assert.equal(reliefHit(panel,{x:u/width,y:v/500}),'relief:'+action)
        assert.equal(reliefHit(panel,{x:x/width,y:425/500}),undefined)
        count++
      })
      tex.dispose()
    }
    assert.equal(count,19)
  })
})

test('location art labels each scenario and separates partial travel from full contact',()=>{
  record(({texts,clear})=>{
    assert.equal(places.length,11)
    const studies=[
      ['berth',{gear:.999},'Touchdown','Gear 99%'],
      ['berth',{gear:1},'Landed','On landing gear'],
      ['dock',{station:0},'Approach','Collar unmated · lock sealed'],
      ['dock',{station:.999},'Capture','Collar 99% · lock sealed'],
      ['dock',{station:1,dock:.4},'Docked','Collar mated · lock 40%'],
      ['jovian',{scoops:.43},'Coast','Scenario lift · scoops 43%'],
      ['warp',{},'Warp transit','Thrust inhibited']
    ]
    for(const [environment,pose,mode,support] of studies){
      const place=places.find(t=>t.id===environment).title
      assert.deepEqual(situation({environment,pose}),{place,mode,support})
    }
    const input={environment:'jovian',pose:{scoops:1},os:{processor:true,processed:1234.9}}
    assert.equal(situation(input).support,'Processed 1,234 kg')
    assert.equal(situation(input).mode,'Collecting')
    for(const [key,system] of [['captain','deck'],['pilot','deck'],['navigation','deck'],
      ['RELIEF HELM','relief'],['navigation','relief']]){
      const tex=instrument(key,system,{environment:'dock'})
      for(const {id,title} of places){
        clear()
        const state={environment:id}
        tex.updateWatch(state)
        const labels=texts.map(t=>t[0]),i=labels.indexOf('LOCATION')
        const {mode,support}=situation(state)
        assert.ok(i>=0,key+' '+id)
        assert.deepEqual(labels.slice(i,i+5),['LOCATION','SCENARIO',title,mode.toUpperCase(),support])
      }
      tex.dispose()
    }
  })
})

test('Relief study displays the projected shift in MN alongside return tonnes, separately from delivered thrust',()=>{
  record(({texts,clear})=>{
    for(const posture of ['intercept','patrol']){
      clear()
      const order={...readOrder(),posture,load:'full',heat:90,outage:true}
      const {shiftMN,left}=project(order)
      assert.equal(shiftMN>0,posture==='intercept')
      const tex=instrument('RELIEF HELM','relief',{order})
      const labels=texts.map(row=>row[0])
      assert.ok(labels.some(s=>s.includes('PLAN')&&s.includes('SHIFT THRUST')))
      assert.ok(!labels.includes('DELIVERED'))
      const prop=labels.indexOf('PROPELLANT')
      assert.ok(prop>=0)
      assert.deepEqual(labels.slice(prop+1,prop+3),[left.toFixed(1),'t'])
      const target=shiftMN.toFixed(1)
      const i=labels.indexOf('Planning study · no live plant')
      assert.ok(i>=0)
      assert.deepEqual(labels.slice(i+1,i+4),['SHIFT THRUST',target,'MN'],'Missing study value '+target+' MN')
      assert.deepEqual(texts.slice(i+1,i+3),[['SHIFT THRUST',30,290],[target,30,338]])
      tex.dispose()
    }
  })
})

test('Captain, pilot and Relief separate request, delivered acceleration and MN through derating and shutdown',()=>{
  record(({texts,boxes,paths,clear})=>{
    const state={order:readOrder(),pose:{},environment:'earth',mode:'orbit',eva:{phase:'idle',pressure:101}}
    systems(state).configure('earth')
    const {command}=createSCS(state,[])
    const set=id=>assert.equal(command(id),'',id)
    const panes=[['captain','deck'],['pilot','deck'],['RELIEF HELM','relief']]
      .map(([key,system])=>[instrument(key,system,state),system==='relief'])
    function check(mode,limited){
      const d=state.os.drive
      for(const [tex,small] of panes){
        clear()
        tex.updateWatch(state)
        const labels=texts.map(row=>row[0])
        const i=labels.indexOf('SET')
        assert.ok(i>=0,tex.name)
        assert.deepEqual(labels.slice(i,i+7),['SET','DELIVERED',mode,d.g.toFixed(2),'g',d.thrust.toFixed(1),'MN'])
        assert.equal(labels.includes('LIMITED'),limited)
        assert.ok(!labels.some(s=>s.includes('SHIFT THRUST')))
        const x=small?40:44,w=small?294:460
        const solid=boxes.filter(([u,v,,height,c])=>u===x&&v===374&&height===12&&[ink.warn,ink.live].includes(c))
        assert.equal(solid.length,Number(d.g>0))
        if(d.g>0){
          near(solid[0][2],w*(3+(+d.g.toFixed(2)-5)/5)/4)
          assert.equal(solid[0][4],limited?ink.warn:ink.live)
        }
        const requested=paths.filter(([c,p])=>c===ink.ivory&&p[0]?.[1]===356)
        assert.equal(requested.length,Number(d.run))
        if(d.run)assert.deepEqual(requested[0][1][2],[x+(d.setting?w:0),370])
        const version=tex.version
        tex.updateWatch(state)
        assert.equal(tex.version,version)
      }
    }
    set('thrust:10')
    check('10 g',false)
    set('plant:FP');set('plant:FS')
    assert.equal(state.os.drive.g.toFixed(2),'7.17')
    check('10 g',true)
    set('engine');check('OFF',false)
    set('engine');check('COAST',false)
    for(const [tex] of panes)tex.dispose()
  })
})

test('all 101 gauge cells pair the correct needle angle with the printed number at either density',()=>{
  const original=globalThis.matchMedia
  try{
    for(const density of [1.5,2])record(({texts,paths,transforms})=>{
      globalThis.matchMedia=q=>({matches:q==='(pointer: coarse)'&&density===1.5})
      const texture=gaugeAtlas()
      assert.deepEqual([texture.image.width,texture.image.height],[704*density,704*density])
      assert.equal(texture.colorSpace,SRGBColorSpace)
      assert.deepEqual(transforms,[[density,0,0,density,0,0]])
      const needles=paths.filter(([c,p])=>c===ink.white&&p.length===3)
      assert.equal(needles.length,101)
      for(let n=0;n<=100;n++){
        const x=32+64*(n%11),y=32+64*Math.floor(n/11)
        const angle=(n-50)*2.12/50
        const [u,v]=needles[n][1][0]
        near(u,x+24.6*Math.sin(angle));near(v,y-24.6*Math.cos(angle))
        const cell=texts.slice(n*5,n*5+5)
        assert.deepEqual(cell.slice(0,3).map(t=>t[0]),['0','50','100'])
        assert.deepEqual(cell.slice(3),[[String(n),x,y+16.6],['% FS',x,y+25]])
      }
      assert.deepEqual(texts.slice(505).map(t=>t[0]),['GRAPHITE','WATER','LINKED'])
      texture.dispose()
    })
  }finally{
    if(original===undefined)delete globalThis.matchMedia
    else globalThis.matchMedia=original
  }
})
