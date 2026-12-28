/* Dwa widoki na jednym silniku: „Strona internetowa” (#/strona) i „Wyniki turnieju” (#/wyniki).

   Po lewej układasz stronę z bloków albo wpisujesz wyniki,
   po prawej od razu widać gotową stronę na komputerze albo telefonie. Szablon stoi w js/strona.js.

   Mecze są te same co w Kartkach sędziowskich (kolekcja `mecze`, wchodzą same po zapisaniu harmonogramu).
   Do meczu dochodzą tu: gole obu zespołów, grupa, faza (grupa albo mecz finałowy) i karne.
   Tabele grup liczą się same z wyników: 3 pkt za zwycięstwo, 1 za remis; przy równej liczbie punktów
   decyduje mała tabela między zainteresowanymi drużynami, tak jak w paragrafie „Punktacja” regulaminu. Grupy można ustawić
   automatycznie: zespoły, które grają ze sobą pierwszego dnia, tworzą grupę.
   Ustawienia strony leżą przy turnieju w polu `stronaWynikow`, zdjęcia na dysku (obrazy.py). */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.wyniki = (function () {
  const U = () => PC.util;
  const S = () => PC.store;



  let odswiezacz = null;

  /* ---------- bloki strony ----------
     Bloki danych (liczby, zwycięzca, finały, tabele, terminarz, drużyny, partnerzy, kontakt)
     wypełnia panel; resztę pisze organizator albo model. `foto`, `galeria`, `guzik` i `adres`
     mówią, jakie dodatkowe pola ma blok. `format` to podpowiedź w polu i instrukcja dla modelu. */

  const BLOKI = {
    hero: { nazwa: 'Początek strony', rola: 'Duże zdjęcie z hasłem, terminem i przyciskiem', tytul: '', jeden: true, tekst: true, foto: true, guzik: true, format: 'jedno lub dwa zdania pod hasłem' },
    mecze: { nazwa: 'Najbliższy mecz', rola: 'Odliczanie do pierwszego gwizdka, a w trakcie turnieju trzy ostatnie wyniki', tytul: 'Odliczamy do pierwszego gwizdka', jeden: true, auto: true },
    atuty: { nazwa: 'Dlaczego warto', rola: 'Trzy powody, dla których drużyna chce tu zagrać', tytul: 'Tu gra się na serio', jeden: true, tekst: true, format: 'trzy linie: krótki nagłówek | jedno lub dwa zdania' },
    skala: { nazwa: 'Dorobek', rola: 'Edycje, drużyny i zawodnicy z profilu organizatora', tytul: 'Gramy od … roku', jeden: true, tekst: true, auto: true, format: 'jedno zdanie pod nagłówkiem' },
    inne: { nazwa: 'Kolejne turnieje', rola: 'Następne turnieje z zakładki Turnieje', tytul: 'Następny gwizdek', jeden: true, auto: true },
    moja: { nazwa: 'Twoja drużyna', rola: 'Rodzic wybiera drużynę i widzi następny mecz, miejsce w tabeli i wszystkie wyniki', tytul: 'Znajdź swoją drużynę', jeden: true, auto: true },
    liczby: { nazwa: 'Liczby', rola: 'Drużyny, mecze, boiska i dni gry; puste pole liczy je z danych, gdy jest co najmniej 6 drużyn', jeden: true, tekst: true, auto: true, format: 'własne liczby, po jednej w linii: 32 | drużyny' },
    opis: { nazwa: 'O turnieju', rola: 'Co czeka drużyny i rodziców', tytul: 'Po to się trenuje', jeden: true, tekst: true, foto: true, format: 'dwa lub trzy krótkie akapity' },
    zasady: { nazwa: 'Zasady gry', rola: 'Skład, czas gry, bramki i piłka z zakładki Regulamin', tytul: 'Tak gramy', jeden: true, tekst: true, auto: true, format: 'po jednej w linii: czas gry | 1x12 minut' },
    nagrody: { nazwa: 'Nagrody', rola: 'Puchar i wyróżnienia z zakładek Regulamin i Nagrody', tytul: 'Jest o co grać', jeden: true, tekst: true, auto: true, format: 'po jednej w linii: Najlepszy bramkarz | wybierają organizatorzy' },
    zwyciezca: { nazwa: 'Podium', rola: 'Pojawia się po wpisaniu wyniku finału i meczu o 3. miejsce', tytul: 'Puchar podnosi', jeden: true, auto: true },
    finaly: { nazwa: 'Faza finałowa', rola: 'Półfinały, finał i mecze o miejsca', tytul: 'Droga po puchar', jeden: true, auto: true },
    tabele: { nazwa: 'Tabele grup', rola: 'Liczone z wyników: punkty, bramki, awans', tytul: 'Walka w grupach', jeden: true, auto: true },
    terminarz: { nazwa: 'Wyniki i terminarz', rola: 'Mecze po dniach, z wyborem dnia i drużyny', tytul: 'Mecz po meczu', jeden: true, auto: true },
    program: { nazwa: 'Program', rola: 'Plan dnia godzina po godzinie', tytul: 'Plan dnia', jeden: true, tekst: true, format: 'dzień w osobnej linii, punkty: 08:10 | Pierwszy mecz | boisko 1' },
    zespoly: { nazwa: 'Drużyny', rola: 'Lista drużyn z zakładki Zapisy albo z terminarza', tytul: 'Oni wychodzą na boisko', jeden: true, auto: true },
    galeria: { nazwa: 'Galeria', rola: 'Zdjęcia z turnieju', tytul: 'Tak to wygląda', jeden: true, galeria: true },
    tekst: { nazwa: 'Własny blok', rola: 'Dowolna sekcja z tekstem, zdjęciem i przyciskiem', tytul: '', jeden: false, tekst: true, foto: true, guzik: true, format: 'akapity oddziel pustą linią, punkty zacznij od „- ”' },
    zapisy: { nazwa: 'Zapisy', rola: 'Licznik wolnych miejsc i przycisk; znika w dniu turnieju', tytul: 'Zbierz drużynę. Zajmij miejsce', jeden: true, tekst: true, guzik: true, format: 'jedno lub dwa zdania zachęty' },
    partnerzy: { nazwa: 'Partnerzy', rola: 'Partnerzy z logotypami z zakładki Partnerzy i sponsorzy', tytul: 'Grają z nami', jeden: true, auto: true },
    kontakt: { nazwa: 'Kontakt', rola: 'Formularz, telefon, e-mail i dane organizatora z profilu', tytul: 'Kontakt', jeden: true, auto: true },
    kontaktStart: { nazwa: 'Kontakt', rola: 'E-mail, telefon i strona z profilu organizatora', tytul: 'Do zobaczenia na boisku', jeden: true, auto: true }
  };
  /* Na której zakładce stoi blok; własny blok ma to zapisane w polu `str`. */
  const GDZIE = { hero: 'start', mecze: 'start', zapisy: 'start', atuty: 'start', skala: 'start', partnerzy: 'start', inne: 'start', kontaktStart: 'start', moja: 'wyniki', zwyciezca: 'wyniki', finaly: 'wyniki', tabele: 'wyniki', terminarz: 'wyniki', kontakt: 'kontakt' };
  /* kolejność na zakładce „O turnieju” */
  const OPIS = ['opis', 'zasady', 'nagrody', 'program', 'zespoly', 'galeria'];
  const gdzie = (b) => GDZIE[b.typ] || (b.typ === 'tekst' && b.str) || 'opis';
  const WYCOFANE = ['statystyki', 'kibic', 'faq', 'stopka'];
  const DZIALY = PC.strona.STRONY;
  const PISZE_MODEL = ['hero', 'atuty', 'opis', 'program', 'tekst', 'zapisy'];
  let aiBloki = {};          /* id bloku -> {stan, polecenie, tytul, tekst, uwaga, blad} */
  let otwartyBlok = '';
  let zakladka = 'strona';
  let ekran = 'komputer';
  let calosc = { stan: '', blad: '' };
  let zyczenia = '';

  function noweId() { return 'b' + Math.random().toString(36).slice(2, 8); }

  /* Układ startowy. Bloki zapisane w dawnej wersji strony (z nagłówkiem zamiast „hero”)
     przechodzą z tytułami i treścią, własne teksty zostają. */
  /* Bloki stoją grupami według zakładek. Strony sprzed podziału na zakładki dostają brakujące bloki strony głównej. */
  function bloki(t) {
    let l = dawneBloki(t);
    if (!ustawienia(t).zakladki) l = l.concat(['mecze', 'kontaktStart'].filter((k) => !l.some((b) => b.typ === k)).map((k) => ({ id: k, typ: k, wl: true, tytul: '', tekst: '' })));
    if (!ustawienia(t).zakladki || (ustawienia(t).uklad || 0) < 2) { const kolej = Object.keys(GDZIE), r = (b) => gdzie(b) === 'start' ? kolej.indexOf(b.typ) : 0; l = l.slice().sort((a, b) => r(a) - r(b)); }
    /* bloki dołożone później wchodzą raz, na swoje miejsce; usunięte przez organizatora nie wracają */
    if ((ustawienia(t).uklad || 0) < 2) {
      const kolej = Object.keys(GDZIE);
      if (ustawienia(t).zakladki) { const zap = l.find((b) => b.typ === 'zapisy'); if (zap) l = l.filter((b) => b !== zap).concat(zap); }
      l = l.slice();
      ['atuty', 'skala', 'inne', 'moja'].filter((k) => !l.some((b) => b.typ === k)).forEach((k) => {
        const przed = kolej.slice(0, kolej.indexOf(k)).filter((y) => gdzie({ typ: y }) === gdzie({ typ: k })), za = l.reduce((n, b, i) => przed.indexOf(b.typ) !== -1 ? i : n, -1);
        l.splice(za + 1, 0, { id: k, typ: k, wl: true, tytul: '', tekst: '' });
      });
    }
    if ((ustawienia(t).uklad || 0) < 3) {
      ['zasady', 'nagrody', 'program'].filter((k) => !l.some((b) => b.typ === k)).forEach((k) => { l = l.concat({ id: k, typ: k, wl: true, tytul: '', tekst: '' }); });
      let ost = 0;      /* własny blok zostaje za tym, za którym stał */
      const ranga = new Map(l.map((b) => [b, gdzie(b) !== 'opis' ? 0 : ost = OPIS.indexOf(b.typ) !== -1 ? OPIS.indexOf(b.typ) : ost]));
      l = l.filter((b) => gdzie(b) !== 'opis').concat(l.filter((b) => gdzie(b) === 'opis').sort((a, b) => ranga.get(a) - ranga.get(b)));
    }
    const nr = (b) => DZIALY.findIndex((x) => x.k === gdzie(b));
    return l.slice().sort((a, b) => nr(a) - nr(b)).map((b) => Object.assign({}, b, { str: gdzie(b) }));
  }

  function dawneBloki(t) {
    /* wycofane bloki znikają też z wcześniej zapisanych stron; blok ogłoszeń też, wpisany w nim własny tekst zostaje jako własny blok */
    const stare = (ustawienia(t).bloki || []).filter((b) => WYCOFANE.indexOf(b.typ) === -1 && (b.typ !== 'ogloszenia' || b.tekst)).map((b) => b.typ === 'ogloszenia' ? Object.assign({}, b, { typ: 'tekst', str: 'start', tytul: b.tytul || 'Ogłoszenia' }) : b);
    if (stare.some((b) => b.typ === 'hero' || !BLOKI[b.typ]) && !stare.some((b) => b.typ === 'naglowek')) return stare.filter((b) => BLOKI[b.typ]);
    if (stare.length && !stare.some((b) => b.typ === 'naglowek')) return stare;
    const b = Object.keys(BLOKI).filter((k) => k !== 'tekst').map((k) => {
      const s = stare.find((x) => x.typ === (k === 'hero' ? 'naglowek' : k)) || {};
      return { id: k, typ: k, wl: s.wl !== false, tytul: s.tytul || '', tekst: s.tekst || (k === 'opis' ? ustawienia(t).opis : '') || '' };
    });
    stare.filter((x) => x.typ === 'tekst' && (x.tytul || x.tekst)).forEach((x) => b.splice(-3, 0, Object.assign({}, x)));
    return b;
  }

  function zapiszBloki(t, lista) { zapiszUstawienia(t, { bloki: lista, zakladki: true, uklad: 3 }); }

  /* ---------- dane ---------- */

  function turniej() { return S().aktywnyTurniej(); }

  function ustawienia(t) {
    return Object.assign({ tytul: '', opis: '', kolor: PC.slajdy.kolorStrony(t), awans: 0 }, (t && t.stronaWynikow) || {});
  }

  function zapiszUstawienia(t, zmiany) {
    const nowe = Object.assign(ustawienia(t), zmiany);
    S().aktualizujCicho('turnieje', t.id, { stronaWynikow: nowe });
    t.stronaWynikow = nowe;
  }

  /* tylko mecze z harmonogramu; mecz bez godziny liczy się, gdy ma już wynik */
  function mecze(t) { return zGrupami(PC.uklad.sortuj(t, S().stan().mecze.filter((m) => m.turniejId === t.id && (m.godzina || rozegrany(m))))); }

  const liczbaGoli = (v) => (v === '' || v === undefined || v === null || isNaN(+v)) ? null : +v;
  const rozegrany = (m) => liczbaGoli(m.golA) !== null && liczbaGoli(m.golB) !== null;
  /* Mecz z wynikiem wpisywanym na żywo ma koniec: 'nie', dopóki nie klikniesz „Zakończ” (koniec: true). Wynik bez tego pola
     (starsze turnieje) i mecz z minionego dnia są zakończone; przywrócony ręcznie zostaje w trakcie. */
  const zakonczony = (t, m) => m.koniec === true || (rozegrany(m) && (m.koniec === undefined || (m.koniec === 'nie' && dataMeczu(t, m) < U().iso(U().dzis()))));
  const dataMeczu = (t, m) => (PC.uklad.dni(t).find((d) => U().klucz(d.dzien) === U().klucz(m.dzien || '')) || {}).data || t.dataDo || t.dataOd || '9';
  const pierwszaFaza = (m) => !m.faza || m.faza === 'Grupa';
  const grupowy = (m) => pierwszaFaza(m) || m.faza === 'Grupa finałowa';

  /* zwycięzca meczu finałowego: gole, a przy remisie karne */
  function zwyciezca(m) {
    if (!rozegrany(m)) return null;
    const a = +m.golA, b = +m.golB;
    if (a !== b) return a > b ? m.zespolA : m.zespolB;
    const ka = liczbaGoli(m.karneA), kb = liczbaGoli(m.karneB);
    if (ka === null || kb === null || ka === kb) return null;
    return ka > kb ? m.zespolA : m.zespolB;
  }

  function tabele(lista) {
    const grupy = {};
    lista.filter(grupowy).forEach((m) => {
      const g = String(m.grupa || '').trim().toUpperCase();
      if (!g) return;
      const tab = grupy[g] = grupy[g] || {};
      [m.zespolA, m.zespolB].forEach((z) => {
        if (z && !tab[z]) tab[z] = { zespol: z, m: 0, w: 0, r: 0, p: 0, zd: 0, st: 0, pkt: 0 };
      });
      if (!rozegrany(m) || !m.zespolA || !m.zespolB) return;
      const a = tab[m.zespolA], b = tab[m.zespolB], ga = +m.golA, gb = +m.golB;
      a.m++; b.m++; a.zd += ga; a.st += gb; b.zd += gb; b.st += ga;
      if (ga > gb) { a.w++; b.p++; a.pkt += 3; }
      else if (ga < gb) { b.w++; a.p++; b.pkt += 3; }
      else { a.r++; b.r++; a.pkt++; b.pkt++; }
    });
    return Object.keys(grupy).sort((x, y) => x.localeCompare(y, 'pl', { numeric: true })).map((g) => ({
      grupa: g,
      wiersze: kolejnosc(Object.values(grupy[g]), lista.filter((m) => grupowy(m) && rozegrany(m) && String(m.grupa || '').trim().toUpperCase() === g))
    }));
  }

  /* Punkty, potem mecze między drużynami z tą samą liczbą punktów (punkty, różnica, strzelone, stracone),
     potem różnica, strzelone i stracone bramki w całej grupie. Zostaje remis: rzuty karne, tu kolejność alfabetyczna. */
  function kolejnosc(wiersze, lista) {
    const mala = {};
    wiersze.forEach((w) => {
      const z = { pkt: 0, rb: 0, zd: 0 };
      lista.forEach((m) => {
        const a = m.zespolA === w.zespol, rywal = a ? m.zespolB : m.zespolB === w.zespol ? m.zespolA : '';
        if (!rywal || !wiersze.some((x) => x.zespol === rywal && x.pkt === w.pkt)) return;
        const moje = a ? +m.golA : +m.golB, jego = a ? +m.golB : +m.golA;
        z.pkt += moje > jego ? 3 : moje === jego ? 1 : 0; z.rb += moje - jego; z.zd += moje;
      });
      mala[w.zespol] = z;
    });
    return wiersze.sort((x, y) => {
      const a = mala[x.zespol], b = mala[y.zespol];
      return y.pkt - x.pkt || b.pkt - a.pkt || b.rb - a.rb || b.zd - a.zd ||
        (y.zd - y.st) - (x.zd - x.st) || y.zd - x.zd || x.zespol.localeCompare(y.zespol, 'pl');
    });
  }

  /* Harmonogram bez liter grup (wpisany ręcznie): zespoły, które grają ze sobą pierwszego dnia, tworzą grupę.
     Same pary to nie grupy, więc wtedy tabel nie ma. */
  function zGrupami(lista) {
    const faza = lista.filter(pierwszaFaza);
    if (!faza.length || faza.some((m) => String(m.grupa || '').trim())) return lista;
    const dnia = faza.filter((m) => (m.dzien || '') === (faza[0].dzien || '') && m.zespolA && m.zespolB), rodzic = {};
    const korzen = (x) => { while (rodzic[x] !== x) x = rodzic[x]; return x; };
    dnia.forEach((m) => { [m.zespolA, m.zespolB].forEach((z) => { if (!(z in rodzic)) rodzic[z] = z; }); rodzic[korzen(m.zespolA)] = korzen(m.zespolB); });
    const ile = {}, litery = {};
    Object.keys(rodzic).forEach((z) => { const k = korzen(z); ile[k] = (ile[k] || 0) + 1; });
    if (!dnia.length || Object.values(ile).some((n) => n < 3)) return lista;
    dnia.forEach((m) => { const k = korzen(m.zespolA); if (!litery[k]) litery[k] = String.fromCharCode(65 + Object.keys(litery).length); });
    return lista.map((m) => pierwszaFaza(m) && m.zespolA in rodzic ? Object.assign({}, m, { grupa: litery[korzen(m.zespolA)] }) : m);
  }

  /* ile drużyn z grupy gra dalej o najwyższe miejsca: z rozpisanych finałów */
  function awans(lista, grupa) {
    const dalej = lista.filter((m) => m.faza === 'Grupa finałowa' ? /^GOLD/i.test(m.grupa || '') : !pierwszaFaza(m) && !/^O /.test(m.faza));
    return Math.max.apply(null, [0].concat(...dalej.map((m) => [m.zrA, m.zrB].filter((z) => z && z.g === grupa).map((z) => z.m || 0))));
  }

  /* ---------- strona turnieju ---------- */

  function zespolyStrony(t) {
    return S().zespolyTurnieju(t.id).filter((z) => z.status !== 'Rezygnacja' && (z.klub || z.nazwa)).map((z) => ({ nazwa: z.klub || z.nazwa, miasto: z.miasto || z.miejscowosc || '' }))
      .sort((a, b) => a.nazwa.localeCompare(b.nazwa, 'pl'));
  }

  /* Treść zakładki „O turnieju” z tego, co już jest w panelu: turniej, regulamin, harmonogram i nagrody.
     Wiersze z [uzupełnij] nie wychodzą na stronę. Tekst wpisany w bloku ma pierwszeństwo. */
  /* bloki, w których ma stać tekst albo zdjęcie organizatora: ile ich jest wypełnionych */
  function gotowaStrona(t) {
    const auto = autoTeksty(t, mecze(t), []), l = bloki(t).filter((b) => b.wl !== false && BLOKI[b.typ] && (BLOKI[b.typ].tekst && !BLOKI[b.typ].auto || BLOKI[b.typ].galeria || auto[b.typ] !== undefined));
    return { jest: l.filter((b) => String(b.tekst || auto[b.typ] || '').trim() || (b.zdjecia || b.foto || []).length).length, z: l.length };
  }

  function autoTeksty(t, m, z) {
    const u = U(), lista = m || mecze(t), zesp = z || zespolyStrony(t), par = (id) => String((PC.widoki.regulamin.sekcje(t).find((x) => x.id === id) || {}).tekst || '').split('\n').filter((l) => l.trim() && l.indexOf('[uzupełnij') === -1);
    const punkty = (l) => l.filter((x) => /^\s*-\s/.test(x)).map((x) => x.replace(/^\s*-\s+/, '')), po = !!t.dataOd && (t.dataDo || t.dataOd) < u.iso(u.dzis());
    const p = S().stan().profil || {}, M = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
    const a = String(t.dataOd || '').split('-'), b = String(t.dataDo || t.dataOd || '').split('-'), dz = (x) => +x[2] + ' ' + M[x[1] - 1];
    const termin = !t.dataOd ? '' : (a.join() === b.join() ? dz(a) : a[1] === b[1] ? +a[2] + '-' + dz(b) : dz(a) + ' - ' + dz(b)) + ' ' + b[0] + ' roku';
    const kto = { 'Chłopcy': 'chłopców', 'Dziewczęta': 'dziewcząt' }[t.kategoria] || 'drużyn', ile = zesp.length > 5 ? zesp.length : t.statusZapisow === 'Brak wolnych miejsc' ? +t.limit || 0 : 0;
    const druzyn = (n) => n + ' ' + u.odmiana(n, 'drużyna', 'drużyny', 'drużyn'), system = par('system').filter((l) => !/podaje harmonogram/.test(l)), mi = mistrzZ(lista);
    const co = (/nożn/i.test(p.dyscyplina || '') ? 'turniej piłkarski' : 'turniej') + ' dla ' + kto + (t.rocznik ? ' z rocznika ' + t.rocznik : '');
    const opis = po
      ? ['Za nami ' + co + '.' + (termin ? ' Graliśmy ' + termin + (t.miejsce ? ', ' + t.miejsce : '') + '.' : ''),
        [ile ? 'Na liście startowej: ' + druzyn(ile) + '.' : '', lista.length ? 'Rozegrane mecze: ' + lista.filter(rozegrany).length + '.' : '', mi ? 'Puchar podniosła drużyna ' + mi + '.' : 'Każda walczyła o jeden puchar.'].filter(Boolean).join(' ')]
      : [(t.nazwa || 'To') + ' to ' + co + '.' + (termin ? ' Gramy ' + termin + (t.miejsce ? ', ' + t.miejsce : '') + '.' : ''),
        [ile ? 'Na liście startowej: ' + druzyn(ile) + '.' : +t.limit ? 'Na liście startowej jest miejsce dla ' + t.limit + ' ' + u.odmiana(+t.limit, 'drużyny', 'drużyn', 'drużyn') + '.' : '', lista.length ? system[0] || '' : ''].filter(Boolean).join(' '),
        'Wychodzicie z szatni, słyszycie pierwszy gwizdek i gracie o każdy punkt. Na końcu jedna drużyna podnosi puchar.'];
    const zas = punkty(par('techniczna')).map((x) => x.split(/:\s+/)).filter((x) => x[1]).map((x) => {
      const n = x[0].trim(), w = x.slice(1).join(': ').trim();
      return /^Piłka/.test(n) ? 'piłka | ' + w.charAt(0).toUpperCase() + w.slice(1) : /^Liczba zawodni/.test(n) ? 'na boisku | ' + w : /^Zmiany/.test(n) ? 'zmiany | ' + (/hokej/.test(w) ? 'Hokejowe' : w) : /^Czas gry/.test(n) ? 'czas meczu | ' + w.replace(/^1x/, '').replace(/ minut.*$/, ' min') : n.toLowerCase() + ' | ' + w;
    });
    const nag = punkty(par('nagrody')).map((x) => x.replace(/:\s+/, ' | ')).map((x) => x.replace(/\| (.)/, (y, z) => '| ' + z.toUpperCase()));
    ((S().stan().nagrody[t.id] || {}).kategorie || []).forEach((k) => { const n = k.nazwa || k.etykieta; if (n && !nag.some((x) => x.split(' | ')[0].toLowerCase() === n.toLowerCase())) nag.push(n); });
    /* godziny tylko z ułożonego harmonogramu */
    const H = PC.widoki.harmonogram, plan = !lista.some((m) => m.godzina) ? [] : H.planRamowy(t, lista).filter((x) => /^d\d/.test(x.id));
    const program = plan.map((x) => (plan.length > 1 ? x.tytul + '\n' : '') + String(x.tekst).split('\n').map((l) => {
      const g = /^(?:od )?(\d{1,2}:\d\d)(?:\s*[-–]\s*(\d{1,2}:\d\d))?\s+(.+)$/.exec(l.trim());
      return g ? g[1] + ' | ' + g[3] + (g[2] ? ' | do ' + g[2] : '') : '';
    }).filter(Boolean).join('\n')).join('\n');
    return { opis: opis.filter(Boolean).join('\n\n'), zasady: zas.join('\n'), nagrody: nag.length ? ['Puchar | ' + (po ? 'Dla zwycięzcy całego turnieju.' : 'Podnosi go zwycięzca całego turnieju.')].concat(nag).join('\n') : '', program: program };
  }

  /* ---------- przykład ----------
     Podgląd z wypełnionymi blokami: te same nagłówki, kolor i kolejność, a tam, gdzie brakuje danych, zmyślone drużyny i mecze.
     Istnieje tylko w ramce podglądu. Do pobranej strony idzie zawsze stronaHTML bez tej opcji. */
  let pokaz = null;      /* '' moje dane, 'przed' | 'trwa' | 'po' przykład; null: przykład, dopóki turniej nie ma meczów */
  const pokazT = (t) => pokaz === null ? (mecze(t).length ? '' : 'przed') : pokaz;

  function przyklad(t, faza) {
    const u = U(), dzien = u.przesun(u.iso(u.dzis()), { przed: 34, trwa: 0, po: -2 }[faza]), N = ['Orły', 'Sokoły', 'Wilki', 'Rysie', 'Iskra', 'Grom', 'Błysk', 'Tęcza'];
    const x = Object.assign({}, t, { id: 'przyklad', dataOd: dzien, dataDo: dzien, limit: 12, format: t.format || '7v7', statusZapisow: faza === 'przed' ? 'Zapisy otwarte' : 'Zamknięte' });
    const d = new Date(), od = faza === 'trwa' ? Math.max(0, Math.min(d.getHours() * 60 + d.getMinutes() + 12 - 80, 1439 - 160)) : 540, l = [];
    const mecz = (nr, a, b, wynik, inne, gra) => l.push(Object.assign({ id: 'p' + l.length, turniejId: 'przyklad', dzien: PC.uklad.dni(x)[0].dzien, godzina: PC.uklad.godzina(od + nr * 20), zespolA: a, zespolB: b, golA: gra ? wynik[0] : '', golB: gra ? wynik[1] : '' }, inne));
    const W = [[3, 1], [2, 2], [1, 0], [0, 2], [2, 1], [1, 3], [1, 1], [0, 0], [2, 0], [1, 2], [3, 2], [0, 1]];
    [[0, 1], [2, 3], [0, 2], [1, 3], [0, 3], [1, 2]].forEach((p, i) => [0, 4].forEach((g, n) => mecz(i, N[p[0] + g], N[p[1] + g], W[i * 2 + n], { grupa: g ? 'B' : 'A', faza: 'Grupa', boisko: String(n + 1) }, faza === 'po' || (faza === 'trwa' && i < 4))));
    const po = faza === 'po';
    mecz(6, po ? N[4] : '', po ? N[2] : '', [1, 2], { faza: 'O 3. miejsce', boisko: '2' }, po);
    mecz(7, po ? N[0] : '', po ? N[5] : '', [2, 1], { faza: 'Finał', boisko: '1' }, po);
    return { t: x, mecze: PC.uklad.sortuj(x, l), zespoly: N.map((n) => ({ nazwa: n, miasto: '' })) };
  }

  function stronaHTML(t, opcje) {
    const p = opcje && opcje.przyklad ? przyklad(t, opcje.przyklad) : null;
    if (p) return zloz(p.t, p.mecze, opcje, (d, db) => {
      const za = (n) => U().przesun(U().iso(U().dzis()), n), prof = db.profil || {};
      return Object.assign(d, { bloki: bloki(t).map((b) => b.typ === 'galeria' && !(b.zdjecia || []).length ? Object.assign({}, b, { zdjecia: ['/img/strona/murawa.jpg', '/img/strona/puchar.jpg'] }) : b),
        zespoly: p.zespoly, zgloszone: 8, linkZapisow: opcje.przyklad === 'przed' ? '#zapisy' : '',
        profil: Object.assign({}, prof, { telefon: prof.telefon || '500 000 000', email: prof.email || 'kontakt@turniej.pl', odRoku: prof.odRoku || '2020', edycje: prof.edycje || '12', zespolyLacznie: prof.zespolyLacznie || '240', zawodnicyLacznie: prof.zawodnicyLacznie || '2900' }),
        partnerzy: PC.widoki.partnerzy.wszyscy(t.id).length > 1 ? PC.widoki.partnerzy.wszyscy(t.id) : [{ nazwa: 'Partner główny', zakres: 'Sponsor główny' }, { nazwa: 'Hotel' }, { nazwa: 'Sklep sportowy' }, { nazwa: 'Gmina' }],
        inne: d.inne.length ? d.inne : [{ nazwa: 'Zimowy Puchar', dataOd: za(62), dataDo: za(62), rocznik: '2017', miejsce: 'Stadion miejski', link: '#zapisy' }, { nazwa: 'Wiosenny Puchar', dataOd: za(150), dataDo: za(151), rocznik: '2018', miejsce: 'Hala sportowa', link: '' }],
        wydarzenia: (opcje.przyklad === 'przed' ? [Object.assign(doListy(p.t, true, p.mecze, p.zespoly), { zgloszone: 8, link: '#zapisy', stan: 'otwarte' })] : []).concat(d.wydarzenia.filter((y) => !y.biezacy).length ? d.wydarzenia.filter((y) => !y.biezacy) : [
          { id: 'przyklad2', nazwa: 'Zimowy Puchar', dataOd: za(62), dataDo: za(62), miejsce: 'Stadion miejski', rocznik: '2017', kategoria: 'Dziewczęta', format: '7v7', limit: 16, zgloszone: 5, link: '#zapisy', stan: 'otwarte' },
          { id: 'przyklad3', nazwa: 'Puchar Burmistrza', dataOd: za(90), dataDo: za(90), miejsce: 'Boisko przy szkole', rocznik: '2015', kategoria: 'Chłopcy', format: '9v9', limit: 12, zgloszone: 12, link: '#zapisy', stan: 'komplet' },
          { id: 'przyklad4', nazwa: 'Wiosenny Puchar', dataOd: za(150), dataDo: za(151), miejsce: 'Hala sportowa', rocznik: '2018', kategoria: 'Chłopcy', format: '5v5', limit: 10, zgloszone: 0, link: '', stan: 'wkrotce' }
        ].map((y) => Object.assign(doListy(Object.assign({}, p.t, { stronaWynikow: {} }, y), false, [], []), y))) });
    }, p.zespoly);
    return zloz(t, mecze(t), opcje, (d) => d);
  }

  /* turniej na liście w zakładce „Zapisy” */
  function doListy(y, biezacy, lista, zesp) {
    const auto = autoTeksty(y, lista, zesp);
    const s = y.statusZapisow, link = y.linkRejestracji || (S().stan().ustawienia || {}).linkZapisow || '', hero = (ustawienia(y).bloki || []).find((b) => b.typ === 'hero') || {};
    return { id: y.id, zespoly: zesp || zespolyStrony(y), bloki: bloki(y).filter((b) => b.wl !== false && OPIS.indexOf(b.typ) !== -1).map((b) => b.tekst || !auto[b.typ] ? b : Object.assign({}, b, { tekst: auto[b.typ] })), biezacy: !!biezacy, nazwa: y.nazwa, dataOd: y.dataOd, dataDo: y.dataDo, miejsce: y.miejsce, rocznik: y.rocznik, kategoria: y.kategoria, format: y.format, limit: y.limit, foto: hero.foto || '', link: link,
      zgloszone: S().zespolyTurnieju(y.id).filter((z) => z.status !== 'Rezygnacja').length,
      stan: s === 'Brak wolnych miejsc' ? 'komplet' : s === 'Zamknięte' || s === 'Zakończony' ? 'zamkniete' : link || biezacy ? 'otwarte' : 'wkrotce' };
  }

  function zloz(t, lista, opcje, popraw, zesp) {
    const db = S().stan();
    const logo = ustawienia(t).logoStrony || (db.profil || {}).logo || '';
    return PC.strona.html(popraw({
      logo: PC.obrazy.logoMenu(logo, () => { const r = document.querySelector('#wy-podglad'); if (r) podglad(r.closest('.wy').parentNode, t); }) || (logo ? { src: logo } : null),
      turniej: t, profil: db.profil || {}, ust: ustawienia(t), bloki: bloki(t), auto: autoTeksty(t, lista, zesp), mecze: lista, tabele: tabele(lista), awans: (g) => awans(lista, g) || ustawienia(t).awans,
      mistrz: mistrzZ(lista), zwyciezca, rozegrany, grupowy, zespoly: zespolyStrony(t),
      komplet: t.statusZapisow === 'Brak wolnych miejsc', zgloszone: S().zespolyTurnieju(t.id).filter((z) => z.status !== 'Rezygnacja').length,
      inne: db.turnieje.filter((y) => y.id !== t.id && y.dataOd && y.dataOd >= U().iso(U().dzis()) && y.statusZapisow !== 'Odwołany').sort((a, b) => a.dataOd < b.dataOd ? -1 : 1).slice(0, 3)
        .map((y) => ({ nazwa: y.nazwa, dataOd: y.dataOd, dataDo: y.dataDo, miejsce: y.miejsce, rocznik: y.rocznik, link: ['Brak wolnych miejsc', 'Zamknięte', 'Zakończony'].indexOf(y.statusZapisow) !== -1 ? '' : y.linkRejestracji })),
      wydarzenia: db.turnieje.filter((y) => y.id !== t.id).concat(t).filter((y) => y.dataOd && y.dataOd >= U().iso(U().dzis()) && y.statusZapisow !== 'Odwołany').sort((a, b) => a.dataOd < b.dataOd ? -1 : a.dataOd > b.dataOd ? 1 : 0).map((y) => y.id === t.id ? doListy(y, true, lista, zesp) : doListy(y)),
      partnerzy: PC.widoki.partnerzy.wszyscy(t.id), linkZapisow: ['Brak wolnych miejsc', 'Zamknięte', 'Zakończony'].indexOf(t.statusZapisow) !== -1 ? '' : t.linkRejestracji || (db.ustawienia || {}).linkZapisow
    }, db), opcje);
  }

  const wTrakcie = (m) => m.koniec === 'nie' || m.koniec === 'wrocil';
  /* zwycięzca finału, a gdy finału nie ma: pierwsza drużyna z rozegranej do końca grupy GOLD */
  function mistrzZ(lista) {
    const f = lista.filter((m) => m.faza === 'Finał').pop();
    if (f) return wTrakcie(f) ? null : zwyciezca(f);
    const g = lista.filter((m) => m.faza === 'Grupa finałowa' && String(m.grupa).trim().toUpperCase() === 'GOLD');
    return g.length && g.every((m) => rozegrany(m) && !wTrakcie(m)) ? tabele(g)[0].wiersze[0].zespol : null;
  }

  function mistrz(t) {
    return mistrzZ(mecze(t)) || '';
  }

  /* strona jako jeden plik: zdjęcia, logotypy i krój w środku */
  function plikStrony(t, gotowe) {
    PC.obrazy.wstaw(stronaHTML(t)).then(gotowe).catch((e) => U().toast(e.message, 'blad'));
  }

  /* tabele jako tekst do posta */
  /* ---------- widok ---------- */

  function render(root) {
    const u = U();
    const t = turniej();
    if (!t) {
      root.innerHTML = u.bezTurnieju();
      return;
    }
    const ust = ustawienia(t);
    const lista = mecze(t);

    root.innerHTML = '<div class="filtry">' +
      '<span class="rozpychacz"></span>' +
      '<button class="btn" id="wy-otworz">Otwórz stronę</button>' +
      '<button class="btn btn--glowny" id="wy-pobierz">Pobierz stronę (HTML)</button></div>' +
      '<div class="wy"><div class="wy__lewa">' + (zakladka === 'strona'
        ? '<div class="karta wy__ai" id="wy-calosc">' + caloscHTML() + '</div>' +
          '<div class="karta"><div class="wy__ust">' +
          '<label>Kolor<input id="wy-kolor" type="color" value="' + u.esc(ust.kolor) + '"></label>' +
          '<div class="wy__logo"><span>Logo w menu</span><div>' + (ust.logoStrony ? '<img src="' + u.esc(ust.logoStrony) + '" alt="">' : '') +
          '<button class="btn btn--maly" id="wy-logo">' + (ust.logoStrony ? 'Zmień' : 'Wgraj inne') + '</button>' +
          (ust.logoStrony ? '<button class="btn btn--maly btn--cichy" id="wy-logo-usun">Usuń</button>' : '') + '</div></div>' +
          '</div><div id="wy-bloki"></div></div>'
        : '<div class="karta" id="wy-strzelcy" hidden></div><div class="karta"><div id="wy-mecze"></div></div>') +
      '</div><div class="wy__prawa"><div class="wy__ramka"><div class="wy__pasek"><span>Podgląd strony</span>' + (zakladka === 'strona' ? '<div class="wy__pokaz" id="wy-pokaz">' + pokazHTML(t) + '</div>' : '') +
      ['komputer', 'telefon'].map((k) => '<button data-wy-ekran="' + k + '" aria-pressed="' + (ekran === k) + '">' + (k === 'komputer' ? 'Komputer' : 'Telefon') + '</button>').join('') + '</div>' +
      '<div class="wy__ekran" id="wy-ekran"><iframe id="wy-podglad" title="Podgląd strony turnieju"></iframe></div></div></div></div>';

    const gdy = (id, fn) => { const el = root.querySelector(id); if (el) fn(el); };
    podepnijPokaz(root, t);
    root.querySelectorAll('[data-wy-ekran]').forEach((b) => {
      b.onclick = () => { ekran = b.getAttribute('data-wy-ekran'); root.querySelectorAll('[data-wy-ekran]').forEach((x) => x.setAttribute('aria-pressed', x === b)); dopasujEkran(root); };
    });
    if (zakladka === 'strona') { rysujBloki(root, t); podepnijCalosc(root, t); } else rysujMecze(root, t);
    podglad(root, t);
    dopasujEkran(root);
    if (window.ResizeObserver) new ResizeObserver(() => dopasujEkran(root)).observe(root.querySelector('#wy-ekran'));

    gdy('#wy-kolor', (el) => { el.oninput = () => { zapiszUstawienia(t, { kolor: el.value }); planujPodglad(root, t); }; });
    gdy('#wy-logo', (el) => { el.onclick = () => PC.obrazy.wybierz({ maks: 600, logo: true }, (a) => { zapiszUstawienia(t, { logoStrony: a[0] }); render(root); }); });
    gdy('#wy-logo-usun', (el) => { el.onclick = () => { zapiszUstawienia(t, { logoStrony: '' }); render(root); }; });
    root.querySelector('#wy-otworz').onclick = () => {
      const okno = window.open('', '_blank');
      plikStrony(t, (h) => { const url = URL.createObjectURL(new Blob([h], { type: 'text/html' })); if (okno) okno.location = url; });
    };
    root.querySelector('#wy-pobierz').onclick = () => plikStrony(t, (h) =>
      u.pobierz((u.klucz(t.nazwa || 'turniej').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'turniej') + '.html', h, 'text/html'));
  }

  /* ---------- teksty całej strony jednym poleceniem ---------- */

  function pusteDlaModelu(t) { return bloki(t).filter((b) => b.wl !== false && PISZE_MODEL.indexOf(b.typ) !== -1 && !String(b.tekst || '').trim()); }

  function caloscHTML() {
    const u = U();
    return '<div class="pomoc-ai__wiersz"><span class="pomoc-ai__znak">✦ Napisz stronę</span>' +
      '<input type="text" class="pomoc-ai__polecenie" id="wy-zyczenia" placeholder="co ma być na stronie, np. finały w niedzielę o 14, wstęp wolny, parking przy hali" value="' + u.esc(zyczenia) + '">' +
      '<button class="btn btn--maly btn--glowny" id="wy-napisz"' + (calosc.stan === 'pisze' ? ' disabled' : '') + '>' + (calosc.stan === 'pisze' ? 'Piszę…' : 'Napisz puste bloki') + '</button></div>' +
      (calosc.blad ? '<p class="profil__blad">' + u.esc(calosc.blad) + '</p>' : '') +
      (calosc.jev ? u.jevHTML(calosc.jev) : '');
  }

  function podepnijCalosc(root, t) {
    const box = root.querySelector('#wy-calosc');
    if (!box) return;
    box.querySelector('#wy-zyczenia').oninput = (e) => { zyczenia = e.target.value; };
    box.querySelector('#wy-napisz').onclick = () => {
      const puste = pusteDlaModelu(t);
      if (!puste.length) { U().toast('Wszystkie bloki mają już treść.'); return; }
      const odrysuj = () => { const b = document.querySelector('#wy-calosc'); if (b) { b.innerHTML = caloscHTML(); podepnijCalosc(root, t); } };
      calosc = { stan: 'pisze', blad: '' }; odrysuj();
      fetch('/api/strona', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        zyczenia: zyczenia, turniej: daneTurniejuAI(t), profil: profilAI(), mecze: daneBlokuAI(t, 'terminarz'),
        bloki: puste.map((b) => ({ id: b.id, rodzaj: BLOKI[b.typ].nazwa, rola: BLOKI[b.typ].rola, format: BLOKI[b.typ].format || '', tytul: b.tytul || '' })),
        napisane: bloki(t).filter((b) => b.tekst).map((b) => ({ rodzaj: (BLOKI[b.typ] || {}).nazwa, tytul: b.tytul, tekst: b.tekst })) }) })
        .then((r) => r.json())
        .then((r) => {
          if (!r.ok) throw new Error(r.blad || 'Model nie odpowiedział.');
          const l = bloki(t).map((b) => Object.assign({}, b));
          let ile = 0;
          const oceny = { wymagania: [], jev: { wyniki: [], uwaga: '' } };
          (r.bloki || []).forEach((n) => {
            const x = l.find((b) => b.id === n.id);
            if (!x || String(x.tekst || '').trim() || !n.tekst) return;
            x.tekst = n.tekst; if (!x.tytul && n.tytul) x.tytul = n.tytul; ile++;
            if (n.jev) { oceny.wymagania.push(BLOKI[x.typ].nazwa + ': zgodność faktów z danymi'); oceny.jev.wyniki.push(n.jev.wyniki[0]); oceny.jev.uwaga = n.jev.uwaga || oceny.jev.uwaga; }
          });
          zapiszBloki(t, l);
          calosc = { stan: '', blad: '', jev: oceny };
          U().toast(ile ? 'Napisane bloki: ' + ile + '. Przeczytaj je przed publikacją.' : 'Model nie miał z czego pisać. Dopisz w polu, co ma być na stronie.');
          if (document.querySelector('#wy-bloki')) { rysujBloki(root, t); planujPodglad(root, t); }
        })
        .catch((e) => { calosc = { stan: '', blad: e.message }; })
        .then(odrysuj);
    };
  }

  function profilAI() {
    const p = S().stan().profil || {}, w = PC.widoki.profil.oNas();
    ['skrot', 'strona', 'email', 'telefon', 'adres'].forEach((k) => { w[k] = p[k]; });
    return w;
  }

  /* ---------- układanie bloków ---------- */

  function daneTurniejuAI(t) {
    return { nazwa: t.nazwa, dataOd: t.dataOd, dataDo: t.dataDo, miejsce: t.miejsce, rocznik: t.rocznik, kategoria: t.kategoria,
      format: t.format, liczbaZespolow: S().zespolyTurnieju(t.id).filter((z) => z.status !== 'Rezygnacja').length || '' };
  }

  function daneBlokuAI(t, typ) {
    const lista = mecze(t);
    if (typ === 'zwyciezca') return { zwyciezca: mistrzZ(lista) || '' };
    if (typ === 'tabele') return { grupy: tabele(lista).map((g) => g.grupa), awansZGrupy: Math.max.apply(null, [0].concat(tabele(lista).filter((g) => !/ /.test(g.grupa)).map((g) => awans(lista, g.grupa)))) || ustawienia(t).awans };
    if (typ === 'terminarz' || typ === 'finaly') {
      const dni = Array.from(new Set(lista.map((m) => m.dzien).filter(Boolean)));
      const boiska = Array.from(new Set(lista.map((m) => m.boisko).filter(Boolean)));
      const godziny = lista.map((m) => m.godzina).filter(Boolean).sort();
      return { liczbaMeczow: lista.length, dni: dni, boiska: boiska, pierwszyMecz: godziny[0] || '', ostatniMecz: godziny[godziny.length - 1] || '' };
    }
    if (typ === 'tekst' || typ === 'opis') return { zgloszoneZespoly: S().zespolyTurnieju(t.id).filter((z) => z.status !== 'Rezygnacja').map((z) => z.klub || z.nazwa).filter(Boolean) };
    return {};
  }

  function blokiHTML(t) {
    const u = U(), lista = bloki(t);
    let h = '<div class="wb">';
    const dodaj = (k) => {
      const typy = Object.keys(BLOKI).filter((x) => x === 'tekst' || gdzie({ typ: x }) === k && !lista.some((b) => b.typ === x));
      return typy.length ? '<div class="wb__dodaj">' + typy.map((x) => '<button class="btn btn--maly" data-wb-dodaj="' + x + '" data-str="' + k + '">+ ' + u.esc(BLOKI[x].nazwa) + '</button>').join('') + '</div>' : '';
    };
    DZIALY.forEach((dz) => {
      const wDziale = lista.filter((b) => b.str === dz.k);
      h += '<div class="wb__dzial">' + (dz.id ? '<button data-wb-strona="' + dz.id + '">' + u.esc(dz.nazwa) + '</button>' : '<span>' + u.esc(dz.nazwa) + '</span>') + '</div>';
      wDziale.forEach((b, n) => { h += blokHTML(b, lista.indexOf(b), n, wDziale.length); });
      h += dodaj(dz.k);
    });
    function blokHTML(b, i, n, ile) {
      let h = '';
      const d = BLOKI[b.typ] || { nazwa: b.typ, rola: '' };
      const otwarty = otwartyBlok === b.id;
      const zajawka = b.tytul || (b.tekst ? String(b.tekst).split('\n')[0] : '') || d.tytul || '';
      h += '<div class="wb__blok' + (b.wl === false ? ' wb__blok--ukryty' : '') + (otwarty ? ' wb__blok--otwarty' : '') + '" data-wb="' + u.esc(b.id) + '">' +
        '<div class="wb__wiersz"><button class="wb__nazwa" data-wb-otworz="' + u.esc(b.id) + '"><strong>' + u.esc(d.nazwa) + '</strong>' +
        (zajawka && zajawka !== d.nazwa ? '<span>' + u.esc(zajawka.replace(/\*/g, '').slice(0, 60)) + '</span>' : '') + '</button>' +
        '<button class="wb__ik" data-wb-gora="' + i + '" title="Wyżej"' + (n ? '' : ' disabled') + '>↑</button>' +
        '<button class="wb__ik" data-wb-dol="' + i + '" title="Niżej"' + (n < ile - 1 ? '' : ' disabled') + '>↓</button>' +
        '<button class="wb__ik" data-wb-wl="' + i + '" title="' + (b.wl === false ? 'Pokaż na stronie' : 'Ukryj na stronie') + '">' + (b.wl === false ? '◌' : '●') + '</button>' +
        '<button class="wb__ik" data-wb-usun="' + i + '" title="Usuń blok">✕</button></div>';
      if (otwarty) {
        const foto = (adres, atr) => '<span class="wb__foto"><img src="' + u.esc(adres) + '" alt=""><button ' + atr + ' title="Usuń zdjęcie">✕</button></span>';
        h += '<div class="wb__edycja"><p class="male przygaszone">' + u.esc(d.rola) + '</p>';
        if (!d.bezTytulu) {
          h += '<label>' + (b.typ === 'hero' ? 'Hasło' : 'Tytuł') + '<input data-wb-pole="tytul" value="' + u.esc(b.tytul || '') + '" placeholder="' + u.esc(b.typ === 'hero' ? (t.nazwa || '') : (d.tytul || 'bez nagłówka')) + '"></label>';
        }
        h += '<label>' + (d.tekst ? 'Treść' : 'Dopisek') + '<textarea data-wb-pole="tekst" rows="' + (d.tekst ? 5 : 2) + '" placeholder="' + u.esc(d.format || '') + '">' + u.esc(b.tekst || autoTeksty(t)[b.typ] || '') + '</textarea></label>';
        if (d.guzik) h += '<div class="wb__para"><label>Przycisk<input data-wb-pole="przycisk" value="' + u.esc(b.przycisk || '') + '" placeholder="' + (b.typ === 'tekst' ? 'Zobacz' : 'Zgłoś drużynę') + '"></label>' +
          '<label>Link przycisku<input data-wb-pole="link" value="' + u.esc(b.link || '') + '" placeholder="' + u.esc(t.linkRejestracji || (S().stan().ustawienia || {}).linkZapisow || 'https://') + '"></label></div>';
        if (d.foto) h += '<div class="wb__zdjecia">' + (b.foto ? foto(b.foto, 'data-wb-foto-usun') : '') + '<button class="btn btn--maly" data-wb-foto>' + (b.foto ? 'Zmień zdjęcie' : '+ Zdjęcie') + '</button></div>';
        if (d.galeria) h += '<div class="wb__zdjecia">' + (b.zdjecia || []).map((z, n) => foto(z, 'data-wb-zdj="' + n + '"')).join('') + '<button class="btn btn--maly" data-wb-galeria>+ Zdjęcia</button></div>';
        if (b.typ === 'partnerzy') h += '<p class="male"><a href="#/partnerzy">Partnerzy i sponsorzy</a></p>';
        if (b.typ === 'kontakt' || b.typ === 'kontaktStart') h += '<p class="male"><a href="#/profil">Profil organizatora</a></p>';
        if (PISZE_MODEL.indexOf(b.typ) !== -1) h += '<div class="pomoc-ai" data-wb-ai="' + u.esc(b.id) + '">' + pomocBlokuHTML(b.id) + '</div>';
        h += '</div>';
      }
      return h + '</div>';
    }
    h += '</div>';
    return h;
  }

  function pomocBlokuHTML(id) {
    const u = U(), w = aiBloki[id] || {};
    let h = '<div class="pomoc-ai__wiersz"><span class="pomoc-ai__znak">✦ Powiedz AI</span>' +
      '<input type="text" class="pomoc-ai__polecenie" data-wb-polecenie placeholder="co rozbudować w tym bloku, np. dopisz plan niedzieli" value="' + u.esc(w.polecenie || '') + '">' +
      '<button class="btn btn--maly btn--glowny" data-wb-wyslij' + (w.stan === 'pisze' ? ' disabled' : '') + '>' + (w.stan === 'pisze' ? 'Piszę…' : 'Wyślij') + '</button></div>';
    if (w.stan === 'blad') h += '<p class="profil__blad">' + u.esc(w.blad) + '</p>';
    if (w.stan === 'gotowe') {
      h += '<div class="pomoc-ai__wynik">' + (w.tytul ? '<strong>' + u.esc(w.tytul) + '</strong>' : '') +
        '<div class="pomoc-ai__tekst">' + (u.esc(w.tekst).replace(/\n/g, '<br>') || '<span class="przygaszone">bez treści</span>') + '</div>' +
        (w.uwaga ? '<p class="male przygaszone">' + u.esc(w.uwaga) + '</p>' : '') + u.jevHTML(w) +
        '<div class="pomoc-ai__przyciski"><button class="btn btn--maly btn--glowny" data-wb-zastosuj>Zastosuj</button>' +
        '<button class="btn btn--maly" data-wb-odrzuc>Odrzuć</button></div></div>';
    }
    return h;
  }

  function rysujBloki(root, t) {
    const box = root.querySelector('#wy-bloki');
    if (!box) return;
    box.innerHTML = blokiHTML(t);
    const lista = () => bloki(t).map((b) => Object.assign({}, b));
    const zmien = (fn) => { const l = lista(); fn(l); zapiszBloki(t, l); rysujBloki(root, t); planujPodglad(root, t); };

    box.querySelectorAll('[data-wb-otworz]').forEach((b) => {
      b.onclick = () => { const id = b.getAttribute('data-wb-otworz'); otwartyBlok = otwartyBlok === id ? '' : id; rysujBloki(root, t); podglad(root, t, true); };
    });
    box.querySelectorAll('[data-wb-gora]').forEach((b) => { b.onclick = () => zmien((l) => { const i = +b.getAttribute('data-wb-gora'); l.splice(i - 1, 0, l.splice(i, 1)[0]); }); });
    box.querySelectorAll('[data-wb-dol]').forEach((b) => { b.onclick = () => zmien((l) => { const i = +b.getAttribute('data-wb-dol'); l.splice(i + 1, 0, l.splice(i, 1)[0]); }); });
    box.querySelectorAll('[data-wb-wl]').forEach((b) => { b.onclick = () => zmien((l) => { const x = l[+b.getAttribute('data-wb-wl')]; x.wl = x.wl === false; }); });
    box.querySelectorAll('[data-wb-usun]').forEach((b) => { b.onclick = () => zmien((l) => { l.splice(+b.getAttribute('data-wb-usun'), 1); }); });
    box.querySelectorAll('[data-wb-strona]').forEach((b) => { b.onclick = () => { const w = root.querySelector('#wy-podglad').contentWindow; if (w && w.pcIdz) w.pcIdz(b.getAttribute('data-wb-strona')); }; });
    box.querySelectorAll('[data-wb-dodaj]').forEach((b) => {
      b.onclick = () => {
        const typ = b.getAttribute('data-wb-dodaj'), id = BLOKI[typ].jeden ? typ : noweId();
        otwartyBlok = id;
        zmien((l) => { l.push({ id: id, typ: typ, wl: true, tytul: '', tekst: '', str: b.getAttribute('data-str') }); });
        podglad(root, t, true);
      };
    });

    const ed = box.querySelector('.wb__blok--otwarty');
    if (!ed) return;
    const id = ed.getAttribute('data-wb');
    ed.querySelectorAll('[data-wb-pole]').forEach((el) => {
      el.oninput = () => {
        const l = lista(), x = l.find((y) => y.id === id);
        if (!x) return;
        x[el.getAttribute('data-wb-pole')] = el.value;
        zapiszBloki(t, l);
        planujPodglad(root, t);
      };
      el.onfocus = () => zaznacz(root, id);
    });
    const wBloku = (fn) => zmien((l) => { const x = l.find((y) => y.id === id); if (x) fn(x); });
    const klik = (sel, fn) => ed.querySelectorAll(sel).forEach((el) => { el.onclick = () => fn(el); });
    klik('[data-wb-foto]', () => PC.obrazy.wybierz({ maks: 1800 }, (a) => wBloku((x) => { x.foto = a[0]; })));
    klik('[data-wb-foto-usun]', () => wBloku((x) => { x.foto = ''; }));
    klik('[data-wb-galeria]', () => PC.obrazy.wybierz({ maks: 1400, wiele: true }, (a) => wBloku((x) => { x.zdjecia = (x.zdjecia || []).concat(a); })));
    klik('[data-wb-zdj]', (el) => wBloku((x) => { x.zdjecia = x.zdjecia.filter((z, n) => n !== +el.getAttribute('data-wb-zdj')); }));
    const ai = ed.querySelector('[data-wb-ai]');
    if (ai) podepnijAI(root, t, ai, id);
  }

  function podepnijAI(root, t, el, id) {
    const wyslij = () => {
      const polecenie = el.querySelector('[data-wb-polecenie]').value.trim();
      if (!polecenie) return;
      const b = bloki(t).find((x) => x.id === id) || {};
      const d = BLOKI[b.typ] || {};
      aiBloki[id] = { stan: 'pisze', polecenie: polecenie };
      el.innerHTML = pomocBlokuHTML(id); podepnijAI(root, t, el, id);
      fetch('/api/blok', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        nazwa: d.nazwa, rola: d.rola + (d.format ? '. Format treści: ' + d.format : ''), tytul: b.tytul || d.tytul || '', tekst: b.tekst || '', polecenie: polecenie,
        turniej: daneTurniejuAI(t), profil: profilAI(),
        daneBloku: daneBlokuAI(t, b.typ) }) })
        .then((r) => r.json())
        .then((r) => { aiBloki[id] = r.ok ? Object.assign({ stan: 'gotowe', polecenie: polecenie }, r) : { stan: 'blad', polecenie: polecenie, blad: r.blad || 'Model nie odpowiedział.' }; })
        .catch((e) => { aiBloki[id] = { stan: 'blad', polecenie: polecenie, blad: e.message }; })
        .then(() => { const nowe = root.querySelector('[data-wb-ai="' + id + '"]'); if (nowe) { nowe.innerHTML = pomocBlokuHTML(id); podepnijAI(root, t, nowe, id); } });
    };
    el.querySelector('[data-wb-wyslij]').onclick = wyslij;
    el.querySelector('[data-wb-polecenie]').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); wyslij(); } };
    const za = el.querySelector('[data-wb-zastosuj]');
    if (za) za.onclick = () => {
      const w = aiBloki[id], l = bloki(t).map((b) => Object.assign({}, b)), x = l.find((y) => y.id === id);
      if (x) { if (w.tytul) x.tytul = w.tytul; x.tekst = w.tekst; }
      delete aiBloki[id];
      zapiszBloki(t, l); rysujBloki(root, t); planujPodglad(root, t);
    };
    const od = el.querySelector('[data-wb-odrzuc]');
    if (od) od.onclick = () => { delete aiBloki[id]; el.innerHTML = pomocBlokuHTML(id); podepnijAI(root, t, el, id); };
  }

  /* zaznacza blok w podglądzie i przewija do niego */
  function zaznacz(root, id, bezPrzewijania) {
    const ramka = root.querySelector('#wy-podglad');
    const doc = ramka && ramka.contentDocument;
    if (!doc) return;
    doc.querySelectorAll('.zazn').forEach((x) => x.classList.remove('zazn'));
    const el = id && doc.querySelector('[data-blok="' + id + '"]');
    const str = el && el.closest('[data-str]');
    if (str && !str.classList.contains('is-on') && ramka.contentWindow.pcIdz) ramka.contentWindow.pcIdz(str.id);
    if (el) { el.classList.add('zazn'); if (!bezPrzewijania) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
  }

  /* numery strzelców; więcej numerów niż bramek świeci na czerwono */
  const zaDuzo = (m, s) => rozegrany(m) && PC.zawodnicy.numery(m['strzelcy' + s]).length > +m['gol' + s];
  function strzelcyHTML(t, m, s) {
    const u = U(), k = 'strzelcy' + s, klub = m['zespol' + s] || '';
    return '<span class="wy__strz wy__strz--' + s.toLowerCase() + '"><input class="wy__nr' + (zaDuzo(m, s) ? ' wy__nr--zle' : '') + '" data-p="' + k + '" inputmode="decimal" autocomplete="off" value="' + u.esc(m[k] || '') + '" placeholder="nr strzelców" aria-label="Numery strzelców ' + u.esc(klub) + '">' +
      '<small>' + u.esc(PC.zawodnicy.opisStrzelcow(t.id, klub, m[k])) + '</small></span>';
  }
  let wszyscyStrzelcy = false;
  function rysujStrzelcow(root, t) {
    const box = root.querySelector('#wy-strzelcy');
    if (!box) return;
    const ile = PC.zawodnicy.strzelcy(t.id).length;
    box.hidden = !ile;
    box.innerHTML = '<div class="karta__naglowek"><h2>Klasyfikacja strzelców</h2>' + (ile > 5 ? '<button class="btn btn--maly" id="wy-wszyscy">' + (wszyscyStrzelcy ? 'Pierwsza piątka' : 'Wszyscy (' + ile + ')') + '</button>' : '') + '</div><ol class="zw__top">' + PC.zawodnicy.klasyfikacja(t.id, wszyscyStrzelcy ? 0 : 5) + '</ol>';
    const g = box.querySelector('#wy-wszyscy');
    if (g) g.onclick = () => { wszyscyStrzelcy = !wszyscyStrzelcy; rysujStrzelcow(root, t); };
  }
  /* po zmianie numeru, wyniku albo drużyny w finale */
  function odswiezStrzelcow(root, t, w) {
    const m = S().znajdz('mecze', w.getAttribute('data-mecz'));
    if (m) ['A', 'B'].forEach((s) => {
      const p = w.querySelector('[data-p="strzelcy' + s + '"]');
      p.classList.toggle('wy__nr--zle', zaDuzo(m, s));
      p.nextElementSibling.textContent = PC.zawodnicy.opisStrzelcow(t.id, m['zespol' + s], m['strzelcy' + s]);
    });
  }

  let widokMeczow = null;
  function rysujMecze(root, t) {
    const u = U();
    const box = root.querySelector('#wy-mecze');
    const lista = mecze(t);

    let html = '';
    if (!lista.length) {
html += '<div class="wy__pusto">' + (PC.widoki.harmonogram.wgraj(t, true) ? '<button class="btn btn--glowny" id="wy-wgraj">Wgraj mecze z harmonogramu</button>'
        : '<a class="btn btn--glowny" href="#/harmonogram">Ułóż harmonogram</a>') + '</div>';
    }
    const koniec = lista.filter((m) => zakonczony(t, m)), trwa = lista.filter((m) => koniec.indexOf(m) === -1);
    if (!widokMeczow || widokMeczow.t !== t.id) widokMeczow = { t: t.id, koniec: !trwa.length };
    if (lista.length) html += '<div class="wy__podzial">' + [[false, 'W trakcie', trwa], [true, 'Zakończone', koniec]].map((x) => '<button data-wy-koniec="' + (x[0] ? 1 : '') + '" aria-pressed="' + (widokMeczow.koniec === x[0]) + '">' + x[1] + ' <b>' + x[2].length + '</b></button>').join('') + '</div>';
    const widoczne = widokMeczow.koniec ? koniec : trwa, teraz = new Date(), dzis = u.iso(u.dzis()), minut = teraz.getHours() * 60 + teraz.getMinutes();
    const gra = (m) => dataMeczu(t, m) === dzis && PC.uklad.minuty(m.godzina || '') !== null && PC.uklad.minuty(m.godzina || '') <= minut;
    if (lista.length && !widoczne.length) html += '<div class="wy__pusto">' + (widokMeczow.koniec ? 'Żaden mecz nie jest jeszcze zakończony.' : 'Wszystkie mecze zakończone.') + '</div>';
    let dzien = null;
    widoczne.forEach((m) => {
      if ((m.dzien || '') !== dzien) {
        dzien = m.dzien || '';
        if (dzien) html += '<div class="wy__dzien">' + u.esc(dzien) + '</div>';
      }
      const fin = !grupowy(m);
      html += '<div class="wy__mecz' + (!widokMeczow.koniec && (wTrakcie(m) || gra(m)) ? ' wy__mecz--ok' : '') + '" data-mecz="' + m.id + '">' +
        '<span class="wy__kiedy">' + u.esc(m.godzina || '') + '<small>' + u.esc(m.boisko || '') + '</small></span>' +
        '<span class="wy__z wy__z--a">' + u.esc(m.zespolA || '?') + '</span>' +
        '<input class="wy__gol" data-p="golA" inputmode="numeric" maxlength="2" value="' + u.esc(m.golA ?? '') + '" aria-label="Gole ' + u.esc(m.zespolA || '') + '">' +
        '<span class="wy__dw">:</span>' +
        '<input class="wy__gol" data-p="golB" inputmode="numeric" maxlength="2" value="' + u.esc(m.golB ?? '') + '" aria-label="Gole ' + u.esc(m.zespolB || '') + '">' +
        '<span class="wy__z">' + u.esc(m.zespolB || '?') + '</span>' +
        strzelcyHTML(t, m, 'A') + strzelcyHTML(t, m, 'B') +
        '<span class="wy__meta">' +
        (fin
          ? '<span class="wy__karne">karne <input class="wy__gol wy__gol--maly" data-p="karneA" inputmode="numeric" maxlength="2" value="' + u.esc(m.karneA ?? '') + '" aria-label="Karne A">' +
            '<input class="wy__gol wy__gol--maly" data-p="karneB" inputmode="numeric" maxlength="2" value="' + u.esc(m.karneB ?? '') + '" aria-label="Karne B"></span>'
          : '') +
        '<button class="btn btn--maly' + (widokMeczow.koniec ? ' btn--cichy' : '') + '" data-wy-stan>' + (widokMeczow.koniec ? 'Przywróć' : 'Zakończ') + '</button></span>' +
        '</div>';
    });

    box.innerHTML = html;
    rysujStrzelcow(root, t);

    box.querySelectorAll('[data-mecz] [data-p]').forEach((el) => {
      const id = el.closest('[data-mecz]').getAttribute('data-mecz');
      const pole = el.getAttribute('data-p');
      el.addEventListener('input', () => {
        let v = el.value;
        if (/^strzelcy/.test(pole)) {
          v = v.replace(/[^\d,. ]/g, '');
          if (v !== el.value) el.value = v;
          S().aktualizujCicho('mecze', id, { [pole]: v });
          odswiezStrzelcow(root, t, el.closest('[data-mecz]'));
          rysujStrzelcow(root, t);
          return;
        }
        v = v.replace(/\D/g, '').slice(0, 2);
        if (v !== el.value) el.value = v;
        const byl = S().znajdz('mecze', id);
        S().aktualizujCicho('mecze', id, Object.assign({ [pole]: v }, byl && byl.koniec === undefined && !rozegrany(byl) ? { koniec: 'nie' } : {}));
        if (!widokMeczow.koniec) el.closest('[data-mecz]').classList.add('wy__mecz--ok');
        /* po skończonej grupie i po półfinale do finałów wchodzą nazwy drużyn */
        if (PC.uklad.rozstaw(t)) box.querySelectorAll('[data-mecz]').forEach((w) => {
          const x = S().znajdz('mecze', w.getAttribute('data-mecz')), n = w.querySelectorAll('.wy__z');
          if (x) { n[0].textContent = x.zespolA || '?'; n[1].textContent = x.zespolB || '?'; odswiezStrzelcow(root, t, w); }
        });
        odswiezStrzelcow(root, t, el.closest('[data-mecz]'));
        rysujStrzelcow(root, t);
        planujPodglad(root, t);
      });
      el.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const pola = Array.from(box.querySelectorAll('[data-mecz] input'));
        const nast = pola[pola.indexOf(el) + 1];
        if (nast) { nast.focus(); nast.select(); }
      });
      el.addEventListener('focus', () => el.select());
    });

    const wgraj = box.querySelector('#wy-wgraj');
    if (wgraj) wgraj.onclick = () => { PC.widoki.harmonogram.wgraj(t); U().toast('Mecze wgrane z harmonogramu.'); };

    box.querySelectorAll('[data-wy-koniec]').forEach((b) => { b.onclick = () => { widokMeczow.koniec = !!b.getAttribute('data-wy-koniec'); rysujMecze(root, t); }; });
    /* puste pole przy kończeniu to zero, bo mecz bez bramek nie wymaga wpisywania */
    box.querySelectorAll('[data-wy-stan]').forEach((b) => { b.onclick = () => {
      const id = b.closest('[data-mecz]').getAttribute('data-mecz'), m = S().znajdz('mecze', id), y = window.scrollY;
      S().aktualizujCicho('mecze', id, widokMeczow.koniec ? { koniec: 'wrocil' } : { koniec: true, golA: rozegrany(m) || +m.golA ? m.golA || 0 : 0, golB: rozegrany(m) || +m.golB ? m.golB || 0 : 0 });
      PC.uklad.rozstaw(t);
      rysujMecze(root, t); window.scrollTo(0, y); planujPodglad(root, t);
    }; });
  }

  /* Podgląd podmienia treść ramki bez przeładowania, więc nic nie miga i nie ucieka przewinięcie.
     Klik w sekcję otwiera jej blok po lewej. */
  function podglad(root, t, przewin) {
    const ramka = root.querySelector('#wy-podglad');
    if (!ramka) return;
    const h = stronaHTML(t, { podglad: true, przyklad: zakladka === 'strona' ? pokazT(t) : '', otwarty: zakladka === 'strona' ? otwartyBlok : '' });
    const doc = ramka.contentDocument;
    if (ramka.pcGotowa && doc && doc.body) {
      const n = new DOMParser().parseFromString(h, 'text/html');
      doc.head.querySelector('style').textContent = n.head.querySelector('style').textContent;
      doc.body.innerHTML = n.body.innerHTML;
      ['data-od', 'data-do'].forEach((k) => { if (n.body.hasAttribute(k)) doc.body.setAttribute(k, n.body.getAttribute(k)); else doc.body.removeAttribute(k); });
      if (ramka.contentWindow.pcStart) ramka.contentWindow.pcStart();
      if (zakladka === 'strona' && (przewin || otwartyBlok)) zaznacz(root, otwartyBlok, !przewin);
      return;
    }
    ramka.onload = () => {
      ramka.pcGotowa = true;
      const d = ramka.contentDocument;
      d.addEventListener('click', (e) => {
        const a = e.target.closest('a');
        if (a) {
          e.preventDefault();
          const cel = (a.getAttribute('href') || '').charAt(0) === '#' && d.getElementById(a.getAttribute('href').slice(1));
          if (cel) { ramka.contentWindow.pcIdz(a.getAttribute('href')); return; }
        }
        const b = e.target.closest('[data-blok]');
        if (!b || zakladka !== 'strona' || e.target.closest('button,select,summary,nav') || otwartyBlok === b.getAttribute('data-blok')) return;
        otwartyBlok = b.getAttribute('data-blok');
        rysujBloki(root, t);
        zaznacz(root, otwartyBlok, true);
        const w = root.querySelector('.wb__blok--otwarty');
        if (w) w.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      });
      if (zakladka === 'strona' && otwartyBlok) zaznacz(root, otwartyBlok);
      if (zakladka === 'wyniki' && ramka.contentWindow.pcIdz) ramka.contentWindow.pcIdz('wyniki');
    };
    ramka.srcdoc = h;
  }

  /* Ramka ma szerokość prawdziwego ekranu i skaluje się do kolumny. */
  function dopasujEkran(root) {
    const box = root.querySelector('#wy-ekran'), ramka = root.querySelector('#wy-podglad');
    if (!box || !ramka || !box.clientWidth) return;
    const szer = ekran === 'telefon' ? 390 : 1280, skala = Math.min(1, box.clientWidth / szer);
    ramka.style.width = szer + 'px';
    ramka.style.height = Math.round(box.clientHeight / skala) + 'px';
    ramka.style.transform = 'scale(' + skala + ')';
    ramka.style.marginLeft = Math.max(0, (box.clientWidth - szer * skala) / 2) + 'px';
  }

  function pokazHTML(t) {
    const p = pokazT(t), g = (k, n, akt) => '<button data-wy-pokaz="' + k + '" aria-pressed="' + akt + '">' + n + '</button>';
    return g('', 'Moje dane', !p) + g('przed', 'Przykład', !!p) + (p ? '<i></i>' + g('przed', 'Przed', p === 'przed') + g('trwa', 'W trakcie', p === 'trwa') + g('po', 'Po', p === 'po') : '');
  }
  function podepnijPokaz(root, t) {
    const el = root.querySelector('#wy-pokaz');
    if (el) el.querySelectorAll('[data-wy-pokaz]').forEach((b) => { b.onclick = () => { pokaz = b.getAttribute('data-wy-pokaz'); el.innerHTML = pokazHTML(t); podepnijPokaz(root, t); podglad(root, t); }; });
  }

  function planujPodglad(root, t) {
    clearTimeout(odswiezacz);
    odswiezacz = setTimeout(() => podglad(root, t), 150);
  }

  const widok = (k) => (root) => { zakladka = k; render(root); };

  PC.widoki.strona = { tytul: 'Strona internetowa', podtytul: 'Układasz stronę turnieju po lewej, po prawej widać ją gotową', render: widok('strona') };

  return {
    tytul: 'Wyniki turnieju',
    podtytul: 'Wpisujesz wyniki, tabele i strona liczą się same',
    render: widok('wyniki'), stronaHTML, tabele, mistrz, rozegrany, gotowaStrona, grupowy, zwyciezca, autoTeksty
  };
})();
