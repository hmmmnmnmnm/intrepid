"""Draw captain_thrust.png, the print sheet for the Command thrust controller.

    python3 face.py

Needs Pillow. The sheet is written beside this file and packed by
captain_thrust.py into the Blender master and the GLB. It holds flat ink and a
still of the readout at coast. Screws, seams, guards, bevels and shade are
modelled, so none of them may be drawn here. thrust-pod.js draws the same
sheet live. Change the layout in captain_thrust.py and the lettering in both.
"""
import ast
from pathlib import Path

from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
OUT = HERE / 'captain_thrust.png'
SCALE = 6        # Finished pixels per millimetre.
OVER = 4         # Supersampling. The glyph strokes are drawn as solid ink.


def layout():
    """Read the numbers without importing Blender."""
    wanted = {}
    for node in ast.parse((HERE / 'captain_thrust.py').read_text(encoding='utf-8')).body:
        if isinstance(node, ast.Assign) and len(node.targets) == 1:
            name = getattr(node.targets[0], 'id', '')
            if name in ('SHEET', 'GLOW', 'ART'):
                wanted[name] = ast.literal_eval(node.value)
    return wanted['SHEET'], wanted['GLOW'], wanted['ART']


SHEET, GLOW, ART = layout()
INK, GLASS, BLACK = '#0b151d', '#070d12', '#000000'
IVORY, PLATE = '#e6eef0', '#16222c'
BODY = dict(LESS='#172d42', MORE='#172d42', COAST='#2f5f64', ENGINE='#cf8f33')
ICE, AQUA, GOLD, DIM = '#e3f2fa', '#91ffe3', '#ffc163', '#1d3340'
DETENTS = ('0', '.25', '1', '5', '10')

# Pantograph lettering on a ten-unit cap height. Width, then strokes. A third
# number eases that corner by the given length along both of its sides.
WEIGHT = 1.55
GLYPHS = {
    'A': (5.2, '0,10 2.6,0 5.2,10|1,6.9 4.2,6.9'),
    'C': (4.6, '4.6,3 4.6,0,2.3 0,0,2.3 0,10,2.3 4.6,10,2.3 4.6,7'),
    'E': (4, '4,0 0,0 0,10 4,10|0,5 3.4,5'),
    'F': (4, '4,0 0,0 0,10|0,5 3.4,5'),
    'G': (4.6, '4.6,3 4.6,0,2.3 0,0,2.3 0,10,2.3 4.6,10,2.3 4.6,5.3 2.7,5.3'),
    'H': (4.6, '0,0 0,10|4.6,0 4.6,10|0,5 4.6,5'),
    'I': (0, '0,0 0,10'),
    'L': (3.9, '0,0 0,10 3.9,10'),
    'M': (6, '0,10 0,0 3,6.2 6,0 6,10'),
    'N': (4.8, '0,10 0,0 4.8,10 4.8,0'),
    'O': (4.6, '2.3,0 4.6,0,2.3 4.6,10,2.3 0,10,2.3 0,0,2.3 2.3,0'),
    'P': (4.6, '0,10 0,0 4.6,0,2.2 4.6,5.5,2.2 0,5.5'),
    'R': (4.7, '0,10 0,0 4.6,0,2.2 4.6,5.3,2.2 0,5.3|2.6,5.3 4.7,10'),
    'S': (4.6, '4.6,2.8 4.6,0,2.3 0,0,2.3 0,5,2.2 4.6,5,2.2 4.6,10,2.3 0,10,2.3 0,7.2'),
    'T': (4.8, '0,0 4.8,0|2.4,0 2.4,10'),
    'U': (4.6, '0,0 0,10,2.3 4.6,10,2.3 4.6,0'),
    '0': (4.6, '2.3,0 4.6,0,2.3 4.6,10,2.3 0,10,2.3 0,0,2.3 2.3,0'),
    '1': (4.6, '.9,1.9 3,0 3,10'),
    '2': (4.6, '0,2.8 0,0,2.3 4.6,0,2.3 4.6,4.6,1.5 0,10 4.6,10'),
    '3': (4.6, '0,2.7 0,0,2.3 4.6,0,2.3 4.6,4.8,2.1 1.7,4.8|1.7,4.8 4.6,4.8,2.1 4.6,10,2.3 0,10,2.3 0,7.3'),
    '4': (4.6, '3.5,10 3.5,0 0,7.3 4.6,7.3'),
    '5': (4.6, '4.3,0 .3,0 .1,4.3 4.6,4.3,2.2 4.6,10,2.3 0,10,2.3 0,7.5'),
    '6': (4.6, '4.5,2.7 4.5,0,2.2 0,0,2.3 0,10,2.3 4.6,10,2.3 4.6,4.6,2.2 0,4.6'),
    '7': (4.6, '0,0 4.6,0 1.7,10'),
    '8': (4.6, '2.3,4.8 .1,4.8,2.1 .1,0,2.2 4.5,0,2.2 4.5,4.8,2.1 2.3,4.8 0,4.8,2.2 0,10,2.3 4.6,10,2.3 4.6,4.8,2.2 2.3,4.8'),
    '9': (4.6, '.1,7.3 .1,10,2.2 4.6,10,2.3 4.6,0,2.3 0,0,2.3 0,5.4,2.2 4.6,5.4'),
    '.': (.5, '.25,9.6 .25,10'),
    'g': (4.3, '4.3,3.4 4.3,12.7,2.1 .3,12.7|2.1,3.4 4.3,3.4,2.1 4.3,9.8,2.1 0,9.8,2.1 0,3.4,2.1 2.1,3.4'),
    ' ': (2.2, ''),
}


def trace(stroke):
    """Flatten one stroke, easing the marked corners with a quadratic."""
    points = [tuple(map(float, p.split(','))) for p in stroke.split()]
    path = [points[0][:2]]
    for before, here, after in zip(points, points[1:], points[2:]):
        x, y = here[:2]
        if len(here) < 3:
            path.append((x, y))
            continue
        ends = []
        for u, v in (before[:2], after[:2]):
            length = ((u - x) ** 2 + (v - y) ** 2) ** .5
            ends.append((x + (u - x) * here[2] / length, y + (v - y) * here[2] / length))
        (a, b), (c, d) = ends
        for i in range(13):
            t = i / 12
            path.append(((1 - t) ** 2 * a + 2 * t * (1 - t) * x + t * t * c,
                         (1 - t) ** 2 * b + 2 * t * (1 - t) * y + t * t * d))
    path.append(points[-1][:2])
    return path


class Sheet:
    def __init__(self):
        self.k = SCALE * OVER
        self.image = Image.new('RGB', (round(SHEET[0] * self.k), round(SHEET[1] * self.k)), INK)
        self.draw = ImageDraw.Draw(self.image)

    def box(self, x, y, w, d, colour, r=0):
        k = self.k
        edge = (round(x * k), round(y * k), round((x + w) * k) - 1, round((y + d) * k) - 1)
        self.draw.rounded_rectangle(edge, r * k, fill=colour)

    def line(self, path, width, colour):
        """Uniform stroke with round ends, in sheet millimetres."""
        k, r = self.k, width * self.k / 2
        pts = [(x * k, y * k) for x, y in path]
        for (a, b), (c, d) in zip(pts, pts[1:]):
            length = ((c - a) ** 2 + (d - b) ** 2) ** .5
            if length < 1e-6:
                continue
            u, v = (b - d) * r / length, (c - a) * r / length
            self.draw.polygon([(a + u, b + v), (c + u, d + v), (c - u, d - v), (a - u, b - v)], fill=colour)
        for x, y in pts:
            self.draw.ellipse((x - r, y - r, x + r, y + r), fill=colour)

    def text(self, word, x, y, height, colour, align=0, track=1.1):
        """align 0 centres on x, -1 starts there and 1 ends there."""
        k = height / (10 + WEIGHT)
        width = (sum(GLYPHS[c][0] + WEIGHT + track for c in word) - track) * k
        x -= width * (align + 1) / 2
        for c in word:
            advance, strokes = GLYPHS[c]
            for stroke in filter(None, strokes.split('|')):
                self.line([(x + (u + WEIGHT / 2) * k, y + (v + WEIGHT / 2) * k) for u, v in trace(stroke)],
                          WEIGHT * k, colour)
            x += (advance + WEIGHT + track) * k
        return width


def draw_print(s):
    """Coloured mouldings and filled legends. Each patch bleeds past its edge
    so that filtering never pulls in a neighbour."""
    for name, colour in BODY.items():
        x, y, w, d = ART[name]
        s.box(x - 1.2, y - 1.2, w + 2.4, d + 2.4, colour)
        u, v = x + w / 2, y + d / 2
        if name in ('LESS', 'MORE'):
            s.box(u - 5.95, v - 1.5, 11.9, 3, IVORY, .8)
            if name == 'MORE':
                s.box(u - 1.5, v - 5.95, 3, 11.9, IVORY, .8)
        elif name == 'COAST':
            s.text('COAST', u, v - 6.5, 8.4, IVORY)
            s.box(u - 7.2, v + 9.1, 14.4, 2.2, IVORY, .7)
    for name, word, height in (('title', 'THRUST', 4.2), ('engines', 'ENGINES', 3.3)):
        x, y, w, d = ART[name]
        s.box(x - 1.2, y - 1.2, w + 2.4, d + 2.4, PLATE)
        s.text(word, x + w / 2, y + (d - height) / 2, height, IVORY, track=3.4)


def draw_readout(s):
    """The coast standby. Delivered thrust leads, the order sits below it."""
    s.box(*GLOW, BLACK)
    x, y, w, d = ART['glass']
    s.box(x, y, w, d, GLASS)
    s.text('0.00', x + 47, y + 4, 14, AQUA, 1)
    s.text('g', x + 49.5, y + 4, 14, AQUA, -1)
    s.text('COAST', x + 5, y + 22.6, 6.4, ICE, -1)
    for i, name in enumerate(DETENTS):
        s.box(x + 5 + i * 12.2, y + 33, 11.2, 2.8, DIM if i else AQUA, .5)
        s.text(name, x + 10.6 + i * 12.2, y + 39.4, 2.9, ICE)
    x, y, w, d = ART['lens']
    s.box(x + .9, y + .9, w - 1.8, d - 1.8, GOLD, 1.5)
    s.text('STOP', x + w / 2, y + (d - 8.4) / 2, 8.4, INK)


if __name__ == '__main__':
    sheet = Sheet()
    draw_print(sheet)
    draw_readout(sheet)
    size = (round(SHEET[0] * SCALE), round(SHEET[1] * SCALE))
    sheet.image.resize(size, Image.Resampling.LANCZOS).save(OUT, optimize=True)
    print('Wrote', OUT.name, *size)
