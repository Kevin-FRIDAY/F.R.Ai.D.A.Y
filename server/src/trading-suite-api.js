// FRIDAY Traden Command Center – geschützte API und lokale Persistenz.
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR, envWert } from "./config.js";
import { createPaperPortfolio, evaluateRisk, backtestSma, evaluateAlert, compareAnalyses } from "./trading-suite.js";
import * as ollama from "./ollama.js";
import * as marktplus from "./marktplus.js";

// v3.9.0: Ollama-Adresse kommt aus Fridays Ollama-Einstellungen (lokal oder Cloud, Fenster Verbindungen/Gehirn).
// FRIDAY_OLLAMA_URL in .env überschreibt das nur, wenn ausdrücklich gesetzt.
function ollamaZiel() {
  const eigen = String(envWert("FRIDAY_OLLAMA_URL", "") || "").trim();
  if (eigen) return { base: eigen.replace(/\/+$/, ""), headers: { "Content-Type": "application/json" } };
  const e = ollama.einstellungen();
  return { base: String(e.url || "http://127.0.0.1:11434").replace(/\/+$/, ""), headers: ollama.kopf() };
}

// v3.9.0: Live-Kurse aus dem Markt-Radar (Yahoo/Binance/EZB mit Zwischenspeicher).
export async function liveKurs(symbol, zeitraum = "1J") {
  const d = await marktplus.verlauf(String(symbol || "").trim().toUpperCase(), zeitraum);
  if (!d?.ok) return { ok: false, error: d?.error || "Keine Kurse gefunden." };
  return { ok: true, symbol: d.symbol, name: d.name, quelle: d.quelle, waehrung: d.waehrung,
    price: d.jetzt, changePct: d.veraenderung, timestamp: d.zeit || Date.now(), veraltet: Boolean(d.veraltet),
    closes: d.punkte.map((p) => p[4]).filter((x) => Number.isFinite(x) && x > 0) };
}

const FILE = path.join(DATA_DIR, "trading-suite.json");
const DEFAULTS = { startingCash: 10000, currency: "EUR", limits: { maxPositionPct: 20, maxExposurePct: 80, maxDailyLossPct: 3, maxOpenPositions: 7 } };
let state = { trades: [], rules: [], settings: DEFAULTS, alerts: [] };
let loaded = false;
function load() {
  if (loaded) return;
  loaded = true;
  try {
    const saved = JSON.parse(fs.readFileSync(FILE, "utf8"));
    if (Array.isArray(saved.trades)) state.trades = saved.trades;
    if (Array.isArray(saved.rules)) state.rules = saved.rules;
    if (Array.isArray(saved.alerts)) state.alerts = saved.alerts;
    if (saved.settings && typeof saved.settings === "object") state.settings = {
      ...DEFAULTS, ...saved.settings, limits: { ...DEFAULTS.limits, ...(saved.settings.limits || {}) }
    };
  } catch { /* Erststart */ }
}
function persist() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(state), { mode: 0o600 });
  fs.renameSync(tmp, FILE);
}
function portfolio() {
  const p = createPaperPortfolio({ startingCash: state.settings.startingCash, currency: state.settings.currency });
  for (const trade of state.trades) {
    const result = p.trade(trade);
    if (!result.ok) throw new Error("Gespeicherte Paper-Transaktion ist inkonsistent.");
  }
  return p;
}
const finite = n => Number.isFinite(Number(n));
const sendError = (res, error, status=400) => res.status(status).json({ ok:false, error });

export function tradingSuiteRouten(app) {

  app.get("/api/trading-suite/ki/models", async (_req,res) => {
    const { base, headers }=ollamaZiel();
    try {
      const response=await fetch(base+"/api/tags",{headers,signal:AbortSignal.timeout(8000)});
      if(!response.ok) return res.status(502).json({ok:false,error:"Ollama antwortet nicht mit einer Modellliste."});
      const data=await response.json();
      res.json({ok:true,provider:"Ollama (konfigurierter Endpunkt)",models:(data.models||[]).map(x=>String(x.name||"")).filter(Boolean)});
    } catch { res.status(503).json({ok:false,error:"Ollama nicht erreichbar. Bitte die Ollama-App starten bzw. Ollama in Fridays Einstellungen einrichten."}); }
  });
  app.post("/api/trading-suite/ki/analyze", async (req,res) => {
    const b=req.body||{}, asset=String(b.asset||"").trim().slice(0,40);
    const models=Array.isArray(b.models)?[...new Set(b.models.map(x=>String(x).trim()).filter(Boolean))].slice(0,4):[];
    const marketData=Array.isArray(b.marketData)?b.marketData.slice(-100):[];
    if(!asset||!models.length) return sendError(res,"Bitte Markt und mindestens ein Ollama-Modell auswählen.");
    if(marketData.some(x=>!x||!finite(x.close)||Number(x.close)<=0)) return sendError(res,"Die Kursreihe enthält ungültige Werte.");
    const { base, headers }=ollamaZiel();
    const providers=models.map(model=>({name:model,analyze:async({asset,marketData})=>{
      const response=await fetch(base+"/api/chat",{
        method:"POST",headers,
        body:JSON.stringify({model,stream:false,format:"json",options:{temperature:0.2},messages:[
          {role:"system",content:"Du bist ein nüchterner Marktanalyse-Assistent. Keine Anlageberatung und keine Kauf-/Verkaufsempfehlung. Bewerte nur die gelieferten Daten, nenne Unsicherheiten und erfinde keine Fakten. Antworte als JSON mit stance (bullish, bearish oder neutral), confidence (0 bis 1), summary (kurz) und risks (Liste)."},
          {role:"user",content:JSON.stringify({asset,marketData})}
        ]}),signal:AbortSignal.timeout(25000)
      });
      if(!response.ok) throw new Error("Ollama-Fehler "+response.status);
      const data=await response.json();
      let parsed; try { parsed=JSON.parse(data.message?.content||"{}"); } catch { throw new Error("Modell lieferte kein gültiges JSON."); }
      return parsed;
    }}));
    const result=await compareAnalyses({asset,marketData,providers,timeoutMs:27000});
    res.json(result);
  });

  app.get("/api/trading-suite/kurs", async (req,res) => {
    const symbol=String(req.query.symbol||"").trim().toUpperCase();
    if(!/^[A-Z0-9.^=_-]{1,24}$/.test(symbol)) return sendError(res,"Ungültiges Kürzel.");
    try { const k=await liveKurs(symbol,String(req.query.zeitraum||"1J")); res.status(k.ok?200:404).json(k); }
    catch(e) { sendError(res,"Kurs gerade nicht abrufbar.",502); }
  });

  app.get("/api/trading-suite/status", (_req,res) => {
    load();
    const p = portfolio().snapshot();
    res.json({ ok:true, currency:state.settings.currency, settings:state.settings, portfolio:p,
      rules:state.rules, alerts:state.alerts.slice(-100).reverse(), execution:"paper-only" });
  });
  app.post("/api/trading-suite/settings", (req,res) => {
    load();
    const b=req.body||{}, s={...state.settings};
    if (b.startingCash !== undefined) {
      if (!finite(b.startingCash) || Number(b.startingCash)<=0 || Number(b.startingCash)>1e9 || state.trades.length) return sendError(res,"Startkapital kann nur vor dem ersten Paper-Trade geändert werden.");
      s.startingCash=Number(b.startingCash);
    }
    if (b.limits !== undefined) {
      const l=b.limits||{}, next={...s.limits};
      for (const key of ["maxPositionPct","maxExposurePct","maxDailyLossPct"]) if (l[key]!==undefined) {
        if (!finite(l[key]) || Number(l[key])<=0 || Number(l[key])>100) return sendError(res,"Risikogrenze muss zwischen 0 und 100 Prozent liegen.");
        next[key]=Number(l[key]);
      }
      if (l.maxOpenPositions!==undefined) {
        if (!Number.isInteger(l.maxOpenPositions) || l.maxOpenPositions<1 || l.maxOpenPositions>100) return sendError(res,"Ungültige Positionsanzahl.");
        next.maxOpenPositions=l.maxOpenPositions;
      }
      s.limits=next;
    }
    state.settings=s; persist(); res.json({ok:true,settings:s});
  });
  app.post("/api/trading-suite/paper/trade", (req,res) => {
    load();
    const b=req.body||{}, p=portfolio(), snap=p.snapshot();
    const symbol=String(b.symbol||"").trim().toUpperCase(), side=String(b.side||"");
    const quantity=Number(b.quantity), price=Number(b.price), fee=Number(b.fee||0);
    if (!/^[A-Z0-9.^=_-]{1,24}$/.test(symbol) || !["buy","sell"].includes(side) ||
        !finite(quantity)||quantity<=0||!finite(price)||price<=0||!finite(fee)||fee<0) return sendError(res,"Bitte Symbol, Richtung, Menge, Kurs und Gebühr korrekt eingeben.");
    if (side==="buy") {
      const exposure=snap.positions.reduce((sum,x)=>sum+x.quantity*x.averagePrice,0);
      const today=new Date().toISOString().slice(0,10);
      const realizedToday=p.snapshot().trades.filter(x=>String(x.at||"").slice(0,10)===today).reduce((sum,x)=>sum+Number(x.realizedPnl||0),0);
      const dailyLoss=Math.max(0,-realizedToday);
      const risk=evaluateRisk({equity:snap.equity,cash:snap.cash,exposure,proposedValue:quantity*price+fee,
        dailyLoss,openPositions:snap.positions.length,...state.settings.limits});
      if (!risk.ok) return res.status(409).json({ok:false,error:"Paper-Order durch Risikomanager blockiert.",reasons:risk.reasons,risk});
    }
    const trade={symbol,side,quantity,price,fee,at:new Date().toISOString()};
    const result=p.trade(trade);
    if (!result.ok) return sendError(res,result.error,409);
    state.trades.push(trade); persist();
    res.json({ok:true,trade:result.trade,portfolio:result.snapshot});
  });
  app.post("/api/trading-suite/paper/reset", (req,res) => {
    load();
    if (req.body?.confirm !== "PAPER-RESET") return sendError(res,"Zum Zurücksetzen muss PAPER-RESET bestätigt werden.");
    state.trades=[]; state.alerts=[]; persist();
    res.json({ok:true,portfolio:portfolio().snapshot()});
  });
  app.post("/api/trading-suite/backtest", (req,res) => {
    const b=req.body||{};
    const result=backtestSma(b.closes,{fast:Number(b.fast||10),slow:Number(b.slow||30),feePct:Number(b.feePct??0.1)});
    res.status(result.ok?200:400).json(result);
  });
  app.post("/api/trading-suite/risk/check", (req,res) => {
    load();
    const b=req.body||{}, snap=portfolio().snapshot();
    const exposure=snap.positions.reduce((sum,x)=>sum+x.quantity*x.averagePrice,0);
    const result=evaluateRisk({equity:snap.equity,cash:snap.cash,exposure,proposedValue:Number(b.proposedValue),
      dailyLoss:Number(b.dailyLoss||0),openPositions:snap.positions.length,...state.settings.limits});
    res.status(result.ok?200:409).json(result);
  });
  app.post("/api/trading-suite/rules", (req,res) => {
    load();
    const b=req.body||{}, symbol=String(b.symbol||"").trim().toUpperCase(), operator=String(b.operator||"");
    const value=Number(b.value);
    if (!/^[A-Z0-9.^=_-]{1,24}$/.test(symbol)||!["above","below","changePctAbove"].includes(operator)||!finite(value)||value<=0) return sendError(res,"Ungültige Markt-Wache-Regel.");
    const rule={id:cryptoId(),symbol,operator,value,enabled:true,createdAt:new Date().toISOString()};
    state.rules.push(rule); persist(); res.json({ok:true,rule,rules:state.rules});
  });
  app.delete("/api/trading-suite/rules/:id", (req,res) => {
    load(); state.rules=state.rules.filter(x=>x.id!==req.params.id); persist(); res.json({ok:true,rules:state.rules});
  });
  app.post("/api/trading-suite/rules/check", async (req,res) => {
    load();
    const b=req.body||{}, symbol=String(b.symbol||"").trim().toUpperCase();
    let price=Number(b.price), changePct=b.changePct, stale=b.stale===true, live=null;
    // v3.9.0: ohne eingetippten Kurs holt Friday den Live-Kurs aus dem Markt-Radar.
    if (symbol && (b.price===undefined||b.price===null||b.price===""||!finite(price)||price<=0)) {
      if(!/^[A-Z0-9.^=_-]{1,24}$/.test(symbol)) return sendError(res,"Ungültiges Kürzel.");
      try { live=await liveKurs(symbol,"1T"); } catch { live=null; }
      if(!live?.ok) return sendError(res,live?.error||"Live-Kurs nicht abrufbar. Bitte Kurs von Hand eintragen.",502);
      price=live.price; changePct=live.changePct; stale=live.veraltet;
    }
    if (!symbol||!finite(price)||price<=0) return sendError(res,"Ungültiger Kurs.");
    const quote={symbol,price,changePct:finite(Number(changePct))?Number(changePct):null,timestamp:Date.now(),stale};
    const fired=state.rules.filter(x=>x.enabled&&x.symbol===symbol).map(rule=>({rule,...evaluateAlert(rule,quote)})).filter(x=>x.triggered);
    for(const item of fired) state.alerts.push({id:cryptoId(),ruleId:item.rule.id,symbol,price,operator:item.rule.operator,value:item.rule.value,at:new Date().toISOString()});
    state.alerts=state.alerts.slice(-500); if(fired.length) persist();
    res.json({ok:true,fired,price,live:Boolean(live),stale,alerts:state.alerts.slice(-100).reverse()});
  });
}
function cryptoId() {
  return `rule-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,10)}`;
}
