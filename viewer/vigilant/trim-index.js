import {BufferAttribute} from 'three'

// The inspection tube and the cassette are different GLB batches. A complete
// station number is engraved on every third jacket cover, even when a later
// service cassette passes through that number. Suppress the whole interrupted
// inscription, leaving the cover, other route markings and live plates alone.
const halfTray=.397,stampWidth=.595,stampHeight=.037

export function trimIndex(hull,spec){
 const access=new Map(spec.access.map(a=>[a.id,a]))
 const faces=spec.hull.map(f=>{
   const t=access.get(f.station).target,p=f.accessPoint
   const normal=t[0]===p[0]?2:0
   // access.py body() and station(): .444 vs .402 from the run centre,
   // .336 vs .542 above the sole. Allow for packed vertex quantisation.
   return {normal,plane:p[normal]-.042*Math.sign(t[normal]-p[normal]),base:p[2-normal],height:p[1]-.206}
 })
 let removed=0
 for(const part of hull.children){
   const tags=spec.groups[part.name]||part.userData
   if(tags.system!=='tubes'||tags.gate)continue
   part.traverse(mesh=>{
     if(!mesh.isMesh||mesh.material.name!=='Deck | ink'||mesh.material.map) return
     const g=mesh.geometry,index=g.index.array,p=g.attributes.position
     const skip=new Uint8Array(p.count)
     for(const axis of [0,2]){
       const bins=new Map()
       for(const f of faces){
         if(f.normal!==axis)continue
         f.letters=[]
         for(let k=Math.floor((f.plane-.002)*100);k<=Math.floor((f.plane+.002)*100);k++){
           if(!bins.has(k))bins.set(k,[])
           bins.get(k).push(f)
         }
       }
       for(let i=0;i<p.count;i++){
         const z=p.getComponent(i,axis),near=bins.get(Math.floor(z*100))
         if(!near)continue
         for(const f of near){
           if(Math.abs(z-f.plane)>.002||Math.abs(p.getY(i)-f.height)>.020)continue
           if(Math.abs(p.getComponent(i,2-axis)-f.base)<halfTray+stampWidth+.003)f.letters.push(i)
         }
       }
     }
     for(const f of faces){
       const ids=f.letters,u=i=>p.getComponent(ids[i],2-f.normal)-f.base
       ids.sort((a,b)=>p.getComponent(a,2-f.normal)-p.getComponent(b,2-f.normal))
       // Largest gap within a label is 25 mm. Jacket centres are spaced
       // by more than 910 mm and each stamp is at most 595 mm wide.
       for(let start=0,end;start<ids.length;start=end){
         end=start+1
         while(end<ids.length&&u(end)-u(end-1)<.10)end++
         const lo=u(start),hi=u(end-1)
         if(lo>=halfTray||hi<=-halfTray||lo>=-halfTray&&hi<=halfTray)continue
         let low=Infinity,high=-Infinity
         for(let j=start;j<end;j++){
           const y=p.getY(ids[j]);low=Math.min(low,y);high=Math.max(high,y)
         }
         if(Math.abs(high-low-stampHeight)>.001||hi-lo>stampWidth+.002)continue
         for(let j=start;j<end;j++)skip[ids[j]]=1
       }
     }
     let n=0
     const kept=new index.constructor(index.length)
     for(let i=0;i<index.length;i+=3){
       const a=index[i],b=index[i+1],c=index[i+2]
       if(skip[a]&&skip[b]&&skip[c])continue
       kept[n++]=a;kept[n++]=b;kept[n++]=c
     }
     if(n===index.length)return
     g.setIndex(new BufferAttribute(kept.slice(0,n),1))
     removed+=(index.length-n)/3
   })
 }
 return removed
}
