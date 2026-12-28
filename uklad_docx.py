# -*- coding: utf-8 -*-
"""Układ dokumentu Worda: tabele, wyrównanie, wcięcia, punktory, kroje, obrazy i podział na strony.

Treść akapitów (z miejscami na wpis) przychodzi z pismo.py jako gotowy kawałek na akapit. Ten plik mówi tylko, gdzie i jak
akapit stoi, i składa z tego podgląd (`strony_html`) albo elementy PDF (`elementy_pdf`). Wymiary są w punktach.
"""

from __future__ import annotations

import base64
import html
import io
import re

from docx.oxml.ns import qn

EMU = 12700.0
WCIECIE = 35.4       # tabulator Worda, 1,25 cm: od niego zaczyna się akapit we wpisie
ODSTEP = 9.0         # przerwa przed kolejnym punktem formularza
NOWY, WCIETY = "\x1e", "\x1f"      # w treści akapitu: początek nowego akapitu i znak, że zaczyna się wcięciem
ENTERY = 10          # tyle pustych akapitów pod rząd to strona „przewinięta” enterami
TYLKO_KROPKI = re.compile(r"[\s\xa0._…]{20,}")
PUNKTORY = {"\uf0b7": "•", "\uf02d": "–", "\uf0a7": "▪", "\uf0d8": "➢", "\uf0fc": "✓", "\uf0a8": "☐", "o": "◦"}
WYROWNANIE = {"center": "center", "right": "right", "end": "right", "both": "justify", "distribute": "justify"}


def _w(el, atrybut="val"):
    return el.get(qn("w:" + atrybut)) if el is not None else None


def _liczba(v, dziel=20.0):
    try:
        return float(v) / dziel
    except (TypeError, ValueError):
        return None


class Uklad:
    def __init__(self, d, akapity: list):
        """akapity: [akapit python-docx] w tej samej kolejności, w jakiej pismo.py nadaje im numery p1, p2…"""
        self.d, self.akapity = d, akapity
        self.nr = {a._p: "p%d" % (i + 1) for i, a in enumerate(akapity)}
        self.style = {_w(s, "styleId"): s for s in d.styles.element.iter(qn("w:style"))}
        dom = d.styles.element.find(qn("w:docDefaults"))
        self.dom_r = dom.find(".//" + qn("w:rPr")) if dom is not None else None
        self.dom_p = dom.find(".//" + qn("w:pPr")) if dom is not None else None
        self.normalny = next((k for k, s in self.style.items() if _w(s, "default") == "1" and _w(s, "type") == "paragraph"), None)
        self.liczniki, self.poziomy = {}, self._numeracja()
        s = d.sections[0]
        pt = lambda v, inaczej: v.pt if v is not None else inaczej
        self.szer, self.wys = pt(s.page_width, 595.3), pt(s.page_height, 841.9)
        self.marg = [max(18.0, pt(m, 56.7)) for m in (s.top_margin, s.right_margin, s.bottom_margin, s.left_margin)]
        self.tresc = self.szer - self.marg[1] - self.marg[3]
        self.kroj = self._kroj()

    # ---------- style

    def _lancuch(self, p, jaki: str) -> list:
        """Ustawienia od najbliższych: akapit, jego styl, style nadrzędne, domyślne dokumentu."""
        ppr = p.find(qn("w:pPr"))
        w = [ppr] if ppr is not None and jaki == "pPr" else []
        nr = _w(ppr.find(qn("w:pStyle"))) if ppr is not None and ppr.find(qn("w:pStyle")) is not None else self.normalny
        byly = set()
        while nr in self.style and nr not in byly:
            byly.add(nr)
            s = self.style[nr]
            if s.find(qn("w:" + jaki)) is not None:
                w.append(s.find(qn("w:" + jaki)))
            nr = _w(s.find(qn("w:basedOn")))
        return w + [x for x in (self.dom_p if jaki == "pPr" else self.dom_r,) if x is not None]

    @staticmethod
    def _z(lancuch: list, znacznik: str, atrybut: str = "val"):
        for x in lancuch:
            el = x.find(qn("w:" + znacznik))
            if el is not None:
                v = _w(el, atrybut)
                if v is not None or atrybut == "val":
                    return "1" if v is None else v
        return None

    def _kroj(self) -> str:
        ile = {}
        for p in self.akapity:
            baza = self._lancuch(p._p, "rPr")
            for r in p.runs:
                if r.text.strip():
                    n = self._z(([r._r.rPr] if r._r.rPr is not None else []) + baza, "rFonts", "ascii") or ""
                    ile[n] = ile.get(n, 0) + len(r.text)
        n = max(ile, key=ile.get) if ile else ""
        return re.sub(r"[^\w .-]", "", n) or "Times New Roman"

    def format(self, p) -> dict:
        """Kawałki akapitu: [(od, do, gruby, kursywa, podkreślony, rozmiar)] i rozmiar całego akapitu."""
        baza, kawalki, od = self._lancuch(p._p, "rPr"), [], 0
        tak = lambda v: v not in (None, "0", "false", "none")
        for r in p.runs:
            l = ([r._r.rPr] if r._r.rPr is not None else []) + baza
            do = od + len(r.text)
            if do > od:
                kawalki.append((od, do, tak(self._z(l, "b")), tak(self._z(l, "i")), tak(self._z(l, "u")), _liczba(self._z(l, "sz"), 2) or 10.0))
            od = do
        znak = p._p.find(qn("w:pPr") + "/" + qn("w:rPr"))
        rozm = max([k[5] for k in kawalki] or [_liczba(self._z(([znak] if znak is not None else []) + baza, "sz"), 2) or 10.0])
        return {"kawalki": kawalki, "rozmiar": rozm}

    # ---------- punktory i numery

    def _numeracja(self) -> dict:
        try:
            el = self.d.part.numbering_part.element
        except (KeyError, NotImplementedError, AttributeError):
            return {}
        wzory = {_w(a, "abstractNumId"): {int(_w(l, "ilvl")): l for l in a.findall(qn("w:lvl"))} for a in el.findall(qn("w:abstractNum"))}
        return {_w(n, "numId"): wzory.get(_w(n.find(qn("w:abstractNumId"))), {}) for n in el.findall(qn("w:num"))}

    def _punktor(self, lancuch: list) -> tuple:
        num = next((x.find(qn("w:numPr")) for x in lancuch if x.find(qn("w:numPr")) is not None), None)
        if num is None:
            return "", None
        nr, poziom = _w(num.find(qn("w:numId"))), int(_w(num.find(qn("w:ilvl"))) or 0)
        lvl = self.poziomy.get(nr, {}).get(poziom)
        if lvl is None:
            return "", None
        stan = self.liczniki.setdefault(nr, {})
        stan[poziom] = stan.get(poziom, int(_w(lvl.find(qn("w:start"))) or 1) - 1) + 1
        for k in [k for k in stan if k > poziom]:
            del stan[k]
        rodzaj, wzor = _w(lvl.find(qn("w:numFmt"))) or "decimal", _w(lvl.find(qn("w:lvlText"))) or ""
        if rodzaj == "bullet":
            znak = PUNKTORY.get(wzor, wzor)
            return ("•" if znak and "\ue000" <= znak[0] <= "\uf8ff" else znak), lvl.find(qn("w:pPr"))

        def liczba(m):
            i = int(m.group(1)) - 1
            r = _w(self.poziomy[nr][i].find(qn("w:numFmt"))) if i in self.poziomy[nr] else "decimal"
            n = stan.get(i, 1)
            if r in ("lowerLetter", "upperLetter"):
                z = chr(97 + (n - 1) % 26) * ((n - 1) // 26 + 1)
                return z if r == "lowerLetter" else z.upper()
            if r in ("lowerRoman", "upperRoman"):
                z = ""
                for w, s in ((100, "c"), (90, "xc"), (50, "l"), (40, "xl"), (10, "x"), (9, "ix"), (5, "v"), (4, "iv"), (1, "i")):
                    while n >= w:
                        z, n = z + s, n - w
                return z if r == "lowerRoman" else z.upper()
            return str(n)
        return re.sub(r"%(\d)", liczba, wzor), lvl.find(qn("w:pPr"))

    # ---------- obrazy i pola tekstowe

    def _obrazy(self, p) -> list:
        w = []
        for ramka in list(p.iter(qn("wp:inline"))) + list(p.iter(qn("wp:anchor"))):
            blip, ext = ramka.find(".//" + qn("a:blip")), ramka.find(qn("wp:extent"))
            if blip is None or ext is None:
                continue
            czesc = self.d.part.related_parts.get(blip.get(qn("r:embed")))
            typ = getattr(czesc, "content_type", "")
            if typ in ("image/png", "image/jpeg", "image/gif"):
                w.append({"typ": typ, "dane": czesc.blob, "w": int(ext.get("cx")) / EMU, "h": int(ext.get("cy")) / EMU})
        return w

    def _pola_tekstowe(self, p) -> list:
        """Ramka z tekstem stojąca obok akapitu, np. „Załącznik nr 2 do Zarządzenia” w rogu strony."""
        w = []
        for ramka in p.iter(qn("wp:anchor"), qn("wp:inline")):
            t = ramka.find(".//" + qn("w:txbxContent"))
            if t is None:
                continue
            x = ramka.find(qn("wp:positionH") + "/" + qn("wp:posOffset"))
            linie = ["".join(z.text or "" for z in a.iter(qn("w:t"))) for a in t.findall(qn("w:p"))]
            while linie and not linie[-1].strip():
                linie.pop()
            r = next((_liczba(_w(z), 2) for z in t.iter(qn("w:sz"))), 10.0)
            if linie:
                w.append({"x": min(max(0.0, int(x.text) / EMU if x is not None else 0.0), self.tresc * 0.75), "linie": linie, "rozmiar": r})
        return w

    # ---------- bloki

    @staticmethod
    def _lamie(el, zapamietane: bool) -> bool:
        """Czy zaczyna się tu nowa strona: podział wstawiony ręcznie albo (zapamietane) ten, który Word zapisał ostatnio."""
        return (zapamietane and el.find(".//" + qn("w:lastRenderedPageBreak")) is not None) or el.find(".//" + qn("w:pageBreakBefore")) is not None or \
            any(_w(b, "type") == "page" for b in el.iter(qn("w:br")))

    def _akapit(self, a) -> dict:
        l = self._lancuch(a._p, "pPr")
        znak, zPoziomu = self._punktor(l)
        wciecia = [l[0]] if l and a._p.find(qn("w:pPr")) is l[0] else []
        wciecia += ([zPoziomu] if zPoziomu is not None else []) + l
        lewy = _liczba(self._z(wciecia, "ind", "left") or self._z(wciecia, "ind", "start")) or 0.0
        wisi, pierwszy = _liczba(self._z(wciecia, "ind", "hanging")), _liczba(self._z(wciecia, "ind", "firstLine"))
        linia = _liczba(self._z(l, "spacing", "line"), 240.0) if self._z(l, "spacing", "lineRule") in (None, "auto") else None
        return dict(self.format(a), rodzaj="akapit", id=self.nr[a._p], align=WYROWNANIE.get(self._z(l, "jc") or "", "left"), lewy=lewy,
                    pierwszy=-wisi if wisi else (pierwszy or 0.0), punktor=znak, przed=_liczba(self._z(l, "spacing", "before")) or 0.0,
                    po=_liczba(self._z(l, "spacing", "after")) or 0.0, linia=min(2.0, max(1.0, linia or 1.0)) * 1.15,
                    obrazy=self._obrazy(a._p), ramki=self._pola_tekstowe(a._p))

    def _tabela(self, tab) -> dict:
        siatka = [_liczba(_w(g, "w")) or 0.0 for g in tab._tbl.tblGrid.findall(qn("w:gridCol"))]
        suma = sum(siatka) or 1.0
        siatka = [g * min(1.0, self.tresc / suma) for g in siatka]
        wiersze = [list(r.cells) for r in tab.rows]
        ramka = tab._tbl.tblPr.find(qn("w:tblBorders"))
        styl = self.style.get(_w(tab._tbl.tblPr.find(qn("w:tblStyle"))))
        if ramka is None and styl is not None:
            ramka = styl.find(".//" + qn("w:tblBorders"))
        linie = ramka is not None and any(_w(x) not in (None, "nil", "none") for x in ramka)
        byly, w = set(), []
        for y, wiersz in enumerate(wiersze):
            rzad = []
            for x, kom in enumerate(wiersz):
                if kom._tc in byly:
                    continue
                byly.add(kom._tc)
                kol = sum(1 for k in wiersz[x:] if k._tc is kom._tc)
                rz = sum(1 for z in wiersze[y:] if x < len(z) and z[x]._tc is kom._tc)
                srodek = kom._tc.tcPr is not None and _w(kom._tc.tcPr.find(qn("w:vAlign"))) == "center"
                rzad.append({"x": x, "y": y, "kol": kol, "wier": rz, "srodek": srodek, "bloki": [self._akapit(p) for p in kom.paragraphs]})
            w.append(rzad)
        return {"rodzaj": "tabela", "siatka": siatka, "linie": linie, "wiersze": w}

    def strony(self, puste) -> list:
        """[[blok]] strona po stronie. puste(id) mówi, że akapit nie ma ani tekstu, ani miejsca na wpis."""
        import docx
        po_el, bloki, z_rzedu, entery = {a._p: a for a in self.akapity}, [], 0, False
        for el in self.d.element.body.iterchildren():     # strony „przewijane” enterami: wtedy zapamiętane podziały tylko przeszkadzają
            z_rzedu = z_rzedu + 1 if el in po_el and puste(self.nr[el]) else 0
            entery = entery or z_rzedu >= ENTERY
        for el in self.d.element.body.iterchildren():
            if el.tag == qn("w:p"):
                bloki.append((self._akapit(po_el[el]), self._lamie(el, not entery)))
            elif el.tag == qn("w:tbl"):
                bloki.append((self._tabela(docx.table.Table(el, self.d)), self._lamie(el, not entery)))
        pusty = lambda b: b["rodzaj"] == "akapit" and puste(b["id"]) and not b["obrazy"] and not b["ramki"]
        w, luka, zjedz = [[]], [], 0
        for b, lamie in bloki:
            if lamie and w[-1]:
                w.append([])
                luka, zjedz = [], 0
            if pusty(b):
                if zjedz:
                    zjedz -= 1
                else:
                    luka.append(b)
                continue
            if luka and w[-1]:
                if len(luka) >= ENTERY:
                    w.append([])
                else:
                    w[-1] += luka
            luka = []
            w[-1].append(b)
            zjedz = sum(len(r["linie"]) for r in b.get("ramki", []))      # ramka staje w toku tekstu, w miejscu pustych wierszy obok niej
        return [s for s in w if s]


def podziel(t: str) -> list:
    """Treść akapitu -> [(tekst, czy z wcięciem)]: wpis z kilku akapitów rozchodzi się na osobne."""
    return [(x.replace(WCIETY, ""), WCIETY in x) for x in t.split(NOWY)]


def ubierz(uklad_akapitu: dict, tekst: str, pdf: bool):
    """Funkcja (od, do) -> kawałek akapitu z pogrubieniem, kursywą i rozmiarem jak w pliku."""
    def zwykly(t):
        t = html.escape(t)
        if pdf:
            t = re.sub(r"^ | (?= )|(?<=\n) ", "\xa0", t).replace("\n", "<br/>")       # tabulatory zamienia dopiero _tabulatory()
        return t

    def daj(a, b):
        w, od = "", a
        for x, y, gruby, kurs, podkr, rozm in uklad_akapitu["kawalki"]:
            x, y = max(x, a), min(y, b)
            if y <= x:
                continue
            t = zwykly(tekst[x:y])
            if abs(rozm - uklad_akapitu["rozmiar"]) > 0.2:
                t = ('<font size="%.1f">%s</font>' if pdf else '<span style="font-size:calc(%.1f*var(--pt))">%s</span>') % (rozm, t)
            for warunek, z in ((podkr, "u"), (kurs, "i"), (gruby, "b")):
                t = "<%s>%s</%s>" % (z, t, z) if warunek else t
            w, od = w + zwykly(tekst[od:x]) + t, y
        return w + zwykly(tekst[od:b])
    return daj


def strony_html(u: Uklad, strony: list, tresc: dict) -> str:
    pt = lambda v: "calc(%.1f*var(--pt))" % v

    def akapit(b):
        t = tresc.get(b["id"])
        if t is None:
            return ""
        przod = "".join('<span class="dx-ramka" style="margin-left:%s;font-size:%s">%s</span>' % (pt(r["x"]), pt(r["rozmiar"]), "<br>".join(html.escape(x) for x in r["linie"])) for r in b["ramki"])
        przod += "".join('<img alt="" src="data:%s;base64,%s" style="width:%s;height:%s">' % (o["typ"], base64.b64encode(o["dane"]).decode(), pt(o["w"]), pt(o["h"])) for o in b["obrazy"])
        if b["punktor"]:
            t = '<span class="dx-punktor" style="min-width:%s">%s</span>' % (pt(max(0.0, -b["pierwszy"])), html.escape(b["punktor"])) + t
        kropki = ' class="dx-kropki"' if TYLKO_KROPKI.fullmatch(t) else ""
        w = []
        for i, (x, wciety) in enumerate(podziel(t)):
            w.append('<p%s style="text-align:%s;margin:%s 0 %s %s;text-indent:%s;font-size:%s;line-height:%.2f">%s</p>' % (
                kropki, b["align"], pt(b["przed"] if not i else 0.0), pt(b["po"]), pt(b["lewy"]), pt(WCIECIE if wciety else 0.0 if i else b["pierwszy"]), pt(b["rozmiar"]), b["linia"],
                ("" if i else przod) + (x or ("" if przod else "&nbsp;"))))
        return "".join(w)

    def tabela(b):
        suma = sum(b["siatka"]) or 1.0
        return '<table class="%s" style="width:%s"><colgroup>%s</colgroup>%s</table>' % (
            "dx-linie" if b["linie"] else "", pt(suma), "".join('<col style="width:%.1f%%">' % (100 * g / suma) for g in b["siatka"]),
            "".join("<tr>" + "".join('<td colspan="%d" rowspan="%d"%s>%s</td>' % (k["kol"], k["wier"], ' style="vertical-align:middle"' if k["srodek"] else "", "".join(akapit(x) for x in k["bloki"])) for k in r) + "</tr>" for r in b["wiersze"]))
    return "".join('<div class="dx-strona" style="font-family:\'%s\',%s;padding:%s;min-height:%s">%s</div>' % (
        u.kroj, "Times,serif" if "times" in u.kroj.lower() else "Arial,sans-serif", " ".join(pt(m) for m in u.marg), pt(u.wys),
        "".join(tabela(b) if b["rodzaj"] == "tabela" else akapit(b) for b in s)) for s in strony)


def _tabulatory(t: str, kroj: str, rozmiar: float, szer: float) -> str:
    """Tabulatory jako twarde spacje do następnego miejsca co 35,4 pt, jak domyślnie w Wordzie. Gdy wpis wydłużył wiersz ponad stronę, odstęp się skraca."""
    from reportlab.pdfbase.pdfmetrics import stringWidth
    w, x, gruby, rozm, odstepy = [], 0.0, False, rozmiar, []
    for kawalek in re.findall(r"<[^>]+>|\t|[^<\t]+", t):
        if kawalek == "\t":
            cel = (int((x + 2) / 35.4) + 1) * 35.4         # 2 pt zapasu na zaokrąglenie do całych spacji
            ile = max(1, round((cel - x) / stringWidth("\xa0", kroj, rozm)))
            odstepy.append((len(w), ile, stringWidth("\xa0", kroj, rozm)))
            w.append("\xa0" * ile)
            x += ile * odstepy[-1][2]
            continue
        w.append(kawalek)
        if kawalek.startswith("<"):
            r = re.match(r'<font size="([\d.]+)', kawalek)
            gruby = kawalek == "<b>" or (gruby and kawalek != "</b>")
            rozm = float(r[1]) if r else rozmiar if kawalek == "</font>" else rozm
            x = 0.0 if kawalek.startswith("<br") else x
        else:
            x += stringWidth(html.unescape(kawalek), kroj + "-B" if gruby else kroj, rozm)
    for nr, ile, spacja in reversed(odstepy) if "<br" not in t else ():
        if x <= szer - 4:
            break
        zdejmij = min(ile - 1, int((x - szer + 4) / spacja) + 1)
        w[nr], x = w[nr][zdejmij:], x - zdejmij * spacja
    return "".join(w)


def elementy_pdf(u: Uklad, strony: list, tresc: dict, kroj: str, ciasno: float = 1.0) -> list:
    """ciasno: mnożnik odstępu między wierszami, żeby strona urzędu nie rozlała się na dwie przez parę wierszy."""
    from reportlab.lib.colors import black
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.pdfbase.pdfmetrics import stringWidth
    from reportlab.platypus import Image, PageBreak, Paragraph, Spacer, Table, TableStyle
    WYR = {"left": 0, "center": 1, "right": 2, "justify": 4}

    def akapit(b):
        t, w = tresc.get(b["id"]), []
        if t is None:
            return w
        for r in b["ramki"]:
            w.append(Paragraph("<br/>".join(html.escape(x) for x in r["linie"]), ParagraphStyle("r", fontName=kroj, fontSize=r["rozmiar"], leading=r["rozmiar"] * 1.15, leftIndent=r["x"])))
        for o in b["obrazy"]:
            w.append(Image(io.BytesIO(o["dane"]), o["w"], o["h"], hAlign={"center": "CENTER", "right": "RIGHT"}.get(b["align"], "LEFT")))
        r = b["rozmiar"]
        if not re.sub(r"<[^>]+>|\s|\xa0", "", t):
            return w if w else [Spacer(1, r * b["linia"] * ciasno + b["przed"] + b["po"])]
        if TYLKO_KROPKI.fullmatch(t):                      # rubryka zrobiona z kropek ma zostać w jednym wierszu
            while len(t) > 20 and stringWidth(t, kroj, r) > u.tresc - b["lewy"] - 2:
                t = t[:-1]
        for i, (x, wciety) in enumerate(podziel(t)):
            x, punktor = _tabulatory(x, kroj, r, u.tresc - b["lewy"]) if "\t" in x else x, "" if i else b["punktor"]
            s = ParagraphStyle("a", fontName=kroj, fontSize=r, leading=r * b["linia"] * ciasno, alignment=WYR[b["align"]], leftIndent=b["lewy"], spaceBefore=0 if i else b["przed"], spaceAfter=b["po"],
                               firstLineIndent=WCIECIE if wciety else 0 if punktor or i else b["pierwszy"], bulletIndent=max(0.0, b["lewy"] + b["pierwszy"]), bulletFontName=kroj, bulletFontSize=r)
            w.append(Paragraph(x, s, bulletText=punktor or None))
        return w

    def tabela(b):
        ile = len(b["siatka"])
        dane = [["" for _ in range(ile)] for _ in b["wiersze"]]
        styl = [("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 5), ("RIGHTPADDING", (0, 0), (-1, -1), 5), ("TOPPADDING", (0, 0), (-1, -1), 1), ("BOTTOMPADDING", (0, 0), (-1, -1), 2)]
        for r in b["wiersze"]:
            for k in r:
                dane[k["y"]][k["x"]] = [e for x in k["bloki"] for e in akapit(x)]
                do = (min(ile, k["x"] + k["kol"]) - 1, k["y"] + k["wier"] - 1)
                styl.append(("SPAN", (k["x"], k["y"]), do))
                if b["linie"]:
                    styl.append(("BOX", (k["x"], k["y"]), do, 0.5, black))
                if k["srodek"]:
                    styl.append(("VALIGN", (k["x"], k["y"]), do, "MIDDLE"))
        return Table(dane, colWidths=b["siatka"], style=TableStyle(styl), hAlign="LEFT")
    w = []
    for i, s in enumerate(strony):
        if i:
            w.append(PageBreak())
        for b in s:
            w += [tabela(b)] if b["rodzaj"] == "tabela" else akapit(b)
    return w
