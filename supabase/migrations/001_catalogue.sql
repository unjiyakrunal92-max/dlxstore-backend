-- Use a new, empty staging project. Text IDs keep /product/fan1 working.
create table public.categories (
  slug text primary key,
  name text not null
);
create table public.brands (
  name text primary key check (length(trim(name)) > 0)
);
create table public.products (
  id text primary key check (length(id) between 1 and 150),
  name text not null check (length(trim(name)) > 0),
  category text not null references public.categories(slug),
  brand text not null references public.brands(name),
  price numeric(14,2) check (price > 0), -- NULL means ask the shop
  "oldPrice" numeric(14,2) check ("oldPrice" >= 0),
  "inStock" boolean not null default false,
  stock integer check (stock >= 0), -- no quantity was tracked in the old catalogue
  published boolean not null default false,
  featured boolean not null default false,
  trending boolean not null default false,
  rating numeric(3,2) check (rating between 0 and 5),
  reviews integer check (reviews >= 0),
  badge text,
  description text, description2 text, warranty text, "EMI" text,
  specs text[] default '{}', sizes text[] default '{}', colors text[] default '{}',
  image text not null, image2 text, image3 text, image4 text, image5 text,
  thumbnail text,
  "createdAt" timestamptz default now(), "updatedAt" timestamptz default now(),
  check (concat_ws('',image,image2,image3,image4,image5,thumbnail) !~* 'data:image')
);
-- A thumbnail and five fixed slots match the current product form.
create index products_category_price on public.products(category,price,id) where published;
create index products_brand on public.products(brand,id) where published;
create index products_recent on public.products("createdAt" desc,id) where published;
