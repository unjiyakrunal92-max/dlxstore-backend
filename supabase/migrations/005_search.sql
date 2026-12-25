-- A stored expression keeps search in sync when an administrator edits a name.
alter table public.products add column search_text text
generated always as (name || ' ' || brand || ' ' || category) stored;
-- At 53 rows a scan is cheap. Check EXPLAIN before adding a trigram index.
