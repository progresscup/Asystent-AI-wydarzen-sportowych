/* Widok: Dyplomy - lista wyróżnionych zawodników i PDF do druku.

   Tryb pracy pod ceremonię: zespoły zassane z kartoteki, imiona dopisywane na żywo.
   Dane zawodnika pochodzą wyłącznie z tego, co podasz podczas turnieju.

   Organizator wgrywa swój PDF dyplomu i ustawia na nim pola (imię, zespół, tytuł, turniej, data);
   panel nadrukowuje dane każdego zawodnika (dyplom.py). Bez wzoru składa własny układ i otwiera druk. */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.dyplomy = (function () {
  const U = () => PC.util;
  const S = () => PC.store;

  let wybrane = null;   /* null = wszystkie z wpisanym imieniem */

  /* Event wybierasz raz, w menu bocznym. Ten ekran tylko go czyta,
     więc wszystkie zakładki realizacji pokazują ten sam weekend. */
  function aktywny() {
    const t = S().aktywnyTurniej();
    return t ? t.id : '';
  }

  function lista() {
    return S().stan().dyplomy
      .filter((d) => d.turniejId === aktywny())
      .sort((a, b) => String(a.klub).localeCompare(String(b.klub), 'pl'));
  }

  function gotowy(d) { return !!String(d.imie || '').trim(); }

  function zaznaczone(dyplomy) {
    const domyslne = dyplomy.filter(gotowy);
    if (!wybrane) return domyslne;
    return domyslne.filter((d) => wybrane.has(d.id));
  }

  function ustawZbior(dyplomy) {
    if (!wybrane) wybrane = new Set(dyplomy.filter(gotowy).map((d) => d.id));
  }

  /* ---------- zaciąganie zespołów ----------
     Dzieje się samo przy wejściu na zakładkę i przy zmianie edycji.
     Zespoły z kartoteki, których jeszcze nie ma na liście, dopisują się z pustym imieniem. */

  let synchronizuje = false;

  /* nazwy drużyn: z kartoteki, a gdy jest pusta, z terminarza */
  function zespoly(idT) {
    const s = S();
    let l = s.zespolyTurnieju(idT).filter((z) => z.status !== 'Rezygnacja').map((z) => String(z.klub || '').trim());
    if (!l.some(Boolean)) l = PC.uklad.druzyny(s.stan().mecze.filter((m) => m.turniejId === idT));
    return Array.from(new Set(l.filter(Boolean))).sort((a, b) => a.localeCompare(b, 'pl'));
  }

  function domyslnyTytul(t) {
    return t && t.kategoria === 'Dziewczęta' ? 'Najlepsza Zawodniczka Zespołu' : 'Najlepszy Zawodnik Zespołu';
  }

  function synchronizujZespoly() { if (!synchronizuje) dopiszZespoly(zespoly(aktywny())); }

  /* Dopisuje drużyny, których jeszcze nie ma na liście turnieju. Zwraca, ile doszło. */
  function dopiszZespoly(nazwy) {
    const s = S(), idT = aktywny();
    if (!idT) return 0;
    const maja = new Set(s.stan().dyplomy.filter((d) => d.turniejId === idT).reduce((a, d) => a.concat(U().klucz(d.klub), U().klucz(d.zrodlo)), []));
    const brakujace = nazwy.filter((n) => !maja.has(U().klucz(n)));
    if (!brakujace.length) return 0;
    synchronizuje = true;
    s.zmien((db) => brakujace.forEach((n) => db.dyplomy.push({
      id: U().uid('dyp'), turniejId: idT, imie: '', klub: n, wariant: domyslnyTytul(s.znajdz('turnieje', idT)), notatki: ''
    })));
    synchronizuje = false;
    return brakujace.length;
  }

  /* ---------- napisy wspólne dla wszystkich dyplomów ----------
     Każdy napis ma własne pole. Puste bierze wartość z turnieju i profilu, widoczną jako podpowiedź. */

  const NAPISY = [['naglowek', 'Nagłówek'], ['turniej', 'Turniej'], ['miejsce', 'Miejsce'], ['data', 'Data'], ['podpis', 'Kto podpisuje'], ['organizator', 'Organizator']];

  function domyslneNapisy(t) {
    const p = S().stan().profil || {};
    return {
      naglowek: 'Dyplom',
      turniej: (t.nazwa || '') + (t.rocznik && String(t.nazwa || '').indexOf(t.rocznik) === -1 ? ', rocznik ' + t.rocznik : ''),
      miejsce: t.miejsce || '', data: U().fmtZakres(t.dataOd, t.dataDo),
      podpis: p.osoba || S().stan().ustawienia.osoba || 'Organizator', organizator: p.nazwa || ''
    };
  }

  function napisy(t) {
    const w = domyslneNapisy(t), moje = t.napisyDyplomu || {};
    Object.keys(moje).forEach((k) => { if (moje[k]) w[k] = moje[k]; });
    return w;
  }

  function napisyHTML(t) {
    /* na wgranym PDF-ie tylko te napisy, które panel na nim drukuje */
    const u = U(), moje = t.napisyDyplomu || {}, d = domyslneNapisy(t), w = wzor(t), l = NAPISY.filter((n) => !w || w.pola.some((p) => p.typ === n[0]));
    return !l.length ? '' : '<div class="karta"><div class="karta__naglowek"><h2>Napisy na dyplomie</h2></div><div class="dy__napisy">' + l.map((n) =>
      '<label>' + n[1] + '<input type="text" class="pole-inline" data-dy-napis="' + n[0] + '" value="' + u.esc(moje[n[0]] || '') + '" placeholder="' + u.esc(d[n[0]]) + '"></label>').join('') + '</div></div>';
  }

  /* ---------- widok ---------- */

  let podgladId = '';     /* czyj dyplom widać po prawej */
  let dopisek = null;     /* osoba wpisywana pod listą, zanim trafi na listę */

  function osobaPodgladu() {
    const l = lista();
    const d = dopisek || l.find((x) => x.id === podgladId) || l.find(gotowy) || l[0] || {};
    const t = S().aktywnyTurniej();
    return { id: d.id || '', imie: String(d.imie || '').trim() || 'Imię i nazwisko', klub: d.klub || 'Nazwa zespołu', wariant: d.wariant || domyslnyTytul(t) };
  }

  function render(root) {
    const u = U(), s = S();
    const turnieje = s.turniejeChrono();
    if (!turnieje.length) {
      root.innerHTML = u.bezTurnieju();
      return;
    }
    synchronizujZespoly();
    dopisek = null;

    const t = s.znajdz('turnieje', aktywny()), w = wzor(t), dyplomy = lista();
    const zKartoteki = new Set(zespoly(aktywny()).map(u.klucz));
    ustawZbior(dyplomy);

    const podp = PC.zawodnicy.podpowiedzi(aktywny());
    root.innerHTML = podp.html + '<div class="filtry">' +
      '<select id="f-turniej">' + turnieje.map((x) =>
        '<option value="' + x.id + '"' + (aktywny() === x.id ? ' selected' : '') + '>' +
        u.esc(u.fmtZakres(x.dataOd, x.dataDo) + ' - ' + x.nazwa) + '</option>').join('') + '</select>' +
      '<span class="rozpychacz"></span>' +
      '<button class="btn" id="csv">Eksport CSV</button>' +
      '<button class="btn btn--glowny" id="druk"></button></div>' +

      '<div class="wy"><div class="wy__lewa">' + wzorHTML(t) + napisyHTML(t) +
      '<div class="karta"><div class="karta__naglowek"><h2>Wyróżnieni</h2>' +
      (dyplomy.length > 1 ? '<label class="male"><input type="checkbox" class="zadanie-check" id="zazn-wszystkie"> wszyscy</label>' : '') + '</div>' +
      dyplomy.map((d) => '<div class="dy__osoba" data-dy-osoba="' + d.id + '">' +
        '<input type="checkbox" class="zadanie-check" data-zazn="' + d.id + '" title="Do pliku PDF">' +
        '<input type="text" class="pole-inline"' + podp.atr(d.klub) + ' data-imie="' + d.id + '" value="' + u.esc(d.imie || '') + '" placeholder="imię i nazwisko" aria-label="Imię i nazwisko: ' + u.esc(d.klub) + '" autocomplete="off">' +
        '<input type="text" class="pole-inline" data-dy-klub="' + d.id + '" value="' + u.esc(d.klub) + '" placeholder="zespół" aria-label="Zespół" autocomplete="off">' +
        (zKartoteki.has(u.klucz(d.klub)) || zKartoteki.has(u.klucz(d.zrodlo)) ? '<span></span>' : '<button class="ikonka" data-dy-usun="' + d.id + '" title="Usuń z listy">✕</button>') +
        '<input type="text" class="pole-inline dy__tytul" data-dy-tytul="' + d.id + '" value="' + u.esc(d.wariant || '') + '" placeholder="wyróżnienie" aria-label="Wyróżnienie" list="dy-tytuly" autocomplete="off"></div>').join('') +
      '<datalist id="dy-tytuly"><option value="Najlepszy Zawodnik Zespołu"><option value="Najlepsza Zawodniczka Zespołu"><option value="Najlepszy Bramkarz"><option value="Najlepszy Strzelec"><option value="Fair Play"></datalist>' +
      '<form id="szybkie" class="dy__dopisz"><input type="text" name="imie" class="pole-inline"' + podp.atr() + ' placeholder="imię i nazwisko" aria-label="Imię i nazwisko" autocomplete="off">' +
      '<input type="text" name="klub" class="pole-inline" placeholder="zespół" aria-label="Zespół" autocomplete="off">' +
      '<input type="text" name="wariant" class="pole-inline" aria-label="Wyróżnienie" list="dy-tytuly" autocomplete="off" value="' + u.esc(domyslnyTytul(t)) + '">' +
      '<button type="submit" class="btn btn--glowny">+ Dopisz</button></form></div></div>' +

      '<div class="wy__prawa"><div class="wy__ramka"><div class="wy__pasek"><span>Podgląd dyplomu</span>' +
      '<button data-dy-krok="-1" aria-label="Poprzedni">←</button><button data-dy-krok="1" aria-label="Następny">→</button></div>' +
      '<div class="pk__okno">' + (w ? kartkaHTML(w) : '<div id="dy-wlasny"></div>') + '</div></div></div></div>';

    const $ = (x) => root.querySelector(x);
    const podglad = () => {
      const o = osobaPodgladu();
      root.querySelectorAll('[data-dy-osoba]').forEach((x) => x.classList.toggle('is-podglad', !dopisek && x.getAttribute('data-dy-osoba') === o.id));
      if (!w) { u.podgladKartki($('#dy-wlasny'), dyplomHTML(o, t)); return; }
      const dane = wartosci(o, t);
      root.querySelectorAll('[data-dy-pole]').forEach((x) => { x.textContent = dane[x.getAttribute('data-dy-pole')]; });
      ulozPola(root, w);
    };
    const stanListy = () => {
      const l = lista(), ile = zaznaczone(l).length, gotowe = l.filter(gotowy);
      root.querySelectorAll('[data-zazn]').forEach((x) => {
        const d = l.find((y) => y.id === x.getAttribute('data-zazn'));
        x.disabled = !d || !gotowy(d); x.checked = !x.disabled && wybrane.has(d.id);
      });
      const wsz = $('#zazn-wszystkie');
      if (wsz) { wsz.disabled = !gotowe.length; wsz.checked = gotowe.length > 0 && ile === gotowe.length; }
      $('#druk').disabled = !ile;
      $('#druk').textContent = 'Pobierz PDF' + (ile ? ' (' + ile + ')' : '');
    };
    const pokaz = (id) => { dopisek = null; podgladId = id; podglad(); };

    podepnijWzor(root, t);
    podglad();
    stanListy();

    $('#f-turniej').onchange = (e) => { wybrane = null; podgladId = ''; S().ustawAktywny(e.target.value); };
    $('#csv').onclick = eksportCSV;
    $('#druk').onclick = () => w ? pobierzNaWzorze(t) : u.pobierzWydruk(drukuj, $('#druk'));
    root.querySelectorAll('[data-dy-krok]').forEach((b) => { b.onclick = () => {
      const l = lista(), i = l.findIndex((x) => x.id === osobaPodgladu().id);
      if (l.length) pokaz(l[(i + Number(b.getAttribute('data-dy-krok')) + l.length) % l.length].id);
    }; });

    root.querySelectorAll('[data-dy-napis]').forEach((el) => { el.oninput = () => {
      t.napisyDyplomu = Object.assign({}, t.napisyDyplomu, { [el.getAttribute('data-dy-napis')]: el.value.trim() });
      s.aktualizujCicho('turnieje', t.id, { napisyDyplomu: t.napisyDyplomu });
      podglad();
    }; });
    root.querySelectorAll('[data-dy-usun]').forEach((el) => { el.onclick = (e) => { e.stopPropagation(); s.usun('dyplomy', el.getAttribute('data-dy-usun')); }; });
    const osobne = (atr, zmiana) => root.querySelectorAll('[' + atr + ']').forEach((el) => {
      const id = el.getAttribute(atr);
      el.onfocus = () => pokaz(id);
      el.oninput = () => { s.aktualizujCicho('dyplomy', id, zmiana(el.value.trim(), s.znajdz('dyplomy', id))); podglad(); };
    });
    /* zmieniona nazwa pamięta zespół z kartoteki, żeby nie dopisał się drugi raz */
    osobne('data-dy-klub', (v, d) => ({ klub: v, zrodlo: d.zrodlo || d.klub }));
    osobne('data-dy-tytul', (v) => ({ wariant: v }));
    root.querySelectorAll('[data-dy-osoba]').forEach((el) => { el.onclick = () => pokaz(el.getAttribute('data-dy-osoba')); });
    const pola = Array.from(root.querySelectorAll('[data-imie]'));
    pola.forEach((el, i) => {
      const id = el.getAttribute('data-imie');
      el.onfocus = () => pokaz(id);
      el.oninput = () => {
        const v = el.value.trim();
        if (v) wybrane.add(id); else wybrane.delete(id);
        s.aktualizujCicho('dyplomy', id, { imie: v });
        podglad(); stanListy();
      };
      el.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); (pola[i + 1] || el).focus(); } };
    });
    root.querySelectorAll('[data-zazn]').forEach((el) => { el.onchange = () => {
      const id = el.getAttribute('data-zazn');
      if (el.checked) wybrane.add(id); else wybrane.delete(id);
      stanListy();
    }; });
    const wsz = $('#zazn-wszystkie');
    if (wsz) wsz.onchange = () => { wybrane = wsz.checked ? new Set(lista().filter(gotowy).map((d) => d.id)) : new Set(); stanListy(); };

    const form = $('#szybkie'), f = form.elements;
    form.oninput = () => {
      const l = PC.zawodnicy.podpowiedzi(aktywny()).lista(f.klub.value.trim());
      if (l) f.imie.setAttribute('list', l); else f.imie.removeAttribute('list');
      dopisek = f.imie.value.trim() || f.klub.value.trim() ? { imie: f.imie.value, klub: f.klub.value.trim(), wariant: f.wariant.value } : null;
      podglad();
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      const imie = f.imie.value.trim(), klub = f.klub.value.trim();
      if (!imie || !klub) { u.toast('Podaj imię, nazwisko i zespół.', 'blad'); return; }
      const id = u.uid('dyp');
      podgladId = id; wybrane.add(id);
      s.dodaj('dyplomy', { id: id, turniejId: aktywny(), imie: imie, klub: klub, wariant: f.wariant.value, notatki: '' });
      const pole = document.querySelector('#szybkie [name=imie]');
      if (pole) { pole.focus(); podgladId = id; }
    };
  }

  /* ---------- wzór dyplomu z wgranego PDF-a ---------- */

  const POLA = { imie: 'Imię i nazwisko', klub: 'Zespół', wariant: 'Wyróżnienie', turniej: 'Turniej', data: 'Data', miejsce: 'Miejsce', podpis: 'Kto podpisuje', organizator: 'Organizator' };
  /* gdzie w polu o wysokości 1em stoją litery; różni się między krojami */
  const LINIA = { Impact: 0.9 };
  let kroje = null;
  let ustawiam = false;
  let wybranePole = 'imie';

  function wzor(t) { return t && t.wzorDyplomu ? S().znajdz('wzoryDyplomow', t.wzorDyplomu) : null; }

  function wartosci(d, t) {
    return Object.assign({}, napisy(t), { imie: d.imie || '', klub: d.klub || '', wariant: d.wariant || '' });
  }

  function wzorHTML(t) {
    const u = U(), w = wzor(t), inne = S().stan().wzoryDyplomow;
    const wgraj = '<input type="file" id="dy-plik" accept="application/pdf,.pdf" hidden>';
    if (!w) {
      return '<div class="karta"><div class="karta__naglowek"><h2>Wzór dyplomu</h2></div>' + wgraj +
        '<button class="dy__zrzut" id="dy-wgraj"><strong>Wgraj PDF dyplomu</strong><span>Panel nadrukuje na nim imię, nazwisko i zespół każdego wyróżnionego.</span></button>' +
        (inne.length ? '<div class="filtry" style="margin:12px 0 0"><select id="dy-inny"><option value="">Użyj wzoru z innego turnieju</option>' +
          inne.map((x) => '<option value="' + x.id + '">' + u.esc(x.nazwa) + '</option>').join('') + '</select></div>' : '') + '</div>';
    }
    let h = '<div class="karta"><div class="karta__naglowek"><h2>Wzór dyplomu</h2><span class="male przygaszone">' + u.esc(w.nazwa) + '</span><span class="rozpychacz"></span>' + wgraj +
      '<button class="btn btn--maly" id="dy-ustaw">' + (ustawiam ? 'Gotowe' : 'Ustaw pola') + '</button><button class="btn btn--maly" id="dy-wgraj">Zmień PDF</button>' +
      '<button class="btn btn--maly btn--cichy" id="dy-usun">Usuń</button></div>';
    const p = w.pola.find((x) => x.typ === wybranePole) || w.pola[0];
    if (ustawiam) {
      h += '<div class="dy__pola">' + Object.keys(POLA).map((k) => '<label><input type="checkbox" data-dy-wl="' + k + '"' + (w.pola.some((x) => x.typ === k) ? ' checked' : '') + '> ' + POLA[k] + '</label>').join('') + '</div>';
      if (p) {
        h += '<div class="dy__styl"><strong>' + POLA[p.typ] + '</strong>' +
          '<label>Wielkość <input type="range" min="8" max="90" data-dy-styl="roz" value="' + p.roz + '"></label>' +
          '<label>Kolor <input type="color" data-dy-styl="kolor" value="' + u.esc(p.kolor) + '"></label>' +
          '<select data-dy-styl="kroj" aria-label="Krój">' + (kroje || ['Arial']).map((k) => '<option' + (k === p.kroj ? ' selected' : '') + '>' + k + '</option>').join('') + '</select>' +
          '<label><input type="checkbox" data-dy-styl="gruby"' + (p.gruby ? ' checked' : '') + '> Pogrubienie</label>' +
          '<button class="btn btn--maly" id="dy-srodek">Wyśrodkuj</button></div>';
      }
    }
    return h + '</div>';
  }

  function kartkaHTML(w) {
    const p = w.pola.find((x) => x.typ === wybranePole) || w.pola[0];
    return '<div class="dy__kartka' + (ustawiam ? ' dy__kartka--ustaw' : '') + '" id="dy-kartka" style="aspect-ratio:' + w.szer + '/' + w.wys + '">' +
      '<img src="/api/dyplom?id=' + w.id + '" alt="Wzór dyplomu">' + w.pola.map((x) => '<span data-dy-pole="' + x.typ + '"' + (ustawiam ? ' tabindex="0"' : '') +
        (ustawiam && p === x ? ' class="is-wybrane"' : '') + '></span>').join('') + '</div>';
  }

  /* Napisy na podglądzie w tej samej skali i miejscu, w którym staną w PDF-ie. */
  function ulozPola(root, w) {
    const k = root.querySelector('#dy-kartka');
    if (!k || !k.clientWidth) return;
    const skala = k.clientWidth / w.szer;
    k.querySelectorAll('[data-dy-pole]').forEach((el) => {
      const p = w.pola.find((x) => x.typ === el.getAttribute('data-dy-pole'));
      if (!p) return;
      const styl = el.style;
      styl.fontFamily = '"' + p.kroj + '",Arial,sans-serif'; styl.fontWeight = p.gruby && p.kroj !== 'Impact' ? 700 : 400; styl.color = p.kolor;
      styl.fontSize = p.roz * skala + 'px';
      const miejsce = (p.miejsce || 2 * Math.min(p.x, w.szer - p.x) - 20) * skala, szer = el.offsetWidth;
      const roz = p.roz * (szer > miejsce && miejsce > 20 ? miejsce / szer : 1);
      styl.fontSize = roz * skala + 'px';
      styl.left = p.x * skala + 'px';
      styl.top = (p.y - roz * (LINIA[p.kroj] || 0.85)) * skala + 'px';
    });
  }

  function podepnijWzor(root, t) {
    const u = U(), s = S(), w = wzor(t), $ = (x) => root.querySelector(x);
    const plik = $('#dy-plik');
    const wgrajPlik = (f) => {
      if (!f) return;
      const r = new FileReader();
      r.onload = () => fetch('/api/dyplom/wgraj', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dane: r.result, nazwa: f.name }) })
        .then((x) => x.json()).then((d) => {
          if (!d.ok) throw new Error(d.blad);
          /* Nowa wersja tego samego projektu zachowuje ustawione pola, gdy strona ma ten sam rozmiar. */
          const pola = w && w.szer === d.szer && w.wys === d.wys ? w.pola : d.pola;
          ustawiam = true;
          s.zmien((db) => {
            db.wzoryDyplomow.push({ id: d.id, nazwa: d.nazwa, szer: d.szer, wys: d.wys, pola: pola });
            db.turnieje.find((x) => x.id === t.id).wzorDyplomu = d.id;
          });
          u.toast('Wzór wgrany. Przeciągnij napisy na swoje miejsca.');
        }).catch((e) => u.toast(e.message || 'Nie udało się wgrać pliku.', 'blad'));
      r.readAsDataURL(f);
    };
    plik.onchange = () => wgrajPlik(plik.files[0]);
    const guzik = $('#dy-wgraj');
    guzik.onclick = () => plik.click();
    guzik.ondragover = (e) => e.preventDefault();
    guzik.ondrop = (e) => { e.preventDefault(); wgrajPlik(e.dataTransfer.files[0]); };
    if ($('#dy-inny')) $('#dy-inny').onchange = (e) => { if (e.target.value) s.aktualizuj('turnieje', t.id, { wzorDyplomu: e.target.value }); };
    if (!w) return;

    const zapisz = () => s.aktualizujCicho('wzoryDyplomow', w.id, { pola: w.pola });
    ulozPola(root, w);
    if (window.ResizeObserver) new ResizeObserver(() => ulozPola(root, w)).observe($('#dy-kartka'));
    $('#dy-ustaw').onclick = () => {
      ustawiam = !ustawiam;
      if (ustawiam && !kroje) fetch('/api/dyplom').then((r) => r.json()).then((d) => { kroje = d.kroje; render(root); }).catch(() => render(root));
      else render(root);
    };
    $('#dy-usun').onclick = () => u.potwierdz('Usunąć wzór dyplomu?', 'Zniknie plik „' + w.nazwa + '” i położenie pól. Lista zawodników zostaje.', () => {
      fetch('/api/dyplom/usun', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: w.id }) }).catch(() => {});
      s.zmien((db) => { db.wzoryDyplomow = db.wzoryDyplomow.filter((x) => x.id !== w.id); db.turnieje.forEach((x) => { if (x.wzorDyplomu === w.id) x.wzorDyplomu = ''; }); });
    });
    if (!ustawiam) return;
    if (!kroje) { kroje = ['Arial']; fetch('/api/dyplom').then((r) => r.json()).then((d) => { kroje = d.kroje; render(root); }).catch(() => {}); }

    root.querySelectorAll('[data-dy-wl]').forEach((el) => { el.onchange = () => {
      const typ = el.getAttribute('data-dy-wl');
      if (el.checked) { w.pola.push({ typ: typ, x: w.szer / 2, y: Math.round(w.wys * Math.min(0.95, 0.62 + 0.05 * w.pola.length)), roz: 16, kolor: '#111111', kroj: 'Arial', gruby: false }); wybranePole = typ; }
      else w.pola = w.pola.filter((x) => x.typ !== typ);
      zapisz(); render(root);
    }; });
    const pole = () => w.pola.find((x) => x.typ === wybranePole) || w.pola[0];
    root.querySelectorAll('[data-dy-styl]').forEach((el) => { el.oninput = () => {
      const k = el.getAttribute('data-dy-styl');
      pole()[k] = k === 'roz' ? +el.value : (el.type === 'checkbox' ? el.checked : el.value);
      ulozPola(root, w); zapisz();
    }; });
    if ($('#dy-srodek')) $('#dy-srodek').onclick = () => { pole().x = w.szer / 2; ulozPola(root, w); zapisz(); };

    root.querySelectorAll('[data-dy-pole]').forEach((el) => {
      const p = w.pola.find((x) => x.typ === el.getAttribute('data-dy-pole'));
      const przesun = (dx, dy) => { p.x = Math.round(Math.max(5, Math.min(w.szer - 5, p.x + dx)) * 10) / 10; p.y = Math.round(Math.max(5, Math.min(w.wys - 5, p.y + dy)) * 10) / 10; ulozPola(root, w); };
      el.onpointerdown = (e) => {
        e.preventDefault();
        const skala = $('#dy-kartka').clientWidth / w.szer;
        let x = e.clientX, y = e.clientY;
        el.setPointerCapture(e.pointerId);
        el.onpointermove = (m) => { przesun((m.clientX - x) / skala, (m.clientY - y) / skala); x = m.clientX; y = m.clientY; };
        el.onpointerup = el.onpointercancel = () => {
          el.onpointermove = el.onpointerup = el.onpointercancel = null;
          if (Math.abs(p.x - w.szer / 2) < 6) p.x = w.szer / 2;   /* przyciąganie do osi strony */
          zapisz();
          if (wybranePole !== p.typ) { wybranePole = p.typ; render(root); } else ulozPola(root, w);
        };
      };
      el.onkeydown = (e) => {
        const r = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (!r) return;
        e.preventDefault(); przesun(r[0], r[1]); zapisz();
      };
    });
  }

  function pobierzNaWzorze(t) {
    const u = U(), w = wzor(t), d = zaznaczone(lista());
    if (!d.length) { u.toast('Zaznacz przynajmniej jeden dyplom.', 'blad'); return; }
    fetch('/api/dyplom/pdf', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: w.id, pola: w.pola, dyplomy: d.map((x) => wartosci(x, t)) }) })
      .then((r) => (r.headers.get('Content-Type') || '').indexOf('pdf') !== -1 ? r.blob() : r.json().then((x) => { throw new Error(x.blad); }))
      .then((b) => { u.pobierz('dyplomy-' + (u.klucz(t.nazwa || '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || t.dataOd) + '.pdf', b, 'application/pdf'); u.toast('Dyplomów w pliku: ' + d.length + '.'); })
      .catch((e) => u.toast(e.message || 'Serwer panelu nie odpowiada.', 'blad'));
  }

  /* ---------- bez wzoru: własny układ i okno drukowania ---------- */

  function dyplomHTML(d, t) {
    const u = U(), profil = S().stan().profil || {};
    const kolor = PC.slajdy.kolorStrony(t);
    const n = napisy(t);
    return '<div class="dyplom" style="--k:' + u.esc(kolor) + '"><div class="dyplom__ramka">' +
      (profil.logo ? '<img class="dyplom__logo" src="' + u.esc(profil.logo) + '" alt="">' : '') +
      '<div class="dyplom__nadtytul">' + u.esc(n.naglowek) + '</div>' +
      '<div class="dyplom__tytul">' + u.esc(d.wariant) + '</div>' +
      '<div class="dyplom__imie">' + u.esc(d.imie) + '</div>' +
      '<div class="dyplom__klub">' + u.esc(d.klub) + '</div>' +
      '<div class="dyplom__opis">' + u.esc(n.turniej) + '</div>' +
      '<div class="dyplom__data">' + u.esc([n.miejsce, n.data].filter(Boolean).join(', ')) + '</div>' +
      '<div class="dyplom__podpis">' + u.esc(n.podpis) + (n.organizator ? '<span>' + u.esc(n.organizator) + '</span>' : '') + '</div>' +
      '</div></div>';
  }

  function drukuj() {
    const u = U(), t = S().znajdz('turnieje', aktywny()), dyplomy = zaznaczone(lista());
    if (!dyplomy.length) { u.toast('Zaznacz przynajmniej jeden dyplom.', 'blad'); return; }
    const strony = dyplomy.map((d) => dyplomHTML(d, t)).join('');

    let kontener = document.getElementById('dyplomy-druk');
    if (!kontener) {
      kontener = document.createElement('div');
      kontener.id = 'dyplomy-druk';
      document.body.appendChild(kontener);
    }
    kontener.innerHTML = strony;
    document.body.classList.add('druk-dyplomy');

    const posprzataj = () => {
      document.body.classList.remove('druk-dyplomy');
      window.removeEventListener('afterprint', posprzataj);
    };
    window.addEventListener('afterprint', posprzataj);
    setTimeout(() => { PC.util.druk(); setTimeout(posprzataj, 1000); }, 150);
  }

  function eksportCSV() {
    const u = U(), s = S();
    const t = s.znajdz('turnieje', aktywny());
    const dyplomy = lista();
    if (!dyplomy.length) { u.toast('Nie ma czego eksportować.', 'blad'); return; }
    const wiersze = dyplomy.map((d) => [d.imie || '', d.klub, d.wariant, t.nazwa, u.fmtZakres(t.dataOd, t.dataDo)]);
    u.pobierz('dyplomy-' + t.dataOd + '.csv',
      u.csv(['Imię i nazwisko', 'Zespół', 'Tytuł', 'Turniej', 'Termin'], wiersze), 'text/csv');
    u.toast('Pobrane.');
  }

  return {
    tytul: 'Dyplomy',
    podtytul: 'Wyróżnieni zawodnicy i wydruk',
    render, zespoly, dopiszZespoly, synchronizuj: synchronizujZespoly, nowa: () => { const p = document.querySelector('#szybkie [name=imie]'); if (p) p.focus(); }
  };
})();
