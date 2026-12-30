create index if not exists voting_accounts_available_platform_created_at_idx
  on public.voting_accounts (platform, created_at desc)
  where review_status = 'active' and not vote_completed;

create function public.enforce_voting_account_creation_time()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
  elsif new.created_at is distinct from old.created_at then
    raise exception 'Voting account creation time cannot be changed';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_voting_account_creation_time() from public;

create trigger voting_accounts_enforce_creation_time
  before insert or update of created_at on public.voting_accounts
  for each row execute function public.enforce_voting_account_creation_time();

drop policy if exists "Members can read active accounts and admins can read all"
  on public.voting_accounts;

create policy "Members can read available accounts and admins can read review rows"
  on public.voting_accounts for select to authenticated
  using (
    (
      review_status = 'active'
      and created_at <= now() - interval '5 minutes'
      and (
        (select public.is_admin())
        or exists (
          select 1
          from public.profiles
          where id = (select auth.uid())
            and is_approved
        )
      )
    )
    or (
      (select public.is_admin())
      and review_status <> 'active'
    )
  );

create or replace function public.get_next_voting_account_availability()
returns timestamptz
language plpgsql
stable
security definer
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

  return (
    select min(created_at + interval '5 minutes')
    from public.voting_accounts
    where review_status = 'active'
      and not vote_completed
      and created_at > now() - interval '5 minutes'
  );
end;
$$;

revoke all on function public.get_next_voting_account_availability() from public;
grant execute on function public.get_next_voting_account_availability() to authenticated;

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

  perform public.refresh_daily_line_votes();

  select *
  into v_account
  from public.voting_accounts
  where id = p_account_id
    and review_status = 'active'
    and created_at <= now() - interval '5 minutes'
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
    and ((v_account.completed_at at time zone 'Asia/Manila') - interval '1 hour')::date
      = ((now() at time zone 'Asia/Manila') - interval '1 hour')::date then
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

create or replace function public.remove_voting_account(
  p_account_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_account public.voting_accounts%rowtype;
  v_username text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select x_username
  into v_username
  from public.profiles
  where id = auth.uid()
    and (role = 'admin' or is_approved);

  if not found then
    raise exception 'Member approval is required';
  end if;

  select *
  into v_account
  from public.voting_accounts
  where id = p_account_id
    and review_status = 'active'
    and not vote_completed
    and created_at <= now() - interval '5 minutes'
  for update;

  if not found then
    raise exception 'Account is unavailable or its vote is already complete';
  end if;

  if p_reason is null
    or (v_account.platform = 'tbo' and p_reason not in ('wrong_password', 'already_voted'))
    or (
      v_account.platform = 'line'
      and p_reason not in (
        'wrong_password',
        'error_account',
        'verification_code_required'
      )
    ) then
    raise exception 'Removal reason is not valid for this account platform';
  end if;

  insert into public.voting_account_removal_history (
    account_id,
    email,
    platform,
    removed_by,
    removed_by_username,
    reason
  )
  values (
    v_account.id,
    v_account.email,
    v_account.platform,
    auth.uid(),
    v_username,
    p_reason
  );

  delete from public.voting_accounts
  where id = v_account.id;
end;
$$;

revoke all on function public.remove_voting_account(uuid, text) from public;
grant execute on function public.remove_voting_account(uuid, text) to authenticated;

notify pgrst, 'reload schema';
