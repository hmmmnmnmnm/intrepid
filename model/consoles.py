"""Print the bridge glass with the same instruments used by the flight computer.

The JavaScript painter owns both the real-time artwork and the glTF stills.
Keep this command for artists using the original instrument print workflow.
"""
from pathlib import Path
import subprocess
import sys

if __name__ == '__main__':
    subprocess.run(['node', str(Path(__file__).with_suffix('.mjs')), *sys.argv[1:]], check=True)
