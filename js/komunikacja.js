/* Plan komunikacji turnieju: co i kiedy publikować przed turniejem, w jego dni i przez tydzień po nim.

   Plan powstaje przy turnieju raz, z szablonu niżej, i od tej chwili należy do organizatora:
   pozycje można zmieniać, przesuwać, usuwać i dopisywać. Termin jest zapisany jako odstęp
   od pierwszego dnia (`baza: 'od'`) albo od ostatniego (`baza: 'do'`), więc przesunięcie
   turnieju przesuwa całą komunikację.

   Treści to posty dla odbiorców turnieju, nie napisy panelu, dlatego ten plik nie wchodzi do tłumaczeń. */

window.PC = window.PC || {};

PC.komunikacja = (function () {
  const FB = 'Facebook', IG = 'Instagram', REL = 'Relacja', LI = 'LinkedIn';

  /* [dni od pierwszego dnia, godzina, kanał, tytuł, treść]
     {{edycji}} to „57 edycji NAZWA” albo „turnieju NAZWA”, gdy turniej nie ma numeru. */
  const PRZED = [
    [-45, '18:00', FB, 'Zapowiedź zapisów', 'Wkrótce otwieramy zapisy na {{nazwa}} rocznika {{rocznik}}‼️🏆\n\n📅 {{zakres}}\n📍 {{miejsce}}'],
    [-42, '18:00', FB, 'Start zapisów', '3… 2… 1… Zaczynamy‼️⚽️\n\nOtwieramy zapisy na {{nazwa}}‼️🏆🦅\n\n⚽️ Rocznik {{rocznik}} ({{format}})\n📅 {{zakres}}\n📍 {{miejsce}}\n🟢 {{dostepnosc}}\n\nZagraj z nami‼️⚽️❤️\n{{link}}\n📲 {{telefon}}\n📧 {{email}}'],
    [-40, '18:00', FB, 'Pierwsze drużyny na liście', 'Pierwsze drużyny w roczniku {{rocznik}} już na liście‼️🏆🦅\n\n{{listaZespolow}}\n\nZagraj z nami‼️⚽️❤️\n📲 {{telefon}}\n📧 {{email}}'],
    [-35, '18:00', IG, 'Teaser z poprzedniej edycji', ''],
    [-28, '18:00', FB, 'Zaklepcie swoje miejsce', 'Zapisy na {{nazwa}} trwają‼️🏆\n\n⚽️ Rocznik {{rocznik}} ({{format}})\n📅 {{zakres}}\n🟢 {{dostepnosc}}\n\nNa liście są już:\n{{listaZespolow}}\n\n📲 {{telefon}}\n📧 {{email}}'],
    [-21, '18:00', FB, 'Ostatnie miejsca', 'Wolne miejsca w roczniku {{rocznik}}: {{wolneMiejsca}}‼️⚽️\n\n📅 {{zakres}}\n📍 {{miejsce}}\n⚽️ {{format}}\n\n{{link}}'],
    [-7, '18:00', FB, 'Post z partnerem', 'Podczas {{edycji}} jest z nami {{glownyPartner}} ❤️🤝'],
    [-5, '18:00', FB, 'Odliczamy do weekendu', ''],
    [-4, '18:00', FB, 'Zapowiedź turnieju z patronami i partnerami', 'Już w weekend na boiskach zobaczymy {{zespoly}} z rocznika {{rocznik}}‼️⚽️\n\n📅 {{zakres}}\n📍 {{miejsce}}\n\nKto zapisze się w historii {{edycji}}⁉️👑\n\n{{wsparcie}}'],
    [-2, '18:00', FB, 'Patron wydarzenia', 'Patronat Honorowy nad {{edycja}}‼️❤️🤝\n\n{{patronaty}}'],
    [-1, '12:00', REL, 'Szykowanie obiektu i strefy (vlog)', ''],
    [-1, '17:00', FB, 'Rozkład jazdy', 'Rozkład jazdy {{edycji}}‼️👊\n\n➡️ {{informator}}'],
    [-1, '19:00', REL, 'Przyjazd: zdjęcia drużyn, sparingi, wywiad', '']
  ];

  const PIERWSZY = [
    ['07:00', REL, '„Dzień I”: plan dnia i zapowiedź organizatora', ''],
    ['07:30', REL, 'Rozgrzewki i okrzyki drużyn', ''],
    ['07:50', FB, 'Wyniki na żywo', 'Już za chwilę pierwszy gwizdek sędziego‼️💪⚽️\n\nŚledźcie zmagania zawodników na bieżąco‼️🏆\n\n📲 Wyniki live: {{wyniki}}'],
    ['08:10', REL, 'Pierwszy mecz: „Ruszyli”, link do wyników, gol', ''],
    ['09:00', REL, 'Wywiad po pierwszym meczu', ''],
    ['10:30', FB, 'Zdjęcia z pierwszych spotkań (2-3 na drużynę)', ''],
    ['11:30', FB, 'Krótki film: boisko i wywiady', ''],
    ['12:30', FB, 'Zdjęcia: strefa i boisko (30)', ''],
    ['13:00', IG, 'Short: 1 pytanie, 5 odpowiedzi', ''],
    ['13:30', REL, 'Zapowiedź ceremonii otwarcia', ''],
    ['15:00', FB, 'Zdjęcia z ceremonii otwarcia', ''],
    ['15:30', FB, 'Wideo z ceremonii otwarcia', 'Ceremonia otwarcia {{edycji}}‼️🏆⚽️'],
    ['16:00', REL, 'Partnerzy turnieju na miejscu', ''],
    ['17:00', FB, 'Zdjęcia z grup popołudniowych (30)', ''],
    ['20:00', FB, 'Wywiady pierwszego dnia', 'Uczestnicy {{edycji}} przed kamerą‼️🎤⚽️'],
    ['20:30', FB, 'Tabele i plan na jutro', 'Tabele po pierwszym dniu i godziny jutrzejszych meczów‼️📊⚽️\n\n➡️ {{wyniki}}']
  ];
  const SRODKOWY = [
    ['07:00', REL, 'Dzień dobry z boiska, plan dnia', ''],
    ['10:30', FB, 'Zdjęcia z porannych spotkań', ''],
    ['13:00', FB, 'Krótki film z boisk i strefy', 'Tak się bawi… {{nazwa}}‼️🏆⚽️'],
    ['17:00', FB, 'Zdjęcia z popołudniowych meczów', ''],
    ['20:30', FB, 'Wyniki dnia i plan na jutro', 'Wyniki dnia i godziny jutrzejszych meczów‼️📊⚽️\n\n➡️ {{wyniki}}']
  ];
  const OSTATNI = [
    ['07:00', REL, 'Dzień finałów: plan dnia', ''],
    ['07:30', FB, 'Pobudka z partnerem (nagranie z ceremonii)', 'Dzień dobry‼️🏆❤️\n\nRazem z nami jest {{glownyPartner}} 🤝'],
    ['08:10', REL, 'Pierwszy mecz dnia, link do wyników', ''],
    ['10:00', FB, 'Zdjęcia z porannych meczów (30)', 'Dzień finałów z {{nazwa}}… ZACZYNAMYYY‼️🤩🔥'],
    ['11:30', FB, 'Film: boisko, strefa, wywiady', 'Tak się bawi… {{nazwa}}‼️🏆⚽️'],
    ['12:00', FB, 'Doping rodziców', ''],
    ['13:00', FB, 'Zdjęcia z partnerami i patronami', 'Partnerem wydarzenia jest {{glownyPartner}}‼️⚽️🤝'],
    ['14:00', FB, 'Strefa rekreacji (30 zdjęć)', ''],
    ['14:45', FB, 'Przed finałem', 'Zaczynamy odliczanie do Wielkiego Finału {{edycji}}‼️🏆🥳'],
    ['15:00', REL, 'Znamy finalistów, finał', ''],
    ['16:00', FB, 'Zwycięzca', '{{zwyciezca}} zwycięzcą {{edycji}}‼️⚽️🏆'],
    ['16:30', REL, 'Ceremonia zakończenia, selfie ze zwycięzcami', ''],
    ['17:00', FB, 'Zdjęcia z ceremonii zakończenia', ''],
    ['20:00', FB, 'Wideo z ceremonii zakończenia', 'Dziękujemy za wspólnie napisaną historię {{edycji}}‼️❤️⚽️']
  ];

  /* [dni od ostatniego dnia, godzina, kanał, tytuł, treść] */
  const PO = [
    [1, '12:00', FB, 'Zdjęcia wszystkich drużyn', ''],
    [1, '18:00', FB, 'Film podsumowujący', 'Tak wyglądał turniej w skrócie: {{nazwa}}‼️⚽️🔥'],
    [2, '18:00', IG, 'Najładniejsze akcje i dryblingi', ''],
    [3, '18:00', FB, 'Ankieta dla trenerów i rodziców', ''],
    [4, '18:00', FB, 'Podziękowania dla partnerów', 'Dziękujemy, że byliście z nami podczas {{edycji}}‼️🤝\n\n{{wsparcie}}'],
    [4, '19:00', REL, 'Wycinki z ceremonii dla patrona i partnerów', ''],
    [6, '10:00', LI, 'Podsumowanie dla partnerów i instytucji', '{{zespoly}} na turnieju {{nazwa}} rocznika {{rocznik}}‼️⚽️\n\n{{zakres}}, {{miejsce}}. Organizatorem jest {{organizator}}.\n\n{{wsparcie}}'],
    [7, '18:00', FB, 'Co dalej: kolejny turniej', '']
  ];

  /* Gotowe posty: rodzaj -> okres -> [godzina, tekst]. Tylko zdania z danymi panelu. Okres bez wzoru bierze „inny”. */
  const WZORY = {
    rozklad: { inny: ['17:00', 'Rozkład jazdy {{edycji}}‼️👊\n\n➡️ {{informator}}'] },
    wyniki: { inny: ['07:50', 'Śledźcie zmagania zawodników na bieżąco‼️🏆\n\n📲 Wyniki live: {{wyniki}}'], po: ['12:00', '{{zwyciezca}} zwycięzcą {{edycji}}‼️⚽️🏆'] },
    partner: { turniej: ['13:00', 'Partnerem wydarzenia jest {{glownyPartner}}‼️⚽️🤝'], po: ['18:00', 'Dziękujemy, że byliście z nami podczas {{edycji}}‼️🤝\n\n{{wsparcie}}'],
      inny: ['18:00', 'Podczas {{edycji}} jest z nami {{glownyPartner}} ❤️🤝'] },
    zapisy: { inny: ['18:00', 'Zagraj z nami‼️⚽️❤️\n\n⚽️ Rocznik {{rocznik}} ({{format}})\n📅 {{zakres}}\n📍 {{miejsce}}\n🟢 {{dostepnosc}}\n\n{{link}}\n📲 {{telefon}}\n📧 {{email}}'] },
    inne: { inny: ['18:00', ''] }
  };

  function wzor(rodzaj, okres) { const w = WZORY[rodzaj] || WZORY.inne; return w[okres] || w.inny; }

  /* Publikacja może iść do kilku kanałów. Pierwszy zostaje w `kanal`, bo po nim idą kolory i kalendarz główny. */
  /* Tekst dla kanału: wspólny, a przy osobnych tekstach ten wpisany dla niego. */
  const tekst = (p, kanal) => p.osobno && p.teksty && p.teksty[kanal] !== undefined ? p.teksty[kanal] : p.tresc || '';
  /* „Relacja” z planu to relacja na Instagramie. */
  const surowe = (p) => p.kanaly && p.kanaly.length ? p.kanaly : (p.kanal ? [p.kanal] : []);
  function kanaly(p) { return Array.from(new Set(surowe(p).map((k) => k === REL ? IG : k))); }

  /* Rodzaje publikacji w kanale; pierwszy jest domyślny. */
  const RODZAJE = { Facebook: ['Post', 'Rolka', 'Relacja'], Instagram: ['Post', 'Karuzela', 'Rolka', 'Relacja'], TikTok: ['Film', 'Karuzela'], LinkedIn: ['Post', 'Film'], Strona: ['Aktualność'], 'E-mail': ['Wiadomość'] };
  function rodzaj(p, kanal) { return (p.rodzaje || {})[kanal] || (kanal === IG && surowe(p).indexOf(REL) > -1 ? 'Relacja' : (RODZAJE[kanal] || ['Post'])[0]); }
  const nazwyKanalow = (p) => kanaly(p).map((k) => k + (rodzaj(p, k) === (RODZAJE[k] || [])[0] && k !== 'TikTok' ? '' : ' ' + rodzaj(p, k).toLowerCase())).join(', ');

  function dlugosc(t) {
    const d = Math.round((new Date(t.dataDo || t.dataOd) - new Date(t.dataOd)) / 864e5);
    return Math.max(0, d || 0);
  }

  /* Zdania pisane pod dwudniowy weekend, w wersji dla innych turniejów. */
  const BEZ_WEEKENDU = [['Odliczamy do weekendu', ''], ['Już w weekend na boiskach', 'Już za kilka dni na boiskach']];
  const JEDEN = [['„Dzień I”: plan dnia', 'Plan dnia']];

  /* Pozycje startowe dla turnieju o dowolnej liczbie dni. */
  function plan(t) {
    const ost = dlugosc(t), w = [], zm = (PC.dni.weekend(t) ? [] : BEZ_WEEKENDU).concat(ost ? [] : JEDEN);
    const po = (s) => zm.reduce((a, x) => a.split(x[0]).join(x[1]), s);
    const dodaj = (baza, dni, r) => w.push({ turniejId: t.id, baza: baza, dni: dni, godz: r[0], kanal: r[1], tytul: po(r[2]), tresc: '', wzor: po(r[3]), zrobione: false });
    /* przyjazd i sparingi dzień wcześniej są tylko przy turnieju dwudniowym */
    PRZED.filter((r) => PC.dni.dzienPrzed(t) || r[3].indexOf('Przyjazd') !== 0).forEach((r) => dodaj('od', r[0], r.slice(1)));
    if (!ost) {
      [['09:30', FB, 'Zdjęcia z ceremonii otwarcia', '']].concat(PIERWSZY.filter((r) => r[0] < '13:30')).concat(OSTATNI.filter((r) => r[0] >= '14:45')).forEach((r) => dodaj('od', 0, r));
    } else {
      PIERWSZY.forEach((r) => dodaj('od', 0, r));
      for (let d = 1; d < ost; d++) SRODKOWY.forEach((r) => dodaj('od', d, r));
      OSTATNI.forEach((r) => dodaj('do', 0, r));
    }
    PO.forEach((r) => dodaj('do', r[0], r.slice(1)));
    return w;
  }

  function data(p, t) { return t && t.dataOd ? PC.util.przesun(p.baza === 'do' ? (t.dataDo || t.dataOd) : t.dataOd, p.dni) : ''; }

  /* Termin wybrany w formularzu zapisujemy z powrotem jako odstęp. */
  function odstep(iso, t) {
    const roznica = (a, b) => Math.round((new Date(a) - new Date(b)) / 864e5);
    const koniec = t.dataDo || t.dataOd;
    return iso > koniec ? { baza: 'do', dni: roznica(iso, koniec) } : { baza: 'od', dni: roznica(iso, t.dataOd) };
  }

  function faza(iso, t) { return iso < t.dataOd ? 'przed' : (iso > (t.dataDo || t.dataOd) ? 'po' : 'turniej'); }

  /* Odciski pozycji z pierwszej wersji planu. Pozycja, której odcisk tu jest, nie była zmieniana ręcznie. */
  const STARY_PLAN = ('1fa5tb7 omi17c 1e5n3gi 1oscjyl 1i0kezi 1x3kj0x 1ejqsmn 6xtd60 tbxm1s m9ymp7 15pdc8o 1017og6 1o7neh ' +
    'aglx95 xyoxtb 1l9auma 1udry5d hrn7vd rcthcw 1vvq48e xvt1wf 1hl10ls 1ylwo1h r7vc2e e7u7kh 1aaj6b2 1u9j9bu kgtn7x ' +
    '1nxcxh9 ygaezk epuwsi 1g2x5x1 eu2n3p 1splxl9 7p66ax 2qha1w rzuip 19qzd31 164ytfg gu3ep1 yo597l 77cfru fstgbw ' +
    't7lnfs 167zjsi em88lu 1vyjn8u 18b9mjr 1nx17gj').split(' ');
  /* i z drugiej wersji, która miała w postach zdania bez pokrycia w danych */
  const DRUGI_PLAN = ('gq7scj d4vvrw 1ivoh28 omi17c b4yf3f 1oscjyl 1rqpmfd u9rtvh 1edvyo6 820415 og3kdd 18eyub7 1gg9lvv ' +
    'gjn465 k7232z og4ldu 143at4s 1d5b014 1skyt0 xrchdl 1aaj6b2 huxr22 me2fpk 6b3n77 11noczt 1qnu6w ' +
    'mjdd1m g5dci8 bg2zn9 1avhruk 1rbllcc q54y01 1uxc7uj 164ytfg yo597l 1wbk067 t7lnfs 167zjsi 3wcwvx ' +
    '16mv8ji 1xo7ua2 1m92kuc 10nf4og 1bqyg3h rq3vn7 1nx17gj').split(' ');
  const WERSJA = 3;
  function odcisk(p) {
    let x = 5381;
    for (const c of String(p.kanal || '') + p.tytul + (p.tresc || '')) x = (x * 33 ^ c.codePointAt(0)) >>> 0;
    return x.toString(36);
  }

  /* Nietknięte pozycje starszych planów przechodzą na obecny, także przy turnieju, który już był. Zmienione i dopisane ręcznie zostają. */
  function uaktualnij(t) {
    PC.store.zmien((db) => {
      const x = db.turnieje.find((y) => y.id === t.id);
      if (!x) return;
      x.planKomunikacji = WERSJA;
      const nowy = plan(t), moje = db.komunikacja.filter((p) => p.turniejId === t.id);
      const pierwsze = moje.filter((p) => !p.zrobione && STARY_PLAN.indexOf(odcisk(p)) > -1);
      moje.filter((p) => pierwsze.indexOf(p) < 0 && p.tresc && !p.fb && (DRUGI_PLAN.indexOf(odcisk(p)) > -1 || STARY_PLAN.indexOf(odcisk(p)) > -1)).forEach((p) => {
        p.wzor = (nowy.find((y) => y.tytul === p.tytul) || {}).wzor || ''; p.tresc = '';
      });
      if (!pierwsze.length) return;
      db.komunikacja = db.komunikacja.filter((p) => pierwsze.indexOf(p) < 0);
      const zostaly = moje.filter((p) => pierwsze.indexOf(p) < 0).map((p) => p.tytul);
      nowy.filter((p) => zostaly.indexOf(p.tytul) < 0).forEach((p) => db.komunikacja.push(Object.assign({ id: PC.util.uid('kom') }, p)));
    });
  }

  /* Tekst z planu wchodzi do posta dopiero, gdy panel ma wszystkie dane, które w nim stoją. Bez nich post czeka pusty. */
  function dopelnij(t) {
    PC.store.stan().komunikacja.forEach((p) => {
      if (p.turniejId === t.id && p.wzor && !p.zrobione && (!p.tresc || p.tresc === p.wzor)) p.tresc = PC.widoki.social.pelny(p.wzor, t) ? p.wzor : '';
    });
  }

  /* Plan zakłada się raz na turniej. Pozycje usunięte przez organizatora nie wracają. */
  function zaloz(t) {
    if (!t || !t.dataOd || t.planKomunikacji === WERSJA) return;
    if (t.planKomunikacji) { uaktualnij(t); return; }
    PC.store.zmien((db) => {
      const x = db.turnieje.find((y) => y.id === t.id);
      if (!x || x.planKomunikacji) return;
      x.planKomunikacji = WERSJA;
      plan(t).forEach((p) => db.komunikacja.push(Object.assign({ id: PC.util.uid('kom') }, p)));
    });
  }

  function lista(t) {
    if (!t) return [];
    dopelnij(t);
    return PC.store.stan().komunikacja.filter((p) => p.turniejId === t.id)
      .map((p) => { const d = data(p, t); return Object.assign({ data: d, faza: faza(d, t) }, p); })
      .sort((a, b) => (a.data + (a.godz || '99')).localeCompare(b.data + (b.godz || '99')));
  }

  return { KANALY: [FB, IG, 'TikTok', LI, 'Strona', 'E-mail'], RODZAJE, rodzaj, nazwyKanalow, wzor, kanaly, tekst, WERSJA, plan, data, odstep, faza, zaloz, lista, dopelnij };
})();
