create view public.personal_voting_history
with (security_invoker = false)
as
select
  'vote-' || history.id::text as id,
  history.platform,
  history.completed_at as occurred_at,
  'voted'::text as status,
  history_email.email
from public.voting_account_vote_history as history
left join public.voting_account_vote_history_emails as history_email
  on history_email.account_id = history.account_id
  and history_email.completed_at = history.completed_at
where history.member_id = (select auth.uid())

union all

select
  'removal-' || removal.id::text as id,
  removal.platform,
  removal.removed_at as occurred_at,
  'removed'::text as status,
  removal.email
from public.voting_account_removal_history as removal
where removal.removed_by = (select auth.uid());

revoke all on public.personal_voting_history from public, anon;
grant select on public.personal_voting_history to authenticated;
