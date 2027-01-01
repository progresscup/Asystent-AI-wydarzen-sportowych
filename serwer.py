#!/usr/bin/env python3
"""Serwer panelu turniejowego (open source, dla organizatorów turniejów).

Serwuje panel z tego folderu i robi to, czego przeglądarka sama nie zrobi:
- /api/konkursy: otwarte nabory z gminy, powiatu, województwa i całej Polski (konkursy.py).
  Odczyt trzymany sześć godzin, ?odswiez=1 wymusza nowy. /api/obszary: powiaty i gminy do wyboru.
- /api/patronaty: formularze i zasady patronatu wójta, starosty, marszałka, ministra i PZPN (patronaty.py).
- /api/adres: czy adres z profilu istnieje, /api/siedziba: jego gmina, powiat i województwo (adres.py).
- /api/krs: publiczny odpis z rejestru (krs.py).
- /api/ai, /api/jev, /api/pismo/*, /api/pola, /api/strona, /api/blok, /api/dopasuj, /api/tlumacz:
  praca modelu AI przez CLI na tym komputerze.
- /api/dyplom, /api/obraz, /api/fakturownia: pliki dyplomów, zdjęcia i połączenie z Fakturownią.
- /api/dokument, /api/qr, /api/canva: PDF regulaminu, harmonogramu i organizera, kod QR i projekt w Canvie.
- /api/aktualizacja: czy jest nowa wersja i jej wgranie, /api/pytanie: odpowiedź bohatera z danych panelu i dokumentów marki, /api/wiedza: które foldery przeszukuje.
- /api/kopia: kopia bazy panelu w stan/kopie, robiona sama po każdej zmianie.

Dane panelu siedzą w przeglądarce (localStorage). Serwer zapisuje tylko to, co leży w folderze stan/.

Uruchomienie: python3 serwer.py [port]   (domyślnie 8790, tak jak w start.command)
"""
import html
import http.server
import json
import os
import re
import socketserver
import sys
import time
import urllib.parse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import aktualizacja  # nowa wersja panelu
import ai          # wybór modelu: Claude Code albo Codex przez CLI, albo własny model
import jev         # kontrola, czy tekst robi to, o co prosi zlecenie
import miejscowosci  # województwo klubu z nazwy miejscowości
import zasady_ai   # zasady harmonogramu zapisane własnymi słowami
import pola_ai     # pomoc AI przy polach profilu
import adres       # czy adres z profilu istnieje
import krs         # kto podpisuje pisma: publiczny odpis KRS
import obrazy   # zdjęcia i logotypy na dysku
import dyplom   # dyplomy na wgranym PDF-ie
import jezyki      # wersje językowe interfejsu
import dokument    # PDF i PPTX regulaminu, harmonogramu i organizera
import druk
import formularze  # formularze zgłoszeniowe w Google
import org
import canva       # te same dokumenty jako projekt w Canvie użytkownika
import strona_ai   # pomoc AI przy blokach strony z wynikami
import obszary     # województwa, powiaty i gminy
import asystent    # wnioski i pisma rozłożone na pola
import konkursy    # otwarte nabory
import dopasowanie
import nabor
import osrodek     # dane ośrodka noclegowego z linku
import herby       # herby drużyn z internetu
import czemu_ai    # 5 razy dlaczego w Usprawnieniach
import patronaty
import wniosek_ocena
import historia
import pismo
import fakturownia
import facebook
import mail_ai
import poczta      # wysyłka maili przez connector Gmaila
import partner_ai
import wiedza  # dokumenty marki i pamięć Claude dla bohatera
import pytanie_ai  # pytanie do bohatera „Na dziś”

KATALOG = os.path.dirname(os.path.abspath(__file__))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8790
KOPIE = os.path.join(KATALOG, "stan", "kopie")


def z_tego_komputera(adres):
    return adres in ("127.0.0.1", "::1", "::ffff:127.0.0.1")


def zapisz_json(sciezka, obiekt):
    """Zapis przez plik tymczasowy, żeby nikt nie przeczytał połowy pliku."""
    os.makedirs(os.path.dirname(sciezka), exist_ok=True)
    tymczasowy = sciezka + ".tmp"
    with open(tymczasowy, "w", encoding="utf-8") as f:
        json.dump(obiekt, f, ensure_ascii=False, indent=1)
    os.replace(tymczasowy, sciezka)


def zapisz_kopie(dane):
    """Cała baza panelu z przeglądarki, jeden plik na dzień. Zostaje czternaście ostatnich dni każdej bazy."""
    baza = dane.get("baza") if isinstance(dane, dict) else None
    if not isinstance(baza, dict) or not isinstance(baza.get("turnieje"), list):
        raise ValueError("to nie jest baza panelu")
    nr = re.sub(r"[^A-Za-z0-9_-]", "", str(baza.get("idBazy") or ""))[:40] or "baza"
    zapisz_json(os.path.join(KOPIE, f"{nr}-{time.strftime('%Y-%m-%d')}.json"), baza)
    for stary in sorted(f for f in os.listdir(KOPIE) if f.startswith(nr + "-") and f.endswith(".json"))[:-14]:
        os.remove(os.path.join(KOPIE, stary))
    return time.strftime("%Y-%m-%d %H:%M")


def ostatnia_kopia(z_baza):
    pliki = [os.path.join(KOPIE, f) for f in os.listdir(KOPIE) if f.endswith(".json")] if os.path.isdir(KOPIE) else []
    if not pliki:
        return {"ok": True}
    plik = max(pliki, key=os.path.getmtime)
    d = {"ok": True, "kiedy": time.strftime("%Y-%m-%d %H:%M", time.localtime(os.path.getmtime(plik)))}
    if z_baza:
        najnowsze = {}
        for p in sorted(pliki, key=os.path.getmtime):
            najnowsze[re.sub(r"-\d{4}-\d\d-\d\d\.json$", "", p)] = p
        with open(plik, encoding="utf-8") as f:
            d["baza"] = json.load(f)
        d["inne"], pierwsza = [], not d["baza"].get("osobno")      # pozostałe organizacje z przełącznika
        for p in sorted(najnowsze.values(), key=os.path.getmtime, reverse=True):
            if p == plik:
                continue
            with open(p, encoding="utf-8") as f:
                b = json.load(f)
            if b.get("osobno") or not pierwsza:
                pierwsza = pierwsza or not b.get("osobno")
                d["inne"].append(b)
    return d


class Uchwyt(http.server.SimpleHTTPRequestHandler):
    # Windows bierze typy z rejestru, a tam .js i .css bywają zwykłym tekstem
    extensions_map = dict(http.server.SimpleHTTPRequestHandler.extensions_map, **{
        ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".woff2": "font/woff2"})

    def parse_request(self):
        ok = super().parse_request()
        org.z_ciasteczek(self.headers.get("Cookie", "") if ok else "")
        return ok

    def __init__(self, *a, **kw):
        super().__init__(*a, directory=KATALOG, **kw)

    def log_message(self, *a):
        pass

    def translate_path(self, path):
        """Folder stan/ (klucze, kopie, dokumenty) nie wychodzi jako plik, także pod adresem w rodzaju /%73tan/ albo z wielką literą."""
        plik = super().translate_path(path)
        czesci = os.path.relpath(os.path.realpath(plik), os.path.realpath(KATALOG)).split(os.sep)
        return os.path.join(KATALOG, "nie-ma-takiego-pliku") if czesci[0].lower() == "stan" or czesci[0] == ".." else plik

    def end_headers(self):
        """Panel jest w budowie, więc pliki nie mogą siedzieć w cache przeglądarki.
        Bez tego po zmianie w kodzie widać starą wersję i szuka się błędu, którego nie ma."""
        sciezka = self.path.split("?", 1)[0]
        if sciezka.endswith((".js", ".css", ".html")) or sciezka.endswith("/"):
            self.send_header("Cache-Control", "no-store, must-revalidate")
        super().end_headers()

    def _json(self, kod, dane):
        tresc = json.dumps(dane, ensure_ascii=False).encode("utf-8")
        self.send_response(kod)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(tresc)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(tresc)

    def do_GET(self):
        sciezka, _, zapytanie = self.path.partition("?")
        if sciezka in ("/", "/index.html"):
            with open(os.path.join(KATALOG, "index.html"), encoding="utf-8") as f:
                return self._plik(f.read().encode("utf-8"), "text/html; charset=utf-8", "index.html", False)
        if sciezka.startswith("/api/druk/"):
            widok = druk.strona(sciezka.rsplit("/", 1)[-1]) if z_tego_komputera(self.client_address[0]) else None
            if widok is None:
                return self._json(404, {"ok": False, "blad": "nieznany adres"})
            b = widok.encode("utf-8", "replace")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Security-Policy", "script-src 'none'; connect-src 'none'; frame-src 'none'; form-action 'none'")
            self.send_header("Content-Length", str(len(b)))
            self.end_headers()
            return self.wfile.write(b)
        if sciezka in ("/api/konkursy", "/api/obszary"):
            if not z_tego_komputera(self.client_address[0]):
                return self._json(403, {"ok": False, "blad": "nabory odpowiadają tylko temu komputerowi"})
            q = {k: v[0] for k, v in urllib.parse.parse_qs(zapytanie).items()}
            try:
                if sciezka == "/api/obszary":
                    return self._json(200, dict(obszary.obszary(q.get("woj", ""), q.get("powiat", "")), ok=True))
                d = konkursy.konkursy(q.get("woj", ""), q.get("powiat", ""), q.get("gmina", ""), q.get("krs", ""),
                                      q.get("odswiez") == "1")
            except Exception as e:
                return self._json(502, {"ok": False, "blad": str(e)[:200] or "źródła nie odpowiedziały"})
            return self._json(200 if d.get("ok") else 502, d)
        if sciezka == "/api/ai":
            if not z_tego_komputera(self.client_address[0]) or self._obca_strona(False):
                return self._json(403, {"ok": False, "blad": "wybór modelu odpowiada tylko temu komputerowi"})
            return self._json(200, ai.stan("swiezo=1" in self.path))
        if sciezka == "/api/aktualizacja":
            if not z_tego_komputera(self.client_address[0]) or self._obca_strona(False):
                return self._json(403, {"ok": False, "blad": "aktualizacja odpowiada tylko temu komputerowi"})
            return self._json(200, dict(aktualizacja.stan(), ok=True))
        if sciezka == "/api/wiedza":
            if not z_tego_komputera(self.client_address[0]) or self._obca_strona(False):
                return self._json(403, {"ok": False, "blad": "foldery odpowiadają tylko temu komputerowi"})
            return self._json(200, wiedza.stan())
        if sciezka == "/api/asystent":
            return self._json(200, {"ok": True, "rodzaje": asystent.rodzaje()})
        if sciezka == "/api/pola":
            return self._json(200, {"ok": True, "pola": pola_ai.lista()})
        if sciezka == "/api/jezyk":
            j = (urllib.parse.parse_qs(zapytanie).get("j") or ["pl"])[0]
            return self._json(200, dict(jezyki.stan(j), ok=True))
        if sciezka == "/api/pismo":
            if not z_tego_komputera(self.client_address[0]):
                return self._json(403, {"ok": False, "blad": "pisma odpowiadają tylko temu komputerowi"})
            q = urllib.parse.parse_qs(zapytanie)
            try:
                nr = (q.get("id") or [""])[0]
                if q.get("zlozony"):
                    return self._plik(historia.plik(q["zlozony"][0])[0], "application/pdf", historia.plik(q["zlozony"][0])[1])
                return self._json(200, dict(pismo.opis(nr), ok=True) if nr else {"ok": True, "pisma": pismo.lista((q.get("typ") or ["wgrane"])[0])})
            except ai.BladAI as e:
                return self._json(200, {"ok": False, "blad": str(e)})
        if sciezka == "/api/obraz":
            o = obrazy.odczyt((urllib.parse.parse_qs(zapytanie).get("id") or [""])[0])
            if not o:
                return self._json(404, {"ok": False, "blad": "nie ma takiego obrazu"})
            self.send_response(200)
            self.send_header("Content-Type", o[0])
            self.send_header("Content-Length", str(len(o[1])))
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'")
            self.send_header("Cache-Control", "max-age=31536000, immutable")
            self.end_headers()
            self.wfile.write(o[1])
            return
        if sciezka == "/api/nabor":
            return self._nabor(urllib.parse.parse_qs(zapytanie))
        if sciezka == "/api/patronaty":
            return self._patronaty({k: v[0] for k, v in urllib.parse.parse_qs(zapytanie).items()})
        if sciezka == "/api/fakturownia":
            return self._fakturownia(urllib.parse.parse_qs(zapytanie))
        if sciezka == "/api/gmail":
            return self._gmail(True)
        if sciezka in ("/api/facebook", "/api/facebook/powrot"):
            return self._facebook({k: v[0] for k, v in urllib.parse.parse_qs(zapytanie).items()}, sciezka.endswith("powrot"))
        if sciezka in ("/api/canva", "/api/canva/powrot"):
            return self._canva({k: v[0] for k, v in urllib.parse.parse_qs(zapytanie).items()}, sciezka.endswith("powrot"))
        if sciezka == "/api/qr":
            try:
                return self._plik(dokument.qr((urllib.parse.parse_qs(zapytanie).get("t") or [""])[0]), "image/svg+xml", "qr.svg", False)
            except Exception as e:
                return self._json(400, {"ok": False, "blad": str(e)[:120]})
        if sciezka == "/api/dyplom":
            if not z_tego_komputera(self.client_address[0]):
                return self._json(403, {"ok": False, "blad": "wzory dyplomów odpowiadają tylko temu komputerowi"})
            nr = (urllib.parse.parse_qs(zapytanie).get("id") or [""])[0]
            if not nr:
                return self._json(200, {"ok": True, "kroje": dyplom.kroje()})
            try:
                return self._plik(dyplom.obraz(nr), "image/png", "wzor.png", False)
            except ai.BladAI as e:
                return self._json(404, {"ok": False, "blad": str(e)})
        if sciezka == "/api/adres":
            q = {k: v[0] for k, v in urllib.parse.parse_qs(zapytanie).items()}
            return self._json(200, adres.sprawdz(*(q.get(k, "")[:120] for k in ("miejscowosc", "ulica", "kod", "woj", "gmina"))))
        if sciezka == "/api/siedziba":
            q = {k: v[0] for k, v in urllib.parse.parse_qs(zapytanie).items()}
            return self._json(200, adres.siedziba(*(q.get(k, "")[:120] for k in ("miejscowosc", "ulica", "kod", "krs", "teryt"))))
        if sciezka == "/api/krs":
            q = urllib.parse.parse_qs(zapytanie)
            d = krs.odczyt((q.get("nr") or [""])[0], (q.get("osoba") or [""])[0], "1" in (q.get("odswiez") or []))
            if d.get("ok"):
                s = d.get("siedziba") or {}
                o = obszary.obszar(s.get("wojewodztwo", ""), s.get("powiat", ""), s.get("gmina", ""))
                d["obszar"] = {k: o[k] for k in ("wojewodztwo", "powiat", "gmina")}
            return self._json(200, d)
        if sciezka == "/api/jev-klucz":
            if not z_tego_komputera(self.client_address[0]):
                return self._json(403, {"ok": False, "blad": "konfigurator odpowiada tylko temu komputerowi"})
            return self._json(200, dict(jev.stan(), ok=True, ai=ai.stan()))
        if sciezka == "/api/kopia":
            if not z_tego_komputera(self.client_address[0]):
                return self._json(403, {"ok": False, "blad": "kopia odpowiada tylko temu komputerowi"})
            return self._json(200, ostatnia_kopia("baza=1" in zapytanie))
        if sciezka.startswith("/stan/"):
            return self._json(404, {"ok": False, "blad": "nieznany adres"})
        return super().do_GET()

    def do_POST(self):
        sciezka, _, zapytanie = self.path.partition("?")
        if sciezka.startswith("/api/pismo/"):
            return self._pismo_post(sciezka.rsplit("/", 1)[-1])
        if sciezka == "/api/nabor":
            return self._nabor(None)
        if sciezka == "/api/formularze":
            return self._formularze()
        if sciezka == "/api/patronaty":
            return self._patronaty(None)
        if sciezka == "/api/fakturownia":
            return self._fakturownia(None)
        if sciezka == "/api/gmail":
            return self._gmail(False)
        if sciezka == "/api/facebook":
            return self._facebook(None)
        if sciezka == "/api/canva":
            return self._canva(None)
        if sciezka in ("/api/ai", "/api/jev", "/api/magazyn-ilosci", "/api/pola", "/api/mail", "/api/profil-ocena", "/api/historia", "/api/partner", "/api/jev-klucz", "/api/dopasuj", "/api/tlumacz", "/api/blok",
                       "/api/strona", "/api/obraz", "/api/dyplom/wgraj", "/api/dyplom/pdf", "/api/dyplom/usun", "/api/dokument", "/api/druk", "/api/zasady", "/api/miejscowosci", "/api/osrodek", "/api/herby", "/api/czemu", "/api/pytanie", "/api/wiedza", "/api/aktualizacja"):
            return self._ai_post(sciezka)
        if sciezka != "/api/kopia":
            return self._json(404, {"ok": False, "blad": "nieznany adres"})
        if not z_tego_komputera(self.client_address[0]):
            return self._json(403, {"ok": False, "blad": "ten adres odpowiada tylko temu komputerowi"})
        try:
            dl = int(self.headers.get("Content-Length", 0))
            dane = json.loads(self.rfile.read(dl).decode("utf-8"))
            kiedy = zapisz_kopie(dane)
        except Exception as e:
            return self._json(400, {"ok": False, "blad": type(e).__name__ + ": " + str(e)[:200]})
        return self._json(200, {"ok": True, "kiedy": kiedy})

    def _pismo_post(self, akcja):
        """Pisma wgrane i pisane od zera: wgraj, nowe, wartosci, wypelnij, podglad, pdf, usun. Tylko z tego komputera."""
        if not z_tego_komputera(self.client_address[0]):
            return self._json(403, {"ok": False, "blad": "pisma odpowiadają tylko temu komputerowi"})
        try:
            dl = int(self.headers.get("Content-Length", 0))
            if dl > 25 * 1024 * 1024:
                return self._json(413, {"ok": False, "blad": "plik za duży"})
            dane = json.loads(self.rfile.read(dl).decode("utf-8") or "{}")
        except Exception as e:
            return self._json(400, {"ok": False, "blad": "zły JSON: " + str(e)[:120]})
        try:
            if akcja == "wgraj":
                return self._json(200, dict(pismo.wgraj(dane), ok=True))
            if akcja == "wartosci":
                return self._json(200, pismo.zapisz_wartosci(dane.get("id"), dane.get("wartosci") or {}, dane))
            if akcja == "nowe":
                return self._json(200, dict(pismo.nowe(dane), ok=True))
            if akcja == "wypelnij":
                return self._json(200, dict(pismo.wypelnij(dane), ok=True))
            if akcja == "www":
                return self._json(200, dict(pismo.z_internetu(dane.get("adres")), ok=True))
            if akcja == "zloz":
                return self._json(200, dict(historia.zloz(dane), ok=True))
            if akcja == "zlozone":
                if dane.get("usun"):
                    historia.usun(str(dane["usun"]))
                return self._json(200, {"ok": True, "zlozone": historia.lista()})
            if akcja == "ocena":
                return self._json(200, dict(wniosek_ocena.ocen(dane), ok=True))
            if akcja == "podglad":
                return self._json(200, dict(pismo.podglad(dane), ok=True))
            if akcja == "usun":
                pismo.usun(dane.get("id"))
                return self._json(200, {"ok": True})
            if akcja == "pdf":
                bajty, nazwa = pismo.pdf(dane)
                return self._plik(bajty, "application/pdf" if nazwa.endswith(".pdf") else
                                  "application/vnd.openxmlformats-officedocument.wordprocessingml.document", nazwa)
            return self._json(404, {"ok": False, "blad": "nieznana akcja"})
        except ai.BladAI as e:
            return self._json(200, {"ok": False, "blad": str(e)})
        except Exception as e:
            return self._json(500, {"ok": False, "blad": type(e).__name__ + ": " + str(e)[:200]})

    def _plik(self, bajty, typ, nazwa, pobierz=True):
        self.send_response(200)
        self.send_header("Content-Type", typ)
        self.send_header("Content-Disposition", ("attachment" if pobierz else "inline") + "; filename*=UTF-8''" + urllib.parse.quote(nazwa))
        self.send_header("Content-Length", str(len(bajty)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(bajty)

    def _patronaty(self, q):
        """Patronaty: odczyt i pobranie pliku (GET), szukanie i otwarcie formularza (POST). Host i typ treści jak w fakturach."""
        host = (self.headers.get("Host") or "").rsplit(":", 1)[0]
        if not z_tego_komputera(self.client_address[0]) or host not in ("localhost", "127.0.0.1", "[::1]"):
            return self._json(403, {"ok": False, "blad": "patronaty odpowiadają tylko temu komputerowi"})
        try:
            if q is not None:
                if q.get("nr"):
                    b, nazwa = patronaty.plik(q.get("klucz", ""), q["nr"])
                    return self._plik(b, "application/pdf" if nazwa.endswith(".pdf") else "application/octet-stream", nazwa)
                return self._json(200, patronaty.stan(q))
            if not (self.headers.get("Content-Type") or "").startswith("application/json"):
                return self._json(415, {"ok": False, "blad": "oczekuję JSON"})
            dane = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))).decode("utf-8") or "{}")
            return self._json(200, dict(patronaty.wypelnij(dane), ok=True) if dane.get("nr") else patronaty.stan(dane, True))
        except ai.BladAI as e:
            return self._json(200, {"ok": False, "blad": str(e)})
        except Exception as e:
            return self._json(500, {"ok": False, "blad": type(e).__name__ + ": " + str(e)[:160]})

    def _formularze(self):
        """Formularze Google: skrypt, połączenie, tworzenie i odpowiedzi. Zabezpieczenie przed obcą stroną jak w fakturach."""
        host = (self.headers.get("Host") or "").rsplit(":", 1)[0]
        if not z_tego_komputera(self.client_address[0]) or host not in ("localhost", "127.0.0.1", "[::1]"):
            return self._json(403, {"ok": False, "blad": "formularze odpowiadają tylko temu komputerowi"})
        if not (self.headers.get("Content-Type") or "").startswith("application/json"):
            return self._json(415, {"ok": False, "blad": "oczekuję JSON"})
        try:
            dane = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))).decode("utf-8") or "{}")
            return self._json(200, dict(formularze.polecenie(dane) if dane.get("akcja") else formularze.stan(), ok=True))
        except ai.BladAI as e:
            return self._json(200, {"ok": False, "blad": str(e)})
        except Exception as e:
            return self._json(500, {"ok": False, "blad": type(e).__name__})

    def _nabor(self, q):
        """Nabór z linku: pobranie pliku (GET id, nr), stan wielu naborów, rozłożenie i otwarcie wzoru (POST). Host i typ treści jak w fakturach."""
        host = (self.headers.get("Host") or "").rsplit(":", 1)[0]
        if not z_tego_komputera(self.client_address[0]) or host not in ("localhost", "127.0.0.1", "[::1]"):
            return self._json(403, {"ok": False, "blad": "nabory odpowiadają tylko temu komputerowi"})
        try:
            if q is not None:
                b, nazwa = nabor.plik((q.get("id") or [""])[0], (q.get("nr") or [""])[0])
                return self._plik(b, "application/pdf" if nazwa.endswith(".pdf") else "application/octet-stream", nazwa)
            if not (self.headers.get("Content-Type") or "").startswith("application/json"):
                return self._json(415, {"ok": False, "blad": "oczekuję JSON"})
            dane = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))).decode("utf-8") or "{}")
            if dane.get("nr"):
                return self._json(200, dict(nabor.wypelnij(dane), ok=True))
            return self._json(200, nabor.stan([str(x) for x in dane["stan"]]) if "stan" in dane else nabor.rozloz(dane))
        except ai.BladAI as e:
            return self._json(200, {"ok": False, "blad": str(e)})
        except Exception as e:
            return self._json(500, {"ok": False, "blad": type(e).__name__ + ": " + str(e)[:160]})

    def _fakturownia(self, q):
        """Faktury. Poza adresem sprawdzamy nazwę hosta i typ treści: obca strona otwarta w przeglądarce
        nie może ani odczytać faktur, ani wystawić dokumentu."""
        host = (self.headers.get("Host") or "").rsplit(":", 1)[0]
        if not z_tego_komputera(self.client_address[0]) or host not in ("localhost", "127.0.0.1", "[::1]"):
            return self._json(403, {"ok": False, "blad": "faktury odpowiadają tylko temu komputerowi"})
        try:
            if q is not None:
                if q.get("pdf"):
                    return self._plik(fakturownia.pdf(q["pdf"][0]), "application/pdf", "faktura-" + q["pdf"][0] + ".pdf", False)
                if q.get("lista"):
                    return self._json(200, dict(fakturownia.lista((q.get("okres") or [""])[0], bool(q.get("koszty"))), ok=True))
                return self._json(200, dict(fakturownia.stan(), ok=True))
            if not (self.headers.get("Content-Type") or "").startswith("application/json"):
                return self._json(415, {"ok": False, "blad": "oczekuję JSON"})
            dane = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))).decode("utf-8") or "{}")
            akcje = {"podepnij": lambda: fakturownia.zapisz(dane), "odlacz": fakturownia.odlacz,
                     "wystaw": lambda: fakturownia.wystaw(dane), "zaplata": lambda: fakturownia.oplacona(dane.get("id"))}
            if dane.get("akcja") not in akcje:
                return self._json(400, {"ok": False, "blad": "nieznana akcja"})
            return self._json(200, dict(akcje[dane["akcja"]](), ok=True))
        except ai.BladAI as e:
            return self._json(200, {"ok": False, "blad": str(e)})
        except Exception as e:
            return self._json(500, {"ok": False, "blad": type(e).__name__})

    def _facebook(self, q, powrot=False):
        """Facebook: klucze, łączenie konta i zaplanowane posty. Zabezpieczenie przed obcą stroną jak w fakturach."""
        host = (self.headers.get("Host") or "").rsplit(":", 1)[0]
        if not z_tego_komputera(self.client_address[0]) or host not in ("localhost", "127.0.0.1", "[::1]"):
            return self._json(403, {"ok": False, "blad": "Facebook odpowiada tylko temu komputerowi"})
        if powrot:
            try:
                tekst = "Połączono stronę „" + facebook.powrot(q) + "”. Wróć do panelu, tę kartę możesz zamknąć."
            except ai.BladAI as e:
                tekst = str(e)
            except Exception as e:
                tekst = "Łączenie z Facebookiem nie wyszło (" + type(e).__name__ + ")."
            return self._plik(("<!doctype html><html lang='pl'><meta charset='utf-8'><title>Facebook</title><body style='font:18px/1.5 Arial,sans-serif;"
                               "display:grid;place-items:center;min-height:90vh;padding:24px'><p>" + html.escape(tekst) + "</p>").encode("utf-8"), "text/html; charset=utf-8", "facebook.html", False)
        try:
            if q is not None:
                return self._json(200, dict(facebook.stan(), powrot=facebook.adres_powrotu(PORT), ok=True))
            if not (self.headers.get("Content-Type") or "").startswith("application/json"):
                return self._json(415, {"ok": False, "blad": "oczekuję JSON"})
            dl = int(self.headers.get("Content-Length", 0))
            if dl > 16 * 1024 * 1024:
                return self._json(413, {"ok": False, "blad": "zdjęcie za duże"})
            dane = json.loads(self.rfile.read(dl).decode("utf-8") or "{}")
            akcje = {"zapisz": lambda: facebook.zapisz(dane), "polacz": lambda: facebook.polacz(PORT), "odlacz": facebook.odlacz, "strona": lambda: facebook.wybierz(dane.get("strona")),
                     "test": facebook.test, "zdjecie": lambda: facebook.zdjecie(dane), "zaplanuj": lambda: facebook.zaplanuj(dane), "cofnij": lambda: facebook.cofnij(dane),
                     "opublikowane": lambda: facebook.opublikowane(dane)}
            if dane.get("akcja") not in akcje:
                return self._json(400, {"ok": False, "blad": "nieznana akcja"})
            return self._json(200, dict(akcje[dane["akcja"]](), ok=True))
        except ai.BladAI as e:
            return self._json(200, {"ok": False, "blad": str(e)})
        except Exception as e:
            return self._json(500, {"ok": False, "blad": type(e).__name__})

    def _gmail(self, odczyt):
        """Gmail: konto, załączniki, wysyłka i kolejka automatu. Zabezpieczenie przed obcą stroną jak w fakturach."""
        host = (self.headers.get("Host") or "").rsplit(":", 1)[0]
        if not z_tego_komputera(self.client_address[0]) or host not in ("localhost", "127.0.0.1", "[::1]"):
            return self._json(403, {"ok": False, "blad": "Gmail odpowiada tylko temu komputerowi"})
        try:
            if odczyt:
                return self._json(200, dict(poczta.stan(), ok=True))
            if not (self.headers.get("Content-Type") or "").startswith("application/json"):
                return self._json(415, {"ok": False, "blad": "oczekuję JSON"})
            dl = int(self.headers.get("Content-Length", 0))
            if dl > 26 * 1024 * 1024:
                return self._json(413, {"ok": False, "blad": "Plik jest za duży. Gmail przyjmuje razem do 18 MB."})
            dane = json.loads(self.rfile.read(dl).decode("utf-8") or "{}")
            akcje = {"zapisz": lambda: poczta.zapisz(dane), "polacz": poczta.polacz, "odlacz": poczta.odlacz, "test": poczta.test, "zalacznik": lambda: poczta.zalacznik(dane),
                     "usun-zalacznik": lambda: poczta.usun_zalacznik(dane.get("id")), "do-mnie": lambda: poczta.do_mnie(dane), "wyslij": lambda: poczta.wyslij(dane),
                     "kolejka": lambda: poczta.ustaw_kolejke(dane), "zapomnij": lambda: poczta.zapomnij(dane.get("id"))}
            if dane.get("akcja") not in akcje:
                return self._json(400, {"ok": False, "blad": "nieznana akcja"})
            return self._json(200, dict(akcje[dane["akcja"]](), ok=True))
        except ai.BladAI as e:
            return self._json(200, {"ok": False, "blad": str(e)})
        except Exception as e:
            return self._json(500, {"ok": False, "blad": type(e).__name__})

    def _canva(self, q, powrot=False):
        """Canva: stan, klucze, łączenie konta i nowy projekt. Obca strona nie może tu nic wywołać (host i typ treści jak w fakturach)."""
        host = (self.headers.get("Host") or "").rsplit(":", 1)[0]
        if not z_tego_komputera(self.client_address[0]) or host not in ("localhost", "127.0.0.1", "[::1]"):
            return self._json(403, {"ok": False, "blad": "Canva odpowiada tylko temu komputerowi"})
        if powrot:
            try:
                canva.powrot(q)
                tekst = "Canva jest połączona. Wróć do panelu, tę kartę możesz zamknąć."
            except ai.BladAI as e:
                tekst = str(e)
            except Exception as e:
                tekst = "Łączenie z Canvą nie wyszło (" + type(e).__name__ + ")."
            return self._plik(("<!doctype html><html lang='pl'><meta charset='utf-8'><title>Canva</title><body style='font:18px/1.5 Arial,sans-serif;"
                               "display:grid;place-items:center;min-height:90vh;padding:24px'><p>" + html.escape(tekst) + "</p>").encode("utf-8"), "text/html; charset=utf-8", "canva.html", False)
        try:
            if q is not None:
                return self._json(200, dict(canva.stan(), powrot=canva.adres_powrotu(PORT), ok=True))
            if not (self.headers.get("Content-Type") or "").startswith("application/json"):
                return self._json(415, {"ok": False, "blad": "oczekuję JSON"})
            dane = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))).decode("utf-8") or "{}")
            akcje = {"zapisz": lambda: canva.zapisz(dane), "polacz": lambda: canva.polacz(PORT), "odlacz": canva.odlacz, "projekt": lambda: canva.projekt(dane),
                     "szablon": lambda: canva.z_szablonu(dane), "szablony": lambda: canva.zapisz_szablony(dane), "test": canva.test}
            if dane.get("akcja") not in akcje:
                return self._json(400, {"ok": False, "blad": "nieznana akcja"})
            return self._json(200, dict(akcje[dane["akcja"]](), ok=True))
        except ai.BladAI as e:
            return self._json(200, {"ok": False, "blad": str(e)})
        except Exception as e:
            return self._json(500, {"ok": False, "blad": type(e).__name__})

    def _obca_strona(self, post):
        """Adres własnego modelu decyduje, dokąd idzie treść, więc /api/ai nie przyjmuje zapytań z innych stron otwartych w przeglądarce."""
        host = (self.headers.get("Host") or "").rsplit(":", 1)[0]
        return host not in ("localhost", "127.0.0.1", "[::1]") or post and not (self.headers.get("Content-Type") or "").startswith("application/json")

    def _ai_post(self, sciezka):
        """Model AI, JEV, pomoc przy polach i tłumaczenia. Wołają program na tym komputerze, więc tylko lokalnie."""
        if not z_tego_komputera(self.client_address[0]):
            return self._json(403, {"ok": False, "blad": "ten adres odpowiada tylko temu komputerowi"})
        if sciezka in ("/api/ai", "/api/pytanie", "/api/wiedza", "/api/aktualizacja") and self._obca_strona(True):
            return self._json(403, {"ok": False, "blad": "ten adres odpowiada tylko panelowi"})
        try:
            dl = int(self.headers.get("Content-Length", 0))
            dane = json.loads(self.rfile.read(dl).decode("utf-8") or "{}")
        except Exception as e:
            return self._json(400, {"ok": False, "blad": "zły JSON: " + str(e)[:120]})
        try:
            if sciezka == "/api/ai":
                ai.zapisz(dane)
                return self._json(200, ai.stan())
            if sciezka == "/api/jev":
                return self._json(200, jev.sprawdz(dane.get("tekst", ""), dane.get("wymagania", [])))
            if sciezka == "/api/magazyn-ilosci":
                return self._json(200, dict(jev.zapotrzebowanie(dane), ok=True))
            if sciezka == "/api/jev-klucz":
                akcje = {"podepnij": lambda: jev.podepnij(dane.get("klucz")), "odlacz": jev.odlacz, "test": jev.test}
                if dane.get("akcja") not in akcje:
                    return self._json(400, {"ok": False, "blad": "nieznana akcja"})
                return self._json(200, dict(akcje[dane["akcja"]](), ok=True))
            if sciezka == "/api/mail":
                return self._json(200, dict({"post": mail_ai.napisz_post, "jezyk": mail_ai.jezyk}.get(dane.get("rodzaj"), mail_ai.napisz)(dane), ok=True))
            if sciezka == "/api/miejscowosci":
                return self._json(200, dict(miejscowosci.ustal(dane), ok=True))
            if sciezka == "/api/osrodek":
                return self._json(200, dict(osrodek.wejscie(dane), ok=True))
            if sciezka == "/api/wiedza":
                return self._json(200, wiedza.wejscie(dane))
            if sciezka == "/api/pytanie":
                return self._json(200, dict(pytanie_ai.wejscie(dane), ok=True))
            if sciezka == "/api/aktualizacja":
                try:
                    if dane.get("akcja") != "zainstaluj":
                        return self._json(200, dict(aktualizacja.stan(True), ok=True))
                    self._json(200, dict(aktualizacja.zainstaluj(), ok=True))
                    return aktualizacja.uruchom_ponownie()
                except aktualizacja.Blad as e:
                    return self._json(200, {"ok": False, "blad": str(e)})
            if sciezka == "/api/czemu":
                return self._json(200, dict(czemu_ai.wejscie(dane), ok=True))
            if sciezka == "/api/herby":
                return self._json(200, dict(herby.wejscie(dane), ok=True))
            if sciezka == "/api/zasady":
                return self._json(200, dict(zasady_ai.odczytaj(dane), ok=True))
            if sciezka == "/api/pola":
                return self._json(200, dict(pola_ai.popraw(dane), ok=True))
            if sciezka == "/api/profil-ocena":
                return self._json(200, dict(pola_ai.ocena_profilu(dane), ok=True))
            if sciezka == "/api/historia":
                return self._json(200, dict(pola_ai.historia(dane), ok=True))
            if sciezka == "/api/partner":
                return self._json(200, dict(partner_ai.punkty_styku(dane), ok=True))
            if sciezka == "/api/blok":
                return self._json(200, dict(strona_ai.popraw(dane), ok=True))
            if sciezka == "/api/strona":
                return self._json(200, dict(strona_ai.calosc(dane), ok=True))
            if sciezka == "/api/obraz":
                return self._json(200, {"ok": True, "adres": obrazy.zapisz(dane.get("dane"))})
            if sciezka == "/api/dyplom/wgraj":
                return self._json(200, dict(dyplom.wgraj(dane), ok=True))
            if sciezka == "/api/dyplom/usun":
                return self._json(200, dict(dyplom.usun(dane.get("id")), ok=True))
            if sciezka == "/api/dyplom/pdf":
                return self._plik(dyplom.pdf(dane), "application/pdf", "dyplomy.pdf")
            if sciezka == "/api/druk":
                try:
                    return self._plik(druk.pdf(dane.get("html"), PORT), "application/pdf", "druk.pdf")
                except druk.BrakPrzegladarki as e:
                    return self._json(200, {"ok": False, "brak": True, "blad": str(e)})
            if sciezka == "/api/dokument":
                if dane.get("format") == "pptx":
                    return self._plik(dokument.pptx(dane), canva.PPTX, "dokument.pptx")
                return self._plik(dokument.pdf(dane), "application/pdf", "dokument.pdf")
            if sciezka == "/api/tlumacz":
                return self._json(200, dict(jezyki.tlumacz(str(dane.get("j") or ""), dane.get("teksty") or []), ok=True))
            return self._json(200, dict(dopasowanie.dopasuj(dane), ok=True))
        except ai.BladAI as e:
            return self._json(200, {"ok": False, "blad": str(e)})
        except Exception as e:
            return self._json(500, {"ok": False, "blad": type(e).__name__ + ": " + str(e)[:200]})


def start():
    socketserver.ThreadingTCPServer.allow_reuse_address = True
    socketserver.ThreadingTCPServer.daemon_threads = True
    with socketserver.ThreadingTCPServer(("127.0.0.1", PORT), Uchwyt) as s:
        if poczta:
            poczta.start()
        print(f"Panel turniejowy: http://localhost:{PORT}/")
        try:
            s.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    start()
