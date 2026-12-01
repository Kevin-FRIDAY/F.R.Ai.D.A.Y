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
 const span=read(t,/(?:spannweite|breite)\\s*(?:von\\s*)?(\\d+(?:[.,]\\d+)?)|(\\d+(?:[.,]\\d+)?)\\s*m?\\s*(?:spannweite|breite)/,18,2,80), chord=read(t,/(?:flügeltiefe|fluegeltiefe|tiefe)\\s*(?:von\\s*)?(\\d+(?:[.,]\\d+)?)|(\\d+(?:[.,]\\d+)?)\\s*m?\\s*(?:flügeltiefe|fluegeltiefe)/,3.2,.5,12), half=span/2;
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
 const w=read(t,/breite\\s*(?:von\\s*)?(\\d+(?:[.,]\\d+)?)|(\\d+(?:[.,]\\d+)?)\\s*m?\\s*breite/,1.15,.4,3), h=read(t,/(?:höhe|hoehe|länge|laenge)\\s*(?:von\\s*)?(\\d+(?:[.,]\\d+)?)|(\\d+(?:[.,]\\d+)?)\\s*m?\\s*(?:höhe|hoehe|länge|laenge)/,1.75,.6,4), cols=6, rows=10, parts=[box("Modulrahmen",[0,0,0],[w,.045,h],"chrom"),box("Rückseitenplatte",[0,-.025,0],[w-.04,.025,h-.04],"schwarz")];
 for(let y=0;y<rows;y++) for(let x=0;x<cols;x++) parts.push(box(`Solarzelle R${y+1} C${x+1}`,[-w/2+(x+.5)*(w/cols),.03,-h/2+(y+.5)*(h/rows)],[w/cols-.008,.012,h/rows-.008],"blau"));
 for(const x of [-1,1]) parts.push(box(`Montageschiene ${x<0?"links":"rechts"}`,[x*(w/2+.08),-.12,0],[.06,.16,h*.92],"chrom"));
 for(let i=0;i<4;i++) parts.push(cyl(`Rahmenschraube ${i+1}`,[i%2?w/2:-w/2,.055,i<2?h/2:-h/2],.012,.03,"chrom"));
 return result("Photovoltaikmodul – parametrisches Konzeptmodell","Energietechnik · Solarmodul",parts,[{label:"Breite",wert:`${r3(w)} m`},{label:"Höhe",wert:`${r3(h)} m`},{label:"Zellen",wert:String(rows*cols)}],"Elektrische Verschaltung, Zellkennwerte und Tragwerksbefestigung sind nicht ausgelegt.");
}
function screwdriver(t) {
 const L=read(t,/(?:länge|laenge)\\s*(?:von\\s*)?(\\d+(?:[.,]\\d+)?)/,.28,.15,.6), parts=[];
 parts.push(box("Akkugehäuse",[0,.05,0],[.09,.12,.07],"schwarz"),box("Motor-Gehäuse",[0,.13,.0],[.075,.12,.075],"orange"),cyl("Getriebegehäuse",[0,.13,.055],.035,.09,"chrom","z"),cyl("Spannfutter",[0,.13,.115],.018,.055,"chrom","z"),cyl("Bitaufnahme",[0,.13,.155],.006,.04,"schwarz","z"),box("Handgriff",[0,-.055,-.015],[.075,.19,.065],"schwarz"),box("Akku-Pack",[0,-.16,-.015],[.09,.055,.075],"gruen"),box("Abzug",[.05,.02,.025],[.018,.045,.02],"orange"));
 for(let i=0;i<6;i++) parts.push(box(`Gehäuseschraube ${i+1}`,[-.047,.12-i*.035,.039],[.008,.008,.008],"chrom"));
 for(let i=0;i<3;i++) parts.push(box(`Lüftungsschlitz ${i+1}`,[.039,.17-i*.025,.001],[.003,.012,.045],"chrom"));
 return result("Akku-Bohrschrauber – Konzeptmodell","Elektrowerkzeug · Akkuschrauber",parts,[{label:"Gesamtlänge (Zielmaß)",wert:`${r3(L)} m`},{label:"Gehäuseschrauben",wert:"6"},{label:"Baugruppen",wert:"Motor, Getriebe, Futter, Griff, Akku"}],"Motorleistung, Getriebeübersetzung, Akkuschutz und Drehmoment sind nicht spezifiziert oder geprüft.");
}
export function planObjektfamilie(wunsch) {
 const t=String(wunsch||"").toLowerCase();
 if(/(tragfläche|tragflaeche|flugzeugflügel|flugzeugfluegel|flügel|fluegel)/.test(t)) return wing(t);
 if(/(solarpanel|solarmodul|photovoltaik|pv-modul)/.test(t)) return solar(t);
 if(/(akkuschrauber|bohrschrauber|akku-schrauber)/.test(t)) return screwdriver(t);
 return null;
}
