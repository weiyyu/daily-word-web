import { createClient } from 'npm:@supabase/supabase-js@2.121.0'
import { createAuthHandler } from './handler.mjs'
const env = {
 SUPABASE_URL: Deno.env.get('SUPABASE_URL'),
 SUPABASE_SERVICE_ROLE_KEY: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
 READING_SECRET_KEY: Deno.env.get('READING_SECRET_KEY'),
 ALLOWED_ORIGINS: Deno.env.get('ALLOWED_ORIGINS'),
 LEADER_SETUP_CODE: Deno.env.get('LEADER_SETUP_CODE'),
}
Deno.serve(createAuthHandler({makeClient:createClient,env}))
