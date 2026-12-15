# -*- coding: utf-8 -*-
"""生成插件封面 cover.png（1280x720，16:9，纯标准库，无第三方依赖）。"""
import struct
import sys
import zlib

W, H = 1280, 720
BG = (11, 18, 32)
CARD = (19, 29, 51)
TRACK = (43, 58, 85)
GREEN = (76, 195, 138)
TEXT = (226, 232, 240)
MUTED = (148, 163, 184)

px = bytearray()
for _ in range(W * H):
    px += bytes(BG)


def put(x, y, c):
    if 0 <= x < W and 0 <= y < H:
        i = (y * W + x) * 3
        px[i:i + 3] = bytes(c)


def rect(x, y, w, h, c, r=0):
    for yy in range(y, y + h):
        for xx in range(x, x + w):
            if r:
                dx = min(xx - x, x + w - 1 - xx)
                dy = min(yy - y, y + h - 1 - yy)
                if dx < r and dy < r:
                    if (r - dx) ** 2 + (r - dy) ** 2 > r * r:
                        continue
            put(xx, yy, c)


def ring(x, y, w, h, c, t=10, r=0):
    rect(x, y, w, h, c, r)
    rect(x + t, y + t, w - 2 * t, h - 2 * t, CARD, max(r - t, 0))


# 卡片底
rect(240, 190, 800, 340, CARD, 40)

# 鼠标剪影（圆角竖条 + 滚轮）
rect(320, 270, 110, 180, MUTED, 55)
rect(368, 300, 14, 46, CARD, 7)

# 电池：外框 + 正极 + 三格电
bx, by, bw, bh = 500, 280, 300, 160
ring(bx, by, bw, bh, TEXT, 12, 28)
rect(bx + bw, by + 52, 22, 56, TEXT, 8)
for i in range(3):
    rect(bx + 32 + i * 84, by + 32, 68, bh - 64, GREEN, 12)

# 底部进度条
rect(320, 470, 640, 16, TRACK, 8)
rect(320, 470, int(640 * 0.77), 16, GREEN, 8)

raw = bytearray()
stride = W * 3
for y in range(H):
    raw.append(0)
    raw += px[y * stride:(y + 1) * stride]


def chunk(tag, data):
    body = tag + data
    return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body) & 0xFFFFFFFF)


png = (b"\x89PNG\r\n\x1a\n"
       + chunk(b"IHDR", struct.pack(">IIBBBBB", W, H, 8, 2, 0, 0, 0))
       + chunk(b"IDAT", zlib.compress(bytes(raw), 9))
       + chunk(b"IEND", b""))

out = sys.argv[1] if len(sys.argv) > 1 else "cover.png"
with open(out, "wb") as fh:
    fh.write(png)
print("wrote", out, len(png), "bytes")
