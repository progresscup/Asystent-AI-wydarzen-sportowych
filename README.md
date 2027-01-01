# Turniejowy Asystent AI

Prowadzi Twój turniej piłkarski od zapisów po dyplomy. Za darmo, na Twoim komputerze, bez zakładania konta.

**[Pobierz](https://progresscup.pl/pobieranie)** · **[Wypróbuj na stronie](https://progresscup.pl/#wyprobuj)** · **[Jak uruchomić](#jak-uruchomić)**

![Panel turniejowy: płatności i bohater, który mówi, co jest ważne na dziś](img/readme.jpg)

## Trzy kroki na start

1. Uzupełnij profil organizatora. Panel wstawi te dane do pism, regulaminu i ofert.
2. Dodaj turniej i zespoły.
3. Zajrzyj do bohatera w rogu ekranu. Powie, co jest ważne na dziś, i odpowie na pytanie, na przykład „Kto jeszcze nie zapłacił?”. Możesz mu też napisać: „Przypomnij mi w piątek o medalach”.

## Co robi

| Kłopot | Zakładka |
|---|---|
| Te same dane wpisywane w każde pismo | Profil organizatora |
| Nie wiadomo, od czego dziś zacząć | „Na dziś” w rogu ekranu |
| Co, kto i na kiedy | Turnieje, Kalendarz |
| Kto się zgłosił i kto zapłacił | Zapisy, Płatności |
| Podział zespołów na pokoje i lista dla ośrodka | Noclegi |
| Regulamin pisany od zera | Regulamin |
| Układanie meczów na boiska i godziny | Harmonogram |
| Wyniki na kartce, rodzice pytają o tabelę | Strona internetowa, Wyniki turnieju |
| Posiłki, szatnie, kartki dla sędziów | Organizer, Kartki sędziowskie |
| Wnioski o patronat i dotacje | Patronaty i wnioski, Konkursy i dotacje |
| Co obiecaliśmy sponsorowi | Partnerzy i sponsorzy |
| Co i kiedy napisać do trenerów i na Facebooka | Mailing, Social media |
| Ile kosztuje turniej, umowy i rachunki | Budżet, Umowy i faktury |
| Zaproszenie, dyplomy i nagrody | Zaproszenie, Dyplomy, Nagrody |
| Ile czego kupić | Magazyn, Zamówienia |
| Co poprawić za rok | Usprawnienia |

## Jak uruchomić

Pobierz plik dla swojego systemu i otwórz go:

- [Windows](https://github.com/progresscup/Asystent-AI-wydarzen-sportowych/releases/latest/download/Turniejowy-Asystent-AI-Windows.exe)
- [Mac z procesorem Apple](https://github.com/progresscup/Asystent-AI-wydarzen-sportowych/releases/latest/download/Turniejowy-Asystent-AI-Mac-Apple.dmg)
- [Mac z procesorem Intel](https://github.com/progresscup/Asystent-AI-wydarzen-sportowych/releases/latest/download/Turniejowy-Asystent-AI-Mac-Intel.dmg)
- [Linux](https://github.com/progresscup/Asystent-AI-wydarzen-sportowych/releases/latest/download/Turniejowy-Asystent-AI-Linux.AppImage)

Python i biblioteki są w środku. Panel działa wyłącznie na tym komputerze.

### Z kodu źródłowego

Potrzebny jest [Python](https://www.python.org/downloads/) 3.9 lub nowszy. Na Macu kliknij dwa razy `start.command`:
za pierwszym razem pobierze biblioteki do folderu `.venv`. Na innym komputerze uruchom w folderze panelu:

```bash
python3 -m pip install pdfplumber pypdfium2 pypdf "reportlab<5" python-docx python-pptx
python3 serwer.py 8790
```

i otwórz http://localhost:8790/. Na Windowsie zamiast `python3` wpisz `py`.

## Co możesz podpiąć

Podpinasz w Ustawieniach. Bez tego działa reszta panelu.

| Podpięcie | Co daje |
|---|---|
| Claude, Codex | Teksty, pisma, tłumaczenia i odpowiedzi bohatera. Twoja subskrypcja, bez klucza API |
| Własny model | Ollama, LM Studio, OpenRouter albo inny serwer zgodny z OpenAI |
| Formularze Google | Zgłoszenia trenerów wchodzą do listy zespołów |
| Gmail | Maile do trenerów o wybranej godzinie. Działa przez connector Gmaila na koncie Claude |
| Facebook | Posty z kalendarza turnieju na Twojej stronie |
| Canva | Zaproszenie, regulamin, harmonogram i organizer jako projekt |
| Fakturownia | Lista faktur, PDF i wystawianie |
| JEV (TypeSafe AI) | Ocena profilu, regulaminu, wniosków i tekstów na stronę |

**Claude i Codex** działają przez program `claude` (Claude Code) albo `codex` zainstalowany na Twoim komputerze i zalogowany
na Twoje konto. Treść trafia odpowiednio do Anthropic albo OpenAI.

**Własny model** dostaje treść tylko pod adres, który wpiszesz. Model lokalny musi zmieścić długie teksty: w Ollamie ustaw
`OLLAMA_CONTEXT_LENGTH=32768`. Szukanie w internecie działa przy Claude i Codex.

**Pytanie do bohatera** wysyła do wybranego modelu nazwy zespołów, wpłaty, noclegi, mecze, świadczenia partnerów, zadania
i stan magazynu. Telefony, maile, nazwiska trenerów, dane do faktur i uwagi z listy zespołów zostają w panelu.

## Gdzie są dane

Turnieje, zespoły i ustawienia leżą w pamięci przeglądarki. Po każdej zmianie panel odkłada ich kopię do `stan/kopie/`,
a w pustej przeglądarce proponuje jej wczytanie. Wgrane pliki i podpięcia są w folderze `stan/`, którego git nie obejmuje.

## Nowa wersja

Raz dziennie panel sprawdza na progresscup.pl numer najnowszej wersji. Nie wysyła przy tym danych turnieju. Gdy jest nowsza,
bohater daje znać, a Ty klikasz „Zaktualizuj” w Ustawieniach. Dane, podpięcia i własne obrazy w `img/` zostają.
Nowa wersja sama się nie wgrywa. Poprzednie pliki panelu trafiają do `stan/poprzednia-wersja/`, więc znajdziesz tam też swoje zmiany w kodzie.

Panel pobrany przez `git clone` aktualizujesz poleceniem `git pull`.

Budowa panelu: [dla programistów](DLA-PROGRAMISTOW.md).

## Licencja

Kod panelu: PolyForm Shield License 1.0.0, tekst w pliku `LICENSE`, z dodatkową zgodą w pliku `ZGODA-DLA-ORGANIZATOROW.md`.
Możesz zmieniać panel pod siebie.

Organizujesz turnieje, także płatne albo na zlecenie? Możesz używać panelu za darmo. Takiego użycia nie uznajemy za konkurencję.
Osobnej zgody Fundacji wymaga sprzedaż, wynajem lub udostępnianie samego panelu jako własnego produktu albo usługi.

Wiążące są teksty w obu plikach.

Nazwa i logo PROGRESS CUP (`img/logo.png`) oraz bohater marki (`img/bohater.png`) nie są objęte licencją kodu. W swojej wersji podmień je na własne.

Krój Anton (`fonty/`): Copyright 2020 The Anton Project Authors, SIL Open Font License 1.1.

Biblioteki, które panel pobiera przy pierwszym uruchomieniu, mają własne licencje:
MIT, BSD i Apache 2.0.
