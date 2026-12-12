/* FRIDAY WebView bridge adapter. No credentials or article contents are sent to the host. */
(() => {
  "use strict";
  const send = (type, detail = {}) => {
    const message = { channel: "friday-ueberwachung-2", version: "1.0.0", type, detail };
    window.dispatchEvent(new CustomEvent("friday:host-event", { detail: message }));
    try {
      const handler = window.webkit?.messageHandlers?.friday;
      if (handler?.postMessage) { handler.postMessage(message); return; }
      if (window.FridayAndroid?.postMessage) { window.FridayAndroid.postMessage(JSON.stringify(message)); return; }
      const targetOrigin = window.FRIdayHostOrigin;
      if (window.parent !== window && typeof targetOrigin === "string" && targetOrigin.startsWith("https://")) {
        window.parent.postMessage(message, targetOrigin);
      }
    } catch (error) {
      window.dispatchEvent(new CustomEvent("friday:bridge-error", { detail: { message: String(error?.message || error) } }));
    }
  };

  window.addEventListener("friday:geo-selection", event => {
    const d = event.detail || {};
    if (Number.isFinite(d.lat) && Number.isFinite(d.lng)) {
      send("geo-selection", { lat: d.lat, lng: d.lng, label: String(d.label || "").slice(0, 100) });
    }
  });
  window.addEventListener("friday:geo-marker-added", event => {
    const d = event.detail || {};
    if (Number.isFinite(d.lat) && Number.isFinite(d.lng)) {
      send("geo-marker-added", { lat: d.lat, lng: d.lng, label: String(d.label || "").slice(0, 100) });
    }
  });

  window.FridaySurveillanceBridge = Object.freeze({
    version: "1.0.0",
    setLocation(lat, lng, zoom = 13) { return window.FridayGeo?.setView(lat, lng, zoom) || false; },
    addMarker(lat, lng, label = "FRIDAY") { return window.FridayGeo?.addMarker(lat, lng, label) || false; },
    clearMarkers() { window.FridayGeo?.clearMarkers(); },
    refresh() { window.FridayVideo?.refresh?.(); },
    analyzeSelected() { window.FridayVideo?.analyzeSelected?.(); },
    getSelected() { return window.FridayVideo?.getSelected?.() || null; }
  });

  window.addEventListener("message", event => {
    const allowed = window.FRIdayHostOrigin;
    if (typeof allowed !== "string" || event.origin !== allowed || !event.data || event.data.channel !== "friday-host") return;
    const d = event.data;
    if (d.type === "set-location" && Number.isFinite(d.lat) && Number.isFinite(d.lng)) {
      window.FridaySurveillanceBridge.setLocation(d.lat, d.lng, d.zoom);
    } else if (d.type === "refresh") {
      window.FridaySurveillanceBridge.refresh();
    }
  });
})();
