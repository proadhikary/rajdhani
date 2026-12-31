-- Daily reset at 3 AM, plus a manual "Start new day" for admins.
-- Run once in Supabase → SQL Editor (safe to re-run). Needs 003_daily_reset.sql.

-- When an admin last started a new day by hand (null = never).
alter table public.settings add column if not exists day_started_at timestamptz;

alter table public.settings alter column day_reset_hour set default 3;
update public.settings set day_reset_hour = 3 where id = 1 and day_reset_hour = 4;

-- Close every order still open from before the current day started
-- (the scheduled reset, or an admin's manual reset, whichever was later).
create or replace function public.close_previous_days()
returns integer
language plpgsql security definer set search_path = public
as $$
declare n integer;
begin
  update public.orders
     set status = 'served', served_at = coalesce(ready_at, preparing_at, created_at)
   where status in ('queued', 'preparing', 'ready')
     and (business_date < public.business_today()
          or created_at < coalesce((select day_started_at from public.settings where id = 1), '-infinity'));
  get diagnostics n = row_count;
  return n;
end
$$;
revoke execute on function public.close_previous_days() from public, anon, authenticated;

-- Admin: start a new day now. Clears the board and numbers start again from 1.
create or replace function public.start_new_day()
returns integer
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  update public.settings set day_started_at = now() where id = 1;
  return public.close_previous_days();
end
$$;
grant execute on function public.start_new_day() to authenticated;
