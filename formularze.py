# -*- coding: utf-8 -*-
"""Formularze zgłoszeniowe w Formularzach Google na koncie organizatora.

Panel działa na jednym komputerze, a trener wypełnia formularz u siebie, dlatego formularz stoi w Google. Użytkownik raz wkleja
w Google Apps Script gotowy skrypt z panelu i wdraża go jako aplikację internetową. Potem panel sam tworzy formularze,
poprawia pytania i pobiera odpowiedzi. Skrypt przyjmuje tylko polecenia z hasłem, które panel wylosował.
Adres skryptu i hasło leżą w stan/formularze.json (plik tylko dla właściciela, poza gitem). Odpowiedzi idą prosto do przeglądarki.
"""

from __future__ import annotations

import json
import os
import re
import secrets
import tempfile
import urllib.error
import urllib.parse
import urllib.request

import org
from ai import BladAI

TYPY = ("tekst", "akapit", "liczba", "email", "telefon", "wybor", "wiele", "lista", "data", "zgoda")
TEST_API = os.environ.get("FORMULARZE_API") or ""        # tylko do testów na atrapie

SKRYPT = r"""/* Formularze zgłoszeniowe dla panelu turniejowego. Wdróż jako aplikację internetową. */
var HASLO = '__HASLO__';

function doPost(e) {
  var w;
  try {
    var d = JSON.parse(e.postData.contents);
    if (d.haslo !== HASLO) w = { ok: false, blad: 'haslo' };
    else if (d.akcja === 'test') w = { ok: true, konto: Session.getEffectiveUser().getEmail() };
    else if (d.akcja === 'zapisz') w = zapisz(d);
    else if (d.akcja === 'odpowiedzi') w = odpowiedzi(d);
    else if (d.akcja === 'przyjmuj') { FormApp.openById(d.id).setAcceptingResponses(!!d.tak); w = { ok: true }; }
    else w = { ok: false, blad: 'akcja' };
  } catch (x) { w = { ok: false, blad: String(x) }; }
  return ContentService.createTextOutput(JSON.stringify(w)).setMimeType(ContentService.MimeType.JSON);
}

function zapisz(d) {
  var f = d.id ? FormApp.openById(d.id) : FormApp.create(d.tytul), numery = {}, zostaja = {};
  f.setTitle(d.tytul).setDescription(d.opis || '').setConfirmationMessage(d.koniec || 'Dziękujemy za zgłoszenie.');
  d.pola.forEach(function (p, i) {
    var x = p.item ? f.getItemById(Number(p.item)) : null;
    if (!x) {
      x = p.typ === 'akapit' ? f.addParagraphTextItem() : p.typ === 'wybor' ? f.addMultipleChoiceItem() : p.typ === 'lista' ? f.addListItem()
        : p.typ === 'wiele' || p.typ === 'zgoda' ? f.addCheckboxItem() : p.typ === 'data' ? f.addDateItem() : f.addTextItem();
    } else x = x.getType() === FormApp.ItemType.PARAGRAPH_TEXT ? x.asParagraphTextItem() : x.getType() === FormApp.ItemType.MULTIPLE_CHOICE ? x.asMultipleChoiceItem()
        : x.getType() === FormApp.ItemType.LIST ? x.asListItem() : x.getType() === FormApp.ItemType.CHECKBOX ? x.asCheckboxItem()
        : x.getType() === FormApp.ItemType.DATE ? x.asDateItem() : x.asTextItem();
    x.setTitle(p.etykieta).setHelpText(p.podpowiedz || '').setRequired(!!p.wymagane);
    if (p.typ === 'wybor' || p.typ === 'wiele' || p.typ === 'lista') x.setChoiceValues(p.opcje);
    if (p.typ === 'zgoda') x.setChoiceValues(['Tak']);
    if (p.typ === 'liczba') x.setValidation(FormApp.createTextValidation().requireWholeNumber().setHelpText('Wpisz liczbę.').build());
    if (p.typ === 'email') x.setValidation(FormApp.createTextValidation().requireTextIsEmail().setHelpText('Wpisz adres e-mail.').build());
    numery[p.id] = String(x.getId());
    zostaja[numery[p.id]] = true;
    f.moveItem(x.getIndex(), i);
  });
  f.getItems().forEach(function (x) { if (!zostaja[String(x.getId())]) f.deleteItem(x); });
  if (f.setPublished) f.setPublished(true);
  return { ok: true, id: f.getId(), link: f.getPublishedUrl(), edycja: f.getEditUrl(), pola: numery };
}

function odpowiedzi(d) {
  var znane = {};
  (d.znane || []).forEach(function (x) { znane[x] = true; });
  return { ok: true, odpowiedzi: FormApp.openById(d.id).getResponses().filter(function (r) { return !znane[r.getId()]; }).map(function (r) {
    var o = {};
    r.getItemResponses().forEach(function (x) { var v = x.getResponse(); o[String(x.getItem().getId())] = Array.isArray(v) ? v.join(', ') : String(v); });
    return { id: r.getId(), kiedy: r.getTimestamp().toISOString(), dane: o };
  }) };
}
"""


def _konfig() -> dict:
    try:
        with open(org.plik("formularze.json"), encoding="utf-8") as f:
            d = json.load(f)
        return d if isinstance(d, dict) else {}
    except (OSError, ValueError):
        return {}


def _zapisz(d: dict) -> None:
    cel = org.plik("formularze.json")
    os.makedirs(os.path.dirname(cel), exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(cel), prefix=".formularze-")      # mkstemp daje prawa 600
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(d, f)
    os.replace(tmp, cel)


def stan() -> dict:
    k = _konfig()
    return {"polaczone": bool(k.get("adres")), "konto": k.get("konto", "")}


def skrypt() -> dict:
    """Skrypt do wklejenia. Hasło losuje się raz, żeby ponowne kopiowanie nie zepsuło działającego połączenia."""
    k = _konfig()
    if not k.get("haslo"):
        k["haslo"] = secrets.token_urlsafe(32)
        _zapisz(k)
    return {"skrypt": SKRYPT.replace("__HASLO__", k["haslo"])}


class _TylkoGoogle(urllib.request.HTTPRedirectHandler):
    """Skrypt oddaje wynik przez przekierowanie na googleusercontent.com. Pod żaden inny adres nie idziemy."""
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        u = urllib.parse.urlsplit(newurl)
        if not TEST_API and (u.scheme != "https" or not re.search(r"(?:^|\.)(?:script\.google\.com|script\.googleusercontent\.com)$", u.hostname or "")):
            raise BladAI("Google prosi o logowanie. We wdrożeniu ustaw dostęp: „Każdy”.")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def _wolaj(k: dict, dane: dict) -> dict:
    if not k.get("adres"):
        raise BladAI("Połącz Formularze Google w Ustawieniach.")
    req = urllib.request.Request(TEST_API or k["adres"], json.dumps(dict(dane, haslo=k.get("haslo", ""))).encode("utf-8"), {"Content-Type": "application/json"})
    try:
        with urllib.request.build_opener(_TylkoGoogle).open(req, timeout=70) as r:
            w = json.loads(r.read(20_000_000).decode("utf-8"))
    except BladAI:
        raise
    except urllib.error.HTTPError as e:
        raise BladAI("Google nie przyjął polecenia (" + str(e.code) + "). Sprawdź adres i dostęp we wdrożeniu skryptu.")
    except ValueError:
        raise BladAI("Skrypt nie odpowiada tak, jak powinien. Wdróż go jeszcze raz z dostępem „Każdy”.")
    except OSError:
        raise BladAI("Google nie odpowiada. Sprawdź internet i spróbuj jeszcze raz.")
    if not isinstance(w, dict) or not w.get("ok"):
        b = str((w or {}).get("blad") or "") if isinstance(w, dict) else ""
        raise BladAI("Ten skrypt ma inne hasło niż panel. Skopiuj go z panelu jeszcze raz." if b == "haslo"
                     else "Google nie zna tego formularza. Mógł zostać usunięty z Dysku." if re.search(r"No item with the given ID|not found|does not exist", b, re.I)
                     else "Formularze Google: " + (b[:200] or "nieznany błąd"))
    return w


def polacz(adres) -> dict:
    adres = str(adres or "").strip()
    if not re.fullmatch(r"https://script\.google\.com/(?:a/)?macros/(?:[\w.-]+/)?s/[\w-]{20,200}/exec", adres):
        raise BladAI("Wklej adres aplikacji internetowej z wdrożenia. Kończy się na /exec.")
    k = _konfig()
    if not k.get("haslo"):
        raise BladAI("Najpierw skopiuj skrypt z panelu i wdróż go w Google.")
    nowe = dict(k, adres=adres)
    w = _wolaj(nowe, {"akcja": "test"})
    _zapisz(dict(nowe, konto=str(w.get("konto") or "")[:120]))
    return stan()


def odlacz() -> dict:
    if os.path.exists(org.plik("formularze.json")):
        os.remove(org.plik("formularze.json"))
    return stan()


def test() -> dict:
    w = _wolaj(_konfig(), {"akcja": "test"})
    return {"opis": "Konto połączone" + (": " + str(w["konto"]) if w.get("konto") else "")}


def _id(x) -> str:
    x = str(x or "")
    if x and not re.fullmatch(r"[\w-]{10,200}", x):
        raise BladAI("Nieznany formularz.")
    return x


def zapisz(dane: dict) -> dict:
    """Tworzy formularz albo poprawia istniejący. Pytania z numerem zostają te same, więc zebrane odpowiedzi nie giną."""
    pola = []
    for p in (dane.get("pola") or [])[:60]:
        typ, etykieta = p.get("typ"), " ".join(str(p.get("etykieta") or "").split())[:300]
        opcje = list(dict.fromkeys(str(o).strip()[:200] for o in p.get("opcje") or [] if str(o).strip()))[:60]
        if typ not in TYPY or not etykieta:
            raise BladAI("Każde pytanie musi mieć treść.")
        if typ in ("wybor", "wiele", "lista") and not opcje:
            raise BladAI("Pytanie „" + etykieta[:60] + "” nie ma odpowiedzi do wyboru.")
        pola.append({"id": str(p.get("id"))[:40], "item": str(p.get("item") or "")[:20], "typ": typ, "etykieta": etykieta, "podpowiedz": str(p.get("podpowiedz") or "")[:500],
                     "wymagane": bool(p.get("wymagane")), "opcje": opcje})
    tytul = " ".join(str(dane.get("tytul") or "").split())[:200]
    if not tytul or not pola:
        raise BladAI("Formularz potrzebuje tytułu i co najmniej jednego pytania.")
    w = _wolaj(_konfig(), {"akcja": "zapisz", "id": _id(dane.get("id")), "tytul": tytul, "opis": str(dane.get("opis") or "")[:3000], "koniec": str(dane.get("koniec") or "")[:500], "pola": pola})
    return {k: w.get(k) for k in ("id", "link", "edycja", "pola")}


def odpowiedzi(dane: dict) -> dict:
    return {"odpowiedzi": _wolaj(_konfig(), {"akcja": "odpowiedzi", "id": _id(dane.get("id")), "znane": [str(x) for x in dane.get("znane") or []][:5000]}).get("odpowiedzi") or []}


def przyjmuj(dane: dict) -> dict:
    _wolaj(_konfig(), {"akcja": "przyjmuj", "id": _id(dane.get("id")), "tak": bool(dane.get("tak"))})
    return {}


def polecenie(dane: dict) -> dict:
    akcje = {"skrypt": skrypt, "polacz": lambda: polacz(dane.get("adres")), "odlacz": odlacz, "test": test, "zapisz": lambda: zapisz(dane),
             "odpowiedzi": lambda: odpowiedzi(dane), "przyjmuj": lambda: przyjmuj(dane)}
    if dane.get("akcja") not in akcje:
        raise BladAI("Nieznane polecenie.")
    return akcje[dane["akcja"]]()
