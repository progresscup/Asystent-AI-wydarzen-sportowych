"""Ikony i tło DMG ze znaku z księgi PROGRESS CUP: ../.venv/bin/python ikony/rysuj.py (w folderze instalatory)."""
import os
import shutil
import subprocess

import pypdfium2 as p
from PIL import Image, ImageDraw

os.chdir(os.path.dirname(os.path.abspath(__file__)))
d = p.PdfDocument("../../../PROGRESS CUP/Logotypy/Księga_PC.pdf")
im = d[2].render(scale=3).to_pil().convert("L")
W, H = im.size
z = im.crop((int(W * .3), int(H * .08), int(W * .7), int(H * .6)))
z = z.crop(z.point(lambda v: 255 if v > 60 else 0).getbbox())
m = z.getextrema()[1]
z = z.point(lambda v: min(255, int(v * 255 / m)))
S = 1024
s = Image.new("RGBA", (S, S), (0, 0, 0, 0))
k = Image.new("L", (S * 2, S * 2), 0)
ImageDraw.Draw(k).rounded_rectangle((200, 200, 1848, 1848), 370, fill=255)
s.paste((17, 17, 17, 255), (0, 0), k.resize((S, S), Image.LANCZOS))
w = 590
h = round(z.height * w / z.width)
z = z.resize((w, h), Image.LANCZOS)
s.paste((212, 179, 107, 255), ((S - w) // 2 - 14, (S - h) // 2), z)
b = s.crop((90, 90, 934, 934))              # Windows i Linux bez marginesu z Maca
b.resize((512, 512), Image.LANCZOS).save("ikona.png")
b.resize((256, 256), Image.LANCZOS).save("ikona.ico", sizes=[(n, n) for n in (16, 24, 32, 48, 64, 128, 256)])
os.makedirs("ikona.iconset")
for n in (16, 32, 128, 256, 512):
    s.resize((n, n), Image.LANCZOS).save("ikona.iconset/icon_%dx%d.png" % (n, n))
    s.resize((2 * n, 2 * n), Image.LANCZOS).save("ikona.iconset/icon_%dx%d@2x.png" % (n, n))
subprocess.run(["iconutil", "-c", "icns", "ikona.iconset", "-o", "ikona.icns"], check=True)
shutil.rmtree("ikona.iconset")
t = Image.new("RGB", (1280, 800), "white")
g = ImageDraw.Draw(t)
g.rectangle((0, 784, 1280, 800), fill=(212, 179, 107))
g.line((560, 380, 712, 380), fill=(17, 17, 17), width=10)
g.polygon([(700, 350), (750, 380), (700, 410)], fill=(17, 17, 17))
t.save("tlo-dmg@2x.png", dpi=(144, 144))
t.resize((640, 400), Image.LANCZOS).save("tlo-dmg.png", dpi=(72, 72))
