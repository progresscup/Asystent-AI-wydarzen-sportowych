# -*- coding: utf-8 -*-
"""Kilka organizacji w jednym panelu: czyje pliki i konta obsługuje bieżące żądanie.

Pierwsza organizacja trzyma wszystko wprost w stan/, każda dodana w przełączniku ma swój stan/org/<numer bazy>/.
Numer przychodzi w ciasteczku „pc_org”, które ustawia js/store.js. Osobne są pisma oraz konta Fakturowni, Facebooka i Canvy.
Wspólne zostają Gmail, JEV i model AI, bo należą do osoby przy komputerze."""

import os
import re
import threading

STAN = os.path.join(os.path.dirname(os.path.abspath(__file__)), "stan")
_watek = threading.local()


def ustaw(nr: str) -> None:
    _watek.nr = nr if re.fullmatch(r"[A-Za-z0-9_-]{1,40}", nr or "") else ""


def z_ciasteczek(naglowek: str) -> None:
    m = re.search(r"(?:^|;\s*)pc_org=([^;]*)", naglowek or "")
    ustaw(m.group(1) if m else "")


def teraz() -> str:
    return getattr(_watek, "nr", "")


def plik(nazwa: str) -> str:
    return os.path.join(STAN, "org", teraz(), nazwa) if teraz() else os.path.join(STAN, nazwa)
