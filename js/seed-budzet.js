/* Szkielet budżetu. */

Object.assign(PC.seed, (function () {
  /* ---------- budżet: układ z arkusza organizatora ----------
     Edycja liczy się osobno, a na końcu wchodzi do zestawienia całego cyklu.
     Nazwy pozycji są szkieletem do wypełnienia. Kwot tu nie ma i nie zgaduj ich. */

  const TYPY_KOSZTU = ['Stały', 'Zmienny'];
  const STATUSY_KWOTY = ['Prognoza', 'Potwierdzone'];

  const KATEGORIE_KOSZTU = ['Sztab organizacyjny', 'Nagrody', 'Zakwaterowanie', 'Wyżywienie',
    'Obiekty', 'Transport', 'Materiały', 'Marketing', 'Rabaty i prowizje', 'Inne'];

  const KATEGORIE_PRZYCHODU = ['Wpisowe', 'Noclegi', 'Sklep', 'Sponsoring', 'Dotacja', 'Inne'];

  const SZKIELET_KOSZTOW = [
    { nazwa: 'Fotograf i film z turnieju', kategoria: 'Sztab organizacyjny', typ: 'Stały' },
    { nazwa: 'Sędziowie', kategoria: 'Sztab organizacyjny', typ: 'Stały' },
    { nazwa: 'Konferansjer', kategoria: 'Sztab organizacyjny', typ: 'Stały' },
    { nazwa: 'Obsługa stref', kategoria: 'Sztab organizacyjny', typ: 'Stały' },
    { nazwa: 'Maskotki', kategoria: 'Sztab organizacyjny', typ: 'Stały' },
    { nazwa: 'Osoby do pomocy', kategoria: 'Sztab organizacyjny', typ: 'Stały' },
    { nazwa: 'Nagrody za miejsca 1-3', kategoria: 'Nagrody', typ: 'Stały' },
    { nazwa: 'Nocleg od piątku', kategoria: 'Zakwaterowanie', typ: 'Zmienny' },
    { nazwa: 'Nocleg od soboty', kategoria: 'Zakwaterowanie', typ: 'Zmienny' },
    { nazwa: 'Nocleg sztabu', kategoria: 'Zakwaterowanie', typ: 'Zmienny' },
    { nazwa: 'Obiad I', kategoria: 'Wyżywienie', typ: 'Zmienny' },
    { nazwa: 'Obiad II', kategoria: 'Wyżywienie', typ: 'Zmienny' },
    { nazwa: 'Kolacja', kategoria: 'Wyżywienie', typ: 'Zmienny' },
    { nazwa: 'Śniadanie sobota', kategoria: 'Wyżywienie', typ: 'Zmienny' },
    { nazwa: 'Śniadanie niedziela', kategoria: 'Wyżywienie', typ: 'Zmienny' },
    { nazwa: 'Wynajem obiektu', kategoria: 'Obiekty', typ: 'Zmienny' },
    { nazwa: 'Boisko piątek', kategoria: 'Obiekty', typ: 'Zmienny' },
    { nazwa: 'Oświetlenie', kategoria: 'Obiekty', typ: 'Zmienny' },
    { nazwa: 'Podium', kategoria: 'Obiekty', typ: 'Zmienny' },
    { nazwa: 'Transport zawodników', kategoria: 'Transport', typ: 'Zmienny' },
    { nazwa: 'Rabaty i prowizje', kategoria: 'Rabaty i prowizje', typ: 'Zmienny' }
  ];

  const SZKIELET_PRZYCHODOW = [
    { nazwa: 'Drużyny bez noclegu', kategoria: 'Wpisowe' },
    { nazwa: 'Drużyny z jednym noclegiem', kategoria: 'Wpisowe' },
    { nazwa: 'Drużyny z dwoma noclegami', kategoria: 'Wpisowe' },
    { nazwa: 'Kierowca lub drugi trener - jedna doba', kategoria: 'Noclegi' },
    { nazwa: 'Kierowca lub drugi trener - dwie doby', kategoria: 'Noclegi' },
    { nazwa: 'Sprzedaż sklepowa', kategoria: 'Sklep' }
  ];

  const SZKIELET_CYKLU = [
    ['Sponsoring', 'Dotacja gminy'], ['Sponsoring', 'Dotacja województwa'],
    ['Zamówienia całościowe', 'Woda'], ['Zamówienia całościowe', 'Worki'], ['Zamówienia całościowe', 'Dyplomy'], ['Zamówienia całościowe', 'Medale'],
    ['Zamówienia całościowe', 'Puchary'], ['Zamówienia całościowe', 'Statuetki'], ['Zamówienia całościowe', 'Materiały biurowe'],
    ['Koszty ogólne', 'Księgowa'], ['Koszty ogólne', 'Strona'], ['Koszty ogólne', 'Program do faktur']
  ].map((x) => ({ grupa: x[0], nazwa: x[1], typ: x[0] === 'Sponsoring' ? 'Przychód' : 'Koszt', status: 'Prognoza' }));

  /* Zakłada dane startowe: sześć turniejów, rytm tygodniowy, plan sezonu, przeglądy wpłat. */
  return { TYPY_KOSZTU, STATUSY_KWOTY, KATEGORIE_KOSZTU, KATEGORIE_PRZYCHODU, SZKIELET_KOSZTOW, SZKIELET_PRZYCHODOW, SZKIELET_CYKLU };
})());
