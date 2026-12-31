"""Six skies from Poly Haven's 4K panoramas (CC0). Only the part above the horizon is kept, stretched so the band
near the horizon gets most of the pixels, and stored as x/(1+x) so the bright area round the sun survives 8 bits."""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
S = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/tex/hdr'
# file, exposure, direction of the light in the game (azimuth, height), saturation
PICK = {'morning': ('Kloofendal38dPartlyCloudy', .62, 34, 1.12), 'noon': ('Kloofendal48dPartlyCloudy', .5, 58, 1.0), 'dusk': ('BelfastSunset', .34, 9, 1.12), 'night': ('QwantaniNight', .022, 46, 1.0), 'dawn': ('QwantaniSunset', .24, 12, .95), 'storm': ('OvercastSoil', .42, 52, .85)}
LOW = -4.0; H = 1024; W = 4096
srgb = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.clip(a, 0, None) ** (1 / 2.4) - .055)
meta = {}
for name, (f, ev, el, sat) in PICK.items():
    a = np.load(f'{S}/{f}.npy').astype(np.float32); a = np.nan_to_num(a, posinf=6e4); h, w, _ = a.shape; lum = a @ np.array([.2126, .7152, .0722], np.float32)
    sm = ndi.uniform_filter(np.minimum(lum, 400), 9, mode=('nearest', 'wrap')); y, x = np.unravel_index(sm[:h // 2 + 20].argmax(), (h // 2 + 20, w)); sun = (x + .5) / w; sunel = 90 - (y + .5) / h * 180
    # rows: v = 0 at the horizon band, 1 overhead; elevation = LOW + (90 - LOW) * v^1.7
    v = 1 - (np.arange(H) + .5) / H; elv = LOW + (90 - LOW) * v ** 1.7; row = (90 - elv) / 180 * h - .5; r0 = np.clip(np.floor(row).astype(int), 0, h - 2); t = np.clip(row - r0, 0, 1)[:, None, None]; b = a[r0] * (1 - t) + a[r0 + 1] * t
    b = np.roll(b, int(round((.5 - sun) * w)), 1)                                                  # the sun always sits in the middle column
    g = (b @ np.array([.2126, .7152, .0722]))[..., None]; b = np.clip(g + (b - g) * sat, 0, None) * ev; if_ = b.max(-1, keepdims=True); b = np.minimum(b, 40)
    if name == 'night': b = b * np.array([.72, .88, 1.25])
    e = srgb(b / (1 + b)); im = Image.fromarray((np.clip(e, 0, 1) * 255 + .5).astype(np.uint8)); im.save(f'site/assets/hi/sky-{name}.webp', quality=90, method=6); im.resize((2048, 512), Image.LANCZOS).save(f'site/assets/lo/sky-{name}.webp', quality=80, method=6)
    ring = b[(elv > .5) & (elv < 6)].mean(0); ring = ndi.uniform_filter1d(ring, 256, axis=0, mode='wrap'); up = np.cos(np.radians(90 - np.clip(elv, 0, 90))); hemi = (np.minimum(b, 6) * up[:, None, None]).sum((0, 1)) / up.sum() / W
    meta[name] = {'sunEl': round(float(sunel), 1), 'mean': [round(float(q), 3) for q in hemi], 'ring': [round(float(q), 3) for q in ring[::W // 8].mean(0)]}; print(name, f, meta[name], os.path.getsize(f'site/assets/hi/sky-{name}.webp') // 1024, os.path.getsize(f'site/assets/lo/sky-{name}.webp') // 1024, 'KB')
# waves: seamless slopes from a wind-sea spectrum
n = 512; r = np.random.default_rng(4); f = np.fft.fftfreq(n) * n; ky, kx = np.meshgrid(f, f, indexing='ij'); k = np.hypot(kx, ky); k[0, 0] = 1; d = np.clip((kx * .92 + ky * .39) / k, 0, None) ** 2 * .85 + .15; P = np.exp(-(3.2 / k) ** 2) / k ** 3.4 * d * np.exp(-(k / 150) ** 2); P[0, 0] = 0
ht = np.fft.fft2(r.standard_normal((n, n))) * np.sqrt(P); gx = np.real(np.fft.ifft2(1j * kx * ht)); gy = np.real(np.fft.ifft2(1j * ky * ht)); s = np.sqrt((gx ** 2 + gy ** 2).mean()); gx, gy = gx / s, gy / s
im = np.stack([gx, gy, np.real(np.fft.ifft2(ht)) / np.real(np.fft.ifft2(ht)).std()], -1); Image.fromarray((np.clip(im * .16 + .5, 0, 1) * 255).astype(np.uint8)).save('site/assets/waves.png', optimize=True); print('waves', os.path.getsize('site/assets/waves.png') // 1024, 'KB')
W2 = Image.new('RGB', (2048, 256 * 6))
for i, nme in enumerate(PICK): W2.paste(Image.open(f'site/assets/hi/sky-{nme}.webp').resize((2048, 256)), (0, i * 256))
W2.save('/tmp/skies2.jpg', quality=85)
