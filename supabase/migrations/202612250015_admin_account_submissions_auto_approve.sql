create or replace function public.submit_voting_account_requests(
  p_emails text[],
  p_platform public.account_platform,
  p_notes text default ''
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_submission_batch_id uuid := gen_random_uuid();
  v_request_id uuid;
begin
  if auth.uid() is null or not exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and (role = 'admin' or is_approved)
  ) then
    raise exception 'An approved team account is required to submit accounts';
  end if;

  if p_platform is null then
    raise exception 'A valid account platform is required';
  end if;

  if p_emails is null or cardinality(p_emails) = 0 then
    raise exception 'Submit at least one email address at a time';
  end if;

  if exists (
    select 1
    from unnest(p_emails) as input(email)
    where input.email is null
      or btrim(input.email) !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  ) then
    raise exception 'One or more email addresses are invalid';
  end if;

  if exists (
    select lower(btrim(input.email))
    from unnest(p_emails) as input(email)
    group by lower(btrim(input.email))
    having count(*) > 1
  ) then
    raise exception 'The submission contains duplicate email addresses';
  end if;

  if exists (
    select 1
    from unnest(p_emails) as input(email)
    where exists (
      select 1
      from public.voting_accounts as account
      where lower(account.email) = lower(btrim(input.email))
        and account.platform = p_platform
    ) or exists (
      select 1
      from public.voting_account_submission_requests as request
      where lower(request.email) = lower(btrim(input.email))
        and request.platform = p_platform
        and request.status = 'pending'
    )
  ) then
    raise exception 'One or more email addresses are already listed or awaiting review for this platform';
  end if;

  insert into public.voting_account_submission_requests (
    submitted_by,
    submission_batch_id,
    email,
    platform,
    notes
  )
  select
    auth.uid(),
    v_submission_batch_id,
    lower(btrim(input.email)),
    p_platform,
    coalesce(p_notes, '')
  from unnest(p_emails) as input(email);

  if exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  ) then
    for v_request_id in
      select id
      from public.voting_account_submission_requests
      where submission_batch_id = v_submission_batch_id
        and status = 'pending'
      order by created_at, id
    loop
      perform public.approve_voting_account_request(v_request_id);
    end loop;
  end if;
end;
$$;

revoke all on function public.submit_voting_account_requests(
  text[],
  public.account_platform,
  text
) from public, anon;
grant execute on function public.submit_voting_account_requests(
  text[],
  public.account_platform,
  text
) to authenticated;
