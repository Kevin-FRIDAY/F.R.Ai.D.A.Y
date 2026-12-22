// v9.8.0 Werkstatt-Werkzeuge: Gebautes nachträglich bearbeiten – und die Werkstatt schließen.
// Kevin: „Werkzeuge hinzufügen zum Bearbeiten von gebauten Sachen und Werkzeug zum Schließen der Werkstatt.“
// Leiste rechts (iPhone: unten über der Eingabe): Auswählen, Verschieben, Drehen, Größer/Kleiner, Farbe, Kopie,
// Ausblenden, Löschen, Messen, Rückgängig, Alles zurück, Schließen. Ohne Auswahl wirkt alles auf das ganze Modell.
// Änderungen stehen am Bauteil (teil._edit, farbe) → bleiben beim Umschalten Massiv/Hologramm und im JSON-Export.
// Sprache: Aktion "werkstatt_werkzeug:<befehl>[:<wert>]" (server/src/zentralen.js), z. B. „mach das rot“, „dreh es“.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const ws = window.FridayWerkstatt;
  const I = ws?._intern;
  const box = $("werkstatt");
  if (!I || !box || !window.THREE) return;
  const THREE = window.THREE;
  const say = (t) => { try { window.Friday?.say?.(t); } catch { /* egal */ } };

  const FARBEN = [["rot", "#ff4d5e"], ["orange", "#ff8a1e"], ["gelb", "#ffd84d"], ["gruen", "#4dffa6"], ["blau", "#3d7dff"], ["cyan", "#4fd8ff"], ["lila", "#b57bff"], ["weiss", "#f2f6ff"], ["grau", "#9aa4b2"], ["schwarz", "#2a2f38"], ["chrom", "#d8e2ee"], ["glas", "#9fe8ff"]];
  const FARBNAME = { rot: "Rot", orange: "Orange", gelb: "Gelb", gruen: "Grün", blau: "Blau", cyan: "Türkis", lila: "Lila", weiss: "Weiß", grau: "Grau", schwarz: "Schwarz", chrom: "Chrom", glas: "Glas" };
  const WERKZEUGE = [
    { id: "waehlen", icon: "👆", name: "Auswählen", tipp: "Teil antippen – dann bearbeiten" },
    { id: "schieben", icon: "✥", name: "Verschieben", tipp: "Teil (oder alles) mit dem Finger/der Maus ziehen" },
    { id: "drehen", icon: "⟳", name: "Drehen", tipp: "um 15° drehen", sofort: true },
    { id: "groesser", icon: "＋", name: "Größer", tipp: "10 % größer", sofort: true },
    { id: "kleiner", icon: "－", name: "Kleiner", tipp: "10 % kleiner", sofort: true },
    { id: "farbe", icon: "🎨", name: "Farbe", tipp: "Farbe wählen" },
    { id: "kopie", icon: "⧉", name: "Kopie", tipp: "Teil verdoppeln", sofort: true },
    { id: "ausblenden", icon: "👁", name: "Ausblenden", tipp: "Teil ausblenden / alle wieder zeigen", sofort: true },
    { id: "loeschen", icon: "🗑", name: "Löschen", tipp: "Teil entfernen", sofort: true },
    { id: "messen", icon: "📏", name: "Messen", tipp: "zwei Punkte antippen" },
    { id: "zurueck", icon: "↶", name: "Rückgängig", tipp: "letzten Schritt zurück", sofort: true },
    { id: "reset", icon: "⟲", name: "Alles zurück", tipp: "alle Änderungen verwerfen", sofort: true },
    { id: "schliessen", icon: "⏻", name: "Schließen", tipp: "Werkstatt schließen (Esc)", sofort: true, zu: true },
  ];

  // ---------- Leiste ----------
  const leiste = document.createElement("nav");
  leiste.id = "ww-leiste"; leiste.className = "ww-leiste hidden"; leiste.setAttribute("aria-label", "Werkzeuge");
  leiste.innerHTML = `<div class="ww-kopf">🛠 WERKZEUGE</div>
    ${WERKZEUGE.map((w) => `<button type="button" class="ww-knopf${w.zu ? " ww-zu" : ""}" data-ww="${w.id}" title="${w.name} – ${w.tipp}"><span class="ww-icon">${w.icon}</span><span class="ww-name">${w.name}</span></button>${w.id === "farbe"
      ? `<div id="ww-farben" class="ww-farben hidden">${FARBEN.map(([n, h]) => `<button type="button" data-ww-farbe="${n}" title="${FARBNAME[n]}" style="--f:${h}"></button>`).join("")}</div>` : ""}`).join("")}
    <div id="ww-status" class="ww-status" aria-live="polite">Ganzes Modell</div>`;
  box.appendChild(leiste);
  // Fester Schließen-Knopf, auch wenn noch nichts gebaut ist (die Leiste erscheint erst mit einem Modell)
  const zuKnopf = document.createElement("button");
  zuKnopf.type = "button"; zuKnopf.id = "ww-werkstatt-zu"; zuKnopf.className = "werkstatt-go ww-werkstatt-zu"; zuKnopf.title = "Werkstatt schließen (Esc)";
  zuKnopf.textContent = "⏻ Werkstatt schließen";
  box.querySelector(".werkstatt-top")?.insertBefore(zuKnopf, $("werkstatt-x"));
  zuKnopf.addEventListener("click", () => schliessen());

  let modus = "waehlen", auswahl = null, rahmen = null, planVorher = null;
  let verlauf = [];
  const urspr = new WeakMap(); // echtes 3D-Modell: Lage vor der ersten Änderung (für „Alles zurück“)
  const messung = { punkte: [], objekte: [] };

  let letzte = "";
  const meldung = (t) => { letzte = t; I.setCaption(t); const st = $("ww-status"); if (st) st.textContent = auswahl ? `Auswahl: ${teilName(auswahl)}` : "Ganzes Modell"; };
  const teilName = (b) => b?.src?.name || (b?.src ? I.formName(b.src) : "Modell");
  const istModell = (b) => b?.src?.form === "modell";

  function modusSetzen(m) {
    modus = m;
    leiste.querySelectorAll("[data-ww]").forEach((k) => k.classList.toggle("on", k.dataset.ww === m));
    $("ww-farben").classList.toggle("hidden", m !== "farbe");
    box.classList.toggle("ww-schieben", m === "schieben");
    if (m !== "messen") messenAus();
    if (m === "messen") meldung("Messen: tippe zwei Punkte am Modell an.");
    if (m === "schieben") meldung(auswahl ? `${teilName(auswahl)} mit dem Finger ziehen.` : "Ganzes Modell ziehen – oder erst ein Teil antippen.");
    if (m === "farbe") meldung(auswahl ? `Farbe für ${teilName(auswahl)} wählen.` : "Farbe fürs ganze Modell wählen.");
  }

  // ---------- Auswahl ----------
  function gewaehlt(b) {
    auswahl = b;
    if (rahmen) { I.scene.remove(rahmen); rahmen.geometry?.dispose(); rahmen = null; }
    if (b?.obj) {
      rahmen = new THREE.BoxHelper(b.obj, 0xffffff);
      rahmen.material.depthTest = false; rahmen.material.transparent = true; rahmen.material.opacity = 0.9; rahmen.renderOrder = 999;
      I.scene.add(rahmen);
    }
    const st = $("ww-status"); if (st) st.textContent = b ? `Auswahl: ${teilName(b)}` : "Ganzes Modell";
  }
  function rahmenNeu() { if (rahmen && auswahl?.obj) rahmen.setFromObject(auswahl.obj); }
  (function folgen() { requestAnimationFrame(folgen); if (rahmen && !box.classList.contains("hidden")) rahmenNeu(); })();

  // ---------- Verlauf (Rückgängig) ----------
  const kopie = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
  function merke(b, art) {
    if (!b) { const r = I.root; verlauf.push({ art: "alles", pos: r.position.clone(), rot: r.rotation.clone(), skala: r.scale.clone(), farbe: kopie(I.plan?._farbeAlles ?? null) }); }
    else if (istModell(b)) {
      if (!urspr.has(b.obj)) urspr.set(b.obj, { pos: b.obj.position.clone(), rot: b.obj.rotation.clone(), skala: b.obj.scale.clone(), y: b.y });
      verlauf.push({ art: "modell", b, pos: b.obj.position.clone(), rot: b.obj.rotation.clone(), base: b.base.clone(), y: b.y, aus: !b.obj.visible });
    } else verlauf.push({ art, b, edit: kopie(b.src._edit), farbe: b.src.farbe });
    if (verlauf.length > 80) verlauf.shift();
  }
  function rueckgaengig() {
    const v = verlauf.pop();
    if (!v) { meldung("Nichts mehr zum Zurücknehmen."); return; }
    if (v.art === "alles") { I.root.position.copy(v.pos); I.root.rotation.copy(v.rot); I.root.scale.copy(v.skala); if (I.plan) I.plan._farbeAlles = v.farbe; if (v.farbe !== undefined) I.neuAufbauen(); }
    else if (v.art === "modell") { v.b.obj.position.copy(v.pos); v.b.obj.rotation.copy(v.rot); v.b.base.copy(v.base); v.b.y = v.y; v.b.obj.visible = !v.aus; }
    else if (v.art === "dazu") { I.teilWeg(v.b); teileListe(v.schritt)?.splice(teileListe(v.schritt).indexOf(v.b.src), 1); }
    else {
      v.b.src._edit = v.edit; v.b.src.farbe = v.farbe;
      if (v.art === "weg") { const neu = I.teilDazu(v.b.src, v.b.status); if (neu) { const i = I.built.indexOf(neu); Object.assign(v.b, neu); if (i >= 0) I.built[i] = v.b; } }
      else I.teilNeu(v.b);
    }
    gewaehlt(null);
    meldung("Rückgängig gemacht.");
  }
  function teileListe(schritt) { return I.plan?.schritte?.[schritt]?.teile; }

  // ---------- Bearbeiten ----------
  function editVon(b) {
    const e = b.src._edit || (b.src._edit = {});
    e.pos = b.obj.position.toArray(); e.pos[1] = b.y;
    return e;
  }
  function drehen(grad = 15) {
    const b = auswahl;
    merke(b, "drehen");
    if (!b) { I.root.rotation.y += (grad * Math.PI) / 180; meldung(`Ganzes Modell um ${grad}° gedreht.`); return; }
    b.obj.rotation.y += (grad * Math.PI) / 180;
    if (!istModell(b)) { const e = editVon(b); e.rot = [b.obj.rotation.x, b.obj.rotation.y, b.obj.rotation.z]; }
    meldung(`${teilName(b)} um ${grad}° gedreht.`);
  }
  function groesse(f) {
    const b = auswahl;
    merke(b, "groesse");
    if (!b) { I.root.scale.multiplyScalar(f); meldung(f > 1 ? "Ganzes Modell größer." : "Ganzes Modell kleiner."); return; }
    b.base.multiplyScalar(f); b.obj.scale.copy(b.base);
    if (!istModell(b)) { const e = editVon(b); e.skala = Math.round((e.skala || 1) * f * 1000) / 1000; }
    meldung(`${teilName(b)} ${f > 1 ? "größer" : "kleiner"} (${Math.round(((b.src._edit?.skala) || b.base.x) * 100)} %).`);
  }
  function farbe(name) {
    if (!FARBNAME[name]) return;
    const b = auswahl;
    const hex = parseInt(FARBEN.find(([n]) => n === name)[1].slice(1), 16);
    if (b && istModell(b)) {
      // echtes 3D-Modell: Lack umfärben (wie im Auto-Studio), sonst alle Flächen tönen
      merke(b, "farbe");
      const ff = window.FridayFoto;
      if (ff?.lackTeile) ff.lackFaerben(b.obj, ff.lackTeile(b.obj), `#${hex.toString(16).padStart(6, "0")}`);
      else b.obj.traverse((o) => { if (o.isMesh && o.material?.color) { o.material = o.material.clone(); o.material.color.setHex(hex); } });
      meldung(`${teilName(b)} jetzt ${FARBNAME[name]}.`);
      return;
    }
    if (b) {
      merke(b, "farbe");
      b.src.farbe = name; I.teilNeu(b); gewaehlt(b);
      meldung(`${teilName(b)} jetzt ${FARBNAME[name]}.`);
      return;
    }
    // ganzes Modell: jedes Teil (außer Schildern und Glas) bekommt die Farbe – als ein Schritt rückgängig
    const teile = I.built.filter((x) => !istModell(x) && x.src.form !== "text" && x.src.farbe !== "glas");
    if (!teile.length) { meldung("Wähle zuerst ein Teil."); return; }
    verlauf.push({ art: "gruppe", liste: teile.map((x) => ({ b: x, farbe: x.src.farbe, edit: kopie(x.src._edit) })) });
    teile.forEach((x) => { x.src.farbe = name; I.teilNeu(x); });
    meldung(`Ganzes Modell jetzt ${FARBNAME[name]}.`);
  }
  function kopieren() {
    const b = auswahl;
    if (!b) { meldung("Tippe zuerst das Teil an, das ich verdoppeln soll."); return; }
    const versatz = Math.max(0.3, new THREE.Box3().setFromObject(b.obj).getSize(new THREE.Vector3()).x * 1.1);
    if (istModell(b)) {
      const k = b.obj.clone(true); k.position.x += versatz; I.root.add(k);
      I.built.push({ ...b, obj: k, base: k.scale.clone(), src: { ...b.src, name: `${b.src.name || "Modell"} (Kopie)` } });
      verlauf.push({ art: "dazu", b: I.built[I.built.length - 1], schritt: -1 });
      meldung("Kopie daneben gestellt."); return;
    }
    const neu = kopie(b.src);
    neu.name = `${b.src.name || I.formName(b.src)} (Kopie)`;
    const p = b.obj.position.toArray(); p[1] = b.y; p[0] += versatz;
    neu._edit = { ...(neu._edit || {}), pos: p };
    // in den Bauplan schreiben (damit Massiv/Hologramm und Export sie behalten)
    const schritt = Math.max(0, (I.plan?.schritte || []).findIndex((s) => s.teile?.includes(b.src)));
    teileListe(schritt)?.push(neu);
    const nb = I.teilDazu(neu, b.status);
    if (nb) { verlauf.push({ art: "dazu", b: nb, schritt }); gewaehlt(nb); }
    meldung(`${teilName(b)} verdoppelt.`);
  }
  function ausblenden() {
    const b = auswahl;
    if (!b) {
      // nichts gewählt: alle ausgeblendeten Teile wieder zeigen
      const aus = I.built.filter((x) => x.src._edit?.aus || !x.obj.visible && istModell(x));
      if (!aus.length) { meldung("Tippe ein Teil an, das ich ausblenden soll."); return; }
      verlauf.push({ art: "gruppe", liste: aus.map((x) => ({ b: x, farbe: x.src.farbe, edit: kopie(x.src._edit) })) });
      aus.forEach((x) => { if (x.src._edit) delete x.src._edit.aus; x.obj.visible = true; });
      meldung(`${aus.length} Teil${aus.length === 1 ? "" : "e"} wieder sichtbar.`);
      return;
    }
    merke(b, "aus");
    b.obj.visible = false;
    if (!istModell(b)) editVon(b).aus = true;
    gewaehlt(null);
    meldung(`${teilName(b)} ausgeblendet. „Ausblenden“ ohne Auswahl zeigt alles wieder.`);
  }
  function loeschen() {
    const b = auswahl;
    if (!b) { meldung("Tippe zuerst das Teil an, das weg soll."); return; }
    if (istModell(b)) { merke(b, "aus"); b.obj.visible = false; gewaehlt(null); meldung(`${teilName(b)} entfernt (Rückgängig holt es zurück).`); return; }
    merke(b, "weg");
    editVon(b).weg = true;
    I.teilWeg(b);
    gewaehlt(null);
    meldung(`${teilName(b)} gelöscht. Rückgängig holt es zurück.`);
  }
  function allesZurueck() {
    const pl = I.plan;
    if (!pl) return;
    let n = 0;
    for (const s of pl.schritte || []) {
      s.teile = (s.teile || []).filter((p) => !/\(Kopie\)$/.test(p.name || "") || !p._edit);
      for (const p of s.teile) { if (p._edit) { delete p._edit; n++; } if (p._farbeUrspr) { p.farbe = p._farbeUrspr; delete p._farbeUrspr; n++; } }
    }
    I.root.position.set(0, 0, 0); I.root.rotation.set(0, 0, 0); I.root.scale.set(1, 1, 1);
    const mo = I.modellObj, u = mo && urspr.get(mo);
    if (u) { mo.position.copy(u.pos); mo.rotation.copy(u.rot); mo.scale.copy(u.skala); mo.visible = true; urspr.delete(mo); n++; }
    verlauf = [];
    gewaehlt(null);
    I.neuAufbauen();
    meldung(n ? "Alle Änderungen zurückgenommen – so, wie Friday es gebaut hat." : "Das Modell ist schon im Originalzustand.");
  }

  // Ursprungsfarbe merken (für „Alles zurück“)
  const _farbe = farbe;
  function farbeMitUrsprung(name) {
    const ziel = auswahl && !istModell(auswahl) ? [auswahl] : !auswahl ? I.built.filter((x) => !istModell(x)) : [];
    ziel.forEach((x) => { if (x.src._farbeUrspr === undefined) x.src._farbeUrspr = x.src.farbe; });
    _farbe(name);
  }

  // ---------- Verschieben (Ziehen auf dem Boden) ----------
  const ray = new THREE.Raycaster(), ebene = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), treffer = new THREE.Vector3();
  let zug = null;
  function bodenPunkt(e) {
    const r = I.renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), I.camera);
    return ray.ray.intersectPlane(ebene, treffer) ? treffer.clone() : null;
  }
  function ziehenStart(e) {
    if (modus !== "schieben" || box.classList.contains("hidden") || !I.built.length) return false;
    const ziel = auswahl ? auswahl.obj : I.root;
    const y = auswahl ? auswahl.y : 0;
    ebene.constant = -y;
    const p = bodenPunkt(e);
    if (!p) return false;
    merke(auswahl, "schieben");
    I.stopSpin();
    zug = { start: p, pos: ziel.position.clone(), ziel };
    return true;
  }
  function ziehen(e) {
    if (!zug) return false;
    const p = bodenPunkt(e);
    if (p) { zug.ziel.position.x = zug.pos.x + (p.x - zug.start.x) / (zug.ziel === I.root ? 1 : I.root.scale.x); zug.ziel.position.z = zug.pos.z + (p.z - zug.start.z) / (zug.ziel === I.root ? 1 : I.root.scale.x); }
    return true;
  }
  function ziehenEnde() {
    if (!zug) return false;
    const b = auswahl;
    if (b && !istModell(b)) editVon(b);
    const d = zug.ziel.position.distanceTo(zug.pos);
    zug = null;
    if (d < 0.001) verlauf.pop(); // nur getippt
    else meldung(`${b ? teilName(b) : "Modell"} um ${d.toLocaleString("de-DE", { maximumFractionDigits: 2 })} m verschoben.`);
    return true;
  }

  // ---------- Messen ----------
  function messenAus() {
    messung.objekte.forEach((o) => I.scene.remove(o));
    messung.objekte = []; messung.punkte = [];
  }
  function tippen(hit) {
    if (modus !== "messen") return false;
    if (!hit) { meldung("Daneben – tippe direkt aufs Modell."); return true; }
    if (messung.punkte.length >= 2) messenAus();
    const p = hit.point.clone();
    messung.punkte.push(p);
    const kugel = new THREE.Mesh(new THREE.SphereGeometry(0.035 * Math.max(1, I.camera.position.length() / 10), 12, 8), new THREE.MeshBasicMaterial({ color: 0xffd84d, depthTest: false }));
    kugel.position.copy(p); kugel.renderOrder = 999; I.scene.add(kugel); messung.objekte.push(kugel);
    if (messung.punkte.length === 2) {
      const [a, b] = messung.punkte;
      const linie = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color: 0xffd84d, depthTest: false }));
      linie.renderOrder = 999; I.scene.add(linie); messung.objekte.push(linie);
      const m = a.distanceTo(b) / (I.root.scale.x || 1);
      const text = m >= 1 ? `${m.toLocaleString("de-DE", { maximumFractionDigits: 2 })} m` : `${Math.round(m * 1000).toLocaleString("de-DE")} mm`;
      const schild = I.labelSprite(text, "#ffd84d");
      schild.position.copy(a).add(b).multiplyScalar(0.5); schild.position.y += 0.15;
      schild.material.depthTest = false; schild.renderOrder = 1000;
      I.scene.add(schild); messung.objekte.push(schild);
      meldung(`Abstand: ${text}.`);
      say(`Das sind ${text.replace(" m", " Meter").replace(" mm", " Millimeter")}.`);
    } else meldung("Jetzt den zweiten Punkt antippen.");
    return true;
  }

  // ---------- Schließen ----------
  function schliessen() {
    aus();
    window.FridayStudio?.schliessen?.();
    ws.schliessen?.();
  }
  function aus() {
    messenAus();
    gewaehlt(null);
    modusSetzen("waehlen");
  }

  // ---------- Bedienung ----------
  function befehl(id, wert = "") {
    if (id === "schliessen") { schliessen(); return true; }
    if (!ws.hatModell) { I.setCaption("Bau erst etwas, dann kann ich es bearbeiten."); return false; }
    if (id === "alles") { gewaehlt(null); I.infoAus(); meldung("Jetzt wirkt alles aufs ganze Modell."); return true; }
    const w = WERKZEUGE.find((x) => x.id === id);
    if (!w) return false;
    if (id === "zurueck") rueckgaengigGruppe();
    else if (id === "reset") allesZurueck();
    else if (id === "drehen") drehen(Number(wert) || 15);
    else if (id === "groesser") groesse(1 + (Number(wert) || 10) / 100);
    else if (id === "kleiner") groesse(1 / (1 + (Number(wert) || 10) / 100));
    else if (id === "kopie") kopieren();
    else if (id === "ausblenden") ausblenden();
    else if (id === "loeschen") loeschen();
    else if (id === "farbe" && wert) { farbeMitUrsprung(wert); modusSetzen("waehlen"); }
    else modusSetzen(modus === id && id !== "waehlen" ? "waehlen" : id);
    if (w.sofort) { const k = leiste.querySelector(`[data-ww="${id}"]`); k?.classList.add("blitz"); setTimeout(() => k?.classList.remove("blitz"), 350); }
    return true;
  }
  // Rückgängig auch für Gruppen (Farbe fürs ganze Modell, alles wieder zeigen)
  const rgEinzeln = rueckgaengig;
  function rueckgaengigGruppe() {
    const v = verlauf[verlauf.length - 1];
    if (v?.art !== "gruppe") return rgEinzeln();
    verlauf.pop();
    v.liste.forEach(({ b, farbe: f, edit }) => { b.src.farbe = f; b.src._edit = edit; I.teilNeu(b); });
    gewaehlt(null);
    meldung("Rückgängig gemacht.");
  }

  leiste.addEventListener("click", (e) => {
    const f = e.target.closest("[data-ww-farbe]");
    if (f) { befehl("farbe", f.dataset.wwFarbe); return; }
    const k = e.target.closest("[data-ww]");
    if (!k) return;
    befehl(k.dataset.ww);
  });
  document.addEventListener("keydown", (e) => {
    if (box.classList.contains("hidden") || /input|textarea|select/i.test(document.activeElement?.tagName || "")) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") { e.preventDefault(); rueckgaengigGruppe(); }
    else if (e.key === "Delete" || e.key === "Backspace") { if (auswahl) { e.preventDefault(); loeschen(); } }
    else if (e.key.toLowerCase() === "r" && !e.metaKey && !e.ctrlKey) drehen(15);
  });

  // Leiste nur zeigen, wenn wirklich etwas gebaut ist (nicht im Auto-Studio, nicht beim Zerlegen/Rundgang).
  function pruefen() {
    const an = !box.classList.contains("hidden") && Boolean(ws.hatModell) && !window.FridayStudio?.autoOffen && !box.classList.contains("zg-an");
    leiste.classList.toggle("hidden", !an);
    box.classList.toggle("ww-an", an);
    // iPhone: Leiste sitzt direkt über dem Eingabefeld (das ist dort mehrzeilig)
    const f = $("werkstatt-form");
    if (an && f) box.style.setProperty("--ww-unten", `${Math.max(90, Math.round(box.getBoundingClientRect().bottom - f.getBoundingClientRect().top + 8))}px`);
    if (I.plan !== planVorher) { planVorher = I.plan; verlauf = []; messenAus(); gewaehlt(null); if (modus !== "waehlen") modusSetzen("waehlen"); }
  }
  setInterval(pruefen, 700);
  new MutationObserver(pruefen).observe(box, { attributes: true, attributeFilter: ["class"] });

  // Sprache: "werkstatt_werkzeug:<befehl>[:<wert>]" (server/src/zentralen.js)
  window.addEventListener("friday-aktionen", (e) => {
    for (const a of e.detail?.actions || []) {
      if (a === "werkstatt_zu") { schliessen(); continue; }
      if (typeof a !== "string" || !a.startsWith("werkstatt_werkzeug:")) continue;
      const [, id, wert] = a.split(":");
      if (box.classList.contains("hidden") || !ws.hatModell) { say("Die Werkstatt ist gerade zu, Chef. Bau erst etwas, dann bearbeite ich es."); continue; }
      letzte = "";
      befehl(id, wert || "");
      if (letzte) say(letzte.replace(/„|“/g, ""));
    }
  });

  window.FridayWerkzeuge = { gewaehlt, tippen, ziehenStart, ziehen, ziehenEnde, aus, befehl, schliessen, get modus() { return modus; } };
})();
