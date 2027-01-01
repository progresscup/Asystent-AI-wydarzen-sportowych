/* Widok: Organizer - rozpiski dla ekipy i trenerów: pizza, obiady, kolacje, aquapark, zdjęcia, szatnie, transporty.
   Wszystko wynika z harmonogramu: dni, godziny i liczba tur wychodzą z przerw między meczami drużyn. Sekcja bez poprawek liczy się
   z meczów za każdym razem. Poprawiona trzyma układ organizatora, a po zmianie meczów przenosi drużyny, którym tura wypadła w czasie gry.
   Zapis: turniej.organizer = {lista: [id], mozliwe: [id], sekcje: {id: {tytul, kolumny: [{godz, nazwa, d: [drużyny]}], znane, plan}}}. */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.organizer = (function () {
  const U = () => PC.util;
  const S = () => PC.store;
  const K = () => PC.uklad;
  const L = () => PC.slajdy;

  let otwarta = '';
  const RZYM = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

  /* Rozpiski, które wynikają z dni i godzin meczów. dzien: numer dnia turnieju, -1 dzień przed; czas: ile minut zajmuje drużynie. */
  function rozpiski(d) {
    const w = { pizza: { tytul: 'Pizza', slowo: 'Pizza', dzien: -1, czas: 30, dodatkowa: !d.zPiatku.length } }, ost = d.dni.length - 1;
    const nazwa = (s, mn, i, ile) => ile > 1 ? s + ' ' + String(d.dni[i].dzien || 'dzień ' + (i + 1)).toLowerCase() : mn;
    const obiady = d.dni.map((x, i) => i).filter((i) => { const g = d.gra[i]; return ost > 0 || !g || (g.od < 780 && g.do > 720); });      /* jednodniowy turniej do południa albo po południu nie ma obiadu */
    d.dni.forEach((x, i) => {
      const ob = i === 0 ? 'obiad' : i === ost ? 'obiad2' : 'obiad_d' + i, kol = i ? 'kolacja_d' + i : 'kolacja';
      if (obiady.indexOf(i) !== -1) w[ob] = { tytul: nazwa('Obiad', 'Obiady', i, obiady.length), slowo: 'Obiad', rodzaj: 'obiad', dzien: i, czas: 30, od: 690, do: 920, cel: d.gra[i] ? Math.max(700, Math.min(770, d.gra[i].do + 30)) : 770 };
      if (i < ost) w[kol] = { tytul: nazwa('Kolacja', 'Kolacje', i, ost), slowo: 'Kolacja', rodzaj: 'kolacja', dzien: i, czas: 30, od: 1040, do: 1270, cel: 1110 };
      if (!i && ost) w.aquapark = { tytul: 'Aquapark', slowo: 'Aquapark', dzien: 0, czas: 60, od: 840, do: 1250, cel: 1020, poMeczach: true };
      if (!i) w.zdjecia = { tytul: 'Zdjęcia', slowo: '', dzien: 0, czas: 10, od: d.gra[0] ? d.gra[0].od - 20 : 480, do: d.gra[0] ? d.gra[0].do : 1080, cel: 720 };
    });
    w.szatnie = { tytul: 'Podział szatni', typ: 'szatnie', dzien: 0 };
    w.transport = { tytul: 'Transporty', slowo: '', typ: 'transport', dodatkowa: true };
    return w;
  }

  const krotko = (n) => String(n || '').replace(/^Grupa (\S{1,2}), (\d+)\. miejsce$/, '$2$1');

  /* ---------- dane turnieju ---------- */

  /* lista i plan: gdy woła harmonogram, liczymy z jego meczów, a nie z zapisanych */
  function dane(t, zMeczow, zPlanem) {
    const p = zPlanem || PC.widoki.harmonogram.plan(t), zapisane = S().stan().mecze.filter((m) => m.turniejId === t.id && m.godzina);
    const lista = K().sortuj(t, zMeczow || (zapisane.length ? zapisane : p.nazwy.length > 1 ? K().uloz(p).mecze : [])), dni = K().dni(t), u = U();
    const dnia = dni.map((d) => lista.filter((m) => K().minuty(m.godzina) !== null && (!m.dzien || u.klucz(m.dzien) === u.klucz(d.dzien))));
    /* godziny meczów drużyny; miejsca z grup („Grupa A, 1. miejsce”) liczą się jak drużyny */
    const graja = (l) => { const w = {}; l.forEach((m) => [m.zespolA, m.zespolB].forEach((n) => { const k = krotko(n); (w[k] = w[k] || []).push(K().minuty(m.godzina)); })); return w; };
    const kolej = K().grupy(dnia[0].length ? dnia[0] : lista).reduce((a, g) => a.concat(g.druzyny.map(krotko)), []), nazwy = Array.from(new Set(kolej.concat(p.nazwy)));
    /* pierwszego dnia są wszyscy, w następne ci, którzy grają; gdy znane są tylko miejsca z grup, one zastępują nazwy */
    const kto = dnia.map((l, i) => {
      if (!i) return nazwy;
      const w = Array.from(new Set(l.reduce((a, m) => a.concat(krotko(m.zespolA), krotko(m.zespolB)), []))).filter((n) => zapisane.length && nazwy.indexOf(n) !== -1 || /^\d+[A-P]$/.test(n))
        .sort((a, b) => a.localeCompare(b, 'pl', { numeric: true })), miejsca = w.filter((n) => /^\d+[A-P]$/.test(n));
      return miejsca.length ? miejsca : w.length ? w : nazwy;
    });
    const gra = dnia.map((l) => { const g = l.map((m) => K().minuty(m.godzina)); return g.length ? { od: Math.min.apply(null, g), do: Math.max.apply(null, g) + p.mecz } : null; });
    const zespoly = S().zespolyTurnieju(t.id).filter((z) => z.status !== 'Rezygnacja');
    const d = { p: p, zapisane: zapisane.length > 0, dni: dni, nazwy: nazwy, kto: kto, gra: gra, mecz: p.mecz, dzien: dnia.map(graja), zespoly: zespoly,
      zPiatku: zespoly.filter((z) => z.przyjazd === 'Od piątku').map((z) => z.klub).filter((n) => nazwy.indexOf(n) !== -1), przyklad: p.przyklad && !zapisane.length };
    d.rozpiski = rozpiski(d);
    return d;
  }

  /* ---------- propozycja ---------- */

  const zajmij = (zajete, n, m, czas) => { (zajete[n] = zajete[n] || []).push([m, m + czas]); };
  const wolna = (n, m, b, d, zajete) => ((d.dzien[b.dzien] || {})[n] || []).every((x) => m + b.czas <= x - 10 || m >= x + d.mecz + 5) && (zajete[n] || []).every((z) => m + b.czas <= z[0] || m >= z[1]);

  /* Tury wychodzą z przerw w grze: kolejna staje o godzinie, o której wolnych jest najwięcej drużyn bez tury, przy równym wyborze najbliżej `cel`.
     Dzięki temu rozpiska ma tyle tur i takie godziny, jakich wymaga harmonogram. */
  function tury(kto, b, d, zajete) {
    if (!kto.length) return [];
    const godziny = [], kol = [], limit = Math.max(3, Math.ceil(kto.length / Math.max(1, Math.min(6, Math.ceil(kto.length / 5))))), poGrze = {}, opcje = {};
    for (let m = Math.ceil(b.od / 10) * 10; m <= b.do; m += 10) godziny.push(m);
    kto.forEach((n) => {
      const g = godziny.filter((m) => wolna(n, m, b, d, zajete)), ostatni = Math.max.apply(null, [0].concat((d.dzien[b.dzien] || {})[n] || [])), po = b.poMeczach ? g.filter((m) => m > ostatni) : [];
      poGrze[n] = po.length ? po : g; opcje[n] = new Set(poGrze[n]);
    });
    let reszta = kto.slice();
    const wpisz = (k, n) => { k.d.push(n); zajmij(zajete, n, k.m, b.czas); reszta = reszta.filter((x) => x !== n); };
    while (reszta.length) {
      let naj = null;
      godziny.forEach((m) => {
        if (kol.some((k) => Math.abs(k.m - m) < 20)) return;
        const l = reszta.filter((n) => opcje[n].has(m)), ile = Math.min(limit, l.length);
        if (ile && (!naj || ile > naj.ile || ile === naj.ile && Math.abs(m - b.cel) < Math.abs(naj.m - b.cel))) naj = { m: m, ile: ile, l: l };
      });
      if (!naj || naj.ile < 3) {      /* dla jednej czy dwóch drużyn nie otwieramy osobnej tury, gdy mieszczą się w innej */
        reszta.slice().forEach((n) => { const k = kol.filter((x) => opcje[n].has(x.m) && x.d.length < limit + 2).sort((x, y) => x.d.length - y.d.length)[0]; if (k) wpisz(k, n); });
        if (naj) naj.l = naj.l.filter((n) => reszta.indexOf(n) !== -1);
        if (!naj || !naj.l.length) { if (naj && reszta.length) continue; break; }
      }
      const k = { m: naj.m, d: [] }; kol.push(k);
      naj.l.sort((x, y) => opcje[x].size - opcje[y].size).slice(0, limit).forEach((n) => wpisz(k, n));
    }
    if (reszta.length && !kol.length) kol.push({ m: b.cel, d: [] });
    reszta.slice().forEach((n) => wpisz(kol.filter((k) => opcje[n].has(k.m)).concat(kol).reduce((x, y) => y.d.length < x.d.length && opcje[n].has(y.m) === opcje[n].has(x.m) ? y : x), n));
    return kol.sort((x, y) => x.m - y.m).map((k) => ({ godz: K().godzina(k.m), nazwa: '', d: k.d.sort((x, y) => kto.indexOf(x) - kto.indexOf(y)) }));
  }
  const poRowno = (kto, ile) => Array.from({ length: ile }, (_, i) => kto.slice(Math.round(i * kto.length / ile), Math.round((i + 1) * kto.length / ile)));

  function propozycja(t, d) {
    const w = {}, moje = (t.organizer || {}).sekcje || {}, zajete = d.dni.map(() => ({})), R = d.rozpiski;
    const zCzasem = Object.keys(R).filter((id) => R[id].dzien >= 0 && R[id].czas && id !== 'zdjecia');
    /* ręcznie poprawione rozpiski też zajmują drużynom czas */
    zCzasem.forEach((id) => (moje[id] ? moje[id].kolumny : []).forEach((k) => { const m = K().minuty(k.godz); if (m !== null) k.d.forEach((n) => zajmij(zajete[R[id].dzien], n, m, R[id].czas)); }));
    const ilePizzy = Math.max(1, Math.ceil(d.zPiatku.length / 6));
    w.pizza = { kolumny: poRowno(d.zPiatku, ilePizzy).map((x, i) => ({ godz: K().godzina(1170 + 30 * i), nazwa: 'Tura ' + (RZYM[i] || i + 1), d: x })) };
    zCzasem.forEach((id) => { w[id] = { kolumny: tury(d.kto[R[id].dzien], R[id], d, moje[id] ? {} : zajete[R[id].dzien]) }; });
    /* zdjęcia tuż przed obiadem, bo wtedy drużyna jest w komplecie; bez obiadu w przerwie między meczami */
    if (R.zdjecia) w.zdjecia = { kolumny: R.obiad ? (moje.obiad || w.obiad).kolumny.map((k) => ({ godz: k.godz, nazwa: 'Przed obiadem', d: k.d.slice() })) : tury(d.nazwy, R.zdjecia, d, zajete[0]) };
    w.szatnie = { kolumny: poRowno(d.nazwy, Math.max(1, Math.ceil(d.nazwy.length / 6))).map((x, i) => ({ godz: '', miejsce: '', nazwa: 'Szatnia ' + (RZYM[i] || i + 1), d: x })) };
    const obiekty = Array.from(new Set(d.zespoly.map((z) => z.nocleg).filter((x) => x && x !== 'Do ustalenia' && x !== 'Bez noclegu')));
    w.transport = { kolumny: (obiekty.length ? obiekty : ['Hotel']).map((o) => ({ godz: '', nazwa: o, d: d.zespoly.filter((z) => z.nocleg === o).map((z) => z.klub) })) };
    return w;
  }

  const ktoW = (id, d) => { const b = d.rozpiski[id]; return b && b.dzien > 0 ? d.kto[b.dzien] : d.nazwy; };
  /* krótki podpis meczów dnia: po nim widać, że harmonogram zmienił się od poprawki */
  const podpis = (id, d) => { const b = d.rozpiski[id]; let h = 5381; if (b && b.czas && b.dzien >= 0) for (const c of JSON.stringify([d.mecz, d.dzien[b.dzien]])) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return h; };

  /* Poprawiona rozpiska idzie za harmonogramem: drużyna, która z niego wypadła, znika, nowa wchodzi do najmniej licznej wolnej tury,
     a po zmianie meczów drużyna, której tura wypadła w czasie gry, przechodzi do wolnej albo dostaje nową. */
  function dopasuj(id, s, d) {
    const b = d.rozpiski[id];
    if (!s || !s.znane || !b || !s.kolumny.length) return s;
    const kto = ktoW(id, d), stale = id === 'pizza' || id === 'transport', stare = s.znane.filter((n) => kto.indexOf(n) === -1), zCzasem = b.czas && b.dzien >= 0;
    const ruszyl = zCzasem && s.plan !== undefined && s.plan !== podpis(id, d), koliduje = (n, k) => { const m = K().minuty(k.godz); return zCzasem && m !== null && !wolna(n, m, b, d, {}); };
    const kol = s.kolumny.map((k) => Object.assign({}, k, { d: k.d.filter((n) => stare.indexOf(n) === -1) }));
    const szukaja = stale ? [] : kto.filter((n) => s.znane.indexOf(n) === -1 && !kol.some((k) => k.d.indexOf(n) !== -1));
    if (ruszyl) kol.forEach((k) => { k.d = k.d.filter((n) => { const zle = koliduje(n, k); if (zle) szukaja.push(n); return !zle; }); });
    if (!stare.length && !szukaja.length) return s;
    const bezTury = [];
    szukaja.forEach((n) => { const wolne = kol.filter((k) => !koliduje(n, k)); if (wolne.length) wolne.reduce((x, y) => y.d.length < x.d.length ? y : x).d.push(n); else bezTury.push(n); });
    tury(bezTury, b, d, {}).forEach((k) => { const jest = kol.find((x) => x.godz === k.godz); if (jest) jest.d.push.apply(jest.d, k.d); else kol.push(k); });
    if (bezTury.length) kol.sort((x, y) => (K().minuty(x.godz) || 0) - (K().minuty(y.godz) || 0));
    return Object.assign({}, s, { kolumny: bezTury.length ? kol.filter((k) => k.d.length) : kol });
  }

  const domyslne = (d) => Object.keys(d.rozpiski).filter((id) => !d.rozpiski[id].dodatkowa);

  function stan(t, zMeczow, zPlanem) {
    const d = dane(t, zMeczow, zPlanem), w = propozycja(t, d), o = t.organizer || {}, moje = Object.assign({}, o.sekcje), R = d.rozpiski, dom = domyslne(d);
    Object.keys(moje).forEach((id) => { moje[id] = dopasuj(id, moje[id], d); });
    /* nowy dzień turnieju dokłada swoje rozpiski także do listy ułożonej przez organizatora */
    const lista = o.lista ? o.lista.filter((id) => R[id] || /^og/.test(id)).concat(o.mozliwe ? dom.filter((id) => o.mozliwe.indexOf(id) === -1 && o.lista.indexOf(id) === -1) : []) : dom;
    return { dane: d, lista: lista.map((id) => { const b = R[id] || { tytul: 'Rozpiska', slowo: '', dzien: 0, czas: 30 };
      return Object.assign({ id: id, tytul: b.tytul, typ: b.typ || 'tabela', slowo: b.slowo || '', rodzaj: b.rodzaj || '', dzien: b.dzien, czas: b.czas, zDanych: !moje[id] }, w[id] || { kolumny: [] }, moje[id]); }) };
  }

  /* Godziny posiłków do planu dnia w Harmonogramie: [{dzien, tytul, od, do}] w minutach. */
  function posilki(t, lista, plan) {
    return stan(t, lista, plan).lista.filter((s) => s.rodzaj || s.id === 'pizza' || s.id === 'aquapark').map((s) => {
      const g = s.kolumny.filter((k) => k.d.length).map((k) => K().minuty(k.godz)).filter((m) => m !== null);
      return g.length ? { dzien: s.dzien, tytul: s.slowo, od: Math.min.apply(null, g), do: Math.max.apply(null, g) + s.czas } : null;
    }).filter(Boolean);
  }

  /* drużyny, którym tura wypada w czasie meczu */
  function kolizje(s, d) {
    if (s.typ !== 'tabela' || s.dzien === undefined || s.dzien < 0) return [];
    const w = [];
    s.kolumny.forEach((k) => { const m = K().minuty(k.godz); if (m !== null) k.d.forEach((n) => (d.dzien[s.dzien][n] || []).forEach((x) => { if (m < x + d.mecz && m + Math.min(s.czas, 20) > x) w.push(n + ': ' + k.godz + ', a mecz o ' + K().godzina(x)); })); });
    return w;
  }

  /* ---------- strony ---------- */

  /* „Tura I, II…” numeruje się sama po dodaniu i usunięciu kolumny */
  const numeruj = (k) => { k.kolumny.forEach((x, i) => { if (/^Tura [IVX\d]+$/.test(x.nazwa || '')) x.nazwa = 'Tura ' + (RZYM[i] || i + 1); }); };
  const glowa = (s, k) => [s.slowo && !k.nazwa ? s.slowo : k.nazwa, k.godz].filter(Boolean).join(' ') || ' ';

  function bloki(s) {
    const kol = s.kolumny.filter((k) => k.d.length || k.godz), w = [];
    const rzedy = Math.ceil(kol.length / 6), wRzedzie = Math.ceil(kol.length / rzedy);
    kol.forEach((k, i) => { const b = Math.floor(i / wRzedzie); (w[b] = w[b] || []).push({ glowa: glowa(s, k), d: k.d, nr: s.kolumny.indexOf(k) }); });
    return w;
  }

  function strona(st, s) {
    const l = L(), baza = { tlo: '#FFFFFF', dok: s.id }, el = l.naglowek(st, s.tytul), CZ = { k: '#000000' };
    if (s.typ === 'tabela' || s.typ === 'transport') {
      const b = bloki(s);
      if (!b.length) return null;
      const str = l.rozpiska(st, s.tytul, b, { dok: s.id }), cele = [];
      /* pola do przeciągania: nagłówek kolumny i każda komórka */
      str.el.filter((e) => e.t === 'b').forEach((e, i) => { let y = e.y;
        e.rz.forEach((h, w) => { b[i].forEach((k, n) => cele.push({ x: e.x + n * e.kol[0], y: y, w: e.kol[0], h: h, k: k.nr, j: w - 1 })); y += h; }); });
      return Object.assign(str, { cele: cele });
    }
    const kol = s.kolumny;
    if (s.typ === 'szatnie') {
      const miejsca = []; kol.forEach((k) => { let m = miejsca.find((x) => x.n === (k.miejsce || '')); if (!m) miejsca.push(m = { n: k.miejsce || '', k: [] }); m.k.push(k); });
      const jedn = 1360 / Math.max(1, kol.length), cele = []; let x = 40;
      /* jeden rozmiar herbów we wszystkich szatniach; bez nazw miejsc rozpiska zaczyna się wyżej */
      const naj = Math.max.apply(null, kol.map((k) => k.d.length).concat(1)), gora = miejsca.some((m) => m.n) ? 302 : 190;
      const w2 = naj > 5 && jedn >= 260 ? 2 : 1, h = Math.min(104, (715 - gora - 78) / Math.ceil(naj / w2)), d = Math.min(62, h - 32);
      miejsca.forEach((m) => {
        const w = jedn * m.k.length;
        if (m.n) el.push(l.haslo(x, 178, w, 120, 82, m.n.toUpperCase(), CZ));
        m.k.forEach((k, i) => {
          const kx = x + i * jedn, cw = (jedn - 16) / w2;
          el.push(l.haslo(kx, gora, jedn, 56, 34, String(k.nazwa).toUpperCase(), CZ));
          cele.push({ x: kx, y: gora - 2, w: jedn, h: 722 - gora, k: kol.indexOf(k), j: -1 });
          k.d.forEach((n, j) => { const cx = kx + 8 + j % w2 * cw, cy = gora + 78 + Math.floor(j / w2) * h, a = [l.ak(n)];
            cele.push({ x: cx, y: cy - 2, w: cw, h: h - 2, k: kol.indexOf(k), j: j });
            el.push.apply(el, l.herb(st, n, cx + (cw - d) / 2, cy, d)); el.push(l.tekst(cx, cy + d + 3, cw, h - d - 6, l.zmiesc(a, cw - 6, h - d - 6, 14, 7, 1.15), a, { k: '#000000', wyr: 'c', inter: 1.15 })); });
        });
        x += w;
      });
      return Object.assign(baza, { el: el.concat(l.pas(st)), cele: cele });
    }
    return null;
  }

  function dokument(t) {
    const st = L().styl(t);
    return { tytul: 'Organizer - ' + (t.nazwa || 'turniej'), strony: stan(t).lista.map((s) => strona(st, s)).filter(Boolean) };
  }

  /* rozpiski do harmonogramu na dany dzień turnieju */
  function doHarmonogramu(t, dzien) {
    const l = stan(t).lista.filter((s) => s.typ === 'tabela' && s.dzien === dzien);
    return l.map((s) => ({ tytul: s.tytul, kolumny: s.kolumny.filter((k) => k.d.length).map((k) => ({ glowa: glowa(s, k), d: k.d })) })).filter((s) => s.kolumny.length);
  }

  /* ---------- widok ---------- */

  function render(root) {
    const u = U(), s = S(), turnieje = s.turniejeChrono(), t = s.aktywnyTurniej();
    if (!t) { root.innerHTML = u.bezTurnieju(); return; }
    const pusto = !dane(t).zapisane;
    root.innerHTML = '<div class="filtry"><select id="f-turniej">' + turnieje.map((x) =>
        '<option value="' + x.id + '"' + (t.id === x.id ? ' selected' : '') + '>' + u.esc(u.fmtZakres(x.dataOd, x.dataDo) + ' - ' + x.nazwa) + '</option>').join('') + '</select>' +
      '<span class="rozpychacz"></span>' + (pusto ? '' : PC.dokument.guziki()) + '</div>' + (pusto ? PC.widoki.harmonogram.brakHTML(t) :
      '<div class="wy"><div class="wy__lewa"><div class="karta"><div id="og-lista"></div></div><div class="karta"><div class="karta__naglowek"><h2>Herby drużyn</h2></div><div id="og-herby"></div></div>' + '</div>' +
      '<div class="wy__prawa"><div class="wy__ramka"><div class="wy__pasek"><span>Podgląd organizera</span></div><div class="pk__okno" id="og-okno"></div></div></div></div>');
    root.querySelector('#f-turniej').onchange = (e) => { otwarta = ''; s.ustawAktywny(e.target.value); };
    if (pusto) { PC.widoki.harmonogram.podepnijBrak(root, t); return; }
    L().poLogo(() => { if (document.body.contains(root) && root.querySelector('#og-okno')) podglad(root, t); });
    PC.dokument.podepnij(root, () => dokument(t), 'organizer ' + (t.nazwa || ''));
    rysujListe(root, t); rysujHerby(root, t); podglad(root, t);
  }

  function podglad(root, t, przewin) {
    const okno = root.querySelector('#og-okno'), y = okno.scrollTop;
    const dok = dokument(t);
    okno.innerHTML = PC.dokument.html(dok);
    okno.querySelectorAll('.sl__in').forEach((sl, i) => { if (dok.strony[i] && dok.strony[i].cele) przeciaganie(root, t, sl, dok.strony[i]); });
    okno.scrollTop = y;
    okno.querySelectorAll('[data-dok]').forEach((h) => { const id = h.getAttribute('data-dok');
      h.classList.toggle('is-wybrany', id === otwarta);
      h.onclick = () => { otwarta = id; rysujListe(root, t); podglad(root, t); };
      if (przewin && id === otwarta) okno.scrollTop = h.offsetTop - 14; });
  }

  /* Drużyny przeciąga się wprost na slajdzie: na inną drużynę, to zamieniają się miejscami, na puste pole albo nagłówek, to się przenosi. */
  let niesie = null;
  function przeciaganie(root, t, sl, str) {
    const s = stan(t).lista.find((x) => x.id === str.dok);
    str.cele.forEach((c) => {
      const el = document.createElement('div'), nazwa = c.j < 0 ? '' : s.kolumny[c.k].d[c.j] || '';
      el.className = 'og__cel' + (nazwa ? ' og__cel--jest' : '');
      el.style.cssText = 'left:' + 100 * c.x / L().W + '%;top:' + 100 * c.y / L().H + '%;width:' + 100 * c.w / L().W + '%;height:' + 100 * c.h / L().H + '%';
      if (nazwa) {
        el.draggable = true;
        el.ondragstart = (e) => {
          niesie = { id: s.id, k: c.k, j: c.j };
          const dym = document.createElement('div'); dym.className = 'og__dymek'; dym.textContent = nazwa; document.body.appendChild(dym);
          e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); e.dataTransfer.setDragImage(dym, 20, 16);
          setTimeout(() => dym.remove(), 0); el.classList.add('is-niesiona');
        };
        el.ondragend = () => { niesie = null; el.classList.remove('is-niesiona'); };
      }
      el.ondragover = (e) => { if (niesie && niesie.id === s.id) { e.preventDefault(); el.classList.add('is-cel'); } };
      el.ondragleave = () => el.classList.remove('is-cel');
      el.ondrop = (e) => {
        e.preventDefault(); const n = niesie; niesie = null; el.classList.remove('is-cel');
        if (!n || n.id !== s.id || (n.k === c.k && (n.j === c.j || !nazwa))) return;
        zmienSekcje(t, s, (x) => {
          const skad = x.kolumny[n.k].d, dokad = x.kolumny[c.k].d;
          if (nazwa) { const a = skad[n.j]; skad[n.j] = dokad[c.j]; dokad[c.j] = a; } else dokad.push(skad.splice(n.j, 1)[0]);
        });
        const po = stan(t), zle = kolizje(po.lista.find((x) => x.id === s.id), po.dane), przed = kolizje(s, po.dane), nowe = zle.filter((x) => przed.indexOf(x) === -1);
        if (nowe.length) U().toast('W czasie meczu: ' + nowe.join('; '), 'blad');
        rysujListe(root, t); podglad(root, t);
      };
      sl.appendChild(el);
    });
  }

  function zapisz(t, z) { if (z.lista) z.mozliwe = domyslne(dane(t)); S().aktualizujCicho('turnieje', t.id, { organizer: Object.assign({}, t.organizer, z) }); }
  /* sekcja przechodzi na układ organizatora dopiero przy pierwszej zmianie */
  function zmienSekcje(t, s, fn) {
    const { zDanych, id, typ, dzien, czas, slowo, rodzaj, ...reszta } = s, k = JSON.parse(JSON.stringify(reszta));
    fn(k);
    const q = stan(t), lista = q.lista.map((x) => x.id);
    k.znane = ktoW(id, q.dane).slice(); k.plan = podpis(id, q.dane);
    zapisz(t, { lista: lista, sekcje: Object.assign({}, (t.organizer || {}).sekcje, { [id]: k }) });
  }

  function rysujListe(root, t) {
    const u = U(), box = root.querySelector('#og-lista'), q = stan(t), l = q.lista;
    box.innerHTML = '<div class="wb" style="margin-top:0">' + l.map((s, i) => {
      const jest = s.id === otwarta, zle = kolizje(s, q.dane);
      return '<div class="wb__blok' + (jest ? ' wb__blok--otwarty' : '') + '"><div class="wb__wiersz"><button class="wb__nazwa" data-og-otworz="' + s.id + '"><strong data-bez-tlumaczenia>' + u.esc(s.tytul) + '</strong>' +
        (zle.length ? '<span>w czasie meczu: ' + zle.length + '</span>' : '') + '</button>' +
        '<button class="wb__ik" data-og-krok="' + i + '" data-o="-1" title="Wyżej"' + (i ? '' : ' disabled') + '>↑</button><button class="wb__ik" data-og-krok="' + i + '" data-o="1" title="Niżej"' + (i < l.length - 1 ? '' : ' disabled') + '>↓</button>' +
        '<button class="wb__ik" data-og-usun="' + i + '" title="Usuń rozpiskę">✕</button></div>' + (jest ? edycja(s, zle) : '') + '</div>';
    }).join('') + '</div><div class="wb__dodaj"><button class="btn btn--maly" id="og-nowa">+ Własna rozpiska</button>' +
      Object.keys(q.dane.rozpiski).filter((id) => !l.some((s) => s.id === id)).map((id) => ' <button class="btn btn--maly" data-og-dodaj="' + id + '">+ ' + q.dane.rozpiski[id].tytul + '</button>').join('') + '</div>';

    const po = () => { rysujListe(root, t); podglad(root, t); }, ids = () => l.map((s) => s.id);
    box.querySelectorAll('[data-og-otworz]').forEach((b) => { b.onclick = () => { const id = b.getAttribute('data-og-otworz'); otwarta = otwarta === id ? '' : id; rysujListe(root, t); podglad(root, t, true); }; });
    box.querySelectorAll('[data-og-krok]').forEach((b) => { b.onclick = () => { const a = ids(), i = +b.getAttribute('data-og-krok'); a.splice(i + +b.getAttribute('data-o'), 0, a.splice(i, 1)[0]); zapisz(t, { lista: a }); po(); }; });
    box.querySelectorAll('[data-og-usun]').forEach((b) => { b.onclick = () => { const s = l[+b.getAttribute('data-og-usun')]; u.potwierdz('Usunąć rozpiskę?', '„' + s.tytul + '” zniknie z organizera.', () => {
      const sek = Object.assign({}, (t.organizer || {}).sekcje); delete sek[s.id]; zapisz(t, { lista: ids().filter((x) => x !== s.id), sekcje: sek }); po(); }); }; });
    box.querySelectorAll('[data-og-dodaj]').forEach((b) => { b.onclick = () => { otwarta = b.getAttribute('data-og-dodaj'); zapisz(t, { lista: ids().concat(otwarta) }); po(); }; });
    box.querySelector('#og-nowa').onclick = () => { const id = u.uid('og'); otwarta = id; zapisz(t, { lista: ids().concat(id), sekcje: Object.assign({}, (t.organizer || {}).sekcje, { [id]: { tytul: 'Nowa rozpiska', kolumny: [{ godz: '12:00', nazwa: '', d: [] }] } }) }); po(); };

    const s = l.find((x) => x.id === otwarta), ed = box.querySelector('[data-og-edycja]');
    if (!s || !ed) return;
    const zmien = (fn, cicho) => { zmienSekcje(t, stan(t).lista.find((x) => x.id === s.id), fn); if (cicho) podglad(root, t); else po(); };
    ed.querySelectorAll('[data-og-pole]').forEach((el) => { el.onchange = () => zmien((k) => { k[el.getAttribute('data-og-pole')] = el.value.trim(); }); });
    ed.querySelectorAll('[data-og-k]').forEach((el) => { el.onchange = () => {
      let v = el.value.trim(); const i = +el.getAttribute('data-i'), pole = el.getAttribute('data-og-k');
      if (pole === 'godz' && v) { const m = K().minuty(v.replace('.', ':')); if (m === null) { u.toast('Godzinę wpisz tak: 12:30.', 'blad'); el.value = s.kolumny[i].godz; return; } v = K().godzina(m); }
      zmien((k) => { k.kolumny[i][pole] = v; }); }; });
    ed.querySelectorAll('[data-og-bez]').forEach((el) => { el.onclick = () => zmien((k) => { k.kolumny.splice(+el.getAttribute('data-og-bez'), 1); numeruj(k); }); });
    const przenies = (z, j, doK) => zmien((k) => { const n = k.kolumny[z].d.splice(j, 1)[0]; k.kolumny[doK].d.push(n); });
    ed.querySelectorAll('[data-og-do]').forEach((el) => { el.onchange = () => { const a = el.getAttribute('data-og-do').split('-'); przenies(+a[0], +a[1], +el.value); }; });
    ed.querySelectorAll('[data-og-wyjmij]').forEach((el) => { el.onclick = () => { const a = el.getAttribute('data-og-wyjmij').split('-'); zmien((k) => { k.kolumny[+a[0]].d.splice(+a[1], 1); }); }; });
    ed.querySelectorAll('[data-og-dopisz]').forEach((f) => { f.onsubmit = (e) => { e.preventDefault(); const v = f.elements[0].value.trim(), i = +f.getAttribute('data-og-dopisz'); if (!v) return; zmien((k) => { k.kolumny[i].d.push(v); }); const n = box.querySelector('[data-og-dopisz="' + i + '"] input'); if (n) n.focus(); }; });
    ed.querySelector('#og-kolumna').onclick = () => zmien((k) => { const o = k.kolumny[k.kolumny.length - 1] || {}; k.kolumny.push({ godz: o.godz ? K().godzina((K().minuty(o.godz) + 30) % 1440) : '', nazwa: o.nazwa || '', miejsce: o.miejsce, d: [] }); numeruj(k); });
    if (ed.querySelector('#og-wzor')) ed.querySelector('#og-wzor').onclick = () => { const sek = Object.assign({}, t.organizer.sekcje); delete sek[s.id]; zapisz(t, { sekcje: sek }); po(); };
    let co = null;
    ed.querySelectorAll('[data-og-druzyna]').forEach((el) => { el.ondragstart = (e) => { co = el.getAttribute('data-og-druzyna').split('-').map(Number); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); }; el.ondragend = () => { co = null; }; });
    ed.querySelectorAll('[data-og-cel]').forEach((el) => {
      el.ondragover = (e) => { if (co) { e.preventDefault(); el.classList.add('is-cel'); } };
      el.ondragleave = () => el.classList.remove('is-cel');
      el.ondrop = (e) => { e.preventDefault(); const c = co; co = null; if (c && c[0] !== +el.getAttribute('data-og-cel')) przenies(c[0], c[1], +el.getAttribute('data-og-cel')); };
    });
  }

  function edycja(s, zle) {
    const u = U(), godziny = s.typ === 'tabela' || s.typ === 'transport', etyk = (k, i) => (s.typ === 'szatnie' ? (k.miejsce || '') + ' ' : '') + glowa(s, k).trim() || String(i + 1);
    const pole = (k, e, v) => '<label>' + e + '<input data-og-pole="' + k + '" value="' + u.esc(v || '') + '"></label>', kp = (i, k, e, v) => '<label>' + e + '<input class="pole-inline" data-og-k="' + k + '" data-i="' + i + '" value="' + u.esc(v || '') + '"></label>';
    return '<div class="wb__edycja" data-og-edycja style="padding-top:10px">' + pole('tytul', 'Tytuł', s.tytul) +
      (zle.length ? '<div class="alert alert--pilne"><span>' + zle.map(u.esc).join('<br>') + '</span></div>' : '') +
      s.kolumny.map((k, i) => '<div class="hm__grupa" data-og-cel="' + i + '"><div class="og__glowa">' + (godziny ? kp(i, 'godz', 'Godzina', k.godz) : '') + (s.typ === 'szatnie' ? kp(i, 'miejsce', 'Miejsce', k.miejsce) : '') + (s.typ === 'tabela' ? '' : kp(i, 'nazwa', s.typ === 'szatnie' ? 'Szatnia' : 'Obiekt', k.nazwa)) +
        '<button class="ikonka" data-og-bez="' + i + '" title="Usuń kolumnę">✕</button></div>' +
        k.d.map((n, j) => '<div class="hm__druzyna" draggable="true" data-og-druzyna="' + i + '-' + j + '"><span data-bez-tlumaczenia>' + u.esc(n) + '</span><select class="pole-inline og__do" data-og-do="' + i + '-' + j + '" aria-label="Przenieś: ' + u.esc(n) + '">' +
          s.kolumny.map((x, m) => '<option value="' + m + '"' + (m === i ? ' selected' : '') + '>' + u.esc(etyk(x, m)) + '</option>').join('') + '</select><button class="ikonka" data-og-wyjmij="' + i + '-' + j + '" title="Usuń z rozpiski">✕</button></div>').join('') +
        '<form class="hm__dopisz" data-og-dopisz="' + i + '"><input type="text" class="pole-inline" placeholder="dopisz drużynę" aria-label="Dopisz drużynę" autocomplete="off"><button type="submit" class="btn btn--maly">+ Dopisz</button></form></div>').join('') +
      '<div class="wb__dodaj"><button class="btn btn--maly" id="og-kolumna">+ Kolumna</button>' + (s.zDanych || /^og/.test(s.id) ? '' : ' <button class="btn btn--maly" id="og-wzor">Ułóż od nowa</button>') + '</div></div>';
  }

  /* ---------- herby: panel szuka sam, organizator akceptuje albo wgrywa ----------
     ustawienia.herby[klucz] = przyjęty herb; ustawienia.herbyNowe[klucz] = {l: [{a: obraz, n: klub, z: źródło}], i}.
     Pusta lista znaczy, że niczego nie ma albo organizator odrzucił. */
  const szukane = new Map();      /* klucz → 'trwa' | 'blad' */
  const ust = () => S().stan().ustawienia = S().stan().ustawienia || {};
  const herbyDruzyn = (t) => dane(t).przyklad ? [] : Array.from(new Set(dane(t).nazwy.filter((x) => !/^\d+[A-P]$/.test(x))));

  function nowe(k, w) { ust().herbyNowe = Object.assign({}, ust().herbyNowe, { [k]: w }); S().zapisz(); }
  function pokazHerby() { const box = document.querySelector('#og-herby'), t = S().aktywnyTurniej(); if (box && t) rysujHerby(box.closest('.wy').parentNode, t, true); }
  const zapytaj = (tresc) => fetch('/api/herby', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(tresc) }).then((r) => r.json()).then((d) => { if (!d.ok) throw new Error(d.blad || 'Nie udało się poszukać herbów.'); return d.herby || []; });
  const wytnij = (l) => l.reduce((p, x) => p.then((w) => PC.obrazy.herb(x.obraz).then((o) => o ? PC.obrazy.wyslij(o).then((a) => w.concat({ a: a, n: x.nazwa, z: x.zrodlo })) : w)), Promise.resolve([]));

  /* plakat (js/plakat.js) podaje własną listę nazw i odświeża swój spis */
  function szukajHerbow(t, znowu, nazwy, odswiez) {
    const pokaz = odswiez || pokazHerby;
    const u = U(), h = ust().herby || {}, n = ust().herbyNowe || {}, miasta = {};
    S().zespolyTurnieju(t.id).forEach((z) => { miasta[u.klucz(z.klub)] = z.miejscowosc || ''; });
    const lista = (nazwy || herbyDruzyn(t)).map((x) => ({ k: u.klucz(x), klub: x, miejscowosc: miasta[u.klucz(x)] || '' }))
      .filter((x) => !h[x.k] && szukane.get(x.k) !== 'trwa' && (znowu ? !(n[x.k] && n[x.k].l.length) : !n[x.k] && !szukane.has(x.k)));
    if (!lista.length) return;
    lista.forEach((x) => szukane.set(x.k, 'trwa'));
    pokaz();
    const kolejka = lista.slice(), brak = []; let powod = '';
    const blad = (x, e) => { szukane.set(x.k, 'blad'); powod = powod || e.message; };
    const nastepny = () => {
      const x = kolejka.shift();
      if (!x) return Promise.resolve();
      return zapytaj({ klub: x.klub, miejscowosc: x.miejscowosc }).then(wytnij).then((l) => { if (l.length) { szukane.delete(x.k); nowe(x.k, { l: l, i: 0 }); } else brak.push(x); }, (e) => blad(x, e)).then(() => { pokaz(); return nastepny(); });
    };
    /* czego nie ma w bazie klubów, tego model szuka na stronach klubów */
    const paczka = () => {
      const p = brak.splice(0, 10);
      if (!p.length) return Promise.resolve();
      return zapytaj({ kluby: p.map((x) => ({ klub: x.klub, miejscowosc: x.miejscowosc })) })
        .then((w) => p.reduce((q, x, i) => q.then(() => wytnij(w[i] || [])).then((l) => { szukane.delete(x.k); nowe(x.k, { l: l, i: 0 }); }), Promise.resolve()))
        .catch((e) => p.forEach((x) => { if (szukane.get(x.k) === 'trwa') blad(x, e); })).then(() => { pokaz(); return paczka(); });
    };
    Promise.all([nastepny(), nastepny(), nastepny()]).then(paczka).then(() => { pokaz(); if (powod && znowu) u.toast(powod, 'blad'); });
  }

  function rysujHerby(root, t, sam) {
    const u = U(), box = root.querySelector('#og-herby'), n = herbyDruzyn(t), h = ust().herby || {}, prop = ust().herbyNowe || {};
    if (!n.length) { box.innerHTML = '<p class="male przygaszone">Herby wgrasz po dopisaniu drużyn.</p>'; return; }
    const doZgody = n.map(u.klucz).filter((k) => !h[k] && prop[k] && prop[k].l.length), trwa = n.some((x) => szukane.get(u.klucz(x)) === 'trwa');
    const puste = n.map(u.klucz).filter((k) => !h[k] && !(prop[k] && prop[k].l.length) && szukane.get(k) !== 'trwa');
    box.innerHTML = (doZgody.length > 1 || (puste.length && !trwa) ? '<div class="og__zgody">' + (doZgody.length > 1 ? '<button class="btn btn--maly btn--glowny" id="og-wszystkie">Akceptuj wszystkie (' + doZgody.length + ')</button>' : '') +
        (puste.length && !trwa ? '<button class="btn btn--maly" id="og-szukaj">Szukaj brakujących</button>' : '') + '</div>' : '') +
      n.map((x) => {
        const k = u.klucz(x), a = h[k], p = prop[k], c = !a && p && p.l[p.i], e = u.esc(k);
        return '<div class="og__klub' + (c ? ' is-nowy' : '') + '"><span class="og__znak">' + (a || c ? '<img src="' + u.esc(a || c.a) + '" alt="">' : '') + '</span><span class="og__kto"><b data-bez-tlumaczenia>' + u.esc(x) + '</b>' +
          (c ? '<a href="' + u.esc(c.z) + '" target="_blank" rel="noopener" data-bez-tlumaczenia>' + u.esc(c.n) + ' · ' + u.esc(c.z.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]) + '</a>' : !a && szukane.get(k) === 'trwa' ? '<small>Szukam…</small>' : !a && p ? '<small>Brak herbu</small>' : '') + '</span>' +
          '<span class="og__guziki">' + (c ? '<button class="btn btn--maly btn--glowny" data-og-zgoda="' + e + '">Akceptuj</button>' + (p.l.length > 1 ? '<button class="btn btn--maly" data-og-inny="' + e + '">Inny</button>' : '') : '') +
          '<button class="btn btn--maly" data-og-herb="' + e + '">' + (a ? 'Zmień' : 'Wgraj') + '</button>' + (a || c ? '<button class="ikonka" data-og-nie="' + e + '" title="' + (a ? 'Usuń herb' : 'Odrzuć') + '" aria-label="' + (a ? 'Usuń herb' : 'Odrzuć') + '">✕</button>' : '') + '</span></div>';
      }).join('');
    const przyjmij = (klucze) => S().zmien((db) => { const w = {}; klucze.forEach((k) => { w[k] = prop[k].l[prop[k].i].a; }); db.ustawienia.herby = Object.assign({}, db.ustawienia.herby, w); });
    const kazdy = (atr, fn) => box.querySelectorAll('[' + atr + ']').forEach((b) => { b.onclick = () => fn(b.getAttribute(atr)); });
    if (box.querySelector('#og-wszystkie')) box.querySelector('#og-wszystkie').onclick = () => przyjmij(doZgody);
    if (box.querySelector('#og-szukaj')) box.querySelector('#og-szukaj').onclick = () => szukajHerbow(t, true);
    kazdy('data-og-zgoda', (k) => przyjmij([k]));
    kazdy('data-og-inny', (k) => { nowe(k, Object.assign({}, prop[k], { i: (prop[k].i + 1) % prop[k].l.length })); pokazHerby(); });
    kazdy('data-og-nie', (k) => { if (h[k]) S().zmien((db) => { const w = Object.assign({}, db.ustawienia.herby); delete w[k]; db.ustawienia.herby = w; if (!prop[k]) nowe(k, { l: [], i: 0 }); }); else { nowe(k, { l: [], i: 0 }); pokazHerby(); } });
    kazdy('data-og-herb', (k) => PC.obrazy.wybierz({ maks: 400, logo: true }, (a) => S().zmien((db) => { db.ustawienia.herby = Object.assign({}, db.ustawienia.herby, { [k]: a[0] }); })));
    if (!sam) szukajHerbow(t);
  }

  return { tytul: 'Organizer', podtytul: 'Posiłki, zdjęcia i szatnie ułożone tak, żeby nie wchodziły w mecze', render, dokument, doHarmonogramu, posilki, stan, kolizje, szukajHerbow, szuka: (k) => szukane.get(k) === 'trwa' };
})();
