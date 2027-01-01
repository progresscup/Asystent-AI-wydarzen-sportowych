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


def _z_kodu(t: str) -> dict | None:
    """Obszar pod nazwami ze spisu gmin dla kodu TERYT z geokodera."""
    import obszary
    woj = next((n for n, k in obszary.WOJEWODZTWA.items() if k == t[:2]), "")
    ze_spisu = lambda lista, kod: next((dict(x, etykieta=e) for x, e in zip(lista, obszary._etykiety(lista)) if x["kod"] == kod), None)
    p = ze_spisu(obszary._terc(t[:2]), t[2:4]) if woj else None
    g = ze_spisu(obszary._terc(t[:2], t[2:4]), t[4:6]) if p else None
    return {"wojewodztwo": woj, "powiat": p["etykieta"], "gmina": g["etykieta"], "miasto": g["rodzaj"] != "gmina wiejska"} if g else None


def siedziba(miejscowosc: str, ulica: str = "", kod: str = "", nr_krs: str = "", teryt: str = "") -> dict:
    """Województwo, powiat i gmina wnioskodawcy: z siedziby w KRS, a bez niej z adresu. teryt: gmina wybrana z `opcje`.
    {"ok", "obszar": {wojewodztwo, powiat, gmina} albo None, "opcje": [obszary z kodem, gdy miejscowości o tej nazwie jest kilka]}"""
    import krs
    import obszary
    wynik = lambda o=None, opcje=(): {"ok": True, "obszar": {k: o[k] for k in ("wojewodztwo", "powiat", "gmina")} if o else None, "opcje": list(opcje)}
    nic = {"ok": False, "obszar": None, "opcje": []}
    try:
        if teryt:
            return wynik(_z_kodu(teryt)) if re.fullmatch(r"\d{6}", teryt) else nic
        if nr_krs:
            s = krs.odczyt(nr_krs)
            if not s.get("ok") and not s.get("nieznany"):
                return nic      # rejestr milczy: nie zgadujemy z adresu
            s = s.get("siedziba") or {}
            o = obszary.obszar(s.get("wojewodztwo", ""), s.get("powiat", ""), s.get("gmina", "")) if s.get("gmina") else {}
            if o.get("gmi"):
                return wynik(o)
        m, kod = _nazwa(miejscowosc), kod.strip()
        if not m:
            return wynik()
        tu = lambda l: {x["teryt"][:6]: x for x in l if _nazwa(x.get("city")) == m and len(str(x.get("teryt") or "")) >= 6}
        nazwa, nr = rozbij(ulica)
        sam = re.fullmatch(r"\d+\s?[a-zA-Z]?(/\w+)?", ulica.strip())
        punkty = _szukaj(miejscowosc.strip() + (" " + ulica.strip() if sam else ", " + nazwa + " " + nr)) if sam or (nazwa and nr) else []
        k = tu([x for x in punkty if not kod or x.get("code") == kod])
        if len(k) != 1:
            k = k or tu(_szukaj(miejscowosc.strip()))
            jedn = {t: [_nazwa(y) for y in str(x.get("jednostka") or "").strip("{}").split(",")] for t, x in k.items()}
            # miasto wygrywa z wsiami o tej samej nazwie; przy wsi, nawet siedzibie gminy, wybiera organizator
            miasta = [t for t in k if len(k) > 1 and jedn[t][-1] == m and (_z_kodu(t) or {}).get("miasto")]
            if len(miasta) == 1:
                k = {miasta[0]: 1}
        if len(k) == 1:
            return wynik(_z_kodu(next(iter(k))))
        return wynik(None, [{"teryt": t, "wojewodztwo": j[1], "powiat": j[2], "gmina": str(k[t].get("jednostka")).strip("{}").split(",")[3]}
                            for t, j in sorted(jedn.items()) if len(j) == 4] if k else [])
    except Exception:
        return nic
