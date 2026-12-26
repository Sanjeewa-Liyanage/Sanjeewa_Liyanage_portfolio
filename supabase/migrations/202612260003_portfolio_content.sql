begin;
create table public.portfolio_content (
  id integer primary key check (id = 1),
  revision integer not null default 0,
  content jsonb check (jsonb_typeof(content) = 'object')
);
insert into public.portfolio_content (id) values (1);
alter table public.portfolio_content enable row level security;
revoke all on public.portfolio_content from public, anon, authenticated;
grant select on public.portfolio_content to anon, authenticated;
grant update (content, revision) on public.portfolio_content to authenticated;
create policy read_portfolio on public.portfolio_content for select
  to anon, authenticated using (id = 1);
create policy edit_portfolio on public.portfolio_content for update to authenticated
  using (id = 1 and exists (
    select 1 from public.portfolio_members
    where user_id = (select auth.uid()) and role in ('admin', 'editor')
  )) with check (id = 1);
commit;
