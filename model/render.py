"""Cycles renderer. Run with python render.py orbit rear --width 2048 --samples 64."""
from kit import *
from finish import material,Tree
import argparse,sections,drop,rooflift,cargo_hatches,folding,gates,scoops,fuel_hatches
import hull,armour,undercarriage,trim,fairings
import places,outfitting,command,passages,tubes,living,quarters,science,eva,systems,workshop,hangar,structure
aft_cameras={
 'freight':((-7.515,73.91,-1.011),(-7.055,68.639,.105),16.3,0),
 'freightaft':((7.241,69.52,-1.033),(6.981,76.76,-.521),17.2,0),
 'gallery':((-3.57,69.96,-1.021),(-2.781,59.09,-.813),21,0),
 'aftwalk':((3.361,58.419,-.962),(1.121,66.083,-.851),21,0),
 'stairs':((4.772,56.247,1.571),(.256,56.47,-1.191),15.43,0),
 'crossstairs':((0,59.713,-.818),(0,56.173,-.194),11.55,0),
 'landing':((.032,57.24,-.879),(3.641,56.194,.807),15.91,0),
 'sill':((0,55.022,1.523),(0,60.143,-.158),17.5,0),
 'pallets':((5.129,69.637,-1.412),(6.63,65.905,-.487),15.85,0),
 'offload':((-3.525,70.328,-1.154),(-.055,63.542,-.387),21,0),
 'hangar':((-1.147,70.148,-.884),(-.03,63.194,-.584),20.8,0),
 'apc':((-3.384,69.734,-1.086),(-.384,63.379,-.644),19.6,0),
 'bay':((.17,73.77,-.833),(0,63.978,-.523),20.1,0),
 'load':((-3.141,57.944,-.937),(.587,63.661,-.531),16,0),
 'secure':((1.912,69.621,-1.803),(.498,67.819,-1.698),24,0),
 'lash':((-.03,70.462,-1.777),(0,67.94,-1.799),21.2,0),
 'binder':((2.218,69.209,-1.873),(1.303,68.264,-2.205),27.9,0),
 'clamp':((2.77,65.12,-1.809),(1.45,65.84,-2.129),24.2,0),
 'hold':((-2.924,70.457,-.625),(.212,64.502,-.686),19.4,0),
 'treads':((2.271,68.677,-1.012),(.843,66.177,-.745),26.23,-1.5),
 'portico':((-.463,69.589,-.972),(-.077,67.23,-.69),24.9,0.),
 'sensors':((2.094,66.97,1.14),(-.053,64.03,.309),33.68,-2.73),
 'garage':((3.129,70.116,1.16),(.06,63.914,-.709),17.7,0),
 'engineering':((.114,55.156,1.585),(.029,51.931,1.201),14.6,0),
 'workbench':((-2.263,54.679,1.642),(.412,52.748,1.127),17.4,0),
 'auxopen':((-1.975,52.935,1.497),(-3.069,55.353,1.117),22,0),
 'auxseat':((-1.975,52.935,1.497),(-3.069,55.353,1.117),22,0),
 'workshop':((2.378,51.876,1.482),(-.17,54.413,1.272),15.6,0),
 'overlook':((.306,54.854,1.673),(-.038,58.493,.712),16.1,0),
 'core':((-3.319,36.208,1.355),(2.374,36.19,1.166),16.8,0),
 'nodes':((-2.888,35.625,1.43),(-1.28,36.789,1.268),19,0),
 'grating':((.111,44.868,1.426),(-.04,46.481,-.057),17.3,0),
 'containment':((-4.529,35.734,1.395),(-4.501,37.46,1.127),16.04,0),
 'sealed':((-1.299,30.297,1.5),(-3.798,30.08,1.14),20.56,0),
 'dockopen':((5.727,30.071,1.377),(7.891,30.08,1.225),16.74,0),
 'service':((0,44.38,1.462),(0,49.128,1.156),14.7,0),
 'jump':((2.937,44.425,1.448),(-1.995,44.154,1.246),15,0),
 'ready':((-5.806,37.607,1.556),(-7.033,33.724,1.323),15.6,0),
 'docking':((5.791,31.567,1.41),(7.218,29.996,1.18),15.4,0),
 'eva':((-5.939,32.497,1.543),(-7.153,36.036,1.21),16.2,0),
 'suit':((5.812,34.98,1.612),(7.258,36.402,1.429),23,0),
 'airlock':((5.645,30.084,1.329),(7.893,30.08,1.191),14.9,0),
 'store':((-5.731,25.841,1.523),(-6.616,27.194,1.194),15,0),
 'arsenal':((5.858,34.723,1.479),(7.19,33.117,1.182),16,0),
 'drivefore':((-3.311,38.402,1.413),(.517,38.56,1.24),14.7,0),
 'jumpstatus':((-.092,38.181,1.43),(0,38.837,1.44),13.93,0),
 'plantstatus':((.064,45.741,1.493),(-.481,46.731,1.237),15,0),
 'plantcross':((-2.053,50.603,1.459),(-2.107,49.93,1.483),17,0),
 'torchroom':((5.793,52.503,1.476),(9.284,52.427,1.284),16.3,0),
 'torchservice':((-6.933,52.18,1.521),(-8.944,52.959,1.177),15.36,0),
 'torchface':((8.084,52.638,1.612),(9.705,52.385,1.266),19.4,0),
 'baylock':((-4.55,52.72,1.454),(-4.55,55.59,1.184),16,0),
 'rescuehatch':((-.276,25.217,1.096),(.096,25.849,2.4),16,0),
 'freightentry':((2.476,68.337,-.896),(4.61,69.554,-1.253),17.8,0),
 'ladder':((-5.88,40.847,1.435),(-5.88,39.34,1.125),15,0),
 'crown':((-5.828,37.273,3.733),(-5.891,45.454,3.461),14.85,0),
 'bilge':((5.842,49.156,-.839),(5.927,39.57,-1.088),15.6,0),
 'crossover':((5.819,36.222,3.642),(-3.993,36.204,3.532),15,0),
}
inside={
 'autodoctor':((-1.196,8.437,1.377),(-2.492,6.142,.816),19.84,0),
 'medical':((-1.318,9.043,1.564),(-2.125,5.602,1.255),17,0),
 'lab':((1.198,8.971,1.53),(2.115,5.836,1.209),16,0),
 'specimens':((1.242,5.106,1.464),(2.724,6.623,1.306),19,0),
 'clinic':((-.298,7.614,1.415),(-2.374,6.226,1.16),14,0),
 'liftbutton':((-.046,2.042,1.49),(.91,1.414,1.314),27.4,0),
 'lift':((.0,4.54,1.456),(0,1.72,1.111),14.7,0),
 'liftpanel':((-.464,2.909,1.569),(.85,1.636,1.157),14.2,0),
 'lock':((1.114,3.714,1.723),(-.49,1.638,1.24),14.9,0),
 'captain':((-1.362,20.031,1.604),(-3.982,18.527,1.123),14.3,0),
 'study':((-2.834,18.427,1.479),(-3.184,21.591,1.123),15.87,0),
 'captberth':((-2.819,18.449,1.508),(-4.113,16.923,.919),18.07,0),
 'captbath':((-1.747,19.116,1.361),(-1.718,16.489,1.083),16.34,0),
 'crew':((1.193,18.836,1.516),(4.103,18.911,1.126),14.681,0),
 'berths':((2.696,20.472,1.461),(4.148,17.776,1.105),16.175,0),
 'crewdesk':((3.342,17.593,1.357),(3.407,20.888,1.064),14.776,0),
 'crew2':((1.295,24.362,1.576),(4.441,24.203,1.156),16.5,0),
 'crew2desk':((3.225,22.609,1.469),(3.717,26.14,1.081),16.54,0),
 'guest':((-1.291,25.793,1.477),(-4.736,25.238,1.118),15.642,0),
 'guestnight':((-1.291,25.793,1.477),(-4.736,25.238,1.118),15.642,0),
 'guestbeds':((-2.327,25.74,1.179),(-5.084,24.585,1.271),18.35,0),
 'office':((-2.756,24.586,1.491),(-3.747,27.53,1.102),15.56,0),
 'guestentry':((-5.126,27.249,1.544),(-2.117,24.035,1.152),15.2,0),
 'bunks':((-2.975,24.782,1.258),(-5.09,24.52,1.178),15.48,0),
 'shower':((1.743,18.308,1.378),(1.758,16.233,1.112),12.26,0),
 'wet':((1.81,17.84,1.562),(1.682,16.357,.945),11.383,0),
 'head':((.43,27.93,1.527),(2.88,27.928,1.204),13.592,0),
 'headinside':((1.093,28.142,1.426),(2.352,27.5,1.071),11.743,0),
 'nameplate':((2.663,14.086,1.701),(4.444,14.731,1.532),36.85,0),
 'mess':((.782,15.594,1.469),(-1.266,11.76,1.239),15.4,0),
 'lounge':((-.737,10.834,1.466),(2.263,14.347,1.133),16,0),
 'galley':((1.57,14.798,1.573),(2.427,10.472,1.203),19.6,0),
 'seating':((-2.404,15.234,1.014),(-2.404,11.723,1.132),13.677,0),
 'wardroom':((-2.404,16.58,1.152),(-2.404,11.693,1.117),17.83,0),
 'table':((-.749,15.29,1.488),(-2.551,12.389,1.136),19.006,0),
 'diner':((-.551,14.934,1.283),(-2.416,11.821,1.066),17,0),
 'living':((.0,16.751,1.422),(0,11.4,1.207),12,0),
 'social':((.0,9.786,1.495),(0,14.559,1.206),12.7,0),
}
aft_cameras.update({
 'crossing':((4.93,25.78,1.52),(-3,25.78,1.3),19,0),
 'spine':((0,25.67,1.52),(0,19.5,1.246),17,0),
 'corridor':((-4.56,39.6,1.47),(-4.59,47.1,1.12),16,0),
 'bridge':((0,35.162,1.591),(0,27.741,1.245),16.2,0),
 'overview':((-.99,34.071,1.782),(.38,27.435,.97),15.37,0),
 'panoramic':((.867,30.63,1.604),(.431,27.246,1.224),15.65,0),
 'command':((0,32.983,1.764),(0,28.6,1.091),15.7,0),
 'helm':((-1.12,29.24,1.48),(-2.223,27.72,1.121),22,0),
 'stations':((0,25.572,1.535),(0,31.71,1.165),15.46,0),
 'portdoor':((-4.64,30.083,1.496),(0,30.088,1.217),19,0),
 'cinema':((-.661,31.796,1.872),(-.131,27.246,1.158),17.286,0),
 'exit':((1.137,30.124,1.495),(4.34,30.027,1.258),17.5,0),
 'deck':((2.203,33.524,1.682),(-1.234,29.267,1.083),16.47,0),
 'pilot':((1.085,31.282,1.587),(-1.697,28.594,.916),23.34,0),
 'watch':((.33,31.361,1.683),(-.193,27.41,1.125),14.77,0),
 'jumpclosed':((.078,30.51,1.89),(.012,33.95,1.078),15.66,0),
 'jumppair':((-1.211,31.96,1.493),(-2.215,34.02,1.141),24.36,0),
 'jumpopen':((.078,30.51,1.89),(.012,33.95,1.078),15.66,0),
 'flightdeck':((-2.235,33.694,1.937),(.132,29.58,1.052),14.6,0),
})
def translated(shot,amount=SHIFT,scale=1):
 a,b,f,roll=shot
 def shift(p):return (p[0],p[1]+amount,p[2])
 return shift(a),shift(b),f*scale,roll
# Cameras in the two rigid aft assemblies share the same datum as their geometry.
# Accommodation and forebody cameras already use ship coordinates.
inside.update({name:translated(cam) for name,cam in aft_cameras.items()})
cams={**inside,**sections.views,
 'drop':((-4.358,-4.373,-3.649),(-.1,2.456,-2.558),30,-.22),
 'liftground':((2.192,-3.814,-3.611),(.15,1.869,-3.462),36,0),
 'liftface':((.044,-2.993,-3.637),(.0,1.917,-3.56),37,0),
 'tread':((-.861,-1.08,-4.221),(.01,.441,-4.489),25,-.36),
 'apronLock':((-5.437,-5.78,-3.135),(-.012,3.096,-1.912),30,-.14),
 'shield':((-5.321,-6.771,-4.158),(-.053,2.517,-1.246),32,-.52),
 'sleeves':((-3.941,-2.333,-3.395),(0,2.01,-2.079),40.,0),
 'descent':((-4.169,-5.124,-3.017),(.18,2.384,-2.646),31.7,-.35),
 'foothold':((1.216,-2.427,-4.278),(-.139,.845,-3.934),31,-.16),
 'reach':((-1.347,-5.291,-4.19),(.1,1.346,-3.136),37,.14),
 'socket':((-1.06,.378,-4.65),(.0,2.396,-1.05),19.52,-7),
 'upLock':((-4.358,-4.373,-3.649),(-.1,2.456,-2.558),30,-.22),
 'midLock':((-4.358,-4.373,-3.649),(-.1,2.456,-2.558),30,-.22),
 'noseground':((-12.113,-10.312,-3.23),(-.868,4.62,-.441),31,0),
 'ahead':((0,-2.32,1.53),(0,-11,1.52),25.65,0),
 'vista':((5.533,18.1,5.673),(36,54.8,6.8),26,0),
 'vista2':((8.425,37.44,5.763),(33.871,62.897,9.211),27.4,0),
 'vista3':((-4.89,19.69,5.81),(-18.61,57.381,9.17),24,0),
 'vista4':((11.309,59.85,5.98),(39.4,45.65,9.214),23,-4),
 'vista5':((-28.721,61.3,4.31),(-.349,11.64,12.9),30,2),
 'feed':((0,0,0),(0,-10,0),18,0),
 'orbit':((-63,-36,54),(0,37,1.3),44,6),
 'wing':((-26.78,49.471,4.264),(-20.226,59.526,1.63),47.6,-6),
 'aperture':((-22.68,52.461,2.172),(-20.926,56.819,1.379),53.7,0),
 'wells':((-2.611,51.246,17.234),(.012,53.845,5.659),42.709,41),
 'hatches':((-2.611,51.246,17.234),(.012,53.845,5.659),42.709,41),
 'battery':((0,54,17.44),(0,54,0),44.216,0),
 'array':((-15.142,48.147,27.687),(.068,53.431,4.011),34.243,-4),
 'rear':((0,142,8),(0,64,4.67),45.8,0),
 'burn':((-53,123,27),(0,48,1.25),36,13),
 'pursuit':((-31.17,112.173,7.524),(0,57,.02),34,4),
 'trailing':((52,103,21.91),(0,53,2.6),39,-11),
 'patrol':((-43,-29,19),(0,29,1.4),39,-4),
 'glide':((46,-35,39),(0,32,1.3),42,-9),
 'survey':((-48,2,55),(0,37,2),32,-8),
 'scoop':((-30,21,4),(-10,43,2.2),48,-9),
 'outbound':((57,112,-14.32),(0,56,1.032),40,-6),
 'drift':((0,133,14.354),(0,58,1.269),44,-10),
 'ring':((-36.54,93.72,12.74),(-1.26,63.16,1.633),32,12),
 'landed':((-62,-33,13),(0,34,1.6),38,0),
 'dorsal':((0,42,128),(0,42,0),37,90),
 'belly':((-61,-29,-37),(0,37,0),36,6),
 'radome':((-6.521,-11.44,3.48),(-.489,-.12,1.455),36.14,-2),
 'sensorface':((-.154,-12.441,1.778),(0,-1.33,1.385),34.6,0),
 'chine':((-17.55,-1.11,2.65),(0,3.182,1.493),32.25,0),
 'foreline':((-.22,-11.73,12.41),(0,.16,1.8),36.3,0),
 'quarter':((-33.582,4.592,11.29),(-3.647,25.874,2.163),41.318,-6),
 'bow':((-14,-15,13),(-.2,7,2),39,-5),
 'ventral':((-17.92,89,-6.3),(-11.2,71.1,1),56,-8),
 'astern':((-18,123,-10),(0,53.2,1.6),36,-6),
 'apron':((32,-42,-2.4),(0,24,.32),44,0),
 'port':((-86,40,3),(0,39,1.37),32,0),
 'groundcrew':((1.535,75.52,-3.736),(4.06,75.45,-4.04),22.48,0),
 'approachramp':((-3.398,77.463,-3.367),(-2.379,70.772,-2.621),30.16,0),
 'marshal':((-10.066,16.227,-3.6),(-8.023,12.38,-3.899),33.37,0),
 'march':((-6.184,80.015,-3.391),(-1.41,66.671,-.982),24,-1),
 'sunrise':((-55,-6,21.337),(0,34,.682),32,0),
 'apronbow':((-24.221,-15.288,8.236),(.652,12.462,1.209),39,0),
 'parked':((-57,-40,5.921),(0,33.542,1.695),42,0),
 'jetty':((32.55,94.312,-1.73),(0,58.714,.913),32,0),
 'pier':((-3.131,78.311,-3.337),(0,66.127,-.682),20.5,0),
 'departure':((-32,89,-3.43),(1,58,.725),27,0),
 'low':((-25,-16,-3.44),(2,25,2.11),28,0),
 'undercarriage':((0,66.41,-4.339),(0,53.3,-3.32),17.83,0),
 'skids':((12.41,47.69,-4.18),(6.8,53.30,-3.49),27.8,0),
 'rampdeck':((.048,72.757,-3.441),(0,63.664,-.637),19.7,0),
 'boarding':((6.961,79.63,-3.267),(-.116,64.037,-.23),23,0),
 'ramp':((-18,100,-1.95),(1,64,.0),32,0),
}
for _angle in ('march','pier','approachramp','groundcrew','boarding','ramp','rampdeck','jetty','departure'):
 cams[_angle]=translated(cams[_angle])
cams['shutramp']=cams['midramp']=cams['loadramp']=((-6.25,86.9,-3.633),(.19,73.94,-1.972),28.397,0)
for _name in ('vista','vista2','vista3','vista4','vista5','wing','aperture','wells','hatches','battery','array','rear','burn','pursuit','trailing','scoop','outbound','drift','ring','quarter','ventral','astern','march','pier','approachramp','groundcrew','boarding','ramp','rampdeck','jetty','departure','undercarriage','skids','shutramp','midramp','loadramp'):
 cams[_name]=translated(cams[_name])
for _name in ('orbit','patrol','glide','survey','dorsal','landed','belly','apron','port','parked','sunrise','low'):
 cams[_name]=translated(cams[_name],SHIFT/2,.954)
cams.update({
 'cargoopen':((0,93.672,-.944),(0,77.318,-.569),23.85,0),
 'cargoclosed':((0,93.672,-.944),(0,77.318,-.569),23.85,0),
 'cargoarc':((-14.8,88.58,-2.677),(-5.017,77.93,-.668),29.32,0),
 'cargolane':((-6.02,82.381,-.838),(-6.03,75.346,-.889),24.41,0),
 'cargoback':((6.09,73.242,-.856),(6.239,78.781,-1.167),18.191,0),
 'cargostowed':((6.09,73.242,-.856),(6.239,78.781,-1.167),18.191,0),
 'cargowide':((-13.44,108.8,-1.684),(-1.33,72.641,.31),33.18,0),
})
trials={
 'scooping':cams['scoop'],
 'nosepad':((-6.78,24.77,-4.16),(0,31.5,-3.53),34.45,0),
 'sole':((-3.23,-2.928,-4.367),(0,2.01,-1.349),39.,3.5),
 'foredeck':((-6.64,9.92,9.13),(0,16.31,5.47),42.5,-4),
 'prow':((-12.6,-10.4,11.8),(0,13.2,4.015),34,-5.3),
 'rake':((-32.46,-27.84,15.248),(0,26.5,2.4),36,-4.5),
 'forebeam':((-17.2,11,8.564),(0,15.12,5.26),47,0),
 'flyover':((11.31,3.42,20.58),(0,16.125,4.12),49.2,4),
}
cams.update(trials)
# True stations for inspection of the tailplane, intake lip and pressure door.
cams.update({
 'sideaft':((-38.17,91.32,2.94),(0,73.6,5.82),33.2,0),
 'sternmark':((-3.26,94.02,4.986),(0,85.87,4.543),43.4,-.5),
 'rescuelid':((1.553,32.453,8.478),(0,29.775,5.033),42,-.75),
 'canisters':((.77,51.555,-4.488),(1.34,51.075,-3.131),27.,0),
 'refuel':((3.46,44.028,-4.513),(4.755,43.70,-2.811),25.0,0),
 'refuelprofile':((4.108,46.816,-3.385),(4.943,43.696,-2.828),43.55,1),
 'transom':((-12.935,109.74,3.8),(0,79.23,2.515),34.44,-1.6),
 'elevons':((-28.32,89.7,8.69),(-18.299,72.05,1.34),43.8,-4.36),
 'tailbelly':((-13.78,100.44,-6.93),(-.24,76.64,1.97),34.7,2.13),
 'stabilizers':((-28.24,99.6,14.865),(0,72.75,6.47),36.7,-3.9),
 'wingline':((-54.8,47.4,12.45),(0,53.72,4.82),26.05,.0),
 'winghead':((0,-45,7.58),(0,52,2.04),53,0),
 'intakeline':((-20.48,32.52,5.43),(-12.895,48.24,1.34),46.2,-2.8),
 'intakeside':((-22.917,53.51,2.787),(-12.895,48.24,1.295),41.6,0),
 'intakeopen':((-22.917,53.51,2.787),(-12.895,48.24,1.295),41.6,0),
 'intakepass':((-20.48,32.52,5.43),(-12.895,48.24,1.34),46.2,-2.8),
 'sealbay':((.01,72.417,-.771),(0,77.615,-.412),14.91,0),
 'sealaft':((.01,87.7,-3.554),(0,77.6,-1.006),34.01,0),
})
cams['canistersopen']=cams['canisters']
cams['refuelopen']=cams['refuelmid']=cams['refuel']
def camera(name,shot):
 a,b,lens,roll=shot
 c=bpy.data.cameras.new(name);o=bpy.data.objects.new(name,c);col('Cameras').objects.link(o)
 c.lens=lens;c.sensor_width=36;c.clip_end=100000;c.clip_start=.045
 if name in sections.views:c.type="ORTHO";c.ortho_scale=lens
 if name=="bridge":c.clip_start=1.402
 if name=="overview":c.clip_start=.4
 if name=="stations":c.clip_start=1.46
 if name=='living':c.clip_start=1.19
 if name=='social':c.clip_start=.663
 # Clear the jamb with the whole near plane still between the side walls.
 if name=='head':c.clip_start=.65
 if name=='shower':c.clip_start=.50
 if name=='wardroom':c.clip_start=1.407
 if name=='lift':c.clip_start=.993
 if name=='clinic':c.clip_start=1.156
 if name=='airlock':c.clip_start=.199
 if name=='arsenal':c.clip_start=1.423
 if name=='offload':c.clip_start=3.016
 o.location=MIRROR@V(a)
 q=(MIRROR@V(b)-o.location).to_track_quat('-Z','Y') @ Quaternion(Z,radians(roll))
 o.rotation_euler=q.to_euler()
 return o
def optics():
 t=bpy.data.node_groups.new('Lens • soft diffusion','CompositorNodeTree')
 t.interface.new_socket(name='Image',in_out='OUTPUT',socket_type='NodeSocketColor')
 scene.compositing_node_group=t
 source=t.nodes.new('CompositorNodeRLayers');source.location=(-360,0)
 gl=t.nodes.new('CompositorNodeGlare')
 gl.inputs['Type'].default_value='Fog Glow';gl.inputs['Quality'].default_value='High'
 gl.inputs['Size'].default_value=.37;gl.inputs['Strength'].default_value=.32
 gl.inputs['Threshold'].default_value=1.55
 t.links.new(source.outputs[0],gl.inputs[0])
 out=t.nodes.new('NodeGroupOutput');out.location=(330,0);t.links.new(gl.outputs[0],out.inputs[0])
def settings(args):
 optics()
 scene.render.engine='CYCLES';scene.render.resolution_percentage=100
 scene.render.resolution_x=args.width;scene.render.resolution_y=round(args.width*9/16)
 scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGB'
 scene.render.threads_mode='FIXED';scene.render.threads=args.threads
 scene.render.image_settings.color_depth='8'
 scene.render.image_settings.compression=18
 scene.cycles.samples=args.samples
 scene.cycles.use_denoising=True;scene.cycles.denoiser='OPENIMAGEDENOISE'
 scene.cycles.max_bounces=6;scene.cycles.diffuse_bounces=3;scene.cycles.glossy_bounces=3
 scene.cycles.transparent_max_bounces=8
 scene.cycles.sample_clamp_indirect=5;scene.cycles.blur_glossy=.6
 scene.cycles.use_adaptive_sampling=True;scene.cycles.adaptive_threshold=.011 if args.samples>=80 else .018
 scene.cycles.use_light_tree=True
 scene.render.use_persistent_data=True
 scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast'
 scene.view_settings.exposure=args.exposure
 if args.metal:
  d=bpy.context.preferences.addons['cycles'].preferences;d.compute_device_type='METAL';d.refresh_devices()
  for x in d.devices:x.use=x.type=='METAL'
  print('Metal devices',[(x.name,x.type,x.use) for x in d.devices],flush=True)
  assert any(x.use for x in d.devices)
  scene.cycles.device='GPU';scene.cycles.denoising_use_gpu=True
space_shots=(set(trials)-{'sole','nosepad'})|{'vista','vista2','vista3','vista4','vista5','feed','radome','quarter','wing','aperture','wells','hatches','battery','array','exhaust','bow','orbit','rear','burn','dorsal','belly','ventral','astern','survey','scoop','profile','glide','pursuit','ring','outbound','drift','trailing','patrol','limb','sundown','cold','portside'}
space_shots.update(('sternmark','rescuelid','sideaft','transom','elevons','tailbelly','sensorface','chine','foreline','stabilizers','wingline','winghead','intakeline','intakeside','intakeopen','intakepass'))
cams.update({
 'guardtop':((19.615,60.622,5.347),(16.603,64.301,3.493),42.,4.),
 'guardlow':((-20.496,58.116,-2.259),(-16.625,61.645,-.49),30.,-2.5),
 'guarddetail':((18.62,62.55,4.75),(16.62,64.364,3.825),46.,2.),
 'probeclose':((9.97,6.79,4.12),(6.345,5.812,3.176),40.1,8.),
 'orbitalrack':((-25.673,-4.66,10.736),(-3.291,10.286,2.496),34.36,4.6),
 'orbitalout':((-25.673,-4.66,10.736),(-3.291,10.286,2.496),34.36,4.6),
 'orbitalmid':((-14.298,4.722,8.007),(-3.48,9.312,3.156),31.63,-3.15),
 'orbitalprobe':((14.77,2.928,7.103),(6.042,8.95,3.125),35.25,-4.77),
 'orbitalpair':((-.012,-14.45,17.9),(0,5.57,2.16),28.85,0),
 'quadrack':((-3.19,28.643,8.681),(0.,24.329,4.89),38.,-9.),
 'quadout':((-5.07,30.31,11.81),(0,24.1,6.622),22.5,-4.),
 'quadflight':((1.713,19.404,8.619),(1.4,21.991,7.843),48.,7.),
 'bays':((16.618,70.453,22.944),(0,65.008,5.25),34.17,2),
 'baydoors':((-13.176,70.513,25.972),(0.,64.713,5.917),33.17,-6),
 'payload':((4.157,71.384,13.698),(0,65.2,6.04),45.,-13),
 'baya':((2.74,44.09,10.32),(.15,56.2,6.17),41.5,-1.),
 'wingroot':((-12.06,53.52,12.27),(-8.24,60.76,4.39),37.,-4.),
 'exhaust':((-23.9,87.4,8.59),(-12.1,79.,1.75),34.,0),
 'overhaul':((6.51,56.3,12.353),(.025,49.51,5.794),35.,-4),
 'overhaulopen':((4.635,54.491,14.39),(.15,49.028,6.432),23.5,7.),
 'rescuedeck':((-.493,35.768,1.788),(0,34.454,.014),27.3,0),
 'rescueopen':((.196,34.872,1.474),(0,34.446,-.441),24.,0),
 'lifeboat':((-.014,35.633,-.869),(.052,34.186,-1.293),12.38,0),
 'eject':((11.974,21.591,-9.775),(.002,34.521,-5.316),38.5,-7),
 'capsule':((5.89,27.431,-4.683),(0.,34.505,-7.52),39.,-4.),
 'bellyseal':((-3.674,29.444,-8.207),(0,34.144,-2.552),35.67,0),
})
cams.update({
 'roofdeck':((1.621,32.384,8.063),(0,29.775,5.055),34.8,0),
 'rooftransfer':((-2.734,29.76,1.439),(0,29.79,1.63),17.4,0),
 'supplies':((-6.113,44.265,1.6),(-7.397,47.226,1.24),16.1,0),
 'drones':((5.791,31.345,1.451),(6.484,29.914,1.286),16.,0),
 'tailtrunk':((-4.53,63,5.303685),(-4.53,72,5.153),14.2,0),
 'bowtrunk':((0,14.779,3.667),(0,7.513,3.487),15.,0),
 'apronkeel':((2.876,8.238,-3.905),(.087,4.012,-1.352),19.53,0),
 'gantry':((-.337,62.362,.47),(.271,67.451,3.782),14.9,0),
 'liftview':((-.05,29.772,3.707),(.06,29.88,5.11),14.5,0)
})
inside.update({key:cams[key] for key in ('supplies','drones','tailtrunk','bowtrunk','gantry','liftview','rooftransfer')})
cams['guardclosed']=cams['guardtop']
inside.update({key:cams[key] for key in ('rescuedeck','rescueopen','lifeboat')})
space_shots.update(('probeclose','orbitalrack','orbitalout','orbitalmid','orbitalprobe','orbitalpair'))
space_shots.update(('eject','capsule','bellyseal','bays','baya','wingroot','baydoors','payload','overhaul','overhaulopen'))

def interiors():
 passages.forepass();living.mess();quarters.quarters();quarters.wash()
 science.medical();science.lab();science.lift()
 with frame((0,SHIFT,0)):
  command.bridge();passages.sidepass();eva.build();tubes.build()
  systems.avionics();systems.major();workshop.workshop();hangar.build()
 with loft_section():structure.build()
 import tank_art
 tank_art.build()
 gates.build()
def exterior(flight,turret=True,*,exchange=False):
 with loft_section():
  hull.exterior(flight,exchange=exchange);armour.detail();trim.detail();fairings.build();undercarriage.gear(flight)
 import escape,stabilizers,mission
 escape.build()
 mission.machinery();mission.shoulders();mission.orbital();mission.atmosphere()
 import watchposts
 watchposts.build()
 stabilizers.build()
 if turret:
  import foredeck
  foredeck.build()
def watch_lighting():
 # Keep the windows, flight screens and edge lights readable, but confine
 # overhead fixtures to the desks and deck below them. A tighter area source
 # concentrates its flux, so trim its watts as well as its spread.
 for obj in scene.objects:
  if obj.type!='LIGHT' or not any(c.name.startswith(('Crew deck','Machinery','Vehicle deck','Accommodation')) for c in obj.users_collection):continue
  lamp=obj.data;name=lamp.name.split('.')[0]
  if lamp.type=='SPOT':
   cabin=name.startswith(('Quarters','Office','Berth'))
   lamp.energy*=.931 if cabin else .78
   lamp.spot_size*=.89 if cabin else .82
   lamp.spot_blend=.84
  elif lamp.type=='POINT':lamp.energy*=.64
  elif lamp.type=='AREA':
   if name in ('Overhead','Cabin blade'):
    cabin=any('Accommodation' in c.name for c in obj.users_collection)
    gain,angle=(.367,98) if cabin else (.309,88)
   elif name in ('Guest berth glow','Berth reading cove','Quarters bed canopy'):gain,angle=.77,134
   elif name=='Bridge seat wash':gain,angle=.542,96
   elif 'pool' in name.lower() or name in ('Inspection','Diagnostic','Galley preparation'):gain,angle=.574,104
   elif 'panorama' in name or 'screen' in name:gain,angle=.455,148
   else:gain,angle=.542,124
   lamp.energy*=gain;lamp.spread=radians(angle)
 # Opal diffusers also illuminate the cabin directly in Cycles. Dim the
 # strips separately so the small navigation and door indicators stay bright.
 for key,level in {'whiteL':.49,'softL':.62,'warmL':.64,'silkL':.58,'coveL':.64}.items():
  mat=bpy.data.materials.get(key)
  if mat:
   for node in mat.node_tree.nodes:
    if node.type=='EMISSION':node.inputs[1].default_value*=level
def build(name,args):
 t=time.time()
 bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
 if args.stage=='auto':
  args.stage='cutaway' if name in sections.views else 'inside' if name in inside else 'orbit' if name in space_shots else 'pad'
 if args.stage in ('inside','pad','master','flight','cutaway'):interiors()
 # The sealed ramp and cargo leaves are part of the flight hull. They
 # appear through the workshop windows even on an interior-only exposure.
 if name!='feed' and args.stage in ('inside','pad','master','flight','orbit','cutaway'):
  exterior(args.stage in ('inside','flight','orbit'),getattr(args,'foredeck',True))
 if args.stage=='orbit':gates.build(outer_only=True)
 if args.stage=='cutaway':sections.setup(name)
 elif args.stage in ('orbit','flight'):places.space(name,args.lighting)
 elif args.stage in ('pad','master'):places.runway(args.sky)
 else:
  scene.world=bpy.data.worlds.new('Interior');scene.world.color=(.012,.026,.046)
 print('Generated',len(data),'batches',sum(len(v[0]) for v in data.values()),'verts',time.time()-t,flush=True)
 if 'guardlow' in (getattr(args,'shots',None) or (name,)):
  part('Outpost / Apron bounce')
  light('Apron bounce',(-19.1,59,-2.97),(-16.61,61.9,-.528),460,(.89,.93,1),3.4)
  light('Apron return',(-13.24,63.46,-2.144),(-16.61,61.9,-.528),287,(1,.78,.6),1.74)
 bake(material)
 if args.stage in ('inside','flight','pad','master'):watch_lighting()
 outfitting.attach_lids()
 cargo_hatches.attach()
 folding.attach()
 gates.attach()
 scoops.attach()
 fuel_hatches.attach()
 import mechanisms
 mechanisms.attach()
 gates.pose()
 drop.attach()
 rooflift.attach()
 rooflift.pose(0)
 if args.stage in ('pad','master'):
  import ramp_motion
  ramp_motion.attach()
 drop.pose(1 if args.stage in ('pad','master') or name in ('liftcut','section','sectionfore') else 0)
 if args.stage=='cutaway':sections.clip(name)
 print('Baked',round(time.time()-t,2),flush=True)
def run():
 p=argparse.ArgumentParser()
 p.add_argument('shots',nargs='+');p.add_argument('--width',type=int,default=1024)
 p.add_argument('--samples',type=int,default=12);p.add_argument('--threads',type=int,default=20)
 p.add_argument('--exposure',type=float,default=0);p.add_argument('--metal',action='store_true')
 p.add_argument('--lighting',choices=['survey','dawn','polar','transit'],default='survey')
 p.add_argument('--sky',choices=['day','dusk','night','field'],default='dusk')
 p.add_argument('--stage',choices=['auto','inside','pad','master','orbit','flight','cutaway'],default='auto')
 p.add_argument('--foredeck',action=argparse.BooleanOptionalAction,default=True,help='Show the twin mount or render a bare deck for comparison')
 p.add_argument('--out',default='work');p.add_argument('--save',default='');p.add_argument('--skip-render',action='store_true')
 p.add_argument('--clip-as',choices=tuple(sections.views),help='Keep the original section plane when resuming a camera group')
 p.add_argument('--linear',action='store_true',help='Write composited scene-linear half EXR negatives for the print pass')
 args=p.parse_args();settings(args)
 if args.linear:
  fmt=scene.render.image_settings
  fmt.file_format='OPEN_EXR';fmt.color_depth='16';fmt.color_mode='RGB';fmt.exr_codec='ZIP'
  scene.cycles.denoising_input_passes='RGB_ALBEDO_NORMAL'
  scene.cycles.denoising_prefilter='ACCURATE'
  scene.cycles.adaptive_min_samples=min(16,args.samples)
 if args.clip_as and args.stage!='cutaway':p.error('--clip-as requires --stage cutaway')
 build(args.clip_as or args.shots[0],args)
 bounce=bpy.data.collections.get('Outpost / Apron bounce')
 for name in args.shots:
  if bounce is not None:bounce.hide_render=name!='guardlow'
  # Preserve detail in the shaded skid wells without brightening the apron views.
  scene.view_settings.exposure=args.exposure+(.6 if name in ('skids','undercarriage','sole','refuel','refuelopen','refuelmid','refuelprofile','canisters','canistersopen') else 0)
  scene.render.resolution_y=round(args.width*sections.ratios.get(name,9/16))
  rooflift.pose({'rooftransfer':.276,'roofdeck':1}.get(name,0))
  if args.stage in ('pad','master'):drop.pose({'upLock':0,'sole':0,'shield':0,'socket':0,'midLock':.574}.get(name,1))
  if args.stage in ('pad','master'):
   import ramp_motion
   ramp_motion.pose({'shutramp':0,'midramp':.5,'sealbay':0,'sealaft':0}.get(name,1))
  import mechanisms
  import mission
  mechanisms.pose(mission.photograph(name))
  outfitting.doors(1 if name in ['wells','battery','opencut','baydoors'] else 0)
  folding.pose(bunks=int(name in ('guestnight','bunks','guestbeds','cabinplan')),seats=int(name in ('auxopen','jumpopen','jumppair')))
  cargo_hatches.pose(1 if name in ('cargoopen','cargoarc','cargolane','cargoback','cargowide','loadcut') else 0)
  gates.pose(closed={'fwdP','fwdS','innerS','lockS'} if name in {'containment','dockopen'} else {'bridgeP'} if name=='sealed' else {'baylockS'} if name=='stairs' else (),
             opened={'outerS'} if name=='dockopen' else {'storeP1'} if name=='store' else {'shaftP1'} if name=='ladder' else {'stairS'} if name=='stairs' else {'storeS4','storeP4'} if name.startswith('torch') else ())
  scoops.pose(int(name in ('scooping','intakeopen','intakepass')))
  if not args.skip_render:
   fuel_hatches.pose({'canistersopen':1.,'refuelopen':1.,'refuelmid':.66}.get(name,0) if args.stage in ('pad','master') else 0)
  scene.camera=camera(name,cams[name])
  image=ROOT/'renders'/args.out/(name+('.exr' if args.linear else '.png'))
  output=image.with_suffix('.pending.exr') if args.linear else image
  scene.render.filepath=str(output)
  places.planet(scene.camera)
  if not args.skip_render:
   t=time.time();bpy.ops.render.render(write_still=True)
   if args.linear:output.replace(image)
   print('RENDER',name,time.time()-t,flush=True)
 if args.save:
  import edition
  edition.save(args)
if __name__=='__main__':
 run()
 if sys.platform=='darwin':
  sys.stdout.flush();sys.stderr.flush();os._exit(0)
