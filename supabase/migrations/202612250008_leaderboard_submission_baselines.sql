create table public.leaderboard_submission_baselines (
  x_username text primary key
    check (x_username = lower(x_username) and x_username ~ '^[a-z0-9_]{1,15}$'),
  accounts_submitted bigint not null default 0 check (accounts_submitted >= 0)
);

alter table public.leaderboard_submission_baselines enable row level security;

create policy "Approved members and admins can read leaderboard submission baselines"
  on public.leaderboard_submission_baselines for select to authenticated
  using (
    (select public.is_admin())
    or exists (
      select 1
      from public.profiles
      where profiles.id = (select auth.uid())
        and profiles.is_approved
  )
);

revoke all on table public.leaderboard_submission_baselines from public, anon, authenticated;
grant select on public.leaderboard_submission_baselines to authenticated;

insert into public.leaderboard_submission_baselines (x_username, accounts_submitted)
values
  ('eli_ora_ii', 2277),
  ('imyoursmiu', 1485),
  ('dcislwys7', 1233),
  ('ninjawrong', 622),
  ('justmenyx_', 460)
on conflict (x_username) do update
set accounts_submitted = excluded.accounts_submitted;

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
      and tablename = 'leaderboard_submission_baselines'
  ) then
    alter publication supabase_realtime add table public.leaderboard_submission_baselines;
  end if;
end;
$$;
