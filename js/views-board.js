/* Bảng điều khiển kéo thả của quản lý (trang Tổng quan) – đủ đơn giản để ai cũng làm được:
   ① bấm một rạp → ② kéo phim từ khay thả vào phòng, đúng giờ muốn chiếu (thả vào thẻ rạp = phát hành phim cho rạp đó)
   → ③ kéo suất sang trái / phải để đổi giờ, sang phòng khác để đổi phòng, vào thùng rác để huỷ (tự hoàn tiền vé).
   Cũng có thể bấm phim để "cầm" rồi bấm vào phòng đúng giờ (tiện trên màn cảm ứng).
   Bố cục KHÔNG cuộn ngang trên máy tính: thẻ rạp và ngày tự xuống dòng, lưới giờ co vừa bề rộng (suất là ô poster),
   khay phim là lưới poster dính bên trái; "Phóng to" mới cuộn ngang để chỉnh từng 5 phút. Điện thoại: lưới giờ cuộn ngang.
   Mọi thao tác vẫn đi qua các hàm máy chủ cũ (add_show_s, update_show_s, cancel_show_s, set_film_cinema_s). */
"use strict";
const BD = { drag: null, pick: null, undo: null, busy: false, bound: false, justDragged: false, ext: { l: 0, r: 0 }, extKey: "", plan: null, planBusy: null, planSeed: 0, draft: null };   // draft: suất đang gõ ở trang Suất chiếu
const BD_SNAP = 5;   // phút
/** 14 ngày tới; ngày xa hơn được chọn ở ô Ngày của trang Suất chiếu thì thêm một ô ở cuối để vẫn xem / xếp được ngày đó */
const bdDays = () => { const a = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i); return dayKey(d); }), x = S.view.bdDay; if (x && !a.includes(x) && new Date(x) > new Date(a[13])) a.push(x); return a; };
const bdDay = () => bdDays().includes(S.view.bdDay) ? S.view.bdDay : dayKey(new Date());
const bdShows = (cid, day) => S.shows.filter(s => s.status !== "cancelled" && showDayKey(s) === day && (cid === "*" || cinemaOf(s).id === cid));   // "*" = toàn bộ rạp
/** Quản lý chuỗi chọn "Toàn bộ rạp" ở Suất chiếu: lưới hiện phòng của mọi rạp, chia theo rạp */
const bdIsAll = () => isChainManager() && !!S.view.bdAll;
/** Lưới co vừa màn hình (không cuộn ngang) khi màn đủ rộng và người dùng không bấm Phóng to */
const bdFit = () => S.view.bdZoom !== "wide" && window.innerWidth >= 1024;
/** Trục giờ của ngày: mặc định 8:00 → 1:00 sáng hôm sau; tự nới theo suất sớm / muộn hơn và khi kéo sát mép trái / phải (BD.ext) */
function bdAxis(cid, day) {
  const key = cid + "|" + day; if (BD.extKey !== key) { BD.extKey = key; BD.ext = { l: 0, r: 0 }; }
  const d0 = new Date(day), hrs = x => (new Date(x) - d0) / 3600000, ss = bdShows(cid, day), pl = bdPlanOf(cid, day).concat(BD.draft ? [BD.draft] : []);
  const h0 = Math.max(0, Math.min(8 - BD.ext.l, ...ss.map(s => Math.floor(hrs(s.start))), ...pl.map(x => Math.floor(hrs(x.s0))))), h1 = Math.min(30, Math.max(25 + BD.ext.r, ...ss.map(s => Math.ceil(hrs(endOf(s)))), ...pl.map(x => Math.ceil(hrs(x.e0)))));
  return { h0, span: h1 - h0, d0, hrs };
}
/** Các suất đang được đề xuất (tự xếp thông minh) cho đúng rạp + ngày đang xem; đổi rạp / ngày thì coi như không có */
const bdPlanOf = (cid, day) => BD.plan && BD.plan.cid === cid && BD.plan.day === day ? BD.plan.items : [];
/** Lý do KHÔNG đặt được suất vào phòng lúc s0–e0 ("" = được). except = suất đang kéo (đổi giờ / phòng) */
function bdCheck(roomId, s0, e0, except) {
  const r = room(roomId); if (!r) return "Không thấy phòng";
  if (r.active === false) return "Phòng đang tạm ngưng";
  if (s0 < new Date()) return "Giờ này đã qua";
  if (except && room(except.roomId) && room(except.roomId).cinemaId !== r.cinemaId) return "Không chuyển suất sang rạp khác – thả trong phòng của cùng rạp";
  if (except && except.roomId !== roomId && S.tickets.some(t => t.showId === except.id && t.status !== "refunded")) return "Suất đã bán vé – chỉ đổi giờ, không đổi phòng";
  const c = S.shows.find(x => x.id !== (except && except.id) && x.status !== "cancelled" && x.roomId === roomId && new Date(x.start) < e0 && endOf(x) > s0);
  return c ? `Trùng suất ${hhmm(c.start)} ${film(c.filmId).title}` : "";
}

/** Nhóm phim theo thể loại: "Hài, Hoạt Hình" → có mặt ở nhóm Hài và nhóm Hoạt Hình; nhóm đông phim đứng trước */
function bdGenres(films) {
  const m = new Map(), cap = s => s.split(/\s+/).map(w => w ? w[0].toUpperCase() + w.slice(1) : w).join(" ");
  films.forEach(f => { const gs = String(f.genre || "").split(",").map(x => x.trim()).filter(Boolean); (gs.length ? gs : ["Khác"]).forEach(g => { const k = fold(g); if (!m.has(k)) m.set(k, { key: k, name: cap(g), films: [] }); const x = m.get(k); if (!x.films.includes(f)) x.films.push(f); }); });
  return [...m.values()].sort((a, b) => b.films.length - a.films.length || a.name.localeCompare(b.name, "vi"));
}
/** Xếp cả nhóm phim nối nhau trong một phòng từ giờ s0: gặp suất đang có thì nhảy qua sau suất đó, hết trục giờ thì dừng */
function bdGenreChain(roomId, s0, ids, endMs) {
  const r = room(roomId); if (!r) return { items: [], err: "Không thấy phòng" }; if (r.active === false) return { items: [], err: "Phòng đang tạm ngưng" };
  if (s0 < new Date()) return { items: [], err: "Giờ này đã qua" };
  const step = BD_SNAP * 60000, up = ms => Math.ceil(ms / step) * step, items = []; let t = +s0;
  for (const id of ids) { const f = film(id); if (!f) continue; const need = (f.dur + 15) * 60000;
    for (let g = 0; g < 60 && t + need <= endMs; g++) { const c = S.shows.find(x => x.status !== "cancelled" && x.roomId === roomId && +new Date(x.start) < t + need && +endOf(x) > t); if (!c) break; t = up(+endOf(c)); }
    if (t + need > endMs) break; items.push({ filmId: id, s0: new Date(t), e0: new Date(t + need) }); t = up(t + need); }
  return { items, err: items.length ? "" : "Không còn chỗ trống từ giờ này" };
}

/** Ô tìm + một nút lọc (icon) mở khung có 2 dropdown Thể loại / Độ tuổi. Dùng chung cho khay phim ở Suất chiếu (ns "bd") và Kho phim (ns "ph").
    Trạng thái: S.view[ns+"Gf"], S.view[ns+"Rf"]; khung đang mở: BD.ff === ns. Trả về phim đã lọc + HTML hàng tìm kiếm. */
function ffUI(ns, base, searchHtml, o = {}) {
  const cls = o.cls == null ? "mb-1.5" : o.cls, inlineNote = o.note !== false;
  const gf = S.view[ns + "Gf"] || "", rf = S.view[ns + "Rf"] || "", okG = f => !gf || String(f.genre || "").split(",").some(g => fold(g.trim()) === gf), okR = f => !rf || f.rating === rf;
  const films = base.filter(f => okG(f) && okR(f)), open = BD.ff === ns;
  const gList = bdGenres(base.filter(okR)), nF = (gf ? 1 : 0) + (rf ? 1 : 0), gName = gf ? ((gList.find(g => g.key === gf) || {}).name || gf) : "";
  const pop = !open ? "" : `<div role="dialog" aria-label="Lọc phim" class="ov-dialog absolute ${o.right ? "left-0 sm:left-auto sm:right-0" : "left-0"} top-full z-40 mt-1 grid w-[260px] max-w-[92vw] gap-3 rounded-xl border border-border bg-surface-overlay p-3 shadow-popover">
      ${field("Thể loại", selectBox(ns + "-gf", [["", "Mọi thể loại"], ...gList.map(g => [g.key, `${g.name} (${g.films.length})`]), ...(gf && !gList.some(g => g.key === gf) ? [[gf, `${gf} (0)`]] : [])], gf, { act: "ff-g", search: gList.length > 8, extra: `data-ns="${ns}"` }))}
      ${field("Độ tuổi", selectBox(ns + "-rf", [["", "Mọi độ tuổi"], ...[["P", "mọi tuổi"], ["K", "cần người lớn đi cùng"], ["T13", "từ 13 tuổi"], ["T16", "từ 16 tuổi"], ["T18", "từ 18 tuổi"]].map(([r, l]) => [r, `${r} · ${l} (${base.filter(f => okG(f) && f.rating === r).length})`])], rf, { act: "ff-r", search: false, extra: `data-ns="${ns}"` }))}
      <div class="flex items-center justify-between gap-2 border-t border-border pt-2"><button type="button" data-act="ff-clear" data-ns="${ns}" class="${B.ghost} min-h-8 px-2 text-xs" ${nF ? "" : "disabled"}>Bỏ lọc</button><button type="button" data-act="ff" data-ns="${ns}" class="${B.outline} min-h-8 px-3 text-xs">Xem ${films.length} phim</button></div></div>`;
  const note = nF ? `<p class="flex min-w-0 items-center gap-1 text-[11px] text-muted"><span class="min-w-0 truncate">Đang lọc: <b class="text-foreground">${esc([gName, rf].filter(Boolean).join(" · "))}</b> · ${films.length} phim</span><button type="button" data-act="ff-clear" data-ns="${ns}" class="ml-auto shrink-0 cursor-pointer font-medium hover:text-foreground">Bỏ lọc</button></p>` : "";
  const row = `<div class="relative ${cls}" data-ffwrap="${ns}"><div class="flex gap-1">${searchHtml}<button type="button" data-act="ff" data-ns="${ns}" data-ff-btn aria-haspopup="dialog" aria-expanded="${open}" title="Lọc theo thể loại, độ tuổi" aria-label="Lọc phim${nF ? ` (đang lọc ${nF})` : ""}" class="relative grid size-10 shrink-0 cursor-pointer place-items-center rounded-xl border ${nF || open ? "border-foreground" : "border-border-strong"} bg-surface hover:bg-item-hover">${ic("list-filter", "size-4")}${nF ? `<span class="absolute -right-1.5 -top-1.5 grid size-4 place-items-center rounded-full bg-foreground text-[10px] font-bold text-surface">${nF}</span>` : ""}</button></div>${pop}
      ${inlineNote && note ? `<div class="mt-1">${note}</div>` : ""}</div>`;
  return { films, gf, rf, row, note, n: nF };
}

/* ---------- vẽ ---------- */
function bdBoardHtml() {
  const chain = isChainManager(), wc = workCinema(), day = bdDay(), now = new Date(), today = dayKey(now), fit = bdFit();
  const ALL = bdIsAll(), cid = ALL ? "*" : wc.id, liveCins = CINEMAS.filter(c => c.active !== false);
  const { h0, span, hrs } = bdAxis(cid, day), pct = t => Math.max(0, Math.min(100, (hrs(t) - h0) / span * 100));
  const rooms = ALL ? liveCins.flatMap(c => roomsOf(c.id)) : roomsOf(wc.id), ss = bdShows(cid, day), st = dayStats(day, ALL ? "" : wc.id);
  const step = (n, t) => `<span class="flex items-center gap-1.5"><span class="grid size-5 shrink-0 place-items-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">${n}</span>${t}</span>`;
  const guide = `<div class="mb-3 flex flex-wrap gap-x-5 gap-y-1.5 rounded-xl bg-background px-3 py-2 text-xs sm:text-sm">${step(1, "Bấm chọn rạp")}${step(2, "<span><b>Kéo phim</b> thả vào phòng, đúng giờ</span>")}${step(3, "<span><b>Kéo suất</b>: trái / phải đổi giờ · phòng khác đổi phòng · thùng rác huỷ</span>")}<button type="button" data-act="dnd-demo" class="ml-auto inline-flex min-h-7 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs font-medium text-primary hover:bg-primary-light" title="Bàn tay làm mẫu một lần kéo thả">${ic("play", "size-3.5")}Xem làm mẫu</button></div>`;
  // ① thẻ rạp: tự xuống dòng (không cuộn ngang); cũng là nơi thả phim để phát hành
  const cinemas = chain ? CINEMAS : [wc];
  const cinemaCard = c => { const s = dayStats(day, c.id), on = c.id === wc.id;
    return `<button type="button" data-act="work-cinema-set" data-v="${c.id}" data-bd-cinema="${c.id}" aria-pressed="${on}" title="${esc(c.name)} · ${esc(c.city)} · ${roomsOf(c.id).length} phòng · hạng ${c.tier} · ${vnd(s.rev)} – bấm để chọn rạp, thả phim vào đây để phát hành" class="bd-cinema flex min-w-0 cursor-pointer flex-col gap-1 rounded-xl border px-2.5 py-2 text-left transition ${on ? "border-primary bg-primary-light ring-2 ring-primary/40" : "border-border bg-surface hover:border-border-strong"} ${c.active === false ? "opacity-60" : ""}">
      <span class="flex items-center gap-2"><span class="grid size-7 shrink-0 place-items-center rounded-md bg-secondary font-mono text-[11px]">${c.id}</span><span class="min-w-0"><span class="block truncate text-sm font-semibold leading-tight">${esc(c.name.replace("CineVin ", ""))}</span><span class="block truncate text-[11px] leading-tight text-muted">${esc(c.city)}${c.active === false ? " · tạm ngưng" : ""}</span></span></span>
      <span class="flex items-center gap-2 text-[11px] tabular-nums text-muted"><b class="text-foreground">${s.ss.length} suất</b><span class="block h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-secondary"><span class="block h-full rounded-full bg-chart-fill" style="width:${s.fill}%"></span></span><span>${s.fill}%</span></span></button>`; };
  const multi = cities().filter(ct => { const cs = cinemasIn(ct); return cs.length > 1 && new Set(cs.map(c => c.district)).size < cs.length; });
  const cinemasRow = `<div class="mb-1 grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(150px,1fr))]" data-bd-cinemas>${cinemas.map(cinemaCard).join("")}</div>
    <p class="mb-3 text-[11px] text-muted">${chain ? `${CINEMAS.length} rạp · ${cities().length} tỉnh/thành${multi.length ? ` · nhiều cơ sở cùng thành phố: ${esc(multi.join(", "))}` : ""} · ` : ""}thả phim vào thẻ rạp = phát hành phim cho rạp đó</p>`;
  // ngày: 14 ô nhỏ, tự xuống dòng
  const dayRow = `<div class="mb-3 flex flex-wrap gap-1.5" data-bd-days>${bdDays().map((d, i) => { const x = new Date(d), on = d === day, we = x.getDay() === 0 || x.getDay() === 6;
    return `<button type="button" data-act="bd-day" data-v="${esc(d)}" aria-pressed="${on}" title="${dayLabel(d)}" class="grid h-11 w-[52px] cursor-pointer place-items-center rounded-xl border text-center leading-none ${on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-surface hover:bg-item-hover"}"><span><span class="block text-[10px] ${on ? "" : we ? "text-primary" : "text-muted"}">${i === 0 ? "Hôm nay" : ["CN", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"][x.getDay()]}</span><span class="mt-0.5 block text-sm font-semibold tabular-nums">${ddmm(x)}</span></span></button>`; }).join("")}</div>`;
  // ② khay phim: lưới poster (máy tính: 2 cột dính bên trái, cuộn dọc; màn nhỏ: 4–6 cột phía trên, "Xem thêm")
  const q = (S.view.bdQ || "").trim().toLowerCase(), all = S.films.filter(f => f.active !== false);
  const playing = new Set(S.shows.filter(s => s.status !== "cancelled" && (ALL || cinemaOf(s).id === wc.id) && endOf(s) > now).map(s => s.filmId)); if (BD.pick) playing.add(BD.pick);
  const flt = q ? "all" : S.view.bdFilter === "all" || !playing.size ? "all" : "playing";
  const base = all.filter(f => q ? [f.title, f.genre, f.rating].join(" ").toLowerCase().includes(q) : flt === "all" || playing.has(f.id)).sort((a, b) => (playing.has(b.id) ? 1 : 0) - (playing.has(a.id) ? 1 : 0));
  const FF = ffUI("bd", base, searchBox("bd-q", "Tìm phim…", S.view.bdQ, "min-w-0 flex-1")), gf = FF.gf, films = FF.films, searchRow = FF.row;
  const tile = (f, k) => { const here = ALL || filmAt(wc.id, f.id), on = BD.pick === f.id;
    return `<button type="button" data-act="bd-pick" data-id="${f.id}" data-bd-film="${f.id}" aria-pressed="${on}" title="${esc(f.title)} · ${f.rating} · ${f.dur} phút – kéo thả vào một phòng (hoặc bấm để cầm rồi bấm vào phòng)${here ? "" : " · chưa phát hành ở rạp này: thả vào phòng sẽ tự phát hành"}" class="bd-film ${k >= 7 && !S.view.bdMore ? "hidden lg:block" : "block"} min-w-0 rounded-lg border p-1 text-left ${on ? "border-primary bg-primary-light ring-2 ring-primary/60" : "border-transparent hover:border-border-strong hover:bg-item-hover"} ${here ? "" : "opacity-55"}">
      <span class="relative block aspect-[2/3] overflow-hidden rounded-md bg-secondary">${f.img ? `<img src="${f.img}" alt="" loading="lazy" draggable="false" class="pointer-events-none size-full object-cover">` : `<span class="grid size-full place-items-center text-muted">${ic("film", "size-5")}</span>`}<span class="absolute left-0 top-0 origin-top-left scale-75">${rate(f.rating)}</span>${on ? `<span class="absolute inset-x-0 bottom-0 bg-primary px-1 py-0.5 text-center text-[10px] font-semibold text-primary-foreground">Đang cầm</span>` : here ? "" : `<span class="absolute inset-x-0 bottom-0 bg-black/70 px-1 py-0.5 text-center text-[10px] text-white">Chưa phát hành</span>`}</span>
      <span class="mt-0.5 line-clamp-2 min-h-[2.4em] text-[10px] font-medium leading-tight">${esc(f.title)}</span></button>`; };
  const addTile = `<button type="button" data-act="bd-film-new" title="${chain ? "Thêm một phim mới vào kho – lưu xong phim được cầm sẵn để đặt vào phòng" : "Xem tất cả phim trong kho để phát hành thêm cho rạp này"}" class="bd-add group block min-w-0 cursor-pointer rounded-lg border border-transparent p-1 text-left"><span class="grid aspect-[2/3] place-items-center rounded-md border-2 border-dashed border-foreground/25 text-muted transition-colors group-hover:border-primary group-hover:bg-primary-light group-hover:text-primary">${ic("plus", "size-6")}</span><span class="mt-0.5 block min-h-[2.4em] text-[10px] font-medium leading-tight text-muted group-hover:text-primary">Thêm phim</span></button>`;
  const fbtn = (v, l) => `<button type="button" data-act="bd-filter" data-v="${v}" aria-pressed="${flt === v}" class="h-7 flex-1 cursor-pointer whitespace-nowrap rounded-lg px-1.5 text-[11px] ${flt === v ? "bg-foreground font-medium text-surface" : "text-muted hover:bg-item-hover"}">${l}</button>`;
  // chia theo thể loại (một phim nhiều thể loại thì có mặt ở mỗi nhóm); đang tìm thì hiện danh sách phẳng như cũ
  const groups = bdGenres(films); BD.genres = Object.fromEntries(groups.map(g => [g.key, { name: g.name, ids: g.films.map(f => f.id) }])); const gOpen = S.view.bdGen || (S.view.bdGen = groups[0] ? { [groups[0].key]: 1 } : {});   // lần đầu / vừa đổi bộ lọc: mở nhóm đông nhất
  const gHead = g => { const on = !!gOpen[g.key];
    return `<button type="button" data-act="bd-gen" data-v="${esc(g.key)}" data-bd-genre="${esc(g.key)}" aria-expanded="${on}" title="Bấm để ${on ? "thu gọn" : "mở"} · kéo cả nhóm thả vào một phòng = xếp liền ${g.films.length} phim ${esc(g.name)} nối nhau" class="bd-genre flex w-full cursor-grab items-center gap-1.5 rounded-lg border border-border bg-surface px-2 py-1.5 text-left text-[13px] font-medium hover:border-border-strong hover:bg-item-hover">${ic("grip-vertical", "size-3.5 shrink-0 text-muted")}<span class="min-w-0 flex-1 truncate">${esc(g.name)}</span><span class="rounded-full bg-secondary px-1.5 text-[11px] tabular-nums text-muted">${g.films.length}</span>${ic("chevron-right", `size-4 shrink-0 text-muted transition-transform ${on ? "rotate-90" : ""}`)}</button>`; };
  const shown = gf ? groups.filter(g => g.key === gf) : groups, grouped = !q && shown.length > 0;   // đang lọc thể loại → chỉ còn đúng nhóm đó (vẫn kéo cả nhóm được)
  if (gf && shown[0]) gOpen[gf] = 1;
  const list = grouped
    ? `<div class="grid gap-1.5 lg:max-h-[calc(100vh-265px)] lg:content-start lg:overflow-y-auto lg:pr-1" data-bd-films>
        <button type="button" data-act="bd-film-new" class="flex min-h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-foreground/20 text-xs font-medium text-muted hover:border-primary hover:bg-primary-light hover:text-primary">${ic("plus", "size-4")}Thêm phim</button>
        ${shown.map(g => `<div data-bd-group="${esc(g.key)}">${gHead(g)}${gOpen[g.key] ? `<div class="mt-1 grid grid-cols-4 gap-1 sm:grid-cols-6 lg:grid-cols-3">${g.films.map(f => tile(f, 0)).join("")}</div>` : ""}</div>`).join("")}</div>`
    : `<div class="grid grid-cols-4 gap-1 sm:grid-cols-6 lg:max-h-[calc(100vh-265px)] lg:grid-cols-3 lg:content-start lg:overflow-y-auto lg:pr-1" data-bd-films>${addTile}${films.map(tile).join("")}${films.length ? "" : `<p class="col-span-full py-4 text-sm text-muted">Không có phim khớp.</p>`}</div>
      ${films.length > 7 ? `<button type="button" class="${B.ghost} mt-1 min-h-9 w-full text-xs lg:hidden" data-act="bd-more">${S.view.bdMore ? "Thu gọn" : `Xem thêm ${films.length - 7} phim`}</button>` : ""}`;
  const tray = `<aside class="relative z-20 min-w-0 lg:sticky lg:top-20" data-bd-tray>
      <p class="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">Phim · kéo vào phòng</p>
      ${searchRow}
      <div class="mb-1.5 flex gap-1 rounded-xl border border-border bg-surface p-0.5">${fbtn("playing", `Đang chiếu ${playing.size}`)}${fbtn("all", `Tất cả ${all.length}`)}</div>
      ${grouped ? `<p class="mb-1.5 text-[11px] leading-snug text-muted">Kéo tên thể loại vào phòng để xếp cả nhóm nối nhau.</p>` : ""}
      ${list}</aside>`;
  // ③ lưới phòng × giờ: vừa bề rộng (suất = ô poster) hoặc phóng to (cuộn ngang, có tên phim)
  const hours = Array.from({ length: span + 1 }, (_, i) => h0 + i), lw = fit ? "w-[104px]" : "w-32";
  const nowLine = day === today && hrs(now) >= h0 && hrs(now) <= h0 + span ? `<span class="pointer-events-none absolute inset-y-0 z-[4] w-0.5 bg-primary" style="left:${pct(now)}%"></span>` : "";
  const block = s => { const f = film(s.filmId), end = new Date(new Date(s.start).getTime() + f.dur * 60000), cap = capacity(s), sold = cap - freeSeats(s), fill = Math.round(sold / Math.max(1, cap) * 100), past = new Date(s.start) <= now, live = past && end >= now, tk = S.tickets.some(t => t.showId === s.id && t.status !== "refunded");
    const tip = `${esc(f.title)} · ${hhmm(s.start)}–${hhmm(end)} · ${sold}/${cap} ghế (${fill}%)${past ? " · đã / đang chiếu – không kéo được" : " – kéo để đổi giờ / phòng, bấm để xem vé"}`, pos = `left:${pct(s.start)}%;width:${pct(endOf(s)) - pct(s.start)}%`;
    const frame = `${live ? "border-primary ring-2 ring-primary/50" : past ? "border-border opacity-60 grayscale" : "cursor-grab border-border-strong shadow-sm hover:ring-2 hover:ring-focus"}`;
    return fit
      ? `<button type="button" data-act="show-info" data-show="${s.id}" data-bd-show="${s.id}" ${past ? 'data-bd-fixed="1"' : ""} title="${tip}" class="bd-show absolute inset-y-1 z-[3] overflow-hidden rounded-lg border bg-secondary text-left ${frame}" style="${pos}">${f.img ? `<img src="${f.img}" alt="" loading="lazy" draggable="false" class="pointer-events-none absolute inset-0 size-full object-cover">` : `<span class="absolute inset-x-1 top-1 line-clamp-2 text-[10px] font-medium leading-tight">${esc(f.title)}</span>`}<span class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-1 pb-0.5 pt-4 text-[11px] font-semibold leading-tight text-white tabular-nums">${hhmm(s.start)}<span class="block text-[10px] font-normal opacity-90">${fill}%</span></span>${tk ? `<span class="absolute right-0.5 top-0.5 size-2 rounded-full bg-success ring-1 ring-white" title="Đã bán vé"></span>` : ""}</button>`
      : `<button type="button" data-act="show-info" data-show="${s.id}" data-bd-show="${s.id}" ${past ? 'data-bd-fixed="1"' : ""} title="${tip}" class="bd-show absolute inset-y-1.5 z-[3] flex items-center gap-1.5 overflow-hidden rounded-lg border bg-surface px-1.5 text-left ${frame}" style="${pos}">${poster(f, "h-11 w-8 shrink-0 pointer-events-none")}<span class="min-w-0"><span class="block truncate text-xs font-medium">${esc(f.title)}</span><span class="flex items-center gap-1 truncate text-[11px] tabular-nums text-muted">${hhmm(s.start)} · ${fill}%${tk ? ic("ticket", "size-3 text-success") : ""}</span></span></button>`; };
  const plan = ALL ? [] : bdPlanOf(wc.id, day), busy = BD.planBusy;
  // suất đề xuất: cùng khuôn với thẻ suất thật (poster nhỏ + tên phim + giờ) nhưng viền đứt, nền hồng nhạt; bấm để bỏ
  const planBlock = (x, k) => { const f = film(x.filmId), end = new Date(x.s0 + f.dur * 60000), pos = `left:${pct(x.s0)}%;width:${pct(x.e0) - pct(x.s0)}%`;
    const head = `<button type="button" data-act="bd-plan-drop" data-k="${k}" data-bd-plan="${k}" ${busy ? "disabled" : ""} title="Đề xuất: ${esc(f.title)} · ${hhmm(x.s0)}–${hhmm(end)} · ước ${Math.round(x.fill * 100)}% ghế · ${vnd(Math.round(x.rev / 1000) * 1000)} – bấm để bỏ suất này khỏi đề xuất"`;
    return fit
      ? `${head} class="bd-plan absolute inset-y-1 z-[2] cursor-pointer overflow-hidden rounded-lg border-2 border-dashed border-primary bg-surface text-left" style="${pos}">${f.img ? `<img src="${f.img}" alt="" loading="lazy" draggable="false" class="pointer-events-none absolute inset-0 size-full object-cover opacity-60">` : ""}<span class="absolute inset-x-0 bottom-0 bg-surface/90 px-1 py-0.5 leading-tight"><span class="block text-[11px] font-semibold tabular-nums text-primary">${hhmm(x.s0)}</span><span class="block truncate text-[10px] font-medium">${esc(f.title)}</span></span></button>`
      : `${head} class="bd-plan absolute inset-y-1.5 z-[2] flex cursor-pointer items-center gap-1.5 overflow-hidden rounded-lg border-2 border-dashed border-primary bg-surface px-1.5 text-left" style="${pos}">${poster(f, "h-11 w-8 shrink-0 pointer-events-none")}<span class="min-w-0"><span class="block truncate text-xs font-medium">${esc(f.title)}</span><span class="block truncate text-[11px] tabular-nums text-primary">${hhmm(x.s0)} · ước ${Math.round(x.fill * 100)}%</span></span></button>`; };
  const lane = (r, withCin) => { const off = r.active === false;
    return `<div class="flex border-b border-border last:border-0"><button type="button" data-act="room-edit" data-id="${r.id}" title="${esc(r.name)} – bấm để mở trình thiết kế phòng" class="sticky left-0 z-[7] ${lw} shrink-0 cursor-pointer border-r border-border bg-surface px-2 py-2 text-left hover:bg-item-hover"><span class="block truncate text-sm font-medium leading-tight">${esc(r.name)}</span><span class="block truncate text-[11px] text-muted">${withCin === true ? `${r.cinemaId} · ` : ""}${off ? `<span class="text-warning">Tạm ngưng</span>` : `${r.rows * r.cols - (r.blocked || []).length} ghế · ${esc(r.kind)}`}</span></button><div class="bd-lane relative h-[68px] min-w-0 flex-1 ${off ? "bd-off" : ""}" data-bd-lane="${r.id}" ${off ? 'data-off="1"' : ""} style="--bd-span:${span}">${ss.filter(s => s.roomId === r.id).map(block).join("")}${plan.map((x, k) => x.roomId === r.id ? planBlock(x, k) : "").join("")}${BD.draft && BD.draft.roomId === r.id ? `<div class="bd-draft${BD.draft.bad ? " bad" : ""}" data-bd-draft style="left:${pct(BD.draft.s0)}%;width:${pct(BD.draft.e0) - pct(BD.draft.s0)}%">${BD.draft.bad ? "Trùng giờ" : "Suất mới"}</div>` : ""}${nowLine}</div></div>`; };
  // phòng không có suất nào trong ngày: ẩn gọn vào một dòng, bấm để hiện (đang cầm phim hoặc cả rạp trống thì hiện hết để còn chỗ xếp)
  const used = r => ss.some(s => s.roomId === r.id) || plan.some(x => x.roomId === r.id) || (BD.draft && BD.draft.roomId === r.id);
  const empty = rooms.filter(r => !used(r)), allEmpty = empty.length === rooms.length, forced = allEmpty || !!BD.pick;
  const vis = forced ? rooms : rooms.filter(used), open = !!S.view.bdEmpty;
  const emptyRow = !empty.length || forced ? "" : `<div data-bd-empty-group><button type="button" data-act="bd-empty" data-bd-empty aria-expanded="${open}" aria-controls="bd-empty-list" title="${open ? "Thu gọn" : "Mở"} danh sách phòng chưa có lịch chiếu" class="sticky left-0 flex w-full cursor-pointer items-center gap-2 ${open ? "border-b border-border" : ""} bg-background px-3 py-2 text-left text-sm font-medium hover:bg-item-hover"><span class="grid size-6 shrink-0 place-items-center rounded-md border border-border bg-surface transition-transform ${open ? "rotate-90" : ""}">${ic("chevron-right", "size-4")}</span><span>Phòng chưa có lịch chiếu</span><span class="rounded-full bg-secondary px-2 py-0.5 text-[11px] tabular-nums text-muted">${empty.length}</span>${open ? "" : `<span class="min-w-0 flex-1 truncate text-xs font-normal text-muted">${esc(empty.map(r => (ALL ? r.cinemaId + " " : "") + r.name).join(" · "))}</span>`}<span class="ml-auto shrink-0 text-xs font-normal text-muted">${open ? "Thu gọn" : "Mở danh sách"}</span></button>${open ? `<div id="bd-empty-list">${empty.map(r => lane(r, ALL)).join("")}</div>` : ""}</div>`;
  // toàn bộ rạp: mỗi rạp một dòng tiêu đề (bấm "Chỉ xem rạp này" để về một rạp), dưới là các phòng đang có suất của rạp đó
  const cinHeads = !ALL ? "" : liveCins.map(c => { const rs = vis.filter(r => r.cinemaId === c.id); if (!rs.length) return ""; const s = dayStats(day, c.id);
    return `<div class="sticky left-0 flex items-center gap-2 border-b border-border bg-background px-3 py-1.5 text-xs" data-bd-cin-head="${c.id}"><span class="rounded bg-secondary px-1.5 font-mono text-[11px]">${c.id}</span><b class="text-sm">${esc(c.name.replace("CineVin ", ""))}</b><span class="min-w-0 truncate text-muted">${esc(c.city)} · ${s.ss.length} suất · ${s.fill}% ghế</span><button type="button" data-dz="bpick" data-v="${c.id}" class="ml-auto shrink-0 cursor-pointer rounded-md px-2 py-0.5 font-medium text-muted hover:bg-item-hover hover:text-foreground">Chỉ xem rạp này</button></div>${rs.map(lane).join("")}`; }).join("");
  const grid = `<div class="${fit ? "overflow-hidden" : "overflow-x-auto"} rounded-xl border border-border bg-surface" data-bd-scroll data-bd-mode="${fit ? "fit" : "wide"}"><div class="${fit ? "" : "min-w-[1500px]"}" data-bd-board data-h0="${h0}" data-span="${span}" data-day="${esc(day)}" data-cinema="${cid}">
      <div class="flex border-b border-border"><div class="sticky left-0 z-[7] ${lw} shrink-0 border-r border-border bg-surface px-2 py-1.5 text-[11px] text-muted">Phòng</div><div class="relative h-7 min-w-0 flex-1 overflow-hidden">${hours.slice(0, -1).map((h, i) => `<span class="absolute top-1.5 pl-1 text-[11px] tabular-nums text-muted" style="left:${i / span * 100}%">${h % 24}h</span>`).join("")}</div></div>
      ${rooms.length ? (ALL ? cinHeads : vis.map(lane).join("")) + emptyRow : `<div class="p-6 text-center text-sm text-muted">Rạp này chưa có phòng chiếu – bấm <b>Thêm phòng</b> bên dưới.</div>`}</div></div>`;
  const undoTxt = BD.undo ? (BD.undo.t === "add" ? "Bỏ suất vừa thêm" : BD.undo.t === "batch" ? `Bỏ ${BD.undo.ids.length} suất vừa tự xếp` : BD.undo.t === "readd" ? `Xếp lại ${BD.undo.items.length} suất vừa huỷ` : "Trả suất về chỗ cũ") : "Hoàn tác";
  // thanh đề xuất: tình trạng "đang có đề xuất chờ quyết" – một nút chính (thêm), hai nút phụ
  const ps = BD.plan && plan.length ? BD.plan.stats : null;
  const planBar = !plan.length ? "" : `<div role="status" class="mb-2 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-background p-3" data-bd-planbar>${ic("sparkles", "size-5 shrink-0 text-muted")}
      <div class="min-w-0 flex-1 basis-56"><p class="text-sm font-medium">${busy ? `Đang thêm suất ${busy.done}/${busy.total}…` : `Đề xuất ${plan.length} suất mới · ước thu thêm ${vnd(Math.round(plan.reduce((a, x) => a + x.rev, 0) / 1000) * 1000)}`}</p><p class="mt-0.5 text-pretty text-sm text-foreground/80">Kín lịch ${ps.before}% → ${Math.round((ps.usedBefore + plan.reduce((a, x) => a + (x.e0 - x.s0) / 60000, 0)) / Math.max(1, ps.avail) * 100)}% · ${new Set(plan.map(x => x.filmId)).size} phim. Ô viền đứt trên lưới là suất đề xuất, bấm vào một ô để bỏ riêng suất đó.</p></div>
      <div class="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:shrink-0"><button type="button" class="${B.ghost} min-h-9 px-3" data-act="bd-plan-cancel" ${busy ? "disabled" : ""}>Bỏ đề xuất</button><button type="button" class="${B.outline} min-h-9 px-3" data-act="bd-plan-again" ${busy ? "disabled" : ""}>Xếp cách khác</button><button type="button" class="${B.primary} min-h-9 px-3" data-act="bd-plan-apply" ${busy ? 'disabled aria-busy="true"' : ""}>${busy ? `Đang thêm ${busy.done}/${busy.total}…` : `Thêm ${plan.length} suất này`}</button></div></div>`;
  const tools = `<div class="mt-3 flex flex-wrap items-stretch gap-2"><div data-bd-trash class="bd-trash flex min-h-11 min-w-[200px] flex-1 items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border-strong px-3 text-sm text-muted">${ic("trash-2", "size-5")}<span>Thùng rác – kéo suất vào đây để huỷ</span></div>
      <button type="button" class="${B.outline} min-h-11 px-3" data-act="bd-undo" ${BD.undo ? "" : "disabled"}>${ic("undo-2")}${undoTxt}</button>
      ${ALL ? "" : `<button type="button" class="${B.outline} min-h-11 px-3" data-act="bd-copy" ${ss.length ? "" : "disabled"} title="Tạo lại toàn bộ suất của ngày này cho ngày kế tiếp (bỏ qua suất trùng)">${ic("copy")}Chép sang ngày kế</button>`}
      ${Auth.user.role === "quanly" && !ALL ? `<button type="button" class="${B.outline} min-h-11 px-3" data-act="room-new" data-cinema="${wc.id}">${ic("plus")}Thêm phòng</button>` : ""}
      ${ALL ? "" : `<button type="button" class="${BTN} min-h-11 bg-[var(--danger-bg)] px-3 text-[var(--danger)] disabled:opacity-50" data-act="bd-cancel-all" ${ss.some(s => new Date(s.start) > now) && !busy ? "" : "disabled"} title="Huỷ mọi suất chưa chiếu của ${esc(wc.name)} trong ngày ${ddmm(day)} – có hỏi lại trước khi huỷ">${ic("calendar-x")}Huỷ toàn bộ</button>`}</div>`;
  const zoomBtn = window.innerWidth >= 1024 ? `<button type="button" class="${B.ghost} min-h-8 px-2 text-xs" data-act="bd-zoom" title="${fit ? "Phóng to trục giờ để chỉnh từng 5 phút (sẽ cuộn ngang)" : "Thu lưới giờ vừa màn hình, không cuộn ngang"}">${ic(fit ? "zoom-in" : "minimize-2", "size-3.5")}${fit ? "Phóng to" : "Vừa màn hình"}</button>` : "";
  return card(`<div class="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 class="flex items-center gap-2 text-lg font-semibold">Xếp lịch bằng kéo thả${typeof helpBtn === "function" ? helpBtn() : ""}</h2><span class="text-sm text-muted">${chain ? `${CINEMAS.length} rạp · ${cities().length} tỉnh/thành` : esc(wc.name)}</span></div>
    ${typeof dzBoardCtrl === "function" ? "" : cinemasRow + dayRow}
    <div class="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[240px_minmax(0,1fr)] lg:items-start" data-bd-zone>${tray}
      <div class="min-w-0"><div class="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1"><p class="text-sm font-medium">${ALL ? `Toàn bộ ${liveCins.length} rạp` : esc(wc.name.replace("CineVin ", ""))} · ${dayLabel(day)}</p><span class="flex flex-wrap items-center justify-end gap-2"><span class="text-xs text-muted tabular-nums">${st.ss.length} suất · ${st.sold}/${st.cap} ghế · ${st.fill}% · ${vnd(st.rev)}</span>${zoomBtn}${ALL ? "" : `<button type="button" class="${B.outline} min-h-9 px-3" data-act="bd-smart" ${plan.length || busy ? "disabled" : ""} title="Tự lấp các khoảng trống của ngày này: phim đông khách vào phòng lớn và giờ cao điểm, suất nối sát nhau, mỗi phim đang phát hành đều có suất. Chỉ là đề xuất – bạn xem rồi mới thêm.">${ic("sparkles")}Tự xếp thông minh</button>`}</span></div>${planBar}${grid}${tools}
        </div></div>`);
}

/* ---------- nghiệp vụ (qua hàm máy chủ sẵn có) ---------- */
async function bdDistribute(fid, cid, on, quiet) {
  if (Remote.v8 && Auth.token) { try { await Remote.rpc("set_film_cinema_s", { p_token: Auth.token, p_film: fid, p_cinema: cid, p_active: on }); await Remote.reloadCatalog(); } catch (e) { toast(Auth.message(e), "bad"); return false; } }
  else if (ON()) { toast("Máy chủ chưa chạy migration 008", "bad"); return false; }
  else { on ? DIST.delete(cid + "|" + fid) : DIST.add(cid + "|" + fid); }
  log("admin", `${on ? "Phân phối" : "Bỏ"} phim ${film(fid).title} ${on ? "cho" : "khỏi"} ${cinema(cid).name}`); save();
  if (!quiet) toast(`${film(fid).title}: ${on ? "đã phát hành cho" : "ngừng phát hành ở"} ${cinema(cid).name}`); return true;
}
async function bdAddShow(filmId, roomId, s0, quiet) {
  const f = film(filmId), r = room(roomId), e0 = new Date(s0.getTime() + (f.dur + 15) * 60000), err = bdCheck(roomId, s0, e0, null);
  if (err) { if (!quiet) toast(err, "bad"); return null; }
  if (!filmAt(r.cinemaId, filmId) && !(await bdDistribute(filmId, r.cinemaId, true, true))) return null;
  const id = rid("s", 6);
  if (ON()) { let c; try { c = await rpcAuth("add_show", { p_id: id, p_film: filmId, p_room: roomId, p_start: s0.toISOString(), p_end: e0.toISOString() }); } catch (e) { if (!quiet) toast(Auth.message(e), "bad"); return null; }
    if (c) { if (!quiet) toast("Máy chủ báo trùng suất khác – thử giờ khác", "bad"); return null; } }
  if (!show(id)) S.shows.push({ id, filmId, roomId, cinemaId: r.cinemaId, format: formatOf({ roomId }), start: s0.toISOString(), end: e0.toISOString(), status: "on" }); S.seats[id] ||= {};
  log("admin", `Thêm suất ${f.title} ${ddmm(s0)} ${hhmm(s0)} ${r.name} (kéo thả)`); save(); return id;
}
async function bdMoveShow(s, roomId, s0, quiet) {
  const f = film(s.filmId), e0 = new Date(s0.getTime() + (f.dur + 15) * 60000), err = bdCheck(roomId, s0, e0, s);
  if (err) { if (!quiet) toast(err, "bad"); return false; }
  if (ON() && Remote.v8) { try { const c = await Remote.rpc("update_show_s", { p_token: Auth.token, p_id: s.id, p_room: roomId, p_start: s0.toISOString(), p_end: e0.toISOString() }); if (c) { toast("Máy chủ báo trùng suất khác", "bad"); return false; } } catch (e) { toast(Auth.message(e), "bad"); return false; } }
  else if (ON()) { toast("Máy chủ chưa chạy migration 008", "bad"); return false; }
  Object.assign(s, { roomId, start: s0.toISOString(), end: e0.toISOString(), format: formatOf({ roomId }) });
  log("admin", `Đổi suất ${s.id}: ${f.title} → ${room(roomId).name} ${ddmm(s0)} ${hhmm(s0)} (kéo thả)`); save(); return true;
}
async function bdCancelShow(s, reason, ask = true) {
  const f = film(s.filmId), tks = S.tickets.filter(t => t.showId === s.id && t.status === "valid");
  if (ask && tks.length && !confirm(`Suất ${f.title} ${hhmm(s.start)} ${ddmm(s.start)} đã bán ${tks.length} vé. Huỷ suất thì ${tks.length} vé này được hoàn vào thẻ quà tặng của khách. Tiếp tục?`)) return false;   // chưa bán vé thì huỷ luôn, không hỏi (có nút Hoàn tác)
  let n = tks.length;
  if (ON() && Remote.v8) { try { n = await Remote.rpc("cancel_show_s", { p_token: Auth.token, p_id: s.id, p_reason: reason }); } catch (e) { toast(Auth.message(e), "bad"); return false; } }
  else if (ON()) { toast("Máy chủ chưa chạy migration 008", "bad"); return false; }
  s.status = "cancelled"; s.cancelReason = reason; S.seats[s.id] = {}; S.tickets.forEach(t => { if (t.showId === s.id && t.status === "valid") t.status = "refunded"; });
  log("admin", `Huỷ suất ${s.id} (${reason}): hoàn ${n} vé`, false); save(); return true;
}
/** Thả xong: làm việc theo đích */
function bdDrop(d) { if (!d || !d.target) return; BD.chain = (BD.chain || Promise.resolve()).then(() => bdDropNow(d)).catch(e => console.error(e)); return BD.chain; }
/** Thao tác trước (thả, hoàn tác, tự xếp…) còn đang lưu lên máy chủ thì chờ tới lượt – không bỏ qua thao tác của người dùng */
async function bdDropNow(d) {
  const t = d.target; for (let i = 0; BD.busy && i < 150; i++) await new Promise(r => setTimeout(r, 80)); BD.busy = true;
  try {
    if (d.kind === "genre") { if (t.type !== "lane") return; if (t.err) return toast(t.err, "bad"); const ids = []; let skip = 0;
      for (const x of t.items) { const id = await bdAddShow(x.filmId, t.room, x.s0, true); id ? ids.push(id) : skip++; }
      BD.undo = ids.length ? { t: "batch", ids } : null; BD.pick = null; if (ids.length) BD.landed = ids[0];
      toast(`Đã xếp ${ids.length} phim ${d.name} vào ${room(t.room).name}${skip ? ` · bỏ qua ${skip} suất máy chủ từ chối` : ""}`, skip && !ids.length ? "bad" : ""); }
    else if (d.kind === "film") {
      if (t.type === "lane") { if (t.err) return toast(t.err, "bad"); const id = await bdAddShow(d.id, t.room, t.s0); if (id) { BD.undo = { t: "add", id }; BD.pick = null; BD.landed = id; toast(`Đã thêm suất ${film(d.id).title} · ${hhmm(t.s0)} · ${room(t.room).name}`); } }
      else if (t.type === "cinema") { if (filmAt(t.cid, d.id)) toast(`${film(d.id).title} đã phát hành ở ${cinema(t.cid).name} rồi`); else await bdDistribute(d.id, t.cid, true); }
      else if (t.type === "trash") { const cid = workCinema().id; if (!filmAt(cid, d.id)) toast("Phim này chưa phát hành ở rạp đang chọn"); else await bdDistribute(d.id, cid, false); }
    } else {
      const s = show(d.id); if (!s) return;
      if (t.type === "lane") { if (t.err) return toast(t.err, "bad"); if (t.room === s.roomId && +t.s0 === +new Date(s.start)) return; const back = { t: "move", id: s.id, room: s.roomId, start: s.start };
        if (await bdMoveShow(s, t.room, t.s0)) { BD.undo = back; BD.landed = s.id; toast(`Đã chuyển ${film(s.filmId).title} sang ${hhmm(t.s0)} · ${room(t.room).name}`); } }
      else if (t.type === "trash") { const had = S.tickets.some(x => x.showId === s.id && x.status === "valid"), item = { filmId: s.filmId, roomId: s.roomId, start: s.start }; if (await bdCancelShow(s, "Huỷ từ bảng kéo thả")) { BD.undo = had ? null : { t: "readd", items: [item] }; toast(had ? "Đã huỷ suất, vé đã hoàn cho khách" : "Đã huỷ suất – bấm Xếp lại nếu lỡ tay"); } }
    }
  } finally { BD.busy = false; render(); if (BD.landed && typeof moLand === "function") moLand(`[data-bd-show="${BD.landed}"]`); BD.landed = null; }
}
async function bdUndo() {
  const u = BD.undo; if (!u || BD.busy) return; BD.busy = true;
  try {
    if (u.t === "readd") { let ok = 0, skip = 0; for (const x of u.items) (await bdAddShow(x.filmId, x.roomId, new Date(x.start), true)) ? ok++ : skip++;
      BD.undo = null; return toast(`Đã xếp lại ${ok} suất${skip ? ` · ${skip} suất không xếp lại được (giờ đã qua hoặc trùng)` : ""}`, skip && !ok ? "bad" : ""); }
    const s = u.t === "batch" ? show(u.ids[0]) : show(u.id); if (!s) return;
    if (u.t === "add") { if (S.tickets.some(t => t.showId === s.id && t.status !== "refunded")) return toast("Suất đã có vé – hãy kéo vào thùng rác để huỷ và hoàn tiền", "bad"); if (await bdCancelShow(s, "Hoàn tác thêm suất", false)) toast("Đã bỏ suất vừa thêm"); }
    else if (u.t === "batch") { let n = 0, kept = 0; for (const id of u.ids) { const x = show(id); if (!x || x.status === "cancelled") continue; if (S.tickets.some(t => t.showId === id && t.status !== "refunded")) { kept++; continue; } if (await bdCancelShow(x, "Hoàn tác tự xếp lịch", false)) n++; }
      toast(`Đã bỏ ${n} suất vừa tự xếp${kept ? ` · giữ ${kept} suất đã có vé` : ""}`); }
    else if (await bdMoveShow(s, u.room, new Date(u.start))) toast("Đã trả suất về chỗ cũ");
    BD.undo = null;
  } finally { BD.busy = false; render(); }
}
/* ---------- Tự xếp thông minh: lấp kín các khoảng trống của ngày, tối đa doanh thu ước tính ----------
   Mô hình: doanh thu ước tính một suất = số ghế phòng × tỉ lệ lấp đầy dự kiến × giá vé người lớn ghế thường của phòng hôm đó.
   Tỉ lệ lấp đầy dự kiến = sức hút của phim (phim "hot", tỉ lệ bán thực tế đã ghi nhận, số suất phim đang có trên toàn chuỗi)
   × nhu cầu theo giờ (cao điểm 19h–21h30, cuối tuần ban ngày đông hơn) × độ hợp nhãn tuổi với giờ (P/K hợp ban ngày, T16/T18 hợp tối)
   ÷ số suất cùng phim bắt đầu gần giờ đó (khách bị chia). Xếp theo thứ tự thời gian trên mọi phòng: tại mỗi thời điểm trống
   chọn phim cho doanh thu / phút cao nhất mà còn vừa khoảng trống; phòng lớn được chọn trước; các phòng lệch giờ nhau 10 phút
   để sảnh không dồn khách; phim chưa có suất trong ngày được ưu tiên để mỗi phim đang phát hành đều có mặt. */
const BD_OPEN = 9 * 60, BD_LAST_START = 23 * 60 + 15, BD_CLOSE = 25 * 60 + 30;   // phút tính từ 0h của ngày đang xếp
function bdPlanBuild(seed = 0) {
  const wc = workCinema(), day = bdDay(), d0 = new Date(day).getTime(), dow = new Date(day).getDay(), weekend = dow === 0 || dow === 6;
  const min = t => Math.round((new Date(t).getTime() - d0) / 60000), up5 = m => Math.ceil(m / BD_SNAP) * BD_SNAP;
  const films = S.films.filter(f => f.active !== false && filmAt(wc.id, f.id) && (rel => !rel || new Date(rel).getTime() <= d0 + 864e5)(f.release || (typeof releaseOf === "function" ? releaseOf(f) : null)));   // phim chưa tới ngày khởi chiếu thì không xếp
  const rooms = roomsOf(wc.id).filter(r => r.active !== false).map(r => ({ r, cap: r.rows * r.cols - (r.blocked || []).length })).filter(x => x.cap > 0).sort((a, b) => b.cap - a.cap);
  if (!films.length || !rooms.length) return null;
  // sức hút từng phim
  const upcoming = S.shows.filter(s => s.status !== "cancelled"), cnt = {}, soldBy = {}, capBy = {};
  upcoming.forEach(s => { cnt[s.filmId] = (cnt[s.filmId] || 0) + 1; const c = capacity(s); capBy[s.filmId] = (capBy[s.filmId] || 0) + c; soldBy[s.filmId] = (soldBy[s.filmId] || 0) + (c - freeSeats(s)); });
  const maxCnt = Math.max(1, ...films.map(f => cnt[f.id] || 0));
  let rnd = seed * 9301 + 49297; const jitter = () => { rnd = (rnd * 9301 + 49297) % 233280; return seed ? 1 + (rnd / 233280 - .5) * .3 : 1; };
  const pop = {}; films.forEach(f => { const hot = typeof fmeta === "function" && fmeta(f).hot ? .35 : 0, rate = capBy[f.id] ? soldBy[f.id] / capBy[f.id] : 0; pop[f.id] = (1 + hot + Math.min(.5, rate * 2) + .3 * (cnt[f.id] || 0) / maxCnt) * jitter(); });
  const timeF = m => { const h = m / 60; let v = h < 9 ? .15 : h < 11 ? .3 : h < 13 ? .4 : h < 17 ? .5 : h < 19 ? .75 : h < 21.5 ? 1 : h < 23 ? .7 : .35; if (weekend && h < 19) v = Math.min(1, v * 1.35); if (dow === 5 && h >= 19) v = Math.min(1, v * 1.1); return v; };
  const rateF = (f, m) => { const h = m / 60, lv = RATINGS[f.rating] || 0; return lv === 0 ? (h < 17 ? 1.2 : h >= 21 ? .55 : 1) : lv >= 16 ? (h < 12 ? .6 : h >= 19 ? 1.15 : 1) : 1; };
  const priceOf = {}; rooms.forEach(({ r }) => { try { priceOf[r.id] = priceLegend({ id: "_plan", roomId: r.id, cinemaId: wc.id, filmId: films[0].id, start: new Date(d0 + 19 * 3600e3).toISOString() }).std || 70000; } catch (e) { priceOf[r.id] = 70000; } });
  // khoảng trống của từng phòng (đã trừ suất đang có, kể cả 15 phút dọn phòng)
  const nowMin = dayKey(new Date()) === day ? up5(min(Date.now()) + 30) : 0, minDur = Math.min(...films.map(f => f.dur)) + 15;
  const gaps = [], placed = [];   // placed: mọi suất trong ngày (đang có + đề xuất) để tính "cùng phim gần giờ"
  let usedBefore = 0, avail = 0;
  rooms.forEach(({ r, cap }, i) => { const open = Math.max(BD_OPEN + (i % 3) * 10, nowMin), busyList = S.shows.filter(s => s.status !== "cancelled" && s.roomId === r.id && dayKey(s.start) === day).map(s => [min(s.start), up5(min(endOf(s))), s.filmId]).sort((a, b) => a[0] - b[0]);
    busyList.forEach(b => { placed.push({ filmId: b[2], m: b[0] }); usedBefore += Math.max(0, Math.min(b[1], BD_CLOSE) - Math.max(b[0], BD_OPEN)); }); avail += BD_CLOSE - BD_OPEN;
    let t = open; for (const [a, b] of busyList) { if (a - t >= minDur) gaps.push({ r, cap, t, end: a }); t = Math.max(t, b); } if (BD_CLOSE - t >= minDur) gaps.push({ r, cap, t, end: BD_CLOSE }); });
  const items = [];
  for (let guard = 0; guard < 400 && gaps.length; guard++) {
    gaps.sort((a, b) => a.t - b.t || b.cap - a.cap); const g = gaps[0]; let best = null;
    if (g.t <= BD_LAST_START) for (const f of films) { const need = f.dur + 15; if (g.t + need > g.end) continue;
      const near = placed.filter(x => x.filmId === f.id && Math.abs(x.m - g.t) < 90).length, today = placed.filter(x => x.filmId === f.id).length;
      const fill = Math.max(.03, Math.min(.9, .35 * pop[f.id] * timeF(g.t) * rateF(f, g.t) / (1 + .5 * near) * (1 - Math.min(.3, .04 * today)))), rev = g.cap * fill * priceOf[g.r.id];
      const left = g.end - (g.t + need), tight = left < minDur ? 1 + .15 * (1 - left / minDur) : 1;   // lấp vừa khít khoảng trống thì cộng điểm
      const score = rev / need * tight * (today === 0 ? 1.25 : 1); if (!best || score > best.score) best = { f, need, fill, rev, score }; }
    if (!best) { gaps.shift(); continue; }
    items.push({ filmId: best.f.id, roomId: g.r.id, s0: d0 + g.t * 60000, e0: d0 + (g.t + best.need) * 60000, fill: best.fill, rev: best.rev }); placed.push({ filmId: best.f.id, m: g.t });
    g.t = up5(g.t + best.need); if (g.end - g.t < minDur) gaps.shift();
  }
  return { cid: wc.id, day, items, stats: { usedBefore, avail, before: Math.round(usedBefore / Math.max(1, avail) * 100) } };
}
function bdSmart(again) {
  if (BD.busy || BD.planBusy) return; BD.planSeed = again ? BD.planSeed + 1 : 0; const p = bdPlanBuild(BD.planSeed);
  if (!p) return toast("Rạp này chưa có phòng hoạt động hoặc chưa phát hành phim nào", "bad");
  if (!p.items.length) { BD.plan = null; render(); return toast("Lịch ngày này đã kín – không còn khoảng trống đủ cho một suất"); }
  BD.plan = p; BD.pick = null; render(); toast(`Đề xuất ${p.items.length} suất – xem các ô viền đứt trên lưới rồi bấm "Thêm ${p.items.length} suất này"`);
}
/** Thêm mọi suất trong đề xuất lên máy chủ (từng suất, có báo tiến độ); suất nào máy chủ từ chối (trùng, phòng vừa tạm ngưng…) thì bỏ qua */
async function bdPlanApply() {
  const p = BD.plan; if (!p || !p.items.length || BD.busy || BD.planBusy) return;
  BD.busy = true; BD.planBusy = { done: 0, total: p.items.length }; render(); const ids = []; let skip = 0;
  try { for (const x of p.items.slice()) { const id = await bdAddShow(x.filmId, x.roomId, new Date(x.s0), true); id ? ids.push(id) : skip++; BD.planBusy.done++; p.items.splice(p.items.indexOf(x), 1); render(); } }
  finally { BD.busy = false; BD.planBusy = null; BD.plan = null; }
  BD.undo = ids.length ? { t: "batch", ids } : null; render(); toast(`Đã thêm ${ids.length} suất${skip ? ` · bỏ qua ${skip} suất máy chủ từ chối` : ""}. Bấm "${ids.length ? `Bỏ ${ids.length} suất vừa tự xếp` : "Hoàn tác"}" nếu muốn quay lại`, skip && !ids.length ? "bad" : "");
}
/** Huỷ toàn bộ suất CHƯA CHIẾU của rạp đang chọn trong ngày đang xem. Việc nguy hiểm → hộp xác nhận nêu rõ số suất, số vé sẽ hoàn;
    mặc định chỉ huỷ suất chưa bán vé, muốn huỷ cả suất đã bán vé phải tự tick. Huỷ xong có "Xếp lại N suất vừa huỷ". */
function bdCancelAllSheet() {
  if (BD.busy || BD.planBusy) return;
  const wc = workCinema(), day = bdDay(), now = new Date(), all = bdShows(wc.id, day), list = all.filter(s => new Date(s.start) > now).sort((a, b) => new Date(a.start) - new Date(b.start));
  if (!list.length) return toast("Không có suất nào chưa chiếu để huỷ");
  const tkOf = s => S.tickets.filter(t => t.showId === s.id && t.status === "valid").length, sold = s => tkOf(s) > 0 || soldCount(s) > 0 || S.groups.some(g => g.showId === s.id);
  const withTk = list.filter(sold), free = list.filter(s => !sold(s)), nTk = withTk.reduce((a, s) => a + Math.max(tkOf(s), soldCount(s)), 0), started = all.length - list.length;
  const row = (l, v) => `<div class="flex items-center justify-between gap-4 border-b border-border py-2 text-sm last:border-0"><span class="text-muted">${l}</span><span class="font-medium tabular-nums">${v}</span></div>`;
  const html = `${sheetHead("Huỷ toàn bộ suất", `${esc(wc.name)} · ${dayLabel(day)}`)}
    <div class="flex gap-3 rounded-xl bg-[var(--danger-bg)] p-3">${ic("triangle-alert", "mt-0.5 size-5 shrink-0 text-[var(--danger)]")}<p class="text-pretty text-sm">Suất bị huỷ sẽ biến mất khỏi lịch của khách ngay lập tức. Vé đã bán được hoàn vào thẻ quà tặng của từng khách.</p></div>
    <div class="rounded-xl border border-border px-3">${row("Suất chưa bán vé – sẽ huỷ", free.length)}${row("Suất đã bán vé", withTk.length ? `${withTk.length} suất · ${nTk} vé` : "0")}${started ? row("Suất đã / đang chiếu – giữ nguyên", started) : ""}</div>
    ${withTk.length ? chk("bd-ca-sold", `Huỷ cả <b>${withTk.length} suất đã bán vé</b> (hoàn ${nTk} vé cho khách)`, false) : ""}
    ${field("Lý do huỷ", input("bd-ca-reason", "Xếp lại lịch", 'placeholder="Xếp lại lịch / hỏng máy chiếu…"'))}
    <div class="flex flex-wrap justify-end gap-2"><button type="button" class="${B.outline} min-h-11 px-4" data-m="close">Không huỷ</button><button type="button" class="${BTN} min-h-11 bg-[var(--danger-bg)] px-4 text-[var(--danger)]" data-act="go" data-bd-ca-go>Huỷ ${free.length} suất</button></div>`;
  const sh = adminSheet(html, { async go(b, sheet) {
    const also = !!($("#bd-ca-sold") || {}).checked, targets = also ? list : free, reason = (($("#bd-ca-reason") || {}).value || "").trim() || "Huỷ toàn bộ lịch ngày";
    if (!targets.length) return toast("Không có suất nào chưa bán vé – tick ô bên trên nếu muốn huỷ cả suất đã bán vé", "bad");
    BD.busy = true; const done = [], snap = targets.map(s => ({ filmId: s.filmId, roomId: s.roomId, start: s.start })); let fail = 0;
    try { for (let i = 0; i < targets.length; i++) { b.textContent = `Đang huỷ ${i + 1}/${targets.length}…`; (await bdCancelShow(targets[i], reason, false)) ? done.push(snap[i]) : fail++; } }
    finally { BD.busy = false; }
    BD.plan = null; BD.undo = done.length ? { t: "readd", items: done } : null; sheet.close(); render();
    toast(`Đã huỷ ${done.length} suất${fail ? ` · ${fail} suất không huỷ được` : ""}. Bấm "Xếp lại ${done.length} suất vừa huỷ" nếu lỡ tay`, fail && !done.length ? "bad" : ""); } }, { label: "Huỷ toàn bộ suất" });
  // đổi ô tick → nút ghi đúng số suất sẽ huỷ
  sh.el.addEventListener("change", e => { if (e.target.id === "bd-ca-sold") { const b = $("[data-bd-ca-go]", sh.el); if (b) b.textContent = `Huỷ ${e.target.checked ? list.length : free.length} suất`; } });
}
/** Chép toàn bộ suất của rạp đang chọn trong ngày đang xem sang ngày kế tiếp (bỏ qua suất trùng / đã có) */
async function bdCopyDay() {
  const wc = workCinema(), day = bdDay(), ss = bdShows(wc.id, day).sort((a, b) => new Date(a.start) - new Date(b.start)); if (!ss.length || BD.busy) return;
  const next = new Date(day); next.setDate(next.getDate() + 1);
  if (!confirm(`Chép ${ss.length} suất của ${wc.name} ngày ${ddmm(day)} sang ngày ${ddmm(next)}? Suất trùng giờ sẽ được bỏ qua.`)) return;
  BD.busy = true; let ok = 0, skip = 0;
  try { for (const s of ss) { const s0 = new Date(new Date(s.start).getTime() + 864e5); (await bdAddShow(s.filmId, s.roomId, s0, true)) ? ok++ : skip++; } }
  finally { BD.busy = false; }
  BD.undo = null; S.view.bdDay = dayKey(next); save(); render(); toast(`Đã chép ${ok} suất sang ${ddmm(next)}${skip ? ` · bỏ qua ${skip} suất trùng` : ""}`, skip && !ok ? "bad" : "");
}

/* ---------- kéo thả (pointer events; gắn một lần vào document nên trang vẽ lại giữa chừng vẫn chạy) ---------- */
function bdCtx() { const b = $("[data-bd-board]"); return b ? { h0: +b.dataset.h0, span: +b.dataset.span, day: b.dataset.day, cid: b.dataset.cinema } : null; }
/** Giờ bắt đầu tại vị trí x trên một làn phòng: làm tròn 5 phút, kẹp trong trục, rồi "bám" sát suất liền trước / liền sau nếu lệch ≤ 12 phút
    (lưới co vừa màn hình nên mỗi 5 phút chỉ vài điểm ảnh – bám giúp xếp các suất nối nhau mà không cần căn tay) */
function bdTimeAt(lane, x, ctx, durMin, grabMin = 0, exceptId = null) {
  const r = lane.getBoundingClientRect(), d0 = new Date(ctx.day).getTime(); let min = (ctx.h0 + (x - r.left) / r.width * ctx.span) * 60 - grabMin;
  min = Math.round(min / BD_SNAP) * BD_SNAP;
  let best = null; for (const s of S.shows) { if (s.status === "cancelled" || s.roomId !== lane.dataset.bdLane || s.id === exceptId) continue;
    const a = Math.ceil((endOf(s) - d0) / 60000 / BD_SNAP) * BD_SNAP, b = Math.floor((new Date(s.start) - d0) / 60000 / BD_SNAP) * BD_SNAP - durMin;   // ngay sau suất s · ngay trước suất s
    for (const m of [a, b]) if (Math.abs(m - min) <= 12 && (best === null || Math.abs(m - min) < Math.abs(best - min))) best = m; }
  if (best !== null) min = best;
  min = Math.max(ctx.h0 * 60, Math.min((ctx.h0 + ctx.span) * 60 - durMin, min));
  return new Date(d0 + min * 60000);
}
function bdClearMarks() { $$(".bd-over").forEach(x => x.classList.remove("bd-over")); $$(".bd-preview").forEach(x => x.remove()); }
function bdEnd() { const d = BD.drag; BD.drag = null; if (d && d.timer) clearInterval(d.timer); bdClearMarks(); document.body.classList.remove("bd-dragging", "bd-drag-genre"); $$(".bd-ghost").forEach(x => x.remove()); $$(".bd-src").forEach(x => x.classList.remove("bd-src")); return d; }
/** Cập nhật đích + khung xem trước theo vị trí con trỏ */
function bdAim(d, x, y) {
  const ctx = bdCtx(); if (!ctx) return; d.target = null; d.lx = x; d.ly = y; let over = null, pv = null;
  const el = document.elementFromPoint(x, y), lane = el && el.closest("[data-bd-lane]"), trash = el && el.closest("[data-bd-trash]"), cin = el && el.closest("[data-bd-cinema]");
  const sh = d.kind === "show" ? show(d.id) : null, f = d.kind === "film" ? film(d.id) : sh ? film(sh.filmId) : null, dur = f ? f.dur + 15 : 0; let label = f ? `${f.title} – thả vào một phòng` : `Nhóm ${d.name} · ${d.ids.length} phim – thả vào một phòng`;
  if (lane && d.kind === "genre") { const d0 = new Date(ctx.day), s0 = bdTimeAt(lane, x, ctx, 0), ch = bdGenreChain(lane.dataset.bdLane, s0, d.ids, d0.getTime() + (ctx.h0 + ctx.span) * 3600e3);
    d.target = { type: "lane", room: lane.dataset.bdLane, s0, err: ch.err, items: ch.items }; over = lane;
    const a = ch.items.length ? ch.items[0].s0 : s0, z = ch.items.length ? ch.items[ch.items.length - 1].e0 : new Date(+s0 + 3600e3);
    pv = { lane, bad: !!ch.err, left: ((a - d0) / 3600000 - ctx.h0) / ctx.span * 100 + "%", width: (z - a) / 3600000 / ctx.span * 100 + "%", text: ch.err || `${ch.items.length} phim · ${hhmm(a)} – ${hhmm(z)}` };
    label = ch.err || `${d.name}: xếp ${ch.items.length}/${d.ids.length} phim nối nhau · ${hhmm(a)} – ${hhmm(z)} · ${room(lane.dataset.bdLane).name}`; }
  else if (lane) { const s0 = bdTimeAt(lane, x, ctx, dur, d.grabMin || 0, sh && sh.id), e0 = new Date(s0.getTime() + dur * 60000), err = bdCheck(lane.dataset.bdLane, s0, e0, sh);
    d.target = { type: "lane", room: lane.dataset.bdLane, s0, err }; over = lane;
    const hrs = (s0 - new Date(ctx.day)) / 3600000; pv = { lane, bad: !!err, left: (hrs - ctx.h0) / ctx.span * 100 + "%", width: dur / 60 / ctx.span * 100 + "%", text: err || `${hhmm(s0)} – ${hhmm(new Date(s0.getTime() + f.dur * 60000))}` };
    label = err ? err : `${f.title} · ${hhmm(s0)} – ${hhmm(new Date(s0.getTime() + f.dur * 60000))} · ${room(lane.dataset.bdLane).name}`; }
  else if (trash && d.kind !== "genre") { d.target = { type: "trash" }; over = trash; label = d.kind === "show" ? "Thả để HUỶ suất này" : "Thả để ngừng phát hành ở rạp này"; }
  else if (cin && d.kind === "film") { d.target = { type: "cinema", cid: cin.dataset.bdCinema }; over = cin; label = filmAt(cin.dataset.bdCinema, d.id) ? `Đã phát hành ở ${cinema(cin.dataset.bdCinema).name}` : `Thả để phát hành cho ${cinema(cin.dataset.bdCinema).name}`; }
  if (d.over !== over) { if (d.over) d.over.classList.remove("bd-over"); d.over = over; } if (over && !over.classList.contains("bd-over")) over.classList.add("bd-over");
  if (!pv) { if (d.pv) { d.pv.remove(); d.pv = null; d.pvKey = ""; } }
  else { if (!d.pv || d.pv.parentNode !== pv.lane) { if (d.pv) d.pv.remove(); d.pv = document.createElement("div"); pv.lane.appendChild(d.pv); d.pvKey = ""; }
    const key = pv.left + "|" + pv.width + "|" + pv.text + "|" + pv.bad; if (key !== d.pvKey) { d.pvKey = key; d.pv.className = "bd-preview" + (pv.bad ? " bad" : ""); d.pv.style.left = pv.left; d.pv.style.width = pv.width; d.pv.textContent = pv.text; } }
  const g = d.g && d.g.isConnected ? d.g : (d.g = $(".bd-ghost")); if (g) { if (d.gText !== label) { d.gText = label; g.textContent = label; g.classList.toggle("bad", !!(d.target && d.target.err)); } g.style.transform = `translate3d(${Math.min(x, innerWidth - 340) + 14}px, ${y + 16}px, 0)`; }
  if (typeof DragFx !== "undefined") DragFx.move(x, y);
  // giữ chuột sát mép quá 0,35 giây: mép trái / phải của làn → cuộn ngang (khi đang phóng to), hết cuộn thì mở thêm 1 giờ sớm / muộn; mép trên / dưới màn hình → cuộn trang
  const sc = $("[data-bd-scroll]"), lr = lane && lane.getBoundingClientRect(), vb = sc && sc.getBoundingClientRect(), now = performance.now();
  const left = lr && Math.max(lr.left, vb.left + lane.previousElementSibling.offsetWidth), right = lr && Math.min(lr.right, vb.right);
  const edge = lane && x > right - 26 ? "r" : lane && x < left + 26 ? "l" : y < 84 ? "u" : y > innerHeight - 84 && !trash ? "d" : "";
  if (edge !== d.edge) { d.edge = edge; d.edgeT = now; }
  else if (edge && now - d.edgeT > 350) {
    if (edge === "u" || edge === "d") window.scrollBy(0, edge === "u" ? -22 : 22);
    else if (edge === "r" && sc.scrollLeft < sc.scrollWidth - sc.clientWidth - 1) sc.scrollLeft += 18;
    else if (edge === "l" && sc.scrollLeft > 0) sc.scrollLeft -= 18;
    else if (now - d.edgeT > 700 && (edge === "l" ? ctx.h0 > 0 : ctx.h0 + ctx.span < 30)) { edge === "l" ? BD.ext.l++ : BD.ext.r++; d.edgeT = now; render(); }
  }
}
function bdBind() {
  if (BD.bound) return; BD.bound = true;
  document.addEventListener("pointerdown", e => {
    if (e.button !== 0 || !e.target.closest) return; const zone = e.target.closest("[data-bd-zone]"); if (!zone) return;
    const fe = e.target.closest("[data-bd-film]"), se = e.target.closest("[data-bd-show]");
    const ge = e.target.closest("[data-bd-genre]"), gg = ge && BD.genres && BD.genres[ge.dataset.bdGenre];
    if (gg && e.pointerType !== "touch") BD.drag = { kind: "genre", key: ge.dataset.bdGenre, name: gg.name, ids: gg.ids.slice(), x: e.clientX, y: e.clientY, started: false, src: ge };
    else if (fe && e.pointerType !== "touch") BD.drag = { kind: "film", id: fe.dataset.bdFilm, x: e.clientX, y: e.clientY, started: false, src: fe };
    else if (se && !se.dataset.bdFixed) { const ctx = bdCtx(), lane = se.closest("[data-bd-lane]"), lr = lane.getBoundingClientRect(), br = se.getBoundingClientRect();
      BD.drag = { kind: "show", id: se.dataset.bdShow, x: e.clientX, y: e.clientY, started: false, src: se, grabMin: (e.clientX - br.left) / lr.width * ctx.span * 60 }; }
  });
  document.addEventListener("pointermove", e => { const d = BD.drag; if (!d) return;
    if (!d.started) { if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) < 6) return; d.started = true; document.body.classList.add("bd-dragging"); if (d.kind === "genre") document.body.classList.add("bd-drag-genre"); if (d.src && document.body.contains(d.src)) d.src.classList.add("bd-src");
      const g = document.createElement("div"); g.className = "bd-ghost"; document.body.appendChild(g); if (typeof DragFx !== "undefined") DragFx.start(d.src, d.x, d.y);
      d.timer = setInterval(() => { if (BD.drag === d && d.lx != null) bdAim(d, d.lx, d.ly); else clearInterval(d.timer); }, 160); }
    e.preventDefault(); bdAim(d, e.clientX, e.clientY); }, { passive: false });
  const up = e => { const d = BD.drag; if (!d) return; if (!d.started) { BD.drag = null; return; }
    bdAim(d, e.clientX, e.clientY); const done = bdEnd(); BD.justDragged = true; setTimeout(() => { BD.justDragged = false; }, 0); if (typeof DragFx !== "undefined") DragFx.end(e.type === "pointerup" && !!done.target && !done.target.err);
    if (e.type === "pointerup") bdDrop(done); };
  document.addEventListener("pointerup", up); document.addEventListener("pointercancel", up);
  // sau khi kéo: không tính là bấm (không mở hộp suất / không "cầm" phim)
  document.addEventListener("click", e => { if (BD.justDragged) { e.stopPropagation(); e.preventDefault(); BD.justDragged = false; } }, true);
  // bấm vào chỗ trống của một phòng: đang "cầm" phim → đặt suất ở giờ đó; chưa cầm → nhắc cách làm
  document.addEventListener("click", e => { const lane = e.target.closest && e.target.closest("[data-bd-lane]"); if (!lane || e.target.closest("[data-bd-show]")) return; const ctx = bdCtx(); if (!ctx) return;
    if (!BD.pick) return toast("Kéo một phim ở khay thả vào đây – hoặc bấm phim để cầm rồi bấm vào giờ muốn chiếu");
    const f = film(BD.pick), dur = f.dur + 15, s0 = bdTimeAt(lane, e.clientX, ctx, dur), err = bdCheck(lane.dataset.bdLane, s0, new Date(s0.getTime() + dur * 60000), null);
    bdDrop({ kind: "film", id: BD.pick, target: { type: "lane", room: lane.dataset.bdLane, s0, err } }); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && BD.drag && BD.drag.started) { bdEnd(); if (typeof DragFx !== "undefined") DragFx.end(false); } });
  // đổi cỡ cửa sổ qua ngưỡng máy tính / điện thoại → vẽ lại để lưới chuyển giữa "vừa màn hình" và "cuộn ngang"
  addEventListener("resize", () => { const sc = $("[data-bd-scroll]"); if (sc && !BD.drag && (sc.dataset.bdMode === "fit") !== bdFit()) render(); }, { passive: true });   // so với lưới đang hiện, không nhớ trạng thái cũ
}
/* khung lọc phim: bấm ra ngoài hoặc Esc thì đóng */
document.addEventListener("click", e => { if (!BD.ff || !e.target.closest || e.target.closest(`[data-ffwrap="${BD.ff}"]`)) return; BD.ff = ""; render(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && BD.ff) { const ns = BD.ff; BD.ff = ""; render(); const b = document.querySelector(`[data-ffwrap="${ns}"] [data-ff-btn]`); b && b.focus(); } });
