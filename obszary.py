# -*- coding: utf-8 -*-
"""Województwo, powiat i gmina: listy do wyboru w profilu i kody terytorialne. Spis jest z api.ngo.pl, zostaje w stan/terc.json."""

from __future__ import annotations

import json
import os
import re
import threading
import urllib.parse

import krs
from siec import pobierz

PLIK_TERC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "stan", "terc.json")
BLOKADA = threading.Lock()

WOJEWODZTWA = {
    "dolnośląskie": "02", "kujawsko-pomorskie": "04", "lubelskie": "06", "lubuskie": "08", "łódzkie": "10",
    "małopolskie": "12", "mazowieckie": "14", "opolskie": "16", "podkarpackie": "18", "podlaskie": "20",
    "pomorskie": "22", "śląskie": "24", "świętokrzyskie": "26", "warmińsko-mazurskie": "28",
    "wielkopolskie": "30", "zachodniopomorskie": "32",
}


def _nazwa(t: str) -> str:
    """„M. ŁÓDŹ”, „powiat mielecki”, „m.st. Warszawa” -> sama nazwa małymi literami."""
    t = re.sub(r"\s+", " ", str(t or "").strip().lower())
    return re.sub(r"^(?:województwo|powiat|gmina|miasto)\s+|^m\.\s*(?:st\.\s*)?", "", t)


def _terc(woj: str, pow_: str = "") -> list:
    """Powiaty województwa albo gminy powiatu: [{kod, nazwa, rodzaj}]. Lista zostaje w stan/terc.json."""
    klucz = woj + pow_
    with BLOKADA:
        try:
            with open(PLIK_TERC, encoding="utf-8") as f:
                zapis = json.load(f)
        except (OSError, ValueError):
            zapis = {}
    if zapis.get(klucz):
        return zapis[klucz]
    dane = json.loads(pobierz("https://api.ngo.pl/terc?" + urllib.parse.urlencode({"woj": woj, "pow": pow_, "gmi": ""})))
    pole = "gmi" if pow_ else "pow"
    lista = [{"kod": x[pole], "nazwa": x["nazwa"], "rodzaj": x.get("nazwa_dod") or ""}
             for x in dane.get("data") or [] if x.get(pole) and not x.get("hidden")]
    lista.sort(key=lambda x: x["nazwa"].lower())
    if lista:
        with BLOKADA:
            try:
                with open(PLIK_TERC, encoding="utf-8") as f:
                    zapis = json.load(f)
            except (OSError, ValueError):
                zapis = {}
            zapis[klucz] = lista
            os.makedirs(os.path.dirname(PLIK_TERC), exist_ok=True)
            with open(PLIK_TERC + ".tmp", "w", encoding="utf-8") as f:
                json.dump(zapis, f, ensure_ascii=False, indent=1)
            os.replace(PLIK_TERC + ".tmp", PLIK_TERC)
    return lista


def _etykiety(lista: list) -> list:
    """Nazwa do wyboru; rodzaj dopisany tylko tam, gdzie miasto i gmina wiejska nazywają się tak samo."""
    nazwy = [x["nazwa"] for x in lista]
    return [x["nazwa"] + (" (" + x["rodzaj"] + ")" if nazwy.count(x["nazwa"]) > 1 and x["rodzaj"] else "") for x in lista]


def _znajdz(lista: list, szukana: str) -> dict | None:
    if not szukana:
        return None
    for x, e in zip(lista, _etykiety(lista)):
        if _nazwa(e) == _nazwa(szukana):
            return dict(x, etykieta=e)
    pasuje = [dict(x, etykieta=e) for x, e in zip(lista, _etykiety(lista)) if _nazwa(x["nazwa"]) == _nazwa(szukana)]
    # KRS pisze samo „MIELEC”: przy mieście i gminie wiejskiej o tej samej nazwie bierzemy miasto
    pasuje.sort(key=lambda x: "wiejska" in x["rodzaj"] and "miejsko" not in x["rodzaj"])
    return pasuje[0] if pasuje else None


def obszar(woj: str, powiat: str = "", gmina: str = "", nr_krs: str = "") -> dict:
    """Nazwy i kod obszaru. Czego nie ma w profilu, bierzemy z siedziby w KRS."""
    woj, powiat, gmina = _nazwa(woj), str(powiat or "").strip(), str(gmina or "").strip()
    if nr_krs and not (woj and powiat and gmina):
        s = krs.odczyt(nr_krs).get("siedziba") or {}
        if s and (not woj or woj == _nazwa(s.get("wojewodztwo"))):
            woj = woj or _nazwa(s.get("wojewodztwo"))
            if not powiat or _nazwa(powiat) == _nazwa(s.get("powiat")):
                powiat, gmina = powiat or s.get("powiat", ""), gmina or s.get("gmina", "")
    o = {"wojewodztwo": woj if woj in WOJEWODZTWA else "", "powiat": "", "gmina": "", "woj": WOJEWODZTWA.get(woj, ""), "pow": "", "gmi": ""}
    if not o["woj"]:
        return o
    try:
        p = _znajdz(_terc(o["woj"]), powiat)
        if p:
            o.update(powiat=p["etykieta"], pow=o["woj"] + p["kod"])
            g = _znajdz(_terc(o["woj"], p["kod"]), gmina)
            if g:
                o.update(gmina=g["etykieta"], gmi=o["pow"] + g["kod"])
    except Exception:
        pass        # spis obszarów nie odpowiedział: zostaje samo województwo
    return o


def obszary(woj: str, powiat: str = "") -> dict:
    """Listy do wyboru w profilu."""
    kod = WOJEWODZTWA.get(_nazwa(woj))
    if not kod:
        return {"powiaty": [], "gminy": []}
    powiaty = _terc(kod)
    p = _znajdz(powiaty, powiat)
    return {"powiaty": _etykiety(powiaty), "gminy": _etykiety(_terc(kod, p["kod"])) if p else []}
