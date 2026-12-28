/* Widok: Patronaty i wnioski.

   Patronaty (js/patronaty.js): instytucje dla obszaru z profilu, ich formularze i zasady. Druga zakładka
   stoi na wspólnym edytorze (pismo-edytor.js): u góry szablon urzędu wgrany z pliku i rozłożony na okna,
   pod nim pismo od zera rozłożone na fragmenty. Otwarty szablon zajmuje całą zakładkę. Stąd idą też dane do modelu: profil bez logo i numeru
   konta oraz wybrany turniej. Brakującą daną model zostawia jako [uzupełnij: ...]. */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.asystent = (function () {
  const S = () => PC.store;

  let tryb = 'instytucje';   /* instytucje: kto obejmuje patronatem; nowe: szablon z pliku albo pismo od zera */

  let powrot = '';           /* skąd otwarto formularz, gdy nie z listy instytucji */
  let zFormularzem = false;  /* w Patronatach otwarty jest formularz urzędu zamiast listy instytucji */

  /* To, co wynika z harmonogramu: AI nie pyta o rzeczy, które panel już wie. */
  function rozgrywki(t) {
    const h = t.harmonogram || {}, l = S().stan().mecze.filter((m) => m.turniejId === t.id && m.godzina), p = PC.widoki.harmonogram.plan(t), f = l.length || h.formula ? PC.widoki.harmonogram.formula(t, p) : null;
    if (!l.length && !f) return '';
    const o = f && p.nazwy.length > 1 ? PC.formuly.opis(f, p.nazwy.length, PC.uklad.dni(t).length) : null, w = {};
    if (o) { w.system = o.przebieg; w.meczeKazdejDruzyny = o.dane[0][1]; }
    w.minutyMeczu = p.mecz; w.liczbaBoisk = p.boiska;
    if (!l.length) return w;
    const min = (g) => { const x = String(g).split(':'); return x[0] * 60 + Number(x[1]); }, godz = (n) => ('0' + Math.floor(n / 60)).slice(-2) + ':' + ('0' + n % 60).slice(-2);
    w.liczbaBoisk = new Set(l.map((m) => m.boisko).filter(Boolean)).size || p.boiska;
    w.liczbaMeczow = l.length;
    w.dni = Array.from(new Set(l.map((m) => m.dzien || ''))).map((d) => {
      const g = l.filter((m) => (m.dzien || '') === d), x = g.map((m) => min(m.godzina));
      return { dzien: d, liczbaMeczow: g.length, pierwszyMecz: godz(Math.min.apply(null, x)), koniecOstatniegoMeczu: godz(Math.max.apply(null, x) + Number(p.mecz || 0)), fazy: Array.from(new Set(g.map((m) => m.faza).filter(Boolean))) };
    });
    const gr = {};
    Object.keys(p.grupy || {}).forEach((n) => { gr[p.grupy[n]] = (gr[p.grupy[n]] || 0) + 1; });
    if (Object.keys(gr).length) w.druzynyWGrupach = gr;
    return w;
  }

  function daneTurnieju(t) {
    if (!t) return {};
    const zesp = S().zespolyTurnieju(t.id).filter((z) => z.status !== 'Rezygnacja');
    const zawodnicy = zesp.reduce((a, z) => a + Number(z.liczbaZawodnikow || 0), 0);
    const a = PC.widoki.wyniki.autoTeksty(t);
    return {
      rozgrywki: rozgrywki(t), zasadyGry: a.zasady, nagrody: a.nagrody, programDnia: a.program,
      nazwa: t.nazwa, dataOd: t.dataOd, dataDo: t.dataDo, miejsce: t.miejsce, rocznik: t.rocznik,
      kategoria: t.kategoria, format: t.format, limitZespolow: t.limit, numerEdycji: t.edycjaNr,
      terminWpisowego: t.terminWpisowego, statusZapisow: t.statusZapisow,
      zgloszoneZespoly: zesp.length || '', zawodnicy: zawodnicy || '',
      linkZapisow: S().stan().ustawienia.linkZapisow || ''
    };
  }

  function profilDoModelu() {
    const p = Object.assign({}, S().stan().profil || {});
    delete p.logo; delete p.misja;
    delete p.konto; delete p.bank;   /* konto nie jest potrzebne do pisma, więc nie wychodzi z przeglądarki */
    /* dorobek z doliczonymi turniejami z panelu zamiast liczb wpisanych na sztywno */
    const d = PC.widoki.profil.dorobek(p);
    ['edycje', 'zespolyLacznie', 'zawodnicyLacznie', 'odRoku', 'obiektySportowe'].forEach((k) => {
      if (d[k] !== '' && d[k] !== 0) p[k] = d[k];
    });
    delete p.stanNa;
    p.historia = PC.widoki.profil.historia(p);
    delete p.krsPodpis;
    return p;
  }

  function render(root) {
    root.innerHTML = '<div class="zakladki pw-zakladki">' +
      '<button class="' + (tryb === 'instytucje' ? ' is-aktywna' : '') + '" data-tryb="instytucje">Patronaty</button>' +
      '<button class="' + (tryb === 'nowe' ? ' is-aktywna' : '') + '" data-tryb="nowe">Napisz od zera</button></div>' +
      '<div id="as-tresc"></div>';
    root.querySelectorAll('[data-tryb]').forEach((b) => { b.onclick = () => { tryb = b.getAttribute('data-tryb'); zFormularzem = false; render(root); }; });
    const tresc = root.querySelector('#as-tresc');
    if (tryb === 'instytucje') return void (zFormularzem ? PC.pismoPatronat : PC.patronaty).render(tresc);
    tresc.innerHTML = '<div id="as-szablon"></div><div id="as-nowe"></div>';
    PC.pismoWgrane.render(tresc.firstChild);
    PC.pismoNowe.render(tresc.lastChild);
  }

  /* Formularz pobrany ze strony urzędu, już rozłożony na pola. */
  function formularz(pismo) {
    tryb = 'instytucje'; zFormularzem = true; powrot = '';
    PC.pismoPatronat.zSerwera(pismo);
    render(document.querySelector('#view'));
    window.scrollTo(0, 0);
  }

  /* Wzór z innej zakładki, np. z naboru. Powrót prowadzi tam, skąd przyszedł. */
  function otworz(pismo, skad) {
    tryb = 'instytucje'; zFormularzem = true; powrot = skad;
    PC.pismoPatronat.zSerwera(pismo);
    location.hash = '#/asystent';
    window.scrollTo(0, 0);
  }

  /* Powrót z formularza do listy instytucji. */
  function patronaty() {
    zFormularzem = false;
    if (powrot) { location.hash = powrot; powrot = ''; return; }
    render(document.querySelector('#view'));
  }

  /* Instytucja bez formularza: wniosek od zera z gotowym adresatem. */
  function pismoDo(adresat) {
    tryb = 'nowe';
    PC.pismoWgrane.zamknij();
    PC.pismoNowe.dla(adresat);
    render(document.querySelector('#view'));
    window.scrollTo(0, 0);
  }

  return { formularz, otworz, skad: () => powrot, patronaty, pismoDo, tytul: 'Patronaty i wnioski', podtytul: 'Formularze i zasady patronatów oraz pisma z podglądem', render, profilDoModelu, daneTurnieju };
})();
