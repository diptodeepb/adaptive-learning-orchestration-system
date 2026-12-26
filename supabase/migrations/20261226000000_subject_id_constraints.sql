-- ALOS: Expose max(char_length(subject_id)) for dynamic Student ID input validation.
-- Run this in Supabase SQL Editor or via `supabase db push`.

create or replace function public.get_subject_id_max_length()
returns integer
language sql
security invoker
set search_path = ''
as $$
    select coalesce(max(char_length(ls.subject_id)), 12)::integer
    from public.learner_states ls;
$$;

revoke execute on function public.get_subject_id_max_length() from public, anon, authenticated;
grant execute on function public.get_subject_id_max_length() to service_role;
