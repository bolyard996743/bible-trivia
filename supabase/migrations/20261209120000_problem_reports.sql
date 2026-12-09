-- In-app problem reports.
-- Apply later with the Supabase CLI. Do not run this from the app.
--
-- problem_reports stores a short note from Settings or a legal page.
-- No name, email, or account id is required, so a child can send a note
-- without an account. The app writes rows with the service role only.
-- Row level security is on, and anon and authenticated have no access.
-- Until this migration is applied, POST /api/report-problem answers that
-- the note could not be saved, and the form shows that message.

create table if not exists public.problem_reports (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  topic text not null default 'problem',
  message text not null,
  page text,
  constraint problem_reports_topic check (topic in ('problem', 'contact')),
  constraint problem_reports_message_len check (char_length(message) between 1 and 2000),
  constraint problem_reports_page_len check (page is null or char_length(page) between 1 and 200)
);

alter table public.problem_reports enable row level security;
alter table public.problem_reports force row level security;

revoke all on table public.problem_reports from public, anon, authenticated;
grant insert on table public.problem_reports to service_role;
grant usage, select on sequence public.problem_reports_id_seq to service_role;

comment on table public.problem_reports is
  'In-app notes. No personal information is required. Written by the service role only.';
