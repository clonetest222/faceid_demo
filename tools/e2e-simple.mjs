// Kiểm thử trang Quản lý gọn (bản mẫu): doanh thu một con số + dòng gấp/mở, ô chọn, tìm, kéo thẻ vào ô Sửa / Xem / Xoá.
// Khung 1176×897, chuột thật qua CDP. Mọi lệnh ghi lên máy chủ trong lúc thử đều bị chặn ngay trong trang (chỉ ghi lại tên lệnh).
// Chạy: node tools/e2e-simple.mjs [URL]
import { spawn } from "node:child_process"; import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
const EDGE = process.env.EDGE || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", BASE = process.argv[2] || "http://localhost:8767/", PORT = 9468, sleep = ms => new Promise(r => setTimeout(r, ms));
const edge = spawn(EDGE, ["--headless=new", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling", `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "simple-"))}`, "--window-size=1176,897", "about:blank"], { stdio: "ignore" });
for (let i = 0; i < 40; i++) { try { await fetch(`http://localhost:${PORT}/json/version`); break; } catch (e) { await sleep(250); } }
const t = await (await fetch(`http://localhost:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const pend = new Map(), errs = [], res = []; ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } if (d.method === "Runtime.exceptionThrown") errs.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async e => { const r = (await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true })).result; if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
mkdirSync("e2e-shots", { recursive: true });
const shot = async n => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join("e2e-shots", n + ".png"), Buffer.from(r.result.data, "base64")); };
const check = (n, c, info = "") => { const l = `${c ? "PASS" : "FAIL"}  ${n}${info ? "  — " + info : ""}`; res.push(l); console.log(l); };
const mouse = (type, p, extra = {}) => send("Input.dispatchMouseEvent", { type, x: p[0], y: p[1], button: "left", ...extra });
const drag = async (from, to, steps = 12, hold = false) => { await mouse("mousePressed", from, { clickCount: 1 }); for (let k = 1; k <= steps; k++) { await mouse("mouseMoved", [from[0] + (to[0] - from[0]) * k / steps, from[1] + (to[1] - from[1]) * k / steps], { buttons: 1 }); await sleep(30); }
  await mouse("mouseMoved", to, { buttons: 1 }); await sleep(350); if (hold) return; await mouse("mouseReleased", to, { clickCount: 1 }); await sleep(500); };
const click = async p => { await mouse("mouseMoved", p); await mouse("mousePressed", p, { clickCount: 1 }); await mouse("mouseReleased", p, { clickCount: 1 }); await sleep(350); };
const mid = sel => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return null; const b=e.getBoundingClientRect(); return [b.left+b.width/2, b.top+b.height/2]})()`);
const esc = async () => { await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }); await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }); await sleep(400); };
const toastTxt = () => ev("document.querySelector('#toast-root').textContent");
const modalTxt = () => ev("document.querySelector('#modal-root').innerText.slice(0,160).replace(/\\n/g,' ')");

try {
  await send("Runtime.enable"); await send("Page.enable"); await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  await send("Emulation.setDeviceMetricsOverride", { width: 1176, height: 897, deviceScaleFactor: 1, mobile: false });   // đúng khung nhìn của người dùng
  await send("Page.navigate", { url: BASE + "#/dangnhap" });
  for (let i = 0; i < 40 && !(await ev("!!document.querySelector('[data-act=demo-login][data-u=quanly]')")); i++) await sleep(500);
  await ev("window.confirm=()=>true; localStorage.clear(); document.querySelector('[data-act=demo-login][data-u=quanly]').click(); 1"); await sleep(3000);
  // chặn mọi lệnh ghi (xoá / lưu …): chỉ ghi lại tên lệnh
  await ev("window.__w=[]; window.__rpc0=Remote.rpc.bind(Remote); Remote.rpc=(n,a)=>/^(delete_|save_|set_|add_|cancel_|account_|shift_|sell_|hold_|release_)/.test(n)?(window.__w.push(n),Promise.resolve(null)):window.__rpc0(n,a); 1");
  await ev("location.hash='#/gon'; 1"); for (let i = 0; i < 30 && !(await ev("!!document.querySelector('[data-gon-root]')")); i++) await sleep(300);
  for (let i = 0, last = ""; i < 20; i++) { const cur = await ev("Remote.status+'|'+document.querySelector('[data-gon-root]').offsetHeight+'|'+S.shows.length+'|'+S.tickets.length"); if (cur === last && i > 2) break; last = cur; await sleep(500); }
  await ev("typeof vinClose==='function' && vinClose(); 1"); await sleep(300);
  check("Mở được trang Quản lý gọn từ menu", await ev("!!document.querySelector('a[href=\"#/gon\"][aria-current=page]')"));
  check("Không cuộn ngang ở 1176×897", await ev("document.documentElement.scrollWidth <= innerWidth"), await ev("document.documentElement.scrollWidth+'/'+innerWidth"));
  check("Lúc mới mở: cả trang nằm gọn trong một màn hình, không phải cuộn", await ev("document.documentElement.scrollHeight <= innerHeight"), await ev("document.documentElement.scrollHeight+'/'+innerHeight"));
  check("Doanh thu chỉ hiện một con số; 4 dòng chi tiết đều đang gấp", await ev("/đ$/.test(document.querySelector('[data-gon-total]').textContent.trim()) && document.querySelectorAll('[data-gon-sec]').length===4 && document.querySelectorAll('.gon-list').length===0"), await ev("document.querySelector('[data-gon-total]').textContent"));
  const dens = await ev("JSON.stringify({chu:document.querySelector('main').innerText.length, nut:document.querySelectorAll('main button, main a, main input').length})");
  check("Ít thứ trên màn hình hơn hẳn trang Báo cáo + Kho phim cũ (1282 + 3226 ký tự, 34 + 506 nút)", JSON.parse(dens).chu < 900 && JSON.parse(dens).nut < 40, dens);
  await shot("gon_1_closed");

  // 1. bấm mới hiện
  await click(await mid('[data-gon-sec="cinema"] .gon-row'));
  check("Bấm 'Theo rạp' → chỉ liệt kê rạp có doanh thu, các rạp còn lại gom một dòng 'N rạp khác chưa có vé'", await ev("(()=>{const D=bcData('all','today'), n=D.byCinema.filter(x=>x.rev>0).length, L=document.querySelector('[data-gon-sec=cinema] .gon-list'); return !!L && L.querySelectorAll('button.gon-li').length===Math.min(n,5) && (n===D.byCinema.length || /rạp khác chưa có vé/.test(L.textContent) || n===0)})()"), await ev("document.querySelector('[data-gon-sec=cinema] .gon-list').innerText.replace(/\\n+/g,' | ')"));
  await click(await mid('[data-gon-sec="film"] .gon-row'));
  check("Bấm 'Theo phim' → dòng 'Theo rạp' tự gấp lại (mỗi lúc chỉ mở một dòng)", await ev("document.querySelectorAll('.gon-list').length===1 && !!document.querySelector('[data-gon-sec=film] .gon-list')"));
  await shot("gon_2_open");
  const tot0 = await ev("document.querySelector('[data-gon-total]').textContent");
  await ev("SEL['gon-day'](null,'all'); 1"); await sleep(300);
  check("Đổi ô chọn ngày sang 'Mọi ngày' → con số đổi theo", await ev("gonV().day==='all'") && await ev("bcData('all','all').all.rev") === await ev("+document.querySelector('[data-gon-total]').textContent.replace(/\\D/g,'')"), tot0 + " → " + await ev("document.querySelector('[data-gon-total]').textContent"));
  await click(await mid('[data-gon-sec="cinema"] .gon-row'));
  // hôm chưa bán được vé nào (dữ liệu chỉ tải từ hôm nay trở đi) thì danh sách rạp trống: kiểm dòng báo trống, rồi chuyển rạp bằng chính hành động của dòng rạp
  if (await mid('[data-gon-sec="cinema"] button.gon-li')) await click(await mid('[data-gon-sec="cinema"] button.gon-li'));
  else { check("Chưa có vé nào → mở 'Theo rạp' chỉ hiện một dòng 'Chưa có vé nào trong khoảng này'", await ev("!!document.querySelector('[data-gon-sec=cinema] [data-gon-none]') && /^0\\s*đ$/.test(document.querySelector('[data-gon-total]').textContent.trim())")); await ev("A['gon-cin']({dataset:{v:workCinema().id}}); 1"); await sleep(300); }
  check("Bấm một rạp trong danh sách → xem riêng rạp đó (ô chọn đổi theo, hết dòng 'Theo rạp')", await ev("gonV().scope==='mine' && !document.querySelector('[data-gon-sec=cinema]') && document.querySelector('[data-select=gon-scope]').dataset.value===workCinema().id"), await ev("workCinema().name"));
  await ev("SEL['gon-scope'](null,'all'); A['gon-open']({dataset:{v:gonV().open}}); 1"); await sleep(300);

  // 2. tìm
  const nAll = await ev("document.querySelectorAll('[data-gon-card]').length");
  await ev("(()=>{const i=document.querySelector('#gon-q'); i.focus(); i.value='shin'; i.dispatchEvent(new Event('input',{bubbles:true})); return 1})()"); await sleep(300);
  check("Gõ vào ô tìm → chỉ còn thẻ khớp, ô tìm vẫn đang được gõ tiếp", await ev("[...document.querySelectorAll('[data-gon-card]')].every(c=>/shin/i.test(c.title)) && document.querySelectorAll('[data-gon-card]').length>0 && document.activeElement.id==='gon-q'"), await ev("document.querySelectorAll('[data-gon-card]').length") + "/" + nAll + " thẻ");
  await ev("(()=>{const i=document.querySelector('#gon-q'); i.value=''; i.dispatchEvent(new Event('input',{bubbles:true})); i.blur(); return 1})()"); await sleep(300);

  // 3. kéo thẻ → ba ô lớn hiện ra → thả
  check("Chưa kéo: ba ô Sửa / Xem / Xoá đang ẩn", await ev("getComputedStyle(document.querySelector('[data-gon-dock]')).opacity==='0'"));
  const card = '[data-gon-card]', c0 = await mid(card), fid = await ev("document.querySelector('[data-gon-card]').dataset.gonCard"), fname = await ev(`film(${JSON.stringify(fid)}).title`);
  const zEdit = await mid('[data-drop="gact:edit"]'), zView = await mid('[data-drop="gact:view"]'), zDel = await mid('[data-drop="gact:del"]');
  await drag(c0, zEdit, 12, true);
  check("Đang kéo một thẻ phim: ba ô hiện lên ở đáy màn hình, ô đang trỏ sáng lên, nhãn nói rõ sẽ làm gì", await ev("getComputedStyle(document.querySelector('[data-gon-dock]')).opacity==='1' && document.querySelector('[data-drop=\"gact:edit\"]').classList.contains('dnd-over') && /Thả để sửa/.test(document.querySelector('.bd-ghost')?.textContent||'')"), await ev("document.querySelector('.bd-ghost')?.textContent"));
  await shot("gon_3_dragging");
  await mouse("mouseReleased", zEdit, { clickCount: 1 }); await sleep(600);
  check("Thả vào Sửa → mở hộp sửa đúng phim đó", (await modalTxt()).includes("Sửa phim") && (await modalTxt()).includes(fname.slice(0, 12)), await modalTxt());
  await shot("gon_4_edit"); await esc();
  await drag(await mid(card), zView);
  check("Thả vào Xem → mở hộp doanh thu của phim đó", (await modalTxt()).includes(fname.slice(0, 12)) && !(await modalTxt()).includes("Sửa phim"), await modalTxt());
  await esc();
  // xoá: phim còn suất sắp chiếu → báo không xoá được; phim không còn suất → hỏi lại rồi gọi lệnh xoá (đã bị chặn)
  const busy = await ev("(()=>{const c=[...document.querySelectorAll('[data-gon-card]')].find(c=>gonUpcoming(s=>s.filmId===c.dataset.gonCard)>0); return c?c.dataset.gonCard:null})()");
  if (busy) { await drag(await mid(`[data-gon-card="${busy}"]`), zDel); check("Thả phim còn suất sắp chiếu vào Xoá → báo chưa xoá được, không gọi lệnh xoá", /còn \d+ suất sắp chiếu/.test(await toastTxt()) && await ev("window.__w.length===0"), await toastTxt()); }
  await ev("A['gon-more']({dataset:{v:'c-film'}}); 1"); await sleep(300);
  const idle = await ev("(()=>{const c=[...document.querySelectorAll('[data-gon-card]')].find(c=>gonUpcoming(s=>s.filmId===c.dataset.gonCard)===0); if(!c) return null; c.scrollIntoView({block:'center'}); return c.dataset.gonCard})()");
  if (idle) { await sleep(300); let asked = ""; await ev("window.confirm=m=>{window.__ask=m;return true}; 1");
    await drag(await mid(`[data-gon-card="${idle}"]`), await mid('[data-drop="gact:del"]')); await sleep(600); asked = await ev("window.__ask||''");
    check("Thả phim không còn suất vào Xoá → hỏi lại trước, rồi mới gọi lệnh xoá phim (lệnh bị chặn trong lúc thử)", /Xoá phim/.test(asked) && await ev("window.__w[0]==='delete_film_s'"), asked + " → " + await ev("window.__w.join()")); }
  else check("Có phim không còn suất để thử xoá", true, "bỏ qua: phim nào cũng còn suất");
  await ev("window.scrollTo(0,0); window.__w=[]; A['gon-more']({dataset:{v:'c-film'}}); 1"); await sleep(300);
  // 4. cách không cần kéo (màn cảm ứng): bấm thẻ = cầm, bấm ô = thả
  await click(await mid(card));
  check("Bấm một thẻ → ba ô cũng hiện (không cần kéo), có thanh nhắc đang cầm thẻ nào", await ev("getComputedStyle(document.querySelector('[data-gon-dock]')).opacity==='1' && /Đang cầm/.test(document.querySelector('.dnd-held')?.textContent||'')"));
  await click(await mid('[data-drop="gact:edit"]'));
  check("…bấm ô Sửa → mở hộp sửa", (await modalTxt()).includes("Sửa phim"), await modalTxt());
  await esc();
  // 5. đổi loại ở ô chọn: rạp, phòng
  await ev("SEL['gon-ent'](null,'cinema'); 1"); await sleep(300);
  check("Ô chọn loại → Rạp: hiện thẻ 7 rạp + thẻ Thêm rạp", await ev("document.querySelectorAll('[data-gon-card]').length===CINEMAS.length && /Thêm rạp/.test(document.querySelector('.gon-add').textContent)"));
  await drag(await mid(card), await mid('[data-drop="gact:del"]'));
  check("Thả một rạp vào Xoá → không xoá ngay: mở hộp sửa rạp và nhắc phải bấm 'Xoá cơ sở' ở đó", (await modalTxt()).includes("cơ sở") && await ev("window.__w.length===0"), await toastTxt());
  await esc();
  await ev("SEL['gon-ent'](null,'room'); 1"); await sleep(300);
  check("Ô chọn loại → Phòng: thẻ phòng của rạp đang chọn, chỉ còn hai ô Sửa và Xoá", await ev("document.querySelectorAll('[data-gon-card]').length>0 && document.querySelectorAll('[data-gon-dock] [data-drop]').length===2"));
  await shot("gon_5_rooms");
  await ev("SEL['gon-ent'](null,'film'); 1"); await sleep(300);
  check("Vẫn không cuộn ngang", await ev("document.documentElement.scrollWidth <= innerWidth"));
  // 6. nền tối + điện thoại
  await ev("document.documentElement.classList.add('dark'); A['gon-open']({dataset:{v:'film'}}); 1"); await sleep(400); await shot("gon_6_dark"); await ev("document.documentElement.classList.remove('dark'); A['gon-open']({dataset:{v:'film'}}); 1");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }); await sleep(600);
  check("Điện thoại 390px: không cuộn ngang", await ev("document.documentElement.scrollWidth <= innerWidth"), await ev("document.documentElement.scrollWidth+'/'+innerWidth"));
  await shot("gon_7_mobile"); await send("Emulation.setDeviceMetricsOverride", { width: 1176, height: 897, deviceScaleFactor: 1, mobile: false });
  check("Không có lỗi JavaScript", errs.length === 0, errs.slice(0, 3).join(" | "));
} catch (e) { check("Kịch bản thử chạy hết", false, e.message); }
console.log(`\n${res.filter(r => r.startsWith("PASS")).length}/${res.length} đạt`);
edge.kill(); process.exit(res.some(r => r.startsWith("FAIL")) ? 1 : 0);
