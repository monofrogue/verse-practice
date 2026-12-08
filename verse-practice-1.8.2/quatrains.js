// The comparison uses the first four poems in the learner's existing study order.
function quatrainGroups(){
  const seen=new Set(s.cards.map(c=>c.n));
  return {
    baseline:s.order.filter(n=>seen.has(n)).slice(0,4),
    practice:s.order.filter(n=>!seen.has(n)).slice(0,2)
  };
}
function quatrainControls(){
  if(collection||!s.paused||s.quatrains)return '';
  const {baseline,practice}=quatrainGroups();
  if(baseline.length!==4||!practice.length)return '';
  return '<details><summary>Try quatrain gaps</summary><p>Use Sonnets '+baseline.join(', ')+' as your comparison. The next '+(practice.length===1?'eligible new sonnet starts':'two eligible new sonnets start')+' each stanza with phrase gaps before ordinary recall.</p>'+controls(action('quatrain-start','Enable quatrain gaps'))+'</details>';
}
function stanzaGaps(n,k,round,legacy=false,seed=s.studySeed,repairs=[]){
  const [start,end]=poemRanges(n)[k];
  return POEMS[n].slice(start,end).map((line,i)=>{
    const parts=line.trim().split(/\s+/);
    // Older sessions started with a phrase. Keep its exact position and wording.
    const first=legacy?Math.min(3,Math.max(1,Math.floor(parts.length/3))):1;
    const positions=Array.from({length:parts.length-first+1},(_,j)=>j);
    const anchor=repairs.find(r=>r.at===start+i)?.word??shuffle(positions,(seed+n*31+(start+i)*997)>>>0)[0];
    const size=Math.min(Math.max(1,parts.length-1),first+round-1);
    const offset=Math.max(0,Math.min(parts.length-size,anchor-Math.floor((size-first)/2)));
    return {before:parts.slice(0,offset).join(' '),phrase:parts.slice(offset,offset+size).join(' '),after:parts.slice(offset+size).join(' '),canGrow:size<parts.length-1};
  });
}
function taskGaps(t){
  return stanzaGaps(s.q.n,t.k,t.round,t.legacy,s.studySeed,t.repairs);
}
// Use reference-token positions so omitted lines, inserted words and hyphenated words
// point to the same printed words that the scorer evaluated.
function missedLineWords(q,ops){
  const positions=[];
  for(let at=q.at;at<q.at+(q.span||1);at++){
    const parts=POEMS[q.n][at].trim().split(/\s+/);
    parts.forEach((part,word)=>{
      for(const token of verseTokens(part,verseKey))positions.push({at,word});
    });
  }
  const missed=new Map();
  let cursor=0;
  for(const op of ops){
    const position=positions[Math.min(cursor,positions.length-1)];
    if(op.kind!=='ok'&&!missed.has(position.at))missed.set(position.at,position);
    if(op.expected)cursor++;
  }
  return [...missed.values()];
}
function beginGapRepair(score){
  delete s.typos;
  const repairs=missedLineWords(s.q,score.ops);
  const k=newCard(s.q.n,repairs[0].at).k;
  s.phase='answer';s.drafts=s.q.refs.map(()=>'');
  startLastGap(k,repairs);render();
}
function startLastGap(k,repairs){
  const [start,end]=poemRanges(s.q.n)[k];
  const sizes=repairs.filter(r=>r.at>=start&&r.at<end).map(r=>POEMS[s.q.n][r.at].trim().split(/\s+/).length-1);
  startGapRound(k,Math.max(1,...sizes),false,'fill',repairs);
}
function roundCanGrow(t,gaps){
  return gaps.some((g,i)=>g.canGrow&&(!t.repairs||t.repairs.some(r=>r.at===poemRanges(s.q.n)[t.k][0]+i)));
}
function startGapRound(k,round,legacy,stage,repairs){
  const gaps=stanzaGaps(s.q.n,k,round,legacy);
  const [start,end]=poemRanges(s.q.n)[k];
  const pending=repairs?repairs.filter(r=>r.at>=start&&r.at<end).map(r=>r.at-start):gaps.map((_,i)=>i);
  s.stanzaTask={k,round,legacy,stage,repairs,drafts:gaps.map(()=>''),pending};
}
function prepareQuatrain(){
  const q=s.q,trial=s.quatrains;
  if(!q||q.section||q.at<0||!trial?.practice.includes(q.n)||s.stanzaTask)return;
  if(s.phase==='read')s.phase='answer';
  const previous=trial.shortRounds?.[q.n]||[];
  const k=poemRanges(q.n).findIndex(([a,b],i)=>a<q.at+(q.span||1)&&b>q.at&&!trial.done[q.n].includes(i)&&(s.introducing||previous.includes(i)));
  if(k<0)return;
  const resume=previous.includes(k);
  startGapRound(k,resume?2:1,resume,resume?'fill':'read');
}
function upgradeQuatrainGaps(){
  if(!s.quatrains||!study())return;
  const trial=s.quatrains;
  trial.shortRounds={};
  for(const n of trial.practice){
    if(s.cards.some(c=>c.n===n&&c.at===-1))continue;
    const span=promptSpan(s,n);
    const unfinished=trial.done[n].filter(k=>{
      const [start,end]=poemRanges(n)[k];
      for(let at=start;at<Math.min(end,POEMS[n].length-span+1);at++){
        if(!s.cards.some(c=>c.n===n&&c.at===at&&c.recalled))return true;
      }
      return false;
    });
    trial.shortRounds[n]=unfinished;
    trial.done[n]=trial.done[n].filter(k=>!unfinished.includes(k));
  }
  if(s.stanzaTask){
    s.stanzaTask.round=1;s.stanzaTask.legacy=s.stanzaTask.stage!=='read';
  }else prepareQuatrain();
}
function stanzaScreen(){
  const q=s.q,t=s.stanzaTask,gaps=taskGaps(t);
  const [start,end]=poemRanges(q.n)[t.k];
  const name=end-start===2?'couplet':'quatrain';
  let html=title('Lines '+(start+1)+'–'+end+' · '+(t.repairs?'Line repair':name)+(t.stage==='read'?'':t.repairs?' · Cued recall':' · Round '+t.round),esc(poemTitle(q.n)));
  if(t.stage==='read'){
    if(q.cue&&q.at-1<start)html+=tag('Recall cue')+quote(q.cue);
    return html+quote(POEMS[q.n].slice(start,end).join('\n'))+controls(action('stanza-fill','Hide phrases',true));
  }
  const checking=t.stage==='feedback';
  const checked=checking?stanzaScores(t,gaps):new Map();
  const lines=gaps.map((g,i)=>{
    let middle=esc(g.phrase);
    if(t.pending.includes(i)){
      if(checking)middle=feedbackOps(checked.get(i).ops);
      else middle='<input class="blank" data-stanza="'+i+'" aria-label="Missing phrase on line '+(start+i+1)+'" maxlength="300" autocomplete="off" spellcheck="false" value="'+esc(t.drafts[i])+'">';
    }
    return [esc(g.before),middle,esc(g.after)].filter(Boolean).join(' ');
  });
  html+='<div class="quote">'+lines.join('\n')+'</div>';
  if(!checking)return html+controls(action('stanza-check','Check phrases',true))+hint('Tab moves between gaps. Enter checks all visible gaps.');
  const missed=missedPhrases();
  return html+'<p>'+ (missed.length?missed.length+' of '+t.pending.length+' phrases to retry.':'All phrases recalled.')+'</p>'+controls(action('stanza-next',missed.length?'Retry missed phrases':roundCanGrow(t,gaps)?'Widen the gaps':t.repairs?.some(r=>r.at>=end)?'Repair next line':'Continue to recall',true));
}
function stanzaScores(t,gaps){
  const scores=new Map();let offset=0;
  for(const i of t.pending){
    const raw=result([gaps[i].phrase],[t.drafts[i]]);
    scores.set(i,practiceCredit(raw,t.typos,offset));offset+=raw.ops.length;
  }
  return scores;
}
function missedPhrases(){
  const t=s.stanzaTask,gaps=taskGaps(t);
  const scores=stanzaScores(t,gaps);return t.pending.filter(i=>scores.get(i).errors>0);
}
function stanzaAction(id){
  if(id==='quatrain-start'&&!collection&&s.paused&&!s.quatrains){
    const groups=quatrainGroups();
    if(groups.baseline.length===4&&groups.practice.length){
      s.quatrains={...groups,done:Object.fromEntries(groups.practice.map(n=>[n,[]]))};
      log('quatrain-start');render();
    }
    return true;
  }
  const t=s.stanzaTask;
  if(!t||s.paused||!study())return false;
  if(id==='stanza-fill'&&t.stage==='read')t.stage='fill';
  else if(id==='stanza-check'&&t.stage==='fill'){
    const gaps=taskGaps(t);
    const r=result(t.pending.map(i=>gaps[i].phrase),t.pending.map(i=>t.drafts[i]));
    log('quatrain-answer',{...answerStats(r,s.q.n,t.pending.every(i=>!t.drafts[i].trim())),line:poemRanges(s.q.n)[t.k][0]+1+(t.repairs?t.pending[0]:0),gapRound:t.round,assisted:true,retry:!!(t.repairs||t.retry),reason:t.repairs?'line-repair':undefined});
    t.typos={forgiven:[]};t.stage='feedback';
  }else if(id==='stanza-next'&&t.stage==='feedback'){
    const missed=missedPhrases();
    if(missed.length){
      delete t.typos;t.pending=missed;t.retry=true;t.stage='fill';
      for(const i of missed)t.drafts[i]='';
    }else if(roundCanGrow(t,taskGaps(t))){
      if(t.repairs)startLastGap(t.k,t.repairs);
      else startGapRound(t.k,t.round+1,t.legacy,'fill');
    }else if(t.repairs){
      const remaining=t.repairs.filter(r=>r.at>=poemRanges(s.q.n)[t.k][1]);
      if(remaining.length)startLastGap(newCard(s.q.n,remaining[0].at).k,remaining);
      else{
        s.stanzaTask=null;
        followUp(lineAfterGaps(s.q),'full-line');return true;
      }
    }else{
      s.quatrains.done[s.q.n].push(t.k);s.stanzaTask=null;prepareQuatrain();
    }
  }else return false;
  render();return true;
}
function quatrainReport(){
  const trial=s.quatrains;
  if(!trial)return null;
  const durations=new Map();
  const firstWhole=new Map();
  let current=null,last=0;
  for(const e of s.events){
    if(!Number.isFinite(e.studyMs))continue;
    if(current!==null)durations.set(current,(durations.get(current)||0)+Math.max(0,e.studyMs-last));
    last=e.studyMs;
    if(e.type==='prompt')current=e.n;
    if(e.type==='exam-start')current=null;
    if(e.type==='practice-answer'&&e.question==='whole'&&!firstWhole.has(e.n)){
      firstWhole.set(e.n,{accuracy:e.adjustedAccuracy??e.accuracy,studyMs:durations.get(e.n)||0});
    }
  }
  const finished=s.phase==='results'||s.phase.startsWith('daily');
  return [...trial.baseline,...trial.practice].map(n=>{
    const final=finished&&s.exam.find(r=>r.n===n);
    return {n,method:trial.baseline.includes(n)?'earlier practice':'quatrain gaps',span:promptSpan(s,n),
      introduced:s.cards.some(c=>c.n===n),firstWholeAccuracy:firstWhole.get(n)?.accuracy??null,
      studyMsToFirstWhole:firstWhole.get(n)?.studyMs??null,finalAccuracy:final?adjusted(final):null};
  });
}
function quatrainResults(){
  if(!s.quatrains)return '';
  const percent=value=>value===null?'Pending':(value*100).toFixed(1)+'%';
  const rows=quatrainReport().filter(a=>a.introduced).map(a=>'<tr><td>'+a.n+'</td><td>'+a.method+'</td><td>'+(a.studyMsToFirstWhole===null?'Pending':(a.studyMsToFirstWhole/MINUTE).toFixed(1))+'</td><td>'+percent(a.firstWholeAccuracy)+'</td><td>'+percent(a.finalAccuracy)+'</td></tr>');
  return '<h2>Quatrain gap comparison</h2><p>Four earlier sonnets and '+(s.quatrains.practice.length===1?'one new sonnet':'two new sonnets')+'. Minutes count active practice on each poem through its first typed whole recall.</p><table><thead><tr><th>Sonnet</th><th>Practice</th><th>Minutes</th><th>First whole recall</th><th>Blind test</th></tr></thead><tbody>'+rows.join('')+'</tbody></table>';
}
function validQuatrains(t){
  const trial=t.quatrains,task=t.stanzaTask;
  if(!trial)return !task;
  if(collection||!Array.isArray(trial.baseline)||trial.baseline.length!==(t.continued?0:4)||!Array.isArray(trial.practice)||![1,2].includes(trial.practice.length)||!trial.done)return false;
  const numbers=[...trial.baseline,...trial.practice];
  if(new Set(numbers).size!==numbers.length||!numbers.every(n=>t.list.includes(n))||!trial.baseline.every(n=>t.cards.some(c=>c.n===n)))return false;
  if(!trial.practice.every(n=>Array.isArray(trial.done[n])&&new Set(trial.done[n]).size===trial.done[n].length&&trial.done[n].every(k=>Number.isInteger(k)&&poemRanges(n)[k])))return false;
  if(trial.shortRounds&&!trial.practice.every(n=>trial.shortRounds[n]===undefined||
    Array.isArray(trial.shortRounds[n])&&trial.shortRounds[n].every(k=>Number.isInteger(k)&&poemRanges(n)[k])))return false;
  if(!task)return true;
  const q=t.q;
  if(!['answer','feedback'].includes(t.phase)||!trial.practice.includes(q?.n)||!Number.isInteger(task.k)||(!task.repairs&&trial.done[q.n].includes(task.k)))return false;
  const range=poemRanges(q.n)[task.k];
  if(!range||range[0]>=q.at+(q.span||1)||range[1]<=q.at)return false;
  if(task.repairs!==undefined){
    const rs=task.repairs;
    if(!Array.isArray(rs)||!rs.length||rs.length>(q.span||1)||!['continue','opening','section'].includes(q.type)||task.stage==='read')return false;
    if(!rs.every((r,i)=>r&&Number.isInteger(r.at)&&r.at>=q.at&&r.at<q.at+(q.span||1)&&(!i||rs[i-1].at<r.at)&&
      Number.isInteger(r.word)&&r.word>=0&&r.word<POEMS[q.n][r.at].trim().split(/\s+/).length))return false;
    if(rs[0].at<range[0]||rs[0].at>=range[1]||!Array.isArray(task.pending)||!task.pending.every(i=>rs.some(r=>r.at===range[0]+i)))return false;
  }
  if(task.round===undefined){
    if(!['1.4.0','1.4.1'].includes(t.version))return false;
  }else if(!Number.isInteger(task.round)||task.round<1||task.round>Math.max(...POEMS[q.n].slice(...range).map(l=>l.trim().split(/\s+/).length-1))||typeof task.legacy!=='boolean')return false;
  const count=range[1]-range[0];
  return ['read','fill','feedback'].includes(task.stage)&&Array.isArray(task.drafts)&&task.drafts.length===count&&task.drafts.every(d=>typeof d==='string'&&d.length<=300)&&Array.isArray(task.pending)&&task.pending.length>0&&new Set(task.pending).size===task.pending.length&&task.pending.every(i=>Number.isInteger(i)&&i>=0&&i<count);
}
