alter table public.voting_account_submission_requests
  add column submission_batch_id uuid;

with legacy_batches as (
  select
    submitted_by,
    platform,
    notes,
    created_at,
    min(id::text)::uuid as submission_batch_id
  from public.voting_account_submission_requests
  group by submitted_by, platform, notes, created_at
)
update public.voting_account_submission_requests as request
set submission_batch_id = batch.submission_batch_id
from legacy_batches as batch
where request.submitted_by = batch.submitted_by
  and request.platform = batch.platform
  and request.notes = batch.notes
  and request.created_at = batch.created_at;

alter table public.voting_account_submission_requests
  alter column submission_batch_id set default gen_random_uuid(),
  alter column submission_batch_id set not null;

create index voting_account_submission_requests_batch_idx
  on public.voting_account_submission_requests (submission_batch_id);

create or replace view public.voting_account_submission_review
with (security_invoker = true)
as
select
  request.id,
  request.submitted_by,
  request.email,
  request.platform,
  request.notes,
  request.status,
  request.created_at,
  request.reviewed_by,
  request.reviewed_at,
  request.voting_account_id,
  profiles.x_username as submitter_name,
  request.submission_batch_id
from public.voting_account_submission_requests as request
join public.profiles on profiles.id = request.submitted_by;

grant select on public.voting_account_submission_review to authenticated;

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

  if p_emails is null or cardinality(p_emails) = 0 or cardinality(p_emails) > 100 then
    raise exception 'Submit between 1 and 100 email addresses at a time';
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
end;
$$;

create function public.list_voting_account_submission_batches()
returns table (
  submission_batch_id uuid,
  submitter_name text,
  platform public.account_platform,
  created_at timestamptz,
  total_accounts bigint,
  pending_accounts bigint,
  approved_accounts bigint,
  rejected_accounts bigint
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
    profile.x_username,
    request.platform,
    min(request.created_at),
    count(*),
    count(*) filter (where request.status = 'pending'),
    count(*) filter (where request.status = 'approved'),
    count(*) filter (where request.status = 'rejected')
  from public.voting_account_submission_requests as request
  join public.profiles as profile on profile.id = request.submitted_by
  group by request.submission_batch_id, profile.x_username, request.platform
  order by min(request.created_at) desc;
end;
$$;

revoke all on function public.list_voting_account_submission_batches()
  from public, anon;
grant execute on function public.list_voting_account_submission_batches()
  to authenticated;
