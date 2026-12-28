create or replace function public.get_all_time_leaderboard_vote_totals()
returns table (tbo bigint, line bigint)
language plpgsql
stable
security invoker
set search_path = public, pg_temp
as $$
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

  return query
  select
    totals.tbo_votes_completed + baselines.tbo_votes,
    live_votes.line_votes + baselines.line_votes
  from public.voting_account_totals as totals
  cross join lateral (
    select coalesce(
      sum(vote_count) filter (where platform = 'line'),
      0
    )::bigint as line_votes
    from public.leaderboard_votes
  ) as live_votes
  cross join lateral (
    select
      coalesce(sum(tbo_votes), 0)::bigint as tbo_votes,
      coalesce(sum(line_votes), 0)::bigint as line_votes
    from public.leaderboard_vote_baselines
  ) as baselines
  where totals.singleton;
end;
$$;

revoke all on function public.get_all_time_leaderboard_vote_totals() from public;
grant execute on function public.get_all_time_leaderboard_vote_totals() to authenticated;
