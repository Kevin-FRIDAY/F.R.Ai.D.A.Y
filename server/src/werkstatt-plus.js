// FRIDAY 3D-Werkstatt Plus: parametriche Vorplanung, Stücklisten und einfache Geometriechecks.
const number = v => typeof v === "number" && Number.isFinite(v);
function positive(label,v){if(!number(v)||v<=0)throw new Error(label+" muss positiv sein.");}
export const WERKSTOFFKATALOG = Object.freeze([
{id:"stahl_s235",name:"Baustahl S235",gruppe:"Stahl",dichte:7850,preisProKg:1.8},
{id:"edelstahl_304",name:"Edelstahl 1.4301",gruppe:"Edelstahl",dichte:8000,preisProKg:5.5},
{id:"aluminium_6061",name:"Aluminium 6061",gruppe:"Aluminium",dichte:2700,preisProKg:6.5},
{id:"titan_64",name:"Titan Grade 5",gruppe:"Titan",dichte:4430,preisProKg:35},
{id:"kupfer",name:"Kupfer",gruppe:"NE-Metall",dichte:8960,preisProKg:9},
{id:"messing",name:"Messing",gruppe:"NE-Metall",dichte:8500,preisProKg:7},
{id:"pla",name:"PLA",gruppe:"Kunststoff",dichte:1240,preisProKg:22},
{id:"petg",name:"PETG",gruppe:"Kunststoff",dichte:1270,preisProKg:25},
{id:"abs",name:"ABS",gruppe:"Kunststoff",dichte:1040,preisProKg:20},
{id:"carbon_laminate",name:"CFK-Laminat",gruppe:"Verbundwerkstoff",dichte:1600,preisProKg:45}
]);
export function holeWerkstoffkatalog(){return {einheit:{dichte:"kg/m³",preis:"EUR/kg"},werkstoffe:WERKSTOFFKATALOG.map(x=>({...x})),hinweis:"Unverbindliche Richtwerte. Herstellerdatenblätter und Werkstoffzeugnisse sind maßgeblich."};}
export function erstelleStueckliste({baugruppe="Neue Baugruppe",teile=[]}={}){
if(typeof baugruppe!=="string"||!baugruppe.trim()||baugruppe.length>120)throw new Error("Baugruppenname fehlt oder ist zu lang.");
if(!Array.isArray(teile)||teile.length<1||teile.length>200)throw new Error("Stückliste benötigt 1 bis 200 Positionen.");
const rows=teile.map((p,i)=>{
if(!p||typeof p!=="object")throw new Error("Position "+(i+1)+" ist ungültig.");
const name=String(p.name||"").trim().slice(0,120),werkstoff=WERKSTOFFKATALOG.find(x=>x.id===p.werkstoff);
if(!name)throw new Error("Name für Position "+(i+1)+" fehlt.");
if(!Number.isInteger(p.anzahl)||p.anzahl<1||p.anzahl>100000)throw new Error("Anzahl für "+name+" muss 1 bis 100000 sein.");
if(!number(p.einzelmasseKg)||p.einzelmasseKg<0||p.einzelmasseKg>1000000)throw new Error("Einzelmasse für "+name+" ist ungültig.");
const preis=number(p.preisProKg)&&p.preisProKg>=0?p.preisProKg:(werkstoff?.preisProKg??0);
const einzelkosten=number(p.einzelkosten)&&p.einzelkosten>=0?p.einzelkosten:p.einzelmasseKg*preis;
return {position:i+1,id:String(p.id||"pos-"+(i+1)).slice(0,80),name,anzahl:p.anzahl,werkstoff:werkstoff?.name||"Nicht angegeben",einzelmasseKg:p.einzelmasseKg,gesamtmasseKg:p.einzelmasseKg*p.anzahl,einzelkosten,gesamtkosten:einzelkosten*p.anzahl};
});
const materialMassenKg={};for(const p of rows)materialMassenKg[p.werkstoff]=(materialMassenKg[p.werkstoff]||0)+p.gesamtmasseKg;
return {baugruppe:baugruppe.trim(),positionen:rows.length,gesamtstueckzahl:rows.reduce((s,p)=>s+p.anzahl,0),gesamtmasseKg:rows.reduce((s,p)=>s+p.gesamtmasseKg,0),gesamtkosten:rows.reduce((s,p)=>s+p.gesamtkosten,0),materialMassenKg,teile:rows,hinweis:"Vorläufige Stückliste. Nicht eingetragene Verbindungsmittel, Kabel und Fertigungszugaben fehlen."};
}
export function erstelleZeichnungsdaten({name="Bauteil",laenge,breite,hoehe,einheit="mm",toleranz=null}={}){
positive("Länge",laenge);positive("Breite",breite);positive("Höhe",hoehe);
if([laenge,breite,hoehe].some(v=>v>100000))throw new Error("Abmessungen sind zu groß.");
if(!["mm","cm","m"].includes(einheit))throw new Error("Einheit muss mm, cm oder m sein.");
if(toleranz!==null&&(!number(toleranz)||toleranz<0||toleranz>100))throw new Error("Toleranz muss zwischen 0 und 100 liegen.");
return {name:String(name).trim().slice(0,120)||"Bauteil",einheit,projektionen:[{ansicht:"Vorderansicht",breite:laenge,hoehe},{ansicht:"Draufsicht",breite:laenge,hoehe:breite},{ansicht:"Seitenansicht",breite,hoehe}],bemaßung:{laenge,breite,hoehe,toleranz:toleranz===null?"nicht angegeben":"±"+toleranz+" "+einheit},hinweis:"Strukturierte Maß- und Ansichtsangaben, keine normgerechte Fertigungszeichnung und kein DXF/STEP-Export. Passungen, Bezugsflächen und Oberflächen müssen ergänzt werden."};
}
function box3d(o,label){
if(!o||typeof o!=="object"||typeof o.id!=="string"||!o.id.trim())throw new Error(label+": stabile ID fehlt.");
const min=o.min,max=o.max;
if(!min||!max||![min.x,min.y,min.z,max.x,max.y,max.z].every(number)||min.x>=max.x||min.y>=max.y||min.z>=max.z)throw new Error(label+" "+o.id+": min/max-Koordinaten ungültig.");
return {id:o.id,min:{x:min.x,y:min.y,z:min.z},max:{x:max.x,y:max.y,z:max.z}};
}
export function pruefeKollisionen({objekte=[]}={}){
if(!Array.isArray(objekte)||objekte.length>100)throw new Error("Maximal 100 Objekte erlaubt.");
const items=objekte.map((o,i)=>box3d(o,"Objekt "+(i+1))),kollisionen=[];
for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++){const a=items[i],b=items[j];if(a.min.x<b.max.x&&a.max.x>b.min.x&&a.min.y<b.max.y&&a.max.y>b.min.y&&a.min.z<b.max.z&&a.max.z>b.min.z)kollisionen.push({a:a.id,b:b.id,ueberlappung:{x:Math.min(a.max.x,b.max.x)-Math.max(a.min.x,b.min.x),y:Math.min(a.max.y,b.max.y)-Math.max(a.min.y,b.min.y),z:Math.min(a.max.z,b.max.z)-Math.max(a.min.z,b.min.z)}});}
return {objekte:items.length,kollisionen,anzahl:kollisionen.length,status:kollisionen.length?"Kollision erkannt":"Keine AABB-Kollision erkannt",hinweis:"Prüft achsenparallele Begrenzungsboxen, nicht exakte CAD-Geometrie. Treffer können Fehlalarme sein; Nichttreffer beweisen keine Kollisionsfreiheit."};
}
export function pruefeBewegung({objekt,start,end,groesse}={}){
if(!objekt||typeof objekt!=="string"||!objekt.trim())throw new Error("Objektname fehlt.");
for(const [n,p] of [["Start",start],["Ende",end]])if(!p||![p.x,p.y,p.z].every(number))throw new Error(n+": x/y/z müssen Zahlen sein.");
if(!groesse||![groesse.x,groesse.y,groesse.z].every(number)||Object.values(groesse).some(v=>v<=0))throw new Error("Größe x/y/z muss positiv sein.");
const min={x:Math.min(start.x,end.x)-groesse.x/2,y:Math.min(start.y,end.y)-groesse.y/2,z:Math.min(start.z,end.z)-groesse.z/2},max={x:Math.max(start.x,end.x)+groesse.x/2,y:Math.max(start.y,end.y)+groesse.y/2,z:Math.max(start.z,end.z)+groesse.z/2};
return {objekt:objekt.trim(),start,end,groesse,sweptAabb:{min,max},weglaenge:Math.hypot(end.x-start.x,end.y-start.y,end.z-start.z),hinweis:"Konservative Hüllbox entlang einer geraden Bewegung. Keine Prüfung von Gelenken, Rotationen, Beschleunigung oder Hindernissen."};
}
