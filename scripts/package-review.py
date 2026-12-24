"""Build a skills-only directory submission from the verified marketplace plugin."""
import json
from pathlib import Path
import subprocess
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
subprocess.run(['node', 'scripts/build-plugin.mjs', '--check'], cwd=root, check=True)
plugin = root / 'plugins/kei-github'
manifest = json.loads((plugin / 'plugin.json').read_text())
ui = manifest['extensions']['com.openai']['interface']
for key, limit in [('displayName',30), ('shortDescription',30), ('longDescription',4000),
                   ('developerName',80)]:
    if not 0 < len(ui[key].strip()) <= limit:
        raise ValueError(key)
if not (plugin / ui['logo']).is_file():
    raise ValueError('Missing primary logo')
files = sorted(p.relative_to(plugin).as_posix() for p in plugin.rglob('*') if p.is_file())
if [f for f in files if f.endswith('/SKILL.md')] != ['skills/kei-github/SKILL.md']:
    raise ValueError('Expected one skill')
out = root / 'dist' / ('kei-github-' + manifest['version'] + '.zip')
out.parent.mkdir(exist_ok=True)
with ZipFile(out, 'w', ZIP_DEFLATED) as archive:
    for name in files:
        archive.write(plugin / name, name)
with ZipFile(out) as archive:
    if archive.testzip() or archive.namelist() != files:
        raise ValueError('Archive verification failed')
print(out)
