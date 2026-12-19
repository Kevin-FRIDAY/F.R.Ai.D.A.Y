// v7.0.1: Wie Friday „in <Land>“ richtig sagt (Dativ mit Artikel), z. B. „in den USA“, „in der Schweiz“, „im Iran“.
// Genutzt von der Welt-Runde (Ansage beim Ankommen) und der alten Weltmächte-Reise.
const BESONDERS = {
  "840": "in den USA",
  "826": "in Großbritannien",
  "784": "in den Emiraten",
  "180": "in der Demokratischen Republik Kongo",
  "178": "im Kongo",
  "336": "in der Vatikanstadt",
};
const DER = new Set(["Schweiz", "Slowakei", "Mongolei", "Türkei", "Ukraine", "Zentralafrikanische Republik", "Dominikanische Republik"]);
const DEN = { "Niederlande": "Niederlanden", "Philippinen": "Philippinen", "Malediven": "Malediven", "Seychellen": "Seychellen",
  "Komoren": "Komoren", "Salomonen": "Salomonen", "Marshallinseln": "Marshallinseln", "Bahamas": "Bahamas" };
const IM = new Set(["Irak", "Iran", "Jemen", "Libanon", "Sudan", "Südsudan", "Tschad", "Niger", "Oman", "Kongo"]);

export function imLand(c) {
  if (!c) return "";
  if (BESONDERS[c.id]) return BESONDERS[c.id];
  const n = String(c.name || "").trim();
  if (DER.has(n)) return `in der ${n}`;
  if (DEN[n]) return `in den ${DEN[n]}`;
  if (IM.has(n)) return `im ${n}`;
  return `in ${n}`;
}
