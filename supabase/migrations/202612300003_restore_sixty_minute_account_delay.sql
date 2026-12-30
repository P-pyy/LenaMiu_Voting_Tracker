drop policy if exists "Members can read available accounts and admins can read review rows"
  on public.voting_accounts;

create policy "Members can read available accounts and admins can read review rows"
  on public.voting_accounts for select to authenticated
  using (
    (
      review_status = 'active'
      and created_at <= now() - interval '60 minutes'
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
    select min(created_at + interval '60 minutes')
    from public.voting_accounts
    where review_status = 'active'
      and not vote_completed
      and created_at > now() - interval '60 minutes'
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
    and created_at <= now() - interval '60 minutes'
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
    and created_at <= now() - interval '60 minutes'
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

drop function if exists public.list_voting_account_submission_batches();

create function public.list_voting_account_submission_batches()
returns table (
  submission_batch_id uuid,
  submitter_name text,
  platform public.account_platform,
  created_at timestamptz,
  total_accounts bigint,
  pending_accounts bigint,
  approved_accounts bigint,
  rejected_accounts bigint,
  approved_by_admins text[],
  rejected_by_admins text[],
  pending_availability_accounts bigint,
  next_availability_at timestamptz
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and (role = 'admin' or is_approved)
  ) then
    raise exception 'An approved team account is required to view submissions';
  end if;

  return query
  select
    request.submission_batch_id,
    submitter.x_username,
    request.platform,
    min(request.created_at),
    count(*),
    count(*) filter (where request.status = 'pending'),
    count(*) filter (where request.status = 'approved'),
    count(*) filter (where request.status = 'rejected'),
    coalesce(
      array_agg(distinct reviewer.x_username order by reviewer.x_username)
        filter (
          where request.status = 'approved'
            and reviewer.x_username is not null
        ),
      '{}'::text[]
    ),
    coalesce(
      array_agg(distinct reviewer.x_username order by reviewer.x_username)
        filter (
          where request.status = 'rejected'
            and reviewer.x_username is not null
        ),
      '{}'::text[]
    ),
    count(*) filter (
      where request.status = 'approved'
        and account.review_status = 'active'
        and not account.vote_completed
        and account.created_at > now() - interval '60 minutes'
    ),
    min(account.created_at + interval '60 minutes') filter (
      where request.status = 'approved'
        and account.review_status = 'active'
        and not account.vote_completed
        and account.created_at > now() - interval '60 minutes'
    )
  from public.voting_account_submission_requests as request
  join public.profiles as submitter on submitter.id = request.submitted_by
  left join public.profiles as reviewer on reviewer.id = request.reviewed_by
  left join public.voting_accounts as account on account.id = request.voting_account_id
  group by request.submission_batch_id, submitter.x_username, request.platform
  order by min(request.created_at) desc;
end;
$$;

revoke all on function public.list_voting_account_submission_batches()
  from public, anon;
grant execute on function public.list_voting_account_submission_batches()
  to authenticated;

notify pgrst, 'reload schema';
