// The phone carries the poem and finishing time to the laptop in a short ticket.
const poemIds = [23, 52, 97];
const themes = {23:'A tongue-tied actor',52:'A locked treasure chest',97:'A winter of absence'};
const duration = 15 * 60 * 1000;
const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const epoch = Date.UTC(2025, 0, 1);
const randomNumber = () => crypto.getRandomValues(new Uint32Array(1))[0];
function base32(number, size) {
  let text = '';
  do {
    text = alphabet[number % 32] + text;
    number = Math.floor(number / 32);
  } while (number);
  return text.padStart(size, '0');
}
function checkDigits(eventId, data) {
  let sum = 17;
  for (const char of eventId + data) sum = (sum * 31 + char.charCodeAt(0)) % 1021;
  return base32(sum, 2);
}
function makeTicket(eventId, poem, end, salt) {
  const seconds = Math.ceil((end - epoch) / 1000);
  const packed = (seconds * 32768 + salt) * 3 + poemIds.indexOf(poem);
  const data = base32(packed, 9);
  return data + checkDigits(eventId, data);
}
function readTicket(eventId, input, now) {
  const code = input.toUpperCase().replace(/[\s-]/g,'').replace(/O/g,'0').replace(/[IL]/g,'1');
  const data = code.slice(0, -2);
  if (code.length !== 11 || [...code].some(c => !alphabet.includes(c)) || code.slice(-2) !== checkDigits(eventId,data)) {
    throw Error('Check the code on the phone. It must be from this leaderboard.');
  }
  let number = 0;
  for (const c of data) number = number * 32 + alphabet.indexOf(c);
  const end = epoch + Math.floor(number / (32768 * 3)) * 1000;
  if (end > now + 1000) throw Error('The study timer is still running. Try the code when the fifteen minutes are up.');
  return {code, poem:poemIds[number % 3], end};
}
const methods = {
  R:'Read the poem',
  G:'Type the missing words',
  S:'Recall each line and self-judge'
};
function nextAssignment(known) {
  const choices=poemIds.filter(n=>!known.includes(n));
  return choices.length ? choices[Math.floor(Math.random()*choices.length)] : null;
}
function decodeFinish(eventId, input, now){
  const compact=input.toUpperCase().replace(/[\s-]/g,'');
  if(compact.length===12 && Object.hasOwn(methods,compact[0])){
    const method=compact[0], ticket=readTicket('print-'+method,compact.slice(1),now);
    return {...ticket,code:method+ticket.code,method};
  }
  return {...readTicket(eventId,compact,now),method:'S'};
}
function newPractice(poem, now, method='S') {
  const end = now + duration;
  return {poem, end, method, ticket:method+makeTicket('print-'+method,poem,end,randomNumber()%32768),
    cards:[{line:0,interval:0,due:now}], line:0, stage:'study'};
}
// Immediate practice is followed by a short check. Only a later, unaided
// retrieval after other material can confirm the line or lengthen its interval.
const firstCheckDelay=30000;
function showLines(run,lines,now){
  run.exposures??={};
  const previous=run.visible||[];
  for(const i of new Set([...previous,...lines])){
    if(previous.includes(i)!==lines.includes(i))run.exposures[i]={at:now,intervening:false};
  }
  run.visible=lines;
}
function workedOn(run,lines){
  for(const [i,exposure] of Object.entries(run.exposures||{})){
    if(!lines.includes(Number(i))&&!run.visible?.includes(Number(i)))exposure.intervening=true;
  }
}
function independent(run,i,now){
  const seen=run.exposures?.[i];
  return !!seen?.intervening&&!run.visible?.includes(i)&&now-seen.at>=firstCheckDelay;
}
function gradePractice(card,delayed,slow,now){
  if(delayed){
    card.confirmed=true;
    card.interval=slow?60000:Math.min(300000,Math.max(60000,(card.interval||0)*2));
    card.due=now+card.interval;
  }else if(!card.confirmed){
    card.interval=0;
    card.due=now+firstCheckDelay;
  }
}
function chooseSelfLine(run,now){
  const due=run.cards.filter(c=>c.due<=now&&independent(run,c.line,now))
    .sort((a,b)=>Number(!!a.confirmed)-Number(!!b.confirmed)||a.due-b.due)[0];
  if(due){
    run.line=due.line;run.stage='recall';
  }else if(run.cards.length<poems[run.poem].length&&run.cards.filter(c=>!c.confirmed).length<4){
    run.line=run.cards.length;
    run.cards.push({line:run.line,interval:0,due:now});
    run.stage='study';
  }else{
    run.stage=run.cards.every(c=>c.confirmed)?'whole':'spacing';
  }
  delete run.delayed;
}
function rateLine(run,rating,now){
  const card=run.cards[run.line];
  if(rating==='again'){
    card.confirmed=false;card.interval=0;card.due=now+firstCheckDelay;
    run.stage='study';delete run.delayed;return;
  }
  gradePractice(card,run.delayed===true,rating==='hard',now);
  chooseSelfLine(run,now);
}
function gapFor(run){
  const words=poems[run.poem][run.line].split(/\s+/);
  const size=Math.min(words.length,run.cards[run.line].gapSize||1);
  const start=Math.floor((words.length-size)/2);
  return {before:words.slice(0,start).join(' '),answer:words.slice(start,start+size).join(' '),after:words.slice(start+size).join(' ')};
}
function printedWords(poem){
  const words=[];
  let offset=0;
  poems[poem].forEach((line,i)=>{
    for(const text of line.split(/\s+/)){
      const start=offset;
      offset+=verseTokens(text,verseKey).length;
      words.push({text,line:i,start,end:offset});
    }
  });
  return words;
}
function nextHint(poem,draft,type){
  const words=printedWords(poem);
  const prefix=align(poems[poem].join(' '),draft,verseKey,words.map(w=>w.end));
  const end=prefix.filter(op=>op.expected).length;
  const first=words.findIndex(w=>w.start===end);
  if(first<0)return null;
  const next=words[first];
  const shown=type==='word'?[next]:words.slice(first).filter(w=>w.line===next.line);
  return {text:shown.map(w=>w.text).join(' '),start:next.start,end:shown.at(-1).end,
    startsLine:first>0&&words[first-1].line!==next.line};
}
function grade(poem, draft, helped=[]) {
  const ops = align(poems[poem].join(' '), draft);
  const total = ops.filter(op => op.expected).length;
  const errors = ops.filter(op => op.kind !== 'ok').length;
  const supplied=new Set(helped);
  let index=0, matchedHints=0;
  for(const op of ops){
    if(!op.expected)continue;
    if(op.kind==='ok'&&supplied.has(index))matchedHints++;
    index++;
  }
  return {total, errors, points:Math.max(0,total-errors-matchedHints),hintedWords:supplied.size};
}
