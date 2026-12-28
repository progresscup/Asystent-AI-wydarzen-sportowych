# -*- coding: utf-8 -*-
"""Droga z ośrodka na boisko w kilometrach. Współrzędne podaje OpenStreetMap (nominatim), trasę samochodem OSRM.

Wychodzą tylko adres ośrodka i miejsce turnieju. Gdy mapa zna samą miejscowość, a nie konkretne miejsce, wyniku nie ma:
odległość od środka miasta nie jest odległością od boiska."""

from __future__ import annotations

import json
import re
import shutil
import subprocess
import threading
import time
import urllib.parse

import siec

BLOKADA = threading.Lock()
_ostatnio = [0.0]
_pamiec: dict = {}


def pobierz(url: str) -> str:
    """Zasady OpenStreetMap: program podaje swoją nazwę i nie udaje przeglądarki."""
    o = siec.przegladarka()
    o.addheaders = [("User-Agent", "panel-turniejowy/1.0"), ("Accept-Language", "pl")]
    try:
        b, _, n = siec.bajty(url, 1_000_000, 12, o)
        return siec.tekst(b, n)
    except OSError:
        # Python z macOS nie zna TLS 1.3, którego wymaga OSRM; systemowy curl zna
        curl = shutil.which("curl")
        if not curl or not url.startswith("https://router.project-osrm.org/"):
            raise
        return subprocess.run([curl, "-sS", "--fail", "--proto", "=https", "-m", "12", "-A", "panel-turniejowy/1.0", url],
                              capture_output=True, text=True, timeout=15, check=True).stdout


def _szukaj(q: str):
    """(szerokość, długość) konkretnego miejsca albo None. Nominatim pozwala na jedno pytanie na sekundę."""
    if q in _pamiec:
        return _pamiec[q]
    with BLOKADA:
        time.sleep(max(0.0, 1.1 - (time.time() - _ostatnio[0])))
        try:
            d = json.loads(pobierz("https://nominatim.openstreetmap.org/search?" + urllib.parse.urlencode({"format": "json", "limit": 1, "q": q})))
        except Exception:
            return None
        finally:
            _ostatnio[0] = time.time()
    # od 26 w górę: ulica, budynek, obiekt; niżej są miejscowości, gminy i dzielnice
    w = (float(d[0]["lat"]), float(d[0]["lon"])) if d and int(d[0].get("place_rank") or 0) >= 26 else None
    _pamiec[q] = w
    return w


def _punkt(adres: str, nazwa: str = ""):
    czesci = [c.strip() for c in re.split(r"[,;\n]", re.sub(r"\b(?:ul|al|pl|os)\.\s*", "", adres or "")) if c.strip()]
    if not czesci:
        return None
    miasto = re.sub(r"\b\d{2}-\d{3}\b\s*", "", czesci[-1]).strip()
    proby = [", ".join(czesci)]
    if len(czesci) > 1:
        proby += [c + ", " + miasto for c in czesci[:-1]]
    # mapa zwykle nie zna słowa „Kompleks” albo „Obiekt” przed nazwą
    proby += [c.split(None, 1)[1] + ", " + miasto for c in czesci[:-1] if len(c.split()) > 1 and not re.search(r"\d", c)]
    if nazwa:
        proby.append(nazwa + ", " + miasto)
    for q in list(dict.fromkeys(proby))[:5]:
        w = _szukaj(q[:200])
        if w:
            return w
    return None


def droga(adres: str, nazwa: str, boisko: str) -> str:
    """Np. „3,4 km” albo pusty tekst, gdy nie da się tego ustalić."""
    a = _punkt(adres, nazwa) if adres and boisko else None
    b = _punkt(boisko) if a else None
    if not a or not b:
        return ""
    try:
        d = json.loads(pobierz("https://router.project-osrm.org/route/v1/driving/%f,%f;%f,%f?overview=false" % (a[1], a[0], b[1], b[0])))
        km = float(d["routes"][0]["distance"]) / 1000
    except Exception:
        return ""
    if km > 150:      # pomylone miejsce o tej samej nazwie
        return ""
    return (str(max(100, round(km * 10) * 100)) + " m") if km < 0.95 else (str(round(km, 1)).replace(".", ",").removesuffix(",0") + " km")
