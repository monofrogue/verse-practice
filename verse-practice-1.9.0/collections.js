const collectionPrefix='verse-practice/collection/';
const localShelf='verse-practice/library/';
const validId=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9-]{0,59}$/.test(id);
function readCollection(input){
  if(input?.format==='verse-scene-v1')return readScene(input);
  const reject=message=>{throw Error(message);};
  if(!input||input.format!=='verse-collection-v1')reject('Choose a Verse Practice collection JSON file.');
  const name=typeof input.name==='string'?input.name.trim():'';
  if(!name||name.length>120)reject('Use a collection name of 1–120 characters.');
  if(!Number.isInteger(input.minutes)||input.minutes<1||input.minutes>480)reject('Choose a whole number of minutes from 1 to 480.');
  if(!Array.isArray(input.poems)||input.poems.length<1||input.poems.length>100)reject('Include between 1 and 100 poems.');
  const titles=new Set();
  const poems=input.poems.map((p,i)=>{
    const title=typeof p?.title==='string'?p.title.trim():'';
    if(!title||title.length>180)reject('Give poem '+(i+1)+' a title of 1–180 characters.');
    if(titles.has(title.toLowerCase()))reject('Give each poem a distinct title for the blind test.');
    titles.add(title.toLowerCase());
    const text=typeof p.text==='string'?p.text.replace(/\r\n?/g,'\n').trim():'';
    if(!text||text.length>5000||words(text).length>700)reject('Use a poem or excerpt of up to 5,000 characters and 700 words.');
    if(text.split('\n').some(line=>line.trim()&&(!words(line).length||line.length>300)))reject('Each verse line needs a word and can contain up to 300 characters.');
    return {title,text};
  });
  return {format:'verse-collection-v1',name,minutes:input.minutes,poems};
}
function splitStanzas(text){
  const lines=[],sections=[];
  for(const stanza of text.split(/\n[ \t]*\n(?:[ \t]*\n)*/)){
    const start=lines.length;
    lines.push(...stanza.split('\n').map(l=>l.trim().replace(/\s+/g,' ')).filter(Boolean));
    if(lines.length>start)sections.push([start,lines.length]);
  }
  return {lines,sections};
}
function findCollection(id){
  if(!validId(id))throw Error('Invalid collection link.');
  const published=PUBLISHED_COLLECTIONS.find(c=>c.id===id);
  const data=published||JSON.parse(localStorage.getItem(localShelf+id)||'null');
  if(!data)throw Error('This collection is unavailable here. Import its collection file in the poetry library.');
  return readCollection(data);
}
let collection=null,sectionsByPoem=null;
function useCollection(pack){
  collection=pack;
  const entries=pack.poems.map(p=>splitStanzas(p.text));
  LONGLIST=entries.map((_,i)=>i+1);
  POEMS=Object.fromEntries(entries.map((entry,i)=>[i+1,entry.lines]));
  sectionsByPoem=Object.fromEntries(entries.map((entry,i)=>[i+1,entry.sections]));
  BUDGET=pack.minutes*MINUTE;
}
function poemRanges(n){return sectionsByPoem?sectionsByPoem[n]:ranges;}
function poemTitle(n){return collection?collection.poems[n-1].title:'Sonnet '+n;}
