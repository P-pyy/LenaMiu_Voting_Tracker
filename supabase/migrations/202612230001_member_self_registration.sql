alter table public.profiles
  add column if not exists is_approved boolean not null default true;

alter table public.profiles
  add column if not exists gumberbear_answer text not null default ''
  check (char_length(gumberbear_answer) <= 160);

grant update (is_approved) on public.profiles to authenticated;

drop policy if exists "Admins can approve member profiles" on public.profiles;
create policy "Admins can approve member profiles"
  on public.profiles for update to authenticated
  using ((select public.is_admin()) and role = 'member')
  with check ((select public.is_admin()) and role = 'member');

create or replace function public.create_pending_member_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  username text;
  answer text;
begin
  username := lower(new.raw_user_meta_data ->> 'x_username');
  if username is null then
    return new;
  end if;

  answer := btrim(new.raw_user_meta_data ->> 'gumberbear_answer');
  if username !~ '^[a-z0-9_]{1,15}$' then
    raise exception 'Invalid X username for member registration';
  end if;
  if answer is null or char_length(answer) = 0 or char_length(answer) > 160 then
    raise exception 'A valid Gumberbear answer is required for voter registration';
  end if;

  insert into public.profiles (
    id,
    x_username,
    display_name,
    gumberbear_answer,
    role,
    is_approved
  )
  values (new.id, username, '@' || username, answer, 'member', false);

  return new;
end;
$$;

revoke all on function public.create_pending_member_profile() from public;

drop trigger if exists create_pending_member_profile on auth.users;
create trigger create_pending_member_profile
  after insert on auth.users
  for each row execute function public.create_pending_member_profile();

drop policy if exists "Members can read active accounts and admins can read all"
  on public.voting_accounts;
create policy "Members can read active accounts and admins can read all"
  on public.voting_accounts for select to authenticated
  using (
    (select public.is_admin())
    or (
      review_status = 'active'
      and exists (
        select 1
        from public.profiles
        where id = (select auth.uid())
          and is_approved
      )
    )
  );

create or replace function public.mark_vote_completed(p_account_id uuid)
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
