/* Theme – giao diện sáng / tối cho MỌI trang (khách, quản lý, nhân viên, đăng nhập, ghép nối điện thoại).
   - Chế độ: "light" | "dark" | "system" (theo máy), lưu localStorage "cinevin-theme". Script nhỏ trong <head> đặt html.dark trước khi vẽ.
   - Màu chỉ đi qua token CSS (khối :root / :root.dark trong index.html) → đổi chế độ là đổi lớp html.dark, KHÔNG phải vẽ lại trang.
   - Đồng bộ thời gian thực:
       • cùng tab: áp ngay;
       • các tab / cửa sổ khác trên máy: BroadcastChannel + sự kiện storage;
       • thiết bị khác đang đăng nhập cùng tài khoản: Supabase Realtime broadcast (kênh theo tài khoản, không cần migration).
   - Hệ điều hành đổi sáng/tối khi đang ở chế độ "system" → đổi theo ngay. */
"use strict";
const Theme = (() => {
  const KEY = "cinevin-theme", MODES = ["light", "dark", "system"], TAB = Math.random().toString(36).slice(2, 10);
  const mq = matchMedia("(prefers-color-scheme: dark)");
  const read = () => { try { const m = localStorage.getItem(KEY); return MODES.includes(m) ? m : "system"; } catch (e) { return "system"; } };
  let mode = read(), stamp = 0;
  const isDark = () => mode === "dark" || (mode === "system" && mq.matches);
  const LABEL = { light: "Sáng", dark: "Tối", system: "Theo máy" };

  /** Áp chế độ hiện tại lên trang: lớp html.dark, color-scheme, màu thanh trình duyệt, trạng thái mọi nút đổi giao diện. */
  function apply(animate) {
    const d = isDark(), h = document.documentElement;
    const run = () => {
      h.classList.toggle("dark", d); h.style.colorScheme = d ? "dark" : "light";
      const t = document.querySelector('meta[name="theme-color"]'); if (t) t.content = d ? "#0f0f12" : "#f4f4f6";
      document.querySelectorAll("[data-act=theme-toggle]").forEach(b => { b.setAttribute("aria-pressed", String(d)); b.title = title(); b.setAttribute("aria-label", title()); });
      document.querySelectorAll("[data-theme-opt]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.themeOpt === mode)));
    };
    // chuyển mượt (mờ chéo) nếu trình duyệt có View Transitions và người dùng không giảm chuyển động
    if (animate && document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches && h.classList.contains("dark") !== d) document.startViewTransition(run);
    else run();
    window.dispatchEvent(new CustomEvent("theme-change", { detail: { mode, dark: d } }));
  }
  const title = () => `Giao diện: ${LABEL[mode]}${mode === "system" ? (isDark() ? " (đang tối)" : " (đang sáng)") : ""} – bấm để chuyển sang ${isDark() ? "sáng" : "tối"}`;

  /** Đặt chế độ. from: "local" (người dùng bấm ở tab này) | "tab" | "remote" – chỉ "local" mới phát đi nơi khác. */
  function set(m, { from = "local", at = Date.now() } = {}) {
    if (!MODES.includes(m)) return;
    if (from !== "local" && at < stamp) return;          // tin cũ tới muộn → bỏ
    stamp = at;
    mode = m;
    if (from !== "tab") { try { localStorage.setItem(KEY, m); } catch (e) {} }
    apply(true);
    if (from === "local") {
      try { bc && bc.postMessage({ mode: m, at, tab: TAB }); } catch (e) {}
      sendRemote(m, at);
    }
  }
  const toggle = () => set(isDark() ? "light" : "dark");

  /* ---- các tab khác trên cùng máy ---- */
  const bc = "BroadcastChannel" in window ? new BroadcastChannel("cinevin-theme") : null;
  if (bc) bc.onmessage = e => { const d = e.data || {}; if (d.tab !== TAB) set(d.mode, { from: "tab", at: d.at || Date.now() }); };
  window.addEventListener("storage", e => { if (e.key === KEY) { const m = read(); if (m !== mode) set(m, { from: "tab" }); } });
  /* ---- hệ điều hành đổi sáng / tối ---- */
  const onSys = () => { if (mode === "system") apply(true); };
  mq.addEventListener ? mq.addEventListener("change", onSys) : mq.addListener(onSys);
  // tab nằm nền không nhận sự kiện "change" (trình duyệt hoãn tới khi tab hiện lại) → đối chiếu lại khi tab hiện / cửa sổ được chọn
  const resync = () => { if (document.visibilityState === "visible" && document.documentElement.classList.contains("dark") !== isDark()) apply(false); };
  document.addEventListener("visibilitychange", resync); window.addEventListener("focus", resync);

  /* ---- thiết bị khác cùng tài khoản: Supabase Realtime broadcast ----
     Kênh đặt theo băm tên đăng nhập (không lộ tên trong tên kênh). Remote.init có thể gỡ mọi kênh khi kết nối lại
     → bind() kiểm tra và tạo lại kênh mỗi lần trang vẽ / trạng thái mạng đổi (rẻ: không đổi thì không làm gì). */
  let ch = null, chName = "";
  const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
  function bind() {
    const R = typeof Remote !== "undefined" ? Remote : null, u = typeof Auth !== "undefined" ? Auth.user : null;
    const client = R && R.client;
    const want = client && u && u.username && !u.guest ? "cinevin-theme-" + hash(u.username.toLowerCase()) : "";
    if (want === chName && ch && ch.state !== "closed" && ch.state !== "errored") return;
    if (ch) { try { client ? client.removeChannel(ch) : ch.unsubscribe(); } catch (e) {} ch = null; }
    chName = want; if (!want) return;
    ch = client.channel(want, { config: { broadcast: { self: false } } })
      .on("broadcast", { event: "theme" }, ({ payload: p }) => { if (p && p.tab !== TAB) set(p.mode, { from: "remote", at: p.at || Date.now() }); })
      .subscribe();
  }
  function sendRemote(m, at) {
    bind();
    if (ch) ch.send({ type: "broadcast", event: "theme", payload: { mode: m, at, tab: TAB } }).catch?.(() => {});
  }

  /** Nút đổi giao diện cho thanh đầu trang (mặt trăng khi đang sáng, mặt trời khi đang tối – CSS tự đổi, không cần vẽ lại). */
  const button = (cls = "") => `<button type="button" data-act="theme-toggle" aria-pressed="${isDark()}" aria-label="${title()}" title="${title()}" class="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-muted outline-hidden hover:bg-foreground/5 hover:text-foreground ${cls}">
      <i data-lucide="moon" class="size-[18px] shrink-0 dark:hidden" aria-hidden="true"></i><i data-lucide="sun" class="hidden size-[18px] shrink-0 dark:block" aria-hidden="true"></i></button>`;
  /** Ô chọn 3 chế độ (trang Tài khoản). */
  const picker = () => `<div role="tablist" aria-label="Giao diện" class="inline-flex shrink-0 gap-0.5 rounded-xl bg-background p-1 [box-shadow:var(--shadow-segment-track)]">${MODES.map(k => `<button type="button" role="tab" data-theme-opt="${k}" aria-selected="${k === mode}" class="inline-flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm text-muted hover:text-foreground aria-selected:bg-surface aria-selected:font-medium aria-selected:text-foreground aria-selected:[box-shadow:var(--shadow-segment-thumb)]"><i data-lucide="${k === "light" ? "sun" : k === "dark" ? "moon" : "monitor"}" class="size-4 shrink-0" aria-hidden="true"></i>${LABEL[k]}</button>`).join("")}</div>`;

  // bấm nút ở bất kỳ trang nào (bắt ở pha capture để không lẫn với bộ xử lý data-act chung của app)
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("[data-act=theme-toggle], [data-theme-opt]"); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    b.dataset.themeOpt ? set(b.dataset.themeOpt) : toggle();
  }, true);
  return { get mode() { return mode; }, get dark() { return isDark(); }, set, toggle, apply, bind, button, picker, LABEL };
})();
