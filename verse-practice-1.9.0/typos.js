// The original alignment remains available for audit and for undo.
function withTypoCredit(raw,forgiven=[],offset=0){
  if(!forgiven.length)return raw;
  const ops=raw.ops.flatMap((op,i)=>{
    if(!forgiven.includes(offset+i)||op.kind==='ok')return [op];
    return op.expected?[{kind:'ok',expected:op.expected}]:[];
  });
  const errors=ops.filter(op=>op.kind!=='ok').length;
  return {...raw,ops,errors,accuracy:Math.max(0,1-errors/Math.max(1,raw.total))};
}
function typoContext(){
  if(s.paused)return null;
  const t=s.stanzaTask;
  if(study()&&t){
    if(t.stage!=='feedback')return null;
    const gaps=taskGaps(t);
    return {owner:t,type:'quatrain-answer',n:s.q.n,parts:t.pending.map(i=>({draft:t.drafts[i],raw:result([gaps[i].phrase],[t.drafts[i]])}))};
  }
  if(s.phase==='feedback')return {owner:s,type:'practice-answer',n:s.q.n,parts:[{draft:s.drafts[0],raw:s.attempt}]};
  if(s.phase==='daily-feedback')return {owner:s,type:'daily-answer',n:s.dailyN,parts:[{draft:s.drafts[0],raw:s.dailyScore}]};
  return null;
}
function practiceCredit(raw,review,offset=0){
  if(!review?.markedCorrect)return withTypoCredit(raw,review?.forgiven,offset);
  const ops=raw.ops.filter(op=>op.expected).map(op=>({kind:'ok',expected:op.expected}));
  return {...raw,ops,errors:0,accuracy:1};
}
function typoControls(){
  const ctx=typoContext();
  if(!ctx||!ctx.parts.some(p=>p.raw.errors))return '';
  return controls(action('practice-typo',ctx.owner.typos?.markedCorrect?'Undo override (T)':'Mark answer correct (T)'));
}
function typoShortcut(){
  const button=page.querySelector('[data-action="practice-typo"]');
  if(!button)return false;
  button.click();return true;
}
function togglePracticeTypo(){
  const ctx=typoContext();
  if(!ctx||!ctx.parts.some(p=>p.raw.errors))return;
  const review=ctx.owner.typos??={forgiven:[]};
  review.markedCorrect=!review.markedCorrect;
  const raw=ctx.parts.reduce((all,p)=>({ops:all.ops.concat(p.raw.ops),total:all.total+p.raw.total,errors:all.errors+p.raw.errors}),{ops:[],errors:0,total:0});
  raw.accuracy=Math.max(0,1-raw.errors/Math.max(1,raw.total));
  const score=practiceCredit(raw,review);
  const answer=s.events.findLastIndex(e=>e.type===ctx.type&&e.n===ctx.n);
  const changes={};
  if(ctx.type==='practice-answer'){
    const q=s.q,c=s.cards.find(c=>matchesCard(c,q));
    if(review.before){
      const updated={...review.before};
      schedule(updated,q,score,s.drafts,review.time);
      s.cards[s.cards.indexOf(c)]=updated;
      changes.reviewInMs=Math.max(0,updated.due-review.time);
    }else{
      // Earlier versions saved the post-answer card only. Preserve its review date.
      review.previousFlags??={recalled:!!c.recalled,repair:!!c.repair,needsCheck:!!c.needsCheck};
      Object.assign(c,review.previousFlags);
      if(!score.errors&&q.type!=='gaps'){c.recalled=true;c.repair=false;}
      if(q.type==='whole'&&score.accuracy>=.70)c.needsCheck=false;
    }
  }else if(ctx.type==='daily-answer'&&review.before){
    const item=s.daily.find(d=>d.n===s.dailyN);
    changes.grade=scheduleDaily(item,review.before,score,review.time);
    changes.reviewInMs=item.due-review.time;
  }
  if(answer>=0)s.events[answer].adjustedAccuracy=score.accuracy;
  log('recall-typo',{...answerStats(score,ctx.n,false),answerEvent:answer,wholeAnswer:true,forgiven:review.markedCorrect,...changes});
  render();
}
