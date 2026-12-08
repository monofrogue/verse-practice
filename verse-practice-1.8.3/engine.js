// Score only what was requested. Visible words never enter the denominator.
const words = s => (s.toLowerCase().replace(/[’'‘]/g,'').match(/[\p{L}\p{N}]+/gu) || []);
function alignOriginal(reference, attempt) {
  const a=words(reference), b=words(attempt);
  const d=Array.from({length:a.length+1}, () => Array(b.length+1).fill(0));
  for(let i=0;i<=a.length;i++) d[i][0]=i;
  for(let j=0;j<=b.length;j++) d[0][j]=j;
  for(let i=1;i<=a.length;i++) for(let j=1;j<=b.length;j++)
    d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+Number(a[i-1]!==b[j-1]));
  let i=a.length,j=b.length;
  const ops=[];
  while(i||j){
    if(i&&j&&d[i][j]===d[i-1][j-1]+Number(a[i-1]!==b[j-1])){
      ops.push({kind:a[i-1]===b[j-1]?'ok':'replace',expected:a[i-1],given:b[j-1]});i--;j--;
    } else if(i&&d[i][j]===d[i-1][j]+1){ops.push({kind:'omit',expected:a[--i]});}
    else {ops.push({kind:'insert',given:b[--j]});}
  }
  return ops.reverse();
}
// Only an explicit verse spelling licenses an expansion. Keep the reference
// tokens for word counts, feedback and locating a missed line.
// Previous release, used only when restoring previously scored answers.
const previousVerseSpellings=new Map(Object.entries({
  "blest":"blessed", "blessèd":"blessed", "ne'er":"never", "e'er":"ever",
  "whate'er":"whatever", "e'en":"even", "heav'n":"heaven", "heav'ns":"heavens"
}));
function previousVerseKey(word){
  const key=previousVerseSpellings.get(word)??word;
  return participleKey(key.replace(/^o'er/,'over').replace(/èd$/,'ed'));
}
function verseKey(word){
  return participleKey(word==='blest'?'blessed':word);
}
function participleKey(key){
  if(key.endsWith("'d") && !/^(?:i|you|he|she|we|they|it|that|there|who|what|how|where|when|why)'d$/.test(key)){
    const stem=key.slice(0,-2);
    key=stem+(stem.endsWith('e')?'d':'ed');
  }
  return key.replace(/'/g,'');
}
function verseTokens(text,keyFor){
  const input=text.normalize('NFC').toLowerCase().replace(/[’‘ʼ]/g,"'");
  const tokens=[];
  let end=0;
  for(const match of input.matchAll(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:'+[\p{L}\p{N}][\p{L}\p{M}\p{N}]*)*/gu)){
    const word=match[0],key=keyFor(word);
    const token={word,key,plain:word.replace(/'/g,''),forms:[{key,size:1}]};
    if(tokens.length && /^[\u00ad\u2010\u2011-]$/.test(input.slice(end,match.index))){
      for(const form of tokens.at(-1).forms)token.forms.push({key:form.key+key,size:form.size+1});
    }
    tokens.push(token);end=match.index+word.length;
  }
  return tokens;
}
function alignPreviousVerse(reference,attempt){
  return align(reference,attempt,previousVerseKey);
}
function align(reference,attempt,keyFor=verseKey){
  const a=verseTokens(reference,keyFor),b=verseTokens(attempt,keyFor);
  const d=Array.from({length:a.length+1},()=>new Uint32Array(b.length+1));
  const compounds=new Map();
  const stride=b.length+1;
  for(let i=0;i<=a.length;i++)d[i][0]=i;
  for(let j=0;j<=b.length;j++)d[0][j]=j;
  const equal=(x,y)=>x.key===y.key||x.plain===y.plain;
  for(let i=1;i<=a.length;i++){
    const left=a[i-1];
    for(let j=1;j<=b.length;j++){
      const right=b[j-1];
      let cost=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+Number(!equal(left,right)));
      if(cost && (left.forms.length>1 || right.forms.length>1)){
        for(const x of left.forms)for(const y of right.forms){
          if(x.key===y.key && d[i-x.size][j-y.size]<cost){
            cost=d[i-x.size][j-y.size];compounds.set(i*stride+j,[x.size,y.size]);
          }
        }
      }
      d[i][j]=cost;
    }
  }
  const ops=[];let i=a.length,j=b.length;
  while(i||j){
    const span=compounds.get(i*stride+j);
    if(span){
      const [rows,cols]=span;
      for(let k=0;k<rows;k++)ops.push({kind:'ok',expected:a[i-1-k].word});
      i-=rows;j-=cols;
    }else if(i&&j&&d[i][j]===d[i-1][j-1]+Number(!equal(a[i-1],b[j-1]))){
      const x=a[--i],y=b[--j];
      ops.push({kind:equal(x,y)?'ok':'replace',expected:x.word,given:y.word});
    }else if(i&&d[i][j]===d[i-1][j]+1){ops.push({kind:'omit',expected:a[--i].word});}
    else{ops.push({kind:'insert',given:b[--j].word});}
  }
  return ops.reverse();
}
function result(refs,drafts,aligner=align){
  const ops=refs.map((ref,i)=>aligner(ref,drafts[i]||'')).flat();
  const total=ops.filter(o=>o.expected).length;
  const errors=ops.filter(o=>o.kind!=='ok').length;
  return {scoring:aligner===align?'verse-v3':aligner===alignPreviousVerse?'verse-v2':'words-v1',ops,total,errors,accuracy:Math.max(0,1-errors/Math.max(1,total))};
}
const RELEASE='1.8.3';
const MINUTE=60000, DAY=24*60*MINUTE;
let BUDGET=8*60*MINUTE;
const ranges=[[0,4],[4,8],[8,12],[12,14]];
function randomSeed(){return crypto.getRandomValues(new Uint32Array(1))[0];}
function shuffle(values,seed){
  const order=values.slice();
  // Mulberry32 and Fisher–Yates. The published seed reproduces the draw.
  let state=seed;
  for(let i=order.length-1;i>0;i--){
    let t=state=(state+0x6D2B79F5)>>>0;
    t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);
    const j=Math.floor(((t^(t>>>14))>>>0)/4294967296*(i+1));
    [order[i],order[j]]=[order[j],order[i]];
  }
  return order;
}
function fresh(){
  return {version:RELEASE,phase:'intro',list:LONGLIST.slice(),order:[],examOrder:[],used:0,timer:null,paused:false,
    cards:[],q:null,drafts:[],attempt:null,events:[],exam:[],examIndex:0,streak:0,lineCost:90000,daily:[]};
}
function matchesCard(c,q){
  return c.n===q.n&&c.at===q.at&&(c.span||1)===(q.span||1)&&!!c.section===!!q.section;
}
function sectionWindows(length,lineSpan){
  const windows=[];
  if(length>2&&lineSpan===1)windows.push({at:Math.min(3,length-2),span:2});
  if(length>4){
    // Offset four-line passages from lines 1, 5 and 9 of a sonnet.
    for(let at=Math.min(2,length-4);at+4<=length;at+=4)windows.push({at,span:4});
  }
  return windows;
}
function readySection(n,lines,sections,span,now,completedPassage){
  for(const window of sectionWindows(POEMS[n].length,span)){
    if(withinPassage({n,...window},completedPassage))continue;
    if(sections.some(c=>c.at===window.at&&c.span===window.span))continue;
    const ready=POEMS[n].slice(window.at,window.at+window.span).every((_,i)=>{
      const line=window.at+i;
      return lines.some(c=>c.at>=0&&c.at<=line&&line<c.at+(c.span||1)&&(c.retained||c.recalled)&&!(c.deferredUntil>now));
    });
    if(ready)return {...newCard(n,window.at,window.span),section:true};
  }
}
function promptSpan(s,n){
  const existing=s.cards.find(c=>c.n===n&&c.at>=0&&!c.section);
  if(existing)return existing.span||1;
  return s.overlap===true&&POEMS[n].length>=2?2:1;
}
function passageText(q){
  return POEMS[q.n].slice(q.at,q.at+(q.span||1)).join('\n');
}
function newCard(n,at,span=1){
  const k=poemRanges(n).findIndex(([a,b])=>at>=a && at<b);
  return {n,at,k,span,tries:0,interval:0,due:0,accuracy:0,recalled:false};
}
function withinPassage(c,q){
  return !!q&&c.n===q.n&&c.at>=q.at&&c.at+(c.span||1)<=q.at+q.span;
}
function finishPassage(s,q,now){
  for(const c of s.cards){
    if(!withinPassage(c,q)||matchesCard(c,q))continue;
    c.lastSeen=now;
    // A prompted repair gives the line a breather, but still needs an independent check.
    c.due=Math.max(c.due,now+(q.retry?MINUTE:Math.max(MINUTE,c.interval)));
    if(!q.retry){c.recalled=true;c.retained=true;c.repair=false;}
  }
}
function choose(s,now,completedPassage=null){
  const whole=new Set(s.cards.filter(c=>c.at===-1).map(c=>c.n));
  const active=s.cards.filter(c=>c.at===-1||!whole.has(c.n)||c.repair);
  const priority=c=>(now-c.due)/Math.max(MINUTE,c.interval);
  const reviews=active.slice().sort((a,b)=>priority(b)-priority(a));
  const outside=completedPassage?reviews.filter(c=>!withinPassage(c,completedPassage)):reviews;
  const due=outside.filter(c=>c.due<=now);
  // Consolidate a weak whole-poem attempt before opening another poem.
  const recovering=s.cards.find(c=>c.at===-1&&c.needsCheck);
  if(recovering){
    const repairs=s.cards.filter(c=>c.n===recovering.n&&c.repair).sort((a,b)=>a.due-b.due);
    const olderDue=due.find(c=>c.at===-1&&c.n!==recovering.n);
    if(olderDue && s.streak>=3){s.streak=0;return {card:olderDue,read:false,reason:'due'};}
    if(repairs.length){s.streak++;return {card:repairs[0],read:false,reason:'line-repair'};}
    return {card:recovering,read:false,reason:'consolidate'};
  }
  const backlog=due.length;
  if(backlog && s.streak<Math.min(5,1+Math.floor(backlog/3))){
    s.streak++;return {card:due[0],read:false,reason:'due'};
  }
  for(const n of s.order){
    const cards=s.cards.filter(c=>c.n===n&&!c.section);
    if(!s.continued && !cards.length && active.length && BUDGET-s.used<POEMS[n].length*s.lineCost){
      s.streak++;return {card:outside[0]||reviews[0],read:false,reason:'consolidate'};
    }
    const span=promptSpan(s,n);
    const at=POEMS[n].findIndex((_,i)=>i+span<=POEMS[n].length&&!cards.some(c=>c.at===i));
    const pending=cards.filter(c=>c.at>=0&&!c.retained&&!(c.deferredUntil>now));
    if(!whole.has(n) && (pending.length>=4 || (at<0 && pending.length && cards.length>1))){
      pending.sort((a,b)=>(a.lastSeen||0)-(b.lastSeen||0));
      let review=pending.find(c=>!withinPassage(c,completedPassage))||outside[0]||pending[0];
      // Give the last outstanding line an intervening prompt before trying it again.
      if(!completedPassage && s.q?.n===n && s.q.at===review.at && pending.length===1){
        review=cards.find(c=>c.at!==review.at && !(c.deferredUntil>now))||review;
      }
      s.streak++;return {card:review,read:false,reason:'consolidate'};
    }
    if(!whole.has(n)){
      const section=readySection(n,cards,s.cards.filter(c=>c.n===n&&c.section),span,now,completedPassage);
      if(section){s.cards.push(section);s.streak=0;return {card:section,read:false,reason:'section'};}
    }
    if(at>=0){
      const c=newCard(n,at,span);s.cards.push(c);s.streak=0;
      return {card:c,read:true,reason:'new-line'};
    }
    if(!whole.has(n)){
      const c=newCard(n,-1);s.cards.push(c);s.streak=0;
      return {card:c,read:false,reason:'assemble'};
    }
  }
  return {card:outside[0]||reviews[0],read:false,reason:'consolidate'};
}
function beginWholeRepair(s,n,attempt,now){
  const cards=s.cards.filter(c=>c.n===n&&!c.section);
  const whole=cards.find(c=>c.at===-1);
  const first=missedLine(n,attempt.ops);
  const covering=line=>cards.find(c=>c.at===line)||cards.find(c=>c.span===2&&c.at===line-1);
  if(attempt.accuracy<0.70){
    whole.needsCheck=true;
    const lengths=POEMS[n].map(line=>words(line).length);
    let line=0,offset=0;
    const missed=new Set();
    for(const op of attempt.ops){
      if(op.kind!=='ok')missed.add(line);
      if(op.expected && ++offset===lengths[line] && line<lengths.length-1){line++;offset=0;}
    }
    for(const line of missed){const c=covering(line);c.repair=true;c.due=now;}
  }
  const card=covering(first);card.repair=true;
  return card;
}
function missedLine(n,ops){
  let word=0;
  for(const op of ops){if(op.kind!=='ok')break;word++;}
  for(const [i,line] of POEMS[n].entries()){
    word-=words(line).length;if(word<0)return i;
  }
  return POEMS[n].length-1;
}
function makeQuestion(c){
  const lines=POEMS[c.n],base={n:c.n,k:c.k,at:c.at,span:c.span||1};
  if(c.section)return {...base,section:true,type:'section',cue:c.at?lines[c.at-1]:undefined,refs:[passageText(c)]};
  if(c.at===-1)return {...base,type:'whole',refs:[lines.join('\n')]};
  return c.at===0?{...base,type:'opening',refs:[passageText(c)]}:
    {...base,type:'continue',cue:lines[c.at-1],refs:[passageText(c)]};
}
function wordingQuestion(q,ops){
  const lines=POEMS[q.n].slice(q.at,q.at+(q.span||1));
  let index=0;
  for(const op of ops){if(op.kind!=='ok')break;index++;}
  const firstWords=words(lines[0]).length;
  const target=lines.length===2&&index>=firstWords?1:0;
  const parts=lines[target].split(/\s+/);
  const size=Math.max(1,Math.min(parts.length-1,Math.max(2,Math.ceil(parts.length/2))));
  const offset=Math.min(target?index-firstWords:index,parts.length-size);
  const before=[...lines.slice(0,target),parts.slice(0,offset).join(' ')].filter(Boolean).join('\n');
  const after=[parts.slice(offset+size).join(' '),...lines.slice(target+1)].filter(Boolean).join('\n');
  return {...q,type:'gaps',gaps:[{line:q.at+target,before,after}],
    refs:[parts.slice(offset,offset+size).join(' ')],retry:true};
}
function retryQuestion(q){return {...q,retry:true};}
function lineAfterGaps(q){return {...makeQuestion(q),retry:true,afterGaps:true};}
function schedule(c,q,r,drafts,now){
  c.lastSeen=now;
  if(q.type!=='gaps' && !r.errors){c.recalled=true;c.repair=false;}
  if(q.type==='whole' && r.accuracy>=.70)c.needsCheck=false;
  if(!q.retry && q.type!=='gaps' && c.tries>0 && q.spaced)c.retained=r.accuracy>=.70;
  // Immediate repairs provide practice. Keep the review date set by the first attempt.
  if(q.retry || q.type==='gaps')return;
  const first=c.tries===0,previous=c.interval||3*MINUTE;
  c.tries++;
  c.accuracy=r.accuracy;
  c.interval=Math.round(first ? MINUTE*(1+3*c.accuracy) : Math.max(MINUTE,Math.min(120*MINUTE,previous*(0.45+2.2*c.accuracy*c.accuracy))));
  c.due=now+c.interval;
}
