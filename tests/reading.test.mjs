import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {parseReadingReference,versesForReference} from '../src/reading.mjs';

const root=new URL('../data/bible/cuv/',import.meta.url);
const json=async path=>JSON.parse(await readFile(new URL(path,root),'utf8'));
const hasPrivateBible=existsSync(new URL('manifest.json',root));

test('provided CUV distinguishes combined verses, footnotes, and unavailable text',{skip:!hasPrivateBible},async()=>{
  const manifest=await json('manifest.json');
  assert.equal(manifest.version,'cuv');
  assert.equal(manifest.books.length,66);
  assert.equal(manifest.sourceRows,31094);
  assert.equal(manifest.rows,31093);
  assert.equal(manifest.empty,73);
  assert.equal(manifest.unlisted,11);
  assert.equal(manifest.combined,72);
  assert.equal(manifest.unavailable,1);
  assert.deepEqual(manifest.repairs,{removedPFromRows:2421,removedPCharacters:2715,restoredWashFromRows:89,restoredWashCharacters:104,correctedChroniclesReferences:19,removedChroniclesEmptyPlaceholder:1});
  assert.equal(manifest.books.find(b=>b.id==='Rev').name,'啟示錄');
  let rows=0,empty=0,unlisted=0,combined=0,unavailable=0;
  for(const meta of manifest.books){
    const payload=await readFile(new URL(`${meta.id}.json`,root));
    assert.equal(createHash('sha256').update(payload).digest('hex'),meta.sha256,`Modified text: ${meta.id}`);
    const book=JSON.parse(payload);
    assert.equal(book.name,meta.name);
    assert.equal(Object.keys(book.chapters).length,meta.chapters);
    for(const verses of Object.values(book.chapters)){
      for(let i=0;i<verses.length;i++){
        const verse=verses[i];
        assert.equal(verse.verse,i+1);
        if(verse.noteAt){
          assert.equal(verse.text,null);
          assert.ok(verses[verse.noteAt-1].text.includes('＊'));
          unlisted++;
        }
        else {
          rows++;
          assert.doesNotMatch(verse.text,/[A-Za-z*\uFFFD]/,`${book.name} ${verse.verse}: unexpected source artifact`);
          if(!verse.text.trim()){
            empty++;
            if(verse.mergedInto){
              assert.ok(verses[verse.mergedInto-1].through>=verse.verse);
              combined++;
            }else{
              assert.equal(verse.unavailable,true);
              unavailable++;
            }
          }
        }
      }
    }
  }
  assert.deepEqual({rows,empty,unlisted,combined,unavailable},{rows:manifest.rows,empty:manifest.empty,unlisted:manifest.unlisted,combined:manifest.combined,unavailable:manifest.unavailable});
  const genesis=await json('Gen.json');
  assert.match(genesis.chapters[2][1].text,/歇了/);
  assert.doesNotMatch(genesis.chapters[2][1].text,/P/);
  assert.equal(genesis.chapters[24][28].through,30);
  assert.equal(genesis.chapters[24][29].mergedInto,29);
  const joshua=await json('Josh.json');
  assert.equal(joshua.chapters[3][9].through,11);
  assert.equal(joshua.chapters[3][10].mergedInto,10);
  const matthew=await json('Matt.json');
  assert.match(matthew.chapters[3][0].text,/施洗的約翰/);
  assert.equal(matthew.chapters[18][10].noteAt,10);
  const acts=await json('Acts.json');
  assert.match(acts.chapters[8][35].text,/我受洗有甚麼妨礙/);
  const chronicles=await json('1Chr.json');
  assert.equal(chronicles.chapters[21].length,30);
  assert.equal(chronicles.chapters[22].length,19);
  assert.match(chronicles.chapters[22][0].text,/大衞說/);
  assert.match(chronicles.chapters[22][18].text,/現在你們應當/);
  const john=await json('John.json');
  assert.equal(john.chapters[7][52].unavailable,true);
  assert.deepEqual(versesForReference('創世記 24:30',genesis)[0].verses.map(verse=>verse.verse),[29,30]);
  assert.deepEqual(versesForReference('馬太福音 18:11',matthew)[0].verses.map(verse=>verse.verse),[10,11]);
});

test('all 365 reading days resolve to the correct CUV chapters and verses',{skip:!hasPrivateBible},async()=>{
  const manifest=await json('manifest.json');
  const plan=JSON.parse(await readFile(new URL('../public/plan-2027.json',import.meta.url),'utf8'));
  const books=new Map();
  for(const meta of manifest.books)books.set(meta.name,await json(`${meta.id}.json`));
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

test('reader resolves merged references without publishing private text',()=>{
  const book={name:'測試書',chapters:{1:[{verse:1,text:'範例文字',through:2},{verse:2,text:'',mergedInto:1}]}};
  assert.deepEqual(versesForReference('測試書 1:2',book)[0].verses.map(v=>v.verse),[1,2]);
});
