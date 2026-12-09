// Public records are built from an allowlist. Typed words and local dates stay in the backup.
const reversibleSteps=new Set(['hide','check','advance','defer','stanza-fill','stanza-check','stanza-next','submit','daily-submit','daily-next','daily-finish']);
const eventTypes=['start','undo','prompt','hide','practice-answer','pause','resume','recovered-paused','defer','exam-start','exam-answer','typo-adjustment','daily-answer','restore','scheduler-update','scoring-update','trial-start','trial-end','recall-typo','play-recording','oral-answer','dictation-answer','prompt-format','quatrain-start','quatrain-answer'];
const questionTypes=['opening','continue','gaps','whole','section'];
const reasons=['due','new-line','new-speech','assemble','consolidate','retry','gap-help','full-line','line-repair','section'];
const numericFields=['n','line','studyMs','elapsedMs','accuracy','errors','insertions','omissions','substitutions','referenceWords','reviewInMs','operation','grade','gapStart','gapLength','gapRound','span','answerEvent','adjustedAccuracy'];
function publicEvent(event){
  const out={type:event.type};
  if(!eventTypes.includes(out.type))throw Error('Unknown event');
  if(['scheduler-update','scoring-update'].includes(event.type)&&['1.0.0','1.0.1','1.1.0','1.1.1','1.1.2','1.1.3'].includes(event.previousRelease))out.previousRelease=event.previousRelease;
  for(const k of numericFields)if(Number.isFinite(event[k]))out[k]=event[k];
  if(event.type==='undo'&&reversibleSteps.has(event.undoneStep))out.undoneStep=event.undoneStep;
  if(questionTypes.includes(event.question))out.question=event.question;
  if(reasons.includes(event.reason))out.reason=event.reason;
  for(const k of ['assisted','retry','forgiven','skipped','selfExact','wholeAnswer'])if(typeof event[k]==='boolean')out[k]=event[k];
  return out;
}
function storedAligner(entry){
  if(entry?.scoring==='verse-v3')return align;
  if(entry?.scoring==='verse-v2')return alignPreviousVerse;
  return alignOriginal;
}
function scores(r){
  return {n:r.n,scoring:['verse-v2','verse-v3'].includes(r.scoring)?r.scoring:'words-v1',referenceWords:r.total,errors:r.errors,rawAccuracy:r.accuracy,
    markedCorrect:r.markedCorrect===true,forgivenTypos:r.forgiven.length,accuracy:adjusted(r),skipped:r.skipped};
}
function publicReport(){
  const finished=s.phase==='results'||s.phase.startsWith('daily');
  const summary=finished?{
    equivalentSonnets:s.exam.reduce((sum,r)=>sum+adjusted(r),0),
    perfect:s.exam.filter(r=>!r.skipped&&adjusted(r)===1).length,
    wordWeightedAccuracy:s.exam.reduce((sum,r)=>sum+r.total*adjusted(r),0)/s.exam.reduce((sum,r)=>sum+r.total,0)
  }:null;
  if(summary&&collection){summary[isPlay()?'equivalentSpeeches':'equivalentPoems']=summary.equivalentSonnets;delete summary.equivalentSonnets;}
  return {release:RELEASE,edition:isPlay()?'Play rehearsal':collection?'Custom poetry':'Shakespeare’s Sonnets, Gutenberg 1041',studyBudgetMs:s.continued?null:BUDGET,studyMs:s.used,...(s.continued?{mode:'continued-practice'}:{}),
    longlist:s.list,studySeed:s.studySeed,studyOrder:s.order,testSeed:s.examSeed,testOrder:s.examOrder,
    events:s.events.map(publicEvent),summary,listeningTrial:trialReport(),quatrainTrial:s.continued?null:quatrainReport(),results:finished?s.exam.map(scores):[]};
}
function eventCsv(){
  const rows=publicReport().events,keys=['type',...numericFields,'undoneStep','question','reason','assisted','retry','forgiven','skipped','selfExact','wholeAnswer'];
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
  const mode=s.continued?'continued':collection?'collection':'experiment';
  const stamp=new Date().toISOString().replace(/:/g,'-').slice(0,19)+'Z';
  downloadFile('verse-'+mode+'-private-backup-'+stamp+'.json',{format:'verse-private-v1',collection,session:snapshot});
}
function validatedBackup(data){
  const t=data?.session, fail=()=>{throw Error('Invalid or incompatible backup');};
  if(data?.format!=='verse-private-v1'||!t||!['1.0.0','1.0.1','1.1.0','1.1.1','1.1.2','1.1.3','1.1.4','1.2.0','1.3.0','1.4.0','1.4.1','1.4.2','1.4.3','1.4.4','1.5.0','1.5.1','1.5.2','1.5.3','1.5.4','1.6.0','1.7.0','1.8.0','1.8.1','1.8.2','1.8.3',RELEASE].includes(t.version))fail();
  if(JSON.stringify(data.collection??null)!==JSON.stringify(collection))fail();
  if(t.continued!==undefined&&t.continued!==true)fail();
  if(t.continued&&(collection||!Array.isArray(t.list)||!t.list.length||t.list.length>LONGLIST.length||!['read','answer','feedback'].includes(t.phase)))fail();
  const count=t.continued?t.list.length:LONGLIST.length;
  const uniqueList=list=>Array.isArray(list)&&list.length===count&&new Set(list).size===count&&list.every(n=>Number.isInteger(n)&&Object.hasOwn(POEMS,n));
  if(!uniqueList(t.list)||!['intro','read','answer','feedback','exam','results','daily','daily-feedback'].includes(t.phase))fail();
  const permutation=list=>uniqueList(list)&&list.every(n=>t.list.includes(n));
  if(!Array.isArray(t.order)||!Array.isArray(t.examOrder))fail();
  if(t.phase!=='intro'&&(!permutation(t.order)||!Number.isInteger(t.studySeed)))fail();
  const testing=['exam','results','daily','daily-feedback'].includes(t.phase);
  if(testing&&(!permutation(t.examOrder)||!Number.isInteger(t.examSeed)))fail();
  const number=x=>Number.isFinite(x)&&x>=0;
  if(!number(t.used)||(!t.continued&&t.used>BUDGET)||!number(t.streak)||!number(t.lineCost))fail();
  if(t.phase!=='intro'&&!number(t.started))fail();
  const card=c=>c&&t.list.includes(c.n)&&Number.isInteger(c.at)&&c.at>=-1&&c.at<POEMS[c.n].length&&(c.section===true?[2,4].includes(c.span)&&c.at>=0&&c.at+c.span<=POEMS[c.n].length:!c.section&&(c.span===undefined||c.span===1||c.span===2&&c.at>=0&&c.at+2<=POEMS[c.n].length));
  if(!Array.isArray(t.cards)||!t.cards.every(c=>card(c)&&[c.interval,c.due,c.tries,c.accuracy].every(number)))fail();
  const inStudy=['read','answer','feedback'].includes(t.phase);
  if(inStudy){
    const q=t.q;
    if(!card(q)||!t.cards.some(c=>matchesCard(c,q))||q.k!==newCard(q.n,q.at).k||!questionTypes.includes(q.type))fail();
    if(q.type==='gaps'){
      if(q.at<0||!Array.isArray(q.gaps)||q.gaps.length!==1||!Array.isArray(q.refs)||q.refs.length!==1)fail();
      const g=q.gaps[0];
      if([g.before,q.refs[0],g.after].filter(Boolean).join(' ').replace(/\s+/g,' ')!==passageText(q).replace(/\s+/g,' '))fail();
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
    const score=result([POEMS[r.n].join('\n')],[r.answer],storedAligner(r));
    if(!Array.isArray(r.forgiven)||new Set(r.forgiven).size!==r.forgiven.length||!r.forgiven.every(j=>Number.isInteger(j)&&score.ops[j]?.kind==='replace'))fail();
    return {...score,n:r.n,answer:r.answer,skipped:!r.answer.trim(),markedCorrect:!!r.answer.trim()&&r.markedCorrect===true,forgiven:r.forgiven};
  });
  if(t.phase==='feedback')t.attempt=result(t.q.refs,t.drafts,storedAligner(t.attempt));
  if(!Array.isArray(t.daily)||!t.daily.every(d=>t.list.includes(d.n)&&number(d.due)&&d.card&&Number.isFinite(new Date(d.card.due).getTime())))fail();
  if(t.phase.startsWith('daily')&&!t.daily.some(d=>d.n===t.dailyN))fail();
  if(t.phase==='daily-feedback')t.dailyScore=result([POEMS[t.dailyN].join('\n')],t.drafts,storedAligner(t.dailyScore));
  if(!Array.isArray(t.events))fail();
  if(t.trial){
    const a=t.trial.assignments;
    if((t.trial.endedAtStudyMs!==undefined&&(!number(t.trial.endedAtStudyMs)||t.trial.endedAtStudyMs>t.used))||collection||!Number.isInteger(t.trial.seed)||!Array.isArray(a)||![2,4].includes(a.length)||new Set(a.map(x=>x.n)).size!==a.length||!a.every(x=>RECORDED.includes(x.n)&&['typing','listening'].includes(x.method)&&number(x.studyMs))||a.filter(x=>x.method==='typing').length!==a.length/2)fail();
  }
  if(!validQuatrains(t))fail();
  if(t.audioStage && !['dictate','dictated','type','compare'].includes(t.audioStage))fail();
  const validReview=r=>r&&(r.markedCorrect===undefined||typeof r.markedCorrect==='boolean')&&Array.isArray(r.forgiven)&&r.forgiven.every(i=>Number.isInteger(i)&&i>=0)&&
    new Set(r.forgiven).size===r.forgiven.length;
  if(t.typos){
    const r=t.typos;
    if(!validReview(r)||r.before&&!number(r.time))fail();
    if(t.phase==='feedback'){
      if(r.before&&(!card(r.before)||!matchesCard(r.before,t.q)||![r.before.tries,r.before.interval,r.before.due,r.before.accuracy].every(number)))fail();
      if(!r.forgiven.every(i=>t.drafts[0].trim()&&t.attempt.ops[i]&&t.attempt.ops[i].kind!=='ok'))fail();
      if(r.previousFlags)r.previousFlags={recalled:!!r.previousFlags.recalled,repair:!!r.previousFlags.repair,needsCheck:!!r.previousFlags.needsCheck};
    }else if(t.phase==='daily-feedback'){
      if(r.before&&(!Number.isFinite(new Date(r.before.due).getTime())||!number(r.before.reps)))fail();
      if(!r.forgiven.every(i=>t.drafts[0].trim()&&t.dailyScore.ops[i]&&t.dailyScore.ops[i].kind!=='ok'))fail();
    }else delete t.typos;
  }
  if(t.stanzaTask?.typos&&!validReview(t.stanzaTask.typos))fail();
  t.events=t.events.map(publicEvent);
  t.timer=null;t.paused=inStudy;
  return t;
}
