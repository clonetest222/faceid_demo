// Kiểm thử kéo thả ở các trang quản lý chuỗi ngoài Tổng quan: Suất chiếu (bảng kéo thả + gõ giờ), Kho phim (Trong kho ↔ Đang chiếu, thẻ rạp),
// Cơ sở & phòng (mẫu phòng → cơ sở), Nhân sự (bảng ca ngày / tuần, điều chuyển nhân viên), Tài khoản & quyền (cột vai trò).
// Khung 1176×897, chuột thật qua CDP. Dữ liệu thật chỉ đụng tới: bật / tắt phát hành một phim rồi trả lại, một ca thử ở ngày xa rồi xoá.
// Đổi quyền tài khoản và điều chuyển nhân viên KHÔNG ghi lên máy chủ: lệnh account_update_s bị chặn ngay trong trang, chỉ kiểm nội dung lệnh.
// Chạy: node tools/e2e-drag.mjs [URL]
import { spawn } from "node:child_process"; import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
const EDGE = process.env.EDGE || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", BASE = process.argv[2] || "http://localhost:8767/", PORT = 9462, sleep = ms => new Promise(r => setTimeout(r, ms));
const edge = spawn(EDGE, ["--headless=new", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling", `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "drag-"))}`, "--window-size=1176,897", "about:blank"], { stdio: "ignore" });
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
const drag = async (from, to, steps = 10, hold = false) => { await mouse("mousePressed", from, { clickCount: 1 }); for (let k = 1; k <= steps; k++) { await mouse("mouseMoved", [from[0] + (to[0] - from[0]) * k / steps, from[1] + (to[1] - from[1]) * k / steps], { buttons: 1 }); await sleep(30); }
  await mouse("mouseMoved", to, { buttons: 1 }); await sleep(120); if (hold) return; await mouse("mouseReleased", to, { clickCount: 1 }); };
const click = async p => { await mouse("mouseMoved", p); await mouse("mousePressed", p, { clickCount: 1 }); await mouse("mouseReleased", p, { clickCount: 1 }); };
// tâm một phần tử (cuộn vào giữa màn hình trước); dx/dy = lệch khỏi tâm
const at = (sel, dx = 0, dy = 0) => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return null; e.scrollIntoView({block:'center'}); const b=e.getBoundingClientRect(); return [b.left+b.width/2+${dx}, b.top+b.height/2+${dy}]})()`);
const rect = sel => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return null; const b=e.getBoundingClientRect(); return [b.left,b.top,b.width,b.height]})()`);
// thả vào thùng rác: thùng rác chỉ nổi lên đáy màn hình khi đang kéo → kéo ra một đoạn, đọc vị trí rồi mới thả vào
const dragToTrash = async from => { await drag(from, [from[0] + 50, from[1] + 40], 4, true); const b = await rect(".bd-trash"), tr = [b[0] + b[2] / 2, b[1] + b[3] / 2]; for (let k = 1; k <= 8; k++) { await mouse("mouseMoved", [from[0] + 50 + (tr[0] - from[0] - 50) * k / 8, from[1] + 40 + (tr[1] - from[1] - 40) * k / 8], { buttons: 1 }); await sleep(30); } await sleep(150); const dbg = await ev(`(()=>{const t=document.querySelector('.bd-trash'),e=document.elementFromPoint(${tr[0]},${tr[1]});return t.className.replace(/.*(rounded-xl)/,'')+' | pos='+getComputedStyle(t).position+' | under='+(e?e.tagName+'.'+String(e.className).slice(0,40):'-')+' | ghost='+((document.querySelector('.bd-ghost')||{}).textContent||'')})()`); await mouse("mouseReleased", tr, { clickCount: 1 }); return dbg; };
const noScroll = () => ev("document.documentElement.scrollWidth - document.documentElement.clientWidth");
const go = async (h, ms = 1200) => { await ev(`location.hash='${h}'; 1`); await sleep(ms); };
const until = async (e, ms = 15000) => { for (let i = 0; i < ms / 300; i++) { if (await ev(e)) return true; await sleep(300); } return false; };   // chờ dữ liệu máy chủ về
const need = async (e, what) => { if (!(await until(e))) throw new Error(what + ": " + await ev("JSON.stringify({view:HR.view,tab:HR.tab,loading:HR.loading,cache:Object.keys(HR.cache),stale:Object.keys(HR.stale||{}),err:HR.err,ver:HR.ver,on:ON(),st:Remote.status,hash:location.hash,pick:DND.pick,busy:DND.busy,drag:!!DND.drag,just:DND.just,main:document.querySelector('main').innerText.slice(0,160)})")); };
const dragDbg = async from => ev(`(()=>{const e=document.elementFromPoint(${from[0]},${from[1]}); return JSON.stringify({drag:!!DND.drag, started:!!(DND.drag&&DND.drag.started), busy:DND.busy, ghost:!!document.querySelector('.bd-ghost'), under:e?e.tagName+'.'+String(e.className).slice(0,50)+(e.closest('[data-dnd]')?' ⊂ '+e.closest('[data-dnd]').dataset.dnd:' (ngoài vật kéo)'):'-', vin:!document.querySelector('#vin .vin-bubble')?.hidden})})()`);
const undo = [];   // việc dọn dẹp chạy ở cuối dù kịch bản lỗi giữa chừng
await send("Runtime.enable"); await send("Page.enable"); await send("Emulation.setFocusEmulationEnabled", { enabled: true });   // Edge chạy ngầm đôi lúc coi trang là "ẩn" → ép luôn ở trạng thái đang xem
 await send("Page.navigate", { url: BASE + "#/dangnhap" }); await sleep(5000);
try {
  for (let i = 0; i < 40 && !(await ev("!!document.querySelector('[data-act=demo-login][data-u=quanly]')")); i++) await sleep(500);
  await ev("sessionStorage.setItem('cinevin-vin-off','1'); 1");   // bài này thử kéo thả: tắt lời nhắc tự mở của trợ lý Bắp (đã có e2e-motion thử riêng)
  await ev("window.confirm=()=>true; localStorage.clear(); document.querySelector('[data-act=demo-login][data-u=quanly]').click(); 1"); await sleep(3000);
  for (let i = 0; i < 20 && !(await ev("isChainManager() && ON()")); i++) await sleep(500);
  if (!(await ev("isChainManager() && ON()"))) throw new Error("Cần đăng nhập quản lý chuỗi và có kết nối máy chủ: " + await ev("JSON.stringify([location.hash, Auth.user && Auth.user.role, Remote.status, typeof ON===\"function\" && ON()])"));

  /* ---------- 1. Suất chiếu ---------- */
  await go("#/suat", 1500);
  check("Suất chiếu: dùng bảng kéo thả (3 bước, thẻ rạp, khay phim, làn phòng, thùng rác) + ô gõ giờ chính xác", await ev("!!document.querySelector('[data-bd-board]') && document.querySelectorAll('[data-bd-cinema]').length===CINEMAS.length && document.querySelectorAll('[data-bd-film]').length>0 && !!document.querySelector('[data-bd-trash]') && document.querySelector('#ns-day')?.type==='date' && !!document.querySelector('[data-act=add-show]')"));
  check("Suất chiếu 1176×897: trang và lưới giờ không cuộn ngang", (await noScroll()) <= 0 && await ev("(e=>e.scrollWidth-e.clientWidth)(document.querySelector('[data-bd-scroll]'))") <= 0);
  await ev("[...document.querySelectorAll('[data-act=bd-day]')][5].click(); 1"); await sleep(700);
  check("Bấm ngày trên bảng → ô Ngày của form đổi theo", await ev("dayKey(S.view.ns.day)===bdDay() && document.querySelector('#ns-day').value===ymd(new Date(bdDay()))"));
  await ev("(()=>{const i=document.querySelector('#ns-time'); i.value='06:10'; i.dispatchEvent(new Event('input',{bubbles:true}));})()"); await sleep(900);
  check("Gõ 06:10 → ô viền đứt “Suất mới” hiện trên làn phòng, trục giờ nới từ 6h", await ev("!!document.querySelector('[data-bd-draft]') && +document.querySelector('[data-bd-board]').dataset.h0<=6 && (b=>b.width>20)(document.querySelector('[data-bd-draft]').getBoundingClientRect())"), await ev("(document.querySelector('[data-bd-draft]')||{}).textContent"));
  await shot("drag_01_suat");
  await ev("(()=>{const i=document.querySelector('#ns-time'); i.value=''; i.dispatchEvent(new Event('input',{bubbles:true}));})()"); await sleep(500);
  await ev("[...document.querySelectorAll('[data-act=bd-day]')][0].click(); 1"); await sleep(500);

  /* ---------- 2. Kho phim ---------- */
  await go("#/phim", 1300);
  check("Kho phim: 2 cột Trong kho / Đang chiếu, thẻ rạp (+ Tất cả rạp), ô Thêm phim viền đứt, bảng tổng hợp còn đủ", await ev("document.querySelectorAll('[data-film-col]').length===2 && document.querySelectorAll('[data-film-cinemas] [data-drop]').length===CINEMAS.filter(c=>c.active!==false).length+1 && !!document.querySelector('[data-film-col=off] [data-act=film-new]') && document.querySelectorAll('[data-act=film-dist]').length===S.films.length*CINEMAS.filter(c=>c.active!==false).length && document.querySelectorAll('[data-act=film-edit]').length===S.films.length"));
  check("Kho phim 1176×897: không cuộn ngang, hai cột cùng thấy", (await noScroll()) <= 0 && await ev("[...document.querySelectorAll('[data-film-col]')].every(e=>e.getBoundingClientRect().width>300)"));
  await shot("drag_02_phim");
  const wc = await ev("workCinema().id");
  // phim đang chiếu ở rạp, ưu tiên phim không có suất sắp chiếu ở rạp này
  const fid = await ev("(()=>{const now=new Date(), up=f=>S.shows.filter(s=>s.filmId===f.id&&s.status!=='cancelled'&&cinemaOf(s).id===workCinema().id&&new Date(s.start)>now).length; const fs=S.films.filter(f=>f.active!==false&&filmAt(workCinema().id,f.id)).sort((a,b)=>up(a)-up(b)); return fs[0]&&fs[0].id})()");
  undo.push(`(async()=>{ if(!filmAt('${wc}','${fid}')) await bdDistribute('${fid}','${wc}',true,true); })()`);
  let from = await at(`[data-film-tile="${fid}"]`), to = await at("[data-film-col=off]", 0, 40); from = await at(`[data-film-tile="${fid}"]`); to = await rect("[data-film-col=off]"); to = [to[0] + to[2] / 2, Math.max(120, to[1] + 30)];
  await drag(from, to, 10, true);
  check("Đang kéo phim: cột đích sáng lên, nhãn nổi nói rõ việc sẽ làm", await ev("document.querySelector('[data-film-col=off]').classList.contains('dnd-over') && /ngừng phát hành/.test((document.querySelector('.bd-ghost')||{}).textContent||'')"), await ev("(document.querySelector('.bd-ghost')||{}).textContent"));
  await shot("drag_03_phim_dang_keo");
  await mouse("mouseReleased", to, { clickCount: 1 }); await sleep(3000);
  check("Thả phim sang “Trong kho” → ngừng phát hành ở rạp đang chọn (máy chủ)", await ev(`!filmAt('${wc}','${fid}') && !!document.querySelector('[data-film-col=off] [data-film-tile="${fid}"]')`));
  // bấm để cầm rồi bấm cột kia (cách cho màn cảm ứng)
  await click(await at(`[data-film-tile="${fid}"]`)); await sleep(300);
  check("Bấm phim = cầm: ô phim viền hồng, thanh “Đang cầm …” hiện ở đáy, hai cột có viền đứt", await ev(`DND.pick && DND.pick.id==='${fid}' && !!document.querySelector('.dnd-held') && document.querySelector('[data-film-col=on]').classList.contains('dnd-can')`));
  to = await rect("[data-film-col=on]"); await click([to[0] + to[2] / 2, to[1] + 14]); await sleep(3000);
  check("Bấm cột “Đang chiếu” → phát hành lại, hết cầm", await ev(`filmAt('${wc}','${fid}') && !DND.pick && !document.querySelector('.dnd-held')`));
  // thả lên thẻ rạp khác
  const other = await ev(`(CINEMAS.find(c=>c.active!==false&&c.id!=='${wc}')||{}).id`), had = await ev(`!!filmAt('${other}','${fid}')`);
  if (had) { await ev(`bdDistribute('${fid}','${other}',false,true)`); await sleep(1500); await ev("render(); 1"); await sleep(300); }
  undo.push(`(async()=>{ if(${had} && !filmAt('${other}','${fid}')) await bdDistribute('${fid}','${other}',true,true); if(!${had} && filmAt('${other}','${fid}')) await bdDistribute('${fid}','${other}',false,true); })()`);
  from = await at(`[data-film-tile="${fid}"]`); to = await rect(`[data-film-cinemas] [data-drop="cin:${other}"]`); if (to[1] < 70) { await ev("window.scrollTo(0,0); 1"); await sleep(200); from = await ev(`(()=>{const b=document.querySelector('[data-film-tile="${fid}"]').getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2]})()`); to = await rect(`[data-film-cinemas] [data-drop="cin:${other}"]`); }
  await drag(from, [to[0] + to[2] / 2, to[1] + to[3] / 2], 12, true); const fd = await dragDbg(from); await mouse("mouseReleased", [to[0] + to[2] / 2, to[1] + to[3] / 2], { clickCount: 1 }); await sleep(3000);
  check("Kéo phim thả lên thẻ rạp khác → phát hành cho rạp đó", await ev(`!!filmAt('${other}','${fid}')`), other + " | " + fd + " | từ " + JSON.stringify(from.map(Math.round)) + " tới " + JSON.stringify(to.map(Math.round)));
  await click(await at(`[data-film-tile="${fid}"] [data-act=film-edit]`)); await sleep(600);
  check("Bấm nút bút trên ô phim → mở hộp sửa phim (không tính là cầm)", await ev("!!document.querySelector('[data-sheet]') && !DND.pick"));
  await ev("document.querySelector('[data-sheet] [data-m=\"close\"]').click(); 1"); await sleep(300);

  /* ---------- 3. Cơ sở & phòng ---------- */
  await go("#/coso", 1300);
  check("Cơ sở & phòng: khay 6 mẫu phòng, mỗi cơ sở là một nơi thả, không cuộn ngang", await ev("document.querySelectorAll('[data-preset-tray] [data-dnd]').length===Object.keys(ROOM_PRESETS).length && document.querySelectorAll('section[data-drop^=\"cin:\"]').length===document.querySelectorAll('[data-act=cinema-edit]').length") && (await noScroll()) <= 0);
  await shot("drag_04_coso");
  await ev("window.scrollTo(0,0); 1"); await sleep(200);
  from = await ev("(()=>{const b=document.querySelector('[data-dnd=\"preset:imax\"]').getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2]})()");
  await drag(from, [from[0] + 40, from[1] + 60], 4, true);
  const sec = await rect('section[data-drop="cin:086"]');
  // cơ sở ở dưới màn hình: giữ chuột sát đáy để trang tự cuộn tới
  if (sec[1] > 700) { for (let k = 0; k < 60; k++) { await mouse("mouseMoved", [from[0] + 40, 880], { buttons: 1 }); await sleep(50); const r = await rect('section[data-drop="cin:086"]'); if (r[1] < 600) break; } }
  const sec2 = await rect('section[data-drop="cin:086"]'); to = [sec2[0] + sec2[2] / 2, Math.min(820, sec2[1] + 40)];
  for (let k = 1; k <= 6; k++) { await mouse("mouseMoved", [from[0] + 40 + (to[0] - from[0] - 40) * k / 6, 820 + (to[1] - 820) * k / 6], { buttons: 1 }); await sleep(30); } await sleep(150);
  check("Đang kéo mẫu phòng: giữ chuột sát đáy thì trang tự cuộn, cơ sở đích sáng lên", sec2[1] < 800 && await ev("document.querySelector('section[data-drop=\"cin:086\"]').classList.contains('dnd-over')"), `y cơ sở ${Math.round(sec[1])} → ${Math.round(sec2[1])}`);
  await mouse("mouseReleased", to, { clickCount: 1 }); await sleep(1800);
  check("Thả mẫu IMAX vào cơ sở 086 → mở trình thiết kế phòng mới với mẫu đó", await ev("location.hash==='#/phong' && RD.on && RD.isNew && RD.cid==='086' && RD.layout && RD.layout.preset==='imax' && RD.meta.kind==='IMAX'"), await ev("RD.rows+'×'+RD.cols+' '+RD.meta.kind"));
  await shot("drag_05_phong_moi");
  await ev("RD.on=false; RD.dirty=false; location.hash='#/coso'; 1"); await sleep(900);

  /* ---------- 4. Nhân sự · bảng ca ---------- */
  await go("#/nhansu", 1500);
  await ev("[...document.querySelectorAll('[data-act=hr-tab]')].find(b=>b.dataset.v==='ca').click(); 1"); await sleep(1500);
  // ngày thử: thứ Ba của tuần cách đây 5 tuần về sau (tránh ca thật)
  const tday = await ev("(()=>{const d=addDays(startOfWeek(addDays(new Date(),35)),1); HR.day=ymd(d); HR.view='day'; HR.onlyShift=false; render(); return HR.day})()"); await need("!!document.querySelector('[data-hr-grid=day] [data-drop]')", "không thấy phần tử chờ #1"); await sleep(600);
  const people = await ev("[...document.querySelectorAll('[data-drop^=\"lane:\"]')].map(e=>e.dataset.drop.slice(5))");
  if (people.length < 2) throw new Error("Cần ≥ 2 nhân viên ở rạp đang chọn để thử bảng ca: " + JSON.stringify(people));
  // dọn ca thử còn sót từ lần chạy lỗi trước (đúng 2 người thử, đúng 4 ngày thử, đúng khung giờ của bài thử, chưa chấm công)
  const stale = await ev(`(async()=>{ const r=await Remote.rpc('shifts_list_s',{p_token:Auth.token,p_from:'${tday}',p_to:ymd(addDays(new Date('${tday}T00:00:00'),3)),p_cinema:workCinema().id}); let n=0; for(const s of r){ if(['${people[0]}','${people[1]}'].includes(s.username) && !s.check_in && s.status==='planned' && ['08:00','10:00'].includes(hhmm(s.start_at)) && ['13:00','15:00'].includes(hhmm(s.end_at))) { await Remote.rpc('shift_delete_s',{p_token:Auth.token,p_id:s.id}); n++; } } if(n){ hrInvalidate(); render(); } return n })()`);
  if (stale) { console.log("  (đã dọn " + stale + " ca thử còn sót)"); await sleep(600); await need("!!document.querySelector('[data-hr-grid=day] [data-drop]')", "bảng ca ngày không hiện lại sau khi dọn"); await sleep(600); }
  const [uA, uB] = people, mine = `HR.cur.shifts.filter(s=>s.day==='${tday}'&&(s.username==='${uA}'||s.username==='${uB}'))`;
  const before = await ev(`${mine}.map(s=>s.id)`);
  undo.push(`(async()=>{ const r=await Remote.rpc('shifts_list_s',{p_token:Auth.token,p_from:'${tday}',p_to:ymd(addDays(new Date('${tday}T00:00:00'),1)),p_cinema:workCinema().id}); for(const s of r){ if(['${uA}','${uB}'].includes(s.username) && !${JSON.stringify(before)}.includes(s.id)) await Remote.rpc('shift_delete_s',{p_token:Auth.token,p_id:s.id}); } hrInvalidate(); })()`);
  check("Bảng ca (ngày): khay 3 ca mẫu + thùng rác, lưới giờ vừa màn hình (không cuộn ngang)", await ev("document.querySelectorAll('[data-hr-tray] [data-dnd^=\"tpl:\"]').length===3 && !!document.querySelector('[data-hr-tray] .bd-trash') && (e=>e.scrollWidth-e.clientWidth)(document.querySelector('[data-hr-grid=day]'))<=1") && (await noScroll()) <= 0, await ev("JSON.stringify([document.querySelectorAll('[data-hr-tray] [data-dnd^=\"tpl:\"]').length, !!document.querySelector('[data-hr-tray] .bd-trash'), (e=>e&&[e.scrollWidth,e.clientWidth])(document.querySelector('[data-hr-grid=day]')), document.documentElement.scrollWidth-document.documentElement.clientWidth, HR.view])"));
  from = await at('[data-dnd="tpl:sang"]'); let lane = await rect(`[data-drop="lane:${uA}"]`); to = [lane[0] + lane[2] * .7, lane[1] + lane[3] / 2];
  await drag(from, to, 10, true);
  check("Đang kéo ca mẫu: khung xem trước nằm đúng 08:00–13:00 dù thả ở đâu trên dòng", await ev("(p=>p && /08:00–13:00/.test(p.textContent))(document.querySelector('.dnd-preview'))"), await ev("(document.querySelector('.dnd-preview')||{}).textContent"));
  await shot("drag_06_ca_dang_keo");
  await mouse("mouseReleased", to, { clickCount: 1 }); await sleep(3500);
  let sid = await ev(`(${mine}.find(s=>s.username==='${uA}'&&hhmm(s.start_at)==='08:00'&&hhmm(s.end_at)==='13:00'&&!${JSON.stringify(before)}.includes(s.id))||{}).id||null`);
  check("Thả ca sáng vào dòng nhân viên → có ca 08:00–13:00, vị trí tự lấy theo vai trò", !!sid && await ev(`(s=>s.duty===dutyOfRole(staffOf('${uA}').role) && s.status==='planned')(shiftOf(${sid}))`), `ca #${sid}`);
  // kéo ca sang phải 2 giờ
  let chip = await rect(`[data-dnd="shift:${sid}"]`); lane = await rect(`[data-drop="lane:${uA}"]`); const perH = lane[2] / 18;
  await drag([chip[0] + 20, chip[1] + chip[3] / 2], [chip[0] + 20 + perH * 2, chip[1] + chip[3] / 2], 10); await sleep(3500);
  check("Kéo ca sang phải 2 giờ → 10:00–15:00 (làm tròn 15 phút)", await ev(`(s=>s && hhmm(s.start_at)==='10:00' && hhmm(s.end_at)==='15:00' && s.username==='${uA}')(shiftOf(${sid}))`), await ev(`(s=>s?hhmm(s.start_at)+'–'+hhmm(s.end_at):'mất')(shiftOf(${sid}))`));
  // kéo sang dòng nhân viên khác
  chip = await rect(`[data-dnd="shift:${sid}"]`); lane = await rect(`[data-drop="lane:${uB}"]`);
  await drag([chip[0] + 20, chip[1] + chip[3] / 2], [chip[0] + 20, lane[1] + lane[3] / 2], 10); await sleep(3500);
  check("Kéo ca sang dòng nhân viên khác → đổi người, giữ giờ", await ev(`(s=>s && s.username==='${uB}' && hhmm(s.start_at)==='10:00')(shiftOf(${sid}))`), await ev(`(s=>s?s.username+' '+hhmm(s.start_at):'mất')(shiftOf(${sid}))`));
  // thả ca mẫu trùng giờ → bị từ chối
  from = await at('[data-dnd="tpl:sang"]'); lane = await rect(`[data-drop="lane:${uB}"]`); to = [lane[0] + lane[2] / 2, lane[1] + lane[3] / 2];
  const nB = await ev(`${mine}.filter(s=>s.username==='${uB}').length`);
  await drag(from, to, 10, true);
  const bad = await ev("document.querySelector('.bd-ghost').classList.contains('bad') && /trùng giờ/.test(document.querySelector('.bd-ghost').textContent)");
  await mouse("mouseReleased", to, { clickCount: 1 }); await sleep(1500);
  check("Thả ca mẫu vào người đã có ca trùng giờ → viền đỏ, không tạo ca", bad && (await ev(`${mine}.filter(s=>s.username==='${uB}').length`)) === nB, `${nB} ca trước và sau`);
  // tuần: kéo sang ô ngày khác
  await ev("[...document.querySelectorAll('[data-act=hr-view]')].find(b=>b.dataset.v==='week').click(); 1"); await need("!!document.querySelector('[data-hr-grid=week] [data-drop]')", "không thấy phần tử chờ #2"); await sleep(600);
  check("Bảng ca (tuần): vừa màn hình, mỗi ô ngày là nơi thả", await ev("(e=>e.scrollWidth-e.clientWidth)(document.querySelector('[data-hr-grid=week]'))<=0 && document.querySelectorAll('[data-drop^=\"cell:\"]').length>=14") && (await noScroll()) <= 0);
  await shot("drag_07_ca_tuan");
  const nextDay = await ev(`ymd(addDays(new Date('${tday}T00:00:00'),2))`);
  from = await at(`[data-dnd="shift:${sid}"]`); to = await at(`[data-drop="cell:${uA}|${nextDay}"]`); from = await ev(`(()=>{const b=document.querySelector('[data-dnd="shift:${sid}"]').getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2]})()`);
  undo[undo.length - 1] = undo[undo.length - 1].replace(`p_to:ymd(addDays(new Date('${tday}T00:00:00'),1))`, `p_to:ymd(addDays(new Date('${tday}T00:00:00'),3))`);
  const wdbg = "kéo " + JSON.stringify(from.map(Math.round)) + "→" + JSON.stringify(to.map(Math.round)) + " | trước=" + await ev(`JSON.stringify((s=>s&&[s.username,s.day])(shiftOf(${sid})))`);
  await drag(from, to, 10, true); const wd = await dragDbg(from); await mouse("mouseReleased", to, { clickCount: 1 }); await sleep(1200); const wtoast = (await ev("(document.querySelector('#toast-root')||{}).textContent||''")) + " | " + wd;
  await until(`(s=>s && s.username==='${uA}' && s.day==='${nextDay}')(shiftOf(${sid})) && !Object.values(HR.loading).some(Boolean)`, 9000);
  check("Tuần: kéo ca sang ô ngày khác của người khác → đổi ngày + đổi người, giữ giờ", await ev(`(s=>s && s.username==='${uA}' && s.day==='${nextDay}' && hhmm(s.start_at)==='10:00')(shiftOf(${sid}))`), await ev(`(s=>s?s.username+' '+s.day+' '+hhmm(s.start_at):'mất')(shiftOf(${sid}))`) + " | " + wdbg + " | toast=" + wtoast + " | " + await ev("JSON.stringify([HR.err, HR.cur.shifts.length, HR.view, Object.keys(HR.cache)])"));
  from = await at(`[data-dnd="shift:${sid}"]`); let tdbg = await dragToTrash(from); await sleep(1200); tdbg += " | toast=" + await ev("(document.querySelector('#toast-root')||{}).textContent||''"); await sleep(2500); tdbg += " | còn=" + await ev(`JSON.stringify((s=>s&&[s.id,s.username,s.day,s.status])(shiftOf(${sid})))`);
  check("Kéo ca vào thùng rác → xoá ca (máy chủ)", await ev(`!shiftOf(${sid})`) && await ev(`Remote.rpc('shifts_list_s',{p_token:Auth.token,p_from:'${nextDay}',p_to:'${nextDay}',p_cinema:workCinema().id}).then(r=>!r.some(s=>s.id==${sid}))`), tdbg);

  /* ---------- 5. Nhân sự · điều chuyển nhân viên ---------- */
  await ev("[...document.querySelectorAll('[data-act=hr-tab]')].find(b=>b.dataset.v==='nv').click(); 1"); await need("document.querySelectorAll('[data-dnd^=\"staff:\"]').length>0", "không thấy phần tử chờ #3"); await sleep(500);
  check("Nhân viên (quản lý chuỗi): mỗi rạp một khung thả (kể cả rạp chưa có ai) + Toàn chuỗi, không cuộn ngang", await ev("document.querySelectorAll('section[data-drop^=\"cin:\"]').length===CINEMAS.length+1") && (await noScroll()) <= 0);
  await shot("drag_08_nhan_vien");
  const st = await ev("(()=>{const s=(HR.cache.staff||[]).find(x=>x.active&&x.cinema_id&&x.role!=='quanly'&&x.username!==Auth.user.username); return s?[s.username,s.cinema_id,s.role,s.display_name]:null})()");
  if (!st) throw new Error("Không có nhân viên nào để thử điều chuyển");
  const dest = await ev(`CINEMAS.find(c=>c.id!=='${st[1]}').id`);
  // chặn lệnh ghi tài khoản: chỉ ghi nhận nội dung lệnh, không gửi lên máy chủ
  await ev("window.__calls=[]; window.__rpc0=Remote.rpc.bind(Remote); Remote.rpc=(n,a)=>n==='account_update_s'?(window.__calls.push(a.p),Promise.resolve(null)):(n==='leave_decide_s'||n==='shift_approve_s')?(window.__calls.push(Object.assign({fn:n},a,{p_token:undefined})),Promise.resolve(null)):window.__rpc0(n,a); 1");
  from = await at(`[data-dnd="staff:${st[0]}"]`, -150); to = await at(`section[data-drop="cin:${dest}"]`); from = await ev(`(()=>{const b=document.querySelector('[data-dnd="staff:${st[0]}"]').getBoundingClientRect();return [b.left+120,b.top+b.height/2]})()`);
  if (from[1] < 70 || from[1] > 880) { await ev(`document.querySelector('[data-dnd="staff:${st[0]}"]').scrollIntoView({block:'center'}); 1`); await sleep(200); from = await ev(`(()=>{const b=document.querySelector('[data-dnd="staff:${st[0]}"]').getBoundingClientRect();return [b.left+120,b.top+b.height/2]})()`); }
  await drag(from, [from[0] + 30, from[1] + 30], 4, true);
  for (let k = 0; k < 80; k++) { const r = await rect(`section[data-drop="cin:${dest}"]`); if (r[1] > 90 && r[1] + 30 < 800) break; await mouse("mouseMoved", [from[0] + 30, r[1] <= 90 ? 30 : 880], { buttons: 1 }); await sleep(50); }
  const dr = await rect(`section[data-drop="cin:${dest}"]`); to = [dr[0] + dr[2] / 2, dr[1] + 20];
  for (let k = 1; k <= 5; k++) { await mouse("mouseMoved", [from[0] + 30 + (to[0] - from[0] - 30) * k / 5, to[1]], { buttons: 1 }); await sleep(30); } await sleep(150);
  await mouse("mouseReleased", to, { clickCount: 1 }); await sleep(4000);
  check("Kéo nhân viên thả vào rạp khác → gửi lệnh điều chuyển đúng người, đúng rạp, giữ nguyên vai trò", await ev(`(c=>c.length===1 && c[0].username==='${st[0]}' && c[0].cinema_id==='${dest}' && c[0].role==='${st[2]}' && c[0].active===true && c[0].pass==='')(window.__calls)`), `${st[0]}: ${st[1]} → ${dest} · ${await ev("JSON.stringify(window.__calls)")}`);
  await ev("window.__calls=[]; hrInvalidate(); render(); 1"); await sleep(1500);
  /* ---------- 5b. duyệt đơn nghỉ phép bằng kéo thả (đơn giả chỉ có trên trang, lệnh duyệt bị chặn, không ghi máy chủ) ---------- */
  await ev("HR.tab='cc'; render(); 1"); await need("Object.keys(HR.cache).some(k=>k.startsWith('leaves:')) && HR.cache[Object.keys(HR.cache).find(k=>k.startsWith('leaves:'))]!==null && !!document.querySelector('#app main table, #app main p')", "tab chấm công không hiện");
  await ev("(()=>{const k=Object.keys(HR.cache).find(k=>k.startsWith('leaves:')); HR.cache[k].unshift({id:999001,username:'thu',display_name:'Đơn Kiểm Thử',kind:'nghi',day_from:ymd(new Date()),day_to:ymd(new Date()),reason:'thử kéo thả',status:'pending',created_at:new Date().toISOString()}); render(); return 1})()"); await sleep(500);
  check("Chấm công & nghỉ phép: đơn chờ duyệt kéo được, có 2 ô thả Duyệt / Từ chối, không cuộn ngang", await ev("!!document.querySelector('[data-dnd=\"leave:999001\"]') && document.querySelectorAll('[data-decide-zones] [data-drop^=\"decide:\"]').length===2") && (await noScroll()) <= 0);
  from = await ev("(()=>{const e=document.querySelector('[data-dnd=\"leave:999001\"]'); e.scrollIntoView({block:'center'}); const b=e.getBoundingClientRect(); return [b.left+90,b.top+b.height/2]})()"); to = await rect('[data-drop="decide:1"]');
  await drag(from, [to[0] + to[2] / 2, to[1] + to[3] / 2], 10, true);
  const lg = await ev("(document.querySelector('.bd-ghost')||{}).textContent||''");
  await shot("drag_11_duyet_don"); await mouse("mouseReleased", [to[0] + to[2] / 2, to[1] + to[3] / 2], { clickCount: 1 }); await sleep(1500);
  check("Kéo đơn thả vào ô Duyệt → gửi lệnh duyệt đúng đơn; nhãn nổi nói rõ việc sẽ làm", /DUYỆT đơn nghỉ phép của Đơn Kiểm Thử/.test(lg) && await ev("(c=>c.length===1 && c[0].fn==='leave_decide_s' && c[0].p_id===999001 && c[0].p_status==='approved')(window.__calls)"), lg + " · " + await ev("JSON.stringify(window.__calls)"));
  await ev("window.__calls=[]; HR.tab='nv'; hrInvalidate(); render(); 1"); await sleep(1500);

  /* ---------- 6. Tài khoản & quyền ---------- */
  await go("#/quyen", 800); await need("document.querySelectorAll('[data-dnd^=\"acc:\"]').length>0", "không thấy phần tử chờ #4"); await sleep(500);
  check("Tài khoản & quyền: 5 cột vai trò là nơi thả, tài khoản kéo được (trừ chính mình), còn đủ nút sửa / mật khẩu / khoá, không cuộn ngang", await ev("document.querySelectorAll('[data-role-col][data-drop]').length===5 && document.querySelectorAll('[data-dnd^=\"acc:\"]').length>0 && !document.querySelector('[data-dnd=\"acc:'+Auth.user.username+'\"]') && document.querySelectorAll('[data-act=acc-edit]').length>0 && document.querySelectorAll('[data-act=acc-pass]').length>0 && document.querySelectorAll('[data-act=acc-active]').length>0 && !!document.querySelector('#user-q')") && (await noScroll()) <= 0);
  await shot("drag_09_quyen");
  const ac = await ev("(()=>{const u=(S.view.users||[]).find(x=>x.role==='phucvu'&&x.active!==false)||(S.view.users||[]).find(x=>x.role==='nhanvien'&&x.active!==false&&x.username!==Auth.user.username); return u?[u.username,u.role,u.cinema_id||'',u.display_name]:null})()");
  if (!ac) throw new Error("Không có tài khoản nhân viên để thử đổi quyền");
  const newRole = ac[1] === "kythuat" ? "nhanvien" : "kythuat";
  from = await at(`[data-dnd="acc:${ac[0]}"]`, -40); to = await rect(`[data-role-col="${newRole}"]`); from = await ev(`(()=>{const b=document.querySelector('[data-dnd="acc:${ac[0]}"]').getBoundingClientRect();return [b.left+60,b.top+b.height/2]})()`);
  await drag(from, [to[0] + to[2] / 2, to[1] + 24], 12, true);
  check("Đang kéo tài khoản: cột vai trò đích sáng lên, nhãn nổi ghi vai trò mới", await ev(`document.querySelector('[data-role-col="${newRole}"]').classList.contains('dnd-over') && /thành /.test(document.querySelector('.bd-ghost').textContent)`), await ev("document.querySelector('.bd-ghost').textContent"));
  await shot("drag_10_quyen_dang_keo");
  await mouse("mouseReleased", [to[0] + to[2] / 2, to[1] + 24], { clickCount: 1 }); await sleep(4000);
  check("Thả tài khoản vào cột vai trò khác → gửi lệnh đổi quyền đúng tài khoản, đúng vai trò, giữ rạp", await ev(`(c=>c.length===1 && c[0].username==='${ac[0]}' && c[0].role==='${newRole}' && (c[0].cinema_id||'')===(${JSON.stringify(ac[2])}||workCinema().id) && c[0].pass==='')(window.__calls)`), `${ac[0]}: ${ac[1]} → ${newRole} · ${await ev("JSON.stringify(window.__calls)")}`);
  await ev("Remote.rpc=window.__rpc0; S.view.users=null; render(); 1"); await sleep(2500);
  check("Máy chủ không bị đổi: tài khoản vẫn giữ vai trò cũ sau khi tải lại", await ev(`(u=>u && u.role==='${ac[1]}')((S.view.users||[]).find(x=>x.username==='${ac[0]}'))`));
  await ev(`(()=>{const e=document.querySelector('[data-dnd="acc:${ac[0]}"]'); e.scrollIntoView({block:'center'}); return 1})()`);
  await click(await at(`[data-dnd="acc:${ac[0]}"] [data-act=acc-edit]`)); await sleep(600);
  check("Bấm nút bút trên tài khoản → mở hộp sửa (không tính là cầm)", await ev("!!document.getElementById('ac-role') && !DND.pick"));
  await ev("document.querySelector('[data-sheet] [data-m=\"close\"]').click(); 1"); await sleep(300);

  /* ---------- 7. điện thoại ---------- */
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }); await sleep(600);
  const mob = [];
  for (const h of ["#/phim", "#/coso", "#/quyen", "#/nhansu", "#/suat"]) { await go(h, 1300); mob.push(h + ":" + await noScroll()); }
  check("Điện thoại 390px: các trang không tràn ngang", mob.every(x => +x.split(":")[1] <= 2), mob.join(" "));
  await send("Emulation.clearDeviceMetricsOverride");
} catch (e) { check("Kịch bản chạy trọn", false, e.message); }
// dọn dẹp: trả lại mọi thay đổi thử
for (const u of undo.reverse()) { try { await ev(u); await sleep(800); } catch (e) { console.log("  (dọn dẹp lỗi)", e.message); } }
check("Không có lỗi JS", errs.filter(e => !/favicon|net::ERR/.test(e)).length === 0, errs.slice(0, 2).join(" | "));
console.log(`\n${res.filter(r => r.startsWith("PASS")).length} PASS, ${res.filter(r => r.startsWith("FAIL")).length} FAIL`);
edge.kill(); process.exit(res.some(r => r.startsWith("FAIL")) ? 1 : 0);
