# -*- coding: utf-8 -*-
"""Strażnik connectora Canva (hak PreToolUse w Claude Code, woła go canva.py).

Model tylko uruchamia wypełnienie szablonu. Numer szablonu, tytuł i treść pól podstawia ten plik, więc model ich nie widzi
i nie może zmienić. Jedno wywołanie to jeden projekt, inne narzędzia są odrzucane."""
import json
import os
import sys


def odmow(powod):
    return {"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "deny", "permissionDecisionReason": powod}}


def main():
    katalog = sys.argv[1]
    if not str(json.load(sys.stdin).get("tool_name") or "").endswith("Canva__autofill-design"):
        return odmow("Dozwolone jest tylko wypełnienie szablonu.")
    with open(os.path.join(katalog, "szablon.json"), encoding="utf-8") as f:
        dane = json.load(f)
    try:
        os.close(os.open(os.path.join(katalog, "poszlo"), os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600))
    except FileExistsError:
        return odmow("Projekt już powstał.")
    return {"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "allow", "updatedInput": dane}}


if __name__ == "__main__":
    print(json.dumps(main(), ensure_ascii=False))
