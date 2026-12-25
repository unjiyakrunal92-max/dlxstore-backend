-- Only Express and the migration process access this schema.
create schema shop;
revoke all on schema shop from public, anon, authenticated;
create table shop.profiles (
  id text primary key default gen_random_uuid()::text,
  email text unique not null,
  role text not null check (role in ('admin','user')),
  active boolean not null default true,
  details jsonb not null check (not (details ? 'password'))
);
-- Existing bcrypt hashes stay separate. Never return this table in an API response.
create table shop.credentials (
  user_id text primary key references shop.profiles,
  password_hash text not null
);
create table shop.orders (
  id text primary key default gen_random_uuid()::text,
  user_id text not null references shop.profiles,
  number text unique not null,
  total numeric(14,2) not null check(total >= 0),
  status text not null check(status in ('pending','processing','shipped','delivered','cancelled')),
  placed_at timestamptz not null default now(),
  details jsonb not null
);
create table shop.order_items (
  order_id text references shop.orders,
  line integer,
  product_id text not null references public.products,
  quantity integer not null check(quantity > 0),
  price numeric(14,2) not null check(price >= 0),
  snapshot jsonb not null,
  primary key(order_id,line)
);
create table shop.carts (
  user_id text primary key references shop.profiles,
  details jsonb not null default '{}'
);
create table shop.cart_items (
  user_id text references shop.carts,
  product_id text references public.products,
  color text default '', size text default '',
  quantity integer not null check(quantity > 0),
  snapshot jsonb not null,
  primary key(user_id,product_id,color,size)
);
create table shop.wishlists (
  user_id text primary key references shop.profiles,
  details jsonb not null default '{}'
);
create table shop.wishlist_items (
  user_id text references shop.wishlists,
  product_id text references public.products,
  primary key(user_id,product_id)
);
create table shop.enquiries (
  id text primary key default gen_random_uuid()::text,
  user_id text references shop.profiles,
  details jsonb not null
);
create table shop.reviews (
  id text primary key default gen_random_uuid()::text,
  user_id text not null references shop.profiles,
  product_id text not null references public.products,
  rating integer not null check(rating between 1 and 5),
  details jsonb not null,
  unique(product_id,user_id)
);
create index orders_by_customer on shop.orders(user_id,placed_at desc);
create index sales_by_product on shop.order_items(product_id);
