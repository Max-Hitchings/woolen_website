// Written for the first player (one film, no stops); needs updating before it is used on the current page.
// Drives the real page in a throwaway headless Chrome over the DevTools protocol. No dependencies.
//   node page.mjs shots  <WxH@dpr> <out dir> <u,u,...>            screenshots at shot times (needs a loaded film)
//   node page.mjs smooth <WxH@dpr> <out.json> <steps> [tabs]      tiny even steps, change between neighbours
//   node page.mjs scroll <WxH@dpr> <out dir> [cpu]                real scrolling: slow, flick, reverse, stop; frame times
//   node page.mjs record <WxH@dpr> <out dir> <frames> [scale]     even steps as 0000.png… for movie.swift
//   node page.mjs eval   <WxH@dpr> <u> <js>
//   node page.mjs load   <WxH@dpr> <out dir> [early]              throttled 4G filmstrip (early: scroll before it has loaded)
// Env: URL (default http://localhost:3000/), REDUCED=1, FILM=path plays that .film instead of the site's own, OPAQUE=1 behaves like Android: decoded frames cannot be copied
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
const URL_ = process.env.URL || "http://localhost:3000/", CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function launch() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "woolen-chrome-"));
  const p = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--no-first-run", "--hide-scrollbars", "--force-color-profile=srgb", "--use-angle=metal", "--enable-gpu", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const ws = await new Promise((ok, no) => { let s = ""; p.stderr.on("data", (d) => { s += d; const m = s.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); p.on("exit", () => no(new Error("chrome quit: " + s))); });
  const sock = new WebSocket(ws); await new Promise((r) => (sock.onopen = r)); let id = 0; const wait = new Map(), subs = [];
  sock.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { const w = wait.get(m.id); wait.delete(m.id); if (m.error) w[1](new Error(m.error.message)); else w[0](m.result); } else subs.forEach((f) => f(m)); };
  const send = (method, params = {}, sessionId) => new Promise((a, b) => { wait.set(++id, [a, b]); sock.send(JSON.stringify({ id, method, params, sessionId })); });
  const close = async () => { await Promise.race([send("Browser.close").catch(() => {}), sleep(1500)]); await sleep(400); p.kill("SIGKILL"); await sleep(200); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 150 }); };
  const page = async (size) => {
    const [, w, h, dpr] = size.match(/(\d+)x(\d+)@([\d.]+)/).map(Number), phone = Math.min(w, h) < 768;
    const { targetId } = await send("Target.createTarget", { url: "about:blank", width: w, height: h, newWindow: true }), { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const s = (m, p) => send(m, p, sessionId), logs = [], net = {};
    subs.push((m) => { if (m.sessionId !== sessionId) return; const q = m.params;
      if (m.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(q.type)) logs.push(q.type + ": " + q.args.map((a) => a.value || a.description).join(" "));
      if (m.method === "Runtime.exceptionThrown") logs.push("exception: " + (q.exceptionDetails.exception?.description || q.exceptionDetails.text));
      if (m.method === "Log.entryAdded" && q.entry.level === "error") logs.push("log: " + q.entry.text + " " + (q.entry.url || ""));
      if (m.method === "Network.responseReceived") net[q.requestId] = { url: q.response.url, type: q.type, t: q.timestamp };
      if (m.method === "Network.loadingFinished" && net[q.requestId]) Object.assign(net[q.requestId], { bytes: q.encodedDataLength, end: q.timestamp }); });
    for (const d of ["Page", "Runtime", "Log", "Network"]) await s(d + ".enable");
    await s("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: dpr, mobile: phone, screenWidth: w, screenHeight: h });
    if (phone) await s("Emulation.setTouchEmulationEnabled", { enabled: true });
    if (process.env.REDUCED) await s("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    if (process.env.FILM) { const body = fs.readFileSync(process.env.FILM).toString("base64"); subs.push((m) => { if (m.sessionId === sessionId && m.method === "Fetch.requestPaused") s("Fetch.fulfillRequest", { requestId: m.params.requestId, responseCode: 200, body }); }); await s("Fetch.enable", { patterns: [{ urlPattern: "*.film" }] }); }
    if (process.env.OPAQUE) { let n = 0; subs.push(async (m) => { if (m.sessionId !== sessionId || m.method !== "Fetch.requestPaused") return; const id = m.params.requestId, r = await s("Fetch.getResponseBody", { requestId: id }), t = Buffer.from(r.body, r.base64Encoded ? "base64" : "utf8").toString(), hit = t.includes("copyTo") && !t.includes("getContext(\"webgl2\""); if (hit) console.log("opaque frames forced in", m.params.request.url.split("/").pop(), ++n); await s("Fetch.fulfillRequest", { requestId: id, responseCode: 200, responseHeaders: m.params.responseHeaders.filter((h) => !/content-(encoding|length)/i.test(h.name)), body: Buffer.from((hit ? "Object.defineProperty(VideoFrame.prototype,'format',{get:()=>null});VideoFrame.prototype.copyTo=()=>Promise.reject(new Error('opaque'));" : "") + t).toString("base64") }); }); await s("Fetch.enable", { patterns: [{ urlPattern: "*.js*", requestStage: "Response" }] }); }
    const ev = async (x) => { const r = await s("Runtime.evaluate", { expression: x, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
    const shot = async (scale = 1, q) => Buffer.from((await s("Page.captureScreenshot", { format: q ? "jpeg" : "png", quality: q, clip: { x: 0, y: await ev("scrollY"), width: w, height: h, scale }, optimizeForSpeed: true })).data, "base64");
    const open = async (film = true) => { await s("Page.navigate", { url: URL_ }); for (let k = 0; k < 400; k++) { await sleep(100); if (await ev(film ? "+(document.querySelector('.hero-track canvas')?.style.opacity||0)===1 || !!document.querySelector('.hero-track[data-still]')" : "document.readyState==='complete'")) return; } throw new Error("film never came up"); };
    const filmDone = async () => { if (await ev("!!document.querySelector('.hero-track[data-still]')")) return; for (let k = 0; k < 600; k++) { if (Object.values(net).some((n) => n.url.endsWith(".film") && n.end)) return; await sleep(100); } };
    const go = (u) => ev(`(()=>{document.documentElement.style.scrollBehavior='auto';const t=document.querySelector('.hero-track');scrollTo(0,${u}*(t.offsetHeight-t.firstElementChild.offsetHeight))})()`);
    return { s, ev, shot, open, go, filmDone, logs, net, w, h, dpr, phone, subs };
  };
  return { page, close };
}
/** Minimal PNG reader (8-bit RGB/RGBA) for the measurements. */
function png(b) {
  let o = 8, w, h, ch, z = []; while (o < b.length) { const n = b.readUInt32BE(o), t = b.toString("latin1", o + 4, o + 8), d = b.subarray(o + 8, o + 8 + n); if (t === "IHDR") { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ch = d[9] === 6 ? 4 : 3; } if (t === "IDAT") z.push(d); o += 12 + n; }
  const r = zlib.inflateSync(Buffer.concat(z)), st = w * ch, a = new Uint8Array(st * h);
  for (let y = 0; y < h; y++) { const f = r[y * (st + 1)]; for (let x = 0; x < st; x++) { const v = r[y * (st + 1) + 1 + x], L = x >= ch ? a[y * st + x - ch] : 0, U = y ? a[(y - 1) * st + x] : 0, C = x >= ch && y ? a[(y - 1) * st + x - ch] : 0; let p = 0; if (f === 1) p = L; else if (f === 2) p = U; else if (f === 3) p = (L + U) >> 1; else if (f === 4) { const q = L + U - C, A = Math.abs(q - L), B = Math.abs(q - U), D = Math.abs(q - C); p = A <= B && A <= D ? L : B <= D ? U : C; } a[y * st + x] = v + p; } }
  return { w, h, ch, a };
}
const modes = {
  async eval(B, size, u, js) { const p = await B.page(size); await p.open(); await p.filmDone(); await p.go(+u); await sleep(1200); console.log(JSON.stringify(await p.ev(js), null, 1)); if (p.logs.length) console.log(p.logs); },
  async shots(B, size, out, us) { fs.mkdirSync(out, { recursive: true }); const p = await B.page(size); await p.open(); await p.filmDone(); for (const u of us.split(",")) { await p.go(+u); await sleep(1100); fs.writeFileSync(`${out}/${size.split("@")[0]}_${(+u).toFixed(3)}.png`, await p.shot()); } console.log("console:", p.logs.length ? p.logs : "clean"); },
  async smooth(B, size, out, steps, tabs = 4) {
    const N = +steps, T = +tabs, res = await Promise.all([...Array(T).keys()].map(async (k) => { const p = await B.page(size), a = Math.floor((N * k) / T), b = Math.floor((N * (k + 1)) / T), o = []; await p.open(); await p.filmDone(); await p.go(a / N); await sleep(1500); let last; for (let i = a; i <= b; i++) { await p.go(i / N); await sleep(330); const g = png(await p.shot(120 / p.w / p.dpr)); let m = 0, d = 0; for (let j = 0; j < g.a.length; j++) { m += g.a[j]; if (last) d += Math.abs(g.a[j] - last.a[j]); } if (last) o.push([i / N, +(d / g.a.length).toFixed(3), +(m / g.a.length).toFixed(1)]); last = g; } return o; }));
    const all = res.flat(); fs.writeFileSync(out, JSON.stringify(all)); const sp = all.map((r, i) => { const n = all.slice(Math.max(0, i - 6), i + 7).map((x) => x[1]).sort((a, b) => a - b); return [r[0], r[1], n[n.length >> 1]]; }).filter((r) => r[1] > 1.8 * r[2] + 0.35);
    console.log("steps", all.length, "median", all.map((r) => r[1]).sort((a, b) => a - b)[all.length >> 1], "max", Math.max(...all.map((r) => r[1])), "spikes", JSON.stringify(sp));
  },
  async record(B, size, out, n, scale = 1) {
    fs.mkdirSync(out, { recursive: true });
    const N = +n, T = 3, logs = [];
    await Promise.all([...Array(T).keys()].map(async (k) => { const p = await B.page(size), a = Math.floor((N * k) / T), b = Math.floor((N * (k + 1)) / T); await p.open(); await p.ev("document.querySelector('nextjs-portal')?.remove()"); await p.filmDone(); await p.go(a / (N - 1)); await sleep(1500); for (let i = a; i < b; i++) { await p.go(i / (N - 1)); await sleep(240); fs.writeFileSync(`${out}/${String(i).padStart(4, "0")}.png`, await p.shot(+scale)); } logs.push(...p.logs); }));
    console.log("recorded", N, "console:", logs.length ? [...new Set(logs)] : "clean");
  },
  async scroll(B, size, out, cpu = 1) {
    fs.mkdirSync(out, { recursive: true }); const p = await B.page(size); await p.open(); await p.filmDone(); if (+cpu > 1) await p.s("Emulation.setCPUThrottlingRate", { rate: +cpu });
    await p.ev(`window.__f=[];(()=>{let l=performance.now();const k=(t)=>{const n=performance.now();__f.push([t-l,scrollY]);l=t;requestAnimationFrame(k)};requestAnimationFrame(k)})()`);
    const travel = await p.ev("(()=>{const t=document.querySelector('.hero-track');return t.offsetHeight-t.firstElementChild.offsetHeight})()"), x = p.w / 2, y = p.h * 0.6;
    const act = async (name, list) => { await p.ev("__f.length=0"); for (const [d, v, gap] of list) { await p.s("Input.synthesizeScrollGesture", { x, y, yDistance: -d, speed: v, gestureSourceType: p.phone ? "touch" : "mouse", preventFling: false }); if (gap) await sleep(gap); } await sleep(700); const f = (await p.ev("__f")).slice(2).map((r) => r[0]).sort((a, b) => a - b), n = f.length, sum = f.reduce((a, b) => a + b, 0); console.log(name.padEnd(8), "frames", n, "fps", ((1000 * n) / sum).toFixed(1), "p95", f[(n * 0.95) | 0].toFixed(1), "p99", f[(n * 0.99) | 0].toFixed(1), "worst", f[n - 1].toFixed(1), "late>25ms", f.filter((t) => t > 25).length); fs.writeFileSync(`${out}/${size.split("@")[0]}_${name}.png`, await p.shot(0.5)); };
    await act("slow", [[travel / 3, 700]]); await act("flick", [[travel / 3, 6000]]); await act("reverse", [[-travel / 2, 2500]]); await act("stopgo", [[travel / 6, 1500, 400], [travel / 6, 1500, 400], [-travel / 8, 1500, 300], [travel / 4, 2500]]); await act("back", [[-travel, 9000]]); console.log("console:", p.logs.length ? p.logs : "clean");
  },
  async back(B, size, cpu = 1) {      // where the time goes on a fast reverse
    const p = await B.page(size); await p.s("Page.addScriptToEvaluateOnNewDocument", { source: `(()=>{const T=window.__T={};const w=(o,n,k)=>{const f=o[n];o[n]=function(...a){const t=performance.now();const r=f.apply(this,a);const e=T[k]??=[0,0,0];const d=performance.now()-t;e[0]++;e[1]+=d;e[2]=Math.max(e[2],d);return r}};w(VideoFrame.prototype,'copyTo','copyTo');w(VideoFrame.prototype,'close','close');w(VideoDecoder.prototype,'decode','decode');w(WebGL2RenderingContext.prototype,'texImage2D','texImage2D');w(WebGL2RenderingContext.prototype,'texSubImage2D','texSubImage2D');w(WebGL2RenderingContext.prototype,'drawArrays','draw');const R=requestAnimationFrame;window.requestAnimationFrame=(f)=>R((t)=>{const a=performance.now();f(t);const d=performance.now()-a;const e=T.raf??=[0,0,0];e[0]++;e[1]+=d;e[2]=Math.max(e[2],d)})})()` });
    await p.open(); await p.filmDone(); await p.go(1); await sleep(2500); if (+cpu > 1) await p.s("Emulation.setCPUThrottlingRate", { rate: +cpu });
    const travel = await p.ev("(()=>{const t=document.querySelector('.hero-track');return t.offsetHeight-t.firstElementChild.offsetHeight})()");
    await p.ev("for(const k in __T)delete __T[k]"); await p.s("Input.synthesizeScrollGesture", { x: p.w / 2, y: p.h * 0.4, yDistance: travel, speed: 6000, gestureSourceType: "touch" }); await sleep(900); const t = await p.ev("__T"); for (const k in t) console.log(k.padEnd(14), "n", t[k][0], "total ms", t[k][1].toFixed(0), "mean", (t[k][1] / t[k][0]).toFixed(2), "worst", t[k][2].toFixed(1));
  },
  async load(B, size, out, early) {
    fs.mkdirSync(out, { recursive: true }); const p = await B.page(size); await p.s("Network.setCacheDisabled", { cacheDisabled: true }); await p.s("Network.emulateNetworkConditions", { offline: false, latency: 85, downloadThroughput: (9e6 / 8), uploadThroughput: 1.5e6 / 8 }); if (p.phone) await p.s("Emulation.setCPUThrottlingRate", { rate: 4 });
    const t0 = Date.now(); await p.s("Page.navigate", { url: URL_ }); let k = 0; for (const t of [500, 800, 1100, 1500, 2000, 3000, 4500, 6500, 9000]) { await sleep(Math.max(0, t - (Date.now() - t0))); if (early && t >= 1500) await p.go([0.1, 0.25, 0.4, 0.55, 0.8, 1][k++]); fs.writeFileSync(`${out}/${size.split("@")[0]}_${String(t).padStart(5, "0")}.jpg`, await p.shot(0.35, 80)); }
    await sleep(3000); console.log("LCP/paint", await p.ev("new Promise(r=>new PerformanceObserver(l=>{const e=l.getEntries().at(-1);r([Math.round(e.startTime),e.element?.outerHTML?.slice(0,60)])}).observe({type:'largest-contentful-paint',buffered:true}))")); const n = Object.values(p.net), first = Math.min(...n.map((x) => x.t)); let sum = 0; n.sort((a, b) => (b.bytes || 0) - (a.bytes || 0)).forEach((x, i) => { sum += x.bytes || 0; if (i < 8) console.log(((x.bytes || 0) / 1e3).toFixed(0).padStart(6) + " kB", x.end ? "done " + (x.end - first).toFixed(1) + "s" : "loading", x.url.slice(0, 90)); }); console.log("total", (sum / 1e6).toFixed(2), "MB; console:", p.logs.length ? p.logs : "clean");
  },
};
(async () => { const [, , mode, ...a] = process.argv, B = await launch(); try { await modes[mode](B, ...a); } catch (e) { console.error(e); process.exitCode = 1; } finally { await Promise.race([B.close(), sleep(5000)]).catch(() => {}); process.exit(process.exitCode ?? 0); } })();
