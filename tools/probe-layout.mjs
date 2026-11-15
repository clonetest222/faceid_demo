// Dò bố cục các trang quản lý: chụp ảnh ở một khung cho trước và liệt kê phần tử tràn ngang. Chạy: node tools/probe-layout.mjs <rộng> <cao> <mobile 0|1> "#/trang[,#/trang…]" [js chạy trước khi chụp]
import { spawn } from "node:child_process"; import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
const [W, H, MOB, PAGES, PRE] = [+(process.argv[2] || 1176), +(process.argv[3] || 897), process.argv[4] === "1", (process.argv[5] || "#/phim").split(","), process.argv[6] || "1"];
const EDGE = process.env.EDGE || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", BASE = "http://localhost:8767/", PORT = 9463, sleep = ms => new Promise(r => setTimeout(r, ms));
const edge = spawn(EDGE, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "probe-"))}`, `--window-size=${MOB ? 1176 : W},${MOB ? 897 : H}`, "about:blank"], { stdio: "ignore" });
for (let i = 0; i < 40; i++) { try { await fetch(`http://localhost:${PORT}/json/version`); break; } catch (e) { await sleep(250); } }
const t = await (await fetch(`http://localhost:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const pend = new Map(), errs = []; ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } if (d.method === "Runtime.exceptionThrown") errs.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async e => { const r = (await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true })).result; if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
mkdirSync("e2e-shots", { recursive: true });
await send("Runtime.enable"); await send("Page.enable"); await send("Page.navigate", { url: BASE + "#/dangnhap" }); await sleep(2500); for (let i = 0; i < 40 && !(await ev("!!document.querySelector('[data-act=demo-login][data-u=quanly]')")); i++) await sleep(500);
try {
  await ev("window.confirm=()=>true; localStorage.clear(); document.querySelector('[data-act=demo-login][data-u=quanly]').click(); 1"); await sleep(3500);
  if (MOB && !process.env.LATE) { await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: true }); await sleep(500); }
  for (const h of PAGES) {
    await ev(`location.hash='${h}'; 1`); await sleep(1500); await ev(PRE); await sleep(1800);
    if (MOB && process.env.LATE) { await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: true }); await sleep(1200); }   // đổi cỡ SAU khi trang đã vẽ
    const over = await ev(`(()=>{const w=document.documentElement.clientWidth, out=[]; for(const e of document.querySelectorAll('main *')){const b=e.getBoundingClientRect(); if(b.width>0&&b.right>w+1){let p=e.parentElement,clip=false; while(p&&p!==document.body){const o=getComputedStyle(p).overflowX; if(o==='auto'||o==='hidden'||o==='scroll'){clip=true;break} p=p.parentElement} if(!clip) out.push(e.tagName+'.'+String(e.className).slice(0,70)+' r='+Math.round(b.right))}} return {sw:document.documentElement.scrollWidth,cw:w,h:document.documentElement.scrollHeight,out:out.slice(0,6)}})()`);
    console.log(h, JSON.stringify(over));
    if (process.env.PRINT) { await sleep(+(process.env.WAIT || 0)); console.log("  PRINT:", JSON.stringify(await ev(process.env.PRINT))); }
    const name = "probe_" + h.replace(/[^a-z]/g, "") + (MOB ? "_m" : "") + (process.argv[7] || "");
    const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, width: W, height: Math.min(over.h, 2600), scale: 1 } }); writeFileSync(join("e2e-shots", name + ".png"), Buffer.from(r.result.data, "base64"));
  }
} catch (e) { console.log("LỖI", e.message); }
if (errs.length) console.log("JS errors:", errs.slice(0, 3).join(" | "));
edge.kill(); process.exit(0);
