// FRIDAY Erweiterungszentrum: gemeinsame, nachvollziehbare Schnittstelle zu bestehenden Modulen.
// Es legt keine parallelen Fachmodule an und führt keine externen Aktionen eigenmächtig aus.
export const BEREICHE = Object.freeze([
  { id:"ueberwachung", titel:"Überwachungsmodus", status:"vorhanden", module:["lagezentrum.js","lageplus.js","satelliten.js","wache.js","oeffentlich.js"], funktionen:["Öffentliche Lage- und Ereignisdaten zusammenführen","Satelliten- und Geodaten vergleichen","Nicht-personenbezogene Snapshots zeitlich vergleichen","Quellen, Zeitstempel und Unsicherheit ausweisen"], grenzen:["Keine fremden Konten oder Kameras","Keine verdeckte Personenüberwachung","Keine Identifizierung von Personen auf Drittaufnahmen"] },
  { id:"werkstatt", titel:"3D-Werkstatt", status:"vorhanden", module:["werkstatt.js","engine3d.js","konstruktion.js","bauvorlagen.js","teilebank.js"], funktionen:["Parametrische Baugruppen planen","Bauteile und Verbindungen strukturieren","3D-Modelle und CAD-Workflows vorbereiten","Kollisionen und technische Plausibilität prüfen","Materialbedarf, Masse und Kosten überschlagen","Stücklisten und technische Dokumentation erzeugen"], grenzen:["Simulationsergebnisse hängen von Materialdaten und Randbedingungen ab","Sicherheitskritische Bauteile benötigen fachliche Freigabe"] },
  { id:"handel", titel:"Handelsmodul", status:"vorhanden", module:["marktplus.js","traden.js","revolut-x.js"], funktionen:["Marktdaten und Indikatoren analysieren","Strategien historisch testen","Positionsrisiko und Chance-Risiko-Verhältnis berechnen","Broker-Verbindungen und Orderstatus getrennt überwachen"], grenzen:["Keine Orderausführung durch diesen Rechner","Broker-Verfügbarkeit und Berechtigungen separat prüfen","Kurse können verzögert oder unvollständig sein"] },
  { id:"recherche", titel:"Informationsintelligenz", status:"vorhanden", module:["forschung.js","lernrecherche.js","quellen.js","oeffentlich.js"], funktionen:["Öffentliche und freigegebene Quellen recherchieren","Quellenqualität und Aktualität mit transparentem Score bewerten","Dokumente vergleichen und zusammenfassen","Widersprüche und fehlende Belege markieren"], grenzen:["Keine Umgehung von Zugangssperren","Unbestätigte Angaben als solche kennzeichnen"] },
  { id:"system", titel:"Systemintelligenz", status:"vorhanden", module:["cockpit.js","systemarzt.js","agent-hub.js","automationen.js"], funktionen:["Agenten und Aufgaben koordinieren","Systemzustand und Fehler diagnostizieren","Automationen mit Freigabe ausführen","Ergebnisse protokollieren und prüfen"], grenzen:["Destruktive Änderungen benötigen Bestätigung","Geheimnisse bleiben in lokaler Konfiguration"] }
]);
const PLAENE = Object.freeze({
  ueberwachung:[["Auftrag eingrenzen","Gebiet, Zeitraum, erlaubte Datenquellen und gewünschtes Ergebnis festlegen."],["Quellen prüfen","Öffentliche oder ausdrücklich freigegebene Quellen, Lizenz, Aktualität und Abrufgrenzen dokumentieren."],["Daten erfassen","Nur erforderliche Daten abrufen; Quelle und Abrufzeit für jeden Datensatz speichern."],["Analysieren und vergleichen","Zeitliche Veränderungen, räumliche Zusammenhänge und widersprüchliche Angaben getrennt ausweisen."],["Ergebnis sichern","Karte oder Bericht mit Quellen, Unsicherheiten und manueller Prüfliste erstellen."]],
  werkstatt:[["Anforderungen erfassen","Zweck, Maßstab, Maße, Werkstoffe, Fertigungsverfahren und Detailtiefe festlegen."],["Baugruppen zerlegen","Hauptbaugruppen, Einzelteile, Verbindungen und Schnittstellen definieren."],["Geometrie erzeugen","Parametrische Teile und Baugruppen mit konsistenten Einheiten erstellen."],["Technisch prüfen","Kollisionen, Toleranzen, Bewegungsräume und Randbedingungen prüfen."],["Dokumentieren und exportieren","Stückliste, technische Zeichnungen, Annahmen und unterstützte Exportformate ausgeben."]],
  handel:[["Markt und Instrument bestimmen","Symbol, Handelsplatz, Währung und Datenzeitpunkt verifizieren."],["Datenqualität prüfen","Kursquelle, Zeitverzug, fehlende Kerzen und Gebührenannahmen dokumentieren."],["Szenarien berechnen","Einstieg, Stop, Ziel, Positionsgröße und Chance-Risiko-Verhältnis berechnen."],["Strategie testen","Backtest mit Gebühren, Slippage und Out-of-sample-Prüfung durchführen."],["Freigabe und Überwachung","Order nur über separat autorisierte Broker-Schnittstelle und mit Risikolimits freigeben."]],
  recherche:[["Fragestellung präzisieren","Suchbegriffe, Zeitraum, Sprache und erforderliche Belegqualität festlegen."],["Quellen sammeln","Primärquellen bevorzugen und Abrufdatum sowie Lizenzhinweise speichern."],["Belege extrahieren","Aussagen, Zahlen, Definitionen und Fundstellen strukturiert erfassen."],["Abgleich durchführen","Quellen auf Übereinstimmung, Aktualität und Interessenkonflikte vergleichen."],["Bericht erstellen","Ergebnis, Beleglage, offene Fragen und Unsicherheiten getrennt darstellen."]],
  system:[["Auftrag und Rechte prüfen","Ziel, betroffene Geräte, Berechtigungen und Auswirkungen festlegen."],["Ist-Zustand erfassen","Versionen, Dienste, Ressourcen und relevante Protokolle lesend erfassen."],["Änderung planen","Kleinste sichere Änderung, Rückweg und Prüfkriterien definieren."],["Freigabe einholen","Änderungen mit Außenwirkung oder Datenverlust erst nach Bestätigung ausführen."],["Test und Protokoll","Ergebnis prüfen, Fehler melden und Änderungen nachvollziehbar protokollieren."]]
});
export function erweiterungsStatus({version=null,agentOnline=false}={}) {
  return {name:"FRIDAY Erweiterungszentrum",stand:new Date().toISOString(),version,agentOnline:Boolean(agentOnline),bereiche:BEREICHE.map(b=>({...b,module:[...b.module],funktionen:[...b.funktionen],grenzen:[...b.grenzen]})),hinweis:"Bereich vorhanden bedeutet: zugehörige Code-Module sind in dieser Projektkopie enthalten; externe Konten, APIs, lokale Programme und Geräte müssen separat eingerichtet und geprüft werden."};
}
export function erstelleArbeitsplan({bereich,ziel,details=""}={}) {
  const id=String(bereich||"").trim().toLowerCase(), auftrag=String(ziel||"").trim().slice(0,1200), kontext=String(details||"").trim().slice(0,2400);
  if(!Object.hasOwn(PLAENE,id)){const e=new Error("Unbekannter Bereich. Erlaubt: ueberwachung, werkstatt, handel, recherche, system.");e.code="BEREICH_UNGUELTIG";throw e;}
  if(auftrag.length<4){const e=new Error("Bitte beschreibe das Ziel mit mindestens vier Zeichen.");e.code="ZIEL_FEHLT";throw e;}
  const info=BEREICHE.find(b=>b.id===id);
  return {id:`plan-${Date.now().toString(36)}`,bereich:id,titel:info.titel,ziel:auftrag,details:kontext,erstellt:new Date().toISOString(),status:"geplant",schritte:PLAENE[id].map(([titel,beschreibung],i)=>({nummer:i+1,titel,beschreibung,status:"offen"})),freigabeNoetig:id==="handel"||id==="system",pruefpunkte:["Quellen und Datenzeitpunkt dokumentieren","Fehler und Unsicherheiten ausweisen","Ergebnis vor produktiver Nutzung prüfen"]};
}
const zahl=v=>typeof v==="number"&&Number.isFinite(v);
function positive(name,v){if(!zahl(v)||v<=0)throw new Error(`${name} muss eine positive Zahl sein.`);}
export function berechneHandelsrisiko(input={}) {
  const {kapital,risikoProzent,einstieg,stopp,ziel,gebuehrProzent=0}=input;
  positive("Kapital",kapital);positive("Risiko-Prozent",risikoProzent);positive("Einstieg",einstieg);positive("Stop",stopp);positive("Ziel",ziel);
  if(risikoProzent>5)throw new Error("Das Risiko darf höchstens 5 % des Kapitals betragen.");
  if(!zahl(gebuehrProzent)||gebuehrProzent<0||gebuehrProzent>5)throw new Error("Gebühr muss zwischen 0 und 5 % liegen.");
  if(einstieg===stopp)throw new Error("Einstieg und Stop müssen verschieden sein.");
  const richtung=stopp<einstieg?"long":"short";
  if((richtung==="long"&&ziel<=einstieg)||(richtung==="short"&&ziel>=einstieg))throw new Error("Das Kursziel muss auf der Gewinnseite des Einstiegs liegen.");
  const risikoBudget=kapital*risikoProzent/100, stopDistanz=Math.abs(einstieg-stopp), zielDistanz=Math.abs(ziel-einstieg), gebuehrFaktor=gebuehrProzent/100;
  const kostenProEinheit=(einstieg+stopp)*gebuehrFaktor, verlustProEinheit=stopDistanz+kostenProEinheit, menge=risikoBudget/verlustProEinheit;
  const gebuehrenStop=menge*kostenProEinheit, bruttoVerlust=menge*stopDistanz, gebuehrenZiel=menge*(einstieg+ziel)*gebuehrFaktor, bruttoGewinn=menge*zielDistanz;
  return {richtung,risikoBudget,menge,positionswert:menge*einstieg,stopDistanzProEinheit:stopDistanz,zielDistanzProEinheit:zielDistanz,stopVerlustGesamt:bruttoVerlust+gebuehrenStop,zielGewinnNetto:bruttoGewinn-gebuehrenZiel,gebuehrenBeiStop:gebuehrenStop,gebuehrenBeiZiel:gebuehrenZiel,chanceRisiko:(bruttoGewinn-gebuehrenZiel)/(bruttoVerlust+gebuehrenStop),risikoProzent,gebuehrProzent,hinweis:"Rechenmodell ohne Slippage, Steuern, Finanzierungskosten oder Mindesthandelsgröße. Keine Order wird erstellt oder gesendet."};
}

const MATERIALFORMEN = Object.freeze(["quader","zylinder"]);
export function berechneWerkstoff(input={}) {
  const {form="quader",dichte,preisProKg=0,verschnittProzent=0}=input;
  if(!MATERIALFORMEN.includes(form)) throw new Error("Form muss quader oder zylinder sein.");
  positive("Dichte",dichte);
  if(!zahl(preisProKg)||preisProKg<0) throw new Error("Preis pro kg darf nicht negativ sein.");
  if(!zahl(verschnittProzent)||verschnittProzent<0||verschnittProzent>80) throw new Error("Verschnitt muss zwischen 0 und 80 % liegen.");
  let volumenMm3;
  if(form==="quader") { const {laenge,breite,hoehe}=input; positive("Länge",laenge);positive("Breite",breite);positive("Höhe",hoehe);if([laenge,breite,hoehe].some(v=>v>100000)) throw new Error("Abmessungen sind zu groß.");volumenMm3=laenge*breite*hoehe; }
  else { const {durchmesser,laenge}=input;positive("Durchmesser",durchmesser);positive("Länge",laenge);if(durchmesser>100000||laenge>100000) throw new Error("Abmessungen sind zu groß.");volumenMm3=Math.PI*(durchmesser/2)**2*laenge; }
  const volumenM3=volumenMm3/1e9,rohMasseKg=volumenM3*dichte,bruttoMasseKg=rohMasseKg*(1+verschnittProzent/100);
  return {form,volumenCm3:volumenMm3/1000,volumenM3,rohMasseKg,verschnittProzent,bruttoMasseKg,materialkosten:bruttoMasseKg*preisProKg,preisProKg,dichte,einheit:"mm; kg; EUR",hinweis:"Geometrische Näherung eines Vollkörpers. Bohrungen, Hohlräume, Wandstärken, Bearbeitungszugaben, Legierung und Fertigungstoleranzen sind nicht berücksichtigt."};
}
export function bewerteQuelle(input={}) {
  const {primaer=false,aktualitaetTage=365,unabhaengigeBestaetigungen=0,metadatenVollstaendig=false}=input;
  if(typeof primaer!=="boolean"||typeof metadatenVollstaendig!=="boolean") throw new Error("Quellenmerkmale müssen boolesch sein.");
  if(!zahl(aktualitaetTage)||aktualitaetTage<0||aktualitaetTage>36500) throw new Error("Aktualitätstage müssen zwischen 0 und 36500 liegen.");
  if(!Number.isInteger(unabhaengigeBestaetigungen)||unabhaengigeBestaetigungen<0||unabhaengigeBestaetigungen>20) throw new Error("Unabhängige Bestätigungen müssen zwischen 0 und 20 liegen.");
  const aktual=aktualitaetTage<=1?1:aktualitaetTage<=7?.9:aktualitaetTage<=30?.75:aktualitaetTage<=90?.55:aktualitaetTage<=365?.3:.1;
  const unab=Math.min(unabhaengigeBestaetigungen/3,1),score=(primaer?35:0)+aktual*30+unab*20+(metadatenVollstaendig?15:0);
  return {score:Math.round(score),klasse:score>=80?"stark":score>=60?"mittel":score>=40?"eingeschränkt":"schwach",faktoren:{primaer:primaer?35:0,aktualitaet:Math.round(aktual*30),unabhaengigeBestaetigungen:Math.round(unab*20),metadaten:metadatenVollstaendig?15:0},hinweis:"Qualitätsindikator zur Priorisierung, kein Wahrheitsbeweis. Originalquelle, Kontext und mögliche Interessenkonflikte manuell prüfen."};
}
const SENSIBLE_SNAPSHOT_KEYS=/person|name|gesicht|kennzeichen|telefon|email|adresse|account|token|passwort/i;
export function vergleicheLageSnapshots({alt=[],neu=[]}={}) {
  if(!Array.isArray(alt)||!Array.isArray(neu)||alt.length>500||neu.length>500) throw new Error("Snapshots müssen Arrays mit höchstens 500 Einträgen sein.");
  const map=items=>new Map(items.filter(x=>x&&typeof x==="object"&&!Array.isArray(x)&&typeof x.id==="string"&&x.id.length<=120).map(x=>[x.id,x]));
  const a=map(alt),b=map(neu),hinzu=[],entfernt=[],geaendert=[];
  for(const [id,item] of b){if(!a.has(id)){hinzu.push(id);continue;}const before=a.get(id),keys=[...new Set([...Object.keys(before),...Object.keys(item)])].filter(k=>!SENSIBLE_SNAPSHOT_KEYS.test(k)).sort();const changes=keys.filter(k=>JSON.stringify(before[k])!==JSON.stringify(item[k]));if(changes.length)geaendert.push({id,felder:changes});}
  for(const id of a.keys())if(!b.has(id))entfernt.push(id);
  return {zusammenfassung:{vorher:a.size,nachher:b.size,hinzugefuegt:hinzu.length,entfernt:entfernt.length,geaendert:geaendert.length},hinzu,entfernt,geaendert,hinweis:"Vergleicht ausschließlich stabile Datensatz-IDs und nicht-personenbezogene Felder. Kein Personenabgleich oder Bewegungsprofil."};
}

import { holeWerkstoffkatalog, erstelleStueckliste, erstelleZeichnungsdaten, pruefeKollisionen, pruefeBewegung } from "./werkstatt-plus.js";

export function erweiterungsRouten(app,runtime=()=>({})) {
  app.get("/api/erweiterung/zentrum",(req,res)=>res.json(erweiterungsStatus(typeof runtime==="function"?runtime():runtime)));
  app.post("/api/erweiterung/plan",(req,res)=>{try{return res.json(erstelleArbeitsplan(req.body||{}));}catch(err){return res.status(400).json({error:err.message,code:err.code||"EINGABE_UNGUELTIG"});}});
  app.post("/api/erweiterung/handelsrisiko",(req,res)=>{try{return res.json(berechneHandelsrisiko(req.body||{}));}catch(err){return res.status(400).json({error:err.message});}});
  app.post("/api/erweiterung/werkstoff",(req,res)=>{try{return res.json(berechneWerkstoff(req.body||{}));}catch(err){return res.status(400).json({error:err.message});}});
  app.post("/api/erweiterung/quellenbewertung",(req,res)=>{try{return res.json(bewerteQuelle(req.body||{}));}catch(err){return res.status(400).json({error:err.message});}});
  app.post("/api/erweiterung/lagevergleich",(req,res)=>{try{return res.json(vergleicheLageSnapshots(req.body||{}));}catch(err){return res.status(400).json({error:err.message});}});
  app.get("/api/erweiterung/werkstoffkatalog",(req,res)=>res.json(holeWerkstoffkatalog()));
  app.post("/api/erweiterung/stueckliste",(req,res)=>{try{return res.json(erstelleStueckliste(req.body||{}));}catch(err){return res.status(400).json({error:err.message});}});
  app.post("/api/erweiterung/zeichnung",(req,res)=>{try{return res.json(erstelleZeichnungsdaten(req.body||{}));}catch(err){return res.status(400).json({error:err.message});}});
  app.post("/api/erweiterung/kollisionspruefung",(req,res)=>{try{return res.json(pruefeKollisionen(req.body||{}));}catch(err){return res.status(400).json({error:err.message});}});
  app.post("/api/erweiterung/bewegungspruefung",(req,res)=>{try{return res.json(pruefeBewegung(req.body||{}));}catch(err){return res.status(400).json({error:err.message});}});
}
