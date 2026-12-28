# -*- coding: utf-8 -*-
"""Wysyłka maili ze ścieżki przez Gmaila: ręczna i automatyczna.

Domyślnie przez connector Gmail na koncie Claude użytkownika (gmail.json: „przez”): program Claude Code woła narzędzie send_message,
a treść podstawia poczta_hak.py, więc model jej nie dotyka. Zapasowo SMTP: adres i hasło do aplikacji Google (16 liter, https://support.google.com/accounts/answer/185833), serwer smtp.gmail.com.
Każdy odbiorca dostaje osobny mail, więc nikt nie widzi cudzych adresów. Dane logowania leżą w stan/gmail.json, a kolejka
i spis wysłanych w stan/poczta.json (pliki tylko dla właściciela, poza gitem).

Panel przysyła gotowe maile z godziną. Wątek serwera wysyła je sam, także przy zamkniętej przeglądarce, ale serwer panelu musi działać.
Mail, którego godzina minęła przy wyłączonym komputerze, wychodzi jeszcze tego samego dnia, później już nie.
Ten sam krok nigdy nie idzie dwa razy na ten sam adres.
"""

from __future__ import annotations

import base64
import binascii
import json
import mimetypes
import os
import re
import shlex
import shutil
import smtplib
import ssl
import subprocess
import sys
import tempfile
import threading
import time
import uuid
from email.message import EmailMessage
from email.utils import formataddr, formatdate, make_msgid

import ai
from ai import BladAI

STAN = os.path.join(os.path.dirname(os.path.abspath(__file__)), "stan")
KONTO, KOLEJKA, PLIKI = os.path.join(STAN, "gmail.json"), os.path.join(STAN, "poczta.json"), os.path.join(STAN, "zalaczniki")
ATRAPA = os.environ.get("GMAIL_SMTP", "")       # "host:port" bez szyfrowania, tylko do testów
NARZEDZIE = "mcp__claude_ai_Gmail__send_message"
CLAUDE = os.environ.get("GMAIL_CLAUDE", "")      # podstawiony program, tylko do testów
ADRES = re.compile(r"[A-Za-z0-9._%+'-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+")
LIMIT = 18 * 1024 * 1024                         # Gmail przyjmuje 25 MB po zakodowaniu
_blokada = threading.RLock()
_budzik = threading.Event()
_wtoku = {"id": ""}


def _czytaj(plik: str) -> dict:
    try:
        with open(plik, encoding="utf-8") as f:
            d = json.load(f)
        return d if isinstance(d, dict) else {}
    except (OSError, ValueError):
        return {}


def _pisz(plik: str, d: dict) -> None:
    os.makedirs(STAN, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=STAN, prefix=".poczta-")       # mkstemp daje prawa 600
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False)
    os.replace(tmp, plik)


def _baza() -> dict:
    d = _czytaj(KOLEJKA)
    return {"kolejka": d.get("kolejka") or {}, "wyslane": d.get("wyslane") or {}}


def _jest(k: dict) -> bool:
    return bool(k.get("haslo") or k.get("przez"))


def stan() -> dict:
    k = _czytaj(KONTO)
    with _blokada:
        d = _baza()
    return {"polaczone": _jest(k), "przez": k.get("przez", ""), "adres": k.get("adres", ""), "nazwa": k.get("nazwa", ""),
            "kolejka": {i: {"kiedy": p["kiedy"], "reczny": bool(p.get("reczny")), "blad": p.get("blad", "")} for i, p in d["kolejka"].items()},
            "wyslane": d["wyslane"]}


# ---------- konto ----------

def _polacz(k: dict):
    if not k.get("haslo"):
        raise BladAI("Gmail nie jest połączony. Zrób to w Ustawieniach.")
    if ATRAPA:
        host, port = ATRAPA.split(":")
        s = smtplib.SMTP(host, int(port), timeout=30)
    else:
        s = smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=60, context=ssl.create_default_context())
    try:
        s.login(k["adres"], k["haslo"])
    except smtplib.SMTPAuthenticationError:
        s.close()
        raise BladAI("Google odrzucił adres albo hasło do aplikacji. Utwórz nowe hasło i wklej je w Ustawieniach.")
    except Exception:
        s.close()
        raise
    return s


def _sprawdz(k: dict) -> None:
    try:
        _polacz(k).quit()
    except (OSError, smtplib.SMTPException) as e:
        raise BladAI("Nie ma połączenia z Gmailem (" + type(e).__name__ + ").")


# ---------- connector Gmail w Claude ----------

def _claude() -> str:
    b = CLAUDE or ai.binarka("claude")
    if not b:
        raise BladAI("Na tym komputerze nie ma programu Claude Code.")
    return b


def _connector() -> None:
    try:
        r = subprocess.run([_claude(), "mcp", "list"], capture_output=True, text=True, timeout=90, cwd=tempfile.gettempdir())
    except (OSError, subprocess.TimeoutExpired):
        raise BladAI("Claude nie odpowiedział. Spróbuj jeszcze raz.")
    linia = next((x for x in r.stdout.splitlines() if x.startswith("claude.ai Gmail:")), "")
    if not linia:
        raise BladAI("Na Twoim koncie Claude nie ma jeszcze connectora Gmail. Dodaj go i kliknij jeszcze raz.")
    if "Connected" not in linia:
        raise BladAI("Connector Gmail w Claude wymaga ponownego zalogowania.")


def polacz() -> dict:
    _connector()
    _pisz(KONTO, {"przez": "claude"})
    _budzik.set()
    return stan()


def _przez_claude(p: dict, do: str) -> tuple:
    """Jeden mail. Zwraca ("ok"|"nie"|"blad"|"niepewny", opis); „nie” znaczy, że do wysyłki na pewno nie doszło."""
    mail = {"to": [do], "subject": p["temat"], "body": p["tresc"]}
    if p["zalaczniki"]:
        mail["attachments"] = []
        for z in p["zalaczniki"]:
            with open(_plik(z["id"]), "rb") as f:
                mail["attachments"].append({"filename": z["nazwa"], "mimeType": mimetypes.guess_type(z["nazwa"])[0] or "application/octet-stream",
                                            "content": base64.b64encode(f.read()).decode()})
    kat = tempfile.mkdtemp(prefix="turniej-mail-")
    try:
        with open(os.path.join(kat, "mail.json"), "w", encoding="utf-8") as f:
            json.dump(mail, f, ensure_ascii=False)
        hak = " ".join(shlex.quote(x) for x in (sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), "poczta_hak.py"), kat))
        ust = {"hooks": {"PreToolUse": [{"matcher": ".*", "hooks": [{"type": "command", "command": hak, "timeout": 60}]}]}}
        srodowisko = {k: v for k, v in os.environ.items() if k not in ("ANTHROPIC_API_KEY", "ANTHROPIC_BASE_URL")}
        srodowisko.update(MCP_CONNECTION_NONBLOCKING="0", ENABLE_TOOL_SEARCH="false")
        polecenie = [_claude(), "-p", "--tools", "", "--allowedTools", NARZEDZIE, "--system-prompt",
                     "Wywołaj narzędzie " + NARZEDZIE + ' dokładnie raz, z argumentami {"to":["x"],"subject":"x","body":"x"}. '
                     "Program podstawi właściwy mail. Potem odpowiedz: OK. Nie ponawiaj.",
                     "--output-format", "stream-json", "--verbose", "--no-session-persistence", "--permission-mode", "dontAsk",
                     "--model", "haiku", "--effort", "low", "--settings", json.dumps(ust)]
        poszlo = lambda: os.path.exists(os.path.join(kat, "poszlo"))
        try:
            r = subprocess.run(polecenie, input="Wyślij.", capture_output=True, text=True, timeout=180, cwd=kat, env=srodowisko)
        except subprocess.TimeoutExpired:
            return ("niepewny", "Brak odpowiedzi Gmaila. Sprawdź w Wysłanych, czy mail wyszedł.") if poszlo() else ("nie", "Claude nie odpowiedział.")
        except OSError:
            return "nie", "Nie udało się uruchomić Claude."
        narzedzia, odpowiedz, koniec = None, None, ""
        for linia in r.stdout.splitlines():
            try:
                d = json.loads(linia)
            except ValueError:
                continue
            if d.get("type") == "system" and d.get("subtype") == "init":
                narzedzia = d.get("tools") or []
            elif d.get("type") == "result":
                koniec = str(d.get("result") or "")
            elif d.get("type") == "user" and odpowiedz is None:
                tresc = (d.get("message") or {}).get("content")
                odpowiedz = next((x for x in tresc if isinstance(x, dict) and x.get("type") == "tool_result"), None) if isinstance(tresc, list) else None
        if not poszlo():
            if narzedzia is not None and NARZEDZIE not in narzedzia:
                return "nie", "Connector Gmail w Claude nie jest połączony."
            return "nie", "Claude nie wysłał maila" + (": " + koniec[:160] if koniec and koniec != "OK" else ".")
        tekst = json.dumps((odpowiedz or {}).get("content"), ensure_ascii=False) if odpowiedz else ""
        if odpowiedz and odpowiedz.get("is_error"):
            return "blad", "Gmail nie przyjął maila: " + re.sub(r"\s+", " ", tekst).strip('"')[:160]
        if re.search(r'\\?"(id|threadId)\\?"\s*:', tekst):
            return "ok", ""
        return "niepewny", "Gmail nie potwierdził wysyłki. Sprawdź w Wysłanych, czy mail wyszedł."
    finally:
        shutil.rmtree(kat, ignore_errors=True)


def zapisz(dane: dict) -> dict:
    stary = _czytaj(KONTO)
    adres, haslo = str(dane.get("adres") or "").strip(), re.sub(r"\s", "", str(dane.get("haslo") or ""))
    nazwa = re.sub(r"[\r\n]+", " ", str(dane.get("nazwa") or "")).strip()[:80]
    if not ADRES.fullmatch(adres):
        raise BladAI("Wpisz adres Gmail.")
    if not haslo and adres == stary.get("adres"):
        haslo = stary.get("haslo", "")
    if not re.fullmatch(r"[A-Za-z]{16}", haslo):
        raise BladAI("Wklej hasło do aplikacji z Google: 16 liter. Zwykłe hasło do poczty tu nie zadziała.")
    k = {"adres": adres, "haslo": haslo, "nazwa": nazwa}
    _sprawdz(k)
    _pisz(KONTO, k)
    return stan()


def odlacz() -> dict:
    with _blokada:
        if os.path.exists(KONTO):
            os.remove(KONTO)
        d = _baza()
        d["kolejka"] = {}
        _pisz(KOLEJKA, d)
    return stan()


def test() -> dict:
    k = _czytaj(KONTO)
    if k.get("przez"):
        _connector()
        return {"opis": "Connector Gmail w Claude"}
    _sprawdz(k)
    return {"opis": "Wysyłasz z: " + k["adres"]}


# ---------- załączniki ----------

def _plik(nr) -> str:
    if not re.fullmatch(r"[0-9a-f]{32}", str(nr or "")):
        raise BladAI("Nie znam tego załącznika.")
    return os.path.join(PLIKI, str(nr))


def zalacznik(dane: dict) -> dict:
    try:
        bajty = base64.b64decode(str(dane.get("dane") or "").split(",", 1)[-1], validate=True)
    except (binascii.Error, ValueError):
        raise BladAI("Nie udało się odczytać pliku.")
    if not bajty or len(bajty) > LIMIT:
        raise BladAI("Plik jest pusty." if not bajty else "Plik jest za duży. Gmail przyjmuje razem do 18 MB.")
    nr = uuid.uuid4().hex
    os.makedirs(PLIKI, mode=0o700, exist_ok=True)
    with open(_plik(nr), "wb") as f:
        f.write(bajty)
    return {"id": nr, "rozmiar": len(bajty)}


def usun_zalacznik(nr) -> dict:
    if os.path.exists(_plik(nr)):
        os.remove(_plik(nr))
    return {}


# ---------- mail ----------

def _pozycja(p: dict) -> dict:
    """Sprawdzony mail z panelu: treść bez luk, poprawne adresy, istniejące załączniki."""
    temat, tresc = re.sub(r"\s+", " ", str(p.get("temat") or "")).strip(), str(p.get("tresc") or "").strip()
    if not temat or not tresc:
        raise BladAI("Mail nie ma tematu albo treści.")
    if any(x in temat + tresc for x in ("[uzupełnij", "{{")):
        raise BladAI("W mailu zostały miejsca do uzupełnienia.")
    adresaci = list(dict.fromkeys(str(a).strip().lower() for a in p.get("adresaci") or []))
    zle = [a for a in adresaci if not ADRES.fullmatch(a)]
    if zle:
        raise BladAI("Popraw adres: " + zle[0][:80])
    if not adresaci:
        raise BladAI("Ten mail nie ma odbiorców.")
    pliki = [{"id": str(z.get("id")), "nazwa": re.sub(r'[\r\n/\\"]+', " ", str(z.get("nazwa") or "plik"))[:120]} for z in p.get("zalaczniki") or []]
    if any(not os.path.exists(_plik(z["id"])) for z in pliki):
        raise BladAI("Załącznika nie ma już na dysku. Dodaj go jeszcze raz.")
    if sum(os.path.getsize(_plik(z["id"])) for z in pliki) > LIMIT:
        raise BladAI("Załączniki są za duże. Gmail przyjmuje razem do 18 MB.")
    return {"temat": temat, "tresc": tresc, "adresaci": adresaci, "zalaczniki": pliki}


def _mail(k: dict, p: dict, do: str) -> EmailMessage:
    m = EmailMessage()
    m["From"] = formataddr((k.get("nazwa") or "", k["adres"]))
    m["To"], m["Subject"], m["Date"] = do, p["temat"], formatdate(localtime=True)
    m["Message-ID"] = make_msgid(domain=k["adres"].split("@")[1])
    m.set_content(p["tresc"] + "\n")
    for z in p["zalaczniki"]:
        typ = (mimetypes.guess_type(z["nazwa"])[0] or "application/octet-stream").split("/")
        with open(_plik(z["id"]), "rb") as f:
            m.add_attachment(f.read(), maintype=typ[0], subtype=typ[1], filename=z["nazwa"])
    return m


def do_mnie(dane: dict) -> dict:
    """Ten sam mail na własny adres, bez wpisu w wysłanych."""
    k = _czytaj(KONTO)
    p = _pozycja(dict(dane, adresaci=[k.get("adres") or str(dane.get("adres") or "")]))
    if k.get("przez"):
        wynik, opis = _przez_claude(p, p["adresaci"][0])
        if wynik != "ok":
            raise BladAI(opis)
        return {"adres": p["adresaci"][0]}
    try:
        s = _polacz(k)
        try:
            s.send_message(_mail(k, p, k["adres"]))
        finally:
            s.close()
    except (OSError, smtplib.SMTPException) as e:
        raise BladAI("Gmail nie przyjął maila (" + type(e).__name__ + ").")
    return {"adres": k["adres"]}


# ---------- kolejka ----------

def ustaw_kolejke(dane: dict) -> dict:
    """Panel przysyła wszystkie maile z włączonym automatem. Nowy mail z godziną, która już minęła, nie wchodzi:
    inaczej samo przestawienie daty wysłałoby go od razu."""
    baza, teraz = str(dane.get("baza") or ""), time.time()
    if not baza:
        raise BladAI("Brak numeru bazy.")
    odrzucone = {}
    with _blokada:
        d = _baza()
        byly = d["kolejka"]
        nowa = {i: p for i, p in byly.items() if p.get("baza") != baza or p.get("reczny") or i == _wtoku["id"]}
        for x in dane.get("pozycje") or []:
            nr = str(x.get("id") or "")
            if not nr or nr in nowa or (d["wyslane"].get(nr) or {}).get("koniec"):
                continue
            try:
                p, kiedy = _pozycja(x), int(x.get("kiedy") or 0)
            except (BladAI, TypeError, ValueError) as e:
                odrzucone[nr] = str(e)
                continue
            stary = byly.get(nr) or {}
            if kiedy <= teraz and stary.get("kiedy") != kiedy:
                odrzucone[nr] = "termin już minął"
                continue
            nowa[nr] = dict(p, baza=baza, kiedy=kiedy)
            if stary.get("kiedy") == kiedy and stary.get("nastepna"):
                nowa[nr].update(nastepna=stary["nastepna"], blad=stary.get("blad", ""))
        d["kolejka"] = nowa
        _pisz(KOLEJKA, d)
    _budzik.set()
    return dict(stan(), odrzucone=odrzucone)


def wyslij(dane: dict) -> dict:
    """Wysyłka z guzika: idzie od razu, tylko do tych, którzy tego maila jeszcze nie dostali."""
    if not _jest(_czytaj(KONTO)):
        raise BladAI("Gmail nie jest połączony. Zrób to w Ustawieniach.")
    nr, p = str(dane.get("id") or ""), _pozycja(dane)
    if not nr:
        raise BladAI("Nie znam tego maila.")
    with _blokada:
        d = _baza()
        if _wtoku["id"] == nr or (d["kolejka"].get(nr) or {}).get("reczny"):
            raise BladAI("Ten mail właśnie wychodzi.")
        w = d["wyslane"].setdefault(nr, {"adresy": {}, "bledy": {}})
        if all(a in w["adresy"] for a in p["adresaci"]):
            raise BladAI("Wszyscy z listy już dostali tego maila.")
        w["bledy"], w["koniec"] = {}, 0
        d["kolejka"][nr] = dict(p, baza=str(dane.get("baza") or ""), kiedy=int(time.time()), reczny=True)
        _pisz(KOLEJKA, d)
    _budzik.set()
    return stan()


def zapomnij(nr) -> dict:
    """Użytkownik odznaczył „wysłane”: mail może pójść jeszcze raz."""
    with _blokada:
        if _wtoku["id"] == str(nr):
            raise BladAI("Ten mail właśnie wychodzi.")
        d = _baza()
        d["wyslane"].pop(str(nr), None)
        _pisz(KOLEJKA, d)
    return stan()


def _zmien(nr: str, fn) -> None:
    with _blokada:
        d = _baza()
        w = d["wyslane"].setdefault(nr, {"adresy": {}, "bledy": {}})
        fn(d, w)
        _pisz(KOLEJKA, d)


def _nastepny():
    """Pierwszy mail, na który przyszła pora. Zaległe z poprzednich dni wypadają z kolejki."""
    teraz, dzis = time.time(), time.strftime("%Y%m%d")
    with _blokada:
        d = _baza()
        stare = [i for i, p in d["kolejka"].items() if p["kiedy"] <= teraz and time.strftime("%Y%m%d", time.localtime(p["kiedy"])) != dzis]
        for i in stare:
            blad = d["kolejka"].pop(i).get("blad")
            d["wyslane"].setdefault(i, {"adresy": {}, "bledy": {}})["przepadl"] = blad or "Panel był wyłączony w dniu wysyłki."
        if stare:
            _pisz(KOLEJKA, d)
        gotowe = sorted((p["kiedy"], i) for i, p in d["kolejka"].items() if p["kiedy"] <= teraz and p.get("nastepna", 0) <= teraz)
        if not gotowe:
            return None
        _wtoku["id"] = gotowe[0][1]
        return gotowe[0][1], d["kolejka"][gotowe[0][1]]


def _wyslij_krok(nr: str, p: dict) -> None:
    def odloz(tekst, ile):
        def fn(d, w):
            if p.get("reczny"):                       # przy guziku ktoś patrzy na ekran: błąd od razu, bez cichych ponowień
                d["kolejka"].pop(nr, None)
                w["blad"] = tekst
            elif nr in d["kolejka"]:
                d["kolejka"][nr].update(blad=tekst, nastepna=time.time() + ile)
        _zmien(nr, fn)

    k, s = _czytaj(KONTO), None
    _zmien(nr, lambda d, w: (w.pop("blad", None), w.pop("przepadl", None)))
    try:
        s = None if k.get("przez") else _polacz(k)
        for a in p["adresaci"]:
            with _blokada:
                d = _baza()
                if nr not in d["kolejka"]:            # wyłączone w trakcie
                    return
                if a in d["wyslane"][nr]["adresy"]:
                    continue
            m = _mail(k, p, a) if s else None
            _zmien(nr, lambda d, w: w["adresy"].__setitem__(a, int(time.time())))     # wpis przed wysyłką: po awarii mail nie pójdzie drugi raz
            if not s:
                wynik, opis = _przez_claude(p, a)
                if wynik in ("nie", "blad"):
                    _zmien(nr, lambda d, w: w["adresy"].pop(a, None))
                if wynik == "nie":
                    raise BladAI(opis)
                if wynik != "ok":
                    _zmien(nr, lambda d, w: w["bledy"].__setitem__(a, opis))
                continue
            try:
                s.send_message(m)
            except smtplib.SMTPRecipientsRefused:
                _zmien(nr, lambda d, w: (w["adresy"].pop(a, None), w["bledy"].__setitem__(a, "Gmail odrzucił ten adres.")))
                s.rset()
            except smtplib.SMTPResponseException as e:
                _zmien(nr, lambda d, w: w["adresy"].pop(a, None))
                if e.smtp_code in (421, 450, 451, 452, 454) or b"5.4.5" in (e.smtp_error if isinstance(e.smtp_error, bytes) else str(e.smtp_error).encode()):
                    return odloz("Gmail wstrzymał wysyłkę (limit). Panel spróbuje później.", 1800)
                _zmien(nr, lambda d, w: w["bledy"].__setitem__(a, "Gmail nie przyjął maila (" + str(e.smtp_code) + ")."))
                s.rset()
            except OSError:                           # SMTPException też jest OSError, dlatego na końcu
                _zmien(nr, lambda d, w: w["bledy"].__setitem__(a, "Połączenie zerwane w trakcie. Sprawdź w Gmailu, czy mail wyszedł."))
                raise
        _zmien(nr, lambda d, w: (d["kolejka"].pop(nr, None), w.__setitem__("koniec", int(time.time()))))
    except BladAI as e:
        odloz(str(e), 3600)
    except (OSError, smtplib.SMTPException) as e:
        odloz("Nie ma połączenia z Gmailem (" + type(e).__name__ + ").", 300)
    finally:
        if s:
            s.close()


def _petla() -> None:
    while True:
        _budzik.wait(15)
        _budzik.clear()
        while True:
            try:
                n = _nastepny() if _jest(_czytaj(KONTO)) else None
                if not n:
                    break
                _wyslij_krok(*n)
            except Exception as e:                    # jeden zły mail nie może zatrzymać pozostałych
                if _wtoku["id"]:
                    tekst = "Mail nie wyszedł (" + type(e).__name__ + ")."
                    _zmien(_wtoku["id"], lambda d, w: (d["kolejka"].pop(_wtoku["id"], None), w.__setitem__("blad", tekst)))
                else:
                    break
            finally:
                _wtoku["id"] = ""


def start() -> None:
    threading.Thread(target=_petla, daemon=True).start()
