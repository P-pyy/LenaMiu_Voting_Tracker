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

create or replace function public.refresh_daily_line_votes()
returns void
language plpgsql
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

  update public.voting_accounts
  set vote_completed = false,
      completed_by = null,
      completed_at = null,
      updated_at = now()
  where platform = 'line'
    and review_status = 'active'
    and vote_completed
    and completed_at is not null
    and ((completed_at at time zone 'Asia/Manila') - interval '1 hour')::date
      < ((now() at time zone 'Asia/Manila') - interval '1 hour')::date;
end;
$$;

revoke all on function public.refresh_daily_line_votes() from public;
grant execute on function public.refresh_daily_line_votes() to authenticated;
