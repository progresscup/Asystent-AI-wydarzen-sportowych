/* Widok: Regulamin - gotowy tekst z danych turnieju, profilu i harmonogramu.
   Po lewej paragrafy, po prawej cały regulamin. Paragraf bez poprawek bierze aktualne dane za każdym razem,
   poprawiony trzyma treść organizatora. Czego panel nie wie, stoi jako [uzupełnij: ...].
   Zapis: turniej.regulamin = {sekcje: [{id, tytul, tekst}]}, tekst null znaczy „z danych”. */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.regulamin = (function () {
  const U = () => PC.util;
  const S = () => PC.store;

  let otwarty = '';
  let ai = {};              /* id paragrafu -> {stan, polecenie, tytul, tekst, uwaga, blad} */

  /* ---------- treść z danych ---------- */

  /* Układ i zasady z regulaminów prawdziwych turniejów dziecięcych. Zasady zależą od formatu:
     6v6, 7v7 i 9v9 mają swoje, dla innych formatów panel zostawia miejsce do uzupełnienia.
     Paragrafy z `dodatkowy` nie wchodzą same, dodaje się je guzikiem pod listą. */
  function wzor(t) {
    const u = U(), db = S().stan(), p = db.profil || {}, ust = db.ustawienia || {}, plan = PC.widoki.harmonogram.plan(t);
    const luka = (v, co) => v || '[uzupełnij: ' + co + ']';
    const dz = t.kategoria === 'Dziewczęta', r = (x) => x.replace(/\{([^|{}]*)\|([^{}]*)\}/g, dz ? '$2' : '$1');
    const adres = [p.ulica, [p.kod, p.miejscowosc].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    const format = String(t.format || '7v7');      /* 7v7 jak w formularzu nowego turnieju */
    const f = /^\s*(\d+)\s*(\+\s*1|v|x|na)/i.exec(format);      /* 7v7 to siedmiu na boisku, 7+1 ośmiu */
    const n = f ? +f[1] + (f[2][0] === '+' ? 1 : 0) : 0, znany = [6, 7, 9].indexOf(n) !== -1;
    const kto = [t.rocznik ? r('{zawodnicy|zawodniczki} z rocznika ') + t.rocznik + r(' i {młodsi|młodsze}') : '[uzupełnij: rocznik]', t.kategoria].filter(Boolean).join(', kategoria: ');
    const numeruj = (l) => l.filter(Boolean).map((x, i) => (i + 1) + '. ' + x).join('\n');
    const aut = n === 9 ? 'Piłkę z autu wprowadza się rzutem rękoma.'
      : n === 7 && !dz ? 'Piłkę z autu wprowadza się rękoma, zawodnik może popełnić 1 błąd. Przy drugim błędzie drużyna traci piłkę, a wrzut wykonuje drużyna przeciwna.'
      : n === 6 || n === 7 ? r('Piłkę z autu wprowadza się z ziemi, {zawodnik wprowadzający|zawodniczka wprowadzająca} nie może zdobyć bramki bezpośrednio.') : 'Wprowadzenie piłki z autu: [uzupełnij: rękoma albo z ziemi].';
    const bramkarz = n === 9 ? r('Po złapaniu piłki z akcji {bramkarz|bramkarka} wprowadza ją w dowolny sposób, po aucie bramkowym z „piątki”.')
      : r('Po aucie bramkowym {bramkarz|bramkarka} wprowadza piłkę nogą. Gdy ustawi piłkę na ziemi, jest to „piątka” i {zawodnik|zawodniczka} drużyny przeciwnej nie może {go|jej} atakować. {Bramkarz|Bramkarka} może też od razu wprowadzić piłkę do gry, wtedy od pierwszego kontaktu z piłką wolno {go|ją} atakować.');
    return [
      { id: 'organizator', tytul: 'Organizator', tekst:
        'Organizatorem turnieju „' + (t.nazwa || '[uzupełnij: nazwa turnieju]') + '” jest ' + luka(p.nazwa, 'nazwa organizatora') + (adres ? ', ' + adres : '') + '.\n' +
        'Termin: ' + luka(u.fmtZakres(t.dataOd, t.dataDo), 'termin') + '.\nMiejsce: ' + luka(t.miejsce, 'adres obiektu') + '.\n' +
        'Kontakt: ' + luka([p.osoba, p.telefon, p.email].filter(Boolean).join(', '), 'osoba, telefon, e-mail') + '.' },
      { id: 'techniczna', tytul: 'Część techniczna', tekst:
        '- ' + r('Liczba {zawodników|zawodniczek}: ') + luka(format !== 'inny' ? format : '', 'np. 7v7') + '\n- Bramki: ' + (znany ? '5x2 m' : '[uzupełnij: wymiar]') +
        '\n- Piłka turniejowa: ' + (znany ? 'rozmiar 4' : '[uzupełnij: rozmiar]') + '\n- Rzut karny: ' + (znany ? (n === 6 ? '7 m' : '9 m') : '[uzupełnij: odległość]') +
        '\n- Zmiany: powrotne w trakcie gry (hokejowe)\n- Czas gry: 1x' + plan.mecz + ' minut' },
      { id: 'system', tytul: 'System rozgrywek', tekst: system(t, plan) },
      { id: 'gra', tytul: 'Najważniejsze zasady gry', tekst: numeruj([
        n ? 'Mecze odbywają się w składach ' + n + '-osobowych (' + (n - 1) + '+1).' : 'Mecze odbywają się w składach [uzupełnij: ilu]-osobowych.',
        'Zmiany dokonywane są w systemie hokejowym.', aut, n === 9 ? 'Obowiązuje przepis o pozycji spalonej.' : '',
        'Odległość muru od piłki przy stałych fragmentach gry wynosi ' + (n && n <= 9 ? '5 m' : '[uzupełnij: ile m]') + '.',
        'Wznowienie gry ze środka to rzut wolny pośredni.', bramkarz]) + '\nPozostałe zasady są zgodne z przepisami gry w piłkę nożną.' },
      { id: 'uczestnicy', tytul: r('Zgłoszenie {zawodników|zawodniczek} do zespołów'), tekst: numeruj([
        'W turnieju grają ' + kto + '.' + (t.limit ? ' Liczba miejsc: ' + t.limit + ' drużyn.' : ''),
        dz && /^\d{4}$/.test(String(t.rocznik || '').trim()) ? 'Drużyna może zgłosić maksymalnie 3 zawodniczki z rocznika ' + (+t.rocznik - 1) + '.' : '',
        r('Sztab szkoleniowy oddaje uzupełnioną listę {zawodników|zawodniczek} przed pierwszym spotkaniem.'),
        r('{Zawodnik|Zawodniczka} nie może grać w dwóch zespołach tej samej kategorii wiekowej. Wyjątek: gdy przez kontuzje brakuje {zawodników|zawodniczek} do gry, organizator może zgodzić się na występ w obu zespołach.'),
        'Za naruszenie zasad zgłoszeń organizator może przyznać walkower.', 'W sprawach nieuregulowanych w regulaminie decyduje organizator.']) },
      { id: 'kary', tytul: 'Kary i upomnienia', tekst: numeruj([
        r('Żółta kartka to wykluczenie {zawodnika|zawodniczki} z gry na 2 minuty. Czerwona kartka to 5 minut osłabienia zespołu, a {ukarany zawodnik|ukarana zawodniczka} pauzuje do końca spotkania.'),
        r('Gdy zespół osłabiony po żółtej kartce straci bramkę, kara się kończy i {ukarany zawodnik|ukarana zawodniczka} może wrócić do gry.'),
        r('Gdy zespół osłabiony po czerwonej kartce straci bramkę, może wprowadzić {innego zawodnika niż ukarany|inną zawodniczkę niż ukarana}.')]) },
      { id: 'punktacja', tytul: 'Punktacja w turnieju', tekst:
        'Za zwycięstwo drużyna dostaje 3 punkty, za remis 1 punkt, za porażkę 0.\nGdy dwie drużyny mają tyle samo punktów, o miejscu w danej fazie decydują kolejno:\n' +
        '- wynik bezpośredniego spotkania\n- różnica bramek w danej fazie\n- większa liczba strzelonych bramek w danej fazie\n- mniejsza liczba straconych bramek w danej fazie\n- rzuty karne między tymi drużynami\n' +
        'Gdy tyle samo punktów mają więcej niż dwie drużyny, decyduje mała tabela, czyli tylko mecze między nimi, według tej samej kolejności.\n' +
        'Gdy mała tabela nie rozstrzyga, liczą się kolejno: różnica bramek, bramki strzelone i bramki stracone w całym turnieju, a na końcu rzuty karne.' },
      { id: 'nagrody', tytul: 'Nagrody indywidualne', tekst:
        r('- {Najlepszy strzelec|Najlepsza strzelczyni}: {zawodnik, który zdobył|zawodniczka, która zdobyła} najwięcej bramek w całym turnieju. Przy tej samej liczbie bramek wygrywa {zawodnik|zawodniczka} z zespołu, który zajął wyższe miejsce w klasyfikacji końcowej.\n' +
          '- {Najlepszy bramkarz|Najlepsza bramkarka}: wybiera sztab organizatorów, za umiejętności i potencjał.\n- {Najlepszy zawodnik|Najlepsza zawodniczka}: wybiera sztab organizatorów, za umiejętności i potencjał.\n' +
          '- {Najlepszy zawodnik|Najlepsza zawodniczka} zespołu: wskazuje trener zespołu. Gdy tego nie zrobi, wybierają organizatorzy.') },
      { id: 'dokumenty', tytul: 'Dokumenty i zgody', tekst:
        'Drużyna ma przy sobie aktualne legitymacje szkolne, dowody osobiste albo paszporty ' + r('{zawodników|zawodniczek}') + '.\nPrzed turniejem drużyna wysyła wypełnione oświadczenia uczestników. Bez zgody ' + r('{zawodnik|zawodniczka}') + ' nie zagra w turnieju.' },

      { id: 'termin', dodatkowy: true, dawny: true, tytul: 'Termin i miejsce', tekst: 'Termin: ' + luka(u.fmtZakres(t.dataOd, t.dataDo), 'termin') + '.\nMiejsce: ' + luka(t.miejsce, 'adres obiektu') + '.' },
      { id: 'zgloszenia', dodatkowy: true, tytul: 'Zgłoszenia i wpisowe', tekst:
        (ust.linkZapisow ? 'Zgłoszenia: ' + ust.linkZapisow + '\n' : 'Zgłoszenia przyjmuje organizator: ' + luka(p.email, 'adres zgłoszeń') + '.\n') +
        (Number(ust.wpisowe) ? 'Wpisowe wynosi ' + u.zl(ust.wpisowe) + ' od drużyny' + (Number(ust.zaliczka) ? ', w tym ' + u.zl(ust.zaliczka) + ' opłaty rejestracyjnej' : '') + '.' : 'Wpisowe: [uzupełnij: kwota albo „udział jest bezpłatny”].') +
        (t.terminWpisowego ? ' Termin wpłaty: ' + u.fmtData(t.terminWpisowego) + '.' : '') + '\nZwrot wpisowego przy rezygnacji: [uzupełnij: do kiedy i w jakiej części].' },
      { id: 'bezpieczenstwo', dodatkowy: true, tytul: 'Bezpieczeństwo', tekst:
        'Za zawodników przez cały turniej odpowiada trener albo opiekun drużyny.\nUbezpieczenie zawodników: [uzupełnij: kto je zapewnia].\nPomoc medyczna: [uzupełnij: gdzie i w jakich godzinach].\n' +
        'Uczestnicy stosują się do regulaminu obiektu i poleceń organizatora.' },
      { id: 'dane', dodatkowy: true, tytul: 'Dane osobowe i wizerunek', tekst:
        'Administratorem danych osobowych jest ' + luka(p.nazwa, 'nazwa organizatora') + (p.email ? ', kontakt: ' + p.email : '') + '. Dane służą do przeprowadzenia turnieju.\n' +
        'Zdjęcia i filmy, na których widać dziecko, organizator publikuje za zgodą rodzica albo opiekuna prawnego. Zgody zbiera [uzupełnij: kto i w jakiej formie].' },
      { id: 'koncowe', dodatkowy: true, tytul: 'Postanowienia końcowe', tekst:
        'Protesty składa trener na piśmie do [uzupełnij: ile] minut po meczu. Rozpatruje je organizator.\nOrganizator może zmienić harmonogram, gdy wymaga tego pogoda albo bezpieczeństwo. O zmianie od razu informuje trenerów.\nZgłoszenie drużyny oznacza przyjęcie tego regulaminu.' }
    ];
  }

  /* System rozgrywek z zapisanych meczów, a zanim powstaną, z ustawień w Harmonogramie. */
  function system(t, plan) {
    const K = PC.uklad, mecze = S().stan().mecze.filter((m) => m.turniejId === t.id && m.godzina), l = [];
    const zMeczow = mecze.length ? K.grupy(mecze).filter((g) => g.nazwa) : [], rozmiary = {};
    if (zMeczow.length) zMeczow.forEach((g) => { rozmiary[g.nazwa] = g.druzyny.length; });
    else plan.nazwy.forEach((n) => { const g = plan.druzyny[n]; rozmiary[g] = (rozmiary[g] || 0) + 1; });
    const formula = plan.formula && PC.formuly.wez(plan.formula);
    if (formula && (mecze.length || plan.nazwy.length > 1)) return PC.formuly.zasady(formula, Object.keys(rozmiary).sort().reduce((w, g) => { w[g] = rozmiary[g]; return w; }, {}));
    const grupy = Object.keys(rozmiary).sort(), dwaDni = K.dni(t).length > 1, jest = (f) => mecze.some((m) => m.faza === f);
    if (!mecze.length && plan.nazwy.length < 2) return 'System rozgrywek podaje harmonogram.';
    l.push((dwaDni ? 'Pierwszego dnia drużyny' : 'Drużyny') + (grupy.length > 1 ? ' grają w ' + grupy.length + ' grupach ' + grupy[0] + '-' + grupy[grupy.length - 1] + ', w grupie każdy z każdym.' : ' grają każdy z każdym.'));
    const mistrz = mecze.length ? jest('Grupa finałowa') : plan.finaly === 'mistrz';
    if (mistrz && PC.formuly.drugaFaza && (grupy.length === 2 || grupy.length === 4)) {
      const dalej = PC.formuly.drugaFaza(rozmiary, mecze.length ? mecze.some((m) => /^(SILVER|O MIEJSCA)/.test(m.grupa || '')) : plan.oMiejsca);
      const zloto = dalej.filter((g) => /^GOLD/.test(g.nazwa)), reszta = dalej.filter((g) => !/^GOLD/.test(g.nazwa));
      l.push((dwaDni ? 'Drugiego dnia drużyny' : 'Potem drużyny') + ' z miejsc 1-2 grają ' + (zloto.length > 1 ? 'w grupach mistrzowskich GOLD A i GOLD B, a potem mecz o miejsce:' : 'w grupie mistrzowskiej GOLD o miejsca 1-4, każdy z każdym bez rewanżów:'));
      zloto.forEach((g) => l.push('- ' + g.nazwa + ': ' + g.kto.slice().sort((a, b) => a.g.localeCompare(b.g) || a.m - b.m).map((x) => x.m + '. miejsce grupy ' + x.g).join(', ')));
      if (zloto.length > 1) [1, 3, 5, 7].forEach((m, i) => l.push('- mecz o ' + m + '. miejsce: ' + (i + 1) + '. miejsce GOLD A - ' + (i + 1) + '. miejsce GOLD B'));
      if (reszta.length) {
        l.push('Drużyny z dalszych miejsc grają o miejsca każdy z każdym, bez rewanżów:');
        reszta.forEach((g) => l.push('- o miejsca ' + g.od + '-' + g.do + ': drużyny z miejsc ' + Array.from(new Set(g.kto.map((x) => x.m))).sort((a, b) => a - b).join(' i ') + (g.nazwa === 'SILVER' ? ' (grupa SILVER)' : '')));
      }
      if (zloto.length > 1) l.push('Przy remisie w meczu o miejsce decydują rzuty karne.');
      return l.join('\n');
    }
    const nazwy = { 'Ćwierćfinał': 'ćwierćfinały', 'Półfinał': 'półfinały', 'O 3. miejsce': 'mecz o 3. miejsce', 'Finał': 'finał', 'O miejsca': 'mecze o dalsze miejsca' };
    const zPlanu = { final: ['O 3. miejsce', 'Finał'], polfinaly: ['Półfinał', 'O 3. miejsce', 'Finał'], cwiercfinaly: ['Ćwierćfinał', 'Półfinał', 'O 3. miejsce', 'Finał'] }[plan.finaly] || [];
    const fazy = mecze.length ? Object.keys(nazwy).filter(jest) : zPlanu.concat(zPlanu.length && plan.oMiejsca && grupy.length > 1 ? ['O miejsca'] : []);
    if (fazy.length) l.push('Potem odbywają się: ' + fazy.map((x) => nazwy[x]).join(', ') + '.', 'Przy remisie w meczu finałowym o zwycięstwie decydują rzuty karne.');
    return l.join('\n');
  }

  /* Paragrafy w kolejności organizatora; tekst null znaczy „z danych”. */
  function sekcje(t) {
    const w = wzor(t), moje = (t.regulamin || {}).sekcje;
    if (!moje) return w.filter((x) => !x.dodatkowy).map((x) => Object.assign({ zDanych: true }, x));
    return moje.map((m) => {
      const x = w.find((y) => y.id === m.id);
      const tekst = m.tekst === null || m.tekst === undefined ? (x ? x.tekst : '') : m.tekst;
      return { id: m.id, tytul: m.tytul || (x ? x.tytul : ''), tekst: tekst, zDanych: !!x && (m.tekst === null || m.tekst === undefined), maWzor: !!x };
    });
  }

  function zapisz(t, fn) {
    const l = sekcje(t).map((x) => ({ id: x.id, tytul: x.tytul, tekst: x.zDanych ? null : x.tekst }));
    fn(l);
    S().aktualizujCicho('turnieje', t.id, { regulamin: { sekcje: l } });
  }

  function dokument(t) {
    const d = PC.a4.nowy(t, 'Regulamin');
    sekcje(t).forEach((x, i) => d.sekcja('§ ' + (i + 1) + '. ' + x.tytul, x.tekst, x.id));
    return d.gotowe();
  }

  const luki = (x) => (String(x).match(/\[uzupełnij[^\]]*\]/g) || []).length;

  /* ---------- wiersze paragrafu ---------- */

  /* Treść paragrafu na ekranie to wiersze: „Etykieta: wartość” w dwóch polach, zwykłe zdanie w jednym.
     Zapisuje się dalej jako tekst, więc dokument i dane turnieju czytają to samo co wcześniej.
     Pamięć trzyma wiersze puste i pomoc AI przy wierszu, których w tekście nie ma. */
  const pamiec = {};
  function rozbij(tekst) {
    let byla = false;
    return String(tekst || '').split('\n').filter((x) => x.trim()).map((x) => {
      const p = /^\s*(?:([-•])|(\d{1,2})\.)\s+/.exec(x), c = p ? x.slice(p[0].length) : x, e = /^([^:[\]]{2,34}):\s(.*)$/.exec(c);
      const w = { znak: p ? (p[1] ? '-' : '1') : '', etykieta: e ? e[1] : null, tresc: e ? e[2].trim() : c.trim() };
      if (p && p[2]) { w.odNowa = byla && p[2] === '1'; byla = true; }
      return w;
    });
  }
  const pelny = (w) => (w.etykieta ? w.etykieta.trim() + ': ' : '') + w.tresc;
  function numery(l) { let n = 0; return l.map((w) => w.znak === '1' ? (n = w.odNowa ? 1 : n + 1) + '.' : w.znak ? '•' : ''); }
  function zloz(l) {
    const z = l.filter((w) => pelny(w).trim()), n = numery(z);
    return z.map((w, i) => (w.znak === '1' ? n[i] + ' ' : w.znak ? '- ' : '') + pelny(w)).join('\n');
  }
  function wiersze(t, x) {
    const k = t.id + '|' + x.id;
    if (!pamiec[k] || pamiec[k].tekst !== x.tekst) pamiec[k] = { tekst: x.tekst, l: rozbij(x.tekst) };
    if (!pamiec[k].l.length) pamiec[k].l.push({ znak: '', etykieta: null, tresc: '' });
    return pamiec[k];
  }

  function wierszHTML(w, i, nr) {
    const u = U(), a = w.ai || {}, luka = luki(w.tresc) ? ' rgw--luka' : '';
    return '<div class="rgw' + luka + '" data-rgw="' + i + '"><div class="rgw__rzad"><span class="ng__uchwyt" data-rgw-chwyt tabindex="0" role="button" aria-label="Zmień kolejność" title="Przeciągnij">⠿</span>' +
      (nr ? '<span class="rgw__nr">' + nr + '</span>' : '') + '<div class="rgw__pola">' +
      (w.etykieta !== null ? '<input data-rgw-et value="' + u.esc(w.etykieta) + '" placeholder="nazwa" aria-label="Nazwa">' : '') +
      '<textarea data-rgw-tr rows="1" placeholder="treść" aria-label="Treść">' + u.esc(w.tresc) + '</textarea></div>' +
      '<button class="wb__ik rgw__ai" data-rgw-ai title="Wypełnij z AI" aria-label="Wypełnij z AI">✦</button><button class="wb__ik" data-rgw-usun title="Usuń wiersz" aria-label="Usuń wiersz">✕</button></div>' +
      (a.otwarte ? '<div class="pomoc-ai rgw__pomoc"><div class="pomoc-ai__wiersz"><input type="text" class="pomoc-ai__polecenie" data-rgw-pol placeholder="co wpisać (albo puste)" value="' + u.esc(a.polecenie || '') + '">' +
        '<button class="btn btn--maly btn--glowny" data-rgw-wyslij' + (a.stan === 'pisze' ? ' disabled' : '') + '>' + (a.stan === 'pisze' ? 'Piszę…' : 'Wypełnij') + '</button>' +
        (a.przed ? '<button class="btn btn--maly" data-rgw-cofnij>Cofnij</button>' : '') + '</div>' +
        (a.stan === 'blad' ? '<p class="profil__blad">' + u.esc(a.blad) + '</p>' : '') + (a.wynik ? (a.wynik.uwaga ? '<p class="male przygaszone">' + u.esc(a.wynik.uwaga) + '</p>' : '') + u.jevHTML(a.wynik) : '') + '</div>' : '') + '</div>';
  }

  function rysujWiersze(root, t, id, fokus) {
    const box = root.querySelector('#rg-wiersze'), x = sekcje(t).find((y) => y.id === id);
    if (!box || !x || otwarty !== id) return;
    const p = wiersze(t, x), l = p.l, nr = numery(l);
    box.innerHTML = l.map((w, i) => wierszHTML(w, i, nr[i])).join('');
    const zapiszW = () => {
      p.tekst = zloz(l);
      zapisz(t, (y) => { const c = y.find((q) => q.id === id); if (c) c.tekst = p.tekst; });
      podglad(root, t); licznik(root, t);
    };
    const nowy = (i, w) => { l.splice(i, 0, w); rysujWiersze(root, t, id, [i, w.etykieta === null ? 'tr' : 'et']); };
    const podobny = (w) => ({ znak: w.znak, etykieta: w.etykieta === null ? null : '', tresc: '' });
    box.querySelectorAll('[data-rgw]').forEach((el, i) => {
      const w = l[i], $ = (q) => el.querySelector(q), et = $('[data-rgw-et]'), tr = $('[data-rgw-tr]');
      const wys = () => { tr.style.height = 'auto'; tr.style.height = tr.scrollHeight + 2 + 'px'; };
      wys();
      const usun = () => { l.splice(i, 1); zapiszW(); rysujWiersze(root, t, id, l.length ? [Math.max(0, i - 1), 'tr'] : null); };
      if (et) {
        et.oninput = () => { w.etykieta = et.value; zapiszW(); };
        et.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); tr.focus(); } };
      }
      tr.oninput = () => {
        const cz = tr.value.split(/\r?\n/).filter((q) => q.trim());
        if (/\n/.test(tr.value)) {      /* wklejona lista rozchodzi się na wiersze */
          const n = rozbij(cz.join('\n'));
          w.tresc = n.length ? (n[0].etykieta !== null ? n[0].etykieta + ': ' : '') + n[0].tresc : '';
          l.splice.apply(l, [i + 1, 0].concat(n.slice(1).map((q) => Object.assign(q, { znak: q.znak || w.znak, odNowa: false }))));
          zapiszW(); rysujWiersze(root, t, id, [i + Math.max(0, n.length - 1), 'tr']); return;
        }
        w.tresc = tr.value; el.classList.toggle('rgw--luka', !!luki(w.tresc)); wys(); zapiszW();
      };
      tr.onkeydown = (e) => {
        if (e.key === 'Enter') { e.preventDefault(); nowy(i + 1, podobny(w)); }
        else if (e.key === 'Backspace' && !tr.value && !(w.etykieta || '').trim() && l.length > 1) { e.preventDefault(); usun(); }
      };
      $('[data-rgw-usun]').onclick = usun;
      $('[data-rgw-ai]').onclick = () => { w.ai = Object.assign({}, w.ai, { otwarte: !(w.ai || {}).otwarte }); rysujWiersze(root, t, id, w.ai.otwarte ? [i, 'pol'] : null); };
      if (!$('[data-rgw-pol]')) return;
      const pol = $('[data-rgw-pol]'), wyslij = () => aiWiersz(root, t, id, p, w);
      pol.oninput = () => { w.ai.polecenie = pol.value; };
      pol.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); wyslij(); } };
      $('[data-rgw-wyslij]').onclick = wyslij;
      if ($('[data-rgw-cofnij]')) $('[data-rgw-cofnij]').onclick = () => { Object.assign(w, w.ai.przed); w.ai = null; zapiszW(); rysujWiersze(root, t, id); };
    });
    U().przeciagaj(box, '[data-rgw]', '[data-rgw-chwyt]', (karty) => {
      const n = karty.map((k) => l[+k.getAttribute('data-rgw')]);
      if (n.every((w, i) => w === l[i])) return;
      const ktory = karty.findIndex((k) => k.contains(document.activeElement));
      l.splice.apply(l, [0, l.length].concat(n)); zapiszW(); rysujWiersze(root, t, id, ktory >= 0 ? [ktory, 'chwyt'] : null);
    });
    root.querySelector('#rg-wiersz').onclick = () => nowy(l.length, l.length ? podobny(l[l.length - 1]) : { znak: '', etykieta: null, tresc: '' });
    if (fokus) { const el = box.querySelector('[data-rgw="' + fokus[0] + '"] [data-rgw-' + fokus[1] + ']'); if (el) { el.focus(); if (el.setSelectionRange) el.setSelectionRange(el.value.length, el.value.length); } }
  }

  /* Odpowiedź wchodzi prosto do wiersza, także gdy w tym czasie otwarto inny paragraf; „Cofnij” oddaje poprzednią treść. */
  function aiWiersz(root, t, id, p, w) {
    if (w.ai.stan === 'pisze') return;
    const x = sekcje(t).find((y) => y.id === id), polecenie = (w.ai.polecenie || '').trim();
    w.ai = { otwarte: true, polecenie: polecenie, stan: 'pisze' };
    const przed = { etykieta: w.etykieta, tresc: w.tresc };
    rysujWiersze(root, t, id);
    fetch('/api/blok', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
      co: 'regulamin', tytul: x.tytul, tekst: x.tekst, polecenie: polecenie, turniej: daneTurnieju(t), daneBloku: { pozostale_paragrafy: pozostale(t, id) },
      wiersz: { etykieta: w.etykieta || '', tresc: w.tresc, maEtykiete: w.etykieta !== null } }) })
      .then((r) => r.json())
      .then((r) => {
        if (!r.ok) throw new Error(r.blad || 'Model nie odpowiedział.');
        if (p.l.indexOf(w) === -1 || pamiec[t.id + '|' + id] !== p) return;
        if (w.etykieta !== null) w.etykieta = r.etykieta || w.etykieta;
        w.tresc = r.tresc;
        w.ai = { otwarte: true, polecenie: '', przed: przed, wynik: r };
        p.tekst = zloz(p.l);
        zapisz(t, (y) => { const c = y.find((q) => q.id === id); if (c) c.tekst = p.tekst; });
      })
      .catch((e) => { w.ai = { otwarte: true, polecenie: polecenie, stan: 'blad', blad: e.message }; })
      .then(() => {
        const nowy = document.querySelector('#rg-wiersze');
        if (!nowy || (S().aktywnyTurniej() || {}).id !== t.id) return;
        const r = nowy.closest('.wy').parentNode;
        rysujWiersze(r, t, id); podglad(r, t); licznik(r, t);
      });
  }

  const daneTurnieju = (t) => ({ nazwa: t.nazwa, dataOd: t.dataOd, dataDo: t.dataDo, miejsce: t.miejsce, rocznik: t.rocznik, kategoria: t.kategoria, format: t.format, limit: t.limit });
  const pozostale = (t, id) => sekcje(t).filter((y) => y.id !== id).map((y) => y.tytul + ': ' + y.tekst);

  function licznik(root, t) {
    const u = U(), g = root.querySelector('#rg-lista .wb__blok--otwarty .wb__nazwa'), l = sekcje(t), i = l.findIndex((y) => y.id === otwarty);
    if (!g || i < 0) return;
    const ile = luki(l[i].tekst), w = root.querySelector('#rg-wzor-box');
    if (w) w.hidden = l[i].zDanych;
    g.innerHTML = '<strong data-bez-tlumaczenia>§ ' + (i + 1) + '. ' + u.esc(l[i].tytul) + '</strong>' + (ile ? '<span>do uzupełnienia: ' + ile + '</span>' : '');
  }

  /* ---------- widok ---------- */

  function render(root) {
    const u = U(), s = S(), turnieje = s.turniejeChrono(), t = s.aktywnyTurniej();
    if (!t) { root.innerHTML = u.bezTurnieju(); return; }
    root.innerHTML = '<div class="filtry"><select id="f-turniej">' + turnieje.map((x) =>
        '<option value="' + x.id + '"' + (t.id === x.id ? ' selected' : '') + '>' + u.esc(u.fmtZakres(x.dataOd, x.dataDo) + ' - ' + x.nazwa) + '</option>').join('') + '</select>' +
      '<span class="rozpychacz"></span><span class="male" id="rg-luki"></span>' + PC.dokument.guziki() + '</div>' +
      '<div class="wy"><div class="wy__lewa"><div class="karta"><div id="rg-lista"></div></div>' + '</div>' +
      '<div class="wy__prawa"><div class="wy__ramka"><div class="wy__pasek"><span>Podgląd regulaminu</span></div><div class="pk__okno" id="rg-okno"></div></div></div></div>';
    root.querySelector('#f-turniej').onchange = (e) => { otwarty = ''; s.ustawAktywny(e.target.value); };
    PC.slajdy.poLogo(() => { if (document.body.contains(root) && root.querySelector('#rg-okno')) podglad(root, t); });
    PC.dokument.podepnij(root, () => dokument(t), 'regulamin ' + (t.nazwa || ''), () => {
      const ile = luki(sekcje(t).map((x) => x.tekst).join());
      if (ile) u.toast('W regulaminie zostały miejsca do uzupełnienia: ' + ile + '.');
    });
    rysujListe(root, t);
    podglad(root, t);
  }

  function podglad(root, t, przewin) {
    const okno = root.querySelector('#rg-okno'), y = okno.scrollTop;
    okno.innerHTML = PC.dokument.html(dokument(t));
    okno.scrollTop = y;
    const ile = luki(sekcje(t).map((x) => x.tekst).join());
    root.querySelector('#rg-luki').textContent = ile ? 'Do uzupełnienia: ' + ile : '';
    okno.querySelectorAll('[data-dok]').forEach((h) => {
      const id = h.getAttribute('data-dok');
      h.classList.toggle('is-wybrany', id === otwarty);
      h.onclick = () => { otwarty = id; rysujListe(root, t); podglad(root, t); };
      if (przewin && id === otwarty) { okno.scrollTop += h.getBoundingClientRect().top - okno.getBoundingClientRect().top - 20; przewin = false; }
    });
  }

  function rysujListe(root, t) {
    const u = U(), box = root.querySelector('#rg-lista'), l = sekcje(t);
    box.innerHTML = '<div class="wb" style="margin-top:0">' + l.map((x, i) => {
      const ile = luki(x.tekst), jest = otwarty === x.id;
      return '<div class="wb__blok' + (jest ? ' wb__blok--otwarty' : '') + '"><div class="wb__wiersz"><button class="wb__nazwa" data-rg-otworz="' + u.esc(x.id) + '"><strong data-bez-tlumaczenia>§ ' + (i + 1) + '. ' + u.esc(x.tytul) + '</strong>' +
        (ile ? '<span>do uzupełnienia: ' + ile + '</span>' : '') + '</button>' +
        '<button class="wb__ik" data-rg-krok="' + i + '" data-o="-1" title="Wyżej"' + (i ? '' : ' disabled') + '>↑</button><button class="wb__ik" data-rg-krok="' + i + '" data-o="1" title="Niżej"' + (i < l.length - 1 ? '' : ' disabled') + '>↓</button>' +
        '<button class="wb__ik" data-rg-usun="' + i + '" title="Usuń paragraf">✕</button></div>' +
        (jest ? '<div class="wb__edycja" style="padding-top:10px"><label>Tytuł<input id="rg-tytul" value="' + u.esc(x.tytul) + '"></label><div id="rg-wiersze" class="rgw__lista"></div><div><button class="btn btn--maly" id="rg-wiersz">+ Dodaj wiersz</button></div>' +
          (wzor(t).some((y) => y.id === x.id) ? '<div id="rg-wzor-box"' + (x.zDanych ? ' hidden' : '') + '><button class="btn btn--maly" id="rg-wzor">Przywróć tekst z danych turnieju</button></div>' : '') +
          '<div class="pomoc-ai" id="rg-ai">' + aiHTML(x.id) + '</div></div>' : '') + '</div>';
    }).join('') + '</div><div class="wb__dodaj"><button class="btn btn--maly" id="rg-dodaj">+ Dodaj paragraf</button>' +
      wzor(t).filter((x) => !x.dawny && !l.some((y) => y.id === x.id)).map((x) => ' <button class="btn btn--maly" data-rg-gotowy="' + x.id + '">+ ' + u.esc(x.tytul) + '</button>').join('') + '</div>';

    const $ = (x) => box.querySelector(x);
    const zmien = (fn) => { zapisz(t, fn); rysujListe(root, t); podglad(root, t); };
    box.querySelectorAll('[data-rg-otworz]').forEach((b) => { b.onclick = () => { const id = b.getAttribute('data-rg-otworz'); otwarty = otwarty === id ? '' : id; rysujListe(root, t); podglad(root, t, true); }; });
    box.querySelectorAll('[data-rg-krok]').forEach((b) => { b.onclick = () => zmien((x) => { const i = +b.getAttribute('data-rg-krok'); x.splice(i + +b.getAttribute('data-o'), 0, x.splice(i, 1)[0]); }); });
    box.querySelectorAll('[data-rg-usun]').forEach((b) => { b.onclick = () => { const i = +b.getAttribute('data-rg-usun'); u.potwierdz('Usunąć paragraf?', '„' + l[i].tytul + '” zniknie z regulaminu.', () => zmien((x) => { x.splice(i, 1); })); }; });
    box.querySelectorAll('[data-rg-gotowy]').forEach((b) => { b.onclick = () => { const id = b.getAttribute('data-rg-gotowy'), x = wzor(t).find((y) => y.id === id); otwarty = id; zmien((y) => { y.push({ id: id, tytul: x.tytul, tekst: null }); }); }; });
    $('#rg-dodaj').onclick = () => { const id = u.uid('rg'); otwarty = id; zmien((x) => { x.push({ id: id, tytul: 'Nowy paragraf', tekst: '' }); }); };
    if (!$('#rg-wiersze')) return;
    $('#rg-tytul').oninput = () => { zapisz(t, (x) => { x.find((y) => y.id === otwarty).tytul = $('#rg-tytul').value; }); podglad(root, t); licznik(root, t); };
    rysujWiersze(root, t, otwarty);
    if ($('#rg-wzor')) $('#rg-wzor').onclick = () => zmien((x) => { x.find((y) => y.id === otwarty).tekst = null; });
    podepnijAI(root, t, otwarty);
  }

  /* ---------- pomoc AI ---------- */

  function aiHTML(id) {
    const u = U(), w = ai[id] || {};
    return '<div class="pomoc-ai__wiersz"><span class="pomoc-ai__znak">✦ Powiedz AI</span><input type="text" class="pomoc-ai__polecenie" id="rg-polecenie" placeholder="co zmienić, np. dopisz zasady zmian zawodników" value="' + u.esc(w.polecenie || '') + '">' +
      '<button class="btn btn--maly btn--glowny" id="rg-wyslij"' + (w.stan === 'pisze' ? ' disabled' : '') + '>' + (w.stan === 'pisze' ? 'Piszę…' : 'Wyślij') + '</button></div>' +
      (w.stan === 'blad' ? '<p class="profil__blad">' + u.esc(w.blad) + '</p>' : '') +
      (w.stan === 'gotowe' ? '<div class="pomoc-ai__wynik"><div class="pomoc-ai__tekst">' + u.esc(w.tekst).replace(/\n/g, '<br>') + '</div>' + (w.uwaga ? '<p class="male przygaszone">' + u.esc(w.uwaga) + '</p>' : '') + u.jevHTML(w) +
        '<div class="pomoc-ai__przyciski"><button class="btn btn--maly btn--glowny" id="rg-zastosuj">Zastosuj</button><button class="btn btn--maly" id="rg-odrzuc">Odrzuć</button></div></div>' : '');
  }

  function podepnijAI(root, t, id) {
    const box = root.querySelector('#rg-ai');
    if (!box) return;
    const $ = (x) => box.querySelector(x);
    const odswiez = () => { if (otwarty === id && document.body.contains(box)) { box.innerHTML = aiHTML(id); podepnijAI(root, t, id); } };
    const wyslij = () => {
      const polecenie = $('#rg-polecenie').value.trim(), x = sekcje(t).find((y) => y.id === id);
      if (!polecenie || !x || (ai[id] || {}).stan === 'pisze') return;
      ai[id] = { stan: 'pisze', polecenie: polecenie };
      odswiez();
      fetch('/api/blok', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        co: 'regulamin', nazwa: x.tytul, tytul: x.tytul, tekst: x.tekst, polecenie: polecenie,
        turniej: daneTurnieju(t), daneBloku: { pozostale_paragrafy: pozostale(t, id) } }) })
        .then((r) => r.json())
        .then((r) => { ai[id] = r.ok ? Object.assign({ stan: 'gotowe', polecenie: polecenie }, r) : { stan: 'blad', polecenie: polecenie, blad: r.blad || 'Model nie odpowiedział.' }; })
        .catch((e) => { ai[id] = { stan: 'blad', polecenie: polecenie, blad: e.message }; })
        .then(() => { const nowy = document.querySelector('#rg-ai'); if (nowy && otwarty === id) { nowy.innerHTML = aiHTML(id); podepnijAI(root, t, id); } });
    };
    $('#rg-wyslij').onclick = wyslij;
    $('#rg-polecenie').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); wyslij(); } };
    if ($('#rg-zastosuj')) $('#rg-zastosuj').onclick = () => {
      const w = ai[id];
      delete ai[id];
      zapisz(t, (l) => { const x = l.find((y) => y.id === id); if (x) { x.tekst = w.tekst; if (w.tytul) x.tytul = w.tytul.replace(/^§\s*\d+\.?\s*/, ''); } });
      rysujListe(root, t); podglad(root, t);
    };
    if ($('#rg-odrzuc')) $('#rg-odrzuc').onclick = () => { delete ai[id]; odswiez(); };
  }

  return { tytul: 'Regulamin', podtytul: 'Składa się z danych turnieju, po lewej poprawiasz każdy paragraf', render, dokument, sekcje };
})();
