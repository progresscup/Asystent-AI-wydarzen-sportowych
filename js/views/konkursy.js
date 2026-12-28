/* Widok: Konkursy i dotacje. Trzy szczeble: gmina i powiat, województwo, cała Polska.

   Serwer (konkursy.py) zbiera otwarte nabory dla obszaru z profilu, a dopasowanie.py ocenia modelem,
   czy da się z nich sfinansować to, co organizacja robi. Na liście stoją tylko ocenione jako „pasuje”,
   bez przełączników na resztę, od najbliższego terminu.

   Na górze pole na link: wklejony nabór rozkłada się na części (js/nabor.js). To samo rozłożenie jest przy każdym naborze z listy. */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.konkursy = (function () {
  const U = () => PC.util;
  const S = () => PC.store;

  const STATUSY = ['', 'obserwuję', 'złożone', 'nie dotyczy'];

  let dane = null;
  let daneAdres = '';        // dla jakiego obszaru są pobrane nabory
  let blad = '';
  let wToku = false;
  let szukaj = '';
  /* Ocena dopasowania do profilu: link -> {ocena: pasuje|do_sprawdzenia|nie_pasuje, powod}.
     Liczy ją serwer (dopasowanie.py) modelem z bloku Model AI, paczkami po 20. */
  let oceny = {};
  let dopasowuje = false;
  let bladDop = '';

  /* Adres naborów dla obszaru z profilu. Bez powiatu i gminy serwer bierze siedzibę z KRS. */
  function adres(odswiez) {
    const p = S().stan().profil || {};
    const q = { woj: p.wojewodztwo, powiat: p.powiat, gmina: p.gmina, krs: p.krs, odswiez: odswiez ? '1' : '' };
    Object.keys(q).forEach((k) => { if (!q[k]) delete q[k]; });
    return '/api/konkursy?' + new URLSearchParams(q);
  }

  function pobierz(odswiez) {
    if (wToku) return;
    wToku = true;
    blad = '';
    S().odswiez();
    const url = adres(odswiez);
    daneAdres = adres(false);
    fetch(url)
      .then((r) => r.json())
      .then((d) => {
        if (!d || !d.ok) throw new Error((d && d.blad) || 'serwer panelu nie podał naborów');
        dane = d;
      })
      .catch((e) => { blad = String(e.message || e); })
      .then(() => { wToku = false; S().odswiez(); dopasuj(); });
  }

  function statusy() { return S().stan().konkursyStatusy || {}; }

  function ustawStatus(link, status) {
    S().zmien((d) => {
      d.konkursyStatusy = d.konkursyStatusy || {};
      if (status) d.konkursyStatusy[link] = status; else delete d.konkursyStatusy[link];
    });
  }

  function profilSkrot() {
    const p = S().stan().profil || {};
    const o = (dane && dane.obszar) || {};
    return { forma: p.forma, gmina: o.gmina || p.gmina, powiat: o.powiat || p.powiat, wojewodztwo: o.wojewodztwo || p.wojewodztwo,
      miejsca: PC.widoki.profil.dorobek(p).obiektySportowe, dyscyplina: p.dyscyplina, kategorie: p.kategorie, opis: p.opis, doswiadczenie: p.doswiadczenie };
  }

  function pustyProfil() {
    const p = profilSkrot();
    return !Object.keys(p).some((k) => Array.isArray(p[k]) ? p[k].length : String(p[k] == null ? '' : p[k]).trim());
  }

  function wszystkieNabory() { return (dane && dane.pozycje) || []; }

  /* Ten sam konkurs z kilku źródeł to jeden wiersz, więc status szukamy też pod pozostałymi adresami. */
  function statusNaboru(p) {
    const st = statusy();
    return [p.link].concat(p.inne || []).map((l) => st[l]).filter(Boolean)[0] || '';
  }

  function pozycje() {
    const q = szukaj.trim().toLowerCase();
    return wszystkieNabory()
      .map((p) => Object.assign({ status: statusNaboru(p), dop: oceny[p.link] || null }, p))
      .filter((p) => p.status !== 'nie dotyczy' && ((p.dop && p.dop.ocena === 'pasuje') || p.status === 'obserwuję' || p.status === 'złożone'))
      .filter((p) => !q || (p.tytul + ' ' + (p.opis || '') + ' ' + p.kto + ' ' + p.miejsce).toLowerCase().indexOf(q) !== -1)
      .sort((a, b) => String(a.termin || '9').localeCompare(String(b.termin || '9')));
  }

  function dopasuj() {
    if (dopasowuje || !dane) return Promise.resolve();
    const lista = wszystkieNabory().filter((p) => !oceny[p.link]);
    if (!lista.length) return Promise.resolve();
    dopasowuje = true; bladDop = '';
    S().odswiez();
    return fetch('/api/dopasuj', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profil: profilSkrot(), pozycje: lista.map((p) => ({ link: p.link, tytul: p.tytul, poziom: p.poziom,
        miejsce: p.miejsce, moj: p.moj, zapowiedz: p.zapowiedz, kto: p.kto, kwota: p.kwota, opis: p.opis })) }) })
      .then((r) => r.json())
      .then((d) => {
        if (!d.ok) throw new Error(d.blad || 'model nie odpowiedział');
        Object.assign(oceny, d.oceny || {});
        dopasowuje = false;
        if (d.zostalo > 0) { S().odswiez(); return dopasuj(); }
      })
      .catch((e) => { bladDop = String(e.message || e); })
      .then(() => { dopasowuje = false; S().odswiez(); });
  }

  /* ---------- nabory z wklejonego linku ---------- */

  let otwarte = {};          /* adres -> czy rozwinięty */
  let bladLinku = '';

  /* Z dawnej tabeli własnych naborów zostają te, które mają link albo nazwę. */
  function moje() { return (S().stan().nabory || []).filter((n) => n.link || n.nazwa); }

  function dodajLink(adres) {
    let a = String(adres || '').trim();
    if (a && !/^[a-z][a-z0-9+.-]*:/i.test(a)) a = 'https://' + a;
    if (!/^https?:\/\/[^\s/]+\.\S+$/i.test(a)) { bladLinku = 'Wklej pełny adres strony z naborem.'; S().odswiez(); return; }
    bladLinku = '';
    if (!moje().some((n) => n.link === a)) S().dodaj('nabory', { id: U().uid('nab'), nazwa: '', organizator: '', termin: '', kwota: '', link: a, status: '', notatki: '' });
    otwarte[a] = true;
    if (PC.nabor.stan(a).czesci) S().odswiez(); else PC.nabor.rozloz(a);
  }

  const domena = (a) => String(a || '').replace(/^https?:\/\/(www\.)?/i, '').split('/')[0];

  function blokLinku(u) {
    const l = moje().map((r) => { const c = (r.link && PC.nabor.stan(r.link).czesci) || {}; return { r: r, c: c, nazwa: c.nazwa || r.nazwa || domena(r.link), termin: c.data || r.termin }; })
      .sort((a, b) => String(a.termin || '9').localeCompare(String(b.termin || '9')));
    return '<div class="karta"><h2 class="karta__tytul">Rozłóż nabór</h2><form class="nb-link" id="nb-link"><input type="text" inputmode="url" name="adres" class="pole-inline" placeholder="Wklej link do naboru" aria-label="Link do naboru" autocomplete="off">' +
      '<button type="submit" class="btn btn--glowny">Rozłóż</button></form>' + (bladLinku ? '<p class="profil__blad">' + u.esc(bladLinku) + '</p>' : '') +
      (l.length ? '<div class="nb-lista">' + l.map((x) => {
        const a = x.r.link, o = !!otwarte[a || x.r.id], n = a ? PC.nabor.stan(a) : {};
        return '<div class="nb-nabor"><div class="nb-glowa">' + (a ? '<button class="nb-nazwa" data-nb-otworz="' + u.esc(a) + '" aria-expanded="' + o + '">' : '<div class="nb-nazwa">') + '<strong>' + u.esc(x.nazwa) + '</strong>' +
          '<span class="konkurs-opis">' + u.esc([x.c.organizator || x.r.organizator || (a ? domena(a) : ''), x.termin ? 'do ' + u.fmtData(x.termin) : ''].filter(Boolean).join(' · ')) + '</span>' + (a ? '</button>' : '</div>') +
          (n.trwa ? u.znacznik('rozkładam', 'bursztyn') : '') + '<button class="ikonka" data-nb-usun="' + x.r.id + '" title="Usuń nabór" aria-label="Usuń nabór">✕</button></div>' +
          (a && o ? '<div class="nb-tresc">' + PC.nabor.html(a) + '</div>' : '') + '</div>';
      }).join('') + '</div>' : '') + '</div>';
  }

  /* ---------- nabory z sieci ---------- */

  const SZCZEBLE = [
    { id: 'lokalne', tytul: 'Gmina i powiat', poziomy: ['gmina', 'powiat'] },
    { id: 'wojewodzkie', tytul: 'Województwo', poziomy: ['województwo'] },
    { id: 'krajowe', tytul: 'Cała Polska', poziomy: ['krajowy'] }
  ];

  function terminHTML(u, p) {
    if (p.zapowiedz) return u.esc(p.kiedy) + '<div class="konkurs-opis">nabór zapowiedziany</div>';
    if (p.caloroczny) return 'cały rok';
    if (!p.termin) return '<span class="przygaszone">w ogłoszeniu</span>';
    const dni = Math.round((new Date(p.termin) - new Date(u.dzis())) / 864e5);
    return u.fmtData(p.termin) + '<div class="konkurs-opis">' + (dni <= 0 ? 'dziś ostatni dzień' : dni === 1 ? 'jutro' : 'za ' + dni + ' dni') + '</div>';
  }

  /* Kwota z treści ogłoszenia ma walutę. Lista ngo.pl jej nie podaje, więc bierzemy ją tylko z budżetu konkursu. */
  function kwota(p) {
    const waluta = (String(p.budzet || '').match(/PLN|EUR/) || [''])[0];
    return String((p.dop && p.dop.kwota) || (p.kwota ? p.kwota + ' ' + waluta : '')).replace(/,00(?=\s*zł)/g, '').replace('PLN', 'zł').trim()
      .replace(/(\d) (?=\d{3}|zł|tys|mln|EUR)/g, '$1\u00a0').replace(/(tys\.|mln) (?=zł|EUR)/g, '$1\u00a0');
  }

  function wierszHTML(u, p) {
    const gdzie = p.poziom === 'krajowy' || p.kto.indexOf(p.miejsce) !== -1 ? '' : p.miejsce;
    return '<tr' + (p.status === 'obserwuję' || p.status === 'złożone' ? ' class="wiersz-wybrany"' : '') + '>' +
      '<td style="white-space:nowrap">' + terminHTML(u, p) + '</td>' +
      '<td><a href="' + u.esc(p.link) + '" target="_blank" rel="noopener">' + u.esc(p.tytul) + '</a>' +
      '<div class="konkurs-opis">' + u.esc([p.kto, gdzie].filter(Boolean).join(' · ')) + '</div>' +
      (p.dop && p.dop.powod ? '<div class="konkurs-powod">' + u.esc(p.dop.powod) + '</div>' : '') +
      '<div class="pt-wypelnij"><button class="btn btn--maly" data-nb-rozloz="' + u.esc(p.link) + '" aria-expanded="' + !!otwarte[p.link] + '">' +
      (otwarte[p.link] ? 'Zwiń' : PC.nabor.stan(p.link).trwa ? 'Rozkładam…' : 'Rozłóż nabór') + '</button></div></td>' +
      '<td class="male">' + (u.esc(kwota(p)) || '<span class="przygaszone">w ogłoszeniu</span>') + '</td>' +
      '<td style="white-space:nowrap"><select data-status="' + u.esc(p.link) + '">' +
      STATUSY.map((s) => '<option value="' + s + '"' + (p.status === s ? ' selected' : '') + '>' + (s || 'nowy') + '</option>').join('') +
      '</select></td></tr>' + (otwarte[p.link] ? '<tr class="nb-wiersz"><td colspan="4">' + PC.nabor.html(p.link) + '</td></tr>' : '');
  }

  function pustySzczebel(u, s) {
    if (dopasowuje) return 'Dopasowuję nabory do profilu…';
    if (szukaj.trim()) return 'Nic nie pasuje do „' + u.esc(szukaj.trim()) + '”. <button class="btn btn--maly" data-czysc>Pokaż wszystkie</button>';
    if (s.id !== 'lokalne') return 'Dziś nie ma tu otwartego naboru, który pasuje do profilu.' + odrzuconeHTML(u, s);
    const o = dane.obszar || {};
    if (!o.powiat) return '<a class="btn btn--glowny" href="#/profil?pole=wojewodztwo">Wybierz powiat i gminę</a>';
    return 'Dziś nie ma tu otwartego naboru, który pasuje do profilu. ' + urzedyHTML(dane) + odrzuconeHTML(u, s);
  }

  /* Przy pustym szczeblu widać, co zostało sprawdzone i dlaczego odpadło. */
  function odrzuconeHTML(u, s) {
    const l = wszystkieNabory().filter((p) => s.poziomy.indexOf(p.poziom) !== -1 && (s.id !== 'lokalne' || p.moj) && oceny[p.link]);
    return !l.length ? '' : '<details class="konkurs-odpadly"><summary>Sprawdzone i odrzucone: ' + l.length + '</summary>' + l.map((p) =>
      '<div><a href="' + u.esc(p.link) + '" target="_blank" rel="noopener">' + u.esc(p.tytul) + '</a> ' + u.esc(oceny[p.link].powod) + '</div>').join('') + '</details>';
  }

  /* Które urzędy gminy i powiatu panel czyta. */
  function urzedyHTML(d) {
    const u = U();
    const link = '<a href="#/profil?pole=wojewodztwo">profilu</a>';
    const l = (d.zrodla || []).filter((z) => z.lokalne);
    if (!(d.obszar || {}).powiat) return 'Wybierz powiat i gminę w ' + link + ', żeby podłączyć ich biuletyny.';
    const jest = l.filter((z) => !z.brak), brak = l.filter((z) => z.brak);
    return (jest.length ? 'Czytane urzędy: ' + jest.map((z) => '<a href="' + u.esc(z.url) + '" target="_blank" rel="noopener">' + u.esc(z.nazwa) + '</a>').join(', ') + '. ' : '') +
      (brak.length ? 'Nie znaleziono biuletynu: ' + brak.map((z) => u.esc(z.nazwa)).join(', ') + '.' : '');
  }

  function blokZrodel(u) {
    const pr = profilSkrot();
    const ileOc = wszystkieNabory().filter((p) => oceny[p.link]).length, ileWsz = wszystkieNabory().length;
    let html = '<div class="karta"><h2 class="karta__tytul">Nabory, do których się kwalifikujecie</h2>' +
      '<p class="opis">' + u.esc([pr.forma, pr.gmina ? 'gmina ' + pr.gmina : '', pr.powiat ? 'powiat ' + pr.powiat : '',
        pr.wojewodztwo ? 'woj. ' + pr.wojewodztwo : '', pr.dyscyplina].filter(Boolean).join(' · ') || 'Profil jest pusty') +
      '. <a href="#/profil">Zmień profil</a>' +
      (dopasowuje ? ' <strong>Dopasowuję: ' + ileOc + ' z ' + ileWsz + '…</strong>' : '') + '</p>' +
      (bladDop ? '<div class="notka">' + u.znacznik('uwaga', 'czerwony') + ' Dopasowanie nie ruszyło: ' + u.esc(bladDop) + '</div>' : '') +
      '<div class="filtry">' +
      '<button class="btn btn--maly" id="k-odswiez"' + (wToku ? ' disabled' : '') + '>' + (wToku ? 'Pobieram...' : 'Odśwież') + '</button>' +
      '<input type="search" id="k-szukaj" placeholder="szukaj w tytułach" value="' + u.esc(szukaj) + '" style="margin-left:8px">' +
      '<span class="rozpychacz"></span>' +
      (dane ? '<span class="male przygaszone">pobrano ' + u.esc(dane.pobrano || '') + '</span>' : '') +
      '</div>';

    if (blad) html += '<div class="notka">' + u.znacznik('uwaga', 'czerwony') + ' ' + u.esc(blad) + ' Panel czyta nabory przez własny serwer (start.command), więc potrzebny jest internet i uruchomiony serwer.</div>';
    /* Źródła wymieniamy tylko wtedy, gdy któreś nie odpowiedziało. */
    const niedostepne = ((dane || {}).zrodla || []).filter((z) => z.blad);
    if (niedostepne.length) {
      html += '<div class="notka male">' + u.znacznik('nie odpowiada', 'czerwony') + ' ' +
        niedostepne.map((z) => '<a href="' + u.esc(z.url) + '" target="_blank" rel="noopener">' + u.esc(z.nazwa) + '</a>').join(', ') + '</div>';
    }

    if (!dane && wToku) return html + u.pusto('Pobieram nabory z gminy, powiatu, województwa i całej Polski...') + '</div>';
    if (!dane) return html + u.pusto('Kliknij „Odśwież”, żeby pobrać nabory.') + '</div>';

    const lista = pozycje();
    html += '<div class="tabela-otoczka"><table class="tabela"><thead><tr>' +
      '<th style="min-width:120px">Termin</th><th>Nabór</th><th style="min-width:150px">Dotacja</th><th style="min-width:150px">Status</th>' +
      '</tr></thead>';
    SZCZEBLE.forEach((s) => {
      const w = lista.filter((p) => s.poziomy.indexOf(p.poziom) !== -1);
      html += '<tbody data-szczebel="' + s.id + '"><tr class="konkurs-szczebel"><th colspan="4">' + s.tytul + ' <span class="przygaszone">' + w.length + '</span></th></tr>' +
        (w.length ? w.map((p) => wierszHTML(u, p)).join('') : '<tr><td colspan="4" class="male przygaszone">' + pustySzczebel(u, s) + '</td></tr>') + '</tbody>';
    });
    return html + '</table></div></div>';
  }

  function rysuj(root) {
    const u = U();
    if (pustyProfil()) {
      root.innerHTML = blokLinku(u) + '<div class="notka">' + u.znacznik('uwaga', 'czerwony') + ' Dopasowanie nie ruszyło: Uzupełnij <a href="#/profil?pole=krs">profil organizatora</a>, żeby panel wiedział, do czego dopasować nabory.</div>';
      podepnijNabory(root);
      return;
    }
    root.innerHTML = blokLinku(u) + blokZrodel(u);
    podepnijNabory(root);

    root.querySelectorAll('[data-czysc]').forEach((b) => { b.onclick = () => { szukaj = ''; rysuj(root); }; });
    const od = root.querySelector('#k-odswiez');
    if (od) od.onclick = () => pobierz(true);
    const sz = root.querySelector('#k-szukaj');
    if (sz) {
      sz.oninput = () => { szukaj = sz.value; const poz = sz.selectionStart; rysuj(root); const n = root.querySelector('#k-szukaj'); if (n) { n.focus(); n.setSelectionRange(poz, poz); } };
    }
    root.querySelectorAll('[data-status]').forEach((el) => {
      el.onchange = () => ustawStatus(el.getAttribute('data-status'), el.value);
    });
  }

  function podepnijNabory(root) {
    const u = U(), f = root.querySelector('#nb-link');
    f.onsubmit = (e) => { e.preventDefault(); dodajLink(f.elements.adres.value); };
    root.querySelectorAll('[data-nb-otworz]').forEach((b) => { b.onclick = () => {
      const a = b.getAttribute('data-nb-otworz'), n = PC.nabor.stan(a);
      otwarte[a] = !otwarte[a];
      if (otwarte[a] && !n.czesci && !n.trwa && !n.blad) PC.nabor.rozloz(a); else S().odswiez();
    }; });
    root.querySelectorAll('[data-nb-rozloz]').forEach((b) => { b.onclick = () => {
      const a = b.getAttribute('data-nb-rozloz'), n = PC.nabor.stan(a), p = wszystkieNabory().find((x) => x.link === a) || {};
      otwarte[a] = !otwarte[a];
      if (otwarte[a] && !n.czesci && !n.trwa) PC.nabor.rozloz(a, p.tytul); else S().odswiez();
    }; });
    root.querySelectorAll('[data-nb-usun]').forEach((b) => { b.onclick = () => u.potwierdz('Usunąć nabór?', 'Zniknie z Twojej listy. Zaczęte wnioski zostają w Patronatach i wnioskach.', () => S().usun('nabory', b.getAttribute('data-nb-usun')), 'Usuń'); });
    root.querySelectorAll('[data-nabor-odswiez]').forEach((b) => { const p = wszystkieNabory().find((x) => x.link === b.getAttribute('data-nabor-odswiez')); if (p) b.setAttribute('data-tytul', p.tytul); });
    PC.nabor.podepnij(root);
  }

  function render(root) {
    PC.nabor.gdyZmiana(() => { if (location.hash.indexOf('#/konkursy') === 0) S().odswiez(); });
    PC.nabor.wczytaj(moje().map((n) => n.link).concat(wszystkieNabory().map((p) => p.link)).filter(Boolean).slice(0, 60));
    if (pustyProfil()) { rysuj(root); return; }      /* bez profilu nie ma do czego dopasować, więc nic nie pobieramy */
    /* zmiana obszaru albo stron urzędu w profilu pobiera nabory od nowa */
    if (!wToku && (!dane ? !blad : daneAdres !== adres(false))) pobierz(false);
    else if (dane && !dopasowuje && !bladDop) dopasuj();
    rysuj(root);
  }

  return {
    tytul: 'Konkursy i dotacje',
    podtytul: 'Z gminy, powiatu, województwa i całej Polski, tylko pasujące do profilu',
    adres: adres,
    urzedyHTML: urzedyHTML,
    render: render
  };
})();
