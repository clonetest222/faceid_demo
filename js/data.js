/* Dữ liệu & luật nghiệp vụ: phim, phòng, lịch chiếu, giá, độ tuổi, giữ ghế.
   Trạng thái lưu trong trình duyệt (localStorage); khi có Supabase thì vé/ghế/suất lấy từ máy chủ và cập nhật realtime. */
"use strict";
const RATINGS = { P: 0, K: 0, T13: 13, T16: 16, T18: 18 };
const RATING_TXT = { P: "Mọi lứa tuổi", K: "Dưới 13 tuổi xem cùng cha mẹ/người giám hộ", T13: "Từ đủ 13 tuổi", T16: "Từ đủ 16 tuổi", T18: "Từ đủ 18 tuổi" };
/* Hồ sơ mẫu thay cho dữ liệu dân cư thật mà VNeID trả về */
const IDENTITIES = [
  { key: "an", name: "Nguyễn Văn An", dob: "2004-03-12", note: "22 tuổi – giá U22" },
  { key: "binh", name: "Trần Thị Bình", dob: "2011-08-20", note: "15 tuổi – bị chặn phim T16, T18" },
  { key: "cuc", name: "Lê Thị Cúc", dob: "1958-01-05", note: "68 tuổi – giá người cao tuổi" },
  { key: "gv", name: "Phạm Thu Hà", dob: "1990-11-02", note: "Giáo viên chủ nhiệm" },
];
const seatId = (r, c) => String.fromCharCode(65 + r) + (c + 1);
function seatRows(seats) { const rows = [...new Set(seats.map(s => s[0]))].sort(); return `${seats.length} ghế, hàng ${rows[0]}${rows.length > 1 ? "–" + rows[rows.length - 1] : ""}`; }
/* Phim lấy từ cgv.vn (js/films-cgv.js): f1–f5 giữ đúng nhãn P, K, T13, T16, T18 để bộ kiểm thử dùng; phim sắp chiếu có ngày khởi chiếu, chưa có suất. */
const FILMS = CGV_FILMS.map(f => ({ id: f.id, title: f.title, rating: f.rating, dur: f.dur, genre: f.genre, img: f.img }));
const releaseOf = f => (CGV_BY_ID[f.id] || {}).release || null;
function isUpcoming(f) {
  const m = CGV_BY_ID[f.id]; if (!m || !m.soon) return false;
  const t0 = new Date(); t0.setHours(0, 0, 0, 0);
  if (S.shows.some(s => s.filmId === f.id && s.status !== "cancelled" && new Date(s.start) >= t0)) return false;
  f.release = m.release; return true;
}
/* Chuỗi rạp: Tỉnh/Thành → Rạp (mã 3 số) → Phòng → Suất. Giá vé theo hạng rạp: A (Hà Nội, TP.HCM), B (Vinh, Đà Nẵng).
   Nghệ An có 2 cơ sở cùng TP Vinh để thử tình huống "một nơi nhiều cơ sở". */
const PRICE_TIERS = {
  A: { weekday: { adult: 115000, child: 68000, senior: 83000, u22: 70000 }, wed: { adult: 79000, child: 68000, senior: 79000, u22: 70000 }, weekend: { adult: 135000, child: 68000, senior: 93000, u22: 70000 }, vip: 5500, couple: 26000, gold: 60000, imax: 80000, s3d: { weekday: 32000, weekend: 53000 }, holiday: 11000 },
  B: { weekday: { adult: 70000, child: 50000, senior: 50000, u22: 60000 }, wed: { adult: 60000, child: 50000, senior: 60000, u22: 60000 }, weekend: { adult: 85000, child: 58000, senior: 58000, u22: 60000 }, vip: 5500, couple: 16000, gold: 40000, imax: 60000, s3d: { weekday: 32000, weekend: 32000 }, holiday: 11000 },
};
const CINEMAS = [
  { id: "086", name: "CineVin Vinh Centre", city: "Nghệ An", district: "TP Vinh", address: "Tầng 4, TTTM Vinh Center, 69 Hồ Tùng Mậu, P. Trường Thi", hotline: "1900 6017", tier: "B" },
  { id: "087", name: "CineVin Hưng Dũng", city: "Nghệ An", district: "TP Vinh", address: "Tầng 3, Aeon Vinh, P. Hưng Dũng", hotline: "1900 6017", tier: "B" },
  { id: "054", name: "CineVin Royal City", city: "Hà Nội", district: "Thanh Xuân", address: "B2, Vincom Mega Mall Royal City, 72A Nguyễn Trãi", hotline: "1900 6017", tier: "A" },
  { id: "027", name: "CineVin Long Biên", city: "Hà Nội", district: "Long Biên", address: "Tầng 4, Aeon Mall Long Biên, 27 Cổ Linh", hotline: "1900 6017", tier: "A" },
  { id: "035", name: "CineVin Đồng Khởi", city: "TP. Hồ Chí Minh", district: "Quận 1", address: "Tầng 3, Vincom Center Đồng Khởi, 72 Lê Thánh Tôn", hotline: "1900 6017", tier: "A" },
  { id: "012", name: "CineVin Tân Phú", city: "TP. Hồ Chí Minh", district: "Tân Phú", address: "Tầng 3, Aeon Mall Tân Phú, 30 Bờ Bao Tân Thắng", hotline: "1900 6017", tier: "A" },
  { id: "025", name: "CineVin Đà Nẵng", city: "Đà Nẵng", district: "Hải Châu", address: "Tầng 4, Vincom Đà Nẵng, 910A Ngô Quyền", hotline: "1900 6017", tier: "B" },
];
/* kind: 2D · 3D (phụ thu 3D) · GOLD (ghế premium, phụ thu gold). Mã phòng = <mã rạp>-<phòng> để suất luôn mang mã rạp. */
const ROOM_PLAN = {
  "086": [["R1", "2D", 8, 12, [3, 4, 5]], ["R2", "3D", 7, 10, [3, 4]]],
  "087": [["R1", "2D", 10, 14, [4, 5, 6]], ["R2", "GOLD", 6, 8, [0, 1, 2, 3, 4, 5]]],
  "054": [["R1", "2D", 10, 14, [4, 5, 6]], ["R2", "3D", 8, 12, [3, 4, 5]], ["R3", "GOLD", 6, 8, [0, 1, 2, 3, 4, 5]]],
  "027": [["R1", "2D", 8, 12, [3, 4, 5]], ["R2", "2D", 7, 10, [3, 4]]],
  "035": [["R1", "2D", 10, 14, [4, 5, 6]], ["R2", "3D", 8, 12, [3, 4, 5]], ["R3", "GOLD", 6, 8, [0, 1, 2, 3, 4, 5]]],
  "012": [["R1", "2D", 8, 12, [3, 4, 5]], ["R2", "2D", 7, 10, [3, 4]]],
  "025": [["R1", "2D", 8, 12, [3, 4, 5]], ["R2", "3D", 7, 10, [3, 4]]],
};
const ROOM_KIND_TXT = { "2D": "2D Phụ đề", "3D": "3D Phụ đề", GOLD: "2D Phụ đề · Phòng GOLD", IMAX: "IMAX 2D" };
const ROOM_KINDS = ["2D", "3D", "GOLD", "IMAX"];
/* Mẫu phòng chiếu (thông số phòng, màn hình, ghế, màu, đèn tham khảo thông số rạp thực tế): dùng cho trình thiết kế + dựng 3D + chấm góc nhìn.
   screen.curveRadius = bán kính cong màn (m, 0 = phẳng); góc mở của màn = width / curveRadius (rad) – IMAX 22 m / 30 m ≈ 42°, Grand 24/36 ≈ 38°, Dolby 15/42 ≈ 20°.
   blocks = số ghế từng khối trong một hàng (giữa các khối là lối đi); pitch = bước ghế; rowSpacing = bước hàng; rise = bậc dốc (m). */
const ROOM_PRESETS = {
  standard: { code: "A", name: "Rạp tiêu chuẩn", tagline: "Phòng bậc thang cổ điển, màn phẳng 1.85:1", kind: "2D", rows: 12, blocks: [9, 9], aisle: 1.1, pitch: .58, rowSpacing: 1, rise: .25, firstZ: 6, rowCurve: .006, faceCenter: .6, eyeHeight: 1.18, seatStyle: "standard",
    screen: { width: 12, height: 6.49, bottom: 1.6, curveRadius: 0 }, room: { width: 16, height: 9, wall: "#2a1d1c", floor: "#3a1418", floorAlt: "#24090c", ceiling: "#0d0b0b" }, materials: { upholstery: "#7a1f24", plastic: "#141214", metal: "#3a3a3d" }, lighting: { ambient: "#ffd2a8", ambientIntensity: .55, sconce: "#ffb370", sconceCount: 4, aisle: "#ffb35c" }, fovTarget: 40 },
  imax: { code: "B", name: "IMAX", tagline: "Màn cong khổng lồ 1.43:1, bậc dốc cao", kind: "IMAX", rows: 14, blocks: [6, 14, 6], aisle: 1.2, pitch: .58, rowSpacing: 1.05, rise: .42, firstZ: 7, rowCurve: .01, faceCenter: .8, eyeHeight: 1.15, seatStyle: "standard",
    screen: { width: 22, height: 15.4, bottom: .9, curveRadius: 30 }, room: { width: 26, height: 19, wall: "#161a20", floor: "#14181e", floorAlt: "#0b0e12", ceiling: "#07080a" }, materials: { upholstery: "#2a3442", plastic: "#0f1114", metal: "#45484d" }, lighting: { ambient: "#a9bfd6", ambientIntensity: .45, sconce: "#9fb6d0", sconceCount: 0, aisle: "#8fb3d9" }, fovTarget: 70 },
  dolby: { code: "C", name: "Dolby / GOLD cao cấp", tagline: "Ghế nằm da, phòng hộp đen, màn 2.39:1", kind: "GOLD", rows: 8, blocks: [3, 8, 3], aisle: 1.3, pitch: .92, rowSpacing: 1.75, rise: .5, firstZ: 7, rowCurve: .004, faceCenter: .7, eyeHeight: 1.05, seatStyle: "recliner",
    screen: { width: 15, height: 6.28, bottom: 2, curveRadius: 42 }, room: { width: 20, height: 12, wall: "#0b0b0c", floor: "#121012", floorAlt: "#070607", ceiling: "#040404" }, materials: { upholstery: "#1b1718", plastic: "#0c0c0d", metal: "#2b2b2e" }, lighting: { ambient: "#ff8a8a", ambientIntensity: .22, sconce: "#ff3030", sconceCount: 0, aisle: "#e0161e" }, fovTarget: 48 },
  "4dx": { code: "D", name: "4DX", tagline: "Ghế chuyển động, hiệu ứng gió – nước", kind: "3D", rows: 8, blocks: [4, 4, 4], aisle: .9, pitch: .62, rowSpacing: 1.3, rise: .3, firstZ: 6, rowCurve: 0, faceCenter: 0, eyeHeight: 1.2, seatStyle: "fx",
    screen: { width: 11, height: 5.95, bottom: 1.8, curveRadius: 0 }, room: { width: 16, height: 9, wall: "#15161a", floor: "#1b1d22", floorAlt: "#101114", ceiling: "#08090a" }, materials: { upholstery: "#2c2f36", plastic: "#0e0f12", metal: "#5a5d63" }, lighting: { ambient: "#cfe3ff", ambientIntensity: .4, sconce: "#e8f2ff", sconceCount: 0, aisle: "#4fb7ff" }, fovTarget: 42 },
  luxury: { code: "E", name: "Phòng riêng Luxury", tagline: "Phòng chiếu riêng 8 ghế sofa", kind: "GOLD", rows: 2, blocks: [4], aisle: 0, pitch: 1, rowSpacing: 2, rise: .55, firstZ: 4.1, rowCurve: 0, faceCenter: .5, eyeHeight: 1.05, seatStyle: "luxury",
    screen: { width: 5.4, height: 3.04, bottom: .7, curveRadius: 0 }, room: { width: 8, height: 3.8, wall: "#2a1c14", floor: "#2b1f1a", floorAlt: "#1a120e", ceiling: "#0a0808" }, materials: { upholstery: "#7b4a2b", plastic: "#2b1a12", metal: "#3d3532" }, lighting: { ambient: "#ffcf9e", ambientIntensity: .5, sconce: "#ffb877", sconceCount: 4, aisle: "#ffb066" }, fovTarget: 40 },
  grand: { code: "G", name: "Đại sảnh Grand", tagline: "Rạp thương mại lớn, màn cong 1.85:1", kind: "2D", rows: 25, blocks: [10, 10, 10], aisle: 1.2, pitch: .58, rowSpacing: 1.15, rise: .36, firstZ: 8, rowCurve: .008, faceCenter: .75, eyeHeight: 1.18, seatStyle: "standard",
    screen: { width: 24, height: 13, bottom: 1.8, curveRadius: 36 }, room: { width: 28, height: 15, wall: "#18181c", floor: "#1a1618", floorAlt: "#0e0c0d", ceiling: "#0a0a0c" }, materials: { upholstery: "#8b181b", plastic: "#121214", metal: "#36363a" }, lighting: { ambient: "#ffcf99", ambientIntensity: .5, sconce: "#ffa652", sconceCount: 8, aisle: "#ff9940" }, fovTarget: 52 },
  multiplex: { code: "H", name: "Thương mại 4·16·4", tagline: "Hai cánh 4 ghế + khối giữa 16 ghế, hàng đầu bo góc, hàng cuối ghế đôi", kind: "2D", rows: 11, blocks: [4, 16, 4], aisle: 1.1, pitch: .56, rowSpacing: 1.02, rise: .3, firstZ: 6.5, rowCurve: .006, faceCenter: .7, eyeHeight: 1.18, seatStyle: "standard",
    screen: { width: 14, height: 7.57, bottom: 1.6, curveRadius: 40 }, room: { width: 20, height: 10, wall: "#1f1a1c", floor: "#2a1518", floorAlt: "#170a0c", ceiling: "#0b0a0b" }, materials: { upholstery: "#7a1f24", plastic: "#141214", metal: "#3a3a3d" }, lighting: { ambient: "#ffd2a8", ambientIntensity: .5, sconce: "#ffb370", sconceCount: 6, aisle: "#ffb35c" }, fovTarget: 46,
    // A–C thường · D–J VIP · K ghế đôi · bo hai góc ngoài hàng A
    paint: (i, j, rows, cols) => i === 0 && (j === 0 || j === cols - 1) ? "gap" : i === rows - 1 ? "couple" : i >= 3 ? "vip" : "std" },
};
const ROOM_PRESET_IDS = ["standard", "imax", "dolby", "4dx", "luxury", "grand", "multiplex"];
/** Layout chuẩn hoá của một phòng: layout đã lưu (jsonb) ghi đè lên mẫu; thiếu mẫu → suy từ loại phòng; khối ghế luôn cộng đúng bằng số ghế mỗi hàng */
function roomLayout(r) {
  const base = ROOM_PRESETS[(r.layout && r.layout.preset) || ({ IMAX: "imax", GOLD: "dolby", "3D": "standard" }[r.kind]) || "standard"] || ROOM_PRESETS.standard;
  const L = { preset: base === ROOM_PRESETS.standard && !(r.layout && r.layout.preset) ? "standard" : ((r.layout && r.layout.preset) || Object.keys(ROOM_PRESETS).find(k => ROOM_PRESETS[k] === base)),
    ...base, screen: { ...base.screen }, room: { ...base.room }, materials: { ...base.materials }, lighting: { ...base.lighting }, ...(r.layout || {}) };
  if (r.layout) { for (const k of ["screen", "room", "materials", "lighting"]) if (r.layout[k]) L[k] = { ...base[k], ...r.layout[k] }; }
  // Khối ghế: layout tự ghi (blocks) → dùng, lệch số ghế thì dồn chênh lệch vào khối lớn nhất; khối của mẫu chỉ dùng khi khớp đúng số ghế
  // (phòng cũ chưa có layout giữ lối đi giữa như trước); còn lại = chia đôi có lối đi giữa.
  const cols = r.cols | 0, explicit = !!(r.layout && Array.isArray(r.layout.blocks));
  let blocks = (explicit ? r.layout.blocks : base.blocks).map(b => b | 0).filter(b => b > 0);
  const sum = blocks.reduce((a, b) => a + b, 0);
  if (!blocks.length || sum !== cols) {
    if (explicit && blocks.length && sum > 0) { const i = blocks.indexOf(Math.max(...blocks)); blocks[i] += cols - sum; if (blocks[i] < 1) blocks = null; }
    else blocks = null;
    if (!blocks) { const half = Math.ceil(cols / 2); blocks = cols - half > 0 ? [half, cols - half] : [cols]; } }
  L.blocks = blocks; delete L.rows; return L;
}
/** Thanh "Màn hình" trên sơ đồ 2D, ĐÚNG TỶ LỆ với dàn ghế: bề rộng = rộng màn (m) / rộng dàn ghế (m) × bề rộng lưới ghế (px);
    cong theo bán kính layout.screen.curveRadius (đường gấp 25 điểm x = R·sin a, y = R·(1 − cos a), như màn 3D); nhãn kiểu rạp ảo "MÀN HÌNH · 12 M".
    seat/gap/aisle = kích thước ô ghế, khe, lối đi (px) của lưới đang vẽ, để thanh căn giữa và cùng tỷ lệ với ghế. */
function screenBarHtml(r, { seat = 36, gap = 6, aisle = 12, label = "", cls = "mb-6" } = {}) {
  const L = roomLayout(r), cols = r.cols | 0, nA = Math.max(0, L.blocks.length - 1), R0 = Math.max(0, +L.screen.curveRadius || 0), sw = +L.screen.width || 12;
  const gridPx = cols * seat + Math.max(0, cols - 1) * gap + nA * (aisle + gap), seatW = Math.max(.5, cols * L.pitch + nA * L.aisle);
  const barPx = Math.round(Math.max(Math.min(90, gridPx), Math.min(gridPx * 1.25, sw / seatW * gridPx))), th = R0 > 0 ? Math.min(1.5, sw / R0) : 0, pad = 8;
  let d, sag = 0;
  if (th > .01) { const R = barPx / th, pts = []; sag = R * (1 - Math.cos(th / 2)); for (let t = 0; t <= 24; t++) { const a = (t / 24 - .5) * th; pts.push(`${(pad + barPx / 2 + R * Math.sin(a)).toFixed(1)},${(3 + R * (1 - Math.cos(a))).toFixed(1)}`); } d = "M" + pts.join(" L"); }
  else d = `M${pad},3 L${pad + barPx},3`;
  const h = Math.ceil(sag + 8), txt = label || `Màn hình · ${sw} m`;
  return `<div class="mx-auto flex flex-col items-center ${cls}" style="width:${gridPx}px" data-screen-bar="${th > .01 ? "curved" : "flat"}" data-screen-px="${barPx}"><p class="mb-1 whitespace-nowrap text-center text-[10px] font-medium uppercase tracking-[.25em] text-muted">${txt}</p><svg viewBox="0 0 ${barPx + 2 * pad} ${h}" class="screen-bar block shrink-0" style="width:${barPx + 2 * pad}px;height:auto" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="3" vector-effect="non-scaling-stroke" stroke-linecap="round" class="text-foreground/70"/></svg></div>`;
}
/** Tập chỉ số cột mà SAU nó là lối đi (0-based) */
function aisleAfter(r) { const L = roomLayout(r), s = new Set(); let acc = 0; L.blocks.slice(0, -1).forEach(b => { acc += b; s.add(acc - 1); }); return s; }
/** Vùng trung tâm – khung neon trên sơ đồ, "Chọn ghế tốt nhất" chọn trong vùng này trước. Tự tính cho mọi phòng (kể cả phòng tự thiết kế):
   cột = khối giữa (3 khối trở lên) · hai bên lối giữa (2 khối) · 60 % giữa hàng (1 khối);
   hàng = giữa chiều sâu phòng, chọn theo điểm góc nhìn trung bình trong các cột đó + các hàng sát bên gần bằng điểm (tối đa ~20 % số hàng).
   Hàng toàn ghế đôi / ô trống / bảo trì không vào vùng. Trả về { r0, r1, c0, c1 } (chỉ số 0) hoặc null. */
function centerZone(r) {
  const key = `${r.rows}x${r.cols}|${JSON.stringify(r.layout || null)}|${JSON.stringify(r.seatMap || {})}|${(r.couple || []).join()}|${(r.blocked || []).join()}`;
  if (r._zk === key) return r._z;
  const rows = r.rows | 0, cols = r.cols | 0, B = roomLayout(r).blocks, starts = []; B.reduce((a, b) => (starts.push(a), a + b), 0);
  let c0, c1;
  if (B.length >= 3) { const m0 = B.length % 2 ? (B.length - 1) / 2 : B.length / 2 - 1, m1 = B.length % 2 ? m0 : m0 + 1; c0 = starts[m0]; c1 = starts[m1] + B[m1] - 1; }
  else if (B.length === 2) { const k = Math.max(1, Math.round(Math.min(B[0], B[1]) * .6)); c0 = B[0] - k; c1 = B[0] + k - 1; }
  else { const w = Math.max(1, Math.round(cols * .6)); c0 = Math.floor((cols - w) / 2); c1 = c0 + w - 1; }
  const S3 = typeof Seat3D !== "undefined" ? Seat3D : null, score = [];
  for (let i = 0; i < rows; i++) { let sum = 0, n = 0, single = 0, all = 0;
    for (let j = c0; j <= c1; j++) { const sid = seatId(i, j), k = seatKind(r, sid), t = seatType(k); all++; if (!t.sellable) continue; if ((t.persons || 1) === 1) single++;
      const q = S3 ? S3.rate(r, sid) : null; sum += q ? q.score : 1 - Math.abs(i / Math.max(1, rows - 1) - .6); n++; }
    score.push(single * 2 >= all && n ? sum / n : -1); }
  // như rạp thật: vùng đẹp nằm giữa chiều sâu phòng (không tính hàng ghế đôi cuối) – điểm hình học chỉ để phân định các hàng gần nhau
  let last = rows - 1; while (last > 0 && score[last] < 0) last--;
  for (let i = 0; i < rows; i++) if (score[i] >= 0) score[i] += .35 * (1 - Math.min(1, Math.abs(i / Math.max(1, last) - .5) / .5));
  let b = -1; score.forEach((v, i) => { if (v >= 0 && (b < 0 || v > score[b])) b = i; });
  if (b < 0) { r._zk = key; return r._z = null; }
  const maxN = Math.max(1, Math.min(4, Math.round(rows * .2))), tol = .06; let r0 = b, r1 = b;
  while (r1 - r0 + 1 < maxN) { const up = r0 > 0 ? score[r0 - 1] : -1, dn = r1 < rows - 1 ? score[r1 + 1] : -1, best = Math.max(up, dn);
    if (best < 0 || (best < score[b] - tol && r1 - r0 + 1 >= Math.min(2, maxN))) break; if (dn >= up) r1++; else r0--; }
  r._zk = key; return r._z = { r0, r1, c0, c1 };
}
const inZone = (z, sid) => { if (!z) return false; const i = sid.charCodeAt(0) - 65, j = +sid.slice(1) - 1; return i >= z.r0 && i <= z.r1 && j >= z.c0 && j <= z.c1; };
/** Hàng toàn ghế đôi (sau hàng thường) → tách xa hơn một chút như rạp thật */
const rowGapBefore = (r, i) => { if (i === 0) return false; const kinds = i2 => { const s = new Set(); for (let j = 0; j < r.cols; j++) { const k = seatKind(r, seatId(i2, j)); if (k !== "gap") s.add(seatType(k).persons > 1 ? "multi" : "single"); } return s; };
  const a = kinds(i), p = kinds(i - 1); return a.size === 1 && a.has("multi") && p.has("single"); };
/** Vị trí khung vùng trung tâm trong lưới (px): seat = cỡ ghế, gap = khe, aisle = lối đi, lead = cột chữ hàng, extra = khe thêm trước hàng ghế đôi */
function zoneFrameStyle(r, z, { seat = 36, gap = 6, aisle = 12, lead = 16, extra = 12, pad = 4 } = {}) {
  if (!z) return "";
  const A = [...aisleAfter(r)], step = seat + gap, before = c => A.filter(a => a < c).length, within = A.filter(a => a >= z.c0 && a < z.c1).length;
  let top = 0; for (let i = 0; i < z.r0; i++) top += step + (rowGapBefore(r, i + 1) ? extra : 0);
  let h = 0; for (let i = z.r0; i <= z.r1; i++) h += seat + (i < z.r1 ? gap + (rowGapBefore(r, i + 1) ? extra : 0) : 0);
  const left = lead + gap + z.c0 * step + before(z.c0) * (aisle + gap), w = (z.c1 - z.c0 + 1) * step - gap + within * (aisle + gap);
  return `left:${left - pad}px;top:${top - pad}px;width:${w + pad * 2}px;height:${h + pad * 2}px`;
}
const ROOMS = [];
/** Mẫu phòng lưu tạm trên máy khi máy chủ chưa chạy migration 022 (cột rooms.layout chưa có) */
const ROOMS_LOCAL_LAYOUT = (() => { try { return JSON.parse(localStorage.getItem("cinevin-room-layout") || "{}"); } catch (e) { return {}; } })();
for (const cid in ROOM_PLAN) ROOM_PLAN[cid].forEach(([r, kind, rows, cols, vip], i) => ROOMS.push({ id: `${cid}-${r}`, cinemaId: cid, name: `Phòng ${i + 1}${kind === "2D" ? "" : " · " + kind}`, kind, rows, cols, vip, vipSeats: [], couple: [], blocked: [], seatMap: {}, active: true, note: "" }));
/* Lịch chiếu cố định theo ngày (hôm nay + 9 ngày tới): mọi máy sinh ra cùng một lịch với cùng mã suất,
   nên khi nối Supabase chỉ máy đầu tiên tạo, các máy sau dùng chung. Ghế "đã bán sẵn" sinh theo hạt giống cố định. */
function buildSchedule() {
  const showing = CGV_FILMS.filter(f => !f.soon), fixed = showing.slice(0, 5), rest = showing.slice(5);
  const rows = [], sold = [];
  for (let day = 0; day < 10; day++) {
    // ngày theo giờ Việt Nam: máy ở múi giờ khác vẫn sinh đúng lịch (cùng mã suất, cùng giờ chiếu)
    const vn = new Date(Date.now() + 7 * 3600000 + day * 864e5), Y = vn.getUTCFullYear(), M = vn.getUTCMonth(), D = vn.getUTCDate();
    const ymd = Y + pad(M + 1) + pad(D);
    CINEMAS.forEach((c, ci) => {
      const rooms = ROOMS.filter(r => r.cinemaId === c.id), n = rooms.length;
      // f1–f5 chiếu mỗi ngày ở mọi rạp, rồi xoay vòng các phim còn lại cho tới ~22:00; xếp tuần tự trong từng phòng từ 9:30 (lệch vài phút theo rạp), nghỉ 15 phút dọn phòng
      const next = rooms.map(() => Date.UTC(Y, M, D, 9 - 7, 30 + (ci * 5) % 20)), close = Date.UTC(Y, M, D, 22 - 7, 0);
      let seq = 0, k = 0;
      const put = f => { const ri = next.indexOf(Math.min(...next)), r = rooms[ri], st = new Date(next[ri]), en = new Date(st.getTime() + (f.dur + 15) * 60000);
        next[ri] = Math.ceil(en.getTime() / 300000) * 300000; const id = `${ymd}-${c.id}-${++seq}`;
        rows.push({ id, film_id: f.id, room_id: r.id, cinema_id: c.id, format: ROOM_KIND_TXT[r.kind], start_at: st.toISOString(), end_at: en.toISOString() }); };
      // mỗi ngày một rạp chiếu f1–f5 + 2 phim xoay vòng (đổi theo ngày và rạp), mỗi phim 2–3 suất như rạp thật; 10 ngày × 7 rạp phủ hết phim đang chiếu
      const lineup = [...fixed, rest[(day * 2 + ci * 3) % rest.length], rest[(day * 2 + ci * 3 + 1) % rest.length]];
      while (Math.min(...next) < close && seq < 40) put(lineup[k++ % lineup.length]);
    });
  }
  return { rows, sold };
}
const newProfile = name => ({
  user: { name: name || "Khách", linked: false, dob: null, key: null, verifiedAt: null, faceScore: null, points: 120, refunds: 0 },
  teacher: { linked: false, name: null, dob: null, org: "Trường THCS Lê Lợi (dữ liệu mẫu)" },
  dependents: [],
});
function seedState() {
  const sch = buildSchedule();
  const shows = sch.rows.map(r => ({ id: r.id, filmId: r.film_id, roomId: r.room_id, cinemaId: r.cinema_id, format: r.format, start: r.start_at, end: r.end_at }));
  const seats = {}; shows.forEach(s => seats[s.id] = {}); sch.sold.forEach(x => seats[x.show_id][x.seat] = { st: "sold" });
  return {
    v: 7, day: new Date().toDateString(), view: {},
    params: { holdMin: 5, refundMin: 45, refundLimit: { Member: 2, U22: 2, VIP: 3, VVIP: 4 }, maxTickets: 8, spot: 5, groupMin: 10, parentRequired: ["T13", "T16", "T18"], groupDiscount: 0.15 },
    prices: PRICE_TIERS, cinemas: CINEMAS,
    profiles: {}, user: newProfile().user, teacher: newProfile().teacher, dependents: [],
    films: FILMS.map(f => ({ ...f })), rooms: ROOMS, shows, seats, tickets: [], groups: [], gifts: [], logs: [], verifs: [], draft: null,
  };
}
/* ---------- Store (localStorage + đồng bộ tab) ---------- */
const Store = (() => {
  const KEY = "cinevin-state-v7";
  function load() { try { const raw = localStorage.getItem(KEY); if (raw) { const s = JSON.parse(raw); if (s && s.v === 7 && s.day === new Date().toDateString()) return s; } } catch (e) {} return seedState(); }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  function reset() { try { localStorage.removeItem(KEY); } catch (e) {} return seedState(); }
  function onRemoteChange(cb) { window.addEventListener("storage", e => { if (e.key === KEY && e.newValue) cb(); }); }
  return { load, save, reset, onRemoteChange };
})();
let S = Store.load();
const save = () => Store.save(S);
/** Mỗi tài khoản có hồ sơ riêng trên thiết bị (liên kết VNeID, passkey, người phụ thuộc, vai giáo viên) */
function bindProfile() {
  const u = Auth.user; if (!u) return;
  const p = S.profiles[u.username] || (S.profiles[u.username] = newProfile(u.name));
  if (!p.user.linked) p.user.name = u.name;
  // có migration 005: liên kết VNeID, điểm, tuỳ chọn là của máy chủ (đổi thiết bị vẫn còn); passkey, người phụ thuộc, vai giáo viên vẫn theo thiết bị
  if (Remote.v5 && u.token) {
    if (u.citizenKey) Object.assign(p.user, { linked: true, key: u.citizenKey, name: u.name, dob: u.dob, verifiedAt: u.vneidAt, method: u.vneidMethod || p.user.method });
    else Object.assign(p.user, { linked: false, key: null, dob: null, verifiedAt: null, name: u.name });
    if (u.points != null) p.user.points = u.points;
    p.user.confirmEvery = !!u.confirmEvery;
  }
  S.user = p.user; S.teacher = p.teacher; S.dependents = p.dependents;
}
const film = id => S.films.find(f => f.id === id) || { id, title: "Phim mới", rating: "P", dur: 100, genre: "", img: null };
const room = id => S.rooms.find(r => r.id === id) || S.rooms[0];
/* ---------- chuỗi rạp ---------- */
const cinema = id => CINEMAS.find(c => c.id === id) || CINEMAS[0];
const cinemaOf = sh => cinema(sh && (sh.cinemaId || String(sh.roomId || "").split("-")[0]));
const cities = () => [...new Set(CINEMAS.filter(c => c.active !== false).map(c => c.city))];
/* ---------- danh mục từ máy chủ (migration 006/008): rạp, phòng, phim, phân phối – thay cho dữ liệu mẫu ----------
   Dòng nhận vào là dòng CSDL, tên cột tiếng Việt (migration 025 – supabase/ten_tieng_viet.md); đối tượng trong app giữ tên cũ. */
const DIST = new Set();   // cặp "rạp|phim" đã bị bỏ phân phối
const SEED_ORDER = CINEMAS.map(c => c.id);   // giữ thứ tự hiển thị như dữ liệu mẫu (rạp nhà trước), rạp mới thêm xếp sau theo mã
const seedRank = id => { const i = SEED_ORDER.indexOf(id); return i < 0 ? 1000 + Number(id) : i; };
function applyCatalog({ cinemas, rooms, films, cinemaFilms, seatTypes, priceTiers, settings } = {}) {
  applyHoldCfg(cinemas, settings);
  if (cinemas && cinemas.length) { CINEMAS.length = 0; [...cinemas].sort((a, b) => seedRank(a.id) - seedRank(b.id)).forEach(c => CINEMAS.push({ id: c.id, name: c.ten, city: c.thanh_pho, district: c.quan_huyen || "", address: c.dia_chi || "", hotline: c.duong_day_nong || "", tier: c.hang || "B", prices: c.gia_ve && c.gia_ve.weekday ? c.gia_ve : null, active: c.hoat_dong !== false })); }
  if (rooms && rooms.length) { ROOMS.length = 0; rooms.forEach(r => ROOMS.push({ id: r.id, cinemaId: r.rap_id, name: r.ten, kind: r.loai || "2D", rows: r.so_hang, cols: r.so_cot, vip: r.hang_vip || [], vipSeats: r.ghe_vip || [], couple: r.ghe_doi || [], blocked: r.ghe_khoa || [], seatMap: r.so_do_ghe || {}, active: r.hoat_dong !== false, note: r.ghi_chu || "", layout: r.bo_cuc !== undefined ? r.bo_cuc : ((ROOMS_LOCAL_LAYOUT[r.id]) || null) })); S.rooms = ROOMS; }
  if (films && films.length) { FILMS.length = 0; films.forEach(f => { FILMS.push({ id: f.id, title: f.tieu_de, rating: f.do_tuoi, dur: f.thoi_luong, genre: f.the_loai || "", img: localImg(f.anh) || null, active: f.hoat_dong !== false, release: null });
      // migration 020: mô tả, ngày khởi chiếu, trạng thái… lưu trên máy chủ → ghi đè bộ mẫu trong js/films-cgv.js
      if (f.tom_tat != null || f.khoi_chieu || f.trang_thai) CGV_BY_ID[f.id] = { ...(CGV_BY_ID[f.id] || {}), id: f.id, desc: f.tom_tat || (CGV_BY_ID[f.id] || {}).desc || "", release: f.khoi_chieu || null, soon: f.trang_thai === "soon", backdrop: localImg(f.anh_nen || f.anh) || null, director: f.dao_dien || "", cast: f.dien_vien || "", unrated: !!f.chua_phan_loai, hot: !!f.noi_bat }; }); S.films = FILMS; }
  if (seatTypes && seatTypes.length) setSeatTypes(seatTypes.map(t => ({ id: t.id, name: t.ten, persons: t.so_nguoi || 1, surchargeA: Number(t.phu_thu_a) || 0, surchargeB: Number(t.phu_thu_b) || 0, fixedA: t.gia_co_dinh_a == null ? null : Number(t.gia_co_dinh_a), fixedB: t.gia_co_dinh_b == null ? null : Number(t.gia_co_dinh_b), color: t.mau_sac || "gray", icon: t.bieu_tuong || null, sellable: t.ban_duoc !== false, sort: t.thu_tu ?? 100, builtin: !!t.co_san, active: t.hoat_dong !== false })));
  if (priceTiers && priceTiers.length) priceTiers.forEach(t => { if (t.gia_ve && t.gia_ve.weekday) PRICE_TIERS[t.id] = { ...PRICE_TIERS[t.id], ...t.gia_ve }; });
  if (cinemaFilms) { DIST.clear(); cinemaFilms.forEach(x => { if (!x.hoat_dong) DIST.add(x.rap_id + "|" + x.phim_id); }); }
}
const filmAt = (cid, fid) => !DIST.has(cid + "|" + fid);
/** Phim đang chiếu được tại một rạp: còn hoạt động và được phân phối */
const filmsAt = cid => S.films.filter(f => f.active !== false && filmAt(cid, f.id));
const isBlocked = (r, sid) => isBlockedKind(seatKind(r, sid));
const cinemasIn = city => CINEMAS.filter(c => c.city === city);
/** Rạp khách đang xem (nhớ trên thiết bị). Mặc định rạp đầu tiên của chuỗi. */
const CINEMA_KEY = "cinevin-cinema";
function curCinema() { let id = null; try { id = localStorage.getItem(CINEMA_KEY); } catch (e) {} return cinema(id || "086"); }
function setCurCinema(id) { try { localStorage.setItem(CINEMA_KEY, id); } catch (e) {} }
/** Rạp của nhân viên/quản lý: máy chủ (006) gắn cinema_id; quản lý chuỗi (null) chọn rạp đang thao tác. */
const STAFF_DEMO_CINEMA = { nhanvien: "086", quanlyvinh: "086", kythuat: "086" };
function staffCinemaId() { const u = Auth.user; if (!u) return null; if (u.cinemaId !== undefined) return u.cinemaId; return STAFF_DEMO_CINEMA[u.username] ?? null; }
const isChainManager = () => Auth.user && Auth.user.role === "quanly" && staffCinemaId() === null;
function workCinema() { const fixed = staffCinemaId(); if (fixed) return cinema(fixed); let id = null; try { id = localStorage.getItem("cinevin-work-cinema"); } catch (e) {} return cinema(id || "086"); }
function setWorkCinema(id) { try { localStorage.setItem("cinevin-work-cinema", id); } catch (e) {} }
const showsOf = cid => S.shows.filter(s => cinemaOf(s).id === cid && s.status !== "cancelled");
const roomsOf = cid => S.rooms.filter(r => r.cinemaId === cid);
const formatOf = sh => sh.format || ROOM_KIND_TXT[(room(sh.roomId) || {}).kind] || "2D Phụ đề";
/** "CineVin Vinh Centre · Phòng 2 · 3D" – nơi chiếu in trên vé, lịch, quầy */
const placeOf = sh => `${cinemaOf(sh).name} · ${room(sh.roomId).name}`;
/** Giá thường / VIP (người lớn) của một suất, cho chú giải sơ đồ ghế */
/** Giá từng loại ghế có trong phòng của suất: { std, vip, …, types: [{ id, name, price, n }] } */
function priceLegend(sh) {
  const r = room(sh.roomId), out = {}, n = {};
  for (let i = 0; i < r.rows; i++) for (let j = 0; j < r.cols; j++) { const sid = seatId(i, j), k = seatKind(r, sid); n[k] = (n[k] || 0) + 1; if (!isBlockedKind(k) && out[k] == null) out[k] = seatPrice(sh, sid); }
  // loại nhiều chỗ: giá hiện cho cả nhóm (ví dụ ghế đôi = 2 ghế)
  const types = seatTypeList().filter(t => n[t.id]).map(t => { let price = out[t.id] ?? null; if (price != null && t.persons > 1) { const first = (() => { for (let i = 0; i < r.rows; i++) for (let j = 0; j < r.cols; j++) { const sid = seatId(i, j); if (seatKind(r, sid) === t.id) return sid; } })(); const unit = seatUnit(r, first); price = unit.reduce((a, m) => a + seatPrice(sh, m), 0); return { ...t, price, n: n[t.id], unitSize: unit.length }; } return { ...t, price, n: n[t.id], unitSize: 1 }; });
  const base = out.std ?? (types.find(t => t.price != null) || {}).price ?? 0;
  return { ...out, std: base, types, hasVip: out.vip != null, hasCouple: out.couple != null };
}
const show = id => S.shows.find(s => s.id === id);
const ON = () => Remote.online;
/** Vé của tôi: tôi mua, hoặc bạn mua cho tôi (viewer_user) */
const mine = t => !!Auth.user && (t.ownerUser === Auth.user.username || t.viewerUser === Auth.user.username);

/* Hàm máy chủ có bản kiểm tra vai trò (migration 004): gọi bản đó kèm token */
const RPC4 = { sell_order: "sell_order_u", refund_ticket: "refund_ticket_u", create_group: "create_group_u", admit_ticket: "admit_ticket_s", scan_member: "scan_member_s", member_spot: "member_spot_s", group_update: "group_update_s", add_show: "add_show_s", reset_demo: "reset_demo_s", reset_citizen_face: "reset_citizen_face_s" };
async function rpcAuth(name, args) {
  if (Remote.v4 && RPC4[name]) return Remote.rpc(RPC4[name], { p_token: Auth.token, ...args });
  return Remote.rpc(name, args);
}
/** Gọi RPC khi trực tuyến; ngoại tuyến trả về `offline` để xử lý cục bộ. Lỗi → thông báo, trả về null. */
async function call(name, args, offline = true) {
  if (!ON()) return offline;
  try { return await rpcAuth(name, args); }
  catch (e) {
    console.warn(name, e);
    toast(/hold_expired/.test(e.message) ? "Ghế đã hết hạn giữ" : /forbidden|not_logged_in/.test(e.message) ? Auth.message(e) : "Lỗi kết nối máy chủ – thử lại", "bad");
    if (/not_logged_in/.test(e.message)) { Auth.logout(); go("dangnhap"); }
    return null;
  }
}
function log(type, msg, ok = true) {
  if (type === "passkey") logVerif("passkey", ok, { key: S.user.key, method: (S.user.passkey && S.user.passkey.label) || "passkey", detail: { msg } });
  if (type === "doc") logVerif("doc", ok, { method: "kiểm tra giấy tờ tại rạp", detail: { msg } });
  if (ON()) { Remote.rpc("add_log", { p_type: type, p_msg: msg, p_ok: ok }).catch(() => {}); return; }
  S.logs.unshift({ t: new Date().toISOString(), type, msg, ok }); S.logs = S.logs.slice(0, 400);
}
async function logVerif(kind, ok, { key = null, method = "", detail = {} } = {}) {
  if (!Remote.v2 || !Remote.ensureClient()) return null;
  try { return await Remote.rpc("log_verification", { p_kind: kind, p_ok: ok, p_key: key, p_account: (S.user && S.user.name) || "Khách", p_device: Remote.DEVICE, p_method: method, p_detail: detail }); } catch (e) { return null; }
}
function tier() { if (S.user.linked && ageAt(S.user.dob, new Date()) <= 22) return "U22"; return S.user.points >= 4000 ? "VIP" : "Member"; }

/* ---------- giá & độ tuổi ---------- */
/* ---------- loại ghế: danh mục tự định nghĩa (011), mặc định 4 loại; mỗi loại: số người ngồi, phụ thu theo hạng rạp, màu, biểu tượng, có bán hay không ---------- */
const SEAT_TYPES = {};
const SEAT_TYPE_DEFAULTS = [
  { id: "std", name: "Thường", persons: 1, surchargeA: 0, surchargeB: 0, fixedA: null, fixedB: null, color: "gray", icon: null, sellable: true, sort: 1, builtin: true },
  { id: "vip", name: "VIP", persons: 1, surchargeA: 5500, surchargeB: 5500, fixedA: null, fixedB: null, color: "amber", icon: "crown", sellable: true, sort: 2, builtin: true },
  { id: "couple", name: "Ghế đôi", persons: 2, surchargeA: 26000, surchargeB: 16000, fixedA: null, fixedB: null, color: "rose", icon: "heart", sellable: true, sort: 3, builtin: true },
  { id: "blocked", name: "Bảo trì", persons: 1, surchargeA: 0, surchargeB: 0, fixedA: null, fixedB: null, color: "gray", icon: "wrench", sellable: false, sort: 99, builtin: true },
];
function setSeatTypes(list) { for (const k in SEAT_TYPES) delete SEAT_TYPES[k]; list.forEach(t => SEAT_TYPES[t.id] = { ...t }); }
setSeatTypes(SEAT_TYPE_DEFAULTS);
const seatTypeList = () => Object.values(SEAT_TYPES).filter(t => t.active !== false).sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
/** Ô trống (không đặt ghế – bo góc hàng, chừa lối): không phải loại ghế trong bảng giá, lưu ở layout.gaps của phòng */
const GAP_TYPE = { id: "gap", name: "Ô trống", persons: 1, surchargeA: 0, surchargeB: 0, fixedA: null, fixedB: null, color: "gray", icon: null, sellable: false, sort: 100, builtin: true, gap: true };
const seatType = id => id === "gap" ? GAP_TYPE : SEAT_TYPES[id] || SEAT_TYPES.std;
/* ---------- màu loại ghế ----------
   4 loại mặc định (Thường, VIP, Ghế đôi, Bảo trì) CỐ ĐỊNH một màu ở mọi phòng, mọi màn – không lấy theo dữ liệu máy chủ
   (máy chủ từng lưu "Thường" = violet nên ghế thường cả chuỗi thành tím ở sơ đồ khách và 3D, còn trình thiết kế vẫn xám).
   Loại tự tạo: mã màu RGB #rrggbb người tạo chọn; dữ liệu cũ dạng tên màu (sky, violet…) đổi sang mã tương ứng.
   Lớp CSS ở css/app.css (.stc-*); loại tự tạo lấy màu qua biến --tc sinh trong <style id="seat-type-css">. */
const SEAT_BUILTIN_IDS = ["std", "vip", "couple", "blocked"];
const SEAT_FIXED_HEX = { std: "#8b8b95", vip: "#f59e0b", couple: "#ec4899", blocked: "#8b8b95" };
const SEAT_LEGACY_HEX = { gray: "#8b8b95", amber: "#f59e0b", rose: "#ec4899", sky: "#0ea5e9", violet: "#8b5cf6", green: "#16a34a", orange: "#f97316" };
const isBuiltinSeat = t => !!t && SEAT_BUILTIN_IDS.includes(t.id);
/** Mã màu #rrggbb của một loại ghế (loại mặc định: màu cố định) */
const seatHex = t => { if (isBuiltinSeat(t)) return SEAT_FIXED_HEX[t.id]; const c = String((t && t.color) || ""); return /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : SEAT_LEGACY_HEX[c] || SEAT_LEGACY_HEX.sky; };
let seatCssKey = "";
function seatTypeCss() {
  if (typeof document === "undefined") return;
  const cs = Object.values(SEAT_TYPES).filter(t => !isBuiltinSeat(t)), key = cs.map(t => t.id + seatHex(t)).join();
  if (key === seatCssKey && document.getElementById("seat-type-css")) return; seatCssKey = key;
  let el = document.getElementById("seat-type-css"); if (!el) { el = document.createElement("style"); el.id = "seat-type-css"; document.head.appendChild(el); }
  el.textContent = cs.map(t => `.stc-x-${t.id}{--tc:${seatHex(t)}}`).join("\n");
}
/** Màu loại ghế → lớp CSS: ghế trên sơ đồ (seat), nút công cụ / thẻ (tool), ô chú giải (dot) */
function seatColor(t, part) {
  t = t || SEAT_TYPES.std;
  if (isBuiltinSeat(t)) return `stc stc-${t.id} stc-${part}`;
  seatTypeCss(); return `stc stc-c stc-x-${t.id} stc-${part}${t.sellable === false ? " stc-ns" : ""}`;
}
/** Màu ghế trong phòng 3D: loại mặc định giữ tông nhung cố định; loại tự tạo = màu RGB đã chọn, làm tối thành tông nhung để giữ không khí rạp */
const SEAT_HEX_3D = { std: "#7a1f24", vip: "#8a5a16", couple: "#8c2460", blocked: "#2a2729" };
function seat3dHex(t) {
  if (t && SEAT_HEX_3D[t.id]) return SEAT_HEX_3D[t.id];
  const h = seatHex(t), v = [1, 3, 5].map(i => Math.round(parseInt(h.slice(i, i + 2), 16) * .55));
  return "#" + v.map(x => x.toString(16).padStart(2, "0")).join("");
}
const SEAT_ICONS = ["crown", "heart", "sofa", "armchair", "users", "star", "gem", "sparkles", "baby", "accessibility", "wrench", "ban"];
/** Loại ghế của một ghế: sơ đồ theo ghế (011) → mảng 009 → hàng VIP (006) → thường. Loại đã xoá → thường. */
function seatKind(r, sid) {
  const m = r.seatMap && r.seatMap[sid]; if (m === "gap") return "gap"; if (m && SEAT_TYPES[m]) return m;
  if (r.layout && Array.isArray(r.layout.gaps) && r.layout.gaps.includes(sid)) return "gap";
  if ((r.blocked || []).includes(sid)) return "blocked";
  if ((r.couple || []).includes(sid)) return "couple";
  if ((r.vipSeats || []).includes(sid) || (r.vip || []).includes(sid.charCodeAt(0) - 65)) return "vip";
  return "std";
}
const isBlockedKind = k => seatType(k).sellable === false;
/** Ghế nhiều chỗ (đôi 2, ghế 3, sofa 4…) chiếm n ghế liền nhau trong hàng: trả về Map ghế → các ghế cùng nhóm (ghế đầu đứng trước) */
function seatGroups(r) {
  const key = `${r.rows}x${r.cols}|${JSON.stringify(r.seatMap || {})}|${(r.couple || []).join()}|${Object.keys(SEAT_TYPES).join()}|${JSON.stringify(r.layout || null)}`;
  if (r._gk === key && r._g instanceof Map) return r._g;
  const g = new Map();
  for (let i = 0; i < r.rows; i++) { let j = 0; while (j < r.cols) { const sid = seatId(i, j), k = seatKind(r, sid), ty = seatType(k);
    if (ty.persons > 1 && ty.sellable) { const aisles = aisleAfter(r); const members = [sid]; let jj = j + 1; while (jj < r.cols && members.length < ty.persons && !aisles.has(jj - 1) && seatKind(r, seatId(i, jj)) === k) { members.push(seatId(i, jj)); jj++; } members.forEach(m => g.set(m, members)); j = jj; }
    else j++; } }
  r._gk = key; r._g = g; return g;
}
/** Các ghế đi cùng một nút trên sơ đồ: ghế nhóm → cả nhóm, ghế thường → chính nó */
const seatUnit = (r, sid) => seatGroups(r).get(sid) || [sid];
/** Bảng giá của rạp: bảng riêng (quản lý tự đặt) hoặc bảng theo hạng A/B */
const tierOf = c => (c && c.prices && c.prices.weekday) ? c.prices : (PRICE_TIERS[(c || {}).tier] || PRICE_TIERS.B);
const isVip = (r, sid) => seatKind(r, sid) === "vip";
const isCouple = (r, sid) => seatKind(r, sid) === "couple";
const SEAT_KIND_TXT = new Proxy({}, { get: (_, k) => seatType(k).name });
/** Loại ngày của suất: thứ Tư vui vẻ · cuối tuần (T6, T7, CN) · ngày thường */
function dayType(sh) { const d = new Date(sh.start).getDay(); return d === 3 ? "wed" : (d === 0 || d === 5 || d === 6) ? "weekend" : "weekday"; }
/** Giá một ghế = bảng giá của rạp [loại ngày][đối tượng] + phụ thu ghế VIP + phụ thu 3D / phòng GOLD */
function seatPrice(sh, sid, aud = "adult") {
  const r = room(sh.roomId), c = cinemaOf(sh), t = tierOf(c), dt = dayType(sh);
  let p = t[dt][aud] ?? t[dt].adult;
  // loại ghế: ghế nhiều chỗ (đôi, ghế 3, sofa…) chiếm n ghế liền – mỗi ghế thành viên = giá cơ bản + phụ thu chia đều; cả nhóm = giá cơ bản × n + phụ thu
  const ty = seatType(seatKind(r, sid)), sur = Number(c.tier === "A" ? ty.surchargeA : ty.surchargeB) || 0, fixed = c.tier === "A" ? ty.fixedA : ty.fixedB;
  // giá cứng: giá cố định cho MỖI ghế, không theo ngày, đối tượng hay loại phòng (ghế đôi = giá cứng × 2)
  if (fixed != null) return fixed;
  p += ty.persons > 1 ? Math.round(sur / seatUnit(r, sid).length) : sur;
  if (r.kind === "3D") p += t.s3d[dt === "weekend" ? "weekend" : "weekday"];
  if (r.kind === "GOLD") p += t.gold;
  if (r.kind === "IMAX") p += t.imax || t.gold;
  return p;
}
function audience(age) { if (age == null) return { label: "Người lớn", key: "adult", disc: 0 }; if (age < 13) return { label: "Trẻ em", key: "child", disc: 0 }; if (age <= 22) return { label: "U22", key: "u22", disc: 0 }; if (age >= 60) return { label: "Người cao tuổi", key: "senior", disc: 0 }; return { label: "Người lớn", key: "adult", disc: 0 }; }
const AUD_KEY = { adult: "adult", child: "child", u22: "u22", senior: "senior" };
function viewerInfo(v, when) {
  if (v.kind === "self") return S.user.linked ? { name: S.user.name, age: ageAt(S.user.dob, when), verified: true, level: "VNeID" } : { name: S.user.name + " (chưa xác thực)", age: null, verified: false, level: null };
  if (v.kind === "dep") { const d = S.dependents.find(x => x.id === v.depId); return d ? { name: d.name, age: ageAt(d.dob, when), verified: d.level === "VNeID", level: d.level } : { name: "?", age: null, verified: false }; }
  // bạn đi cùng có tài khoản: máy chủ đã trả tên, đã xác thực chưa, tuổi tại ngày chiếu
  if (v.kind === "friend") return v.verified ? { name: v.name, age: v.age, verified: true, level: "VNeID", user: v.user } : { name: v.name + " (chưa xác thực)", age: null, verified: false, level: null, user: v.user };
  return { name: "Người đi cùng", age: null, verified: false, level: null };
}
function checkOrder(sh, assigns) {
  const f = film(sh.filmId), min = RATINGS[f.rating];
  const res = assigns.map(a => {
    const vi = viewerInfo(a.viewer, sh.start); const r = { ...vi, block: false, needDoc: false, reason: "" };
    if (vi.age != null && min > 0 && vi.age < min) { r.block = true; r.reason = `Chưa đủ ${min} tuổi tại ngày chiếu (${vi.age} tuổi)`; }
    else if (min > 0 && (vi.age == null || vi.level === "Cam kết")) { r.needDoc = true; r.reason = "Chưa xác thực tuổi – kiểm tra giấy tờ tại cửa"; }
    return r;
  });
  let orderErr = "";
  if (f.rating === "K") {
    const hasChild = res.some(r => r.age != null && r.age < 13), hasAdult = res.some(r => (r.age != null && r.age >= 18) || r.age == null);
    if (hasChild && !hasAdult) orderErr = "Phim K: trẻ dưới 13 tuổi phải đi cùng cha mẹ hoặc người giám hộ – thêm vé người lớn vào đơn.";
    res.forEach(r => { if (r.age == null) { r.needDoc = true; r.reason = "Phim K: kiểm tra người lớn đi kèm tại cửa"; } });
  }
  return { res, orderErr, ok: !orderErr && !res.some(r => r.block) };
}

/* ---------- ghế & giữ chỗ ---------- */
/* Đồng hồ máy khách có thể nhanh hơn máy chủ vài giây: ghế người khác giữ chỉ coi là "hết hạn" sau hạn giữ + HOLD_GRACE,
   để sơ đồ không báo trống trước khi máy chủ thật sự nhả (bấm thanh toán lúc đó sẽ bị từ chối). */
const HOLD_GRACE = 5000;
function seatState(showId, sid) { const s = S.seats[showId]?.[sid]; if (!s) return null; if (s.st === "held" && new Date(s.until).getTime() + HOLD_GRACE < Date.now()) { delete S.seats[showId][sid]; return null; } return s; }
/** Chỉ có giá trị trong lúc vẽ một trang (app.js đặt rồi xoá): nhớ kết quả tính theo suất để không đếm lại hàng trăm ghế nhiều lần */
let RENDER_MEMO = null;
const showDayKey = s => { const m = RENDER_MEMO; if (!m) return dayKey(s.start); let v = m.dk.get(s.id); if (v === undefined) m.dk.set(s.id, v = dayKey(s.start)); return v; };
function freeSeats(s) { const m = RENDER_MEMO; if (m) { const v = m.free.get(s.id); if (v !== undefined) return v; } const n = freeSeatsNow(s); if (m) m.free.set(s.id, n); return n; }
function freeSeatsNow(s) { const r = room(s.roomId); let n = 0; for (let i = 0; i < r.rows; i++) for (let j = 0; j < r.cols; j++) { const sid = seatId(i, j); if (!isBlocked(r, sid) && !seatState(s.id, sid)) n++; } return n; }
const capacity = s => { const m = RENDER_MEMO; if (m) { const v = m.cap.get(s.roomId); if (v !== undefined) return v; } const r = room(s.roomId), inRoom = sid => { const i = sid.charCodeAt(0) - 65, j = +sid.slice(1) - 1; return i < r.rows && j < r.cols; }, n = r.rows * r.cols - (r.blocked || []).filter(inRoom).length - ((r.layout && r.layout.gaps) || []).filter(inRoom).length; if (m) m.cap.set(s.roomId, n); return n; };
const soldCount = s => Object.values(S.seats[s.id] || {}).filter(x => x.st === "sold").length;
/* Giữ ghế CHỈ ở bước thanh toán. Lúc chọn trên sơ đồ, ghế chỉ nằm trong đơn nháp trên máy (d.seats, d.until = null) – người khác vẫn thấy trống.
   Bấm "Tiếp tục thanh toán" → draftHold() gọi hold_seat cho cả đơn (d.until = hạn giữ, đồng hồ 5 phút chạy từ đây).
   Quay lại sơ đồ → draftUnhold() nhả giữ, vẫn nhớ ghế đã chọn. */
/* Giữ ghế bằng Redis distributed lock (Edge Function seat-lock): một script Lua nguyên tử giữ cả đơn hoặc không ghế nào,
   khoá mang mã đơn + tự hết hạn; Postgres (bảng giu_ghe, khoá suat_id+ghe) vẫn là chốt cuối.
   Hàm chưa deploy / chưa cấu hình Redis → trả null để dùng hold_seat trực tiếp như trước. */
let SEAT_LOCK = true;
async function seatLock(action, showId, seats, hold, ttlMs) {
  if (!SEAT_LOCK || !ON() || !seats.length) return null;
  try { return await Remote.seatLock({ action, show: showId, seats, hold, ttl_ms: ttlMs }); }
  catch (e) { if (/not_deployed|redis_not_configured|Failed to send a request/i.test(e.message || "")) SEAT_LOCK = false; console.warn("seat-lock:", e.message); return null; }
}
/** Nhả ghế đơn nháp trên máy chủ: qua seat-lock (Redis + DB) nếu có, không thì release_hold */
async function draftRelease(d) { if (!ON()) return; if (!(await seatLock("release", d.showId, d.seats.slice(), d.id))) Remote.rpc("release_hold", { p_hold: d.id }).catch(() => {}); }
/* Khoá ngay lúc bấm ghế (khi có seat-lock): ghế hiện viền gạch (không rung) trong lúc Redis quyết định ai được ghế.
   Có kết quả: thắng → ghế đỏ (đã giữ thật theo số phút quản lý đặt cho rạp); thua → ghế xám ⌛ "người khác đang giữ".
   Hai người bấm cùng 1 ms thì cả hai cùng thấy viền chờ như nhau, không ai thấy đỏ trước khi Redis xác nhận. */
const SEAT_PENDING = new Set();
async function seatPick(d, list) {
  const showId = d.showId;
  if (list.some(sid => d.seats.includes(sid))) {   // bỏ chọn → nhả khoá ngay cho người khác
    d.seats = d.seats.filter(sid => !list.includes(sid)); list.forEach(sid => { const s = S.seats[showId]?.[sid]; if (s && s.by === d.id) delete S.seats[showId][sid]; });
    if (!d.seats.length) { d.until = null; d.holdFrom = null; }   // còn ghế → giữ tiếp tới hạn cũ
    if (d.seats.length <= S.params.maxTickets) d.group = false;   // bỏ bớt về 8 ghế → lại là vé thường
    d.assign = null; save(); render(); seatLock("release", showId, list, d.id); return;
  }
  if (!(await groupOk(d, list.length)) || S.draft !== d) return;
  if (list.some(sid => seatState(showId, sid))) return toast("Ghế vừa có người giữ");
  list.forEach(sid => SEAT_PENDING.add(sid)); render();
  // giữ đúng số phút quản lý đặt cho rạp, tính từ ghế đầu tiên; ghế chọn thêm giữ chung hạn đó (một lần gọi, cả nhóm hoặc không ghế nào)
  const min = holdMinFor(showId), deadline = d.until && new Date(d.until) > new Date() ? new Date(d.until).getTime() : Date.now() + min * 60000;
  const ttl = Math.max(30000, deadline - Date.now()), lockSeats = list;   // ghế đã giữ trước đó có khoá tới cùng hạn → chỉ khoá ghế mới bấm
  const until = new Date(Date.now() + ttl).toISOString();   // theo đồng hồ máy khách, không dùng r.until (máy chủ lệch giờ)
  const r = await seatLock("hold", showId, lockSeats, d.id, ttl);
  list.forEach(sid => SEAT_PENDING.delete(sid));
  if (S.draft !== d) { if (r && r.ok) seatLock("release", showId, list, d.id); return render(); }   // đơn bị huỷ trong lúc chờ
  if (!r) { SEAT_LOCK_FALLBACK(d, list); return; }   // seat-lock không dùng được → chọn như cũ (giữ ở bước thanh toán)
  const ss = (S.seats[showId] ||= {});
  if (r.ok) {
    lockSeats.forEach(sid => ss[sid] = { st: "held", by: d.id, until }); d.seats.push(...list); d.soft = true; d.holdFrom ||= Date.now();
    d.until = until; d.holdMin = min; d.assign = null; save();
    if (list.length > 1) toast(`${seatType(seatKind(room(show(showId).roomId), list[0])).name}: đã giữ ${list.length} ghế ${list.join(", ")}`);
  } else {
    list.forEach(sid => { if (!ss[sid]) ss[sid] = { st: "held", by: "?", until }; });   // realtime sẽ cập nhật đúng người giữ
    toast(`Ghế ${list.join(", ")} vừa có người khác giữ – chọn ghế khác`, "bad");
  }
  render();
}
/* Quá 8 ghế (S.params.maxTickets) → hỏi khách có chuyển đơn thành vé đoàn không (vé đoàn không giới hạn số ghế).
   Vé đoàn cần một người lớn đứng ra chịu trách nhiệm: xác thực VNeID + FaceID (mô phỏng) và xác nhận độ tuổi theo nhãn phim ở bước thanh toán. */
const isGroupOrder = d => !!d && d.seats.length > S.params.maxTickets;
async function groupOk(d, add) {
  const n = d.seats.length + add, max = S.params.maxTickets;
  if (n <= max || d.group) return true;
  const f = film(show(d.showId).filmId), min = RATINGS[f.rating];
  const ok = await new Promise(res => {
    let done = false;
    const fin = v => { if (done) return; done = true; sh.close(); res(v); };
    const sh = openSheet(`${sheetHead("Đơn của bạn sẽ thành vé đoàn", `Bạn đang chọn ${n} ghế – đơn lẻ tối đa ${max} vé.`)}
      <ul class="grid gap-2 text-pretty text-sm">
        <li class="flex gap-2">${ic("users", "mt-0.5 size-4 shrink-0 text-muted")}Cả đoàn đặt chung một đơn, thanh toán một lần, không giới hạn số ghế.</li>
        <li class="flex gap-2">${ic("scan-face", "mt-0.5 size-4 shrink-0 text-muted")}Cần một người lớn đứng ra chịu trách nhiệm: xác thực VNeID + FaceID ở bước thanh toán.</li>
        <li class="flex gap-2">${ic("shield-check", "mt-0.5 size-4 shrink-0 text-muted")}${min > 0 ? `Phim ${f.rating}: người phụ trách xác nhận mọi thành viên đủ ${min} tuổi trở lên.` : `Phim ${f.rating}: giáo viên / người giám hộ xác nhận đi cùng các em dưới 13 tuổi.`}</li>
        <li class="flex gap-2">${ic("undo-2", "mt-0.5 size-4 shrink-0 text-muted")}Bỏ bớt còn ${max} ghế thì đơn trở lại vé thường.</li>
      </ul>
      <div class="grid grid-cols-2 gap-2"><button type="button" class="${B.outline} min-h-11 md:min-h-10" data-m="no">Huỷ bỏ</button><button type="button" class="${B.primary} min-h-11 md:min-h-10" data-m="ok">Xác nhận vé đoàn</button></div>`,
      { label: "Chuyển thành vé đoàn", onClose: () => { if (!done) { done = true; res(false); } } });
    sh.el.onclick = e => { if (e.target.closest('[data-m="ok"]')) fin(true); else if (e.target.closest('[data-m="no"],[data-m="close"]')) fin(false); };
  });
  if (ok) { d.group = true; save(); toast(`Đơn ${n} ghế đã chuyển thành vé đoàn`); }
  return ok;
}
/** Điều kiện bán vé đoàn: người phụ trách đã xác thực VNeID + FaceID, đủ 18 tuổi tại ngày chiếu, đã xác nhận theo nhãn phim */
function groupCheck(d, sh) {
  const f = film(sh.filmId), min = RATINGS[f.rating], L = d.leader, age = L ? ageAt(L.dob, sh.start) : null;
  const kind = min > 0 ? "age" : "teacher";   // T13/T16/T18: cam kết đủ tuổi · P/K: xác nhận dành cho giáo viên
  let err = "";
  if (!L) err = "Người phụ trách đoàn chưa xác thực VNeID + FaceID";
  else if (age < 18) err = `Người phụ trách phải đủ 18 tuổi (${esc(L.name)} ${age} tuổi tại ngày chiếu)`;
  else if (!d.groupCommit) err = kind === "age" ? `Chưa xác nhận mọi thành viên đủ ${min} tuổi` : "Giáo viên chưa xác nhận đi cùng đoàn";
  return { ok: !err, err, min, kind, age, rating: f.rating };
}
let SEAT_WARM = 0;   // mở sơ đồ ghế → gọi "ping" để hàm seat-lock nóng sẵn (lần đầu khởi động mất ~2 giây), tối đa 1 lần/phút
function seatLockWarm() { if (!SEAT_LOCK || !ON() || Date.now() - SEAT_WARM < 60000) return; SEAT_WARM = Date.now(); Remote.seatLock({ action: "ping" }).catch(() => {}); }
function SEAT_LOCK_FALLBACK(d, list) { if (list.some(sid => seatState(d.showId, sid))) { toast("Ghế vừa có người giữ"); return render(); } d.seats.push(...list); d.assign = null; save(); render(); }
/* Thời gian giữ ghế do quản lý đặt (Vận hành → Cơ sở & phòng): mặc định toàn chuỗi 5 phút, mỗi rạp sửa riêng được (1–15 phút).
   Khách không tự chọn – hạn giữ tính từ ghế đầu tiên khách bấm, ghế chọn thêm giữ chung hạn đó. */
const HOLD_MAX_MIN = 15, HOLD_KEY = "cinevin-hold-v1";
const HOLD_CFG = (() => { try { const o = JSON.parse(localStorage.getItem(HOLD_KEY)); if (o && typeof o === "object") return { chain: o.chain || 5, byCinema: o.byCinema || {} }; } catch (e) {} return { chain: 5, byCinema: {} }; })();
const holdSave = () => { try { localStorage.setItem(HOLD_KEY, JSON.stringify(HOLD_CFG)); } catch (e) {} };
window.addEventListener("storage", e => { if (e.key === HOLD_KEY && e.newValue) try { Object.assign(HOLD_CFG, JSON.parse(e.newValue)); } catch (x) {} });   // tab quản lý sửa → tab khách nhận ngay
let HOLD_SERVER = false;   // máy chủ đã chạy migration 023: số phút lấy từ rap.phut_giu + thiet_lap (025), sửa qua save_hold_min_s
/** Nhận số phút giữ ghế từ máy chủ (gọi trong applyCatalog) */
function applyHoldCfg(cinemas, settings) {
  if (!cinemas || !cinemas.length || !("phut_giu" in cinemas[0])) return;
  HOLD_SERVER = true; HOLD_CFG.byCinema = {};
  cinemas.forEach(c => { if (c.phut_giu) HOLD_CFG.byCinema[c.id] = c.phut_giu; });
  const s = (settings || []).find(x => x.khoa === "hold_min"); if (s && Number(s.gia_tri) >= 1) HOLD_CFG.chain = Number(s.gia_tri);
}
const holdMinCinema = cid => HOLD_CFG.byCinema[cid] || HOLD_CFG.chain || 5;
const holdMinFor = showId => { const sh = show(showId); return holdMinCinema(sh ? cinemaOf(sh).id : null); };
/** Quầy POS nhả ghế đang giữ (mã giữ "POS-" + máy) */
async function posRelease(showId, seats) {
  if (!showId || !seats.length) return; const hold = "POS-" + Remote.DEVICE;
  if (!(await seatLock("release", showId, seats, hold))) seats.forEach(sid => call("release_seat", { p_show: showId, p_seat: sid, p_hold: hold }));
}
let DRAFT_HOLDING = false;
/** Giữ toàn bộ ghế của đơn nháp trên máy chủ. true = giữ đủ. Ghế vừa bị người khác lấy → nhả phần đã giữ, bỏ ghế đó (cả nhóm ghế đôi) khỏi đơn, trả false. */
async function draftHold() {
  const d = S.draft; if (!d || !d.seats.length || !show(d.showId)) return false;
  if (d.until && new Date(d.until) > new Date()) return true;
  if (DRAFT_HOLDING) return false; DRAFT_HOLDING = true;
  try {
    const holdMs = holdMinFor(d.showId) * 60000; let until = new Date(Date.now() + holdMs).toISOString(), bad = null, taken = false, n = 0;
    const rl = await seatLock("hold", d.showId, d.seats.slice(), d.id, holdMs);
    if (rl) { if (rl.ok) { n = d.seats.length; }   // hạn tính theo đồng hồ máy khách (đồng hồ máy chủ có thể lệch vài giây)
      else { bad = rl.taken; taken = true; } }   // Redis lock: cả đơn hoặc không ghế nào
    else for (const sid of d.seats.slice()) { const ok = await call("hold_seat", { p_show: d.showId, p_seat: sid, p_hold: d.id, p_until: until }); if (!ok) { bad = sid; taken = ok === false; break; } n++; }
    if (S.draft !== d || bad) {   // đơn đã bị huỷ trong lúc chờ máy chủ, hoặc có ghế không giữ được → nhả phần đã giữ
      if (n && ON()) draftRelease(d);
      if (S.draft === d && taken) { const grp = seatGroups(room(show(d.showId).roomId)).get(bad) || [bad]; d.seats = d.seats.filter(s => !grp.includes(s)); d.assign = null; save(); toast(`Ghế ${grp.join(", ")} vừa có người khác giữ – chọn ghế khác`, "bad"); }
      return false;
    }
    d.until = until; d.holdStart = Date.now(); d.holdFrom ||= Date.now(); d.holdMin = holdMinFor(d.showId); d.seats.forEach(sid => { (S.seats[d.showId] ||= {})[sid] = { st: "held", by: d.id, until }; }); save(); return true;
  } finally { DRAFT_HOLDING = false; }
}
/** Nhả các ghế đơn nháp đang giữ trên máy chủ nhưng vẫn nhớ lựa chọn (khách quay lại sơ đồ để đổi ghế) */
function draftUnhold() {
  const d = S.draft; if (!d || !d.until) return;
  if (d.soft && SEAT_LOCK && ON()) return;   // khoá từ lúc bấm ghế: quay lại sơ đồ vẫn giữ ghế, đồng hồ chạy tiếp
  draftRelease({ showId: d.showId, seats: d.seats.slice(), id: d.id });
  d.seats.forEach(sid => { const s = S.seats[d.showId]?.[sid]; if (s && s.st === "held" && s.by === d.id) delete S.seats[d.showId][sid]; });
  d.until = null;
}
/** Ghế đang chọn (chưa giữ) mà người khác vừa giữ / mua → bỏ khỏi đơn nháp, cả nhóm ghế đôi. Trả về các ghế bị bỏ. */
function draftPrune() {
  const d = S.draft; if (!d || d.until || !d.seats.length || !show(d.showId)) return [];
  const groups = seatGroups(room(show(d.showId).roomId)), drop = new Set();
  d.seats.forEach(sid => { const s = seatState(d.showId, sid); if (s && s.by !== d.id) (groups.get(sid) || [sid]).forEach(m => drop.add(m)); });
  if (!drop.size) return [];
  d.seats = d.seats.filter(sid => !drop.has(sid)); d.assign = null; return [...drop];
}
function releaseDraft(msg) { const d = S.draft; if (!d) return; if (ON() && (d.until || DRAFT_HOLDING || d.soft)) draftRelease({ showId: d.showId, seats: d.seats.slice(), id: d.id }); d.seats.forEach(sid => { const s = S.seats[d.showId]?.[sid]; if (s && s.st === "held" && s.by === d.id) delete S.seats[d.showId][sid]; }); S.draft = null; if (msg) toast(msg); }
setInterval(() => {
  const d = S.draft; if (!d || !d.until) return; const left = new Date(d.until) - new Date();
  if (left <= 0) { releaseDraft("Hết thời gian giữ ghế – ghế đã được nhả"); log("hold", "Nhả ghế quá hạn đơn " + d.id); save(); go("lich"); return; }
  $$("[data-hold-timer]").forEach(el => el.textContent = pad(Math.floor(left / 60000)) + ":" + pad(Math.floor(left / 1000) % 60));
}, 500);
/* Ghế người khác giữ mà bỏ dở (đóng trình duyệt, không trả tiền): máy chủ hết giữ sau 5 phút.
   Màn hình đang mở sơ đồ ghế phải tự trả ghế đó về trống – không thì nút vẫn khoá, không ai chọn được. */
setInterval(() => {
  const ids = [S.draft && S.draft.showId, S.view.pos && S.view.pos.showId].filter(Boolean), now = Date.now();
  let changed = false;
  ids.forEach(id => { const m = S.seats[id] || {}; for (const sid in m) if (m[sid].st === "held" && new Date(m[sid].until).getTime() + HOLD_GRACE < now) { delete m[sid]; changed = true; } });
  if (changed && typeof scheduleRender === "function") scheduleRender();
}, 1000);
const endOf = s => s.end ? new Date(s.end) : new Date(new Date(s.start).getTime() + (film(s.filmId).dur + 15) * 60000);
const dayKey = d => new Date(d).toDateString();
