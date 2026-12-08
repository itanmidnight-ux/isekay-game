"""Report installed APK ZIP payload size by category; enforce final quality budgets."""
import argparse
from collections import Counter
from pathlib import Path
from zipfile import ZipFile

MIN_MB = 750
MAX_MB = 1024
BYTES_PER_MB = 1_000_000
LIMITS = {"texturas": 490, "audio": 80, "modelos": 310, "datos/shaders": 40,
          "código": 40, "margen": 64}

def category(path):
    suffix = Path(path).suffix.lower()
    if suffix in {".png", ".jpg", ".jpeg", ".ktx", ".ktx2", ".astc", ".webp", ".basis", ".hdr"}:
        return "texturas"
    if suffix in {".wav", ".ogg", ".opus", ".mp3", ".flac", ".m4a"}:
        return "audio"
    if suffix in {".glb", ".gltf", ".fbx", ".bin", ".obj", ".anim"}:
        return "modelos"
    if suffix in {".js", ".mjs", ".dex", ".html", ".css", ".wasm", ".so"}:
        return "código"
    if suffix in {".json", ".webmanifest", ".arsc", ".xml", ".glsl", ".vert", ".frag", ".spv", ".txt", ".svg"}:
        return "datos/shaders"
    return "margen"

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("apk", type=Path)
    parser.add_argument("--baseline", action="store_true", help="Medir sin aprobar la entrega.")
    args = parser.parse_args()
    total = args.apk.stat().st_size
    with ZipFile(args.apk) as apk:
        entries = apk.infolist()
        counts = Counter()
        for entry in entries:
            counts[category(entry.filename)] += entry.compress_size
    counts["margen"] += total - sum(counts.values())
    errors = []
    for name, maximum in LIMITS.items():
        size = counts[name] / BYTES_PER_MB
        print(f"{name}: {size:.2f} MB / {maximum} MB")
        if size > maximum:
            errors.append(f"{name}: supera {maximum} MB")
    print(f"total: {total / BYTES_PER_MB:.2f} MB ({MIN_MB}–{MAX_MB} MB)")
    print("Los recursos incrustados en index.html se contabilizan dentro de código.")
    if not MIN_MB * BYTES_PER_MB <= total <= MAX_MB * BYTES_PER_MB:
        errors.append(f"APK fuera de {MIN_MB}–{MAX_MB} MB")
    for error in errors:
        print(f"INCUMPLE: {error}")
    if errors and not args.baseline:
        raise SystemExit(1)

if __name__ == "__main__":
    main()
