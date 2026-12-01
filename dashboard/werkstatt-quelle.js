(() => {
  "use strict";
  const box = document.getElementById("werkstatt");
  const form = document.getElementById("werkstatt-form");
  if (!box || !form || box.querySelector("#werkstatt-quelle")) return;

  const panel = document.createElement("div");
  panel.id = "werkstatt-quelle";
  panel.style.cssText = "position:absolute;z-index:8;top:66px;right:18px;max-width:min(390px,calc(100% - 36px));padding:12px 14px;border:1px solid rgba(255,138,30,.42);border-radius:14px;background:rgba(5,12,20,.9);backdrop-filter:blur(16px);color:#eef4fa;font:13px/1.45 -apple-system,BlinkMacSystemFont,sans-serif;box-shadow:0 10px 35px #0008";
  panel.innerHTML = '<div style="font-weight:750;letter-spacing:.08em;color:#ffad55;margin-bottom:5px">VIDEO & ZEICHNUNGEN → 3D</div><div style="opacity:.8;margin-bottom:9px">Lade ein Video oder bis zu 8 Bilder/Ansichten hoch. Friday analysiert die Ansichten und baut daraus ein drehbares 3D-Modell.</div><input id="werkstatt-quelle-dateien" type="file" accept="image/*,video/*" multiple style="display:none"><button id="werkstatt-quelle-waehlen" type="button" class="werkstatt-go" style="width:100%">＋ Video / Zeichnung auswählen</button><div id="werkstatt-quelle-status" role="status" style="margin-top:7px;opacity:.85">Die Videoframes werden lokal im Browser extrahiert.</div>';
  box.insertBefore(panel, form);
  const input = panel.querySelector("#werkstatt-quelle-dateien");
  const choose = panel.querySelector("#werkstatt-quelle-waehlen");
  const status = panel.querySelector("#werkstatt-quelle-status");
  const setStatus = (s) => { status.textContent = s; };

  function loadMedia(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      if (file.type.startsWith("image/")) {
        const img = new Image();
        img.onload = () => resolve({ kind: "image", media: img, url });
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Bild konnte nicht geöffnet werden: " + file.name)); };
        img.src = url;
      } else if (file.type.startsWith("video/")) {
        const video = document.createElement("video");
        video.muted = true; video.playsInline = true; video.preload = "metadata";
        video.onloadedmetadata = () => resolve({ kind: "video", media: video, url });
        video.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Videoformat wird vom Browser nicht unterstützt: " + file.name)); };
        video.src = url;
      } else {
        URL.revokeObjectURL(url);
        reject(new Error("Nicht unterstütztes Dateiformat: " + file.name));
      }
    });
  }

  function frame(canvas, source, maxSide = 1440) {
    const sw = source.videoWidth || source.naturalWidth;
    const sh = source.videoHeight || source.naturalHeight;
    if (!sw || !sh) throw new Error("Die Datei enthält kein lesbares Bild.");
    const scale = Math.min(1, maxSide / Math.max(sw, sh));
    canvas.width = Math.max(1, Math.round(sw * scale));
    canvas.height = Math.max(1, Math.round(sh * scale));
    const ctx = canvas.getContext("2d", { alpha: false });
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    const raw = canvas.toDataURL("image/jpeg", .82).split(",")[1];
    return { mimeType: "image/jpeg", data: raw };
  }

  async function videoFrames(video, canvas, count = 5) {
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    if (!duration) throw new Error("Die Videolänge konnte nicht gelesen werden.");
    const result = [];
    const times = Array.from({ length: count }, (_, i) => Math.min(Math.max(.05, duration * (i + .5) / count), Math.max(.05, duration - .05)));
    for (const time of times) {
      await new Promise((resolve, reject) => {
        let timer;
        const done = () => { clearTimeout(timer); video.removeEventListener("seeked", done); resolve(); };
        video.addEventListener("seeked", done, { once: true });
        timer = setTimeout(() => { video.removeEventListener("seeked", done); reject(new Error("Video-Frame konnte nicht gelesen werden.")); }, 12000);
        video.currentTime = time;
      });
      result.push(frame(canvas, video));
    }
    return result;
  }

  choose.addEventListener("click", () => input.click());
  input.addEventListener("change", async () => {
    const files = Array.from(input.files || []);
    if (!files.length) return;
    if (files.length > 4) { setStatus("Bitte höchstens 4 Dateien gleichzeitig auswählen."); input.value = ""; return; }
    choose.disabled = true;
    const canvas = document.createElement("canvas");
    const bilder = [];
    const urls = [];
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setStatus("Lese " + file.name + " (" + (i + 1) + "/" + files.length + ") …");
        const loaded = await loadMedia(file);
        urls.push(loaded.url);
        if (loaded.kind === "image") bilder.push(frame(canvas, loaded.media));
        else bilder.push(...await videoFrames(loaded.media, canvas, Math.min(5, 8 - bilder.length)));
        if (bilder.length >= 8) break;
      }
      if (!bilder.length) throw new Error("Keine verwertbaren Bilder gefunden.");
      setStatus(bilder.length + " Ansichten vorbereitet. Friday analysiert und erstellt das 3D-Modell …");
      const wunsch = document.getElementById("werkstatt-input")?.value?.trim() || "Erstelle ein möglichst maßstabsgetreues 3D-Modell anhand der Referenzbilder.";
      const response = await window.Friday.api("/api/werkstatt/aus-bildern", {
        method: "POST",
        body: JSON.stringify({ wunsch, bilder })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || "Die 3D-Erstellung ist fehlgeschlagen.");
      if (!window.FridayWerkstatt?.play) throw new Error("Die 3D-Werkstatt ist noch nicht bereit. Bitte öffne sie erneut.");
      setStatus("Fertig. Das 3D-Modell wird in der Werkstatt aufgebaut.");
      window.FridayWerkstatt.play(result);
    } catch (error) {
      setStatus(error?.message || "Die Analyse ist fehlgeschlagen.");
    } finally {
      urls.forEach(URL.revokeObjectURL);
      choose.disabled = false;
      input.value = "";
    }
  });
})();
