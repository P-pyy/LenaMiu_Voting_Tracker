create table public.voting_account_vote_history_emails (
  account_id uuid not null,
  completed_at timestamptz not null,
  email text not null,
  primary key (account_id, completed_at),
  foreign key (account_id, completed_at)
    references public.voting_account_vote_history (account_id, completed_at)
    on delete cascade
);

alter table public.voting_account_vote_history_emails enable row level security;

create policy "Admins can read vote history email addresses"
  on public.voting_account_vote_history_emails for select to authenticated
  using ((select public.is_admin()));

revoke all on table public.voting_account_vote_history_emails
  from public, anon, authenticated;
grant select on public.voting_account_vote_history_emails to authenticated;

insert into public.voting_account_vote_history_emails (
  account_id,
  completed_at,
  email
)
select history.account_id, history.completed_at, accounts.email
from public.voting_account_vote_history as history
join public.voting_accounts as accounts
  on accounts.id = history.account_id
on conflict (account_id, completed_at) do nothing;

create or replace function public.record_voting_account_vote()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not old.vote_completed and new.vote_completed then
    insert into public.voting_account_vote_history (
      account_id,
      member_id,
      platform,
      completed_at
    )
    values (
      new.id,
      new.completed_by,
      new.platform,
      new.completed_at
    )
    on conflict (account_id, completed_at) do nothing;

    insert into public.voting_account_vote_history_emails (
      account_id,
      completed_at,
      email
    )
    values (
      new.id,
      new.completed_at,
      new.email
    )
    on conflict (account_id, completed_at) do update
      set email = excluded.email;
  end if;

  return new;
end;
$$;

revoke all on function public.record_voting_account_vote() from public;

create or replace view public.leaderboard_votes
with (security_invoker = true)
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
  and history_email.completed_at = history.completed_at;

grant select on public.leaderboard_votes to authenticated;
