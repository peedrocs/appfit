"""Gera os ícones PNG do app (sem dependências). Uso: python tools/make_icons.py"""
import os
import struct
import zlib

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'icons')

BG_TOP = (255, 122, 69)
BG_BOTTOM = (232, 74, 30)
WHITE = (255, 255, 255)


def png(path, w, h, pixels):
    raw = b''.join(b'\x00' + bytes(pixels[y * w * 3:(y + 1) * w * 3]) for y in range(h))

    def chunk(tag, data):
        c = tag + data
        return struct.pack('>I', len(data)) + c + struct.pack('>I', zlib.crc32(c) & 0xFFFFFFFF)

    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n')
        f.write(chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)))
        f.write(chunk(b'IDAT', zlib.compress(raw, 9)))
        f.write(chunk(b'IEND', b''))


def rounded_rect(px, py, x0, y0, x1, y1, r):
    if px < x0 or px > x1 or py < y0 or py > y1:
        return False
    cx = min(max(px, x0 + r), x1 - r)
    cy = min(max(py, y0 + r), y1 - r)
    return (px - cx) ** 2 + (py - cy) ** 2 <= r * r


def make(size, name):
    # Haltere branco sobre fundo laranja em degradê (coordenadas numa grade de 100).
    shapes = [
        (14, 34, 24, 66, 3),   # anilha esquerda externa
        (25, 28, 35, 72, 3),   # anilha esquerda interna
        (65, 28, 75, 72, 3),   # anilha direita interna
        (76, 34, 86, 66, 3),   # anilha direita externa
        (34, 46, 66, 54, 2),   # barra
    ]
    ss = 3  # supersampling para bordas suaves
    pixels = []
    for y in range(size):
        t = y / (size - 1)
        bg = tuple(round(BG_TOP[i] + (BG_BOTTOM[i] - BG_TOP[i]) * t) for i in range(3))
        for x in range(size):
            hits = 0
            for sy in range(ss):
                for sx in range(ss):
                    u = (x + (sx + 0.5) / ss) / size * 100
                    v = (y + (sy + 0.5) / ss) / size * 100
                    if any(rounded_rect(u, v, *s) for s in shapes):
                        hits += 1
            a = hits / (ss * ss)
            pixels.extend(round(bg[i] * (1 - a) + WHITE[i] * a) for i in range(3))
    png(os.path.join(OUT, name), size, size, pixels)
    print('ok', name)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    make(180, 'apple-touch-icon.png')
    make(192, 'icon-192.png')
    make(512, 'icon-512.png')
