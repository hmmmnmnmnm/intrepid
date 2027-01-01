"""Vigilant Command chair, port thrust controller. Blender 5.2 assembly part.

Fit after the chair pose is known. Keep the eight solids selectable in the
master and export them in one UV-mapped console primitive. The 4 px/mm atlas
shows the watch at idle. SCS only repaints the readout and engine key.
"""
from pathlib import Path

import bpy


PLATE = Path(__file__).with_suffix('.png')
MATERIAL = 'Deck | CommandThrust'
# Key name, centre across and aft of the plate, width and depth in mm.
KEYS = (
    ('LESS', 26, 87, 31, 34),
    ('MORE', 62, 87, 31, 34),
    ('COAST', 44, 129, 68, 34),
    ('ENGINE', 44, 174, 62, 30),
)


def fit(collection, corner):
    """corner(u,v,h) converts millimetres on the fitted chair to Blender metres."""
    vertices, faces, uv, groups = [], [], [], {}

    def solid(name, x, y, width, depth, radius, bottom, top, bevel, plate=False):
        start = len(vertices)
        points = []
        for inset, h in ((0, bottom), (0, top - bevel), (bevel, top)):
            l, r = x - width / 2 + inset, x + width / 2 - inset
            f, b = y - depth / 2 + inset, y + depth / 2 - inset
            a = radius - inset * .55
            for u, v in ((l+a, f), (r-a, f), (r, f+a), (r, b-a),
                         (r-a, b), (l+a, b), (l, b-a), (l, f+a)):
                vertices.append(corner(u, v, h))
                points.append((u, v))

        # Sample a solid patch of the atlas for the sidewalls and back.
        # Only the face and its bevel carry the instrument markings.
        def face(indices, patch=None):
            faces.append(tuple(start + i for i in indices))
            for i in indices:
                u, v = patch or points[i]
                uv.append((u / 88, 1 - v / 210))

        trim = None if plate else (1, 105)
        for i in range(16):
            j = i - 7 if i % 8 == 7 else i + 1
            face((i, i+8, j+8, j), (44, 196) if i < 8 else trim)
        face(range(8), (44, 196))
        face(range(23, 15, -1), trim)
        groups[name] = list(range(start, len(vertices)))

    # The lugs enter the Voice housing. The forward lug carries the
    # shared command bus. Both stay clear of the four key plungers.
    for name, v in (('Forward lug', 43), ('Aft lug', 165)):
        solid(name, 90, v, 23, 23, 3, -44, -27, 2)
    solid('Case', 44, 105, 88, 210, 10, -49, -12, 2)
    solid('Fascia', 44, 105, 82, 204, 8, -12, -9, 1, True)
    keys = []
    for label, u, v, w, d in KEYS:
        solid(label, u, v, w, d, 4, -10, 0, 2, True)
        x, y, z = corner(u, v, 0)
        point = [round(n, 6) for n in (x, z, 48-y)]
        keys.append(dict(label=label, point=point, width=w/1000, depth=d/1000))

    mesh = bpy.data.meshes.new('R11 | Command • Port armrest thrust controller')
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    assert len(mesh.loops) == len(uv)
    layer = mesh.uv_layers.new(name='Thrust')
    for loop in mesh.loops:
        layer.data[loop.index].uv = uv[loop.index]
    obj = bpy.data.objects.new(mesh.name, mesh)
    obj['r11_system'] = 'consoles'
    obj['r11_seat'] = 'captain'
    obj['r11_thrust'] = True
    collection.objects.link(obj)
    for name, indices in groups.items():
        obj.vertex_groups.new(name=name).add(indices, 1, 'REPLACE')

    material = bpy.data.materials.new(MATERIAL)
    material.use_nodes = True
    tree = material.node_tree
    image = tree.nodes.new('ShaderNodeTexImage')
    image.image = bpy.data.images.load(str(PLATE))
    image.image.pack()
    image.image.filepath = '//' + PLATE.name
    image.location = (-470, 210)
    shader = tree.nodes.get('Principled BSDF')
    for channel in ('Base Color', 'Emission Color'):
        tree.links.new(image.outputs['Color'], shader.inputs[channel])
    shader.inputs['Emission Strength'].default_value = .55
    mesh.materials.append(material)
    return dict(material=MATERIAL, keys=keys, travel=.003)


def embed(doc, buffer):
    """Attach the packed standby plate after the shared suit maps."""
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
    atlas = dict(index=len(maps)-1)
    material.update(pbrMetallicRoughness=dict(baseColorTexture=atlas, metallicFactor=0, roughnessFactor=.5),
                    emissiveTexture=atlas, emissiveFactor=[.55]*3)
