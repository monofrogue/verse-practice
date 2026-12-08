function parseScene(script){
  if(typeof script!=='string'||script.length>100000)throw Error('Use a scene of up to 100,000 characters.');
  const turns=[];
  let speaker='',lines=[];
  function finish(){
    if(!speaker)return;
    const text=lines.join('\n').trim();
    if(!words(text).length)throw Error('Add dialogue for '+speaker+'.');
    turns.push({speaker,text});
  }
  const dialogue=script.replace(/\[[^\]]*\]/g,' ');
  for(const raw of dialogue.split(/\r\n?|\n/)){
    const line=raw.trim();
    if(!line)continue;
    const heading=line.match(/^([\p{L}\p{N}][\p{L}\p{M}\p{N} .’'_-]{0,59}):\s*(.*)$/u);
    if(heading){
      finish();speaker=heading[1].trim().toUpperCase();lines=heading[2]?[heading[2]]:[];
    }else{
      if(!speaker)throw Error('Start each speech with a speaker name followed by a colon.');
      lines.push(line);
    }
  }
  finish();
  if(!turns.length)throw Error('Enter the dialogue for your scene.');
  return turns;
}
function readScene(input){
  const name=typeof input.name==='string'?input.name.trim():'';
  const role=typeof input.role==='string'?input.role.trim().toUpperCase():'';
  if(!name||name.length>120)throw Error('Give the scene a title of 1–120 characters.');
  if(!Number.isInteger(input.minutes)||input.minutes<1||input.minutes>480)throw Error('Choose a study duration of 1–480 minutes.');
  const turns=parseScene(input.script),poems=[];
  turns.forEach((turn,i)=>{
    if(turn.speaker!==role)return;
    if(turn.text.length>5000||words(turn.text).length>700)throw Error('Split speeches longer than 5,000 characters or 700 words into shorter cues.');
    poems.push({title:'Speech '+(poems.length+1),text:turn.text,cue:i?turns[i-1]:null});
  });
  if(!poems.length||poems.length>100)throw Error('Choose a role with 1–100 speeches in this scene.');
  return {format:'verse-scene-v1',name,minutes:input.minutes,role,script:input.script,poems};
}
function isPlay(){return collection?.format==='verse-scene-v1';}
function sceneCue(n){
  const cue=collection.poems[n-1].cue;
  return cue?tag('Cue · '+esc(cue.speaker))+quote(cue.text):tag('Start of scene');
}
function chooseSpeech(session,now){
  const next=session.order.find(n=>!session.cards.some(c=>c.n===n));
  const review=session.cards.slice().sort((a,b)=>a.due-b.due)[0];
  if(next!==undefined&&(!review||review.due>now||session.streak>=2)){
    const card=newCard(next,-1);session.cards.push(card);session.streak=0;
    return {card,read:true,reason:'new-speech'};
  }
  session.streak++;
  return {card:review,read:false,reason:review.due<=now?'due':'consolidate'};
}
function sceneBuilder(){
  return '<details id="scene-builder"><summary>Add a play scene</summary><form id="scene-form">'+
    '<label>Scene title<input id="scene-name" required maxlength="120"></label>'+
    '<label>Dialogue<textarea id="scene-script" rows="8" required maxlength="100000" placeholder="ALEX: Did you bring the key?\nSAM: I left it by the gate."></textarea></label>'+
    hint('Start each speech with the speaker’s name and a colon. A speech may continue across lines. Put stage directions in square brackets.')+
    '<label>Your role<select id="scene-role" required></select></label>'+
    '<label>Study time in minutes<input id="scene-minutes" type="number" min="1" max="480" value="30" required></label>'+
    '<p id="scene-status" role="status"></p><button class="primary">Save scene</button></form></details>';
}
function bindSceneBuilder(store){
  const form=page.querySelector('#scene-form'),script=form.querySelector('#scene-script');
  const select=form.querySelector('#scene-role'),status=form.querySelector('#scene-status');
  function updateRoles(){
    const old=select.value;
    select.replaceChildren(new Option('Choose a role',''));
    status.textContent='';
    if(!script.value.trim())return;
    try{
      const roles=new Set(parseScene(script.value).map(t=>t.speaker));
      for(const r of roles)select.add(new Option(r,r));
      if(roles.has(old))select.value=old;
      else if(roles.size===1)select.selectedIndex=1;
    }catch(error){status.textContent=error.message;}
  }
  script.oninput=updateRoles;updateRoles();
  form.onsubmit=e=>{
    e.preventDefault();
    try{
      store({format:'verse-scene-v1',name:form.querySelector('#scene-name').value,minutes:Number(form.querySelector('#scene-minutes').value),script:script.value,role:select.value});
      form.reset();updateRoles();page.querySelector('#scene-builder').open=false;
    }catch(error){status.textContent=error.message;}
  };
}
