"""A data-only test package for the disposable Android emulator.

No proprietary textures, models, scripts or third-party effects. The
Zstandard frame uses raw blocks so the CI host needs only Python's stdlib.
"""

import io
import struct
import tarfile
import zlib


def png(size, rows):
    def chunk(kind, data):
        return (struct.pack(">I", len(data)) + kind + data
                + struct.pack(">I", zlib.crc32(kind + data)))

    header = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)
    raw = b"".join(b"\0" + row for row in rows)
    assert len(raw) == size * (size * 3 + 1)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header)
            + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


def color_rows():
    axis = [round(i * 255 / 63) for i in range(64)]
    for y in range(512):
        row = bytearray()
        for x in range(512):
            z = (y // 64) * 8 + x // 64
            row.extend((axis[z], axis[y % 64], axis[x % 64]))
        yield bytes(row)


def make_effect():
    def link(field, path):
        name = path.encode("ascii")
        return field.ljust(30, b"\0") + struct.pack("<I", len(name)) + name

    scene = (b"FilterV2" + link(b"lutTexture", "texture/test.png")
             + b"lutEnabled" + bytes(8) + b"\x01"
             + b"intensity" + struct.pack("<IId", 0, 5, 0.48)
             + b"FilterV2 EyeColor" + link(b"eyeTexture", "texture/lens.png"))
    data = io.BytesIO()
    with tarfile.open(fileobj=data, mode="w", format=tarfile.USTAR_FORMAT) as archive:
        for path, content in [
            ("main.scene", scene),
            ("texture/test.png", png(512, color_rows())),
            ("texture/lens.png", png(64, [bytes((97, 108, 213)) * 64] * 64)),
        ]:
            entry = tarfile.TarInfo("AmazingFeature/" + path)
            entry.size = len(content)
            archive.addfile(entry, io.BytesIO(content))
    raw = data.getvalue()
    frame = bytearray(b"\x28\xb5\x2f\xfd\xa0" + struct.pack("<I", len(raw)))
    for offset in range(0, len(raw), 65536):
        block = raw[offset:offset + 65536]
        last = offset + len(block) == len(raw)
        frame.extend(((len(block) << 3) | int(last)).to_bytes(3, "little"))
        frame.extend(block)
    return frame
