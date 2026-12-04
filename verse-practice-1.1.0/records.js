// Public records are built from an allowlist. Typed words and local dates stay in the backup.
const eventTypes=['start','prompt','hide','practice-answer','pause','resume','recovered-paused','defer','exam-start','exam-answer','typo-adjustment','daily-answer','restore'];
const questionTypes=['opening','continue','gaps','whole'];
const reasons=['due','new-line','assemble','consolidate','retry','gap-help','full-line','line-repair'];
const numericFields=['n','line','studyMs','elapsedMs','accuracy','errors','insertions','omissions','substitutions','referenceWords','reviewInMs','operation','grade','gapStart','gapLength'];
function publicEvent(event){
  const out={type:event.type};
  if(!eventTypes.includes(out.type))throw Error('Unknown event');
  for(const k of numericFields)if(Number.isFinite(event[k]))out[k]=event[k];
  if(questionTypes.includes(event.question))out.question=event.question;
  if(reasons.includes(event.reason))out.reason=event.reason;
  for(const k of ['assisted','retry','forgiven','skipped'])if(typeof event[k]==='boolean')out[k]=event[k];
  return out;
}
function scores(r){
  return {n:r.n,referenceWords:r.total,errors:r.errors,rawAccuracy:r.accuracy,
    forgivenTypos:r.forgiven.length,accuracy:adjusted(r),skipped:r.skipped};
}
function publicReport(){
  const finished=s.phase==='results'||s.phase.startsWith('daily');
  const summary=finished?{
    equivalentSonnets:s.exam.reduce((sum,r)=>sum+adjusted(r),0),
    perfect:s.exam.filter(r=>!r.skipped&&adjusted(r)===1).length,
    wordWeightedAccuracy:s.exam.reduce((sum,r)=>sum+r.total*adjusted(r),0)/s.exam.reduce((sum,r)=>sum+r.total,0)
  }:null;
  if(summary&&collection){summary.equivalentPoems=summary.equivalentSonnets;delete summary.equivalentSonnets;}
  return {release:RELEASE,edition:collection?'Custom poetry':'Shakespeare’s Sonnets, Gutenberg 1041',studyBudgetMs:BUDGET,studyMs:s.used,
    longlist:s.list,studySeed:s.studySeed,studyOrder:s.order,testSeed:s.examSeed,testOrder:s.examOrder,
    events:s.events.map(publicEvent),summary,results:finished?s.exam.map(scores):[]};
}
function eventCsv(){
  const rows=publicReport().events,keys=['type',...numericFields,'question','reason','assisted','retry','forgiven','skipped'];
  return [keys.join(','),...rows.map(row=>keys.map(k=>row[k]??'').join(','))].join('\r\n')+'\r\n';
}
function downloadFile(name,data,mime='application/json'){
  const body=mime==='application/json'?JSON.stringify(data,null,2):data;
  const url=URL.createObjectURL(new Blob([body],{type:mime}));
  const a=document.createElement('a');a.href=url;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function backup(){
  account();const snapshot={...s,timer:null,paused:study()||s.paused};
  downloadFile('verse-private-backup.json',{format:'verse-private-v1',collection,session:snapshot});
}
function validatedBackup(data){
  const t=data?.session, fail=()=>{throw Error('Invalid or incompatible backup');};
  if(data?.format!=='verse-private-v1'||!t||!['1.0.0','1.0.1',RELEASE].includes(t.version))fail();
  if(JSON.stringify(data.collection??null)!==JSON.stringify(collection))fail();
  const count=LONGLIST.length;
  const uniqueList=list=>Array.isArray(list)&&list.length===count&&new Set(list).size===30&&list.every(n=>Number.isInteger(n)&&Object.hasOwn(POEMS,n));
  if(!uniqueList(t.list)||!['intro','read','answer','feedback','exam','results','daily','daily-feedback'].includes(t.phase))fail();
  const permutation=list=>uniqueList(list)&&list.every(n=>t.list.includes(n));
  if(!Array.isArray(t.order)||!Array.isArray(t.examOrder))fail();
  if(t.phase!=='intro'&&(!permutation(t.order)||!Number.isInteger(t.studySeed)))fail();
  const testing=['exam','results','daily','daily-feedback'].includes(t.phase);
  if(testing&&(!permutation(t.examOrder)||!Number.isInteger(t.examSeed)))fail();
  const number=x=>Number.isFinite(x)&&x>=0;
  if(!number(t.used)||t.used>BUDGET||!number(t.streak)||!number(t.lineCost))fail();
  if(t.phase!=='intro'&&!number(t.started))fail();
  const card=c=>c&&t.list.includes(c.n)&&Number.isInteger(c.at)&&c.at>=-1&&c.at<POEMS[c.n].length;
  if(!Array.isArray(t.cards)||!t.cards.every(c=>card(c)&&[c.interval,c.due,c.tries,c.accuracy].every(number)))fail();
  const inStudy=['read','answer','feedback'].includes(t.phase);
  if(inStudy){
    const q=t.q;
    if(!card(q)||!t.cards.some(c=>c.n===q.n&&c.at===q.at)||q.k!==newCard(q.n,q.at).k||!questionTypes.includes(q.type))fail();
    if(q.type==='gaps'){
      if(q.at<0||!Array.isArray(q.gaps)||q.gaps.length!==1||!Array.isArray(q.refs)||q.refs.length!==1)fail();
      const g=q.gaps[0];
      if([g.before,q.refs[0],g.after].filter(Boolean).join(' ')!==POEMS[q.n][q.at])fail();
    }else{
      const ref=makeQuestion(q);
      if(q.type!==ref.type||q.cue!==ref.cue||JSON.stringify(ref.refs)!==JSON.stringify(q.refs))fail();
    }
  }
  if(!Array.isArray(t.drafts)||!t.drafts.every(d=>typeof d==='string'&&d.length<=12000))fail();
  if(!Array.isArray(t.exam)||t.exam.length>count||t.examIndex!==t.exam.length||(!testing&&t.exam.length))fail();
  if(t.phase==='exam'&&t.examIndex>=count||testing&&t.phase!=='exam'&&t.examIndex!==count)fail();
  t.exam=t.exam.map((r,i)=>{
    if(r.n!==t.examOrder[i]||typeof r.answer!=='string'||r.answer.length>12000)fail();
    const score=result([POEMS[r.n].join('\n')],[r.answer]);
    if(!Array.isArray(r.forgiven)||new Set(r.forgiven).size!==r.forgiven.length||!r.forgiven.every(j=>Number.isInteger(j)&&score.ops[j]?.kind==='replace'))fail();
    return {...score,n:r.n,answer:r.answer,skipped:!r.answer.trim(),forgiven:r.forgiven};
  });
  if(t.phase==='feedback')t.attempt=result(t.q.refs,t.drafts);
  if(!Array.isArray(t.daily)||!t.daily.every(d=>t.list.includes(d.n)&&number(d.due)&&d.card&&Number.isFinite(new Date(d.card.due).getTime())))fail();
  if(t.phase.startsWith('daily')&&!t.daily.some(d=>d.n===t.dailyN))fail();
  if(t.phase==='daily-feedback')t.dailyScore=result([POEMS[t.dailyN].join('\n')],t.drafts);
  if(!Array.isArray(t.events))fail();
  t.events=t.events.map(publicEvent);
  t.timer=null;t.paused=inStudy;
  return t;
}
