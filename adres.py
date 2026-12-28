# -*- coding: utf-8 -*-
"""Czy adres z profilu istnieje: miejscowość w podanej gminie, ulica, numer i kod pocztowy.

Pyta państwowy geokoder GUGiK (services.gugik.gov.pl/uug), wychodzi do niego sam adres. Gdy geokoder nie odpowie, nic nie oceniamy."""

from __future__ import annotations

import json
import re
import urllib.parse

from siec import pobierz

RODZAJE = {"ul", "ulica", "al", "aleja", "aleje", "pl", "plac", "os", "osiedle"}
_pamiec: dict = {}


def _szukaj(adres: str) -> list:
    if adres not in _pamiec:
        d = json.loads(pobierz("https://services.gugik.gov.pl/uug/?" + urllib.parse.urlencode({"request": "GetAddress", "address": adres})))
        if "type" not in d and "found objects" not in d:
            raise ValueError("geokoder nie odpowiedział")
        w = d.get("results")
        _pamiec[adres] = list(w.values()) if isinstance(w, dict) else []
    return _pamiec[adres]


def _nazwa(x) -> str:
    """„Mielec (gmina miejska)” -> „mielec”"""
    return re.sub(r"\s+", " ", re.sub(r"\(.*?\)|^m\.\s*(st\.\s*)?", " ", str(x or "").lower())).strip()


def _slowa(x) -> set:
    return {s for s in re.findall(r"\w+", str(x or "").lower()) if s not in RODZAJE}


def _numer(x) -> str:
    return re.sub(r"\s", "", str(x or "")).lower()


def rozbij(ulica: str) -> tuple:
    """„ul. Główna 47/3” -> („ul. Główna”, „47”); numer lokalu nie jest w geokoderze"""
    m = re.match(r"^(.*?\D)\s*(\d+\s?[a-z]?)(?:\s*(?:/|m\.?|lok\.?|-)\s*\w+)?\s*$", str(ulica or "").strip(), re.I)
    return (m.group(1).strip(" ,"), _numer(m.group(2))) if m else (str(ulica or "").strip(), "")


def sprawdz(miejscowosc: str, ulica: str = "", kod: str = "", woj: str = "", gmina: str = "") -> dict:
    """{"ok": True, "bledy": [{"k", "tekst", "niepewne"}], "sprawdzone": [pola, na które geokoder odpowiedział]}"""
    m, w, g = _nazwa(miejscowosc), _nazwa(woj), _nazwa(gmina)
    bledy, sprawdzone = [], []
    wynik = {"ok": True, "bledy": bledy, "sprawdzone": sprawdzone}
    if not m:
        return wynik

    def tutaj(x: dict) -> bool:
        j = [_nazwa(y) for y in str(x.get("jednostka") or "").strip("{}").split(",")]
        return _nazwa(x.get("city")) == m and (len(j) < 4 or ((not w or j[1] == w) and (not g or j[3] == g)))

    try:
        sprawdzone.append("miejscowosc")
        if m != g and not any(tutaj(x) for x in _szukaj(miejscowosc.strip())):
            gdzie = " w gminie " + re.sub(r"\s*\(.*", "", gmina) if g else " w tym województwie" if w else ""
            bledy.append({"k": "miejscowosc", "tekst": "nie ma takiej miejscowości" + gdzie})
            if ulica.strip():
                sprawdzone.append("ulica")
                bledy.append({"k": "ulica", "tekst": "bez poprawnej miejscowości nie da się potwierdzić adresu", "niepewne": True})
            return wynik
        nazwa, nr = rozbij(ulica)
        szukane = _slowa(nazwa)
        # we wsi bez ulic wpisuje się samą miejscowość i numer
        if not szukane or szukane <= _slowa(miejscowosc) or re.fullmatch(r"\d+\s?[a-zA-Z]?(/\w+)?", ulica.strip()):
            return wynik
        ta = lambda x: tutaj(x) and (szukane <= _slowa(x.get("street")) or (_slowa(x.get("street")) and _slowa(x.get("street")) <= szukane))
        punkty = [x for x in _szukaj(miejscowosc.strip() + ", " + nazwa + " " + nr) if ta(x) and _numer(x.get("number")) == nr] if nr else []
        sprawdzone.append("ulica")
        if punkty:
            kody = sorted({x.get("code") for x in punkty if x.get("code")})
            if kod.strip() and kody:
                sprawdzone.append("kod")
                if kod.strip() not in kody:
                    bledy.append({"k": "kod", "tekst": "ten adres ma kod " + " albo ".join(kody)})
        elif not any(ta(x) for x in _szukaj(miejscowosc.strip() + ", " + nazwa)):
            bledy.append({"k": "ulica", "tekst": "nie ma takiej ulicy w tej miejscowości"})
        elif nr:
            bledy.append({"k": "ulica", "tekst": "na tej ulicy nie ma numeru " + nr, "niepewne": True})
        else:
            bledy.append({"k": "ulica", "tekst": "brakuje numeru budynku"})
    except Exception:
        return {"ok": False, "bledy": [], "sprawdzone": []}
    return wynik
