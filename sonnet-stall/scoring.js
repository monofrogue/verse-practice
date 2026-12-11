// Verse Practice word alignment, shared scoring rules from engine.js.
function verseKey(word){
  return participleKey(word==='blest'?'blessed':word);
}
function participleKey(key){
  if(key.endsWith("'d") && !/^(?:i|you|he|she|we|they|it|that|there|who|what|how|where|when|why)'d$/.test(key)){
    const stem=key.slice(0,-2);
    key=stem+(stem.endsWith('e')?'d':'ed');
  }
  return key.replace(/'/g,'');
}
function verseTokens(text,keyFor){
  const input=text.normalize('NFC').toLowerCase().replace(/[’‘ʼ]/g,"'");
  const tokens=[];
  let end=0;
  for(const match of input.matchAll(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:'+[\p{L}\p{N}][\p{L}\p{M}\p{N}]*)*/gu)){
    const word=match[0],key=keyFor(word);
    const token={word,key,plain:word.replace(/'/g,''),forms:[{key,size:1}]};
    if(tokens.length && /^[\u00ad\u2010\u2011-]$/.test(input.slice(end,match.index))){
      for(const form of tokens.at(-1).forms)token.forms.push({key:form.key+key,size:form.size+1});
    }
    tokens.push(token);end=match.index+word.length;
  }
  return tokens;
}
function align(reference,attempt,keyFor=verseKey,prefixEnds=null){
  const a=verseTokens(reference,keyFor),b=verseTokens(attempt,keyFor);
  const d=Array.from({length:a.length+1},()=>new Uint32Array(b.length+1));
  const compounds=new Map();
  const stride=b.length+1;
  for(let i=0;i<=a.length;i++)d[i][0]=i;
  for(let j=0;j<=b.length;j++)d[0][j]=j;
  const equal=(x,y)=>x.key===y.key||x.plain===y.plain;
  for(let i=1;i<=a.length;i++){
    const left=a[i-1];
    for(let j=1;j<=b.length;j++){
      const right=b[j-1];
      let cost=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+Number(!equal(left,right)));
      if(cost && (left.forms.length>1 || right.forms.length>1)){
        for(const x of left.forms)for(const y of right.forms){
          if(x.key===y.key && d[i-x.size][j-y.size]<cost){
            cost=d[i-x.size][j-y.size];compounds.set(i*stride+j,[x.size,y.size]);
          }
        }
      }
      d[i][j]=cost;
    }
  }
  const ops=[];let i=a.length,j=b.length;
  if(prefixEnds){
    i=0;
    for(const end of prefixEnds){
      if(d[end][j]<d[i][j] || (d[end][j]===d[i][j] && Math.abs(end-j)<Math.abs(i-j)))i=end;
    }
  }
  while(i||j){
    const span=compounds.get(i*stride+j);
    if(span){
      const [rows,cols]=span;
      for(let k=0;k<rows;k++)ops.push({kind:'ok',expected:a[i-1-k].word});
      i-=rows;j-=cols;
    }else if(i&&j&&d[i][j]===d[i-1][j-1]+Number(!equal(a[i-1],b[j-1]))){
      const x=a[--i],y=b[--j];
      ops.push({kind:equal(x,y)?'ok':'replace',expected:x.word,given:y.word});
    }else if(i&&d[i][j]===d[i-1][j]+1){ops.push({kind:'omit',expected:a[--i].word});}
    else{ops.push({kind:'insert',given:b[--j].word});}
  }
  return ops.reverse();
}
