// UI für Strategie-Labor, Preis-Alarme und KI-Analyse. (v5.8.0: Paper-Depot/Spielgeld und virtueller Risikomanager entfernt.)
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
    $("mx-rule-list").innerHTML=(data.rules||[]).length?data.rules.map(x=>`<div class="mx-suite-row"><b>${esc(x.symbol)}</b><span>${esc({above:"über",below:"unter",changePctAbove:"Tagesänderung ≥ %"}[x.operator]||x.operator)} ${num(x.value,4)}</span><button type="button" data-rule-delete="${esc(x.id)}">Entfernen</button></div>`).join(""):"Keine Regeln angelegt.";
    $("mx-rule-alerts").innerHTML=(data.alerts||[]).length?data.alerts.slice(0,8).map(x=>`<div class="mx-suite-row"><b>${esc(x.symbol)}</b><span>${num(x.price,4)}</span><small>${esc(new Date(x.at).toLocaleString("de-DE"))}</small></div>`).join(""):"Noch keine ausgelösten Alarme.";
  }
  async function refresh() {
    try { render(await request("/api/trading-suite/status")); }
    catch(e) { message("mx-rule-message",e.message,true); }
  }
  // v3.9.0: Fehler dort zeigen, wo man gerade ist.
  async function action(button, fn, ziel) {
    if(busy)return; busy=true; if(button)button.disabled=true;
    try { await fn(); await refresh(); }
    catch(e) { if(ziel) message(ziel,e.message,true); else message("mx-rule-message",e.message,true); }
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
  $("mx-ai-laden").addEventListener("click",e=>ladeReihe("mx-ai-asset","mx-ai-closes",e.currentTarget,"mx-ai-result"));
  $("mx-bt-run").addEventListener("click",e=>action(e.currentTarget,async()=>{
    const closes=$("mx-bt-closes").value.split(/[;,\s]+/).filter(Boolean).map(Number);
    const result=await post("/api/trading-suite/backtest",{closes,fast:Number($("mx-bt-fast").value),slow:Number($("mx-bt-slow").value),feePct:Number($("mx-bt-fee").value)});
    $("mx-bt-result").classList.remove("error");
    $("mx-bt-result").innerHTML=`<b>Ergebnis: ${num(result.returnPct)} %</b><div>Endwert: ${num(result.finalValue)} · Trades: ${result.trades} · Max. Drawdown: ${num(result.maxDrawdownPct)} %</div><small>${esc(result.disclaimer)}</small>`;
  },"mx-bt-result"));
  $("mx-rule-add").addEventListener("click",e=>action(e.currentTarget,async()=>{
    await post("/api/trading-suite/rules",{symbol:$("mx-rule-symbol").value,operator:$("mx-rule-op").value,value:Number($("mx-rule-value").value)});
    message("mx-rule-message","Markt-Wache-Regel gespeichert.");
  }));
  $("mx-rule-list").addEventListener("click",e=>{
    const b=e.target.closest("[data-rule-delete]");if(!b)return;
    action(b,async()=>{const r=await api("/api/trading-suite/rules/"+encodeURIComponent(b.dataset.ruleDelete),{method:"DELETE"});if(!r.ok)throw Error("Regel konnte nicht entfernt werden.");message("mx-rule-message","Regel entfernt.");});
  });
  $("mx-rule-check").addEventListener("click",e=>action(e.currentTarget,async()=>{
    const preis=$("mx-rule-check-price").value.trim(), aend=$("mx-rule-check-change").value.trim();
    const body={symbol:$("mx-rule-check-symbol").value,stale:false};
    if(preis){body.price=Number(preis); if(aend) body.changePct=Number(aend);}
    const result=await post("/api/trading-suite/rules/check",body);
    const quelle=result.live?` (Live-Kurs ${num(result.price,4)})`:"";
    message("mx-rule-message",(result.fired.length?`Alarm ausgelöst: ${result.fired.length} Regel(n) passen.`:"Keine Regel ausgelöst.")+quelle);
  }));
  let ollamaLoaded=false;
  async function loadOllamaModels() {
    try {
      const data=await request("/api/trading-suite/ki/models");
      const models=data.models||[];
      $("mx-ollama-status").textContent=models.length ? "Ollama erreichbar · "+models.length+" Modell(e) gefunden." : "Ollama erreichbar, aber keine Modelle installiert."; 
      $("mx-ollama-models").innerHTML=models.map((model,i)=>'<label class="mx-suite-model"><input type="checkbox" data-ollama-model value="'+esc(model)+'" '+(i===0?"checked":"")+'><span>'+esc(model)+'</span></label>').join("")||"Bitte ein Modell in Ollama installieren."; 
      ollamaLoaded=true;
    } catch(error) {
      $("mx-ollama-status").textContent=error.message+" ";
      $("mx-ollama-status").classList.add("error");
      $("mx-ollama-models").textContent="Keine Modellliste verfügbar.";
    }
  }
  $("mx-ai-run").addEventListener("click",e=>action(e.currentTarget,async()=>{
    try {
      const models=[...document.querySelectorAll("[data-ollama-model]:checked")].map(x=>x.value);
      const closes=$("mx-ai-closes").value.split(/[;,\s]+/).filter(Boolean).map(Number);
      const result=await post("/api/trading-suite/ki/analyze",{asset:$("mx-ai-asset").value,models,marketData:closes.map((close,index)=>({index,close}))});
      $("mx-ai-result").classList.remove("error");
      $("mx-ai-result").innerHTML='<b>Konsens: '+esc(result.consensus)+' · Übereinstimmung '+num(result.agreement*100)+' %</b>'+
        (result.results||[]).map(x=>'<div class="mx-suite-ai-result"><b>'+esc(x.provider)+' · '+esc(x.ok?x.stance:"Fehler")+'</b><p>'+esc(x.ok?x.summary:x.error)+'</p><small>'+(x.ok?"Konfidenz "+num(x.confidence*100)+" %":"")+'</small></div>').join("")+
        '<small>'+esc(result.note||"")+"</small>";
    } catch(error) { $("mx-ai-result").textContent=error.message; $("mx-ai-result").classList.add("error"); }
  }));
  document.querySelectorAll("[data-markt-tab]").forEach(b=>b.addEventListener("click",()=>{
    if(["strategie","wache","ki"].includes(b.dataset.marktTab)) refresh();
    if(b.dataset.marktTab==="ki" && !ollamaLoaded) loadOllamaModels();
  }));
  $("markt-open")?.addEventListener("click",refresh);
})();