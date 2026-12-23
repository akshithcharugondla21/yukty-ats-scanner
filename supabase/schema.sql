-- Optional Supabase SQL schema and Row-Level Security (RLS) rules for ClearMatch ATS.
-- The application works out of the box in no-account local/session mode without Supabase.
-- Run this schema only if you configure NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.

create extension if not exists "pgcrypto";

create table if not exists public.ats_scans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  session_token text,
  file_name text not null,
  file_type text not null check (file_type in ('pdf', 'docx')),
  target_role text,
  rubric_version text not null default 'v1.0.0',
  has_job_description boolean not null default false,
  overall_score numeric(5, 2) not null check (overall_score >= 0 and overall_score <= 100),
  score_label text not null,
  parsing_confidence numeric(5, 2) not null check (parsing_confidence >= 0 and parsing_confidence <= 100),
  report_json jsonb not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours')
);

create index if not exists idx_ats_scans_user_created
  on public.ats_scans (user_id, created_at desc);

create index if not exists idx_ats_scans_expires_at
  on public.ats_scans (expires_at);

alter table public.ats_scans enable row level security;

-- Authenticated users can read only their own scans
create policy "Users can view own scans"
  on public.ats_scans
  for select
  using (auth.uid() is not null and auth.uid() = user_id);

-- Authenticated users can insert only their own scans
create policy "Users can insert own scans"
  on public.ats_scans
  for insert
  with check (auth.uid() is not null and auth.uid() = user_id);

-- Authenticated users can delete only their own scans
create policy "Users can delete own scans"
  on public.ats_scans
  for delete
  using (auth.uid() is not null and auth.uid() = user_id);

-- Private storage bucket policy note:
-- Never expose resume files publicly. Use a private bucket named 'private-resumes'
-- with signed short-lived URLs and automatic deletion after SCAN_RETENTION_HOURS.
