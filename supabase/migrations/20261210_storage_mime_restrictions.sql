-- Storage MIME allowlist on insert/update
drop policy if exists storage_insert on storage.objects;
create policy storage_insert on storage.objects for insert to authenticated
  with check (bucket_id in ('property-images', 'avatars')
    and (storage.foldername(name))[1] = auth.uid()::text
    and (metadata->>'mimetype') in ('image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif'));

drop policy if exists storage_update on storage.objects;
create policy storage_update on storage.objects for update to authenticated
  using (bucket_id in ('property-images', 'avatars') and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id in ('property-images', 'avatars')
    and (storage.foldername(name))[1] = auth.uid()::text
    and (metadata->>'mimetype') in ('image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif'));
