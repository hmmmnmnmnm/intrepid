"""Flight deck architecture: ribbed side bays, bonded vision frames, ceiling pods and dais."""
from atelier import *
from interior import CW,WW,COOL,strip
from share import shared
SECTION=np.array([(.315,.03),(.325,.2),(.30,.40),(.225,.60),(.195,.85),(.195,1.2),(.208,1.62),(.235,1.95),(.34,2.19),(.52,2.35),(.74,2.42)])
_t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(SECTION,axis=0),axis=1))];_c=CubicSpline(_t,SECTION,bc_type='natural')
_f=np.linspace(0,_t[-1],900)
def rise(z):return float(np.interp(z,_c(_f)[:,1],_f))
def lining(u,v):
 """Wall sheet in local (along, up the section). Normal faces the room."""
 c=_c(v);return np.stack([u,c[...,0],c[...,1]],-1)
def wallpoint(u,z,h=0.):return V(drape(lining,np.array([u]),np.array([rise(z)]),np.array([h]),True)[0])
def onwall(u,z,h=0.):
 p=wallpoint(u,z);n=(wallpoint(u,z,.05)-p).normalized();y=(wallpoint(u,z+.02)-wallpoint(u,z-.02));y=(y-n*y.dot(n)).normalized()
 return frame(p+n*h,m=basis(X,y,n))
def liner(o,mat,holes=(),cap=.012,bevel=.004,step=.07):skin(o,lining,cap,-.02,mat,bevel,holes,step,flip=True,wide=.7)
def patch(x1,x2,z1,z2,c=.04,cut=None):
 a,b=rise(z1),rise(z2);k=c if cut is None else cut
 return rounded([(x1+k,a),(x2-k,a),(x2,a+k),(x2,b-k),(x2-k,b),(x1+k,b),(x1,b-k),(x1,a+k)],.012,3)
def rib(x,lit=False):
 row=[]
 for z,w,d in [(.02,.17,.13),(.38,.165,.12),(.62,.11,.09),(1.2,.092,.075),(1.75,.1,.085),(2.05,.13,.105),(2.27,.14,.115),(2.375,.13,.1),(2.415,.12,.09)]:
  row.append((wallpoint(x,z,.012),w,d,.3))
 limb(row,'iron',X,steps=5,ends=.05)
 # Shallow machined reveal with its fixings, following the rib.
 e=lambda u,v:drape(lining,u,v,np.full(np.shape(u),.0),True)
 pos=lambda u,v:drape(lining,u,v,.012+np.interp(v,[rise(z) for z in (.02,.38,.62,1.2,1.75,2.05,2.27)],[.065,.06,.045,.0375,.0425,.0525,.0575])+.0005,True)
 w=.024
 skin(rounded([(x-w,rise(.72)),(x+w,rise(.72)),(x+w,rise(1.86)),(x-w,rise(1.86))],.01),pos,.003,-.006,'black',.0015,[slot(x,rise(z),.02,.05) for z in (.84,1.74)],.08,flip=True)
 for z in (.5,.64,1.94,2.12):
  p=V(pos(np.array([x]),np.array([rise(z)]))[0]);q=wallpoint(x,z,.3);cap(p,.0085,(q-p).normalized(),'steel')
 if lit:
  a=[V(pos(np.array([x]),np.array([rise(z)]))[0])+V((0,.0045,0)) for z in np.linspace(1.02,1.56,8)]
  for i,j in zip(a,a[1:]):bar(i,j,.006,.003,'coveL',0,Y)
def dataplate(tag,sub=''):
 fillet((0,0,.001),.104,.03,.003,.004,'steel',.001,2)
 label(tag,(-.044,.004,.0032),.0095,'ink',X,Y,1,.1,.09,-1)
 label(sub or 'ISV 07  /  27-34',(-.044,-.008,.0032),.0048,'ink',X,Y,0,.12,.09,-1)
def sidebay(i,mid):
 """Flight repeaters by the exits, emergency supplies beside the aft seats."""
 ribs=(29.09,31.13,32.52,34.03)
 for y in ribs:rib((y-mid)*i,y in (29.09,31.13))
 for q,(y1,y2) in enumerate(zip(ribs[1:],ribs[2:])):
  a,b=sorted(((y1-mid)*i,(y2-mid)*i));band([[V(p) for p in drape(lining,np.full(26,x),np.linspace(rise(.03),_t[-1],26),np.full(26,-.03),True)] for x in (b,a)],'void')
  a+=.075;b-=.075;x=(a+b)/2;w=b-a;n=max(2,round(w/.36))
  liner(patch(a,b,.045,.385,.05),'slate',[slot(x+(k-(n-1)/2)*.31,rise(.17)+m*.024,.26,.0095) for k in range(n) for m in range(5)])
  liner(patch(a,b,2.0,2.395,.05),'iron',[slot(x,rise(2.18)+m*.03,w*.56,.011) for m in range(3)])
  servicebay(a,b,i,q)
  # Concealed uplight where the wall returns into the ceiling.
  bar(wallpoint(a+.03,1.98,.004),wallpoint(b-.03,1.98,.004),.012,.008,'coveL',0,Y)
  light('Bridge bay cove',wallpoint(x,1.975,.05),wallpoint(x,1.2,.12),2.4,(1,.6,.31),w*.9,.03)
HALFW,SWEEP,SCREENAFT=3.36,2.12,28.98
def _vista():
 """Screen plan: a superellipse that runs flat ahead and turns aft beside the operators."""
 t=np.linspace(pi,0,6001);p=2/2.45
 x=HALFW*np.sign(np.cos(t))*np.abs(np.cos(t))**p;y=SCREENAFT-SWEEP*np.sin(t)**p
 d=np.r_[0,np.cumsum(np.hypot(np.diff(x),np.diff(y)))];S=d[-1]/2;u=np.linspace(-S,S,241)
 return S,CubicSpline(u,np.stack([np.interp(u+S,d,x),np.interp(u+S,d,y)],-1))
SPREAD,_plan=_vista();SILL,HEAD=.58,2.28
def vista(o,z):
 """Sheet swept along the screen from an (offset into the room, height) polyline."""
 l=np.r_[0,np.cumsum(np.hypot(np.diff(o),np.diff(z)))]
 def pos(u,v):
  u,v=np.broadcast_arrays(np.asarray(u,float),np.asarray(v,float));c=_plan(u);d=_plan(u,1);d=d/np.linalg.norm(d,axis=-1,keepdims=True);a=np.interp(v,l,o)
  return np.stack([c[...,0]-d[...,1]*a,c[...,1]+d[...,0]*a,np.interp(v,l,z)],-1)
 pos.length=l[-1];return pos
def sweep(section,mat,a=1.,n=121):
 """Closed casting along the screen. The section is listed anticlockwise from the room."""
 pos=[vista(np.array([o,o]),np.array([z,z+1e-6])) for o,z in section]
 U=np.linspace(-SPREAD*a,SPREAD*a,n);P=np.stack([p(U,0.) for p in pos],1)
 shell([[V(q) for q in row] for row in P],mat)
def panorama(y):
 """Fore wall. One continuous display wraps from abeam one operator to abeam the other."""
 S=SPREAD;H=HEAD-SILL;ok=(ASSETS/'lcd.panorama.png').exists()
 # Glass, with a narrow black border all round and no vertical joints.
 back=vista(np.array([-.012,-.012]),np.array([SILL-.03,HEAD+.03]))
 band([[V(p) for p in back(np.linspace(-S,S,121),np.full(121,v))] for v in (0,back.length)],'black')
 glass=vista(np.array([0,0]),np.array([SILL,HEAD]));e=.016;n=121;U=np.linspace(-S+e,S-e,n);T=(.012,.5*H,H-.012)
 v=letterbox('panorama' if ok else 'feed',2*S/H)
 geom([V(p) for t in T for p in glass(U,np.full(n,t))],[(j*n+i,j*n+i+1,(j+1)*n+i+1,(j+1)*n+i) for j in range(2) for i in range(n-1)],'lcd.panorama' if ok else 'lcd.feed',
  uv=[(float((u+S-e)/(2*S-2*e)),lerp(v[0],v[1],(t-T[0])/(T[2]-T[0]))) for t in T for u in U],smooth=True)
 # Armoured head and sill castings carry the glass in soft gaskets.
 sweep(rounded([(-.10,HEAD+.004),(.040,HEAD+.004),(.058,HEAD+.018),(.105,2.335),(.285,2.405),(.31,2.43),(.31,2.485),(-.10,2.485)],[0,.010,.012,.05,.035,.012,0,0],4),'iron')
 sweep(rounded([(-.10,.30),(.115,.30),(.150,.36),(.188,.455),(.172,.505),(.060,SILL-.022),(.040,SILL-.004),(-.10,SILL-.004)],[0,.02,.05,.03,.03,.02,.008,0],4),'iron')
 for z in (SILL+.003,HEAD-.003):sweep([(-.004,z-.007),(.012,z-.007),(.015,z),(.012,z+.007),(-.004,z+.007)],'black',.999)
 # Lower wall: alternating formed panels with returns to the conditioning plant.
 low=vista(np.array([.055,.095,.115,.105]),np.array([.03,.12,.24,.335]))
 bandpos=low(np.linspace(-S,S,121)[None],np.linspace(0,low.length,4)[:,None])
 band([[V(p)-V((0,.03,0)) for p in r] for r in bandpos],'void')
 k=11;w=2*S/k
 for q in range(k):
  c=(q-(k-1)/2)*w
  skin(rounded([(c-w/2+.007,.004),(c+w/2-.007,.004),(c+w/2-.007,low.length),(c-w/2+.007,low.length)],.03),low,.012,-.02,'slate' if q%2 else 'silt',.004,
   [slot(c,.075+m*.024,w*.62,.0095) for m in range(5)] if q%2 else [],.05,flip=True,wide=.10)
  for t in (-1,1):
   if not q%2:
    p,n_=V(drape(low,np.array([c+t*(w/2-.06)]),np.array([.06]),np.array([.012]),True)[0]),V(drape(low,np.array([c+t*(w/2-.06)]),np.array([.06]),np.array([.05]),True)[0]);cap(p,.0065,(n_-p).normalized())
 # Brow: speaker grilles and fixings on the sloping face, one bay for each lower panel.
 brow=vista(np.array([.118,.272]),np.array([2.3405,2.4]))
 for q in range(k):
  c=(q-(k-1)/2)*w
  skin(rounded([(c-w/2+.02,.012),(c+w/2-.02,.012),(c+w/2-.02,brow.length-.012),(c-w/2+.02,brow.length-.012)],.02),brow,.004,-.006,'slate',.002,
   [slot(c,.05+m*.019,w*.5,.007) for m in range(4)] if q%2==0 else [],.05,flip=True,wide=.10)
 sill=vista(np.array([.168,.066]),np.array([.507,.554]))
 for q in range(2*k):
  c=(q-k+.5)*w/2;p=V(drape(sill,np.array([c]),np.array([.055]),np.array([.001]),True)[0]);n_=V(drape(sill,np.array([c]),np.array([.055]),np.array([.03]),True)[0]);cap(p,.006,(n_-p).normalized())
 toe=vista(np.array([.075,.075]),np.array([.022,.03]));A=[V(p) for p in toe(np.linspace(-S*.985,S*.985,81),np.zeros(81))]
 for a,b in zip(A,A[1:]):bar(a,b,.009,.008,'coveL')
 # End posts close the screen against the pressure ribs.
 for s in (-1,1):
  limb([((s*3.50,29.005,.02),.40,.13,.35),((s*3.50,29.005,.5),.37,.125,.35),((s*3.505,29.0,1.4),.33,.11,.4),((s*3.50,29.005,2.25),.36,.125,.35),((s*3.47,29.01,2.44),.44,.15,.35)],'iron',X,steps=5,ends=.05)
  face=lambda u,v:np.stack([u,29.056+.0*u+.012*((v-1.4)/.9)**2,v],-1)
  o=[(s*a,b) for a,b in rounded([(3.40,.72),(3.60,.72),(3.60,2.0),(3.40,2.0)],.02)]
  skin(o,face,.006,-.03,'slate',.002,[slot(s*3.50,.84+.022*m,.12,.008) for m in range(8)]+[slot(s*3.50,1.72+.022*m,.12,.008) for m in range(8)],.12,flip=True)
  with facing((s*3.50,29.0625,1.44),X,Z,Y):dataplate('PANORAMIC  /  0'+('1' if s<0 else '2'),'OPTICAL  BUS  A+B')
 g=vista(np.array([.12,.12]),np.array([1.43,1.44]));far=vista(np.array([2.6,2.6]),np.array([.9,.91]))
 light('Bridge panorama glow',V(g(0.,0.)),V(far(0.,0.)),26,(.42,.66,1),3.9,1.4)
 for s in (-1,1):light('Bridge panorama glow',V(g(s*S*.74,0.)),V(far(s*S*.74,0.)),8.5,(.42,.66,1),1.7,1.4)
 for s in (-1,0,1):light('Bridge fore toe line',V(vista(np.array([.13,.13]),np.array([.03,.04]))(s*S*.6,0.)),V(vista(np.array([.6,.6]),np.array([0,.01]))(s*S*.6,0.)),.6,(1,.57,.28),2.2,.03)
WELL=(.86,2.42,27.72,29.50,.18)
def deck_with_wells(fore,aft):
 """Crew deck in bays around the two operator wells."""
 a,b,c,d,h=WELL
 from interior import roomdeck
 import escape
 roomdeck(-3.8,3.8,fore,c,'deck',True)
 u=module_station(escape.Y0);hatch=escape.PATCH
 for x1,x2,lo,hi in [(-3.8,-hatch,d,aft),(hatch,3.8,d,aft),(-hatch,hatch,d,u-hatch),(-hatch,hatch,u+hatch,aft)]:
  roomdeck(x1,x2,lo,hi,'deck',True)
 # The ceiling runs over the aperture. The pod has two separate seals.
 box((0,u,2.5585),(2*hatch,2*hatch,.117),'iron',.004)
 escape.threshold()
 for x1,x2 in ((-3.8,-b),(-a,a),(b,3.8)):roomdeck(x1,x2,c,d,'deck',True)
 for s in (-1,1):well(s)
def well(s):
 """Recessed operator station: machined coaming, lit wall, isolated tread plates."""
 a,b,c,d,h=WELL;w=b-a;l=d-c
 with frame((s*(a+b)/2,(c+d)/2,0)):
  hole=rounded([(-w/2,-l/2),(w/2,-l/2),(w/2,l/2),(-w/2,l/2)],.20,8)
  prism([(-w/2-.02,-l/2-.02),(w/2+.02,-l/2-.02),(w/2+.02,l/2+.02),(-w/2-.02,l/2+.02)],-h-.09,-h-.012,'carbon')
  prism([(-w/2-.02,-l/2-.02),(w/2+.02,-l/2-.02),(w/2+.02,l/2+.02),(-w/2-.02,l/2+.02)],2.5,2.617,'iron')
  # Coaming: the rounded lip oversails the wall and hides the light behind it.
  shell([[(x,y,z) for x,y in offset(hole,q)] for z,q in ((.0012,-.085),(.0045,-.081),(.0055,-.076),(.0055,-.006),(.003,.004),(-.004,.009),(-.018,.010),(-.022,.004),(-.022,-.012))],'steel',False)
  shell([[(x,y,z) for x,y in offset(hole,q)] for z,q in ((-.02,-.012),(-.05,-.004),(-h+.03,.0),(-h+.008,.008),(-h,.022))],'slate',False)
  r=offset(hole,.0025);m=len(r)
  shell([[(x,y,z) for x,y in offset(hole,q)] for z,q in ((-.0235,-.002),(-.0235,.006),(-.0285,.006),(-.0285,-.002))],'coveL',False)
  # Floor: border channel, then two isolated plates split on the seat axis.
  geom([(x,y,-h) for x,y in offset(hole,.015)],[tuple(range(m))],'black')
  g=.07
  for t in (-1,1):
   y1,y2=(-l/2+g,.02) if t<0 else (.034,l/2-g)
   skin(rounded([(-w/2+g,y1),(w/2-g,y1),(w/2-g,y2),(-w/2+g,y2)],[.14,.14,.03,.03] if t<0 else [.03,.03,.14,.14],6),flat,-h+.011,-h-.002,'nonslip',.003,step=2)
   for u in (-1,1):
    for q in (y1+.075,y2-.075):cap((u*(w/2-g-.055),q,-h+.0112),.0065)
  for u in (-1,1):
   fillet((u*(w/2-.036),0,-h+.004),.026,l-.44,.008,.008,'steel',.002,4)
   for k in range(9):box((u*(w/2-.036),(k-4)*.14,-h+.0085),(.012,.07,.0014),'black')
  # Etched nosing on the edge that the crew use, toward the centre aisle.
  x=-s*(w/2+.040)
  for k in range(23):box((x,(k-11)*.047,.0062),(.036,.006,.0014),'black')
  label('STEP  180',(x,l/2-.20,.007),.013,'ink',Y*(-s),X*(s),1)
  for y in (-l/2-.04,l/2+.04):
   for k in (-1,0,1):cap((k*.45,y,.0055),.006)
  # Service trunk to the desk, let into the forward wall of the well.
  with facing((0,-l/2+.0035,-h*.55),X,Z,Y):
   fillet((0,0,0),.40,.075,.010,.014,'black',.003,4)
   for k in range(9):fillet(((k-4)*.038,0,.005),.020,.046,.004,.006,'steel',.0015,3)
 light('Bridge well cove',(s*(a+b)/2,(c+d)/2-.2,-.03),(s*(a+b)/2,(c+d)/2-.2,-1),1.5,(1,.58,.29),1.2,1.4)
def servicebay(a,b,side,aft):
 """Two types of insert in a common formed liner, with a continuous grab rail below."""
 x=(a+b)/2;w=b-a
 liner(patch(a,b,.405,.745,.055),'iron',[slot(x+s*w*.25,rise(.62),.14,.02) for s in (-1,1)])
 if aft:
  # Keep both pairs of mask and trauma lockers on each side, grouped by type.
  centres=[x+k*.30 for k in (-1.5,-.5,.5,1.5)]
  holes=[rect(c,rise(1.42),.264,.50,.022,4) for c in centres]
 else:holes=[rect(x,rise(1.42),.98,.59,.035,5)]
 liner(patch(a,b,.765,1.95,.08),'silt',holes)
 if aft:
  for c in centres:
   oxygen=(c-x)*side>0
   with onwall(c,1.42,-.012):
    fillet((0,0,0),.254,.49,.012,.02,'iron',.004,4)
    fillet((0,.06,.006),.214,.30,.010,.014,'slate',.003,4)
    fillet((0,.165,.0115),.075,.020,.004,.008,'steel',.0015,3)
    for k in range(4):fillet((0,-.125-.022*k,.0065),.17,.009,.004,.004,'black',.001,2)
    label('O2' if oxygen else 'MED',(0,.085,.0125),.032,'paint',X,Y,1)
    label('MASK  /  4 H' if oxygen else 'TRAUMA  KIT',(0,.04,.0125),.011,'paint',X,Y,0,.14)
    plane((0,-.005,.0125),X,Y,.034,.004,'tealL' if oxygen else 'ember')
 else:
  with onwall(x,1.42):
   fillet((0,0,0),.97,.58,.044,.03,'iron',.008,5)
   # Fixed survey itinerary to port, emergency exits to starboard.
   screen(.896,.504,'console1' if side<0 else 'console2',.022)
   for s in (-1,1):
    for t in (-1,1):cap((s*.469,t*.26,.022),.006)
  light('Bridge display',wallpoint(x,1.42,.038),wallpoint(x,1.12,1.),2.4,COOL,.88,.48)
 with onwall(x,1.824,.012):
  dataplate('EMERGENCY' if aft else 'REPEATER','PORT' if side<0 else 'STARBOARD')
 with onwall(x,.932,.012):
  e=w/2-.112
  for s in (-1,1):
   fillet((s*e,0,.003),.064,.088,.012,.014,'iron',.003)
   for t in (-1,1):cap((s*e,.03*t,.009),.0045)
  limb([((u,0,d),.026,.024,.48) for u,d in [(-e,.008),(-e,.048),(-e+.03,.075),(-e+.10,.076),(0,.076),(e-.10,.076),(e-.03,.075),(e,.048),(e,.008)]],'steel',Y,steps=4,ends=.2)
  tube((-.31,0,.076),(.31,0,.076),.016,'safety',16)
def letterbox(key,aspect):
 """Vertical UV range that fills the glass without stretching, whatever the image's own shape."""
 import struct
 with open(ASSETS/('lcd.'+key+'.png'),'rb') as f:a,b=struct.unpack('>II',f.read(24)[16:])
 k=min(1,a/b/aspect);return (.5-k/2,.5+k/2)
def crossing(y):
 """Cross-ship aisle between the exits: flush inlaid deck and guide studs."""
 for s in (-1,1):
  with frame((s*2.23,y,0)):
   fillet((0,0,.001),2.62,1.06,.012,.05,'steel',.002,4)
   fillet((0,0,.0035),2.58,1.02,.010,.04,'nonslip',.002,4)
   for t in (-1,1):
    fillet((0,t*.49,.007),2.4,.012,.005,.004,'black',.001,2)
    for k in (-1,1):box((k*1.16,t*.49,.0095),(.1,.0045,.0012),'coveL')
   for k in range(3):
    for t in (-1,1):bar((s*(.86+k*.07),t*.05,.0088),(s*(.80+k*.07),t*.11,.0088),.014,.001,'silt')
def pod(x,y,turn=0):
 """Overhead repeater: a waisted casting slung from twin hangers."""
 with frame((x,y,2.225),turn=turn),frame(pitch=-24):
  limb([((-.64,.0,.0),.23,.10,.38),((-.5,-.02,.01),.31,.15,.36),((0,-.03,.012),.325,.165,.36),((.5,-.02,.01),.31,.15,.36),((.64,0,0),.23,.10,.38)],'iron',Z,steps=6,ends=.6)
  # Brow, integral with the body.
  limb([((-.6,.05,.137),.03,.12,.42),((-.45,.075,.153),.034,.16,.42),((.45,.075,.153),.034,.16,.42),((.6,.05,.137),.03,.12,.42)],'slate',Z,steps=5,ends=.5)
  with facing((0,.056,-.006)):
   fillet((0,0,-.006),1.14,.262,.016,.026,'black',.004,5)
   with frame((0,0,.0025)):screen(1.112,.2224,'overhead',glass=.005)
  rearface=lambda u,v:np.stack([u,-.113+.09*u*u,v],-1)
  for s in (-1,1):
   o=rounded([(s*.04,-.095),(s*.42,-.085),(s*.46,.0),(s*.41,.1),(s*.04,.11)],.014)
   if not sh.Polygon(o).exterior.is_ccw:o=o[::-1]
   skin(o,rearface,.005,-.01,'slate',.002,[slot(s*.24,-.04+.02*k,.24,.008) for k in range(5)],.06)
 # The support pair turns with the display. Terminate the feeds inside
 # the overhead liner, with a short strain relief against its underside.
 with frame((x,y,0),turn=turn):
  for s in (-1,1):
   limb([((s*.36,-.05,2.31),.07,.05),((s*.36,-.09,2.38),.06,.045),((s*.36,-.1,2.46),.11,.09)],'steel',X,steps=5)
   hose([(s*.16,-.078,2.26),(s*.17,-.2,2.314),(s*.2,-.19,2.446)],.011,'rubber',9,5)
   cyl((s*.2,-.19,2.43),.021,.017,'steel',Z,12,.002)
def downlight(x,y,z,power,target,color=WW,spread=62):
 """Recessed optic. The lamp sits just below a black anti-glare throat."""
 z-=.0145
 lathe((x,y,z),[(.0,.098),(-.006,.098),(-.011,.092),(-.011,.074),(-.004,.069),(.012,.056)],'steel',n=36,cap=False)
 cyl((x,y,z+.013),.057,.003,'black',Z,28);cyl((x,y,z+.0085),.050,.003,'warmL',Z,28)
 for k in range(3):
  a=k*tau/3+.5;cap((x+.084*cos(a),y+.084*sin(a),z-.011),.004,-Z)
 light('Bridge station pool',(x,y,z-.02),target,power,color,.045,kind='SPOT',spot=spread)
def ceiling():
 # Formed trays between shallow transverse ribs. Panel sizes alternate along the room.
 down=lambda u,v:np.stack([u,v,2.448+.0*u],-1)
 ys=[26.95,28.4,29.9,31.4,32.9,34.2]
 for i in (-1,1):
  for j,(a,b) in enumerate(zip(ys,ys[1:])):
   for x1,x2,m in [(.72,1.62,'slate'),(1.63,2.74,'iron')]:
    o=rounded([(i*x1,a+.045),(i*x2,a+.045),(i*x2,b-.045),(i*x1,b-.045)],.045)
    if not sh.Polygon(o).exterior.is_ccw:o=o[::-1]
    holes=[]
    if j<4 and (j+(x1>1))%2:holes=[slot(i*(x1+x2)/2,(a+b)/2+(k-6)*.044,(x2-x1)*.6,.018) for k in range(13)]
    skin(o,down,.014,-.03,m,.005,holes,.4,flip=True)
    for p in (x1+.05,x2-.05):
     for q in (a+.095,b-.095):cap((i*p,q,2.434),.0065,-Z)
   if j:limb([((i*.62,a,2.437),.1,.05),((i*1.7,a,2.43),.075,.04),((i*2.75,a,2.425),.1,.05)],'metal',Y,steps=4,ends=.3)
  # A thin light seam, hidden in the return beside the service spine.
  bar((i*.668,27.22,2.425),(i*.668,34.1,2.425),.008,.01,'coveL')
  light('Bridge spine seam',(i*.67,30.5,2.40),(i*.75,30.5,0),5,(1,.57,.28),.03,6.2)
  for r,x,z,m in [(.026,2.8,2.40,'black'),(.017,2.858,2.408,'steel'),(.012,2.896,2.41,'cu')]:
   tube((i*x,26.95,z),(i*x,34.2,z),r,m,12)
   for k in range(9):fillet((i*x,27.2+k*.82,z-r*.4),r*2.3,.034,r*1.5,.005,'metal',.002,3)
  pod(i*1.62,31.02,i*-16)
  downlight(i*1.64,28.85,2.434,300,(i*1.64,28.4,.3))
  downlight(i*2.72,32.52,2.434,210,(i*3.1,32.52,.5))
def dais():
 """200 mm vibration-isolated platform with a recessed toe line."""
 with frame((0,32.78,0),m=Matrix.Diagonal((1,2.62/2.81,1,1))):
  spun((0,0,0),1.71,2.81,[(0,.05,.26),(.105,.05,.26),(.108,.052,.26)],'black',9)
  spun((0,0,0),1.71,2.81,[(.112,.045,.26),(.118,.012,.28),(.13,.002,.29),(.142,0,.29),(.184,0,.29),(.194,.003,.287),(.2,.012,.28),(.2015,.03,.262)],'slate',9)
  aperture((0,0,.09),1.625,2.725,[(-.004,0,.25),(-.004,-.004,.254),(.004,-.004,.254),(.004,0,.25)],'coveL',9)
  skin(rounded([(-.70,-1.2),(.70,-1.2),(.70,1.2),(-.70,1.2)],.2,6),flat,.2045,.19,'nonslip',.0025,step=2)
  for s in (-1,1):
   fillet((s*.765,.05,.2045),.045,2.1,.005,.015,'steel',.002,4)
   for k in range(9):cap((s*.765,-.95+k*.25,.2072),.0055)
  # Etched leading edge rather than a painted hazard block.
  fillet((0,-1.302,.2035),1.05,.055,.007,.012,'steel',.002,4)
  for k in range(21):box(((k-10)*.047,-1.302,.2075),(.006,.036,.0018),'black')
  label('STEP  200',(.62,-1.302,.2035),.014,'paint',-X,Y,1)
 # Recess the diffuser under the transverse rib. A short, near-vertical
 # throw keeps the wash off the adjoining service hatch.
 box((0,32.03,2.270),(1.046,.031,.02),'black',.003,.009)
 bar((-.482,32.03,2.260),(.482,32.03,2.260),.011,.004,'coveL')
 light('Bridge command desk wash',(0,32.03,2.248),(0,31.80,1.12),6,(1,.72,.48),.964,.02)
 light('Bridge dais toe line',(0,31.42,.085),(0,31.0,0),.8,(1,.55,.25),1.3,.03)
def track(x,a,b):
 """Flush floor route marker."""
 for s in (-1,1):
  fillet((s*x,(a+b)/2,.002),.05,b-a,.008,.01,'steel',.002,3)
  fillet((s*x,(a+b)/2,.0045),.022,b-a-.06,.006,.004,'black',.001,3)
  for k in range(int((b-a)/.525)):box((s*x,a+.3+k*.525,.0078),(.0055,.16,.0014),'dim' if x<2 else 'coveL')
def jump_panel():
 """Bulkhead hard points. The flat silver plate meets all four isolation feet at y=0."""
 with facing((0,0,0)):
  panel=rounded([(-.50,.51),(-.40,.41),(.40,.41),(.50,.51),(.50,1.934),(.412,2.022),(-.412,2.022),(-.50,1.934)],.034)
  vents=[slot(s*.407,1.45+k*.028,.088,.011) for s in (-1,1) for k in range(5)]
  skin(panel,flat,-.024,-.19,'iron',.009,vents,.45)
  fillet((0,1.12,-.018),.674,1.366,.020,.085,'black',.005)
  fillet((0,1.12,-.015),.644,1.336,.030,.07,'silt',.006)
  fillet((0,1.906,-.022),.644,.132,.012,.02,'navy',.004)
  for s in (-1,1):
   plane((s*.266,1.906,-.014),X,Y,.034,.006,'tealL')
   for z in (.587,1.79,1.90):cap((s*.407,z,-.024),.008)
   for z in (.52,1.72):cap((s*.26,z,0),.007)
   fillet((s*.407,1.506,-.044),.118,.158,.01,.012,'void',.002)
   # Recessed grips sit outside the hinge cheeks and the full arc of the pan.
   for z in (.775,1.24):
    lathe((s*.407,z,-.025),[(0,.031),(.012,.031),(.018,.023)],'steel',n=18)
   limb([((s*.407,z,d),.026,.024,.48) for z,d in [(.775,-.012),(.78,.034),(.82,.065),(.90,.066),(1.115,.066),(1.195,.065),(1.235,.034),(1.24,-.012)]],'rim',X,steps=4,ends=.2)
   tube((s*.407,.892,.066),(s*.407,1.123,.066),.016,'grip',16)
def aftwall(y,offsets):
 """Two forward-facing banks on the same mounting plane as the centre plot."""
 from crashseat import crashseat
 inner,outer=offsets
 span=outer-inner+1.04
 # Local +Y is the occupant's forward direction. Looking aft, port is on the right.
 with frame((0,y,0),m=basis(-X,-Y,Z)):
  plot()
  for side,first in ((1,1),(-1,3)):
   # One casting and recessed reading light span the two seats in each bank.
   with frame((side*(inner+outer)/2,0,0)):
    fillet((0,.157,2.075),span,.678,.092,.038,'iron',.012)
    fillet((0,.42,2.029),span-.15,.060,.012,.016,'black',.004)
    fillet((0,.42,2.023),span-.18,.022,.006,.006,'coveL',.002)
    light('Bridge seat wash',(0,.42,2.014),(0,.06,.97),15.87,WW,span-.18,.032)
   for serial,dx in enumerate(offsets,first):
    with frame((side*dx,0,0)):
     shared('Jump seat mount',jump_panel)
     # Leave 29 mm of dark plate inside each status light, even for the widest number.
     label('JUMP / %02d'%serial,(0,-.014,1.906),.055,'paint',X,Z,1,.18,maxw=.44)
     crashseat(serial)
def plot():
 """Keep the four-to-one orbital chart above the command couch, between the banks."""
 with facing((0,0,1.90)):
  W,H=1.84,.46
  out=rounded([(-1.032,-.358),(-.94,-.45),(.94,-.45),(1.032,-.358),(1.032,.26),(.95,.342),(-.95,.342),(-1.032,.26)],.028)
  hole=rect(0,0,W+.084,H+.084,.033,5)
  stations=(-.605,0,.605)
  pulls=[rect(x,-.36,.55,.112,.016,3) for x in stations]
  skin(out,flat,-.004,-.19,'iron',.008,[hole,*pulls],.6)
  shell([[(x,y,z) for x,y in offset(hole,q)] for z,q in [(-.053,.016),(-.035,.015),(-.011,.004),(-.0035,-.004),(-.003,-.008)]],'black',False)
  fillet((0,0,-.049),W+.077,H+.077,.018,.03,'void',.004)
  screen(W,H,'track',-.039)
  for k,x in enumerate(stations):
   with frame((x,-.36,-.024)):
    fillet((0,0,0),.542,.104,.014,.014,'black',.004,4)
    if x:keyboard(0,0,20,3,.0245,.0265,{(2,0):'amberL',(11,1):'led',(17,0):'tealL'},.007,k)
    else:
     for j in range(9):knob(((j-4)*.056,.006,.007),.015,.017,turn=j*.9)
  for s in (-1,1):
   for y in (-.32,0,.23):cap((s*.998,y,-.004),.007)
  with frame((-.82,.307,-.004)):dataplate('PLOT  /  SC07','CELESTIAL  DATUM')
  light('Bridge plot reflection',(0,0,.025),(0,-.5,1.6),3.2,(.2,.5,1),1.78,.44)
