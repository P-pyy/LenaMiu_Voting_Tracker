create type public.member_role as enum ('member', 'admin');
create type public.account_platform as enum ('tbo', 'line');
create type public.account_review_status as enum ('pending', 'active', 'rejected');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  x_username text not null unique check (x_username ~ '^[a-z0-9_]{1,15}$'),
  display_name text not null,
  role public.member_role not null default 'member',
  created_at timestamptz not null default now()
);

create table public.voting_accounts (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  platform public.account_platform not null,
  review_status public.account_review_status not null default 'pending',
  vote_completed boolean not null default false,
  completed_by uuid references public.profiles (id) on delete set null,
  completed_at timestamptz,
  notes text not null default '',
  submitted_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint completed_vote_has_actor check (
    not vote_completed or (completed_by is not null and completed_at is not null)
  )
);

create unique index voting_accounts_email_platform_unique
  on public.voting_accounts (lower(email), platform);

create index voting_accounts_status_created_at_idx
  on public.voting_accounts (review_status, created_at desc);

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

create function public.mark_vote_completed(p_account_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  update public.voting_accounts
  set vote_completed = true,
      completed_by = auth.uid(),
      completed_at = now(),
      updated_at = now()
  where id = p_account_id
    and review_status = 'active'
    and not vote_completed;

  if not found then
    raise exception 'Account is unavailable or its vote is already complete';
  end if;
end;
$$;

revoke all on function public.mark_vote_completed(uuid) from public;
grant execute on function public.mark_vote_completed(uuid) to authenticated;

create function public.set_voting_account_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger voting_accounts_updated_at
before update on public.voting_accounts
for each row execute function public.set_voting_account_updated_at();

alter table public.profiles enable row level security;
alter table public.voting_accounts enable row level security;

create policy "Authenticated users can read team profiles"
  on public.profiles for select to authenticated
  using (true);

create policy "Members can read active accounts and admins can read all"
  on public.voting_accounts for select to authenticated
  using (review_status = 'active' or (select public.is_admin()));

create policy "Admins can submit account records"
  on public.voting_accounts for insert to authenticated
  with check ((select public.is_admin()));

create policy "Admins can update account records"
  on public.voting_accounts for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Admins can delete account records"
  on public.voting_accounts for delete to authenticated
  using ((select public.is_admin()));

grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.voting_accounts to authenticated;

create view public.leaderboard_votes
with (security_invoker = true)
as
select
  profiles.id as member_id,
  profiles.x_username as member_name,
  voting_accounts.id as account_id,
  voting_accounts.email,
  voting_accounts.platform,
  voting_accounts.completed_at
from public.voting_accounts
join public.profiles on profiles.id = voting_accounts.completed_by
where voting_accounts.vote_completed
  and voting_accounts.completed_at is not null;

grant select on public.leaderboard_votes to authenticated;
