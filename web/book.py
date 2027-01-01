"""Typeset Intrepid's refit guide from the published plates and actual camera frames."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import struct
import sys
from io import BytesIO

from pypdf import PdfReader, PdfWriter, Transformation
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A3, landscape
from reportlab.lib.utils import ImageReader, simpleSplit
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas
from reportlab import rl_config

ROOT=Path(__file__).absolute().parents[1]
ART=ROOT/'model/assets'
R=ROOT/'renders'
TEMP=ROOT/'tmp/pdfs'
OUTPUT=ROOT/'output/pdf/Intrepid-refit.pdf'
VIEWER='https://gersham.github.io/intrepid/viewer/'
WIDTH,HEIGHT=landscape(A3)
BG='#091622'
PAPER='#ecf2f6'
FROST='#a5c3d4'
GOLD='#ffbe67'
MINT='#78dfcf'
LINE='#305266'
M=38
W=WIDTH-2*M
H=HEIGHT-2*M
C=WIDTH/2
font='Barlow'
compact='BarlowCondensed'
pdfmetrics.registerFont(TTFont(font,str(ART/'barlow-Barlow-Bold.ttf')))
pdfmetrics.registerFont(TTFont(compact,str(ART/'barlowcondensed-BarlowCondensed-SemiBold.ttf')))


def photo_routes():
    catalogue=ROOT/'site/catalogue.json'
    if not catalogue.is_file():
        # The standalone kit has its own, larger catalogue of full-size prints.
        return json.loads(subprocess.check_output(['node',str(ROOT/'web/photo-routes.mjs')]))
    photographs={item['id']:item['camera'] for item in json.loads(catalogue.read_bytes())}
    details=json.loads((ROOT/'site/guide-views.json').read_bytes())
    assert not photographs.keys() & details.keys()
    return {key:'#'+view for key,view in (photographs|details).items()}


class Guide:
    def __init__(self,proof=False,web=False,photos=R/'final'):
        self.proof=proof
        self.web=web
        self.photos=photos
        viewer=ROOT/'docs/viewer/index.html'
        self.viewer=VIEWER
        if viewer.is_file():
            self.viewer+='?v='+hashlib.sha256(viewer.read_bytes()).hexdigest()[:12]
        # JPEG streams can be embedded directly in the PDF.
        rl_config.useA85=0
        self.buffer=BytesIO()
        self.c=Canvas(self.buffer,pagesize=(WIDTH,HEIGHT),pageCompression=1,invariant=1)
        self.c.setTitle('Intrepid  /  SC-07   -   Crew and systems refit')
        self.c.setAuthor('Deep Survey Service')
        self.c.setCreator('Deep Survey Service')
        self.c.setSubject('Crew and vehicle decks, mission bays, rescue capsule, landing gear and orbital survey craft')
        self.plates=[]
        self.titles=[]
        self.studies=json.loads(Path(os.environ['INTREPID_PROOF_SET']).read_text()) if proof and os.getenv('INTREPID_PROOF_SET') else {}
        self.shots=set()
        self.routes=photo_routes()
        self.linked=[]
        TEMP.mkdir(parents=True,exist_ok=True)
        self.aliases=json.loads((R/'work/proofs.json').read_text()) if proof else {}

    def txt(self,x,y,s,size=15,color=PAPER,face='Helvetica',right=False,limit=None):
        w=pdfmetrics.stringWidth(s,face,size)
        if limit and w>limit+.2:
            raise ValueError((s,w,limit))
        if right:x-=w
        assert x>0 and x+w<WIDTH and 0<y<HEIGHT,(s,x,y)
        self.c.setFillColor(HexColor(color))
        self.c.setFont(face,size)
        self.c.drawString(x,y,s)
        return w

    def paragraph(self,x,y,text,width,size=15,leading=20,rows=3):
        lines=simpleSplit(text,'Helvetica',size,width)
        if len(lines)>rows:raise ValueError((lines,width))
        for n,line in enumerate(lines):
            self.txt(x,y-n*leading,line,size,FROST,limit=width)

    def line(self,x,y,w,color=LINE):
        self.c.setStrokeColor(HexColor(color))
        self.c.setLineWidth(.85)
        self.c.line(x,y,x+w,y)

    def page(self,title):
        if self.titles:self.c.showPage()
        self.titles.append(title)
        self.c.bookmarkPage('p'+str(len(self.titles)))
        self.c.setFillColor(HexColor(BG))
        self.c.rect(0,0,WIDTH,HEIGHT,fill=1,stroke=0)

    def footer(self,x=M):
        y=42
        self.line(x,y+21,WIDTH-M-x)
        self.txt(x,y,'SC-07     /     INTREPID',13.2,MINT,compact)
        if len(self.titles)>2:
            self.txt(x+146,y,'CONTENTS',13.2,FROST,compact)
            self.c.linkRect('Contents','p2',(x+138,y-6,x+230,y+17),relative=0,thickness=0)
            self.txt(WIDTH-M-46,y,'OPEN PHOTO    /    SHIP SIMULATOR',12.6,MINT,compact,True,
                     limit=WIDTH-M-46-x-228)
        self.txt(WIDTH-M,y,'%02d'%len(self.titles),15,GOLD,compact,True)

    def photo(self,name,x,y,w,h,cover=True):
        path=self.photos/(name+'.png')
        if name in self.studies:
            path=R/self.studies[name]
        elif self.proof:
            # The refit proofs are generated from these same cameras during
            # framing. Prefer them to the older gallery where both exist.
            for folder in ['work/prints','work/print-test','work/refined','work/refit','final','refit']:
                candidate=R/folder/(name+'.png')
                if candidate.is_file():
                    path=candidate
                    break
            else:path=R/self.aliases.get(name,'refit/'+name+'.png')
        if not path.is_file():raise FileNotFoundError(path)
        self.shots.add(name)
        # Limit photographic resolution to the size on the sheet for the web
        # edition. Charts, typography, links and bookmarks stay at full precision.
        with path.open('rb') as source:
            header=source.read(24)
            if header[:8]!=b'\x89PNG\r\n\x1a\n':raise ValueError(path)
            original_width=struct.unpack('>I',header[16:20])[0]
            if not self.proof and original_width<2800:raise ValueError((path,original_width))
            source.seek(0)
            digest=hashlib.file_digest(source,'sha256').hexdigest()[:16]
        pixels=min(2560,max(800,round(2.45*w))) if self.web else None
        suffix=f'-{pixels}w-q88' if pixels else ''
        jpg=TEMP/(name+'-'+digest+suffix+'.jpg')
        if not jpg.exists():
            pending=jpg.with_suffix('.pending.jpg')
            resize=['-resize',f'{pixels}x>','-strip'] if pixels else []
            subprocess.run(['magick',str(path),*resize,'-sampling-factor','4:4:4',
                            '-quality','88' if pixels else '94',str(pending)],
                           env=dict(os.environ,MAGICK_THREAD_LIMIT='2'),check=True)
            pending.replace(jpg)
        pic=ImageReader(str(jpg))
        a,b=pic.getSize()
        scale=(max if cover else min)(w/a,h/b)
        a*=scale
        b*=scale
        self.c.saveState()
        clip=self.c.beginPath()
        clip.rect(x,y,w,h)
        self.c.clipPath(clip,stroke=0)
        self.c.drawImage(pic,x+(w-a)/2,y+(h-b)/2,a,b)
        self.c.restoreState()
        if len(self.titles)>2:
            route=self.routes[name]
            assert route.startswith('#'),name
            url=self.viewer+route
            self.linked.append((len(self.titles)-1,url))
            # Do not make the letterbox margins or captions clickable.
            dx,dy=max((w-a)/2,0),max((h-b)/2,0)
            self.c.linkURL(url,(x+dx,y+dy,x+w-dx,y+h-dy),relative=0,thickness=0)

    def plate(self,name,max_width=621):
        svg=R/'sheets'/(name+'.svg')
        file=TEMP/(name+'-vector.pdf')
        if not file.is_file() or file.stat().st_mtime_ns<svg.stat().st_mtime_ns:
            subprocess.run(['rsvg-convert','-f','pdf',str(svg),'-o',str(file)],check=True)
        p=PdfReader(file).pages[0]
        scale=min(max_width/float(p.mediabox.width),(HEIGHT-37)/float(p.mediabox.height))
        w,h=float(p.mediabox.width)*scale,float(p.mediabox.height)*scale
        self.plates.append((len(self.titles)-1,p,scale,17,(HEIGHT-h)/2))
        return 17+w+35

    def spread(self,plate,section,name,text,photos):
        self.page(name)
        x=self.plate(plate)
        w=WIDTH-M-x
        self.footer(x)
        self.txt(x,HEIGHT-53,section.upper(),15.5,GOLD,compact)
        self.txt(x,HEIGHT-98,name,37,PAPER,font,limit=w)
        self.paragraph(x,HEIGHT-123,text,w,15,19.5)
        ph=min(256,w*9/16)
        for i,(shot,caption) in enumerate(photos):
            y=HEIGHT-190-ph-i*(ph+42)
            self.photo(shot,x,y,w,ph,cover=False)
            self.txt(x,y-21,caption,14.3,PAPER,compact,limit=w)
        assert y-21>=76

    def quad(self,section,title,photos,cover=True):
        self.page(title)
        self.txt(M,HEIGHT-51,section.upper(),15.5,GOLD,compact)
        self.txt(M,HEIGHT-96,title,36,PAPER,font)
        self.footer()
        for i,(shot,caption) in enumerate(photos):
            w=(W-20)/2
            x=M+i%2*(w+20)
            y=HEIGHT-114-276-i//2*321
            self.photo(shot,x,y,w,276,cover=cover)
            self.txt(x,y-20,caption,14.5,PAPER,compact,limit=w)

    def cover(self):
        self.page('Intrepid')
        self.photo('orbit',0,HEIGHT-613,WIDTH,613)
        self.txt(M,186,'SC-07     /     DEEP SURVEY SCOUT',18,MINT,compact)
        self.txt(M-4,89,'INTREPID',95,PAPER,font)
        self.txt(M,43,'CREW AND SYSTEMS REFIT     /     AIRFRAME AND DECK PLANS',16.2,FROST,compact)
        for i,(number,unit) in enumerate([('88.20 m','OVERALL'),('03','CREW'),('02','GUEST BERTHS')]):
            x=607+i*194
            self.line(x,182,159)
            self.txt(x,119,number,37,GOLD,font)
            self.txt(x,88,unit,16,FROST,compact)
        self.c.linkRect('Open contents','p2',(0,0,WIDTH,HEIGHT),relative=0,thickness=0)

    def contents(self,items):
        self.page('General arrangement')
        x=self.plate('main')
        w=WIDTH-M-x
        self.txt(x,HEIGHT-56,'01    /    GENERAL ARRANGEMENT',16,GOLD,compact)
        self.txt(x,HEIGHT-102,'Aboard Intrepid',41,PAPER,font,limit=w)
        self.paragraph(x,HEIGHT-134,
            'Start at the bridge. Follow either side passage aft to the machinery, then cycle through a bay lock to reach the vehicle deck. The grated service runs connect the two passages above and below avionics.',w,16,21)
        rows=(len(items)+1)//2
        pitch=(HEIGHT-267)/rows
        column=(w-22)/2
        for k,(i,title,summary) in enumerate(items):
            cx=x+(k//rows)*(column+22)
            y=HEIGHT-195-(k%rows)*pitch
            self.line(cx,y,column)
            self.txt(cx,y-20,'%02d'%i,16.8,GOLD,compact)
            self.txt(cx+32,y-15,title,15,PAPER,font,limit=column-33)
            self.txt(cx+32,y-27,summary,11.5,FROST,'Helvetica',limit=column-33)
            self.c.linkRect(title,'p'+str(i),(cx,y-pitch+.4,cx+column,y),relative=0,thickness=0)
        assert y-pitch>71 and pitch>31.6
        self.footer(x)

    def section(self):
        self.page('Hull and deck levels')
        self.txt(M,HEIGHT-55,'02    /    SIDE ELEVATION',15.5,GOLD,compact)
        self.txt(M,HEIGHT-102,'Hull and deck levels',41,PAPER,font)
        self.txt(WIDTH-M,HEIGHT-93,'BOW AT LEFT     /     LANDING GEAR DOWN',15,MINT,compact,True)
        self.photo('section',M,HEIGHT-361,W,237,False)
        self.txt(M,HEIGHT-392,'The crew deck runs level from the bow lift to the workshop. The vehicle bay sits 2.5 m lower, with 6.6 m of headroom.',16,FROST)
        for i,(shot,title,body) in enumerate([
            ('sectionfore','Forward section','The pressure car descends through the keel. Its base seals the exterior in flight. The boarding step stops 20 cm above the apron.'),
            ('sectionaft','Aft section','The tall drive and power plants fill the machinery spaces above and below the crew deck. Only the lower ramp moves under the fixed tail.')]):
            w=(W-20)/2
            x=M+i*(w+20)
            self.photo(shot,x,217,w,193,False)
            self.txt(x,182,title,22,PAPER,font)
            self.paragraph(x,153,body,w-12,15,20)
        self.footer()

    def finish(self):
        self.c.save()
        pdf=PdfReader(BytesIO(self.buffer.getvalue()))
        writer=PdfWriter(clone_from=pdf)
        for idx,p,scale,x,y in self.plates:
            writer.pages[idx].merge_transformed_page(p,Transformation().scale(scale).translate(x,y))
            writer.pages[idx].compress_content_streams()
        writer.add_metadata({'/Title':'Intrepid SC-07   /   Crew and systems refit','/Author':'Deep Survey Service'})
        for i,title in enumerate(self.titles):writer.add_outline_item(title=title,page_number=i)
        dest=TEMP/'Intrepid-proof.pdf' if self.proof else OUTPUT
        if self.web:
            dest=ROOT/'docs/Intrepid-refit.pdf'
        dest.parent.mkdir(parents=True,exist_ok=True)
        part=dest.with_suffix('.pending.pdf')
        writer.write(part)
        check=PdfReader(part)
        assert len(check.pages)==len(self.titles)==len(check.outline)==38
        if self.web:
            assert part.stat().st_size<50*1024**2,'Web edition exceeds its 50 MiB budget'
        assert [check.get_destination_page_number(entry) for entry in check.outline]==list(range(len(self.titles)))
        # The cover and each footer return to the contents page. Every
        # contents row must still jump to its chapter after merging the SVGs.
        viewers=[]
        for i,page in enumerate(check.pages):
            destinations=[]
            for ref in page.get('/Annots',()):
                annotation=ref.get_object()
                uri=annotation.get('/A',{}).get('/URI','')
                if uri.startswith(VIEWER):
                    viewers.append((i,uri))
                    x,y,x2,y2=annotation['/Rect']
                    assert 0<=x<x2<=WIDTH+.01 and 0<=y<y2<=HEIGHT+.01
                if '/Dest' in annotation:
                    destinations.append(check.get_page_number(annotation['/Dest'][0].get_object()))
            expected=list(range(2,len(self.titles))) if i==1 else [1]
            assert destinations==expected,(i,destinations,expected)
        assert viewers==self.linked and len(viewers)>=len(self.shots)-1
        print('Verified',len(viewers),'online links from photos to the matching 3D views.')
        subprocess.run(['qpdf','--check',str(part)],check=True)
        part.replace(dest)
        print('Verified',len(self.titles),'pages,',len(self.plates),'vector plates and',len(self.shots),'camera views in',dest)


def build(proof=False,web=False,photos=R/'final'):
    cells=json.loads(subprocess.check_output(
        [sys.executable,'-B',str(ROOT/'model/tankage.py'),'--json']))['cells']
    feed=[cell for cell in cells if cell['kind']=='combined']
    fresh=[cell for cell in cells if cell['kind']=='fresh']
    tail=[cell for cell in feed if cell['bank']=='Fixed tail']
    carbon=sum(c['carbonKg'] for c in feed)
    water=sum(c['waterKg'] for c in feed)
    fresh_litres=sum(c['water'] for c in fresh)*1000
    tail_capacity=sum(c['volume'] for c in tail)
    b=Guide(proof,web,photos)
    b.cover()
    b.contents([
        (3,'Hull and deck levels','Longitudinal sections'),
        (4,'Command deck','Three stations and four jump seats'),
        (5,'At the controls','Helm, reactor feeds and jump field'),
        (6,'Private quarters','Three crew cabins and an office'),
        (7,'Crew cabins','Berths, storage and washrooms'),
        (8,'Guest office','Day and overnight arrangements'),
        (9,'Mess and lounge','Dining, settee and nameplate'),
        (10,'Off watch','Galley and the exterior display'),
        (11,'Medical and laboratory','Autodoctor and sample bench'),
        (12,'Workshop','Two crash seats and transverse stairs'),
        (13,'Vehicle bay','Clearances and deck restraints'),
        (14,'Freight holds','Two side-swing loading doors'),
        (15,'Boarding lift','Travel, ground clearance and step'),
        (16,'Pressure doors','Isolation and machinery access'),
        (17,'Docking and EVA','Cross passage, collars and suits'),
        (18,'Inside the junction','Roof lift, repair bays and avionics'),
        (19,'Drive access','Crossings and machinery displays'),
        (20,'Jeffries tubes','Four ladders and two service levels'),
        (21,'Torch maintenance','Direct casing access from P4 and S4'),
        (22,'Ground refuelling','Flush covers and recessed sockets'),
        (23,'Carbon and water','Fuel load and the fixed tail'),
        (24,'Inside the hull','Wings, overhead, keel and crew water'),
        (25,'Outer hull','Folded armour, twin rails and optics'),
        (26,'Wings and tail','Profile, nameplate and gas intakes'),
        (27,'Landing and loading','Tripod gear and vehicle ramp'),
        (28,'Main landing shoes','Outboard pivots and folding side leaves'),
        (29,'Uneven ground','Independent tread carriers'),
        (30,'Bridge escape trunk','Floor hatch and pod entrance'),
        (31,'Six-seat capsule','Inside the pod and separation'),
        (32,'Three mission bays','Two magazines and a survey array'),
        (33,'Service hatches and wing mounts','Above and below the flight surfaces'),
        (34,'Survey attic','Six concealed bow probes'),
        (35,'Bow cross sections','Three probe pairs above the crew deck'),
        (36,'Horizontal launch','Port and starboard banks and aerial scouts'),
        (37,'Ten locations','Outside and on the display walls'),
        (38,'Watch handover','Simulator controls and departure checks'),
    ])
    b.section()
    b.spread('bridge-seats','03    /    Flight stations','Command deck',
        'The captain sits 20 cm above the centre aisle. Helm and operations sit 18 cm below it. Four forward-facing jump seats fold against the aft wall.',
        [('deck','The 6.72 m forward display wraps 2.12 m aft on each side.'),
         ('jumpopen','Both pairs fold against the aft wall, clear of the port and starboard exits.')])
    b.quad('03    /    Flight stations','At the controls',[
        ('command','Command    /    Read the fix to port and the eight freight locks to starboard.'),
        ('helmwatch','Helm    /    The horizon banks behind the fixed amber wing. Read pitch on the right.'),
        ('powerwatch','Operations    /    Each plant supplies 20 GW. Both torches are idle in low orbit.'),
        ('transitwatch','Jump    /    At 450 c the plot shows the field. The drive draws 100 GW above ship load.')])
    b.spread('quarters-night','04    /    Accommodation','Private quarters',
        'The captain and the guest office are to port. Both single crew cabins are to starboard. A compact shared shower and toilet sit just off the spine.',
        [('captain','Captain’s quarters with a reading nook and a private berth.'),
         ('head','A single door on the spine serves both the shower and toilet.')])
    b.quad('04    /    Accommodation','Crew cabins',[
        ('berths','Crew 01 has one fixed bunk with a reading light.'),
        ('crew2','Crew 02 occupies the wider aft end of the accommodation block.'),
        ('shower','A private shower, basin and toilet open directly into Crew 01.'),
        ('captbath','The captain’s washroom opens beside the berth.')])
    b.spread('guest-night','04    /    Accommodation','Guest office',
        'Both berths hinge down from the outboard wall. A fixed ladder clears their swing. The desk stays in place. Guests use the common washroom across the passage.',
        [('guest','Day arrangement with both bunks secured to the wall.'),
         ('guestnight','Overnight arrangement for two guests.')])
    b.spread('lounge','04    /    Accommodation','Mess and lounge',
        'The forward passage opens into the mess. Six dine to port. Across the aisle a curved settee faces a live view from the starboard wing. The brass nameplate sits just above the seat backs.',
        [('table','The oak tabletop sits inside a raised rim.'),
         ('nameplate','A recessed lamp picks out the cast letters and compass rose.')])
    b.quad('04    /    Accommodation','Off watch',[
        ('wardroom','The table and six chairs leave the centre passage open.'),
        ('galley','The galley faces the seats on the starboard side.'),
        ('social','A planted divider screens the lounge from the passage.'),
        ('lounge','The picture on the aft wall follows the ship’s attitude.')])
    b.spread('clinic','04    /    Forward deck','Medical and laboratory',
        'Forward of the mess, the autodoctor occupies the port treatment room. Its two instruments park against the scanner arch so a crew member can reach the cradle from the aisle.',
        [('autodoctor','A second vital signs display sits at the foot of the cradle.'),
         ('lab','The sample bench lies across the passage to starboard.')])
    b.spread('workshop-seats','05    /    Engineering','Workshop',
        'Two folding crash seats flank the observation windows. Beyond the bay locks, two flights of 12 open risers descend to a shared 2.76 m landing.',
        [('auxopen','A workshop seat with the pan down and harness ready.'),
         ('crossstairs','Ramp hydraulics sit under the port stairs, the compressor under starboard.')])
    b.spread('vehicle-bay','05    /    Lower deck','Vehicle bay',
        'The 11.1 m by 14 m bay rises 6.6 m to the deckhead. Allow 2 m around the carrier and its deck restraints. The ramp curves over the hinge on a 3 m radius.',
        [('hold','Check the landing plate before releasing the deck restraints.'),
         ('lash','Crossed restraints connect the tow points to recessed deck fittings.')])
    b.spread('loading','05    /    Lower deck','Freight holds',
        'On patrol, stow four containers in each side hold, two high, clear of the doors. With the carrier ashore, load six per side and twelve in the centre for 24 TEU.',
        [('sternlift','The two hoists collect freight from the apron, clear of the ramp.'),
         ('tierlocks','At full load, each stack bears on four deck locks and four tier locks.')])
    b.spread('lift','06    /    Surface access','Boarding lift',
        'Press PUSH in the cabin to descend 4.68 m. The car collects its flush base from the keel. A two-stage collar shields the guides and a sliding step stops 20 cm above the apron.',
        [('keelseal','The armoured base closes the keel. The service trays run inside the skin.'),
         ('sleeves','The two sleeves overlap by 20.5 cm when fully extended.')])
    b.quad('07    /    Pressure boundaries','Pressure doors',[
        ('containment','The forward bulkhead seals the plant passage. Chevrons mark upward travel.'),
        ('baylock','The stairhead stays sealed while the passage side of the lock is open.'),
        ('sealed','Interior doors close after 20 seconds. An occupied doorway stays open until clear.'),
        ('dockopen','Close both inner hatches before opening the outer docking hatch on that side.')])
    b.spread('access','07    /    Pressure boundaries','Docking and EVA',
        'Both bridge exits line up with the side locks at station 34.08. The suit rooms lie aft of the locks. Each opens onto a passage and into its own docking chamber.',
        [('docking','Two inner doors and a split outer plug enclose each chamber.'),
         ('suit','Four pressure suits hang ready in each of the two EVA rooms.')])
    b.quad('07    /    Command passage','Inside the junction',[
        ('weathergate','Lift DR-01 runs from the junction to the weather deck through the upper lock.'),
        ('fieldteam','Grease and Lefty in S1. Patch and Tally take the port watch.'),
        ('arsenal','Weapon lockers are beside the pressure suits inside each EVA room.'),
        ('core','The status lamps on each rack show activity across the avionics core.')])
    b.spread('machinery','08    /    Engineering','Drive access',
        'Grated walkways connect the two passages fore and aft of the jump drive. Follow the centre aisle between the plants. Check load and coolant flow on the bulkhead displays.',
        [('jumpstatus','The jump drive monitor is on the forward crossing.'),
         ('plantcross','The plant repeater faces the crossing beside the workshop.')])
    b.spread('tubes','08    /    Engineering','Jeffries tubes',
        'Ladder hatches inside the stores serve both machinery decks. From avionics, a single grated trunk runs forward above the cabins. Two run aft to the tail.',
        [('crown','Blue markers trace the upper run above the passage.'),
         ('bilge','Amber markers pick out the lower pipes and return ladders.')])
    b.spread('engines','08    /    Engineering','Torch maintenance',
        'P4 and S4 lead directly to the torch casings. The fuel cells stop 30 cm short of each end of the opening. Each duct opens into a 5.1 m slot with four vanes, 3 m aft of the wing.',
        [('torchroom','Starboard access, looking outboard from the passage.'),
         ('torchservice','Port diagnostic panel and inspection cover.')])
    b.spread('refuel','09    /    Ground service','Ground refuelling',
        'Connect dry graphite to port and torch water to starboard. Each smaller port beneath a power plant takes one 5.2 kg synthetic diamond rod. Seal all four covers before flight.',
        [('plantfeed','The starboard cartridge sits directly below its power plant.'),
         ('refuelopen','A bond stud and bleed cap flank the recessed coupling.')])
    b.spread('tankage','09    /    Propulsion','Carbon and water',
        f'Each of the {len(feed)} vessels holds a screened bed of graphite pellets. Water fills the gaps and the space above the bed. Both feeds are metered separately.',
        [('fuelcut',f'The reference load carries {carbon:,.0f} kg of graphite and {water:,.0f} kg of water.'),
         ('tailcut',f'Above the ramp and cargo doors, {len(tail)} tanks enclose {tail_capacity:,.3f} m³.')])
    b.quad('09    /    Propulsion','Inside the hull',[
        ('wingcut','Gaps in the wing banks give the crew direct access to both torches.'),
        ('atticcut','Two transverse tanks fit between the three mission packs.'),
        ('keelcut','The lower tanks clear the rescue capsule and the landing gear.'),
        ('watercut',f'The {len(fresh)} isolated tanks in the forward belly carry {fresh_litres:,.0f} litres for the crew.')],False)
    b.spread('airframe','09    /    Airframe','Outer hull',
        'A straight crease runs from the chisel nose to each shoulder. The wingtip housings bring the span to 45.61 m. The weather deck lift closes flush with the sloping plate over the bridge junction.',
        [('foredeck','The twin rails sit at 2 degrees. The mount rises 0.88 m above its bearing.'),
         ('wing','Flat armour folds around the recessed optic at the port wingtip.')])
    b.quad('09    /    Airframe','Wings and tail',[
        ('elevons','Outboard of the torches, each wing tapers to four thin trailing panels.'),
        ('sideaft','The tail rises in one slope past the ramp. Both fins cant 32 degrees outboard.'),
        ('sternmark','The short tail carries the ship’s name between the position lights.'),
        ('intakeopen','In atmosphere, three leaves slide into each lip to uncover the gas separator.')])
    b.quad('09    /    Airframe','Landing and loading',[
        ('undercarriage','Both main legs swing out from beneath the workshop to stand vertically.'),
        ('nosepad','The forward leg swings aft. The pad opens to 5.37 by 5.58 m.'),
        ('rampfoot','The plate adds 674 mm of reach. Its tip clears a level apron by 4 mm.'),
        ('sealaft','The outer skin closes over both actuator channels under the fixed tail.')])
    b.spread('gear','10    /    Landing gear','Main landing shoes',
        'The outer trunnion takes the leg from its inboard stowage to vertical. At the foot, pinned stays brace the two leaves against the centre frame. The shoe spans 7.80 m by 4.16 m.',
        [('strut-main','The rocker sits low between the two pairs of stays.'),
         ('strut-partial','The side leaves fold to clear the edges of the well.')])
    b.quad('10    /    Landing gear','Uneven ground',[
        ('strut-sole','Fifteen tread carriers form the main sole. Each carries three contact strips.'),
        ('strut-fault','Independent spring travel lets adjacent blocks sit on opposite sides of a step.'),
        ('strut-pivot','The tread tilts locally to follow the slope beneath the edge of the frame.'),
        ('strut-nosebed','Sixteen carriers take up uneven ground under the nose shoe.')])
    b.spread('escape-pod','11    /    Rescue','Bridge escape trunk',
        'A 1.06 m opening in the bridge floor leads straight into the capsule. The nose leg moved 3.70 m forward to clear the pod. Both sets of hatch leaves slide away beneath the walking surface.',
        [('rescuedeck','The sealed floor hatch lies on the bridge centreline.'),
         ('rescueopen','Look through both open hatches into the aisle below.')])
    b.quad('11    /    Rescue','Six-seat capsule',[
        ('lifeboat','Two rows of three couches face the central aisle beneath the bridge.'),
        ('bellyseal','The bottom plate completes the keel just behind the nose gear.'),
        ('eject','Seal both hatches before releasing the capsule from the bridge trunk.'),
        ('capsule','The capsule drops 5.65 m clear of its cradle.')])
    b.spread('dorsal-open','12    /    Mission equipment','Three mission bays',
        'Follow the incline aft to the three level sockets. A metre of deck separates each pair. Every socket accepts a 36-cell magazine or a survey cartridge.',
        [('baydoors','A and C each carry 36 cells under four covers.'),
         ('payload','Bay B holds the survey instruments between the magazines.')])
    b.quad('12    /    Mission equipment','Service hatches and wing mounts',[
        ('overhaul','The deck rises 1.52 m over 11.9 m, from ahead of the jump hatch to Bay A.'),
        ('overhaulopen','Each plate swings on two pins. Keep the hinge side clear during an overhaul.'),
        ('guardtop','On the ground, two mounts rise above the wings.'),
        ('guardlow','Two lower mounts drop beneath the wings. All four stow for flight.')])
    b.spread('launch-deck','13    /    Survey craft','Survey attic',
        'Each bow shoulder carries three probes in 2 m³ cradles above the cabins. Mark the launch side clear before withdrawing the shutter. The probe leaves horizontally.',
        [('orbitalout','The three port trays carry probes 01, 03 and 05.'),
         ('orbitalrack','Three flush hatches sit forward of the nameplate on each side.')])
    b.quad('13    /    Survey craft','Bow cross sections',[
        ('probecut','Above the ceilings, six cradles flank a central service run.'),
        ('noseframe','01 and 02    /    Looking forward, medical lies to port.'),
        ('probestation','03 and 04    /    The laboratory sits to starboard.'),
        ('loungeframe','05 and 06    /    The shoulders widen above the mess.')],cover=False)
    b.quad('13    /    Survey craft','Horizontal launch',[
        ('orbitalmid','Each shutter releases from its seat, then slides aft along the shoulder.'),
        ('orbitalprobe','The probes travel 4.66 m outboard. Their optics turn once clear of the ship.'),
        ('orbitalpair','The two banks launch independently or in three opposing pairs.'),
        ('quadout','Eight atmospheric scouts share one separate hatch on the foredeck.')])
    b.page('Ten locations')
    b.txt(M,HEIGHT-51,'14    /    EXTERIOR CAMERAS',15.5,GOLD,compact)
    b.txt(M,HEIGHT-95,'Ten locations',36,PAPER,font)
    b.txt(WIDTH-M,HEIGHT-89,'The bridge takes the forward feed. The lounge looks out from the starboard wing.',15,FROST,'Helvetica',True,limit=W-310)
    b.footer()
    for i,(key,title) in enumerate([
            ('berth','Caldera 09'),('atmosphere','Atmospheric flight'),('jovian','Jovian scoop'),('moon','Low lunar orbit'),
            ('earth','Low Earth orbit'),('rings','Ringed world'),('belt','Asteroid belt'),('deep','Deep space'),
            ('warp','At warp'),('rocky','Alien rocky world')]):
        w=(W-4*14)/5
        h=w*9/16
        x=M+(i%5)*(w+14)
        y=HEIGHT-111-(i//5)*170-h
        b.photo('world-orbit-'+key,x,y,w,h)
        b.txt(x,y-20,title,15,PAPER,compact,limit=w)
    for i,(key,title) in enumerate([
            ('command-warp','Bridge    /    Star trails mark the direction of travel at warp.'),
            ('lounge-rocky','Lounge    /    The wall display looks out over the rocky world.')]):
        w=(W-18)/2
        x=M+i*(w+18)
        b.photo('world-'+key,x,109,w,269)
        b.txt(x,89,title,14.5,PAPER,compact,limit=w)
    b.page('Watch handover')
    b.txt(M,HEIGHT-54,'15    /    FLIGHT OPERATIONS',15.5,GOLD,compact)
    b.txt(M,HEIGHT-105,'Watch handover',42,PAPER,font)
    b.photo('trailing',M,HEIGHT-413,W,276)
    b.footer()
    w=(W-30)/2
    for i,(heading,table) in enumerate([
        ('Watch simulator',[
            ('V     /     ?','Choose a view or open help. Drag to look around.'),
            ('M    /    N','Mission equipment or ship sound.'),
            ('W A S D','Walk. Click a chair or press X nearby to sit.'),
            ('P     /     X','Take the captain’s chair or stand up.'),
            ('W S    A D','In flight, pitch with W/S and turn with A/D.'),
            ('Q E    Y    R','Bank with Q/E. Y toggles Chase. R resets attitude.'),
            ('O     /     I','Manage doors or operate the nearest one.'),
            ('C     /     T','Swing the freight doors or move the vehicle ramp.'),
            ('L     /     U','Ride either lift or use folding seats and bunks.'),
        ]),
        ('Departure checks',[
            ('APRON','Confirm the loading party is clear of the ramp.'),
            ('FREIGHT','Check four deck locks per stack and secure both tiers.'),
            ('CARRIER','For a survey run, check all eight restraint chains.'),
            ('PRESSURE','Seal the stern ramp, side holds and both bay locks.'),
            ('LIFTS','Recover both cars and verify the outer seals.'),
            ('FUEL','Disconnect the graphite and torch water feeds.'),
            ('PLANTS','Secure both cartridges. Check the 900 GW bus.'),
            ('TORCHES','Confirm the 10 g limiter and inertial compensation.'),
            ('JUMP','Check the full tidal corridor before calling for 450 c.'),
        ])
    ]):
        x=M+(w+30)*i
        b.txt(x,383,heading,24,PAPER,font)
        for j,(key,desc) in enumerate(table):
            y=349-25*j
            b.line(x,y+18,w)
            b.txt(x,y,key,15,MINT,compact)
            b.txt(x+112,y,desc,14.3,PAPER,limit=w-112)
    b.txt(M,116,'Earth and cloud textures by Solar System Scope, CC BY 4.0. Orbital colours, relief and atmosphere adapted for Intrepid.',13,FROST)
    b.txt(M,91,'solarsystemscope.com/textures/      /      creativecommons.org/licenses/by/4.0/      /      Materials from Poly Haven and ambientCG, CC0.',12.5,FROST)
    b.c.linkURL('https://www.solarsystemscope.com/textures/',(M,85,M+193,109),relative=0,thickness=0)
    b.c.linkURL('https://creativecommons.org/licenses/by/4.0/',(M+202,85,M+437,109),relative=0,thickness=0)
    b.finish()


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    mode=parser.add_mutually_exclusive_group()
    mode.add_argument('--proof',action='store_true',help='use staged renderings during photography')
    mode.add_argument('--web',action='store_true',help='publish the web edition with vector plates and screen-sized prints')
    parser.add_argument('--photos',type=Path,default=R/'final',help='directory of full-size PNG exposures')
    build(**vars(parser.parse_args()))
