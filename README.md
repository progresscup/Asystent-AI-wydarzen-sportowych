# Asystent AI wydarzeń sportowych

Prosty panel dla organizatorów turniejów piłkarskich dzieci i młodzieży. Działa na Twoim komputerze, bez zakładania konta.

| Kłopot | Zakładka |
|---|---|
| Te same dane wpisywane w każde pismo | Profil organizatora |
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

Kliknij dwa razy `start.command` (macOS) albo uruchom:

```bash
python3 serwer.py 8790
```

i otwórz http://localhost:8790/. Serwer słucha wyłącznie na tym komputerze (127.0.0.1).

Potrzebny jest Python 3.9 lub nowszy oraz biblioteki do plików PDF i PPTX:

```bash
python3 -m pip install pymupdf pypdf reportlab python-docx python-pptx
```

## Co jest opcjonalne

Podpinasz w Ustawieniach. Bez tego działa reszta panelu.

- **Model AI.** Teksty na stronę, pomoc przy profilu i tłumaczenia idą przez program `claude` (Claude Code) albo `codex`
  zainstalowany na Twoim komputerze i zalogowany na Twoje konto. Treść trafia odpowiednio do Anthropic albo OpenAI.
- **Canva.** Regulamin, harmonogram i organizer otwierają się jako projekt na Twoim koncie.
- **Formularze Google.** Formularze zgłoszeniowe na Twoim koncie Google, odpowiedzi wchodzą do listy zespołów.
- **JEV (TypeSafe AI).** Ocena profilu, regulaminu, wniosków i tekstów na stronę.
- **Gmail, Facebook, Fakturownia.** Maile, posty i faktury na Twoich kontach.

## Gdzie są dane

Turnieje, zespoły i ustawienia leżą w pamięci przeglądarki. Po każdej zmianie panel odkłada ich kopię do `stan/kopie/`,
a w pustej przeglądarce proponuje jej wczytanie. Wgrane pliki i podpięcia są w folderze `stan/`, którego git nie obejmuje.

## Licencja

Kod panelu: GNU Affero General Public License w wersji 3, tekst w pliku `LICENSE`. Kto zmieni panel i udostępni go innym,
także jako usługę w internecie, udostępnia też kod swojej wersji na tej samej licencji. 

Nazwa i logo PROGRESS CUP (`img/logo.png`) nie są objęte licencją kodu. W swojej wersji podmień je na własne.

Krój Anton (`fonty/`): Copyright 2020 The Anton Project Authors, SIL Open Font License 1.1.
