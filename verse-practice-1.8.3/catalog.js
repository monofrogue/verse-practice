// Rehearsal divisions are editorial. Each excerpt starts with Lomov’s actual cue.
function lomovCollections(scriptText, edition){
  const turns=scriptText.split('\n');
  const entrances=turns.flatMap((turn,i)=>turn.startsWith('LOMOV:')?[i]:[]);
  function pack(id,title,minutes,script){
    return {format:'verse-scene-v1',id:'lomov-'+edition+'-'+id+'-v1',name:'The Proposal · '+title,role:'LOMOV',minutes,script};
  }
  const sections=[
    ["visit", "Asking for her hand", 1, 8, 15],
    ["meadows", "Who owns Oxen Meadows?", 9, 22, 20],
    ["quarrel", "The quarrel and the exit", 23, 40, 20],
    ["return", "The return and the change of subject", 41, 51, 15],
    ["dogs", "Guess versus Squeezer", 52, 69, 20],
    ["engagement", "The collapse and the engagement", 70, 75, 10],
  ];
  return [pack('full','Complete role',60,scriptText),...sections.map(([id,title,first,last,minutes])=>{
    const script=turns.slice(entrances[first-1]-1,entrances[last-1]+1).join('\n');
    return pack(id,title,minutes,script);
  })];
}

// Add other published collections here. Give each revision a permanent ID.
const PUBLISHED_COLLECTIONS=[...lomovCollections(LOMOV_ACTING_SCRIPT,'acting'),...lomovCollections(LOMOV_SCRIPT,'west')];
