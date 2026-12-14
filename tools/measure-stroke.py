"""Misst die typische Strichbreite in Bildern (für den Vergleich mit dem Original).
Aufruf: python3 tools/measure-stroke.py original.jpg bild.png
Benötigt: Python 3 und Pillow (pip install pillow).
Ausgabe: Strichbreite relativ zur Textbreite (‰). Ist sie im Bild größer als im Original,
--pen bei render-png.mjs verkleinern (Verhältnis ungefähr proportional)."""
import sys, statistics as st
from PIL import Image
def measure(path, thr=110):
    im = Image.open(path).convert('L'); w, h = im.size; px = im.load()
    ink = [[px[x, y] < thr for x in range(w)] for y in range(h)]
    runs = []
    for y in range(h):
        r = 0
        for x in range(w):
            if ink[y][x]: r += 1
            elif r: runs.append(r); r = 0
    vr = []
    for x in range(w):
        r = 0
        for y in range(h):
            if ink[y][x]: r += 1
            elif r: vr.append(r); r = 0
    cols = [x for x in range(w) if any(ink[y][x] for y in range(h))]
    # kürzere Lauflängen = Querschnitt durch einen Strich
    short = [r for r in runs + vr if r <= 12]
    sw = st.mean(sorted(short)[: int(len(short) * 0.6)])
    return sw, st.median(runs), st.median(vr), cols[-1] - cols[0]
for p in sys.argv[1:]:
    sw, mh, mv, tw = measure(p)
    print(f'{p.split("/")[-1]}: Strichbreite ~{sw:.2f}px (h {mh}, v {mv}) | Textbreite {tw}px | Verhältnis {sw/tw*1000:.3f}‰')
