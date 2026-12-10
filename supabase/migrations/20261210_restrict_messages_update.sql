-- Restrict messages UPDATE to is_read column only
revoke update on public.messages from authenticated;
grant update (is_read) on public.messages to authenticated;

-- Tighten RLS messages_update (row-level); column-level grant enforces column immutability
drop policy if exists messages_update on public.messages;
create policy messages_update on public.messages for update to authenticated
  using (sender_id <> auth.uid()
    and exists (select 1 from public.chats c where c.id = chat_id and auth.uid() in (c.buyer_id, c.owner_id)))
  with check (sender_id <> auth.uid()
    and exists (select 1 from public.chats c where c.id = chat_id and auth.uid() in (c.buyer_id, c.owner_id)));
