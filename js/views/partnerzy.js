/* Widok: Partnerzy i sponsorzy turnieju wybranego w menu.
   Ten sam partner może być przy kilku turniejach (partner.turnieje = [id]); wpis bez tej listy, sprzed podziału, należy do wszystkich.

   Każdy partner ma kartę: logotyp, dane kontaktowe, kontekst (kim jest, po co mu turniej, jak
   z nim rozmawiać) i listę świadczeń, na które się umówiliście, w obie strony: co robicie wy
   i co daje partner. Świadczenie ma termin, stan i dowód wykonania, więc widać, co zalega.

   Na liście są tylko potwierdzeni partnerzy. Skąd idą dalej: partnerzy z logotypami wchodzą na stronę turnieju, do postów
   i do mailingu, a kontekst i wykonane świadczenia do pism w Asystencie. Wszystko leży
   w tej przeglądarce, jak reszta panelu. */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.partnerzy = (function () {
  const U = () => PC.util;
  const S = () => PC.store;

  const STANY = ['Do zrobienia', 'W toku', 'Wykonane'];
  const STRONY = { my: 'Nasze świadczenia', partner: 'Świadczenia partnera' };
  const filtry = { szukaj: '' };
  let otwarty = '', wykonane = false;

  const swiadczenia = (p) => Array.isArray(p.swiadczenia) ? p.swiadczenia : [];
  const turniejId = () => (S().aktywnyTurniej() || {}).id || '';
  const przy = (p, tid) => !Array.isArray(p.turnieje) || p.turnieje.indexOf(tid) !== -1;
  const turniejowi = (tid) => S().stan().partnerzy.filter((p) => przy(p, tid || turniejId()));
  /* świadczenia tego turnieju i te z całej współpracy, sprzed podziału na turnieje */
  const tutaj = (p) => { const tid = turniejId(); return swiadczenia(p).filter((x) => !x.turniejId || x.turniejId === tid); };
  const poTerminie = (x) => x.stan !== 'Wykonane' && x.termin && PC.util.doDni(x.termin) < 0;

  /* Niewykonane świadczenia z terminem, od najpilniejszego. Używa tego też licznik w menu. */
  const zebrane = (gotowe) => turniejowi().reduce((a, p) => a.concat(tutaj(p)
    .filter((x) => (x.stan === 'Wykonane') === gotowe && String(x.tytul || '').trim())
    .map((x) => Object.assign({ partner: p }, x))), []);
  const otwarte = () => zebrane(false).sort((a, b) => String(a.termin || '9999').localeCompare(String(b.termin || '9999')));
  /* wykonane od ostatniego */
  const zrobione = () => zebrane(true).sort((a, b) => String(b.wykonano || b.termin || '').localeCompare(String(a.wykonano || a.termin || '')));
  function zalegle() { return otwarte().filter(poTerminie); }

  /* Kategorie układa organizator: ich kolejność to kolejność działów na liście i partnerów na stronie.
     Kategoria z danych, której nie ma na liście, dochodzi na końcu, żeby żaden partner nie zniknął. */
  function kategorie() {
    const l = (S().stan().ustawienia.kategoriePartnerow || PC.seed.TYPY_PARTNEROW).slice();
    S().stan().partnerzy.forEach((p) => { if (p.typ && l.indexOf(p.typ) === -1) l.push(p.typ); });
    return l;
  }
  const kategoria = (p) => p.typ || kategorie()[0];
  const zapiszKategorie = (l, zmianaPartnerow) => S().zmien((db) => {
    db.ustawienia.kategoriePartnerow = l;
    if (zmianaPartnerow) db.partnerzy.forEach(zmianaPartnerow);
  });

  /* Nowa kategoria albo zmiana nazwy istniejącej. `poDodaniu` dostaje nazwę nowej. */
  function oknoKategorii(stara, poDodaniu) {
    const u = U(), l = kategorie(), i = l.indexOf(stara);
    const obok = stara ? l[i > 0 ? i - 1 : 1] : '';
    const ile = S().stan().partnerzy.filter((p) => kategoria(p) === stara).length;
    u.formularz({
      tytul: stara ? 'Kategoria' : 'Nowa kategoria',
      pola: [{ nazwa: 'nazwa', etykieta: 'Nazwa', wymagane: true, szer: 'pelna', placeholder: 'np. Partner medialny' }],
      wartosci: { nazwa: stara || '' },
      etykietaZapisz: stara ? 'Zapisz' : 'Dodaj',
      onZapisz(d) {
        if (!d.nazwa) return;
        const jest = l.find((k) => k !== stara && u.klucz(k) === u.klucz(d.nazwa));
        if (jest) { u.toast('Kategoria „' + jest + '” już jest.', 'blad'); return; }
        if (stara) zapiszKategorie(l.map((k) => k === stara ? d.nazwa : k), (p) => { if (p.typ === stara) p.typ = d.nazwa; });
        else { zapiszKategorie(l.concat(d.nazwa)); if (poDodaniu) poDodaniu(d.nazwa); }
      },
      usun: stara && l.length > 1 ? () => zapiszKategorie(l.filter((k) => k !== stara), (p) => { if ((p.typ || l[0]) === stara) p.typ = obok; }) : null,
      usunOpis: ile ? 'Partnerzy z kategorii „' + stara + '” (' + ile + ') przejdą do „' + obok + '”.' : 'Kategoria „' + stara + '” jest pusta.'
    });
  }

  /* Kolejność w kategorii układa się strzałkami; kto jej nie ma, stoi za ułożonymi, alfabetycznie. */
  const poKolei = (a, b) => (a.kolejnosc || 1e6) - (b.kolejnosc || 1e6) || String(a.nazwa).localeCompare(String(b.nazwa), 'pl');

  /* Partnerzy dla strony turnieju, w kolejności kategorii: wpis bez nazwy jeszcze się na nią nie nadaje. */
  function wszyscy(tid) {
    const l = kategorie();
    return turniejowi(tid).filter((p) => String(p.nazwa || '').trim()).sort(poKolei)
      .map((p, i) => [l.indexOf(kategoria(p)), i, p]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
  }

  /* To, co panel wie o firmie. Punkty styku idą dalej jako propozycje, żeby pismo nie podało ich za ustalenia. */
  function kontekst(p) {
    const w = p.punktyStyku || {};
    const tematy = ((w.grupy || {}).biznes || []).map((x) => '- ' + x.tytul + ': ' + x.kontekst).join('\n');
    return [p.kontekst, w.opis, tematy && 'Propozycje tematów do rozmowy, jeszcze nieustalone z firmą:\n' + tematy].filter(Boolean).join('\n\n');
  }

  /* Dane partnera dla asystenta pism: bez e-maila, telefonu i logotypu. */
  function doPisma(id) {
    const p = S().znajdz('partnerzy', id);
    if (!p) return null;
    const t = (tid) => (S().znajdz('turnieje', tid) || {}).nazwa || '';
    return {
      nazwa: p.nazwa, typ: p.typ, zakres: p.zakres, osoba: p.osoba, funkcja: p.funkcja, kontekst: kontekst(p),
      swiadczenia: swiadczenia(p).filter((x) => x.tytul).map((x) => ({ kto: x.strona === 'partner' ? 'partner' : 'organizator',
        co: x.tytul, stan: x.stan, turniej: t(x.turniejId), uwagi: x.dowod }))
    };
  }

  function nowy(typ) {
    const rek = S().dodaj('partnerzy', {
      nazwa: '', typ: typ || (kategorie().indexOf('Sponsor') > -1 ? 'Sponsor' : kategorie()[0]), osoba: '', funkcja: '', telefon: '', email: '', strona: '', logo: '',
      zakres: '', punktyStyku: null, swiadczenia: [], turnieje: [turniejId()]
    });
    location.hash = '#/partnerzy?id=' + rek.id;
  }

  /* ---------- lista ---------- */

  function logoHTML(p, klasa) {
    const u = U();
    const litery = String(p.nazwa || '?').trim().split(/\s+/).slice(0, 2).map((x) => x[0] || '').join('').toUpperCase() || '?';
    return '<span class="pa-logo' + (klasa ? ' ' + klasa : '') + '">' + (p.logo ? '<img src="' + p.logo + '" alt="' + u.esc(p.nazwa || '') + '">' : '<b>' + u.esc(litery) + '</b>') + '</span>';
  }

  function postep(p, strona) {
    const l = tutaj(p).filter((x) => (x.strona || 'my') === strona && String(x.tytul || '').trim());
    return { ok: l.filter((x) => x.stan === 'Wykonane').length, z: l.length };
  }

  const KOSZ = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';

  /* Partner przypisany też do innych turniejów znika tylko z bieżącego. */
  function usunPartnera(id) {
    const u = U(), p = S().znajdz('partnerzy', id);
    const reszta = S().stan().turnieje.map((t) => t.id).filter((x) => x !== turniejId() && przy(p, x));
    const wroc = () => { if (/\?id=/.test(location.hash)) location.hash = '#/partnerzy'; };
    if (reszta.length) { S().aktualizuj('partnerzy', id, { turnieje: reszta }); wroc(); u.toast('Usunięto z tego turnieju. Partner zostaje przy pozostałych.'); return; }
    const usun = () => { S().usun('partnerzy', id); wroc(); };
    if (!String(p.nazwa || '').trim() && !swiadczenia(p).length && !kontekst(p)) return usun();
    u.potwierdz('Usunąć partnera?', '„' + (p.nazwa || 'Bez nazwy') + '” zniknie razem z punktami styku i listą świadczeń.', usun);
  }

  function listaHTML() {
    const u = U(), moi = turniejowi();
    const q = u.klucz(filtry.szukaj);
    const lista = moi.filter((p) => (!q || u.klucz([p.nazwa, p.osoba, p.zakres, kontekst(p), p.typ].join(' ')).indexOf(q) !== -1))
      .sort(poKolei);
    if (q && !lista.length) return '<div class="karta">' + u.pusto('Nic nie pasuje do wyszukiwania.') + '</div>';
    const pas = (p, strona, nazwa) => {
      const x = postep(p, strona);
      return '<div class="pa-postep"><span>' + nazwa + '</span><b>' + (x.z ? x.ok + ' z ' + x.z : 'brak') + '</b>' + (x.z ? u.pasek(x.ok, x.z, x.ok === x.z ? 'zielony' : 'zloty') : '') + '</div>';
    };
    const karta = (p, i, dzial) => {
      const zal = tutaj(p).filter(poTerminie).length;
      return '<a class="karta pa-karta" draggable="true" data-partner="' + p.id + '" href="#/partnerzy?id=' + p.id + '">' + logoHTML(p) +
        '<div class="pa-karta__opis"><strong>' + u.esc(p.nazwa || 'Bez nazwy') + '</strong><span class="male przygaszone">' + u.esc(p.zakres || '') + '</span>' +
        (zal ? '<span>' + u.znacznik(zal + ' po terminie', 'czerwony') + '</span>' : '') + '</div>' +
        pas(p, 'my', 'My') + pas(p, 'partner', 'Partner') +
        '<span class="pa-karta__strzalki">' + (dzial.length > 1 && !q ? [[-1, '←', 'w lewo'], [1, '→', 'w prawo']].map((x) =>
          '<button class="ikonka" data-przesun="' + x[0] + '" title="Przesuń ' + x[2] + '" aria-label="Przesuń ' + x[2] + ': ' + u.esc(p.nazwa || 'Bez nazwy') + '"' +
          (dzial[i + x[0]] ? '' : ' disabled') + '>' + x[1] + '</button>').join('') : '') +
        '<button class="ikonka" data-kosz title="Usuń z turnieju" aria-label="Usuń: ' + u.esc(p.nazwa || 'Bez nazwy') + '">' + KOSZ + '</button></span></a>';
    };
    return kategorie().map((k, i, wszystkie) => {
      const moje = lista.filter((p) => kategoria(p) === k);
      if (q && !moje.length) return '';
      return '<section class="pa-dzial" data-kategoria="' + u.esc(k) + '"><header' + (q ? '' : ' draggable="true"') + '><h2>' + u.esc(k) + '</h2>' + (moje.length ? '<span class="male przygaszone">' + moje.length + '</span>' : '') +
        (q ? '' : [[-1, '↑', 'wyżej'], [1, '↓', 'niżej']].map((x) => '<button class="ikonka" data-kat-przesun="' + x[0] + '" title="Przesuń ' + x[2] + '" aria-label="Przesuń ' + x[2] + ': ' + u.esc(k) + '"' +
          (wszystkie[i + x[0]] ? '' : ' disabled') + '>' + x[1] + '</button>').join('')) +
        '<button class="ikonka" data-kat-edytuj title="Zmień nazwę lub usuń" aria-label="Zmień kategorię: ' + u.esc(k) + '">✎</button>' +
        '<span class="rozpychacz"></span><button class="btn btn--maly" data-kat-dodaj>+ ' + u.esc(k) + '</button></header>' +
        '<div class="pa-siatka">' + moje.map(karta).join('') + '</div></section>';
    }).join('');
  }

  function terminHTML(x) {
    const u = U();
    if (!x.termin) return '<span class="przygaszone">bez terminu</span>';
    return u.fmtData(x.termin) + (poTerminie(x) ? ' ' + u.znacznik('po terminie', 'czerwony') : '');
  }

  /* Partnerzy wpisani w profilu przychodzą tu sami, każdy raz: usunięty z listy już nie wraca. */
  function zProfilu() {
    const u = U(), db = S().stan(), ust = db.ustawienia, byli = ust.partnerzyZProfilu || [], klucz = (s) => u.klucz(s).split(/\s+/).sort().join(' ');
    const nowi = String((db.profil || {}).partnerzy || '').split('\n').map((s) => s.replace(/^\s*[-•]\s+/, '').trim()).filter(Boolean)
      .map((s) => /^(.*\S)\s*\(([^()]*)\)$/.exec(s) || [s, s, '']).filter((m) => byli.indexOf(u.klucz(m[1])) === -1);
    if (!nowi.length) return;
    ust.partnerzyZProfilu = byli.concat(nowi.map((m) => u.klucz(m[1])));
    nowi.filter((m, i) => !db.partnerzy.some((p) => u.klucz(p.nazwa || '') === u.klucz(m[1])) && nowi.findIndex((x) => u.klucz(x[1]) === u.klucz(m[1])) === i).forEach((m) => {
      const l = kategorie(), r = m[2].trim();
      const typ = r ? l.find((k) => klucz(k) === klucz(r)) || r.charAt(0).toUpperCase() + r.slice(1) : l.indexOf('Partner') !== -1 ? 'Partner' : l[0];
      db.partnerzy.push({ id: u.uid('par'), nazwa: m[1], typ: typ, osoba: '', funkcja: '', telefon: '', email: '', strona: '', logo: '', zakres: '', punktyStyku: null, swiadczenia: [], turnieje: [turniejId()] });
    });
    S().zapisz();
  }

  function renderLista(root) {
    zProfilu();
    const u = U();
    const plan = otwarte(), gotowe = zrobione(), lista = wykonane ? gotowe : plan;
    const inni = S().stan().partnerzy.filter((p) => !przy(p, turniejId()) && String(p.nazwa || '').trim()).sort((a, b) => a.nazwa.localeCompare(b.nazwa, 'pl'));
    root.innerHTML = '<div class="filtry"><button class="btn btn--glowny" id="nowy">+ Nowy partner</button>' +
      (inni.length ? '<select id="f-inny" aria-label="Dodaj partnera z innego turnieju"><option value="">+ Z innego turnieju</option>' + inni.map((p) => '<option value="' + p.id + '" data-bez-tlumaczenia>' + u.esc(p.nazwa) + '</option>').join('') + '</select>' : '') +
      '<button class="btn" id="nowa-kategoria">+ Kategoria</button>' +
      '<input type="search" id="f-szukaj" placeholder="Szukaj…" value="' + u.esc(filtry.szukaj) + '"></div>' +
      (plan.length || gotowe.length ? '<div class="karta pa-lista"><div class="karta__naglowek"><h2>Świadczenia</h2><div class="wy__podzial">' + [[false, 'Zaplanowane', plan], [true, 'Wykonane', gotowe]].map((x) => '<button data-pa-wykonane="' + (x[0] ? 1 : '') + '" aria-pressed="' + (wykonane === x[0]) + '">' + x[1] + ' <b>' + x[2].length + '</b></button>').join('') + '</div></div>' +
        (lista.length ? '' : '<p class="male">' + (wykonane ? 'Nic nie jest jeszcze wykonane.' : 'Wszystko wykonane.') + '</p>') + '<table class="tabela"><tbody>' + lista.map((x) =>
        '<tr><td><button class="btn btn--maly" data-wykonane="' + x.partner.id + '|' + x.id + '">' + (wykonane ? 'Przywróć' : 'Wykonane') + '</button></td><td>' + u.esc(x.tytul) +
        '</td><td><a href="#/partnerzy?id=' + x.partner.id + '">' + u.esc(x.partner.nazwa || 'Bez nazwy') + '</a></td><td class="male">' +
        (x.strona === 'partner' ? 'robi partner' : 'robimy my') + '</td><td class="male">' + (wykonane ? u.fmtData(x.wykonano || x.termin) : terminHTML(x)) + '</td></tr>').join('') + '</tbody></table></div>' : '') +
      '<div id="lista-partnerow">' + listaHTML() + '</div>';
    root.querySelector('#nowy').onclick = () => nowy();
    root.querySelector('#nowa-kategoria').onclick = () => oknoKategorii();
    const inny = root.querySelector('#f-inny');
    if (inny) inny.onchange = () => { const p = S().znajdz('partnerzy', inny.value); if (p) S().aktualizuj('partnerzy', p.id, { turnieje: p.turnieje.concat(turniejId()) }); };
    const odswiez = () => { root.querySelector('#lista-partnerow').innerHTML = listaHTML(); podepnijDzialy(root); };
    podepnijDzialy(root);
    root.querySelector('#f-szukaj').oninput = (e) => { filtry.szukaj = e.target.value; odswiez(); };
    root.querySelectorAll('[data-pa-wykonane]').forEach((b) => { b.onclick = () => { wykonane = !!b.getAttribute('data-pa-wykonane'); renderLista(root); root.querySelector('[data-pa-wykonane][aria-pressed=true]').focus(); }; });
    root.querySelectorAll('[data-wykonane]').forEach((b) => {
      b.onclick = () => { const [pid, sid] = b.getAttribute('data-wykonane').split('|'); zmienSwiadczenie(pid, sid, { stan: wykonane ? 'Do zrobienia' : 'Wykonane' }); };
    });
  }

  /* Ustawia partnerów kategorii w podanej kolejności i zapisuje ją jednym ruchem. */
  function ulozPartnerow(ids, k) {
    S().zmien((db) => { db.partnerzy.forEach((p) => { const i = ids.indexOf(p.id); if (i > -1) { p.kolejnosc = i + 1; p.typ = k; } }); });
  }

  /* Przyciski przy kategoriach oraz przeciąganie: partnera w kategorii i między nimi, kategorii nad inną lub pod nią. */
  function podepnijDzialy(root) {
    root.querySelectorAll('[data-partner]').forEach((el) => {
      el.ondragstart = (e) => { e.dataTransfer.setData('text/x-partner', el.getAttribute('data-partner')); e.dataTransfer.effectAllowed = 'move'; };
    });
    const wyczysc = () => root.querySelectorAll('.is-cel,.is-przed,.is-za').forEach((x) => x.classList.remove('is-cel', 'is-przed', 'is-za'));
    root.ondragend = wyczysc;
    root.querySelectorAll('.pa-dzial').forEach((d) => {
      const k = d.getAttribute('data-kategoria');
      const nasz = (e) => Array.from(e.dataTransfer.types).indexOf('text/x-partner') > -1;
      d.querySelector('[data-kat-dodaj]').onclick = () => nowy(k);
      d.querySelector('[data-kat-edytuj]').onclick = () => oknoKategorii(k);
      d.querySelectorAll('[data-kat-przesun]').forEach((b) => {
        b.onclick = () => { const l = kategorie(), i = l.indexOf(k); l.splice(i + Number(b.getAttribute('data-kat-przesun')), 0, l.splice(i, 1)[0]); zapiszKategorie(l); };
      });
      d.querySelectorAll('[data-kosz]').forEach((b) => { b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); usunPartnera(b.closest('[data-partner]').getAttribute('data-partner')); }; });
      d.querySelectorAll('[data-przesun]').forEach((b) => {
        b.onclick = (e) => {
          e.preventDefault(); e.stopPropagation();          /* karta jest linkiem */
          const ids = Array.from(d.querySelectorAll('[data-partner]')).map((x) => x.getAttribute('data-partner'));
          const i = ids.indexOf(b.closest('[data-partner]').getAttribute('data-partner'));
          ids.splice(i + Number(b.getAttribute('data-przesun')), 0, ids.splice(i, 1)[0]);
          ulozPartnerow(ids, k);
        };
      });
      const dzial = (e) => Array.from(e.dataTransfer.types).indexOf('text/x-kategoria') > -1;
      const naglowek = d.querySelector('header');
      naglowek.ondragstart = (e) => { e.dataTransfer.setData('text/x-kategoria', k); e.dataTransfer.effectAllowed = 'move'; };
      /* gdzie wypadnie upuszczona rzecz: element i strona */
      const cel = (e) => {
        if (dzial(e)) { const o = d.getBoundingClientRect(); return [d, e.clientY > o.top + o.height / 2]; }
        const x = filtry.szukaj ? null : e.target.closest('[data-partner]');
        if (!x) return [d, true];
        const o = x.getBoundingClientRect(); return [x, e.clientX > o.left + o.width / 2];
      };
      d.ondragover = (e) => {
        if (!nasz(e) && !dzial(e)) return;
        e.preventDefault(); wyczysc();
        const [x, za] = cel(e);
        x.classList.add(x === d && nasz(e) ? 'is-cel' : za ? 'is-za' : 'is-przed');
      };
      d.ondragleave = (e) => { if (!d.contains(e.relatedTarget)) wyczysc(); };
      d.ondrop = (e) => {
        if (!nasz(e) && !dzial(e)) return;
        e.preventDefault(); wyczysc();
        const [x, za] = cel(e);
        if (dzial(e)) {
          const niesiona = e.dataTransfer.getData('text/x-kategoria');
          if (niesiona === k) return;
          const l = kategorie().filter((y) => y !== niesiona);
          l.splice(l.indexOf(k) + (za ? 1 : 0), 0, niesiona);
          return zapiszKategorie(l);
        }
        const pid = e.dataTransfer.getData('text/x-partner'), p = S().znajdz('partnerzy', pid);
        if (!p) return;
        if (filtry.szukaj) { if (p.typ !== k) S().aktualizuj('partnerzy', pid, { typ: k }); return; }
        const naKim = x === d ? '' : x.getAttribute('data-partner');
        if (naKim === pid) return;
        const ids = Array.from(d.querySelectorAll('[data-partner]')).map((y) => y.getAttribute('data-partner')).filter((y) => y !== pid);
        ids.splice(naKim ? ids.indexOf(naKim) + (za ? 1 : 0) : ids.length, 0, pid);
        ulozPartnerow(ids, k);
      };
    });
  }

  /* ---------- karta partnera ---------- */

  function zmienSwiadczenie(pid, sid, zmiany, cicho) {
    const p = S().znajdz('partnerzy', pid);
    if (!p) return;
    const nowe = swiadczenia(p).map((x) => x.id !== sid ? x : Object.assign({}, x, zmiany,
      'stan' in zmiany ? { wykonano: zmiany.stan === 'Wykonane' ? U().iso(U().dzis()) : '' } : {}));
    (cicho ? S().aktualizujCicho : S().aktualizuj)('partnerzy', pid, { swiadczenia: nowe });
  }

  function swiadczeniaHTML(p, strona) {
    const u = U();
    const lista = tutaj(p).filter((x) => (x.strona || 'my') === strona);
    const x0 = postep(p, strona);
    return '<div class="karta"><div class="karta__naglowek"><h2>' + STRONY[strona] + '</h2>' +
      (x0.z ? u.znacznik(x0.ok + ' z ' + x0.z + ' wykonane', x0.ok === x0.z ? 'zielony' : 'neutralny') : '') + '</div>' +
      '<p class="opis">' + (strona === 'my' ? 'Co obiecaliście partnerowi: logotyp na stronie, baner, post, miejsce na ceremonii.' : 'Co partner daje wam: wpłata, nagrody, sprzęt, obiekt, promocja.') + '</p>' +
      lista.map((x) => '<div class="pa-sw' + (x.stan === 'Wykonane' ? ' pa-sw--ok' : poTerminie(x) ? ' pa-sw--zal' : '') + '" data-sw="' + x.id + '">' +
        '<input type="checkbox" data-sp="odhacz" title="Wykonane"' + (x.stan === 'Wykonane' ? ' checked' : '') + '>' +
        '<input type="text" data-sp="tytul" value="' + u.esc(x.tytul || '') + '" placeholder="Na co się umówiliście">' +
        '<select data-sp="stan">' + STANY.map((t) => '<option' + (x.stan === t ? ' selected' : '') + '>' + t + '</option>').join('') + '</select>' +
        '<input type="date" data-sp="termin" value="' + u.esc(x.termin || '') + '" title="Termin">' +
        '<input type="text" data-sp="dowod" value="' + u.esc(x.dowod || '') + '" placeholder="Dowód: link do posta, zdjęcia, numer faktury">' +
        (/^https?:\/\//.test(x.dowod || '') ? '<a class="btn btn--maly" href="' + u.esc(x.dowod) + '" target="_blank" rel="noopener">Otwórz</a>' : '<span></span>') +
        '<button class="ikonka" data-usun-sw="' + x.id + '" title="Usuń">✕</button></div>').join('') +
      '<button class="btn btn--maly" data-dodaj-sw="' + strona + '">+ Świadczenie</button></div>';
  }

  function renderKarta(root, p) {
    const u = U();
    const pole = (k, e, typ, ph) => '<div class="pole"><label for="pa-' + k + '">' + e + '</label><input id="pa-' + k + '" data-pp="' + k + '" type="' + (typ || 'text') +
      '" value="' + u.esc(p[k] || '') + '"' + (ph ? ' placeholder="' + ph + '"' : '') + '></div>';
    const wyborKategorii = '<div class="pole"><label for="pa-typ">Kategoria</label><select id="pa-typ">' +
      kategorie().map((k) => '<option value="' + u.esc(k) + '"' + (kategoria(p) === k ? ' selected' : '') + '>' + u.esc(k) + '</option>').join('') +
      '<option value="+">+ Nowa kategoria</option></select></div>';
    root.innerHTML = '<div class="filtry"><a class="btn" href="#/partnerzy">← Partnerzy turnieju</a><span class="rozpychacz"></span>' +
      '<button class="btn btn--cichy" id="pa-usun">Usuń z turnieju</button></div>' +
      '<div class="karta pa-glowa"><div>' + logoHTML(p, 'pa-logo--duze') +
      '<div class="pa-glowa__przyciski"><button class="btn btn--maly" id="pa-logo">' + (p.logo ? 'Zmień logo' : 'Dodaj logo') + '</button>' +
      (p.logo ? '<button class="btn btn--maly btn--cichy" id="pa-logo-usun">Usuń logo</button>' : '') + '</div></div>' +
      '<div class="siatka-pol">' + pole('nazwa', 'Nazwa') + wyborKategorii +
      pole('zakres', 'Rola przy turnieju', 'text', 'np. Główny Partner') + pole('osoba', 'Osoba kontaktowa') + pole('funkcja', 'Funkcja') +
      pole('email', 'E-mail', 'email') + pole('telefon', 'Telefon') + pole('strona', 'Strona internetowa', 'text', 'https://') + '</div></div>' +
      '<div class="karta" id="pa-styk"></div>' +
      swiadczeniaHTML(p, 'my') + swiadczeniaHTML(p, 'partner');

    const kat = root.querySelector('#pa-typ');
    kat.onchange = () => {
      const zmien = (k) => S().aktualizuj('partnerzy', p.id, { typ: k });
      if (kat.value !== '+') { zmien(kat.value); return; }
      kat.value = kategoria(p);
      oknoKategorii('', zmien);
    };
    root.querySelectorAll('[data-pp]').forEach((el) => {
      const k = el.getAttribute('data-pp');
      el.oninput = () => S().aktualizujCicho('partnerzy', p.id, { [k]: el.value });
    });
    punktyStyku(root.querySelector('#pa-styk'), p.id);
    root.querySelector('#pa-logo').onclick = () => wybierzLogo(p.id);
    const ul = root.querySelector('#pa-logo-usun');
    if (ul) ul.onclick = () => S().aktualizuj('partnerzy', p.id, { logo: '' });
    root.querySelector('#pa-usun').onclick = () => usunPartnera(p.id);
    root.querySelectorAll('[data-sw]').forEach((w) => {
      const id = w.getAttribute('data-sw');
      w.querySelectorAll('[data-sp]').forEach((el) => {
        const k = el.getAttribute('data-sp');
        if (k === 'odhacz') el.onchange = () => zmienSwiadczenie(p.id, id, { stan: el.checked ? 'Wykonane' : 'Do zrobienia' });
        else if (el.type === 'text') {
          el.oninput = () => zmienSwiadczenie(p.id, id, { [k]: el.value }, true);
          if (k === 'dowod') el.onchange = () => zmienSwiadczenie(p.id, id, { dowod: el.value.trim() });
        } else el.onchange = () => zmienSwiadczenie(p.id, id, { [k]: el.value });
      });
    });
    root.querySelectorAll('[data-dodaj-sw]').forEach((b) => {
      b.onclick = () => {
        const id = u.uid('swi');
        S().aktualizuj('partnerzy', p.id, { swiadczenia: swiadczenia(S().znajdz('partnerzy', p.id)).concat({ id: id, strona: b.getAttribute('data-dodaj-sw'),
          tytul: '', stan: 'Do zrobienia', termin: '', turniejId: turniejId(), dowod: '', wykonano: '' }) });
        const el = document.querySelector('[data-sw="' + id + '"] [data-sp="tytul"]');
        if (el) el.focus();
      };
    });
    root.querySelectorAll('[data-usun-sw]').forEach((b) => {
      b.onclick = () => {
        const id = b.getAttribute('data-usun-sw'), x = swiadczenia(S().znajdz('partnerzy', p.id)).find((y) => y.id === id) || {};
        const usun = () => S().aktualizuj('partnerzy', p.id, { swiadczenia: swiadczenia(S().znajdz('partnerzy', p.id)).filter((y) => y.id !== id) });
        if (!String(x.tytul || '').trim()) return usun();
        u.potwierdz('Usunąć świadczenie?', '„' + x.tytul + '” zniknie z listy.', usun);
      };
    });
  }

  /* ---------- punkty styku firmy i turnieju ----------
     Trzy etapy rozmowy, po trzy propozycje. Każda ma tytuł, powód i gotowe
     zdanie na start. Ponowne szukanie dostaje poprzedni zestaw i ma pójść innym tropem. */
  const GRUPY = [['biznes', 'Tematy biznesowe'], ['pierwsza_rozmowa', 'Pierwsza rozmowa'], ['dalsza_relacja', 'Rozwijanie relacji']];
  const styk = {};              // id partnera -> {grupa, szuka, blad}

  function punktyStyku(el, id) {
    const u = U(), p = S().znajdz('partnerzy', id);
    if (!el || !p) return;
    const w = styk[id] = styk[id] || { grupa: 'biznes' };
    const dane = p.punktyStyku;
    const lista = dane ? (dane.grupy[w.grupa] || []) : [];
    el.innerHTML = '<div class="karta__naglowek"><h2>Punkty styku</h2><button class="btn btn--maly' + (dane ? '' : ' btn--glowny') + '" data-styk-szukaj' +
      (w.szuka ? ' disabled' : '') + '>' + (w.szuka ? 'Szukam…' : dane ? 'Znajdź inne' : '✦ Znajdź punkty styku') + '</button></div>' +
      (w.blad ? '<p class="profil__blad">' + u.esc(w.blad) + '</p>' : '') +
      (p.kontekst ? '<textarea class="pa-kontekst" rows="4" aria-label="Zapisane wcześniej">' + u.esc(p.kontekst) + '</textarea>' : '') +
      (dane ? '<p class="styk__opis">' + u.esc(dane.opis) + '</p><div class="styk__grupy" role="group" aria-label="Etap rozmowy">' +
        GRUPY.map((g) => '<button type="button" class="btn btn--maly" data-styk-grupa="' + g[0] + '" aria-pressed="' + (g[0] === w.grupa) + '">' + g[1] + '</button>').join('') +
        '</div><ul class="styk__lista">' + lista.map((x) => '<li><h3>' + u.esc(x.tytul) + '</h3><p>' + u.esc(x.kontekst) + '</p><blockquote>' + u.esc(x.otwarcie) + '</blockquote>' +
          (/^https?:\/\//.test(x.zrodlo) ? '<a href="' + u.esc(x.zrodlo) + '" target="_blank" rel="noopener noreferrer">Źródło</a>' : '') + '</li>').join('') + '</ul>' : '');
    const odrysuj = () => { if (location.hash.indexOf(id) !== -1) punktyStyku(document.querySelector('#pa-styk'), id); };
    const pole = el.querySelector('.pa-kontekst');
    if (pole) pole.oninput = () => S().aktualizujCicho('partnerzy', id, { kontekst: pole.value });
    el.querySelectorAll('[data-styk-grupa]').forEach((b) => { b.onclick = () => {
      w.grupa = b.getAttribute('data-styk-grupa'); odrysuj();
      const teraz = document.querySelector('#pa-styk [data-styk-grupa="' + w.grupa + '"]');
      if (teraz) teraz.focus();
    }; });
    el.querySelector('[data-styk-szukaj]').onclick = () => {
      const q = S().znajdz('partnerzy', id);
      if (!String(q.nazwa || '').trim()) { u.toast('Najpierw wpisz nazwę firmy.', 'blad'); return; }
      w.szuka = true; w.blad = ''; odrysuj();
      const firma = Object.assign(doPisma(id), { strona: q.strona, kontekst: q.kontekst });
      delete firma.osoba; delete firma.funkcja;
      fetch('/api/partner', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.assign({ partner: firma, poprzednie: (q.punktyStyku || {}).grupy }, PC.widoki.profil.doModelu())) })
        .then((r) => r.json())
        .then((d) => {
          if (!d.ok) throw new Error(d.blad || 'Model nie odpowiedział.');
          if (S().znajdz('partnerzy', id)) S().aktualizujCicho('partnerzy', id, { punktyStyku: { opis: d.opis, grupy: d.grupy } });
        })
        .catch((e) => { w.blad = e.message; })
        .then(() => { w.szuka = false; odrysuj(); });
    };
  }

  function wybierzLogo(id) {
    PC.obrazy.wybierz({ maks: 600, logo: true }, (a) => S().aktualizuj('partnerzy', id, { logo: a[0] }));
  }

  function render(root, params) {
    if (!turniejId()) { root.innerHTML = U().bezTurnieju(); return; }
    otwarty = (params || {}).id || '';
    const p = otwarty && S().znajdz('partnerzy', otwarty);
    if (p && przy(p, turniejId())) renderKarta(root, p); else renderLista(root);
  }

  return { tytul: 'Partnerzy i sponsorzy', podtytul: 'Kto z wami gra, na co się umówiliście i co już jest zrobione', render, nowy, zalegle, wszyscy, turniejowi, doPisma, kategorie };
})();
