-- Supabase only. Public downloads are appropriate for published catalogue images.
-- Uploads use a private server key after Express checks the administrator.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('product-images','product-images',true,5242880,array['image/webp'])
on conflict(id) do nothing;
-- Block accidental writes from browser roles even if another permissive policy exists.
create policy shop_insert_guard on storage.objects as restrictive for insert to anon,authenticated
with check(bucket_id <> 'product-images');
create policy shop_update_guard on storage.objects as restrictive for update to anon,authenticated
using(bucket_id <> 'product-images') with check(bucket_id <> 'product-images');
create policy shop_delete_guard on storage.objects as restrictive for delete to anon,authenticated
using(bucket_id <> 'product-images');
