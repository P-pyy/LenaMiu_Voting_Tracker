create table public.leaderboard_vote_baselines (
  x_username text primary key
    check (x_username = lower(x_username) and x_username ~ '^[a-z0-9_]{1,15}$'),
  tbo_votes bigint not null default 0 check (tbo_votes >= 0),
  line_votes bigint not null default 0 check (line_votes >= 0)
);

alter table public.leaderboard_vote_baselines enable row level security;

create policy "Approved members and admins can read leaderboard vote baselines"
  on public.leaderboard_vote_baselines for select to authenticated
  using (
    (select public.is_admin())
    or exists (
      select 1
      from public.profiles
      where profiles.id = (select auth.uid())
        and profiles.is_approved
    )
  );

revoke all on table public.leaderboard_vote_baselines from public, anon, authenticated;
grant select on public.leaderboard_vote_baselines to authenticated;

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
      and tablename = 'leaderboard_vote_baselines'
  ) then
    alter publication supabase_realtime add table public.leaderboard_vote_baselines;
  end if;
end;
$$;
