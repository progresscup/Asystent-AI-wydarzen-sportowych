/* Widok: Harmonogram - z drużyn, boisk i godzin powstaje gotowy terminarz.
   Po lewej ustawienia, po prawej terminarz na żywo. Dopiero „Zapisz harmonogram” wpisuje mecze do turnieju;
   biorą je stamtąd kartki sędziowskie, strona, wyniki i magazyn. Zapisane mecze poprawia się w tabeli.
   Dokument to biała kartka A4 (js/a4.js): grupy, plan ramowy dnia, tabela godzina x boisko, ważne.
   Układanie: js/uklad-meczow.js, formuły: js/formuly.js. Ustawienia siedzą w turnieju, w polu `harmonogram`:
   `formula` to wybór, `formulaZ` formuła zapisanego harmonogramu (z `boiskaZ`, `meczZ`, `przerwaZ`), `reczne` pola czasu wpisane ręcznie,
   `zasady` ustawienia odczytane z `zasadyTekst`, `koszyki` kolejność drużyn w koszykach, `losowanie` {drużyna: grupa},
   `rozdziel` {woj, miasto, klub} parametry losowania, `miejsca` {drużyna: {klucz, miejscowosc, woj, opcje, reczne}} z /api/miejscowosci. */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.harmonogram = (function () {
  const U = () => PC.util;
  const S = () => PC.store;
  const K = () => PC.uklad;

  let szkic = false;        /* true: po prawej propozycja z ustawień, false: mecze zapisane w turnieju */
  let dlaTurnieju = '';
  let slajdy = true;        /* zapisany harmonogram: strony dokumentu albo mecze do poprawki */

  const mecze = (t) => K().sortuj(t, S().stan().mecze.filter((m) => m.turniejId === t.id));

  /* ---------- ustawienia ---------- */

  /* Podział na grupy, finały, zmiany i odpoczynek dobiera panel. zapisany: ustawienia, z którymi powstał zapisany harmonogram. */
  function plan(t, zapisany) {
    const h = t.harmonogram || {}, moje = {}, l = S().stan().mecze.filter((m) => m.turniejId === t.id);
    if (zapisany === undefined) zapisany = l.some((m) => m.godzina);
    const reczne = zapisany ? {} : wlasne(h);
    ['program', 'godziny'].concat(zapisany ? ['boiska', 'mecz', 'przerwa', 'odpoczynek', 'zmiany', 'zmianaDo', 'zmianaOd', 'finaly', 'oMiejsca'] : []).forEach((k) => { if (h[k] !== undefined) moje[k] = h[k]; });
    if (zapisany) ['boiska', 'mecz', 'przerwa'].forEach((k) => { if (h[k + 'Z']) moje[k] = h[k + 'Z']; });
    Object.assign(moje, reczne);
    const dniGry = K().dni(t).length;
    /* formuła wybrana przez organizatora albo pierwsza z tych, które dadzą się zagrać przy tej liczbie drużyn */
    const kto = zapisany ? { nazwy: nazwy(t), poza: [], wolne: 0 } : sklad(t), ileDruzyn = kto.nazwy.length;
    let f = PC.formuly.wez(zapisany ? h.formulaZ : h.formula);
    let dop = f;
    if (!zapisany) {
      const l = PC.formuly.dopasuj(ileDruzyn, warunki(t));
      dop = f && l.find((x) => x.rodzaj === f.rodzaj) || l[0] || null;
      f = dop && PC.formuly.wez(dop.id);
    }
    const p = Object.assign(f ? { boiska: dop.boiska, mecz: dop.mecz, przerwa: dop.przerwa } : {}, f ? {} : { boiska: 3, mecz: parseInt(t.format, 10) >= 9 ? 26 : 18, przerwa: 2 }, { zmianaDo: '13:30', zmianaOd: '14:20', program: {}, finaly: '', oMiejsca: true, godziny: [], grupy: {} }, moje);
    if (p.odpoczynek === undefined) p.odpoczynek = p.mecz + 2 * p.przerwa;      /* jeden wolny termin między meczami drużyny */
    p.nazwy = kto.nazwy; p.poza = kto.poza; p.wolne = kto.wolne;
    const g = K().grupy(l).filter((x) => x.nazwa), wGrupach = g.reduce((w, x) => w.concat(x.druzyny), []);
    if (g.length && (zapisany || (wGrupach.length === p.nazwy.length && p.nazwy.every((n) => wGrupach.indexOf(n) !== -1)))) {      /* grupy z wgranego albo zapisanego terminarza */
      g.forEach((x, i) => x.druzyny.forEach((n) => { p.grupy[n] = K().LITERY[i]; }));
      p.ile = g.length;
    }
    p.przyklad = p.nazwy.length - p.wolne < 4 && p.wolne > 0;      /* prawie nikt się jeszcze nie zapisał */
    p.formula = f ? f.id : '';
    const wielkosc = f ? PC.formuly.rozmiary(f, p.nazwy.length) : null;
    if (f) p.ile = Object.keys(wielkosc).length;
    p.ile = Math.max(1, Math.min(p.ile || K().ileGrup(p.nazwy.length, dniGry), Math.max(1, Math.floor(p.nazwy.length / 2)), K().LITERY.length));
    p.tury = !zapisany && dniGry > 1 && p.ile === 4;      /* tury można włączyć albo wyłączyć */
    if (p.zmiany === undefined) p.zmiany = zapisany ? dniGry > 1 && p.ile === 4 && p.nazwy.length >= 24 : p.tury && (h.tury === undefined ? p.nazwy.length >= (f ? 20 : 24) : h.tury);
    p.turyReczne = p.tury && h.tury === true;
    const pojemnosc = wielkosc || K().LITERY.slice(0, p.ile).reduce((w, x, i) => { w[x] = Math.floor(p.nazwy.length / p.ile) + (i < p.nazwy.length % p.ile ? 1 : 0); return w; }, {});
    p.druzyny = K().przydzial(p.nazwy, p.ile, p.grupy, zapisany ? null : pojemnosc);
    if (!zapisany) {
      /* bez własnych koszyków zostają grupy z wgranego terminarza, a gdy ich nie ma, kolejność zapisów */
      const wGrupie = {}, lit = K().LITERY.slice(0, p.ile);
      p.nazwy.forEach((n) => { (wGrupie[p.druzyny[n]] = wGrupie[p.druzyny[n]] || []).push(n); });
      p.uklad = [];
      for (let m = 0; p.uklad.length < p.nazwy.length; m++) lit.forEach((g) => { if ((wGrupie[g] || [])[m]) p.uklad.push(wGrupie[g][m]); });
      p.koszyki = koszyki(p, h, pojemnosc);
      p.druzyny = zKoszykow(p, h.losowanie || {});
    }
    p.dni = godzinyDni(t);
    if (p.ile < 2) p.zmiany = false;
    if (f) { p.finaly = PC.formuly.fazy(f, wielkosc).length ? 'formula' : 'brak'; return p; }
    const mozna = K().finalyMozliwe(p.nazwy.length, p.ile);
    if (mozna.indexOf(p.finaly) === -1) p.finaly = dniGry > 1 && mozna.indexOf('mistrz') !== -1 ? 'mistrz' : mozna.indexOf('polfinaly') !== -1 ? 'polfinaly' : mozna[mozna.length - 1];
    return p;
  }

  /* boiska i czas wpisane ręcznie; we wcześniejszych danych stały bez formuły, więc też są ręczne */
  function wlasne(h) {
    const w = {};
    ['boiska', 'mecz', 'przerwa'].forEach((k) => { if (h[k] !== undefined && (h.reczne ? h.reczne[k] : !h.formula)) w[k] = h[k]; });
    return w;
  }
  const godzinyDni = (t) => { const h = t.harmonogram || {}, d = K().dni(t); return d.map((x, i) => Object.assign(d.length > 1 ? { od: '08:10', do: i < d.length - 1 ? '20:00' : '18:00' } : { od: '09:00', do: '18:00' }, x, (h.godziny || [])[i] || {})); };
  const warunki = (t) => { const h = t.harmonogram || {}; return { dni: godzinyDni(t), format: t.format, boiska: wlasne(h).boiska || 0, zasady: h.zasady || {} }; };

  /* ---------- koszyki ----------
     W koszyku są po dwie drużyny z każdej grupy tury, więc przy czterech grupach osiem, a przy turach po dwie grupy cztery.
     Ostatni koszyk bierze to, co zostało.
     Zwraca [{tura, grupy, koszyki: [{grupy, druzyny}]}]. */
  const poKolei = (tury) => { const w = []; for (let m = 0; tury.some((t) => t.koszyki[m]); m++) tury.forEach((t) => { if (t.koszyki[m]) w.push(t.koszyki[m]); }); return w; };
  function koszyki(p, h, pojemnosc) {
    const lit = K().LITERY.slice(0, p.ile), pol = Math.ceil(p.ile / 2);
    const tury = (p.zmiany ? [lit.slice(0, pol), lit.slice(pol)] : [lit]).map((g, i) => ({ tura: p.zmiany ? ['Tura poranna', 'Tura popołudniowa'][i] : '', grupy: g, koszyki: [] }));
    tury.forEach((t) => { for (let m = 0; ; m += 2) { const g = t.grupy.filter((x) => pojemnosc[x] > m).concat(t.grupy.filter((x) => pojemnosc[x] > m + 1)); if (!g.length) break; t.koszyki.push({ grupy: g, druzyny: [] }); } });
    /* kolejność drużyn idzie koszykami: pierwsze koszyki obu tur, potem drugie, więc przeżywa włączenie i wyłączenie tur */
    const wszystkie = poKolei(tury), kolej = (Array.isArray(h.koszyki) ? h.koszyki : p.uklad).filter((n) => p.nazwy.indexOf(n) !== -1);
    p.nazwy.forEach((n) => { if (kolej.indexOf(n) === -1) kolej.push(n); });
    let i = 0;
    wszystkie.forEach((k) => { k.druzyny = kolej.slice(i, i += k.grupy.length); });
    return tury;
  }
  /* wylosowane grupy; koszyk bez ważnego losowania rozchodzi się po kolei */
  function zKoszykow(p, losowanie) {
    const w = {};
    p.koszyki.forEach((t) => t.koszyki.forEach((k) => {
      const l = k.druzyny.map((n) => losowanie[n]), wazne = l.slice().sort().join() === k.grupy.slice().sort().join();
      k.druzyny.forEach((n, i) => { w[n] = wazne ? l[i] : k.grupy[i]; });
    }));
    return w;
  }
  /* Losowanie w koszykach. `cechy`: [{waga, z: {drużyna: wartość}}], ta sama wartość ma trafić do różnych grup.
     Z wielu losowań poprawianych zamianami w koszyku wygrywa to, w którym najmniej takich par jest w jednej grupie. */
  function kosztLosowania(w, cechy) {
    const ile = {};
    let k = 0;
    cechy.forEach((c, i) => Object.keys(c.z).forEach((n) => { if (!c.z[n] || !w[n]) return; const x = i + '|' + w[n] + '|' + c.z[n]; k += (ile[x] = (ile[x] || 0) + 1) > 1 ? (ile[x] - 1) * c.waga : 0; }));
    return k;
  }
  function losuj(p, cechy) {
    const kosze = p.koszyki.reduce((a, t) => a.concat(t.koszyki), []);
    const tasuj = (l) => { const g = l.slice(); for (let i = g.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)), y = g[i]; g[i] = g[j]; g[j] = y; } return g; };
    const raz = () => { const w = {}; kosze.forEach((k) => { const g = tasuj(k.grupy); k.druzyny.forEach((n, i) => { w[n] = g[i]; }); }); return w; };
    if (!cechy || !cechy.length) return raz();
    let naj = null, min = Infinity;
    for (let proba = 0; proba < 24 && min; proba++) {
      const w = raz();
      let k = kosztLosowania(w, cechy), lepiej = true;
      while (lepiej && k) {
        lepiej = false;
        kosze.forEach((kosz) => { const l = tasuj(kosz.druzyny); l.forEach((a, i) => l.slice(i + 1).forEach((b) => {
          if (w[a] === w[b]) return;
          const x = w[a]; w[a] = w[b]; w[b] = x;
          const q = kosztLosowania(w, cechy);
          if (q < k) { k = q; lepiej = true; } else { w[b] = w[a]; w[a] = x; }
        })); });
      }
      if (k < min) { min = k; naj = w; }
    }
    return naj;
  }

  /* ---------- skąd są kluby ---------- */

  const WOJ = ['dolnośląskie', 'kujawsko-pomorskie', 'lubelskie', 'lubuskie', 'łódzkie', 'małopolskie', 'mazowieckie', 'opolskie', 'podkarpackie', 'podlaskie', 'pomorskie', 'śląskie', 'świętokrzyskie', 'warmińsko-mazurskie', 'wielkopolskie', 'zachodniopomorskie'];
  /* co geokoder ma do przeczytania: miejscowość z zapisów, a bez niej nazwa klubu i miasto z danych do faktury */
  function doUstalenia(t, p) {
    const u = U(), z = {};
    S().zespolyTurnieju(t.id).forEach((x) => { z[u.klucz(x.klub || x.nazwa)] = x; });
    return p.przyklad ? [] : p.nazwy.map((n) => {
      const x = z[u.klucz(n)] || {}, f = /\d{2}-\d{3}\s+([^,;\n\d]+)/.exec(x.daneFaktury || ''), o = { nazwa: n, klub: n, miejscowosc: String(x.miejscowosc || x.miasto || '').trim(), zapas: f ? f[1].replace(/\s+(NIP|REGON|KRS|tel)\b.*$/i, '').trim() : '' };
      o.klucz = [n, o.miejscowosc, o.zapas].join('|');
      return o;
    });
  }
  const miejsce = (t, o) => { const m = ((t.harmonogram || {}).miejsca || {})[o.nazwa]; return m && m.klucz === o.klucz ? m : null; };
  /* „Orlik I” i „Orlik 2” to jeden klub: bez numeru, rocznika i koloru na końcu */
  const klubBez = (n) => { let k = U().klucz(n), x; do { x = k; k = k.replace(/[\s\-/(]+(i{1,3}|iv|v|\d+|[a-d]|bial[iay]|czarn[iay]|czerwon[iay]|niebies[ck][iay]|zielon[iay]|zolt[iay]|girls|boys|dziewczeta|chlopcy)\)?$/, ''); } while (k !== x); return k; };

  let szukamMiejsc = '';
  function ustalMiejsca(t, p) {
    const brak = doUstalenia(t, p).filter((o) => !miejsce(t, o));
    if (!brak.length) return Promise.resolve(true);
    return fetch('/api/miejscowosci', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ zespoly: brak.map((o) => ({ klub: o.klub, miejscowosc: o.miejscowosc, zapas: o.zapas })) }) })
      .then((r) => r.json()).then((d) => {
        if (!d.ok) throw new Error(d.blad);
        const x = S().znajdz('turnieje', t.id), m = Object.assign({}, (x.harmonogram || {}).miejsca);
        let blad = false;
        d.miejsca.forEach((w, i) => { if (w.blad) blad = true; else m[brak[i].nazwa] = { klucz: brak[i].klucz, miejscowosc: w.miejscowosc, woj: w.woj, opcje: w.opcje }; });
        S().aktualizujCicho('turnieje', t.id, { harmonogram: Object.assign({}, x.harmonogram, { miejsca: m }) });
        return !blad;
      });
  }
  function cechyLosowania(t, p) {
    const r = (t.harmonogram || {}).rozdziel || {}, w = [], l = doUstalenia(t, p), z = (f) => l.reduce((a, o) => { a[o.nazwa] = f(o, miejsce(t, o) || {}); return a; }, {});
    if (r.klub) w.push({ waga: 100, z: z((o) => klubBez(o.nazwa)) });
    if (r.miasto) w.push({ waga: 10, z: z((o, m) => m.miejscowosc ? U().klucz(m.miejscowosc) + '|' + m.woj : '') });
    if (r.woj) w.push({ waga: 1, woj: true, z: z((o, m) => m.woj) });
    return w;
  }
  const kolejnosc = (p) => poKolei(p.koszyki).reduce((w, k) => w.concat(k.druzyny), []);

  /* Gdy mecze nie mieszczą się w godzinach, panel rezygnuje ze zmian, potem dopuszcza mecze po sobie, a na końcu z meczów o dalsze miejsca. */
  function uloz(p) {
    const bez = p.zmiany && !p.turyReczne;      /* tur włączonych przez organizatora panel nie wyłącza */
    const proby = [{}].concat(bez ? [{ zmiany: false }] : [], [{ odpoczynek: p.przerwa }], bez ? [{ zmiany: false, odpoczynek: p.przerwa }] : [], p.ile > 1 && !p.formula ? [{ zmiany: !bez && p.zmiany, oMiejsca: false }, { zmiany: !bez && p.zmiany, oMiejsca: false, odpoczynek: p.przerwa }] : []);
    let naj = null;
    for (const x of proby) {
      const q = Object.assign({}, p, x), w = K().uloz(q);
      if (!naj || w.zostalo < naj.w.zostalo) naj = { w: w, q: q };
      if (!w.zostalo) break;
    }
    ['odpoczynek', 'zmiany', 'oMiejsca'].forEach((k) => { p[k] = naj.q[k]; });
    return naj.w;
  }

  /* ustawienia ułożonego harmonogramu zostają przy turnieju, potrzebuje ich dokument */
  const zUkladem = (t, p) => Object.assign({}, t.harmonogram, { odpoczynek: p.odpoczynek, zmiany: p.zmiany, zmianaDo: p.zmianaDo, zmianaOd: p.zmianaOd, finaly: p.finaly, oMiejsca: p.oMiejsca, formulaZ: p.formula || '', boiskaZ: p.boiska, meczZ: p.mecz, przerwaZ: p.przerwa });
  function zapiszMecze(t, p, lista) {
    S().zmien((db) => {
      db.mecze = db.mecze.filter((m) => m.turniejId !== t.id).concat(lista.map((m) => Object.assign({ id: U().uid('mec'), turniejId: t.id }, m)));
      const x = db.turnieje.find((y) => y.id === t.id);
      if (x) x.harmonogram = zUkladem(x, p);
    });
  }

  function nazwy(t) {
    let l = S().zespolyTurnieju(t.id).filter((z) => z.status !== 'Rezygnacja').map((z) => String(z.klub || '').trim());
    if (!l.some(Boolean)) l = K().druzyny(S().stan().mecze.filter((m) => m.turniejId === t.id));
    return Array.from(new Set(l.filter(Boolean)));
  }

  /* O liczbie drużyn w układzie decyduje limit zespołów z turnieju. Brakujące miejsca dostają nazwy „Drużyna 21”,
     a gdy zapisanych jest więcej, wchodzą najpierw potwierdzone, potem pozostałe według kolejności zapisów. */
  function sklad(t) {
    const l = nazwy(t), lim = Math.min(64, Math.round(Number(t.limit) || 0));
    if (lim < 4) return { nazwy: l, poza: [], wolne: 0 };
    if (l.length <= lim) return { nazwy: l.concat(Array.from({ length: lim - l.length }, (_, i) => 'Drużyna ' + (l.length + i + 1))), poza: [], wolne: lim - l.length };
    const pewne = new Set(S().zespolyTurnieju(t.id).filter((z) => z.status === 'Potwierdzony').map((z) => String(z.klub || '').trim()));
    const kolej = l.filter((n) => pewne.has(n)).concat(l.filter((n) => !pewne.has(n))), wchodza = new Set(kolej.slice(0, lim));
    return { nazwy: l.filter((n) => wchodza.has(n)), poza: l.filter((n) => !wchodza.has(n)), wolne: 0 };
  }

  /* Wybrana formuła dopasowana do liczby drużyn, z boiskami i czasem z harmonogramu. */
  function formula(t, p) {
    const f = p.formula && PC.formuly.wez(p.formula), x = f && PC.formuly.dopasuj(p.nazwy.length, warunki(t)).find((y) => y.rodzaj === f.rodzaj);
    return x ? Object.assign({}, x, { boiska: p.boiska, mecz: p.mecz, przerwa: p.przerwa }) : null;
  }

  function ustaw(t, zmiany) {
    S().aktualizujCicho('turnieje', t.id, { harmonogram: Object.assign({}, t.harmonogram, zmiany) });
    szkic = true;
  }

  /* ---------- plan ramowy ----------
     Godziny gry z ułożonych meczów. Tekst poprawiony kiedyś ręcznie siedzi w `harmonogram.program`. */

  function planRamowy(t, lista, pl) {
    const u = U(), p = pl || plan(t), dni = p.dni, ost = dni.length - 1, w = [];
    const dnia = (d) => lista.filter((m) => u.klucz(m.dzien) === u.klucz(d.dzien) && K().minuty(m.godzina) !== null);
    const start = (l, d) => l.length ? l.map((m) => m.godzina).sort()[0] : d.od;
    const koniec = (d) => { const l = dnia(d); return K().godzina(Math.ceil(((l.length ? Math.max.apply(null, l.map((m) => K().minuty(m.godzina))) + p.mecz : K().minuty(d.do)) + 10) / 10) * 10); };
    const lit = K().LITERY.slice(0, p.ile), pol = Math.ceil(p.ile / 2), i2 = (l) => l.length > 1 ? 'grupy ' + l.slice(0, -1).join(', ') + ' i ' + l[l.length - 1] : 'grupa ' + l[0];
    const przed = dni[0].data ? u.przesun(dni[0].data, -1) : '';
    const jedza = PC.widoki.organizer.posilki(t, lista, p), zakres = (a, b) => (K().godzina(a) + ' - ' + K().godzina(b)).replace(/\b0(\d:)/g, '$1'), posilek = (i) => jedza.filter((x) => x.dzien === i).map((x) => zakres(x.od, x.do) + ' ' + x.tytul);
    if (ost > 0) w.push({ id: 'przed', tytul: 'Dzień przed turniejem' + (przed ? ', ' + u.fmtData(przed) : ''), tekst:
      'Dla drużyn, które przyjeżdżają dzień wcześniej.\nod 16:30 Przyjazd drużyn\n17:00 - 20:00 Gry sparingowe albo trening' + posilek(-1).map((x) => '\n' + x + ' integracyjna').join('') });
    dni.forEach((d, i) => {
      const l = dnia(d), linie = [];
      if (ost > 0) {      /* od godziny przed pierwszym meczem do wyjścia drużyny, która gra najpóźniej */
        const g = l.map((m) => K().minuty(m.godzina)), pierwszy = g.length ? Math.min.apply(null, g) : K().minuty(d.od), pierwsze = {};
        l.forEach((m) => [m.zespolA, m.zespolB].forEach((n) => { pierwsze[n] = Math.min(pierwsze[n] || 1440, K().minuty(m.godzina)); }));
        const od = Math.max(360, Math.min(420, Math.floor((pierwszy - 60) / 10) * 10)), koniecSn = Math.max.apply(null, [pierwszy].concat(Object.keys(pierwsze).map((n) => pierwsze[n])));
        linie.push(zakres(od, Math.max(od + 60, Math.min(570, Math.floor((koniecSn - 40) / 10) * 10))) + ' Śniadanie' + (i ? '' : ' dla drużyn, które nocują'));
      }
      if (!i && p.zmiany) {
        const a = lit.slice(0, pol), b = lit.slice(pol), z = (g) => l.filter((m) => g.indexOf(m.grupa) !== -1);
        linie.push(start(z(a), d) + ' Start rozgrywek: ' + i2(a), p.zmianaDo + ' Oficjalne otwarcie turnieju',
          (z(b).length ? start(z(b), d) : p.zmianaOd) + ' Start rozgrywek: ' + i2(b));
      } else linie.push(start(l, d) + (i ? ' Dzień ' + ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][i] + ' rozgrywek' : ' Start rozgrywek'));
      linie.push.apply(linie, posilek(i));
      if (i === ost) linie.push(koniec(d) + ' Ceremonia wręczenia nagród');
      linie.sort((a, b) => K().minuty(a.match(/\d{1,2}:\d{2}/)[0]) - K().minuty(b.match(/\d{1,2}:\d{2}/)[0]));
      w.push({ id: 'd' + i, tytul: [d.dzien, d.data ? u.fmtData(d.data) : ''].filter(Boolean).join(', ') + (ost > 0 ? ' - dzień ' + (i + 1) : ''), tekst: linie.join('\n') });
    });
    w.push({ id: 'wazne', tytul: 'Ważne', tekst: 'Dokumenty do zabrania: aktualne legitymacje szkolne, czyli podstemplowane w tym roku, albo dowody osobiste lub paszporty.\n' +
      'Dokumenty do wysłania: oświadczenia uczestników. Bez wypełnionej zgody zawodnik nie zagra w turnieju.\nDieta: daj znać, jeśli ktoś z zawodników jest wegetarianinem albo ma specjalną dietę.' });
    return w.map((x) => { const moj = p.program[x.id]; return Object.assign({ zDanych: moj === undefined || moj === null }, x, { tekst: moj === undefined || moj === null ? x.tekst.replace(/^0(\d:)/gm, '$1') : moj }); });
  }

  /* tabela dnia: godzina w wierszu, boiska w kolumnach; null, gdy meczów nie da się tak ułożyć */
  function siatka(l) {
    const boiska = Array.from(new Set(l.map((m) => m.boisko || ''))).sort((a, b) => a.localeCompare(b, 'pl', { numeric: true })), pola = {};
    if (boiska.length > 6 || boiska.indexOf('') !== -1) return null;
    for (const m of l) { const k = m.godzina + '|' + m.boisko; if (!m.godzina || pola[k]) return null; pola[k] = m; }
    return { boiska: boiska, wiersze: Array.from(new Set(l.map((m) => m.godzina))).map((g) => ({ godz: g, m: boiska.map((b) => pola[g + '|' + b] || null) })) };
  }

  /* „Grupa A, 1. miejsce” to w tabeli 1A, tak jak w harmonogramach z wiosny */
  const krotko = (n) => String(n || '?').replace(/^Grupa (\S{1,2}), (\d+)\. miejsce$/, '$2$1').replace(/^((?:GOLD|SILVER|BRONZE|GRUPA) [ABI]+), (\d+)\. miejsce$/, '$2. $1').replace(/^Zwycięzca: /, 'Zw. ').replace(/^Przegrany: /, 'Prz. ');
  const RZYMSKIE = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  function napisMeczu(m) {
    if (!m) return '';
    const para = krotko(m.zespolA) + ' - ' + krotko(m.zespolB);
    if (!m.faza || m.faza === 'Grupa') return para;
    if (m.faza === 'Grupa finałowa') return (/^(GOLD|SILVER|BRONZE|FAIR|GRUPA)/.test(m.grupa || '') ? m.grupa + ': ' : '') + para;
    return (/^O \d/.test(m.faza) ? 'Mecz ' + m.faza.charAt(0).toLowerCase() + m.faza.slice(1) : m.faza) + ' [' + para + ']';
  }

  /* ---------- dokument do podglądu i PDF ----------
     Biała kartka A4: grupy, plan ramowy, mecze każdego dnia z rozpiskami z Organizera, ważne, partnerzy i kontakt. */

  function dokument(t, lista, pl) {
    const u = U(), a = PC.a4.nowy(t, 'Harmonogram'), tab = K().grupy(lista), p = pl || plan(t), ramy = planRamowy(t, lista, p), daty = K().dni(t), szare = PC.a4.SZARY;
    for (let i = 0; i < tab.length; i += 4) {
      const cz = tab.slice(i, i + 4), ile = Math.max.apply(null, cz.map((g) => g.druzyny.length));
      if (ile) a.tabela(i ? '' : cz[0].nazwa ? 'Grupy' : 'Drużyny', cz.map(() => 1), cz.map((g) => g.nazwa ? K().nazwaGrupy(g.nazwa) : 'Drużyny'), Array.from({ length: ile }, (_, k) => cz.map((g) => ({ s: g.druzyny[k] || '' }))));
    }
    ramy.filter((x) => x.id !== 'wazne' && x.tekst.trim()).forEach((x) => a.sekcja(x.tytul || 'Plan dnia', { tekst: x.tekst, o: { program: true } }));

    const dni = [];
    lista.forEach((m) => { let d = dni.find((x) => x.n === (m.dzien || '')); if (!d) dni.push(d = { n: m.dzien || '', l: [] }); d.l.push(m); });
    dni.forEach((d) => {
      const nr = daty.findIndex((x) => u.klucz(x.dzien) === u.klucz(d.n)), ostatni = d === dni[dni.length - 1];
      const litery = K().LITERY.slice(0, p.ile), pol = litery.slice(0, Math.ceil(p.ile / 2)), grupowe = d.l.filter((m) => !m.faza || m.faza === 'Grupa'), dalsze = d.l.filter((m) => m.faza && m.faza !== 'Grupa');
      const opis = (l) => (l.length > 1 ? 'grupy ' : 'grupa ') + l.join(' i ');
      const czesci = (p.zmiany && nr === 0 ? [[opis(pol), grupowe.filter((m) => pol.indexOf(m.grupa) !== -1)], [opis(litery.filter((g) => pol.indexOf(g) === -1)), grupowe.filter((m) => pol.indexOf(m.grupa) === -1)]] : [[dalsze.length ? 'faza grupowa' : '', grupowe]])
        .concat([[grupowe.length || p.finaly !== 'brak' ? 'faza finałowa' : '', dalsze]]).filter((x) => x[1].length);
      const cer = ostatni && nr !== -1 ? /^(\d{1,2}:\d{2})\s*[-–]?\s*(Ceremonia.*)$/im.exec((ramy.find((x) => x.id === 'd' + nr) || { tekst: '' }).tekst) : null;
      czesci.forEach((x, i) => {
        const tytul = ['Mecze', d.n, x[0]].filter(Boolean).join(' - '), s = siatka(x[1]), koniec = (n) => cer && i === czesci.length - 1 ? [[{ s: cer[1] }, { s: cer[2], span: n }]] : [];
        const gr = x[1] === dalsze ? [] : Array.from(new Set(x[1].map((m) => m.grupa || ''))).filter(Boolean).sort(), tlo = (jest) => jest ? szare : '';
        if (s) a.tabela(tytul, [0.55].concat(s.boiska.map(() => Math.max(1, 3 / s.boiska.length))), ['Godzina'].concat(s.boiska.map((b) => /^\d+$/.test(b) ? 'Boisko ' + b : b)), s.wiersze.map((w, k) => [{ s: w.godz }].concat(
          w.m.map((m) => ({ s: napisMeczu(m) + (m && gr.length > 2 ? ' (' + m.grupa + ')' : ''), tlo: tlo(gr.length === 2 ? !!m && m.grupa === gr[0] : k % 2 === 1) })))).concat(koniec(s.boiska.length)), { legenda: gr.length === 2 ? gr.map(K().nazwaGrupy) : [] });
        else a.tabela(tytul, [0.7, 0.8, 3, 1.4], ['Godzina', 'Boisko', 'Mecz', 'Faza'], x[1].map((m, k) => [m.godzina || '', m.boisko || '', krotko(m.zespolA) + ' - ' + krotko(m.zespolB), !m.faza || m.faza === 'Grupa' ? (m.grupa ? K().nazwaGrupy(m.grupa) : '') : m.faza === 'Grupa finałowa' ? m.grupa : m.faza].map((y) => ({ s: y, tlo: tlo(k % 2 === 1) }))).concat(koniec(3)));
      });
      if (t.organizer && nr !== -1) PC.widoki.organizer.doHarmonogramu(t, nr).forEach((r) => {
        for (let i = 0; i < r.kolumny.length; i += 6) { const kol = r.kolumny.slice(i, i + 6);
          a.tabela(i ? '' : r.tytul, kol.map(() => 1), kol.map((k) => k.glowa), Array.from({ length: Math.max.apply(null, kol.map((k) => k.d.length).concat(1)) }, (_, j) => kol.map((k) => ({ s: k.d[j] || '' })))); }
      });
    });
    const wazne = ramy.find((x) => x.id === 'wazne');
    if (wazne.tekst.trim()) a.sekcja(wazne.tytul, { tekst: wazne.tekst, o: { wazne: true } });
    if (a.st.wyniki) a.sekcja('Wyniki na żywo', a.st.wyniki);
    const kon = [a.st.p.osoba || a.st.p.nazwa, a.st.p.telefon, a.st.p.email].filter(Boolean).join(', ');
    if (kon) a.sekcja('Kontakt', kon);
    return a.gotowe();
  }

  /* ---------- widok ---------- */

  function render(root) {
    const u = U(), s = S(), turnieje = s.turniejeChrono(), t = s.aktywnyTurniej();
    if (!t) { root.innerHTML = u.bezTurnieju(); return; }
    /* zmieniony limit zespołów: zapisany harmonogram jest na inną liczbę drużyn, więc od razu widać nową propozycję */
    const wMeczach = K().druzyny(mecze(t)).length, inna = wMeczach > 0 && sklad(t).nazwy.length !== wMeczach, stan = t.id + '|' + (t.limit || '');
    if (dlaTurnieju !== stan) { dlaTurnieju = stan; symulacja = zamiana = popraw = false; symOd = symDo = rozwinieta = 0; wziety = ''; szkic = inna || !mecze(t).some((m) => m.godzina); }
    const zapisane = mecze(t), p = plan(t, !szkic && !!zapisane.length);
    if (!zapisane.length) szkic = true;
    const pole = (k, e, min, maks) => '<label>' + e + '<input type="number" class="pole-inline" data-hm="' + k + '" min="' + min + '" max="' + maks + '" value="' + p[k] + '"></label>';

    root.innerHTML = '<div class="filtry"><select id="f-turniej">' + turnieje.map((x) =>
        '<option value="' + x.id + '"' + (t.id === x.id ? ' selected' : '') + '>' + u.esc(u.fmtZakres(x.dataOd, x.dataDo) + ' - ' + x.nazwa) + '</option>').join('') + '</select>' +
      '<span class="rozpychacz"></span><span id="hm-guziki"></span></div>' +
      '<div class="wy"><div class="wy__lewa">' + zasadyHTML(t) + formulyHTML(t, p) +

      '<div class="karta"><div class="karta__naglowek"><h2>Czas i boiska</h2></div><div class="hm__pola">' +
      p.dni.map((d, i) => '<div class="hm__dzien"><strong>' + u.esc(d.dzien || 'Dzień ' + (i + 1)) + '</strong>' +
        '<label>od<input type="time" class="pole-inline" data-hm-godz="' + i + '" data-k="od" value="' + u.esc(d.od) + '"></label>' +
        '<label>do<input type="time" class="pole-inline" data-hm-godz="' + i + '" data-k="do" value="' + u.esc(d.do) + '"></label></div>').join('') +
      pole('boiska', 'Boiska', 1, 12) + pole('mecz', 'Długość meczu (min)', 5, 120) + pole('przerwa', 'Przerwa między meczami (min)', 0, 60) + '</div></div>' + (szkic ? koszykiHTML(t, p) : grupyHTML(zapisane)) + '</div>' +

      '<div class="wy__prawa"><div class="wy__ramka"><div class="wy__pasek"><span>' + (symulacja ? 'Symulacja' : szkic ? 'Propozycja' : 'Zapisany harmonogram') + '</span></div>' +
      '<div class="pk__okno" id="hm-okno"></div></div></div></div>';

    const $ = (x) => root.querySelector(x);
    $('#f-turniej').onchange = (e) => s.ustawAktywny(e.target.value);
    const zmien = (z) => { ustaw(t, z); render(root); };
    PC.slajdy.poLogo(() => { if (document.body.contains(root) && root.querySelector('#hm-okno')) render(root); });
    root.querySelectorAll('[data-hm]').forEach((el) => { el.onchange = () => {
      const v = Math.round(+el.value);
      if (el.value === '' || isNaN(v)) { el.value = p[el.getAttribute('data-hm')]; return; }
      const k = el.getAttribute('data-hm'), h = t.harmonogram || {}, moje = wlasne(h), jakie = {};
      Object.keys(moje).concat(k).forEach((x) => { jakie[x] = true; });
      zmien(Object.assign({ reczne: jakie }, moje, { [k]: Math.max(+el.min, Math.min(+el.max, v)) }));
    }; });
    root.querySelectorAll('[data-hm-godz]').forEach((el) => { el.onchange = () => {
      if (!el.value) return;
      const g = p.dni.map((d) => ({ od: d.od, do: d.do }));
      g[+el.getAttribute('data-hm-godz')][el.getAttribute('data-k')] = el.value;
      zmien({ godziny: g });
    }; });
    podepnijFormuly(root, t, p, zmien);
    podepnijZasady(root, t, p, zmien);
    if (szkic) podepnijKoszyki(root, t, p, zmien); else podepnijGrupy(root, t, zapisane);
    if (symulacja) {
      root.querySelector('#hm-guziki').innerHTML = '<button class="btn btn--glowny" id="hm-koniec">Wróć do harmonogramu</button>';
      root.querySelector('#hm-koniec').onclick = () => { symulacja = false; render(root); };
      rysujSymulacje(root, t, p, zmien);
    } else if (szkic) rysujSzkic(root, t, p, zapisane); else rysujZapisany(root, t, p);
  }

  /* ---------- formuła ---------- */

  const zakres = (a) => a[0] === a[1] ? String(a[0]) : a[0] + '-' + a[1];
  /* propozycja zdaniami, bez tagów: tytuł, przebieg i liczby dla tej liczby drużyn */
  function opisHTML(f, n, dni, krotko) {
    const u = U(), o = PC.formuly.opis(f, n, dni);
    return '<strong>' + u.esc(o.tytul) + '</strong>' + (krotko ? '<p>' + u.esc(o.liczby) + '</p>' : '<p>' + u.esc(o.przebieg) + '</p><span class="hm__dane">' + o.dane.map((x) => '<span><span>' + x[0] + '</span><b>' + u.esc(String(x[1])) + '</b></span>').join('') + '</span>');
  }

  function formulyHTML(t, p) {
    const u = U(), n = p.nazwy.length;
    if (n < 2) return '';
    const dni = p.dni.length, wybrana = p.formula && PC.formuly.wez(p.formula).rodzaj;
    /* trzy najlepiej dopasowane i ta już wybrana, resztę pokazuje Symulacja */
    const l = PC.formuly.dopasuj(n, warunki(t)).filter((x, i) => i < 3 || x.rodzaj === wybrana);
    const karta = (x) => {
      const ta = x.rodzaj === wybrana, f = ta ? Object.assign({}, x, { boiska: p.boiska, mecz: p.mecz, przerwa: p.przerwa }) : x;
      return '<button type="button" class="hm__formula" data-hm-formula="' + f.id + '" aria-pressed="' + ta + '">' + opisHTML(f, n, dni) + '</button>';
    };
    return '<div class="karta"><div class="karta__naglowek"><h2>Formuła turnieju</h2><span class="male">' + n + ' ' + u.odmiana(n, 'drużyna', 'drużyny', 'drużyn') + '</span></div>' +
      (l.length ? '<div class="hm__formuly">' + l.map(karta).join('') + '</div>' : '<p class="male">Żadna formuła nie mieści się w tych zasadach i godzinach.</p>') + '</div>';
  }
  function podepnijFormuly(root, t, p, zmien) {
    root.querySelectorAll('[data-hm-formula]').forEach((el) => { el.onclick = () => {
      /* boiska wpisane ręcznie zostają, długość meczu i przerwę liczy panel; układ koszyków zostaje, losowanie zależy od grup */
      const w = wlasne(t.harmonogram || {});
      zmien({ formula: el.getAttribute('data-hm-formula'), reczne: w.boiska ? { boiska: true } : {}, losowanie: null });
    }; });
  }

  /* ---------- zasady własnymi słowami ---------- */

  const ZASADY = [
    ['boiska', (z, u) => z.boiska + ' ' + u.odmiana(z.boiska, 'boisko', 'boiska', 'boisk')],
    ['mecz', (z) => 'mecz ' + z.mecz + ' min'], ['meczMin', (z) => 'mecz co najmniej ' + z.meczMin + ' min'], ['meczMax', (z) => 'mecz najwyżej ' + z.meczMax + ' min'],
    ['przerwa', (z) => 'przerwa ' + z.przerwa + ' min'],
    ['spotkaniaMin', (z) => 'co najmniej ' + z.spotkaniaMin + ' spotkań drużyny'], ['spotkaniaMax', (z) => 'najwyżej ' + z.spotkaniaMax + ' spotkań drużyny'],
    ['minutyMin', (z) => 'co najmniej ' + z.minutyMin + ' min gry'], ['minutyMax', (z) => 'najwyżej ' + z.minutyMax + ' min gry'],
    ['grupy', (z, u) => z.grupy + ' ' + u.odmiana(z.grupy, 'grupa', 'grupy', 'grup')],
    ['final', () => 'mecz finałowy'], ['rewanz', (z) => z.rewanz ? 'rewanże w grupach' : 'bez rewanżów'], ['odpoczynek', () => 'bez meczów po sobie']
  ];
  let czytam = false;      /* AI czyta zasady */

  function zasadyHTML(t) {
    const u = U(), h = t.harmonogram || {}, z = h.zasady || {}, l = ZASADY.filter((x) => z[x[0]] !== undefined);
    return '<div class="karta"><div class="karta__naglowek"><h2>Zasady</h2><button class="btn btn--maly" id="hm-symulacja">Symulacja</button></div>' +
      '<textarea class="hm__zasady" id="hm-zasady" rows="3" aria-label="Zasady turnieju" placeholder="np. trzy boiska, każdy gra co najmniej 6 meczów, mecz 15-20 minut, w niedzielę koniec o 16:00">' + u.esc(h.zasadyTekst || '') + '</textarea>' +
      '<div class="hm__zasady-dol"><button class="btn btn--maly" id="hm-ai"' + (czytam ? ' disabled' : '') + '>' + (czytam ? 'Czytam zasady…' : 'Ustaw z AI') + '</button></div>' +
      (l.length ? '<div class="chipy">' + l.map((x) => '<button type="button" class="chip" data-hm-zasada="' + x[0] + '" title="Usuń zasadę">' + u.esc(x[1](z, u)) + ' ✕</button>').join('') + '</div>' : '') +
      ((h.zasadyNie || []).length ? '<p class="male">Tego panel nie ustawi sam: ' + h.zasadyNie.map((x) => '„' + u.esc(x) + '”').join(', ') + '</p>' : '') + '</div>';
  }
  function podepnijZasady(root, t, p, zmien) {
    const u = U(), pole = root.querySelector('#hm-zasady');
    pole.oninput = () => S().aktualizujCicho('turnieje', t.id, { harmonogram: Object.assign({}, S().znajdz('turnieje', t.id).harmonogram, { zasadyTekst: pole.value }) });
    root.querySelectorAll('[data-hm-zasada]').forEach((el) => { el.onclick = () => {
      const z = Object.assign({}, t.harmonogram.zasady); delete z[el.getAttribute('data-hm-zasada')];
      zmien({ zasady: z });
    }; });
    root.querySelector('#hm-symulacja').onclick = () => { symulacja = !symulacja; render(root); if (symulacja && window.innerWidth < 1000) root.querySelector('.wy__prawa').scrollIntoView({ block: 'start' }); };
    root.querySelector('#hm-ai').onclick = () => {
      if (!pole.value.trim()) { u.toast('Napisz najpierw zasady.', 'blad'); pole.focus(); return; }
      czytam = true; render(root);
      fetch('/api/zasady', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tekst: pole.value, dni: p.dni.length }) })
        .then((r) => r.json()).then((d) => {
          if (!d.ok) throw new Error(d.blad);
          const x = S().znajdz('turnieje', t.id);
          if (!x) return;
          const z = d.zasady, godz = godzinyDni(x).map((g) => ({ od: g.od, do: g.do })), h = x.harmonogram || {}, r = Object.assign({}, h.reczne || wlasne(h));
          d.godziny.forEach((g) => godz.forEach((y, i) => { if (!g.dzien || g.dzien === i + 1) { if (g.od) y.od = g.od; if (g.do) y.do = g.do; } }));
          if (z.druzynyOd || z.druzynyDo) { symOd = z.druzynyOd || 3; symDo = z.druzynyDo || 32; }
          delete z.druzynyOd; delete z.druzynyDo;
          /* zasada wygrywa z liczbą wpisaną wcześniej w polu */
          if (z.boiska) delete r.boiska;
          if (z.mecz || z.meczMin || z.meczMax || z.minutyMin || z.minutyMax) delete r.mecz;
          if (z.przerwa !== undefined) delete r.przerwa;
          S().aktualizujCicho('turnieje', t.id, { harmonogram: Object.assign({}, h, { zasady: z, zasadyNie: d.nieujete, reczne: r, losowanie: null }, d.godziny.length ? { godziny: godz } : {}) });
          symulacja = true;
          if (dlaTurnieju === t.id) szkic = true;
        }).catch((e) => u.toast(e.message || 'Serwer panelu nie odpowiada.', 'blad'))
        .then(() => { czytam = false; if (document.body.contains(root) && root.querySelector('#hm-zasady')) render(root); });
    };
  }

  /* ---------- symulacja: ta sama lista zasad dla różnych liczb drużyn ---------- */

  let symulacja = false, symOd = 0, symDo = 0, rozwinieta = 0;

  function rysujSymulacje(root, t, p, zmien) {
    const u = U(), okno = root.querySelector('#hm-okno'), n = p.nazwy.length, w = warunki(t);
    if (!symOd) { symOd = Math.max(3, Math.min(28, n - 4)); symDo = Math.min(32, Math.max(n + 4, symOd + 4)); }
    const wiersz = (f, ile, glowny) => '<button type="button" class="hm__formula ' + (glowny ? 'hm__sym' + (ile === n ? ' is-moja' : '') + '" aria-expanded="' + (rozwinieta === ile) + '" data-hm-sym="' + ile + '">' : 'hm__sym hm__sym-inna"' + (ile === n ? ' data-hm-wez="' + f.id + '">' : ' disabled>')) +
      '<b>' + (glowny ? ile : '') + '</b><div>' + (f ? opisHTML(f, ile, p.dni.length, glowny && rozwinieta !== ile) : '<strong>Nie mieści się w tych zasadach i godzinach</strong>') + '</div></button>';
    let h = '';
    for (let i = symOd; i <= symDo; i++) {
      const l = PC.formuly.dopasuj(i, w), g = i === n && p.formula ? l.find((f) => f.rodzaj === PC.formuly.wez(p.formula).rodzaj) || l[0] : l[0];
      h += wiersz(g, i, true) + (rozwinieta === i ? l.filter((f) => f !== g).map((f) => wiersz(f, i, false)).join('') : '');
    }
    okno.innerHTML = '<div class="hm__sym-ramka"><div class="hm__sym-gora"><label>Drużyny od<input type="number" class="pole-inline" id="hm-sym-od" min="3" max="32" value="' + symOd + '"></label><label>do<input type="number" class="pole-inline" id="hm-sym-do" min="3" max="32" value="' + symDo + '"></label></div>' +
      '<div class="hm__formuly">' + h + '</div></div>';
    const odswiez = () => rysujSymulacje(root, t, p, zmien);
    [['od', (v) => { symOd = v; symDo = Math.max(symDo, v); }], ['do', (v) => { symDo = v; symOd = Math.min(symOd, v); }]].forEach((x) => {
      okno.querySelector('#hm-sym-' + x[0]).onchange = (e) => { const v = Math.round(+e.target.value); if (v) x[1](Math.max(3, Math.min(32, v))); odswiez(); };
    });
    okno.querySelectorAll('[data-hm-wez]').forEach((el) => { el.onclick = () => { symulacja = false; zmien({ formula: el.getAttribute('data-hm-wez'), reczne: wlasne(t.harmonogram || {}).boiska ? { boiska: true } : {}, losowanie: null }); }; });
    okno.querySelectorAll('[data-hm-sym]').forEach((el) => {
      el.onclick = () => { const i = +el.getAttribute('data-hm-sym'); rozwinieta = rozwinieta === i ? 0 : i; const y = okno.scrollTop; odswiez(); okno.scrollTop = y; };
    });
  }

  /* ---------- koszyki na ekranie ---------- */

  let wziety = '';      /* drużyna wybrana kliknięciem, następne kliknięcie zamienia ją miejscem */
  let zamiana = false;      /* włączony przycisk „Zamień zespoły” */
  const guzikZamiany = () => '<button class="btn btn--maly" id="hm-zamien" aria-pressed="' + zamiana + '">' + (zamiana ? 'Koniec zamiany' : 'Zamień zespoły') + '</button>';
  const napisZamiany = () => wziety ? wziety + ' ⇄ kliknij drugi zespół' : 'Kliknij pierwszy zespół';
  const pasZamiany = () => zamiana ? '<div class="hm__zamiana" id="hm-zamiana" data-bez-tlumaczenia>' + U().esc(napisZamiany()) + '</div>' : '';

  const ROZDZIEL = [['woj', 'To samo województwo'], ['miasto', 'Ta sama miejscowość'], ['klub', 'Ten sam klub']];
  let popraw = false;      /* otwarta lista województw do poprawienia */
  function rozdzielHTML(t, p) {
    const u = U(), h = t.harmonogram || {}, r = h.rozdziel || {}, l = doUstalenia(t, p), brak = l.filter((o) => !(miejsce(t, o) || {}).woj);
    const lista = !r.woj || szukamMiejsc ? [] : popraw ? l : brak;
    const opcje = (o) => { const m = miejsce(t, o) || {}; return '<div class="hm__woj"><span>' + u.esc(o.nazwa) + (m.miejscowosc ? ' <small>' + u.esc(m.miejscowosc) + '</small>' : '') + '</span>' +
      '<select class="pole-inline" data-hm-woj="' + u.esc(o.nazwa) + '" aria-label="Województwo: ' + u.esc(o.nazwa) + '"><option value="">wybierz województwo</option>' +
      (m.opcje || []).concat(WOJ.filter((x) => (m.opcje || []).indexOf(x) === -1)).map((x) => '<option' + (x === m.woj ? ' selected' : '') + '>' + x + '</option>').join('') + '</select></div>'; };
    return '<div class="hm__rozdziel"><b>Rozstaw w różnych grupach</b><div class="chipy">' + ROZDZIEL.map((x) => '<button type="button" class="chip" data-hm-rozdziel="' + x[0] + '" aria-pressed="' + !!r[x[0]] + '">' + x[1] + '</button>').join('') +
      (r.woj && l.length && !szukamMiejsc ? '<button type="button" class="btn btn--maly" id="hm-popraw" aria-pressed="' + popraw + '">' + (popraw ? 'Gotowe' : 'Popraw województwa') + '</button>' : '') + '</div>' +
      (szukamMiejsc ? '<p class="male">Sprawdzam, skąd są kluby…</p>' : '') + lista.map(opcje).join('') + '</div>';
  }

  function koszykiHTML(t0, p) {
    const u = U(), t = t0, wojewodztwa = ((t.harmonogram || {}).rozdziel || {}).woj ? doUstalenia(t, p).reduce((w, o) => { w[o.nazwa] = (miejsce(t, o) || {}).woj || ''; return w; }, {}) : {};
    if (!p.koszyki || p.ile < 2 || p.nazwy.length < 4) return '';
    if (p.nazwy.indexOf(wziety) === -1) wziety = '';
    const kolej = kolejnosc(p);
    return '<div class="karta"><div class="karta__naglowek"><h2>Koszyki</h2><span class="hm__guziki">' + guzikZamiany() + '<button class="btn btn--maly" id="hm-losuj">Losuj grupy</button></span></div>' + pasZamiany() + rozdzielHTML(t, p) +
      (p.tury ? '<div class="chipy" style="margin-bottom:12px">' + [['Jedna tura', false], ['Poranna i popołudniowa', true]].map((x) => '<button type="button" class="chip" data-hm-tury="' + x[1] + '" aria-pressed="' + (p.zmiany === x[1]) + '">' + x[0] + '</button>').join('') + '</div>' : '') +
      '<div class="hm__tury">' + p.koszyki.map((x) => '<div class="hm__tura">' + (x.tura ? '<h3>' + x.tura + ' <small>grupy ' + x.grupy.join(' i ') + '</small></h3>' : '') +
        x.koszyki.map((k, i) => '<div class="hm__koszyk" data-hm-koszyk><b>Koszyk ' + (i + 1) + '</b>' + k.druzyny.slice().sort((a, b) => p.druzyny[a].localeCompare(p.druzyny[b])).map((n) => '<button type="button" class="hm__zespol" draggable="true" data-hm-zespol="' + kolej.indexOf(n) + '" aria-pressed="' + (wziety === n) + '"><span>' + u.esc(n) + (wojewodztwa[n] ? ' <small>' + wojewodztwa[n] + '</small>' : '') + '</span><i>' + p.druzyny[n] + '</i></button>').join('') + '</div>').join('') + '</div>').join('') + '</div></div>';
  }
  function podepnijKoszyki(root, t, p, zmien) {
    if (!root.querySelector('.hm__tury')) return;
    const kolej = kolejnosc(p);
    const zamien = (a, b) => {
      if (a === b) return;
      const w = kolej.slice(); w[a] = kolej[b]; w[b] = kolej[a];
      /* zespoły wymieniają się miejscem w koszyku i grupą, reszta losowania zostaje */
      const l = Object.assign({}, p.druzyny); l[kolej[a]] = p.druzyny[kolej[b]]; l[kolej[b]] = p.druzyny[kolej[a]];
      U().toast('Zamienione: ' + kolej[a] + ' i ' + kolej[b] + '.');
      wziety = '';
      zmien({ koszyki: w, losowanie: l });
    };
    let ciagniety = -1;
    const czysc = () => root.querySelectorAll('.is-cel').forEach((x) => x.classList.remove('is-cel'));
    root.querySelectorAll('[data-hm-zespol]').forEach((el) => {
      const nr = +el.getAttribute('data-hm-zespol');
      el.ondragstart = (e) => { ciagniety = nr; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', kolej[nr]); };
      el.ondragend = () => { ciagniety = -1; czysc(); };
      el.onclick = () => {
        if (wziety && wziety !== kolej[nr]) return zamien(kolej.indexOf(wziety), nr);
        wziety = wziety ? '' : kolej[nr];
        if (zamiana) root.querySelector('#hm-zamiana').textContent = napisZamiany();
        root.querySelectorAll('[data-hm-zespol]').forEach((x) => x.setAttribute('aria-pressed', kolej[+x.getAttribute('data-hm-zespol')] === wziety));
      };
    });
    /* upuszczona na drużynę zamienia się z nią, upuszczona na koszyk zamienia się z ostatnią w koszyku */
    root.querySelectorAll('[data-hm-koszyk]').forEach((k) => {
      const cel = (e) => e.target.closest('[data-hm-zespol]') || k.querySelector('[data-hm-zespol]:last-child');
      k.ondragover = (e) => { if (ciagniety === -1) return; e.preventDefault(); czysc(); k.classList.add('is-cel'); cel(e).classList.add('is-cel'); };
      k.ondrop = (e) => { if (ciagniety === -1) return; e.preventDefault(); const c = +cel(e).getAttribute('data-hm-zespol'); if (k.querySelector('[data-hm-zespol="' + ciagniety + '"]') && !e.target.closest('[data-hm-zespol]')) return czysc(); zamien(ciagniety, c); };
    });
    root.querySelectorAll('[data-hm-tury]').forEach((el) => { el.onclick = () => zmien({ tury: el.getAttribute('data-hm-tury') === 'true', losowanie: null }); });
    root.querySelector('#hm-zamien').onclick = () => { zamiana = !zamiana; wziety = ''; render(root); };
    const sprawdzKluby = () => {
      const r = (S().znajdz('turnieje', t.id).harmonogram || {}).rozdziel || {};
      if ((!r.woj && !r.miasto) || szukamMiejsc === t.id || !doUstalenia(t, p).some((o) => !miejsce(S().znajdz('turnieje', t.id), o))) return Promise.resolve();
      szukamMiejsc = t.id;
      const rysuj = () => { if (document.body.contains(root) && root.querySelector('.hm__rozdziel')) render(root); };
      rysuj();
      return ustalMiejsca(t, p).then((ok) => { if (!ok) U().toast('Nie udało się sprawdzić wszystkich klubów. Wskaż województwa ręcznie.', 'blad'); }, () => U().toast('Nie udało się sprawdzić, skąd są kluby. Wskaż województwa ręcznie.', 'blad'))
        .then(() => { szukamMiejsc = ''; rysuj(); });
    };
    root.querySelectorAll('[data-hm-rozdziel]').forEach((el) => { el.onclick = () => {
      const k = el.getAttribute('data-hm-rozdziel'), r = Object.assign({}, (t.harmonogram || {}).rozdziel);
      r[k] = !r[k];
      zmien({ rozdziel: r });
      sprawdzKluby();
    }; });
    root.querySelectorAll('[data-hm-woj]').forEach((el) => { el.onchange = () => {
      const o = doUstalenia(t, p).find((x) => x.nazwa === el.getAttribute('data-hm-woj')), m = Object.assign({}, (t.harmonogram || {}).miejsca);
      m[o.nazwa] = Object.assign({ miejscowosc: '', opcje: [] }, m[o.nazwa], { klucz: o.klucz, woj: el.value, reczne: true });
      zmien({ miejsca: m });
    }; });
    const poprawGuzik = root.querySelector('#hm-popraw');
    if (poprawGuzik) poprawGuzik.onclick = () => { popraw = !popraw; render(root); };
    root.querySelector('#hm-losuj').onclick = () => sprawdzKluby().then(() => {
      const x = S().znajdz('turnieje', t.id), cechy = cechyLosowania(x, p), w = losuj(p, cechy), woj = cechy.find((c) => c.woj), razem = {};
      if (woj) Object.keys(woj.z).forEach((n) => { if (woj.z[n]) { const k = w[n] + ': ' + woj.z[n]; razem[k] = (razem[k] || 0) + 1; } });
      const zostalo = Object.keys(razem).filter((k) => razem[k] > 1).sort().map((k) => k + ' ×' + razem[k]);
      zmien({ koszyki: kolej, losowanie: w });
      U().toast('Grupy wylosowane.' + (zostalo.length ? ' Razem w grupie zostają: ' + zostalo.join(', ') + '.' : ''));
    });
  }

  /* zapisany harmonogram: te same grupy, zamiana przepisuje obie drużyny we wszystkich ich meczach */
  function grupyHTML(lista) {
    const u = U(), g = K().grupy(lista).filter((x) => x.druzyny.length);
    if (g.reduce((a, x) => a + x.druzyny.length, 0) < 3) return '';
    return '<div class="karta"><div class="karta__naglowek"><h2>' + (g.length > 1 ? 'Grupy' : 'Drużyny') + '</h2><span class="hm__guziki">' + guzikZamiany() + '</span></div>' + pasZamiany() +
      '<div class="hm__tury">' + g.map((x) => '<div class="hm__koszyk"><b>' + u.esc(x.nazwa ? K().nazwaGrupy(x.nazwa) : 'Drużyny') + '</b>' + x.druzyny.map((n) => '<button type="button" class="hm__zespol" data-hm-gr="' + u.esc(n) + '" aria-pressed="' + (wziety === n) + '"><span>' + u.esc(n) + '</span></button>').join('') + '</div>').join('') + '</div></div>';
  }
  function podepnijGrupy(root, t, lista) {
    const u = U(), guzik = root.querySelector('#hm-zamien');
    if (!guzik) return;
    guzik.onclick = () => { zamiana = !zamiana; wziety = ''; render(root); };
    root.querySelectorAll('[data-hm-gr]').forEach((el) => { el.onclick = () => {
      const n = el.getAttribute('data-hm-gr'), a = wziety;
      if (!a || a === n) {
        wziety = a ? '' : n; zamiana = true; render(root);
        return;
      }
      const ich = lista.filter((m) => [m.zespolA, m.zespolB].some((x) => x === a || x === n));
      wziety = '';
      if (ich.some((m) => PC.widoki.wyniki.rozegrany(m))) { u.toast('Jeden z tych zespołów ma już wpisany wynik, więc zamiana pomieszałaby tabelę.', 'blad'); render(root); return; }
      const na = (x) => x === a ? n : x === n ? a : x, ids = new Set(ich.map((m) => m.id));
      S().zmien((db) => { db.mecze.forEach((m) => { if (ids.has(m.id)) { m.zespolA = na(m.zespolA); m.zespolB = na(m.zespolB); } }); });
      u.toast('Zamienione: ' + a + ' i ' + n + '.');
    }; });
  }

  /* ---------- propozycja ---------- */

  function rysujSzkic(root, t, p, zapisane) {
    const u = U(), okno = root.querySelector('#hm-okno'), guziki = root.querySelector('#hm-guziki');
    const wroc = zapisane.length ? '<button class="btn" id="hm-wroc">Wróć do zapisanego</button> ' : '', zPliku = '<button class="btn" id="hm-plik">Wgraj gotowy</button> ';
    if (p.nazwy.length < 2) {
      guziki.innerHTML = wroc + zPliku;
      okno.innerHTML = '<div class="wy__pusto"><a class="btn btn--glowny" href="#/zespoly">Przejdź do zapisów</a></div>';
    } else {
      const w = uloz(p), lista = K().sortuj(t, w.mecze);
      const ostatni = lista[lista.length - 1];
      guziki.innerHTML = wroc + zPliku + '<button class="btn btn--glowny" id="hm-zapisz"' + (w.zostalo || p.wolne ? ' disabled' : '') + '>Zapisz harmonogram</button>';
      const suma = (w.zostalo ? '<div class="alert alert--pilne" style="margin:12px"><span>' + w.zostalo + ' ' + u.odmiana(w.zostalo, 'mecz nie mieści', 'mecze nie mieszczą', 'meczów nie mieści') +
        ' się w tych godzinach. Wydłuż dzień, dodaj boisko albo skróć mecze.</span></div>' : '<div class="hm__suma">' + lista.length + ' ' + u.odmiana(lista.length, 'mecz', 'mecze', 'meczów') +
        ', ostatni o ' + ostatni.godzina + (p.dni.length > 1 ? ' (' + u.esc(ostatni.dzien) + ')' : '') + '</div>') +
        (p.wolne ? '<div class="hm__limit"><span>Zapisane drużyny: ' + (p.nazwy.length - p.wolne) + ' z ' + p.nazwy.length + '</span><a class="btn btn--maly" href="#/zespoly">Przejdź do zapisów</a>' +
          (p.nazwy.length - p.wolne >= 4 ? '<button class="btn btn--maly" id="hm-tyle">Ułóż na ' + (p.nazwy.length - p.wolne) + '</button>' : '') + '</div>' : '') +
        (p.poza.length ? '<div class="hm__limit" data-bez-tlumaczenia><span>Poza limitem: ' + u.esc(p.poza.join(', ')) + '</span></div>' : '');
      okno.innerHTML = suma + PC.dokument.html(dokument(t, lista, p));
      const tyle = okno.querySelector('#hm-tyle');
      if (tyle) tyle.onclick = () => S().aktualizuj('turnieje', t.id, { limit: p.nazwy.length - p.wolne });
      guziki.querySelector('#hm-zapisz').onclick = () => {
        const zWynikiem = zapisane.filter((m) => PC.widoki.wyniki.rozegrany(m)).length;
        const wykonaj = () => {
          szkic = false;
          zapiszMecze(t, p, lista);
          u.toast('Harmonogram zapisany.');
        };
        if (!zapisane.length) return wykonaj();
        u.potwierdz('Zastąpić zapisany harmonogram?', 'Zniknie ' + zapisane.length + ' ' + u.odmiana(zapisane.length, 'mecz', 'mecze', 'meczów') +
          (zWynikiem ? ', w tym z wpisanym wynikiem: ' + zWynikiem : '') + '. Wejdzie nowy układ: ' + lista.length + '.', wykonaj, 'Zastąp');
      };
    }
    guziki.querySelector('#hm-plik').onclick = () => PC.widoki.dokumenty.wgrajPlik(() => { szkic = false; });
    if (wroc) guziki.querySelector('#hm-wroc').onclick = () => { szkic = false; render(root); };
  }

  /* ---------- zapisany harmonogram: poprawki w tabeli ---------- */

  function rysujZapisany(root, t, p) {
    const u = U(), s = S(), okno = root.querySelector('#hm-okno'), guziki = root.querySelector('#hm-guziki'), lista = mecze(t);
    guziki.innerHTML = '<a class="btn" href="#/dokumenty">Kartki sędziowskie</a> <button class="btn" id="hm-nowy">Ułóż od nowa</button> ' +
      '<button class="btn" id="hm-widok">' + (slajdy ? 'Popraw mecze' : 'Podgląd stron') + '</button> ' + PC.dokument.guziki();
    guziki.querySelector('#hm-nowy').onclick = () => { szkic = true; render(root); };
    guziki.querySelector('#hm-widok').onclick = () => { slajdy = !slajdy; rysujZapisany(root, t, p); };
    PC.dokument.podepnij(guziki, () => dokument(t, mecze(t)), 'harmonogram ' + (t.nazwa || ''));
    if (slajdy) {
      const y = okno.scrollTop, ile = Object.keys(K().kolizje(lista, p)).length;
      okno.innerHTML = (ile ? '<div class="alert alert--pilne" style="margin:12px"><span>Mecze z kolizją: ' + ile + '. Zobaczysz je po kliknięciu „Popraw mecze”.</span></div>' : '') + PC.dokument.html(dokument(t, lista));
      okno.scrollTop = y;
      return;
    }

    const zle = K().kolizje(lista, p), dni = Array.from(new Set(K().dni(t).map((d) => d.dzien).concat(lista.map((m) => m.dzien || ''))));
    const pole = (m, k, kl, opis, lst) => '<input type="text" class="pole-inline ' + kl + '" data-hm-p="' + k + '" value="' + u.esc(m[k] || '') + '" aria-label="' + opis + '"' + (lst ? ' list="hm-druzyny"' : '') + ' autocomplete="off">';
    let dzien = null;
    okno.innerHTML = '<div class="hm__tabela">' + lista.map((m) => {
      let h = '';
      if ((m.dzien || '') !== dzien) { dzien = m.dzien || ''; h += '<div class="wy__dzien">' + u.esc(dzien || 'Mecze') + '</div>'; }
      const faza = !m.faza || m.faza === 'Grupa' ? (m.grupa ? 'Grupa ' + m.grupa : '') : m.faza === 'Grupa finałowa' ? m.grupa : m.faza;
      return h + '<div class="hm__mecz' + (zle[m.id] ? ' hm__mecz--zle' : '') + '" data-hm-mecz="' + m.id + '">' +
        pole(m, 'godzina', 'hm__g', 'Godzina') + pole(m, 'boisko', 'hm__b', 'Boisko') + pole(m, 'zespolA', '', 'Drużyna A', true) + pole(m, 'zespolB', '', 'Drużyna B', true) +
        '<small>' + u.esc(faza) + '</small><button class="ikonka" data-hm-skasuj title="Usuń mecz">✕</button>' +
        (zle[m.id] ? '<em>' + u.esc(zle[m.id].join(', ')) + '</em>' : '') + '</div>';
    }).join('') +
      '<form class="hm__mecz hm__nowy" id="hm-mecz"><input type="text" name="godzina" class="pole-inline hm__g" placeholder="9:00" aria-label="Godzina"><input type="text" name="boisko" class="pole-inline hm__b" placeholder="1" aria-label="Boisko">' +
      '<input type="text" name="zespolA" class="pole-inline" placeholder="drużyna" aria-label="Drużyna A" list="hm-druzyny"><input type="text" name="zespolB" class="pole-inline" placeholder="drużyna" aria-label="Drużyna B" list="hm-druzyny">' +
      (dni.length > 1 ? '<select name="dzien" class="pole-inline" aria-label="Dzień">' + dni.map((d) => '<option>' + u.esc(d) + '</option>').join('') + '</select>' : '<small></small>') +
      '<select name="faza" class="pole-inline" aria-label="Faza">' + ['Grupa', 'Ćwierćfinał', 'Półfinał', 'O 7. miejsce', 'O 5. miejsce', 'O 3. miejsce', 'Finał'].map((x) => '<option>' + x + '</option>').join('') + '</select>' +
      '<button type="submit" class="ikonka" title="Dopisz mecz">+</button></form></div>' +
      '<datalist id="hm-druzyny">' + p.nazwy.map((n) => '<option value="' + u.esc(n) + '">').join('') + '</datalist>';

    okno.querySelectorAll('[data-hm-p]').forEach((el) => {
      el.onchange = () => {
        const id = el.closest('[data-hm-mecz]').getAttribute('data-hm-mecz'), k = el.getAttribute('data-hm-p');
        let v = el.value.trim();
        if (k === 'godzina' && v) {
          const n = K().minuty(v.replace('.', ':'));
          if (n === null) { u.toast('Godzinę wpisz tak: 9:30.', 'blad'); el.value = s.znajdz('mecze', id).godzina || ''; return; }
          v = K().godzina(n);
        }
        const z = { [k]: v };
        if (k === 'zespolA') z.zrA = null;      /* wpisana drużyna nie wraca do „Grupa A, 1. miejsce” */
        if (k === 'zespolB') z.zrB = null;
        s.aktualizujCicho('mecze', id, z);
        rysujZapisany(root, t, p);
      };
      el.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } };
    });
    okno.querySelectorAll('[data-hm-skasuj]').forEach((el) => { el.onclick = () => s.usun('mecze', el.closest('[data-hm-mecz]').getAttribute('data-hm-mecz')); });
    okno.querySelector('#hm-mecz').onsubmit = (e) => {
      e.preventDefault();
      const f = e.target.elements, n = K().minuty(f.godzina.value.trim().replace('.', ':'));
      if (n === null || !f.zespolA.value.trim() || !f.zespolB.value.trim()) { u.toast('Podaj godzinę i obie drużyny.', 'blad'); return; }
      const a = f.zespolA.value.trim(), b = f.zespolB.value.trim();
      s.dodaj('mecze', { turniejId: t.id, dzien: f.dzien ? f.dzien.value : (dni[0] || ''), godzina: K().godzina(n), boisko: f.boisko.value.trim(), zespolA: a, zespolB: b,
        faza: f.faza.value, grupa: f.faza.value === 'Grupa' && p.ile > 1 && p.druzyny[a] === p.druzyny[b] ? p.druzyny[a] || '' : '' });
    };
  }

  /* Zapis ułożonego harmonogramu z innej zakładki. Zwraca false, gdy nie ma z czego albo mecze się nie mieszczą. */
  function wgraj(t, naProbe) {
    const p = plan(t, false), w = p.nazwy.length > 1 && !p.wolne ? uloz(p) : null;
    if (!w || w.zostalo || !w.mecze.length) return false;
    if (!naProbe) zapiszMecze(t, p, K().sortuj(t, w.mecze));
    return true;
  }

  /* Zakładki, które żyją z harmonogramu, bez niego pokazują jeden guzik. */
  const brakHTML = (t) => '<div class="karta"><div class="wy__pusto">' + (wgraj(t, true) ? '<button class="btn btn--glowny" id="hm-wgraj">Wgraj mecze z harmonogramu</button>'
    : '<a class="btn btn--glowny" href="#/harmonogram">Ułóż harmonogram</a>') + '</div></div>';
  function podepnijBrak(root, t) { const b = root.querySelector('#hm-wgraj'); if (b) b.onclick = () => { wgraj(t); U().toast('Mecze wgrane z harmonogramu.'); }; }

  return { formula, wgraj, brakHTML, podepnijBrak, planRamowy, tytul: 'Harmonogram', podtytul: 'Panel układa mecze z drużyn, boisk i godzin', render, plan, dokument };
})();
