// Caldera only. The pad's east mast and rear condensate station occupy the
// first planned house and boom sites. Keep the plant, signs and crew together.
export const houseShift=5.25
export const boomSite=[23.1,76.7]
// Port side, outboard of the edge lights. A cast wind wall in five runs keeps
// displaced air off the yard in its lee. Gates stay open between the runs and
// the carbon set keeps the long gap at station 43. One bay forward of the
// port bow is under cure. Nothing here stands inside the hull line.
export const yard={wall:-30.9,panel:4.45,runs:[[-13.4,4.4],[6.2,24],[25.8,34.7],[52,69.8],[71.6,89.4]],aisle:-37.2,
 hut:[-41.5,-9.2],laydown:[-41.6,6.5],mast:[-41.6,19.6],pipes:[-41.7,25.7],recast:[-18.75,-10.4]}
// Bay centres along the wall, numbered from the bow.
export const yardBays=yard.runs.flatMap(([a,b])=>{
 const n=Math.round((b-a)/yard.panel)
 return Array.from({length:n},(_,i)=>a+(i+.5)*(b-a)/n)
})
const [bx,bz]=boomSite,[hx,hz]=yard.hut,[lx,lz]=yard.laydown,[mx,mz]=yard.mast,[px,pz]=yard.pipes,[rx,rz]=yard.recast
const bay=(a,b,c,d)=>[a+houseShift,b,c+houseShift,d]
// Fixed footprints in apron metres [x0,z0,x1,z1]. The middle bay and the
// shelter remain accessible. Moving personnel do not become fixed obstacles.
export const portBlocks=[
 bay(42.75,-13.2,54.1,-6.9),bay(42.75,-1.1,54.1,5.2),
 bay(42.75,-7.6,43.5,-6.35),bay(42.75,-1.65,43.5,-.85),bay(49.7,5.3,57.9,6.6),
 bay(52.25,-6.9,54.1,-1.1),bay(46.2,-6.4,47.2,-5.4),bay(49,-1.75,51.65,-1.1),
 // Nearby fixed yard objects in the existing Berth.glb, including the
 // mast opposite the bay, the container stack, rail, tanks and bollards.
 [43.24,-8.36,46.76,-4.84],[43.24,37.64,46.76,41.16],[31.1,14.5,37.7,26.5],
 [63.75,-14,64.3,16],[28,66.4,70,76.3],
 ...[-28,28].flatMap(x=>[-4.6,15.4,35.4,55.4,75.4].map(z=>[x-.4,z-.4,x+.4,z+.4])),

 [28.3,44.9,31.9,46.6],[-37.1,42.3,-30.6,44.5],[31.9,45.1,33.4,46.5],
 [27.9,49.6,28.5,51.6],[bx-1.76,bz-2.29,bx+1.76,bz+2.29],[9.85,70.65,10.95,71.75],
 [33.2,61.3,33.8,65.1],[32.4,61.44,33.56,61.52],[32.4,64.88,33.56,64.96],
 [30.4,51.98,33.52,55.04],[-33.16,46.34,-30.31,49.1],

 // Wall runs with their lee bays, the store hut, laydown, yard mast, spare
 // pipes and the fenced bay. Every gate stays open for 1.16 m of clear way.
 ...yard.runs.map(([a,b])=>[yard.wall-3.6,a-.1,yard.wall+.2,b+.1]),
 [hx-2.3,hz-3.5,hx+2.3,hz+3.5],[lx-1.7,lz-10.36,lx+1.6,lz+9.9],[mx-1.52,mz-1.36,mx+1.52,mz+1.54],
 [px-1.7,pz-2.7,px+1.7,pz+2.7],[rx-4.42,rz-3.69,rx+4.42,rz+3.69]
]
