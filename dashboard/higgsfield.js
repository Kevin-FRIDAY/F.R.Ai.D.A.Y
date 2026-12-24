// Higgsfield KI-Videos (v12.7.0): Karte unten rechts.
//  - „higgsfield_frage:<json>“ → Rückfrage mit Beschreibung, Länge und ungefährem Preis, Knöpfe „Erstellen“ / „Abbrechen“
//    (oder einfach „ja“ / „nein“ sagen – das erledigt der Server).
//  - „higgsfield_job:<id>“ → Fortschritt, am Ende spielt das Video direkt in der Karte.
//  - „higgsfield_zu“ → Karte schließen.
(() => {
  const F = () => window.Friday || {};
  const say = (t) => { try { return F().say?.(t); } catch { /* egal */ } };
  const api = (pfad, opt) => F().api(pfad, opt);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const token = () => { try { return localStorage.getItem("friday_token") || ""; } catch { return ""; } };
  const videoUrl = (datei) => `/api/archiv/datei/${datei}?t=${encodeURIComponent(token())}`;

  const css = document.createElement("style");
  css.textContent = `
  #hf-karte{position:fixed;right:18px;bottom:18px;z-index:9600;width:min(380px,calc(100vw - 24px));padding:16px 16px 14px;border-radius:16px;
    background:linear-gradient(160deg,rgb(24,16,9),rgb(10,7,4));border:1px solid color-mix(in srgb,var(--cyan,#ff8a1f) 55%,transparent);
    box-shadow:0 0 28px color-mix(in srgb,var(--cyan,#ff8a1f) 30%,transparent);color:#f3e9dd;font-size:14px;line-height:1.45;backdrop-filter:blur(10px)}
  #hf-karte.hidden{display:none}
  @media (max-width:900px){#hf-karte{left:12px;right:12px;width:auto;bottom:calc(92px + env(safe-area-inset-bottom,0px))}}
  #hf-karte h4{margin:0 0 8px;font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:var(--cyan,#ff8a1f);display:flex;align-items:center;gap:8px}
  #hf-karte .hf-zu{margin-left:auto;background:none;border:0;color:inherit;font-size:18px;cursor:pointer;opacity:.7}
  #hf-karte .hf-prompt{font-style:italic;opacity:.95;margin:0 0 8px;max-height:6em;overflow:auto}
  #hf-karte .hf-info{opacity:.8;font-size:12.5px;margin:0 0 12px}
  #hf-karte .hf-preis{font-weight:600;color:var(--cyan,#ff8a1f)}
  #hf-karte .hf-knoepfe{display:flex;gap:8px;flex-wrap:wrap}
  #hf-karte button.hf-b{flex:1;min-height:40px;border-radius:10px;border:1px solid color-mix(in srgb,var(--cyan,#ff8a1f) 60%,transparent);
    background:color-mix(in srgb,var(--cyan,#ff8a1f) 14%,transparent);color:inherit;font:inherit;font-weight:600;cursor:pointer}
  #hf-karte button.hf-b.haupt{background:linear-gradient(135deg,var(--cyan,#ff8a1f),color-mix(in srgb,var(--cyan,#ff8a1f) 60%,#000));color:#111}
  #hf-karte .hf-balken{height:6px;border-radius:4px;background:rgba(255,255,255,.08);overflow:hidden;margin:8px 0 4px}
  #hf-karte .hf-balken i{display:block;height:100%;width:30%;background:repeating-linear-gradient(45deg,var(--cyan,#ff8a1f) 0 8px,color-mix(in srgb,var(--cyan,#ff8a1f) 60%,#000) 8px 16px);animation:hfLauf 1.4s linear infinite}
  @keyframes hfLauf{from{transform:translateX(-100%)}to{transform:translateX(340%)}}
  #hf-karte video{width:100%;border-radius:10px;margin:6px 0 10px;background:#000;max-height:50vh}
  #hf-karte .hf-fehler{color:#ff6b5b}
  @media (prefers-reduced-motion:reduce){#hf-karte .hf-balken i{animation:none;width:100%}}`;
  document.head.appendChild(css);

  const box = document.createElement("div");
  box.id = "hf-karte";
  box.className = "hidden";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", "Higgsfield KI-Video");
  document.body.appendChild(box);

  let timer = null;
  const stopp = () => { if (timer) clearTimeout(timer); timer = null; };
  const zu = () => { stopp(); box.classList.add("hidden"); box.innerHTML = ""; };
  const kopf = (titel) => `<h4>🎬 ${esc(titel)}<button class="hf-zu" data-hf="zu" aria-label="Schließen">×</button></h4>`;
  const preisText = (p) => (p == null ? "Preis laut Higgsfield-Abrechnung" : `ca. ${Math.max(1, Math.round(p * 100))} Cent`);

  function zeigeFrage(f) {
    stopp();
    box.innerHTML = `${kopf("Higgsfield-Video")}
      <p class="hf-prompt">„${esc(f.prompt)}“</p>
      <p class="hf-info">${esc(f.dauer)} Sekunden · ${esc(f.modell)} · ${esc(f.format)}<br><span class="hf-preis">${esc(preisText(f.preis))}</span> von deinem Higgsfield-Guthaben</p>
      <div class="hf-knoepfe"><button class="hf-b haupt" data-hf="ja">Erstellen</button><button class="hf-b" data-hf="nein">Abbrechen</button></div>`;
    box.classList.remove("hidden");
  }

  function zeigeAuftrag(a) {
    if (a.status === "fertig" && a.datei) {
      box.innerHTML = `${kopf("Video fertig")}
        <video controls playsinline autoplay muted src="${esc(videoUrl(a.datei))}"></video>
        <p class="hf-info">„${esc(a.prompt)}“</p>
        <div class="hf-knoepfe"><a class="hf-b haupt" style="display:flex;align-items:center;justify-content:center;text-decoration:none;border-radius:10px" href="${esc(videoUrl(a.datei))}" download="${esc(a.name || "higgsfield.mp4")}">⬇ Laden</a><button class="hf-b" data-hf="videos">Alle Videos</button></div>`;
    } else if (a.status === "fehler") {
      box.innerHTML = `${kopf("Higgsfield")}<p class="hf-fehler">${esc(a.text)}</p><div class="hf-knoepfe"><button class="hf-b" data-hf="zu">Okay</button></div>`;
    } else {
      const sek = Math.round((Date.now() - a.start) / 1000);
      box.innerHTML = `${kopf("Video entsteht")}
        <p class="hf-prompt">„${esc(a.prompt)}“</p>
        <div class="hf-balken"><i></i></div>
        <p class="hf-info">${esc(a.text)} · ${sek} s</p>`;
    }
    box.classList.remove("hidden");
  }

  async function verfolge(id) {
    stopp();
    let fehlversuche = 0;
    const runde = async () => {
      try {
        const r = await (await api(`/api/higgsfield/auftrag/${encodeURIComponent(id)}`)).json();
        if (!r.ok) throw new Error(r.error);
        fehlversuche = 0;
        zeigeAuftrag(r.auftrag);
        if (r.auftrag.status === "fertig") { say("Dein Higgsfield-Video ist fertig."); return; }
        if (r.auftrag.status === "fehler") { say(r.auftrag.text); return; }
      } catch {
        if (++fehlversuche > 6) { zeigeAuftrag({ status: "fehler", text: "Ich erreiche Friday gerade nicht. Das Video landet trotzdem im Schnitt-Studio unter „Alle Videos“." }); return; }
      }
      timer = setTimeout(runde, 3000);
    };
    zeigeAuftrag({ status: "wartet", text: "Auftrag geht an Higgsfield …", prompt: "", start: Date.now() });
    runde();
  }

  box.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-hf]");
    if (!b) return;
    const was = b.dataset.hf;
    if (was === "zu") return zu();
    if (was === "videos") { zu(); window.FridayStudio?.open({ tab: "videos" }); return; }
    if (was === "ja" || was === "nein") {
      b.disabled = true;
      try {
        const r = await (await api("/api/higgsfield/bestaetigen", { method: "POST", body: JSON.stringify({ ja: was === "ja" }) })).json();
        if (!r.ok) { zeigeAuftrag({ status: "fehler", text: r.error || "Hat nicht geklappt." }); say(r.error); return; }
        if (r.abgebrochen) { zu(); say(r.text); return; }
        say(r.text);
        verfolge(r.auftrag.id);
      } catch {
        zeigeAuftrag({ status: "fehler", text: "Ich erreiche Friday gerade nicht." });
      }
    }
  });

  window.addEventListener("friday-aktionen", (e) => {
    const acts = (e.detail?.actions || []).filter((x) => typeof x === "string");
    if (acts.includes("higgsfield_zu")) zu();
    const frage = acts.find((x) => x.startsWith("higgsfield_frage:"));
    if (frage) { try { zeigeFrage(JSON.parse(decodeURIComponent(frage.slice(17)))); } catch { /* kaputt → ohne Karte */ } }
    const job = acts.find((x) => x.startsWith("higgsfield_job:"));
    if (job) verfolge(job.slice(15));
  });

  window.FridayHiggsfield = { verfolge, zeigeFrage, schliesse: zu };
})();
