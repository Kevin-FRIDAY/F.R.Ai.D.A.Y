// FRIDAY Traden Command Center – sichere, provider-neutrale Kernlogik.
// Keine Netzwerkzugriffe und keine echten Orders. Live-Ausführung bleibt in Revolut-X-Modul gesperrt.
const finite = n => typeof n === "number" && Number.isFinite(n);
const money = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const idOf = x => String(x?.id || x?.symbol || "");

export function normalizeQuote(input, now = Date.now()) {
  const price = Number(input?.price ?? input?.last ?? input?.close);
  const at = Number(input?.timestamp ?? now);
  if (!input || !String(input.symbol || "").trim() || !finite(price) || price <= 0 || !finite(at) || at <= 0) {
    return { ok: false, error: "Kursdatensatz unvollständig oder ungültig." };
  }
  const ageMs = Math.max(0, now - at);
  return { ok: true, quote: {
    symbol: String(input.symbol).trim().toUpperCase(), price,
    currency: String(input.currency || "EUR").toUpperCase(),
    changePct: finite(Number(input.changePct)) ? Number(input.changePct) : null,
    volume: finite(Number(input.volume)) && Number(input.volume) >= 0 ? Number(input.volume) : null,
    timestamp: at, ageMs, stale: ageMs > 15 * 60_000,
    source: String(input.source || "unbekannt")
  }};
}

export function evaluateRisk({ equity, cash, exposure = 0, proposedValue, dailyLoss = 0,
  maxPositionPct = 20, maxExposurePct = 80, maxDailyLossPct = 3, openPositions = 0,
  maxOpenPositions = 7 } = {}) {
  const values = [equity, cash, exposure, proposedValue, dailyLoss, maxPositionPct, maxExposurePct, maxDailyLossPct, openPositions, maxOpenPositions];
  if (!values.every(v => finite(Number(v))) || equity <= 0 || cash < 0 || exposure < 0 || proposedValue <= 0 ||
      dailyLoss < 0 || maxPositionPct <= 0 || maxPositionPct > 100 || maxExposurePct <= 0 ||
      maxExposurePct > 100 || maxDailyLossPct <= 0 || maxDailyLossPct > 100) {
    return { ok: false, code: "INVALID_INPUT", reasons: ["Risikowerte sind ungültig."] };
  }
  const reasons = [];
  if (proposedValue > cash) reasons.push("Nicht genügend verfügbares Guthaben.");
  if (proposedValue > equity * maxPositionPct / 100) reasons.push("Positionslimit überschritten.");
  if (exposure + proposedValue > equity * maxExposurePct / 100) reasons.push("Maximale Gesamtinvestition überschritten.");
  if (dailyLoss >= equity * maxDailyLossPct / 100) reasons.push("Tagesverlustlimit erreicht – neue Positionen gesperrt.");
  if (openPositions >= maxOpenPositions) reasons.push("Maximale Anzahl offener Positionen erreicht.");
  return { ok: reasons.length === 0, code: reasons.length ? "RISK_BLOCK" : "OK", reasons,
    limits: { maxPositionValue: money(equity * maxPositionPct / 100), maxExposure: money(equity * maxExposurePct / 100), maxDailyLoss: money(equity * maxDailyLossPct / 100) } };
}

export function createPaperPortfolio({ startingCash = 10000, currency = "EUR" } = {}) {
  if (!finite(startingCash) || startingCash <= 0) throw new TypeError("Startkapital muss positiv sein.");
  let cash = money(startingCash);
  const positions = new Map(), trades = [];
  return {
    snapshot(prices = {}) {
      const rows = [...positions.values()].map(p => {
        const price = Number(prices[p.symbol] ?? p.averagePrice);
        return { ...p, price, marketValue: money(p.quantity * price), pnl: money((price - p.averagePrice) * p.quantity) };
      });
      const value = money(cash + rows.reduce((s,p)=>s+p.marketValue,0));
      return { currency, cash, positions: rows, equity: value, unrealizedPnl: money(rows.reduce((s,p)=>s+p.pnl,0)), realizedPnl: money(trades.reduce((s,t)=>s+(t.realizedPnl||0),0)), trades: trades.slice() };
    },
    trade({ symbol, side, quantity, price, fee = 0, at = new Date().toISOString() } = {}) {
      symbol = String(symbol || "").trim().toUpperCase();
      if (!symbol || !["buy","sell"].includes(side) || !finite(quantity) || quantity <= 0 || !finite(price) || price <= 0 || !finite(fee) || fee < 0) {
        return { ok:false, error:"Ungültige Paper-Order." };
      }
      const old = positions.get(symbol) || { symbol, quantity:0, averagePrice:0 };
      const gross = quantity * price;
      if (side === "buy") {
        const total = gross + fee;
        if (total > cash) return { ok:false, error:"Paper-Guthaben reicht nicht aus." };
        const nextQty = old.quantity + quantity;
        old.averagePrice = (old.quantity * old.averagePrice + total) / nextQty;
        old.quantity = nextQty; cash = money(cash - total); positions.set(symbol, old);
      } else {
        if (quantity > old.quantity) return { ok:false, error:"Verkaufsmenge übersteigt den Bestand." };
        const realizedPnl = money(gross - fee - quantity * old.averagePrice);
        cash = money(cash + gross - fee); old.quantity = Number((old.quantity - quantity).toFixed(12));
        if (old.quantity <= 1e-12) positions.delete(symbol); else positions.set(symbol, old);
        trades.push({ symbol, side, quantity, price, fee, realizedPnl, at });
        return { ok:true, trade:trades.at(-1), snapshot:this.snapshot() };
      }
      trades.push({ symbol, side, quantity, price, fee, realizedPnl:0, at });
      return { ok:true, trade:trades.at(-1), snapshot:this.snapshot() };
    },
    export() { return this.snapshot(); }
  };
}

export function evaluateAlert(rule, quote) {
  if (!rule || rule.enabled === false || !quote || quote.stale) return { triggered:false, reason:"Regel deaktiviert oder Kurs veraltet." };
  const price = Number(quote.price), target = Number(rule.value);
  if (!finite(price) || !finite(target)) return { triggered:false, reason:"Ungültige Kurs- oder Schwelle." };
  const triggered = rule.operator === "above" ? price >= target : rule.operator === "below" ? price <= target :
    rule.operator === "changePctAbove" ? finite(Number(quote.changePct)) && Number(quote.changePct) >= target : false;
  return { triggered, ruleId:idOf(rule), symbol:quote.symbol, price, observedAt:quote.timestamp };
}

export function backtestSma(closes, { fast = 10, slow = 30, feePct = 0.1 } = {}) {
  if (!Array.isArray(closes) || closes.length < slow + 2 || !Number.isInteger(fast) || !Number.isInteger(slow) ||
      fast < 2 || slow <= fast || !finite(feePct) || feePct < 0 || closes.some(x => !finite(x) || x <= 0)) {
    return { ok:false, error:"Für den SMA-Backtest fehlen gültige Kursdaten oder Parameter." };
  }
  let cash=1, units=0, trades=0; const curve=[];
  const avg=(i,n)=>closes.slice(i-n+1,i+1).reduce((a,b)=>a+b,0)/n;
  for(let i=slow;i<closes.length;i++){
    const signal=avg(i,fast)>avg(i,slow);
    if(signal && units===0){ units=cash/closes[i]*(1-feePct/100); cash=0; trades++; }
    else if(!signal && units>0){ cash=units*closes[i]*(1-feePct/100); units=0; trades++; }
    curve.push({ index:i, equity:cash+units*closes[i] });
  }
  const finalEquity=curve.at(-1).equity;
  let peak=0,maxDrawdown=0;
  for(const p of curve){peak=Math.max(peak,p.equity);if(peak>0)maxDrawdown=Math.max(maxDrawdown,(peak-p.equity)/peak);}
  return { ok:true, strategy:"SMA-Crossover", fast, slow, trades, startValue:1, finalValue:finalEquity,
    returnPct:(finalEquity-1)*100, maxDrawdownPct:maxDrawdown*100, curve,
    disclaimer:"Historischer Test, keine Prognose. Gebühren/Slippage und Datenqualität beeinflussen das Ergebnis." };
}

// KI-Modelle werden ausschließlich über injizierte Adapter aufgerufen; keine Schlüssel/Provider fest verdrahtet.
export async function compareAnalyses({ asset, marketData, providers = [], timeoutMs = 20000 } = {}) {
  if (!asset || !Array.isArray(providers) || !providers.length) return { ok:false, error:"Asset und mindestens ein Analyse-Adapter erforderlich." };
  const safeData = Array.isArray(marketData) ? marketData.slice(-500) : [];
  const results = await Promise.all(providers.map(async provider => {
    if (!provider || typeof provider.analyze !== "function") return { provider:String(provider?.name||"unbekannt"), ok:false, error:"Adapter fehlt." };
    let timer;
    try {
      const result = await Promise.race([
        provider.analyze({ asset:String(asset), marketData:safeData }),
        new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error("Zeitlimit überschritten")),timeoutMs);})
      ]);
      const stance = ["bullish","bearish","neutral"].includes(result?.stance) ? result.stance : "neutral";
      return { provider:String(provider.name||"KI"), ok:true, stance, confidence:Math.max(0,Math.min(1,Number(result.confidence)||0)), summary:String(result.summary||"").slice(0,1000), risks:Array.isArray(result.risks)?result.risks.slice(0,8).map(x=>String(x).slice(0,200)):[] };
    } catch(error) { return { provider:String(provider.name||"KI"), ok:false, error:String(error?.message||error).slice(0,200) }; }
    finally { clearTimeout(timer); }
  }));
  const valid=results.filter(x=>x.ok), counts={bullish:0,bearish:0,neutral:0};
  valid.forEach(x=>counts[x.stance]++);
  const winner=Object.entries(counts).sort((a,b)=>b[1]-a[1])[0];
  return { ok:true, asset, results, consensus:valid.length ? winner[0] : "insufficient-data",
    agreement:valid.length ? winner[1]/valid.length : 0, successfulProviders:valid.length,
    note:"Konsens ist eine Zusammenfassung von Modellaussagen, kein Handelssignal und keine Anlageberatung." };
}

// Erzeugt nur einen zeitlich begrenzten, einmaligen Freigabeentwurf. Sendefunktion ist absichtlich nicht enthalten.
export function createApprovalDraft(order, { now = Date.now(), ttlMs = 120000 } = {}) {
  if (!order || !["buy","sell"].includes(order.side) || !String(order.symbol||"").trim() ||
      !finite(Number(order.quantity)) || Number(order.quantity)<=0 || !finite(Number(order.limitPrice)) || Number(order.limitPrice)<=0 ||
      !Number.isInteger(ttlMs) || ttlMs<10000 || ttlMs>300000) return { ok:false, error:"Ungültiger Auftragsentwurf." };
  return { ok:true, draft:{ id:globalThis.crypto?.randomUUID?.() || `draft-${now}-${Math.random().toString(36).slice(2)}`,
    symbol:String(order.symbol).toUpperCase(), side:order.side, quantity:String(order.quantity), limitPrice:String(order.limitPrice),
    createdAt:now, expiresAt:now+ttlMs, requiresExplicitConfirmation:true, executionEnabled:false } };
}
