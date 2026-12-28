/* Przełącznik języka interfejsu.

   Panel jest pisany po polsku. Po wybraniu innego języka ten plik podmienia na ekranie napisy
   interfejsu na tłumaczenia ze słownika jezyki/<kod>.json. Tłumaczy wyłącznie napisy, które stoją
   w źródle panelu (lista z serwera), więc treści wpisane przez organizatora zostają bez zmian.

   Napis, którego słownik jeszcze nie ma, trafia do kolejki i serwer tłumaczy go modelem z bloku
   Model AI. Do czasu tłumaczenia widać tekst polski. Wybór języka trzyma localStorage. */

window.PC = window.PC || {};

PC.jezyk = (function () {
  const KLUCZ = 'panel-turniejowy.jezyk';
  const KLUCZ_SLOWNIKA = 'panel-turniejowy.slownik.';
  const ATRYBUTY = ['placeholder', 'title', 'aria-label', 'alt'];
  /* Tekst w tych miejscach to treść, nie interfejs: podglądy pism i kartek, pola edycji, nazwy języków. */
  const POMIN = 'script,style,textarea,code,pre,[contenteditable],[data-bez-tlumaczenia],.pw-podglad,.ks-podglad,.dok,.jz';

  let kod = localStorage.getItem(KLUCZ) || 'pl';
  let zrodlo = null;          /* Set napisów interfejsu */
  let fragmenty = [];         /* dłuższe napisy do szukania wewnątrz tekstu z danymi */
  let slownik = {};
  let jezyki = [];
  const kolejka = new Set();
  let tlumaczy = false, bladTl = '', czasKolejki = null;
  const wpisane = new WeakMap();   /* węzeł -> tekst, który sami wpisaliśmy; ten sam tekst nie idzie drugi raz */

  try { slownik = JSON.parse(localStorage.getItem(KLUCZ_SLOWNIKA + kod) || '{}'); } catch (e) { slownik = {}; }

  /* ---------- podmiana ---------- */

  function przelozTekst(t) {
    const rdzen = t.trim();
    if (!rdzen) return null;
    if (zrodlo.has(rdzen)) {
      if (slownik[rdzen]) return t.replace(rdzen, slownik[rdzen]);
      kolejka.add(rdzen);
      return null;
    }
    /* tekst z danymi w środku („5 z 11 pól wypełnionych”): szukamy w nim dłuższych napisów źródła */
    if (rdzen.length > 400) return null;
    let wynik = t, zmiana = false;
    for (const f of fragmenty) {
      if (wynik.indexOf(f) === -1) continue;
      if (slownik[f]) { if (slownik[f].indexOf(f) === -1) { wynik = wynik.split(f).join(slownik[f]); zmiana = true; } } else kolejka.add(f);
    }
    return zmiana ? wynik : null;
  }

  function wezel(n) {
    if (n.nodeType === 3) {
      const r = n.parentElement;
      if (!r || r.closest(POMIN)) return;
      const t = n.nodeValue;
      if (wpisane.get(n) === t) return;
      const nowy = przelozTekst(t);
      if (nowy != null && nowy !== t) { wpisane.set(n, nowy); n.nodeValue = nowy; }
      return;
    }
    if (n.nodeType !== 1 || (n.tagName !== 'TEXTAREA' && n.closest(POMIN))) return;   /* podpowiedź w polu tekstowym tłumaczymy, treść nie */
    const juz = wpisane.get(n) || {};
    ATRYBUTY.forEach((a) => {
      const v = n.getAttribute(a);
      if (!v || juz[a] === v) return;
      const nowy = przelozTekst(v);
      if (nowy != null && nowy !== v) { juz[a] = nowy; wpisane.set(n, juz); n.setAttribute(a, nowy); }
    });
    if (n.tagName === 'INPUT' && (n.type === 'button' || n.type === 'submit') && n.value) {
      const nowy = przelozTekst(n.value);
      if (nowy != null) n.value = nowy;
    }
  }

  function przejdz(korzen) {
    if (korzen.nodeType === 3) return wezel(korzen);
    if (korzen.nodeType !== 1) return;
    wezel(korzen);
    const w = document.createTreeWalker(korzen, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let n;
    while ((n = w.nextNode())) wezel(n);
  }

  function przetlumaczEkran() {
    if (kod === 'pl' || !zrodlo) return;
    przejdz(document.body);
    const t = document.title, nt = przelozTekst(t);
    if (nt) document.title = nt;
    planujKolejke();
  }

  /* Bezpiecznik: gdyby podmiana i strona zaczęły się nawzajem budzić, tłumacz się wyłącza,
     zamiast zawiesić kartę. */
  let wywolania = 0, okno = Date.now();
  const obserwator = new MutationObserver((zmiany) => {
    if (kod === 'pl' || !zrodlo) return;
    if (Date.now() - okno > 1000) { okno = Date.now(); wywolania = 0; }
    if (++wywolania > 150) { obserwator.disconnect(); bladTl = 'tłumacz zatrzymany: strona zmieniała się bez przerwy'; console.warn('[jezyki] ' + bladTl); return; }
    for (const z of zmiany) {
      const cel = z.target.nodeType === 1 ? z.target : z.target.parentElement;
      if (cel && cel.closest('.jz')) continue;   /* własny przełącznik nie budzi tłumacza */
      if (z.type === 'characterData') wezel(z.target);
      else if (z.type === 'attributes') wezel(z.target);
      else z.addedNodes.forEach(przejdz);
    }
    planujKolejke();
  });

  /* ---------- kolejka tłumaczeń ---------- */

  function planujKolejke() {
    if (!kolejka.size || tlumaczy || bladTl) return rysujPrzycisk();
    clearTimeout(czasKolejki);
    czasKolejki = setTimeout(wyslijKolejke, 700);
    rysujPrzycisk();
  }

  function wyslijKolejke() {
    const paczka = Array.from(kolejka).filter((t) => !slownik[t]).slice(0, 120);
    if (!paczka.length) { kolejka.clear(); return rysujPrzycisk(); }
    tlumaczy = true; rysujPrzycisk();
    const jakiKod = kod;
    fetch('/api/tlumacz', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ j: jakiKod, teksty: paczka }) })
      .then((r) => r.json())
      .then((d) => {
        if (!d.ok) throw new Error(d.blad || 'model nie odpowiedział');
        if (jakiKod !== kod) return;
        Object.assign(slownik, d.slownik || {});
        paczka.forEach((t) => kolejka.delete(t));
        if (!d.nowe) paczka.forEach((t) => { if (!slownik[t]) kolejka.delete(t); });
        zapiszPamiec();
      })
      .catch((e) => { bladTl = String(e.message || e); })
      .then(() => { tlumaczy = false; przetlumaczEkran(); });
  }

  function zapiszPamiec() {
    try { localStorage.setItem(KLUCZ_SLOWNIKA + kod, JSON.stringify(slownik)); } catch (e) { /* pełna pamięć: słownik i tak leży na serwerze */ }
  }

  /* ---------- przełącznik ---------- */

  function flaga(k) { return '<span class="jz-flaga">' + ((PC.FLAGI || {})[k] || '') + '</span>'; }

  let ostatniPrzycisk = '';
  function rysujPrzycisk() {
    const b = document.getElementById('jezyk-przycisk');
    if (!b) return;
    const stan = kod === 'pl' ? '' : tlumaczy ? '<span class="jz-stan" data-bez-tlumaczenia>…</span>'
      : bladTl ? '<span class="jz-stan jz-stan--blad" data-bez-tlumaczenia title="' + bladTl.replace(/"/g, '&quot;') + '">!</span>' : '';
    const html = flaga(kod) + '<span class="jz-kod" data-bez-tlumaczenia>' + kod.toUpperCase() + '</span>' + stan;
    if (html !== ostatniPrzycisk) { ostatniPrzycisk = html; b.innerHTML = html; }
  }

  function rysujListe() {
    const l = document.getElementById('jezyk-wybor');
    if (!l) return;
    l.innerHTML = (jezyki.length ? jezyki : [{ kod: 'pl', nazwa: 'Polski' }]).map((j) =>
      '<button class="jz-opcja' + (j.kod === kod ? ' is-aktywna' : '') + '" data-jezyk="' + j.kod + '" lang="' + j.kod + '">' +
      flaga(j.kod) + '<span class="jz-nazwa">' + j.nazwa + '</span></button>').join('') +
      (kod !== 'pl' ? '<p class="jz-notka">Napisy bez tłumaczenia tłumaczy model z bloku Model AI, gdy pojawią się na ekranie.' +
        (bladTl ? ' Ostatnia próba: ' + bladTl : '') + '</p>' : '');
    l.querySelectorAll('[data-jezyk]').forEach((x) => { x.onclick = () => ustaw(x.getAttribute('data-jezyk')); });
  }

  function ustaw(nowy) {
    if (nowy === kod) return zamknij();
    localStorage.setItem(KLUCZ, nowy);
    location.reload();   /* czysty start: polskie napisy wracają same, a nowy słownik nakłada się od zera */
  }

  function zamknij() { const l = document.getElementById('jezyk-wybor'); if (l) l.hidden = true; }

  function wstawPrzelacznik() {
    const pasek = document.querySelector('.topbar');
    if (!pasek || document.getElementById('jezyk-przycisk')) return;
    const box = document.createElement('div');
    box.className = 'jz';
    box.innerHTML = '<button class="jz-przycisk" id="jezyk-przycisk" title="Język panelu"></button><div class="jz-lista" id="jezyk-wybor" hidden></div>';
    pasek.insertBefore(box, document.getElementById('pasek-ustawienia'));
    box.querySelector('#jezyk-przycisk').onclick = (e) => {
      e.stopPropagation();
      const l = document.getElementById('jezyk-wybor');
      l.hidden = !l.hidden;
      if (!l.hidden) rysujListe();
    };
    document.addEventListener('click', (e) => { if (!box.contains(e.target)) zamknij(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') zamknij(); });
    rysujPrzycisk();
  }

  function start() {
    document.documentElement.lang = kod;
    document.documentElement.dir = kod === 'ar' ? 'rtl' : 'ltr';
    wstawPrzelacznik();
    fetch('/api/jezyk?j=' + encodeURIComponent(kod), { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        jezyki = d.jezyki || [];
        if (kod === 'pl') return;
        zrodlo = new Set(d.zrodlo || []);
        fragmenty = (d.zrodlo || []).filter((t) => t.length >= 8 && t.indexOf(' ') !== -1).sort((a, b) => b.length - a.length);
        slownik = Object.assign(slownik, d.slownik || {});
        zapiszPamiec();
        przetlumaczEkran();
        obserwator.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATRYBUTY });
      })
      .catch(() => { /* bez serwera panel zostaje po polsku */ });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  return { kod: () => kod };
})();
