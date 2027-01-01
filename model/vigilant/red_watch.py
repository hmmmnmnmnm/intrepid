"""Vigilant R13, livery 02. Apply before cutting sections or exporting glTF."""
from collections import Counter
import re

import bpy
from mathutils import Vector


PALETTE = dict(hull='#23374D', battery='#111F2C', shoulder='#81909C', recognition='#AD4037')
MARKS = ('Escort band', 'Escort badge', 'Deck band', 'Cowl recognition mark',
         'Canted fin', 'Alignment index', 'Side key')
BATTERY = re.compile(r'^[RB][1-6][PS] (cheek|hatch|back|bearing)')


def linear(color):
    def channel(t):
        return t / 12.92 if t <= .04045 else ((t + .055) / 1.055) ** 2.4
    return Vector([channel(b / 255) for b in bytes.fromhex(color[1:])])


def paint(name, rgb, metal=.49, rough=.51):
    m = bpy.data.materials['Panel'].copy()
    m.name = 'Red Watch | ' + name
    m.diffuse_color = (*rgb, 1)
    m.metallic, m.roughness = metal, rough
    inputs = m.node_tree.nodes['Group'].inputs
    inputs['Colour'].default_value = m.diffuse_color
    inputs['Metal'].default_value = metal
    inputs['Roughness'].default_value = rough
    return m


def apply(scene):
    body, gun, line, oxide = map(linear, PALETTE.values())
    battery = paint('Battery', gun)
    coat = {
        'Blue': paint('Hull', body),
        'Slate': paint('Slate', body * 1.20),
        'Denim': paint('Denim', body * 1.115),
        'Panel': paint('Panel', body * .80),
        'Navy': paint('Navy', body * .43, .39),
        'Long Shoulder • blue steel': paint('Blue steel', body * 1.09),
        'Return • satin slate': paint('Return', body * .70),
        'B | Collar': paint('Collar', gun * .64),
        'B | Pedestal armour': battery,
        'C / blue black hood': battery,
        'Long Shoulder • cold rolled titanium': paint('Shoulder', line, .38, .49),
    }
    marking = paint('Oxide red', oxide, .19, .48)
    letter = paint('Lettering', .42 * linear('#CBD1CF') + .58 * line, .15, .50)
    # Only the flight exterior belongs to this scheme. A shared mesh or
    # material may also appear on the scout, on a service tag or inside.
    flight = bpy.data.scenes['01   Vigilant']
    hull = {o for col in flight.collection.children
            if 'STUDIO' not in col.name and 'Pressure deck' not in col.name
            for o in col.all_objects if o.type == 'MESH'
            and not o.hide_render and not o.name.startswith('R11 ')}
    assert hull.isdisjoint(bpy.data.collections['11   INTREPID SC-07'].all_objects)
    counts = Counter()
    for o in hull:
        for slot in o.material_slots:
            if slot.material is None:
                continue
            old = slot.material.name
            new = coat.get(old)
            if old == 'Gold' and o.name.startswith(MARKS):
                new = marking
            elif old == 'Enamel' and o.name.startswith('Hull lettering'):
                new = letter
            elif old in ('Slate', 'Denim', 'Blue', 'Panel', 'Navy', 'Long Shoulder • blue steel'):
                if o.name.startswith(('Forward cell', 'Aft cell', 'Strike cell')) or BATTERY.match(o.name):
                    new = battery
            if new:
                slot.link = 'OBJECT'
                slot.material = new
                counts[old] += 1
    assert counts['Gold'] == 20 and counts['Enamel'] == 46
    assert counts['Long Shoulder • cold rolled titanium'] == counts['C / blue black hood'] == 2
    assert all(o.active_material.name == 'Gold' for o in hull if o.name.startswith('Amber centreline'))
    print('Red Watch', sum(counts.values()), 'slots', counts, flush=True)
    scene['Livery'] = '02 • Red Watch'
    return dict(name='Red Watch', colors=PALETTE)
