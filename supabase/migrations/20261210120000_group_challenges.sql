-- Shareable friend and group challenges.
-- Apply later with the Supabase CLI. Do not run this from the app,
-- and do not apply this migration to the live project from this change.
--
-- group_challenges stores the ordered question ids for one shared link.
-- group_challenge_entries stores one score per signed-in player who is
-- 13 or older and already has a permanent username.
-- No email, birth date, or verse text is stored. Guests and children
-- are not written here. The browser is not granted table access.
-- The server regrades the round, then writes with the service role.
-- Until this migration is applied, the app keeps the round on the device
-- and says the shared list is not ready yet.

create or replace function public.group_challenge_ids_ok(ids text[], expected integer)
returns boolean
language plpgsql
immutable
set search_path = public
as $$
declare
  item text;
  seen text[] := '{}';
begin
  if expected is null or expected < 1 or expected > 10 then
    return false;
  end if;
  if ids is null or cardinality(ids) <> expected then
    return false;
  end if;
  foreach item in array ids loop
    if item is null or char_length(item) < 1 or char_length(item) > 80 then
      return false;
    end if;
    if item !~ '^[A-Za-z0-9_-]+$' then
      return false;
    end if;
    if item = any (seen) then
      return false;
    end if;
    seen := seen || item;
  end loop;
  return true;
end;
$$;

revoke all on function public.group_challenge_ids_ok(text[], integer) from public, anon, authenticated;
grant execute on function public.group_challenge_ids_ok(text[], integer) to service_role;

create table public.group_challenges (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  source_type text not null,
  source_label text not null,
  source_key text,
  question_count integer not null,
  question_ids text[] not null,
  created_at timestamptz not null default now(),
  constraint group_challenges_code_unique unique (code),
  constraint group_challenges_code_shape check (code ~ '^[a-z0-9]{8}$'),
  constraint group_challenges_source_type check (source_type in ('mixed', 'book', 'topic', 'badge')),
  constraint group_challenges_label_plain check (
    char_length(btrim(source_label)) between 1 and 120
    and position('@' in source_label) = 0
  ),
  constraint group_challenges_source_key_shape check (
    source_key is null
    or (
      char_length(btrim(source_key)) between 1 and 80
      and position('@' in source_key) = 0
      and source_key !~ '[[:cntrl:]]'
    )
  ),
  constraint group_challenges_mixed_key check (
    (source_type = 'mixed' and source_key is null)
    or (source_type in ('book', 'topic', 'badge') and source_key is not null)
  ),
  constraint group_challenges_question_count check (question_count between 1 and 10),
  constraint group_challenges_ids_ok check (public.group_challenge_ids_ok(question_ids, question_count))
);

create table public.group_challenge_entries (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.group_challenges (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  correct_first_try integer not null,
  question_count integer not null,
  elapsed_ms integer not null,
  created_at timestamptz not null default now(),
  constraint group_challenge_entries_one_player unique (challenge_id, user_id),
  constraint group_challenge_entries_correct check (
    correct_first_try >= 0
    and correct_first_try <= question_count
  ),
  constraint group_challenge_entries_count check (question_count between 1 and 10),
  constraint group_challenge_entries_elapsed check (elapsed_ms >= 0 and elapsed_ms <= 86400000)
);

create index group_challenge_entries_user_idx
  on public.group_challenge_entries (user_id);

create index group_challenge_entries_board_idx
  on public.group_challenge_entries (challenge_id, correct_first_try desc, elapsed_ms asc, created_at asc);

comment on table public.group_challenges is
  'Shared question lists. Ordered question ids and a short label. No name, email, or birth date.';

comment on table public.group_challenge_entries is
  'One score per signed-in player age 13 or older with a permanent username. No email. Guests and children are not stored.';

alter table public.group_challenges enable row level security;
alter table public.group_challenges force row level security;
alter table public.group_challenge_entries enable row level security;
alter table public.group_challenge_entries force row level security;

-- No policy on group_challenges. With row level security forced, anon and
-- authenticated cannot read or write a row. The server uses the service role
-- after it checks the question list.

create policy group_challenge_entries_select_own
  on public.group_challenge_entries
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy group_challenge_entries_insert_own
  on public.group_challenge_entries
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and correct_first_try >= 0
    and correct_first_try <= question_count
    and question_count between 1 and 10
    and elapsed_ms >= 0
    and elapsed_ms <= 86400000
    and exists (
      select 1
      from public.profiles as profile
      where profile.user_id = (select auth.uid())
        and profile.username is not null
        and public.username_is_allowed(profile.username)
        and profile.age_group in ('teen', 'adult', 'older')
    )
  );

revoke all on table public.group_challenges from public, anon, authenticated;
revoke all on table public.group_challenge_entries from public, anon, authenticated;

grant select, insert on table public.group_challenges to service_role;
grant select, insert on table public.group_challenge_entries to service_role;
