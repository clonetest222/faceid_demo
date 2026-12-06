/* Trợ lý Bắp (hộp bắp rang biết nói) – một "agent" đi cùng người dùng suốt hành trình:
   - Tự đi (nhảy) tới cạnh mục đang hướng dẫn, làm sáng mục đó bằng vùng sáng (#vin-spot), nói trong bong bóng; cuộn trang thì đi theo.
   - Mỗi trang có một chuỗi bước ngắn (VIN_TOURS): Tiếp / Bỏ qua, bấm đúng mục đang sáng thì tự sang bước sau; sang trang khác thì hướng dẫn tiếp trang đó.
   - Trang chủ: quay một vòng dải phim chọn phim; để yên 3 phút thì gọi "lốc xoáy" cuốn mọi thứ vào rồi nhả ra một phim gợi ý.
   - Mắt nhìn theo con trỏ; bấm Bắp để hỏi lại; mọi hẹn giờ dùng setTimeout để tab ẩn vẫn tới trạng thái cuối. */
"use strict";
const VIN = { el: null, spot: null, open: false, timers: [], given: [], pick: null, running: false, x: 0, y: 0, placed: false, anchor: null, tour: null, step: 0, sayId: 0, lastAct: Date.now(), afkDone: false, route: "" };
const VIN_ROUTES = { home: 1, chitiet: 1, lich: 1, ghe: 1, thanhtoan: 1, ve: 1, tongquan: 2, gon: 2, baocao: 2, suat: 2, quay: 2, phim: 2, coso: 2, nhansu: 2, quyen: 2, calam: 2, kiemthu: 2 };   // 1 = trang khách, 2 = trang quản lý
const VIN_AFK_MS = 180000;   // để yên bấy lâu ở trang chủ thì gọi lốc xoáy (bài thử đặt window.VIN_AFK_MS nhỏ hơn)
const VIN_SVG = `<svg class="vin-fig" viewBox="0 0 64 76" aria-hidden="true">
  <defs><clipPath id="vin-cup"><path d="M11 30h42l-4.6 38.4a4 4 0 0 1-4 3.6H19.6a4 4 0 0 1-4-3.6z"/></clipPath></defs>
  <g fill="#fff3d0" stroke="#e2bd6a" stroke-width="1.3"><circle class="vin-puff" cx="19" cy="21" r="8"/><circle class="vin-puff" cx="45" cy="21" r="8"/><circle class="vin-puff" cx="32" cy="15" r="9.5"/><circle class="vin-puff" cx="25" cy="25" r="7"/><circle class="vin-puff" cx="39" cy="25" r="7"/></g>
  <g stroke="var(--primary)" stroke-width="3.4" stroke-linecap="round" fill="none"><path class="vin-arm-l" d="M13 49 6 44"/><path class="vin-arm-r" d="M51 49l7-6"/></g>
  <path d="M11 30h42l-4.6 38.4a4 4 0 0 1-4 3.6H19.6a4 4 0 0 1-4-3.6z" fill="#fff"/>
  <g clip-path="url(#vin-cup)" fill="var(--primary)"><path d="M11 30h7l1.8 42h-5.2z"/><path d="M25 30h6v42h-5z"/><path d="M38 30h7l-2.4 42h-4.6z"/><path d="M50 30h4l-4 42h-2.6z"/></g>
  <rect x="9" y="27" width="46" height="6.5" rx="3.25" fill="var(--primary)"/><rect x="9" y="27" width="46" height="2.4" rx="1.2" fill="#fff" opacity=".28"/>
  <rect x="18" y="40" width="28" height="21" rx="10.5" fill="#fff"/>
  <g class="vin-look"><g fill="#23232a"><ellipse class="vin-eye" cx="26.5" cy="49" rx="2.7" ry="3.3"/><ellipse class="vin-eye" cx="37.5" cy="49" rx="2.7" ry="3.3"/></g><g fill="#fff"><circle cx="27.4" cy="47.8" r="1"/><circle cx="38.4" cy="47.8" r="1"/></g></g>
  <path class="vin-mouth" d="M28.6 54.4q3.4 3 6.8 0" fill="none" stroke="#23232a" stroke-width="1.7" stroke-linecap="round"/>
  <g fill="var(--primary)" opacity=".28"><circle cx="22.2" cy="53.6" r="2"/><circle cx="41.8" cy="53.6" r="2"/></g></svg>`;
const vinSize = () => window.innerWidth < 640 ? [64, 76] : [88, 104];
/* Công tắc chung: false = bỏ hẳn trợ lý Bắp khỏi giao diện (không hiện hình, không tự hướng dẫn, không còn nút "?" và nút "Hỏi Bắp").
   Mã của Bắp vẫn để nguyên trong tệp này; đổi lại true là Bắp trở lại như cũ. */
const VIN_ON = false;
const vinMuted = () => { if (!VIN_ON) return true; try { return sessionStorage.getItem("cinevin-vin-off") === "1"; } catch (e) { return false; } };
const vinTold = () => VIN.told || (VIN.told = {});   // trang nào đã được hướng dẫn: nhớ trong lần mở trang này; tải lại trang hoặc đăng nhập tài khoản khác thì hướng dẫn lại
const vinMark = k => { vinTold()[k] = 1; };

function vinMount() {
  if (VIN.el) return VIN.el;
  const el = document.createElement("div"); el.id = "vin"; el.hidden = true; el.dataset.state = "idle";
  el.innerHTML = `<button type="button" class="vin-body" data-act="vin-toggle" aria-label="Trợ lý Bắp – bấm để được hướng dẫn" title="Bắp – bấm để được hướng dẫn">${VIN_SVG}</button>
    <div class="vin-bubble" role="status" aria-live="polite" hidden><button type="button" class="vin-x" data-act="vin-close" aria-label="Đóng lời nhắn"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button><p class="vin-step" hidden></p><div class="vin-slot"></div><p class="vin-text"></p><div class="vin-actions"></div></div>`;
  const spot = document.createElement("div"); spot.id = "vin-spot"; spot.hidden = true; spot.setAttribute("aria-hidden", "true");
  document.body.append(spot, el); VIN.el = el; VIN.spot = spot; return el;
}
const vinT = (ms, fn) => { const t = setTimeout(fn, ms); VIN.timers.push(t); return t; };
function vinStop() { VIN.timers.forEach(clearTimeout); VIN.timers = []; VIN.running = false; }
function vinState(s, backMs) { if (!VIN.el) return; VIN.el.dataset.state = s; if (backMs) vinT(backMs, () => { if (VIN.el.dataset.state === s) VIN.el.dataset.state = "idle"; }); }

/* ---------- đi lại ---------- */
function vinHomePos() { const [w, h] = vinSize(), raise = VIN_ROUTES[MO.route] === 1 && window.innerWidth < 768 && !!$("#app nav.fixed.bottom-0"); return [window.innerWidth - w - 16, window.innerHeight - h - (raise ? 84 : 16)]; }
/** Đặt Bắp ở (x, y) trên màn hình; đi xa thì nhảy một nhịp, nghiêng theo hướng đi */
function vinPlace(x, y, instant) {
  const el = vinMount(), [w, h] = vinSize(); el.style.setProperty("--vw", w + "px"); el.style.setProperty("--vh", h + "px");
  x = Math.max(8, Math.min(window.innerWidth - w - 8, x)); y = Math.max(70, Math.min(window.innerHeight - h - 8, y));
  const dx = x - VIN.x, far = VIN.placed && Math.hypot(dx, y - VIN.y) > 40;
  el.classList.toggle("no-tr", !!instant || !VIN.placed || moReduced());
  el.style.setProperty("--vx", Math.round(x) + "px"); el.style.setProperty("--vy", Math.round(y) + "px"); VIN.x = x; VIN.y = y; VIN.placed = true;
  if (far && !instant && !moReduced()) { el.style.setProperty("--lean", (dx > 0 ? 9 : -9) + "deg"); el.classList.remove("is-moving"); void el.offsetWidth; el.classList.add("is-moving"); clearTimeout(VIN.mvT); VIN.mvT = setTimeout(() => el.classList.remove("is-moving"), 680); }
}
/** Đặt bong bóng cạnh Bắp sao cho nằm trọn màn hình và không che mục đang sáng (avoid = khung của mục đó) */
function vinBubblePos(avoid) {
  const bub = $(".vin-bubble", VIN.el); if (bub.hidden) return; const [w, h] = vinSize(), bw = bub.offsetWidth, bh = bub.offsetHeight, W = window.innerWidth, H = window.innerHeight, x = VIN.x, y = VIN.y;
  const cands = [["tl", x - bw - 8, y + h * .55 - bh], ["tr", x + w + 8, y + h * .55 - bh], ["bl", x - bw - 8, y + h * .3], ["br", x + w + 8, y + h * .3], ["t", x + w / 2 - bw / 2, y - bh - 8], ["b", x + w / 2 - bw / 2, y + h + 8]];
  // thêm các chỗ ngay trên / dưới / hai bên mục đang sáng; rồi chọn chỗ (đã ép vào màn hình) che mục đó ÍT NHẤT, ưu tiên chỗ gần Bắp
  if (avoid) { const ax = Math.max(8, Math.min(W - bw - 8, x + w / 2 - bw / 2)); cands.push(["t", ax, avoid.top - bh - 10], ["b", ax, avoid.bottom + 10], ["tl", avoid.left - bw - 10, y + h * .55 - bh], ["tr", avoid.right + 10, y + h * .55 - bh]); }
  const clamp = c => [c[0], Math.max(8, Math.min(W - bw - 8, c[1])), Math.max(66, Math.min(H - bh - 8, c[2]))];
  const cover = c => { if (!avoid) return 0; const ox = Math.min(c[1] + bw, avoid.right) - Math.max(c[1], avoid.left), oy = Math.min(c[2] + bh, avoid.bottom) - Math.max(c[2], avoid.top); return ox > 0 && oy > 0 ? ox * oy : 0; };
  const overBap = c => { const ox = Math.min(c[1] + bw, x + w) - Math.max(c[1], x), oy = Math.min(c[2] + bh, y + h) - Math.max(c[2], y); return ox > 6 && oy > 6 ? ox * oy : 0; };
  const c = cands.map(clamp).map((c, k) => [c, cover(c) + overBap(c) * 2 + k]).sort((a, b) => a[1] - b[1])[0][0];
  const bx = c[1], by = c[2];
  bub.style.left = Math.round(bx - x) + "px"; bub.style.top = Math.round(by - y) + "px"; bub.dataset.side = c[0];
}
/** Khung (trên màn hình) của mục cần làm sáng: phần đang nhìn thấy, nới 6px */
function vinRectOf(t) { const r = t.getBoundingClientRect(), top = Math.max(r.top, 68), bottom = Math.min(r.bottom, window.innerHeight - 6), left = Math.max(r.left, 4), right = Math.min(r.right, window.innerWidth - 4);
  return { left: left - 6, top: top - 6, right: right + 6, bottom: bottom + 6, width: right - left + 12, height: bottom - top + 12, ok: bottom - top > 12 && right - left > 12 }; }
/** Tới đứng cạnh mục t và làm sáng mục đó. anchor = hàm trả về phần tử (trang vẽ lại thì tìm lại) */
function vinAnchor(getEl, instant) {
  VIN.anchor = getEl; const t = getEl && getEl(), sp = VIN.spot; if (!t) { if (sp) sp.hidden = true; return false; }
  const r = vinRectOf(t), [w, h] = vinSize(), W = window.innerWidth, H = window.innerHeight;
  if (!r.ok) { sp.hidden = true; return false; }
  sp.hidden = false; sp.classList.toggle("no-tr", !!instant); Object.assign(sp.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
  const cy = r.top + Math.min(r.height / 2, 70) - h / 2;
  const spots = [[r.right + 8, cy], [r.left - w - 8, cy], [r.left + r.width / 2 - w / 2, r.bottom + 6], [r.left + r.width / 2 - w / 2, r.top - h - 6]];
  const ok = spots.find(s => s[0] >= 8 && s[0] + w <= W - 8 && s[1] >= 70 && s[1] + h <= H - 8) || [r.right - w - 10, r.top + 10];   // mục quá to: đứng ở góc trên phải bên trong
  vinPlace(ok[0], ok[1], instant); vinBubblePos(r); return true;
}
/** Cuộn trang / đổi cỡ / trang vẽ lại: Bắp và vùng sáng đi theo mục đang hướng dẫn; không hướng dẫn gì thì về góc */
function vinFollow() { if (!VIN.el || VIN.el.hidden) return; if (VIN.anchor) { if (!VIN.anchor()) { if (!VIN.tour) vinGoHome(true); } else vinAnchor(VIN.anchor, true); }   /* mục còn trên trang nhưng tạm khuất (đang cuộn tới) thì chỉ ẩn vùng sáng, không bỏ về góc */ else if (!VIN.el.classList.contains("is-moving")) { const p = vinHomePos(); vinPlace(p[0], p[1], true); vinBubblePos(null); } }
function vinGoHome(instant) { VIN.anchor = null; if (VIN.spot) VIN.spot.hidden = true; const p = vinHomePos(); vinPlace(p[0], p[1], instant); vinBubblePos(null); }
window.addEventListener("scroll", () => { if (VIN.el && !VIN.el.hidden) vinFollow(); }, { passive: true, capture: true });
window.addEventListener("resize", () => vinFollow(), { passive: true });

/* ---------- nói ---------- */
/** Nói một câu: chữ hiện dần từng cụm; slot = khối kèm (HTML), actions = các nút (HTML) hiện khi nói xong; step = "2 / 4" */
function vinSay(text, { slot = "", actions = "", wave = true, step = "" } = {}) {
  const el = vinMount(), bub = $(".vin-bubble", el), p = $(".vin-text", el), ac = $(".vin-actions", el), sl = $(".vin-slot", el), st = $(".vin-step", el);
  if (VIN.skit) vinSkitEnd(); VIN.open = true; bub.hidden = false; sl.innerHTML = slot; ac.innerHTML = ""; st.hidden = !step; st.textContent = step; if (wave) vinState("talk", 1500);
  const avoid = () => { const t = VIN.anchor && VIN.anchor(); return t ? vinRectOf(t) : null; };
  // đo chỗ cho cả câu trước (để bong bóng không nhảy khi chữ hiện dần) rồi mới gõ
  p.classList.remove("is-typing"); p.textContent = text; ac.innerHTML = actions; vinBubblePos(avoid()); p.style.minHeight = p.offsetHeight + "px"; ac.style.minHeight = ac.offsetHeight + "px";
  bub.style.animation = "none"; void bub.offsetWidth; bub.style.animation = "";
  const my = ++VIN.sayId, done = () => { p.classList.remove("is-typing"); p.textContent = text; ac.innerHTML = actions; p.style.minHeight = ""; ac.style.minHeight = ""; vinBubblePos(avoid()); };
  if (moReduced()) return done();
  p.textContent = ""; ac.innerHTML = ""; p.classList.add("is-typing"); let i = 0;
  const tick = () => { if (VIN.sayId !== my) return; i = Math.min(text.length, i + 3 + Math.floor(Math.random() * 4)); p.textContent = text.slice(0, i); if (i >= text.length) return done(); vinT(26 + Math.random() * 38, tick); };
  tick();
}
function vinClose() { if (!VIN.el) return; VIN.open = false; VIN.sayId++; $(".vin-bubble", VIN.el).hidden = true; VIN.tour = null; if (typeof CF !== "undefined") { CF.hold = false; CF.pauseUntil = performance.now() + 4000; } if (VIN.anchor || !VIN.spot.hidden) vinGoHome(false); }

/* ---------- hướng dẫn từng bước ---------- */
const vq = (sel, up = 0) => () => { let e = $$(sel).find(x => { const r = x.getBoundingClientRect(); return r.width > 4 && r.height > 4; }); for (let i = 0; e && i < up; i++) e = e.parentElement; return e || null; };
const VIN_TOURS = {
  book: [[vq("[data-bk-cinemas]"), "Chọn rạp bạn muốn xem. Rạp đang chọn đứng đầu."], [vq("[data-bk-days]"), "Chọn ngày xem ở dải này."], [vq("[data-bk-times]"), "Bấm một giờ chiếu còn ghế là sang ngay bước chọn ghế."]],
  chitiet: [[vq('#app main [data-act="film-book"]'), "Bấm Đặt vé để chọn rạp, ngày và giờ chiếu của phim này."]],
  lich: [[vq('#app main [data-act="lich-day"]', 1), "Chọn ngày xem ở dải này."], [vq('#app main [data-act="pick-show"]:not([disabled])'), "Bấm một giờ chiếu còn ghế để sang bước chọn ghế."]],
  ghe: [[vq("#app [data-seat-wrap]"), "Bấm vào ghế để chọn. Ghế màu xám là đã có người mua."], [vq('#app [data-act="seat-best"]'), "Muốn nhanh thì bấm nút này, mình chọn giúp các ghế đẹp nhất ở giữa rạp."], [vq('#app [data-act="to-checkout"]'), "Chọn xong thì bấm đây để thanh toán. Lúc đó ghế mới được giữ cho bạn, trong 5 phút."]],
  thanhtoan: [[vq('#app [data-act="pay-method"]', 1), "Chọn cách thanh toán."], [vq('#app [data-act="pay-ok"]'), "Xem lại tổng tiền rồi bấm đây để nhận vé."]],
  ve: [[vq("#app #qr-box, #app .qr-box"), "Đây là mã QR vào rạp. Mã đổi mỗi 15 giây nên ảnh chụp màn hình không dùng được, tới cửa bạn mở lại trang này."]],
  tongquan: [[vq("[data-bd-cinemas]"), "Bấm chọn rạp muốn xếp lịch. Thả một phim lên thẻ rạp là phát hành phim đó cho rạp."], [vq("[data-bd-tray]"), "Đây là khay phim. Nắm một phim rồi kéo sang lưới bên phải."], [vq("[data-bd-scroll]"), "Thả phim ở đâu thì suất bắt đầu ở giờ đó: làm tròn 5 phút, tự bám sát suất liền trước hoặc sau, cộng 15 phút dọn phòng. Viền đỏ là không đặt được.", "demo"], [vq("[data-bd-scroll]"), "Kéo suất sang trái hay phải để đổi giờ, sang phòng khác để đổi phòng. Kéo sát mép lưới để mở thêm giờ sớm hoặc muộn. Bấm suất để xem vé; bấm tên phòng để thiết kế phòng."], [vq("[data-bd-trash]"), "Muốn huỷ suất thì kéo suất thả vào thùng rác này. Nút Hoàn tác ở ngay bên cạnh."]],
  phim: [[vq("[data-film-cinemas]"), "Bấm chọn rạp muốn xem."], [vq("[data-film-col=off]"), "Phim chưa chiếu ở rạp đó nằm ở cột Trong kho."], [vq("[data-film-col=on]"), "Kéo phim thả sang cột Đang chiếu để phát hành. Kéo ngược lại để ngừng.", "demo"]],
  coso: [[vq("[data-preset-tray]"), "Đây là các mẫu phòng dựng sẵn."], [vq('section[data-drop^="cin:"]'), "Kéo một mẫu phòng thả vào cơ sở để thêm phòng, rồi xem lại và bấm Lưu.", "demo"]],
  quyen: [[vq("[data-role-board]"), "Mỗi cột là một vai trò. Kéo một tài khoản thả sang cột khác để đổi quyền.", "demo"]],
  "nhansu:ca": [[vq("[data-hr-tray]"), "Đây là các ca mẫu và thùng rác."], [vq("[data-hr-grid]"), "Kéo một ca mẫu thả vào nhân viên. Kéo ca đã phân để đổi giờ hoặc đổi người.", "demo"]],
  "nhansu:nv": [[vq('section[data-drop^="cin:"]'), "Mỗi khung là một rạp. Kéo một nhân viên thả sang khung rạp khác để điều chuyển.", "demo"]],
  "nhansu:cc": [[vq("[data-decide-zones]"), "Kéo đơn chờ duyệt thả vào ô Duyệt hoặc ô Từ chối.", "demo"]],
};
VIN_TOURS.suat = VIN_TOURS.tongquan;
const vinTourKey = route => route === "nhansu" && typeof HR !== "undefined" ? "nhansu:" + HR.tab : route;
function vinTourStart(key, from = 0) {
  const steps = VIN_TOURS[key]; if (!steps) return false; vinStop(); VIN.tour = key; VIN.step = from - 1; vinTourNext(); return true;
}
function vinTourNext() {
  const steps = VIN_TOURS[VIN.tour]; if (!steps) return; let i = VIN.step + 1; while (i < steps.length && !steps[i][0]()) i++;   // mục không có trên trang (chưa có dữ liệu) thì bỏ qua bước đó
  if (i >= steps.length) return vinTourEnd(VIN.step >= 0);
  VIN.step = i; const [getEl, text, kind] = steps[i], t = getEl(), last = !steps.slice(i + 1).some(s => s[0]());
  const r = t.getBoundingClientRect(); if (r.top < 70 || r.bottom > window.innerHeight - 20) t.scrollIntoView({ block: r.height > window.innerHeight * .7 ? "start" : "center", behavior: moReduced() ? "auto" : "smooth" });
  vinAnchor(getEl, false);
  vinSay(text, { step: steps.length > 1 ? `Bước ${i + 1} / ${steps.length}` : "", actions: `${kind === "demo" ? `<button type="button" class="${B.outline} min-h-9 px-3" data-act="dnd-demo">Làm mẫu</button>` : ""}<button type="button" class="${B.primary} min-h-9 px-3" data-act="vin-next">${last ? "Xong" : "Tiếp"}</button>${last ? "" : `<button type="button" class="${B.ghost} min-h-9 px-2" data-act="vin-skip">Bỏ qua</button>`}` });
  vinT(700, () => vinFollow()); vinT(1300, () => vinFollow());   // trang vừa cuộn mượt tới mục → căn lại
}
function vinTourEnd(thanks) { VIN.tour = null; VIN.sayId++; if (VIN.el) $(".vin-bubble", VIN.el).hidden = true; VIN.open = false; vinGoHome(false); if (thanks) vinState("cheer", 800); }
// bấm đúng mục đang sáng = đã làm bước đó → sang bước sau; bấm ra ngoài (bắt tay vào việc) → Bắp lùi về góc
document.addEventListener("pointerdown", e => {
  VIN.lastAct = Date.now(); VIN.afkDone = false;
  if (!VIN.open || VIN.running || !e.target.closest || e.target.closest("#vin")) return;
  const t = VIN.anchor && VIN.anchor();
  if (VIN.tour && t && t.contains(e.target)) { const key = VIN.tour, st = VIN.step; return void vinT(650, () => { if (VIN.tour === key && VIN.step === st && !(typeof DEMO !== "undefined" && DEMO.busy)) vinTourNext(); }); }
  if (typeof DEMO !== "undefined" && DEMO.busy) return;
  vinClose();
}, true);

/* ---------- trang chủ: chọn phim ---------- */
/** Xếp hạng phim đáng xem nhất lúc này: đang hot, có suất ở rạp đang chọn, suất gần, còn nhiều ghế – kèm chút ngẫu nhiên để mỗi lần một khác */
function vinRank() {
  const c = curCinema(), now = Date.now(), out = [];
  cfFilms().forEach((f, idx) => { if (isUpcoming(f)) return;
    const ss = S.shows.filter(s => s.filmId === f.id && s.status !== "cancelled" && new Date(s.start).getTime() > now + 10 * 60000).sort((a, b) => new Date(a.start) - new Date(b.start));
    const here = ss.filter(s => cinemaOf(s).id === c.id), s0 = here[0] || ss[0]; if (!s0) return;
    const free = freeSeats(s0), cap = Math.max(1, capacity(s0)); if (!free) return;
    const hrs = (new Date(s0.start).getTime() - now) / 3600000, hot = fmeta(f).hot;
    const score = (hot ? 3 : 0) + (here.length ? 2 : 0) + (hrs < 3 ? 2 : hrs < 24 ? 1 : 0) + free / cap + Math.random() * 1.6;
    const reason = hot ? "phim đang được đặt vé nhiều nhất tuần này" : hrs < 3 ? `suất ${hhmm(s0.start)} sắp chiếu, tới rạp là xem được ngay` : free / cap > .7 ? "suất gần nhất còn nhiều ghế đẹp ở giữa rạp" : "đang được nhiều khách chọn";
    out.push({ f, idx, s0, free, score, reason }); });
  return out.sort((a, b) => b.score - a.score);
}
const vinGenres = f => String(f.genre || "").split(/[,/]/).map(x => x.trim()).filter(Boolean);
/** Phim đang hot nhất: được đặt nhiều ghế nhất trong các suất đã tải; ngang nhau thì ưu tiên phim gắn nhãn hot rồi tới điểm gợi ý */
function vinHottest() { const rank = vinRank(); if (!rank.length) return null; const sold = {}; S.shows.forEach(s => { if (s.status !== "cancelled") sold[s.filmId] = (sold[s.filmId] || 0) + soldCount(s); });
  const x = rank.map(x => [x, (sold[x.f.id] || 0) * 10 + (fmeta(x.f).hot ? 5 : 0) + x.score / 10]).sort((a, b) => b[1] - a[1])[0][0]; if (sold[x.f.id]) x.reason = `đã có ${sold[x.f.id]} ghế được đặt, nhiều nhất trong các phim đang chiếu`; return x; }
function vinNextPick(genre) { let rank = vinRank(); if (genre) rank = rank.filter(x => vinGenres(x.f).includes(genre)); if (!rank.length) return null; let pick = rank.find(x => !VIN.given.includes(x.f.id)); if (!pick) { if (!genre) VIN.given = []; pick = rank[0]; } VIN.given.push(pick.f.id); VIN.pick = pick; return pick; }
/** Công bố phim đã chọn: đưa dải phim về đúng phim, Bắp tới đứng cạnh thẻ phim (thẻ sáng lên) và giới thiệu */
function vinAnnounce(pick, lead) {
  if (MO.route !== "home") return (VIN.running = false);
  VIN.running = false; $$(".cf-hero.is-spinning").forEach(b => b.classList.remove("is-spinning"));
  const f = pick.f, c = cinemaOf(pick.s0), bx = $("[data-cf]"), i = cfFilms().findIndex(x => x.id === f.id); if (i >= 0) pick.idx = i;   // dữ liệu vừa về thêm có thể làm thứ tự dải phim đổi → tìm lại theo mã phim
  if (bx && i >= 0 && !CF.drag) { const n = +bx.dataset.n; if ((((Math.round(CF.p) % n) + n) % n) !== i) cfGo(i); }
  CF.hold = true; vinState("cheer", 900);
  const card = () => $$(".cf-card", $("[data-cf]") || document)[pick.idx] || null, cd = card();
  if (cd && !moReduced()) { cd.classList.remove("is-picked"); void cd.offsetWidth; cd.classList.add("is-picked"); }
  const age = { T13: 13, T16: 16, T18: 18 }[f.rating], note = age ? ` Phim dán nhãn ${f.rating}: người xem phải đủ ${age} tuổi, nhớ mang giấy tờ.` : f.rating === "K" ? " Trẻ dưới 13 tuổi cần đi cùng cha mẹ hoặc người giám hộ." : "", other = c.id !== curCinema().id ? ` (rạp bạn đang chọn chưa có suất phim này)` : "";
  vinT(380, () => { if (MO.route !== "home") return; vinAnchor(card, false);
    vinSay(`${lead}${pick.reason}. Suất gần nhất ${hhmm(pick.s0.start)} ${dayLabel(pick.s0.start).toLowerCase()} tại ${c.name.replace("CineVin ", "")}${other}, còn ${pick.free} ghế.${note}`, { wave: false,
      slot: `<div class="vin-film">${f.img ? `<img src="${f.img}" alt="">` : ""}<div class="min-w-0"><strong>${esc(f.title)}</strong><span>${esc(f.genre)} · ${f.dur} phút · ${esc(f.rating)}</span></div></div>`,
      actions: `<button type="button" class="${B.primary} min-h-9 px-3" data-act="film-book" data-v="${f.id}">Đặt vé</button><button type="button" class="${B.outline} min-h-9 px-3" data-act="vin-again">Phim khác</button><button type="button" class="${B.ghost} min-h-9 px-2" data-act="film-detail" data-v="${f.id}">Chi tiết</button><button type="button" class="${B.ghost} min-h-9 px-2" data-act="vin-no">Chưa muốn xem</button>` });
    [500, 1000, 1600].forEach(ms => vinT(ms, () => { if (VIN.anchor && VIN.open && MO.route === "home") vinAnchor(VIN.anchor, false); })); });
}
/** Trang chủ: (lần đầu) chào → chào mừng → quay một vòng → giới thiệu phim hot nhất; các lần sau / theo thể loại thì quay rồi giới thiệu phim hợp nhất */
function vinPickFilm(auto, genre) {
  if (VIN.running || MO.route !== "home") return;
  let pick = auto ? vinHottest() : null; if (pick) { VIN.given.push(pick.f.id); VIN.pick = pick; } else pick = vinNextPick(genre);
  if (!pick) { vinGoHome(false); return genre ? vinSay(`Thể loại ${genre} hiện chưa có suất nào mở bán. Bạn thử thể loại khác nhé.`, { actions: vinGenreChips() + vinBtn("Để tôi tự xem", 'data-act="vin-self"', "ghost") }) : vinSay("Hiện chưa có suất chiếu nào mở bán. Bạn xem mục Phim sắp chiếu bên dưới và bấm Nhắc tôi nhé.", { actions: vinBtn("Xem phim sắp chiếu", 'data-act="vin-soon"', "primary") }); }
  vinStop(); VIN.running = true; VIN.tour = null; vinGoHome(false);
  const box = $("[data-cf]"), reveal = () => vinAnnounce(pick, auto ? "Đây là phim đang hot nhất lúc này: " : genre ? `Thể loại ${genre} thì mình gợi ý phim này vì ` : "Mình chọn phim này vì ");
  if (box && window.scrollY > 120) window.scrollTo({ top: 0, behavior: moReduced() ? "auto" : "smooth" });
  let wait = 900;
  if (auto) { vinSay("Xin chào!"); vinT(1500, () => { if (MO.route === "home" && VIN.running) vinSay("Chào mừng bạn đến với rạp phim CineVin. Trước tiên, mình sẽ cho bạn xem qua bộ phim đang hot nhất hiện tại nhé."); }); wait = moReduced() ? 3200 : 4700; }
  else vinSay(genre ? `Được, để mình quay tìm phim ${genre} hay nhất nhé.` : "Được, để mình quay thêm một vòng nữa nhé.");
  if (moReduced() || !box || typeof cfSpinTo !== "function") { if (box) cfGo(pick.idx); return void vinT(wait, reveal); }
  vinT(wait, () => { if (MO.route !== "home") return (VIN.running = false);
    vinState("spin"); const bx = $("[data-cf]"); if (bx) bx.classList.add("is-spinning");
    const dur = cfSpinTo(pick.idx, () => vinT(420, reveal));   // dừng nửa nhịp trước khi công bố
    vinT(dur + 900, () => { if (VIN.running) reveal(); }); });   // trang vẽ lại giữa chừng làm mất nhịp quay → vẫn công bố
}
/* ---------- khi khách từ chối / chưa chọn được ---------- */
function vinGenreChips() { const n = {}; vinRank().forEach(x => vinGenres(x.f).forEach(g => n[g] = (n[g] || 0) + 1)); return Object.keys(n).sort((a, b) => n[b] - n[a]).slice(0, 4).map(g => vinBtn(esc(g), `data-act="vin-genre" data-v="${esc(g)}"`)).join(""); }
/** Khách bấm "Chưa muốn xem": hỏi thể loại; từ chối tới lần thứ ba thì thôi mời, chỉ sang mục Phim sắp chiếu */
function vinDecline() {
  VIN.no = (VIN.no || 0) + 1; vinStop(); VIN.tour = null; if (typeof CF !== "undefined") { CF.hold = false; CF.pauseUntil = performance.now() + 6000; } vinGoHome(false); const chips = vinGenreChips();
  if (VIN.no >= 3 || !chips) return vinSay("Có vẻ hôm nay chưa có phim nào hợp ý bạn. Bạn xem thử mục Phim sắp chiếu, thích phim nào thì bấm Nhắc tôi nhé.", { actions: vinBtn("Xem phim sắp chiếu", 'data-act="vin-soon"', "primary") + vinBtn("Để tôi tự xem", 'data-act="vin-self"', "ghost") });
  vinSay(VIN.no === 1 ? "Không sao cả. Bạn đang thích thể loại nào để mình tìm phim hợp hơn?" : "Vậy thử thể loại khác xem sao nhé?", { actions: chips + vinBtn("Để tôi tự xem", 'data-act="vin-self"', "ghost") });
}
/** Khách muốn tự xem: Bắp lùi về góc, nói một câu rồi im */
function vinSelf() { vinStop(); VIN.tour = null; vinGoHome(false); vinSay("Được, bạn cứ thong thả xem nhé. Cần gợi ý lúc nào thì bấm vào mình."); vinT(4500, () => { if (VIN.open && !VIN.running && !VIN.tour) vinClose(); }); }
/** Chỉ sang mục Phim sắp chiếu */
function vinSoon() { const sec = vq("#sec-sapchieu"); if (!sec()) return vinSelf(); vinStop(); VIN.tour = null; sec().scrollIntoView({ block: "start", behavior: moReduced() ? "auto" : "smooth" }); vinAnchor(sec, false);
  vinSay("Đây là các phim sắp chiếu. Bấm Nhắc tôi ở phim bạn thích, khi mở bán sẽ có thông báo.", { actions: vinBtn("Đã hiểu", 'data-act="vin-close"', "primary") }); [700, 1400].forEach(ms => vinT(ms, () => vinFollow())); }
/** Khách mở hộp đặt vé rồi đóng mà chưa chọn giờ (một lần mỗi lượt mở trang) */
function vinBookClosed() { if (MO.route !== "home" || VIN.bkNudged || VIN.running || vinMuted()) return; VIN.bkNudged = true; vinGoHome(false);
  vinSay("Chưa thấy giờ nào hợp à? Bạn thử đổi rạp hoặc ngày khác, hoặc để mình gợi ý một phim khác.", { actions: vinBtn("Phim khác", 'data-act="vin-again"', "primary") + vinBtn("Để tôi tự xem", 'data-act="vin-self"', "ghost") }); }
/** Để yên lâu ở trang chủ: lốc xoáy cuốn các thẻ phim và mọi khối trên trang vào giữa rồi nhả ra một phim gợi ý */
function vinTornado() {
  if (VIN.running || MO.route !== "home" || $("#modal-root")?.firstElementChild) return false; const pick = vinNextPick(), box = $("[data-cf]"); if (!pick || !box) return false;
  vinStop(); VIN.running = true; VIN.tour = null; VIN.afkDone = true; vinGoHome(false);
  if (window.scrollY > 120) window.scrollTo({ top: 0, behavior: "auto" });
  vinSay("Bạn còn đó không? Chưa chọn được phim thì để mình gọi lốc xoáy chọn giúp nhé!");
  const reveal = () => vinAnnounce(pick, "Lốc xoáy nhả ra phim này. Mình thấy hợp vì ");
  if (moReduced() || typeof cfTornado !== "function") { cfGo(pick.idx); return void vinT(1200, reveal), true; }
  vinT(1900, () => { if (MO.route !== "home") return (VIN.running = false);
    const bx = $("[data-cf]"); if (!bx) return (VIN.running = false);
    const r = bx.getBoundingClientRect(), [w, h] = vinSize(); vinPlace(r.left + r.width / 2 - w / 2, Math.min(window.innerHeight - h - 12, r.bottom - h - 24), false); vinBubblePos(null); $(".vin-bubble", VIN.el).hidden = true; VIN.open = false;
    vinState("spin"); bx.classList.add("is-tornado");
    const blocks = $$("#app main > *").filter(x => x !== bx && !x.contains(bx)); blocks.forEach((b, k) => { b.style.setProperty("--tk", k); b.classList.add("tor-suck"); });
    const back = () => { $$(".tor-suck").forEach(b => { b.classList.remove("tor-suck"); b.classList.add("tor-back"); }); setTimeout(() => $$(".tor-back").forEach(b => b.classList.remove("tor-back")), 900); $$(".cf-hero.is-tornado").forEach(b => b.classList.remove("is-tornado")); };
    const dur = cfTornado(pick.idx, () => { back(); vinT(350, reveal); });
    vinT(dur + 1200, () => { if (VIN.running) { back(); reveal(); } }); });
  return true;
}
/* ---------- hoạt cảnh lúc rảnh: xem phim rồi cười · gõ bàn phím lia lịa · nhân vật nhảy ra khỏi màn hình làm Bắp giật mình ---------- */
const VIN_SCREEN = `<rect x="4" y="10" width="62" height="42" rx="6" fill="#16161c" stroke="#3a3a44" stroke-width="2"/><rect class="sk-glow" x="9" y="15" width="52" height="32" rx="3" fill="#7fb2ff"/><path d="M26 58h18M35 52v6" stroke="#3a3a44" stroke-width="3" stroke-linecap="round"/>`;
const VIN_PROPS = {
  laugh: `<svg viewBox="0 0 90 70" aria-hidden="true">${VIN_SCREEN}<g class="sk-ha" fill="var(--primary)" font-size="13" font-weight="700" font-family="inherit"><text x="66" y="22">ha</text><text x="74" y="12">ha</text><text x="60" y="8">ha</text></g></svg>`,
  type: `<svg viewBox="0 0 90 70" aria-hidden="true"><path d="M22 14h46a4 4 0 0 1 4 4v28H18V18a4 4 0 0 1 4-4z" fill="#16161c" stroke="#3a3a44" stroke-width="2"/><g class="sk-code" fill="#7fe3a1"><rect x="24" y="21" width="26" height="3" rx="1.5"/><rect x="24" y="28" width="36" height="3" rx="1.5"/><rect x="24" y="35" width="18" height="3" rx="1.5"/></g><path d="M8 50h74l-6 10H14z" fill="#d9dbe3" stroke="#aeb2c0" stroke-width="2" stroke-linejoin="round"/><g class="sk-keys" fill="var(--primary)"><circle cx="30" cy="55" r="2"/><circle cx="45" cy="55" r="2"/><circle cx="60" cy="55" r="2"/></g></svg>`,
  scare: `<svg viewBox="0 0 90 70" aria-hidden="true" style="overflow:visible">${VIN_SCREEN}<g class="sk-mon"><circle cx="35" cy="31" r="13" fill="#2b2b36"/><circle cx="30" cy="27" r="3.2" fill="#fff"/><circle cx="40" cy="27" r="3.2" fill="#fff"/><circle cx="30.6" cy="27.6" r="1.4" fill="#16161c"/><circle cx="40.6" cy="27.6" r="1.4" fill="#16161c"/><path d="M26 35l3 4 3-4 3 4 3-4 3 4 3-4v5H26z" fill="#fff"/></g><text class="sk-bang" x="80" y="6" fill="var(--primary)" font-size="22" font-weight="800" font-family="inherit">!</text></svg>`,
};
function vinSkit(name) {
  if (!VIN.el || VIN.el.hidden || VIN.open || VIN.running || VIN.tour || VIN.anchor || moReduced() || !VIN_PROPS[name]) return false;
  let prop = $(".vin-prop", VIN.el); if (!prop) { prop = document.createElement("div"); prop.className = "vin-prop"; VIN.el.appendChild(prop); }
  prop.innerHTML = VIN_PROPS[name]; VIN.el.dataset.skit = name; VIN.skit = name; clearTimeout(VIN.skitT); VIN.skitT = setTimeout(vinSkitEnd, 6200); return true;
}
function vinSkitEnd() { clearTimeout(VIN.skitT); if (!VIN.el || !VIN.skit) return; delete VIN.el.dataset.skit; VIN.skit = null; const p = $(".vin-prop", VIN.el); if (p) p.innerHTML = ""; }
setInterval(() => { const now = Date.now(), wait = window.VIN_SKIT_MS || 22000; if (VIN.skit || document.hidden || !VIN.el || VIN.el.hidden || now - VIN.lastAct < wait || now - (VIN.skitAt || 0) < wait + 9000) return;
  const names = Object.keys(VIN_PROPS); VIN.skitN = ((VIN.skitN === undefined ? Math.floor(Math.random() * 3) : VIN.skitN) + 1) % names.length; if (vinSkit(names[VIN.skitN])) VIN.skitAt = now; }, 1000);
// theo dõi "để yên": không rê chuột, không gõ, không cuộn
["pointermove", "keydown", "wheel", "touchstart", "scroll"].forEach(ev => window.addEventListener(ev, e => { if (ev === "scroll" && e.target !== document && e.target !== document.documentElement) return;   // chỉ tính cuộn TRANG (dải phim tự trôi không tính là người dùng đang thao tác)
  VIN.lastAct = Date.now(); VIN.afkDone = false; VIN.actBy = ev; if (VIN.skit) vinSkitEnd(); }, { passive: true, capture: true }));
setInterval(() => { if (MO.route === "home" && !document.hidden && !VIN.afkDone && !VIN.running && !vinMuted() && Date.now() - VIN.lastAct >= (window.VIN_AFK_MS || VIN_AFK_MS)) vinTornado(); }, 1000);
// mắt nhìn theo con trỏ
let vinLookT = 0, vinLookV = "";
window.addEventListener("pointermove", e => { const now = performance.now(); if (now - vinLookT < 90 || !VIN.el || VIN.el.hidden || moReduced()) return; vinLookT = now;
  const [w, h] = vinSize(), dx = e.clientX - (VIN.x + w / 2), dy = e.clientY - (VIN.y + h * .62), d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 160), ex = (dx / d * 1.5 * k).toFixed(1), ey = (dy / d * 1.2 * k).toFixed(1);
  if (ex + ey === vinLookV) return; vinLookV = ex + ey; VIN.el.style.setProperty("--ex", ex + "px"); VIN.el.style.setProperty("--ey", ey + "px"); }, { passive: true });
setInterval(() => { if (!VIN.el || VIN.el.hidden || document.hidden || moReduced()) return; VIN.el.classList.add("is-blink"); setTimeout(() => VIN.el && VIN.el.classList.remove("is-blink"), 150); }, 4200);

/* ---------- theo trang ---------- */
/* ---------- trợ lý cho quản lý: tóm tắt số liệu, tìm kiếm, sắp xếp ---------- */
const vnNorm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").trim();
const vinBtn = (label, attrs, kind = "outline") => `<button type="button" class="${B[kind]} min-h-8 px-2.5 text-xs" ${attrs}>${label}</button>`;
const VIN_PAGES = [["tongquan", "Tổng quan", "tong quan|trang chinh"], ["baocao", "Báo cáo", "bao cao|thong ke|phan tich"], ["suat", "Suất chiếu", "suat|xep lich|lich chieu"], ["phim", "Kho phim", "kho phim|phat hanh"], ["coso", "Cơ sở & phòng", "co so|phong|ghe"], ["nhansu", "Nhân sự", "nhan su|nhan vien|bang ca|ca lam|cham cong|nghi phep|luong"], ["quyen", "Tài khoản & quyền", "tai khoan|phan quyen|quyen|mat khau"], ["soat", "Soát vé", "soat ve|quet"], ["quay", "Bán tại quầy", "quay|ban ve"]];
/** Bảng chọn nhanh: ô hỏi + các việc hay làm (bấm vào Bắp ở trang quản lý) */
function vinMenu(lead) {
  vinStop(); VIN.tour = null; if (VIN.spot) VIN.spot.hidden = true; VIN.anchor = null; const p = vinHomePos(); vinPlace(p[0], p[1], false);
  vinSay(lead || "Bạn cần gì? Gõ tên phim, tên rạp, tên nhân viên hoặc việc muốn làm.", {
    slot: `<div class="vin-ask"><input id="vin-q" type="text" autocomplete="off" placeholder="Ví dụ: doanh thu hôm nay, suất vắng…" aria-label="Hỏi Bắp"><button type="button" class="${B.primary} min-h-9 px-3" data-act="vin-ask">Hỏi</button></div>`,
    actions: vinBtn("Tóm tắt hôm nay", 'data-act="vin-sum"') + vinBtn("Xếp kín lịch giúp tôi", 'data-act="vin-fill"') + vinBtn("Phim & ghế hay được chọn", 'data-act="vin-do" data-v="habit"') + vinBtn("Phim bán chạy", 'data-act="vin-do" data-v="top"') + vinBtn("Suất vắng", 'data-act="vin-do" data-v="low"') + (VIN_TOURS[vinTourKey(MO.route)] ? vinBtn("Hướng dẫn trang này", 'data-act="vin-help"') : "") });
  setTimeout(() => { const i = $("#vin-q"); if (i && window.matchMedia("(hover: hover)").matches) i.focus({ preventScroll: true }); }, 60);
}
/** Tóm tắt số liệu hôm nay (toàn chuỗi nếu là quản lý chuỗi); ở trang Báo cáo thì đứng cạnh ô tóm tắt và làm sáng nó */
function vinSummary() {
  if (typeof bcData !== "function") return; vinStop(); VIN.tour = null;
  const onBc = MO.route === "baocao", D = onBc ? bcData() : bcData(isChainManager() ? "all" : "mine", "today"), a = D.all, best = [...D.byFilm].sort((x, y) => y.sold - x.sold)[0];
  const box = vq("[data-bc-insights]"); if (onBc && box()) vinAnchor(box, false); else vinGoHome(false);
  const text = `${D.dayTxt[0].toUpperCase() + D.dayTxt.slice(1)} ${D.scopeTxt} có ${a.n} suất, bán ${a.sold}/${a.cap} ghế (${a.fill}%), thu ${vnd(a.rev)}.` + (best && best.sold ? ` Bán chạy nhất là ${best.f.title} với ${best.sold} ghế.` : "") + (D.low.length ? ` Có ${D.low.length} suất chiếu trong 24 giờ tới còn dưới 10% ghế.` : " Không có suất nào sắp chiếu mà vắng khách.");
  vinSay(text + " Mình còn tổng hợp được phim nào hay được xem và vị trí ghế nào hay được đặt.", { actions: vinBtn("Phim & ghế hay được chọn", 'data-act="vin-do" data-v="habit"', "primary") + (D.low.length ? vinBtn("Xem suất vắng", 'data-act="vin-do" data-v="low"') + vinBtn("Xếp kín lịch giúp tôi", 'data-act="vin-fill"') : "") + vinBtn("Hỏi việc khác", 'data-act="vin-menu"', "ghost") });
  [600, 1300].forEach(ms => vinT(ms, () => vinFollow()));
}
/** Làm một việc có sẵn: top = phim bán chạy, low = suất vắng, sort:<k> = sắp bảng báo cáo */
function vinDo(k) {
  const toBc = (tab, sort) => { S.view.bcTab = tab; if (sort) S.view.bcSort = sort; S.view.bcQ = ""; save(); if (MO.route !== "baocao") { vinMark("baocao"); go("baocao"); } else render(); setTimeout(() => { const t = vq("[data-bc-tabs]"); if (!t()) return; const y = t().getBoundingClientRect().top + window.scrollY - 150; window.scrollTo({ top: Math.max(0, y), behavior: moReduced() ? "auto" : "smooth" }); vinAnchor(t, false);   // thanh thẻ nằm ngay dưới đầu trang, còn chỗ cho Bắp đứng
    vinSay(tab === "suat" ? "Đây là các suất sắp chiếu vắng khách nhất. Bấm một suất để đổi giờ hoặc huỷ; muốn lấp chỗ trống thì sang Suất chiếu bấm Tự xếp thông minh." : sort === "low" ? "Mình đã sắp bảng theo mức vắng nhất lên đầu." : `Mình đã sắp bảng theo ${sort === "rev" ? "doanh thu" : sort === "fill" ? "tỉ lệ lấp đầy" : "số ghế bán"}. Bấm một dòng để xem tới từng phòng, suất, người mua.`, { actions: vinBtn("Hỏi việc khác", 'data-act="vin-menu"', "ghost") }); [700, 1400].forEach(ms => vinT(ms, () => vinFollow())); }, MO.route === "baocao" ? 250 : 900); };
  if (k === "habit") { S.view.bcTab = "thoiquen"; S.view.bcQ = ""; save(); if (MO.route !== "baocao") { vinMark("baocao"); go("baocao"); } else render();
    return void setTimeout(() => { const t = vq("[data-bc-habit]"); if (!t()) return; const D = bcData(), H = bcSeatHeat(D), top = [...D.byFilm].sort((a, b) => b.sold - a.sold).filter(x => x.sold).slice(0, 3), y = t().getBoundingClientRect().top + window.scrollY - 150; window.scrollTo({ top: Math.max(0, y), behavior: moReduced() ? "auto" : "smooth" }); vinAnchor(t, false);
      vinSay(H.total ? `Khách xem nhiều nhất: ${top.map(x => `${x.f.title} (${x.sold} ghế)`).join(", ")}. Ghế hay được đặt nhất nằm ở ${H.hot.name}: ${H.hot.sold} ghế, chiếm ${Math.round(H.hot.share * 100)}% số ghế đã bán; ít được chọn nhất là ${H.cold.name}.${H.topRows.length ? ` Hàng bán chạy: ${H.topRows.join(", ")}.` : ""}` : "Phạm vi đang chọn chưa bán được ghế nào nên chưa có gì để tổng hợp. Bạn thử chọn Toàn chuỗi và Tất cả ngày.", { actions: (top[0] ? vinBtn("Xem phim đứng đầu", `data-act="bc-film" data-id="${top[0].f.id}"`, "primary") : "") + vinBtn("Hỏi việc khác", 'data-act="vin-menu"', "ghost") }); [700, 1400].forEach(ms => vinT(ms, () => vinFollow())); }, MO.route === "baocao" ? 250 : 900); }
  if (k === "top") return toBc("phim", "sold"); if (k === "low") return toBc("suat", "low");
  if (k.startsWith("sort:")) return toBc(["phim", "coso", "suat"].includes(S.view.bcTab) ? S.view.bcTab : "phim", k.slice(5));
}
/** Bắp tự xếp kín lịch: mở bảng xếp lịch của rạp đang chọn, dựng đề xuất (Tự xếp thông minh) rồi trình bày để quản lý duyệt – chưa thêm gì cho tới khi bấm đồng ý */
function vinFill(again) {
  vinStop(); VIN.tour = null; const onBoard = MO.route === "tongquan" || MO.route === "suat"; if (!onBoard) { vinMark("suat"); go("suat"); }
  setTimeout(() => { if (typeof bdSmart !== "function" || !$("[data-bd-board]")) return vinSay("Bảng xếp lịch chưa sẵn sàng, bạn thử lại sau một chút nhé.");
    if (BD.busy || BD.planBusy) return vinSay("Mình đang lưu dở các suất trước, chờ một chút rồi bấm lại nhé.");
    bdSmart(!!again); const p = BD.plan, wc = workCinema(), day = bdDay();
    if (!p || !p.items.length) { vinGoHome(false); return vinSay(`Lịch ${dayLabel(day).toLowerCase()} của ${wc.name.replace("CineVin ", "")} đã kín, không còn khoảng trống đủ cho một suất. Bạn chọn ngày khác trên bảng rồi gọi mình lại nhé.`, { actions: vinBtn("Hỏi việc khác", 'data-act="vin-menu"', "ghost") }); }
    const n = p.items.length, after = Math.round((p.stats.usedBefore + p.items.reduce((a, x) => a + (x.e0 - x.s0) / 60000, 0)) / Math.max(1, p.stats.avail) * 100), rev = Math.round(p.items.reduce((a, x) => a + x.rev, 0) / 1000) * 1000, t = vq("[data-bd-scroll]");
    if (t()) { const y = t().getBoundingClientRect().top + window.scrollY - 190; window.scrollTo({ top: Math.max(0, y), behavior: moReduced() ? "auto" : "smooth" }); vinAnchor(t, false); }
    vinSay(`Mình xếp thử ${n} suất mới cho ${wc.name.replace("CineVin ", "")} ${dayLabel(day).toLowerCase()}: lịch kín từ ${p.stats.before}% lên ${after}%, ước thu thêm ${vnd(rev)}. Phim đông khách vào phòng lớn và giờ cao điểm. Các ô viền đứt trên lưới là suất đề xuất, chưa lưu gì cả.`, { actions: vinBtn(`Thêm ${n} suất này`, 'data-act="vin-fill-apply"', "primary") + vinBtn("Xếp cách khác", 'data-act="vin-fill" data-v="again"') + vinBtn("Bỏ", 'data-act="vin-fill-cancel"', "ghost") });
    [700, 1400].forEach(ms => vinT(ms, () => vinFollow())); }, onBoard ? 60 : 1100);
}
/** Bán tại quầy: Bắp nhảy ra giữa, tự đổi kiểu chọn phim sang "xoay" như trang chủ (vẫn về lại danh sách được) */
function vinPosIntro() {
  const t = vq("[data-pos-films]"); if (!t() || S.view.posMode === "xoay" || $$("[data-pos-films] article").length < 2) return;
  vinStop(); VIN.tour = null; vinAnchor(t, false); vinSay("Nhiều phim thế này chọn hơi lâu. Để mình đổi sang kiểu xoay cho dễ chọn nhé!");
  vinT(2600, () => { if (MO.route !== "quay" || S.view.pos.showId) return; S.view.posMode = "xoay"; save(); render(); vinState("cheer", 900);
    const cf = vq("[data-pos-xoay]"); vinT(250, () => { if (!cf()) return; vinAnchor(cf, false); if (typeof cfSpinTo === "function" && !moReduced()) { const n = +($("[data-cf]") || { dataset: { n: 0 } }).dataset.n; if (n > 1) cfSpinTo(0); }
      vinSay("Xong! Kéo hoặc bấm mũi tên để xoay tới phim, rồi bấm một giờ chiếu dưới thẻ để bán vé. Muốn về kiểu cũ thì bấm Danh sách.", { actions: vinBtn("Đã hiểu", 'data-act="vin-close"', "primary") + vinBtn("Về kiểu danh sách", 'data-act="pos-mode" data-v="list"', "ghost") }); [900, 1800].forEach(ms => vinT(ms, () => vinFollow())); }); });
}
/** Hiểu câu hỏi ngắn của quản lý (không cần mạng): tên phim, rạp, nhân viên, trang, hoặc việc thống kê / sắp xếp */
function vinAsk(raw) {
  const q = vnNorm(raw); if (!q) return vinMenu("Bạn gõ giúp mình vài chữ nhé: tên phim, tên rạp hoặc việc muốn làm.");
  const has = re => re.test(q), more = vinBtn("Hỏi việc khác", 'data-act="vin-menu"', "ghost");
  if (has(/sap xep|xep theo|sap theo/)) return vinDo("sort:" + (has(/doanh thu|tien/) ? "rev" : has(/lap day|ti le/) ? "fill" : has(/vang|it|e\b|thap/) ? "low" : "sold"));
  if (has(/xep kin|kin lich|kin cho|lap kin|tu xep|xep lich/)) return vinFill(false);
  if (has(/ghe nao|vi tri ghe|cho ngoi|hay dat|hay xem|thoi quen|so thich|ua chuong/)) return vinDo("habit");
  if (has(/vang|it khach|\be\b|trong ghe|thap nhat/)) return vinDo("low");
  if (has(/ban chay|hot|top|nhieu nhat|dung dau/)) return vinDo("top");
  if (has(/doanh thu|tom tat|tong ket|hom nay|thong ke nhanh|bao nhieu ve|lap day/)) return vinSummary();
  // phim
  const films = S.films.filter(f => vnNorm(f.title).includes(q) || q.split(/\s+/).every(w => w.length > 1 && vnNorm(f.title).includes(w)));
  if (films.length && films.length <= 4) { const D = bcData(isChainManager() ? "all" : "mine", "all"), f = films[0], x = D.byFilm.find(y => y.f.id === f.id);
    vinGoHome(false); return vinSay(films.length > 1 ? `Mình thấy ${films.length} phim khớp. Bạn chọn phim cần xem:` : x ? `${f.title}: ${x.n} suất, bán ${x.sold}/${x.cap} ghế (${x.fill}%), thu ${vnd(x.rev)}.` : `${f.title} hiện chưa có suất nào.`,
      { actions: films.length > 1 ? films.map(y => vinBtn(esc(y.title), `data-act="bc-film" data-id="${y.id}"`)).join("") + more : vinBtn("Bán ở rạp nào", `data-act="bc-film" data-id="${f.id}"`, "primary") + vinBtn("Xếp suất cho phim này", `data-act="vin-plan" data-id="${f.id}"`) + more }); }
  // rạp
  const cins = CINEMAS.filter(c => [c.name, c.city, c.district, c.id].some(v => vnNorm(v).includes(q)));
  if (cins.length && cins.length <= 4 && (isChainManager() || cins.some(c => c.id === workCinema().id))) { const D = bcData("all", "all"), c = cins[0], x = D.byCinema.find(y => y.c.id === c.id);
    vinGoHome(false); return vinSay(cins.length > 1 ? `Có ${cins.length} rạp khớp. Bạn chọn rạp:` : `${c.name}: ${x ? `${x.n} suất, bán ${x.sold}/${x.cap} ghế (${x.fill}%), thu ${vnd(x.rev)}` : "chưa có suất"}.`,
      { actions: cins.length > 1 ? cins.map(y => vinBtn(esc(y.name.replace("CineVin ", "")), `data-act="bc-cinema" data-cinema="${y.id}"`)).join("") + more : vinBtn("Xem phòng, suất", `data-act="bc-cinema" data-cinema="${c.id}"`, "primary") + (isChainManager() ? vinBtn("Chuyển sang rạp này", `data-act="work-cinema-set" data-v="${c.id}"`) : "") + more }); }
  // nhân viên
  const staff = typeof HR !== "undefined" ? (HR.cache.staff || (HR.stale || {}).staff || []).filter(x => vnNorm(x.display_name).includes(q) || vnNorm(x.username) === q) : [];
  if (staff.length && staff.length <= 5) { vinGoHome(false); return vinSay(`Mình thấy ${staff.length} nhân viên khớp: ${staff.map(x => x.display_name).join(", ")}.`, { actions: vinBtn("Mở ở trang Nhân sự", `data-act="vin-staff" data-v="${esc(staff[0].display_name)}"`, "primary") + more }); }
  // trang
  const pg = VIN_PAGES.find(p => new RegExp(p[2]).test(q) && STAFF_NAV.concat([["quyen", "", "", ["quanly"]]]).some(n => n[0] === p[0] && n[3].includes(Auth.user.role)));
  if (pg) { vinGoHome(false); return vinSay(`Việc đó làm ở trang ${pg[1]}.`, { actions: vinBtn(`Mở ${pg[1]}`, `data-act="vin-go" data-v="${pg[0]}"`, "primary") + more }); }
  vinGoHome(false); vinSay("Mình chưa hiểu ý này. Bạn thử gõ tên phim, tên rạp, tên nhân viên, hoặc: doanh thu hôm nay, phim bán chạy, suất vắng, sắp theo lấp đầy.", { actions: vinBtn("Tóm tắt hôm nay", 'data-act="vin-sum"') + more });
}
document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target && e.target.id === "vin-q") { e.preventDefault(); vinAsk(e.target.value); } });
function vinTip(route) { if (!vinTourStart(vinTourKey(route))) { if (VIN_ROUTES[route] === 2 && Auth.user && Auth.user.role === "quanly") return route === "baocao" ? vinSummary() : vinMenu(); vinGoHome(false); vinSay("Mình là Bắp. Trang này bạn cứ thao tác bình thường, cần gì thì bấm vào mình nhé."); } }
/** Gọi sau mỗi lần vẽ: hiện / ẩn Bắp theo trang, đi theo mục đang hướng dẫn; lần đầu vào một trang trong phiên thì tự hướng dẫn (trang chủ: tự chọn phim) */
function vinSync(route, changed) {
  if (!VIN_ON) return;
  const who = Auth.user ? Auth.user.username || Auth.user.role : ""; if (VIN.who !== who) { VIN.who = who; VIN.told = {}; VIN.given = []; }   // vừa đăng nhập / đăng xuất → hướng dẫn lại cho người mới
  const kind = VIN_ROUTES[route], full = !!(S.view.theatre || (typeof RD !== "undefined" && RD.theatre));
  if (!kind || full) { if (VIN.el) { VIN.el.hidden = true; VIN.spot.hidden = true; if (changed) { vinStop(); VIN.tour = null; VIN.open = false; VIN.anchor = null; $(".vin-bubble", VIN.el).hidden = true; } } return; }
  const el = vinMount(), was = el.hidden; el.hidden = false;
  if (!changed && !was) return vinFollow();   // trang tự vẽ lại: chỉ căn lại vị trí
  vinStop(); VIN.tour = null; VIN.open = false; VIN.anchor = null; VIN.sayId++; $(".vin-bubble", el).hidden = true; VIN.spot.hidden = true; if (typeof demoStop === "function") demoStop();
  const p = vinHomePos(); vinPlace(p[0], p[1], was); if (was) vinState("enter", 800);
  const key = vinTourKey(route); if (vinTold()[key] || vinMuted()) return;
  // chờ trang yên (hộp thoại đóng, dữ liệu về) rồi mới hướng dẫn; mỗi trang một lần trong phiên
  const tryGo = n => vinT(n ? 900 : 1300, () => { if (MO.route !== route) return;
    const ready = route === "home" ? vinRank().length > 0 && (n >= 6 || Object.keys(S.seats || {}).some(k => Object.keys(S.seats[k] || {}).length) || (S.tickets || []).length > 0) : route === "baocao" ? !!$("[data-bc-insights]") && S.shows.length > 0 : route === "quay" ? !!$("[data-pos-films], [data-pos-xoay]") : !VIN_TOURS[key] || VIN_TOURS[key].some(s => s[0]());
    if (!VIN_TOURS[key] && route !== "home" && route !== "baocao" && route !== "quay") return;   // trang không có gì để chỉ: Bắp đứng chờ, bấm vào mới nói
    if ($("#modal-root")?.firstElementChild || !ready) return n < 20 ? tryGo(n + 1) : null;
    vinMark(key); route === "home" ? vinPickFilm(true) : route === "quay" ? vinPosIntro() : vinTip(route); });
  tryGo(0);
}
