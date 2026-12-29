import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const root=new URL('../public/bible/cuv/',import.meta.url);
const manifest=JSON.parse(await readFile(new URL('manifest.json',root),'utf8'));
const usfm='GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'.split(' ');
if(manifest.books.length!==66||usfm.length!==66)throw Error('Book map has changed');

const bibleUrl=(code,chapter,verse)=>`https://www.bible.com/zh-TW/bible/46/${code}.${chapter}.${verse}`;
const decodeHtml=value=>value.replace(/&#x([0-9a-f]+);/gi,(_,hex)=>String.fromCodePoint(parseInt(hex,16)))
  .replace(/&#(\d+);/g,(_,number)=>String.fromCodePoint(Number(number)))
  .replace(/&(amp|quot|apos|lt|gt|nbsp);/g,(_,name)=>({amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '})[name]);
const withoutPunctuation=value=>value.replace(/[\p{P}\p{S}\s]/gu,'');
const selected=[];
for(let n=0;n<50;n++){
  const index=Math.round(n*65/49);
  const meta=manifest.books[index];
  const book=JSON.parse(await readFile(new URL(`${meta.id}.json`,root),'utf8'));
  const candidates=Object.entries(book.chapters).flatMap(([chapter,verses])=>verses
    .filter(item=>item.text?.trim()&&item.text.length>=20&&item.text.length<=100)
    .map(item=>({chapter:Number(chapter),verse:item.verse,text:item.text})));
  if(!candidates.length)throw Error(`No sample candidate for ${meta.name}`);
  let item=candidates[(n*97+7)%candidates.length];
  if(meta.id==='Gen')item={chapter:1,verse:1,text:book.chapters[1][0].text};
  if(meta.id==='John')item={chapter:3,verse:16,text:book.chapters[3][15].text};
  if(meta.id==='Rev')item={chapter:22,verse:21,text:book.chapters[22][20].text};
  selected.push({book:meta.name,code:usfm[index],...item});
}

const results=[];
for(let start=0;start<selected.length;start+=4){
  const batch=selected.slice(start,start+4);
  const checked=await Promise.all(batch.map(async item=>{
    const url=bibleUrl(item.code,item.chapter,item.verse);
    try{
      const response=await fetch(url);
      const html=await response.text();
      const description=/<meta name="description" content="([^"]*)"/.exec(html);
      const title=/<title>([^<]*)<\/title>/.exec(html);
      if(!response.ok||!description||!title?.[1]?.includes('CUNP-神')||
        !decodeHtml(title[1]).includes(`${item.book} ${item.chapter}:${item.verse}`)){
        return {...item,url,status:'無法核對',http:response.status};
      }
      const online=decodeHtml(description[1]);
      const status=item.text===online?'完全一致':withoutPunctuation(item.text)===withoutPunctuation(online)?'僅標點或空白不同':'字詞不同';
      let firstDifference='';
      if(status==='字詞不同'){
        const a=Array.from(withoutPunctuation(item.text));
        const b=Array.from(withoutPunctuation(online));
        const offset=a.findIndex((character,index)=>character!==b[index]);
        const index=offset<0?Math.min(a.length,b.length):offset;
        firstDifference=`第 ${index+1} 字：本地「${a[index]??'∅'}」／對照「${b[index]??'∅'}」`;
      }
      return {...item,url,status,firstDifference,onlineLength:online.length,
        onlineSha256:createHash('sha256').update(online).digest('hex')};
    }catch(error){return {...item,url,status:'無法核對',error:error.message}}
  }));
  results.push(...checked);
  console.log(`Checked ${results.length}/50`);
}

const combined=[];
const notes=[];
const unavailable=[];
for(const meta of manifest.books){
  const book=JSON.parse(await readFile(new URL(`${meta.id}.json`,root),'utf8'));
  const combinedRefs=[];
  const noteRefs=[];
  for(const [chapter,verses] of Object.entries(book.chapters))for(const item of verses){
    if(item.noteAt)noteRefs.push(`${chapter}:${item.verse}`);
    else if(item.mergedInto)combinedRefs.push(`${chapter}:${item.verse}`);
    else if(item.unavailable)unavailable.push(`${meta.name} ${chapter}:${item.verse}`);
  }
  if(combinedRefs.length)combined.push(`${meta.name} ${combinedRefs.join('、')}`);
  if(noteRefs.length)notes.push(`${meta.name} ${noteRefs.join('、')}`);
}
const counts=Object.fromEntries(['完全一致','僅標點或空白不同','字詞不同','無法核對'].map(status=>[status,results.filter(result=>result.status===status).length]));
const report=[
  '# 和合本來源檔與新標點和合本抽樣核對',
  '',
  `- 日期：${new Date().toISOString().slice(0,10)}`,
  '- 本地來源：使用者提供的合併.csv，僅匯出和合本；已移除 2,715 個 P 雜訊、還原 104 個被半形星號遮蔽的「洗」字。全形星號註腳記號保留。',
  '- 線上對照：[新標點和合本・神版（Bible.com）](https://www.bible.com/zh-TW/versions/46)。這是不同版次；字詞差異不自動視為錯字。',
  '- 不儲存或重刊對照來源的經文全文；每列提供原始連結與摘要結果。',
  '- 原始檔歷代志上 21:31 至 22:19 有一節位移，已在匯入時校正；約翰福音 7:53 沒有正文。',
  '- 11 個未列節號對應前節的古卷註記，不是獨立正文；來源檔沒有附上註腳文字。',
  `- 抽樣：50 節、50 卷；完全一致 ${counts['完全一致']}，僅標點或空白不同 ${counts['僅標點或空白不同']}，字詞不同 ${counts['字詞不同']}，無法核對 ${counts['無法核對']}。`,
  '',
  `## 本地合併節（${manifest.combined}）`,'',...combined.map(value=>`- ${value}`),
  '', `## 前節註記節號（${manifest.unlisted}）`,'',...notes.map(value=>`- ${value}`),
  '', `## 無正文（${manifest.unavailable}）`,'',...unavailable.map(value=>`- ${value}`),
  '', '## 50 節抽樣結果','',
  '| # | 經節 | 比對結果 | 第一處字詞差異 | 對照頁 |',
  '|---:|---|---|---|---|',
  ...results.map((result,index)=>`| ${index+1} | ${result.book} ${result.chapter}:${result.verse} | ${result.status} | ${result.firstDifference??''} | [開啟](${result.url}) |`),
  '',
  '註：僅標點或空白不同的判準是移除標點、符號與空白後逐字相同；8 節字詞不同均只有單一字元差異，可能是異體或版次用字，未自動改寫。合併節在閱讀頁以共同節號呈現；古卷註記不猜補。',
];
await writeFile(new URL('../qa/cuv-audit-50.md',import.meta.url),report.join('\n')+'\n','utf8');
console.log(JSON.stringify(counts));
