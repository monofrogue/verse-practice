// Run with: node --test tests/scheduling.cjs
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ctx=vm.createContext({assert});
for(const f of ['poems.js','engine.js','catalog.js','collections.js','records.js']){
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..',f),'utf8'),ctx);
}
function verify(name,body){test(name,()=>vm.runInContext('{'+body+'}',ctx));}
verify('fixed selection and reproducible shuffle',`
  assert.equal(LONGLIST.length,30);assert.equal(new Set(LONGLIST).size,30);
  assert.equal(Object.keys(POEMS).length,30);assert(![18,29,116].some(n=>LONGLIST.includes(n)));
  assert(Object.values(POEMS).every(p=>p.length===14));
  const a=shuffle(LONGLIST,42);assert.deepEqual(a,shuffle(LONGLIST,42));
  assert.notDeepEqual(a,shuffle(LONGLIST,43));assert.deepEqual(new Set(a),new Set(LONGLIST));
`);
verify('accuracy counts insertions, omissions and replacements, preserving word order',`
  assert.equal(result(['Love’s rose;'],["LOVE'S ROSE!"]).errors,0);
  assert.equal(result(['red and white'],['red blue']).errors,2);
  assert.equal(result(['weary travel'],['weary long travel']).errors,1);
  assert.equal(result(['a b c d'],['c d a b']).accuracy,0);
  assert.equal(result(['empty'],['']).accuracy,0);
`);
verify('a gap and the immediate correction do not extend the review interval',`
  const c=newCard(12,4),q=makeQuestion(c);
  assert.equal(q.cue,POEMS[12][3]);assert.equal(q.refs[0],POEMS[12][4]);
  const empty=result(q.refs,['']);schedule(c,q,empty,[''],10000);
  const due=c.due,gap=wordingQuestion(q,empty.ops);
  schedule(c,gap,result(gap.refs,gap.refs),gap.refs,20000);
  assert(!c.recalled);assert.equal(c.due,due);
  const line=lineAfterGaps(gap);schedule(c,line,result(line.refs,line.refs),line.refs,30000);
  assert(c.recalled);assert.equal(c.due,due);
`);
verify('an eight-hour simulation introduces more poems at a quicker and more accurate pace',`
  function simulate(seconds,accuracy){
    const s=fresh();s.order=LONGLIST.slice();
    while(s.used<BUDGET){
      const trial=choose(s,s.used),q=makeQuestion(trial.card);
      schedule(trial.card,q,{accuracy,errors:accuracy===1?0:1},[],s.used);
      s.used+=seconds*1000;s.lineCost=seconds*1000;
    }
    return new Set(s.cards.map(c=>c.n)).size;
  }
  const quick=simulate(18,1),slow=simulate(50,.7);
  assert(quick>slow);assert(slow>0);assert(quick<=30);
`);
verify('whole-poem review replaces routine line reviews and the final minutes consolidate',`
  const s=fresh();s.order=LONGLIST.slice();const n=s.order[0];
  for(let i=0;i<14;i++){const card=newCard(n,i);card.recalled=true;card.due=300000;s.cards.push(card);}
  const whole=choose(s,100000).card;assert.equal(whole.at,-1);whole.due=600000;
  s.used=BUDGET-5000;assert.equal(choose(s,400000).card,whole);
  s.cards[5].repair=true;s.cards[5].due=300000;assert.equal(choose(s,405000).card.at,5);
`);
verify('public events allow only named metrics and enum values',`
  const e=publicEvent({type:'practice-answer',n:12,line:1,accuracy:.5,question:'opening',answer:'private',time:'private',path:'private',reason:'private'});
  assert.deepEqual(Object.keys(e).sort(),['accuracy','line','n','question','type']);
`);
verify('custom poems preserve stanza ranges and schedule every verse line',`
  const pack=readCollection({format:'verse-collection-v1',name:'A collection',minutes:7,poems:[{title:'Short poem',text:'One line\\r\\nTwo lines\\r\\n\\r\\nThird line'},{title:'Second poem',text:'Another line'}]});
  useCollection(pack);
  assert.equal(BUDGET,420000);assert.deepEqual(fresh().list,[1,2]);assert.deepEqual(poemRanges(1),[[0,2],[2,3]]);
  const question=makeQuestion(newCard(1,2));
  assert.equal(question.k,1);assert.equal(question.cue,'Two lines');assert.equal(question.refs[0],'Third line');
  assert.equal(poemTitle(2),'Second poem');
  assert.throws(()=>readCollection({...pack,poems:[pack.poems[0],pack.poems[0]]}));
`);
