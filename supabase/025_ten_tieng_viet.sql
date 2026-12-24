-- CineVin – migration 025: đổi tên MỌI bảng và cột sang tiếng Việt không dấu (giữ nguyên dữ liệu). Chạy SAU 023.
--   • Bảng đối chiếu tên cũ → tên mới: supabase/ten_tieng_viet.md.
--   • ALTER … RENAME giữ nguyên dữ liệu; chỉ mục, khoá, ràng buộc CHECK, RLS policy, quyền GRANT, realtime publication đi theo bảng (theo OID).
--   • Thân hàm lưu dạng chữ → mọi hàm có nhắc tới bảng/cột được tạo lại (create or replace) với tên mới.
--     Tên hàm, tên tham số, khoá JSON nhận vào (p->>'seat_map'…) và khoá JSON / cột trả về của RPC GIỮ NGUYÊN (hợp đồng với web).
--   • Chạy lại không sao: chỉ đổi tên khi còn tên cũ.
--   • Sau khi chạy: deploy lại 2 Edge Function (seat-lock, payos) và đẩy web mới – bản cũ đọc tên cột tiếng Anh sẽ lỗi.
--   • Lưu ý: KHÔNG chạy lại các file 001–023 (hay schema_full.sql) trên CSDL đã chạy 025 – chúng sẽ tạo lại bảng/hàm tên tiếng Anh.

begin;

-- ---------- 1. đổi tên cột (bảng, tên cũ, tên mới) ----------
do $$
declare r record;
begin
  for r in select * from (values
    -- app_config → cau_hinh
    ('app_config', 'k', 'khoa'), ('app_config', 'v', 'gia_tri'),
    -- app_secrets → bi_mat
    ('app_secrets', 'k', 'khoa'), ('app_secrets', 'v', 'gia_tri'),
    -- app_settings → thiet_lap
    ('app_settings', 'key', 'khoa'), ('app_settings', 'value', 'gia_tri'), ('app_settings', 'updated_at', 'cap_nhat_luc'),
    -- app_users → tai_khoan
    ('app_users', 'username', 'ten_dang_nhap'), ('app_users', 'pass_hash', 'mat_khau_bam'), ('app_users', 'role', 'vai_tro'), ('app_users', 'display_name', 'ten_hien_thi'),
    ('app_users', 'created_at', 'tao_luc'), ('app_users', 'phone', 'dien_thoai'), ('app_users', 'citizen_key', 'ma_cong_dan'), ('app_users', 'dob', 'ngay_sinh'),
    ('app_users', 'vneid_verified_at', 'vneid_xac_minh_luc'), ('app_users', 'vneid_method', 'vneid_cach'), ('app_users', 'points', 'diem'), ('app_users', 'confirm_every', 'xac_nhan_moi_lan'),
    ('app_users', 'cinema_id', 'rap_id'), ('app_users', 'active', 'hoat_dong'), ('app_users', 'position', 'chuc_vu'), ('app_users', 'department', 'bo_phan'),
    ('app_users', 'hired_at', 'ngay_vao_lam'), ('app_users', 'contract_type', 'loai_hop_dong'), ('app_users', 'contract_until', 'hop_dong_den'), ('app_users', 'hourly_rate', 'luong_gio'),
    ('app_users', 'salary_base', 'luong_co_ban'), ('app_users', 'bonus_pct', 'thuong_phan_tram'), ('app_users', 'insurance', 'bao_hiem'), ('app_users', 'notes', 'ghi_chu'),
    ('app_users', 'guest', 'khach_vang_lai'),
    -- attendance → cham_cong
    ('attendance', 'shift_id', 'ca_id'), ('attendance', 'username', 'ten_dang_nhap'), ('attendance', 'check_in', 'gio_vao'), ('attendance', 'check_out', 'gio_ra'),
    ('attendance', 'method', 'phuong_thuc'), ('attendance', 'late_min', 'phut_tre'), ('attendance', 'face_record', 'ban_ghi_mat'), ('attendance', 'note', 'ghi_chu'),
    -- audit_logs → nhat_ky
    ('audit_logs', 't', 'thoi_diem'), ('audit_logs', 'type', 'loai'), ('audit_logs', 'msg', 'noi_dung'), ('audit_logs', 'ok', 'thanh_cong'),
    -- cinema_films → phim_rap
    ('cinema_films', 'cinema_id', 'rap_id'), ('cinema_films', 'film_id', 'phim_id'), ('cinema_films', 'active', 'hoat_dong'),
    -- cinemas → rap
    ('cinemas', 'name', 'ten'), ('cinemas', 'city', 'thanh_pho'), ('cinemas', 'district', 'quan_huyen'), ('cinemas', 'address', 'dia_chi'),
    ('cinemas', 'hotline', 'duong_day_nong'), ('cinemas', 'tier', 'hang'), ('cinemas', 'prices', 'gia_ve'), ('cinemas', 'active', 'hoat_dong'),
    ('cinemas', 'hold_min', 'phut_giu'),
    -- email_blocklist → chan_email
    ('email_blocklist', 'domain', 'ten_mien'), ('email_blocklist', 'note', 'ghi_chu'), ('email_blocklist', 'created_at', 'tao_luc'),
    -- email_otps → otp_email
    ('email_otps', 'code_hash', 'ma_bam'), ('email_otps', 'name', 'ten'), ('email_otps', 'phone', 'dien_thoai'), ('email_otps', 'attempts', 'so_lan_thu'),
    ('email_otps', 'expires_at', 'het_han'), ('email_otps', 'used_at', 'dung_luc'), ('email_otps', 'created_at', 'tao_luc'),
    -- films → phim
    ('films', 'title', 'tieu_de'), ('films', 'rating', 'do_tuoi'), ('films', 'dur', 'thoi_luong'), ('films', 'genre', 'the_loai'),
    ('films', 'img', 'anh'), ('films', 'active', 'hoat_dong'), ('films', 'created_at', 'tao_luc'), ('films', 'release_at', 'khoi_chieu'),
    ('films', 'status', 'trang_thai'), ('films', 'synopsis', 'tom_tat'), ('films', 'director', 'dao_dien'), ('films', 'cast_names', 'dien_vien'),
    ('films', 'lang', 'ngon_ngu'), ('films', 'backdrop', 'anh_nen'), ('films', 'unrated', 'chua_phan_loai'), ('films', 'hot', 'noi_bat'),
    ('films', 'source', 'nguon'),
    -- group_members → thanh_vien_doan
    ('group_members', 'card', 'ma_the'), ('group_members', 'group_code', 'ma_doan'), ('group_members', 'idx', 'stt'), ('group_members', 'name', 'ten'),
    ('group_members', 'dob', 'ngay_sinh'), ('group_members', 'cls', 'lop'), ('group_members', 'entered', 'da_vao'), ('group_members', 'entered_at', 'vao_luc'),
    ('group_members', 'spot', 'soat_ngau_nhien'),
    -- groups → doan
    ('groups', 'code', 'ma'), ('groups', 'show_id', 'suat_id'), ('groups', 'seats', 'cac_ghe'), ('groups', 'teacher', 'giao_vien'),
    ('groups', 'teacher_key', 'ma_giao_vien'), ('groups', 'org', 'to_chuc'), ('groups', 'total', 'tong_tien'), ('groups', 'status', 'trang_thai'),
    ('groups', 'counted', 'so_dem'), ('groups', 'entered_count', 'so_da_vao'), ('groups', 'face_ok', 'khop_mat'), ('groups', 'face_score', 'diem_mat'),
    ('groups', 'created_at', 'tao_luc'),
    -- leaves → nghi_phep
    ('leaves', 'username', 'ten_dang_nhap'), ('leaves', 'cinema_id', 'rap_id'), ('leaves', 'kind', 'loai'), ('leaves', 'day_from', 'tu_ngay'),
    ('leaves', 'day_to', 'den_ngay'), ('leaves', 'hours', 'so_gio'), ('leaves', 'reason', 'ly_do'), ('leaves', 'status', 'trang_thai'),
    ('leaves', 'decided_by', 'nguoi_duyet'), ('leaves', 'created_at', 'tao_luc'),
    -- mail_outbox → hop_thu_di
    ('mail_outbox', 'to_email', 'email_nhan'), ('mail_outbox', 'to_name', 'ten_nguoi_nhan'), ('mail_outbox', 'username', 'ten_dang_nhap'), ('mail_outbox', 'subject', 'chu_de'),
    ('mail_outbox', 'html', 'noi_dung_html'), ('mail_outbox', 'kind', 'loai'), ('mail_outbox', 'ref', 'tham_chieu'), ('mail_outbox', 'status', 'trang_thai'),
    ('mail_outbox', 'request_id', 'yeu_cau_id'), ('mail_outbox', 'error', 'loi'), ('mail_outbox', 'created_at', 'tao_luc'), ('mail_outbox', 'sent_at', 'gui_luc'),
    -- mock_citizens → cong_dan_mau
    ('mock_citizens', 'key', 'ma_cong_dan'), ('mock_citizens', 'name', 'ten'), ('mock_citizens', 'dob', 'ngay_sinh'), ('mock_citizens', 'id_number', 'so_giay_to'),
    ('mock_citizens', 'face_template', 'mau_mat'), ('mock_citizens', 'template_source', 'nguon_mau'), ('mock_citizens', 'template_at', 'lay_mau_luc'),
    -- price_tiers → bang_gia
    ('price_tiers', 'name', 'ten'), ('price_tiers', 'prices', 'gia_ve'), ('price_tiers', 'updated_at', 'cap_nhat_luc'),
    -- rooms → phong
    ('rooms', 'cinema_id', 'rap_id'), ('rooms', 'name', 'ten'), ('rooms', 'kind', 'loai'), ('rooms', 'rows', 'so_hang'),
    ('rooms', 'cols', 'so_cot'), ('rooms', 'vip', 'hang_vip'), ('rooms', 'blocked', 'ghe_khoa'), ('rooms', 'active', 'hoat_dong'),
    ('rooms', 'note', 'ghi_chu'), ('rooms', 'vip_seats', 'ghe_vip'), ('rooms', 'couple', 'ghe_doi'), ('rooms', 'seat_map', 'so_do_ghe'),
    ('rooms', 'layout', 'bo_cuc'),
    -- seat_locks → giu_ghe
    ('seat_locks', 'show_id', 'suat_id'), ('seat_locks', 'seat', 'ghe'), ('seat_locks', 'status', 'trang_thai'), ('seat_locks', 'hold_id', 'ma_giu'),
    ('seat_locks', 'until', 'giu_den'), ('seat_locks', 'grp', 'theo_doan'),
    -- seat_types → loai_ghe
    ('seat_types', 'name', 'ten'), ('seat_types', 'persons', 'so_nguoi'), ('seat_types', 'surcharge_a', 'phu_thu_a'), ('seat_types', 'surcharge_b', 'phu_thu_b'),
    ('seat_types', 'color', 'mau_sac'), ('seat_types', 'icon', 'bieu_tuong'), ('seat_types', 'sellable', 'ban_duoc'), ('seat_types', 'sort', 'thu_tu'),
    ('seat_types', 'builtin', 'co_san'), ('seat_types', 'active', 'hoat_dong'), ('seat_types', 'fixed_a', 'gia_co_dinh_a'), ('seat_types', 'fixed_b', 'gia_co_dinh_b'),
    -- sessions → phien
    ('sessions', 'token', 'ma_phien'), ('sessions', 'username', 'ten_dang_nhap'), ('sessions', 'created_at', 'tao_luc'), ('sessions', 'expires_at', 'het_han'),
    -- shifts → ca_lam
    ('shifts', 'cinema_id', 'rap_id'), ('shifts', 'username', 'ten_dang_nhap'), ('shifts', 'day', 'ngay'), ('shifts', 'start_at', 'bat_dau'),
    ('shifts', 'end_at', 'ket_thuc'), ('shifts', 'kind', 'loai'), ('shifts', 'duty', 'nhiem_vu'), ('shifts', 'status', 'trang_thai'),
    ('shifts', 'note', 'ghi_chu'), ('shifts', 'created_by', 'nguoi_tao'), ('shifts', 'created_at', 'tao_luc'),
    -- shows → suat_chieu
    ('shows', 'film_id', 'phim_id'), ('shows', 'room_id', 'phong_id'), ('shows', 'start_at', 'bat_dau'), ('shows', 'end_at', 'ket_thuc'),
    ('shows', 'created_at', 'tao_luc'), ('shows', 'cinema_id', 'rap_id'), ('shows', 'format', 'dinh_dang'), ('shows', 'status', 'trang_thai'),
    ('shows', 'cancel_reason', 'ly_do_huy'),
    -- staff_notes → thuong_phat
    ('staff_notes', 'username', 'ten_dang_nhap'), ('staff_notes', 'kind', 'loai'), ('staff_notes', 'amount', 'so_tien'), ('staff_notes', 'note', 'ghi_chu'),
    ('staff_notes', 'created_by', 'nguoi_tao'), ('staff_notes', 'created_at', 'tao_luc'),
    -- tickets → ve
    ('tickets', 'code', 'ma'), ('tickets', 'order_id', 'ma_don'), ('tickets', 'device_id', 'thiet_bi_id'), ('tickets', 'show_id', 'suat_id'),
    ('tickets', 'seat', 'ghe'), ('tickets', 'viewer_name', 'ten_nguoi_xem'), ('tickets', 'aud', 'doi_tuong'), ('tickets', 'verified', 'da_xac_minh'),
    ('tickets', 'need_doc', 'can_giay_to'), ('tickets', 'reason', 'ly_do'), ('tickets', 'price', 'gia'), ('tickets', 'status', 'trang_thai'),
    ('tickets', 'channel', 'kenh'), ('tickets', 'created_at', 'tao_luc'), ('tickets', 'used_at', 'dung_luc'), ('tickets', 'owner_user', 'chu_so_huu'),
    ('tickets', 'viewer_user', 'nguoi_xem'), ('tickets', 'sold_by', 'nguoi_ban'),
    -- verifications → xac_minh
    ('verifications', 'created_at', 'tao_luc'), ('verifications', 'kind', 'loai'), ('verifications', 'ok', 'thanh_cong'), ('verifications', 'citizen_key', 'ma_cong_dan'),
    ('verifications', 'account_name', 'ten_tai_khoan'), ('verifications', 'device_id', 'thiet_bi_id'), ('verifications', 'method', 'phuong_thuc'), ('verifications', 'liveness', 'nguoi_that'),
    ('verifications', 'score', 'diem_so'), ('verifications', 'distance', 'khoang_cach'), ('verifications', 'detail', 'chi_tiet'),
    -- voucher_uses → luot_dung_phieu
    ('voucher_uses', 'code', 'ma'), ('voucher_uses', 'username', 'ten_dang_nhap'), ('voucher_uses', 'used_at', 'dung_luc'),
    -- vouchers → phieu_uu_dai
    ('vouchers', 'code', 'ma'), ('vouchers', 'kind', 'loai'), ('vouchers', 'amount', 'so_tien'), ('vouchers', 'percent', 'phan_tram'),
    ('vouchers', 'owner_user', 'chu_so_huu'), ('vouchers', 'expires_at', 'het_han'), ('vouchers', 'used_at', 'dung_luc'), ('vouchers', 'used_by', 'dung_boi'),
    ('vouchers', 'created_at', 'tao_luc')
  ) as v(bang, cu, moi) loop
    if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = r.bang and column_name = r.cu) then
      execute format('alter table public.%I rename column %I to %I', r.bang, r.cu, r.moi);
    end if;
  end loop;
end $$;

-- ---------- 2. đổi tên bảng ----------
do $$ begin if to_regclass('public.app_config') is not null and to_regclass('public.cau_hinh') is null then alter table public.app_config rename to cau_hinh; end if; end $$;
do $$ begin if to_regclass('public.app_secrets') is not null and to_regclass('public.bi_mat') is null then alter table public.app_secrets rename to bi_mat; end if; end $$;
do $$ begin if to_regclass('public.app_settings') is not null and to_regclass('public.thiet_lap') is null then alter table public.app_settings rename to thiet_lap; end if; end $$;
do $$ begin if to_regclass('public.app_users') is not null and to_regclass('public.tai_khoan') is null then alter table public.app_users rename to tai_khoan; end if; end $$;
do $$ begin if to_regclass('public.attendance') is not null and to_regclass('public.cham_cong') is null then alter table public.attendance rename to cham_cong; end if; end $$;
do $$ begin if to_regclass('public.audit_logs') is not null and to_regclass('public.nhat_ky') is null then alter table public.audit_logs rename to nhat_ky; end if; end $$;
do $$ begin if to_regclass('public.cinema_films') is not null and to_regclass('public.phim_rap') is null then alter table public.cinema_films rename to phim_rap; end if; end $$;
do $$ begin if to_regclass('public.cinemas') is not null and to_regclass('public.rap') is null then alter table public.cinemas rename to rap; end if; end $$;
do $$ begin if to_regclass('public.email_blocklist') is not null and to_regclass('public.chan_email') is null then alter table public.email_blocklist rename to chan_email; end if; end $$;
do $$ begin if to_regclass('public.email_otps') is not null and to_regclass('public.otp_email') is null then alter table public.email_otps rename to otp_email; end if; end $$;
do $$ begin if to_regclass('public.films') is not null and to_regclass('public.phim') is null then alter table public.films rename to phim; end if; end $$;
do $$ begin if to_regclass('public.group_members') is not null and to_regclass('public.thanh_vien_doan') is null then alter table public.group_members rename to thanh_vien_doan; end if; end $$;
do $$ begin if to_regclass('public.groups') is not null and to_regclass('public.doan') is null then alter table public.groups rename to doan; end if; end $$;
do $$ begin if to_regclass('public.leaves') is not null and to_regclass('public.nghi_phep') is null then alter table public.leaves rename to nghi_phep; end if; end $$;
do $$ begin if to_regclass('public.mail_outbox') is not null and to_regclass('public.hop_thu_di') is null then alter table public.mail_outbox rename to hop_thu_di; end if; end $$;
do $$ begin if to_regclass('public.mock_citizens') is not null and to_regclass('public.cong_dan_mau') is null then alter table public.mock_citizens rename to cong_dan_mau; end if; end $$;
do $$ begin if to_regclass('public.price_tiers') is not null and to_regclass('public.bang_gia') is null then alter table public.price_tiers rename to bang_gia; end if; end $$;
do $$ begin if to_regclass('public.rooms') is not null and to_regclass('public.phong') is null then alter table public.rooms rename to phong; end if; end $$;
do $$ begin if to_regclass('public.seat_locks') is not null and to_regclass('public.giu_ghe') is null then alter table public.seat_locks rename to giu_ghe; end if; end $$;
do $$ begin if to_regclass('public.seat_types') is not null and to_regclass('public.loai_ghe') is null then alter table public.seat_types rename to loai_ghe; end if; end $$;
do $$ begin if to_regclass('public.sessions') is not null and to_regclass('public.phien') is null then alter table public.sessions rename to phien; end if; end $$;
do $$ begin if to_regclass('public.shifts') is not null and to_regclass('public.ca_lam') is null then alter table public.shifts rename to ca_lam; end if; end $$;
do $$ begin if to_regclass('public.shows') is not null and to_regclass('public.suat_chieu') is null then alter table public.shows rename to suat_chieu; end if; end $$;
do $$ begin if to_regclass('public.staff_notes') is not null and to_regclass('public.thuong_phat') is null then alter table public.staff_notes rename to thuong_phat; end if; end $$;
do $$ begin if to_regclass('public.tickets') is not null and to_regclass('public.ve') is null then alter table public.tickets rename to ve; end if; end $$;
do $$ begin if to_regclass('public.verifications') is not null and to_regclass('public.xac_minh') is null then alter table public.verifications rename to xac_minh; end if; end $$;
do $$ begin if to_regclass('public.voucher_uses') is not null and to_regclass('public.luot_dung_phieu') is null then alter table public.voucher_uses rename to luot_dung_phieu; end if; end $$;
do $$ begin if to_regclass('public.vouchers') is not null and to_regclass('public.phieu_uu_dai') is null then alter table public.vouchers rename to phieu_uu_dai; end if; end $$;

-- ---------- 3. tạo lại hàm với tên bảng/cột mới (thân hàm giữ nguyên logic) ----------

create or replace function public._admin_log(p_user text, p_msg text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
  insert into nhat_ky (loai, noi_dung, thanh_cong) values ('admin', left('@' || p_user || ': ' || p_msg, 300), true);
$function$;

create or replace function public._apply_companions(p_owner text, p_show text, p_tickets jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare x jsonb; f tai_khoan; s suat_chieu; fm text; min_age int; age int;
begin
  select * into s from suat_chieu where id = p_show;
  for x in select * from jsonb_array_elements(p_tickets) loop
    continue when coalesce(x->>'viewer_user', '') = '';
    select * into f from tai_khoan where ten_dang_nhap = x->>'viewer_user';
    if f.ten_dang_nhap is null or f.ten_dang_nhap = p_owner then raise exception 'companion_unknown'; end if;
    if f.ma_cong_dan is not null then
      age := extract(year from age(s.bat_dau, f.ngay_sinh))::int;
      fm := s.phim_id; min_age := case fm when 'f3' then 13 when 'f4' then 16 when 'f5' then 18 else 0 end;
      if age < min_age then raise exception 'companion_underage'; end if;
      update ve set nguoi_xem = f.ten_dang_nhap, ten_nguoi_xem = f.ten_hien_thi, da_xac_minh = true, can_giay_to = false, ly_do = null where ma = x->>'code';
    else
      update ve set nguoi_xem = f.ten_dang_nhap, ten_nguoi_xem = f.ten_hien_thi, da_xac_minh = false,
        can_giay_to = case when (select phim_id from suat_chieu where id = p_show) in ('f3', 'f4', 'f5') then true else can_giay_to end,
        ly_do = 'Bạn đi cùng chưa xác thực VNeID – kiểm tra giấy tờ tại cửa' where ma = x->>'code';
    end if;
  end loop;
end $function$;

create or replace function public._email_check(p_email text)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare v text := nullif(lower(trim(coalesce(p_email, ''))), ''); d text;
begin
  if v is null or v !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'bad_email'; end if;
  d := split_part(v, '@', 2);
  if exists (select 1 from chan_email b where d = b.ten_mien or d like '%.' || b.ten_mien) then raise exception 'email_disposable'; end if;
  return v;
end $function$;

create or replace function public._find_user(p_id text)
 RETURNS public.tai_khoan
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
as $function$
  select * from tai_khoan
  where ten_dang_nhap = lower(trim(p_id)) or lower(email) = lower(trim(p_id)) or dien_thoai = regexp_replace(p_id, '[^0-9+]', '', 'g')
  limit 1;
$function$;

create or replace function public._guest_session(p_email text, p_name text, p_phone text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
as $function$
declare u tai_khoan; thoi_diem uuid; v_user text; v_phone text := p_phone;
begin
  select * into u from tai_khoan where lower(email) = p_email;
  if u.ten_dang_nhap is not null and not u.khach_vang_lai then raise exception 'email_registered'; end if;
  if u.ten_dang_nhap is not null and not coalesce(u.hoat_dong, true) then raise exception 'account_disabled'; end if;
  if v_phone is not null and exists (select 1 from tai_khoan where dien_thoai = v_phone and ten_dang_nhap is distinct from u.ten_dang_nhap) then v_phone := null; end if;
  if u.ten_dang_nhap is null then
    v_user := 'g_' || left(md5(p_email), 12);
    insert into tai_khoan (ten_dang_nhap, mat_khau_bam, vai_tro, ten_hien_thi, email, dien_thoai, diem, khach_vang_lai)
    values (v_user, extensions.crypt(gen_random_uuid()::text, extensions.gen_salt('bf', 8)), 'khach', coalesce(nullif(p_name, ''), 'Khách'), p_email, v_phone, 0, true);
  else
    v_user := u.ten_dang_nhap;
    update tai_khoan set ten_hien_thi = coalesce(nullif(p_name, ''), ten_hien_thi), dien_thoai = coalesce(v_phone, dien_thoai) where ten_dang_nhap = v_user;
  end if;
  delete from phien where ten_dang_nhap = v_user and het_han < now();
  insert into phien (ten_dang_nhap, het_han) values (v_user, now() + interval '2 hours') returning ma_phien into thoi_diem;
  insert into nhat_ky (loai, noi_dung, thanh_cong) values ('login', format('Khách vãng lai %s (%s) xác nhận email, bắt đầu thanh toán', coalesce(p_name, ''), p_email), true);
  return _session_json(thoi_diem);
end $function$;

create or replace function public._mail_order(p_user text, p_order text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; h text; subj text;
begin
  select * into u from tai_khoan where ten_dang_nhap = p_user;
  if u.email is null then return; end if;
  h := _mail_ticket_html(p_order, u.ten_hien_thi); if h is null then return; end if;
  select format('Vé CineVin · %s · %s', coalesce(f.tieu_de, s.phim_id), to_char(s.bat_dau at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM')) into subj
    from ve t join suat_chieu s on s.id = t.suat_id left join phim f on f.id = s.phim_id where t.ma_don = p_order limit 1;
  insert into hop_thu_di (email_nhan, ten_nguoi_nhan, ten_dang_nhap, chu_de, noi_dung_html, loai, tham_chieu, trang_thai)
  values (u.email, u.ten_hien_thi, u.ten_dang_nhap, subj, h, 'ticket', p_order, case when _email_is_test(u.email) then 'skipped' else 'pending' end);
end $function$;

create or replace function public._mail_ticket_html(p_order text, p_name text)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare rows_html text; head record; site text; tong_tien numeric;
begin
  select coalesce(f.tieu_de, s.phim_id) as film, c.ten as cinema, c.dia_chi, r.ten as room, s.dinh_dang,
         to_char(s.bat_dau at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI') as hm,
         to_char(s.bat_dau at time zone 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY') as dmy
    into head
    from ve t join suat_chieu s on s.id = t.suat_id
    left join phim f on f.id = s.phim_id left join phong r on r.id = s.phong_id left join rap c on c.id = coalesce(s.rap_id, r.rap_id)
    where t.ma_don = p_order limit 1;
  if not found then return null; end if;
  select string_agg(format('<tr><td style="padding:8px 12px;border-top:1px solid #eee;font-family:monospace;font-weight:600">%s</td><td style="padding:8px 12px;border-top:1px solid #eee">%s</td><td style="padding:8px 12px;border-top:1px solid #eee;font-family:monospace">%s</td><td style="padding:8px 12px;border-top:1px solid #eee;text-align:right">%s đ</td></tr>',
                           t.ghe, coalesce(t.ten_nguoi_xem, ''), t.ma, replace(to_char(t.gia, 'FM999,999,999'), ',', '.')), '' order by t.ghe), sum(t.gia)
    into rows_html, tong_tien from ve t where t.ma_don = p_order and t.trang_thai <> 'refunded';
  select gia_tri into site from cau_hinh where khoa = 'site_url';
  return format($h$<!doctype html><html><body style="margin:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#18181b">
<div style="max-width:560px;margin:0 auto;padding:24px 16px">
  <div style="background:#e11d48;color:#fff;border-radius:16px 16px 0 0;padding:18px 20px;font-size:20px;font-weight:700">CineVin · Vé xem phim</div>
  <div style="background:#fff;border-radius:0 0 16px 16px;padding:20px">
    <p style="margin:0 0 12px">Xin chào <b>%s</b>, cảm ơn bạn đã đặt vé. Đây là vé của bạn, đưa mã QR ở link bên dưới cho nhân viên khi vào rạp.</p>
    <h2 style="margin:16px 0 4px;font-size:18px">%s</h2>
    <p style="margin:0;color:#52525b">%s · %s · %s</p>
    <p style="margin:4px 0 16px;color:#52525b">Suất <b style="color:#18181b">%s</b> ngày <b style="color:#18181b">%s</b> · phòng %s</p>
    <table style="width:100%%;border-collapse:collapse;font-size:14px"><thead><tr style="text-align:left;color:#52525b"><th style="padding:6px 12px">Ghế</th><th style="padding:6px 12px">Người xem</th><th style="padding:6px 12px">Mã vé</th><th style="padding:6px 12px;text-align:right">Giá</th></tr></thead><tbody>%s</tbody></table>
    <p style="margin:12px 0 0;text-align:right;font-weight:700">Tổng %s đ · mã đơn <span style="font-family:monospace">%s</span></p>
    <p style="margin:20px 0 0"><a href="%s#/tracuu?ma=%s" style="display:inline-block;background:#e11d48;color:#fff;text-decoration:none;padding:12px 20px;border-radius:12px;font-weight:600">Mở vé &amp; mã QR</a></p>
    <p style="margin:12px 0 0;font-size:12px;color:#71717a">QR đổi mỗi 15 giây nên không in được – mở link này trên điện thoại khi tới rạp (nhập email để xác nhận). Vé mua online hoàn được trước giờ chiếu 30 phút trong mục Vé của tôi.</p>
  </div>
  <p style="margin:12px 0 0;text-align:center;font-size:12px;color:#a1a1aa">CineVin · Đồ án Nhóm 05 ĐH Vinh · mail tự động, không trả lời</p>
</div></body></html>$h$,
    coalesce(p_name, 'bạn'), head.film, coalesce(head.cinema, 'CineVin'), coalesce(head.dia_chi, ''), coalesce(head.dinh_dang, '2D'),
    head.hm, head.dmy, coalesce(head.room, '?'), coalesce(rows_html, ''), replace(to_char(coalesce(tong_tien, 0), 'FM999,999,999'), ',', '.'), p_order,
    coalesce(site, 'https://clonetest222.github.io/faceid_demo/'), p_order);
end $function$;

create or replace function public._me(p_token uuid)
 RETURNS public.tai_khoan
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
as $function$
  select u.* from phien s join tai_khoan u on u.ten_dang_nhap = s.ten_dang_nhap
  where s.ma_phien = p_token and s.het_han > now();
$function$;

create or replace function public._need(p_token uuid, p_roles text[])
 RETURNS public.tai_khoan
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan;
begin
  select * into u from _me(p_token);
  if u.ten_dang_nhap is null then raise exception 'not_logged_in'; end if;
  if not coalesce(u.hoat_dong, true) then raise exception 'account_disabled'; end if;
  if not (u.vai_tro = any(p_roles)) then raise exception 'forbidden'; end if;
  return u;
end $function$;

create or replace function public._need_cinema(p_token uuid, p_roles text[], p_show text)
 RETURNS public.tai_khoan
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; c text;
begin
  u := _need(p_token, p_roles);
  c := _show_cinema(p_show);
  if u.rap_id is not null and c is not null and c <> u.rap_id then raise exception 'wrong_cinema'; end if;
  return u;
end $function$;

create or replace function public._need_mine(p_token uuid, p_roles text[], p_cinema text)
 RETURNS public.tai_khoan
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan;
begin
  u := _need(p_token, p_roles);
  if u.rap_id is not null and (p_cinema is null or p_cinema <> u.rap_id) then raise exception 'wrong_cinema'; end if;
  return u;
end $function$;

create or replace function public._qr_sig(p_code text, p_win bigint)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
as $function$
  select left(encode(extensions.hmac(convert_to(p_code || '.' || p_win, 'UTF8'), (select gia_tri from bi_mat where khoa = 'qr'), 'sha256'), 'hex'), 12);
$function$;

create or replace function public._seat_sellable(p_show text, p_seat text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
as $function$
  select coalesce((
    select coalesce(t.ban_duoc, true) and not (p_seat = any(coalesce(r.ghe_khoa, '{}')))
    from suat_chieu s join phong r on r.id = s.phong_id
    left join loai_ghe t on t.id = r.so_do_ghe->>p_seat
    where s.id = p_show), true);
$function$;

create or replace function public._session_json(p_token uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
as $function$
  select jsonb_build_object('token', s.ma_phien, 'username', u.ten_dang_nhap, 'role', u.vai_tro, 'name', u.ten_hien_thi, 'expires_at', s.het_han,
    'email', u.email, 'phone', u.dien_thoai, 'citizen_key', u.ma_cong_dan, 'dob', u.ngay_sinh, 'vneid_verified_at', u.vneid_xac_minh_luc,
    'vneid_method', u.vneid_cach, 'points', u.diem, 'confirm_every', u.xac_nhan_moi_lan, 'cinema_id', u.rap_id, 'guest', u.khach_vang_lai)
  from phien s join tai_khoan u on u.ten_dang_nhap = s.ten_dang_nhap where s.ma_phien = p_token;
$function$;

create or replace function public._show_cinema(p_show text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
as $function$
  select coalesce(rap_id, _room_cinema(phong_id)) from suat_chieu where id = p_show;
$function$;

create or replace function public._staff_scope(u public.tai_khoan, p_cinema text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
as $function$
  select u.rap_id is null or u.rap_id = p_cinema;
$function$;

create or replace function public._voucher_ok(v public.phieu_uu_dai, p_user text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
as $function$
  select v.ma is not null
    and (v.het_han is null or v.het_han > now())
    and case when v.loai = 'promo' and v.chu_so_huu is null
             then not exists (select 1 from luot_dung_phieu x where x.ma = v.ma and x.ten_dang_nhap = p_user)
             else v.dung_luc is null and (v.chu_so_huu is null or v.chu_so_huu = p_user) end;
$function$;

create or replace function public.account_list_s(p_token uuid, p_q text DEFAULT NULL::text, p_role text DEFAULT NULL::text)
 RETURNS TABLE(username text, role text, display_name text, cinema_id text, phone text, email text, active boolean, vneid boolean, points integer, created_at timestamp with time zone, last_login timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; q text := lower(coalesce(p_q, ''));
begin
  u := _need(p_token, array['quanly']);
  return query select a.ten_dang_nhap, a.vai_tro, a.ten_hien_thi, a.rap_id, a.dien_thoai, a.email, a.hoat_dong, a.ma_cong_dan is not null, a.diem, a.tao_luc,
      (select max(s.het_han) - interval '7 days' from phien s where s.ten_dang_nhap = a.ten_dang_nhap)
    from tai_khoan a where (u.rap_id is null or a.rap_id = u.rap_id) and (p_role is null or a.vai_tro = p_role)
      and (q = '' or lower(coalesce(a.ten_hien_thi, '')) like '%' || q || '%' or a.ten_dang_nhap like '%' || q || '%' or coalesce(a.dien_thoai, '') like '%' || q || '%' or lower(coalesce(a.email, '')) like '%' || q || '%')
    order by a.tao_luc desc limit 200;
end $function$;

create or replace function public.account_set_s(p_token uuid, p_user text, p_active boolean DEFAULT NULL::boolean, p_pass text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
as $function$
declare u tai_khoan; ex tai_khoan;
begin
  u := _need(p_token, array['quanly']);
  select * into ex from tai_khoan where ten_dang_nhap = p_user;
  if ex.ten_dang_nhap is null then raise exception 'unknown_user'; end if;
  if u.rap_id is not null and (ex.vai_tro = 'khach' or ex.rap_id <> u.rap_id) then raise exception 'wrong_cinema'; end if;
  if ex.ten_dang_nhap = u.ten_dang_nhap and p_active = false then raise exception 'bad_input'; end if;
  if p_active is not null then update tai_khoan set hoat_dong = p_active where ten_dang_nhap = p_user; if not p_active then delete from phien where ten_dang_nhap = p_user; end if;
    perform _admin_log(u.ten_dang_nhap, format('%s tài khoản @%s', case when p_active then 'mở' else 'khoá' end, p_user)); end if;
  if p_pass is not null then if length(p_pass) < 6 then raise exception 'weak_password'; end if;
    update tai_khoan set mat_khau_bam = extensions.crypt(p_pass, extensions.gen_salt('bf', 8)) where ten_dang_nhap = p_user; perform _admin_log(u.ten_dang_nhap, 'đặt lại mật khẩu @' || p_user); end if;
end $function$;

create or replace function public.account_update_s(p_token uuid, p jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
as $function$
declare u tai_khoan; ex tai_khoan; un text := lower(trim(p->>'username')); r text := p->>'role'; cid text := nullif(p->>'cinema_id', ''); act boolean := coalesce((p->>'active')::boolean, true);
begin
  u := _need(p_token, array['quanly']);
  select * into ex from tai_khoan where ten_dang_nhap = un;
  if ex.ten_dang_nhap is null then raise exception 'unknown_user'; end if;
  r := coalesce(r, ex.vai_tro);
  if r not in ('khach', 'nhanvien', 'kythuat', 'phucvu', 'quanly') then raise exception 'bad_role'; end if;
  if r = 'khach' then cid := null; end if;
  if u.rap_id is not null then
    if ex.vai_tro = 'khach' and r = 'khach' then raise exception 'wrong_cinema'; end if;             -- quản lý rạp không quản lý khách
    if (ex.rap_id is not null and ex.rap_id <> u.rap_id) or (r <> 'khach' and cid <> u.rap_id) then raise exception 'wrong_cinema'; end if;
    if r = 'quanly' and cid is null then raise exception 'forbidden'; end if;                      -- không tạo quản lý chuỗi
  end if;
  if ex.ten_dang_nhap = u.ten_dang_nhap and (r <> u.vai_tro or not act or cid is distinct from u.rap_id) then raise exception 'bad_input'; end if;   -- không tự đổi quyền / tự khoá
  if cid is not null and not exists (select 1 from rap where id = cid) then raise exception 'unknown_cinema'; end if;
  if length(coalesce(p->>'pass', '')) > 0 then
    if length(p->>'pass') < 6 then raise exception 'weak_password'; end if;
    update tai_khoan set mat_khau_bam = extensions.crypt(p->>'pass', extensions.gen_salt('bf', 8)) where ten_dang_nhap = un;
    delete from phien where ten_dang_nhap = un and ma_phien <> p_token;
    perform _admin_log(u.ten_dang_nhap, 'đặt lại mật khẩu @' || un);
  end if;
  update tai_khoan set ten_hien_thi = coalesce(nullif(left(trim(p->>'name'), 60), ''), ten_hien_thi), vai_tro = r, rap_id = cid, hoat_dong = act where ten_dang_nhap = un;
  if not act then delete from phien where ten_dang_nhap = un; end if;
  perform _admin_log(u.ten_dang_nhap, format('tài khoản @%s: %s%s%s', un, r, case when cid is not null then ', rạp ' || cid else '' end, case when act then '' else ', KHOÁ' end));
end $function$;

create or replace function public.add_log(p_type text, p_msg text, p_ok boolean)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
  insert into nhat_ky (loai, noi_dung, thanh_cong) values (left(p_type, 20), left(p_msg, 300), p_ok);
$function$;

create or replace function public.add_show(p_id text, p_film text, p_room text, p_start timestamp with time zone, p_end timestamp with time zone)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare c suat_chieu;
begin
  select * into c from suat_chieu where phong_id = p_room and trang_thai <> 'cancelled' and bat_dau < p_end and ket_thuc > p_start limit 1;
  if found then return c.id; end if;
  insert into suat_chieu (id, phim_id, phong_id, bat_dau, ket_thuc) values (p_id, p_film, p_room, p_start, p_end);
  return null;
end $function$;

create or replace function public.add_show_s(p_token uuid, p_id text, p_film text, p_room text, p_start timestamp with time zone, p_end timestamp with time zone)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; c text := _room_cinema(p_room); r text; rm phong;
begin
  u := _need(p_token, array['quanly']);
  if u.rap_id is not null and c is not null and u.rap_id <> c then raise exception 'wrong_cinema'; end if;
  select * into rm from phong where id = p_room;
  if rm.id is not null and not rm.hoat_dong then raise exception 'room_inactive'; end if;
  if exists (select 1 from phim_rap cf where cf.rap_id = c and cf.phim_id = p_film and not cf.hoat_dong) then raise exception 'film_not_at_cinema'; end if;
  if exists (select 1 from phim f where f.id = p_film and not f.hoat_dong) then raise exception 'film_inactive'; end if;
  r := add_show(p_id, p_film, p_room, p_start, p_end);
  if r is null then update suat_chieu set rap_id = c, dinh_dang = (select case loai when '3D' then '3D Phụ đề' when 'GOLD' then '2D Phụ đề · Phòng GOLD' when 'IMAX' then 'IMAX 2D' else '2D Phụ đề' end from phong where id = p_room) where id = p_id;
    perform _admin_log(u.ten_dang_nhap, format('thêm suất %s phim %s phòng %s lúc %s', p_id, p_film, p_room, to_char(p_start at time zone 'Asia/Ho_Chi_Minh', 'DD/MM HH24:MI'))); end if;
  return r;
end $function$;

create or replace function public.admit_many_s(p_token uuid, p_codes text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare c text; out jsonb := '{}'::jsonb; sh text;
begin
  foreach c in array p_codes loop
    select suat_id into sh from ve where ma = c;
    perform _need_cinema(p_token, array['nhanvien', 'quanly'], sh);
    out := out || jsonb_build_object(c, admit_ticket(c));
  end loop;
  return out;
end $function$;

create or replace function public.admit_ticket(p_code text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare prev text;
begin
  select trang_thai into prev from ve where ma = p_code for update;
  if prev is null then return 'none'; end if;
  if prev = 'valid' then update ve set trang_thai = 'used', dung_luc = now() where ma = p_code; end if;
  return prev;
end $function$;

create or replace function public.admit_ticket_s(p_token uuid, p_code text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare sh text;
begin
  select suat_id into sh from ve where ma = p_code;
  perform _need_cinema(p_token, array['nhanvien', 'quanly'], sh);
  return admit_ticket(p_code);
end $function$;

create or replace function public.attend_s(p_token uuid, p_shift bigint, p_action text, p_method text DEFAULT 'manual'::text, p_face_record bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; s ca_lam; late int := 0; a cham_cong;
begin
  u := _need(p_token, array['nhanvien', 'kythuat', 'phucvu', 'quanly']);
  select * into s from ca_lam where id = p_shift; if s.id is null then raise exception 'unknown_shift'; end if;
  if s.ten_dang_nhap <> u.ten_dang_nhap and not (u.vai_tro = 'quanly' and _staff_scope(u, s.rap_id)) then raise exception 'forbidden'; end if;
  if p_action = 'in' then
    if now() < s.bat_dau - interval '2 hours' then raise exception 'too_early'; end if;
    late := greatest(0, floor(extract(epoch from (now() - s.bat_dau)) / 60))::int;
    insert into cham_cong (ca_id, ten_dang_nhap, gio_vao, phuong_thuc, phut_tre, ban_ghi_mat) values (s.id, s.ten_dang_nhap, now(), p_method, late, p_face_record)
    on conflict (ca_id, ten_dang_nhap) do update set gio_vao = coalesce(cham_cong.gio_vao, excluded.gio_vao), phuong_thuc = excluded.phuong_thuc, phut_tre = coalesce(cham_cong.phut_tre, excluded.phut_tre), ban_ghi_mat = coalesce(excluded.ban_ghi_mat, cham_cong.ban_ghi_mat);
    if s.trang_thai = 'planned' then update ca_lam set trang_thai = 'confirmed' where id = s.id; end if;
  elsif p_action = 'out' then
    update cham_cong set gio_ra = now() where ca_id = s.id and ten_dang_nhap = s.ten_dang_nhap and gio_vao is not null;
    if not found then raise exception 'not_checked_in'; end if;
  else raise exception 'bad_input'; end if;
  select * into a from cham_cong where ca_id = s.id;
  insert into nhat_ky (loai, noi_dung, thanh_cong) values ('attend', format('@%s %s ca #%s %s (%s%s)', s.ten_dang_nhap, case when p_action = 'in' then 'vào' else 'ra' end, s.id, to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI'), p_method, case when late > 0 then ', trễ ' || late || ' phút' else '' end), true);
  return jsonb_build_object('check_in', a.gio_vao, 'check_out', a.gio_ra, 'late_min', a.phut_tre);
end $function$;

create or replace function public.blocklist_set_s(p_token uuid, p_domain text, p_on boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare d text := lower(trim(coalesce(p_domain, '')));
begin
  perform _need(p_token, array['quanly']);
  if d !~ '^[a-z0-9.-]+\.[a-z]{2,}$' then raise exception 'bad_input'; end if;
  if p_on then insert into chan_email (ten_mien, ghi_chu) values (d, 'quản lý thêm') on conflict (ten_mien) do nothing; else delete from chan_email where ten_mien = d; end if;
end $function$;

create or replace function public.cancel_show_s(p_token uuid, p_id text, p_reason text DEFAULT NULL::text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; s suat_chieu; t ve; n int := 0;
begin
  select * into s from suat_chieu where id = p_id;
  if s.id is null then raise exception 'unknown_show'; end if;
  u := _need_mine(p_token, array['quanly'], coalesce(s.rap_id, _room_cinema(s.phong_id)));
  if s.trang_thai = 'cancelled' then raise exception 'show_cancelled'; end if;
  for t in select * from ve where suat_id = p_id and trang_thai = 'valid' loop
    if refund_ticket(t.ma) then
      n := n + 1;
      if t.chu_so_huu is not null then
        insert into phieu_uu_dai (ma, loai, so_tien, chu_so_huu, het_han)
        values ('GC' || upper(substr(md5(random()::text || t.ma), 1, 6)), 'gift', t.gia, t.chu_so_huu, now() + interval '180 days');
      end if;
    end if;
  end loop;
  delete from giu_ghe where suat_id = p_id;
  update suat_chieu set trang_thai = 'cancelled', ly_do_huy = left(p_reason, 200) where id = p_id;
  perform _admin_log(u.ten_dang_nhap, format('huỷ suất %s (%s): hoàn %s vé%s', p_id, coalesce(p_reason, 'không ghi lý do'), n, case when n > 0 then ' vào thẻ quà tặng' else '' end));
  return n;
end $function$;

create or replace function public.chain_stats(p_token uuid, p_day date)
 RETURNS TABLE(cinema_id text, shows integer, sold integer, cap integer, revenue numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
as $function$
begin
  perform _need(p_token, array['quanly']);
  return query
    select c.id, count(distinct s.id)::int,
      (select count(*)::int from giu_ghe l join suat_chieu s2 on s2.id = l.suat_id where coalesce(s2.rap_id, _room_cinema(s2.phong_id)) = c.id and l.trang_thai = 'sold' and (s2.bat_dau at time zone 'Asia/Ho_Chi_Minh')::date = p_day),
      (select coalesce(sum(r.so_hang * r.so_cot), 0)::int from suat_chieu s3 join phong r on r.id = s3.phong_id where coalesce(s3.rap_id, _room_cinema(s3.phong_id)) = c.id and (s3.bat_dau at time zone 'Asia/Ho_Chi_Minh')::date = p_day),
      (select coalesce(sum(t.gia), 0) from ve t join suat_chieu s4 on s4.id = t.suat_id where coalesce(s4.rap_id, _room_cinema(s4.phong_id)) = c.id and t.trang_thai <> 'refunded' and (s4.bat_dau at time zone 'Asia/Ho_Chi_Minh')::date = p_day)
    from rap c left join suat_chieu s on coalesce(s.rap_id, _room_cinema(s.phong_id)) = c.id and (s.bat_dau at time zone 'Asia/Ho_Chi_Minh')::date = p_day
    group by c.id order by c.id;
end $function$;

create or replace function public.citizen_lookup_s(p_token uuid, p_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; c cong_dan_mau;
begin
  perform _need(p_token, array['nhanvien', 'quanly']);
  if p_id ~ '^[0-9]{12}$' then
    select a.* into u from tai_khoan a join cong_dan_mau x on x.ma_cong_dan = a.ma_cong_dan where x.so_giay_to = p_id limit 1;
  else u := _find_user(p_id); end if;
  if u.ten_dang_nhap is null or u.ma_cong_dan is null then raise exception 'vneid_not_linked'; end if;
  select * into c from cong_dan_mau where ma_cong_dan = u.ma_cong_dan;
  return jsonb_build_object('key', c.ma_cong_dan, 'name', c.ten, 'dob', c.ngay_sinh, 'username', u.ten_dang_nhap, 'has_template', c.mau_mat is not null);
end $function$;

create or replace function public.citizen_status()
 RETURNS TABLE(key text, name text, dob date, has_template boolean, template_source text, template_at timestamp with time zone)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
  select ma_cong_dan, ten, ngay_sinh, mau_mat is not null, nguon_mau, lay_mau_luc from cong_dan_mau order by ma_cong_dan;
$function$;

create or replace function public.companion_check(p_token uuid, p_id text, p_show text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare me tai_khoan; f tai_khoan; s suat_chieu; age int;
begin
  me := _need(p_token, array['khach', 'nhanvien', 'quanly']);
  f := _find_user(p_id);
  if f.ten_dang_nhap is null then raise exception 'companion_unknown'; end if;
  if f.ten_dang_nhap = me.ten_dang_nhap then raise exception 'companion_self'; end if;
  if f.vai_tro <> 'khach' then raise exception 'companion_unknown'; end if;
  select * into s from suat_chieu where id = p_show;
  age := case when f.ma_cong_dan is null then null else extract(year from age(coalesce(s.bat_dau, now()), f.ngay_sinh))::int end;
  return jsonb_build_object('username', f.ten_dang_nhap, 'name', f.ten_hien_thi, 'verified', f.ma_cong_dan is not null, 'age', age);
end $function$;

create or replace function public.create_group(p_code text, p_show text, p_seats text[], p_teacher text, p_teacher_key text, p_org text, p_total numeric, p_members jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
begin
  delete from giu_ghe where suat_id = p_show and trang_thai = 'held' and giu_den < now() and ghe = any(p_seats);
  insert into giu_ghe (suat_id, ghe, trang_thai, theo_doan) select p_show, s, 'sold', true from unnest(p_seats) s;
  insert into doan (ma, suat_id, cac_ghe, giao_vien, ma_giao_vien, to_chuc, tong_tien) values (p_code, p_show, p_seats, p_teacher, p_teacher_key, p_org, p_total);
  insert into thanh_vien_doan (ma_the, ma_doan, stt, ten, ngay_sinh, lop)
  select x->>'card', p_code, (x->>'idx')::int, x->>'name', (x->>'dob')::date, x->>'cls' from jsonb_array_elements(p_members) x;
  return true;
exception when unique_violation then
  return false;
end $function$;

create or replace function public.create_user(p_token uuid, p_user text, p_pass text, p_name text, p_role text, p_cinema text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
as $function$
declare u tai_khoan;
begin
  u := _need(p_token, array['quanly']);
  if p_role not in ('khach', 'nhanvien', 'kythuat', 'phucvu', 'quanly') then raise exception 'bad_role'; end if;
  if lower(trim(p_user)) !~ '^[a-z0-9_.]{3,32}$' then raise exception 'bad_username'; end if;
  if length(coalesce(p_pass, '')) < 6 then raise exception 'weak_password'; end if;
  if u.rap_id is not null and (p_cinema is null or p_cinema <> u.rap_id or p_role = 'khach') then raise exception 'wrong_cinema'; end if;
  if p_cinema is not null and not exists (select 1 from rap where id = p_cinema) then raise exception 'unknown_cinema'; end if;
  insert into tai_khoan (ten_dang_nhap, mat_khau_bam, vai_tro, ten_hien_thi, rap_id)
  values (lower(trim(p_user)), extensions.crypt(p_pass, extensions.gen_salt('bf', 8)), p_role, left(trim(p_name), 60), case when p_role = 'khach' then null else p_cinema end);
  perform _admin_log(u.ten_dang_nhap, format('tạo tài khoản @%s (%s%s)', lower(trim(p_user)), p_role, case when p_cinema is not null and p_role <> 'khach' then ', rạp ' || p_cinema else '' end));
exception when unique_violation then raise exception 'username_taken';
end $function$;

create or replace function public.delete_cinema_s(p_token uuid, p_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan;
begin
  u := _need(p_token, array['quanly']);
  if u.rap_id is not null then raise exception 'forbidden'; end if;
  if exists (select 1 from ve t join suat_chieu s on s.id = t.suat_id where coalesce(s.rap_id, _room_cinema(s.phong_id)) = p_id) then raise exception 'cinema_in_use'; end if;
  delete from giu_ghe where suat_id in (select id from suat_chieu where coalesce(rap_id, _room_cinema(phong_id)) = p_id);
  delete from suat_chieu where coalesce(rap_id, _room_cinema(phong_id)) = p_id;
  update tai_khoan set rap_id = null where rap_id = p_id;
  delete from rap where id = p_id;
  perform _admin_log(u.ten_dang_nhap, 'xoá cơ sở ' || p_id);
end $function$;

create or replace function public.delete_film_s(p_token uuid, p_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; f phim;
begin
  u := _need(p_token, array['quanly']);
  if u.rap_id is not null then raise exception 'forbidden'; end if;
  select * into f from phim where id = p_id;
  if f.id is null then raise exception 'unknown_film'; end if;
  if exists (select 1 from suat_chieu s where s.phim_id = p_id and s.trang_thai <> 'cancelled' and s.ket_thuc > now()) then raise exception 'film_in_use'; end if;
  if exists (select 1 from ve t join suat_chieu s on s.id = t.suat_id where s.phim_id = p_id) then raise exception 'film_in_use'; end if;
  delete from giu_ghe where suat_id in (select id from suat_chieu where phim_id = p_id);
  delete from suat_chieu where phim_id = p_id;
  delete from phim where id = p_id;
  perform _admin_log(u.ten_dang_nhap, format('xoá phim %s "%s"', p_id, f.tieu_de));
end $function$;

create or replace function public.delete_room_s(p_token uuid, p_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan;
begin
  u := _need_mine(p_token, array['quanly'], _room_cinema(p_id));
  if exists (select 1 from ve t join suat_chieu s on s.id = t.suat_id where s.phong_id = p_id and t.trang_thai <> 'refunded' and s.ket_thuc > now()) then raise exception 'room_in_use'; end if;
  delete from giu_ghe where suat_id in (select id from suat_chieu where phong_id = p_id);
  delete from suat_chieu where phong_id = p_id;
  delete from phong where id = p_id;
  perform _admin_log(u.ten_dang_nhap, 'xoá phòng ' || p_id);
end $function$;

create or replace function public.delete_seat_type_s(p_token uuid, p_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan;
begin
  u := _need(p_token, array['quanly']);
  if u.rap_id is not null then raise exception 'forbidden'; end if;
  if exists (select 1 from loai_ghe where id = p_id and co_san) then raise exception 'builtin_type'; end if;
  update phong r set so_do_ghe = (select coalesce(jsonb_object_agg(e.k, e.v), '{}'::jsonb) from jsonb_each(r.so_do_ghe) e(k, v) where e.v <> to_jsonb(p_id))
    where exists (select 1 from jsonb_each(r.so_do_ghe) e(k, v) where e.v = to_jsonb(p_id));
  delete from loai_ghe where id = p_id;
  perform _admin_log(u.ten_dang_nhap, 'xoá loại ghế ' || p_id);
end $function$;

create or replace function public.ensure_cinemas(p_cinemas jsonb, p_rooms jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
begin
  insert into rap (id, ten, thanh_pho, quan_huyen, dia_chi, duong_day_nong, hang)
  select x->>'id', x->>'name', x->>'city', x->>'district', x->>'address', x->>'hotline', coalesce(x->>'tier', 'B')
  from jsonb_array_elements(p_cinemas) x on conflict (id) do nothing;
  insert into phong (id, rap_id, ten, loai, so_hang, so_cot, hang_vip)
  select x->>'id', x->>'cinema_id', x->>'name', coalesce(x->>'kind', '2D'), (x->>'rows')::int, (x->>'cols')::int,
         coalesce((select array_agg(v::int) from jsonb_array_elements_text(x->'vip') v), '{}')
  from jsonb_array_elements(p_rooms) x on conflict (id) do nothing;
end $function$;

create or replace function public.ensure_films(p_films jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
begin
  insert into phim (id, tieu_de, do_tuoi, thoi_luong, the_loai, anh)
  select x->>'id', x->>'title', coalesce(x->>'rating', 'P'), coalesce((x->>'dur')::int, 100), x->>'genre', x->>'img'
  from jsonb_array_elements(p_films) x on conflict (id) do nothing;
  insert into phim_rap (rap_id, phim_id)
  select c.id, x->>'id' from rap c cross join jsonb_array_elements(p_films) x on conflict do nothing;
end $function$;

create or replace function public.ensure_schedule(p_shows jsonb, p_sold jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
begin
  insert into suat_chieu (id, phim_id, phong_id, rap_id, dinh_dang, bat_dau, ket_thuc)
  select x->>'id', x->>'film_id', x->>'room_id', coalesce(x->>'cinema_id', _room_cinema(x->>'room_id')), x->>'format', (x->>'start_at')::timestamptz, (x->>'end_at')::timestamptz
  from jsonb_array_elements(p_shows) x
  on conflict (id) do nothing;
  insert into giu_ghe (suat_id, ghe, trang_thai)
  select x->>'show_id', x->>'seat', 'sold' from jsonb_array_elements(p_sold) x
  where exists (select 1 from suat_chieu s where s.id = x->>'show_id' and s.tao_luc > now() - interval '1 minute')
  on conflict do nothing;
end $function$;

create or replace function public.face_check(p_key text, p_descriptor double precision[], p_device text, p_account text, p_method text, p_liveness boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare c cong_dan_mau; d float8 := 0; i int; v_ok boolean; v_score int; v_id bigint; v_at timestamptz;
begin
  if array_length(p_descriptor, 1) is distinct from 128 then raise exception 'descriptor_must_have_128_values'; end if;
  select * into c from cong_dan_mau where ma_cong_dan = p_key for update;
  if not found then raise exception 'unknown_citizen'; end if;
  if c.mau_mat is null then
    update cong_dan_mau set mau_mat = p_descriptor, nguon_mau = p_method, lay_mau_luc = now() where ma_cong_dan = p_key;
    insert into xac_minh (loai, thanh_cong, ma_cong_dan, ten_tai_khoan, thiet_bi_id, phuong_thuc, nguoi_that, diem_so, khoang_cach, chi_tiet)
    values ('faceid', true, p_key, p_account, p_device, p_method, p_liveness, 100, 0, jsonb_build_object('enrolled', true))
    returning id, tao_luc into v_id, v_at;
    return jsonb_build_object('ok', true, 'enrolled', true, 'distance', 0, 'score', 100, 'id', v_id, 'saved_at', v_at, 'name', c.ten, 'dob', c.ngay_sinh);
  end if;
  for i in 1..128 loop d := d + (c.mau_mat[i] - p_descriptor[i]) ^ 2; end loop;
  d := sqrt(d);
  v_ok := d <= 0.5;
  v_score := greatest(0, round((1 - d * d / 2) * 100));
  insert into xac_minh (loai, thanh_cong, ma_cong_dan, ten_tai_khoan, thiet_bi_id, phuong_thuc, nguoi_that, diem_so, khoang_cach, chi_tiet)
  values ('faceid', v_ok, p_key, p_account, p_device, p_method, p_liveness, v_score, round(d::numeric, 3), jsonb_build_object('enrolled', false))
  returning id, tao_luc into v_id, v_at;
  return jsonb_build_object('ok', v_ok, 'enrolled', false, 'distance', round(d::numeric, 3), 'score', v_score, 'id', v_id, 'saved_at', v_at, 'name', c.ten, 'dob', c.ngay_sinh);
end $function$;

create or replace function public.group_update(p_code text, p_counted integer, p_face_ok boolean, p_face_score integer, p_finish boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
begin
  update doan set
    so_dem = coalesce(p_counted, so_dem),
    khop_mat = coalesce(p_face_ok, khop_mat),
    diem_mat = coalesce(p_face_score, diem_mat),
    trang_thai = case when p_finish then 'used' else trang_thai end,
    so_da_vao = case when p_finish then coalesce(p_counted, (select count(*) from thanh_vien_doan m where m.ma_doan = p_code and m.da_vao)) else so_da_vao end
  where ma = p_code;
end $function$;

create or replace function public.guest_email_check(p_email text, p_name text, p_phone text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
as $function$
declare v_email text; v_name text := left(trim(coalesce(p_name, '')), 60); v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g'), '');
  u tai_khoan; mode text; ma text; exp timestamptz := now() + interval '10 minutes';
begin
  v_email := _email_check(p_email);
  if length(v_name) < 2 then raise exception 'bad_name'; end if;
  if v_phone is not null and v_phone !~ '^(\+84|0)[0-9]{9}$' then raise exception 'bad_phone'; end if;
  select * into u from tai_khoan where lower(email) = v_email;
  if u.ten_dang_nhap is not null and not u.khach_vang_lai then raise exception 'email_registered'; end if;   -- đã có tài khoản → đăng nhập
  if u.ten_dang_nhap is not null and not coalesce(u.hoat_dong, true) then raise exception 'account_disabled'; end if;
  if (select count(*) from otp_email where email = v_email and tao_luc > now() - interval '10 minutes') >= 3 then raise exception 'too_many_requests'; end if;
  select gia_tri into mode from cau_hinh where khoa = 'otp_mode'; mode := coalesce(mode, 'demo');
  update otp_email set dung_luc = now() where email = v_email and dung_luc is null;   -- yêu cầu cũ hết hiệu lực
  if mode = 'demo' then
    ma := lpad((floor(random() * 1000000))::int::text, 6, '0');
    insert into otp_email (email, ma_bam, ten, dien_thoai, het_han) values (v_email, extensions.crypt(ma, extensions.gen_salt('bf', 6)), v_name, v_phone, exp);
    insert into nhat_ky (loai, noi_dung, thanh_cong) values ('login', format('Mã xác nhận (demo) cho %s', v_email), true);
    return jsonb_build_object('email', v_email, 'mode', 'demo', 'expires_at', exp, 'demo_code', ma);
  end if;
  insert into otp_email (email, ten, dien_thoai, het_han) values (v_email, v_name, v_phone, now() + interval '1 hour');
  insert into nhat_ky (loai, noi_dung, thanh_cong) values ('login', format('Yêu cầu mã xác nhận Supabase Auth cho %s', v_email), true);
  return jsonb_build_object('email', v_email, 'mode', 'auth', 'expires_at', exp);
end $function$;

create or replace function public.guest_verify(p_email text, p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
as $function$
declare v_email text := lower(trim(coalesce(p_email, ''))); o otp_email;
begin
  select * into o from otp_email where email = v_email and dung_luc is null and ma_bam <> '' order by id desc limit 1;
  if o.id is null then raise exception 'otp_missing'; end if;
  if o.het_han < now() then raise exception 'otp_expired'; end if;
  if o.so_lan_thu >= 5 then raise exception 'otp_locked'; end if;
  if o.ma_bam <> extensions.crypt(regexp_replace(coalesce(p_code, ''), '\D', '', 'g'), o.ma_bam) then
    -- sai mã: trả về ok=false (không raise, để lần thử được ghi lại – raise sẽ huỷ cả update)
    update otp_email set so_lan_thu = so_lan_thu + 1 where id = o.id;
    return jsonb_build_object('ok', false, 'error', 'otp_wrong', 'attempts_left', 5 - o.so_lan_thu - 1);
  end if;
  update otp_email set dung_luc = now() where id = o.id;
  return _guest_session(v_email, o.ten, o.dien_thoai);
end $function$;

create or replace function public.guest_verify_auth()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
as $function$
declare claims jsonb; v_email text; o otp_email;
begin
  begin claims := current_setting('request.jwt.claims', true)::jsonb; exception when others then claims := null; end;
  v_email := lower(trim(coalesce(claims ->> 'email', '')));
  if v_email = '' or coalesce(claims ->> 'role', '') <> 'authenticated' then raise exception 'not_logged_in'; end if;
  v_email := _email_check(v_email);
  select * into o from otp_email where email = v_email and dung_luc is null and ma_bam = '' order by id desc limit 1;   -- tên/SĐT đã khai ở bước 1
  if o.id is not null then update otp_email set dung_luc = now() where id = o.id; end if;
  return _guest_session(v_email, o.ten, o.dien_thoai);
end $function$;

create or replace function public.hold_min_for(p_show text)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
as $function$
  select coalesce(
    (select c.phut_giu from suat_chieu s left join phong r on r.id = s.phong_id join rap c on c.id = coalesce(s.rap_id, r.rap_id) where s.id = p_show),
    (select (gia_tri #>> '{}')::int from thiet_lap where khoa = 'hold_min'),
    5)
$function$;

create or replace function public.hold_seat(p_show text, p_seat text, p_hold text, p_until timestamp with time zone)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare v_until timestamptz := least(coalesce(p_until, now()), now() + make_interval(mins => hold_min_for(p_show)) + interval '30 seconds');
begin
  if not _seat_sellable(p_show, p_seat) then return false; end if;   -- ghế bảo trì / không bán
  delete from giu_ghe where suat_id = p_show and ghe = p_seat and trang_thai = 'held' and giu_den < now();
  insert into giu_ghe (suat_id, ghe, trang_thai, ma_giu, giu_den) values (p_show, p_seat, 'held', p_hold, v_until);
  return true;
exception when unique_violation then
  return false;
end $function$;

create or replace function public.leave_decide_s(p_token uuid, p_id bigint, p_status text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; l nghi_phep;
begin
  u := _need(p_token, array['quanly']);
  select * into l from nghi_phep where id = p_id; if l.id is null then raise exception 'bad_input'; end if;
  if not _staff_scope(u, l.rap_id) then raise exception 'wrong_cinema'; end if;
  if p_status not in ('approved', 'rejected', 'pending') then raise exception 'bad_input'; end if;
  update nghi_phep set trang_thai = p_status, nguoi_duyet = u.ten_dang_nhap where id = p_id;
  perform _admin_log(u.ten_dang_nhap, format('%s đơn %s #%s của @%s', case p_status when 'approved' then 'duyệt' when 'rejected' then 'từ chối' else 'mở lại' end, case when l.loai = 'nghi' then 'nghỉ phép' else 'tăng ca' end, p_id, l.ten_dang_nhap));
end $function$;

create or replace function public.leave_request_s(p_token uuid, p jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; lid bigint; f date := (p->>'day_from')::date; t date := (p->>'day_to')::date;
begin
  u := _need(p_token, array['nhanvien', 'kythuat', 'phucvu', 'quanly']);
  if f is null or t is null or t < f then raise exception 'bad_input'; end if;
  insert into nghi_phep (ten_dang_nhap, rap_id, loai, tu_ngay, den_ngay, so_gio, ly_do) values (u.ten_dang_nhap, u.rap_id, coalesce(p->>'kind', 'nghi'), f, t, (p->>'hours')::numeric, p->>'reason') returning id into lid;
  return lid;
end $function$;

create or replace function public.leaves_list_s(p_token uuid, p_from date, p_to date)
 RETURNS TABLE(id bigint, username text, display_name text, cinema_id text, kind text, day_from date, day_to date, hours numeric, reason text, status text, decided_by text, created_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan;
begin
  u := _need(p_token, array['nhanvien', 'kythuat', 'phucvu', 'quanly']);
  return query select l.id, l.ten_dang_nhap, a.ten_hien_thi, l.rap_id, l.loai, l.tu_ngay, l.den_ngay, l.so_gio, l.ly_do, l.trang_thai, l.nguoi_duyet, l.tao_luc
    from nghi_phep l join tai_khoan a on a.ten_dang_nhap = l.ten_dang_nhap
    where l.den_ngay >= p_from and l.tu_ngay <= p_to
      and (case when u.vai_tro = 'quanly' then (u.rap_id is null or l.rap_id = u.rap_id or l.rap_id is null) else l.ten_dang_nhap = u.ten_dang_nhap end)
    order by l.trang_thai = 'pending' desc, l.tao_luc desc;
end $function$;

create or replace function public.link_vneid(p_token uuid, p_key text, p_method text, p_face_record bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; c cong_dan_mau;
begin
  u := _need(p_token, array['khach', 'nhanvien', 'quanly']);
  select * into c from cong_dan_mau where ma_cong_dan = p_key;
  if c.ma_cong_dan is null then raise exception 'unknown_citizen'; end if;
  if exists (select 1 from tai_khoan where ma_cong_dan = p_key and ten_dang_nhap <> u.ten_dang_nhap) then raise exception 'citizen_taken'; end if;
  update tai_khoan set ma_cong_dan = p_key, ngay_sinh = c.ngay_sinh, ten_hien_thi = c.ten, vneid_xac_minh_luc = now(), vneid_cach = left(p_method, 60) where ten_dang_nhap = u.ten_dang_nhap;
  insert into xac_minh (loai, thanh_cong, ma_cong_dan, ten_tai_khoan, phuong_thuc, chi_tiet)
  values ('vneid', true, p_key, c.ten, 'liên kết tài khoản @' || u.ten_dang_nhap, jsonb_build_object('face_record', p_face_record, 'user', u.ten_dang_nhap));
  return _session_json(p_token);
end $function$;

create or replace function public.list_users(p_token uuid)
 RETURNS TABLE(username text, role text, display_name text, cinema_id text, created_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan;
begin
  u := _need(p_token, array['quanly']);
  return query select a.ten_dang_nhap, a.vai_tro, a.ten_hien_thi, a.rap_id, a.tao_luc from tai_khoan a
    where u.rap_id is null or a.rap_id = u.rap_id order by a.vai_tro desc, a.ten_dang_nhap;
end $function$;

create or replace function public.log_verification(p_kind text, p_ok boolean, p_key text, p_account text, p_device text, p_method text, p_detail jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare v_id bigint; v_at timestamptz;
begin
  insert into xac_minh (loai, thanh_cong, ma_cong_dan, ten_tai_khoan, thiet_bi_id, phuong_thuc, chi_tiet)
  values (p_kind, p_ok, p_key, left(p_account, 80), left(p_device, 40), left(p_method, 60), p_detail)
  returning id, tao_luc into v_id, v_at;
  return jsonb_build_object('id', v_id, 'saved_at', v_at);
end $function$;

create or replace function public.login(p_user text, p_pass text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
as $function$
declare u tai_khoan; thoi_diem uuid;
begin
  u := _find_user(p_user);
  if u.ten_dang_nhap is null or u.mat_khau_bam <> extensions.crypt(p_pass, u.mat_khau_bam) then raise exception 'invalid_login'; end if;
  if not coalesce(u.hoat_dong, true) then raise exception 'account_disabled'; end if;
  delete from phien where ten_dang_nhap = u.ten_dang_nhap and het_han < now();
  insert into phien (ten_dang_nhap) values (u.ten_dang_nhap) returning ma_phien into thoi_diem;
  insert into nhat_ky (loai, noi_dung, thanh_cong) values ('login', format('@%s đăng nhập bằng mật khẩu (%s%s)', u.ten_dang_nhap, u.vai_tro, case when u.rap_id is not null then ', rạp ' || u.rap_id else '' end), true);
  return _session_json(thoi_diem);
end $function$;

create or replace function public.login_face(p_user text, p_descriptor double precision[], p_device text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; r jsonb; t uuid;
begin
  u := _find_user(p_user);
  if u.ten_dang_nhap is null then raise exception 'invalid_login'; end if;
  if u.ma_cong_dan is null then raise exception 'face_not_linked'; end if;
  if (select mau_mat is null from cong_dan_mau where ma_cong_dan = u.ma_cong_dan) then raise exception 'face_not_enrolled'; end if;
  r := face_check(u.ma_cong_dan, p_descriptor, p_device, 'Đăng nhập @' || u.ten_dang_nhap, 'camera', true);
  insert into xac_minh (loai, thanh_cong, ma_cong_dan, ten_tai_khoan, thiet_bi_id, phuong_thuc, diem_so, chi_tiet)
  values ('login', (r->>'ok')::boolean, u.ma_cong_dan, u.ten_hien_thi, p_device, 'FaceID', (r->>'score')::int, jsonb_build_object('user', u.ten_dang_nhap, 'face_record', r->'id'));
  -- không raise: raise sẽ huỷ luôn bản ghi "đăng nhập thất bại" ở trên (cần giữ để truy vết)
  if not (r->>'ok')::boolean then return jsonb_build_object('ok', false, 'error', 'face_mismatch', 'score', r->'score', 'distance', r->'distance'); end if;
  insert into phien (ten_dang_nhap) values (u.ten_dang_nhap) returning ma_phien into t;
  return _session_json(t) || jsonb_build_object('ok', true, 'score', r->'score');
end $function$;

create or replace function public.login_vneid(p_key text, p_device text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; t uuid;
begin
  select * into u from tai_khoan where ma_cong_dan = p_key;
  if u.ten_dang_nhap is null then raise exception 'vneid_not_linked'; end if;
  insert into xac_minh (loai, thanh_cong, ma_cong_dan, ten_tai_khoan, thiet_bi_id, phuong_thuc, chi_tiet)
  values ('login', true, p_key, u.ten_hien_thi, p_device, 'VNeID', jsonb_build_object('user', u.ten_dang_nhap));
  insert into phien (ten_dang_nhap) values (u.ten_dang_nhap) returning ma_phien into t;
  return _session_json(t);
end $function$;

create or replace function public.login_vneid2(p_id text, p_descriptor double precision[], p_device text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; r jsonb; thoi_diem uuid;
begin
  if p_id ~ '^[0-9]{12}$' then
    select a.* into u from tai_khoan a join cong_dan_mau c on c.ma_cong_dan = a.ma_cong_dan where c.so_giay_to = p_id limit 1;
  else u := _find_user(p_id); end if;
  if u.ten_dang_nhap is null then raise exception 'vneid_not_linked'; end if;
  if u.ma_cong_dan is null then raise exception 'face_not_linked'; end if;
  if (select mau_mat is null from cong_dan_mau where ma_cong_dan = u.ma_cong_dan) then raise exception 'face_not_enrolled'; end if;
  r := face_check(u.ma_cong_dan, p_descriptor, p_device, 'Đăng nhập VNeID @' || u.ten_dang_nhap, 'VNeID', true);
  insert into xac_minh (loai, thanh_cong, ma_cong_dan, ten_tai_khoan, thiet_bi_id, phuong_thuc, diem_so, chi_tiet)
  values ('login', (r->>'ok')::boolean, u.ma_cong_dan, u.ten_hien_thi, p_device, 'VNeID', (r->>'score')::int, jsonb_build_object('user', u.ten_dang_nhap, 'face_record', r->'id'));
  if not (r->>'ok')::boolean then return jsonb_build_object('ok', false, 'error', 'face_mismatch', 'score', r->'score', 'distance', r->'distance'); end if;
  insert into phien (ten_dang_nhap) values (u.ten_dang_nhap) returning ma_phien into thoi_diem;
  insert into nhat_ky (loai, noi_dung, thanh_cong) values ('login', format('@%s đăng nhập bằng VNeID + khuôn mặt (%s)', u.ten_dang_nhap, u.vai_tro), true);
  return _session_json(thoi_diem) || jsonb_build_object('ok', true, 'score', r->'score');
end $function$;

create or replace function public.logout(p_token uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
  delete from phien where ma_phien = p_token;
$function$;

create or replace function public.lookup_order(p_code text, p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare thoi_diem ve; u tai_khoan; tok uuid; v_code text := upper(trim(p_code)); v_email text := lower(trim(p_email));
begin
  select * into thoi_diem from ve where ma = v_code or ma_don = v_code order by tao_luc desc limit 1;
  if thoi_diem.ma is null then raise exception 'unknown_ticket'; end if;
  select * into u from tai_khoan where ten_dang_nhap = thoi_diem.chu_so_huu;
  if u.ten_dang_nhap is null or lower(coalesce(u.email, '')) <> v_email then raise exception 'unknown_ticket'; end if;   -- không lộ vé của người khác
  if not u.khach_vang_lai then raise exception 'use_login'; end if;
  if not coalesce(u.hoat_dong, true) then raise exception 'account_disabled'; end if;
  delete from phien where ten_dang_nhap = u.ten_dang_nhap and het_han < now();
  insert into phien (ten_dang_nhap, het_han) values (u.ten_dang_nhap, now() + interval '2 hours') returning ma_phien into tok;
  insert into nhat_ky (loai, noi_dung, thanh_cong) values ('login', format('Khách vãng lai %s tra cứu vé %s', v_email, v_code), true);
  return _session_json(tok) || jsonb_build_object('order', thoi_diem.ma_don, 'ticket', thoi_diem.ma);
end $function$;

create or replace function public.mail_mark(p_id bigint, p_ok boolean, p_error text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare claims jsonb;
begin
  begin claims := current_setting('request.jwt.claims', true)::jsonb; exception when others then claims := null; end;
  if coalesce(claims ->> 'role', '') <> 'service_role' then raise exception 'forbidden'; end if;
  update hop_thu_di set trang_thai = case when p_ok then 'sent' else 'failed' end, loi = case when p_ok then null else left(p_error, 300) end, gui_luc = case when p_ok then now() else gui_luc end where id = p_id;
end $function$;

create or replace function public.mail_take(p_token uuid, p_ref text DEFAULT NULL::text)
 RETURNS TABLE(id bigint, to_email text, to_name text, subject text, html text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan;
begin
  u := _need(p_token, array['khach']);
  return query update hop_thu_di m set trang_thai = 'queued', yeu_cau_id = coalesce(m.yeu_cau_id, 0) + 1
    where m.ten_dang_nhap = u.ten_dang_nhap and m.trang_thai in ('pending', 'failed') and (p_ref is null or m.tham_chieu = p_ref)
    returning m.id, m.email_nhan, m.ten_nguoi_nhan, m.chu_de, m.noi_dung_html;
end $function$;

create or replace function public.member_spot(p_card text, p_ok boolean)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
  update thanh_vien_doan set soat_ngau_nhien = p_ok where ma_the = p_card;
$function$;

create or replace function public.mock_chip_read(p_key text)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
  select jsonb_build_object('name', ten, 'dob', ngay_sinh, 'id_number', so_giay_to) from cong_dan_mau where ma_cong_dan = p_key;
$function$;

create or replace function public.my_mails(p_token uuid, p_ref text DEFAULT NULL::text)
 RETURNS TABLE(id bigint, to_email text, subject text, html text, status text, error text, ref text, created_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan;
begin
  u := _need(p_token, array['khach']);
  return query select m.id, m.email_nhan, m.chu_de, m.noi_dung_html, m.trang_thai, m.loi, m.tham_chieu, m.tao_luc from hop_thu_di m
    where m.ten_dang_nhap = u.ten_dang_nhap and m.loai = 'ticket' and (p_ref is null or m.tham_chieu = p_ref) order by m.id desc limit 20;
end $function$;

create or replace function public.my_vouchers(p_token uuid)
 RETURNS TABLE(code text, kind text, amount numeric, percent integer, expires_at timestamp with time zone, used_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan;
begin
  u := _need(p_token, array['khach', 'nhanvien', 'quanly']);
  return query select v.ma, v.loai, v.so_tien, v.phan_tram, v.het_han,
      case when v.loai = 'promo' and v.chu_so_huu is null then (select x.dung_luc from luot_dung_phieu x where x.ma = v.ma and x.ten_dang_nhap = u.ten_dang_nhap) else v.dung_luc end
    from phieu_uu_dai v
    where v.chu_so_huu = u.ten_dang_nhap or (v.chu_so_huu is null and v.loai = 'promo' and (v.het_han is null or v.het_han > now()))
    order by 6 nulls first, v.tao_luc desc;
end $function$;

create or replace function public.order_tickets(p_token uuid, p_code text)
 RETURNS TABLE(code text, seat text, viewer_name text, status text, need_doc boolean, verified boolean, reason text, aud text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare t ve;
begin
  perform _need(p_token, array['nhanvien', 'quanly']);
  select * into t from ve where ve.ma = p_code;
  if t.ma is null then return; end if;
  return query select x.ma, x.ghe, x.ten_nguoi_xem, x.trang_thai, x.can_giay_to, x.da_xac_minh, x.ly_do, x.doi_tuong from ve x
    where x.suat_id = t.suat_id and x.trang_thai <> 'refunded'
      and ((t.chu_so_huu is not null and x.chu_so_huu = t.chu_so_huu) or (t.chu_so_huu is null and x.ma_don = t.ma_don))
    order by x.ghe;
end $function$;

create or replace function public.otp_mode()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
as $function$ select coalesce((select gia_tri from cau_hinh where khoa = 'otp_mode'), 'demo') $function$;

create or replace function public.refund_ticket(p_code text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare t ve;
begin
  update ve set trang_thai = 'refunded' where ma = p_code and trang_thai = 'valid' returning * into t;
  if not found then return false; end if;
  delete from giu_ghe where suat_id = t.suat_id and ghe = t.ghe;
  return true;
end $function$;

create or replace function public.refund_ticket_u(p_token uuid, p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; t ve; g text;
begin
  u := _need(p_token, array['khach', 'nhanvien', 'quanly']);
  select * into t from ve where ma = p_code;
  if t.ma is null then raise exception 'unknown_ticket'; end if;
  if u.vai_tro = 'khach' and coalesce(t.chu_so_huu, '') <> u.ten_dang_nhap then raise exception 'forbidden'; end if;
  if not refund_ticket(p_code) then return null; end if;
  g := 'GC' || upper(substr(md5(random()::text), 1, 6));
  insert into phieu_uu_dai (ma, loai, so_tien, chu_so_huu, het_han) values (g, 'gift', t.gia, coalesce(t.chu_so_huu, u.ten_dang_nhap), now() + interval '180 days');
  return jsonb_build_object('gift', g, 'amount', t.gia);
end $function$;

create or replace function public.register(p_user text, p_pass text, p_name text, p_email text DEFAULT NULL::text, p_phone text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
as $function$
declare thoi_diem uuid; g text; v_user text := lower(trim(p_user)); v_email text := nullif(lower(trim(p_email)), ''); v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g'), '');
begin
  if v_user !~ '^[a-z0-9_.]{3,32}$' then raise exception 'bad_username'; end if;
  if v_user like 'g\_%' then raise exception 'bad_username'; end if;
  if length(coalesce(p_pass, '')) < 6 then raise exception 'weak_password'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'bad_name'; end if;
  if v_email is not null then v_email := _email_check(v_email); end if;
  if v_phone is not null and v_phone !~ '^(\+84|0)[0-9]{9}$' then raise exception 'bad_phone'; end if;
  if v_email is not null then select ten_dang_nhap into g from tai_khoan where lower(email) = v_email and khach_vang_lai; end if;
  if v_email is not null and g is null and exists (select 1 from tai_khoan where lower(email) = v_email) then raise exception 'email_taken'; end if;
  if v_phone is not null and exists (select 1 from tai_khoan where dien_thoai = v_phone and ten_dang_nhap is distinct from g) then raise exception 'phone_taken'; end if;
  if exists (select 1 from tai_khoan where ten_dang_nhap = v_user) then raise exception 'username_taken'; end if;
  if g is not null then update tai_khoan set email = null, dien_thoai = null where ten_dang_nhap = g; end if;    -- nhường email/SĐT cho tài khoản mới
  insert into tai_khoan (ten_dang_nhap, mat_khau_bam, vai_tro, ten_hien_thi, email, dien_thoai)
  values (v_user, extensions.crypt(p_pass, extensions.gen_salt('bf', 8)), 'khach', left(trim(p_name), 60), v_email, v_phone);
  if g is not null then
    -- chuyển vé TRƯỚC khi xoá tài khoản khách (khoá ngoại on delete set null – xoá trước thì vé mất chủ)
    update ve set chu_so_huu = v_user where chu_so_huu = g;
    update ve set nguoi_xem = v_user where nguoi_xem = g;
    update hop_thu_di set ten_dang_nhap = v_user where ten_dang_nhap = g;
    delete from tai_khoan where ten_dang_nhap = g;
    insert into nhat_ky (loai, noi_dung, thanh_cong) values ('login', format('@%s tạo tài khoản từ khách vãng lai %s – vé đã chuyển sang', v_user, v_email), true);
  end if;
  insert into phien (ten_dang_nhap) values (v_user) returning ma_phien into thoi_diem;
  return _session_json(thoi_diem);
exception when unique_violation then raise exception 'username_taken';
end $function$;

create or replace function public.register_citizen_s(p_token uuid, p_name text, p_dob date, p_id_number text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; k text;
begin
  u := _need(p_token, array['khach', 'nhanvien', 'kythuat', 'quanly']);
  k := 'u_' || u.ten_dang_nhap;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'bad_input'; end if;
  if p_dob is null or p_dob > current_date - interval '5 years' or p_dob < current_date - interval '110 years' then raise exception 'bad_dob'; end if;
  if p_id_number !~ '^[0-9]{12}$' then raise exception 'bad_id_number'; end if;
  if exists (select 1 from cong_dan_mau where so_giay_to = p_id_number and ma_cong_dan <> k) then raise exception 'id_taken'; end if;
  if u.ma_cong_dan is not null and u.ma_cong_dan <> k then raise exception 'already_linked'; end if;
  insert into cong_dan_mau (ma_cong_dan, ten, ngay_sinh, so_giay_to) values (k, trim(p_name), p_dob, p_id_number)
  on conflict (ma_cong_dan) do update set ten = excluded.ten, ngay_sinh = excluded.ngay_sinh, so_giay_to = excluded.so_giay_to,
    -- đổi ngày sinh / số căn cước = người khác → phải chụp lại ảnh gốc
    mau_mat = case when cong_dan_mau.ngay_sinh = excluded.ngay_sinh and cong_dan_mau.so_giay_to = excluded.so_giay_to then cong_dan_mau.mau_mat end,
    nguon_mau = case when cong_dan_mau.ngay_sinh = excluded.ngay_sinh and cong_dan_mau.so_giay_to = excluded.so_giay_to then cong_dan_mau.nguon_mau end,
    lay_mau_luc = case when cong_dan_mau.ngay_sinh = excluded.ngay_sinh and cong_dan_mau.so_giay_to = excluded.so_giay_to then cong_dan_mau.lay_mau_luc end;
  return jsonb_build_object('key', k, 'name', trim(p_name), 'dob', p_dob, 'has_template', (select mau_mat is not null from cong_dan_mau where ma_cong_dan = k));
end $function$;

create or replace function public.release_hold(p_hold text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
  delete from giu_ghe where ma_giu = p_hold and trang_thai = 'held';
$function$;

create or replace function public.release_seat(p_show text, p_seat text, p_hold text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
  delete from giu_ghe where suat_id = p_show and ghe = p_seat and trang_thai = 'held' and ma_giu = p_hold;
$function$;

create or replace function public.reset_citizen_face(p_key text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
  update cong_dan_mau set mau_mat = null, nguon_mau = null, lay_mau_luc = null where ma_cong_dan = p_key;
$function$;

create or replace function public.reset_demo()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
  delete from nhat_ky where true; delete from thanh_vien_doan where true; delete from doan where true;
  delete from ve where true; delete from giu_ghe where true; delete from suat_chieu where true;
  delete from xac_minh where true;
  delete from phieu_uu_dai where loai = 'gift'; delete from luot_dung_phieu where true;
  delete from tai_khoan where vai_tro = 'khach' and (ten_hien_thi in ('Khách Kiểm Thử', 'Khách Kiểm Tuổi', 'Bạn Chưa Xác Thực') or ten_dang_nhap ~ '^(kt|smu)[a-z0-9]+$');
  delete from cong_dan_mau where ma_cong_dan like 'u\_%' and not exists (select 1 from tai_khoan a where a.ma_cong_dan = cong_dan_mau.ma_cong_dan);
  update tai_khoan set diem = 120 where vai_tro = 'khach';
  update cong_dan_mau set mau_mat = null, nguon_mau = null, lay_mau_luc = null where true;
$function$;

create or replace function public.save_cinema_prices_s(p_token uuid, p_cinema text, p jsonb DEFAULT NULL::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; d text; a text;
begin
  u := _need_mine(p_token, array['quanly'], p_cinema);
  if not exists (select 1 from rap where id = p_cinema) then raise exception 'unknown_cinema'; end if;
  if p is not null then
    foreach d in array array['weekday', 'wed', 'weekend'] loop
      foreach a in array array['adult', 'u22', 'child', 'senior'] loop
        if jsonb_typeof(p->d->a) <> 'number' or (p->d->>a)::numeric < 0 then raise exception 'bad_input'; end if;
      end loop;
      if (p->d->>'adult')::numeric <= 0 then raise exception 'bad_input'; end if;
    end loop;
  end if;
  update rap set gia_ve = p where id = p_cinema;
  perform _admin_log(u.ten_dang_nhap, case when p is null then 'bỏ bảng giá riêng rạp ' || p_cinema else format('bảng giá riêng rạp %s: người lớn %s / %s / %s', p_cinema, p->'weekday'->>'adult', p->'wed'->>'adult', p->'weekend'->>'adult') end);
end $function$;

create or replace function public.save_cinema_s(p_token uuid, p jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; v_id text := p->>'id';
begin
  u := _need_mine(p_token, array['quanly'], v_id);
  if v_id !~ '^[0-9]{3}$' then raise exception 'bad_cinema_id'; end if;
  if length(trim(coalesce(p->>'name', ''))) < 3 or length(trim(coalesce(p->>'city', ''))) < 2 then raise exception 'bad_input'; end if;
  if u.rap_id is not null and not exists (select 1 from rap where rap.id = p->>'id') then raise exception 'wrong_cinema'; end if;
  insert into rap (id, ten, thanh_pho, quan_huyen, dia_chi, duong_day_nong, hang, hoat_dong)
  values (v_id, trim(p->>'name'), trim(p->>'city'), p->>'district', p->>'address', p->>'hotline', coalesce(p->>'tier', 'B'), coalesce((p->>'active')::boolean, true))
  on conflict (id) do update set ten = excluded.ten, thanh_pho = excluded.thanh_pho, quan_huyen = excluded.quan_huyen, dia_chi = excluded.dia_chi, duong_day_nong = excluded.duong_day_nong, hang = excluded.hang, hoat_dong = excluded.hoat_dong;
  perform _admin_log(u.ten_dang_nhap, format('lưu cơ sở %s %s', v_id, trim(p->>'name')));
end $function$;

create or replace function public.save_film_s(p_token uuid, p jsonb, p_cinemas text[] DEFAULT NULL::text[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; v_id text := p->>'id';
begin
  u := _need(p_token, array['quanly']);
  if u.rap_id is not null then raise exception 'forbidden'; end if;   -- kho phim dùng chung: quản lý chuỗi
  if v_id !~ '^[a-z0-9_]{1,20}$' or length(trim(coalesce(p->>'title', ''))) < 1 then raise exception 'bad_input'; end if;
  insert into phim (id, tieu_de, do_tuoi, thoi_luong, the_loai, anh, hoat_dong)
  values (v_id, trim(p->>'title'), coalesce(p->>'rating', 'P'), coalesce((p->>'dur')::int, 100), p->>'genre', nullif(p->>'img', ''), coalesce((p->>'active')::boolean, true))
  on conflict (id) do update set tieu_de = excluded.tieu_de, do_tuoi = excluded.do_tuoi, thoi_luong = excluded.thoi_luong, the_loai = excluded.the_loai, anh = excluded.anh, hoat_dong = excluded.hoat_dong;
  if p_cinemas is not null then
    insert into phim_rap (rap_id, phim_id, hoat_dong) select c.id, v_id, c.id = any(p_cinemas) from rap c
    on conflict (rap_id, phim_id) do update set hoat_dong = excluded.hoat_dong;
  end if;
  perform _admin_log(u.ten_dang_nhap, format('lưu phim %s "%s" (%s)', v_id, trim(p->>'title'), coalesce(p->>'rating', 'P')));
end $function$;

create or replace function public.save_hold_min_s(p_token uuid, p_cinema text, p_min integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan;
begin
  if p_min is not null and (p_min < 1 or p_min > 15) then raise exception 'bad_input'; end if;
  if p_cinema is null or p_cinema = '*' then
    u := _need(p_token, array['quanly']);
    if u.rap_id is not null or p_min is null then raise exception 'forbidden'; end if;
    insert into thiet_lap (khoa, gia_tri, cap_nhat_luc) values ('hold_min', to_jsonb(p_min), now())
      on conflict (khoa) do update set gia_tri = excluded.gia_tri, cap_nhat_luc = now();
  else
    u := _need_mine(p_token, array['quanly'], p_cinema);
    update rap set phut_giu = p_min where id = p_cinema;
    if not found then raise exception 'unknown_cinema'; end if;
  end if;
  perform _admin_log(u.ten_dang_nhap, format('Giữ ghế %s: %s', case when p_cinema is null or p_cinema = '*' then 'mặc định toàn chuỗi' else 'rạp ' || p_cinema end,
    coalesce(p_min || ' phút', 'theo mặc định chuỗi')));
end $function$;

create or replace function public.save_price_tier_s(p_token uuid, p_tier text, p jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; d text; a text;
begin
  u := _need(p_token, array['quanly']);
  if u.rap_id is not null then raise exception 'forbidden'; end if;   -- hạng giá dùng chung toàn chuỗi
  if p_tier not in ('A', 'B') then raise exception 'bad_input'; end if;
  foreach d in array array['weekday', 'wed', 'weekend'] loop
    foreach a in array array['adult', 'u22', 'child', 'senior'] loop
      if jsonb_typeof(p->d->a) <> 'number' or (p->d->>a)::numeric < 0 then raise exception 'bad_input'; end if;
    end loop;
    if (p->d->>'adult')::numeric <= 0 then raise exception 'bad_input'; end if;
  end loop;
  update bang_gia set gia_ve = p, cap_nhat_luc = now() where id = p_tier;
  perform _admin_log(u.ten_dang_nhap, format('bảng giá hạng %s: người lớn %s / %s / %s', p_tier, p->'weekday'->>'adult', p->'wed'->>'adult', p->'weekend'->>'adult'));
end $function$;

create or replace function public.save_room_s(p_token uuid, p jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; v_cid text := p->>'cinema_id'; v_id text := p->>'id'; nr int := (p->>'rows')::int; nc int := (p->>'cols')::int; old phong; sm jsonb; bad text;
  lay jsonb := case when jsonb_typeof(p->'layout') = 'object' then p->'layout' else null end;
begin
  u := _need_mine(p_token, array['quanly', 'kythuat'], v_cid);
  if v_id is null or v_id !~ ('^' || v_cid || '-[A-Za-z0-9]{1,6}$') then raise exception 'bad_room_id'; end if;
  if nr not between 1 and 26 or nc not between 1 and 30 then raise exception 'bad_size'; end if;
  if lay is not null and length(lay::text) > 8000 then raise exception 'bad_layout'; end if;
  select * into old from phong where phong.id = v_id;
  if old.id is not null and (nr < old.so_hang or nc < old.so_cot) and exists (
      select 1 from giu_ghe l join suat_chieu s on s.id = l.suat_id
      where s.phong_id = v_id and l.trang_thai = 'sold' and s.bat_dau > now()
        and (ascii(left(l.ghe, 1)) - 64 > nr or substr(l.ghe, 2)::int > nc)) then raise exception 'seats_sold'; end if;
  sm := coalesce((select jsonb_object_agg(upper(k), v) from jsonb_each_text(coalesce(p->'seat_map', '{}'::jsonb)) e(k, v)
                  where v <> 'std' and exists (select 1 from loai_ghe t where t.id = v) and upper(k) ~ '^[A-Z][0-9]{1,2}$'
                    and ascii(upper(left(k, 1))) - 64 <= nr and substr(k, 2)::int <= nc), '{}'::jsonb);
  if p->'seat_map' is null then
    sm := coalesce((select jsonb_object_agg(k, v) from (
      select upper(x) k, 'vip' v from jsonb_array_elements_text(coalesce(p->'vip_seats', '[]'::jsonb)) x
      union all select upper(x), 'couple' from jsonb_array_elements_text(coalesce(p->'couple', '[]'::jsonb)) x
      union all select upper(x), 'blocked' from jsonb_array_elements_text(coalesce(p->'blocked', '[]'::jsonb)) x) y), '{}'::jsonb);
  end if;
  select string_agg(distinct l.ghe, ', ' order by l.ghe) into bad
  from giu_ghe l join suat_chieu s on s.id = l.suat_id
  where s.phong_id = v_id and s.trang_thai = 'on' and s.ket_thuc > now()
    and l.ghe in (select k from jsonb_each_text(sm) e(k, v) join loai_ghe t on t.id = v where not t.ban_duoc);
  if bad is not null then raise exception 'seat_sold_blocked %', bad; end if;
  insert into phong (id, rap_id, ten, loai, so_hang, so_cot, hang_vip, so_do_ghe, ghe_vip, ghe_doi, ghe_khoa, hoat_dong, ghi_chu, bo_cuc)
  values (v_id, v_cid, coalesce(trim(p->>'name'), v_id), coalesce(p->>'kind', '2D'), nr, nc,
          coalesce((select array_agg(v::int) from jsonb_array_elements_text(p->'vip') v), '{}'), sm,
          coalesce((select array_agg(k order by k) from jsonb_each_text(sm) e(k, v) where v = 'vip'), '{}'),
          coalesce((select array_agg(k order by k) from jsonb_each_text(sm) e(k, v) where v = 'couple'), '{}'),
          coalesce((select array_agg(k order by k) from jsonb_each_text(sm) e(k, v) join loai_ghe t on t.id = v where not t.ban_duoc), '{}'),
          coalesce((p->>'active')::boolean, true), p->>'note', lay)
  on conflict (id) do update set ten = excluded.ten, loai = excluded.loai, so_hang = excluded.so_hang, so_cot = excluded.so_cot, hang_vip = excluded.hang_vip, so_do_ghe = excluded.so_do_ghe,
    ghe_vip = excluded.ghe_vip, ghe_doi = excluded.ghe_doi, ghe_khoa = excluded.ghe_khoa, hoat_dong = excluded.hoat_dong, ghi_chu = excluded.ghi_chu,
    bo_cuc = case when p ? 'layout' then excluded.bo_cuc else phong.bo_cuc end;
  perform _admin_log(u.ten_dang_nhap, format('lưu phòng %s (%s, %s×%s, %s ghế đặc biệt%s%s)', v_id, coalesce(p->>'kind', '2D'), nr, nc,
    (select count(*) from jsonb_each(sm)), case when coalesce((p->>'active')::boolean, true) then '' else ', tạm ngưng' end,
    case when lay->>'preset' is not null then ', mẫu ' || (lay->>'preset') else '' end));
end $function$;

create or replace function public.save_seat_type_s(p_token uuid, p jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; v_id text := p->>'id';
begin
  u := _need(p_token, array['quanly']);
  if u.rap_id is not null then raise exception 'forbidden'; end if;
  if v_id !~ '^[a-z0-9_]{1,16}$' or length(trim(coalesce(p->>'name', ''))) < 1 then raise exception 'bad_input'; end if;
  if v_id in ('std', 'blocked') and coalesce((p->>'sellable')::boolean, v_id = 'std') <> (v_id = 'std') then raise exception 'bad_input'; end if;
  if (p->>'fixed_a') is not null and (p->>'fixed_a')::numeric <= 0 then raise exception 'bad_input'; end if;
  if (p->>'fixed_b') is not null and (p->>'fixed_b')::numeric <= 0 then raise exception 'bad_input'; end if;
  insert into loai_ghe (id, ten, so_nguoi, phu_thu_a, phu_thu_b, gia_co_dinh_a, gia_co_dinh_b, mau_sac, bieu_tuong, ban_duoc, thu_tu, hoat_dong)
  values (v_id, trim(p->>'name'), coalesce((p->>'persons')::int, 1), coalesce((p->>'surcharge_a')::numeric, 0), coalesce((p->>'surcharge_b')::numeric, 0),
          (p->>'fixed_a')::numeric, (p->>'fixed_b')::numeric,
          coalesce(p->>'color', 'gray'), nullif(p->>'icon', ''), coalesce((p->>'sellable')::boolean, true), coalesce((p->>'sort')::int, 100), coalesce((p->>'active')::boolean, true))
  on conflict (id) do update set ten = excluded.ten, so_nguoi = excluded.so_nguoi, phu_thu_a = excluded.phu_thu_a, phu_thu_b = excluded.phu_thu_b,
    gia_co_dinh_a = excluded.gia_co_dinh_a, gia_co_dinh_b = excluded.gia_co_dinh_b, mau_sac = excluded.mau_sac, bieu_tuong = excluded.bieu_tuong, ban_duoc = excluded.ban_duoc, thu_tu = excluded.thu_tu, hoat_dong = excluded.hoat_dong;
  perform _admin_log(u.ten_dang_nhap, format('lưu loại ghế %s "%s" (%s người, %s%s)', v_id, trim(p->>'name'), coalesce((p->>'persons')::int, 1),
    case when (p->>'fixed_a') is not null then format('giá cứng A %s / B %s', p->>'fixed_a', p->>'fixed_b') else format('phụ thu A %s / B %s', coalesce((p->>'surcharge_a')::numeric, 0), coalesce((p->>'surcharge_b')::numeric, 0)) end,
    case when coalesce((p->>'sellable')::boolean, true) then '' else ', không bán' end));
end $function$;

create or replace function public.scan_member(p_group text, p_card text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare m thanh_vien_doan;
begin
  select * into m from thanh_vien_doan where ma_the = p_card for update;
  if not found or m.ma_doan <> p_group then return 'foreign'; end if;
  if m.da_vao then return 'dup'; end if;
  update thanh_vien_doan set da_vao = true, vao_luc = now() where ma_the = p_card;
  return 'ok';
end $function$;

create or replace function public.scan_member_s(p_token uuid, p_group text, p_card text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare sh text;
begin
  select suat_id into sh from doan where ma = p_group;
  perform _need_cinema(p_token, array['nhanvien', 'quanly'], sh);
  return scan_member(p_group, p_card);
end $function$;

create or replace function public.seat_info_s(p_token uuid, p_show text, p_seat text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; s suat_chieu; l giu_ghe; t ve; o tai_khoan; vw tai_khoan; g doan; r phong; out jsonb;
begin
  select * into s from suat_chieu where id = p_show;
  if s.id is null then raise exception 'unknown_show'; end if;
  u := _need_cinema(p_token, array['nhanvien', 'quanly'], p_show);
  select * into r from phong where id = s.phong_id;
  select * into l from giu_ghe where suat_id = p_show and ghe = p_seat;
  select * into t from ve where suat_id = p_show and ghe = p_seat and trang_thai <> 'refunded' order by tao_luc desc limit 1;
  out := jsonb_build_object(
    'show', jsonb_build_object('id', s.id, 'status', s.trang_thai, 'start_at', s.bat_dau),
    'seat', p_seat,
    'blocked', r.id is not null and p_seat = any(coalesce(r.ghe_khoa, '{}')),
    'lock', case when l.suat_id is null then null else jsonb_build_object('status', l.trang_thai, 'hold_id', l.ma_giu, 'until', l.giu_den, 'grp', l.theo_doan) end,
    'refunds', (select coalesce(jsonb_agg(jsonb_build_object('code', x.ma, 'at', x.tao_luc, 'price', x.gia, 'owner', x.chu_so_huu) order by x.tao_luc desc), '[]'::jsonb)
                from ve x where x.suat_id = p_show and x.ghe = p_seat and x.trang_thai = 'refunded'));
  if t.ma is not null then
    select * into o from tai_khoan where ten_dang_nhap = t.chu_so_huu;
    select * into vw from tai_khoan where ten_dang_nhap = t.nguoi_xem;
    out := out || jsonb_build_object('ticket', jsonb_build_object(
      'code', t.ma, 'order_id', t.ma_don, 'status', t.trang_thai, 'viewer_name', t.ten_nguoi_xem, 'aud', t.doi_tuong, 'verified', t.da_xac_minh, 'need_doc', t.can_giay_to,
      'reason', t.ly_do, 'price', t.gia, 'channel', t.kenh, 'created_at', t.tao_luc, 'used_at', t.dung_luc, 'device_id', t.thiet_bi_id,
      'order_size', (select count(*) from ve x where x.suat_id = p_show and x.trang_thai <> 'refunded'
                       and ((t.chu_so_huu is not null and x.chu_so_huu = t.chu_so_huu) or (t.chu_so_huu is null and x.ma_don = t.ma_don))),
      'owner', case when o.ten_dang_nhap is null then null else jsonb_build_object('username', o.ten_dang_nhap, 'name', o.ten_hien_thi, 'phone', _mask_phone(o.dien_thoai), 'email', _mask_email(o.email),
                 'vneid', o.ma_cong_dan is not null, 'vneid_at', o.vneid_xac_minh_luc, 'points', o.diem, 'since', o.tao_luc) end,
      'viewer', case when vw.ten_dang_nhap is null then null else jsonb_build_object('username', vw.ten_dang_nhap, 'name', vw.ten_hien_thi, 'vneid', vw.ma_cong_dan is not null) end));
  end if;
  select * into g from doan where suat_id = p_show and p_seat = any(cac_ghe) limit 1;
  if g.ma is not null then
    out := out || jsonb_build_object('group', jsonb_build_object('code', g.ma, 'teacher', g.giao_vien, 'org', g.to_chuc, 'status', g.trang_thai, 'counted', g.so_dem, 'entered', g.so_da_vao,
      'members', (select count(*) from thanh_vien_doan m where m.ma_doan = g.ma), 'total', g.tong_tien, 'seats', g.cac_ghe));
  end if;
  return out;
end $function$;

create or replace function public.sell_order(p_show text, p_hold text, p_tickets jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare n_need int := jsonb_array_length(p_tickets); n_ok int;
begin
  update giu_ghe set trang_thai = 'sold', giu_den = null
  where suat_id = p_show and ma_giu = p_hold and trang_thai = 'held' and giu_den >= now()
    and ghe in (select x->>'seat' from jsonb_array_elements(p_tickets) x);
  get diagnostics n_ok = row_count;
  if n_ok <> n_need then raise exception 'hold_expired'; end if;
  insert into ve (ma, ma_don, thiet_bi_id, suat_id, ghe, ten_nguoi_xem, doi_tuong, da_xac_minh, can_giay_to, ly_do, gia, kenh)
  select x->>'code', x->>'order_id', x->>'device_id', p_show, x->>'seat', x->>'viewer_name', x->>'aud',
         coalesce((x->>'verified')::boolean, false), coalesce((x->>'need_doc')::boolean, false), x->>'reason',
         coalesce((x->>'price')::numeric, 0), x->>'channel'
  from jsonb_array_elements(p_tickets) x;
  return true;
end $function$;

create or replace function public.sell_order_u(p_token uuid, p_show text, p_hold text, p_tickets jsonb, p_voucher text DEFAULT NULL::text, p_points integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; v phieu_uu_dai; gross numeric; disc numeric := 0; pts int := 0; paid numeric; earn int;
begin
  u := _need(p_token, array['khach', 'nhanvien', 'quanly']);
  select coalesce(sum((x->>'price')::numeric), 0) into gross from jsonb_array_elements(p_tickets) x;
  if p_voucher is not null and p_voucher <> '' then
    select * into v from phieu_uu_dai where ma = upper(trim(p_voucher)) for update;
    if not _voucher_ok(v, u.ten_dang_nhap) then raise exception 'voucher_invalid'; end if;
    disc := case when v.loai = 'gift' then least(v.so_tien, gross) else round(gross * v.phan_tram / 100) end;
  end if;
  pts := case when u.khach_vang_lai then 0 else least(greatest(coalesce(p_points, 0), 0), u.diem, floor((gross - disc) / 1000)::int) end;
  paid := greatest(0, gross - disc - pts * 1000);
  perform sell_order(p_show, p_hold, p_tickets);
  update ve set chu_so_huu = u.ten_dang_nhap
  where ma in (select x->>'code' from jsonb_array_elements(p_tickets) x) and coalesce(kenh, '') <> 'Quầy';
  update ve set nguoi_ban = u.ten_dang_nhap where ma in (select x->>'code' from jsonb_array_elements(p_tickets) x) and u.vai_tro <> 'khach';
  perform _apply_companions(u.ten_dang_nhap, p_show, p_tickets);
  if v.ma is not null then
    if v.loai = 'promo' and v.chu_so_huu is null then insert into luot_dung_phieu (ma, ten_dang_nhap) values (v.ma, u.ten_dang_nhap);
    else update phieu_uu_dai set dung_luc = now(), dung_boi = u.ten_dang_nhap where ma = v.ma; end if;
  end if;
  earn := case when u.vai_tro = 'khach' and not u.khach_vang_lai then floor(paid * 0.05 / 1000)::int else 0 end;
  update tai_khoan set diem = diem - pts + earn where ten_dang_nhap = u.ten_dang_nhap;
  insert into nhat_ky (loai, noi_dung, thanh_cong) values ('pay', format('@%s thanh toán %s đ (giảm %s đ, dùng %s điểm, +%s điểm)%s', u.ten_dang_nhap, paid, disc, pts, earn, case when u.khach_vang_lai then ' – khách vãng lai ' || u.email else '' end), true);
  if u.vai_tro = 'khach' and u.email is not null then perform _mail_order(u.ten_dang_nhap, p_hold); end if;
  return jsonb_build_object('gross', gross, 'discount', disc, 'points_used', pts, 'paid', paid, 'points_earned', earn, 'points', u.diem - pts + earn,
    'mailed_to', case when u.vai_tro = 'khach' then u.email end);
end $function$;

create or replace function public.session_info(p_token uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
as $function$
  select _session_json(p_token) where (select ten_dang_nhap from _me(p_token)) is not null;
$function$;

create or replace function public.set_film_cinema_s(p_token uuid, p_film text, p_cinema text, p_active boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan;
begin
  u := _need_mine(p_token, array['quanly'], p_cinema);
  insert into phim_rap (rap_id, phim_id, hoat_dong) values (p_cinema, p_film, p_active)
  on conflict (rap_id, phim_id) do update set hoat_dong = excluded.hoat_dong;
  perform _admin_log(u.ten_dang_nhap, format('%s phim %s %s rạp %s', case when p_active then 'phân phối' else 'bỏ' end, p_film, case when p_active then 'cho' else 'khỏi' end, p_cinema));
end $function$;

create or replace function public.set_pref(p_token uuid, p_confirm_every boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan;
begin
  u := _need(p_token, array['khach', 'nhanvien', 'quanly']);
  update tai_khoan set xac_nhan_moi_lan = coalesce(p_confirm_every, xac_nhan_moi_lan) where ten_dang_nhap = u.ten_dang_nhap;
  return _session_json(p_token);
end $function$;

create or replace function public.shift_approve_s(p_token uuid, p_id bigint, p_ok boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; s ca_lam;
begin
  u := _need(p_token, array['quanly']);
  select * into s from ca_lam where id = p_id; if s.id is null then raise exception 'unknown_shift'; end if;
  if not _staff_scope(u, s.rap_id) then raise exception 'wrong_cinema'; end if;
  update ca_lam set trang_thai = case when p_ok then 'confirmed' else 'declined' end where id = p_id;
  perform _admin_log(u.ten_dang_nhap, format('%s ca #%s @%s %s', case when p_ok then 'duyệt' else 'từ chối' end, p_id, s.ten_dang_nhap, to_char(s.bat_dau at time zone 'Asia/Ho_Chi_Minh', 'DD/MM HH24:MI')));
end $function$;

create or replace function public.shift_confirm_s(p_token uuid, p_id bigint, p_ok boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan;
begin
  u := _need(p_token, array['nhanvien', 'kythuat', 'phucvu', 'quanly']);
  update ca_lam set trang_thai = case when p_ok then 'confirmed' else 'declined' end where id = p_id and ten_dang_nhap = u.ten_dang_nhap;
  if not found then raise exception 'forbidden'; end if;
end $function$;

create or replace function public.shift_delete_s(p_token uuid, p_id bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; s ca_lam;
begin
  u := _need(p_token, array['quanly']);
  select * into s from ca_lam where id = p_id; if s.id is null then return; end if;
  if not _staff_scope(u, s.rap_id) then raise exception 'wrong_cinema'; end if;
  delete from ca_lam where id = p_id;
  perform _admin_log(u.ten_dang_nhap, format('xoá ca #%s của @%s', p_id, s.ten_dang_nhap));
end $function$;

create or replace function public.shift_request_s(p_token uuid, p jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; s_at timestamptz := (p->>'start_at')::timestamptz; e_at timestamptz := (p->>'end_at')::timestamptz; sid bigint; cid text;
begin
  u := _need(p_token, array['nhanvien', 'kythuat', 'phucvu', 'quanly']);
  cid := coalesce(u.rap_id, p->>'cinema_id');
  if cid is null or not exists (select 1 from rap where id = cid) then raise exception 'unknown_cinema'; end if;
  if s_at is null or e_at is null or e_at <= s_at or e_at - s_at > interval '14 hours' then raise exception 'bad_input'; end if;
  if s_at < now() - interval '1 hour' then raise exception 'bad_input'; end if;
  if exists (select 1 from ca_lam x where x.ten_dang_nhap = u.ten_dang_nhap and x.trang_thai not in ('cancelled', 'declined') and x.bat_dau < e_at and x.ket_thuc > s_at) then raise exception 'shift_overlap'; end if;
  insert into ca_lam (rap_id, ten_dang_nhap, ngay, bat_dau, ket_thuc, loai, nhiem_vu, trang_thai, ghi_chu, nguoi_tao)
  values (cid, u.ten_dang_nhap, (s_at at time zone 'Asia/Ho_Chi_Minh')::date, s_at, e_at, coalesce(p->>'kind', 'sang'), coalesce(p->>'duty', 'quay'), 'requested', p->>'note', u.ten_dang_nhap) returning id into sid;
  insert into nhat_ky (loai, noi_dung, thanh_cong) values ('attend', format('@%s đăng ký ca %s %s–%s (%s)', u.ten_dang_nhap, to_char(s_at at time zone 'Asia/Ho_Chi_Minh', 'DD/MM'), to_char(s_at at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI'), to_char(e_at at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI'), coalesce(p->>'duty', 'quay')), true);
  return sid;
end $function$;

create or replace function public.shift_save_s(p_token uuid, p jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; st tai_khoan; cid text := p->>'cinema_id'; s_at timestamptz := (p->>'start_at')::timestamptz; e_at timestamptz := (p->>'end_at')::timestamptz; sid bigint := (p->>'id')::bigint;
begin
  u := _need(p_token, array['quanly']);
  if not _staff_scope(u, cid) then raise exception 'wrong_cinema'; end if;
  select * into st from tai_khoan where ten_dang_nhap = p->>'username';
  if st.ten_dang_nhap is null or st.vai_tro = 'khach' then raise exception 'unknown_user'; end if;
  if st.rap_id is not null and st.rap_id <> cid then raise exception 'wrong_cinema'; end if;
  if s_at is null or e_at is null or e_at <= s_at or e_at - s_at > interval '14 hours' then raise exception 'bad_input'; end if;
  if exists (select 1 from ca_lam x where x.ten_dang_nhap = st.ten_dang_nhap and x.trang_thai <> 'cancelled' and x.id is distinct from sid and x.bat_dau < e_at and x.ket_thuc > s_at) then raise exception 'shift_overlap'; end if;
  if sid is null then
    insert into ca_lam (rap_id, ten_dang_nhap, ngay, bat_dau, ket_thuc, loai, nhiem_vu, ghi_chu, nguoi_tao)
    values (cid, st.ten_dang_nhap, (s_at at time zone 'Asia/Ho_Chi_Minh')::date, s_at, e_at, coalesce(p->>'kind', 'sang'), coalesce(p->>'duty', 'quay'), p->>'note', u.ten_dang_nhap) returning id into sid;
  else
    update ca_lam set ten_dang_nhap = st.ten_dang_nhap, ngay = (s_at at time zone 'Asia/Ho_Chi_Minh')::date, bat_dau = s_at, ket_thuc = e_at, loai = coalesce(p->>'kind', loai), nhiem_vu = coalesce(p->>'duty', nhiem_vu), ghi_chu = p->>'note', trang_thai = 'planned' where id = sid and rap_id = cid;
  end if;
  perform _admin_log(u.ten_dang_nhap, format('phân ca @%s %s %s–%s (%s)', st.ten_dang_nhap, to_char(s_at at time zone 'Asia/Ho_Chi_Minh', 'DD/MM'), to_char(s_at at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI'), to_char(e_at at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI'), coalesce(p->>'duty', 'quay')));
  return sid;
end $function$;

create or replace function public.shifts_list_s(p_token uuid, p_from date, p_to date, p_cinema text DEFAULT NULL::text)
 RETURNS TABLE(id bigint, cinema_id text, username text, display_name text, role text, day date, start_at timestamp with time zone, end_at timestamp with time zone, kind text, duty text, status text, note text, check_in timestamp with time zone, check_out timestamp with time zone, late_min integer, att_method text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan;
begin
  u := _need(p_token, array['nhanvien', 'kythuat', 'phucvu', 'quanly']);
  return query select s.id, s.rap_id, s.ten_dang_nhap, a.ten_hien_thi, a.vai_tro, s.ngay, s.bat_dau, s.ket_thuc, s.loai, s.nhiem_vu, s.trang_thai, s.ghi_chu, t.gio_vao, t.gio_ra, coalesce(t.phut_tre, 0), t.phuong_thuc
    from ca_lam s join tai_khoan a on a.ten_dang_nhap = s.ten_dang_nhap left join cham_cong t on t.ca_id = s.id
    where s.ngay between p_from and p_to and s.trang_thai <> 'cancelled'
      and (case when u.vai_tro = 'quanly' then (u.rap_id is null or s.rap_id = u.rap_id) and (p_cinema is null or s.rap_id = p_cinema) else s.ten_dang_nhap = u.ten_dang_nhap end)
    order by s.ngay, s.bat_dau, a.ten_hien_thi;
end $function$;

create or replace function public.show_tickets_s(p_token uuid, p_show text)
 RETURNS TABLE(code text, seat text, status text, viewer_name text, aud text, verified boolean, need_doc boolean, price numeric, channel text, created_at timestamp with time zone, used_at timestamp with time zone, owner_user text, owner_name text, viewer_user text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
as $function$
begin
  perform _need_cinema(p_token, array['nhanvien', 'quanly'], p_show);
  return query select t.ma, t.ghe, t.trang_thai, t.ten_nguoi_xem, t.doi_tuong, t.da_xac_minh, t.can_giay_to, t.gia, t.kenh, t.tao_luc, t.dung_luc, t.chu_so_huu, o.ten_hien_thi, t.nguoi_xem
    from ve t left join tai_khoan o on o.ten_dang_nhap = t.chu_so_huu
    where t.suat_id = p_show and t.trang_thai <> 'refunded' order by t.ghe;
end $function$;

create or replace function public.staff_list_s(p_token uuid, p_q text DEFAULT NULL::text)
 RETURNS TABLE(username text, role text, display_name text, cinema_id text, phone text, email text, dob date, "position" text, department text, active boolean, hired_at date, contract_type text, contract_until date, hourly_rate numeric, salary_base numeric, bonus_pct numeric, insurance boolean, notes text, vneid boolean, created_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; q text := lower(coalesce(p_q, ''));
begin
  u := _need(p_token, array['quanly']);
  return query select a.ten_dang_nhap, a.vai_tro, a.ten_hien_thi, a.rap_id, a.dien_thoai, a.email, a.ngay_sinh, a.chuc_vu, a.bo_phan, a.hoat_dong, a.ngay_vao_lam,
      a.loai_hop_dong, a.hop_dong_den, a.luong_gio, a.luong_co_ban, a.thuong_phan_tram, a.bao_hiem, a.ghi_chu, a.ma_cong_dan is not null, a.tao_luc
    from tai_khoan a where a.vai_tro <> 'khach' and (u.rap_id is null or a.rap_id = u.rap_id)
      and (q = '' or lower(coalesce(a.ten_hien_thi, '')) like '%' || q || '%' or a.ten_dang_nhap like '%' || q || '%' or coalesce(a.dien_thoai, '') like '%' || q || '%'
           or lower(coalesce(a.email, '')) like '%' || q || '%' or lower(coalesce(a.chuc_vu, '')) like '%' || q || '%' or a.vai_tro like '%' || q || '%')
    order by a.hoat_dong desc, a.vai_tro desc, a.ten_hien_thi;
end $function$;

create or replace function public.staff_note_s(p_token uuid, p jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; st tai_khoan; nid bigint;
begin
  u := _need(p_token, array['quanly']);
  select * into st from tai_khoan where ten_dang_nhap = p->>'username';
  if st.ten_dang_nhap is null or st.vai_tro = 'khach' then raise exception 'unknown_user'; end if;
  if not _staff_scope(u, st.rap_id) then raise exception 'wrong_cinema'; end if;
  if (p->>'kind') not in ('reward', 'violation') then raise exception 'bad_input'; end if;
  insert into thuong_phat (ten_dang_nhap, loai, so_tien, ghi_chu, nguoi_tao) values (st.ten_dang_nhap, p->>'kind', abs(coalesce((p->>'amount')::numeric, 0)), p->>'note', u.ten_dang_nhap) returning id into nid;
  perform _admin_log(u.ten_dang_nhap, format('%s @%s: %s (%s đ)', case when p->>'kind' = 'reward' then 'khen thưởng' else 'vi phạm' end, st.ten_dang_nhap, coalesce(p->>'note', ''), abs(coalesce((p->>'amount')::numeric, 0))));
  return nid;
end $function$;

create or replace function public.staff_save_s(p_token uuid, p jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
as $function$
declare u tai_khoan; un text := lower(trim(p->>'username')); r text := coalesce(p->>'role', 'nhanvien'); cid text := nullif(p->>'cinema_id', ''); ex tai_khoan;
begin
  u := _need(p_token, array['quanly']);
  if r not in ('nhanvien', 'kythuat', 'phucvu', 'quanly') then raise exception 'bad_role'; end if;
  if un !~ '^[a-z0-9_.]{3,32}$' then raise exception 'bad_username'; end if;
  if length(trim(coalesce(p->>'name', ''))) < 2 then raise exception 'bad_input'; end if;
  if u.rap_id is not null and (cid is null or cid <> u.rap_id) then raise exception 'wrong_cinema'; end if;
  if cid is not null and not exists (select 1 from rap where id = cid) then raise exception 'unknown_cinema'; end if;
  if (p->>'phone') is not null and (p->>'phone') <> '' and regexp_replace(p->>'phone', '[^0-9]', '', 'g') !~ '^0[0-9]{9}$' then raise exception 'bad_phone'; end if;
  select * into ex from tai_khoan where ten_dang_nhap = un;
  if ex.ten_dang_nhap is null then
    if length(coalesce(p->>'pass', '')) < 6 then raise exception 'weak_password'; end if;
    insert into tai_khoan (ten_dang_nhap, mat_khau_bam, vai_tro, ten_hien_thi, rap_id) values (un, extensions.crypt(p->>'pass', extensions.gen_salt('bf', 8)), r, left(trim(p->>'name'), 60), cid);
    perform _admin_log(u.ten_dang_nhap, format('thêm nhân viên @%s (%s%s)', un, r, case when cid is not null then ', rạp ' || cid else '' end));
  else
    if ex.vai_tro = 'khach' then raise exception 'bad_role'; end if;
    if u.rap_id is not null and ex.rap_id <> u.rap_id then raise exception 'wrong_cinema'; end if;
    if ex.ten_dang_nhap = u.ten_dang_nhap and (r <> u.vai_tro or coalesce((p->>'active')::boolean, true) = false) then raise exception 'bad_input'; end if;   -- không tự hạ quyền / tự khoá
    if length(coalesce(p->>'pass', '')) >= 6 then update tai_khoan set mat_khau_bam = extensions.crypt(p->>'pass', extensions.gen_salt('bf', 8)) where ten_dang_nhap = un;
      perform _admin_log(u.ten_dang_nhap, 'đặt lại mật khẩu @' || un); end if;
    perform _admin_log(u.ten_dang_nhap, format('sửa nhân viên @%s (%s%s%s)', un, r, case when cid is not null then ', rạp ' || cid else '' end, case when coalesce((p->>'active')::boolean, true) then '' else ', KHOÁ' end));
  end if;
  update tai_khoan set vai_tro = r, ten_hien_thi = left(trim(p->>'name'), 60), rap_id = cid, dien_thoai = nullif(regexp_replace(coalesce(p->>'phone', ''), '[^0-9]', '', 'g'), ''),
    email = nullif(lower(trim(coalesce(p->>'email', ''))), ''), ngay_sinh = (p->>'dob')::date, chuc_vu = nullif(p->>'position', ''), bo_phan = nullif(p->>'department', ''),
    hoat_dong = coalesce((p->>'active')::boolean, true), ngay_vao_lam = (p->>'hired_at')::date, loai_hop_dong = nullif(p->>'contract_type', ''), hop_dong_den = (p->>'contract_until')::date,
    luong_gio = coalesce((p->>'hourly_rate')::numeric, 0), luong_co_ban = coalesce((p->>'salary_base')::numeric, 0), thuong_phan_tram = coalesce((p->>'bonus_pct')::numeric, 0),
    bao_hiem = coalesce((p->>'insurance')::boolean, false), ghi_chu = nullif(p->>'notes', '')
  where ten_dang_nhap = un;
  if not coalesce((p->>'active')::boolean, true) then delete from phien where ten_dang_nhap = un; end if;
exception when unique_violation then raise exception 'email_taken';
end $function$;

create or replace function public.staff_stats_s(p_token uuid, p_from date, p_to date)
 RETURNS TABLE(username text, display_name text, role text, cinema_id text, "position" text, shifts integer, confirmed integer, hours numeric, late_count integer, late_min integer, absent integer, tickets integer, revenue numeric, rewards numeric, violations numeric, notes jsonb, hourly_rate numeric, salary_base numeric, bonus_pct numeric, leaves_approved integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan;
begin
  u := _need(p_token, array['quanly']);
  return query select a.ten_dang_nhap, a.ten_hien_thi, a.vai_tro, a.rap_id, a.chuc_vu,
      (select count(*)::int from ca_lam s where s.ten_dang_nhap = a.ten_dang_nhap and s.ngay between p_from and p_to and s.trang_thai <> 'cancelled'),
      (select count(*)::int from ca_lam s where s.ten_dang_nhap = a.ten_dang_nhap and s.ngay between p_from and p_to and s.trang_thai = 'confirmed'),
      (select coalesce(round(sum(extract(epoch from (coalesce(t.gio_ra, least(s.ket_thuc, now())) - t.gio_vao)) / 3600)::numeric, 1), 0) from ca_lam s join cham_cong t on t.ca_id = s.id where s.ten_dang_nhap = a.ten_dang_nhap and s.ngay between p_from and p_to and t.gio_vao is not null),
      (select count(*)::int from ca_lam s join cham_cong t on t.ca_id = s.id where s.ten_dang_nhap = a.ten_dang_nhap and s.ngay between p_from and p_to and t.phut_tre > 5),
      (select coalesce(sum(t.phut_tre), 0)::int from ca_lam s join cham_cong t on t.ca_id = s.id where s.ten_dang_nhap = a.ten_dang_nhap and s.ngay between p_from and p_to),
      (select count(*)::int from ca_lam s left join cham_cong t on t.ca_id = s.id where s.ten_dang_nhap = a.ten_dang_nhap and s.ngay between p_from and p_to and s.trang_thai <> 'cancelled' and s.ket_thuc < now() and t.gio_vao is null),
      (select count(*)::int from ve t where t.nguoi_ban = a.ten_dang_nhap and t.trang_thai <> 'refunded' and (t.tao_luc at time zone 'Asia/Ho_Chi_Minh')::date between p_from and p_to),
      (select coalesce(sum(t.gia), 0) from ve t where t.nguoi_ban = a.ten_dang_nhap and t.trang_thai <> 'refunded' and (t.tao_luc at time zone 'Asia/Ho_Chi_Minh')::date between p_from and p_to),
      (select coalesce(sum(n.so_tien), 0) from thuong_phat n where n.ten_dang_nhap = a.ten_dang_nhap and n.loai = 'reward' and (n.tao_luc at time zone 'Asia/Ho_Chi_Minh')::date between p_from and p_to),
      (select coalesce(sum(n.so_tien), 0) from thuong_phat n where n.ten_dang_nhap = a.ten_dang_nhap and n.loai = 'violation' and (n.tao_luc at time zone 'Asia/Ho_Chi_Minh')::date between p_from and p_to),
      (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'kind', n.loai, 'amount', n.so_tien, 'note', n.ghi_chu, 'at', n.tao_luc, 'by', n.nguoi_tao) order by n.tao_luc desc), '[]'::jsonb) from thuong_phat n where n.ten_dang_nhap = a.ten_dang_nhap and (n.tao_luc at time zone 'Asia/Ho_Chi_Minh')::date between p_from and p_to),
      a.luong_gio, a.luong_co_ban, a.thuong_phan_tram,
      (select count(*)::int from nghi_phep l where l.ten_dang_nhap = a.ten_dang_nhap and l.trang_thai = 'approved' and l.den_ngay >= p_from and l.tu_ngay <= p_to)
    from tai_khoan a where a.vai_tro <> 'khach' and a.hoat_dong and (u.rap_id is null or a.rap_id = u.rap_id)
    order by a.rap_id nulls first, a.ten_hien_thi;
end $function$;

create or replace function public.ticket_qr(p_token uuid, p_code text, p_back integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; t ve; w bigint := floor(extract(epoch from now()) / 15);
begin
  u := _need(p_token, array['khach', 'nhanvien', 'quanly']);
  select * into t from ve where ma = p_code;
  if t.ma is null then raise exception 'unknown_ticket'; end if;
  if u.vai_tro = 'khach' and coalesce(t.chu_so_huu, '') <> u.ten_dang_nhap and coalesce(t.nguoi_xem, '') <> u.ten_dang_nhap then raise exception 'forbidden'; end if;
  if p_back <> 0 and u.vai_tro <> 'quanly' then raise exception 'forbidden'; end if;
  w := w - greatest(p_back, 0);
  return jsonb_build_object('payload', 'CV1.' || t.ma || '.' || w || '.' || _qr_sig(t.ma, w),
    'status', t.trang_thai, 'issued_at', to_timestamp(w * 15), 'next_at', to_timestamp((w + 1) * 15));
end $function$;

create or replace function public.tickets_by_citizen(p_token uuid, p_key text)
 RETURNS TABLE(code text, show_id text, seat text, viewer_name text, status text, need_doc boolean, owner_user text, username text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
as $function$
begin
  perform _need(p_token, array['nhanvien', 'quanly']);
  return query select t.ma, t.suat_id, t.ghe, t.ten_nguoi_xem, t.trang_thai, t.can_giay_to, t.chu_so_huu, a.ten_dang_nhap
    from ve t join tai_khoan a on a.ten_dang_nhap = coalesce(t.nguoi_xem, t.chu_so_huu) join suat_chieu s on s.id = t.suat_id
    where a.ma_cong_dan = p_key and t.trang_thai = 'valid' and s.ket_thuc > now() and s.bat_dau < now() + interval '12 hours'
    order by s.bat_dau;
end $function$;

create or replace function public.unlink_vneid(p_token uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan;
begin
  u := _need(p_token, array['khach', 'nhanvien', 'quanly']);
  update tai_khoan set ma_cong_dan = null, ngay_sinh = null, vneid_xac_minh_luc = null, vneid_cach = null where ten_dang_nhap = u.ten_dang_nhap;
  return _session_json(p_token);
end $function$;

create or replace function public.update_show_s(p_token uuid, p_id text, p_room text, p_start timestamp with time zone, p_end timestamp with time zone)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; s suat_chieu; c suat_chieu; rm phong;
begin
  select * into s from suat_chieu where id = p_id;
  if s.id is null then raise exception 'unknown_show'; end if;
  u := _need_mine(p_token, array['quanly'], coalesce(s.rap_id, _room_cinema(s.phong_id)));
  if _room_cinema(p_room) is distinct from coalesce(s.rap_id, _room_cinema(s.phong_id)) then raise exception 'wrong_cinema'; end if;
  if s.trang_thai = 'cancelled' then raise exception 'show_cancelled'; end if;
  select * into rm from phong where id = p_room;
  if rm.id is not null and not rm.hoat_dong then raise exception 'room_inactive'; end if;
  if p_room <> s.phong_id and exists (select 1 from ve t where t.suat_id = p_id and t.trang_thai <> 'refunded') then raise exception 'has_tickets'; end if;
  select * into c from suat_chieu x where x.phong_id = p_room and x.id <> p_id and x.trang_thai = 'on' and x.bat_dau < p_end and x.ket_thuc > p_start limit 1;
  if found then return c.id; end if;
  update suat_chieu set phong_id = p_room, bat_dau = p_start, ket_thuc = p_end,
    dinh_dang = coalesce((select case loai when '3D' then '3D Phụ đề' when 'GOLD' then '2D Phụ đề · Phòng GOLD' when 'IMAX' then 'IMAX 2D' else '2D Phụ đề' end from phong where id = p_room), dinh_dang)
  where id = p_id;
  perform _admin_log(u.ten_dang_nhap, format('đổi suất %s → phòng %s lúc %s', p_id, p_room, to_char(p_start at time zone 'Asia/Ho_Chi_Minh', 'DD/MM HH24:MI')));
  return null;
end $function$;

create or replace function public.verify_qr(p_token uuid, p_payload text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; parts text[]; v_code text; v_win bigint; now_win bigint := floor(extract(epoch from now()) / 15);
        st text; age int; v_id bigint;
begin
  u := _need(p_token, array['nhanvien', 'quanly']);
  parts := string_to_array(trim(p_payload), '.');
  if array_length(parts, 1) = 4 and parts[1] = 'CV1' and parts[3] ~ '^[0-9]{1,12}$' then
    v_code := upper(parts[2]); v_win := parts[3]::bigint;
    age := ((now_win - v_win) * 15)::int;
    if parts[4] <> _qr_sig(v_code, v_win) or v_win > now_win then st := 'forged';
    elsif now_win - v_win > 2 then st := 'expired';
    else st := 'ok'; end if;
  else
    v_code := upper(trim(p_payload)); st := 'static'; age := null;
  end if;
  insert into xac_minh (loai, thanh_cong, ten_tai_khoan, phuong_thuc, chi_tiet)
  values ('qr', st = 'ok', u.ten_hien_thi, 'soát QR', jsonb_build_object('status', st, 'code', v_code, 'age_seconds', age))
  returning id into v_id;
  return jsonb_build_object('status', st, 'code', v_code, 'age_seconds', age, 'record_id', v_id);
end $function$;

create or replace function public.voucher_check(p_token uuid, p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
as $function$
declare u tai_khoan; v phieu_uu_dai;
begin
  u := _need(p_token, array['khach', 'nhanvien', 'quanly']);
  select * into v from phieu_uu_dai where ma = upper(trim(p_code));
  if v.ma is null then raise exception 'voucher_unknown'; end if;
  if v.het_han is not null and v.het_han < now() then raise exception 'voucher_expired'; end if;
  if v.chu_so_huu is not null and v.chu_so_huu <> u.ten_dang_nhap then raise exception 'voucher_not_yours'; end if;
  if not _voucher_ok(v, u.ten_dang_nhap) then raise exception 'voucher_used'; end if;
  return jsonb_build_object('code', v.ma, 'kind', v.loai, 'amount', v.so_tien, 'percent', v.phan_tram, 'expires_at', v.het_han);
end $function$;

commit;

-- PostgREST (API Supabase) nạp lại danh sách bảng/cột mới ngay
notify pgrst, 'reload schema';
