-- RLS filters rows after SQL permissions are checked.
alter table public.products enable row level security;
alter table public.categories enable row level security;
alter table public.brands enable row level security;
revoke all on public.products, public.categories, public.brands from public, anon, authenticated;
grant select on public.products, public.categories, public.brands to anon, authenticated;
create policy published_products on public.products for select to anon, authenticated using (published);
create policy read_categories on public.categories for select to anon, authenticated using (true);
create policy read_brands on public.brands for select to anon, authenticated using (true);

-- Express checks its own JWT. Private customer records have NO browser data API grants.
revoke all on all tables in schema shop from public, anon, authenticated;
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname='shop' loop
    execute format('alter table shop.%I enable row level security',t.tablename);
  end loop;
end $$;

-- This group cannot log in. Grant it to a dedicated backend login in staging.
create role shop_server nologin;
grant usage on schema shop to shop_server;
grant select, insert, update, delete on all tables in schema shop to shop_server;
grant select, insert, update on public.products,public.categories,public.brands to shop_server;
do $$
declare t record;
begin
  for t in select schemaname,tablename from pg_tables where schemaname='shop'
    or (schemaname='public' and tablename in ('products','categories','brands')) loop
    execute format('create policy server_access on %I.%I to shop_server using (true) with check (true)',t.schemaname,t.tablename);
  end loop;
end $$;

-- Return only facet counts, not every product, to the filter sidebar.
create view public.catalogue_counts with (security_invoker=true) as
  select category,brand,count(*) as count from public.products where published group by category,brand;
revoke all on public.catalogue_counts from public,anon,authenticated;
grant select on public.catalogue_counts to anon,authenticated,shop_server;
