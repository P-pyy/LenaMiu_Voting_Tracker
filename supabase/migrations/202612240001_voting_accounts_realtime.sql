do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'voting_accounts'
  ) then
    alter publication supabase_realtime add table public.voting_accounts;
  end if;
end;
$$;
