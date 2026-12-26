begin;
create table public.portfolio_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('viewer','editor','admin'))
);
alter table public.portfolio_members enable row level security;
revoke all on public.portfolio_members from public, anon, authenticated;
grant select on public.portfolio_members to authenticated;
create policy own_membership on public.portfolio_members for select
  to authenticated using (user_id = (select auth.uid()));

grant update (title, description) on public.portfolio_seo to authenticated;
create policy publish_home on public.portfolio_seo for update to authenticated
  using (path = '/' and exists (
    select 1 from public.portfolio_members
    where user_id = (select auth.uid()) and role in ('admin','editor')
  )) with check (path = '/');

-- Only an existing administrator can grant access to other Auth users.
create function public.set_portfolio_role(member uuid, new_role text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if member = auth.uid() or not exists (
    select 1 from public.portfolio_members where user_id = auth.uid() and role = 'admin'
  ) then
    raise exception 'Access denied';
  end if;
  if new_role is null then
    delete from public.portfolio_members where user_id = member;
  else
    insert into public.portfolio_members values (member, new_role)
    on conflict (user_id) do update set role = excluded.role;
  end if;
end;
$$;
revoke execute on function public.set_portfolio_role(uuid,text) from public, anon;
grant execute on function public.set_portfolio_role(uuid,text) to authenticated;
commit;
