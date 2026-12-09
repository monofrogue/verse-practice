function showLibrary(){
  document.title='Poetry library · Verse Practice';
  document.querySelector('aside').hidden=true;
  document.querySelector('main').classList.add('library');
  document.querySelector('.edition').textContent='POETRY LIBRARY';
  document.querySelector('footer span').textContent='Verse Practice';
  page.innerHTML=title('Verse Practice','Poetry library')+
    '<p class="lead">Choose a collection, add poems or rehearse a role from a play.</p><div id="shelf" class="rows"></div>'+
    '<details id="builder"><summary>Create a collection</summary><form id="collection-form">'+
    '<label>Collection name<input id="pack-name" required maxlength="120"></label>'+
    '<label>Study time in minutes<input id="pack-minutes" type="number" min="1" max="480" step="1" value="30" required></label>'+
    '<div id="entries"></div><div class="controls"><button type="button" id="add-poem">Add another poem</button><button class="primary">Save collection</button></div></form></details>'+
    sceneBuilder()+'<p><label>Import a collection or scene (.json) <input id="import-pack" type="file" accept="application/json,.json"></label></p><p role="status" id="library-status"></p>';
  const status=document.querySelector('#library-status');
  function shelf(){
    const saved=[];
    for(let i=0;i<localStorage.length;i++){
      const k=localStorage.key(i);if(k.startsWith(localShelf))saved.push(k.slice(localShelf.length));
    }
    const ids=[...new Set([...PUBLISHED_COLLECTIONS.map(c=>c.id),...saved])];
    const shelf=document.querySelector('#shelf');
    shelf.innerHTML='<div class="row"><a href="./index.html">Shakespeare’s sonnets</a><span>30 poems · 8 hours</span></div><div class="row"><a href="./lomov.html">The Proposal · Lomov</a><span>6 sections · complete role</span></div><div class="row"><a href="./chubukov.html">The Proposal · Chubukov</a><span>6 sections · complete role</span></div>';
    for(const id of ids){
      if(proposalRole(id))continue;
      const c=findCollection(id);
      const play=c.format==='verse-scene-v1';
      const description=play?esc(c.role)+' · '+c.poems.length+' '+(c.poems.length===1?'speech':'speeches'):c.poems.length+' poem'+(c.poems.length===1?'':'s');
      shelf.insertAdjacentHTML('beforeend','<div class="row"><a href="#collection-'+id+'">'+esc(c.name)+'</a><span>'+description+' · '+c.minutes+' min</span><button type="button" data-export-id="'+id+'">'+(play?'Export scene':'Export poems')+'</button></div>');
    }
  }
  function addPoem(){
    const box=document.createElement('fieldset');
    box.innerHTML='<legend>Poem</legend><label>Title or recall prompt<input class="poem-title" required maxlength="180"></label><label>Poem text<textarea class="poem-text" required maxlength="5000" rows="7" placeholder="One verse line per line. Leave a blank line between stanzas."></textarea></label><button type="button" class="remove">Remove poem</button>';
    const entries=document.querySelector('#entries');entries.append(box);
    box.querySelector('.remove').onclick=()=>{if(entries.children.length>1)box.remove();else status.textContent='Include at least one poem.';};
    return box;
  }
  function storeCollection(input){
    const pack=readCollection(input);
    const id='local-'+Array.from(crypto.getRandomValues(new Uint32Array(3)),v=>v.toString(16).padStart(8,'0')).join('');
    localStorage.setItem(localShelf+id,JSON.stringify(pack));shelf();
    status.textContent='Saved '+pack.name+'. Select its title to open it.';
    document.querySelector('#shelf a[href="#collection-'+id+'"]').focus();
  }
  document.querySelector('#shelf').onclick=e=>{
    if(e.target.dataset.exportId){
      const pack=findCollection(e.target.dataset.exportId);
      downloadFile(pack.format==='verse-scene-v1'?'play-scene.json':'poetry-collection.json',pack);
    }
  };
  document.querySelector('#add-poem').onclick=()=>addPoem().querySelector('input').focus();
  document.querySelector('#collection-form').onsubmit=e=>{
    e.preventDefault();
    try{
      const poems=Array.from(document.querySelectorAll('#entries fieldset'),box=>({title:box.querySelector('input').value,text:box.querySelector('textarea').value}));
      storeCollection({format:'verse-collection-v1',name:document.querySelector('#pack-name').value,minutes:Number(document.querySelector('#pack-minutes').value),poems});
      e.target.reset();document.querySelector('#entries').replaceChildren();addPoem();document.querySelector('#builder').open=false;
    }catch(error){status.textContent=error.message;}
  };
  document.querySelector('#import-pack').onchange=async e=>{
    try{
      const file=e.target.files[0];if(!file)return;
      if(file.size>1_000_000)throw Error('Choose a collection smaller than 1 MB.');
      storeCollection(JSON.parse(await file.text()));
    }catch(error){status.textContent=error instanceof SyntaxError?'Choose a valid collection JSON file.':error.message;}
    e.target.value='';
  };
  bindSceneBuilder(storeCollection);addPoem();shelf();
}
