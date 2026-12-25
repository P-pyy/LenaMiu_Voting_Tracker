create table public.voting_account_submission_requests (
  id uuid primary key default gen_random_uuid(),
  submitted_by uuid not null references public.profiles (id) on delete cascade,
  email text not null check (email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  platform public.account_platform not null,
  notes text not null default '',
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  voting_account_id uuid references public.voting_accounts (id) on delete set null
);

create index voting_account_submission_requests_submitter_time_idx
  on public.voting_account_submission_requests (submitted_by, created_at desc);

create index voting_account_submission_requests_pending_time_idx
  on public.voting_account_submission_requests (created_at desc)
  where status = 'pending';

create unique index voting_account_submission_requests_pending_email_platform_idx
  on public.voting_account_submission_requests (lower(email), platform)
  where status = 'pending';

alter table public.voting_account_submission_requests enable row level security;

create policy "Members can read their account submission requests and admins can read all"
  on public.voting_account_submission_requests for select to authenticated
  using (
    submitted_by = (select auth.uid())
    or (select public.is_admin())
  );

revoke all on table public.voting_account_submission_requests
  from public, anon, authenticated;
grant select on public.voting_account_submission_requests to authenticated;

create view public.voting_account_submission_review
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
  profiles.x_username as submitter_name
from public.voting_account_submission_requests as request
join public.profiles on profiles.id = request.submitted_by;

grant select on public.voting_account_submission_review to authenticated;

create function public.submit_voting_account_requests(
  p_emails text[],
  p_platform public.account_platform,
  p_notes text default ''
)
returns void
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
    email,
    platform,
    notes
  )
  select auth.uid(), lower(btrim(input.email)), p_platform, coalesce(p_notes, '')
  from unnest(p_emails) as input(email);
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

create function public.approve_voting_account_request(p_request_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  submission public.voting_account_submission_requests%rowtype;
  created_account_id uuid;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access is required';
  end if;

  select *
  into submission
  from public.voting_account_submission_requests
  where id = p_request_id
    and status = 'pending'
  for update;

  if not found then
    raise exception 'This account request is unavailable or has already been reviewed';
  end if;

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

  return created_account_id;
end;
$$;

revoke all on function public.approve_voting_account_request(uuid) from public, anon;
grant execute on function public.approve_voting_account_request(uuid) to authenticated;

create function public.reject_voting_account_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access is required';
  end if;

  update public.voting_account_submission_requests
  set status = 'rejected',
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = p_request_id
    and status = 'pending';

  if not found then
    raise exception 'This account request is unavailable or has already been reviewed';
  end if;
end;
$$;

revoke all on function public.reject_voting_account_request(uuid) from public, anon;
grant execute on function public.reject_voting_account_request(uuid) to authenticated;

do $$
begin
  if exists (
    select 1
    from pg_publication
    where pubname = 'supabase_realtime'
  ) and not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'voting_account_submission_requests'
  ) then
    alter publication supabase_realtime
      add table public.voting_account_submission_requests;
  end if;
end;
$$;
