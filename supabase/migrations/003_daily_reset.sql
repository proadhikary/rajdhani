-- Daily reset: order numbers start again from 1 every day.
-- The business day changes at settings.day_reset_hour (IST, default 4 AM so
-- late-night orders still count as "tonight"). When it changes, every order
-- still open from an earlier day is closed automatically.
-- Run once in Supabase → SQL Editor (safe to re-run).

alter table public.settings
  add column if not exists day_reset_hour integer not null default 4
      check (day_reset_hour between 0 and 23);

-- Today's business date in IST, honouring the reset hour.
create or replace function public.business_today()
returns date
language sql stable set search_path = public
as $$
  select ((now() at time zone 'Asia/Kolkata')
          - make_interval(hours => coalesce((select day_reset_hour from public.settings where id = 1), 4)))::date
$$;

alter table public.orders alter column business_date set default public.business_today();

-- Served time is stamped automatically unless the update sets it explicitly
-- (the day reset sets it to when the food was ready, so stats stay honest).
create or replace function public.orders_stamp()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    case new.status
      when 'preparing' then new.preparing_at := coalesce(new.preparing_at, now());
      when 'ready'     then new.ready_at := now(); new.called_at := now();
                            new.call_count := coalesce(new.call_count, 0) + 1;
      when 'served'    then
        if tg_op = 'INSERT' or new.served_at is not distinct from old.served_at then
          new.served_at := now();
        end if;
      when 'cancelled' then new.cancelled_at := now();
      else null;
    end case;
    -- Moving backwards clears the later stamps so timings stay honest.
    if new.status in ('queued') then
      new.preparing_at := null; new.ready_at := null;
    elsif new.status = 'preparing' then
      new.ready_at := null;
    end if;
  end if;
  return new;
end
$$;

-- Close every order still open from an earlier business day.
create or replace function public.close_previous_days()
returns integer
language plpgsql security definer set search_path = public
as $$
declare n integer;
begin
  update public.orders
     set status = 'served', served_at = coalesce(ready_at, preparing_at, created_at)
   where status in ('queued', 'preparing', 'ready')
     and business_date < public.business_today();
  get diagnostics n = row_count;
  return n;
end
$$;
revoke execute on function public.close_previous_days() from public, anon, authenticated;

-- The first order of a new day clears yesterday's leftovers, so #1 can be entered.
create or replace function public.orders_close_stale()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  perform public.close_previous_days();
  return new;
end
$$;

-- Also run the reset in the background every 15 minutes (needs pg_cron,
-- which Supabase provides). Screens hide earlier days on their own, so this
-- only keeps the database tidy; it's skipped if pg_cron isn't available.
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('rajdhani-daily-reset', '*/15 * * * *', 'select public.close_previous_days()');
exception when others then
  raise notice 'pg_cron not available, skipping background reset: %', sqlerrm;
end $$;
