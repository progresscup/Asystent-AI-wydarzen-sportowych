/* Panel turniejowy
   a4.js - regulamin i harmonogram na białej, pionowej kartce A4 (595 x 842 punkty).
   Treść płynie z góry na dół i sama przechodzi na następną stronę. Elementy strony są takie jak w slajdy.js,
   podgląd rysuje dokument.js, PDF i plik dla Canvy dokument.py. `strefy` to klikalne pola paragrafów na podglądzie. */

window.PC = window.PC || {};

PC.a4 = (function () {
  const W = 595, H = 842, M = 46, DOL = H - 40, SZER = W - 2 * M, CZERN = '#14161A', SZARY = '#F3F4F6', PODPIS = '#5B6068', LINIA = '#DADDE1';
  const plotno = document.createElement('canvas').getContext('2d');
  function szer(s, roz, g) { plotno.font = (g ? 'bold ' : '') + '100px Arial, sans-serif'; return plotno.measureText(s).width * roz / 100 * 1.004; }

  /* ile linii zajmie akapit złożony z fragmentów {s, g} */
  function linii(f, w, roz) {
    let n = 1, x = 0;
    f.forEach((q) => String(q.s || '').split('\n').forEach((l, i) => {
      if (i) { n++; x = 0; }
      (l.match(/\S+\s*|\s+/g) || []).forEach((s) => {
        const czysty = szer(s.trim(), roz, q.g);
        if (x && x + czysty > w) { n++; x = 0; }
        x += szer(s, roz, q.g);
        if (czysty > w) { n += Math.floor(czysty / w); x = czysty % w; }
      });
    }));
    return n;
  }
  const tekst = (x, y, w, h, roz, f, o) => Object.assign({ t: 't', x: x, y: y, w: w, h: h, roz: roz, inter: 1.35, k: CZERN, ak: [{ f: f }] }, o);

  function nowy(t, tytul) {
    const u = PC.util, st = PC.slajdy.styl(t), strony = [];
    let el, strefy, y;
    const strona = () => { el = []; strefy = []; strony.push({ tlo: '#FFFFFF', el: el, strefy: strefy }); y = 46; };
    const miejsce = (h) => { if (y + h > DOL && y > 46) { strona(); return true; } return false; };

    /* wielkie pochyłe litery jak na stronach zaproszenia; długi tytuł maleje do jednej linii */
    const haslo = (x, w, h, roz, napis, o) => { let q = roz; while (q > 9 && PC.slajdy.szer(napis, q, { kroj: 'A' }) > w - q * 0.3) q -= 0.5; return tekst(x, y, w, h, q, [{ s: napis }], Object.assign({ kroj: 'A', kur: true, pion: 's', inter: 1.2 }, o)); };

    strona();
    y = 36;
    const lw = st.logo ? Math.min(150, 50 * (st.logo.proporcje || 3)) : 0;
    if (lw) el.push.apply(el, PC.slajdy.logo(st, W - M - lw, 42, lw, 50));
    el.push(haslo(M - 3, SZER - (lw ? lw + 20 : 0), 62, 50, tytul.toUpperCase())); y += 66;
    [[[t.nazwa, t.rocznik ? 'rocznik ' + t.rocznik : ''].filter(Boolean).join(', '), 13, CZERN], [[t.dataOd ? u.fmtZakres(t.dataOd, t.dataDo) : '', t.miejsce].filter(Boolean).join(', '), 10.5, PODPIS]].filter((x) => x[0]).forEach((x) => {
      const f = [{ s: x[0], g: x[2] === CZERN }], h = linii(f, SZER, x[1]) * x[1] * 1.35;
      el.push(tekst(M, y, SZER, h, x[1], f, { k: x[2] })); y += h + 2;
    });
    y += 7; el.push({ t: 'p', x: M, y: y, w: SZER, h: 5, k: st.kolor }); y += 20;

    function naglowek(s, zapas, roz) {
      const h = (roz || 17) * 1.4;
      miejsce(h + 8 + (zapas || 0));
      el.push(haslo(M - 1, SZER, h, roz || 17, String(s).toUpperCase())); y += h + 7;
    }

    /* [uzupełnij: ...] podświetlone, inne [dopiski] pochyłe */
    const frag = (s, w) => String(s).split(/(\[[^\]]*\])/).filter(Boolean).map((x) => Object.assign({}, w, { s: x }, /^\[uzupełnij/.test(x) ? { luka: true } : x[0] === '[' ? { kur: true, g: false } : {}));
    const ROZ = 10, IN = 1.4;

    /* Linie tekstu na wiersze strony: „- Etykieta: wartość” i godziny planu w dwóch kolumnach, krótkie dane w siatce,
       punkty z numerem w kolorze, zwykłe zdania. Zwraca [{h, od, rysuj}]. */
    function wiersze(tresc, o) {
      const q = o || {}, l = String(tresc || '').split('\n').map((x) => x.trim()).filter(Boolean).map((x) => {
        const m = q.program && /^((?:od |do |ok\. )?\d{1,2}:\d{2}(?:\s*[-–,]\s*\d{1,2}:\d{2})*)\s*[-–:]?\s+(.+)$/.exec(x) || (q.wazne ? /^(?:- )?([^:]{2,60}): (.+)$/ : /^- ([^:]{2,60}): (.+)$/).exec(x);
        if (m) return { et: m[1], s: m[2] };
        const n = /^(\d{1,2}\.|[-•])\s+(.+)$/.exec(x);
        return n ? { nr: n[1] === '-' ? '•' : n[1], s: n[2] } : { s: x, zap: /:$/.test(x) };
      });
      const w = [];
      for (let i = 0; i < l.length;) {
        let j = i; while (j < l.length && l[j].et) j++;
        const blok = l.slice(i, j);
        if (blok.length > 2 && !q.program && blok.every((a) => a.et.length < 26 && a.s.length < 48)) {
          const kw = (SZER - 32) / 3;
          for (let k = 0; k < blok.length; k += 3) {
            const c = blok.slice(k, k + 3), h = Math.max.apply(null, c.map((a) => linii(frag(a.s, { g: true }), kw, 12) * 12 * 1.3)) + 32;
            w.push({ h: h, od: 0, siatka: true, rysuj: () => c.forEach((a, n) => { const x = M + n * (kw + 16); el.push({ t: 'p', x: x, y: y, w: kw, h: 0.8, k: LINIA }, tekst(x, y + 6, kw, 13, 8.5, [{ s: a.et.charAt(0).toUpperCase() + a.et.slice(1) }], { k: PODPIS }), tekst(x, y + 19, kw, h - 26, 12, frag(a.s, { g: true }), { inter: 1.3 })); }) });
          }
          i = j; continue;
        }
        if (blok.length) {
          const ew = Math.min(170, Math.max.apply(null, blok.map((a) => szer(a.et, ROZ, true))) + 18);
          blok.forEach((a, n) => { const f = frag(a.s, q.program && /ceremonia|rozgrywek|finał/i.test(a.s) ? { g: true } : {}), e = [{ s: a.et.charAt(0).toUpperCase() + a.et.slice(1), g: true }], h = Math.max(linii(e, ew - 10, ROZ), linii(f, SZER - ew, ROZ)) * ROZ * IN + 9;
            w.push({ h: h, od: 0, rysuj: () => { if (n) el.push({ t: 'p', x: M, y: y, w: SZER, h: 0.8, k: LINIA }); el.push(tekst(M, y + 4, ew - 8, h - 8, ROZ, e, { k: st.akcent, inter: IN }), tekst(M + ew, y + 4, SZER - ew, h - 8, ROZ, f, { inter: IN })); } }); });
          i = j; continue;
        }
        const a = l[i], wc = a.nr ? 20 : 0, f = frag(a.s, a.zap ? { g: true } : {}), h = linii(f, SZER - wc, ROZ) * ROZ * IN;
        w.push({ h: h, od: a.zap ? 3 : 5, przed: a.zap && i ? 7 : 0, zap: a.zap, rysuj: () => { if (wc) el.push(tekst(M, y, wc, h, ROZ, [{ s: a.nr, g: true }], { k: st.akcent, inter: IN })); el.push(tekst(M + wc, y, SZER - wc, h, ROZ, f, { inter: IN })); } });
        i++;
      }
      return w;
    }

    function sekcja(tyt, tresc, dok) {
      const l = wiersze(tresc && tresc.tekst !== undefined ? tresc.tekst : tresc, (tresc || {}).o);
      /* krótsza sekcja nie dzieli się między strony */
      const cala = 34 + l.reduce((a, x) => a + x.h + x.od + (x.przed || 0), 0);
      miejsce(cala < (DOL - 46) * 0.45 ? cala : 34 + (l[0] ? l[0].h : 0) + (l[1] ? l[1].h : 0));
      let od = y;
      naglowek(tyt);
      const domknij = () => { if (dok) strefy.push({ dok: dok, x: M - 10, y: od - 5, w: SZER + 20, h: y - od + 8 }); };
      l.forEach((a, i) => {
        /* siatka danych idzie na jedną stronę w całości, razem ze zdaniem, które ją zapowiada */
        let blok = 0, j = a.zap ? i + 1 : i;
        if (!a.siatka || !(l[i - 1] || {}).siatka) while (l[j] && l[j].siatka) blok += l[j++].h;
        const zNia = a.zap ? (blok && blok < DOL - 120 ? blok : l[i + 1] ? l[i + 1].h : 0) : blok && blok < DOL - 120 ? blok - a.h : 0;
        if (y + (a.przed || 0) + a.h + zNia > DOL) { domknij(); strona(); od = y; } else y += a.przed || 0;
        a.rysuj(); y += a.h + a.od;
      });
      domknij(); y += 13;
    }

    /* kol: szerokości względne; wiersze: [[{s, tlo, span, g}]]; po przejściu na nową stronę nagłówek się powtarza */
    function tabela(tyt, kol, glowa, wiersze, o) {
      const q = o || {}, suma = kol.reduce((a, b) => a + b, 0), k = kol.map((x) => x / suma * SZER), rozm = [9.5, 9, 8.5, 8, 7.5, 7, 6.5, 6];
      const pola = [glowa.map((s) => Object.assign({ g: true, tlo: st.kolor, k: st.naKolorze }, typeof s === 'string' ? { s: s } : s))].concat(wiersze).map((w) => w.map((c) => Object.assign({ k: CZERN }, c)));
      const kazda = (w, fn) => { let i = 0; return w.map((c) => { const sz = k.slice(i, i += c.span || 1).reduce((a, b) => a + b, 0) - 13; return fn(c, sz); }); };
      const roz = rozm.find((r) => pola.every((w) => kazda(w, (c, sz) => String(c.s || '').split(/\s/).every((s) => szer(s, r, c.g) <= sz)).every(Boolean))) || 6;
      /* układ przy danym piśmie i odstępie; para, która nie mieści się w linii, łamie się po myślniku */
      const uklad = (r, odstep) => {
        const pl = pola.map((w) => kazda(w, (c, sz) => c.s && c.s.indexOf('\n') === -1 && linii([c], sz, r) > 1 ? Object.assign({}, c, { s: c.s.indexOf(' [') !== -1 ? c.s.replace(' [', '\n[') : c.s.replace(' - ', ' -\n') }) : c));
        const wys = pl.map((w) => Math.max.apply(null, kazda(w, (c, sz) => linii([c], sz, r))) * r * 1.25 + odstep);
        return { roz: r, pola: pl, wys: wys, calosc: wys.reduce((a, b) => a + b, 0) + (tyt ? (q.roz || 17) * 1.4 + 7 : 0) + (q.legenda && q.legenda.length ? 17 : 0) };
      };
      /* Tabela zostaje w całości na jednej stronie: tu, a gdy brakuje miejsca, lekko ściśnięta albo na następnej. Dzieli się tylko dłuższa niż strona. */
      const proby = [uklad(roz, 10)].concat(rozm.filter((r) => r <= roz && r >= 7.5).map((r) => uklad(r, r < roz ? 5 : 6)));
      const tu = proby.find((x) => x.roz >= Math.min(8, roz) && y + x.calosc <= DOL), nowa = tu ? null : proby.find((x) => 46 + x.calosc <= DOL);
      const wybrany = tu || nowa || proby[0], wys = wybrany.wys, rozT = wybrany.roz;
      if (!tu && y > 46 && (nowa || DOL - y < 200)) strona();
      if (tyt) naglowek(tyt, wys[0] + (wys[1] || 0), q.roz); else miejsce(wys[0] + (wys[1] || 0));
      if (q.legenda && q.legenda.length) { let x = M; q.legenda.forEach((n, i) => { el.push({ t: 'p', x: x, y: y + 1, w: 18, h: 10, k: '#9AA0A6' }, { t: 'p', x: x + 0.6, y: y + 1.6, w: 16.8, h: 8.8, k: i ? '#FFFFFF' : SZARY }, tekst(x + 23, y, 120, 13, 9, [{ s: n }])); x += 40 + szer(n, 9); }); y += 17; }
      let i = 1;
      do {
        const kom = [wybrany.pola[0]], rz = [wys[0]]; let h = wys[0];
        while (i < wybrany.pola.length && (kom.length === 1 || y + h + wys[i] <= DOL)) { kom.push(wybrany.pola[i]); rz.push(wys[i]); h += wys[i]; i++; }
        el.push({ t: 'b', x: M, y: y, kol: k, rz: rz, kom: kom, roz: rozT, linia: '#C9CDD2', lw: 0.6, wyr: 'c' });
        y += h;
        if (i < wybrany.pola.length) strona();
      } while (i < wybrany.pola.length);
      y += 22;
    }

    /* sponsorzy i patroni na dole ostatniej strony: znak, a bez niego nazwa */
    function partnerzy() {
      const g = PC.slajdy.podzialPartnerow(st).map((x) => [x[0], x[1].filter((q) => q.logo || String(q.nazwa || '').trim())]).filter((x) => x[1].length);
      if (!g.length) return;
      /* po pięć znaków w rzędzie; krótkie grupy stoją obok siebie */
      const RZ = 5, W1 = 32, kol = SZER / RZ, rzedy = [];
      g.forEach((x) => {
        const n = Math.min(RZ, x[1].length), r = rzedy[rzedy.length - 1];
        if (r && r.ile + n <= RZ && x[1].length <= RZ) { r.g.push({ x: x, od: r.ile }); r.ile += n; } else rzedy.push({ ile: n, g: [{ x: x, od: 0 }] });
      });
      const wysR = (r) => 24 + Math.ceil(Math.max.apply(null, r.g.map((q) => q.x[1].length)) / RZ) * (W1 + 6);
      const h = rzedy.reduce((a, r) => a + wysR(r), 9);
      miejsce(h); y = DOL - h;
      el.push({ t: 'p', x: M, y: y, w: SZER, h: 0.8, k: LINIA }); y += 9;
      rzedy.forEach((r) => {
        r.g.forEach((q) => {
          const x0 = M + q.od * kol, sz = Math.min(RZ, q.x[1].length) * kol - 8;
          el.push(tekst(x0, y, sz, 20, 7.5, [{ s: q.x[0].charAt(0) + q.x[0].slice(1).toLowerCase(), g: true, k: '#555555' }], { inter: 1.2, pion: 'd' }));
          q.x[1].forEach((a, i) => { const cx = x0 + i % RZ * kol, cy = y + 24 + Math.floor(i / RZ) * (W1 + 6), w = kol - 12, f = [{ s: a.nazwa, g: true }];
            if (a.logo) el.push({ t: 'o', x: cx, y: cy, w: w, h: W1, src: a.logo, dop: 'zmiesc', doLewej: true });
            else { let roz = 10; while (roz > 6 && linii(f, w, roz) * roz * 1.2 > W1) roz -= 0.5; el.push(tekst(cx, cy, w, W1, roz, f, { pion: 's', inter: 1.2 })); } });
        });
        y += wysR(r);
      });
    }

    function gotowe() {
      partnerzy();
      strony.forEach((s) => s.el.push({ t: 'p', x: 0, y: H - 16, w: W, h: 16, k: st.kolor }));
      return { tytul: tytul + ' - ' + (t.nazwa || 'turniej'), w: W, h: H, kroj: 'Arial', strony: strony };
    }
    return { st, naglowek, sekcja, tabela, gotowe };
  }
  return { nowy, SZARY };
})();
