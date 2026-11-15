// Chụp màn hình các màn chuỗi rạp: khách chọn rạp / lịch theo phim, quản lý chuỗi, quản lý rạp. Chạy: node tools/shots-chain.mjs [URL] [thư mục ảnh]
import { spawn } from "node:child_process"; import { writeFileSync, mkdtempSync, mkdirSync } from "node:fs"; import { tmpdir } from "node:os"; import { join, resolve } from "node:path";
const EDGE = process.env.EDGE || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", BASE = process.argv[2] || "http://localhost:8767/", OUT = resolve(process.argv[3] || "e2e-shots"); mkdirSync(OUT, { recursive: true });
const PORT = 9381, sleep = ms => new Promise(r => setTimeout(r, ms)), results = [];
const edge = spawn(EDGE, ["--headless=new", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "chain-"))}`, "--window-size=1280,1000", "about:blank"], { stdio: "ignore" });
const check = (n, c, info = "") => { const l = `${c ? "PASS" : "FAIL"}  ${n}${info ? "  — " + info : ""}`; results.push(l); console.log(l); };
for (let i = 0; i < 40; i++) { try { await fetch(`http://localhost:${PORT}/json/version`); break; } catch (e) { await sleep(250); } }
const t0 = await (await fetch(`http://localhost:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
const ws = new WebSocket(t0.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const pend = new Map(), errs = []; ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } if (d.method === "Runtime.exceptionThrown") errs.push((d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).slice(0, 200)); };
const send = (method, params = {}) => new Promise(res => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async e => { const r = await Promise.race([send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true, timeout: 15000 }), sleep(20000).then(() => ({ error: { message: "evaluate timeout" } }))]); if (r.error) throw new Error("CDP " + r.error.message + " @ " + e.slice(0, 120)); if (r.result.exceptionDetails) throw new Error((r.result.exceptionDetails.exception?.description || "").slice(0, 300)); return r.result.result?.value; };
const wait = async (e, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(e).catch(() => false)) return true; await sleep(300); } return false; };
const shot = async n => { const r = await Promise.race([send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }), sleep(20000).then(() => null)]); if (!r || !r.result) { console.log("shot timeout: " + n); return; } writeFileSync(join(OUT, n + ".png"), Buffer.from(r.result.data, "base64")); };
const txt = () => ev("document.body.innerText");
const login = async (u, p) => { await ev("Auth.logout && Auth.logout(); localStorage.removeItem('cinevin-work-cinema'); location.hash='#/dangnhap'"); await sleep(600); await ev(`document.querySelector('#li-user').value='${u}';document.querySelector('#li-pass').value='${p}';document.querySelector('[data-form]').requestSubmit()`); await wait("!!Auth.user && !document.querySelector('[data-form]')"); await sleep(1500); };
await send("Runtime.enable"); await send("Page.enable");
await send("Page.addScriptToEvaluateOnNewDocument", { source: "try{sessionStorage.setItem('cinevin-vin-off','1')}catch(e){}" }); await send("Page.navigate", { url: BASE }); await sleep(2500); await ev("localStorage.clear(); location.hash=''; location.reload()"); await sleep(3500);
try {
  await wait("Remote.v4");
  // ---- khách: rạp mặc định, đổi rạp, theo phim
  await login("khach", "khach123"); await ev("location.hash='#/lich'"); await sleep(800);
  check("Khách: ô tìm kiếm phim trên Lịch chiếu lọc ngay khi gõ", await ev("(()=>{const i=document.querySelector('#lich-q'); if(!i) return false; i.value='Shaun'; i.dispatchEvent(new Event('input',{bubbles:true})); const n=document.querySelectorAll('article h2').length; document.querySelector('[data-act=\"search-clear\"]')?.click(); return n===1})()"));
  await sleep(300);
  check("Khách: lịch mặc định rạp 086, chỉ hiện suất của rạp này", /CineVin Vinh Centre/.test(await txt()) && await ev("[...document.querySelectorAll('[data-act=\"pick-show\"]')].every(b=>cinemaOf(show(b.dataset.show)).id==='086')"), await ev("document.querySelectorAll('[data-act=\"pick-show\"]').length") + " suất");
  await shot("chain_01_lich_rap");
  await ev("document.querySelector('[data-act=\"cinema-pick\"]').click()"); await sleep(600);
  check("Bảng chọn rạp: 4 tỉnh/thành, Nghệ An có 2 cơ sở", await ev("document.querySelectorAll('[data-act=\"cinema-city\"]').length") === 4 && await ev("document.querySelectorAll('[data-act=\"cinema-set\"]').length") === 2);
  await shot("chain_02_chon_rap");
  await ev("[...document.querySelectorAll('[data-act=\"cinema-city\"]')].find(b=>b.dataset.v==='TP. Hồ Chí Minh').click()"); await sleep(400);
  await ev("[...document.querySelectorAll('[data-act=\"cinema-set\"]')].find(b=>b.dataset.v==='035').click()"); await sleep(900);
  check("Chọn Đồng Khởi (TP.HCM) → lịch đổi theo rạp, nhớ trên máy", /CineVin Đồng Khởi/.test(await txt()) && await ev("curCinema().id==='035' && localStorage.getItem('cinevin-cinema')==='035'") && await ev("[...document.querySelectorAll('[data-act=\"pick-show\"]')].every(b=>cinemaOf(show(b.dataset.show)).id==='035')"));
  // suất 3D (phòng R2) còn bán ở Đồng Khởi: chuyển sang ngày của suất đó rồi bấm giờ
  await ev("(()=>{const s=showsOf('035').filter(s=>s.roomId.endsWith('R2')&&new Date(s.start)>Date.now()+3600e3&&freeSeats(s)>0).sort((a,b)=>new Date(a.start)-new Date(b.start))[0];A['lich-day']({dataset:{v:dayKey(s.start)}});return 1})()"); await sleep(600);
  await ev("(()=>{const b=[...document.querySelectorAll('[data-act=\"pick-show\"]:not([disabled])')].find(b=>show(b.dataset.show).roomId.endsWith('R2'));b.click();return 1})()"); await sleep(1000);
  const leg = await ev("priceLegend(show(S.draft.showId))"), fmt = await ev("formatOf(show(S.draft.showId))");
  check("Sơ đồ ghế Đồng Khởi phòng 3D: giá hạng A + phụ thu 3D, chú giải đúng", leg.std >= 115000 + 32000 && leg.vip === leg.std + 5500 && /3D/.test(fmt) && new RegExp(leg.std.toLocaleString("vi-VN").replace(/\./g, "\\.")).test(await txt()), `${fmt}: thường ${leg.std}, VIP ${leg.vip}`);
  await shot("chain_03_ghe_3d");
  await ev("A['cancel-draft']()"); await sleep(600);
  await ev("document.querySelector('[data-act=\"lich-mode\"][data-v=\"phim\"]').click()"); await sleep(800);
  // chọn phim đang chiếu ở nhiều tỉnh nhất (phim mặc định có thể là phim quản lý vừa xếp thử ở một rạp)
  await ev("(()=>{const n=f=>new Set(S.shows.filter(s=>s.filmId===f.id&&s.status!=='cancelled'&&new Date(s.start)>new Date()).map(s=>cinemaOf(s).city)).size;const f=[...S.films].sort((a,b)=>n(b)-n(a))[0];A['lich-film']({dataset:{v:f.id}});return f.id})()"); await sleep(700);
  check("Theo phim: chọn phim → tỉnh → từng rạp có suất", await ev("document.querySelectorAll('[data-act=\"lich-city\"]').length") >= 3 && await ev("document.querySelectorAll('[data-act=\"cinema-set\"]').length") >= 1);
  await ev("[...document.querySelectorAll('[data-act=\"lich-city\"]')].find(b=>b.dataset.v==='Nghệ An').click()"); await sleep(600);
  check("Nghệ An hiện cả 2 cơ sở ở TP Vinh", await ev("document.querySelectorAll('[data-act=\"cinema-set\"]').length") === 2 && /Hưng Dũng/.test(await txt()));
  await shot("chain_04_theo_phim");
  // ---- nhân viên rạp 086: quầy chỉ suất rạp mình
  await login("nhanvien", "nhanvien123"); await ev("location.hash='#/quay'"); await sleep(800);
  check("Nhân viên: quầy có ô tìm suất; Ca của tôi có nút Đăng ký ca", await ev("!!document.querySelector('#quay-q')") && await ev("(()=>{location.hash='#/calam';return 1})()") && await (async () => { await sleep(1200); return ev("!!document.querySelector('[data-act=\"shift-request\"]')"); })());
  await ev("location.hash='#/quay'"); await sleep(800);
  check("Nhân viên 086: quầy chỉ liệt kê suất của Vinh Centre", await ev("[...document.querySelectorAll('[data-select=\"pos-show\"] [data-sel-opt]')].every(o=>cinemaOf(show(o.dataset.selOpt)).id==='086')") && /Vinh Centre/.test(await txt()));
  // ---- quản lý chuỗi
  await login("quanly", "quanly123"); await ev("location.hash='#/tongquan'"); await sleep(1000);
  check("Quản lý chuỗi: bảng toàn chuỗi 7 rạp theo tỉnh, có ô đổi rạp", await ev("isChainManager()") && await ev("document.querySelectorAll('[data-act=\"work-cinema-set\"]').length") === 7 && await ev("!!document.querySelector('[data-select=\"work-cinema\"]')") && /nhiều cơ sở cùng thành phố/i.test(await txt()));
  await shot("chain_05_tong_quan_chuoi");
  await ev("[...document.querySelectorAll('[data-act=\"work-cinema-set\"]')].find(b=>b.dataset.v==='054').click()"); await sleep(900);
  check("Đổi rạp thao tác sang Royal City → KPI theo rạp đó", await ev("workCinema().id==='054'") && /Royal City/.test(await ev("document.querySelector('header h1').parentElement.innerText")));
  await ev("location.hash='#/suat'"); await sleep(900);
  check("Suất chiếu: lưới phòng của Royal City (3 phòng, có GOLD)", await ev("roomsOf(workCinema().id).length") === 3 && /GOLD/.test(await txt()) && await ev("[...document.querySelectorAll('[data-select=\"ns-room\"] [data-sel-opt]')].every(o=>o.dataset.selOpt.startsWith('054-'))"));
  await shot("chain_06_suat_royal");
  await ev("location.hash='#/quyen'"); await sleep(1500);
  check("Tài khoản & quyền: quản lý chuỗi chọn rạp khi tạo nhân viên", await ev("!!document.querySelector('[data-select=\"nu-cinema\"]')"));
  await shot("chain_07_quyen_chuoi");
  // ---- quản lý rạp (chỉ khi máy chủ có 006; ngoại tuyến hoặc chưa 006 thì tài khoản demo)
  const ql2 = await ev(`Auth.login('quanlyvinh','quanlyvinh123').then(r=>r.ok?true:r.message)`);
  if (ql2 === true) { await sleep(800); await ev("location.hash='#/tongquan'"); await sleep(600); await ev("location.hash='#/quyen'"); await sleep(1500); console.log('quanlyvinh:', JSON.stringify(await ev("({u:Auth.user.username,cid:Auth.user.cinemaId,staff:staffCinemaId(),chain:isChainManager(),hash:location.hash})")));
    check("Quản lý rạp 086: không chọn rạp khi tạo nhân viên (cố định Vinh Centre), không có ô đổi rạp", await ev("staffCinemaId()==='086' && !isChainManager()") && await ev("!document.querySelector('[data-select=\"work-cinema\"]')") && await ev("!!document.querySelector('#nu-cinema-fixed')"));
    await shot("chain_08_quyen_rap"); }
  else console.log("SKIP  Quản lý rạp quanlyvinh – máy chủ chưa chạy migration 006: " + ql2);
  // ---- quản trị chuỗi (008): cơ sở & phòng, kho phim, báo cáo, điều chỉnh suất
  await login("quanly", "quanly123"); await ev("location.hash='#/coso'"); await sleep(1200);
  check("Cơ sở & phòng: 7 cơ sở theo tỉnh, 16 phòng, nút Thêm cơ sở (quản lý chuỗi)", await ev("document.querySelectorAll('[data-act=\"cinema-edit\"]').length") === 7 && await ev("document.querySelectorAll('[data-act=\"room-edit\"]').length") >= 16 && await ev("!!document.querySelector('[data-act=\"cinema-new\"]')") && await ev("document.querySelectorAll('[data-act=\"cinema-prices\"]').length") === 7);
  check("Thẻ Loại ghế: 4 loại mặc định, nút Thêm loại ghế (quản lý chuỗi)", await ev("document.querySelectorAll('[data-act=\"seattype-edit\"]').length") === 4 && await ev("!!document.querySelector('[data-act=\"seattype-new\"]')"));
  await shot("chain_09_coso");
  await ev("document.querySelector('[data-act=\"seattype-new\"]').click()"); await sleep(500);
  check("Loại ghế mới: mã, tên, số người, phụ thu A/B, 7 màu, biểu tượng, có bán", await ev("!!document.querySelector('#st-id') && !!document.querySelector('#st-persons') && !!document.querySelector('#st-mode') && !!document.querySelector('#st-fa') && document.querySelectorAll('[data-sheet] [data-act=\"color\"]').length===7 && document.querySelectorAll('[data-sheet] [data-act=\"icon\"]').length>=10 && !!document.querySelector('#st-sell')"));
  await shot("chain_17_loai_ghe"); await ev("document.querySelector('[data-sheet] [data-m=\"close\"]').click()"); await sleep(300);
  await ev("document.querySelector('[data-act=\"tier-prices\"][data-v=\"A\"]').click()"); await sleep(500);
  check("Bảng giá hạng A sửa được: 17 ô giá, tiêu đề đúng", await ev("document.querySelectorAll('[data-sheet] input[id^=pr-]').length") === 17 && /Bảng giá hạng A/.test(await ev("document.querySelector('[data-sheet]').innerText")));
  await shot("chain_22_hang_A"); await ev("document.querySelector('[data-sheet] [data-m=\"close\"]').click()"); await sleep(300);
  await ev("document.querySelector('[data-act=\"cinema-prices\"]').click()"); await sleep(500);
  check("Bảng giá rạp: 3 loại ngày × 4 đối tượng + phụ thu 3D/GOLD/IMAX/lễ, nút Lưu", await ev("document.querySelectorAll('[data-sheet] input[id^=pr-]').length") === 17 && await ev("!!document.querySelector('[data-sheet] [data-act=\"save\"]')"));
  await shot("chain_18_bang_gia"); await ev("document.querySelector('[data-sheet] [data-m=\"close\"]').click()"); await sleep(300);
  await ev("document.querySelector('[data-act=\"cinema-edit\"]').click()"); await sleep(500);
  check("Sửa cơ sở: hộp thoại có mã (khoá), tên, tỉnh, hạng giá, nút Xoá", await ev("!!document.querySelector('#cs-name') && document.querySelector('#cs-id').disabled && !!document.querySelector('[data-sheet] [data-act=\"del\"]')"));
  await shot("chain_10_coso_sua"); await ev("document.querySelector('[data-sheet] [data-m=\"close\"]').click()"); await sleep(300);
  await ev("[...document.querySelectorAll('[data-act=\"room-edit\"]')].find(b=>b.dataset.id==='054-R3').click()"); await sleep(1500);
  check("Sửa phòng GOLD → trình thiết kế: 6×8 = 48 ghế kéo thả được, ≥4 công cụ, VIP 48, có 3D và tổng kết", await ev("location.hash==='#/phong' && document.querySelector('#rd-kind').value==='GOLD' && document.querySelectorAll('[data-rd-seat]').length===48 && document.querySelectorAll('[data-act=\"rd-tool\"]').length>=4 && /VIP 48/.test(document.querySelector('[data-rd-stats]').innerText) && !!document.querySelector('[data-seat3d-rd]')"));
  await ev("RD.tool='blocked'; const a1=document.querySelector('[data-rd-seat=\"A1\"]'); a1.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:1,clientY:1})); document.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,clientX:1,clientY:1})); 1"); await sleep(400);
  await ev("RD.tool='couple'; const r=document.querySelector('[data-rd-row=\"5\"]'); r.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:1,clientY:1})); document.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,clientX:1,clientY:1})); 1"); await sleep(500);
  check("Bút Bảo trì bấm A1, bút Ghế đôi bấm chữ hàng F → 1 bảo trì, 8 ghế đôi = 4 cặp (ô rộng F1–F2…)", await ev("RD.types.A1==='blocked' && /Bảo trì 1/.test(document.querySelector('[data-rd-stats]').innerText) && /Ghế đôi 8/.test(document.querySelector('[data-rd-stats]').innerText) && [...document.querySelectorAll('[data-rd-seat]')].filter(b=>b.title.includes('–F')).length===4"));
  await shot("chain_11_phong_sua"); await ev("window.confirm=()=>true; document.querySelector('[data-act=\"rd-back\"]').click()"); await sleep(600);
  await ev("location.hash='#/phim'"); await sleep(1000);
  check("Kho phim: ma trận 5 phim × 7 cơ sở, nút Thêm phim, nút Sửa từng phim", await ev("document.querySelectorAll('[data-act=\"film-dist\"]').length === S.films.length * CINEMAS.filter(c=>c.active!==false).length") && await ev("!!document.querySelector('[data-act=\"film-new\"]')") && await ev("document.querySelectorAll('[data-act=\"film-edit\"]').length === S.films.length"));
  await shot("chain_12_phim");
  await ev("document.querySelector('[data-act=\"film-new\"]').click()"); await sleep(500);
  check("Thêm phim: form nhãn tuổi + phân phối 7 cơ sở (mặc định chọn hết)", await ev("[...document.querySelectorAll('[data-sheet] input[id^=fm-c-]')].length===7 && [...document.querySelectorAll('[data-sheet] input[id^=fm-c-]')].every(i=>i.checked)"));
  await ev("document.querySelector('[data-sheet] [data-m=\"close\"]').click()"); await sleep(300);
  await ev("location.hash='#/nhansu'"); await sleep(1500);
  check("Nhân sự: 4 thẻ (Nhân viên · Bảng ca · Chấm công & nghỉ phép · Hiệu suất & lương), nút Thêm ca", await ev("document.querySelectorAll('[data-act=\"hr-tab\"]').length") === 4 && await ev("!!document.querySelector('[data-act=\"shift-new\"]') || !!document.querySelector('[data-act=\"staff-new\"]')"));
  await ev("[...document.querySelectorAll('[data-act=\"hr-tab\"]')].find(b=>b.dataset.v==='ca').click()"); await sleep(1500);
  check("Bảng ca: điều hướng Hôm nay / Ngày-Tuần-Tháng", await ev("document.querySelectorAll('[data-act=\"hr-nav\"]').length") === 3 && await ev("document.querySelectorAll('[data-act=\"hr-view\"]').length") === 3);
  await shot("chain_23_bang_ca");
  await ev("[...document.querySelectorAll('[data-act=\"hr-tab\"]')].find(b=>b.dataset.v==='nv').click()"); await sleep(1200);
  check("Nhân viên: ô tìm kiếm + nút Thêm nhân viên", await ev("!!document.querySelector('#hr-q') && !!document.querySelector('[data-act=\"staff-new\"]')"));
  await ev("document.querySelector('[data-act=\"staff-new\"]').click()"); await sleep(500);
  check("Hồ sơ nhân viên: họ tên, tài khoản, mật khẩu, vai trò, chức vụ, cơ sở, SĐT, hợp đồng, lương giờ, % thưởng", await ev("['sf-name','sf-user','sf-pass','sf-role','sf-position','sf-phone','sf-contract','sf-rate','sf-bonus'].every(id=>!!document.getElementById(id))"));
  await shot("chain_24_ho_so_nv"); await ev("document.querySelector('[data-sheet] [data-m=\"close\"]').click()"); await sleep(300);
  await ev("location.hash='#/coso'"); await sleep(800); await ev("(()=>{const i=document.querySelector('#coso-q'); i.value='Đà Nẵng'; i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()"); await sleep(400);
  check("Tìm kiếm cơ sở: gõ 'Đà Nẵng' → còn 1 cơ sở", await ev("document.querySelectorAll('[data-act=\"cinema-edit\"]').length") === 1);
  await ev("(()=>{const i=document.querySelector('#coso-q'); i.value=''; i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()"); await sleep(300);
  await ev("location.hash='#/quyen'"); await sleep(1500);
  check("Tài khoản & quyền: ô tìm kiếm, nút sửa / khoá / đặt lại mật khẩu từng tài khoản, bảng quyền 5 vai trò", await ev("!!document.querySelector('#user-q') && document.querySelectorAll('[data-act=\"acc-active\"]').length > 0 && document.querySelectorAll('[data-act=\"acc-pass\"]').length > 0 && document.querySelectorAll('[data-act=\"acc-edit\"]').length > 0 && /Phục vụ/.test(document.querySelector('main').innerText)"));
  await ev("document.querySelector('[data-act=\"acc-edit\"]').click()"); await sleep(500);
  check("Sửa tài khoản: tên, vai trò, cơ sở, mật khẩu, trạng thái", await ev("['ac-name','ac-role','ac-pass','ac-active'].every(id=>!!document.getElementById(id))"));
  await shot("chain_25_sua_tai_khoan"); await ev("document.querySelector('[data-sheet] [data-m=\"close\"]').click()"); await sleep(300);
  await ev("(()=>{const i=document.querySelector('#user-q'); i.value='kythuat'; i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()"); await sleep(400);
  check("Tìm tài khoản 'kythuat' → còn đúng 1 dòng", await ev("document.querySelectorAll('[data-act=\"acc-edit\"]').length") === 1);
  await ev("(()=>{const i=document.querySelector('#user-q'); i.value=''; i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()"); await sleep(300);
  await ev("location.hash='#/baocao'"); await sleep(1200);
  check("Báo cáo gọn theo thẻ: Phim · Cơ sở · Suất · Giờ & kênh · Nhật ký (mỗi lúc một bảng), có ô tóm tắt, giờ cao điểm, VIP, nhật ký có bộ lọc", await ev("document.querySelectorAll('[data-bc-tabs] [data-act=\"bc-tab\"]').length") === 6 && await ev("!!document.querySelector('[data-bc-insights]') && document.querySelectorAll('[data-bc-body]').length===1 && document.querySelectorAll('[data-act=\"bc-film\"]').length>0") && await ev("(()=>{const tab=v=>{[...document.querySelectorAll('[data-bc-tabs] [data-act=\"bc-tab\"]')].find(b=>b.dataset.v===v).click(); return document.querySelector('main').innerText}; const g=tab('gio'), c=tab('coso'), n=tab('nhatky'), ok=/Giờ cao điểm/.test(g)&&/Ghế VIP/.test(g)&&/Doanh thu theo kênh/.test(g)&&document.querySelectorAll('[data-act=\"bc-cinema\"]').length>=0&&/Cơ sở/.test(c)&&!!document.querySelector('#log-type'); tab('phim'); return ok})()") && await ev("document.querySelectorAll('[data-act=\"bc-day\"]').length") === 3);
  await shot("chain_13_bao_cao");
  await ev("[...document.querySelectorAll('[data-act=\"bc-day\"]')].find(b=>b.dataset.v==='tomorrow').click()"); await sleep(600);
  check("Lọc Ngày mai → KPI đổi theo phạm vi", await ev("S.view.bcDay==='tomorrow'"));
  await ev("location.hash='#/suat'"); await sleep(1000);
  // suất sắp chiếu ở rạp đang thao tác có vé thật (ưu tiên) – mở hộp suất qua nút trên lưới
  await ev("(()=>{const fut=showsOf(workCinema().id).filter(s=>new Date(s.start)>Date.now()).sort((a,b)=>new Date(a.start)-new Date(b.start));const s=fut.find(s=>S.tickets.some(t=>t.showId===s.id&&t.status!=='refunded'))||fut[0];A['suat-day']({dataset:{v:dayKey(s.start)}});document.querySelector('[data-act=\"show-info\"][data-show=\"'+s.id+'\"]').click();return 1})()"); await sleep(600);
  check("Bấm suất → hộp thoại: sơ đồ ghế, ghế bán, đổi ngày/giờ/phòng, huỷ suất kèm lý do", await ev("!!document.querySelector('#sh-time') && !!document.querySelector('#sh-room') && !!document.querySelector('#sh-reason') && !!document.querySelector('[data-sheet] [data-act=\"cancel\"]') && document.querySelectorAll('[data-sheet] [data-seat]').length>0"));
  await shot("chain_14_suat_sua");
  const soldSeat = await ev("(()=>{const id=document.querySelector('[data-sheet] [data-show]').dataset.show;const t=S.tickets.find(t=>t.showId===id&&t.status!=='refunded');return t?t.seat:null})()");
  if (soldSeat) { await ev(`document.querySelector('[data-sheet] [data-act=\"seat-info\"][data-seat=\"${soldSeat}\"]').click()`); await sleep(2500);
    const detail = await ev("document.querySelector('[data-sheet]').innerText");
    check("Bấm ghế đã bán → thông tin thật: mã vé, người mua (@tài khoản), người xem, giờ mua, nguồn máy chủ", /Mã vé/.test(detail) && /Người mua/.test(detail) && /@/.test(detail) && /Nguồn:/.test(detail) && (!/Nguồn: máy chủ/.test(detail) || /Mua lúc/.test(detail)), detail.split("\n").slice(0, 3).join(" | "));
    await shot("chain_16_ghe_nguoi_mua"); await ev("document.querySelector('[data-sheet] [data-act=\"back\"]').click()"); await sleep(600);
    check("Quay lại sơ đồ → hộp thoại suất mở lại", await ev("!!document.querySelector('[data-sheet] [data-show]')")); }
  else console.log("SKIP  chưa có vé thật ở suất này để tra ghế");
  await ev("document.querySelector('[data-sheet] [data-m=\"close\"]').click()"); await sleep(300);
  const ktOk = await ev(`Auth.login('kythuat','kythuat123').then(r=>r.ok?true:r.message)`);
  if (ktOk === true) { await sleep(800); await ev("location.hash='#/tongquan'"); await sleep(400); await ev("location.hash='#/coso'"); await sleep(1200);
    check("Kỹ thuật rạp 086: chỉ thấy cơ sở mình, sửa được phòng, không sửa cơ sở / không thêm cơ sở", await ev("document.querySelectorAll('[data-act=\"cinema-edit\"]').length") === 0 && await ev("document.querySelectorAll('[data-act=\"room-edit\"]').length") >= 2 && await ev("!document.querySelector('[data-act=\"cinema-new\"]')"));
    await shot("chain_15_kythuat"); }
  else console.log("SKIP  Kỹ thuật kythuat – máy chủ chưa chạy migration 008: " + ktOk);
} catch (e) { console.log("ABORT:", e.message); }
console.log(`${results.filter(r => r.startsWith("PASS")).length} PASS, ${results.filter(r => r.startsWith("FAIL")).length} FAIL`); if (errs.length) console.log("errors:\n" + errs.join("\n"));
edge.kill(); process.exit(0);
