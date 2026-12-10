-- Daily Verse Challenge streak. Apply later with the Supabase CLI.
-- Do not run this from the app, and do not apply it from this change.
--
-- One jsonb object on the player's own profile. The profile table already
-- limits every row to auth.uid(), so this column does not add a policy.
-- The object stores the last Chicago day the challenge was finished, the
-- current count, the best count, and the Chicago day a grace day was last
-- used. It does not store the question, the answer, a name, or an email.
-- Guests and children are not written here. Their count stays on the device.
-- The app still counts on the device when this column is not applied yet.

alter table public.profiles
  add column if not exists verse_streak jsonb not null default '{}'::jsonb;

alter table public.profiles
  drop constraint if exists profiles_verse_streak_is_object;

alter table public.profiles
  add constraint profiles_verse_streak_is_object
  check (jsonb_typeof(verse_streak) = 'object');

comment on column public.profiles.verse_streak is
  'Daily Verse Challenge streak for this player. Chicago day, counts, and last grace day. No question, answer, name, or email.';
