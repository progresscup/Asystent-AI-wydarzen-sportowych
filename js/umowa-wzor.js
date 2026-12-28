/* Wzór umowy zlecenia i kwoty słownie. Treść punktów 1-6 jest stała.

   Danych osobowych zleceniobiorców NIE MA w tym pliku i być nie może. PESEL, adres
   i data urodzenia to dane wrażliwe, część zleceniobiorców jest niepełnoletnia.
   Kartoteka osób żyje wyłącznie w pamięci Twojej przeglądarki. */

window.PC = window.PC || {};

PC.umowaWzor = (function () {

  /* Zleceniodawca z profilu organizatora (zakładka Profil organizatora). */
  function zleceniodawca() {
    const p = (PC.store && PC.store.stan().profil) || {};
    const adres = [p.ulica, [p.kod, p.miejscowosc].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    return { nazwa: p.nazwa || '[uzupełnij profil: nazwa]', adres: adres || '[uzupełnij profil: adres]', nip: p.nip || '[uzupełnij profil: NIP]' };
  }

  /* Przedmioty zlecenia występujące w dotychczasowych umowach. */
  const PRZEDMIOTY = [
    'Animator podczas turniejów piłkarskich',
    'Animatorka podczas turniejów piłkarskich',
    'Obsługa techniczna podczas turniejów piłkarskich',
    'Prowadzenie mediów społecznościowych',
    'Utworzenie materiałów promocyjno-informacyjnych'
  ];

  /* ---------- kwota słownie ---------- */

  const JEDNOSTKI = ['zero', 'jeden', 'dwa', 'trzy', 'cztery', 'pięć', 'sześć', 'siedem',
    'osiem', 'dziewięć', 'dziesięć', 'jedenaście', 'dwanaście', 'trzynaście', 'czternaście',
    'piętnaście', 'szesnaście', 'siedemnaście', 'osiemnaście', 'dziewiętnaście'];
  const DZIESIATKI = ['', '', 'dwadzieścia', 'trzydzieści', 'czterdzieści', 'pięćdziesiąt',
    'sześćdziesiąt', 'siedemdziesiąt', 'osiemdziesiąt', 'dziewięćdziesiąt'];
  const SETKI = ['', 'sto', 'dwieście', 'trzysta', 'czterysta', 'pięćset',
    'sześćset', 'siedemset', 'osiemset', 'dziewięćset'];
  const GRUPY = [
    ['', '', ''],
    ['tysiąc', 'tysiące', 'tysięcy'],
    ['milion', 'miliony', 'milionów']
  ];

  function grupa(n) {
    const out = [];
    const s = Math.floor(n / 100), reszta = n % 100;
    if (s) out.push(SETKI[s]);
    if (reszta >= 10 && reszta <= 19) out.push(JEDNOSTKI[reszta]);
    else {
      const d = Math.floor(reszta / 10), j = reszta % 10;
      if (d) out.push(DZIESIATKI[d]);
      if (j) out.push(JEDNOSTKI[j]);
    }
    return out.join(' ');
  }

  /* tysiąc / tysiące / tysięcy - ta sama zasada co przy zespołach */
  function forma(n, formy) {
    if (n === 1) return formy[0];
    const d = n % 10, s = n % 100;
    if (d >= 2 && d <= 4 && !(s >= 12 && s <= 14)) return formy[1];
    return formy[2];
  }

  function liczbaSlownie(n) {
    n = Math.floor(Math.abs(n));
    if (n === 0) return 'zero';
    const czesci = [];
    let poziom = 0;
    while (n > 0 && poziom < GRUPY.length) {
      const g = n % 1000;
      if (g > 0) {
        /* „tysiąc”, nie „jeden tysiąc” - tak jest w Twoich umowach */
        const slowo = (g === 1 && poziom > 0) ? '' : grupa(g);
        const etykieta = poziom > 0 ? forma(g, GRUPY[poziom]) : '';
        czesci.unshift([slowo, etykieta].filter(Boolean).join(' '));
      }
      n = Math.floor(n / 1000);
      poziom++;
    }
    return czesci.join(' ').replace(/\s+/g, ' ').trim();
  }

  /* „Pięćset zł zero gr” - format z Twoich umów, z wielkiej litery */
  function kwotaSlownie(kwota) {
    const v = Math.abs(Number(kwota) || 0);
    const zl = Math.floor(v + 1e-9);
    const gr = Math.round((v - zl) * 100);
    const slowa = liczbaSlownie(zl);
    const grosze = gr === 0 ? 'zero' : liczbaSlownie(gr);
    const pelne = slowa + ' zł ' + grosze + ' gr';
    return pelne.charAt(0).toUpperCase() + pelne.slice(1);
  }

  function kwotaCyframi(kwota) {
    const v = Number(kwota) || 0;
    return v.toFixed(2).replace('.', ',');
  }

  /* ---------- numeracja ----------
     Format z Twoich umów: NN/MM/RR, gdzie NN to kolejny numer w danym miesiącu. */

  function numerKolejny(istniejace, dataIso) {
    const d = PC.util.dataObj(dataIso);
    if (!d) return '';
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const rr = String(d.getFullYear()).slice(-2);
    let max = 0;
    istniejace.forEach((u) => {
      const m = /^(\d+)\/(\d{2})\/(\d{2})$/.exec(String(u.numer || ''));
      if (m && m[2] === mm && m[3] === rr) max = Math.max(max, Number(m[1]));
    });
    return String(max + 1).padStart(2, '0') + '/' + mm + '/' + rr;
  }

  /* ---------- wklejanie danych z poprzedniej umowy ----------
     Czyta blok nagłówka z pliku RTF albo PDF, bez względu na to, czy wartość stoi
     w tej samej linii co etykieta, czy w następnej. */

  function parsujOsobe(tekst) {
    const linie = String(tekst).replace(/\r/g, '').split('\n').map((l) => l.trim());

    function pole(etykiety) {
      for (let i = 0; i < linie.length; i++) {
        for (let e = 0; e < etykiety.length; e++) {
          const idx = linie[i].toLowerCase().indexOf(etykiety[e].toLowerCase());
          if (idx !== 0) continue;
          let v = linie[i].slice(etykiety[e].length).replace(/^[:\s]+/, '').trim();
          let j = i;
          while (!v && ++j < linie.length && j <= i + 3) v = linie[j].trim();
          if (v) return v;
        }
      }
      return '';
    }

    const adresPelny = pole(['adres']);
    const geo = /\(woj\.\s*([^,]+),\s*powiat\s*([^)]+)\)/i.exec(adresPelny);
    const urodz = pole(['m-ce i data urodz.', 'm-ce i data urodz', 'miejsce i data urodz']);
    const mUrodz = /^(.*?)\s*(\d{1,2}\.\d{1,2}\.\d{4})\s*$/.exec(urodz);

    return {
      imie: pole(['zleceniobiorca']),
      pesel: pole(['pesel']).replace(/\s+/g, ''),
      adres: adresPelny.replace(/\s*\(woj\..*$/i, '').trim(),
      wojewodztwo: geo ? geo[1].trim() : '',
      powiat: geo ? geo[2].trim() : '',
      miejsceUr: mUrodz ? mUrodz[1].trim() : urodz,
      dataUr: mUrodz ? mUrodz[2] : '',
      urzadSkarbowy: pole(['urząd skarbowy', 'urzad skarbowy'])
    };
  }

  /* ---------- dokument ---------- */

  function kropki(n) {
    return new Array(n + 1).join('.');
  }

  function html(umowa, osoba) {
    const u = PC.util;
    const e = (v) => u.esc(String(v == null ? '' : v));
    const brak = (v, opis) => String(v || '').trim()
      ? e(v) : '<span class="umowa__brak">[' + u.esc(opis) + ']</span>';
    const adres = [osoba.adres, (osoba.wojewodztwo || osoba.powiat)
      ? '(woj. ' + (osoba.wojewodztwo || '—') + ', powiat ' + (osoba.powiat || '—') + ')' : '']
      .filter(Boolean).join(' ');

    return '<div class="umowa">' +
      '<h1 class="umowa__tytul">Umowa zlecenie nr ' + brak(umowa.numer, 'numer') + '</h1>' +

      '<table class="umowa__strony"><tbody>' +
      '<tr><td class="umowa__etykieta">Zleceniodawca:</td><td>' + e(zleceniodawca().nazwa) + '</td></tr>' +
      '<tr><td class="umowa__etykieta">adres:</td><td>' + e(zleceniodawca().adres) + '</td></tr>' +
      '<tr><td class="umowa__etykieta">NIP:</td><td>' + e(zleceniodawca().nip) + '</td></tr>' +
      '</tbody></table>' +

      '<table class="umowa__strony"><tbody>' +
      '<tr><td class="umowa__etykieta">Zleceniobiorca:</td><td>' + brak(osoba.imie, 'imię i nazwisko') + '</td></tr>' +
      '<tr><td class="umowa__etykieta">PESEL:</td><td>' + brak(osoba.pesel, 'PESEL') + '</td></tr>' +
      '<tr><td class="umowa__etykieta">adres:</td><td>' + brak(adres, 'adres') + '</td></tr>' +
      '<tr><td class="umowa__etykieta">m-ce i data urodz.:</td><td>' +
      brak([osoba.miejsceUr, osoba.dataUr].filter(Boolean).join(' '), 'miejsce i data urodzenia') + '</td></tr>' +
      '<tr><td class="umowa__etykieta">urząd skarbowy:</td><td>' + brak(osoba.urzadSkarbowy, 'urząd skarbowy') + '</td></tr>' +
      '</tbody></table>' +

      '<p class="umowa__wstep">Następującej treści:</p>' +

      '<ol class="umowa__punkty">' +
      '<li>Zleca się wykonanie prac:<br>' +
      '<strong>' + brak(umowa.przedmiot, 'przedmiot zlecenia') + '</strong><br>' +
      'w terminie od dnia ' + brak(u.fmtData(umowa.dataOd), 'data od') +
      ' do dnia ' + brak(u.fmtData(umowa.dataDo), 'data do') + '</li>' +

      '<li>Z tytułu wykonanej pracy Zleceniobiorca otrzyma wynagrodzenie w wysokości ' +
      '<strong>' + kwotaCyframi(umowa.kwota) + '</strong> zł brutto (słownie: ' +
      kwotaSlownie(umowa.kwota) + ')<br>' +
      'Zleceniodawca dokona stosownych potrąceń.</li>' +

      '<li>Wypłata należności nastąpi po wystawieniu rachunku przez Zleceniobiorcę ' +
      'i stwierdzeniu przez Zleceniodawcę terminowego i prawidłowego wykonania pracy zleconej, ' +
      'będącej przedmiotem niniejszej umowy.</li>' +

      '<li>W sprawach nieunormowanych niniejszą umową obowiązują przepisy kodeksu cywilnego.</li>' +

      '<li>Umowa została sporządzona w 2 jednobrzmiących egzemplarzach, z których jeden ' +
      'otrzymuje Zleceniobiorca.</li>' +

      '<li>Zleceniobiorca oświadcza, że wnosi o objęcie go dobrowolnym ubezpieczeniem<br>' +
      'emerytalnym, rentowym, chorobowym, zdrowotnym (TAK/NIE) ' +
      (umowa.ubezpieczenie ? '<strong>' + e(umowa.ubezpieczenie) + '</strong>' : kropki(12)) + '</li>' +
      '</ol>' +

      '<p class="umowa__data">' + e(umowa.miejscowosc || '') + ', dnia ' +
      brak(u.fmtData(umowa.dataUmowy), 'data umowy') + '</p>' +

      '<table class="umowa__podpisy"><tbody><tr>' +
      '<td>' + kropki(28) + '<div>Zleceniobiorca</div></td>' +
      '<td>' + kropki(28) + '<div>Zleceniodawca</div></td>' +
      '</tr></tbody></table>' +
      '</div>';
  }

  /* ---------- rachunek do umowy zlecenia ----------
     Rozliczenie przepisane z 61 rachunków w folderze. We wszystkich składki, podatek
     i zdrowotne stoją na zerze, a koszty uzyskania na 20 procentach - tak wychodzi
     przy zleceniobiorcach do 26 roku życia ze statusem studenta albo ucznia.
     Stawki zostają polami, żeby dało się je zmienić, gdy pojawi się ktoś spoza tej grupy. */

  const ROZLICZENIE_DOMYSLNE = {
    emerytalna: 0, rentowa: 0, chorobowa: 0, koszty: 20, podatek: 0, zdrowotne: 0
  };

  function rozliczenie(umowa) {
    const p = Object.assign({}, ROZLICZENIE_DOMYSLNE, umowa.rozliczenie || {});
    const proc = (v) => Number(v || 0) / 100;
    const zaokr = (v) => Math.round(v * 100) / 100;

    const brutto = Number(umowa.kwota) || 0;
    const emerytalna = zaokr(brutto * proc(p.emerytalna));
    const rentowa = zaokr(brutto * proc(p.rentowa));
    const chorobowa = zaokr(brutto * proc(p.chorobowa));
    const ppkPrzychod = Number(p.ppkPrzychod || 0);
    const calkowity = zaokr(brutto - emerytalna - rentowa - chorobowa + ppkPrzychod);
    const koszty = zaokr(calkowity * proc(p.koszty));
    const podstawa = zaokr(calkowity - koszty);
    const nalezny = zaokr(podstawa * proc(p.podatek));
    const przedluzenie = Number(p.przedluzenie || 0);
    const zaliczka = zaokr(Math.max(0, nalezny - przedluzenie));
    const dodatek1 = Number(p.dodatek1 || 0);
    const dodatek2 = Number(p.dodatek2 || 0);
    const zdrowotne = zaokr(calkowity * proc(p.zdrowotne));
    const ppkWplata = Number(p.ppkWplata || 0);
    const doWyplaty = zaokr(brutto - emerytalna - rentowa - chorobowa - zaliczka -
      zdrowotne - ppkWplata + dodatek1 + dodatek2);

    return {
      stawki: p,
      brutto: brutto, emerytalna: emerytalna, rentowa: rentowa, chorobowa: chorobowa,
      ppkPrzychod: ppkPrzychod, calkowity: calkowity, koszty: koszty, podstawa: podstawa,
      nalezny: nalezny, przedluzenie: przedluzenie, zaliczka: zaliczka,
      dodatek1: dodatek1, dodatek2: dodatek2, zdrowotne: zdrowotne,
      ppkWplata: ppkWplata, doWyplaty: doWyplaty
    };
  }

  function htmlRachunek(umowa, osoba) {
    const u = PC.util;
    const e = (v) => u.esc(String(v == null ? '' : v));
    const brak = (v, opis) => String(v || '').trim()
      ? e(v) : '<span class="umowa__brak">[' + u.esc(opis) + ']</span>';
    const r = rozliczenie(umowa);
    const adres = [osoba.adres, (osoba.wojewodztwo || osoba.powiat)
      ? '(woj. ' + (osoba.wojewodztwo || '—') + ', powiat ' + (osoba.powiat || '—') + ')' : '']
      .filter(Boolean).join(' ');

    /* Kwota słownie na dole liczy się z kwoty do wypłaty, nie jest przepisywana ręcznie.
       W dwóch Waszych rachunkach z 2025 roku właśnie tu wkradł się błąd. */
    const wiersz = (etykieta, wartosc, stawka) =>
      '<tr><td>' + e(etykieta) + '</td>' +
      '<td class="rach__proc">' + (stawka == null ? '' : kwotaCyframi(stawka) + '%') + '</td>' +
      '<td class="rach__kwota">' + kwotaCyframi(wartosc) + ' zł</td></tr>';

    return '<div class="umowa rachunek">' +
      '<p class="umowa__data rachunek__data">' + e(umowa.miejscowosc || '') + ', dnia ' +
      brak(u.fmtData(umowa.dataRachunku || umowa.dataDo), 'data rachunku') + '</p>' +

      '<table class="umowa__strony"><tbody>' +
      '<tr><td class="umowa__etykieta">Zleceniobiorca:</td><td>' + brak(osoba.imie, 'imię i nazwisko') + '</td></tr>' +
      '<tr><td class="umowa__etykieta">PESEL:</td><td>' + brak(osoba.pesel, 'PESEL') + '</td></tr>' +
      '<tr><td class="umowa__etykieta">adres:</td><td>' + brak(adres, 'adres') + '</td></tr>' +
      '<tr><td class="umowa__etykieta">m-ce i data urodz.:</td><td>' +
      brak([osoba.miejsceUr, osoba.dataUr].filter(Boolean).join(' '), 'miejsce i data urodzenia') + '</td></tr>' +
      '<tr><td class="umowa__etykieta">urząd skarbowy:</td><td>' + brak(osoba.urzadSkarbowy, 'urząd skarbowy') + '</td></tr>' +
      '</tbody></table>' +

      '<h1 class="umowa__tytul">Rachunek do umowy zlecenia nr ' + brak(umowa.numer, 'numer') + '</h1>' +

      '<table class="umowa__strony"><tbody>' +
      '<tr><td class="umowa__etykieta">Zleceniodawca:</td><td>' + e(zleceniodawca().nazwa) + '</td></tr>' +
      '<tr><td class="umowa__etykieta">adres:</td><td>' + e(zleceniodawca().adres) + '</td></tr>' +
      '<tr><td class="umowa__etykieta">NIP:</td><td>' + e(zleceniodawca().nip) + '</td></tr>' +
      '</tbody></table>' +

      '<p class="rachunek__za">Za wykonanie pracy zleconej polegającej na:<br>' +
      '<strong>' + brak(umowa.przedmiot, 'przedmiot zlecenia') + '</strong><br>' +
      'zgodnie z umową z dnia ' + brak(u.fmtData(umowa.dataUmowy), 'data umowy') +
      ' na kwotę ' + kwotaCyframi(r.brutto) + ' zł brutto' +
      (umowa.dopisek ? ' ' + e(umowa.dopisek) : '') +
      ' (słownie: ' + kwotaSlownie(r.brutto) + ')</p>' +

      '<table class="umowa__podpisy rachunek__podpisy"><tbody><tr>' +
      '<td>' + kropki(28) + '<div>podpis zleceniobiorcy</div></td>' +
      '<td><span class="rachunek__stwierdzam">Stwierdzam, że praca została wykonana ' +
      'według warunków umowy:</span><br>' + kropki(28) + '<div>podpis zleceniodawcy</div></td>' +
      '</tr></tbody></table>' +

      '<table class="rach"><tbody>' +
      wiersz('wynagrodzenie brutto', r.brutto, null) +
      wiersz('składka emerytalna', r.emerytalna, r.stawki.emerytalna) +
      wiersz('składka rentowa', r.rentowa, r.stawki.rentowa) +
      wiersz('składka chorobowa', r.chorobowa, r.stawki.chorobowa) +
      wiersz('przychód z PPK', r.ppkPrzychod, null) +
      wiersz('przychód całkowity', r.calkowity, null) +
      wiersz('koszty uzyskania', r.koszty, r.stawki.koszty) +
      wiersz('podstawa opodatkowania', r.podstawa, null) +
      wiersz('należny podatek', r.nalezny, null) +
      wiersz('przedłużenie terminu poboru', r.przedluzenie, null) +
      wiersz('zaliczka na podatek', r.zaliczka, null) +
      wiersz('+ dodatek 1', r.dodatek1, null) +
      wiersz('+ dodatek 2', r.dodatek2, null) +
      wiersz('ubezpieczenie zdrowotne', r.zdrowotne, null) +
      wiersz('wpłata na PPK', r.ppkWplata, null) +
      '<tr class="rach__suma"><td>kwota do wypłaty</td><td></td>' +
      '<td class="rach__kwota">' + kwotaCyframi(r.doWyplaty) + ' zł</td></tr>' +
      '</tbody></table>' +

      '<p class="rachunek__kwituje">Kwituję odbiór kwoty: ' + kwotaCyframi(r.doWyplaty) +
      ' zł (słownie: ' + kwotaSlownie(r.doWyplaty) + ')</p>' +
      '<p class="rachunek__podpis">' + kropki(22) + '</p>' +
      '</div>';
  }

  return {
    zleceniodawca, PRZEDMIOTY, ROZLICZENIE_DOMYSLNE,
    liczbaSlownie, kwotaSlownie, kwotaCyframi,
    numerKolejny, parsujOsobe, html, rozliczenie, htmlRachunek
  };
})();
