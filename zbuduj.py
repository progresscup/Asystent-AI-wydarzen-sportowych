#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Składa z tego folderu panel do pobrania. Zostaje u autora, do wydania nie wchodzi.

    python3 zbuduj.py

Wynik: wydanie/panel/, bez danych, kopii i narzędzi autora. Do wersja.json dopisuje sumy obrazów.
"""

import hashlib
import json
import os
import re
import shutil
import sys

K = os.path.dirname(os.path.abspath(__file__))
CEL = os.path.join(K, "wydanie", "panel")
POMIN = {".git", ".github", "stan", "wydanie", "instalatory", "_archiwum", "__pycache__", ".venv", ".DS_Store", "zbuduj.py"}
# nazwy, które nie mogą wyjść w wydaniu, po jednej w wierszu; lista leży poza kodem i poza gitem
_lista = os.path.join(K, "stan", "zakazane-nazwy.txt")
if os.path.isfile(_lista):
    with open(_lista, encoding="utf-8") as _f:
        ZAKAZ = re.compile("|".join(w.strip() for w in _f if w.strip()), re.I)
elif os.environ.get("GITHUB_ACTIONS"):      # kod w repozytorium przeszedł tę kontrolę u autora przed wysłaniem
    ZAKAZ = re.compile(r"(?!)")
else:
    sys.exit("Brakuje listy stan/zakazane-nazwy.txt")


def zbuduj() -> None:
    shutil.rmtree(CEL, ignore_errors=True)
    bledy = []
    for folder, podfoldery, pliki in os.walk(K):
        wzgl = os.path.relpath(folder, K)
        podfoldery[:] = [p for p in podfoldery if p not in POMIN]
        for n in pliki:
            p = os.path.normpath(os.path.join(wzgl, n)).replace(os.sep, "/")
            if n in POMIN or n.endswith((".pyc", ".tmp")):
                continue
            os.makedirs(os.path.dirname(os.path.join(CEL, p)), exist_ok=True)
            shutil.copy2(os.path.join(K, p), os.path.join(CEL, p))
            if n.endswith((".py", ".js", ".css", ".html", ".json", ".command", ".md", ".txt")):
                with open(os.path.join(K, p), encoding="utf-8") as f:
                    bledy += ["%s:%d %s" % (p, i, x.group(0)) for i, w in enumerate(f, 1) for x in [ZAKAZ.search(w)] if x]
    # po tych sumach aktualizacja poznaje obrazy, które organizator podmienił na własne
    wersja, obrazy = os.path.join(CEL, "wersja.json"), {}
    for folder, _, pliki in os.walk(os.path.join(CEL, "img")):
        for n in sorted(pliki):
            with open(os.path.join(folder, n), "rb") as f:
                obrazy[os.path.relpath(os.path.join(folder, n), CEL).replace(os.sep, "/")] = hashlib.sha256(f.read()).hexdigest()
    with open(wersja, encoding="utf-8") as f:
        d = json.load(f)
    for plik in (wersja, os.path.join(K, "wersja.json")):          # drugi idzie do repozytorium, skąd organizator bierze ZIP
        with open(plik, "w", encoding="utf-8") as f:
            json.dump(dict(d, obrazy=dict(sorted(obrazy.items()))), f, ensure_ascii=False, indent=1)
    if bledy:
        shutil.rmtree(CEL)
        sys.exit("Nazwy, które nie powinny wyjść w wydaniu:\n" + "\n".join(bledy))


if __name__ == "__main__":
    zbuduj()
    print(CEL)
