// Đo hiệu năng lúc trang đứng yên và lúc kéo thả: thời gian CPU của luồng chính (script / layout / tính style / tổng), số lần layout + tính style,
// số khung hình mỗi giây, số lớp ghép (compositor layers) và bộ nhớ lớp. Chạy: node tools/perf-probe.mjs [URL]
import { spawn } from "node:child_process"; import { mkdtempSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
const EDGE = process.env.EDGE || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", BASE = process.argv[2] || "http://localhost:8767/", PORT = 9466, sleep = ms => new Promise(r => setTimeout(r, ms));
const edge = spawn(EDGE, ["--headless=new", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling", `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "perf-"))}`, "--window-size=1318,817", "about:blank"], { stdio: "ignore" });
for (let i = 0; i < 40; i++) { try { await fetch(`http://localhost:${PORT}/json/version`); break; } catch (e) { await sleep(250); } }
const t = await (await fetch(`http://localhost:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0, layers = 0, layerMem = 0; const pend = new Map();
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } if (d.method === "LayerTree.layerTreeDidChange" && d.params.layers) { layers = d.params.layers.length; layerMem = d.params.layers.reduce((a, l) => a + (l.drawsContent ? l.width * l.height * 4 : 0), 0); } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async e => { const r = (await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true })).result; if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
const until = async (e, ms = 20000) => { for (let i = 0; i < ms / 250; i++) { if (await ev(e)) return true; await sleep(250); } return false; };
const metrics = async () => Object.fromEntries((await send("Performance.getMetrics")).result.metrics.map(m => [m.name, m.value]));
const mouse = (type, p, extra = {}) => send("Input.dispatchMouseEvent", { type, x: p[0], y: p[1], button: "left", ...extra });
/** Đo trong `ms` mili giây; `during` (nếu có) chạy song song (ví dụ rê chuột) */
async function measure(label, ms, during) {
  await ev("window.__fps=0; window.__fpsOn=true; (function f(){ if(!window.__fpsOn) return; window.__fps++; requestAnimationFrame(f) })(); 1");
  const a = await metrics(), t0 = Date.now(); if (during) await during(ms); const rest = ms - (Date.now() - t0); if (rest > 0) await sleep(rest);
  const b = await metrics(), sec = (Date.now() - t0) / 1000, frames = await ev("window.__fpsOn=false; window.__fps");
  const d = k => b[k] - a[k], pct = k => (d(k) / sec * 100).toFixed(1).padStart(5) + "%";
  console.log(`${label.padEnd(44)} CPU luồng chính ${pct("TaskDuration")} | script ${pct("ScriptDuration")} | layout ${pct("LayoutDuration")} | style ${pct("RecalcStyleDuration")} | layout ${String(Math.round(d("LayoutCount") / sec)).padStart(4)}/s | style ${String(Math.round(d("RecalcStyleCount") / sec)).padStart(4)}/s | ${String(Math.round(frames / sec)).padStart(3)} khung/s | ${String(layers).padStart(3)} lớp · ${(layerMem / 1048576).toFixed(0)} MB`);
}
await send("Runtime.enable"); await send("Page.enable"); await send("Performance.enable"); await send("LayerTree.enable");
await send("Emulation.setFocusEmulationEnabled", { enabled: true });
await send("Page.addScriptToEvaluateOnNewDocument", { source: "try{sessionStorage.setItem('cinevin-promo','1')}catch(e){}" });
await send("Page.navigate", { url: BASE + "#/home" });
try {
  await until("typeof cfFilms==='function' && !!document.querySelector('[data-cf]') && cfFilms().length>1 && S.shows.length>0", 25000); await sleep(1500);
  console.log(`Trang chủ: ${await ev("cfFilms().length")} phim trên dải, ${await ev("document.querySelectorAll('.cf-card').length")} thẻ`);
  await ev("typeof VIN!=='undefined' && (VIN.afkDone=true); 1");
  await measure("Trang chủ · Bắp đang chào + quay chọn phim", 6000);
  await until("typeof VIN==='undefined' || (!VIN.running && !CF.spin)", 15000); await ev("typeof vinClose==='function' && vinClose(); 1"); await sleep(1200);
  await measure("Trang chủ · đứng yên (dải phim tự chuyển 6s/lần)", 8000);
  await ev("window.scrollTo(0, 900); 1"); await sleep(600);
  await measure("Trang chủ · đã cuộn xuống, đứng yên", 5000);
  await ev("window.scrollTo(0,0); 1"); await sleep(300);
  const hero = await ev("(b=>[b.left+b.width/2,b.top+200])(document.querySelector('[data-cf]').getBoundingClientRect())");
  await measure("Trang chủ · rê chuột liên tục trên trang", 4000, async ms => { const t0 = Date.now(); let k = 0; while (Date.now() - t0 < ms) { k++; await mouse("mouseMoved", [200 + (k * 37) % 900, 150 + (k * 23) % 500]); await sleep(16); } });
  await ev("location.hash='#/dangnhap'; 1"); await until("!!document.querySelector('[data-act=demo-login][data-u=quanly]')", 8000);
  await ev("window.confirm=()=>true; document.querySelector('[data-act=demo-login][data-u=quanly]').click(); 1");
  await until("location.hash==='#/tongquan' && !!document.querySelector('[data-bd-board]') && ON()", 20000); await sleep(2500);
  await measure("Tổng quan · Bắp đang hướng dẫn (vùng sáng)", 5000);
  await ev("typeof vinClose==='function' && vinClose(); 1"); await sleep(1000);
  await measure("Tổng quan · đứng yên", 6000);
  const from = await ev("(()=>{const e=document.querySelector('[data-bd-film]'); e.scrollIntoView({block:'center'}); const b=e.getBoundingClientRect(); return [b.left+b.width/2,b.top+b.height/2]})()");
  await mouse("mousePressed", from, { clickCount: 1 });
  await measure("Tổng quan · đang kéo một phim qua các phòng", 4000, async ms => { const t0 = Date.now(); let k = 0; while (Date.now() - t0 < ms) { k++; await mouse("mouseMoved", [from[0] + 150 + (k * 13) % 600, from[1] + 40 + Math.sin(k / 9) * 120], { buttons: 1 }); await sleep(16); } });
  await mouse("mouseMoved", [600, 20], { buttons: 1 }); await mouse("mouseReleased", [600, 20], { clickCount: 1 }); await sleep(500);
  await ev("location.hash='#/baocao'; 1"); await sleep(2500); await ev("typeof vinClose==='function' && vinClose(); 1"); await sleep(800);
  await measure("Báo cáo · đứng yên", 5000);
  const t1 = Date.now(); await ev("for(let i=0;i<20;i++) render(); 1"); console.log(`Vẽ lại trang Báo cáo 20 lần: ${Math.round((Date.now() - t1) / 20)} ms / lần`);
  await ev("location.hash='#/tongquan'; 1"); await sleep(1500); const t2 = Date.now(); await ev("for(let i=0;i<20;i++) render(); 1"); console.log(`Vẽ lại trang Tổng quan 20 lần: ${Math.round((Date.now() - t2) / 20)} ms / lần`);
} catch (e) { console.log("LỖI", e.message); }
edge.kill(); process.exit(0);
