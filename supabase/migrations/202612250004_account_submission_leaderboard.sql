create table public.voting_account_submission_history (
  account_id uuid primary key,
  member_id uuid not null references public.profiles (id) on delete cascade,
  platform public.account_platform not null,
  submitted_at timestamptz not null
);

create index voting_account_submission_history_member_time_idx
  on public.voting_account_submission_history (member_id, submitted_at desc);

alter table public.voting_account_submission_history enable row level security;

create policy "Approved members and admins can read account submission history"
  on public.voting_account_submission_history for select to authenticated
  using (
    (select public.is_admin())
    or exists (
      select 1
      from public.profiles
      where profiles.id = (select auth.uid())
        and profiles.is_approved
    )
  );

grant select on public.voting_account_submission_history to authenticated;

create or replace function public.record_voting_account_submission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.voting_account_submission_history (
    account_id,
    member_id,
    platform,
    submitted_at
  )
  values (
    new.id,
    new.submitted_by,
    new.platform,
    new.created_at
  )
  on conflict (account_id) do nothing;

  return new;
end;
$$;

revoke all on function public.record_voting_account_submission() from public;

create trigger voting_accounts_record_submission
  after insert on public.voting_accounts
  for each row execute function public.record_voting_account_submission();

insert into public.voting_account_submission_history (
  account_id,
  member_id,
  platform,
  submitted_at
)
select id, submitted_by, platform, created_at
from public.voting_accounts
on conflict (account_id) do nothing;

create or replace view public.leaderboard_submissions
with (security_invoker = true)
as
select
  profiles.id as member_id,
  profiles.x_username as member_name,
  submission_history.submitted_at
from public.voting_account_submission_history as submission_history
join public.profiles on profiles.id = submission_history.member_id;

grant select on public.leaderboard_submissions to authenticated;
