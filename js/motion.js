/* Lớp chuyển động dùng chung + trợ lý Bắp (css/motion.css).
   - moAfterRender(route): gọi sau mỗi lần vẽ trang – vào trang mượt (chỉ khi đổi trang), khối hiện dần khi cuộn tới (một lần),
     số KPI chạy tới giá trị mới, ghế vừa chọn nảy nhẹ, trợ lý hiện đúng ngữ cảnh.
   - DragFx: vật đang kéo bay theo con trỏ (bản sao của chính nó), thả hụt thì bay về chỗ cũ.
   - dndDemo(): bàn tay làm mẫu một thao tác kéo thả của trang đang mở.
   - Bắp: ở trang chủ quay một vòng dải phim rồi chọn một phim hợp nhất, giới thiệu trong bong bóng; trang khác thì nhắc việc chính.
   Mọi hẹn giờ dùng setTimeout (không chỉ requestAnimationFrame) để tab ẩn / máy yếu vẫn tới trạng thái cuối. */
"use strict";
const MO = { route: "", t0: 0, seen: new Set(), counts: {}, anims: {}, tick: 0, seats: new Set(), cart: null, reduce: window.matchMedia("(prefers-reduced-motion: reduce)") };
const moReduced = () => MO.reduce.matches;

/* ---------- sau mỗi lần vẽ ---------- */
function moAfterRender(route) {
  const changed = MO.route !== route;
  if (changed) { MO.route = route; MO.t0 = performance.now(); MO.seats = new Set(); MO.cart = null;
    const main = $("#app main") || $("#app > div"); if (main) { main.classList.add("route-in"); setTimeout(() => main.classList.remove("route-in"), 900); } }
  moReveal(); moCounts(changed); moSeats(changed); if (changed) { for (const k in SEG) delete SEG[k]; } moSegSlide();
  if (typeof vinSync === "function") vinSync(route, changed);
}
/** Khối có data-rv="khoá": ẩn nhẹ cho tới khi cuộn tới, hiện một lần rồi nhớ (vẽ lại không chạy lại) */
function moReveal() {
  const els = $$("#app [data-rv]"); if (!els.length) return;
  els.forEach(el => { if (!MO.seen.has(MO.route + "|" + el.dataset.rv)) el.classList.add("rv-wait"); });
  moRevealCheck();
}
function moRevealCheck() {
  const h = window.innerHeight;
  $$("#app .rv-wait").forEach(el => { const r = el.getBoundingClientRect(); if (r.top < h * .92) { MO.seen.add(MO.route + "|" + el.dataset.rv); el.classList.remove("rv-wait"); el.classList.add("rv-in"); } });
}
window.addEventListener("scroll", moRevealCheck, { passive: true }); window.addEventListener("resize", moRevealCheck, { passive: true });
setInterval(() => { if (document.querySelector("#app .rv-wait")) moRevealCheck(); }, 700);   // phòng khi không có sự kiện cuộn (trang ngắn, nội dung tải sau)

/** Số trong [data-count="khoá"] chạy từ giá trị cũ (lần đầu: từ 0) tới giá trị mới trong 0,9 giây */
function moCounts(first) {
  $$("#app [data-count]").forEach(el => { const key = MO.route + "|" + el.dataset.count, txt = el.textContent, m = /\d[\d.]*/.exec(txt); if (!m) return;
    const to = +m[0].replace(/\./g, ""); if (!isFinite(to)) return;
    const a = MO.anims[key], shown = a ? a.cur : MO.counts[key]; MO.counts[key] = to;
    const from = shown === undefined ? 0 : shown;
    if (moReduced() || from === to || (shown === undefined && !first && to === 0)) { delete MO.anims[key]; return; }
    MO.anims[key] = { from, to, cur: from, t0: performance.now(), dur: shown === undefined ? 900 : 650, pre: txt.slice(0, m.index), post: txt.slice(m.index + m[0].length), bump: shown !== undefined };
    el.textContent = MO.anims[key].pre + Math.round(from).toLocaleString("vi-VN") + MO.anims[key].post;
    if (MO.anims[key].bump) el.classList.add("mo-bump"); });
  if (Object.keys(MO.anims).length && !MO.tick) moCountTick();
}
function moCountTick() {
  const now = performance.now(), keys = Object.keys(MO.anims); if (!keys.length) { MO.tick = 0; return; }
  const els = {}; $$("#app [data-count]").forEach(el => { els[MO.route + "|" + el.dataset.count] = el; });
  for (const k of keys) { const a = MO.anims[k], t = Math.min(1, (now - a.t0) / a.dur), e = 1 - Math.pow(1 - t, 3); a.cur = a.from + (a.to - a.from) * e;
    const el = els[k]; if (el) el.textContent = a.pre + Math.round(a.cur).toLocaleString("vi-VN") + a.post;
    if (t >= 1) delete MO.anims[k]; }
  MO.tick = setTimeout(moCountTick, 32);
}
/** Ghế vừa được chọn (so với lần vẽ trước) nảy một nhịp */
function moSeats(first) {
  const cur = new Set($$('#app [data-seat][aria-pressed="true"]').map(e => e.dataset.seat));
  if (!first && !moReduced()) $$('#app [data-seat][aria-pressed="true"]').forEach(e => { if (!MO.seats.has(e.dataset.seat)) e.classList.add("seat-pop"); });
  MO.seats = cur;
}

/* ---------- vật đang kéo bay theo con trỏ ---------- */
const DragFx = { el: null, home: null, ox: 0, oy: 0,
  start(src, x, y) {
    this.kill(); if (!src || !document.body.contains(src)) return; const r = src.getBoundingClientRect(); if (!r.width || !r.height) return;
    const c = src.cloneNode(true); c.removeAttribute("id"); ["data-dnd", "data-act", "data-bd-film", "data-bd-show", "data-drop", "title"].forEach(a => c.removeAttribute(a)); c.querySelectorAll("[data-act],[data-dnd-no]").forEach(n => n.removeAttribute("data-act"));
    c.classList.remove("bd-src", "dnd-picked", "dnd-src"); c.classList.add("drag-clone"); c.setAttribute("aria-hidden", "true");
    Object.assign(c.style, { left: r.left + "px", top: r.top + "px", right: "auto", bottom: "auto", width: r.width + "px", height: r.height + "px" });
    c.style.setProperty("--gx", (x - r.left) + "px"); c.style.setProperty("--gy", (y - r.top) + "px"); c.style.setProperty("--gs", String(Math.min(1.04, 300 / r.width)));   // vật to (cả một dòng) thì co lại quanh chỗ nắm
    document.body.appendChild(c); this.el = c; this.home = r; this.ox = x; this.oy = y; void c.offsetWidth; c.classList.add("is-up");
  },
  move(x, y) { if (this.el) this.el.style.translate = `${x - this.ox}px ${y - this.oy}px`; },
  /** ok: thả trúng → co lại mờ đi tại chỗ; hụt → bay về chỗ cũ */
  end(ok) { const c = this.el; if (!c) return; this.el = null; c.classList.remove("is-up");
    if (ok) c.classList.add("is-drop"); else { c.classList.add("is-back"); c.style.translate = "0px 0px"; c.style.opacity = "0.2"; }
    setTimeout(() => c.remove(), ok ? 200 : 240); },
  kill() { if (this.el) { this.el.remove(); this.el = null; } $$(".drag-clone").forEach(n => n.remove()); },
};
/** Đánh dấu phần tử vừa "đáp xuống" sau khi thả (gọi sau khi trang đã vẽ lại) */
function moLand(sel) { if (moReduced() || !sel) return; setTimeout(() => $$(sel).forEach(el => { el.classList.remove("dnd-landed"); void el.offsetWidth; el.classList.add("dnd-landed"); }), 30); }

/* ---------- bàn tay làm mẫu kéo thả ---------- */
const DEMO = { busy: false, timers: [] };
const DEMO_HAND = `<svg viewBox="0 0 24 24" fill="#fff" stroke="#1f1f24" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11m0-1.5a1.5 1.5 0 0 1 3 0V11m0-.5a1.5 1.5 0 0 1 3 0V12m0-.5a1.5 1.5 0 0 1 3 0V16a6 6 0 0 1-6 6h-2c-2.2 0-3.6-.9-4.9-2.6L4.3 15.9a1.6 1.6 0 0 1 2.5-2L8 15"/></svg>`;
/** Cặp [vật kéo, nơi thả, nhãn] của trang đang mở – lấy đúng phần tử đang có trên màn hình */
function demoPair() {
  const vis = sel => $$(sel).find(e => { const r = e.getBoundingClientRect(); return r.width > 8 && r.height > 8; });
  const r = MO.route;
  if (r === "tongquan" || r === "suat") { const a = vis("[data-bd-film]"), b = vis("[data-bd-lane]:not([data-off])"); return a && b && [a, b, film(a.dataset.bdFilm).title, .55]; }
  if (r === "phim") { const a = vis("[data-film-col=off] [data-dnd]") || vis("[data-film-col=on] [data-dnd]"), b = a && $(`[data-film-col=${a.closest("[data-film-col]").dataset.filmCol === "off" ? "on" : "off"}]`); return a && b && [a, b, film(a.dataset.filmTile).title, .5]; }
  if (r === "coso") { const a = vis("[data-preset-tray] [data-dnd]"), b = vis('section[data-drop^="cin:"]'); return a && b && [a, b, "Mẫu phòng", .5]; }
  if (r === "quyen") { const a = vis('[data-dnd^="acc:"]'), b = a && $$("[data-role-col]").find(c => !c.contains(a)); return a && b && [a, b, "Tài khoản", .5]; }
  if (r === "nhansu" && vis('[data-dnd^="leave:"], [data-dnd^="sreq:"]') && !vis('[data-dnd^="tpl:"]')) { const a = vis('[data-dnd^="leave:"], [data-dnd^="sreq:"]'), b = vis('[data-drop="decide:1"]'); return a && b && [a, b, "Duyệt", .5]; }
  if (r === "nhansu") { const a = vis('[data-dnd^="tpl:"]') || vis('[data-dnd^="staff:"]'), b = a && (a.dataset.dnd.startsWith("tpl:") ? (vis('[data-drop^="lane:"]') || vis('[data-drop^="cell:"]')) : $$('section[data-drop^="cin:"]').find(c => !c.contains(a))); return a && b && [a, b, a.dataset.dnd.startsWith("tpl:") ? "Ca sáng" : "Nhân viên", .3]; }
  return null;
}
function dndDemo() {
  if (DEMO.busy) return; const p = demoPair(); if (!p) return toast("Trang này chưa có gì để kéo – thử lại khi đã có dữ liệu");
  const [a, b, label, fx] = p; DEMO.busy = true; a.scrollIntoView({ block: "nearest" });
  const hand = document.createElement("div"); hand.className = "demo-hand"; hand.innerHTML = `<span class="demo-ring"></span>` + DEMO_HAND + `<span class="demo-chip"></span>`; hand.querySelector(".demo-chip").textContent = label; document.body.appendChild(hand);
  const at = (el, f = .5) => { const r = el.getBoundingClientRect(); return [r.left + r.width * f - 10, Math.max(70, Math.min(innerHeight - 60, r.top + Math.min(r.height / 2, 60))) - 6]; };
  const put = ([x, y]) => { hand.style.setProperty("--x", x + "px"); hand.style.setProperty("--y", y + "px"); };
  const T = (ms, fn) => DEMO.timers.push(setTimeout(fn, ms));
  const once = (t0) => { T(t0, () => { hand.classList.remove("is-grab"); hand.style.transitionDuration = "1ms"; put(at(a)); hand.style.opacity = "1"; });
    T(t0 + 80, () => { hand.style.transitionDuration = ""; }); T(t0 + 450, () => hand.classList.add("is-grab"));
    T(t0 + 800, () => { put(at(b, fx)); b.classList.add("demo-target"); }); T(t0 + 2050, () => { hand.classList.remove("is-grab"); b.classList.remove("demo-target"); }); };
  const loops = moReduced() ? 1 : 2; for (let i = 0; i < loops; i++) once(i * 2500);
  T(loops * 2500, () => { hand.style.opacity = "0"; }); T(loops * 2500 + 260, demoStop);
}
function demoStop() { DEMO.timers.forEach(clearTimeout); DEMO.timers = []; $$(".demo-hand").forEach(n => n.remove()); $$(".demo-target").forEach(n => n.classList.remove("demo-target")); DEMO.busy = false; }
document.addEventListener("pointerdown", () => { if (DEMO.busy) demoStop(); }, true);

/* ---------- phản hồi cho MỌI thao tác ---------- */
/** Vòng sáng nhỏ loang ra tại chỗ vừa bấm vào một nút / đường dẫn / ô chọn (không đụng tới phần tử được bấm) */
document.addEventListener("pointerdown", e => {
  if (moReduced() || e.button > 0 || !e.target.closest) return; const t = e.target.closest("button, a[href], [role=button], [role=tab], [role=option], [data-act], label, summary"); if (!t || t.disabled) return;
  const r = document.createElement("span"); r.className = "mo-ring"; r.style.left = e.clientX + "px"; r.style.top = e.clientY + "px"; document.body.appendChild(r); setTimeout(() => r.remove(), 520);
}, true);
/** Vệt sáng đi theo con trỏ trên các thẻ (kiểu kính): đặt --mx / --my cho thẻ đang rê */
let moGlowT = 0;
document.addEventListener("pointermove", e => { const now = performance.now(); if (now - moGlowT < 48 || !e.target.closest || e.pointerType === "touch") return; moGlowT = now;
  const c = e.target.closest(".mo-glow"); if (!c) return;   // chỉ thẻ nhỏ đã đánh dấu (ô KPI, thẻ tiện ích, ô tóm tắt) – vẽ lại vệt sáng trên khối lớn mỗi lần rê chuột rất tốn
  const r = c.getBoundingClientRect(); c.style.setProperty("--mx", Math.round(e.clientX - r.left) + "px"); c.style.setProperty("--my", Math.round(e.clientY - r.top) + "px"); }, { passive: true });
/** Thanh chọn (thẻ / ngày / chế độ): ô đang chọn trượt từ vị trí cũ sang vị trí mới thay vì nhảy */
const SEG = {};
function moSegSlide() {
  $$('#app [role="tablist"], #app [data-seg]').forEach(box => { const on = $('[aria-selected="true"], [aria-pressed="true"]', box); if (!on) return;
    const key = MO.route + "|" + (on.dataset.act || "") + "|" + (box.dataset.seg || ""), r = on.getBoundingClientRect(), br = box.getBoundingClientRect(), cur = { x: r.left - br.left, w: r.width, v: on.dataset.v || on.textContent };
    const prev = SEG[key]; SEG[key] = cur;
    if (!prev || prev.v === cur.v || moReduced() || !r.width || !on.animate) return;
    on.animate([{ transform: `translateX(${prev.x - cur.x}px) scaleX(${prev.w / cur.w})`, transformOrigin: "left center" }, { transform: "none", transformOrigin: "left center" }], { duration: 300, easing: "cubic-bezier(.23,1,.32,1)" }); });
}
