begin;
create table public.portfolio_seo (
  path text primary key check (path = '/'),
  title text check (length(trim(title)) between 1 and 120),
  description text check (length(trim(description)) between 1 and 320)
);
alter table public.portfolio_seo enable row level security;
revoke all on public.portfolio_seo from public, anon, authenticated;
grant select on public.portfolio_seo to anon, authenticated;
create policy read_homepage on public.portfolio_seo for select
  to anon, authenticated using (path = '/');
insert into public.portfolio_seo (path) values ('/');
commit;
