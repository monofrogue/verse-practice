// Continued practice has its own session, clock and activity log.
const experimentKey='verse-practice/experiment/1';
const continuedKey='verse-practice/studied/1';
function studiedNumbers(source){
  const seen=new Set(source.cards.map(c=>c.n));
  return source.order.filter(n=>seen.has(n));
}
function continuedSession(source,numbers){
  const list=studiedNumbers(source).filter(n=>numbers.includes(n));
  if(!list.length)throw Error('Choose at least one studied sonnet.');
  const session={...fresh(),continued:true,list,order:list.slice(),studySeed:source.studySeed,
    overlap:!!source.overlap,lineCost:source.lineCost,cards:structuredClone(source.cards.filter(c=>list.includes(c.n)))};
  const trial=source.quatrains;
  const practice=trial?.practice.filter(n=>list.includes(n))||[];
  if(practice.length){
    session.quatrains={baseline:[],practice,done:{},shortRounds:{}};
    for(const n of practice){
      session.quatrains.done[n]=trial.done[n].slice();
      session.quatrains.shortRounds[n]=trial.shortRounds?.[n]?.slice()||[];
    }
  }
  for(const c of session.cards.filter(c=>c.at===-1)){
    const daily=source.daily.find(d=>d.n===c.n);
    if(daily&&!c.needsCheck)c.due=daily.due;
  }
  return session;
}
function continuedSetup(){
  const raw=localStorage.getItem(experimentKey);
  const source=raw?JSON.parse(raw):fresh();
  const numbers=studiedNumbers(source);
  document.querySelector('#clock').textContent='0:00:00';
  side.innerHTML='<a href="./index.html">Original experiment</a>';
  const choices=numbers.length>7;
  const roster=choices?'<fieldset><legend>Choose the seven you studied</legend>'+numbers.map((n,i)=>
    '<label class="poem-choice"><input type="checkbox" name="studied" value="'+n+'"'+(i<7?' checked':'')+'> Sonnet '+n+'</label>').join('')+'</fieldset>':'<p>'+numbers.map(n=>'Sonnet '+n).join(', ')+'</p>';
  page.innerHTML=title('Continued practice','Your studied sonnets')+(numbers.length?roster+
    controls(action('begin-continued','Practise these '+Math.min(7,numbers.length)+' sonnets',true))+
    '<p class="hint" id="selection-status" role="status"></p>':'<p>To find your studied sonnets, open the original experiment in the browser you used to study, or restore its private backup there.</p>')+
    controls(action('restore','Restore a continued-practice backup'));
  const start=page.querySelector('[data-action="begin-continued"]');
  if(!start)return;
  start.focus();
  start.onclick=e=>{
    e.stopPropagation();
    const selected=choices?Array.from(page.querySelectorAll('[name="studied"]:checked'),el=>Number(el.value)):numbers;
    if(choices&&selected.length!==7){page.querySelector('#selection-status').textContent='Choose seven sonnets to continue.';return;}
    s=continuedSession(source,selected);
    s.started=s.timer=Date.now();log('start');next();
  };
}
