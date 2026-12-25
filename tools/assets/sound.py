"""Turns the raw sound effects into the tunnel's audio files.

  python tools/assets/sound.py <folder with room, train1, train2, steps, peel, marker, press, rustle .mp3>

Needs ffmpeg, numpy and scipy. Writes public/tunnel/{room,train1,train2,bits}.mp3 and
src/tunnel/audio/bits.json, which says where each short sound is inside bits.mp3."""
import json, os, subprocess, sys
import numpy as np
from scipy.ndimage import uniform_filter1d
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = HERE + '/../../public/tunnel'; RAW = sys.argv[1]; R = 44100

def load(name, ch=1):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{RAW}/{name}.mp3', '-ac', str(ch), '-ar', str(R), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, ch).copy()
def save(name, a, kbps):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(R), '-ac', str(a.shape[1]), '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', f'{OUT}/{name}.mp3'], input=a.astype(np.float32).tobytes(), check=True)
    print(name, round(len(a) / R, 2), 's', os.path.getsize(f'{OUT}/{name}.mp3') // 1024, 'KB')
def level(a): return uniform_filter1d(np.abs(a).max(1), int(R * .012))
def rms(a, db): return a * (10 ** (db / 20) / np.sqrt((a ** 2).mean()))
def peak(a, db): return a * (10 ** (db / 20) / np.abs(a).max())
def fade(a, i, o):
    a = a.copy(); i, o = int(i * R), int(o * R)
    a[:i] *= np.linspace(0, 1, i)[:, None]; a[-o:] *= np.linspace(1, 0, o)[:, None] ** 1.5; return a

save('room', rms(load('room', 2), -26), 72)
for t in ('train1', 'train2'): save(t, peak(fade(load(t), 1.2, 2.5), -4), 64)

parts = {}
s = load('steps'); e = level(s); on = np.where(e > e.max() * .16)[0]; starts = [on[0]]
for i in on[1:]:
    if i - starts[-1] > R * .5: starts.append(i)
cuts = [s[max(0, i - int(.012 * R)): i + int(.42 * R)] for i in starts if i + .45 * R < len(s)]
for k, c in enumerate(cuts[1:9]): parts[f'step{k}'] = peak(fade(c, .004, .16), -5)
for n, db, end in (('peel', -4, .25), ('press', -4, .3), ('rustle', -8, .3)):
    a = load(n); e = level(a); i = np.where(e > e.max() * .08)[0]; parts[n] = peak(fade(a[max(0, i[0] - 400): min(len(a), i[-1] + 6000)], .004, end), db)
parts['marker'] = rms(load('marker'), -22)

gap, out, at, t = np.zeros((int(.06 * R), 1), np.float32), [], {}, 0
for n, a in parts.items():
    out += [gap, np.clip(a, -.98, .98)]; t += len(gap); at[n] = [round(t / R, 4), round(len(a) / R, 4)]; t += len(a)
save('bits', np.concatenate(out + [gap]), 80)
os.makedirs(HERE + '/../../src/tunnel/audio', exist_ok=True); json.dump(at, open(HERE + '/../../src/tunnel/audio/bits.json', 'w'), indent=1); print(len(at), 'pieces')
