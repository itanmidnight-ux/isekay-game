#!/usr/bin/env python3
"""Repair the wolf GLB's detached tail by keeping its exported rest-pose meshes unskinned."""
import json
import struct
from pathlib import Path

ASSET = Path(__file__).resolve().parents[1] / 'exports' / 'CR_DireWolf.glb'


def chunks(data: bytes):
    magic, version, total = struct.unpack_from('<4sII', data, 0)
    if magic != b'glTF' or version != 2 or total != len(data):
        raise ValueError('Expected a valid glTF 2.0 binary container')
    offset = 12
    found = []
    while offset < total:
        length, kind = struct.unpack_from('<I4s', data, offset)
        offset += 8
        found.append([kind, data[offset:offset + length]])
        offset += length
    if offset != total or not found or found[0][0] != b'JSON':
        raise ValueError('Malformed GLB chunk table')
    return found


def encode(parts):
    result = bytearray(b'glTF\x02\x00\x00\x00\x00\x00\x00\x00')
    for kind, payload in parts:
        result.extend(struct.pack('<I4s', len(payload), kind))
        result.extend(payload)
    struct.pack_into('<I', result, 8, len(result))
    return bytes(result)


def main():
    parts = chunks(ASSET.read_bytes())
    doc = json.loads(parts[0][1].decode('utf-8').rstrip('\x00 '))
    repaired = []
    for node in doc.get('nodes', []):
        if node.get('name') in {'tail.001_WOLF_FUR_LOD0', 'tail.002_WOLF_FUR_LOD0'} and 'skin' in node:
            node.pop('skin')
            repaired.append(node['name'])
    if repaired:
        encoded = json.dumps(doc, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
        parts[0][1] = encoded + b' ' * (-len(encoded) % 4)
        ASSET.write_bytes(encode(parts))
    print(f'Wolf tail bind-pose repair: {len(repaired)} mesh nodes updated')


if __name__ == '__main__':
    main()
