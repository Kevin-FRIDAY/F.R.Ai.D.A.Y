// v13.9.0 (Teil 5) Ideen-Tresor: Stimmgerät und Metronom. Die eigentliche Arbeit macht das Dashboard
// (dashboard/stimmgeraet.js, Mikrofon im Browser), hier nur die Sprachbefehle.
export const INSTRUMENTE = { gitarre: "E A D G H E", bass: "E A D G", ukulele: "G C E A", geige: "G D A E", violine: "G D A E", cello: "C G D A" };
export async function quickCommand(t) {
  const takt = t.match(/\b(?:metronom|takt)\b(?:\s+(?:auf|mit|bei))?\s*(\d{2,3})\b|\b(\d{2,3})\s*(?:bpm|schl(ä|ae)ge)\b/);
  if (takt) { const bpm = Math.max(30, Math.min(260, Number(takt[1] || takt[2]))); return { answer: `Metronom läuft mit ${bpm} Schlägen pro Minute. „Metronom aus“ stoppt.`, actions: [`metronom:${bpm}`] }; }
  if (/\bmetronom\b.*\b(aus|stopp|stop)\b/.test(t)) return { answer: "Metronom aus.", actions: ["metronom:0"] };
  if (/\bmetronom\b/.test(t)) return { answer: "Metronom läuft mit 90 Schlägen pro Minute. Sag zum Beispiel „Metronom 120“.", actions: ["metronom:90"] };
  const st = t.match(/\b(?:stimm|stimme|stimmen)\w*\b.*\b(gitarre|bass|ukulele|geige|violine|cello)\b|\bstimmger(ä|ae)t\b/);
  if (st) {
    const inst = st[1] || "gitarre";
    return { answer: `Stimmgerät ist offen. Zupf eine Saite nach der anderen, ich zeige dir, ob sie zu hoch oder zu tief ist. ${inst.charAt(0).toUpperCase() + inst.slice(1)}: ${INSTRUMENTE[inst]}.`, actions: [`stimmgeraet:${inst}`] };
  }
  return null;
}
