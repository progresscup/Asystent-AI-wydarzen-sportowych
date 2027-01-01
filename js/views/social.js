/* Widok: Social media - kalendarz komunikacji turnieju.

   Szablony trzymają rejestr marki: hook w pierwszej linii, klaster emoji po hooku,
   konkretna data i rocznik. Cen wpisowego w postach nie ma i być nie może. */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.social = (function () {
  const U = () => PC.util;
  const S = () => PC.store;

  /* ---------- podstawianie danych ---------- */

  function braki(opis) {
    return '[uzupełnij: ' + opis + ']';
  }

  function partnerzyTekst(turniej, typ, glowny) {
    const lista = PC.widoki.partnerzy.wszyscy((turniej || {}).id).filter((p) => {
      if (typ && p.typ !== typ) return false;
      const jestGlowny = /główn/i.test(p.zakres || '');
      if (glowny === true && !jestGlowny) return false;
      if (glowny === false && jestGlowny) return false;
      return true;
    });
    return lista.length ? lista.map((p) => p.nazwa).join('\n') : '';
  }

  function wypelnij(tresc, turniej) {
    const u = U(), s = S();
    const ust = s.stan().ustawienia;
    let zesp = turniej ? s.zespolyTurnieju(turniej.id).filter((z) => z.status !== 'Rezygnacja') : [];
    if (turniej && !zesp.length) {   /* brak kartoteki: drużyny z terminarza */
      zesp = PC.uklad.druzyny(s.stan().mecze.filter((m) => m.turniejId === turniej.id)).sort((a, b) => a.localeCompare(b, 'pl')).map((n) => ({ klub: n }));
    }

    const dostepnosc = turniej
      ? (turniej.statusZapisow === 'Brak wolnych miejsc' ? 'brak wolnych miejsc' : 'wolne miejsca')
      : braki('dostępność');

    const skrot = (s.stan().profil || {}).skrot || (turniej && turniej.nazwa) || braki('nazwa turnieju');
    const nr = turniej ? String(turniej.edycjaNr || '').replace(/\.$/, '').trim() : '';

    const nazwyP = (typ) => partnerzyTekst(turniej, typ), wolne = turniej && +turniej.limit ? +turniej.limit - zesp.length : 0;
    const glowny = partnerzyTekst(turniej, 'Sponsor główny') || partnerzyTekst(turniej, 'Sponsor', true);
    const wsparcie = [['Patronat Honorowy', nazwyP('Patronat')], ['Główny Partner', glowny], ['Partnerzy', [partnerzyTekst(turniej, 'Sponsor', false), nazwyP('Partner')].filter(Boolean).join('\n')]]
      .filter((x) => x[1]).map((x) => x[0] + '\n' + x[1]).join('\n\n');

    const wartosci = {
      wsparcie: wsparcie || braki('partnerzy'),
      zespoly: zesp.length ? zesp.length + ' ' + u.odmiana(zesp.length, 'zespół', 'zespoły', 'zespołów') : braki('zespoły'),
      wolneMiejsca: wolne > 0 ? String(wolne) : braki('wolne miejsca'),
      edycji: nr ? nr + ' edycji ' + skrot : 'turnieju ' + skrot,
      edycja: nr ? nr + '. edycją ' + skrot : 'turniejem ' + skrot,
      rocznik: (turniej && turniej.rocznik) || braki('rocznik'),
      zakres: turniej ? u.fmtZakres(turniej.dataOd, turniej.dataDo) : braki('termin'),
      data: turniej ? u.fmtDataDluga(turniej.dataOd) : braki('data'),
      miejsce: (turniej && turniej.miejsce) || braki('miejsce'),
      format: (turniej && turniej.format) || braki('format gry'),
      kategoria: turniej ? turniej.kategoria : '',
      dostepnosc: dostepnosc,
      liczbaZespolow: zesp.length ? String(zesp.length) : braki('liczba zespołów'),
      link: (turniej && turniej.linkRejestracji) || ust.linkZapisow || braki('link do zapisów'),
      email: ust.email || (s.stan().profil || {}).email || braki('e-mail'),
      telefon: ust.telefon || (s.stan().profil || {}).telefon || braki('telefon'),
      nazwa: skrot,
      organizator: (s.stan().profil || {}).nazwa || braki('organizator'),
      listaZespolow: zesp.map((z) => z.klub).filter(Boolean).join('\n') || braki('lista drużyn'),
      zwyciezca: (turniej && PC.widoki.wyniki.mistrz(turniej)) || braki('zwycięzca'),
      podziekowanie: braki('komu dziękujesz'),
      patronaty: partnerzyTekst(turniej, 'Patronat') || braki('patronaty honorowe'),
      glownyPartner: glowny || braki('główny partner'),
      partnerzy: partnerzyTekst(turniej, 'Sponsor', false) || braki('oficjalni partnerzy')
    };

    return String(tresc || '').replace(/\{\{(\w+)\}\}/g, (cale, klucz) =>
      wartosci[klucz] !== undefined ? wartosci[klucz] : cale);
  }

  /* ---------- widok ---------- */

  function render(root) {
    rysujKalendarz(root);
  }

  /* ---------- kalendarz komunikacji: przed turniejem, dni turnieju, tydzień po ---------- */

  const FAZY = [
    { k: 'przed', nazwa: 'Przed turniejem' },
    { k: 'turniej', nazwa: 'Dni turnieju' },
    { k: 'po', nazwa: 'Tydzień po turnieju' }
  ];
  let fazaWybrana = '';

  /* Pełne tygodnie, od poniedziałku do niedzieli, w których mieści się wybrany okres. */
  function dniKalendarza(t, faza, pozycje) {
    const u = U(), koniec = t.dataDo || t.dataOd;
    const okres = { przed: [u.przesun(t.dataOd, -7), u.przesun(t.dataOd, -1)], turniej: [t.dataOd, koniec], po: [u.przesun(koniec, 1), u.przesun(koniec, 7)] }[faza];
    const daty = okres.concat(pozycje.map((p) => p.data)).sort();
    const dzien = (iso) => (u.dataObj(iso).getDay() + 6) % 7;
    const ost = u.przesun(daty[daty.length - 1], 6 - dzien(daty[daty.length - 1])), dni = [];
    for (let d = u.przesun(daty[0], -dzien(daty[0])); d <= ost; d = u.przesun(d, 1)) dni.push(d);
    return dni;
  }

  function wpisHTML(p, t, dzis) {
    const u = U(), fbs = PC.facebook.stan(p, p.data, podstaw(PC.komunikacja.tekst(p, 'Facebook'), t));
    return '<div class="kmk__wpis kmk__wpis--' + String(p.kanal || 'inny').toLowerCase().replace(/[^a-z]/g, '') +
      (p.zrobione ? ' is-ok' : (p.data < dzis ? ' is-zalegly' : '')) + '" draggable="true" data-km-wpis="' + p.id + '">' +
      '<input type="checkbox" class="zadanie-check" data-km="' + p.id + '"' + (p.zrobione ? ' checked' : '') + ' aria-label="' + u.esc(p.tytul) + '">' +
      '<button data-km-otworz="' + p.id + '"><span><b>' + u.esc(p.godz || '') + '</b> ' + u.esc(PC.komunikacja.nazwyKanalow(p)) + (p.kto ? ' · ' + u.esc(p.kto) : '') + (fbs ? ' <em class="kmk__fb kmk__fb--' + fbs + '">' + { zaplanowany: 'czeka na FB', zmieniony: 'zaktualizuj na FB', opublikowany: 'na FB' }[fbs] + '</em>' : '') + '</span>' + u.esc(podstaw(p.tytul, t)) + '</button></div>';
  }

  function rysujKalendarz(cel) {
    const u = U(), s = S();
    const t = s.aktywnyTurniej();
    if (!t) { cel.innerHTML = u.bezTurnieju(); return; }
    if (!t.dataOd) { cel.innerHTML = '<div class="karta">' + u.pusto('Ten turniej nie ma jeszcze daty. Plan ułoży się sam, gdy ją wpiszesz.', '<a class="btn btn--glowny" href="#/turnieje">Wpisz datę</a>') + '</div>'; return; }
    if (t.planKomunikacji !== PC.komunikacja.WERSJA) { PC.komunikacja.zaloz(t); return; }   /* zapis sam odświeży widok */

    const dzis = u.iso(u.dzis()), q = adres(), dataNowego = q.get('dzien');
    if (q.get('plakat')) { PC.plakat.ekran(cel, t); return; }
    if (q.get('post') || dataNowego) { rysujPost(cel, t, q.get('post') || '', /^\d{4}-\d\d-\d\d$/.test(dataNowego) ? dataNowego : t.dataOd); return; }
    const wszystko = PC.komunikacja.lista(t);
    const faza = fazaWybrana || PC.komunikacja.faza(dzis, t);
    const dni = dniKalendarza(t, faza, wszystko.filter((p) => p.faza === faza));
    const koniec = t.dataDo || t.dataOd;

    let html = '<div class="km__fazy">' + FAZY.map((f) => {
      const l = wszystko.filter((p) => p.faza === f.k), ok = l.filter((p) => p.zrobione).length;
      const zalegle = l.filter((p) => !p.zrobione && p.data < dzis).length;
      return '<button data-faza="' + f.k + '" aria-pressed="' + (faza === f.k) + '"><strong>' + f.nazwa + '</strong>' +
        '<span>' + (l.length ? u.fmtZakres(l[0].data, l[l.length - 1].data) : '') + '</span>' +
        '<span>' + ok + ' z ' + l.length + (zalegle ? ' · <em>' + zalegle + ' po terminie</em>' : '') + '</span>' +
        '<i style="width:' + (l.length ? Math.round(100 * ok / l.length) : 0) + '%"></i></button>';
    }).join('') + '</div>';

    html += '<div class="filtry"><button class="btn btn--glowny" id="km-dodaj">+ Dodaj</button><a class="btn" href="#/social?plakat=1">Plakat na zapisy</a>' +
      '<label class="male">Adres z wynikami <input id="km-wyniki" type="text" placeholder="https://" value="' + u.esc(t.linkWynikow || '') + '"></label>' +
      '<label class="male">Informator <input id="km-informator" type="text" placeholder="https://" value="' + u.esc(t.linkInformatora || '') + '"></label>' +
      '<span class="rozpychacz"></span><button class="btn" id="km-druk">Drukuj</button>' + PC.util.guzikPDF('km-druk', '') + '</div>';

    const wDniach = wszystko.filter((p) => p.data >= dni[0] && p.data <= dni[dni.length - 1]);
    html += '<div class="kmk">' + dni.slice(0, 7).map((d) => '<div class="kmk__nag">' + u.esc(dzienTygodnia(d)) + '</div>').join('') +
      dni.map((d) => {
        const poz = wDniach.filter((p) => p.data === d);
        return '<div class="kmk__dzien' + (poz.length ? '' : ' is-pusty') + (d >= t.dataOd && d <= koniec ? ' is-turniej' : '') + (d === dzis ? ' is-dzis' : '') + '" data-km-dzien="' + d + '">' +
          '<div class="kmk__data"><strong>' + u.esc(dzienIMiesiac(d)) + '</strong><span>' + u.esc(dzienTygodnia(d)) + '</span></div>' +
          poz.map((p) => wpisHTML(p, t, dzis)).join('') + '</div>';
      }).join('') + '</div>';

    /* same treści, tylko na wydruku */
    html += '<div class="kmk-druk">' + wDniach.filter((p) => p.tresc || przygotowanie(p).length).map((p) => '<div><h3>' + u.esc(u.fmtData(p.data) + ' ' + (p.godz || '') + ' · ' + PC.komunikacja.nazwyKanalow(p) + ' · ' + podstaw(p.tytul, t)) + '</h3>' +
      przygotowanie(p).map((x) => '<div>' + x[0] + ': ' + u.esc(x[1]) + '</div>').join('') +
      '<p>' + u.esc(podstaw(p.tresc, t)) + '</p></div>').join('') + '</div>';

    cel.innerHTML = html;
    PC.facebook.sprawdzWyslane(wszystko);

    cel.querySelectorAll('[data-faza]').forEach((b) => { b.onclick = () => { fazaWybrana = b.getAttribute('data-faza'); rysujKalendarz(cel); }; });
    const nowy = (d) => { delete ai.nowy; location.hash = '#/social?dzien=' + d; };
    cel.querySelector('#km-dodaj').onclick = () => { const d = faza === 'po' ? u.przesun(koniec, 1) : faza === 'turniej' ? t.dataOd : u.przesun(t.dataOd, -7); nowy(d < dzis && dzis < t.dataOd ? dzis : d); };
    cel.querySelector('#km-druk').onclick = () => PC.util.druk();
    [['#km-wyniki', 'linkWynikow'], ['#km-informator', 'linkInformatora']].forEach((x) => {
      cel.querySelector(x[0]).onchange = (e) => { const w = {}; w[x[1]] = e.target.value.trim(); s.aktualizuj('turnieje', t.id, w); };
    });
    const poz = (id) => s.znajdz('komunikacja', id);
    cel.querySelectorAll('[data-km]').forEach((el) => { el.onchange = () => s.aktualizuj('komunikacja', el.getAttribute('data-km'), { zrobione: el.checked }); });
    cel.querySelectorAll('[data-km-otworz]').forEach((el) => { el.onclick = () => { location.hash = '#/social?post=' + el.getAttribute('data-km-otworz'); }; });

    let niesiony = '';
    cel.querySelectorAll('[data-km-wpis]').forEach((el) => {
      el.ondragstart = (e) => { niesiony = el.getAttribute('data-km-wpis'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', niesiony); el.classList.add('is-ciagniete'); };
      el.ondragend = () => { niesiony = ''; el.classList.remove('is-ciagniete'); };
    });
    cel.querySelectorAll('[data-km-dzien]').forEach((el) => {
      const d = el.getAttribute('data-km-dzien');
      el.onclick = (e) => { if (!e.target.closest('[data-km-wpis]')) nowy(d); };
      el.ondragover = (e) => { if (niesiony) { e.preventDefault(); el.classList.add('is-nad'); } };
      el.ondragleave = (e) => { if (!el.contains(e.relatedTarget)) el.classList.remove('is-nad'); };
      el.ondrop = (e) => {
        e.preventDefault(); el.classList.remove('is-nad');
        const p = poz(niesiony);
        if (p && PC.komunikacja.data(p, t) !== d) s.aktualizuj('komunikacja', p.id, PC.komunikacja.odstep(d, t));
      };
    });
  }

  function dzienTygodnia(iso) {
    return new Intl.DateTimeFormat(document.documentElement.lang || 'pl', { weekday: 'long' }).format(U().dataObj(iso));
  }

  function dzienIMiesiac(iso) {
    return new Intl.DateTimeFormat(document.documentElement.lang || 'pl', { day: 'numeric', month: 'short' }).format(U().dataObj(iso));
  }

  /* ---------- ekran posta ----------
     Post pisze się od razu w podglądzie. Dane turnieju stoją w nim jako zmienne, więc po zmianie turnieju zmieniają się same.
     Wszystko zapisuje się w trakcie; nowa pozycja powstaje przy pierwszej treści albo pierwszym zdjęciu. */
  const adres = () => new URLSearchParams(location.hash.split('?')[1] || '');
  const doKalendarza = () => { location.hash = '#/social'; };
  let ai = {};              /* {id: {polecenie, trwa, przed}} */

  const pole = (z, t) => { const w0 = zLukami('{{' + z + '}}', t), brak = w0.indexOf('[uzupełnij') > -1, w = brak ? OPISY[z] || z : w0; return '<span class="sc__pole' + (brak ? ' is-brak' : '') + '" data-pole="' + z + '" data-wartosc="' + U().esc(w) + '">' + U().esc(w) + '</span>'; };
  const doPisania = (tekst, t) => String(tekst || '').split(/\{\{(\w+)\}\}/).map((x, i) => i % 2 ? pole(x, t) : U().esc(x)).join('');

  /* Nazwa w kalendarzu: pierwsze zdanie posta bez emoji. */
  function nazwaZ(tresc, t) {
    const w = (podstaw(tresc, t).split('\n').map((x) => x.replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u200d\ufe0f\u20e3\u203c\u2049]/gu, '').replace(/\s+/g, ' ').trim()).find(Boolean) || '').replace(/[.:,\s]+$/, '');
    return w.length > 60 ? w.slice(0, 60).replace(/\s+\S*$/, '') + '…' : w;
  }

  /* Gotowe posty na wybrany czas, tylko te, w których niczego nie brakuje. */
  function gotowe(t, dzien) {
    const f = PC.komunikacja.faza(dzien, t), ile = [];
    ({ przed: ['zapisy', 'partner', 'rozklad'], turniej: ['wyniki', 'partner', 'rozklad'], po: ['wyniki', 'partner'] })[f].forEach((r) => {
      const x = PC.komunikacja.wzor(r, f)[1];
      if (pelny(x, t) && ile.length < 3 && ile.indexOf(x) < 0) ile.push(x);
    });
    return ile;
  }

  const OPISY = { nazwa: 'Nazwa turnieju', edycji: 'Numer edycji', rocznik: 'Rocznik', zakres: 'Termin', miejsce: 'Miejsce', format: 'Format gry', liczbaZespolow: 'Liczba zespołów', listaZespolow: 'Lista drużyn', wyniki: 'Wyniki live',
    informator: 'Informator', link: 'Link do zapisów', zwyciezca: 'Zwycięzca', glownyPartner: 'Główny partner', partnerzy: 'Partnerzy', patronaty: 'Patronaty', telefon: 'Telefon', email: 'E-mail', dostepnosc: 'Wolne miejsca' };
  const EMOJI = '⚽️ 🏆 🥇 🥈 🥉 🥅 ‼️ ⁉️ 🔥 💪 👊 👏 🙌 🤝 ❤️ 🧡 🎉 🥳 🤩 👑 🦅 🚀 📅 📍 ⏰ 📲 📧 📸 🎤 🎥 📢 ➡️ ✅ 🟢 👀 ☀️'.split(' ');
  let podgladKanal = '', podgladUrzadzenie = 'komputer', edytowany = '';

  /* Post tak, jak zobaczy go odbiorca wybranego kanału. */
  function podgladHTML(p, t, kanal) {
    const u = U(), e = u.esc, prof = S().stan().profil || {}, znak = prof.skrot || prof.nazwa || t.nazwa || '', zd = p.zdjecia || [], tekst = podstaw(PC.komunikacja.tekst(p, kanal), t);
    const kolko = '<span class="po__znak">' + (prof.logo ? '<img src="' + e(prof.logo) + '" alt="">' : e((znak.trim()[0] || '?').toUpperCase())) + '</span>';
    const kiedy = dzienIMiesiac(PC.komunikacja.data(p, t)) + (p.godz ? ' o ' + p.godz : '');
    const kto = '<strong>' + e(znak) + '</strong>';
    const obraz = '<div class="pm__brak"><svg viewBox="0 0 64 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"><rect x="2" y="2" width="60" height="44" rx="5"/><circle cx="19" cy="17" r="5"/><path d="m4 42 18-15 10 9 12-14 18 18"/></svg></div>';
    const zdjecia = zd.length ? '<div class="pm__zdjecia pm__zdjecia--' + Math.min(zd.length, 4) + '">' + zd.slice(0, 4).map((x, i) => '<figure><img src="' + e(x) + '" alt="">' + (i === 3 && zd.length > 4 ? '<b>+' + (zd.length - 4) + '</b>' : '') + '</figure>').join('') + '</div>' : '';
    const linie = tekst ? '<div class="pm__tekst">' + e(tekst) + '</div>' : '<div class="pm__pusty"><i></i><i></i></div>';
    const rodzaj = PC.komunikacja.rodzaj(p, kanal), film = rodzaj === 'Rolka' || rodzaj === 'Film' && kanal === 'TikTok';
    if (rodzaj === 'Relacja' || film) return '<div class="pm pm--relacja' + (film ? ' pm--film' : '') + '">' + (zd[0] ? '<img class="pm__tlo" src="' + e(zd[0]) + '" alt="">' : '') + (film ? '<span class="pm__graj"></span>' : '') + '<header>' + kolko + '<div>' + kto + '</div></header>' + (tekst ? '<p>' + e(tekst) + '</p>' : '') + '</div>';
    if (kanal === 'Instagram' || kanal === 'TikTok') return '<div class="pm"><header>' + kolko + '<div>' + kto + '</div></header>' + (zd.length ? '<div class="pm__kwadrat"><img src="' + e(zd[0]) + '" alt="">' + (zd.length > 1 ? '<b>1/' + zd.length + '</b>' : '') + '</div>' : obraz) +
      '<div class="pm__ig"><span>♡</span><span>◯</span><span>➤</span></div>' + (tekst ? '<div class="pm__tekst"><strong>' + e(znak) + '</strong> ' + e(tekst) + '</div>' : linie) + '<small class="pm__data">' + e(kiedy) + '</small></div>';
    if (kanal === 'E-mail') return '<div class="pm"><header>' + kolko + '<div>' + kto + '<small>' + e(kiedy) + '</small></div></header>' + linie + zdjecia + '</div>';
    return '<div class="pm"><header>' + kolko + '<div>' + kto + '<small>' + e(kiedy) + '</small></div></header>' + linie + (zdjecia || (tekst ? '' : obraz)) + (kanal === 'Strona' ? '' : '<footer><span>Lubię to!</span><span>Komentarz</span><span>Udostępnij</span></footer>') + '</div>';
  }

  /* Okienka jak przy tworzeniu posta w Meta Business Suite, ułożone jak wniosek: po lewej spis, obok podgląd. */
  function rysujPost(root, t, id, dzien, szkic) {
    const u = U(), s = S(), K = PC.komunikacja, e = u.esc;
    const jest = id && s.znajdz('komunikacja', id);
    if (id && (!jest || jest.turniejId !== t.id)) { doKalendarza(); return; }
    const p = jest || szkic || Object.assign({ turniejId: t.id, zrobione: false, tytul: '', tresc: '', godz: '18:00', kanaly: ['Facebook'], kanal: 'Facebook' }, K.odstep(dzien, t));
    const klucz = id || 'nowy', a = ai[klucz] || {}, zdjecia = p.zdjecia || [];
    if (!p.osobno || K.kanaly(p).indexOf(edytowany) < 0) edytowany = p.osobno ? K.kanaly(p)[0] || '' : '';
    const wzory = !p.tresc && !p.tytul && !zdjecia.length ? gotowe(t, K.data(p, t)) : [];
    const dane = ZMIENNE.filter((x) => podstaw('{{' + x + '}}', t));

    /* zapis bez przerysowania; nowa pozycja trafia wtedy do kalendarza */
    const zapisz = (d) => {
      Object.assign(p, d);
      if (!p.id) {
        p.id = u.uid('kom'); s.stan().komunikacja.push(p);
        if (ai.nowy) { ai[p.id] = ai.nowy; delete ai.nowy; }
        history.replaceState(null, '', '#/social?post=' + p.id);
      }
      s.aktualizujCicho('komunikacja', p.id, d);
    };
    const odNowa = () => { if (root.isConnected && location.hash.indexOf('#/social?') === 0) { const y = window.scrollY; rysujPost(root, t, p.id || '', dzien, p); window.scrollTo(0, y); } };
    const nazwa = () => p.nazwaZTresci || !p.tytul ? { tytul: nazwaZ(p.tresc, t) || 'Post ze zdjęciami', nazwaZTresci: true } : {};
    /* tekst edytowanego kanału; pierwszy kanał jest zarazem tekstem głównym */
    const wpisz = (tekst) => {
      const d = { wzor: '' };
      if (p.osobno && edytowany) d.teksty = Object.assign({}, p.teksty, { [edytowany]: tekst });
      if (!p.osobno || edytowany === K.kanaly(p)[0]) d.tresc = p.tresc = tekst;
      zapisz(Object.assign(d, nazwa()));
    };
    const teraz = () => p.osobno ? K.tekst(p, edytowany) : p.tresc || '';

    const sekcje = () => [
      { id: 'gdzie', tytul: 'Kanał i rodzaj publikacji', jest: K.kanaly(p).length ? 1 : 0, z: 1, html: () =>
        '<div class="po__kanaly">' + K.KANALY.map((k) => { const on = K.kanaly(p).indexOf(k) > -1, r = K.RODZAJE[k];
          return '<div class="po__kanal po__kanal--' + k.toLowerCase().replace(/[^a-z]/g, '') + '"><label><input type="checkbox" data-po-kanal="' + k + '"' + (on ? ' checked' : '') + '><i aria-hidden="true">' + ({ Facebook: 'f', Instagram: '◎', TikTok: '♪', LinkedIn: 'in', Strona: '⌂', 'E-mail': '@' }[k] || k[0]) + '</i><span>' + k + '</span></label>' +
            (on && r.length > 1 ? '<select data-po-rodzaj="' + k + '" aria-label="Rodzaj publikacji: ' + k + '">' + r.map((x) => '<option' + (x === K.rodzaj(p, k) ? ' selected' : '') + '>' + x + '</option>').join('') + '</select>' : '') + '</div>'; }).join('') + '</div>' },
      { id: 'tekst', tytul: 'Tekst', jest: podstaw(p.tresc, t) ? 1 : 0, z: 1, html: () =>
        (K.kanaly(p).length > 1 ? '<label class="po__przelacznik"><input type="checkbox" id="po-osobno"' + (p.osobno ? ' checked' : '') + '><i></i>Osobny tekst dla każdego kanału</label>' : '') +
        (p.osobno && K.kanaly(p).length > 1 ? '<div class="po__zakladki" role="tablist">' + K.kanaly(p).map((k) => '<button role="tab" aria-selected="' + (k === edytowany) + '" data-po-tekst="' + k + '">' + k + '</button>').join('') + '</div>' : '') +
        '<div class="po__edytor" data-bez-tlumaczenia><div class="sc__pisz" id="po-tresc" contenteditable="' + (a.trwa ? 'false' : 'plaintext-only') + '" role="textbox" aria-multiline="true" aria-label="Tekst posta" data-placeholder="Napisz post albo sam temat…">' + doPisania(teraz(), t) + '</div>' +
        '<div class="po__pasek"><button type="button" class="btn po__ai" id="po-pisz"' + (a.trwa ? ' disabled' : '') + '>' + (a.trwa ? 'Piszę…' : 'Napisz z AI') + '</button>' + (a.przed && !a.trwa ? '<button type="button" class="btn btn--cichy po__ai" id="po-cofnij">Cofnij</button>' : '') + '<span class="rozpychacz"></span>' +
        '<button type="button" id="po-hasz" title="Dodaj hasztag" aria-label="Dodaj hasztag">#</button><button type="button" id="po-emoji" title="Emoji" aria-label="Emoji" aria-expanded="false">☺</button></div>' +
        '<div class="po__emoji" id="po-emojis" hidden>' + EMOJI.map((x) => '<button type="button" data-po-emoji="' + x + '">' + x + '</button>').join('') + '</div></div>' +
        (wzory.length ? '<div id="po-wzory">' + wzory.map((x, i) => '<button class="po__wzor" data-po-wzor="' + i + '" data-bez-tlumaczenia>' + e(podstaw(x, t)) + '</button>').join('') + '</div>' : '') },
      { id: 'media', tytul: 'Zdjęcia i film', jest: (p.zdjecia || []).length || p.material ? 1 : 0, z: 1, html: () =>
        '<div class="po__media" id="po-media">' + zdjecia.map((z, i) => '<figure draggable="true" data-po-foto="' + i + '"><img src="' + e(z) + '" alt="" draggable="false"><button class="ikonka" data-po-zdjecie="' + i + '" title="Usuń zdjęcie" aria-label="Usuń zdjęcie">✕</button></figure>').join('') +
        '<button class="po__dodaj" id="po-dodaj"><b>+</b>Dodaj zdjęcia</button></div>' +
        '<label class="po__pole">Link do filmu<input type="text" id="po-film" value="' + e(p.material || '') + '" placeholder="https://"></label>' +
        (przygotowanie(p).filter((x) => x[1] !== p.material).length ? '<dl class="kmk-przyg">' + przygotowanie(p).filter((x) => x[1] !== p.material).map((x) => '<dt>' + x[0] + '</dt><dd>' + e(x[1]) + '</dd>').join('') + '</dl>' : '') },
      { id: 'termin', tytul: 'Zaplanuj', jest: p.godz ? 1 : 0, z: 1, html: () =>
        '<div class="po__termin"><label class="po__pole">Data<input type="date" id="po-data" value="' + e(K.data(p, t)) + '"></label><label class="po__pole">Godzina<input type="time" id="po-godz" value="' + e(p.godz || '') + '"></label></div>' +
        '<label class="po__pole">Nazwa w kalendarzu<input type="text" id="po-tytul" value="' + e(podstaw(p.nazwaZTresci ? '' : p.tytul, t)) + '" placeholder="' + e(nazwaZ(p.tresc, t)) + '"></label>' },
      { id: 'podglad', tytul: 'Podgląd', bezSpisu: true, html: () =>
        '<div class="pm__opcje"><select id="po-pk" aria-label="Kanał podglądu"></select><div class="pm__ekran" role="group" aria-label="Urządzenie">' + [['komputer', 'Komputer'], ['telefon', 'Telefon']].map((x) => '<button data-po-ekran="' + x[0] + '" aria-pressed="' + (podgladUrzadzenie === x[0]) + '">' + x[1] + '</button>').join('') + '</div></div>' +
        '<div id="po-podglad" data-bez-tlumaczenia></div>' }
    ];

    PC.wniosek.rysuj(root, { powrot: { adres: '#/social', nazwa: 'Social media' }, tytul: () => p.id ? 'Post: ' + podstaw(p.tytul, t) : 'Utwórz post', obok: 'podglad', sekcje: sekcje });
    const stopka = document.createElement('div');
    stopka.className = 'po__stopka';
    stopka.innerHTML = '<label class="po__przelacznik"><input type="checkbox" id="po-zrobione"' + (p.zrobione ? ' checked' : '') + '><i></i>Opublikowane</label><span class="rozpychacz"></span>' +
      (p.id ? '<button class="btn btn--cichy btn--gro" id="po-usun">Usuń</button>' : '') + (zdjecia.length ? '<button class="btn" id="po-pobierz">Pobierz zdjęcia</button>' : '') + '<button class="btn" id="po-kopiuj">Kopiuj tekst</button><div id="po-fb"></div><button class="btn btn--glowny" id="po-gotowe">Zapisz</button>';
    root.appendChild(stopka);

    const $ = (x) => root.querySelector(x), tresc = $('#po-tresc');
    const podglad = () => {
      const l = K.kanaly(p).length ? K.kanaly(p) : ['Facebook'];
      if (l.indexOf(podgladKanal) < 0) podgladKanal = l[0];
      $('#po-pk').innerHTML = l.map((k) => '<option' + (k === podgladKanal ? ' selected' : '') + '>' + k + '</option>').join('');
      $('#po-podglad').className = 'pm__rama pm__rama--' + podgladUrzadzenie;
      $('#po-podglad').innerHTML = podgladHTML(p, t, podgladKanal);
      PC.wniosek.odswiez(root);
    };
    const facebook = () => {
      const cel = $('#po-fb'), tekst = podstaw(K.tekst(p, 'Facebook'), t), ma = p.id && K.kanaly(p).indexOf('Facebook') > -1 && K.rodzaj(p, 'Facebook') === 'Post' && (tekst || (p.zdjecia || []).length);
      if (ma) PC.facebook.pasek(cel, p, K.data(p, t), tekst, odNowa); else cel.innerHTML = '';
    };
    podglad(); facebook();
    $('#po-pk').onchange = (x) => { podgladKanal = x.target.value; podglad(); };
    root.querySelectorAll('[data-po-ekran]').forEach((b) => { b.onclick = () => { podgladUrzadzenie = b.getAttribute('data-po-ekran'); root.querySelectorAll('[data-po-ekran]').forEach((x) => x.setAttribute('aria-pressed', x === b)); podglad(); }; });

    /* pusty szkic nie zostaje w kalendarzu */
    const wyjdz = () => { if (p.id && !p.tresc && !(p.zdjecia || []).length && p.nazwaZTresci) s.usun('komunikacja', p.id); delete ai.nowy; fazaWybrana = K.faza(K.data(p, t), t); doKalendarza(); };
    $('#po-gotowe').onclick = wyjdz;
    $('.wn__powrot').onclick = (x) => { x.preventDefault(); wyjdz(); };
    if ($('#po-usun')) $('#po-usun').onclick = () => {
      const czeka = p.fb && p.fb.id && p.fb.adres === undefined;
      u.potwierdz('Usunąć na stałe?', czeka ? 'Zaplanowany post zniknie też z Facebooka.' : 'Tej operacji nie da się cofnąć.', () => (czeka ? PC.facebook.cofnij(p) : Promise.resolve())
        .then(() => { doKalendarza(); s.usun('komunikacja', p.id); u.toast('Post usunięty.'); }).catch((x) => u.toast(x.message, 'blad')));
    };

    /* ---------- tekst ---------- */
    tresc.oninput = () => {
      const tekst = PC.widoki.mailing.zPisania(tresc).replace(/\u00a0/g, ' ').replace(/\s+$/, '');
      if (!tekst && tresc.childNodes.length) tresc.innerHTML = '';
      tresc.querySelectorAll('.sc__pole').forEach((x) => { if (x.innerText.indexOf(x.dataset.wartosc) < 0) x.classList.add('is-tekst'); });
      wpisz(tekst);
      if ($('#po-wzory')) $('#po-wzory').hidden = !!tekst;
      $('#po-tytul').placeholder = nazwaZ(p.tresc, t);
      podglad();
    };
    tresc.onblur = facebook;
    let kursor = null;
    const zapamietaj = () => { const x = getSelection(); if (x.rangeCount && tresc.contains(x.anchorNode)) kursor = x.getRangeAt(0).cloneRange(); };
    tresc.onkeyup = tresc.onmouseup = zapamietaj;
    const wstaw = (html) => {
      tresc.focus();
      const g = kursor && tresc.contains(kursor.startContainer) ? kursor : document.createRange();
      if (g !== kursor) { g.selectNodeContents(tresc); g.collapse(false); }
      const pole = (g.startContainer.nodeType === 1 ? g.startContainer : g.startContainer.parentNode).closest('.sc__pole');
      if (pole) { g.setStartAfter(pole); g.collapse(true); }
      g.deleteContents();
      const w = g.createContextualFragment(html), ost = w.lastChild;
      g.insertNode(w); g.setStartAfter(ost); g.collapse(true);
      getSelection().removeAllRanges(); getSelection().addRange(g); kursor = g.cloneRange();
      tresc.oninput();
    };
    ['#po-hasz', '#po-emoji'].forEach((x) => { $(x).onmousedown = (y) => y.preventDefault(); });
    $('#po-hasz').onclick = () => { zapamietaj(); wstaw(/(^|\s)$/.test(teraz()) ? '#' : ' #'); };
    $('#po-emoji').onclick = () => { zapamietaj(); const o = $('#po-emojis'); o.hidden = !o.hidden; $('#po-emoji').setAttribute('aria-expanded', !o.hidden); };
    root.querySelectorAll('[data-po-emoji]').forEach((b) => { b.onmousedown = (y) => y.preventDefault(); b.onclick = () => wstaw(b.getAttribute('data-po-emoji')); });
    root.querySelectorAll('[data-po-wzor]').forEach((b) => { b.onclick = () => { wpisz(wzory[+b.getAttribute('data-po-wzor')]); odNowa(); }; });
    if ($('#po-osobno')) $('#po-osobno').onchange = (x) => {
      const l = {}; K.kanaly(p).forEach((k) => { l[k] = (p.teksty || {})[k] !== undefined ? p.teksty[k] : p.tresc || ''; });
      if (x.target.checked) l[K.kanaly(p)[0]] = p.tresc || '';
      zapisz(Object.assign({ osobno: x.target.checked, teksty: l, wzor: '' }, nazwa())); odNowa();
    };
    root.querySelectorAll('[data-po-tekst]').forEach((b) => { b.onclick = () => { edytowany = podgladKanal = b.getAttribute('data-po-tekst'); odNowa(); }; });

    /* ---------- kanały, termin ----------
       sam termin i kanał nie zakładają pozycji, dopóki post jest pusty */
    const ustaw = (d) => { if (p.id) zapisz(d); else Object.assign(p, d); podglad(); facebook(); };
    const kanaly = () => {
      const l = Array.from(root.querySelectorAll('[data-po-kanal]:checked')).map((y) => y.getAttribute('data-po-kanal')), r = {};
      l.forEach((k) => { const w = root.querySelector('[data-po-rodzaj="' + k + '"]'); r[k] = w ? w.value : K.rodzaj(p, k); });
      ustaw({ kanaly: l, kanal: l[0] || '', rodzaje: r }); odNowa();
    };
    root.querySelectorAll('[data-po-kanal],[data-po-rodzaj]').forEach((x) => { x.onchange = kanaly; });
    $('#po-data').onchange = (x) => { if (x.target.value) ustaw(K.odstep(x.target.value, t)); };
    $('#po-godz').onchange = (x) => ustaw({ godz: x.target.value });
    $('#po-tytul').onchange = (x) => {
      const v = x.target.value.trim();
      if (v) zapisz({ tytul: v, nazwaZTresci: false }); else if (p.id) { p.nazwaZTresci = true; zapisz(nazwa()); }
      podglad();
    };
    $('#po-film').onchange = (x) => ustaw({ material: x.target.value.trim() });
    $('#po-zrobione').onchange = (x) => ustaw({ zrobione: x.target.checked });

    /* ---------- zdjęcia ---------- */
    const dolacz = (l) => { zapisz({ zdjecia: zdjecia.concat(l) }); zapisz(nazwa()); odNowa(); };
    $('#po-dodaj').onclick = () => PC.obrazy.wybierz({ maks: 2048, wiele: true }, dolacz);
    const media = $('#po-media'); let niesione = -1;
    media.ondragover = (x) => { if (Array.from(x.dataTransfer.types).indexOf('Files') > -1) { x.preventDefault(); media.classList.add('is-nad'); } };
    media.ondragleave = (x) => { if (!media.contains(x.relatedTarget)) media.classList.remove('is-nad'); };
    media.ondrop = (x) => { if (!x.dataTransfer.files.length) return; x.preventDefault(); media.classList.remove('is-nad'); PC.obrazy.wgraj(x.dataTransfer.files, { maks: 2048 }, dolacz); };
    root.querySelectorAll('[data-po-foto]').forEach((f) => {
      const i = +f.getAttribute('data-po-foto');
      f.ondragstart = (x) => { niesione = i; x.dataTransfer.effectAllowed = 'move'; x.dataTransfer.setData('text/plain', String(i)); };
      f.ondragend = () => { niesione = -1; };
      f.ondragover = (x) => { if (niesione > -1) x.preventDefault(); };
      f.ondrop = (x) => { if (niesione < 0) return; x.preventDefault(); x.stopPropagation(); const l = zdjecia.slice(); l.splice(i, 0, l.splice(niesione, 1)[0]); zapisz({ zdjecia: l }); odNowa(); };
    });
    root.querySelectorAll('[data-po-zdjecie]').forEach((b) => { b.onclick = () => { zapisz({ zdjecia: zdjecia.filter((z, i) => i !== +b.getAttribute('data-po-zdjecie')) }); odNowa(); }; });

    $('#po-kopiuj').onclick = () => { const x = podstaw(K.tekst(p, podgladKanal), t); if (x) u.kopiuj(x, 'Tekst w schowku.'); else u.toast('Post nie ma jeszcze tekstu.', 'blad'); };
    if ($('#po-pobierz')) $('#po-pobierz').onclick = () => zdjecia.forEach((z, i) => setTimeout(() => {
      const l = document.createElement('a'); l.href = z; l.download = 'post-' + K.data(p, t) + '-' + (i + 1) + '.' + (z.split('.').pop() || 'jpg'); document.body.appendChild(l); l.click(); l.remove();
    }, i * 300));

    /* ---------- AI ---------- */
    /* Temat wpisany w okienku tekstu staje się poleceniem, a gotowe copy wchodzi na jego miejsce. */
    const pisz = () => {
      const l = K.kanaly(p), jest = teraz(), polecenie = a.wynik && a.wynik === jest ? a.polecenie : jest.trim();
      if (!l.length) { u.toast('Wybierz kanał.', 'blad'); return; }
      if (!polecenie) { u.toast('Napisz, o czym ma być publikacja.', 'blad'); tresc.focus(); return; }
      /* przy osobnych tekstach zmienia się tylko otwarty kanał, inaczej każdy kanał dostaje własny */
      const gdzie = p.osobno && edytowany ? [edytowany] : l, przed = { tresc: p.tresc || '', teksty: p.teksty, osobno: p.osobno };
      ai[p.id] = { trwa: true };
      const zmienne = {}; dane.forEach((x) => { zmienne[x] = podstaw('{{' + x + '}}', t); });
      const swoje = s.stan().komunikacja.filter((x) => x.id !== p.id && x.tresc && x.wzor === '').sort((x, y) => (y.zrobione ? 1 : 0) - (x.zrobione ? 1 : 0));
      odNowa();
      fetch('/api/mail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rodzaj: 'post', polecenie: polecenie, publikacje: gdzie.map((k) => ({ kanal: k, rodzaj: K.rodzaj(p, k), tresc: '' })),
        kiedy: { przed: 'przed turniejem', turniej: 'w dniu turnieju', po: 'po turnieju' }[K.faza(K.data(p, t), t)], zmienne: zmienne, wzorce: Array.from(new Set(swoje.map((x) => x.tresc))).slice(0, 10), organizator: PC.widoki.profil.oNas() }) })
        .then((r) => r.json()).then((d) => {
          if (!d.ok) throw new Error(d.blad || 'AI nie odpowiada.');
          const w = { wzor: '' };
          if (l.length > 1) { w.osobno = true; w.teksty = {}; l.forEach((k) => { w.teksty[k] = d.teksty[k] !== undefined ? d.teksty[k] : K.tekst(p, k); }); w.tresc = w.teksty[l[0]]; edytowany = gdzie[0]; }
          else w.tresc = d.teksty[l[0]];
          if (p.osobno && l.length === 1) w.osobno = false;
          p.tresc = w.tresc; zapisz(Object.assign(w, nazwa()));
          ai[p.id] = { polecenie: polecenie, przed: przed, wynik: teraz() };
        }).catch((x) => { delete ai[p.id]; u.toast(x.message, 'blad'); }).then(() => { if ((adres().get('post') || '') === (p.id || '')) odNowa(); });
    };
    $('#po-pisz').onclick = pisz;
    if ($('#po-cofnij')) $('#po-cofnij').onclick = () => { p.tresc = a.przed.tresc; zapisz(Object.assign({ tresc: a.przed.tresc, teksty: a.przed.teksty, osobno: a.przed.osobno }, nazwa())); delete ai[klucz]; odNowa(); };
  }

  const ZMIENNE = ['nazwa', 'edycji', 'rocznik', 'zakres', 'miejsce', 'format', 'liczbaZespolow', 'listaZespolow', 'wyniki', 'informator', 'link', 'zwyciezca', 'glownyPartner', 'partnerzy', 'patronaty', 'telefon', 'email', 'dostepnosc'];
  const nazwyPartnerow = (ids) => (ids || []).map((id) => (S().znajdz('partnerzy', id) || {}).nazwa).filter(Boolean);

  /* To, co trzeba przygotować: do okna publikacji i na wydruk. */
  function przygotowanie(p) {
    return [['Co pokazujemy', (p.ujecia || []).join(', ')], ['Z kim', (p.zKim || []).join(', ')], ['Pytanie', p.pytanie], ['Partnerzy w materiale', nazwyPartnerow(p.partnerzy).join(', ')],
      ['Liczba zdjęć', p.liczba], ['Kto przygotowuje', p.kto], ['Link do zdjęć albo filmu', p.material]].filter((x) => x[1]);
  }

  /* zmienne z planu komunikacji plus te z biblioteki szablonów */
  const zLukami = (tekst, t) => wypelnij(String(tekst || '')
    .replace(/\{\{informator\}\}/g, (t && t.linkInformatora) || braki('link do informatora'))
    .replace(/\{\{wyniki\}\}/g, (t && t.linkWynikow) || braki('adres z wynikami')), t);
  /* Czego panel nie wie, tego w poście nie ma: linia bez danych znika. */
  const podstaw = (tekst, t) => zLukami(tekst, t).split('\n').filter((l) => l.indexOf('[uzupełnij') < 0).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  /* czy panel ma wszystkie dane, które stoją w tekście */
  const pelny = (tekst, t) => !!tekst && zLukami(tekst, t).indexOf('[uzupełnij') < 0;

  return {
    tytul: 'Social media',
    podtytul: 'Co i kiedy publikować: przed turniejem, w jego dni i tydzień po nim',
    render, wypelnij, pelny
  };
})();
