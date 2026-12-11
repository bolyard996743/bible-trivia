-- Public scoreboard for one group challenge.
-- The service role can read group_challenge_entries, but it is not granted
-- SELECT on public.profiles. Joining profiles from that role drops every name.
-- This function reads profiles as its owner and returns only the public fields.
-- Profile columns for the board are chosen only in the query below.
-- A later hide_from_leaderboard flag belongs in that WHERE clause.
-- Apply later with the Supabase CLI. Do not run this against live Supabase from the app.

create or replace function public.group_challenge_board(challenge uuid)
returns table (
  username text,
  correct_first_try integer,
  question_count integer,
  elapsed_ms integer,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  -- Profile fields for the public board are read only in this query.
  -- hide_from_leaderboard, when it exists, filters in this WHERE clause.
  select profile.username,
         entry.correct_first_try,
         entry.question_count,
         entry.elapsed_ms,
         entry.created_at
  from public.group_challenge_entries as entry
  inner join public.profiles as profile
    on profile.user_id = entry.user_id
  where entry.challenge_id = challenge
    and profile.username is not null
    and public.username_is_allowed(profile.username)
    and profile.age_group in ('teen', 'adult', 'older');
$$;

revoke all on function public.group_challenge_board(uuid) from public, anon, authenticated;
grant execute on function public.group_challenge_board(uuid) to service_role;

comment on function public.group_challenge_board(uuid) is
  'Usernames and scores for one challenge. No user id, email, or birth date. Profiles without an allowed 13+ username are omitted here.';
