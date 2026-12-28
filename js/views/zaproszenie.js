/* Widok: Zaproszenie - PDF dla trenerów: okładka, informacje ogólne, program, zdjęcia,
   zakwaterowanie, oferta, płatności, dane do wpłaty i kontakt. Termin, format, czas gry, noclegi i opłaty bierze z panelu,
   resztę organizator pisze w miejscu. Mailing dołącza ten PDF do wiadomości.
   Zapis: turniej.zaproszenie = {strony: [{id, typ, tytul, cena, tekst, foto}], terminy: [id turnieju], nawierzchnia, mecze};
   pole null albo bez wartości znaczy „z danych”. */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.zaproszenie = (function () {
  const U = () => PC.util, S = () => PC.store, L = () => PC.slajdy;
  const POLA = ['tytul', 'cena', 'tekst', 'foto'];
  const DNI = ['Niedziela', 'Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota'];
  let otwarta = '';

  const zl = (n) => U().zl(n).replace(/,00(?=\D)/, '');
  const luki = (x) => (String(x || '').match(/\[uzupełnij/g) || []).length;
  const ust = (t) => t.zaproszenie || {};

  /* ---------- dane turnieju ---------- */

  function mecze(t) {
    if (ust(t).mecze) return ust(t).mecze;
    const p = PC.widoki.harmonogram.plan(t), l = S().stan().mecze.filter((m) => m.turniejId === t.id && m.godzina);
    const f = PC.formuly.wez(p.formula);
    if (f && !p.przyklad && PC.formuly.pasuje(f, p.nazwy.length)) return 'co najmniej ' + PC.formuly.spotkania(f, p.nazwy.length)[0];
    const lista = l.length ? l : p.nazwy.length > 1 && !p.przyklad ? PC.uklad.uloz(p).mecze : [], ile = {};
    lista.filter((m) => !m.faza || m.faza === 'Grupa').forEach((m) => [m.zespolA, m.zespolB].forEach((n) => { ile[n] = (ile[n] || 0) + 1; }));
    const w = Object.keys(ile).map((n) => ile[n]);
    if (!w.length) return '';
    const a = Math.min.apply(null, w);
    return 'co najmniej ' + a;
  }

  function dzienTygodnia(data) { const d = U().dataObj(data); return d ? DNI[d.getDay()] + ', ' + String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0') : ''; }

  /* liga nie ma fazy finałowej */
  const program = (t) => PC.widoki.harmonogram.plan(t).finaly === 'brak' ? programDni(t).replace(/- Faza (grupowa|finałowa)/g, '- Mecze').replace(/(- Mecze\n)- Mecze\n/g, '$1') : programDni(t);
  function programDni(t) {
    const n = PC.dni.ile(t);
    if (!t.dataOd && n === 1) return 'Dzień turniejowy\n- Ceremonia otwarcia\n- Mecze\n- Ceremonia wręczenia nagród';
    if (n > 2 || !t.dataOd) {      /* na stronie mieszczą się cztery dni, środkowe łączą się w jeden blok */
      const dz = (i) => t.dataOd ? dzienTygodnia(U().przesun(t.dataOd, i)) : 'Dzień ' + (i + 1), sr = [];
      if (n > 4) sr.push(t.dataOd ? dz(1).split(', ')[1] + ' - ' + dz(n - 2).split(', ')[1] : 'Dni 2 - ' + (n - 1)); else for (let i = 1; i < n - 1; i++) sr.push(dz(i));
      return dz(0) + '\n- Ceremonia otwarcia\n- Faza grupowa\n' + sr.map((x) => x + '\n- Faza grupowa\n').join('') + dz(n - 1) + '\n- Faza finałowa\n- Ceremonia wręczenia nagród';
    }
    if (!t.dataDo || t.dataDo === t.dataOd) return dzienTygodnia(t.dataOd) + '\n- Ceremonia otwarcia\n- Faza grupowa\n- Faza finałowa\n- Ceremonia wręczenia nagród';
    return dzienTygodnia(U().przesun(t.dataOd, -1)) + '\n- Gry sparingowe\n- Pizza integracyjna\n' + dzienTygodnia(t.dataOd) + '\n- Ceremonia otwarcia\n- Faza grupowa\n' +
      dzienTygodnia(t.dataDo) + '\n- Faza finałowa\n- Ceremonia wręczenia nagród';
  }

  function wzor(t) {
    const u = U(), db = S().stan(), pu = db.ustawienia || {}, n = PC.dni.ile(t), dwa = n > 1;
    /* przy dwóch dniach część drużyn przyjeżdża dzień wcześniej, dłuższy turniej ma jeden pobyt: od pierwszego do ostatniego dnia */
    const dt = (i, zap) => { const d = t.dataOd && u.dataObj(u.przesun(t.dataOd, i)); return d ? DNI[d.getDay()].toLowerCase() : zap; };
    const pobyt = (i) => n > 2 && !t.dataOd ? n + ' dni' : dt(i, i ? 'piątek' : 'sobota') + ' - ' + dt(n - 1, 'niedziela');
    const wpis = Number(pu.wpisowe) ? zl(Number(pu.wpisowe)) : '[uzupełnij: wpisowe]', zal = Number(pu.zaliczka) ? zl(Number(pu.zaliczka)) : '[uzupełnij: opłata rejestracyjna]';
    const stale = '- Atrakcyjne nagrody\n- Woda dla zawodników\n- Pakiety upominkowe dla trenerów i zawodników\n- Strefa rekreacji dla zawodników\n- Konkursy z nagrodami';
    const oferta = (id, tytul, nocleg, dod) => ({ id: id, typ: 'oferta', tytul: tytul, cena: '[uzupełnij: cena] zł/os.', dodatkowa: dod,
      tekst: 'Kwota obejmuje:\n' + (nocleg ? '- ' + nocleg + '\n' : '') + stale + '\n- Wpisowe od zespołu: ' + wpis });
    const hotele = String((db.profil || {}).obiektyNoclegowe || '').split('\n').map((x) => x.trim()).filter((x) => x && !PC.widoki.noclegi.nowy(x));
    return [
      { id: 'okladka', typ: 'okladka', tytul: 'Zaproszenie' },
      { id: 'info', typ: 'info', tytul: 'Informacje ogólne' },
      { id: 'program', typ: 'program', tytul: 'Program turnieju', tekst: program(t) },
      { id: 'galeria', typ: 'galeria', tytul: 'Razem budujemy historię, której nie da się podrobić!', foto: [] }
    ].concat(hotele.map((h) => ({ id: 'nocleg-' + u.klucz(h), typ: 'nocleg', tytul: h, tekst: PC.widoki.noclegi.opis(h) || '[uzupełnij: odległość od obiektu, adres i godziny zameldowania]', foto: PC.widoki.noclegi.foto(h) ? [PC.widoki.noclegi.foto(h)] : [], dodatkowa: !dwa })), [
      { id: 'nocleg-zasady', typ: 'tekst', tytul: 'Zasady zakwaterowania', dodatkowa: !dwa || !hotele.length, tekst: 'O miejscu zakwaterowania decyduje kolejność zgłoszeń zespołów oraz dzień przyjazdu.' },
      oferta('oferta-3dni', 'Oferta z zakwaterowaniem (' + pobyt(-1) + ')', 'Zakwaterowanie z pełnym wyżywieniem (' + pobyt(-1) + ')', n !== 2),
      oferta('oferta-2dni', 'Oferta z zakwaterowaniem (' + pobyt(0) + ')', 'Zakwaterowanie z pełnym wyżywieniem (' + pobyt(0) + ')', !dwa),
      oferta('oferta-bez', dwa ? 'Oferta bez zakwaterowania' : 'Oferta', '', false),
      { id: 'platnosci', typ: 'tekst', tytul: 'Płatności', tekst:
        '1. Opłata rejestracyjna ' + zal + ', płatna w ciągu 7 dni od zgłoszenia zespołu. Odejmujemy ją od wpisowego.\nOpłata rejestracyjna jest bezzwrotna.\n' +
        '2. Wpisowe ' + wpis + ', płatne do ' + (t.terminWpisowego ? u.fmtData(t.terminWpisowego) : '[uzupełnij: termin wpłaty]') + '. Brak wpłaty oznacza usunięcie zespołu z listy uczestników.\nWpisowe jest bezzwrotne.\n' +
        '3. Pozostała kwota płatna w dniu turnieju gotówką albo dzień przed turniejem przelewem.' },
      { id: 'wplata', typ: 'wplata', tytul: 'Dane do wpłaty' },
      { id: 'partnerzy', typ: 'partnerzy', tytul: 'Partnerzy i patroni', dodatkowa: true },
      { id: 'kontakt', typ: 'kontakt', tytul: 'Przyjedź i poczuj wyjątkową atmosferę turnieju!' }
    ]);
  }

  /* Strony w kolejności organizatora, puste pola uzupełnione z danych. */
  function strony(t) {
    const w = wzor(t), moje = ust(t).strony;
    if (!moje) return w.filter((x) => !x.dodatkowa);
    return moje.map((m) => { const x = w.find((y) => y.id === m.id) || {}, r = Object.assign({}, x, { id: m.id, typ: m.typ });
      POLA.forEach((k) => { if (m[k] !== undefined && m[k] !== null) r[k] = m[k]; }); return r; });
  }
  /* t bywa kopią zapisanego turnieju (karta turnieju) albo szkicem bez id, który trafi do bazy razem z zaproszeniem */
  function zapisz(t, z) {
    if (!t.id) { Object.assign(t.zaproszenie, z); return; }
    t.zaproszenie = Object.assign({}, S().znajdz('turnieje', t.id).zaproszenie, z);
    S().aktualizujCicho('turnieje', t.id, { zaproszenie: t.zaproszenie });
  }
  function zmienStrony(t, fn) {
    const l = ust(t).strony ? JSON.parse(JSON.stringify(ust(t).strony)) : strony(t).map((x) => ({ id: x.id, typ: x.typ }));
    fn(l); zapisz(t, { strony: l });
  }

  /* Ośrodek zaakceptowany w Noclegach. Ułożone strony dostają brakującą, a tekst z lukami ustępuje danym; własny tekst organizatora zostaje. */
  function dodajNocleg(t, nazwa) {
    const id = 'nocleg-' + U().klucz(nazwa), l = ust(t).strony, x = l && l.find((y) => y.id === id);
    if (!l || (!x && PC.dni.ile(t) < 2)) return;
    if (x && !luki(x.tekst)) return;
    zmienStrony(t, (a) => {
      const y = a.find((z) => z.id === id);
      if (y) { delete y.tekst; return; }
      const i = a.reduce((n, z, k) => z.typ === 'nocleg' || z.typ === 'galeria' || z.typ === 'program' ? k + 1 : n, -1);
      a.splice(i < 0 ? a.length : i, 0, { id: id, typ: 'nocleg' });
    });
  }

  /* ---------- strony ---------- */

  function styl(t) {
    const st = L().styl(t);
    st.okladka = st.okladka || '/img/strona/zaproszenie.jpg';
    return st;
  }
  function terminy(t) {
    const w = ust(t).terminy || [];
    return [t].concat(S().turniejeChrono().filter((x) => x.id !== t.id && w.indexOf(x.id) !== -1)).sort((a, b) => String(a.dataOd).localeCompare(String(b.dataOd))).slice(0, 6);
  }

  /* wiersze informacji ogólnych: podpis, wartość, pole szablonu w Canvie */
  const WIERSZE = [['Data', (t) => t.dataOd ? U().fmtZakres(t.dataOd, t.dataDo) : '', 'info_data'], ['Czas trwania', (t) => t.dataOd || t.dni ? PC.dni.ile(t) + (PC.dni.ile(t) === 1 ? ' dzień' : ' dni') : '', 'info_czas_trwania'],
    ['Miejsce', (t) => t.miejsce, 'info_miejsce'], ['Kategoria wiekowa', (t) => [t.rocznik ? 'Rocznik ' + t.rocznik : '', t.kategoria].filter(Boolean).join(', '), 'info_kategoria'],
    ['System gry', (t) => t.format && t.format !== 'inny' ? t.format : '', 'info_system_gry'], ['Czas gry', (t) => { const m = PC.widoki.harmonogram.plan(t).mecz; return m ? '1x ' + m + ' min' : ''; }, 'info_czas_gry'],
    ['Mecze drużyny', mecze, 'info_mecze'], ['Nawierzchnia', (t) => ust(t).nawierzchnia, 'info_nawierzchnia']];

  const ZDJECIA = ['/img/strona/murawa.jpg', '/img/strona/puchar.jpg'];
  const zGalerii = (st) => (strony(st.t).find((y) => y.typ === 'galeria') || {}).foto || [];

  function info(st, x) {
    const l = L(), kol = terminy(st.t), wiersze = WIERSZE.map((w) => [w[0], kol.map((t) => String(w[1](t) || ''))]).filter((w) => w[1].some(Boolean));
    if (kol.length === 1) {      /* jeden termin: wielka data, reszta w siatce obok zdjęcia */
      const d = wiersze.find((w) => w[0] === 'Data'), m = wiersze.find((w) => w[0] === 'Miejsce'), r = wiersze.filter((w) => w !== d && w !== m), w = 752;
      const el = l.zdjecieBok(st, zGalerii(st)[0] || ZDJECIA[0], 880).concat(l.naglowek(st, x.tytul, { w: 790, bezLogo: true }));
      if (d) el.push(l.haslo(82, 158, 790, 150, 118, d[1][0], { k: st.akcent, wyr: 'l', inter: 1.2 }));
      if (m) { const a = [l.ak(m[1][0], { g: true })]; el.push(l.tekst(88, 312, w, 84, l.zmiesc(a, w, 80, 32, 16, 1.25), a, { inter: 1.25 })); }
      const rz = Math.ceil(r.length / 2), h = Math.min(118, 330 / Math.max(1, rz));
      r.forEach((q, i) => { el.push.apply(el, l.dana(88 + i % 2 * 370, 412 + Math.floor(i / 2) * h, 340, q[0], q[1][0], { h: Math.min(48, h - 46), roz: 32 })); });
      return [{ el: el.concat(l.pas(st)) }];
    }
    const el = l.naglowek(st, x.tytul), lw = 250, cw = (1264 - lw) / kol.length, h = Math.min(84, 560 / wiersze.length);
    wiersze.forEach((w, j) => {
      const wy = 186 + j * h, a = [l.ak(w[0])];
      el.push(l.p(88, wy, 1264, 1.5, l.LINIA), l.tekst(88, wy, lw - 20, h, l.zmiesc(a, lw - 24, h - 6, 22, 10, 1.2), a, { k: l.SZARE, pion: 's', inter: 1.2 }));
      w[1].forEach((s, i) => { if (!s) return; const b = [l.ak(s, { g: true, k: j ? undefined : st.akcent })]; el.push(l.tekst(88 + lw + i * cw, wy, cw - 20, h, l.zmiesc(b, cw - 26, h - 6, j ? 24 : 30, 9, 1.2), b, { pion: 's', inter: 1.2 })); });
    });
    return [{ el: el.concat(l.pas(st)) }];
  }

  function dniProgramu(tekst) {
    const dni = [];
    String(tekst || '').split('\n').map((s) => s.trim()).filter(Boolean).forEach((s) => { if (/^[-•] /.test(s) && dni.length) dni[dni.length - 1].l.push(s.slice(2)); else dni.push({ n: s, l: [] }); });
    return dni;
  }

  function programStr(st, x) {
    const l = L(), d = dniProgramu(x.tekst).slice(0, 4), foto = zGalerii(st), el = l.naglowek(st, x.tytul), ile = Math.max(1, d.length), odst = 44, w = (1264 - (ile - 1) * odst) / ile;
    const maks = Math.max.apply(null, d.map((k) => k.l.length).concat(1)), pasek = maks <= 4, dol = pasek ? 536 : 740, rz = Math.min(64, (dol - 316) / maks);
    d.forEach((k, i) => {
      const kx = 88 + i * (w + odst), m = /^([^,]+), (.+)$/.exec(k.n);
      el.push(l.p(kx, 184, w, 8, st.kolor), l.haslo(kx - 5, 204, w, 70, 50, (m ? m[1] : k.n).toUpperCase(), { wyr: 'l', inter: 1.2 }));
      if (m) el.push(l.tekst(kx, 276, w, 34, 22, m[2], { k: l.SZARE }));
      k.l.forEach((s, n) => { const y = 312 + n * rz, a = [l.ak(s, { g: /ceremonia|finał/i.test(s) })]; el.push(l.tekst(kx, y, w, rz, l.zmiesc(a, w - 6, rz - 4, 27, 11, 1.2), a, { pion: 's', inter: 1.2 })); if (n < k.l.length - 1) el.push(l.p(kx, y + rz - 1, w, 1.5, l.LINIA)); });
    });
    if (pasek) { const f = foto.length ? foto.slice(0, 4) : [ZDJECIA[0]], fw = (l.W - (f.length - 1) * 8) / f.length; f.forEach((s, i) => el.push({ t: 'o', x: i * (fw + 8), y: 580, w: fw, h: 194, src: s, dop: 'wypelnij' })); }
    return [{ el: el.concat(l.pas(st)) }];
  }

  /* zdjęcia od krawędzi do krawędzi, najwyżej pięć na stronie */
  function galeria(st, x) {
    const l = L(), f = x.foto || [], w = [];
    for (let i = 0; i < f.length; i += 5) {
      const c = f.slice(i, i + 5), gora = c.length > 3 ? 2 : c.length, rz = [c.slice(0, gora), c.slice(gora)].filter((r) => r.length), h = (774 - 168 - (rz.length - 1) * 8) / rz.length;
      const el = [l.haslo(82, 40, 1276, 110, 78, x.tytul.toUpperCase(), { wyr: 'l', inter: 1.2 })];
      rz.forEach((r, j) => { const cw = (l.W - (r.length - 1) * 8) / r.length; r.forEach((s, k) => el.push({ t: 'o', x: k * (cw + 8), y: 168 + j * (h + 8), w: cw, h: h, src: s, dop: 'wypelnij' })); });
      w.push({ el: el.concat(l.pas(st)) });
    }
    return w;
  }

  /* tekst organizatora: z ceną po lewej, z numerami w kolumnach albo zwykłe wiersze; zdjęcie zajmuje prawą stronę */
  function tekstowa(st, x, tytul, pod) {
    /* strona z kilkoma zdaniami dostaje zdjęcie z boku, żeby nie stała pusta */
    const krotka = !x.cena && String(x.tekst || '').split('\n').filter((s) => s.trim()).length < 4 && String(x.tekst || '').length < 420;
    const l = L(), foto = (x.foto || [])[0] || (krotka ? pod ? '/img/strona/zaproszenie.jpg' : zGalerii(st)[1] || ZDJECIA[0] : ''), bok = foto ? l.zdjecieBok(st, foto, 900) : [];
    const strona = (el, nr) => ({ el: bok.concat(l.naglowek(st, tytul + (nr ? ' (cd.)' : ''), foto ? { w: 800, bezLogo: true } : {}), el, l.pas(st)) });
    if (x.cena) {
      const a = [{ f: l.zLiczbami(x.cena, { k: st.akcent }) }], luka = luki(x.cena);
      const cena = (w) => luka ? l.tekst(88, 178, w, 100, l.zmiesc(a, w - 10, 90, 44, 16, 1.25), a, { inter: 1.25 }) : l.haslo(82, 164, w, 150, 112, x.cena, { k: st.akcent, wyr: 'l', inter: 1.2 });
      return foto ? l.wiersze(st, x.tekst, 88, 316, 740, 430, 26).map((el, i) => strona([cena(760)].concat(el), i)) : l.wiersze(st, x.tekst, 640, 190, 712, 550, 30).map((el, i) => strona([cena(500)].concat(el), i));
    }
    const nr = String(x.tekst || '').split(/\n(?=\d+\. )/), kolumny = !foto && nr.length > 1 && nr.length < 5 && nr.every((s) => /^\d+\. /.test(s));
    if (kolumny) {
      const w = (1264 - (nr.length - 1) * 48) / nr.length, tr = nr.map((s) => s.replace(/^\d+\. /, '').split('\n').map((y, i) => ({ od: i ? 0.6 : 0, f: l.zLiczbami(y.trim(), {}) }))), r = Math.min.apply(null, tr.map((a) => l.zmiesc(a, w, 400, 27, 12, 1.4)));
      return [strona(tr.reduce((e, a, i) => { const kx = 88 + i * (w + 48); return e.concat([l.p(kx, 190, w, 8, st.kolor), l.haslo(kx - 6, 204, w, 130, 100, nr[i].match(/^\d+/)[0], { k: st.akcent, wyr: 'l', inter: 1.2 }), l.tekst(kx, 340, w, 410, r, a, { inter: 1.4 })]); }, []))];
    }
    const h = pod ? 72 : 0, b = [l.ak(pod || '', { g: true, k: st.akcent })], w = foto ? 740 : 1264;
    return l.wiersze(st, x.tekst, 88, 190 + h, w, 550 - h, krotka ? 36 : 30).map((el, i) => strona((pod ? [l.tekst(88, 180, w, 60, l.zmiesc(b, w, 56, 40, 18, 1.25), b, { inter: 1.25 })] : []).concat(el), i));
  }

  const wierszeWplaty = () => String(PC.maile.DANE_DO_WPLATY || '').split('\n').map((s) => s.trim()).filter((s) => s && !/^dane do wpłaty:?$/i.test(s));
  function wplata(st, x) {
    const l = L(), w = wierszeWplaty(), h = Math.min(112, 560 / Math.max(1, w.length));
    return [{ el: l.naglowek(st, x.tytul).concat(w.reduce((el, s, i) => {
      const m = /^([^:[]{2,60}):\s*(.+)$/.exec(s), y = 188 + i * h;
      if (m && h >= 78) return el.concat(l.dana(88, y, 1264, m[1], m[2], { roz: 34, h: h - 50 }));
      const a = [{ f: l.zLiczbami(s, { g: true }) }];
      return el.concat([l.p(88, y, 1264, 1.5, l.LINIA), l.tekst(88, y, 1264, h, l.zmiesc(a, 1250, h - 8, 34, 12, 1.25), a, { pion: 's', inter: 1.25 })]);
    }, []), l.pas(st)) }];
  }

  function rysuj(st, x) {
    const l = L();
    if (x.typ === 'okladka') {
      const t = st.t, marka = String((S().stan().profil || {}).skrot || '').toLowerCase(), n = String(t.nazwa || '');
      return [l.okladka(Object.assign({}, st, { t: Object.assign({}, t, { miejsce: [n.toLowerCase() === marka ? '' : n, t.miejsce].filter(Boolean).join(', ') }) }), x.tytul)];
    }
    if (x.typ === 'info') return info(st, x);
    if (x.typ === 'program') return programStr(st, x);
    if (x.typ === 'galeria') return galeria(st, x);
    if (x.typ === 'wplata') return wplata(st, x);
    if (x.typ === 'partnerzy') return l.partnerzy(st);
    if (x.typ === 'kontakt') return [l.kontakt(st, x.tytul)];
    if (x.typ === 'nocleg') return tekstowa(st, x, 'Zakwaterowanie', x.tytul);
    return tekstowa(st, x, x.tytul, '');
  }

  function dokument(t) {
    const st = styl(t);
    return { tytul: 'Zaproszenie - ' + (t.nazwa || 'turniej'), strony: strony(t).reduce((w, x) => w.concat(rysuj(st, x).map((s) => Object.assign({ tlo: '#FFFFFF' }, s, { dok: x.id }))), []) };
  }
  /* Pola szablonu w Canvie (canva.py). Szablon ma stałe strony, więc uwagi mówią, czego w nim zabraknie i co zostanie puste. */
  const SZABLON = { 1: ['oferta-bez'], 2: ['oferta-3dni', 'oferta-2dni', 'oferta-bez'], 3: ['oferta-2dni', 'oferta-bez'] };
  const OFERTY = { 'oferta-3dni': 'oferta1', 'oferta-2dni': 'oferta2', 'oferta-bez': 'oferta3' };
  function szablon(t) {
    const st = styl(t), l = strony(t), n = PC.dni.ile(t), wariant = String(Math.min(3, Math.max(1, n))), pola = {}, puste = [], poza = [], uwagi = [], zuzyte = {};
    const jest = (typ, id) => { const x = l.find((y) => y.typ === typ && (!id || y.id === id)); if (x) zuzyte[x.id] = true; return x; };
    const lista = (s) => String(s || '').split('\n').map((x) => x.replace(/^\s*[-•] +/, '•  ')).join('\n').trim();
    const okladka = jest('okladka') || {}, nt = String(t.nazwa || ''), marka = st.nazwa;
    pola.nazwa = marka.toUpperCase();
    pola.okladka_tytul = (okladka.tytul || 'Zaproszenie') + (t.rocznik ? ' - rocznik ' + t.rocznik : '');
    pola.okladka_podpis = [nt.toLowerCase() === marka.toLowerCase() ? '' : nt, t.miejsce].filter(Boolean).join(', ') + (t.dataOd ? '\n' + U().fmtZakres(t.dataOd, t.dataDo) : '');
    jest('info');
    WIERSZE.forEach((w) => { pola[w[2]] = String(w[1](t) || '') || 'do ustalenia'; });

    const pr = jest('program'), dni = pr ? dniProgramu(pr.tekst) : [], punkty = (d) => (d ? d.l : []).join('\n');
    if (wariant === '1') { pola.program_dzien = (dni[0] || {}).n || ''; pola.program_lista = dni.map((d, i) => (i ? d.n + '\n' : '') + punkty(d)).join('\n'); }
    else {
      const sr = dni.slice(1, -1), k = dni.length <= 3 ? dni : [dni[0], { n: sr[0].n.split(', ').pop() + ' - ' + sr[sr.length - 1].n.split(', ').pop(), l: sr.reduce((a, d) => a.concat(d.l.filter((x) => a.indexOf(x) === -1)), []) }, dni[dni.length - 1]];
      [0, 1, 2].forEach((i) => { pola['program' + (i + 1) + '_dzien'] = (k[i] || {}).n || ''; pola['program' + (i + 1) + '_lista'] = punkty(k[i]); });
      if (dni.length && dni.length < 3) uwagi.push('Program: usuń pustą kolumnę.');
    }
    if (!dni.length) puste.push('Program turnieju');

    if (n > 1) {
      const nc = l.filter((x) => x.typ === 'nocleg' || x.id === 'nocleg-zasady');
      nc.forEach((x) => { zuzyte[x.id] = true; });
      pola.noclegi = nc.map((x) => (x.typ === 'nocleg' ? x.tytul + '\n' : '') + lista(x.tekst)).join('\n\n');
      if (!nc.length) puste.push('Zakwaterowanie');
    }
    SZABLON[wariant].forEach((id) => { const x = jest('oferta', id) || {}, p = OFERTY[id];
      pola[p + '_tytul'] = x.tytul || ''; pola[p + '_cena'] = x.cena || ''; pola[p + '_zakres'] = lista(x.tekst);
      if (!x.id) puste.push((wzor(t).find((y) => y.id === id) || {}).tytul || 'Oferta'); });
    const pl = jest('tekst', 'platnosci'), wp = jest('wplata'), ko = jest('kontakt'), q = st.p;
    pola.platnosci = pl ? lista(pl.tekst) : ''; if (!pl) puste.push('Płatności');
    pola.dane_do_wplaty = wp ? wierszeWplaty().join('\n') : ''; if (!wp) puste.push('Dane do wpłaty');
    pola.kontakt_haslo = ko ? ko.tytul : ''; pola.kontakt_osoba = q.osoba || q.nazwa || ''; pola.kontakt_rola = 'Organizator turnieju'; pola.kontakt_telefon = q.telefon || ''; pola.kontakt_mail = q.email || '';

    l.forEach((x) => { if (zuzyte[x.id] || (x.typ === 'galeria' && !(x.foto || []).length) || (x.typ === 'partnerzy' && !L().partnerzy(st).length)) return; poza.push(x.typ === 'galeria' ? 'Zdjęcia' : x.tytul); });
    if (l.some((x) => x.typ !== 'galeria' && (x.foto || []).length)) poza.push('zdjęcia obiektów');
    if (terminy(t).length > 1) poza.push('pozostałe terminy');
    /* litery w szablonie mają stały rozmiar, więc bardzo długi tekst wyjdzie poza stronę */
    const dl = (s, w) => String(s).split('\n').reduce((a, x) => a + Math.max(1, Math.ceil(x.length / w)), 0);
    const dlugie = [['Zakwaterowanie', pola.noclegi, 90, 15], ['Płatności', pola.platnosci, 90, 14]].concat(SZABLON[wariant].map((id) => [pola[OFERTY[id] + '_tytul'], pola[OFERTY[id] + '_zakres'], 90, 12]),
      [['nazwa na okładce', pola.nazwa, 17, 1], ['Program turnieju', wariant === '1' ? pola.program_lista : [1, 2, 3].map((i) => pola['program' + i + '_lista']).sort((a, b) => dl(b, 26) - dl(a, 26))[0], wariant === '1' ? 52 : 26, 7]]).filter((x) => x[1] && dl(x[1], x[2]) > x[3]).map((x) => x[0]);
    if (puste.length) uwagi.push('Usuń puste strony: ' + puste.join(', ') + '.');
    if (poza.length) uwagi.push('Dodaj w Canvie, bo szablon tego nie ma: ' + poza.join(', ') + '.');
    if (dlugie.length) uwagi.push('Zmniejsz tekst, bo jest długi: ' + dlugie.join(', ') + '.');
    return { wariant: wariant, pola: pola, uwagi: uwagi };
  }
  const ileLuk = (t) => strony(t).reduce((n, x) => n + luki(x.cena) + luki(x.tekst) + (x.typ === 'wplata' ? luki(PC.maile.DANE_DO_WPLATY) : 0), 0);
  const nazwa = (t) => 'zaproszenie ' + (t.nazwa || '');
  /* odcisk treści: po nim Mailing poznaje, że dołączony PDF jest starszy niż zaproszenie */
  function odcisk(t) { const db = S().stan(), p = db.profil || {}, s = JSON.stringify([strony(t), terminy(t).map((x) => [x.nazwa, x.dataOd, x.dataDo, x.miejsce, x.rocznik, x.kategoria, x.format, mecze(x), ust(x).nawierzchnia, PC.widoki.harmonogram.plan(x).mecz]),
    t.edycjaNr, 'biel', L().kolorStrony(t), (t.stronaWynikow || {}).logoStrony, (db.ustawienia || {}).oprawa, PC.maile.DANE_DO_WPLATY, p.logo, p.skrot, p.osoba, p.telefon, p.email]); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return String(h); }

  /* ---------- widok ---------- */

  function render(root) {
    const u = U(), s = S(), turnieje = s.turniejeChrono(), t = s.aktywnyTurniej();
    if (!t) { root.innerHTML = u.bezTurnieju(); return; }
    root.innerHTML = '<div class="filtry"><select id="f-turniej">' + turnieje.map((x) =>
        '<option value="' + x.id + '"' + (t.id === x.id ? ' selected' : '') + '>' + u.esc(u.fmtZakres(x.dataOd, x.dataDo) + ' - ' + x.nazwa) + '</option>').join('') + '</select>' +
      '<span class="rozpychacz"></span><span class="male" id="zp-luki"></span>' + PC.dokument.guziki() + '</div>' +
      '<div class="wy"><div class="wy__lewa"><div class="karta"><div id="zp-lista"></div></div>' + L().wygladHTML(true) + '</div>' +
      '<div class="wy__prawa"><div class="wy__ramka"><div class="wy__pasek"><span>Podgląd zaproszenia</span></div><div class="pk__okno" id="zp-okno"></div></div></div></div>';
    const pokaz = (przewin) => podglad(root, t, przewin, rysuj), rysuj = () => { lista(root.querySelector('#zp-lista'), () => t, pokaz); pokaz(); };
    root.querySelector('#f-turniej').onchange = (e) => { otwarta = ''; s.ustawAktywny(e.target.value); };
    L().poLogo(() => { if (document.body.contains(root) && root.querySelector('#zp-okno')) pokaz(); });
    L().podepnijWyglad(root);
    PC.dokument.podepnij(root, () => dokument(t), nazwa(t), () => { const n = ileLuk(t); if (n) u.toast('W zaproszeniu zostały miejsca do uzupełnienia: ' + n + '.'); }, () => szablon(t));
    rysuj();
  }

  function podglad(root, t, przewin, rysuj) {
    const okno = root.querySelector('#zp-okno'), y = okno.scrollTop, n = ileLuk(t);
    okno.innerHTML = PC.dokument.html(dokument(t)); okno.scrollTop = y;
    root.querySelector('#zp-luki').textContent = n ? 'Do uzupełnienia: ' + n : '';
    okno.querySelectorAll('[data-dok]').forEach((h) => { const id = h.getAttribute('data-dok');
      h.classList.toggle('is-wybrany', id === otwarta);
      h.onclick = () => { otwarta = id; rysuj(); };
      if (przewin && id === otwarta) { okno.scrollTop += h.getBoundingClientRect().top - okno.getBoundingClientRect().top - 14; przewin = false; } });
  }

  const lukiStrony = (x) => luki(x.cena) + luki(x.tekst) + (x.typ === 'wplata' ? luki(PC.maile.DANE_DO_WPLATY) : 0);
  function gotowe(t) { const l = strony(t); return { jest: l.filter((x) => !lukiStrony(x)).length, z: l.length }; }

  /* Lista stron z edycją w miejscu. daj() zwraca turniej, pokaz(przewin) odświeża podgląd. */
  function lista(box, daj, pokaz) {
    const u = U(), t = daj(), l = strony(t);
    box.innerHTML = '<div class="wb" style="margin-top:0">' + l.map((x, i) => {
      const jest = x.id === otwarta, n = lukiStrony(x);
      return '<div class="wb__blok' + (jest ? ' wb__blok--otwarty' : '') + '"><div class="wb__wiersz"><button class="wb__nazwa" data-zp-otworz="' + u.esc(x.id) + '"><strong data-bez-tlumaczenia>' + u.esc(x.typ === 'okladka' ? 'Okładka' : x.typ === 'galeria' ? 'Zdjęcia' : x.typ === 'kontakt' ? 'Kontakt' : x.typ === 'nocleg' ? 'Nocleg: ' + x.tytul : x.tytul) + '</strong>' +
        (n ? '<span>do uzupełnienia: ' + n + '</span>' : '') + '</button>' +
        '<button class="wb__ik" data-zp-krok="' + i + '" data-o="-1" title="Wyżej"' + (i ? '' : ' disabled') + '>↑</button><button class="wb__ik" data-zp-krok="' + i + '" data-o="1" title="Niżej"' + (i < l.length - 1 ? '' : ' disabled') + '>↓</button>' +
        '<button class="wb__ik" data-zp-usun="' + i + '" title="Usuń stronę">✕</button></div>' + (jest ? edycja(t, x) : '') + '</div>';
    }).join('') + '</div><div class="wb__dodaj"><button class="btn btn--maly" data-zp-nowa="tekst">+ Własna strona</button> <button class="btn btn--maly" data-zp-nowa="nocleg">+ Nocleg</button> <button class="btn btn--maly" data-zp-nowa="oferta">+ Oferta</button>' +
      wzor(t).filter((x) => !l.some((y) => y.id === x.id)).map((x) => ' <button class="btn btn--maly" data-zp-dodaj="' + u.esc(x.id) + '">+ ' + u.esc(x.typ === 'galeria' ? 'Zdjęcia' : x.typ === 'kontakt' ? 'Kontakt' : x.tytul) + '</button>').join('') + '</div>';

    const po = (przewin) => { lista(box, daj, pokaz); pokaz(przewin); }, kazdy = (a, fn) => box.querySelectorAll('[' + a + ']').forEach((b) => fn(b, b.getAttribute(a)));
    kazdy('data-zp-otworz', (b, id) => { b.onclick = () => { otwarta = otwarta === id ? '' : id; po(true); }; });
    kazdy('data-zp-krok', (b, i) => { b.onclick = () => { zmienStrony(t, (a) => { a.splice(+i + +b.getAttribute('data-o'), 0, a.splice(+i, 1)[0]); }); po(); }; });
    kazdy('data-zp-usun', (b, i) => { b.onclick = () => u.potwierdz('Usunąć stronę?', '„' + l[i].tytul + '” zniknie z zaproszenia.', () => { zmienStrony(t, (a) => { a.splice(+i, 1); }); po(); }); });
    const dodaj = (x) => { otwarta = x.id; zmienStrony(t, (a) => { let i = a.length; if (x.typ === 'nocleg') i = a.reduce((n, y, k) => y.typ === 'nocleg' ? k + 1 : n, -1); if (i < 0 || x.typ !== 'nocleg') i = a.findIndex((y) => y.id === (x.typ === 'kontakt' ? '' : 'kontakt')); a.splice(i < 0 ? a.length : i, 0, x); }); po(true); };
    kazdy('data-zp-dodaj', (b, id) => { b.onclick = () => dodaj({ id: id, typ: wzor(t).find((x) => x.id === id).typ }); });
    kazdy('data-zp-nowa', (b, typ) => { b.onclick = () => dodaj({ id: u.uid('zp'), typ: typ, tytul: typ === 'nocleg' ? 'Nazwa obiektu' : typ === 'oferta' ? 'Oferta' : 'Nowa strona', tekst: '', cena: typ === 'oferta' ? '[uzupełnij: cena] zł/os.' : null }); });

    const x = l.find((y) => y.id === otwarta);
    if (!x) return;
    const zm = (k, v) => zmienStrony(t, (a) => { a.find((y) => y.id === x.id)[k] = v; });
    kazdy('data-zp-pole', (el, k) => { el.oninput = () => { zm(k, el.value); pokaz(); }; });
    kazdy('data-zp-ust', (el, k) => { el.oninput = () => { zapisz(t, { [k]: el.value.trim() }); pokaz(); }; });
    kazdy('data-zp-termin', (el, id) => { el.onchange = () => { const w = (ust(t).terminy || []).filter((y) => y !== id); zapisz(t, { terminy: el.checked ? w.concat(id) : w }); pokaz(); }; });
    kazdy('data-zp-foto', (el) => { el.onclick = () => PC.obrazy.wybierz({ maks: 1800, wiele: x.typ === 'galeria' }, (a) => { zm('foto', x.typ === 'galeria' ? (x.foto || []).concat(a) : [a[0]]); po(); }); });
    kazdy('data-zp-bez', (el, i) => { el.onclick = () => { zm('foto', x.foto.filter((_, k) => k !== +i)); po(); }; });
    kazdy('data-zp-wzor', (el) => { el.onclick = () => { zmienStrony(t, (a) => { const y = a.find((z) => z.id === x.id); delete y.tytul; delete y.cena; delete y.tekst; }); po(); }; });
  }

  function edycja(t, x) {
    const u = U(), pole = (k, e) => '<label>' + e + '<input data-zp-pole="' + k + '" value="' + u.esc(x[k] || '') + '"></label>';
    const m = (ust(t).strony || []).find((y) => y.id === x.id) || {}, zmieniona = wzor(t).some((y) => y.id === x.id) && ['tytul', 'cena', 'tekst'].some((k) => m[k] !== undefined && m[k] !== null);
    const inne = x.typ === 'info' ? S().turniejeChrono().filter((y) => y.id !== t.id) : [], f = x.foto || [];
    return '<div class="wb__edycja" style="padding-top:10px">' + (x.typ === 'partnerzy' ? '<a class="btn btn--maly" href="#/partnerzy">Partnerzy i sponsorzy</a>' : pole('tytul', x.typ === 'nocleg' ? 'Nazwa obiektu' : x.typ === 'kontakt' ? 'Hasło' : 'Tytuł')) +
      (x.typ === 'oferta' ? pole('cena', 'Cena') : '') +
      (x.typ === 'info' ? '<label>Nawierzchnia<input data-zp-ust="nawierzchnia" value="' + u.esc(ust(t).nawierzchnia || '') + '" placeholder="np. boisko sztuczne"></label><label>Mecze drużyny<input data-zp-ust="mecze" value="' + u.esc(ust(t).mecze || '') + '" placeholder="' + u.esc(mecze(t) || 'np. 7-9') + '"></label>' +
        (inne.length ? '<div><strong class="male">Inne terminy w zaproszeniu</strong>' + inne.map((y) => '<label class="pw-wybor"><input type="checkbox" data-zp-termin="' + y.id + '"' + ((ust(t).terminy || []).indexOf(y.id) !== -1 ? ' checked' : '') + '> <span data-bez-tlumaczenia>' + u.esc(u.fmtZakres(y.dataOd, y.dataDo) + ', ' + y.nazwa) + '</span></label>').join('') + '</div>' : '') : '') +
      (['program', 'nocleg', 'tekst', 'oferta'].indexOf(x.typ) !== -1 ? '<label>Treść<textarea data-zp-pole="tekst" rows="' + Math.min(14, Math.max(5, String(x.tekst || '').split('\n').length + 1)) + '">' + u.esc(x.tekst || '') + '</textarea></label>' : '') +
      (['galeria', 'nocleg', 'tekst'].indexOf(x.typ) !== -1 ? '<div class="sl-wyglad"><div>' + f.map((s, i) => '<span class="sl-mini"><img src="' + u.esc(s) + '" alt=""><button class="ikonka" data-zp-bez="' + i + '" title="Usuń zdjęcie">✕</button></span>').join('') +
        '<button class="btn btn--maly" data-zp-foto="1">' + (x.typ === 'galeria' ? 'Dodaj zdjęcia' : f.length ? 'Zmień zdjęcie' : 'Wgraj zdjęcie') + '</button></div></div>' : '') +
      (x.typ === 'wplata' ? '<a class="btn btn--maly" href="#/profil">Numer konta w profilu</a>' : '') +
      (zmieniona ? '<div><button class="btn btn--maly" data-zp-wzor="1">Przywróć z danych turnieju</button></div>' : '') + '</div>';
  }

  return { tytul: 'Zaproszenie', podtytul: 'PDF dla trenerów z danych turnieju', render, lista, gotowe, otworz: (id) => { otwarta = id; }, otwarta: () => otwarta, dokument, szablon, nazwa, odcisk, ileLuk, dodajNocleg };
})();
