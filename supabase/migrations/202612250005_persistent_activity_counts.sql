alter table public.voting_account_totals
  add column tbo_accounts_submitted bigint not null default 0
    check (tbo_accounts_submitted >= 0),
  add column line_accounts_submitted bigint not null default 0
    check (line_accounts_submitted >= 0);

update public.voting_account_totals as totals
set line_accounts_submitted = submission_counts.line_count,
    tbo_accounts_submitted = greatest(
      totals.total_accounts - submission_counts.line_count,
      0
    )
from (
  select count(*) filter (where platform = 'line') as line_count
  from public.voting_account_submission_history
) as submission_counts;

create or replace function public.track_voting_account_insert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.voting_account_totals as totals (
    singleton,
    total_accounts,
    tbo_accounts_submitted,
    line_accounts_submitted
  )
  values (
    true,
    1,
    case when new.platform = 'tbo' then 1 else 0 end,
    case when new.platform = 'line' then 1 else 0 end
  )
  on conflict (singleton) do update
    set total_accounts = totals.total_accounts + 1,
        tbo_accounts_submitted = totals.tbo_accounts_submitted
          + case when new.platform = 'tbo' then 1 else 0 end,
        line_accounts_submitted = totals.line_accounts_submitted
          + case when new.platform = 'line' then 1 else 0 end;

  return new;
end;
$$;

create or replace view public.leaderboard_submissions
with (security_invoker = true)
as
select
  profiles.id as member_id,
  profiles.x_username as member_name,
  submission_history.submitted_at,
  submission_history.platform,
  submission_history.account_id
from public.voting_account_submission_history as submission_history
join public.profiles on profiles.id = submission_history.member_id;

grant select on public.leaderboard_submissions to authenticated;
