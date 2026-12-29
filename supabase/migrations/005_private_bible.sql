begin;
do $$
begin
 if not exists(select 1 from storage.buckets where id='dw-bible-texts' and public=false) then
  raise exception 'Private Bible bucket is missing';
 end if;
end $$;

create policy dw_bible_authenticated_read
on storage.objects for select to authenticated
using (bucket_id='dw-bible-texts' and name like 'cuv/%');
commit;
