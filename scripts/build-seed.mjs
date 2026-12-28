import {readFile,writeFile} from 'node:fs/promises'
const plan=JSON.parse(await readFile(new URL('../public/plan-2027.json',import.meta.url),'utf8'))
if(plan.length!==365||new Set(plan.map(d=>d.date)).size!==365)throw Error('Schedule not complete')
const quote=s=>"'"+s.replaceAll("'","''")+"'"
const rows=plan.map(d=>`(${quote(d.date)},${quote(JSON.stringify(d.references))}::jsonb)`)
await writeFile(new URL('../supabase/migrations/002_schedule.sql',import.meta.url),`-- User-provided PDF references only. No Bible text.\nbegin;\ninsert into public.dw_reading_days(date,refs) values\n${rows.join(',\n')}\non conflict(date) do update set refs=excluded.refs;\ncommit;\n`)
console.log('Built validated 365-day SQL seed')
