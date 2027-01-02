// The shadow map covers the whole 96 m ship. Give each filtered sample
// room to clear its own plate, then recover local contact below that scale
// from the camera depth. One half-size pass, shared with the cabin lens.
export function fitShadows(shadow,fine,formation){
 // Formation retains the original sampling on the two ships.
 const size=fine&&!formation?4096:2048
 if(shadow.mapSize.x!==size){
   shadow.map?.dispose()
   shadow.map=null
   shadow.mapSize.set(size,size)
 }
 shadow.normalBias=formation?.012:114/size*1.63
 shadow.bias=formation?-.00004:-.000036
 shadow.radius=formation?1:.72
}

const surface=`
 float surfaceShade(){
   vec2 uv=(floor(vUv/pixel+.001)+.5)*pixel;
   vec3 p=cameraPoint(uv);
   float depth=-p.z;
   if(depth>190.)return 1.;
   // Use the nearer tangent at a depth discontinuity. Never bridge a rail
   // to the horizon, or darken the sky behind a ship or a moving vehicle.
   vec3 n=faceAt(uv,p);
   float pitch=2.*depth*lens.w*pixel.y;
   float reach=clamp(pitch*20.,.14,2.2);
   float range=clamp(reach/pitch,4.,40.);
   float shade=0.;
   // Twelve opposed taps, in metres. Wider when framing the full hull.
   vec2 axis=vec2(.924,.383);
   for(int i=0;i<6;i++){
     float t=(float(i)+.75)/6.;
     vec2 offset=round(axis*mix(1.4,range,t*t))*pixel;
     for(int side=-1;side<=1;side+=2){
       vec3 q=cameraPoint(uv+float(side)*offset)-p;
       float r=max(.0005,length(q));
       float rise=dot(q,n)-max(.0008,pitch*.12);
       shade+=max(0.,rise/r-.10)*(1.-smoothstep(reach*.24,reach*1.3,r));
     }
     axis=mat2(.362,.932,-.932,.362)*axis;
   }
   float visibility=exp2(-.43*shade);
   return mix(visibility,1.,smoothstep(115.,190.,depth));
 }
`
export const flightLens={surface}
