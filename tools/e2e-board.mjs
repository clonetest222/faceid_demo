// Kiểm thử bảng kéo thả ở Tổng quan (quản lý chuỗi): kéo phim thả vào phòng đúng giờ → thêm suất; kéo suất đổi giờ, đổi phòng; hoàn tác;
// thả vào chỗ trùng bị từ chối; bấm phim rồi bấm phòng (điện thoại); kéo phim vào thùng rác / thẻ rạp = ngừng / phát hành; kéo suất vào thùng rác = huỷ;
// bấm thẻ rạp đổi rạp; điện thoại không tràn ngang. Dùng chuột thật qua CDP; suất thử tự huỷ ở cuối. Chạy: node tools/e2e-board.mjs [URL]
import { spawn } from "node:child_process"; import { mkdtempSync, writeFileSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
const EDGE = process.env.EDGE || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", BASE = process.argv[2] || "http://localhost:8767/", PORT = 9461, sleep = ms => new Promise(r => setTimeout(r, ms));
const edge = spawn(EDGE, ["--headless=new", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling", `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "board-"))}`, "--window-size=1176,897", "about:blank"], { stdio: "ignore" });
for (let i = 0; i < 40; i++) { try { await fetch(`http://localhost:${PORT}/json/version`); break; } catch (e) { await sleep(250); } }
const t = await (await fetch(`http://localhost:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const pend = new Map(), errs = [], res = []; ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } if (d.method === "Runtime.exceptionThrown") errs.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async e => { const r = (await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true })).result; if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
const shot = async n => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join("e2e-shots", n + ".png"), Buffer.from(r.result.data, "base64")); };
const check = (n, c, info = "") => { const l = `${c ? "PASS" : "FAIL"}  ${n}${info ? "  — " + info : ""}`; res.push(l); console.log(l); };
const drag = async (from, to, steps = 10, hold = false) => { await send("Input.dispatchMouseEvent", { type: "mousePressed", x: from[0], y: from[1], button: "left", clickCount: 1 }); for (let k = 1; k <= steps; k++) { await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: from[0] + (to[0] - from[0]) * k / steps, y: from[1] + (to[1] - from[1]) * k / steps, button: "left", buttons: 1 }); await sleep(30); }
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: to[0], y: to[1], button: "left", buttons: 1 }); await sleep(120); if (hold) return; await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: to[0], y: to[1], button: "left", clickCount: 1 }); };
// thùng rác chỉ nổi lên (cố định ở đáy màn hình) khi đang kéo → kéo ra một đoạn, đọc vị trí thùng rác rồi mới thả vào
const dragToTrash = async from => { await drag(from, [from[0] + 60, from[1] + 40], 4, true); const tr = await ev("__c('[data-bd-trash]')"); for (let k = 1; k <= 8; k++) { await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: from[0] + 60 + (tr[0] - from[0] - 60) * k / 8, y: from[1] + 40 + (tr[1] - from[1] - 40) * k / 8, button: "left", buttons: 1 }); await sleep(30); } await sleep(120); const dbg = await ev(`(()=>{const t=document.querySelector('[data-bd-trash]'),e=document.elementFromPoint(${tr[0]},${tr[1]});return 'kéo='+!!(BD.drag&&BD.drag.started)+' bận='+BD.busy+' thùng='+getComputedStyle(t).position+(t.classList.contains('bd-over')?'+over':'')+' dưới='+(e?e.tagName+'.'+String(e.className).slice(0,30):'-')+' nhãn='+((document.querySelector('.bd-ghost')||{}).textContent||'')})()`); await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: tr[0], y: tr[1], button: "left", clickCount: 1 }); return dbg; };
// hàm trong trang: tìm giờ trống (phút từ 0h) cho phim trong phòng; toạ độ màn hình của một giờ trên làn phòng (cuộn cho giờ đó nằm giữa lưới)
await send("Runtime.enable"); await send("Page.enable"); await send("Emulation.setFocusEmulationEnabled", { enabled: true });   // Edge chạy ngầm đôi lúc coi trang là "ẩn" → ép luôn ở trạng thái đang xem
 await send("Page.navigate", { url: BASE + "#/dangnhap" }); await sleep(5000);
const HELP = `window.__free=(rid,fid,from)=>{const c=bdCtx(),dur=film(fid).dur+15;for(let m=Math.max(from,c.h0*60);m<=(c.h0+c.span)*60-dur;m+=5){const s0=new Date(new Date(c.day).getTime()+m*60000);if(!bdCheck(rid,s0,new Date(+s0+dur*60000),null))return m}return null};
window.__at=(rid,min)=>{const c=bdCtx(),sc=document.querySelector('[data-bd-scroll]'),lane=document.querySelector('[data-bd-lane="'+rid+'"]');lane.scrollIntoView({block:'center'});const f=(min/60-c.h0)/c.span;sc.scrollLeft=Math.max(0,128+f*lane.offsetWidth-sc.clientWidth/2);const r=lane.getBoundingClientRect();return [r.left+f*r.width+1,r.top+r.height/2]};
window.__c=sel=>{const b=document.querySelector(sel).getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2]};
window.__min=s=>{const d=new Date(s.start),c=bdCtx();return Math.round((d-new Date(c.day))/60000)};1`;
try {
  for (let i = 0; i < 40 && !(await ev("!!document.querySelector('[data-act=demo-login][data-u=quanly]')")); i++) await sleep(500);   // chờ trang đăng nhập tải xong
  await ev("sessionStorage.setItem('cinevin-vin-off','1'); 1");   // tắt lời nhắc tự mở của trợ lý Bắp (bài này thử kéo thả)
  await ev("window.confirm=()=>true; localStorage.clear(); document.querySelector('[data-act=demo-login][data-u=quanly]').click(); 1"); await sleep(3000);
  await ev("location.hash='#/tongquan'; 1"); await sleep(1500); await ev(HELP);
  await ev("(async()=>{ if (!filmAt('086','f59')) await bdDistribute('f59','086',true,true); })()"); await sleep(500);   // trả lại phim bị ngừng do lần chạy lỗi trước
  for (let i = 0; i < 40 && !(await ev("document.querySelectorAll('[data-bd-cinema]').length===7 && document.querySelectorAll('[data-bd-film]').length>3")); i++) await sleep(300);   // chờ dữ liệu máy chủ về
  check("Tổng quan: bảng kéo thả có nút ? (hướng dẫn gom vào Bắp), 7 thẻ rạp, khay phim, làn phòng, thùng rác", await ev("isChainManager() && document.querySelectorAll('[data-bd-cinema]').length===7 && document.querySelectorAll('[data-bd-film]').length>3 && document.querySelectorAll('[data-bd-lane]').length===roomsOf(workCinema().id).length && !!document.querySelector('[data-bd-trash]') && !!document.querySelector('[data-bd-zone]') && !!document.querySelector('[data-act=vin-help]') && !document.querySelector('[data-dnd-guide]')"), await ev("JSON.stringify([isChainManager(), document.querySelectorAll('[data-bd-cinema]').length, document.querySelectorAll('[data-bd-film]').length, document.querySelectorAll('[data-bd-lane]').length, roomsOf(workCinema().id).length, !!document.querySelector('[data-bd-trash]'), /Kéo phim thả vào phòng/.test(document.body.innerText), (document.querySelector('[data-bd-zone]')||{innerText:''}).innerText.slice(0,0)])"));
  await ev("[...document.querySelectorAll('[data-act=bd-day]')][9].click(); 1"); await sleep(900); await ev(HELP);
  const day = await ev("bdCtx().day"), fid = await ev("document.querySelector('[data-bd-film]').dataset.bdFilm");
  // hai phòng còn chỗ trống buổi chiều (phòng mẫu của demo thường kín lịch cả ngày)
  const rooms = await ev(`roomsOf(workCinema().id).filter(r=>r.active!==false&&__free(r.id,'${fid}',13*60)!==null&&__free(r.id,'${fid}',__free(r.id,'${fid}',13*60)+180)!==null).map(r=>r.id)`), rA = rooms[0], rB = rooms[1];
  if (!rA || !rB) throw new Error("Không đủ 2 phòng còn chỗ trống để thử: " + JSON.stringify(rooms));
  await shot("board_01_tong_quan");
  const lay = await ev("(()=>{const q=s=>document.querySelector(s),ov=e=>e.scrollWidth-e.clientWidth;return {page:ov(document.documentElement),cin:ov(q('[data-bd-cinemas]')),days:ov(q('[data-bd-days]')),grid:ov(q('[data-bd-scroll]')),h1:ov(q('header h1')),mode:q('[data-bd-scroll]').dataset.bdMode,out:[...document.querySelectorAll('[data-bd-show]')].filter(e=>e.getBoundingClientRect().right>q('[data-bd-scroll]').getBoundingClientRect().right+1).length}})()");
  check("Màn 1176×897: KHÔNG cuộn ngang ở đâu cả (trang, thẻ rạp, ngày, lưới giờ), mọi suất nằm trọn trong lưới, tiêu đề không bị cắt", lay.page <= 0 && lay.cin <= 0 && lay.days <= 0 && lay.grid <= 0 && lay.h1 <= 0 && lay.mode === "fit" && lay.out === 0, JSON.stringify(lay));
  await ev("document.querySelector('[data-bd-zone]').scrollIntoView({block:'start'}); window.scrollBy(0,-80); 1"); await sleep(300);
  check("Khay phim là lưới poster: thấy ≥ 12 phim cùng lúc, có lọc Đang chiếu / Tất cả", (await ev("[...document.querySelectorAll('[data-bd-film]')].filter(e=>{const b=e.getBoundingClientRect();return b.width>0&&b.top>=0&&b.bottom<=innerHeight}).length")) >= 12 && await ev("document.querySelectorAll('[data-act=bd-filter]').length===2"), await ev("[...document.querySelectorAll('[data-bd-film]')].filter(e=>{const b=e.getBoundingClientRect();return b.width>0&&b.top>=0&&b.bottom<=innerHeight}).length + ' phim trong khung nhìn'"));
  // 1. kéo phim từ khay thả vào phòng A lúc trống đầu tiên sau 13:00
  const m1 = await ev(`__free('${rA}','${fid}',13*60)`); let to = await ev(`__at('${rA}',${m1})`); await ev(`document.querySelector('[data-bd-film="${fid}"]').scrollIntoView({block:'nearest'}); 1`); to = await ev(`__at('${rA}',${m1})`); let from = await ev(`__c('[data-bd-film="${fid}"]')`);
  console.log("  toạ độ kéo:", JSON.stringify(from.map(Math.round)), "→", JSON.stringify(to.map(Math.round)), "khung", await ev("innerWidth+'x'+innerHeight"));
  await drag(from, to, 12, true);
  check("Đang kéo phim: có khung xem trước ghi giờ trên làn phòng và nhãn nổi theo chuột", await ev("!!document.querySelector('.bd-preview') && /\\d\\d:\\d\\d – \\d\\d:\\d\\d/.test(document.querySelector('.bd-preview').textContent) && !!document.querySelector('.bd-ghost') && document.body.classList.contains('bd-dragging')"), await ev("document.querySelector('.bd-preview')?.textContent"));
  await shot("board_02_dang_keo");
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: to[0], y: to[1], button: "left", clickCount: 1 }); await sleep(3500);
  const sid = await ev(`(S.shows.find(s=>s.status!=='cancelled'&&s.roomId==='${rA}'&&s.filmId==='${fid}'&&dayKey(s.start)==='${day}'&&Math.abs(__min(s)-${m1})<=15)||{}).id||null`);
  check("Thả phim vào phòng → thêm suất đúng phòng, đúng giờ (làm tròn 5 phút), nút Hoàn tác bật", !!sid && await ev("!!BD.undo && BD.undo.t==='add' && !document.querySelector('[data-act=bd-undo]').disabled"), `suất ${sid} lúc ${sid ? await ev(`hhmm(show('${sid}').start)`) : "?"} (định ${Math.floor(m1 / 60)}:${String(m1 % 60).padStart(2, "0")})`);
  // 2. kéo suất sang phải → đổi giờ
  await ev(HELP); const m0 = await ev(`__min(show('${sid}'))`), m2 = await ev(`__free('${rA}','${fid}',${m0}+180)`);
  await ev(`__at('${rA}',${Math.round((m0 + m2) / 2)})`); let b = await ev(`(()=>{const r=document.querySelector('[data-bd-show="${sid}"]').getBoundingClientRect();return [r.left+12,r.top+r.height/2]})()`); let dst = await ev(`(()=>{const c=bdCtx(),lane=document.querySelector('[data-bd-lane="${rA}"]'),r=lane.getBoundingClientRect();return [r.left+(${m2}/60-c.h0)/c.span*r.width+13,r.top+r.height/2]})()`);
  await drag(b, dst, 12); await sleep(3500);
  const mNow = await ev(`__min(show('${sid}'))`);
  check("Kéo suất sang phải → đổi giờ (máy chủ update_show_s), cùng phòng", Math.abs(mNow - m2) <= 10 && await ev(`show('${sid}').roomId==='${rA}'`), `${m0} → ${mNow} phút (định ${m2})`);
  // 3. kéo suất sang phòng B (cùng giờ nếu trống)
  await ev(HELP); const m3 = await ev(`__free('${rB}','${fid}',${mNow})`);
  await ev(`__at('${rA}',${mNow})`); b = await ev(`(()=>{const r=document.querySelector('[data-bd-show="${sid}"]').getBoundingClientRect();return [r.left+12,r.top+r.height/2]})()`); dst = await ev(`(()=>{const c=bdCtx(),lane=document.querySelector('[data-bd-lane="${rB}"]'),r=lane.getBoundingClientRect();return [r.left+(${m3}/60-c.h0)/c.span*r.width+13,r.top+r.height/2]})()`);
  await drag(b, dst, 12); await sleep(3500);
  check("Kéo suất sang làn phòng khác → đổi phòng", await ev(`show('${sid}').roomId==='${rB}'`), await ev(`room(show('${sid}').roomId).name+' '+hhmm(show('${sid}').start)`));
  // 4. hoàn tác → về phòng A
  await ev("document.querySelector('[data-act=bd-undo]').click(); 1"); await sleep(3500);
  check("Hoàn tác → suất về phòng và giờ cũ", await ev(`show('${sid}').roomId==='${rA}' && Math.abs(__min(show('${sid}'))-${mNow})<=1`));
  // 5. thả phim khác đè lên đúng giờ suất đó → khung đỏ, không thêm
  await ev(HELP); const n0 = await ev("S.shows.filter(s=>s.status!=='cancelled').length"); to = await ev(`__at('${rA}',${mNow}+10)`); from = await ev(`__c('[data-bd-film="${fid}"]')`);
  await drag(from, to, 12, true); const bad = await ev("document.querySelector('.bd-preview')?.classList.contains('bad') && /Trùng suất/.test(document.querySelector('.bd-preview').textContent)");
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: to[0], y: to[1], button: "left", clickCount: 1 }); await sleep(1500);
  check("Thả vào giờ đã có suất → khung đỏ 'Trùng suất…', không thêm gì", bad && (await ev("S.shows.filter(s=>s.status!=='cancelled').length")) === n0);
  // 5b. kéo phim tới sát mép trái của làn và giữ yên ~1,8 giây → lưới tự mở thêm giờ sớm hơn (không cần cuộn ngang)
  await ev(HELP); const h0a = await ev("bdCtx().h0"); from = await ev(`__c('[data-bd-film="${fid}"]')`); const le = await ev(`(()=>{document.querySelector('[data-bd-lane="${rA}"]').scrollIntoView({block:'center'});const r=document.querySelector('[data-bd-lane="${rA}"]').getBoundingClientRect();return [r.left+8,r.top+r.height/2]})()`); from = await ev(`__c('[data-bd-film="${fid}"]')`);
  await drag(from, le, 10, true); await sleep(1900); const h0b = await ev("bdCtx().h0");
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }); await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }); await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: le[0], y: le[1], button: "left", clickCount: 1 }); await sleep(500);
  check("Giữ phim sát mép trái của lưới → trục giờ tự mở sớm hơn; Esc huỷ thao tác kéo, không thêm gì", h0b < h0a && (await ev("S.shows.filter(s=>s.status!=='cancelled').length")) === n0 && await ev("!document.querySelector('.bd-ghost') && !document.body.classList.contains('bd-dragging')"), `${h0a}h → ${h0b}h`);
  // 6. bấm phim (cầm) rồi bấm vào phòng B đúng giờ – cách dùng trên điện thoại
  await ev(HELP); await ev(`document.querySelector('[data-bd-film="${fid}"]').click(); 1`); await sleep(500);
  const picked = await ev(`BD.pick==='${fid}' && /Đang cầm/.test(document.querySelector('[data-bd-film="${fid}"]').innerText)`);
  const m6 = await ev(`__free('${rB}','${fid}',16*60)`); to = await ev(`__at('${rB}',${m6})`);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: to[0], y: to[1], button: "left", clickCount: 1 }); await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: to[0], y: to[1], button: "left", clickCount: 1 }); await sleep(3500);
  const sid2 = await ev(`(S.shows.find(s=>s.status!=='cancelled'&&s.roomId==='${rB}'&&s.filmId==='${fid}'&&dayKey(s.start)==='${day}'&&Math.abs(__min(s)-${m6})<=15)||{}).id||null`);
  check("Bấm phim để cầm rồi bấm vào phòng đúng giờ → thêm suất (không cần kéo)", picked && !!sid2 && await ev("BD.pick===null"), `suất ${sid2}`);
  await shot("board_03_sau_khi_xep");
  // 7. kéo phim vào thùng rác = ngừng phát hành ở rạp đang chọn; kéo vào thẻ rạp = phát hành lại
  const wcId = await ev("workCinema().id"), fLast = await ev(`(S.films.filter(f=>f.active!==false&&f.id!=='${fid}'&&filmAt('${wcId}',f.id)&&!S.shows.some(s=>s.filmId===f.id&&cinemaOf(s).id==='${wcId}'&&s.status!=='cancelled'&&endOf(s)>new Date())).pop()||{}).id||null`);
  if (fLast) { await ev(`(()=>{S.view.bdQ=film('${fLast}').title; render(); document.querySelector('[data-bd-zone]').scrollIntoView({block:'start'}); window.scrollBy(0,-80); return 1})()`); await sleep(500);
    await dragToTrash(await ev(`__c('[data-bd-film="${fLast}"]')`)); await sleep(3000);
    const off = await ev(`!filmAt('${wcId}','${fLast}')`);
    // phim vừa ngừng nằm cuối khay: cuộn khay cho nó lên đầu, cuộn trang cho thấy cả thẻ rạp lẫn phim
    // phim vừa ngừng nằm cuối khay → lọc khay còn đúng phim đó (ô tìm) rồi cuộn trang cho thấy cả thẻ rạp lẫn phim
    await ev(`(()=>{S.view.bdQ=film('${fLast}').title; render(); document.querySelector('[data-bd-cinema="${wcId}"]').scrollIntoView({block:'start',inline:'nearest'}); window.scrollBy(0,-90); return 1})()`); await sleep(500);
    const fc = await ev(`__c('[data-bd-film="${fLast}"]')`), cc = await ev(`__c('[data-bd-cinema="${wcId}"]')`);
    await drag(fc, cc, 14); await sleep(3000);
    const back = await ev(`filmAt('${wcId}','${fLast}')`);
    if (!back) await ev(`bdDistribute('${fLast}','${wcId}',true,true)`);
    await ev("S.view.bdQ=''; render(); 1"); await sleep(300);   // không để lại dữ liệu lệch nếu bước kéo hỏng
    check("Kéo phim vào thùng rác → ngừng phát hành ở rạp; kéo phim thả vào thẻ rạp → phát hành lại", off && back, `phim ${fLast} · off=${off} back=${back} · ${JSON.stringify(fc.map(Math.round))}→${JSON.stringify(cc.map(Math.round))}`); }
  else console.log("  (bỏ qua bước phát hành: không có phim nào rảnh suất để thử)");
  // 8. kéo suất vào thùng rác → huỷ (dọn cả hai suất thử)
  const tdbg = [];
  for (const x of [sid, sid2].filter(Boolean)) { await ev(HELP); await ev(`__at(show('${x}').roomId, __min(show('${x}')))`); await sleep(200);
    b = await ev(`(()=>{const r=document.querySelector('[data-bd-show="${x}"]').getBoundingClientRect();return [r.left+12,r.top+r.height/2]})()`); tdbg.push(await dragToTrash(b)); await sleep(1200); tdbg.push("thông báo=" + await ev("(document.querySelector('#toast-root')||{}).textContent||''")); await sleep(2300);
    for (let i = 0; i < 20 && await ev(`show('${x}').status!=='cancelled'`); i++) await sleep(300); }   // máy chủ chậm thì chờ thêm
  check("Kéo suất vào thùng rác → huỷ suất (cancel_show_s), biến mất khỏi lưới", await ev(`[${JSON.stringify(sid)},${JSON.stringify(sid2)}].filter(Boolean).every(x=>show(x).status==='cancelled' && !document.querySelector('[data-bd-show="'+x+'"]'))`), tdbg.join(" | "));
  // 9. bấm (không kéo) một suất có sẵn → mở hộp suất; bấm thẻ rạp khác → đổi rạp, làn phòng đổi theo
  await ev("[...document.querySelectorAll('[data-act=bd-day]')][0].click(); 1"); await sleep(800);
  const anyShow = await ev("document.querySelector('[data-bd-show]')?.dataset.bdShow||null");
  if (anyShow) { await ev(`document.querySelector('[data-bd-show="${anyShow}"]').click(); 1`); await sleep(800); check("Bấm một suất (không kéo) → mở hộp suất với vé và sơ đồ ghế", await ev("!!document.querySelector('[data-sheet]') && /Sơ đồ ghế/.test(document.querySelector('[data-sheet]').innerText)")); await ev("document.querySelector('#modal-root [data-scrim]')?.click(); 1"); await sleep(300); }
  await ev("[...document.querySelectorAll('[data-bd-cinema]')].find(b=>b.dataset.bdCinema==='054').click(); 1"); await sleep(1200);
  check("Bấm thẻ rạp Royal City → rạp đang thao tác đổi, làn phòng là phòng của rạp đó", await ev("workCinema().id==='054' && bdCtx().cid==='054' && [...document.querySelectorAll('[data-bd-lane]')].every(l=>room(l.dataset.bdLane).cinemaId==='054')"));
  await ev("[...document.querySelectorAll('[data-bd-cinema]')].find(b=>b.dataset.bdCinema==='086').click(); 1"); await sleep(1000);
  // 9b. ô "Thêm phim" viền đứt có dấu cộng ở đầu khay → mở hộp Thêm phim
  await ev("document.querySelector('[data-bd-zone]').scrollIntoView({block:'start'}); window.scrollBy(0,-80); 1"); await sleep(300);
  const add = await ev("(()=>{const b=document.querySelector('[data-bd-films] > [data-act=bd-film-new]'); if(!b) return null; const box=b.firstElementChild, cs=getComputedStyle(box), r=b.getBoundingClientRect(); return {first: b===document.querySelector('[data-bd-films]').firstElementChild, style: cs.borderTopStyle, plus: !!box.querySelector('svg'), label: b.innerText.trim(), visible: r.top>=0&&r.bottom<=innerHeight&&r.width>0}})()");
  await ev("document.querySelector('[data-act=bd-film-new]').click(); 1"); await sleep(700);
  check("Khay phim: ô đầu tiên là 'Thêm phim' viền đứt, có dấu cộng; bấm → hộp Thêm phim vào kho", !!add && add.first && add.style === "dashed" && add.plus && /Thêm phim/.test(add.label) && add.visible && await ev("!!document.querySelector('[data-sheet]') && /Thêm phim vào kho/.test(document.querySelector('[data-sheet]').innerText)"), JSON.stringify(add));
  await ev("document.querySelector('#modal-root [data-scrim]')?.click(); 1"); await sleep(300);
  // 9c. Tự xếp thông minh: đề xuất trên lưới (ô viền đứt) → bỏ một ô → xếp cách khác → thêm (thử 2 suất) → hoàn tác cả loạt
  await ev("[...document.querySelectorAll('[data-act=bd-day]')][12].click(); 1"); await sleep(900); await ev(HELP);
  await ev("document.querySelector('[data-act=bd-smart]').click(); 1"); await sleep(1200);
  const VALID = `(()=>{const p=BD.plan; if(!p||!p.items.length) return {n:0}; const c=bdCtx(), d0=new Date(c.day).getTime(), wc=workCinema().id; let overlap=0, hours=0, undist=0, inactive=0;
    const ex=S.shows.filter(s=>s.status!=='cancelled'&&cinemaOf(s).id===wc&&dayKey(s.start)===c.day).map(s=>({roomId:s.roomId,a:+new Date(s.start),b:+endOf(s)}));
    const all=ex.concat(p.items.map(x=>({roomId:x.roomId,a:x.s0,b:x.e0,plan:1})));
    for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){const x=all[i],y=all[j]; if((x.plan||y.plan)&&x.roomId===y.roomId&&x.a<y.b&&y.a<x.b) overlap++;}
    p.items.forEach(x=>{const m=(x.s0-d0)/60000; if(m<BD_OPEN||m>BD_LAST_START||x.s0<Date.now()) hours++; if(!filmAt(wc,x.filmId)) undist++; if(room(x.roomId).active===false) inactive++;});
    const used=x=>x.reduce((a,y)=>a+(y.b-y.a)/60000,0);
    return {n:p.items.length, overlap, hours, undist, inactive, films:new Set(p.items.map(x=>x.filmId)).size, before:p.stats.before, after:Math.round((p.stats.usedBefore+used(p.items.map(x=>({a:x.s0,b:x.e0}))))/p.stats.avail*100), rev:Math.round(p.items.reduce((a,x)=>a+x.rev,0)), tiles:document.querySelectorAll('[data-bd-plan]').length, bar:!!document.querySelector('[data-bd-planbar]'), dashed:getComputedStyle(document.querySelector('[data-bd-plan]')).borderTopStyle, pageOverflow:document.documentElement.scrollWidth-document.documentElement.clientWidth, gridOverflow:document.querySelector('[data-bd-scroll]').scrollWidth-document.querySelector('[data-bd-scroll]').clientWidth}})()`;
  let v = await ev(VALID);
  check("Tự xếp thông minh → đề xuất hiện ngay trên lưới bằng ô viền đứt, có thanh tóm tắt (số suất, doanh thu ước tính, kín lịch trước → sau)", v.n > 0 && v.tiles === v.n && v.bar && v.dashed === "dashed" && v.pageOverflow <= 0 && v.gridOverflow <= 0, `${v.n} suất · ${v.films} phim · kín lịch ${v.before}% → ${v.after}% · ước ${v.rev.toLocaleString("vi-VN")} đ`);
  check("Đề xuất hợp lệ: không suất nào trùng nhau hay trùng suất đang có, trong giờ mở cửa, đúng phim đã phát hành, phòng đang hoạt động; lịch kín hơn rõ rệt", v.overlap === 0 && v.hours === 0 && v.undist === 0 && v.inactive === 0 && v.after >= Math.min(85, v.before + 20), JSON.stringify({ overlap: v.overlap, hours: v.hours, undist: v.undist, inactive: v.inactive, after: v.after }));
  await ev("document.querySelector('[data-bd-planbar]').scrollIntoView({block:'start'}); window.scrollBy(0,-80); 1"); await sleep(300); await shot("board_05_tu_xep");
  await ev("document.querySelector('[data-bd-plan]').click(); 1"); await sleep(500);
  check("Bấm một ô đề xuất → bỏ riêng suất đó khỏi đề xuất", (await ev("BD.plan.items.length")) === v.n - 1);
  await ev("document.querySelector('[data-act=bd-plan-again]').click(); 1"); await sleep(900); const v2 = await ev(VALID);
  check("Xếp cách khác → đề xuất mới vẫn hợp lệ", v2.n > 0 && v2.overlap === 0 && v2.hours === 0 && v2.undist === 0, `${v2.n} suất · ${v2.after}%`);
  await ev("BD.plan.items.length = 2; render(); 1"); await sleep(400);   // chỉ thêm thử 2 suất lên máy chủ thật
  await ev("document.querySelector('[data-act=bd-plan-apply]').click(); 1"); await sleep(6000);
  const ids = await ev("BD.undo && BD.undo.t==='batch' ? BD.undo.ids : []");
  check("Thêm đề xuất → suất lên máy chủ, đề xuất biến mất, nút Hoàn tác ghi 'Bỏ N suất vừa tự xếp'", ids.length === 2 && await ev(`${JSON.stringify(ids)}.every(i=>show(i)&&show(i).status==='on') && !BD.plan && !document.querySelector('[data-bd-plan]') && /Bỏ 2 suất vừa tự xếp/.test(document.querySelector('[data-act=bd-undo]').innerText)`), ids.join(","));
  await ev("document.querySelector('[data-act=bd-undo]').click(); 1"); await sleep(6000);
  check("Hoàn tác cả loạt → mọi suất vừa tự xếp bị huỷ", ids.length === 2 && await ev(`${JSON.stringify(ids)}.every(i=>show(i).status==='cancelled')`));
  // 9d. Huỷ toàn bộ: chỉ thử trên ngày đang trống hoàn toàn (không đụng suất thật) – thêm 2 suất đề xuất → Huỷ toàn bộ → Xếp lại → Huỷ toàn bộ (dọn)
  const cntDay = "S.shows.filter(s=>s.status!=='cancelled'&&cinemaOf(s).id===workCinema().id&&dayKey(s.start)===bdCtx().day).length";
  if ((await ev(cntDay)) === 0) {
    await ev("document.querySelector('[data-act=bd-smart]').click(); 1"); await sleep(1000); await ev("BD.plan.items.length = 2; render(); 1"); await sleep(300);
    await ev("document.querySelector('[data-act=bd-plan-apply]').click(); 1"); await sleep(6000);
    const had = await ev(cntDay);
    await ev("document.querySelector('[data-act=bd-cancel-all]').click(); 1"); await sleep(700);
    const sheetTxt = await ev("document.querySelector('[data-sheet]')?.innerText || ''");
    check("Huỷ toàn bộ → hộp xác nhận nêu số suất sẽ huỷ, có ô lý do, nút đỏ 'Huỷ 2 suất' và nút 'Không huỷ'", had === 2 && /Huỷ toàn bộ suất/.test(sheetTxt) && /Suất chưa bán vé – sẽ huỷ/.test(sheetTxt) && /Không huỷ/.test(sheetTxt) && await ev("document.querySelector('[data-bd-ca-go]').innerText.trim()==='Huỷ 2 suất' && !!document.querySelector('#bd-ca-reason')"));
    await shot("board_06_huy_toan_bo");
    await ev("document.querySelector('[data-bd-ca-go]').click(); 1"); await sleep(6000);
    check("Xác nhận → mọi suất chưa chiếu của ngày bị huỷ, nút Hoàn tác ghi 'Xếp lại 2 suất vừa huỷ'", (await ev(cntDay)) === 0 && await ev("!document.querySelector('[data-sheet]') && /Xếp lại 2 suất vừa huỷ/.test(document.querySelector('[data-act=bd-undo]').innerText)"));
    await ev("document.querySelector('[data-act=bd-undo]').click(); 1"); await sleep(6000);
    check("Xếp lại suất vừa huỷ → 2 suất trở lại đúng phim, phòng, giờ", (await ev(cntDay)) === 2);
    await ev("document.querySelector('[data-act=bd-cancel-all]').click(); 1"); await sleep(600); await ev("document.querySelector('[data-bd-ca-go]').click(); 1"); await sleep(6000);
    check("Dọn: huỷ toàn bộ lần nữa → ngày trống trở lại", (await ev(cntDay)) === 0);
  } else console.log("  (bỏ qua bước Huỷ toàn bộ: ngày thử đang có suất thật)");
  await ev("[...document.querySelectorAll('[data-act=bd-day]')][0].click(); 1"); await sleep(600);
  // 10. điện thoại
  await ev("window.__rs=[]; addEventListener('resize',()=>window.__rs.push(innerWidth+':'+!!BD.drag+':'+(document.querySelector('[data-bd-scroll]')||{dataset:{}}).dataset.bdMode)); 1");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }); await sleep(800);
  await send("Page.captureScreenshot", { format: "png" }); await sleep(600);   // Edge chạy ngầm chỉ phát sự kiện resize khi có khung hình mới → chụp một ảnh để ép vẽ
  check("Điện thoại: trang không tràn ngang, khay phim và lưới cuộn ngang riêng", await ev("document.documentElement.scrollWidth <= document.documentElement.clientWidth + 2 && document.querySelector('[data-bd-scroll]').scrollWidth > document.querySelector('[data-bd-scroll]').clientWidth"), await ev("JSON.stringify([innerWidth, location.hash, bdFit(), document.documentElement.scrollWidth, document.documentElement.clientWidth, (g=>g&&[g.dataset.bdMode,g.scrollWidth,g.clientWidth])(document.querySelector('[data-bd-scroll]')), !!BD.drag, window.__rs])"));
  await shot("board_04_mobile");
} catch (e) { check("Kịch bản chạy trọn", false, e.message); }
check("Không có lỗi JS", errs.filter(e => !/favicon|net::ERR/.test(e)).length === 0, errs.slice(0, 2).join(" | "));
console.log(`\n${res.filter(r => r.startsWith("PASS")).length} PASS, ${res.filter(r => r.startsWith("FAIL")).length} FAIL`);
edge.kill(); process.exit(res.some(r => r.startsWith("FAIL")) ? 1 : 0);
