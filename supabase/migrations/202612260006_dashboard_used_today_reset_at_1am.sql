create or replace function public.get_daily_voting_account_activity()
returns table (
  tbo_added_today bigint,
  tbo_used_today bigint,
  line_added_today bigint,
  line_used_today bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_calendar_day_start timestamptz;
  v_calendar_day_end timestamptz;
  v_used_day_start timestamptz;
  v_used_day_end timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not (
    (select public.is_admin())
    or exists (
      select 1
      from public.profiles
      where id = (select auth.uid())
        and is_approved
    )
  ) then
    raise exception 'Member approval is required';
  end if;

  v_calendar_day_start :=
    date_trunc('day', now() at time zone 'Asia/Manila')
    at time zone 'Asia/Manila';
  v_calendar_day_end := v_calendar_day_start + interval '1 day';

  v_used_day_start :=
    (
      date_trunc(
        'day',
        (now() at time zone 'Asia/Manila') - interval '1 hour'
      ) + interval '1 hour'
    ) at time zone 'Asia/Manila';
  v_used_day_end := v_used_day_start + interval '1 day';

  return query
  select
    (
      select count(*)
      from public.voting_account_submission_history
      where platform = 'tbo'
        and submitted_at >= v_calendar_day_start
        and submitted_at < v_calendar_day_end
    ),
    (
      select count(*)
      from public.voting_account_vote_history
      where platform = 'tbo'
        and completed_at >= v_used_day_start
        and completed_at < v_used_day_end
    ),
    (
      select count(*)
      from public.voting_account_submission_history
      where platform = 'line'
        and submitted_at >= v_calendar_day_start
        and submitted_at < v_calendar_day_end
    ),
    (
      select count(*)
      from public.voting_account_vote_history
      where platform = 'line'
        and completed_at >= v_used_day_start
        and completed_at < v_used_day_end
    );
end;
$$;

revoke all on function public.get_daily_voting_account_activity() from public, anon;
grant execute on function public.get_daily_voting_account_activity() to authenticated;

notify pgrst, 'reload schema';
