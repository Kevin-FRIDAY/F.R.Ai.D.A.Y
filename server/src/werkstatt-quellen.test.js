import test from "node:test";
import assert from "node:assert/strict";
import { listeWerkstattQuellen, normalisiereWerkstattSuchtext, sucheWerkstattQuellen } from "./werkstatt-quellen.js";
test("Quellen sind eindeutig und lokale CAD-Werkzeuge sind enthalten",()=>{const q=listeWerkstattQuellen();const ids=q.map(x=>x.id);assert.equal(new Set(ids).size,ids.length);assert.ok(q.some(x=>x.id==="freecad"&&x.art==="Lokal"));assert.ok(q.some(x=>x.id==="sketchfab"&&x.suche));});
test("Suchtext wird begrenzt und von Steuerzeichen bereinigt",()=>{assert.equal(normalisiereWerkstattSuchtext("  Turbine\n  aus\tTitan  "),"Turbine aus Titan");assert.equal(normalisiereWerkstattSuchtext("x".repeat(200)).length,120);});
test("Nicht freigegebene Quellen können nicht als URL-Proxy missbraucht werden",async()=>{await assert.rejects(()=>sucheWerkstattQuellen("https://example.com","test"),/unterstützt derzeit keine direkte Live-Suche/);});
test("Leere Suchanfragen lösen keine externe API-Anfrage aus",async()=>{const r=await sucheWerkstattQuellen("sketchfab","   ");assert.equal(r.ok,false);assert.match(r.error,/Suchbegriff/);});
