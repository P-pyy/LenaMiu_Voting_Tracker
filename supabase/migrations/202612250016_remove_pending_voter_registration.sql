create function public.delete_pending_voter_registration_request(
  p_request_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  ) then
    raise exception 'An administrator is required to remove voter registrations';
  end if;

  delete from public.voter_registration_requests
  where id = p_request_id
    and status = 'pending'
    and auth_user_id is null;

  if not found then
    raise exception 'The voter registration request is no longer pending';
  end if;
end;
$$;

revoke all on function public.delete_pending_voter_registration_request(uuid)
  from public;
grant execute on function public.delete_pending_voter_registration_request(uuid)
  to authenticated;
