-- Scheduled and full-screen ads (offers, festival wishes, …).
-- Run once in Supabase → SQL Editor (safe to re-run). Needs 005 first.

alter table public.promos
  -- When the ad runs. Null = no limit on that side.
  add column if not exists starts_at            timestamptz,
  add column if not exists ends_at              timestamptz,
  -- Cover the whole TV every N minutes. 0 = never.
  add column if not exists fullscreen_every_min integer not null default 0
      check (fullscreen_every_min between 0 and 1440),
  -- Changes when an admin presses "Show full screen now".
  add column if not exists fullscreen_at        timestamptz,
  -- Also show in the small rotating slot under the boards.
  add column if not exists in_rotation          boolean not null default true;
