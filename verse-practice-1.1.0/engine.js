// Score only what was requested. Visible words never enter the denominator.
const words = s => (s.toLowerCase().replace(/[’'‘]/g,'').match(/[\p{L}\p{N}]+/gu) || []);
function align(reference, attempt) {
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
function result(refs,drafts){
  const ops=refs.map((ref,i)=>align(ref,drafts[i]||'')).flat();
  const total=ops.filter(o=>o.expected).length;
  const errors=ops.filter(o=>o.kind!=='ok').length;
  return {ops,total,errors,accuracy:Math.max(0,1-errors/Math.max(1,total))};
}
const RELEASE='1.1.0';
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
function newCard(n,at){
  const k=poemRanges(n).findIndex(([a,b])=>at>=a && at<b);
  return {n,at,k,tries:0,interval:0,due:0,accuracy:0,recalled:false};
}
function choose(s,now){
  const whole=new Set(s.cards.filter(c=>c.at===-1).map(c=>c.n));
  const active=s.cards.filter(c=>c.at===-1||!whole.has(c.n)||c.repair);
  const priority=c=>(now-c.due)/Math.max(MINUTE,c.interval);
  const reviews=active.slice().sort((a,b)=>priority(b)-priority(a));
  const due=reviews.filter(c=>c.due<=now);
  const backlog=due.length;
  if(backlog && s.streak<Math.min(5,1+Math.floor(backlog/3))){
    s.streak++;return {card:due[0],read:false,reason:'due'};
  }
  for(const n of s.order){
    const cards=s.cards.filter(c=>c.n===n);
    if(!cards.length && active.length && BUDGET-s.used<POEMS[n].length*s.lineCost){
      s.streak++;return {card:reviews[0],read:false,reason:'consolidate'};
    }
    const at=POEMS[n].findIndex((_,i)=>!cards.some(c=>c.at===i));
    if(at>=0){
      const c=newCard(n,at);s.cards.push(c);s.streak=0;
      return {card:c,read:true,reason:'new-line'};
    }
    if(!whole.has(n)){
      const c=newCard(n,-1);s.cards.push(c);s.streak=0;
      return {card:c,read:false,reason:'assemble'};
    }
  }
  return {card:reviews[0],read:false,reason:'consolidate'};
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
  const lines=POEMS[c.n],base={n:c.n,k:c.k,at:c.at};
  if(c.at===-1)return {...base,type:'whole',refs:[lines.join('\n')]};
  return c.at===0?{...base,type:'opening',refs:[lines[0]]}:
    {...base,type:'continue',cue:lines[c.at-1],refs:[lines[c.at]]};
}
function wordingQuestion(q,ops){
  const line=POEMS[q.n][q.at],parts=line.split(/\s+/);
  const size=Math.min(parts.length-1,Math.max(2,Math.ceil(parts.length/2)));
  let index=0;
  for(const op of ops){if(op.kind!=='ok')break;index++;}
  const offset=Math.min(index,parts.length-size);
  return {...q,type:'gaps',gaps:[{line:q.at,before:parts.slice(0,offset).join(' '),after:parts.slice(offset+size).join(' ')}],
    refs:[parts.slice(offset,offset+size).join(' ')],retry:true};
}
function retryQuestion(q){return {...q,retry:true};}
function lineAfterGaps(q){return {...makeQuestion(q),retry:true,afterGaps:true};}
function schedule(c,q,r,drafts,now){
  if(q.type!=='gaps' && !r.errors){c.recalled=true;c.repair=false;}
  // Immediate repairs provide practice. Keep the review date set by the first attempt.
  if(q.retry || q.type==='gaps')return;
  const first=c.tries===0,previous=c.interval||3*MINUTE;
  c.tries++;
  c.accuracy=r.accuracy;
  c.interval=Math.round(first ? MINUTE*(1+3*c.accuracy) : Math.max(MINUTE,Math.min(120*MINUTE,previous*(0.45+2.2*c.accuracy*c.accuracy))));
  c.due=now+c.interval;
}
