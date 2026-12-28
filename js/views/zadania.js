/* Widok: Zadania - planer z terminami liczonymi od dat turniejów.

   Zadania uzupełniasz w wierszu: tytuł, termin, priorytet i event bez otwierania okna. */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.zadania = (function () {
  const U = () => PC.util;
  const S = () => PC.store;

  const filtry = { turniej: '', pokaz: 'otwarte', szukaj: '' };

  function opcjeEventow() {
    return [{ wartosc: '', tekst: 'bez eventu' }].concat(
      PC.store.turniejeChrono().map((t) => ({ wartosc: t.id, tekst: PC.util.etykietaTurnieju(t) })));
  }

  /* Nowy wiersz z terminem dnia, na którym jesteś. Resztę uzupełniasz w tym samym wierszu. */
  function nowe(dataIso, turniejId) {
    const termin = (typeof dataIso === 'string' && dataIso) ? dataIso : U().iso(new Date());
    const rek = S().dodaj('zadania', {
      tytul: '', notatki: '', zrobione: false, status: 'Do zrobienia', termin: termin,
      priorytet: 'Zwykły', kategoria: '',
      turniejId: (typeof dataIso === 'string' ? turniejId : filtry.turniej.replace('_brak', '')) || ''
    });
    U().fokusNa('zadania', rek.id, 'tytul');
    S().odswiez();
  }

  function usunZadanie(id) {
    const z = S().znajdz('zadania', id);
    if (!z) return;
    const tytul = String(z.tytul || '').trim();
    if (!tytul) { S().usun('zadania', id); return; }
    U().potwierdz('Usunąć zadanie?', '„' + tytul + '” zniknie z planera i z kalendarza.',
      () => { S().usun('zadania', id); U().toast('Zadanie usunięte.'); });
  }

  function grupa(z) {
    const dni = U().doDni(z.termin);
    if (z.zrobione) return { klucz: '9-zrobione', tytul: 'Zrobione' };
    if (S().poTurnieju(z)) return { klucz: '8-po', tytul: 'Zakończone turnieje' };
    if (dni === null) return { klucz: '5-bez', tytul: 'Bez terminu' };
    if (dni < 0) return { klucz: '0-spoznione', tytul: 'Po terminie' };
    if (dni === 0) return { klucz: '1-dzis', tytul: 'Dziś' };
    if (dni <= 7) return { klucz: '2-tydzien', tytul: 'W tym tygodniu' };
    if (dni <= 30) return { klucz: '3-miesiac', tytul: 'W ciągu miesiąca' };
    return { klucz: '4-pozniej', tytul: 'Później' };
  }

  function render(root) {
    const u = U(), s = S();
    const turnieje = s.turniejeChrono();

    let html = '<div class="filtry">' +
      '<button class="btn btn--glowny" id="nowe">+ Nowe zadanie</button>' +
      '<input type="search" id="f-szukaj" placeholder="Szukaj w zadaniach…" value="' + u.esc(filtry.szukaj) + '">' +
      '<select id="f-turniej"><option value="">Wszystkie turnieje</option>' +
      '<option value="_brak"' + (filtry.turniej === '_brak' ? ' selected' : '') + '>Bez turnieju</option>' +
      turnieje.map((t) => '<option value="' + t.id + '"' + (filtry.turniej === t.id ? ' selected' : '') + '>' +
        u.esc(u.fmtZakres(t.dataOd, t.dataDo) + ' - ' + t.nazwa) + '</option>').join('') + '</select>' +
      '<select id="f-pokaz">' +
      ['otwarte', 'wszystkie', 'zrobione'].map((o) =>
        '<option value="' + o + '"' + (filtry.pokaz === o ? ' selected' : '') + '>' + o + '</option>').join('') +
      '</select></div><div id="lista-zadan"></div>';

    root.innerHTML = html;
    root.querySelector('#nowe').onclick = nowe;
    const sz = root.querySelector('#f-szukaj');
    sz.oninput = () => { filtry.szukaj = sz.value; rysujListe(root); };
    const ft = root.querySelector('#f-turniej');
    ft.onchange = () => { filtry.turniej = ft.value; rysujListe(root); };
    const fp = root.querySelector('#f-pokaz');
    fp.onchange = () => { filtry.pokaz = fp.value; rysujListe(root); };

    rysujListe(root);
  }

  function rysujListe(root) {
    const u = U(), s = S();
    const cel = root.querySelector('#lista-zadan');
    const q = u.klucz(filtry.szukaj);

    const lista = s.stan().zadania.filter((z) => {
      if (filtry.pokaz === 'otwarte' && z.zrobione) return false;
      if (filtry.pokaz === 'zrobione' && !z.zrobione) return false;
      if (filtry.turniej === '_brak' && z.turniejId) return false;
      if (filtry.turniej && filtry.turniej !== '_brak' && z.turniejId !== filtry.turniej) return false;
      if (q && u.klucz([z.tytul, z.notatki].join(' ')).indexOf(q) === -1) return false;
      return true;
    }).sort((a, b) =>
      String(a.termin || '9999').localeCompare(String(b.termin || '9999')) ||
      String(a.tytul).localeCompare(String(b.tytul), 'pl'));

    if (!lista.length) {
      cel.innerHTML = '<div class="karta">' + u.pusto('Nic tu nie ma. Dodaj zadanie albo wygeneruj checklistę z karty turnieju.') + '</div>';
      return;
    }

    const grupy = new Map();
    lista.forEach((z) => {
      const g = grupa(z);
      if (!grupy.has(g.klucz)) grupy.set(g.klucz, { tytul: g.tytul, zadania: [] });
      grupy.get(g.klucz).zadania.push(z);
    });

    cel.innerHTML = Array.from(grupy.keys()).sort().map((k) => {
      const g = grupy.get(k);
      const pilna = k === '0-spoznione';
      return '<div class="karta"><div class="karta__naglowek">' +
        '<h2>' + u.esc(g.tytul) + '</h2>' +
        u.znacznik(g.zadania.length, pilna ? 'czerwony' : 'neutralny') + '</div>' +
        '<ul class="lista-prosta lista-zadan">' + g.zadania.map((z) => {
          const dni = u.doDni(z.termin);
          const kolor = z.zrobione ? 'neutralny' : (dni === null ? 'neutralny' : dni < 0 ? 'czerwony' : dni <= 3 ? 'bursztyn' : 'neutralny');
          const kom = (pole, opcje) => u.komorka(Object.assign({ kol: 'zadania', id: z.id, pole: pole, wartosc: z[pole] }, opcje || {}));
          return '<li><input type="checkbox" class="zadanie-check" data-zad="' + z.id + '"' + (z.zrobione ? ' checked' : '') + '>' +
            '<div style="flex:1;min-width:0" class="' + (z.zrobione ? 'zadanie--zrobione' : '') + '">' +
            kom('tytul', { placeholder: 'co do zrobienia' }) + '</div>' +
            '<span style="width:130px">' + kom('termin', { typ: 'date' }) + '</span>' +
            (z.termin ? u.znacznik(u.wzglednie(z.termin), kolor) : '') +
            '<span style="width:110px">' + kom('priorytet', { typ: 'select', opcje: PC.seed.PRIORYTETY, puste: false }) + '</span>' +
            '<span style="width:150px">' + kom('turniejId', { typ: 'select', opcje: opcjeEventow(), puste: false }) + '</span>' +
            '<button class="ikonka" data-usun="' + z.id + '" title="Usuń">🗑</button></li>';
        }).join('') + '</ul></div>';
    }).join('');

    cel.querySelectorAll('[data-zad]').forEach((el) => {
      el.onchange = () => {
        S().aktualizuj('zadania', el.getAttribute('data-zad'), { zrobione: el.checked });
        rysujListe(root);
      };
    });
    cel.querySelectorAll('[data-usun]').forEach((el) =>
      el.onclick = () => usunZadanie(el.getAttribute('data-usun')));
    u.podepnijKomorki(cel);
  }

  return { tytul: 'Zadania', podtytul: 'Planer cyklu', render, nowe };
})();
