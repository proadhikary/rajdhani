-- Sarvam AI voice: Indian English first, then Hindi.
-- Run once in Supabase → SQL Editor (safe to re-run).
alter table public.settings
  add column if not exists voice_engine         text    not null default 'sarvam'
      check (voice_engine in ('sarvam', 'browser')),
  add column if not exists announce_hindi       boolean not null default true,
  add column if not exists announce_template_hi text    not null
      default 'ऑर्डर नंबर {n}, आपका ऑर्डर तैयार है। कृपया काउंटर से ले लें।',
  add column if not exists sarvam_speaker_en    text    not null default 'ritu_hi_ads_informal',
  add column if not exists sarvam_speaker_hi    text    not null default 'ritu_hi_ads_informal',
  add column if not exists sarvam_model         text    not null default 'bulbul:v4-flash',
  add column if not exists sarvam_pace          numeric not null default 1
      check (sarvam_pace between 0.5 and 2);

-- announce_template is the English message (spoken with en-IN).
alter table public.settings
  alter column announce_template set default 'Order number {n}, your order is ready. Please collect from the counter.',
  alter column announce_repeat set default 1;

-- English + Hindi is already two calls; play the pair once unless the admin changed it.
update public.settings set announce_repeat = 1, updated_at = now()
 where id = 1 and announce_repeat = 2;
