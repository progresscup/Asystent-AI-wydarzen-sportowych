/* Ocena profilu organizatora.

   Trzy pierścienie: Kompletność (pola, z których korzystają zakładki), Poprawność (numery i formaty liczy kod,
   zgodność z KRS bierze się z odpisu, a zgodność opisu z danymi ocenia JEV) i Szczegółowość (JEV, wymagania pól
   z pola_ai.py). Niżej lista rzeczy do poprawy. */

window.PC = window.PC || {};

PC.ocenaProfilu = (function () {
  const U = () => PC.util;

  /* Które pola biorą zakładki. Kompletność liczy się z sumy tych pól. */
  const ZAKLADKI = [
    { nazwa: 'Patronaty i wnioski', pola: ['nazwa', 'forma', 'ulica', 'kod', 'miejscowosc', 'wojewodztwo', 'powiat', 'gmina', 'osoba', 'email', 'telefon', 'opis', 'doswiadczenie'] },
    { nazwa: 'Konkursy i dotacje', pola: ['forma', 'wojewodztwo', 'powiat', 'gmina', 'opis', 'doswiadczenie'] },
    { nazwa: 'Mailing', pola: ['nazwa', 'osoba', 'telefon', 'konto', 'bank'] },
    { nazwa: 'Umowy i faktury', pola: ['nazwa', 'nip', 'ulica', 'kod', 'miejscowosc', 'osoba', 'email'] },
    { nazwa: 'Strona internetowa', pola: ['nazwa', 'email', 'telefon', 'strona', 'logo', 'opis', 'doswiadczenie'] },
    { nazwa: 'Partnerzy i sponsorzy', pola: ['nazwa', 'osoba', 'email', 'opis', 'doswiadczenie'] },
    { nazwa: 'Dyplomy', pola: ['nazwa', 'osoba', 'logo'] }
  ];

  const cyfry = (x) => String(x || '').replace(/\D/g, '');
  const suma = (c, wagi) => wagi.reduce((a, w, i) => a + w * +c[i], 0) % 11;
  const nipOK = (c) => c.length === 10 && suma(c, [6, 5, 7, 2, 3, 4, 5, 6, 7]) === +c[9];
  const regonOK = (c) => (c.length === 9 && suma(c, [8, 9, 2, 3, 4, 5, 6, 7]) % 10 === +c[8]) ||
    (c.length === 14 && suma(c, [2, 4, 8, 5, 0, 9, 7, 3, 6, 1, 2, 4, 8]) % 10 === +c[13]);
  /* 0000000000, 1111111111 i 1234567890 przechodzą część sum kontrolnych, a są wpisane na próbę */
  const wymyslony = (c) => /^(\d)\1*$/.test(c) || (c.length > 7 && '01234567890'.indexOf(c) !== -1);

  /* Adres sprawdza /api/adres. Bez odpowiedzi nie ma oceny. */
  let adres = { klucz: '', wynik: null }, zegarAdresu = 0;
  const pytanieOAdres = (p) => new URLSearchParams({ miejscowosc: p.miejscowosc || '', ulica: p.ulica || '', kod: p.kod || '', woj: p.wojewodztwo || '', gmina: p.gmina || '' }).toString();
  function sprawdzAdres(p, gotowe) {
    const klucz = pytanieOAdres(p);
    if (adres.klucz === klucz) return;
    adres = { klucz: klucz, wynik: null };
    clearTimeout(zegarAdresu);
    if (!String(p.miejscowosc || '').trim()) return;
    zegarAdresu = setTimeout(() => fetch('/api/adres?' + klucz).then((r) => r.json())
      .then((d) => { if (d.ok && adres.klucz === klucz) { adres.wynik = d; gotowe(); } }).catch(() => {}), 300);
  }

  /* [{k, ok, tekst}]: tylko wpisane pola, puste należą do kompletności */
  function poprawnosc(p) {
    const w = [], jest = (k) => String(p[k] || '').trim();
    const spr = (k, ok, tekst, niepewne) => { if (jest(k)) w.push({ k: k, ok: !!ok, tekst: tekst, niepewne: !!niepewne }); };
    const nr = (k, ok, tekst) => { const c = cyfry(p[k]); spr(k, ok(c) && !wymyslony(c), wymyslony(c) ? 'to nie jest prawdziwy numer' : tekst); };
    const krs = p.krsPodpis && p.krsPodpis.ok && +p.krsPodpis.krs === +cyfry(p.krs) ? p.krsPodpis : null;
    nr('nip', nipOK, 'numer nie przechodzi sprawdzenia cyfry kontrolnej');
    nr('regon', regonOK, 'numer nie przechodzi sprawdzenia cyfry kontrolnej');
    nr('krs', (c) => /^\d{1,10}$/.test(c) && !(p.krsPodpis && p.krsPodpis.nieznany), 'w rejestrze nie ma takiego numeru');
    spr('kod', /^\d{2}-\d{3}$/.test(jest('kod')) && !wymyslony(cyfry(p.kod)), wymyslony(cyfry(p.kod)) ? 'nie ma takiego kodu' : 'wpisz w układzie 00-000');
    spr('email', /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(jest('email')), 'adres jest niepełny');
    spr('telefon', /^(48)?\d{9}$/.test(cyfry(p.telefon).replace(/^00/, '')), 'numer powinien mieć 9 cyfr');
    spr('strona', /^(https?:\/\/)?[^\s/.]+(\.[^\s/.]+)+(\/\S*)?$/i.test(jest('strona')), 'adres jest niepełny');
    spr('konto', cyfry(p.konto).length === 26, 'numer powinien mieć 26 cyfr');
    if (krs) {
      const gol = (x) => U().klucz(x).replace(/[^a-z0-9]/g, '');
      if (krs.nazwa) spr('nazwa', gol(krs.nazwa) === gol(p.nazwa), 'w KRS stoi: ' + krs.nazwa);
      if (krs.nip) spr('nip', cyfry(krs.nip) === cyfry(p.nip), 'inny numer niż w KRS');
      if (krs.siedziba && krs.siedziba.miejscowosc) spr('miejscowosc', gol(krs.siedziba.miejscowosc) === gol(p.miejscowosc), 'w KRS stoi: ' + krs.siedziba.miejscowosc);
      if (krs.regon) spr('regon', cyfry(krs.regon).slice(0, 9) === cyfry(p.regon).slice(0, 9), 'inny numer niż w KRS');
      const a = krs.adres || {}, slowa = (x) => U().klucz(x).replace(/\b(ul|ulica|al|aleja|pl|plac|os|osiedle)\b/g, '').replace(/[^a-z0-9]/g, '');
      if (a.kod) spr('kod', a.kod === jest('kod'), 'w KRS stoi: ' + a.kod, true);
      if (a.ulica) spr('ulica', slowa(p.ulica).indexOf(slowa(a.ulica)) === 0, 'w KRS stoi: ' + a.ulica, true);
      spr('osoba', krs.funkcja, 'tej osoby nie ma w składzie organu w KRS');
    }
    const ad = adres.klucz === pytanieOAdres(p) && adres.wynik;
    if (ad) ad.sprawdzone.forEach((k) => { const b = ad.bledy.find((x) => x.k === k); spr(k, !b, b && b.tekst, b && b.niepewne); });
    /* jedno pole liczy się raz, a z kilku uwag zostaje pierwsza */
    return w.filter((x, i) => w.findIndex((y) => y.k === x.k && y.ok === x.ok) === i && !(x.ok && w.some((y) => y.k === x.k && !y.ok)));
  }

  /* uwaga przy samym polu */
  function blad(p, k) {
    const x = String(p[k] || '').trim() && poprawnosc(p).find((y) => y.k === k && !y.ok);
    return x ? '<span class="podpowiedz profil__blad">' + U().esc(x.tekst.charAt(0).toUpperCase() + x.tekst.slice(1)) + '.</span>' : '';
  }

  /* ---------- JEV ---------- */
  let jev = { klucz: '', stan: '', pola: {}, blad: '', podpiety: null };
  let zegar = 0;

  function ocen(dane, gotowe, odNowa) {
    const klucz = JSON.stringify(dane);
    if (!odNowa && (jev.klucz === klucz && (jev.stan === 'ocenia' || jev.podpiety))) return;
    clearTimeout(zegar);
    zegar = setTimeout(() => {
      jev = Object.assign({}, jev, { klucz: klucz, stan: 'ocenia', blad: '' });
      if (jev.podpiety) gotowe();
      fetch('/api/profil-ocena', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: klucz })
        .then((r) => r.json())
        .then((d) => { if (!d.ok) throw new Error(d.blad || 'JEV nie odpowiedział.'); return { podpiety: d.podpiety, pola: d.pola || {}, blad: d.uwaga || '' }; })
        .catch((e) => ({ blad: e.message, podpiety: jev.podpiety, pola: jev.pola }))
        .then((w) => { if (jev.klucz !== klucz) return; jev = Object.assign({ klucz: klucz, stan: 'gotowe' }, w); gotowe(); });
    }, odNowa === undefined ? 0 : 900);
  }

  /* ---------- wynik ---------- */

  /* Listy z drugim polem w wierszu: brak rangi albo lat widać wprost, więc zamiast oceny JEV podajemy, przy kim ich nie ma. */
  function wierszeBez(p, k) {
    return String(p[k] || '').split('\n').map((x) => x.replace(/^\s*[-•]\s+/, '').trim())
      .filter((x) => x && !(k === 'patronaty' ? /(19|20)\d\d/ : /\([^()]+\)$|(19|20)\d\d/).test(x)).map((x) => x.replace(/\s*\([^()]*\)$/, ''));
  }

  function policz(p) {
    const jest = (k) => !!String(p[k] || '').trim();
    const potrzebne = Array.from(new Set(ZAKLADKI.reduce((a, z) => a.concat(z.pola), [])));
    const popr = poprawnosc(p), szcz = [];
    if (jev.podpiety) {
      Object.keys(jev.pola).forEach((k) => {
        const o = jev.pola[k];
        o.wymagania.forEach((t, i) => {
          const x = o.wyniki[i];
          /* na co odpowiada reszta profilu, o to nie prosimy drugi raz */
          if (!(x && x.jest) && PC.widoki.profil.znane(p, k, i)) return;
          if (o.puste) { szcz.push({ k: k, ok: false, puste: true, tekst: t }); return; }
          if (!x) return;
          const w = { k: k, ok: x.jest, niepewne: x.niepewne, jev: t !== o.fakty, tekst: t === o.fakty ? 'nie zgadza się z danymi w panelu' : t, cytat: x.jest ? '' : x.cytat };
          (t === o.fakty ? popr : szcz).push(w);
        });
      });
    }
    if (jev.podpiety) [['partnerzy', 'wpisz rangę: '], ['patronaty', 'wpisz lata: ']].forEach((x) => {
      if (!jest(x[0])) return;
      const bez = wierszeBez(p, x[0]);
      szcz.push({ k: x[0], ok: !bez.length, uzupelnij: true, tekst: x[1] + bez.join(', ') });
    });
    return { brak: potrzebne.filter((k) => !jest(k)), potrzebne: potrzebne, popr: popr, szcz: szcz };
  }

  function pierscien(nazwa, ok, z) {
    const proc = z ? Math.round(ok / z * 100) : null;
    const kolor = proc === null ? '' : proc >= 90 ? ' ocena__kolo--dobrze' : proc >= 60 ? '' : ' ocena__kolo--slabo';
    return '<div class="ocena__pierscien"><div class="ocena__kolo' + kolor + '"><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="27"/>' +
      (proc ? '<circle class="ocena__luk" cx="32" cy="32" r="27" pathLength="100" stroke-dasharray="' + proc + ' 100" transform="rotate(-90 32 32)"/>' : '') +
      '</svg><strong>' + (proc === null ? '–' : proc + '%') + '</strong></div><span>' + nazwa + (z ? '<small>' + ok + ' z ' + z + '</small>' : '') + '</span></div>';
  }

  function html(p, etykieta) {
    const u = U(), w = policz(p);
    const ile = (l) => l.filter((x) => x.ok).length;
    const doPola = (k, tekst) => '<button type="button" class="ocena__pole" data-ocena-pole="' + k + '">' + u.esc(tekst || etykieta(k)) + '</button>';
    /* braki w opisach stoją przy samych polach, tu tylko ich liczba */
    const OPISY = ['opis', 'doswiadczenie'], hist = OPISY.map((k) => [k, w.szcz.filter((x) => x.k === k && !x.ok && !x.puste).length]).filter((x) => x[1]);
    const zle = w.popr.concat(w.szcz.filter((x) => !x.puste && OPISY.indexOf(x.k) === -1)).filter((x) => !x.ok);
    let h = '<div id="pr-ocena"><div class="ocena__pierscienie">' + pierscien('Kompletność', w.potrzebne.length - w.brak.length, w.potrzebne.length) +
      pierscien('Poprawność', ile(w.popr), w.popr.length) + pierscien('Szczegółowość', ile(w.szcz), w.szcz.length) + '</div>';
    if (jev.podpiety === false) h += '<p class="opis"><a href="#/ustawienia">Podepnij JEV</a>, żeby ocenić szczegółowość.</p>';
    else if (jev.stan === 'ocenia') h += '<p class="opis">JEV ocenia…</p>';
    else if (jev.blad) h += '<p class="profil__blad">' + u.esc(jev.blad) + ' <button type="button" class="btn btn--maly" id="pr-ocen">Oceń ponownie</button></p>';
    if (w.brak.length || zle.length || hist.length) {
      h += '<div class="ocena__lista">' +
        hist.map((x) => '<div>' + u.znacznik('uzupełnij', 'bursztyn') + ' ' + doPola(x[0]) + ': ' + x[1] + ' ' + u.odmiana(x[1], 'rzecz', 'rzeczy', 'rzeczy') + ' do dopisania</div>').join('') +
        (w.brak.length ? '<div>' + u.znacznik('uzupełnij', 'bursztyn') + ' ' + w.brak.map((k) => doPola(k)).join(', ') + '</div>' : '') +
        zle.map((x) => '<div>' + u.znacznik(x.uzupelnij ? 'uzupełnij' : x.niepewne ? 'sprawdź' : x.jev ? 'brak' : 'popraw', x.niepewne || x.uzupelnij ? 'bursztyn' : 'czerwony') + ' ' + doPola(x.k) + ': ' + u.esc(x.tekst) +
          (x.cytat ? ' <em>„' + u.esc(x.cytat) + '”</em>' : '') + '</div>').join('') + '</div>';
    }
    return h + '</div>';
  }

  /* wynik JEV dla jednego pola: {wymagania, wyniki, puste} albo null */
  function pole(k) { return { ocena: jev.pola[k] || null, trwa: jev.stan === 'ocenia', podpiety: jev.podpiety }; }

  return { blad: blad, sprawdzAdres: sprawdzAdres, html: html, pole: pole, ocen: ocen, poprawnosc: poprawnosc, pierscien: pierscien };
})();
