-- CineVin – migration 023: thời gian giữ ghế do quản lý đặt, máy chủ tự giới hạn hạn giữ. Chạy SAU 022. Chạy lại nhiều lần không sao.
--   • app_settings.hold_min = mặc định toàn chuỗi (5 phút); cinemas.hold_min = riêng từng rạp (null = theo chuỗi), 1–15 phút.
--   • hold_min_for(show) = số phút giữ ghế của rạp chiếu suất đó.
--   • hold_seat tự cắt p_until về tối đa now() + số phút đó (+30 s bù lệch giờ) → không ai (kể cả bot gọi thẳng API)
--     giữ ghế lâu hơn quản lý cho phép. Edge Function seat-lock cũng cắt hạn khoá Redis theo hold_min_for.
--   • save_hold_min_s: quản lý chuỗi sửa mặc định chuỗi; quản lý rạp sửa rạp mình (null = dùng lại mặc định chuỗi).

alter table public.cinemas add column if not exists hold_min int;
do $$ begin alter table public.cinemas add constraint cinemas_hold_min_chk check (hold_min between 1 and 15); exception when duplicate_object then null; end $$;

create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
insert into public.app_settings (key, value) values ('hold_min', '5'::jsonb) on conflict (key) do nothing;
alter table public.app_settings enable row level security;
drop policy if exists app_settings_read on public.app_settings;
create policy app_settings_read on public.app_settings for select using (true);
grant select on public.app_settings to anon, authenticated;
do $$ begin alter publication supabase_realtime add table public.app_settings; exception when duplicate_object then null; end $$;

create or replace function public.hold_min_for(p_show text)
returns int language sql stable security definer set search_path = public as $$
  select coalesce(
    (select c.hold_min from shows s left join rooms r on r.id = s.room_id join cinemas c on c.id = coalesce(s.cinema_id, r.cinema_id) where s.id = p_show),
    (select (value #>> '{}')::int from app_settings where key = 'hold_min'),
    5)
$$;

create or replace function public.hold_seat(p_show text, p_seat text, p_hold text, p_until timestamptz)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_until timestamptz := least(coalesce(p_until, now()), now() + make_interval(mins => hold_min_for(p_show)) + interval '30 seconds');
begin
  if not _seat_sellable(p_show, p_seat) then return false; end if;   -- ghế bảo trì / không bán
  delete from seat_locks where show_id = p_show and seat = p_seat and status = 'held' and until < now();
  insert into seat_locks (show_id, seat, status, hold_id, until) values (p_show, p_seat, 'held', p_hold, v_until);
  return true;
exception when unique_violation then
  return false;
end $$;

create or replace function public.save_hold_min_s(p_token uuid, p_cinema text, p_min int)
returns void language plpgsql security definer set search_path = public as $$
declare u app_users;
begin
  if p_min is not null and (p_min < 1 or p_min > 15) then raise exception 'bad_input'; end if;
  if p_cinema is null or p_cinema = '*' then
    u := _need(p_token, array['quanly']);
    if u.cinema_id is not null or p_min is null then raise exception 'forbidden'; end if;
    insert into app_settings (key, value, updated_at) values ('hold_min', to_jsonb(p_min), now())
      on conflict (key) do update set value = excluded.value, updated_at = now();
  else
    u := _need_mine(p_token, array['quanly'], p_cinema);
    update cinemas set hold_min = p_min where id = p_cinema;
    if not found then raise exception 'unknown_cinema'; end if;
  end if;
  perform _admin_log(u.username, format('Giữ ghế %s: %s', case when p_cinema is null or p_cinema = '*' then 'mặc định toàn chuỗi' else 'rạp ' || p_cinema end,
    coalesce(p_min || ' phút', 'theo mặc định chuỗi')));
end $$;

grant execute on function public.hold_min_for(text), public.save_hold_min_s(uuid, text, int) to anon, authenticated;
grant execute on function public.hold_seat(text, text, text, timestamptz) to anon, authenticated;
