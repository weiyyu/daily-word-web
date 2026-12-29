import { readdir } from 'node:fs/promises';

const publicBible=new URL('../public/bible/cuv/',import.meta.url);
const entries=await readdir(publicBible).catch(error=>{
  if(error.code==='ENOENT')return [];
  throw error;
});
if(entries.length)throw Error('Private Bible files must not be shipped in public/bible/cuv');
