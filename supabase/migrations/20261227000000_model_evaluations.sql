-- ALOS: Historical, session-independent model evaluation & accuracy telemetry.
-- Run this in Supabase SQL Editor or via `supabase db push`.
-- Note: Intentionally omits subject_id, session_id, and session_token_hash
-- so global aggregations remain privacy-safe and decoupled from browser tabs.

-- 1. Historical evaluation records (live API runs + offline benchmark runs)
create table if not exists public.model_evaluations (
    id bigint generated always as identity primary key,
    created_at timestamptz not null default now(),
    source text not null check (source in ('live', 'benchmark')),
    run_id text,
    requested_model text not null,
    actual_model text not null,
    used_fallback boolean not null default false,
    used_heuristic boolean not null default false,
    mastery double precision not null check (mastery >= 0.0 and mastery <= 1.0),
    uncertainty double precision not null check (uncertainty >= 0.0 and uncertainty <= 1.0),
    confidence_threshold double precision not null check (confidence_threshold >= 0.0 and confidence_threshold <= 1.0),
    knowledge_action text,
    knowledge_confidence double precision check (
        knowledge_confidence is null or (knowledge_confidence >= 0.0 and knowledge_confidence <= 1.0)
    ),
    pedagogical_action text,
    pedagogical_confidence double precision check (
        pedagogical_confidence is null or (pedagogical_confidence >= 0.0 and pedagogical_confidence <= 1.0)
    ),
    final_action text not null,
    validation_status text not null,
    rule_consistent boolean,
    agents_agreed boolean,
    validation_passed boolean not null,
    latency_ms double precision check (latency_ms is null or latency_ms >= 0.0)
);

create index if not exists idx_model_evaluations_model_source
    on public.model_evaluations (requested_model, source, created_at desc);

create index if not exists idx_model_evaluations_source_created
    on public.model_evaluations (source, created_at desc);

create index if not exists idx_model_evaluations_run_id
    on public.model_evaluations (run_id)
    where run_id is not null;

-- 2. Lock table down strictly to backend service_role
alter table public.model_evaluations enable row level security;

revoke all on table public.model_evaluations from public, anon, authenticated;
grant select, insert, update, delete on table public.model_evaluations to service_role;
grant usage, select on sequence public.model_evaluations_id_seq to service_role;

-- 3. Server-side historical aggregation (bypasses Data API 1,000-row cap)
--    p_source: null / 'all' -> all runs; 'benchmark' -> offline runs; 'live' -> live API runs
create or replace function public.get_model_accuracy_summary(p_source text default null)
returns table (
    requested_model text,
    total_runs bigint,
    rule_checked bigint,
    rule_correct bigint,
    primary_hits bigint,
    validation_passed_count bigint,
    avg_confidence double precision,
    agreement_checked bigint,
    agreements bigint,
    fallback_runs bigint,
    heuristic_runs bigint,
    avg_latency_ms double precision
)
language sql
security invoker
set search_path = ''
as $$
    select
        me.requested_model,
        count(*)::bigint as total_runs,
        count(*) filter (where me.rule_consistent is not null)::bigint as rule_checked,
        count(*) filter (where me.rule_consistent is true)::bigint as rule_correct,
        count(*) filter (where me.actual_model = me.requested_model and not me.used_fallback)::bigint as primary_hits,
        count(*) filter (where me.validation_passed is true)::bigint as validation_passed_count,
        avg(me.pedagogical_confidence)::double precision as avg_confidence,
        count(*) filter (where me.agents_agreed is not null)::bigint as agreement_checked,
        count(*) filter (where me.agents_agreed is true)::bigint as agreements,
        count(*) filter (where me.used_fallback is true)::bigint as fallback_runs,
        count(*) filter (where me.used_heuristic is true)::bigint as heuristic_runs,
        avg(me.latency_ms)::double precision as avg_latency_ms
    from public.model_evaluations me
    where p_source is null or p_source = 'all' or me.source = p_source
    group by me.requested_model
    order by me.requested_model;
$$;

revoke execute on function public.get_model_accuracy_summary(text) from public, anon, authenticated;
grant execute on function public.get_model_accuracy_summary(text) to service_role;
