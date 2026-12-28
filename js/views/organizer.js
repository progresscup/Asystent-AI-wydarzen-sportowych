/* Widok: Organizer - rozpiski dla ekipy i trenerów: pizza, obiady, kolacje, aquapark, zdjęcia, szatnie, transporty.
   Panel sam rozdziela drużyny na tury tak, żeby nie wypadały w czasie meczu
   ani innej rozpiski. Sekcja bez poprawek liczy się z danych za każdym razem, poprawiona trzyma układ organizatora.
   Zapis: turniej.organizer = {lista: [id], sekcje: {id: {tytul, kolumny: [{godz, nazwa, blok, d: [drużyny]}], ...}}}. */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.organizer = (function () {
  const U = () => PC.util;
  const S = () => PC.store;
  const K = () => PC.uklad;
  const L = () => PC.slajdy;

  let otwarta = '';

  /* czas: ile minut zajmuje drużynie, dzien: 0 pierwszy dzień, -1 dzień przed, 1 ostatni */
  const SEKCJE = {
    pizza: { tytul: 'Pizza', slowo: 'Pizza', dzien: -1, czas: 30, godz: ['19:30', '20:00', '20:30'], dwaDni: true },
    obiad: { tytul: 'Obiady', slowo: 'Obiad', dzien: 0, czas: 30, godz: ['12:00', '12:20', '12:40', '13:00', '13:20', '13:40'] },
    kolacja: { tytul: 'Kolacje', slowo: 'Kolacja', dzien: 0, czas: 30, godz: ['17:30', '18:00', '19:10', '19:30', '19:50'], dwaDni: true },
    aquapark: { tytul: 'Aquapark', slowo: 'Aquapark', dzien: 0, czas: 60, godz: ['15:00', '16:00', '19:30', '19:50', '20:20'], dwaDni: true },
    zdjecia: { tytul: 'Zdjęcia', slowo: '', dzien: 0, czas: 10 },
    obiad2: { tytul: 'Obiad niedziela', slowo: 'Obiad', dzien: 1, czas: 30, godz: ['12:00', '12:20', '12:40', '13:00', '13:20', '13:40'], dwaDni: true },
    szatnie: { tytul: 'Podział szatni', typ: 'szatnie' },
    transport: { tytul: 'Transporty', slowo: '', typ: 'transport', dodatkowa: true }
  };

  const krotko = (n) => String(n || '').replace(/^Grupa (\S{1,2}), (\d+)\. miejsce$/, '$2$1');

  /* ---------- dane turnieju ---------- */

  function dane(t) {
    const p = PC.widoki.harmonogram.plan(t), zapisane = S().stan().mecze.filter((m) => m.turniejId === t.id && m.godzina);
    const lista = K().sortuj(t, zapisane.length ? zapisane : p.nazwy.length > 1 ? K().uloz(p).mecze : []), dni = K().dni(t), u = U();
    const dnia = (i) => { const d = dni[i]; return lista.filter((m) => !m.dzien || u.klucz(m.dzien) === u.klucz(d.dzien)); };
    /* godziny meczów drużyny; miejsca z grup („Grupa A, 1. miejsce”) liczą się jak drużyny */
    const graja = (l) => { const w = {}; l.forEach((m) => [m.zespolA, m.zespolB].forEach((n) => { const k = krotko(n); (w[k] = w[k] || []).push(K().minuty(m.godzina)); })); return w; };
    const pierwszy = dnia(0), ostatni = dni.length > 1 ? dnia(dni.length - 1) : [];
    const kolej = K().grupy(pierwszy.length ? pierwszy : lista).reduce((a, g) => a.concat(g.druzyny.map(krotko)), []), nazwy = Array.from(new Set(kolej.concat(p.nazwy)));
    const drugie = Array.from(new Set(ostatni.reduce((a, m) => a.concat(krotko(m.zespolA), krotko(m.zespolB)), []))).filter((n) => zapisane.length && nazwy.indexOf(n) !== -1 || /^\d+[A-P]$/.test(n))
      .sort((a, b) => a.localeCompare(b, 'pl', { numeric: true }));
    const miejsca = drugie.filter((n) => /^\d+[A-P]$/.test(n));      /* znane są tylko miejsca z grup, więc one zastępują nazwy */
    return { p: p, zapisane: zapisane.length > 0, ramy: PC.widoki.harmonogram.planRamowy(t, lista), ileDni: dni.length, dwaDni: dni.length > 1, nazwy: nazwy, drugie: miejsca.length ? miejsca : drugie, mecz: p.mecz, dzien: { '0': graja(pierwszy), '1': graja(ostatni) }, przyklad: p.przyklad && !zapisane.length };
  }

  /* ---------- propozycja ---------- */

  /* Każda drużyna trafia do tury, która nie koliduje z jej meczem ani z tym, co już ma tego dnia; przy równym wyborze do najmniej licznej. */
  function rozdziel(kto, godziny, czas, graja, mecz, zajete, nowe) {
    const kol = godziny.map((g) => ({ godz: g, nazwa: '', d: [] })), zapas = Math.ceil(kto.length / godziny.length) + 1;
    const wolne = (n, g) => { const m = K().minuty(g); return (graja[n] || []).every((x) => m + czas <= x - 10 || m >= x + mecz + 5) && (zajete[n] || []).every((z) => m + czas <= z[0] || m >= z[1]); };
    const opcje = kto.map((n) => ({ n: n, o: kol.filter((k) => wolne(n, k.godz)) })).sort((a, b) => a.o.length - b.o.length);
    opcje.forEach((x) => {
      let o = x.o.filter((k) => k.d.length < zapas);
      if (!o.length && nowe) {      /* brak miejsca: dochodzi późniejsza tura */
        const g = K().minuty(kol[kol.length - 1].godz) + 30;
        if (g <= 1290 && wolne(x.n, K().godzina(g))) { const nk = { godz: K().godzina(g), nazwa: '', d: [] }; kol.push(nk); opcje.forEach((y) => { if (wolne(y.n, nk.godz)) y.o.push(nk); }); o = [nk]; }
      }
      const k = (o.length ? o : x.o.length ? x.o : kol).reduce((a, b) => b.d.length < a.d.length ? b : a);
      k.d.push(x.n); const m = K().minuty(k.godz); (zajete[x.n] = zajete[x.n] || []).push([m, m + czas]);
    });
    kol.forEach((k) => k.d.sort((a, b) => kto.indexOf(a) - kto.indexOf(b)));
    return kol;
  }
  const poRowno = (kto, ile) => Array.from({ length: ile }, (_, i) => kto.slice(Math.round(i * kto.length / ile), Math.round((i + 1) * kto.length / ile)));

  /* Godziny posiłków z planu ramowego w Harmonogramie, gdy organizator je tam poprawił: „12:00 - 14:00 Obiad” dzieli się na tury,
     a lista godzin po przecinku to gotowe tury. Zwraca [[godziny], ...], po jednym wpisie na linię planu. */
  function zPlanu(t, d, id) {
    const s = SEKCJE[id], x = d.ramy.find((r) => r.id === (s.dzien < 0 ? 'przed' : 'd' + (s.dzien ? d.ileDni - 1 : 0)));
    if (!x || x.zDanych) return [];
    return x.tekst.split('\n').filter((l) => new RegExp(s.slowo, 'i').test(l)).map((l) => {
      const g = (l.match(/\d{1,2}:\d{2}/g) || []).map(K().minuty).filter((m) => m !== null), ile = (s.godz || []).length;
      if (g.length === 2 && /\d\s*[-–]\s*\d/.test(l)) {
        const krok = Math.max(20, Math.floor((g[1] - g[0] - 20) / Math.max(1, ile - 1) / 10) * 10), w = [];
        for (let m = g[0]; m <= g[1] - 20 && w.length < ile; m += krok) w.push(m);
        return (w.length ? w : [g[0]]).map(K().godzina);
      }
      return (g.length === 1 ? Array.from({ length: Math.min(ile, 4) }, (_, i) => g[0] + i * 20) : g).filter((m) => m < 1440).map(K().godzina);
    }).filter((g) => g.length);
  }

  function propozycja(t) {
    const d = dane(t), tury = (id) => zPlanu(t, d, id)[0] || SEKCJE[id].godz, w = {}, zajete = {}, moje = (t.organizer || {}).sekcje || {}, zespoly = S().zespolyTurnieju(t.id).filter((z) => z.status !== 'Rezygnacja');
    /* ręcznie poprawione rozpiski też zajmują drużynom czas */
    ['obiad', 'kolacja', 'aquapark'].forEach((id) => (moje[id] ? moje[id].kolumny : []).forEach((k) => { const m = K().minuty(k.godz); if (m !== null) k.d.forEach((n) => (zajete[n] = zajete[n] || []).push([m, m + SEKCJE[id].czas])); }));
    const zPiatku = zespoly.filter((z) => z.przyjazd === 'Od piątku').map((z) => z.klub).filter((n) => d.nazwy.indexOf(n) !== -1);
    w.pizza = { kolumny: poRowno(zPiatku, tury('pizza').length).map((x, i) => ({ godz: tury('pizza')[i], nazwa: 'Tura ' + (['I', 'II', 'III', 'IV', 'V', 'VI'][i] || i + 1), d: x })) };
    if (d.p.zmiany) {      /* jedni jedzą przed swoją zmianą, drudzy po niej */
      const lit = K().LITERY.slice(0, d.p.ile), pol = lit.slice(0, Math.ceil(d.p.ile / 2)), g = {}, wp = zPlanu(t, d, 'obiad'), od = wp[1] ? K().minuty(wp[1][0]) : K().minuty(d.p.zmianaOd), wcz = wp[0] ? K().minuty(wp[0][0]) : 720;
      Object.keys(d.p.druzyny).forEach((n) => { g[n] = d.p.druzyny[n]; });
      K().grupy(S().stan().mecze.filter((m) => m.turniejId === t.id)).forEach((x) => x.druzyny.forEach((n) => { g[n] = x.nazwa; }));
      const rano = d.nazwy.filter((n) => pol.indexOf(g[n]) !== -1), potem = d.nazwy.filter((n) => pol.indexOf(g[n]) === -1);
      w.obiad = { kolumny: rozdziel(potem, [wcz, wcz + 30, wcz + 60].map(K().godzina), 30, d.dzien[0], d.mecz, zajete).map((k) => Object.assign(k, { blok: 0 }))
        .concat(rozdziel(rano, [od, od + 20, od + 40].map(K().godzina), 30, d.dzien[0], d.mecz, zajete).map((k) => Object.assign(k, { blok: 1 }))) };
    } else w.obiad = { kolumny: rozdziel(d.nazwy, tury('obiad').slice(0, Math.max(2, Math.min(6, Math.ceil(d.nazwy.length / 5)))), 30, d.dzien[0], d.mecz, zajete) };
    ['kolacja', 'aquapark'].forEach((id) => { w[id] = { kolumny: rozdziel(d.nazwy, tury(id), SEKCJE[id].czas, d.dzien[0], d.mecz, zajete, true) }; });
    w.zdjecia = { kolumny: (moje.obiad || w.obiad).kolumny.map((k) => ({ godz: k.godz, nazwa: 'Przed obiadem', d: k.d.slice() })) };
    w.obiad2 = { kolumny: rozdziel(d.drugie, tury('obiad2'), 30, d.dzien[1], d.mecz, {}) };
    w.szatnie = { kolumny: poRowno(d.nazwy, 5).map((x, i) => ({ godz: '', miejsce: ['Dół', 'Dół', 'Góra', 'Góra', 'Basen'][i], nazwa: ['Szatnia I', 'Szatnia II', 'Szatnia I', 'Szatnia II', 'Box'][i], d: x })) };
    const obiekty = Array.from(new Set(zespoly.map((z) => z.nocleg).filter((x) => x && x !== 'Do ustalenia' && x !== 'Bez noclegu')));
    w.transport = { kolumny: (obiekty.length ? obiekty : ['Hotel']).map((o) => ({ godz: '', nazwa: o, d: zespoly.filter((z) => z.nocleg === o).map((z) => z.klub) })) };
    return { sekcje: w, dane: d };
  }

  const ktoW = (id, d) => id === 'obiad2' ? d.drugie : d.nazwy;
  /* Poprawiona rozpiska idzie za harmonogramem: drużyna, która z niego wypadła, znika, nowa wchodzi do najmniej licznej wolnej tury. */
  function dopasuj(id, s, d) {
    if (!s || !s.znane || !SEKCJE[id]) return s;
    const kto = ktoW(id, d), nowe = id === 'pizza' || id === 'transport' ? [] : kto.filter((n) => s.znane.indexOf(n) === -1), stare = s.znane.filter((n) => kto.indexOf(n) === -1);
    if (!nowe.length && !stare.length || !s.kolumny.length) return s;
    const kol = s.kolumny.map((k) => Object.assign({}, k, { d: k.d.filter((n) => stare.indexOf(n) === -1) })), b = SEKCJE[id], graja = b.dzien >= 0 ? d.dzien[b.dzien] : {};
    nowe.filter((n) => !kol.some((k) => k.d.indexOf(n) !== -1)).forEach((n) => {
      const wolne = kol.filter((k) => { const m = K().minuty(k.godz); return m === null || (graja[n] || []).every((x) => m + b.czas <= x || m >= x + d.mecz); });
      (wolne.length ? wolne : kol).reduce((x, y) => y.d.length < x.d.length ? y : x).d.push(n);
    });
    return Object.assign({}, s, { kolumny: kol });
  }

  function stan(t) {
    const q = propozycja(t), o = t.organizer || {}, moje = Object.assign({}, o.sekcje);
    Object.keys(moje).forEach((id) => { moje[id] = dopasuj(id, moje[id], q.dane); });
    const lista = (o.lista || []).filter((id) => SEKCJE[id] || /^og/.test(id)), domyslna = Object.keys(SEKCJE).filter((id) => { const s = SEKCJE[id]; return !s.dodatkowa && (!s.dwaDni || q.dane.dwaDni) && (id !== 'pizza' || q.sekcje.pizza.kolumny.some((k) => k.d.length)); });
    return { dane: q.dane, lista: (o.lista ? lista : domyslna).map((id) => { const b = SEKCJE[id] || { tytul: 'Rozpiska', slowo: '', dzien: 0, czas: 30 };
      return Object.assign({ id: id, tytul: b.tytul, typ: b.typ || 'tabela', slowo: b.slowo || '', dzien: b.dzien, czas: b.czas, zDanych: !moje[id] }, q.sekcje[id] || { kolumny: [] }, moje[id]); }) };
  }

  /* drużyny, którym tura wypada w czasie meczu */
  function kolizje(s, d) {
    if (s.typ !== 'tabela' || s.dzien === undefined || s.dzien < 0) return [];
    const w = [];
    s.kolumny.forEach((k) => { const m = K().minuty(k.godz); if (m !== null) k.d.forEach((n) => (d.dzien[s.dzien][n] || []).forEach((x) => { if (m < x + d.mecz && m + Math.min(s.czas, 20) > x) w.push(n + ': ' + k.godz + ', a mecz o ' + K().godzina(x)); })); });
    return w;
  }

  /* ---------- strony ---------- */

  const RZYM = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  /* „Tura I, II…” numeruje się sama po dodaniu i usunięciu kolumny */
  const numeruj = (k) => { k.kolumny.forEach((x, i) => { if (/^Tura [IVX\d]+$/.test(x.nazwa || '')) x.nazwa = 'Tura ' + (RZYM[i] || i + 1); }); };
  const glowa = (s, k) => [s.slowo && !k.nazwa ? s.slowo : k.nazwa, k.godz].filter(Boolean).join(' ') || ' ';

  function bloki(s) {
    const kol = s.kolumny.filter((k) => k.d.length || k.godz), w = [];
    kol.forEach((k) => { const b = k.blok || 0; (w[b] = w[b] || []).push({ glowa: glowa(s, k), d: k.d, nr: s.kolumny.indexOf(k) }); });
    return w.filter(Boolean);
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
      miejsca.forEach((m) => {
        const w = jedn * m.k.length;
        if (m.n) el.push(l.haslo(x, 178, w, 120, 82, m.n.toUpperCase(), CZ));
        m.k.forEach((k, i) => {
          const kx = x + i * jedn, w2 = Math.ceil(k.d.length / 2) > 5 || k.d.length > 5 ? 2 : 1, rz = Math.ceil(k.d.length / w2), h = Math.min(104, 335 / Math.max(1, rz)), d = Math.min(62, h - 32), cw = (jedn - 16) / w2;
          el.push(l.haslo(kx, 302, jedn, 56, 34, String(k.nazwa).toUpperCase(), CZ));
          cele.push({ x: kx, y: 300, w: jedn, h: 420, k: kol.indexOf(k), j: -1 });
          k.d.forEach((n, j) => { const cx = kx + 8 + j % w2 * cw, cy = 380 + Math.floor(j / w2) * h, a = [l.ak(n)];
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

  /* rozpiski do harmonogramu: dzień 0 albo 1 */
  function doHarmonogramu(t, dzien) {
    const l = stan(t).lista.filter((s) => s.typ === 'tabela' && (dzien ? s.dzien === 1 : s.dzien === 0));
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

  function zapisz(t, z) { S().aktualizujCicho('turnieje', t.id, { organizer: Object.assign({}, t.organizer, z) }); }
  /* sekcja przechodzi na układ organizatora dopiero przy pierwszej zmianie */
  function zmienSekcje(t, s, fn) {
    const { zDanych, id, typ, dzien, czas, slowo, ...reszta } = s, k = JSON.parse(JSON.stringify(reszta));
    fn(k);
    const q = stan(t), lista = q.lista.map((x) => x.id);
    k.znane = ktoW(id, q.dane).slice();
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
      Object.keys(SEKCJE).filter((id) => !l.some((s) => s.id === id)).map((id) => ' <button class="btn btn--maly" data-og-dodaj="' + id + '">+ ' + SEKCJE[id].tytul + '</button>').join('') + '</div>';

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
    ed.querySelector('#og-kolumna').onclick = () => zmien((k) => { const o = k.kolumny[k.kolumny.length - 1] || {}; k.kolumny.push({ godz: o.godz ? K().godzina((K().minuty(o.godz) + 30) % 1440) : '', nazwa: o.nazwa || '', miejsce: o.miejsce, blok: o.blok, d: [] }); numeruj(k); });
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
      '<div class="wb__dodaj"><button class="btn btn--maly" id="og-kolumna">+ Kolumna</button>' + (s.zDanych || !SEKCJE[s.id] ? '' : ' <button class="btn btn--maly" id="og-wzor">Ułóż od nowa</button>') + '</div></div>';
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

  function szukajHerbow(t, znowu) {
    const u = U(), h = ust().herby || {}, n = ust().herbyNowe || {}, miasta = {};
    S().zespolyTurnieju(t.id).forEach((z) => { miasta[u.klucz(z.klub)] = z.miejscowosc || ''; });
    const lista = herbyDruzyn(t).map((x) => ({ k: u.klucz(x), klub: x, miejscowosc: miasta[u.klucz(x)] || '' }))
      .filter((x) => !h[x.k] && szukane.get(x.k) !== 'trwa' && (znowu ? !(n[x.k] && n[x.k].l.length) : !n[x.k] && !szukane.has(x.k)));
    if (!lista.length) return;
    lista.forEach((x) => szukane.set(x.k, 'trwa'));
    pokazHerby();
    const kolejka = lista.slice(), brak = []; let powod = '';
    const blad = (x, e) => { szukane.set(x.k, 'blad'); powod = powod || e.message; };
    const nastepny = () => {
      const x = kolejka.shift();
      if (!x) return Promise.resolve();
      return zapytaj({ klub: x.klub, miejscowosc: x.miejscowosc }).then(wytnij).then((l) => { if (l.length) { szukane.delete(x.k); nowe(x.k, { l: l, i: 0 }); } else brak.push(x); }, (e) => blad(x, e)).then(() => { pokazHerby(); return nastepny(); });
    };
    /* czego nie ma w bazie klubów, tego model szuka na stronach klubów */
    const paczka = () => {
      const p = brak.splice(0, 10);
      if (!p.length) return Promise.resolve();
      return zapytaj({ kluby: p.map((x) => ({ klub: x.klub, miejscowosc: x.miejscowosc })) })
        .then((w) => p.reduce((q, x, i) => q.then(() => wytnij(w[i] || [])).then((l) => { szukane.delete(x.k); nowe(x.k, { l: l, i: 0 }); }), Promise.resolve()))
        .catch((e) => p.forEach((x) => { if (szukane.get(x.k) === 'trwa') blad(x, e); })).then(() => { pokazHerby(); return paczka(); });
    };
    Promise.all([nastepny(), nastepny(), nastepny()]).then(paczka).then(() => { pokazHerby(); if (powod && znowu) u.toast(powod, 'blad'); });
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

  return { tytul: 'Organizer', podtytul: 'Posiłki, zdjęcia i szatnie ułożone tak, żeby nie wchodziły w mecze', render, dokument, doHarmonogramu, stan, kolizje };
})();
