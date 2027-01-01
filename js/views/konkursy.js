/* Widok: Konkursy i dotacje. Trzy szczeble: gmina i powiat, województwo, cała Polska.

   Serwer (konkursy.py) zbiera otwarte nabory dla obszaru z profilu, a dopasowanie.py ocenia modelem,
   czy da się z nich sfinansować to, co organizacja robi. Na liście stoją tylko ocenione jako „pasuje”,
   od najbliższego terminu, w dwóch zakładkach: „Trwa nabór” i „Przyszłe” (start dopiero będzie albo nabór zamknięty zwykle wraca).

   Na górze pole na link: wklejony nabór rozkłada się na części (js/nabor.js). Nabory z listy stoją w kartach
   jak patronaty i rozkładają się same. */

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
  let zakladka = 'trwa';
  /* Ocena dopasowania do profilu: link -> {ocena: pasuje|nie_pasuje, powod, kwota}.
     Liczy ją serwer (dopasowanie.py) modelem z bloku Model AI, paczkami. */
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
      .sort((a, b) => kolejnosc(a).localeCompare(kolejnosc(b)));
  }

  const startNaboru = (p) => (PC.nabor.stan(p.link).czesci || {}).start_data || p.start || '';
  const przyszly = (p) => !!(p.zapowiedz || startNaboru(p) > U().dzis());
  const kolejnosc = (p) => String((przyszly(p) && startNaboru(p)) || p.termin || '9');

  /* Rozłożony nabór ocenia się jeszcze raz (tylko raz), bo dokumenty podają warunki, których nie ma w ogłoszeniu. */
  const poZasadach = {};
  const zZasad = (p) => { const n = PC.nabor.stan(p.link); return !p.zapowiedz && !!n.czesci && !n.trwa && !(oceny[p.link] || {}).zasady && !poZasadach[p.link]; };

  function dopasuj() {
    if (dopasowuje || !dane) return Promise.resolve();
    const lista = wszystkieNabory().filter((p) => !oceny[p.link] || zZasad(p));
    if (!lista.length) return Promise.resolve();
    dopasowuje = true; bladDop = '';
    S().odswiez();
    return fetch('/api/dopasuj', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profil: profilSkrot(), pozycje: lista.map((p) => ({ link: p.link, tytul: p.tytul, poziom: p.poziom,
        miejsce: p.miejsce, moj: p.moj, zapowiedz: p.zapowiedz, kto: p.kto, kwota: p.kwota, opis: p.opis })) }) })
      .then((r) => r.json())
      .then((d) => {
        if (!d.ok) throw new Error(d.blad || 'model nie odpowiedział');
        lista.forEach((p) => { if (PC.nabor.stan(p.link).czesci) poZasadach[p.link] = true; });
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

  /* Karta pokazuje się dopiero, gdy profil organizatora ma wszystkie pola wymagane. */
  function blokLinku(u) {
    if (PC.widoki.profil.kompletnosc(S().stan().profil || {}).brak.length) return '';
    const l = moje().map((r) => { const c = (r.link && PC.nabor.stan(r.link).czesci) || {}; return { r: r, c: c, nazwa: c.nazwa || r.nazwa || domena(r.link), termin: c.data || r.termin }; })
      .sort((a, b) => String(a.termin || '9').localeCompare(String(b.termin || '9')));
    return '<div class="karta"><h2 class="karta__tytul">Rozłóż nabór</h2><form class="nb-link" id="nb-link"><input type="text" inputmode="url" name="adres" class="pole-inline" placeholder="Wklej link do naboru" aria-label="Link do naboru" autocomplete="off">' +
      '<button type="submit" class="btn btn--glowny">Rozłóż</button></form>' + (bladLinku ? '<p class="profil__blad">' + u.esc(bladLinku) + '</p>' : '') +
      (l.length ? '<div class="nb-lista">' + l.map((x) => {
        const a = x.r.link, o = !!otwarte[a || x.r.id], n = a ? PC.nabor.stan(a) : {};
        return '<div class="nb-nabor"><div class="nb-glowa">' + (a ? '<button class="nb-nazwa" data-nb-otworz="' + u.esc(a) + '" aria-expanded="' + o + '">' : '<div class="nb-nazwa">') + '<strong>' + u.esc(x.nazwa) + '</strong>' +
          '<span class="konkurs-opis">' + u.esc([x.c.organizator || x.r.organizator || (a ? domena(a) : ''), x.termin ? 'koniec naboru ' + u.fmtData(x.termin) : ''].filter(Boolean).join(' · ')) + '</span>' + (a ? '</button>' : '</div>') +
          (n.trwa ? u.znacznik('rozkładam', 'bursztyn') : '') + '<button class="ikonka" data-nb-usun="' + x.r.id + '" title="Usuń nabór" aria-label="Usuń nabór">✕</button></div>' +
          (a && o ? '<div class="nb-tresc">' + PC.nabor.html(a, { wzory: true }) + '</div>' : '') + '</div>';
      }).join('') + '</div>' : '') + '</div>';
  }

  /* ---------- nabory z sieci ---------- */

  const SZCZEBLE = [
    { id: 'lokalne', tytul: 'Gmina i powiat', poziomy: ['gmina', 'powiat'] },
    { id: 'wojewodzkie', tytul: 'Województwo', poziomy: ['województwo'] },
    { id: 'krajowe', tytul: 'Cała Polska', poziomy: ['krajowy'] }
  ];

  /* Data zawsze z nazwą: start albo koniec naboru. */
  function terminHTML(u, p) {
    const c = PC.nabor.stan(p.link).czesci || {}, koniec = p.termin || c.data, dni = (d) => Math.round((new Date(d) - new Date(u.dzis())) / 864e5);
    const blok = (nazwa, data, ile) => '<div class="nb-termin"><span>' + nazwa + '</span><strong>' + u.esc(data) + '</strong>' + (ile ? '<span>' + ile + '</span>' : '') + '</div>';
    if (p.zapowiedz) return blok('Start naboru', p.kiedy);
    if (p.caloroczny) return blok('Nabór', 'cały rok') + (p.termin ? blok('Koniec tego cyklu oceny', u.fmtData(p.termin)) : '');
    if (p.staly && !koniec) return blok('Nabór', 'bez podanego terminu');
    const od = startNaboru(p);
    const start = od && dni(od) > 0 ? blok('Start naboru', u.fmtData(od), dni(od) === 1 ? 'jutro' : 'za ' + dni(od) + ' dni') : '';
    if (!koniec) return start;
    const n = dni(koniec);
    return start + blok('Koniec naboru', u.fmtData(koniec), start ? '' : n < 0 ? 'zakończony' : n === 0 ? 'kończy się dziś' : n === 1 ? 'kończy się jutro' : u.odmiana(n, 'został ', 'zostały ', 'zostało ') + n + ' dni');
  }

  /* Kwota z treści ogłoszenia ma walutę. Lista ngo.pl jej nie podaje, więc bierzemy ją tylko z budżetu konkursu. */
  function kwota(p) {
    const waluta = (String(p.budzet || '').match(/PLN|EUR/) || [''])[0];
    return String((p.dop && p.dop.kwota) || (p.kwota ? p.kwota + ' ' + waluta : '')).replace(/,00(?=\s*zł)/g, '').replace('PLN', 'zł').trim()
      .replace(/(\d) (?=\d{3}|zł|tys|mln|EUR)/g, '$1\u00a0').replace(/(tys\.|mln) (?=zł|EUR)/g, '$1\u00a0');
  }

  function kartaHTML(u, p) {
    const gdzie = p.poziom === 'krajowy' || p.kto.indexOf(p.miejsce) !== -1 ? '' : p.miejsce, k = kwota(p), n = PC.nabor.stan(p.link);
    const status = '<select data-status="' + u.esc(p.link) + '" aria-label="Status naboru">' + STATUSY.map((s) => '<option value="' + s + '"' + (p.status === s ? ' selected' : '') + '>' + (s || 'nowy') + '</option>').join('') + '</select>';
    if (!p.zapowiedz) PC.nabor.sam(p.link, p.tytul);
    return '<div class="nb-karta' + (p.status === 'obserwuję' || p.status === 'złożone' ? ' nb-karta--moja' : '') + '"><div class="nb-gora"><div class="nb-opis"><h3>' + u.esc(p.tytul) + '</h3>' +
      '<div class="konkurs-opis">' + u.esc([p.kto, gdzie].filter(Boolean).join(' · ')) + '</div>' +
      (p.dop && p.dop.powod ? '<div class="konkurs-powod">' + u.esc(p.dop.powod) + '</div>' : '') +
      (k && !(n.czesci && n.czesci.kwota) ? '<div class="konkurs-powod">Dotacja: ' + u.esc(k) + '</div>' : '') + '</div>' + terminHTML(u, p) + '</div>' +
      (p.zapowiedz ? '<p class="nb-zapowiedz">' + u.esc(p.opis) + '</p><div class="pt-przyciski"><a class="btn" href="' + u.esc(p.link) + '" target="_blank" rel="noopener">' + (/plan-programow/.test(p.link) ? 'Plan ministerstwa' : 'Strona programu') + '</a>' + status + '</div>'
        : PC.nabor.html(p.link, { wzory: p.status === 'obserwuję', dodatek: status })) + '</div>';
  }

  function pustySzczebel(u, s) {
    if (dopasowuje) return 'Dopasowuję nabory do profilu…';
    if (szukaj.trim()) return 'Nic nie pasuje do „' + u.esc(szukaj.trim()) + '”. <button class="btn btn--maly" data-czysc>Pokaż wszystkie</button>';
    if (zakladka === 'przyszle') return 'Nie ma tu przyszłego naboru, który pasuje do profilu.';
    if (s.id !== 'lokalne') return 'Dziś nie ma tu otwartego naboru, który pasuje do profilu.';
    const o = dane.obszar || {};
    if (!o.powiat) return '<a class="btn btn--glowny" href="#/profil?pole=wojewodztwo">Wybierz powiat i gminę</a>';
    return 'Dziś nie ma tu otwartego naboru, który pasuje do profilu. ' + urzedyHTML(dane);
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
    let html = '<div class="karta"><h2 class="karta__tytul">Nabory dla Was</h2>' +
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

    const wszystkie = pozycje(), lista = wszystkie.filter((p) => przyszly(p) === (zakladka === 'przyszle'));
    html += '<div class="zakladki nb-zakladki" role="tablist">' + [['trwa', 'Trwa nabór'], ['przyszle', 'Przyszłe']].map((z) => '<button role="tab" data-nb-zak="' + z[0] + '" aria-selected="' + (zakladka === z[0]) + '" class="' + (zakladka === z[0] ? 'is-aktywna' : '') + '">' + z[1] +
      ' <span class="przygaszone">' + wszystkie.filter((p) => przyszly(p) === (z[0] === 'przyszle')).length + '</span></button>').join('') + '</div>';
    SZCZEBLE.forEach((s) => {
      const w = lista.filter((p) => s.poziomy.indexOf(p.poziom) !== -1);
      html += '<section data-szczebel="' + s.id + '"><h3 class="nb-szczebel">' + s.tytul + ' <span class="przygaszone">' + w.length + '</span></h3>' +
        (w.length ? w.map((p) => kartaHTML(u, p)).join('') : '<div class="male przygaszone">' + pustySzczebel(u, s) + '</div>') + '</section>';
    });
    return html + '</div>';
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

    root.querySelectorAll('[data-nb-zak]').forEach((b) => { b.onclick = () => { zakladka = b.getAttribute('data-nb-zak'); rysuj(root); root.querySelector('[data-nb-zak="' + zakladka + '"]').focus({ preventScroll: true }); }; });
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
    if (f) f.onsubmit = (e) => { e.preventDefault(); dodajLink(f.elements.adres.value); };
    root.querySelectorAll('[data-nb-otworz]').forEach((b) => { b.onclick = () => {
      const a = b.getAttribute('data-nb-otworz'), n = PC.nabor.stan(a);
      otwarte[a] = !otwarte[a];
      if (otwarte[a] && !n.czesci && !n.trwa && !n.blad) PC.nabor.rozloz(a); else S().odswiez();
    }; });
    root.querySelectorAll('[data-nb-usun]').forEach((b) => { b.onclick = () => u.potwierdz('Usunąć nabór?', 'Zniknie z Twojej listy. Zaczęte wnioski zostają w Patronatach i wnioskach.', () => S().usun('nabory', b.getAttribute('data-nb-usun')), 'Usuń'); });
    root.querySelectorAll('[data-nabor-odswiez]').forEach((b) => { const p = wszystkieNabory().find((x) => x.link === b.getAttribute('data-nabor-odswiez')); if (p) b.setAttribute('data-tytul', p.tytul); });
    PC.nabor.podepnij(root);
  }

  function render(root) {
    PC.siedziba.ustal();
    PC.nabor.gdyZmiana(() => { if (location.hash.indexOf('#/konkursy') === 0) S().odswiez(); });
    PC.nabor.wczytaj(moje().map((n) => n.link).concat(wszystkieNabory().map((p) => p.link)).filter(Boolean).slice(0, 80));
    if (pustyProfil()) { rysuj(root); return; }      /* bez profilu nie ma do czego dopasować, więc nic nie pobieramy */
    /* zmiana obszaru albo stron urzędu w profilu pobiera nabory od nowa */
    if (!wToku && (!dane ? !blad : daneAdres !== adres(false))) pobierz(false);
    else if (dane && !dopasowuje && !bladDop) dopasuj();
    rysuj(root);
  }

  return {
    tytul: 'Konkursy i dotacje',
    podtytul: 'Z gminy, powiatu, województwa, ministerstw i fundacji',
    adres: adres,
    /* pasujące nabory, jeśli zakładka już je wczytała; czyta je bohater */
    lista: () => pozycje().map((p) => ({ tytul: p.tytul, kto: p.kto, start: startNaboru(p), termin: p.termin, kwota: (p.dop && p.dop.kwota) || p.kwota, status: p.status })),
    urzedyHTML: urzedyHTML,
    render: render
  };
})();
