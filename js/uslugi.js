/* Oferta autora panelu: na każdej zakładce jeden blok o kłopocie, który organizator ma właśnie w tym miejscu. Stoi nad treścią.
   Przycisk otwiera zapytanie na stronie autora z zaznaczoną usługą, bez danych turnieju w adresie. Kto przerabia panel, zmienia ADRES i treści albo usuwa ten plik. */

window.PC = window.PC || {};

PC.uslugi = (function () {
  const ADRES = 'https://progresscup.pl/oferta';

  /* zakładka: [kłopot organizatora, co za niego zrobimy, przycisk, usługa na stronie] */
  const OFERTA = {
    profil: ['Trudno Ci opisać klub tak, żeby przekonał urząd i sponsora?', 'Porozmawiamy z Tobą i napiszemy opis, który pasuje do wniosków, ofert i na stronę.', 'Zamów opis klubu', 'dotacje'],
    asystent: ['Kolejne pismo do urzędu, a turniej sam się nie zorganizuje?', 'Przygotujemy za Ciebie wniosek o patronat, załączniki i sprawozdanie po turnieju.', 'Oddaj nam pisma', 'patronat'],
    konkursy: ['Nie masz kiedy siedzieć nad wnioskiem o dotację?', 'Napiszemy go za Ciebie. Wykorzystamy nasze wieloletnie doświadczenie z wniosków na własne turnieje.', 'Zleć nam wniosek', 'dotacje'],
    turnieje: ['Masz pomysł na turniej, a za mało rąk do pracy?', 'Zorganizujemy go razem z Tobą, od pierwszego zgłoszenia do wręczenia pucharów. Mamy za sobą 57 edycji.', 'Zorganizujmy go razem', 'obsluga'],
    kalendarz: ['Wszystko jest na Twojej głowie?', 'Rozpiszemy przygotowania na konkretne dni i co tydzień sprawdzimy z Tobą, co zostało do zrobienia.', 'Podziel się robotą', 'obsluga'],
    zespoly: ['Zespoły wypisują się tydzień przed turniejem?', 'Ustawimy zapisy tak, żeby obsada trzymała się do końca. Przez nasze turnieje przeszło 1101 zespołów.', 'Zabezpiecz obsadę', 'obsluga'],
    noclegi: ['Telefony do hoteli zjadają Ci całe dnie?', 'Znajdziemy ośrodki, ustalimy warunki i podzielimy zespoły na pokoje.', 'Oddaj nam noclegi', 'obsluga'],
    partnerzy: ['Sponsorzy nie odpisują na Twoje maile?', 'Przygotujemy ofertę, z której firma od razu zobaczy, co dostanie za swoje pieniądze.', 'Zamów ofertę dla sponsorów', 'sponsorzy'],
    platnosci: ['Znowu musisz przypominać trenerom o wpłacie?', 'Ułożymy terminy, zaliczki i przypomnienia, a Tobie zostanie zajrzeć na konto.', 'Uporządkuj wpłaty', 'obsluga'],
    regulamin: ['Obawiasz się kłótni o przepisy przy boisku?', 'Napiszemy regulamin pod Twój turniej i sytuacje, które znamy z 57 edycji.', 'Zamów regulamin', 'obsluga'],
    harmonogram: ['Trenerzy narzekają na długie przerwy między meczami?', 'Dobierzemy system gry i ułożymy terminarz, w którym drużyny jak najkrócej czekają na kolejny mecz.', 'Zamów terminarz', 'obsluga'],
    zaproszenie: ['Trenerzy dostają dziesiątki zaproszeń. Skąd mają zapamiętać Twoje?', 'Zaprojektujemy je w barwach Twojego turnieju, gotowe do wysłania.', 'Zamów projekt', 'projekty-graficzne'],
    mailing: ['Telefon dzwoni przez cały tydzień przed turniejem?', 'Napiszemy maile, w których trenerzy znajdą godziny, dojazd i nocleg, zanim zdążą zadzwonić.', 'Zamów maile do trenerów', 'plan-marketingowy'],
    social: ['Brakuje Ci czasu i pomysłów na posty?', 'Stworzymy content plan na cały turniej, od startu zapisów po relację z finału.', 'Zamów content plan', 'plan-marketingowy'],
    strona: ['Strona gotowa, a nie wiesz, jak wrzucić ją do internetu?', 'Przeniesiemy ją na serwer i ustawimy pod Twoim adresem.', 'Uruchom stronę', 'przeniesienie-strony'],
    budzet: ['Turniej stoi na samym wpisowym?', 'Policzymy go z Tobą i pokażemy, skąd jeszcze możesz wziąć pieniądze.', 'Znajdź dodatkowe środki', 'dotacje'],
    umowy: ['Nie masz pewności, czy w umowie wszystko jest?', 'Przygotujemy wzory dokumentów dopasowane do Twojego turnieju.', 'Zamów wzory', 'obsluga'],
    magazyn: ['Dzieci nudzą się między meczami?', 'Przywieziemy strefę rekreacji z obsługą: tarczę celnościową, oktagon i refleksomierz.', 'Zarezerwuj strefę', 'strefa'],
    organizer: ['Brakuje Ci ludzi na weekend turnieju?', 'Przyjedziemy z ekipą, która zna taki weekend z 57 edycji.', 'Zamów ekipę', 'obsluga'],
    dokumenty: ['W dniu turnieju musisz być w pięciu miejscach naraz?', 'Weźmiemy na siebie obsługę zawodów, a Ty zajmiesz się gośćmi.', 'Zamów obsługę turnieju', 'obsluga'],
    wyniki: ['Po turnieju zostają setki zdjęć, których nikt nie ogląda?', 'Zrobimy z nich relację i posty na kolejne tygodnie.', 'Zamów relację', 'plan-marketingowy'],
    nagrody: ['Chcesz, żeby dzieci długo pamiętały ten finał?', 'Poprowadzimy ceremonię z konferansjerem, prezentacją drużyn i maskotką.', 'Zamów ceremonię', 'strefa'],
    dyplomy: ['Znowu projektujesz dyplomy po nocach?', 'Zaprojektujemy je w barwach Twojego turnieju, razem z plakatem i grafikami.', 'Zamów projekt', 'projekty-graficzne'],
    usprawnienia: ['Co edycję wracają te same problemy?', 'Przejdziemy z Tobą przez cały turniej i powiemy, co zmienić przed następnym.', 'Umów rozmowę', ''],
    ustawienia: ['Potrzebujesz czegoś, czego panel jeszcze nie robi?', 'Dopasujemy funkcje, dokumenty i kolory albo ustawimy panel do pracy całego zespołu.', 'Napisz, czego potrzebujesz', 'panel-dopasowany']
  };

  function rysuj(box, widok) {
    const o = OFERTA[widok];
    box.innerHTML = !o ? '' : '<section class="karta us-karta"><div class="us-ikona"><img src="img/ikony/' + widok + '.png" alt=""></div><div class="us-tresc"><h2>' + o[0] + '</h2><p>' + o[1] + '</p></div>' +
      '<a class="btn btn--glowny" target="_blank" rel="noopener" href="' + ADRES + (o[3] ? '?usluga=' + o[3] : '#konsultacje') + '">' + o[2] + '</a></section>';
  }

  return { rysuj };
})();
