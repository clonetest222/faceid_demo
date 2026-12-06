/* Quản lý gọn (BẢN MẪU) – một màn quản lý "ít chữ, bấm mới hiện, kéo là xong":
     1. Doanh thu: một con số lớn + hai ô chọn (ở đâu, ngày nào). Chi tiết (theo rạp / phim / buổi / cách mua) gấp lại, bấm dòng nào mở dòng đó.
     2. Quản lý: chọn loại (phim / rạp / phòng) ở ô chọn → hiện các thẻ. Tìm = gõ vào ô tìm. Thêm = thẻ dấu cộng.
        Sửa / Xem / Xoá = kéo thẻ thả vào ba ô lớn hiện ra ở đáy màn hình (màn cảm ứng: chạm thẻ rồi chạm ô).
   Dữ liệu và mọi việc ghi dùng lại đúng các hàm sẵn có (bcData, filmSheet, cinemaSheet, delete_film_s, delete_room_s) – trang này chỉ là cách bày khác. */
"use strict";
const GON = { ready: false, just: "" };
const gonV = () => S.view.gon || (S.view.gon = { day: "today", scope: "all", open: "", ent: "film", q: "", more: {} });
const GON_ENT = { film: ["Phim", "phim", "clapperboard"], cinema: ["Rạp", "rạp", "building-2"], room: ["Phòng", "phòng", "armchair"] };
const gonShort = c => c.name.replace("CineVin ", "");
const gonUpcoming = pred => S.shows.filter(s => s.status !== "cancelled" && endOf(s) > new Date() && pred(s)).length;
const gonName = id => { const [k, x] = dndSplit(id); return k === "film" ? film(x).title : k === "cinema" ? cinema(x).name : room(x).name; };

/* nối vào các bảng hành động sẵn có của app (chạy ở lần vẽ đầu, khi app.js đã nạp xong) */
function gonInit() {
  if (GON.ready) return; GON.ready = true;
  Object.assign(A, {
    "gon-open"(el) { const v = gonV(), k = el.dataset.v; v.open = v.open === k ? "" : k; GON.just = v.open; save(); render(); },
    "gon-more"(el) { const v = gonV(); v.more[el.dataset.v] = !v.more[el.dataset.v]; save(); render(); },
    "gon-cin"(el) { const v = gonV(); setWorkCinema(el.dataset.v); v.scope = "mine"; v.open = "film"; GON.just = "film"; save(); render(); toast(`Đang xem riêng ${cinema(el.dataset.v).name}`); },
    "gon-add"() { const k = gonV().ent; if (k === "film") filmSheet(null); else if (k === "cinema") cinemaSheet(null); else A["room-new"]({ dataset: { cinema: workCinema().id } }); },
  });
  Object.assign(SEL, {
    "gon-day"(box, val) { gonV().day = val; save(); render(); },
    "gon-scope"(box, val) { const v = gonV(); if (val === "all") v.scope = "all"; else { setWorkCinema(val); v.scope = "mine"; if (v.open === "cinema") v.open = ""; } save(); render(); },
    "gon-ent"(box, val) { const v = gonV(); v.ent = val; v.q = ""; save(); render(); },
  });
  SEARCH_BOXES["gon-q"] = val => { gonV().q = val; };
}

/* ---------- 1. doanh thu ---------- */
function gonMoney(v) {
  const chain = isChainManager(), scope = chain && v.scope === "all" ? "all" : "mine", D = bcData(scope, v.day), wc = workCinema();
  const by = l => l.slice().sort((a, b) => b.rev - a.rev);
  const secs = [
    scope === "all" ? ["cinema", "Theo rạp", "building-2", by(D.byCinema).map(x => ({ name: gonShort(x.c), rev: x.rev, sub: x.sold + " vé", act: `data-act="gon-cin" data-v="${x.c.id}" title="Bấm để xem riêng rạp này"` })), "rạp"] : null,
    ["film", "Theo phim", "clapperboard", by(D.byFilm).map(x => ({ name: x.f.title, rev: x.rev, sub: x.sold + " vé" })), "phim"],
    ["slot", "Theo buổi", "sun-moon", D.slots.map(x => ({ name: x.l, rev: x.rev, sub: x.sold + " vé" })), "buổi"],
    ["channel", "Theo cách mua", "wallet", by(Object.entries(D.byCh).map(([name, rev]) => ({ name, rev }))), "cách mua"],
  ].filter(Boolean);
  /* mở ra chỉ liệt kê mục CÓ doanh thu; phần còn lại gom thành một dòng "N … khác chưa có vé" */
  const sec = ([k, label, icon, every, unit]) => {
    const items = every.filter(x => x.rev > 0), rest = every.length - items.length;
    const open = v.open === k, top = items.slice().sort((a, b) => b.rev - a.rev)[0], max = Math.max(1, ...items.map(x => x.rev)), all = v.more["m-" + k], list = all ? items : items.slice(0, 5);
    const li = x => { const inner = `<span class="min-w-0 flex-1"><span class="block truncate">${esc(x.name)}</span><span class="gon-bar"><i style="width:${Math.round(x.rev / max * 100)}%"></i></span></span>${x.sub ? `<span class="hidden shrink-0 text-xs text-muted sm:inline">${x.sub}</span>` : ""}<span class="w-24 shrink-0 text-right font-medium tabular-nums">${vnd(x.rev)}</span>`; return x.act ? `<li><button type="button" class="gon-li" ${x.act}>${inner}</button></li>` : `<li class="gon-li">${inner}</li>`; };
    return `<div data-gon-sec="${k}"><button type="button" class="gon-row" data-act="gon-open" data-v="${k}" aria-expanded="${open}"><span class="grid size-8 shrink-0 place-items-center rounded-lg bg-secondary text-muted">${ic(icon, "size-4")}</span><span class="shrink-0 whitespace-nowrap font-medium">${label}</span><span class="ml-auto min-w-0 truncate text-sm text-muted">${top && top.rev ? `${esc(top.name)} nhiều nhất` : "chưa có vé"}</span>${ic("chevron-right", "gon-chev size-4 shrink-0 text-muted")}</button>
      ${open ? `<ul class="gon-list ${GON.just === k ? "gon-just" : ""}">${list.map(li).join("")}${items.length > 5 ? `<li><button type="button" class="gon-link" data-act="gon-more" data-v="m-${k}">${all ? "Thu gọn" : `Xem cả ${items.length} ${unit}`}</button></li>` : ""}${!items.length ? `<li class="py-2 text-sm text-muted" data-gon-none>Chưa có vé nào trong khoảng này.</li>` : rest > 0 ? `<li class="px-2 py-1.5 text-xs text-muted" data-gon-rest>${rest} ${unit} khác chưa có vé.</li>` : ""}</ul>` : ""}</div>`;
  };
  const scopeSel = chain ? `<div class="w-[168px]">${selectBox("gon-scope", [["all", "Toàn chuỗi"], ...CINEMAS.filter(c => c.active !== false).map(c => [c.id, gonShort(c)])], scope === "all" ? "all" : wc.id, { act: "gon-scope" })}</div>` : `<span class="text-sm text-muted">${esc(gonShort(wc))}</span>`;
  const html = `<section class="rounded-2xl border border-border bg-surface p-4 sm:p-5" data-gon-money>
      <div class="flex flex-wrap items-center gap-2"><h2 class="mr-auto text-base font-semibold">Doanh thu</h2>${scopeSel}<div class="w-[150px]">${selectBox("gon-day", [["today", "Hôm nay"], ["tomorrow", "Ngày mai"], ["all", "Mọi ngày"]], v.day, { act: "gon-day" })}</div></div>
      <p class="mt-3 text-4xl font-semibold tabular-nums tracking-tight" data-gon-total>${vnd(D.all.rev)}</p>
      <p class="mt-1 text-sm text-muted">${D.all.sold ? `Bán được ${D.all.sold.toLocaleString("vi-VN")} vé` : "Chưa bán được vé nào"} · ${D.all.n.toLocaleString("vi-VN")} suất chiếu</p>
      <div class="mt-3 grid gap-0.5 border-t border-border pt-2">${secs.map(sec).join("")}</div>
    </section>`;
  GON.just = ""; return html;
}

/* ---------- 2. quản lý bằng thẻ ---------- */
function gonCards(v) {
  const chain = isChainManager(), wc = workCinema(), q = (v.q || "").trim().toLowerCase(), has = t => !q || (t || "").toLowerCase().includes(q);
  const ents = chain ? ["film", "cinema", "room"] : ["film", "room"]; if (!ents.includes(v.ent)) v.ent = "film";
  const k = v.ent, [Label, label] = GON_ENT[k];
  const drag = id => `data-dnd="gon:${k}:${esc(id)}" data-dnd-pick data-gon-card="${esc(id)}"`;
  let items, card, limit, wide = k !== "film";
  if (k === "film") { limit = 7; items = S.films.filter(f => has(f.title) || has(f.genre)).sort((a, b) => (a.active === false) - (b.active === false) || a.title.localeCompare(b.title, "vi"));
    card = f => `<div ${drag(f.id)} class="dnd-src gon-card" title="${esc(f.title)}"><span class="relative block aspect-[2/3] overflow-hidden rounded-lg bg-secondary">${f.img ? `<img src="${f.img}" alt="" loading="lazy" draggable="false" class="pointer-events-none size-full object-cover">` : `<span class="grid size-full place-items-center text-muted">${ic("film", "size-6")}</span>`}${f.active === false ? `<span class="absolute inset-x-0 bottom-0 bg-black/70 px-1 py-0.5 text-center text-[11px] text-white">Ngừng chiếu</span>` : ""}</span><span class="mt-1.5 line-clamp-2 text-[13px] font-medium leading-tight">${esc(f.title)}</span></div>`; }
  else if (k === "cinema") { limit = 7; items = CINEMAS.filter(c => has(c.name) || has(c.city));
    card = c => `<div ${drag(c.id)} class="dnd-src gon-card gon-tile ${c.active === false ? "opacity-60" : ""}"><span class="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-muted">${ic("building-2", "size-5")}</span><span class="min-w-0"><span class="block truncate text-sm font-semibold">${esc(gonShort(c))}</span><span class="block truncate text-xs text-muted">${esc(c.city || "")}${c.active === false ? " · tạm đóng" : ""}</span></span></div>`; }
  else { limit = 7; items = roomsOf(wc.id).filter(r => has(r.name) || has(r.kind));
    card = r => `<div ${drag(r.id)} class="dnd-src gon-card gon-tile ${r.active === false ? "opacity-60" : ""}"><span class="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-muted">${ic("armchair", "size-5")}</span><span class="min-w-0"><span class="block truncate text-sm font-semibold">${esc(r.name)}</span><span class="block truncate text-xs text-muted">${capacity({ roomId: r.id })} ghế · ${esc(r.kind || "")}</span></span></div>`; }
  const all = v.more["c-" + k] || !!q, list = all ? items : items.slice(0, limit), canAdd = k === "room" || chain;
  const zones = [["edit", "Sửa", "pencil", ""], k === "room" ? null : ["view", "Xem", "eye", ""], ["del", "Xoá", "trash-2", "gon-del"]].filter(Boolean);
  return `<section class="rounded-2xl border border-border bg-surface p-4 sm:p-5" data-gon-cards>
      <div class="flex flex-wrap items-center gap-2"><h2 class="text-base font-semibold">Quản lý</h2><div class="w-[150px]">${selectBox("gon-ent", ents.map(e => [e, e === "room" ? `Phòng · ${gonShort(wc)}` : GON_ENT[e][0]]), k, { act: "gon-ent" })}</div>
        <div class="relative ml-auto w-full sm:w-[220px]"><span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">${ic("search", "size-4")}</span><input id="gon-q" value="${esc(v.q || "")}" placeholder="Tìm ${label}…" autocomplete="off" aria-label="Tìm ${label}" class="${INPUT} !h-10 pl-9"></div></div>
      <div class="gon-grid ${wide ? "gon-wide" : ""} mt-4">${canAdd && !q ? `<button type="button" class="gon-card gon-add ${wide ? "gon-tile" : ""}" data-act="gon-add">${ic("plus", "size-6")}<span>Thêm ${label}</span></button>` : ""}${list.map(card).join("")}</div>
      ${!list.length ? `<p class="mt-3 text-sm text-muted">${q ? `Không thấy ${label} nào có chữ “${esc(v.q)}”. Thử gõ tên khác.` : `Chưa có ${label} nào. Bấm thẻ dấu cộng để thêm.`}</p>` : ""}
      <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1"><p class="text-xs text-muted">Kéo một thẻ rồi thả vào ô ${zones.map(z => z[1]).join(", ").replace(/, ([^,]*)$/, " hoặc $1")}. Dùng điện thoại: chạm thẻ rồi chạm ô.</p>${!q && items.length > limit ? `<button type="button" class="gon-link ml-auto" data-act="gon-more" data-v="c-${k}">${all ? "Thu gọn" : `Xem cả ${items.length} ${label}`}</button>` : ""}</div>
      <div class="gon-dock" data-gon-dock role="group" aria-label="Thả thẻ vào đây">${zones.map(([z, t, i, cls]) => `<div class="gon-drop ${cls}" data-drop="gact:${z}" data-accept="gon">${ic(i, "size-6")}<span>${t}</span></div>`).join("")}</div>
    </section>`;
}
function vGon() {
  gonInit(); const v = gonV(); v.more = v.more || {};
  return staffShell("gon", "Quản lý gọn", "Bản mẫu", "", `<div class="mx-auto grid max-w-[920px] gap-4" data-gon-root>${gonMoney(v)}${gonCards(v)}</div>`);
}

/* ---------- thả thẻ vào ô Sửa / Xem / Xoá ---------- */
DND.kinds.gon = {
  name: gonName,
  aim(c) {
    if (c.zone !== "gact") return null; const [k, x] = dndSplit(c.id), n = gonName(c.id), chain = isChainManager();
    if (c.zid === "edit") return k !== "room" && !chain ? { err: "Chỉ quản lý chuỗi mới sửa được mục này" } : { label: `Thả để sửa ${n}` };
    if (c.zid === "view") return k === "room" ? null : { label: `Thả để xem doanh thu của ${n}` };
    if (k !== "room" && !chain) return { err: "Chỉ quản lý chuỗi mới xoá được mục này" };
    const up = k === "film" ? gonUpcoming(s => s.filmId === x) : k === "room" ? gonUpcoming(s => s.roomId === x) : 0;
    if (up) return { err: `${n} còn ${up} suất sắp chiếu – chưa xoá được` };
    return { label: `Thả để xoá ${n}` };
  },
  async drop(c) {
    const [k, x] = dndSplit(c.id), n = gonName(c.id);
    if (c.zid === "edit") return k === "film" ? filmSheet(film(x)) : k === "cinema" ? cinemaSheet(cinema(x)) : A["room-edit"]({ dataset: { id: x } });
    if (c.zid === "view") return k === "film" ? bcFilmSheet(x) : bcCinemaSheet(null, x);
    // xoá cả một rạp là việc lớn (mất luôn phòng và suất của rạp) → mở hộp sửa rạp, người dùng bấm "Xoá cơ sở" ở đó
    if (k === "cinema") { cinemaSheet(cinema(x)); return toast("Xoá rạp sẽ xoá cả phòng và suất chiếu của rạp – bấm “Xoá cơ sở” trong hộp này nếu chắc chắn"); }
    if (!confirm(k === "film" ? `Xoá phim “${n}” khỏi kho phim của cả chuỗi?` : `Xoá ${n}?`)) return;
    try {
      if (k === "film") await adminCall("delete_film_s", { p_id: x }, () => { const i = FILMS.findIndex(f => f.id === x); if (i >= 0) FILMS.splice(i, 1); S.films = FILMS; [...DIST].filter(d => d.endsWith("|" + x)).forEach(d => DIST.delete(d)); S.shows = S.shows.filter(s => s.filmId !== x); });
      else await adminCall("delete_room_s", { p_id: x }, () => { const i = ROOMS.findIndex(r => r.id === x); if (i >= 0) ROOMS.splice(i, 1); S.shows = S.shows.filter(s => s.roomId !== x); });
    } catch (e) { return toast(/film_in_use/.test(e.message || "") ? "Phim đã có vé hoặc còn suất – không xoá được. Mở Sửa rồi chọn ngừng chiếu." : e.message === "need_008" ? "Máy chủ chưa chạy migration 008" : Auth.message(e), "bad"); }
    log("admin", `Xoá ${k === "film" ? "phim" : "phòng"} ${n} (${x})`); save(); toast(`Đã xoá ${n}`);
  },
};
