import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {parseReadingReference,versesForReference} from '../src/reading.mjs';

const root=new URL('../public/',import.meta.url);
const json=async path=>JSON.parse(await readFile(new URL(path,root),'utf8'));

test('provided CUV keeps all source rows and identifies source gaps',async()=>{
  const manifest=await json('bible/cuv/manifest.json');
  assert.equal(manifest.version,'cuv');
  assert.equal(manifest.books.length,66);
  assert.equal(manifest.rows,31094);
  assert.equal(manifest.empty,74);
  assert.equal(manifest.unlisted,11);
  assert.deepEqual(manifest.repairs,{removedPFromRows:2421,removedPCharacters:2715,restoredWashFromRows:89,restoredWashCharacters:104});
  assert.equal(manifest.books.find(b=>b.id==='Rev').name,'啟示錄');
  let rows=0,empty=0,unlisted=0;
  for(const meta of manifest.books){
    const payload=await readFile(new URL(`bible/cuv/${meta.id}.json`,root));
    assert.equal(createHash('sha256').update(payload).digest('hex'),meta.sha256,`Modified text: ${meta.id}`);
    const book=JSON.parse(payload);
    assert.equal(book.name,meta.name);
    assert.equal(Object.keys(book.chapters).length,meta.chapters);
    for(const verses of Object.values(book.chapters)){
      for(let i=0;i<verses.length;i++){
        const verse=verses[i];
        assert.equal(verse.verse,i+1);
        if(verse.missing){assert.equal(verse.text,null);unlisted++}
        else {
          rows++;
          assert.doesNotMatch(verse.text,/[A-Za-z*\uFFFD]/,`${book.name} ${verse.verse}: unexpected source artifact`);
          if(!verse.text.trim())empty++;
        }
      }
    }
  }
  assert.deepEqual({rows,empty,unlisted},{rows:manifest.rows,empty:manifest.empty,unlisted:manifest.unlisted});
  const genesis=await json('bible/cuv/Gen.json');
  assert.match(genesis.chapters[2][1].text,/歇了/);
  assert.doesNotMatch(genesis.chapters[2][1].text,/P/);
  const matthew=await json('bible/cuv/Matt.json');
  assert.match(matthew.chapters[3][0].text,/施洗的約翰/);
  const acts=await json('bible/cuv/Acts.json');
  assert.match(acts.chapters[8][35].text,/我受洗有甚麼妨礙/);
});

test('all 365 reading days resolve to the correct CUV chapters and verses',async()=>{
  const manifest=await json('bible/cuv/manifest.json');
  const plan=await json('plan-2027.json');
  const books=new Map();
  for(const meta of manifest.books)books.set(meta.name,await json(`bible/cuv/${meta.id}.json`));
  assert.equal(plan.length,365);
  let references=0,segments=0;
  for(const day of plan){
    for(const reference of day.references){
      const parsed=parseReadingReference(reference);
      const book=books.get(parsed.bookName);
      assert.ok(book,`${day.date}: ${reference}`);
      const sections=versesForReference(reference,book);
      assert.ok(sections.some(section=>section.verses.some(verse=>verse.text?.trim())),`${day.date}: ${reference}`);
      references++;segments+=parsed.ranges.length;
    }
  }
  assert.equal(references,443);
  assert.equal(segments,504);
  const psalms=versesForReference('詩篇 11,59',books.get('詩篇'));
  assert.deepEqual(psalms.map(section=>section.chapter),[11,59]);
  const split=versesForReference('使徒行傳 17-18:18',books.get('使徒行傳'));
  assert.deepEqual(split.map(section=>section.chapter),[17,18]);
  assert.equal(split.at(-1).verses.at(-1).verse,18);
  assert.deepEqual(versesForReference('詩篇 119:1-88',books.get('詩篇'))[0].verses.map(verse=>verse.verse),Array.from({length:88},(_,i)=>i+1));
});
