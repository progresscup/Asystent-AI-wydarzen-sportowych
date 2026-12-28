/* Szablony maili do trenerów i sponsorów oraz ścieżka wysyłek liczona od daty turnieju.

   Zmienne w podwójnych klamrach podstawia widok Mailing z turnieju, ustawień i profilu.
   Czego nie ma w danych, zostaje w nawiasie [uzupełnij: ...]. */

window.PC = window.PC || {};

PC.maile = (function () {

  const daneDoWplaty = () => PC.daneOrganizatora.wplata(), podpis = () => PC.daneOrganizatora.podpis();

  const TYPY = ['Trenerzy', 'Sponsorzy'];

  /* Szablony. Zmienne w podwójnych klamrach podstawia widok Mailing.
     `typ` mówi, do kogo mail idzie: inna ścieżka dla trenerów, inna dla sponsorów. */
  const SZABLONY = [
    {
      id: 'pierwszenstwo', typ: 'Trenerzy',
      nazwa: 'Zapisy: pierwszeństwo',
      opis: 'Do zespołów, które już u Was grały. Kilka dni przed otwarciem zapisów dla wszystkich.',
      temat: 'Zapisy {{turniej}}',
      tresc:
        'Cześć,\n' +
        'startujemy z zapisami na {{turniej}}. Zespoły, które już u nas grały, mogą zgłosić się wcześniej.\n' +
        '\n' +
        'Skorzystajcie z pierwszeństwa, zanim otworzymy zapisy dla wszystkich.\n' +
        '\n' +
        'Termin: {{terminSlownie}}, turniej {{ileDni}} ({{format}})\n' +
        'Miejsce: {{miejsce}}\n' +
        '\n' +
        'Link do zaproszenia:\n' +
        '{{linkZaproszenia}}\n' +
        '\n' +
        'Zainteresowane zespoły proszę o odpowiedź zwrotną, wyślę formularz zgłoszeniowy.\n' +
        '\n' +
        'Dobrego dnia,\n' +
        '\n' +
        '{{podpis}}'
    },
    {
      id: 'zaproszenie', typ: 'Trenerzy',
      nazwa: 'Zapisy dla wszystkich',
      opis: 'Termin, miejsce, koszt i formularz.',
      temat: 'Zaproszenie {{turniej}}',
      tresc:
        'Cześć,\n' +
        'otwieramy zapisy na {{turniej}}.\n' +
        '\n' +
        'Termin: {{terminSlownie}}, turniej {{ileDni}} ({{format}})\n' +
        'Miejsce: {{miejsce}}\n' +
        'Wpisowe za zespół: {{wpisowe}}\n' +
        '\n' +
        '1. Link do zaproszenia:\n' +
        '{{linkZaproszenia}}\n' +
        '\n' +
        '2. Formularz zgłoszeniowy:\n' +
        '{{linkZapisow}}\n' +
        '{{noclegWFormularzu}}\n' +
        '\n' +
        'W razie pytań jestem do dyspozycji.\n' +
        '\n' +
        'Dobrego dnia,\n' +
        '\n' +
        '{{podpis}}'
    },
    {
      id: 'formularz', typ: 'Trenerzy',
      nazwa: 'Odpowiedź: formularz zgłoszeniowy',
      opis: 'Dla zespołu, który odpisał, że chce zagrać. Bez daty, wysyłasz od razu.',
      temat: 'Formularz zgłoszeniowy {{turniej}}',
      tresc:
        'Cześć,\n' +
        'przesyłam formularz rejestracyjny.\n' +
        '\n' +
        '1. Formularz:\n' +
        '{{linkZapisow}}\n' +
        '{{noclegWFormularzu}}\n' +
        '\n' +
        '2. Link do zaproszenia:\n' +
        '{{linkZaproszenia}}\n' +
        '\n' +
        'Prośba również pamiętać o opłacie rejestracyjnej ({{zaliczka}}) w ciągu 7 dni.\n' +
        '\n' +
        '{{daneDoWplaty}}\n' +
        '\n' +
        'Dobrego dnia,\n' +
        '\n' +
        '{{podpis}}'
    },
    {
      id: 'rejestracyjna', typ: 'Trenerzy',
      nazwa: 'Opłata rejestracyjna',
      opis: 'Przypomnienie dla zespołów bez pierwszej wpłaty. Odliczana od wpisowego.',
      temat: 'Opłata rejestracyjna {{turniej}}',
      tresc:
        'Cześć,\n' +
        'przypominam się z prośbą o dokonanie opłaty rejestracyjnej na {{turniej}}.\n' +
        '\n' +
        '1. Link do zaproszenia:\n' +
        '{{linkZaproszenia}}\n' +
        '\n' +
        '2. Opłata rejestracyjna: {{zaliczka}} (będzie odjęta od wpisowego za zespół: {{wpisowe}}).\n' +
        '\n' +
        '{{daneDoWplaty}}\n' +
        '\n' +
        'Dobrego dnia,\n' +
        '\n' +
        '{{podpis}}'
    },
    {
      id: 'lista', typ: 'Trenerzy',
      nazwa: 'Lista zespołów',
      opis: 'Kto wypełnił formularz, z prośbą o sprawdzenie.',
      temat: 'Lista zespołów {{turniej}}',
      tresc:
        'Cześć,\n' +
        'przesyłam obecną listę zespołów, które wypełniły formularz zgłoszeniowy. Jeśli zgłaszaliście zespół, a nie ma Was na liście, to prośba uzupełnić formularz.\n' +
        '\n' +
        '{{listaZespolow}}\n' +
        '\n' +
        '1. Formularz:\n' +
        '{{linkZapisow}}\n' +
        '\n' +
        '2. Link do zaproszenia:\n' +
        '{{linkZaproszenia}}\n' +
        '\n' +
        'Dobrego dnia,\n' +
        '\n' +
        '{{podpis}}'
    },
    {
      id: 'wpisowe', typ: 'Trenerzy',
      nazwa: 'Wpisowe: przypomnienie przed terminem',
      opis: 'Do zespołów po opłacie rejestracyjnej. Zostaje druga część.',
      temat: 'Przypomnienie płatności {{turniej}}',
      tresc:
        'Cześć,\n' +
        'przypominam o wpłacie drugiej części wpisowego za zespół: {{reszta}} do dnia {{terminWpisowego}}.\n' +
        '\n' +
        '{{daneDoWplaty}}\n' +
        '\n' +
        'Dobrego dnia,\n' +
        '\n' +
        '{{podpis}}'
    },
    {
      id: 'doplata', typ: 'Trenerzy',
      nazwa: 'Wpisowe: po terminie',
      opis: 'Dwie kwoty, zależnie od tego, kto już wpłacił.',
      temat: 'Przypomnienie płatności {{turniej}}',
      tresc:
        'Cześć,\n' +
        'przypominam o wpłacie wpisowego.\n' +
        '\n' +
        '- {{wpisowe}}: zespoły, które nie wpłaciły jeszcze opłaty rejestracyjnej.\n' +
        '- {{reszta}}: zespoły, które wpłaciły opłatę rejestracyjną ({{zaliczka}}).\n' +
        '\n' +
        '{{daneDoWplaty}}\n' +
        '\n' +
        'Dobrego dnia,\n' +
        '\n' +
        '{{podpis}}'
    },
    {
      id: 'ilosciowy', typ: 'Trenerzy',
      nazwa: 'Formularz ilościowy',
      opis: 'Trzy tygodnie przed. Pod posiłki, noclegi i nagrody.',
      temat: '{{turniej}} [Formularz ilościowy]',
      tresc:
        'Cześć,\n' +
        'już {{terminSlownie}} widzimy się na {{turniej}}.\n' +
        '\n' +
        'Prośba o wypełnienie formularza ilościowego do {{ilosciDo}}. Później zmiany możecie zgłaszać do mnie mailowo lub telefonicznie do {{niedzielaPrzed}}.\n' +
        '\n' +
        '1. Link do formularza:\n' +
        '{{linkFormularza}}\n' +
        '\n' +
        '2. Link do zaproszenia:\n' +
        '{{linkZaproszenia}}\n' +
        '\n' +
        'Dobrego tygodnia,\n' +
        '\n' +
        '{{podpis}}'
    },
    {
      id: 'ilosciowy-2', typ: 'Trenerzy',
      nazwa: 'Formularz ilościowy: przypomnienie',
      opis: 'Tylko do zespołów, które jeszcze go nie wypełniły.',
      temat: 'Przypomnienie formularza {{turniej}}',
      tresc:
        'Cześć,\n' +
        'przypominam się z prośbą o wypełnienie formularza. Już {{terminSlownie}} widzimy się na {{turniej}}.\n' +
        '\n' +
        '1. Link do formularza:\n' +
        '{{linkFormularza}}\n' +
        '\n' +
        '2. Link do zaproszenia:\n' +
        '{{linkZaproszenia}}\n' +
        '\n' +
        'Dobrego dnia,\n' +
        '\n' +
        '{{podpis}}'
    },
    {
      id: 'ilosciowy-3', typ: 'Trenerzy',
      nazwa: 'Formularz ilościowy: pilne',
      opis: 'Ostatnie przypomnienie przed zamknięciem liczb.',
      temat: 'Formularz ilościowy - pilne przypomnienie',
      tresc:
        'Cześć,\n' +
        'przypominam się z prośbą o wypełnienie formularza do końca dnia.\n' +
        '\n' +
        '1. Link do formularza:\n' +
        '{{linkFormularza}}\n' +
        '\n' +
        '2. Link do zaproszenia:\n' +
        '{{linkZaproszenia}}\n' +
        '\n' +
        'Dobrego dnia,\n' +
        '\n' +
        '{{podpis}}'
    },
    {
      id: 'harmonogram', typ: 'Trenerzy',
      nazwa: 'Harmonogram i regulamin',
      opis: 'Tydzień turnieju. Dołącz harmonogram, regulamin i wzór listy zawodników.',
      temat: 'Harmonogram + Regulamin {{turniej}}',
      tresc:
        'Cześć,\n' +
        'przesyłam harmonogram i regulamin.\n' +
        '\n' +
        'Harmonogram i wyniki będą dostępne również na naszej stronie:\n' +
        '{{linkWynikow}}\n' +
        '\n' +
        '1. Listę zawodników (plik w załączniku) proszę dostarczyć w dniu przyjazdu.\n' +
        '2. Do trenerów prześlę jeszcze zgody dla rodziców oraz agendę noclegową.\n' +
        '3. Jutro założę grupę dla trenerów do komunikacji bieżącej i umawiania sparingów. Prośba o dodanie mnie do znajomych, jeśli jeszcze Was nie mam.\n' +
        '4. Proszę o obecność {{odprawaData}} o 21:00 na krótkim spotkaniu online. Link wyślę mailem.\n' +
        '5. Poinformujcie zawodników o zabraniu bidonów.\n' +
        '\n' +
        'W razie pytań jestem do dyspozycji.\n' +
        '\n' +
        'Dobrego dnia,\n' +
        '\n' +
        '{{podpis}}'
    },
    {
      id: 'noclegi', typ: 'Trenerzy',
      nazwa: 'Agenda noclegowa',
      opis: 'Osobno do zespołów z każdego obiektu, z agendą w załączniku.',
      temat: 'Agenda noclegowa {{turniej}}',
      tresc:
        'Cześć,\n' +
        'przesyłam agendę noclegową w załączniku. Prośba o informację, które z zespołów będą korzystać z naszego transportu po spotkaniach do hotelu i drugiego dnia na obiekty, a które mają własny transport.\n' +
        '\n' +
        'W razie pytań jestem do dyspozycji.\n' +
        '\n' +
        'Dobrego dnia,\n' +
        '\n' +
        '{{podpis}}'
    },
    {
      id: 'zgody', typ: 'Trenerzy',
      nazwa: 'Zgody dla rodziców i ubezpieczenie',
      opis: 'Link do zgód do przekazania rodzicom oraz grupowe NNW.',
      temat: 'Zgody dla rodziców + NNW {{turniej}}',
      tresc:
        'Cześć,\n' +
        'przesyłam zgody dla uczestników do wypełnienia online przez rodziców.\n' +
        '\n' +
        '1. Link do zgód:\n' +
        '{{linkZgod}}\n' +
        '\n' +
        '2. Możliwość wykupienia grupowego NNW z uwzględnieniem sportów wyczynowych.\n' +
        'W przypadku zainteresowania proszę o wysłanie danych na adres: [uzupełnij: adres ubezpieczyciela]\n' +
        '- dane ubezpieczającego\n' +
        '- lista osób ubezpieczonych: imię, nazwisko, data urodzenia\n' +
        '\n' +
        'Warunki ubezpieczenia i kalkulacja w załączniku. Polisę można zawrzeć najpóźniej [uzupełnij: termin od ubezpieczyciela].\n' +
        '\n' +
        'Dobrego wieczoru,\n' +
        '\n' +
        '{{podpis}}'
    },
    {
      id: 'odprawa', typ: 'Trenerzy',
      nazwa: 'Odprawa organizacyjna',
      opis: 'Link do spotkania online, pół godziny przed startem.',
      temat: 'Odprawa organizacyjna {{turniej}}',
      tresc:
        'Cześć,\n' +
        'zapraszam o 21:00 na odprawę organizacyjną.\n' +
        '\n' +
        'Link do spotkania online:\n' +
        '{{linkOdprawy}}\n' +
        '\n' +
        'Jeśli kogoś jeszcze nie dodałem do grupy dla trenerów, proszę odezwijcie się do mnie.\n' +
        '\n' +
        'Do zobaczenia,\n' +
        '\n' +
        '{{podpis}}'
    },
    {
      id: 'podziekowanie', typ: 'Trenerzy',
      nazwa: 'Podziękowanie',
      opis: 'Po turnieju: wyniki, zdjęcia i prośba o opinię.',
      temat: 'Podziękowanie {{turniej}}',
      tresc:
        'Cześć,\n' +
        'dziękuję, że byliście z nami.\n' +
        '\n' +
        '1. Wyniki i tabele:\n' +
        '{{linkWynikow}}\n' +
        '\n' +
        '2. Zdjęcia:\n' +
        '[uzupełnij: link do zdjęć]\n' +
        '\n' +
        'Napiszcie w odpowiedzi jedną rzecz, która się udała, i jedną do poprawy.\n' +
        '\n' +
        'Dobrego dnia,\n' +
        '\n' +
        '{{podpis}}'
    },
    {
      id: 'nagroda', typ: 'Trenerzy',
      nazwa: 'Nagrody: kody i vouchery',
      opis: 'Tydzień po turnieju, tylko do nagrodzonych zespołów.',
      temat: 'Nagroda {{turniej}}',
      tresc:
        'Cześć,\n' +
        'przesyłam kod do realizacji nagrody.\n' +
        '\n' +
        'Kod: [uzupełnij: kod]\n' +
        'Gdzie go użyć: [uzupełnij: adres strony]\n' +
        '\n' +
        'Dobrego wieczoru,\n' +
        '\n' +
        '{{podpis}}'
    },
    {
      id: 'sp-zapytanie', typ: 'Sponsorzy',
      nazwa: 'Zapytanie o współpracę',
      opis: 'Pierwszy kontakt. Dołącz prezentację turnieju.',
      temat: '{{turniej}}: współpraca',
      tresc:
        'Dzień dobry,\n' +
        'przesyłam informację o turnieju {{turniej}} oraz propozycję współpracy.\n' +
        '\n' +
        'Termin: {{terminSlownie}}, turniej {{ileDni}}\n' +
        'Miejsce: {{miejsce}}\n' +
        '\n' +
        'Prezentacja w załączniku. W przypadku pomysłów z Państwa strony jestem otwarty do rozmów.\n' +
        '\n' +
        'Dobrego dnia,\n' +
        '\n' +
        '{{podpis}}'
    },
    {
      id: 'sp-przypomnienie', typ: 'Sponsorzy',
      nazwa: 'Przypomnienie',
      opis: 'Dwa tygodnie po pierwszym mailu, gdy nie ma odpowiedzi.',
      temat: '{{turniej}}: współpraca',
      tresc:
        'Dzień dobry,\n' +
        'czy udało się Państwu zapoznać z naszą propozycją współpracy przy {{turniej}}?\n' +
        '\n' +
        'Dobrego dnia,\n' +
        '\n' +
        '{{podpis}}'
    },
    {
      id: 'sp-ustalenia', typ: 'Sponsorzy',
      nazwa: 'Ustalenia i materiały',
      opis: 'Co dostarcza partner i na kiedy.',
      temat: '{{turniej}}: ustalenia i materiały',
      tresc:
        'Dzień dobry,\n' +
        'potwierdzam współpracę przy {{turniej}} ({{terminSlownie}}, {{miejsce}}).\n' +
        '\n' +
        'Najpóźniej tydzień przed turniejem potrzebuję:\n' +
        '1. Logotyp w wektorze\n' +
        '2. Materiały na stoisko, jeśli je Państwo planują\n' +
        '3. Kontakt do osoby, która będzie na miejscu\n' +
        '\n' +
        'Dobrego dnia,\n' +
        '\n' +
        '{{podpis}}'
    },
    {
      id: 'sp-podziekowanie', typ: 'Sponsorzy',
      nazwa: 'Podziękowanie',
      opis: 'Kilka dni po turnieju.',
      temat: 'Podziękowanie {{turniej}}',
      tresc:
        'Dzień dobry,\n' +
        'dziękuję za Państwa zaufanie i wsparcie turnieju {{turniej}}. Podsumowanie ze zdjęciami prześlę w przyszłym tygodniu.\n' +
        '\n' +
        'Dobrego dnia,\n' +
        '\n' +
        '{{podpis}}'
    },
    {
      id: 'sp-raport', typ: 'Sponsorzy',
      nazwa: 'Podsumowanie dla partnera',
      opis: 'Tydzień po turnieju, z podsumowaniem w załączniku.',
      temat: 'Podsumowanie {{turniej}}',
      tresc:
        'Dzień dobry,\n' +
        'przesyłam podsumowanie {{turniej}}.\n' +
        '\n' +
        'Zdjęcia i wpisy z ekspozycją Państwa marki:\n' +
        '[uzupełnij: linki]\n' +
        '\n' +
        'Będę wdzięczny za możliwość umówienia spotkania. Chciałbym osobiście podziękować i opowiedzieć o planach na kolejną edycję.\n' +
        '\n' +
        'Dobrego dnia,\n' +
        '\n' +
        '{{podpis}}'
    }
  ];

  /* Ścieżka mailowa: który mail idzie ile dni przed pierwszym dniem gry. Rytm ostatnich trzech
     tygodni jest liczony dla startu w sobotę: 5 dni przed to poniedziałek, 2 dni przed to czwartek.
     To gotowa ścieżka na start, w zakładce Mailing układasz ją po swojemu. */
  const SCIEZKA_DOMYSLNA = {
    Trenerzy: [
      { dni: 120, szablonId: 'pierwszenstwo' },
      { dni: 116, szablonId: 'zaproszenie' },
      { dni: 90, szablonId: 'rejestracyjna' },
      { dni: 75, szablonId: 'lista' },
      /* te dwa liczą się od terminu wpłaty z zakładki Płatności */
      { dni: 11, szablonId: 'wpisowe', kotwica: 'wpisowe' },
      { dni: -1, szablonId: 'doplata', kotwica: 'wpisowe' },
      { dni: 19, szablonId: 'ilosciowy' },
      { dni: 12, szablonId: 'ilosciowy-2' },
      { dni: 8, szablonId: 'ilosciowy-3' },
      { dni: 5, szablonId: 'harmonogram' },
      { dni: 4, szablonId: 'noclegi' },
      { dni: 3, szablonId: 'zgody' },
      { dni: 2, szablonId: 'odprawa', pora: '20:30' },
      { dni: -2, szablonId: 'podziekowanie' },
      { dni: -8, szablonId: 'nagroda' }
    ],
    Sponsorzy: [
      { dni: 120, szablonId: 'sp-zapytanie' },
      { dni: 104, szablonId: 'sp-przypomnienie' },
      { dni: 21, szablonId: 'sp-ustalenia' },
      { dni: -3, szablonId: 'sp-podziekowanie' },
      { dni: -9, szablonId: 'sp-raport' }
    ]
  };

  /* Kroki dla świeżo dodanego turnieju. Gdy do startu zostało mniej czasu, niż zakłada ścieżka,
     pierwsze zaproszenia wypadają dziś, a pozostałe maile z minionym terminem odpadają. */
  function krokiStartowe(t, typ, dzis) {
    const wszystkie = (SCIEZKA_DOMYSLNA[typ] || []).filter((k) => k.szablonId !== 'noclegi' || PC.dni.nocuje(t));
    if (!t.dataOd || t.dataOd <= dzis) return wszystkie;
    return wszystkie.map((k) => {
      const data = dataKroku(t, k);
      if (!data || data >= dzis) return k;
      return k.szablonId === 'zaproszenie' || k.szablonId === 'sp-zapytanie'
        ? Object.assign({}, k, { dni: PC.util.doDni(t.dataOd) }) : null;
    }).filter(Boolean);
  }

  function krok(turniejId, typ, k) {
    return { id: PC.util.uid('krok'), turniejId: turniejId, typ: typ, szablonId: k.szablonId, dni: k.dni, pora: k.pora || '',
      kotwica: k.kotwica || 'turniej', wyslano: false, dataWyslania: '' };
  }

  /* Odstępy z poprzedniej wersji ścieżki. Krok, który nadal na nich stoi, nie był ruszany ręcznie. */
  const STARE_DNI = {
    zaproszenie: 60, rejestracyjna: 45, lista: 30, ilosciowy: 21, zgody: 14, harmonogram: 7, odprawa: 3,
    'sp-zapytanie': 60, 'sp-przypomnienie': 45, 'sp-raport': -10
  };
  const WERSJA_SCIEZKI = 2;

  /* Turniej założony na starej ścieżce: nietknięte kroki przechodzą na nowe terminy, nowe maile
     dochodzą. Kroki wysłane, zmienione ręcznie i takie, których termin już by minął, zostają bez zmian. */
  function uaktualnij(baza, t, dzis) {
    t.sciezka = WERSJA_SCIEZKI;
    if (!t.dataOd || t.dataOd <= dzis) return;
    /* gdy na wcześniejsze zaproszenie jest już za późno, maile idące po nim też zostają na starych terminach */
    const zaPozno = (id) => {
      const k = baza.kroki.find((x) => x.turniejId === t.id && x.szablonId === id);
      return !!k && !k.wyslano && Number(k.dni) === STARE_DNI[id];
    };
    TYPY.forEach((typ) => SCIEZKA_DOMYSLNA[typ].forEach((w) => {
      if (w.szablonId === 'noclegi' && !PC.dni.nocuje(t)) return;
      if (w.dni > 60 && w.szablonId !== 'zaproszenie' && w.szablonId !== 'sp-zapytanie' &&
        zaPozno(typ === 'Sponsorzy' ? 'sp-zapytanie' : 'zaproszenie') && NOWE_MAILE.indexOf(w.szablonId) < 0) return;
      const data = dataKroku(t, w);
      const jest = baza.kroki.find((k) => k.turniejId === t.id && k.szablonId === w.szablonId);
      if (jest) {
        if (!jest.wyslano && !jest.pora && (jest.kotwica || 'turniej') === 'turniej' &&
          Number(jest.dni) === STARE_DNI[w.szablonId] && data >= dzis) {
          jest.dni = w.dni; jest.pora = w.pora || '';
        }
      } else if (NOWE_MAILE.indexOf(w.szablonId) > -1 && (!data || data >= dzis)) {
        baza.kroki.push({
          id: PC.util.uid('krok'), turniejId: t.id, typ: typ, szablonId: w.szablonId, dni: w.dni,
          pora: w.pora || '', kotwica: w.kotwica || 'turniej', wyslano: false, dataWyslania: ''
        });
      }
    }));
  }
  const NOWE_MAILE = ['pierwszenstwo', 'wpisowe', 'ilosciowy-2', 'ilosciowy-3', 'noclegi', 'nagroda'];

  /* ---------- wydarzenia i terminy ----------
     Krok ścieżki to: ile dni, przed czy po, od którego wydarzenia. `dni` jest dodatnie przed
     wydarzeniem i ujemne po nim. Turniej liczy się od pierwszego dnia gry. Wydarzenia stałe biorą datę z turnieju, własne leżą w turniej.wydarzenia. */
  function wydarzenia(t) {
    if (!t) return [];
    const lista = [{ id: 'turniej', nazwa: t.nazwa || 'Turniej', data: t.dataOd || '' }];
    if (t.dataDo && t.dataDo !== t.dataOd) lista.push({ id: 'koniec', nazwa: 'Ostatni dzień gry', data: t.dataDo });
    lista.push({ id: 'wpisowe', nazwa: 'Termin wpłaty', data: String(t.terminWpisowego || '').trim() });
    return lista.concat((t.wydarzenia || []).map((w) => ({ id: w.id, nazwa: w.nazwa, data: w.data || '', wlasne: true })));
  }

  function wydarzenieKroku(t, krok) {
    const id = krok.kotwica || 'turniej', lista = wydarzenia(t);
    return lista.find((w) => w.id === id) ||
      (id === 'koniec' ? { id: id, nazwa: 'Ostatni dzień gry', data: (t && (t.dataDo || t.dataOd)) || '' } : lista[0]);
  }

  /* Krok od wydarzenia bez daty też nie ma daty. */
  function dataKroku(turniej, krok) {
    const w = turniej && wydarzenieKroku(turniej, krok);
    return w && w.data ? PC.util.przesun(w.data, -Number(krok.dni || 0)) : '';
  }

  function opisKroku(krok, turniej) {
    const n = Number(krok.dni || 0), ile = Math.abs(n), w = wydarzenieKroku(turniej, krok);
    return (n === 0 ? 'w dniu' : ile + ' ' + (ile === 1 ? 'dzień' : 'dni') + (n > 0 ? ' przed' : ' po')) +
      (w ? ': ' + (w.nazwa || 'wydarzenie bez nazwy') : '');
  }

  /* Ten sam szablon brzmi inaczej przy turnieju jednodniowym (bez noclegu i sparingów dzień wcześniej) i dłuższym. */
  const JEDEN_DZIEN = [
    ['w dniu przyjazdu', 'w dniu turnieju'], [' oraz agendę noclegową', ''], [' do komunikacji bieżącej i umawiania sparingów', ' do komunikacji bieżącej'],
    ['Pod posiłki, noclegi i nagrody.', 'Pod posiłki i nagrody.'], ['{{noclegWFormularzu}}\n', '']
  ];
  const KILKA_DNI = [['{{noclegWFormularzu}}', 'W formularzu zaznaczcie, czy nocujecie i od kiedy przyjeżdżacie.']];
  function poDniach(tekst, t) {
    const l = PC.dni.nocuje(t) ? KILKA_DNI.concat(PC.dni.ile(t) > 2 ? [['i drugiego dnia na obiekty', 'i rano na obiekty'], [' i umawiania sparingów', '']] : []) : JEDEN_DZIEN;
    return l.reduce((s, x) => s.split(x[0]).join(x[1]), String(tekst || ''));
  }

  /* Mail kroku: szablon, szablon z poprawioną treścią albo mail napisany od zera. */
  const WLASNY = 'wlasny';
  function mail(krok) {
    if (krok.szablonId === WLASNY) {
      const temat = krok.temat && PC.widoki.mailing ? PC.widoki.mailing.wypelnij(krok.temat, krok.turniejId) : krok.temat;
      return { nazwa: krok.nazwa || temat || 'Własny mail', opis: '', temat: krok.temat || '', tresc: krok.tresc || '', wlasny: true };
    }
    const sz = SZABLONY.find((x) => x.id === krok.szablonId);
    if (!sz) return null;
    const zmieniony = krok.temat != null || krok.tresc != null, t = PC.store.znajdz('turnieje', krok.turniejId);
    return {
      nazwa: sz.nazwa, opis: poDniach(sz.opis, t), zmieniony: zmieniony,
      temat: krok.temat != null ? krok.temat : sz.temat, tresc: krok.tresc != null ? krok.tresc : poDniach(sz.tresc, t)
    };
  }

  return {
    get DANE_DO_WPLATY() { return daneDoWplaty(); }, get PODPIS() { return podpis(); },
    TYPY, SZABLONY, SCIEZKA_DOMYSLNA, WERSJA_SCIEZKI, WLASNY, poDniach, krok, krokiStartowe, uaktualnij, wydarzenia, wydarzenieKroku, mail, dataKroku, opisKroku
  };
})();
