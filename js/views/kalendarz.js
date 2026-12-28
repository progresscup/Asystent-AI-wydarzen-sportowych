/* Widok: Kalendarz - wszystko, co ma datę, na jednej siatce.
   Miesiąc dzień po dniu albo tygodnie w wierszach, tak jak w rozpisce na tablicy. */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.kalendarz = (function () {
  const U = () => PC.util;
  const S = () => PC.store;

  const DNI = ['pon', 'wt', 'śr', 'czw', 'pt', 'sob', 'ndz'];
  let kursor = null;      /* pierwszy dzień pokazywanego miesiąca */
  let filtrTypu = '';

  function ustawKursor() {
    if (!kursor) {
      const d = U().dzis();
      kursor = U().iso(new Date(d.getFullYear(), d.getMonth(), 1));
    }
  }

  function przesunMiesiac(o) {
    const d = U().dataObj(kursor);
    kursor = U().iso(new Date(d.getFullYear(), d.getMonth() + o, 1));
  }

  function nazwaMiesiaca(iso) {
    const d = U().dataObj(iso);
    const m = ['Styczeń', 'Luty', 'Marzec', 'Kwiecień', 'Maj', 'Czerwiec', 'Lipiec',
      'Sierpień', 'Wrzesień', 'Październik', 'Listopad', 'Grudzień'];
    return m[d.getMonth()] + ' ' + d.getFullYear();
  }

  /* ---------- render ---------- */

  function render(root, params) {
    ustawKursor();
    if (params && params.dzien) {
      const d = U().dataObj(params.dzien);
      if (d) kursor = U().iso(new Date(d.getFullYear(), d.getMonth(), 1));
    }
    rysuj(root);
    if (params && params.dzien) szczegolyDnia(params.dzien);
  }

  function rysuj(root) {
    const u = U();

    let html = '<div class="filtry">' +
      '<button class="btn btn--maly" id="poprz">‹</button>' +
      '<button class="btn btn--maly" id="dzis">Dziś</button>' +
      '<button class="btn btn--maly" id="nast">›</button>' +
      '<strong style="margin-left:8px;font-size:15px">' + u.esc(nazwaMiesiaca(kursor)) + '</strong>' +
      '<span class="rozpychacz"></span>' +
      '<select id="f-typ">' +
      [['', 'Wszystko'], ['turniej', 'Turnieje'], ['zadanie', 'Zadania'],
       ['mail', 'Maile'], ['facebook', 'Facebook'], ['linkedin', 'LinkedIn'], ['komunikacja', 'Komunikacja turnieju'], ['zamowienie', 'Zamówienia']]
        .map((o) => '<option value="' + o[0] + '"' + (filtrTypu === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') +
      '</select>' +
      '<button class="btn btn--maly" id="druk">Drukuj</button> ' + PC.util.guzikPDF('druk', 'btn--maly') + ' ' +
      '<button class="btn btn--maly btn--cichy" id="wyczysc" title="Usuwa turnieje z zespołami, zadania i kroki mailowe; najpierw pobiera kopię">Wyczyść kalendarz</button>' +
      '</div>';

    html += '<div id="siatka"></div>' + legenda() +
      '<div id="wspolne" style="margin-top:26px"></div>' +
      '<div class="karta__naglowek" style="margin:14px 0 12px"><h2>Checklista przygotowań</h2></div>' +
      '<div id="checklista"></div>' +
      '<div class="karta__naglowek" style="margin:26px 0 12px"><h2>Tablica zadań</h2></div>' +
      '<div id="tablica"></div>';
    root.innerHTML = html;

    root.querySelector('#poprz').onclick = () => { przesunMiesiac(-1); rysuj(root); };
    root.querySelector('#nast').onclick = () => { przesunMiesiac(1); rysuj(root); };
    root.querySelector('#dzis').onclick = () => { kursor = null; ustawKursor(); rysuj(root); };
    const ft = root.querySelector('#f-typ');
    ft.onchange = () => { filtrTypu = ft.value; rysuj(root); };
    root.querySelector('#druk').onclick = () => PC.util.druk();
    root.querySelector('#wyczysc').onclick = () => {
      const d = S().stan();
      u.potwierdz('Wyczyścić kalendarz?',
        'Zniknie ' + d.turnieje.length + ' turniejów razem z zespołami i wpłatami, ' +
        d.zadania.length + ' zadań i ' + d.kroki.length + ' kroków mailowych. Magazyn, umowy i ustawienia zostają. ' +
        'Zanim to się stanie, pobierze się kopia danych (JSON); Ustawienia przywrócą z niej wszystko.',
        () => {
          S().eksportJSON();
          const ile = S().wyczyscKalendarz();
          u.toast('Kalendarz wyczyszczony: ' + ile.turnieje + ' turniejów, ' + ile.zadania + ' zadań, ' + ile.kroki + ' kroków. Kopia pobrana.');
        },
        'Wyczyść');
    };

    const cel = root.querySelector('#siatka');
    rysujMiesiac(cel);

    rysujWspolne(root);

    cel.querySelectorAll('[data-dzien]').forEach((el) => {
      el.onclick = (e) => {
        if (e.target.closest('.chip')) return;
        szczegolyDnia(el.getAttribute('data-dzien'));
      };
    });
    cel.querySelectorAll('.chip[data-poz]').forEach((el) => {
      el.onclick = (e) => {
        e.stopPropagation();
        otworzPozycje(JSON.parse(el.getAttribute('data-poz')));
      };
    });
  }

  function legenda() {
    return '<div class="legenda">' +
      ['turniej|Turniej', 'pilne|Zadanie pilne', 'zadanie|Zadanie', 'mail|Mail',
       'facebook|Facebook', 'linkedin|LinkedIn', 'zamowienie|Zamówienie', 'zalegle|Po terminie', 'zrobione|Zrobione']
        .map((x) => {
          const [k, t] = x.split('|');
          return '<span class="legenda__poz"><i class="kropka kropka--' + k + '"></i>' + t + '</span>';
        }).join('') + '</div>';
  }

  function filtruj(poz) {
    return filtrTypu ? poz.filter((p) => p.typ === filtrTypu) : poz;
  }

  /* ---------- miesiąc ---------- */

  function rysujMiesiac(cel) {
    const u = U(), s = S();
    const pierwszy = u.dataObj(kursor);
    const start = u.poniedzialek(kursor);
    const ostatni = new Date(pierwszy.getFullYear(), pierwszy.getMonth() + 1, 0);
    const koniec = u.przesun(u.poniedzialek(u.iso(ostatni)), 6);
    const mapa = s.pozycjeZakresu(start, koniec);
    const dzisIso = u.iso(u.dzis());
    const miesiac = pierwszy.getMonth();

    let html = '<div class="kal">' + DNI.map((d) => '<div class="kal__naglowek">' + d + '</div>').join('');

    let kursorDnia = start;
    let bezpiecznik = 0;
    while (kursorDnia <= koniec && bezpiecznik++ < 60) {
      const d = u.dataObj(kursorDnia);
      const poz = filtruj(mapa[kursorDnia] || []);
      const obcy = d.getMonth() !== miesiac;
      const turniejowy = (mapa[kursorDnia] || []).some((p) => p.typ === 'turniej');
      html += '<div class="kal__dzien' + (obcy ? ' is-obcy' : '') +
        (kursorDnia === dzisIso ? ' is-dzis' : '') +
        (turniejowy ? ' is-turniej' : '') + '" data-dzien="' + kursorDnia + '">' +
        '<div class="kal__numer">' + d.getDate() + '</div>' +
        poz.slice(0, 5).map(chip).join('') +
        (poz.length > 5 ? '<div class="kal__wiecej">+ ' + (poz.length - 5) + ' więcej</div>' : '') +
        '</div>';
      kursorDnia = u.przesun(kursorDnia, 1);
    }
    html += '</div>';
    cel.innerHTML = html;
    podepnijPrzeciaganie(cel);
  }

  function chip(p) {
    const u = PC.util;
    const dane = u.esc(JSON.stringify({ typ: p.typ, id: p.id, zrobione: !!p.zrobione }));
    return '<div class="chip chip--' + p.kolor + '" data-poz="' + dane + '"' +
      (przesuwalna(p) ? ' draggable="true"' : '') + ' title="' + u.esc(p.tytul) + '">' +
      u.esc(p.tytul) + '</div>';
  }

  /* ---------- przeciąganie między dniami ----------
     Przesuwa się to, czego termin ustawiasz sam: zadania i posty, które jeszcze nie poszły.
     Turniej, krok mailowy (liczony od turnieju), zamówienie i opublikowany post
     stoją w miejscu. */

  let ciagniety = null;   /* { poz, zDnia } na czas przeciągania */

  function przesuwalna(p) {
    if (p.typ === 'zadanie') return true;
    if (p.typ === 'facebook' || p.typ === 'linkedin' || p.typ === 'post') {
      const post = S().znajdz('posty', p.id);
      return !!post && post.status !== 'Opublikowany';
    }
    return false;
  }

  function podepnijPrzeciaganie(cel) {
    cel.querySelectorAll('.chip[draggable="true"]').forEach((el) => {
      el.ondragstart = (e) => {
        ciagniety = {
          poz: JSON.parse(el.getAttribute('data-poz')),
          zDnia: el.closest('[data-dzien]').getAttribute('data-dzien')
        };
        /* własny typ danych, żeby kafelka nie dało się upuścić na kolumnę tablicy zadań */
        e.dataTransfer.setData('application/x-pc-kalendarz', ciagniety.poz.id);
        e.dataTransfer.effectAllowed = 'move';
        el.classList.add('is-ciagniete');
      };
      el.ondragend = () => {
        el.classList.remove('is-ciagniete');
        ciagniety = null;
        cel.querySelectorAll('.is-nad').forEach((d) => d.classList.remove('is-nad'));
      };
    });

    const mozna = (dzien) => !!ciagniety && dzien !== ciagniety.zDnia;

    cel.querySelectorAll('[data-dzien]').forEach((dz) => {
      const dzien = dz.getAttribute('data-dzien');
      dz.ondragover = (e) => {
        if (!mozna(dzien)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        dz.classList.add('is-nad');
      };
      dz.ondragleave = (e) => {
        if (!dz.contains(e.relatedTarget)) dz.classList.remove('is-nad');
      };
      dz.ondrop = (e) => {
        e.preventDefault();
        dz.classList.remove('is-nad');
        if (!mozna(dzien)) return;
        const p = ciagniety.poz;
        ciagniety = null;   /* zapis przerysowuje widok, więc dragend może już nie przyjść */
        if (p.typ === 'zadanie') S().aktualizuj('zadania', p.id, { termin: dzien });
        else S().aktualizuj('posty', p.id, { dataPub: dzien });
        U().toast('Przesunięte na ' + U().fmtData(dzien) + '.');
      };
    });
  }

  /* ---------- checklista i tablica ----------
     Dwa układy tych samych zadań: checklista w wierszach z kolumną na turniej, tablica według stanu.
     Wybór turnieju i ukryte kolumny działają na obie naraz. */

  let filtrTablicy = '';
  let tylkoNiezrobione = false;

  function widoczneZadania() {
    const db = S().stan(), ukryte = db.checklistaUkryte || {};
    return db.zadania.filter((z) => {
      if (filtrTablicy === '_brak') return !z.turniejId;
      if (filtrTablicy) return z.turniejId === filtrTablicy;
      return !ukryte[z.turniejId];
    });
  }

  function rysujWspolne(root) {
    const u = U(), s = S();
    const turnieje = s.turniejeChrono();
    const ukryte = s.stan().checklistaUkryte || {};
    if (filtrTablicy && filtrTablicy !== '_brak' && !turnieje.some((t) => t.id === filtrTablicy)) filtrTablicy = '';
    const schowane = filtrTablicy ? [] : turnieje.filter((t) => ukryte[t.id]);
    const cel = root.querySelector('#wspolne');

    cel.innerHTML = '<div class="filtry">' +
      '<button class="btn btn--glowny" id="nowe-zad">+ Zadanie</button>' +
      '<select id="f-tablica"><option value="">Wszystkie turnieje</option>' +
      '<option value="_brak"' + (filtrTablicy === '_brak' ? ' selected' : '') + '>Bez turnieju</option>' +
      turnieje.map((t) => '<option value="' + t.id + '"' + (filtrTablicy === t.id ? ' selected' : '') + '>' +
        u.esc(u.fmtZakres(t.dataOd, t.dataDo) + ' - ' + t.nazwa) + '</option>').join('') + '</select>' +
      (schowane.length
        ? '<span class="male przygaszone">Ukryte:</span>' + schowane.map((t) =>
          '<button class="btn btn--maly" data-ch-pokaz="' + t.id + '" title="Pokaż ten turniej">+ ' + u.esc(t.rocznik || t.nazwa) + '</button>').join('')
        : '') + '</div>';

    cel.querySelector('#nowe-zad').onclick = () => {
      tylkoNiezrobione = false;
      PC.widoki.zadania.nowe(u.iso(u.dzis()), filtrTablicy === '_brak' ? '' : filtrTablicy || (s.aktywnyTurniej() || {}).id || '');
    };
    const f = cel.querySelector('#f-tablica');
    f.onchange = () => { filtrTablicy = f.value; rysujWspolne(root); };
    cel.querySelectorAll('[data-ch-pokaz]').forEach((el) => { el.onclick = () => ukryjTurniej(el.getAttribute('data-ch-pokaz'), false); });

    rysujChecklise(root.querySelector('#checklista'));
    rysujTablice(root.querySelector('#tablica'));
  }

  /* Ukrycie turnieju nie rusza zadań ani samej edycji, tylko ten widok. */
  function ukryjTurniej(id, ukryj) {
    S().zmien((db) => {
      db.checklistaUkryte = db.checklistaUkryte || {};
      if (ukryj) db.checklistaUkryte[id] = true;
      else delete db.checklistaUkryte[id];
    });
  }

  /* wiersz checklisty to jedno zadanie w każdym widocznym turnieju */
  function usunZadania(ids) {
    const u = U(), s = S(), l = ids.map((id) => s.znajdz('zadania', id)).filter(Boolean);
    if (!l.length) return;
    u.potwierdz('Usunąć „' + (String(l[0].tytul || '').replace(l.length > 1 ? / \(rocznik [^)]*\)$/ : /$^/, '') || 'zadanie bez nazwy') + '”?', l.length > 1 ? 'Zadanie zniknie z ' + l.length + ' turniejów widocznych w tabeli.' : 'Zadanie zniknie z kalendarza, checklisty i tablicy.',
      () => { s.zmien((db) => { db.zadania = db.zadania.filter((z) => ids.indexOf(z.id) === -1); }); u.toast('Zadanie usunięte.'); });
  }

  function rysujChecklise(cel) {
    const u = U(), s = S();
    const zadania = widoczneZadania();
    if (!zadania.length) {
      cel.innerHTML = '<div class="karta">' + u.pusto('Nie ma tu żadnych zadań.') + '</div>';
      return;
    }
    const kolumny = s.turniejeChrono().filter((t) => zadania.some((z) => z.turniejId === t.id));
    if (zadania.some((z) => !kolumny.some((t) => t.id === z.turniejId))) kolumny.push({ id: '', rocznik: 'Bez turnieju' });
    const kolumnaZ = (z) => (kolumny.some((t) => t.id === z.turniejId) ? z.turniejId : '');

    /* Ten sam tytuł w kilku turniejach to jeden wiersz. Rytm dopisuje do tytułu rocznik, w tabeli mówi o nim kolumna. */
    const wzor = PC.seed.pozycjeChecklisty();
    const sekcje = PC.seed.CHECKLISTA.map((x) => ({ sekcja: x.sekcja, dni: x.dni, wiersze: new Map() }));
    const inne = { sekcja: 'Pozostałe', dni: null, wiersze: new Map() };
    zadania.slice().sort((a, b) => wzor.findIndex((p) => p.id === a.poz) - wzor.findIndex((p) => p.id === b.poz) ||
      String(a.termin || '9999').localeCompare(String(b.termin || '9999'))).forEach((z) => {
      const m = /^ch(\d+)-/.exec(z.poz || '');
      const sek = (m && sekcje[+m[1]]) || inne;
      const tytul = String(z.tytul || '').replace(/ \(rocznik [^)]*\)$/, '').trim();
      const klucz = tytul || z.id;
      if (!sek.wiersze.has(klucz)) sek.wiersze.set(klucz, { tytul: tytul, zadania: [] });
      sek.wiersze.get(klucz).zadania.push(z);
    });

    let html = '<div class="filtry"><label class="male"><input type="checkbox" class="zadanie-check" id="ch-tylko"' +
      (tylkoNiezrobione ? ' checked' : '') + '> Pokaż tylko niezrobione</label></div>' +
      '<div class="karta"><div class="tabela-otoczka"><table class="tabela check"><thead><tr><th class="check__nazwa">Pozycja</th>' +
      kolumny.map((t) => {
        const jego = zadania.filter((z) => kolumnaZ(z) === t.id), zrob = jego.filter((z) => z.zrobione).length;
        return '<th class="check__kol">' +
          (t.id && !filtrTablicy ? '<button class="check__ukryj" data-ch-ukryj="' + t.id + '" title="Ukryj ten turniej">\u00D7</button>' : '') +
          u.esc(t.rocznik || t.nazwa) + (t.dataOd ? '<div class="male przygaszone">' + u.fmtData(t.dataOd) + '</div>' : '') +
          '<div class="male ' + (zrob === jego.length ? 'check__pelne' : 'przygaszone') + '">' + zrob + '/' + jego.length + '</div></th>';
      }).join('') + '</tr></thead><tbody>';

    sekcje.concat(inne).forEach((sek) => {
      const wiersze = Array.from(sek.wiersze.values()).filter((w) => !tylkoNiezrobione || w.zadania.some((z) => !z.zrobione));
      if (!wiersze.length) return;
      html += '<tr class="check__sekcja"><td colspan="' + (kolumny.length + 1) + '">' + u.esc(sek.sekcja) +
        (sek.dni !== null ? '<span class="check__dni">' +
          (sek.dni > 0 ? sek.dni + ' ' + u.odmiana(sek.dni, 'dzień', 'dni', 'dni') + ' przed turniejem' : Math.abs(sek.dni) + ' dni po turnieju') + '</span>' : '') +
        '</td></tr>';
      wiersze.forEach((w) => {
        const jedno = w.zadania.length === 1 && !w.zadania[0].poz ? w.zadania[0] : null;
        html += '<tr><td class="check__nazwa"><div class="check__tyt"><span>' +
          (jedno ? u.komorka({ kol: 'zadania', id: jedno.id, pole: 'tytul', wartosc: jedno.tytul, placeholder: 'co do zrobienia' }) : u.esc(w.tytul)) + '</span>' + '<button class="ikonka" data-ch-usun="' + w.zadania.map((z) => z.id).join(' ') + '" title="Usuń zadanie" aria-label="Usuń zadanie: ' + u.esc(w.tytul) + '">\u2715</button>' + '</div></td>' +
          kolumny.map((t) => {
            const tu = w.zadania.filter((z) => kolumnaZ(z) === t.id);
            return '<td class="check__cela' + (tu.length && tu.every((z) => z.zrobione) ? ' is-ok' : tu.some((z) => s.poTerminie(z)) ? ' is-po' : '') + '">' + tu.map((z) =>
              '<input type="checkbox" class="zadanie-check" data-ch="' + z.id + '" title="' + u.esc(s.statusZadania(z) + (z.termin ? ', ' + u.fmtData(z.termin) : '')) + '"' +
              (z.zrobione ? ' checked' : '') + '>').join(' ') + '</td>';
          }).join('') + '</tr>';
      });
    });
    cel.innerHTML = html + '</tbody></table></div></div>';

    cel.querySelector('#ch-tylko').onchange = (e) => { tylkoNiezrobione = e.target.checked; rysujChecklise(cel); };
    cel.querySelectorAll('[data-ch-usun]').forEach((el) => { el.onclick = () => usunZadania(el.getAttribute('data-ch-usun').split(' ')); });
    cel.querySelectorAll('[data-ch-ukryj]').forEach((el) => { el.onclick = () => ukryjTurniej(el.getAttribute('data-ch-ukryj'), true); });
    cel.querySelectorAll('[data-ch]').forEach((el) => {
      const z = s.znajdz('zadania', el.getAttribute('data-ch'));
      el.indeterminate = s.statusZadania(z) === 'W trakcie';
      el.onchange = () => s.ustawStatusZadania(z.id, el.checked ? 'Zrobione' : 'Do zrobienia');
    });
    u.podepnijKomorki(cel);
  }

  function rysujTablice(cel) {
    const u = U(), s = S();
    const zadania = widoczneZadania();
    const kolumny = s.KOLUMNY.map((k) => ({
      nazwa: k,
      zadania: zadania
        .filter((z) => s.statusZadania(z) === k)
        .sort((a, b) => String(a.termin || '9999').localeCompare(String(b.termin || '9999')))
    }));

    cel.innerHTML = '<div class="kanban">' + kolumny.map((k) =>
      '<div class="kanban__kolumna" data-kolumna="' + u.esc(k.nazwa) + '">' +
        '<div class="kanban__naglowek"><span>' + u.esc(k.nazwa) + '</span>' +
        u.znacznik(k.zadania.length, k.nazwa === 'Zrobione' ? 'zielony' : 'neutralny') + '</div>' +
        '<div class="kanban__kartki">' + (k.zadania.length
          ? k.zadania.map((z) => kartka(z)).join('')
          : '<div class="kanban__pusto">Pusto</div>') + '</div></div>').join('') + '</div>';

    cel.querySelectorAll('.kanban__kartka').forEach((el) => {
      el.onclick = (e) => {
        if (e.target.closest('.kanban__ruch,.kanban__usun')) return;
        podgladZadania(el.getAttribute('data-zad'));
      };
      el.ondragstart = (e) => {
        e.dataTransfer.setData('text/plain', el.getAttribute('data-zad'));
        el.classList.add('is-ciagniete');
      };
      el.ondragend = () => el.classList.remove('is-ciagniete');
    });

    /* zapis przerysowuje cały widok, więc checklista zmienia się razem z tablicą */
    cel.querySelectorAll('.kanban__usun').forEach((el) => { el.onclick = () => usunZadania([el.getAttribute('data-usun')]); });
    cel.querySelectorAll('.kanban__ruch').forEach((el) => {
      el.onclick = (e) => {
        e.stopPropagation();
        s.ustawStatusZadania(el.getAttribute('data-ruch'), el.getAttribute('data-cel'));
      };
    });

    cel.querySelectorAll('[data-kolumna]').forEach((kol) => {
      kol.ondragover = (e) => { e.preventDefault(); kol.classList.add('is-nad'); };
      kol.ondragleave = () => kol.classList.remove('is-nad');
      kol.ondrop = (e) => {
        e.preventDefault();
        kol.classList.remove('is-nad');
        const id = e.dataTransfer.getData('text/plain');
        if (id) s.ustawStatusZadania(id, kol.getAttribute('data-kolumna'));
      };
    });
  }

  function kartka(z) {
    const u = PC.util, s = PC.store;
    const t = z.turniejId ? s.znajdz('turnieje', z.turniejId) : null;
    const dni = z.termin ? u.doDni(z.termin) : null;
    const status = s.statusZadania(z);
    const kolor = status === 'Zrobione' ? 'zrobione'
      : (dni !== null && dni < 0 ? 'zalegle' : (z.priorytet === 'Wysoki' ? 'wysoki' : ''));
    const kolejna = status === 'Do zrobienia' ? 'W trakcie' : (status === 'W trakcie' ? 'Zrobione' : null);

    return '<div class="kanban__kartka ' + (kolor ? 'kanban__kartka--' + kolor : '') +
      '" draggable="true" data-zad="' + z.id + '">' +
      '<button class="ikonka kanban__usun" data-usun="' + z.id + '" title="Usuń zadanie" aria-label="Usuń zadanie: ' + u.esc(z.tytul || '') + '">\u2715</button><div class="kanban__tytul">' + u.esc(z.tytul || 'Nowe zadanie') + '</div>' +
      '<div class="kanban__meta">' +
      (z.termin ? '<span>' + u.fmtData(z.termin) + '</span>' : '') +
      (z.termin && dni !== null && status !== 'Zrobione'
        ? u.znacznik(u.wzglednie(z.termin), dni < 0 ? 'czerwony' : (dni <= 3 ? 'bursztyn' : 'neutralny')) : '') +
      (t ? '<span class="przygaszone">' + u.esc(t.rocznik ? 'rocznik ' + t.rocznik : t.nazwa) + '</span>' : '') +
      '</div>' +
      (kolejna
        ? '<button class="btn btn--maly kanban__ruch" data-ruch="' + z.id + '" data-cel="' + kolejna + '">' +
          (kolejna === 'Zrobione' ? '✓ zrobione' : '→ w trakcie') + '</button>'
        : '<button class="btn btn--maly kanban__ruch" data-ruch="' + z.id + '" data-cel="Do zrobienia">↩ wróć</button>') +
      '</div>';
  }

  /* ---------- dzień w modalu ---------- */

  function szczegolyDnia(dataIso) {
    const u = U(), s = S();
    const d = u.dataObj(dataIso);
    const poz = s.pozycjeDnia(dataIso);

    let tresc = '';
    if (!poz.length) {
      tresc = u.pusto('Ten dzień jest pusty.');
    } else {
      tresc = '<ul class="lista-prosta">' + poz.map((p) => {
        const przelaczalne = p.typ === 'zadanie' || p.typ === 'mail';
        return '<li>' +
          (przelaczalne
            ? '<input type="checkbox" class="zadanie-check" data-przel="' +
              u.esc(JSON.stringify({ typ: p.typ, id: p.id, zrobione: !!p.zrobione })) + '"' + (p.zrobione ? ' checked' : '') + '>'
            : '<i class="kropka kropka--' + p.kolor + '"></i>') +
          '<div style="min-width:0"><div class="' + (p.zrobione ? 'zadanie--zrobione' : p.kolor === 'zalegle' ? 'zadanie--zalegle' : '') + '">' + u.esc(p.tytul) + '</div>' +
          '<div class="male przygaszone">' + u.esc(p.podtytul || '') + '</div></div>' +
          '<span class="rozpychacz"></span>' +
          '<button class="btn btn--maly" data-otworz="' +
          u.esc(JSON.stringify({ typ: p.typ, id: p.id })) + '">otwórz</button>' +
          '</li>';
      }).join('') + '</ul>';
    }

    u.modal({
      tytul: DNI[(d.getDay() + 6) % 7] + ', ' + u.fmtDataDluga(dataIso),
      tresc: tresc,
      stopka:
        '<button class="btn btn--cichy" id="dodaj-zadanie">+ Zadanie na ten dzień</button>' +
        '<span class="rozpychacz"></span>' +
        '<button class="btn" data-zamknij>Zamknij</button>',
      poOtwarciu(root) {
        root.querySelector('#dodaj-zadanie').onclick = () => {
          u.zamknijModal();
          PC.widoki.zadania.nowe(dataIso);
        };
        root.querySelectorAll('[data-przel]').forEach((el) => {
          el.onchange = () => {
            s.przelaczPozycje(JSON.parse(el.getAttribute('data-przel')));
            u.zamknijModal();
            szczegolyDnia(dataIso);
          };
        });
        root.querySelectorAll('[data-otworz]').forEach((el) => {
          el.onclick = () => {
            u.zamknijModal();
            otworzPozycje(JSON.parse(el.getAttribute('data-otworz')));
          };
        });
      }
    });
  }

  /* ---------- podgląd pozycji ----------
     Klik w kafelek na siatce otwiera podgląd, a nie od razu formularz: widać, co to jest,
     i można to odhaczyć, przesunąć albo skasować bez przechodzenia przez pola edycji. */

  function otworzPozycje(p) {
    if (p.typ === 'komunikacja') { S().ustawAktywny(p.id); location.hash = '#/social'; return; }
    if (p.typ === 'zadanie') return podgladZadania(p.id);
    if (p.typ === 'mail') return podgladMaila(p.id);
    if (p.typ === 'post' || p.typ === 'facebook' || p.typ === 'linkedin') return podgladPosta(p.id);
    if (p.typ === 'turniej') return PC.widoki.turnieje.szczegoly(p.id);
    if (p.typ === 'zamowienie') { location.hash = '#/zamowienia'; return; }   /* zamówienia edytuje się w wierszu na liście */
  }

  function linia(etykieta, wartosc) {
    if (!wartosc) return '';
    return '<div class="podglad__linia"><span class="podglad__etykieta">' + PC.util.esc(etykieta) +
      '</span><span>' + wartosc + '</span></div>';
  }

  function podgladZadania(id) {
    const u = U(), s = S();
    const z = s.znajdz('zadania', id);
    if (!z) return;
    const t = z.turniejId ? s.znajdz('turnieje', z.turniejId) : null;
    const osoba = z.osobaId ? s.znajdz('obsada', z.osobaId) : null;
    const dni = z.termin ? u.doDni(z.termin) : null;

    u.modal({
      tytul: z.tytul,
      tresc:
        '<div class="podglad">' +
        linia('Termin', z.termin
          ? u.fmtDataDluga(z.termin) + ' ' + (z.zrobione ? u.znacznik('zrobione', 'zielony')
            : u.znacznik(u.wzglednie(z.termin), dni < 0 ? 'czerwony' : (dni <= 3 ? 'bursztyn' : 'neutralny')))
          : '') +
        linia('Godzina', z.godzina ? u.esc(z.godzina) : '') +
        linia('Kategoria', z.kategoria ? u.esc(z.kategoria) : '') +
        linia('Priorytet', z.priorytet ? u.esc(z.priorytet) : '') +
        linia('Edycja', t ? u.esc('rocznik ' + t.rocznik + ' · ' + u.fmtZakres(t.dataOd, t.dataDo)) : '') +
        linia('Kto robi', osoba ? u.esc(osoba.imie) : '') +
        linia('Notatki', z.notatki ? u.esc(z.notatki) : '') +
        '<label class="podglad__check"><input type="checkbox" class="zadanie-check" id="pg-zrobione"' +
        (z.zrobione ? ' checked' : '') + '> Zrobione</label>' +
        '</div>',
      stopka:
        '<button class="btn btn--gro btn--cichy" id="pg-usun">Usuń</button>' +
        '<span class="rozpychacz"></span>' +
        (z.termin ? '<button class="btn" id="pg-jutro">Przesuń o dzień</button>' : '') +
        '<button class="btn" id="pg-edytuj">Otwórz listę</button>' +
        '<button class="btn btn--glowny" data-zamknij>Zamknij</button>',
      poOtwarciu(root) {
        root.querySelector('#pg-zrobione').onchange = (e) => {
          s.ustawStatusZadania(id, e.target.checked ? 'Zrobione' : 'Do zrobienia');
          u.zamknijModal();
        };
        /* pełna edycja idzie na listę zadań, gdzie wiersz uzupełnia się w bok */
        root.querySelector('#pg-edytuj').onclick = () => {
          u.zamknijModal();
          location.hash = '#/zadania';
        };
        const jutro = root.querySelector('#pg-jutro');
        if (jutro) jutro.onclick = () => {
          s.aktualizuj('zadania', id, { termin: u.przesun(z.termin, 1) });
          u.zamknijModal();
          u.toast('Przesunięte na ' + u.fmtData(u.przesun(z.termin, 1)) + '.');
        };
        root.querySelector('#pg-usun').onclick = () => {
          u.zamknijModal();
          u.potwierdz('Usunąć „' + z.tytul + '”?', 'Zadanie zniknie z kalendarza, checklisty i tablicy.',
            () => { s.usun('zadania', id); u.toast('Zadanie usunięte.'); });
        };
      }
    });
  }

  /* Post opublikowany albo zaplanowany: pełna treść do przeczytania i skopiowania. */
  function podgladPosta(id) {
    const u = U(), s = S();
    const p = s.znajdz('posty', id);
    if (!p) return;
    u.modal({
      tytul: p.tytul || 'Post',
      tresc:
        '<div class="podglad">' +
        linia('Kiedy', (p.dataPub ? u.fmtDataDluga(p.dataPub) : 'bez daty') + (p.godzina ? ', ' + u.esc(p.godzina) : '')) +
        linia('Kanał', u.esc(p.kanal || '')) +
        linia('Stan', u.esc(p.status || '')) +
        (p.link ? linia('Gdzie', '<a href="' + u.esc(p.link) + '" target="_blank" rel="noopener">' + u.esc(p.link) + '</a>') : '') +
        (p.notatki ? linia('Uwaga', u.esc(p.notatki)) : '') +
        '</div>' +
        (p.tresc ? '<pre class="szablon__tresc">' + u.esc(p.tresc) + '</pre>' : '<p class="przygaszone">Bez treści.</p>') +
        '<div class="filtry" style="margin-top:12px">' +
        (p.tresc ? '<button class="btn btn--maly" id="pg-kopiuj">Kopiuj treść</button> ' : '') +
        '<button class="btn btn--maly btn--cichy" id="pg-usun">Usuń post</button></div>',
      poOtwarciu: (root) => {
        const kop = root.querySelector('#pg-kopiuj');
        if (kop) kop.onclick = () => u.kopiuj(p.tresc, 'Treść posta w schowku.');
        root.querySelector('#pg-usun').onclick = () => {
          u.zamknijModal();
          u.potwierdz('Usunąć post „' + (p.tytul || '') + '”?', 'Post zniknie z kalendarza.',
            () => { s.usun('posty', id); u.toast('Post usunięty.'); });
        };
      }
    });
  }

  function podgladMaila(id) {
    const u = U(), s = S();
    const k = s.znajdz('kroki', id);
    if (!k) return;
    const t = s.znajdz('turnieje', k.turniejId);
    const sz = PC.maile.mail(k);
    const data = PC.maile.dataKroku(t, k);

    u.modal({
      tytul: sz ? sz.nazwa : k.szablonId,
      tresc:
        '<div class="podglad">' +
        linia('Kiedy', data ? u.fmtDataDluga(data) : 'bez daty') +
        linia('Odstęp', u.esc(PC.maile.opisKroku(k, t))) +
        linia('Odbiorcy', u.esc(k.typ || 'Trenerzy')) +
        linia('Edycja', t ? u.esc('rocznik ' + t.rocznik + ' · ' + u.fmtZakres(t.dataOd, t.dataDo)) : '') +
        (sz && sz.opis ? linia('Po co', u.esc(sz.opis)) : '') +
        linia('Stan', k.wyslano
          ? u.znacznik('wysłane ' + (k.dataWyslania ? u.fmtData(k.dataWyslania) : ''), 'zielony')
          : u.znacznik('do wysłania', 'bursztyn')) +
        '<label class="podglad__check"><input type="checkbox" class="zadanie-check" id="pg-wyslane"' +
        (k.wyslano ? ' checked' : '') + '> Wysłane</label>' +
        '</div>',
      stopka:
        '<button class="btn btn--gro btn--cichy" id="pg-usun-krok">Usuń krok</button>' +
        '<span class="rozpychacz"></span>' +
        '<button class="btn" id="pg-mailing">Otwórz mailing</button>' +
        '<button class="btn btn--glowny" data-zamknij>Zamknij</button>',
      poOtwarciu(root) {
        root.querySelector('#pg-wyslane').onchange = (e) => {
          s.aktualizuj('kroki', id, {
            wyslano: e.target.checked,
            dataWyslania: e.target.checked ? u.iso(u.dzis()) : ''
          });
          u.zamknijModal();
        };
        root.querySelector('#pg-mailing').onclick = () => {
          u.zamknijModal();
          location.hash = '#/mailing?turniej=' + k.turniejId;
        };
        root.querySelector('#pg-usun-krok').onclick = () => {
          u.zamknijModal();
          u.potwierdz('Usunąć ten krok ze ścieżki?',
            'Zniknie z kalendarza i ze ścieżki mailowej tej edycji. Sam szablon zostaje.',
            () => { s.usun('kroki', id); u.toast('Krok usunięty.'); });
        };
      }
    });
  }

  return {
    tytul: 'Kalendarz',
    podtytul: 'Co którego dnia trzeba zrobić',
    render, szczegolyDnia
  };
})();
