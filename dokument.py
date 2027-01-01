# -*- coding: utf-8 -*-
"""PDF i plik PowerPoint (dla Canvy) z regulaminu, harmonogramu i organizera.

Panel przysyła gotowe strony z js/slajdy.js (opis elementów na górze tamtego pliku) i obrazy przycięte w przeglądarce:
{"tytul", "strony": [{"tlo", "el": [...]}], "obrazy": {id: "data:image/...;base64,..."}}.
Ten sam układ rysuje podgląd w js/dokument.js. Krojem w pliku dla Canvy jest Montserrat, który Canva ma u siebie;
w PDF jest nim tylko wtedy, gdy w folderze fonty/ leżą pliki Montserrat, inaczej zostaje Arial.
"""

from __future__ import annotations

import base64
import html
import io
import math
import os

from ai import BladAI

FONTY = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fonty")


def _wymiary(dane: dict) -> tuple:
    """Slajd 16:9, kartka A4 w pionie (js/a4.js) albo plakat 4:5 (js/plakat.js)."""
    return {595: (595, 842), 1080: (1080, 1350)}.get((dane or {}).get("w"), (1440, 810))


def _strony(dane: dict) -> tuple:
    strony = [s for s in (dane or {}).get("strony") or [] if isinstance(s, dict)][:200]
    if not strony:
        raise BladAI("Nie ma jeszcze nic do pobrania.")
    obrazy = {}
    for k, v in (dane.get("obrazy") or {}).items():
        if str(v).startswith(("data:image/png;base64,", "data:image/jpeg;base64,")):
            obrazy[k] = base64.b64decode(v.split(",", 1)[1])
    return strony, obrazy


def _kolor(k, domyslny="#000000") -> str:
    k = str(k or "")
    return k if len(k) == 7 and k[0] == "#" and all(c in "0123456789abcdefABCDEF" for c in k[1:]) else domyslny


# ---------- PDF ----------

def _kroje(bez_mont=False) -> dict:
    """{(gruby, pochyły): nazwa kroju w reportlab}"""
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont

    import kroje
    zwykly, gruby = kroje.kroje_pdf()
    pliki = {"DokZK": kroje._krój().replace("Arial.ttf", "Arial Italic.ttf").replace("arial.ttf", "ariali.ttf").replace("DejaVuSans.ttf", "DejaVuSans-Oblique.ttf"),
             "DokGK": kroje._krój().replace("Arial.ttf", "Arial Bold Italic.ttf").replace("arial.ttf", "arialbi.ttf").replace("DejaVuSans.ttf", "DejaVuSans-BoldOblique.ttf"),
             "DokAnton": os.path.join(FONTY, "anton.ttf")}
    for nazwa, plik in pliki.items():
        if nazwa not in pdfmetrics.getRegisteredFontNames() and os.path.exists(plik):
            pdfmetrics.registerFont(TTFont(nazwa, plik))
    jest = pdfmetrics.getRegisteredFontNames()
    w = {(False, False): zwykly, (True, False): gruby, (False, True): "DokZK" if "DokZK" in jest else zwykly, (True, True): "DokGK" if "DokGK" in jest else gruby}
    for k, plik in (((False, False), "Regular"), ((True, False), "Bold"), ((False, True), "Italic"), ((True, True), "BoldItalic")):
        p = os.path.join(FONTY, "Montserrat-" + plik + ".ttf")
        if os.path.exists(p) and not bez_mont:
            if "Mont" + plik not in jest:
                pdfmetrics.registerFont(TTFont("Mont" + plik, p))
            w[k] = "Mont" + plik
    return w


def pdf(dane: dict) -> bytes:
    from reportlab.lib.colors import HexColor
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.utils import ImageReader
    from reportlab.pdfgen import canvas
    from reportlab.platypus import Paragraph

    strony, obrazy = _strony(dane)
    W, H = _wymiary(dane)
    kroje = _kroje(dane.get("kroj") == "Arial")
    czyt = {k: ImageReader(io.BytesIO(v)) for k, v in obrazy.items()}
    bufor = io.BytesIO()
    c = canvas.Canvas(bufor, pagesize=(W, H), pageCompression=1)
    c.setTitle(str(dane.get("tytul") or ""))
    WYR = {"l": 0, "c": 1, "r": 2}

    def akapit(fragmenty, roz, inter, k, wyr):
        zn = []
        for f in fragmenty:
            zn.append('<font name="%s" color="%s">%s</font>' % (kroje[(bool(f.get("g")), bool(f.get("kur")))], _kolor(f.get("k"), k), html.escape(str(f.get("s") or "")).replace("\n", "<br/>")))
        return Paragraph("".join(zn), ParagraphStyle("a", fontName=kroje[(False, False)], fontSize=roz, leading=roz * inter, alignment=WYR.get(wyr, 0), splitLongWords=1))

    def prostokat(x, y, w, h, k, krycie=1, r=0):
        c.setFillColor(HexColor(_kolor(k)))
        c.setFillAlpha(krycie)
        c.roundRect(x, H - y - h, w, h, min(r, w / 2, h / 2), stroke=0, fill=1) if r else c.rect(x, H - y - h, w, h, stroke=0, fill=1)
        c.setFillAlpha(1)

    def haslo(e):
        """Anton pochylony, każdy akapit w osobnym wierszu."""
        roz, k = e["roz"], _kolor(e.get("k"), "#FFFFFF")
        linie = ["".join(f.get("s") or "" for f in a["f"]) for a in e["ak"]]
        wiersz = roz * (e.get("inter") or 1.2)
        # środek bloku względem środka pola: "g" przy górze, "d" przy dole, inaczej pośrodku (y rośnie w górę)
        luz = (e["h"] - wiersz * len(linie)) / 2 if len(linie) > 1 else 0
        gora = {"g": luz, "d": -luz}.get(e.get("pion") or "g", 0) + wiersz * (len(linie) - 1) / 2
        c.saveState()
        c.translate(e["x"] + e["w"] / 2, H - e["y"] - e["h"] / 2)
        c.rotate(-(e.get("obrot") or 0))
        for i, s in enumerate(linie):
            szer = c.stringWidth(s, "DokAnton", roz)
            x = {"c": -szer / 2, "r": e["w"] / 2 - szer}.get(e.get("wyr"), -e["w"] / 2)
            for dx, kol, a in (((roz * .05, "#000000", .55),) if e.get("cien") else ()) + ((0, k, 1),):
                c.saveState()
                c.setFillColor(HexColor(kol))
                c.setFillAlpha(a)
                c.transform(1, 0, math.tan(math.radians(12)), 1, x + dx, gora - i * wiersz - roz * .36 - dx)
                c.setFont("DokAnton", roz)
                c.drawString(0, 0, s)
                c.restoreState()
        c.restoreState()

    for s in strony:
        prostokat(0, 0, W, H, s.get("tlo"))
        for e in s.get("el") or []:
            t = e.get("t")
            if t == "p":
                prostokat(e["x"], e["y"], e["w"], e["h"], e.get("k"), e.get("a") or 1, e.get("r") or 0)
            elif t == "w":
                p = c.beginPath()
                for i, (x, y) in enumerate(e["pkt"]):
                    (p.lineTo if i else p.moveTo)(x, H - y)
                p.close()
                c.setFillColor(HexColor(_kolor(e.get("k"))))
                c.drawPath(p, stroke=0, fill=1)
            elif t == "o" and e.get("src") in czyt:
                c.drawImage(czyt[e["src"]], e["x"], H - e["y"] - e["h"], e["w"], e["h"], mask="auto")
            elif t == "t" and e.get("kroj") == "A":
                haslo(e)
            elif t == "t":
                czesci = [(akapit(a["f"], e["roz"], e["inter"], _kolor(e.get("k"), "#FFFFFF"), e.get("wyr")), (a.get("od") or 0) * e["roz"] if i else 0) for i, a in enumerate(e["ak"])]
                wys = [(p, od, p.wrap(e["w"], 9999)[1]) for p, od in czesci]
                razem = sum(od + h for _, od, h in wys)
                y = e["y"] + {"s": (e["h"] - razem) / 2, "d": e["h"] - razem}.get(e.get("pion"), 0)
                for p, od, h in wys:
                    y += od
                    p.drawOn(c, e["x"], H - y - h)
                    y += h
            elif t == "b":
                y = e["y"]
                for wiersz, h in zip(e["kom"], e["rz"]):
                    x, i = e["x"], 0
                    for k in wiersz:
                        ile = int(k.get("span") or 1)
                        w = sum(e["kol"][i:i + ile])
                        i += ile
                        if k.get("tlo"):
                            prostokat(x, y, w, h, k["tlo"])
                        c.setStrokeColor(HexColor(_kolor(e.get("linia"))))
                        c.setLineWidth(float(e.get("lw") or 1.4))
                        c.rect(x, H - y - h, w, h, stroke=1, fill=0)
                        if k.get("s"):
                            p = akapit([{"s": k["s"], "g": k.get("g"), "kur": k.get("kur")}], e["roz"], 1.25, _kolor(k.get("k")), "c")
                            ph = p.wrap(w - 12, 9999)[1]
                            p.drawOn(c, x + 6, H - y - (h + ph) / 2)
                        x += w
                    y += h
        c.showPage()
    c.save()
    return bufor.getvalue()


# ---------- PowerPoint dla Canvy ----------

def pptx(dane: dict) -> bytes:
    try:
        from pptx import Presentation
    except ImportError:
        raise BladAI("Plik dla Canvy wymaga biblioteki python-pptx: python3 -m pip install python-pptx")
    from pptx.dml.color import RGBColor
    from pptx.enum.shapes import MSO_SHAPE
    from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
    from pptx.oxml.ns import qn
    from pptx.util import Emu, Pt

    strony, obrazy = _strony(dane)
    W, H = _wymiary(dane)
    kroj = "Arial" if dane.get("kroj") == "Arial" else "Montserrat"
    P = lambda v: Emu(int(round(float(v) * 12700)))
    kol = lambda k, d="#000000": RGBColor.from_string(_kolor(k, d)[1:].upper())
    WYR = {"c": PP_ALIGN.CENTER, "r": PP_ALIGN.RIGHT}
    prez = Presentation()
    prez.slide_width, prez.slide_height = P(W), P(H)
    prez.core_properties.title = str(dane.get("tytul") or "")

    def przezrocz(ksztalt, krycie):
        srgb = ksztalt.fill._xPr.find(qn("a:solidFill")).find(qn("a:srgbClr"))
        srgb.append(srgb.makeelement(qn("a:alpha"), {"val": str(int(krycie * 100000))}))

    def wpisz(akapit, fragmenty, roz, k, kroj):
        for f in fragmenty:
            r = akapit.add_run()
            r.text = str(f.get("s") or "")
            r.font.size, r.font.name = Pt(round(roz * 2) / 2), kroj
            r.font.bold, r.font.italic = bool(f.get("g")), bool(f.get("kur"))
            r.font.color.rgb = kol(f.get("k"), k)

    def ramka(tf, pion):
        tf.word_wrap = True
        tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
        tf.vertical_anchor = {"s": MSO_ANCHOR.MIDDLE, "d": MSO_ANCHOR.BOTTOM}.get(pion, MSO_ANCHOR.TOP)

    for s in strony:
        sl = prez.slides.add_slide(prez.slide_layouts[6])
        sl.background.fill.solid()
        sl.background.fill.fore_color.rgb = kol(s.get("tlo"))
        for e in s.get("el") or []:
            t = e.get("t")
            if t in ("p", "w"):
                if t == "w":
                    fb = sl.shapes.build_freeform(P(e["pkt"][0][0]), P(e["pkt"][0][1]))
                    fb.add_line_segments([(P(x), P(y)) for x, y in e["pkt"][1:]], close=True)
                    q = fb.convert_to_shape()
                else:
                    r = min(e.get("r") or 0, e["w"] / 2, e["h"] / 2)
                    owal = r and abs(e["w"] - e["h"]) < 1 and r >= e["w"] / 2 - 1
                    q = sl.shapes.add_shape(MSO_SHAPE.OVAL if owal else MSO_SHAPE.ROUNDED_RECTANGLE if r else MSO_SHAPE.RECTANGLE, P(e["x"]), P(e["y"]), P(e["w"]), P(e["h"]))
                    if r and not owal:
                        q.adjustments[0] = r / min(e["w"], e["h"])
                q.fill.solid()
                q.fill.fore_color.rgb = kol(e.get("k"))
                q.line.fill.background()
                q.shadow.inherit = False
                if e.get("a"):
                    przezrocz(q, e["a"])
            elif t == "o" and e.get("src") in obrazy:
                sl.shapes.add_picture(io.BytesIO(obrazy[e["src"]]), P(e["x"]), P(e["y"]), P(e["w"]), P(e["h"]))
            elif t == "t":
                anton = e.get("kroj") == "A"
                for dx, k in (((e["roz"] * .05, "#000000"),) if e.get("cien") else ()) + ((0, None),):
                    q = sl.shapes.add_textbox(P(e["x"] + dx), P(e["y"] + dx), P(e["w"]), P(e["h"]))
                    q.rotation = e.get("obrot") or 0
                    ramka(q.text_frame, e.get("pion"))
                    for i, a in enumerate(e["ak"]):
                        ak = q.text_frame.paragraphs[0] if not i else q.text_frame.add_paragraph()
                        ak.alignment = WYR.get(e.get("wyr"), PP_ALIGN.LEFT)
                        ak.line_spacing = (round(e["inter"] / 1.505, 2) if e.get("scisle") else 1.0) if anton else round(e["inter"] / 1.22, 2)   # naturalny wiersz Montserrat to 1,22 wysokości pisma
                        if i and a.get("od"):
                            ak.space_before = Pt(round(a["od"] * e["roz"], 1))
                        wpisz(ak, [dict(f, kur=True, k=k or f.get("k")) for f in a["f"]] if anton else a["f"], e["roz"], _kolor(e.get("k"), "#FFFFFF"), "Anton" if anton else kroj)
            elif t == "b":
                g = sl.shapes.add_table(len(e["kom"]), len(e["kol"]), P(e["x"]), P(e["y"]), P(sum(e["kol"])), P(sum(e["rz"])))
                tab = g.table
                tab.first_row = tab.horz_banding = False
                for i, w in enumerate(e["kol"]):
                    tab.columns[i].width = P(w)
                for j, (wiersz, h) in enumerate(zip(e["kom"], e["rz"])):
                    tab.rows[j].height = P(h)
                    i = 0
                    for k in wiersz:
                        ile = int(k.get("span") or 1)
                        kom = tab.cell(j, i)
                        if ile > 1:
                            kom.merge(tab.cell(j, i + ile - 1))
                        i += ile
                        kom.margin_left = kom.margin_right = P(6)
                        kom.margin_top = kom.margin_bottom = 0
                        kom.vertical_anchor = MSO_ANCHOR.MIDDLE
                        ak = kom.text_frame.paragraphs[0]
                        ak.alignment = PP_ALIGN.CENTER
                        wpisz(ak, [k] if k.get("s") else [{"s": " "}], e["roz"], _kolor(k.get("k")), kroj)
                        pr = kom._tc.get_or_add_tcPr()
                        for bok in ("a:lnL", "a:lnR", "a:lnT", "a:lnB"):
                            ln = pr.makeelement(qn(bok), {"w": str(int((e.get("lw") or 1.25) * 12700)), "cap": "flat", "cmpd": "sng", "algn": "ctr"})
                            wyp = ln.makeelement(qn("a:solidFill"), {})
                            wyp.append(wyp.makeelement(qn("a:srgbClr"), {"val": _kolor(e.get("linia"))[1:].upper()}))
                            ln.append(wyp)
                            pr.append(ln)
                        if k.get("tlo"):
                            kom.fill.solid()
                            kom.fill.fore_color.rgb = kol(k["tlo"])
                        else:
                            kom.fill.background()
    bufor = io.BytesIO()
    prez.save(bufor)
    return bufor.getvalue()


# ---------- kod QR do strony z wynikami ----------

def qr(tekst: str) -> bytes:
    """Kod QR jako SVG, liczony na tym komputerze."""
    from reportlab.graphics.barcode import qr as q
    tekst = str(tekst or "")[:300]
    if not tekst:
        raise BladAI("Brak adresu.")
    k = q.QrCodeWidget(tekst, barLevel="M").qr
    k.make()
    n = k.getModuleCount()
    pola = "".join("M%d %dh1v1h-1z" % (x, y) for y in range(n) for x in range(n) if k.isDark(y, x))
    return ('<svg xmlns="http://www.w3.org/2000/svg" width="620" height="620" viewBox="0 0 %d %d" shape-rendering="crispEdges"><path d="%s"/></svg>' % (n, n, pola)).encode()
