-- ALOS: Compute semantic (canonical-intent) agent agreement in get_model_accuracy_summary().
-- Treats LEARN/REMEDIATE, PRACTICE/REVISE, and CHALLENGE/ADVANCE as equivalent intents,
-- matching deterministic_validator (ai/orchestrator.py) and ai/metrics.py.
-- Read-only aggregation change: applies cleanly to all existing rows without overwriting raw logs.
-- Run this in Supabase SQL Editor or via `supabase db push`.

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
        count(*) filter (where me.knowledge_action is not null and me.pedagogical_action is not null)::bigint as agreement_checked,
        count(*) filter (
            where me.knowledge_action is not null
              and me.pedagogical_action is not null
              and (
                  case upper(btrim(me.knowledge_action))
                      when 'LEARN' then 'FOUNDATION'
                      when 'REMEDIATE' then 'FOUNDATION'
                      when 'PRACTICE' then 'REINFORCE'
                      when 'REVISE' then 'REINFORCE'
                      when 'CHALLENGE' then 'EXTEND'
                      when 'ADVANCE' then 'EXTEND'
                      else upper(btrim(me.knowledge_action))
                  end
              ) = (
                  case upper(btrim(me.pedagogical_action))
                      when 'LEARN' then 'FOUNDATION'
                      when 'REMEDIATE' then 'FOUNDATION'
                      when 'PRACTICE' then 'REINFORCE'
                      when 'REVISE' then 'REINFORCE'
                      when 'CHALLENGE' then 'EXTEND'
                      when 'ADVANCE' then 'EXTEND'
                      else upper(btrim(me.pedagogical_action))
                  end
              )
        )::bigint as agreements,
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
