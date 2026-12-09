'use strict';
let key=experimentKey;
const page=document.querySelector('#page'),side=document.querySelector('#side');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const action=(id,label,primary=false)=>'<button type="button" data-action="'+id+'" class="'+(primary?'primary':'')+'">'+label+'</button>';
const tag=s=>'<div class="eyebrow">'+s+'</div>';
const hint=s=>'<p class="hint">'+s+'</p>';
const title=(label,heading)=>tag(label)+'<h1>'+heading+'</h1>';
const controls=(...buttons)=>'<div class="controls">'+buttons.join('')+'</div>';
const quote=s=>'<div class="quote">'+esc(s)+'</div>';
const study=()=>['read','answer','feedback'].includes(s.phase);
function storageWarning(){document.querySelector('#storage-error').textContent='Local saving is unavailable. Keep this window open and export your log.';}
let s=fresh();
let lastStep=null;
function rememberStep(id){
  // The event log grows throughout the day. Only its new entries belong to this step.
  const {events,...state}=s;
  lastStep={id,state:structuredClone(state),eventCount:events.length};
}
function undoStep(){
  if(!lastStep||s.paused)return;
  const {state,eventCount,id}=lastStep;
  const events=s.events.slice(0,eventCount);
  for(const e of s.events.slice(eventCount)){
    if(e.type==='pause'||e.type==='resume')events.push(e);
  }
  // Time spent since submission still counts towards the study budget.
  const {used,timer}=s;
  s={...state,events,used,timer};
  lastStep=null;
  log('undo',{undoneStep:id});
  render();
}
function save(){try{localStorage.setItem(key,JSON.stringify(s));}catch{storageWarning();}}
function log(type,details={}){
  s.events.push(publicEvent({type,studyMs:s.used,elapsedMs:Math.max(0,Date.now()-s.started),...details}));
}
function promptLog(q,reason){
  const previous=s.events.findLast(e=>e.type==='prompt');
  q.spaced=!!previous && (previous.n!==q.n || previous.line!==q.at+1 || (previous.span||1)!==(q.span||1) || (previous.question==='section')!==!!q.section);
  const data={n:q.n,line:q.at+1,span:q.span||1,question:q.type,retry:!!q.retry,assisted:q.type==='gaps',reason};
  if(q.type==='gaps'){data.gapStart=words(q.gaps[0].before).length;data.gapLength=words(q.refs[0]).length;}
  log('prompt',data);
}
function account(){
  if(s.timer===null)return;
  const now=Date.now(),delta=Math.max(0,now-s.timer);
  if(delta>60000){
    s.timer=null;s.paused=true;log('pause');render();return;
  }
  s.used=s.continued?s.used+delta:Math.min(BUDGET,s.used+delta);s.timer=now;
}
function next(completedPassage=null){
  delete s.typos;
  const now=Date.now();
  if(completedPassage)finishPassage(s,completedPassage,now);
  const {card,read,reason}=isPlay()?chooseSpeech(s,now):choose(s,now,completedPassage);s.q=makeQuestion(card);s.drafts=s.q.refs.map(()=>'');
  s.phase=read?'read':'answer';s.lineStarted=s.used;s.introducing=read;prepareQuatrain();promptLog(s.q,reason);render();
}
function followUp(q,reason){
  delete s.typos;
  s.q=q;s.drafts=q.refs.map(()=>'');s.phase='answer';
  promptLog(q,reason);render();
}
function exam(){
  lastStep=null;
  delete s.typos;
  account();s.timer=null;s.paused=false;s.examSeed=randomSeed();s.examOrder=isPlay()?s.list.slice():shuffle(s.list,s.examSeed);s.phase='exam';s.stanzaTask=null;
  s.examIndex=0;s.drafts=[''];log('exam-start');render();
}
function checkTime(){account();if(study()&&!s.continued&&s.used>=BUDGET){exam();return true;}return false;}
function clock(){
  const secs=s.continued?Math.floor(s.used/1000):Math.ceil((BUDGET-s.used)/1000);
  document.querySelector('#clock').textContent=Math.floor(secs/3600)+':'+String(Math.floor(secs/60)%60).padStart(2,'0')+':'+String(secs%60).padStart(2,'0');
  document.querySelector('#bar').style.width=(100*s.used/BUDGET)+'%';
}
function feedbackOps(ops){
  return ops.map(o=>o.kind==='ok'?esc(o.expected):o.kind==='omit'?'<span class="omitted">'+esc(o.expected)+'</span>':[
    o.given?'<del>'+esc(o.given)+'</del>':'',o.expected?'<ins>'+esc(o.expected)+'</ins>':''
  ].filter(Boolean).join(' ')).join(' ');
}
function field(label,rows=4){return '<label for="answer">'+label+'</label><textarea maxlength="6000" class="answer" id="answer" data-field="0" rows="'+rows+'" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off">'+esc(s.drafts[0])+'</textarea>';}
function learningPassage(q,start,end){
  const first=q.type==='continue'?Math.min(start,q.at-1):start;
  const lines=POEMS[q.n].slice(first,Math.max(end,q.at+(q.span||1))).map((line,i)=>{
    const at=first+i;
    if(q.type==='continue' && at===q.at-1){
      return '<div class="cue-line"><span class="cue-label">Recall cue</span>'+esc(q.cue)+'</div>';
    }
    return '<div class="'+(at>=q.at && at<q.at+(q.span||1)?'target':'')+'">'+esc(line)+'</div>';
  });
  return '<div class="quote context">'+lines.join('')+'</div>';
}
function exercise(q){
  if(q.span>1&&q.type!=='gaps'){
    const count=q.span===2?'two lines':'four lines';
    const instruction='<span class="line-instruction">Type '+count+' <span class="sub">(lines '+(q.at+1)+'–'+(q.at+q.span)+')</span></span>';
    return (q.cue?tag('Recall cue')+quote(q.cue):'')+field(instruction,q.span+1);
  }
  if(q.type==='gaps'){
    const g=q.gaps[0];
    const input='<input maxlength="300" class="blank" aria-label="Missing phrase" data-field="0" value="'+esc(s.drafts[0])+'" autocomplete="off" autocorrect="off" spellcheck="false">';
    return '<p>Fill in the missing phrase.</p><div class="quote">'+esc(g.before)+' '+input+' '+esc(g.after)+'</div>';
  }
  if(q.type==='continue')return tag('Recall cue')+quote(q.cue)+field('Type the next line.',3);
  return field(q.type==='opening'?'Type the opening line.':'Type everything you recall.',q.type==='opening'?2:12);
}
function adjusted(r){return r.markedCorrect&&!r.skipped?1:Math.max(0,1-(r.errors-(r.forgiven||[]).length)/r.total);}
function resultDetail(r,i){
  const override=r.errors&&!r.skipped?'<button type="button" data-action="exam-override" data-poem="'+i+'">'+(r.markedCorrect?'Undo override':'Mark answer correct')+'</button>':'';
  return '<details><summary>'+esc(poemTitle(r.n))+' · '+(r.skipped?'Skipped':(100*adjusted(r)).toFixed(1)+'%')+'</summary><p>Original accuracy '+(r.accuracy*100).toFixed(1)+'% · '+r.errors+' word errors</p><p>'+feedbackOps(r.ops)+'</p>'+override+'</details>';
}
function render(){
  page.ondrop=null;page.ondragover=null;save();clock();
  const downloads=action('backup','Private backup')+action('public','Public log');
  side.innerHTML=study()?'<p>'+new Set(s.cards.map(c=>c.n)).size+' of '+s.list.length+' introduced</p>'+action('pause',s.paused?'Resume':'Pause')+downloads:
    (s.phase==='intro'?'<p>'+(collection?collection.minutes+' active minutes':'Eight active hours')+'</p>':'<p>Study complete</p>'+downloads);
  if(s.continued)side.innerHTML='<p>'+s.list.length+' studied sonnets</p>'+action('pause',s.paused?'Resume':'Pause')+downloads+'<p><a href="./index.html">Original experiment</a></p>';
  else if(!collection)side.innerHTML+='<p><a href="#studied">Practise studied sonnets</a></p>';
  let html='';
  if(s.phase==='intro'){
    if(isPlay()){
      html=title('Play scene',esc(collection.name))+'<p class="lead">Learn '+esc(collection.role)+'’s '+(s.list.length===1?'speech':'speeches')+' from the preceding dialogue.</p>'+
        '<p>'+s.list.length+' '+(s.list.length===1?'speech':'speeches')+' · '+collection.minutes+' study minutes, followed by a scene run in script order.</p>'+
        controls(action('start','Start rehearsal',true),action('run-cues','Run cues in order'),action('restore','Restore private backup'));
    }else if(collection){
      html=title('Poetry collection',esc(collection.name))+'<p class="lead">Learn each poem one line at a time, then recall it from its title.</p>'+
        '<div class="rows"><div class="row"><span>Study time</span><strong>'+collection.minutes+' minutes</strong></div><div class="row"><span>Poems</span><strong>'+s.list.length+'</strong></div></div>'+
        '<details><summary>View the poems</summary><ul>'+s.list.map(n=>'<li>'+esc(poemTitle(n))+'</li>').join('')+'</ul></details>'+
        controls(action('start','Start study',true),action('restore','Restore private backup'));
    }else html=title('Shakespeare’s sonnets','Eight hours of recall')+'<p class="lead">Learn one line at a time. After eight active hours, test yourself on all thirty sonnets from their numbers alone.</p>'+
      '<div class="rows"><div class="row"><span>Study time</span><strong>8 hours, breaks excluded</strong></div><div class="row"><span>Final test</span><span>30 shuffled numbers</span></div></div>'+
      '<details><summary>View the thirty sonnets</summary><p>'+LONGLIST.join(', ')+'</p>'+controls(action('list','Download longlist'))+'</details>'+
      controls(action('start','Start study',true),action('restore','Restore private backup'))+hint('Enter starts the study clock. Esc pauses practice. Progress saves in this browser.');
  }else if(s.paused){
    html=title('Study clock stopped','On a break')+'<p>Your current passage and draft are saved. Reviews continue to come due during the break.</p>'+controls(action('resume','Resume practice',true),action('restore','Restore backup'))+hint('Press Enter to resume.');
  }else if(study()&&s.stanzaTask){
    html=stanzaScreen();
  }else if(study()){
    const q=s.q,[a,b]=poemRanges(q.n)[q.k]||[0,POEMS[q.n].length];
    const labels={section:'Passage recall',gaps:'Missing words',continue:'Continue the passage',opening:'Opening line',whole:'Whole-poem recall'};
    const range=q.span>1?'Lines '+(q.at+1)+'–'+(q.at+q.span):'Line '+(q.at+1);
    html=title(s.phase==='read'?'Read · '+range:s.phase==='feedback'?'Practice feedback':(q.span===2&&q.type==='opening'?'Opening pair':labels[q.type])+(q.at>=0?' · '+range:''),esc(poemTitle(q.n)));
    if(isPlay()){
      html=title(esc(collection.name)+' · '+esc(poemTitle(q.n)),esc(collection.role))+sceneCue(q.n);
    }
    if(s.phase==='read'){
      if(isPlay())html+=tag('Your speech')+quote(q.refs[0])+controls(action('hide','Hide & recall',true));
      else html+=learningPassage(q,a,b)+controls(action('hide','Hide & recall',true))+hint(q.span===2?'Learn the two marked lines together. Enter hides them.':'Learn the marked line. Enter hides it.');
    }else if(s.phase==='answer'){
      html+=(isPlay()?field('Type your speech from memory.',5):exercise(q))+controls(action('check',q.type!=='gaps'&&q.span>1?(q.span===2?'Check two lines':'Check four lines'):'Check recall',true))+hint(q.type==='gaps'?'An empty answer records a missed recall.':'Enter checks your answer. Shift+Enter adds a line break.');
    }else{
      const r=practiceCredit(s.attempt,s.typos);
      const repair=r.errors>0;
      const nextHint=repair?'Review the correction, then press Enter to practise this material again.':'Press Enter to continue.';
      html+='<div class="score">'+Math.round(100*r.accuracy)+'%</div><p>'+r.errors+' word error'+(r.errors===1?'':'s')+' across '+r.total+' prompted words.</p>'+
        (r.errors?'<p>'+feedbackOps(r.ops)+'</p>'+hint('Dotted underline = missed word. Crossed out = your wording. Solid underline = correction.'):'')+
        (q.type==='continue'?learningPassage(q,q.at,q.at+1):quote(q.type==='gaps'&&q.span===2?passageText(q):q.refs.join('\n')))+controls(action('advance','Continue',true),...(repair?[action('defer','Practise later')]:[]))+hint(nextHint);
    }
  }else if(s.phase==='exam'){
    if(isPlay())html=title('Scene run · '+(s.examIndex+1)+' of '+s.list.length,esc(collection.role))+sceneCue(s.examOrder[s.examIndex])+field('Type your speech from memory.',5)+controls(action('submit','Submit / skip',true))+hint('Ctrl+Enter or ⌘+Enter submits. Enter adds a line.');
    else html=title('Blind test · '+(s.examIndex+1)+' of '+s.list.length,esc(poemTitle(s.examOrder[s.examIndex])))+field(collection?'Type the whole poem from memory.':'Type the whole sonnet from memory.',14)+controls(action('submit','Submit / skip',true))+hint('Enter adds a line. ⌘+Enter or Ctrl+Enter submits. An empty response skips this number.');
  }else if(s.phase==='daily'){
    html=title('Daily recall',esc(poemTitle(s.dailyN)))+(isPlay()?sceneCue(s.dailyN):'')+field(isPlay()?'Type your speech from memory.':collection?'Type the whole poem from memory.':'Type the whole sonnet from memory.',14)+controls(action('daily-submit','Check recall',true),action('daily-finish','Finish for today'))+hint('⌘+Enter or Ctrl+Enter checks the poem. Enter adds a line.');
  }else if(s.phase==='daily-feedback'){
    const score=practiceCredit(s.dailyScore,s.typos);
    html=title('Daily recall · Feedback',esc(poemTitle(s.dailyN)))+'<div class="score">'+(100*score.accuracy).toFixed(1)+'%</div><p>'+feedbackOps(score.ops)+'</p>'+controls(action('daily-next','Continue',true));
  }else{
    const sum=s.exam.reduce((v,r)=>v+adjusted(r),0);
    const allWords=s.exam.reduce((v,r)=>v+r.total,0);
    const matched=s.exam.reduce((v,r)=>v+r.total*adjusted(r),0);
    const due=s.daily.filter(d=>d.due<=Date.now()).length;
    const wait=s.daily.length?Math.ceil((Math.min(...s.daily.map(d=>d.due))-Date.now())/3600000):0;
    html=title(isPlay()?'Scene run complete':'Blind test complete','Your recall')+'<div class="score">'+sum.toFixed(2)+' / '+s.list.length+'</div><p>Equivalent '+(isPlay()?'speeches':collection?'poems':'sonnets')+' recalled · '+s.exam.filter(r=>!r.skipped&&adjusted(r)===1).length+' perfect · '+(100*matched/allWords).toFixed(1)+'% word-weighted accuracy</p>'+
      controls(action('public','Download public log',true),action('csv','Activity CSV'),action('backup','Private backup'))+
      '<h2>Daily practice</h2><p>'+(due?due+(isPlay()?' speeches due.':' poems due.'):s.daily.length?'Next review in '+wait+' hours.':'No poems studied.')+'</p>'+ (s.daily.length?action('daily-next','Check due reviews'):'')+
      '<h2>Test answers</h2><p>Open a result to review the wording or mark the answer correct.</p>'+s.exam.map(resultDetail).join('');
  }
  if(isPlay()&&s.phase==='results')html+=controls(action('play-again','Start another rehearsal'));
  if(!isPlay()&&!s.continued&&(s.phase==='intro'||s.paused)){
    html+='<details><summary>Recall prompts · '+(s.overlap?'overlapping pairs':'one line')+'</summary><p>Choose the format for new poems. Pairs run 1–2, 2–3, 3–4, through the final couplet.</p>'+
      controls(action('overlap',s.overlap?'Use single lines for new poems':'Use overlapping pairs for new poems'))+'</details>'+quatrainControls();
  }
  if(s.continued&&s.paused)html+='<p class="hint">Studying Sonnets '+s.list.join(', ')+'.</p>';
  if(!s.continued&&(s.phase==='results'||s.paused))html+=quatrainResults();
  page.innerHTML=html+typoControls();
  if(lastStep&&!s.paused)page.querySelector('button.primary')?.insertAdjacentHTML('afterend','<button type="button" data-action="undo" title="Undo last step (Alt+Z)">Undo</button>');
  (page.querySelector('[data-stanza], [data-field]')||page.querySelector('button.primary'))?.focus({preventScroll:true});
}
function pause(){
  if(!study()||s.paused)return;
  account();s.timer=null;s.paused=true;log('pause');render();
}
function submit(){
  const n=s.examOrder[s.examIndex],r=result([POEMS[n].join('\n')],s.drafts);
  s.exam.push({...r,n,answer:s.drafts[0],skipped:!s.drafts[0].trim(),forgiven:[]});
  log('exam-answer',answerStats(r,n,!s.drafts[0].trim()));s.drafts=[''];
  if(++s.examIndex===s.examOrder.length){s.phase='results';initialiseDaily();}render();
}
function act(id,el){
  if(checkTime())return;
  if(s.paused && ['check','hide','advance','defer'].includes(id))return;
  if(id==='practice-typo'){togglePracticeTypo();return;}
  if(id==='undo'){undoStep();return;}
  if(reversibleSteps.has(id)&&!s.paused)rememberStep(id);
  if(['overlap','quatrain-start','exam-override'].includes(id))lastStep=null;
  if(stanzaAction(id))return;
  switch(id){
    case 'overlap':if(s.phase==='intro'||s.paused){s.overlap=!s.overlap;if(s.started)log('prompt-format',{span:s.overlap?2:1});render();}break;
    case 'play-again':
      if(isPlay()&&s.phase==='results'){
        page.innerHTML=title('New rehearsal',esc(collection.name))+'<p>Starting again replaces this scene’s saved results and review dates. You can download your private backup first.</p>'+
          controls(action('backup','Private backup'),action('cancel-rehearsal','Keep these results',true),action('restart-rehearsal','Start again'));
        page.querySelector('button.primary').focus();
      }
      break;
    case 'cancel-rehearsal':render();break;
    case 'restart-rehearsal':
      if(isPlay()&&s.phase==='results'){lastStep=null;s=fresh();render();}
      break;
    case 'run-cues':
      if(isPlay()&&s.phase==='intro'){
        s.studySeed=randomSeed();s.order=s.list.slice();s.started=Date.now();log('start');exam();
      }
      break;
    case 'start':
      s.studySeed=randomSeed();s.order=isPlay()?s.list.slice():shuffle(s.list,s.studySeed);s.started=s.timer=Date.now();log('start');next();break;
    case 'hide': s.phase='answer';log('hide');render();break;
    case 'check':{
      const q=s.q,r=result(q.refs,s.drafts),c=s.cards.find(c=>matchesCard(c,q));
      s.typos={before:{...c},time:Date.now(),forgiven:[]};
      schedule(c,q,r,s.drafts,s.typos.time);s.attempt={...r,n:q.n,independentLine:q.type!=='gaps'&&!q.retry&&!q.afterGaps};s.phase='feedback';
      log('practice-answer',{...answerStats(r,q.n,!s.drafts[0].trim()),line:q.at+1,span:q.span||1,question:q.type,retry:!!q.retry,assisted:q.type==='gaps',reviewInMs:Math.max(0,c.due-Date.now())});render();break;
    }
    case 'advance':{
      const q=s.q;
      const score=practiceCredit(s.attempt,s.typos);
      if(!score.errors){
        if(q.type==='gaps')followUp(lineAfterGaps(q),'full-line');
        else {
          if(s.introducing){s.lineCost=.85*s.lineCost+.15*Math.max(10000,s.used-s.lineStarted);s.introducing=false;}
          next(q.at>=0&&q.span>1?q:null);
        }
      }else if(isPlay()){
        followUp(retryQuestion(q),'retry');
      }else if(q.type==='whole'){
        const c=beginWholeRepair(s,q.n,score,Date.now());s.introducing=false;
        followUp(makeQuestion(c),'line-repair');
      }else if(s.quatrains?.practice.includes(q.n)&&['opening','continue','section'].includes(q.type)){
        beginGapRepair(score);
      }else if(q.retry && (q.type==='opening'||q.type==='continue') && q.refs[0].trim().split(/\s+/).length>1){
        followUp(wordingQuestion(q,score.ops),'gap-help');
      }else{
        followUp(retryQuestion(q),'retry');
      }
      break;
    }
    case 'defer':{
      const c=s.cards.find(c=>matchesCard(c,s.q));
      c.due=Date.now()+3*MINUTE;c.deferredUntil=c.due;c.repair=false;c.needsCheck=false;log('defer',{n:c.n,line:c.at+1,reviewInMs:3*MINUTE});next();break;
    }
    case 'pause':if(!s.paused){pause();break;}
    case 'resume':s.paused=false;s.timer=Date.now();log('resume');render();break;
    case 'submit':submit();break;
    case 'exam-override':{
      const i=Number(el.dataset.poem),r=s.exam[i];
      if(s.phase!=='results'||!r||r.skipped||!r.errors)break;
      r.markedCorrect=!r.markedCorrect;
      log('typo-adjustment',{n:r.n,wholeAnswer:true,forgiven:r.markedCorrect});render();
      const button=page.querySelector('[data-poem="'+i+'"]');button.closest('details').open=true;button.focus();break;
    }
    case 'list':downloadFile('sonnet-longlist.txt',s.list.join('\n')+'\n','text/plain');break;
    case 'public':downloadFile(s.continued?'sonnet-continued-activity.json':'sonnet-activity.json',publicReport());break;
    case 'csv':downloadFile('sonnet-activity.csv',eventCsv(),'text/csv');break;
    case 'backup':backup();break;
    case 'restore':restoreFile();break;
    case 'daily-next':nextDaily();break;
    case 'daily-submit':submitDaily();break;
    case 'daily-finish':s.phase='results';render();break;
  }
}
document.addEventListener('click',e=>{const el=e.target.closest('[data-action]');if(el)act(el.dataset.action,el);});
document.addEventListener('input',e=>{if(e.target.matches('[data-stanza]')){s.stanzaTask.drafts[Number(e.target.dataset.stanza)]=e.target.value;save();}
  else if(e.target.matches('[data-field]')){s.drafts[Number(e.target.dataset.field)]=e.target.value;save();}});
document.addEventListener('keydown',e=>{
  if(page.querySelector('#restore-input'))return;
  if(e.isComposing||e.repeat){if(e.key==='Enter'&&e.repeat)e.preventDefault();return;}
  if(e.altKey&&!e.ctrlKey&&!e.metaKey&&(e.code==='KeyZ'||e.key.toLowerCase()==='z')&&page.querySelector('[data-action="undo"]')){
    e.preventDefault();act('undo');return;
  }
  if(e.key.toLowerCase()==='t'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.target.matches('input,textarea')&&typoShortcut()){e.preventDefault();return;}
  if(e.key==='Escape'&&study()){e.preventDefault();act(s.paused?'resume':'pause');return;}
  if(e.key==='Enter'&&e.target.matches('[data-stanza]')){e.preventDefault();act('stanza-check');return;}
  if(e.key!=='Enter'||!e.target.matches('[data-field]'))return;
  if(['daily','exam'].includes(s.phase)&&!(e.ctrlKey||e.metaKey))return;
  if(s.phase==='answer'&&e.shiftKey)return;
  e.preventDefault();act(s.phase==='exam'?'submit':s.phase==='daily'?'daily-submit':'check');
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
window.addEventListener('pagehide',pause);
setInterval(()=>{if(s.timer!==null&&!checkTime()){clock();if(Math.floor(s.used/1000)%5===0)save();}},1000);
function answerStats(r,n,skipped){
  const count=kind=>r.ops.filter(op=>op.kind===kind).length;
  return {n,skipped,accuracy:r.accuracy,errors:r.errors,referenceWords:r.total,insertions:count('insert'),omissions:count('omit'),substitutions:count('replace')};
}
function initialiseDaily(){
  // Schedule the first maintenance recall one day after the blind test.
  const seen=new Set(s.cards.map(c=>c.n));
  const now=Date.now();
  s.daily=s.order.filter(n=>seen.has(n)||s.exam.some(r=>r.n===n&&!r.skipped)).map(n=>({
    n,due:now+DAY,card:FSRS.createEmptyCard(new Date(now))
  }));
}
function nextDaily(){
  delete s.typos;
  const item=s.daily.filter(d=>d.due<=Date.now()).sort((a,b)=>a.due-b.due)[0];
  s.phase=item?'daily':'results';
  if(item){s.dailyN=item.n;s.drafts=[''];}
  render();
}
function scheduleDaily(item,before,score,now){
  const grade=score.accuracy<.75?1:score.accuracy<.90?2:score.errors?3:4;
  const scheduler=FSRS.fsrs({enable_short_term:false,enable_fuzz:false});
  item.card=scheduler.next(before,new Date(now),grade).card;
  item.due=item.card.due.getTime();return grade;
}
function submitDaily(){
  const item=s.daily.find(d=>d.n===s.dailyN);
  const score=result([POEMS[item.n].join('\n')],s.drafts);
  const now=Date.now();
  s.typos={before:{...item.card},time:now,forgiven:[]};
  const grade=scheduleDaily(item,s.typos.before,score,now);
  s.dailyScore=score;s.phase='daily-feedback';
  log('daily-answer',{...answerStats(score,item.n,!s.drafts[0].trim()),grade,reviewInMs:item.due-now});render();
}
function restoreFile(){
  pause();
  page.innerHTML=title('Session recovery','Restore private backup')+
    '<p>Choose your private backup or drop it here to check its saved position.</p>'+
    '<label class="restore-drop">Private backup file<input type="file" accept=".json,application/json" id="restore-input"></label>'+
    '<details><summary>Paste backup text instead</summary><label for="restore-text">Paste the entire private backup JSON</label><textarea id="restore-text" class="answer" rows="4"></textarea><button id="read-backup">Read backup</button></details>'+
    '<p role="status" id="restore-status">Waiting for a file.</p><div class="controls" id="restore-actions"><button id="cancel-restore">Back</button></div>';
  const status=page.querySelector('#restore-status'),actions=page.querySelector('#restore-actions');
  const input=page.querySelector('#restore-input');
  let selection=0;
  function resetSelection(){
    actions.querySelector('#confirm-restore')?.remove();
    actions.querySelector('.recovery-link')?.remove();
    return ++selection;
  }
  function preview(text){
    let restored;
    try{
      const data=JSON.parse(text.trim().replace(/^\uFEFF/,''));
      if(data.format!=='verse-private-v1' && Array.isArray(data.events))throw Error('This is the public activity log. Select verse-private-backup.json from the original app.');
      restored=validatedBackup(data);
    }catch(error){
      status.textContent=error instanceof SyntaxError?'Could not read the JSON. Select the original backup file or paste its full contents.':error.message;
      return;
    }
    const minutes=Math.floor(restored.used/60000),seconds=Math.floor(restored.used/1000)%60;
    const mode=restored.continued?'Continued practice':collection?collection.name:'Original eight-hour experiment';
    const count=new Set(restored.cards.map(c=>c.n)).size;
    const progress=restored.continued?restored.list.length+' studied sonnets':count+' of '+restored.list.length+' introduced';
    const q=restored.q,phase=restored.phase;
    let position=phase;
    if(q&&['read','answer','feedback'].includes(phase)){
      const span=q.span||1;
      const target=q.at<0?(isPlay()?'speech':'whole poem'):span===1?'line '+(q.at+1):'lines '+(q.at+1)+'–'+(q.at+span);
      position=poemTitle(q.n)+' · '+target+' · '+phase;
    }
    status.textContent=mode+' · '+progress+' · '+minutes+' min '+seconds+' sec studied · '+position+'.';
    if(!collection){
      const link=document.createElement('a');link.className='recovery-link';
      const goToStudied=key!==continuedKey;
      link.href=goToStudied?'#studied':'./index.html';
      link.textContent=goToStudied?'Open continued practice':'Open original experiment';
      actions.append(link);
      if(!!restored.continued!==(key===continuedKey)){
        status.textContent+=' To restore this file, open '+(goToStudied?'continued practice':'the original experiment')+' and select it there.';
        return;
      }
    }
    if(s.phase!=='intro')status.textContent+=' Restoring replaces the saved '+mode+' session in this browser.';
    if(restored.paused)status.textContent+=' The clock stays paused until you choose Resume practice.';
    const confirm=document.createElement('button');confirm.id='confirm-restore';confirm.className='primary';confirm.textContent='Restore this session';
    confirm.onclick=()=>{
      lastStep=null;s=restored;updateScheduling();if(s.started)log('restore');render();
      const notice=document.createElement('p');notice.setAttribute('role','status');
      notice.textContent=mode+' restored · '+position+' · '+minutes+' min '+seconds+' sec studied.';page.prepend(notice);
      notice.tabIndex=-1;notice.focus();
    };
    actions.prepend(confirm);confirm.focus();
  }
  async function readFile(file){
    const request=resetSelection();
    if(!file){status.textContent='Waiting for a file.';return;}
    if(file.size>20_000_000){status.textContent='This file exceeds the 20 MB backup limit.';return;}
    status.textContent='Reading backup…';
    try{const text=await file.text();if(request===selection)preview(text);}
    catch{if(request===selection)status.textContent='The browser could not read this file. Try pasting its contents below the file selector.';}
  }
  input.onchange=()=>readFile(input.files[0]);
  page.ondragover=e=>{if(page.contains(input))e.preventDefault();};
  page.ondrop=e=>{if(page.contains(input)){e.preventDefault();readFile(e.dataTransfer.files[0]);}};
  page.querySelector('#read-backup').onclick=()=>{resetSelection();preview(page.querySelector('#restore-text').value);};
  page.querySelector('#cancel-restore').onclick=()=>key===continuedKey&&!s.continued?continuedSetup():render();
  input.focus();
}
function updateScheduling(){
  if(s.version===RELEASE)return;
  const from=s.version;
  if(['1.5.1','1.5.2','1.5.3','1.5.4','1.6.0','1.7.0','1.8.0','1.8.1','1.8.2','1.8.3'].includes(from)){s.version=RELEASE;return;}
  retireListening(s);
  if(['1.4.0','1.4.1'].includes(from))upgradeQuatrainGaps();
  const task=s.stanzaTask;
  if(task?.repairs&&task.stage==='fill'&&task.drafts.every(d=>!d))startLastGap(task.k,task.repairs);
  if(['1.1.4','1.2.0','1.3.0','1.4.0','1.4.1','1.4.2','1.4.3','1.4.4','1.5.0'].includes(from)){s.version=RELEASE;return;}
  if(s.started)log('scoring-update',{previousRelease:from});
  if(['1.1.1','1.1.2','1.1.3'].includes(from)){s.version=RELEASE;return;}
  // Old due reviews are useful evidence. Immediate retries and gaps are not.
  const byLine=new Map(s.cards.map(c=>[c.n+':'+(c.at+1),c]));
  let reason='';
  for(const e of s.events){
    if(e.type==='prompt')reason=e.reason;
    if(e.type==='practice-answer'&&reason==='due'&&!e.retry&&!e.assisted){
      const c=byLine.get(e.n+':'+e.line);if(c)c.retained=e.accuracy>=.70;
    }
  }
  s.version=RELEASE;
  if(s.started)log('scheduler-update',{previousRelease:from});
}
function loadSession(){
  try{
    const raw=localStorage.getItem(key);
    if(!raw&&key===continuedKey){continuedSetup();return;}
    if(raw){
      const saved=JSON.parse(raw);
      if(saved.phase==='intro'){
        s.overlap=saved.overlap===true;
      }else{
        if(!saved.list.every(n=>LONGLIST.includes(n))){
          page.textContent='This saved run uses a different longlist. Open the original release to continue it, or use a separate browser profile for the approved thirty.';
          return;
        }
        s=saved;updateScheduling();
      }
    }
  }catch{storageWarning();return;}
  if(s.timer!==null){s.timer=null;s.paused=true;log('recovered-paused');}
  render();
}
function openSession(){
  if(!navigator.locks){loadSession();return;}
  navigator.locks.request(key,{ifAvailable:true},async lock=>{
    if(!lock){
      page.innerHTML=title('Session in use','Study is open in another tab')+'<p>Close the other copy, then reload this page to resume.</p>';return;
    }
    loadSession();
    await new Promise(resolve=>window.addEventListener('pagehide',resolve,{once:true}));
  }).catch(()=>{page.textContent='The browser could not open the local session. Reload to try again.';});
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
if(['http:','https:'].includes(location.protocol)&&'serviceWorker' in navigator){
  navigator.serviceWorker.register('./sw.js').catch(()=>{});
}
window.addEventListener('hashchange',()=>{pause();location.reload();});
function openRoute(){
  const route=location.hash.slice(1);
  if(route==='studied'){
    key=continuedKey;
    document.title='Studied sonnets · Verse Practice';
    document.querySelector('.edition').textContent='CONTINUED PRACTICE';
    document.querySelector('aside .eyebrow').textContent='Practice time';
    document.querySelector('.meter').hidden=true;
    openSession();return;
  }
  if(route==='library'){showLibrary();return;}
  if(route.startsWith('collection-')){
    const id=route.slice('collection-'.length);
    useCollection(findCollection(id));key=collectionPrefix+id;s=fresh();
    document.title=collection.name+' · Verse Practice';
    const role=proposalRole(id);
    if(role){
      const link=document.querySelector('.library-link');link.href='./'+role.toLowerCase()+'.html';link.textContent=role+' rehearsals';
    }
    document.querySelector('.edition').textContent=isPlay()?'PLAY · REHEARSAL':'POETRY · STUDY';
    document.querySelector('footer span').textContent='Verse Practice';
  }
  openSession();
}
try{openRoute();}catch(error){page.innerHTML='<h1>Collection unavailable</h1><p>'+esc(error.message)+'</p><a href="#library">Open poetry library</a>';}
