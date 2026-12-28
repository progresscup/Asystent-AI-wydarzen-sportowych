/* Widok: Pulpit - co wymaga uwagi dziś. */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.pulpit = (function () {
  const U = () => PC.util;
  const S = () => PC.store;

  function render(root) {
    const u = U(), s = S();
    const db = s.stan();
    const najbl = s.najblizszyTurniej();

    let html = '';

    /* --- najbliższy turniej --- */
    if (najbl) {
      const b = s.bilansTurnieju(najbl.id);
      const zesp = s.zespolyTurnieju(najbl.id);
      const dni = u.doDni(najbl.dataOd);
      const zadaniaT = db.zadania.filter((z) => z.turniejId === najbl.id);
      const zrobione = zadaniaT.filter((z) => z.zrobione).length;

      html += '<div class="karta" style="border-color:var(--zloto-ciemne)">' +
        '<div class="karta__naglowek">' +
        '<div><div class="kafelek__etykieta">Najbliższy turniej</div>' +
        '<h2 style="margin-top:4px">' + u.esc(najbl.nazwa) + '</h2>' +
        '<div class="male">' + u.fmtZakres(najbl.dataOd, najbl.dataDo) + ' &middot; ' + u.esc(najbl.miejsce) +
        ' &middot; ' + u.esc(najbl.format) + '</div></div>' +
        '<span class="rozpychacz"></span>' +
        '<div style="text-align:right"><div style="font-size:30px;font-weight:700;color:var(--zloto);line-height:1">' +
        (dni === 0 ? 'DZIŚ' : dni) + '</div>' +
        (dni === 0 ? '' : '<div class="male">' + u.odmiana(dni, 'dzień', 'dni', 'dni') + ' do startu</div>') +
        '</div></div>' +
        '<div class="pary">' +
        para('Zgłoszone zespoły', zesp.length + (najbl.limit ? ' / ' + najbl.limit : '')) +
        para('Potwierdzone', zesp.filter((z) => z.status === 'Potwierdzony').length) +
        para('Wpłacono', u.zl(b.wplacono)) +
        para('Do zainkasowania', '<span style="color:' + (b.brakuje > 0 ? 'var(--bursztyn)' : 'var(--zielony)') + '">' + u.zl(b.brakuje) + '</span>') +
        para('Zadania', zrobione + ' / ' + zadaniaT.length) +
        '</div>' +
        '<button class="btn btn--glowny" data-turniej="' + najbl.id + '">Otwórz turniej</button> ' +
        '<a class="btn" href="#/zespoly?turniej=' + najbl.id + '">Zapisy na ten turniej</a>' +
        '</div>';
    } else {
      html += '<div class="karta">' + u.pusto('Nie masz zaplanowanego żadnego przyszłego turnieju.',
        '<a class="btn btn--glowny" href="#/turnieje">Przejdź do turniejów</a>') + '</div>';
    }

    /* --- dziś --- */
    const dzisIso = u.iso(u.dzis());
    const dzisPoz = s.pozycjeDnia(dzisIso);
    html += '<div class="karta"><div class="karta__naglowek">' +
      '<h2>Dziś, ' + u.fmtDataDluga(dzisIso) + '</h2>' +
      '<a class="btn btn--maly" href="#/kalendarz">Kalendarz</a></div>';
    if (!dzisPoz.length) {
      html += '<div class="pusto"><p>Na dziś nic nie jest zaplanowane.</p></div>';
    } else {
      html += '<div class="tydzien__karty">' + dzisPoz.map((p) =>
        '<div class="chip chip--' + p.kolor + '" data-dzis-poz="' +
        u.esc(JSON.stringify({ typ: p.typ, id: p.id })) + '">' + u.esc(p.tytul) + '</div>').join('') + '</div>';
    }
    html += '</div>';

    /* --- alerty --- */
    const alerty = s.alerty();
    html += '<div class="siatka-2">';
    html += '<div class="karta"><div class="karta__naglowek"><h2>Wymaga uwagi</h2>' +
      '<span class="znacznik znacznik--' + (alerty.length ? 'bursztyn' : 'zielony') + '">' + alerty.length + '</span></div>';
    if (!alerty.length) {
      html += '<div class="pusto"><p>Nic nie wisi. Wszystkie terminy i stany są pod kontrolą.</p></div>';
    } else {
      html += alerty.slice(0, 12).map((a) =>
        '<div class="alert alert--' + a.waga + '"><span>' + u.esc(a.tekst) + '</span>' +
        '<a href="' + a.gdzie + '">otwórz →</a></div>').join('');
    }
    html += '</div>';

    /* --- zadania najbliższe --- */
    html += '<div class="karta"><div class="karta__naglowek"><h2>Najbliższe zadania</h2>' +
      '<a class="btn btn--maly" href="#/kalendarz">Tablica</a></div>';
    const naj = s.zadaniaOtwarte()
      .filter((z) => z.termin)
      .sort((a, b) => String(a.termin).localeCompare(String(b.termin)))
      .slice(0, 10);
    if (!naj.length) {
      html += '<div class="pusto"><p>Brak otwartych zadań z terminem.</p></div>';
    } else {
      html += '<ul class="lista-prosta">' + naj.map((z) => {
        const t = z.turniejId ? s.znajdz('turnieje', z.turniejId) : null;
        const dni = u.doDni(z.termin);
        const kolor = dni < 0 ? 'czerwony' : (dni <= 3 ? 'bursztyn' : 'neutralny');
        return '<li><input type="checkbox" class="zadanie-check" data-zrobione="' + z.id + '">' +
          '<div><div>' + u.esc(z.tytul) + '</div>' +
          (t ? '<div class="male">' + u.esc(t.nazwa) + '</div>' : '') + '</div>' +
          '<span class="rozpychacz"></span>' +
          u.znacznik(u.wzglednie(z.termin), kolor) + '</li>';
      }).join('') + '</ul>';
    }
    html += '</div></div>';

    /* --- kalendarz --- */
    html += '<div class="karta"><div class="karta__naglowek"><h2>Kalendarz turniejów</h2>' +
      '<a class="btn btn--maly" href="#/zespoly">Zapisy</a>' +
      '<a class="btn btn--maly" href="#/turnieje">Zarządzaj turniejami</a></div>' +
      '<div class="tabela-otoczka"><table class="tabela"><thead><tr>' +
      '<th>Termin</th><th>Turniej</th><th>Format</th><th class="num">Zespoły</th>' +
      '<th class="num">Wpłacono</th><th>Status</th><th></th></tr></thead><tbody>' +
      s.turniejeChrono().map((t) => {
        const b = s.bilansTurnieju(t.id);
        const minal = u.doDni(t.dataDo || t.dataOd) < 0;
        return '<tr class="is-klikalny" data-turniej="' + t.id + '"' + (minal ? ' style="opacity:.55"' : '') + '>' +
          '<td class="mocne">' + u.fmtZakres(t.dataOd, t.dataDo) + '</td>' +
          '<td>' + u.esc(t.nazwa) + '</td>' +
          '<td class="przygaszone">' + u.esc(t.format) + '</td>' +
          '<td class="num">' + b.zespolow + (t.limit ? ' / ' + t.limit : '') + '</td>' +
          '<td class="num">' + u.zl(b.wplacono) + '</td>' +
          '<td>' + statusZnacznik(t.statusZapisow) + '</td>' +
          '<td class="num przygaszone">' + (minal ? '—' : u.wzglednie(t.dataOd)) + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';

    root.innerHTML = html;

    root.querySelectorAll('[data-turniej]').forEach((el) => {
      el.onclick = () => PC.widoki.turnieje.szczegoly(el.getAttribute('data-turniej'));
    });
    root.querySelectorAll('[data-dzis-poz]').forEach((el) => {
      el.onclick = () => {
        const p = JSON.parse(el.getAttribute('data-dzis-poz'));
        if (p.typ === 'turniej') PC.widoki.turnieje.szczegoly(p.id);
        else if (p.typ === 'zadanie') location.hash = '#/zadania';   /* zadania edytuje się w wierszu na liście */
        else if (p.typ === 'zamowienie') location.hash = '#/zamowienia';
      };
    });
    root.querySelectorAll('[data-zrobione]').forEach((el) => {
      el.onchange = () => {
        S().aktualizuj('zadania', el.getAttribute('data-zrobione'), { zrobione: true });
        U().toast('Zadanie odhaczone.');
      };
    });
  }

  function para(etykieta, wartosc) {
    return '<div><div class="para__etykieta">' + PC.util.esc(etykieta) + '</div>' +
      '<div class="para__wartosc mocne">' + wartosc + '</div></div>';
  }


  function statusZnacznik(status) {
    const mapa = {
      'Zapisy otwarte': 'zielony',
      'Brak wolnych miejsc': 'bursztyn',
      'Zamknięte': 'neutralny',
      'Zakończony': 'neutralny'
    };
    return PC.util.znacznik(status || '—', mapa[status] || 'neutralny');
  }

  return { tytul: 'Pulpit', podtytul: 'Stan cyklu na dziś', render: render, statusZnacznik: statusZnacznik };
})();
