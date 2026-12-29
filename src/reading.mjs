export const normalizeBookName=name=>name.replaceAll('啓','啟');

export function parseReadingReference(reference){
  const match=/^(.+?)\s+(\d.*)$/.exec(reference);
  if(!match)throw Error(`無法辨識讀經範圍：${reference}`);
  const bookName=normalizeBookName(match[1]);
  const ranges=match[2].split(',').map(raw=>{
    const part=/^(\d+)(?::(\d+))?(?:-(\d+)(?::(\d+))?)?$/.exec(raw.trim());
    if(!part)throw Error(`無法辨識讀經範圍：${reference}`);
    const startChapter=Number(part[1]),startVerse=part[2]?Number(part[2]):1;
    let endChapter=startChapter,endVerse=part[2]?startVerse:Infinity;
    if(part[3]){
      if(part[2]&&!part[4])endVerse=Number(part[3]);
      else {endChapter=Number(part[3]);endVerse=part[4]?Number(part[4]):Infinity}
    }
    if(startChapter<1||startVerse<1||endChapter<startChapter||endChapter===startChapter&&endVerse<startVerse)
      throw Error(`讀經範圍不正確：${reference}`);
    return {startChapter,startVerse,endChapter,endVerse};
  });
  return {bookName,ranges};
}

export function versesForReference(reference,book){
  const {bookName,ranges}=parseReadingReference(reference);
  if(normalizeBookName(book.name)!==bookName)throw Error(`書卷不相符：${reference}`);
  const selected=new Map();
  for(const range of ranges){
    for(let chapter=range.startChapter;chapter<=range.endChapter;chapter++){
      const verses=book.chapters[chapter];
      if(!verses?.length)throw Error(`找不到 ${bookName} 第 ${chapter} 章`);
      const first=chapter===range.startChapter?range.startVerse:1;
      const last=chapter===range.endChapter?range.endVerse:Infinity;
      const matching=verses.filter(v=>v.verse>=first&&v.verse<=last);
      if(!matching.length)throw Error(`找不到 ${bookName} ${chapter}:${first}-${last}`);
      if(!selected.has(chapter))selected.set(chapter,new Map());
      for(const verse of matching){
        selected.get(chapter).set(verse.verse,verse);
        const anchor=verse.mergedInto??verse.noteAt;
        if(anchor){
          const anchorVerse=verses.find(item=>item.verse===anchor);
          if(!anchorVerse)throw Error(`找不到 ${bookName} ${chapter}:${anchor} 的合併起點`);
          selected.get(chapter).set(anchor,anchorVerse);
        }
      }
    }
  }
  return [...selected].sort(([a],[b])=>a-b).map(([chapter,verses])=>({
    chapter,
    verses:[...verses.values()].sort((a,b)=>a.verse-b.verse),
  }));
}
