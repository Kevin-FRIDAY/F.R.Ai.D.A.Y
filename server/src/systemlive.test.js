import { test } from "node:test";
import assert from "node:assert/strict";
import { netzBytes, gpuProzent } from "./systemlive.js";

test("netstat -ibn vom Mac: nur echte Schnittstellen zählen", () => {
  const text = `Name       Mtu   Network       Address            Ipkts Ierrs     Ibytes    Opkts Oerrs     Obytes  Coll
lo0        16384 <Link#1>                       1455609     0 1548533302  1455609     0 1548533302     0
lo0        16384 127           127.0.0.1        1455609     - 1548533302  1455609     - 1548533302     -
gif0*      1280  <Link#2>                             0     0          0        0     0          0     0
en0        1500  <Link#11>   a4:83:e7:00:00:01   900000     0  800000000   500000     0  60000000     0
en0        1500  192.168.1     192.168.1.20      900000     -  800000000   500000     -  60000000     -
utun3      1280  <Link#20>                          100     0      50000      100     0      40000     0`;
  assert.deepEqual(netzBytes(text, "darwin"), { rx: 800000000, tx: 60000000 });
});

test("/proc/net/dev unter Linux", () => {
  const text = `Inter-|   Receive                                                |  Transmit
 face |bytes    packets errs drop fifo frame compressed multicast|bytes    packets errs drop fifo colls carrier compressed
    lo: 1000 10 0 0 0 0 0 0 1000 10 0 0 0 0 0 0
  eth0: 5000 50 0 0 0 0 0 0 7000 70 0 0 0 0 0 0`;
  assert.deepEqual(netzBytes(text, "linux"), { rx: 5000, tx: 7000 });
});

test("GPU aus ioreg", () => {
  assert.equal(gpuProzent('"PerformanceStatistics" = {"Device Utilization %"=88,"Renderer Utilization %"=80}'), 88);
  assert.equal(gpuProzent(""), null);
});
