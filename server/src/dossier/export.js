// Orts-Dossier (v4.10.0): Export als Markdown, HTML (druckbar → PDF über „Drucken“), GeoJSON und JSON.
import { QUELLEN_INFO } from "./quellen.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const zeit = (iso) => { const t = Date.parse(iso || ""); return Number.isFinite(t) ? new Date(t).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" }) : "–"; };
const nummern = (d) => Object.fromEntries((d.quellen || []).map((q, i) => [q.id, i + 1]));
const verweis = (n, ids = []) => ids.map((id) => (n[id] ? `[${n[id]}]` : "")).join("");

export function alsMarkdown(d) {
  const n = nummern(d);
  const z = [];
  z.push(`# Dossier: ${d.name}`, "", `${d.typ.icon} ${d.typ.name} · erstellt ${zeit(d.erstellt)} · aktualisiert ${zeit(d.aktualisiert)}`, "");
  z.push(`**Datenqualität:** ${d.qualitaet.wert}/100 (${d.qualitaet.stufe}) · Vollständigkeit ${d.qualitaet.vollstaendigkeit} % · ${d.qualitaet.quellenOk}/${d.qualitaet.quellenGesamt} Quellen erreicht`, "");
  if (d.kurztext?.text) z.push(`> ${d.kurztext.text} ${verweis(n, ["wikipedia"])}`, "");
  z.push("## Analysebericht", "");
  for (const a of d.analyse || []) { z.push(`### ${a.titel}`, ""); for (const s of a.saetze) z.push(`- ${s.text} ${verweis(n, s.quellen)}`); z.push(""); }
  z.push("## Angaben", "", "| Angabe | Wert | Quelle | Stand | Abgerufen |", "|---|---|---|---|---|");
  for (const a of d.angaben) z.push(`| ${a.label} | ${String(a.wert).replace(/\|/g, "/")} | ${QUELLEN_INFO[a.quelle]?.name || a.quelle} ${verweis(n, [a.quelle])} | ${a.stand || "–"} | ${zeit(a.zeit)} |`);
  z.push("");
  for (const t of d.tabellen || []) {
    if (!t.zeilen?.length) continue;
    z.push(`## ${t.titel}`, "", `| ${t.spalten.map((s) => s.titel).join(" | ")} |`, `|${t.spalten.map(() => "---").join("|")}|`);
    for (const r of t.zeilen) z.push(`| ${t.spalten.map((s) => String(r[s.id] ?? "–").replace(/\|/g, "/")).join(" | ")} |`);
    z.push("", `Quelle: ${t.quellen.map((x) => QUELLEN_INFO[x]?.name || x).join(", ")} ${verweis(n, t.quellen)}`, "");
  }
  if (d.fehlend?.length) z.push("## Nicht gefunden", "", ...d.fehlend.map((f) => `- ${f.label} (geprüft: ${f.geprueft.map((x) => QUELLEN_INFO[x]?.name || x).join(", ")})`), "");
  z.push("## Bilder", "", "| Bild | Datum | Auflösung | Lizenz | Namensnennung |", "|---|---|---|---|---|");
  for (const b of d.bilder || []) z.push(`| ${b.name} | ${b.datum || "–"} | ${b.aufloesungM ? b.aufloesungM + " m" : "–"} | ${b.lizenz} | ${b.nennung || b.urheber || ""} |`);
  z.push("", "## Quellenverzeichnis", "");
  (d.quellen || []).forEach((q, i) => z.push(`${i + 1}. **${q.name}** – ${q.status === "ok" ? "erreicht" : q.status === "leer" ? "keine Daten" : "nicht erreichbar"} · abgerufen ${zeit(q.zeit)}${q.stand ? ` · Datenstand ${q.stand}` : ""} · Lizenz: ${q.lizenz}${q.url ? ` · ${q.url}` : ""}${q.hinweis ? ` · ${q.hinweis}` : ""}`));
  z.push("", "_Nur öffentliche Daten auf Lexikon- und Kartenniveau. Keine Personen, keine Sicherheits- oder Schwachstellen-Auswertung. Fehlende Angaben sind gekennzeichnet, nicht geschätzt._");
  return z.join("\n");
}

export function alsHtml(d) {
  const n = nummern(d);
  const v = (ids) => ids.map((id) => (n[id] ? `<sup>[${n[id]}]</sup>` : "")).join("");
  const tab = (t) => `<h2>${esc(t.titel)}</h2><table><tr>${t.spalten.map((s) => `<th>${esc(s.titel)}</th>`).join("")}</tr>${t.zeilen.map((r) => `<tr>${t.spalten.map((s) => `<td>${esc(r[s.id] ?? "–")}</td>`).join("")}</tr>`).join("")}</table><p class="q">Quelle: ${esc(t.quellen.map((x) => QUELLEN_INFO[x]?.name || x).join(", "))}${v(t.quellen)}</p>`;
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Dossier ${esc(d.name)}</title><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{font:14px/1.5 -apple-system,Segoe UI,Roboto,sans-serif;max-width:900px;margin:24px auto;padding:0 16px;color:#111}h1{margin:0}h2{border-bottom:2px solid #ff8a1e;padding-bottom:4px;margin-top:28px}
table{border-collapse:collapse;width:100%;font-size:13px}th,td{border:1px solid #ddd;padding:5px 7px;text-align:left;vertical-align:top}th{background:#fff3e6}.q,.k{color:#666;font-size:12px}.qual{display:inline-block;padding:3px 10px;border-radius:99px;background:#fff3e6;border:1px solid #ff8a1e}
blockquote{border-left:3px solid #ff8a1e;margin:12px 0;padding:4px 12px;color:#333}li{margin:4px 0}@media print{h2{break-after:avoid}table{break-inside:avoid}}</style></head><body>
<h1>Dossier: ${esc(d.name)}</h1><p class="k">${esc(d.typ.name)} · ${d.ort.lat.toFixed(5)}, ${d.ort.lon.toFixed(5)} · erstellt ${esc(zeit(d.erstellt))} · aktualisiert ${esc(zeit(d.aktualisiert))}</p>
<p><span class="qual">Datenqualität ${d.qualitaet.wert}/100 · ${esc(d.qualitaet.stufe)}</span> Vollständigkeit ${d.qualitaet.vollstaendigkeit} % · ${d.qualitaet.quellenOk}/${d.qualitaet.quellenGesamt} Quellen</p>
${d.kurztext?.text ? `<blockquote>${esc(d.kurztext.text)}${v(["wikipedia"])}</blockquote>` : ""}
<h2>Analysebericht</h2>${(d.analyse || []).map((a) => `<h3>${esc(a.titel)}</h3><ul>${a.saetze.map((s) => `<li>${esc(s.text)}${v(s.quellen)}</li>`).join("")}</ul>`).join("")}
<h2>Angaben</h2><table><tr><th>Angabe</th><th>Wert</th><th>Quelle</th><th>Stand</th><th>Abgerufen</th></tr>${d.angaben.map((a) => `<tr><td>${esc(a.label)}</td><td>${esc(a.wert)}</td><td>${esc(QUELLEN_INFO[a.quelle]?.name || a.quelle)}${v([a.quelle])}</td><td>${esc(a.stand || "–")}</td><td>${esc(zeit(a.zeit))}</td></tr>`).join("")}</table>
${(d.tabellen || []).filter((t) => t.zeilen?.length).map(tab).join("")}
${d.fehlend?.length ? `<h2>Nicht gefunden</h2><ul>${d.fehlend.map((f) => `<li>${esc(f.label)} <span class="q">(geprüft: ${esc(f.geprueft.map((x) => QUELLEN_INFO[x]?.name || x).join(", "))})</span></li>`).join("")}</ul>` : ""}
<h2>Bilder</h2><table><tr><th>Bild</th><th>Datum</th><th>Auflösung</th><th>Lizenz</th><th>Namensnennung</th></tr>${(d.bilder || []).map((b) => `<tr><td>${esc(b.name)}</td><td>${esc(b.datum || "–")}</td><td>${b.aufloesungM ? b.aufloesungM + " m" : "–"}</td><td>${esc(b.lizenz)}</td><td>${esc(b.nennung || b.urheber || "")}</td></tr>`).join("")}</table>
<h2>Quellenverzeichnis</h2><ol>${(d.quellen || []).map((q) => `<li><b>${esc(q.name)}</b> – ${q.status === "ok" ? "erreicht" : q.status === "leer" ? "keine Daten" : "nicht erreichbar"} · abgerufen ${esc(zeit(q.zeit))}${q.stand ? ` · Datenstand ${esc(q.stand)}` : ""} · Lizenz: ${esc(q.lizenz)}${q.url ? ` · <a href="${esc(q.url)}">${esc(q.url)}</a>` : ""}</li>`).join("")}</ol>
<p class="k">Nur öffentliche Daten auf Lexikon- und Kartenniveau. Keine Personen, keine Sicherheits- oder Schwachstellen-Auswertung. Fehlende Angaben sind gekennzeichnet, nicht geschätzt. Erstellt von F.R.Ai.D.A.Y.</p></body></html>`;
}

export function alsGeoJson(d) {
  const features = [];
  features.push({ type: "Feature", geometry: d.geometrie || { type: "Point", coordinates: [d.ort.lon, d.ort.lat] }, properties: { name: d.name, typ: d.typ.name, quelle: "OpenStreetMap (ODbL)" } });
  for (const t of d.tabellen || []) for (const z of t.zeilen || []) if (z._geo) features.push({ type: "Feature", geometry: z._geo, properties: { tabelle: t.titel, name: z.name || z.bezeichnung || "", quelle: t.quellen.join(", ") } });
  return { type: "FeatureCollection", name: d.name, features };
}

/** Kopie ohne interne Felder (für JSON-Export und das Dashboard). */
export function oeffentlich(d) {
  return JSON.parse(JSON.stringify(d));
}
