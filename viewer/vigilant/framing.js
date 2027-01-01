// Viewer coordinates in metres. D1 eyes stay at normal walking height.
// Each preset retains its permanent address and gallery position.
const shot=(eye,target,fov,extra)=>({eye,target,fov,...extra})
const room=(x,z,target,fov,extra)=>shot([x,-1.24,z],target,fov,extra)
export const cameras={
 gear:shot([14.20,-6.70,77.50],[7.00,-6.47,74.85],52,{
   title:'S3 landing gear',text:'Both telescoping struts share a single foot. Look up into the well, then inspect the brake and downlock panel in the inner drive tube.'}),
 suits:room(-2.155,67.99,[-3.39,-1.488,66.815],65,{title:'EVA suit bay'}),
 manifold:room(-2.42,66.30,[-3.21,-1.32,66.56],44,{title:'Suit 05 · Purge check'}),
 rescuePacks:room(-2.18,68.84,[-3.07,-1.70,70.11],63,{title:'Packs and oxygen'}),
 watch:room(6.14,34.4,[8.74,-1.55,32.7],75,{title:'Operations · Aft watch'}),
 berth:room(-5.45,37.73,[-6.89,-1.49,36.26],69,{open:['privacy1'],title:'Port sleeping racks'}),
 berths:room(5.68,36.79,[6.64,-1.55,38.33],79,{open:['cabinS'],title:'Bunks to sickbay'}),
 medical:room(5.78,37.53,[6.99,-1.55,38.85],65,{title:'Medical scanner'}),
 control:room(10.31,62.37,[11.04,-1.546,61.38],70),
 backuphelm:room(-13.245,51.85,[-13.71,-1.55,50.21],71),
 dcport:room(-7.64,72.34,[-8.52,-1.51,73.61],71,{title:"D8 damage control"}),
 crawlerBay:room(-7.55,74.32,[-8.82,-1.650,73.23],75,{title:'D8 charging racks',text:'Three crawlers are on charge. Number 06 is on jacks for a tread check. Units 01 and 02 are across the ship in the workshop.'}),
 bench:room(2.22,65.92,[3.20,-1.669,65.295],64,{title:'D8 tread repair'}),
 sightGlass:room(.14,47.01,[-.96,-1.56,47.47],61,{title:'B2P sight glass'}),
 seal:{open:['plantP','plantS','splitFore'],title:'Isolation doors'},
 refuel:{title:'Starboard water coupling'},
 canisters:{title:'Forward starboard rod'},
 aftercanisters:{title:'Aft port rod'},
 bow:shot([-6,3.4,-30],[0,0,5],37),
 underside:shot([47,-56,8],[0,-2,50],43),
 pickets:shot([-33,8,28],[-16,0,41],44),
 foreEyes:shot([8.17,-3.76,-4.35],[5.9,-1.26,.29],39),
 railtrain:shot([-17.16,12.13,25.64],[-5.91,5.81,35.2],40),
 strikeBank:shot([10.71,21.73,71.14],[4.197,4.07,66.997],40),
 mixed:shot([-11.25,21.05,42.21],[-5.028,4.17,44.974],39),
 scoops:shot([-11.4,-5.71,33.17],[-10.38,-4.46,36.66],44),
 withdrawal:shot([34,15,-28],[0,.4,-8],40,{title:'Shield sled released'}),
 section:shot([-66,55,-15],[0,-1,49],48),
 longitudinal:shot([-46,2,48],[0,0,48],42),
 water:shot([-14.3,5.8,33.98],[-11.3,-1.68,32.74],42),
 quartersSlice:{title:'Bunks below the shop',text:'Look across the cabin stacks below the mess and machine shop. The crew sleep just a deck below the lathe.'},
 jtwingP:{title:'Torch access tube'},
 drive:{title:'Jump coil'},
 galleryP:shot([-2.81,.98,51.48],[-4.55,.42,50.34],67,{title:'Converter feeds'}),
 galley:room(-4.66,38.18,[-7,-1.81,39.17],54,{title:'Off-watch meal'}),
 fabrication:shot([4.35,3.19,38.33],[6.2,2.37,36.35],67),
 picketOut:shot([-35,15,8],[-30,3,32],39,{title:'Port picket away'})
}
// Narrow frames use a deliberate composition instead of pushing every
// standing eye backwards through the nearest wall.
export const portrait={
 gear:{eye:[16.70,-6.5,77.75],target:[6.45,-6.18,75.75],fov:66},
 landed:{eye:[-57,40,-132],target:[0,-1,45],fov:55},
 quartersSlice:{eye:[-.01,.4,19.2],target:[-5.27,0,36.46],fov:53},
 galley:{target:[-7,-1.85,39.17],fov:88},
 board:{target:[-6.33,2.42,37.85],fov:82},
 quiet:{target:[-5.7,2.75,31.48],fov:84},
 fabrication:{target:[5.7,2.64,36.35],fov:80},
 suits:{target:[-3.37,-1.46,66.46],fov:81},
 dcport:{target:[-8.92,-1.61,73.12],fov:87},
 galleryP:{target:[-4.42,.5,50.46],fov:90},
 drive:{fov:64},battery:{fov:60},
 picketOut:{eye:[-63,30,13],target:[-31,3,35],fov:66},
 withdrawal:{eye:[14,41,-72],target:[0,0,-13],fov:56},
 escort:{eye:[-118,126,-167],target:[25,5,47],fov:53},
 command:{target:[-7.1,-1.565,31.7],fov:95}
}
