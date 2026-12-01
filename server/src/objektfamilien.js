// Lokale, parametrische Konzeptmodelle weiterer Objektfamilien.
// Maße in Metern; bewusst als sichtbare Baugruppenmodelle, nicht als Fertigungsfreigabe.
const r3 = (n) => Math.round(n * 1000) / 1000;
const part = (name, form, pos, farbe, extra = {}) => ({ name, form, pos: pos.map(r3), farbe, ...extra });
const box = (name, pos, groesse, farbe = "grau", extra = {}) => part(name, "box", pos, farbe, { groesse: groesse.map(r3), ...extra });
const cyl = (name, pos, radius, hoehe, farbe = "chrom", achse = "y") => part(name, "zylinder", pos, farbe, { radius:r3(radius), hoehe:r3(hoehe), achse });
const pipe = (name, punkte, dicke, farbe = "chrom") => part(name, "rohr", [0,0,0], farbe, { punkte:punkte.map(p=>p.map(r3)), dicke:r3(dicke) });
const poly = (name, punkte2d, pos, dicke, farbe) => part(name, "flaeche", pos, farbe, { punkte2d, dicke:r3(dicke) });
const bolt = (name, pos, n) => Array.from({length:n},(_,i)=>{const a=i*2*Math.PI/n;return cyl(`${name} ${i+1}`,[pos[0],pos[1]+Math.cos(a)*pos[3],pos[2]+Math.sin(a)*pos[3]],.012,.025,"chrom","y");});
function read(text, re, fallback, min, max) { const m=text.toLowerCase().match(re); const raw=m?(m[1]||m[2]):null; const n=raw?Number(raw.replace(",",".")):fallback; return Math.max(min,Math.min(max,Number.isFinite(n)?n:fallback)); }
function result(titel,typ,teile,kennzahlen,hinweis) {
 const schritte=[{status:"Grundkörper",sagen:"Zuerst entsteht die tragende Grundform mit den vorgegebenen Abmessungen.",teile:teile.filter(p=>/Grund|Rahmen|Holm|Gehäuse|Träger|Schale/.test(p.name))},{status:"Baugruppen",sagen:"Jetzt ergänze ich die funktionalen Baugruppen und ihre sichtbaren Verbindungen.",teile:teile.filter(p=>!/Grund|Rahmen|Holm|Gehäuse|Träger|Schale/.test(p.name))}].filter(s=>s.teile.length);
 return {titel,einleitung:`Ich erstelle ein parametrisches ${typ}-Konzeptmodell mit einzeln benannten Bauteilen.`,steckbrief:{typ,baujahr:"–",preis:"–",kurz:"Lokales parametrisches Konzeptmodell; keine geprüfte Fertigungskonstruktion."},kennzahlen:[...kennzahlen,{label:"Einzelteile",wert:String(teile.length)}],schritte,fazit:`Das Modell enthält ${teile.length} einzeln benannte Bauteile. ${hinweis}`,konstruktion:{typ:"objektfamilie",einzelteile:teile.length,einheiten:"m"}};
}
function wing(t) {
 const span=read(t,/(?:spannweite|breite)\s*(?:von\s*)?(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*m?\s*(?:spannweite|breite)/,18,2,80), chord=read(t,/(?:flügeltiefe|fluegeltiefe|tiefe)\s*(?:von\s*)?(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*m?\s*(?:flügeltiefe|fluegeltiefe)/,3.2,.5,12), half=span/2;
 const p=[[-chord*.45,0],[chord*.55,0],[chord*.2,half*.12],[-chord*.3,half*.12]];
 const parts=[box("Tragflächen-Mittelholm",[0,.0,0],[chord*.9,.18,.35],"chrom"),poly("Linke Tragflächenschale",p,[0,0,-half*.5],.12,"grau"),poly("Rechte Tragflächenschale",p,[0,0,half*.5],.12,"grau")];
 for(const side of [-1,1]) {
  for(let i=0;i<8;i++){const z=side*(.35+i*(half-.7)/7);parts.push(box(`Tragflächenrippe ${side<0?"L":"R"} ${i+1}`,[0,.01,z],[chord*.75,.1,.035],"chrom"));}
  parts.push(box(`Flügelholm ${side<0?"links":"rechts"}`,[0,-.08,side*half*.48],[chord*.8,.16,half*.92],"chrom"));
  parts.push(box(`Querruder ${side<0?"links":"rechts"}`,[chord*.36,-.01,side*half*.68],[chord*.18,.06,half*.45],"orange"));
 }
 return result("Tragfläche – parametrisches Konzeptmodell","Luftfahrt · Tragfläche",parts,[{label:"Spannweite",wert:`${r3(span)} m`},{label:"Flügeltiefe (Referenz)",wert:`${r3(chord)} m`}],"Profil, Holme, Rippen und Ruder sind schematisch; Aerodynamik und Strukturfestigkeit sind nicht nachgewiesen.");
}
function solar(t) {
 const w=read(t,/breite\s*(?:von\s*)?(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*m?\s*breite/,1.15,.4,3), h=read(t,/(?:höhe|hoehe|länge|laenge)\s*(?:von\s*)?(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*m?\s*(?:höhe|hoehe|länge|laenge)/,1.75,.6,4), cols=6, rows=10, parts=[box("Modulrahmen",[0,0,0],[w,.045,h],"chrom"),box("Rückseitenplatte",[0,-.025,0],[w-.04,.025,h-.04],"schwarz")];
 for(let y=0;y<rows;y++) for(let x=0;x<cols;x++) parts.push(box(`Solarzelle R${y+1} C${x+1}`,[-w/2+(x+.5)*(w/cols),.03,-h/2+(y+.5)*(h/rows)],[w/cols-.008,.012,h/rows-.008],"blau"));
 for(const x of [-1,1]) parts.push(box(`Montageschiene ${x<0?"links":"rechts"}`,[x*(w/2+.08),-.12,0],[.06,.16,h*.92],"chrom"));
 for(let i=0;i<4;i++) parts.push(cyl(`Rahmenschraube ${i+1}`,[i%2?w/2:-w/2,.055,i<2?h/2:-h/2],.012,.03,"chrom"));
 return result("Photovoltaikmodul – parametrisches Konzeptmodell","Energietechnik · Solarmodul",parts,[{label:"Breite",wert:`${r3(w)} m`},{label:"Höhe",wert:`${r3(h)} m`},{label:"Zellen",wert:String(rows*cols)}],"Elektrische Verschaltung, Zellkennwerte und Tragwerksbefestigung sind nicht ausgelegt.");
}
function roof(t) {
 const width=read(t,/(?:breite)\s*(?:von\s*)?(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*m?\s*breite/,10,3,40);
 const length=read(t,/(?:länge|laenge)\s*(?:von\s*)?(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*m?\s*(?:länge|laenge)/,12,3,60);
 const height=read(t,/(?:firsthöhe|firsthoehe|höhe|hoehe)\s*(?:von\s*)?(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*m?\s*(?:firsthöhe|firsthoehe|höhe|hoehe)/,2.4,.5,12);
 const half=width/2, slope=Math.atan2(height,half), side=Math.hypot(half,height), parts=[
  box("Firstbalken",[0,height,0],[.18,.22,length],"chrom"),
  box("Dachfläche links",[0,height/2,-half/2],[length,.12,side],"grau",{drehung:[slope*180/Math.PI,0,0]}),
  box("Dachfläche rechts",[0,height/2,half/2],[length,.12,side],"grau",{drehung:[-slope*180/Math.PI,0,0]})
 ];
 for(const z of [-half*.8,-half*.4,0,half*.4,half*.8]) parts.push(box(`Dachsparren ${parts.length-2}`,[0,height/2,z],[.12,height*.95,.14],"braun"));
 for(let i=0;i<8;i++) {const x=-length/2+(i+.5)*length/8;parts.push(box(`Dachlatte ${i+1} links`,[x,height*.55,-half*.5],[.08,.08,side*.95],"braun"),box(`Dachlatte ${i+1} rechts`,[x,height*.55,half*.5],[.08,.08,side*.95],"braun"));}
 for(let i=0;i<12;i++) parts.push(cyl(`Dachbefestigung ${i+1}`,[-length/2+(i%6)*length/5,height*.75,(i<6?-1:1)*half*.65],.012,.035,"chrom"));
 return result("Satteldach – parametrisches Konzeptmodell","Architektur · Dachkonstruktion",parts,[{label:"Breite",wert:`${r3(width)} m`},{label:"Länge",wert:`${r3(length)} m`},{label:"Firsthöhe",wert:`${r3(height)} m`},{label:"Dachneigung",wert:`${r3(slope*180/Math.PI)}°`}],"Querschnitte, Schnee-/Windlasten, Entwässerung und Anschlussdetails sind nicht statisch bemessen.");
}
function screwdriver(t) {
 const L=read(t,/(?:länge|laenge)\s*(?:von\s*)?(\d+(?:[.,]\d+)?)/,.28,.15,.6), parts=[];
 parts.push(box("Akkugehäuse",[0,.05,0],[.09,.12,.07],"schwarz"),box("Motor-Gehäuse",[0,.13,.0],[.075,.12,.075],"orange"),cyl("Getriebegehäuse",[0,.13,.055],.035,.09,"chrom","z"),cyl("Spannfutter",[0,.13,.115],.018,.055,"chrom","z"),cyl("Bitaufnahme",[0,.13,.155],.006,.04,"schwarz","z"),box("Handgriff",[0,-.055,-.015],[.075,.19,.065],"schwarz"),box("Akku-Pack",[0,-.16,-.015],[.09,.055,.075],"gruen"),box("Abzug",[.05,.02,.025],[.018,.045,.02],"orange"));
 for(let i=0;i<6;i++) parts.push(box(`Gehäuseschraube ${i+1}`,[-.047,.12-i*.035,.039],[.008,.008,.008],"chrom"));
 for(let i=0;i<3;i++) parts.push(box(`Lüftungsschlitz ${i+1}`,[.039,.17-i*.025,.001],[.003,.012,.045],"chrom"));
 return result("Akku-Bohrschrauber – Konzeptmodell","Elektrowerkzeug · Akkuschrauber",parts,[{label:"Gesamtlänge (Zielmaß)",wert:`${r3(L)} m`},{label:"Gehäuseschrauben",wert:"6"},{label:"Baugruppen",wert:"Motor, Getriebe, Futter, Griff, Akku"}],"Motorleistung, Getriebeübersetzung, Akkuschutz und Drehmoment sind nicht spezifiziert oder geprüft.");
}
export function planObjektfamilie(wunsch) {
 const t=String(wunsch||"").toLowerCase();
 // Ganze Wörter statt Wortteile: "nachgedacht", "Dachau" oder "Klavierflügel" sind keine Bauaufträge.
 if(/(?<![a-zäöüß])(tragfläche|tragflaeche|flugzeugflügel|flugzeugfluegel|flügel|fluegel)(?![a-zäöüß])/.test(t)) return wing(t);
 if(/(?<![a-zäöüß])(solarpanel|solarmodul|photovoltaikmodul|photovoltaik|pv-modul)(?![a-zäöüß])/.test(t)) return solar(t);
 if(/(?<![a-zäöüß])(satteldach|dachkonstruktion|dach|dachstuhl)(?![a-zäöüß])/.test(t)) return roof(t);
 if(/(?<![a-zäöüß])(akkuschrauber|bohrschrauber|akku-schrauber)(?![a-zäöüß])/.test(t)) return screwdriver(t);
 return null;
}
