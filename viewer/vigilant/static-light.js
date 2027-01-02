import {maps} from './cabin-transfer.js'

// Static obstruction and one diffuse reflection from the as-built desks,
// flooring, walls and seats. Apply once to the existing 3D texture before
// upload. Runtime power, adjacent-room spill, strip highlights and the bow
// display remain live. If a compartment or a light has changed since the
// trace, keep the analytic field for that room until the next offline bake.
export function staticLight(field){
 const {ids,data,nx,ny,nz}=field
 if(nx!==132||ny!==30||nz!==240)return 0
 let applied=0
 for(const [room,start,end,stamp,transfer] of maps){
   const id=ids.get(room)
   if(!id||end>=data.length)continue
   let check=0,count=0
   for(let i=start;i<=end;i+=4)if(data[i+3]===id){
     for(let j=0;j<4;j++)check=(Math.imul(31,check)+data[i+j])>>>0
     count++
   }
   if(check!==stamp||count*4!==transfer.length)continue
   const rgb=atob(transfer)
   let k=0
   for(let i=start;i<=end;i+=4)if(data[i+3]===id){
     for(let j=0;j<3;j++)data[i+j]+=(rgb.charCodeAt(k++)<<24)>>24
   }
   applied+=count
 }
 return applied
}
