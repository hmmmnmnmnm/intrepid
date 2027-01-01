"""Surface library for Intrepid. Albedo values here are sRGB; node colours are linear."""
from kit import *
from functools import lru_cache
def rgb(c):
 if isinstance(c,str):
  vals=[int(c[j:j+2],16)/255 for j in [0,2,4]]
  return tuple((a/12.92 if a<.04045 else ((a+.055)/1.055)**2.4) for a in vals)
 return c
# colour, metalness, roughness, weathering
PAINT={
 'creamTin':('b8a386',.37,.397,.63),'linen':('dbcdb9',.19,.391,.61),'joinery':('aaa6a1',.41,.401,.76),
 'slate':('45464a',.384,.46,.84),'aniline':('302824',.031,.466,.689),
 'burnt':('98503a',.217,.341,.89),'basaltMat':('2c2a2c',.092,.698,.914),
 'stitch':('a79e85',.03,.7,.38),'strapwelt':('786654',.015,.64,.61),'bolster':('343536',.045,.519,.724),
 'nonslip':('393e44',.49,.43,1),
 'mirror':('e1e4e5',.99,.032,0),'porcelain':('dcdfdb',.22,.32,.67),'shell':('bec8ce',.35,.36,.87),'chalk':('e3e2d7',.27,.34,.85),
 'tile':('909fa8',.44,.38,1),'silt':('727d84',.59,.37,1),'iron':('485361',.63,.37,.97),
 'metal':('596572',.76,.33,1),'rim':('a7b1b8',.84,.27,.65),'nickel':('c8c9c6',.9,.24,.72),
 'titanium':('757674',.87,.28,1),'steel':('424854',.85,.31,.93),'black':('222730',.48,.39,.94),
 'blueblk':('1a2431',.54,.34,.85),'carbon':('181d23',.35,.46,.83),'void':('0a0f14',.12,.57,.56),
 'rubber':('1c1e20',.05,.6,.66),'grip':('313439',.09,.53,.86),'safety':('efa638',.25,.37,.75),
 'orange':('e75720',.29,.34,1),'ember':('a93515',.4,.38,.86),'red':('b52622',.26,.35,.83),
 'brass':('bd8752',.78,.33,.9),'cu':('ad5b32',.75,.33,.78),'teal':('197379',.37,.37,.85),
 'navy':('2b4152',.4,.32,.65),'blue':('256597',.35,.29,.75),'ice':('ace0e3',.18,.29,.46),
 'milk':('e7e6db',.08,.36,.5),'wall':('bbc1bf',.22,.38,.62),'wall2':('8a99a1',.34,.37,.82),
 'paint':('f6f3df',.04,.44,.27),'ink':('151d25',.18,.45,.27),'deck':('414957',.46,.43,1),
 'walk':('555c64',.32,.46,1),'resin':('344452',.2,.42,.71),'strap':('393839',.02,.76,.75),
 'tan':('a56943',.03,.6,.53),'leather':('302e2e',.04,.44,.6),'cushion':('43555d',.03,.62,.74),
 'moss':('365555',.02,.71,.71),'bedding':('8c9d9d',.01,.84,.42),'cloth':('ded8c8',.01,.86,.32),
 'olive':('525847',.38,.45,.8),'olive2':('6a705e',.31,.46,.9),'wood':('a27550',.01,.42,.55),
 'panelglass':('0c2230',.58,.115,.15),'visor':('0f283d',.78,.1,.13),'sensor':('14202d',.56,.145,.25),
 'gold':('dda051',.82,.23,.41),'ceramic':('2a3035',.3,.55,1),'ceramic2':('454142',.42,.53,1),
 'concrete':('858384',.09,.6,1),'dust':('7e6c5c',.01,.8,1),'rock':('574e4a',.02,.83,1),
 'leaf':('43765c',.01,.53,.47),'skin':('bc8360',.01,.54,.3)
}
# Finishes on equipment that leaves the ship. The prefix picks the kind of wear:
# (chip threshold, grease, mud, height of the finished deck below the part).
SERVICE={'bot':(.588,1.,0.,0.),'truck':(.582,.45,1.,-2.466)}
# Nothing chips on glass or rubber, but both still collect dirt.
SOFT_WEAR=set('visor panelglass sensor rubber grip strap'.split())
WORN=set('porcelain shell chalk tile iron metal rim nickel titanium steel black blueblk carbon resin safety orange ember brass navy olive olive2 paint ink wood'.split())|SOFT_WEAR
def plain(key):
 """The as-new finish under a worn one."""
 head,_,tail=key.partition('.')
 return tail if head in SERVICE else key
def service(g,bs,kind,key,wear,metal):
 """Chips on edges and faces, handling grease, road mud and run marks over a finished surface."""
 f=g.math;threshold,grease,mud,ground=SERVICE[kind]
 pos=g.node('TexCoord',output='Object')
 def blend(t,a,b):return f('MULTIPLY_ADD',t,f('SUBTRACT',b,a),a)
 def old(name):
  s=bs.inputs[name];return s.links[0].from_socket if s.links else s.default_value
 col,rough=old('Base Color'),old('Roughness');bare=metal
 col=col if hasattr(col,'node') else tuple(col)
 broad=g.noise(pos,5.3,4,.62,.3);fine=g.noise(pos,47 if kind=='bot' else 24,5,.72,.5)
 if key not in SOFT_WEAR:
  facing=g.node('NewGeometry',output='Normal')
  edge=g.node('VectorMath',{0:g.node('Bevel',{'Radius':.006 if kind=='bot' else .014},samples=4),1:facing},output='Value',operation='DOT_PRODUCT')
  edge=f('MULTIPLY',f('SUBTRACT',1,edge),2.6,0,True)
  field=f('MULTIPLY_ADD',edge,.44,f('ADD',f('MULTIPLY',fine,.62),f('MULTIPLY',broad,.38)))
  primer=f('MULTIPLY',f('SUBTRACT',field,threshold-.022),42,0,True)
  chip=f('MULTIPLY',f('SUBTRACT',field,threshold),48,0,True)
  # Long, shallow scores. Stretch one noise field hard along a skewed axis.
  score=g.noise(g.vector('MULTIPLY',g.node('VectorRotate',{'Vector':pos,'Axis':(.3,.5,.8),'Angle':.7}),(3.1,210,190)),1.0,2,.5)
  score=f('MULTIPLY',f('SUBTRACT',score,.615),13,0,True);score=f('MULTIPLY',score,f('MULTIPLY',f('SUBTRACT',broad,.44),7,0,True))
  col=g.mix(f('MULTIPLY',primer,.85),col,color('6d4a32' if kind=='truck' else '4a4f55'))
  col=g.mix(chip,col,color('8b8f90' if kind=='bot' else '77766f',.62))
  col=g.mix(f('MULTIPLY',score,.55),col,color('979b9b',.7))
  metalness=f('MAXIMUM',metal,f('MULTIPLY',chip,.86));g.set(bs,'Metallic',metalness)
  rough=blend(chip,rough,.39)
 if grease:
  # Oily hand-height smears that settle around joints and under ledges.
  hold=g.noise(pos,8.5 if kind=='bot' else 2.7,6,.74,.35)
  runs=g.noise(g.vector('MULTIPLY',pos,(34,34,2.1)),1,3,.55)
  smear=f('MULTIPLY',f('MULTIPLY',f('SUBTRACT',hold,.455),6.2,0,True),grease*.66)
  runs=f('MULTIPLY',f('MULTIPLY',f('SUBTRACT',runs,.50),6,0,True),.46)
  nook=f('MULTIPLY',f('SUBTRACT',1,g.node('AmbientOcclusion',{'Distance':.035 if kind=='bot' else .12},output='AO',samples=4)),.75)
  dirt=f('MAXIMUM',f('MAXIMUM',smear,runs),nook)
  col=g.mix(dirt,col,color('231d18'));rough=blend(f('MULTIPLY',dirt,.6),rough,.56)
 if mud:
  z=g.make('SeparateXYZ');g.set(z,0,pos)
  height=f('SUBTRACT',z.outputs[2],ground)
  splash=g.noise(pos,11,6,.74,.6)
  low=f('MULTIPLY_ADD',height,-.62,f('MULTIPLY_ADD',splash,2.6,f('MULTIPLY_ADD',broad,1.2,-1.26)),True)
  n=g.make('SeparateXYZ');g.set(n,0,g.node('NewGeometry',output='Normal'))
  dust=f('MULTIPLY',f('MULTIPLY',n.outputs[2],f('MULTIPLY_ADD',broad,1.1,-.24),0,True),.62)
  cake=f('MULTIPLY',f('MAXIMUM',low,dust),(.38 if key in SOFT_WEAR and key!='rubber' else .84)*mud)
  col=g.mix(cake,col,g.mix(splash,color('54432f'),color('8d7759')));rough=blend(cake,rough,.93)
  m=bs.inputs['Metallic'];g.set(bs,'Metallic',f('MULTIPLY',m.links[0].from_socket if m.links else m.default_value,f('SUBTRACT',1,cake)))
  g.set(bs,'Coat Weight',0.)
 g.set(bs,'Base Color',col);g.set(bs,'Roughness',rough)
EMIT={
 'carDeck':((.14,.79,.93),1.79),'carSurface':((.36,1,.82),1.81),
 'carReady':((.065,.93,.71),3.2),'carTravel':((1,.52,.059),1.64),
 'silkL':((1,.77,.613),3.21),'coveL':((1,.529,.228),2.68),
 'whiteL':((.88,.96,1),11),'softL':((.87,.94,1),3.2),'warmL':((1,.61,.32),7.5),
 'amberL':((1,.255,.032),6),'goldL':((1,.47,.06),3),'redL':((1,.028,.008),8),
 'navR':((1,.005,.001),56),'navG':((.015,1,.34),50),'navW':((.63,.87,1),70),
 'cyanL':((.03,.69,1),6),'tealL':((.035,1,.69),4),'blueL':((.055,.27,1),8),
 'led':((.065,.55,1),2.4),'dim':((.11,.36,.55),1.25),'sign':((.79,.9,1),1.6),
 'core':((.15,.63,1),10),'jet':((.041,.382,1),9.7),'torch':((.022,.411,1),3.24),'collar':((.006,.147,.71),1.36),'star':((.86,.9,1),5),
}
# Copper, blue and green fibre traffic channels in the avionics core.
for channel in range(16):
 c=(1.,.36,.05) if channel in (3,13) else (.058,.57,1.) if channel%3==1 else (.043,1.,.537)
 EMIT['busLed'+str(channel)]=(c,3.9)
class Tree:
 def __init__(self,t):self.t=t;t.nodes.clear();self.count=0
 def make(self,typ,**kwargs):
  n=self.t.nodes.new('ShaderNode'+typ);n.location=(-1550+235*(self.count%7),-360*(self.count//7));self.count+=1
  for k,v in kwargs.items():setattr(n,k,v)
  return n
 def set(self,n,k,v):
  if hasattr(v,'node'):self.t.links.new(v,n.inputs[k])
  else:n.inputs[k].default_value=v
  return n
 def node(self,typ,vals={},output=0,**kwargs):
  n=self.make(typ,**kwargs)
  for k,v in vals.items():self.set(n,k,v)
  return n.outputs[output]
 def math(self,op,a,b=0,c=0,clamp=False):
  return self.node('Math',{0:a,1:b,2:c},operation=op,use_clamp=clamp)
 def vector(self,op,a,b):return self.node('VectorMath',{0:a,1:b},operation=op)
 def mix(self,f,a,b,op='MIX'):return self.node('MixRGB',{0:f,1:a,2:b},blend_type=op)
 def noise(self,v,scale,detail=3,rough=.6,dist=0):return self.node('TexNoise',{0:v,'Scale':scale,'Detail':detail,'Roughness':rough,'Distortion':dist})
 def image(self,path,coord=None,box=False,non=False):
  im=bpy.data.images.load(str(path),check_existing=True)
  if non:im.colorspace_settings.name='Non-Color'
  n=self.make('TexImage',image=im)
  if box:n.projection='BOX';n.projection_blend=.16
  if coord is not None:self.set(n,0,coord)
  return n.outputs[0]
 def ramp(self,f,pairs):
  n=self.make('ValToRGB');els=n.color_ramp.elements
  for i,(t,c) in enumerate(pairs):
   e=els[i] if i<2 else els.new(t);e.position=t;e.color=(*rgb(c),1)
  self.set(n,0,f);return n.outputs[0]
def color(c,scale=1):return (*[i*scale for i in rgb(c)],1)
@lru_cache(None)
def material(key):
 m=bpy.data.materials.new(key);m.use_nodes=True
 worn=key!=plain(key) and key.partition('.')[0];key=plain(key)
 g=Tree(m.node_tree)
 surface=g.make('OutputMaterial')
 def emit(c,strength):
  g.set(surface,0,g.node('Emission',{0:c,1:strength}))
 if key=='surfaceSuit':
  import atelier_suit
  atelier_suit.material(g,surface)
  return m
 if key.startswith('hull.'):
  from alloys import finish
  return finish(key[5:],g,surface,m)
 if key in EMIT:
  c,w=EMIT[key];emit((*c,1),w);m.diffuse_color=(*c,1)
  if key.startswith('busLed'):
   phase=int(key[6:])
   # Keep the same bus rhythms in the editable scene and realtime model.
   strength=surface.inputs[0].links[0].from_node.inputs[1]
   drv=strength.driver_add('default_value').driver
   drv.expression=f'{w} if sin(frame*{(.173+.037*phase):.4f}+{phase*13})+.52*sin(frame*{(.671+.029*phase):.4f}+{phase})>.17 else .148'
  return m
 if key.startswith('lcd.'):
  a=g.image(ASSETS/(key+'.png'))
  if key.startswith('lcd.console') or key in ('lcd.overhead','lcd.limits','lcd.trim'):
   # Black bonded glass with a low-reflectance coating. A broad cove
   # reflection remains at glancing angles without a second coplanar pane.
   g.set(surface,0,g.node('BsdfPrincipled',{'Base Color':(.002,.004,.006,1),'Specular IOR Level':.16,
            'Roughness':.285,'Emission Color':a,'Emission Strength':1.72}))
  else:emit(a,1.396 if key=='lcd.track' else 2.25)
  m.diffuse_color=(.02,.19,.37,1);return m
 if key in ('glass','canopy'):
  shader=g.node('BsdfPrincipled',{'Base Color':(.32,.47,.56,1),'Metallic':.21,'Roughness':.16})
  g.set(surface,0,g.node('MixShader',{0:.105 if key=='glass' else .36,1:g.node('BsdfTransparent',{0:(.88,.96,.99,1)}),2:shader}))
  m.diffuse_color=(.145,.31,.36,.23);return m
 if key=='arc':
  from nozzle import discharge
  discharge(g,surface);m.diffuse_color=(.022,.341,.921,1);return m
 if key in ('plume','plume2'):
  from nozzle import flux
  flux(key,g,surface);return m
 if key in ('planet','air','flare','nebula','mist'):
  from places import special
  special(key,g,surface,m);return m
 c,metal,r,wear=PAINT[key]
 m.diffuse_color=color(c);m.roughness=r;m.metallic=metal
 bs=g.make('BsdfPrincipled');g.set(surface,0,bs.outputs[0])
 g.set(bs,'Metallic',metal)
 pos=g.node('TexCoord',output='Object')
 rough=1;col=color(c)
 if key in ('rock','dust','concrete','wood'):
  name={'rock':'rocky_terrain_02','dust':'rocky_terrain_02','concrete':'hangar_concrete_floor','wood':'wood_table_001'}[key]
  scale={'rock':.09,'dust':.24,'concrete':.115,'wood':.56}[key]
  v=g.vector('MULTIPLY',pos,(scale,scale,scale))
  diff=g.image(ASSETS/(name+'_Diffuse.jpg'),v,True)
  rough=g.image(ASSETS/(name+'_Rough.jpg'),v,True,True)
  col=g.mix(.82,col,diff)
  if key=='concrete':
   col=g.mix(.74,col,(.123,.149,.178,1),'MULTIPLY')
   water=g.noise(g.vector('MULTIPLY',pos,(.027,.057,.44)),2.78,6,.685,.42)
   wet=g.math('MULTIPLY_ADD',water,7.57,-3.95,True)
   chip=g.image(ASSETS/'SurfaceImperfections015_2K-JPG_Color.jpg',g.vector('MULTIPLY',pos,(.22,.19,.4)),True,True)
   rough=g.math('MULTIPLY_ADD',rough,.725,g.math('MULTIPLY_ADD',chip,.33,.172))
   rough=g.math('MULTIPLY_ADD',wet,-.234,rough)
   col=g.mix(.731,col,g.math('MULTIPLY_ADD',chip,-.816,1.33),'MULTIPLY')
   col=g.mix(wet,col,(.71,.742,.79,1),'MULTIPLY')
   diff=g.mix(.66,diff,g.math('MULTIPLY_ADD',chip,.67,g.math('MULTIPLY',g.noise(pos,54.,3,.55),.277)))
   g.set(bs,'Coat Weight',g.math('MULTIPLY_ADD',wet,.41,.023))
   g.set(bs,'Coat Roughness',g.math('MULTIPLY_ADD',wet,-.25,.335))
  if key=='rock':
   col=g.mix(.91,col,(.459,.383,.338,1),'MULTIPLY')
   strata=g.noise(g.vector('MULTIPLY',pos,(.007,.007,.37)),1.67,5,.64,.11)
   col=g.mix(.665,col,g.ramp(strata,[(.221,'45342d'),(.519,'baa88d'),(.582,'99796d'),(.66,'eacdaa')]),'MULTIPLY')
   fade=g.math('DIVIDE',g.node('CameraData',output='View Distance'),1400,clamp=True)
   haze=g.math('POWER',fade,.986)
   g.set(bs,'Emission Color',(.171,.196,.269,1));g.set(bs,'Emission Strength',haze)
  g.set(bs,'Roughness',g.math('MULTIPLY',rough,.837 if key=='concrete' else .9))
  g.set(bs,'Normal',g.node('Bump',{'Height':diff,'Strength':.52,'Distance':.23 if key=='rock' else .007 if key=='concrete' else .035}))
 else:
  # Surface breakup at paint, tool and handling scales
  fabric=key in ('aniline','bedding','cloth','cushion','moss','strap','tan','leather','bolster','strapwelt')
  co=g.vector('MULTIPLY',pos,(.55,.55,.55) if fabric else (.117,.117,.117))
  grime=g.image(ASSETS/'brown_leather_Rough.jpg',co,True,True) if fabric else g.noise(pos,14,5,.73,.62)
  if not fabric:
   stretched=g.vector('MULTIPLY',pos,(1.15,1.15,28))
   grain=g.noise(stretched,6.4,3,.6,.26)
   grime=g.mix(.33,grime,grain)
  mask=g.noise(pos,3.6 if fabric else 1.3,4,.63)
  detail=g.noise(pos,205 if fabric else 95,2,.64)
  variation=g.math('MULTIPLY_ADD',mask,.66*wear,1-.33*wear)
  col=g.mix(1,col,variation,'MULTIPLY')
  col=g.mix(.43*wear,col,grime,'MULTIPLY')
  t=g.math('MULTIPLY_ADD',grime,.4*wear,r-.29*wear)
  g.set(bs,'Roughness',g.math('MAXIMUM',.092,g.math('MULTIPLY_ADD',detail,.14,t if not isinstance(t,float) else t)))
  if fabric:
   g.set(bs,'Sheen Weight',.17)
  if key in ('linen','shell','chalk','orange','navy','porcelain','blueblk','visor','panelglass','sensor','teal','gold'):
   g.set(bs,'Coat Weight',.35);g.set(bs,'Coat Roughness',.19 if key not in ('sensor','visor','panelglass') else .085)
  # Tiny relief on the enamel and a stronger grain on the textiles
  if key not in ('panelglass','visor','sensor','ink','paint'):
   bump=g.node('Bump',{'Height':g.mix(.48,grime,detail),'Strength':.44 if fabric else .26,'Distance':.002 if fabric else .0018})
   g.set(bs,'Normal',bump)
 if key in ('basaltMat','slate','joinery','linen','nonslip','deck','grip','walk','wall2','wall','iron','black','metal','resin','silt','orange'):
  pool=key in ('basaltMat','nonslip','deck','walk')
  # Wear stays at hand and boot scale. Furniture gets far less of it than the deck.
  soft=key in ('slate','joinery','linen','black','iron','wall','wall2','resin')
  scale=1.9 if pool else 2.7
  co=g.vector('MULTIPLY',pos,(scale,scale,scale*.88))
  sheet=g.image(ASSETS/'SurfaceImperfections015_2K-JPG_Color.jpg',co,True,True)
  streak=g.image(ASSETS/'Metal050B_2K-JPG_Roughness.jpg',g.vector('MULTIPLY',pos,(1.35,.93,1.71)),True,True)
  occlusion=g.node('AmbientOcclusion',{'Distance':.106},output='AO',samples=2)
  f=g.math
  col=g.mix(1,col,f('MULTIPLY_ADD',occlusion,.378,.622),'MULTIPLY')
  col=g.mix(1,col,f('MULTIPLY_ADD',sheet,-.2 if soft else -.31,1.07 if soft else 1.11),'MULTIPLY')
  col=g.mix(.085 if pool else .018 if soft else .045,col,f('MULTIPLY_ADD',streak,6.64,-.948,True),'ADD')
  if key in ('nonslip','basaltMat'):
   relief=g.image(ASSETS/'metal_plate_Rough.jpg',g.vector('MULTIPLY',pos,(.657,.657,.657)),True,True)
   col=g.mix(.572,col,relief,'MULTIPLY')
   g.set(bs,'Normal',g.node('Bump',{'Height':relief,'Strength':.632,'Distance':.008},invert=True))
   g.set(bs,'Roughness',f('MULTIPLY_ADD',sheet,.401,.287))
  else:
   old=bs.inputs['Roughness'].links[0].from_socket
   g.set(bs,'Roughness',f('MAXIMUM',.135,f('MULTIPLY_ADD',sheet,.21 if soft else .3,f('SUBTRACT',old,.07 if soft else .1))))
 if key=='mirror':
  for cable in list(bs.inputs['Roughness'].links)+list(bs.inputs['Normal'].links):g.t.links.remove(cable)
  g.set(bs,'Roughness',.062)
 g.set(bs,'Base Color',col)
 if worn:service(g,bs,worn,key,wear,metal)
 return m
