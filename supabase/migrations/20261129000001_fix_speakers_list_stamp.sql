-- 20261128000002 stamped created_at on speakers_list, which has no such column
-- (its queue order is joined_at), so every insert failed. Stamp joined_at instead:
-- the server, not the client, decides queue position.
drop trigger if exists speakers_list_stamp on speakers_list;

create function stamp_joined_at()
returns trigger
language plpgsql
as $$
begin
  new.joined_at := now();
  return new;
end;
$$;

create trigger speakers_list_stamp before insert on speakers_list for each row execute function stamp_joined_at();
