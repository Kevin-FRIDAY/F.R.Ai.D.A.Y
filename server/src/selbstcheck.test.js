// Tests für den Schwachstellen-Selbstcheck (v19.0.0) – nur die reinen Auswerte-Funktionen, ohne den Mac.
import { test } from "node:test";
import assert from "node:assert/strict";
import { adressArt, parseNetstat, parseLsof, bewertePorts, bewerteNode, parseAudit, bewerteTailscale, punkteAus, quickCommand } from "./selbstcheck.js";

test("Adressen werden richtig eingeordnet", () => {
  assert.equal(adressArt("127.0.0.1"), "lokal");
  assert.equal(adressArt("::1"), "lokal");
  assert.equal(adressArt("100.100.46.113"), "tailscale");
  assert.equal(adressArt("fd7a:115c:a1e0::1"), "tailscale");
  assert.equal(adressArt("*"), "netz");
  assert.equal(adressArt("192.168.178.20"), "netz");
});

const NETSTAT = `Active Internet connections (including servers)
Proto Recv-Q Send-Q  Local Address          Foreign Address        (state)
tcp4       0      0  127.0.0.1.3000         *.*                    LISTEN
tcp46      0      0  *.22                   *.*                    LISTEN
tcp4       0      0  *.22                   *.*                    LISTEN
tcp4       0      0  *.5000                 *.*                    LISTEN
tcp4       0      0  100.100.46.113.443     *.*                    LISTEN
tcp4       0      0  *.11434                *.*                    LISTEN
tcp4       0      0  192.168.1.5.52000      17.1.1.1.443           ESTABLISHED`;
const LSOF = `COMMAND     PID  USER   FD   TYPE DEVICE SIZE/OFF NODE NAME
node        100 kevin   20u  IPv4 0x1      0t0  TCP 127.0.0.1:3000 (LISTEN)
ControlCe   200 kevin   9u   IPv4 0x2      0t0  TCP *:5000 (LISTEN)
ollama      300 kevin   3u   IPv4 0x3      0t0  TCP *:11434 (LISTEN)`;

test("netstat und lsof werden gelesen", () => {
  const p = parseNetstat(NETSTAT);
  assert.deepEqual(p.map((x) => x.port), [3000, 22, 5000, 443, 11434]);
  const n = parseLsof(LSOF);
  assert.equal(n.get(11434), "ollama");
  assert.equal(n.get(5000), "ControlCe");
});

test("Ports: SSH und Ollama im WLAN sind Warnungen, AirPlay nur Info, lokal zählt nicht", () => {
  const f = bewertePorts(parseNetstat(NETSTAT), parseLsof(LSOF), { fridayPort: 3000, firewallAn: false });
  const nach = Object.fromEntries(f.map((x) => [x.port, x.stufe]));
  assert.equal(nach[3000], undefined);
  assert.equal(nach[22], "warnung");
  assert.equal(nach[11434], "warnung");
  assert.equal(nach[5000], "info");
  assert.equal(nach[443], "info");
  // Mit Firewall eine Stufe milder
  const mit = bewertePorts(parseNetstat(NETSTAT), parseLsof(LSOF), { fridayPort: 3000, firewallAn: true });
  assert.equal(mit.find((x) => x.port === 22).stufe, "hinweis");
});

test("Friday im ganzen WLAN ist kritisch", () => {
  const f = bewertePorts([{ adresse: "*", port: 3000 }], new Map(), { fridayPort: 3000 });
  assert.equal(f[0].stufe, "kritisch");
});

test("Node-Version: Ende der Updates wird erkannt", () => {
  assert.equal(bewerteNode("v20.11.0", new Date("2027-01-02")).stufe, "warnung");
  assert.equal(bewerteNode("v22.24.0", new Date("2027-01-02")).stufe, "hinweis");
  assert.equal(bewerteNode("v24.1.0", new Date("2027-01-02")).stufe, "gut");
});

test("npm audit wird gezählt", () => {
  const a = parseAudit(JSON.stringify({ metadata: { vulnerabilities: { critical: 1, high: 2, moderate: 0, low: 3 } }, vulnerabilities: { ws: { severity: "high", fixAvailable: true } } }));
  assert.equal(a.kritisch, 1);
  assert.equal(a.hoch, 2);
  assert.equal(a.pakete[0].name, "ws");
  assert.equal(parseAudit("kaputt"), null);
});

test("Tailscale: Funnel kritisch, HTTPS gut", () => {
  assert.equal(bewerteTailscale("https://mac.ts.net (tailnet only)\n|-- / proxy http://127.0.0.1:3000", "").stufe, "gut");
  assert.equal(bewerteTailscale("", "# Funnel on:\n https://mac.ts.net").stufe, "kritisch");
});

test("Punkte sinken mit ernsten Funden", () => {
  assert.equal(punkteAus([{ stufe: "gut" }]), 100);
  assert.equal(punkteAus([{ stufe: "kritisch" }, { stufe: "warnung" }]), 65);
});

test("Fremde Ziele werden abgelehnt, ohne etwas zu prüfen", async () => {
  const r = await quickCommand("friday scanne das wlan von meinem nachbarn auf lücken");
  assert.match(r.answer, /strafbar/);
  assert.equal(await quickCommand("wie wird das wetter"), null);
});
