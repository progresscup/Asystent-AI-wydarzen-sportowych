/* Gmina, powiat i województwo wnioskodawcy. Wynikają z siedziby w KRS, a bez KRS z adresu (/api/siedziba, adres.py).
   Każda zmiana KRS albo adresu ustala je od nowa. Wybór ręczny w profilu zostaje do następnej takiej zmiany.
   Gdy miejscowości o tej nazwie jest kilka, `opcje` trzymają gminy do wyboru w polu Gmina w profilu. */

window.PC = window.PC || {};

PC.siedziba = (function () {
  const POLA = ['wojewodztwo', 'powiat', 'gmina'];
  const profil = () => PC.store.stan().profil || {};
  const klucz = (p) => [String(p.krs || '').replace(/\D/g, ''), p.miejscowosc, p.ulica, p.kod].map((x) => String(x || '').trim()).join('|');
  const goly = (x) => String(x || '').replace(/\s*\(.*\)$/, '');      /* „Mielec (gmina wiejska)” ze spisu, „Mielec” z geokodera */
  const ten = (a, b) => POLA.every((k) => goly(a[k]) === goly(b[k]));
  let wToku = '', zegar = 0;

  /* Przerysowanie w trakcie pisania: niedokończony wpis wraca na miejsce razem z kursorem i przewinięciem. */
  function trzymajPole(rysuj) {
    const el = document.activeElement, pole = el && el.getAttribute && el.getAttribute('data-k'), y = window.scrollY;
    const wpis = pole && el.tagName !== 'SELECT' ? { w: el.value, od: el.selectionStart, do: el.selectionEnd } : null;
    rysuj();
    const nowe = pole && document.querySelector('[data-k="' + pole + '"]');
    if (!nowe || nowe === document.activeElement) return;
    if (wpis) nowe.value = wpis.w;
    nowe.focus({ preventScroll: true });
    if (wpis) try { nowe.setSelectionRange(wpis.od, wpis.do); } catch (e) { /* pole bez zaznaczania */ }
    window.scrollTo(0, y);
  }

  function zapisz(k, obszar, opcje) {
    trzymajPole(() => PC.store.zmien((db) => { db.profil = Object.assign({}, db.profil, obszar || {}, { obszarZ: k, obszarOpcje: opcje || [] }); }));
  }

  function ustal() {
    const p = profil(), k = klucz(p);
    if (p.obszarZ === k || wToku === k || k === '|||' || !(p.krs || p.miejscowosc)) return;
    clearTimeout(zegar);
    zegar = setTimeout(() => {
      wToku = k;
      fetch('/api/siedziba?' + new URLSearchParams({ krs: String(p.krs || '').replace(/\D/g, ''), miejscowosc: p.miejscowosc || '', ulica: p.ulica || '', kod: p.kod || '' }))
        .then((r) => r.json()).then((d) => {
          wToku = '';
          const t = profil();
          if (klucz(t) !== k) return ustal();
          if (!d.ok) return;
          if (d.obszar) zapisz(k, d.obszar);
          else if (d.opcje.length && !d.opcje.some((o) => ten(o, t))) zapisz(k, { wojewodztwo: d.opcje.some((o) => o.wojewodztwo === t.wojewodztwo) ? t.wojewodztwo : '', powiat: '', gmina: '' }, d.opcje);
          else zapisz(k);
          PC.patronaty.szukaj();
        }).catch(() => { wToku = ''; });
    }, 250);
  }

  /* gminy pasujące do województwa i powiatu, które już są w profilu */
  function opcje() {
    const p = profil();
    return p.gmina ? [] : (p.obszarOpcje || []).filter((x) => (!p.wojewodztwo || x.wojewodztwo === p.wojewodztwo) && (!p.powiat || goly(x.powiat) === goly(p.powiat)));
  }

  /* pole Gmina w profilu: wybór wstawia też powiat i województwo */
  function listaHTML() {
    const u = PC.util, w = profil().wojewodztwo;
    return '<option value="">wybierz</option>' + opcje().map((x) => '<option value="' + x.teryt + '">' + u.esc(x.gmina + ', powiat ' + x.powiat + (w ? '' : ', ' + x.wojewodztwo)) + '</option>').join('');
  }

  function wybierz(teryt) {
    if (!teryt) return;
    fetch('/api/siedziba?teryt=' + teryt).then((r) => r.json()).then((d) => {
      if (!d.obszar) throw new Error();
      zapisz(klucz(profil()), d.obszar);
      PC.patronaty.szukaj();
    }).catch(() => PC.util.toast('Spis gmin nie odpowiada. Spróbuj za chwilę.', 'blad'));
  }

  return { ustal: ustal, trzymajPole: trzymajPole, opcje: opcje, listaHTML: listaHTML, wybierz: wybierz };
})();
