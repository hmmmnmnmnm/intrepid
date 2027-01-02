// Caldera only. The pad's east mast and rear condensate station occupy the
// first planned house and boom sites. Keep the plant, signs and crew together.
export const houseShift=5.25
export const boomSite=[23.1,76.7]
const [bx,bz]=boomSite
const bay=(a,b,c,d)=>[a+houseShift,b,c+houseShift,d]
// Fixed footprints in apron metres [x0,z0,x1,z1]. The middle bay and the
// shelter remain accessible. Moving personnel do not become fixed obstacles.
export const portBlocks=[
 bay(43,-13.2,54.1,-6.9),bay(43,-1.1,54.1,5.2),bay(49.7,5.3,57.9,6.6),
 bay(52.25,-6.9,54.1,-1.1),bay(46.2,-6.4,47.2,-5.4),bay(49,-1.75,51.65,-1.1),
 // Nearby fixed yard objects in the existing Berth.glb, including the
 // mast opposite the bay, the container stack, rail, tanks and bollards.
 [43.24,-8.36,46.76,-4.84],[43.24,37.64,46.76,41.16],[31.1,14.5,37.7,26.5],
 [63.75,-14,64.3,16],[28,66.4,70,76.3],
 ...[-28,28].flatMap(x=>[-4.6,15.4,35.4,55.4,75.4].map(z=>[x-.4,z-.4,x+.4,z+.4])),

 [28.3,44.9,31.9,46.6],[-37.1,42.3,-30.6,44.5],[31.9,45.1,33.4,46.5],
 [27.9,49.6,28.5,51.6],[bx-1.76,bz-2.29,bx+1.76,bz+2.29],[9.85,70.65,10.95,71.75],
 [33.2,61.3,33.8,65.1],[32.4,61.44,33.56,61.52],[32.4,64.88,33.56,64.96],
 [30.8,52.2,33,54.6],[-32.8,46.4,-30.6,48.8]
]
