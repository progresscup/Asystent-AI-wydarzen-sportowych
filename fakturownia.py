# -*- coding: utf-8 -*-
"""Podpięcie do Fakturowni: lista faktur, PDF, wystawienie dokumentu i oznaczenie wpłaty.

Dokumentacja API: https://github.com/fakturownia/API. Organizator wkleja w Podpięciach nazwę konta
i kod autoryzacyjny API. Leżą w stan/fakturownia.json na jego komputerze (plik czytelny tylko dla
właściciela, katalog stan/ jest poza gitem). Kod nie wraca do przeglądarki, nie trafia do modelu AI
i idzie wyłącznie na adres <konto>.fakturownia.pl, w nagłówku Authorization.
"""

from __future__ import annotations

import datetime
import json
import os
import re
import tempfile
import urllib.error
import urllib.parse
import urllib.request

import org
from ai import BladAI

RODZAJE = {"vat": "Faktura", "proforma": "Proforma", "bill": "Rachunek"}
STAWKI = ("23", "8", "5", "0", "zw", "np")
OKRESY = ("this_month", "last_month", "last_30_days", "this_year", "last_year", "last_12_months", "all")


def _konfig() -> dict:
    try:
        with open(org.plik("fakturownia.json"), encoding="utf-8") as f:
            d = json.load(f)
        return d if isinstance(d, dict) else {}
    except (OSError, ValueError):
        return {}


def stan() -> dict:
    k = _konfig()
    return {"podpiete": bool(k.get("konto") and k.get("kod")), "konto": k.get("konto", "")}


def zapisz(dane: dict) -> dict:
    stary = _konfig()
    konto = re.sub(r"^https?://", "", str(dane.get("konto") or "").strip().lower()).split("/")[0]
    konto = re.sub(r"\.fakturownia\.pl$", "", konto)
    kod = str(dane.get("kod") or "").strip()
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,62}", konto):
        raise BladAI("Podaj samą nazwę konta, np. mojafundacja z adresu mojafundacja.fakturownia.pl.")
    # Puste pole zostawia zapisany kod, ale tylko przy tym samym koncie: kod nie może pójść na inny adres.
    if not kod and konto == stary.get("konto"):
        kod = stary.get("kod", "")
    if not re.fullmatch(r"[\x21-\x7e]{8,200}", kod):
        raise BladAI("Wklej kod autoryzacyjny API z Fakturowni.")
    os.makedirs(os.path.dirname(org.plik("fakturownia.json")), exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(org.plik("fakturownia.json")), prefix=".fakturownia-")  # mkstemp daje prawa 600
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump({"konto": konto, "kod": kod}, f)
    os.replace(tmp, org.plik("fakturownia.json"))
    return stan()


def odlacz() -> dict:
    if os.path.exists(org.plik("fakturownia.json")):
        os.remove(org.plik("fakturownia.json"))
    return stan()


class _BezPrzekierowan(urllib.request.HTTPRedirectHandler):
    """Kod autoryzacyjny nie może pójść za przekierowaniem na inny adres."""
    def redirect_request(self, *a, **kw):
        return None


_OTWIERACZ = urllib.request.build_opener(_BezPrzekierowan)


def _adres(konto: str) -> str:
    return f"https://{konto}.fakturownia.pl"


def _wolaj(sciezka: str, parametry: dict | None = None, tresc: dict | None = None, metoda: str = "GET") -> bytes:
    k = _konfig()
    if not (k.get("konto") and k.get("kod")):
        raise BladAI("Fakturownia nie jest podpięta. Dodaj ją w Podpięciach.")
    url = _adres(k["konto"]) + sciezka + ("?" + urllib.parse.urlencode(parametry) if parametry else "")
    req = urllib.request.Request(url, method=metoda, data=None if tresc is None else json.dumps(tresc).encode("utf-8"),
                                 headers={"Authorization": "Bearer " + k["kod"], "Accept": "application/json, application/pdf",
                                          "Content-Type": "application/json"})
    try:
        with _OTWIERACZ.open(req, timeout=30) as r:
            return r.read()
    except urllib.error.HTTPError as e:
        if e.code in (401, 403):
            raise BladAI("Fakturownia odrzuciła kod API. Sprawdź nazwę konta i kod w Podpięciach.")
        if e.code == 404:
            raise BladAI("Fakturownia nie zna tego konta albo dokumentu.")
        if 300 <= e.code < 400:
            raise BladAI("Pod tą nazwą nie ma konta w Fakturowni. Sprawdź ją w Podpięciach.")
        raise BladAI(f"Fakturownia odpowiedziała błędem {e.code}: " + _opis_bledu(e))
    except (urllib.error.URLError, OSError) as e:
        if metoda == "POST":
            raise BladAI("Połączenie z Fakturownią się urwało. Odśwież listę, zanim spróbujesz ponownie: dokument mógł już powstać.")
        raise BladAI("Fakturownia nie odpowiada (" + str(getattr(e, "reason", e))[:80] + ").")


def _opis_bledu(e) -> str:
    try:
        m = json.loads(e.read().decode("utf-8")).get("message")
    except Exception:
        return "bez opisu"
    if isinstance(m, dict):
        m = "; ".join(f"{k}: {', '.join(map(str, v)) if isinstance(v, list) else v}" for k, v in m.items())
    return str(m or "bez opisu")[:300]


def _faktura(f: dict) -> dict:
    return {"id": f.get("id"), "numer": f.get("number") or "", "rodzaj": f.get("kind") or "", "data": f.get("issue_date") or "",
            "termin": f.get("payment_to") or "", "zaplacono": f.get("paid_date") or "", "status": f.get("status") or "",
            "nabywca": f.get("buyer_name") or "", "sprzedawca": f.get("seller_name") or "",
            "brutto": f.get("price_gross"), "waluta": f.get("currency") or "PLN"}


def lista(okres: str = "this_year", koszty: bool = False, strona: int = 1) -> dict:
    p = {"period": okres if okres in OKRESY else "this_year", "page": max(1, int(strona)), "per_page": 100, "order": "issue_date.desc"}
    if koszty:
        p["income"] = "no"
    d = json.loads(_wolaj("/invoices.json", p).decode("utf-8"))
    if not isinstance(d, list):
        raise BladAI("Fakturownia zwróciła nieoczekiwaną odpowiedź.")
    return {"faktury": [_faktura(f) for f in d], "wiecej": len(d) == 100}


def pdf(nr) -> bytes:
    b = _wolaj(f"/invoices/{int(nr)}.pdf")
    if not b.startswith(b"%PDF"):
        raise BladAI("Fakturownia nie zwróciła pliku PDF.")
    return b


def oplacona(nr) -> dict:
    _wolaj(f"/invoices/{int(nr)}/change_status.json", {"status": "paid"}, {}, "POST")
    return {}


def _data(tekst, co: str) -> str:
    try:
        return datetime.date.fromisoformat(str(tekst or "")).isoformat()
    except ValueError:
        raise BladAI(f"Popraw pole: {co}.")


def _liczba(x, co: str) -> float:
    try:
        w = round(float(str(x).replace(" ", "").replace("\u00a0", "").replace(",", ".")), 2)
    except ValueError:
        w = 0
    if not 0 < w < 10_000_000:
        raise BladAI(f"Popraw pole: {co}.")
    return w


def wystaw(d: dict) -> dict:
    """Dokument sprzedaży. Wystawcę i numer nadaje Fakturownia z ustawień konta."""
    if d.get("rodzaj") not in RODZAJE:
        raise BladAI("Wybierz rodzaj dokumentu.")
    nabywca = str(d.get("nabywca") or "").strip()
    if not nabywca:
        raise BladAI("Wpisz nabywcę.")
    pozycje = []
    for p in d.get("pozycje") or []:
        if str(p.get("vat")) not in STAWKI:
            raise BladAI("Wybierz stawkę VAT przy każdej pozycji.")
        if not str(p.get("nazwa") or "").strip():
            raise BladAI("Nazwij każdą pozycję.")
        ilosc = _liczba(p.get("ilosc"), "ilość")
        pozycje.append({"name": str(p["nazwa"]).strip()[:256], "quantity": ilosc, "tax": str(p["vat"]),
                        "total_price_gross": round(ilosc * _liczba(p.get("brutto"), "cena brutto"), 2)})
    if not pozycje:
        raise BladAI("Dodaj przynajmniej jedną pozycję.")
    f = {"kind": d["rodzaj"], "number": None, "issue_date": _data(d.get("data"), "data wystawienia"),
         "sell_date": _data(d.get("sprzedaz") or d.get("data"), "data sprzedaży"),
         "payment_to_kind": "other_date", "payment_to": _data(d.get("termin"), "termin płatności"),
         "payment_type": "transfer", "buyer_name": nabywca, "positions": pozycje}
    for pole, klucz in (("nip", "buyer_tax_no"), ("email", "buyer_email"), ("ulica", "buyer_street"),
                        ("kod", "buyer_post_code"), ("miejscowosc", "buyer_city"), ("uwagi", "description"), ("zwolnienie", "exempt_tax_kind")):
        if str(d.get(pole) or "").strip():
            f[klucz] = str(d[pole]).strip()[:256]
    # Ten sam formularz kliknięty dwa razy nie zrobi dwóch faktur: Fakturownia odrzuci powtórzony identyfikator.
    if re.fullmatch(r"[\w-]{6,60}", str(d.get("klucz") or "")):
        f.update(oid=d["klucz"], oid_unique="yes")
    return {"faktura": _faktura(json.loads(_wolaj("/invoices.json", tresc={"invoice": f}, metoda="POST").decode("utf-8")))}
