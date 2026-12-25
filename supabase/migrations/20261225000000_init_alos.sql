-- ALOS: Supabase schema replacing DuckDB + HuggingFace runtime cache
-- Run this in Supabase SQL Editor or via `supabase db push`.

-- 1. Pre-aggregated EDNet learner mastery states
create table if not exists public.learner_states (
    subject_id text primary key,
    total_questions integer not null default 0 check (total_questions >= 0),
    correct_answers integer not null default 0 check (correct_answers >= 0),
    mastery_score double precision not null default 0.0 check (mastery_score >= 0.0 and mastery_score <= 1.0),
    last_question_id text not null default 'unknown',
    updated_at timestamptz not null default now()
);

create index if not exists idx_learner_states_mastery
    on public.learner_states (mastery_score);

-- 2. Persistent orchestration session logs
create table if not exists public.session_logs (
    id bigint generated always as identity primary key,
    created_at timestamptz not null default now(),
    time text not null,
    tag text not null,
    type text not null,
    text text not null,
    session_id text not null,
    session_token_hash text
);

create index if not exists idx_session_logs_created_at
    on public.session_logs (created_at desc);

create index if not exists idx_session_logs_session_id
    on public.session_logs (session_id);

create index if not exists idx_session_logs_token_hash
    on public.session_logs (session_token_hash);

-- 3. Row Level Security & explicit table privileges: lock tables down to backend service_role only
alter table public.learner_states enable row level security;
alter table public.session_logs enable row level security;

revoke all on table public.learner_states from public, anon, authenticated;
grant select, insert, update, delete on table public.learner_states to service_role;

revoke all on table public.session_logs from public, anon, authenticated;
grant select, insert, update, delete on table public.session_logs to service_role;
grant usage, select on sequence public.session_logs_id_seq to service_role;

-- 4. Fast random learner lookup (bypasses Data API 1,000-row cap)
create or replace function public.get_random_learner_id()
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
    total_count bigint;
    picked_id text;
begin
    select count(*) into total_count from public.learner_states;
    if total_count = 0 then
        return null;
    end if;

    select ls.subject_id
    into picked_id
    from public.learner_states ls
    offset floor(random() * total_count)::bigint
    limit 1;

    return picked_id;
end;
$$;

-- 5. Server-side analytics aggregation (bypasses Data API 1,000-row cap)
create or replace function public.get_analytics_summary()
returns table (
    total_students bigint,
    avg_mastery double precision,
    avg_questions double precision,
    total_questions bigint,
    advanced_count bigint,
    intermediate_count bigint,
    beginner_count bigint
)
language sql
security invoker
set search_path = ''
as $$
    select
        count(*)::bigint as total_students,
        coalesce(avg(ls.mastery_score), 0.0)::double precision as avg_mastery,
        coalesce(avg(ls.total_questions), 0.0)::double precision as avg_questions,
        coalesce(sum(ls.total_questions), 0)::bigint as total_questions,
        count(*) filter (where ls.mastery_score >= 0.8)::bigint as advanced_count,
        count(*) filter (where ls.mastery_score >= 0.5 and ls.mastery_score < 0.8)::bigint as intermediate_count,
        count(*) filter (where ls.mastery_score < 0.5)::bigint as beginner_count
    from public.learner_states ls;
$$;

-- 6. Restrict RPC execution to service_role (backend only)
revoke execute on function public.get_random_learner_id() from public, anon, authenticated;
grant execute on function public.get_random_learner_id() to service_role;

revoke execute on function public.get_analytics_summary() from public, anon, authenticated;
grant execute on function public.get_analytics_summary() to service_role;
