create function public.approve_voting_account_submission_batch(
  p_submission_batch_id uuid
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  submission public.voting_account_submission_requests%rowtype;
  created_account_id uuid;
  reviewed_count integer := 0;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access is required';
  end if;

  for submission in
    select *
    from public.voting_account_submission_requests
    where submission_batch_id = p_submission_batch_id
      and status = 'pending'
    order by created_at, id
    for update
  loop
    insert into public.voting_accounts (
      email,
      platform,
      review_status,
      notes,
      submitted_by
    )
    values (
      submission.email,
      submission.platform,
      'active',
      submission.notes,
      submission.submitted_by
    )
    returning id into created_account_id;

    update public.voting_account_submission_requests
    set status = 'approved',
        reviewed_by = auth.uid(),
        reviewed_at = now(),
        voting_account_id = created_account_id
    where id = submission.id;

    reviewed_count := reviewed_count + 1;
  end loop;

  if reviewed_count = 0 then
    raise exception 'This account submission batch is unavailable or has no pending accounts';
  end if;

  return reviewed_count;
end;
$$;

revoke all on function public.approve_voting_account_submission_batch(uuid)
  from public, anon;
grant execute on function public.approve_voting_account_submission_batch(uuid)
  to authenticated;

create function public.reject_voting_account_submission_batch(
  p_submission_batch_id uuid
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  reviewed_count integer;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access is required';
  end if;

  update public.voting_account_submission_requests
  set status = 'rejected',
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where submission_batch_id = p_submission_batch_id
    and status = 'pending';

  get diagnostics reviewed_count = row_count;

  if reviewed_count = 0 then
    raise exception 'This account submission batch is unavailable or has no pending accounts';
  end if;

  return reviewed_count;
end;
$$;

revoke all on function public.reject_voting_account_submission_batch(uuid)
  from public, anon;
grant execute on function public.reject_voting_account_submission_batch(uuid)
  to authenticated;
