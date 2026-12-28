# -*- coding: utf-8 -*-
"""Strażnik wysyłki przez connector Gmail (hak PreToolUse w Claude Code, woła go poczta.py).

Model ma tylko nacisnąć „wyślij”. Adres, temat, treść i załączniki podstawia ten plik z gotowego maila, więc model nie może
ich zmienić. Jedno wywołanie to jeden mail: znacznik „poszlo” blokuje drugą próbę, a inne narzędzia są odrzucane."""
import json
import os
import sys


def odmow(powod):
    return {"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "deny", "permissionDecisionReason": powod}}


def main():
    katalog = sys.argv[1]
    if not str(json.load(sys.stdin).get("tool_name") or "").endswith("Gmail__send_message"):
        return odmow("Dozwolona jest tylko wysyłka przygotowanego maila.")
    with open(os.path.join(katalog, "mail.json"), encoding="utf-8") as f:
        mail = json.load(f)
    try:
        os.close(os.open(os.path.join(katalog, "poszlo"), os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600))
    except FileExistsError:
        return odmow("Ten mail już wyszedł.")
    return {"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "allow", "updatedInput": mail}}


if __name__ == "__main__":
    print(json.dumps(main(), ensure_ascii=False))
