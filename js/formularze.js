/* Formularze zgłoszeniowe: podzakładka w Zapisach. Najpierw połączenie z kontem Google, potem jedno kliknięcie zakłada formularz
   z gotowymi pytaniami (formularze.py) i otwiera go w Google. Pytania zmienia się już tam, a panel czyta je razem z odpowiedziami
   i dopisuje zgłoszenia do listy zespołów. Formularz należy do turnieju:
   {id, turniejId, rodzaj, tytul, opis, pola: [{id, kod, etykieta, typ, wymagane, opcje, item}], google: {id, link, edycja},
    zamkniety, odpowiedzi: [{id, kiedy, dane, sprawdz}]}. Bez `google` to szkic, z którego powstanie formularz.
   `kod` mówi, dokąd trafia odpowiedź. Pytania dopisane w Google kodu nie mają i zostają w tabeli odpowiedzi. */

window.PC = window.PC || {};

PC.formularze = (function () {
  const U = () => PC.util;
  const S = () => PC.store;
  const RODZAJE = { rejestracyjny: 'Rejestracyjny', ilosciowy: 'Ilościowy', inny: 'Własny' };
  const LINK = { rejestracyjny: 'linkRejestracji', ilosciowy: 'linkFormularza' };

  let wybrany = '';           // id otwartego formularza
  let konto = null;           // {polaczone, konto}; null = jeszcze nie wiadomo
  let trwa = '';              // rodzaj formularza, który właśnie powstaje w Google
  let bladKonta = '';
  const sprawdzone = {};      // id formularza -> kiedy ostatnio pytaliśmy o odpowiedzi

  function zapytaj(tresc) {
    return fetch('/api/formularze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(tresc || {}) })
      .then((r) => r.json()).then((d) => {
        if (!d.ok) throw new Error(d.blad || 'Formularze Google nie odpowiadają.');
        if (d.polaczone !== undefined) konto = d;
        return d;
      });
  }

  const daj = (id) => (S().stan().formularze || []).find((f) => f.id === id);
  const turnieju = (id) => (S().stan().formularze || []).filter((f) => f.turniejId === id);

  /* ---------- wzory ---------- */

  function pytaniePobytu() { return { id: U().uid('pyt'), kod: 'przyjazd', etykieta: 'Forma uczestnictwa', typ: 'wybor', wymagane: true, opcje: ['Bez noclegu', 'Od piątku', 'Od soboty'], item: '' }; }

  function wzor(t, rodzaj) {
    const u = U();
    const p = (kod, etykieta, typ, wymagane, opcje) => ({ id: u.uid('pyt'), kod, etykieta, typ: typ || 'tekst', wymagane: !!wymagane, opcje: opcje || [], item: '' });
    const noce = PC.dni.nocuje(t);
    const pola = rodzaj === 'rejestracyjny' ? [p('klub', 'Nazwa zespołu', 'tekst', true), p('miejscowosc', 'Miejscowość klubu', 'tekst', true), p('trener', 'Imię i nazwisko trenera', 'tekst', true), p('email', 'Adres e-mail', 'email', true),
      p('telefon', 'Numer telefonu', 'telefon', true)].concat(noce ? [pytaniePobytu()] : [],
      [p('liczbaZawodnikow', 'Liczba zawodników', 'liczba', true), p('liczbaSztabu', 'Liczba osób ze sztabu', 'liczba', true), p('faktura', 'Czy wystawić fakturę?', 'wybor', true, ['Tak', 'Nie']),
        p('daneFaktury', 'Dane do faktury', 'akapit'), p('notatki', 'Uwagi', 'akapit')])
      : rodzaj === 'ilosciowy' ? [p('klub', 'Nazwa zespołu', 'tekst', true), p('email', 'Adres e-mail', 'email', true), p('liczbaZawodnikow', 'Liczba zawodników', 'liczba', true),
        p('liczbaSztabu', 'Liczba osób ze sztabu', 'liczba', true), p('kierowca', 'Czy przyjeżdża z Wami kierowca?', 'wybor', true, ['Tak', 'Nie']), p('zawodnicy', 'Lista zawodników: imię i nazwisko, numer na koszulce, każdy w osobnym wierszu', 'akapit'), p('notatki', 'Uwagi', 'akapit')]
        : [p('', 'Nazwa zespołu', 'tekst', true)];
    return { turniejId: t.id, rodzaj, tytul: { rejestracyjny: 'Zgłoszenie: ', ilosciowy: 'Liczba osób: ', inny: 'Ankieta: ' }[rodzaj] + (t.nazwa || 'turniej'),
      opis: [u.fmtZakres(t.dataOd, t.dataDo), t.miejsce].filter(Boolean).join(', '), pola, google: null, zamkniety: false, odpowiedzi: [] };
  }

  /* ---------- odpowiedzi ---------- */

  /* Odpowiedź z Google w układzie, który zna lista zespołów. Czego nie było w formularzu, zostaje puste i nic nie kasuje. */
  function wiersz(f, o) {
    const v = {};
    f.pola.forEach((p) => { if (p.kod && p.item) v[p.kod] = String(o.dane[p.item] || '').trim(); });
    const liczba = (x) => { const m = /\d+/.exec(x || ''); return m ? Number(m[0]) : null; };
    return { klub: v.klub || '', miejscowosc: v.miejscowosc || '', email: v.email || '', trener: v.trener || '', telefon: v.telefon || '', grupa: '', notatki: v.notatki || '',
      przyjazd: ['Bez noclegu', 'Od piątku', 'Od soboty'].indexOf(v.przyjazd) > -1 ? v.przyjazd : '',
      liczbaZawodnikow: liczba(v.liczbaZawodnikow), liczbaSztabu: liczba(v.liczbaSztabu), kierowca: v.kierowca ? /^tak/i.test(v.kierowca) : null,
      zawodnicy: PC.zawodnicy.parsuj(v.zawodnicy),
      daneFaktury: /^nie/i.test(v.faktura || '') ? '' : v.daneFaktury || '' };
  }

  /* Pewne zgłoszenia wchodzą same. Pytamy, gdy nazwa tylko przypomina zespół z listy, gdy ten sam trener zgłasza drugą drużynę
     i gdy formularz ilościowy przyszedł od kogoś, kogo na liście nie ma. */
  function przyjmij(f, nowe) {
    const s = S(), u = U(), z = PC.widoki.zespoly;
    let ile = 0;
    nowe.forEach((o) => {
      if (f.odpowiedzi.some((x) => x.id === o.id)) return;
      f.odpowiedzi.push(o); ile++;
      if (f.rodzaj === 'inny') return;
      const w = wiersz(f, o), d = z.dopasuj(w, s.zespolyTurnieju(f.turniejId)), il = f.rodzaj === 'ilosciowy';
      const inna = d.zespol && u.klucz(d.zespol.klub) !== u.klucz(w.klub);
      const pewne = !w.klub ? false : d.zespol ? d.pewne && !(inna && !il && d.zespol.deklaracjaPoczatkowa) : !il && !s.zespolyTurnieju(f.turniejId).some((x) => podobne(x.klub, w.klub));
      if (pewne) z.uzupelnij(s.stan(), [{ wiersz: w, zespol: d.zespol }], il, f.turniejId);
      else o.sprawdz = true;
    });
    return ile;
  }
  const podobne = (a, b) => { const x = U().klucz(a), y = U().klucz(b); return !!x && !!y && (x.indexOf(y) > -1 || y.indexOf(x) > -1); };

  /* Pytania i tytuł zmienione w Google. Pytanie rozpoznajemy po numerze, więc po zmianie treści odpowiedź nadal trafia, gdzie trzeba.
     Usunięte zostaje w tabeli tylko wtedy, gdy ktoś już na nie odpowiedział. */
  function zGoogle(f, d) {
    if (!Array.isArray(d.pytania)) return false;
    const przed = JSON.stringify([f.tytul, f.pola, f.zamkniety]);
    const pola = d.pytania.map((q) => Object.assign({ id: U().uid('pyt'), kod: '', typ: 'tekst', item: q.item }, f.pola.find((p) => p.item === q.item), { etykieta: q.etykieta }));
    f.pola = pola.concat(f.pola.filter((p) => p.item && !pola.some((q) => q.item === p.item) && f.odpowiedzi.some((o) => o.dane[p.item])));
    if (d.tytul) f.tytul = d.tytul;
    if (typeof d.otwarty === 'boolean') f.zamkniety = !d.otwarty;
    return JSON.stringify([f.tytul, f.pola, f.zamkniety]) !== przed;
  }

  function pobierz(id, cicho) {
    const f = daj(id);
    if (!f || !f.google) return Promise.resolve();
    sprawdzone[id] = Date.now();
    return zapytaj({ akcja: 'odpowiedzi', id: f.google.id, znane: f.odpowiedzi.map((o) => o.id) }).then((d) => {
      const teraz = daj(id);                 /* w międzyczasie formularz mógł zniknąć razem z turniejem */
      if (!teraz) return;
      const inne = zGoogle(teraz, d), ile = przyjmij(teraz, d.odpowiedzi);
      if (ile || inne) { S().zapisz(); odswiezGdyMozna(); }
      if (ile || !cicho) U().toast(ile ? 'Nowe zgłoszenia: ' + ile + '.' : 'Nie ma nowych zgłoszeń.');
    }).catch((e) => { if (!cicho) U().toast(e.message, 'blad'); });
  }

  /* Przerysowanie zabiera kursor, więc czeka, aż skończysz pisać. */
  function odswiezGdyMozna() {
    const a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || document.querySelector('.is-niesiony')) { setTimeout(odswiezGdyMozna, 700); return; }
    S().odswiez();
  }

  /* Po wejściu w Zapisy: odpowiedzi do turniejów, które jeszcze trwają, najwyżej raz na trzy minuty. */
  function pobierzWTle() {
    const s = S(), dzis = U().iso(U().dzis());
    const lista = (s.stan().formularze || []).filter((f) => {
      const t = f.google && !f.zamkniety && s.znajdz('turnieje', f.turniejId);
      return t && (t.dataDo || t.dataOd || dzis) >= dzis && Date.now() - (sprawdzone[f.id] || 0) > 180000;
    });
    if (!lista.length) return;
    lista.forEach((f) => { sprawdzone[f.id] = Date.now(); });
    (konto ? Promise.resolve(konto) : zapytaj()).then((k) => k.polaczone && lista.reduce((p, f) => p.then(() => pobierz(f.id, true)), Promise.resolve())).catch(() => {});
  }

  /* ---------- połączenie z Google ---------- */

  /* Te same kroki stoją w Zapisach i na karcie w Ustawieniach. */
  function polaczHTML() {
    return '<ol class="fz-kroki"><li><span>Skopiuj skrypt.</span><button class="btn" data-fz-skrypt>Skopiuj skrypt</button></li>' +
      '<li><span>Otwórz Google, usuń to, co tam jest, wklej skrypt i zapisz.</span><a class="btn" href="https://script.new" target="_blank" rel="noopener">Otwórz Google</a></li>' +
      '<li><span>Kliknij Wdróż → Nowe wdrożenie → Aplikacja internetowa. „Wykonaj jako”: Ja. „Kto ma dostęp”: Każdy. Potwierdź zgodę na dostęp do formularzy.</span></li>' +
      '<li><span>Skopiuj adres aplikacji internetowej i wklej go tutaj.</span><form data-fz-polacz><input type="text" inputmode="url" class="pole-inline" name="adres" autocomplete="off" aria-label="Adres aplikacji internetowej" placeholder="https://script.google.com/macros/s/…/exec"><button class="btn btn--glowny">Połącz</button></form></li></ol>';
  }

  function podepnijPolacz(root, gotowe) {
    const u = U(), sk = root.querySelector('[data-fz-skrypt]'), fo = root.querySelector('[data-fz-polacz]');
    if (sk) sk.onclick = () => zapytaj({ akcja: 'skrypt' }).then((d) => u.kopiuj(d.skrypt, 'Skrypt skopiowany.')).catch((x) => u.toast(x.message, 'blad'));
    if (fo) fo.onsubmit = (e) => {
      e.preventDefault();
      const b = fo.querySelector('button');
      b.disabled = true; b.textContent = 'Sprawdzam…';
      zapytaj({ akcja: 'polacz', adres: fo.elements.adres.value }).then((d) => { u.toast('Formularze Google połączone.'); gotowe(d); })
        .catch((x) => { b.disabled = false; b.textContent = 'Połącz'; u.toast(x.message, 'blad'); });
    };
  }

  /* ---------- nowy formularz w Google ---------- */

  function utworz(rodzaj, root, t) {
    if (trwa) return;
    const u = U(), s = S(), szkic = turnieju(t.id).find((x) => x.rodzaj === rodzaj && !x.google && x.pola.length) || Object.assign({ id: u.uid('for') }, wzor(t, rodzaj));
    const okno = window.open('', '_blank');        /* otwarte od razu, bo po odpowiedzi Google przeglądarka zablokowałaby kartę */
    if (okno) { okno.opener = null; okno.document.title = 'Formularze Google'; okno.document.body.textContent = 'Tworzę formularz…'; }
    trwa = rodzaj; rysuj(root, t.id);
    zapytaj({ akcja: 'zapisz', tytul: szkic.tytul, opis: szkic.opis, pola: szkic.pola }).then((d) => {
      const tt = s.znajdz('turnieje', t.id), l = s.stan().formularze;
      if (okno) okno.location.href = d.edycja;
      if (!tt) return;
      szkic.pola.forEach((p) => { p.item = d.pola[p.id] || ''; });
      szkic.google = { id: d.id, link: d.link, edycja: d.edycja };
      if (!l.some((x) => x.id === szkic.id)) l.push(szkic);
      if (LINK[rodzaj]) tt[LINK[rodzaj]] = d.link;
      wybrany = szkic.id; s.zapisz(); u.toast('Formularz jest w Google.');
    }).catch((e) => { if (okno) okno.close(); u.toast(e.message, 'blad'); }).then(() => { trwa = ''; if (root.isConnected) odswiezGdyMozna(); });
  }

  /* Po powrocie z karty Google od razu widać zmienione pytania i nowe odpowiedzi. */
  window.addEventListener('focus', () => {
    const f = daj(wybrany);
    if (f && f.google && konto && konto.polaczone && document.querySelector('.fz-pas') && Date.now() - (sprawdzone[f.id] || 0) > 5000) pobierz(f.id, true);
  });

  /* ---------- widok ---------- */

  function odpowiedziHTML(f) {
    const u = U(), s = S();
    const czekaja = f.odpowiedzi.filter((o) => o.sprawdz), zesp = s.zespolyTurnieju(f.turniejId);
    let h = '<div class="karta"><div class="karta__naglowek"><h2>Odpowiedzi (' + f.odpowiedzi.length + ')</h2>' + (konto && konto.polaczone ? '<button class="btn btn--maly" id="fz-pobierz">Pobierz odpowiedzi</button>' : '') + '</div>';
    if (czekaja.length) h += '<div class="fz-spr">' + czekaja.map((o) => {
      const w = wiersz(f, o), x = PC.widoki.zespoly.dopasuj(w, zesp).zespol,
        d = x && w.klub && f.rodzaj !== 'ilosciowy' && x.deklaracjaPoczatkowa && u.klucz(x.klub) !== u.klucz(w.klub) ? null : x;   /* zgłoszony już zespół pod inną nazwą to raczej druga drużyna */
      return '<div data-fz-odp="' + u.esc(o.id) + '"><strong>' + u.esc(w.klub || w.email || 'Bez nazwy') + '</strong><select class="pole-inline" aria-label="Zespół">' + (w.klub ? '<option value="">Nowy zespół</option>' : '') +
        zesp.map((z) => '<option value="' + z.id + '"' + (d && d.id === z.id ? ' selected' : '') + '>To jest: ' + u.esc(z.klub) + '</option>').join('') +
        '</select><button class="btn btn--maly btn--glowny" data-fz-tak' + (!w.klub && !zesp.length ? ' disabled' : '') + '>Zatwierdź</button><button class="btn btn--maly btn--cichy" data-fz-nie>Pomiń</button></div>';
    }).join('') + '</div>';
    if (f.odpowiedzi.length) h += '<div class="tabela-otoczka"><table class="tabela"><thead><tr><th>Data</th>' + f.pola.map((p) => '<th>' + u.esc(p.etykieta) + '</th>').join('') + '</tr></thead><tbody>' +
      f.odpowiedzi.slice().sort((a, b) => String(b.kiedy).localeCompare(String(a.kiedy))).map((o) => '<tr><td>' + u.fmtData(u.iso(new Date(o.kiedy))) + '</td>' +
        f.pola.map((p) => '<td>' + u.esc(o.dane[p.item] || '') + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
    else h += u.pusto('Nie ma jeszcze odpowiedzi.');
    return h + '</div>';
  }

  function rysuj(root, turniejId) {
    const u = U(), s = S(), t = s.znajdz('turnieje', turniejId);
    if (!t) { root.innerHTML = u.bezTurnieju(); return; }
    if (!konto && !bladKonta) zapytaj().catch((e) => { bladKonta = e.message; }).then(() => { if (root.isConnected) rysuj(root, turniejId); });
    const lista = turnieju(t.id).filter((x) => x.google), f = lista.find((x) => x.id === wybrany) || lista[0];
    const polacz = konto && !konto.polaczone ? '<div class="karta"><h2 class="karta__tytul">Połącz Formularze Google</h2>' + polaczHTML() + '</div>' : '';
    if (!konto) root.innerHTML = '<div class="karta">' + (bladKonta ? u.pusto(u.esc(bladKonta), '<button class="btn" id="fz-ponow">Spróbuj ponownie</button>') : u.pusto('Sprawdzam połączenie z Google…')) + '</div>';
    else if (!f && polacz) root.innerHTML = polacz;
    else {
      const dodaj = polacz ? '' : Object.keys(RODZAJE).filter((r) => r === 'inny' || !lista.some((x) => x.rodzaj === r)).map((r) =>
        '<button class="btn' + (lista.length ? ' btn--maly' : r === 'rejestracyjny' ? ' btn--glowny' : '') + '" data-fz-nowy="' + r + '"' + (trwa ? ' disabled' : '') + '>' + (trwa === r ? 'Tworzę w Google…' : '+ ' + RODZAJE[r]) + '</button>').join(' ');
      if (!f) root.innerHTML = '<div class="karta">' + u.pusto('Wybierz formularz dla trenerów.', dodaj) + '</div>';
      else {
        wybrany = f.id;
        const g = f.google;
        root.innerHTML = polacz + '<div class="fz-lista">' + lista.map((x) => '<button class="btn btn--maly' + (x === f ? ' is-wybrany' : '') + '" data-fz-otworz="' + x.id + '">' +
            u.esc(x.rodzaj === 'inny' ? x.tytul : RODZAJE[x.rodzaj]) + (x.odpowiedzi.some((o) => o.sprawdz) ? ' <i class="kropka kropka--pilne"></i>' : '') + '</button>').join('') + '<span class="rozpychacz"></span>' + dodaj + '</div>' +
          '<div class="karta"><h2 class="karta__tytul">' + u.esc(f.tytul) + '</h2><div class="fz-pas"><input class="pole-inline" readonly aria-label="Link dla trenerów" value="' + u.esc(g.link) + '"><button class="btn" id="fz-kopiuj">Kopiuj link</button>' +
            '<a class="btn btn--glowny" href="' + u.esc(g.edycja) + '" target="_blank" rel="noopener">Edytuj w Google</a><a class="btn" href="' + u.esc(g.link) + '" target="_blank" rel="noopener">Podgląd</a>' +
            (polacz ? '' : '<button class="btn" id="fz-przyjmuj">' + (f.zamkniety ? 'Wznów zapisy' : 'Zakończ zapisy') + '</button>') +
            '<button class="ikonka" id="fz-usun" title="Usuń formularz" aria-label="Usuń formularz">✕</button></div></div>' + odpowiedziHTML(f);
      }
    }
    podepnij(root, t, f);
  }

  function podepnij(root, t, f) {
    const u = U(), s = S(), el = (id) => root.querySelector('#' + id), od = () => rysuj(root, t.id);
    podepnijPolacz(root, od);
    if (el('fz-ponow')) el('fz-ponow').onclick = () => { bladKonta = ''; od(); };
    root.querySelectorAll('[data-fz-nowy]').forEach((b) => b.onclick = () => utworz(b.getAttribute('data-fz-nowy'), root, t));
    if (!f || !el('fz-usun')) return;
    root.querySelectorAll('[data-fz-otworz]').forEach((b) => b.onclick = () => { wybrany = b.getAttribute('data-fz-otworz'); od(); });

    if (el('fz-kopiuj')) el('fz-kopiuj').onclick = () => u.kopiuj(f.google.link, 'Link skopiowany.');
    if (el('fz-przyjmuj')) el('fz-przyjmuj').onclick = (e) => {
      e.target.disabled = true;
      zapytaj({ akcja: 'przyjmuj', id: f.google.id, tak: f.zamkniety }).then(() => { f.zamkniety = !f.zamkniety; s.zapisz(); u.toast(f.zamkniety ? 'Zapisy zakończone.' : 'Zapisy znowu otwarte.'); })
        .catch((x) => u.toast(x.message, 'blad')).then(() => { if (root.isConnected) od(); });
    };
    el('fz-usun').onclick = () => {
      const usun = () => {
        const link = f.google && f.google.link, k = LINK[f.rodzaj];
        s.stan().formularze = s.stan().formularze.filter((x) => x.id !== f.id);
        if (k && link && t[k] === link) t[k] = '';
        s.zapisz(); od();
      };
      u.potwierdz('Usunąć formularz „' + f.tytul + '”?', f.google ? 'Zniknie z panelu razem z tabelą odpowiedzi. Zespoły na liście zostają, a formularz w Google usuwasz na swoim Dysku.' : '', usun);
    };
    if (el('fz-pobierz')) el('fz-pobierz').onclick = (e) => { e.target.disabled = true; pobierz(f.id).then(() => { if (e.target.isConnected) e.target.disabled = false; }); };
    root.querySelectorAll('[data-fz-odp]').forEach((w) => {
      const o = f.odpowiedzi.find((x) => x.id === w.getAttribute('data-fz-odp'));
      w.querySelector('[data-fz-tak]').onclick = () => {
        PC.widoki.zespoly.uzupelnij(s.stan(), [{ wiersz: wiersz(f, o), zespol: s.znajdz('zespoly', w.querySelector('select').value) }], f.rodzaj === 'ilosciowy', f.turniejId);
        delete o.sprawdz; s.zapisz(); od();
      };
      w.querySelector('[data-fz-nie]').onclick = () => { delete o.sprawdz; s.zapisz(); od(); };
    });
  }

  return { pytaniePobytu, rysuj, zapytaj, polaczHTML, podepnijPolacz, pobierzWTle, doSprawdzenia: () => (S().stan().formularze || []).filter((f) => f.odpowiedzi.some((o) => o.sprawdz)).length };
})();
