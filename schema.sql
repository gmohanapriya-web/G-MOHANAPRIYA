-- Academic Assessment Database Schema (Supabase / PostgreSQL)
-- Run this in your Supabase SQL Editor to enable central syncing across 130 student devices.

create table if not exists public.assessment_students (
  email text primary key,
  roll_number text not null,
  student_name text,
  access_status text not null default 'Allowed' check (access_status in ('Allowed', 'Blocked')),
  attempt_status text not null default 'Not Attempted' check (attempt_status in ('Not Attempted', 'Completed', 'Auto-Locked')),
  score integer,
  total_questions integer default 10,
  percentage numeric(5, 2),
  attempted_count integer,
  unanswered_count integer,
  time_taken_seconds integer,
  violation_reason text,
  submitted_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.assessment_students enable row level security;

-- Allow anon key read/write for the client-side assessment portal & admin manager.
-- For stricter security in production, move admin mutations behind Supabase Edge Functions.
drop policy if exists "Allow public read assessment_students" on public.assessment_students;
create policy "Allow public read assessment_students"
  on public.assessment_students for select
  using (true);

drop policy if exists "Allow public insert assessment_students" on public.assessment_students;
create policy "Allow public insert assessment_students"
  on public.assessment_students for insert
  with check (true);

drop policy if exists "Allow public update assessment_students" on public.assessment_students;
create policy "Allow public update assessment_students"
  on public.assessment_students for update
  using (true)
  with check (true);

drop policy if exists "Allow public delete assessment_students" on public.assessment_students;
create policy "Allow public delete assessment_students"
  on public.assessment_students for delete
  using (true);
