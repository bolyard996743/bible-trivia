-- Hide test accounts from public boards.
-- Apply later with the Supabase CLI. Do not run this from the app,
-- and do not apply this migration to the live project from this change.
--
-- hide_from_leaderboard defaults to false. A hidden player still plays,
-- and their challenge entry is still stored. Public lists omit them,
-- including the list they themselves see.
--
-- authenticated has table-level update and insert today. A column-level
-- revoke does not remove a table-level grant, so this migration revokes
-- the table privileges and grants the columns the app already writes.
-- Points stay off that update list: award_question_points writes them
-- as security definer. user_id stays on it because profile saves upsert
-- the primary key in the same statement. Row policies are unchanged.
--
-- service_role may set the flag. It has no table select on profiles, and
-- an update's where clause needs select on the column it names, so this
-- grants select on user_id only. Birth date and the other columns stay
-- unreadable by service_role.

alter table public.profiles
  add column hide_from_leaderboard boolean not null default false;

comment on column public.profiles.hide_from_leaderboard is
  'When true, public boards omit this player. Only service_role or a migration sets it.';

revoke update on table public.profiles from authenticated;

grant update (
  user_id,
  age_group,
  mascot,
  sound_on,
  placement_complete,
  placement_cycle,
  placement_tier,
  placement_earned,
  placement_possible,
  placement_stage,
  cycle,
  tier,
  streak,
  best_streak,
  season_mastered_count,
  last_visited_on,
  username,
  birth_date,
  badge_retries,
  verse_streak,
  comment_birth_year,
  comment_birth_month
) on table public.profiles to authenticated;

revoke insert on table public.profiles from authenticated;

grant insert (
  user_id,
  age_group,
  mascot,
  sound_on,
  placement_complete,
  placement_cycle,
  placement_tier,
  placement_earned,
  placement_possible,
  placement_stage,
  cycle,
  tier,
  streak,
  best_streak,
  season_mastered_count,
  last_visited_on,
  username,
  points,
  birth_date,
  badge_retries,
  verse_streak
) on table public.profiles to authenticated;

revoke insert (hide_from_leaderboard) on table public.profiles from authenticated;
revoke update (hide_from_leaderboard) on table public.profiles from authenticated;

grant select (user_id) on table public.profiles to service_role;
grant update (hide_from_leaderboard) on table public.profiles to service_role;

update public.profiles
set hide_from_leaderboard = true
where username in ('Player2', 'Player1Test', 'Player2Test');

create or replace function public.leaderboard_ranked()
returns table(username text, points integer, rank bigint)
language sql
stable
security definer
set search_path = public
as $$
  select p.username, p.points,
         row_number() over (order by p.points desc, p.username asc) as rank
  from public.profiles p
  where p.username is not null
    and p.age_group in ('teen', 'adult', 'older')
    and p.hide_from_leaderboard = false;
$$;

revoke all on function public.leaderboard_ranked() from public;

create or replace function public.leaderboard_weekly_top()
returns table(username text, points integer, rank bigint)
language sql
stable
security definer
set search_path = public
as $$
  with totals as (
    select p.username,
           sum(a.points)::integer as points
    from public.question_awards a
    join public.profiles p on p.user_id = a.user_id
    where a.awarded_at is not null
      and public.leaderboard_week_start(a.awarded_at) = public.leaderboard_week_start(pg_catalog.now())
      and p.username is not null
      and p.age_group in ('teen', 'adult', 'older')
      and p.hide_from_leaderboard = false
    group by p.username
  ),
  ranked as (
    select t.username,
           t.points,
           row_number() over (order by t.points desc, t.username asc) as rank
    from totals t
  )
  select r.username, r.points, r.rank
  from ranked r
  where r.rank <= 15
  order by r.rank;
$$;

revoke all on function public.leaderboard_weekly_top() from public;
grant execute on function public.leaderboard_weekly_top() to anon, authenticated;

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
    and profile.age_group in ('teen', 'adult', 'older')
    and profile.hide_from_leaderboard = false;
$$;

revoke all on function public.group_challenge_board(uuid) from public, anon, authenticated;
grant execute on function public.group_challenge_board(uuid) to service_role;

comment on function public.group_challenge_board(uuid) is
  'Usernames and scores for one challenge. No user id, email, or birth date. Profiles without an allowed 13+ username, and profiles hidden from public boards, are omitted here.';
