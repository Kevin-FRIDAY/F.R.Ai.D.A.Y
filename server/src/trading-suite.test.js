import test from "node:test";
import assert from "node:assert/strict";
import { normalizeQuote, evaluateRisk, createPaperPortfolio, evaluateAlert, backtestSma, compareAnalyses, createApprovalDraft } from "./trading-suite.js";

test("Kursnormalisierung markiert veraltete Daten und lehnt ungültige Werte ab",()=>{
  assert.equal(normalizeQuote({symbol:"btc-eur",price:10,timestamp:1000},1000+16*60_000).quote.stale,true);
  assert.equal(normalizeQuote({symbol:"btc-eur",price:10,timestamp:1000},100000).quote.stale,false);
  assert.equal(normalizeQuote({symbol:"BTC",price:-1}).ok,false);
});
test("Risikomanager blockiert zu große Positionen und Tagesverluste",()=>{
  assert.equal(evaluateRisk({equity:1000,cash:1000,proposedValue:300,maxPositionPct:20}).ok,false);
  assert.equal(evaluateRisk({equity:1000,cash:1000,proposedValue:100,dailyLoss:40,maxDailyLossPct:3}).ok,false);
  assert.equal(evaluateRisk({equity:1000,cash:1000,proposedValue:100}).ok,true);
});
test("Paper-Depot kauft, bewertet, verkauft und verhindert Leerverkauf",()=>{
  const p=createPaperPortfolio({startingCash:1000});
  assert.equal(p.trade({symbol:"ABC",side:"buy",quantity:2,price:100,fee:1}).ok,true);
  assert.equal(p.snapshot({ABC:110}).equity,1019);
  assert.equal(p.trade({symbol:"ABC",side:"sell",quantity:3,price:110}).ok,false);
  const sold=p.trade({symbol:"ABC",side:"sell",quantity:1,price:110,fee:1});
  assert.equal(sold.ok,true); assert.equal(sold.trade.realizedPnl,8.5);
});
test("Markt-Wache ignoriert alte Kurse und triggert Schwellen",()=>{
  assert.equal(evaluateAlert({id:"a",operator:"above",value:20},{symbol:"ABC",price:21,stale:true}).triggered,false);
  assert.equal(evaluateAlert({id:"a",operator:"above",value:20},{symbol:"ABC",price:21,stale:false,timestamp:1}).triggered,true);
});
test("SMA-Backtest liefert Kennzahlen und lehnt zu kurze Historie ab",()=>{
  const result=backtestSma(Array.from({length:80},(_,i)=>100+i));
  assert.equal(result.ok,true); assert.ok(Number.isFinite(result.returnPct));
  assert.equal(backtestSma([1,2,3]).ok,false);
});
test("KI-Vergleich fasst Adapter zusammen und isoliert Fehler",async()=>{
  const result=await compareAnalyses({asset:"DAX",providers:[
    {name:"Lokal",analyze:async()=>({stance:"bullish",confidence:.8,summary:"Trend positiv"})},
    {name:"Fehler",analyze:async()=>{throw Error("offline")}}
  ]});
  assert.equal(result.consensus,"bullish"); assert.equal(result.successfulProviders,1);
});
test("Auftragsentwurf ist nur Freigabevorlage und nie ausführbar",()=>{
  const r=createApprovalDraft({symbol:"BTC-EUR",side:"buy",quantity:0.1,limitPrice:50000});
  assert.equal(r.ok,true); assert.equal(r.draft.executionEnabled,false); assert.equal(r.draft.requiresExplicitConfirmation,true);
});
