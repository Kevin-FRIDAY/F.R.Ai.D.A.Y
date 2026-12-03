// Friday Geo-Karte (v2.10.0) – aus friday-beitraege PR #2 (MIT). Öffentliche Karten/Daten + eigene Markierungen.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const start = [52.52, 13.405];
  const map = L.map("map", { zoomControl: false, preferCanvas: true }).setView(start, 11);
  const layerDefs = {
    satellite: () => L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "Tiles © Esri — Sources: Esri, Maxar, Earthstar Geographics, and the GIS User Community" }),
    streets: () => L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap contributors" }),
    terrain: () => L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", { maxZoom: 17, attribution: "© OpenTopoMap (CC-BY-SA) · © OpenStreetMap contributors" })
  };
  let baseName = "satellite";
  let baseLayer = layerDefs[baseName]().addTo(map);
  let historyLayer = null, quakeLayer = null, quakeEnabled = false;
  let markers = [], pendingMarker = false, measureMode = false, measurementPoints = [], measurementLine = null, measurementDots = [], compareA = null, compareB = null;
  let compareLayerA = null, compareLayerB = null, compareHistoryLayer = null, syncing = false, globeInstance = null;
  let selected = { lat: start[0], lng: start[1] };

  // Eigene Markierungen lokal im Browser behalten (kein Cloud-Dienst, keine Übertragung).
  const SPEICHER = "friday_geo_markers";
  function speichereMarker(){
    try{ localStorage.setItem(SPEICHER, JSON.stringify(markers.slice(0,500).map(m=>({lat:m.lat,lng:m.lng,label:m.label})))); }catch{}
  }
  function ladeGespeicherte(){
    try{
      const roh = JSON.parse(localStorage.getItem(SPEICHER) || "[]");
      if(!Array.isArray(roh)) return 0;
      let n = 0;
      for(const m of roh.slice(0,500)){
        if(!m || !Number.isFinite(m.lat) || !Number.isFinite(m.lng) || m.lat < -90 || m.lat > 90 || m.lng < -180 || m.lng > 180) continue;
        addMarker(m.lat, m.lng, (typeof m.label === "string" && m.label) ? m.label : "Gespeicherte Markierung", {silent:true});
        n++;
      }
      return n;
    }catch{ return 0; }
  }

  function coords(lat,lng){return lat.toFixed(5)+"° "+(lat>=0?"N":"S")+"  /  "+lng.toFixed(5)+"° "+(lng>=0?"E":"W");}
  function selectPoint(lat,lng,label){
    selected={lat,lng};$("coord").textContent=coords(lat,lng);
    $("place-name").textContent=label||"Kartenposition ausgewählt";
    $("coords-footer").textContent=lat.toFixed(4)+" / "+lng.toFixed(4);
    window.dispatchEvent(new CustomEvent("friday:geo-selection",{detail:{lat,lng,label:label||"Kartenposition ausgewählt"}}));
  }
  function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
  function addMarker(lat,lng,label="Eigene Markierung",options={}){
    const safeLabel=String(label).slice(0,100);
    const marker=L.marker([lat,lng]).addTo(map).bindPopup("<b>"+escapeHtml(safeLabel)+"</b><br>"+coords(lat,lng));
    markers.push({marker,lat,lng,label:safeLabel});
    speichereMarker();
    if(!options.silent){
      selectPoint(lat,lng,safeLabel);renderMarkers();
      window.dispatchEvent(new CustomEvent("friday:geo-marker-added",{detail:{lat,lng,label:safeLabel}}));
    }
  }
  function renderMarkers(){
    $("marker-count").textContent=markers.length;
    $("marker-list").innerHTML=markers.length?markers.map((m,i)=>'<div class="marker-item"><span><b>'+escapeHtml(m.label)+'</b><br><small>'+m.lat.toFixed(4)+', '+m.lng.toFixed(4)+'</small></span><button data-remove="'+i+'" aria-label="Markierung entfernen">ENTFERNEN</button></div>').join(""):'<div class="empty">Noch keine Markierungen. Klicke auf die Karte oder auf „Markierung“.</div>';
    $("marker-list").querySelectorAll("[data-remove]").forEach(btn=>btn.addEventListener("click",()=>{const item=markers.splice(Number(btn.dataset.remove),1)[0];map.removeLayer(item.marker);speichereMarker();renderMarkers();}));
    $("marker-list").querySelectorAll(".marker-item").forEach((item)=>item.addEventListener("click",(e)=>{
      if(e.target.closest("[data-remove]"))return;
      const m=markers[Array.prototype.indexOf.call(item.parentNode.children,item)];
      if(!m)return;
      map.flyTo([m.lat,m.lng],Math.max(map.getZoom(),14));
      selectPoint(m.lat,m.lng,m.label);
    }));
  }
  function setBase(target,name){
    if(target.hasLayer(target===map?baseLayer:(target===compareA?compareLayerA:compareLayerB))) target.removeLayer(target===map?baseLayer:(target===compareA?compareLayerA:compareLayerB));
    const next=layerDefs[name]();
    next.addTo(target);
    if(target===map){baseLayer=next;baseName=name;}
    else if(target===compareA)compareLayerA=next;else compareLayerB=next;
  }
  function makeHistoryLayer(date){
    return L.tileLayer.wms("https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi",{
      layers:"MODIS_Terra_CorrectedReflectance_TrueColor",format:"image/png",
      transparent:true,version:"1.1.1",srs:"EPSG:3857",time:date,uppercase:true,
      attribution:"NASA GIBS · MODIS Terra Corrected Reflectance"
    });
  }
  function applyHistory(){
    const date=$("history-date").value;
    if(!date){$("history-note").textContent="Bitte ein Datum auswählen.";return;}
    if(date>new Date().toISOString().slice(0,10)){$("history-note").textContent="Das Datum darf nicht in der Zukunft liegen.";return;}
    if(historyLayer)map.removeLayer(historyLayer);
    historyLayer=makeHistoryLayer(date).setOpacity(Number($("history-opacity").value)/100).addTo(map);
    $("history-note").textContent="NASA GIBS · MODIS Terra True Color · Datum angefordert: "+date+". Das Produkt kann auf den nächsten verfügbaren Aufnahmetag springen; Wolken und begrenzte Detailauflösung sind möglich.";
    $("map-status").textContent="NASA HISTORISCHE EBENE · "+date;
    if(compareB){if(compareHistoryLayer)compareB.removeLayer(compareHistoryLayer);compareHistoryLayer=makeHistoryLayer(date).setOpacity(Number($("history-opacity").value)/100).addTo(compareB);}
  }

  map.on("click",e=>{
    selectPoint(e.latlng.lat,e.latlng.lng);
    if(measureMode){
      measurementPoints.push(e.latlng);
      measurementDots.push(L.circleMarker(e.latlng,{radius:4,color:"#ff8a32",fillColor:"#ff8a32",fillOpacity:1}).addTo(map));
      if(measurementLine)map.removeLayer(measurementLine);
      measurementLine=L.polyline(measurementPoints,{color:"#ff8a32",weight:3,dashArray:"7 6"}).addTo(map);
      let metres=0;for(let i=1;i<measurementPoints.length;i++)metres+=measurementPoints[i-1].distanceTo(measurementPoints[i]);
      const distance=metres>=1000?(metres/1000).toFixed(2)+" km":Math.round(metres)+" m";
      $("measure-result").textContent=distance+" · "+measurementPoints.length+" Punkte";
      return;
    }
    if(pendingMarker){addMarker(e.latlng.lat,e.latlng.lng);pendingMarker=false;$("add-marker").textContent="＋ MARKIERUNG";$("map-status").textContent="MARKIERUNG GESETZT";}
  });
  document.querySelectorAll('input[name="basemap"]').forEach(input=>input.addEventListener("change",()=>{setBase(map,input.value);$("map-status").textContent="EBENENANSICHT: "+input.value.toUpperCase();}));
  $("zoom-in").onclick=()=>map.zoomIn();$("zoom-out").onclick=()=>map.zoomOut();
  $("reset-view").onclick=()=>map.setView(start,11);
  $("add-marker").onclick=()=>{measureMode=false;$("measure-toggle").classList.remove("active");pendingMarker=!pendingMarker;$("add-marker").textContent=pendingMarker?"KARTE ANKLICKEN":"＋ MARKIERUNG";$("map-status").textContent=pendingMarker?"POSITION FÜR MARKER WÄHLEN":"KARTENANSICHT";};
  $("measure-toggle").onclick=()=>{pendingMarker=false;$("add-marker").textContent="＋ MARKIERUNG";measureMode=!measureMode;$("measure-toggle").classList.toggle("active",measureMode);$("map-status").textContent=measureMode?"MESSMODUS: PUNKTE AUF DER KARTE SETZEN":"KARTENANSICHT";};
  $("measure-clear").onclick=()=>{if(measurementLine)map.removeLayer(measurementLine);measurementDots.forEach(dot=>map.removeLayer(dot));measurementLine=null;measurementDots=[];measurementPoints=[];$("measure-result").textContent="Messmodus aus · 0 Punkte";};
  $("clear-markers").onclick=()=>{markers.forEach(m=>map.removeLayer(m.marker));markers=[];speichereMarker();renderMarkers();};
  $("search-form").addEventListener("submit",async e=>{
    e.preventDefault();const q=$("place-search").value.trim();if(!q)return;
    $("map-status").textContent="SUCHE LÄUFT …";
    try{
      const url="https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q="+encodeURIComponent(q);
      const res=await fetch(url,{headers:{Accept:"application/json"}});if(!res.ok)throw new Error("Suchdienst antwortet nicht");
      const data=await res.json();if(!data.length)throw new Error("Kein Ort gefunden");
      const p=data[0],lat=Number(p.lat),lng=Number(p.lon);
      map.setView([lat,lng],Math.max(map.getZoom(),14));selectPoint(lat,lng,p.display_name);
      L.circleMarker([lat,lng],{radius:7,color:"#53b9e8",fillColor:"#53b9e8",fillOpacity:.9}).addTo(map).bindPopup(escapeHtml(p.display_name)).openPopup();
      $("map-status").textContent="ORT GEFUNDEN";
    }catch(err){$("map-status").textContent=err.message.toUpperCase();}
  });
  $("locate").onclick=()=>{if(!navigator.geolocation){$("map-status").textContent="STANDORT NICHT VERFÜGBAR";return;}navigator.geolocation.getCurrentPosition(pos=>{const {latitude,longitude}=pos.coords;map.setView([latitude,longitude],15);selectPoint(latitude,longitude,"Eigener Gerätestandort");},()=>{$("map-status").textContent="STANDORT NICHT FREIGEGEBEN";},{enableHighAccuracy:false,timeout:10000});};
  $("history-apply").onclick=applyHistory;
  $("history-off").onclick=()=>{if(historyLayer)map.removeLayer(historyLayer);historyLayer=null;if(compareHistoryLayer&&compareB)compareB.removeLayer(compareHistoryLayer);compareHistoryLayer=null;$("history-note").textContent="Historische NASA-Ebene deaktiviert.";};
  $("history-opacity").addEventListener("input",()=>{const v=Number($("history-opacity").value);$("opacity-value").textContent=v+" %";if(historyLayer)historyLayer.setOpacity(v/100);if(compareHistoryLayer)compareHistoryLayer.setOpacity(v/100);});


  let infrastructureLayer=null,infrastructureEnabled=false;
  async function toggleInfrastructure(){
    if(infrastructureEnabled){
      if(infrastructureLayer)map.removeLayer(infrastructureLayer);
      infrastructureEnabled=false;$("infra-switch").textContent="AUS";$("infra-switch").classList.remove("on");
      $("infra-note").textContent="Infrastruktur-Ebene ausgeblendet.";return;
    }
    const bounds=map.getBounds();
    if(map.getZoom()<9){$("infra-note").textContent="Bitte näher heranzoomen (Zoomstufe 9 oder höher), damit die Abfrage klein und zuverlässig bleibt.";return;}
    $("infra-note").textContent="Öffentliche OSM-Infrastrukturdaten werden für den sichtbaren Kartenausschnitt geladen …";
    $("infra-switch").textContent="…";
    const bbox=[bounds.getSouth(),bounds.getWest(),bounds.getNorth(),bounds.getEast()].map(v=>v.toFixed(5)).join(",");
    const query='[out:json][timeout:25];(node["aeroway"="aerodrome"]('+bbox+');way["aeroway"="aerodrome"]('+bbox+');relation["aeroway"="aerodrome"]('+bbox+');node["railway"~"station|halt"]('+bbox+');way["railway"~"station|halt"]('+bbox+');node["power"~"plant|substation"]('+bbox+');way["power"~"plant|substation"]('+bbox+'););out center tags;';
    try{
      const response=await fetch("https://overpass-api.de/api/interpreter",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded;charset=UTF-8"},body:"data="+encodeURIComponent(query)});
      if(!response.ok)throw new Error("Overpass antwortet nicht (HTTP "+response.status+").");
      const data=await response.json(),elements=(data.elements||[]).slice(0,1200);
      infrastructureLayer=L.layerGroup();
      let count=0;
      elements.forEach(el=>{
        const lat=el.lat??el.center?.lat,lng=el.lon??el.center?.lon,t=el.tags||{};
        if(!Number.isFinite(lat)||!Number.isFinite(lng))return;
        const isAirport=t.aeroway==="aerodrome",isRail=!!t.railway,isPower=!!t.power;
        const category=isAirport?"Flughafen":isRail?"Bahnhof":"Energieanlage";
        const title=t.name||t["name:en"]||category;
        const color=isAirport?"#ff8a32":isRail?"#55b9e8":"#76d49b";
        const marker=L.circleMarker([lat,lng],{radius:6,color,fillColor:color,fillOpacity:.85,weight:1});
        marker.bindPopup("<b>"+escapeHtml(title)+"</b><br>"+category+"<br>"+lat.toFixed(5)+", "+lng.toFixed(5)+"<br><small>OpenStreetMap · öffentliche Kartendaten</small>");
        infrastructureLayer.addLayer(marker);count++;
      });
      infrastructureLayer.addTo(map);infrastructureEnabled=true;
      $("infra-switch").textContent="AN";$("infra-switch").classList.add("on");
      $("infra-note").textContent=count+" Objekte im sichtbaren Ausschnitt. Quelle: OpenStreetMap / Overpass. Erfassung ist community-basiert und kann unvollständig sein.";
    }catch(err){$("infra-switch").textContent="LADEN";$("infra-note").textContent="Infrastruktur nicht verfügbar: "+err.message;}
  }
  $("infrastructure").onclick=toggleInfrastructure;

  async function toggleQuakes(){
    if(quakeEnabled){if(quakeLayer)map.removeLayer(quakeLayer);quakeLayer=null;quakeEnabled=false;$("quake-switch").textContent="AUS";$("quake-switch").classList.remove("on");$("quake-note").textContent="Overlay deaktiviert.";return;}
    $("quake-note").textContent="USGS-Ereignisdaten werden geladen …";
    try{
      const response=await fetch("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_week.geojson");if(!response.ok)throw new Error("USGS derzeit nicht erreichbar");
      const geo=await response.json();
      quakeLayer=L.geoJSON(geo,{pointToLayer:(feature,latlng)=>L.circleMarker(latlng,{radius:Math.max(4,Math.min(11,(feature.properties.mag??0)*2)),color:"#ff8a32",fillColor:"#ff8a32",fillOpacity:.65,weight:1}),onEachFeature:(feature,layer)=>{const p=feature.properties;layer.bindPopup("<b>"+escapeHtml(p.place||"Erdbeben")+"</b><br>Magnitude: "+(p.mag!=null?p.mag:"keine Angabe")+"<br>"+new Date(p.time).toLocaleString("de-DE"));}}).addTo(map);
      quakeEnabled=true;$("quake-switch").textContent="AN";$("quake-switch").classList.add("on");$("quake-note").textContent=geo.features.length+" öffentliche Ereignisse · USGS · letzte 7 Tage.";
    }catch(err){$("quake-note").textContent=err.message;}
  }
  $("earthquakes").onclick=toggleQuakes;

  function setupCompare(){
    $("compare-wrap").hidden=false;
    if(compareA){compareA.invalidateSize();compareB.invalidateSize();return;}
    compareA=L.map("compare-map-a",{zoomControl:true,attributionControl:true}).setView(map.getCenter(),map.getZoom());
    compareB=L.map("compare-map-b",{zoomControl:true,attributionControl:true}).setView(map.getCenter(),map.getZoom());
    compareLayerA=layerDefs.satellite().addTo(compareA);
    compareLayerB=layerDefs.streets().addTo(compareB);
    if(historyLayer){compareHistoryLayer=makeHistoryLayer($("history-date").value).setOpacity(Number($("history-opacity").value)/100).addTo(compareB);}
    const sync=(source,target)=>{
      const a=source.getCenter(),b=target.getCenter();
      if(Math.abs(a.lat-b.lat)>0.000001||Math.abs(a.lng-b.lng)>0.000001||source.getZoom()!==target.getZoom())
        target.setView(a,source.getZoom(),{animate:false});
    };
    compareA.on("moveend",()=>sync(compareA,compareB));compareB.on("moveend",()=>sync(compareB,compareA));
    map.on("moveend",()=>{if(!compareA)return;sync(map,compareA);sync(map,compareB);});
    $("compare-layer-a").onchange=e=>setBase(compareA,e.target.value);
    $("compare-layer-b").onchange=e=>setBase(compareB,e.target.value);
    $("compare-map-a").addEventListener("dblclick",()=>compareA.invalidateSize());
    $("compare-map-b").addEventListener("dblclick",()=>compareB.invalidateSize());
    setTimeout(()=>{compareA.invalidateSize();compareB.invalidateSize();},100);
  }
  $("toggle-compare").onclick=setupCompare;
  $("close-compare").onclick=()=>{$("compare-wrap").hidden=true;};

  function openGlobe(){
    $("globe-modal").hidden=false;
    if(globeInstance){globeInstance.width($("globe-view").clientWidth).height($("globe-view").clientHeight);return;}
    if(typeof Globe!=="function"){$("globe-view").textContent="3D-Globus konnte nicht geladen werden. Bitte Internetverbindung prüfen.";return;}
    globeInstance=Globe()($("globe-view"))
      .globeImageUrl("https://cdn.jsdelivr.net/npm/three-globe@2.45.7/example/img/earth-blue-marble.jpg")
      .bumpImageUrl("https://cdn.jsdelivr.net/npm/three-globe@2.45.7/example/img/earth-topology.png")
      .backgroundImageUrl("https://cdn.jsdelivr.net/npm/three-globe@2.45.7/example/img/night-sky.png")
      .showAtmosphere(true).atmosphereColor("#4b9bd1").atmosphereAltitude(0.18)
      .pointOfView({lat:selected.lat,lng:selected.lng,altitude:2.2},900);
    globeInstance.controls().autoRotate=true;globeInstance.controls().autoRotateSpeed=0.35;
    window.addEventListener("resize",()=>{if(globeInstance)globeInstance.width($("globe-view").clientWidth).height($("globe-view").clientHeight);});
  }
  $("show-globe").onclick=openGlobe;
  $("close-globe").onclick=()=>$("globe-modal").hidden=true;


  function downloadText(filename,text,mime){
    const blob=new Blob([text],{type:mime}),url=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
  }
  $("export-geojson").onclick=()=>{
    const featureCollection={type:"FeatureCollection",features:markers.map(m=>({type:"Feature",geometry:{type:"Point",coordinates:[m.lng,m.lat]},properties:{label:m.label,source:"FRIDAY Überwachung eigene Markierung"}}))};
    downloadText("friday-markierungen.geojson",JSON.stringify(featureCollection,null,2),"application/geo+json");
  };
  $("import-geojson").onclick=()=>$("geojson-file").click();
  $("geojson-file").addEventListener("change",async e=>{
    const file=e.target.files&&e.target.files[0];if(!file)return;
    try{
      if(file.size>2*1024*1024)throw new Error("Datei zu groß (maximal 2 MB).");
      const data=JSON.parse(await file.text());
      const features=data.type==="FeatureCollection"?data.features:(data.type==="Feature"?[data]:[]);
      if(!Array.isArray(features)||!features.length)throw new Error("Keine GeoJSON-Features gefunden.");
      let count=0,lastPoint=null;
      for(const feature of features.slice(0,500)){
        const g=feature&&feature.geometry;
        if(!g||g.type!=="Point"||!Array.isArray(g.coordinates))continue;
        const [lng,lat]=g.coordinates;
        if(!Number.isFinite(lat)||!Number.isFinite(lng)||lat < -90||lat>90||lng < -180||lng>180)continue;
        const raw=feature.properties&&feature.properties.label;
        addMarker(lat,lng,typeof raw==="string"?raw:"Importierte Markierung",{silent:true});
        lastPoint={lat,lng};count++;
      }
      if(!count)throw new Error("Keine gültigen Punkt-Markierungen enthalten.");
      speichereMarker();
      renderMarkers();
      if(lastPoint)selectPoint(lastPoint.lat,lastPoint.lng,"Letzte importierte Markierung");
      window.dispatchEvent(new CustomEvent("friday:geo-markers-imported",{detail:{count}}));
      const skipped=features.length>500?" · weitere Features wegen des 500-Punkte-Limits ausgelassen":"";
      $("map-status").textContent=count+" GEOJSON-MARKER IMPORTIERT"+skipped;
    }catch(err){$("map-status").textContent=("GEOJSON: "+err.message).toUpperCase();}
    e.target.value="";
  });

  const imageUrls={before:null,after:null};
  function updateLocalImage(side,file){
    if(imageUrls[side])URL.revokeObjectURL(imageUrls[side]);
    imageUrls[side]=null;
    if(!file){$("preview-"+side).removeAttribute("src");return;}
    if(!["image/jpeg","image/png","image/webp"].includes(file.type))throw new Error("Nur JPG, PNG oder WebP erlaubt.");
    if(file.size>15*1024*1024)throw new Error("Bild zu groß (maximal 15 MB).");
    imageUrls[side]=URL.createObjectURL(file);$("preview-"+side).src=imageUrls[side];
  }
  ["before","after"].forEach(side=>$("image-"+side).addEventListener("change",e=>{
    try{updateLocalImage(side,e.target.files&&e.target.files[0]);}
    catch(err){e.target.value="";$("image-note").textContent=err.message;}
    const ready=!!imageUrls.before||!!imageUrls.after;
    $("image-compare").hidden=!ready;
    if(ready)$("image-note").textContent="Lokaler Sichtvergleich. Die Bilddateien verlassen diesen Browser nicht; unterschiedliche Maßstäbe, Blickwinkel und Aufnahmezeiten beachten.";
  }));
  $("clear-images").onclick=()=>{
    ["before","after"].forEach(side=>{if(imageUrls[side])URL.revokeObjectURL(imageUrls[side]);imageUrls[side]=null;$("image-"+side).value="";$("preview-"+side).removeAttribute("src");});
    $("image-compare").hidden=true;$("image-note").textContent="Bilder entfernt. Dateien wurden nicht hochgeladen.";
  };

  // Stable integration surface for the native Friday shell / WebView.
  window.FridayGeo=Object.freeze({
    version:"0.4.0",
    setView(lat,lng,zoom=13){
      if(!Number.isFinite(lat)||!Number.isFinite(lng)||lat < -90||lat>90||lng < -180||lng>180)return false;
      map.setView([lat,lng],Math.max(2,Math.min(19,Number(zoom)||13)));
      selectPoint(lat,lng,"Von Friday ausgewählte Position");return true;
    },
    addMarker(lat,lng,label){
      if(!Number.isFinite(lat)||!Number.isFinite(lng)||lat < -90||lat>90||lng < -180||lng>180)return false;
      addMarker(lat,lng,typeof label==="string"?label.slice(0,100):"Friday-Markierung");return true;
    },
    clearMarkers(){
      markers.forEach(m=>map.removeLayer(m.marker));markers=[];speichereMarker();renderMarkers();
    },
    getSelection(){return {...selected};},
    // v3.8.0 Gebiets-Wache: eigene Gebiete (GeoJSON-Polygone) und Treffer auf dieser Karte zeigen.
    showAreas(areas,punkte){
      try{
        if(window.__gwLayer)map.removeLayer(window.__gwLayer);
        const g=L.featureGroup();
        (Array.isArray(areas)?areas:[]).forEach(a=>{if(!a||!a.geometry)return;
          L.geoJSON(a.geometry,{style:{color:a.enabled===false?"#8a96a3":"#ff8a32",weight:2,fillOpacity:.08,dashArray:a.enabled===false?"6 6":null}})
            .bindTooltip(String(a.name||"Gebiet").slice(0,60)).addTo(g);});
        (Array.isArray(punkte)?punkte:[]).slice(0,300).forEach(p=>{if(!Array.isArray(p.point))return;
          L.circleMarker([p.point[1],p.point[0]],{radius:5,color:"#ff4d6d",weight:1,fillOpacity:.8}).bindTooltip(String(p.title||"").slice(0,90)).addTo(g);});
        g.addTo(map);window.__gwLayer=g;return true;
      }catch{return false;}
    },
    fitAreas(){try{const b=window.__gwLayer&&window.__gwLayer.getBounds();if(b&&b.isValid())map.fitBounds(b,{padding:[20,20]});return true;}catch{return false;}},
    getBounds(){const b=map.getBounds();return [b.getSouth(),b.getWest(),b.getNorth(),b.getEast()].map(x=>Math.round(x*1e4)/1e4);}
  });
  window.dispatchEvent(new CustomEvent("friday:geo-ready",{detail:{version:window.FridayGeo.version,capabilities:["map","markers","selection","geojson","imagery-compare","gespeicherte-markierungen"]}}));
  function clock(){$("clock").textContent=new Date().toISOString().slice(11,19)+" UTC";}
  clock();setInterval(clock,1000);
  const geladen=ladeGespeicherte();
  if(!geladen)renderMarkers();
  $("map-status").textContent=geladen?geladen+" GESPEICHERTE MARKIERUNGEN GELADEN":"SATELLITENKARTENEBENE AKTIV";
})();