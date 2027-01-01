/* Panel turniejowy
   dokument.js - podgląd stron ze slajdy.js, pobranie PDF i przekazanie do Canvy.
   d = {tytul, strony, w, h, kroj}; bez w i h strona ma 1440 x 810, kartka A4 z a4.js 595 x 842. PDF i plik dla Canvy składa serwer (dokument.py), do Canvy wysyła canva.py. */

window.PC = window.PC || {};

PC.dokument = (function () {
  const U = () => PC.util;
  const W = 1440, H = 810;

  /* ---------- podgląd ---------- */

  const px = (v) => 'calc(' + (Math.round(v * 100) / 100) + '*var(--p))';
  const pole = (e) => 'left:' + px(e.x) + ';top:' + px(e.y) + ';width:' + px(e.w) + ';height:' + px(e.h) + ';';

  function element(e) {
    const u = U();
    if (e.t === 'p') return '<i style="' + pole(e) + 'background:' + e.k + (e.a ? ';opacity:' + e.a : '') + (e.r ? ';border-radius:' + px(e.r) : '') + '"></i>';
    if (e.t === 'w') return '<i style="left:0;top:0;width:100%;height:100%;background:' + e.k + ';clip-path:polygon(' + e.pkt.map((q) => 100 * q[0] / W + '% ' + 100 * q[1] / H + '%').join(',') + ')"></i>';
    if (e.t === 'o') return '<img alt="" src="' + u.esc(e.src) + '" style="' + pole(e) + 'object-fit:' + (e.dop === 'wypelnij' ? 'cover' : 'contain') + ';object-position:' + (e.doLewej ? 'left' : 'center') + (e.kolo ? ';border-radius:50%' : '') + '">' + (e.cien ? '<i class="sl__cien"></i>' : '');
    if (e.t === 't') return '<div class="sl__t" style="' + pole(e) + 'font-size:' + px(e.roz) + ';line-height:' + e.inter + ';color:' + e.k + ';justify-content:' + ({ s: 'center', d: 'flex-end' }[e.pion] || 'flex-start') + ';text-align:' + ({ c: 'center', r: 'right' }[e.wyr] || 'left') +
      (e.kroj === 'A' ? ';font-family:Anton,Impact,sans-serif;font-style:italic;white-space:nowrap' : '') + (e.cien ? ';text-shadow:.05em .05em .06em rgba(0,0,0,.65)' : '') + (e.obrot ? ';transform:rotate(' + e.obrot + 'deg)' : '') + '">' +
      e.ak.map((a, i) => '<div' + (i && a.od ? ' style="margin-top:' + a.od + 'em"' : '') + '>' + a.f.map((f) => '<span style="' + (f.k ? 'color:' + f.k + ';' : '') + (f.g ? 'font-weight:700;' : '') + (f.kur ? 'font-style:italic' : '') + '">' + (f.luka ? '<mark>' + u.esc(f.s) + '</mark>' : u.esc(f.s)) + '</span>').join('') + '</div>').join('') + '</div>';
    if (e.t === 'b') {
      let y = e.y, h = '';
      e.kom.forEach((w, i) => { let x = e.x, k = 0; w.forEach((c) => { const sz = e.kol.slice(k, k += c.span || 1).reduce((a, b) => a + b, 0);
        h += '<div class="sl__k" style="' + pole({ x: x, y: y, w: sz, h: e.rz[i] }) + 'font-size:' + px(e.roz) + (e.lw ? ';border-width:' + px(e.lw) : '') + ';border-color:' + e.linia + ';color:' + c.k + (c.tlo ? ';background:' + c.tlo : '') + (c.g ? ';font-weight:700' : '') + '"><span>' + u.esc(c.s || '').replace(/\n/g, '<br>') + '</span></div>'; x += sz; }); y += e.rz[i]; });
      return h;
    }
    return '';
  }

  const html = (d) => '<div class="sl-stos">' + d.strony.map((s) => '<div class="sl' + (d.w ? ' sl--a4' : '') + '"' + (s.dok ? ' data-dok="' + U().esc(s.dok) + '"' : '') + '><div class="sl__in" style="background:' + s.tlo + '">' + s.el.map(element).join('') +
    (s.strefy || []).map((x) => '<i class="sl__strefa" data-dok="' + U().esc(x.dok) + '" style="' + pole(x) + '"></i>').join('') + '</div></div>').join('') + '</div>';

  /* ---------- pliki ---------- */

  const wczytane = {};
  const obraz = (src) => wczytane[src] = wczytane[src] || new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

  /* Zdjęcia przycięte i przyciemnione tak jak na podglądzie, żeby PDF i Canva dostały gotowe obrazy. */
  async function splaszcz(d) {
    d = await d;      /* plakat składa się dopiero po kliknięciu */
    const obrazy = {}, nr = {}, strony = [], W = d.w || 1440, H = d.h || 810;
    for (const s of d.strony) {
      const el = [];
      for (const e of s.el) {
        if (e.t !== 'o') { el.push(e); continue; }
        const img = await obraz(e.src);
        if (!img || !(img.naturalWidth || img.width)) continue;
        const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, k = [e.src, e.x, e.y, e.w, e.h, e.dop, e.cien].join('|');
        let x = e.x, y = e.y, w = e.w, h = e.h;
        if (e.dop !== 'wypelnij') { const r = Math.min(w / iw, h / ih); w = iw * r; h = ih * r; x = e.doLewej ? x : x + (e.w - w) / 2; y += (e.h - h) / 2; }
        const vx = Math.max(0, x), vy = Math.max(0, y), vw = Math.min(W, x + w) - vx, vh = Math.min(H, y + h) - vy;
        if (vw <= 0 || vh <= 0) continue;
        if (!nr[k]) {
          const sk = e.dop === 'wypelnij' ? 1.25 : Math.min(d.w ? 5 : 3, Math.max(d.w ? 3 : 1.5, iw / w)), c = document.createElement('canvas'), g = c.getContext('2d');
          c.width = Math.max(1, Math.round(vw * sk)); c.height = Math.max(1, Math.round(vh * sk));
          g.imageSmoothingQuality = 'high'; g.scale(sk, sk); g.translate(-vx, -vy);
          if (e.kolo) { g.beginPath(); g.arc(x + w / 2, y + h / 2, w / 2, 0, 7); g.clip(); }
          if (e.dop === 'wypelnij') { const r = Math.max(w / iw, h / ih); g.drawImage(img, x + (w - iw * r) / 2, y + (h - ih * r) / 2, iw * r, ih * r); } else g.drawImage(img, x, y, w, h);
          if (e.cien) { const q = g.createLinearGradient(0, 0, W, 0); q.addColorStop(0, 'rgba(0,0,0,.88)'); q.addColorStop(0.55, 'rgba(0,0,0,.72)'); q.addColorStop(1, 'rgba(0,0,0,.5)'); g.fillStyle = q; g.fillRect(0, 0, W, H); }
          nr[k] = 'o' + Object.keys(nr).length;
          obrazy[nr[k]] = e.dop === 'wypelnij' && !e.kolo ? c.toDataURL('image/jpeg', 0.86) : c.toDataURL('image/png');
        }
        el.push({ t: 'o', x: vx, y: vy, w: vw, h: vh, src: nr[k], grupa: e.grupa });
      }
      strony.push({ tlo: s.tlo, el: el });
    }
    return { tytul: d.tytul, strony: strony, obrazy: obrazy, w: d.w, h: d.h, kroj: d.kroj };
  }

  const plik = (nazwa) => U().klucz(nazwa).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const wyslij = (adres, tresc) => fetch(adres, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(tresc) });
  const TYPY = { pdf: 'application/pdf', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };

  /* gotowy plik jako Blob, np. do załącznika maila */
  function zloz(d, f) {
    return splaszcz(d).then((x) => wyslij('/api/dokument', Object.assign({ format: f }, x)))
      .then((r) => (r.headers.get('Content-Type') || '').indexOf('json') === -1 ? r.blob() : r.json().then((x) => { throw new Error(x.blad); }));
  }
  function pobierz(d, nazwa, format) {
    const f = format || 'pdf';
    U().toast('Składam plik…');
    return zloz(d, f).then((b) => U().pobierz(plik(nazwa) + '.' + f, b, TYPY[f]))
      .catch((e) => U().toast(e.message || 'Serwer panelu nie odpowiada.', 'blad'));
  }

  const canva = (tresc) => (tresc ? wyslij('/api/canva', tresc) : fetch('/api/canva', { cache: 'no-store' })).then((r) => r.json()).then((x) => { if (!x.ok) throw new Error(x.blad || 'Canva nie odpowiada.'); return x; });

  /* Karta otwiera się od razu przy kliknięciu, bo po czekaniu na Canvę przeglądarka by ją zablokowała. */
  /* szablon = {wariant, pola, uwagi}: gdy w Ustawieniach jest szablon na tyle dni, Canva wypełnia jego pola, inaczej dostaje gotowe strony */
  function doCanvy(d, nazwa, guzik, szablon) {
    const u = U(), okno = window.open('', '_blank'), etykieta = guzik.textContent;
    if (okno) okno.document.body.textContent = 'Tworzę projekt w Canvie…';
    guzik.disabled = true; guzik.textContent = 'Tworzę w Canvie…';
    canva().then((s) => {
      if (szablon && szablon.wariant && (s.szablony || {})[szablon.wariant]) return canva({ akcja: 'szablon', nazwa: nazwa, wariant: szablon.wariant, pola: szablon.pola }).then((w) => {
        if (w.niepolaczona) { if (okno) okno.close(); bezCanvy(d, nazwa); return; }
        if (okno) { okno.opener = null; okno.location.replace(w.adres); }
        if (okno && !szablon.uwagi.length) { u.toast('Zaproszenie jest w Twojej Canvie.'); return; }
        u.modal({ tytul: 'Zaproszenie jest w Canvie', tresc: (szablon.uwagi.length ? '<ul>' + szablon.uwagi.map((x) => '<li>' + u.esc(x) + '</li>').join('') + '</ul>' : '') +
          '<p><a class="btn btn--glowny" target="_blank" rel="noopener" href="' + u.esc(w.adres) + '">Otwórz zaproszenie</a></p>' });
      });
      if (!s.polaczone && !(szablon && szablon.plakat && (s.szablony || {}).plakat)) { if (okno) okno.close(); bezCanvy(d, nazwa); return; }
      return splaszcz(d).then((x) => canva(Object.assign({ akcja: 'projekt', nazwa: nazwa }, x))).then((w) => {
        if (w.niepolaczona) { if (okno) okno.close(); bezCanvy(d, nazwa); return; }
        if (okno) { okno.opener = null; okno.location.replace(w.adres); } else u.modal({ tytul: 'Projekt jest w Canvie', tresc: '<p><a class="btn btn--glowny" target="_blank" rel="noopener" href="' + u.esc(w.adres) + '">Otwórz projekt</a></p>' });
        u.toast('Projekt jest w Twojej Canvie.');
      });
    }).catch((e) => { if (okno) okno.close(); u.toast(e.message, 'blad'); }).then(() => { guzik.disabled = false; guzik.textContent = etykieta; });
  }

  function bezCanvy(d, nazwa) {
    const m = U().modal({ tytul: 'Canva nie jest podpięta', tresc: '<p>Podepnij swoje konto, a projekt powstanie w nim jednym kliknięciem. Możesz też pobrać plik i przeciągnąć go na stronę canva.com.</p>' +
      '<p><a class="btn btn--glowny" href="#/ustawienia" id="cv-podepnij">Podepnij Canvę</a> <button class="btn" id="cv-plik">Pobierz plik do Canvy</button></p>' });
    const w = m && m.querySelector ? m : document;
    w.querySelector('#cv-podepnij').addEventListener('click', () => U().zamknijModal());
    w.querySelector('#cv-plik').onclick = () => { U().zamknijModal(); pobierz(d, nazwa, 'pptx'); };
  }

  const guziki = () => '<button class="btn" data-dk="canva">Otwórz w Canvie</button> <button class="btn btn--glowny" data-dk="pdf">Pobierz PDF</button>';
  /* daj() zwraca dokument w chwili kliknięcia, przed(d) może ostrzec o lukach */
  function podepnij(root, daj, nazwa, przed, szablon) {
    root.querySelector('[data-dk="pdf"]').onclick = () => { if (przed) przed(); pobierz(daj(), nazwa); };
    root.querySelector('[data-dk="canva"]').onclick = (e) => { if (przed) przed(); doCanvy(daj(), nazwa, e.currentTarget, szablon && szablon()); };
  }

  return { html, zloz, plik, pobierz, doCanvy, canva, guziki, podepnij, splaszcz };
})();
