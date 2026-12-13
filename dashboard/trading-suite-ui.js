// UI für das Strategie-Labor. (v6.6.0: Preis-Alarme und KI-Analyse ausgebaut, siehe extras/ausgebaut/traden-preisalarme-ki.) (v5.8.0: Paper-Depot/Spielgeld und virtueller Risikomanager entfernt.)
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const api = window.Friday?.api;
  if (!api || !$("mx-bt-run")) return;
  let status = null, busy = false;
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const num = (v, d=2) => Number(v||0).toLocaleString("de-DE",{minimumFractionDigits:d,maximumFractionDigits:d});
  async function request(path, options={}) {
    const r=await api(path,options), data=await r.json().catch(()=>({}));
    if(!r.ok || data.ok===false) throw new Error([data.error,...(data.reasons||[])].filter(Boolean).join(" "));
    return data;
  }
  async function post(path, body) {
    return request(path,{method:"POST",body:JSON.stringify(body||{})});
  }
  function message(id,text,error=false) {
    const el=$(id); if(!el)return; el.textContent=text; el.classList.toggle("error",error);
  }
  function render(data) {
    status=data;
  }
  async function refresh() {
    try { render(await request("/api/trading-suite/status")); }
    catch(e) { message("mx-bt-result",e.message,true); }
  }
  // v3.9.0: Fehler dort zeigen, wo man gerade ist.
  async function action(button, fn, ziel) {
    if(busy)return; busy=true; if(button)button.disabled=true;
    try { await fn(); await refresh(); }
    catch(e) { if(ziel) message(ziel,e.message,true); else message("mx-bt-result",e.message,true); }
    finally {busy=false;if(button)button.disabled=false;}
  }
  // v3.9.0: echte Kurse aus dem Markt-Radar
  async function kurs(symbol) {
    return request("/api/trading-suite/kurs?symbol="+encodeURIComponent(String(symbol||"").trim().toUpperCase()));
  }
  async function ladeReihe(symbolId,zielId,button,infoId) {
    await action(button,async()=>{
      const k=await kurs($(symbolId).value);
      $(zielId).value=k.closes.slice(-250).map(x=>+x.toPrecision(8)).join(", ");
      message(infoId,`${Math.min(250,k.closes.length)} Tageskurse für ${k.symbol} geladen (${k.quelle}).`);
    },infoId);
  }
  $("mx-bt-laden").addEventListener("click",e=>ladeReihe("mx-bt-symbol","mx-bt-closes",e.currentTarget,"mx-bt-result"));
  $("mx-bt-run").addEventListener("click",e=>action(e.currentTarget,async()=>{
    const closes=$("mx-bt-closes").value.split(/[;,\s]+/).filter(Boolean).map(Number);
    const result=await post("/api/trading-suite/backtest",{closes,fast:Number($("mx-bt-fast").value),slow:Number($("mx-bt-slow").value),feePct:Number($("mx-bt-fee").value)});
    $("mx-bt-result").classList.remove("error");
    $("mx-bt-result").innerHTML=`<b>Ergebnis: ${num(result.returnPct)} %</b><div>Endwert: ${num(result.finalValue)} · Trades: ${result.trades} · Max. Drawdown: ${num(result.maxDrawdownPct)} %</div><small>${esc(result.disclaimer)}</small>`;
  },"mx-bt-result"));
  document.querySelectorAll("[data-markt-tab]").forEach(b=>b.addEventListener("click",()=>{
    if(b.dataset.marktTab==="strategie") refresh();
  }));
  $("markt-open")?.addEventListener("click",refresh);
})();