create table public.voter_registration_requests (
  id uuid primary key default gen_random_uuid(),
  x_username text not null unique
    check (x_username = lower(x_username) and x_username ~ '^[a-z0-9_]{1,15}$'),
  gumberbear_answer text not null
    check (char_length(btrim(gumberbear_answer)) between 1 and 160),
  status text not null default 'pending'
    check (status in ('pending', 'verified')),
  auth_user_id uuid unique references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles (id) on delete set null
);

create index voter_registration_requests_status_created_at_idx
  on public.voter_registration_requests (status, created_at);

alter table public.voter_registration_requests enable row level security;

revoke all on table public.voter_registration_requests from public, anon, authenticated;
grant insert (x_username, gumberbear_answer)
  on public.voter_registration_requests to anon, authenticated;
grant select on public.voter_registration_requests to authenticated;
grant all on table public.voter_registration_requests to service_role;

drop policy if exists "Admins can approve member profiles" on public.profiles;
revoke update (is_approved) on table public.profiles from authenticated;

create policy "Anyone can submit voter registration requests"
  on public.voter_registration_requests for insert to anon, authenticated
  with check (
    status = 'pending'
    and auth_user_id is null
    and reviewed_at is null
    and reviewed_by is null
  );

create policy "Admins can read voter registration requests"
  on public.voter_registration_requests for select to authenticated
  using ((select public.is_admin()));

create function public.complete_voter_registration_request(
  p_request_id uuid,
  p_auth_user_id uuid,
  p_reviewer_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.profiles
    where id = p_reviewer_id
      and role = 'admin'
  ) then
    raise exception 'An administrator is required to verify this voter';
  end if;

  update public.profiles as profile
  set is_approved = true
  where profile.id = p_auth_user_id
    and profile.role = 'member'
    and exists (
      select 1
      from public.voter_registration_requests as request
      where request.id = p_request_id
        and request.x_username = profile.x_username
        and request.status = 'pending'
        and request.auth_user_id is null
    );

  if not found then
    raise exception 'The voter profile or pending registration request was not found';
  end if;

  update public.voter_registration_requests
  set status = 'verified',
      auth_user_id = p_auth_user_id,
      reviewed_at = now(),
      reviewed_by = p_reviewer_id
  where id = p_request_id
    and status = 'pending'
    and auth_user_id is null;

  if not found then
    raise exception 'The voter registration request is no longer pending';
  end if;
end;
$$;

revoke all on function public.complete_voter_registration_request(uuid, uuid, uuid)
  from public;
grant execute on function public.complete_voter_registration_request(uuid, uuid, uuid)
  to service_role;
