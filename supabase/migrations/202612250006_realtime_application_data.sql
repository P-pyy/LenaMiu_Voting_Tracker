do $$
declare
  target_table text;
begin
  if exists (
    select 1
    from pg_publication
    where pubname = 'supabase_realtime'
  ) then
    foreach target_table in array array[
      'profiles',
      'voter_registration_requests',
      'voting_accounts',
      'voting_account_totals',
      'voting_account_vote_history',
      'voting_account_submission_history'
    ] loop
      if to_regclass(format('public.%I', target_table)) is not null
        and not exists (
          select 1
          from pg_publication_tables
          where pubname = 'supabase_realtime'
            and schemaname = 'public'
            and tablename = target_table
        ) then
        execute format(
          'alter publication supabase_realtime add table public.%I',
          target_table
        );
      end if;
    end loop;
  end if;
end;
$$;
