import {catalogue} from './manifold-plates.js'
import * as T from 'three'
import {die} from './cabinet.js'

// D2 water-jacket isolation manifold, one per bed feed and side. Local mm:
// U along the run, V up, W out of the 845 mm face toward the aisle. Every
// solid stands on the backplane and encloses the as-built part it replaces
// (systems_fit.distribution), so none of the old run shows at any angle.
// The four caps, their witnesses and 53 mm round each spindle stay open,
// and nothing here stands more than 77 mm proud.
import {beds} from './machinery.js'
const iron=0x3c4448,black=0x111516,anod=0x697378,satin=0xb9b6aa,steel=0x989892,pale=0xa7aaa2
// Supply above, return below, on the as-built line centres.
const lines=[[106,0x2c93ad],[-93,0xc9853a]],ends=[-1,1]

// Large forms, drawn at any range. One chassis carries a flow block on each
// line and the ECU bay between them. Each run lands on a gland, two unions
// and a port boss, then a duplex valve body and a wall connection housing.
function casting(){
 const {plate:P,round:C,wire:W,build}=die()
 P(0,7,69,426,360,40,iron,22,2.5)
 P(-98,6.5,72.6,172,70,3.6,black,5,1)
 P(96,6.5,71.5,196,70,2.5,iron,4,1)
 for(const q of ends)P(q*502,6.5,60,196,394,31,iron,16,2.5)
 for(const [a,c] of lines){
   P(0,a,74.5,400,114,6.5,anod,9,1.5)
   for(const q of ends){
     C(q*226,a,41,33,26,steel,28,'x')
     C(q*321.5,a,41,24.8,165,pale,24,'x')
     for(const u of [262,352])C(q*u,a,41,33,22,steel,6,'x')
     C(q*307,a,41,25.6,16,c,24,'x')
     C(q*396,a,41,30.5,16,anod,24,'x')
     // Saddle strap on its foot under each run, between the collar and the outer union.
     C(q*326,a,41,26.6,10,iron,24,'x');P(q*326,a-30,44,10,12,28,iron,1)
     // Bonnet pad and a turned bead round the open sight well.
     P(q*502,a,62,196,170,4,anod,26,1.6)
     W(Array.from({length:25},(_,i)=>[q*502+61.5*Math.cos(i*Math.PI/12),a+61.5*Math.sin(i*Math.PI/12),66]),8.5,satin,40,8)
     P(q*669,a,66,140,100,37,iron,10,2)
     P(q*664,a,69,104,72,3,anod,6,1)
   }
 }
 return build()
}

// Fine hardware, fitted only near the reader: fasteners of 12 mm or less,
// heat-sink fins, the display lip, line tags, ferrules and index marks.
// A line-coloured mark lies along the pipe (open), a plain one across it.
function fittings(){
 const {plate:P,round:C,screw:S,wire:W,build}=die()
 for(const u of [-190,0,190]){S(u,175,69,3.6);S(u,-161.5,69,3.6)}
 for(let i=0;i<26;i++)P(8+i*7,6.5,76.5,2.4,62,5,anod)
 for(const e of ends){
   P(-98,6.5+e*33,75.5,172,4,2.9,anod)
   P(-98+e*84,6.5,75.5,4,62,2.9,anod)
 }
 for(const [a,c] of lines){
   P(-116,a+41,75.3,92,7,.8,c,1.5)
   C(152,a,75.6,13,2.2,steel,24);C(152,a,76.8,7,.4,black,6)
   // Service points on each flow block: a capped bleed on its keeper chain, a plugged test
   // point, and the port plug wired to the block screw. None turns and none is a command.
   C(58,a+34,78,6,7,steel,6);C(58,a+34,83.5,4.6,4,black,12)
   W([[62,a+34,82],[68,a+30,79],[72,a+27,75.5]],.8,0x8c8e89,6,5);S(73,a+26,74.5,1.8)
   C(96,a+34,77.5,5,6,satin,6);C(96,a+34,81.5,3.6,2.4,anod,12)
   W([[160,a+6,77.2],[172,a+24,76.4],[186,a+43,77]],.5,satin,8,4)
   for(const q of ends)S(q*326,a-30,44,2.4)
   for(const q of ends)for(const t of ends){
     S(q*188,a+t*46,74.5,3.2)
     for(const p of ends){S(q*502+p*59,a+t*59,62,4);S(q*664+p*44,a+t*28,69,3)}
     P(q*502+t*77,a,62.6,9,2.2,.6,c);P(q*502,a+t*77,62.6,2.2,9,.6,0xd8d5c6)
     C(q*(307+t*31.5),a,41,27.8,5,satin,24,'x')
   }
 }
 return build()
}

// Two states of one transflective window, shared by all sixteen stations.
// A solid bar is an open line. A broken bar with a gate across it is shut.
function faces(){
 if(typeof document==='undefined')return null
 const k=document.createElement('canvas');k.width=512;k.height=400
 const c=k.getContext('2d')
 c.fillStyle='#070d11';c.fillRect(0,0,512,400)
 c.textBaseline='middle';c.font='600 40px "Arial Narrow",Arial,Helvetica,sans-serif'
 for(const on of [1,0])[['IN','#74d9f0'],['RT','#f0b062']].forEach(([t,hue],j)=>{
   const y=(on?0:200)+58+j*84
   c.fillStyle='#cfd6d3';c.fillText(t,26,y+2)
   c.fillStyle=on?hue:'#7f8f95';c.fillText(on?'OPEN':'SHUT',392,y+2,104)
   if(on)c.fillRect(100,y-5,264,10)
   else{c.fillRect(100,y-1,116,2);c.fillRect(248,y-1,116,2);c.fillRect(228,y-17,8,34)}
   if(!j){c.fillStyle='#223038';c.fillRect(24,y+41,464,2)}
 })
 const map=new T.CanvasTexture(k)
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 return map
}
function pane(half){
 const g=new T.PlaneGeometry(.156,.061),uv=g.attributes.uv
 for(let i=0;i<uv.count;i++)uv.setY(i,(uv.getY(i)+half)/2)
 return g
}

export function mountManifold(hull,spec){
 const root=hull.children.find(o=>{const t=spec.groups[o.name];return t?.system==='serviceDeck'&&!t.cartridge&&!t.plug&&!t.screen&&!t.gate})
 const base=casting(),fine=fittings(),open=pane(1),shut=pane(0),map=faces()
 // These names match the cabinet family and are not bound by machinery.js.
 const metal=new T.MeshStandardMaterial({vertexColors:true,metalness:.43,roughness:.4})
 metal.name='Deck | machined'
 const lit=new T.MeshStandardMaterial({map,color:0x202629,emissive:0xffffff,emissiveMap:map,emissiveIntensity:1.1,roughness:.29,metalness:.18})
 lit.name='Maintenance LCD'
 const stations=[],mark=catalogue()
 for(const d of ends)for(const [n,z] of beds){
   const r=new T.Group(),s={id:'B'+n+(d<0?'P':'S'),x:d*.845,y:spec.levels.service.deck+.98,z}
   r.name='D2 manifold / '+s.id
   r.position.set(s.x,s.y,z);r.rotation.y=-d*Math.PI/2
   s.fine=new T.Mesh(fine,metal);s.lcd=new T.Mesh(shut,lit)
   s.lcd.position.set(-.098,.0065,.0731)
   r.add(new T.Mesh(base,metal),s.fine,s.lcd)
   mark(r,s.id,z,metal)
   root.add(r);stations.push(s)
 }
 function update(camera,state){
   if(!root.visible||!state.os)return
   const {x,y,z}=camera.position
   for(const s of stations){
     s.fine.visible=(x-s.x)**2+(y-s.y)**2+(z-s.z)**2<30
     // The window repeats the one feed order that turns the four caps.
     const on=!!state.os.feeds[s.id]
     if(on!==s.on){s.on=on;s.lcd.geometry=on?open:shut}
   }
 }
 update.dispose=()=>{for(const o of [base,fine,open,shut,metal,lit,map])o?.dispose()}
 return update
}
