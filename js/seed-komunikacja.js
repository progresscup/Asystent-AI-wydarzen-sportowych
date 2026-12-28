/* Wzory postów i plan publikacji. */

Object.assign(PC.seed, (function () {
  /* ============================================================
     SOCIAL MEDIA
     Szablony w rejestrze marki: hook w pierwszej linii, klaster emoji po hooku,
     konkretna data i rocznik, zero cen. Zmienne w podwójnych klamrach.
     ============================================================ */

  const KANALY = ['Facebook', 'Instagram', 'LinkedIn', 'Strona', 'Wszystkie'];
  const STATUSY_POSTU = ['Do napisania', 'Szkic gotowy', 'Zaakceptowany', 'Opublikowany'];

  const SZABLONY_POSTOW = [
    {
      id: 'sz-start-zapisow', nazwa: 'Start zapisów', kategoria: 'Zapisy', kanal: 'Facebook',
      tresc: '3… 2… 1… Zaczynamy‼️⚽️\n\nOtwieramy zapisy na {{nazwa}}‼️🏆🦅\n\n⚽️ Rocznik {{rocznik}} ({{format}})\n📅 {{zakres}}\n📍 {{miejsce}}\n🟢 {{dostepnosc}}\n\nZagraj z nami‼️⚽️❤️\n{{link}}\n📲 {{telefon}}\n📧 {{email}}'
    },
    {
      id: 'sz-ostatnie-miejsca', nazwa: 'Ostatnie miejsca', kategoria: 'Zapisy', kanal: 'Facebook',
      tresc: 'Zostały ostatnie miejsca na rocznik {{rocznik}}‼️⚽️\n\n' +
        '📅 {{zakres}}\n' +
        '📍 {{miejsce}}\n' +
        '⚽️ {{format}}\n\n' +
        'Kto jeszcze dopisuje drużynę?\n{{link}}'
    },
    {
      id: 'sz-komplet', nazwa: 'Komplet drużyn', kategoria: 'Zapisy', kanal: 'Facebook',
      tresc: 'Komplet‼️⚽️🔥\n\n' +
        'Rocznik {{rocznik}} ma pełną obsadę. {{zakres}}, {{miejsce}}.\n\n' +
        'Dziękujemy za zaufanie. Widzimy się na boisku.\n\n' +
        'Wolne miejsca zostały jeszcze na innych terminach: {{link}}'
    },
    {
      id: 'sz-tydzien-przed', nazwa: 'Tydzień przed turniejem', kategoria: 'Zapowiedź', kanal: 'Facebook',
      tresc: 'Za tydzień gramy‼️⚽️🔥\n\n' +
        '{{nazwa}} rocznika {{rocznik}}, {{zakres}}, {{miejsce}}.\n\n' +
        'Na miejscu ceremonia otwarcia, strefa rekreacji z konkursami, wyniki na żywo ' +
        'i ceremonia wręczenia nagród.\n\n' +
        'Trenerzy, do zobaczenia na miejscu‼️'
    },
    {
      id: 'sz-dzien-turnieju', nazwa: 'Dzień turnieju', kategoria: 'Relacja', kanal: 'Facebook',
      tresc: 'Już za chwilę pierwszy gwizdek sędziego‼️💪⚽️\n\n{{liczbaZespolow}} zespołów z rocznika {{rocznik}}, {{miejsce}}.\n\nŚledźcie zmagania zawodników na bieżąco‼️🏆'
    },
    {
      id: 'sz-zwyciezca', nazwa: 'Zwycięzca edycji', kategoria: 'Relacja', kanal: 'Facebook',
      tresc: '{{zwyciezca}} zwycięzcą {{edycji}}‼️⚽️🏆'
    },
    {
      id: 'sz-podsumowanie', nazwa: 'Podsumowanie po turnieju', kategoria: 'Relacja', kanal: 'Facebook',
      tresc: 'Dziękujemy za wspólnie napisaną historię {{edycji}}‼️❤️⚽️\n\nTo był niesamowity weekend‼️🏟️❤️'
    },
    {
      id: 'sz-partnerzy', nazwa: 'Podziękowania dla partnerów', kategoria: 'Partnerzy', kanal: 'Facebook',
      tresc: 'Dziękujemy partnerom turnieju {{nazwa}} rocznika {{rocznik}}‼️🤝\n\n' +
        'Patronat Honorowy\n{{patronaty}}\n' +
        '——————————\n' +
        'Główny Partner\n{{glownyPartner}}\n' +
        '——————————\n' +
        'Oficjalni Partnerzy\n{{partnerzy}}\n\n' +
        'Dzięki Wam dzieci mają gdzie grać‼️'
    },
    {
      id: 'sz-sponsor', nazwa: 'Zaproszenie dla sponsora', kategoria: 'Sponsoring', kanal: 'LinkedIn',
      tresc: '{{nazwa}}, {{zakres}}, {{miejsce}}‼️⚽️\n\n' +
        '{{liczbaZespolow}} drużyn, ich trenerzy i rodzice w jednym miejscu.\n\n' +
        'Szukasz kontaktu z rodzinami, które żyją sportem? ' +
        'Powiedz, co chcesz osiągnąć, a przygotujemy pakiet.\n\n' +
        '📧 {{email}}\n📞 {{telefon}}'
    },
    {
      id: 'sz-linkedin-po', nazwa: 'LinkedIn po edycji', kategoria: 'Relacja', kanal: 'LinkedIn',
      tresc: '{{liczbaZespolow}} zespołów na turnieju {{nazwa}} rocznika {{rocznik}}‼️⚽️🚀\n\n' +
        '{{zakres}}, kompleks {{miejsce}}. Dwa dni gry, ceremonia otwarcia, ' +
        'strefa rekreacji i ceremonia wręczenia nagród.\n\n' +
        'Organizatorem turnieju jest {{organizator}}.\n\n' +
        'Dziękuję {{podziekowanie}} za wsparcie tej edycji‼️🤝\n\n' +
        'Który rocznik chcielibyście zobaczyć u nas w kolejnym cyklu?'
    },
    {
      id: 'sz-wideo', nazwa: 'Premiera relacji wideo', kategoria: 'Relacja', kanal: 'Instagram',
      tresc: 'Relacja z turnieju {{nazwa}} rocznika {{rocznik}} jest już u nas‼️⚽️🎬\n\n' +
        '{{zakres}}, {{miejsce}}.\n\n' +
        'Znajdźcie swoją drużynę i podeślijcie nagranie dalej.'
    },
    {
      id: 'sz-nabor-girls', nazwa: 'Turniej dziewcząt', kategoria: 'Zapisy', kanal: 'Facebook',
      tresc: '{{nazwa}}, turniej dziewcząt‼️⚽️❤️\n\n' +
        'Osobny turniej dla dziewcząt, roczniki {{rocznik}}.\n\n' +
        '📅 {{zakres}}\n📍 {{miejsce}}\n⚽️ {{format}}\n🟢 {{dostepnosc}}\n\n' +
        'Zagrajcie z nami‼️\n{{link}}'
    }
  ];

  /* Plan publikacji przy turnieju: ile dni przed pierwszym dniem gry idzie który szablon. */
  const PLAN_PUBLIKACJI = [
    { dni: 30, szablonId: 'sz-start-zapisow', kanal: 'Facebook' },
    { dni: 21, szablonId: 'sz-ostatnie-miejsca', kanal: 'Facebook' },
    { dni: 7, szablonId: 'sz-tydzien-przed', kanal: 'Facebook' },
    { dni: 0, szablonId: 'sz-dzien-turnieju', kanal: 'Facebook' },
    { dni: -1, szablonId: 'sz-zwyciezca', kanal: 'Facebook' },
    { dni: -3, szablonId: 'sz-podsumowanie', kanal: 'Facebook' },
    { dni: -5, szablonId: 'sz-partnerzy', kanal: 'Facebook' },
    { dni: -8, szablonId: 'sz-wideo', kanal: 'Instagram' },
    { dni: -10, szablonId: 'sz-linkedin-po', kanal: 'LinkedIn' }
  ];

  /* ============================================================
     PRODUKCJA MATERIAŁÓW - plan dla ekipy zdjęciowej i montażowej
     Propozycja robocza. Terminy liczone od pierwszego dnia turnieju.
     ============================================================ */

  const TYPY_PRODUKCJI = ['Grafika', 'Nagranie', 'Montaż', 'Zdjęcia', 'Publikacja'];
  const STATUSY_PRODUKCJI = ['Do zlecenia', 'W robocie', 'Do akceptacji', 'Gotowe'];

  const PLAN_PRODUKCJI = [
    {
      dni: 30, typ: 'Grafika', tytul: 'Grafika zapowiadająca zapisy',
      opis: 'Rocznik, data, miejsce, format gry, informacja o wolnych miejscach. Formaty 1:1 i 9:16.'
    },
    {
      dni: 21, typ: 'Montaż', tytul: 'Teaser 15 sekund z materiałów poprzedniej edycji',
      opis: 'Pion 9:16, napisy zaszyte w obrazie, czytelne bez dźwięku, na końcu data i rocznik.'
    },
    {
      dni: 7, typ: 'Grafika', tytul: 'Grafika z listą drużyn',
      opis: 'Herby albo nazwy zgłoszonych klubów, data i miejsce. Format 1:1.'
    },
    {
      dni: 3, typ: 'Nagranie', tytul: 'Brief i plan ujęć dla ekipy na miejscu',
      opis: 'Godziny ceremonii, miejsca ustawienia kamer, lista logotypów partnerów do pokazania.'
    },
    {
      dni: 0, typ: 'Nagranie', tytul: 'Zdjęcia i nagrania z turnieju',
      opis: 'Obowiązkowo: ceremonia otwarcia, fragmenty gier z każdego boiska, strefa rekreacji, ' +
        'ceremonia wręczenia nagród, ujęcia z logotypami partnerów, reakcje rodziców. ' +
        'Zgody rodziców na wizerunek dzieci przed publikacją.'
    },
    {
      dni: -1, typ: 'Zdjęcia', tytul: 'Wybór 30-40 zdjęć do publikacji',
      opis: 'Obróbka, format pod Facebooka i Instagram, bez kadrów z dziećmi bez zgody rodzica.'
    },
    {
      dni: -3, typ: 'Montaż', tytul: 'Relacja wideo 60 sekund',
      opis: 'Pion 9:16 na Facebooka i Instagram. Otwarcie mocnym ujęciem, na końcu logotypy partnerów.'
    },
    {
      dni: -7, typ: 'Montaż', tytul: 'Film podsumowujący 2-3 minuty',
      opis: 'Poziom 16:9. Ceremonie, gry, strefa rekreacji, wypowiedzi trenerów. Materiał idzie też do sponsorów.'
    },
    {
      dni: -10, typ: 'Publikacja', tytul: 'Pakiet dla partnerów',
      opis: 'Zestawienie ujęć z ekspozycją logotypu każdego partnera plus zdjęcia do ich własnych kanałów.'
    }
  ];

  /* ============================================================
     Katalog magazynowy - propozycja do edycji, wczytywana na przycisk
     ============================================================ */

  /* Plan publikacji w social mediach dla jednego turnieju. */
  function publikacjeDlaTurnieju(db, turniej) {
    let dodano = 0;
    const maja = new Set(db.posty.filter((p) => p.turniejId === turniej.id).map((p) => p.szablonId));
    PLAN_PUBLIKACJI.forEach((p) => {
      if (maja.has(p.szablonId)) return;
      const szablon = SZABLONY_POSTOW.find((s) => s.id === p.szablonId);
      if (!szablon) return;
      db.posty.push({
        id: PC.util.uid('post'),
        tytul: szablon.nazwa,
        szablonId: szablon.id,
        kategoria: szablon.kategoria,
        kanal: p.kanal || szablon.kanal,
        turniejId: turniej.id,
        dataPub: PC.util.przesun(turniej.dataOd, -p.dni),
        status: 'Do napisania',
        tresc: '',
        notatki: ''
      });
      dodano++;
    });
    return dodano;
  }

  /* Plan produkcji materiałów dla jednego turnieju. */
  function produkcjaDlaTurnieju(db, turniej) {
    let dodano = 0;
    const maja = new Set(db.produkcja.filter((p) => p.turniejId === turniej.id).map((p) => p.tytul));
    PLAN_PRODUKCJI.forEach((p) => {
      if (maja.has(p.tytul)) return;
      db.produkcja.push({
        id: PC.util.uid('prod'),
        tytul: p.tytul,
        typ: p.typ,
        opis: p.opis,
        turniejId: turniej.id,
        termin: PC.util.przesun(turniej.dataOd, -p.dni),
        status: 'Do zlecenia',
        osoba: '',
        notatki: ''
      });
      dodano++;
    });
    return dodano;
  }

  return { KANALY, STATUSY_POSTU, SZABLONY_POSTOW, PLAN_PUBLIKACJI, TYPY_PRODUKCJI, STATUSY_PRODUKCJI, PLAN_PRODUKCJI, publikacjeDlaTurnieju, produkcjaDlaTurnieju };
})());
