/* Wyciąg danych do pytania do bohatera (pytanie_ai.py). Wchodzą tylko pola wymienione niżej:
   bez osób, telefonów, maili, adresów, numerów kont, danych do faktur i uwag. Nowa zakładka panelu dochodzi do ZAKLADKI. */

window.PC = window.PC || {};

PC.nadzisDane = (function () {
  const SZCZEGOLY = 4;       // tyle turniejów idzie z zespołami i meczami, reszta jedną linią
  const linia = (...x) => x.filter((y) => y !== '' && y !== null && y !== undefined).join(' | ');
  const pole = (n, v) => (v === '' || v === null || v === undefined ? '' : n + ': ' + String(v).replace(/\s+/g, ' ').trim());

  function zespol(z) {
    const p = PC.widoki.platnosci, stan = p.stanWplaty(z), pelna = Number(PC.store.stan().ustawienia.wpisowe || 0), w = Number(z.wplacono || 0);
    const wplata = stan === 'oplacony' ? 'opłacone w całości' : (stan === 'brak' ? 'nic nie wpłacono' : 'wpłacono ' + w + ' zł') + (pelna > w ? ', brakuje ' + (pelna - w) + ' zł' : '');
    return linia('- ' + (z.klub || 'bez nazwy'), pole('status', z.status), 'wpisowe: ' + wplata, pole('data wpłaty', z.dataWplaty), pole('nocleg', z.nocleg), pole('udział', z.przyjazd),
      pole('zawodników', z.liczbaZawodnikow), pole('sztab', z.liczbaSztabu), z.kierowca ? 'kierowca' : '',
      'deklaracja początkowa: ' + (z.deklaracjaPoczatkowa ? 'jest' : 'brak'), 'deklaracja końcowa: ' + (z.deklaracjaKoncowa ? 'jest' : 'brak'));
  }

  function szczegoly(t, l) {
    const s = PC.store, wy = PC.widoki.wyniki, u = PC.util;
    const zesp = s.zespolyTurnieju(t.id);
    if (zesp.length) l.push('Zespoły (' + zesp.length + '):', ...zesp.map(zespol));
    const mecze = PC.uklad.sortuj(t, s.stan().mecze.filter((m) => m.turniejId === t.id && (m.godzina || wy.rozegrany(m)))), dni = PC.uklad.dni(t);
    if (mecze.length) {
      l.push('Mecze (dzień, godzina, boisko, faza lub grupa, drużyny, wynik):', ...mecze.map((m) => {
        const d = dni.find((x) => u.klucz(x.dzien) === u.klucz(m.dzien || ''));
        return linia('- ' + [d && d.data, m.dzien, m.godzina].filter(Boolean).join(' '), pole('boisko', m.boisko), m.faza && m.faza !== 'Grupa' ? m.faza : pole('grupa', m.grupa),
          (m.zespolA || '?') + ' - ' + (m.zespolB || '?'), wy.rozegrany(m) ? 'wynik ' + m.golA + ':' + m.golB + (m.karneA !== undefined && m.karneA !== '' && m.karneB !== undefined && m.karneB !== '' && m.karneA !== null && m.karneB !== null ? ', karne ' + m.karneA + ':' + m.karneB : '') : 'bez wyniku');
      }));
      if (mecze.some(wy.rozegrany)) wy.tabele(mecze).forEach((g) => l.push('Tabela, grupa ' + g.grupa + ': ' + g.wiersze.map((w, i) => (i + 1) + '. ' + w.zespol + ' ' + w.pkt + ' pkt, ' + w.m + ' m., bramki ' + w.zd + ':' + w.st).join('; ')));
    }
    s.stan().partnerzy.forEach((p) => (Array.isArray(p.swiadczenia) ? p.swiadczenia : []).forEach((x) => {
      if (x.turniejId === t.id && x.tytul) l.push(linia('- Świadczenie partnera ' + p.nazwa, x.tytul, x.strona === 'partner' ? 'robi partner' : 'robimy my', pole('stan', x.stan), pole('termin', x.termin)));
    }));
  }

  /* ---------- zakładki ----------
     Każda dopisuje do `l` to, co widać na jej ekranie. Pusta nic nie dopisuje i trafia na listę zakładek bez wpisów. */

  const kwota = (n) => (Math.round(Number(n || 0) * 100) / 100) + ' zł';
  const jest = (v) => v !== null && v !== undefined && v !== '';
  const tak = (x) => (x ? 'tak' : 'nie');
  const turniej = (id) => (PC.store.znajdz('turnieje', id) || {}).nazwa || '';

  const ZAKLADKI = {
    'Profil organizatora': (l) => {
      const p = PC.store.stan().profil || {}, d = PC.widoki.profil.dorobek(p), k = PC.widoki.profil.kompletnosc(p), n = l.length;
      [['nazwa', 'nazwa'], ['skrot', 'marka'], ['forma', 'forma prawna'], ['nip', 'NIP'], ['regon', 'REGON'], ['krs', 'KRS'], ['miejscowosc', 'miejscowość'], ['gmina', 'gmina'], ['powiat', 'powiat'],
        ['wojewodztwo', 'województwo'], ['strona', 'strona'], ['facebook', 'Facebook'], ['instagram', 'Instagram'], ['tiktok', 'TikTok'], ['linkedin', 'LinkedIn'], ['youtube', 'YouTube'], ['opis', 'opis'],
        ['partnerzy', 'dotychczasowi partnerzy'], ['patronaty', 'dotychczasowe patronaty'], ['doswiadczenie', 'historia działań']].forEach((x) => { const v = pole(x[1], p[x[0]]); if (v) l.push('- ' + v.slice(0, 1500)); });
      if (l.length === n) return;
      l.push('- ' + linia('dorobek łącznie', pole('od roku', d.odRoku), pole('edycje', d.edycje), pole('zespoły', d.zespolyLacznie), pole('zawodnicy', d.zawodnicyLacznie)));
      if (k.brak.length) l.push('- nieuzupełnione pola: ' + k.brak.join(', '));
    },
    'Konkursy i dotacje': (l) => {
      const db = PC.store.stan();
      db.nabory.filter((n) => n.link || n.nazwa).forEach((n) => { const c = (n.link && PC.nabor.stan(n.link).czesci) || {};
        l.push(linia('- ' + (c.nazwa || n.nazwa || n.link), pole('organizator', c.organizator || n.organizator), pole('koniec naboru', c.data || n.termin), pole('kwota', c.kwota || n.kwota), pole('status', n.status || db.konkursyStatusy[n.link]))); });
      PC.widoki.konkursy.lista().slice(0, 40).forEach((n) => l.push(linia('- ' + n.tytul, pole('organizator', n.kto), pole('start', n.start), pole('koniec naboru', n.termin), pole('kwota', n.kwota), pole('status', n.status))));
    },
    Noclegi: (l, t) => {
      const u = PC.store.stan().ustawienia, ob = {}, g = PC.widoki.noclegi.gotowe(t);
      PC.store.zespolyTurnieju(t.id).filter((z) => z.status !== 'Rezygnacja' && z.nocleg && z.nocleg !== 'Do ustalenia' && z.nocleg !== 'Bez noclegu').forEach((z) => { (ob[z.nocleg] = ob[z.nocleg] || []).push(z); });
      Object.keys(ob).forEach((o) => { const pula = (u.pulaPokoi || {})[o] || {}, pokoje = ((t.noclegi || {}).pokoje || []).filter((p) => p.obiekt === o);
        l.push(linia('- ' + o, 'zespołów: ' + ob[o].length, 'osób: ' + ob[o].reduce((a, z) => a + Number(z.liczbaZawodnikow || 0) + Number(z.liczbaSztabu || 0) + (z.kierowca ? 1 : 0), 0),
          pole('pokoje w puli', Object.keys(pula).filter((m) => pula[m]).map((m) => pula[m] + ' x ' + m + '-os.').join(', ')), pokoje.length ? 'przydzielonych pokoi: ' + pokoje.length : '')); });
      if (l.length && PC.dni.nocuje(t)) l.push('- zespoły z pełnym przydziałem pokoi: ' + g.jest + ' z ' + g.z);
    },
    'Partnerzy i sponsorzy': (l, t) => PC.widoki.partnerzy.wszyscy(t.id).forEach((p) => l.push(linia('- ' + p.nazwa, pole('kategoria', p.typ), pole('zakres', p.zakres),
      pole('świadczenia', (Array.isArray(p.swiadczenia) ? p.swiadczenia : []).filter((x) => x.tytul && (!x.turniejId || x.turniejId === t.id)).map((x) => x.tytul + ' (' + [x.strona === 'partner' ? 'robi partner' : 'robimy my', x.stan, x.termin].filter(Boolean).join(', ') + ')').join('; '))))),
    'Płatności': (l, t) => {
      const w = PC.widoki.platnosci, z = PC.store.zespolyTurnieju(t.id).filter((x) => x.status !== 'Rezygnacja'), ile = (s) => z.filter((x) => w.stanWplaty(x) === s).length;
      if (!z.length) return;
      l.push('- opłacone w całości: ' + ile('oplacony') + ', bez wpłaty: ' + ile('brak') + ', część wpłacona: ' + (z.length - ile('oplacony') - ile('brak')) + ', razem wpłacono: ' + kwota(z.reduce((a, x) => a + Number(x.wplacono || 0), 0)));
    },
    Regulamin: (l, t) => PC.widoki.regulamin.sekcje(t).forEach((x, i) => l.push('§ ' + (i + 1) + '. ' + x.tytul + ': ' + String(x.tekst || '').replace(/\s*\n\s*/g, '; ').slice(0, 1200))),
    Mailing: (l, t) => PC.store.stan().kroki.filter((k) => k.turniejId === t.id).map((k) => ({ k: k, m: PC.maile.mail(k), d: PC.maile.dataKroku(t, k) })).filter((x) => x.m).sort((a, b) => String(a.d).localeCompare(String(b.d)))
      .forEach((x) => l.push(linia('- ' + x.m.nazwa, pole('do', x.k.typ), pole('dzień', x.d), pole('godzina', x.k.pora), x.k.wyslano ? 'wysłany ' + (x.k.dataWyslania || '') : 'niewysłany', x.k.auto ? 'wyśle się sam' : ''))),
    'Social media': (l, t) => PC.store.stan().komunikacja.filter((x) => x.turniejId === t.id).map((x) => ({ x: x, d: PC.komunikacja.data(x, t) })).sort((a, b) => (a.d + a.x.godz).localeCompare(b.d + b.x.godz))
      .forEach((y) => l.push(linia('- ' + y.x.tytul, [y.d, y.x.godz].filter(Boolean).join(' '), pole('gdzie', PC.komunikacja.nazwyKanalow(y.x)), y.x.zrobione ? 'opublikowany' : 'nieopublikowany'))),
    'Budżet': (l, t) => {
      const db = PC.store.stan(), b = PC.widoki.budzet, e = b.edycja(t), poz = (p, r) => linia('  - ' + p.nazwa, pole('cena', p.cena), pole('ilość', p.ilosc), 'razem ' + kwota(r));
      if (e.przychod || e.koszty || e.sklepRazem) {
        l.push('- ten turniej: przychód ' + kwota(e.przychod) + ', koszty ' + kwota(e.koszty) + ', wynik ' + kwota(e.ebit) + ', sklep ' + kwota(e.sklepRazem) + ', do zebrania od zespołów ' + kwota(e.naleznosc));
        e.dzialy.forEach((d) => d.grupy.filter((g) => g.razem).forEach((g) => { l.push('- koszty ' + (d.staly ? 'stałe' : 'zmienne') + ', ' + g.nazwa + ': ' + kwota(g.razem) + (g.umowy ? ' (w tym umowy zlecenia ' + kwota(g.umowy) + ')' : ''));
          g.pozycje.filter((p) => p.nazwa).forEach((p) => l.push(poz(p, jest(p.rzecz) ? p.rzecz : e.kosztAuto(p)))); }));
        e.pozostale.filter((p) => p.nazwa).forEach((p) => l.push(poz(p, e.wartosc(p)).replace('  - ', '- przychód: ')));
      }
      const sez = b.sezonT(t);
      db.cykl.filter((x) => x.nazwa && jest(x.kwota) && (x.sezon || sez) === sez).forEach((x) => l.push(linia('- cały sezon, ' + b.nazwaSezonu(sez), x.grupa || x.typ, x.nazwa, kwota(x.kwota), x.status)));
    },
    'Umowy i faktury': (l, t) => {
      const z = PC.store.stan().zlecenia.filter((x) => x.turniejId === t.id);
      z.forEach((x) => l.push(linia('- umowa zlecenie nr ' + x.numer, pole('przedmiot', x.przedmiot), pole('od', x.dataOd), pole('do', x.dataDo), 'kwota brutto ' + kwota(x.kwota))));
      if (z.length) l.push('- umów razem: ' + z.length + ', na kwotę ' + kwota(z.reduce((a, x) => a + Number(x.kwota || 0), 0)));
    },
    Magazyn: (l) => {
      const s = PC.store, db = s.stan(), mag = db.magazyn.filter((p) => p.nazwa).slice(0, 200), braki = {};
      s.pozycjeDoZamowienia().forEach((p) => { braki[p.id] = p.brakuje; });
      /* zero na liście startowej znaczy tyle samo co brak wpisu, więc bohater nie mówi wtedy „masz zero” */
      if (mag.length && !mag.some((p) => Number(p.stan) > 0)) l.push('Nikt nie wpisał jeszcze żadnej ilości. Pozycje na liście:');
      l.push(...mag.map((p) => linia('- ' + p.nazwa, Number(p.stan) > 0 ? 'jest ' + p.stan + ' ' + (p.jednostka || '') : 'jest 0 albo ilość jeszcze niewpisana', s.potrzeba(p) ? 'potrzeba ' + s.potrzeba(p) : '', braki[p.id] ? 'brakuje ' + braki[p.id] : '')));
      db.zamowienia.filter((x) => String(x.nazwa || '').trim()).slice(0, 100).forEach((x) => l.push(linia('- zamówienie: ' + x.nazwa, pole('ilość', x.ilosc), pole('status', x.status), pole('na kiedy', x.terminNa), jest(x.koszt) ? 'koszt ' + kwota(x.koszt) : '', pole('turniej', turniej(x.turniejId)))));
    },
    Organizer: (l, t) => {
      if (!PC.store.zespolyTurnieju(t.id).length && !PC.store.stan().mecze.some((m) => m.turniejId === t.id)) return;
      const dni = PC.uklad.dni(t);
      PC.widoki.organizer.stan(t).lista.forEach((s) => s.kolumny.filter((k) => k.d.length).forEach((k) => l.push(linia('- ' + s.tytul, dni[s.dzien] && dni[s.dzien].dzien, k.godz, k.nazwa, k.miejsce, k.d.join(', ')))));
    },
    Nagrody: (l, t) => {
      const n = PC.store.stan().nagrody[t.id], g = PC.widoki.nagrody.gotowe(t.id), nazwa = (x) => (x && typeof x === 'object' ? x.klub || x.zespol || '' : x || '');
      if (!n || !g.jest) return;
      [1, 2, 3].forEach((m) => { if (nazwa((n.miejsca || {})[m])) l.push('- miejsce ' + m + ': ' + nazwa(n.miejsca[m])); });
      l.push('- wpisane miejsca i wyróżnienia: ' + g.jest + ' z ' + g.z);
    },
    Dyplomy: (l, t) => {
      const d = PC.store.stan().dyplomy.filter((x) => x.turniejId === t.id);
      if (d.length) l.push(linia('- dyplomów: ' + d.length, pole('zespoły bez wpisanego zawodnika', d.filter((x) => !String(x.imie || '').trim()).map((x) => x.klub).join(', '))));
    },
    Usprawnienia: (l) => PC.store.stan().usprawnienia.filter((x) => String(x.problem || '').trim()).forEach((x) => l.push(linia('- ' + pole('problem', x.problem), pole('co usprawnić', PC.widoki.usprawnienia.zmiana(x)), 'zrobione: ' + tak(x.zrobione), pole('turniej', turniej(x.turniejId)))))
  };

  /* Faktury leżą w Fakturowni, więc panel pyta o nie tylko wtedy, gdy pytanie ich dotyczy. Bez nazw kontrahentów. */
  function faktury(pytanie) {
    if (!/faktur|proform|rachun|invoice|rechnung|factur|fattur/i.test(pytanie)) return Promise.resolve('');
    const z = PC.widoki.faktury.zapytaj, wiersz = (k) => (f) => linia('- ' + k + ' ' + f.numer, pole('data', f.data), pole('termin', f.termin), f.brutto + ' ' + (f.waluta || 'PLN') + ' brutto', f.status === 'paid' ? 'zapłacona' : 'niezapłacona');
    return z('').then((s) => (!s.podpiete ? '\n\nFAKTURY: Fakturownia nie jest podpięta, podpina się ją w Ustawieniach.'
      : Promise.all([z('?lista=1&okres=this_year'), z('?lista=1&okres=this_year&koszty=1')]).then((w) => '\n\nFAKTURY Z TEGO ROKU (zakładka Umowy i faktury):\n' +
        (w[0].faktury.map(wiersz('sprzedaż')).concat(w[1].faktury.map(wiersz('koszt'))).join('\n') || 'nie ma żadnej') + (w[0].wiecej || w[1].wiecej ? '\nTo nie wszystkie, reszta jest w zakładce.' : ''))))
      .catch(() => '\n\nFAKTURY: Fakturownia teraz nie odpowiada.');
  }

  /* Zabezpieczenie na dane wpisane w opisach: adresy e-mail, numery kont i telefonów, PESEL. */
  const bezKontaktow = (x) => x.replace(/[^\s@|;,:]+@[^\s@|;,]+\.[a-z]{2,}/gi, '(e-mail)').replace(/(?:PL\s?)?\b\d{2}(?:[ -]?\d{4}){6}\b/g, '(numer konta)')
    .replace(/(^|[^\d\w./-])(?:\+\d{2}[ -]?)?\d{3}[ -]\d{3}[ -]\d{3}(?!\d)/g, '$1(telefon)').replace(/((?:tel|kom|telefon)[a-z.]*:?\s*)(?:\+\d{2}[ -]?)?\d{9}(?!\d)/gi, '$1(telefon)').replace(/(PESEL:?\s*)\d{11}/gi, '$1(PESEL)');

  function fakty() {
    const s = PC.store, db = s.stan(), u = PC.util, l = [], wybrany = db.aktywnyTurniejId;
    const chrono = s.turniejeChrono(), doDni = (t) => u.doDni(t.dataDo || t.dataOd);
    /* z pełnymi danymi: wybrany, najbliższe i ostatnio rozegrany */
    const pelne = chrono.filter((t) => t.id === wybrany).concat(chrono.filter((t) => t.dataOd && doDni(t) >= 0), chrono.filter((t) => t.dataOd && doDni(t) < 0).reverse())
      .filter((t, i, a) => a.indexOf(t) === i).slice(0, SZCZEGOLY);
    const sprawy = PC.nadzis.punkty();
    if (sprawy.length) l.push('SPRAWY NA DZIŚ I NAJBLIŻSZE DNI:', ...sprawy.map((p) => linia('- ' + p.co, p.ile ? p.ile + ' ' + p.czego : '', p.nazwa, pole('termin', p.termin))));
    if (Number(db.ustawienia.wpisowe) > 0) l.push('Wpisowe za zespół: ' + db.ustawienia.wpisowe + ' zł');
    const oTurnieju = (t) => {
      const zg = s.zespolyTurnieju(t.id).filter((z) => z.status !== 'Rezygnacja').length;
      l.push('', linia('TURNIEJ' + (t.id === wybrany ? ' (WYBRANY)' : '') + ': ' + (t.nazwa || 'bez nazwy'), pole('od', t.dataOd), pole('do', t.dataDo), pole('miejsce', t.miejsce), pole('rocznik', t.rocznik),
        pole('kategoria', t.kategoria), pole('format', t.format), pole('edycja', t.edycjaNr), pole('limit zespołów', t.limit), 'zgłoszonych bez rezygnacji: ' + zg, pole('zapisy', t.statusZapisow), pole('termin wpisowego', t.terminWpisowego)));
      if (pelne.indexOf(t) !== -1) szczegoly(t, l);
    };
    /* najpierw wybrany turniej i zakładki, na końcu pozostałe turnieje: gdy danych jest za dużo, odpada to, co najdalsze */
    const glowny = pelne[0];
    if (glowny) oTurnieju(glowny);
    const przyp = s.zadaniaOtwarte().filter((z) => z.tytul && z.zrodlo === 'przypomnienie');
    if (przyp.length) l.push('', 'PRZYPOMNIENIA (id, treść, kiedy):', ...przyp.map((z) => linia('- ' + z.id, z.tytul, z.termin, z.godzina)));
    const zad = s.zadaniaOtwarte().filter((z) => z.tytul && z.zrodlo !== 'przypomnienie' && (!z.turniejId || pelne.some((t) => t.id === z.turniejId))).slice(0, 120);
    if (zad.length) l.push('', 'ZADANIA DO ZROBIENIA:', ...zad.map((z) => linia('- ' + z.tytul, pole('termin', z.termin), pole('turniej', turniej(z.turniejId)))));
    const puste = [];
    Object.keys(ZAKLADKI).forEach((n) => {
      const w = [], bez = ZAKLADKI[n].length > 1;
      try { if (!bez || glowny) ZAKLADKI[n](w, glowny); } catch (e) { console.warn('Pytanie do bohatera, zakładka ' + n, e); return; }
      if (w.length) l.push('', 'ZAKŁADKA ' + n + (bez ? ' (turniej: ' + (glowny.nazwa || 'bez nazwy') + ')' : '') + ':', ...w); else puste.push(n);
    });
    if (!chrono.length) puste.push('Turnieje', 'Zapisy', 'Harmonogram');
    if (puste.length) l.push('', 'ZAKŁADKI, W KTÓRYCH NIC JESZCZE NIE WPISANO: ' + puste.join(', '));
    pelne.slice(1).concat(chrono.filter((t) => pelne.indexOf(t) === -1)).forEach(oTurnieju);
    return bezKontaktow(l.join('\n'));
  }

  /* wszystko, co idzie do modelu razem z pytaniem */
  const naPytanie = (pytanie) => faktury(pytanie).then((f) => fakty() + bezKontaktow(f));

  return { fakty, naPytanie };
})();
