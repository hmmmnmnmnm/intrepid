"""Vigilant Command chair, port thrust controller. Blender 5.2 assembly part.

Fit after the chair pose is known. Two objects share the console group:

* the working face. Four key caps, the readout glass and two engraved plates,
  UV-mapped to one small sheet and exported as the CommandThrust primitive.
  SCS moves these caps and paints the readout, so nothing else belongs here.
* the housing. Cast tray, gaskets, cover, key wells, STOP guard, screws and
  the isolated bracket. It uses the deck materials and joins their batches.

Millimetres throughout. u runs inboard from the outboard edge, v runs aft and
h is up from the resting key tops. The export rounds station to about half a
millimetre, so steps along v stay at or above that where they matter.
Run face.py beside this file first. It writes the sheet for the native scenes.
"""
from math import atan2, cos, pi, radians, sin, tau
from pathlib import Path
import sys

import bpy
from mathutils import Vector


PLATE = Path(__file__).with_suffix('.png')
MATERIAL = 'Deck | CommandThrust'
# Key name, centre across and aft of the plate, width and depth in mm. These
# are the press targets. Each cap is .6 mm smaller and its throat 1 mm larger.
KEYS = (
    ('LESS', 26, 87, 31, 34),
    ('MORE', 62, 87, 31, 34),
    ('COAST', 44, 129, 68, 34),
    ('ENGINE', 44, 174, 62, 30),
)
TRAVEL = 3

# Print sheet in mm from its top left corner. thrust-pod.js reads the same
# table from the exported record and face.py parses these three literals.
# Only the glow block carries light. Everything else is ink on a moulding.
SHEET = (148, 104)
GLOW = (0, 0, 74, 66)
ART = {
    'glass': (2, 2, 70, 45), 'lens': (2, 50, 46, 14),
    'COAST': (77, 2, 68, 34), 'LESS': (77, 39, 31, 34), 'MORE': (111, 39, 31, 34),
    'ENGINE': (2, 69, 62, 30), 'title': (77, 76, 50, 7.4), 'engines': (77, 87, 44, 6),
}

# Cover levels. The caps stand 2.6 mm proud at rest and finish .4 mm below
# the cover at full stroke. The well floor leaves 2 mm under the skirt.
COVER, FLOOR = -2.6, -15
EASE = .6
# Panel joints along the cover. A vertex sits on the rim wherever two meet.
JOINTS = (67, 108, 149.6, 197.8)
SCREWS = (14, 74)


def rect(u, v, w, d, r, n=3):
    """Rounded rectangle, counter-clockwise from u towards v."""
    r = min(r, w / 2, d / 2)
    return [(u + a * (w / 2 - r) + r * cos((k + i / n) * pi / 2),
             v + b * (d / 2 - r) + r * sin((k + i / n) * pi / 2))
            for k, (a, b) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1)))
            for i in range(n + 1)]


def circle(u, v, r, n=16, start=0):
    return [(u + r * cos(start + i * tau / n), v + r * sin(start + i * tau / n)) for i in range(n)]


def level(loop, h):
    return [(u, v, h) for u, v in loop]


class Part:
    """Indexed solids. Author faces right-handed in u, v and h. The chair
    mounting mirrors v, so the winding is reversed once as it is stored."""
    def __init__(self):
        self.points, self.faces, self.paint, self.uv, self.groups = [], [], [], [], {}

    def face(self, ids, k, patch=None):
        ids = tuple(reversed(ids))
        self.faces.append(ids)
        self.paint.append(k)
        if not patch:
            return
        cu, cv, x, y, w, d = patch
        for i in ids:
            u, v, _ = self.points[i]
            self.uv.append(((x + w / 2 + u - cu) / SHEET[0], 1 - (y + d / 2 + v - cv) / SHEET[1]))

    def skin(self, rows, k, first=False, last=False, patch=None):
        """Join closed loops in order. Climbing loops face outwards. The same
        loops taken downwards line a well. k may vary by row and by side."""
        paint = k if callable(k) else (lambda j, i: k[j]) if isinstance(k, (list, tuple)) else (lambda j, i: k)
        start, n = len(self.points), len(rows[0])
        for row in rows:
            assert len(row) == n
            self.points.extend(row)
        for j in range(len(rows) - 1):
            a, b = start + j * n, start + (j + 1) * n
            for i in range(n):
                q = (i + 1) % n
                self.face((a + i, a + q, b + q, b + i), paint(j, i), patch)
        if first:
            self.face(range(start + n - 1, start - 1, -1), paint(0, 0), patch)
        if last:
            a = start + (len(rows) - 1) * n
            self.face(range(a, a + n), paint(len(rows) - 2, 0), patch)

    def sheet(self, outer, hole, h, k, patch=None):
        """Flat panel with one opening. Both loops run counter-clockwise and
        are walked by bearing from the centre of the opening."""
        cu = sum(p[0] for p in hole) / len(hole)
        cv = sum(p[1] for p in hole) / len(hole)
        zero = atan2(hole[0][1] - cv, hole[0][0] - cu)

        def bearing(p):
            return (atan2(p[1] - cv, p[0] - cu) - zero) % tau
        start, n = len(self.points), len(outer)
        self.points.extend(level(outer, h))
        self.points.extend(level(hole, h))
        m = len(hole)
        steps = sorted((bearing(p), 0, i) for i, p in enumerate(outer))
        i, j = steps[-1][2], 0
        steps += [(bearing(p), 1, j) for j, p in enumerate(hole) if j] + [(tau, 1, m)]
        for _, inner, step in sorted(steps):
            # Each step closes one triangle on the edge that it advances.
            tip = start + n + step % m if inner else start + step
            self.face((start + i, tip, start + n + j % m), k, patch)
            if inner:
                j = step
            else:
                i = step

    def slab(self, u, v, w, d, r, low, high, k, ease=EASE, patch=None, base=True):
        """Block with an eased edge. Omit the base where it meets its seat."""
        def loop(q):
            return rect(u, v, w - 2 * q, d - 2 * q, max(.2, r - q))
        rows = [level(loop(0), low), level(loop(0), high - ease), level(loop(ease), high)]
        self.skin(rows, k, base, True, patch)

    def hose(self, path, r, k, n=8):
        pts = [Vector(p) for p in path]
        rows, a = [], None
        for j, p in enumerate(pts):
            t = (pts[min(j + 1, len(pts) - 1)] - pts[max(j - 1, 0)]).normalized()
            a = t.orthogonal().normalized() if a is None else (a - t * t.dot(a)).normalized()
            b = t.cross(a)
            rows.append([tuple(p + r * (a * cos(i * tau / n) + b * sin(i * tau / n))) for i in range(n)])
        self.skin(rows, k, True, True)

    def group(self, name, first):
        self.groups.setdefault(name, []).extend(range(first, len(self.points)))


def cap(part, label, u, v, w, d):
    """One moving moulding, from its skirt at -10 mm to the crown. Every
    vertex stays inside the envelope that the viewer registers for the key."""
    first = len(part.points)
    patch = (u, v, *ART[label])

    def ring(q, h):
        return level(rect(u, v, w - .6 - 2 * q, d - .6 - 2 * q, max(1.2, 3.2 - q * .25)), h)

    def bar(x, y, width, depth, low, high):
        part.slab(x, y, width, depth, .7, low, high, MATERIAL, .3, patch, False)

    skirt = [ring(0, -10), ring(.12, -2.4), ring(.4, -.95), ring(.95, -.25)]
    if label == 'ENGINE':
        # STOP is found by touch. A flat crown with two hard ribs along each
        # long edge, where the other three keys are smooth and dished. The
        # lens sits in its own recess between the ribs.
        top = -1
        rim = rect(u, v, w - .6 - 2.4, d - .6 - 2.4, 2.9)
        window = rect(u, v, 46.8, 14.8, 2)
        part.skin(skirt[:1] + [ring(.12, -3.2), ring(.4, -1.8), level(rim, top)], MATERIAL, True, False, patch)
        part.sheet(rim, window, top, MATERIAL, patch)
        part.skin([level(window, top), level(window, top - .7)], MATERIAL, patch=patch)
        n = len(part.points)
        part.points.extend(level(window, top - .7))
        part.face(range(n, n + len(window)), MATERIAL, (u, v, *ART['lens']))
        for side in (-1, 1):
            for y in (9.7, 12.4):
                bar(u, v + side * y, 52, 1.5, top - .4, -.05)
    else:
        # A finger dish 1.2 mm deep with a rounded rim.
        part.skin(skirt + [ring(1.8, 0), ring(3.4, -.12), ring(6.5, -.62), ring(9.5, -1.02), ring(12, -1.2)],
                  MATERIAL, True, True, patch)
        # Raised marks rest below the rim and take the ink of the same print.
        if label == 'COAST':
            bar(u, v + 10.2, 14, 1.8, -1, .15)
        else:
            bar(u, v, 11.5, 2.6, -1.6, -.45)
            if label == 'MORE':
                bar(u, v, 2.6, 11.5, -1.6, -.45)
    part.group(label, first)


def rim(q):
    """Cover outline inset by q, including the ends of every panel joint."""
    l, r, f, b, a = 3 + q, 85 - q, 3 + q, 207 - q, 8 - q

    def arc(u, v, start):
        return [(u + a * cos(start + i * pi / 8), v + a * sin(start + i * pi / 8)) for i in range(5)]
    return dict(l=l, r=r, b=b, fore=arc(l + a, f + a, pi) + arc(r - a, f + a, 1.5 * pi),
                inboard=arc(r - a, b - a, 0), outboard=arc(l + a, b - a, pi / 2))


def outline(q):
    e = rim(q)
    return (e['fore'] + [(e['r'], v) for v in JOINTS] + e['inboard'] + [(62, e['b']), (26, e['b'])]
            + e['outboard'] + [(e['l'], v) for v in reversed(JOINTS)])


def cover(part):
    """Machined face plate. Every opening has a wall, a seal and a floor."""
    e = rim(EASE)
    l, r, b = e['l'], e['r'], e['b']
    j0, j1, j2, j3 = JOINTS
    keys = {label: (u, v, w, d) for label, u, v, w, d in KEYS}
    part.skin([level(outline(1.2), -8.8), level(outline(0), -8.8), level(outline(0), COVER - EASE),
               level(outline(EASE), COVER)], 'frame')

    def throat(label, q=0):
        u, v, w, d = keys[label]
        return rect(u, v, w + 1 + 2 * q, d + 1 + 2 * q, 3.7 + q)

    for label, cell in (
            ('LESS', [(l, j0), (44, j0), (44, j1), (l, j1)]),
            ('MORE', [(44, j0), (r, j0), (r, j1), (44, j1)]),
            ('COAST', [(l, j1), (44, j1), (r, j1), (r, j2), (l, j2)]),
            ('ENGINE', [(l, j2), (r, j2), (r, j3), (62, j3), (26, j3), (l, j3)])):
        lip = throat(label, EASE)
        part.sheet(cell, lip, COVER, 'frame')
        # An elastomer wiper closes most of the .8 mm running gap. Hands keep
        # the edge of the plus key bright. The others hold their finish.
        part.skin([level(lip, COVER), level(throat(label), COVER - EASE), level(throat(label), -5.4),
                   level(throat(label, -.45), -5.4), level(throat(label, -.45), -6.6),
                   level(throat(label), -6.6), level(throat(label), FLOOR)],
                  ['steel' if label == 'MORE' else 'frame', 'seam', 'rubber', 'rubber', 'rubber', 'seam'],
                  last=True)

    # The pane beds on a rolled gasket 1.5 mm below the cover.
    def aperture(q):
        return rect(44, 40.5, 72 + 2 * q, 47 + 2 * q, 2.4 + q)
    part.sheet(e['fore'] + [(r, j0), (44, j0), (l, j0)], aperture(EASE), COVER, 'frame')
    part.skin([level(aperture(EASE), COVER), level(aperture(0), COVER - EASE), level(aperture(0), -4.35),
               level(aperture(-.3), -4.05), level(aperture(-.8), -4.05), level(aperture(-1), -4.4),
               level(aperture(-1), -5.2)], ['frame', 'seam', 'rubber', 'rubber', 'rubber', 'rubber'])

    # Two captive screws at the aft edge release the cover. The head sits in
    # a counterbore with a true hexagon socket, clear of the palm rail.
    for u, cell in ((SCREWS[0], [(l, j3), (26, j3), (26, b)] + e['outboard']),
                    (SCREWS[1], [(62, j3), (r, j3)] + e['inboard'] + [(62, b)])):
        v = 202.2
        part.sheet(cell, circle(u, v, 3.3), COVER, 'frame')
        part.skin([level(circle(u, v, 3.3), COVER), level(circle(u, v, 2.9), COVER - .4),
                   level(circle(u, v, 2.9), -6.4)], ['frame', 'seam'], last=True)
        head, socket = circle(u, v, 2.55), circle(u, v, 1.3, 6)
        part.skin([level(head, -6.3), level(head, -3.3)], 'steel')
        part.sheet(head, socket, -3.3, 'steel')
        part.skin([level(socket, -3.3), level(socket, -5)], 'seam', last=True)
    n = len(part.points)
    part.points.extend(level([(26, j3), (62, j3), (62, b), (26, b)], COVER))
    part.face(range(n, n + 4), 'frame')


def guard(part):
    """Horseshoe cast with the cover. Two cheeks ramp up beside STOP and meet
    a rail behind it, so a resting palm bridges the key. The fore side stays
    open for a gloved finger. Only the palm edge has worn to bare metal."""
    side = ((157.5, -2.1), (159, .2), (161.5, 2.8), (165, 4.5), (172, 5.3), (180, 5.8), (188, 6.2))
    bend = [pi - i * pi / 8 for i in range(1, 5)]
    path = [(8.2, v, t) for v, t in side]
    path += [(14.2 + 6 * cos(a), 188 + 6 * sin(a), 6.2) for a in bend]
    path += [(44, 194, 6)]
    path += [(88 - u, v, t) for u, v, t in reversed(path[:-1])]
    base, rows = COVER - .5, []
    for j, (u, v, t) in enumerate(path):
        a, b = path[max(j - 1, 0)], path[min(j + 1, len(path) - 1)]
        du, dv = b[0] - a[0], b[1] - a[1]
        length = (du * du + dv * dv) ** .5
        ou, ov = -dv / length, du / length
        rows.append([(u + ou * w, v + ov * w, base + (t - base) * f) for w, f in
                     ((3.5, 0), (3.1, .76), (2.2, .94), (.9, 1), (-.9, 1), (-2.2, .94), (-3.1, .76), (-3.5, 0))])
    aft = range(len(side) - 1, len(rows) - len(side))
    part.skin(rows, lambda j, i: 'steel' if j in aft and 1 <= i <= 5 else 'frame', True, True)


def tray(part):
    """Cast body with draft, a parting bead and a flange for the cover. It
    hangs on two sleeved lugs and a bracket bolted to the arm beam."""
    def wall(q, h):
        return level(rect(44, 105, 88 - 2 * q, 210 - 2 * q, 10 - q, 4), h)
    part.skin([wall(*p) for p in ((6, -47), (3.4, -46.4), (2.4, -44.6), (1.5, -29), (.9, -28.6), (.9, -27.6),
                                  (1.4, -27.2), (.5, -13.6), (0, -12.8), (0, -11), (.5, -10.4), (1.1, -10.2),
                                  (4.4, -10.2))], 'tile', first=True)
    # The gasket bulges where the two castings compress it.
    part.skin([level(outline(.9), -10.3), level(outline(.3), -9.8), level(outline(.3), -9.2),
               level(outline(.9), -8.7)], 'rubber')

    def across(rows, v, h, k, n=3):
        part.skin([[(u, a, b) for a, b in rect(v, h, w, t, r, n)] for u, w, t, r in rows], k, True, True)
    for v in (43, 165):
        across(((84, 23, 17, 4), (101.5, 23, 17, 4)), v, -35.5, 'frame')
        across(((88.3, 24, 18, 4.5), (88.9, 25.4, 19.4, 5), (91.1, 25.4, 19.4, 5), (91.7, 24, 18, 4.5)),
               v, -35.5, 'rubber')
    # Two bonded mounts separate the tray from its bracket. The bracket runs
    # below Voice and folds down onto the outboard face of the arm beam.
    for v in (80, 130):
        part.skin([level(circle(50, v, r), h) for r, h in ((9, -52.2), (9, -50.9), (7.6, -49.4), (9, -47.9),
                                                            (9, -46.4))], 'rubber')
    part.slab(76.6, 105, 77.2, 72, 5, -55, -51.8, 'frame')
    across(((110.6, 64, 13.6, 3), (115.2, 64, 13.6, 3)), 105, -61, 'frame')
    for v in (88, 122):
        # Washer-backed hexagon bolts carry the load into the beam.
        for loop, out, seat, k in ((circle(v, -61.4, 5), 109.5, 110.8, 'rib'),
                                   (circle(v, -61.4, 3.9, 6), 106.4, 109.7, 'steel')):
            part.skin([[(u, a, b) for a, b in loop] for u in (out, seat)], k, True)

    # The loom leaves through a gland at the aft wall and enters the beam.
    def along(rows, u, h, k, n=16):
        part.skin([[(u + r * sin(i * tau / n), v, h + r * cos(i * tau / n)) for i in range(n)]
                   for v, r in rows], k, True, True)
    along(((206, 6.2), (210.6, 6.2), (211.2, 5.6)), 64, -37, 'steel')
    along(((211, 5), (214.4, 4.2)), 64, -37, 'rubber')
    part.hose([(64, 213, -37), (64.4, 222, -37.6), (69, 232, -40.5), (80, 240, -47), (94, 244, -54),
               (106, 246, -58), (115.5, 246.5, -59)], 3, 'rubber')
    across(((110.4, 11, 11, 5.5), (115.2, 11, 11, 5.5)), 246.5, -59, 'steel', 4)


def working_face():
    """Everything that carries print or light, and nothing that does not."""
    part = Part()
    for key in KEYS:
        cap(part, *key)
    first = len(part.points)
    part.points.extend(level(rect(44, 40.5, 71, 46, 1.6), -4.9))
    part.face(range(first, len(part.points)), MATERIAL, (44, 40.5, *ART['glass']))
    part.group('Readout glass', first)
    for name, v in (('title', 9.6), ('engines', 153.4)):
        first = len(part.points)
        w, d = ART[name][2:]
        part.slab(44, v, w, d, 1.2, COVER - .2, COVER + .5, MATERIAL, .3, (44, v, *ART[name]), False)
        part.group(name.title() + ' plate', first)
    return part


def housing():
    part = Part()
    for name, build in (('Cover', cover), ('Stop guard', guard), ('Tray and mounting', tray)):
        first = len(part.points)
        build(part)
        part.group(name, first)
    return part


def stock(name):
    """Deck material from the running build. Batching depends on its identity."""
    made = getattr(sys.modules.get('interior'), 'mats', {}).get(name)
    return made or bpy.data.materials.get('Deck | ' + name) or bpy.data.materials.new('Deck | ' + name)


def publish(part, title, collection, corner, materials):
    mesh = bpy.data.meshes.new(title)
    mesh.from_pydata([corner(*p) for p in part.points], [], part.faces)
    slots = {k: i for i, k in enumerate(dict.fromkeys(part.paint))}
    for k in slots:
        mesh.materials.append(materials(k))
    mesh.polygons.foreach_set('material_index', [slots[k] for k in part.paint])
    mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
    mesh.update()
    if part.uv:
        assert len(mesh.loops) == len(part.uv)
        layer = mesh.uv_layers.new(name='Thrust')
        for loop in mesh.loops:
            layer.data[loop.index].uv = part.uv[loop.index]
    mesh.set_sharp_from_angle(angle=radians(41))
    mesh.update()
    obj = bpy.data.objects.new(mesh.name, mesh)
    obj['r11_system'] = 'consoles'
    obj['r11_seat'] = 'captain'
    collection.objects.link(obj)
    for name, indices in part.groups.items():
        obj.vertex_groups.new(name=name).add(indices, 1, 'REPLACE')
    return obj


def face_material():
    """Printed mouldings lit by the room. Only the glow block emits."""
    material = bpy.data.materials.new(MATERIAL)
    material.use_nodes = True
    tree = material.node_tree
    image = tree.nodes.new('ShaderNodeTexImage')
    image.image = bpy.data.images.load(str(PLATE))
    w, h = image.image.size
    assert h and abs(w / h - SHEET[0] / SHEET[1]) < .01, 'Run face.py to refresh ' + PLATE.name
    image.image.pack()
    image.image.filepath = '//' + PLATE.name
    image.location = (-470, 210)
    shader = tree.nodes.get('Principled BSDF')
    for channel in ('Base Color', 'Emission Color'):
        tree.links.new(image.outputs['Color'], shader.inputs[channel])
    shader.inputs['Roughness'].default_value = .52
    # native_finish leaves emitters alone. Keep a strength on the socket as
    # its marker even though the mask below drives the rendered value.
    shader.inputs['Emission Strength'].default_value = .55
    split = tree.nodes.new('ShaderNodeSeparateXYZ')
    tree.links.new(tree.nodes.new('ShaderNodeTexCoord').outputs['UV'], split.inputs[0])
    lit = None
    for axis, operation, limit in ((0, 'LESS_THAN', GLOW[2] / SHEET[0]),
                                   (1, 'GREATER_THAN', 1 - GLOW[3] / SHEET[1])):
        test = tree.nodes.new('ShaderNodeMath')
        test.operation = operation
        tree.links.new(split.outputs[axis], test.inputs[0])
        test.inputs[1].default_value = limit
        if lit:
            both = tree.nodes.new('ShaderNodeMath')
            both.operation = 'MULTIPLY'
            tree.links.new(lit, both.inputs[0])
            tree.links.new(test.outputs[0], both.inputs[1])
            lit = both.outputs[0]
        else:
            lit = test.outputs[0]
    tree.links.new(lit, shader.inputs['Emission Strength'])
    return material


def fit(collection, corner):
    """corner(u,v,h) converts millimetres on the fitted chair to Blender metres."""
    obj = publish(working_face(), 'R11 | Command • Port armrest thrust controller',
                  collection, corner, lambda _: face_material())
    obj['r11_thrust'] = True
    # No thrust tag here. Tagged objects export UVs, which would split the
    # housing from the other consoles and cost a draw for each material.
    publish(housing(), 'R11 | Command • Port armrest thrust housing', collection, corner, stock)
    if getattr(sys.modules.get('interior'), 'mats', None):
        # The same mounting frame locates the chair's seams and restraints.
        import command_seat
        command_seat.joinery(lambda x, s, h: corner(1000 * x + 420, 1000 * s + 328, 1000 * h - 757))
    keys = []
    for label, u, v, w, d in KEYS:
        x, y, z = corner(u, v, 0)
        point = [round(n, 6) for n in (x, z, 48-y)]
        keys.append(dict(label=label, point=point, width=w/1000, depth=d/1000))
    return dict(material=MATERIAL, keys=keys, travel=TRAVEL/1000,
                face=dict(sheet=list(SHEET), glow=list(GLOW), **{k: list(v) for k, v in ART.items()}))


def embed(doc, buffer):
    """Attach the packed standby sheet after the shared suit maps. Leave the
    emissive factor at zero. The viewer's finish pass lights the material and
    thrust-pod.js adds the live layer over the glow block."""
    material = next(m for m in doc['materials'] if m['name'] == MATERIAL)
    data = PLATE.read_bytes()
    view = len(doc['bufferViews'])
    doc['bufferViews'].append(dict(buffer=0, byteOffset=len(buffer), byteLength=len(data)))
    buffer.extend(data)
    buffer.extend(bytes(-len(buffer) % 4))
    doc['buffers'][0]['byteLength'] = len(buffer)
    images, maps = doc.setdefault('images', []), doc.setdefault('textures', [])
    maps.append(dict(source=len(images)))
    images.append(dict(name='Command thrust', bufferView=view, mimeType='image/png'))
    for key in ('emissiveFactor', 'emissiveTexture', 'extensions'):
        material.pop(key, None)
    material.update(pbrMetallicRoughness=dict(baseColorTexture=dict(index=len(maps)-1),
                                             metallicFactor=0, roughnessFactor=.52))
