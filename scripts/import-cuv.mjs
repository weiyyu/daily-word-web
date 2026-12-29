import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, mkdir, writeFile} from 'node:fs/promises';
import {basename, resolve} from 'node:path';
import {parse} from 'csv-parse/sync';

const source=process.argv[2];
if(!source)throw Error('Usage: npm run import:cuv -- <path-to-merged.csv>');
const raw=await readFile(resolve(source));
const sourceSha256=createHash('sha256').update(raw).digest('hex');
const knownCsvSha256='08d9fb6ff9e7bd877e7f26d929a6a22b5c8828cd49578267cdcc5e5b4d8a9d03';
const records=parse(raw,{bom:true,skip_empty_lines:true,relax_column_count:false});
const header=['book_id','book_fullname','章節','譯本','title','text','譯本','title','text'];
assert.deepEqual(records.shift(),header,'CSV columns changed');

const books=new Map();
const seen=new Set();
let repairedRows=0,repairedCharacters=0,restoredWashRows=0,restoredWashCharacters=0;
let correctedChroniclesReferences=0,removedChroniclesEmptyPlaceholder=0;
for(const row of records){
  assert.equal(row.length,9,'A CSV row has an unexpected number of columns');
  const [id,sourceName,ref,version,,text,otherVersion]=row;
  assert.match(id,/^[A-Za-z0-9]+$/);
  assert.equal(version,'和合本');
  assert.equal(otherVersion,'新普及');
  const match=/^([^0-9]+)(\d+):(\d+)$/.exec(ref);
  assert.ok(match,`Invalid verse reference: ${ref}`);
  let chapter=Number(match[2]),verse=Number(match[3]);
  assert.ok(chapter>0&&verse>0,`Invalid verse number: ${ref}`);
  if(sourceSha256===knownCsvSha256&&id==='1Chr'){
    if(chapter===21&&verse===31){chapter=22;verse=1;correctedChroniclesReferences++}
    else if(chapter===22&&verse<=18){verse++;correctedChroniclesReferences++}
    else if(chapter===22&&verse===19){
      assert.ok(!text.trim(),'Expected an empty Chronicles placeholder');
      removedChroniclesEmptyPlaceholder++;
      continue;
    }
  }
  const name=sourceName.replaceAll('啓','啟');
  let cleanText=text;
  if(text.includes('P')){
    assert.equal(sourceSha256,knownCsvSha256,'Unexpected P in a new source; inspect it before importing');
    const count=(text.match(/P/g)??[]).length;
    assert.ok([...text.matchAll(/P/g)].every(match=>match.index>0&&/[^\x00-\x7F]/.test(text[match.index-1])),`Unexpected P position: ${ref}`);
    cleanText=text.replaceAll('P','');
    repairedRows++;
    repairedCharacters+=count;
  }
  if(cleanText.includes('*')){
    assert.equal(sourceSha256,knownCsvSha256,'Unexpected * in a new source; inspect it before importing');
    const count=(cleanText.match(/\*/g)??[]).length;
    cleanText=cleanText.replaceAll('*','洗');
    restoredWashRows++;
    restoredWashCharacters+=count;
  }
  assert.ok(!/[A-Za-z*\uFFFD]/.test(cleanText),`Unexpected Latin or replacement character: ${ref}`);
  const key=`${id}:${chapter}:${verse}`;
  assert.ok(!seen.has(key),`Duplicate verse: ${ref}`);
  seen.add(key);
  if(!books.has(id))books.set(id,{id,name,chapters:{}});
  const book=books.get(id);
  assert.equal(book.name,name,`Book name changed within ${id}`);
  (book.chapters[chapter]??=[]).push({verse,text:cleanText});
}
assert.equal(books.size,66,'Expected 66 books');
if(sourceSha256===knownCsvSha256){
  assert.equal(repairedRows,2421,'Known source repair count changed');
  assert.equal(repairedCharacters,2715,'Known source artifact count changed');
  assert.equal(restoredWashRows,89,'Known source wash-repair row count changed');
  assert.equal(restoredWashCharacters,104,'Known source wash-repair character count changed');
  assert.equal(correctedChroniclesReferences,19,'Known source Chronicles reference count changed');
  assert.equal(removedChroniclesEmptyPlaceholder,1,'Known source Chronicles placeholder count changed');
}

const target=new URL('../public/bible/cuv/',import.meta.url);
await mkdir(target,{recursive:true});
const list=[];
let rows=0,empty=0,unlisted=0,combined=0,unavailable=0;
for(const book of books.values()){
  let bookRows=0,bookEmpty=0,bookUnlisted=0,bookCombined=0,bookUnavailable=0;
  for(const chapter of Object.keys(book.chapters)){
    const verses=book.chapters[chapter].sort((a,b)=>a.verse-b.verse);
    const complete=[];
    let expected=1;
    for(const item of verses){
      while(expected<item.verse){
        const previous=complete.at(-1);
        assert.ok(previous?.text?.includes('＊'),`Unlisted verse has no preceding footnote: ${book.name} ${chapter}:${expected}`);
        complete.push({verse:expected,text:null,noteAt:previous.verse});
        expected++;bookUnlisted++;
      }
      if(!item.text.trim()){
        bookEmpty++;
        if(book.id==='John'&&Number(chapter)===7&&item.verse===53){
          item.unavailable=true;
          bookUnavailable++;
        }else{
          const anchor=complete.findLast(verse=>verse.text?.trim());
          assert.ok(anchor,`No text before combined verse: ${book.name} ${chapter}:${item.verse}`);
          item.mergedInto=anchor.verse;
          anchor.through=item.verse;
          bookCombined++;
        }
      }
      complete.push(item);
      expected++;
      bookRows++;
    }
    book.chapters[chapter]=complete;
  }
  const filename=basename(`${book.id}.json`);
  const payload=JSON.stringify(book)+'\n';
  await writeFile(new URL(filename,target),payload,'utf8');
  const saved=JSON.parse(await readFile(new URL(filename,target),'utf8'));
  for(const [chapter,verses] of Object.entries(saved.chapters)){
    for(const item of verses){
      if(item.noteAt)continue;
      const original=book.chapters[chapter].find(v=>v.verse===item.verse);
      assert.equal(item.text,original.text,`Text changed at ${book.name} ${chapter}:${item.verse}`);
    }
  }
  list.push({id:book.id,name:book.name,chapters:Object.keys(book.chapters).length,rows:bookRows,empty:bookEmpty,unlisted:bookUnlisted,combined:bookCombined,unavailable:bookUnavailable,sha256:createHash('sha256').update(payload).digest('hex')});
  rows+=bookRows;empty+=bookEmpty;unlisted+=bookUnlisted;combined+=bookCombined;unavailable+=bookUnavailable;
}
assert.equal(rows+removedChroniclesEmptyPlaceholder,records.length,'A CSV row was lost');
const manifest={version:'cuv',sourceSha256,sourceRows:records.length,repairs:{removedPFromRows:repairedRows,removedPCharacters:repairedCharacters,restoredWashFromRows:restoredWashRows,restoredWashCharacters,correctedChroniclesReferences,removedChroniclesEmptyPlaceholder},rows,empty,unlisted,combined,unavailable,books:list};
await writeFile(new URL('manifest.json',target),JSON.stringify(manifest,null,2)+'\n','utf8');
console.log(JSON.stringify({books:list.length,rows,empty,unlisted,combined,unavailable,repairs:manifest.repairs,sourceSha256}));
