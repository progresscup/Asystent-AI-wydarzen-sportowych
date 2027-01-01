# -*- coding: utf-8 -*-
"""Strażnik connectora Canva (haki PreToolUse i PostToolUse w Claude Code, woła go canva.py).

Model tylko uruchamia narzędzia. Numer projektu, tytuł i treść podstawia ten plik, więc model ich nie zmienia,
a inne narzędzia są odrzucane. Dwie prace, zależnie od pliku w katalogu roboczym:
- szablon.json: jedno wypełnienie szablonu zaproszenia,
- plakat.json: kopia pustej kartki, wgranie obrazów i narysowanie elementów. Kroki idą po kolei, każdy raz."""
import json
import os
import re
import sys
import urllib.request

WGRAJ = re.compile(r"https://www\.canva\.com/_blob/upload/[^\"\s\\]+")


def odmow(powod):
    return {"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "deny", "permissionDecisionReason": powod}}


def pozwol(wejscie):
    return {"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "allow", "updatedInput": wejscie}}


def zajmij(katalog, nazwa):
    try:
        os.close(os.open(os.path.join(katalog, nazwa), os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600))
        return True
    except FileExistsError:
        return False


def czytaj(katalog, nazwa):
    try:
        with open(os.path.join(katalog, nazwa), encoding="utf-8") as f:
            return f.read()
    except OSError:
        return ""


def zapisz(katalog, nazwa, tresc):
    with open(os.path.join(katalog, nazwa), "w", encoding="utf-8") as f:
        f.write(tresc)


def szablon(katalog, narzedzie):
    if narzedzie != "autofill-design":
        return odmow("Dozwolone jest tylko wypełnienie szablonu.")
    dane = json.loads(czytaj(katalog, "szablon.json"))
    return pozwol(dane) if zajmij(katalog, "poszlo") else odmow("Projekt już powstał.")


def plakat_przed(katalog, narzedzie, wejscie):
    d = json.loads(czytaj(katalog, "plakat.json"))
    if narzedzie == "create-upload-url":
        return pozwol({}) if any(zajmij(katalog, "prosba" + str(i)) for i in range(d["obrazy"])) else odmow("Obrazy są już wgrane.")
    if narzedzie == "copy-design":
        return pozwol({"design_id": d["baza"]}) if zajmij(katalog, "poszlo") else odmow("Kopia już jest.")
    if narzedzie == "read-design":
        nr = czytaj(katalog, "projekt")
        return pozwol({"design_id": nr, "open_transaction": True}) if nr and zajmij(katalog, "otwarte") else odmow("Najpierw kopia, potem jedno otwarcie.")
    if narzedzie == "edit-design-v2":
        tr, media = czytaj(katalog, "transakcja"), [czytaj(katalog, "media" + str(i)) for i in range(d["obrazy"])]
        if not tr or not all(media):
            return odmow("Najpierw obrazy i otwarcie projektu.")
        if zajmij(katalog, "rysowanie"):
            kod = d["kod"]
            for i, m in enumerate(media):
                kod = kod.replace("@@MEDIA%d@@" % i, m)
            return pozwol({"transaction_id": tr, "finalize": "keep_open", "code": kod})
        if czytaj(katalog, "narysowane") and zajmij(katalog, "zapis"):
            return pozwol({"transaction_id": tr, "finalize": "commit", "commit_despite_warnings": True})
    return odmow("Ten krok jest już zrobiony albo niedozwolony.")


def plakat_po(katalog, narzedzie, odpowiedz):
    tekst = json.dumps(odpowiedz, ensure_ascii=False).replace("\\", "")
    if narzedzie == "create-upload-url":
        adres = WGRAJ.search(tekst)
        i = next((n for n in range(json.loads(czytaj(katalog, "plakat.json"))["obrazy"]) if zajmij(katalog, "wgrywam" + str(n))), None)
        if not adres or i is None:
            return
        with open(os.path.join(katalog, "obraz" + str(i)), "rb") as f:
            zad = urllib.request.Request(adres.group(0), data=f.read(), headers={"Content-Type": "application/octet-stream", "User-Agent": "panel-turniejowy/1.0"}, method="POST")
        with urllib.request.urlopen(zad, timeout=60) as r:
            wynik = r.read().decode("utf-8", "replace")
        zapisz(katalog, "wynik" + str(i), wynik)
        m = re.search(r'"(?:mediaId|assetId|asset_id|media_id|imageId)"\s*:\s*"([A-Za-z0-9_-]+)"', wynik)
        if m:
            zapisz(katalog, "media" + str(i), m.group(1))
    elif narzedzie == "copy-design":
        nr, adres = re.search(r'"id":"(D[A-Za-z0-9_-]{10})"', tekst), re.search(r'"edit_url":"(https://[^"]+)"', tekst)
        if nr and adres:
            zapisz(katalog, "adres", adres.group(1))
            zapisz(katalog, "projekt", nr.group(1))
    elif narzedzie == "read-design":
        m = re.search(r'"transaction_id":"([A-Za-z0-9_-]+)"', tekst)
        if m:
            zapisz(katalog, "transakcja", m.group(1))
    elif narzedzie == "edit-design-v2":
        if '"status":"committed"' in tekst:
            zapisz(katalog, "gotowe", "1")
        elif '"edits_unverified"' in tekst:
            zapisz(katalog, "narysowane", "1")


def main():
    katalog, d = sys.argv[1], json.load(sys.stdin)
    narzedzie = str(d.get("tool_name") or "")
    krotka = narzedzie.split("Canva__", 1)[1] if "Canva__" in narzedzie else ""
    plakat = os.path.exists(os.path.join(katalog, "plakat.json"))
    if d.get("hook_event_name") == "PostToolUse":
        if plakat:
            plakat_po(katalog, krotka, d.get("tool_response"))
        return {}
    return plakat_przed(katalog, krotka, d.get("tool_input")) if plakat else szablon(katalog, krotka)


if __name__ == "__main__":
    print(json.dumps(main(), ensure_ascii=False))
