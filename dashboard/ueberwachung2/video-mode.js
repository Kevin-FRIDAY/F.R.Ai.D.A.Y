(() => {
"use strict";
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeUrl=value=>{try{const u=new URL(String(value||""));return ["https:","http:"].includes(u.protocol)?u.href:"";}catch{return "";}};
const state={topic:"all",articles:[],selectedUrl:null,loading:false,request:0};
const topics={
 all:{label:"WELTWEIT",query:"(earthquake OR wildfire OR flood OR storm OR explosion OR protest OR election OR summit)"},
 disaster:{label:"EREIGNISSE",query:"(earthquake OR wildfire OR flood OR storm OR volcano OR landslide)"},
 politics:{label:"POLITIK",query:"(election OR parliament OR government OR summit OR diplomacy OR sanctions)"},
 technology:{label:"TECHNOLOGIE",query:"(technology OR cybersecurity OR artificial intelligence OR space launch)"},
 quakes:{label:"ERDBEBEN · USGS",query:""},
 gdacs:{label:"KATASTROPHEN · GDACS",query:""},
 eonet:{label:"NATUREREIGNISSE · NASA",query:""}
};
function addShell(){
 const ws=$("workspace"),map=ws?.querySelector(".map-wrap"),ins=ws?.querySelector(".inspector");if(!ws||!map||!ins)return false;
 ws.classList.add("video-workspace");
 const left=document.createElement("section");left.className="video-panel video-left-panel";
 left.innerHTML='<div class="video-panel-head"><strong>MEDIENLAGE / QUELLEN</strong><small class="video-live" id="video-feed-state">VERBINDE</small></div><div class="video-media" id="video-media"><figure class="video-media-hero"><div class="no-image">ÖFFENTLICHE NACHRICHTEN- UND MEDIENQUELLEN<br>WARTEN AUF DATEN</div></figure><div class="video-media-meta" id="video-media-meta">Wähle eine Meldung aus der rechten Ereignisliste.</div><div class="video-feed-list" id="video-feed-list"></div></div>';
 const center=document.createElement("div");center.className="video-map-column";const cap=document.createElement("div");cap.className="video-map-caption";cap.innerHTML='<span>GEODATEN / AUSGEWÄHLTER KARTENAUSSCHNITT</span><span id="video-coords">52.5200 / 13.4050</span>';
 map.parentNode.insertBefore(center,map);center.append(map,cap);
 const right=document.createElement("section");right.className="video-panel video-right-panel";
 right.innerHTML='<div class="video-panel-head"><strong>EREIGNISANALYSE / LAGEBILD</strong><small id="video-updated">--:-- UTC</small></div><div class="video-filter" id="video-filter">'+Object.entries(topics).map(([k,v])=>'<button type="button" data-topic="'+k+'" class="'+(k==="all"?"active":"")+'">'+v.label+'</button>').join("")+'</div><div class="video-right-content"><div class="video-stats"><div class="video-stat"><span>MELDUNGEN GELADEN</span><b id="video-count">--</b></div><div class="video-stat"><span>QUELLEN</span><b id="video-sources">--</b></div><div class="video-stat"><span>LETZTES UPDATE</span><b id="video-time">--:--</b></div><div class="video-stat"><span>KARTENPOSITION</span><b id="video-lat" style="font-size:12px">52.5200</b></div></div><div class="video-detail"><h3 id="video-selected-title">LAGEZENTRUM · WELTWEIT</h3><p id="video-selected-text">Öffentliche Nachrichten werden geladen. Wähle eine Meldung, um Quelle und Medienvorschau zu öffnen.</p><form class="video-location-form" id="video-location-form"><label for="video-location-query">ORT DER AUSGEWÄHLTEN MELDUNG MANUELL ZUORDNEN</label><div><input id="video-location-query" type="search" maxlength="160" placeholder="Ort, Region oder Adresse …"><button type="submit">KARTE ZEIGEN</button></div><small id="video-location-status">Keine automatische Ortszuordnung. Nur den von dir eingegebenen Ort suchen.</small><button type="button" id="video-auto-geolocate" class="video-ai-secondary">ORT AUS MELDUNG ABLEITEN · VORSCHLAG</button></form><section class="video-ai-box"><div class="video-ai-head"><b>LOKALE FRIDAY-KI-ANALYSE</b><small>OLLAMA · NUR LOKAL</small></div><label>Lokale Ollama-Adresse<input id="video-ai-endpoint" type="url" value="http://127.0.0.1:11434" spellcheck="false"></label><label>Vision-/Textmodell<input id="video-ai-model" type="text" value="llava:latest" spellcheck="false" placeholder="z. B. llava:latest oder dein lokales Modell"></label><label>Eigenes Bild zur Analyse (optional)<input id="video-ai-image" type="file" accept="image/jpeg,image/png,image/webp"></label><button type="button" id="video-ai-run">AUSGEWÄHLTE MELDUNG LOKAL ANALYSIEREN</button><small id="video-ai-status">Keine Daten werden an einen Cloud-KI-Dienst gesendet. Die Analyse läuft über deine lokale Ollama-Instanz.</small><pre id="video-ai-result" aria-live="polite">Noch keine Analyse gestartet.</pre></section></div><div class="video-event-list" id="video-events"><div class="video-event"><b>Warte auf öffentliche Meldungen …</b><small>GDELT · Nachrichtenindex</small></div></div></div>';
 ws.append(left,right);
 const ticker=document.createElement("div");ticker.className="video-ticker";ticker.innerHTML='<strong>FRIDAY / EREIGNIS-TICKER</strong><span id="video-ticker-text">Öffentliche Meldungen werden geladen …</span>';ws.parentNode.insertBefore(ticker,ws.nextSibling);
 $("video-filter").addEventListener("click",e=>{const b=e.target.closest("button[data-topic]");if(!b)return;state.topic=b.dataset.topic;$("video-filter").querySelectorAll("button").forEach(x=>x.classList.toggle("active",x===b));loadNews();});
 $("video-events").addEventListener("click",e=>{const b=e.target.closest("button[data-article]");if(b)selectArticle(Number(b.dataset.article));});
 $("video-feed-list").addEventListener("click",e=>{const b=e.target.closest("button[data-article]");if(b)selectArticle(Number(b.dataset.article));});
 $("video-location-form").addEventListener("submit",locateSelectedArticle);
 $("video-auto-geolocate").addEventListener("click",autoLocateSelectedArticle);
 $("video-ai-run").addEventListener("click",runLocalAiAnalysis);
 window.addEventListener("friday:geo-selection",e=>{const d=e.detail||{};if(Number.isFinite(d.lat)&&Number.isFinite(d.lng)){$("video-coords").textContent=d.lat.toFixed(4)+" / "+d.lng.toFixed(4);$("video-lat").textContent=d.lat.toFixed(4);}});
 return true;
}
function dateOf(a){if(a._isoDate){const d=new Date(a._isoDate);return Number.isNaN(d.getTime())?"Zeit nicht angegeben":d.toLocaleString("de-DE",{dateStyle:"short",timeStyle:"short",timeZone:"UTC"})+" UTC";}const s=a.seendate||"";return /^\d{14}$/.test(s)?s.slice(6,8)+"."+s.slice(4,6)+"."+s.slice(0,4)+" "+s.slice(8,10)+":"+s.slice(10,12)+" UTC":"Zeit nicht angegeben";}
function selectedIndex(){return state.articles.findIndex(a=>a.url===state.selectedUrl);}
function renderNews(){
 const list=state.articles;
 $("video-count").textContent=String(list.length);
 $("video-sources").textContent=String(new Set(list.map(a=>a.domain).filter(Boolean)).size);
 $("video-time").textContent=new Date().toISOString().slice(11,16);
 $("video-updated").textContent=new Date().toISOString().slice(11,16)+" UTC";
 const active=selectedIndex();
 $("video-events").innerHTML=list.slice(0,12).map((a,i)=>'<button type="button" class="video-event video-event-button" data-article="'+i+'" aria-pressed="'+(active===i)+'"><b>'+esc(a.title||"Meldung ohne Titel")+'</b><small>'+esc(a.domain||"Quelle unbekannt")+' · '+esc(dateOf(a))+'</small></button>').join("")||'<div class="video-error">Keine Meldungen für diesen Filter gefunden.</div>';
 $("video-feed-list").innerHTML=list.slice(0,8).map((a,i)=>'<button class="video-feed-item" type="button" data-article="'+i+'" aria-pressed="'+(active===i)+'">'+(safeUrl(a.socialimage)?'<img src="'+esc(safeUrl(a.socialimage))+'" alt="" loading="lazy" referrerpolicy="no-referrer">':'<span class="video-feed-placeholder">NEWS</span>')+'<span><b>'+esc(a.title||"Meldung ohne Titel")+'</b><small>'+esc(a.domain||a.sourcecountry||"Quelle unbekannt")+' · '+esc(dateOf(a))+'</small></span></button>').join("");
 $("video-ticker-text").textContent=list.slice(0,5).map(a=>a.title).filter(Boolean).join("   •   ")||"Keine Meldungen verfügbar.";
 $("video-feed-state").textContent=list.length?"QUELLEN AKTUALISIERT":"KEINE DATEN";
 window.dispatchEvent(new CustomEvent("friday:events-updated",{detail:{events:state.articles}}));
 if(active<0&&list.length)selectArticle(0);else if(active>=0)selectArticle(active);
}
function selectArticle(i){
 const a=state.articles[i];if(!a)return;state.selectedUrl=a.url||null;
 window.dispatchEvent(new CustomEvent("friday:event-selected",{detail:{event:a,index:i}}));
 if(a._eonet){
  const n=a._eonet,lat=n.coordinates[1],lng=n.coordinates[0];
  window.FridayGeo?.setView(lat,lng,6);window.FridayGeo?.showEvent(lat,lng,"NASA EONET · "+n.category);
  $("video-selected-title").textContent=(a.title||"NASA-Naturereignis").slice(0,120);
  $("video-selected-text").textContent="Georeferenziertes Naturereignis aus NASA EONET. Kategorie: "+n.category+". Datum: "+dateOf(a)+". Koordinaten: "+lat.toFixed(4)+", "+lng.toFixed(4)+". "+(n.description||"Keine zusätzliche Beschreibung.")+" Quelle: NASA EONET. Die kuratierten Ereignismetadaten sind keine unabhängige Vor-Ort-Verifikation.";
  $("video-location-query").value="";$("video-location-status").textContent="Koordinaten stammen aus der NASA-EONET-GeoJSON-Geometrie.";
  const host=$("video-media");host.querySelector(".video-media-hero")?.remove();const fig=document.createElement("figure");fig.className="video-media-hero";const label=document.createElement("div");label.className="no-image";label.textContent="NASA EONET · "+n.category;const cap=document.createElement("figcaption");cap.textContent="Georeferenziertes Naturereignis · öffentliche NASA-Metadaten";fig.append(label,cap);host.prepend(fig);
  $("video-media-meta").textContent="QUELLE: NASA EONET · "+lat.toFixed(4)+", "+lng.toFixed(4);
  $("video-feed-list").querySelectorAll("[data-article]").forEach(b=>b.setAttribute("aria-pressed",String(Number(b.dataset.article)===i)));
  $("video-events").querySelectorAll("[data-article]").forEach(b=>b.setAttribute("aria-pressed",String(Number(b.dataset.article)===i)));return;
 }
 if(a._gdacs){
  const g=a._gdacs,lat=g.coordinates[1],lng=g.coordinates[0];
  window.FridayGeo?.setView(lat,lng,6);window.FridayGeo?.showEvent(lat,lng,"GDACS · "+g.alert.toUpperCase()+" · "+g.type);
  $("video-selected-title").textContent=(a.title||"GDACS-Ereignis").slice(0,120);
  $("video-selected-text").textContent="Öffentliche Katastrophenwarnung von GDACS. Ereignistyp: "+g.type+". Warnstufe: "+g.alert+". Ort: "+(g.country||"nicht angegeben")+". Zeitpunkt: "+dateOf(a)+". Koordinaten: "+lat.toFixed(4)+", "+lng.toFixed(4)+". Quelle: GDACS. Die Warnung ist keine unabhängige Vor-Ort-Verifikation.";
  $("video-location-query").value="";$("video-location-status").textContent="Koordinaten stammen direkt aus dem GDACS-GeoJSON; manuelle Ortszuordnung ist nicht nötig.";
  const host=$("video-media");host.querySelector(".video-media-hero")?.remove();const fig=document.createElement("figure");fig.className="video-media-hero";const label=document.createElement("div");label.className="no-image";label.textContent="GDACS · "+g.type+" · "+g.alert.toUpperCase();const cap=document.createElement("figcaption");cap.textContent="Georeferenzierte Katastrophenwarnung · keine Bilddaten im Ereignisdatensatz";fig.append(label,cap);host.prepend(fig);
  $("video-media-meta").textContent="QUELLE: GDACS · "+g.alert.toUpperCase()+" · "+lat.toFixed(4)+", "+lng.toFixed(4);
  $("video-feed-list").querySelectorAll("[data-article]").forEach(b=>b.setAttribute("aria-pressed",String(Number(b.dataset.article)===i)));
  $("video-events").querySelectorAll("[data-article]").forEach(b=>b.setAttribute("aria-pressed",String(Number(b.dataset.article)===i)));return;
 }
 if(a._quake){
  const q=a._quake,lat=q.coordinates[1],lng=q.coordinates[0],depth=q.coordinates[2];
  window.FridayGeo?.setView(lat,lng,8);window.FridayGeo?.showEvent(lat,lng,"USGS-Erdbeben · M"+(Number.isFinite(q.mag)?q.mag.toFixed(1):"?"));
  $("video-selected-title").textContent=(a.title||"USGS-Erdbeben").slice(0,120);
  $("video-selected-text").textContent="USGS-Erdbebenereignis. Magnitude: "+(Number.isFinite(q.mag)?q.mag.toFixed(1):"nicht angegeben")+". Tiefe: "+(Number.isFinite(depth)?depth.toFixed(1)+" km":"nicht angegeben")+". Zeitpunkt: "+dateOf(a)+". Koordinaten: "+lat.toFixed(4)+", "+lng.toFixed(4)+". Quelle: United States Geological Survey.";
  $("video-location-query").value="";
  $("video-location-status").textContent="Koordinaten stammen direkt aus dem USGS-GeoJSON; manuelle Ortszuordnung ist nicht nötig.";
  const host=$("video-media");host.querySelector(".video-media-hero")?.remove();
  const fig=document.createElement("figure");fig.className="video-media-hero";
  const label=document.createElement("div");label.className="no-image";label.textContent="USGS · ERDBEBEN · MAGNITUDE "+(Number.isFinite(q.mag)?q.mag.toFixed(1):"?");
  const cap=document.createElement("figcaption");cap.textContent="Geografisch verortetes Ereignis · keine Bilddaten verfügbar";
  fig.append(label,cap);host.prepend(fig);
  $("video-media-meta").textContent="QUELLE: USGS EARTHQUAKE CATALOG · KOORDINATEN: "+lat.toFixed(4)+", "+lng.toFixed(4);
  $("video-feed-list").querySelectorAll("[data-article]").forEach(b=>b.setAttribute("aria-pressed",String(Number(b.dataset.article)===i)));
  $("video-events").querySelectorAll("[data-article]").forEach(b=>b.setAttribute("aria-pressed",String(Number(b.dataset.article)===i)));
  return;
 }
 const host=$("video-media");host.querySelector(".video-media-hero")?.remove();
 const fig=document.createElement("figure");fig.className="video-media-hero";
 const img=safeUrl(a.socialimage);
 fig.innerHTML=(img?'<img src="'+esc(img)+'" alt="Vorschaubild zur ausgewählten Meldung" referrerpolicy="no-referrer">':'<div class="no-image">KEIN VORSCHAUBILD VON DER QUELLE GELIEFERT</div>')+'<figcaption>'+esc(a.title||"Meldung")+'</figcaption>';host.prepend(fig);
 const link=safeUrl(a.url);
 $("video-media-meta").innerHTML='QUELLE: '+esc(a.domain||"unbekannt")+'<br>INDEXZEIT: '+esc(dateOf(a))+(link?'<br><a href="'+esc(link)+'" target="_blank" rel="noopener noreferrer">ORIGINALMELDUNG ÖFFNEN ↗</a>':'');
 $("video-selected-title").textContent=(a.title||"Meldung").slice(0,120);
 $("video-selected-text").textContent="Quelle "+(a.domain||"unbekannt")+". Zeitangabe aus dem GDELT-Index. Die externe Meldung wurde von FRIDAY nicht unabhängig verifiziert. Es liegen keine verlässlichen Ereigniskoordinaten vor; ordne bei Bedarf unten manuell einen Ort zu.";
 $("video-location-query").value="";
 $("video-location-status").textContent="Suche automatisch einen unverbindlichen Ortsvorschlag in GDELT GEO …";
 autoLocateSelectedArticle();
 $("video-feed-list").querySelectorAll("[data-article]").forEach(b=>b.setAttribute("aria-pressed",String(Number(b.dataset.article)===i)));
 $("video-events").querySelectorAll("[data-article]").forEach(b=>b.setAttribute("aria-pressed",String(Number(b.dataset.article)===i)));
}
async function locateSelectedArticle(e){
 e.preventDefault();
 const q=$("video-location-query").value.trim();
 if(!q){$("video-location-status").textContent="Bitte zuerst einen Ort eingeben.";return;}
 if(!state.selectedUrl){$("video-location-status").textContent="Bitte zuerst eine Meldung auswählen.";return;}
 $("video-location-status").textContent="Suche den eingegebenen Ort über OpenStreetMap …";
 try{
  const u=new URL("https://nominatim.openstreetmap.org/search");u.searchParams.set("format","jsonv2");u.searchParams.set("limit","1");u.searchParams.set("q",q);
  const r=await fetch(u.toString(),{headers:{Accept:"application/json"}});
  if(!r.ok)throw new Error("Suchdienst antwortet mit HTTP "+r.status);
  const rows=await r.json();if(!rows.length)throw new Error("Kein passender Ort gefunden.");
  const p=rows[0],lat=Number(p.lat),lng=Number(p.lon);
  if(!Number.isFinite(lat)||!Number.isFinite(lng))throw new Error("Der Suchdienst lieferte keine gültigen Koordinaten.");
  if(!window.FridayGeo?.setView(lat,lng,13))throw new Error("Die Karten-Schnittstelle ist nicht verfügbar.");
  window.FridayGeo.addMarker(lat,lng,"Manuell zugeordneter Meldungsort");
  $("video-location-status").textContent="Manuell zugeordnet: "+String(p.display_name||q).slice(0,180)+". Die Koordinate stammt aus deiner Suche, nicht aus einer automatischen Meldungsanalyse.";
 }catch(err){$("video-location-status").textContent="Ort konnte nicht zugeordnet werden: "+err.message;}
}
async function loadNews(){
 const request=++state.request;state.loading=true;$("video-feed-state").textContent="LÄDT …";
 if(state.topic==="quakes"){await loadQuakes(request);return;}
 if(state.topic==="gdacs"){await loadGdacs(request);return;}
 if(state.topic==="eonet"){await loadEonet(request);return;}
 try{
  const u=new URL("https://api.gdeltproject.org/api/v2/doc/doc");
  u.searchParams.set("query",topics[state.topic].query);u.searchParams.set("mode","ArtList");u.searchParams.set("format","json");u.searchParams.set("maxrecords","30");u.searchParams.set("sort","HybridRel");u.searchParams.set("timespan","24h");
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),18000);
  let r;try{r=await fetch(u.toString(),{headers:{Accept:"application/json"},signal:controller.signal});}finally{clearTimeout(timeout);}
  if(request!==state.request)return;
  if(!r.ok)throw new Error("HTTP "+r.status);
  const data=await r.json();if(!Array.isArray(data.articles))throw new Error("Unerwartetes Antwortformat der Nachrichtenquelle.");
  const previous=state.selectedUrl;state.articles=data.articles.filter(a=>a&&typeof a.title==="string"&&safeUrl(a.url));
  state.selectedUrl=state.articles.some(a=>a.url===previous)?previous:null;renderNews();
 }catch(err){
  if(request!==state.request)return;
  $("video-feed-state").textContent="QUELLE NICHT ERREICHBAR";
  $("video-events").innerHTML='<div class="video-error">GDELT konnte nicht geladen werden ('+esc(err.name==="AbortError"?"Zeitüberschreitung":err.message)+'). Prüfe Internetverbindung und Verfügbarkeit. Es werden keine Beispieldaten als Live-Meldungen angezeigt.</div>';
  $("video-feed-list").innerHTML="";$("video-count").textContent="0";$("video-sources").textContent="0";
  $("video-selected-title").textContent="DATENQUELLE NICHT VERFÜGBAR";$("video-selected-text").textContent="Die Nachrichtenansicht bleibt leer, bis die öffentliche Quelle wieder erreichbar ist.";$("video-ticker-text").textContent="Keine Live-Meldungen verfügbar.";
 }finally{if(request===state.request)state.loading=false;}
}


async function autoLocateSelectedArticle(){
 const i=selectedIndex(),a=state.articles[i];if(!a||a._gdacs||a._quake||a._eonet){$("video-location-status").textContent="Für diesen Datensatz sind bereits echte Koordinaten vorhanden oder keine Nachrichtenmeldung ausgewählt.";return;}
 const title=String(a.title||"").trim();if(title.length<8){$("video-location-status").textContent="Der Meldungstitel ist für einen Ortsvorschlag zu kurz.";return;}
 $("video-location-status").textContent="Suche geografische Ortsnennungen in passender GDELT-Berichterstattung …";
 try{
  const u=new URL("https://api.gdeltproject.org/api/v2/geo/geo");
  u.searchParams.set("query",'"'+title.slice(0,180).replace(/"/g," ")+'"');
  u.searchParams.set("mode","PointData");u.searchParams.set("format","GeoJSON");u.searchParams.set("timespan","24h");u.searchParams.set("maxpoints","3");u.searchParams.set("geores","2");
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000);
  let r;try{r=await fetch(u.toString(),{headers:{Accept:"application/geo+json, application/json"},signal:controller.signal});}finally{clearTimeout(timeout);}
  if(!r.ok)throw new Error("GDELT GEO antwortet mit HTTP "+r.status);
  const data=await r.json();if(data.type!=="FeatureCollection"||!Array.isArray(data.features))throw new Error("GDELT GEO lieferte kein gültiges GeoJSON.");
  const candidates=data.features.filter(f=>f?.geometry?.type==="Point"&&Array.isArray(f.geometry.coordinates)&&Number.isFinite(f.geometry.coordinates[0])&&Number.isFinite(f.geometry.coordinates[1])&&Math.abs(f.geometry.coordinates[0])<=180&&Math.abs(f.geometry.coordinates[1])<=90);
  if(!candidates.length)throw new Error("Keine passenden Ortsnennungen in der GDELT-Berichterstattung gefunden.");
  const feature=candidates[0],p=feature.properties||{},[lng,lat]=feature.geometry.coordinates;
  const place=String(p.name||p.location||p.label||"GDELT-Ortsnennung").replace(/<[^>]*>/g," ").slice(0,160);
  window.FridayGeo?.setView(lat,lng,7);window.FridayGeo?.showEvent(lat,lng,"GDELT-Ortsnennung · prüfen");
  $("video-location-status").textContent="ORTSVORSCHLAG AUS GDELT GEO: "+place+" ("+lat.toFixed(4)+", "+lng.toFixed(4)+"). Das ist eine Ortsnennung in passender Berichterstattung – kein bestätigter Ereignisort. Bitte anhand der Originalmeldung prüfen.";
 }catch(err){$("video-location-status").textContent="Kein automatischer Ortsvorschlag: "+(err.name==="AbortError"?"Zeitüberschreitung":err.message)+". Du kannst den Ort manuell eingeben.";}
}
async function runLocalAiAnalysis(){
 const a=state.articles[selectedIndex()];if(!a){$("video-ai-status").textContent="Bitte zuerst eine Meldung auswählen.";return;}
 const endpoint=String($("video-ai-endpoint").value||"").trim().replace(/\/+$/,""),model=String($("video-ai-model").value||"").trim();
 let endpointHost="";try{endpointHost=new URL(endpoint).hostname;}catch{}
 if(!/^https?:\/\//i.test(endpoint)||!["127.0.0.1","localhost","[::1]","::1"].includes(endpointHost)||!model){$("video-ai-status").textContent="Nur eine lokale Ollama-Adresse (localhost oder 127.0.0.1) und ein installiertes Modell sind erlaubt.";return;}
 const imageFile=$("video-ai-image").files?.[0];if(imageFile&&(!/^image\/(jpeg|png|webp)$/.test(imageFile.type)||imageFile.size>12*1024*1024)){$("video-ai-status").textContent="Bildformat nicht unterstützt oder größer als 12 MB.";return;}
 $("video-ai-run").disabled=true;$("video-ai-status").textContent="Verbinde mit deiner lokalen Ollama-Instanz …";$("video-ai-result").textContent="Analyse läuft …";
 try{
  const content="Analysiere diese öffentliche Nachrichtenmeldung sachlich und vorsichtig. Trenne belegte Angaben von Vermutungen. Nenne mögliche Ortsangaben nur, wenn sie im Text ausdrücklich vorkommen. Erfinde keine Fakten und bewerte keine Personen. Titel: "+String(a.title||"").slice(0,1200)+"\nQuelle: "+String(a.domain||"").slice(0,180)+"\nZeit: "+dateOf(a)+"\nURL: "+(safeUrl(a.url)||"keine externe URL");
  const message={role:"user",content};
  if(imageFile){const dataUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||""));reader.onerror=()=>reject(new Error("Bilddatei konnte nicht gelesen werden."));reader.readAsDataURL(imageFile);});message.images=[dataUrl.split(",")[1]];}
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),90000);
  let r;try{r=await fetch(endpoint+"/api/chat",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({model,stream:false,messages:[{role:"system",content:"Du bist Friday, ein lokaler Analyseassistent. Sei transparent über Unsicherheit, keine Personenidentifikation und keine unbelegten Behauptungen."},message]}),signal:controller.signal});}finally{clearTimeout(timeout);}
  if(!r.ok)throw new Error("Ollama antwortet mit HTTP "+r.status+". Prüfe Modell, Dienst und lokale CORS-Freigabe.");
  const data=await r.json(),answer=data?.message?.content;
  if(typeof answer!=="string"||!answer.trim())throw new Error("Das Modell lieferte keinen lesbaren Analyse-Text.");
  $("video-ai-result").textContent=answer.trim();$("video-ai-status").textContent="Lokale Analyse abgeschlossen · Modell "+model+". Die Anfrage ging an "+endpoint+".";
 }catch(err){
  const msg=err.name==="AbortError"?"Zeitüberschreitung nach 90 Sekunden":err instanceof TypeError?"Verbindung fehlgeschlagen. Prüfe, ob Ollama läuft und ob OLLAMA_ORIGINS den Ursprung dieser Seite freigibt.":" "+err.message;
  $("video-ai-status").textContent="Lokale KI nicht erreichbar: "+msg;
  $("video-ai-result").textContent="Keine Analyse erstellt. Es wurden keine Daten an einen Cloud-Dienst übertragen.";
 }finally{$("video-ai-run").disabled=false;}
}
async function loadEonet(request){
 try{
  const u=new URL("https://eonet.gsfc.nasa.gov/api/v3/events/geojson");u.searchParams.set("status","open");u.searchParams.set("days","30");u.searchParams.set("limit","100");
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),18000);
  let r;try{r=await fetch(u.toString(),{headers:{Accept:"application/geo+json, application/json"},signal:controller.signal});}finally{clearTimeout(timeout);}
  if(request!==state.request)return;if(!r.ok)throw new Error("NASA EONET HTTP "+r.status);
  const data=await r.json();if(data.type!=="FeatureCollection"||!Array.isArray(data.features))throw new Error("NASA EONET lieferte kein GeoJSON-FeatureCollection-Format.");
  const features=data.features.filter(f=>f?.geometry?.type==="Point"&&Array.isArray(f.geometry.coordinates)&&Number.isFinite(f.geometry.coordinates[0])&&Number.isFinite(f.geometry.coordinates[1])&&Math.abs(f.geometry.coordinates[0])<=180&&Math.abs(f.geometry.coordinates[1])<=90);
  state.articles=features.map((f,index)=>{const p=f.properties||{},c=f.geometry.coordinates,cats=Array.isArray(p.categories)?p.categories.map(x=>x.title||x.id).filter(Boolean):[];const src=Array.isArray(p.sources)&&p.sources[0]?p.sources[0].url:"";return {url:"eonet:"+String(p.id||f.id||index),title:String(p.title||"NASA-Naturereignis").slice(0,220),domain:"NASA EONET",_isoDate:p.date||null,sourceUrl:safeUrl(src),_eonet:{coordinates:c,category:cats.join(", ")||"Naturereignis",description:String(p.description||"").slice(0,900)}};});
  state.selectedUrl=null;renderNews();$("video-feed-state").textContent="NASA EONET · GEOREFERENZIERT";$("video-selected-title").textContent="NASA EONET · AKTIVE NATUREREIGNISSE";$("video-selected-text").textContent="Offene, kuratierte Naturereignisse der letzten 30 Tage. Nur Datensätze mit gültiger GeoJSON-Punktgeometrie werden in dieser Liste gezeigt.";
 }catch(err){
  if(request!==state.request)return;$("video-feed-state").textContent="NASA EONET NICHT ERREICHBAR";$("video-events").innerHTML='<div class="video-error">NASA EONET konnte nicht geladen werden ('+esc(err.name==="AbortError"?"Zeitüberschreitung":err.message)+'). Keine Beispieldaten werden angezeigt.</div>';$("video-feed-list").innerHTML="";$("video-count").textContent="0";$("video-sources").textContent="0";$("video-selected-title").textContent="NASA EONET NICHT VERFÜGBAR";$("video-selected-text").textContent="Die Ereignisliste bleibt leer, bis die öffentliche NASA-Quelle wieder erreichbar ist.";$("video-ticker-text").textContent="Keine NASA-EONET-Ereignisse verfügbar.";
 }finally{if(request===state.request)state.loading=false;}
}

async function loadGdacs(request){
 try{
  const now=new Date(),from=new Date(now.getTime()-30*86400000),iso=d=>d.toISOString().slice(0,10);
  const u=new URL("https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH");
  u.searchParams.set("eventlist","EQ;TC;FL;VO;WF;DR");u.searchParams.set("fromdate",iso(from));u.searchParams.set("todate",iso(now));u.searchParams.set("alertlevel","green;orange;red");
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),18000);
  let r;try{r=await fetch(u.toString(),{headers:{Accept:"application/geo+json, application/json"},signal:controller.signal});}finally{clearTimeout(timeout);}
  if(request!==state.request)return;
  if(!r.ok)throw new Error("GDACS HTTP "+r.status);
  const data=await r.json();
  if(data.type!=="FeatureCollection"||!Array.isArray(data.features))throw new Error("GDACS lieferte keine GeoJSON-FeatureCollection.");
  const features=data.features.filter(f=>f?.geometry?.type==="Point"&&Array.isArray(f.geometry.coordinates)&&Number.isFinite(f.geometry.coordinates[0])&&Number.isFinite(f.geometry.coordinates[1])&&Math.abs(f.geometry.coordinates[0])<=180&&Math.abs(f.geometry.coordinates[1])<=90);
  state.articles=features.slice(0,100).map((f,index)=>{
   const p=f.properties||{},c=f.geometry.coordinates,type=String(p.eventtype||p.eventType||p.type||"Ereignis").toUpperCase(),alert=String(p.alertlevel||p.alertLevel||p.alert||"unbekannt").toLowerCase();
   const title=p.name||p.eventname||p.title||("GDACS "+type+" · "+(p.country||p.countryname||"Ort nicht angegeben"));
   const date=p.fromdate||p.todate||p.date||null;
   return {url:"gdacs:"+String(p.eventid||p.eventID||index),title:String(title).replace(/<[^>]*>/g," ").slice(0,220),domain:"GDACS · "+alert.toUpperCase(),_isoDate:date,_gdacs:{coordinates:c,type,alert,country:String(p.country||p.countryname||""),eventId:p.eventid||p.eventID||null}};
  });
  state.selectedUrl=null;renderNews();$("video-feed-state").textContent="GDACS · GEOREFERENZIERT";
  $("video-selected-title").textContent="GDACS · KATASTROPHENWARNUNGEN";
  $("video-selected-text").textContent="Öffentliche GDACS-Warnungen der letzten 30 Tage. Ereignistypen: Erdbeben, tropische Wirbelstürme, Überschwemmungen, Vulkane, Waldbrände und Dürren. Wähle einen Eintrag für Kartensprung und Warnstufe.";
 }catch(err){
  if(request!==state.request)return;
  $("video-feed-state").textContent="GDACS NICHT ERREICHBAR";
  $("video-events").innerHTML='<div class="video-error">GDACS konnte nicht geladen werden ('+esc(err.name==="AbortError"?"Zeitüberschreitung":err.message)+'). Keine Beispieldaten werden angezeigt.</div>';
  $("video-feed-list").innerHTML="";$("video-count").textContent="0";$("video-sources").textContent="0";
  $("video-selected-title").textContent="GDACS-DATEN NICHT VERFÜGBAR";$("video-selected-text").textContent="Die Ereignisliste bleibt leer, bis die offizielle GDACS-Quelle wieder erreichbar ist.";
  $("video-ticker-text").textContent="Keine GDACS-Warnungen verfügbar.";
 }finally{if(request===state.request)state.loading=false;}
}

async function loadQuakes(request){
 try{
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000);
  let r;try{r=await fetch("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_week.geojson",{headers:{Accept:"application/geo+json"},signal:controller.signal});}finally{clearTimeout(timeout);}
  if(request!==state.request)return;
  if(!r.ok)throw new Error("USGS HTTP "+r.status);
  const data=await r.json();
  if(data.type!=="FeatureCollection"||!Array.isArray(data.features))throw new Error("Ungültiges GeoJSON-Format");
  state.articles=data.features.filter(f=>f?.geometry?.type==="Point"&&Array.isArray(f.geometry.coordinates)&&Number.isFinite(f.geometry.coordinates[0])&&Number.isFinite(f.geometry.coordinates[1])).slice(0,100).map(f=>{
   const p=f.properties||{},coords=f.geometry.coordinates;
   return {url:safeUrl(p.url)||("https://earthquake.usgs.gov/earthquakes/eventpage/"+encodeURIComponent(f.id)),title:(p.place||"Erdbeben")+" · Magnitude "+(Number.isFinite(p.mag)?p.mag:"unbekannt"),domain:"USGS",seendate:p.time?new Date(p.time).toISOString().replace(/[-:TZ.]/g,"").slice(0,14):"",_quake:{coordinates:coords,mag:p.mag,time:p.time}};
  });
  state.selectedUrl=null;renderNews();
  $("video-feed-state").textContent="USGS · GEOREFERENZIERT";
  $("video-selected-title").textContent="USGS · ERDBEBEN";
  $("video-selected-text").textContent="USGS liefert für diese Ereignisse Koordinaten. Wähle einen Eintrag, um die Kartenansicht auf das Ereignis zu setzen.";
 }catch(err){
  if(request!==state.request)return;
  $("video-feed-state").textContent="USGS NICHT ERREICHBAR";
  $("video-events").innerHTML='<div class="video-error">USGS-Daten konnten nicht geladen werden ('+esc(err.name==="AbortError"?"Zeitüberschreitung":err.message)+'). Keine Beispieldaten werden angezeigt.</div>';
  $("video-feed-list").innerHTML="";$("video-count").textContent="0";$("video-sources").textContent="0";
  $("video-selected-title").textContent="USGS-DATEN NICHT VERFÜGBAR";
  $("video-selected-text").textContent="Die Ereignisliste bleibt leer, bis die öffentliche USGS-Quelle wieder erreichbar ist.";
  $("video-ticker-text").textContent="Keine USGS-Ereignisse verfügbar.";
 }finally{if(request===state.request)state.loading=false;}
}
window.FridayVideo=Object.freeze({version:"0.2.0",refresh:()=>loadNews(),analyzeSelected:()=>runLocalAiAnalysis(),getSelected:()=>{const a=state.articles[selectedIndex()];return a?{title:String(a.title||""),source:String(a.domain||""),topic:state.topic}:null;},getEvents:()=>state.articles.slice()});
function start(){if(!addShell())return;loadNews();setInterval(()=>{if(!document.hidden&&!state.loading)loadNews();},300000);}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
})();