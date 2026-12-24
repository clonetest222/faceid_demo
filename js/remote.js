/* Remote – dữ liệu dùng chung qua Supabase (Postgres + Realtime).
   Đọc: tải một lần rồi nhận thay đổi realtime. Ghi: gọi hàm RPC (giữ ghế, bán vé, soát vé…) chạy nguyên tử phía server.
   Không cấu hình hoặc không kết nối được → app chạy ngoại tuyến như cũ. */
"use strict";
const Remote = (() => {
  const cfg = window.CINEVIN_CONFIG || {};
  let sb = null, online = false, status = "offline", listeners = [], v2 = false, v4 = null, v5 = null, v6 = null, v8 = null, v11 = false, v15 = false, v21 = null, v23 = false, catTimer = null;
  /** Danh mục rạp/phòng (006) và phim/phân phối (008) từ máy chủ → thay dữ liệu mẫu trong app */
  async function reloadCatalog() {
    if (!sb || !v6) return;
    const [c, r, st] = await Promise.all([sb.from("rap").select("*").order("id"), sb.from("phong").select("*").order("id"), sb.from("thiet_lap").select("*")]);
    const cat = { cinemas: c.error ? null : c.data, rooms: r.error ? null : r.data, settings: st.error ? null : st.data };
    v23 = !st.error;
    if (v8) { const [f, cf, st] = await Promise.all([sb.from("phim").select("*").order("tao_luc"), sb.from("phim_rap").select("*"), sb.from("loai_ghe").select("*")]); cat.films = f.error ? null : f.data; cat.cinemaFilms = cf.error ? null : cf.data; v11 = !st.error; cat.seatTypes = st.error ? null : st.data; const pt = await sb.from("bang_gia").select("*"); cat.priceTiers = pt.error ? null : pt.data; v15 = !pt.error; }
    applyCatalog(cat);
  }
  const DEVICE = (() => { try { let d = localStorage.getItem("cinevin-device"); if (!d) { d = rid("DV", 8); localStorage.setItem("cinevin-device", d); } return d; } catch (e) { return rid("DV", 8); } })();
  const emit = () => listeners.forEach(f => f(status));

  /* Dòng CSDL (tên bảng/cột tiếng Việt – migration 025, đối chiếu ở supabase/ten_tieng_viet.md) → đối tượng trong app (giữ tên cũ). */
  // mã rạp: cột rap_id (006) hoặc suy từ mã phòng "<rạp>-<phòng>"; dữ liệu cũ phòng "R1" → rạp đầu tiên
  const mapShow = r => ({ id: r.id, filmId: r.phim_id, roomId: r.phong_id, cinemaId: r.rap_id || (String(r.phong_id).includes("-") ? String(r.phong_id).split("-")[0] : "086"), format: r.dinh_dang || null, start: r.bat_dau, end: r.ket_thuc, status: r.trang_thai || "on", cancelReason: r.ly_do_huy || null });
  const mapTicket = r => ({ code: r.ma, orderId: r.ma_don, ownerUser: r.chu_so_huu || null, viewerUser: r.nguoi_xem || null, device: r.thiet_bi_id, owner: r.thiet_bi_id === DEVICE && r.kenh === "Online" ? "user" : "other", showId: r.suat_id, seat: r.ghe, viewerName: r.ten_nguoi_xem, aud: r.doi_tuong, verified: r.da_xac_minh, needDoc: r.can_giay_to, reason: r.ly_do, price: Number(r.gia), status: r.trang_thai, channel: r.kenh });
  const mapMember = m => ({ id: m.ma_the, card: m.ma_the, idx: m.stt, name: m.ten, dob: m.ngay_sinh, cls: m.lop, entered: m.da_vao, spot: m.soat_ngau_nhien });
  const mapGroup = (g, members) => ({ id: g.ma, code: g.ma, showId: g.suat_id, seats: g.cac_ghe, teacher: g.giao_vien, teacherKey: g.ma_giao_vien, org: g.to_chuc, total: Number(g.tong_tien), status: g.trang_thai, counted: g.so_dem, enteredCount: g.so_da_vao, faceOk: g.khop_mat, faceScore: g.diem_mat, students: members.map(mapMember).sort((a, b) => a.idx - b.idx) });
  const mapLog = l => ({ t: l.thoi_diem, type: l.loai, msg: l.noi_dung, ok: l.thanh_cong });
  const mapLock = l => ({ st: l.trang_thai, by: l.ma_giu, until: l.giu_den, grp: l.theo_doan, id: l.id });
  const mapVerif = v => ({ id: v.id, created_at: v.tao_luc, kind: v.loai, ok: v.thanh_cong, citizen_key: v.ma_cong_dan, account_name: v.ten_tai_khoan, device_id: v.thiet_bi_id, method: v.phuong_thuc, liveness: v.nguoi_that, score: v.diem_so, distance: v.khoang_cach, detail: v.chi_tiet });

  async function rpc(name, args) { const { data, error } = await sb.rpc(name, args); if (error) throw error; return data; }

  /** Kết nối, tạo lịch chiếu trong ngày nếu chưa có, tải dữ liệu vào S và lắng nghe realtime. */
  async function init(S, schedule, onChange) {
    if (!cfg.supabaseUrl || !cfg.supabaseKey || !window.supabase) return false;
    status = "connecting"; emit();
    try {
      if (sb) { try { await sb.removeAllChannels(); } catch (e) {} }
      else sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } });
      // migration 006: danh mục rạp/phòng của chuỗi – chạy TRƯỚC lịch vì suất có khoá ngoại tới rạp (019)
      if (v6 === null && typeof CINEMAS !== "undefined") { try { await rpc("ensure_cinemas", { p_cinemas: CINEMAS, p_rooms: ROOMS.map(r => ({ id: r.id, cinema_id: r.cinemaId, name: r.name, kind: r.kind, rows: r.rows, cols: r.cols, vip: r.vip, blocked: r.blocked, vip_seats: r.vipSeats, couple: r.couple, seat_map: r.seatMap || {} })) }); v6 = true; } catch (e) { v6 = /PGRST202|not find|does not exist/i.test(e.message || "") ? false : null; } }
      await rpc("ensure_schedule", { p_shows: schedule.rows, p_sold: schedule.sold });
      // migration 008: kho phim dùng chung + phân phối
      if (v6 && v8 === null && typeof FILMS !== "undefined") { try { await rpc("ensure_films", { p_films: FILMS.map(f => ({ id: f.id, title: f.title, rating: f.rating, dur: f.dur, genre: f.genre, img: f.img })) }); v8 = true; } catch (e) { v8 = /PGRST202|not find|does not exist/i.test(e.message || "") ? false : null; } }
      await reloadCatalog();
      const since = new Date(); since.setHours(0, 0, 0, 0); since.setDate(since.getDate() - 1);
      // PostgREST trả tối đa 1000 dòng/truy vấn: chuỗi 7 rạp có hàng nghìn khoá ghế → tải theo trang
      const all = async build => { const out = []; for (let from = 0; ; from += 1000) { const { data, error } = await build().range(from, from + 999); if (error) throw error; out.push(...data); if (data.length < 1000) return out; } };
      const [shRows, tkRows, gr, lg] = await Promise.all([
        all(() => sb.from("suat_chieu").select("*").gte("bat_dau", since.toISOString()).order("bat_dau")),
        all(() => sb.from("ve").select("*").gte("tao_luc", since.toISOString()).order("tao_luc")),
        sb.from("doan").select("*, thanh_vien_doan(*)").gte("tao_luc", since.toISOString()),
        sb.from("nhat_ky").select("*").order("id", { ascending: false }).limit(300),
      ]);
      for (const r of [gr, lg]) if (r.error) throw r.error;
      const sh = { data: shRows }, tk = { data: tkRows }, ids = sh.data.map(r => r.id);
      // mã suất nằm ngay trong URL (suat_id=in.(…)): cả nghìn suất thì URL dài hơn giới hạn của cổng Supabase → 400 Bad Request, cả web rơi về ngoại tuyến.
      // Chia lô 100 mã (URL ~2 KB), tải song song rồi gộp lại.
      const lots = []; for (let i = 0; i < ids.length; i += 100) lots.push(ids.slice(i, i + 100));
      const lk = { data: (await Promise.all(lots.map(part => all(() => sb.from("giu_ghe").select("*").in("suat_id", part).order("suat_id").order("ghe"))))).flat() };
      // suất kiểu cũ (phòng "R1", trước khi có chuỗi rạp) được ẩn khi đã có suất mang mã rạp; reset_demo xoá hẳn
      const legacy = r => !String(r.phong_id).includes("-"), rowsSh = sh.data.some(r => !legacy(r)) ? sh.data.filter(r => !legacy(r)) : sh.data;
      S.shows = rowsSh.map(mapShow);
      S.seats = {}; S.shows.forEach(s => S.seats[s.id] = {});
      lk.data.forEach(l => { if (S.seats[l.suat_id]) S.seats[l.suat_id][l.ghe] = mapLock(l); });
      S.tickets = tk.data.map(mapTicket).filter(t => S.seats[t.showId]);
      S.groups = gr.data.filter(g => S.seats[g.suat_id]).map(g => mapGroup(g, g.thanh_vien_doan || []));
      S.logs = lg.data.map(mapLog);
      // bảng nhật ký xác thực (migration 002) – có thì tải, chưa có thì bỏ qua
      const vf = await sb.from("xac_minh").select("*").order("id", { ascending: false }).limit(60);
      v2 = !vf.error; S.verifs = v2 ? vf.data.map(mapVerif) : [];
      await hasV4(); await hasV5(); await hasV21();
      subscribe(S, onChange);
      online = true; status = "online"; emit();
      return true;
    } catch (e) {
      console.warn("Supabase:", e.message || e); online = false; status = "error"; emit(); return false;
    }
  }

  function subscribe(S, onChange) {
    const on = (table, fn) => ch.on("postgres_changes", { event: "*", schema: "public", table }, p => { try { fn(p); onChange(table); } catch (e) { console.warn(e); } });
    const ch = sb.channel("cinevin-db");
    on("suat_chieu", p => { if (p.eventType === "DELETE") { S.shows = S.shows.filter(s => s.id !== p.old.id); return; } const s = mapShow(p.new), i = S.shows.findIndex(x => x.id === s.id); i >= 0 ? S.shows[i] = s : S.shows.push(s); S.seats[s.id] ||= {}; });
    // chỉ đăng ký bảng đã có trên máy chủ: kênh realtime có bảng không tồn tại sẽ lỗi cả kênh (mất cả giu_ghe)
    for (const t of [...(v6 ? ["rap"] : []), ...(v8 ? ["phong", "phim", "phim_rap"] : []), ...(v11 ? ["loai_ghe"] : []), ...(v15 ? ["bang_gia"] : []), ...(v23 ? ["thiet_lap"] : [])]) on(t, () => { clearTimeout(catTimer); catTimer = setTimeout(() => reloadCatalog().then(() => onChange(t)).catch(() => {}), 400); });
    on("giu_ghe", p => {
      if (p.eventType === "DELETE") {
        // sau 019 khoá chính là id số: sự kiện DELETE có thể chỉ mang id (khi bảng chưa đặt replica identity full) → tìm theo id
        if (p.old.suat_id && S.seats[p.old.suat_id]) delete S.seats[p.old.suat_id][p.old.ghe];
        else if (p.old.id != null) for (const sid in S.seats) for (const seat in S.seats[sid]) if (S.seats[sid][seat].id === p.old.id) { delete S.seats[sid][seat]; return; }
        return;
      }
      const l = p.new; (S.seats[l.suat_id] ||= {})[l.ghe] = mapLock(l); });
    on("ve", p => { if (p.eventType === "DELETE") { S.tickets = S.tickets.filter(t => t.code !== p.old.ma); return; } const t = mapTicket(p.new), i = S.tickets.findIndex(x => x.code === t.code); i >= 0 ? S.tickets[i] = { ...t, ownerUser: t.ownerUser || S.tickets[i].ownerUser, viewerUser: t.viewerUser || S.tickets[i].viewerUser } : S.tickets.push(t); });
    on("doan", p => { if (p.eventType === "DELETE") { S.groups = S.groups.filter(g => g.code !== p.old.ma); return; } const old = S.groups.find(x => x.code === p.new.ma); const g = mapGroup(p.new, []); g.students = old ? old.students : []; old ? Object.assign(old, g) : S.groups.push(g); });
    on("thanh_vien_doan", p => { if (p.eventType === "DELETE") return; const m = mapMember(p.new), g = S.groups.find(x => x.code === p.new.ma_doan); if (!g) return; const i = g.students.findIndex(x => x.card === m.card); i >= 0 ? Object.assign(g.students[i], m) : (g.students.push(m), g.students.sort((a, b) => a.idx - b.idx)); });
    on("nhat_ky", p => { if (p.eventType === "INSERT") { S.logs.unshift(mapLog(p.new)); S.logs = S.logs.slice(0, 400); } });
    ch.subscribe(st => { status = st === "SUBSCRIBED" ? "online" : (st === "CLOSED" || st === "CHANNEL_ERROR" || st === "TIMED_OUT") ? "reconnecting" : status; emit(); });
    if (v2) sb.channel("cinevin-verif").on("postgres_changes", { event: "INSERT", schema: "public", table: "xac_minh" }, p => {
      S.verifs = [mapVerif(p.new), ...(S.verifs || []).filter(v => v.id !== p.new.id)].slice(0, 100); onChange("xac_minh");
    }).subscribe();
  }
  /** Đã chạy migration 004 (đăng nhập + QR ký) chưa: gọi thử session_info với token rỗng */
  async function hasV4() {
    if (v4 !== null) return v4;
    if (!ensureClient()) return (v4 = false);
    try { await rpc("session_info", { p_token: "00000000-0000-0000-0000-000000000000" }); v4 = true; }
    catch (e) { v4 = null; return false; }   // chưa có hàm (PGRST202) hoặc mất mạng: thử lại lần sau
    return v4;
  }
  /** Đã chạy migration 005 (hồ sơ khách, FaceID/VNeID login, voucher) chưa */
  async function hasV5() {
    if (v5 !== null) return v5;
    if (!(await hasV4())) return false;
    try { await rpc("my_vouchers", { p_token: "00000000-0000-0000-0000-000000000000" }); v5 = true; }
    catch (e) { v5 = /not_logged_in/.test(e.message || "") ? true : (/PGRST202|Could not find/.test((e.message || "") + (e.code || "")) ? false : null); }
    return !!v5;
  }
  /** Đã chạy migration 021 (mua vé không cần tài khoản, mail vé, tra cứu) chưa */
  async function hasV21() {
    if (v21 !== null) return v21;
    if (!(await hasV5())) return false;
    try { await rpc("my_mails", { p_token: "00000000-0000-0000-0000-000000000000", p_ref: null }); v21 = true; }
    catch (e) { v21 = /not_logged_in/.test(e.message || "") ? true : (/PGRST202|Could not find/.test((e.message || "") + (e.code || "")) ? false : null); }
    return !!v21;
  }
  /* Mua vé không cần tài khoản (021): mã xác nhận do Supabase Auth gửi/kiểm tra. Dùng client RIÊNG để phiên Auth tạm không đụng client dữ liệu/realtime. */
  let sbAuth = null;
  const authClient = () => { if (!sbAuth && ensureClient()) sbAuth = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }); return sbAuth; };
  async function otpSend(email) {
    const a = authClient(); if (!a) throw new Error("offline");
    const { error } = await a.auth.signInWithOtp({ email, options: { shouldCreateUser: true } }); if (error) throw error;
  }
  /** verifyOtp → JWT có email đã xác minh → RPC guest_verify_auth (đi kèm JWT) → trả phiên khách; xong thì bỏ phiên Auth */
  async function otpVerify(email, code) {
    const a = authClient(); if (!a) throw new Error("offline");
    const { error } = await a.auth.verifyOtp({ email, token: code, type: "email" }); if (error) throw error;
    try { const { data, error: e2 } = await a.rpc("guest_verify_auth"); if (e2) throw e2; return data; }
    finally { await a.auth.signOut({ scope: "local" }).catch(() => {}); }
  }
  /** Khách bấm link trong mail (mẫu Confirm signup / Magic Link): Supabase chuyển về web kèm #access_token=… → đặt phiên Auth tạm rồi guest_verify_auth */
  async function otpFromLink(access_token, refresh_token) {
    const a = authClient(); if (!a) throw new Error("offline");
    const { error } = await a.auth.setSession({ access_token, refresh_token: refresh_token || access_token }); if (error) throw error;
    try { const { data, error: e2 } = await a.rpc("guest_verify_auth"); if (e2) throw e2; return data; }
    finally { await a.auth.signOut({ scope: "local" }).catch(() => {}); }
  }
  /** Gửi mail vé đang chờ của phiên p_token qua Edge Function send-mail (SMTP Gmail); trả {sent:[{id,ok,error}]} */
  async function sendMail(token, ref) {
    if (!ensureClient()) throw new Error("offline");
    const { data, error } = await sb.functions.invoke("send-mail", { body: { token, ref: ref || null } });
    if (error) { let msg = error.message || "function_error"; try { const ctx = error.context; if (ctx && ctx.json) { const b = await ctx.json(); if (b && b.error) msg = b.error; } } catch (e) {} throw new Error(msg); }
    if (data && data.error) throw new Error(data.error);
    return data;
  }
  /** Giữ / nhả ghế qua Edge Function seat-lock (Redis distributed lock + Postgres chốt cuối). body = { action, show, seats, hold, ttl_ms } */
  async function seatLock(body) { return invokeFn("seat-lock", body); }
  /** Thanh toán VietQR thật qua Edge Function payos. body = { action: "create" | "status" | "cancel", ... } */
  async function payos(body) { return invokeFn("payos", body); }
  async function invokeFn(name, body) {
    if (!ensureClient()) throw new Error("offline");
    const { data, error } = await sb.functions.invoke(name, { body });
    if (error) { let msg = error.message || "function_error"; try { const ctx = error.context; if (ctx && ctx.status === 404) msg = "not_deployed"; else if (ctx && ctx.json) { const b = await ctx.json(); if (b && b.error) msg = b.error; } } catch (e) {} throw new Error(msg); }
    if (data && data.error) throw new Error(data.error);
    return data;
  }
  /** Chỉ tạo client (trang điện thoại ghép nối không cần tải toàn bộ dữ liệu) */
  function ensureClient() {
    if (sb) return true;
    if (!cfg.supabaseUrl || !cfg.supabaseKey || !window.supabase) return false;
    sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } }); return true;
  }

  /** Tìm một vé chưa có trong bộ nhớ (ví dụ vừa bán ở máy khác, realtime chưa kịp tới). */
  async function fetchTicket(code) { const { data } = await sb.from("ve").select("*").eq("ma", code).maybeSingle(); return data ? mapTicket(data) : null; }
  async function fetchSeatTicket(show, seat) { const { data } = await sb.from("ve").select("*").eq("suat_id", show).eq("ghe", seat).neq("trang_thai", "refunded").order("tao_luc", { ascending: false }).limit(1); return data && data[0] ? mapTicket(data[0]) : null; }
  async function fetchGroup(code) { const { data } = await sb.from("doan").select("*, thanh_vien_doan(*)").eq("ma", code).maybeSingle(); return data ? mapGroup(data, data.thanh_vien_doan || []) : null; }

  return {
    init, rpc, fetchTicket, fetchSeatTicket, fetchGroup, ensureClient, hasV4, hasV5, DEVICE,
    get online() { return online; }, get status() { return status; }, get v2() { return v2; }, get v4() { return !!v4; }, get v5() { return !!v5; }, get v6() { return !!v6; }, get v8() { return !!v8; }, get v11() { return !!v11; }, get v21() { return !!v21; }, hasV21, otpSend, otpVerify, otpFromLink, sendMail, seatLock, payos, reloadCatalog, get hasClient() { return !!sb; }, get client() { return sb; },
    onStatus(f) { listeners.push(f); },
  };
})();
