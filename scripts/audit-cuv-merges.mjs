import {readFile,writeFile} from 'node:fs/promises';

const root=new URL('../public/bible/cuv/',import.meta.url);
const manifest=JSON.parse(await readFile(new URL('manifest.json',root),'utf8'));
const usfm='GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'.split(' ');
if(manifest.books.length!==66||usfm.length!==66)throw Error('Book map has changed');

const chapters=[];
for(const [index,meta] of manifest.books.entries()){
  const book=JSON.parse(await readFile(new URL(`${meta.id}.json`,root),'utf8'));
  for(const [chapter,verses] of Object.entries(book.chapters)){
    const combined=verses.filter(verse=>verse.mergedInto);
    const notes=verses.filter(verse=>verse.noteAt);
    const unavailable=verses.filter(verse=>verse.unavailable);
    if(combined.length||notes.length||unavailable.length)chapters.push({name:meta.name,code:usfm[index],chapter,verses,combined,notes,unavailable});
  }
}

const results=[];
for(let offset=0;offset<chapters.length;offset+=4){
  const batch=await Promise.all(chapters.slice(offset,offset+4).map(async item=>{
    const url=`https://www.bible.com/zh-TW/bible/46/${item.code}.${item.chapter}`;
    const response=await fetch(url);
    if(!response.ok)throw Error(`${url}: ${response.status}`);
    const html=await response.text();
    const groups=[...html.matchAll(/data-usfm="([^"]+)"/g)].map(match=>match[1].split('+'));
    const combined=item.combined.map(verse=>{
      const ref=`${item.code}.${item.chapter}.${verse.verse}`;
      const group=groups.find(parts=>parts.includes(ref));
      const anchor=group?.[0];
      return {ref:`${item.name} ${item.chapter}:${verse.verse}`,anchor,
        status:group&&group.length>1&&anchor!==ref?'共同節號':group?'對照版分節':'尚未確認'};
    });
    const notes=item.notes.map(verse=>{
      const ref=`${item.code}.${item.chapter}.${verse.verse}`;
      const group=groups.find(parts=>parts.includes(ref));
      const previous=item.verses[verse.verse-2];
      return {ref:`${item.name} ${item.chapter}:${verse.verse}`,
        status:!group&&previous?.text?.includes('＊')?'前節註記':'尚未確認'};
    });
    const unavailable=item.unavailable.map(verse=>{
      const ref=`${item.code}.${item.chapter}.${verse.verse}`;
      return {ref:`${item.name} ${item.chapter}:${verse.verse}`,
        status:groups.some(parts=>parts.includes(ref))?'對照版有正文':'對照版無正文'};
    });
    return {url,combined,notes,unavailable};
  }));
  results.push(...batch);
  console.log(`Checked ${results.length}/${chapters.length} chapters`);
}
const combined=results.flatMap(result=>result.combined);
const notes=results.flatMap(result=>result.notes);
const unavailable=results.flatMap(result=>result.unavailable);
const summary={combined:combined.length,confirmedCombined:combined.filter(item=>item.status==='共同節號').length,
  notes:notes.length,confirmedNotes:notes.filter(item=>item.status==='前節註記').length,
  unavailable:unavailable.length,confirmedUnavailable:unavailable.filter(item=>item.status==='對照版無正文').length};
const lines=[
  '# 經文節號合併核對',
  '',
  `核對日期：${new Date().toISOString().slice(0,10)}`,
  '對照：[Bible.com 新標點和合本・神版](https://www.bible.com/zh-TW/versions/46)的章節頁；只核對節號編排，不複製對照經文。',
  '',
  `來源合併節 ${summary.combined}；對照版亦為共同節號 ${summary.confirmedCombined}，對照版分節 ${summary.combined-summary.confirmedCombined}。`,
  `來源前節註記 ${summary.notes}；對照版正文無獨立節號 ${summary.confirmedNotes}。`,
  `來源無正文 ${summary.unavailable}；對照版亦無正文 ${summary.confirmedUnavailable}。`,
  '',
  '## 合併節對照','',
  ...results.flatMap(result=>result.combined.map(item=>`- ${item.ref}：${item.status}${item.anchor?`（同組起點 ${item.anchor}）`:''}；[章節](${result.url})`)),
  '', '## 前節註記對照','',
  ...results.flatMap(result=>result.notes.map(item=>`- ${item.ref}：${item.status}；[章節](${result.url})`)),
  '', '## 無正文對照','',
  ...results.flatMap(result=>result.unavailable.map(item=>`- ${item.ref}：${item.status}；[章節](${result.url})`)),
  '',
  '「共同節號」表示對照版章節頁以同一段文字標出多個節號；啟示錄 12:18 在本地來源併入 17 節，對照版則分節。「前節註記」表示來源前節有註腳星號、對照版正文沒有獨立節號。註腳內容未隨使用者來源檔提供，不應猜補。',
];
await writeFile(new URL('../qa/cuv-merge-audit.md',import.meta.url),lines.join('\n')+'\n','utf8');
console.log(JSON.stringify({summary,unconfirmed:[...combined,...notes].filter(item=>item.status==='尚未確認')}));
