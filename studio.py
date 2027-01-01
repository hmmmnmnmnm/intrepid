"""Intrepid SC-07. Reproduce the illustrated plan, viewer, native scenes and photographs."""
from pathlib import Path
import argparse
import json
import os
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parent
PY = sys.executable
ENV = dict(os.environ, PY=PY, PYTHONDONTWRITEBYTECODE='1')
ENV.setdefault('NODE_PATH', str(ROOT / 'viewer/node_modules'))
ENV.setdefault('OPENBLAS_NUM_THREADS', '1')
ENV.pop('INTREPID_MAGAZINE', None)
ENV.pop('INTREPID_LOADOUT', None)


def run(*cmd, **env):
    print('>', *cmd, flush=True)
    subprocess.run(cmd, check=True, cwd=ROOT, env={**ENV, **env})


# Views sharing a launch have the same lighting, exterior and clipping setup.
# Sections with different cutting planes are generated from independent meshes.
TRIALS = 'rake foredeck forebeam'
FLIGHT = 'orbit glide burn trailing rear dorsal patrol belly quarter radome wing aperture scoop exhaust hatches wells battery stabilizers wingline winghead intakeside intakeopen sensorface chine foreline sideaft transom tailbelly elevons sternmark rescuelid roofdeck apronkeel'
LANDED = 'parked jetty apronbow low pier sunrise skids nosepad undercarriage groundcrew cargoclosed cargoopen cargoarc cargolane cargoback shield sole sleeves descent foothold sealaft sealbay refuel refuelmid refuelopen refuelprofile'
OPTICS = 'probeclose orbitalpair'
MODULES = 'bays baya wingroot baydoors overhaul orbitalrack orbitalmid orbitalout orbitalprobe eject capsule bellyseal'
POSTS = 'guardtop guarddetail guardlow guardclosed quadrack quadout quadflight'
RESCUE = 'rescuedeck rescueopen lifeboat'
COMMAND = 'deck flightdeck watch command jumpclosed jumpopen jumppair bridge stations helm panoramic portdoor crossing spine'
QUARTERS = 'captain captberth study captbath crew berths crewdesk crew2 crew2desk guest guestnight guestbeds office head headinside shower'
INTERIOR = ('lounge social nameplate wardroom table galley medical autodoctor lab specimens lift liftbutton ready suit docking arsenal store corridor sealed containment grating '
            'core service jump engineering workbench overlook auxseat auxopen hold garage apc lash clamp binder stairs crossstairs freight '
            'drivefore jumpstatus plantstatus plantcross torchroom torchservice torchface baylock rescuehatch freightentry ladder crown bilge crossover supplies drones tailtrunk bowtrunk gantry liftview rooftransfer')
NIGHT = 'loadramp shutramp midramp boarding rampdeck'
SECTIONS = (
    (5120, 76, 'section sectionfore sectionaft drives hangarcut'),
    (3840, 68, 'habcut cabinplan bridgecut foreplan axon plan'),
    (3520, 68, 'aftplan holdcut'),
    (3200, 68, 'staircut'),
    (3520, 68, 'loadcut'),
    (4480, 84, 'fuelcut'),
    *((3400, 76, shot) for shot in ('tailcut','wingcut','watercut','atticcut','keelcut')),
    *((3040, 68, shot) for shot in ('reactors', 'placement', 'magcut', 'probecut', 'noseframe', 'probestation', 'loungeframe', 'liftcut', 'socketcut')),
)
# Record the moving lift and freight gear with the same controls the crew
# use. Keep the capture names independent of the published plate numbers.
OPERATION_FRAMES = {
    'docking': 'dockring',
    'stores': 'fieldteam',
    'crawlers': 'crawlers',
    'apronkeel': 'keelseal',
    'hydraulics': 'hydraulics',
    'compressor': 'compressor',
    'crest': 'rampsill',
    'rampfoot': 'rampfoot',
    'supplys': 'pickaisle',
    'apron-cargo': 'sternlift',
    'cargo-complete': 'tierlocks',
    'bowtrunk': 'forebus',
    'tailtrunk': 'aftruns',
    'lock-inner': 'weathergate',
    'lock-roof': 'roofwalk',
    'canistersopen': 'plantfeed',
}
LOCATION_VIEWS = ('orbit', 'docking', 'stores', 'crawlers', 'apronkeel', 'hydraulics', 'compressor', 'crest', 'rampfoot', 'supplys', 'bowtrunk', 'tailtrunk')
BRIDGE_FRAMES = {'lcd-bank': 'helmwatch', 'lcd-operations': 'powerwatch', 'lcd-field': 'transitwatch'}
BRIDGE_OPTIONS = dict(WIDTH='2880', HEIGHT='1620', HIGH='1', BRIDGE='1', WORLDS='command', PREFIX='loc-')
LOCATION_OPTIONS = dict(BRIDGE_OPTIONS, WORLDS='1', FOREDECK='1', REFUEL='1', HANDLING='1')


def collect_locations(frames, final, worlds, *, bridge_only=False, prefix='loc-'):
    frames = Path(frames)
    final.mkdir(parents=True, exist_ok=True)
    if len(set(worlds)) != 30:
        raise ValueError('Expected three views for each of ten locations')
    shots = [name for name in worlds if name.startswith('world-command-')]
    if len(shots) != 10:
        raise ValueError('Expected a bridge view for each of ten locations')
    published = {**BRIDGE_FRAMES, **{name: name for name in shots}}
    if not bridge_only:
        published.update(OPERATION_FRAMES)
        published.update({name: name for name in (*worlds, 'intake-jovian', 'intake-earth')})
    for capture, plate in published.items():
        image = frames / f'{prefix}{capture}.png'
        dest = final / f'{plate}.png'
        if not dest.exists() or image.read_bytes() != dest.read_bytes():
            temp = dest.with_suffix('.tmp')
            shutil.copyfile(image, temp)
            temp.replace(dest)


def stills(opts):
    from cinema.print_cameras import renderer

    def batch(names, exposure, sky='dusk', width=2880, samples=96, output='final', lighting='transit'):
        run(PY, '-Bu', renderer(names.split()), *names.split(), '--out', output,
            '--width', str(width), '--samples', str(samples), '--exposure', exposure,
            '--lighting', lighting, '--sky', sky, *opts.device,
            **({'INTREPID_MAGAZINE': '16'} if output == 'compact' else {}))

    for group in opts.groups:
        if group == 'flight':
            batch(FLIGHT, '.09')
        elif group == 'landed':
            batch(LANDED, '.16')
            batch(NIGHT, '.62', 'night')
            batch('noseground', '.16', 'field')
        elif group == 'gear':
            for angles, flags in (
                ('main heel', ()), ('sole', ('--float',)), ('nose', ('--nose',)),
                ('stow', ('--travel','0')), ('partial', ('--travel','.5')),
                ('fault pivot slope bear', ('--rock',)), ('nosebed', ('--nose','--rock')),
            ):
                run(PY, '-Bu', 'cinema/gear_portrait.py', *angles.split(), '--prefix', 'strut-',
                    '--width', '2880', '--samples', '56', '--out', 'renders/final', *flags, *opts.device)
        elif group == 'tankage':
            run(PY, '-Bu', 'cinema/tank_inspection.py', 'closed', 'section', '--publish', *opts.device)
        elif group == 'mission':
            batch(MODULES, '.09')
            batch(RESCUE, '.19',samples=128)
            run(PY,'-Bu','model/render.py','overhaulopen','--stage','flight','--width','2880','--samples','112',
                '--out','final','--exposure','.09','--lighting','transit',*opts.device)
            batch(OPTICS,'.16',lighting='survey')
            batch(POSTS,'.22','day')
            run(PY,'-Bu','model/render.py','payload','--stage','orbit','--lighting','polar','--width','2880',
                '--samples','128','--out','final','--exposure','-.26',*opts.device,INTREPID_LOADOUT='missiles,survey,missiles')
        elif group == 'living':
            batch(COMMAND + ' ' + QUARTERS, '.19')
        elif group == 'inside':
            batch(INTERIOR, '.19')
            run(PY, '-Bu', 'model/render.py', 'dockopen', '--stage', 'flight', '--width', '2880', '--samples', '96',
                '--out', 'final', '--exposure', '.19', '--lighting', 'transit', *opts.device)
            batch('pallets', '.45')
        elif group == 'sections':
            for width, samples, names in SECTIONS:
                exposure = '.13' if names in ('loadcut', 'staircut') else '.12'
                batch(names, exposure, width=width, samples=samples)
        elif group == 'options':
            for names in ('battery wells', 'magcut'):
                batch(names, '.12', output='compact', samples=86)
        elif group == 'trials':
            for installed in (False, True):
                output='foredeckTrial' if installed else 'foredeckBare'
                run(PY, '-Bu', 'model/render.py', *TRIALS.split(), '--stage', 'orbit',
                    '--width', '2880', '--samples', '96', '--lighting', 'transit', '--exposure', '.09',
                    '--out', output, *(['--foredeck'] if installed else ['--no-foredeck']), *opts.device)
                final=ROOT/'renders/final'
                final.mkdir(parents=True,exist_ok=True)
                for camera in TRIALS.split():
                    suffix='' if installed else '-bare'
                    shutil.copyfile(ROOT/'renders'/output/(camera+'.png'),final/(camera+suffix+'.png'))
        elif group == 'studies':
            batch('rear orbit dorsal', '0', output='match', lighting='polar')


def native(opts):
    for name in opts.groups:
        flight = name == 'flight'
        prefix = FLIGHT + ' bow dockopen foredeck rake forebeam sole refuel canistersopen' if flight else LANDED + ' march ramp loadramp shutramp midramp boarding rampdeck noseground hatches wells battery foredeck transom sideaft tailbelly sternmark rescuelid roofdeck apronkeel'
        cameras = ' '.join([prefix, MODULES + ' ' + OPTICS if flight else POSTS, RESCUE, 'overhaulopen', COMMAND, QUARTERS, INTERIOR, 'pallets overview workshop living table freightaft hangar array sensors'])
        dest = 'Intrepid-' + name + '.blend'
        work = 'renders/work/' + dest
        run(PY, '-Bu', 'model/render.py', *dict.fromkeys(cameras.split()),
            '--stage', 'flight' if flight else 'master', '--lighting', 'transit', '--sky', 'dusk',
            '--width', '2880', '--samples', '96', '--exposure', '.09' if flight else '.16',
            '--save', work, '--skip-render', *opts.device)
        run(PY, '-Bu', 'model/inspect_scene.py', work)
        (ROOT / work).replace(ROOT / dest)



def main():
    cli = argparse.ArgumentParser(description=__doc__)
    commands = cli.add_subparsers(dest='task', required=True)
    commands.add_parser('build', help='assemble the website with the published mesh')
    commands.add_parser('model', help='regenerate geometry and navigation, test and assemble')
    commands.add_parser('check', help='check the site, plans and viewer controls')
    commands.add_parser('geometry', help='check fitting clearances, landing and ramp geometry')
    locations = commands.add_parser('locations', help='record viewer locations via offscreen WebGL 2')
    locations.add_argument('--bridge', action='store_true', help='only the ten bridge views and three seated close-ups')
    for cmd, engine, groups in [
        ('stills', stills, ['flight','landed','living','inside','sections','options','studies','trials','mission','gear','tankage']),
        ('native', native, ['flight','landed']),
    ]:
        parser = commands.add_parser(cmd)
        parser.add_argument('groups', choices=groups, nargs='+')
        parser.add_argument('--metal', action='store_true', help='use Cycles Metal on a supported Mac')
        parser.add_argument('--threads', type=int, default=min(16, os.cpu_count() or 1))
        parser.set_defaults(run=engine)
    opts = cli.parse_args()
    (ROOT / 'renders/work').mkdir(parents=True, exist_ok=True)
    if opts.task == 'build':
        run('node', 'site/build.mjs')
    elif opts.task == 'model':
        run('node', 'build.mjs', '--plan-only')
        for feed in ('panorama', 'horizon'):
            clip = Path('films') / f'Intrepid-{feed}-loop.mp4'
            if not (ROOT / clip).exists():
                (ROOT / clip).parent.mkdir(exist_ok=True)
                shutil.copyfile(ROOT / 'docs' / clip, ROOT / clip)
        run(PY, '-Bu', 'viewer/refresh.py')
        run('node', 'site/build.mjs', '--new-mesh')
    elif opts.task == 'check':
        run('node', 'build.mjs', '--check')
        run('node', 'game/build.mjs', '--check')
        run('node', 'site/check.mjs')
        run('node', '--test', 'viewer/interface/test.mjs', 'viewer/control/surface.test.mjs', 'viewer/control/gates.test.mjs', 'viewer/control/handling.test.mjs', 'viewer/sound/test.mjs')
        run(PY, '-B', '-m', 'unittest', 'viewer.test_refresh')
    elif opts.task == 'geometry':
        for script in ('refit_check','gear_check','rock_check','mechanism_check','clearance','hold_check','freight_check','ramp_check','airframe_check','stern_check','maintenance_check','fuel_check','tank_check','suit_check','lockcheck'):
            run(PY, '-Bu', f'model/{script}.py', *(['--full'] if script in ('lockcheck','fuel_check') else []))
        # Exercise the two limits of the interchangeable deck as well as
        # the patrol fit above and the shorter commissioning installation.
        for pack in ('survey','missiles'):
            run(PY, '-Bu', 'model/clearance.py', INTREPID_LOADOUT=','.join([pack]*3))
        run(PY, '-Bu', 'model/clearance.py', INTREPID_MAGAZINE='16')
    elif opts.task == 'locations':
        run('node', 'site/build.mjs')
        if opts.bridge:
            run('node', 'viewer/build.mjs', '--test', 'command', **BRIDGE_OPTIONS)
        else:
            run('node', 'viewer/build.mjs', '--test', *LOCATION_VIEWS, **LOCATION_OPTIONS)
        catalogue = json.loads((ROOT / 'site/catalogue.json').read_text())
        worlds = [plate['id'] for plate in catalogue if plate['group'] == 'Worlds']
        collect_locations(ROOT / 'renders/realtime', ROOT / 'renders/final', worlds, bridge_only=opts.bridge)
    else:
        run(PY, '-B', 'model/assets/fetch.py')
        opts.device = ['--threads',str(opts.threads)] + (['--metal'] if opts.metal else [])
        opts.run(opts)


if __name__ == '__main__':
    main()
