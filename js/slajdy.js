/* Panel turniejowy
   slajdy.js - układ dokumentów w poziomie 16:9. Korzysta z niego organizer. Regulamin i harmonogram idą na A4 (a4.js),
   a ich okładki i terminarze zostają tu na wersję pod konkretnego organizatora.
   Budowa i wygląd z dokumentów prawdziwego turnieju: okładka, strony z treścią, terminarze,
   organizer. Dokument ma być prosty do dalszej edycji w Canvie: osobne pola tekstowe, prostokąty, tabele i zdjęcia, bez rastrów i efektów.
   Tło jest zawsze białe, a dolny pasek i akcenty mają główny kolor strony internetowej.

   Strona = {tlo, dok, el: [...]}, wymiary w punktach na polu 1440 x 810. Elementy:
     p  prostokąt      {x,y,w,h,k,a(krycie),r(promień)}
     w  wielokąt       {pkt:[[x,y]...],k}
     o  obraz          {x,y,w,h,src,dop:'wypelnij'|'zmiesc',kolo,cien(przyciemnienie zdjęcia),doLewej}
     t  tekst          {x,y,w,h,ak:[{f:[{s,k,g,kur,luka}],od}],roz,inter,k,kroj:'M'|'A',wyr:'l|c|r',pion:'g|s|d',cien,obrot}
     b  tabela         {x,y,kol:[],rz:[],kom:[[{s,tlo,k,g,kur,span}]],roz,linia,wyr}
   Podgląd rysuje dokument.js, PDF i plik dla Canvy dokument.py. */

window.PC = window.PC || {};

PC.slajdy = (function () {
  const U = () => PC.util;
  const S = () => PC.store;
  const W = 1440, H = 810;
  const SZARY = '#D9D9D9', BIEL = '#FFFFFF', CZERN = '#000000', INK = '#14161A', JASNY = '#F3F4F6';
  let poLogo = null;       /* co odświeżyć, gdy logo skończy się przygotowywać */

  /* ---------- styl organizatora ---------- */

  function jasnosc(h) { const n = parseInt(String(h).slice(1), 16); return (0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255; }

  /* Kolor dokumentów to główny kolor strony internetowej turnieju. Turniej bez ustawionej strony bierze go z ostatniej strony organizatora. */
  function kolorStrony(t) {
    const daj = (x) => { const k = ((x || {}).stronaWynikow || {}).kolor || ''; return /^#[0-9a-f]{6}$/i.test(k) ? k : ''; };
    return daj(t) || S().turniejeChrono().map(daj).filter(Boolean).pop() || '#D4B36B';
  }
  /* ten sam kolor na białej kartce: przyciemniony tyle, żeby dało się czytać litery */
  function naBialym(h) {
    const kan = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }, n = parseInt(h.slice(1), 16);
    let c = [n >> 16, n >> 8 & 255, n & 255];
    while (1.05 / (0.2126 * kan(c[0]) + 0.7152 * kan(c[1]) + 0.0722 * kan(c[2]) + 0.05) < 4.6) c = c.map((v) => v * 0.96);
    return '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  }

  function styl(t) {
    const db = S().stan(), p = db.profil || {}, o = (db.ustawienia || {}).oprawa || {}, ws = t.stronaWynikow || {};
    const kolor = kolorStrony(t), zrodlo = ws.logoStrony || p.logo || '';
    const logo = zrodlo ? PC.obrazy.logoMenu(zrodlo, () => { if (poLogo) poLogo(); }) || { src: zrodlo } : null;
    return { t: t, p: p, kolor: kolor, akcent: naBialym(kolor), naKolorze: jasnosc(kolor) > 0.5 ? CZERN : BIEL, logo: logo, nazwa: p.skrot || p.nazwa || t.nazwa || '',
      okladka: o.okladka || '', kontakt: o.kontakt || '', wyniki: String(o.wyniki || '').trim() };
  }

  /* ---------- mierzenie tekstu ---------- */

  const plotno = document.createElement('canvas').getContext('2d');
  /* Montserrat jest szerszy od kroju zastępczego, więc liczymy z zapasem i tekst mieści się też w Canvie */
  function szer(s, roz, o) {
    const a = (o || {}).kroj === 'A';
    plotno.font = ((o || {}).g ? 'bold ' : '') + '100px ' + (a ? 'Anton, Impact' : 'Arial, sans-serif');
    return plotno.measureText(s).width * roz / 100 * (a ? 1.04 : 1.16);
  }
  function linii(tekst, w, roz, o) {
    return String(tekst).split('\n').reduce((ile, l) => {
      let n = 1, x = 0;
      l.split(' ').forEach((s) => { const d = szer(s + ' ', roz, o); if (x && x + d > w + roz * 0.3) { n++; x = 0; } x += d; });
      return ile + n;
    }, 0);
  }
  const napis = (a) => a.f.map((x) => x.s).join('');
  const wys = (ak, w, roz, inter, o) => ak.reduce((s, a, i) => s + linii(napis(a), w, roz, Object.assign({ g: a.f.some((x) => x.g) }, o)) * roz * inter + (i ? (a.od || 0) * roz : 0), 0);
  function zmiesc(ak, w, h, maks, min, inter, o) { let r = maks; while (r > min && wys(ak, w, r, inter, o) > h) r -= 0.5; return r; }

  /* ---------- cegiełki ---------- */

  const ak = (s, o) => ({ f: [Object.assign({ s: s }, o)] });
  const p = (x, y, w, h, k, o) => Object.assign({ t: 'p', x: x, y: y, w: w, h: h, k: k }, o);
  const tekst = (x, y, w, h, roz, tresc, o) => Object.assign({ t: 't', x: x, y: y, w: w, h: h, roz: roz, inter: 1.3, k: INK, ak: typeof tresc === 'string' ? [ak(tresc)] : tresc }, o);
  const haslo = (x, y, w, h, roz, s, o) => {      /* wielkie pochyłe litery */
    let r = roz; while (r > 12 && szer(s, r, { kroj: 'A' }) > w - r * 0.3) r -= 1;
    return tekst(x, y, w, h, r, [ak(s)], Object.assign({ kroj: 'A', kur: true, wyr: 'c', pion: 's', inter: 1.25 }, o));
  };

  function logo(st, x, y, w, h) {
    if (!st.logo) return [haslo(x, y, w, h, h * 0.75, st.nazwa.toUpperCase(), { k: st.akcent, wyr: 'l' })];
    const l = [{ t: 'o', x: x, y: y, w: w, h: h, src: st.logo.src, dop: 'zmiesc', doLewej: true }];
    /* białe logo na białej kartce dostaje ciemne pole */
    return st.logo.biale ? [p(x - 10, y - 8, Math.min(w, h * st.logo.proporcje) + 20, h + 16, INK, { r: 8 })].concat(l) : l;
  }

  /* dolny pasek: sam kolor strony internetowej */
  const pas = (st) => [p(0, 774, W, 36, st.kolor)];
  /* tytuł po prawej stronie logo */
  const zakladka = (st, tytul) => { const a = [ak(tytul, { g: true, k: st.akcent })]; return [tekst(700, 36, 682, 76, zmiesc(a, 660, 70, 46, 22, 1.25), a, { wyr: 'r', pion: 's', inter: 1.25 })]; };

  /* ---------- wspólny wygląd stron: wielki tytuł, zdjęcie do krawędzi, cienkie linie ---------- */

  const SZARE = '#5B6068', LINIA = '#DADDE1';
  const waskie = (st, w, h) => st.logo ? Math.min(w, h * (st.logo.proporcje || 3)) : 0;
  /* tytuł wersalikami po lewej, małe logo w prawym górnym rogu (chyba że stoi tam zdjęcie) */
  function naglowek(st, tytul, o) {
    const q = o || {}, w = q.w || 1264, lw = q.bezLogo ? 0 : waskie(st, 240, 62);
    return [haslo(82, 44, w - (lw ? lw + 40 : 0), 110, q.roz || 78, String(tytul).toUpperCase(), { wyr: 'l', inter: 1.2 })].concat(lw ? logo(st, 1352 - lw, 62, lw, 62) : []);
  }
  /* zdjęcie od `x` do prawej krawędzi, ścięte tak jak pochyłe litery, z paskiem w kolorze strony */
  const zdjecieBok = (st, src, x) => [{ t: 'o', x: x, y: 0, w: W - x, h: 774, src: src, dop: 'wypelnij' },
    { t: 'w', k: BIEL, pkt: [[x - 8, 0], [x + 134, 0], [x + 3, 774], [x - 8, 774]] }, { t: 'w', k: st.kolor, pkt: [[x + 130, 0], [x + 152, 0], [x + 22, 774], [x, 774]] }];
  /* długie hasło wielkimi literami łamane na wiersze */
  function hasloLamane(x, y, w, h, roz, s, o) {
    let r = roz, l;
    const lam = () => { l = ['']; String(s).toUpperCase().split(/\s+/).forEach((a) => { const b = (l[l.length - 1] + ' ' + a).trim(); if (l[l.length - 1] && szer(b, r, { kroj: 'A' }) > w - r * 0.3) l.push(a); else l[l.length - 1] = b; }); };
    for (lam(); r > 14 && (l.length * r * 1.16 > h || l.some((a) => szer(a, r, { kroj: 'A' }) > w - r * 0.3)); lam()) r -= 1;
    return tekst(x, y, w, h, r, l.map((a) => ak(a)), Object.assign({ kroj: 'A', kur: true, wyr: 'l', inter: 1.16 }, o));
  }
  /* kwoty i daty grubo, [uzupełnij: ...] podświetlone */
  const zLiczbami = (s, w) => String(s).split(/(\[uzupełnij[^\]]*\]|\d[\d\s]*(?:,\d\d)?\s?zł(?:\/os\.)?|\d{1,2}\.\d{2}\.\d{4})/).filter(Boolean).map((x) => Object.assign({}, w, { s: x }, /^\[uzupełnij/.test(x) ? { luka: true } : /^\d.*(zł|os\.|\d{4})$/.test(x) ? { g: true } : {}));
  /* Tekst organizatora jako wiersze: zapowiedź z dwukropkiem jest nagłówkiem, „- punkt” dostaje linię pod spodem.
     Zwraca listę stron z elementami, bo długi tekst przechodzi dalej zamiast maleć do nieczytelnego. */
  function wiersze(st, tresc, x, y, w, h, maks) {
    const l = String(tresc || '').split('\n').map((s) => s.trim()).filter(Boolean).map((s) => /:$/.test(s) ? { gl: true, s: s } : /^[-•] /.test(s) ? { pkt: true, s: s.slice(2) } : { s: s });
    const mierz = (r) => l.map((a) => linii(a.s, w, r, { g: a.gl }) * r * 1.3 + r * (a.gl ? 0.55 : a.pkt ? 0.8 : 0.7));
    let r = maks || 30;
    while (r > 22 && mierz(r).reduce((a, b) => a + b, 0) > h) r -= 0.5;
    const strony = [[]]; let gdzie = 0;
    mierz(r).forEach((v, i) => {
      const a = l[i], nast = mierz(r)[i + 1] || 0;
      if (gdzie && gdzie + v + (a.gl ? nast : 0) > h) { strony.push([]); gdzie = 0; }
      const el = strony[strony.length - 1], yy = y + gdzie;
      el.push(tekst(x, yy, w, v, r, [{ f: zLiczbami(a.s, a.gl ? { g: true, k: st.akcent } : {}) }], { pion: a.pkt ? 's' : 'g', inter: 1.3 }));
      if (a.pkt) el.push(p(x, yy + v - 1, w, 1.5, LINIA));
      gdzie += v;
    });
    return strony;
  }
  /* podpis i pod nim wartość, nad nimi linia */
  const dana = (x, y, w, podpis, wartosc, o) => { const q = o || {}, b = [{ f: zLiczbami(wartosc, { g: true }) }]; return [p(x, y, w, 1.5, LINIA), tekst(x, y + 14, w, 28, 18, podpis, { k: SZARE }), tekst(x, y + 42, w, q.h || 48, zmiesc(b, w, q.h || 48, q.roz || 30, 14, 1.25), b, { inter: 1.25 })]; };

  /* ---------- strony wspólne ---------- */

  function okladka(st, tytul) {
    const u = U(), t = st.t, w = st.okladka ? 730 : 1264, pod = [t.dataOd ? u.fmtZakres(t.dataOd, t.dataDo) : '', t.rocznik ? 'Rocznik ' + t.rocznik : ''].filter(Boolean).join('   ');
    const el = st.okladka ? zdjecieBok(st, st.okladka, 730) : [];
    if (!st.okladka) el.push(haslo(700, 60, 700, 640, 420, String(t.rocznik || t.edycjaNr || new Date(t.dataOd || Date.now()).getFullYear()), { k: st.kolor, wyr: 'r' }));
    return { tlo: BIEL, el: el.concat(logo(st, 88, 74, 420, 120), [
      hasloLamane(82, 262, st.okladka ? w - 88 : 800, 230, 168, tytul, { pion: 'd' }),
      tekst(88, 520, w - 88, 60, zmiesc([ak(pod, { g: true })], w - 100, 56, 40, 18, 1.3), [ak(pod, { g: true, k: st.akcent })]),
      tekst(88, 584, w - 110, 110, zmiesc([ak(t.miejsce || '')], w - 120, 104, 28, 14, 1.35), t.miejsce || '', { inter: 1.35 })], pas(st)) };
  }

  function kontakt(st, tytul) {
    const q = st.p, foto = st.kontakt || st.okladka, l = foto ? zdjecieBok(st, foto, 760) : [], w = foto ? 640 : 1264;
    l.push.apply(l, logo(st, 88, 62, 300, 76));
    if (tytul) l.push(hasloLamane(82, 176, w, 250, 82, tytul));
    l.push(tekst(88, 462, w, 56, zmiesc([ak(q.osoba || q.nazwa || '', { g: true })], w, 54, 40, 18, 1.25), [ak(q.osoba || q.nazwa || '', { g: true })], { inter: 1.25 }), tekst(88, 516, w, 40, 24, 'Organizator turnieju', { k: SZARE }));
    [q.telefon, q.email].filter(Boolean).forEach((x, i) => l.push(tekst(88, 588 + i * 54, w - 40, 50, zmiesc([ak(x, { g: true })], w - 60, 48, 34, 14, 1.3), [ak(x, { g: true, k: st.akcent })])));
    return { tlo: BIEL, dok: 'kontakt', el: l.concat(pas(st)) };
  }

  const patron = (x) => /patron/i.test(x.typ || ''), glowny = (x) => /g[łl][óo]wn/i.test((x.typ || '') + ' ' + (x.zakres || ''));
  function podzialPartnerow(st) {
    const l = PC.widoki.partnerzy.wszyscy(st.t.id);
    return [['PATRONAT HONOROWY', l.filter(patron)], ['GŁÓWNY PARTNER TURNIEJU', l.filter((x) => glowny(x) && !patron(x))], ['PARTNERZY I SPONSORZY', l.filter((x) => !patron(x) && !glowny(x))]].filter((x) => x[1].length);
  }
  /* znak partnera, a bez niego sama nazwa */
  function znaki(lista, x, y, w, h, wRzedzie) {
    const n = Math.min(lista.length, wRzedzie), rz = Math.ceil(lista.length / n), cw = w / n, ch = h / rz, m = Math.min(16, cw * 0.1);
    return lista.map((a, i) => { const cx = x + i % n * cw + m, cy = y + Math.floor(i / n) * ch + 5, b = cw - 2 * m, c = ch - 10;
      return a.logo ? { t: 'o', x: cx, y: cy, w: b, h: c, src: a.logo, dop: 'zmiesc' } : tekst(cx, cy, b, c, zmiesc([ak(a.nazwa, { g: true })], b, c, 24, 9, 1.2), [ak(a.nazwa, { g: true })], { k: CZERN, wyr: 'c', pion: 's', inter: 1.2 }); });
  }
  function partnerzy(st) {
    const g = podzialPartnerow(st);
    if (!g.length) return [];
    const h = Math.min(210, 590 / g.length - 14), l = naglowek(st, 'Partnerzy i patroni');
    g.forEach((x, i) => { const y = 176 + i * (h + 14); l.push(p(88, y, 1264, 1.5, LINIA), tekst(88, y + 12, 1200, 30, 18, [ak(x[0], { g: true })], { k: SZARE })); l.push.apply(l, znaki(x[1], 72, y + 48, 1296, h - 58, 7)); });
    return [{ tlo: BIEL, el: l.concat(pas(st)) }];
  }

  function live(st) {
    if (!st.wyniki) return [];
    const adres = /^https?:/i.test(st.wyniki) ? st.wyniki : 'https://' + st.wyniki, czysty = adres.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
    return [{ tlo: BIEL, el: [haslo(98, 110, 860, 250, 150, 'OBSERWUJ', { wyr: 'l' }), haslo(98, 300, 860, 250, 150, 'WYNIKI LIVE!', { wyr: 'l', k: st.akcent }),
      { t: 'o', x: 1045, y: 165, w: 310, h: 310, src: '/api/qr?t=' + encodeURIComponent(adres), dop: 'zmiesc' },
      tekst(98, 580, 1280, 70, zmiesc([ak(czysty, { g: true })], 1280, 60, 40, 18, 1.3), [ak(czysty, { g: true })], { wyr: 'r', pion: 's' })].concat(pas(st)) }];
  }

  const przekladka = (st, a, b) => ({ tlo: BIEL, el: [haslo(120, 130, 1200, 280, 220, a.toUpperCase()), haslo(120, 390, 1200, 250, 190, b, { k: st.akcent })].concat(pas(st)) });

  /* ---------- strona z treścią ---------- */

  /* Linie z pola tekstowego: „- Etykieta: wartość” dostaje kolor marki, godziny ważnych punktów są grube, a [dopisek] pochyły. */
  function akapity(st, tresc, o) {
    const l = String(tresc || '').split('\n').map((x) => x.trim()).filter(Boolean), et = /^- ([^:]{2,60}): (.+)$/;
    const krotkie = l.length && l.every((x) => et.test(x) && x.length < 90), wazne = (o || {}).wazne;
    const tnij = (s, w) => s.split(/(\[[^\]]*\])/).filter(Boolean).map((x) => /^\[uzupełnij/.test(x) ? Object.assign({}, w, { s: x, luka: true }) : x[0] === '[' ? Object.assign({}, w, { s: x, kur: true, g: false }) : Object.assign({}, w, { s: x }));
    return l.map((x) => {
      const m = et.exec(x), n = wazne && /^([^:]{2,60}): (.+)$/.exec(x);
      if (n) return { od: 0.8, f: [{ s: n[1] + ': ', g: true, kur: true }].concat(tnij(n[2], { kur: true, k: st.akcent })) };
      if (m) return { od: krotkie ? 0 : 0.35, f: [{ s: m[1] + (krotkie ? ' ' : ': '), k: st.akcent, g: true }].concat(tnij(m[2], { g: krotkie })) };
      if (x.indexOf('- ') === 0) return { f: tnij('•  ' + x.slice(2), {}) };
      const gruby = (o || {}).program && /start rozgrywek|dzień [ivx]+ rozgrywek|otwarcie|ceremonia/i.test(x);
      return { od: (o || {}).program ? 0 : 0.35, f: tnij(x, { g: gruby }) };
    });
  }

  function tresc(st, tytul, lista, o) {
    const q = o || {}, inter = 1.32, y = q.etykieta ? 262 : 216, h = 706 - y, w = 1264, maks = q.maks || 32;
    /* tekst, który wymagałby drobnego pisma, dzieli się równo na kilka stron */
    const podziel = (n) => {
      const calosc = wys(lista, w, 24, inter), w2 = [[]]; let suma = 0;
      lista.forEach((x) => { const v = wys([x], w, 24, inter); if (w2.length < n && suma + v / 2 > calosc * w2.length / n) w2.push([]); w2[w2.length - 1].push(x); suma += v; });
      /* wiersz zakończony dwukropkiem zapowiada następny, więc idzie z nim na nową stronę */
      w2.forEach((c, i) => { const f = c.length > 1 && w2[i + 1] ? c[c.length - 1].f : []; if (f.length && /:\s*$/.test(f[f.length - 1].s)) w2[i + 1].unshift(c.pop()); });
      return w2;
    };
    let czesci = [lista], roz = maks;
    for (let n = 1; n <= 8; n++) { czesci = podziel(n); roz = Math.min.apply(null, czesci.map((c) => zmiesc(c, w, h, maks, 9, inter))); if (roz >= 24 || n >= lista.length) break; }
    return (lista.length ? czesci : [[ak(' ')]]).map((c, i) => ({ tlo: BIEL, dok: q.dok, el: naglowek(st, tytul + (i ? ' (cd.)' : '')).concat(
      q.etykieta ? [tekst(82, 208, 1270, 46, 34, [ak(q.etykieta, { g: true, k: st.akcent })])] : [], [tekst(82, y, w, h, roz, c, { inter: inter })], pas(st)) }));
  }

  /* ---------- tabele ---------- */

  /* wiersze: [[{s, tlo, span, g}]]; wysokość wierszy z treści, całość mieści się w polu */
  function tabela(st, x, y, kol, h, glowa, wiersze, o) {
    const q = o || {}, rz = [glowa.map((s) => ({ s: s, tlo: st.kolor, k: st.naKolorze, g: true }))].concat(wiersze.map((w) => w.map((c) => Object.assign({ k: CZERN }, c))));
    const licz = (roz) => rz.map((w) => { let i = 0; return Math.max.apply(null, w.map((c) => { const sz = kol.slice(i, i += c.span || 1).reduce((a, b) => a + b, 0) - 16; return linii(c.s || '', sz, roz, { g: c.g }); })) * roz * 1.25 + roz * (q.luz || 0.9); });
    const slowa = (roz) => rz.every((w) => { let i = 0; return w.every((c) => { const sz = kol.slice(i, i += c.span || 1).reduce((a, b) => a + b, 0) - 12; return String(c.s || '').split(/\s/).every((s) => szer(s, roz, { g: c.g }) <= sz); }); });
    let roz = q.maks || 20;
    while (roz > 6 && (licz(roz).reduce((a, b) => a + b, 0) > h || !slowa(roz))) roz -= 0.5;
    let wysokosci = licz(roz);
    const suma = wysokosci.reduce((a, b) => a + b, 0), r = Math.min(q.rozciagnij ? 3 : 1, h / suma, (q.rzad || 46) / Math.min.apply(null, wysokosci));
    wysokosci = wysokosci.map((v) => v * r);
    return { t: 'b', x: x, y: y, kol: kol, rz: wysokosci, kom: rz, roz: roz, linia: '#C9CDD2', wyr: 'c' };
  }

  /* biała strona terminarza: legenda grup albo naprzemienne wiersze; {godz, kom: [{s, szary}]} */
  function terminarz(st, tytul, boiska, wiersze, o) {
    const q = o || {}, MAKS = 22, l = [], stron = Math.max(1, Math.ceil(wiersze.length / MAKS)), naStrone = Math.ceil(wiersze.length / stron);
    for (let i = 0; i < wiersze.length; i += naStrone) {
      const cz = wiersze.slice(i, i + naStrone), g = 190, bk = (1396 - g) / boiska.length;
      const el = logo(st, 82, 20, 560, 78).concat([tekst(76, 100, 1000, 54, 42, tytul + (i ? ' (cd.)' : ''), { k: CZERN, inter: 1.2 })]);
      (q.legenda || []).forEach((n, j) => el.push(p(1118, 50 + j * 38, 64, 29, CZERN), p(1119, 51 + j * 38, 62, 27, j ? BIEL : SZARY), tekst(1192, 46 + j * 38, 230, 36, 23, n, { k: CZERN, pion: 's' })));
      el.push(tabela(st, 22, 164, [g].concat(boiska.map(() => bk)), 550, ['Godzina'].concat(boiska), cz.map((w) => w.calosc ? [{ s: w.godz }, { s: w.calosc, span: boiska.length }] : [{ s: w.godz, tlo: BIEL }].concat(w.kom.map((c) => ({ s: c.s, tlo: c.szary ? SZARY : BIEL })))), { maks: 16, rozciagnij: true, luz: 0.7 }));
      l.push({ tlo: BIEL, el: el.concat(pas(st)) });
    }
    return l;
  }

  /* rozpiska godzinowa: bloki kolumn [{glowa, d: [nazwy]}] */
  function rozpiska(st, tytul, bloki, o) {
    const el = naglowek(st, tytul), ile = bloki.reduce((a, b) => a + b.length, 0), przerwa = 54;
    const jedn = Math.min(420, (1264 - przerwa * (bloki.length - 1)) / ile), calosc = jedn * ile + przerwa * (bloki.length - 1);
    let x = 88;
    const tab = bloki.map((b) => { const m = Math.max.apply(null, b.map((k) => k.d.length).concat(1)), e = tabela(st, x, 180, b.map(() => jedn), 530, b.map((k) => k.glowa), Array.from({ length: m }, (_, i) => b.map((k) => ({ s: k.d[i] || '' }))), { maks: 27, luz: 1.5, rozciagnij: true, rzad: 72 }); x += jedn * b.length + przerwa; return e; });
    /* jeden rozmiar pisma w obu tabelach */
    const roz = Math.min.apply(null, tab.map((e) => e.roz));
    tab.forEach((e) => { e.roz = roz; });
    return { tlo: BIEL, dok: (o || {}).dok, el: el.concat(tab, pas(st)) };
  }

  /* ---------- drużyny: herb albo inicjały ---------- */

  function herb(st, n, x, y, d) {
    const h = ((S().stan().ustawienia || {}).herby || {})[U().klucz(n)];
    if (h) return [{ t: 'o', x: x, y: y, w: d, h: d, src: h, dop: 'zmiesc' }];
    const s = String(n).split(/\s+/).filter((a) => /[A-ZĄĆĘŁŃÓŚŹŻ0-9]/i.test(a[0])).map((a) => a[0]).join('').slice(0, 3).toUpperCase();
    return [p(x, y, d, d, '#1A1A1A', { r: d / 2 }), p(x + d * 0.06, y + d * 0.06, d * 0.88, d * 0.88, BIEL, { r: d * 0.44 }), tekst(x, y, d, d, d * (s.length > 2 ? 0.29 : 0.36), [ak(s, { g: true })], { k: CZERN, wyr: 'c', pion: 's', inter: 1.1 })];
  }

  const MIES = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
  function dataSlownie(a, b) {
    const x = U().dataObj(a), y = U().dataObj(b || a);
    if (!x) return '';
    return x.getMonth() === y.getMonth() ? x.getDate() + (x.getDate() !== y.getDate() ? '-' + y.getDate() : '') + ' ' + MIES[x.getMonth()] : x.getDate() + ' ' + MIES[x.getMonth()] + ' - ' + y.getDate() + ' ' + MIES[y.getMonth()];
  }

  function grupy(st, lista) {
    const t = st.t, g = podzialPartnerow(st), dol = g.length ? 680 : H, l = [];
    for (let i = 0; i < lista.length; i += 4) {
      const cz = lista.slice(i, i + 4), ile = Math.max(3, cz.length), w = (1350 - (ile - 1) * 44) / ile, x0 = (W - cz.length * w - (cz.length - 1) * 44) / 2, el = logo(st, 34, 34, 900, 150);
      if (t.edycjaNr) el.push(haslo(1050, 92, 110, 100, 78, String(t.edycjaNr), { k: st.akcent, wyr: 'r' }));
      el.push(tekst(1172, 104, 260, 80, 18, [ak(t.edycjaNr ? 'EDYCJA' : 'TURNIEJ', { g: true, kur: true })].concat(t.rocznik ? [ak('ROCZNIK ' + t.rocznik, { g: true, kur: true })] : [], t.dataOd ? [ak(dataSlownie(t.dataOd, t.dataDo).toUpperCase(), { g: true, kur: true, k: st.akcent })] : [])));
      const maks = Math.max.apply(null, cz.map((x) => x.druzyny.length)), rz = Math.min(58, (dol - 20 - 282) / maks);
      cz.forEach((x, j) => {
        const kx = x0 + j * (w + 44);
        el.push(p(kx, 274, w, rz * maks + 14, JASNY, { r: 10 }), p(kx, 240, w, 34, st.kolor), tekst(kx, 240, w, 34, 19, [ak(x.nazwa ? PC.uklad.nazwaGrupy(x.nazwa).toUpperCase() : 'DRUŻYNY', { g: true, kur: true })], { k: st.naKolorze, wyr: 'c', pion: 's' }));
        x.druzyny.forEach((n, k) => { const y = 281 + k * rz, d = Math.min(42, rz - 8), a = [ak(String(n).toUpperCase(), { g: true })];
          el.push.apply(el, herb(st, n, kx + 12, y + (rz - d) / 2, d)); el.push(tekst(kx + d + 24, y, w - d - 32, rz, zmiesc(a, w - d - 32, rz - 4, 15, 7, 1.2), a, { k: '#1A1A1A', pion: 's', inter: 1.2 })); });
      });
      if (g.length) {
        el.push(p(0, dol, W, H - dol, BIEL));
        const suma = g.reduce((a, x) => a + Math.max(2, x[1].length), 0); let x = 12;
        g.forEach((q, k) => { const sz = 1416 * Math.max(2, q[1].length) / suma; if (k) el.push(p(x, dol + 14, 3, H - dol - 30, CZERN)); el.push(tekst(x + 14, dol + 10, sz - 20, 22, zmiesc([ak(q[0], { g: true })], sz - 20, 20, 13, 7, 1.3), [ak(q[0], { g: true })], { k: CZERN })); el.push.apply(el, znaki(q[1], x + 8, dol + 34, sz - 12, H - dol - 42, 12)); x += sz; });
      }
      l.push({ tlo: BIEL, el: el });
    }
    return l;
  }

  /* ---------- karta „Wygląd” w regulaminie, harmonogramie i organizerze ---------- */

  const oprawa = () => (S().stan().ustawienia || {}).oprawa || {};
  const zapiszOprawe = (z) => S().zmien((db) => { db.ustawienia = db.ustawienia || {}; db.ustawienia.oprawa = Object.assign({}, db.ustawienia.oprawa, z); });
  function wygladHTML(bezWynikow) {
    const u = U(), o = oprawa(), mini = (src, co) => '<span class="sl-mini"><img src="' + u.esc(src) + '" alt=""><button class="ikonka" data-sl-usun="' + co + '" title="Usuń zdjęcie">✕</button></span>';
    return '<div class="karta"><div class="karta__naglowek"><h2>Wygląd dokumentów</h2></div><div class="sl-wyglad">' +
      '<div><strong>Okładka</strong>' + (o.okladka ? mini(o.okladka, 'okladka') : '') + '<button class="btn btn--maly" data-sl-wgraj="okladka">Wgraj zdjęcie</button></div>' +
      '<div><strong>Strona z kontaktem</strong>' + (o.kontakt ? mini(o.kontakt, 'kontakt') : '') + '<button class="btn btn--maly" data-sl-wgraj="kontakt">Wgraj zdjęcie</button></div>' +
      (bezWynikow ? '</div></div>' : '<label><strong>Adres strony z wynikami</strong><input type="url" class="pole-inline" id="sl-wyniki" placeholder="https://" value="' + u.esc(o.wyniki || '') + '"></label></div></div>');
  }
  function podepnijWyglad(root) {
    root.querySelectorAll('[data-sl-wgraj]').forEach((b) => { b.onclick = () => { const k = b.getAttribute('data-sl-wgraj');
      PC.obrazy.wybierz({ maks: 2000 }, (a) => zapiszOprawe({ [k]: a[0] })); }; });
    root.querySelectorAll('[data-sl-usun]').forEach((b) => { b.onclick = () => zapiszOprawe({ [b.getAttribute('data-sl-usun')]: '' }); });
    const w = root.querySelector('#sl-wyniki');
    if (w) w.onchange = () => zapiszOprawe({ wyniki: w.value.trim() });
  }

  return { W, H, JASNY, styl, kolorStrony, naBialym, pas, logo, ak, p, tekst, haslo, szer, zmiesc, akapity, okladka, kontakt, partnerzy, live, przekladka, tresc, terminarz, rozpiska, grupy, herb, naglowek, zdjecieBok, hasloLamane, zLiczbami, wiersze, dana, LINIA, SZARE, zakladka, dataSlownie, podzialPartnerow, wygladHTML, podepnijWyglad,
    poLogo: (fn) => { poLogo = fn; } };
})();
