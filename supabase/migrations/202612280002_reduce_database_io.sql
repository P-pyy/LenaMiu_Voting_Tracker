drop policy if exists "Members can update their own last seen time"
  on public.profiles;

revoke update (last_seen_at) on public.profiles from authenticated;

create index if not exists voting_account_vote_history_platform_completed_at_idx
  on public.voting_account_vote_history (platform, completed_at);

create index if not exists voting_account_submission_history_platform_submitted_at_idx
  on public.voting_account_submission_history (platform, submitted_at);

create index if not exists voting_accounts_line_vote_reset_idx
  on public.voting_accounts (completed_at)
  where platform = 'line'
    and review_status = 'active'
    and vote_completed
    and completed_at is not null;

create or replace function public.refresh_daily_line_votes()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_used_day_start timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and (role = 'admin' or is_approved)
  ) then
    raise exception 'Member approval is required';
  end if;

  v_used_day_start :=
    (
      date_trunc(
        'day',
        (now() at time zone 'Asia/Manila') - interval '1 hour'
      ) + interval '1 hour'
    ) at time zone 'Asia/Manila';

  update public.voting_accounts
  set vote_completed = false,
      completed_by = null,
      completed_at = null,
      updated_at = now()
  where platform = 'line'
    and review_status = 'active'
    and vote_completed
    and completed_at < v_used_day_start;
end;
$$;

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
    submission_counts.tbo_added_today,
    vote_counts.tbo_used_today,
    submission_counts.line_added_today,
    vote_counts.line_used_today
  from (
    select
      count(*) filter (where platform = 'tbo') as tbo_added_today,
      count(*) filter (where platform = 'line') as line_added_today
    from public.voting_account_submission_history
    where platform in ('tbo', 'line')
      and submitted_at >= v_calendar_day_start
      and submitted_at < v_calendar_day_end
  ) as submission_counts
  cross join (
    select
      count(*) filter (where platform = 'tbo') as tbo_used_today,
      count(*) filter (where platform = 'line') as line_used_today
    from public.voting_account_vote_history
    where platform in ('tbo', 'line')
      and completed_at >= v_used_day_start
      and completed_at < v_used_day_end
  ) as vote_counts;
end;
$$;

revoke all on function public.refresh_daily_line_votes() from public, anon;
grant execute on function public.refresh_daily_line_votes() to authenticated;

revoke all on function public.get_daily_voting_account_activity() from public, anon;
grant execute on function public.get_daily_voting_account_activity() to authenticated;

notify pgrst, 'reload schema';
