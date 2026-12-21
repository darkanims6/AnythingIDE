#!/usr/bin/env python3
"""Generate the Tauri bundle icons for AnythingIDE (pure stdlib, no deps).

Creates src-tauri/icons/{32x32.png,128x128.png,128x128@2x.png,icon.ico,icon.icns}
if they do not already exist. Run from the repo root:

    python scripts/generate_icons.py

When you have real branding, replace these any time with:

    npx tauri icon path/to/logo.png   (1024x1024 or larger)

which commits real icons to src-tauri/icons - this script then becomes a no-op.
"""

import math
import os
import struct
import zlib

BG = (0x11, 0x13, 0x18)  # editor background (matches app theme)
FG = (0xA7, 0xB3, 0xFF)  # caret violet (matches editor caret)

# Glyph geometry in unit coordinates: a stylised letter "A"
APEX = (0.50, 0.30)
LFOOT = (0.20, 0.78)
RFOOT = (0.80, 0.78)
STROKE_W = 0.16
BAR = ((0.31, 0.63), (0.69, 0.63))  # crossbar
BAR_W = 0.10
CORNER_R = 0.22  # rounded-square corner radius
SS = 3  # supersampling factor


def seg_dist2(px, py, ax, ay, bx, by):
    """Squared distance from point to segment."""
    dx, dy = bx - ax, by - ay
    l2 = dx * dx + dy * dy
    if l2 == 0.0:
        return (px - ax) ** 2 + (py - ay) ** 2
    t = ((px - ax) * dx + (py - ay) * dy) / l2
    t = 0.0 if t < 0.0 else (1.0 if t > 1.0 else t)
    qx, qy = ax + t * dx, ay + t * dy
    return (px - qx) ** 2 + (py - qy) ** 2


def in_bg(x, y):
    r = CORNER_R
    dx = max(r - x, x - (1.0 - r), 0.0)
    dy = max(r - y, y - (1.0 - r), 0.0)
    return dx * dx + dy * dy <= r * r


def in_glyph(x, y):
    hw = STROKE_W / 2.0
    if seg_dist2(x, y, APEX[0], APEX[1], LFOOT[0], LFOOT[1]) < hw * hw:
        return True
    if seg_dist2(x, y, APEX[0], APEX[1], RFOOT[0], RFOOT[1]) < hw * hw:
        return True
    b1, b2 = BAR
    hw2 = BAR_W / 2.0
    return seg_dist2(x, y, b1[0], b1[1], b2[0], b2[1]) < hw2 * hw2


def render(size):
    """Return list of `size` rows, each a bytearray of RGBA pixels."""
    rows = []
    step = 1.0 / size
    inv = 1.0 / (size * SS)
    for j in range(size):
        row = bytearray(4 * size)
        for i in range(size):
            hits = 0
            glyph_hits = 0
            x0 = i * step
            y0 = j * step
            for sj in range(SS):
                y = y0 + (sj + 0.5) * inv
                for si in range(SS):
                    x = x0 + (si + 0.5) * inv
                    if in_bg(x, y):
                        hits += 1
                        if in_glyph(x, y):
                            glyph_hits += 1
            total = SS * SS
            a = (255 * hits + total // 2) // total
            if hits:
                frac = glyph_hits / hits
            else:
                frac = 0.0
            r = int(BG[0] + (FG[0] - BG[0]) * frac + 0.5)
            g = int(BG[1] + (FG[1] - BG[1]) * frac + 0.5)
            b = int(BG[2] + (FG[2] - BG[2]) * frac + 0.5)
            row[4 * i] = r
            row[4 * i + 1] = g
            row[4 * i + 2] = b
            row[4 * i + 3] = a
        rows.append(row)
    return rows


# ---------------------------------------------------------------- PNG writer
def png_bytes(rows):
    h = len(rows)
    w = len(rows[0]) // 4

    def chunk(typ, data):
        return (
            struct.pack(">I", len(data))
            + typ
            + data
            + struct.pack(">I", zlib.crc32(typ + data) & 0xFFFFFFFF)
        )

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    raw = b"".join(b"\x00" + bytes(r) for r in rows)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(raw, 9))
        + chunk(b"IEND", b"")
    )


# ---------------------------------------------------------------- ICO writer
def rows_row_get(row, i):
    return row[4 * i], row[4 * i + 1], row[4 * i + 2], row[4 * i + 3]


def bmp_entry(rows):
    """Correct BITMAPINFOHEADER + pixel data + AND mask."""
    size = len(rows)
    mask_stride = (size + 31) // 32 * 4
    pixels = bytearray()
    for row in reversed(rows):
        for i in range(size):
            r, g, b, a = rows_row_get(row, i)
            pixels += bytes((b, g, r, a))
    pixels += b"\x00" * (mask_stride * size)
    header = struct.pack(
        "<IiiHHIIiiII",
        40, size, size * 2, 1, 32, 0, len(pixels), 0, 0, 0, 0,
    )
    return header + bytes(pixels)


def ico_bytes(entries):
    """entries: list of (size, payload). BMP payloads for small, PNG for large."""
    count = len(entries)
    data = struct.pack("<HHH", 0, 1, count)
    offset = 6 + 16 * count
    entry_bytes = b""
    blobs = b""
    for size, payload in entries:
        w = 0 if size >= 256 else size
        entry_bytes += struct.pack("<BBBBHHII", w, w, 0, 0, 1, 32, len(payload), offset)
        blobs += payload
        offset += len(payload)
    return data + entry_bytes + blobs


# ---------------------------------------------------------------- ICNS writer
def icns_bytes(pngs):
    """pngs: dict of 4-char type code -> png bytes."""
    body = b""
    for code, png in pngs.items():
        body += code + struct.pack(">I", 8 + len(png)) + png
    return b"icns" + struct.pack(">I", 8 + len(body)) + body


def main():
    icons_dir = os.path.join(
        os.path.dirname(os.path.abspath(__file__)), os.pardir, "src-tauri", "icons"
    )
    icons_dir = os.path.normpath(icons_dir)
    target = os.path.join(icons_dir, "icon.ico")
    if os.path.exists(target):
        print("src-tauri/icons already present - nothing to do.")
        return
    os.makedirs(icons_dir, exist_ok=True)

    # master renders (square rows of RGBA)
    sizes_needed = [16, 24, 32, 48, 64, 128, 256]
    rendered = {}
    for s in sizes_needed:
        rendered[s] = render(s)
        print(f"rendered {s}x{s}")

    # PNG files
    for s, name in ((32, "32x32.png"), (128, "128x128.png"), (256, "128x128@2x.png")):
        with open(os.path.join(icons_dir, name), "wb") as fh:
            fh.write(png_bytes(rendered[s]))
        print(f"wrote {name}")

    # icon.ico: BMP entries for small sizes, PNG entries for large ones
    entries = []
    for s in (16, 24, 32, 48):
        entries.append((s, bmp_entry(rendered[s])))
    for s in (64, 128, 256):
        entries.append((s, png_bytes(rendered[s])))
    with open(target, "wb") as fh:
        fh.write(ico_bytes(entries))
    print("wrote icon.ico")

    # icon.icns (only needed so the configured file exists; macOS-only)
    with open(os.path.join(icons_dir, "icon.icns"), "wb") as fh:
        fh.write(icns_bytes({b"ic07": png_bytes(rendered[128]), b"ic08": png_bytes(rendered[256])}))
    print("wrote icon.icns")


if __name__ == "__main__":
    main()
