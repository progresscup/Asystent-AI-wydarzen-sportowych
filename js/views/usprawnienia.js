/* Widok: Usprawnienia - co nie zadziałało w tej edycji, dlaczego i co zmienić na kolejne.
   Przyczyny szuka się metodą „5 razy dlaczego”: `czemu` to lista {p: pytanie, o: odpowiedź},
   a ostatnia odpowiedź jest przyczyną, gdy organizator albo AI zakończy analizę (`koniec`). Pytania może zadawać AI (czemu_ai.py), odpowiada organizator.
   Punkty niezałatwione przechodzą na widok następnych turniejów, aż ktoś je odhaczy. */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.usprawnienia = (function () {
  const U = () => PC.util;
  const S = () => PC.store;
  const ILE = 5, mysli = new Set(), ocenia = {};   // ocenia: id -> klucze odpowiedzi, na które czekamy
  const kroki = (x) => (Array.isArray(x.czemu) ? x.czemu : []).filter((k) => String(k.o || '').trim());
  const pusty = (x) => !String(x.problem || '').trim() && !String(x.zmiana || '').trim() && !kroki(x).length;
  /* „nie wiem” kończy łańcuch, ale nie jest przyczyną */
  const niewiem = (o) => /^(nie wiem|nie wiadomo|nie pami[eę]tam|brak|[?.-]+)[.!?]*$/i.test(String(o || '').trim());
  const ostatni = (l) => { const k = l.filter((y) => String(y.o || '').trim() && !niewiem(y.o)); return k.length > 1 ? k[k.length - 1] : null; };
  const przyczyna = (x) => { const k = ostatni(kroki(x)); return k ? k.o.trim() : ''; };

  /* usprawnienie wynika z przyczyny, więc bez analizy nie widać go nigdzie, także wpisanego dawniej (tekst zostaje w danych).
     poAI: AI zakończyło analizę, choć część odpowiedzi to „nie wiem” */
  const poAnalizie = (x) => (przyczyna(x) || (x.poAI && kroki(x).length > 1)) &&
    (kroki(x).length >= ILE || !!(x.koniec === undefined ? x.poAI || String(x.zmiana || '').trim() : x.koniec));
  const zmiana = (x) => (poAnalizie(x) ? String(x.zmiana || '').trim() : '');

  function wiersz(x) {
    const u = U(), pole = (k, e, p) => '<textarea rows="1" data-us="' + k + '" aria-label="' + e + '" placeholder="' + p + '">' + u.esc(x[k] || '') + '</textarea>';
    return '<div class="us__karta" data-us-id="' + x.id + '"><label class="us__pole us__pole--problem"><span>Problem</span>' + pole('problem', 'Co nie zadziałało', 'Co nie zadziałało') +
      '<button class="wb__ik" data-us-usun="1" title="Usuń">✕</button></label><div class="us__czemu"></div>' +
      '<label class="us__pole us__pole--zmiana"' + (poAnalizie(x) ? '' : ' hidden') + '><span>Usprawnienie</span>' + pole('zmiana', 'Co usprawnić', 'Co usprawnić na kolejne') + '</label><div class="us__propozycja" hidden></div></div>';
  }

  /* odpowiedzi i jedno puste pole na następne „dlaczego” */
  function lancuch(x) {
    const l = (Array.isArray(x.czemu) ? x.czemu : []).slice(0, ILE), k = l.filter((y, i) => String(y.o || '').trim() || (y.p && i === l.length - 1));
    if (poAnalizie(x)) return k.filter((y) => String(y.o || '').trim());
    return k.length < ILE && (!k.length || String(k[k.length - 1].o || '').trim()) ? k.concat({ p: '', o: '' }) : k;
  }
  /* Pod odpowiedzią: komentarz AI, oparty na sprawdzeniach JEV, których nie widać. Zostaje w x.oceny pod kluczem z pytania i odpowiedzi;
     numer na początku podbij, gdy zmienią się zasady oceny. */
  const klucz = (x, k) => ['2', String(x.problem || '').trim(), String(k.p || '').trim(), String(k.o || '').trim()].join('|');
  function ocenaHTML(x, k) {
    if (!String(k.o || '').trim()) return '';
    const u = U(), o = (x.oceny || {})[klucz(x, k)] || {}, czeka = (ocenia[x.id] || []).indexOf(klucz(x, k)) !== -1;
    return o.kom ? '<p>' + u.esc(o.kom) + '</p>' : czeka ? '<p class="us__czeka">Sprawdzam…</p>' : o.blad ? '<p class="us__czeka">' + u.esc(o.blad) + '</p>' : '';
  }
  /* Dopisek pod odpowiedzią przesuwa to, co niżej: w trakcie kliknięcia czeka, żeby przycisk nie uciekł spod kursora. */
  let wcisniety = false;
  document.addEventListener('pointerdown', () => { wcisniety = true; }, true);
  ['pointerup', 'pointercancel'].forEach((e) => document.addEventListener(e, () => { wcisniety = false; }, true));
  const poPuszczeniu = (co) => { if (wcisniety) setTimeout(() => poPuszczeniu(co), 60); else co(); };

  /* sprawdza odpowiedzi, które nie mają jeszcze oceny; pokaz() odświeża same oceny, bez ruszania pól */
  function ocen(id, pokaz) {
    const rek = () => S().znajdz('usprawnienia', id), x = rek();
    if (!x || !String(x.problem || '').trim()) return;
    const l = (x.czemu || []).slice(0, ILE), wtoku = ocenia[id] || (ocenia[id] = []), k = l.map((y) => klucz(x, y));
    const ktore = l.map((y, i) => i).filter((i) => String(l[i].o || '').trim() && wtoku.indexOf(k[i]) === -1 && !((x.oceny || {})[k[i]] || {}).kom && !((x.oceny || {})[k[i]] || {}).blad);
    if (!ktore.length) return;
    ktore.forEach((i) => wtoku.push(k[i])); pokaz();
    const wyslij = (co) => fetch('/api/czemu', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ problem: x.problem, czemu: l.map((y) => ({ p: y.p, o: y.o })), ktore: ktore.map((i) => i + 1) }, co)) })
      .then((r) => r.json()).then((d) => { if (!d.ok) throw new Error(d.blad || 'Nie udało się sprawdzić odpowiedzi.'); return d; });
    const wpisz = (co) => {
      const y = rek(); if (!y) return;
      const teraz = (y.czemu || []).map((z) => klucz(y, z)), o = {};
      Object.keys(y.oceny || {}).forEach((z) => { if (teraz.indexOf(z) !== -1) o[z] = y.oceny[z]; });
      ktore.forEach((i) => { if (teraz.indexOf(k[i]) !== -1) o[k[i]] = Object.assign({}, o[k[i]], co(String(i + 1))); });
      S().aktualizujCicho('usprawnienia', id, { oceny: o }); pokaz();
    };
    let spr = {}, blad = '';
    wyslij({ tryb: 'sprawdz' }).then((d) => { spr = d.sprawdzenia; }).catch((e) => { blad = e.message; })
      .then(() => wyslij({ tryb: 'komentarz', sprawdzenia: spr })).then((d) => wpisz((n) => ({ kom: d.komentarze[n] || '', blad: d.komentarze[n] ? '' : blad })))
      .catch((e) => wpisz(() => ({ blad: e.message })))
      .then(() => { ocenia[id] = ocenia[id].filter((z) => !ktore.some((i) => k[i] === z)); pokaz(); });
  }

  /* przed zaznaczeniem przyczyny: pytanie AI i zaznaczenie; po nim: propozycja i powrót do pytań */
  function guziki(x) {
    const po = poAnalizie(x), b = (atr, t) => '<button class="btn btn--maly" ' + atr + '>' + t + '</button>';
    return '<div class="us__guziki">' + (mysli.has(x.id) ? b('data-us-ai disabled', 'Myślę…') : b('data-us-ai', po ? 'Zaproponuj usprawnienie' : 'Zapytaj z AI')) +
      (po ? (kroki(x).length < ILE ? b('data-us-koniec="0"', 'Pytaj dalej') : '') : b('data-us-koniec="1"' + (przyczyna(x) ? '' : ' hidden'), 'To jest przyczyna')) + '</div>';
  }

  function czemuHTML(x) {
    const u = U(), l = lancuch(x);
    return l.map((k, i) => '<label class="us__krok"><i>' + (i + 1) + '</i><span data-us-pyt>' + u.esc(k.p || 'Dlaczego?') + '</span><textarea rows="1" data-us-czemu="' + i + '" aria-label="' + u.esc(k.p || 'Dlaczego?') + '">' + u.esc(k.o || '') + '</textarea><em>Przyczyna</em></label><div class="us__ocena" data-us-ocena="' + i + '">' + ocenaHTML(x, k) + '</div>').join('') +
      guziki(x);
  }

  function dawny(x, t) {
    const u = U();
    return '<label class="us__dawny' + (x.zrobione ? ' is-zrobione' : '') + '"><input type="checkbox" class="zadanie-check" data-us-zrob="' + x.id + '"' + (x.zrobione ? ' checked' : '') + '>' +
      '<span><strong>' + u.esc(zmiana(x) || x.problem) + '</strong>' + (zmiana(x) && x.problem ? '<span class="male">' + u.esc(x.problem) + (przyczyna(x) ? ' → ' + u.esc(przyczyna(x)) : '') + '</span>' : '') + '</span>' +
      '<span class="male">' + u.esc(t.nazwa) + '</span></label>';
  }

  function render(root) {
    const u = U(), s = S(), t = s.aktywnyTurniej();
    if (!t) { root.innerHTML = u.bezTurnieju(); return; }
    const l = s.stan().usprawnienia, moje = l.filter((x) => x.turniejId === t.id);
    const dawne = s.turniejeChrono().filter((y) => y.id !== t.id && String(y.dataOd) < String(t.dataOd)).reverse()
      .reduce((a, y) => a.concat(l.filter((x) => x.turniejId === y.id && (zmiana(x) || String(x.problem || '').trim()) && (!x.zrobione || x.zrobioneW === t.id)).map((x) => dawny(x, y))), []);
    root.innerHTML = '<div class="filtry"><select id="f-turniej" aria-label="Turniej">' + s.turniejeChrono().map((x) =>
        '<option value="' + x.id + '"' + (t.id === x.id ? ' selected' : '') + '>' + u.esc(u.fmtZakres(x.dataOd, x.dataDo) + ' - ' + x.nazwa) + '</option>').join('') + '</select></div>' +
      (dawne.length ? '<div class="karta"><div class="karta__naglowek"><h2>Z poprzednich edycji</h2></div>' + dawne.join('') + '</div>' : '') +
      '<div class="karta"><div class="karta__naglowek"><h2>Po tej edycji</h2></div>' + moje.map(wiersz).join('') +
      '<div class="wb__dodaj"><button class="btn btn--maly" id="us-dodaj">+ Usprawnienie</button></div></div>';

    root.querySelector('#f-turniej').onchange = (e) => s.ustawAktywny(e.target.value);
    root.querySelector('#us-dodaj').onclick = () => {
      const n = s.stan().usprawnienia.find((x) => x.turniejId === t.id && pusty(x)) || { id: u.uid('us'), turniejId: t.id, problem: '', zmiana: '', zrobione: false };
      if (s.stan().usprawnienia.indexOf(n) === -1) { s.stan().usprawnienia.push(n); s.zapisz(); }
      render(root);
      root.querySelector('[data-us-id="' + n.id + '"] textarea').focus();
    };
    root.querySelectorAll('[data-us-id]').forEach((w) => {
      const id = w.getAttribute('data-us-id');
      const wysokosc = (el) => { el.style.height = 'auto'; el.style.height = el.scrollHeight + 2 + 'px'; };
      /* gdy usprawnienie jest już wpisane, propozycja czeka pod nim na decyzję */
      const rysujPropozycje = () => {
        const x = s.znajdz('usprawnienia', id), box = w.querySelector('.us__propozycja'), p = poAnalizie(x) ? String(x.propozycja || '').trim() : '', z = w.querySelector('[data-us=zmiana]');
        box.hidden = !p;
        box.innerHTML = p ? '<span>Propozycja AI</span><p>' + u.esc(p) + '</p><div><button class="btn btn--glowny btn--maly" data-us-p="zamien">Zamień</button><button class="btn btn--maly" data-us-p="dopisz">Dopisz</button><button class="btn btn--maly" data-us-p="odrzuc">Odrzuć</button></div>' : '';
        box.querySelectorAll('[data-us-p]').forEach((b) => { b.onclick = () => {
          const co = b.getAttribute('data-us-p'), y = s.znajdz('usprawnienia', id), nowa = co === 'zamien' ? p : co === 'dopisz' ? [String(y.zmiana || '').trim(), p].filter(Boolean).join('\n') : y.zmiana;
          s.aktualizujCicho('usprawnienia', id, { zmiana: nowa, propozycja: '' }); z.value = nowa || ''; wysokosc(z); rysujPropozycje(); z.focus();
        }; });
      };
      rysujPropozycje();
      const pokazOceny = () => {
        const x = s.znajdz('usprawnienia', id), l = x ? lancuch(x) : [];
        w.querySelectorAll('[data-us-ocena]').forEach((el) => { const k = l[+el.getAttribute('data-us-ocena')]; if (k) el.innerHTML = ocenaHTML(x, k); });
      };
      const sprawdzOdp = () => ocen(id, () => { if (document.body.contains(w)) pokazOceny(); });
      const pokazZmiane = () => { const el = w.querySelector('.us__pole--zmiana'), byl = el.hidden; el.hidden = !poAnalizie(s.znajdz('usprawnienia', id)); if (byl !== el.hidden) { rysujPropozycje(); if (byl) wysokosc(el.querySelector('textarea')); } };
      const rysujCzemu = (fokus) => {
        const box = w.querySelector('.us__czemu'), rek = () => s.znajdz('usprawnienia', id);
        box.innerHTML = czemuHTML(rek());
        let l = lancuch(rek());
        const pola = Array.from(box.querySelectorAll('[data-us-czemu]')), ai = box.querySelector('[data-us-ai]');
        const zapisz = () => s.aktualizujCicho('usprawnienia', id, { czemu: l.map((k) => Object.assign({}, k)), koniec: rek().koniec === undefined ? !!poAnalizie(rek()) : rek().koniec });
        const oznacz = () => { const k = poAnalizie(rek()) && ostatni(l); pola.forEach((el, i) => el.parentNode.classList.toggle('is-przyczyna', !!k && l[i] === k)); const g = box.querySelector('[data-us-koniec="1"]'); if (g) g.hidden = !ostatni(l); pokazZmiane(); };
        let wciska = false;
        box.querySelectorAll('.us__guziki button').forEach((b) => { b.onpointerdown = () => { wciska = true; }; b.onpointerleave = () => { wciska = false; }; });
        const kon = box.querySelector('[data-us-koniec]');
        if (kon) kon.onclick = () => {
          const tak = kon.getAttribute('data-us-koniec') === '1';
          s.aktualizujCicho('usprawnienia', id, tak ? { koniec: true } : { koniec: false, poAI: false });
          rysujCzemu(tak ? undefined : kroki(rek()).length);
          if (tak && !w.querySelector('.us__pole--zmiana').hidden) w.querySelector('[data-us=zmiana]').focus();
        };
        oznacz();
        pola.forEach((el, i) => {
          wysokosc(el);
          el.oninput = () => { l[i] = Object.assign({}, l[i], { o: el.value }); zapisz(); wysokosc(el); oznacz(); pokazOceny(); };
          /* po odpowiedzi od razu otwiera się następne „dlaczego” */
          el.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (el.value.trim() && i === l.length - 1 && l.length < ILE && !poAnalizie(rek())) rysujCzemu(i + 1); else (pola[i + 1] || w.querySelector('[data-us=zmiana]')).focus(); } };
          el.onblur = () => { if (el.value.trim()) poPuszczeniu(sprawdzOdp); };
          el.onchange = () => setTimeout(() => { if (!document.body.contains(el)) return; const f = document.activeElement, n = pola.indexOf(f); if (f !== ai && f !== kon && !wciska) rysujCzemu(n === -1 ? undefined : n); }, 0);
        });
        if (fokus !== undefined) { const el = box.querySelector('[data-us-czemu="' + fokus + '"]'); if (el) el.focus(); }
        ai.onclick = () => {
          const x = rek();
          if (!String(x.problem || '').trim()) { u.toast('Najpierw wpisz, co nie zadziałało.'); w.querySelector('[data-us=problem]').focus(); return; }
          const przed = kroki(x);
          mysli.add(id); ai.disabled = true; ai.textContent = 'Myślę…';
          fetch('/api/czemu', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ problem: x.problem, czemu: przed, koniec: !!poAnalizie(x) }) }).then((r) => r.json()).then((d) => {
            mysli.delete(id);
            if (!d.ok) throw new Error(d.blad || 'AI nie odpowiedziało.');
            const y = rek();
            if (!y || JSON.stringify(kroki(y)) !== JSON.stringify(przed)) { if (y && document.body.contains(w)) rysujCzemu(); return; }
            if (d.koniec) {
              s.aktualizujCicho('usprawnienia', id, { poAI: true, koniec: true });
              const z = w.querySelector('[data-us=zmiana]');
              if (!String(y.zmiana || '').trim()) { s.aktualizujCicho('usprawnienia', id, { zmiana: d.zmiana }); if (z) { z.value = d.zmiana; wysokosc(z); } }
              else if (String(y.zmiana).trim() !== d.zmiana) s.aktualizujCicho('usprawnienia', id, { propozycja: d.zmiana });
              if (document.body.contains(w)) { rysujCzemu(); rysujPropozycje(); pokazZmiane(); if (w.querySelector('.us__propozycja').hidden) z.focus(); else w.querySelector('.us__propozycja').scrollIntoView({ block: 'nearest' }); }
            } else { s.aktualizujCicho('usprawnienia', id, { czemu: przed.concat({ p: d.pytanie, o: '' }) }); if (document.body.contains(w)) rysujCzemu(przed.length); }
          }).catch((e) => { u.toast(e.message, 'blad'); mysli.delete(id); if (document.body.contains(w)) rysujCzemu(); });
        };
      };
      rysujCzemu(); sprawdzOdp();
      w.querySelector('[data-us=problem]').onchange = () => sprawdzOdp();
      w.querySelectorAll('[data-us]').forEach((el) => {
        const wys = () => wysokosc(el);
        wys();
        el.oninput = () => { s.aktualizujCicho('usprawnienia', id, { [el.getAttribute('data-us')]: el.value }); wys(); };
      });
      w.querySelector('[data-us-usun]').onclick = () => {
        const wyrzuc = () => { s.stan().usprawnienia = s.stan().usprawnienia.filter((x) => x.id !== id); s.zapisz(); render(root); };
        const x = s.znajdz('usprawnienia', id);
        if (pusty(x)) wyrzuc(); else u.potwierdz('Usunąć usprawnienie?', '„' + String(x.problem || x.zmiana).slice(0, 80) + '”', wyrzuc);
      };
    });
    root.querySelectorAll('[data-us-zrob]').forEach((el) => { el.onchange = () => {
      s.aktualizujCicho('usprawnienia', el.getAttribute('data-us-zrob'), { zrobione: el.checked, zrobioneW: el.checked ? t.id : '' });
      el.parentNode.classList.toggle('is-zrobione', el.checked);
    }; });
  }

  return { tytul: 'Usprawnienia', podtytul: 'Co nie zadziałało, dlaczego i co zmienić na kolejne edycje', render, zmiana };
})();
