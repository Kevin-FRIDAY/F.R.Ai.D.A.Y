// v10.2.0 Auto-Erfinder im Dashboard: Spiel und Kurzfilm zum erfundenen Auto.
// Der Server (autoerfinder.js) denkt sich das Auto aus. Für den Film fotografiert das Dashboard das 3D-Modell aus
// 8 Blickwinkeln (FridayStudio.filmBilder in autostudio.js), schickt die Bilder an den Server, und das Video-Studio
// schneidet daraus den Kurzfilm mit Musik, Titeln und Sprecher.
(() => {
  const api = (...a) => window.Friday.api(...a);
  let filmLaeuft = false;

  async function holeAuto(id) {
    const r = await api(`/api/erfinder/${encodeURIComponent(id)}`);
    if (!r.ok) throw new Error("Diese Erfindung kenne ich nicht.");
    return (await r.json()).auto;
  }
  const melde = (text) => { try { window.Friday?.say?.(text); } catch { console.info(text); } };

  async function film(id, knopf) {
    if (filmLaeuft || !id) return;
    filmLaeuft = true;
    if (knopf) { knopf.disabled = true; knopf.textContent = "📸 Fotografiere …"; }
    try {
      const a = await holeAuto(id);
      const bilder = window.FridayStudio?.filmBilder ? await window.FridayStudio.filmBilder(a) : [];
      if (knopf) knopf.textContent = "🎬 Film startet …";
      const r = await (await api(`/api/erfinder/${encodeURIComponent(id)}/film`, { method: "POST", body: JSON.stringify({ bilder }) })).json();
      if (!r.ok) { melde(r.answer || r.error || "Der Film hat nicht geklappt."); return; }
      window.FridayStudio?.verfolge?.(r.jobId);
    } catch (err) {
      console.warn("Auto-Erfinder, Film:", err);
      melde("Der Kurzfilm konnte nicht starten – ist Friday erreichbar?");
    } finally {
      filmLaeuft = false;
      if (knopf) { knopf.disabled = false; knopf.textContent = "🎬 Kurzfilm drehen"; }
    }
  }

  async function spiel(id) {
    if (!id) return;
    try {
      const r = await (await api(`/api/erfinder/${encodeURIComponent(id)}/spiel`, { method: "POST", body: "{}" })).json();
      if (!r.ok) { melde(r.answer || r.error || "Das Spiel konnte nicht starten."); return; }
      window.FridaySpiele?.verfolge?.(r.jobId);
    } catch { melde("Friday ist gerade nicht erreichbar."); }
  }

  window.FridayErfinder = { film, spiel };
})();
