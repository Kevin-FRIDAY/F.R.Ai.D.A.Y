// v13.9.0 (Teil 5) Ideen-Tresor: Gratis-Spiele der Woche. Epic Games (kostenlos diese Woche) und starke Rabatte
// über CheapShark – beides ohne Schlüssel. Donnerstags kommt eine Mitteilung.
import { holeJson, listeText } from "./ideen-hilfe.js";

export function epicAuswerten(j, jetzt = new Date()) {
  const els = j?.data?.Catalog?.searchStore?.elements || [];
  const jetztGratis = [], bald = [];
  for (const e of els) {
    const aktuell = e.promotions?.promotionalOffers?.[0]?.promotionalOffers || [];
    const kommend = e.promotions?.upcomingPromotionalOffers?.[0]?.promotionalOffers || [];
    const gratis = (o) => o.discountSetting?.discountPercentage === 0;
    const a = aktuell.find((o) => gratis(o) && Date.parse(o.startDate) <= jetzt.getTime() && Date.parse(o.endDate) > jetzt.getTime());
    if (a) jetztGratis.push({ titel: e.title, bis: a.endDate });
    const k = kommend.find(gratis);
    if (k) bald.push({ titel: e.title, ab: k.startDate });
  }
  return { jetzt: jetztGratis, bald };
}
export async function epic() {
  const j = await holeJson("https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=de&country=DE&allowCountries=DE", { ms: 10000 });
  return epicAuswerten(j);
}
export async function angebote(max = 5) {
  const l = await holeJson("https://www.cheapshark.com/api/1.0/deals?storeID=1&upperPrice=15&sortBy=Deal%20Rating&pageSize=20&onSale=1", { ms: 10000 });
  return (Array.isArray(l) ? l : []).filter((d) => Number(d.savings) >= 70 && Number(d.metacriticScore || 0) >= 70).slice(0, max).map((d) => ({ titel: d.title, preis: Number(d.salePrice), statt: Number(d.normalPrice), prozent: Math.round(Number(d.savings)) }));
}
const tag = (iso) => new Date(iso).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" });
export function satz(e, a = []) {
  const teile = [];
  teile.push(e.jetzt.length ? `Gerade gratis bei Epic: ${listeText(e.jetzt.map((x) => `${x.titel} (bis ${tag(x.bis)})`))}.` : "Bei Epic ist gerade kein Spiel gratis.");
  if (e.bald.length) teile.push(`Ab ${tag(e.bald[0].ab)} gratis: ${listeText(e.bald.map((x) => x.titel))}.`);
  if (a.length) teile.push(`Starke Steam-Angebote: ${listeText(a.map((x) => `${x.titel} für ${x.preis.toFixed(2).replace(".", ",")} Dollar statt ${x.statt.toFixed(2).replace(".", ",")} (minus ${x.prozent} Prozent)`))}.`);
  teile.push("Abholen musst du sie selbst im Store, behalten darfst du sie dann für immer.");
  return teile.join(" ");
}
export const R_GRATIS = /\b(gratis ?-?spiele?|kostenlose? spiele?|spiele?\b.{0,25}\b(gratis|kostenlos|umsonst)|epic (games )?(gratis|free|kostenlos)|free games|spiele? im angebot|spiele ?-?angebote)\b/;
export async function quickCommand(t) {
  if (!R_GRATIS.test(t)) return null;
  try {
    const [e, a] = await Promise.all([epic(), angebote().catch(() => [])]);
    return { answer: satz(e, a), actions: [] };
  } catch (err) { return { answer: `Die Spiele-Angebote erreiche ich gerade nicht (${err.message}).`, actions: [] }; }
}
export async function donnerstag(jetzt = new Date()) {
  if (jetzt.getDay() !== 4) return { ok: true, text: "nur donnerstags" };
  const e = await epic();
  if (e.jetzt.length || e.bald.length) await import("./notify.js").then((n) => n.notifyAll("🎮 Gratis-Spiele", satz(e))).catch(() => {});
  return { ok: true, text: `${e.jetzt.length} gratis, ${e.bald.length} bald` };
}
