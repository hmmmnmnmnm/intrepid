"""Publish a checked Intrepid web and offline viewer from the current model.

Run python3 viewer/refresh.py from the studio. --check is a read-only freshness
check. --stage-only runs every applicable build and test step without publishing.
One reusable staging area lives alongside the other local build products.
If an artist saves during export, the verified snapshot still ships. The
receipt records its precise inputs and --check reports the remaining edits.
"""
from __future__ import annotations

import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT / 'renders/work'
STAGE = WORK / 'viewer-refresh'
MESH = (
    'renders/work/Intrepid-raw.glb', 'renders/work/Intrepid-ao.glb', 'renders/work/Intrepid-pack.json',
    'viewer/control/deck.json', 'viewer/control/hull.json', 'viewer/payload/manifest.json',
    'viewer/payload/visibility.json', 'viewer/payload/Berth.glb', 'viewer/payload/Intrepid.glb',
)
OUTPUTS = MESH[:-1] + (
    'viewer/LICENSES.txt', 'Intrepid.html',
    'viewer/payload/scout.js', 'viewer/payload/Intrepid.glb', 'viewer/index.html',
)
MODEL_INPUTS = ('ship.json', 'model/plan.json', 'model/*.py', 'model/assets/*.ttf',
                'model/assets/crew/*.jpg', 'model/assets/crew/*.npz',
                'model/assets/lcd.*.png', 'viewer/control/bake.py', 'viewer/visibility.py',
                'viewer/occlusion.py', 'viewer/simplify.mjs', 'viewer/instances.py', 'viewer/package-lock.json')
PAGE_INPUTS = ('model/assets/barlow-OFL.txt', 'viewer/*.js', 'viewer/*.mjs', 'viewer/package.json',
               'viewer/control/*.js', 'viewer/sound/*.js', 'viewer/sound/*.mp3', 'viewer/sound/*.json', 'viewer/stage/*.js', 'viewer/interface/*.js',
               'viewer/*/*.mjs', 'viewer/*/*.css', 'viewer/payload/*.jpg',
               'viewer/payload/*.png', 'viewer/payload/*.webp', 'films/Intrepid-*-loop.mp4')
# Keep a floating-point mantissa on positions. Across an 88 m hull a
# shared integer grid loses the fine lettering and the scanner's lining.
PACKING = ('-cc', '-ce', 'ext', '-kn', '-km', '-ke', '-vpf', '-vp', '16', '-vn', '10',
           '-vt', '14', '-vc', '8')
PYTHON = os.environ.get('PY') or sys.executable
MODULES = Path((os.environ.get('NODE_PATH') or str(ROOT / 'viewer/node_modules')).split(os.pathsep)[0]).resolve()


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def files(root, patterns):
    return {str(p.relative_to(root)): digest(p) for pattern in patterns
            for p in sorted(root.glob(pattern)) if p.is_file()}


def inputs(root):
    return files(root, MODEL_INPUTS + PAGE_INPUTS)


def read_record(path):
    return json.loads(path.read_text()) if path.is_file() else {}


def save_record(path, data):
    temp = path.with_suffix('.pending')
    temp.write_text(json.dumps(data, sort_keys=True, indent=1) + '\n')
    os.replace(temp, path)


def changed(previous, current):
    return sorted(name for name in previous.keys() | current.keys()
                  if previous.get(name) != current.get(name))


def snapshot(source, stage, wanted):
    # Copy, never hard-link, the editable sources. A save while Blender is
    # working cannot change the mesh between export and collision generation.
    for name in changed(inputs(stage), wanted):
        path = stage / name
        if name not in wanted:
            path.unlink()
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source / name, path)
    if inputs(stage) != wanted:
        raise RuntimeError('Inputs changed while staging the snapshot. Run refresh again.')


def run(*args, directory=STAGE):
    print('> ' + ' '.join(map(str, args)), flush=True)
    env = dict(os.environ, OMP_NUM_THREADS='7', OPENBLAS_NUM_THREADS='1',
               PYTHONDONTWRITEBYTECODE='1', NODE_PATH=str(MODULES), INTREPID_VIEWER_STAGED='1')
    env.pop('INTREPID_MAGAZINE', None)
    env.pop('INTREPID_LOADOUT', None)
    subprocess.run(args, cwd=directory, env=env, check=True)


def build_mesh():
    def py(script, *args):
        run(PYTHON, '-Bu', script, *args)

    def pack():
        py('viewer/occlusion.py', '--samples', '24')
        run('node', 'viewer/simplify.mjs')
        run(MODULES / '.bin/gltfpack', '-i', 'renders/work/Intrepid-lean.glb',
            '-o', 'viewer/payload/Intrepid.glb', *PACKING, '-r', 'renders/work/Intrepid-pack.json')
        py('viewer/instances.py', 'viewer/payload/Intrepid.glb')

    (STAGE / 'renders/work').mkdir(parents=True, exist_ok=True)
    (STAGE / 'viewer/payload').mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(2) as pool:
        # Visibility depends on both the raw GLB and the walking map. It can
        # run in parallel with vertex occlusion once those two are complete.
        nav = pool.submit(py, 'viewer/control/bake.py')
        py('model/realtime.py', '--style', 'desktop')
        packed = pool.submit(pack)
        nav.result()
        py('viewer/visibility.py')
        py('model/realtime.py', '--style', 'light', '--berth')
        py('viewer/occlusion.py', '--model', 'Berth', '--samples', '20')
        run(MODULES / '.bin/gltfpack', '-i', 'renders/work/Berth-ao.glb',
            '-o', 'viewer/payload/Berth.glb', *PACKING)
        packed.result()


def bundle_and_verify():
    viewer = STAGE / 'viewer'
    run('node', 'build.mjs', '--single', directory=viewer)
    run('node', '--test', '--test-reporter=spec', 'interface/test.mjs', 'refresh.test.mjs', 'control/surface.test.mjs', 'control/gates.test.mjs', 'control/handling.test.mjs', 'sound/test.mjs',
        directory=viewer)
    # The culling rules and joined parts must match the export just made.
    for name in ('cabin', 'walk', 'join'):
        script = STAGE / 'renders/work' / f'{name}-probes.cjs'
        run(MODULES / '.bin/esbuild', f'stage/verify-{name}.js', '--bundle', '--platform=node',
            '--format=cjs', '--log-level=warning', f'--outfile={script}', directory=viewer)
        run('node', str(script), directory=viewer)
    motion = STAGE / 'renders/work/motion.mjs'
    run(MODULES / '.bin/esbuild', 'motion.test.mjs', '--bundle', '--platform=node',
        '--format=esm', '--log-level=warning', f'--outfile={motion}', directory=viewer)
    run('node', str(motion), directory=viewer)
    for action in ('test', 'verify'):
        script = STAGE / 'renders/work' / f'control-{action}.mjs'
        run(MODULES / '.bin/esbuild', f'{action}.mjs', '--bundle', '--platform=node',
            '--format=esm', '--log-level=warning', f'--outfile={script}', directory=viewer / 'control')
        run('node', str(script), directory=viewer / 'control')


def publish(stage, root, outputs):
    """Pre-copy everything, then atomically swap each file, publishing HTML last."""
    pending = stage / '.publish'
    pending.mkdir(exist_ok=True)
    expected, prepared, installed = {}, [], []
    try:
        for index, name in enumerate(outputs):
            src, dst = stage / name, root / name
            expected[name] = digest(src)
            if dst.is_file() and digest(dst) == expected[name]:
                continue
            new, old = pending / f'{index}.new', pending / f'{index}.old'
            old.unlink(missing_ok=True)
            prepared.append((new, dst, old))
            if dst.is_file():
                os.link(dst, old)
            shutil.copyfile(src, new)
        for new, dst, old in prepared:
            os.replace(new, dst)
            installed.append((dst, old))
        if files(root, outputs) != expected:
            raise RuntimeError('Published files differ from the staged release.')
    except BaseException:
        for dst, old in reversed(installed):
            if old.exists():
                os.replace(old, dst)
            else:
                dst.unlink(missing_ok=True)
        raise
    finally:
        for new, _, old in prepared:
            new.unlink(missing_ok=True)
            old.unlink(missing_ok=True)
    print(f'Published {len(installed)} changed files.', flush=True)
    return expected


def refresh(stage_only):
    wanted = inputs(ROOT)
    receipt = STAGE / '.published.json'
    current = read_record(receipt)
    if (not stage_only and current.get('inputs') == wanted
            and current.get('outputs') == files(ROOT, OUTPUTS)):
        print('Viewer is current.')
        return
    snapshot(ROOT, STAGE, wanted)
    mesh_record = STAGE / '.mesh.json'
    previous = read_record(mesh_record)
    model = files(STAGE, MODEL_INPUTS)
    recipe = list(PACKING)
    if (previous.get('inputs') != model or previous.get('recipe') != recipe
            or len(previous.get('outputs', {})) != len(MESH)
            or previous.get('outputs') != files(STAGE, MESH)):
        build_mesh()
        outputs = files(STAGE, MESH)
        if len(outputs) != len(MESH):
            raise RuntimeError('Incomplete model export')
        save_record(mesh_record, dict(inputs=model, recipe=recipe, outputs=outputs))
    else:
        print('Geometry, navigation and visibility are current. Reusing the staged mesh.')
    bundle_and_verify()
    if inputs(STAGE) != wanted:
        raise RuntimeError('A staged source was modified during verification.')
    if stage_only:
        print('Staged verification passed. The published files are unchanged.')
    else:
        expected = publish(STAGE, ROOT, OUTPUTS)
        save_record(receipt, dict(inputs=wanted, outputs=expected))
        print('Published GLB SHA-256:', expected['viewer/payload/Intrepid.glb'])
    pending = changed(wanted, inputs(ROOT))
    if pending:
        print('Newer source edits pending for the next refresh:', ', '.join(pending))


def stale():
    record = read_record(STAGE / '.published.json')
    if not record:
        return ['no recorded publication']
    return (changed(record['inputs'], inputs(ROOT)) +
            changed(record['outputs'], files(ROOT, OUTPUTS)))


def main():
    args = argparse.ArgumentParser(description=__doc__)
    mode = args.add_mutually_exclusive_group()
    mode.add_argument('--check', action='store_true', help='exit 1 if sources or published files differ')
    mode.add_argument('--stage-only', action='store_true', help='build and verify without publishing')
    options = args.parse_args()
    if options.check:
        dirty = stale()
        print('Out of date: ' + ', '.join(dirty) if dirty else 'Viewer is current.')
        return int(bool(dirty))
    STAGE.mkdir(parents=True, exist_ok=True)
    with (STAGE / '.lock').open('a') as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            print('Another refresh is already active.', file=sys.stderr)
            return 2
        started = time.monotonic()
        try:
            refresh(options.stage_only)
        except (RuntimeError, OSError, subprocess.CalledProcessError) as exc:
            print(f'Refresh failed: {exc}', file=sys.stderr)
            return 1
        print(f'Finished in {time.monotonic() - started:.1f} s.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
