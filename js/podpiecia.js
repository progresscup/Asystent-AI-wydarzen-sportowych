/* Podpięcia: bazy i narzędzia, z których korzysta panel. Sekcja w Ustawieniach.
   Każde podpięcie ma jedną kartę: do czego służy, skąd bierze dane i stan. Stan sprawdza się sam po wejściu,
   przycisk „Sprawdź” pyta źródło jeszcze raz.
   Ustawienia ma tylko to, co da się ustawić: model AI (blok w menu, tu podgląd) i konta podpinane kluczem.
   Wymagania JEV dla pism i pól stoją w kodzie (asystent.py, pola_ai.py), nie tutaj. */

PC.podpiecia = (function () {
  const U = () => PC.util;
  const NAZWA = { claude: 'Claude', codex: 'Codex', wlasny: 'Własny model' };
  const MOC = { low: 'Low', medium: 'Medium', high: 'High', xhigh: 'XHigh', max: 'Max', ultra: 'Ultra' };
  let dane = null;        // {podpiety: czy jest klucz JEV, ai}
  let blad = '';
  let fakt = {};          // {podpiete, konto}
  let cv = {};            // Canva: {klucze, id, polaczone, powrot}
  let gm = {};            // Gmail: {polaczone, adres, nazwa}
  let fz = {};            // Formularze Google: {polaczone, konto}
  let fb = {};            // Facebook: {klucze, id, polaczone, strona, strony, powrot}
  let wd = {};            // wiedza marki: {foldery, pamiec, jestPamiec, pliki}
  const testy = {};       // id podpięcia -> {stan: 'trwa'|'ok'|'blad', opis, html, dla: ustawienia, przy których sprawdzono}
  let zegar = 0;
  let przewin = '';
  let miejsce = null;     // element, w którym stoją karty

  /* „Jak połączyć” ma ten sam układ na każdej karcie: ponumerowane kroki, polecenia i adresy z guzikiem „Kopiuj” */
  const doKopii = (t) => '<span class="pd__polecenie"><code data-bez-tlumaczenia dir="ltr">' + U().esc(t) + '</code><button type="button" class="btn btn--maly" data-pd-kopiuj="' + U().esc(t) + '">Kopiuj</button></span>';
  const lacze = (adres, napis) => ' <a class="btn btn--maly" href="' + adres + '" target="_blank" rel="noopener">' + napis + '</a>';
  const jakPolaczyc = (srodek, otwarte) => '<details class="pd__kroki"' + (otwarte ? ' open' : '') + '><summary>Jak połączyć</summary>' + srodek + '</details>';
  const kroki = (lista, otwarte) => jakPolaczyc('<ol><li>' + lista.join('</li><li>') + '</li></ol>', otwarte);
  const terminal = (win) => win ? 'Otwórz PowerShell: kliknij Start, wpisz PowerShell i naciśnij Enter.' : 'Otwórz Terminal: naciśnij Command i spację, wpisz Terminal i naciśnij Enter.';
  const WKLEJ = '<span>Skopiuj to polecenie, wklej je w tym oknie i naciśnij Enter:</span>';

  const marka = () => { const p = PC.store.stan().profil || {}; return [p.skrot, p.nazwa]; };
  const doWiedzy = (tresc) => fetch('/api/wiedza', tresc ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ marka: marka() }, tresc)) } : { cache: 'no-store' })
    .then((r) => r.json()).then((d) => { if (!d.ok) throw new Error(d.blad || 'Nie udało się.'); return d; });
  /* co bohater ma w plikach; „html”, bo liczby stoją osobno od napisów do tłumaczenia */
  const stanWiedzy = (p) => !p ? '' : p.trwa ? '<span>Układam tematy</span> ' + p.gotowe + '/' + p.wszystkich : '<span>Tematy:</span> ' + p.tematow + (p.kiedy ? ' · ' + U().fmtData(p.kiedy) : '');

  const PODPIECIA = [
    { id: 'wiedza', nazwa: 'Wiedza marki', zrodlo: 'Dokumenty z Twoich folderów i notatki Claude',
      doCzego: 'Bohater odpowiada też na pytania o to, czego nie ma w panelu. Układa dokumenty w tematy ze spisem i dopisuje to, co powiesz mu w rozmowie.', gdzie: 'Rozmowa z bohaterem',
      srodek: () => '<div class="pd__fakt">' + ((wd.foldery || []).length ? '<ul class="wd__lista">' + wd.foldery.map((f) => '<li><b data-bez-tlumaczenia title="' + U().esc(f.adres) + '">' + U().esc(f.nazwa) + '</b><span class="male">' + (f.jest ? '<span>Pliki:</span> ' + f.plikow : 'Nie ma takiego folderu') +
          '</span><button class="btn btn--maly btn--cichy" data-wd-usun="' + U().esc(f.adres) + '">Usuń</button></li>').join('') + '</ul>' : '') +
        (wd.jestPamiec ? '<label class="wd__pamiec"><input type="checkbox" id="wd-pamiec"' + (wd.pamiec ? ' checked' : '') + '>Pamięć Claude o tej marce</label>' : '') +
        '<div><button class="btn' + ((wd.foldery || []).length ? '' : ' btn--glowny') + '" id="wd-dodaj">Dodaj folder</button>' +
        (wd.pliki && wd.pliki.tematow ? ' <button class="btn" id="wd-otworz">Otwórz pliki</button>' : '') + ((wd.foldery || []).length || wd.pamiec ? ' <button class="btn btn--cichy" id="wd-uloz"' + (wd.pliki && wd.pliki.trwa ? ' disabled' : '') + '>Odśwież tematy</button>' : '') + '</div>' +
        '<p class="male przygaszone">Foldery z umowami i archiwa są pomijane. Fragmenty pasujące do tematu idą do modelu AI, telefony, maile i numery kont nie.</p></div>',
      gotowe: () => !!((wd.foldery || []).length || wd.pamiec), dla: () => JSON.stringify([wd.foldery, wd.pamiec, wd.pliki]),
      test: () => doWiedzy().then((d) => { wd = d; return { ok: !(d.pliki.blad && !d.pliki.trwa), html: d.pliki.blad && !d.pliki.trwa ? U().esc(d.pliki.blad) : stanWiedzy(d.pliki) }; }) },
    { id: 'jev', nazwa: 'JEV', zrodlo: 'Twoje konto w TypeSafe AI',
      doCzego: 'Ocenia, czy tekst od AI spełnia wymagania i trzyma się danych, oraz odsiewa nabory, które nie pasują. Oceniany tekst razem z danymi turnieju i profilu idzie do TypeSafe.', gdzie: 'Patronaty i wnioski, Profil, Konkursy, Regulamin, Strona i wyniki',
      srodek: () => '<div class="pd__fakt">' + kroki(['<span>Otwórz konsolę TypeSafe i zaloguj się.</span>' + lacze('https://console.typesafe.ai/', 'Otwórz'),
        'W części API Keys utwórz nowy klucz i skopiuj go.', 'Wklej klucz niżej i zapisz.']) + '<label>Klucz API<input type="password" id="jev-klucz" autocomplete="off" placeholder="' + (dane.podpiety ? 'zapisany, wklej nowy, żeby zmienić' : '') + '"></label>' +
        '<div><button class="btn' + ' btn--glowny' + '" id="jev-zapisz">' + (dane.podpiety ? 'Zapisz' : 'Podepnij') + '</button>' +
        (dane.podpiety ? ' <button class="btn btn--cichy" id="jev-odlacz">Odłącz</button>' : ' <a class="btn btn--cichy" href="https://console.typesafe.ai/" target="_blank" rel="noopener">Pobierz klucz</a>') + '</div></div>',
      gotowe: () => dane.podpiety, dla: () => String(!!dane.podpiety),
      test: () => !dane.podpiety ? Promise.resolve({ ok: false, opis: 'Brak klucza' }) : doJev({ akcja: 'test' }).then((d) => ({ ok: true, opis: d.opis }), (e) => ({ ok: false, opis: e.message })) },
    { id: 'fakturownia', nazwa: 'Fakturownia', zrodlo: 'Twoje konto w fakturownia.pl',
      doCzego: 'Lista faktur z zakładki Faktury, pobieranie PDF i wystawianie dokumentów bez wychodzenia z panelu.', gdzie: 'Umowy i faktury',
      srodek: () => {
        const u = U();
        return '<div class="pd__fakt">' + kroki(['<span>Zaloguj się w Fakturowni.</span>' + lacze('https://app.fakturownia.pl/login', 'Otwórz'),
          'Nazwa konta to początek adresu, przed „.fakturownia.pl”. Wpisz ją niżej.', 'Wejdź w Ustawienia → Ustawienia konta → Integracja i skopiuj „Kod autoryzacyjny API”.', 'Wklej kod niżej i zapisz.']) +
          '<label>Nazwa konta<span><input type="text" id="fk-konto" autocomplete="off" placeholder="mojafundacja" value="' + u.esc(fakt.konto || '') + '">.fakturownia.pl</span></label>' +
          '<label>Kod autoryzacyjny API<input type="password" id="fk-kod" autocomplete="off" placeholder="' + (fakt.podpiete ? 'zapisany, wklej nowy, żeby zmienić' : 'Ustawienia konta → Integracja') + '"></label>' +
          '<div><button class="btn btn--glowny" id="fk-zapisz">' + (fakt.podpiete ? 'Zapisz' : 'Podepnij') + '</button>' +
          (fakt.podpiete ? ' <button class="btn btn--cichy" id="fk-odlacz">Odłącz</button>' : '') + '</div></div>';
      },
      gotowe: () => fakt.podpiete, dla: () => fakt.konto || '',
      test: () => PC.widoki.faktury.zapytaj('?lista=1&okres=this_year').then((d) => ({ ok: true, opis: 'Faktur w tym roku: ' + d.faktury.length + (d.wiecej ? '+' : '') }))
        .catch((e) => ({ ok: false, opis: e.message })) },
    { id: 'canva', nazwa: 'Canva', zrodlo: 'Twoje konto w canva.com',
      doCzego: 'Zaproszenie, plakat, regulamin, harmonogram i organizer otwierają się jako nowy projekt na Twoim koncie, gotowy do poprawiania.', gdzie: 'Zaproszenie, Social media, Regulamin, Harmonogram, Organizer',
      srodek: () => {
        const u = U();
        const sz = cv.szablony || {};
        return '<div class="pd__fakt">' + [['1', 'Szablon zaproszenia: 1 dzień'], ['2', 'Szablon zaproszenia: 2 dni'], ['3', 'Szablon zaproszenia: 3 dni i więcej'], ['plakat', 'Plakat: pusty projekt 1080 × 1350 px']].map((w) => { const a = sz[w[0]] ? 'https://www.canva.com/design/' + sz[w[0]] + '/edit' : '';
          return '<label>' + w[1] + '<span><input type="url" data-cv-szablon="' + w[0] + '" autocomplete="off" placeholder="https://www.canva.com/design/…" value="' + a + '">' + (a ? '<a class="btn btn--maly" target="_blank" rel="noopener" href="' + a + '">Otwórz</a>' : '') + '</span></label>'; }).join('') +
          jakPolaczyc('<ol><li>Włącz w Canvie logowanie dwuetapowe (MFA). Bez niego Canva nie da dostępu.</li>' +
          '<li>Wejdź na <a href="https://www.canva.com/developers/apps" target="_blank" rel="noopener">canva.com/developers</a> i utwórz aplikację, w której użytkownicy logują się za pomocą Canvy.</li><li>W zakładce Outside Canva kliknij „Start integrating”.</li>' +
          '<li>W zakresach zaznacz <code>design:content</code> z prawem zapisu.</li><li>Jako adres powrotu wklej ' + doKopii(cv.powrot || '') + '</li><li>Skopiuj Client ID, wygeneruj Client secret i wklej oba niżej.</li></ol>') +
          '<label>Client ID<input type="text" id="cv-id" autocomplete="off" value="' + u.esc(cv.id || '') + '"></label>' +
          '<label>Client secret<input type="password" id="cv-sekret" autocomplete="off" placeholder="' + (cv.klucze ? 'zapisany, wklej nowy, żeby zmienić' : '') + '"></label>' +
          '<div><button class="btn' + (cv.polaczone ? '' : ' btn--glowny') + '" id="cv-polacz">' + (cv.polaczone ? 'Połącz ponownie' : 'Połącz z Canvą') + '</button>' +
          (cv.klucze ? ' <button class="btn btn--cichy" id="cv-odlacz">Odłącz</button>' : '') + '</div></div>';
      },
      gotowe: () => cv.klucze || Object.keys(cv.szablony || {}).length > 0, dla: () => (cv.id || '') + '|' + !!cv.polaczone,
      test: () => PC.dokument.canva({ akcja: 'test' }).then((d) => ({ ok: true, opis: d.opis }), (e) => ({ ok: false, opis: e.message })) },
    { id: 'gmail', nazwa: 'Gmail', zrodlo: 'Connector Gmail na Twoim koncie Claude',
      doCzego: 'Wysyła maile ze ścieżki: z guzika albo sam, w ustawionym dniu i o godzinie. Automat działa, gdy komputer i panel są włączone.', gdzie: 'Mailing',
      srodek: () => '<div class="pd__fakt">' + kroki(['Najpierw podepnij Claude w karcie Model AI.', '<span>Otwórz listę connectorów w Claude, wybierz Gmail i połącz go.</span>' + lacze('https://claude.ai/settings/connectors', 'Otwórz'),
        'Zaloguj się na konto Google, z którego wysyłasz maile, i zezwól na dostęp.', 'Wróć tutaj i kliknij „Połącz”.']) + '<div>' + (gm.polaczone ? '<button class="btn btn--cichy" id="gm-odlacz">Odłącz</button>'
        : '<button class="btn btn--glowny" id="gm-polacz">Połącz</button>') + '</div></div>',
      gotowe: () => gm.polaczone, dla: () => String(!!gm.polaczone),
      test: () => gm.polaczone ? PC.poczta.zapytaj({ akcja: 'test' }).then((d) => ({ ok: true, opis: d.opis }), (e) => ({ ok: false, opis: e.message })) : Promise.resolve({ ok: false, opis: 'Konto niepołączone' }) },
    { id: 'formularze', nazwa: 'Formularze Google', zrodlo: 'Twoje konto Google',
      doCzego: 'Tworzy formularze zgłoszeniowe dla trenerów i pobiera ich odpowiedzi do listy zespołów.', gdzie: 'Zapisy',
      srodek: () => '<div class="pd__fakt">' + jakPolaczyc(PC.formularze.polaczHTML()) + (fz.polaczone ? '<div><button class="btn btn--cichy" id="fz-odlacz">Odłącz</button></div>' : '') + '</div>',
      gotowe: () => fz.polaczone, dla: () => String(!!fz.polaczone),
      test: () => fz.polaczone ? PC.formularze.zapytaj({ akcja: 'test' }).then((d) => ({ ok: true, opis: d.opis }), (e) => ({ ok: false, opis: e.message })) : Promise.resolve({ ok: false, opis: 'Konto niepołączone' }) },
    { id: 'facebook', grupa: 'Media społecznościowe', nazwa: 'Facebook', zrodlo: 'Twoja strona na Facebooku',
      doCzego: 'Posty z kalendarza komunikacji planujesz na stronie turnieju jednym kliknięciem. Facebook publikuje je o wybranej godzinie.', gdzie: 'Social media',
      srodek: () => {
        const u = U();
        return '<div class="pd__fakt">' + jakPolaczyc('<ol><li>Wejdź na <a href="https://developers.facebook.com/apps" target="_blank" rel="noopener">developers.facebook.com</a> kontem, które zarządza stroną turnieju, i utwórz aplikację do zarządzania stroną.</li>' +
          '<li>Dodaj uprawnienia <code>pages_show_list</code>, <code>pages_read_engagement</code> i <code>pages_manage_posts</code>.</li>' +
          '<li>W ustawieniach logowania przez Facebooka wklej adres powrotu ' + doKopii(fb.powrot || '') + '</li>' +
          '<li>Z ustawień podstawowych skopiuj identyfikator aplikacji i klucz tajny, wklej je niżej.</li><li>Po połączeniu przełącz aplikację w tryb publiczny. W trybie deweloperskim posty widzisz tylko Ty.</li></ol>') + (fb.polaczone ? '<label>Strona, na której publikujesz<select id="fb-strona">' + fb.strony.map((s) => '<option value="' + u.esc(s.id) + '"' + (s.id === fb.strona ? ' selected' : '') + '>' + u.esc(s.nazwa) + '</option>').join('') + '</select></label>' : '') +
          '<label>Identyfikator aplikacji<input type="text" id="fb-id" autocomplete="off" inputmode="numeric" value="' + u.esc(fb.id || '') + '"></label>' +
          '<label>Klucz tajny aplikacji<input type="password" id="fb-sekret" autocomplete="off" placeholder="' + (fb.klucze ? 'zapisany, wklej nowy, żeby zmienić' : '') + '"></label>' +
          '<div><button class="btn' + (fb.polaczone ? '' : ' btn--glowny') + '" id="fb-polacz">' + (fb.polaczone ? 'Połącz ponownie' : 'Połącz z Facebookiem') + '</button>' +
          (fb.klucze ? ' <button class="btn btn--cichy" id="fb-odlacz">Odłącz</button>' : '') + '</div></div>';
      },
      gotowe: () => fb.klucze, dla: () => (fb.id || '') + '|' + (fb.strona || ''),
      test: () => fb.polaczone ? PC.facebook.zapytaj({ akcja: 'test' }).then((d) => ({ ok: true, opis: d.opis }), (e) => ({ ok: false, opis: e.message }))
        : Promise.resolve({ ok: false, opis: fb.klucze ? 'Klucze zapisane, konto jeszcze niepołączone' : 'Konto niepołączone' }) },
  ];

  function wczytaj(root) {
    doWiedzy().then((d) => { wd = d; }, () => { wd = {}; }).then(() => fetch('/api/jev-klucz', { cache: 'no-store' }))
      .then((r) => r.json())
      .then((d) => PC.widoki.faktury.zapytaj('').then((f) => { fakt = f; }, () => { fakt = {}; }).then(() => PC.dokument.canva()).then((c) => { cv = c; }, () => { cv = {}; }).then(() => PC.facebook.zapytaj()).then((f) => { fb = f; }, () => { fb = {}; }).then(() => PC.poczta.zapytaj()).then((g) => { gm = g; }, () => { gm = {}; }).then(() => PC.formularze.zapytaj()).then((x) => { fz = x; }, () => { fz = {}; }).then(() => d))
      .then((d) => { if (!d.ok) throw new Error(d.blad || 'brak danych'); dane = d; blad = ''; rysuj(root); })
      .catch((e) => { dane = null; blad = 'Serwer panelu nie odpowiada (' + e.message + '). Uruchom panel przez start.command.'; rysuj(root); });
  }

  function doJev(tresc) {
    return fetch('/api/jev-klucz', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(tresc) })
      .then((r) => r.json()).then((d) => { if (!d.ok) throw new Error(d.blad || 'Nie udało się.'); return d; });
  }

  function stanHTML(id) {
    const u = U();
    const t = testy[id];
    if (!t) return '<span class="male przygaszone">niepodpięte</span>';
    if (t.stan === 'trwa') return '<span class="male przygaszone">sprawdzam…</span>';
    return u.znacznik(t.stan === 'ok' ? 'działa' : 'nie działa', t.stan === 'ok' ? 'zielony' : 'czerwony') +
      ' <span class="male">' + (t.html || u.esc(t.opis || '')) + '</span>';
  }

  function kartaHTML(x, srodek) {
    const u = U();
    return '<div class="karta pd__karta" data-karta="' + (x.id || '') + '"><div class="karta__naglowek"><h2>' + u.esc(x.nazwa) + '</h2>' +
      (x.test ? '<button class="btn btn--maly" data-test="' + x.id + '">Sprawdź</button>' : '') + '</div>' +
      '<p class="opis">' + u.esc(x.doCzego) + '</p>' +
      '<dl class="pd__dl"><dt>Źródło</dt><dd>' + u.esc(x.zrodlo) + '</dd><dt>Używa</dt><dd>' + u.esc(x.gdzie) + '</dd>' +
      (x.test ? '<dt>Stan</dt><dd data-stan="' + x.id + '">' + stanHTML(x.id) + '</dd>' : '') + '</dl><div class="pd__srodek">' + (srodek || '') + '</div></div>';
  }

  /* co skopiować i gdzie wkleić, żeby zalogować Claude albo Codex; polecenia daje ai.py pod ten komputer */
  function polecenia(d) {   /* serwer sprzed tej funkcji nie podaje poleceń: pełna instalacja i logowanie */
    const win = /win/i.test(navigator.platform || ''), cl = d === 'claude';
    return win ? { system: 'win', instaluj: cl ? 'irm https://claude.ai/install.ps1 | iex' : 'irm https://chatgpt.com/codex/install.ps1 | iex',
      zaloguj: cl ? '& "$env:USERPROFILE\\.local\\bin\\claude.exe" auth login' : '& "$env:LOCALAPPDATA\\Programs\\OpenAI\\Codex\\bin\\codex.exe" login' }
      : { system: 'mac', instaluj: cl ? 'curl -fsSL https://claude.ai/install.sh | bash' : 'curl -fsSL https://chatgpt.com/codex/install.sh | sh', zaloguj: cl ? '~/.local/bin/claude auth login' : '~/.local/bin/codex login' };
  }

  function krokiHTML(d, p, otwarte) {
    return kroki([terminal(p.system === 'win'), WKLEJ + doKopii(p.instaluj || p.zaloguj)]
      .concat(p.instaluj ? ['<span>Poczekaj na koniec instalacji. Potem skopiuj i wklej w tym samym oknie drugie polecenie i naciśnij Enter:</span>' + doKopii(p.zaloguj)] : [])
      .concat(['Zaloguj się w przeglądarce, która się otworzy.', '<span>Wróć tutaj i kliknij „Sprawdź”.</span> <button type="button" class="btn btn--maly" data-pd-swiezo="' + d + '">Sprawdź</button>']), otwarte);
  }

  /* własny model: trzy najczęstsze serwery */
  function krokiWlasny() {
    const win = /win/i.test(navigator.platform || '');
    return jakPolaczyc('<strong>Ollama</strong><ol><li>' + ['<span>Pobierz program Ollama, zainstaluj go i otwórz.</span>' + lacze('https://ollama.com/download', 'Pobierz'),
      'W ustawieniach Ollamy przesuń „Context length” na 32k.', terminal(win), WKLEJ + doKopii('ollama pull qwen3:14b') + '<span>Model zajmuje 9,3 GB.</span>', '<span>Wklej niżej adres serwera:</span>' + doKopii('http://localhost:11434/v1'),
      '<span>Wklej niżej nazwę modelu i zapisz:</span>' + doKopii('qwen3:14b')].join('</li><li>') + '</li></ol>' +
      '<strong>LM Studio</strong><ol><li>' + ['<span>Pobierz LM Studio i pobierz w nim model.</span>' + lacze('https://lmstudio.ai/download', 'Pobierz'), 'W zakładce Developer włącz „Start server”.',
      '<span>Wklej niżej adres serwera:</span>' + doKopii('http://localhost:1234/v1'), 'Wpisz niżej nazwę modelu i zapisz.'].join('</li><li>') + '</li></ol>' +
      '<strong>OpenRouter</strong><ol><li>' + ['<span>Zaloguj się, utwórz klucz API i wklej go niżej.</span>' + lacze('https://openrouter.ai/keys', 'Otwórz'), '<span>Wklej niżej adres serwera:</span>' + doKopii('https://openrouter.ai/api/v1'),
      'Wpisz niżej nazwę modelu i zapisz.'].join('</li><li>') + '</li></ol>');
  }

  function rysuj(root) {
    const u = U();
    if (!dane && !blad) { root.innerHTML = '<div class="karta"><p class="opis">Wczytuję podpięcia…</p></div>'; return wczytaj(root); }
    if (!dane) { root.innerHTML = '<div class="karta"><p class="profil__blad">' + u.esc(blad) + '</p></div>'; return; }

    const ai = dane.ai || {}, ust = ai.ustawienia || {}, konto = ai.konto || {};

    /* model AI: podgląd, wybór zostaje w bloku w menu */
    let html = '<div class="pd">';
    html += kartaHTML({ nazwa: 'Model AI', zrodlo: 'Claude Code albo Codex na Twoim koncie',
      doCzego: 'Pisze pisma, propozycje przy polach profilu i teksty do postów.', gdzie: 'Patronaty i wnioski, Profil, Magazyn' },
      '<div class="pd__programy">' + ['claude', 'codex'].map((d) => {   /* własny model ma osobną kartę niżej */
        const kk = konto[d] || {};
        const dziala = kk.jest && kk.zalogowany;
        return '<div class="pd__program' + (ust.dostawca === d ? ' pd__program--on' : '') + '"><strong>' + NAZWA[d] + '</strong> ' +
          u.znacznik(dziala ? (ust.dostawca === d ? 'odpowiada' : 'gotowy') : 'niepodpięty', dziala ? 'zielony' : 'czerwony') +
          (dziala ? '<span class="male">' + u.esc(kk.opis || '') + '</span>' : '') +
          (dziala ? '<span class="male przygaszone">' + u.esc(((ai.modele || {})[d] || []).filter((m) => m.id === (ust[d] || {}).model).map((m) => m.nazwa)[0] || (ust[d] || {}).model || 'model zadania') +
            ' · ' + (MOC[(ust[d] || {}).moc] || '') + '</span>' : '') +
          krokiHTML(d, (ai.podpiecie || {})[d] || polecenia(d), !dziala && (d === 'claude' || ust.dostawca === d)) + '</div>';
      }).join('') + '</div><p class="male przygaszone">Program, model i moc wybierasz w bloku Model AI w menu.' +
      (ust.dostawca === 'codex' ? ' Przy Codex treść idzie do OpenAI.' : '') + '</p>');

    /* własny model: Ollama, LM Studio, OpenRouter i każdy inny serwer zgodny z OpenAI */
    const wl = ust.wlasny || {}, lista = ((ai.modele || {}).wlasny || []).map((m) => m.id);
    if (ust.wlasny) html += kartaHTML({ id: 'wlasny', nazwa: 'Własny model', zrodlo: 'Ollama, LM Studio, OpenRouter albo inny serwer zgodny z OpenAI',
      doCzego: 'Zastępuje Claude i Codex. Treść idzie tylko pod Twój adres. Szukanie w internecie zostaje w Claude i Codex.', gdzie: 'Cały panel' },
      '<div class="pd__fakt">' + krokiWlasny() + '<label>Adres serwera<input type="text" id="wl-adres" autocomplete="off" spellcheck="false" list="wl-adresy" placeholder="http://localhost:11434/v1" value="' + u.esc(wl.adres || '') + '"></label>' +
      '<datalist id="wl-adresy"><option value="http://localhost:11434/v1">Ollama</option><option value="http://localhost:1234/v1">LM Studio</option><option value="https://openrouter.ai/api/v1">OpenRouter</option></datalist>' +
      '<label>Klucz API, jeśli serwer go wymaga<input type="password" id="wl-klucz" autocomplete="off" placeholder="' + (ai.klucz ? 'zapisany, wklej nowy, żeby zmienić' : '') + '"></label>' +
      '<label>Model<input type="text" id="wl-model" autocomplete="off" spellcheck="false" list="wl-modele" placeholder="' + u.esc(lista[0] || 'np. qwen3:14b') + '" value="' + u.esc(wl.model || '') + '"></label>' +
      '<datalist id="wl-modele">' + lista.map((m) => '<option value="' + u.esc(m) + '">').join('') + '</datalist>' +
      '<div><button class="btn btn--glowny" id="wl-zapisz">' + (wl.adres ? 'Zapisz' : 'Podepnij') + '</button>' +
      (wl.adres ? ' <button class="btn btn--cichy" id="wl-odlacz">Odłącz</button>' : '') + '</div></div>');

    const karty = (l) => l.map((x) => kartaHTML(x, x.srodek && x.srodek())).join('');
    html += karty(PODPIECIA.filter((x) => !x.grupa)) + '</div>' + (PODPIECIA.some((x) => x.grupa) ? '<h2 class="pd__grupa">Media społecznościowe</h2><div class="pd">' + karty(PODPIECIA.filter((x) => x.grupa)) + '</div>' : '');
    root.innerHTML = html;
    if (przewin) { root.querySelector('[data-karta="' + przewin + '"]').scrollIntoView({ block: 'center' }); przewin = ''; }

    /* po podpięciu własny model od razu odpowiada w panelu, jeśli serwer działa */
    const doAI = (tresc) => fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(tresc) })
      .then((r) => r.json()).then((d) => { if (d.blad) throw new Error(d.blad); dane.ai = d; return d; });
    const wlz = root.querySelector('#wl-zapisz'), wlo = root.querySelector('#wl-odlacz'), poAI = () => { rysuj(root); if (PC.odswiezModelAI) PC.odswiezModelAI(); };
    if (wlz) wlz.onclick = () => {
      const adres = root.querySelector('#wl-adres').value.trim();
      if (!adres) { U().toast('Wpisz adres serwera.', 'blad'); return; }
      wlz.disabled = true;
      doAI({ wlasny: { adres: adres, klucz: root.querySelector('#wl-klucz').value, model: root.querySelector('#wl-model').value } }).then((d) => {
        if (!d.konto.wlasny.zalogowany) { poAI(); U().toast(d.konto.wlasny.opis, 'blad'); return null; }
        return doAI({ dostawca: 'wlasny' }).then(() => { poAI(); U().toast('Własny model podpięty.'); });
      }).catch((e) => { wlz.disabled = false; U().toast(e.message, 'blad'); });
    };
    if (wlo) wlo.onclick = () => doAI({ wlasny: { adres: '', model: '' } }).then(() => { poAI(); U().toast('Własny model odłączony.'); }).catch((e) => U().toast(e.message, 'blad'));

    const zJev = (tresc, komunikat) => doJev(tresc).then((d) => {
      dane.podpiety = d.podpiety; delete testy.jev; rysuj(root); U().toast(komunikat);
    }).catch((e) => U().toast(e.message, 'blad'));
    root.querySelector('#jev-zapisz').onclick = (e) => {
      const b = e.target; b.disabled = true;
      zJev({ akcja: 'podepnij', klucz: root.querySelector('#jev-klucz').value }, 'JEV podpięty.').then(() => { b.disabled = false; });
    };
    const jo = root.querySelector('#jev-odlacz');
    if (jo) jo.onclick = () => zJev({ akcja: 'odlacz' }, 'JEV odłączony.');

    const zmienWiedze = (tresc, b) => { if (b) b.disabled = true; return doWiedzy(tresc).then((d) => { wd = d; delete testy.wiedza; rysuj(root); pilnuj(); }).catch((e) => { U().toast(e.message, 'blad'); rysuj(root); }); };
    /* tematy układają się w tle kilka minut, więc karta sama pokazuje postęp */
    const pilnuj = () => { clearTimeout(zegar); if (wd.pliki && wd.pliki.trwa) zegar = setTimeout(() => { if (!document.body.contains(root) || !root.querySelector('#wd-dodaj')) return; doWiedzy().then((d) => { wd = d; const x = PODPIECIA[0];
      if (d.pliki.trwa) { testy.wiedza = { stan: 'ok', html: stanWiedzy(d.pliki), dla: x.dla() }; root.querySelector('[data-stan="wiedza"]').innerHTML = stanHTML('wiedza'); } else { delete testy.wiedza; rysuj(root); }
      pilnuj(); }, () => {}); }, 4000); };
    const naWd = (id, f) => { const b = root.querySelector(id); if (b) b.onclick = () => f(b); };
    naWd('#wd-dodaj', (b) => zmienWiedze({ akcja: 'dodaj' }, b));
    naWd('#wd-otworz', () => doWiedzy({ akcja: 'otworz' }).catch((e) => U().toast(e.message, 'blad')));
    naWd('#wd-uloz', (b) => zmienWiedze({ akcja: 'uloz' }, b));
    root.querySelectorAll('[data-wd-usun]').forEach((b) => { b.onclick = () => zmienWiedze({ akcja: 'usun', adres: b.getAttribute('data-wd-usun') }, b); });
    const wdp = root.querySelector('#wd-pamiec');
    if (wdp) wdp.onchange = () => zmienWiedze({ akcja: 'pamiec', jest: wdp.checked });
    pilnuj();

    const podepnij = (tresc, potem) => PC.widoki.faktury.zapytaj('', tresc)
      .then((f) => { fakt = f; delete testy.fakturownia; rysuj(root); potem(); }).catch((e) => U().toast(e.message, 'blad'));
    (root.querySelector('#fk-zapisz') || {}).onclick = () => podepnij({ akcja: 'podepnij', konto: root.querySelector('#fk-konto').value, kod: root.querySelector('#fk-kod').value }, () => {});
    const odl = root.querySelector('#fk-odlacz');
    if (odl) odl.onclick = () => podepnij({ akcja: 'odlacz' }, () => U().toast('Fakturownia odłączona.'));

    const doCanvy = (tresc) => PC.dokument.canva(tresc);
    const pola = root.querySelectorAll('[data-cv-szablon]');
    pola.forEach((el) => { el.onchange = () => {
      const s = {}; pola.forEach((x) => { s[x.getAttribute('data-cv-szablon')] = x.value; });
      doCanvy({ akcja: 'szablony', szablony: s }).then((c) => { cv = Object.assign(c, { powrot: cv.powrot }); rysuj(root); U().toast('Zapisane.'); }).catch((e) => U().toast(e.message, 'blad'));
    }; });
    root.querySelector('#cv-polacz').onclick = () => {
      const okno = window.open('', '_blank');      /* otwarte od razu, bo po czekaniu przeglądarka by je zablokowała */
      doCanvy({ akcja: 'zapisz', id: root.querySelector('#cv-id').value, sekret: root.querySelector('#cv-sekret').value })
        .then(() => doCanvy({ akcja: 'polacz' })).then((d) => {
          if (!okno) { U().toast('Przeglądarka zablokowała nową kartę. Zezwól na nią i kliknij jeszcze raz.', 'blad'); return; }
          okno.opener = null; okno.location.replace(d.adres);
          window.addEventListener('focus', () => doCanvy().then((c) => { cv = c; if (document.body.contains(root) && root.querySelector('#cv-polacz')) rysuj(root); }).catch(() => {}), { once: true });
        }).catch((e) => { if (okno) okno.close(); U().toast(e.message, 'blad'); });
    };
    const cvo = root.querySelector('#cv-odlacz');
    if (cvo) cvo.onclick = () => doCanvy({ akcja: 'odlacz' }).then((c) => { cv = Object.assign(c, { powrot: cv.powrot }); delete testy.canva; rysuj(root); U().toast('Canva odłączona.'); });

    const gmp = root.querySelector('#gm-polacz');
    if (gmp) gmp.onclick = () => {
      gmp.disabled = true; gmp.textContent = 'Sprawdzam…';
      PC.poczta.zapytaj({ akcja: 'polacz' }).then((g) => { gm = g; delete testy.gmail; rysuj(root); PC.poczta.sprawdz(); U().toast('Gmail połączony.'); })
        .catch((x) => { gmp.disabled = false; gmp.textContent = 'Połącz'; U().toast(x.message, 'blad'); });
    };
    const gmo = root.querySelector('#gm-odlacz');
    if (gmo) gmo.onclick = () => PC.poczta.zapytaj({ akcja: 'odlacz' }).then((g) => { gm = g; delete testy.gmail; rysuj(root); U().toast('Gmail odłączony.'); }).catch((x) => U().toast(x.message, 'blad'));

    const fzo = root.querySelector('#fz-odlacz');
    PC.formularze.podepnijPolacz(root, (x) => { fz = x; delete testy.formularze; rysuj(root); });
    if (fzo) fzo.onclick = () => PC.formularze.zapytaj({ akcja: 'odlacz' }).then((x) => { fz = x; delete testy.formularze; rysuj(root); U().toast('Formularze Google odłączone.'); }).catch((x) => U().toast(x.message, 'blad'));

    const doFb = PC.facebook.zapytaj;
    (root.querySelector('#fb-polacz') || {}).onclick = () => {
      const okno = window.open('', '_blank');
      doFb({ akcja: 'zapisz', id: root.querySelector('#fb-id').value, sekret: root.querySelector('#fb-sekret').value })
        .then(() => doFb({ akcja: 'polacz' })).then((d) => {
          if (!okno) { U().toast('Przeglądarka zablokowała nową kartę. Zezwól na nią i kliknij jeszcze raz.', 'blad'); return; }
          okno.opener = null; okno.location.replace(d.adres);
          window.addEventListener('focus', () => doFb().then((f) => { fb = f; delete testy.facebook; if (document.body.contains(root) && root.querySelector('#fb-polacz')) rysuj(root); }).catch(() => {}), { once: true });
        }).catch((e) => { if (okno) okno.close(); U().toast(e.message, 'blad'); });
    };
    const fbo = root.querySelector('#fb-odlacz');
    if (fbo) fbo.onclick = () => doFb({ akcja: 'odlacz' }).then((f) => { fb = Object.assign(f, { powrot: fb.powrot }); delete testy.facebook; rysuj(root); U().toast('Facebook odłączony.'); });
    const fbs = root.querySelector('#fb-strona');
    if (fbs) fbs.onchange = () => doFb({ akcja: 'strona', strona: fbs.value }).then((f) => { fb = Object.assign(f, { powrot: fb.powrot }); rysuj(root); }).catch((e) => U().toast(e.message, 'blad'));

    root.querySelectorAll('[data-pd-kopiuj]').forEach((b) => { b.onclick = () => u.kopiuj(b.getAttribute('data-pd-kopiuj')); });
    root.querySelectorAll('[data-pd-swiezo]').forEach((b) => { b.onclick = () => {
      const d = b.getAttribute('data-pd-swiezo'); b.disabled = true;
      fetch('/api/ai?swiezo=1', { cache: 'no-store' }).then((r) => r.json()).then((s) => {
        const k = (s.konto || {})[d] || {};
        if (!k.zalogowany) { b.disabled = false; u.toast('Jeszcze niezalogowano. Dokończ logowanie w przeglądarce.'); return; }
        dane.ai = s; rysuj(root); window.dispatchEvent(new Event('pc-model')); if (PC.odswiezModelAI) PC.odswiezModelAI();
      }).catch(() => { b.disabled = false; u.toast('Panel nie odpowiada. Uruchom go ponownie.'); });
    }; });
    root.querySelectorAll('[data-test]').forEach((b) => b.onclick = () => sprawdz(PODPIECIA.find((p) => p.id === b.getAttribute('data-test')), true));
    PODPIECIA.forEach((x) => {
      const t = testy[x.id];
      if ((!x.gotowe || x.gotowe()) && (!t || t.dla !== x.dla())) sprawdz(x, false);
    });
  }

  /* Wymienia sam stan na karcie, żeby nie skasować tego, co ktoś właśnie wpisuje obok. */
  function sprawdz(x, odNowa) {
    const dla = x.dla();
    const pokaz = (t) => {
      if (testy[x.id] && testy[x.id].dla !== dla && t.stan !== 'trwa') return;      // w międzyczasie zmienił się profil
      testy[x.id] = Object.assign(t, { dla: dla });
      const el = miejsce && miejsce.querySelector('[data-stan="' + x.id + '"]');
      if (el) el.innerHTML = stanHTML(x.id);
    };
    pokaz({ stan: 'trwa' });
    x.test(odNowa).then((w) => pokaz({ stan: w.ok ? 'ok' : 'blad', opis: w.opis, html: w.html }))
      .catch((e) => pokaz({ stan: 'blad', opis: 'Serwer panelu nie odpowiada (' + e.message + ').' }));
  }

  return {
    /* doKarty: id podpięcia, do którego przewinąć, np. z zakładki Faktury */
    render: (root, doKarty) => { miejsce = root; przewin = doKarty || ''; dane = null; blad = ''; rysuj(root); }
  };
})();
