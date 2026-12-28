# -*- coding: utf-8 -*-
"""Dyplomy na wzorze organizatora: wgrany PDF, na którym panel nadrukowuje dane zawodnika.

Plik wzoru leży w stan/dyplomy/<id>.pdf na tym komputerze. Położenie pól ustawia organizator
na podglądzie (js/views/dyplomy.js), w punktach PDF liczonych od lewego górnego rogu;
x to środek napisu, y to linia, na której stoją litery. Nic nie idzie do sieci ani do modelu AI.
"""

from __future__ import annotations

import base64
import os
import re
import uuid

import fitz  # PyMuPDF

from ai import BladAI

FOLDER = os.path.join(os.path.dirname(os.path.abspath(__file__)), "stan", "dyplomy")
LIMIT = 25 * 1024 * 1024
KATALOGI = ("/System/Library/Fonts/Supplemental/", "/Library/Fonts/", "C:/Windows/Fonts/",
            "/usr/share/fonts/truetype/msttcorefonts/", "/usr/share/fonts/truetype/dejavu/")
KROJE = {  # nazwa: (zwykły, gruby), najpierw nazwy z macOS i Linuksa, potem z Windows
    "Arial": (("Arial.ttf", "arial.ttf", "DejaVuSans.ttf"), ("Arial Bold.ttf", "arialbd.ttf", "Arial_Bold.ttf", "DejaVuSans-Bold.ttf")),
    "Georgia": (("Georgia.ttf", "georgia.ttf"), ("Georgia Bold.ttf", "georgiab.ttf", "Georgia_Bold.ttf")),
    "Times New Roman": (("Times New Roman.ttf", "times.ttf", "Times_New_Roman.ttf"), ("Times New Roman Bold.ttf", "timesbd.ttf", "Times_New_Roman_Bold.ttf")),
    "Impact": (("Impact.ttf", "impact.ttf"), ("Impact.ttf", "impact.ttf")),
}


def _plik_kroju(nazwa: str, gruby: bool) -> str:
    for n in (nazwa, "Arial"):
        for plik in KROJE.get(n, ((), ()))[1 if gruby else 0]:
            for k in KATALOGI:
                if os.path.exists(k + plik):
                    return k + plik
    raise BladAI("Nie ma na tym komputerze kroju z polskimi znakami.")


def kroje() -> list:
    return [n for n, (zwykle, _) in KROJE.items() if n == "Arial" or any(os.path.exists(k + p) for k in KATALOGI for p in zwykle)]


def _sciezka(id_: str) -> str:
    if not re.fullmatch(r"[0-9a-f]{12}", str(id_ or "")):
        raise BladAI("Nieznany wzór dyplomu.")
    p = os.path.join(FOLDER, id_ + ".pdf")
    if not os.path.exists(p):
        raise BladAI("Nie ma pliku tego wzoru. Wgraj go jeszcze raz.")
    return p


WSKAZOWKI = (("imie", r"imi[ęe]|nazwisk|zawodni(k|czka)\b.*[.…_]{3}"), ("klub", r"zesp[óo][łl]|dru[żz]yn|klub"))


def _pola(strona) -> list:
    """Gdzie wpisać dane: nad wykropkowaną linią, w polu formularza albo na środku strony."""
    szer, wys = strona.rect.width, strona.rect.height
    pola, uzyte = [], set()
    for w in strona.widgets() or []:
        opis = (str(w.field_label or "") + " " + str(w.field_name or "")).lower()
        for typ, wzor in WSKAZOWKI:
            if typ not in uzyte and re.search(wzor, opis):
                uzyte.add(typ)
                pola.append({"typ": typ, "x": (w.rect.x0 + w.rect.x1) / 2, "y": w.rect.y1 - w.rect.height * .25, "roz": min(40, w.rect.height * .7)})
    linie = []   # (tekst przed kropkami, lewy brzeg kropek, prawy brzeg, linia pisma)
    for b in strona.get_text("rawdict")["blocks"]:
        for l in b.get("lines", []):
            znaki = [c for sp in l["spans"] for c in sp["chars"]]
            kropki = [c for c in znaki if c["c"] in ".…_"]
            if len(kropki) >= 6 or sum(c["c"] == "…" for c in kropki) >= 3:
                linie.append(("".join(c["c"] for c in znaki if c["c"] not in ".…_").lower(),
                              kropki[0]["bbox"][0], kropki[-1]["bbox"][2], kropki[0]["origin"][1]))
    wolne = []
    for l in linie:   # najpierw linie podpisane („Zespół ......”), potem reszta po kolei
        typ = next((t for t, wzor in WSKAZOWKI if t not in uzyte and re.search(wzor, l[0])), None)
        if typ:
            uzyte.add(typ)
        wolne.append([typ, l])
    for para in wolne:
        if not para[0]:
            para[0] = next((t for t, _ in WSKAZOWKI if t not in uzyte), None)
            uzyte.add(para[0])
    for typ, (_, x0, x1, y) in wolne:
        if typ:
            pola.append({"typ": typ, "x": (x0 + x1) / 2, "y": y - 6, "roz": 24 if typ == "imie" else 18, "miejsce": round(x1 - x0)})
    for typ, gdzie, roz in (("imie", .52, 34), ("klub", .6, 20)):
        if typ not in uzyte:
            pola.append({"typ": typ, "x": szer / 2, "y": wys * gdzie, "roz": roz})
    return [dict(p, x=round(p["x"], 1), y=round(p["y"], 1), roz=round(p["roz"]), kolor="#111111", kroj="Arial", gruby=p["typ"] == "imie") for p in pola]


def wgraj(dane: dict) -> dict:
    surowe = str((dane or {}).get("dane") or "")
    try:
        bajty = base64.b64decode(surowe.split(",", 1)[-1], validate=True)
    except ValueError:
        raise BladAI("Nie udało się odczytać pliku.")
    if len(bajty) > LIMIT:
        raise BladAI("Plik jest za duży, limit to 25 MB.")
    if b"%PDF" not in bajty[:1024]:
        raise BladAI("Wgraj plik PDF.")
    try:
        dok = fitz.open(stream=bajty, filetype="pdf")
        if dok.needs_pass or not len(dok):
            raise BladAI("Ten PDF jest zabezpieczony hasłem albo pusty.")
        strona = dok[0]
        w = {"szer": round(strona.rect.width, 1), "wys": round(strona.rect.height, 1), "pola": _pola(strona)}
    except BladAI:
        raise
    except Exception:
        raise BladAI("Ten plik PDF jest uszkodzony.")
    id_ = uuid.uuid4().hex[:12]
    os.makedirs(FOLDER, exist_ok=True)
    with open(os.path.join(FOLDER, id_ + ".pdf"), "wb") as f:
        f.write(bajty)
    return dict(w, id=id_, nazwa=re.sub(r"\.pdf$", "", os.path.basename(str(dane.get("nazwa") or "Dyplom")), flags=re.I)[:80])


def obraz(id_: str) -> bytes:
    with fitz.open(_sciezka(id_)) as dok:
        strona = dok[0]
        skala = min(3, 1600 / max(strona.rect.width, strona.rect.height))
        return strona.get_pixmap(matrix=fitz.Matrix(skala, skala), alpha=False).tobytes("png")


def usun(id_: str) -> dict:
    os.remove(_sciezka(id_))
    return {}


def pdf(dane: dict) -> bytes:
    """Jedna strona na zawodnika. Za długi napis zmniejsza się, żeby nie wyszedł poza stronę."""
    dyplomy = [d for d in (dane or {}).get("dyplomy") or [] if isinstance(d, dict)][:500]
    if not dyplomy:
        raise BladAI("Zaznacz przynajmniej jeden dyplom.")
    wzor = fitz.open(_sciezka(dane.get("id")))
    if wzor[0].first_widget:   # pola formularza zostają bez ramek i podpowiedzi
        wzor = fitz.open("pdf", wzor.convert_to_pdf(0, 1))
    ramka, wynik, kroje_ = wzor[0].rect, fitz.open(), {}
    for d in dyplomy:
        s = wynik.new_page(width=ramka.width, height=ramka.height)
        s.show_pdf_page(s.rect, wzor, 0)
        for p in dane.get("pola") or []:
            tekst = " ".join(str(d.get(p.get("typ")) or "").split())
            if not tekst:
                continue
            plik = _plik_kroju(str(p.get("kroj") or "Arial"), bool(p.get("gruby")))
            if plik not in kroje_:
                kroje_[plik] = (fitz.Font(fontfile=plik), "k%d" % len(kroje_))
            kroj, alias = kroje_[plik]
            x, y, roz = float(p["x"]), float(p["y"]), max(6, min(200, float(p["roz"])))
            miejsce = float(p.get("miejsce") or 2 * min(x, ramka.width - x) - 20)
            szer = kroj.text_length(tekst, roz)
            if szer > miejsce > 20:
                roz *= miejsce / szer
                szer = miejsce
            h = re.fullmatch(r"#([0-9a-fA-F]{6})", str(p.get("kolor") or ""))
            kolor = tuple(int(h[1][i:i + 2], 16) / 255 for i in (0, 2, 4)) if h else (0, 0, 0)
            s.insert_text((x - szer / 2, y), tekst, fontsize=roz, fontname=alias, fontfile=plik, color=kolor)
    wynik.subset_fonts()
    return wynik.tobytes(garbage=4, deflate=True)
