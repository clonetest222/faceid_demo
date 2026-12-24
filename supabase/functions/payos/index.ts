// CineVin – Edge Function `payos`: thanh toán VietQR thật qua payOS, thu đúng số tiền của đơn.
//
// Luồng:
//   1. create  – web gửi mã đơn đang giữ ghế + đúng tham số bán vé (sell_order_u). Hàm kiểm tra ghế còn giữ ở Postgres,
//                đối chiếu số tiền với giá vé, tạo link payOS (VietQR) hết hạn cùng lúc với hạn giữ ghế,
//                lưu đơn chờ trong Redis `cv:pay:{orderCode}` và trả về chuỗi VietQR + số tài khoản để web vẽ mã.
//   2. status  – web hỏi mỗi vài giây. Hàm hỏi payOS; khi PAID thì bán vé (một lần duy nhất, khoá Redis SET NX) và trả kết quả.
//   3. webhook – payOS gọi khi tiền về (khách đóng trang vẫn ra vé). Kiểm chữ ký HMAC bằng checksum key rồi bán vé như trên.
//   4. cancel  – khách đóng hộp QR → huỷ link để không chuyển khoản nhầm sau đó.
// Secrets: PAYOS_CLIENT_ID, PAYOS_API_KEY, PAYOS_CHECKSUM_KEY (my.payos.vn → Kênh thanh toán), UPSTASH_REDIS_REST_URL/TOKEN.
// Deploy: tên `payos`, tắt Verify JWT (payOS gọi webhook không kèm JWT). Webhook URL: https://<project>.supabase.co/functions/v1/payos
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const API = "https://api-merchant.payos.vn/v2/payment-requests";
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const RPCS = new Set(["sell_order_u", "sell_order"]);
const env = (k: string) => { const v = Deno.env.get(k); if (!v) throw new Error("payos_not_configured"); return v; };

async function redis(cmd: (string | number)[]) {
  const r = await fetch(env("UPSTASH_REDIS_REST_URL"), { method: "POST", headers: { Authorization: `Bearer ${env("UPSTASH_REDIS_REST_TOKEN")}` }, body: JSON.stringify(cmd) });
  const b = await r.json();
  if (!r.ok || b.error) throw new Error("redis_error: " + (b.error || r.status));
  return b.result;
}
async function hmac(text: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(env("PAYOS_CHECKSUM_KEY")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(text));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, "0")).join("");
}
// chữ ký webhook: các khoá của data xếp a→z, "k=v" nối bằng &, null/undefined → ""
const sortedQuery = (o: Record<string, unknown>) => Object.keys(o).sort().map(k => {
  const v = o[k]; return `${k}=${v === null || v === undefined || v === "null" || v === "undefined" ? "" : Array.isArray(v) || typeof v === "object" ? JSON.stringify(v) : v}`;
}).join("&");
const safeEq = (a: string, b: string) => a.length === b.length && [...a].reduce((x, c, i) => x | (c.charCodeAt(0) ^ b.charCodeAt(i)), 0) === 0;
const payos = (path: string, init: RequestInit = {}) => fetch(API + path, { ...init, headers: { "x-client-id": env("PAYOS_CLIENT_ID"), "x-api-key": env("PAYOS_API_KEY"), "Content-Type": "application/json" } }).then(r => r.json());
const pkey = (code: number | string) => `cv:pay:${code}`;
const okUrl = (u: unknown) => typeof u === "string" && u.length < 300 && /^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)[:/])/.test(u);

/** Bán vé đúng một lần cho đơn đã nhận tiền. Lần gọi sau (web hỏi + webhook) đọc lại kết quả đã lưu. */
async function finalize(code: number | string, paidAmount: number) {
  const raw = await redis(["GET", pkey(code)]);
  if (!raw) return { state: "unknown" };
  const p = JSON.parse(raw);
  const done = await redis(["GET", pkey(code) + ":done"]);
  if (done) return JSON.parse(done);
  if (!(await redis(["SET", pkey(code) + ":lock", "1", "NX", "EX", 60]))) return { state: "selling" };
  const sb = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
  const { data, error } = await sb.rpc(p.rpc, p.args);
  const out = error
    ? { state: "paid_unsold", error: error.message, amount: paidAmount }   // tiền đã về nhưng bán lỗi (hết hạn giữ…) → quầy hoàn tiền theo mã đơn
    : { state: "sold", result: data, amount: paidAmount };
  if (!error && data && typeof data === "object" && Number((data as { paid?: number }).paid) !== p.amount) (out as Record<string, unknown>).mismatch = true;
  await sb.from("nhat_ky").insert({ loai: "pay", thanh_cong: !error, noi_dung: `payOS #${code} đơn ${p.hold}: nhận ${paidAmount} đ${error ? " – BÁN LỖI " + error.message + " → cần hoàn tiền" : ""}` });
  await redis(["SET", pkey(code) + ":done", JSON.stringify(out), "EX", 86400]);
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json();

    // payOS webhook: { code, desc, success, data: {...}, signature }
    if (body && body.data && body.signature && !body.action) {
      const sig = await hmac(sortedQuery(body.data));
      if (!safeEq(sig, String(body.signature))) return json({ error: "bad_signature" }, 400);
      if (body.data.code === "00" && (await redis(["EXISTS", pkey(body.data.orderCode)]))) await finalize(body.data.orderCode, Number(body.data.amount));
      return json({ ok: true });   // payOS gửi thử khi xác nhận webhook – luôn trả 200
    }

    const { action } = body;
    if (action === "create") {
      const { hold, show, amount, rpc, args, return_url, cancel_url } = body;
      const amt = Math.round(Number(amount));
      if (!ID.test(String(hold || "")) || !ID.test(String(show || "")) || !RPCS.has(rpc) || !args || args.p_hold !== hold || args.p_show !== show
          || !Array.isArray(args.p_tickets) || !args.p_tickets.length || args.p_tickets.length > 500 || !(amt >= 2000) || !okUrl(return_url) || !okUrl(cancel_url))
        return json({ error: "bad_request" }, 400);
      // số tiền: không vượt giá vé; không mã giảm / không điểm thì phải đúng bằng giá vé
      const gross = args.p_tickets.reduce((s: number, t: { price?: number }) => s + Math.max(0, Number(t.price) || 0), 0);
      const plain = !args.p_voucher && !(Number(args.p_points) > 0);
      if (amt > gross || (plain && amt !== gross)) return json({ error: "amount_mismatch" }, 400);
      // ghế phải đang thuộc đơn này ở Postgres, còn hạn
      const sb = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
      const seats = args.p_tickets.map((t: { seat: string }) => String(t.seat));
      const { data: locks } = await sb.from("giu_ghe").select("ghe, giu_den").match({ suat_id: show, ma_giu: hold, trang_thai: "held" }).in("ghe", seats);
      const until = Math.min(...(locks || []).map(l => new Date(l.giu_den).getTime()));
      if (!locks || locks.length !== seats.length || !(until > Date.now() + 60_000)) return json({ error: "hold_expired" }, 409);

      const orderCode = Number(String(Date.now()).slice(-9) + String(Math.floor(Math.random() * 1000)).padStart(3, "0"));
      const description = ("CV" + hold.replace(/[^A-Za-z0-9]/g, "")).slice(0, 25);
      const sign = await hmac(`amount=${amt}&cancelUrl=${cancel_url}&description=${description}&orderCode=${orderCode}&returnUrl=${return_url}`);
      const expiredAt = Math.floor((until - 30_000) / 1000);   // link hết hạn trước ghế 30 s – không nhận tiền khi ghế đã nhả
      const r = await payos("", { method: "POST", body: JSON.stringify({ orderCode, amount: amt, description, cancelUrl: cancel_url, returnUrl: return_url, expiredAt, signature: sign,
        items: [{ name: `Ve xem phim ${show}`, quantity: seats.length, price: Math.round(amt / seats.length) }] }) });   // vé đoàn nhiều ghế → một dòng
      if (r.code !== "00" || !r.data) return json({ error: "payos_" + (r.code || "error"), desc: r.desc }, 502);
      const ttl = Math.ceil((until - Date.now()) / 1000) + 3600;   // giữ thêm 1 giờ để webhook muộn vẫn ghi nhận được
      await redis(["SET", pkey(orderCode), JSON.stringify({ hold, show, amount: amt, rpc, args }), "EX", ttl]);
      const d = r.data;
      return json({ ok: true, orderCode, qr: d.qrCode, checkoutUrl: d.checkoutUrl, bin: d.bin, accountNumber: d.accountNumber, accountName: d.accountName, amount: d.amount, description: d.description, expiredAt });
    }

    const code = Number(body.orderCode);
    if (!Number.isSafeInteger(code) || code <= 0 || !(await redis(["EXISTS", pkey(code)]))) return json({ error: "not_found" }, 404);

    if (action === "status") {
      const done = await redis(["GET", pkey(code) + ":done"]);
      if (done) return json(JSON.parse(done));
      const r = await payos("/" + code);
      const st = r.data && r.data.status;
      if (st === "PAID") return json(await finalize(code, Number(r.data.amountPaid)));
      return json({ state: String(st || "PENDING").toLowerCase() });
    }
    if (action === "cancel") {
      if (await redis(["GET", pkey(code) + ":done"])) return json({ ok: false, state: "done" });
      const r = await payos(`/${code}/cancel`, { method: "POST", body: JSON.stringify({ cancellationReason: "Khach dong ma QR" }) });
      return json({ ok: r.code === "00" });
    }
    return json({ error: "bad_action" }, 400);
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
