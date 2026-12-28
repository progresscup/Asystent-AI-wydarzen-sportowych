# -*- coding: utf-8 -*-
"""Podpięcie do Facebooka: zaplanowane posty z kalendarza komunikacji trafiają na stronę turnieju.

Dokumentacja: https://developers.facebook.com/docs/pages-api/posts. Użytkownik zakłada w Meta for Developers własną aplikację,
wkleja w Podpięciach jej identyfikator i klucz tajny, a potem na Facebooku zgadza się na dostęp do swojej strony. Post planuje
Facebook (od 10 minut do 30 dni naprzód), więc wyjdzie także przy wyłączonym panelu. Klucze i dostęp leżą w stan/facebook.json
(plik tylko dla właściciela, poza gitem), nie wracają do przeglądarki i idą wyłącznie na graph.facebook.com.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

import org
from ai import BladAI

WERSJA = "v27.0"
API = os.environ.get("FACEBOOK_API") or "https://graph.facebook.com/" + WERSJA       # zmienna tylko do testów na atrapie
ZGODA = "https://www.facebook.com/" + WERSJA + "/dialog/oauth"
ZAKRES = "pages_show_list,pages_read_engagement,pages_manage_posts"
NAJBLIZEJ, NAJDALEJ = 11 * 60, 30 * 86400 - 600
_proba = {}                     # rozpoczęte łączenie: {"stan", "powrot", "kiedy"}


def _konfig() -> dict:
    try:
        with open(org.plik("facebook.json"), encoding="utf-8") as f:
            d = json.load(f)
        return d if isinstance(d, dict) else {}
    except (OSError, ValueError):
        return {}


def _zapisz(d: dict) -> None:
    os.makedirs(os.path.dirname(org.plik("facebook.json")), exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(org.plik("facebook.json")), prefix=".facebook-")  # mkstemp daje prawa 600
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(d, f)
    os.replace(tmp, org.plik("facebook.json"))


def _strona(k: dict) -> dict:
    return next((s for s in k.get("strony") or [] if s["id"] == k.get("strona")), {})


def stan() -> dict:
    k = _konfig()
    return {"klucze": bool(k.get("id") and k.get("sekret")), "id": k.get("id", ""), "polaczone": bool(_strona(k)),
            "strona": k.get("strona", ""), "strony": [{"id": s["id"], "nazwa": s["nazwa"]} for s in k.get("strony") or []]}


def zapisz(dane: dict) -> dict:
    stary = _konfig()
    nr, sekret = str(dane.get("id") or "").strip(), str(dane.get("sekret") or "").strip()
    if not re.fullmatch(r"\d{6,30}", nr):
        raise BladAI("Wklej identyfikator aplikacji z Meta for Developers (same cyfry).")
    if not sekret and nr == stary.get("id"):
        return stan()
    if not re.fullmatch(r"[A-Za-z0-9]{16,100}", sekret):
        raise BladAI("Wklej klucz tajny aplikacji z Meta for Developers.")
    _zapisz({"id": nr, "sekret": sekret})
    return stan()


def odlacz() -> dict:
    if os.path.exists(org.plik("facebook.json")):
        os.remove(org.plik("facebook.json"))
    return stan()


def wybierz(nr) -> dict:
    k = _konfig()
    if str(nr) not in [s["id"] for s in k.get("strony") or []]:
        raise BladAI("Nie ma takiej strony na tym koncie.")
    _zapisz(dict(k, strona=str(nr)))
    return stan()


class _BezPrzekierowan(urllib.request.HTTPRedirectHandler):
    """Token nie może pójść za przekierowaniem na inny adres."""
    def redirect_request(self, *a, **kw):
        return None


_OTWIERACZ = urllib.request.build_opener(_BezPrzekierowan)


def _wolaj(sciezka: str, pola: dict, metoda: str = "GET", token: str = "", sekret: str = "", plik: tuple | None = None) -> dict:
    """Klucze i token idą w nagłówku albo w treści, nigdy w adresie, z wyjątkiem wymiany kodu, której Meta inaczej nie przyjmuje."""
    naglowki = {"Accept": "application/json"}
    if token:
        naglowki["Authorization"] = "Bearer " + token
        pola = dict(pola, appsecret_proof=hmac.new(sekret.encode(), token.encode(), hashlib.sha256).hexdigest())
    adres, tresc = API + sciezka, None
    if plik:
        granica = uuid.uuid4().hex
        naglowki["Content-Type"] = "multipart/form-data; boundary=" + granica
        tresc = b"".join(("--%s\r\nContent-Disposition: form-data; name=\"%s\"\r\n\r\n%s\r\n" % (granica, a, b)).encode() for a, b in pola.items())
        tresc += ("--%s\r\nContent-Disposition: form-data; name=\"source\"; filename=\"zdjecie.jpg\"\r\nContent-Type: %s\r\n\r\n" % (granica, plik[0])).encode() + plik[1] + ("\r\n--%s--\r\n" % granica).encode()
    elif metoda == "POST":
        tresc = urllib.parse.urlencode(pola).encode()
    elif pola:
        adres += "?" + urllib.parse.urlencode(pola)
    try:
        with _OTWIERACZ.open(urllib.request.Request(adres, data=tresc, headers=naglowki, method=metoda), timeout=90) as r:
            d = json.loads(r.read().decode("utf-8") or "{}")
            return d if isinstance(d, dict) else {"wynik": d}
    except urllib.error.HTTPError as e:
        try:
            b = json.loads(e.read().decode("utf-8")).get("error") or {}
        except (ValueError, AttributeError):
            b = {}
        kod = b.get("code")
        if kod == 190:
            raise BladAI("Facebook odrzucił dostęp. Połącz konto jeszcze raz w Ustawieniach.")
        if kod in (10, 200) or (isinstance(kod, int) and 200 <= kod < 300):
            raise BladAI("Facebook nie dał prawa do publikowania na tej stronie. Połącz konto ponownie i zaznacz wszystkie zgody.")
        if kod in (4, 17, 32, 613):
            raise BladAI("Facebook prosi o przerwę. Spróbuj za kilka minut.")
        raise BladAI("Facebook zwrócił błąd " + str(kod or e.code) + (": " + str(b.get("error_user_msg") or b.get("message") or "")[:200] if b else "") + ".")
    except (urllib.error.URLError, OSError):
        raise BladAI("Nie ma połączenia z Facebookiem.")


def adres_powrotu(port: int) -> str:
    return "http://localhost:" + str(port) + "/api/facebook/powrot"


def polacz(port: int) -> dict:
    k = _konfig()
    if not (k.get("id") and k.get("sekret")):
        raise BladAI("Najpierw zapisz identyfikator i klucz tajny aplikacji.")
    _proba.clear()
    _proba.update(org=org.teraz(), stan=secrets.token_urlsafe(32), powrot=adres_powrotu(port), kiedy=time.time())
    return {"adres": ZGODA + "?" + urllib.parse.urlencode({"client_id": k["id"], "redirect_uri": _proba["powrot"], "state": _proba["stan"],
                                                          "response_type": "code", "scope": ZAKRES, "auth_type": "rerequest"})}


def powrot(q: dict) -> str:
    """Zgoda użytkownika -> stały dostęp do jego stron. Zwraca nazwę wybranej strony."""
    p = dict(_proba)
    if not p or time.time() - p["kiedy"] > 900 or not secrets.compare_digest(str(q.get("state") or "").encode(), p["stan"].encode()):
        raise BladAI("To łączenie wygasło. Kliknij w panelu „Połącz z Facebookiem” jeszcze raz.")
    _proba.clear()
    org.ustaw(p.get("org", ""))      # powrót może przyjść pod innym adresem, bez ciasteczka
    if not q.get("code"):
        raise BladAI("Facebook nie dostał zgody.")
    k = _konfig()
    klucze = {"client_id": k["id"], "client_secret": k["sekret"]}
    krotki = _wolaj("/oauth/access_token", dict(klucze, redirect_uri=p["powrot"], code=q["code"]))
    dlugi = _wolaj("/oauth/access_token", dict(klucze, grant_type="fb_exchange_token", fb_exchange_token=krotki.get("access_token") or ""))
    lista = _wolaj("/me/accounts", {"fields": "id,name,access_token", "limit": 100}, token=dlugi.get("access_token") or "", sekret=k["sekret"]).get("data") or []
    strony = [{"id": str(s["id"]), "nazwa": str(s.get("name") or s["id"]), "token": s["access_token"]} for s in lista if s.get("id") and s.get("access_token")]
    if not strony:
        raise BladAI("Facebook nie pokazał żadnej strony. Połącz jeszcze raz i zaznacz stronę turnieju, którą zarządzasz.")
    dawna = k.get("strona")
    _zapisz(dict(k, strony=strony, strona=dawna if dawna in [s["id"] for s in strony] else strony[0]["id"]))
    return _strona(_konfig())["nazwa"]


def _dostep(strona: str = "") -> tuple:
    """(id strony, token, sekret). Post raz zaplanowany zmieniamy na tej stronie, na którą poszedł."""
    k = _konfig()
    s = next((x for x in k.get("strony") or [] if x["id"] == strona), {}) if strona else _strona(k)
    if not s:
        raise BladAI("Facebook nie jest połączony. Zrób to w Ustawieniach.")
    return s["id"], s["token"], k["sekret"]


def test() -> dict:
    nr, token, sekret = _dostep()
    return {"opis": "Strona: " + str(_wolaj("/" + nr, {"fields": "name"}, token=token, sekret=sekret).get("name") or "")}


def zdjecie(dane: dict) -> dict:
    """Jedno zdjęcie do posta, jeszcze niewidoczne. Facebook trzyma je dobę, jeśli żaden post go nie użyje."""
    nr, token, sekret = _dostep()
    m = re.match(r"data:(image/(?:jpeg|png));base64,(.+)$", str(dane.get("dane") or ""), re.S)
    if not m:
        raise BladAI("Zdjęcie musi być w formacie JPG albo PNG.")
    bajty = base64.b64decode(m[2])
    if len(bajty) > 10 * 1024 * 1024:
        raise BladAI("Zdjęcie jest za duże (limit Facebooka to 10 MB).")
    d = _wolaj("/" + nr + "/photos", {"published": "false", "temporary": "true"}, "POST", token, sekret, (m[1], bajty))
    return {"zdjecie": str(d.get("id") or "")}


def _kiedy(v) -> int:
    try:
        kiedy = int(v)
    except (TypeError, ValueError):
        raise BladAI("Ustaw dzień i godzinę posta.")
    if kiedy < time.time() + NAJBLIZEJ - 30:
        raise BladAI("Facebook planuje posty najwcześniej 10 minut naprzód. Zmień godzinę.")
    if kiedy > time.time() + NAJDALEJ:
        raise BladAI("Facebook planuje posty najwyżej 30 dni naprzód. Wróć do tego posta bliżej terminu.")
    return kiedy


def _tresc(v) -> str:
    t = str(v or "").strip()
    if not t:
        raise BladAI("Post nie ma treści.")
    if "[uzupełnij" in t or "{{" in t:
        raise BladAI("W treści zostały miejsca do uzupełnienia.")
    return t


def _nr_posta(v) -> str:
    if not re.fullmatch(r"\d+_\d+", str(v or "")):
        raise BladAI("Nie znam tego posta.")
    return str(v)


def zaplanuj(dane: dict) -> dict:
    """Nowy post albo (gdy jest id) zmiana treści i godziny posta, który już czeka na Facebooku."""
    tresc, kiedy = _tresc(dane.get("tresc")), _kiedy(dane.get("kiedy"))
    if dane.get("id"):
        post = _nr_posta(dane["id"])
        nr, token, sekret = _dostep(post.split("_")[0])
        _wolaj("/" + post, {"message": tresc, "scheduled_publish_time": kiedy}, "POST", token, sekret)
        return {"id": post}
    nr, token, sekret = _dostep()
    pola = {"message": tresc, "published": "false", "scheduled_publish_time": kiedy, "unpublished_content_type": "SCHEDULED"}
    for i, z in enumerate(dane.get("zdjecia") or []):
        if not re.fullmatch(r"\d+", str(z)):
            raise BladAI("Zdjęcie nie doszło na Facebooka. Spróbuj jeszcze raz.")
        pola["attached_media[%d]" % i] = json.dumps({"media_fbid": str(z)})
    post = str(_wolaj("/" + nr + "/feed", pola, "POST", token, sekret).get("id") or "")
    if not post:
        raise BladAI("Facebook nie potwierdził posta. Sprawdź zaplanowane posty na stronie.")
    return {"id": post if "_" in post else nr + "_" + post}


def cofnij(dane: dict) -> dict:
    """Zdejmuje post, który jeszcze czeka. Opublikowanego nie rusza."""
    post = _nr_posta(dane.get("id"))
    nr, token, sekret = _dostep(post.split("_")[0])
    if _wolaj("/" + post, {"fields": "is_published"}, token=token, sekret=sekret).get("is_published"):
        raise BladAI("Ten post jest już opublikowany. Usuniesz go na Facebooku.")
    _wolaj("/" + post, {}, "DELETE", token, sekret)
    return {}


def opublikowane(dane: dict) -> dict:
    """Które z posłanych postów już wyszły: {id: adres}."""
    w = {}
    for post in [_nr_posta(x) for x in (dane.get("id") or [])[:25]]:
        try:
            nr, token, sekret = _dostep(post.split("_")[0])
            d = _wolaj("/" + post, {"fields": "is_published,permalink_url"}, token=token, sekret=sekret)
        except BladAI:
            continue
        if d.get("is_published"):
            adres = str(d.get("permalink_url") or "")
            w[post] = adres if re.match(r"https://([a-z0-9-]+\.)*facebook\.com/", adres) else ""
    return {"opublikowane": w}
