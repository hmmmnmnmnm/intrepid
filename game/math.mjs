// Inertial vectors stay serializable. The camera looks along local -Z.
export const add = (a,b) => [a[0]+b[0],a[1]+b[1],a[2]+b[2]]
export const sub = (a,b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]]
export const mul = (a,k) => [a[0]*k,a[1]*k,a[2]*k]
export const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
export const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
export const len = a => Math.hypot(a[0],a[1],a[2])
export const norm = a => { const d=len(a);return d>1e-12?mul(a,1/d):[0,0,0] }
export const dist = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
export const clamp = (n,lo,hi) => Math.max(lo,Math.min(hi,n))
export function rotate(q,v){
  const t=mul(cross(q,v),2)
  return add(add(v,mul(t,q[3])),cross(q,t))
}
export const unrotate = (q,v) => rotate([-q[0],-q[1],-q[2],q[3]],v)
export const forward = q => rotate(q,[0,0,-1])
export function seedRandom(seed){
  let n=seed>>>0
  return () => {
    n=(n+0x6d2b79f5)>>>0
    let v=Math.imul(n^(n>>>15),1|n)
    v^=v+Math.imul(v^(v>>>7),61|v)
    return ((v^(v>>>14))>>>0)/4294967296
  }
}
export const byId = (s,id) => s.entities.find(e=>e.id===id)
export const targetOf = s => s.entities.find(e=>e.id===s.target&&!e.dead)
