# -*- coding: utf-8 -*-
"""Zdjęcia i logotypy wgrane w panelu.

Pamięć przeglądarki mieści około 5 MB, więc obrazy leżą na dysku w stan/obrazy/, a panel trzyma
sam adres /api/obraz?id=... Przy pobraniu strony turnieju obrazy wchodzą do środka pliku HTML.
"""

from __future__ import annotations

import base64
import os
import re
import uuid

import ai

KATALOG = os.path.join(os.path.dirname(os.path.abspath(__file__)), "stan", "obrazy")
TYPY = {"image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/svg+xml": "svg"}
LIMIT = 6 * 1024 * 1024


def zapisz(dane_url: str) -> str:
    m = re.match(r"data:([a-z+/]+);base64,(.+)$", str(dane_url or ""), re.S)
    if not m or m.group(1) not in TYPY:
        raise ai.BladAI("To nie jest obraz PNG, JPG, WEBP ani SVG.")
    bajty = base64.b64decode(m.group(2))
    if len(bajty) > LIMIT:
        raise ai.BladAI("Obraz jest za duży. Limit to 6 MB.")
    os.makedirs(KATALOG, exist_ok=True)
    nazwa = uuid.uuid4().hex[:16] + "." + TYPY[m.group(1)]
    with open(os.path.join(KATALOG, nazwa), "wb") as f:
        f.write(bajty)
    return "/api/obraz?id=" + nazwa


def odczyt(nazwa: str):
    """(typ, bajty) albo None."""
    if not re.fullmatch(r"[0-9a-f]{16}\.(png|jpg|webp|svg)", str(nazwa or "")):
        return None
    sciezka = os.path.join(KATALOG, nazwa)
    if not os.path.exists(sciezka):
        return None
    with open(sciezka, "rb") as f:
        return next(k for k, v in TYPY.items() if v == nazwa.rsplit(".", 1)[1]), f.read()
