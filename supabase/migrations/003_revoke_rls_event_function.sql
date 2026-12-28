-- Supabase's automatic RLS event trigger does not need public RPC access.
-- Keep the trigger itself and its RLS-on-create behavior intact.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
