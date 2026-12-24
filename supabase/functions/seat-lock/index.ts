// CineVin – Edge Function `seat-lock`: giữ ghế bằng Redis distributed lock (Upstash Redis qua REST), Postgres là chốt cuối.
//
// Vì sao 2 người bấm cùng 1 ghế trong cùng 1 ms vẫn không bán trùng:
//   1. Redis: một script Lua chạy NGUYÊN TỬ trên Redis (không lệnh nào chen vào giữa) kiểm tra mọi ghế của đơn,
//      ghế nào đang thuộc đơn khác thì trả về ghế đó và KHÔNG đặt khoá nào (tất cả hoặc không).
//      Còn trống thì SET seat -> mã đơn kèm PX (tự hết hạn sau hạn giữ) → người thứ hai nhận "taken" ngay, không chạm DB.
//   2. Postgres: hold_seat ghi bảng giu_ghe (giữ ghế) có khoá duy nhất (suat_id, ghe) – chốt cuối nếu Redis mất dữ liệu / hết hạn sớm,
//      và để sơ đồ ghế realtime của mọi máy thấy ghế "đang giữ". Bán vé (sell_order) chỉ nhận ghế đơn này đang giữ, còn hạn.
//   3. Nhả khoá: script Lua chỉ xoá khoá có giá trị đúng mã đơn (token) – đơn A không thể nhả ghế đơn B đang giữ.
//
// Web gọi: supabase.functions.invoke("seat-lock", { body: { action: "hold" | "release", show, seats: ["E6","E7"], hold: <mã đơn>, ttl_ms } })
//   hold    → { ok: true, until } | { ok: false, taken: "E6", by: "redis" | "db" }
//   release → { ok: true, released: n }
// Deploy: Edge Functions → Deploy a new function → Via Editor → tên `seat-lock` → dán file này → Deploy.
// Secrets: UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN (Upstash → Redis → database → REST API). SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY có sẵn.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// KEYS = khoá ghế, ARGV[1] = mã đơn (token), ARGV[2] = hạn giữ (ms). Trả 0 = đã giữ đủ, i = ghế thứ i đang thuộc đơn khác.
const LUA_HOLD = `for i, k in ipairs(KEYS) do
  local v = redis.call('GET', k)
  if v and v ~= ARGV[1] then return i end
end
for _, k in ipairs(KEYS) do redis.call('SET', k, ARGV[1], 'PX', ARGV[2]) end
return 0`;
// Chỉ xoá khoá đúng chủ (compare-and-delete)
const LUA_RELEASE = `local n = 0
for _, k in ipairs(KEYS) do
  if redis.call('GET', k) == ARGV[1] then redis.call('DEL', k); n = n + 1 end
end
return n`;

const SEAT = /^[A-Z][0-9]{1,2}$/, ID = /^[A-Za-z0-9_-]{1,64}$/;
// {show} là hash tag: mọi ghế của một suất nằm cùng slot nên chạy được trong một script Lua
const key = (show: string, seat: string) => `cv:seat:{${show}}:${seat}`;

async function redis(cmd: (string | number)[]) {
  const url = Deno.env.get("UPSTASH_REDIS_REST_URL"), token = Deno.env.get("UPSTASH_REDIS_REST_TOKEN");
  if (!url || !token) throw new Error("redis_not_configured");
  const r = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(cmd) });
  const b = await r.json();
  if (!r.ok || b.error) throw new Error("redis_error: " + (b.error || r.status));
  return b.result;
}

// số phút giữ ghế quản lý đặt cho rạp của suất (migration 023: hold_min_for) – nhớ 60 s; chưa chạy 023 → 15 phút như cũ
const HOLD_CACHE = new Map<string, { min: number; at: number }>();
// deno-lint-ignore no-explicit-any
async function holdMinFor(sb: any, show: string) {
  const c = HOLD_CACHE.get(show);
  if (c && Date.now() - c.at < 60_000) return c.min;
  const { data, error } = await sb.rpc("hold_min_for", { p_show: show });
  const min = !error && Number(data) >= 1 && Number(data) <= 15 ? Number(data) : 15;
  HOLD_CACHE.set(show, { min, at: Date.now() });
  return min;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { action, show, seats, hold, ttl_ms } = await req.json();
    if (action === "ping") return json({ ok: true, redis: await redis(["PING"]) });   // web gọi khi mở sơ đồ ghế để hàm "nóng" sẵn, lần bấm ghế đầu không phải chờ khởi động
    const list: string[] = Array.isArray(seats) ? [...new Set(seats.map((s: string) => String(s).toUpperCase()))].sort() : [];
    if (!ID.test(String(show || "")) || !ID.test(String(hold || "")) || !list.length || list.length > 500 ||   /* vé đoàn không giới hạn số ghế – chặn ở mức cả phòng lớn nhất */ !list.every(s => SEAT.test(s)))
      return json({ error: "bad_request" }, 400);
    const keys = list.map(s => key(show, s));
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    if (action === "release") {
      const n = await redis(["EVAL", LUA_RELEASE, keys.length, ...keys, hold]);
      for (const s of list) await sb.rpc("release_seat", { p_show: show, p_seat: s, p_hold: hold });   // chỉ đúng ghế gửi lên (quầy giữ nhiều ghế chung một mã)
      return json({ ok: true, released: n });
    }
    if (action !== "hold") return json({ error: "bad_action" }, 400);

    // hạn giữ không vượt số phút quản lý đặt cho rạp (+30 s bù lệch giờ) – máy khách / bot gửi ttl dài hơn cũng bị cắt
    const ttl = Math.max(30_000, Math.min((await holdMinFor(sb, show)) * 60_000 + 30_000, Number(ttl_ms) || 5 * 60_000));
    // 1) khoá Redis nguyên tử cho cả đơn
    const idx = await redis(["EVAL", LUA_HOLD, keys.length, ...keys, hold, ttl]);
    if (idx !== 0) return json({ ok: false, taken: list[idx - 1], by: "redis" });
    // 2) chốt cuối ở Postgres (ghế đã bán / bảo trì / khoá cũ còn hạn) – lỗi thì nhả hết phần vừa giữ
    const until = new Date(Date.now() + ttl).toISOString();
    for (const s of list) {
      const { data, error } = await sb.rpc("hold_seat", { p_show: show, p_seat: s, p_hold: hold, p_until: until });
      if (!error && data !== true) {   // đơn này đã giữ ghế đó ở DB từ lần trước → gia hạn, không coi là mất ghế
        const { data: mine } = await sb.from("giu_ghe").update({ giu_den: until }).match({ suat_id: show, ghe: s, ma_giu: hold, trang_thai: "held" }).select("ghe");
        if (mine && mine.length) continue;
      }
      if (error || data !== true) {
        for (const x of list) await sb.rpc("release_seat", { p_show: show, p_seat: x, p_hold: hold });
        await redis(["EVAL", LUA_RELEASE, keys.length, ...keys, hold]);
        if (error) return json({ error: error.message }, 500);
        return json({ ok: false, taken: s, by: "db" });
      }
    }
    return json({ ok: true, until });
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 500);
  }
});
