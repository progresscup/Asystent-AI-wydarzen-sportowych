/* Panel turniejowy
   uklad-meczow.js - układa mecze turnieju: grupy każdy z każdym, potem finały.

   Drużyna nie gra dwóch meczów naraz ani, jeśli się da, meczu po meczu: między jej meczami jest choć jeden wolny
   termin. Przerwy są przy tym możliwie krótkie. Gdy w godzinach boisk inaczej się nie zmieści, mecze po sobie
   rozkładają się równo na wszystkie drużyny. Najpierw powstaje układ, który kończy się najwcześniej,
   potem `popraw` zamienia w nim mecze miejscami.
   Układ „mistrz” to system sprawdzony na turniejach dwudniowych: grupy, potem GOLD A i GOLD B, grupy o dalsze
   miejsca każdy z każdym i mecze o miejsca 1-8. Grupy mogą wchodzić na boiska na zmiany (rano A i B, po południu C i D).
   W finałach stoją miejsca („Grupa A, 1. miejsce”), a po wpisaniu wyników wchodzą tam nazwy drużyn. */

window.PC = window.PC || {};

PC.uklad = (function () {
  const TYGODNIE = ['Niedziela', 'Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota'];
  const LITERY = 'ABCDEFGHIJKLMNOP'.split('');

  const minuty = (g) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(g || '').trim()); return m ? +m[1] * 60 + +m[2] : null; };
  const godzina = (n) => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');

  /* dni od pierwszego do ostatniego dnia turnieju: [{data, dzien}] */
  function dni(t) {
    const od = new Date(String(t.dataOd || '') + 'T12:00:00'), d = new Date(String(t.dataDo || t.dataOd || '') + 'T12:00:00');
    if (isNaN(od)) return [{ data: '', dzien: '' }];
    const l = [];
    for (let x = new Date(od); x <= d && l.length < 10; x.setDate(x.getDate() + 1)) l.push({ data: PC.util.iso(x), dzien: TYGODNIE[x.getDay()] });
    return l.length ? l : [{ data: t.dataOd, dzien: TYGODNIE[od.getDay()] }];
  }

  /* mecze po dniach turnieju, godzinach i boiskach */
  function sortuj(t, lista) {
    const k = (x) => PC.util.klucz(x);
    const kolej = dni(t).map((x) => k(x.dzien)).concat(TYGODNIE.slice(1).concat(TYGODNIE[0]).map(k));
    const ranga = (d) => { const i = kolej.indexOf(k(d)); return i === -1 ? 99 : i; };
    return lista.slice().sort((a, b) => ranga(a.dzien) - ranga(b.dzien) ||
      String(a.dzien || '').localeCompare(String(b.dzien || ''), 'pl') ||
      (minuty(a.godzina) === null ? 9999 : minuty(a.godzina)) - (minuty(b.godzina) === null ? 9999 : minuty(b.godzina)) ||
      String(a.boisko || '').localeCompare(String(b.boisko || ''), 'pl', { numeric: true }));
  }

  /* ---------- grupy ---------- */

  /* turniej dwudniowy: dwie albo cztery duże grupy, jednodniowy: małe grupy */
  function ileGrup(n, dniGry) {
    if (dniGry > 1 && n > 5 && n <= 40) return n <= 12 ? 2 : 4;
    return n <= 5 ? 1 : n <= 12 ? 2 : n <= 16 ? 4 : Math.min(LITERY.length, Math.round(n / 4));
  }

  /* „Grupa A”, ale „GOLD A” i „O MIEJSCA 9-12” bez słowa grupa */
  const nazwaGrupy = (g) => String(g || '').length > 2 ? String(g) : 'Grupa ' + g;

  /* Drużyny bez grupy idą do najmniejszej; litery spoza liczby grup układają się od nowa. */
  /* miejsca: ile drużyn mieści każda grupa, gdy formuła ma grupy różnej wielkości */
  function przydzial(nazwy, ile, zapisany, miejsca) {
    const w = {}, licz = {}, litery = LITERY.slice(0, ile);
    litery.forEach((g) => { licz[g] = 0; });
    nazwy.forEach((n) => { const g = (zapisany || {})[n]; if (litery.indexOf(g) !== -1 && (!miejsca || licz[g] < miejsca[g])) { w[n] = g; licz[g]++; } });
    nazwy.forEach((n) => {
      if (w[n]) return;
      const wolne = miejsca ? litery.filter((x) => licz[x] < miejsca[x]) : litery, g = (wolne.length ? wolne : litery).reduce((a, b) => licz[b] < licz[a] ? b : a);
      w[n] = g; licz[g]++;
    });
    return w;
  }

  function kazdyZKazdym(druzyny) {
    const l = druzyny.slice(), pary = [];
    if (l.length % 2) l.push(null);
    for (let r = 0; r < l.length - 1; r++) {
      for (let i = 0; i < l.length / 2; i++) {
        const a = l[i], b = l[l.length - 1 - i];
        if (a && b) pary.push(r % 2 ? { a: b, b: a, runda: r } : { a: a, b: b, runda: r });
      }
      l.splice(1, 0, l.pop());
    }
    return pary;
  }

  /* ---------- finały ---------- */

  const ILU = { final: 2, polfinaly: 4, cwiercfinaly: 8 };

  /* Jakie finały da się zagrać przy tej liczbie drużyn i grup. */
  function finalyMozliwe(druzyn, grup) {
    return ['brak'].concat(druzyn >= 3 && grup <= 2 ? ['final'] : [], druzyn >= 4 && grup <= 4 ? ['polfinaly'] : [], druzyn >= 8 && grup <= 8 ? ['cwiercfinaly'] : [], PC.formuly.mistrzowskie && (grup === 2 || grup === 4) && druzyn >= grup * 3 ? ['mistrz'] : []);
  }

  function opisMiejsca(z) {
    if (z.zw) return 'Zwycięzca: ' + z.zw;
    if (z.pr) return 'Przegrany: ' + z.pr;
    if (z.naj) return (z.nr > 1 ? z.nr + '. najlepsza' : 'Najlepsza') + ' drużyna z ' + z.naj + '. miejsc';
    return z.sama ? z.m + '. miejsce w tabeli' : nazwaGrupy(z.g) + ', ' + z.m + '. miejsce';
  }

  /* rozmiary: {A: 4, B: 4}. Zwraca mecze {kod, faza, a, b, etap} z miejscami zamiast drużyn. */
  function finaly(rozmiary, typ, oMiejsca) {
    const grupy = Object.keys(rozmiary).sort(), k = grupy.length, ile = ILU[typ] || 0, sama = k === 1;
    if (typ === 'mistrz') return PC.formuly.mistrzowskie ? PC.formuly.mistrzowskie(rozmiary, oMiejsca, kazdyZKazdym) : [];
    const zMiejscem = (r) => grupy.filter((g) => rozmiary[g] >= r).map((g) => ({ g: g, m: r, sama: sama }));
    const maks = Math.max.apply(null, grupy.map((g) => rozmiary[g]).concat(0));
    const mecze = [], zajete = new Set();
    let r = 1, kto = [];
    while (kto.length < ile && r <= maks) {
      const l = zMiejscem(r), wolne = ile - kto.length;
      kto = kto.concat(l.length <= wolne ? l : Array.from({ length: wolne }, (_, i) => ({ naj: r, nr: i + 1 })));
      zajete.add(r); r++;
    }
    if (kto.length < ile) return [];
    const mecz = (kod, faza, a, b, etap) => mecze.push({ kod: kod, faza: faza, a: a, b: b, etap: etap });

    if (typ === 'final') {
      const trzecie = zMiejscem(2).concat(sama ? zMiejscem(3).concat(zMiejscem(4)) : []).slice(sama ? 1 : 0, sama ? 3 : 2);
      if (trzecie.length === 2) { mecz('', 'O 3. miejsce', trzecie[0], trzecie[1], 2); zajete.add(trzecie[0].m); zajete.add(trzecie[1].m); }
      mecz('', 'Finał', kto[0], kto[1], 3);
    } else if (ile) {
      const uklad = ile === 8 ? [[0, 7], [3, 4], [1, 6], [2, 5]] : [[0, 3], [1, 2]];
      const pary = uklad.map((p) => [kto[p[0]], kto[p[1]]]);
      /* drużyny z tej samej grupy nie trafiają na siebie od razu, gdy da się zamienić rywali */
      const taSama = (p) => p[0].g && p[0].g === p[1].g;
      pary.forEach((p) => {
        if (sama || !taSama(p)) return;
        const q = pary.find((x) => x !== p && !taSama([p[0], x[1]]) && !taSama([x[0], p[1]]));
        if (q) { const y = p[1]; p[1] = q[1]; q[1] = y; }
      });
      if (ile === 8) {
        pary.forEach((p, i) => mecz('ćwierćfinał ' + (i + 1), 'Ćwierćfinał', p[0], p[1], 0));
        mecz('półfinał 1', 'Półfinał', { zw: 'ćwierćfinał 1' }, { zw: 'ćwierćfinał 2' }, 1);
        mecz('półfinał 2', 'Półfinał', { zw: 'ćwierćfinał 3' }, { zw: 'ćwierćfinał 4' }, 1);
      } else pary.forEach((p, i) => mecz('półfinał ' + (i + 1), 'Półfinał', p[0], p[1], 1));
      mecz('', 'O 3. miejsce', { pr: 'półfinał 1' }, { pr: 'półfinał 2' }, 2);
      mecz('', 'Finał', { zw: 'półfinał 1' }, { zw: 'półfinał 2' }, 3);
    }
    if (oMiejsca && k > 1) {
      for (let m = 1; m <= maks; m++) {
        if (zajete.has(m)) continue;
        const l = zMiejscem(m);
        for (let i = 0; i + 1 < l.length; i += 2) mecz('', 'O miejsca', l[i], l[i + 1], 0);
      }
    }
    return mecze;
  }

  /* ---------- układanie ---------- */

  function los(ziarno) { let x = ziarno * 2654435761 % 4294967296; return () => { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; }; }

  /* Zamienia mecze miejscami, aż przerwy drużyn są możliwie krótkie i równe.
     l: [{a, b, t, bo, dzien, od, zmiana}], pola: [{t, bo, dzien, zmiana}] - wszystkie miejsca, w których może stać mecz.
     Koszt drużyny: mecze po sobie (do kwadratu, więc rozkładają się równo) i terminy czekania ponad jeden wolny. */
  function popraw(l, pola, p, ziarno, cel) {
    const krok = p.mecz + p.przerwa, r = los(ziarno), kto = {}, gdzie = [], stoi = pola.map(() => -1);
    if (l.length < 2) return 0;
    l.forEach((m, i) => { [m.a, m.b].forEach((n) => { (kto[n] = kto[n] || []).push(i); }); gdzie[i] = pola.findIndex((x) => x.t === m.t && x.bo === m.bo); stoi[gdzie[i]] = i; });
    const dniPol = {};
    pola.forEach((x, i) => { (dniPol[x.dzien] = dniPol[x.dzien] || []).push(i); });
    const wlasnie = {};
    const koszt = (n) => {
      const kol = kto[n].slice().sort((x, y) => pola[gdzie[x]].t - pola[gdzie[y]].t), c = kol.map((i) => pola[gdzie[i]].t), rywal = (i) => l[i].a === n ? l[i].b : l[i].a;
      let k = 0, poSobie = 0, seria = 0;
      for (let i = 1; i < c.length; i++) {
        const d = c[i] - c[i - 1];
        if (Math.floor(c[i] / 1440) !== Math.floor(c[i - 1] / 1440)) { seria = 0; continue; }
        if (d < p.mecz + p.odpoczynek) k += 1e6;
        if (rywal(kol[i]) === rywal(kol[i - 1])) k += 300;      /* rewanż nie zaraz po pierwszym meczu */
        if (d < 2 * krok) { poSobie++; seria++; if (seria > 1) k += 1500; } else { const w = d / krok - 2; k += w * w; seria = 0; }
      }
      wlasnie[n] = poSobie;
      return k + 400 * (poSobie - (cel || 0)) * (poSobie - (cel || 0));
    };
    const stan = {};
    let suma = 0;
    Object.keys(kto).forEach((n) => { stan[n] = koszt(n); suma += stan[n]; });
    if (!ziarno) return suma;      /* sam koszt, bez zmian */
    let naj = suma, najGdzie = gdzie.slice();
    const moze = (m, x) => x.dzien === m.dzien && x.t >= m.od && (m.do === undefined || x.t <= m.do) && (!x.zmiana || x.zmiana === m.zmiana), ile = Math.min(60000, 600 * l.length);
    for (let nr = 0; nr < ile; nr++) {
      const i = Math.floor(r() * l.length), skad = gdzie[i], lista = dniPol[l[i].dzien], dokad = lista[Math.floor(r() * lista.length)], j = stoi[dokad];
      if (pola[skad].t === pola[dokad].t || !moze(l[i], pola[dokad]) || (j !== -1 && !moze(l[j], pola[skad]))) continue;
      const zm = [l[i].a, l[i].b];
      if (j !== -1) [l[j].a, l[j].b].forEach((n) => { if (zm.indexOf(n) === -1) zm.push(n); });
      gdzie[i] = dokad; if (j !== -1) gdzie[j] = skad;
      const nowe = zm.map(koszt), roznica = nowe.reduce((x, y) => x + y, 0) - zm.reduce((x, n) => x + stan[n], 0);
      if (roznica <= 0 || r() < Math.exp(-roznica / (40 * Math.pow(0.005, nr / ile)))) {
        stoi[dokad] = i; stoi[skad] = j; suma += roznica;
        zm.forEach((n, q) => { stan[n] = nowe[q]; });
        if (suma < naj - 1e-6) { naj = suma; najGdzie = gdzie.slice(); }
      } else { gdzie[i] = skad; if (j !== -1) gdzie[j] = dokad; }
    }
    l.forEach((m, i) => { gdzie[i] = najGdzie[i]; });
    Object.keys(kto).forEach(koszt);
    /* ktoś musi zagrać mecz po meczu: jeśli się da, każdej drużynie wypada to tyle samo razy */
    const ilePoSobie = Object.keys(kto).map((n) => wlasnie[n]), maks = Math.max.apply(null, ilePoSobie), rowno = Math.min.apply(null, ilePoSobie) === maks;
    if (!cel && !rowno) for (let c = maks; c <= maks + 1; c++) {
      const kopia = l.map((m) => Object.assign({}, m)), k = popraw(kopia, pola, p, ziarno + 10, c);
      if (kopia.rowno === true) { l.forEach((m, i) => { m.t = kopia[i].t; m.bo = kopia[i].bo; }); return k; }
    }
    l.forEach((m, i) => { m.t = pola[najGdzie[i]].t; m.bo = pola[najGdzie[i]].bo; });
    l.rowno = rowno;
    return naj;
  }

  /* p: {druzyny: {nazwa: grupa}, dni: [{dzien, od, do}], boiska, mecz, przerwa, odpoczynek, finaly, oMiejsca,
     zmiany, zmianaDo, zmianaOd} - przy zmianach pierwsza połowa grup gra do zmianaDo, druga od zmianaOd */
  /* ten sam układ bywa potrzebny kilka razy pod rząd (harmonogram, regulamin, zaproszenie), więc ostatnie wyniki zostają */
  const pamiec = new Map();
  function uloz(p) {
    const k = JSON.stringify([p.formula || '', p.druzyny, p.dni, p.boiska, p.mecz, p.przerwa, p.odpoczynek, p.finaly, p.oMiejsca, p.zmiany, p.zmianaDo, p.zmianaOd]);
    if (!pamiec.has(k)) {
      if (pamiec.size > 11) pamiec.delete(pamiec.keys().next().value);
      pamiec.set(k, JSON.stringify(policz(p)));
    }
    return JSON.parse(pamiec.get(k));
  }

  function policz(p) {
    const krok = p.mecz + p.przerwa, grupy = {};
    Object.keys(p.druzyny).forEach((n) => { (grupy[p.druzyny[n]] = grupy[p.druzyny[n]] || []).push(n); });
    const rozmiary = {};
    Object.keys(grupy).forEach((g) => { rozmiary[g] = grupy[g].length; });
    const formula = p.formula ? PC.formuly.wez(p.formula) : null;
    const fin = formula ? PC.formuly.fazy(formula, rozmiary) : finaly(rozmiary, p.finaly, p.oMiejsca && p.finaly !== 'brak');
    const grupowe = Object.keys(grupy).sort().reduce((a, g) => {
      const l = kazdyZKazdym(grupy[g]).map((x) => Object.assign({ grupa: g }, x));
      return a.concat(l, formula && PC.formuly.rewanz(formula, g) ? l.map((x) => ({ grupa: g, a: x.b, b: x.a, runda: x.runda + grupy[g].length })) : []);
    }, []);

    /* terminy: każdy dzień co `krok` minut; t liczy się od początku turnieju, żeby odpoczynek działał też przez noc */
    const terminy = [];
    p.dni.forEach((d, i) => {
      const od = minuty(d.od), koniec = minuty(d.do);
      if (od === null || koniec === null) return;
      const dodaj = (a, b, zmiana) => { for (let m = a; m + p.mecz <= b; m += krok) terminy.push({ dzien: i, m: m, t: i * 1440 + m, zmiana: zmiana }); };
      const zDo = minuty(p.zmianaDo), zOd = minuty(p.zmianaOd);
      if (p.zmiany && i === 0 && zDo > od && zOd >= zDo && zOd < koniec) { dodaj(od, zDo, 1); dodaj(zOd, koniec, 2); }
      else dodaj(od, koniec, 0);
    });
    const dniGrup = fin.length ? Math.max(1, p.dni.length - 1) : p.dni.length;

    const litery = Object.keys(grupy).sort(), polowa = Math.ceil(litery.length / 2);
    const zmianaGrupy = (g) => litery.indexOf(g) < polowa ? 1 : 2;

    const proba = (nr) => {
      const r = los(nr + 1), zostalo = grupowe.slice(), ostatni = {}, grane = {}, w = [];
      const zajete = {};
      let czekanie = 0, dzien = -1, limit = 0, wDniu = 0;
      terminy.forEach((x) => {
        if (!zostalo.length) return;
        if (x.dzien !== dzien) { dzien = x.dzien; wDniu = 0; limit = !dzien && formula && formula.pierwszego && p.dni.length > 1 ? formula.pierwszego : dzien >= dniGrup - 1 ? Infinity : Math.ceil(zostalo.length / (dniGrup - dzien)); }
        for (let b = 1; b <= p.boiska && wDniu < limit; b++) {
          let naj = -1, pkt = -Infinity;
          zostalo.forEach((m, i) => {
            if (x.zmiana && zmianaGrupy(m.grupa) !== x.zmiana) return;
            const ca = ostatni[m.a] === undefined ? 1e4 : x.t - ostatni[m.a], cb = ostatni[m.b] === undefined ? 1e4 : x.t - ostatni[m.b];
            if (ca < p.odpoczynek || cb < p.odpoczynek) return;
            const ocena = -60 * ((grane[m.a] || 0) + (grane[m.b] || 0)) + Math.min(ca, 180) + Math.min(cb, 180) - m.runda * 4 + r() * (nr ? 90 : 1);
            if (ocena > pkt) { pkt = ocena; naj = i; }
          });
          if (naj === -1) break;
          const m = zostalo.splice(naj, 1)[0];
          [m.a, m.b].forEach((n) => {
            if (ostatni[n] !== undefined && Math.floor(ostatni[n] / 1440) === x.dzien) czekanie += Math.max(0, x.t - ostatni[n] - p.odpoczynek - krok);
            ostatni[n] = x.t + p.mecz; grane[n] = (grane[n] || 0) + 1;
          });
          zajete[x.t + '|' + b] = true;
          w.push({ x: x, boisko: b, a: m.a, b: m.b, grupa: m.grupa, faza: 'Grupa' });
          wDniu++;
        }
      });
      const koniec = w.length ? Math.max.apply(null, w.map((m) => m.x.t)) : 0;
      return { mecze: w, zajete: zajete, zostalo: zostalo.length, koniec: koniec + p.mecz, koszt: zostalo.length * 1e7 + koniec * 100 + czekanie };
    };
    const proby = [], prob = p.szybko ? 6 : grupowe.length > 120 ? 40 : 160;
    for (let i = 0; i < prob; i++) proby.push(proba(i));
    proby.sort((a, b) => a.koszt - b.koszt);
    /* mecze z listy `w` ({x, boisko}) na miejsca od pierwszego do ostatniego zajętego terminu dnia, bez miejsc z `zajete` */
    const terminZ = {};
    terminy.forEach((x) => { terminZ[x.t] = x; });
    const przestaw = (w, opis, zajete, ziarno) => {
      const ost = {}, pola = [];
      w.forEach((m) => { ost[m.x.dzien] = Math.max(ost[m.x.dzien] || 0, m.x.t); });
      terminy.forEach((x) => { if (x.t <= ost[x.dzien]) for (let b = 1; b <= p.boiska; b++) if (!zajete[x.t + '|' + b]) pola.push({ t: x.t, bo: b, dzien: x.dzien, zmiana: x.zmiana }); });
      const l = w.map((m) => Object.assign({ t: m.x.t, bo: m.boisko, dzien: m.x.dzien }, opis(m))), k = popraw(l, pola, p, ziarno);
      return { koszt: k, mecze: w.map((m, i) => Object.assign({}, m, { x: terminZ[l[i].t], boisko: l[i].bo })) };
    };
    const zMiejsc = (w) => { const m = {}; w.forEach((x) => { m[x.x.t + '|' + x.boisko] = true; }); return m; };

    const zFinalami = (baza, poprawiac) => {
    const najlepsza = Object.assign({}, baza, { zajete: Object.assign({}, baza.zajete) });
    let kosztFinalow = 0;
    /* finały: etap po etapie, w ostatnim dniu turnieju, finał na końcu i na boisku 1 */
    const mecze = najlepsza.mecze.slice();
    let poprzedni = grupowe.length ? najlepsza.koniec : 0, niewstawione = najlepsza.zostalo;
    const pierwszy = p.dni.length > 1 ? (p.dni.length - 1) * 1440 : 0;
    /* system „mistrz” nie czeka na wszystkie grupy, tylko na te, z których biorą się drużyny danego meczu */
    const koniecGrupy = {}, gotowe = (z) => (koniecGrupy[z.g] === undefined ? -Infinity : koniecGrupy[z.g]) + p.odpoczynek;
    mecze.forEach((m) => { koniecGrupy[m.grupa] = Math.max(koniecGrupy[m.grupa] || 0, m.x.t + p.mecz); });
    if (formula && !baza.zostalo) ulozFormule();
    else if (formula) niewstawione += fin.length;
    else [0, 1, 2, 3].forEach((etap) => {
      const l = fin.filter((m) => m.etap === etap);
      if (!l.length) return;
      let koniecEtapu = poprzedni;
      const wGrupach = l.filter((m) => m.runda !== undefined);
      if (wGrupach.length) {      /* w każdym terminie najniższa runda, której drużyny mają już odpoczynek */
        const zostalo = wGrupach.slice(), ostatni = {}, przed = Object.assign({}, najlepsza.zajete), od = mecze.length, start = wGrupach.map((m) => [m, Math.max(pierwszy, gotowe(m.a), gotowe(m.b))]);
        if (!najlepsza.zostalo) terminy.forEach((x) => {
          if (x.t < pierwszy) return;
          for (let b = 1; b <= p.boiska && zostalo.length; b++) {
            if (najlepsza.zajete[x.t + '|' + b]) continue;
            let naj = -1, pkt = Infinity;
            zostalo.forEach((m, i) => {
              if (x.t < gotowe(m.a) || x.t < gotowe(m.b)) return;
              const o = [m.a, m.b].map((z) => ostatni[opisMiejsca(z)]);
              if (o.some((v) => v !== undefined && x.t - v < p.odpoczynek)) return;
              const ocena = m.runda * 1e5 + Math.max(o[0] || 0, o[1] || 0) / 10 + i / 1e3;
              if (ocena < pkt) { pkt = ocena; naj = i; }
            });
            if (naj === -1) break;
            const m = zostalo.splice(naj, 1)[0];
            [m.a, m.b].forEach((z) => { ostatni[opisMiejsca(z)] = x.t + p.mecz; });
            najlepsza.zajete[x.t + '|' + b] = true;
            mecze.push({ x: x, boisko: b, a: opisMiejsca(m.a), b: opisMiejsca(m.b), zrA: m.a, zrB: m.b, faza: m.faza, kod: '', grupa: m.grupa, od: start.find((y) => y[0] === m)[1] });
            koniecEtapu = Math.max(koniecEtapu, x.t + p.mecz);
          }
        });
        if (!zostalo.length) {
          const uklady = poprawiac ? [1, 2, 3].map((i) => przestaw(mecze.slice(od), (m) => ({ a: m.a, b: m.b, od: m.od, zmiana: m.x.zmiana }), przed, i)).sort((a, b) => a.koszt - b.koszt) : [przestaw(mecze.slice(od), (m) => ({ a: m.a, b: m.b, od: m.od, zmiana: m.x.zmiana }), przed, 0)], l = uklady[0].mecze;
          kosztFinalow = uklady[0].koszt;
          mecze.splice(od, l.length, ...l);
          najlepsza.zajete = przed;
          l.forEach((m) => { przed[m.x.t + '|' + m.boisko] = true; koniecGrupy[m.grupa] = Math.max(koniecGrupy[m.grupa] || 0, m.x.t + p.mecz); });
        }
        if (zostalo.length) { niewstawione += zostalo.length; najlepsza.zostalo = najlepsza.zostalo || zostalo.length; }
        poprzedni = koniecEtapu;
        return;
      }
      l.forEach((m) => {
        const zGold = p.finaly === 'mistrz', najpozniej = etap === 3 ? Math.max.apply(null, mecze.map((y) => y.x.t)) : 0;
        const odKiedy = zGold ? Math.max(pierwszy, gotowe(m.a), gotowe(m.b), najpozniej) : Math.max(pierwszy, poprzedni + (etap === 3 && fin.some((y) => y.etap === 2) ? Math.min(p.przerwa, p.odpoczynek) : p.odpoczynek));
        const x = najlepsza.zostalo ? null : terminy.find((y) => y.t >= odKiedy && Array.from({ length: p.boiska }).some((_, i) => !najlepsza.zajete[y.t + '|' + (i + 1)]));
        if (!x) { niewstawione++; return; }
        let b = 1;
        while (najlepsza.zajete[x.t + '|' + b]) b++;
        najlepsza.zajete[x.t + '|' + b] = true;
        mecze.push({ x: x, boisko: b, a: opisMiejsca(m.a), b: opisMiejsca(m.b), zrA: m.a, zrB: m.b, faza: m.faza, kod: m.kod, grupa: '' });
        koniecEtapu = Math.max(koniecEtapu, x.t + p.mecz);
      });
      poprzedni = koniecEtapu;
    });

    /* Formuła: w każdym terminie wchodzi mecz, za którym czeka najwięcej kolejnych. Finał po wszystkich innych, na boisku 1. */
    function ulozFormule() {
      const zostalo = fin.filter((m) => m.faza !== 'Finał'), final = fin.find((m) => m.faza === 'Finał'), poKodzie = {}, ostatni = {}, przed = Object.assign({}, najlepsza.zajete);
      const zaNim = {}, dlugosc = (kod) => zaNim[kod] || (zaNim[kod] = 1 + Math.max.apply(null, fin.filter((m) => [m.a, m.b].some((y) => (y.zw || y.pr) === kod)).map((m) => m.kod ? dlugosc(m.kod) : 1).concat(0)));
      const kiedy = (y) => y.zw || y.pr ? (poKodzie[y.zw || y.pr] === undefined ? Infinity : poKodzie[y.zw || y.pr] + p.odpoczynek) : zostalo.some((m) => m.grupa === y.g) ? Infinity : gotowe(y);
      const waga = (m) => {
        if (m.kod) return dlugosc(m.kod);
        if (!m.grupa) return 1;
        const ile = {};
        zostalo.forEach((y) => { if (y.grupa === m.grupa) [y.a, y.b].forEach((q) => { const n = opisMiejsca(q); ile[n] = (ile[n] || 0) + 1; }); });
        return Math.max.apply(null, Object.keys(ile).map((n) => ile[n])) + (fin.some((y) => !y.grupa && y.a.g === m.grupa) ? 1 : 0);
      };
      const wstaw = (m, x, b, start) => {
        przed[x.t + '|' + b] = true;
        mecze.push({ x: x, boisko: b, a: opisMiejsca(m.a), b: opisMiejsca(m.b), zrA: m.a, zrB: m.b, faza: m.faza, kod: m.kod, grupa: m.grupa || '', od: start });
        if (m.kod) poKodzie[m.kod] = x.t + p.mecz;
        if (m.grupa) koniecGrupy[m.grupa] = Math.max(koniecGrupy[m.grupa] || 0, x.t + p.mecz);
      };
      const pierwszyFinalowy = mecze.length;
      terminy.forEach((x) => {
        if (x.t < pierwszy) return;
        for (let b = 1; b <= p.boiska && zostalo.length; b++) {
          if (przed[x.t + '|' + b]) continue;
          let naj = -1, pkt = -Infinity, start = 0;
          zostalo.forEach((m, i) => {
            const g = Math.max(pierwszy, kiedy(m.a), kiedy(m.b)), o = m.grupa ? [m.a, m.b].map((y) => ostatni[opisMiejsca(y)]) : [];
            if (x.t < g || o.some((v) => v !== undefined && x.t - v < p.odpoczynek)) return;
            const ocena = waga(m) * 1e4 - Math.max(o[0] || 0, o[1] || 0) - (m.runda || 0) - i / 1e3;
            if (ocena > pkt) { pkt = ocena; naj = i; start = g; }
          });
          if (naj === -1) break;
          const m = zostalo.splice(naj, 1)[0];
          if (m.grupa) [m.a, m.b].forEach((y) => { ostatni[opisMiejsca(y)] = x.t + p.mecz; });
          wstaw(m, x, b, start);
        }
      });
      if (final) {
        const g = zostalo.length ? Infinity : Math.max(pierwszy, kiedy(final.a), kiedy(final.b), Math.max.apply(null, mecze.map((m) => m.x.t)));
        const x = terminy.find((y) => y.t >= g && Array.from({ length: p.boiska }).some((_, i) => !przed[y.t + '|' + (i + 1)]));
        if (!x) niewstawione++;
        else {
          let b = 1;
          while (przed[x.t + '|' + b]) b++;
          const naPierwszym = b > 1 && mecze.find((m) => m.x.t === x.t && m.boisko === 1);
          if (naPierwszym) { naPierwszym.boisko = b; b = 1; }
          for (let i = 1; i <= p.boiska; i++) if (mecze.some((m) => m.x.t === x.t && m.boisko === i)) przed[x.t + '|' + i] = true;
          wstaw(final, x, b, g);
        }
      }
      niewstawione += zostalo.length;
      const wGrupach = mecze.slice(pierwszyFinalowy).filter((m) => m.faza === 'Grupa finałowa');
      if (niewstawione || wGrupach.length < 2) return;
      wGrupach.forEach((m) => { delete przed[m.x.t + '|' + m.boisko]; });
      const doKiedy = (m) => Math.min.apply(null, mecze.filter((y) => y.zrA && y.faza !== 'Grupa finałowa' && (y.faza === 'Finał' || y.zrA.g === m.grupa || y.zrB.g === m.grupa)).map((y) => y.x.t - (y.zrA.g === m.grupa || y.zrB.g === m.grupa ? p.mecz + p.odpoczynek : 0)).concat(1e9));
      const opis = (m) => ({ a: m.a, b: m.b, od: m.od, do: doKiedy(m), zmiana: m.x.zmiana });
      const uklad = (poprawiac ? [1, 2, 3] : [0]).map((i) => przestaw(wGrupach, opis, przed, i)).sort((a, b) => a.koszt - b.koszt)[0];
      kosztFinalow = uklad.koszt;
      const inne = mecze.filter((m) => wGrupach.indexOf(m) === -1);
      mecze.length = 0;
      inne.concat(uklad.mecze).forEach((m) => mecze.push(m));
    }

    return {
      zostalo: niewstawione,
      koszt: baza.koszt + kosztFinalow,
      koniec: mecze.length ? Math.max.apply(null, mecze.map((m) => m.x.t)) + p.mecz : 0,
      mecze: mecze.map((m) => {
        const w = { dzien: p.dni[m.x.dzien].dzien, godzina: godzina(m.x.m), boisko: String(m.boisko), zespolA: m.a, zespolB: m.b, grupa: m.grupa, faza: m.faza };
        if (m.zrA) { w.zrA = m.zrA; w.zrB = m.zrB; w.kod = m.kod || ''; }
        return w;
      })
    };
    };

    /* samo sprawdzenie, czy układ się mieści: bez skracania przerw */
    if (p.szybko) {
      const l = proby.filter((x) => !x.zostalo && x.mecze.length).slice(0, 3);
      return (l.length ? l : proby.slice(0, 1)).map((x) => zFinalami(x, false)).reduce((a, b) => b.zostalo < a.zostalo || (b.zostalo === a.zostalo && b.koniec < a.koniec) ? b : a);
    }

    /* poprawiony układ grup wygrywa, chyba że przez niego finały się nie mieszczą albo kończą dużo później */
    const pierwsza = proby[0], bazy = pierwsza.zostalo || !pierwsza.mecze.length ? [pierwsza] :
      proby.filter((x) => !x.zostalo && x.koniec === pierwsza.koniec).slice(0, 4).reduce((w, x, i) => w.concat([i + 1, 0].map((ziarno) => {
        const y = przestaw(x.mecze, (m) => ({ a: m.a, b: m.b, od: 0, zmiana: zmianaGrupy(m.grupa) }), {}, ziarno);
        return Object.assign({}, x, { mecze: y.mecze, koszt: y.koszt, zajete: zMiejsc(y.mecze) });
      })), []);
    const uklady = bazy.reduce((w, x) => w.concat([true, false].map((c) => zFinalami(x, c))), []);
    const ocena = (w) => w.zostalo * 1e9 + w.koszt + w.koniec / krok * 60;
    return uklady.reduce((a, b) => ocena(b) < ocena(a) ? b : a);
  }

  /* ---------- kontrola ręcznych poprawek ----------
     Zwraca {id meczu: [co jest nie tak]}. */
  function kolizje(lista, p) {
    const w = {}, dodaj = (id, co) => { (w[id] = w[id] || []); if (w[id].indexOf(co) === -1) w[id].push(co); };
    const l = lista.filter((m) => minuty(m.godzina) !== null);
    l.forEach((m, i) => {
      if (m.zespolA && m.zespolA === m.zespolB) dodaj(m.id, 'drużyna gra sama ze sobą');
      l.slice(i + 1).forEach((n) => {
        if (PC.util.klucz(m.dzien) !== PC.util.klucz(n.dzien)) return;
        const roznica = Math.abs(minuty(m.godzina) - minuty(n.godzina));
        if (roznica < p.mecz && m.boisko && m.boisko === n.boisko) [m, n].forEach((x) => dodaj(x.id, 'zajęte boisko ' + m.boisko));
        const wspolne = [m.zespolA, m.zespolB].filter((z) => z && (z === n.zespolA || z === n.zespolB));
        if (!wspolne.length || roznica >= p.mecz + p.odpoczynek) return;
        const pozniejszy = minuty(m.godzina) > minuty(n.godzina) ? m : n;
        wspolne.forEach((z) => dodaj(pozniejszy.id, roznica < p.mecz ? z + ' gra w tym czasie inny mecz' : z + ' odpoczywa tylko ' + (roznica - p.mecz) + ' min'));
      });
    });
    return w;
  }

  /* ---------- drużyny w finałach ----------
     Po skończonej grupie miejsca zamieniają się w nazwy, po półfinałach to samo z finałem.
     Cofnięty wynik przywraca opis miejsca. Zwraca true, gdy coś się zmieniło. */
  function rozstaw(t) {
    const W = PC.widoki.wyniki, lista = PC.store.stan().mecze.filter((m) => m.turniejId === t.id);
    if (!lista.some((m) => m.zrA || m.zrB)) return false;
    let tab = W.tabele(lista);
    const gotowa = (g) => lista.filter((m) => W.grupowy(m) && m.grupa === g).every(W.rozegrany);
    const kto = (z) => {
      if (z.zw || z.pr) {
        const m = lista.find((x) => x.kod === (z.zw || z.pr)), wygral = m ? W.zwyciezca(m) : null;
        if (!wygral || [m.zrA, m.zrB].some((x, i) => x && opisMiejsca(x) === [m.zespolA, m.zespolB][i])) return '';
        return z.zw ? wygral : (wygral === m.zespolA ? m.zespolB : m.zespolA);
      }
      if (z.naj) {
        if (!tab.every((g) => gotowa(g.grupa))) return '';
        const na = (w, v) => w.m ? v / w.m : 0;
        const l = tab.map((g) => g.wiersze[z.naj - 1]).filter(Boolean)
          .sort((a, b) => na(b, b.pkt) - na(a, a.pkt) || na(b, b.zd - b.st) - na(a, a.zd - a.st) || na(b, b.zd) - na(a, a.zd));
        return (l[z.nr - 1] || {}).zespol || '';
      }
      const g = tab.find((x) => x.grupa === z.g);
      return g && gotowa(z.g) ? (g.wiersze[z.m - 1] || {}).zespol || '' : '';
    };
    let zmiana = false;
    for (let krok = 0, nowe = true; nowe && krok < 10; krok++) {      /* każdy obieg wypełnia kolejną rundę */
      nowe = false;
      if (krok) tab = W.tabele(lista);
      lista.filter((m) => m.zrA || m.zrB).forEach((m) => [['zrA', 'zespolA'], ['zrB', 'zespolB']].forEach((p) => {
        if (!m[p[0]]) return;
        const n = kto(m[p[0]]) || opisMiejsca(m[p[0]]);
        if (m[p[1]] !== n) { m[p[1]] = n; zmiana = nowe = true; }
      }));
    }
    if (zmiana) PC.store.zapisz();
    return zmiana;
  }

  /* nazwy drużyn z meczów, bez miejsc w finałach, które nie mają jeszcze drużyny */
  function druzyny(lista) {
    const w = new Set();
    lista.forEach((m) => [['zrA', 'zespolA'], ['zrB', 'zespolB']].forEach((p) => {
      const n = String(m[p[1]] || '').trim();
      if (n && !(m[p[0]] && n === opisMiejsca(m[p[0]]))) w.add(n);
    }));
    return Array.from(w);
  }

  /* [{nazwa: 'A', druzyny: [...]}] z meczów grupowych */
  function grupy(lista) {
    const w = {};
    lista.forEach((m) => { if (!m.faza || m.faza === 'Grupa') { const g = w[m.grupa || ''] = w[m.grupa || ''] || []; [m.zespolA, m.zespolB].forEach((n) => { if (n && g.indexOf(n) === -1) g.push(n); }); } });
    return Object.keys(w).sort((a, b) => a.localeCompare(b, 'pl', { numeric: true })).map((g) => ({ nazwa: g, druzyny: w[g].sort((a, b) => a.localeCompare(b, 'pl', { numeric: true })) }));
  }

  const sprawdz = (p) => policz(Object.assign({}, p, { szybko: true }));

  return { sprawdz, LITERY, minuty, godzina, dni, sortuj, ileGrup, przydzial, finalyMozliwe, nazwaGrupy, uloz, kolizje, rozstaw, druzyny, grupy };
})();
