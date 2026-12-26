drop policy if exists "Approved members and admins can read vote history"
  on public.voting_account_vote_history;

create policy "Members can read their own vote history"
  on public.voting_account_vote_history for select to authenticated
  using (
    member_id = (select auth.uid())
    and (
      (select public.is_admin())
      or exists (
        select 1
        from public.profiles
        where id = (select auth.uid())
          and is_approved
      )
    )
  );

create policy "Members can read their own account removals"
  on public.voting_account_removal_history for select to authenticated
  using (
    removed_by = (select auth.uid())
    and (
      (select public.is_admin())
      or exists (
        select 1
        from public.profiles
        where id = (select auth.uid())
          and is_approved
      )
    )
  );

drop view public.leaderboard_votes;

create view public.leaderboard_votes
with (security_invoker = false)
as
select
  profiles.id as member_id,
  profiles.x_username as member_name,
  history.platform,
  (
    date_trunc(
      'day',
      history.completed_at at time zone 'Asia/Manila'
    ) at time zone 'Asia/Manila'
  ) as completed_at,
  count(*)::bigint as vote_count
from public.voting_account_vote_history as history
join public.profiles on profiles.id = history.member_id
group by
  profiles.id,
  profiles.x_username,
  history.platform,
  date_trunc('day', history.completed_at at time zone 'Asia/Manila');

grant select on public.leaderboard_votes to authenticated;

create view public.admin_leaderboard_votes
with (security_invoker = false)
as
select
  profiles.id as member_id,
  profiles.x_username as member_name,
  history.account_id,
  history_email.email,
  history.platform,
  history.completed_at
from public.voting_account_vote_history as history
join public.profiles on profiles.id = history.member_id
left join public.voting_account_vote_history_emails as history_email
  on history_email.account_id = history.account_id
  and history_email.completed_at = history.completed_at
where (select public.is_admin());

grant select on public.admin_leaderboard_votes to authenticated;
