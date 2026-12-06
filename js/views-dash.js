/* Trang Tổng quan của quản lý theo bản "Trung tâm điều hành" + thanh phạm vi dùng chung với Báo cáo
   (Toàn chuỗi · Chọn rạp · thời gian dạng lịch). Mọi con số tính từ dữ liệu thật đang tải (suất, ghế, vé, nhật ký, ca làm). */
"use strict";
const DZ = { site: false, per: false, pk: null, drag: false, bsite: false, bday: false, bview: null };
const DZ_OPEN_H = 15;   // giờ mở cửa mỗi ngày (9h–24h) – mẫu số của công suất phòng
const DZ_TURN = 15;     // phút dọn phòng tối thiểu giữa hai suất cùng phòng
const DZ_UTIL_GOAL = .72;
const dzYmd = d => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
const dzDate = s => { const [y, m, d] = String(s).split("-").map(Number); return new Date(y, m - 1, d); };
const dzSame = (a, b) => a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const dzToday = () => { const t = new Date(); t.setHours(0, 0, 0, 0); return t; };
const dzShort = c => c.name.replace("CineVin ", "");
const dzNf = (v, d = 0) => Number(v || 0).toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d });
const dzMoney = v => v >= 1e9 ? dzNf(v / 1e9, 2) + " tỷ₫" : v >= 1e6 ? dzNf(v / 1e6, v < 1e8 ? 1 : 0) + " tr₫" : dzNf(v) + "₫";
const dzPct = (v, d = 0) => dzNf((v || 0) * 100, d) + "%";
const dzSg = (v, d = 1) => Math.abs(v) < .0005 ? "không đổi" : (v > 0 ? "▲ " : "▼ ") + dzNf(Math.abs(v * 100), d) + "%";
const dzCls = v => v > .0005 ? "up" : v < -.0005 ? "down" : "flat";
const dzOccCls = v => v >= .5 ? "f-ok" : v >= .3 ? "f-warn" : "f-bad";
const dzUtilCls = v => v >= DZ_UTIL_GOAL ? "f-ok" : v >= .6 ? "f-warn" : "f-bad";
const DZ_KIND = [["sang", "Ca sáng", "trước 12h"], ["chieu", "Ca chiều", "12–17h"], ["toi", "Ca tối", "từ 17h"]];
const dzKindOf = h => h < 12 ? "sang" : h < 17 ? "chieu" : "toi";

/* ---------- phạm vi + thời gian (lưu trong S.view, dùng chung Tổng quan & Báo cáo) ---------- */
function dzScope() { if (!isChainManager()) return workCinema().id; const v = S.view.dzScope; return v && v !== "all" && CINEMAS.some(c => c.id === v) ? v : "all"; }
function dzLoadedRange() { let lo = null, hi = null; S.shows.forEach(s => { if (s.status === "cancelled") return; const d = new Date(s.start); d.setHours(0, 0, 0, 0); if (!lo || d < lo) lo = d; if (!hi || d > hi) hi = d; }); return [lo || dzToday(), hi || dzToday()]; }
function dzPer() {
  const p = S.view.dzPer;
  if (p && p.mode === "all") { const [a, b] = dzLoadedRange(); return { mode: "all", a, b }; }
  if (p && p.a && p.b) return { mode: p.mode || "day", a: dzDate(p.a), b: dzDate(p.b) };
  const t = dzToday(); return { mode: "day", a: t, b: new Date(t) };
}
function dzSetPer(mode, a, b) { if (b < a) [a, b] = [b, a]; S.view.dzPer = { mode: mode === "day" && !dzSame(a, b) ? "range" : mode, a: dzYmd(a), b: dzYmd(b) }; DZ.per = false; DZ.pk = null; save(); render(); }
function dzDays(p) { const out = []; for (let x = new Date(p.a); x <= p.b; x.setDate(x.getDate() + 1)) out.push(new Date(x)); return out; }
function dzLabel(p) { const f = d => `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
  return p.mode === "month" ? `Tháng ${p.a.getMonth() + 1}/${p.a.getFullYear()}` : p.mode === "year" ? `Năm ${p.a.getFullYear()}` : p.mode === "all" ? "Cả lịch đã tải" : dzSame(p.a, p.b) ? (dzSame(p.a, dzToday()) ? `Hôm nay · ${f(p.a)}` : f(p.a)) : `${f(p.a)} – ${f(p.b)}`; }

/* ---------- số liệu ---------- */
/** Doanh thu một suất: vé qua hệ thống theo giá đã thu, vé đoàn theo tổng đơn, ghế bán trước khi mở hệ thống theo giá niêm yết của ghế */
function dzShowMoney(s, tkBy, grBy) {
  const ch = {}, add = (k, v) => ch[k] = (ch[k] || 0) + v, known = new Set(); let rev = 0;
  (tkBy.get(s.id) || []).forEach(t => { rev += t.price; add(t.channel || "Khác", t.price); known.add(t.seat); });
  (grBy.get(s.id) || []).forEach(g => { rev += g.total; add("Vé đoàn", g.total); (g.seats || []).forEach(x => known.add(x)); });
  const seats = S.seats[s.id] || {};
  for (const sid in seats) if (seats[sid].st === "sold" && !known.has(sid)) { const p = seatPrice(s, sid); rev += p; add("Bán trước hệ thống", p); }
  return { rev, ch };
}
function dzShifts(day) {
  if (typeof hrGet !== "function" || !Auth.token || !ON()) return { state: "off", list: [] };
  const r = hrGet(`dz-shifts:${day}`, () => Remote.rpc("shifts_list_s", { p_token: Auth.token, p_from: day, p_to: day, p_cinema: null }));
  return r == null ? { state: "loading", list: [] } : { state: "ok", list: r };
}
function dzData(scope = dzScope(), per = dzPer()) {
  const days = dzDays(per), keys = new Set(days.map(d => dayKey(d))), one = scope === "all" ? null : cinema(scope);
  const tkBy = new Map(), grBy = new Map();
  S.tickets.forEach(t => { if (t.status !== "refunded") (tkBy.get(t.showId) || tkBy.set(t.showId, []).get(t.showId)).push(t); });
  S.groups.forEach(g => (grBy.get(g.showId) || grBy.set(g.showId, []).get(g.showId)).push(g));
  const mkRows = ks => S.shows.filter(s => s.status !== "cancelled" && ks.has(showDayKey(s)) && (!one || cinemaOf(s).id === one.id)).map(s => {
    const cap = capacity(s), sold = soldCount(s), m = dzShowMoney(s, tkBy, grBy), st = new Date(s.start), en = new Date(s.end || st.getTime() + film(s.filmId).dur * 60000);
    return { s, cid: cinemaOf(s).id, cap, sold, rev: m.rev, ch: m.ch, min: Math.max(0, (en - st) / 60000) + DZ_TURN, h: st.getHours(), day: showDayKey(s) };
  });
  const rows = mkRows(keys);
  const roomsIn = cid => S.rooms.filter(r => cid ? r.cinemaId === cid : true).length;
  const sum = (list, cid) => { const o = { n: list.length, cap: 0, sold: 0, rev: 0, min: 0, ch: {} };
    list.forEach(x => { o.cap += x.cap; o.sold += x.sold; o.rev += x.rev; o.min += x.min; for (const k in x.ch) o.ch[k] = (o.ch[k] || 0) + x.ch[k]; });
    const rooms = roomsIn(cid), open = rooms * DZ_OPEN_H * 60 * days.length;
    return { ...o, rooms, fill: o.cap ? o.sold / o.cap : 0, util: open ? Math.min(1, o.min / open) : 0, idle: Math.max(0, (open - o.min) / 60), atp: o.sold ? o.rev / o.sold : 0, rps: o.cap ? o.rev / o.cap : 0 }; };
  const cur = sum(rows, one && one.id);
  // kỳ trước cùng độ dài, ngay trước kỳ đang xem (chỉ so khi kỳ trước có suất đã tải)
  const len = days.length, prevKeys = new Set(days.map(d => { const x = new Date(d); x.setDate(x.getDate() - len); return dayKey(x); }));
  const prevRows = mkRows(prevKeys), prev = prevRows.length ? sum(prevRows, one && one.id) : null;
  const byCinema = one ? [] : CINEMAS.map(c => ({ c, ...sum(rows.filter(x => x.cid === c.id), c.id) }));
  // phim
  const fm = new Map(); rows.forEach(x => { const k = x.s.filmId; (fm.get(k) || fm.set(k, []).get(k)).push(x); });
  // gợi ý chỉ khi đã có đủ vé để so (≥ 50 vé trong phạm vi): thêm suất khi lấp đầy ≥ 62% và chiếm ≥ 8% số suất; cắt khi lấp đầy < 1/2 mức chung và ≥ 4 suất
  const totN = rows.length || 1, enough = cur.sold >= 50;
  const films = [...fm.entries()].map(([fid, list]) => { const f = film(fid), o = sum(list, one && one.id), share = list.length / totN;
    const hint = !enough ? "" : o.fill >= .62 && share >= .08 ? "add" : o.fill < Math.max(.05, cur.fill / 2) && list.length >= 4 ? "cut" : ""; return { f, ...o, share, hint }; }).sort((a, b) => b.sold - a.sold || b.n - a.n);
  // nhãn tuổi
  const byRate = {}; rows.forEach(x => { const r = film(x.s.filmId).rating || "P"; byRate[r] = (byRate[r] || 0) + x.sold; });
  const t0 = days[0].getTime(), t1 = days[days.length - 1].getTime() + 864e5;
  const ageChecks = S.logs.filter(l => ["age", "doc", "vneid"].includes(l.type) && +new Date(l.t) >= t0 && +new Date(l.t) < t1).length;
  // lịch: suất chồng giờ / dọn phòng dưới 15 phút trong cùng phòng
  const byRoom = new Map(); rows.forEach(x => (byRoom.get(x.s.roomId) || byRoom.set(x.s.roomId, []).get(x.s.roomId)).push(x));
  let overlap = 0, tight = 0; const conflictBy = {};
  byRoom.forEach(list => { list.sort((a, b) => new Date(a.s.start) - new Date(b.s.start)); for (let i = 1; i < list.length; i++) { const pe = new Date(list[i - 1].s.end).getTime(), ns = new Date(list[i].s.start).getTime();
    if (ns < pe) { overlap++; conflictBy[list[i].cid] = (conflictBy[list[i].cid] || 0) + 1; } else if (ns < pe + DZ_TURN * 60000) tight++; } });
  // chuỗi thời gian doanh thu
  let labels, series, gran;
  if (len === 1) { gran = "theo khung giờ"; labels = []; series = []; for (let h = 9; h <= 23; h += 2) { labels.push(h + "h"); series.push(0); } rows.forEach(x => { const k = Math.max(0, Math.min(7, Math.floor((x.h - 9) / 2))); series[k] += x.rev; }); }
  else if (len <= 45) { gran = "theo ngày"; labels = days.map(d => `${d.getDate()}/${d.getMonth() + 1}`); const idx = new Map(days.map((d, i) => [dayKey(d), i])); series = days.map(() => 0); rows.forEach(x => series[idx.get(x.day)] += x.rev); }
  else { gran = "theo tháng"; const mm = new Map(); days.forEach(d => { const k = d.getFullYear() * 12 + d.getMonth(); if (!mm.has(k)) mm.set(k, 0); }); rows.forEach(x => { const d = new Date(x.s.start), k = d.getFullYear() * 12 + d.getMonth(); mm.set(k, (mm.get(k) || 0) + x.rev); });
    labels = [...mm.keys()].map(k => `T${k % 12 + 1}/${String(Math.floor(k / 12)).slice(2)}`); series = [...mm.values()]; }
  // nhân sự: ngày đang xem (một ngày) hoặc hôm nay
  const staffDay = len === 1 ? days[0] : dzToday(), sh = dzShifts(dzYmd(staffDay)), sKey = dayKey(staffDay);
  const staff = CINEMAS.filter(c => !one || c.id === one.id).map(c => { const act = { sang: new Set(), chieu: new Set(), toi: new Set() };
    S.shows.forEach(s => { if (s.status !== "cancelled" && cinemaOf(s).id === c.id && showDayKey(s) === sKey) act[dzKindOf(new Date(s.start).getHours())].add(s.roomId); });
    const need = {}, have = {}, inn = {}; DZ_KIND.forEach(([k]) => { const a = act[k].size; need[k] = a ? 2 + Math.ceil(a / 2) + Math.ceil(a / 3) : 0; have[k] = 0; inn[k] = 0; });
    sh.list.filter(x => x.cinema_id === c.id).forEach(x => { const k = x.kind && have[x.kind] !== undefined ? x.kind : dzKindOf(new Date(x.start_at).getHours()); have[k]++; if (x.check_in) inn[k]++; });
    const H = Object.values(have).reduce((a, b) => a + b, 0), N = Object.values(need).reduce((a, b) => a + b, 0), I = Object.values(inn).reduce((a, b) => a + b, 0);
    return { c, need, have, inn, H, N, I }; });
  return { per, days, one, rows, cur, prev, byCinema, films, byRate, ageChecks, overlap, tight, conflictBy, labels, series, gran, staff, staffState: sh.state, staffDay };
}
/** Số suất chồng giờ hôm nay (huy hiệu menu Suất chiếu) */
function dzConflictsToday() {
  const k = dayKey(new Date()), wc = isChainManager() ? null : workCinema().id, by = new Map(); let n = 0;
  S.shows.forEach(s => { if (s.status !== "cancelled" && showDayKey(s) === k && (!wc || cinemaOf(s).id === wc)) (by.get(s.roomId) || by.set(s.roomId, []).get(s.roomId)).push(s); });
  by.forEach(list => { list.sort((a, b) => new Date(a.start) - new Date(b.start)); for (let i = 1; i < list.length; i++) if (new Date(list[i].start) < new Date(list[i - 1].end)) n++; });
  return n;
}

/* ---------- thanh phạm vi ---------- */
function dzCtrl() {
  const chain = isChainManager(), sc = dzScope(), p = dzPer(), one = sc === "all" ? null : cinema(sc);
  const scope = chain ? `<div class="dz-scope"><button type="button" class="dz-btn ${!one ? "sel" : ""}" data-dz="scope" data-v="all" aria-pressed="${!one}">${ic("layout-grid")}<span>Toàn chuỗi</span></button>
      <div class="dz-dd ${DZ.site ? "open" : ""}" data-dz-dd><button type="button" class="dz-btn ${one ? "sel" : ""}" data-dz="site" aria-haspopup="dialog" aria-expanded="${DZ.site}">${ic("building-2")}<span class="dz-ell">${one ? esc(dzShort(one)) : "Chọn rạp"}</span>${ic("chevron-down", "size-4 dz-cv")}</button>${DZ.site ? dzSitePop(sc) : ""}</div></div>`
    : `<div class="dz-scope"><span class="dz-btn sel">${ic("building-2")}<span class="dz-ell">${esc(workCinema().name)}</span></span></div>`;
  const per = `<div class="dz-dd ${DZ.per ? "open" : ""}" data-dz-dd><button type="button" class="dz-btn sel" data-dz="per" aria-haspopup="dialog" aria-expanded="${DZ.per}">${ic("calendar")}<span class="dz-ell">${esc(dzLabel(p))}</span>${ic("chevron-down", "size-4 dz-cv")}</button>${DZ.per ? dzPerPop() : ""}</div>`;
  return `<div class="dz-ctrl" data-dz-ctrl>${scope}${per}</div>`;
}
function dzSitePop(sc, act = "pick") {
  const conf = dzConflictsByCinemaToday();
  return `<div class="dz-pop" role="dialog" aria-label="Chọn rạp"><label class="dz-search">${ic("search")}<input id="dz-site-q" placeholder="Tìm rạp theo tên, mã, tỉnh…" autocomplete="off" aria-label="Tìm rạp"></label>
    <div class="dz-list" id="dz-site-list">${act === "bpick" ? `<div class="dz-li ${sc === "*" ? "on" : ""}" data-q="${esc(fold("toan bo tat ca rap chuoi"))}"><button type="button" class="dz-pick" data-dz="ball"><span class="dz-code">${ic("layout-grid", "size-4")}</span><span class="min-w-0"><span class="block truncate font-semibold">Toàn bộ rạp</span><small>${CINEMAS.filter(c => c.active !== false).length} cơ sở · xem chung một chỗ</small></span></button></div>` : ""}${CINEMAS.map(c => `<div class="dz-li ${sc === c.id ? "on" : ""}" data-q="${esc(fold(c.name + " " + c.id + " " + c.city))}"><button type="button" class="dz-pick" data-dz="${act}" data-v="${c.id}"><span class="dz-code">${c.id}</span><span class="min-w-0"><span class="block truncate font-semibold">${esc(dzShort(c))}</span><small>${esc(c.city)} · ${roomsOf(c.id).length} phòng</small></span>${conf[c.id] ? `<span class="dz-nb ml-auto" title="${conf[c.id]} suất chồng giờ hôm nay">${conf[c.id]}</span>` : ""}</button><a class="dz-ib" href="#/coso" data-dz="edit" data-v="${c.id}" title="Sửa ${esc(dzShort(c))} ở Cơ sở & phòng" aria-label="Sửa ${esc(dzShort(c))}">${ic("pencil")}</a></div>`).join("")}<p class="dz-empty" id="dz-site-none" hidden>Không tìm thấy rạp phù hợp.</p></div>
    <div class="dz-pop-foot"><span>${CINEMAS.length} cơ sở · ${cities().length} tỉnh/thành</span><a href="#/coso" data-dz="close">Thêm / sửa rạp</a></div></div>`;
}
function dzConflictsByCinemaToday() { const k = dayKey(new Date()), by = new Map(), out = {};
  S.shows.forEach(s => { if (s.status !== "cancelled" && showDayKey(s) === k) (by.get(s.roomId) || by.set(s.roomId, []).get(s.roomId)).push(s); });
  by.forEach(list => { list.sort((a, b) => new Date(a.start) - new Date(b.start)); for (let i = 1; i < list.length; i++) if (new Date(list[i].start) < new Date(list[i - 1].end)) { const c = cinemaOf(list[i]).id; out[c] = (out[c] || 0) + 1; } });
  return out; }
const DZ_MN = ["Th1", "Th2", "Th3", "Th4", "Th5", "Th6", "Th7", "Th8", "Th9", "Th10", "Th11", "Th12"];
function dzPerPop() {
  const pk = DZ.pk, presets = [["today", "Hôm nay"], ["yest", "Hôm qua"], ["d7", "7 ngày"], ["d30", "30 ngày"], ["mon", "Tháng này"], ["all", "Cả lịch đã tải"]];
  const tabs = [["day", "Ngày"], ["month", "Tháng"], ["year", "Năm"]];
  let body = "";
  if (pk.mode === "month") { const cur = dzPer(); body = `<div class="dz-calnav"><button type="button" class="dz-ib" data-dz="py" data-v="-1" aria-label="Năm trước">${ic("chevron-left")}</button><span>${pk.yr}</span><button type="button" class="dz-ib" data-dz="py" data-v="1" aria-label="Năm sau">${ic("chevron-right")}</button></div><div class="dz-mgrid">${DZ_MN.map((m, i) => `<button type="button" class="dz-mc ${cur.mode === "month" && cur.a.getFullYear() === pk.yr && cur.a.getMonth() === i ? "sel" : ""}" data-dz="mo" data-v="${i}">${m}</button>`).join("")}</div>`; }
  else if (pk.mode === "year") { const cur = dzPer(), base = Math.min(2100, Math.max(1981, pk.yv)); body = `<div class="dz-calnav"><button type="button" class="dz-ib" data-dz="yv" data-v="-12" aria-label="Năm cũ hơn">${ic("chevron-left")}</button><span>${base - 11} – ${base}</span><button type="button" class="dz-ib" data-dz="yv" data-v="12" aria-label="Năm mới hơn" ${base >= 2100 ? "disabled" : ""}>${ic("chevron-right")}</button></div><div class="dz-mgrid">${Array.from({ length: 12 }, (_, k) => base - k).map(y => `<button type="button" class="dz-mc ${cur.mode === "year" && cur.a.getFullYear() === y ? "sel" : ""}" data-dz="yr" data-v="${y}">${y}</button>`).join("")}</div>`; }
  else body = dzCalHtml();
  return `<div class="dz-pop r" role="dialog" aria-label="Chọn thời gian"><div class="dz-pre">${presets.map(([k, n]) => `<button type="button" class="dz-chip" data-dz="pre" data-v="${k}">${n}</button>`).join("")}</div>
    <div class="dz-tabs">${tabs.map(([k, n]) => `<button type="button" data-dz="mode" data-v="${k}" aria-pressed="${pk.mode === k}">${n}</button>`).join("")}</div><div class="grid gap-2">${body}</div></div>`;
}
function dzCalHtml() {
  const pk = DZ.pk, y = pk.view.getFullYear(), mo = pk.view.getMonth(), start = (new Date(y, mo, 1).getDay() + 6) % 7, dim = new Date(y, mo + 1, 0).getDate();
  const has = new Set(S.shows.filter(s => s.status !== "cancelled").map(s => showDayKey(s)));
  let c = `<div class="dz-calnav"><button type="button" class="dz-ib" data-dz="pm" data-v="-1" aria-label="Tháng trước">${ic("chevron-left")}</button><span>Tháng ${mo + 1} / ${y}</span><button type="button" class="dz-ib" data-dz="pm" data-v="1" aria-label="Tháng sau">${ic("chevron-right")}</button></div><div class="dz-cal" data-dz-cal>`;
  c += ["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map(w => `<span class="dz-wd">${w}</span>`).join("") + "<span></span>".repeat(start);
  const lo = pk.a <= pk.b ? pk.a : pk.b, hi = pk.a <= pk.b ? pk.b : pk.a, multi = !dzSame(lo, hi);
  for (let d = 1; d <= dim; d++) { const x = new Date(y, mo, d), sel = dzSame(x, pk.a) || dzSame(x, pk.b), rg = x > lo && x < hi;
    c += `<button type="button" class="dz-d ${has.has(dayKey(x)) ? "has" : ""} ${dzSame(x, dzToday()) ? "td" : ""} ${sel ? "sel" : ""} ${rg ? "rg" : ""}" data-day="${dzYmd(x)}" draggable="false" aria-pressed="${sel}">${d}</button>`; }
  return c + `</div><div class="dz-calfoot"><span id="dz-calfoot">${multi ? `${lo.getDate()}/${lo.getMonth() + 1} → ${hi.getDate()}/${hi.getMonth() + 1} · ${Math.round((hi - lo) / 864e5) + 1} ngày` : "Bấm một ngày · kéo giữ để chọn khoảng · chấm nhỏ = có suất"}</span></div>`;
}
function dzPaintCal() {
  const pk = DZ.pk; if (!pk) return; const lo = pk.a && pk.b ? (pk.a <= pk.b ? pk.a : pk.b) : pk.a, hi = pk.a && pk.b ? (pk.a <= pk.b ? pk.b : pk.a) : pk.a;
  document.querySelectorAll("[data-dz-cal] .dz-d").forEach(el => { const d = dzDate(el.dataset.day), sel = dzSame(d, pk.a) || dzSame(d, pk.b); el.classList.toggle("sel", sel); el.classList.toggle("rg", !!(lo && hi && d > lo && d < hi)); });
  const f = document.getElementById("dz-calfoot"); if (f) f.textContent = lo && hi && !dzSame(lo, hi) ? `${lo.getDate()}/${lo.getMonth() + 1} → ${hi.getDate()}/${hi.getMonth() + 1} · ${Math.round((hi - lo) / 864e5) + 1} ngày` : "Bấm một ngày · kéo giữ để chọn khoảng · chấm nhỏ = có suất";
}
function dzOpenPer() { const p = dzPer(); DZ.per = true; DZ.site = false; DZ.pk = { mode: p.mode === "month" || p.mode === "year" ? p.mode : "day", view: new Date(p.a.getFullYear(), p.a.getMonth(), 1), yr: p.a.getFullYear(), yv: p.a.getFullYear(), a: new Date(p.a), b: new Date(p.b) }; render(); }
function dzPreset(k) { const T = dzToday(), d = n => { const x = new Date(T); x.setDate(x.getDate() + n); return x; };
  if (k === "today") dzSetPer("day", T, T); else if (k === "yest") dzSetPer("day", d(-1), d(-1)); else if (k === "d7") dzSetPer("range", d(-6), T); else if (k === "d30") dzSetPer("range", d(-29), T);
  else if (k === "mon") dzSetPer("month", new Date(T.getFullYear(), T.getMonth(), 1), new Date(T.getFullYear(), T.getMonth() + 1, 0));
  else if (k === "all") { S.view.dzPer = { mode: "all" }; DZ.per = false; DZ.pk = null; save(); render(); } }
const dzClose = () => { if (!DZ.site && !DZ.per && !DZ.bsite && !DZ.bday && !DZ.pday) return false; DZ.pday = false; DZ.pview = null; DZ.site = false; DZ.per = false; DZ.pk = null; DZ.bsite = false; DZ.bday = false; render(); return true; };

/* thanh rạp + ngày của trang Suất chiếu: cùng kiểu với Báo cáo, nhưng bảng kéo thả chỉ xem MỘT rạp, MỘT ngày */
const DZ_WD = ["CN", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];
/** Nút chọn rạp (một rạp) dùng ở Suất chiếu và Kho phim */
/** "Toàn bộ rạp" ở Suất chiếu (bdAll) và Kho phim (phAll) – nhớ riêng từng trang */
const dzAllKey = () => CUR_ROUTE === "phim" ? "phAll" : "bdAll";
const dzIsAll = () => isChainManager() && !!S.view[dzAllKey()];
function dzSiteBtn() { const chain = isChainManager(), wc = workCinema(), all = dzIsAll();
  return chain ? `<div class="dz-dd ${DZ.bsite ? "open" : ""}" data-dz-dd><button type="button" class="dz-btn sel" data-dz="bsite" aria-haspopup="dialog" aria-expanded="${!!DZ.bsite}" title="Đổi rạp">${ic(all ? "layout-grid" : "building-2")}<span class="dz-ell">${all ? `Toàn bộ rạp` : esc(dzShort(wc))}</span>${ic("chevron-down", "size-4 dz-cv")}</button>${DZ.bsite ? dzSitePop(all ? "*" : wc.id, "bpick") : ""}</div>`
    : `<span class="dz-btn sel">${ic("building-2")}<span class="dz-ell">${esc(wc.name)}</span></span>`;
}
function dzBoardCtrl() {
  const chain = isChainManager(), wc = workCinema(), d = dzDate(dzYmd(new Date(bdDay()))), T = dzToday(), tm = new Date(T); tm.setDate(tm.getDate() + 1);
  const lab = dzDayLabel(d);
  const site = dzSiteBtn();
  const day = `<div class="dz-dd ${DZ.bday ? "open" : ""}" data-dz-dd><button type="button" class="dz-btn sel" data-dz="bday" aria-haspopup="dialog" aria-expanded="${!!DZ.bday}">${ic("calendar")}<span class="dz-ell">${esc(lab)}</span>${ic("chevron-down", "size-4 dz-cv")}</button>${DZ.bday ? dzBoardDayPop(d) : ""}</div>`;
  return `<div class="dz-ctrl dz-flat" data-dz-ctrl data-bd-ctrl><div class="dz-scope">${site}</div>${day}</div>`;
}
/** Nhãn ngày trên nút: "Hôm nay · 7/12/2026", "Ngày mai · …", "Thứ 5 · …" */
function dzDayLabel(d) { const T = dzToday(), tm = new Date(T); tm.setDate(tm.getDate() + 1); return `${dzSame(d, T) ? "Hôm nay" : dzSame(d, tm) ? "Ngày mai" : DZ_WD[d.getDay()]} · ${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`; }
/** Lịch chọn MỘT ngày (dùng ở Suất chiếu và Bán tại quầy). o = { act, nav, vk (khoá tháng đang xem trong DZ), has: Set(dayKey), onlyHas, foot, aria } */
function dzDayPop(cur, o) {
  const T = dzToday(), v = DZ[o.vk] || (DZ[o.vk] = new Date(cur.getFullYear(), cur.getMonth(), 1)), y = v.getFullYear(), mo = v.getMonth(), start = (new Date(y, mo, 1).getDay() + 6) % 7, dim = new Date(y, mo + 1, 0).getDate();
  const tm = new Date(T); tm.setDate(tm.getDate() + 1); const ok = x => x >= T && (!o.onlyHas || o.has.has(dayKey(x)));
  const chips = [[T, "Hôm nay"], [tm, "Ngày mai"]].filter(([x]) => ok(x)).map(([x, l]) => `<button type="button" class="dz-chip" data-dz="${o.act}" data-v="${dzYmd(x)}">${l}</button>`).join("");
  let c = `${chips ? `<div class="dz-pre">${chips}</div>` : ""}
    <div class="dz-calnav"><button type="button" class="dz-ib" data-dz="${o.nav}" data-v="-1" aria-label="Tháng trước" ${y * 12 + mo <= T.getFullYear() * 12 + T.getMonth() ? "disabled" : ""}>${ic("chevron-left")}</button><span>Tháng ${mo + 1} / ${y}</span><button type="button" class="dz-ib" data-dz="${o.nav}" data-v="1" aria-label="Tháng sau">${ic("chevron-right")}</button></div><div class="dz-cal">`;
  c += ["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map(w => `<span class="dz-wd">${w}</span>`).join("") + "<span></span>".repeat(start);
  for (let k = 1; k <= dim; k++) { const x = new Date(y, mo, k), sel = dzSame(x, cur);
    c += `<button type="button" class="dz-d ${o.has.has(dayKey(x)) ? "has" : ""} ${dzSame(x, T) ? "td" : ""} ${sel ? "sel" : ""}" data-dz="${o.act}" data-v="${dzYmd(x)}" aria-pressed="${sel}" ${ok(x) ? "" : "disabled"}>${k}</button>`; }
  return `<div class="dz-pop r" role="dialog" aria-label="${o.aria}">${c}</div><div class="dz-calfoot"><span>${o.foot}</span></div></div>`;
}
function dzBoardDayPop(cur) {
  const has = new Set(S.shows.filter(s => s.status !== "cancelled" && (bdIsAll() || cinemaOf(s).id === workCinema().id)).map(s => showDayKey(s)));
  return dzDayPop(cur, { act: "bdd", nav: "bpm", vk: "bview", has, onlyHas: false, aria: "Chọn ngày xếp lịch", foot: "Chấm nhỏ = có suất · ngày đã qua không xếp được" });
}
/** Ô chọn ngày của Bán tại quầy: chỉ chọn được ngày còn suất sắp chiếu ở rạp này */
function dzPosDayBtn(curDay, days) {
  if (!curDay) return ""; const d = dzDate(dzYmd(new Date(curDay)));
  return `<div class="dz-dd ${DZ.pday ? "open" : ""}" data-dz-dd><button type="button" class="dz-btn sel" data-dz="pday" aria-haspopup="dialog" aria-expanded="${!!DZ.pday}" title="Chọn ngày bán vé">${ic("calendar")}<span class="dz-ell">${esc(dzDayLabel(d))}</span>${ic("chevron-down", "size-4 dz-cv")}</button>${DZ.pday ? dzDayPop(d, { act: "pdd", nav: "ppm", vk: "pview", has: new Set(days), onlyHas: true, aria: "Chọn ngày bán vé", foot: `Chỉ chọn được ngày còn suất · ${days.length} ngày` }) : ""}</div>`;
}

/* sự kiện riêng của thanh phạm vi + menu nhóm (không đi qua bảng hành động của app.js) */
document.addEventListener("click", e => {
  const el = e.target.closest("[data-dz]");
  if (!el) { if ((DZ.site || DZ.per || DZ.bsite || DZ.bday || DZ.pday) && !e.target.closest("[data-dz-dd]")) dzClose(); return; }
  const a = el.dataset.dz, v = el.dataset.v;
  if (a === "grp") { const g = el.dataset.g, open = el.getAttribute("aria-expanded") === "true"; S.view.navOpen = { g: open ? "" : g, r: CUR_ROUTE }; save();
    document.querySelectorAll("[data-dz=grp]").forEach(b => { const on = !open && b.dataset.g === g; b.setAttribute("aria-expanded", on); const s = document.getElementById(b.getAttribute("aria-controls")); if (s) s.hidden = !on; const dot = b.querySelector("[data-dz-mark]"); if (dot) dot.hidden = on; });
    return; }
  if (a === "scope") { e.preventDefault(); S.view.dzScope = v; DZ.site = false; save(); render(); return; }
  if (a === "site") { e.preventDefault(); DZ.site = !DZ.site; DZ.per = false; render(); if (DZ.site) { const q = document.getElementById("dz-site-q"); q && q.focus(); } return; }
  if (a === "pick") { S.view.dzScope = v; DZ.site = false; save(); render(); return; }
  if (a === "edit") { if (isChainManager()) setWorkCinema(v); DZ.site = false; return; }
  if (a === "close") { DZ.site = false; DZ.per = false; return; }
  if (a === "per") { e.preventDefault(); if (DZ.per) dzClose(); else dzOpenPer(); return; }
  if (a === "pre") return dzPreset(v);
  if (a === "mode") { DZ.pk.mode = v; render(); return; }
  if (a === "pm") { DZ.pk.view = new Date(DZ.pk.view.getFullYear(), DZ.pk.view.getMonth() + +v, 1); render(); return; }
  if (a === "py") { DZ.pk.yr += +v; render(); return; }
  if (a === "yv") { DZ.pk.yv = Math.max(1981, Math.min(2100, DZ.pk.yv + +v)); render(); return; }
  if (a === "mo") { const y = DZ.pk.yr, i = +v; return dzSetPer("month", new Date(y, i, 1), new Date(y, i + 1, 0)); }
  if (a === "yr") { const y = +v; return dzSetPer("year", new Date(y, 0, 1), new Date(y, 11, 31)); }
  if (a === "bsite") { e.preventDefault(); DZ.bsite = !DZ.bsite; DZ.bday = false; render(); if (DZ.bsite) { const q = document.getElementById("dz-site-q"); q && q.focus(); } return; }
  if (a === "ball") { DZ.bsite = false; S.view[dzAllKey()] = true; BD.plan = null; BD.undo = null; save(); render(); return; }
  if (a === "bpick") { DZ.bsite = false; S.view[dzAllKey()] = false; save(); if (v !== workCinema().id) { BD.plan = null; BD.undo = null; SEL["work-cinema"](null, v); } else render(); return; }
  if (a === "pday") { e.preventDefault(); DZ.pday = !DZ.pday; DZ.pview = null; render(); return; }
  if (a === "ppm") { DZ.pview = new Date(DZ.pview.getFullYear(), DZ.pview.getMonth() + +v, 1); render(); return; }
  if (a === "pdd") { DZ.pday = false; DZ.pview = null; S.view.posDay = dayKey(dzDate(v)); save(); render(); return; }
  if (a === "bday") { e.preventDefault(); DZ.bday = !DZ.bday; DZ.bsite = false; DZ.bview = null; render(); return; }
  if (a === "bpm") { DZ.bview = new Date(DZ.bview.getFullYear(), DZ.bview.getMonth() + +v, 1); render(); return; }
  if (a === "bdd") { if (BD.planBusy) return; const k = dayKey(dzDate(v)); DZ.bday = false; DZ.bview = null; S.view.bdDay = k; if (S.view.ns) S.view.ns.day = k; BD.undo = null; BD.plan = null; save(); render(); return; }
  if (a === "site-back") { S.view.dzScope = "all"; save(); render(); return; }
  if (a === "film-all") { S.view.dzFilmAll = !S.view.dzFilmAll; save(); render(); return; }
});
// lịch: bấm một ngày, hoặc kéo giữ để chọn khoảng
document.addEventListener("pointerdown", e => { const d = e.target.closest("[data-dz-cal] .dz-d"); if (!d || !DZ.pk) return; e.preventDefault(); DZ.drag = true; DZ.pk.a = dzDate(d.dataset.day); DZ.pk.b = new Date(DZ.pk.a); dzPaintCal(); });
document.addEventListener("pointerover", e => { if (!DZ.drag) return; const d = e.target.closest("[data-dz-cal] .dz-d"); if (!d) return; DZ.pk.b = dzDate(d.dataset.day); dzPaintCal(); });
document.addEventListener("pointerup", () => { if (!DZ.drag) return; DZ.drag = false; const { a, b } = DZ.pk; if (a && b) dzSetPer(dzSame(a, b) ? "day" : "range", new Date(a), new Date(b)); });
document.addEventListener("input", e => { if (e.target.id !== "dz-site-q") return; const q = fold(e.target.value.trim()); let n = 0;
  document.querySelectorAll("#dz-site-list .dz-li").forEach(li => { const ok = !q || li.dataset.q.includes(q); li.hidden = !ok; if (ok) n++; }); const none = document.getElementById("dz-site-none"); if (none) none.hidden = n > 0; });
document.addEventListener("keydown", e => { if (e.key === "Escape" && (DZ.site || DZ.per || DZ.bsite || DZ.bday || DZ.pday)) { const sel = DZ.site ? "[data-dz=site]" : DZ.per ? "[data-dz=per]" : DZ.bsite ? "[data-dz=bsite]" : DZ.pday ? "[data-dz=pday]" : "[data-dz=bday]"; dzClose(); const b = document.querySelector(sel); b && b.focus(); }
  if (e.key === "Enter" && e.target.id === "dz-site-q") { const first = document.querySelector("#dz-site-list .dz-li:not([hidden]) .dz-pick"); if (first) first.click(); } });

/* ---------- trang Tổng quan ---------- */
const dzBlockHead = (icon, ac, acb, title, sub, right = "", id = "") => `<div class="dz-bh"><span class="dz-bi" style="--ac:${ac};--acb:${acb}">${ic(icon, "size-[19px]")}</span><div class="min-w-0"><h2 ${id ? `id="${id}"` : ""}>${title}</h2>${sub ? `<p>${sub}</p>` : ""}</div>${right ? `<div class="r">${right}</div>` : ""}</div>`;
function dzLine(labels, series) {
  const n = series.length, max = Math.max(...series, 0) || 1, W = 1000, H = 250, padX = 10, padT = 16, padB = 8;
  const xs = i => n <= 1 ? W / 2 : padX + i * (W - 2 * padX) / (n - 1), ys = v => padT + (1 - v / max) * (H - padT - padB);
  const pts = series.map((v, i) => xs(i).toFixed(1) + " " + ys(v).toFixed(1)), mi = series.indexOf(Math.max(...series));
  const grid = [.25, .5, .75].map(g => `<line x1="0" y1="${(padT + (H - padT - padB) * g).toFixed(1)}" x2="${W}" y2="${(padT + (H - padT - padB) * g).toFixed(1)}" stroke="var(--border)" stroke-width="1" vector-effect="non-scaling-stroke"/>`).join("");
  const dot = (i, pk) => `<i title="${labels[i]}: ${dzMoney(series[i])}" style="position:absolute;left:${(xs(i) / W * 100).toFixed(2)}%;top:${(ys(series[i]) / H * 100).toFixed(2)}%;width:${pk ? 10 : 7}px;height:${pk ? 10 : 7}px;margin:${pk ? -5 : -3.5}px 0 0 ${pk ? -5 : -3.5}px;border-radius:50%;background:${pk ? "var(--dz-gold)" : "var(--surface)"};border:2px solid ${pk ? "var(--dz-gold)" : "var(--primary)"}"></i>`;
  const step = n > 12 ? Math.ceil(n / 8) : 1;
  return `<div class="dz-chart"><div style="position:absolute;inset:0 0 22px 0"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;overflow:visible" aria-hidden="true"><defs><linearGradient id="dzG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--primary)" stop-opacity=".3"/><stop offset="1" stop-color="var(--primary)" stop-opacity=".03"/></linearGradient></defs>${grid}
    ${n > 1 ? `<path d="M${xs(0).toFixed(1)} ${H} L${pts.join(" L")} L${xs(n - 1).toFixed(1)} ${H} Z" fill="url(#dzG)"/><path d="M${pts.join(" L")}" fill="none" stroke="var(--primary)" stroke-width="2.6" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/>` : ""}</svg>${n <= 14 ? series.map((v, i) => dot(i, i === mi && v > 0)).join("") : series[mi] > 0 ? dot(mi, true) : ""}</div>
    <div style="position:absolute;left:0;right:0;bottom:0;height:18px">${labels.map((l, i) => i % step === 0 || i === n - 1 ? `<span style="position:absolute;left:${(xs(i) / W * 100).toFixed(2)}%;transform:translateX(-50%);font-size:11px;color:var(--muted);white-space:nowrap">${l}</span>` : "").join("")}</div></div>`;
}
const DZ_CH_CO = { "Online": "var(--primary)", "Ứng dụng": "#ff5a63", "Quầy": "var(--dz-blue)", "Tại quầy": "var(--dz-blue)", "Kiosk": "var(--dz-gold)", "Vé đoàn": "#8b5cf6", "Bán trước hệ thống": "#9a9aa5", "Kiểm thử": "#c4c4cc" };
const dzChCol = (k, i) => DZ_CH_CO[k] || ["var(--primary)", "var(--dz-blue)", "var(--dz-gold)", "#8b5cf6", "#16a34a"][i % 5];
function dzPoster(f, cls = "") { const h = [...f.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 360, ab = f.title.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase();
  return `<span class="dz-poster ${cls}" style="--h:${h}">${esc(ab)}${f.img ? `<img src="${esc(f.img)}" alt="" loading="lazy" onerror="this.remove()">` : ""}</span>`; }
function dzFilmTag(f, end) { const r = releaseOf(f); if (!r) return ""; const d = Math.floor((end - new Date(r)) / 864e5); if (d < 0) return `<span class="dz-pz">Sắp chiếu</span>`; if (d < 7) return `<span class="dz-pz new">Phát hành mới</span>`; return `<span class="dz-pz">Tuần ${Math.floor(d / 7) + 1}</span>`; }

function vTongQuan() {
  const D = dzData(), one = D.one, cur = D.cur, p = D.per, prev = D.prev;
  const dRev = prev && prev.rev ? cur.rev / prev.rev - 1 : null, dOcc = prev && prev.cap ? cur.fill - prev.fill : null, cmp = "so với kỳ trước";
  const K = [
    ["banknote", "var(--primary)", "var(--dz-brand-bg)", "Doanh thu vé", dzMoney(cur.rev), dRev == null ? "" : `<span class="${dzCls(dRev)}">${dzSg(dRev)}</span><span>${cmp}</span>`, [["var(--primary)", cur.rev ? 1 : 0]], `${dzNf(cur.sold)} vé · DT/ghế ${dzMoney(cur.rps)}`],
    ["ticket", "var(--dz-blue)", "var(--dz-blue-bg)", "Vé bán ra", dzNf(cur.sold), "", [[`var(--${cur.fill >= .5 ? "success" : cur.fill >= .3 ? "warning" : "danger"})`, cur.fill]], `${dzNf(cur.n)} suất · ${dzNf(cur.cap)} ghế mở bán`],
    ["armchair", "var(--dz-gold)", "var(--warning-bg)", "Lấp đầy ghế", dzPct(cur.fill, 1), dOcc == null ? "" : `<span class="${dzCls(dOcc)}">${dzSg(dOcc, 1).replace("%", " đ%")}</span><span>${cmp}</span>`, [[`var(--${cur.fill >= .5 ? "success" : cur.fill >= .3 ? "warning" : "danger"})`, cur.fill]], `${dzNf(cur.sold)} / ${dzNf(cur.cap)} ghế`],
    ["monitor-play", "var(--warning)", "var(--warning-bg)", "Công suất phòng", dzPct(cur.util), "", [[`var(--${cur.util >= DZ_UTIL_GOAL ? "success" : cur.util >= .6 ? "warning" : "danger"})`, cur.util]], `${dzNf(cur.idle)} giờ phòng trống · ${cur.rooms} phòng`],
    ["wallet", "var(--success)", "var(--success-bg)", "Giá vé trung bình", dzMoney(cur.atp), "", [["var(--success)", Math.min(1, cur.atp / 150000)]], `trên ${dzNf(cur.sold)} vé đã bán`],
  ];
  const kpis = `<div class="dz-kpis">${K.map(([i, ac, acb, l, v, s, sp, c]) => `<div class="dz-kpi" style="--ac:${ac};--acb:${acb}"><div class="dz-kpi-l"><span class="dz-kpi-ic">${ic(i, "size-[17px]")}</span>${l}</div><div class="dz-kpi-v">${v}</div>${s ? `<div class="dz-kpi-s">${s}</div>` : ""}<div class="dz-kpi-s">${c}</div><div class="dz-spark">${sp.map(([col, f]) => `<i style="background:${col};width:${(Math.max(0, Math.min(1, f)) * 100).toFixed(1)}%"></i>`).join("")}</div></div>`).join("")}</div>`;
  // doanh thu theo thời gian + kênh
  const mi = D.series.indexOf(Math.max(...D.series, 0));
  const rev = `<section class="dz-card" aria-labelledby="dz-rev">${dzBlockHead("chart-spline", "var(--primary)", "var(--dz-brand-bg)", "Doanh thu vé", `${one ? esc(dzShort(one)) : `${CINEMAS.length} cơ sở`} · ${D.gran}`, D.series[mi] > 0 ? `<span class="dz-chipx">Cao nhất · ${D.labels[mi]} · ${dzMoney(D.series[mi])}</span>` : "", "dz-rev")}
    ${!cur.n ? `<p class="dz-empty">Không có suất chiếu trong khoảng thời gian này.</p>` : cur.rev ? dzLine(D.labels, D.series) : `<div class="dz-chart grid place-items-center"><p class="dz-empty">Chưa có doanh thu trong khoảng này · ${dzNf(cur.n)} suất đang mở bán ${dzNf(cur.cap)} ghế.</p></div>`}<div class="dz-lgs"><span><i class="dz-sq" style="background:var(--primary)"></i>Doanh thu vé theo giờ chiếu của suất</span></div></section>`;
  const chs = Object.entries(cur.ch).sort((a, b) => b[1] - a[1]); let acc = 0;
  const conic = chs.length && cur.rev ? chs.map(([k, v], i) => { const s = acc; acc += v / cur.rev; return `${dzChCol(k, i)} ${(s * 360).toFixed(1)}deg ${(acc * 360).toFixed(1)}deg`; }).join(",") : "var(--secondary) 0deg 360deg";
  const sideList = one ? `<p class="dz-h3">Phim doanh thu cao</p>${D.films.slice(0, 4).map(f => `<div class="dz-mixr"><i style="background:var(--primary)"></i><span class="nm">${esc(f.f.title)}</span><b>${dzMoney(f.rev)}</b><small>${dzNf(f.sold)} vé</small></div>`).join("") || `<p class="text-sm text-muted">Chưa có vé.</p>`}`
    : `<p class="dz-h3">Doanh thu theo rạp</p>${[...D.byCinema].sort((a, b) => b.rev - a.rev).slice(0, 5).map(x => `<div class="dz-mixr"><i style="background:var(--primary)"></i><span class="nm">${esc(dzShort(x.c))}</span><b>${dzMoney(x.rev)}</b><small>${dzPct(cur.rev ? x.rev / cur.rev : 0)}</small></div>`).join("")}`;
  const mix = `<section class="dz-card" aria-labelledby="dz-mix">${dzBlockHead("chart-pie", "var(--dz-blue)", "var(--dz-blue-bg)", "Doanh thu theo kênh", "Kênh bán vé & phân bổ theo rạp/phim", "", "dz-mix")}
    <div class="dz-mixw"><div class="dz-donut" style="background:conic-gradient(${conic})"><div><b>${dzMoney(cur.rev).replace("₫", "")}</b><span>DT vé</span></div></div><div class="dz-mixl">${chs.map(([k, v], i) => `<div class="dz-mixr"><i style="background:${dzChCol(k, i)}"></i><span class="nm" title="${esc(k)}">${esc(k)}</span><b>${dzMoney(v)}</b><small>${dzPct(cur.rev ? v / cur.rev : 0)}</small></div>`).join("") || `<p class="text-sm text-muted">Chưa có doanh thu.</p>`}</div></div>
    <div class="mt-3.5 border-t border-border pt-3"><div class="dz-mixl">${sideList}</div></div></section>`;
  // hiệu suất cơ sở
  const shLoaded = D.staffState === "ok", staffOf = cid => D.staff.find(x => x.c.id === cid);
  const caCell = cid => { const s = staffOf(cid); if (!shLoaded || !s) return `<span class="dz-st na" title="${D.staffState === "loading" ? "Đang tải ca làm…" : "Cần kết nối máy chủ để xem ca làm"}">—</span>`; return s.N ? `<span class="dz-st ${s.H >= s.N ? "ok" : "bad"}" title="${s.H} người có ca / ${s.N} định mức">${s.H}/${s.N}</span>` : `<span class="dz-st na">không suất</span>`; };
  const top = [...D.byCinema].sort((a, b) => b.rev - a.rev)[0];
  const row = (x, foot) => `<tr>${foot ? `<th>Toàn chuỗi</th>` : `<th><button type="button" class="dz-site" data-dz="pick" data-v="${x.c.id}" title="Xem riêng ${esc(dzShort(x.c))}"><span class="dz-code">${x.c.id}</span><span>${esc(dzShort(x.c))}<small>${esc(x.c.city)}</small></span>${top && top.rev > 0 && x.c.id === top.c.id ? ic("crown", "size-4 dz-crown") : ""}</button></th>`}
    <td>${dzNf(x.n)}</td><td><span class="dz-hb"><i class="${dzOccCls(x.fill)}" style="width:${(x.fill * 100).toFixed(1)}%"></i></span><b>${dzPct(x.fill)}</b></td><td>${dzMoney(x.rps)}</td><td>${dzNf(x.sold)}</td><td>${dzPct(x.util)}</td><td>${foot ? (shLoaded ? (() => { const H = D.staff.reduce((a, s) => a + s.H, 0), N = D.staff.reduce((a, s) => a + s.N, 0); return `<span class="dz-st ${H >= N ? "ok" : "bad"}">${H}/${N}</span>`; })() : "—") : caCell(x.c.id)}</td><td><b>${dzMoney(x.rev)}</b></td></tr>`;
  const sites = one ? `<section class="dz-card" aria-labelledby="dz-site">${dzBlockHead("building-2", "var(--foreground)", "var(--dz-soft)", `Hiệu suất · ${esc(dzShort(one))}`, `${esc(one.city)} · ${roomsOf(one.id).length} phòng`, "", "dz-site")}${dzSiteDetail(D)}</section>`
    : `<section class="dz-card" aria-labelledby="dz-site">${dzBlockHead("building-2", "var(--foreground)", "var(--dz-soft)", "Hiệu suất cơ sở", `So trên cùng khoảng thời gian · bấm tên rạp để xem riêng · cột Ca: ca làm ${dzSame(D.staffDay, dzToday()) ? "hôm nay" : dzLabel({ mode: "day", a: D.staffDay, b: D.staffDay })}`, "", "dz-site")}
      <div class="dz-tbox"><table class="dz-tbl"><thead><tr><th>Cơ sở</th><th>Suất</th><th>Lấp đầy</th><th>DT/ghế</th><th>Vé</th><th>Công suất</th><th>Ca</th><th>Doanh thu</th></tr></thead><tbody>${[...D.byCinema].sort((a, b) => b.rev - a.rev || b.sold - a.sold).map(x => row(x)).join("")}</tbody><tfoot>${row({ ...cur }, true)}</tfoot></table></div></section>`;
  // phim
  const end = p.b.getTime() + 864e5, showAll = S.view.dzFilmAll, flist = showAll ? D.films : D.films.slice(0, 7);
  const films = `<section class="dz-card" aria-labelledby="dz-film">${dzBlockHead("clapperboard", "var(--primary)", "var(--dz-brand-bg)", "Phát hành & phim", "Chia suất, sức hút và gợi ý thêm / cắt suất", `<span class="dz-chipx">${D.films.length} phim</span>`, "dz-film")}
    ${D.films.length ? `<ol class="dz-films">${flist.map(f => `<li class="dz-film">${dzPoster(f.f)}<div class="dz-fm min-w-0"><b title="${esc(f.f.title)}">${esc(f.f.title)}</b><div class="dz-mt">${rate(f.f.rating)}${dzFilmTag(f.f, end)}<span>${dzNf(f.n)} suất · ${dzPct(f.fill)} lấp đầy</span>${f.hint === "add" ? `<span class="dz-pz add">Nên thêm suất</span>` : f.hint === "cut" ? `<span class="dz-pz cut">Nên cắt suất</span>` : ""}</div><div class="dz-fbar"><i class="${dzOccCls(f.fill)}" style="width:${(f.fill * 100).toFixed(1)}%"></i></div></div><div class="dz-fn"><b>${dzNf(f.sold)} vé</b><span>${dzMoney(f.rev)}</span></div></li>`).join("")}</ol>
      ${D.films.length > 7 ? `<button type="button" class="${B.ghost} mt-1 min-h-9 w-full" data-dz="film-all">${showAll ? "Thu gọn" : `Xem tất cả ${D.films.length} phim`}</button>` : ""}` : `<p class="dz-empty">Chưa có phim nào có suất trong khoảng này.</p>`}</section>`;
  // phân loại tuổi
  const order = ["P", "K", "T13", "T16", "T18"], tot = Object.values(D.byRate).reduce((a, b) => a + b, 0), restr = (D.byRate.T16 || 0) + (D.byRate.T18 || 0);
  const age = `<section class="dz-card" aria-labelledby="dz-age">${dzBlockHead("shield-check", "var(--warning)", "var(--warning-bg)", "Phân loại độ tuổi", "Vé theo nhãn phân loại & kiểm tuổi", "", "dz-age")}
    <div class="mb-3 flex flex-wrap gap-3.5"><div class="min-w-[120px] flex-1"><div class="text-xs text-muted">Vé phim ≥T16</div><div class="dz-big">${dzNf(restr)}</div><div class="text-xs text-muted">${dzPct(tot ? restr / tot : 0)} tổng vé · cần kiểm tuổi</div></div><div class="min-w-[120px] flex-1"><div class="text-xs text-muted">Lượt kiểm tra tuổi</div><div class="dz-big" style="color:var(--success)">${dzNf(D.ageChecks)}</div><div class="text-xs text-muted">ghi trong nhật ký hệ thống</div></div></div>
    <p class="dz-h3">Vé theo nhãn phân loại</p><div class="dz-meter">${order.filter(r => D.byRate[r]).map(r => `<div class="dz-mrow"><div class="t"><span>${rate(r)}</span><b>${dzPct(D.byRate[r] / tot)} · ${dzNf(D.byRate[r])} vé</b></div><div class="dz-track"><i class="${r === "T18" ? "f-bad" : r === "T16" ? "f-warn" : "f-ok"}" style="width:${(D.byRate[r] / tot * 100).toFixed(1)}%"></i></div></div>`).join("") || `<p class="text-sm text-muted">Chưa có vé bán.</p>`}</div>
    <p class="dz-note">Phim nhãn T16/T18 phải kiểm tra tuổi tại cửa soát; nhật ký kiểm tuổi là bằng chứng khi thanh tra (xuất CSV ở trang Báo cáo).</p></section>`;
  // lịch & công suất
  const addN = D.films.filter(f => f.hint === "add").length, cutN = D.films.filter(f => f.hint === "cut").length;
  const sch = `<section class="dz-card" aria-labelledby="dz-sch">${dzBlockHead("calendar-clock", "var(--dz-blue)", "var(--dz-blue-bg)", "Lịch & công suất phòng", "Tận dụng phòng chiếu", "", "dz-sch")}
    <div class="dz-meter"><div class="dz-mrow"><div class="t"><span>Công suất phòng trung bình</span><b>${dzPct(cur.util)}</b></div><div class="dz-track"><i class="${dzUtilCls(cur.util)}" style="width:${(cur.util * 100).toFixed(1)}%"></i><span class="need" style="left:${DZ_UTIL_GOAL * 100}%"></span></div><div class="text-xs text-muted">Mốc mục tiêu ${dzPct(DZ_UTIL_GOAL)} · vạch đậm · tính trên ${DZ_OPEN_H} giờ mở cửa/ngày, gồm ${DZ_TURN}′ dọn phòng mỗi suất</div></div></div>
    <div class="dz-rows mt-3"><div class="dz-row"><span class="dz-ri info">${ic("clock")}</span><span class="dz-rt"><b>${dzNf(cur.idle)} giờ phòng trống</b><span>${dzNf(cur.rooms)} phòng × ${D.days.length} ngày × ${DZ_OPEN_H} giờ</span></span><span class="dz-rv">${dzNf(cur.n)} suất</span></div>
      <a href="#/suat" class="dz-row"><span class="dz-ri ${D.overlap ? "bad" : "ok"}">${ic("calendar-x")}</span><span class="dz-rt"><b>${D.overlap} suất chồng giờ</b><span>cùng phòng, suất sau bắt đầu trước khi suất trước kết thúc</span></span><span class="dz-rv">${D.tight} dọn &lt; ${DZ_TURN}′</span></a>
      <a href="#/suat" class="dz-row"><span class="dz-ri ${addN ? "ok" : "info"}">${ic("arrow-right")}</span><span class="dz-rt"><b>Gợi ý xếp lịch</b><span>${D.cur.sold >= 50 ? `${addN} phim nên thêm suất · ${cutN} phim nên cắt` : "Cần ít nhất 50 vé trong phạm vi để gợi ý thêm / cắt suất"}</span></span><span class="dz-rv" style="color:var(--dz-blue)">Mở Suất chiếu</span></a></div></section>`;
  // nhân sự theo ca
  const sd = D.staffDay, sdTxt = dzSame(sd, dzToday()) ? "hôm nay" : `${sd.getDate()}/${sd.getMonth() + 1}`;
  const sum3 = k => D.staff.reduce((a, s) => a + s[k], 0), sumK = (o, k) => D.staff.reduce((a, s) => a + s[o][k], 0), H = sum3("H"), N = sum3("N"), I = sum3("I");
  const lab = `<section class="dz-card" aria-labelledby="dz-lab">${dzBlockHead("users", "var(--success)", "var(--success-bg)", "Nhân sự theo ca", `Có ca vs định mức · ${sdTxt}`, "", "dz-lab")}
    ${D.staffState === "off" ? `<p class="dz-empty">Cần kết nối máy chủ để xem ca làm.</p>` : D.staffState === "loading" ? `<div class="grid gap-2">${skelRows(3, "h-9")}</div>` : `
    <div class="mb-2.5 flex items-baseline gap-2"><span class="dz-big" style="color:${H >= N ? "var(--success)" : "var(--danger)"}">${H}</span><span class="text-muted">/ ${N} định mức · ${I} đã vào ca</span>${N ? (H < N ? `<span class="dz-chipx bad ml-auto">thiếu ${N - H}</span>` : `<span class="dz-chipx ok ml-auto">đủ người</span>`) : ""}</div>
    <div class="dz-meter">${DZ_KIND.map(([k, n, t]) => { const h = sumK("have", k), nd = sumK("need", k); return `<div class="dz-mrow"><div class="t"><span>${n} · ${t}</span><b style="color:${!nd ? "var(--muted)" : h >= nd ? "var(--success)" : "var(--danger)"}">${nd ? `${h}/${nd}` : `${h} · không suất`}</b></div><div class="dz-track"><i class="${h >= nd ? "f-ok" : "f-bad"}" style="width:${nd ? Math.min(100, h / nd * 100) : 0}%"></i></div></div>`; }).join("")}</div>`}
    <p class="dz-note">Định mức mỗi ca/rạp = 1 trưởng ca + 1 quầy vé + 1 soát vé mỗi 2 phòng có suất + 1 phục vụ mỗi 3 phòng có suất. Dưới định mức là cảnh báo đỏ. <a href="#/nhansu" class="font-medium text-foreground underline underline-offset-2">Mở Nhân sự</a></p></section>`;
  const body = `<div class="dz-wrap">${dzCtrl()}${kpis}<div class="dz-g2">${rev}${mix}</div>${sites}<div class="dz-g2">${films}${age}</div><div class="dz-g2 eq">${sch}${lab}</div>
    <p class="dz-foot">Doanh thu = vé bán qua hệ thống theo giá đã thu + ghế bán trước khi mở hệ thống theo giá niêm yết của ghế. Công suất phòng tính trên ${DZ_OPEN_H} giờ mở cửa mỗi ngày.</p></div>`;
  const now = new Date(), sub = `${one ? `${esc(dzShort(one))} · ${esc(one.city)}` : `Toàn chuỗi · ${CINEMAS.length} cơ sở · ${cities().length} tỉnh/thành`} · ${esc(dzLabel(p))} · cập nhật ${hhmm(now)}`;
  return staffShell("tongquan", "Tổng quan", sub, `<button type="button" class="${B.outline} min-h-9 px-3" data-act="reset" title="Đặt lại dữ liệu demo">${ic("rotate-ccw")}<span class="hidden 2xl:inline">Đặt lại dữ liệu demo</span></button>`, body);
}
function dzSiteDetail(D) {
  const x = D.cur, one = D.one, prev = D.prev, dRev = prev && prev.rev ? x.rev / prev.rev - 1 : null, s = D.staff[0], shOk = D.staffState === "ok";
  const t = (l, v, sub) => `<div class="dz-tile"><span>${l}</span><b>${v}</b>${sub ? `<small>${sub}</small>` : ""}</div>`;
  const tiles = [t("Doanh thu", dzMoney(x.rev), dRev == null ? "chưa có số kỳ trước" : `<span class="${dzCls(dRev)}">${dzSg(dRev)}</span> so kỳ trước`), t("Vé bán", dzNf(x.sold), `${dzPct(x.fill)} lấp đầy · ${dzNf(x.cap)} ghế mở`), t("Suất chiếu", dzNf(x.n), `${x.rooms} phòng chiếu`),
    t("Giá vé TB", dzMoney(x.atp), `DT/ghế ${dzMoney(x.rps)}`), t("Công suất phòng", dzPct(x.util), `${dzNf(x.idle)} giờ phòng trống`), t("Suất chồng giờ", dzNf(D.overlap), D.tight ? `${D.tight} suất dọn phòng < ${DZ_TURN}′` : "lịch hợp lệ"),
    t("Nhân sự ca", shOk && s ? `${s.H}/${s.N}` : "—", shOk && s ? (s.N && s.H < s.N ? `thiếu ${s.N - s.H} người` : `${s.I} đã vào ca`) : "cần kết nối máy chủ"), t("Kiểm tra tuổi", dzNf(D.ageChecks), "lượt ghi trong nhật ký")].join("");
  const chs = Object.entries(x.ch).sort((a, b) => b[1] - a[1]);
  return `<div class="dz-sdtop"><button type="button" class="dz-back" data-dz="site-back">${ic("arrow-left")}Toàn chuỗi</button><span class="flex items-center gap-2 text-sm font-semibold"><span class="dz-code">${one.id}</span>${esc(one.name)} · ${esc(one.city)}</span></div><div class="dz-tiles">${tiles}</div>
    <div class="dz-two"><div><p class="dz-h3">Kênh bán vé</p><div class="dz-mixl">${chs.map(([k, v], i) => `<div class="dz-mixr"><i style="background:${dzChCol(k, i)}"></i><span class="nm">${esc(k)}</span><b>${dzPct(x.rev ? v / x.rev : 0)}</b><small>${dzMoney(v)}</small></div>`).join("") || `<p class="text-sm text-muted">Chưa có doanh thu.</p>`}</div></div>
    <div><p class="dz-h3">Phim nổi bật tại rạp</p><div class="grid gap-2.5">${D.films.slice(0, 4).map(f => `<div class="flex items-center gap-2.5">${dzPoster(f.f)}<div class="min-w-0 flex-1"><b class="block truncate text-[13px] font-semibold">${esc(f.f.title)}</b><span class="text-xs text-muted">${dzNf(f.n)} suất · ${dzPct(f.fill)} lấp đầy · ${dzNf(f.sold)} vé</span></div><b class="text-[12.5px] tabular-nums">${dzMoney(f.rev)}</b></div>`).join("") || `<p class="text-sm text-muted">Chưa có phim.</p>`}</div></div></div>`;
}
