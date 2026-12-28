-- Run only in the NEW Daily Word project. Never apply to prayer-care-web.
begin;
create table public.dw_profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 username text unique check(username is null or username ~ '^[a-z0-9_]{4,32}$'),
 name text not null check(length(btrim(name)) between 1 and 60),
 avatar text, role text not null default 'member' check(role in ('member','leader')),
 joined date not null default (now() at time zone 'Asia/Taipei')::date
);
create table public.dw_reading_days(date date primary key,refs jsonb not null check(jsonb_typeof(refs)='array' and jsonb_array_length(refs)>0));
create table public.dw_checks(
 user_id uuid not null references public.dw_profiles(id) on delete cascade,
 date date not null references public.dw_reading_days(date),part integer not null check(part>=0),
 completed_at timestamptz not null default now(),primary key(user_id,date,part)
);
create table public.dw_groups(
 id uuid primary key default gen_random_uuid(),name text not null check(length(btrim(name)) between 1 and 60),
 leader uuid not null references public.dw_profiles(id),code text unique not null default upper(replace(gen_random_uuid()::text,'-','')),
 created_at timestamptz not null default now()
);
create table public.dw_members(
 group_id uuid not null references public.dw_groups(id) on delete cascade,
 user_id uuid not null references public.dw_profiles(id) on delete cascade,
 status text not null check(status in ('pending','active')),primary key(group_id,user_id)
);
-- Shared per-IP/per-account rate limits survive Edge Function cold starts.
create table public.dw_rate_limits(key_hash text not null,bucket bigint not null,hits integer not null,primary key(key_hash,bucket));

create function public.dw_new_user() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.dw_profiles(id,username,name,avatar) values(new.id,
   case when new.raw_app_meta_data->>'provider'='email' then new.raw_user_meta_data->>'dw_username' else null end,
   left(coalesce(nullif(btrim(new.raw_user_meta_data->>'name'),''),nullif(btrim(new.raw_user_meta_data->>'full_name'),''),'同行者'),60),
   coalesce(new.raw_user_meta_data->>'avatar_url',new.raw_user_meta_data->>'picture'));
 return new;
end; $$;
create trigger dw_auth_user_created after insert on auth.users for each row execute function public.dw_new_user();

create function public.dw_owns_group(gid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.dw_groups g join public.dw_profiles p on p.id=g.leader where g.id=gid and g.leader=auth.uid() and p.role='leader');
$$;
create function public.dw_can_read_member(uid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select uid=auth.uid() or exists(select 1 from public.dw_members m where m.user_id=uid and m.status='active' and public.dw_owns_group(m.group_id));
$$;

alter table public.dw_profiles enable row level security;
alter table public.dw_reading_days enable row level security;
alter table public.dw_checks enable row level security;
alter table public.dw_groups enable row level security;
alter table public.dw_members enable row level security;
alter table public.dw_rate_limits enable row level security;
revoke all on public.dw_profiles,public.dw_reading_days,public.dw_checks,public.dw_groups,public.dw_members,public.dw_rate_limits from anon,authenticated;
grant select on public.dw_profiles,public.dw_checks to authenticated;
grant select on public.dw_reading_days to anon,authenticated;
grant all on public.dw_profiles,public.dw_reading_days,public.dw_checks,public.dw_groups,public.dw_members,public.dw_rate_limits to service_role;
create policy own_profile on public.dw_profiles for select to authenticated using(id=(select auth.uid()));
create policy visible_checks on public.dw_checks for select to authenticated using(public.dw_can_read_member(user_id));
create policy public_schedule on public.dw_reading_days for select to anon,authenticated using(true);

create function public.dw_set_check(p_date date,p_part integer,p_done boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception '請先登入'; end if;
 if p_date>(now() at time zone 'Asia/Taipei')::date or p_done is null or not exists(select 1 from public.dw_reading_days where date=p_date and p_part>=0 and p_part<jsonb_array_length(refs)) then raise exception '進度日期或段落不正確'; end if;
 if p_done then insert into public.dw_checks(user_id,date,part) values(auth.uid(),p_date,p_part) on conflict do nothing;
 else delete from public.dw_checks where user_id=auth.uid() and date=p_date and part=p_part; end if;
end; $$;

create function public.dw_create_group(p_name text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.dw_profiles where id=auth.uid() and role='leader') then raise exception '需要小組長資格'; end if;
 insert into public.dw_groups(name,leader) values(btrim(p_name),auth.uid());
end; $$;
create function public.dw_join_group(p_code text) returns void language plpgsql security definer set search_path='' as $$
declare gid uuid; owner uuid;
begin
 if auth.uid() is null then raise exception '請先登入'; end if;
 select id,leader into gid,owner from public.dw_groups where code=upper(btrim(p_code));
 if gid is null then raise exception '邀請碼不正確'; end if;
 if owner=auth.uid() then raise exception '你已是小組長'; end if;
 insert into public.dw_members values(gid,auth.uid(),'pending') on conflict do nothing;
end; $$;
create function public.dw_add_member(p_group uuid,p_user uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.dw_owns_group(p_group) then raise exception '無法管理其他小組'; end if;
 if p_user=auth.uid() then raise exception '你已是小組長'; end if;
 insert into public.dw_members values(p_group,p_user,'active') on conflict(group_id,user_id) do update set status='active';
end; $$;
create function public.dw_remove_member(p_group uuid,p_user uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or (p_user<>auth.uid() and not public.dw_owns_group(p_group)) then raise exception '無法管理其他小組'; end if;
 delete from public.dw_members where group_id=p_group and user_id=p_user;
end; $$;

create function public.dw_directory(p_group uuid,p_query text default '',p_page integer default 1) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare term text:=left(coalesce(p_query,''),60); page integer:=greatest(1,least(coalesce(p_page,1),100000)); result jsonb; total bigint;
begin
 if not public.dw_owns_group(p_group) then raise exception '只有此組小組長可查看使用者名單'; end if;
 select count(*) into total from public.dw_profiles where id<>auth.uid() and strpos(lower(name),lower(term))>0;
 select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into result from (
 select p.id,p.name,p.avatar,coalesce(m.status,'none') membership from public.dw_profiles p left join public.dw_members m on m.user_id=p.id and m.group_id=p_group
 where p.id<>auth.uid() and strpos(lower(p.name),lower(term))>0 order by p.name,p.id limit 20 offset (page-1)*20) t;
 return jsonb_build_object('users',result,'total',total,'page',page);
end; $$;

create function public.dw_member_progress(p_group uuid,p_user uuid) returns table(date date,part integer,completed_at timestamptz) language plpgsql stable security definer set search_path='' as $$
begin
 if not public.dw_owns_group(p_group) or not exists(select 1 from public.dw_members where group_id=p_group and user_id=p_user and status='active') then raise exception '無法查看這位成員的進度'; end if;
 return query select c.date,c.part,c.completed_at from public.dw_checks c where c.user_id=p_user order by c.date,c.part;
end; $$;

create function public.dw_my_groups() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; today date:=(now() at time zone 'Asia/Taipei')::date;
begin
 if auth.uid() is null then raise exception '請先登入'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',g.id,'name',g.name,'isLeader',public.dw_owns_group(g.id),'status',mine.status,
 'code',case when public.dw_owns_group(g.id) then g.code else null end,'members',case when public.dw_owns_group(g.id) then (
   select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'avatar',p.avatar,'joined',p.joined,'status',m.status,
   'todayStatus',case when m.status<>'active' then null when not exists(select 1 from public.dw_reading_days d where d.date=today) then 'outside'
     when (select count(*) from public.dw_checks c where c.user_id=p.id and c.date=today)=(select jsonb_array_length(d.refs) from public.dw_reading_days d where d.date=today) then 'complete'
     when exists(select 1 from public.dw_checks c where c.user_id=p.id and c.date=today) then 'partial' else 'empty' end,
   'weekTotal',(select count(*) from public.dw_reading_days d where d.date between greatest(date_trunc('week',today::timestamp)::date,p.joined) and today),
   'weekDone',(select count(*) from public.dw_reading_days d where d.date between greatest(date_trunc('week',today::timestamp)::date,p.joined) and today and jsonb_array_length(d.refs)=(select count(*) from public.dw_checks c where c.user_id=p.id and c.date=d.date))) order by p.name,p.id),'[]'::jsonb)
   from public.dw_members m join public.dw_profiles p on p.id=m.user_id where m.group_id=g.id
 ) else '[]'::jsonb end) order by g.created_at,g.id),'[]'::jsonb) into result
 from public.dw_groups g left join public.dw_members mine on mine.group_id=g.id and mine.user_id=auth.uid()
 where public.dw_owns_group(g.id) or mine.user_id=auth.uid();
 return result;
end; $$;

create function public.dw_rate_limit(p_key text,p_limit integer) returns boolean language plpgsql security definer set search_path='' as $$
declare b bigint:=floor(extract(epoch from now())/900); n integer;
begin
 delete from public.dw_rate_limits where bucket<b-2;
 insert into public.dw_rate_limits values(p_key,b,1) on conflict(key_hash,bucket) do update set hits=public.dw_rate_limits.hits+1 returning hits into n;
 return n<=p_limit;
end; $$;

revoke all on function public.dw_new_user(),public.dw_owns_group(uuid),public.dw_can_read_member(uuid),public.dw_set_check(date,integer,boolean),public.dw_create_group(text),public.dw_join_group(text),public.dw_add_member(uuid,uuid),public.dw_remove_member(uuid,uuid),public.dw_directory(uuid,text,integer),public.dw_member_progress(uuid,uuid),public.dw_my_groups(),public.dw_rate_limit(text,integer) from public,anon,authenticated;
grant execute on function public.dw_owns_group(uuid),public.dw_can_read_member(uuid),public.dw_set_check(date,integer,boolean),public.dw_create_group(text),public.dw_join_group(text),public.dw_add_member(uuid,uuid),public.dw_remove_member(uuid,uuid),public.dw_directory(uuid,text,integer),public.dw_member_progress(uuid,uuid),public.dw_my_groups() to authenticated;
grant execute on function public.dw_rate_limit(text,integer) to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('dw-bible-texts','dw-bible-texts',false,20000000,array['application/json']);
-- No browser policies for Bible text files: authenticated Edge endpoint only.
commit;
