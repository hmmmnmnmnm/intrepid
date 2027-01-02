// The packed position stream can differ from its GLB accessor bounds by
// a fraction of a millimetre. Use the decoded shape for the first-hit
// ray as well as the picture. No extra pick volume across an open doorway.
export function fitDoorSeals(hull,spec){
 for(const leaf of hull.children){
   const tags=spec.groups[leaf.name],gate=spec.gates[tags?.gate]
   if(gate?.kind!=='door')continue
   const split=/^jt(bow|waist)[PS]$/.test(tags.gate)
   leaf.traverse(mesh=>{
     if(!mesh.isMesh)return
     const g=mesh.geometry
     // On the split D2 hatches the two frame extrusions stop about 3 mm
     // short of the centreline. Seat their opposing edges at the joint.
     if(split&&mesh.material.name==='Deck | frame'){
       const p=g.attributes.position,z=(gate.rect[1]+gate.rect[3])/2
       for(let i=0;i<p.count;i++)if(Math.abs(p.getZ(i)-z)<.004)p.setZ(i,z)
       p.needsUpdate=true
     }
     g.computeBoundingBox()
     g.computeBoundingSphere()
   })
 }
}
