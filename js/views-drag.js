/* Kéo thả dùng chung cho các trang quản lý ngoài bảng xếp lịch (js/views-board.js):
   Kho phim · Cơ sở & phòng · Nhân sự (nhân viên, bảng ca) · Tài khoản & quyền.
     Vật kéo:  data-dnd="loại:mã"   (thêm data-dnd-pick → bấm một lần là "cầm", rồi bấm vào nơi muốn thả – dùng cho màn cảm ứng)
     Nơi thả:  data-drop="loại-đích:mã" data-accept="loại loại…"
     Nút nằm trong vật kéo mà không được kéo: data-dnd-no
   Mỗi loại vật kéo khai báo DND.kinds[loại] = { name(id), aim(c) → { label, err?, noop?, preview? } | null, drop(c, a) }.
   c = { id, zone, zid, el, x, y, grabPx } – el là phần tử nơi thả, x / y là vị trí con trỏ, grabPx là khoảng từ mép trái vật tới chỗ nắm.
   Mọi việc ghi vẫn đi qua các hàm máy chủ sẵn có (set_film_cinema_s, account_update_s, shift_save_s, shift_delete_s). */
"use strict";
const DND = { drag: null, pick: null, busy: false, bound: false, just: false, kinds: {} };
const dndSplit = v => { const i = (v || "").indexOf(":"); return i < 0 ? [v || "", ""] : [v.slice(0, i), v.slice(i + 1)]; };
/** Dải hướng dẫn 2–3 bước, cùng một kiểu trên mọi trang để người mới nhìn là biết làm gì */
/** Nút "?" – bấm thì Bắp tới chỉ từng bước của trang (thay cho các dải hướng dẫn luôn chiếm chỗ) */
const helpBtn = (cls = "") => typeof VIN_ON !== "undefined" && !VIN_ON ? "" : `<button type="button" data-act="vin-help" class="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full border border-border-strong bg-surface text-muted hover:bg-button-hover hover:text-foreground ${cls}" aria-label="Hướng dẫn – Bắp chỉ từng bước" title="Hướng dẫn – bấm để Bắp chỉ từng bước">${ic("circle-help", "size-4")}</button>`;
const dndGuide = () => "";   // dải 3 bước cũ: đã chuyển vào nút "?" (helpBtn) + hướng dẫn của Bắp
const dndGuideOld = (steps, cls = "bg-background") => `<div class="mb-3 flex flex-wrap gap-x-5 gap-y-1.5 rounded-xl ${cls} px-3 py-2 text-xs sm:text-sm" data-dnd-guide>${steps.map((t, i) => `<span class="flex items-center gap-1.5"><span class="grid size-5 shrink-0 place-items-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">${i + 1}</span><span>${t}</span></span>`).join("")}<button type="button" data-act="dnd-demo" class="ml-auto inline-flex min-h-7 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs font-medium text-primary hover:bg-primary-light" title="Bàn tay làm mẫu một lần kéo thả">${ic("play", "size-3.5")}Xem làm mẫu</button></div>`;
/** Thẻ rạp nhỏ: bấm để chọn rạp (act) và / hoặc là nơi thả (accept) */
const dndCinemaCard = (c, o) => `<${o.act ? `button type="button" data-act="${o.act}" data-v="${c.id}" aria-pressed="${!!o.on}"` : "div"} ${o.accept ? `data-drop="cin:${c.id}" data-accept="${o.accept}"` : ""} title="${esc(c.name)} · ${esc(c.city)}${o.tip ? " – " + o.tip : ""}" class="flex min-w-0 ${o.act ? "cursor-pointer" : ""} items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition ${o.on ? "border-primary bg-primary-light ring-2 ring-primary/40" : "border-border bg-surface hover:border-border-strong"} ${c.active === false ? "opacity-60" : ""}"><span class="grid size-7 shrink-0 place-items-center rounded-md bg-secondary font-mono text-[11px]">${c.id}</span><span class="min-w-0"><span class="block truncate text-sm font-semibold leading-tight">${esc(c.name.replace("CineVin ", ""))}</span><span class="block truncate text-[11px] leading-tight text-muted">${o.sub}</span></span></${o.act ? "button" : "div"}>`;

/* ---------- máy kéo thả ---------- */
function dndZoneAt(d, x, y) {
  const h = DND.kinds[d.kind]; let el = document.elementFromPoint(x, y); el = el && el.closest("[data-drop]");
  while (el) {
    if ((el.dataset.accept || "").split(" ").includes(d.kind)) { const [zone, zid] = dndSplit(el.dataset.drop), c = { id: d.id, zone, zid, el, x, y, grabPx: d.grabPx || 0 }, a = h.aim(c); if (a) return { c, a }; }
    el = el.parentElement && el.parentElement.closest("[data-drop]");
  }
  return null;
}
function dndClear() { $$(".dnd-over").forEach(x => x.classList.remove("dnd-over", "dnd-bad")); $$(".dnd-preview").forEach(x => x.remove()); }
function dndEnd() { const d = DND.drag; DND.drag = null; if (d && d.timer) clearInterval(d.timer); dndClear(); document.body.classList.remove("bd-dragging"); $$(".bd-ghost").forEach(x => x.remove()); $$(".bd-src").forEach(x => x.classList.remove("bd-src")); dndSync(); return d; }
function dndAim(d, x, y) {
  // chỉ đụng DOM khi nơi thả / khung xem trước / nhãn thật sự đổi (không xoá rồi dựng lại ở mỗi lần rê chuột)
  const z = dndZoneAt(d, x, y); d.z = z; let label = `${DND.kinds[d.kind].name(d.id)} – thả vào ô viền đứt`; const over = z ? z.c.el : null, bad = !!(z && z.a.err), pv = z && z.a.preview;
  if (d.over !== over) { if (d.over) d.over.classList.remove("dnd-over", "dnd-bad"); d.over = over; }
  if (over) { if (!over.classList.contains("dnd-over")) over.classList.add("dnd-over"); over.classList.toggle("dnd-bad", bad); label = z.a.err || z.a.label; }
  if (!pv) { if (d.pv) { d.pv.remove(); d.pv = null; d.pvKey = ""; } }
  else { if (!d.pv || d.pv.parentNode !== over) { if (d.pv) d.pv.remove(); d.pv = document.createElement("div"); over.appendChild(d.pv); d.pvKey = ""; }
    const key = pv.left + "|" + pv.width + "|" + pv.text + "|" + bad; if (key !== d.pvKey) { d.pvKey = key; d.pv.className = "dnd-preview bd-preview" + (bad ? " bad" : ""); d.pv.style.left = pv.left + "%"; d.pv.style.width = pv.width + "%"; d.pv.textContent = pv.text; } }
  const g = d.g && d.g.isConnected ? d.g : (d.g = $(".bd-ghost")); if (g) { if (d.gText !== label) { d.gText = label; g.textContent = label; g.classList.toggle("bad", bad); } g.style.transform = `translate3d(${Math.min(x, innerWidth - 340) + 14}px, ${y + 16}px, 0)`; }
  if (typeof DragFx !== "undefined") DragFx.move(x, y);
}
/** Làm việc thả. Lần thả trước còn đang lưu lên máy chủ thì lần này chờ tới lượt (không bỏ qua thao tác của người dùng) */
function dndDo(d, z) {
  if (!z) return; if (z.a.err) return toast(z.a.err, "bad"); if (z.a.noop) return z.a.label && toast(z.a.label);
  DND.chain = (DND.chain || Promise.resolve()).then(() => dndDoNow(d, z)).catch(e => console.error(e)); return DND.chain;
}
async function dndDoNow(d, z) {
  DND.busy = true; try { await DND.kinds[d.kind].drop(z.c, z.a); DND.pick = null; } finally { DND.busy = false; render(); if (typeof moLand === "function" && d.kind !== "tpl" && d.kind !== "preset") moLand(`[data-dnd="${d.kind}:${CSS.escape(d.id)}"]`); }
}
/** Sau mỗi lần vẽ lại: đánh dấu vật đang "cầm", làm sáng các nơi thả được, hiện thanh nhắc ở đáy màn hình */
function dndSync() {
  if (DND.pick && !$(`[data-dnd="${DND.pick.kind}:${CSS.escape(DND.pick.id)}"]`)) DND.pick = null;
  $$(".dnd-can").forEach(x => x.classList.remove("dnd-can")); $$(".dnd-picked").forEach(x => x.classList.remove("dnd-picked"));
  const act = DND.drag && DND.drag.started ? DND.drag : DND.pick;
  if (act) $$("[data-drop]").forEach(x => { if ((x.dataset.accept || "").split(" ").includes(act.kind)) x.classList.add("dnd-can"); });
  if (DND.pick) $$(`[data-dnd="${DND.pick.kind}:${CSS.escape(DND.pick.id)}"]`).forEach(x => x.classList.add("dnd-picked"));
  let bar = $(".dnd-held");
  if (!DND.pick) { if (bar) bar.remove(); return; }
  if (!bar) { bar = document.createElement("div"); bar.className = "dnd-held"; bar.setAttribute("role", "status"); document.body.appendChild(bar); }
  bar.innerHTML = `<span class="min-w-0 truncate">Đang cầm <b>${esc(DND.kinds[DND.pick.kind].name(DND.pick.id))}</b> – bấm vào ô viền đứt để thả</span><button type="button" data-act="dnd-unpick" class="shrink-0 cursor-pointer rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold hover:bg-white/25">Bỏ</button>`;
}
function dndBind() {
  if (DND.bound) return dndSync(); DND.bound = true;
  document.addEventListener("pointerdown", e => {
    if (e.button !== 0 || !e.target.closest || e.pointerType === "touch") return;
    const src = e.target.closest("[data-dnd]"); if (!src || e.target.closest("[data-dnd-no], input, select, textarea")) return;
    const [kind, id] = dndSplit(src.dataset.dnd); if (!DND.kinds[kind]) return;
    DND.drag = { kind, id, x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY, started: false, src, grabPx: e.clientX - src.getBoundingClientRect().left };
  });
  document.addEventListener("pointermove", e => { const d = DND.drag; if (!d) return; d.px = e.clientX; d.py = e.clientY;
    if (!d.started) { if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) < 6) return; d.started = true; document.body.classList.add("bd-dragging"); if (d.src && document.body.contains(d.src)) d.src.classList.add("bd-src");
      const g = document.createElement("div"); g.className = "bd-ghost"; document.body.appendChild(g); dndSync(); if (typeof DragFx !== "undefined") DragFx.start(d.src, d.x, d.y);
      // giữ con trỏ sát mép trên / dưới màn hình → cuộn trang để tới nơi thả ở xa
      d.timer = setInterval(() => { const y = d.py, over = document.elementFromPoint(d.px, y), edge = over && over.closest(".bd-trash") ? "" : y < 80 ? "u" : y > innerHeight - 80 ? "d" : "", now = performance.now();
        if (edge !== d.edge) { d.edge = edge; d.edgeT = now; return; } if (!edge || now - d.edgeT < 350) return;
        window.scrollBy(0, edge === "u" ? -18 : 18); dndAim(d, d.px, d.py); }, 40); }
    e.preventDefault(); dndAim(d, e.clientX, e.clientY); }, { passive: false });
  const up = e => { const d = DND.drag; if (!d) return; if (!d.started) { DND.drag = null; return; }
    dndAim(d, e.clientX, e.clientY); const z = d.z; dndEnd(); DND.just = true; setTimeout(() => { DND.just = false; }, 0);
    if (typeof DragFx !== "undefined") DragFx.end(e.type === "pointerup" && !!z && !z.a.err && !z.a.noop);
    if (e.type === "pointerup" && z) dndDo(d, z); };
  document.addEventListener("pointerup", up); document.addEventListener("pointercancel", up);
  document.addEventListener("click", e => {
    if (DND.just) { e.stopPropagation(); e.preventDefault(); DND.just = false; return; }
    if (!e.target.closest || e.target.closest("[data-dnd-no], [data-act='dnd-unpick']")) return;
    const src = e.target.closest("[data-dnd][data-dnd-pick]"), hold = DND.pick;
    if (hold) {   // đang cầm: bấm nơi thả được → thả; bấm một vật khác cùng chỗ → đổi vật đang cầm
      const z = dndZoneAt(hold, e.clientX, e.clientY);
      if (z && !z.a.err && !z.a.noop) { e.stopPropagation(); e.preventDefault(); return dndDo(hold, z); }
      if (!src && z) { e.stopPropagation(); e.preventDefault(); return toast(z.a.err || z.a.label, z.a.err ? "bad" : ""); }
    }
    if (src) { const [kind, id] = dndSplit(src.dataset.dnd); if (!DND.kinds[kind]) return; e.stopPropagation(); e.preventDefault();
      DND.pick = hold && hold.kind === kind && hold.id === id ? null : { kind, id }; dndSync(); }
  }, true);
  document.addEventListener("keydown", e => { if (e.key !== "Escape") return; if (DND.drag && DND.drag.started) { dndEnd(); if (typeof DragFx !== "undefined") DragFx.end(false); } else if (DND.pick) { DND.pick = null; dndSync(); } });
  dndSync();
}

/** Kho phim đang ở "Toàn bộ rạp": mọi cặp [phim, rạp] cần đổi để phim phát hành (on) / ngừng (off) ở mọi rạp đang hoạt động */
const phAllOn = () => isChainManager() && !!S.view.phAll;
const phTodo = (ids, on) => ids.flatMap(id => CINEMAS.filter(x => x.active !== false && !!filmAt(x.id, id) !== on).map(x => [id, x.id]));
/* ---------- Kho phim: kéo phim giữa "Trong kho" ↔ "Đang chiếu ở rạp", hoặc thả lên một thẻ rạp ---------- */
DND.kinds.film = {
  name: id => film(id).title,
  aim(c) { const f = film(c.id), wc = workCinema();
    if (c.zone === "col" && phAllOn()) { const on = c.zid === "on", n = phTodo([f.id], on).length;
      return n ? { label: on ? `Thả để phát hành ${f.title} cho ${n} rạp còn thiếu` : `Thả để ngừng phát hành ${f.title} ở ${n} rạp` } : { noop: true, label: on ? `${f.title} đã chiếu ở mọi rạp` : `${f.title} không chiếu ở rạp nào` }; }
    if (c.zone === "col") { const on = c.zid === "on"; if (on === !!filmAt(wc.id, f.id)) return { noop: true, label: on ? `${f.title} đang chiếu ở ${wc.name} rồi` : `${f.title} chưa chiếu ở ${wc.name}` };
      return { label: on ? `Thả để phát hành ${f.title} ở ${wc.name}` : `Thả để ngừng phát hành ${f.title} ở ${wc.name}` }; }
    if (c.zone === "cin") { if (c.zid === "*") { const n = CINEMAS.filter(x => x.active !== false && !filmAt(x.id, f.id)).length; return n ? { label: `Thả để phát hành ${f.title} cho ${n} rạp còn thiếu` } : { noop: true, label: `${f.title} đã chiếu ở mọi rạp` }; }
      return filmAt(c.zid, f.id) ? { noop: true, label: `${f.title} đã chiếu ở ${cinema(c.zid).name}` } : { label: `Thả để phát hành ${f.title} cho ${cinema(c.zid).name}` }; }
    return null; },
  async drop(c) { const f = film(c.id), wc = workCinema();
    if (c.zone === "col" && phAllOn()) { const on = c.zid === "on", todo = phTodo([f.id], on);
      if (!on && !confirm(`Ngừng phát hành ${f.title} ở cả ${todo.length} rạp? Suất đã xếp vẫn chiếu.`)) return;
      let n = 0; for (const [id, cid] of todo) if (await bdDistribute(id, cid, on, true)) n++; return toast(`${f.title}: ${on ? "đã phát hành thêm" : "đã ngừng"} ở ${n} rạp`); }
    if (c.zone === "cin" && c.zid === "*") { let n = 0; for (const x of CINEMAS.filter(x => x.active !== false && !filmAt(x.id, f.id))) if (await bdDistribute(f.id, x.id, true, true)) n++; return toast(`${f.title}: đã phát hành cho ${n} rạp`); }
    if (c.zone === "cin") return void await bdDistribute(f.id, c.zid, true);
    if (c.zid === "on") return void await bdDistribute(f.id, wc.id, true);
    const up = S.shows.filter(s => s.filmId === f.id && s.status !== "cancelled" && cinemaOf(s).id === wc.id && new Date(s.start) > new Date()).length;
    if (await bdDistribute(f.id, wc.id, false, true)) toast(`${f.title}: ngừng phát hành ở ${wc.name}${up ? ` · ${up} suất đã xếp vẫn chiếu` : ""}. Kéo lại sang cột Đang chiếu nếu lỡ tay`); },
};

/* ---------- Kho phim: kéo cả nhóm thể loại sang cột kia (phát hành / ngừng cả nhóm ở rạp đang chọn) hoặc thả vào "Tất cả rạp" ---------- */
DND.kinds.fgenre = {
  name: id => { const g = (DND.fg || {})[id]; return g ? `Nhóm ${g.name} (${g.ids.length} phim)` : "Nhóm phim"; },
  aim(c) { const g = (DND.fg || {})[c.id], wc = workCinema(); if (!g || !g.ids.length) return null;
    if (c.zone === "col" && phAllOn()) { if (c.zid === g.from) return { noop: true, label: "" }; const on = c.zid === "on", n = phTodo(g.ids, on).length;
      return n ? { label: `Thả để ${on ? "phát hành" : "ngừng phát hành"} ${g.ids.length} phim ${g.name} ở mọi rạp (${n} lượt phim–rạp)` } : { noop: true, label: `Không có gì để đổi` }; }
    if (c.zone === "col") { if (c.zid === g.from) return { noop: true, label: "" }; const on = c.zid === "on", n = g.ids.filter(id => !!filmAt(wc.id, id) !== on).length;
      return n ? { label: `Thả để ${on ? "phát hành" : "ngừng phát hành"} ${n} phim ${g.name} ở ${wc.name}` } : { noop: true, label: `Cả nhóm ${g.name} ${on ? "đã chiếu" : "chưa chiếu"} ở ${wc.name}` }; }
    if (c.zone === "cin" && c.zid === "*") { const n = g.ids.reduce((a, id) => a + CINEMAS.filter(x => x.active !== false && !filmAt(x.id, id)).length, 0);
      return n ? { label: `Thả để phát hành ${g.ids.length} phim ${g.name} cho mọi rạp (${n} lượt còn thiếu)` } : { noop: true, label: `Nhóm ${g.name} đã chiếu ở mọi rạp` }; }
    return null; },
  async drop(c) { const g = DND.fg[c.id], wc = workCinema(); let n = 0;
    if (c.zone === "cin") { for (const id of g.ids) for (const x of CINEMAS.filter(x => x.active !== false && !filmAt(x.id, id))) if (await bdDistribute(id, x.id, true, true)) n++; return toast(`Nhóm ${g.name}: đã phát hành thêm ${n} lượt phim–rạp`); }
    if (phAllOn()) { const on = c.zid === "on", todo = phTodo(g.ids, on);
      if (!on && !confirm(`Ngừng phát hành ${g.ids.length} phim ${g.name} ở MỌI rạp (${todo.length} lượt)? Suất đã xếp vẫn chiếu.`)) return;
      for (const [id, cid] of todo) if (await bdDistribute(id, cid, on, true)) n++; return toast(`Nhóm ${g.name}: ${on ? "đã phát hành thêm" : "đã ngừng"} ${n} lượt phim–rạp`); }
    const on = c.zid === "on", todo = g.ids.filter(id => !!filmAt(wc.id, id) !== on);
    if (!on && !confirm(`Ngừng phát hành ${todo.length} phim ${g.name} ở ${wc.name}? Suất đã xếp vẫn chiếu; kéo lại sang cột Đang chiếu nếu lỡ tay.`)) return;
    for (const id of todo) if (await bdDistribute(id, wc.id, on, true)) n++;
    toast(`${on ? "Đã phát hành" : "Đã ngừng phát hành"} ${n} phim ${g.name} ở ${wc.name}`); },
};

/* ---------- Cơ sở & phòng: kéo một mẫu phòng thả vào cơ sở → mở trình thiết kế với mẫu đó ---------- */
DND.kinds.preset = {
  name: id => "Mẫu " + ROOM_PRESETS[id].name,
  aim(c) { return c.zone === "cin" ? { label: `Thả để thêm phòng ${ROOM_PRESETS[c.id].name} vào ${cinema(c.zid).name}` } : null; },
  async drop(c) { rdOpen(c.zid, null); rdPreset(c.id); RD.undo = []; go("phong"); toast(`Phòng mới theo mẫu ${ROOM_PRESETS[c.id].name} ở ${cinema(c.zid).name} – xem lại rồi bấm Lưu`); },
};

/* ---------- Tài khoản & quyền: kéo tài khoản thả vào cột vai trò ---------- */
const accOf = u => (S.view.users || []).find(x => x.username === u);
async function accSave(u, role, cinemaId) {
  try { await Remote.rpc("account_update_s", { p_token: Auth.token, p: { username: u.username, name: u.display_name, role, cinema_id: role === "khach" ? null : cinemaId, active: u.active !== false, pass: "" } }); }
  catch (e) { toast(hrNeed(e) ? "Máy chủ chưa chạy migration 017" : Auth.message(e), "bad"); return false; }
  Object.assign(u, { role, cinema_id: role === "khach" ? null : cinemaId }); S.view.users = null; hrInvalidate(true);
  log("admin", `Tài khoản @${u.username}: ${role}${cinemaId && role !== "khach" ? ", rạp " + cinemaId : ""} (kéo thả)`); return true;
}
DND.kinds.acc = {
  name: id => { const u = accOf(id); return u ? u.display_name : "@" + id; },
  aim(c) { const u = accOf(c.id); if (!u || c.zone !== "role") return null;
    if (u.role === c.zid) return { noop: true, label: `${u.display_name} đang là ${Auth.ROLE_TXT[c.zid]} rồi` };
    return { label: `Thả để đổi ${u.display_name} thành ${Auth.ROLE_TXT[c.zid]}` }; },
  async drop(c) { const u = accOf(c.id), fixed = staffCinemaId(), cid = c.zid === "khach" ? null : (u.cinema_id || fixed || workCinema().id);
    if (!confirm(`Đổi quyền @${u.username} (${u.display_name}): ${Auth.ROLE_TXT[u.role]} → ${Auth.ROLE_TXT[c.zid]}?${c.zid === "quanly" ? " Người này sẽ có toàn quyền quản trị." : ""}${u.role === "khach" && cid ? ` Rạp làm việc: ${cinema(cid).name}.` : ""}`)) return;
    const name = u.display_name; if (await accSave(u, c.zid, cid)) toast(`${name} giờ là ${Auth.ROLE_TXT[c.zid]}`); },
};

/* ---------- Nhân sự · Nhân viên: kéo một người thả vào rạp khác = điều chuyển ---------- */
const staffOf = u => (HR.cache.staff || (HR.stale || {}).staff || []).find(x => x.username === u);
DND.kinds.staff = {
  name: id => { const s = staffOf(id); return s ? s.display_name : "@" + id; },
  aim(c) { const s = staffOf(c.id); if (!s || c.zone !== "cin") return null; const to = c.zid ? cinema(c.zid).name : "Toàn chuỗi";
    if ((s.cinema_id || "") === c.zid) return { noop: true, label: `${s.display_name} đang ở ${to} rồi` };
    if (!c.zid && s.role !== "quanly") return { err: "Chỉ quản lý mới không gắn rạp (quản lý chuỗi)" };
    return { label: `Thả để chuyển ${s.display_name} sang ${to}` }; },
  async drop(c) { const s = staffOf(c.id), to = c.zid ? cinema(c.zid).name : "Toàn chuỗi (quản lý mọi rạp)";
    if (!confirm(`Chuyển ${s.display_name} (@${s.username}) sang ${to}? Ca đã phân ở rạp cũ vẫn giữ nguyên.`)) return;
    const name = s.display_name; if (await accSave(s, s.role, c.zid || null)) toast(`Đã chuyển ${name} sang ${to}`); },
};

/* ---------- Nhân sự · Bảng ca: kéo ca mẫu vào dòng nhân viên; kéo ca để đổi giờ / đổi người / đổi ngày; kéo vào thùng rác để xoá ---------- */
const SHIFT_TPL = [["sang", "Ca sáng", "08:00", "13:00", "sunrise"], ["chieu", "Ca chiều", "13:00", "18:00", "sun"], ["toi", "Ca tối", "18:00", "23:00", "moon"]];
const SHIFT_SNAP = 15;   // phút
const dutyOfRole = r => r === "kythuat" ? "kythuat" : r === "phucvu" ? "phucvu" : r === "quanly" ? "quanly" : "quay";
const shiftOf = id => ((HR.cur || {}).shifts || []).find(x => String(x.id) === String(id));
const shiftDraggable = s => !s.check_in && (s.status === "planned" || s.status === "confirmed");
const shiftClash = (u, a, z, exceptId) => ((HR.cur || {}).shifts || []).find(x => x.username === u && x.status !== "cancelled" && String(x.id) !== String(exceptId) && new Date(x.start_at) < z && new Date(x.end_at) > a);
const atTime = (day, hm) => new Date(`${day}T${hm}:00`);
/** Khung giờ [a, z] khi thả vật c vào dòng nhân viên (lane) hoặc ô ngày (cell) */
function shiftSpan(kind, c) {
  const [user, dayCell] = c.zone === "cell" ? c.zid.split("|") : [c.zid, c.el.dataset.day];
  if (kind === "tpl") { const t = SHIFT_TPL.find(x => x[0] === c.id); let a = atTime(dayCell, t[2]), z = atTime(dayCell, t[3]); if (z <= a) z = addDays(z, 1); return { user, a, z }; }
  const s = shiftOf(c.id); if (!s) return null; const dur = new Date(s.end_at) - new Date(s.start_at);
  if (c.zone === "cell") { const a = atTime(dayCell, hhmm(s.start_at)); return { user, a, z: new Date(a.getTime() + dur), s }; }
  const r = c.el.getBoundingClientRect(), h0 = +c.el.dataset.h0, span = +c.el.dataset.span;
  let min = (h0 + (c.x - c.grabPx - r.left) / r.width * span) * 60; min = Math.round(min / SHIFT_SNAP) * SHIFT_SNAP;
  min = Math.max(h0 * 60, Math.min((h0 + span) * 60 - Math.min(dur / 60000, span * 60), min));
  const a = new Date(atTime(dayCell, "00:00").getTime() + min * 60000); return { user, a, z: new Date(a.getTime() + dur), s };
}
function shiftAim(kind, c) {
  if (c.zone === "trash") { if (kind !== "shift") return null; return { label: "Thả để XOÁ ca này" }; }
  if (c.zone !== "lane" && c.zone !== "cell") return null;
  const sp = shiftSpan(kind, c); if (!sp) return null; const p = staffOf(sp.user), who = p ? p.display_name : sp.user, t = `${hhmm(sp.a)}–${hhmm(sp.z)}`;
  const same = sp.s && sp.s.username === sp.user && +new Date(sp.s.start_at) === +sp.a, cl = same ? null : shiftClash(sp.user, sp.a, sp.z, sp.s && sp.s.id);
  const out = { sp, label: `${who} · ${c.zone === "cell" ? ddmm(sp.a) + " · " : ""}${t}` };
  if (c.zone === "lane") { const h0 = +c.el.dataset.h0, span = +c.el.dataset.span, d0 = atTime(c.el.dataset.day, "00:00"), l = ((sp.a - d0) / 3600000 - h0) / span * 100; out.preview = { left: Math.max(0, l), width: Math.min(100 - Math.max(0, l), (sp.z - sp.a) / 3600000 / span * 100), text: cl ? "Trùng ca" : t }; }
  if (same) { out.noop = true; out.label = ""; } else if (cl) out.err = `${who} đã có ca ${hhmm(cl.start_at)}–${hhmm(cl.end_at)} – trùng giờ`;
  return out;
}
/** Mọi danh sách ca đang giữ trong bộ nhớ: [mảng, từ ngày, đến ngày] */
function shiftLists() {
  const out = [], seen = new Set(), add = (arr, k) => { if (Array.isArray(arr) && !seen.has(arr)) { seen.add(arr); const m = /^shifts:([^:]+):([^:]+)$/.exec(k || ""); out.push([arr, m ? m[1] : null, m ? m[2] : null]); } };
  for (const src of [HR.cache, HR.stale || {}]) for (const k of Object.keys(src)) if (k.startsWith("shifts:")) add(src[k], k);
  if (HR.cur && HR.cur.shifts) add(HR.cur.shifts, "");
  return out;
}
/** Áp một thay đổi ca lên mọi danh sách: row = null → xoá; có id trong danh sách → sửa; chưa có mà ngày nằm trong khoảng → thêm */
function shiftPatch(id, row) {
  for (const [arr, from, to] of shiftLists()) { const i = arr.findIndex(x => String(x.id) === String(id));
    if (!row) { if (i >= 0) arr.splice(i, 1); }
    else if (i >= 0) { if (from && (row.day < from || row.day > to)) arr.splice(i, 1); else Object.assign(arr[i], row); }
    else if (from ? row.day >= from && row.day <= to : arr === (HR.cur || {}).shifts) arr.push(Object.assign({ id }, row)); }
}
async function shiftSave(sp, base) {
  const wc = workCinema(), p = { id: base.id || null, cinema_id: wc.id, username: sp.user, start_at: sp.a.toISOString(), end_at: sp.z.toISOString(), kind: kindOf(sp.a.getHours()), duty: base.duty, note: base.note || null };
  let id; try { id = await Remote.rpc("shift_save_s", { p_token: Auth.token, p }); } catch (e) { toast(hrNeed(e) ? "Máy chủ chưa chạy migration 016" : /shift_overlap/.test(e.message || "") ? "Nhân viên đã có ca trùng giờ" : Auth.message(e), "bad"); return false; }
  // sửa ngay trên dữ liệu đang hiện để bảng không nháy; dữ liệu thật tải lại ở nền
  const p2 = staffOf(sp.user), row = { username: sp.user, display_name: p2 ? p2.display_name : sp.user, day: ymd(sp.a), start_at: p.start_at, end_at: p.end_at, kind: p.kind, duty: p.duty, note: p.note, status: "planned", check_in: null };
  shiftPatch(base.id || id, Object.assign({ cinema_id: wc.id }, base.id ? base : {}, row));
  hrInvalidate(true); return true;
}
DND.kinds.tpl = {
  name: id => SHIFT_TPL.find(x => x[0] === id)[1],
  aim: c => shiftAim("tpl", c),
  async drop(c, a) { const p = staffOf(a.sp.user); if (await shiftSave(a.sp, { duty: dutyOfRole(p && p.role) })) toast(`Đã phân ${DND.kinds.tpl.name(c.id).toLowerCase()} ${hhmm(a.sp.a)}–${hhmm(a.sp.z)} cho ${p ? p.display_name : a.sp.user} · ${duty(dutyOfRole(p && p.role))[1]}`); },
};
DND.kinds.shift = {
  name: id => { const s = shiftOf(id); return s ? `${s.display_name} ${hhmm(s.start_at)}–${hhmm(s.end_at)}` : "Ca #" + id; },
  aim: c => shiftAim("shift", c),
  async drop(c, a) { const s = shiftOf(c.id); if (!s) return;
    if (c.zone === "trash") {
      try { await Remote.rpc("shift_delete_s", { p_token: Auth.token, p_id: s.id }); } catch (e) { return toast(Auth.message(e), "bad"); }
      shiftPatch(s.id, null); hrInvalidate(true); return toast("Đã xoá ca"); }
    if (await shiftSave(a.sp, s)) toast(`Đã chuyển ca sang ${s.display_name} · ${ddmm(a.sp.a)} ${hhmm(a.sp.a)}–${hhmm(a.sp.z)} – chờ nhân viên xác nhận lại`); },
};

/* ---------- Nhân sự: kéo đơn nghỉ phép / ca nhân viên tự đăng ký thả vào ô Duyệt hoặc Từ chối ---------- */
const leaveOf = id => Object.keys(HR.cache).concat(Object.keys(HR.stale || {})).filter(k => k.startsWith("leaves:")).map(k => (HR.cache[k] || (HR.stale || {})[k] || []).find(x => String(x.id) === String(id))).find(Boolean);
DND.kinds.leave = {
  name: id => { const l = leaveOf(id); return l ? `Đơn của ${l.display_name}` : "Đơn #" + id; },
  aim(c) { const l = leaveOf(c.id); if (!l || c.zone !== "decide") return null; return { label: `Thả để ${c.zid === "1" ? "DUYỆT" : "TỪ CHỐI"} đơn ${l.kind === "nghi" ? "nghỉ phép" : "tăng ca"} của ${l.display_name}` }; },
  async drop(c) { const ok = c.zid === "1";
    try { await Remote.rpc("leave_decide_s", { p_token: Auth.token, p_id: +c.id, p_status: ok ? "approved" : "rejected" }); } catch (e) { return toast(Auth.message(e), "bad"); }
    const l = leaveOf(c.id); if (l) l.status = ok ? "approved" : "rejected"; hrInvalidate(true); toast(ok ? "Đã duyệt đơn" : "Đã từ chối đơn"); },
};
DND.kinds.sreq = {
  name: id => { const s = shiftOf(id); return s ? `Ca ${hhmm(s.start_at)}–${hhmm(s.end_at)} của ${s.display_name}` : "Ca #" + id; },
  aim(c) { const s = shiftOf(c.id); if (!s || c.zone !== "decide") return null; return { label: `Thả để ${c.zid === "1" ? "DUYỆT" : "TỪ CHỐI"} ca ${hhmm(s.start_at)}–${hhmm(s.end_at)} của ${s.display_name}` }; },
  async drop(c) { const ok = c.zid === "1";
    try { await Remote.rpc("shift_approve_s", { p_token: Auth.token, p_id: +c.id, p_ok: ok }); } catch (e) { return toast(hrNeed(e) ? "Máy chủ chưa chạy migration 018" : Auth.message(e), "bad"); }
    const s = shiftOf(c.id); if (s) shiftPatch(s.id, Object.assign({}, s, { status: ok ? "planned" : "declined" })); hrInvalidate(true); toast(ok ? "Đã duyệt ca" : "Đã từ chối ca"); },
};
