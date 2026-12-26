create table public.voting_account_removal_history (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null,
  email text not null,
  platform public.account_platform not null,
  removed_by uuid references public.profiles (id) on delete set null,
  removed_by_username text not null,
  reason text not null check (
    reason in (
      'wrong_password',
      'already_voted',
      'error_account',
      'verification_code_required'
    )
  ),
  removed_at timestamptz not null default now(),
  constraint voting_account_removal_reason_matches_platform check (
    (platform = 'tbo' and reason in ('wrong_password', 'already_voted'))
    or (
      platform = 'line'
      and reason in (
        'wrong_password',
        'error_account',
        'verification_code_required'
      )
    )
  )
);

alter table public.voting_account_removal_history enable row level security;

create policy "Admins can read voting account removal history"
  on public.voting_account_removal_history for select to authenticated
  using ((select public.is_admin()));

grant select on public.voting_account_removal_history to authenticated;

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
      and tablename = 'voting_account_removal_history'
  ) then
    alter publication supabase_realtime
      add table public.voting_account_removal_history;
  end if;
end;
$$;
