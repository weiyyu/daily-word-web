begin;

create function public.dw_rename_group(p_group uuid,p_name text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.dw_owns_group(p_group) then raise exception '只有小組長可修改這個小組'; end if;
 if p_name is null or length(btrim(p_name))<1 or length(btrim(p_name))>60 then raise exception '小組名稱須為 1–60 字'; end if;
 update public.dw_groups set name=btrim(p_name) where id=p_group;
end; $$;

create function public.dw_delete_group(p_group uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.dw_owns_group(p_group) then raise exception '只有小組長可刪除這個小組'; end if;
 delete from public.dw_groups where id=p_group;
end; $$;

revoke all on function public.dw_rename_group(uuid,text),public.dw_delete_group(uuid) from public,anon,authenticated;
grant execute on function public.dw_rename_group(uuid,text),public.dw_delete_group(uuid) to authenticated;

commit;
