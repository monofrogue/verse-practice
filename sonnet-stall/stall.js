'use strict';
const app = document.querySelector('#app');
const ns = 'verse-stall/v1/';
const activeKey = ns + 'active';
const printedEntry = 'public';
const testKey = ns + 'test';
const get = (store,key) => JSON.parse(store.getItem(key) || 'null');
const put = (store,key,value) => store.setItem(key,JSON.stringify(value));
const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button = (id,label,secondary=false) => '<button id="'+id+'"'+(secondary?' class="secondary"':'')+'>'+label+'</button>';
const on = (id,fn) => document.getElementById(id).addEventListener('click',fn);
const statusBox = '<p class="error" id="status" role="status"></p>';
let active, run, phoneKey, attempt, screen;
function page(kind,label,html) {
  screen=kind; document.title=label+' · Sonnet challenge';
  app.className=kind==='board'?'board':['phone','practice','ticket'].includes(kind)?'practice':'';
  app.innerHTML=html;
  if(kind==='practice'){
    app.insertAdjacentHTML('beforeend','<div class="actions">'+button('finish-learning','Finish learning session now',true)+'</div>');
    on('finish-learning',finishLearningNow);
  }
  window.scrollTo(0,0);
}
function setStatus(message){document.querySelector('#status').textContent=message;}
function freshStation(){return {id:base32(randomNumber(),7),created:Date.now()};}
function station() {
  let current=get(localStorage,activeKey);
  if (!current) {
    current=freshStation();
    put(localStorage,activeKey,current);
  }
  return current;
}
const resultKey = code => ns+'entry/'+active.id+'/'+code;
function entries() {
  const prefix=ns+'entry/'+active.id+'/';
  return Object.keys(localStorage).filter(k=>k.startsWith(prefix)).map(k=>get(localStorage,k));
}
function host() {
  active=station();
  attempt=get(sessionStorage,testKey);
  if(attempt && attempt.event===active.id && !localStorage.getItem(resultKey(attempt.code))) {
    if(attempt.score)nameScreen();else testScreen();
    return;
  }
  sessionStorage.removeItem(testKey);
  page('host','Test desk','<h1>Test desk</h1><form id="start-test"><label for="ticket">Finish code from your phone</label><input id="ticket" maxlength="20" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX">'+statusBox+'<button>Start test</button></form>');
  document.querySelector('#start-test').onsubmit=e=>{
    e.preventDefault();
    try{
      const ticket=decodeFinish(active.id,document.querySelector('#ticket').value,Date.now());
      if(active.acceptAfter && ticket.end<active.acceptAfter)throw Error('This code is from before this leaderboard opened.');
      if(localStorage.getItem(resultKey(ticket.code)))throw Error('This code has already been used.');
      attempt={event:active.id,code:ticket.code,poem:ticket.poem,method:ticket.method,draft:''};put(sessionStorage,testKey,attempt);testScreen();
    }catch(error){setStatus(error.message);}
  };
}
function manage(){
  active=station();
  page('manage','Event controls','<h1>Event controls</h1><div class="actions"><a href="#desk">Test desk</a><a href="#board" target="_blank" rel="noopener">Leaderboard</a><a href="sonnet-challenge-poster.pdf">Poster</a></div><div class="actions">'+button('export','Download results',true)+button('new-board','New leaderboard',true)+'</div>');
  on('export',exportResults);
  on('new-board',()=>{
    if(!confirm('Start an empty leaderboard? Current participants should finish first. Download any results you want to keep.'))return;
    const fresh=freshStation();fresh.acceptAfter=fresh.created;put(localStorage,activeKey,fresh);manage();
  });
}
function hintKey(){return ns+'hints/'+attempt.event+'/'+attempt.code;}
function hintRecord(){return get(localStorage,hintKey())||{shown:[],word:0,line:0};}
function testScreen() {
  page('test','Laptop recall','<h1>Sonnet '+attempt.poem+'</h1>'+
    '<form id="submit-test"><label for="draft">Type what you remember</label><textarea id="draft" maxlength="4000" rows="13" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"></textarea><p class="small">Hinted words earn no points.</p><div class="actions"><button id="word-hint" class="secondary" type="button">Give me the next word</button><button id="line-hint" class="secondary" type="button">Give me the next line</button></div><p class="small" role="status" id="hint-status"></p><div class="actions"><button>Finish and score</button>'+ '<button id="cancel-test" class="secondary" type="button">Leave test</button></div></form>');
  const draft=document.querySelector('#draft');draft.value=attempt.draft;draft.focus();
  draft.oninput=()=>{attempt.draft=draft.value;put(sessionStorage,testKey,attempt);};
  const status=document.querySelector('#hint-status');
  function explainHints(record){status.textContent=record.shown.length?record.shown.length+' supplied word points excluded.':'';}
  explainHints(hintRecord());
  for(const type of ['word','line'])on(type+'-hint',()=>{
    const hint=nextHint(attempt.poem,draft.value,type);
    if(!hint){status.textContent='You have reached the end of the sonnet.';return;}
    const record=hintRecord();
    record[type]++;
    const indices=new Set(record.shown);
    for(let i=hint.start;i<hint.end;i++)indices.add(i);
    record.shown=[...indices];
    put(localStorage,hintKey(),record);
    const text=draft.value.trimEnd();
    draft.value=text+(text?(hint.startsLine?'\n':' '):'')+hint.text+' ';
    draft.oninput();draft.focus();draft.setSelectionRange(draft.value.length,draft.value.length);
    explainHints(record);
  });
  document.querySelector('#submit-test').onsubmit=e=>{
    e.preventDefault();
    if(!draft.value.trim()&&!confirm('Submit a blank recall for a score of zero?'))return;
    const hints=hintRecord();
    attempt.score={...grade(attempt.poem,draft.value,hints.shown),wordHints:hints.word,lineHints:hints.line};delete attempt.draft;
    put(sessionStorage,testKey,attempt);nameScreen();
  };
  on('cancel-test',()=>{if(confirm('Leave this test and discard the typed draft?')){sessionStorage.removeItem(testKey);host();}});
}
function percent(s){return (100*s.points/s.total).toFixed(1)+'%';}
function nameScreen() {
  page('name','Test result','<div class="eyebrow">Sonnet '+attempt.poem+'</div><h1>Your recall</h1><div class="score">'+percent(attempt.score)+'</div><p>'+attempt.score.points+' of '+attempt.score.total+' points.</p>'+
    '<form id="post"><label for="alias">Name for the public leaderboard</label><input id="alias" maxlength="24" placeholder="Name or nickname" autocomplete="off"><p class="small">Leave blank for Anonymous. Private scores are saved without a name.</p>'+
    '<div class="actions"><button>Add to leaderboard</button><button id="private" type="button" class="secondary">Finish privately</button></div></form>');
  function finish(visible){
    if(!localStorage.getItem(resultKey(attempt.code))){
      const name=visible?(document.querySelector('#alias').value.trim()||'Anonymous'):'';
      put(localStorage,resultKey(attempt.code),{name,visible,poem:attempt.poem,method:attempt.method||'S',...attempt.score,when:Date.now()});
    }
    localStorage.removeItem(hintKey());sessionStorage.removeItem(testKey);host();
  }
  document.querySelector('#post').onsubmit=e=>{e.preventDefault();finish(true);};
  on('private',()=>finish(false));
}
function exportResults(){
  const rows=[['Sonnet','Display name','On board','Word points','Reference words','Word errors','Accuracy (%)','Practice method','Next-word hints','Next-line hints','Supplied word points']];
  for(const e of entries().sort((a,b)=>a.when-b.when))rows.push([e.poem,e.name,e.visible,e.points,e.total,e.errors,(100*e.points/e.total).toFixed(1),methods[e.method||'S'],e.wordHints||0,e.lineHints||0,e.hintedWords||0]);
  const cell=v=>{let s=String(v);if(/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
  const file=URL.createObjectURL(new Blob([rows.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=file;a.download='sonnet-challenge-'+active.id+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(file),1000);
}
function board() {
  active=station();
  const sorted=entries().filter(r=>r.visible).sort((a,b)=>b.points*a.total-a.points*b.total||a.when-b.when);
  let rank=0,previous;
  const rows=sorted.slice(0,10).map((row,i)=>{
    const displayed=percent(row);
    if(displayed!==previous)rank=i+1;
    previous=displayed;
    return '<tr><td>'+rank+'</td><td>'+esc(row.name)+'</td><td>'+row.poem+'</td><td class="num">'+displayed+'</td></tr>';
  }).join('');
  page('board','Live leaderboard','<h1>Leaderboard</h1><section>'+
    (rows?'<table><thead><tr><th>Rank</th><th>Name</th><th>Sonnet</th><th class="num">Recall</th></tr></thead><tbody>'+rows+'</tbody></table><p class="small">'+(sorted.length>10?'Top 10 · ':'')+sorted.length+' posted '+(sorted.length===1?'score':'scores')+'</p>':'<p class="empty">No scores yet.</p>')+
    '</section>');
}
function phone(eventId) {
  phoneKey=ns+'phone/'+eventId;
  run=get(localStorage,phoneKey);
  if(run){practice();return;}
  const key=phoneKey+'/assignment';
  let assignment=get(localStorage,key);
  if(!assignment){assignment={known:[],poem:nextAssignment([])};put(localStorage,key,assignment);}
  if(!assignment.poem){
    page('phone','Phone practice','<h1>You know all three.</h1>'+button('next-visitor','Next participant',true));
    on('next-visitor',()=>{localStorage.removeItem(key);phone(eventId);});
    return;
  }
  const n=assignment.poem;
  page('phone','Phone practice','<h1>Sonnet '+n+'</h1><p class="verse">'+esc(poems[n][0])+'</p>'+
    button('known','I already know this one',true)+
    Object.entries(methods).map(([id,name])=>'<button class="choice" data-method="'+id+'"><strong>'+name+'</strong> (and start the timer)</button>').join(''));
  on('known',()=>{
    assignment.known.push(n);assignment.poem=nextAssignment(assignment.known);
    put(localStorage,key,assignment);phone(eventId);
  });
  for(const choice of document.querySelectorAll('[data-method]'))choice.onclick=()=>{
    run=newPractice(n,Date.now(),choice.dataset.method);
    if(run.method==='G')startGapLadder();
    saveRun();localStorage.removeItem(key);practice();
  };

}
function saveRun(){put(localStorage,phoneKey,run);}
function remaining(){
  const seconds=Math.max(0,Math.ceil((run.end-Date.now())/1000));
  return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
}
function transition(stage) {
  if(Date.now()>=run.end){finishPhone();return;}
  if(stage==='recall')delete run.delayed;
  run.stage=stage;saveRun();practice();
}
function practice() {
  if(Date.now()>=run.end){finishPhone();return;}
  const lines=poems[run.poem],i=run.line;
  const strip='<div class="strip"><span class="eyebrow">Sonnet '+run.poem+'</span><span class="clock"><b id="clock">'+remaining()+'</b> left</span></div>';
  if(run.method==='R'){
    page('practice','Read the poem',strip+poemText(lines));
    return;
  }
  // An older save has no record of when its lines were last visible.
  if(!run.exposures){
    const known=run.ladder?Object.keys(run.ladder.reviews).map(Number):run.cards.map(c=>c.line);
    showLines(run,known,Date.now());showLines(run,[],Date.now());
  }
  if(run.method==='G'){
    if(run.ladder)ladderPractice(strip);else gapPractice(strip);
    return;
  }
  if(run.stage==='spacing'){spacingPractice(strip,run.cards);return;}
  const whole=['whole','compare'].includes(run.stage);
  const cue=i?[i-1]:[];
  const all=lines.map((_,j)=>j);
  const shown=whole?(run.stage==='compare'?all:[]):run.stage==='recall'?cue:[...cue,i];
  showLines(run,shown,Date.now());
  if(run.stage==='recall')run.delayed??=independent(run,i,Date.now());
  saveRun();
  let content;
  if(whole) {
    content='<h2>From the beginning</h2><p>Say as much of the poem as you can, in order.</p>'+
      (run.stage==='compare'?'<div class="card">'+lines.map(l=>'<div>'+esc(l)+'</div>').join('')+'</div>':'')+
      '<div class="actions">'+button('whole-toggle',run.stage==='compare'?'Hide poem':'Check my recall')+button('return-line','Review a line',true)+'</div>';
  }else{
    const show=run.stage==='study'||run.stage==='check';
    content='<p class="eyebrow">Line '+(i+1)+' of 14</p><div class="card">'+
      (i?'<p class="small">Preceding line</p><p class="verse cue">'+esc(lines[i-1])+'</p>':'<p class="small">Opening line</p>')+
      (show?'<p class="verse">'+esc(lines[i])+'</p>':'<h2>'+ (i?'What comes next?':'How does the poem begin?')+'</h2>')+'</div>';
    if(run.stage==='check')content+='<div class="actions">'+button('again','Missed it',true)+button('hard','Got it slowly',true)+button('good','Got it')+'</div>';
    else content+='<div class="actions">'+(show?button('hide','Hide and recall'):button('show','Check the line'))+'</div>';
  }
  page('practice','Line recall',strip+content+
    (!whole?'<details><summary>Read the whole sonnet</summary><p>'+lines.map(esc).join('<br>')+'</p></details>':''));
  const peek=app.querySelector('details');
  if(peek)peek.ontoggle=()=>{
    if(peek.open && run.stage==='recall')run.delayed=false;
    showLines(run,peek.open?all:shown,Date.now());saveRun();
  };
  if(whole) {
    on('whole-toggle',()=>transition(run.stage==='compare'?'whole':'compare'));
    on('return-line',()=>{
      run.line=run.cards.slice().sort((a,b)=>a.due-b.due)[0].line;transition('recall');
    });
  }else if(run.stage==='check'){
    for(const rating of ['again','hard','good'])on(rating,()=>{
      if(Date.now()>=run.end){finishPhone();return;}
      showLines(run,[],Date.now());rateLine(run,rating,Date.now());saveRun();practice();
    });
  }else if(run.stage==='study')on('hide',()=>transition('recall'));
  else on('show',()=>{workedOn(run,[i]);transition('check');});
}
function poemText(lines){
  return '<div class="poem-text">'+lines.map((l,i)=>'<div'+([4,8,12].includes(i)?' class="stanza"':'')+'>'+esc(l)+'</div>').join('')+'</div>';
}
function gapPractice(strip){
  const i=run.line, lines=poems[run.poem], gap=gapFor(run);
  const read=run.stage==='study', checked=run.stage==='gap-feedback';
  const line=esc(gap.before)+' <strong aria-label="missing words">_____</strong> '+esc(gap.after);
  page('practice','Typed gap fill',strip+'<p class="eyebrow">Line '+(i+1)+' of 14</p>'+
    (i?'<p class="small">Preceding line</p><p class="cue">'+esc(lines[i-1])+'</p>':'')+
    (read?'<p class="verse">'+esc(lines[i])+'</p>'+button('gap-hide','Hide words'):
    '<p class="verse">'+line+'</p>'+(checked?
      '<p role="status">'+(run.gapCorrect?'Correct.':'The missing words were <strong>'+esc(gap.answer)+'</strong>.')+'</p>'+button('gap-next',run.gapCorrect?'Continue':'Try this gap again'):
      '<form id="gap-form"><label for="gap-answer">Type the missing words</label><input id="gap-answer" autocomplete="off" autocorrect="off" spellcheck="false"><div class="actions"><button>Check answer</button></div></form>')));
  if(read){on('gap-hide',()=>transition('recall'));return;}
  if(checked){
    on('gap-next',()=>{
      if(Date.now()>=run.end){finishPhone();return;}
      if(!run.gapCorrect){run.gapDraft='';transition('recall');return;}
      // Finish the current prompt in an older saved run before switching to its stanza.
      startGapLadder(Math.floor(i/4)*4);
      delete run.gapDraft;delete run.gapCorrect;delete run.gapMissed;saveRun();practice();
    });return;
  }
  const input=document.querySelector('#gap-answer');
  input.value=run.gapDraft||'';input.focus();input.oninput=()=>{run.gapDraft=input.value;saveRun();};
  document.querySelector('#gap-form').onsubmit=e=>{
    e.preventDefault();
    run.gapCorrect=align(gap.answer,input.value).every(op=>op.kind==='ok');
    if(!run.gapCorrect)run.gapMissed=true;
    transition('gap-feedback');
  };
}
// Each stanza moves through nested gaps, then independent recall from the preceding line.
function startGapLadder(first=0){
  const lines=poems[run.poem];
  run.ladder={first,next:first,round:1,anchors:lines.map(line=>randomNumber()%line.split(/\s+/).length),reviews:{},task:null};
  setLadderTask('read',stanzaLines());
}
function stanzaLines(){
  const first=run.ladder.first;
  return poems[run.poem].slice(first,first+4).map((_,i)=>first+i);
}
function setLadderTask(kind,lines){
  run.ladder.task={kind,lines,pending:lines.slice(),drafts:{}};
}
function lineGap(i,repair=false){
  const {anchors,round}=run.ladder;
  const words=poems[run.poem][i].split(/\s+/);
  const size=repair?words.length-1:Math.min(round,words.length-1);
  const start=Math.max(0,Math.min(words.length-size,anchors[i]-Math.floor((size-1)/2)));
  return {before:words.slice(0,start).join(' '),answer:words.slice(start,start+size).join(' '),after:words.slice(start+size).join(' '),canGrow:size<words.length-1};
}
// Give the learner something else to retrieve while the next check becomes due.
function spacingPractice(strip,cards){
  const now=Date.now();
  showLines(run,[],now);
  const pending=cards.filter(c=>!c.confirmed).sort((a,b)=>a.due-b.due);
  const target=pending[0];
  const other=cards.find(c=>c.line!==target.line);
  const prompt=other?'Practise line '+(other.line+1)+' aloud from memory.':'Say the lines you remember aloud.';
  page('practice','Spaced practice',strip+'<p>'+prompt+'</p>'+button('spaced-done','Done'));
  on('spaced-done',()=>{
    if(other)workedOn(run,[other.line]);
    saveRun();
    if(!resumeDueCheck()){
      const done=document.querySelector('#spaced-done');done.disabled=true;
      done.textContent='Next check shortly';
    }
  });
  saveRun();
}
function resumeDueCheck(){
  const now=Date.now();
  if(now>=run.end){finishPhone();return true;}
  const b=run.ladder;
  const cards=b?Object.values(b.reviews):run.cards;
  const next=cards.filter(c=>!c.confirmed&&c.due<=now&&independent(run,c.line,now))
    .sort((a,b)=>a.due-b.due)[0];
  if(!next)return false;
  if(b)setLadderTask('recall',[next.line]);
  else{run.line=next.line;run.stage='recall';delete run.delayed;}
  saveRun();practice();return true;
}
function reviewBetweenRounds(){
  const b=run.ladder;
  const current=stanzaLines();
  const due=Object.keys(b.reviews).map(Number).filter(i=>!current.includes(i)&&b.reviews[i].due<=Date.now()&&independent(run,i,Date.now()))
    .sort((i,j)=>b.reviews[i].due-b.reviews[j].due);
  if(!due.length)return;
  b.resume=b.task;
  setLadderTask('recall',[due[0]]);
}
function advanceLadder(){
  const b=run.ladder,t=b.task,lines=stanzaLines();
  if(t.kind==='read'){setLadderTask('gap',lines);return;}
  if(t.missed.length){
    if(t.kind==='recall'){
      for(const i of t.missed){
        b.reviews[i]={line:i,confirmed:false,interval:0,due:Date.now()+firstCheckDelay};
      }
      b.retry=t.lines;
      b.repaired=t.missed;
      setLadderTask('repair',t.missed);
    }else{
      t.pending=t.missed;t.drafts={};delete t.missed;
    }
    return;
  }
  if(t.kind==='repair'){
    setLadderTask('recall',b.retry);delete b.retry;return;
  }
  if(t.kind==='gap'){
    if(lines.some(i=>lineGap(i).canGrow)){
      b.round++;setLadderTask('gap',lines);reviewBetweenRounds();
    }else setLadderTask('recall',[b.next]);
    return;
  }
  for(const i of t.lines){
    const card=b.reviews[i]??={line:i};
    card.line=i;
    gradePractice(card,t.delayed?.includes(i)&&!b.repaired?.includes(i),false,Date.now());
  }
  const repaired=!!b.repaired;
  delete b.repaired;
  if(b.resume){b.task=b.resume;delete b.resume;return;}
  const all=poems[run.poem].map((_,i)=>i);
  if(t.lines.length===all.length){
    b.verifyWhole=true;
    for(const i of all){
      if(!t.delayed?.includes(i)||repaired){
        b.reviews[i]={line:i,confirmed:false,interval:0,due:Date.now()+firstCheckDelay};
      }
    }
  }
  if(!b.checking && b.next<lines.at(-1)){
    setLadderTask('recall',[++b.next]);return;
  }
  // Older saves used the review entry itself as proof of mastery.
  // Their previous work is intact, but still needs an independent check.
  const pending=Object.entries(b.reviews).filter(([,c])=>!c.confirmed);
  if(pending.length){
    b.checking=true;
    for(const [i,c] of pending)c.line=Number(i);
    const next=pending.map(([,c])=>c).filter(c=>c.due<=Date.now()&&independent(run,c.line,Date.now()))
      .sort((a,b)=>a.due-b.due)[0];
    if(next)setLadderTask('recall',[next.line]);
    else setLadderTask('spacing',lines);
    return;
  }
  delete b.checking;
  if(b.verifyWhole){delete b.verifyWhole;setLadderTask('complete',all);return;}
  const unlearned=all.find(i=>!b.reviews[i]);
  if(unlearned!==undefined){
    b.first=b.next=unlearned;b.round=1;setLadderTask('read',stanzaLines());return;
  }
  setLadderTask('recall',all);
}
function ladderPractice(strip){
  const b=run.ladder,t=b.task,lines=poems[run.poem],recall=t.kind==='recall';
  if(t.kind==='spacing'){spacingPractice(strip,Object.values(b.reviews));return;}
  const cue=t.lines[0]>0?[t.lines[0]-1]:[];
  const shown=recall&&!t.missed?cue:t.kind==='complete'?[]:[...cue,...t.lines];
  showLines(run,shown,Date.now());
  if(recall&&!t.missed)t.delayed??=t.lines.filter(i=>independent(run,i,Date.now()));
  saveRun();
  if(t.kind==='complete'){
    page('practice','Sonnet recalled',strip+'<h2>Sonnet recalled</h2>'+button('repeat-recall','Practise again',true));
    on('repeat-recall',()=>{setLadderTask('recall',t.lines);saveRun();practice();});
    return;
  }
  const first=t.lines[0],last=t.lines.at(-1);
  const label=first===last?'Line '+(first+1):'Lines '+(first+1)+'–'+(last+1);
  let html=strip+'<p class="eyebrow">'+label+'</p>';
  if(first>0)html+='<p class="small">Preceding line</p><p class="cue">'+esc(lines[first-1])+'</p>';
  if(t.kind==='read'){
    page('practice','Typed gap fill',html+poemText(t.lines.map(i=>lines[i]))+button('gap-start','Hide words'));
    on('gap-start',move);return;
  }
  if(recall&&!t.missed)html+=t.lines.length===1?'<p>Type the line from memory.</p>':'<p>Type the sonnet from memory.</p>';
  html+='<form id="ladder-form">';
  for(const i of t.lines){
    if(!t.pending.includes(i)){html+='<p>'+esc(lines[i])+'</p>';continue;}
    const g=recall?{before:'',answer:lines[i],after:''}:lineGap(i,t.kind==='repair');
    let middle;
    if(t.missed){
      middle=t.missed.includes(i)?'<span class="error"><del>'+esc(t.drafts[i]||'—')+'</del> <strong>'+esc(g.answer)+'</strong></span>':esc(g.answer);
    }else{
      const name=recall?'Recall line ':'Missing words on line ';
      middle='<input data-gap-line="'+i+'" aria-label="'+name+(i+1)+'" style="display:inline-block;width:min(100%,'+(recall?42:Math.min(36,Math.max(8,g.answer.length+3)))+'ch)" maxlength="300" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" value="'+esc(t.drafts[i]||'')+'">';
    }
    html+='<p>'+[esc(g.before),middle,esc(g.after)].filter(Boolean).join(' ')+'</p>';
  }
  if(t.missed){
    const next=t.missed.length?(recall?'Repair missed lines':'Retry missed gaps'):t.kind==='gap'&&t.lines.some(i=>lineGap(i).canGrow)?'Widen gaps':'Continue';
    html+='<p role="status">'+(t.missed.length?t.missed.length+' to retry.':'Correct.')+'</p>'+button('gap-advance',next);
  }else html+='<button>'+(recall?'Check recall':'Check gaps')+'</button>';
  page('practice','Typed gap fill',html+'</form>');
  const form=document.querySelector('#ladder-form');
  const fields=[...form.querySelectorAll('input')];
  fields.forEach((input,j)=>{
    input.oninput=()=>{t.drafts[input.dataset.gapLine]=input.value;saveRun();};
    input.enterKeyHint=j===fields.length-1?'done':'next';
    input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&fields[j+1]){e.preventDefault();fields[j+1].focus();}};
  });
  form.onsubmit=e=>{
    e.preventDefault();
    if(Date.now()>=run.end){finishPhone();return;}
    if(t.missed){move();return;}
    workedOn(run,t.pending);
    t.missed=t.pending.filter(i=>{
      const expected=recall?lines[i]:lineGap(i,t.kind==='repair').answer;
      return align(expected,t.drafts[i]||'').some(op=>op.kind!=='ok');
    });
    saveRun();practice();
  };
  function move(){
    if(Date.now()>=run.end){finishPhone();return;}
    showLines(run,[],Date.now());advanceLadder();saveRun();practice();
  }
}
function finishLearningNow(){
  if(!confirm('Finish learning and go to the test?'))return;
  const saved=get(localStorage,phoneKey);
  if(!saved){route();return;}
  run=saved;
  const now=Date.now();
  if(now<run.end){
    const method=run.method||'S';
    run.end=now;
    run.ticket=method+makeTicket('print-'+method,run.poem,now,randomNumber()%32768);
    saveRun();
  }
  finishPhone();
}
function finishPhone() {
  const formatted=run.ticket.slice(0,4)+'-'+run.ticket.slice(4,8)+'-'+run.ticket.slice(8);
  page('ticket','Finish code','<h1>Finish code</h1><div class="code">'+formatted+'</div><p>Enter this code on the laptop.</p><details><summary>Next participant</summary>'+button('new-phone','Start again',true)+'</details>');
  on('new-phone',()=>{if(confirm('Have you finished with this code?')){localStorage.removeItem(phoneKey);route();}});
}
function tick(){
  if(screen!=='practice')return;
  if(Date.now()>=run.end){finishPhone();return;}
  document.querySelector('#clock').textContent=remaining();
  if(run.ladder?.task.kind==='spacing'||run.stage==='spacing'){resumeDueCheck();return;}
  if(run.method!=='G'&&run.stage==='whole'&&run.cards.some(c=>c.due<=Date.now()&&independent(run,c.line,Date.now()))){
    chooseSelfLine(run,Date.now());saveRun();practice();
  }
}
function route() {
  const hash=location.hash.slice(1);
  if(hash==='manage')manage();
  else if(hash==='board')board();
  else if(/^practice-[0-9A-HJKMNP-TV-Z]{7}$/.test(hash))phone(hash.slice(9));
  else if(hash==='desk')host();
  else phone(printedEntry);
}
window.addEventListener('storage',e=>{
  if(screen==='board' && (!e.key || e.key===activeKey||e.key.startsWith(ns+'entry/')))board();
  if(phoneKey&&e.key===phoneKey&&['phone','practice','ticket'].includes(screen))route();
  if(['host','test','name'].includes(screen)&&e.key===activeKey)host();
});
window.addEventListener('hashchange',route);
window.addEventListener('pageshow',tick);
document.addEventListener('visibilitychange',tick);
setInterval(tick,250);
try {
  const probe=ns+'storage-check';localStorage.setItem(probe,'1');localStorage.removeItem(probe);
  route();
}catch(error){
  page('error','Setup','<h1>Couldn’t open the challenge</h1><p>Allow local browser storage and reload the page. If you opened the file directly, use the hosted stall address.</p>');
  console.error(error);
}
