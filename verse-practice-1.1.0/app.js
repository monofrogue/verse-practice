'use strict';
let key='verse-practice/experiment/1';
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
function save(){try{localStorage.setItem(key,JSON.stringify(s));}catch{storageWarning();}}
function log(type,details={}){
  s.events.push(publicEvent({type,studyMs:s.used,elapsedMs:Math.max(0,Date.now()-s.started),...details}));
}
function promptLog(q,reason){
  const data={n:q.n,line:q.at+1,question:q.type,retry:!!q.retry,assisted:q.type==='gaps',reason};
  if(q.type==='gaps'){data.gapStart=words(q.gaps[0].before).length;data.gapLength=words(q.refs[0]).length;}
  log('prompt',data);
}
function account(){
  if(s.timer===null)return;
  const now=Date.now(),delta=Math.max(0,now-s.timer);
  if(delta>60000){
    s.timer=null;s.paused=true;log('pause');render();return;
  }
  s.used=Math.min(BUDGET,s.used+delta);s.timer=now;
}
function next(){
  const {card,read,reason}=choose(s,Date.now());s.q=makeQuestion(card);s.drafts=s.q.refs.map(()=>'');
  s.phase=read?'read':'answer';s.lineStarted=s.used;s.introducing=read;promptLog(s.q,reason);render();
}
function followUp(q,reason){
  s.q=q;s.drafts=q.refs.map(()=>'');s.phase='answer';
  promptLog(q,reason);render();
}
function exam(){
  account();s.timer=null;s.paused=false;s.examSeed=randomSeed();s.examOrder=shuffle(s.list,s.examSeed);s.phase='exam';
  s.examIndex=0;s.drafts=[''];log('exam-start');render();
}
function checkTime(){account();if(study()&&s.used>=BUDGET){exam();return true;}return false;}
function clock(){
  const secs=Math.ceil((BUDGET-s.used)/1000);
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
  const lines=POEMS[q.n].slice(first,end).map((line,i)=>{
    const at=first+i;
    if(q.type==='continue' && at===q.at-1){
      return '<div class="cue-line"><span class="cue-label">Recall cue</span>'+esc(q.cue)+'</div>';
    }
    return '<div class="'+(at===q.at?'target':'')+'">'+esc(line)+'</div>';
  });
  return '<div class="quote context">'+lines.join('')+'</div>';
}
function exercise(q){
  if(q.type==='gaps'){
    const g=q.gaps[0];
    const input='<input maxlength="300" class="blank" aria-label="Missing phrase" data-field="0" value="'+esc(s.drafts[0])+'" autocomplete="off" autocorrect="off" spellcheck="false">';
    return '<p>Fill in the missing phrase.</p><div class="quote">'+esc(g.before)+' '+input+' '+esc(g.after)+'</div>';
  }
  if(q.type==='continue')return tag('Recall cue')+quote(q.cue)+field(q.refs[0].includes('\n')?'Type the next two lines.':'Type the next line.',3);
  return field(q.type==='opening'?'Type the opening line.':'Type everything you recall.',q.type==='opening'?2:12);
}
function adjusted(r){return Math.max(0,1-(r.errors-(r.forgiven||[]).length)/r.total);}
function resultDetail(r,i){
  const diff=r.ops.map((o,j)=>{
    if(o.kind!=='replace')return feedbackOps([o]);
    const forgiven=(r.forgiven||[]).includes(j);
    return '<button data-action="typo" data-poem="'+i+'" data-op="'+j+'" aria-pressed="'+forgiven+'">'+feedbackOps([o])+(forgiven?' ✓':'')+'</button>';
  }).join(' ');
  return '<details><summary>'+esc(poemTitle(r.n))+' · '+(r.skipped?'Skipped':(100*adjusted(r)).toFixed(1)+'%')+'</summary><p>Original accuracy '+(r.accuracy*100).toFixed(1)+'% · '+r.errors+' word errors</p><p>'+diff+'</p></details>';
}
function render(){
  save();clock();
  const downloads=action('backup','Private backup')+action('public','Public log');
  side.innerHTML=study()?'<p>'+new Set(s.cards.map(c=>c.n)).size+' of '+s.list.length+' introduced</p>'+action('pause',s.paused?'Resume':'Pause')+downloads:
    (s.phase==='intro'?'<p>'+(collection?collection.minutes+' active minutes':'Eight active hours')+'</p>':'<p>Study complete</p>'+downloads);
  let html='';
  if(s.phase==='intro'){
    if(collection){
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
  }else if(study()){
    const q=s.q,[a,b]=poemRanges(q.n)[q.k]||[0,POEMS[q.n].length];
    const labels={gaps:'Missing words',continue:'Continue the passage',opening:'Opening line',whole:'Whole-poem recall'};
    html=title(s.phase==='read'?'Read · Focus on line '+(q.at+1):s.phase==='feedback'?'Practice feedback':labels[q.type]+(q.at>=0?' · Line '+(q.at+1):''),esc(poemTitle(q.n)));
    if(s.phase==='read'){
      html+=learningPassage(q,a,b)+controls(action('hide','Hide & recall',true))+hint('Learn the marked line. Enter hides it.');
    }else if(s.phase==='answer'){
      html+=exercise(q)+controls(action('check','Check recall',true))+hint(q.type==='gaps'?'An empty answer records a missed recall.':'Enter checks your answer. Shift+Enter adds a line break.');
    }else{
      const r=s.attempt;
      const repair=r.errors>0;
      const nextHint=repair?'Review the correction, then press Enter to practise this material again.':'Press Enter to continue.';
      html+='<div class="score">'+Math.round(100*r.accuracy)+'%</div><p>'+r.errors+' word error'+(r.errors===1?'':'s')+' across '+r.total+' prompted words.</p>'+
        (r.errors?'<p>'+feedbackOps(r.ops)+'</p>'+hint('Dotted underline = missed word. Crossed out = your wording. Solid underline = correction.'):'')+
        (q.type==='continue'?learningPassage(q,q.at,q.at+1):quote(q.refs.join('\n')))+controls(action('advance','Continue',true),...(repair?[action('defer','Practise later')]:[]))+hint(nextHint);
    }
  }else if(s.phase==='exam'){
    html=title('Blind test · '+(s.examIndex+1)+' of '+s.list.length,esc(poemTitle(s.examOrder[s.examIndex])))+field(collection?'Type the whole poem from memory.':'Type the whole sonnet from memory.',14)+controls(action('submit','Submit / skip',true))+hint('Enter adds a line. ⌘+Enter or Ctrl+Enter submits. An empty response skips this number.');
  }else if(s.phase==='daily'){
    html=title('Daily recall',esc(poemTitle(s.dailyN)))+field(collection?'Type the whole poem from memory.':'Type the whole sonnet from memory.',14)+controls(action('daily-submit','Check recall',true),action('daily-finish','Finish for today'))+hint('⌘+Enter or Ctrl+Enter checks the poem. Enter adds a line.');
  }else if(s.phase==='daily-feedback'){
    html=title('Daily recall · Feedback',esc(poemTitle(s.dailyN)))+'<div class="score">'+(100*s.dailyScore.accuracy).toFixed(1)+'%</div><p>'+feedbackOps(s.dailyScore.ops)+'</p>'+controls(action('daily-next','Continue',true));
  }else{
    const sum=s.exam.reduce((v,r)=>v+adjusted(r),0);
    const allWords=s.exam.reduce((v,r)=>v+r.total,0);
    const matched=s.exam.reduce((v,r)=>v+r.total*adjusted(r),0);
    const due=s.daily.filter(d=>d.due<=Date.now()).length;
    const wait=s.daily.length?Math.ceil((Math.min(...s.daily.map(d=>d.due))-Date.now())/3600000):0;
    html=title('Blind test complete','Your recall')+'<div class="score">'+sum.toFixed(2)+' / '+s.list.length+'</div><p>Equivalent '+(collection?'poems':'sonnets')+' recalled · '+s.exam.filter(r=>!r.skipped&&adjusted(r)===1).length+' perfect · '+(100*matched/allWords).toFixed(1)+'% word-weighted accuracy</p>'+
      controls(action('public','Download public log',true),action('csv','Activity CSV'),action('backup','Private backup'))+
      '<h2>Daily practice</h2><p>'+(due?due+' poems due.':s.daily.length?'Next review in '+wait+' hours.':'No poems studied.')+'</p>'+ (s.daily.length?action('daily-next','Check due reviews'):'')+
      '<h2>Test answers</h2><p>Open a result to inspect the wording. Select a substitution to forgive or restore a typo.</p>'+s.exam.map(resultDetail).join('');
  }
  page.innerHTML=html;
  (page.querySelector('[data-field]')||page.querySelector('button.primary'))?.focus({preventScroll:true});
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
  switch(id){
    case 'start':
      s.studySeed=randomSeed();s.order=shuffle(s.list,s.studySeed);s.started=s.timer=Date.now();log('start');next();break;
    case 'hide': s.phase='answer';log('hide');render();break;
    case 'check':{
      const q=s.q,r=result(q.refs,s.drafts),c=s.cards.find(c=>c.n===q.n&&c.at===q.at);
      schedule(c,q,r,s.drafts,Date.now());s.attempt={...r,n:q.n,independentLine:q.type!=='gaps'&&!q.retry&&!q.afterGaps};s.phase='feedback';
      log('practice-answer',{...answerStats(r,q.n,!s.drafts[0].trim()),line:q.at+1,question:q.type,retry:!!q.retry,assisted:q.type==='gaps',reviewInMs:Math.max(0,c.due-Date.now())});render();break;
    }
    case 'advance':{
      const q=s.q;
      if(!s.attempt.errors){
        if(q.type==='gaps')followUp(lineAfterGaps(q),'full-line');
        else {
          if(s.introducing){s.lineCost=.85*s.lineCost+.15*Math.max(10000,s.used-s.lineStarted);s.introducing=false;}
          next();
        }
      }else if(q.type==='whole'){
        const at=missedLine(q.n,s.attempt.ops);
        const c=s.cards.find(c=>c.n===q.n&&c.at===at);c.repair=true;s.introducing=false;
        followUp(makeQuestion(c),'line-repair');
      }else if(q.retry && (q.type==='opening'||q.type==='continue') && q.refs[0].trim().split(/\s+/).length>1){
        followUp(wordingQuestion(q,s.attempt.ops),'gap-help');
      }else{
        followUp(retryQuestion(q),'retry');
      }
      break;
    }
    case 'defer':{
      const c=s.cards.find(c=>c.n===s.q.n&&c.at===s.q.at);
      c.due=Date.now()+3*MINUTE;log('defer',{n:c.n,line:c.at+1,reviewInMs:3*MINUTE});next();break;
    }
    case 'pause':if(!s.paused){pause();break;}
    case 'resume':s.paused=false;s.timer=Date.now();log('resume');render();break;
    case 'submit':submit();break;
    case 'typo':{
      const i=Number(el.dataset.poem),j=Number(el.dataset.op),r=s.exam[i];
      r.forgiven=r.forgiven.includes(j)?r.forgiven.filter(v=>v!==j):r.forgiven.concat(j);
      log('typo-adjustment',{n:r.n,operation:j,forgiven:r.forgiven.includes(j)});render();
      const button=page.querySelector('[data-poem="'+i+'"][data-op="'+j+'"]');button.closest('details').open=true;button.focus();break;
    }
    case 'list':downloadFile('sonnet-longlist.txt',s.list.join('\n')+'\n','text/plain');break;
    case 'public':downloadFile('sonnet-activity.json',publicReport());break;
    case 'csv':downloadFile('sonnet-activity.csv',eventCsv(),'text/csv');break;
    case 'backup':backup();break;
    case 'restore':restoreFile();break;
    case 'daily-next':nextDaily();break;
    case 'daily-submit':submitDaily();break;
    case 'daily-finish':s.phase='results';render();break;
  }
}
document.addEventListener('click',e=>{const el=e.target.closest('[data-action]');if(el)act(el.dataset.action,el);});
document.addEventListener('input',e=>{if(e.target.matches('[data-field]')){s.drafts[Number(e.target.dataset.field)]=e.target.value;save();}});
document.addEventListener('keydown',e=>{
  if(e.isComposing||e.repeat){if(e.key==='Enter'&&e.repeat)e.preventDefault();return;}
  if(e.key==='Escape'&&study()){e.preventDefault();act(s.paused?'resume':'pause');return;}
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
  const item=s.daily.filter(d=>d.due<=Date.now()).sort((a,b)=>a.due-b.due)[0];
  s.phase=item?'daily':'results';
  if(item){s.dailyN=item.n;s.drafts=[''];}
  render();
}
function submitDaily(){
  const item=s.daily.find(d=>d.n===s.dailyN);
  const score=result([POEMS[item.n].join('\n')],s.drafts);
  const grade=score.accuracy<.75?1:score.accuracy<.90?2:score.errors?3:4;
  const now=Date.now(),scheduler=FSRS.fsrs({enable_short_term:false,enable_fuzz:false});
  item.card=scheduler.next(item.card,new Date(now),grade).card;
  item.due=item.card.due.getTime();
  s.dailyScore=score;s.phase='daily-feedback';
  log('daily-answer',{...answerStats(score,item.n,!s.drafts[0].trim()),grade,reviewInMs:item.due-now});render();
}
function restoreFile(){
  const input=document.createElement('input');input.type='file';input.accept='.json,application/json';
  input.onchange=async()=>{
    try{
      if(!input.files.length)return;
      if(input.files[0].size>20_000_000)throw Error('File too large');
      const restored=validatedBackup(JSON.parse(await input.files[0].text()));
      if(s.phase!=='intro'&&!confirm('Replace this device’s current session with the selected backup?'))return;
      s=restored;if(s.started)log('restore');render();
    }catch{alert('Could not restore this file. Choose a private backup from this version of Verse Practice.');}
  };
  input.click();
}
function loadSession(){
  try{
    const raw=localStorage.getItem(key);
    if(raw){
      const saved=JSON.parse(raw);
      if(saved.phase!=='intro'){
        if(!saved.list.every(n=>LONGLIST.includes(n))){
          page.textContent='This saved run uses a different longlist. Open the original release to continue it, or use a separate browser profile for the approved thirty.';
          return;
        }
        s=saved;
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
  if(route==='library'){showLibrary();return;}
  if(route.startsWith('collection-')){
    const id=route.slice('collection-'.length);
    useCollection(findCollection(id));key=collectionPrefix+id;s=fresh();
    document.title=collection.name+' · Verse Practice';
    document.querySelector('.edition').textContent='POETRY · STUDY';
    document.querySelector('footer span').textContent='Verse Practice';
  }
  openSession();
}
try{openRoute();}catch(error){page.innerHTML='<h1>Collection unavailable</h1><p>'+esc(error.message)+'</p><a href="#library">Open poetry library</a>';}
