drop function public.list_voting_account_submission_batches();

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
