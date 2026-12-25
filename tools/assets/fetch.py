"""Downloads the CC0 surface scans and packs each into one small texture:
red = brightness relative to the surface's average (0.5 = average), green/blue = normal x/y.
Colours come from the shader, so the scans only add wear and grain.

  python tools/assets/fetch.py      (needs pillow and numpy)"""
import io, json, os, urllib.request
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.abspath(HERE + '/../../public/tunnel')
SCANS = {'floor': ('concrete_floor_02', 1024, 1.0), 'curb': ('dirty_concrete', 512, 1.0), 'paint': ('painted_concrete', 1024, .8), 'wood': ('dark_wood', 1024, .9)}

def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'asset-fetch/1.0'}), timeout=60).read()

lines = ['# Sources of the tunnel assets', '', 'Models and light maps are made by `tunnel.py` from our own measurements. No photograph is included in the site.', '',
         '| File | Source | Licence |', '|---|---|---|']
for name, (slug, size, gain) in SCANS.items():
    files = json.loads(get(f'https://api.polyhaven.com/files/{slug}'))
    pick = lambda *k: next(files[x]['1k']['jpg']['url'] for x in k if x in files)
    im = lambda u: np.asarray(Image.open(io.BytesIO(get(u))).convert('RGB').resize((size, size), 3)).astype(np.float32) / 255
    d, n = im(pick('Diffuse', 'diff', 'diffuse')), im(pick('nor_gl'))
    lum = (d ** 2.2) @ np.array([.2126, .7152, .0722]); rel = np.clip(.5 + (np.sqrt(lum / lum.mean()) - 1) * .5 * gain, 0, 1)
    Image.fromarray((np.stack([rel, n[..., 0], n[..., 1]], -1) * 255).round().astype(np.uint8)).save(f'{OUT}/{name}.webp', quality=88, method=6)
    lines.append(f'| `{name}.webp` | [{slug}](https://polyhaven.com/a/{slug}), Poly Haven | CC0 1.0 |')
    print(name, os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'KB', rel.std().round(3))
lines += ['', '`room`, `train1`, `train2` and `bits` (.mp3) were generated for this project with ElevenLabs Sound Effects and prepared by `sound.py`.', 'The handwriting fonts come from Fontsource and are under the SIL Open Font License or Apache License 2.0.']
open(HERE + '/SOURCES.md', 'w').write('\n'.join(lines) + '\n')
