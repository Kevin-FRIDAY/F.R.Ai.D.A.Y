// Beamer-Szene „Ort“ (v6.9.0): ein Land, eine Stadt oder ein Ort groß an der Wand.
// Vollbild-Foto mit langsamem Zoom (Diashow alle 9 s), dunkler Verlauf unten, riesiger Titel mit Flagge,
// 2–4 Fakten-Kacheln und ein kurzer Text. Ohne Bild: Farbverlauf mit großem Titel.
// Alle Texte per textContent, Bilder nur über https.
(() => {
  "use strict";
  window.BeamerSzenen = window.BeamerSzenen || {};

  const WECHSEL_MS = 9000;
  const STIL_ID = "beamer-ort-stil";
  const CSS = `
.bo-wurzel { position:absolute; inset:0; overflow:hidden; background:#000; color:#fff; font-family:"Inter","Helvetica Neue",Arial,sans-serif; }
.bo-ersatz { position:absolute; inset:0; background:radial-gradient(ellipse at 30% 20%, rgba(79,216,255,.28), transparent 55%), radial-gradient(ellipse at 80% 90%, rgba(255,138,30,.32), transparent 60%), linear-gradient(160deg,#03141c,#000 70%); }
.bo-bild { position:absolute; inset:0; background-size:cover; background-position:center; opacity:0; transition:opacity 1.6s ease; transform-origin:50% 50%; will-change:transform,opacity; }
.bo-bild.an { opacity:1; }
.bo-bild.zoom { animation:bo-zoom ${WECHSEL_MS + 2000}ms linear forwards; }
@keyframes bo-zoom { from { transform:scale(1.02) translate(0,0); } to { transform:scale(1.14) translate(-1.5%,-1%); } }
.bo-verlauf { position:absolute; left:0; right:0; bottom:0; height:72%; background:linear-gradient(to top, rgba(0,0,0,.94) 0%, rgba(0,0,0,.78) 38%, rgba(0,0,0,.25) 75%, transparent 100%); }
.bo-text { position:absolute; left:5vw; right:5vw; bottom:5.5vh; transition:opacity .7s ease, transform .7s ease; }
.bo-text.weg { opacity:0; transform:translateY(2vh); }
.bo-linie { width:clamp(80px,12vw,260px); height:clamp(4px,.45vw,9px); background:#ff8a1e; box-shadow:0 0 18px #ff8a1e, 0 0 42px rgba(255,138,30,.6); border-radius:4px; margin-bottom:2.2vh; }
.bo-kopf { display:flex; align-items:center; gap:2vw; }
.bo-flagge { height:clamp(40px,6.5vw,130px); width:auto; border-radius:6px; box-shadow:0 0 0 2px rgba(255,255,255,.25), 0 6px 30px rgba(0,0,0,.6); }
.bo-flagge-text { font-size:clamp(44px,7vw,140px); line-height:1; }
.bo-titel { margin:0; font-weight:800; font-size:clamp(48px,7.6vw,170px); line-height:1.02; letter-spacing:-.01em; text-shadow:0 4px 30px rgba(0,0,0,.8), 0 0 50px rgba(79,216,255,.25); overflow-wrap:anywhere; }
.bo-fakten { display:flex; flex-wrap:wrap; gap:1.4vw; margin-top:2.6vh; }
.bo-fakt { min-width:clamp(150px,15vw,340px); padding:1.4vh 1.4vw; border:2px solid rgba(79,216,255,.55); border-radius:14px; background:rgba(3,20,28,.62); box-shadow:inset 0 0 22px rgba(79,216,255,.12); }
.bo-fakt-l { font-size:clamp(14px,1.25vw,28px); letter-spacing:.14em; text-transform:uppercase; color:#4fd8ff; }
.bo-fakt-w { font-size:clamp(22px,2.4vw,54px); font-weight:700; margin-top:.4vh; }
.bo-absatz { max-width:68vw; margin:2.6vh 0 0; font-size:clamp(20px,2vw,46px); line-height:1.35; color:rgba(255,255,255,.92); text-shadow:0 2px 14px rgba(0,0,0,.85); }
.bo-quelle { margin-top:1.8vh; font-size:clamp(12px,1vw,22px); color:rgba(255,255,255,.55); letter-spacing:.06em; }
`;

  function stilEinmal() {
    if (document.getElementById(STIL_ID)) return;
    const s = document.createElement("style");
    s.id = STIL_ID;
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  const istHttps = (u) => typeof u === "string" && /^https:\/\/[^\s"'()<>]+$/i.test(u.trim());
  const el = (tag, klasse) => { const e = document.createElement(tag); if (klasse) e.className = klasse; return e; };

  function kuerzen(text, max = 260) {
    const t = String(text || "").replace(/\s+/g, " ").trim();
    if (t.length <= max) return t;
    const schnitt = t.slice(0, max + 1);
    const satz = schnitt.lastIndexOf(". ");
    if (satz > max * 0.6) return schnitt.slice(0, satz + 1);
    const wort = schnitt.lastIndexOf(" ");
    return (wort > 40 ? schnitt.slice(0, wort) : t.slice(0, max)).replace(/[,;:–\-\s]+$/, "") + " …";
  }

  function bilderListe(ort) {
    const liste = [];
    if (istHttps(ort?.bild)) liste.push(ort.bild.trim());
    for (const f of Array.isArray(ort?.fotos) ? ort.fotos : []) {
      const u = typeof f === "string" ? f : f?.url || f?.bild || f?.src;
      if (istHttps(u) && !liste.includes(u.trim())) liste.push(u.trim());
    }
    return liste.slice(0, 8);
  }

  window.BeamerSzenen.ort = {
    start(host, daten) {
      stilEinmal();
      const wurzel = el("div", "bo-wurzel");
      const ersatz = el("div", "bo-ersatz");
      const ebenen = [el("div", "bo-bild"), el("div", "bo-bild")];
      const verlauf = el("div", "bo-verlauf");
      const text = el("div", "bo-text");
      wurzel.append(ersatz, ...ebenen, verlauf, text);
      host.appendChild(wurzel);

      let bilder = [], index = 0, oben = 0, timer = 0, wechselTimer = 0, laden = null, titelJetzt = null, aus = false;

      // Nächstes Bild erst zeigen, wenn es wirklich geladen ist; kaputte Bilder fliegen aus der Liste.
      function zeigeBild(i) {
        if (aus || !bilder.length) return;
        const url = bilder[i % bilder.length];
        if (laden) { laden.onload = laden.onerror = null; }
        const img = new Image();
        laden = img;
        img.onload = () => {
          if (aus || laden !== img) return;
          const neu = ebenen[1 - oben], alt = ebenen[oben];
          neu.style.backgroundImage = `url("${url.replace(/["\\]/g, "")}")`;
          neu.classList.remove("zoom"); void neu.offsetWidth; neu.classList.add("zoom", "an");
          alt.classList.remove("an");
          oben = 1 - oben;
          planeNaechstes();
        };
        img.onerror = () => {
          if (aus || laden !== img) return;
          bilder = bilder.filter((b) => b !== url);
          if (bilder.length) zeigeBild(index % bilder.length);
        };
        img.referrerPolicy = "no-referrer";
        img.src = url;
      }
      function planeNaechstes() {
        clearTimeout(timer);
        if (bilder.length < 2) return;
        timer = setTimeout(() => { index = (index + 1) % bilder.length; zeigeBild(index); }, WECHSEL_MS);
      }

      function baueText(ort) {
        text.replaceChildren();
        text.appendChild(el("div", "bo-linie"));
        const kopf = el("div", "bo-kopf");
        if (istHttps(ort.flagge)) {
          const f = el("img", "bo-flagge");
          f.alt = ""; f.referrerPolicy = "no-referrer";
          f.onerror = () => f.remove();
          f.src = ort.flagge.trim();
          kopf.appendChild(f);
        } else if (ort.flagge && String(ort.flagge).length <= 8) {
          const f = el("span", "bo-flagge-text");
          f.textContent = String(ort.flagge);
          kopf.appendChild(f);
        }
        const h = el("h1", "bo-titel");
        h.textContent = String(ort.titel || ort.name || "Unbekannter Ort");
        kopf.appendChild(h);
        text.appendChild(kopf);

        const fakten = (Array.isArray(ort.fakten) ? ort.fakten : [])
          .filter((f) => Array.isArray(f) && f[0] != null && f[1] != null && String(f[1]).trim()).slice(0, 4);
        if (fakten.length) {
          const reihe = el("div", "bo-fakten");
          for (const [l, w] of fakten) {
            const k = el("div", "bo-fakt");
            const a = el("div", "bo-fakt-l"); a.textContent = String(l).slice(0, 40);
            const b = el("div", "bo-fakt-w"); b.textContent = String(w).slice(0, 60);
            k.append(a, b);
            reihe.appendChild(k);
          }
          text.appendChild(reihe);
        }
        const kurz = kuerzen(ort.text);
        if (kurz) { const p = el("p", "bo-absatz"); p.textContent = kurz; text.appendChild(p); }
        const q = el("div", "bo-quelle");
        q.textContent = `Quelle: ${String(ort.quelle || "Wikipedia").slice(0, 60)}`;
        text.appendChild(q);
      }

      function zeigeOrt(ort) {
        ort = ort || {};
        titelJetzt = String(ort.titel || ort.name || "");
        baueText(ort);
        clearTimeout(timer);
        bilder = bilderListe(ort);
        index = 0;
        if (!bilder.length) ebenen.forEach((e) => e.classList.remove("an"));
        else zeigeBild(0);
      }

      zeigeOrt(daten?.ort);

      return {
        update(neu) {
          const ort = neu?.ort || {};
          const titel = String(ort.titel || ort.name || "");
          if (titel === titelJetzt) return;
          // Sanft wechseln: Text ausblenden, neuen Ort aufbauen, wieder einblenden.
          clearTimeout(wechselTimer);
          text.classList.add("weg");
          ebenen.forEach((e) => e.classList.remove("an"));
          wechselTimer = setTimeout(() => { if (aus) return; zeigeOrt(ort); text.classList.remove("weg"); }, 700);
        },
        stop() {
          aus = true;
          clearTimeout(timer); clearTimeout(wechselTimer);
          if (laden) { laden.onload = laden.onerror = null; laden = null; }
          wurzel.remove();
        },
      };
    },
  };
})();
