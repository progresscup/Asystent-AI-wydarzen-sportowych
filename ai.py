# -*- coding: utf-8 -*-
"""Wybór modelu w panelu turniejowym: Claude Code albo Codex (GPT), oba przez program (CLI)
na koncie użytkownika, czyli na jego subskrypcji, bez kluczy API w panelu, albo własny model
pod adresem podanym w Ustawieniach (ai_wlasny.py).

Blok „Model AI” w menu (GET i POST /api/ai, js/ai.js) trzyma w stan/ai.json, kto odpowiada,
oraz dla Claude i Codex model i moc (low, medium, high). Zmiana działa od następnego
wywołania, bez restartu serwera.
- Claude Code: claude -p, model w --model, moc w --effort, odpowiedź w schemacie (--json-schema).
- Codex: codex exec w pustym katalogu, tylko do odczytu; model w -m, moc w model_reasoning_effort,
  schemat w --output-schema.

Program musi być zainstalowany i zalogowany na komputerze, na którym działa panel.
Uwaga: przy Codex treść zadania idzie do OpenAI, przy Claude Code do Anthropic, przy własnym modelu pod jego adres.
"""

from __future__ import annotations

import glob
import json
import os
import re
import shlex
import shutil
import subprocess
import tempfile
import threading
import time
from pathlib import Path

import ai_wlasny

KATALOG = Path(__file__).resolve().parent
PLIK = KATALOG / "stan" / "ai.json"
POZIOMY = ("low", "medium", "high", "xhigh", "max", "ultra")   # wszystkie znane; każdy program ma swój podzbiór
POZIOMY_CLAUDE = ("low", "medium", "high", "xhigh", "max")     # claude --help: --effort low|medium|high|xhigh|max
PROGRAMY = ("claude", "codex")
DOSTAWCY = PROGRAMY + ("wlasny",)
NAZWY = {"claude": "Claude Code", "codex": "Codex", "wlasny": "Własny model"}
DOMYSLNE = {"dostawca": "claude", "claude": {"model": "", "moc": "medium"}, "codex": {"model": "", "moc": "medium"},
            "wlasny": {"adres": "", "model": ""}}
MODELE_CLAUDE = [{"id": "", "nazwa": "Model zadania"}, {"id": "fable", "nazwa": "Fable"}, {"id": "opus", "nazwa": "Opus"},
                 {"id": "sonnet", "nazwa": "Sonnet"}, {"id": "haiku", "nazwa": "Haiku"}]
MNOZNIK_CZASU = {"low": 1.0, "medium": 1.0, "high": 1.5, "xhigh": 2.0, "max": 3.0, "ultra": 4.0}
RE_MODEL = re.compile(r"^[A-Za-z0-9._:\-]{0,80}$")
BLOKADA = threading.Lock()
OSTATNIE: list = []          # ostatnie wywołania tego procesu, do podpowiedzi w bloku


class BladAI(RuntimeError):
    """Dziedziczy po RuntimeError, bo moduły panelu łapią RuntimeError."""


# ------------------------------------------------------------------ ustawienia z bloku w menu

def ustawienia() -> dict:
    wynik = json.loads(json.dumps(DOMYSLNE))
    try:
        z_pliku = json.loads(PLIK.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return wynik
    if not isinstance(z_pliku, dict):
        return wynik
    if z_pliku.get("dostawca") in DOSTAWCY:
        wynik["dostawca"] = z_pliku["dostawca"]
    x = z_pliku.get("wlasny")
    if isinstance(x, dict):
        wynik["wlasny"] = {"adres": str(x.get("adres") or ""), "model": str(x.get("model") or "")}
    for d in PROGRAMY:
        x = z_pliku.get(d)
        if isinstance(x, dict):
            if isinstance(x.get("model"), str) and RE_MODEL.match(x["model"].strip()):
                wynik[d]["model"] = x["model"].strip()
            if x.get("moc") in POZIOMY:
                wynik[d]["moc"] = x["moc"]
        dozwolone = poziomy(d, wynik[d]["model"])
        if wynik[d]["moc"] not in dozwolone:
            wynik[d]["moc"] = dozwolone[-1]
    return wynik


def poziomy(d: str, model: str = "") -> list:
    """Poziomy mocy, które dany program przyjmie: Claude Code ze swojej listy, Codex z katalogu modelu."""
    if d == "claude":
        return list(POZIOMY_CLAUDE)
    try:
        dane = json.loads(Path(os.path.expanduser("~/.codex/models_cache.json")).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        dane = {}
    modele = [m for m in (dane.get("models", []) if isinstance(dane, dict) else [])
              if isinstance(m, dict) and m.get("visibility") == "list"]
    wybrany = next((m for m in modele if m.get("slug") == model), modele[0] if modele else {})
    lista = [str(x.get("effort")) for x in (wybrany.get("supported_reasoning_levels") or []) if isinstance(x, dict)]
    lista = [p for p in POZIOMY if p in lista]
    return lista or ["low", "medium", "high"]


def zapisz(nowe) -> dict:
    with BLOKADA:
        if not isinstance(nowe, dict):
            raise BladAI("Oczekiwano obiektu z ustawieniami.")
        ust = ustawienia()
        if "dostawca" in nowe:
            if nowe["dostawca"] not in DOSTAWCY:
                raise BladAI("Nieznany dostawca: wybierz Claude, Codex albo własny model.")
            ust["dostawca"] = nowe["dostawca"]
        if isinstance(nowe.get("wlasny"), dict):
            try:
                _zapisz_wlasny(ust["wlasny"], nowe["wlasny"])
            except ai_wlasny.BladModelu as e:
                raise BladAI(str(e))
            if not ust["wlasny"]["adres"] and ust["dostawca"] == "wlasny":
                ust["dostawca"] = "claude"
        for d in PROGRAMY:
            x = nowe.get(d)
            if x is None:
                continue
            if not isinstance(x, dict):
                raise BladAI("Ustawienia " + d + " muszą być obiektem.")
            if "model" in x:
                if not isinstance(x["model"], str) or not RE_MODEL.match(x["model"].strip()):
                    raise BladAI("Nazwa modelu ma niedozwolone znaki.")
                ust[d]["model"] = x["model"].strip()
            if "moc" in x:
                dozwolone = poziomy(d, ust[d]["model"])
                if x["moc"] not in dozwolone:
                    raise BladAI("Moc musi być jedną z: " + ", ".join(dozwolone) + ".")
                ust[d]["moc"] = x["moc"]
            dozwolone = poziomy(d, ust[d]["model"])
            if ust[d]["moc"] not in dozwolone:
                ust[d]["moc"] = dozwolone[-1]
        PLIK.parent.mkdir(parents=True, exist_ok=True)
        tmp = PLIK.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(ust, ensure_ascii=False, indent=2), encoding="utf-8")
        os.replace(tmp, PLIK)
        return ust


def _zapisz_wlasny(ust: dict, x: dict) -> None:
    """Adres, model i klucz własnego modelu. Klucz należy do adresu, więc przy innym adresie stary znika."""
    if "model" in x:
        if not isinstance(x["model"], str) or not ai_wlasny.RE_MODEL.match(x["model"].strip()):
            raise BladAI("Nazwa modelu ma niedozwolone znaki.")
    adres = ai_wlasny.adres(str(x["adres"] or "")) if "adres" in x else ust["adres"]
    if adres != ust["adres"]:
        ai_wlasny.zapisz_klucz("")
        ust.update(adres=adres, model="")
    if x.get("klucz"):
        ai_wlasny.zapisz_klucz(str(x["klucz"]))
    if "model" in x:
        ust["model"] = x["model"].strip()
    for k in [k for k in _PAMIEC if k.startswith("wlasny:")]:
        _PAMIEC.pop(k, None)


# ------------------------------------------------------------------ programy na tym komputerze

def _wersja(sciezka: str) -> tuple:
    m = re.search(r"(\d+)\.(\d+)\.(\d+)", sciezka)
    return tuple(int(x) for x in m.groups()) if m else (0, 0, 0)


def _najnowszy(wzorce: list) -> str:
    kandydaci = [k for w in wzorce for k in glob.glob(os.path.expanduser(w)) if os.access(k, os.X_OK)]
    return max(kandydaci, key=_wersja) if kandydaci else ""


def claude_bin() -> str:
    """claude ze zmiennej CLAUDE_BIN, z PATH albo najnowszy z rozszerzenia VS Code i aplikacji Claude."""
    p = (os.environ.get("CLAUDE_BIN") or "").strip()
    if p and os.access(p, os.X_OK):
        return p
    return shutil.which("claude") or _najnowszy([
        "~/.local/bin/claude", "~/.local/bin/claude.exe",
        "~/.vscode/extensions/anthropic.claude-code-*/resources/native-binary/claude",
        "~/Library/Application Support/Claude/claude-code/*/*/claude.app/Contents/MacOS/claude"])


def codex_bin() -> str:
    """codex ze zmiennej CODEX_BIN, z PATH albo najnowszy z rozszerzenia OpenAI do VS Code i aplikacji Codex."""
    p = (os.environ.get("CODEX_BIN") or "").strip()
    if p and os.access(p, os.X_OK):
        return p
    return shutil.which("codex") or _najnowszy([
        "~/.local/bin/codex", "~/AppData/Local/Programs/OpenAI/Codex/bin/codex.exe",
        "~/.vscode/extensions/openai.chatgpt-*/bin/*/codex", "~/.cursor/extensions/openai.chatgpt-*/bin/*/codex",
        "/Applications/Codex.app/Contents/Resources/codex"])


def binarka(d: str) -> str:
    return codex_bin() if d == "codex" else claude_bin()


def modele_codex() -> list:
    """Modele z podręcznego katalogu Codex (~/.codex/models_cache.json), te, które Codex sam pokazuje na liście.
    Model z config.toml konto potrafi odrzucić, więc bez wyboru bierzemy pierwszy z katalogu."""
    wynik = []
    try:
        dane = json.loads(Path(os.path.expanduser("~/.codex/models_cache.json")).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        dane = {}
    for m in dane.get("models", []) if isinstance(dane, dict) else []:
        if isinstance(m, dict) and m.get("visibility") == "list" and m.get("slug") and RE_MODEL.match(str(m["slug"])):
            wynik.append({"id": m["slug"], "nazwa": str(m.get("display_name") or m["slug"])})
    return wynik or [{"id": "", "nazwa": "Domyślny (z ustawień Codex)"}]


_PAMIEC = {}


def _z_pamieci(klucz: str, ttl: int, wylicz):
    t, v = _PAMIEC.get(klucz, (0, None))
    if time.time() - t > ttl:
        v = wylicz()
        _PAMIEC[klucz] = (time.time(), v)
    return v


def _wlasny() -> dict:
    """Połączenie z własnym modelem i lista modeli z jego serwera, odświeżane co minutę."""
    a = ustawienia()["wlasny"]["adres"]
    if not a:
        return {"jest": False, "zalogowany": False, "opis": "Nie podano adresu.", "modele": []}

    def sprawdz():
        try:
            return {"jest": True, "zalogowany": True, "opis": "Połączono", "modele": ai_wlasny.modele(a)}
        except RuntimeError as e:
            opis = "Serwer modelu odpowiada za długo." if str(e) == "czas" else str(e)
            return {"jest": True, "zalogowany": False, "opis": opis, "modele": []}
    return _z_pamieci("wlasny:" + a, 60, sprawdz)


def konto(d: str) -> dict:
    """Czy program jest i czy jest zalogowany. Sprawdzane co dwie minuty, żeby blok nie wołał programu przy każdym odczycie."""
    if d == "wlasny":
        w = _wlasny()
        return {"jest": w["jest"], "zalogowany": w["zalogowany"], "opis": w["opis"]}
    b = binarka(d)
    if not b:
        return {"jest": False, "zalogowany": False, "opis": "Na tym Macu nie ma programu " + NAZWY[d] + "."}

    def sprawdz():
        try:
            if d == "codex":
                r = subprocess.run([b, "login", "status"], capture_output=True, text=True, timeout=20)
                tekst = ((r.stdout or "") + (r.stderr or "")).strip()
                ok = r.returncode == 0 and "not logged" not in tekst.lower()
                if ok:
                    return {"jest": True, "zalogowany": True, "opis": "Zalogowano (ChatGPT)" if "chatgpt" in tekst.lower() else "Zalogowano"}
                return {"jest": True, "zalogowany": False, "opis": "Niezalogowano. Otwórz Codex i zaloguj się."}
            r = subprocess.run([b, "auth", "status"], capture_output=True, text=True, timeout=20)
            j = json.loads(r.stdout or "{}")
            if j.get("loggedIn"):
                return {"jest": True, "zalogowany": True, "opis": "Zalogowano (" + str(j.get("authMethod") or "konto") + ")"}
            return {"jest": True, "zalogowany": False, "opis": "Niezalogowano. Otwórz Claude Code i zaloguj się."}
        except (OSError, ValueError, subprocess.SubprocessError) as e:
            return {"jest": True, "zalogowany": False, "opis": "Nie udało się sprawdzić konta: " + str(e)[:100]}
    return _z_pamieci("konto:" + d + ":" + b, 120, sprawdz)


def podpiecie(d: str) -> dict:
    """Polecenia do wklejenia w Terminalu albo PowerShellu: instalacja (gdy programu nie ma) i logowanie."""
    win = os.name == "nt"
    b = binarka(d)
    if b:
        zaloguj = d if shutil.which(d) else ('& "' + b + '"' if win else shlex.quote(b))
        instaluj = ""
    elif d == "claude":
        instaluj = "irm https://claude.ai/install.ps1 | iex" if win else "curl -fsSL https://claude.ai/install.sh | bash"
        zaloguj = '& "$env:USERPROFILE\\.local\\bin\\claude.exe"' if win else "~/.local/bin/claude"
    else:
        instaluj = "irm https://chatgpt.com/codex/install.ps1 | iex" if win else "curl -fsSL https://chatgpt.com/codex/install.sh | sh"
        zaloguj = '& "$env:LOCALAPPDATA\\Programs\\OpenAI\\Codex\\bin\\codex.exe"' if win else "~/.local/bin/codex"
    return {"system": "win" if win else "mac", "instaluj": instaluj, "zaloguj": zaloguj + (" auth login" if d == "claude" else " login")}


def stan(swiezo: bool = False) -> dict:
    if swiezo:       # po „Sprawdź”: nie czekamy dwóch minut na nowy stan konta
        for k in [k for k in list(_PAMIEC) if k.startswith("konto:")]:
            _PAMIEC.pop(k, None)
    return {"podpiecie": {d: podpiecie(d) for d in PROGRAMY},
            "ustawienia": ustawienia(), "poziomy": {d: poziomy(d, ustawienia()[d]["model"]) for d in PROGRAMY},
            "modele": {"claude": MODELE_CLAUDE, "codex": modele_codex(), "wlasny": [{"id": m, "nazwa": m} for m in _wlasny()["modele"]]},
            "klucz": bool(ai_wlasny.klucz()),
            "konto": {d: konto(d) for d in DOSTAWCY}, "ostatnie": OSTATNIE[-5:]}


def gotowy(tylko_claude: bool = False, dostawca: str = "") -> str:
    """Pusty napis, gdy wybrany program jest i jest zalogowany; inaczej powód do pokazania w panelu."""
    d = "claude" if tylko_claude else (dostawca if dostawca in DOSTAWCY else ustawienia()["dostawca"])
    k = konto(d)
    if d == "wlasny":
        return "" if k["zalogowany"] else "Własny model: " + k["opis"]
    if not k["jest"]:
        return k["opis"] + ("" if tylko_claude else " Przełącz model w bloku Model AI w menu.")
    if not k["zalogowany"]:
        return NAZWY[d] + ": " + k["opis"]
    return ""


# ------------------------------------------------------------------ wywołanie

def _json_z_tekstu(tekst: str):
    t = re.sub(r"^```(?:json)?\s*|\s*```$", "", (tekst or "").strip())
    a, b = t.find("{"), t.rfind("}")
    if a < 0 or b <= a:
        return None
    try:
        x = json.loads(t[a:b + 1])
    except ValueError:
        return None
    return x if isinstance(x, dict) else None


def _zapisz_ostatnie(info: dict) -> None:
    with BLOKADA:
        OSTATNIE.append(info)
        del OSTATNIE[:-10]


def _z_wlasnego(system: str, wejscie: str, schemat: dict, narzedzia: str, timeout: int, model: str, adres: str, zadanie: str) -> dict:
    if "Web" in narzedzia:
        raise BladAI("Własny model nie szuka w internecie. Do tego zadania przełącz na Claude albo Codex w bloku Model AI w menu.")
    model = model or next(iter(_wlasny()["modele"]), "")
    if not model:
        raise BladAI("Własny model: wpisz nazwę modelu w Ustawieniach.")
    limit = timeout * 3        # model na własnym komputerze liczy dłużej
    start = time.time()
    info = {"zadanie": zadanie, "dostawca": "wlasny", "model": model, "moc": "", "kiedy": time.strftime("%Y-%m-%d %H:%M:%S"), "ok": False}
    try:
        wynik = ai_wlasny.odpowiedz(adres, model, system, wejscie, schemat, limit)
        info["ok"] = True
        return wynik
    except RuntimeError as e:
        raise BladAI("Własny model nie odpowiedział w ciągu %d min. Wybierz mniejszy model." % (limit // 60) if str(e) == "czas" else str(e))
    finally:
        info["sekundy"] = round(time.time() - start, 1)
        _zapisz_ostatnie(info)


def uruchom(system: str, wejscie: str, schemat: dict, narzedzia: str = "", timeout: int = 150, model_zadania: str = "",
            katalog: str = "", ustawienia_claude: dict | None = None, tylko_claude: bool = False, zadanie: str = "",
            dostawca: str = "", model: str = "", moc: str = "") -> dict:
    """Jedno wywołanie modelu wybranego w bloku Model AI. Zwraca obiekt zgodny ze schematem albo rzuca BladAI.

    narzedzia: lista narzędzi Claude Code („WebSearch,WebFetch”, „Read,Grep,Glob,...”); Codex dostaje z tego
    tylko szukanie w sieci. katalog: Claude Code pracuje w nim z CLAUDE.md, a system dopisuje się do domyślnego
    (tylko z tylko_claude=True). ustawienia_claude: --settings dla Claude Code (zakazy czytania)."""
    u = ustawienia()
    # dostawca, model i moc z argumentów nadpisują blok Model AI
    d = "claude" if tylko_claude else (dostawca if dostawca in DOSTAWCY else u["dostawca"])
    if katalog and d != "claude":
        raise BladAI("Praca w folderze bazy działa tylko przez Claude Code.")
    brak = gotowy(tylko_claude, d)
    if brak:
        raise BladAI(brak)
    if d == "wlasny":
        return _z_wlasnego(system, wejscie, schemat, narzedzia, timeout, model or u["wlasny"]["model"], u["wlasny"]["adres"], zadanie)
    b = binarka(d)
    nazwa = NAZWY[d]
    wymuszony_model = model if RE_MODEL.match(model or "") else ""
    moc = moc if moc in poziomy(d, wymuszony_model or u[d]["model"]) else u[d]["moc"]
    limit = int(timeout * MNOZNIK_CZASU.get(moc, 1.0))
    start = time.time()
    info = {"zadanie": zadanie, "dostawca": d, "model": "", "moc": moc, "kiedy": time.strftime("%Y-%m-%d %H:%M:%S")}

    with tempfile.TemporaryDirectory(prefix="turniej-ai-") as kat:
        if d == "claude":
            model = wymuszony_model or u[d]["model"] or model_zadania
            info["model"] = model or "domyślny"
            srodowisko = {k: v for k, v in os.environ.items() if k not in ("ANTHROPIC_API_KEY", "ANTHROPIC_BASE_URL")}
            polecenie = [b, "-p", "--tools", narzedzia, "--append-system-prompt" if katalog else "--system-prompt", system,
                         "--output-format", "json", "--no-session-persistence", "--strict-mcp-config",
                         "--permission-mode", "dontAsk", "--effort", moc, "--json-schema", json.dumps(schemat, ensure_ascii=False)]
            if narzedzia:
                polecenie += ["--allowedTools", narzedzia]
            if model:
                polecenie += ["--model", model]
            if ustawienia_claude:
                polecenie += ["--settings", json.dumps(ustawienia_claude, ensure_ascii=False)]
            prompt, cwd = wejscie, katalog or kat
        else:
            model = wymuszony_model or u[d]["model"] or modele_codex()[0]["id"]
            info["model"] = model or "domyślny"
            srodowisko = {k: v for k, v in os.environ.items() if k not in ("OPENAI_API_KEY", "CODEX_API_KEY", "OPENAI_BASE_URL")}
            sch = os.path.join(kat, "schemat.json")
            Path(sch).write_text(json.dumps(schemat, ensure_ascii=False), encoding="utf-8")
            polecenie = [b, "exec", "--skip-git-repo-check", "--ephemeral", "-s", "read-only", "-C", kat,
                         "-o", os.path.join(kat, "odpowiedz.txt"), "--output-schema", sch,
                         "-c", 'model_reasoning_effort="' + moc + '"']
            if model:
                polecenie += ["-m", model]
            if "WebSearch" in narzedzia or "WebFetch" in narzedzia:
                polecenie += ["-c", 'web_search="live"']
            polecenie.append("-")
            prompt = "Instrukcje systemowe (obowiązują bezwzględnie):\n" + system + "\n\n" + wejscie
            cwd = kat
        try:
            r = subprocess.run(polecenie, input=prompt, cwd=cwd, env=srodowisko, capture_output=True, text=True, timeout=limit)
        except subprocess.TimeoutExpired:
            info.update(sekundy=round(time.time() - start, 1), ok=False)
            _zapisz_ostatnie(info)
            raise BladAI(nazwa + " nie odpowiedział w ciągu " + (str(limit // 60) + " min" if limit >= 120 else str(limit) + " s")
                         + ". Spróbuj jeszcze raz albo ustaw niższą moc.")
        info["sekundy"] = round(time.time() - start, 1)

        if d == "claude":
            try:
                wynik = json.loads(r.stdout or "{}")
            except ValueError:
                wynik = {}
            obiekt = wynik.get("structured_output")
            if not isinstance(obiekt, dict):
                obiekt = _json_z_tekstu(str(wynik.get("result") or ""))
            if r.returncode != 0 or wynik.get("is_error") or not isinstance(obiekt, dict):
                info["ok"] = False
                _zapisz_ostatnie(info)
                opis = (str(wynik.get("result") or "") or r.stderr or r.stdout or "brak odpowiedzi").strip()[:300]
                raise BladAI("Claude Code nie odpowiedział: " + opis)
        else:
            try:
                tekst = Path(kat, "odpowiedz.txt").read_text(encoding="utf-8").strip()
            except OSError:
                tekst = ""
            obiekt = _json_z_tekstu(tekst)
            if r.returncode != 0 or not isinstance(obiekt, dict):
                info["ok"] = False
                _zapisz_ostatnie(info)
                opis = (r.stderr or "").strip() or tekst or "brak odpowiedzi"
                if re.search(r"out of credits|insufficient[_ ](quota|credits)|usage limit|quota exceeded", opis, re.I):
                    raise BladAI("Codex: wyczerpany limit subskrypcji. Przełącz na Claude w bloku Model AI w menu.")
                raise BladAI("Codex nie odpowiedział: " + opis[-300:])
    info["ok"] = True
    _zapisz_ostatnie(info)
    return obiekt
