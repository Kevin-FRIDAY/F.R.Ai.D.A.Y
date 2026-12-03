// FRIDAY Überwachung – Alarmzentrale als framework-freie Web Component.
// Öffentliche Ereignisse müssen vom bestehenden Friday-Orchestrator eingespeist werden.
// Keine Netzwerkzugriffe, keine Personenanalyse, keine automatische Standortfreigabe.
const DEFAULT_STATE = { watches: [], events: [], sourceStatus: [], preferences: { notificationsEnabled: false } };
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
const dateLabel = (value) => {
  if (!value) return "Zeit unbekannt";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Zeit unbekannt" : date.toLocaleString();
};

export class FridayAlarmCenter extends HTMLElement {
  #state = structuredClone(DEFAULT_STATE);
  #storage = null;
  #activeView = "alarms";
  #filters = { query: "", category: "all", watchId: "all", period: "all" };

  connectedCallback() {
    this.setAttribute("role", "region");
    this.setAttribute("aria-label", "FRIDAY Alarmzentrale");
    this.#render();
  }

  // Optional: Friday kann einen lokalen Speicheradapter injizieren.
  setStorageAdapter(adapter) {
    if (!adapter || typeof adapter.load !== "function" || typeof adapter.save !== "function") {
      throw new TypeError("Storage-Adapter benötigt load() und save().");
    }
    this.#storage = adapter;
  }

  async load() {
    if (!this.#storage) return this.#state;
    const saved = await this.#storage.load();
    this.#state = { ...structuredClone(DEFAULT_STATE), ...(saved || {}) };
    this.#render();
    return this.#state;
  }

  setData({ watches, events, sourceStatus, preferences } = {}) {
    this.#state = {
      ...this.#state,
      ...(Array.isArray(watches) ? { watches } : {}),
      ...(Array.isArray(events) ? { events } : {}),
      ...(Array.isArray(sourceStatus) ? { sourceStatus } : {}),
      ...(preferences && typeof preferences === "object" ? { preferences: { ...this.#state.preferences, ...preferences } } : {})
    };
    this.#render();
  }

  getData() { return structuredClone(this.#state); }

  async #persist() {
    if (this.#storage) await this.#storage.save(this.getData());
    this.dispatchEvent(new CustomEvent("friday-alarm-state-change", { detail: this.getData(), bubbles: true, composed: true }));
  }

  #emitAction(action, detail = {}) {
    this.dispatchEvent(new CustomEvent("friday-alarm-action", { detail: { action, ...detail }, bubbles: true, composed: true }));
  }

  #render() {
    if (!this.isConnected) return;
    const unread = this.#state.events.filter((e) => !e.read && e.status !== "removed").length;
    const visible = this.#state.events.filter((event) => {
      const q = this.#filters.query.toLocaleLowerCase();
      const matchesQuery = !q || [event.title, event.source, event.category].some((v) => String(v || "").toLocaleLowerCase().includes(q));
      const matchesCategory = this.#filters.category === "all" || event.category === this.#filters.category;
      const matchesWatch = this.#filters.watchId === "all" || event.watchId === this.#filters.watchId;
      const age = Date.now() - new Date(event.fetchedAt || event.observedAt || 0).getTime();
      const matchesPeriod = this.#filters.period === "all" || (this.#filters.period === "24h" && age <= 86400000) || (this.#filters.period === "7d" && age <= 604800000);
      return matchesQuery && matchesCategory && matchesWatch && matchesPeriod;
    }).sort((a,b) => new Date(b.fetchedAt || b.observedAt || 0) - new Date(a.fetchedAt || a.observedAt || 0));

    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = `
      <style>
        :host{display:block;color:var(--friday-text,#eef2f7);font:14px/1.45 system-ui,sans-serif}
        *{box-sizing:border-box}.shell{background:var(--friday-panel,#111923);border:1px solid #293747;border-radius:18px;overflow:hidden}
        header{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:18px 20px;border-bottom:1px solid #293747}
        h2{margin:0;font-size:19px;letter-spacing:.02em}.sub{color:#9eacbb;font-size:12px}
        .count{color:#ff9b45;font-weight:700}.tabs,.filters,.actions{display:flex;gap:8px;flex-wrap:wrap}
        nav{display:flex;gap:6px;padding:10px 16px;border-bottom:1px solid #293747}
        button,select,input{font:inherit;color:inherit;background:#182330;border:1px solid #344556;border-radius:9px;padding:8px 10px}
        button{cursor:pointer}button[aria-pressed=true],button.primary{border-color:#e87928;background:#462817}
        button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid #ff9b45;outline-offset:2px}
        .layout{display:grid;grid-template-columns:minmax(210px,280px) minmax(0,1fr);min-height:390px}
        aside{padding:14px;border-right:1px solid #293747}.main{padding:16px;min-width:0}
        h3{margin:4px 0 12px;font-size:13px;color:#aebdcb;text-transform:uppercase;letter-spacing:.08em}
        .watch{padding:11px;border:1px solid #2d3b49;border-radius:11px;margin-bottom:8px;background:#141f2b}
        .watch strong{display:block}.watch small,.muted{color:#9eacbb}.status{display:inline-block;width:7px;height:7px;border-radius:50%;background:#48c78e;margin-right:6px}
        .paused .status{background:#9eacbb}.fault .status{background:#ef9a42}
        .event{padding:13px 0;border-bottom:1px solid #293747}.event:last-child{border:0}
        .event h4{margin:0 0 4px;font-size:14px}.meta{display:flex;gap:8px;flex-wrap:wrap;color:#9eacbb;font-size:12px}
        .tag{border:1px solid #3b4a58;border-radius:20px;padding:2px 8px;font-size:11px;color:#c5d0da}
        .empty{padding:36px 12px;text-align:center;color:#9eacbb}.source{display:flex;justify-content:space-between;gap:8px;padding:8px 0;border-bottom:1px solid #293747}
        .map-slot{min-height:150px;border:1px dashed #46596a;border-radius:12px;padding:12px;margin-bottom:14px;color:#9eacbb}
        .filters{margin-bottom:12px}.filters input{flex:1;min-width:130px}.filters select{max-width:180px}
        .notice{font-size:12px;color:#aebdcb;padding:10px 12px;background:#182330;border-radius:10px;margin-top:12px}
        @media(max-width:680px){.layout{grid-template-columns:1fr}.layout aside{border-right:0;border-bottom:1px solid #293747}.watch-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px}.watch{margin:0}header{align-items:flex-start}.filters>*{flex:1 1 100%;max-width:none!important}}
      </style>
      <section class="shell">
        <header><div><h2>ALARMZENTRALE</h2><div class="sub">Gebiets-Wache · Ereignis-Timeline · Quellenstatus</div></div><div class="count">${unread} offen</div></header>
        <nav>
          <button data-view="alarms" aria-pressed="${this.#activeView==="alarms"}">Ereignisse</button>
          <button data-view="sources" aria-pressed="${this.#activeView==="sources"}">Quellenstatus</button>
          <button data-view="settings" aria-pressed="${this.#activeView==="settings"}">Regeln</button>
        </nav>
        <div class="layout">
          <aside><h3>Gebiets-Wache</h3><div class="watch-list">${this.#state.watches.length ? this.#state.watches.map(w => `
            <div class="watch ${w.enabled===false?"paused":""}">
              <strong><span class="status"></span>${esc(w.name || "Unbenanntes Gebiet")}</strong>
              <small>${w.enabled===false?"Pausiert":"Aktiv"} · ${esc(w.lastCheckedAt ? dateLabel(w.lastCheckedAt) : "Noch nicht geprüft")}</small>
              <div class="actions"><button data-action="toggle-watch" data-id="${esc(w.id)}">${w.enabled===false?"Aktivieren":"Pausieren"}</button></div>
            </div>`).join("") : '<div class="empty">Noch keine Gebiete gespeichert.</div>'}</div>
            <div class="notice">Gebiete werden nur aus deiner eigenen Karte übernommen. Keine automatische Standortfreigabe.</div>
          </aside>
          <main class="main">
            ${this.#activeView==="alarms" ? this.#eventsView(visible) : this.#activeView==="sources" ? this.#sourcesView() : this.#settingsView()}
          </main>
        </div>
      </section>`;
    this.#bind();
  }

  #eventsView(events) {
    const categories = [...new Set(this.#state.events.map(e => e.category).filter(Boolean))];
    return `
      <div class="map-slot"><strong>Kartenbereich</strong><div class="muted">Die bestehende Friday-Geo-Karte wird hier über das Integrations-Event eingebunden.</div><slot name="map"></slot></div>
      <div class="filters">
        <input data-filter="query" aria-label="Ereignisse suchen" placeholder="Ereignis, Quelle oder Kategorie suchen…" value="${esc(this.#filters.query)}">
        <select data-filter="category" aria-label="Kategorie"><option value="all">Alle Kategorien</option>${categories.map(c=>`<option value="${esc(c)}" ${this.#filters.category===c?"selected":""}>${esc(c)}</option>`).join("")}</select>
        <select data-filter="watchId" aria-label="Gebiet"><option value="all">Alle Gebiete</option>${this.#state.watches.map(w=>`<option value="${esc(w.id)}" ${this.#filters.watchId===w.id?"selected":""}>${esc(w.name)}</option>`).join("")}</select>
        <select data-filter="period" aria-label="Zeitraum"><option value="all">Jederzeit</option><option value="24h" ${this.#filters.period==="24h"?"selected":""}>24 Stunden</option><option value="7d" ${this.#filters.period==="7d"?"selected":""}>7 Tage</option></select>
      </div>
      ${events.length ? events.map(e=>`
        <article class="event"><h4>${esc(e.title || "Ereignis ohne Titel")}</h4>
          <div class="meta"><span class="tag">${esc(e.status || "neu")}</span><span>${esc(e.category || "ohne Kategorie")}</span><span>${esc(e.source || "Quelle unbekannt")}</span></div>
          <div class="meta">Datenzeit: ${esc(dateLabel(e.observedAt))} · Abruf: ${esc(dateLabel(e.fetchedAt))}</div>
          <div class="actions"><button data-action="read" data-id="${esc(e.id)}">${e.read?"Gelesen":"Als gelesen markieren"}</button><button data-action="open-source" data-id="${esc(e.id)}" ${e.sourceUrl?"":"disabled"}>Originalquelle öffnen</button></div>
        </article>`).join("") : '<div class="empty">Keine Ereignisse für diese Filter. Das bedeutet nicht, dass es keine Ereignisse gibt – möglicherweise fehlen aktuelle Quelldaten.</div>'}`;
  }

  #sourcesView() {
    return `<h3>Verfügbarkeit der Datenquellen</h3>${this.#state.sourceStatus.length ? this.#state.sourceStatus.map(s=>`
      <div class="source"><div><strong>${esc(s.name)}</strong><div class="muted">${esc(s.lastFetchedAt?dateLabel(s.lastFetchedAt):"Noch kein Abruf")}</div><div class="muted">${esc(s.message || "")}</div></div><span class="tag">${esc(s.status || "unbekannt")}</span></div>`).join("") : '<div class="empty">Noch keine Statusmeldungen vom Datenquellen-Orchestrator.</div>'}
      <p class="notice">Ein Fehler oder ein veralteter Abruf wird sichtbar angezeigt. Fehlende Daten werden nicht als „keine Veränderung“ gewertet.</p>`;
  }

  #settingsView() {
    return `<h3>Alarmregeln</h3><label><input type="checkbox" data-pref="notificationsEnabled" ${this.#state.preferences.notificationsEnabled?"checked":""}> Benachrichtigungen erlauben</label>
      <p class="notice">Standardmäßig deaktiviert. Aktivierung gilt nur für die selbst gespeicherten Gebiete und die ausdrücklich aktivierten öffentlichen Datenquellen. Ruhezeiten und Kanalwahl verwaltet Friday zentral.</p>
      <div class="actions"><button data-action="export">Ereignisse exportieren (JSON)</button><button data-action="clear-events">Timeline löschen</button></div>`;
  }

  #bind() {
    this.shadowRoot.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>{this.#activeView=b.dataset.view;this.#render();}));
    this.shadowRoot.querySelectorAll("[data-filter]").forEach(el=>el.addEventListener("input",()=>{this.#filters[el.dataset.filter]=el.value;this.#render();}));
    this.shadowRoot.querySelectorAll("[data-action]").forEach(b=>b.addEventListener("click",async()=>{
      const { action, id } = b.dataset;
      if(action==="toggle-watch"){const w=this.#state.watches.find(x=>x.id===id);if(w)w.enabled=w.enabled===false;}
      if(action==="read"){const e=this.#state.events.find(x=>x.id===id);if(e)e.read=true;}
      if(action==="open-source"){const e=this.#state.events.find(x=>x.id===id);if(e?.sourceUrl){const url=new URL(e.sourceUrl);if(url.protocol==="https:"||url.protocol==="http:")window.open(url.href,"_blank","noopener,noreferrer");}}
      if(action==="clear-events"){this.#state.events=[];}
      if(action==="export"){const blob=new Blob([JSON.stringify(this.#state.events,null,2)],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="friday-ueberwachung-timeline.json";a.click();URL.revokeObjectURL(url);}
      await this.#persist();this.#render();this.#emitAction(action,{id});
    }));
    this.shadowRoot.querySelectorAll("[data-pref]").forEach(el=>el.addEventListener("change",async()=>{this.#state.preferences[el.dataset.pref]=el.checked;await this.#persist();}));
  }
}
if (!customElements.get("friday-alarm-center")) customElements.define("friday-alarm-center", FridayAlarmCenter);
