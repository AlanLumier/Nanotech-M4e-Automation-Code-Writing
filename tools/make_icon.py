# make_icon.py — 把 icon_png 里的 PNG 组装成多尺寸 ICO（256 用 PNG 条目，小尺寸用 BMP 条目）
import os
import struct
import zlib

root = os.path.dirname(os.path.abspath(__file__))
png_dir = os.path.join(root, "icon_png")
out_path = os.path.join(root, "icon.ico")


def read_png_size(path):
    with open(path, "rb") as f:
        head = f.read(24)
    assert head[:8] == b"\x89PNG\r\n\x1a\n", path
    w, h = struct.unpack(">II", head[16:24])
    return w, h


def decode_png_rgba(path):
    """最小 PNG 解码：仅支持本脚本生成的 8bit RGBA、非交错、filter 0-4。"""
    with open(path, "rb") as f:
        data = f.read()
    pos = 8
    idat = b""
    w = h = bitdepth = color = None
    while pos < len(data):
        (length,) = struct.unpack(">I", data[pos:pos + 4])
        ctype = data[pos + 4:pos + 8]
        chunk = data[pos + 8:pos + 8 + length]
        if ctype == b"IHDR":
            w, h, bitdepth, color = struct.unpack(">IIBB", chunk[:10])
            assert bitdepth == 8 and color == 6, (bitdepth, color)
        elif ctype == b"IDAT":
            idat += chunk
        elif ctype == b"IEND":
            break
        pos += 12 + length
    raw = zlib.decompress(idat)
    stride = w * 4
    rows = []
    prev = bytearray(stride)
    i = 0
    for _ in range(h):
        ft = raw[i]
        i += 1
        line = bytearray(raw[i:i + stride])
        i += stride
        for x in range(stride):
            a = line[x - 4] if x >= 4 else 0
            b = prev[x]
            c = prev[x - 4] if x >= 4 else 0
            if ft == 1:
                line[x] = (line[x] + a) & 255
            elif ft == 2:
                line[x] = (line[x] + b) & 255
            elif ft == 3:
                line[x] = (line[x] + ((a + b) >> 1)) & 255
            elif ft == 4:
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                pr = a if pa <= pb and pa <= pc else (b if pb <= pc else c)
                line[x] = (line[x] + pr) & 255
        rows.append(bytes(line))
        prev = line
    return w, h, b"".join(rows)


def bmp_entry(w, h, rgba):
    """DIB：BITMAPINFOHEADER(高度翻倍含掩码) + BGRA 自底向上 + 全 0 AND 掩码。"""
    mask_row = ((w + 31) // 32) * 4
    header = struct.pack("<IiiHHIIiiII", 40, w, h * 2, 1, 32, 0, 0, 0, 0, 0, 0)
    pixels = bytearray()
    for y in range(h - 1, -1, -1):
        row = rgba[y * w * 4:(y + 1) * w * 4]
        for x in range(w):
            r, g, b, a = row[x * 4:x * 4 + 4]
            pixels += bytes((b, g, r, a))
    mask = b"\x00" * (mask_row * h)
    return header + bytes(pixels) + mask


entries = []
for size in (256, 48, 32, 16):
    path = os.path.join(png_dir, f"icon-{size}.png")
    w, h = read_png_size(path)
    assert w == h == size, (path, w, h)
    if size == 256:
        payload = open(path, "rb").read()
    else:
        _, _, rgba = decode_png_rgba(path)
        payload = bmp_entry(w, h, rgba)
    entries.append((size, payload))

with open(out_path, "wb") as f:
    f.write(struct.pack("<HHH", 0, 1, len(entries)))
    offset = 6 + 16 * len(entries)
    for size, payload in entries:
        dim = 0 if size >= 256 else size
        f.write(struct.pack("<BBBBHHII", dim, dim, 0, 0, 1, 32, len(payload), offset))
        offset += len(payload)
    for _, payload in entries:
        f.write(payload)

print("ICO bytes:", os.path.getsize(out_path))

# 自校验：重新解析每个条目
data = open(out_path, "rb").read()
count = struct.unpack_from("<H", data, 4)[0]
assert data[:4] == b"\x00\x00\x01\x00" and count == len(entries)
for idx in range(count):
    w, h, _, _, planes, bpp, size, off = struct.unpack_from("<BBBBHHII", data, 6 + 16 * idx)
    blob = data[off:off + size]
    kind = "PNG" if blob[:4] == b"\x89PNG" else "BMP"
    dim = 256 if w == 0 else w
    if kind == "BMP":
        hdr = struct.unpack_from("<IiiHHIIiiII", blob, 0)
        expect = 40 + 4 * hdr[1] * abs(hdr[2] // 2) + ((hdr[1] + 31) // 32) * 4 * abs(hdr[2] // 2)
        assert size == expect, (dim, size, expect)
    print(f"  entry {idx}: {dim}x{dim} {kind} {size}B planes={planes} bpp={bpp}")
print("ICO struct OK")
