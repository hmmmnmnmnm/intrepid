// Fixture IDs are stable across views. Dimensions below are export metres,
// measured from the sole of each deck. The small fittings share merged meshes.
import {drawAppliance} from './appliance-art.js'
import {supplied,treating} from './water.js'
import * as T from 'three'
import spec from './ship.json' with {type:'json'}

const main=spec.deck,upper=spec.levels.upper.deck
const wash=[[-4.703,'P'],[4.703,'S']]
export const fixtures=[
 ...wash.flatMap(([,side])=>[
   ['toilet','Vacuum toilet'],['tap','Basin tap'],['shower','Shower']
 ].map(([kind,label])=>({id:kind+side,room:'01-'+side+'04',view:side==='P'?'wash':'washS',kind,label}))),
 {id:'tapG',room:'01-P05',view:'galley',kind:'tap',label:'Drinking water'},
 {id:'ovenG',room:'01-P05',view:'galley',kind:'oven',label:'Microwave'},
 {id:'washer',room:'01-P05',view:'galley',kind:'washer',label:'Dishwasher'},
 {id:'tea',room:'03-P01',view:'pantry',kind:'tea',label:'Tea dispenser'},
 {id:'ovenA',room:'03-P01',view:'pantry',kind:'oven',label:'Microwave A'},
 {id:'ovenB',room:'03-P01',view:'pantry',kind:'oven',label:'Microwave B'},
 {id:'toiletR',room:'03-P09',view:'reliefBerths',kind:'toilet',label:'Vacuum toilet'},
 {id:'showerR',room:'03-P09',view:'reliefBerths',kind:'shower',label:'Shower'}
]

const near=(a,b,r)=>Math.abs(a-b)<=r
// A body, drain, label or status glass is there to be read. It opens the
// page with the same orders on full-size buttons. Only a key, cock, lid,
// spout or spray head works the fitting from the room.
const page='panel:water'

// Use the existing ray's first visible intersection. No additional raycasts,
// invisible target objects or proximity scans during movement.
export function fixtureHit({x,y,z},tags){
 if(tags.gate||tags.suit||tags.layer!=='inside')return ''
 if(tags.screen==='panel/REHEAT A'||tags.screen==='panel/REHEAT B')return page
 if(tags.screen)return ''
 // The overhead supply elbow belongs to the service deck, the drain to hotel.
 if(tags.system==='deck'||tags.system==='hotel'||tags.system==='serviceDeck'){
   const h=y-main
   for(const [u,side] of wash){
     const dx=x-u
     if(tags.system!=='hotel'&&Math.hypot(dx,z-36.392)<.108&&h>2.399&&h<2.43)return 'shower'+side
     if(tags.system==='serviceDeck')continue
     if(Math.abs(dx)<.11&&Math.abs(z-36.45)<.11&&h>=0&&h<.06)return page
     if(tags.system==='hotel')continue
     if(Math.abs(dx)<.342&&z>35.39&&z<36.025&&h>.01&&h<1.65){
       // Wall console. Round rinse key, paddle and closed lid, never the legend.
       if(z>35.574&&z<35.584){
         if(Math.hypot(dx+.092,h-1.349)<=.022)return 'toilet'+side+':rinse'
         if(near(dx,.080,.072)&&near(h,1.349,.024))return 'toilet'+side
       }
       if(h>.489&&h<.544&&Math.hypot(dx/.221,(z-35.758)/.243)<=1)return 'toilet'+side
       // Each slat is 18 mm high, with a 19 mm gap to the next one.
       if(Math.abs(dx)<=.171&&z>35.6845&&z<35.707){
         const i=Math.round((h-.738)/.037)
         if(i>=0&&i<5&&near(h,.738+i*.037,.010))return 'cassette'
       }
       return page
     }
     if(Math.abs(dx)<.42&&z>36.8&&z<37.14&&h>.66&&h<1.81){
       if(near(h,1.270,.0125)&&near(z,37.114,.005)){
         if(near(dx,.164,.022))return 'tap'+side+':cold'
         if(near(dx,0,.022))return 'tap'+side+':mix'
         if(near(dx,-.164,.022))return 'tap'+side+':warm'
       }
       // The steel levers turn through 90 degrees around the coloured stems.
       const radius=Math.hypot(Math.abs(dx)-.203,z-37.036)
       if(h>.946&&h<.991&&radius<=(h>.976 ? .064 : .022))return 'tap'+side+(dx<0?':cold':':warm')
       if(h>1.013&&h<1.061&&Math.hypot(dx,z-36.955)<.035)return 'tap'+side
       return page
     }
   }
   if(tags.system!=='deck')return ''
   if(x< -6.83&&x> -7.5&&z>38.935&&z<39.49){
     // WASH uses its rotary switch. The adjacent pull and running lamp are inert.
     if(h>.36&&h<.6&&x> -6.97){
       if(x> -6.918&&x< -6.893&&Math.hypot(h-.458,z-39.021)<=.025)return 'washer'
       return page
     }
     if(h>.918&&h<1.58){
       for(const [s,key] of [[39.250,'cold'],[39.374,'warm']]){
         if(h>.976&&h<1.004&&(Math.hypot(x+7.425,z-s)<=.0165||
             x> -7.425&&x< -7.368&&near(z,s,.0065)&&h>.980))return 'tapG:'+key
       }
       if(h>1.212&&h<1.282&&Math.hypot(x+7.231,z-39.312)<=.027)return 'tapG'
       return page
     }
   }
   if(x> -7.504&&x< -6.985&&h>.94&&h<1.56&&z>37.76&&z<38.44){
     // 48 x 27 mm heater caps. Names are above and status lamps below.
     if(near(x,-7.006,.004)&&near(h,1.124,.014)){
       if(near(z,38.239,.0245))return 'ovenG:heat'
       if(near(z,38.098,.0245))return 'ovenG:hold'
       if(near(z,37.957,.0245))return 'ovenG:stop'
     }
     return page
   }
 }else if(tags.system==='upper'){
   const h=y-upper
   if(z>35.875&&z<36.184&&h>1.014&&h<1.817){
     if(Math.abs(x+7.125)<.38){
       // Raised cup glyphs and the pour key project beyond the fixed lettering.
       if(near(h,1.090,.0175)&&near(z,36.176,.004)){
         if(near(x,-7.330,.0175))return 'tea:150'
         if(near(x,-7.160,.0175))return 'tea:250'
         if(near(x,-6.990,.0175))return 'tea:pour'
       }
       return page
     }
     for(const [u,id] of [[-6.312,'ovenA'],[-5.499,'ovenB']]){
       const dx=x-u
       if(Math.abs(dx)>.38)continue
       if(near(z,36.1275,.004)&&near(h,1.2155,.0145)){
         const i=Math.round(dx/.142+1.5)
         if(i>=0&&i<4&&near(dx,(i-1.5)*.142,.024))return id+[':stop',':set',':pause',':release'][i]
       }
       return page
     }
   }
   if(x> -7.94&&x< -6.86&&z>42.45&&z<43.31){
     if(h>1.868&&h<1.949&&Math.hypot(x+7.44,z-42.651)<=.147)return 'showerR'
     if(near(z,43.168,.015)&&Math.hypot(Math.abs(x+7.042)-.076,h-1.281)<=.052)return 'showerR'
     if(near(h,1.16,.025)&&near(Math.abs(x+7.573),.082,.062)&&near(z,43.150,.009))return 'toiletR'
     if(h>.852&&h<.891&&Math.hypot((x+7.573)/.173,(z-42.795)/.163)<=1)return 'toiletR'
     if(h<2.02&&(h>1.85||h<1.5))return page
   }
 }
 return ''
}

const dim='#1f3240',aqua='#96f5eb',gold='#ffc063',dark='#06131e'
const live=(o,id)=>o.power>0&&supplied(o,id)&&o.water>=.3
const ready=(o,id)=>live(o,id)&&o.waste<=149.7
const seconds=(o,id)=>Math.ceil(o.fixtures[id]-1e-8)
function vacuum(o,id){
 if(o.fixtures[id]>0)return (o.rinse[id]?'RINSE':'FLUSH')+'  '+seconds(o,id)+' s'
 if(o.cassette>29.7+1e-8)return 'FULL'
 return live(o,id)?'READY':'OFF'
}
const heat=(o,id)=>o.paused[id]?'HOLD':o.fixtures[id]>0?'HEAT':'STOP'

// The SET and HOLD lamps distinguish an armed timer from a held cycle.
// The RELEASE lamp follows an active heater, including a panel start.
function messLamp(o,id){
 if(!o.fixtures[id])return 'STOP'
 if(!o.paused[id])return 'RELEASE'
 return o.messSet[id]?'SET':'HOLD'
}

// One small texture and draw per occupied deck, including the status strips
// covering the baked lamp states. Each label is redrawn only on a change.
function annunciators(level,paint){
 const positions=[],uv=[],index=[],labels=[]
 const pixels=640
 let row=0
 function face(x,h,z,normal,w,d,read,tint){
   const dx=normal==='x'?0:normal==='s'?w:-w,dz=normal==='x'?-w:0
   const y=level+h,i=positions.length/3,lines=tint?Math.round(pixels*d/w):20
   positions.push(x-dx/2,y-d/2,z-dz/2, x+dx/2,y-d/2,z+dz/2, x+dx/2,y+d/2,z+dz/2, x-dx/2,y+d/2,z-dz/2)
   index.push(i,i+1,i+2,i,i+2,i+3)
   labels.push({row,lines,read,tint,x,h,z,w,d,normal})
   row+=lines+8
 }
 if(level===main){
   for(const [x,side] of wash){
     const id='tap'+side
     const toilet='toilet'+side
     face(x,1.493,35.588,'s',.427,.095,o=>'VACUUM  /  '+vacuum(o,toilet),aqua)
     face(x,1.446,35.589,'s',.341,.012,o=>o.fixtures[toilet]?gold:vacuum(o,toilet)==='READY'?aqua:dim)
     face(x,.999,35.718,'s',.44,.088,o=>'CASSETTE  /  '+o.cassette.toFixed(1)+' L',aqua)
     face(x,1.727,37.104,'-s',.458,.062,o=>'H2O      '+(!ready(o,id)?'OFF':({cold:'12',mix:'38',warm:'42'})[o.mix[id]]+' °C'),aqua)
     for(const [i,temp] of ['cold','mix','warm'].entries()){
       face(x+.164*(1-i),1.234,37.104,'-s',.097,.012,o=>ready(o,id)&&o.mix[id]===temp?aqua:dim)
     }
     face(x,1.957,37.31,'s',.385,.048,o=>treating(o)?'RETURN  /  '+Math.ceil(o.waste)+' L':'RETURN  /  OFF',aqua)
   }
   face(-7.003,1.28,38.097,'x',.403,.144,o=>!o.power?'OFF':o.fixtures.ovenG?heat(o,'ovenG')+'  '+seconds(o,'ovenG')+' s':'READY',gold)
   face(-7.411,1.396,39.259,'x',.251,.081,o=>ready(o,'tapG')?o.water.toFixed(1)+' L':'OFF',aqua)
   face(-6.86,.553,39.217,'x',.161,.014,o=>o.fixtures.washer?aqua:dim)
   for(const [i,key] of ['HEAT','HOLD','STOP'].entries()){
     face(-7.001,1.096,38.239-i*.141,'x',.081,.011,o=>o.power&&heat(o,'ovenG')===key?gold:dim)
   }
 }else{
   face(-7.573,1.284,43.175,'-s',.385,.095,o=>'VACUUM  /  '+vacuum(o,'toiletR'),aqua)
   face(-7.125,1.653,36.102,'s',.502,.09,o=>!live(o,'tea')?'TEA   /   OFF':'TEA   /   '+o.teaMl+' ml'+(o.fixtures.tea?'   POUR':''),gold)
   for(const [x,id] of [[-6.312,'ovenA'],[-5.499,'ovenB']]){
     for(const [i,key] of ['STOP','SET','HOLD','RELEASE'].entries()){
       face(x+(i-1.5)*.142,1.18,36.129,'s',.084,.014,o=>o.power&&messLamp(o,id)===key?gold:dim)
     }
   }
 }
 const canvas=document.createElement('canvas')
 canvas.width=pixels;canvas.height=row
 const ctx=canvas.getContext('2d')
 ctx.textAlign='center';ctx.textBaseline='middle'
 for(const label of labels){
   const top=1-label.row/row,bottom=top-label.lines/row
   uv.push(0,bottom,1,bottom,1,top,0,top)
 }
 const texture=new T.CanvasTexture(canvas)
 texture.colorSpace=T.SRGBColorSpace
 texture.anisotropy=4
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geometry.setIndex(index)
 const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({map:texture,toneMapped:false}))
 function update(os){
   let dirty=false
   for(const a of labels){
     const text=a.read(os)
     if(a.last===text)continue
     a.last=text;dirty=true
     ctx.fillStyle=a.tint?dark:text
     ctx.fillRect(0,a.row,pixels,a.lines)
     if(a.tint)paint(ctx,a,text,os)
   }
   if(dirty)texture.needsUpdate=true
 }
 return {mesh,update}
}

// A flow costs one draw only while open. A single set of line segments fans
// out from the shower nozzles. The vacuum heads cycle under closed lids.
function wetDeck(scene,level,part,paint){
 const group=new T.Group(),flows=[],panel=annunciators(level,paint)
 group.add(panel.mesh)
 scene.add(group)
 function stream(id,x,z,top,base,count=0){
   let item
   if(count){
     const p=[]
     for(let i=0;i<count;i++){
       const angle=2*Math.PI*i/count,u=Math.sin(angle),v=Math.cos(angle)
       const r=count===12?.093:.083
       p.push(u*r,0,v*r, u*.239,base-top,v*.239)
     }
     const geometry=new T.BufferGeometry()
     geometry.setAttribute('position',new T.Float32BufferAttribute(p,3))
     item=new T.LineSegments(geometry,new T.LineBasicMaterial({color:0xbfeaff,transparent:true,opacity:.47,depthWrite:false}))
   }else{
     item=new T.Mesh(new T.CylinderGeometry(.008,.005,top-base,8).translate(0,(base-top)/2,0),
       new T.MeshBasicMaterial({color:0xaddef5,transparent:true,opacity:.72,depthWrite:false}))
   }
   item.position.set(x,level+top,z)
   flows.push({id,item});group.add(item)
 }
 if(level===main){
   for(const [x,side] of wash){
     stream('tap'+side,x,36.955,1.016,.807)
     stream('shower'+side,x,36.392,2.408,.024,14)
   }
   stream('tapG',-7.231,39.312,1.214,.966)
 }else{
   stream('tea',-7.125,36.11,1.416,1.238)
   stream('showerR',-7.44,42.651,1.87,.102,12)
 }
 let time=-1,version=-1
 return function update(state){
   const os=state.os
   group.visible=!!os&&part.visible&&(state.mode==='cutaway'||state.mode==='walk'&&Math.abs(state.position[1]-level)<2.65&&state.position[2]<49)
   if(!group.visible)return
   const lift=part.userData.lift||0
   if(group.position.y!==lift){
     group.position.y=lift
     const clipping=part.isMesh?part.material:part.children.find(m=>m.isMesh)?.material
     for(const m of group.children)m.material.clippingPlanes=clipping?.clippingPlanes||null
   }
   if(time===os.time&&version===os.version)return
   time=os.time;version=os.version
   panel.update(os)
   for(const {item,id} of flows){
     const t=os.fixtures[id]
     item.visible=t>0
     if(item.visible)item.scale.x=item.scale.z=1+.045*Math.sin(24*t)
   }
 }
}

export function mountFixtures(scene,state,hull,paint=drawAppliance){
 function bind(system,level){
   const part=hull.children.find(p=>{
     const tags=spec.groups[p.name]
     return tags?.system===system&&tags.layer==='inside'&&!tags.screen&&!tags.gate&&!tags.suit
   })
   return wetDeck(scene,level,part,paint)
 }
 const deck=bind('deck',main),mess=bind('upper',upper)
 return ()=>{deck(state);mess(state)}
}
