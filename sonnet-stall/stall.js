'use strict';
const app = document.querySelector('#app');
const mode = document.querySelector('#mode');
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
  screen=kind; mode.textContent=label;
  app.className=kind==='board'?'board':['phone','practice','ticket'].includes(kind)?'practice':'';
  app.innerHTML=html;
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
  page('host','Test desk','<div class="eyebrow">The Sonnet Challenge</div><h1>The test desk</h1><section>'+
    '<h2>Ready to recite?</h2><p class="lede">Put your phone aside after reading the finish code. Type what you remember on this laptop.</p>'+
    '<form id="start-test"><label for="ticket">Finish code from your phone</label><input id="ticket" maxlength="20" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX">'+statusBox+'<button>Open my test</button></form>'+
    '<details class="host-tools"><summary>Stall setup</summary><p>Extend your desktop. Open the leaderboard, move that window to monitor two and make it full screen.</p>'+
    '<p><a class="button secondary" href="#board" target="_blank" rel="noopener">Open leaderboard</a></p>'+
    '<p><a href="sonnet-challenge-poster.pdf" target="_blank" rel="noopener">Print the participant QR poster</a> · <a href="./index.html" target="_blank" rel="noopener">Preview phone practice</a></p>'+
    '<div class="actions">'+button('export','Download results',true)+button('new-board','Start a fresh leaderboard',true)+'</div></details></section>');
  document.querySelector('#start-test').onsubmit=e=>{
    e.preventDefault();
    try{
      const ticket=decodeFinish(active.id,document.querySelector('#ticket').value,Date.now());
      if(active.acceptAfter && ticket.end<active.acceptAfter)throw Error('This code is from before this leaderboard opened.');
      if(localStorage.getItem(resultKey(ticket.code)))throw Error('This code has already been used.');
      attempt={event:active.id,code:ticket.code,poem:ticket.poem,method:ticket.method,draft:''};put(sessionStorage,testKey,attempt);testScreen();
    }catch(error){setStatus(error.message);}
  };
  on('export',exportResults);
  on('new-board',()=>{
    if(!confirm('Start an empty leaderboard? Current participants should finish first. Download any results you want to keep.'))return;
    const fresh=freshStation();fresh.acceptAfter=fresh.created;put(localStorage,activeKey,fresh);host();
  });
}
function hintKey(){return ns+'hints/'+attempt.event+'/'+attempt.code;}
function hintRecord(){return get(localStorage,hintKey())||{shown:[],word:0,line:0};}
function testScreen() {
  page('test','Laptop recall','<div class="eyebrow">Laptop recall</div><h1>Sonnet '+attempt.poem+'</h1><p>Type as much as you remember, in order. You can leave gaps. Line breaks, capitals and punctuation are optional.</p>'+
    '<form id="submit-test"><label for="draft">Your recall</label><textarea id="draft" maxlength="4000" rows="13" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"></textarea><p class="small">Hints append to the end of your answer. A line hint supplies the rest of the current line. Supplied words earn no points.</p><div class="actions"><button id="word-hint" class="secondary" type="button">Give me the next word</button><button id="line-hint" class="secondary" type="button">Give me the next line</button></div><p class="small" role="status" id="hint-status"></p><div class="actions"><button>Finish and score</button>'+ '<button id="cancel-test" class="secondary" type="button">Leave test</button></div></form>');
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
  page('name','Test result','<div class="eyebrow">Sonnet '+attempt.poem+'</div><h1>Your recall</h1><div class="score">'+percent(attempt.score)+'</div><p>'+attempt.score.points+' of '+attempt.score.total+' word points. Missing, extra and incorrect words cost one point each. Supplied words earn no points. Hints supplied '+(attempt.score.hintedWords||0)+' word points.</p>'+
    '<form id="post"><label for="alias">Name for the public leaderboard</label><input id="alias" maxlength="24" placeholder="Name or nickname" autocomplete="off"><p class="small">Leave blank to appear as Anonymous. Posting shows your name and score on the second monitor. Finishing privately keeps only an unnamed result for the organiser.</p>'+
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
  page('board','Live leaderboard','<div class="eyebrow">The Sonnet Challenge</div><h1>Leaderboard</h1><section>'+
    (rows?'<table><thead><tr><th>Rank</th><th>Name</th><th>Sonnet</th><th class="num">Recall</th></tr></thead><tbody>'+rows+'</tbody></table><p class="small">'+(sorted.length>10?'Top 10 · ':'')+sorted.length+' posted '+(sorted.length===1?'score':'scores')+'</p>':'<p class="empty">The first score will appear here.</p>')+
    '<p class="small">Scores show the percentage of the whole poem recalled. Supplied words earn no points. Equal scores share a rank.</p></section>');
}
function phone(eventId) {
  phoneKey=ns+'phone/'+eventId;
  run=get(localStorage,phoneKey);
  if(run){practice();return;}
  const key=phoneKey+'/assignment';
  let assignment=get(localStorage,key);
  if(!assignment){assignment={known:[],poem:nextAssignment([])};put(localStorage,key,assignment);}
  if(!assignment.poem){
    page('phone','Phone practice','<div class="eyebrow">The Sonnet Challenge</div><h1>You know all three.</h1><p>This round uses unfamiliar poems. Thank you for checking.</p>'+button('next-visitor','Next participant',true));
    on('next-visitor',()=>{localStorage.removeItem(key);phone(eventId);});
    return;
  }
  const n=assignment.poem;
  page('phone','Phone practice','<div class="eyebrow">Your random assignment</div><h1>Sonnet '+n+'</h1><p class="verse">'+esc(poems[n][0])+'</p>'+
    button('known','I already know this one',true)+'<h2 class="method-title">How will you learn it?</h2><p class="small">Choosing a method starts your fifteen minutes.</p>'+
    Object.entries(methods).map(([id,name])=>'<button class="choice" data-method="'+id+'"><strong>'+name+'</strong><span>'+descriptions[id]+'</span></button>').join(''));
  on('known',()=>{
    assignment.known.push(n);assignment.poem=nextAssignment(assignment.known);
    put(localStorage,key,assignment);phone(eventId);
  });
  for(const choice of document.querySelectorAll('[data-method]'))choice.onclick=()=>{
    run=newPractice(n,Date.now(),choice.dataset.method);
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
  run.stage=stage;saveRun();practice();
}
function practice() {
  if(Date.now()>=run.end){finishPhone();return;}
  const lines=poems[run.poem],i=run.line;
  const strip='<div class="strip"><span class="eyebrow">Sonnet '+run.poem+'</span><span class="clock"><b id="clock">'+remaining()+'</b> left</span></div>';
  if(run.method==='R'){
    page('practice','Read the poem',strip+'<h1>Sonnet '+run.poem+'</h1>'+poemText(lines));
    return;
  }
  if(run.method==='G'){gapPractice(strip);return;}
  const whole=['whole','compare'].includes(run.stage);
  let content;
  if(whole) {
    content='<h2>From the beginning</h2><p>Say as much of the poem as you can, in order.</p>'+
      (run.stage==='compare'?'<div class="card">'+lines.map(l=>'<div>'+esc(l)+'</div>').join('')+'</div>':'')+
      '<div class="actions">'+button('whole-toggle',run.stage==='compare'?'Hide poem':'Check my recall')+button('return-line','Review a line',true)+'</div>';
  }else{
    const show=run.stage==='study'||run.stage==='check';
    content='<p class="eyebrow">Line '+(i+1)+' of 14</p><div class="card">'+
      (i?'<p class="small">Preceding line</p><p class="verse cue">'+esc(lines[i-1])+'</p>':'<p class="small">Opening line</p>')+
      (show?'<p class="verse">'+esc(lines[i])+'</p>':'<h2>'+ (i?'What comes next?':'How does the poem begin?')+'</h2><p>Say the line aloud or to yourself, then check it.</p>')+'</div>';
    if(run.stage==='check')content+='<p>How did you do?</p><div class="actions">'+button('again','Missed it',true)+button('hard','Got it slowly',true)+button('good','Got it')+'</div>';
    else content+='<div class="actions">'+(show?button('hide','Hide and recall'):button('show','Check the line'))+'</div>';
  }
  page('practice','Line recall',strip+content+
    (!whole?'<details><summary>Read the whole sonnet</summary><p>'+lines.map(esc).join('<br>')+'</p></details>':''));
  if(whole) {
    on('whole-toggle',()=>transition(run.stage==='compare'?'whole':'compare'));
    on('return-line',()=>{
      run.line=run.cards.slice().sort((a,b)=>a.due-b.due)[0].line;transition('recall');
    });
  }else if(run.stage==='check'){
    for(const rating of ['again','hard','good'])on(rating,()=>{
      if(Date.now()>=run.end){finishPhone();return;}
      rateLine(run,rating,Date.now());saveRun();practice();
    });
  }else if(run.stage==='study')on('hide',()=>transition('recall'));
  else on('show',()=>transition('check'));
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
      const card=run.cards[i];
      if(!run.gapMissed)card.gapSize=(card.gapSize||1)+1;
      rateLine(run,run.gapMissed?'hard':'good',Date.now());
      delete run.gapMissed;
      // With every line introduced, continue with the earliest scheduled gap.
      if(run.stage==='whole'){run.line=run.cards.slice().sort((a,b)=>a.due-b.due)[0].line;run.stage='recall';}
      delete run.gapDraft;delete run.gapCorrect;saveRun();practice();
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
function finishPhone() {
  const formatted=run.ticket.slice(0,4)+'-'+run.ticket.slice(4,8)+'-'+run.ticket.slice(8);
  page('ticket','Time for the test','<div class="eyebrow">Sonnet '+run.poem+' · Time is up</div><h1>Over to the laptop.</h1>'+
    '<p>Show this finish code at the test desk. If someone is typing, keep this screen open while you wait.</p><div class="code">'+formatted+'</div>'+
    '<p class="small">The code identifies your sonnet. You’ll choose a display name after the test.</p>'+
    '<details><summary>Another participant on this phone?</summary><p>Keep the finish code until the test is submitted.</p>'+button('new-phone','Start another participant',true)+'</details>');
  on('new-phone',()=>{if(confirm('Have you finished with this code?')){localStorage.removeItem(phoneKey);route();}});
}
function tick(){
  if(screen!=='practice')return;
  if(Date.now()>=run.end){finishPhone();return;}
  document.querySelector('#clock').textContent=remaining();
  if(run.stage==='whole'&&nextDue(run,Date.now())){saveRun();practice();}
}
function route() {
  const hash=location.hash.slice(1);
  if(hash==='board')board();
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
