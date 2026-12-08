"""Report installed APK ZIP payload size by category; enforce final quality budgets."""
import argparse
from collections import Counter
from pathlib import Path
from zipfile import ZipFile

LIMITS = {"texturas": 220, "audio": 80, "modelos": 90, "datos/shaders": 20,
          "código": 40, "margen": 50}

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
        size = counts[name] / 1_000_000
        print(f"{name}: {size:.2f} MB / {maximum} MB")
        if size > maximum:
            errors.append(f"{name}: supera {maximum} MB")
    print(f"total: {total / 1_000_000:.2f} MB (420–520 MB)")
    print("Los recursos incrustados en index.html se contabilizan dentro de código.")
    if not 420_000_000 <= total <= 520_000_000:
        errors.append("APK fuera de 420–520 MB")
    for error in errors:
        print(f"INCUMPLE: {error}")
    if errors and not args.baseline:
        raise SystemExit(1)

if __name__ == "__main__":
    main()
