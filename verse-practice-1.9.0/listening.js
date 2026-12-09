// Compatibility with sessions from the discontinued listening trial.
const RECORDED=[33,35,43,47,87,90,147];
function retireListening(session){
  if(session.trial&&session.trial.endedAtStudyMs===undefined){
    session.trial.endedAtStudyMs=session.used;
    session.events.push(publicEvent({type:'trial-end',studyMs:session.used,
      elapsedMs:Math.max(0,Date.now()-session.started)}));
  }
  if(session.phase==='answer'&&['compare','dictate','dictated'].includes(session.audioStage)){
    // A revealed or dictated answer resumes as a fresh typed retry on the same card.
    if(session.audioStage==='dictate'&&session.drafts.some(Boolean)){
      session.interruptedDictation={n:session.q.n,at:session.q.at,drafts:session.drafts.slice()};
    }
    session.drafts=session.q.refs.map(()=>'');
    session.q.retry=true;
  }
  delete session.audioStage;
  delete session.trialRequested;
}
function trialReport(){
  if(!s.trial)return null;
  const end=s.events.findIndex(e=>e.type==='trial-end');
  const history=end<0?s.events:s.events.slice(0,end);
  const finished=s.phase==='results'||s.phase.startsWith('daily');
  return {seed:s.trial.seed,endedAtStudyMs:s.trial.endedAtStudyMs,assignments:s.trial.assignments.map(({n,method,studyMs})=>{
    const whole=history.findLast(e=>e.type==='practice-answer'&&e.n===n&&e.question==='whole');
    const prompt=history.find(e=>e.type==='prompt'&&e.n===n);
    const final=finished&&s.exam.find(r=>r.n===n);
    return {n,method,studyMs,span:prompt?.span||1,latestWholeAccuracy:whole?.accuracy??null,
      introduced:!!prompt,finalAccuracy:final?adjusted(final):null};
  })};
}
