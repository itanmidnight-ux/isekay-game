"""Build original repeatable terrain material and ambient audio for ISEKAI."""
import argparse
import json
import math
import subprocess
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.signal import butter, sosfilt

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "world-detail"
PROFILE = {
    "aldoria": ("meadow", 21, (207, 217, 185)),
    "bosque_ancestral": ("loam", 42, (203, 200, 177)),
    "montanas_dragon": ("slate", 63, (208, 207, 201)),
    "desierto_ruinas": ("dune", 84, (239, 219, 177)),
    "imperio_demoniaco": ("basalt", 105, (201, 190, 191)),
    "reino_enano": ("granite", 126, (216, 207, 196)),
    "islas_flotantes": ("chalk", 147, (224, 216, 217)),
    "bosque_maldito": ("peat", 168, (186, 192, 172)),
    "tierras_congeladas": ("snow", 189, (222, 229, 239)),
    "llanuras_aventureros": ("meadow", 210, (220, 220, 182)),
    "ciudades_comerciales": ("loam", 231, (222, 211, 182)),
    "reino_bestia": ("loam", 252, (195, 206, 175)),
    "territorio_desconocido": ("slate", 273, (202, 208, 218)),
    "frontera_ambar": ("dune", 294, (238, 210, 170)),
    "cordillera_bruma": ("granite", 315, (208, 215, 222)),
    "road": ("gravel", 336, (213, 194, 163)),
    "plaster": ("chalk", 357, (226, 219, 207)),
    "linen": ("weave", 378, (220, 207, 183)),
    "masonry": ("granite", 399, (214, 211, 199)),
}

def fractal(size, rng, scales):
    result = np.zeros((size, size), np.float32)
    for cells, weight in scales:
        grid = rng.random((cells, cells), dtype=np.float32) - .5
        wrapped = np.pad(grid, 2, mode="wrap")
        # A wrapped margin ensures bicubic interpolation across the repeat boundary.
        pixels = math.ceil(size * (cells + 4) / cells)
        image = Image.fromarray(wrapped).resize((pixels, pixels), Image.Resampling.BICUBIC)
        margin = (pixels - size) // 2
        result += np.asarray(image.crop((margin, margin, margin + size, margin + size))) * weight
    return result

def strata(n, seed, style):
    rng = np.random.default_rng(seed)
    base = fractal(n, rng, [(4,.3),(11,.25),(27,.2),(65,.13),(151,.08),(449,.04)])
    form = fractal(n, rng, [(6,.48),(25,.30),(80,.15),(227,.07)])
    grain = fractal(n, rng, [(128,.37),(383,.33),(911,.20),(1531,.10)])
    y = np.linspace(0, 1, n, endpoint=False, dtype=np.float32)[:,None]
    x = y.T
    mask = np.zeros_like(form)
    if style == "dune":
        ripple = np.sin(2*np.pi*(y * 38 + x * 3 + base * 2.9))
        height = base * .32 + ripple * .067 + grain * .085
        mask = ripple * .16
    elif style in ("slate", "granite", "basalt", "gravel"):
        density = 13 if style != "gravel" else 77
        layer = np.sin(2*np.pi*(x * np.float32(density) + y * 5 + form * 1.9))
        breaks = np.square(np.clip((np.abs(layer) - .25) * 1.5, 0, 1))
        gravel = np.clip((grain + form * .35) * 4.1 - .18, 0, 1)
        height = base * .42 + breaks * .078 + gravel * .039 + grain * .12
        mask = (breaks - .5) * .23 + gravel * .10
    elif style == "weave":
        threads = max(36, n // 10)
        warp = np.cos(2*np.pi*(x * threads + form * .35))
        weft = np.cos(2*np.pi*(y * threads + form * .35))
        height = ((warp + weft) * .027 + warp * weft * .043) + grain * .075
        mask = warp * weft * .10
    else:
        debris = np.clip((grain * .85 + form * .5 - .045) * 5.2, 0, 1)
        weight = .125 if style in ("loam", "meadow", "peat") else .045
        height = base * .37 + form * .14 + debris * weight + grain * .13
        mask = debris * (.20 if style != "snow" else .13)
    return height, mask, base, grain

def material(size, name, style, seed, palette):
    height, mask, relief, grain = strata(size, seed, style)
    shading = 1 + relief * .41 + mask * .39 + grain * .24
    pigment = np.stack([
        shading * palette[0] + 10 * relief,
        shading * palette[1] - 18 * relief,
        shading * palette[2] - 21 * mask,
    ], axis=-1)
    albedo = np.uint8(np.clip(pigment, 0, 255))
    dx = (np.roll(height, 1, axis=1) - np.roll(height, -1, axis=1)) * 8
    dy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * 8
    inv = 127.5 / np.sqrt(dx * dx + dy * dy + 1)
    normal = np.uint8(np.clip(np.stack((127.5 + dx * inv, 127.5 + dy * inv, 127.5 + inv), axis=-1), 0, 255))
    near = gaussian_filter(height, sigma=size / 680, mode="wrap")
    occlusion = np.clip(1 - np.maximum(0, near - height) * 2.3, 0.65, 1)
    rough_base = {"snow": .72, "slate": .68, "granite": .77, "basalt": .79,
                  "weave": .88, "dune": .9, "chalk": .91}.get(style, .84)
    roughness = np.clip(rough_base + grain * .21 - mask * .28 + relief * .15, .36, 1)
    packed = np.uint8(np.stack((occlusion, roughness, np.zeros_like(roughness)), axis=-1) * 255)
    for kind, pixels in (("albedo", albedo), ("normal", normal), ("surface", packed)):
        image = Image.fromarray(pixels)
        image.save(OUT / f"{name}-{kind}.webp", lossless=True, method=4)
        image.resize((1024, 1024), Image.Resampling.LANCZOS).save(
            OUT / f"{name}-{kind}-mobile.webp", lossless=True, method=4)
    print(name, flush=True)

def ambience(name, seed, seconds, color, calls=False):
    rate = 44100
    count = seconds * rate
    rng = np.random.default_rng(seed)
    time = np.arange(count, dtype=np.float32) / rate
    gains = .7 + .2 * np.sin(time * .91) + .1 * np.sin(time * .31)
    channels = []
    for channel in range(2):
        white = rng.normal(size=count).astype(np.float32)
        noise = sosfilt(butter(2, color, fs=rate, btype="bandpass", output="sos"), white)
        track = noise / max(.001, np.std(noise)) * gains * .052
        if calls:
            for start in np.linspace(2, seconds-2, 35) + rng.uniform(-1,1,35):
                indices = np.arange(int(rate * .19))
                tone = np.sin(2 * np.pi * (rng.uniform(1550,3500)*indices/rate + 9*np.sin(indices/rate*20)))
                track[int(start*rate):int(start*rate)+len(indices)] += tone * np.hanning(len(indices)) * .033
        overlap = rate // 2
        window = np.linspace(0, 1, overlap)
        track[:overlap] = track[-overlap:] * (1-window) + track[:overlap] * window
        channels.append(track[:-overlap])
    pcm = np.int16(np.clip(np.stack(channels, axis=1), -1, 1) * 32767)
    subprocess.run(["ffmpeg","-hide_banner","-loglevel","error","-y","-f","s16le","-ar",str(rate),"-ac","2",
                    "-i","-","-c:a","libvorbis","-q:a","5",str(OUT / f"{name}.ogg")], input=pcm.tobytes(), check=True)

if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--size", type=int, choices=(2048, 4096), default=4096)
    p.add_argument("--jobs", type=int, choices=range(1, 9), default=4)
    options = p.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor(max_workers=options.jobs) as pool:
        pending = [pool.submit(material, options.size, name, *profile) for name, profile in PROFILE.items()]
        for task in pending:
            task.result()
    ambiences = {
        "forest": (113, 48, (180, 2100), True), "meadow": (287, 48, (80,950), True),
        "mountain": (361, 43, (80,530), False), "desert": (477, 43, (130,760), False),
        "wetland": (553, 51, (240,1600), True), "cavern": (629, 48, (54,270), False),
    }
    for name, settings in ambiences.items():
        ambience(name, *settings)
    (OUT / "manifest.json").write_text(json.dumps({
        "resolution": options.size, "mobileResolution": 1024,
        "maps": ["albedo", "normal", "surface"], "materials": list(PROFILE), "ambiences": list(ambiences),
    }, indent=2) + "\n")
