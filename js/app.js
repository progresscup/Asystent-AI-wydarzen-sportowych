/* Panel turniejowy
   app.js - nawigacja i sklejenie widoków. */

(function () {
  const U = PC.util;

  /* Menu w trzech sekcjach. Przygotowanie i obsługa pracują na jednym evencie naraz - wybierasz go
     nad jedną albo drugą listą i wszystkie ich zakładki przełączają się razem z nim.
     To odwrócenie dawnego układu, gdzie każda zakładka miała własny wybór edycji. */
  const SEKCJE = [
    {
      tytul: 'Organizator',
      pozycje: [
        { klucz: 'profil', etykieta: 'Profil organizatora' },
        { klucz: 'asystent', etykieta: 'Patronaty i wnioski' },
        { klucz: 'konkursy', etykieta: 'Konkursy i dotacje' },
        { klucz: 'turnieje', etykieta: 'Turnieje' },
        { klucz: 'kalendarz', etykieta: 'Kalendarz' }
      ]
    },
    {
      tytul: 'Przygotowanie turnieju',
      wyborEventu: true,
      pozycje: [
        { klucz: 'zespoly', etykieta: 'Zapisy' },
        { klucz: 'noclegi', etykieta: 'Noclegi' },
        { klucz: 'partnerzy', etykieta: 'Partnerzy i sponsorzy' },
        { klucz: 'platnosci', etykieta: 'Płatności' },
        { klucz: 'regulamin', etykieta: 'Regulamin' },
        { klucz: 'harmonogram', etykieta: 'Harmonogram' },
        { klucz: 'zaproszenie', etykieta: 'Zaproszenie' },
        { klucz: 'mailing', etykieta: 'Mailing' },
        { klucz: 'social', etykieta: 'Social media' },
        { klucz: 'strona', etykieta: 'Strona internetowa' },
        { klucz: 'budzet', etykieta: 'Budżet' },
        { klucz: 'umowy', etykieta: 'Umowy i faktury' },
        { klucz: 'magazyn', etykieta: 'Magazyn' }
      ]
    },
    {
      tytul: 'Obsługa turnieju',
      wyborEventu: true,
      pozycje: [
        { klucz: 'organizer', etykieta: 'Organizer' },
        { klucz: 'dokumenty', etykieta: 'Kartki sędziowskie' },
        { klucz: 'wyniki', etykieta: 'Wyniki turnieju' },
        { klucz: 'nagrody', etykieta: 'Nagrody' },
        { klucz: 'dyplomy', etykieta: 'Dyplomy' },
        { klucz: 'usprawnienia', etykieta: 'Usprawnienia' }
      ]
    }
  ];

  /* Logo panelu w menu jest stałe (index.html). Nazwa organizatora idzie tylko do tytułu karty przeglądarki,
     a jego własne logo na dokumenty, stronę i dyplomy. */
  PC.marka = {
    odswiez() {
      const p = PC.store.stan().profil || {}, kto = p.skrot || p.nazwa || '';
      document.title = 'Panel turniejowy' + (kto ? ' - ' + kto : '');
    }
  };

  /* działy pracujące na wybranym turnieju; karta turnieju pokazuje przy nich gotowość */
  PC.dzialyTurnieju = SEKCJE.filter((x) => x.wyborEventu);
  const MENU = SEKCJE.reduce((a, s) => a.concat(s.pozycje), []);
  /* Poza menu celowo zostają ekrany, wszystkie nadal osiągalne:
     #/ustawienia - pozycja na dole menu,
     #/turnieje - przyciski na Pulpicie i kafelki w Kalendarzu,
     #/zadania - podzakładka „Lista zadań" w Kalendarzu,
     #/zamowienia - przycisk „Lista zamówień" w Magazynie,
     #/marketing - rytm cyklu i plan sezonu, materiał poglądowy. */

  function trasa() {
    const hash = (location.hash || '#/profil').slice(2);
    const [sciezka, query] = hash.split('?');
    const params = {};
    (query || '').split('&').filter(Boolean).forEach((p) => {
      const [k, v] = p.split('=');
      params[decodeURIComponent(k)] = decodeURIComponent(v || '');
    });
    return { widok: sciezka || 'profil', params: params };
  }

  function liczniki() {
    const s = PC.store;
    const d = s.stan();
    return {
      kalendarz: s.zadaniaSpoznione().length,
      partnerzy: PC.widoki.partnerzy.zalegle().length,
      magazyn: s.pozycjeDoZamowienia().length,
      zamowienia: d.zamowienia.filter((z) => z.status === 'Do zamówienia' || z.status === 'Zamówione').length,
    };
  }

  function pozycjaHTML(m, aktywny, l) {
    const n = l[m.klucz];
    const pilne = (m.klucz === 'kalendarz' || m.klucz === 'partnerzy') && n > 0;
    return '<a href="#/' + m.klucz + '" class="' + (m.klucz === aktywny ? 'is-aktywny' : '') + '">' +
      '<img class="ikona" src="img/ikony/' + m.klucz + '.png" alt="">' +
      '<span class="etykieta">' + m.etykieta + '</span>' +
      (n ? '<span class="licznik' + (pilne ? ' licznik--pilne' : '') + '">' + n + '</span>' : '') +
      '</a>';
  }

  /* Przełącznik organizacji: znak, nazwa i lista z dodawaniem. */
  const znakOrg = (o) => '<span class="org__znak">' + (o.logo ? '<img src="' + U.esc(o.logo) + '" alt="">' : U.esc((o.nazwa || '?').trim()[0].toUpperCase())) + '</span>';
  const nazwaOrg = (o) => '<b' + (o.nazwa ? ' data-bez-tlumaczenia>' + U.esc(o.nazwa) : '>Nowa organizacja') + '</b>';

  function orgHTML() {
    const o = PC.store.organizacje().find((x) => x.czynna);
    return '<button class="org" id="org" aria-haspopup="true" aria-expanded="false" title="Zmień organizację">' + znakOrg(o) + nazwaOrg(o) + '<span class="org__strzalka">▾</span></button>';
  }

  function zamknijOrg() {
    const l = U.$('#org-lista'), b = U.$('#org');
    if (l) l.remove();
    if (b) b.setAttribute('aria-expanded', 'false');
  }

  function otworzOrg() {
    if (U.$('#org-lista')) { zamknijOrg(); return; }
    const b = U.$('#org'), r = b.getBoundingClientRect(), l = document.createElement('div');
    l.className = 'org-lista'; l.id = 'org-lista';
    l.innerHTML = PC.store.organizacje().map((o) => '<button data-org="' + U.esc(o.id) + '"' + (o.czynna ? ' class="is-czynna" aria-current="true"' : '') + '>' + znakOrg(o) + nazwaOrg(o) + '</button>').join('') +
      '<button data-org="" class="org-lista__nowa"><span class="org__znak">+</span><b>Dodaj organizację</b></button>';
    document.body.appendChild(l);
    l.style.top = (r.bottom + 6) + 'px';
    l.style.left = Math.max(8, Math.min(r.left, window.innerWidth - l.offsetWidth - 8)) + 'px';
    b.setAttribute('aria-expanded', 'true');
    l.onclick = (e) => {
      const w = e.target.closest('button');
      if (!w) return;
      zamknijOrg();
      if (!w.classList.contains('is-czynna')) zmienOrg(w.dataset.org);
    };
  }

  /* Kopia bieżącej organizacji, zmiana danych i start panelu od nowa, żeby nic z poprzedniej nie zostało na ekranie. */
  function zmienOrg(id) {
    PC.kopia.teraz().then(() => {
      if (id) PC.store.przelaczOrg(id); else PC.store.nowaOrg();
      history.replaceState(null, '', '#/' + (id ? trasa().widok : 'profil'));
      location.reload();
    }).catch((e) => { console.error(e); U.toast('Nie udało się zmienić organizacji: w przeglądarce brakuje miejsca.', 'blad'); });
  }

  document.addEventListener('click', (e) => { if (!e.target.closest('#org, #org-lista')) zamknijOrg(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') zamknijOrg(); });
  window.addEventListener('resize', zamknijOrg);
  window.addEventListener('hashchange', zamknijOrg);

  /* Wybór eventu: zlecenia na górze, bo to one są dziś robotą, nasz cykl niżej. */
  function wyborEventuHTML() {
    const s = PC.store;
    const lista = s.turniejeChrono();
    if (!lista.length) {
      return '<div class="wybor-eventu wybor-eventu--pusty">Brak eventów. ' +
        '<a href="#/turnieje?id=nowy">Dodaj turniej</a></div>';
    }
    const teraz = s.aktywnyTurniej();
    const opcja = (t) => '<option value="' + t.id + '"' + (teraz && t.id === teraz.id ? ' selected' : '') + '>' +
      U.fmtData(t.dataOd) + ' · ' + U.esc(t.nazwa) + '</option>';
    const zlecenia = lista.filter((t) => t.typ === 'Zlecenie');
    const wlasne = lista.filter((t) => t.typ !== 'Zlecenie');
    return '<select class="wybor-eventu" aria-label="Turniej" title="Event, na którym pracują zakładki niżej">' +
      (zlecenia.length ? '<optgroup label="Na zlecenie">' + zlecenia.map(opcja).join('') + '</optgroup>' : '') +
      (wlasne.length ? '<optgroup label="Własne">' + wlasne.map(opcja).join('') + '</optgroup>' : '') +
      '</select>';
  }

  function rysujNawigacje(aktywny) {
    if (aktywny === 'zamowienia') aktywny = 'magazyn';     /* lista zamówień otwiera się z Magazynu */
    const l = liczniki();
    U.$('#nawigacja').innerHTML = orgHTML() + SEKCJE.map((sek) =>
      '<div class="nawigacja__sekcja">' +
      '<div class="nawigacja__tytul">' + sek.tytul + '</div>' +
      (sek.wyborEventu ? wyborEventuHTML() : '') +
      sek.pozycje.map((m) => pozycjaHTML(m, aktywny, l)).join('') +
      '</div>').join('');

    U.$('#org').onclick = otworzOrg;
    U.$('#org').setAttribute('aria-expanded', String(!!U.$('#org-lista')));
    document.querySelectorAll('#nav-ustawienia, #pasek-ustawienia').forEach((x) => x.classList.toggle('is-aktywny', aktywny === 'ustawienia'));
    document.querySelectorAll('#nawigacja select.wybor-eventu').forEach((w) => { w.onchange = () => PC.store.ustawAktywny(w.value); });
    PC.nadzis.odswiez();
  }

  /* telefon: menu rozwija się na cały ekran i zamyka po wyborze zakładki */
  function menuTel(otwarte) {
    document.documentElement.classList.toggle('menu-otwarte', otwarte);
    U.$('#menu-tel').setAttribute('aria-expanded', String(otwarte));
    if (!otwarte) U.$('.sidebar').scrollTop = 0;
  }

  /* zakładki z cichym zapisem same proszą o odświeżenie menu */
  PC.odswiezMenu = () => rysujNawigacje(trasa().widok);

  function rysuj() {
    const t = trasa();
    const widok = PC.widoki[t.widok] || PC.widoki.profil;

    rysujNawigacje(PC.widoki[t.widok] ? t.widok : 'profil');

    U.$('#tytul-widoku').textContent = widok.tytul;
    U.$('#podtytul-widoku').textContent = widok.podtytul || '';

    const root = U.$('#view');
    root.innerHTML = '';
    widok.render(root, t.params);
    PC.uslugi.rysuj(U.$('#usluga'), t.widok);
    window.scrollTo(0, 0);
  }

  function start() {
    PC.store.wczytaj();
    PC.store.wgrajObsade();
    PC.store.przeniesGrupy();
    PC.store.wgrajSciezki();
    PC.store.wgrajWykonawcow();
    PC.store.wgrajFormularze();
    PC.widoki.magazyn.wyczyscPotrzeby();
    PC.store.pilnujTerminow();

    PC.marka.odswiez();

    window.addEventListener('hashchange', rysuj);
    U.$('#menu-tel').onclick = () => menuTel(!document.documentElement.classList.contains('menu-otwarte'));
    U.$('.sidebar').addEventListener('click', (e) => { if (e.target.closest('a')) menuTel(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') menuTel(false); });
    window.matchMedia('(min-width: 901px)').addEventListener('change', () => menuTel(false));
    PC.store.nasluchuj(() => {
      const t = trasa();
      const widok = PC.widoki[t.widok] || PC.widoki.profil;
      rysujNawigacje(t.widok);
      PC.marka.odswiez();
      const root = U.$('#view');
      root.innerHTML = '';
      widok.render(root, t.params);
    PC.uslugi.rysuj(U.$('#usluga'), t.widok);
    });

    /* skrót: N otwiera dodawanie w bieżącym widoku */
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'n' && e.key !== 'N') return;
      if (/input|textarea|select/i.test((e.target.tagName || ''))) return;
      if (document.body.classList.contains('modal-open')) return;
      const w = PC.widoki[trasa().widok];
      if (w && (w.nowy || w.nowe || w.nowa)) {
        e.preventDefault();
        (w.nowy || w.nowe || w.nowa)();
      }
    });

    if (!location.hash) location.hash = '#/profil';
    rysuj();
    PC.poczta.start();
    PC.nadzis.start();
    PC.aktualizacja.start();

    /* ostrzeżenie, gdy przeglądarka nie pozwala zapisywać danych */
    try {
      localStorage.setItem('__test', '1');
      localStorage.removeItem('__test');
    } catch (e) {
      U.toast('Ta przeglądarka blokuje zapis danych - panel nie zapamięta zmian.', 'blad');
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
