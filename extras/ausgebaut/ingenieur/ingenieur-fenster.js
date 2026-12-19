// Ingenieur-Werkstatt (v7.3.0, aus Beitrag #22 „Universal Engineering Workshop“ übernommen).
// Eigenes Fenster mit der Seite /ingenieur/ (Brücken in 4 Bauarten, hydraulische Metallpresse als Baugruppe,
// Geländelinie per GeoJSON, Maßzeichnung SVG, OBJ/STL/Stückliste). Reiter „Ingenieur“ in der Werkstatt-Zentrale.
// Aktionen vom Server: werkstatt_reiter:ingenieur (öffnen), ingenieur_auftrag:<text> (öffnen und Auftrag bauen).
(() => {
  "use strict";
  const sec = document.createElement("section");
  sec.id = "ingenieur";
  sec.className = "ingenieur hidden";
  sec.setAttribute("aria-label", "Ingenieur-Werkstatt");
  const kopf = document.createElement("header");
  kopf.className = "ing-top";
  const marke = document.createElement("div");
  marke.className = "ing-brand";
  marke.textContent = "FRIDAY · INGENIEUR-WERKSTATT";
  const hinweis = document.createElement("span");
  hinweis.className = "ing-hinweis";
  hinweis.textContent = "Entwürfe, keine Statik und keine Baufreigabe";
  const x = document.createElement("button");
  x.id = "ingenieur-x";
  x.className = "ghost small";
  x.type = "button";
  x.title = "Schließen";
  x.textContent = "✕";
  kopf.append(marke, hinweis, x);
  const rahmen = document.createElement("iframe");
  rahmen.className = "ing-rahmen";
  rahmen.title = "Ingenieur-Werkstatt";
  sec.append(kopf, rahmen);
  document.body.append(sec);

  let wartend = null;
  const adresse = (auftrag) => "/ingenieur/" + (auftrag ? "?auftrag=" + encodeURIComponent(String(auftrag).slice(0, 300)) : "");

  function open(auftrag) {
    const a = auftrag || wartend;
    wartend = null;
    if (a) rahmen.src = adresse(a);
    else if (!rahmen.getAttribute("src")) rahmen.src = adresse();
    sec.classList.remove("hidden");
  }
  function close() {
    sec.classList.add("hidden");
  }
  x.addEventListener("click", close);
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !sec.classList.contains("hidden")) close(); });

  addEventListener("friday-aktionen", (e) => {
    const acts = (e.detail?.actions || []).filter((a) => typeof a === "string");
    const a = acts.find((s) => s.startsWith("ingenieur_auftrag:"));
    if (!a) return;
    wartend = a.slice("ingenieur_auftrag:".length).trim() || null;
    // Über die Werkstatt-Zentrale öffnen, damit die Reiter-Leiste mitkommt; sonst direkt.
    if (window.FridayWerkstattZentrale?.zeige) window.FridayWerkstattZentrale.zeige("ingenieur");
    else open();
  });

  window.FridayIngenieur = Object.freeze({ open, close, get offen() { return !sec.classList.contains("hidden"); } });
})();
