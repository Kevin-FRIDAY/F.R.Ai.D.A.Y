// Kleine Helfer für die Agenten-Einsätze (v11.4.1, aus Beitrag #24 übernommen und verbessert).

/**
 * Führt eine Arbeit mit Zeitlimit aus. Der Timer wird in jedem Fall aufgeräumt
 * (Erfolg, Fehler oder Zeitlimit), damit keine Timer im Server liegen bleiben.
 */
export async function mitZeitlimit(arbeit, ms, meldung = "Zeitlimit überschritten.") {
  let timer;
  try {
    return await Promise.race([
      Promise.resolve().then(arbeit),
      new Promise((_, nein) => { timer = setTimeout(() => nein(new Error(meldung)), ms); }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Zählt ein Agenten-Bericht für den Team-Lagebericht?
 * Nur wenn der Abruf geklappt hat UND der Kontroll-Agent ihn nicht durchfallen ließ.
 * (Gleiche Regel wie im Logbuch und in der Agentenleitung.)
 */
export function teamBerichtGut(bericht) {
  return bericht?.ok === true && bericht?.pruefung?.status !== "fehler";
}
