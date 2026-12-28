# -*- coding: utf-8 -*-
"""Województwo klubu na podstawie miejscowości.

Miejscowość przychodzi z zapisów albo jest wyczytana z nazwy klubu („Orlik Przemyśl II” -> Przemyśl). Województwo podaje
państwowy geokoder GUGiK (services.gugik.gov.pl/uug). Wychodzi do niego sama nazwa miejscowości, a odpowiedź zostaje w stan/miejscowosci.json.
Ta sama nazwa bywa w kilku województwach: wygrywa miejscowość, która jest siedzibą gminy, a gdy takich jest kilka, wybiera organizator."""

from __future__ import annotations

import json
import os
import re
import threading
import urllib.parse
from concurrent.futures import ThreadPoolExecutor

from obszary import WOJEWODZTWA
from siec import pobierz

PLIK = os.path.join(os.path.dirname(os.path.abspath(__file__)), "stan", "miejscowosci.json")
BLOKADA = threading.Lock()
KROPKI = "()[]\"„”'’.,;:/|"

# słowa z nazw klubów, które bywają też nazwami wsi
KLUBOWE = set("""ks mks uks gks lks rks zks kks wks tks bks sks azs luks muks gluks ukp ap apn fc cf sc ac ssa sa ts mts gts rts kp mkp gkp lzs ludowy klub kluby sportowy sportowe uczniowski
miejski gminny międzyszkolny szkolny akademia akademii piłkarska piłkarskiej piłki nożnej piłkarski szkółka szkoła football soccer academy team club junior juniors juniorzy kids girls boys
orlik orliki orlęta orzeł orły sokół sokoły jastrząb lech legia górnik hutnik polonia pogoń warta sparta victoria wiktoria olimpia unia ruch start stal gwardia piast zawisza znicz zryw zorza
iskra błękitni czarni zieloni biali czerwoni niebiescy żółci lew lwy tur tygrys tygryski wilki żubr żubry smok smoki rycerze gladiator talent talenty progres progress future champions
mistrz junak jutrzenka grom huragan burza tęcza promień płomień skra star stella concordia arka odra pilica bzura ner widzew cracovia jagiellonia lechia korona motor radomiak omega delta
dąb świt nadzieja przyszłość przełom postęp jedność sportis varsovia escola varsovia wisła san dunajec raba soła noteć drwęca reprezentacja kadra rocznik zespół drużyna gmina miasto powiat""".split())


def _czytaj() -> dict:
    try:
        with open(PLIK, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def _gdzie(nazwa: str):
    """[[województwo, czy siedziba gminy]]; pusta lista, gdy takiej miejscowości nie ma; None, gdy geokoder nie odpowiedział."""
    k = nazwa.lower()
    with BLOKADA:
        zapis = _czytaj()
    if k in zapis:
        return zapis[k]
    try:
        d = json.loads(pobierz("https://services.gugik.gov.pl/uug/?" + urllib.parse.urlencode({"request": "GetAddress", "address": nazwa})))
        if "found objects" not in d and "results" not in d:
            return None
    except Exception:
        return None
    w = {}
    wyniki = d.get("results") if d.get("type") == "city" else None
    for x in (wyniki or {}).values() if isinstance(wyniki, dict) else []:
        woj = str(x.get("voivodeship") or "").lower()
        if str(x.get("city") or "").lower() == k and woj in WOJEWODZTWA:
            siedziba = k in (str(x.get("commune") or "").lower(), str(x.get("county") or "").lower())
            w[woj] = w.get(woj, False) or siedziba
    lista = sorted([a, b] for a, b in w.items())
    with BLOKADA:
        zapis = _czytaj()
        zapis[k] = lista
        os.makedirs(os.path.dirname(PLIK), exist_ok=True)
        with open(PLIK + ".tmp", "w", encoding="utf-8") as f:
            json.dump(zapis, f, ensure_ascii=False, indent=0)
        os.replace(PLIK + ".tmp", PLIK)
    return lista


def _kandydaci(klub: str) -> list:
    """Możliwe miejscowości z nazwy klubu, najpierw z końca i najpierw dłuższe („Nowa Wieś” przed „Wieś”)."""
    slowa = [s.strip(KROPKI) for s in re.split(r"[\s/|,()]+|\s-\s", klub or "")]
    slowa = [s for s in slowa if s]
    w = []
    for koniec in range(len(slowa), 0, -1):
        for dl in (3, 2, 1):
            c = slowa[koniec - dl:koniec] if koniec >= dl else []
            if not c or not c[0][:1].isalpha() or not c[0][0].isupper() or not c[-1][0].isupper():
                continue
            if any(s.lower() in KLUBOWE or re.search(r"\d", s) or re.fullmatch(r"[IVX]+", s) or len(s) < 2 for s in (c if dl == 1 else [c[0], c[-1]])):
                continue
            if any(len(s) > 1 and s.isupper() and not klub.isupper() for s in c):      # skróty: „UKS”, „SMS”
                continue
            t = " ".join(c)
            t = t.title() if klub.isupper() else t
            if t not in w:
                w.append(t)
    return w[:12]


def _jeden(z: dict) -> dict:
    reczna = str(z.get("miejscowosc") or "").strip()[:80]
    zapas = str(z.get("zapas") or "").strip()[:80]      # miejscowość z danych do faktury
    brak = False
    niepewna = None
    for m in ([reczna] if reczna else _kandydaci(str(z.get("klub") or "")[:160]) + ([zapas] if zapas else [])):
        if niepewna and m != zapas:      # po „Nowa Wieś” z kilku województw nie szukamy samej „Wieś”
            continue
        g = _gdzie(m)
        if g is None:
            brak = True
            continue
        if not g:
            continue
        siedziby = [x[0] for x in g if x[1]]
        woj = g[0][0] if len(g) == 1 else siedziby[0] if len(siedziby) == 1 else ""
        o = {"miejscowosc": m, "woj": woj, "opcje": [] if len(g) == 1 else (siedziby if len(siedziby) > 1 else [x[0] for x in g])}
        if woj:
            return o
        niepewna = niepewna or o
    return dict(niepewna or {"miejscowosc": reczna, "woj": "", "opcje": []}, **({"blad": True} if brak and not niepewna else {}))


def ustal(dane: dict) -> dict:
    lista = [z for z in (dane.get("zespoly") or []) if isinstance(z, dict)][:80]
    with ThreadPoolExecutor(6) as w:
        return {"miejsca": list(w.map(_jeden, lista))}
