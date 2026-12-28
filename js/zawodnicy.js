/* Panel turniejowy
   zawodnicy.js - listy zawodników zespołów: zakładka „Zawodnicy” w Zapisach i dokument dla trenera.
   Lista siedzi przy zespole: zespol.zawodnicy = [{ imie, nr, gole }]. Podpowiada nazwiska w Dyplomach i Nagrodach. */

window.PC = window.PC || {};

PC.zawodnicy = (function () {
  const U = () => PC.util, S = () => PC.store;
  const MIEJSC = 20;
  let wybrany = '';

  const lista = (z) => z && z.zawodnicy || [];
  const pelni = (z) => lista(z).filter((x) => String(x.imie || '').trim());

  /* „1. Jan Kowalski 7”, „7 Jan Kowalski”, wiersze z arkusza (imię, numer, bramki) */
  function parsuj(tekst) {
    return String(tekst || '').split(/\r?\n/).map((l) => {
      if (/nazwisk|nazwa zespo|numer na koszul/i.test(l)) return null;
      const cz = l.split(/\t|;/).length > 1 ? l.split(/\t|;/) : l.replace(/^\s*\d{1,2}[.)]\s*/, '').split(/\s*[,|]\s*|\s+[-–]\s+|\s+(?=(?:nr\.?\s*|#)?\d{1,3}\s*$)|(?<=^\s*\d{1,3})\s+/);
      const pola = cz.map((x) => x.trim()).filter(Boolean), i = pola.findIndex((x) => /[A-Za-zÀ-ž]{2}/.test(x) && !/^(nr\.?\s*|#)\d+$/i.test(x));
      if (i === -1) return null;
      /* imię i nazwisko w osobnych kolumnach */
      let imie = pola[i], j = i + 1;
      if (imie.indexOf(' ') === -1 && /^[A-Za-zÀ-ž' -]{2,}$/.test(pola[j] || '') && !/^mvp$/i.test(pola[j])) imie += ' ' + pola[j++];
      const po = pola.slice(j), licz = po.filter((x) => /^(nr\.?\s*|#)?\d{1,3}$/i.test(x)).map((x) => x.replace(/\D/g, ''));
      const przed = pola.slice(0, i).filter((x) => /^#?\d{1,3}$/.test(x)).map((x) => x.replace(/\D/g, ''));
      return { imie: imie.replace(/^\d{1,2}[.)]\s*/, '').replace(/\s+/g, ' '), nr: licz.length ? licz[0] : przed.length ? przed[przed.length - 1] : '', gole: licz[1] ? Number(licz[1]) : '' };
    }).filter(Boolean);
  }

  function zapisz(z, l, cicho) {
    const ile = l.filter((x) => String(x.imie || '').trim()).length, d = { zawodnicy: l };
    if (ile) d.liczbaZawodnikow = ile;
    S()[cicho ? 'aktualizujCicho' : 'aktualizuj']('zespoly', z.id, d);
  }

  const zespoly = (turniejId) => S().zespolyTurnieju(turniejId).filter((z) => z.status !== 'Rezygnacja');

  /* strzelcy z meczów: w Wynikach wpisuje się numery („7, 7, 10”), ten sam numer dwa razy to dwie bramki */
  const numery = (v) => (String(v || '').match(/\d+/g) || []).map((x) => String(Number(x)));
  /* numer spoza listy albo powtórzony w zespole zostaje samym numerem, bez zgadywania nazwiska */
  const poNumerze = (z, nr) => { const l = pelni(z).filter((x) => numery(x.nr)[0] === nr); return l.length === 1 ? l[0] : null; };
  const zespolu = (turniejId, nazwa) => { const k = U().klucz(nazwa || ''); return k ? zespoly(turniejId).find((x) => U().klucz(x.klub) === k) : null; };
  const maGole = (v) => v !== '' && v !== null && v !== undefined;

  /* {id zespołu: {numer: bramki}}; liczą się tylko mecze z wynikiem */
  function zMeczow(turniejId) {
    const w = {};
    S().stan().mecze.filter((m) => m.turniejId === turniejId && maGole(m.golA) && maGole(m.golB)).forEach((m) => ['A', 'B'].forEach((s) => {
      const nr = numery(m['strzelcy' + s]), z = nr.length && zespolu(turniejId, m['zespol' + s]);
      if (z) nr.forEach((n) => { (w[z.id] = w[z.id] || {})[n] = (w[z.id][n] || 0) + 1; });
    }));
    return w;
  }
  /* bramki zawodnika: z meczów, a gdy zespół nie ma w nich ani jednego strzelca, to z listy */
  const goleZ = (w, z, x) => { if (!w[z.id]) return Number(x.gole) || 0; const n = numery(x.nr)[0]; return n && poNumerze(z, n) === x ? w[z.id][n] || 0 : 0; };

  /* klasyfikacja strzelców turnieju */
  function strzelcy(turniejId) {
    const w = zMeczow(turniejId);
    return zespoly(turniejId).reduce((a, z) => a.concat(
      pelni(z).map((x) => ({ imie: x.imie, klub: z.klub, gole: goleZ(w, z, x) })),
      Object.keys(w[z.id] || {}).filter((n) => !poNumerze(z, n)).map((n) => ({ imie: '', nr: n, klub: z.klub, gole: w[z.id][n] }))
    ), []).filter((x) => x.gole).sort((a, b) => b.gole - a.gole || a.klub.localeCompare(b.klub, 'pl'));
  }
  /* „Jan Kowalski (2), nr 9” pod polem z numerami */
  function opisStrzelcow(turniejId, nazwa, v) {
    const z = zespolu(turniejId, nazwa), ile = new Map();
    numery(v).forEach((n) => ile.set(n, (ile.get(n) || 0) + 1));
    return Array.from(ile).map(([n, i]) => { const x = z && poNumerze(z, n); return (x ? x.imie : 'nr ' + n) + (i > 1 ? ' (' + i + ')' : ''); }).join(', ');
  }
  /* miejsca w klasyfikacji: tyle samo bramek to to samo miejsce */
  function klasyfikacja(turniejId, ile) {
    const e = U().esc, l = strzelcy(turniejId);
    return l.slice(0, ile || l.length).map((x) => '<li><i>' + (l.findIndex((y) => y.gole === x.gole) + 1) + '.</i><b>' + e(x.imie || 'nr ' + x.nr) + '</b><span>' + e(x.klub) + '</span><strong>' + x.gole + '</strong></li>').join('');
  }
  const klub = (turniejId, imie) => { const k = U().klucz(imie), z = k ? zespoly(turniejId).filter((x) => pelni(x).some((y) => U().klucz(y.imie) === k)) : []; return z.length === 1 ? z[0].klub : ''; };

  /* listy podpowiedzi: jedna z wszystkimi i po jednej na zespół; `id(nazwa klubu)` daje atrybut list */
  function podpowiedzi(turniejId) {
    const u = U(), z = zespoly(turniejId).filter((x) => pelni(x).length), op = (l) => l.map((x) => '<option value="' + u.esc(x) + '">').join('');
    /* wybrany zespół daje tylko swoich zawodników, a zespół bez listy zawodników nie podpowiada nikogo */
    const lista = (nazwa) => { const x = nazwa && zespoly(turniejId).find((y) => u.klucz(y.klub) === u.klucz(nazwa)); return x ? (z.indexOf(x) !== -1 ? 'zw-' + x.id : '') : z.length ? 'zw-wszyscy' : ''; };
    return { html: z.length ? '<datalist id="zw-wszyscy">' + op(Array.from(new Set(strzelcy(turniejId).map((x) => x.imie).filter(Boolean).concat(z.reduce((a, x) => a.concat(pelni(x).map((y) => y.imie)), []))))) + '</datalist>' +
        z.map((x) => '<datalist id="zw-' + x.id + '">' + op(pelni(x).map((y) => y.imie)) + '</datalist>').join('') : '',
      lista: lista, atr: (nazwa) => { const id = lista(nazwa); return id ? ' list="' + id + '"' : ''; } };
  }

  /* ---------- dokument ---------- */

  /* Bez zespołu wychodzi pusta kartka do wypełnienia przez trenera, z zespołami po jednej kartce na każdy. */
  function dokument(t, zesp) {
    const gm = zMeczow(t.id);
    const kartki = (zesp && zesp.length ? zesp : [null]).map((z) => {
      const a = PC.a4.nowy(t, 'Lista zawodników'), l = pelni(z), szare = PC.a4.SZARY;
      const w = Array.from({ length: Math.max(MIEJSC, l.length) }, (_, i) => { const x = l[i] || {}; return [{ s: i + 1 + '.' }, { s: x.imie || '' }, { s: String(x.nr || '') }, { s: x.imie && goleZ(gm, z, x) ? String(goleZ(gm, z, x)) : '' }, { s: '' }]; });
      const g = (s) => ({ s: s, g: true, tlo: szare });
      a.tabela('', [0.45, 3.6, 1.5, 1.5, 1], [{ s: 'Nazwa zespołu: ' + (z ? z.klub : ''), span: 3 }, { s: 'Wypełnia organizator', span: 2 }], [[g('Lp.'), g('Imię i nazwisko'), g('Numer na koszulce'), g('Strzelone bramki'), g('MVP')]].concat(w));
      return a.gotowe();
    });
    return Object.assign({}, kartki[0], { strony: kartki.reduce((a, k) => a.concat(k.strony), []) });
  }
  const nazwa = (t, z) => 'Lista zawodników ' + (z ? z.klub : t.nazwa || 'turniej');

  /* ---------- zakładka ---------- */

  function rysuj(root, turniejId) {
    const u = U(), s = S(), e = u.esc, t = s.znajdz('turnieje', turniejId), zesp = t ? zespoly(turniejId) : [];
    if (!zesp.length) { root.innerHTML = '<div class="karta pusto"><p>Najpierw dodaj zespoły.</p></div>'; return; }
    const z = zesp.find((x) => x.id === wybrany) || zesp[0], l = lista(z).slice();
    wybrany = z.id;
    const gm = zMeczow(turniejId), top = klasyfikacja(turniejId, 5), jest = zesp.filter((x) => pelni(x).length);
    const wiersz = (x, i) => '<tr data-zw="' + i + '"><td class="num">' + (i + 1) + '</td><td><input class="pole-inline" data-zw-p="imie" value="' + e(x.imie || '') + '" placeholder="imię i nazwisko" aria-label="Imię i nazwisko" autocomplete="off"></td>' +
      '<td><input class="pole-inline" data-zw-p="nr" inputmode="numeric" value="' + e(x.nr || '') + '" aria-label="Numer na koszulce"></td><td><input class="pole-inline" data-zw-p="gole" type="number" min="0" value="' + e(goleZ(gm, z, x) || '') + '"' + (gm[z.id] ? ' readonly tabindex="-1"' : '') + ' aria-label="Strzelone bramki"></td>' +
      '<td><button class="ikonka" data-zw-usun title="Usuń" aria-label="Usuń">✕</button></td></tr>';
    root.innerHTML = '<div class="zw"><nav class="karta zw__zespoly" aria-label="Zespoły">' + zesp.map((x) => '<button data-zw-zespol="' + x.id + '" class="' + (x === z ? 'is-aktywny' : '') + '"><span>' + e(x.klub) + '</span><b>' + (pelni(x).length || '') + '</b></button>').join('') + '</nav>' +
      '<div class="zw__prawa"><div class="karta"><div class="karta__naglowek"><h2>' + e(z.klub) + '</h2><div class="akcje"><button class="btn btn--maly" id="zw-wklej">Wklej listę</button><button class="btn btn--maly" id="zw-pdf">Pobierz PDF</button></div></div>' +
      '<div class="tabela-kontener"><table class="zw__tabela"><thead><tr><th>Lp.</th><th>Imię i nazwisko</th><th>Numer</th><th>Bramki</th><th></th></tr></thead><tbody>' + l.map(wiersz).join('') + '</tbody></table></div>' +
      '<button class="btn" id="zw-dodaj">+ Zawodnik</button></div>' +
      (top ? '<div class="karta"><div class="karta__naglowek"><h2>Najlepsi strzelcy</h2></div><ol class="zw__top">' + top + '</ol></div>' : '') +
      '<div class="zw__druk"><button class="btn" id="zw-pusta">Pusta lista PDF dla trenera</button>' + (jest.length > 1 ? '<button class="btn" id="zw-wszystkie">Wszystkie zespoły PDF</button>' : '') + '</div></div></div>';
    const $ = (x) => root.querySelector(x), odNowa = () => rysuj(root, turniejId);
    root.querySelectorAll('[data-zw-zespol]').forEach((b) => { b.onclick = () => { wybrany = b.getAttribute('data-zw-zespol'); odNowa(); }; });
    const dodaj = () => { zapisz(z, l.concat({ imie: '', nr: '', gole: '' }), true); odNowa(); const p = root.querySelectorAll('[data-zw-p="imie"]'); p[p.length - 1].focus(); };
    $('#zw-dodaj').onclick = dodaj;
    root.querySelectorAll('[data-zw]').forEach((tr) => {
      const i = Number(tr.getAttribute('data-zw'));
      tr.querySelectorAll('[data-zw-p]').forEach((p) => {
        const k = p.getAttribute('data-zw-p');
        p.oninput = () => {
          l[i] = Object.assign({}, l[i], { [k]: k === 'gole' ? (p.value ? Number(p.value) : '') : p.value.trim() });
          zapisz(z, l.slice(), true);
          root.querySelector('[data-zw-zespol="' + z.id + '"] b').textContent = l.filter((x) => x.imie).length || '';
        };
        if (k === 'gole') p.onchange = odNowa;
        p.onkeydown = (x) => { if (x.key !== 'Enter') return; x.preventDefault(); const n = root.querySelector('[data-zw="' + (i + 1) + '"] [data-zw-p="' + k + '"]'); if (n) n.focus(); else dodaj(); };
      });
      tr.querySelector('[data-zw-usun]').onclick = () => { zapisz(z, l.filter((_, n) => n !== i), true); odNowa(); };
    });
    $('#zw-pdf').onclick = () => PC.dokument.pobierz(dokument(t, [z]), nazwa(t, z));
    $('#zw-pusta').onclick = () => PC.dokument.pobierz(dokument(t), nazwa(t));
    if ($('#zw-wszystkie')) $('#zw-wszystkie').onclick = () => PC.dokument.pobierz(dokument(t, jest), nazwa(t));
    $('#zw-wklej').onclick = () => u.modal({ tytul: 'Lista zawodników: ' + z.klub, tresc: '<div class="jm"><textarea id="zw-tekst" aria-label="Lista zawodników" placeholder="Jeden zawodnik w wierszu: imię i nazwisko, numer"></textarea></div>',
      stopka: '<span class="rozpychacz"></span><button class="btn btn--glowny" id="zw-wczytaj" disabled>Wczytaj</button>', poOtwarciu(o) {
        const p = o.querySelector('#zw-tekst'), g = o.querySelector('#zw-wczytaj'); let n = [];
        p.oninput = () => { n = parsuj(p.value); g.disabled = !n.length; g.textContent = 'Wczytaj' + (n.length ? ' (' + n.length + ')' : ''); };
        g.onclick = () => { const byli = l.filter((x) => x.imie), sa = new Set(byli.map((x) => u.klucz(x.imie))); zapisz(z, byli.concat(n.filter((x) => !sa.has(u.klucz(x.imie)))), true); u.zamknijModal(); odNowa(); };
        p.focus();
      } });
  }

  return { lista, pelni, parsuj, strzelcy, numery, opisStrzelcow, klasyfikacja, klub, podpowiedzi, dokument, nazwa, rysuj };
})();
