import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { validateCloudConfig, createCloudApi } from '../src/cloud-api.mjs';
import { createAuthHandler } from '../supabase/functions/reading-auth/handler.mjs';

test('only the independent public Supabase key may reach the browser', () => {
  assert.equal(validateCloudConfig('', ''), null);
  assert.throws(() => validateCloudConfig('https://krwbizpvcefqugmyapsy.supabase.co', 'sb_publishable_test'));
  assert.throws(() => validateCloudConfig('https://newproject.supabase.co', 'sb_secret_test'));
  const service = `eyJ.${Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url')}.sig`;
  assert.throws(() => validateCloudConfig('https://newproject.supabase.co', service));
  assert.equal(validateCloudConfig('https://newproject.supabase.co', 'sb_publishable_test').url, 'https://newproject.supabase.co');
});

test('cloud schema keeps progress private and limits group access', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth; create schema storage;
      create table auth.users(id uuid primary key, raw_app_meta_data jsonb default '{}'::jsonb, raw_user_meta_data jsonb default '{}'::jsonb);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid
      $$;
      create table storage.buckets(id text primary key,name text,public boolean,file_size_limit integer,allowed_mime_types text[]);
      create table storage.objects(id integer generated always as identity primary key,bucket_id text,name text);
      alter table storage.objects enable row level security;
      grant usage on schema storage to anon,authenticated;
      grant select on storage.objects to anon,authenticated;
    `);
    await db.exec(await readFile(new URL('../supabase/migrations/001_reading.sql', import.meta.url), 'utf8'));
    await db.exec(await readFile(new URL('../supabase/migrations/002_schedule.sql', import.meta.url), 'utf8'));
    await db.exec(await readFile(new URL('../supabase/migrations/004_group_management.sql', import.meta.url), 'utf8'));
    await db.exec(await readFile(new URL('../supabase/migrations/005_private_bible.sql', import.meta.url), 'utf8'));
    await db.exec("insert into storage.objects(bucket_id,name) values('dw-bible-texts','cuv/Gen.json')");
    await db.exec('set role anon');
    assert.equal((await db.query('select * from storage.objects')).rows.length, 0);
    await db.exec('set role authenticated');
    assert.equal((await db.query('select * from storage.objects')).rows.length, 1);
    await db.exec('reset role');
    const count = await db.query('select count(*)::integer as n from public.dw_reading_days');
    assert.equal(count.rows[0].n, 365);
    const schedule = JSON.parse(await readFile(new URL('../public/plan-2027.json', import.meta.url), 'utf8'));
    const seeded = await db.query('select date,refs from public.dw_reading_days order by date');
    assert.deepEqual(seeded.rows.map(row => row.refs), schedule.map(day => day.references));
    await db.exec("insert into public.dw_reading_days(date,refs) values('2026-01-01','[\"測試書卷 1\"]'::jsonb)");
    const leader = '11111111-1111-4111-8111-111111111111';
    const member = '22222222-2222-4222-8222-222222222222';
    const outsider = '33333333-3333-4333-8333-333333333333';
    for (const [id, name] of [[leader, '小組長'], [member, '組員'], [outsider, '其他人']]) {
      await db.query('insert into auth.users(id,raw_app_meta_data,raw_user_meta_data) values($1,$2,$3)', [id, { provider: 'email' }, { name, dw_username: id.slice(0, 8) }]);
    }
    await db.query("update public.dw_profiles set role='leader' where id=$1", [leader]);
    await db.exec('set role authenticated');
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [member]);
    await assert.rejects(db.query("select public.dw_create_group('forbidden')"));
    await db.query("select public.dw_set_check('2026-01-01',0,true)");
    await assert.rejects(db.query("select public.dw_set_check('2026-01-01',99,true)"));
    await assert.rejects(db.query("select public.dw_set_check('2027-01-01',0,true)"));
    await assert.rejects(db.query('select public.dw_directory($1)', [leader]));
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [leader]);
    await db.query("select public.dw_create_group('恩典小組')");
    const group = (await db.query('select public.dw_my_groups() as result')).rows[0].result[0].id;
    await db.query("select public.dw_rename_group($1,'更新的小組')", [group]);
    assert.equal((await db.query('select public.dw_my_groups() as result')).rows[0].result[0].name, '更新的小組');
    const directory = await db.query('select public.dw_directory($1) as result', [group]);
    assert.equal(directory.rows[0].result.users.length, 2);
    assert.deepEqual(Object.keys(directory.rows[0].result.users[0]).sort(), ['avatar', 'id', 'membership', 'name']);
    await assert.rejects(db.query('select * from public.dw_member_progress($1,$2)', [group, member]));
    await db.query('select public.dw_add_member($1,$2)', [group, member]);
    const progress = await db.query('select * from public.dw_member_progress($1,$2)', [group, member]);
    assert.equal(progress.rows.length, 1);
    const myGroups = await db.query('select public.dw_my_groups() as result');
    assert.equal(myGroups.rows[0].result[0].members[0].name, '組員');
    await db.query('select public.dw_remove_member($1,$2)', [group, member]);
    await assert.rejects(db.query('select * from public.dw_member_progress($1,$2)', [group, member]));
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [outsider]);
    await assert.rejects(db.query("select public.dw_rename_group($1,'越權')", [group]));
    await assert.rejects(db.query('select public.dw_delete_group($1)', [group]));
    const visible = await db.query('select * from public.dw_checks');
    assert.equal(visible.rows.length, 0);
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [leader]);
    await db.query('select public.dw_delete_group($1)', [group]);
    assert.equal((await db.query('select public.dw_my_groups() as result')).rows[0].result.length, 0);
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [member]);
    assert.equal((await db.query('select * from public.dw_checks')).rows.length, 1);
  } finally {
    await db.close();
  }
});

test('Edge function rejects the old project', async () => {
  const handler = createAuthHandler({
    env: { SUPABASE_URL: 'https://krwbizpvcefqugmyapsy.supabase.co', ALLOWED_ORIGINS: 'https://weiyyu.github.io' },
    makeClient: () => { throw Error('must not connect'); },
  });
  const blocked = await handler(new Request('https://newproject.supabase.co/functions/v1/reading-auth/register', { method: 'POST', body: '{}' }));
  assert.equal(blocked.status, 503);
});

test('Edge password routes are removed and leader route validates origin, identity and rate limits', async () => {
  let created = 0;
  let allowed = true;
  const calls = [];
  const admin = {
    rpc: async (_name, args) => { calls.push(args); return { data: allowed, error: null }; },
    auth: {
      admin: { createUser: async () => { created++; return { data: { user: { id: 'new-user' } }, error: null }; } },
      getUser: async token => ({ data: { user: token === 'valid' ? { id: 'member-1' } : null }, error: null }),
    },
    from: () => ({ update: () => ({ eq: async () => ({ error: null }) }) }),
  };
  const handle = createAuthHandler({
    makeClient: () => admin,
    env: { SUPABASE_URL: 'https://newdailyword.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'server-only', ALLOWED_ORIGINS: 'https://weiyyu.github.io', LEADER_SETUP_CODE: 'private-code' },
  });
  const request = (path, body, headers = {}) => new Request(`https://newdailyword.supabase.co/functions/v1/reading-auth/${path}`, {
    method: 'POST', headers: { origin: 'https://weiyyu.github.io', ...headers }, body: JSON.stringify(body),
  });
  assert.equal((await handle(request('register', { username: 'gooduser', password: 'long-password-123', name: '以恩' }, { origin: 'https://attacker.example' }))).status, 403);
  assert.equal((await handle(request('register', { username: 'gooduser' }))).status, 404);
  assert.equal((await handle(request('login', { username: 'gooduser' }))).status, 404);
  assert.equal(created, 0);
  assert.equal((await handle(request('leader', { code: 'private-code' }))).status, 401);
  assert.equal((await handle(request('leader', { code: 'private-code' }, { Authorization: 'Bearer valid' }))).status, 200);
  allowed = false;
  assert.equal((await handle(request('leader', { code: 'private-code' }, { Authorization: 'Bearer valid' }))).status, 429);
  assert.equal(calls.length, 4);
});

test('cloud adapter keeps group actions on authenticated RPCs', async () => {
  const calls = [];
  const client = {
    auth: {
      getSession: async () => ({ data: { session: { access_token: 'member-token' } }, error: null }),
      getUser: async () => ({ data: { user: { id: 'member-1' } }, error: null }),
    },
    rpc: async (name, args) => { calls.push({ name, args }); return { data: name === 'dw_directory' ? { users: [], total: 0 } : null, error: null }; },
    from: table => {
      assert.equal(table, 'dw_profiles');
      return { select: () => ({ eq: () => ({ single: async () => ({ data: { id: 'member-1', name: '以恩', role: 'member' }, error: null }) }) }) };
    },
  };
  const api = createCloudApi({ client, url: 'https://newdailyword.supabase.co', key: 'sb_publishable_test', siteUrl: 'https://weiyyu.github.io/daily-word-web/' });
  assert.deepEqual(await api('/groups/a/directory?q=%E4%BB%A5&page=2'), { users: [], total: 0 });
  await api('/groups/a', { name: '新名稱' }, 'PUT');
  await api('/groups/a', null, 'DELETE');
  await api('/groups/a/members', { userId: 'member-2' });
  await api('/groups/a/membership', undefined, 'DELETE');
  assert.deepEqual(calls, [
    { name: 'dw_directory', args: { p_group: 'a', p_query: '以', p_page: 2 } },
    { name: 'dw_rename_group', args: { p_group: 'a', p_name: '新名稱' } },
    { name: 'dw_delete_group', args: { p_group: 'a' } },
    { name: 'dw_add_member', args: { p_group: 'a', p_user: 'member-2' } },
    { name: 'dw_remove_member', args: { p_group: 'a', p_user: 'member-1' } },
  ]);
});

test('Bible files require a signed-in user and use private Storage', async () => {
  const paths=[];
  let signedIn=false;
  const client={
    auth:{
      getSession:async()=>({data:{session:signedIn?{access_token:'member-token'}:null},error:null}),
      getUser:async()=>({data:{user:{id:'member-1'}},error:null}),
    },
    from:()=>({select:()=>({eq:()=>({single:async()=>({data:{id:'member-1'},error:null})})})}),
    storage:{from:bucket=>{
      assert.equal(bucket,'dw-bible-texts');
      return {download:async path=>{
        paths.push(path);
        return {data:new Blob([JSON.stringify(path.endsWith('manifest.json')?{books:[]}:{id:'Gen'})]),error:null};
      }};
    }},
  };
  const api=createCloudApi({client,url:'https://newdailyword.supabase.co',key:'sb_publishable_test',siteUrl:'https://example.com/'});
  await assert.rejects(api('/bible/manifest'),/請先登入/);
  assert.deepEqual(paths,[]);
  signedIn=true;
  assert.deepEqual(await api('/bible/manifest'),{books:[]});
  assert.deepEqual(await api('/bible/books/Gen'),{id:'Gen'});
  await assert.rejects(api('/bible/books/../secret'),/書卷編號不正確/);
  assert.deepEqual(paths,['cuv/manifest.json','cuv/Gen.json']);
});

test('LINE cloud login uses the manual OAuth2 provider', async () => {
  let request;
  const client = { auth: { signInWithOAuth: async options => { request = options; return { data: { url: 'https://access.line.me' }, error: null }; } } };
  const siteUrl = 'https://weiyyu.github.io/daily-word-web/';
  const api = createCloudApi({ client, url: 'https://newdailyword.supabase.co', key: 'sb_publishable_test', siteUrl, lineEnabled: true });
  assert.deepEqual(await api('/line/start'), { ok: true });
  assert.deepEqual(request, { provider: 'custom:line-web', options: { redirectTo: siteUrl, scopes: 'openid profile' } });
  await assert.rejects(api('/register', { username: 'removed' }), /找不到此功能/);
  await assert.rejects(api('/login', { username: 'removed' }), /找不到此功能/);
});
