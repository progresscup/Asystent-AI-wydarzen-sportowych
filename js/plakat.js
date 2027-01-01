/* Plakat i opis na grupy na Facebooku, gdzie organizator szuka drużyn. Ekran #/social?plakat=1.

   Termin, miejsce, rocznik, format, link, kolor i znaki partnerów bierze z panelu. Plakat rysuje się na płótnie 1080 x 1350 (pion 4:5)
   i w takiej postaci idzie do pliku, więc podgląd i plik są tym samym obrazem.
   Każdy napis ma pole w formularzu. Termin, miejsce, rocznik, kategoria, format i link zapisują się w turnieju, reszta tylko na plakacie:
   turniej.plakat = {uklad, kolor, nad, haslo, dopisek, pasek, telefon, email, bez: {logo, druzyny, partnerzy}, foto, kadr: [x, y], opisy: [tekst]};
   brak pola znaczy „z danych turnieju”. Drużyny to kafelki z herbami z zapisów; plakat.druzyny = {dodane: [nazwa], ukryte: [klucz]} poprawia tylko plakat.
   Do PDF i Canvy idą te same elementy jako zapis z dokument.js, więc w Canvie każdy napis jest osobno.
   Czego panel nie wie, tego na plakacie i w opisie nie ma. */

window.PC = window.PC || {};

PC.plakat = (function () {
  const U = () => PC.util, S = () => PC.store;
  const W = 1080, H = 1350, M = 64, INK = '#14161A', BIEL = '#FFFFFF';
  const ANTON = 'Anton, Impact, sans-serif', ZWYKLY = 'Montserrat, "Helvetica Neue", Arial, sans-serif';
  const UKLADY = [['zdjecie', 'Zdjęcie'], ['ukos', 'Jasny'], ['rocznik', 'Rocznik']];
  const WLASNE = ['/img/strona/zaproszenie.jpg', '/img/strona/murawa.jpg', '/img/strona/puchar.jpg'];
  let wersja = 0, ai = {};      /* ai: {id turnieju: {trwa, polecenie}} */

  /* kto zagra: zapisani bez samych zapytań i rezygnacji, minus ukryci, plus dopisani na plakacie */
  function druzyny(t) {
    const o = ust(t).druzyny || {}, k = U().klucz, l = S().zespolyTurnieju(t.id).filter((z) => z.klub && ['Rezygnacja', 'Zapytanie'].indexOf(z.status) === -1).map((z) => String(z.klub).trim()).concat(o.dodane || []);
    return l.filter((x, i) => x && (o.ukryte || []).indexOf(k(x)) === -1 && l.indexOf(x) === i);
  }
  /* druga drużyna klubu („Wisła II Płock”) bierze herb pierwszej i odwrotnie */
  const klub = (k) => String(k).split(/[^a-z0-9]+/).filter((a) => a && !/^(i{1,3}|iv|[1-4])$/.test(a)).join(' ');
  function herb(x) {
    const h = (S().stan().ustawienia || {}).herby || {}, k = U().klucz(x), w = h[k] ? k : Object.keys(h).find((q) => h[q] && klub(q) === klub(k));
    return w ? h[w] : '';
  }

  const ust = (t) => t.plakat || {};
  const bez = (t) => ust(t).bez || {};
  function zapisz(t, d) { t.plakat = Object.assign({}, (S().znajdz('turnieje', t.id) || t).plakat, d); S().aktualizujCicho('turnieje', t.id, { plakat: t.plakat }); }

  /* ---------- dane turnieju ---------- */

  function dane(t, surowe) {
    const o = surowe ? {} : ust(t), wl = (k, x) => o[k] !== undefined && o[k] !== null ? o[k] : x || '';
    const db = S().stan(), p = db.profil || {}, us = db.ustawienia || {}, jest = druzyny(t).length;
    const pelny = t.statusZapisow === 'Brak wolnych miejsc', wolne = wl('wolne', !pelny && t.statusZapisow !== 'Zakończony' && +t.limit && jest ? +t.limit - jest : 0);
    return { nazwa: t.nazwa || p.skrot || '', termin: t.dataOd ? U().fmtZakres(t.dataOd, t.dataDo) : '', miejsce: t.miejsce || '', rocznik: t.rocznik ? String(t.rocznik) : '', kategoria: t.kategoria || '',
      format: t.format && t.format !== 'inny' ? t.format : '', link: t.linkRejestracji || us.linkZapisow || '', telefon: wl('telefon', us.telefon || p.telefon), email: wl('email', us.email || p.email), pelny: pelny, koniec: t.statusZapisow === 'Zakończony', wolne: +wolne > 0 ? Math.min(+wolne, 60) : 0 };
  }
  const domyslne = (t) => { const d = dane(t, true); return { kolor: PC.slajdy.kolorStrony(t), telefon: d.telefon, email: d.email, pasek: d.pelny ? '' : 'Zapisz drużynę', nad: d.pelny ? 'Komplet drużyn' : d.koniec ? '' : 'Zapisy otwarte', haslo: d.nazwa, dopisek: d.wolne && bez(t).druzyny ? 'Wolne miejsca: ' + d.wolne : '', wolne: d.wolne, graja: d.koniec ? 'Zagrali' : 'W turnieju zagrają' }; };
  const wart = (t, k) => ust(t)[k] !== undefined && ust(t)[k] !== null ? ust(t)[k] : domyslne(t)[k];
  const zdjecia = (t) => { const z = ((t.zaproszenie || {}).strony || []).reduce((a, x) => a.concat(x.typ === 'galeria' ? x.foto || [] : []), []), o = ((S().stan().ustawienia || {}).oprawa || {}).okladka;
    return Array.from(new Set([ust(t).foto, o].concat(z, WLASNE).filter(Boolean))).slice(0, 8); };
  const foto = (t) => ust(t).foto || zdjecia(t)[0];

  function opisZDanych(t) {
    const d = dane(t), l = [];
    l.push((d.pelny ? 'Komplet drużyn na ' : 'Szukamy drużyn na ') + (d.nazwa || 'turniej') + (d.rocznik ? ', rocznik ' + d.rocznik : '') + '‼️⚽️', '');
    if (d.termin) l.push('📅 ' + d.termin);
    if (d.miejsce) l.push('📍 ' + d.miejsce);
    if (d.format) l.push('⚽️ ' + d.format);
    if (d.wolne) l.push('🟢 Wolne miejsca: ' + d.wolne);
    l.push('');
    if (!d.pelny && d.link) l.push('Zapisy: ' + d.link);
    if (d.telefon) l.push('📲 ' + d.telefon);
    if (d.email) l.push('📧 ' + d.email);
    if (!d.pelny) l.push('', 'Znacie drużynę, która chciałaby zagrać? Oznaczcie trenera w komentarzu 👇');
    return l.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  const opisy = (t) => (ust(t).opisy || []).length ? ust(t).opisy : [opisZDanych(t)];

  /* ---------- rysowanie ---------- */

  /* ikony kontaktu na pasku (Material Icons, Apache 2.0) */
  const IKONY = {
    telefon: 'M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z',
    linkRejestracji: 'M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zm6.93 6h-2.95c-.32-1.25-.78-2.45-1.38-3.56 1.84.63 3.37 1.91 4.33 3.56zM12 4.04c.83 1.2 1.48 2.53 1.91 3.96h-3.82c.43-1.43 1.08-2.76 1.91-3.96zM4.26 14C4.1 13.36 4 12.69 4 12s.1-1.36.26-2h3.38c-.08.66-.14 1.32-.14 2s.06 1.34.14 2H4.26zm.82 2h2.95c.32 1.25.78 2.45 1.38 3.56-1.84-.63-3.37-1.9-4.33-3.56zm2.95-8H5.08c.96-1.66 2.49-2.93 4.33-3.56C8.81 5.55 8.35 6.75 8.03 8zM12 19.96c-.83-1.2-1.48-2.53-1.91-3.96h3.82c-.43 1.43-1.08 2.76-1.91 3.96zM14.34 14H9.66c-.09-.66-.16-1.32-.16-2s.07-1.35.16-2h4.68c.09.65.16 1.32.16 2s-.07 1.34-.16 2zm.25 5.56c.6-1.11 1.06-2.31 1.38-3.56h2.95c-.96 1.65-2.49 2.93-4.33 3.56zM16.36 14c.08-.66.14-1.32.14-2s-.06-1.34-.14-2h3.38c.16.64.26 1.31.26 2s-.1 1.36-.26 2h-3.38z',
    email: 'M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z'
  };
  const ikona = (k, kolor) => 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 24 24"><path fill="' + kolor + '" d="' + IKONY[k] + '"/></svg>');

  const pamiec = {};
  function obraz(src) {
    if (!src) return Promise.resolve(null);
    if (!pamiec[src]) pamiec[src] = new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { delete pamiec[src]; ok(null); }; i.src = src; });
    return pamiec[src];
  }
  const jasnosc = (h) => { const n = parseInt(String(h).slice(1), 16); return (0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255; };

  /* największe pismo, przy którym tekst mieści się w polu; krój 'A' to wielkie pochyłe litery */
  function zlam(g, s, w, h, maks, min, kroj, inter) {
    const font = (r) => kroj === 'A' ? 'italic ' + r + 'px ' + ANTON : '700 ' + r + 'px ' + ZWYKLY;
    const wiersze = String(s).split('\n').map((x) => x.split(/\s+/).filter(Boolean)).filter((x) => x.length);
    for (let r = maks; ; r -= 2) {
      g.font = font(r);
      const l = [], tekst = String(s), sz = (x) => g.measureText(x).width + (kroj === 'A' ? r * 0.12 : 0);
      wiersze.forEach((slowa) => slowa.forEach((a, i) => { const b = l[l.length - 1] + ' ' + a; if (i && sz(b) <= w) l[l.length - 1] = b; else l.push(a); }));
      if (r <= min || (l.length * r * inter <= h && l.every((x) => sz(x) <= w))) return { l: l, r: r, font: font(r), h: l.length * r * inter, krok: r * inter, inter: inter, kroj: kroj, tekst: tekst };
    }
  }
  function pisz(g, z, x, y, k) { g.font = z.font; g.fillStyle = k; g.textBaseline = 'middle'; z.l.forEach((s, i) => g.fillText(s, x, y + z.krok * (i + 0.5))); }
  function wypelnij(g, im, x, y, w, h, kadr) {
    const s = Math.max(w / im.naturalWidth, h / im.naturalHeight), iw = im.naturalWidth * s, ih = im.naturalHeight * s;
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.drawImage(im, x - (iw - w) * kadr[0], y - (ih - h) * kadr[1], iw, ih); g.restore();
    return [iw - w, ih - h];
  }
  function zmiesc(g, im, x, y, w, h, lewa) { const iw = im.naturalWidth || 300, ih = im.naturalHeight || 300, s = Math.min(w / iw, h / ih); g.drawImage(im, lewa ? x : x + (w - iw * s) / 2, y + (h - ih * s) / 2, iw * s, ih * s); return iw * s; }
  const wielokat = (g, k, p) => { g.fillStyle = k; g.beginPath(); p.forEach((a, i) => g[i ? 'lineTo' : 'moveTo'](a[0], a[1])); g.fill(); };
  const plytka = (g, x, y, w, h, r, k) => { g.fillStyle = k || BIEL; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };

  /* Rysuje plakat od dołu: znaki partnerów, pasek z zapisami, dane, hasło. Zdjęcie dostaje resztę.
     Zwraca {zapas kadru w punktach, strefy: gdzie stoi które pole}. Do el, gdy jest podane, trafiają elementy na zapis dokumentu. */
  async function rysuj(c, t, skala, el) {
    const strefy = [], dodaj = (e) => { if (el) el.push(e); }, b0 = bez(t);
    const napis = (g, z, x, y, w, k, pole) => {
      pisz(g, z, x, y, k); if (pole) strefy.push({ pole: pole, x: x, y: y, w: w, h: z.h });
      const wiersze = z.kroj === 'A' ? z.l.map((s) => ({ f: [{ s: s }] })) : z.tekst.split('\n').map((s) => ({ f: [{ s: s, g: true }] }));
      dodaj({ t: 't', kroj: z.kroj === 'A' ? 'A' : undefined, scisle: 1, x: x, y: y, w: w, h: z.h, roz: z.r, inter: z.inter, pion: 's', k: k, ak: wiersze, ciasno: /^(telefon|linkRejestracji|email)$/.test(pole) ? 1 : 0 });
    };
    const pole4 = (g, k, pkt) => { wielokat(g, k, pkt); dodaj({ t: 'w', k: k, pkt: pkt }); }, prost = (g, k, x, y, w, h) => { g.fillStyle = k; g.fillRect(x, y, w, h); dodaj({ t: 'p', k: k, x: x, y: y, w: w, h: h }); };
    const plyta = (g, x, y, w, h) => { plytka(g, x, y, w, h, 14); dodaj({ t: 'p', k: BIEL, x: x, y: y, w: w, h: h, r: 14 }); }, znak = (g, im, x, y, w, h, lewa) => { zmiesc(g, im, x, y, w, h, lewa); dodaj({ t: 'o', src: im.src, x: x, y: y, w: w, h: h, doLewej: !!lewa }); };
    const st = PC.slajdy.styl(ust(t).kolor ? Object.assign({}, t, { stronaWynikow: Object.assign({}, t.stronaWynikow, { kolor: ust(t).kolor }) }) : t), d = dane(t), uklad = ust(t).uklad || 'zdjecie', ciemny = uklad !== 'ukos', kolor = st.kolor;
    const akcent = ciemny ? (jasnosc(kolor) > 0.35 ? kolor : BIEL) : st.akcent, pismo = ciemny ? BIEL : INK;
    const partnerzy = b0.partnerzy ? [] : PC.widoki.partnerzy.wszyscy(t.id).filter((x) => x.logo).slice(0, 7);
    const lista = b0.druzyny ? [] : druzyny(t), wolne = lista.length ? d.wolne : 0;
    const [im, logo, znaki, herby] = await Promise.all([uklad === 'rocznik' ? null : obraz(foto(t)), obraz(!b0.logo && st.logo && st.logo.src),
      Promise.all(partnerzy.map((x) => obraz(x.logo))), Promise.all(lista.map((x) => obraz(herb(x)))), document.fonts ? document.fonts.load('italic 100px Anton', 'Ząb').catch(() => 0) : 0]);
    const p = document.createElement('canvas'); p.width = W * skala; p.height = H * skala;
    const g = p.getContext('2d'); g.scale(skala, skala); g.imageSmoothingQuality = 'high';
    g.fillStyle = ciemny ? INK : BIEL; g.fillRect(0, 0, W, H);

    const loga = znaki.filter(Boolean), dolP = loga.length ? 128 : 0, adres = d.link.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, ''), krotki = adres.length <= 34 ? adres : '';
    const pola = [['telefon', d.telefon], ['linkRejestracji', krotki], ['email', d.email]].filter((x) => x[1]), kontakt = pola.length > 2 ? [pola.slice(0, 2), pola.slice(2)] : pola.length ? [pola] : [], pasek = kontakt.length > 1 ? 176 : 150, yPas = H - dolP - pasek, szer = W - 2 * M;
    /* od dołu: dopisek, miejsce i format, termin, hasło, nadtytuł */
    const bloki = [], male = lista.length > 0, duzo = lista.length + wolne > 12;
    const blok = (pole, s, w, h, maks, min, kroj, k, od) => { if (s) { const z = zlam(g, s, w, h, maks, min, kroj, kroj === 'A' ? 1.16 : 1.25); z.k = k; z.od = od; z.w = w; z.pole = pole; bloki.push(z); } };
    if (male) blok('graja', wart(t, 'graja'), szer, 44, 32, 20, 'Z', akcent, 20);
    blok('dopisek', wart(t, 'dopisek'), szer, 96, 36, 22, 'Z', akcent, 10);
    blok(uklad !== 'rocznik' && d.rocznik ? 'rocznik' : 'kategoria', [uklad !== 'rocznik' && d.rocznik ? 'Rocznik ' + d.rocznik : '', d.kategoria, d.format].filter(Boolean).join('  ·  '), szer, 96, 36, 22, 'Z', pismo, 6);
    blok('miejsce', d.miejsce, szer, 110, 40, 22, 'Z', pismo, 10);
    blok('dataOd', d.termin, szer, 110, 84, 36, 'A', akcent, 22);
    blok('haslo', String(wart(t, 'haslo')).replace(/\s+[-\u2013]\s+/g, uklad === 'rocznik' || duzo ? ' ' : '\n').toUpperCase(), szer, (duzo ? { zdjecie: 130, ukos: 120, rocznik: 90 } : male ? { zdjecie: 250, ukos: 200, rocznik: 100 } : { zdjecie: 400, ukos: 270, rocznik: 190 })[uklad], (duzo ? { zdjecie: 104, ukos: 92, rocznik: 66 } : male ? { zdjecie: 118, ukos: 92, rocznik: 72 } : { zdjecie: 168, ukos: 128, rocznik: 88 })[uklad], 40, 'A', pismo, 24);
    /* kafelki biorą to, co zostaje pod zdjęciem; liczba w rzędzie daje największy kafelek */
    let sk = null;
    if (male) {
      const n = lista.length + wolne, o = n > 20 ? 10 : 14, wys = Math.max(96, Math.min(480, yPas - 64 - (wart(t, 'nad') ? 76 : 0) - bloki.reduce((a, z) => a + z.h + z.od, 0) - (duzo ? { zdjecie: 210, ukos: 215, rocznik: 330 } : { zdjecie: 300, ukos: 245, rocznik: 400 })[uklad]));
      for (let c = 1; c <= n; c++) { const k = Math.min(132, (szer - (c - 1) * o) / c), r = Math.ceil(n / c); if (r * k + (r - 1) * o <= wys && (!sk || k > sk.k + 0.5)) sk = { c: c, k: k, o: o, h: r * k + (r - 1) * o }; }
      if (!sk) { const r = 2, c = Math.ceil(n / r), k = Math.min((szer - (c - 1) * 6) / c, 60); sk = { c: c, k: k, o: 6, h: r * k + 6 }; }
      bloki.unshift({ h: sk.h, od: 14 });
    }
    let y = yPas - (male ? 28 : 34);
    bloki.forEach((z) => { y -= z.h; z.y = y; y -= z.od; });
    const nad = String(wart(t, 'nad') || '').toUpperCase(), zn = nad && zlam(g, nad, szer - 60, 60, 46, 22, 'A', 1.2), nadY = y - 76, gora = zn ? nadY : y;

    let zapas = [0, 0];
    /* góra zdjęcia ciemnieje, żeby znak organizatora był czytelny na każdym tle */
    const cienGory = (w) => { const b = g.createLinearGradient(0, 0, 0, w); b.addColorStop(0, 'rgba(10,11,13,.86)'); b.addColorStop(0.5, 'rgba(10,11,13,.62)'); b.addColorStop(1, 'rgba(10,11,13,0)'); g.fillStyle = b; g.fillRect(0, 0, W, w); };
    /* zdjęcie z przyciemnieniem idzie do dokumentu jako jeden obraz */
    const zrzut = (h) => { if (!el) return; if (!im) { dodaj({ t: 'p', k: INK, x: 0, y: 0, w: W, h: h }); return; } const k = document.createElement('canvas'); k.width = p.width; k.height = Math.round(h * skala); k.getContext('2d').drawImage(p, 0, 0); dodaj({ t: 'o', dop: 'wypelnij', x: 0, y: 0, w: W, h: h, src: k.toDataURL('image/jpeg', 0.92) }); };
    if (uklad === 'zdjecie') {
      if (im) zapas = wypelnij(g, im, 0, 0, W, yPas, ust(t).kadr || [0.5, 0.5]);
      const a = g.createLinearGradient(0, Math.max(0, gora - 300), 0, yPas); a.addColorStop(0, 'rgba(10,11,13,0)'); a.addColorStop(0.45, 'rgba(10,11,13,.72)'); a.addColorStop(1, 'rgba(10,11,13,.94)'); g.fillStyle = a; g.fillRect(0, 0, W, yPas); cienGory(320); zrzut(yPas);
    } else if (uklad === 'ukos') {
      const dol = gora - 30;
      if (im) zapas = wypelnij(g, im, 0, 0, W, dol, ust(t).kadr || [0.5, 0.5]); else { g.fillStyle = INK; g.fillRect(0, 0, W, dol); }
      cienGory(Math.min(300, dol)); zrzut(dol);
      pole4(g, kolor, [[0, dol - 24], [W, dol - 150], [W, dol - 126], [0, dol]]); pole4(g, BIEL, [[0, dol], [W, dol - 126], [W, dol + 2], [0, dol + 2]]);
    } else {
      const nr = d.rocznik || String((t.dataOd || '').slice(0, 4));
      pole4(g, kolor, [[W - 250, 0], [W, 0], [W, 420]]);
      const nap = d.rocznik && !male ? zlam(g, 'ROCZNIK', 500, 84, 68, 30, 'A', 1.2) : null, od = 190, nh = nap ? nap.h : 0;
      const z = zlam(g, male && d.rocznik ? 'ROCZNIK ' + nr : nr, male ? 760 : szer, Math.max(male ? 104 : 120, gora - od - nh - 30), male ? 190 : 460, 60, 'A', 1.16), zy = od + Math.max(0, (gora - 30 - od - nh - z.h) / 2);
      if (nap) napis(g, nap, M, zy, 500, BIEL, 'rocznik');
      napis(g, z, M - 4, zy + nh, szer, akcent, d.rocznik ? 'rocznik' : 'dataOd');
    }

    /* znak organizatora; ciemny dostaje jasne pole */
    if (logo) {
      const lh = 112, lw = Math.min(440, lh * (logo.naturalWidth || 3) / (logo.naturalHeight || 1));
      if (st.logo.ciemne) plyta(g, M - 18, 42, lw + 36, lh + 32);
      znak(g, logo, M, 58, lw, lh, true);
    } else if (!b0.logo && st.nazwa && st.nazwa !== wart(t, 'haslo')) napis(g, zlam(g, st.nazwa.toUpperCase(), 700, 80, 52, 24, 'A', 1.2), M, 62, 720, BIEL);

    if (zn) { g.font = zn.font; const w = Math.max.apply(null, zn.l.map((x) => g.measureText(x).width)) + 56; pole4(g, kolor, [[M + 12, nadY], [M + w + 12, nadY], [M + w, nadY + 62], [M, nadY + 62]]); napis(g, zn, M + 28, nadY + 31 - zn.h / 2, w - 30, st.naKolorze, 'nad'); }
    bloki.forEach((z) => { if (z.l) napis(g, z, M, z.y, z.w, z.k, z.pole); });
    if (sk) {
      const y0 = bloki[0].y, k = sk.k, r = Math.round(k * 0.13);
      const wKaflu = (s, x, yy, kolorN) => {
        const z = zlam(g, s, k - 12, k - 12, k * 0.19, 7, 'Z', 1.15), gy = yy + (k - z.h) / 2;
        g.textAlign = 'center'; pisz(g, z, x + k / 2, gy, kolorN); g.textAlign = 'left';
        dodaj({ t: 't', scisle: 1, x: x, y: gy, w: k, h: z.h, roz: z.r, inter: z.inter, pion: 's', wyr: 'c', k: kolorN, ak: z.l.map((q) => ({ f: [{ s: q, g: true }] })) });
      };
      const miejsce = (i) => [M + (i % sk.c) * (k + sk.o), y0 + Math.floor(i / sk.c) * (k + sk.o)];
      for (let i = 0; i < lista.length + wolne; i++) {
        const [x, yy] = miejsce(i), jest = i < lista.length, tlo = jest ? BIEL : '#62666E';
        plytka(g, x, yy, k, k, r, tlo); if (jest && uklad === 'ukos') { g.strokeStyle = '#D9DBDF'; g.lineWidth = 2; g.stroke(); }
        if (jest && uklad === 'ukos') dodaj({ t: 'p', k: '#D9DBDF', x: x - 1, y: yy - 1, w: k + 2, h: k + 2, r: r + 1 });
        dodaj({ t: 'p', k: tlo, x: x, y: yy, w: k, h: k, r: r });
        if (!jest) wKaflu(k < 84 ? 'WOLNE MIEJSCE' : 'MIEJSCE DLA TWOJEJ DRUŻYNY', x, yy, BIEL);
        else if (herby[i]) { const b = k * 0.09; zmiesc(g, herby[i], x + b, yy + b, k - 2 * b, k - 2 * b); dodaj({ t: 'o', dop: 'zmiesc', grupa: 'druzyny', src: herby[i].src, x: x + b, y: yy + b, w: k - 2 * b, h: k - 2 * b }); }
        else wKaflu(lista[i], x, yy, INK);
      }
      strefy.push({ pole: 'nowa-druzyna', x: M, y: y0, w: szer, h: sk.h });
    }

    prost(g, kolor, 0, yPas, W, pasek);
    const wez = (ust(t).pasek !== undefined && ust(t).pasek !== null ? ust(t).pasek : d.pelny ? '' : 'Zapisz drużynę').toUpperCase(), z1 = wez && zlam(g, wez, szer, 62, 50, 22, 'A', 1.2), ik = {};
    for (const x of pola) ik[x[0]] = await obraz(ikona(x[0], st.naKolorze));
    /* ikona i napis obok siebie; stopień pisma wspólny, tak żeby zmieścił się najdłuższy wiersz */
    let z2 = null;
    for (let r = kontakt.length > 1 ? 31 : 34; kontakt.length && !z2; r -= 1) {
      const w = kontakt.map((l) => l.map((x) => { const q = zlam(g, x[1], szer, 99, r, r, 'Z', 1.3); return { pole: x[0], z: q, w: g.measureText(q.l[0]).width }; }));
      if (r <= 16 || w.every((l) => l.reduce((a, x) => a + x.w + r * 1.45, 0) + (l.length - 1) * 44 <= szer)) z2 = { l: w, r: r, krok: r * 1.3, h: w.length * r * 1.3 };
    }
    let yy = yPas + (pasek - (z1 ? z1.h : 0) - (z2 ? z2.h : 0)) / 2;
    if (z1) { napis(g, z1, M, yy, szer, st.naKolorze, 'pasek'); yy += z1.h; }
    if (z2) z2.l.forEach((l, i) => { let x = M; const wy = yy + i * z2.krok, b = z2.r * 1.1; l.forEach((q) => {
      znak(g, ik[q.pole], x, wy + (z2.krok - b) / 2, b, b); napis(g, q.z, x + z2.r * 1.45, wy, q.w + 30, st.naKolorze, q.pole);
      strefy[strefy.length - 1].x = x; strefy[strefy.length - 1].w = q.w + z2.r * 1.45; x += q.w + z2.r * 1.45 + 44; }); });
    if (loga.length) { prost(g, BIEL, 0, H - dolP, W, dolP); const cw = szer / loga.length; loga.forEach((l, i) => znak(g, l, M + i * cw + 10, H - dolP + 20, cw - 20, dolP - 40)); }

    c.width = p.width; c.height = p.height; c.getContext('2d').drawImage(p, 0, 0);
    return { zapas: zapas, strefy: strefy };
  }
  async function plik(t) { const c = document.createElement('canvas'); await rysuj(c, t, 2); return c; }
  async function dokument(t) { const el = []; await rysuj(document.createElement('canvas'), t, 1.25, el); return { tytul: 'Plakat ' + (t.nazwa || ''), w: W, h: H, kroj: 'Arial', strony: [{ tlo: (ust(t).uklad || 'zdjecie') === 'ukos' ? BIEL : INK, el: el }] }; }

  /* ---------- ekran ---------- */

  function ekran(root, t) {
    const u = U(), s = S(), e = u.esc, a = ai[t.id] || {}, d = dane(t), l = opisy(t);
    if (wersja >= l.length) wersja = 0;
    /* „tu” to pola zapisane tylko na plakacie, pozostałe są danymi turnieju */
    const POLA = {
      napisy: [{ nazwa: 'haslo', etykieta: 'Hasło', szer: 'pelna', tu: 1 }, { nazwa: 'nad', etykieta: 'Nad hasłem', tu: 1 }, { nazwa: 'dopisek', etykieta: 'Dopisek', tu: 1, placeholder: 'np. nagrody dla każdej drużyny' }],
      dane: [{ nazwa: 'dataOd', etykieta: 'Pierwszy dzień', typ: 'date', wymagane: true }, { nazwa: 'dni', etykieta: 'Ile dni trwa turniej', typ: 'select', wymagane: true, opcje: PC.dni.opcje(PC.dni.ile(t)) },
        { nazwa: 'miejsce', etykieta: 'Miejsce', placeholder: 'obiekt, miejscowość', szer: 'pelna' }, { nazwa: 'rocznik', etykieta: 'Rocznik', placeholder: 'np. 2016' },
        { nazwa: 'kategoria', etykieta: 'Kategoria', typ: 'select', opcje: ['Chłopcy', 'Dziewczęta', 'Mieszany'] }, { nazwa: 'format', etykieta: 'Format gry', typ: 'select', opcje: ['6v6', '7v7', '9v9', '11v11', 'inny'] }],
      kontakt: [{ nazwa: 'pasek', etykieta: 'Napis na pasku', szer: 'pelna', tu: 1 }, { nazwa: 'linkRejestracji', etykieta: 'Link do zapisów', typ: 'url', placeholder: 'https://', szer: 'pelna' }, { nazwa: 'telefon', etykieta: 'Telefon', typ: 'tel', tu: 1 }, { nazwa: 'email', etykieta: 'E-mail', typ: 'email', tu: 1 }]
    };
    POLA.druzyny = [{ nazwa: 'graja', etykieta: 'Nad drużynami', tu: 1 }, { nazwa: 'wolne', etykieta: 'Wolne miejsca', typ: 'number', min: 0, max: 60, tu: 1 }];
    const wartosc = (f) => f.tu ? wart(t, f.nazwa) : f.nazwa === 'dni' ? PC.dni.ile(t) : t[f.nazwa];
    const czesc = (id, tytul) => ({ id: id, tytul: tytul, jest: POLA[id].filter((f) => String(wartosc(f) || '').trim()).length, z: POLA[id].length,
      html: () => '<div class="siatka-pol">' + POLA[id].map((f) => u.poleHTML(f, { [f.nazwa]: wartosc(f) })).join('') + '</div>' });
    const pokaz = [['logo', 'Logo'], ['druzyny', 'Drużyny'], ['partnerzy', 'Partnerzy']];
    const fot = foto(t), uklad = ust(t).uklad || 'zdjecie';
    const odNowa = () => { if (root.isConnected && /^#\/social\?plakat/.test(location.hash)) { const y = window.scrollY; ekran(root, s.znajdz('turnieje', t.id) || t); window.scrollTo(0, y); } };

    PC.wniosek.rysuj(root, { powrot: { adres: '#/social', nazwa: 'Social media' }, tytul: () => 'Plakat na zapisy', obok: 'plakat', sekcje: () => [
      { id: 'plakat', tytul: 'Podgląd', bezSpisu: true, html: () => '<div class="wn__przyciski pl__wydaj"><button class="btn btn--maly" id="pl-canva">Otwórz w Canvie</button><button class="btn btn--maly" id="pl-pdf">Pobierz PDF</button></div><canvas class="pl__plotno" id="pl-plotno" width="' + W + '" height="' + H + '" role="img" aria-label="Podgląd plakatu"></canvas>' },
      { id: 'uklad', tytul: 'Wygląd', jest: 1, z: 1, html: () =>
        '<div class="pl__uklady" role="group" aria-label="Układ plakatu">' + UKLADY.map((x) => '<button type="button" data-pl-uklad="' + x[0] + '" aria-pressed="' + (x[0] === uklad) + '"><i class="pl__mini pl__mini--' + x[0] + '" style="--k:' + wart(t, 'kolor') + '"></i>' + x[1] + '</button>').join('') + '</div>' +
        (uklad === 'rocznik' ? '' : '<div class="po__media pl__foto">' + zdjecia(t).map((z) => '<button type="button" data-pl-foto="' + e(z) + '" aria-pressed="' + (z === fot) + '" aria-label="Wybierz zdjęcie"><img src="' + e(z) + '" alt=""></button>').join('') + '<button type="button" class="po__dodaj" id="pl-wgraj"><b>+</b>Dodaj zdjęcie</button></div>') +
        '<div class="pl__pokaz"><label>Kolor <input type="color" id="pl-kolor" value="' + e(wart(t, 'kolor')) + '"></label>' + pokaz.map((x) => '<label><input type="checkbox" data-pl-pokaz="' + x[0] + '"' + (bez(t)[x[0]] ? '' : ' checked') + '> ' + x[1] + '</label>').join('') + '</div>' },
      czesc('napisy', 'Napisy'), czesc('dane', 'Termin i miejsce'),
      { id: 'druzyny', tytul: 'Drużyny', jest: druzyny(t).length, z: +t.limit || 0, html: () => '<div class="siatka-pol">' + POLA.druzyny.map((f) => u.poleHTML(f, { [f.nazwa]: wartosc(f) })).join('') + '</div><div id="pl-druzyny"></div>' },
      czesc('kontakt', 'Zapisy i kontakt'),
      { id: 'opis', tytul: 'Opis na grupy', jest: l[wersja] ? 1 : 0, z: 1, html: () =>
        (l.length > 1 ? '<div class="po__zakladki" role="tablist">' + l.map((x, i) => '<button role="tab" aria-selected="' + (i === wersja) + '" data-pl-wersja="' + i + '">Wersja ' + (i + 1) + '</button>').join('') + '</div>' : '') +
        '<div class="po__edytor" data-bez-tlumaczenia><textarea class="pl__opis" id="pl-opis" aria-label="Opis na grupy" rows="17"' + (a.trwa ? ' disabled' : '') + '>' + e(l[wersja]) + '</textarea></div>' +
        '<label class="po__pole">Co dodać od siebie<input type="text" id="pl-polecenie" value="' + e(a.polecenie || '') + '" placeholder="np. nocleg na miejscu, strefa rekreacji"></label>' +
        '<div class="pl__guziki"><button type="button" class="btn" id="pl-ai"' + (a.trwa ? ' disabled' : '') + '>' + (a.trwa ? 'Piszę…' : 'Napisz 3 wersje z AI') + '</button>' +
        ((ust(t).opisy || []).length && !a.trwa ? '<button type="button" class="btn btn--cichy" id="pl-wroc">Przywróć z danych turnieju</button>' : '') + '</div>' }
    ] });
    const stopka = document.createElement('div');
    stopka.className = 'po__stopka';
    stopka.innerHTML = '<button class="btn btn--cichy" id="pl-kalendarz">Dodaj do kalendarza</button><span class="rozpychacz"></span><button class="btn" id="pl-kopiuj">Kopiuj opis</button><button class="btn btn--glowny" id="pl-pobierz">Pobierz plakat</button>';
    root.appendChild(stopka);

    const $ = (x) => root.querySelector(x), plotno = $('#pl-plotno');
    let zapas = [0, 0], strefy = [], nr = 0;
    const maluj = () => { const ja = ++nr, c = document.createElement('canvas'); return rysuj(c, t, 1).then((z) => { if (ja !== nr || !plotno.isConnected) return; zapas = z.zapas; strefy = z.strefy; plotno.classList.toggle('is-kadr', zapas[0] > 1 || zapas[1] > 1); plotno.getContext('2d').drawImage(c, 0, 0); }); };
    PC.slajdy.poLogo(() => { if (plotno.isConnected) maluj(); });
    maluj();

    root.querySelectorAll('[data-pl-uklad]').forEach((b) => { b.onclick = () => { zapisz(t, { uklad: b.getAttribute('data-pl-uklad') }); odNowa(); }; });
    root.querySelectorAll('[data-pl-foto]').forEach((b) => { b.onclick = () => { zapisz(t, { foto: b.getAttribute('data-pl-foto'), kadr: null }); odNowa(); }; });
    if ($('#pl-wgraj')) $('#pl-wgraj').onclick = () => PC.obrazy.wybierz({ maks: 2048 }, (x) => { zapisz(t, { foto: x[0], kadr: null }); odNowa(); });
    $('#pl-kolor').oninput = (x) => { zapisz(t, { kolor: x.target.value === domyslne(t).kolor ? null : x.target.value }); maluj(); root.querySelectorAll('.pl__mini').forEach((m) => m.style.setProperty('--k', x.target.value)); };
    root.querySelectorAll('[data-pl-pokaz]').forEach((x) => { x.onchange = () => { zapisz(t, { bez: Object.assign({}, bez(t), { [x.getAttribute('data-pl-pokaz')]: !x.checked }) }); poZmianie(); }; });

    /* wyczyszczone hasło wraca do nazwy turnieju, pozostałe napisy można zostawić puste */
    const poZmianie = () => { const ps = $('.siatka-pol [name="pasek"]'); if (ps !== document.activeElement) ps.value = wart(t, 'pasek'); if (!(ust(t).opisy || []).length) $('#pl-opis').value = opisZDanych(t); maluj(); PC.wniosek.odswiez(root); };
    [].concat(POLA.napisy, POLA.druzyny, POLA.dane, POLA.kontakt).forEach((f) => {
      const k = f.nazwa, x = $('.siatka-pol [name="' + k + '"]');
      if (k === 'dataOd' || k === 'dni') {
        /* od terminu zależą zadania, posty i maile, więc zapis idzie tak jak w karcie turnieju */
        x.onchange = () => {
          if (!x.value) { x.value = wartosc(f); return; }
          const stary = Object.assign({}, t), n = k === 'dni' ? +x.value : PC.dni.ile(t), od = k === 'dataOd' ? x.value : t.dataOd;
          if (!od) return;
          s.zmien((db) => { const y = db.turnieje.find((z) => z.id === t.id); Object.assign(y, { dataOd: od, dataDo: u.przesun(od, n - 1), dni: n }); PC.dni.przestaw(db, stary, y); });
        };
        return;
      }
      x.oninput = () => {
        const v = x.value.trim();
        if (f.tu) zapisz(t, { [k]: v === String(domyslne(t)[k]) || (!v && k === 'haslo') ? null : v });
        else { t[k] = v; s.aktualizujCicho('turnieje', t.id, { [k]: v }); }
        poZmianie();
      };
    });

    /* lista drużyn: herb wgrywa się kliknięciem w kafelek, krzyżyk zdejmuje drużynę z plakatu */
    const spisDruzyn = () => {
      const box = $('#pl-druzyny');
      if (!box || !document.body.contains(box)) return;
      const pisane = box.querySelector('input'), wpis = pisane ? pisane.value : '', wPolu = pisane && document.activeElement === pisane;
      const O = PC.widoki.organizer, n = druzyny(t), prop = (s.stan().ustawienia || {}).herbyNowe || {}, k = u.klucz, o = ust(t).druzyny || {};
      const propozycja = (x) => { const p = prop[k(x)]; return !herb(x) && p && p.l[p.i]; }, bezHerbu = n.filter((x) => !herb(x) && !propozycja(x)), trwa = n.some((x) => O.szuka(k(x))), doZgody = n.filter(propozycja);
      box.innerHTML = '<div class="pl__guziki">' + (doZgody.length ? '<button type="button" class="btn btn--maly btn--glowny" id="pl-zgoda">Akceptuj herby (' + doZgody.length + ')</button>' : '') + (bezHerbu.length ? '<button type="button" class="btn btn--maly" id="pl-herby"' + (trwa ? ' disabled' : '') + '>' + (trwa ? 'Szukam herbów…' : 'Znajdź herby') + '</button>' : '') +
        ((o.ukryte || []).length ? '<button type="button" class="btn btn--maly btn--cichy" id="pl-wroc">Przywróć zdjęte (' + o.ukryte.length + ')</button>' : '') + '</div>' + '<div class="pl__druzyny">' + n.map((x, i) => { const a = herb(x), p = propozycja(x);
        return '<div class="pl__druzyna' + (p ? ' is-nowy' : '') + '"><button type="button" class="pl__herb" data-pl-herb="' + i + '" title="Wgraj herb">' + (a || p ? '<img src="' + e(a || p.a) + '" alt="">' : O.szuka(k(x)) ? '…' : '+') + '</button><span data-bez-tlumaczenia>' + e(x) + '</span>' +
          (p ? '<button type="button" class="ikonka" data-pl-tak="' + i + '" title="Akceptuj herb">✓</button>' : '') + '<button type="button" class="ikonka" data-pl-zdejmij="' + i + '" title="' + (p ? 'Odrzuć herb' : 'Zdejmij z plakatu') + '">✕</button></div>'; }).join('') + '</div>' +
        '<form class="pl__dopisz"><input type="text" name="nowa-druzyna" autocomplete="off" placeholder="nazwa drużyny" aria-label="Nazwa drużyny"><button class="btn btn--maly">Dodaj</button></form>';
      if (wpis) box.querySelector('input').value = wpis;
      if (wPolu) box.querySelector('input').focus({ preventScroll: true });
      const kazdy = (atr, fn) => box.querySelectorAll('[' + atr + ']').forEach((b) => { b.onclick = () => fn(n[+b.getAttribute(atr)]); });
      const nowe = (d) => { zapisz(t, { druzyny: Object.assign({}, ust(t).druzyny, d) }); odNowa(); }, odNowa = () => { spisDruzyn(); const w = $('[name="wolne"]'); w.value = wart(t, 'wolne'); poZmianie(); };
      const przyjmij = (l) => { const w = {}; l.forEach((x) => { w[k(x)] = propozycja(x).a; }); const us = s.stan().ustawienia; us.herby = Object.assign({}, us.herby, w); s.zapisz(); odNowa(); };
      kazdy('data-pl-tak', (x) => przyjmij([x]));
      kazdy('data-pl-herb', (x) => PC.obrazy.wybierz({ maks: 400, logo: true }, (a) => { const us = s.stan().ustawienia; us.herby = Object.assign({}, us.herby, { [k(x)]: a[0] }); s.zapisz(); odNowa(); }));
      kazdy('data-pl-zdejmij', (x) => {
        if (propozycja(x)) { const us = s.stan().ustawienia; us.herbyNowe = Object.assign({}, us.herbyNowe, { [k(x)]: { l: [], i: 0 } }); s.zapisz(); odNowa(); return; }
        const dod = o.dodane || [];
        nowe(dod.indexOf(x) !== -1 ? { dodane: dod.filter((q) => q !== x) } : { ukryte: (o.ukryte || []).concat(k(x)) });
      });
      box.querySelector('.pl__dopisz').onsubmit = (ev) => {
        ev.preventDefault();
        const x = ev.target.elements[0].value.trim();
        if (!x) return;
        ev.target.reset();
        if (!n.some((q) => k(q) === k(x))) nowe((o.ukryte || []).indexOf(k(x)) !== -1 ? { ukryte: o.ukryte.filter((q) => q !== k(x)) } : { dodane: (o.dodane || []).concat(x) });
        $('[name="nowa-druzyna"]').focus({ preventScroll: true });
      };
      if ($('#pl-zgoda')) $('#pl-zgoda').onclick = () => przyjmij(doZgody);
      if ($('#pl-wroc')) $('#pl-wroc').onclick = () => nowe({ ukryte: [] });
      if ($('#pl-herby')) $('#pl-herby').onclick = () => O.szukajHerbow(t, true, n, spisDruzyn);
    };
    spisDruzyn();

    /* zdjęcie przesuwa się palcem albo myszą po podglądzie, a kliknięty napis otwiera swoje pole */
    let start = null, ruch = false;
    plotno.onpointerdown = (x) => { start = { x: x.clientX, y: x.clientY, k: ust(t).kadr || [0.5, 0.5] }; ruch = false; plotno.setPointerCapture(x.pointerId); };
    plotno.onpointermove = (x) => {
      if (!start) return;
      if (!ruch && Math.hypot(x.clientX - start.x, x.clientY - start.y) < 5) return;
      ruch = true;
      if (zapas[0] <= 1 && zapas[1] <= 1) return;
      const m = W / plotno.clientWidth, o = (i, r) => zapas[i] > 1 ? Math.max(0, Math.min(1, start.k[i] - r * m / zapas[i])) : 0.5;
      t.plakat = Object.assign({}, ust(t), { kadr: [o(0, x.clientX - start.x), o(1, x.clientY - start.y)] }); maluj();
    };
    plotno.onpointercancel = () => { start = null; };
    plotno.onpointerup = (x) => {
      if (!start) return;
      start = null;
      if (ruch) { zapisz(t, { kadr: ust(t).kadr }); return; }
      const r = plotno.getBoundingClientRect(), m = W / r.width, a = (x.clientX - r.left) * m, b = (x.clientY - r.top) * m, st = strefy.find((y) => a >= y.x && a <= y.x + y.w && b >= y.y && b <= y.y + y.h);
      const el = st && $('.wn__sekcja [name="' + st.pole + '"]');
      if (el) { el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true }); }
    };

    /* ---------- opis ---------- */
    const pisane = $('#pl-opis');
    pisane.oninput = () => { const n = opisy(t).slice(); n[wersja] = pisane.value; zapisz(t, { opisy: n }); PC.wniosek.odswiez(root); };
    root.querySelectorAll('[data-pl-wersja]').forEach((b) => { b.onclick = () => { wersja = +b.getAttribute('data-pl-wersja'); odNowa(); }; });
    if ($('#pl-wroc')) $('#pl-wroc').onclick = () => { wersja = 0; zapisz(t, { opisy: null }); odNowa(); };
    $('#pl-ai').onclick = () => {
      const polecenie = $('#pl-polecenie').value.trim(), zm = {}, w = ['Wersja 1', 'Wersja 2', 'Wersja 3'];
      [['nazwa', d.nazwa], ['rocznik', d.rocznik], ['termin', d.termin], ['miejsce', d.miejsce], ['format', d.format], ['wolne_miejsca', d.wolne ? String(d.wolne) : ''], ['link_do_zapisow', d.pelny ? '' : d.link], ['telefon', d.telefon], ['email', d.email]].forEach((x) => { if (x[1]) zm[x[0]] = x[1]; });
      ai[t.id] = { trwa: true, polecenie: polecenie }; odNowa();
      fetch('/api/mail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rodzaj: 'post', kiedy: 'przed turniejem', zmienne: zm, organizator: PC.widoki.profil.oNas(),
        polecenie: (d.pelny ? 'Turniej ma komplet drużyn.' : 'Trwają zapisy, szukamy drużyn.') + (polecenie ? ' Organizator chce dodać: ' + polecenie : ''), publikacje: w.map((k) => ({ kanal: k, rodzaj: 'Ogłoszenie na grupie', tresc: '' })),
        wzorce: Array.from(new Set(s.stan().komunikacja.filter((x) => x.tresc && x.wzor === '').map((x) => x.tresc))).slice(0, 10) }) })
        .then((r) => r.json()).then((x) => {
          if (!x.ok) throw new Error(x.blad || 'AI nie odpowiada.');
          wersja = 0; zapisz(t, { opisy: w.map((k) => String(x.teksty[k] || '').replace(/\{\{(\w+)\}\}/g, (c, k2) => zm[k2] || '')).filter(Boolean) });
        }).catch((x) => u.toast(x.message, 'blad')).then(() => { ai[t.id] = { polecenie: polecenie }; odNowa(); });
    };

    /* ---------- pliki ---------- */
    const nazwa = 'plakat ' + (t.nazwa || '') + (t.rocznik ? ' ' + t.rocznik : '');
    $('#pl-canva').onclick = (x) => PC.dokument.doCanvy(dokument(t), nazwa, x.currentTarget, { plakat: true });
    $('#pl-pdf').onclick = () => PC.dokument.pobierz(dokument(t), nazwa);
    $('#pl-kopiuj').onclick = () => { if (pisane.value.trim()) u.kopiuj(pisane.value.trim(), 'Opis w schowku.'); else u.toast('Opis jest pusty.', 'blad'); };
    $('#pl-pobierz').onclick = () => plik(t).then((c) => c.toBlob((b) => { const x = document.createElement('a'); x.href = URL.createObjectURL(b); x.download = nazwa.replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.jpg'; document.body.appendChild(x); x.click(); x.remove(); setTimeout(() => URL.revokeObjectURL(x.href), 20000); }, 'image/jpeg', 0.92)).catch(() => u.toast('Plakat się nie zapisał.', 'blad'));
    $('#pl-kalendarz').onclick = (x) => {
      const b = x.target; b.disabled = true;
      plik(t).then((c) => PC.obrazy.wyslij(c.toDataURL('image/jpeg', 0.9))).then((adres) => {
        const K = PC.komunikacja, dzis = u.iso(u.dzis()), id = u.uid('kom');
        s.dodaj('komunikacja', Object.assign({ id: id, turniejId: t.id, zrobione: false, tytul: 'Plakat na zapisy', tresc: pisane.value.trim(), zdjecia: [adres], godz: '18:00', kanaly: ['Facebook'], kanal: 'Facebook', wzor: '' }, K.odstep(dzis < t.dataOd ? dzis : u.przesun(t.dataOd, -7), t)));
        const p = s.stan().komunikacja.filter((y) => y.turniejId === t.id).pop(); location.hash = '#/social?post=' + p.id;
      }).catch((y) => { b.disabled = false; u.toast(y.message, 'blad'); });
    };
  }

  return { ekran, rysuj, dokument, opisZDanych };
})();
