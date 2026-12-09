// Run with: node --test tests/scheduling.cjs
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ctx=vm.createContext({assert,structuredClone});
for(const f of ['poems.js','engine.js','lomov-text.js','lomov-acting.js','catalog.js','plays.js','collections.js','continued.js','quatrains.js','records.js','listening.js','typos.js']){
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
      q.spaced=!s.q||s.q.at!==q.at||s.q.n!==q.n;s.q=q;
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
  for(let i=0;i<14;i++){const card=newCard(n,i);card.retained=card.recalled=true;card.due=300000;s.cards.push(card);}
  for(const expected of sectionWindows(14,1)){
    const {card,read}=choose(s,100000);
    assert(card.section&&!read);assert.equal(card.at,expected.at);assert.equal(card.span,expected.span);
    card.due=600000;card.recalled=true;
  }
  const whole=choose(s,100000).card;assert.equal(whole.at,-1);whole.due=600000;
  s.used=BUDGET-5000;assert.equal(choose(s,400000).card,whole);
  s.cards[5].repair=true;s.cards[5].due=300000;assert.equal(choose(s,405000).card.at,5);
`);
verify('public events allow only named metrics and enum values',`
  const e=publicEvent({type:'practice-answer',n:12,line:1,accuracy:.5,question:'opening',answer:'private',time:'private',path:'private',reason:'private'});
  assert.deepEqual(Object.keys(e).sort(),['accuracy','line','n','question','type']);
`);
verify('four immediately correct new lines require a spaced check before a fifth',`
  const s=fresh(),now=10000;s.order=LONGLIST.slice();
  for(let i=0;i<4;i++){
    const {card,read}=choose(s,now+i);assert(read);
    s.q=makeQuestion(card);schedule(card,s.q,{errors:0,accuracy:1},[],now+i);
  }
  const check=choose(s,now+5);assert(!check.read);assert.equal(check.card.at,0);
  s.q=makeQuestion(check.card);s.q.spaced=true;schedule(check.card,s.q,{errors:0,accuracy:1},[],now+5);
  assert.equal(choose(s,now+6).card.at,4);
`);
verify('successful passage recall spaces its lines and selects other material next',`
  for(const retry of [false,true]){
    const s=fresh(),n=12,now=400000;s.order=[n];
    for(let at=0;at<6;at++){
      const c=newCard(n,at);Object.assign(c,{recalled:true,tries:1,interval:2*MINUTE,due:now-100});s.cards.push(c);
    }
    const part=Object.assign(newCard(n,2,4),{section:true});s.cards.push(part);
    const q=s.q={...makeQuestion(part),retry};
    schedule(part,q,{errors:0,accuracy:1},[],now);
    s.cards[5].due=now+DAY;
    finishPassage(s,q,now);
    assert.equal(s.cards[0].due,now-100);
    assert.equal(s.cards[5].due,now+DAY);
    for(const c of s.cards.slice(2,6)){
      assert(c.due>=now+MINUTE);assert.equal(c.tries,1);assert.equal(!!c.retained,!retry);
    }
    for(const streak of [0,5]){
      s.streak=streak;
      assert(!withinPassage(choose(s,now,q).card,q));
    }
    const otherPoem=newCard(19,3),straddlingPair=newCard(n,5,2);
    assert(!withinPassage(otherPoem,q));assert(!withinPassage(straddlingPair,q));
  }
`);
verify('a poor third poem repairs the missing lines before a fourth poem',`
  const s=fresh(),n=12,now=10000;s.order=[19,52,12,30];
  for(const p of s.order.slice(0,3))for(let i=-1;i<14;i++){const c=newCard(p,i);c.due=now+60000;s.cards.push(c);}
  const lines=POEMS[n],r=result([lines.join(' ')],[lines.slice(0,3).join(' ')]);
  beginWholeRepair(s,n,r,now);
  const repairs=s.cards.filter(c=>c.n===n&&c.repair);assert(repairs.length>1);assert(repairs.every(c=>c.at>=3));
  for(const c of repairs){assert.equal(choose(s,now).card.n,12);c.repair=false;}
  const next=choose(s,now);assert.equal(next.card.n,12);assert.equal(next.card.at,-1);
`);
verify('overlapping pairs cover the whole sonnet, cross stanza breaks and repair the last line',`
  const s=fresh(),n=12,lines=POEMS[n];s.overlap=true;s.order=[n];
  for(let at=0;at<13;at++){
    let {card,read}=choose(s,0);
    if(card.section){
      assert.equal(card.span,4);card.due=1000000;card.recalled=true;
      ({card,read}=choose(s,0));
    }
    assert(read);assert.equal(card.at,at);assert.equal(card.span,2);
    const q=makeQuestion(card);assert.equal(q.refs[0],lines.slice(at,at+2).join('\\n'));
    assert.equal(q.cue,at?lines[at-1]:undefined);
    card.retained=true;card.due=1000000;
  }
  const last=choose(s,0).card;assert(last.section);last.due=1000000;
  assert.equal(choose(s,0).card.at,-1);
  assert.deepEqual(s.cards.filter(c=>c.section).map(c=>c.at),[2,6,10]);
  const miss=result([lines.join(' ')],[lines.slice(0,-1).join(' ')]);
  const repair=beginWholeRepair(s,n,miss,0);assert.equal(repair.at,12);
  const q=makeQuestion(repair),gap=wordingQuestion(q,result(q.refs,[lines[12]]).ops);
  assert.equal(gap.gaps[0].line,13);assert(gap.gaps[0].before.includes(lines[12]));
  assert.deepEqual(lineAfterGaps(gap).refs,q.refs);
`);
verify('partly learned poems keep their span and unseen poems use the current format',`
  const s=fresh();s.overlap=true;s.cards=[newCard(33,0)];
  s.trial={assignments:[{n:33},{n:35},{n:87},{n:90}]};
  assert.equal(promptSpan(s,33),1);assert.equal(promptSpan(s,35),2);assert.equal(promptSpan(s,87),2);
  s.cards.push(newCard(87,0,2));s.overlap=false;assert.equal(promptSpan(s,87),2);assert.equal(promptSpan(s,90),1);
`);
verify('retiring spoken recall keeps the card and freezes the trial exactly once',`
  for(const stage of [null,'compare','dictate','dictated','type']){
    const c=newCard(35,6,2),s=fresh();
    Object.assign(s,{q:makeQuestion(c),cards:[c],used:3210,started:1000,phase:'answer',drafts:['draft'],
      trial:{assignments:[{n:35,method:'listening',studyMs:1234}]},audioStage:stage,trialRequested:true});
    retireListening(s);retireListening(s);
    assert.equal(s.q.at,6);assert.equal(s.q.span,2);assert.equal(c.tries,0);assert.equal(s.used,3210);
    assert.equal(s.trial.endedAtStudyMs,3210);assert.equal(s.events.length,1);
    assert.equal(s.trial.assignments[0].studyMs,1234);
    assert.equal(s.drafts[0],stage==='type'||stage===null?'draft':'');
    if(stage==='dictate')assert.equal(s.interruptedDictation.drafts[0],'draft');
  }
`);
verify('quatrain gaps grow in place one word at a time to a single remaining cue',`
  for(const n of LONGLIST)for(const [k,[a,b]] of poemRanges(n).entries()){
    const lines=POEMS[n].slice(a,b).map(l=>l.trim().split(/\\s+/));
    let previous=null;
    for(let round=1;round<=Math.max(...lines.map(l=>l.length))-1;round++){
      const gaps=stanzaGaps(n,k,round,false,25);
      gaps.forEach((g,i)=>{
        const line=lines[i];
        assert.equal([g.before,g.phrase,g.after].filter(Boolean).join(' '),line.join(' '));
        assert.equal(g.phrase.split(' ').length,Math.min(round,line.length-1));
        if(previous)assert((' '+g.phrase+' ').includes(' '+previous[i].phrase+' '));
        assert.equal(g.canGrow,g.phrase.split(' ').length<line.length-1);
      });
      previous=gaps;
    }
    assert(previous.every(g=>!g.canGrow));
  }
`);
verify('a failed paired recall identifies the missed words in their printed lines',`
  const q=makeQuestion(newCard(35,3,2)),[first,second]=q.refs[0].split('\\n');
  const marks=draft=>missedLineWords(q,result(q.refs,[draft]).ops);
  assert.deepEqual(marks(first),[{at:4,word:0}]);
  assert.deepEqual(marks(''),[{at:3,word:0},{at:4,word:0}]);
  assert.deepEqual(marks(q.refs[0]+' extra'),[{at:4,word:second.trim().split(/\\s+/).length-1}]);
  assert.deepEqual(marks(q.refs[0]),[]);
`);
verify('typo credit preserves the raw answer and repairs only the remaining missed line',`
  const q=makeQuestion(newCard(35,3,2)),draft=q.refs[0].replace(/^\\S+/,'typo').replace(/\\S+$/,'different');
  const raw=result(q.refs,[draft]),first=raw.ops.findIndex(o=>o.kind!=='ok');
  const corrected=withTypoCredit(raw,[first]);
  assert.equal(raw.errors,2);assert.equal(corrected.errors,1);assert.equal(corrected.total,raw.total);
  assert.deepEqual(missedLineWords(q,corrected.ops).map(r=>r.at),[4]);
  const extra=result(['my love'],['my my love']);
  assert.equal(withTypoCredit(extra,[extra.ops.findIndex(o=>o.kind==='insert')]).errors,0);
  const review={forgiven:[first],markedCorrect:true};
  assert.equal(practiceCredit(raw,review).accuracy,1);
  assert.equal(practiceCredit(raw,review).errors,0);
  assert.equal(raw.errors,2);
  review.markedCorrect=false;
  assert.equal(practiceCredit(raw,review).errors,1);
`);
verify('continued practice copies the chosen seven and stays in that pool past eight hours',`
  const source=fresh();source.order=shuffle(source.list,12);source.studySeed=12;
  const list=source.order.slice(0,7),extra=source.order[7];
  for(const n of [...list,extra])source.cards.push(newCard(n,0));
  source.cards[0].due=90000;source.cards[0].tries=2;
  source.quatrains={baseline:list.slice(0,4),practice:[list[5],extra],done:{[list[5]]:[0],[extra]:[]}};
  const session=continuedSession(source,list);
  assert.deepEqual(session.list,list);assert.deepEqual(session.order,list);
  assert.deepEqual(session.quatrains.practice,[list[5]]);
  assert.equal(session.cards[0].due,90000);
  session.used=BUDGET+60000;
  for(let i=0;i<400;i++){
    const now=100000+i*30000,step=choose(session,now);assert(list.includes(step.card.n));
    const q=makeQuestion(step.card);q.spaced=true;session.q=q;
    schedule(step.card,q,{accuracy:1,errors:0},[],now);
  }
  assert(session.cards.every(c=>list.includes(c.n)));assert.equal(source.cards.length,8);assert.equal(source.cards[0].tries,2);
`);
verify('Lomov sections reproduce all 75 replies and their full-play cues in order',`
  const [whole,...sections]=PUBLISHED_COLLECTIONS.filter(c=>c.id.startsWith('lomov-west-')).map(readCollection);
  assert.equal(whole.role,'LOMOV');assert.equal(whole.poems.length,75);
  assert.deepEqual(sections.map(s=>s.poems.length),[8,14,18,11,18,6]);
  const content=p=>({cue:p.cue,text:p.text});
  assert.deepEqual(sections.flatMap(s=>s.poems.map(content)),whole.poems.map(content));
  assert.equal(whole.poems[0].text,'Thank you. And how may you be getting on?');
  assert.equal(whole.poems.at(-1).text,'He’s better!');
  assert(whole.poems.every(p=>p.cue&&p.cue.speaker!=='LOMOV'&&!p.text.includes('[')));
`);
verify('Chubukov opens the play and all six sections preserve his 54 speeches and cues',`
  const turns=parseScene(LOMOV_ACTING_SCRIPT);
  const expected=turns.flatMap((turn,i)=>turn.speaker==='CHUBUKOV'?[[turns[i-1]||null,turn.text]]:[]);
  const packs=PUBLISHED_COLLECTIONS.filter(c=>proposalRole(c.id)==='Chubukov');
  const [full,...sections]=packs.map(readCollection);
  assert.equal(full.role,'CHUBUKOV');assert.equal(full.poems.length,54);
  assert.equal(full.poems[0].cue,null);assert.equal(full.poems.at(-1).text,'Champagne! Champagne!');
  assert.deepEqual(sections.map(s=>s.poems.length),[8,8,8,9,11,10]);
  const reply=p=>[p.cue,p.text];
  assert.deepEqual(full.poems.map(reply),expected);
  assert.deepEqual(sections.flatMap(s=>s.poems.map(reply)),expected);
  assert.equal(new Set(PUBLISHED_COLLECTIONS.map(c=>c.id)).size,PUBLISHED_COLLECTIONS.length);
`);
verify('acting edition includes printed cues and excludes the production footnote',`
  const [full,...sections]=PUBLISHED_COLLECTIONS.filter(c=>c.id.startsWith('lomov-acting-')).map(readCollection);
  const reply=p=>[p.cue,p.text];
  assert.equal(full.poems.length,75);
  assert.deepEqual(sections.flatMap(s=>s.poems.map(reply)),full.poems.map(reply));
  assert(full.poems[1].cue.text.endsWith('Can you be going anywhere, my treasure?'));
  assert(full.poems.some(p=>p.cue.text.includes('as if we were vagabonds')));
  assert(full.poems.some(p=>p.text.startsWith('Excuse me, Natalya Stepanovna, but you forget')));
  assert(full.poems.some(p=>p.text.includes('Eh? Kiss whom? Very nice, too.')));
  assert(!full.script.includes('actor preferences'));
`);
verify('play rehearsal uses the preceding cue and grades only the selected role',`
  const pack=readCollection({format:'verse-scene-v1',name:'A scene',role:'lee',minutes:3,
    script:'Lee: [Enters.] Good morning.\\nJo: Who is it?\\nLee:\\nIt is me.\\nLet me in.\\nJo: Wait here.'});
  assert.equal(pack.poems.length,2);
  assert.equal(pack.poems[0].cue,null);assert.equal(pack.poems[0].text,'Good morning.');
  assert.deepEqual(pack.poems[1].cue,{speaker:'JO',text:'Who is it?'});
  assert.deepEqual(readCollection(JSON.parse(JSON.stringify(pack))),pack);
  useCollection(pack);const s=fresh();s.order=s.list.slice();
  const first=chooseSpeech(s,10000);assert(first.read);assert.equal(first.card.n,1);
  schedule(first.card,makeQuestion(first.card),{accuracy:1,errors:0},[],10000);
  const second=chooseSpeech(s,10001);assert(second.read);const q=makeQuestion(second.card);
  assert.equal(q.refs[0],'It is me.\\nLet me in.');assert.equal(result(q.refs,['Who is it?']).accuracy<1,true);
  schedule(second.card,q,{accuracy:1,errors:0},[],10001);assert.equal(chooseSpeech(s,10002).card.n,1);
  assert.throws(()=>parseScene('missing speaker'));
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
verify('hyphenation and verse elisions in either direction, without losing word errors',`
  for(const [a,b] of [["bless’d","blessed"],["blest","bless'd"],["o’ercharg’d","o’ercharged"],["turn’d","turned"],["death-bed","deathbed"],["death-bed","death bed"],["swift‐footed","swiftfooted"],["down-raz’d","downrazed"],["out-of-place","outofplace"]]){
    for(const [ref,given] of [[a,b],[b,a]]){
      const r=result([ref],[given]); assert.equal(r.errors,0,ref+' / '+given);assert.equal(r.total,words(ref).length);
    }
  }
  assert.equal(result(['my death-bed lies still'],['my deathbed lies']).errors,1);
  assert.equal(result(['death-bed rose'],['deathbed rose rose']).errors,1);
  for(const [a,b] of [["o’er","over"],["ne’er","never"],["e’en","even"],["heav’n","heaven"],["whate’er","whatever"],["o’ercharg’d","overcharged"],["blessèd","bless’d"]]){
    assert.equal(result([a],[b]).errors,1);assert.equal(result([b],[a]).errors,1);
    assert.equal(result([a],[b],storedAligner({scoring:'verse-v2'})).errors,0);
  }
  assert.equal(result(['bless’d'],['bless']).errors,1);
  assert.equal(result(['he’d'],['heed']).errors,1);
  assert.equal(result(['now here'],['nowhere']).errors,2);
  assert.equal(result(['abide--still'],['abidestill']).accuracy,0);
  assert.equal(result(['blest rose'],['blessed rose'],alignOriginal).errors,1);
`);
