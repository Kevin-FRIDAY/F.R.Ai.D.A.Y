(()=>{"use strict";
const roles=[
{id:1,name:"Systemarchitektur",tasks:["Anforderung zerlegen","Objektklasse, Systemgrenzen und Schnittstellen definieren"]},
{id:2,name:"Bau & Tragwerk",tasks:["Lastpfade und Randbedingungen erfassen","Tragwerks- und Gründungsnachweise als Prüfaufgaben spezifizieren"]},
{id:3,name:"Maschinenbau",tasks:["Mechanik, Kinematik und Baugruppen strukturieren","Toleranzen, Lagerung, Antriebe und Wartbarkeit erfassen"]},
{id:4,name:"Luft- & Raumfahrt",tasks:["Aerodynamik, Flugstruktur und Betriebsgrenzen prüfen","Bei nicht zutreffender Objektklasse begründet als nicht anwendbar kennzeichnen"]},
{id:5,name:"Schiff- & Unterwasserbau",tasks:["Hydrostatik, Druckkörper und Korrosion prüfen","Bei nicht zutreffender Objektklasse begründet als nicht anwendbar kennzeichnen"]},
{id:6,name:"Werkstoffe & Fertigung",tasks:["Werkstoffkennwerte mit Quelle, Zustand und Temperatur erfassen","Fertigungsverfahren, Fügeverbindungen und Rückverfolgbarkeit strukturieren"]},
{id:7,name:"CAD & Digital Twin",tasks:["Benannte Baugruppen und Feature-Historie vorbereiten","Einheiten, Geometrieprüfung und Austauschformate dokumentieren"]},
{id:8,name:"Simulation & Berechnung",tasks:["Domänenspezifische Solver und Randbedingungen auswählen","Verifikations-, Validierungs- und Benchmarkplan erstellen"]},
{id:9,name:"Sicherheit & Normen",tasks:["Gefährdungen, anwendbare Normen und offene Nachweise erfassen","Unabhängiges Stop-Gate setzen; keine automatische Freigabe"]},
{id:10,name:"Daten & Friday-Integration",tasks:["Quellen, Revisionen, Geodaten und Nutzerannahmen verknüpfen","Projektpaket, Export und Friday-Schnittstellen prüfen"]}
];
const meta={
1:{artifacts:["requirements-register.json","system-boundary.md","interface-matrix.csv"],criteria:["Jede Anforderung besitzt ID, Quelle oder Annahmenstatus","Unbekannte Pflichtdaten sind sichtbar und blockieren unzulässige Freigaben"],risk:"high"},
2:{artifacts:["load-case-register.json","structural-review.md","foundation-inputs.json"],criteria:["Lastfälle und Einheiten sind explizit","Ohne Baugrund-/Lastdaten wird kein Tragfähigkeitsnachweis behauptet"],risk:"critical"},
3:{artifacts:["mechanical-assembly.json","kinematics-assumptions.json","tolerance-plan.md"],criteria:["Jede Baugruppe hat stabile Teil-ID und Revision","Kinematik und Toleranzen sind als geprüft oder offen gekennzeichnet"],risk:"high"},
4:{artifacts:["aerospace-applicability.md","flight-load-case-register.json"],criteria:["Luftfahrtanforderungen werden nur bei passender Objektklasse aktiviert","Keine Flugtauglichkeit ohne zugelassene Nachweise behauptet"],risk:"critical"},
5:{artifacts:["naval-applicability.md","hydrostatic-case-register.json"],criteria:["Hydrostatik/Druckkörperprüfung wird domänengerecht aktiviert","Keine Tauch- oder Seetauglichkeit ohne Spezialnachweise behauptet"],risk:"critical"},
6:{artifacts:["material-register.csv","manufacturing-process-plan.md","traceability-register.json"],criteria:["Werkstoffdaten haben Quelle, Werkstoffzustand und Einheit","Fertigungsannahmen und Verbindungsmethoden sind nachvollziehbar"],risk:"high"},
7:{artifacts:["assembly-tree.json","cad-feature-history.json","drawing-index.json"],criteria:["Einheiten und Koordinatensystem sind eindeutig","Mesh, B-Rep und STEP werden nicht miteinander verwechselt"],risk:"high"},
8:{artifacts:["solver-selection.json","simulation-case-matrix.csv","verification-plan.md"],criteria:["Solver, Version, Randbedingungen und Konvergenz sind dokumentiert","Nicht ausgeführte Simulationen bleiben not_run"],risk:"critical"},
9:{artifacts:["hazard-register.json","standards-applicability.md","independent-review-gate.json"],criteria:["Gefährdungen und Schutzmaßnahmen sind nachvollziehbar","Gate bleibt review_required bis unabhängige qualifizierte Prüfung vorliegt"],risk:"critical"},
10:{artifacts:["source-register.json","revision-manifest.json","friday-project-package.json"],criteria:["Jede externe Quelle hat Lizenz, Stand und Herkunft","Exports sind reproduzierbar und enthalten Datenstatus"],risk:"medium"}
};
function tasksFor(r,input){if(input.objectClass!=="machine")return r.tasks;const map={
1:["Maschinenanforderungen, Betriebsarten und Einsatzgrenzen strukturieren","Baugruppen, Schnittstellen und fehlende Eingaben definieren"],
2:["Pressenkraftfluss von Stößel über Rahmen und Bett bis Anker als Nachweiskette strukturieren","Fundament, Verankerung und Aufstellfläche als offene Randbedingungen führen"],
3:["Zylinder, Kolbenstange, Stößel, Führung, Pressentisch, Werkzeuge und Hydraulikaggregat strukturieren","Hub, Takt, Kinematik, Wartungszugang und Kollisionsräume spezifizieren"],
4:["Luftfahrtprüfung für Metallpresse als nicht anwendbar kennzeichnen","Keine fachfremde Flugstrukturprüfung vortäuschen"],
5:["Schiffbauprüfung für Metallpresse als nicht anwendbar kennzeichnen","Hydraulikfluid-/Korrosionsschnittstellen an Maschinenbau zurückmelden"],
6:["Stahlgüten, Wärmebehandlung, Schweiß-/Schraubverbindungen und Datenblattquellen erfassen","Fertigungsverfahren, Prüfumfang und Rückverfolgbarkeit strukturieren"],
7:["Benannte CAD-Baugruppen und Komponenten-IDs für Pressenrahmen, Zylinder, Tisch, Stößel und Schutzsystem erstellen","Feature-Historie, Einheiten und Exportprüfung vorbereiten"],
8:["Hydraulik-, Rahmen-, Knick-, Ermüdungs-, Kontakt- und Dynamikprüfungen als getrennte Solverfälle definieren","Lastfälle, Randbedingungen, Netz-/Konvergenz- und Validierungsplan erstellen"],
9:["Quetsch-/Scherstellen, Lichtvorhang, Zweihandbedienung, Not-Halt und Wartungssicherung erfassen","Unabhängige Sicherheitsprüfung als zwingendes Freigabe-Gate setzen"],
10:["Maschinenparameter, Datenquellen, Revisionen und CAD-Exporte integrieren","Projektmanifest mit Status, Annahmen und offenen Prüfungen vorbereiten"]
};return map[r.id]||r.tasks;}
let lastPlan=[];
function create(input){lastPlan=roles.map(r=>{const m=meta[r.id];return{agentId:r.id,role:r.name,status:"prepared_not_executed",tasks:tasksFor(r,input),expectedArtifacts:m.artifacts,acceptanceCriteria:m.criteria,riskLevel:m.risk,requiresIndependentReview:true,project:{request:input.request||"",objectClass:input.objectClass||"other",structure:input.structure||"concept",detailMode:input.detailMode||"complete",designVariant:input.designVariant||"concept",dimensions:input.dimensions||{}},dependencies:r.id===1?[]:r.id===9?[1,2,3,4,5,6,7,8]:r.id===10?[1,7,8,9]:[1]};});
const root=document.querySelector("#agentCommand");if(root){root.querySelector("#agentPlanStatus").textContent="10 Fachpakete mit erwarteten Ergebnissen, Prüfkriterien und Abhängigkeiten erstellt. Status: vorbereitet, nicht ausgeführt – keine Agentenlaufzeit verbunden.";root.querySelectorAll(".agent-card").forEach(el=>{el.classList.add("is-assigned");const badge=el.querySelector("span");if(badge)badge.textContent="AUFTRAG VORBEREITET";});}return get();}
function get(){return JSON.parse(JSON.stringify(lastPlan));}
window.FridayAgentPlan={roles,meta,get,create};
})();