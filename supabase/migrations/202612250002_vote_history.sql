create table public.voting_account_vote_history (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null,
  member_id uuid not null references public.profiles (id) on delete cascade,
  platform public.account_platform not null,
  completed_at timestamptz not null,
  unique (account_id, completed_at)
);

insert into public.voting_account_vote_history (
  account_id,
  member_id,
  platform,
  completed_at
)
select
  id,
  completed_by,
  platform,
  completed_at
from public.voting_accounts
where vote_completed
  and completed_by is not null
  and completed_at is not null
on conflict (account_id, completed_at) do nothing;

alter table public.voting_account_vote_history enable row level security;

create policy "Approved members and admins can read vote history"
  on public.voting_account_vote_history for select to authenticated
  using (
    (select public.is_admin())
    or exists (
      select 1
      from public.profiles
      where id = (select auth.uid())
        and is_approved
    )
  );

grant select on public.voting_account_vote_history to authenticated;

create function public.record_voting_account_vote()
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
  end if;

  return new;
end;
$$;

revoke all on function public.record_voting_account_vote() from public;

create trigger voting_accounts_record_vote
after update of vote_completed on public.voting_accounts
for each row execute function public.record_voting_account_vote();

create or replace view public.leaderboard_votes
with (security_invoker = true)
as
select
  profiles.id as member_id,
  profiles.x_username as member_name,
  history.account_id,
  null::text as email,
  history.platform,
  history.completed_at
from public.voting_account_vote_history as history
join public.profiles on profiles.id = history.member_id;

create or replace function public.mark_vote_completed(p_account_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_account public.voting_accounts%rowtype;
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

  select *
  into v_account
  from public.voting_accounts
  where id = p_account_id
    and review_status = 'active'
  for update;

  if not found then
    raise exception 'Account is unavailable or its vote is already complete';
  end if;

  if v_account.platform = 'tbo' then
    if v_account.vote_completed then
      raise exception 'Account is unavailable or its vote is already complete';
    end if;

    update public.voting_accounts
    set vote_completed = true,
        completed_by = auth.uid(),
        completed_at = now(),
        updated_at = now()
    where id = p_account_id;

    update public.voting_account_totals
    set tbo_votes_completed = tbo_votes_completed + 1
    where singleton;

    if not found then
      raise exception 'Voting account totals are unavailable';
    end if;

    delete from public.voting_accounts
    where id = p_account_id;

    return;
  end if;

  if v_account.vote_completed
    and v_account.completed_at is not null
    and (v_account.completed_at at time zone 'Asia/Manila')::date
      = (now() at time zone 'Asia/Manila')::date then
    raise exception 'Account is unavailable or its vote is already complete';
  end if;

  update public.voting_accounts
  set vote_completed = true,
      completed_by = auth.uid(),
      completed_at = now(),
      updated_at = now()
  where id = p_account_id;
end;
$$;

revoke all on function public.mark_vote_completed(uuid) from public;
grant execute on function public.mark_vote_completed(uuid) to authenticated;
