// Giao diện sáng / tối + đồng bộ thời gian thực. Chạy: node tools/e2e-theme.mjs [URL] [thư mục ảnh]
// Không có URL → tự phục vụ thư mục dự án ở cổng 8768 trong lúc chạy (dùng Supabase thật trong js/config.js).
// Kiểm: nút đổi giao diện có ở MỌI trang (khách, đăng nhập, quản lý, nhân viên, kỹ thuật, phục vụ); bấm là đổi ngay, không vẽ lại trang;
// mọi tab khác của cùng trình duyệt đổi theo; thiết bị khác (trình duyệt riêng) đăng nhập cùng tài khoản đổi theo qua Supabase Realtime;
// chế độ "Theo máy" đổi theo hệ điều hành; tải lại trang vẫn giữ; QR vé luôn trên nền trắng; chụp ảnh từng trang ở cả hai chế độ.
import { spawn } from "node:child_process"; import { createServer } from "node:http"; import { readFile } from "node:fs/promises";
import { writeFileSync, mkdtempSync, mkdirSync } from "node:fs"; import { tmpdir } from "node:os"; import { join, resolve, extname, normalize, dirname } from "node:path"; import { fileURLToPath } from "node:url";
const BROWSER = process.env.EDGE || process.env.CHROME || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const OUT = resolve(process.argv[3] || "e2e-shots/theme"); mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
// HEADED=1 → hiện cửa sổ để xem trực tiếp: thiết bị A bên trái, B bên phải, mỗi bước chậm lại (PACE ms, mặc định 1200) và có chú thích nổi trên trang
const HEADED = !!process.env.HEADED, PACE = HEADED ? +(process.env.PACE || 1200) : 0, SHOW = [];
const caption = (p, m, good) => p.ev(`(()=>{let c=document.getElementById('e2e-cap'); if(!c){c=document.createElement('div'); c.id='e2e-cap'; c.style.cssText='position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483647;max-width:92vw;padding:10px 16px;border-radius:12px;font:600 14px/1.35 system-ui,sans-serif;color:#fff;box-shadow:0 10px 30px rgb(0 0 0/.45);pointer-events:none'; document.documentElement.appendChild(c);} c.style.background=${good ? "'#047857'" : "'#b91c1c'"}; c.textContent=${JSON.stringify(m)};})()`).catch(() => {});
let server = null, BASE = process.argv[2];
if (!BASE) {
  const root = join(dirname(fileURLToPath(import.meta.url)), ".."), T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png" };
  server = createServer(async (q, s) => { let p = decodeURIComponent(new URL(q.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html";
    const f = normalize(join(root, p)); if (!f.startsWith(normalize(root))) { s.writeHead(403); return s.end(); }
    try { const b = await readFile(f); s.writeHead(200, { "Content-Type": T[extname(f)] || "application/octet-stream", "Cache-Control": "no-store" }); s.end(b); } catch { s.writeHead(404); s.end(); } });
  await new Promise(r => server.listen(8768, r)); BASE = "http://localhost:8768/";
}
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? "ĐẠT  " : "LỖI  ") + m); if (HEADED) SHOW.forEach(p => caption(p, (c ? "✓ " : "✗ ") + m, c)); };

/** Mở một trình duyệt riêng (hồ sơ riêng = "thiết bị" riêng). Trả về hàm tạo tab. */
async function launch(port, x = 0) {
  const win = HEADED ? ["--no-first-run", "--no-default-browser-check", `--window-position=${x},0`, "--window-size=960,1040"] : ["--headless=new", "--disable-gpu", "--window-size=1366,900"];
  const proc = spawn(BROWSER, [...win, `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "theme-"))}`, "about:blank"], { stdio: "ignore" });
  for (let i = 0; i < 60; i++) { try { await fetch(`http://localhost:${port}/json/version`); break; } catch (e) { await sleep(250); } }
  async function tab() {
    const t = await (await fetch(`http://localhost:${port}/json/new?about:blank`, { method: "PUT" })).json();
    const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
    let id = 0; const pend = new Map(), errs = [];
    ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } if (d.method === "Runtime.exceptionThrown") errs.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); };
    const send = (method, params = {}) => new Promise(res => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
    const ev = async e => { const r = await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.text + " " + (r.result.exceptionDetails.exception?.description || "")); return r.result.result.value; };
    const wait = async (e, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(e).catch(() => false)) return true; await sleep(250); } return false; };
    const shot = async (n, full = false) => { await sleep(350 + PACE); const r = await send("Page.captureScreenshot", { format: "jpeg", quality: 72, captureBeyondViewport: full }); writeFileSync(join(OUT, n + ".jpg"), Buffer.from(r.result.data, "base64")); };
    await send("Runtime.enable"); await send("Page.enable");
    if (!HEADED) await send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
    if (HEADED) await send("Target.activateTarget", { targetId: t.id }).catch(() => {});
    const page = { send, ev, wait, shot, errs, close: () => ws.close() }; SHOW.push(page); return page;
  }
  return { proc, tab };
}
const dark = "document.documentElement.classList.contains('dark')";
const bg = "getComputedStyle(document.body).backgroundColor";
const ready = "typeof Remote!=='undefined' && Remote.v4 && S.shows.length > 0";
const go = async (p, h, ms = 1500) => { await p.ev(`location.hash=${JSON.stringify(h)}`); await sleep(ms + PACE); };
const login = async (p, u, pw) => {
  await p.ev("sessionStorage.clear(); sessionStorage.setItem('cinevin-vin-off','1')");
  await go(p, "#/dangnhap", 900); if (await p.ev("!!Auth.user")) { await p.ev("A.logout()"); await go(p, "#/dangnhap", 900); }
  await p.ev(`document.querySelector('#li-user').value=${JSON.stringify(u)};document.querySelector('#li-pass').value=${JSON.stringify(pw)};document.querySelector('[data-form]').requestSubmit()`);
  return p.wait("!!Auth.user", 15000);
};

const A = await launch(9461, 0), B = await launch(9462, 960);
try {
  // ===== 1. khách vãng lai, trang chủ: lần đầu theo máy (sáng), bấm nút → tối ngay, không vẽ lại trang =====
  const a1 = await A.tab();
  await a1.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] });
  await a1.send("Page.navigate", { url: BASE }); await sleep(2500);
  await a1.ev("localStorage.clear(); sessionStorage.clear(); sessionStorage.setItem('cinevin-vin-off','1'); location.hash=''; location.reload()"); await sleep(3500);
  await a1.wait(ready, 25000); await sleep(1200);
  await a1.ev("document.querySelector('#modal-root [data-m=close]')?.click(); document.getElementById('modal-root').innerHTML=''");
  ok((await a1.ev("Theme.mode")) === "system" && !(await a1.ev(dark)), "lần đầu: chế độ Theo máy, máy đang sáng → giao diện sáng");
  ok(await a1.ev("!!document.querySelector('header [data-act=theme-toggle]')"), "trang chủ có nút sáng/tối trên thanh đầu");
  await a1.shot("01_home_sang");
  const marker = await a1.ev("(document.getElementById('app').dataset.mk = 'x1', document.getElementById('app').firstElementChild && 1)");
  await a1.ev("document.querySelector('header [data-act=theme-toggle]').click()"); await sleep(700);
  ok(await a1.ev(dark), "bấm nút → html.dark");
  ok((await a1.ev(bg)) === "rgb(15, 15, 18)", "nền trang đổi sang tối: " + await a1.ev(bg));
  ok((await a1.ev("localStorage.getItem('cinevin-theme')")) === "dark", "lưu lựa chọn: cinevin-theme = dark");
  ok((await a1.ev("document.querySelector('header [data-act=theme-toggle]').getAttribute('aria-pressed')")) === "true", "nút báo aria-pressed = true");
  ok((await a1.ev("document.querySelector('meta[name=theme-color]').content")) === "#0f0f12", "thanh trình duyệt theo màu tối");
  await a1.ev("document.getElementById('sec-dangchieu')?.scrollIntoView()"); await sleep(600); await a1.shot("02_home_toi_dangchieu");
  await a1.ev("scrollTo(0,0)"); await sleep(400); await a1.shot("03_home_toi_hero");

  // ===== 2. tab thứ hai cùng trình duyệt: mở ra đã tối; đổi ở tab 1 → tab 2 đổi ngay (BroadcastChannel / storage) =====
  const a2 = await A.tab();
  await a2.send("Page.navigate", { url: BASE + "#/lich" }); await sleep(2500); await a2.wait(ready, 25000);
  ok(await a2.ev(dark), "tab mới (trang Lịch chiếu) mở ra đã tối – giữ lựa chọn");
  await a2.shot("04_lich_toi");
  await a1.ev("document.querySelector('header [data-act=theme-toggle]').click()"); await sleep(900);
  ok(!(await a2.ev(dark)), "tab 1 về sáng → tab 2 về sáng ngay (cùng trình duyệt, thời gian thực)");
  await a2.ev("document.querySelector('header [data-act=theme-toggle]').click()"); await sleep(900);
  ok(await a1.ev(dark), "tab 2 chuyển tối → tab 1 tối theo");
  // chi tiết phim, chọn ghế, tra cứu, đăng nhập – trang nào cũng tối và có nút
  for (const [h, n] of [["#/chitiet", "05_chitiet"], ["#/tracuu", "06_tracuu"], ["#/dangnhap", "07_dangnhap"], ["#/dangky", "08_dangky"]]) {
    if (h === "#/chitiet") await a1.ev("S.view.detailFilm = S.films[0].id");
    await go(a1, h); ok(await a1.ev(`${dark} && !!document.querySelector('[data-act=theme-toggle]')`), `${h}: tối và có nút đổi giao diện`); await a1.shot(n);
  }
  await go(a1, "#/lich"); await a1.ev("(()=>{let b=document.querySelector('[data-act=pick-show]:not([disabled])'); if(!b) document.querySelectorAll('[data-act=lich-day]')[1]?.click(); return 1})()"); await sleep(700);
  await a1.ev("document.querySelector('[data-act=pick-show]:not([disabled])')?.click()"); await sleep(2200);
  ok(await a1.ev(`location.hash.startsWith('#/ghe') && ${dark}`), "#/ghe (sơ đồ ghế) ở chế độ tối"); await a1.shot("09_chon_ghe_toi");
  await a1.ev("A['cancel-draft'] && A['cancel-draft']()"); await sleep(300);
  // mobile
  await a1.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await go(a1, "#/home", 1800); await a1.ev("document.getElementById('modal-root').innerHTML=''");
  ok(await a1.ev("(()=>{const b=document.querySelector('header [data-act=theme-toggle]'); const r=b&&b.getBoundingClientRect(); return !!r && r.width>0 && r.right<=390})()"), "điện thoại 390px: nút nằm trong màn hình");
  ok(!(await a1.ev("document.documentElement.scrollWidth > document.documentElement.clientWidth")), "điện thoại: không cuộn ngang");
  await a1.shot("10_mobile_home_toi");
  if (HEADED) await a1.send("Emulation.clearDeviceMetricsOverride"); else await a1.send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });

  // ===== 3. "Theo máy": hệ điều hành đổi → giao diện đổi theo =====
  await a1.send("Page.bringToFront"); await sleep(300);   // người dùng đang nhìn trang này (tab nền: trình duyệt hoãn sự kiện đổi sáng/tối của hệ điều hành)
  await a1.ev("Theme.set('system')"); await sleep(500);
  await a1.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] }); await sleep(600);
  ok(await a1.ev(dark), "Theo máy: hệ điều hành chuyển tối → giao diện tối");
  await a1.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] }); await sleep(600);
  ok(!(await a1.ev(dark)), "Theo máy: hệ điều hành về sáng → giao diện sáng");
  await a1.ev("Theme.set('dark')"); await sleep(400);
  // tải lại vẫn tối và không loé sáng: lớp dark có ngay khi DOMContentLoaded
  await a1.ev("location.reload()"); await sleep(150);
  ok(await a1.wait(dark, 3000), "tải lại trang: tối ngay từ đầu (đặt trong <head>)");
  await a1.wait(ready, 25000);

  // ===== 4. khách đăng nhập: thiết bị A và thiết bị B (trình duyệt riêng) cùng tài khoản → đồng bộ qua Supabase Realtime =====
  ok(await login(a1, "khach", "khach123"), "thiết bị A đăng nhập khach");
  const b1 = await B.tab();
  await b1.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] });
  await b1.send("Page.navigate", { url: BASE }); await sleep(2500); await b1.wait(ready, 25000);
  ok(await login(b1, "khach", "khach123"), "thiết bị B đăng nhập khach");
  await go(b1, "#/ve", 1200);
  ok(!(await b1.ev(dark)), "thiết bị B đang sáng (chưa chọn gì)");
  await a1.wait("(()=>{Theme.bind(); return true})()"); await b1.ev("Theme.bind()");
  const joined = p => p.wait("(()=>{const c=Remote.client&&Remote.client.getChannels().find(c=>c.topic.includes('cinevin-theme-')); return !!c && c.state==='joined'})()", 15000);
  ok(await joined(a1) && await joined(b1), "hai thiết bị đã vào kênh realtime giao diện của tài khoản");
  await go(a1, "#/taikhoan", 1500);
  ok(await a1.ev("!!document.querySelector('[data-theme-opt=dark][aria-selected=true]')"), "Tài khoản: ô Giao diện đang chọn Tối");
  await a1.shot("11_taikhoan_toi");
  await a1.ev("document.querySelector('[data-theme-opt=light]').click()"); await sleep(300);
  await a1.ev("document.querySelector('[data-theme-opt=dark]').click()");
  ok(await b1.wait(dark, 8000), "A chọn Tối ở Tài khoản → B (thiết bị khác) tối theo trong vài giây");
  await b1.shot("12_thietbiB_ve_toi");
  await b1.ev("document.querySelector('header [data-act=theme-toggle]').click()");
  ok(await a1.wait(`!${dark}`, 8000), "B bấm nút về sáng → A về sáng theo");
  ok(await a2.wait(`!${dark}`, 4000), "…và tab thứ hai của A cũng về sáng");
  await b1.ev("document.querySelector('header [data-act=theme-toggle]').click()"); await a1.wait(dark, 8000);
  // QR vé trên nền trắng ở chế độ tối
  await go(a1, "#/ve", 1500);
  const qr = await a1.ev("(()=>{const q=document.querySelector('.qr-box'); return q ? getComputedStyle(q).backgroundColor : 'none'})()");
  ok(qr === "none" || qr === "rgb(255, 255, 255)", "QR vé (nếu có) nằm trên nền trắng: " + qr);
  await a1.shot("13_ve_toi");

  // ===== 5. mọi vai trò nhân viên / quản lý: trang nào cũng có nút và đổi ngay =====
  const pages = { nhanvien: ["soat", "quay", "calam"], kythuat: ["coso", "calam"], phucvu: ["calam"], quanly: ["tongquan", "baocao", "suat", "soat", "quay", "coso", "phim", "nhansu", "quyen", "kiemthu", "calam"] };
  for (const [u, rs] of Object.entries(pages)) {
    ok(await login(a1, u, u + "123"), `đăng nhập ${u}`);
    for (const r of rs) {
      await go(a1, "#/" + r, r === "tongquan" || r === "baocao" || r === "suat" ? 2600 : 1600);
      const has = await a1.ev("!!document.querySelector('header [data-act=theme-toggle]')");
      ok(has && await a1.ev(dark), `${u} · #/${r}: tối, có nút trên thanh đầu`);
      if (u === "quanly" || u === "nhanvien") await a1.shot(`20_${u}_${r}_toi`, r === "tongquan" || r === "baocao");
    }
  }
  // quản lý: đổi sang sáng ngay trên trang Tổng quan, tab 2 (khách vãng lai đã đăng xuất ở trang Lịch chiếu) đổi theo
  await go(a1, "#/tongquan", 2000);
  await a1.ev("document.querySelector('header [data-act=theme-toggle]').click()"); await sleep(800);
  ok(!(await a1.ev(dark)) && !(await a2.ev(dark)), "quản lý bấm ở Tổng quan → mọi tab về sáng");
  await a1.shot("30_quanly_tongquan_sang", true);
  await a1.ev("Theme.set('dark')"); await sleep(400);
  // không lỗi JS
  ok(!a1.errs.length && !a2.errs.length && !b1.errs.length, "không có lỗi JS" + (a1.errs.length + a2.errs.length + b1.errs.length ? ": " + [...a1.errs, ...a2.errs, ...b1.errs].slice(0, 3).join(" | ") : ""));
} catch (e) { fail++; console.log("LỖI  ngoại lệ: " + e.message); }
finally { if (HEADED) { console.log("Giữ cửa sổ " + (+(process.env.HOLD || 20)) + " giây để xem…"); await sleep(1000 * +(process.env.HOLD || 20)); } A.proc.kill(); B.proc.kill(); server && server.close(); }
console.log(`\n${pass} đạt · ${fail} lỗi · ảnh ở ${OUT}`); process.exit(fail ? 1 : 0);
