# -*- coding: utf-8 -*-
"""Krój z polskimi znakami do plików PDF: Arial albo DejaVu Sans z tego komputera."""

import os

import ai

KROJE = ["/System/Library/Fonts/Supplemental/Arial.ttf", "/Library/Fonts/Arial.ttf",
         "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/TTF/DejaVuSans.ttf",
         "C:/Windows/Fonts/arial.ttf", "/System/Library/Fonts/Supplemental/Arial Unicode.ttf"]


def _krój() -> str:
    for k in KROJE:
        if os.path.exists(k):
            return k
    raise ai.BladAI("Nie znalazłem kroju z polskimi znakami (Arial albo DejaVu Sans).")


def kroje_pdf() -> tuple:
    """Nazwy krojów z polskimi znakami, gotowe do użycia w reportlab: zwykły i gruby."""
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont
    kroj = _krój()
    gruby = kroj.replace("Arial.ttf", "Arial Bold.ttf").replace("arial.ttf", "arialbd.ttf").replace("DejaVuSans.ttf", "DejaVuSans-Bold.ttf")
    for nazwa, plik in (("PismoPL", kroj), ("PismoPL-B", gruby if os.path.exists(gruby) else kroj)):
        if nazwa not in pdfmetrics.getRegisteredFontNames():
            pdfmetrics.registerFont(TTFont(nazwa, plik))
    return "PismoPL", "PismoPL-B"
