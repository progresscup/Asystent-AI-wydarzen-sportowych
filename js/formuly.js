/* Panel turniejowy
   formuly.js - formuły turnieju rozpisane z arkusza „Harmonogramy turniejowe”.

   Formuła mówi, na ile grup dzielą się drużyny i jakie mecze grają potem. Układa je js/uklad-meczow.js,
   wybiera się je w Harmonogramie, a opis systemu rozgrywek trafia do regulaminu.
   `mozna(n)` mówi, przy ilu drużynach formuła ma sens. LISTA to układy sprawdzone na turniejach: boiska, długość meczu
   i liczba dni dla `wz` drużyn. Dla konkretnej liczby drużyn `dopasuj` bierze stamtąd punkt wyjścia i sprawdza układarką,
   przy ilu boiskach i minutach wszystkie mecze mieszczą się w godzinach turnieju.
   Miejsca zapisuje się jako {g: 'A', m: 1}, a w drabince jako {zw: kod} i {pr: kod}. */

window.PC = window.PC || {};

PC.formuly = (function () {
  const L = 'ABCDEFGH'.split('');
  const x = (s) => ({ g: s.slice(-1), m: parseInt(s, 10) });      /* '1A' */
  const l = (s) => s.split(' ').map(x);
  const poRowno = (n, ile) => Array.from({ length: ile }, (_, i) => Math.floor(n / ile) + (i < n % ile ? 1 : 0));

  /* ---------- klocki ---------- */

  function kazdy(kto) {
    const d = kto.slice(), pary = [];
    if (d.length % 2) d.push(null);
    for (let r = 0; r < d.length - 1; r++) {
      for (let i = 0; i < d.length / 2; i++) { const a = d[i], b = d[d.length - 1 - i]; if (a && b) pary.push({ a: a, b: b, runda: r }); }
      d.splice(1, 0, d.pop());
    }
    return pary;
  }
  const grupa = (nazwa, kto) => kto.length < 2 ? [] : kazdy(kto).map((m) => ({ kod: '', faza: 'Grupa finałowa', grupa: nazwa, a: m.a, b: m.b, runda: m.runda, etap: 0 }));
  const oMiejsce = (od, a, b) => ({ kod: '', faza: od === 1 ? 'Finał' : 'O ' + od + '. miejsce', a: a, b: b, etap: od === 1 ? 3 : od === 3 ? 2 : 1 });
  /* pierwsza z grupy A z pierwszą z grupy B i tak dalej */
  const parami = (a, b, ile, od) => Array.from({ length: ile }, (_, i) => oMiejsce(od + 2 * i, { g: a, m: i + 1 }, { g: b, m: i + 1 }));

  /* drabinka, w której przegrani grają dalej, więc każda drużyna kończy meczem o miejsce */
  function drabinka(pary, od) {
    const n = pary.length;
    if (n === 1) return [oMiejsce(od, pary[0][0], pary[0][1])];
    const faza = od === 1 ? { 8: '1/8 finału', 4: 'Ćwierćfinał', 2: 'Półfinał' }[n] : 'O miejsca ' + od + '-' + (od + 2 * n - 1);
    const kod = (i) => (od === 1 ? faza.toLowerCase() : 'mecz o ' + od + '-' + (od + 2 * n - 1)) + ' nr ' + (i + 1), w = [], p = [];
    for (let i = 0; i < n; i += 2) { w.push([{ zw: kod(i) }, { zw: kod(i + 1) }]); p.push([{ pr: kod(i) }, { pr: kod(i + 1) }]); }
    return pary.map((q, i) => ({ kod: kod(i), faza: faza, a: q[0], b: q[1], etap: 0 })).concat(drabinka(w, od), drabinka(p, od + n));
  }
  /* ---------- formuły ---------- */

  const F = {
    1: { nazwa: 'Liga, każdy z każdym', mozna: (n) => n >= 3 && n <= 12, grupy: (n) => [n], fazy: () => [] },
    2: { nazwa: 'Liga i półfinały', mozna: (n) => n >= 5 && n <= 10, grupy: (n) => [n], pierwszego: 20, fazy: (r) => drabinka([l('1A 4A'), l('2A 3A')], 1)
      .concat(r.A >= 8 ? drabinka([l('5A 8A'), l('6A 7A')], 5) : r.A > 5 ? [oMiejsce(5, x('5A'), x('6A'))] : [], r.A > 9 ? [oMiejsce(9, x('9A'), x('10A'))] : []) },
    9: { nazwa: '2 grupy i mecz o miejsce', mozna: (n) => n >= 6 && n <= 20, grupy: (n) => poRowno(n, 2), fazy: (r) => parami('A', 'B', Math.min(r.A, r.B), 1) }
  };

  const W = (id, nr, od, dop, wz, boiska, mecz, przerwa, dni, inne) => Object.assign({ id: id, rodzaj: String(nr), nr: nr, od: od, do: dop, wz: wz, boiska: boiska, mecz: mecz, przerwa: przerwa, dni: dni, format: boiska > 2 ? '6v6, 7v7' : '9v9, 11v11' }, F[nr], inne);
  const LISTA = [
    W('1a', 1, 4, 6, 6, 2, 26, 4, 2, { rodzaj: '1r', nazwa: 'Liga z rewanżem', rewanz: 'A', mozna: (n) => n >= 3 && n <= 6 }),
    W('1b', 1, 7, 8, 8, 2, 30, 5, 2),
    W('1c', 1, 9, 10, 10, 3, 22, 3, 2),
    W('2', 2, 8, 8, 8, 2, 26, 4, 2),
    W('9', 9, 15, 19, 18, 2, 22, 3, 2),
    W('9j', 9, 15, 16, 16, 3, 18, 2, 1)
  ];
  /* formuly-pelne.js dokłada tu kolejne; LISTA stoi w kolejności numerów */
  function dodaj(formuly, warianty) {
    Object.assign(F, formuly);
    warianty.forEach((w) => LISTA.push(W.apply(null, w)));
    LISTA.sort((a, b) => a.nr - b.nr);
  }
  const wez = (id) => LISTA.find((f) => f.id === id) || null;

  /* ---------- wyliczenia ---------- */

  const rozmiary = (f, n) => f.grupy(n).reduce((w, ile, i) => { w[L[i]] = ile; return w; }, {});
  const fazy = (f, r) => f.fazy(r);
  const rewanz = (f, g) => String(f.rewanz || '').indexOf(g) !== -1;

  /* ile meczów zagra drużyna: [najmniej, najwięcej] */
  function spotkania(f, n) {
    const r = rozmiary(f, n), mecze = fazy(f, r), klucz = (z) => z.zw ? 'k' + z.zw : z.pr ? 'k' + z.pr : z.g + '|' + z.m;
    const dalej = (k) => {
      const moje = mecze.filter((m) => klucz(m.a) === k || klucz(m.b) === k), g = moje.length && moje[0].grupa;
      if (!moje.length) return [0, 0];
      const nast = g ? Array.from({ length: moje.length + 1 }, (_, i) => dalej(g + '|' + (i + 1))) : moje[0].kod ? [dalej('k' + moje[0].kod)] : [[0, 0]], ile = g ? moje.length : 1;
      return [ile + Math.min.apply(null, nast.map((v) => v[0])), ile + Math.max.apply(null, nast.map((v) => v[1]))];
    };
    const w = [];
    Object.keys(r).forEach((g) => { for (let m = 1; m <= r[g]; m++) { const d = dalej(g + '|' + m), b = (r[g] - 1) * (rewanz(f, g) ? 2 : 1); w.push([b + d[0], b + d[1]]); } });
    return [Math.min.apply(null, w.map((v) => v[0])), Math.max.apply(null, w.map((v) => v[1]))];
  }

  const pasuje = (f, n) => f.mozna(n);

  /* ---------- dopasowanie do liczby drużyn ----------
     w: {dni: [{dzien, od, do}], format, boiska, zasady}. Zasady (wszystkie nieobowiązkowe): boiska, mecz, meczMin, meczMax, przerwa,
     spotkaniaMin, spotkaniaMax, minutyMin, minutyMax, grupy, final, rewanz, odpoczynek (bez meczów po sobie). */
  const NAJKROTSZY = 10;
  const przerwaDo = (mecz) => mecz >= 30 ? 5 : mecz >= 24 ? 4 : mecz >= 20 ? 3 : 2;
  const pamiec = new Map();

  function uklad(f, n, w, boiska, mecz, przerwa, zOdpoczynkiem) {
    const r = rozmiary(f, n), druzyny = {};
    let nr = 0;
    Object.keys(r).forEach((g) => { for (let i = 0; i < r[g]; i++) druzyny['Drużyna ' + (++nr)] = g; });
    return PC.uklad.sprawdz({ formula: f.id, druzyny: druzyny, dni: w.dni, boiska: boiska, mecz: mecz, przerwa: przerwa, odpoczynek: zOdpoczynkiem ? mecz + 2 * przerwa : przerwa, finaly: 'formula', oMiejsca: true, zmiany: false });
  }

  /* najdłuższy mecz, przy którym wszystko się mieści; najpierw z wolnym terminem między meczami drużyny, potem bez */
  function dobierz(f, n, w, boiska, zakres, z) {
    const krok = (mecz, wolne) => { const p = z.przerwa === undefined ? przerwaDo(mecz) : z.przerwa, u = uklad(f, n, w, boiska, mecz, p, wolne); return u.zostalo ? null : { mecz: mecz, przerwa: p, wolne: wolne, u: u }; };
    for (const wolne of z.odpoczynek ? [true] : [true, false]) {
      let a = zakres[0], b = zakres[1], naj = krok(b, wolne);
      if (naj) return naj;
      b--;
      while (a <= b) { const s = Math.ceil((a + b) / 2), q = krok(s, wolne); if (q) { naj = q; a = s + 1; } else b = s - 1; }
      if (naj) return naj;
    }
    return null;
  }

  function jeden(rodzaj, n, w) {
    const z = w.zasady || {}, dni = Math.min(2, w.dni.length), warianty = LISTA.filter((f) => f.rodzaj === rodzaj);
    const daleko = (f) => (f.dni === dni ? 0 : 1000) + (w.format && f.format.split(', ').indexOf(w.format) === -1 ? 100 : 0) + (n >= f.od && n <= f.do ? 0 : 50) + Math.abs(f.wz - n);
    const f = warianty.slice().sort((a, b) => daleko(a) - daleko(b))[0];
    if (!f.mozna(n)) return null;
    const r = rozmiary(f, n), mecze = fazy(f, r), sp = spotkania(f, n);
    if (z.grupy && Object.keys(r).length !== z.grupy) return null;
    if (z.final && !mecze.some((m) => m.faza === 'Finał')) return null;
    if (z.rewanz === true && !f.rewanz || z.rewanz === false && f.rewanz) return null;
    if (sp[0] < (z.spotkaniaMin || 0) || sp[1] > (z.spotkaniaMax || Infinity)) return null;
    const tenDzien = warianty.filter((x) => x.dni === f.dni && x.boiska === f.boiska);
    let maks = z.mecz || z.meczMax || Math.max.apply(null, tenDzien.map((x) => x.mecz)), min = z.mecz || z.meczMin || Math.min(NAJKROTSZY, maks);
    if (z.meczMin && !z.meczMax && !z.mecz) maks = Math.max(maks, min);
    if (z.minutyMax) maks = Math.min(maks, Math.floor(z.minutyMax / sp[1]));
    if (z.minutyMin) { min = Math.max(min, Math.ceil(z.minutyMin / sp[0])); if (!z.mecz && !z.meczMax && !z.minutyMax) maks = Math.max(maks, min); }
    if (min > maks || min < 1) return null;
    const stale = z.boiska || w.boiska;
    let d = null, boiska = stale || f.boiska;
    for (let i = 0; !d && i < (stale ? 1 : 3); i++) { boiska = (stale || f.boiska) + i; d = dobierz(f, n, w, boiska, [min, maks], z); }
    if (!d) return null;
    const ost = d.u.mecze.reduce((a, m) => { const t = w.dni.findIndex((x) => x.dzien === m.dzien) * 1440 + PC.uklad.minuty(m.godzina); return t > a.t ? { t: t, m: m } : a; }, { t: -1 });
    return { id: f.id, rodzaj: rodzaj, nr: f.nr, nazwa: f.nazwa, format: f.format, n: n, grupy: Object.keys(r).map((g) => r[g]), boiska: boiska, mecz: d.mecz, przerwa: d.przerwa, poSobie: !d.wolne,
      spotkania: sp, minuty: sp.map((s) => s * d.mecz), mecze: d.u.mecze.length, dzien: ost.m.dzien, koniec: PC.uklad.godzina(ost.t % 1440 + d.mecz), ocena: daleko(f) };
  }

  /* wszystkie formuły, które da się zagrać przy tej liczbie drużyn, od najlepiej sprawdzonej */
  function dopasuj(n, w) {
    const k = JSON.stringify([n, w.dni.map((d) => [d.dzien, d.od, d.do]), w.format || '', w.boiska || 0, w.zasady || {}, LISTA.length]);
    if (!pamiec.has(k)) {
      if (pamiec.size > 120) pamiec.delete(pamiec.keys().next().value);
      pamiec.set(k, Array.from(new Set(LISTA.map((f) => f.rodzaj))).map((x) => jeden(x, n, w)).filter(Boolean).sort((a, b) => a.poSobie - b.poSobie || a.ocena - b.ocena || a.nr - b.nr));
    }
    return pamiec.get(k);
  }

  /* system rozgrywek do regulaminu */
  function zasady(f, r) {
    const g = Object.keys(r), mecze = fazy(f, r), w = [], opis = (z) => z.m + '. miejsce ' + (g.length === 1 ? 'w tabeli' : g.indexOf(z.g) !== -1 ? 'grupy ' + z.g : z.g);
    const rew = g.filter((k) => rewanz(f, k));
    w.push((g.length > 1 ? 'Drużyny grają w ' + g.length + ' grupach ' + g[0] + '-' + g[g.length - 1] + ', w grupie każdy z każdym' : 'Drużyny grają każdy z każdym') +
      (!rew.length ? '.' : rew.length === g.length ? ', mecz i rewanż.' : ', w grupie ' + rew.join(' i ') + ' z rewanżem.'));
    const nazwy = Array.from(new Set(mecze.map((m) => m.grupa).filter(Boolean)));
    const pierwsze = mecze.filter((m) => m.kod && m.a.g && m.b.g);
    if (pierwsze.length) {
      w.push('Potem drużyny grają w drabince:');
      pierwsze.forEach((m) => w.push('- ' + (/^O /.test(m.faza) ? m.faza.charAt(0).toLowerCase() + m.faza.slice(1) : m.faza.toLowerCase()) + ': ' + opis(m.a) + ' - ' + opis(m.b)));
      w.push('Zwycięzcy grają dalej o wyższe miejsca, przegrani o niższe. Każda drużyna z drabinki kończy turniej meczem o miejsce.');
    }
    if (nazwy.length) {
      w.push((pierwsze.length ? 'Pozostałe drużyny' : 'Potem drużyny') + ' grają w ' + (nazwy.length > 1 ? 'nowych grupach' : 'nowej grupie') + ', każdy z każdym bez rewanżów:');
      nazwy.forEach((k) => {
        const kto = [];
        mecze.filter((m) => m.grupa === k).forEach((m) => [m.a, m.b].forEach((z) => { if (!kto.some((y) => y.g === z.g && y.m === z.m)) kto.push(z); }));
        w.push('- ' + k + ': ' + kto.sort((a, b) => a.g.localeCompare(b.g) || a.m - b.m).map(opis).join(', '));
      });
    }
    const oM = mecze.filter((m) => !m.kod && !m.grupa && m.a.g && m.b.g);
    if (oM.length) {
      w.push('Na koniec mecze o miejsca:');
      oM.sort((a, b) => (a.faza === 'Finał' ? 1 : parseInt(a.faza.slice(2), 10)) - (b.faza === 'Finał' ? 1 : parseInt(b.faza.slice(2), 10)))
        .forEach((m) => w.push('- mecz o ' + (m.faza === 'Finał' ? '1.' : parseInt(m.faza.slice(2), 10) + '.') + ' miejsce: ' + opis(m.a) + ' - ' + opis(m.b)));
    }
    if (pierwsze.length || oM.length) w.push('Przy remisie w ' + (pierwsze.length ? 'drabince i w ' : '') + 'meczu o miejsce decydują rzuty karne.');
    if (nazwy.length && !oM.length || !mecze.length) w.push('O miejscach decyduje tabela.');
    return w.join('\n');
  }

  /* ---------- opis zdaniami: karta formuły i symulacja ----------
     f: wynik dopasuj(), n: liczba drużyn. Zwraca {tytul, przebieg, liczby}; wszystko policzone dla tej liczby drużyn. */
  function opis(f, n, dni) {
    const F = wez(f.id), r = rozmiary(F, n), g = Object.keys(r), mecze = fazy(F, r), od = (k, a, b, c) => k === 1 ? a : k % 10 > 1 && k % 10 < 5 && (k % 100 < 12 || k % 100 > 14) ? b : c;
    const ZEN = ['', 'jedna', 'dwie', 'trzy', 'cztery', 'pięć', 'sześć', 'siedem', 'osiem'], ILU = ['', 'jednej', 'dwóch', 'trzech', 'czterech', 'pięciu', 'sześciu', 'siedmiu', 'ośmiu'];
    const PO = ['', 'jednej', 'dwie', 'trzy', 'cztery', 'pięć', 'sześć', 'siedem', 'osiem', 'dziewięć', 'dziesięć'], KTORE = ['', 'pierwsze', 'drugie', 'trzecie', 'czwarte', 'piąte', 'szóste', 'siódme', 'ósme', 'dziewiąte', 'dziesiąte'];
    const duza = (x) => x.charAt(0).toUpperCase() + x.slice(1), lacz = (l) => l.length > 1 ? l.slice(0, -1).join(', ') + ' i ' + l[l.length - 1] : l.join('');
    const zakres = (l) => l.length === 1 ? String(l[0]) : l[0] + '-' + l[l.length - 1], po = (k) => PO[k] || k;
    const nazwyGrup = Array.from(new Set(mecze.map((m) => m.grupa).filter(Boolean))), rdzen = (k) => /^O MIEJSCA/.test(k) ? k : k.replace(/ [A-D]$/, '');
    const drabina = mecze.filter((m) => m.kod && m.a.g && m.b.g), glowna = drabina.filter((m) => !/^O /.test(m.faza)), oM = mecze.filter((m) => !m.kod && !m.grupa && m.a.g && m.b.g), zGrup = oM.filter((m) => r[m.a.g] && r[m.b.g]);
    const miejsca = (l) => Array.from(new Set(l.reduce((a, m) => a.concat([m.a, m.b]), []).filter((z) => r[z.g]).map((z) => z.m))).sort((a, b) => a - b);
    const rew = g.filter((k) => rewanz(F, k)), rdzenie = Array.from(new Set(nazwyGrup.map(rdzen))), kolory = rdzenie.filter((k) => !/^O MIEJSCA/.test(k)), oMiejsca = rdzenie.filter((k) => /^O MIEJSCA/.test(k));
    const start = glowna[0] && { '1/8 finału': ['1/8 finału', 'od 1/8 finału'], 'Ćwierćfinał': ['ćwierćfinały', 'od ćwierćfinałów'], 'Półfinał': ['półfinały', 'od półfinałów'] }[glowna[0].faza];
    const w = [];

    /* tytuł */
    const dalej = (start ? [g.length === 1 ? start[0] : 'drabinka ' + start[1]] : []).concat(kolory, oMiejsca.length ? ['grupy o miejsca'] : []);
    const tytul = (g.length === 1 ? 'Liga, każdy z każdym' : duza(ZEN[g.length]) + ' ' + od(g.length, 'grupa', 'grupy', 'grup')) + (rew.length === g.length && rew.length ? g.length === 1 ? ', mecz i rewanż' : ' z rewanżem' : '') +
      (dalej.length ? ', potem ' + lacz(dalej) : zGrup.length ? g.length === 1 ? ' i mecze o miejsca' : ' i mecz o miejsce' : '');

    /* pierwsza faza */
    const kto = n + ' ' + od(n, 'drużyna', 'drużyny', 'drużyn') + ' ' + od(n, 'gra', 'grają', 'gra'), rozm = Array.from(new Set(g.map((k) => r[k]))).sort((a, b) => b - a);
    const zKazda = ', każda z każdą' + (rew.length && rew.length === g.length ? ', mecz i rewanż' : '');
    if (g.length === 1) w.push(kto + ' w jednej tabeli' + zKazda + '.');
    else {
      w.push(kto + ' w ' + ILU[g.length] + ' grupach' + (rozm.length === 1 ? ' po ' + po(rozm[0]) : '') + zKazda + '.');
      if (rozm.length > 1) w.push(duza(rozm.map((x, i) => { const ile = g.filter((k) => r[k] === x).length; return ZEN[ile] + (i ? '' : od(ile, ' grupa', ' grupy', ' grup')) + (ile === 1 ? ' ma ' : i ? ' po ' : ile < 5 ? ' mają po ' : ' ma po ') + po(x) + (i ? '' : ' ' + od(x, 'zespół', 'zespoły', 'zespołów')); }).join(', ')) + '.');
    }
    if (rew.length && rew.length < g.length) w.push('Rewanże gra ' + (rew.length > 1 ? 'grupa ' + rew.join(' i ') : 'tylko grupa ' + rew[0]) + '.');

    /* kto gdzie przechodzi */
    const zMiejsc = (l) => l.length > 2 ? 'z miejsc ' + zakres(l) : lacz(l.map((x) => KTORE[x] || x + '.'));
    const naj = (l) => l[0] === 1 && l.length === l[l.length - 1] ? ZEN[l.length] ? l.length === 1 ? 'zwycięzcy grup' : ZEN[l.length] + ' ' + od(l.length, 'najlepsza', 'najlepsze', 'najlepszych') + (g.length > 1 ? ' z każdej grupy' : '') : 'drużyny z miejsc ' + zakres(l) : zMiejsc(l);
    const jest = (l) => /^(pięć|sześć|siedem|osiem)/.test(naj(l));
    if (start) {
      const l = miejsca(glowna), wszystkie = g.every((k) => r[k] <= l[l.length - 1]);
      w.push((wszystkie ? 'Potem wszystkie drużyny grają' : duza(naj(l)) + (jest(l) ? ' gra' : ' grają')) + ' w drabince ' + start[1] + ' i każda kończy turniej meczem o miejsce.');
      const m = miejsca(drabina.filter((x) => /^O /.test(x.faza)));
      if (m.length) w.push('Drużyny z miejsc ' + zakres(m) + ' grają między sobą o te miejsca, też systemem pucharowym.');
    }
    if (kolory.length) {
      const l = kolory.map((k) => [k, miejsca(mecze.filter((m) => m.grupa && rdzen(m.grupa) === k))]);
      w.push(duza(l.map((x, i) => (i ? (x[1].length > 2 ? 'drużyny ' : '') + zMiejsc(x[1]) : (naj(x[1]) === zMiejsc(x[1]) ? (x[1].length > 2 ? 'drużyny ' : '') + zMiejsc(x[1]) + (g.length > 1 && x[1].length < 3 ? ' z każdej grupy' : '') : naj(x[1])) + (jest(x[1]) ? ' przechodzi' : start ? ' grają' : ' przechodzą')) + (start && !i ? ' w ' : ' do ') + x[0]).reduce((a, x, i, t) => a + (i ? i === t.length - 1 ? ', a ' : ', ' : '') + x, '')) + '.');
      const zMeczem = kolory.filter((k) => oM.some((m) => rdzen(m.a.g) === k)), bez = kolory.filter((k) => zMeczem.indexOf(k) === -1);
      if (zMeczem.length) w.push('W ' + lacz(zMeczem) + ' są ' + (zMeczem.length > 1 ? 'po ' : '') + 'dwie grupy, a na koniec mecze o miejsce.');
      if (bez.length) w.push((zMeczem.length ? 'W ' + lacz(bez) : 'Tam') + ' gra każda z każdą, a o miejscach decyduje tabela.');
    }
    if (oMiejsca.length) w.push('Pozostałe trafiają do grup o kolejne miejsca: ' + oMiejsca.map((k, i) => { const l = miejsca(mecze.filter((m) => m.grupa === k)); return zMiejsc(l) + (i ? '' : ' grają') + ' o ' + k.replace(/^O MIEJSCA /, ''); }).join(', ') + '.');
    if (zGrup.length) w.push(start && g.length > 1 ? 'Pozostałe drużyny grają ' + (zGrup.length > 1 ? 'mecze o kolejne miejsca.' : 'mecz o ' + parseInt(zGrup[0].faza.slice(2), 10) + '. miejsce.') : g.length === 2 && zGrup.every((m) => m.a.m === m.b.m) ? 'Na koniec zespoły z tych samych miejsc w obu grupach grają o miejsce w turnieju, a zwycięzcy grup o puchar.'
      : g.length === 1 && start ? zGrup.map((m) => 'Drużyny z miejsc ' + m.a.m + ' i ' + m.b.m + ' grają mecz o ' + Math.min(m.a.m, m.b.m) + '. miejsce.').join(' ')
      : g.length === 1 ? 'Na koniec sąsiednie drużyny z tabeli grają o miejsca' + (zGrup.some((m) => m.faza === 'Finał') ? ', a dwie pierwsze w finale.' : '.') : 'Na koniec są mecze o miejsca.');
    if (!mecze.length) w.push('Mistrzem zostaje drużyna z największą liczbą punktów.');
    else { const gra = new Set(mecze.reduce((a, m) => a.concat([m.a, m.b]), []).map((z) => z.g + z.m)); poza = g.reduce((a, k) => a.concat(Array.from({ length: r[k] }, (_, i) => k + (i + 1)).filter((z) => !gra.has(z))), []);
      if (poza.length === 1) w.push(g.length === 1 ? 'Ostatnia drużyna zostaje na miejscu z tabeli.' : 'Ostatnia drużyna z większej grupy kończy turniej na fazie grupowej.'); else if (poza.length) w.push('Pozostałe drużyny kończą turniej na fazie grupowej.'); }

    /* liczby */
    const [a, b] = f.spotkania, DNI = ['', 'jeden dzień', 'dwa dni', 'trzy dni', 'cztery dni', 'pięć dni'], B = ['', 'jedno', 'dwa', 'trzy', 'cztery', 'pięć', 'sześć', 'siedem', 'osiem'];
    const liczby = 'Każda drużyna zagra ' + (a === b ? a : b - a === 1 ? a + ' albo ' + b : 'od ' + a + ' do ' + b) + ' ' + (a === b || b - a === 1 ? od(b, 'mecz', 'mecze', 'meczów') : 'meczów') + ' po ' + f.mecz + ' ' + od(f.mecz, 'minucie', 'minuty', 'minut') + '. ' +
      'Turniej zajmie ' + (DNI[dni] || dni + ' dni') + ' i ' + (B[f.boiska] || f.boiska) + ' ' + od(f.boiska, 'boisko', 'boiska', 'boisk') + '.' + (f.format ? ' Układ pasuje do gry ' + String(f.format).split(', ').join(' i ') + '.' : '') +
      (f.poSobie ? ' Czasem drużyna zagra dwa mecze z rzędu.' : '');
    const dane = [['Mecze drużyny', a === b ? a : b - a === 1 ? a + ' albo ' + b : 'od ' + a + ' do ' + b], ['Czas meczu', f.mecz + ' ' + od(f.mecz, 'minuta', 'minuty', 'minut')], ['Boiska', f.boiska], ['Czas turnieju', dni + ' ' + (dni === 1 ? 'dzień' : 'dni')]]
      .concat(f.format ? [['Format gry', String(f.format).split(', ').join(' i ')]] : [], f.poSobie ? [['Mecze z rzędu', 'czasem dwa']] : []);
    return { tytul: tytul, przebieg: w.join(' '), liczby: liczby, dane: dane };
  }

  const klocki = { L, x, l, poRowno, grupa, oMiejsce, parami, drabinka };

  return { LISTA, dodaj, klocki, wez, rozmiary, fazy, rewanz, spotkania, pasuje, dopasuj, zasady, opis };
})();
