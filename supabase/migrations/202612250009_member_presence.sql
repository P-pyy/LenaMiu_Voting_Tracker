alter table public.profiles
  add column if not exists last_seen_at timestamptz;

create policy "Members can update their own last seen time"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

grant update (last_seen_at) on public.profiles to authenticated;
