# -*- coding: utf-8 -*-
"""Pliki PDF: odczyt tekstu, tabel i pól formularza, obraz strony oraz wpisy nanoszone na gotowy dokument.

Współrzędne liczą się w punktach od lewego górnego rogu widocznej strony. Odczyt: pdfplumber (MIT),
obraz: pypdfium2 (BSD/Apache), wpisy: reportlab i pypdf (BSD). Nic nie idzie do sieci.
"""

from __future__ import annotations

import hashlib
import io
import re
import threading

_PDFIUM = threading.Lock()          # pdfium nie znosi pracy z kilku wątków naraz
WZLOT, SPAD = 0.9, 0.212            # wysokość pisma nad linią i pod nią, część stopnia


class Prostokat:
    def __init__(self, x0, y0=None, x1=None, y1=None):
        self.x0, self.y0, self.x1, self.y1 = (float(v) for v in (x0 if y0 is None else (x0, y0, x1, y1)))

    width = property(lambda s: s.x1 - s.x0)
    height = property(lambda s: s.y1 - s.y0)

    def __iter__(self):
        return iter((self.x0, self.y0, self.x1, self.y1))

    def odsun(self, x0, y0, x1, y1):
        return Prostokat(self.x0 + x0, self.y0 + y0, self.x1 + x1, self.y1 + y1)


class Kroj:
    """Krój z pliku TTF: mierzy napisy i podaje nazwę, pod którą zna go reportlab."""
    _gotowe = {}

    def __new__(cls, plik: str):
        if plik not in cls._gotowe:
            from reportlab.pdfbase import pdfmetrics
            from reportlab.pdfbase.ttfonts import TTFont
            k = super().__new__(cls)
            k.nazwa = "K" + hashlib.md5(plik.encode("utf-8")).hexdigest()[:10]
            f = TTFont(k.nazwa, plik)
            pdfmetrics.registerFont(f)
            k.wzlot, k.spad = max(WZLOT, f.face.ascent / 1000), max(SPAD, -f.face.descent / 1000)
            cls._gotowe[plik] = k
        return cls._gotowe[plik]

    def szerokosc(self, t: str, rozmiar: float) -> float:
        from reportlab.pdfbase import pdfmetrics
        return pdfmetrics.stringWidth(t, self.nazwa, rozmiar)

    def zlam(self, t: str, rozmiar: float, szer: float) -> list:
        """Tekst w wierszach nie szerszych niż szer. Twarde spacje na początku akapitu zostają jako wcięcie."""
        wynik = []
        for akapit in t.split("\n"):
            w = ""
            for s in re.split(r"[ \t]+", akapit):
                if w and self.szerokosc(w + " " + s, rozmiar) > szer:
                    wynik.append(w)
                    w = s
                else:
                    w = w + " " + s if w else s
                while len(w) > 1 and self.szerokosc(w, rozmiar) > szer:      # słowo dłuższe niż wiersz
                    n = next((i for i in range(len(w) - 1, 1, -1) if self.szerokosc(w[:i], rozmiar) <= szer), 1)
                    wynik.append(w[:n])
                    w = w[n:]
            wynik.append(w)
        return wynik


def _kolor(k):
    """Kolor z pliku (szary, RGB albo CMYK) jako RGB, None gdy pole jest przezroczyste."""
    k = [float(v) for v in (k.get_object() if k is not None else [])]
    if len(k) == 4:
        return tuple((1 - v) * (1 - k[3]) for v in k[:3])
    return tuple(k * 3 if len(k) == 1 else k) if len(k) in (1, 3) else None


class Pole:
    """Pole formularza. rodzaj: przycisk, kratka, kolko, lista, podpis albo tekst."""

    def __init__(self, strona, obiekt):
        self.strona, self.o, self._bez_tresci = strona, obiekt, False
        ff = int(self._cecha("/Ff") or 0)
        ft = self._cecha("/FT")
        self.rodzaj = {"/Tx": "tekst", "/Ch": "lista", "/Sig": "podpis",
                       "/Btn": "przycisk" if ff & 65536 else "kolko" if ff & 32768 else "kratka"}.get(ft, "")
        self.wielolinijkowe = ft == "/Tx" and bool(ff & 4096)
        self.nazwa = ".".join(reversed([str(n["/T"]) for n in self._rodzina() if "/T" in n]))
        self.podpowiedz = str(self._cecha("/TU") or "")
        self.rect = strona._z_pdf(obiekt["/Rect"])

    def _rodzina(self):
        n, ile = self.o, 0
        while n is not None and ile < 20:
            yield n
            n, ile = (n["/Parent"].get_object() if "/Parent" in n else None), ile + 1

    def _cecha(self, k):
        return next((n[k].get_object() if hasattr(n[k], "get_object") else n[k] for n in self._rodzina() if k in n), None)

    @property
    def opcje(self) -> list:
        wynik = []
        for o in self._cecha("/Opt") or []:
            o = o.get_object() if hasattr(o, "get_object") else o
            wynik.append(str(o[-1] if isinstance(o, (list, tuple)) else o).strip())
        return [o for o in wynik if o]

    @property
    def zaznaczony_stan(self) -> str:
        """Nazwa stanu, który zaznacza kratkę albo kółko."""
        n = ((self.o.get("/AP") or {}).get("/N") or {})
        return next((k[1:] for k in n.get_object() if k != "/Off"), "Yes") if n else "Yes"

    def zaznacz(self, tak: bool) -> None:
        from pypdf.generic import NameObject
        stan = NameObject("/" + self.zaznaczony_stan if tak else "/Off")
        self.o[NameObject("/AS")] = stan
        grupa = next((n for n in self._rodzina() if "/FT" in n), self.o)
        if tak or self.rodzaj == "kratka" or str(grupa.get("/V", "")) == "/" + self.zaznaczony_stan:
            grupa[NameObject("/V")] = stan

    def oproznij(self) -> None:
        """Pole zostaje do dalszego użytku, ale bez treści: wpis stoi na stronie pod nim."""
        from pypdf.generic import ArrayObject, DecodedStreamObject, DictionaryObject, FloatObject, NameObject, TextStringObject
        if self._bez_tresci:
            return
        self._tlo()
        for n in self._rodzina():
            if "/V" in n:
                n[NameObject("/V")] = TextStringObject("")
        s = DecodedStreamObject()
        s.set_data(b"")
        s.update({NameObject("/Type"): NameObject("/XObject"), NameObject("/Subtype"): NameObject("/Form"),
                  NameObject("/BBox"): ArrayObject([FloatObject(0), FloatObject(0), FloatObject(self.rect.width), FloatObject(self.rect.height)])})
        self.o[NameObject("/AP")] = DictionaryObject({NameObject("/N"): self.strona.dok.zapis._add_object(s)})

    def _tlo(self) -> None:
        """Ramka i kolor pola przechodzą na stronę, inaczej zniknęłyby razem z jego dawnym wyglądem."""
        self._bez_tresci = True
        mk = self.o.get("/MK")
        mk = mk.get_object() if mk is not None else {}
        wypelnienie, ramka = (_kolor(mk.get(k)) for k in ("/BG", "/BC"))
        if wypelnienie or ramka:
            bs = self.o.get("/BS")
            self.strona._napisy.append(("ramka", self.rect, wypelnienie, ramka, float((bs.get_object() if bs is not None else {}).get("/W", 1))))

    def usun(self) -> None:
        if self._bez_tresci:
            return
        self._tlo()
        from pypdf.generic import ArrayObject, NameObject
        a = self.strona.pdf["/Annots"].get_object()
        self.strona.pdf[NameObject("/Annots")] = ArrayObject([x for x in a if x.get_object() is not self.o])
        for lista in ([self.o["/Parent"].get_object().get("/Kids")] if "/Parent" in self.o else []) + [self.strona.dok.formularz.get("/Fields")]:
            lista = lista.get_object() if lista is not None else []
            for i in range(len(lista) - 1, -1, -1):
                if lista[i].get_object() is self.o:
                    del lista[i]


class Strona:
    def __init__(self, dok, nr: int):
        self.dok, self.nr, self._linie, self._napisy, self._pola = dok, nr, None, [], None
        p = dok.zapis.pages[nr]
        if int(p.get("/Rotate") or 0) % 360:                # obrót wchodzi w treść, dalej strona jest prosta
            p.transfer_rotation_to_content()
        self.pdf = p
        k = p.cropbox
        m = p.mediabox
        self.x, self.dol = max(float(k.left), float(m.left)), max(float(k.bottom), float(m.bottom))
        self.gora = min(float(k.top), float(m.top))
        self.rect = Prostokat(0, 0, min(float(k.right), float(m.right)) - self.x, self.gora - self.dol)

    def _z_pdf(self, r) -> Prostokat:
        x = sorted((float(r[0]), float(r[2])))
        y = sorted((float(r[1]), float(r[3])))
        return Prostokat(x[0] - self.x, self.gora - y[1], x[1] - self.x, self.gora - y[0])

    # -------------------------------------------------------------- odczyt

    @property
    def _czytana(self):
        return self.dok._do_czytania().pages[self.nr]

    def _przesun(self, s, r) -> list:
        """Z układu pdfplumbera (x z pliku, y od góry całej kartki) do widocznej strony."""
        m = self.pdf.mediabox
        dx, dy = self.x, float(m.top) - self.gora - float(m.bottom)
        return [r[0] - dx, r[1] - dy, r[2] - dx, r[3] - dy]

    def linie(self) -> list:
        """[{tekst, bbox, rozmiar, baza, znaki: [prostokąt każdego znaku tekstu]}] w kolejności z pliku."""
        if self._linie is not None:
            return self._linie
        s, wiersze, w, poprz = self._czytana, [], None, None
        dol = float(self.pdf.mediabox.bottom)
        wys = float(self.pdf.mediabox.height)
        for c in s.dedupe_chars().chars:
            t = "\ufffd" if c["text"].startswith("(cid:") else c["text"]
            if not t:
                continue
            roz = c["size"] or 1
            baza = wys - c["matrix"][5] - dol if c.get("upright", True) else c["bottom"]
            x0, y0, x1, y1 = self._przesun(s, (c["x0"], baza - WZLOT * roz, c["x1"], baza + SPAD * roz))
            if x1 < 0 or x0 > self.rect.width or y1 < 0 or y0 > self.rect.height:
                continue
            baza = y1 - SPAD * roz
            if poprz:
                duzy, odstep = max(roz, poprz["roz"]), x0 - poprz["x1"]
                if abs(baza - poprz["baza"]) > 0.45 * duzy or odstep > 1.5 * duzy or odstep < -0.7 * duzy:
                    w = None
                elif odstep > 0.2 * duzy and not t.isspace() and not w["tekst"][-1].isspace():
                    w["tekst"] += " "
                    w["znaki"].append([poprz["x1"], y0, x0, y1])
            if w is None:
                w = {"tekst": "", "znaki": [], "rozmiar": 0, "baza": baza}
                wiersze.append(w)
            for i in range(len(t)):                            # ligatura „fi” to dwa znaki tekstu
                w["znaki"].append([x0 + (x1 - x0) * i / len(t), y0, x0 + (x1 - x0) * (i + 1) / len(t), y1])
            w["tekst"] += t
            w["rozmiar"] = max(w["rozmiar"], roz)
            poprz = {"roz": roz, "baza": baza, "x1": x1}
        for w in wiersze:
            z = w["znaki"]
            w["bbox"] = [min(k[0] for k in z), min(k[1] for k in z), max(k[2] for k in z), max(k[3] for k in z)]
        wiersze = [w for w in wiersze if w["tekst"].strip()]
        self._linie = [w for w, widac in zip(wiersze, self._widoczne(wiersze)) if widac]
        return self._linie

    def _widoczne(self, wiersze: list) -> list:
        """Word zostawia w pliku tekst ucięty przez komórkę tabeli. Linia liczy się, gdy na obrazie strony stoi w niej pismo."""
        import pypdfium2
        if not wiersze:
            return []
        with _PDFIUM:
            d = pypdfium2.PdfDocument(self.dok._czytane)
            try:
                o = d[self.nr].render(scale=2).to_pil().convert("L")
            finally:
                d.close()
        szer, wys, piksele = o.width, o.height, o.tobytes()

        def pismo(k, baza) -> bool:                           # sama linia tabeli ma w każdym rzędzie jeden odcień
            x0, x1 = max(0, int(k[0] * 2)), min(szer, int(k[2] * 2) + 1)
            for y in range(max(0, int((k[1] + 0.25 * (k[3] - k[1])) * 2)), min(wys, int(baza * 2) + 1)):
                rzad = piksele[y * szer + x0:y * szer + x1]
                if rzad and max(rzad) - min(rzad) > 10:
                    return True
            return False

        kropki = [not w["tekst"].strip(" \xa0._…") for w in wiersze]

        def pod_tekstem(w) -> bool:                           # ucięte kropki, na których stoją litery innej linii
            return any(not k and abs(v["baza"] - w["baza"]) < 0.8 * w["rozmiar"] and min(v["bbox"][2], w["bbox"][2]) - max(v["bbox"][0], w["bbox"][0]) > 0.5 * (w["bbox"][2] - w["bbox"][0])
                       for v, k in zip(wiersze, kropki))

        wynik = []
        for w, same_kropki in zip(wiersze, kropki):
            if same_kropki and pod_tekstem(w):
                wynik.append(False)
                continue
            znaki = [k for c, k in zip(w["tekst"], w["znaki"]) if not c.isspace()]
            proba = znaki[::max(1, len(znaki) // 12)]
            wynik.append(sum(pismo(k, w["baza"]) for k in proba) * 3 > len(proba))
        return wynik

    def tekst(self, obszar: Prostokat = None) -> str:
        if obszar is None:
            return "\n".join(w["tekst"].rstrip() for w in self.linie())
        wynik = []
        for w in self.linie():
            t = "".join(c for c, k in zip(w["tekst"], w["znaki"])
                        if obszar.x0 <= (k[0] + k[2]) / 2 <= obszar.x1 and obszar.y0 <= (k[1] + k[3]) / 2 <= obszar.y1)
            if t.strip():
                wynik.append(t.strip())
        return "\n".join(wynik)

    def tabele(self) -> list:
        """[{bbox, wiersze: [[(prostokąt albo None, tekst)]]}]"""
        s, wynik = self._czytana, []
        for t in s.find_tables():
            wynik.append({"bbox": self._przesun(s, t.bbox),
                          "wiersze": [[(self._przesun(s, k) if k else None, x or "") for k, x in zip(r.cells, tx)] for r, tx in zip(t.rows, t.extract())]})
        return wynik

    def pola(self) -> list:
        if self._pola is not None:
            return self._pola
        a = self.pdf.get("/Annots")
        self._pola = wynik = []
        for o in (a.get_object() if a is not None else []):
            o = o.get_object()
            if o is not None and o.get("/Subtype") == "/Widget" and "/Rect" in o:
                wynik.append(Pole(self, o))
        return wynik

    # -------------------------------------------------------------- wpisy

    def napis(self, x: float, y: float, t: str, rozmiar: float, kroj: Kroj, kolor=(0, 0, 0)) -> None:
        """Jedna linia, y to linia, na której stoją litery."""
        self._napisy.append(("napis", x, y, t, rozmiar, kroj, kolor))

    def akapit(self, r: Prostokat, t: str, rozmiar: float, kroj: Kroj, kolor=(0, 0, 0), odstep: float = None, zmniejszaj: bool = False) -> bool:
        """Tekst łamany w ramce. Fałsz i czysta strona, gdy się nie mieści; ze zmniejszaj pismo maleje, aż wejdzie."""
        while True:
            wiersze = kroj.zlam(t, rozmiar, max(1, r.width))
            wys = rozmiar * (odstep or kroj.wzlot + kroj.spad)
            if len(wiersze) * wys <= r.height + 0.5 or (zmniejszaj and rozmiar <= 4):
                break
            if not zmniejszaj:
                return False
            rozmiar -= 0.5
        for i, w in enumerate(wiersze):
            self.napis(r.x0, r.y0 + kroj.wzlot * rozmiar + i * wys, w, rozmiar, kroj, kolor)
        return True

    def kreska(self, x0: float, x1: float, y: float, kolor=(0, 0, 0), grubosc: float = 1) -> None:
        self._napisy.append(("kreska", x0, x1, y, kolor, grubosc))

    def zakryj(self, r: Prostokat) -> None:
        self._napisy.append(("biel", r))

    def _narysuj(self, c) -> None:
        for n in self._napisy:
            if n[0] == "napis":
                _, x, y, t, rozmiar, kroj, kolor = n
                c.setFillColorRGB(*kolor)
                c.setFont(kroj.nazwa, rozmiar)
                c.drawString(x, self.rect.height - y, t)
            elif n[0] == "kreska":
                c.setStrokeColorRGB(*n[4])
                c.setLineWidth(n[5])
                c.line(n[1], self.rect.height - n[3], n[2], self.rect.height - n[3])
            elif n[0] == "ramka":
                _, r, wypelnienie, ramka, grubosc = n
                c.setFillColorRGB(*(wypelnienie or (1, 1, 1)))
                c.setStrokeColorRGB(*(ramka or (0, 0, 0)))
                c.setLineWidth(grubosc)
                p = grubosc / 2 if ramka and grubosc else 0
                c.rect(r.x0 + p, self.rect.height - r.y1 + p, r.width - 2 * p, r.height - 2 * p, stroke=int(bool(ramka and grubosc)), fill=int(bool(wypelnienie)))
            else:
                c.setFillColorRGB(1, 1, 1)
                c.rect(n[1].x0, self.rect.height - n[1].y1, n[1].width, n[1].height, stroke=0, fill=1)

    def png(self, skala: float) -> bytes:
        return self.dok.obrazy(skala, [self.nr])[0]


class Dokument:
    def __init__(self, zrodlo):
        """zrodlo: ścieżka albo bajty pliku."""
        from pypdf import PdfReader, PdfWriter
        if not isinstance(zrodlo, (bytes, bytearray)):
            with open(zrodlo, "rb") as f:
                zrodlo = f.read()
        self._bajty, self._plumber, self._strony = bytes(zrodlo), None, {}
        r = PdfReader(io.BytesIO(self._bajty))
        self.haslo = bool(r.is_encrypted and not r.decrypt(""))
        self.zapis = None if self.haslo else PdfWriter(clone_from=r)
        self.ile = 0 if self.haslo else len(self.zapis.pages)

    def _do_czytania(self):
        if self._plumber is None:
            import pdfplumber
            b = self._bajty
            if any(int(p.get("/Rotate") or 0) % 360 for p in self._pierwotne().pages):
                for i in range(self.ile):
                    self[i]                                   # prostuje obrócone strony
                w = io.BytesIO()
                self.zapis.write(w)
                b = w.getvalue()
            self._czytane = b
            self._plumber = pdfplumber.open(io.BytesIO(b))
        return self._plumber

    def _pierwotne(self):
        from pypdf import PdfReader
        r = PdfReader(io.BytesIO(self._bajty))
        if r.is_encrypted:
            r.decrypt("")
        return r

    @property
    def formularz(self) -> dict:
        f = self.zapis._root_object.get("/AcroForm")
        return f.get_object() if f is not None else {}

    def __len__(self):
        return self.ile

    def __getitem__(self, nr: int) -> Strona:
        if not 0 <= nr < self.ile:
            raise IndexError(nr)
        if nr not in self._strony:
            self._strony[nr] = Strona(self, nr)
        return self._strony[nr]

    def __iter__(self):
        return (self[i] for i in range(self.ile))

    def __enter__(self):
        return self

    def __exit__(self, *_):
        if self._plumber is not None:
            self._plumber.close()

    def bajty(self) -> bytes:
        """Dokument z naniesionymi wpisami."""
        from pypdf import PdfReader, Transformation
        from reportlab.pdfgen.canvas import Canvas
        do_wpisania = [s for s in self._strony.values() if s._napisy]
        if do_wpisania:
            b = io.BytesIO()
            c = Canvas(b)
            for s in do_wpisania:
                c.setPageSize((s.rect.width, s.rect.height))
                s._narysuj(c)
                c.showPage()
            c.save()
            for s, n in zip(do_wpisania, PdfReader(b).pages):
                s.pdf.merge_transformed_page(n, Transformation().translate(s.x, s.dol))
                s._napisy = []
        if "/XFA" in self.formularz:                          # inaczej Acrobat pokazałby dawną wersję formularza
            del self.formularz["/XFA"]
        self.zapis.compress_identical_objects()
        w = io.BytesIO()
        self.zapis.write(w)
        return w.getvalue()

    def obrazy(self, skala: float, numery=None) -> list:
        """Strony jako PNG, razem z wpisami i polami formularza."""
        import pypdfium2
        b, wynik = self.bajty(), []
        with _PDFIUM:
            d = pypdfium2.PdfDocument(b)
            try:
                if d.get_formtype():
                    d.init_forms()
                for i in range(len(d)) if numery is None else numery:
                    o = io.BytesIO()
                    d[i].render(scale=skala).to_pil().convert("RGB").save(o, "PNG")
                    wynik.append(o.getvalue())
            finally:
                d.close()
        return wynik


def powiel(wzor: Dokument, kartki: list) -> bytes:
    """Pierwsza strona wzoru jako tło kolejnych kartek. kartki: [[(x, y, tekst, rozmiar, krój, kolor)]].
    Tło jest w pliku raz, więc dwieście dyplomów waży niewiele więcej niż jeden."""
    from pypdf import PdfReader, PdfWriter
    from pypdf.generic import ArrayObject, DecodedStreamObject, DictionaryObject, FloatObject, NameObject
    from reportlab.pdfgen.canvas import Canvas
    s, b = wzor[0], io.BytesIO()
    c = Canvas(b, pagesize=(s.rect.width, s.rect.height))
    for kartka in kartki:
        s._napisy = [("napis",) + tuple(n) for n in kartka]
        s._narysuj(c)
        c.showPage()
    s._napisy = []
    c.save()
    w = PdfWriter(clone_from=PdfReader(b))
    tlo = DecodedStreamObject()
    tresc = s.pdf.get_contents()
    tlo.set_data(tresc.get_data() if tresc is not None else b"")
    zasoby = s.pdf.get("/Resources")
    tlo.update({NameObject("/Type"): NameObject("/XObject"), NameObject("/Subtype"): NameObject("/Form"),
                NameObject("/BBox"): ArrayObject([FloatObject(v) for v in (s.x, s.dol, s.x + s.rect.width, s.gora)]),
                NameObject("/Matrix"): ArrayObject([FloatObject(v) for v in (1, 0, 0, 1, -s.x, -s.dol)]),
                NameObject("/Resources"): zasoby.get_object().clone(w) if zasoby is not None else DictionaryObject()})
    if "/Group" in s.pdf:
        tlo[NameObject("/Group")] = s.pdf["/Group"].get_object().clone(w)
    tlo = w._add_object(tlo.flate_encode())
    przed = DecodedStreamObject()
    przed.set_data(b"q /Tlo Do Q\n")
    przed = w._add_object(przed)
    for p in w.pages:
        r = p["/Resources"].get_object()
        if "/XObject" not in r:
            r[NameObject("/XObject")] = DictionaryObject()
        r["/XObject"].get_object()[NameObject("/Tlo")] = tlo
        p[NameObject("/Contents")] = ArrayObject([przed, p.raw_get("/Contents")])
    o = io.BytesIO()
    w.write(o)
    return o.getvalue()
