const lomovSections=[
    ["visit", "Asking for her hand", 1, 8, 15],
    ["meadows", "Who owns Oxen Meadows?", 9, 22, 20],
    ["quarrel", "The quarrel and the exit", 23, 40, 20],
    ["return", "The return and the change of subject", 41, 51, 15],
    ["dogs", "Guess versus Squeezer", 52, 69, 20],
    ["engagement", "The collapse and the engagement", 70, 75, 10],
  ];

const chubukovSections=[
  ["welcome", "Welcoming Lomov", 1, 8, 15],
  ["meadows", "Claiming Oxen Meadows", 9, 16, 15],
  ["quarrel", "The family quarrel", 17, 24, 15],
  ["return", "Bringing Lomov back", 25, 33, 15],
  ["dogs", "Judging the dogs", 34, 44, 20],
  ["engagement", "The collapse and the engagement", 45, 54, 15],
];

function proposalCollections(scriptText,edition,role,sections){
  const turns=scriptText.split('\n');
  const entrances=turns.flatMap((turn,i)=>turn.startsWith(role+':')?[i]:[]);
  function pack(id,title,minutes,script){
    return {format:'verse-scene-v1',id:role.toLowerCase()+'-'+edition+'-'+id+'-v1',name:'The Proposal · '+title,role,minutes,script};
  }
  return [pack('full','Complete role',60,scriptText),...sections.map(([id,title,first,last,minutes])=>{
    // Include the preceding cue unless the actor opens the play.
    const start=Math.max(0,entrances[first-1]-1);
    return pack(id,title,minutes,turns.slice(start,entrances[last-1]+1).join('\n'));
  })];
}

function proposalRole(id){
  if(id.startsWith('lomov-west-')||id.startsWith('lomov-acting-'))return 'Lomov';
  if(id.startsWith('chubukov-acting-'))return 'Chubukov';
}

// Add other published collections here. Give each revision a permanent ID.
const PUBLISHED_COLLECTIONS=[
  ...proposalCollections(LOMOV_ACTING_SCRIPT,'acting','LOMOV',lomovSections),
  ...proposalCollections(LOMOV_SCRIPT,'west','LOMOV',lomovSections),
  ...proposalCollections(LOMOV_ACTING_SCRIPT,'acting','CHUBUKOV',chubukovSections)
];
