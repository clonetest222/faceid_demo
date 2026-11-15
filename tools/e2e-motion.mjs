// Kiểm thử trợ lý Bắp + lớp chuyển động:
//  trang chủ – Bắp quay một vòng dải phim, tới đứng cạnh phim được chọn (thẻ sáng lên), giới thiệu; "Phim khác"; "Đặt vé" mở HỘP RIÊNG của phim;
//  hướng dẫn từng bước trong hộp (rạp → ngày → giờ) rồi sang trang chọn ghế hướng dẫn tiếp; Bỏ qua / bấm Bắp để xem lại;
//  bấm thẻ phim mở hộp của phim đó; để yên → lốc xoáy cuốn mọi thứ rồi nhả ra một phim; thẻ phim không bị chữ đè ở màn thấp;
//  nút có phản hồi, vòng sáng khi bấm, kính mờ; quản lý – hướng dẫn kéo thả từng bước, bàn tay làm mẫu, vật kéo bay theo chuột; giảm chuyển động; điện thoại.
// Không ghi gì lên máy chủ. Chạy: node tools/e2e-motion.mjs [URL]
import { spawn } from "node:child_process"; import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
const EDGE = process.env.EDGE || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", BASE = process.argv[2] || "http://localhost:8767/", PORT = 9464, sleep = ms => new Promise(r => setTimeout(r, ms));
const edge = spawn(EDGE, ["--headless=new", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling", `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "motion-"))}`, "--window-size=1318,817", "about:blank"], { stdio: "ignore" });
for (let i = 0; i < 40; i++) { try { await fetch(`http://localhost:${PORT}/json/version`); break; } catch (e) { await sleep(250); } }
const t = await (await fetch(`http://localhost:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const pend = new Map(), errs = [], res = []; ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } if (d.method === "Runtime.exceptionThrown") errs.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async e => { const r = (await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true })).result; if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
mkdirSync("e2e-shots", { recursive: true });
const shot = async n => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join("e2e-shots", n + ".png"), Buffer.from(r.result.data, "base64")); };
const check = (n, c, info = "") => { const l = `${c ? "PASS" : "FAIL"}  ${n}${info ? "  — " + info : ""}`; res.push(l); console.log(l); };
const until = async (e, ms = 15000) => { for (let i = 0; i < ms / 250; i++) { if (await ev(e)) return true; await sleep(250); } return false; };
const mouse = (type, p, extra = {}) => send("Input.dispatchMouseEvent", { type, x: p[0], y: p[1], button: "left", ...extra });
// khung của Bắp, vùng sáng và một phần tử (trên màn hình)
const BOX = `(q=>{const e=typeof q==='string'?document.querySelector(q):q; if(!e||e.hidden) return null; const b=e.getBoundingClientRect(); return {l:Math.round(b.left),t:Math.round(b.top),r:Math.round(b.right),b:Math.round(b.bottom),w:Math.round(b.width),h:Math.round(b.height)}})`;
const spotOn = sel => ev(`(()=>{const s=${BOX}('#vin-spot'), e=${BOX}(${JSON.stringify(sel)}); if(!s||!e) return false; return Math.abs(s.l-(e.l-6))<40 && Math.abs(s.t-Math.max(e.t-6,62))<40 && s.w>20 && s.h>20})()`);
const bubbleTxt = () => ev("(document.querySelector('#vin .vin-step').hidden?'':document.querySelector('#vin .vin-step').textContent+' · ')+document.querySelector('#vin .vin-text').textContent");
const typed = () => until("!document.querySelector('#vin .vin-bubble').hidden && !document.querySelector('#vin .vin-text').classList.contains('is-typing') && document.querySelector('#vin .vin-text').textContent.length>8", 9000);
await send("Runtime.enable"); await send("Page.enable");
await send("Emulation.setFocusEmulationEnabled", { enabled: true }); await send("Page.bringToFront");   // Edge chạy ngầm đôi lúc coi trang là "ẩn" (document.hidden) → dừng khung hình, cuộn mượt và hẹn giờ theo tab hiện; ép trang luôn ở trạng thái đang xem
await send("Page.addScriptToEvaluateOnNewDocument", { source: "try{sessionStorage.setItem('cinevin-promo','1')}catch(e){}" });   // không mở hộp ưu đãi
await send("Page.navigate", { url: BASE + "#/home" });
try {
  /* ---------- 1. trang chủ: Bắp tự chọn phim ---------- */
  check("Trang chủ tải xong, có dải phim và lớp chuyển động", await until("typeof moAfterRender==='function' && typeof vinSync==='function' && !!document.querySelector('[data-cf]') && cfFilms().length>1 && vinRank().length>0", 25000));
  const vp = await ev("[innerWidth, innerHeight]"); await until("!!document.querySelector('.cf-card.is-active')", 6000);
  const lay = await ev(`(()=>{const c=${BOX}('.cf-card.is-active'), t=${BOX}('.cf-tag'), h=${BOX}('[data-cf]'); return {card:c, tag:t, hero:h}})()`);
  check(`Màn ${vp[0]}×${vp[1]} (thấp): dòng tên phim nằm DƯỚI thẻ phim, không đè lên thẻ; thẻ nằm trọn trong khối`, !!lay.card && !!lay.tag && lay.tag.t >= lay.card.b - 2 && lay.card.t >= lay.hero.t + 8, JSON.stringify({ đáy_thẻ: lay.card && lay.card.b, đầu_chữ: lay.tag && lay.tag.t, cao_thẻ: lay.card && lay.card.h }));
  check("Bắp to hơn (≥ 84 px), xuất hiện ở góc phải dưới, câu đầu tiên là “Xin chào!”", await until("!!document.querySelector('#vin:not([hidden]) .vin-bubble:not([hidden])') && /^Xin chào/.test(document.querySelector('#vin .vin-text').textContent)", 12000) && await ev(`(b=>b.w>=84 && b.r>innerWidth-140 && b.b>innerHeight-140)(${BOX}('#vin .vin-body'))`), JSON.stringify(await ev(`${BOX}('#vin .vin-body')`)));
  await shot("motion_01_bap_chao");
  check("Câu thứ hai: chào mừng tới rạp phim, sẽ cho xem phim đang hot nhất", await until("/Chào mừng bạn đến với rạp phim/.test(document.querySelector('#vin .vin-text').textContent) && /hot nhất/.test(document.querySelector('#vin .vin-text').textContent)", 6000), await ev("document.querySelector('#vin .vin-text').textContent"));
  check("Bắp xoay tròn và dải phim quay", await until("document.querySelector('#vin').dataset.state==='spin' && !!CF.spin", 8000));
  const dist = await ev("CF.spin ? CF.spin.to - Math.round(CF.spin.from) : 0");
  await sleep(500); await shot("motion_02_dang_quay");
  check("Quay xong dừng ở phim HOT NHẤT; bong bóng giới thiệu: tên, lý do, suất gần nhất, số ghế + nút Đặt vé / Phim khác / Chi tiết / Chưa muốn xem", await until("!CF.spin && !VIN.running && VIN.pick && document.querySelectorAll('#vin .vin-actions [data-act]').length===4 && /phim đang hot nhất/.test(document.querySelector('#vin .vin-text').textContent)", 16000)
    && await ev("(()=>{const n=+document.querySelector('[data-cf]').dataset.n, act=((Math.round(CF.p)%n)+n)%n, f=cfFilms()[act]; return f.id===VIN.pick.f.id && document.querySelector('#vin .vin-film strong').textContent===f.title && /Suất gần nhất \\d\\d:\\d\\d/.test(document.querySelector('#vin .vin-text').textContent) && /còn \\d+ ghế/.test(document.querySelector('#vin .vin-text').textContent)})()"), `quay ${dist} thẻ · ` + await ev("VIN.pick.f.title"));
  check("Quay ít nhất 10 thẻ (một vòng)", dist >= 10, `${dist} thẻ`);
  await sleep(2200);
  const near = await ev(`(()=>{const v=${BOX}('#vin .vin-body'), c=${BOX}('.cf-card.is-active'), s=${BOX}('#vin-spot'), b=${BOX}('#vin .vin-bubble'); return {v,c,s,b}})()`);
  check("Bắp RỜI góc, tới đứng sát thẻ phim được chọn; thẻ được làm sáng (vùng sáng ôm thẻ); bong bóng nằm trọn màn hình và không che thẻ", !!near.s && Math.abs(near.s.l - (near.c.l - 6)) < 30 && Math.abs(near.s.w - (near.c.w + 12)) < 40 && (Math.abs(near.v.l - near.c.r) < 40 || Math.abs(near.v.r - near.c.l) < 40) && near.b.l >= 0 && near.b.r <= vp[0] && near.b.t >= 60 && near.b.b <= vp[1] && (near.b.l >= near.c.r - 2 || near.b.r <= near.c.l + 2 || near.b.t >= near.c.b - 2 || near.b.b <= near.c.t + 2), JSON.stringify(near));
  await shot("motion_03_bap_gioi_thieu");
  check("Dải phim đứng yên ở phim đang giới thiệu", await ev("CF.hold===true") && await (async () => { const a = await ev("Math.round(CF.p)"); await sleep(6500); return a === await ev("Math.round(CF.p)"); })());
  const first = await ev("VIN.pick.f.id");
  check("Phim đầu tiên Bắp giới thiệu là phim được đặt nhiều ghế nhất (hoặc phim gắn nhãn hot nếu chưa ai đặt)", await ev("(()=>{const sold={}; S.shows.forEach(s=>{ if(s.status!=='cancelled') sold[s.filmId]=(sold[s.filmId]||0)+soldCount(s) }); const ids=vinRank().map(x=>x.f.id), max=Math.max(0,...ids.map(i=>sold[i]||0)); return (sold[VIN.pick.f.id]||0)===max})()"), await ev("VIN.pick.f.title"));
  await ev("document.querySelector('#vin [data-act=vin-no]').click(); 1"); await typed();
  check("Bấm “Chưa muốn xem” → Bắp không ép, về góc, hỏi thể loại (các nút thể loại + “Để tôi tự xem”)", await ev("VIN.no===1 && /thể loại/.test(document.querySelector('#vin .vin-text').textContent) && document.querySelectorAll('#vin [data-act=vin-genre]').length>=2 && !!document.querySelector('#vin [data-act=vin-self]') && document.querySelector('#vin-spot').hidden && CF.hold===false"), await ev("[...document.querySelectorAll('#vin .vin-actions [data-act]')].map(b=>b.textContent).join(' · ')"));
  await shot("motion_03b_tu_choi");
  const genre = await ev("document.querySelector('#vin [data-act=vin-genre]').dataset.v");
  await ev("document.querySelector('#vin [data-act=vin-genre]').click(); 1");
  check("Chọn một thể loại → Bắp quay rồi gợi ý phim đúng thể loại đó", await until(`!CF.spin && !VIN.running && VIN.pick && vinGenres(VIN.pick.f).includes(${JSON.stringify(genre)}) && /Thể loại/.test(document.querySelector('#vin .vin-text').textContent) && !!document.querySelector('#vin .vin-actions [data-act=film-book]')`, 16000), `${genre} → ` + await ev("VIN.pick.f.title"));
  await ev("document.querySelector('#vin [data-act=vin-no]').click(); 1"); await typed(); await ev("document.querySelector('#vin [data-act=vin-self]').click(); 1"); await typed();
  check("Từ chối lần nữa rồi bấm “Để tôi tự xem” → Bắp nói một câu, lùi về góc và tự im", await ev("/thong thả/.test(document.querySelector('#vin .vin-text').textContent)") && await until("document.querySelector('#vin .vin-bubble').hidden", 8000));
  await ev("VIN.no=2; vinDecline(); 1"); await typed();
  check("Từ chối tới lần thứ ba → Bắp thôi mời, chỉ sang mục Phim sắp chiếu", await ev("/sắp chiếu/.test(document.querySelector('#vin .vin-text').textContent) && !!document.querySelector('#vin [data-act=vin-soon]')"));
  await ev("document.querySelector('#vin [data-act=vin-soon]').click(); 1"); await typed(); await sleep(900);
  await sleep(900);
  check("Bấm “Xem phim sắp chiếu” → trang cuộn tới mục đó, Bắp đứng cạnh và làm sáng nó", await ev(`(()=>{const s=${BOX}('#vin-spot'), e=${BOX}('#sec-sapchieu'); return !!s && !!e && e.t<innerHeight-80 && e.b>120 && Math.abs(s.l-(e.l-6))<40 && s.h>60})()`), JSON.stringify(await ev(`[${BOX}('#vin-spot'), ${BOX}('#sec-sapchieu'), scrollY]`)));
  await ev("vinClose(); VIN.no=0; window.scrollTo(0,0); 1"); await sleep(600);
  await ev("vinPickFilm(false); 1"); await until("!CF.spin && !VIN.running && !!document.querySelector('#vin .vin-actions [data-act=film-book]')", 16000);
  await ev("document.querySelector('#vin [data-act=vin-again]').click(); 1");
  const before2 = await ev("VIN.pick.f.id"); await sleep(300);
  check("Bấm “Phim khác” → Bắp về góc, quay lần nữa, ra phim khác", await until(`!CF.spin && !VIN.running && VIN.pick && VIN.pick.f.id!=='${first}' && !!document.querySelector('#vin .vin-actions [data-act=film-book]')`, 16000), await ev("VIN.pick.f.title"));
  const second = await ev("VIN.pick.f.id");
  /* ---------- 2. hộp đặt vé riêng của phim + hướng dẫn từng bước ---------- */
  await ev("document.querySelector('#vin [data-act=film-book]').click(); 1");
  check("Bấm “Đặt vé” → mở HỘP RIÊNG của đúng phim đó (vẫn ở trang chủ): tên phim, chọn rạp, dải ngày, giờ chiếu", await until(`!!document.querySelector('[data-sheet][data-book="${second}"] [data-bk-times] [data-act=bk-time]')`, 6000) && await ev(`location.hash==='#/home' && document.querySelector('[data-sheet] h2').textContent===film('${second}').title && document.querySelectorAll('[data-sheet] [data-act=bk-cinema]').length>=1 && document.querySelectorAll('[data-sheet] [data-act=bk-day]').length>=1`), await ev("document.querySelectorAll('[data-sheet] [data-act=bk-cinema]').length+' rạp · '+document.querySelectorAll('[data-sheet] [data-act=bk-day]').length+' ngày · '+document.querySelectorAll('[data-sheet] [data-act=bk-time]').length+' giờ'"));
  check("Hộp có nền kính mờ (backdrop-filter) và hiện bằng chuyển động", await ev("(cs=>/blur/.test(cs.backdropFilter||cs.webkitBackdropFilter||'') && cs.animationName==='mo-dialog')(getComputedStyle(document.querySelector('[data-sheet]')))"));
  check("Các ngày trong hộp tự xuống dòng: mọi ngày nằm trọn trong hộp, không có dải cuộn ngang / mũi tên", await ev("(()=>{const d=document.querySelector('[data-bk-days]'), sh=document.querySelector('[data-sheet]'), sr=sh.getBoundingClientRect(), chips=[...d.querySelectorAll('[data-act=bk-day]')]; return chips.length>0 && chips.every(c=>{const r=c.getBoundingClientRect(); return r.left>=sr.left && r.right<=sr.right+1}) && !d.querySelector('.strip-nav, [data-strip]') && sh.scrollWidth<=sh.clientWidth+1})()"), await ev("document.querySelectorAll('[data-sheet] [data-act=bk-day]').length+' ngày'"));
  await ev("(c=>c[c.length-1].click())(document.querySelectorAll('[data-sheet] [data-act=bk-day]')); 1"); await sleep(500);
  check("Bấm ngày CUỐI CÙNG trong hộp → chọn được, giờ chiếu đổi theo ngày đó", await ev("(c=>c[c.length-1].getAttribute('aria-pressed')==='true')(document.querySelectorAll('[data-sheet] [data-act=bk-day]')) && [...document.querySelectorAll('[data-sheet] [data-act=bk-time]')].every(b=>dayKey(show(b.dataset.show).start)===S.view.bk.day)"), await ev("dayLabel(S.view.bk.day)"));
  await ev("document.querySelector('[data-sheet] [data-act=bk-day]').click(); 1"); await sleep(400);
  check("Bắp tới cạnh hộp, làm sáng mục Rạp và nói “Bước 1 / 3”", await until("VIN.tour==='book' && VIN.step===0", 6000) && await typed() && await spotOn("[data-bk-cinemas]"), await bubbleTxt());
  await shot("motion_04_hop_dat_ve");
  await ev("document.querySelector('#vin [data-act=vin-next]').click(); 1"); await typed(); await sleep(700);
  check("Bấm Tiếp → vùng sáng chuyển sang dải Ngày (Bước 2 / 3)", await ev("VIN.step===1") && await spotOn("[data-bk-days]"), await bubbleTxt());
  const cinN = await ev("document.querySelectorAll('[data-sheet] [data-act=bk-cinema]').length");
  if (cinN > 1) { await ev("document.querySelectorAll('[data-sheet] [data-act=bk-cinema]')[1].click(); 1"); await sleep(500);
    check("Đổi rạp ngay trong hộp → giờ chiếu đổi theo rạp đó, hộp không đóng", await ev("document.querySelectorAll('[data-sheet] [data-act=bk-cinema]')[1].getAttribute('aria-pressed')==='true' && [...document.querySelectorAll('[data-sheet] [data-act=bk-time]')].every(b=>cinemaOf(show(b.dataset.show)).id===S.view.bk.cinema)")); }
  await ev("document.querySelector('#vin [data-act=vin-next]').click(); 1"); await typed(); await sleep(700);
  check("Bước 3 / 3: làm sáng các giờ chiếu, nút cuối ghi “Xong”", await ev("VIN.step===2 && /Xong/.test(document.querySelector('#vin [data-act=vin-next]').textContent)") && await spotOn("[data-bk-times]"), await bubbleTxt());
  const sid = await ev("(document.querySelector('[data-sheet] [data-act=bk-time]:not([disabled])')||{dataset:{}}).dataset.show||null");
  await ev("document.querySelector('[data-sheet] [data-act=bk-time]:not([disabled])').click(); 1");
  check("Bấm một giờ chiếu → hộp đóng, sang trang chọn ghế đúng suất đó", await until(`location.hash==='#/ghe' && S.draft && S.draft.showId==='${sid}' && !document.querySelector('[data-sheet]')`, 6000));
  check("Hướng dẫn XUYÊN SUỐT: sang trang chọn ghế Bắp tự hướng dẫn tiếp, làm sáng sơ đồ ghế (Bước 1 / 3)", await until("VIN.tour==='ghe' && VIN.step===0", 9000) && await typed() && await spotOn("#app [data-seat-wrap]"), await bubbleTxt());
  await shot("motion_05_huong_dan_chon_ghe");
  await ev("document.querySelector('#vin [data-act=vin-next]').click(); 1"); await typed(); await sleep(700);
  check("Tiếp → làm sáng nút “Chọn ghế tốt nhất”, Bắp đứng ngay cạnh nút", await spotOn('#app [data-act="seat-best"]') && await ev(`(()=>{const v=${BOX}('#vin .vin-body'), e=${BOX}('#app [data-act="seat-best"]'); return Math.abs((v.l+v.r)/2-(e.l+e.r)/2)<260 && Math.abs((v.t+v.b)/2-(e.t+e.b)/2)<200})()`), await bubbleTxt());
  await ev("document.querySelector('#vin [data-act=vin-skip]').click(); 1"); await sleep(900);
  check("Bấm “Bỏ qua” → hết vùng sáng, bong bóng đóng, Bắp về góc phải dưới", await ev(`document.querySelector('#vin-spot').hidden && document.querySelector('#vin .vin-bubble').hidden && (b=>b.r>innerWidth-140 && b.b>innerHeight-180)(${BOX}('#vin .vin-body'))`), JSON.stringify(await ev(`[document.querySelector('#vin-spot').hidden, document.querySelector('#vin .vin-bubble').hidden, ${BOX}('#vin .vin-body'), innerWidth, innerHeight, VIN.tour, document.querySelector('#vin .vin-text').textContent.slice(0,40)]`)));
  await ev("document.querySelector('#vin [data-act=vin-toggle]').click(); 1");
  check("Bấm vào Bắp → hướng dẫn lại trang đang mở từ bước 1", await until("VIN.tour==='ghe' && VIN.step===0 && !document.querySelector('#vin-spot').hidden", 5000));
  await ev("A['cancel-draft'] ? 0 : 0; vinClose(); location.hash='#/home'; 1"); await sleep(1500);
  /* ---------- 3. bấm thẻ phim → hộp của phim đó ---------- */
  check("Về trang chủ lần hai trong phiên: Bắp không tự nói lại", await ev("document.querySelector('#vin .vin-bubble').hidden") && !(await until("!document.querySelector('#vin .vin-bubble').hidden", 3000)));
  const cardFilm = await ev("(()=>{const n=+document.querySelector('[data-cf]').dataset.n, i=(((Math.round(CF.p)+1)%n)+n)%n; document.querySelectorAll('.cf-card')[i].click(); return cfFilms()[i].id})()");
  check("Bấm một thẻ phim trên dải → mở hộp riêng của phim đó, không rời trang chủ", await until(`!!document.querySelector('[data-sheet][data-book="${cardFilm}"]')`, 5000) && await ev("location.hash==='#/home'"), await ev(`film('${cardFilm}').title`));
  await ev("document.querySelector('[data-sheet] [data-m=close]').click(); 1"); await sleep(400);
  check("Đóng hộp → trang chủ như cũ", await ev("!document.querySelector('[data-sheet]')"));
  check("Đóng hộp mà chưa chọn giờ → Bắp hỏi thăm một lần, mời đổi rạp / ngày hoặc phim khác", await until("/Chưa thấy giờ nào hợp/.test(document.querySelector('#vin .vin-text').textContent) && !document.querySelector('#vin .vin-bubble').hidden", 5000) && await typed() && await ev("!!document.querySelector('#vin [data-act=vin-again]') && !!document.querySelector('#vin [data-act=vin-self]')"));
  await ev("vinClose(); 1");
  /* ---------- 4. để yên → lốc xoáy ---------- */
  await ev("window.VIN_AFK_MS=1500; VIN.lastAct=Date.now(); VIN.afkDone=false; 1");
  check("Để yên ở trang chủ → Bắp gọi lốc xoáy", await until("VIN.running && /lốc xoáy/.test(document.querySelector('#vin .vin-text').textContent)", 8000), await ev("document.querySelector('#vin .vin-text').textContent + ' | ' + JSON.stringify({chạy:VIN.running, đãGọi:VIN.afkDone, yên_ms:Date.now()-VIN.lastAct, do:VIN.actBy, trang:MO.route, ẩn:document.hidden, hộp:!!document.querySelector('#modal-root').firstElementChild, xếp:vinRank().length})"));
  check("Lốc xoáy: thẻ phim xoáy vào giữa, các khối khác trên trang bị cuốn theo, Bắp xoay", await until("!!CF.tor && document.querySelector('[data-cf]').classList.contains('is-tornado') && document.querySelectorAll('#app main > .tor-suck').length>=2 && document.querySelector('#vin').dataset.state==='spin'", 8000), await ev("document.querySelectorAll('#app main > .tor-suck').length+' khối bị cuốn'"));
  await sleep(1300); await shot("motion_06_loc_xoay");
  check("Lốc xoáy nhả ra một phim: dải phim bung lại đúng phim đó, mọi khối trở về, Bắp giới thiệu tiếp", await until("!CF.tor && !VIN.running && /Lốc xoáy nhả ra/.test(document.querySelector('#vin .vin-text').textContent) && !!document.querySelector('#vin .vin-actions [data-act=film-book]')", 14000)
    && await ev("(()=>{const n=+document.querySelector('[data-cf]').dataset.n, act=((Math.round(CF.p)%n)+n)%n; return cfFilms()[act].id===VIN.pick.f.id && !document.querySelector('.tor-suck') && !document.querySelector('.is-tornado') && getComputedStyle(document.querySelector('.cf-card.is-active')).opacity==='1'})()"), await ev("VIN.pick.f.title"));
  await ev("window.VIN_AFK_MS=0; delete window.VIN_AFK_MS; VIN.afkDone=true; 1"); await sleep(1200); await shot("motion_07_sau_loc_xoay");
  await ev("vinClose(); 1");
  /* ---------- 5. chuyển động chung ---------- */
  const rv = await ev("(()=>{const w=[...document.querySelectorAll('#app [data-rv]')]; return {n:w.length, wait:w.filter(e=>e.classList.contains('rv-wait')).length}})()");
  await ev("window.scrollTo(0, document.documentElement.scrollHeight); 1"); await sleep(1500);
  check("Khối có hiệu ứng hiện dần khi cuộn; cuộn tới cuối thì mọi khối đã hiện", rv.n >= 4 && await ev("document.querySelectorAll('#app .rv-wait').length===0 && [...document.querySelectorAll('#app [data-rv]')].every(e=>getComputedStyle(e).opacity==='1')"), JSON.stringify(rv) + " " + await ev("JSON.stringify([...document.querySelectorAll('#app [data-rv]')].map(e=>[e.dataset.rv, e.className.match(/rv-\\w+|tor-\\w+/g), getComputedStyle(e).opacity]))"));
  const press = await ev("(()=>{const b=document.querySelector('#app a.bg-primary, #app button.bg-primary'); const cs=getComputedStyle(b); return {tr:cs.transitionProperty, dur:cs.transitionDuration}})()");
  check("Nút bấm có chuyển động (màu, bóng, co khi bấm) 120–160 ms, không dùng 'all'", /scale/.test(press.tr) && !/\ball\b/.test(press.tr) && /0\.1[26]s/.test(press.dur), JSON.stringify(press));
  await ev("window.scrollTo(0,0); 1"); await sleep(300);
  const arrow = await ev(`(b=>[b.l+b.w/2,b.t+b.h/2])(${BOX}('[data-act=cf-next]'))`);
  await mouse("mousePressed", arrow, { clickCount: 1 }); const ring = await ev("!!document.querySelector('.mo-ring')"); await mouse("mouseReleased", arrow, { clickCount: 1 });
  check("Bấm một nút bất kỳ → có vòng sáng loang ra tại chỗ bấm", ring);
  /* ---------- 6. quản lý: hướng dẫn kéo thả từng bước ---------- */
  await ev("location.hash='#/dangnhap'; 1"); await until("!!document.querySelector('[data-act=demo-login][data-u=quanly]')", 8000);
  check("Trang đăng nhập không có Bắp, không có vùng sáng", await ev("document.querySelector('#vin').hidden && document.querySelector('#vin-spot').hidden"));
  await ev("window.confirm=()=>true; document.querySelector('[data-act=demo-login][data-u=quanly]').click(); 1");
  check("Đăng nhập quản lý → Tổng quan", await until("location.hash==='#/tongquan' && !!document.querySelector('[data-bd-board]') && ON()", 20000));
  check("Trang gọn: không còn dải 3 bước và đoạn chú thích dài luôn hiện; thay bằng nút ? cạnh tiêu đề", await ev("!document.querySelector('[data-dnd-guide]') && !/Thả phim ở đâu thì suất bắt đầu|Kéo suất: trái/.test(document.querySelector('main').innerText) && !!document.querySelector('[data-bd-zone]').closest('section').querySelector('h2 [data-act=vin-help]')"));
  check("Bắp tự hướng dẫn trang: làm sáng dãy thẻ rạp, “Bước 1 / 5”", await until("VIN.tour==='tongquan' && VIN.step===0", 12000) && await typed() && await spotOn("[data-bd-cinemas]"), await bubbleTxt());
  await shot("motion_08_quan_ly_buoc_1");
  check("Số KPI có hiệu ứng chạy số và dừng ở đúng giá trị", (await ev("document.querySelectorAll('#app [data-count]').length")) >= 4 && await until("Object.keys(MO.anims).length===0", 4000) && await ev("[...document.querySelectorAll('#app [data-count]')].every(e=>{const m=/\\d[\\d.]*/.exec(e.textContent); return m && +m[0].replace(/\\./g,'')===MO.counts[MO.route+'|'+e.dataset.count]})"));
  await ev("document.querySelector('#vin [data-act=vin-next]').click(); 1"); await typed(); await sleep(900);
  check("Tiếp → Bắp đi sang khay phim (Bước 2 / 4)", await ev("VIN.step===1") && await spotOn("[data-bd-tray]"), await bubbleTxt());
  await ev("document.querySelector('#vin [data-act=vin-next]').click(); 1"); await typed(); await sleep(900);
  check("Bước 3 / 4 làm sáng lưới phòng, có nút “Làm mẫu”", await ev("VIN.step===2 && !!document.querySelector('#vin [data-act=dnd-demo]')") && await spotOn("[data-bd-scroll]"), await bubbleTxt());
  await shot("motion_09_quan_ly_buoc_3");
  await ev("document.querySelector('#vin [data-act=dnd-demo]').click(); 1");
  check("Bấm “Làm mẫu” → bàn tay nắm một phim ở khay rồi đưa sang làn phòng; hướng dẫn vẫn còn đó", await until("!!document.querySelector('.demo-hand.is-grab') && !!document.querySelector('[data-bd-lane].demo-target')", 5000) && await ev("VIN.tour==='tongquan'"), await ev("(document.querySelector('.demo-chip')||{}).textContent"));
  await shot("motion_10_ban_tay_lam_mau");
  check("Làm mẫu xong tự biến mất, không thêm suất nào", await until("!document.querySelector('.demo-hand') && !document.querySelector('.demo-target')", 9000));
  // kéo thật một phim: bắt tay vào việc thì Bắp lùi về góc; bản sao poster bay theo chuột; thả hụt → bay về, không thêm gì
  const n0 = await ev("S.shows.length");
  const from = await ev("(()=>{const e=document.querySelector('[data-bd-film]'); e.scrollIntoView({block:'center'}); const b=e.getBoundingClientRect(); return [b.left+b.width/2,b.top+b.height/2]})()");
  await mouse("mousePressed", from, { clickCount: 1 }); for (let k = 1; k <= 8; k++) { await mouse("mouseMoved", [from[0] + k * 22, from[1] - k * 6], { buttons: 1 }); await sleep(30); } await sleep(200);
  const cl = await ev("(()=>{const c=document.querySelector('.drag-clone'); if(!c) return null; const b=c.getBoundingClientRect(); return {img:!!c.querySelector('img'), x:Math.round(b.left+b.width/2), y:Math.round(b.top+b.height/2), up:c.classList.contains('is-up')}})()");
  check("Đang kéo: bản sao poster bay theo con trỏ; Bắp đã lùi về góc, hết vùng sáng", !!cl && cl.img && cl.up && Math.abs(cl.x - (from[0] + 176)) < 60 && Math.abs(cl.y - (from[1] - 48)) < 60 && await ev("document.querySelector('#vin-spot').hidden && !VIN.tour"), JSON.stringify(cl));
  await shot("motion_11_keo_bay_theo_chuot");
  await mouse("mouseMoved", [600, 30], { buttons: 1 }); await sleep(100); await mouse("mouseReleased", [600, 30], { clickCount: 1 }); await sleep(600);
  check("Thả ra ngoài bảng → bản sao bay về rồi biến mất, không thêm suất", await ev("!document.querySelector('.drag-clone') && !document.querySelector('.bd-ghost')") && (await ev("S.shows.length")) === n0);
  /* ---------- 6b. nút ? và Bắp hỗ trợ quản lý: hỏi, tóm tắt, tìm, sắp xếp ---------- */
  await ev("document.querySelector('[data-bd-zone]').closest('section').querySelector('[data-act=vin-help]').click(); 1");
  check("Bấm nút ? → Bắp hướng dẫn lại từ bước 1 (nội dung chú thích cũ nằm trong lời Bắp)", await until("VIN.tour==='tongquan' && VIN.step===0 && !document.querySelector('#vin-spot').hidden", 5000) && await typed(), await bubbleTxt());
  await ev("vinClose(); 1"); await sleep(700);
  await ev("document.querySelector('#vin [data-act=vin-toggle]').click(); 1");
  check("Bấm vào Bắp (quản lý) → bảng chọn nhanh: ô hỏi + Tóm tắt hôm nay / Phim bán chạy / Suất vắng / Hướng dẫn trang này", await until("!!document.querySelector('#vin #vin-q') && document.querySelectorAll('#vin .vin-actions [data-act]').length>=4", 6000), await ev("[...document.querySelectorAll('#vin .vin-actions [data-act]')].map(b=>b.textContent).join(' · ')"));
  await shot("motion_13_bap_bang_chon");
  const ask = async q => { await ev(`(()=>{ if(!document.querySelector('#vin-q')) vinMenu(); const i=document.querySelector('#vin-q'); i.value=${JSON.stringify(q)}; i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})); return 1})()`); await sleep(500); await typed(); await sleep(300); return ev("document.querySelector('#vin .vin-text').textContent"); };
  let ans = await ask("doanh thu hôm nay");
  check("Hỏi “doanh thu hôm nay” → Bắp tóm tắt: số suất, ghế bán / tổng ghế, tỉ lệ, doanh thu (khớp số liệu toàn chuỗi)", /có \d+ suất, bán \d+\/\d+ ghế \(\d+%\), thu /.test(ans) && await ev("(()=>{const D=bcData('all','today'); return document.querySelector('#vin .vin-text').textContent.includes('có '+D.all.n+' suất, bán '+D.all.sold+'/'+D.all.cap+' ghế')})()"), ans);
  const ft = await ev("(()=>{const D=bcData('all','all'); const x=[...D.byFilm].sort((a,b)=>b.n-a.n)[0]; return x.f.title})()");
  ans = await ask(ft.split(":")[0].toLowerCase());
  check("Gõ tên một phim (chữ thường) → Bắp trả số liệu phim đó, có nút “Bán ở rạp nào” và “Xếp suất cho phim này”", ans.includes(ft.split(":")[0]) && /suất/.test(ans) && await ev("!!document.querySelector('#vin [data-act=bc-film]') && (!!document.querySelector('#vin [data-act=vin-plan]') || document.querySelectorAll('#vin [data-act=bc-film]').length>1)"), ans);
  await ev("document.querySelector('#vin [data-act=bc-film]').click(); 1");
  check("Bấm “Bán ở rạp nào” → mở hộp khoan sâu của phim", await until("!!document.querySelector('[data-sheet] [data-bc-cinemas]')", 5000));
  await ev("document.querySelector('[data-sheet] [data-m=close]').click(); 1"); await sleep(400);
  ans = await ask("đà nẵng");
  check("Gõ tên rạp (có dấu) → Bắp trả số liệu rạp, có nút xem phòng suất và chuyển rạp", /Đà Nẵng/.test(ans) && await ev("!!document.querySelector('#vin [data-act=bc-cinema]')"), ans);
  await ask("suất vắng"); await sleep(1500);
  check("Hỏi “suất vắng” → Bắp mở Báo cáo, thẻ Suất, sắp vắng nhất lên đầu, đứng cạnh và làm sáng thanh thẻ", await until("location.hash==='#/baocao' && S.view.bcTab==='suat' && S.view.bcSort==='low' && !document.querySelector('#vin-spot').hidden", 8000) && await ev("document.querySelector('[data-bc-body]').dataset.bcBody==='suat'"), await ev("document.querySelector('#vin .vin-text').textContent"));
  await shot("motion_14_bao_cao_suat_vang");
  await ask("sắp theo lấp đầy"); await sleep(900);
  check("Hỏi “sắp theo lấp đầy” → bảng sắp lại theo lấp đầy giảm dần", await ev("S.view.bcSort==='fill' && (r=>r.length<2 || r.every((v,i)=>i===0||v<=r[i-1]))([...document.querySelectorAll('[data-bc-body] tbody tr')].map(tr=>parseInt(tr.children[3].textContent)))"), await ev("[...document.querySelectorAll('[data-bc-body] tbody tr')].slice(0,5).map(tr=>tr.children[3].textContent).join(' ')"));
  await ev("vinClose(); [...document.querySelectorAll('[data-bc-tabs] [data-act=bc-tab]')].find(b=>b.dataset.v==='phim').click(); 1"); await sleep(600);
  const nRows = await ev("document.querySelectorAll('[data-bc-body] tbody tr').length");
  check("Báo cáo gọn: mỗi lúc một bảng (thẻ Phim · Cơ sở · Suất · Thói quen khách · Giờ & kênh · Nhật ký), bảng phim chỉ 12 dòng đầu + nút xem tất cả, có ô tóm tắt, không cuộn ngang", await ev("document.querySelectorAll('[data-bc-tabs] [data-act=bc-tab]').length===6 && document.querySelectorAll('[data-bc-body]').length===1 && document.querySelectorAll('[data-bc-insights] button[data-act]').length>=3 && document.documentElement.scrollWidth<=document.documentElement.clientWidth") && nRows <= 12 && await ev("bcData().byFilm.length<=12 || !!document.querySelector('[data-act=bc-all]')"), `${nRows} dòng / ${await ev("bcData().byFilm.length")} phim · ` + await ev("JSON.stringify({thẻ:document.querySelectorAll('[data-act=bc-tab]').length, bảng:document.querySelectorAll('[data-bc-body]').length, ô:document.querySelectorAll('[data-bc-insights] button[data-act]').length, tràn:document.documentElement.scrollWidth-document.documentElement.clientWidth, tấtcả:!!document.querySelector('[data-act=bc-all]'), phạmvi:bcData().scope})"));
  await ev(`(()=>{const i=document.querySelector('#bc-q'); i.value=${JSON.stringify(ft.slice(0, 6))}; i.dispatchEvent(new Event('input',{bubbles:true})); return 1})()`); await sleep(600);
  check("Ô tìm trong báo cáo lọc ngay bảng đang xem", await ev(`(r=>r.length>=1 && r.length<${nRows} && r.every(tr=>tr.textContent.toLowerCase().includes(${JSON.stringify(ft.slice(0, 6).toLowerCase())})))([...document.querySelectorAll('[data-bc-body] tbody tr')])`), await ev("document.querySelectorAll('[data-bc-body] tbody tr').length+' dòng'"));
  await ev("(()=>{const i=document.querySelector('#bc-q'); i.value=''; i.dispatchEvent(new Event('input',{bubbles:true})); return 1})()"); await sleep(300);
  await shot("motion_15_bao_cao_gon");
  ans = await ask("ghế nào hay được đặt"); await sleep(1600);
  check("Hỏi “ghế nào hay được đặt” → Bắp mở thẻ Thói quen khách: phim hay được xem + sơ đồ 9 vùng ghế, nói vùng được đặt nhiều nhất", await until("location.hash==='#/baocao' && S.view.bcTab==='thoiquen' && document.querySelectorAll('[data-bc-heat] .grid > div').length===9", 8000) && await typed() && /Ghế hay được đặt nhất nằm ở|chưa bán được ghế nào/.test(await ev("document.querySelector('#vin .vin-text').textContent")) && await ev("(()=>{const H=bcSeatHeat(bcData()); return H.zones.reduce((a,z)=>a+z.sold,0)===H.total && H.zones.every(z=>z.sold<=z.cap)})()"), await ev("document.querySelector('#vin .vin-text').textContent"));
  await shot("motion_15b_thoi_quen_khach"); await ev("vinClose(); 1");
  const showsBefore = await ev("S.shows.filter(s=>s.status!=='cancelled').length");
  await ask("xếp kín lịch giúp tôi"); await sleep(2200);
  const filled = await ev("!!(BD.plan && BD.plan.items.length)");
  check("Hỏi “xếp kín lịch” → Bắp mở bảng xếp lịch, dựng đề xuất (ô viền đứt) và trình bày: số suất, % kín lịch, ước thu; CHƯA lưu gì", await until("location.hash==='#/suat' && !!document.querySelector('[data-bd-board]')", 6000) && await typed() && (filled ? await ev("document.querySelectorAll('[data-bd-plan]').length===BD.plan.items.length && /Mình xếp thử \\d+ suất mới/.test(document.querySelector('#vin .vin-text').textContent) && !!document.querySelector('#vin [data-act=vin-fill-apply]') && !!document.querySelector('#vin [data-act=vin-fill-cancel]')") : /đã kín/.test(await ev("document.querySelector('#vin .vin-text').textContent"))) && (await ev("S.shows.filter(s=>s.status!=='cancelled').length")) === showsBefore, await ev("document.querySelector('#vin .vin-text').textContent"));
  await shot("motion_15c_bap_xep_kin_lich");
  if (filled) { await ev("document.querySelector('#vin [data-act=vin-fill-cancel]').click(); 1"); await sleep(500);
    check("Bấm “Bỏ” → đề xuất biến mất, không thêm suất nào", await ev("!BD.plan && !document.querySelector('[data-bd-plan]')") && (await ev("S.shows.filter(s=>s.status!=='cancelled').length")) === showsBefore); }
  /* ---------- 6c. Cơ sở & phòng: danh sách phòng thả xuống ---------- */
  await ev("vinClose(); VIN.told={coso:1}; S.view.cosoOpen={}; location.hash='#/coso'; 1"); await sleep(1300);
  check("Cơ sở & phòng: phòng của mỗi cơ sở gập lại, chỉ hiện dòng “N phòng chiếu · Xem phòng”", await ev("document.querySelectorAll('[data-act=coso-toggle]').length===document.querySelectorAll('[data-act=cinema-edit]').length && [...document.querySelectorAll('[data-coso-rooms]')].every(e=>e.hidden) && [...document.querySelectorAll('[data-act=room-edit]')].every(b=>b.getBoundingClientRect().height===0)"), await ev("document.querySelector('[data-act=coso-toggle]').innerText.replace(/\\n/g,' ')"));
  await ev("document.querySelector('[data-act=coso-toggle]').click(); 1"); await sleep(400);
  check("Bấm dòng đó → mở danh sách phòng của đúng cơ sở ấy, cơ sở khác vẫn gập; bấm lần nữa thì gập lại", await ev("(()=>{const all=[...document.querySelectorAll('[data-coso-rooms]')]; return !all[0].hidden && all.slice(1).every(e=>e.hidden) && all[0].querySelectorAll('[data-act=room-edit]').length>0 && document.querySelector('[data-act=coso-toggle]').getAttribute('aria-expanded')==='true'})()") && (await ev("document.querySelector('[data-act=coso-toggle]').click(); 1"), await sleep(300), await ev("document.querySelector('[data-coso-rooms]').hidden")));
  await shot("motion_15d_co_so_tha_xuong");
  /* ---------- 6d. Bán tại quầy: Bắp nhảy ra đổi sang kiểu xoay ---------- */
  await ev("VIN.told={}; S.view.posMode='list'; S.view.pos={showId:null,seats:[],types:{},docs:{}}; location.hash='#/quay'; 1");
  const posFilms = await (async () => { await until("!!document.querySelector('[data-pos-films]')", 6000); return ev("document.querySelectorAll('[data-pos-films] article').length"); })();
  if (posFilms >= 2) {
    check("Bán tại quầy: mở ra ở kiểu danh sách, có nút đổi Danh sách / Xoay", await ev("document.querySelector('[data-pos-mode]').dataset.posMode==='list' && document.querySelectorAll('[data-act=pos-mode]').length===2"), `${posFilms} phim`);
    check("Bắp nhảy tới khu chọn phim và báo sẽ đổi sang kiểu xoay", await until("/kiểu xoay/.test(document.querySelector('#vin .vin-text').textContent) && !document.querySelector('#vin .vin-bubble').hidden", 9000), await ev("document.querySelector('#vin .vin-text').textContent"));
    check("Giao diện tự đổi sang XOAY như trang chủ: dải phim của rạp, giờ chiếu nằm dưới thẻ đang chọn", await until("S.view.posMode==='xoay' && !!document.querySelector('[data-pos-xoay] .cf-hero.cf-inline') && document.querySelectorAll('[data-pos-xoay] .cf-card').length>=2 && document.querySelectorAll('[data-pos-xoay] [data-cf-overlay] [data-act=pos-pick]').length>=1", 9000) && await ev("(b=>b.w<=document.querySelector('main').clientWidth && document.documentElement.scrollWidth<=document.documentElement.clientWidth)((e=>({w:e.getBoundingClientRect().width}))(document.querySelector('[data-pos-xoay] .cf-hero')))"), await ev("document.querySelectorAll('[data-pos-xoay] .cf-card').length+' thẻ · '+document.querySelectorAll('[data-pos-xoay] [data-cf-overlay] [data-act=pos-pick]').length+' giờ chiếu'"));
    await sleep(2600); await shot("motion_15e_quay_xoay");
    await ev("document.querySelector('[data-pos-xoay] [data-act=cf-next]').click(); 1"); await sleep(1300);
    check("Bấm mũi tên → xoay sang phim kế, giờ chiếu dưới thẻ đổi theo phim đó", await ev("(()=>{const n=+document.querySelector('[data-cf]').dataset.n, act=((Math.round(CF.p)%n)+n)%n, f=cfFilms()[act]; return document.querySelector('[data-cf-overlay] b').textContent===f.title && [...document.querySelectorAll('[data-cf-overlay] [data-act=pos-pick]')].every(b=>show(b.dataset.show).filmId===f.id)})()"), await ev("document.querySelector('[data-cf-overlay] b').textContent"));
    const ps = await ev("(document.querySelector('[data-cf-overlay] [data-act=pos-pick]:not([disabled])')||{dataset:{}}).dataset.show||null");
    if (ps) { await ev("document.querySelector('[data-cf-overlay] [data-act=pos-pick]:not([disabled])').click(); 1"); await sleep(900);
      check("Bấm một giờ chiếu dưới thẻ → sang bước chọn ghế của đúng suất đó", await ev(`S.view.pos.showId==='${ps}' && document.querySelectorAll('#app [data-seat]').length>0`));
      await ev("A['pos-change'](); 1"); await sleep(600); }
    await ev("[...document.querySelectorAll('[data-act=pos-mode]')].find(b=>b.dataset.v==='list').click(); 1"); await sleep(500);
    check("Bấm “Danh sách” → về kiểu chọn như cũ", await ev("S.view.posMode==='list' && !!document.querySelector('[data-pos-films] article') && !document.querySelector('[data-pos-xoay]')"));
  } else console.log("  (bỏ qua phần quầy: rạp đang chọn có dưới 2 phim sắp chiếu)");
  /* ---------- 6e. hoạt cảnh lúc rảnh ---------- */
  await ev("vinClose(); VIN.told={tongquan:1}; location.hash='#/tongquan'; 1"); await sleep(1500); await ev("vinClose(); window.VIN_SKIT_MS=1200; VIN.skitAt=0; VIN.lastAct=Date.now()-2000; 1");
  check("Để yên một lúc → Bắp tự diễn một hoạt cảnh (xem phim cười / gõ phím / giật mình) với đạo cụ bên cạnh", await until("!!VIN.skit && !!document.querySelector('#vin[data-skit] .vin-prop svg')", 6000), await ev("VIN.skit"));
  await sleep(2700); await shot("motion_15f_hoat_canh_" + await ev("VIN.skit||'x'"));
  const skits = []; for (const k of ["laugh", "type", "scare"]) { await ev(`vinSkitEnd(); vinSkit('${k}'); 1`); await sleep(2700); skits.push(await ev(`document.querySelector('#vin').dataset.skit==='${k}' && !!document.querySelector('#vin .vin-prop svg') && getComputedStyle(document.querySelector('#vin .vin-fig')).animationName!=='none'`)); await shot("motion_15g_" + k); }
  check("Đủ ba hoạt cảnh: xem phim rồi cười · gõ bàn phím lia lịa · nhân vật nhảy ra làm Bắp giật mình", skits.every(Boolean), JSON.stringify(skits));
  await mouse("mouseMoved", [400, 300]); await mouse("mouseMoved", [420, 320]); await sleep(300);
  check("Người dùng vừa động chuột → hoạt cảnh dừng ngay, đạo cụ biến mất", await ev("!VIN.skit && !document.querySelector('#vin').dataset.skit && !document.querySelector('#vin .vin-prop svg')"));
  await ev("delete window.VIN_SKIT_MS; 1");
  await ev("VIN.told={}; location.hash='#/tongquan'; 1"); await sleep(600); await ev("vinMark('tongquan'); vinClose(); location.hash='#/baocao'; 1");
  check("Vào Báo cáo lần đầu trong phiên: Bắp TỰ tóm tắt, đứng cạnh và làm sáng ô “Bắp tóm tắt”", await until("/suất, bán \\d+\\/\\d+ ghế/.test(document.querySelector('#vin .vin-text').textContent) && !document.querySelector('#vin .vin-bubble').hidden", 12000) && await typed() && await spotOn("[data-bc-insights]"), await ev("document.querySelector('#vin .vin-text').textContent"));
  await shot("motion_16_bap_tom_tat"); await ev("vinClose(); 1");
  /* ---------- 7. giảm chuyển động ---------- */
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await ev("VIN.told={}; location.hash='#/phim'; 1");
  check("Giảm chuyển động: vẫn hướng dẫn và làm sáng, nhưng chữ hiện ngay, Bắp không lơ lửng / không nhảy", await until("VIN.tour==='phim' && !document.querySelector('#vin .vin-bubble').hidden && !document.querySelector('#vin .vin-text').classList.contains('is-typing') && document.querySelector('#vin .vin-text').textContent.length>10", 9000) && await ev("getComputedStyle(document.querySelector('#vin .vin-fig')).animationName==='none' && !document.querySelector('#vin-spot').hidden"));
  await send("Emulation.setEmulatedMedia", { features: [] }); await ev("vinClose(); 1");
  /* ---------- 8. điện thoại ---------- */
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }); await ev("VIN.told={}; location.hash='#/tongquan'; 1");
  check("Điện thoại: Bắp nhỏ lại, bong bóng + vùng sáng nằm trọn màn hình, trang không tràn ngang", await until("VIN.tour==='tongquan' && !document.querySelector('#vin .vin-bubble').hidden", 9000) && await typed() && await ev(`(()=>{const v=${BOX}('#vin .vin-body'), b=${BOX}('#vin .vin-bubble'); return v.w<=70 && v.l>=0 && v.r<=innerWidth && b.l>=0 && b.r<=innerWidth && b.t>=0 && b.b<=innerHeight && document.documentElement.scrollWidth<=document.documentElement.clientWidth+2})()`), JSON.stringify(await ev(`[${BOX}('#vin .vin-body'), ${BOX}('#vin .vin-bubble'), innerWidth]`)));
  await shot("motion_12_dien_thoai");
} catch (e) { check("Kịch bản chạy trọn", false, e.message); }
check("Không có lỗi JS", errs.filter(e => !/favicon|net::ERR/.test(e)).length === 0, errs.slice(0, 2).join(" | "));
console.log(`\n${res.filter(r => r.startsWith("PASS")).length} PASS, ${res.filter(r => r.startsWith("FAIL")).length} FAIL`);
edge.kill(); process.exit(res.some(r => r.startsWith("FAIL")) ? 1 : 0);
