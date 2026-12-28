# -*- coding: utf-8 -*-
"""Formularze rozłożone na pola, zanim ktoś kliknie.

Gdy panel znajdzie formularz urzędu albo wzór z naboru, od razu rozkłada go w tle. Przycisk „Wypełnij” otwiera
wtedy gotowe pola. Rozłożony formularz leży w pismach organizacji, więc praca w tle musi wiedzieć, czyje to pisma.
"""

from __future__ import annotations

import threading
import time
from concurrent.futures import ThreadPoolExecutor

import org
import pismo

KOLEJKA = ThreadPoolExecutor(max_workers=3)
BLOKADA = threading.Lock()
ZAMKI: dict = {}           # (organizacja, klucz, url) -> zamek: kliknięcie w trakcie czeka na wynik, a nie rozkłada drugi raz
W_TOKU: set = set()
NIEUDANE: dict = {}        # ten sam klucz -> czas; ponawia się po godzinie albo po kliknięciu
PONOW_S = 3600


def _k(klucz: str, url: str) -> tuple:
    return (org.teraz(), klucz, url)


def otworz(klucz: str, url: str, rozloz) -> dict:
    """Formularz z polami. Raz zaczęty otwiera się z tym, co już wpisano; rozloz() działa tylko za pierwszym razem."""
    with BLOKADA:
        zamek = ZAMKI.setdefault(_k(klucz, url), threading.Lock())
    with zamek:
        gotowy = pismo.z_patronatu(klucz, url)
        w = pismo.opis(gotowy) if gotowy else rozloz()
        NIEUDANE.pop(_k(klucz, url), None)
        return w


def stany(klucz: str, adresy: list) -> dict:
    """{url: "gotowe" | "trwa" | ""}"""
    gotowe = pismo.z_patronatow(klucz) if adresy else set()
    return {u: "gotowe" if u in gotowe else "trwa" if _k(klucz, u) in W_TOKU else "" for u in adresy}


def zlec(klucz: str, prace: list) -> None:
    """prace: [(url, rozloz)]. Rusza tylko to, czego jeszcze nie ma."""
    stan = stany(klucz, [u for u, _ in prace])
    nr = org.teraz()
    for url, rozloz in prace:
        k = _k(klucz, url)
        with BLOKADA:
            if stan[url] or k in W_TOKU or time.time() - NIEUDANE.get(k, 0) < PONOW_S:
                continue
            W_TOKU.add(k)

        def praca(url=url, rozloz=rozloz, k=k):
            org.ustaw(nr)
            try:
                otworz(klucz, url, rozloz)
            except Exception as e:           # powód zobaczy ten, kto kliknie „Wypełnij”
                NIEUDANE[k] = time.time()
                print("Formularz w tle: " + type(e).__name__ + ": " + str(e)[:160])
            finally:
                with BLOKADA:
                    W_TOKU.discard(k)
        KOLEJKA.submit(praca)
