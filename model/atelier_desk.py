"""Wraparound flight desk: one swept cowling on a single cast pylon. The occupant sits at +Y."""
from atelier import *
from share import shared
RAD=.17;TURN=radians(36);HALF=.30;SIDE=.335
ARC=RAD*TURN;SMAX=HALF+ARC+SIDE;Y0=-1.055
def plan(s):
 """Point and outward direction on the display baseline, for signed length s from the centre."""
 a=np.abs(s);g=np.sign(s)
 t=np.clip((a-HALF)/RAD,0,TURN);e=np.maximum(0,a-HALF-ARC)
 x=np.minimum(a,HALF)+RAD*np.sin(t)+e*cos(TURN);y=RAD*(1-np.cos(t))+e*sin(TURN)
 return g*x,Y0+y,g*np.sin(t),-np.cos(t)
PROFILE=[(.0,.935),(.083,1.302),(.072,1.319),(-.05,1.349),(-.053,1.362),(-.03,1.371),(.105,1.383),(.2,1.315),(.252,1.13),(.2,.93),(.07,.812),(-.03,.815),(-.03,.9)]
RADII=[.004,.012,.012,.004,.004,.02,.05,.06,.09,.07,.05,.012,.006]
SEC=np.array(rounded(PROFILE,RADII,3))
def warp(s,o,z):
 """The brow drops and the body thins as the desk wraps round."""
 t=ease((np.abs(s)-HALF*.9)/(SMAX-HALF*.9))
 k=1-.17*t
 z=.9+(z-.9)*np.where(z>.9,k,1-.3*t)
 o=np.where(o>.06,.06+(o-.06)*(1-.42*t),o)
 return o,z
def sheet(o,z):
 """Closure mapping (s, arc length) on a polyline of the section into the desk."""
 l=np.r_[0,np.cumsum(np.hypot(np.diff(o),np.diff(z)))]
 def pos(u,v):
  a=np.interp(v,l,o);b=np.interp(v,l,z);a,b=warp(u,a,b);x,y,nx,ny=plan(u)
  return np.stack([x+nx*a,y+ny*a,b],-1)
 pos.length=l[-1];return pos
FACE=sheet(np.array([0,.083]),np.array([.935,1.302]))
def stretch(i,j):
 # Smooth sub-section between two design corners of the profile.
 a=np.array(PROFILE[i]);b=np.array(PROFILE[j])
 ia=np.argmin(((SEC-a)**2).sum(1));ib=np.argmin(((SEC-b)**2).sum(1))
 return SEC[ia:ib+1]
REAR=stretch(6,10);REAR=sheet(REAR[:,0],REAR[:,1])
BROW=stretch(5,6);BROW=sheet(BROW[:,0],BROW[:,1])
def cowling(mat):
 e=.045
 q=np.array([0,.03,.12,.3,.6,1])*e
 S=np.unique(np.round(np.r_[-SMAX+q,np.linspace(-SMAX+e,-HALF-ARC,8),np.linspace(-HALF-ARC,-HALF,9),np.linspace(-HALF,HALF,3),np.linspace(HALF,HALF+ARC,9),np.linspace(HALF+ARC,SMAX-e,8),SMAX-q],6))
 rows=[]
 for s in S:
  o,z=warp(np.full(len(SEC),s),SEC[:,0],SEC[:,1]);x,y,nx,ny=plan(np.full(len(SEC),s))
  m=min(1,(SMAX-abs(s))/e);k=max(.0,1-(1-m)**2)**.5;k=.72+.28*k
  oc,zc=.085,1.07
  o=oc+(o-oc)*k;z=zc+(z-zc)*k
  rows.append([V(a) for a in np.stack([x+nx*o,y+ny*o,z],-1)])
 shell(rows,mat)
def at(pos,u,v,h=0.,flip=False):return V(drape(pos,np.array([u]),np.array([v]),np.array([h]),flip)[0])
def on(pos,u,v,h=0.,flip=False):
 """Frame tangent to a sheet: x along u, y along v, z out."""
 p=at(pos,u,v,0,flip);n=(at(pos,u,v,.02,flip)-p).normalized();x=(at(pos,u+.01,v,0,flip)-p);x=(x-n*x.dot(n)).normalized()
 y=n.cross(x)
 if y.dot(at(pos,u,v+.01,0,flip)-p)<0:y=-y
 return frame(p+n*h,m=basis(x,y,n))
def displays(n):
 """One continuous LCD fills the cowling, bent round both wings. No separate screens or bezels."""
 L=FACE.length;e=.0085
 skin(rounded([(-SMAX+.012,.006),(SMAX-.012,.006),(SMAX-.012,L-.006),(-SMAX+.012,L-.006)],.012),FACE,.0070,-.003,'black',.002,step=.05,flip=True,wide=.012)
 a=SMAX-.012-e;v0,v1=.006+e,L-.006-e
 U=np.unique(np.round(np.r_[-a,np.linspace(-HALF-ARC,-HALF,9),0,np.linspace(HALF,HALF+ARC,9),a,np.linspace(HALF+ARC,a,8),np.linspace(-a,-HALF-ARC,8)],6));T=np.linspace(0,1,4)
 u,t=np.meshgrid(U,T);u=u.ravel();t=t.ravel();m=len(U)
 p=drape(FACE,u,v0+(v1-v0)*t,np.full(len(u),.0098),True)
 f=[(j*m+i,j*m+i+1,(j+1)*m+i+1,(j+1)*m+i) for j in range(len(T)-1) for i in range(m-1)]
 geom([tuple(q) for q in p],f,'lcd.console'+str(n),uv=[(float((x+a)/(2*a)),float(y)) for x,y in zip(u,t)],smooth=True)
def rear(n,cmd,tag,title):
 L=REAR.length;tone='creamTin' if cmd else 'titanium'
 mk=lambda p:skin(p[0],REAR,.0045,-.006,p[1],.0022,p[2],.028,flip=True)
 # Centre plate, two transition skins and two wing skins share one shadow gap.
 g=.0035;a=HALF*.72;b=HALF+ARC+.02
 vents=[slot(0,.23+.0165*k,.24-.012*k,.0065) for k in range(7)]
 mk((rounded([(-a+g,.045),(a-g,.045),(a-g-.04,.36),(-a+g+.04,.36)],.014),tone,vents))
 for s in (-1,1):
  o=rounded([(a+g,.045),(b-g,.055),(b-g,.31),(b-.06,.36),(a+g-.04,.36)],.014)
  mk(([(s*x,y) for x,y in o],'ceramic2',()))
  o=rounded([(b+g,.055),(SMAX-.045,.075),(SMAX-.055,.25),(b+.12,.33),(b+g,.31)],.014)
  h=[[(s*x,y) for x,y in slot(b+.12,.205+.0165*k,.13-.012*k,.0065)] for k in range(5)]
  mk(([(s*x,y) for x,y in o],tone,h))
  for x,y in [(a+.02,.07),(b-.02,.08),(b-.025,.29),(b+.02,.08),(SMAX-.07,.1),(a-.03,.07)]:
   with on(REAR,s*x,y,.0045,True):cap((0,0,0),.0045)
  # Service coupling let into the lower return.
  with on(REAR,s*(a+.085),.265,.0045,True):
   fillet((0,0,.001),.07,.034,.005,.008,'black',.0015,4)
   for k in (-1,1):lathe((k*.016,0,.003),[(0,.0105),(.006,.0105),(.0075,.009),(.0075,.006),(.002,.006)],'titanium',n=18)
  # Return to the moving casting above the piston seal.
  p=[at(REAR,s*(a+.069),.265,.012,True),at(REAR,s*(a+.066),.285,.032,True),at(REAR,s*(a+.02),.36,.028,True),V((s*.12,-1.208,.79)),V((s*.064,-1.149,.66))]
  hose(p,.0062,'rubber',8,6)
 # Lower service skins carry the harness exits; captive fixings sit in countersinks.
 low=REAR.length-.012
 for x1,x2 in ((-HALF-.02,-.062),(-.055,.055),(.062,HALF+.02)):
  skin(rounded([(x1,.375),(x2,.375),(x2-.012,low),(x1+.012,low)],.01),REAR,.0035,-.006,'black',.0018,[slot((x1+x2)/2,.41,(x2-x1)*.45,.01)],.03,flip=True)
  for x in (x1+.018,x2-.018):
   with on(REAR,x,.392,.0035,True):cap((0,0,0),.0036)
 for s in (-1,1):
  # Recessed lifting grip and a small bus plate on each wing.
  with on(REAR,s*(HALF+ARC+.21),.125,.0045,True):
   fillet((0,0,.001),.105,.034,.004,.012,'black',.0015,4);limb([((-.044,0,.004),.007,.008),((-.03,0,.0125),.008,.006),((.03,0,.0125),.008,.006),((.044,0,.004),.007,.008)],'steel',Y,steps=4)
  with on(REAR,s*(HALF*.72+.10),.105,.0045,True):
   fillet((0,0,.0008),.075,.02,.0016,.003,'steel',.0006,2)
   for k in range(3):plane((-.022+.012*k,0,.0019),X,Y,.007,.0025,['tealL','dim','dim'][k])
 # A single hairline status lamp above the identifiers.
 with on(REAR,0,.092,.0047,True):
  bar((-.075,.0,0),(.075,.0,0),.0032,.0014,'amberL' if cmd else 'led',0,Z)
 for tx,v,h,w in [(tag,.143,.046,.2),(title,.187,.011,.16)]:
  with on(REAR,0,v,.006,True):label(tx,(0,0,0),h,'paint',-X,-Y,1,.14,w)
def tray(cmd,n):
 """Shallow crescent worktop. Everything on it is flush, recessed, or fingertip high."""
 slope=lambda u,v:.868-(v+.70)*.155
 base=lambda u,v:np.stack([u,v,slope(u,v)],-1)
 o=rounded([(-.405,-1.03),(.405,-1.03),(.675,-.845),(.705,-.665),(.66,-.565),(.545,-.555),(.445,-.625),(.35,-.69),(-.35,-.69),(-.445,-.625),(-.545,-.555),(-.66,-.565),(-.705,-.665),(-.675,-.845)],
   [.06,.06,.08,.05,.035,.045,.1,.1,.1,.1,.045,.035,.05,.08],5)
 rows=[]
 for ins,h in [(.10,-.082),(.085,-.081),(.05,-.069),(.02,-.045),(.004,-.021),(0,-.012),(.0008,-.006),(.004,-.0015),(.009,0),(.012,0)]:
  uv=offset(o,ins);rows.append([V((a,b,slope(a,b)+h)) for a,b in uv])
 shell(rows,'slate')
 # Soft hand rest wrapped over the leading edge.
 for s in (-1,1):
  c=[(s*a,b) for a,b in rounded([(.448,-.606),(.547,-.574),(.655,-.584),(.683,-.65),(.655,-.672),(.51,-.655)],.018)]
  cushion(c,base,.007,'aniline',.013,.002,step=.02,base=-.002)
 cushion(rounded([(-.335,-.733),(.335,-.733),(.335,-.702),(-.335,-.702)],.013),base,.007,'aniline',.012,.002,step=.03,base=-.002)
 # Three inlaid control decks with matching shut lines.
 q=lambda *a:rounded(a,.012)
 skin(q((-.372,-1.005),(.372,-1.005),(.352,-.747),(-.352,-.747)),base,.0025,-.006,'black',.0016,step=.4)
 up=V((0,-1,.155)).normalized();out=V((0,.155,1)).normalized()
 def deck(x,y,turn=0):
  c=cos(radians(turn));t=sin(radians(turn));r=(X*c+up*t).normalized();u=(up*c-X*t).normalized()
  return frame((x,y,float(slope(x,y))+.0027),m=basis(r,u,out))
 with deck(-.162,-.874):
  keyboard(0,-.028,15,5,.0232,.0232,{(2,0):'amberL',(8,0):'led',(14,0):'tealL',(3,4):'dim',(10,2):'amberL'},0,n,wide={(4,4),(6,4),(8,4),(13,3),(0,3)})
  for k in range(8):guarded(-.147+k*.042,.075,0,k%3==1,'led' if k%2 else 'amberL')
 with deck(.19,-.878):
  # The captain's desk repeats the port route chart. Crop the two dark
  # margins so the orbits retain their proportions on the narrower glass.
  key={0:'trim',3:'limits',4:'console1'}[n]
  inset=(1-.312/.2*9/16)/2 if cmd else 0.
  screen(.312,.2,key,0,(inset,0,1-inset,1),glass=.005)
 for s in (-1,1):
  o=[(s*a,b) for a,b in rounded([(.43,-.963),(.618,-.83),(.655,-.70),(.53,-.688),(.42,-.735),(.392,-.80)],.014)]
  skin(o,base,.0025,-.006,'black',.0016,step=.4)
  # Align each bank with the straight return of the brow. The deeper
  # five-row pad needs a little more space behind the switch guards.
  with deck(s*.5,-.791 if s<0 else -.814,-s*36):
   if s<0:
    keyboard(-.03,.032,5,4,.0215,.0215,{(1,0):'amberL',(4,3):'tealL'},0,n+9)
    for k in range(3):
     fillet((.052+k*.02,.03,.0005),.012,.086,.002,.005,'void',.0005,3)
     with frame((.052+k*.02,.012+k*.018,.0)):
      limb([((0,0,0),.005,.007),((0,0,.013),.005,.006)],'steel',X);limb([((0,-.008,.017),.017,.009),((0,.008,.017),.017,.009)],['black','black','ember'][k] if n!=4 else 'black',X)
    for k in range(4):knob((-.066+k*.032,-.04,0),.0095,.013,turn=k*2+n)
   else:
    with frame((-.034,.02,0)):
     ring((0,0,.001),.034,.0265,.004,'steel',Z,32)
     orb((0,0,0),(.0258,.0258,.0175),'blueblk',24,12)
     for k in range(4):
      with frame(turn=90*k+45):fillet((.044,0,.001),.015,.034,.004,.004,'iron',.0015,3)
    keyboard(.054,.02,3,5,.019,.019,{(0,0):'led',(2,4):'amberL'},0,n+20)
    for k in range(5):guarded(-.053+k*.029,-.057,0,k%2==0,'dim')
def pylon(cmd):
 # Isolated foot, waisted casting and pedals. Conduits run in the dark rear reveal.
 spun((0,-1.085,.0),.5,.4,[(0,.0,.09),(.012,0,.09),(.018,.004,.088),(.02,.012,.08),(.021,.05,.06)],'iron',7)
 for x in (-1,1):
  for y in (-1,1):cap((x*.205,-1.085+y*.155,.021),.0075)
 limb([((0,-1.1,.015),.36,.28,.4),((0,-1.115,.07),.25,.20,.42),
       ((0,-1.12,.19),.178,.15,.38),((0,-1.12,.395),.178,.15,.38)],'iron',X,steps=8,ends=.02)
 for z,w,d,h,mat in [(.334,.196,.172,.014,'slate'),(.386,.21,.184,.039,'steel'),(.411,.165,.14,.02,'rubber')]:
  fillet((0,-1.12,z),w,d,h,.028,mat,.004,5)
 # Guided piston projects into the moving socket by 55 mm at full height.
 fillet((0,-1.12,.54),.136,.108,.27,.021,'nickel',.006,5)
 for s in (-1,1):
  for z in (.125,.23,.365):cap((s*.081,-1.176,z),.006)
  hose([(s*.073,-1.19,.302),(s*.078,-1.204,.25),(s*.1,-1.23,.1),(s*.14,-1.225,.035)],.008,'rubber',9,5)
  # Rudder pedals: pivoted arms with a rolled toe bar.
  limb([((s*.075,-1.05,.1),.03,.042),((s*.105,-.98,.09),.028,.036),((s*.125,-.9,.13),.026,.03)],'steel',Z)
  with frame((s*.125,-.885,.185),pitch=52):
   fillet((0,0,0),.112,.19,.016,.024,'iron',.005,5)
   skin(rounded([(-.043,-.078),(.043,-.078),(.043,.078),(-.043,.078)],.014),flat,.0145,.007,'rubber',.003,[slot(0,(k-3)*.02,.066,.0075) for k in range(7)],.3)
 plane((0,-.985,.0215),X,Y,.2,.004,'dim')
DESKS={}
def desk(n,tag,title):
 import kit
 cmd=n==4
 if cmd:pylon(cmd)
 else:shared('Desk pylon',lambda:pylon(cmd))
 area=kit.PART
 name=area+' / Flight console'
 DESKS[name]=dict(seat='captain' if cmd else 'helm' if n==0 else 'operations',drop=.17)
 part(name)
 try:
  # The entire brow, the tray and its cast socket move as one. The socket
  # stops 19 mm above the fixed rubber seal with a pilot at the controls.
  limb([((0,-1.12,.61),.178,.142,.42),((0,-1.075,.68),.27,.21,.38),
        ((0,-1.0,.814),.54,.36,.25)],'iron',X,steps=8,ends=.02)
  fillet((0,-1.12,.616),.19,.152,.012,.031,'slate',.003,5)
  cowling('ceramic2');displays(n);rear(n,cmd,tag,title);tray(cmd,n)
  light('Desk display wash',(0,-.93,1.29),(0,-.72,.88),1.5,(.45,.74,1),.5,.05)
 finally:part(area)
