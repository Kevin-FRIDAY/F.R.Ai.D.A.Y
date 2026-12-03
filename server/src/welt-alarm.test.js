import test from "node:test";
import assert from "node:assert/strict";
import { getAlarm } from "./lagezentrum.js";
import { sekunden } from "./kalender.js";

// v3.0.0: GDACS antwortet mit "204 No Content", wenn es keine orange/rote Warnung gibt.
test("Welt-Alarm übersteht leere GDACS-Antwort und zeigt die ruhige Lage", async () => {
  const echt = globalThis.fetch;
  const jetzt = new Date().toISOString().slice(0, 19);
  const feature = (typ, id, sev, name) => ({ type: "Feature", geometry: { type: "Point", coordinates: [10, 20] }, properties: { eventtype: typ, eventid: id, alertlevel: "Green", alertscore: 1, name, eventname: "", country: "Testland", fromdate: jetzt, todate: jetzt, severitydata: { severity: sev, severityunit: "ha" }, url: {} } });
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("alertlevel=Green&") && u.includes("eventlist=TC;FL;VO;WF;EQ")) return new Response(JSON.stringify({ features: [feature("WF", 1, 500, "Feuer A"), feature("WF", 2, 400, "Feuer B"), feature("FL", 3, 0, "Flut C")] }), { status: 200 });
    if (u.includes("geteventlist")) return new Response(null, { status: 204 });
    return new Response("{}", { status: 200 });
  };
  try {
    const d = await getAlarm();
    assert.equal(d.ruhig, true);
    assert.equal(d.ereignisse.length, 3);
    assert.deepEqual(d.ereignisse.map((e) => e.typ), ["FL", "WF", "WF"]); // verschiedene Arten zuerst
  } finally { globalThis.fetch = echt; }
});

test("Kalender-Sekunden: neues Format Tage:Sekunden und alte deutsche Kommazahl", () => {
  assert.equal(sekunden("-11620:0"), -11620 * 86400);
  assert.equal(sekunden("-11619:-1"), -11619 * 86400 - 1);
  assert.equal(sekunden("3600"), 3600);
  assert.equal(sekunden(-5), -5);
  assert.equal(sekunden("-1,003968E+9"), -1003968000);
});
