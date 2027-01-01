/* Panel turniejowy
   util.js - drobne narzędzia: DOM, daty, liczby, modale, powiadomienia, eksport plików. */

window.PC = window.PC || {};

PC.util = (function () {
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const esc = (v) =>
    String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[c]);

  const uid = (prefix) =>
    (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  /* ---------- daty ---------- */

  const MIESIACE = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca',
    'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];

  function dzis() {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }

  function iso(date) {
    const d = date instanceof Date ? date : new Date(date);
    if (isNaN(d)) return '';
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function dataObj(s) {
    if (!s) return null;
    const d = new Date(s + (String(s).length === 10 ? 'T00:00:00' : ''));
    return isNaN(d) ? null : d;
  }

  function fmtData(s) {
    const d = dataObj(s);
    if (!d) return '—';
    return String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + d.getFullYear();
  }

  function fmtDataDluga(s) {
    const d = dataObj(s);
    if (!d) return '—';
    return d.getDate() + ' ' + MIESIACE[d.getMonth()] + ' ' + d.getFullYear();
  }

  /* "26-27.09.2026" jeśli ten sam miesiąc, inaczej pełny zakres */
  function fmtZakres(od, doo) {
    const a = dataObj(od), b = dataObj(doo);
    if (!a) return '—';
    if (!b || iso(a) === iso(b)) return fmtData(od);
    if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()) {
      return a.getDate() + '-' + b.getDate() + '.' + String(a.getMonth() + 1).padStart(2, '0') + '.' + a.getFullYear();
    }
    return fmtData(od) + ' - ' + fmtData(doo);
  }

  /* ile dni od dziś do daty: ujemne = przeszłość */
  function doDni(s) {
    const d = dataObj(s);
    if (!d) return null;
    d.setHours(0, 0, 0, 0);
    return Math.round((d - dzis()) / 86400000);
  }

  function przesun(s, dni) {
    const d = dataObj(s);
    if (!d) return '';
    d.setDate(d.getDate() + dni);
    return iso(d);
  }

  /* poniedziałek tygodnia, w którym leży podana data */
  function poniedzialek(s) {
    const d = dataObj(s);
    if (!d) return '';
    const dzienTygodnia = (d.getDay() + 6) % 7; /* 0 = poniedziałek */
    d.setDate(d.getDate() - dzienTygodnia);
    return iso(d);
  }

  /* "za 45 dni" / "dziś" / "5 dni temu" */
  function wzglednie(s) {
    const n = doDni(s);
    if (n === null) return '—';
    if (n === 0) return 'dziś';
    if (n === 1) return 'jutro';
    if (n === -1) return 'wczoraj';
    if (n > 0) return 'za ' + n + ' ' + odmiana(n, 'dzień', 'dni', 'dni');
    return Math.abs(n) + ' ' + odmiana(Math.abs(n), 'dzień', 'dni', 'dni') + ' temu';
  }

  function odmiana(n, jeden, kilka, wiele) {
    const a = Math.abs(n);
    if (a === 1) return jeden;
    const ost = a % 10, dwie = a % 100;
    if (ost >= 2 && ost <= 4 && !(dwie >= 12 && dwie <= 14)) return kilka;
    return wiele;
  }

  /* ---------- liczby ---------- */

  function zl(v) {
    const n = Number(v || 0);
    return n.toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' zł';
  }

  function liczba(v) {
    return Number(v || 0).toLocaleString('pl-PL');
  }

  /* usuwa polskie znaki i sprowadza do klucza porównawczego - do grupowania nazw klubów
     zapisanych różnie w różnych edycjach */
  function klucz(s) {
    return String(s || '')
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/ł/g, 'l')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  /* ---------- powiadomienia ---------- */

  function toast(tekst, typ) {
    const root = $('#toast-root');
    if (!root) return;
    const el = document.createElement('div');
    el.className = 'toast toast--' + (typ || 'ok');
    el.textContent = tekst;
    root.appendChild(el);
    setTimeout(() => el.classList.add('is-out'), 2600);
    setTimeout(() => el.remove(), 3000);
  }

  /* ---------- modal ---------- */

  function zamknijModal() {
    const root = $('#modal-root');
    root.innerHTML = '';
    root.classList.remove('is-open');
    document.body.classList.remove('modal-open');
  }

  function modal(opcje) {
    const root = $('#modal-root');
    const szer = opcje.szeroki ? ' modal--szeroki' : '';
    root.innerHTML =
      '<div class="modal-tlo" data-zamknij></div>' +
      '<div class="modal' + szer + '" role="dialog" aria-modal="true">' +
      '  <div class="modal__naglowek"><h2>' + esc(opcje.tytul) + '</h2>' +
      '    <button class="ikonka" data-zamknij title="Zamknij">✕</button></div>' +
      '  <div class="modal__tresc">' + opcje.tresc + '</div>' +
      '  <div class="modal__stopka">' + (opcje.stopka || '') + '</div>' +
      '</div>';
    root.classList.add('is-open');
    document.body.classList.add('modal-open');
    root.onclick = (e) => {
      if (e.target.hasAttribute('data-zamknij')) zamknijModal();
    };
    document.onkeydown = (e) => { if (e.key === 'Escape') zamknijModal(); };
    if (opcje.poOtwarciu) opcje.poOtwarciu(root);
    const pierwsze = root.querySelector('input, select, textarea');
    if (pierwsze) pierwsze.focus();
    return root;
  }

  function potwierdz(pytanie, opis, onTak, etykieta) {
    modal({
      tytul: pytanie,
      tresc: '<p class="opis">' + esc(opis || '') + '</p>',
      stopka:
        '<button class="btn btn--cichy" data-zamknij>Anuluj</button>' +
        '<button class="btn btn--gro" id="potwierdz-tak">' + esc(etykieta || 'Usuń') + '</button>',
      poOtwarciu(root) {
        root.querySelector('#potwierdz-tak').onclick = () => { zamknijModal(); onTak(); };
      }
    });
  }

  /* ---------- formularz w modalu ----------
     pola: [{ nazwa, etykieta, typ, opcje, wymagane, podpowiedz, szer:'pol'|'pelna', min, max, krok }] */

  function poleHTML(p, wartosci) {
    const v = wartosci && wartosci[p.nazwa] !== undefined && wartosci[p.nazwa] !== null ? wartosci[p.nazwa] : '';
    const wym = p.wymagane ? ' required' : '';
    const id = 'f_' + p.nazwa;
    let kontrolka = '';

    if (p.typ === 'select') {
      kontrolka = '<select id="' + id + '" name="' + p.nazwa + '"' + wym + '>' +
        (p.wymagane ? '' : '<option value=""></option>') +
        (p.opcje || []).map((o) => {
          const val = typeof o === 'string' ? o : o.wartosc;
          const txt = typeof o === 'string' ? o : o.tekst;
          return '<option value="' + esc(val) + '"' + (String(v) === String(val) ? ' selected' : '') + '>' + esc(txt) + '</option>';
        }).join('') + '</select>';
    } else if (p.typ === 'textarea') {
      kontrolka = '<textarea id="' + id + '" name="' + p.nazwa + '" rows="' + (p.wiersze || 3) + '"' + wym + '>' + esc(v) + '</textarea>';
    } else if (p.typ === 'checkbox') {
      return '<label class="pole pole--check ' + (p.szer === 'pelna' ? 'pole--pelna' : '') + '">' +
        '<input type="checkbox" id="' + id + '" name="' + p.nazwa + '"' + (v ? ' checked' : '') + '>' +
        '<span>' + esc(p.etykieta) + '</span></label>';
    } else {
      const atr = [];
      if (p.min !== undefined) atr.push('min="' + p.min + '"');
      if (p.max !== undefined) atr.push('max="' + p.max + '"');
      if (p.krok !== undefined) atr.push('step="' + p.krok + '"');
      if (p.placeholder) atr.push('placeholder="' + esc(p.placeholder) + '"');
      kontrolka = '<input type="' + (p.typ || 'text') + '" id="' + id + '" name="' + p.nazwa + '" value="' + esc(v) + '" ' + atr.join(' ') + wym + '>';
    }

    return '<div class="pole ' + (p.szer === 'pelna' ? 'pole--pelna' : '') + '">' +
      '<label for="' + id + '">' + esc(p.etykieta) + (p.wymagane ? ' <span class="wym">*</span>' : '') + '</label>' +
      kontrolka +
      (p.podpowiedz ? '<span class="podpowiedz">' + esc(p.podpowiedz) + '</span>' : '') +
      '</div>';
  }

  function formularz(opcje) {
    const tresc = '<form id="modal-form" class="siatka-pol">' +
      opcje.pola.map((p) => poleHTML(p, opcje.wartosci)).join('') +
      (opcje.stopkaTresc || '') + '</form>';

    modal({
      tytul: opcje.tytul,
      szeroki: opcje.szeroki,
      tresc: tresc,
      stopka:
        (opcje.usun ? '<button class="btn btn--gro btn--cichy" id="modal-usun">Usuń</button>' : '') +
        '<span class="rozpychacz"></span>' +
        '<button class="btn btn--cichy" data-zamknij>Anuluj</button>' +
        '<button class="btn btn--glowny" id="modal-zapisz">' + esc(opcje.etykietaZapisz || 'Zapisz') + '</button>',
      poOtwarciu(root) {
        const form = root.querySelector('#modal-form');
        const zapisz = () => {
          if (!form.reportValidity()) return;
          const dane = {};
          opcje.pola.forEach((p) => {
            const el = form.elements[p.nazwa];
            if (!el) return;
            if (p.typ === 'checkbox') dane[p.nazwa] = el.checked;
            else if (p.typ === 'number') dane[p.nazwa] = el.value === '' ? null : Number(el.value);
            else dane[p.nazwa] = el.value.trim();
          });
          zamknijModal();
          opcje.onZapisz(dane);
        };
        root.querySelector('#modal-zapisz').onclick = zapisz;
        form.onsubmit = (e) => { e.preventDefault(); zapisz(); };
        if (opcje.usun) {
          root.querySelector('#modal-usun').onclick = () => {
            zamknijModal();
            potwierdz('Usunąć na stałe?', opcje.usunOpis || 'Tej operacji nie da się cofnąć.', opcje.usun);
          };
        }
      }
    });
  }

  /* ---------- pliki ---------- */

  function pobierz(nazwa, tresc, typ) {
    const blob = new Blob([tresc], { type: (typ || 'text/plain') + ';charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nazwa;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  /* CSV pod polskiego Excela: separator średnik, UTF-8 z BOM */
  function csv(naglowki, wiersze) {
    const kom = (v) => {
      const s = String(v === null || v === undefined ? '' : v);
      return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    return '﻿' + [naglowki.map(kom).join(';')]
      .concat(wiersze.map((r) => r.map(kom).join(';')))
      .join('\r\n');
  }

  /* kopiowanie do schowka; localhost i https mają Clipboard API, reszta leci przez fallback */
  function kopiuj(tekst, komunikat) {
    const udalo = () => toast(komunikat || 'Skopiowane do schowka.');
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(tekst).then(udalo, () => kopiujAwaryjnie(tekst, udalo));
    } else {
      kopiujAwaryjnie(tekst, udalo);
    }
  }

  function kopiujAwaryjnie(tekst, udalo) {
    const ta = document.createElement('textarea');
    ta.value = tekst;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      udalo();
    } catch (e) {
      toast('Przeglądarka nie pozwoliła skopiować. Zaznacz tekst i użyj Cmd+C.', 'blad');
    }
    ta.remove();
  }

  function wczytajPlik(akceptuj, onWczytane) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = akceptuj;
    input.onchange = () => {
      const f = input.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => onWczytane(r.result, f.name);
      r.readAsText(f, 'utf-8');
    };
    input.click();
  }

  /* ---------- drobiazgi widoku ---------- */

  /* Etykieta eventu na listach wyboru. Własny cykl rozpoznaje się po roczniku,
     zlecenie po nazwie klienta - „rocznik undefined" na liście nikomu nic nie mówi. */
  function etykietaTurnieju(t) {
    if (!t) return '';
    const zakres = fmtZakres(t.dataOd, t.dataDo);
    if (t.typ === 'Zlecenie' || !t.rocznik) return (t.nazwa || 'Event') + ' · ' + zakres;
    return 'rocznik ' + t.rocznik + ' · ' + zakres;
  }

  /* ---------- edycja w wierszu ----------
     Zamiast formularza w oknie: pusty wiersz na liście i uzupełnianie komórka po komórce.
     Tekst i liczby zapisują się po cichu, bo przerysowanie widoku w trakcie pisania
     zabrałoby kursor. Data, lista wyboru i ptaszek przerysowują widok, bo zmieniają
     sortowanie i liczniki. */

  let fokusKomorki = null;

  function kluczKomorki(kol, id, pole) { return kol + '|' + id + '|' + pole; }

  /* kopia: gdy to samo pole rekordu stoi w dwóch miejscach widoku, mówi, do którego wrócić kursorem. */
  function fokusNa(kol, id, pole, kopia) { fokusKomorki = kluczKomorki(kol, id, pole) + (kopia ? '|' + kopia : ''); }

  function komorka(o) {
    const typ = o.typ || 'text';
    const cicho = o.cicho !== undefined ? o.cicho : (typ === 'text' || typ === 'number');
    const atr = 'class="kom' + (o.klasa ? ' ' + o.klasa : '') + '" ' +
      'data-kol="' + esc(o.kol) + '" data-id="' + esc(o.id) + '" data-pole="' + esc(o.pole) + '"' +
      (o.kopia ? ' data-kopia="' + esc(o.kopia) + '"' : '') +
      (cicho ? ' data-cicho="1"' : '');
    const v = o.wartosc === null || o.wartosc === undefined ? '' : o.wartosc;

    if (typ === 'select') {
      return '<select ' + atr + '>' +
        (o.puste === false ? '' : '<option value=""></option>') +
        (o.opcje || []).map((x) => {
          const val = typeof x === 'string' ? x : x.wartosc;
          const txt = typeof x === 'string' ? x : x.tekst;
          return '<option value="' + esc(val) + '"' + (String(v) === String(val) ? ' selected' : '') + '>' +
            esc(txt) + '</option>';
        }).join('') + '</select>';
    }
    if (typ === 'checkbox') {
      return '<input type="checkbox" ' + atr.replace('class="kom', 'class="zadanie-check kom') +
        (v ? ' checked' : '') + '>';
    }
    return '<input type="' + typ + '" ' + atr + ' value="' + esc(v) + '"' +
      (o.placeholder ? ' placeholder="' + esc(o.placeholder) + '"' : '') +
      (o.lista ? ' list="' + esc(o.lista) + '"' : '') +
      (o.min !== undefined ? ' min="' + o.min + '"' : '') +
      (o.krok !== undefined ? ' step="' + o.krok + '"' : '') + '>';
  }

  /* Cichy zapis nie przerysowuje widoku, więc sumy i liczniki chwilowo stoją.
     Dociągamy je, gdy przestaniesz pisać i wyjdziesz z komórki - nigdy w trakcie. */
  let timerOdswiezenia = null;

  function zaplanujOdswiezenie() {
    clearTimeout(timerOdswiezenia);
    timerOdswiezenia = setTimeout(() => {
      const a = document.activeElement;
      if (a && (a.classList.contains('kom') || a.classList.contains('pole-inline'))) {
        zaplanujOdswiezenie();
        return;
      }
      PC.store.odswiez();
    }, 1200);
  }

  function przywrocFokus(root) {
    if (!fokusKomorki) return;
    const [k, i, p, kop] = fokusKomorki.split('|');
    const cel = root.querySelector('[data-kol="' + k + '"][data-id="' + i + '"][data-pole="' + p + '"]' +
      (kop ? '[data-kopia="' + kop + '"]' : ':not([data-kopia])'));
    if (cel && document.activeElement !== cel) {
      cel.focus();
      if (cel.select && cel.type === 'text') cel.select();
    }
  }

  /* Wywołaj raz na końcu render(). Podpina zapis i wraca kursorem tam, gdzie był. */
  function podepnijKomorki(root) {
    root.querySelectorAll('.kom').forEach((el) => {
      const kol = el.getAttribute('data-kol');
      const id = el.getAttribute('data-id');
      const pole = el.getAttribute('data-pole');
      const cicho = el.getAttribute('data-cicho') === '1';

      el.onfocus = () => { const kop = el.getAttribute('data-kopia'); fokusKomorki = kluczKomorki(kol, id, pole) + (kop ? '|' + kop : ''); };
      el.onchange = () => {
        let v;
        if (el.type === 'checkbox') v = el.checked;
        else if (el.type === 'number') v = el.value === '' ? null : Number(el.value);
        else v = el.value;
        const zmiana = {};
        zmiana[pole] = v;
        if (cicho) { PC.store.aktualizujCicho(kol, id, zmiana); zaplanujOdswiezenie(); }
        else PC.store.aktualizuj(kol, id, zmiana);
      };
      el.onkeydown = (e) => { if (e.key === 'Enter' && el.tagName !== 'TEXTAREA') { e.preventDefault(); el.blur(); } };
    });

    przywrocFokus(root);
  }

  /* Kartka do druku (szerokość w mm) zmniejszona do szerokości podglądu. Woła się po każdej zmianie treści. */
  function podgladKartki(box, html) {
    let k = box.firstElementChild;
    if (!k || !k.classList.contains('pk')) {
      box.innerHTML = '<div class="pk"></div>';
      k = box.firstElementChild;
      if (window.ResizeObserver) new ResizeObserver(() => dopasujKartke(box)).observe(box);
    }
    k.innerHTML = html;
    dopasujKartke(box);
  }
  function dopasujKartke(box) {
    const k = box.firstElementChild;
    if (!k || !box.clientWidth) return;
    if (k.offsetWidth) pomniejsz(k, box.clientWidth / k.offsetWidth);
  }
  /* transform zamiast zoom: telefony nie rysują pisma poniżej 8 px, więc przy zoom napisy nachodzą na siebie.
     Ujemne marginesy oddają miejsce, którego transform nie zwalnia. */
  function pomniejsz(el, skala) {
    const odPrawej = getComputedStyle(el.parentElement).direction === 'rtl';
    el.style.transformOrigin = odPrawej ? '100% 0' : '0 0';
    el.style.transform = 'scale(' + skala + ')';
    el.style.marginBottom = el.offsetHeight * (skala - 1) + 'px';
    el.style.marginInlineEnd = el.offsetWidth * (skala - 1) + 'px';
  }

  /* Zmiana kolejności bloków w kolumnie: przeciąganie za uchwyt albo strzałki góra/dół na uchwycie. */
  function przeciagaj(box, blok, chwyt, poZmianie) {
    const karty = () => Array.from(box.querySelectorAll(blok));
    box.querySelectorAll(chwyt).forEach((el) => {
      const karta = el.closest(blok);
      const przesun = (o) => { const l = karty(), i = l.indexOf(karta), cel = l[i + o]; if (cel) cel.parentNode.insertBefore(o < 0 ? karta : cel, o < 0 ? cel : karta); };
      el.onpointerdown = (e) => {
        if (e.button) return;
        e.preventDefault(); karta.classList.add('is-niesiony');
        /* ruch śledzi dokument, bo przestawienie karty w drzewie odpina kursor od uchwytu */
        const rusz = (r) => {
          for (let n = karty().length; n > 0; n--) {
            const l = karty(), i = l.indexOf(karta), wys = karta.offsetHeight, nad = l[i - 1] && l[i - 1].getBoundingClientRect(), pod = l[i + 1] && l[i + 1].getBoundingClientRect();
            /* zamiana dopiero, gdy po niej kursor zostanie na niesionej karcie, inaczej bloki by skakały */
            if (nad && r.clientY < nad.top + Math.min(nad.height / 2, wys)) przesun(-1);
            else if (pod && r.clientY > pod.bottom - Math.min(pod.height / 2, wys)) przesun(1);
            else break;
          }
        };
        const koniec = () => {
          document.removeEventListener('pointermove', rusz);
          ['pointerup', 'pointercancel'].forEach((z) => document.removeEventListener(z, koniec));
          karta.classList.remove('is-niesiony'); poZmianie(karty());
        };
        document.addEventListener('pointermove', rusz);
        ['pointerup', 'pointercancel'].forEach((z) => document.addEventListener(z, koniec));
      };
      el.onkeydown = (e) => { const o = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!o) return; e.preventDefault(); przesun(o); el.focus(); poZmianie(karty()); };
    });
  }

  /* Arkusz A4 w pionie (klasa .arkusz) w oknie drukowania. */
  /* ---------- druk albo plik PDF z tego samego widoku ---------- */

  /* Przycisk „Pobierz PDF” wskazuje przycisk druku. Widok układa się tak samo, tylko zamiast okna drukowania powstaje plik. */
  let doPDF = null;
  const guzikPDF = (id, klasa, napis) => '<button class="btn' + (klasa ? ' ' + klasa : '') + '" data-pdf="' + id + '">' + (napis || 'Pobierz PDF') + '</button>';
  document.addEventListener('click', (e) => {
    const g = e.target.closest && e.target.closest('[data-pdf]'), d = g && document.getElementById(g.getAttribute('data-pdf'));
    if (d) pobierzWydruk(() => d.click(), g);
  });
  function pobierzWydruk(uklad, guzik) {
    const zlecenie = { uklad: uklad, guzik: guzik };
    doPDF = zlecenie;
    uklad();
    /* gdy widok nie miał czego drukować, następny zwykły druk ma zostać drukiem */
    setTimeout(() => { if (doPDF === zlecenie) doPDF = null; }, 5000);
  }
  /* pusta data drukowałaby się jako „dd.mm.rrrr” */
  const pusteDaty = () => document.querySelectorAll('input[type=date], input[type=time]').forEach((x) => x.classList.toggle('druk-pusta', !x.value));
  window.addEventListener('beforeprint', pusteDaty);
  function druk() {
    pusteDaty();
    const z = doPDF;
    doPDF = null;
    if (!z) { window.print(); return; }
    const g = z.guzik, html = migawka(), t = PC.store.znajdz('turnieje', PC.store.stan().aktywnyTurniejId);
    const nazwa = [document.getElementById('tytul-widoku').textContent, t && t.nazwa].filter(Boolean).join(' ');
    if (g) g.disabled = true;
    toast('Składam plik…');
    fetch('/api/druk', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ html: html }) })
      .then((r) => (r.headers.get('Content-Type') || '').indexOf('json') === -1 ? r.blob() : r.json().then((x) => { throw Object.assign(new Error(x.blad), { brak: x.brak }); }))
      .then((b) => pobierz(klucz(nazwa).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.pdf', b, 'application/pdf'))
      .catch((e) => { toast(e.message || 'Serwer panelu nie odpowiada.', 'blad'); if (e.brak) z.uklad(); })
      .then(() => { if (g) g.disabled = false; });
  }
  /* strona w tej chwili: bez skryptów, z tym, co jest wpisane w polach */
  function migawka() {
    const k = document.documentElement.cloneNode(true), pola = 'input, textarea, select';
    const kopie = k.querySelectorAll(pola);
    document.querySelectorAll(pola).forEach((x, i) => {
      const y = kopie[i];
      if (x.type === 'password') y.removeAttribute('value');
      else if (x.type === 'checkbox' || x.type === 'radio') y.toggleAttribute('checked', x.checked);
      else if (x.tagName === 'TEXTAREA') y.textContent = x.value;
      else if (x.tagName === 'SELECT') Array.from(x.options).forEach((o, n) => y.options[n].toggleAttribute('selected', o.selected));
      else if (x.type !== 'file') y.setAttribute('value', x.value);
    });
    k.querySelectorAll('script, iframe, #toast-root').forEach((x) => x.remove());
    const b = document.createElement('base');
    b.href = location.origin + '/';
    k.querySelector('head').prepend(b);
    return '<!doctype html>' + k.outerHTML;
  }

  /* długi arkusz dzieli się na osobne kartki; partnerzy stoją na dole ostatniej */
  function naKartki(kontener) {
    const a = kontener.querySelector('.arkusz');
    if (!a) return;
    const maks = (264 - 12) * 96 / 25.4;
    kontener.style.cssText = 'display:block;position:absolute;visibility:hidden;left:0;top:0;width:178mm';
    const pomiar = (k) => { k.style.width = 'auto'; k.style.minHeight = '0'; k.style.padding = '0'; };
    const dzieci = Array.from(a.children);
    let k;
    const nowa = () => { k = a.cloneNode(false); pomiar(k); kontener.appendChild(k); };
    const zaDuzo = () => k.offsetHeight > maks;
    nowa();
    dzieci.forEach((x) => {
      if (!x.matches('table')) {
        k.appendChild(x);
        if (zaDuzo() && k.children.length > 1) { nowa(); k.appendChild(x); }
        return;
      }
      const pusta = () => { const t = x.cloneNode(false); t.appendChild(document.createElement('tbody')); k.appendChild(t); return t; };
      const wiersze = Array.from(x.rows);
      let t = pusta();
      wiersze.forEach((w) => {
        t.tBodies[0].appendChild(w);
        if (!zaDuzo() || k.children.length === 1 && t.rows.length === 1) return;
        /* nagłówek działu nie zostaje sam na dole kartki */
        const sam = t.rows.length === 1, nad = t.previousElementSibling;
        w.remove();
        if (sam) t.remove();
        nowa();
        if (sam && nad && nad.matches('.arkusz__sekcja')) k.appendChild(nad);
        t = pusta(); t.tBodies[0].appendChild(w);
      });
    });
    a.remove();
    kontener.style.cssText = '';
    Array.from(kontener.children).forEach((q) => ['width', 'min-height', 'padding'].forEach((n) => q.style.removeProperty(n)));
  }

  function drukujArkusz(html) {
    let kontener = document.getElementById('arkusz-druk');
    if (!kontener) {
      kontener = document.createElement('div');
      kontener.id = 'arkusz-druk';
      document.body.appendChild(kontener);
    }
    kontener.innerHTML = html;
    document.body.classList.add('druk-arkusz');
    const posprzataj = () => {
      document.body.classList.remove('druk-arkusz');
      window.removeEventListener('afterprint', posprzataj);
    };
    window.addEventListener('afterprint', posprzataj);
    const obrazy = Array.from(kontener.querySelectorAll('img')).map((x) => x.decode().catch(() => {}));
    Promise.race([Promise.all(obrazy), new Promise((ok) => setTimeout(ok, 3000))]).then(() => {
      naKartki(kontener);
      setTimeout(() => { druk(); setTimeout(posprzataj, 1000); }, 150);
    });
  }

  function znacznik(tekst, typ) {
    return '<span class="znacznik znacznik--' + (typ || 'neutralny') + '">' + esc(tekst) + '</span>';
  }

  /* Ocena JEV pod tekstem od AI: {jev: {wyniki, uwaga}, wymagania}. Bez wymagań (JEV niepodpięty) nic nie pokazuje. */
  function jevHTML(w) {
    const wym = (w && w.wymagania) || [], wyniki = (w && w.jev && w.jev.wyniki) || [];
    if (!wym.length) return '';
    return '<div class="pomoc-ai__jev"><strong>JEV: ' + wyniki.filter((x) => x && x.jest).length + ' z ' + wym.length + '</strong>' +
      wym.map((t, i) => {
        const x = wyniki[i];
        return '<div' + (x && x.cytat ? ' title="' + esc(x.cytat) + '"' : '') + '>' + (!x ? znacznik('nie sprawdzono', 'neutralny') : x.jest ? znacznik('jest', 'zielony') : x.niepewne ? znacznik('sprawdź', 'bursztyn') : znacznik('brak', 'czerwony')) +
          ' ' + esc(t) + (x && !x.jest && x.cytat ? ' <em>„' + esc(x.cytat) + '”</em>' : '') + '</div>';
      }).join('') + (w.jev.uwaga ? '<p class="male przygaszone">' + esc(w.jev.uwaga) + '</p>' : '') + '</div>';
  }

  function pasek(wartosc, max, typ) {
    const proc = max > 0 ? Math.min(100, Math.round((wartosc / max) * 100)) : 0;
    return '<div class="pasek" title="' + wartosc + ' z ' + max + '"><i class="pasek__wypelnienie pasek--' +
      (typ || 'zloty') + '" style="width:' + proc + '%"></i></div>';
  }

  function pusto(tekst, akcja) {
    return '<div class="pusto"><p>' + esc(tekst) + '</p>' + (akcja || '') + '</div>';
  }

  /* Zakładki turnieju bez żadnego turnieju: jedna karta z przyciskiem od razu do formularza. */
  function bezTurnieju() {
    return '<div class="karta">' + pusto('Najpierw dodaj turniej.', '<a class="btn btn--glowny" href="#/turnieje?id=nowy">+ Dodaj turniej</a>') + '</div>';
  }

  return {
    bezTurnieju,
    $, $$, esc, uid,
    dzis, iso, dataObj, fmtData, fmtDataDluga, fmtZakres, doDni, przesun, poniedzialek, wzglednie, odmiana,
    MIESIACE,
    zl, liczba, klucz,
    toast, modal, zamknijModal, potwierdz, formularz, poleHTML,
    pobierz, csv, wczytajPlik, kopiuj,
    znacznik, jevHTML, pasek, pusto, podgladKartki, pomniejsz, drukujArkusz, druk, guzikPDF, pobierzWydruk, przeciagaj, etykietaTurnieju,
    komorka, podepnijKomorki, fokusNa, przywrocFokus, zaplanujOdswiezenie
  };
})();
