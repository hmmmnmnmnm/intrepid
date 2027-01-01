"""Assembly checks in the same geometry used by the illustrator and the viewer.
Distances in metres. Sample angular sweeps every two degrees or less.
"""
import numpy as np
from kit import *
from mathutils.bvhtree import BVHTree
import render,folding,cargo_hatches
from ramp_check import boxes,bvh
from clearance import obstructions

def swept(key,point,axis,angle,samples=51,check=True):
 v,faces,labs=boxes(lambda name:name==key)
 assert len(faces)>5, key
 axis=V(axis).normalized();p=np.asarray(point)
 vv=v-p
 # The broad phase bounds include the full arc, not just the end positions.
 poses=np.array([np.asarray(Matrix.Rotation(float(t),3,axis)) for t in np.linspace(0.,angle,samples)])
 q0=np.min(vv,0);q1=np.max(vv,0)
 corners=np.array([[x,y,z] for x in (q0[0],q1[0]) for y in (q0[1],q1[1]) for z in (q0[2],q1[2])])
 bounds=corners@poses.transpose(0,2,1)+p
 static=boxes(lambda name:name!=key,bounds.min((0,1))-.005,bounds.max((0,1))+.005)
 fixed=bvh(static)
 touches={}
 for n,m in enumerate(poses):
  xyz=vv@m.T+p
  tree=BVHTree.FromPolygons(xyz.tolist(),faces)
  for i,j in fixed.overlap(tree):
   name,mat=static[2][i]
   size=labs[j][1]
   if name=='Airframe / Ramp side frames' and mat=='nickel' and key in cargo_hatches.PIVOTS:
    # The 70 mm pins and their concentric bosses intentionally share a bearing.
    pin=static[0][list(static[1][i])]
    if np.max(np.linalg.norm(pin[:,:2]-p[None,:2],axis=1))<=.0351:continue
   pos=xyz[list(faces[j])].mean(0)
   if not key in cargo_hatches.PIVOTS:
    # Exclude only the hinge bosses, not the linked arm beyond the pivot.
    u=pos-p;d=np.linalg.norm(u-axis*np.dot(axis,u))
    if d<(.127 if 'bunk' in key else .063):continue
   touches.setdefault((name,mat,size),(round(n*abs(math.degrees(angle))/(samples-1),1),pos.round(4).tolist(),static[0][list(static[1][i])].mean(0).round(4).tolist()))
 print(key, 'degrees',round(abs(math.degrees(angle)),1),'poses',samples,
       'open',xyz.min(0).round(3),xyz.max(0).round(3),'contacts',len(touches),flush=True)
 for k,q in list(touches.items())[:14]:print('  ',k,q)
 if check:assert not touches
 return xyz,touches

def jump_plates():
 # The seat number and both status lights share the same face. Check the
 # actual glyph extents since the four serial numbers have different widths.
 bridge=SHIP['bridge']
 marks={'paint':[], 'tealL':[]}
 for (part,mat,*_),(v,_,_) in data.items():
  if part=='Crew deck / Command / Bridge' and mat in marks:
   marks[mat].extend(x for x,y,z in v if abs(y+bridge['jumpMount']+.014)<.001 and abs(z-1.906)<.066)
 for side in (-1,1):
  for offset in bridge['jumpOffsets']:
   cx=side*offset
   ink=[x for x in marks['paint'] if abs(x-cx)<.5]
   left=[x for x in marks['tealL'] if cx-.5<x<cx]
   right=[x for x in marks['tealL'] if cx<x<cx+.5]
   assert ink and left and right, ('Incomplete jump seat plate',cx)
   gap=min(min(ink)-max(left),min(right)-max(ink))
   assert gap>=.029, ('Jump seat lettering too close to indicator',cx,gap)

def verify(cargo=True,interior=True):
 data.clear();lights.clear();folding.BUNKS.clear()
 render.interiors()
 if cargo:render.exterior(False)
 findings=[]
 if cargo:
  cfg=SHIP['cargoHatches']
  assert len(cargo_hatches.PIVOTS)==2
  # Only retractable locks and their removable loads leave the swept lane.
  # Permanently mounted crane gear must still clear the whole length.
  import freight
  cargo_parts=tuple(key for key,rule in freight.RIG.items() if rule['role'] in ('seat','lower','upper'))
  for name,p in cargo_hatches.PIVOTS.items():
   side=1 if p[0]>0 else -1
   assert np.allclose([abs(p[0]),p[1]],cfg['pivot'])
   xyz,t=swept(name,p,Z,-side*cargo_hatches.SWING,51,False)
   if t:findings.append(name)
   low,high=sorted((side*(cfg['inner']+.001),side*(cfg['outer']-.001)))
   # Include the continuous cargo deck and sill. Top of tread grit is 2 mm.
   hits=obstructions((low,cfg['station']+.001,cfg['sill']+.003),(high,p[1]+3.5,cfg['sill']+cfg['height']-.001),('Airframe / Cargo hatch /',))
   print('  Clear loading aperture',cfg['outer']-cfg['inner'],'x',cfg['height'],hits)
   if hits:findings.append(name+' threshold')
   assert np.min(xyz[:,0]*side)>cfg['outer']
   # The jamb is wider than the box corridor. Test the full 20.25 m
   # fitted run plus a 20 mm guard either side, up to the crane plane.
   cx=(low+high)*.5
   half=SHIP['freight']['box'][0]/2+.02
   head=cfg['sill']+cfg['height']-SHIP['freight']['side']['hoist']
   hits=obstructions((cx-half,SHIP['cargoFore']+.437,cfg['sill']+.025),
                     (cx+half,cfg['station'],head),('Airframe / Cargo hatch /',*cargo_parts))
   if hits:print('  Freight lane',hits);findings.append(name+' lane')
  a=SHIP['bayStairs']
  hits=obstructions((-5.39,a['fore']+.03,-2.627),(5.39,a['aft']-.041,2.155),('Vehicle deck /','Crew deck /'))
  print('Wheel well vs stairs',hits)
  if hits:findings.append('staircase')
 if interior:
  jump_plates()
  h=list(folding.hinges())
  assert len(h)==8
  for key,kind,d in h:
   v,t=swept(key,d['pivot'],d['axis'],d['open'],47,False)
   if t:findings.append(key)
   if kind=='bunks':assert np.ptp(v[:,1])>2.1 and v[:,2].min()>.076
   else:assert np.ptp(v[:,2])<.20 and .34<v[:,2].min()<.49
  assert sorted(k for _,k,_ in h)==['bridgeSeats']*4+['bunks']*2+['shopSeats']*2
 print('Interferences',findings)
 assert not findings
if __name__=='__main__':verify('--cabin' not in sys.argv, '--cargo' not in sys.argv)
