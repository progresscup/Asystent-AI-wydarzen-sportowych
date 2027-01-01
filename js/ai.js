/* Model AI w menu: kto odpowiada w panelu (Claude Code albo Codex, oba przez program na tym
   komputerze, na subskrypcji użytkownika, albo własny model pod adresem z Ustawień), który model i z jaką mocą. Stan z GET /api/ai (ai.py),
   zmiana idzie POST /api/ai i działa od następnego wywołania: pisma, pola profilu, nabory i magazyn.
*/
(() => {
  const NAZWA = { claude: "Claude", codex: "Codex" };
  const MOC = { low: "Low", medium: "Medium", high: "High", xhigh: "XHigh", max: "Max", ultra: "Ultra" };
  let S = null, blad = "", kolejka = Promise.resolve();

  const el = document.createElement("div");
  el.className = "aim"; el.id = "aim";
  el.setAttribute("role", "group"); el.setAttribute("aria-label", "Model AI");
  const stopka = document.getElementById("menu-dol");
  (stopka ? stopka.parentNode : document.body).insertBefore(el, stopka || null);
  const esc = (t) => PC.util.esc(t);

  function rysuj() {
    if (blad === "brak") { el.innerHTML = ""; return; }
    if (!S) {
      el.innerHTML = blad ? `<div class="aim__g">Model AI</div><p class="aim__info"><span class="zle">${esc(blad)}</span></p>` : "";
      return;
    }
    const u = S.ustawienia, konto = S.konto || {};
    const bloki = ["claude", "codex"].map(d => {
      const k = konto[d] || {}, dziala = k.jest && k.zalogowany, on = u.dostawca === d;
      const modele = (S.modele[d] || []).map(m => `<option value="${esc(m.id)}"${m.id === u[d].model ? " selected" : ""}>${esc(m.nazwa)}</option>`).join("");
      const pz = (S.poziomy && S.poziomy[d]) || ["low", "medium", "high"];
      const i = Math.max(0, pz.indexOf(u[d].moc));
      const tytul = dziala ? `${on ? "Odpowiada" : "Przełącz na"} ${NAZWA[d]} (subskrypcja): ${k.opis}` : k.opis || "";
      return `<div class="aim__b${on ? " aim__b--on" : ""}${dziala ? "" : " aim__b--brak"}">
        <button type="button" class="aim__w" data-aim-d="${d}" aria-pressed="${on}"${dziala ? "" : " disabled"} title="${esc(tytul)}">${NAZWA[d]}</button>
        <select class="aim__m" data-aim-model="${d}" aria-label="Model ${NAZWA[d]}"${dziala ? "" : " disabled"}
          title="${d === "claude" ? "Model zadania: ilości i nabory haiku, pisma sonnet" : "Bez wyboru: pierwszy model z katalogu Codex"}">${modele}</select>
        <div class="aim__moc"><input type="range" min="0" max="${pz.length - 1}" step="1" value="${i}" data-aim-moc="${d}"
          aria-label="Moc ${NAZWA[d]} od ${MOC[pz[0]]} do ${MOC[pz[pz.length - 1]]}" aria-valuetext="${MOC[u[d].moc]}"${dziala ? "" : " disabled"}>
          <span class="aim__e">${MOC[u[d].moc]}</span></div>
      </div>`;
    }).join("");
    el.innerHTML = `<div class="aim__g">Model AI</div>${bloki}${wlasny(u, konto.wlasny || {})}
      ${u.dostawca === "codex" ? `<p class="aim__info">Przy Codex treść pisma idzie do OpenAI.</p>` : ""}
      ${blad ? `<p class="aim__info"><span class="zle">${esc(blad)}</span></p>` : ""}`;
  }

  /* własny model: bez mocy, a niepodpięty prowadzi do Ustawień, gdzie wpisuje się adres */
  function wlasny(u, k) {
    if (!u.wlasny) return "";
    const dziala = k.jest && k.zalogowany, on = u.dostawca === "wlasny", lista = (S.modele.wlasny || []).slice(), m = u.wlasny.model;
    if (m && !lista.some(x => x.id === m)) lista.unshift({ id: m, nazwa: m });
    return `<div class="aim__b${on ? " aim__b--on" : ""}">
        <button type="button" class="aim__w" ${dziala ? 'data-aim-d="wlasny"' : "data-aim-ustaw"} aria-pressed="${on}" title="${esc(k.opis || "")}">Własny</button>
        ${dziala ? `<select class="aim__m" data-aim-model="wlasny" aria-label="Własny model">${lista.map((x, i) => `<option value="${esc(x.id)}"${(m ? x.id === m : !i) ? " selected" : ""}>${esc(x.nazwa)}</option>`).join("")}</select>`
        : `<button type="button" class="aim__u" data-aim-ustaw>${k.jest ? "Nie odpowiada" : "Podepnij"}</button>`}
      </div>`;
  }

  async function wczytaj() {
    try {
      const r = await fetch("/api/ai?t=" + Date.now(), { cache: "no-store" });
      if (r.status === 404) { blad = "Uruchom panel ponownie (start.command), żeby wybór modelu zadziałał."; S = null; return rysuj(); }
      const d = await r.json();
      if (d.blad) { blad = d.blad; S = null; return rysuj(); }
      S = d; blad = "";
      if (el.contains(document.activeElement)) return;   // nie zamykamy listy modeli w trakcie wyboru
    } catch (e) { blad = location.protocol === "file:" ? "brak" : "Serwer panelu nie odpowiada."; S = null; }
    rysuj();
  }

  function zapisz(czesc) {
    kolejka = kolejka.then(async () => {
      try {
        const r = await fetch("/api/ai", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(czesc) });
        const d = await r.json();
        if (d.blad) throw new Error(d.blad);
        S = d; blad = "";
      } catch (e) { blad = "Nie zapisano wyboru modelu: " + e.message; }
      rysuj();
    });
  }

  el.addEventListener("click", e => {
    if (e.target.closest("[data-aim-ustaw]")) { location.hash = "#/ustawienia"; return; }
    const b = e.target.closest("[data-aim-d]");
    if (b && S && S.ustawienia.dostawca !== b.dataset.aimD) zapisz({ dostawca: b.dataset.aimD });
  });
  el.addEventListener("change", e => {
    const m = e.target.closest("[data-aim-model]");
    if (m) return zapisz({ [m.dataset.aimModel]: { model: m.value } });
    const r = e.target.closest("[data-aim-moc]");
    if (r && S) zapisz({ [r.dataset.aimMoc]: { moc: S.poziomy[r.dataset.aimMoc][+r.value] } });
  });
  el.addEventListener("input", e => {
    const r = e.target.closest("[data-aim-moc]");
    if (r && S) { const t = MOC[S.poziomy[r.dataset.aimMoc][+r.value]]; r.nextElementSibling.textContent = t; r.setAttribute("aria-valuetext", t); }
  });

  PC.odswiezModelAI = wczytaj;
  wczytaj();
  setInterval(wczytaj, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) wczytaj(); });
})();
